import { describe, expect, it } from 'vitest';
import { computeBuildingTerraceFoundation } from '../worldPhysics3D';
import {
  computeSettlementRoadNetworkLayout,
  sampleRoadTileSurfaceY,
} from '../settlementRoadNetworkEngine';

describe('computeBuildingTerraceFoundation', () => {
  it('places floor at maxY + 0.08 and plinth covering maxY - minY + 0.45 on steep sloped terrain', () => {
    const steepSlope = (x: number, z: number) => 0.4 * x - 0.25 * z + 1.5;
    const radius = 2.0;
    const res = computeBuildingTerraceFoundation(steepSlope, 5, -3, radius);

    // Sample all 8 corners + center independently to verify safety invariant
    const samples: number[] = [steepSlope(5, -3)];
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2;
      samples.push(steepSlope(5 + Math.cos(ang) * radius, -3 + Math.sin(ang) * radius));
    }
    const expectedMin = Math.min(...samples);
    const expectedMax = Math.max(...samples);
    const expectedSlope = expectedMax - expectedMin;

    expect(res.sampleCount).toBe(9);
    expect(res.minY).toBeCloseTo(expectedMin, 6);
    expect(res.maxY).toBeCloseTo(expectedMax, 6);
    expect(res.slopeDelta).toBeCloseTo(expectedSlope, 6);
    expect(res.floorY).toBeGreaterThanOrEqual(expectedMax + 0.08 - 1e-6);
    expect(res.floorY).toBeCloseTo(expectedMax + 0.08, 6);
    expect(res.plinthHeight).toBeGreaterThanOrEqual(expectedSlope + 0.45 - 1e-6);
    expect(res.plinthHeight).toBeCloseTo(expectedSlope + 0.45, 6);
    // Downhill bottom edge must lie strictly beneath expectedMin
    expect(res.floorY - res.plinthHeight).toBeLessThan(expectedMin);
  });

  it('returns safe baseline floor and plinth on flat terrain and zero radius', () => {
    const flat = () => 12;
    const res = computeBuildingTerraceFoundation(flat, 0, 0, 0);
    expect(res.sampleCount).toBe(1);
    expect(res.slopeDelta).toBe(0);
    expect(res.floorY).toBeCloseTo(12.08, 6);
    expect(res.plinthHeight).toBeCloseTo(0.45, 6);
  });

  it('converts world coordinates to local space cleanly when referenceWorldY and localScale are supplied', () => {
    const slope = (x: number) => 20 + x * 0.5;
    const res = computeBuildingTerraceFoundation(slope, 0, 0, 10, {
      referenceWorldY: 20,
      localScale: 10,
      floorMargin: 0.08,
      plinthDepthMargin: 0.45,
    });
    expect(res.minY).toBeCloseTo(-0.5, 6);
    expect(res.maxY).toBeCloseTo(0.5, 6);
    expect(res.slopeDelta).toBeCloseTo(1.0, 6);
    expect(res.floorY).toBeCloseTo(0.58, 6);
    expect(res.plinthHeight).toBeCloseTo(1.45, 6);
  });

  it('handles NaN, Infinity, undefined height functions, and negative radius safely', () => {
    const noisy = (x: number) => (x === 0 ? Number.NaN : Number.POSITIVE_INFINITY);
    const resNoisy = computeBuildingTerraceFoundation(noisy, Number.NaN, Number.POSITIVE_INFINITY, -5);
    expect(Number.isFinite(resNoisy.floorY)).toBe(true);
    expect(Number.isFinite(resNoisy.plinthHeight)).toBe(true);
    expect(resNoisy.plinthHeight).toBeGreaterThanOrEqual(0.45);
    expect(resNoisy.sampleCount).toBe(0);

    const resMissing = computeBuildingTerraceFoundation(undefined, 1, 2, 3);
    expect(resMissing.floorY).toBeCloseTo(0.08, 6);
    expect(resMissing.plinthHeight).toBeCloseTo(0.45, 6);
    expect(resMissing.sampleCount).toBe(0);
  });

  it('is deterministic across repeated calls', () => {
    const terrain = (x: number, z: number) => Math.sin(x * 0.3) + Math.cos(z * 0.25);
    const a = computeBuildingTerraceFoundation(terrain, 4.2, -7.1, 3.5);
    const b = computeBuildingTerraceFoundation(terrain, 4.2, -7.1, 3.5);
    expect(a).toEqual(b);
  });
});

