import { describe, expect, it } from 'vitest';
import {
  TERRAIN_SOIL_TYPE,
  createLivingTerrainGrid,
  getTerrainHeight,
  setTerrainHeight,
} from '../livingTerrainGridEngine';
import { gridToWorldCoords, worldToGridCoords } from '../livingTerrainMeshEngine';
import { auditTerrainMeshSafety } from '../livingTerrainBoundsEngine';
import {
  DEFAULT_CHANNEL_FLATNESS,
  DEFAULT_DIG_BRUSH_RADIUS_WORLD,
  DEFAULT_DIG_BRUSH_STRENGTH,
  applyDigChannelBrush,
  applyDigChannelDragPath,
  evaluateChannelCarveFalloff,
} from '../terraformingDigChannelEngine';

describe('terraformingDigChannelEngine (Phase 10)', () => {
  describe('evaluateChannelCarveFalloff', () => {
    it('produces a flat-bottomed U-profile (1 inside channelFlatness), decreases smoothly to exact 0 at >= 1, and guards NaN/Infinity', () => {
      expect(DEFAULT_DIG_BRUSH_RADIUS_WORLD).toBe(2.4);
      expect(DEFAULT_DIG_BRUSH_STRENGTH).toBe(1.8);
      expect(DEFAULT_CHANNEL_FLATNESS).toBe(0.45);

      // Inside and below channelFlatness -> exact 1
      expect(evaluateChannelCarveFalloff(-0.3)).toBe(1);
      expect(evaluateChannelCarveFalloff(0)).toBe(1);
      expect(evaluateChannelCarveFalloff(0.25)).toBe(1);
      expect(evaluateChannelCarveFalloff(DEFAULT_CHANNEL_FLATNESS)).toBe(1);

      // At and outside outer boundary -> exact 0
      expect(evaluateChannelCarveFalloff(1)).toBe(0);
      expect(evaluateChannelCarveFalloff(1.4)).toBe(0);

      // Monotonic smoothstep drop across the channel bank (channelFlatness .. 1)
      const bankSamples = [DEFAULT_CHANNEL_FLATNESS, 0.55, 0.7, 0.85, 0.95, 1];
      for (let i = 1; i < bankSamples.length; i += 1) {
        const prev = evaluateChannelCarveFalloff(bankSamples[i - 1]);
        const curr = evaluateChannelCarveFalloff(bankSamples[i]);
        expect(curr).toBeLessThan(prev);
        expect(curr).toBeGreaterThanOrEqual(0);
        expect(curr).toBeLessThanOrEqual(1);
      }

      // Guard NaN and Infinity
      expect(evaluateChannelCarveFalloff(Number.NaN)).toBe(0);
      expect(evaluateChannelCarveFalloff(Number.POSITIVE_INFINITY)).toBe(0);
      expect(evaluateChannelCarveFalloff(Number.NEGATIVE_INFINITY)).toBe(0);

      const fallbackWeight = evaluateChannelCarveFalloff(0.7, Number.NaN);
      const defaultWeight = evaluateChannelCarveFalloff(0.7, DEFAULT_CHANNEL_FLATNESS);
      expect(fallbackWeight).toBeCloseTo(defaultWeight, 6);
    });
  });

  describe('applyDigChannelBrush', () => {
    it('lowers terrain in-place (preserving grid.heights reference ===), carves a flat U-channel bed, and respects grid.minHeight and floorHeightLimit', () => {
      const grid = createLivingTerrainGrid({
        width: 32,
        height: 32,
        cellSize: 1,
        minHeight: -8,
        maxHeight: 16,
        initialHeight: 4,
      });
      const initialHeightsRef = grid.heights;
      const initialSlopesRef = grid.slopes;
      const initialSoilRef = grid.soilTypes;

      const center = gridToWorldCoords(grid, 16, 16);
      const result = applyDigChannelBrush({
        grid,
        worldX: center.worldX,
        worldZ: center.worldZ,
        radiusWorld: 3,
        strength: 2.5,
        channelFlatness: 0.5,
      });

      expect(grid.heights).toBe(initialHeightsRef);
      expect(grid.slopes).toBe(initialSlopesRef);
      expect(grid.soilTypes).toBe(initialSoilRef);

      expect(result.affectedCellCount).toBeGreaterThan(8);
      expect(result.deepestDeltaHeight).toBeCloseTo(2.5, 4);
      expect(result.minCarvedHeight).toBeCloseTo(1.5, 4);
      expect(result.dirtyBounds).not.toBeNull();

      // Flat inner bed: distance 0 and distance 1 (< 3 * 0.5 = 1.5) both get full carve
      const hCenter = getTerrainHeight(grid, 16, 16);
      const hBed = getTerrainHeight(grid, 17, 16);
      const hBank = getTerrainHeight(grid, 18, 16);
      const hOutside = getTerrainHeight(grid, 21, 16);

      expect(hCenter).toBeCloseTo(1.5, 4);
      expect(hBed).toBeCloseTo(1.5, 4);
      expect(hBank).toBeGreaterThan(hBed);
      expect(hBank).toBeLessThan(4);
      expect(hOutside).toBe(4);

      // Respects custom floorHeightLimit
      const clampedFloorRes = applyDigChannelBrush({
        grid,
        worldX: center.worldX,
        worldZ: center.worldZ,
        radiusWorld: 3,
        strength: 10,
        floorHeightLimit: 0.5,
      });
      expect(clampedFloorRes.minCarvedHeight).toBeCloseTo(0.5, 4);
      expect(getTerrainHeight(grid, 16, 16)).toBeCloseTo(0.5, 4);

      // Respects grid.minHeight when carving deeply without floorHeightLimit
      const deepRes = applyDigChannelBrush({
        grid,
        worldX: center.worldX,
        worldZ: center.worldZ,
        radiusWorld: 3,
        strength: 30,
      });
      expect(deepRes.minCarvedHeight).toBeCloseTo(-8, 4);
      expect(getTerrainHeight(grid, 16, 16)).toBeCloseTo(-8, 4);
    });

    it('keeps outer map borders tear-free and turns steep carved channel banks into TERRAIN_SOIL_TYPE.ROCK', () => {
      const grid = createLivingTerrainGrid({
        width: 24,
        height: 24,
        cellSize: 1,
        minHeight: -10,
        maxHeight: 12,
        initialHeight: 0,
      });

      const center = gridToWorldCoords(grid, 12, 12);
      applyDigChannelBrush({
        grid,
        worldX: center.worldX,
        worldZ: center.worldZ,
        radiusWorld: 2.6,
        strength: 4.5,
        rockSlopeThreshold: 0.55,
      });

      let rockCount = 0;
      for (let i = 0; i < grid.soilTypes.length; i += 1) {
        if (grid.soilTypes[i] === TERRAIN_SOIL_TYPE.ROCK) {
          rockCount += 1;
        }
      }
      expect(rockCount).toBeGreaterThan(4);

      // Dig right at map corner and verify safe rim protects outer border from tearing
      const corner = gridToWorldCoords(grid, 0, 0);
      applyDigChannelBrush({
        grid,
        worldX: corner.worldX,
        worldZ: corner.worldZ,
        radiusWorld: 3.5,
        strength: 6,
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
        initialHeight: 2,
      });

      expect(
        applyDigChannelBrush({
          grid,
          worldX: Number.NaN,
          worldZ: 0,
        }),
      ).toEqual({
        affectedCellCount: 0,
        deepestDeltaHeight: 0,
        minCarvedHeight: 0,
        dirtyBounds: null,
      });

      expect(
        applyDigChannelBrush({
          grid,
          worldX: 0,
          worldZ: 0,
          strength: 0,
        }),
      ).toEqual({
        affectedCellCount: 0,
        deepestDeltaHeight: 0,
        minCarvedHeight: 0,
        dirtyBounds: null,
      });

      expect(
        applyDigChannelBrush({
          grid,
          worldX: 0,
          worldZ: 0,
          radiusWorld: -1,
        }),
      ).toEqual({
        affectedCellCount: 0,
        deepestDeltaHeight: 0,
        minCarvedHeight: 0,
        dirtyBounds: null,
      });

      expect(
        applyDigChannelBrush({
          grid,
          worldX: -400,
          worldZ: 400,
          radiusWorld: 2.4,
          strength: 1.8,
        }),
      ).toEqual({
        affectedCellCount: 0,
        deepestDeltaHeight: 0,
        minCarvedHeight: 0,
        dirtyBounds: null,
      });

      for (let i = 0; i < grid.heights.length; i += 1) {
        expect(grid.heights[i]).toBe(2);
      }
    });
  });

  describe('applyDigChannelDragPath', () => {
    it('carves a continuous channel across a terraced ledge and returns the exact merged dirtyBounds', () => {
      const grid = createLivingTerrainGrid({
        width: 32,
        height: 32,
        cellSize: 1,
        minHeight: -8,
        maxHeight: 16,
        initialHeight: 0,
      });

      // Build an elevated terrace plateau across the interior (x: 6..25, z: 6..25) at height 5
      for (let z = 6; z <= 25; z += 1) {
        for (let x = 6; x <= 25; x += 1) {
          setTerrainHeight(grid, x, z, 5);
        }
      }

      const startWorld = gridToWorldCoords(grid, 8, 16);
      const endWorld = gridToWorldCoords(grid, 22, 16);

      const res = applyDigChannelDragPath({
        grid,
        points: [
          startWorld,
          startWorld, // duplicate point skipped cleanly
          { worldX: Number.POSITIVE_INFINITY, worldZ: 0 }, // non-finite skipped cleanly
          endWorld,
        ],
        radiusWorld: 2.4,
        strength: 2.2,
        stepSpacingWorld: 0.7,
        floorHeightLimit: 1.5,
      });

      expect(res.affectedCellCount).toBeGreaterThan(20);
      expect(res.deepestDeltaHeight).toBeGreaterThan(2);
      expect(res.minCarvedHeight).toBeLessThan(3);
      expect(res.dirtyBounds).not.toBeNull();

      if (res.dirtyBounds) {
        expect(res.dirtyBounds.minX).toBe(6);
        expect(res.dirtyBounds.maxX).toBe(24);
        expect(res.dirtyBounds.minZ).toBe(14);
        expect(res.dirtyBounds.maxZ).toBe(18);
      }

      // Verify the carved channel forms a continuous depressed trough from start through midpoint to end
      const midCoord = worldToGridCoords(
        grid,
        (startWorld.worldX + endWorld.worldX) * 0.5,
        startWorld.worldZ,
      );
      expect(getTerrainHeight(grid, 8, 16)).toBeLessThan(3);
      expect(getTerrainHeight(grid, midCoord.x, midCoord.z)).toBeLessThan(3);
      expect(getTerrainHeight(grid, 22, 16)).toBeLessThan(3);
      // Untouched terrace plateau next to the channel remains at height 5
      expect(getTerrainHeight(grid, 15, 10)).toBe(5);
    });

    it('safely returns empty result for empty, non-finite, or out-of-bounds drag paths', () => {
      const grid = createLivingTerrainGrid({
        width: 16,
        height: 16,
        cellSize: 1,
        initialHeight: 1,
      });

      expect(
        applyDigChannelDragPath({
          grid,
          points: [],
        }),
      ).toEqual({
        affectedCellCount: 0,
        deepestDeltaHeight: 0,
        minCarvedHeight: 0,
        dirtyBounds: null,
      });

      expect(
        applyDigChannelDragPath({
          grid,
          points: [
            { worldX: 300, worldZ: 300 },
            { worldX: 320, worldZ: 320 },
          ],
        }),
      ).toEqual({
        affectedCellCount: 0,
        deepestDeltaHeight: 0,
        minCarvedHeight: 0,
        dirtyBounds: null,
      });

      for (let i = 0; i < grid.heights.length; i += 1) {
        expect(grid.heights[i]).toBe(1);
      }
    });
  });
});
