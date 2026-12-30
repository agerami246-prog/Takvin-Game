import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TERRAIN_GRID_SIZE,
  MAX_TERRAIN_GRID_SIZE,
  TERRAIN_SOIL_TYPE,
  createLivingTerrainGrid,
  getTerrainCellIndex,
  getTerrainHeight,
  recomputeTerrainSlopesAndSoil,
  setTerrainHeight,
  summarizeTerrainGrid,
} from '../livingTerrainGridEngine';

describe('livingTerrainGridEngine (Phase 1)', () => {
  it('creates a default 32x32 grid with compact typed arrays and DRY_SOIL initialization', () => {
    const grid = createLivingTerrainGrid();
    expect(grid.width).toBe(DEFAULT_TERRAIN_GRID_SIZE);
    expect(grid.height).toBe(DEFAULT_TERRAIN_GRID_SIZE);
    expect(grid.heights).toBeInstanceOf(Float32Array);
    expect(grid.slopes).toBeInstanceOf(Float32Array);
    expect(grid.soilTypes).toBeInstanceOf(Uint8Array);
    expect(grid.heights.length).toBe(32 * 32);
    expect(grid.slopes.length).toBe(32 * 32);
    expect(grid.soilTypes.length).toBe(32 * 32);
    expect(grid.soilTypes[0]).toBe(TERRAIN_SOIL_TYPE.DRY_SOIL);
  });

  it('clamps requested dimensions safely to [8, 48] and guards non-finite parameters', () => {
    const tooSmall = createLivingTerrainGrid({ width: 2, height: -5, cellSize: NaN });
    expect(tooSmall.width).toBe(8);
    expect(tooSmall.height).toBe(8);
    expect(tooSmall.cellSize).toBe(1);

    const tooLarge = createLivingTerrainGrid({
      width: 120,
      height: Infinity,
      minHeight: 10,
      maxHeight: -5,
      initialHeight: 50,
    });
    expect(tooLarge.width).toBe(MAX_TERRAIN_GRID_SIZE);
    expect(tooLarge.height).toBe(MAX_TERRAIN_GRID_SIZE);
    expect(tooLarge.minHeight).toBe(-5);
    expect(tooLarge.maxHeight).toBe(10);
    expect(getTerrainHeight(tooLarge, 0, 0)).toBe(10);
  });

  it('performs finite-guarded cell index lookups and height mutations with clamping', () => {
    const grid = createLivingTerrainGrid({ width: 16, height: 16, minHeight: -4, maxHeight: 8 });
    expect(getTerrainCellIndex(grid, 0, 0)).toBe(0);
    expect(getTerrainCellIndex(grid, 15, 15)).toBe(16 * 16 - 1);
    expect(getTerrainCellIndex(grid, -1, 5)).toBe(-1);
    expect(getTerrainCellIndex(grid, 5, 16)).toBe(-1);
    expect(getTerrainCellIndex(grid, NaN, 4)).toBe(-1);
    expect(getTerrainCellIndex(grid, 4, Infinity)).toBe(-1);

    expect(setTerrainHeight(grid, 3, 4, 5.5)).toBe(true);
    expect(getTerrainHeight(grid, 3, 4)).toBeCloseTo(5.5, 5);

    expect(setTerrainHeight(grid, 3, 4, 25)).toBe(true);
    expect(getTerrainHeight(grid, 3, 4)).toBe(8);

    expect(setTerrainHeight(grid, 3, 4, -20)).toBe(true);
    expect(getTerrainHeight(grid, 3, 4)).toBe(-4);

    expect(setTerrainHeight(grid, 3, 4, NaN)).toBe(false);
    expect(setTerrainHeight(grid, 99, 4, 2)).toBe(false);
  });

  it('recomputes slopes in-place and classifies steep cells as ROCK while preserving flat soil types', () => {
    const grid = createLivingTerrainGrid({ width: 12, height: 12, cellSize: 1, minHeight: -10, maxHeight: 20 });

    const grassIdx = getTerrainCellIndex(grid, 1, 1);
    const sandIdx = getTerrainCellIndex(grid, 2, 1);
    const snowIdx = getTerrainCellIndex(grid, 3, 1);
    grid.soilTypes[grassIdx] = TERRAIN_SOIL_TYPE.GRASS;
    grid.soilTypes[sandIdx] = TERRAIN_SOIL_TYPE.SAND;
    grid.soilTypes[snowIdx] = TERRAIN_SOIL_TYPE.SNOW;

    // Create a sharp spire at (6, 6)
    setTerrainHeight(grid, 6, 6, 12);
    recomputeTerrainSlopesAndSoil(grid, 0.65);

    const steepNeighborIdx = getTerrainCellIndex(grid, 5, 6);
    expect(grid.slopes[steepNeighborIdx]).toBeGreaterThanOrEqual(0.65);
    expect(grid.soilTypes[steepNeighborIdx]).toBe(TERRAIN_SOIL_TYPE.ROCK);

    // Flat cells keep their assigned soil type
    expect(grid.soilTypes[grassIdx]).toBe(TERRAIN_SOIL_TYPE.GRASS);
    expect(grid.soilTypes[sandIdx]).toBe(TERRAIN_SOIL_TYPE.SAND);
    expect(grid.soilTypes[snowIdx]).toBe(TERRAIN_SOIL_TYPE.SNOW);

    // Flattening the spire reverts ROCK cells back to DRY_SOIL
    setTerrainHeight(grid, 6, 6, 0);
    recomputeTerrainSlopesAndSoil(grid, 0.65);
    expect(grid.soilTypes[steepNeighborIdx]).toBe(TERRAIN_SOIL_TYPE.DRY_SOIL);
  });

  it('summarizes terrain grid metrics accurately', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, minHeight: -5, maxHeight: 10 });
    setTerrainHeight(grid, 4, 4, 8);
    setTerrainHeight(grid, 0, 0, -2);
    recomputeTerrainSlopesAndSoil(grid, 0.5);

    const summary = summarizeTerrainGrid(grid);
    expect(summary.cellCount).toBe(64);
    expect(summary.minHeight).toBe(-2);
    expect(summary.maxHeight).toBe(8);
    expect(summary.avgHeight).toBeCloseTo(6 / 64, 5);
    expect(summary.rockRatio01).toBeGreaterThan(0);
    expect(summary.rockRatio01).toBeLessThanOrEqual(1);
  });
});
