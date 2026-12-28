import { describe, expect, it } from 'vitest';
import {
  computeRealisticNatureLayout,
  isOnSettlementRoadCorridor,
  sampleTerrainElevation,
} from '../realisticNatureTerrainEngine';

describe('realisticNatureTerrainEngine (Visual Overhaul Step 1)', () => {
  it('1. sampleTerrainElevation returns strictly 0 anywhere inside the flat settlement basin (r <= settlementRadius)', () => {
    const radius = 14;
    const samplePoints: Array<[number, number]> = [
      [0, 0],
      [radius * 0.5, 0],
      [0, -radius * 0.75],
      [radius * 0.65, radius * 0.65],
      [-radius, 0],
      [0, radius],
      [radius * 0.707, -radius * 0.707],
    ];

    for (const [x, z] of samplePoints) {
      expect(sampleTerrainElevation(x, z, radius, 42)).toBe(0);
    }
  });

  it('2. sampleTerrainElevation produces gentle non-zero rolling hills beyond the settlement perimeter', () => {
    const radius = 12;
    const outerSamples: Array<[number, number]> = [
      [radius * 1.4, radius * 1.1],
      [-radius * 1.8, radius * 0.9],
      [radius * 0.8, -radius * 2.1],
      [-radius * 1.6, -radius * 1.7],
    ];

    const elevations = outerSamples.map(([x, z]) => sampleTerrainElevation(x, z, radius, 42));
    for (const h of elevations) {
      expect(Number.isFinite(h)).toBe(true);
      expect(h).toBeGreaterThan(0);
      expect(h).toBeLessThan(18);
    }

    // Hills should vary organically across different angles/distances
    expect(Math.max(...elevations) - Math.min(...elevations)).toBeGreaterThan(0.1);
  });

  it('3. isOnSettlementRoadCorridor accurately identifies cardinal road corridors vs off-road meadow areas', () => {
    const radius = 12;

    // On cardinal axes (N/S/E/W)
    expect(isOnSettlementRoadCorridor(0, 18, radius)).toBe(true);
    expect(isOnSettlementRoadCorridor(0, -20, radius)).toBe(true);
    expect(isOnSettlementRoadCorridor(16, 0.5, radius)).toBe(true);
    expect(isOnSettlementRoadCorridor(-19, -0.4, radius)).toBe(true);

    // Off-road diagonal meadow areas
    expect(isOnSettlementRoadCorridor(10, 10, radius)).toBe(false);
    expect(isOnSettlementRoadCorridor(-14, 12, radius)).toBe(false);
    expect(isOnSettlementRoadCorridor(8.5, -11, radius)).toBe(false);
  });

  it('4. computeRealisticNatureLayout places zero trees inside the buildable settlement core (r < settlementRadius * 1.1)', () => {
    const radius = 15;
    const layout = computeRealisticNatureLayout({ settlementRadius: radius, seed: 77 });

    expect(layout.trees.length).toBeGreaterThanOrEqual(36);
    for (const tree of layout.trees) {
      const r = Math.hypot(tree.x, tree.z);
      expect(r).toBeGreaterThanOrEqual(radius * 1.1);
      expect(r).toBeLessThanOrEqual(layout.config.worldRadius);
    }
  });

  it('5. computeRealisticNatureLayout keeps trees and boulders clear of road corridors', () => {
    const radius = 12;
    const layout = computeRealisticNatureLayout({
      settlementRadius: radius,
      treeCount: 96,
      boulderCount: 38,
      seed: 108,
    });

    for (const tree of layout.trees) {
      expect(isOnSettlementRoadCorridor(tree.x, tree.z, radius)).toBe(false);
    }
    for (const boulder of layout.boulders) {
      expect(isOnSettlementRoadCorridor(boulder.x, boulder.z, radius)).toBe(false);
      expect(Math.hypot(boulder.x, boulder.z)).toBeGreaterThanOrEqual(radius * 1.08);
    }
  });

  it('6. trees include all 3 natural species (oak, pine, cypress) with valid hex tints and bounded scales (0.75..1.65)', () => {
    const layout = computeRealisticNatureLayout({ treeCount: 48, seed: 19 });
    const speciesSet = new Set(layout.trees.map((t) => t.species));

    expect(speciesSet.has('oak')).toBe(true);
    expect(speciesSet.has('pine')).toBe(true);
    expect(speciesSet.has('cypress')).toBe(true);

    for (const tree of layout.trees) {
      expect(tree.foliageTintHex).toMatch(/^#[0-9a-f]{6}$/i);
      expect(tree.scale).toBeGreaterThanOrEqual(0.75);
      expect(tree.scale).toBeLessThanOrEqual(1.65);
      expect(Number.isFinite(tree.rotationY)).toBe(true);
      expect(Number.isFinite(tree.swayPhase)).toBe(true);
    }
  });

  it('7. every tree, boulder, and grass tuft y matches sampleTerrainElevation at its (x, z)', () => {
    const layout = computeRealisticNatureLayout({ settlementRadius: 16, seed: 303 });
    const { settlementRadius, seed } = layout.config;

    for (const tree of layout.trees) {
      expect(tree.y).toBeCloseTo(sampleTerrainElevation(tree.x, tree.z, settlementRadius, seed), 10);
    }
    for (const boulder of layout.boulders) {
      expect(boulder.y).toBeCloseTo(sampleTerrainElevation(boulder.x, boulder.z, settlementRadius, seed), 10);
    }
    for (const tuft of layout.grassTufts) {
      expect(tuft.y).toBeCloseTo(sampleTerrainElevation(tuft.x, tuft.z, settlementRadius, seed), 10);
    }
  });

  it('8. counts clamp safely within mobile-safe bounds even when huge or negative counts are passed', () => {
    const huge = computeRealisticNatureLayout({
      settlementRadius: 999,
      treeCount: 99999,
      boulderCount: 5000,
      grassTuftCount: 10000,
    });
    expect(huge.config.settlementRadius).toBe(60);
    expect(huge.config.treeCount).toBe(110);
    expect(huge.config.boulderCount).toBe(42);
    expect(huge.config.grassTuftCount).toBe(120);
    expect(huge.trees).toHaveLength(110);
    expect(huge.boulders).toHaveLength(42);
    expect(huge.grassTufts).toHaveLength(120);

    const tiny = computeRealisticNatureLayout({
      settlementRadius: 1,
      treeCount: -20,
      boulderCount: 0,
      grassTuftCount: -5,
    });
    expect(tiny.config.settlementRadius).toBe(6);
    expect(tiny.config.treeCount).toBe(36);
    expect(tiny.config.boulderCount).toBe(14);
    expect(tiny.config.grassTuftCount).toBe(40);
    expect(tiny.trees).toHaveLength(36);
    expect(tiny.boulders).toHaveLength(14);
    expect(tiny.grassTufts).toHaveLength(40);
  });

  it('9. guarantees deterministic repeatability for identical seeds and distinct layouts for different seeds', () => {
    const a1 = computeRealisticNatureLayout({ settlementRadius: 14, seed: 512 });
    const a2 = computeRealisticNatureLayout({ settlementRadius: 14, seed: 512 });
    const b = computeRealisticNatureLayout({ settlementRadius: 14, seed: 999 });

    expect(a1).toEqual(a2);
    expect(a1.trees[0].x).not.toBe(b.trees[0].x);
    expect(a1.boulders[0].z).not.toBe(b.boulders[0].z);
  });

  it('10. guards against NaN, Infinity, negative, and empty inputs across all exported functions', () => {
    expect(sampleTerrainElevation(Number.NaN, 10, 12, 42)).toBe(0);
    expect(sampleTerrainElevation(10, Number.POSITIVE_INFINITY, 12, 42)).toBe(0);
    expect(Number.isFinite(sampleTerrainElevation(25, 25, Number.NaN, Number.NaN))).toBe(true);

    expect(isOnSettlementRoadCorridor(Number.NaN, 0, 12)).toBe(false);
    expect(isOnSettlementRoadCorridor(0, Number.NEGATIVE_INFINITY, -5)).toBe(false);

    const safeEmpty = computeRealisticNatureLayout(undefined);
    const safeNull = computeRealisticNatureLayout(null);
    const safeBad = computeRealisticNatureLayout({
      settlementRadius: Number.NaN,
      worldRadius: Number.NEGATIVE_INFINITY,
      seed: Number.NaN,
      treeCount: Number.POSITIVE_INFINITY,
      boulderCount: Number.NaN,
      grassTuftCount: -999,
    });

    expect(safeEmpty).toEqual(safeNull);
    expect(safeBad.config.settlementRadius).toBe(12);
    expect(Number.isFinite(safeBad.config.worldRadius)).toBe(true);
    expect(safeBad.trees).toHaveLength(64);
    expect(safeBad.boulders).toHaveLength(24);
    expect(safeBad.grassTufts).toHaveLength(40);
    for (const tree of safeBad.trees) {
      expect(Number.isFinite(tree.x)).toBe(true);
      expect(Number.isFinite(tree.y)).toBe(true);
      expect(Number.isFinite(tree.z)).toBe(true);
    }
  });
});
