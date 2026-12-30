import { describe, expect, it } from 'vitest';
import { calculateProductionChains } from '../economyEngine';
import {
  calculateHousingCapacity,
  calculatePopulationTick,
  calculateWorkforceMultipliers,
  DEFAULT_WORKFORCE_ALLOCATION,
  deriveDefaultWorkforceAllocation,
  getPopulationStatusSummary,
  normalizeWorkforceAllocation,
  POPULATION_ENGINE_CONFIG,
  resolveWorkforcePresetId,
  WORKFORCE_PRESETS,
  WORKFORCE_SECTORS,
} from '../populationEngine';

describe('populationEngine - calculateHousingCapacity', () => {
  it('returns base settlement capacity when optional fields or state are omitted', () => {
    const emptyResult = calculateHousingCapacity();
    expect(emptyResult.totalCapacity).toBe(POPULATION_ENGINE_CONFIG.baseSettlementCapacity);
    expect(emptyResult.breakdown).toEqual({
      baseSettlement: 150,
      houses: 0,
      houseUpgrades: 0,
      settlements: 0,
      colonies: 0,
      bioDomes: 0,
    });
  });

  it('aggregates houses, house upgrade levels, settlements, colonies, and bio-domes accurately', () => {
    const result = calculateHousingCapacity({
      villagePlots: [
        { plotId: 'p1', kind: 'house', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'p2', kind: 'house', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'p3', kind: 'farm', builtAt: '2026-01-01T00:00:00.000Z' },
      ],
      houseUpgradeLevel: 3, // 2 levels above base -> +600
      citiesStatus: {
        city_a: 'allied',
        city_b: 'conquered',
      }, // 2 settlements -> +240
      colonies: [
        {
          id: 'moon',
          name: 'ماه',
          energyRateBonus: 6,
          populationRateBonus: 4,
          colonizedAt: '2026-01-01T00:00:00.000Z',
        }, // +300
        {
          id: 'mars',
          name: 'مریخ',
          energyRateBonus: 10,
          populationRateBonus: 7,
          colonizedAt: '2026-01-01T00:00:00.000Z',
        }, // +500
      ],
      planetUpgrades: {
        home: { bio_dome: 2 }, // 300 * 2 * 1 = +600
        moon: { bio_dome: 1 }, // 300 * 1 * 1.25 = +375
        mars: {},
        venus: {},
      },
      isHomePlanet: true,
    });

    expect(result.breakdown.baseSettlement).toBe(150);
    expect(result.breakdown.houses).toBe(100);
    expect(result.breakdown.houseUpgrades).toBe(600);
    expect(result.breakdown.settlements).toBe(240);
    expect(result.breakdown.colonies).toBe(800);
    expect(result.breakdown.bioDomes).toBe(975);
    expect(result.totalCapacity).toBe(150 + 100 + 600 + 240 + 800 + 975);
  });

  it('excludes home colonies and home bio-domes on conquered non-home planets and sanitizes invalid inputs', () => {
    const nonHome = calculateHousingCapacity({
      houseUpgradeLevel: Number.NaN,
      houseCount: -5,
      settlementCount: Number.POSITIVE_INFINITY,
      colonies: [
        {
          id: 'venus',
          name: 'زهره',
          energyRateBonus: 16,
          populationRateBonus: 11,
          colonizedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      planetUpgrades: {
        home: { bio_dome: 5 },
        moon: {},
        mars: {},
        venus: {},
      },
      isHomePlanet: false,
    });

    expect(nonHome.breakdown.colonies).toBe(0);
    expect(nonHome.breakdown.bioDomes).toBe(0);
    expect(nonHome.totalCapacity).toBe(POPULATION_ENGINE_CONFIG.baseSettlementCapacity);
  });
});

describe('populationEngine - calculatePopulationTick', () => {
  it('grows smoothly under food surplus when housing has ample headroom', () => {
    const result = calculatePopulationTick({
      currentPopulation: 100,
      housingCapacity: 300,
      foodBalance: 25,
      baseGrowth: 8,
    });

    expect(result.isFamine).toBe(false);
    expect(result.isOvercrowded).toBe(false);
    expect(result.overcrowdingMultiplier).toBe(1);
    expect(result.delta).toBe(8);
    expect(result.nextPopulation).toBe(108);
    expect(result.status.status).toBe('thriving');
  });

  it('applies overcrowding slowdown near housing capacity and stops growth at the cap without shrinking existing saves', () => {
    const openGrowth = calculatePopulationTick({
      currentPopulation: 100,
      housingCapacity: 200,
      foodBalance: 30,
      baseGrowth: 10,
    });
    const nearCapGrowth = calculatePopulationTick({
      currentPopulation: 185, // 92.5% utilization -> inside overcrowding taper band
      housingCapacity: 200,
      foodBalance: 30,
      baseGrowth: 10,
    });
    const atCapGrowth = calculatePopulationTick({
      currentPopulation: 200,
      housingCapacity: 200,
      foodBalance: 30,
      baseGrowth: 10,
    });
    const legacyOverCapSave = calculatePopulationTick({
      currentPopulation: 420, // Legacy save above housing capacity
      housingCapacity: 150,
      foodBalance: 30,
      baseGrowth: 10,
    });

    expect(nearCapGrowth.overcrowdingMultiplier).toBeLessThan(1);
    expect(nearCapGrowth.delta).toBeGreaterThan(0);
    expect(nearCapGrowth.delta).toBeLessThan(openGrowth.delta);

    expect(atCapGrowth.overcrowdingMultiplier).toBe(0);
    expect(atCapGrowth.delta).toBe(0);
    expect(atCapGrowth.nextPopulation).toBe(200);
    expect(atCapGrowth.isOvercrowded).toBe(true);
    expect(atCapGrowth.status.status).toBe('overcrowded');

    expect(legacyOverCapSave.delta).toBe(0);
    expect(legacyOverCapSave.nextPopulation).toBe(420);
    expect(legacyOverCapSave.status.status).toBe('overcrowded');
  });

  it('declines gradually during famine and safely clamps at the minimum viable floor', () => {
    const firstTick = calculatePopulationTick({
      currentPopulation: 120,
      housingCapacity: 300,
      foodBalance: -25,
    });

    expect(firstTick.isFamine).toBe(true);
    expect(firstTick.delta).toBeLessThan(0);
    expect(firstTick.famineLoss).toBeGreaterThan(0);
    expect(firstTick.nextPopulation).toBeLessThan(120);
    expect(firstTick.nextPopulation).toBeGreaterThanOrEqual(
      POPULATION_ENGINE_CONFIG.minimumViablePopulation,
    );
    expect(firstTick.status.status).toBe('famine');

    // Sustained extreme famine over many ticks must never go below minimum viable floor
    const prolongedFamine = calculatePopulationTick({
      currentPopulation: 40,
      housingCapacity: 300,
      foodBalance: -500,
      isFoodScarce: true,
      elapsedTicks: 50,
    });

    expect(prolongedFamine.nextPopulation).toBe(
      POPULATION_ENGINE_CONFIG.minimumViablePopulation,
    );
    expect(prolongedFamine.nextPopulation).toBeGreaterThanOrEqual(0);

    // Already-tiny settlement below floor must never increase or go negative during famine
    const tinySettlement = calculatePopulationTick({
      currentPopulation: 6,
      housingCapacity: 150,
      foodBalance: -30,
    });
    expect(tinySettlement.nextPopulation).toBe(6);
    expect(tinySettlement.delta).toBe(0);
  });

  it('handles NaN, Infinity, negative numbers, and zero ticks safely without NaN outputs', () => {
    const corrupted = calculatePopulationTick({
      currentPopulation: Number.NaN,
      housingCapacity: Number.NEGATIVE_INFINITY,
      foodBalance: Number.POSITIVE_INFINITY,
      foodDeficit: Number.NaN,
      baseGrowth: Number.NaN,
      elapsedTicks: Number.NaN,
    });

    expect(Number.isFinite(corrupted.nextPopulation)).toBe(true);
    expect(Number.isFinite(corrupted.delta)).toBe(true);
    expect(Number.isFinite(corrupted.utilizationPercent)).toBe(true);
    expect(corrupted.nextPopulation).toBe(0);
    expect(corrupted.delta).toBe(0);

    const zeroTicks = calculatePopulationTick({
      currentPopulation: 100,
      housingCapacity: 200,
      foodBalance: 50,
      baseGrowth: 12,
      elapsedTicks: 0,
    });
    expect(zeroTicks.nextPopulation).toBe(100);
    expect(zeroTicks.delta).toBe(0);
  });
});

describe('populationEngine - workforce allocation & multipliers', () => {
  it('normalizes arbitrary, partial, negative, and corrupted allocations to sum to exactly 100', () => {
    const thirds = normalizeWorkforceAllocation({
      agriculture: 1,
      industry: 1,
      research: 1,
      defense: 0,
    });
    expect(
      thirds.agriculture + thirds.industry + thirds.research + thirds.defense,
    ).toBe(100);
    expect(thirds).toEqual({ agriculture: 34, industry: 33, research: 33, defense: 0 });

    const invalid = normalizeWorkforceAllocation({
      agriculture: -20,
      industry: Number.NaN,
      research: Number.POSITIVE_INFINITY,
      defense: 0,
    });
    expect(invalid).toEqual(DEFAULT_WORKFORCE_ALLOCATION);

    const empty = normalizeWorkforceAllocation(null);
    expect(empty).toEqual(DEFAULT_WORKFORCE_ALLOCATION);
  });

  it('derives deterministic defaults from village plots when save lacks workforce data', () => {
    const emptyDefault = deriveDefaultWorkforceAllocation({});
    expect(emptyDefault).toEqual(DEFAULT_WORKFORCE_ALLOCATION);
    expect(resolveWorkforcePresetId(emptyDefault)).toBe('balanced');

    const farmHeavy = deriveDefaultWorkforceAllocation({
      villagePlots: [
        { plotId: 'f1', kind: 'farm', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'f2', kind: 'farm', builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'f3', kind: 'farm', builtAt: '2026-01-01T00:00:00.000Z' },
      ],
    });
    const sum = WORKFORCE_SECTORS.reduce((acc, s) => acc + farmHeavy[s], 0);
    expect(sum).toBe(100);
    expect(farmHeavy.agriculture).toBeGreaterThan(farmHeavy.research);
  });

  it('computes bounded multipliers, exact worker partitions, and neutral balanced rates', () => {
    const balanced = calculateWorkforceMultipliers(DEFAULT_WORKFORCE_ALLOCATION, 200);
    expect(balanced.agriculture).toBe(1);
    expect(balanced.industry).toBe(1);
    expect(balanced.research).toBe(1);
    expect(balanced.defense).toBe(1);
    expect(
      balanced.workers.agriculture +
        balanced.workers.industry +
        balanced.workers.research +
        balanced.workers.defense,
    ).toBe(200);

    // Extreme 100/0/0/0 allocation must respect upper and lower bounds strictly
    const extreme = calculateWorkforceMultipliers(
      { agriculture: 100, industry: 0, research: 0, defense: 0 },
      5000,
    );
    expect(extreme.agriculture).toBeLessThanOrEqual(
      POPULATION_ENGINE_CONFIG.maxWorkforceMultiplier,
    );
    expect(extreme.agriculture).toBeGreaterThan(1.3);
    expect(extreme.industry).toBeGreaterThanOrEqual(
      POPULATION_ENGINE_CONFIG.minWorkforceMultiplier,
    );
    expect(extreme.research).toBeGreaterThanOrEqual(
      POPULATION_ENGINE_CONFIG.minWorkforceMultiplier,
    );
    expect(extreme.defense).toBeGreaterThanOrEqual(
      POPULATION_ENGINE_CONFIG.minWorkforceMultiplier,
    );

    // Zero population yields neutral multipliers (no phantom bonuses)
    const zeroPop = calculateWorkforceMultipliers(
      { agriculture: 100, industry: 0, research: 0, defense: 0 },
      0,
    );
    expect(zeroPop.agriculture).toBe(1);
    expect(zeroPop.industry).toBe(1);
    expect(zeroPop.research).toBe(1);
    expect(zeroPop.defense).toBe(1);
  });

  it('integrates with economyEngine production chains while preserving neutral behavior when omitted', () => {
    const baseInput = {
      resources: { energy: 400, population: 200, power: 50, wisdom: 80, gold: 400 },
      generationRates: { energy: 20, population: 5, power: 10, wisdom: 12 },
      villagePlots: [
        { plotId: 'f1', kind: 'farm' as const, builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'l1', kind: 'lab' as const, builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'b1', kind: 'barracks' as const, builtAt: '2026-01-01T00:00:00.000Z' },
      ],
    };

    const omittedRates = calculateProductionChains(baseInput);
    const balancedRates = calculateProductionChains({
      ...baseInput,
      workforceAllocation: DEFAULT_WORKFORCE_ALLOCATION,
    });
    expect(balancedRates.grossProduction).toEqual(omittedRates.grossProduction);

    const agriPreset = WORKFORCE_PRESETS.find((p) => p.id === 'agriculture')!;
    const researchPreset = WORKFORCE_PRESETS.find((p) => p.id === 'research')!;
    const defensePreset = WORKFORCE_PRESETS.find((p) => p.id === 'defense')!;
    const industryPreset = WORKFORCE_PRESETS.find((p) => p.id === 'industry')!;

    const agriRates = calculateProductionChains({
      ...baseInput,
      workforceAllocation: agriPreset.allocation,
    });
    const researchRates = calculateProductionChains({
      ...baseInput,
      workforceAllocation: researchPreset.allocation,
    });
    const defenseRates = calculateProductionChains({
      ...baseInput,
      workforceAllocation: defensePreset.allocation,
    });
    const industryRates = calculateProductionChains({
      ...baseInput,
      workforceAllocation: industryPreset.allocation,
    });

    expect(agriRates.grossProduction.energy).toBeGreaterThan(omittedRates.grossProduction.energy);
    expect(researchRates.grossProduction.wisdom).toBeGreaterThan(
      omittedRates.grossProduction.wisdom,
    );
    expect(defenseRates.grossProduction.power).toBeGreaterThan(
      omittedRates.grossProduction.power,
    );
    expect(industryRates.grossProduction.gold).toBeGreaterThan(omittedRates.grossProduction.gold);
  });
});

describe('populationEngine - getPopulationStatusSummary', () => {
  it('accurately classifies all five status states with Persian labels and utilization percentage', () => {
    const thriving = getPopulationStatusSummary(100, 250, 8, 0);
    expect(thriving.status).toBe('thriving');
    expect(thriving.labelFa).toBe('جمعیت شکوفا');
    expect(thriving.utilizationPercent).toBe(40);
    expect(thriving.headroom).toBe(150);

    const growing = getPopulationStatusSummary(100, 200, 2, 0);
    expect(growing.status).toBe('growing');
    expect(growing.labelFa).toBe('در حال رشد');
    expect(growing.utilizationPercent).toBe(50);

    const stagnant = getPopulationStatusSummary(100, 200, 0, 0);
    expect(stagnant.status).toBe('stagnant');
    expect(stagnant.labelFa).toBe('جمعیت راکد');
    expect(stagnant.utilizationPercent).toBe(50);

    const overcrowded = getPopulationStatusSummary(195, 200, 1, 0);
    expect(overcrowded.status).toBe('overcrowded');
    expect(overcrowded.labelFa).toBe('ازدحام مسکن');
    expect(overcrowded.utilizationPercent).toBe(98);
    expect(overcrowded.isOvercrowded).toBe(true);

    const famine = getPopulationStatusSummary(100, 200, -10, 15);
    expect(famine.status).toBe('famine');
    expect(famine.labelFa).toBe('قحطی جمعیتی');
    expect(famine.isFamine).toBe(true);
  });
});
