import { describe, expect, it } from 'vitest';
import {
  TERRAIN_SOIL_TYPE,
  createLivingTerrainGrid,
  getTerrainHeight,
} from '../livingTerrainGridEngine';
import { gridToWorldCoords, worldToGridCoords } from '../livingTerrainMeshEngine';
import { auditTerrainMeshSafety } from '../livingTerrainBoundsEngine';
import {
  DEFAULT_GAUSSIAN_SIGMA_RATIO,
  DEFAULT_RAISE_BRUSH_RADIUS_WORLD,
  DEFAULT_RAISE_BRUSH_STRENGTH,
  applyRaiseMountainBrush,
  applyRaiseMountainDragPath,
  evaluateGaussianFalloff,
} from '../terraformingRaiseBrushEngine';

describe('terraformingRaiseBrushEngine (Phase 9)', () => {
  describe('evaluateGaussianFalloff', () => {
    it('peaks at 1 at center (0), decreases monotonically, and reaches exact 0 at >= 1', () => {
      expect(DEFAULT_RAISE_BRUSH_RADIUS_WORLD).toBe(3.2);
      expect(DEFAULT_RAISE_BRUSH_STRENGTH).toBe(1.6);
      expect(DEFAULT_GAUSSIAN_SIGMA_RATIO).toBe(0.42);

      expect(evaluateGaussianFalloff(0)).toBe(1);
      expect(evaluateGaussianFalloff(-0.25)).toBe(1);
      expect(evaluateGaussianFalloff(1)).toBe(0);
      expect(evaluateGaussianFalloff(1.5)).toBe(0);

      const samples = [0, 0.15, 0.3, 0.5, 0.7, 0.85, 0.99, 1];
      for (let i = 1; i < samples.length; i += 1) {
        const prev = evaluateGaussianFalloff(samples[i - 1]);
        const curr = evaluateGaussianFalloff(samples[i]);
        expect(curr).toBeLessThan(prev);
        expect(curr).toBeGreaterThanOrEqual(0);
        expect(curr).toBeLessThanOrEqual(1);
      }
    });

    it('guards NaN, Infinity, and invalid sigmaRatio values safely', () => {
      expect(evaluateGaussianFalloff(Number.NaN)).toBe(0);
      expect(evaluateGaussianFalloff(Number.POSITIVE_INFINITY)).toBe(0);
      expect(evaluateGaussianFalloff(Number.NEGATIVE_INFINITY)).toBe(0);

      const fallbackWeight = evaluateGaussianFalloff(0.4, Number.NaN);
      const defaultWeight = evaluateGaussianFalloff(0.4, DEFAULT_GAUSSIAN_SIGMA_RATIO);
      expect(fallbackWeight).toBeCloseTo(defaultWeight, 6);
      expect(evaluateGaussianFalloff(0.4, -5)).toBeCloseTo(defaultWeight, 6);
    });
  });

  describe('applyRaiseMountainBrush', () => {
    it('raises the center highest with smooth bell-curve shoulders and preserves Float32Array buffer references', () => {
      const grid = createLivingTerrainGrid({
        width: 32,
        height: 32,
        cellSize: 1,
        initialHeight: 0,
      });
      const initialHeightsRef = grid.heights;
      const initialSlopesRef = grid.slopes;
      const initialSoilRef = grid.soilTypes;

      const center = gridToWorldCoords(grid, 16, 16);
      const result = applyRaiseMountainBrush({
        grid,
        worldX: center.worldX,
        worldZ: center.worldZ,
        radiusWorld: 4,
        strength: 3.5,
      });

      expect(grid.heights).toBe(initialHeightsRef);
      expect(grid.slopes).toBe(initialSlopesRef);
      expect(grid.soilTypes).toBe(initialSoilRef);

      expect(result.affectedCellCount).toBeGreaterThan(10);
      expect(result.peakDeltaHeight).toBeCloseTo(3.5, 4);
      expect(result.dirtyBounds).not.toBeNull();

      const hCenter = getTerrainHeight(grid, 16, 16);
      const hStep1 = getTerrainHeight(grid, 17, 16);
      const hStep2 = getTerrainHeight(grid, 18, 16);
      const hStep3 = getTerrainHeight(grid, 19, 16);
      const hOutside = getTerrainHeight(grid, 22, 16);

      expect(hCenter).toBeCloseTo(3.5, 4);
      expect(hCenter).toBeGreaterThan(hStep1);
      expect(hStep1).toBeGreaterThan(hStep2);
      expect(hStep2).toBeGreaterThan(hStep3);
      expect(hStep3).toBeGreaterThan(0);
      expect(hOutside).toBe(0);
    });

    it('clamps to grid.maxHeight, preserves tear-free outer rim borders, and marks steep cliffs as ROCK', () => {
      const grid = createLivingTerrainGrid({
        width: 24,
        height: 24,
        cellSize: 1,
        minHeight: -10,
        maxHeight: 6,
        initialHeight: 0,
      });

      const center = gridToWorldCoords(grid, 12, 12);
      const centerRes = applyRaiseMountainBrush({
        grid,
        worldX: center.worldX,
        worldZ: center.worldZ,
        radiusWorld: 3.5,
        strength: 10,
        rockSlopeThreshold: 0.55,
      });

      expect(centerRes.affectedCellCount).toBeGreaterThan(0);
      expect(getTerrainHeight(grid, 12, 12)).toBeCloseTo(6, 5);

      // Verify steep flanks around the raised peak turned into ROCK
      let rockCount = 0;
      for (let i = 0; i < grid.soilTypes.length; i += 1) {
        if (grid.soilTypes[i] === TERRAIN_SOIL_TYPE.ROCK) {
          rockCount += 1;
        }
      }
      expect(rockCount).toBeGreaterThan(4);

      // Stroke right on the outer map border and verify safe rim prevents border tearing
      const corner = gridToWorldCoords(grid, 0, 0);
      applyRaiseMountainBrush({
        grid,
        worldX: corner.worldX,
        worldZ: corner.worldZ,
        radiusWorld: 4,
        strength: 8,
      });

      const safety = auditTerrainMeshSafety(grid);
      expect(safety.isSafe).toBe(true);
      expect(safety.nonFiniteCount).toBe(0);
      expect(safety.outOfRangeCount).toBe(0);
      expect(safety.rimTearCount).toBe(0);
    });

    it('safely returns affectedCellCount === 0 and dirtyBounds === null on invalid or out-of-bounds inputs', () => {
      const grid = createLivingTerrainGrid({
        width: 16,
        height: 16,
        cellSize: 1,
        initialHeight: 1,
      });

      const invalidNaN = applyRaiseMountainBrush({
        grid,
        worldX: Number.NaN,
        worldZ: 0,
      });
      expect(invalidNaN).toEqual({
        affectedCellCount: 0,
        peakDeltaHeight: 0,
        dirtyBounds: null,
      });

      const invalidStrength = applyRaiseMountainBrush({
        grid,
        worldX: 0,
        worldZ: 0,
        strength: -2,
      });
      expect(invalidStrength.affectedCellCount).toBe(0);
      expect(invalidStrength.dirtyBounds).toBeNull();

      const invalidRadius = applyRaiseMountainBrush({
        grid,
        worldX: 0,
        worldZ: 0,
        radiusWorld: 0,
      });
      expect(invalidRadius.affectedCellCount).toBe(0);
      expect(invalidRadius.dirtyBounds).toBeNull();

      const outOfBounds = applyRaiseMountainBrush({
        grid,
        worldX: 500,
        worldZ: -500,
        radiusWorld: 3,
        strength: 2,
      });
      expect(outOfBounds).toEqual({
        affectedCellCount: 0,
        peakDeltaHeight: 0,
        dirtyBounds: null,
      });

      for (let i = 0; i < grid.heights.length; i += 1) {
        expect(grid.heights[i]).toBe(1);
      }
    });
  });

  describe('applyRaiseMountainDragPath', () => {
    it('sculpts a continuous smooth mountain ridge across distant drag points and returns merged dirtyBounds', () => {
      const grid = createLivingTerrainGrid({
        width: 32,
        height: 32,
        cellSize: 1,
        initialHeight: 0,
      });

      const startWorld = gridToWorldCoords(grid, 8, 16);
      const endWorld = gridToWorldCoords(grid, 22, 16);

      const res = applyRaiseMountainDragPath({
        grid,
        points: [
          startWorld,
          startWorld, // duplicate point should be ignored cleanly
          { worldX: Number.NaN, worldZ: 0 }, // non-finite point should be skipped cleanly
          endWorld,
        ],
        radiusWorld: 2.8,
        strength: 1.5,
        stepSpacingWorld: 0.75,
      });

      expect(res.affectedCellCount).toBeGreaterThan(25);
      expect(res.peakDeltaHeight).toBeGreaterThan(0);
      expect(res.dirtyBounds).not.toBeNull();

      if (res.dirtyBounds) {
        expect(res.dirtyBounds.minX).toBeLessThanOrEqual(8);
        expect(res.dirtyBounds.maxX).toBeGreaterThanOrEqual(22);
        expect(res.dirtyBounds.minZ).toBeLessThan(16);
        expect(res.dirtyBounds.maxZ).toBeGreaterThan(16);
      }

      // Check that midpoint along the ridge (x = 15, z = 16) was smoothly raised by interpolation
      const midCoord = worldToGridCoords(
        grid,
        (startWorld.worldX + endWorld.worldX) * 0.5,
        startWorld.worldZ,
      );
      expect(getTerrainHeight(grid, 8, 16)).toBeGreaterThan(1.4);
      expect(getTerrainHeight(grid, midCoord.x, midCoord.z)).toBeGreaterThan(1.4);
      expect(getTerrainHeight(grid, 22, 16)).toBeGreaterThan(1.4);

      const safety = auditTerrainMeshSafety(grid);
      expect(safety.isSafe).toBe(true);
    });

    it('guards empty or completely out-of-bounds drag paths without mutating grid.heights', () => {
      const grid = createLivingTerrainGrid({
        width: 16,
        height: 16,
        cellSize: 1,
        initialHeight: 0,
      });

      const emptyRes = applyRaiseMountainDragPath({
        grid,
        points: [],
      });
      expect(emptyRes).toEqual({
        affectedCellCount: 0,
        peakDeltaHeight: 0,
        dirtyBounds: null,
      });

      const outRes = applyRaiseMountainDragPath({
        grid,
        points: [
          { worldX: 200, worldZ: 200 },
          { worldX: 240, worldZ: 220 },
        ],
        radiusWorld: 3,
      });
      expect(outRes).toEqual({
        affectedCellCount: 0,
        peakDeltaHeight: 0,
        dirtyBounds: null,
      });
    });
  });
});
