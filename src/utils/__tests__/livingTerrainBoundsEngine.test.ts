import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TERRAIN_BOUNDS_CONFIG,
  applyTerrainHeightLimitsAndSafeRim,
  auditTerrainMeshSafety,
  clampTerrainHeightValue,
  computeEdgeSafeFactor,
} from '../livingTerrainBoundsEngine';
import {
  TERRAIN_SOIL_TYPE,
  createLivingTerrainGrid,
  getTerrainCellIndex,
  recomputeTerrainSlopesAndSoil,
} from '../livingTerrainGridEngine';

describe('livingTerrainBoundsEngine (Phase 5: Height Limiter, Coastal Rim & Anti-Tear Map Edges)', () => {
  it('clampTerrainHeightValue clamps spikes, underflows, inverted bounds, and heals NaN/Infinity', () => {
    expect(clampTerrainHeightValue(5, -10, 20)).toBe(5);
    expect(clampTerrainHeightValue(999, -10, 20)).toBe(20);
    expect(clampTerrainHeightValue(-999, -10, 20)).toBe(-10);
    // Inverted bounds
    expect(clampTerrainHeightValue(30, 15, -5)).toBe(15);
    expect(clampTerrainHeightValue(-20, 15, -5)).toBe(-5);
    // Non-finite fallback to resolved minHeight
    expect(clampTerrainHeightValue(Number.NaN, -8, 16)).toBe(-8);
    expect(clampTerrainHeightValue(Number.POSITIVE_INFINITY, -8, 16)).toBe(-8);
    expect(clampTerrainHeightValue(Number.NEGATIVE_INFINITY, -8, 16)).toBe(-8);
  });

  it('computeEdgeSafeFactor returns 0 on all 4 outer borders and 1 in the safe interior', () => {
    const width = 16;
    const height = 16;
    const rimWidth = 3;

    for (let x = 0; x < width; x += 1) {
      expect(computeEdgeSafeFactor(x, 0, width, height, rimWidth)).toBe(0);
      expect(computeEdgeSafeFactor(x, height - 1, width, height, rimWidth)).toBe(0);
    }

    for (let z = 0; z < height; z += 1) {
      expect(computeEdgeSafeFactor(0, z, width, height, rimWidth)).toBe(0);
      expect(computeEdgeSafeFactor(width - 1, z, width, height, rimWidth)).toBe(0);
    }

    // Ring 1 and Ring 2 smoothly ramp between 0 and 1
    const f1 = computeEdgeSafeFactor(1, 8, width, height, rimWidth);
    const f2 = computeEdgeSafeFactor(2, 8, width, height, rimWidth);
    expect(f1).toBeGreaterThan(0);
    expect(f1).toBeLessThan(f2);
    expect(f2).toBeLessThan(1);

    // Safe interior (>= rimWidth from all edges) is strictly 1
    expect(computeEdgeSafeFactor(3, 3, width, height, rimWidth)).toBe(1);
    expect(computeEdgeSafeFactor(8, 8, width, height, rimWidth)).toBe(1);
    expect(computeEdgeSafeFactor(width - 1 - rimWidth, height - 1 - rimWidth, width, height, rimWidth)).toBe(1);

    // Guards against non-finite inputs
    expect(computeEdgeSafeFactor(Number.NaN, 5, width, height, rimWidth)).toBe(0);
  });

  it('clamps extreme spikes, negative underflows, and NaN/Infinity in-place with zero typed array allocations', () => {
    const grid = createLivingTerrainGrid({
      width: 12,
      height: 12,
      minHeight: -10,
      maxHeight: 20,
      initialHeight: 4,
    });

    const heightsRefBefore = grid.heights;
    const soilTypesRefBefore = grid.soilTypes;

    const spikeIdx = getTerrainCellIndex(grid, 5, 5);
    const underflowIdx = getTerrainCellIndex(grid, 6, 5);
    const nanIdx = getTerrainCellIndex(grid, 5, 6);
    const infIdx = getTerrainCellIndex(grid, 6, 6);

    grid.heights[spikeIdx] = 500;
    grid.heights[underflowIdx] = -250;
    grid.heights[nanIdx] = Number.NaN;
    grid.heights[infIdx] = Number.POSITIVE_INFINITY;

    const auditBefore = auditTerrainMeshSafety(grid);
    expect(auditBefore.isSafe).toBe(false);
    expect(auditBefore.nonFiniteCount).toBe(2);
    expect(auditBefore.outOfRangeCount).toBe(2);

    const result = applyTerrainHeightLimitsAndSafeRim({
      grid,
      config: {
        minHeight: -10,
        maxHeight: 20,
        rimWidthCells: 2,
        rimTargetHeight: 0,
        coastSandHeight: 0.45,
        enforceRimTaper: true,
      },
    });

    // Zero new typed arrays allocated
    expect(grid.heights).toBe(heightsRefBefore);
    expect(grid.soilTypes).toBe(soilTypesRefBefore);

    expect(result.clampedCellCount).toBe(4);
    expect(grid.heights[spikeIdx]).toBe(20);
    expect(grid.heights[underflowIdx]).toBe(-10);
    expect(grid.heights[nanIdx]).toBe(-10);
    expect(grid.heights[infIdx]).toBe(-10);
    expect(result.minHeightObserved).toBe(-10);
    expect(result.maxHeightObserved).toBe(20);

    const auditAfter = auditTerrainMeshSafety(grid);
    expect(auditAfter.isSafe).toBe(true);
    expect(auditAfter.nonFiniteCount).toBe(0);
    expect(auditAfter.outOfRangeCount).toBe(0);
    expect(auditAfter.rimTearCount).toBe(0);
  });

  it('produces a clean, tear-free coastal rim and marks low shoreline cells as TERRAIN_SOIL_TYPE.SAND', () => {
    const grid = createLivingTerrainGrid({
      width: 16,
      height: 16,
      minHeight: -12,
      maxHeight: 24,
      initialHeight: 6,
    });

    // Populate varied interior heights including a steep cliff
    const cliffIdx = getTerrainCellIndex(grid, 8, 8);
    grid.heights[cliffIdx] = 18;
    recomputeTerrainSlopesAndSoil(grid);

    const applyResult = applyTerrainHeightLimitsAndSafeRim({
      grid,
      config: DEFAULT_TERRAIN_BOUNDS_CONFIG,
    });

    expect(applyResult.rimAdjustedCellCount).toBeGreaterThan(0);
    expect(applyResult.coastCellCount).toBeGreaterThan(0);

    const audit = auditTerrainMeshSafety(grid, DEFAULT_TERRAIN_BOUNDS_CONFIG);
    expect(audit.isSafe).toBe(true);
    expect(audit.rimTearCount).toBe(0);

    // Every outermost border cell is locked to rimTargetHeight (0) and marked SAND
    for (let x = 0; x < grid.width; x += 1) {
      const topIdx = getTerrainCellIndex(grid, x, 0);
      const bottomIdx = getTerrainCellIndex(grid, x, grid.height - 1);
      expect(grid.heights[topIdx]).toBe(0);
      expect(grid.heights[bottomIdx]).toBe(0);
      expect(grid.soilTypes[topIdx]).toBe(TERRAIN_SOIL_TYPE.SAND);
      expect(grid.soilTypes[bottomIdx]).toBe(TERRAIN_SOIL_TYPE.SAND);
    }
  });

  it('dirtyBounds updates only the targeted subregion without altering untouched interior cells', () => {
    const grid = createLivingTerrainGrid({
      width: 12,
      height: 12,
      minHeight: -10,
      maxHeight: 15,
      initialHeight: 3,
    });

    // Inject out-of-range spikes both inside and outside dirtyBounds
    const insideDirtyIdx = getTerrainCellIndex(grid, 2, 2);
    const outsideDirtyIdx = getTerrainCellIndex(grid, 9, 9);
    const untouchedBorderIdx = getTerrainCellIndex(grid, 11, 11);

    grid.heights[insideDirtyIdx] = 99;
    grid.heights[outsideDirtyIdx] = 88;
    grid.heights[untouchedBorderIdx] = 7;

    const result = applyTerrainHeightLimitsAndSafeRim({
      grid,
      config: {
        minHeight: -10,
        maxHeight: 15,
        rimWidthCells: 2,
        rimTargetHeight: 0,
        enforceRimTaper: true,
      },
      dirtyBounds: {
        minX: 0,
        maxX: 4,
        minZ: 0,
        maxZ: 4,
      },
    });

    expect(result.clampedCellCount).toBe(1);
    expect(grid.heights[insideDirtyIdx]).toBe(15);
    // Top-left border inside dirtyBounds was tapered to 0
    expect(grid.heights[getTerrainCellIndex(grid, 0, 0)]).toBe(0);
    // Cells outside dirtyBounds were not touched
    expect(grid.heights[outsideDirtyIdx]).toBe(88);
    expect(grid.heights[untouchedBorderIdx]).toBe(7);
  });
});
