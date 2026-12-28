import { describe, expect, it } from 'vitest';
import {
  TERRAIN_SOIL_TYPE,
  createLivingTerrainGrid,
  getTerrainCellIndex,
  getTerrainHeight,
  setTerrainHeight,
} from '../livingTerrainGridEngine';
import { gridToWorldCoords, worldToGridCoords } from '../livingTerrainMeshEngine';
import { auditTerrainMeshSafety } from '../livingTerrainBoundsEngine';
import {
  DEFAULT_FLATTEN_BRUSH_RADIUS_WORLD,
  DEFAULT_FLATTEN_BRUSH_STRENGTH,
  DEFAULT_PLATEAU_CORE_RATIO,
  TERRAFORMING_FLATTEN_PLATEAU_SCHEMA_VERSION,
  applyFlattenPlateauBrush,
  applyFlattenPlateauDragPath,
  evaluatePlateauBlendFalloff,
} from '../terraformingFlattenPlateauEngine';

describe('terraformingFlattenPlateauEngine (Phase 11)', () => {
  describe('evaluatePlateauBlendFalloff', () => {
    it('stays at 1 inside plateauCoreRatio, smoothly tapers to exact 0 at >= 1, and guards NaN/Infinity', () => {
      expect(TERRAFORMING_FLATTEN_PLATEAU_SCHEMA_VERSION).toBe(2);
      expect(DEFAULT_FLATTEN_BRUSH_RADIUS_WORLD).toBe(3.0);
      expect(DEFAULT_FLATTEN_BRUSH_STRENGTH).toBe(4.0);
      expect(DEFAULT_PLATEAU_CORE_RATIO).toBe(0.5);

      // Inside and at plateauCoreRatio -> exact 1
      expect(evaluatePlateauBlendFalloff(-0.4)).toBe(1);
      expect(evaluatePlateauBlendFalloff(0)).toBe(1);
      expect(evaluatePlateauBlendFalloff(0.25)).toBe(1);
      expect(evaluatePlateauBlendFalloff(DEFAULT_PLATEAU_CORE_RATIO)).toBe(1);

      // At and outside outer radius -> exact 0
      expect(evaluatePlateauBlendFalloff(1)).toBe(0);
      expect(evaluatePlateauBlendFalloff(1.5)).toBe(0);

      // Smooth monotonic decay across (plateauCoreRatio .. 1)
      const outerSamples = [DEFAULT_PLATEAU_CORE_RATIO, 0.6, 0.72, 0.85, 0.94, 1];
      for (let i = 1; i < outerSamples.length; i += 1) {
        const prev = evaluatePlateauBlendFalloff(outerSamples[i - 1]);
        const curr = evaluatePlateauBlendFalloff(outerSamples[i]);
        expect(curr).toBeLessThan(prev);
        expect(curr).toBeGreaterThanOrEqual(0);
        expect(curr).toBeLessThanOrEqual(1);
      }

      // Guard NaN and Infinity
      expect(evaluatePlateauBlendFalloff(Number.NaN)).toBe(0);
      expect(evaluatePlateauBlendFalloff(Number.POSITIVE_INFINITY)).toBe(0);
      expect(evaluatePlateauBlendFalloff(Number.NEGATIVE_INFINITY)).toBe(0);

      const fallbackWeight = evaluatePlateauBlendFalloff(0.75, Number.NaN);
      const defaultWeight = evaluatePlateauBlendFalloff(0.75, DEFAULT_PLATEAU_CORE_RATIO);
      expect(fallbackWeight).toBeCloseTo(defaultWeight, 6);
    });
  });

  describe('applyFlattenPlateauBrush', () => {
    it('levels both higher hills down and lower pits up toward targetHeightUsed in-place without overshooting', () => {
      const grid = createLivingTerrainGrid({
        width: 32,
        height: 32,
        cellSize: 1,
        minHeight: -6,
        maxHeight: 14,
        initialHeight: 2,
      });
      const initialHeightsRef = grid.heights;
      const initialSlopesRef = grid.slopes;
      const initialSoilRef = grid.soilTypes;

      // Create an uneven area around (16, 16): a high hill at (15, 16) and a deep pit at (17, 16)
      setTerrainHeight(grid, 15, 16, 8);
      setTerrainHeight(grid, 16, 16, 4);
      setTerrainHeight(grid, 17, 16, -2);
      setTerrainHeight(grid, 16, 15, 6);
      setTerrainHeight(grid, 16, 17, 0);

      const center = gridToWorldCoords(grid, 16, 16);

      // Partial blend stroke: moves both hills down and pits up without overshooting targetHeightUsed = 3.5
      const partialRes = applyFlattenPlateauBrush({
        grid,
        worldX: center.worldX,
        worldZ: center.worldZ,
        targetHeight: 3.5,
        radiusWorld: 3.0,
        strength: 2.0,
        deltaSec: 0.25, // blend = 0.5 in core
        plateauCoreRatio: 0.5,
      });

      expect(grid.heights).toBe(initialHeightsRef);
      expect(grid.slopes).toBe(initialSlopesRef);
      expect(grid.soilTypes).toBe(initialSoilRef);

      expect(partialRes.affectedCellCount).toBeGreaterThan(10);
      expect(partialRes.targetHeightUsed).toBeCloseTo(3.5, 5);
      expect(partialRes.maxAdjustment).toBeCloseTo(2.75, 4); // pit -2 -> 0.75 (delta 2.75)
      expect(partialRes.dirtyBounds).not.toBeNull();

      // Hill came down without overshooting below 3.5
      expect(getTerrainHeight(grid, 15, 16)).toBeCloseTo(5.75, 4);
      expect(getTerrainHeight(grid, 15, 16)).toBeGreaterThanOrEqual(3.5);
      // Pit came up without overshooting above 3.5
      expect(getTerrainHeight(grid, 17, 16)).toBeCloseTo(0.75, 4);
      expect(getTerrainHeight(grid, 17, 16)).toBeLessThanOrEqual(3.5);

      // Full-strength core stroke locks core cells onto targetHeightUsed = 3.5
      applyFlattenPlateauBrush({
        grid,
        worldX: center.worldX,
        worldZ: center.worldZ,
        targetHeight: 3.5,
        radiusWorld: 3.0,
        strength: 4.0,
        deltaSec: 1,
        plateauCoreRatio: 0.5,
      });

      expect(getTerrainHeight(grid, 16, 16)).toBeCloseTo(3.5, 5);
      expect(getTerrainHeight(grid, 15, 16)).toBeCloseTo(3.5, 5);
      expect(getTerrainHeight(grid, 17, 16)).toBeCloseTo(3.5, 5);
      expect(getTerrainHeight(grid, 16, 15)).toBeCloseTo(3.5, 5);
      expect(getTerrainHeight(grid, 16, 17)).toBeCloseTo(3.5, 5);

      // Untouched cell outside brush radius stays at initialHeight 2
      expect(getTerrainHeight(grid, 22, 16)).toBe(2);
    });

    it('clamps explicit targetHeight to [grid.minHeight, grid.maxHeight], preserves watertight borders, and updates slopes/soil cleanly', () => {
      const grid = createLivingTerrainGrid({
        width: 24,
        height: 24,
        cellSize: 1,
        minHeight: -4,
        maxHeight: 10,
        initialHeight: 0,
      });

      // Mark center area as steep rock initially
      for (let z = 10; z <= 14; z += 1) {
        for (let x = 10; x <= 14; x += 1) {
          setTerrainHeight(grid, x, z, (x + z) % 2 === 0 ? 6 : 0);
        }
      }
      const center = gridToWorldCoords(grid, 12, 12);

      // Extreme targetHeight above maxHeight clamps to 10
      const clampedRes = applyFlattenPlateauBrush({
        grid,
        worldX: center.worldX,
        worldZ: center.worldZ,
        targetHeight: 50,
        radiusWorld: 3.0,
        strength: 4.0,
        rockSlopeThreshold: 0.65,
      });

      expect(clampedRes.targetHeightUsed).toBe(10);
      expect(getTerrainHeight(grid, 12, 12)).toBe(10);

      // Core top is flat -> non-rock buildable soil, while steep terraced outer edge -> ROCK
      const centerIdx = getTerrainCellIndex(grid, 12, 12);
      expect(grid.slopes[centerIdx]).toBeCloseTo(0, 5);
      expect(grid.soilTypes[centerIdx]).not.toBe(TERRAIN_SOIL_TYPE.ROCK);

      let rockCount = 0;
      for (let i = 0; i < grid.soilTypes.length; i += 1) {
        if (grid.soilTypes[i] === TERRAIN_SOIL_TYPE.ROCK) {
          rockCount += 1;
        }
      }
      expect(rockCount).toBeGreaterThan(4);

      // Flatten right near map corner and verify safe rim keeps outer borders tear-free
      const corner = gridToWorldCoords(grid, 0, 0);
      applyFlattenPlateauBrush({
        grid,
        worldX: corner.worldX,
        worldZ: corner.worldZ,
        targetHeight: 8,
        radiusWorld: 3.5,
        strength: 4.0,
      });

      const safety = auditTerrainMeshSafety(grid);
      expect(safety.isSafe).toBe(true);
      expect(safety.nonFiniteCount).toBe(0);
      expect(safety.outOfRangeCount).toBe(0);
      expect(safety.rimTearCount).toBe(0);
    });

    it('safely returns affectedCellCount === 0 and dirtyBounds === null on invalid or out-of-bounds strokes without corrupting grid.heights', () => {
      const grid = createLivingTerrainGrid({
        width: 16,
        height: 16,
        cellSize: 1,
        initialHeight: 3,
      });

      expect(
        applyFlattenPlateauBrush({
          grid,
          worldX: Number.NaN,
          worldZ: 0,
        }),
      ).toEqual({
        affectedCellCount: 0,
        targetHeightUsed: 0,
        maxAdjustment: 0,
        dirtyBounds: null,
      });

      expect(
        applyFlattenPlateauBrush({
          grid,
          worldX: 0,
          worldZ: 0,
          strength: 0,
        }),
      ).toEqual({
        affectedCellCount: 0,
        targetHeightUsed: 0,
        maxAdjustment: 0,
        dirtyBounds: null,
      });

      expect(
        applyFlattenPlateauBrush({
          grid,
          worldX: 0,
          worldZ: 0,
          radiusWorld: -2,
        }),
      ).toEqual({
        affectedCellCount: 0,
        targetHeightUsed: 0,
        maxAdjustment: 0,
        dirtyBounds: null,
      });

      expect(
        applyFlattenPlateauBrush({
          grid,
          worldX: 400,
          worldZ: -400,
          radiusWorld: 3.0,
          strength: 4.0,
        }),
      ).toEqual({
        affectedCellCount: 0,
        targetHeightUsed: 0,
        maxAdjustment: 0,
        dirtyBounds: null,
      });

      for (let i = 0; i < grid.heights.length; i += 1) {
        expect(grid.heights[i]).toBe(3);
      }
    });
  });

  describe('applyFlattenPlateauDragPath', () => {
    it('locks onto the initial point elevation when targetHeight is omitted, levels a continuous plateau across uneven terrain, and returns the exact merged dirtyBounds', () => {
      const grid = createLivingTerrainGrid({
        width: 32,
        height: 32,
        cellSize: 1,
        minHeight: -8,
        maxHeight: 16,
        initialHeight: 0,
      });

      // Create rolling hills & dips along z = 14..18 while setting anchor (8, 16) at elevation 4.5
      for (let z = 12; z <= 20; z += 1) {
        for (let x = 8; x <= 24; x += 1) {
          setTerrainHeight(grid, x, z, x % 2 === 0 ? 7.5 : 1.0);
        }
      }
      setTerrainHeight(grid, 8, 16, 4.5);

      const startWorld = gridToWorldCoords(grid, 8, 16);
      const endWorld = gridToWorldCoords(grid, 22, 16);

      const res = applyFlattenPlateauDragPath({
        grid,
        points: [
          { worldX: Number.NaN, worldZ: 0 }, // non-finite skipped cleanly before locking elevation
          startWorld,
          startWorld, // duplicate skipped cleanly
          endWorld,
        ],
        radiusWorld: 3.0,
        strength: 4.0,
        deltaSec: 1,
        stepSpacingWorld: 0.75,
        plateauCoreRatio: 0.5,
      });

      expect(res.targetHeightUsed).toBeCloseTo(4.5, 5);
      expect(res.affectedCellCount).toBeGreaterThan(30);
      expect(res.maxAdjustment).toBeGreaterThan(2.5);
      expect(res.dirtyBounds).not.toBeNull();

      if (res.dirtyBounds) {
        // Radius 3.0 around x=8..22, z=16 with strict distWorld < 3.0 touches x in [6..24], z in [14..18]
        expect(res.dirtyBounds.minX).toBe(6);
        expect(res.dirtyBounds.maxX).toBe(24);
        expect(res.dirtyBounds.minZ).toBe(14);
        expect(res.dirtyBounds.maxZ).toBe(18);
      }

      // Every point along the dragged plateau core matches the locked initial elevation 4.5
      const midCoord = worldToGridCoords(
        grid,
        (startWorld.worldX + endWorld.worldX) * 0.5,
        startWorld.worldZ,
      );
      expect(getTerrainHeight(grid, 8, 16)).toBeCloseTo(4.5, 4);
      expect(getTerrainHeight(grid, 12, 16)).toBeCloseTo(4.5, 4);
      expect(getTerrainHeight(grid, midCoord.x, midCoord.z)).toBeCloseTo(4.5, 4);
      expect(getTerrainHeight(grid, 19, 16)).toBeCloseTo(4.5, 4);
      expect(getTerrainHeight(grid, 22, 16)).toBeCloseTo(4.5, 4);

      // Core top along the dragged causeway is buildable non-rock soil
      const midIdx = getTerrainCellIndex(grid, midCoord.x, midCoord.z);
      expect(grid.soilTypes[midIdx]).not.toBe(TERRAIN_SOIL_TYPE.ROCK);
    });

    it('safely returns empty result for empty, non-finite, or out-of-bounds drag paths', () => {
      const grid = createLivingTerrainGrid({
        width: 16,
        height: 16,
        cellSize: 1,
        initialHeight: 2.5,
      });

      expect(
        applyFlattenPlateauDragPath({
          grid,
          points: [],
        }),
      ).toEqual({
        affectedCellCount: 0,
        targetHeightUsed: 0,
        maxAdjustment: 0,
        dirtyBounds: null,
      });

      expect(
        applyFlattenPlateauDragPath({
          grid,
          points: [
            { worldX: Number.NaN, worldZ: 0 },
            { worldX: 0, worldZ: Number.POSITIVE_INFINITY },
          ],
        }),
      ).toEqual({
        affectedCellCount: 0,
        targetHeightUsed: 0,
        maxAdjustment: 0,
        dirtyBounds: null,
      });

      expect(
        applyFlattenPlateauDragPath({
          grid,
          points: [
            { worldX: -250, worldZ: -250 },
            { worldX: -270, worldZ: -270 },
          ],
        }),
      ).toEqual({
        affectedCellCount: 0,
        targetHeightUsed: 0,
        maxAdjustment: 0,
        dirtyBounds: null,
      });

      for (let i = 0; i < grid.heights.length; i += 1) {
        expect(grid.heights[i]).toBe(2.5);
      }
    });
  });
});
