import { describe, expect, it } from 'vitest';
import {
  applyEconomyTick,
  calculateProductionChains,
  ECONOMY_RESOURCE_KEYS,
  ECONOMY_RESOURCE_LABELS_FA,
  getEconomyHealthSummary,
  NEUTRAL_CIVILIZATION_ECONOMY_MODIFIERS,
  type EconomyChainInput,
  type EconomyResourceRates,
} from '../economyEngine';
import { deriveRaceMechanicalProfile } from '../civilizationProgressionEngine';

describe('economyEngine - calculateProductionChains', () => {
  it('computes structured grossProduction, consumption, and netRate under normal surplus', () => {
    const input: EconomyChainInput = {
      resources: {
        energy: 300,
        population: 120,
        power: 50,
        wisdom: 80,
        gold: 500,
      },
      generationRates: {
        energy: 18,
        population: 4,
        power: 3,
        wisdom: 5,
      },
      villagePlots: [
        { plotId: 'plot_1', kind: 'farm', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'plot_2', kind: 'lab', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'plot_3', kind: 'barracks', builtAt: '2026-01-01T00:00:00.000Z' },
      ],
      villageSoldiers: 20,
      colonies: [
        {
          id: 'moon',
          name: 'ماه',
          energyRateBonus: 4,
          populationRateBonus: 2,
          colonizedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    };

    const rates = calculateProductionChains(input);

    // Energy: gen(18) + colony(4) + farmSynergy(2) = 24 gross
    // Consumption: popUpkeep(floor(120/60)=2) + lab(2) + barracks(2) + soldiers(floor(20/15)=1) = 7
    expect(rates.grossProduction.energy).toBe(24);
    expect(rates.consumption.energy).toBe(7);
    expect(rates.netRate.energy).toBe(17);

    // Population: ample energy (> 2x required=30 -> surplusBonus=3), gen(4) + colony(2) + surplus(3) = 9
    expect(rates.isEnergyScarce).toBe(false);
    expect(rates.famineLossPerTick).toBe(0);
    expect(rates.grossProduction.population).toBe(9);
    expect(rates.consumption.population).toBe(0);
    expect(rates.netRate.population).toBe(9);

    // Wisdom: gen(5) * (1 + 1 lab) = 10 at 100% efficiency
    expect(rates.grossProduction.wisdom).toBe(10);
    expect(rates.netRate.wisdom).toBe(10);

    // Power: gen(3) + barracks(2) = 5 at 100% efficiency
    expect(rates.grossProduction.power).toBe(5);
    expect(rates.netRate.power).toBe(5);

    // Gold: floor((120 + 9) / 10) = 12 gross, soldier wages = floor(20 / 20) = 1 -> net 11
    expect(rates.grossProduction.gold).toBe(12);
    expect(rates.consumption.gold).toBe(1);
    expect(rates.netRate.gold).toBe(11);

    expect(rates.overallEfficiency).toBe(1);
    expect(rates.chains.every((chain) => !chain.throttled)).toBe(true);

    // Verify byResource matches top-level maps identically
    for (const key of ECONOMY_RESOURCE_KEYS) {
      expect(rates.byResource[key]).toEqual({
        grossProduction: rates.grossProduction[key],
        consumption: rates.consumption[key],
        netRate: rates.netRate[key],
      });
    }
  });

  it('is strictly deterministic and safely defaults omitted optional fields', () => {
    const minimalInput: EconomyChainInput = {
      resources: { energy: 100, population: 40 },
    };

    const first = calculateProductionChains(minimalInput);
    const second = calculateProductionChains(minimalInput);

    expect(first).toEqual(second);
    expect(first.netRate.energy).toBe(0);
    expect(first.netRate.population).toBeGreaterThanOrEqual(1);
    expect(first.netRate.gold).toBeGreaterThanOrEqual(4);
  });

  it('throttles downstream wisdom and power proportionally when upstream energy is in partial deficit', () => {
    const baseState: EconomyChainInput = {
      resources: {
        energy: 300,
        population: 0,
        power: 10,
        wisdom: 10,
        gold: 100,
      },
      generationRates: {
        energy: 0,
        population: 0,
        power: 6,
        wisdom: 10,
      },
      villagePlots: [
        { plotId: 'p1', kind: 'lab', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'p2', kind: 'lab', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'p3', kind: 'barracks', builtAt: '2026-01-01T00:00:00.000Z' },
      ],
    };

    // Total industrial demand = 2 labs * 2 + 1 barracks * 2 = 6 energy
    const fullRates = calculateProductionChains(baseState);
    expect(fullRates.grossProduction.wisdom).toBe(30); // 10 * (1 + 2 labs)
    expect(fullRates.grossProduction.power).toBe(8); // 6 + 2 barracks

    // Supply exactly half of the required energy (3 out of 6)
    const throttledRates = calculateProductionChains({
      ...baseState,
      resources: {
        ...baseState.resources,
        energy: 3,
      },
    });

    const researchChain = throttledRates.chains.find((c) => c.id === 'research_refinement');
    const militaryChain = throttledRates.chains.find((c) => c.id === 'military_foundry');

    expect(researchChain?.throttled).toBe(true);
    expect(researchChain?.efficiency).toBeCloseTo(0.5, 3);
    expect(militaryChain?.throttled).toBe(true);
    expect(militaryChain?.efficiency).toBeCloseTo(0.5, 3);

    expect(throttledRates.grossProduction.wisdom).toBe(15);
    expect(throttledRates.grossProduction.power).toBe(4);
    expect(throttledRates.netRate.energy).toBe(-6);
  });

  it('halts downstream chain output cleanly to 0 when upstream energy completely runs dry', () => {
    const dryRates = calculateProductionChains({
      resources: {
        energy: 0,
        population: 160,
        power: 20,
        wisdom: 20,
        gold: 50,
      },
      generationRates: {
        energy: 0,
        population: 5,
        power: 8,
        wisdom: 12,
      },
      villagePlots: [
        { plotId: 'l1', kind: 'lab', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'b1', kind: 'barracks', builtAt: '2026-01-01T00:00:00.000Z' },
      ],
    });

    expect(dryRates.isEnergyScarce).toBe(true);
    expect(dryRates.grossProduction.wisdom).toBe(0);
    expect(dryRates.grossProduction.power).toBe(0);
    expect(dryRates.famineLossPerTick).toBeGreaterThan(0);
    expect(dryRates.netRate.population).toBeLessThan(0);
    expect(dryRates.netRate.energy).toBeLessThan(0);

    // Civic taxation is also throttled during sustenance crisis
    const taxChain = dryRates.chains.find((c) => c.id === 'civic_taxation');
    expect(taxChain?.throttled).toBe(true);
    expect(taxChain?.efficiency).toBeLessThan(1);
  });

  it('produces zero civic tax gold when population is zero', () => {
    const emptyPopRates = calculateProductionChains({
      resources: { energy: 100, population: 0, power: 0, wisdom: 0, gold: 0 },
      generationRates: { energy: 5, population: 0, power: 0, wisdom: 0 },
    });

    expect(emptyPopRates.grossProduction.gold).toBe(0);
    expect(emptyPopRates.netRate.gold).toBe(0);
  });

  it('defaults civilization modifiers to neutral 1.0 when omitted and applies bounded raceProfile and unlockedTechIds modifiers when provided', () => {
    const baseInput: EconomyChainInput = {
      resources: { energy: 400, population: 200, power: 50, wisdom: 50, gold: 400 },
      generationRates: { energy: 40, population: 8, power: 20, wisdom: 20 },
      villagePlots: [
        { plotId: 'f1', kind: 'farm', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'l1', kind: 'lab', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'b1', kind: 'barracks', builtAt: '2026-01-01T00:00:00.000Z' },
      ],
    };

    const neutralRates = calculateProductionChains(baseInput);
    expect(neutralRates.civilizationModifiers).toEqual(NEUTRAL_CIVILIZATION_ECONOMY_MODIFIERS);

    const sciFiProfile = deriveRaceMechanicalProfile('race_21', 'temperate');
    const boostedRates = calculateProductionChains({
      ...baseInput,
      raceProfile: sciFiProfile,
      unlockedTechIds: [
        'tech_stone_tools',
        'tech_domestication',
        'tech_tribal_spears',
        'tech_oral_tradition',
        'tech_writing_archives',
        'tech_currency_guilds',
      ],
    });

    expect(boostedRates.civilizationModifiers.combinedEconomyMultiplier).toBeGreaterThan(1);
    expect(boostedRates.civilizationModifiers.combinedResearchMultiplier).toBeGreaterThan(1);
    expect(boostedRates.civilizationModifiers.combinedCombatMultiplier).toBeGreaterThan(1);
    expect(boostedRates.grossProduction.gold).toBeGreaterThan(neutralRates.grossProduction.gold);
    expect(boostedRates.grossProduction.wisdom).toBeGreaterThan(neutralRates.grossProduction.wisdom);
    expect(boostedRates.grossProduction.power).toBeGreaterThan(neutralRates.grossProduction.power);
    expect(boostedRates.grossProduction.energy).toBeGreaterThan(neutralRates.grossProduction.energy);
  });
});

describe('economyEngine - applyEconomyTick', () => {
  it('applies positive and negative net rates, clamps at >= 0, and reports deficits & surplusHighlights', () => {
    const rates = calculateProductionChains({
      resources: {
        energy: 2,
        population: 0,
        power: 10,
        wisdom: 10,
        gold: 5,
      },
      generationRates: {
        energy: 1,
        population: 0,
        power: 4,
        wisdom: 6,
      },
      villagePlots: [
        { plotId: 'l1', kind: 'lab', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'b1', kind: 'barracks', builtAt: '2026-01-01T00:00:00.000Z' },
      ],
      villageSoldiers: 40, // gold upkeep = 2
    });

    // Energy netRate is negative (gross 1 - consumption 6 = -5), starting energy = 2 -> clamps to 0
    // Gold netRate is -2, starting gold = 5 -> over 3 ticks clamps to 0
    const tick = applyEconomyTick(
      { energy: 2, population: 0, power: 10, wisdom: 10, gold: 5 },
      rates,
      3,
    );

    expect(tick.nextResources.energy).toBe(0);
    expect(tick.nextResources.gold).toBe(0);
    expect(tick.nextResources.wisdom).toBeGreaterThan(10);
    expect(tick.nextResources.power).toBeGreaterThan(10);

    const energyDeficit = tick.deficits.find((d) => d.resource === 'energy');
    const goldDeficit = tick.deficits.find((d) => d.resource === 'gold');
    expect(energyDeficit?.depleted).toBe(true);
    expect(goldDeficit?.depleted).toBe(true);

    expect(tick.surplusHighlights.some((s) => s.resource === 'wisdom')).toBe(true);
    expect(tick.surplusHighlights.some((s) => s.resource === 'power')).toBe(true);
  });

  it('respects optional resourceCaps while never clamping uncapped gold', () => {
    const rates = calculateProductionChains({
      resources: { energy: 495, population: 100, power: 98, wisdom: 50, gold: 1000 },
      generationRates: { energy: 20, population: 5, power: 10, wisdom: 8 },
    });

    const tick = applyEconomyTick(
      { energy: 495, population: 100, power: 98, wisdom: 50, gold: 1000 },
      rates,
      2,
      { energy: 500, population: 105, power: 100, wisdom: 500 },
    );

    expect(tick.nextResources.energy).toBe(500);
    expect(tick.nextResources.population).toBe(105);
    expect(tick.nextResources.power).toBe(100);
    expect(tick.nextResources.gold).toBeGreaterThan(1000);
  });

  it('safely handles NaN, Infinity, negative ticks, and corrupted input resources', () => {
    const rates = calculateProductionChains({
      resources: { energy: 100, population: 60, power: 20, wisdom: 20, gold: 100 },
      generationRates: { energy: 10, population: 3, power: 2, wisdom: 2 },
    });

    const corruptedResources = {
      energy: Number.NaN,
      population: -50,
      power: Number.POSITIVE_INFINITY,
      wisdom: Number.NEGATIVE_INFINITY,
      gold: -10,
    };

    for (const badTicks of [0, -3, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const result = applyEconomyTick(corruptedResources, rates, badTicks);
      for (const key of ECONOMY_RESOURCE_KEYS) {
        expect(Number.isFinite(result.nextResources[key])).toBe(true);
        expect(result.nextResources[key]).toBe(0);
        expect(result.deltas[key]).toBe(0);
      }
      expect(result.surplusHighlights).toEqual([]);
    }

    // Corrupted rates object with NaN/Infinity should still yield safe finite values
    const corruptedRates: EconomyResourceRates = {
      ...rates,
      netRate: {
        energy: Number.NaN,
        population: Number.POSITIVE_INFINITY,
        power: Number.NEGATIVE_INFINITY,
        wisdom: -999999,
        gold: 10,
      },
    };
    const safeTick = applyEconomyTick(
      { energy: 50, population: 50, power: 50, wisdom: 50, gold: 50 },
      corruptedRates,
      1,
    );
    for (const key of ECONOMY_RESOURCE_KEYS) {
      expect(Number.isFinite(safeTick.nextResources[key])).toBe(true);
      expect(safeTick.nextResources[key]).toBeGreaterThanOrEqual(0);
    }
    expect(safeTick.nextResources.wisdom).toBe(0);
    expect(safeTick.nextResources.gold).toBe(60);
  });
});

describe('economyEngine - getEconomyHealthSummary', () => {
  it('classifies booming economy with Persian label and no bottleneck', () => {
    const rates = calculateProductionChains({
      resources: { energy: 400, population: 150, power: 50, wisdom: 50, gold: 400 },
      generationRates: { energy: 20, population: 6, power: 4, wisdom: 6 },
      villagePlots: [
        { plotId: 'f1', kind: 'farm', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'l1', kind: 'lab', builtAt: '2026-01-01T00:00:00.000Z' },
      ],
    });
    const tick = applyEconomyTick(
      { energy: 400, population: 150, power: 50, wisdom: 50, gold: 400 },
      rates,
      1,
    );

    const summary = getEconomyHealthSummary(rates, tick.deficits);
    expect(summary.status).toBe('booming');
    expect(summary.labelFa).toBe('اقتصاد شکوفا');
    expect(summary.bottleneckResource).toBeNull();
    expect(summary.bottleneckLabelFa).toBeNull();
    expect(summary.overallEfficiencyPercent).toBe(100);
  });

  it('classifies stable economy for balanced modest growth below booming threshold', () => {
    const rates = calculateProductionChains({
      resources: { energy: 80, population: 20, power: 10, wisdom: 10, gold: 100 },
      generationRates: { energy: 2, population: 1, power: 0, wisdom: 1 },
    });
    const tick = applyEconomyTick(
      { energy: 80, population: 20, power: 10, wisdom: 10, gold: 100 },
      rates,
      1,
    );

    const summary = getEconomyHealthSummary(rates, tick.deficits);
    expect(summary.status).toBe('stable');
    expect(summary.labelFa).toBe('اقتصاد پایدار');
    expect(summary.bottleneckResource).toBeNull();
    expect(summary.deficitCount).toBe(0);
  });

  it('classifies strained economy when a single non-depleted deficit or mild throttling occurs', () => {
    // High energy reserve prevents depletion or famine, but energy consumption slightly exceeds production
    const rates = calculateProductionChains({
      resources: { energy: 300, population: 120, power: 20, wisdom: 20, gold: 200 },
      generationRates: { energy: 3, population: 2, power: 1, wisdom: 2 },
      villagePlots: [
        { plotId: 'l1', kind: 'lab', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'b1', kind: 'barracks', builtAt: '2026-01-01T00:00:00.000Z' },
      ],
    });
    // Gross energy = 3, consumption = pop(2) + lab(2) + barracks(2) = 6 -> netRate.energy = -3 (not depleted)
    const tick = applyEconomyTick(
      { energy: 300, population: 120, power: 20, wisdom: 20, gold: 200 },
      rates,
      1,
    );

    const summary = getEconomyHealthSummary(rates, tick.deficits);
    expect(summary.status).toBe('strained');
    expect(summary.labelFa).toBe('تحت فشار');
    expect(summary.bottleneckResource).toBe('energy');
    expect(summary.bottleneckLabelFa).toBe(ECONOMY_RESOURCE_LABELS_FA.energy);
    expect(summary.deficitCount).toBe(1);
  });

  it('classifies crisis economy during severe energy drought, famine, or depleted deficit', () => {
    const rates = calculateProductionChains({
      resources: { energy: 0, population: 200, power: 30, wisdom: 30, gold: 100 },
      generationRates: { energy: 0, population: 4, power: 3, wisdom: 4 },
      villagePlots: [
        { plotId: 'l1', kind: 'lab', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'b1', kind: 'barracks', builtAt: '2026-01-01T00:00:00.000Z' },
      ],
    });
    const tick = applyEconomyTick(
      { energy: 0, population: 200, power: 30, wisdom: 30, gold: 100 },
      rates,
      1,
    );

    const summary = getEconomyHealthSummary(rates, tick.deficits);
    expect(summary.status).toBe('crisis');
    expect(summary.labelFa).toBe('بحران اقتصادی');
    expect(summary.bottleneckResource).not.toBeNull();
    expect(summary.bottleneckLabelFa).not.toBeNull();
    expect(summary.overallEfficiencyPercent).toBeLessThan(50);
  });
});
