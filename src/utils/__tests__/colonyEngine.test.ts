import { describe, expect, it } from 'vitest';
import {
  calculateColonyTick,
  COLONY_ENGINE_CONFIG,
  COLONY_RESOURCE_KEYS,
  createInitialColony,
  getColonyBiomeProfile,
  getColonyUpgradeCost,
  getEmpireColoniesSummary,
  transferColonyResources,
  upgradeColonyInfrastructure,
  type ColonyState,
} from '../colonyEngine';

describe('colonyEngine', () => {
  it('initializes colonies deterministically with biome-appropriate defaults and safe fallback', () => {
    const temperate = createInitialColony({
      id: 'col_terra',
      name: 'New Terra',
      biomeId: 'temperate',
    });
    const temperateRepeat = createInitialColony({
      id: 'col_terra',
      name: 'New Terra',
      biomeId: 'temperate',
    });
    const volcanic = createInitialColony({
      id: 'col_forge',
      name: 'Vulcan Reach',
      biomeId: 'volcanic',
    });
    const unknownBiome = createInitialColony({
      id: 'col_mystery',
      name: 'Drifter Outpost',
      biomeId: 'crystalline_void',
    });

    expect(temperate).toEqual(temperateRepeat);
    expect(temperate.population).toBe(COLONY_ENGINE_CONFIG.initialPopulation);
    expect(temperate.housingCapacity).toBe(COLONY_ENGINE_CONFIG.initialHousingCapacity);
    expect(temperate.storageCap).toBe(COLONY_ENGINE_CONFIG.initialStorageCap);
    expect(temperate.buildingsLevel).toBe(1);
    expect(temperate.autonomyLevel).toBe(1);

    // Temperate has richer food stocks & higher starting stability than volcanic,
    // while volcanic starts with higher energy, materials, and defense.
    expect(temperate.storedResources.food).toBeGreaterThan(volcanic.storedResources.food);
    expect(temperate.stability).toBeGreaterThan(volcanic.stability);
    expect(volcanic.storedResources.energy).toBeGreaterThan(temperate.storedResources.energy);
    expect(volcanic.storedResources.materials).toBeGreaterThan(temperate.storedResources.materials);
    expect(volcanic.defenseRating).toBeGreaterThan(temperate.defenseRating);

    // Unknown biome gracefully resolves to temperate profile
    expect(getColonyBiomeProfile(unknownBiome.biomeId)).toEqual(
      getColonyBiomeProfile('temperate'),
    );
    expect(unknownBiome.storedResources).toEqual(temperate.storedResources);
  });

  it('produces net positive resources, grows population, and improves stability on a healthy tick', () => {
    const colony = createInitialColony({
      id: 'col_forest',
      name: 'Sylvan Haven',
      biomeId: 'forest',
    });

    const result = calculateColonyTick(colony, 1);

    expect(result.netRates.food).toBeGreaterThan(0);
    expect(result.netRates.materials).toBeGreaterThan(0);
    expect(result.netRates.energy).toBeGreaterThan(0);
    expect(result.netRates.gold).toBeGreaterThan(0);

    expect(result.nextColony.storedResources.food).toBeGreaterThan(colony.storedResources.food);
    expect(result.nextColony.population).toBeGreaterThan(colony.population);
    expect(result.nextColony.stability).toBeGreaterThanOrEqual(colony.stability);
    expect(result.alerts).toEqual([]);
    // Input colony remains untouched (pure function)
    expect(colony.population).toBe(COLONY_ENGINE_CONFIG.initialPopulation);
  });

  it('clamps stored resources to storageCap and emits a storage_full alert', () => {
    const colony: ColonyState = {
      ...createInitialColony({
        id: 'col_full',
        name: 'Vault Prime',
        biomeId: 'temperate',
      }),
      storageCap: 100,
      storedResources: {
        food: 95,
        materials: 98,
        energy: 97,
        gold: 99,
      },
    };

    const result = calculateColonyTick(colony, 3);

    for (const key of COLONY_RESOURCE_KEYS) {
      expect(result.nextColony.storedResources[key]).toBeLessThanOrEqual(100);
      expect(result.nextColony.storedResources[key]).toBeGreaterThanOrEqual(0);
    }
    expect(result.nextColony.storedResources.food).toBe(100);
    expect(result.alerts.some((a) => a.type === 'storage_full')).toBe(true);
  });

  it('triggers famine, shrinks population, and lowers stability when food runs dry', () => {
    const starvingColony: ColonyState = {
      ...createInitialColony({
        id: 'col_famine',
        name: 'Ash Basin',
        biomeId: 'volcanic',
      }),
      population: 180,
      housingCapacity: 200,
      buildingsLevel: 1,
      storedResources: {
        food: 0,
        materials: 80,
        energy: 120,
        gold: 80,
      },
      stability: 60,
    };

    const result = calculateColonyTick(starvingColony, 2);

    expect(result.netRates.food).toBeLessThan(0);
    expect(result.nextColony.storedResources.food).toBe(0);
    expect(result.nextColony.population).toBeLessThan(starvingColony.population);
    expect(result.nextColony.stability).toBeLessThan(starvingColony.stability);
    expect(result.alerts.some((a) => a.type === 'famine')).toBe(true);
  });

  it('enforces housingCapacity bounds and emits housing_full alert at cap', () => {
    const nearCap: ColonyState = {
      ...createInitialColony({
        id: 'col_crowded',
        name: 'Dome Alpha',
        biomeId: 'forest',
      }),
      population: 99,
      housingCapacity: 100,
      buildingsLevel: 2,
    };

    const result = calculateColonyTick(nearCap, 5);

    expect(result.nextColony.population).toBe(100);
    expect(result.nextColony.population).toBeLessThanOrEqual(nearCap.housingCapacity);
    expect(result.alerts.some((a) => a.type === 'housing_full')).toBe(true);
  });

  it('emits low_defense and energy_shortage alerts and degrades defense when energy is depleted', () => {
    const vulnerable: ColonyState = {
      ...createInitialColony({
        id: 'col_border',
        name: 'Outer Rim',
        biomeId: 'forest',
      }),
      population: 10,
      buildingsLevel: 6,
      defenseRating: 8,
      stability: 45,
      storedResources: {
        food: 150,
        materials: 100,
        energy: 0,
        gold: 0,
      },
    };

    const result = calculateColonyTick(vulnerable, 1);

    expect(result.netRates.energy).toBeLessThan(0);
    expect(result.alerts.some((a) => a.type === 'energy_shortage')).toBe(true);
    expect(result.alerts.some((a) => a.type === 'low_defense')).toBe(true);
    expect(result.nextColony.defenseRating).toBeLessThan(vulnerable.defenseRating);
    expect(result.nextColony.defenseRating).toBeGreaterThanOrEqual(0);
  });

  it('clamps resource transfers by both available colony stock and cargoCapacity', () => {
    const colony: ColonyState = {
      ...createInitialColony({
        id: 'col_cargo',
        name: 'Mining Hub',
        biomeId: 'mountain',
      }),
      storedResources: {
        food: 30,
        materials: 120,
        energy: 80,
        gold: 50,
      },
    };

    // Case 1: Request exceeds stock on food, total fits in cargo
    const stockClamped = transferColonyResources(
      colony,
      { food: 90, materials: 40 },
      100,
    );
    expect(stockClamped.transferred).toEqual({
      food: 30,
      materials: 40,
      energy: 0,
      gold: 0,
    });
    expect(stockClamped.totalTransferred).toBe(70);
    expect(stockClamped.remainingCargoCapacity).toBe(30);
    expect(stockClamped.nextColony.storedResources.food).toBe(0);
    expect(stockClamped.nextColony.storedResources.materials).toBe(80);

    // Case 2: Available stock exceeds cargoCapacity -> strictly bounded by cargoCapacity
    const cargoClamped = transferColonyResources(
      colony,
      { materials: 100, energy: 80, gold: 50 },
      60,
    );
    expect(cargoClamped.totalTransferred).toBe(60);
    expect(cargoClamped.remainingCargoCapacity).toBe(0);
    for (const key of COLONY_RESOURCE_KEYS) {
      expect(cargoClamped.transferred[key]).toBeLessThanOrEqual(colony.storedResources[key]);
      expect(cargoClamped.nextColony.storedResources[key]).toBe(
        colony.storedResources[key] - cargoClamped.transferred[key],
      );
    }

    // Case 3: Zero or negative cargo transfers nothing
    const noCargo = transferColonyResources(colony, { gold: 25 }, 0);
    expect(noCargo.totalTransferred).toBe(0);
    expect(noCargo.nextColony.storedResources).toEqual(colony.storedResources);
  });

  it('validates upgrade affordability and applies each infrastructure target cleanly', () => {
    const base = createInitialColony({
      id: 'col_infra',
      name: 'Foundry Beta',
      biomeId: 'mars',
    });

    const housingCost = getColonyUpgradeCost(base, 'housing');
    const insufficient = upgradeColonyInfrastructure(base, 'housing', {
      food: 0,
      materials: housingCost.materials - 1,
      energy: housingCost.energy,
      gold: housingCost.gold,
    });
    expect(insufficient.upgraded).toBe(false);
    expect(insufficient.costPaid).toEqual({ food: 0, materials: 0, energy: 0, gold: 0 });
    expect(insufficient.nextColony).toEqual(base);

    const richWallet = { food: 200, materials: 500, energy: 500, gold: 500 };

    const housingUp = upgradeColonyInfrastructure(base, 'housing', richWallet);
    expect(housingUp.upgraded).toBe(true);
    expect(housingUp.costPaid).toEqual(housingCost);
    expect(housingUp.nextColony.housingCapacity).toBe(
      base.housingCapacity + COLONY_ENGINE_CONFIG.housingUpgradeGain,
    );

    const prodUp = upgradeColonyInfrastructure(base, 'production', richWallet);
    expect(prodUp.upgraded).toBe(true);
    expect(prodUp.nextColony.buildingsLevel).toBe(base.buildingsLevel + 1);

    const defUp = upgradeColonyInfrastructure(base, 'defense', richWallet);
    expect(defUp.upgraded).toBe(true);
    expect(defUp.nextColony.defenseRating).toBe(
      base.defenseRating + COLONY_ENGINE_CONFIG.defenseUpgradeGain,
    );

    const storageUp = upgradeColonyInfrastructure(base, 'storage', richWallet);
    expect(storageUp.upgraded).toBe(true);
    expect(storageUp.nextColony.storageCap).toBe(
      base.storageCap + COLONY_ENGINE_CONFIG.storageUpgradeGain,
    );
  });

  it('aggregates empire-wide population, net output, average stability, and defense alerts', () => {
    const emptySummary = getEmpireColoniesSummary([]);
    expect(emptySummary.colonyCount).toBe(0);
    expect(emptySummary.totalPopulation).toBe(0);
    expect(emptySummary.averageStability).toBe(0);
    expect(emptySummary.defenseAlerts).toEqual([]);

    const colA = createInitialColony({
      id: 'col_a',
      name: 'Aurora',
      biomeId: 'temperate',
    });
    const colB: ColonyState = {
      ...createInitialColony({
        id: 'col_b',
        name: 'Obsidian Post',
        biomeId: 'volcanic',
      }),
      population: 60,
      defenseRating: 5, // triggers low_defense
      stability: 48,
    };

    const summary = getEmpireColoniesSummary([colA, colB]);
    const previewA = calculateColonyTick(colA, 0);
    const previewB = calculateColonyTick(colB, 0);

    expect(summary.colonyCount).toBe(2);
    expect(summary.totalPopulation).toBe(colA.population + colB.population);
    expect(summary.totalHousingCapacity).toBe(colA.housingCapacity + colB.housingCapacity);
    expect(summary.averageStability).toBeCloseTo((colA.stability + colB.stability) / 2, 1);

    for (const key of COLONY_RESOURCE_KEYS) {
      expect(summary.totalNetOutput[key]).toBe(
        previewA.netRates[key] + previewB.netRates[key],
      );
      expect(summary.totalStoredResources[key]).toBe(
        colA.storedResources[key] + colB.storedResources[key],
      );
    }

    expect(summary.defenseAlerts.length).toBe(1);
    expect(summary.defenseAlerts[0].colonyId).toBe('col_b');
    expect(summary.defenseAlerts[0].type).toBe('low_defense');
  });

  it('guarantees zero NaN or Infinity values under negative ticks and corrupted colony state', () => {
    const corrupted: ColonyState = {
      id: 'col_corrupt',
      name: 'Glitch Moon',
      biomeId: 'moon',
      population: Number.NaN,
      housingCapacity: Number.POSITIVE_INFINITY,
      buildingsLevel: -5,
      defenseRating: Number.NEGATIVE_INFINITY,
      storageCap: Number.NaN,
      storedResources: {
        food: Number.NaN,
        materials: -20,
        energy: Number.POSITIVE_INFINITY,
        gold: Number.NEGATIVE_INFINITY,
      },
      stability: Number.NaN,
      autonomyLevel: Number.POSITIVE_INFINITY,
    };

    for (const badTicks of [0, -10, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const tick = calculateColonyTick(corrupted, badTicks);
      expect(Number.isFinite(tick.nextColony.population)).toBe(true);
      expect(Number.isFinite(tick.nextColony.housingCapacity)).toBe(true);
      expect(Number.isFinite(tick.nextColony.stability)).toBe(true);
      expect(Number.isFinite(tick.nextColony.defenseRating)).toBe(true);
      expect(tick.nextColony.stability).toBeGreaterThanOrEqual(0);
      expect(tick.nextColony.stability).toBeLessThanOrEqual(100);
      for (const key of COLONY_RESOURCE_KEYS) {
        expect(Number.isFinite(tick.nextColony.storedResources[key])).toBe(true);
        expect(tick.nextColony.storedResources[key]).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(tick.netRates[key])).toBe(true);
      }
    }

    const badTransfer = transferColonyResources(
      corrupted,
      { food: Number.NaN, materials: -50, energy: Number.POSITIVE_INFINITY, gold: 100 },
      Number.NaN,
    );
    expect(badTransfer.totalTransferred).toBe(0);
    expect(Number.isFinite(badTransfer.remainingCargoCapacity)).toBe(true);

    const summary = getEmpireColoniesSummary([corrupted]);
    expect(Number.isFinite(summary.totalPopulation)).toBe(true);
    expect(Number.isFinite(summary.averageStability)).toBe(true);
    expect(Number.isFinite(summary.averageDefenseRating)).toBe(true);
  });
});
