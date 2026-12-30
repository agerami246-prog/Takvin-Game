import { describe, expect, it } from 'vitest';
import {
  buildRivalCityLayoutPlan,
  computeRivalCityGrowthState,
  evaluateRivalCityLodInPlace,
  type RivalCityLodResult,
} from '../rivalCityGrowthEngine';

describe('rivalCityGrowthEngine', () => {
  it('progresses rival cities autonomously from Level 1 to Level 5 over game years', () => {
    const y1 = computeRivalCityGrowthState({
      cityId: 'city_alpha',
      gameYear: 1,
      baseGuardPower: 100,
      seed: 101,
    });
    const y12 = computeRivalCityGrowthState({
      cityId: 'city_alpha',
      gameYear: 12,
      baseGuardPower: 100,
      seed: 101,
    });
    const y28 = computeRivalCityGrowthState({
      cityId: 'city_alpha',
      gameYear: 28,
      baseGuardPower: 100,
      seed: 101,
    });
    const y48 = computeRivalCityGrowthState({
      cityId: 'city_alpha',
      gameYear: 48,
      baseGuardPower: 100,
      seed: 101,
    });
    const y75 = computeRivalCityGrowthState({
      cityId: 'city_alpha',
      gameYear: 75,
      baseGuardPower: 100,
      seed: 101,
    });

    expect(y1.level).toBe(1);
    expect(y1.townHallKey).toBe('town_hall_lv1');
    expect(y1.hasPerimeterWalls).toBe(false);

    expect(y12.level).toBe(2);
    expect(y12.townHallKey).toBe('town_hall_lv2');

    expect(y28.level).toBe(3);
    expect(y28.townHallKey).toBe('town_hall_lv3');
    expect(y28.hasPerimeterWalls).toBe(true);
    expect(y28.isFullFortifiedPerimeter).toBe(false);

    expect(y48.level).toBe(4);
    expect(y48.townHallKey).toBe('town_hall_lv4');
    expect(y48.isFullFortifiedPerimeter).toBe(true);

    expect(y75.level).toBe(5);
    expect(y75.townHallKey).toBe('town_hall_lv5');
    expect(y75.estimatedPopulation).toBeGreaterThan(y1.estimatedPopulation);
    expect(y75.cityFootprintRadius).toBeGreaterThan(y1.cityFootprintRadius);
  });

  it('builds tier-accurate building plans for Lv.1 through Lv.5', () => {
    const lv1 = buildRivalCityLayoutPlan({ level: 1, seed: 7 });
    expect(lv1.townHallKey).toBe('town_hall_lv1');
    expect(lv1.houseCount).toBeGreaterThanOrEqual(3);
    expect(lv1.houseCount).toBeLessThanOrEqual(4);
    expect(lv1.treeCount).toBeGreaterThan(0);
    expect(lv1.wallTowerCount).toBe(0);

    const lv2 = buildRivalCityLayoutPlan({ level: 2, seed: 7 });
    expect(lv2.townHallKey).toBe('town_hall_lv2');
    expect(lv2.houseCount).toBeGreaterThanOrEqual(6);
    expect(lv2.houseCount).toBeLessThanOrEqual(8);
    expect(lv2.structures.some((s) => s.buildingKey === 'market')).toBe(true);
    expect(lv2.structures.some((s) => s.buildingKey === 'blacksmith')).toBe(true);

    const lv3 = buildRivalCityLayoutPlan({ level: 3, seed: 7 });
    expect(lv3.townHallKey).toBe('town_hall_lv3');
    expect(lv3.houseCount).toBeGreaterThanOrEqual(10);
    expect(lv3.structures.some((s) => s.buildingKey === 'barracks')).toBe(true);
    expect(lv3.wallTowerCount).toBeGreaterThanOrEqual(4);
    expect(lv3.wallSegments.length).toBe(lv3.wallTowerCount - 1);

    const lv4 = buildRivalCityLayoutPlan({ level: 4, seed: 7 });
    expect(lv4.townHallKey).toBe('town_hall_lv4');
    expect(lv4.houseCount).toBeGreaterThan(lv3.houseCount);
    expect(lv4.structures.some((s) => s.buildingKey === 'academy')).toBe(true);
    expect(lv4.structures.some((s) => s.buildingKey === 'landmark')).toBe(true);
    expect(lv4.wallTowerCount).toBeGreaterThan(lv3.wallTowerCount);

    const lv5 = buildRivalCityLayoutPlan({ level: 5, seed: 7 });
    expect(lv5.townHallKey).toBe('town_hall_lv5');
    expect(lv5.houseCount).toBeGreaterThan(lv4.houseCount);
    expect(lv5.structures.some((s) => s.buildingKey === 'academy')).toBe(true);
    expect(lv5.structures.some((s) => s.buildingKey === 'landmark')).toBe(true);
    expect(lv5.wallTowerCount).toBeGreaterThanOrEqual(lv4.wallTowerCount);
  });

  it('evaluates mobile distance LOD in place with zero allocations and hides minor props/citizens beyond medium distance', () => {
    const out: RivalCityLodResult = {
      band: 'near',
      showCity: true,
      showDistricts: true,
      showMinorProps: true,
      showCitizens: true,
      animateCitizens: true,
      animateMotes: true,
    };

    const nearRes = evaluateRivalCityLodInPlace(120 * 120, 'low', out);
    expect(nearRes).toBe(out);
    expect(out.band).toBe('near');
    expect(out.showCity).toBe(true);
    expect(out.showMinorProps).toBe(true);
    expect(out.showCitizens).toBe(true);
    expect(out.animateCitizens).toBe(true);

    evaluateRivalCityLodInPlace(480 * 480, 'low', out);
    expect(out.band).toBe('far');
    expect(out.showCity).toBe(true);
    expect(out.showMinorProps).toBe(false);
    expect(out.showCitizens).toBe(false);
    expect(out.animateCitizens).toBe(false);

    evaluateRivalCityLodInPlace(900 * 900, 'low', out);
    expect(out.band).toBe('culled');
    expect(out.showCity).toBe(false);

    // High quality still hides minor props & citizens beyond medium distance
    evaluateRivalCityLodInPlace(750 * 750, 'high', out);
    expect(out.band).toBe('far');
    expect(out.showCity).toBe(true);
    expect(out.showMinorProps).toBe(false);
    expect(out.showCitizens).toBe(false);
  });

  it('guards NaN, Infinity, and missing inputs safely', () => {
    const state = computeRivalCityGrowthState({
      gameYear: Number.NaN,
      baseGuardPower: Number.NEGATIVE_INFINITY,
      playerLevel: Number.NaN,
      seed: Number.POSITIVE_INFINITY,
    });
    expect(state.level).toBe(1);
    expect(Number.isFinite(state.estimatedPopulation)).toBe(true);
    expect(Number.isFinite(state.cityFootprintRadius)).toBe(true);
  });
});
