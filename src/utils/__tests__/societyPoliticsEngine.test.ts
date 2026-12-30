import { describe, expect, it } from 'vitest';
import { calculateProductionChains } from '../economyEngine';
import {
  calculatePoliticsEconomyModifiers,
  calculateSocialNeeds,
  DEFAULT_GOVERNMENT_TYPE,
  DEFAULT_TAX_POLICY,
  deriveDefaultGovernmentType,
  deriveDefaultTaxPolicy,
  getSocietyStatusSummary,
  GOVERNMENT_CONFIGS,
  GOVERNMENT_TYPES,
  NEUTRAL_POLITICS_ECONOMY_MODIFIERS,
  SOCIETY_POLITICS_CONFIG,
  TAX_POLICIES,
  TAX_POLICY_CONFIGS,
  type GovernmentType,
  type TaxPolicy,
} from '../societyPoliticsEngine';

describe('societyPoliticsEngine - governments, tax policies, and deterministic defaults', () => {
  it('defines all 5 GovernmentTypes with Persian labels and bounded modifiers', () => {
    expect(GOVERNMENT_TYPES).toEqual([
      'tribal_council',
      'monarchy',
      'republic',
      'technocracy',
      'theocracy',
    ]);

    for (const gov of GOVERNMENT_TYPES) {
      const cfg = GOVERNMENT_CONFIGS[gov];
      expect(cfg.id).toBe(gov);
      expect(cfg.labelFa.trim().length).toBeGreaterThan(0);
      expect(cfg.shortLabelFa.trim().length).toBeGreaterThan(0);
      expect(cfg.taxEfficiency).toBeGreaterThan(0.5);
      expect(cfg.taxEfficiency).toBeLessThanOrEqual(1.5);
      expect(cfg.researchBonus).toBeGreaterThan(0.5);
      expect(cfg.researchBonus).toBeLessThanOrEqual(1.5);
      expect(cfg.militaryBonus).toBeGreaterThan(0.5);
      expect(cfg.militaryBonus).toBeLessThanOrEqual(1.5);
      expect(Number.isFinite(cfg.stabilityBonus)).toBe(true);
    }

    // Distinct strategic identities across all 5 governments
    expect(GOVERNMENT_CONFIGS.technocracy.researchBonus).toBeGreaterThan(
      GOVERNMENT_CONFIGS.theocracy.researchBonus,
    );
    expect(GOVERNMENT_CONFIGS.theocracy.stabilityBonus).toBeGreaterThan(
      GOVERNMENT_CONFIGS.technocracy.stabilityBonus,
    );
    expect(GOVERNMENT_CONFIGS.monarchy.militaryBonus).toBeGreaterThan(
      GOVERNMENT_CONFIGS.republic.militaryBonus,
    );
    expect(GOVERNMENT_CONFIGS.monarchy.taxEfficiency).toBeGreaterThan(
      GOVERNMENT_CONFIGS.tribal_council.taxEfficiency,
    );
    expect(GOVERNMENT_CONFIGS.republic.happinessBonus).toBeGreaterThan(
      GOVERNMENT_CONFIGS.monarchy.happinessBonus,
    );
  });

  it('defines all 3 TaxPolicies with monotonic gold vs. happiness trade-offs', () => {
    expect(TAX_POLICIES).toEqual(['low', 'balanced', 'high']);

    const low = TAX_POLICY_CONFIGS.low;
    const balanced = TAX_POLICY_CONFIGS.balanced;
    const high = TAX_POLICY_CONFIGS.high;

    expect(low.goldMultiplier).toBeLessThan(balanced.goldMultiplier);
    expect(balanced.goldMultiplier).toBe(1);
    expect(high.goldMultiplier).toBeGreaterThan(balanced.goldMultiplier);

    expect(low.happinessImpact).toBeGreaterThan(balanced.happinessImpact);
    expect(balanced.happinessImpact).toBe(0);
    expect(high.happinessImpact).toBeLessThan(balanced.happinessImpact);

    expect(low.stabilityImpact).toBeGreaterThan(high.stabilityImpact);
  });

  it('derives deterministic default government and tax policy when save fields are absent', () => {
    expect(deriveDefaultGovernmentType()).toBe(DEFAULT_GOVERNMENT_TYPE);
    expect(deriveDefaultTaxPolicy()).toBe(DEFAULT_TAX_POLICY);

    expect(deriveDefaultGovernmentType({ seedId: 'science', era: 1 })).toBe('technocracy');
    expect(deriveDefaultGovernmentType({ seedId: 'mystic', era: 1 })).toBe('theocracy');
    expect(deriveDefaultGovernmentType({ era: 1, villageSoldiers: 50 })).toBe('monarchy');
    expect(deriveDefaultGovernmentType({ era: 4, knowledgeLevel: 4 })).toBe('republic');
    expect(deriveDefaultGovernmentType({ era: 1, knowledgeLevel: 1 })).toBe('tribal_council');
  });
});

