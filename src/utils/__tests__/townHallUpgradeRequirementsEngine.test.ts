import { describe, expect, it } from 'vitest';
import { calculateDomesticLivestockBonus } from '../../data/wildlifeEconomy';
import {
  TOWN_HALL_BUILDING_LABELS_FA,
  TOWN_HALL_LIVESTOCK_LABEL_FA,
  TOWN_HALL_MANA_STONES_HINT_FA,
  TOWN_HALL_MANA_STONES_LABEL_FA,
  TOWN_HALL_MAX_LEVEL,
  TOWN_HALL_RESOURCE_LABELS_FA,
  evaluateTownHallUpgrade,
  executeTownHallUpgrade,
  getTownHallLevelRequirements,
  type TownHallRequirementItem,
} from '../townHallUpgradeRequirementsEngine';

function findReq(
  requirements: ReadonlyArray<TownHallRequirementItem>,
  kind: TownHallRequirementItem['kind'],
  key: string,
): TownHallRequirementItem | undefined {
  return requirements.find((item) => item.kind === kind && item.key === key);
}

describe('townHallUpgradeRequirementsEngine', () => {
  describe('getTownHallLevelRequirements', () => {
    it('defines Lv.1 -> Lv.2 requirements with Gold, Energy, house, farm, and water_mill plus Persian bonuses', () => {
      const lv1Reqs = getTownHallLevelRequirements(1);

      expect(lv1Reqs.fromLevel).toBe(1);
      expect(lv1Reqs.toLevel).toBe(2);
      expect(lv1Reqs.resources.gold).toBeGreaterThan(0);
      expect(lv1Reqs.resources.energy).toBeGreaterThan(0);
      expect(lv1Reqs.buildings.house).toBeGreaterThanOrEqual(1);
      expect(lv1Reqs.buildings.water_mill).toBeGreaterThanOrEqual(1);
      expect(lv1Reqs.buildings.farm).toBeGreaterThanOrEqual(1);
      expect(lv1Reqs.nextLevelBonusesFa.length).toBeGreaterThan(0);
      for (const bonus of lv1Reqs.nextLevelBonusesFa) {
        expect(bonus.trim().length).toBeGreaterThan(0);
      }
    });

    it('scales resource costs, population, and supporting buildings monotonically across Lv.1 -> Lv.5+ including barracks and lab', () => {
      const lv1 = getTownHallLevelRequirements(1);
      const lv2 = getTownHallLevelRequirements(2);
      const lv3 = getTownHallLevelRequirements(3);
      const lv4 = getTownHallLevelRequirements(4);
      const lv5 = getTownHallLevelRequirements(5);

      // Resource costs scale strictly upward
      expect(lv2.resources.gold).toBeGreaterThan(lv1.resources.gold);
      expect(lv3.resources.gold).toBeGreaterThan(lv2.resources.gold);
      expect(lv4.resources.gold).toBeGreaterThan(lv3.resources.gold);
      expect(lv5.resources.gold).toBeGreaterThan(lv4.resources.gold);

      expect(lv2.resources.energy).toBeGreaterThan(lv1.resources.energy);
      expect(lv3.resources.energy).toBeGreaterThan(lv2.resources.energy);
      expect(lv4.resources.energy).toBeGreaterThan(lv3.resources.energy);

      // Knowledge & water unlock at higher levels and scale up
      expect(lv2.resources.knowledge).toBeGreaterThan(0);
      expect(lv3.resources.knowledge).toBeGreaterThan(lv2.resources.knowledge);
      expect(lv4.resources.knowledge).toBeGreaterThan(lv3.resources.knowledge);

      expect(lv2.resources.water).toBeGreaterThan(0);
      expect(lv3.resources.water).toBeGreaterThan(lv2.resources.water);
      expect(lv4.resources.water).toBeGreaterThan(lv3.resources.water);

      // Supporting buildings scale cleanly: water_mill early, barracks mid, lab higher
      expect(lv1.buildings.water_mill).toBe(1);
      expect(lv2.buildings.water_mill).toBeGreaterThanOrEqual(lv1.buildings.water_mill ?? 0);
      expect(lv4.buildings.water_mill).toBeGreaterThan(lv1.buildings.water_mill ?? 0);

      expect(lv2.buildings.barracks).toBeGreaterThanOrEqual(1);
      expect(lv3.buildings.barracks).toBeGreaterThanOrEqual(lv2.buildings.barracks ?? 0);
      expect(lv3.buildings.lab).toBeGreaterThanOrEqual(1);
      expect(lv4.buildings.lab).toBeGreaterThanOrEqual(lv3.buildings.lab ?? 0);

      // Population scales cleanly for higher tiers
      expect(lv2.minPopulation).toBeGreaterThan(0);
      expect(lv3.minPopulation).toBeGreaterThan(lv2.minPopulation);
      expect(lv4.minPopulation).toBeGreaterThan(lv3.minPopulation);
      expect(lv5.minPopulation).toBeGreaterThan(lv4.minPopulation);
    });

    it('clamps NaN, Infinity, zero, and negative levels safely to Lv.1', () => {
      const baseline = getTownHallLevelRequirements(1);
      expect(getTownHallLevelRequirements(0)).toEqual(baseline);
      expect(getTownHallLevelRequirements(-4)).toEqual(baseline);
      expect(getTownHallLevelRequirements(Number.NaN)).toEqual(baseline);
      expect(getTownHallLevelRequirements(Number.POSITIVE_INFINITY)).toEqual(baseline);
      expect(getTownHallLevelRequirements(Number.NEGATIVE_INFINITY)).toEqual(baseline);
      expect(getTownHallLevelRequirements(1.9)).toEqual(baseline);
    });
  });

  describe('evaluateTownHallUpgrade', () => {
    it('blocks Lv.1 -> Lv.2 upgrade with accurate missing count and Persian blockingHintFa when only water_mill is missing', () => {
      const reqs = getTownHallLevelRequirements(1);
      const evaluation = evaluateTownHallUpgrade({
        currentLevel: 1,
        resources: {
          gold: reqs.resources.gold,
          energy: reqs.resources.energy,
        },
        buildingCounts: {
          house: reqs.buildings.house,
          farm: reqs.buildings.farm,
          water_mill: 0,
        },
      });

      expect(evaluation.currentLevel).toBe(1);
      expect(evaluation.nextLevel).toBe(2);
      expect(evaluation.maxLevel).toBe(TOWN_HALL_MAX_LEVEL);
      expect(evaluation.isMaxLevel).toBe(false);
      expect(evaluation.canUpgrade).toBe(false);
      expect(evaluation.totalCount).toBe(5); // gold, energy, house, water_mill, farm
      expect(evaluation.metCount).toBe(4);

      const waterMillItem = findReq(evaluation.requirements, 'building', 'water_mill');
      expect(waterMillItem).toBeDefined();
      expect(waterMillItem?.labelFa).toBe(TOWN_HALL_BUILDING_LABELS_FA.water_mill);
      expect(waterMillItem?.current).toBe(0);
      expect(waterMillItem?.required).toBe(1);
      expect(waterMillItem?.met).toBe(false);
      expect(waterMillItem?.missing).toBe(1);

      expect(evaluation.blockingHintFa).toBe(
        'برای ارتقا به سطح بعد به ۱ آسیاب آب نیاز دارید',
      );
      expect(evaluation.nextLevelBonusesFa.length).toBeGreaterThan(0);
    });

    it('blocks upgrade with accurate missing Gold and Persian blockingHintFa when Gold is insufficient', () => {
      const reqs = getTownHallLevelRequirements(1);
      const evaluation = evaluateTownHallUpgrade({
        currentLevel: 1,
        resources: {
          gold: reqs.resources.gold - 125,
          energy: reqs.resources.energy + 50,
        },
        buildingCounts: {
          house: reqs.buildings.house,
          water_mill: reqs.buildings.water_mill,
          farm: reqs.buildings.farm,
        },
      });

      expect(evaluation.canUpgrade).toBe(false);
      expect(evaluation.metCount).toBe(evaluation.totalCount - 1);

      const goldItem = findReq(evaluation.requirements, 'resource', 'gold');
      expect(goldItem).toBeDefined();
      expect(goldItem?.labelFa).toBe(TOWN_HALL_RESOURCE_LABELS_FA.gold);
      expect(goldItem?.current).toBe(reqs.resources.gold - 125);
      expect(goldItem?.required).toBe(reqs.resources.gold);
      expect(goldItem?.met).toBe(false);
      expect(goldItem?.missing).toBe(125);

      expect(evaluation.blockingHintFa).toContain('۱۲۵');
      expect(evaluation.blockingHintFa).toContain('طلا');
    });

    it('flips canUpgrade to true and blockingHintFa to null once every requirement is satisfied', () => {
      const reqs = getTownHallLevelRequirements(1);
      const evaluation = evaluateTownHallUpgrade({
        currentLevel: 1,
        resources: {
          gold: reqs.resources.gold,
          energy: reqs.resources.energy,
        },
        buildingCounts: {
          house: reqs.buildings.house,
          water_mill: reqs.buildings.water_mill,
          farm: reqs.buildings.farm,
        },
      });

      expect(evaluation.isMaxLevel).toBe(false);
      expect(evaluation.canUpgrade).toBe(true);
      expect(evaluation.metCount).toBe(evaluation.totalCount);
      expect(evaluation.blockingHintFa).toBeNull();
      for (const item of evaluation.requirements) {
        expect(item.met).toBe(true);
        expect(item.missing).toBe(0);
      }
    });

    it('evaluates higher-level checklists including knowledge, water, barracks, lab, and population', () => {
      const lv3Reqs = getTownHallLevelRequirements(3);

      // Missing only population at Lv.3 -> Lv.4
      const blockedByPop = evaluateTownHallUpgrade({
        currentLevel: 3,
        resources: {
          gold: lv3Reqs.resources.gold,
          energy: lv3Reqs.resources.energy,
          knowledge: lv3Reqs.resources.knowledge,
          water: lv3Reqs.resources.water,
        },
        buildingCounts: {
          house: lv3Reqs.buildings.house,
          water_mill: lv3Reqs.buildings.water_mill,
          farm: lv3Reqs.buildings.farm,
          barracks: lv3Reqs.buildings.barracks,
          lab: lv3Reqs.buildings.lab,
        },
        population: lv3Reqs.minPopulation - 30,
      });

      expect(blockedByPop.currentLevel).toBe(3);
      expect(blockedByPop.nextLevel).toBe(4);
      expect(blockedByPop.canUpgrade).toBe(false);

      expect(findReq(blockedByPop.requirements, 'resource', 'knowledge')?.met).toBe(true);
      expect(findReq(blockedByPop.requirements, 'resource', 'water')?.met).toBe(true);
      expect(findReq(blockedByPop.requirements, 'building', 'barracks')?.met).toBe(true);
      expect(findReq(blockedByPop.requirements, 'building', 'lab')?.met).toBe(true);
      expect(findReq(blockedByPop.requirements, 'building', 'water_mill')?.met).toBe(true);

      const popItem = findReq(blockedByPop.requirements, 'population', 'population');
      expect(popItem).toBeDefined();
      expect(popItem?.met).toBe(false);
      expect(popItem?.missing).toBe(30);
      expect(blockedByPop.blockingHintFa).toContain('۳۰');
      expect(blockedByPop.blockingHintFa).toContain('جمعیت شهر');

      // Satisfying population unlocks the upgrade
      const ready = evaluateTownHallUpgrade({
        currentLevel: 3,
        resources: {
          gold: lv3Reqs.resources.gold,
          energy: lv3Reqs.resources.energy,
          knowledge: lv3Reqs.resources.knowledge,
          water: lv3Reqs.resources.water,
        },
        buildingCounts: {
          house: lv3Reqs.buildings.house,
          water_mill: lv3Reqs.buildings.water_mill,
          farm: lv3Reqs.buildings.farm,
          barracks: lv3Reqs.buildings.barracks,
          lab: lv3Reqs.buildings.lab,
        },
        population: lv3Reqs.minPopulation,
      });

      expect(ready.canUpgrade).toBe(true);
      expect(ready.blockingHintFa).toBeNull();
      expect(ready.metCount).toBe(ready.totalCount);
    });

    it('handles max-level clamping cleanly (isMaxLevel: true, canUpgrade: false) for default and custom maxLevel', () => {
      const atMax = evaluateTownHallUpgrade({
        currentLevel: TOWN_HALL_MAX_LEVEL,
        resources: { gold: 999999, energy: 999999, knowledge: 999999, water: 999999 },
        buildingCounts: { house: 50, water_mill: 50, farm: 50, barracks: 50, lab: 50 },
        population: 999999,
      });

      expect(atMax.isMaxLevel).toBe(true);
      expect(atMax.canUpgrade).toBe(false);
      expect(atMax.currentLevel).toBe(TOWN_HALL_MAX_LEVEL);
      expect(atMax.nextLevel).toBe(TOWN_HALL_MAX_LEVEL);
      expect(atMax.maxLevel).toBe(TOWN_HALL_MAX_LEVEL);
      expect(atMax.requirements).toEqual([]);
      expect(atMax.totalCount).toBe(0);
      expect(atMax.metCount).toBe(0);
      expect(atMax.nextLevelBonusesFa).toEqual([]);
      expect(atMax.blockingHintFa).toBeTruthy();

      // Above max level clamps cleanly
      const aboveMax = evaluateTownHallUpgrade({
        currentLevel: 99,
        maxLevel: 3,
        resources: { gold: 99999 },
        buildingCounts: {},
      });
      expect(aboveMax.isMaxLevel).toBe(true);
      expect(aboveMax.canUpgrade).toBe(false);
      expect(aboveMax.currentLevel).toBe(3);
      expect(aboveMax.nextLevel).toBe(3);
      expect(aboveMax.maxLevel).toBe(3);

      // Custom maxLevel > 5 allows evaluating Lv.5 -> Lv.6
      const customHigherMax = evaluateTownHallUpgrade({
        currentLevel: 5,
        maxLevel: 7,
        resources: {},
        buildingCounts: {},
      });
      expect(customHigherMax.isMaxLevel).toBe(false);
      expect(customHigherMax.nextLevel).toBe(6);
      expect(customHigherMax.canUpgrade).toBe(false);
      expect(customHigherMax.requirements.length).toBeGreaterThan(0);
    });

    it('guards NaN, Infinity, negative, fractional, and missing fields safely without NaN propagation', () => {
      const evaluation = evaluateTownHallUpgrade({
        currentLevel: Number.NaN,
        maxLevel: Number.POSITIVE_INFINITY,
        resources: {
          gold: Number.NaN,
          energy: -500,
          knowledge: Number.POSITIVE_INFINITY,
          water: Number.NEGATIVE_INFINITY,
        },
        buildingCounts: {
          house: Number.NaN,
          water_mill: -3,
          farm: Number.POSITIVE_INFINITY,
        },
        population: Number.NEGATIVE_INFINITY,
      });

      expect(evaluation.currentLevel).toBe(1);
      expect(evaluation.nextLevel).toBe(2);
      expect(evaluation.maxLevel).toBe(TOWN_HALL_MAX_LEVEL);
      expect(evaluation.isMaxLevel).toBe(false);
      expect(evaluation.canUpgrade).toBe(false);
      expect(evaluation.metCount).toBe(0);
      expect(evaluation.totalCount).toBeGreaterThan(0);
      expect(evaluation.blockingHintFa).toBeTruthy();

      for (const item of evaluation.requirements) {
        expect(Number.isFinite(item.current)).toBe(true);
        expect(Number.isFinite(item.required)).toBe(true);
        expect(Number.isFinite(item.missing)).toBe(true);
        expect(item.current).toBe(0);
        expect(item.missing).toBe(item.required);
        expect(item.met).toBe(false);
      }

      // Empty objects and fractional resource values floor safely
      const fractionalEval = evaluateTownHallUpgrade({
        currentLevel: 1,
        resources: { gold: 219.9, energy: 25.8 },
        buildingCounts: { house: 1.9, water_mill: 1.2, farm: 1 },
      });
      const goldItem = findReq(fractionalEval.requirements, 'resource', 'gold');
      expect(goldItem?.current).toBe(219);
      expect(goldItem?.missing).toBe(1);
      expect(goldItem?.met).toBe(false);
      expect(fractionalEval.canUpgrade).toBe(false);
    });
  });

  describe('executeTownHallUpgrade', () => {
    it('deducts exact resource costs and increments level by 1 when canUpgrade is true (Lv.1 -> Lv.2 and Lv.3 -> Lv.4)', () => {
      const lv1Reqs = getTownHallLevelRequirements(1);
      const initialResources = {
        gold: lv1Reqs.resources.gold + 145,
        energy: lv1Reqs.resources.energy + 30,
        knowledge: 50,
        water: 25,
      };
      const resultLv1 = executeTownHallUpgrade({
        currentLevel: 1,
        resources: initialResources,
        buildingCounts: {
          house: lv1Reqs.buildings.house,
          water_mill: lv1Reqs.buildings.water_mill,
          farm: lv1Reqs.buildings.farm,
        },
        population: 20,
      });

      expect(resultLv1.upgraded).toBe(true);
      expect(resultLv1.evaluation.canUpgrade).toBe(true);
      expect(resultLv1.previousLevel).toBe(1);
      expect(resultLv1.nextLevel).toBe(2);
      expect(resultLv1.deductedCosts).toEqual({
        gold: lv1Reqs.resources.gold,
        energy: lv1Reqs.resources.energy,
        knowledge: lv1Reqs.resources.knowledge,
        water: lv1Reqs.resources.water,
      });
      expect(resultLv1.nextResources).toEqual({
        gold: 145,
        energy: 30,
        knowledge: 50,
        water: 25,
      });
      // Input state object must not be mutated in place
      expect(initialResources.gold).toBe(lv1Reqs.resources.gold + 145);

      const lv3Reqs = getTownHallLevelRequirements(3);
      const resultLv3 = executeTownHallUpgrade({
        currentLevel: 3,
        resources: {
          gold: lv3Reqs.resources.gold + 500,
          energy: lv3Reqs.resources.energy + 100,
          knowledge: lv3Reqs.resources.knowledge + 40,
          water: lv3Reqs.resources.water + 15,
        },
        buildingCounts: {
          house: lv3Reqs.buildings.house,
          water_mill: lv3Reqs.buildings.water_mill,
          farm: lv3Reqs.buildings.farm,
          barracks: lv3Reqs.buildings.barracks,
          lab: lv3Reqs.buildings.lab,
        },
        population: lv3Reqs.minPopulation + 25,
      });

      expect(resultLv3.upgraded).toBe(true);
      expect(resultLv3.previousLevel).toBe(3);
      expect(resultLv3.nextLevel).toBe(4);
      expect(resultLv3.deductedCosts).toEqual({
        gold: lv3Reqs.resources.gold,
        energy: lv3Reqs.resources.energy,
        knowledge: lv3Reqs.resources.knowledge,
        water: lv3Reqs.resources.water,
      });
      expect(resultLv3.nextResources).toEqual({
        gold: 500,
        energy: 100,
        knowledge: 40,
        water: 15,
      });
    });

    it('leaves level and all resources completely untouched when water_mill requirement is unmet', () => {
      const lv1Reqs = getTownHallLevelRequirements(1);
      const startingResources = {
        gold: lv1Reqs.resources.gold + 900,
        energy: lv1Reqs.resources.energy + 300,
        knowledge: 120,
        water: 60,
      };
      const result = executeTownHallUpgrade({
        currentLevel: 1,
        resources: startingResources,
        buildingCounts: {
          house: lv1Reqs.buildings.house,
          farm: lv1Reqs.buildings.farm,
          water_mill: 0,
        },
        population: 100,
      });

      expect(result.upgraded).toBe(false);
      expect(result.evaluation.canUpgrade).toBe(false);
      expect(result.previousLevel).toBe(1);
      expect(result.nextLevel).toBe(1);
      expect(result.deductedCosts).toEqual({
        gold: 0,
        energy: 0,
        knowledge: 0,
        water: 0,
      });
      expect(result.nextResources).toEqual(startingResources);
      expect(result.evaluation.blockingHintFa).toContain('آسیاب آب');
    });

    it('leaves level and resources untouched when Gold, population, or max-level constraints block the upgrade', () => {
      const lv2Reqs = getTownHallLevelRequirements(2);
      const insufficientGoldState = {
        gold: lv2Reqs.resources.gold - 1,
        energy: lv2Reqs.resources.energy + 20,
        knowledge: lv2Reqs.resources.knowledge + 20,
        water: lv2Reqs.resources.water + 20,
      };
      const blockedByGold = executeTownHallUpgrade({
        currentLevel: 2,
        resources: insufficientGoldState,
        buildingCounts: {
          house: lv2Reqs.buildings.house,
          water_mill: lv2Reqs.buildings.water_mill,
          farm: lv2Reqs.buildings.farm,
          barracks: lv2Reqs.buildings.barracks,
        },
        population: lv2Reqs.minPopulation,
      });

      expect(blockedByGold.upgraded).toBe(false);
      expect(blockedByGold.nextLevel).toBe(2);
      expect(blockedByGold.deductedCosts).toEqual({ gold: 0, energy: 0, knowledge: 0, water: 0 });
      expect(blockedByGold.nextResources).toEqual(insufficientGoldState);

      const maxResources = { gold: 99999, energy: 99999, knowledge: 99999, water: 99999 };
      const blockedAtMax = executeTownHallUpgrade({
        currentLevel: TOWN_HALL_MAX_LEVEL,
        resources: maxResources,
        buildingCounts: { house: 10, water_mill: 10, farm: 10, barracks: 10, lab: 10 },
        population: 5000,
      });

      expect(blockedAtMax.upgraded).toBe(false);
      expect(blockedAtMax.evaluation.isMaxLevel).toBe(true);
      expect(blockedAtMax.previousLevel).toBe(TOWN_HALL_MAX_LEVEL);
      expect(blockedAtMax.nextLevel).toBe(TOWN_HALL_MAX_LEVEL);
      expect(blockedAtMax.deductedCosts).toEqual({ gold: 0, energy: 0, knowledge: 0, water: 0 });
      expect(blockedAtMax.nextResources).toEqual(maxResources);
    });
  });

  describe('wildlife ecosystem & dungeon manaStones integration', () => {
    it('enforces domestic livestock ecosystem for Lv.2 -> Lv.3 using wildlifeEconomy.ts when provided', () => {
      const lv2Reqs = getTownHallLevelRequirements(2);
      expect(lv2Reqs.minDomesticLivestock).toBe(8);

      // Blocked when domesticLivestockCount is below threshold
      const blocked = evaluateTownHallUpgrade({
        currentLevel: 2,
        resources: {
          gold: lv2Reqs.resources.gold,
          energy: lv2Reqs.resources.energy,
          knowledge: lv2Reqs.resources.knowledge,
          water: lv2Reqs.resources.water,
        },
        buildingCounts: {
          house: lv2Reqs.buildings.house,
          water_mill: lv2Reqs.buildings.water_mill,
          farm: lv2Reqs.buildings.farm,
          barracks: lv2Reqs.buildings.barracks,
        },
        population: lv2Reqs.minPopulation,
        domesticLivestockCount: 6,
      });
      expect(blocked.canUpgrade).toBe(false);
      const livestockItem = findReq(blocked.requirements, 'wildlife', 'domestic_livestock');
      expect(livestockItem).toBeDefined();
      expect(livestockItem?.labelFa).toBe(TOWN_HALL_LIVESTOCK_LABEL_FA);
      expect(livestockItem?.missing).toBe(2);
      expect(blocked.blockingHintFa).toContain(TOWN_HALL_LIVESTOCK_LABEL_FA);

      // Real wildlifeEconomy bonus with 1 farm reaches 10 (4 cows * 2 + 1 farm * 2)
      const bonus = calculateDomesticLivestockBonus([
        { plotId: 'plot_1', kind: 'farm', builtAt: new Date().toISOString() },
      ]);
      expect(bonus.totalEnergyBonus).toBe(10);
      const ready = evaluateTownHallUpgrade({
        currentLevel: 2,
        resources: {
          gold: lv2Reqs.resources.gold,
          energy: lv2Reqs.resources.energy,
          knowledge: lv2Reqs.resources.knowledge,
          water: lv2Reqs.resources.water,
        },
        buildingCounts: {
          house: lv2Reqs.buildings.house,
          water_mill: lv2Reqs.buildings.water_mill,
          farm: lv2Reqs.buildings.farm,
          barracks: lv2Reqs.buildings.barracks,
        },
        population: lv2Reqs.minPopulation,
        domesticLivestockCount: bonus.totalEnergyBonus,
      });
      expect(ready.canUpgrade).toBe(true);
    });

    it('enforces dungeon manaStones for Lv.3 -> Lv.4 (3) and Lv.4 -> Lv.5 (6) and deducts atomically', () => {
      const lv3Reqs = getTownHallLevelRequirements(3);
      const lv4Reqs = getTownHallLevelRequirements(4);
      expect(lv3Reqs.manaStones).toBe(3);
      expect(lv4Reqs.manaStones).toBe(6);

      // Blocked when manaStones < 3 at Lv.3 -> Lv.4
      const blockedLv3 = executeTownHallUpgrade({
        currentLevel: 3,
        resources: { ...lv3Reqs.resources },
        buildingCounts: { ...lv3Reqs.buildings },
        population: lv3Reqs.minPopulation,
        manaStones: 2,
      });
      expect(blockedLv3.upgraded).toBe(false);
      expect(blockedLv3.deductedManaStones).toBe(0);
      expect(blockedLv3.nextManaStones).toBe(2);
      const manaItem = findReq(blockedLv3.evaluation.requirements, 'dungeon', 'mana_stones');
      expect(manaItem?.labelFa).toBe(TOWN_HALL_MANA_STONES_LABEL_FA);
      expect(manaItem?.hintFa).toBe(TOWN_HALL_MANA_STONES_HINT_FA);
      expect(blockedLv3.evaluation.blockingHintFa).toContain(TOWN_HALL_MANA_STONES_HINT_FA);

      // Upgraded and deducted atomically when manaStones >= 3
      const upgradedLv3 = executeTownHallUpgrade({
        currentLevel: 3,
        resources: { ...lv3Reqs.resources },
        buildingCounts: { ...lv3Reqs.buildings },
        population: lv3Reqs.minPopulation,
        manaStones: 5,
      });
      expect(upgradedLv3.upgraded).toBe(true);
      expect(upgradedLv3.nextLevel).toBe(4);
      expect(upgradedLv3.deductedManaStones).toBe(3);
      expect(upgradedLv3.nextManaStones).toBe(2);

      // Lv.4 -> Lv.5 requires 6 manaStones and clamps NaN safely to 0
      const nanLv4 = executeTownHallUpgrade({
        currentLevel: 4,
        resources: { ...lv4Reqs.resources },
        buildingCounts: { ...lv4Reqs.buildings },
        population: lv4Reqs.minPopulation,
        manaStones: Number.NaN,
      });
      expect(nanLv4.upgraded).toBe(false);
      expect(nanLv4.nextManaStones).toBe(0);
      expect(nanLv4.deductedManaStones).toBe(0);
      expect(findReq(nanLv4.evaluation.requirements, 'dungeon', 'mana_stones')?.required).toBe(6);
    });
  });
});