describe('computeSettlementRoadNetworkLayout', () => {
  it('generates only a compact central plaza collar at Lv.1', () => {
    const lv1 = computeSettlementRoadNetworkLayout(1);
    expect(lv1.townHallLevel).toBe(1);
    expect(lv1.ringRadius).toBe(0);
    expect(lv1.roadSegments.length).toBeGreaterThan(0);
    expect(lv1.roadSegments.every((s) => s.kind === 'plaza_ring')).toBe(true);
    expect(lv1.curbSegments.length).toBe(0);
  });

  it('generates 4 cardinal avenues, peripheral cobblestone ring alley with curbs, and workshop alleys for Lv.2..Lv.5', () => {
    for (let level = 2; level <= 5; level += 1) {
      const layout = computeSettlementRoadNetworkLayout(level, {
        builtWorkplaceKeys: ['market', 'fishing_dock', 'mine_shaft'],
      });
      const kinds = new Set(layout.roadSegments.map((s) => s.kind));
      expect(kinds.has('plaza_ring')).toBe(true);
      expect(kinds.has('cardinal_avenue')).toBe(true);
      expect(kinds.has('ring_alley')).toBe(true);
      expect(kinds.has('workshop_alley')).toBe(true);
      expect(layout.curbSegments.length).toBeGreaterThan(0);

      // Verify all 4 cardinal directions exist
      expect(layout.roadSegments.some((s) => s.id.startsWith('avenue_east_'))).toBe(true);
      expect(layout.roadSegments.some((s) => s.id.startsWith('avenue_west_'))).toBe(true);
      expect(layout.roadSegments.some((s) => s.id.startsWith('avenue_north_'))).toBe(true);
      expect(layout.roadSegments.some((s) => s.id.startsWith('avenue_south_'))).toBe(true);

      // Verify finite coordinates & positive dimensions
      for (const seg of layout.roadSegments) {
        expect(Number.isFinite(seg.x)).toBe(true);
        expect(Number.isFinite(seg.z)).toBe(true);
        expect(Number.isFinite(seg.rotationY)).toBe(true);
        expect(seg.length).toBeGreaterThan(0);
        expect(seg.width).toBeGreaterThan(0);
      }
      for (const curb of layout.curbSegments) {
        expect(Number.isFinite(curb.x)).toBe(true);
        expect(Number.isFinite(curb.z)).toBe(true);
        expect(curb.height).toBeGreaterThan(0);
      }
      expect(layout.totalInstances).toBe(layout.roadSegments.length + layout.curbSegments.length);
    }
  });

  it('connects side alleys only to explicitly built outer workshops', () => {
    const withoutMarket = computeSettlementRoadNetworkLayout(3, {
      builtWorkplaceKeys: ['mine_shaft'],
    });
    expect(withoutMarket.roadSegments.some((s) => s.id.startsWith('alley_wp_market_'))).toBe(false);
    expect(withoutMarket.roadSegments.some((s) => s.id.startsWith('alley_wp_mine_shaft_'))).toBe(true);

    const withMarket = computeSettlementRoadNetworkLayout(3, {
      builtWorkplaceKeys: ['market', 'mine_shaft'],
    });
    expect(withMarket.roadSegments.some((s) => s.id.startsWith('alley_wp_market_'))).toBe(true);
  });

  it('is deterministic and guards non-finite inputs', () => {
    const bad = computeSettlementRoadNetworkLayout(Number.NaN, {
      plazaRadius: Number.NEGATIVE_INFINITY,
      maxSegmentLength: 0,
      surfaceOffset: -2,
    });
    expect(bad.townHallLevel).toBe(1);
    expect(Number.isFinite(bad.plazaRadius)).toBe(true);
    expect(bad.surfaceOffset).toBeGreaterThan(0);

    const r1 = computeSettlementRoadNetworkLayout(4);
    const r2 = computeSettlementRoadNetworkLayout(4);
    expect(r1).toEqual(r2);
  });

  it('sampleRoadTileSurfaceY stays offset +0.06 above terrain slope and resists NaN', () => {
    const slope = (wx: number, wz: number) => 10 + wx * 0.1 + wz * 0.05;
    const y = sampleRoadTileSurfaceY(slope, 0, 0, 10, 10, 2, 1, 0.06);
    // worldX = 20, worldZ = 10 -> rawY = 12.5 -> localY = 0.25 -> +0.06 = 0.31
    expect(y).toBeCloseTo(0.31, 6);

    const bad = sampleRoadTileSurfaceY(() => Number.NaN, 0, 0, 0, 10, 1, 1, 0.06);
    expect(bad).toBeCloseTo(0.06, 6);
  });
});