describe('societyPoliticsEngine - calculateSocialNeeds', () => {
  it('computes high happiness and stability during food surplus, comfortable housing, and low taxes', () => {
    const result = calculateSocialNeeds({
      foodBalance: 35,
      housingUtilizationPercent: 45,
      taxPolicy: 'low',
      government: 'republic',
    });

    expect(result.isFamine).toBe(false);
    expect(result.isOvercrowded).toBe(false);
    expect(result.happiness).toBeGreaterThanOrEqual(85);
    expect(result.happiness).toBeLessThanOrEqual(100);
    expect(result.stability).toBeGreaterThanOrEqual(80);
    expect(result.stability).toBeLessThanOrEqual(100);
  });

  it('penalizes happiness and stability cleanly during famine, overcrowding, and high taxes while clamping to 0–100', () => {
    const surplus = calculateSocialNeeds({
      foodBalance: 25,
      housingUtilizationPercent: 50,
      taxPolicy: 'balanced',
      government: 'tribal_council',
    });
    const famine = calculateSocialNeeds({
      foodBalance: -40,
      isFamine: true,
      housingUtilizationPercent: 50,
      taxPolicy: 'balanced',
      government: 'tribal_council',
    });
    const overcrowded = calculateSocialNeeds({
      foodBalance: 25,
      housingUtilizationPercent: 115,
      taxPolicy: 'balanced',
      government: 'tribal_council',
    });
    const highTax = calculateSocialNeeds({
      foodBalance: 25,
      housingUtilizationPercent: 50,
      taxPolicy: 'high',
      government: 'tribal_council',
    });
    const worstCase = calculateSocialNeeds({
      foodBalance: -500,
      foodDeficit: 500,
      isFamine: true,
      housingUtilizationPercent: 250,
      taxPolicy: 'high',
      government: 'monarchy',
    });

    expect(famine.isFamine).toBe(true);
    expect(famine.happiness).toBeLessThan(surplus.happiness);
    expect(famine.stability).toBeLessThan(surplus.stability);

    expect(overcrowded.isOvercrowded).toBe(true);
    expect(overcrowded.happiness).toBeLessThan(surplus.happiness);
    expect(overcrowded.stability).toBeLessThan(surplus.stability);

    expect(highTax.happiness).toBeLessThan(surplus.happiness);
    expect(highTax.stability).toBeLessThan(surplus.stability);

    // Extreme worst-case must stay cleanly bounded inside [0, 100]
    expect(worstCase.happiness).toBeGreaterThanOrEqual(0);
    expect(worstCase.happiness).toBeLessThanOrEqual(100);
    expect(worstCase.stability).toBeGreaterThanOrEqual(0);
    expect(worstCase.stability).toBeLessThanOrEqual(100);
    expect(worstCase.happiness).toBeLessThan(20);
    expect(worstCase.stability).toBeLessThan(25);
  });

  it('smoothly converges nextStability toward target stability and sanitizes NaN/Infinity inputs', () => {
    const stepped = calculateSocialNeeds({
      foodBalance: -30,
      isFamine: true,
      housingUtilizationPercent: 100,
      taxPolicy: 'high',
      government: 'monarchy',
      currentStability: 80,
    });
    expect(stepped.nextStability).toBeLessThan(80);
    expect(stepped.nextStability).toBeGreaterThan(stepped.stability);

    const corrupted = calculateSocialNeeds({
      foodBalance: Number.NaN,
      foodDeficit: Number.NEGATIVE_INFINITY,
      housingUtilizationPercent: Number.POSITIVE_INFINITY,
      taxPolicy: 'invalid' as TaxPolicy,
      government: 'unknown' as GovernmentType,
      currentStability: Number.NaN,
    });
    expect(Number.isFinite(corrupted.happiness)).toBe(true);
    expect(Number.isFinite(corrupted.stability)).toBe(true);
    expect(Number.isFinite(corrupted.nextStability)).toBe(true);
    expect(corrupted.happiness).toBeGreaterThanOrEqual(0);
    expect(corrupted.happiness).toBeLessThanOrEqual(100);
    expect(corrupted.stability).toBeGreaterThanOrEqual(0);
    expect(corrupted.stability).toBeLessThanOrEqual(100);
    expect(corrupted.government).toBe(DEFAULT_GOVERNMENT_TYPE);
    expect(corrupted.taxPolicy).toBe(DEFAULT_TAX_POLICY);
  });
});

