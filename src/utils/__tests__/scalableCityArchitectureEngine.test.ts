import { describe, expect, it } from 'vitest';
import {
  isOnSettlementRoadCorridor,
  sampleTerrainElevation,
} from '../realisticNatureTerrainEngine';
import {
  computeBuildingVisualTierProfile,
  computeScalableCityDistrictLayout,
} from '../scalableCityArchitectureEngine';

describe('scalableCityArchitectureEngine', () => {
  it('generates at least 60 distinct houses with eraTier 1 and zero stone castle walls for a Level 1 village', () => {
    const layout = computeScalableCityDistrictLayout({
      cityLevel: 1,
      population: 50,
      settlementRadius: 12,
      seed: 108,
    });

    expect(layout.eraTier).toBe(1);
    expect(layout.houseCount).toBeGreaterThanOrEqual(60);
    expect(layout.houses.length).toBe(layout.houseCount);
    expect(layout.wallSegments.length).toBe(0);

    const uniqueCoords = new Set(
      layout.houses.map((h) => `${h.x.toFixed(3)},${h.z.toFixed(3)}`),
    );
    expect(uniqueCoords.size).toBe(layout.houses.length);
  });

  it('scales seamlessly past 100 and up to 1000+ houses (capped at 1200) with eraTier 5 and perimeter walls/towers', () => {
    const midTown = computeScalableCityDistrictLayout({
      cityLevel: 2,
      population: 400,
      settlementRadius: 16,
      seed: 108,
    });
    expect(midTown.houseCount).toBeGreaterThan(100);
    expect(midTown.eraTier).toBe(2);

    const metropolis = computeScalableCityDistrictLayout({
      cityLevel: 5,
      population: 15000,
      settlementRadius: 24,
      seed: 108,
    });
    expect(metropolis.eraTier).toBe(5);
    expect(metropolis.houseCount).toBeGreaterThanOrEqual(1000);
    expect(metropolis.houseCount).toBeLessThanOrEqual(1200);
    expect(metropolis.houses.length).toBe(metropolis.houseCount);
    expect(metropolis.wallSegments.length).toBeGreaterThan(0);
    expect(metropolis.wallSegments.some((seg) => seg.isTower)).toBe(true);
    expect(metropolis.wallSegments.some((seg) => !seg.isTower)).toBe(true);

    const megaCap = computeScalableCityDistrictLayout({
      cityLevel: 25,
      population: 5000000,
      settlementRadius: 36,
      seed: 108,
    });
    expect(megaCap.houseCount).toBe(1200);
    expect(megaCap.houses.length).toBe(1200);
  });

  it('places zero houses inside innerClearRadius so the central plaza and plots remain unobstructed', () => {
    const settlementRadius = 18;
    const innerClearRadius = 7.5;
    const layout = computeScalableCityDistrictLayout({
      cityLevel: 4,
      population: 4500,
      settlementRadius,
      innerClearRadius,
      seed: 77,
    });

    for (const house of layout.houses) {
      const radialDist = Math.hypot(house.x, house.z);
      expect(radialDist).toBeGreaterThanOrEqual(innerClearRadius);
    }
  });

  it('places zero houses or wall segments inside the 4 cardinal road corridors', () => {
    const settlementRadius = 20;
    const layout = computeScalableCityDistrictLayout({
      cityLevel: 5,
      population: 12000,
      settlementRadius,
      seed: 333,
    });

    for (const house of layout.houses) {
      expect(isOnSettlementRoadCorridor(house.x, house.z, settlementRadius)).toBe(false);
    }

    for (const seg of layout.wallSegments) {
      expect(isOnSettlementRoadCorridor(seg.x, seg.z, settlementRadius)).toBe(false);
    }
  });

  it('snaps all city houses flush onto sampleTerrainElevation', () => {
    const settlementRadius = 15;
    const seed = 512;
    const layout = computeScalableCityDistrictLayout({
      cityLevel: 3,
      population: 1800,
      settlementRadius,
      seed,
    });

    for (const house of layout.houses) {
      const expectedY = sampleTerrainElevation(house.x, house.z, settlementRadius, seed);
      expect(house.y).toBeCloseTo(expectedY, 6);
    }
  });

  it('produces a humble Level 1 structure in computeBuildingVisualTierProfile', () => {
    const lv1 = computeBuildingVisualTierProfile('town_hall', 1);

    expect(lv1.level).toBe(1);
    expect(lv1.stories).toBe(1);
    expect(lv1.hasSideWings).toBe(false);
    expect(lv1.hasCornerTowers).toBe(false);
    expect(lv1.hasGrandDome).toBe(false);
    expect(lv1.hasGildedSpireAndAura).toBe(false);
  });

  it('strictly increases footprintScale, heightScale, and stories monotonically from Level 1 to Level 5', () => {
    const profiles = [1, 2, 3, 4, 5].map((lvl) =>
      computeBuildingVisualTierProfile('town_hall', lvl),
    );

    for (let i = 1; i < profiles.length; i += 1) {
      expect(profiles[i].footprintScale).toBeGreaterThan(profiles[i - 1].footprintScale);
      expect(profiles[i].heightScale).toBeGreaterThan(profiles[i - 1].heightScale);
      expect(profiles[i].stories).toBeGreaterThan(profiles[i - 1].stories);
    }

    expect(profiles[4].hasSideWings).toBe(true);
    expect(profiles[4].hasCornerTowers).toBe(true);
    expect(profiles[4].hasGrandDome).toBe(true);
    expect(profiles[4].hasGildedSpireAndAura).toBe(true);
  });

  it('assigns distinct roof and accent palettes to different building types', () => {
    const types = ['town_hall', 'barracks', 'market', 'forge', 'academy'] as const;
    const profiles = types.map((type) => computeBuildingVisualTierProfile(type, 3));

    const roofHexes = new Set(profiles.map((p) => p.roofHex));
    const accentHexes = new Set(profiles.map((p) => p.accentHex));

    expect(roofHexes.size).toBe(types.length);
    expect(accentHexes.size).toBe(types.length);
  });

  it('is deterministically repeatable for identical inputs and produces distinct layouts for different seeds', () => {
    const a = computeScalableCityDistrictLayout({
      cityLevel: 3,
      population: 1600,
      settlementRadius: 16,
      seed: 101,
    });
    const b = computeScalableCityDistrictLayout({
      cityLevel: 3,
      population: 1600,
      settlementRadius: 16,
      seed: 101,
    });
    const c = computeScalableCityDistrictLayout({
      cityLevel: 3,
      population: 1600,
      settlementRadius: 16,
      seed: 202,
    });

    expect(a).toEqual(b);
    expect(a.houses[0].x).not.toBe(c.houses[0].x);
  });

  it('safely guards against NaN, Infinity, negative, and empty inputs across exported functions', () => {
    const badLayout = computeScalableCityDistrictLayout({
      cityLevel: Number.NaN,
      population: -500,
      settlementRadius: Number.POSITIVE_INFINITY,
      innerClearRadius: -10,
      seed: Number.NaN,
    });

    expect(badLayout.eraTier).toBe(1);
    expect(badLayout.houseCount).toBeGreaterThanOrEqual(60);
    for (const house of badLayout.houses) {
      expect(Number.isFinite(house.x)).toBe(true);
      expect(Number.isFinite(house.y)).toBe(true);
      expect(Number.isFinite(house.z)).toBe(true);
      expect(Number.isFinite(house.width)).toBe(true);
      expect(Number.isFinite(house.height)).toBe(true);
      expect(Number.isFinite(house.depth)).toBe(true);
    }

    const emptyLayout = computeScalableCityDistrictLayout(null);
    expect(emptyLayout.houseCount).toBeGreaterThanOrEqual(60);

    const badProfile = computeBuildingVisualTierProfile('', Number.NaN);
    expect(badProfile.buildingType).toBe('town_hall');
    expect(badProfile.level).toBe(1);
    expect(Number.isFinite(badProfile.footprintScale)).toBe(true);
    expect(Number.isFinite(badProfile.heightScale)).toBe(true);

    const highClamped = computeBuildingVisualTierProfile('academy', Number.POSITIVE_INFINITY);
    expect(highClamped.level).toBe(1);

    const negClamped = computeBuildingVisualTierProfile('forge', -99);
    expect(negClamped.level).toBe(1);
  });
});
