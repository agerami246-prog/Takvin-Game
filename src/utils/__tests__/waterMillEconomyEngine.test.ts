import { describe, expect, it } from 'vitest';
import {
  CANONICAL_VILLAGE_BUILDINGS,
  WATER_MILL_BUILDING_DEFINITION,
  WATER_MILL_ECONOMY_CONFIG,
  computeWaterCoverageGainPerTick,
  computeWaterMillOutput,
  evaluateCityWaterBalance,
  resolveWaterMillLevelMultiplier,
  summarizeWaterMillsFromPlots,
} from '../waterMillEconomyEngine';
import { getBuildingTierSpec } from '../buildingUpgrade5TierConfig';
import { evaluateDeadlockAlerts } from '../deadlockPreventionEngine';
import { evaluatePlanetEcologySnapshot } from '../ecologyEngine';
import { calculateProductionChains } from '../economyEngine';
import {
  CURRENT_GAME_SAVE_SCHEMA_VERSION,
  migrateGameSave,
} from '../../services/saveMigration';
import type { VillagePlotState } from '../../types/game';

describe('waterMillEconomyEngine', () => {
  describe('canonical water_mill building definition', () => {
    it('defines water_mill with canonical Persian metadata, balanced cost, and 5-tier upgrade scaling', () => {
      expect(WATER_MILL_BUILDING_DEFINITION.kind).toBe('water_mill');
      expect(WATER_MILL_BUILDING_DEFINITION.nameFa).toBe('آسیاب آب (Water Mill)');
      expect(WATER_MILL_BUILDING_DEFINITION.descriptionFa).toBe(
        'تأمین آب پایدار شهر، رفع بحران کم‌آبی و تقویت رشد جمعیت',
      );
      expect(CANONICAL_VILLAGE_BUILDINGS.water_mill).toEqual(WATER_MILL_BUILDING_DEFINITION);

      // Balanced early-to-mid game cost comparable to Farm (150g/0e) and Barracks (200g/100e)
      expect(WATER_MILL_BUILDING_DEFINITION.goldCost).toBeGreaterThanOrEqual(
        CANONICAL_VILLAGE_BUILDINGS.farm.goldCost,
      );
      expect(WATER_MILL_BUILDING_DEFINITION.goldCost).toBeLessThanOrEqual(
        CANONICAL_VILLAGE_BUILDINGS.barracks.goldCost,
      );
      expect(WATER_MILL_BUILDING_DEFINITION.energyCost).toBeGreaterThan(0);
      expect(WATER_MILL_BUILDING_DEFINITION.energyCost).toBeLessThan(
        CANONICAL_VILLAGE_BUILDINGS.barracks.energyCost,
      );
      expect(WATER_MILL_BUILDING_DEFINITION.diamondCost).toBe(0);
      expect(WATER_MILL_BUILDING_DEFINITION.baseWaterOutputPerTick).toBeGreaterThan(0);

      // 5-tier upgrade config scales cleanly from Lv.1 to Lv.5
      const lv1 = getBuildingTierSpec('water_mill', 1);
      const lv5 = getBuildingTierSpec('water_mill', 5);
      expect(lv1.level).toBe(1);
      expect(lv5.level).toBe(5);
      expect(lv5.outputMultiplier).toBeGreaterThan(lv1.outputMultiplier);
      expect(lv5.upgradeGoldCost).toBeGreaterThan(lv1.upgradeGoldCost);
    });
  });

  describe('computeWaterMillOutput', () => {
    it('returns 0 for zero mills and scales monotonically across levels Lv.1 to Lv.5', () => {
      expect(computeWaterMillOutput(0)).toBe(0);
      expect(computeWaterMillOutput(0, 5)).toBe(0);

      const lv1 = computeWaterMillOutput(1, 1);
      const lv2 = computeWaterMillOutput(1, 2);
      const lv3 = computeWaterMillOutput(1, 3);
      const lv4 = computeWaterMillOutput(1, 4);
      const lv5 = computeWaterMillOutput(1, 5);

      expect(lv1).toBe(WATER_MILL_ECONOMY_CONFIG.baseWaterOutputPerMill);
      expect(lv2).toBeGreaterThan(lv1);
      expect(lv3).toBeGreaterThan(lv2);
      expect(lv4).toBeGreaterThan(lv3);
      expect(lv5).toBeGreaterThan(lv4);

      // Linear scaling with mill count
      expect(computeWaterMillOutput(3, 2)).toBe(Math.round(lv2 * 3 * 100) / 100);

      // Smooth interpolation for fractional avgLevel
      const lv1_5 = computeWaterMillOutput(1, 1.5);
      expect(lv1_5).toBeGreaterThan(lv1);
      expect(lv1_5).toBeLessThan(lv2);
      expect(resolveWaterMillLevelMultiplier(1.5)).toBeCloseTo(1.3, 5);
    });

    it('guards NaN, Infinity, negative counts, and out-of-range levels safely', () => {
      expect(computeWaterMillOutput(Number.NaN, 2)).toBe(0);
      expect(computeWaterMillOutput(Number.POSITIVE_INFINITY, 2)).toBe(0);
      expect(computeWaterMillOutput(Number.NEGATIVE_INFINITY, 2)).toBe(0);
      expect(computeWaterMillOutput(-5, 3)).toBe(0);

      // Invalid avgLevel falls back safely to Lv.1; out-of-range clamps to [1, 5]
      expect(computeWaterMillOutput(2, Number.NaN)).toBe(computeWaterMillOutput(2, 1));
      expect(computeWaterMillOutput(2, Number.POSITIVE_INFINITY)).toBe(
        computeWaterMillOutput(2, 1),
      );
      expect(computeWaterMillOutput(2, -10)).toBe(computeWaterMillOutput(2, 1));
      expect(computeWaterMillOutput(2, 99)).toBe(computeWaterMillOutput(2, 5));
    });
  });

  describe('evaluateCityWaterBalance', () => {
    it('triggers crisis when demand > supply and resolves once enough water_mill buildings are built', () => {
      // Population 120 -> demand = 30; base supply = 10 -> deficit -20 -> crisis
      const crisisState = evaluateCityWaterBalance(120, 0, 1, 10);
      expect(crisisState.supply).toBe(10);
      expect(crisisState.demand).toBe(30);
      expect(crisisState.netBalance).toBe(-20);
      expect(crisisState.isCrisis).toBe(true);
      expect(crisisState.recommendedMills).toBe(2);

      // Building 1 Lv.1 mill is not enough yet (supply = 25 < 30)
      const partialState = evaluateCityWaterBalance(120, 1, 1, 10);
      expect(partialState.supply).toBe(25);
      expect(partialState.netBalance).toBe(-5);
      expect(partialState.isCrisis).toBe(true);
      expect(partialState.recommendedMills).toBe(1);

      // Building the recommended 2nd Lv.1 mill resolves the crisis (supply = 40 >= 30)
      const resolvedState = evaluateCityWaterBalance(
        120,
        crisisState.recommendedMills,
        1,
        10,
      );
      expect(resolvedState.supply).toBe(40);
      expect(resolvedState.netBalance).toBe(10);
      expect(resolvedState.isCrisis).toBe(false);
      expect(resolvedState.recommendedMills).toBe(0);

      // Alternatively, upgrading 1 mill to Lv.3 (28.8 output) also resolves the crisis (supply = 38.8 >= 30)
      const upgradedResolved = evaluateCityWaterBalance(120, 1, 3, 10);
      expect(upgradedResolved.isCrisis).toBe(false);
      expect(upgradedResolved.recommendedMills).toBe(0);
    });

    it('handles NaN, Infinity, and negative inputs safely without NaN propagation', () => {
      const result = evaluateCityWaterBalance(
        Number.NaN,
        Number.NaN,
        Number.NaN,
        Number.NaN,
      );
      expect(Number.isFinite(result.supply)).toBe(true);
      expect(Number.isFinite(result.demand)).toBe(true);
      expect(Number.isFinite(result.netBalance)).toBe(true);
      expect(result.demand).toBe(0);
      expect(result.isCrisis).toBe(false);
      expect(result.recommendedMills).toBe(0);

      const negResult = evaluateCityWaterBalance(-200, -4, -3, -50);
      expect(negResult.demand).toBe(0);
      expect(negResult.supply).toBe(0);
      expect(negResult.netBalance).toBe(0);
      expect(negResult.isCrisis).toBe(false);
      expect(negResult.recommendedMills).toBe(0);

      const infResult = evaluateCityWaterBalance(
        Number.POSITIVE_INFINITY,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        Number.POSITIVE_INFINITY,
      );
      expect(Number.isFinite(infResult.supply)).toBe(true);
      expect(Number.isFinite(infResult.demand)).toBe(true);
      expect(Number.isFinite(infResult.netBalance)).toBe(true);
      expect(infResult.isCrisis).toBe(false);
    });
  });

  describe('water crisis alert & economy/ecology wiring', () => {
    it('triggers «بحران کم‌آبی مستعمره» alert and resolves it once water_mill buildings are built or upgraded', () => {
      const crisisAlert = evaluateDeadlockAlerts({
        food: 500,
        water: 12,
        waterMillCount: 0,
        population: 120,
        gold: 500,
        happiness: 80,
        security: 80,
        armyPower: 150,
        activeLawsCount: 2,
        day: 4,
      });

      expect(crisisAlert.activeAlert).not.toBeNull();
      expect(crisisAlert.activeAlert?.id).toBe('deadlock_water_critical');
      expect(crisisAlert.activeAlert?.titleFa).toBe('بحران کم‌آبی مستعمره');
      expect(crisisAlert.activeAlert?.actionLabelFa).toBe('ساخت آسیاب و تأمین آب');

      // Building 2 Lv.1 water mills adds +24 water -> supply = 36 >= demand (30) & >= warningFloor (24)
      const resolvedAlert = evaluateDeadlockAlerts({
        food: 500,
        water: 12,
        waterMillCount: 2,
        waterMillAvgLevel: 1,
        population: 120,
        gold: 500,
        happiness: 80,
        security: 80,
        armyPower: 150,
        activeLawsCount: 2,
        day: 4,
      });

      expect(resolvedAlert.activeAlert).toBeNull();
      expect(resolvedAlert.totalDetected).toBe(0);

      // Upgrading 1 water mill to Lv.3 (+28.8 water -> supply = 40.8) also resolves the crisis
      const resolvedByUpgrade = evaluateDeadlockAlerts({
        food: 500,
        water: 12,
        waterMillCount: 1,
        waterMillAvgLevel: 3,
        population: 120,
        gold: 500,
        happiness: 80,
        security: 80,
        armyPower: 150,
        activeLawsCount: 2,
        day: 4,
      });
      expect(resolvedByUpgrade.activeAlert).toBeNull();
    });

    it('increases hydrology, water coverage gain per tick, and energy synergy when water_mill plots exist', () => {
      expect(computeWaterCoverageGainPerTick(0, 1)).toBe(0);
      expect(computeWaterCoverageGainPerTick(1, 1)).toBeGreaterThan(0);
      expect(computeWaterCoverageGainPerTick(1, 3)).toBeGreaterThan(
        computeWaterCoverageGainPerTick(1, 1),
      );

      const basePlots: VillagePlotState[] = [
        { plotId: 'plot_1', kind: 'farm', builtAt: '2026-01-01T00:00:00.000Z' },
      ];
      const withMillPlots: VillagePlotState[] = [
        ...basePlots,
        { plotId: 'plot_2', kind: 'water_mill', builtAt: '2026-01-02T00:00:00.000Z' },
      ];

      const baseEcology = evaluatePlanetEcologySnapshot({
        planetTypeOrSeed: 'magic',
        year: 10,
        villagePlots: basePlots,
      });
      const millEcology = evaluatePlanetEcologySnapshot({
        planetTypeOrSeed: 'magic',
        year: 10,
        villagePlots: withMillPlots,
      });
      expect(millEcology.hydrology.canalsCount).toBeGreaterThan(baseEcology.hydrology.canalsCount);

      const baseEconomy = calculateProductionChains({
        resources: { energy: 200, population: 40, power: 20, wisdom: 20, gold: 300 },
        generationRates: { energy: 10, population: 2, power: 2, wisdom: 2 },
        villagePlots: basePlots,
      });
      const millEconomy = calculateProductionChains({
        resources: { energy: 200, population: 40, power: 20, wisdom: 20, gold: 300 },
        generationRates: { energy: 10, population: 2, power: 2, wisdom: 2 },
        villagePlots: withMillPlots,
      });
      expect(millEconomy.grossProduction.energy).toBeGreaterThan(
        baseEconomy.grossProduction.energy,
      );
    });
  });

  describe('schemaVersion: 2 backward compatibility', () => {
    it('loads old schemaVersion: 2 saves without water_mill entries cleanly with 0 count and zero migration errors', () => {
      const legacyV2Save = {
        id: 'save_v2_no_mills',
        ownerId: 'user_v2_no_mills',
        schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
        gold: 500,
        diamonds: 25,
        villagePlots: [
          { plotId: 'plot_1', kind: 'house', builtAt: '2025-06-01T00:00:00.000Z' },
          { plotId: 'plot_2', kind: 'farm', builtAt: '2025-06-02T00:00:00.000Z' },
        ],
        planet: {
          id: 'planet_v2_no_mills',
          name: 'آریازمین',
          race: 'انسان',
          seedId: 'magic',
          stage: 'civilized',
          level: 3,
          knowledgeLevel: 2,
          era: 1,
          year: 24,
          stability: 85,
          resources: { energy: 250, population: 60, power: 40, wisdom: 50 },
          resourceCaps: { energy: 5000, population: 5000, power: 5000, wisdom: 25000 },
          generationRates: { energy: 14, population: 5, power: 4, wisdom: 6 },
        },
        heroes: [],
        colonies: [],
        history: [],
        totalActions: 8,
        createdAt: '2025-06-01T00:00:00.000Z',
        updatedAt: '2025-06-03T00:00:00.000Z',
      };

      const migrationResult = migrateGameSave(legacyV2Save);
      expect(migrationResult.save.schemaVersion).toBe(2);
      expect(migrationResult.migrated).toBe(false);
      expect(migrationResult.appliedSteps).toEqual([]);

      const summaryFromSave = summarizeWaterMillsFromPlots(migrationResult.save.villagePlots);
      expect(summaryFromSave.count).toBe(0);
      expect(summaryFromSave.avgLevel).toBe(1);
      expect(summaryFromSave.totalWaterOutput).toBe(0);

      // Also handles missing/undefined villagePlots gracefully
      const summaryMissing = summarizeWaterMillsFromPlots(undefined);
      expect(summaryMissing.count).toBe(0);
      expect(summaryMissing.totalWaterOutput).toBe(0);
    });

    it('preserves water_mill plots in schemaVersion: 2 saves and resolves mixed levels accurately', () => {
      const saveWithWaterMills = {
        id: 'save_v2_with_mills',
        ownerId: 'user_v2_with_mills',
        schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
        villagePlots: [
          { plotId: 'plot_1', kind: 'house', builtAt: '2026-01-01T00:00:00.000Z' },
          { plotId: 'plot_2', kind: 'water_mill', builtAt: '2026-01-02T00:00:00.000Z' },
          { plotId: 'plot_3', kind: 'water_mill', builtAt: '2026-01-03T00:00:00.000Z' },
        ],
        planet: {
          id: 'planet_v2_with_mills',
          name: 'آبسار',
          race: 'انسان',
          seedId: 'magic',
          stage: 'civilized',
          level: 4,
          knowledgeLevel: 2,
          era: 1,
          year: 35,
          stability: 90,
          resources: { energy: 300, population: 120, power: 50, wisdom: 60 },
          resourceCaps: { energy: 5000, population: 5000, power: 5000, wisdom: 25000 },
          generationRates: { energy: 18, population: 6, power: 4, wisdom: 6 },
        },
        heroes: [],
        colonies: [],
        history: [],
        totalActions: 12,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-04T00:00:00.000Z',
      };

      const migrationResult = migrateGameSave(saveWithWaterMills);
      expect(migrationResult.save.schemaVersion).toBe(2);
      expect(migrationResult.save.villagePlots).toHaveLength(3);

      const summary = summarizeWaterMillsFromPlots(migrationResult.save.villagePlots, {
        plot_2: 1,
        plot_3: 3,
      });
      expect(summary.count).toBe(2);
      expect(summary.avgLevel).toBe(2);
      expect(summary.totalWaterOutput).toBe(computeWaterMillOutput(2, 2));
    });
  });
});