describe('societyPoliticsEngine - calculatePoliticsEconomyModifiers & economy integration', () => {
  it('boosts output under high happiness/stability and lowers efficiency with rising unrestRisk under crisis', () => {
    const golden = calculatePoliticsEconomyModifiers('republic', 'balanced', 92, 90);
    const neutral = calculatePoliticsEconomyModifiers('tribal_council', 'balanced', 65, 65);
    const crisis = calculatePoliticsEconomyModifiers('monarchy', 'high', 15, 18);

    expect(golden.unrestRisk).toBe(0);
    expect(golden.productionMultiplier).toBeGreaterThan(1);
    expect(golden.researchMultiplier).toBeGreaterThan(neutral.researchMultiplier);

    expect(crisis.unrestRisk).toBeGreaterThan(0.5);
    expect(crisis.unrestRisk).toBeLessThanOrEqual(1);
    expect(crisis.productionMultiplier).toBeLessThan(neutral.productionMultiplier);
    expect(crisis.productionMultiplier).toBeGreaterThanOrEqual(
      SOCIETY_POLITICS_CONFIG.minProductionMultiplier,
    );
    expect(crisis.taxMultiplier).toBeGreaterThanOrEqual(
      SOCIETY_POLITICS_CONFIG.minTaxMultiplier,
    );
  });

  it('enforces strict bounds across every GovernmentType, TaxPolicy, and corrupted numeric input', () => {
    for (const gov of GOVERNMENT_TYPES) {
      for (const tax of TAX_POLICIES) {
        for (const [hap, stab] of [
          [0, 0],
          [50, 50],
          [100, 100],
          [Number.NaN, Number.POSITIVE_INFINITY],
          [-50, 999],
        ]) {
          const mods = calculatePoliticsEconomyModifiers(gov, tax, hap, stab);
          expect(Number.isFinite(mods.productionMultiplier)).toBe(true);
          expect(Number.isFinite(mods.energyMultiplier)).toBe(true);
          expect(Number.isFinite(mods.taxMultiplier)).toBe(true);
          expect(Number.isFinite(mods.researchMultiplier)).toBe(true);
          expect(Number.isFinite(mods.militaryMultiplier)).toBe(true);
          expect(Number.isFinite(mods.unrestRisk)).toBe(true);

          expect(mods.productionMultiplier).toBeGreaterThanOrEqual(
            SOCIETY_POLITICS_CONFIG.minProductionMultiplier,
          );
          expect(mods.productionMultiplier).toBeLessThanOrEqual(
            SOCIETY_POLITICS_CONFIG.maxProductionMultiplier,
          );
          expect(mods.taxMultiplier).toBeGreaterThanOrEqual(
            SOCIETY_POLITICS_CONFIG.minTaxMultiplier,
          );
          expect(mods.taxMultiplier).toBeLessThanOrEqual(
            SOCIETY_POLITICS_CONFIG.maxTaxMultiplier,
          );
          expect(mods.researchMultiplier).toBeGreaterThanOrEqual(
            SOCIETY_POLITICS_CONFIG.minResearchMultiplier,
          );
          expect(mods.researchMultiplier).toBeLessThanOrEqual(
            SOCIETY_POLITICS_CONFIG.maxResearchMultiplier,
          );
          expect(mods.militaryMultiplier).toBeGreaterThanOrEqual(
            SOCIETY_POLITICS_CONFIG.minMilitaryMultiplier,
          );
          expect(mods.militaryMultiplier).toBeLessThanOrEqual(
            SOCIETY_POLITICS_CONFIG.maxMilitaryMultiplier,
          );
          expect(mods.unrestRisk).toBeGreaterThanOrEqual(0);
          expect(mods.unrestRisk).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('wires cleanly into economyEngine while staying neutral when politics is omitted', () => {
    const baseInput = {
      resources: { energy: 400, population: 200, power: 60, wisdom: 80, gold: 500 },
      generationRates: { energy: 24, population: 5, power: 10, wisdom: 12 },
      villagePlots: [
        { plotId: 'f1', kind: 'farm' as const, builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'l1', kind: 'lab' as const, builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'b1', kind: 'barracks' as const, builtAt: '2026-01-01T00:00:00.000Z' },
      ],
    };

    const omitted = calculateProductionChains(baseInput);
    expect(omitted.politicsModifiers).toEqual(NEUTRAL_POLITICS_ECONOMY_MODIFIERS);

    const technocracyHighHappiness = calculateProductionChains({
      ...baseInput,
      politics: {
        government: 'technocracy',
        taxPolicy: 'balanced',
        happiness: 85,
        stability: 82,
      },
    });
    const monarchyHighTax = calculateProductionChains({
      ...baseInput,
      politics: {
        government: 'monarchy',
        taxPolicy: 'high',
        happiness: 70,
        stability: 72,
      },
    });
    const lowTaxPeaceful = calculateProductionChains({
      ...baseInput,
      politics: {
        government: 'tribal_council',
        taxPolicy: 'low',
        happiness: 80,
        stability: 80,
      },
    });
    const severeUnrest = calculateProductionChains({
      ...baseInput,
      politics: {
        government: 'monarchy',
        taxPolicy: 'high',
        happiness: 10,
        stability: 12,
      },
    });

    expect(technocracyHighHappiness.grossProduction.wisdom).toBeGreaterThan(
      omitted.grossProduction.wisdom,
    );
    expect(monarchyHighTax.grossProduction.power).toBeGreaterThan(omitted.grossProduction.power);
    expect(monarchyHighTax.grossProduction.gold).toBeGreaterThan(lowTaxPeaceful.grossProduction.gold);
    expect(severeUnrest.grossProduction.energy).toBeLessThan(omitted.grossProduction.energy);
    expect(severeUnrest.grossProduction.wisdom).toBeLessThan(omitted.grossProduction.wisdom);
  });
});

describe('societyPoliticsEngine - getSocietyStatusSummary', () => {
  it('classifies all 4 society states with natural Persian labels and contextual primary grievance', () => {
    const goldenAge = getSocietyStatusSummary(90, 88, 0, 'republic');
    expect(goldenAge.status).toBe('golden_age');
    expect(goldenAge.labelFa).toBe('عصر طلایی');
    expect(goldenAge.governmentLabelFa).toBe(GOVERNMENT_CONFIGS.republic.labelFa);
    expect(goldenAge.primaryGrievance).toBeNull();

    const harmonious = getSocietyStatusSummary(70, 72, 0.04, 'tribal_council');
    expect(harmonious.status).toBe('harmonious');
    expect(harmonious.labelFa).toBe('جامعه همبسته');
    expect(harmonious.primaryGrievance).toBeNull();

    const tense = getSocietyStatusSummary(50, 56, 0.22, 'monarchy', {
      taxPolicy: 'high',
    });
    expect(tense.status).toBe('tense');
    expect(tense.labelFa).toBe('جامعه پرتنش');
    expect(tense.primaryGrievance).toContain('مالیات');

    const unrestFamine = getSocietyStatusSummary(22, 28, 0.65, 'theocracy', {
      isFamine: true,
    });
    expect(unrestFamine.status).toBe('unrest');
    expect(unrestFamine.labelFa).toBe('ناآرامی و شورش');
    expect(unrestFamine.primaryGrievance).toContain('قحطی');
    expect(unrestFamine.unrestRiskPercent).toBe(65);

    const unrestOvercrowded = getSocietyStatusSummary(30, 40, 0.5, 'technocracy', {
      housingUtilizationPercent: 105,
    });
    expect(unrestOvercrowded.status).toBe('unrest');
    expect(unrestOvercrowded.primaryGrievance).toContain('مسکن');
  });
});
