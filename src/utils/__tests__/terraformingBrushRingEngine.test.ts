import { describe, expect, it } from 'vitest';
import {
  createLivingTerrainGrid,
  setTerrainHeight,
} from '../livingTerrainGridEngine';
import { gridToWorldCoords } from '../livingTerrainMeshEngine';
import {
  DEFAULT_BRUSH_RING_COLORS,
  DEFAULT_BRUSH_RING_RADIUS,
  TERRAFORMING_BRUSH_RING_SCHEMA_VERSION,
  evaluateBrushRingPulse,
  resolveBrushRingTransform,
  sampleTerrainHeightBilinear,
  sampleTerrainNormalAtWorld,
  writeTerrainNormalAtWorld,
} from '../terraformingBrushRingEngine';

describe('terraformingBrushRingEngine — Phase 7 Slope-Aligned Luminous Ground Brush Ring', () => {
  it('preserves schemaVersion 2 and exports default gold-cyan luminous colors', () => {
    expect(TERRAFORMING_BRUSH_RING_SCHEMA_VERSION).toBe(2);
    expect(DEFAULT_BRUSH_RING_COLORS).toEqual({
      primaryHex: '#FBBF24',
      haloHex: '#38BDF8',
    });
  });

  describe('sampleTerrainHeightBilinear', () => {
    it('accurately interpolates 1D and 2D midpoints between 4 surrounding grid cells', () => {
      const grid = createLivingTerrainGrid({
        width: 8,
        height: 8,
        cellSize: 2,
        minHeight: -20,
        maxHeight: 20,
      });

      setTerrainHeight(grid, 2, 2, 2);
      setTerrainHeight(grid, 3, 2, 6);
      setTerrainHeight(grid, 2, 3, 4);
      setTerrainHeight(grid, 3, 3, 12);

      const p00 = gridToWorldCoords(grid, 2, 2);
      const p10 = gridToWorldCoords(grid, 3, 2);
      const p01 = gridToWorldCoords(grid, 2, 3);
      const p11 = gridToWorldCoords(grid, 3, 3);

      // Exact cell corners
      expect(sampleTerrainHeightBilinear(grid, p00.worldX, p00.worldZ)).toBeCloseTo(2, 5);
      expect(sampleTerrainHeightBilinear(grid, p10.worldX, p10.worldZ)).toBeCloseTo(6, 5);
      expect(sampleTerrainHeightBilinear(grid, p01.worldX, p01.worldZ)).toBeCloseTo(4, 5);
      expect(sampleTerrainHeightBilinear(grid, p11.worldX, p11.worldZ)).toBeCloseTo(12, 5);

      // X-edge midpoint between (2,2)=2 and (3,2)=6 -> 4
      const midX = (p00.worldX + p10.worldX) * 0.5;
      expect(sampleTerrainHeightBilinear(grid, midX, p00.worldZ)).toBeCloseTo(4, 5);

      // Z-edge midpoint between (2,2)=2 and (2,3)=4 -> 3
      const midZ = (p00.worldZ + p01.worldZ) * 0.5;
      expect(sampleTerrainHeightBilinear(grid, p00.worldX, midZ)).toBeCloseTo(3, 5);

      // Quad center: (2 + 6 + 4 + 12) / 4 = 6
      expect(sampleTerrainHeightBilinear(grid, midX, midZ)).toBeCloseTo(6, 5);
    });

    it('safely guards NaN, Infinity, and clamps out-of-bounds coordinates', () => {
      const grid = createLivingTerrainGrid({
        width: 8,
        height: 8,
        cellSize: 1,
      });
      setTerrainHeight(grid, 0, 0, 3.5);
      setTerrainHeight(grid, 7, 7, 7.25);

      expect(sampleTerrainHeightBilinear(grid, Number.NaN, 0)).toBe(0);
      expect(sampleTerrainHeightBilinear(grid, 0, Number.POSITIVE_INFINITY)).toBe(0);
      expect(sampleTerrainHeightBilinear(grid, Number.NEGATIVE_INFINITY, Number.NaN)).toBe(0);

      // Far negative out-of-bounds clamps cleanly to corner (0, 0)
      expect(sampleTerrainHeightBilinear(grid, -999, -999)).toBeCloseTo(3.5, 5);
      // Far positive out-of-bounds clamps cleanly to corner (7, 7)
      expect(sampleTerrainHeightBilinear(grid, 999, 999)).toBeCloseTo(7.25, 5);
    });
  });

  describe('sampleTerrainNormalAtWorld & writeTerrainNormalAtWorld', () => {
    it('returns (0, 1, 0) on flat terrain and invalid coordinates', () => {
      const grid = createLivingTerrainGrid({
        width: 10,
        height: 10,
        cellSize: 1,
        initialHeight: 4,
      });

      const normal = sampleTerrainNormalAtWorld(grid, 0, 0);
      expect(normal).toEqual({ nx: 0, ny: 1, nz: 0 });

      const fallbackNormal = sampleTerrainNormalAtWorld(grid, Number.NaN, Number.POSITIVE_INFINITY);
      expect(fallbackNormal).toEqual({ nx: 0, ny: 1, nz: 0 });
    });

    it('returns a tilted unit-length vector (|n| ≈ 1) pointing perpendicular to a sloped ramp', () => {
      const grid = createLivingTerrainGrid({
        width: 12,
        height: 12,
        cellSize: 1,
        minHeight: -20,
        maxHeight: 20,
      });

      // Build a linear ramp rising along +X (slope dh/dx = 0.5) and rising along +Z (slope dh/dz = 0.25)
      for (let z = 0; z < grid.height; z += 1) {
        for (let x = 0; x < grid.width; x += 1) {
          const { worldX, worldZ } = gridToWorldCoords(grid, x, z);
          setTerrainHeight(grid, x, z, 0.5 * worldX + 0.25 * worldZ);
        }
      }

      const outVec = { x: 0, y: 0, z: 0 };
      writeTerrainNormalAtWorld(grid, 0, 0, outVec);
      const sampled = sampleTerrainNormalAtWorld(grid, 0, 0);

      expect(sampled.nx).toBeCloseTo(outVec.x, 6);
      expect(sampled.ny).toBeCloseTo(outVec.y, 6);
      expect(sampled.nz).toBeCloseTo(outVec.z, 6);

      const normLen = Math.hypot(sampled.nx, sampled.ny, sampled.nz);
      expect(normLen).toBeCloseTo(1, 6);

      // Since ramp rises toward +X and +Z, normal must tilt toward -X and -Z with positive Y
      expect(sampled.nx).toBeLessThan(0);
      expect(sampled.ny).toBeGreaterThan(0);
      expect(sampled.nz).toBeLessThan(0);

      // Dot product of surface normal with ramp tangent vectors T_x=(1, 0.5, 0) and T_z=(0, 0.25, 1) must be ~0
      const dotTx = sampled.nx * 1 + sampled.ny * 0.5 + sampled.nz * 0;
      const dotTz = sampled.nx * 0 + sampled.ny * 0.25 + sampled.nz * 1;
      expect(dotTx).toBeCloseTo(0, 5);
      expect(dotTz).toBeCloseTo(0, 5);
    });
  });

  describe('evaluateBrushRingPulse', () => {
    it('produces finite, smooth, bounded scale/opacity/hover values for both idle and pressed states', () => {
      const timestamps = [0, 0.25, 0.7, 1.4, 3.14, 10.5];

      for (const t of timestamps) {
        const idle = evaluateBrushRingPulse(t, false);
        const pressed = evaluateBrushRingPulse(t, true);

        expect(Number.isFinite(idle.scaleMultiplier)).toBe(true);
        expect(Number.isFinite(idle.primaryOpacity)).toBe(true);
        expect(Number.isFinite(idle.haloOpacity)).toBe(true);
        expect(Number.isFinite(idle.yHoverOffset)).toBe(true);

        expect(idle.scaleMultiplier).toBeGreaterThan(0.9);
        expect(idle.scaleMultiplier).toBeLessThan(1.1);
        expect(idle.primaryOpacity).toBeGreaterThanOrEqual(0.55);
        expect(idle.primaryOpacity).toBeLessThanOrEqual(0.78);
        expect(idle.haloOpacity).toBeGreaterThanOrEqual(0.18);
        expect(idle.haloOpacity).toBeLessThanOrEqual(0.36);
        expect(idle.yHoverOffset).toBeGreaterThan(0.02);
        expect(idle.yHoverOffset).toBeLessThan(0.08);

        // Pressed state boosts both primary and halo opacities cleanly
        expect(pressed.primaryOpacity).toBeGreaterThan(idle.primaryOpacity);
        expect(pressed.haloOpacity).toBeGreaterThan(idle.haloOpacity);
        expect(pressed.primaryOpacity).toBeLessThanOrEqual(1);
      }

      // Guard invalid elapsedSec inputs
      const guarded = evaluateBrushRingPulse(Number.NaN, false);
      expect(Number.isFinite(guarded.scaleMultiplier)).toBe(true);
      expect(Number.isFinite(guarded.primaryOpacity)).toBe(true);
      expect(Number.isFinite(guarded.haloOpacity)).toBe(true);
      expect(Number.isFinite(guarded.yHoverOffset)).toBe(true);
    });
  });

  describe('resolveBrushRingTransform', () => {
    it('returns valid finite transform data, in-bounds visibility, and default gold-cyan colors', () => {
      const grid = createLivingTerrainGrid({
        width: 16,
        height: 16,
        cellSize: 1,
        initialHeight: 3,
      });

      const snapshot = resolveBrushRingTransform({
        grid,
        worldX: 1.5,
        worldZ: -2.0,
        elapsedSec: 0.5,
        isActivePress: false,
      });

      expect(snapshot.visible).toBe(true);
      expect(snapshot.worldX).toBe(1.5);
      expect(snapshot.worldZ).toBe(-2.0);
      expect(snapshot.worldY).toBeCloseTo(3 + snapshot.pulse.yHoverOffset, 5);
      expect(snapshot.normalX).toBe(0);
      expect(snapshot.normalY).toBe(1);
      expect(snapshot.normalZ).toBe(0);
      expect(snapshot.radius).toBe(DEFAULT_BRUSH_RING_RADIUS);
      expect(snapshot.primaryHex).toBe(DEFAULT_BRUSH_RING_COLORS.primaryHex);
      expect(snapshot.haloHex).toBe(DEFAULT_BRUSH_RING_COLORS.haloHex);

      // Out-of-bounds or non-finite coordinates set visible: false safely
      const outOfBounds = resolveBrushRingTransform({
        grid,
        worldX: 500,
        worldZ: 500,
      });
      expect(outOfBounds.visible).toBe(false);

      const nonFinite = resolveBrushRingTransform({
        grid,
        worldX: Number.NaN,
        worldZ: 0,
      });
      expect(nonFinite.visible).toBe(false);
      expect(Number.isFinite(nonFinite.worldY)).toBe(true);
    });
  });
});
