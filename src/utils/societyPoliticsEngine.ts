/**
 * Deterministic Social Needs & Political Structure Engine.
 *
 * Pure, side-effect-free calculations for civilization governance (`GovernmentType`),
 * taxation (`TaxPolicy`), citizen happiness & political stability (`0–100`),
 * bounded economic multipliers, unrest risk (`0–1`), and compact UI status summaries.
 *
 * Fully backward-compatible with `schemaVersion: 2` saves: when optional politics
 * fields are absent, deterministic defaults are derived without mutating save schemas.
 */

import type { ConcreteSeedId, VillagePlotState } from '../types/game';

export type GovernmentType =
  | 'tribal_council'
  | 'monarchy'
  | 'republic'
  | 'technocracy'
  | 'theocracy';

export const GOVERNMENT_TYPES: readonly GovernmentType[] = [
  'tribal_council',
  'monarchy',
  'republic',
  'technocracy',
  'theocracy',
] as const;

export interface GovernmentConfig {
  id: GovernmentType;
  labelFa: string;
  shortLabelFa: string;
  descriptionFa: string;
  /** Bounded tax collection multiplier. */
  taxEfficiency: number;
  /** Additive stability bonus in points. */
  stabilityBonus: number;
  /** Bounded research/wisdom production multiplier. */
  researchBonus: number;
  /** Bounded military/power production multiplier. */
  militaryBonus: number;
  /** Additive citizen morale/happiness adjustment in points. */
  happinessBonus: number;
}

export const GOVERNMENT_CONFIGS: Record<GovernmentType, GovernmentConfig> = {
  tribal_council: {
    id: 'tribal_council',
    labelFa: 'شورای قبیله‌ای',
    shortLabelFa: 'شورا',
    descriptionFa: 'همبستگی بومی و رضایت پایدار با مالیات ملایم و دفاع منسجم.',
    taxEfficiency: 0.95,
    stabilityBonus: 6,
    researchBonus: 1.0,
    militaryBonus: 1.05,
    happinessBonus: 4,
  },
  monarchy: {
    id: 'monarchy',
    labelFa: 'پادشاهی متمرکز',
    shortLabelFa: 'پادشاهی',
    descriptionFa: 'قدرت نظامی و درآمد مالیاتی بالا به بهای اندکی افت رضایت و پژوهش.',
    taxEfficiency: 1.12,
    stabilityBonus: 4,
    researchBonus: 0.96,
    militaryBonus: 1.14,
    happinessBonus: -2,
  },
  republic: {
    id: 'republic',
    labelFa: 'جمهوری مدنی',
    shortLabelFa: 'جمهوری',
    descriptionFa: 'بالاترین رضایت عمومی، ثبات مستحکم و رشد متعادل تجارت و دانش.',
    taxEfficiency: 1.08,
    stabilityBonus: 8,
    researchBonus: 1.08,
    militaryBonus: 0.98,
    happinessBonus: 6,
  },
  technocracy: {
    id: 'technocracy',
    labelFa: 'تکنوکراسی علمی',
    shortLabelFa: 'تکنوکراسی',
    descriptionFa: 'جهش چشمگیر در پژوهش و خرد سیاره با مدیریت کارآمد منابع.',
    taxEfficiency: 1.04,
    stabilityBonus: 2,
    researchBonus: 1.18,
    militaryBonus: 1.02,
    happinessBonus: 0,
  },
  theocracy: {
    id: 'theocracy',
    labelFa: 'حکومت آیینی',
    shortLabelFa: 'آیینی',
    descriptionFa: 'ثبات سیاسی کم‌نظیر و انضباط نظامی بالا با سرعت پژوهش کمتر.',
    taxEfficiency: 0.98,
    stabilityBonus: 12,
    researchBonus: 0.94,
    militaryBonus: 1.1,
    happinessBonus: 3,
  },
};

export const GOVERNMENT_PRESETS: readonly GovernmentConfig[] = GOVERNMENT_TYPES.map(
  (id) => GOVERNMENT_CONFIGS[id],
);

export type TaxPolicy = 'low' | 'balanced' | 'high';

export const TAX_POLICIES: readonly TaxPolicy[] = ['low', 'balanced', 'high'] as const;

export interface TaxPolicyConfig {
  id: TaxPolicy;
  labelFa: string;
  shortLabelFa: string;
  descriptionFa: string;
  /** Bounded gold-income multiplier. */
  goldMultiplier: number;
  /** Direct happiness impact in points. */
  happinessImpact: number;
  /** Direct political stability impact in points. */
  stabilityImpact: number;
}

export const TAX_POLICY_CONFIGS: Record<TaxPolicy, TaxPolicyConfig> = {
  low: {
    id: 'low',
    labelFa: 'مالیات سبک',
    shortLabelFa: 'سبک',
    descriptionFa: 'افزایش رضایت و آرامش جامعه در ازای کاهش درآمد خزانه.',
    goldMultiplier: 0.78,
    happinessImpact: 10,
    stabilityImpact: 4,
  },
  balanced: {
    id: 'balanced',
    labelFa: 'مالیات متعادل',
    shortLabelFa: 'متعادل',
    descriptionFa: 'توازن استاندارد بین درآمد طلا و رفاه شهروندان.',
    goldMultiplier: 1.0,
    happinessImpact: 0,
    stabilityImpact: 0,
  },
  high: {
    id: 'high',
    labelFa: 'مالیات سنگین',
    shortLabelFa: 'سنگین',
    descriptionFa: 'افزایش سریع درآمد طلا اما فشار محسوس بر رضایت و ثبات.',
    goldMultiplier: 1.28,
    happinessImpact: -14,
    stabilityImpact: -8,
  },
};

export const TAX_POLICY_PRESETS: readonly TaxPolicyConfig[] = TAX_POLICIES.map(
  (id) => TAX_POLICY_CONFIGS[id],
);

export const DEFAULT_GOVERNMENT_TYPE: GovernmentType = 'tribal_council';
export const DEFAULT_TAX_POLICY: TaxPolicy = 'balanced';

export const SOCIETY_POLITICS_CONFIG = {
  baseHappiness: 68,
  baseStability: 66,
  neutralCivicIndex: 0.65,
  minProductionMultiplier: 0.6,
  maxProductionMultiplier: 1.25,
  minTaxMultiplier: 0.55,
  maxTaxMultiplier: 1.45,
  minResearchMultiplier: 0.65,
  maxResearchMultiplier: 1.35,
  minMilitaryMultiplier: 0.65,
  maxMilitaryMultiplier: 1.35,
  overcrowdingWarnPercent: 85,
  overcrowdingSeverePercent: 95,
  stabilityStepFactor: 0.35,
} as const;

export interface SocialNeedsInput {
  /** Positive for food/energy surplus, negative for deficit. */
  foodBalance: number;
  /** Explicit famine / sustenance scarcity flag (maps to economyRates.isEnergyScarce). */
  isFamine?: boolean;
  /** Explicit food deficit magnitude (>= 0). */
  foodDeficit?: number;
  /** Housing utilization percentage (0–100+, from populationEngine). */
  housingUtilizationPercent: number;
  /** Active tax policy (defaults to `'balanced'`). */
  taxPolicy?: TaxPolicy;
  /** Active government type (defaults to `'tribal_council'`). */
  government?: GovernmentType;
  /** Optional current planet stability (0–100) to compute smooth yearly convergence. */
  currentStability?: number;
}

export interface SocialNeedsBreakdown {
  foodHappinessDelta: number;
  foodStabilityDelta: number;
  housingHappinessDelta: number;
  housingStabilityDelta: number;
  taxHappinessDelta: number;
  taxStabilityDelta: number;
  governmentHappinessDelta: number;
  governmentStabilityDelta: number;
  moraleStabilityDelta: number;
}

export interface SocialNeedsResult {
  /** Citizen happiness clamped strictly to `[0, 100]`. */
  happiness: number;
  /** Equilibrium political stability clamped strictly to `[0, 100]`. */
  stability: number;
  /** Smoothly converged next-year stability clamped to `[0, 100]` when `currentStability` is given (equals `stability` otherwise). */
  nextStability: number;
  government: GovernmentType;
  taxPolicy: TaxPolicy;
  isFamine: boolean;
  isOvercrowded: boolean;
  housingUtilizationPercent: number;
  breakdown: SocialNeedsBreakdown;
}

export interface PoliticsEconomyModifiers {
  /** General civic output multiplier (applies to energy / core production). */
  productionMultiplier: number;
  /** Energy/primary production multiplier (aligned with civic efficiency). */
  energyMultiplier: number;
  /** Tax & treasury income multiplier (government + tax policy - unrest evasion). */
  taxMultiplier: number;
  /** Research / wisdom multiplier (civic efficiency * government research bonus). */
  researchMultiplier: number;
  /** Military / power multiplier (civic efficiency * government military bonus). */
  militaryMultiplier: number;
  /** Bounded unrest risk strictly in `[0, 1]`. */
  unrestRisk: number;
  government: GovernmentType;
  taxPolicy: TaxPolicy;
}

export const NEUTRAL_POLITICS_ECONOMY_MODIFIERS: PoliticsEconomyModifiers = {
  productionMultiplier: 1,
  energyMultiplier: 1,
  taxMultiplier: 1,
  researchMultiplier: 1,
  militaryMultiplier: 1,
  unrestRisk: 0,
  government: DEFAULT_GOVERNMENT_TYPE,
  taxPolicy: DEFAULT_TAX_POLICY,
};

export type SocietyStatus = 'golden_age' | 'harmonious' | 'tense' | 'unrest';

export interface SocietyStatusContext {
  isFamine?: boolean;
  housingUtilizationPercent?: number;
  taxPolicy?: TaxPolicy;
}

export interface SocietyStatusSummary {
  status: SocietyStatus;
  labelFa: string;
  shortLabelFa: string;
  descriptionFa: string;
  government: GovernmentType;
  governmentLabelFa: string;
  happiness: number;
  stability: number;
  unrestRisk: number;
  unrestRiskPercent: number;
  primaryGrievance: string | null;
}

function toSafeNonNegative(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, value);
}

function toSafeFinite(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function roundToThree(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function isGovernmentType(value: unknown): value is GovernmentType {
  return (
    value === 'tribal_council' ||
    value === 'monarchy' ||
    value === 'republic' ||
    value === 'technocracy' ||
    value === 'theocracy'
  );
}

export function isTaxPolicy(value: unknown): value is TaxPolicy {
  return value === 'low' || value === 'balanced' || value === 'high';
}

export function sanitizeGovernmentType(
  value: unknown,
  fallback: GovernmentType = DEFAULT_GOVERNMENT_TYPE,
): GovernmentType {
  return isGovernmentType(value) ? value : fallback;
}

export function sanitizeTaxPolicy(
  value: unknown,
  fallback: TaxPolicy = DEFAULT_TAX_POLICY,
): TaxPolicy {
  return isTaxPolicy(value) ? value : fallback;
}

/**
 * Deterministically derives a default `GovernmentType` from existing planet state
 * when a `schemaVersion: 2` save does not specify an explicit government choice.
 */
export function deriveDefaultGovernmentType(state?: {
  era?: number;
  knowledgeLevel?: number;
  seedId?: ConcreteSeedId;
  villagePlots?: readonly VillagePlotState[];
  villageSoldiers?: number;
} | null): GovernmentType {
  if (!state) {
    return DEFAULT_GOVERNMENT_TYPE;
  }

  const era = Math.floor(toSafeNonNegative(state.era, 1));
  const knowledgeLevel = Math.floor(toSafeNonNegative(state.knowledgeLevel, 1));
  const soldiers = Math.floor(toSafeNonNegative(state.villageSoldiers, 0));
  const plots = Array.isArray(state.villagePlots) ? state.villagePlots : [];

  let labCount = 0;
  let barracksCount = 0;
  for (const plot of plots) {
    if (plot.kind === 'lab') labCount += 1;
    else if (plot.kind === 'barracks') barracksCount += 1;
  }

  const seed = typeof state.seedId === 'string' ? state.seedId.toLowerCase() : '';

  if (
    labCount >= 2 ||
    knowledgeLevel >= 6 ||
    seed === 'science' ||
    seed === 'cyberpunk' ||
    seed === 'steampunk'
  ) {
    return 'technocracy';
  }

  if (
    seed === 'mystic' ||
    seed === 'celestial' ||
    seed === 'egyptian' ||
    seed === 'norse'
  ) {
    return 'theocracy';
  }

  if (barracksCount >= 2 || soldiers >= 40) {
    return 'monarchy';
  }

  if (era >= 3 || knowledgeLevel >= 4) {
    return 'republic';
  }

  return DEFAULT_GOVERNMENT_TYPE;
}

/**
 * Deterministically derives a default `TaxPolicy` when absent from saved state.
 */
export function deriveDefaultTaxPolicy(): TaxPolicy {
  return DEFAULT_TAX_POLICY;
}

/**
 * Computes deterministic citizen `happiness` (0–100) and political `stability` (0–100)
 * from food security (surplus vs. famine), housing utilization, tax policy, and
 * government structure.
 */
export function calculateSocialNeeds(params: SocialNeedsInput): SocialNeedsResult {
  const government = sanitizeGovernmentType(params?.government);
  const taxPolicy = sanitizeTaxPolicy(params?.taxPolicy);
  const govConfig = GOVERNMENT_CONFIGS[government];
  const taxConfig = TAX_POLICY_CONFIGS[taxPolicy];

  const foodBalance = toSafeFinite(params?.foodBalance, 0);
  const explicitDeficit = toSafeNonNegative(params?.foodDeficit, 0);
  const effectiveDeficit =
    explicitDeficit > 0 ? explicitDeficit : foodBalance < 0 ? -foodBalance : 0;
  const isFamine = Boolean(params?.isFamine) || effectiveDeficit > 0;

  const housingUtilizationPercent = Math.round(
    clamp(toSafeNonNegative(params?.housingUtilizationPercent, 0), 0, 200),
  );
  const isOvercrowded =
    housingUtilizationPercent >= SOCIETY_POLITICS_CONFIG.overcrowdingSeverePercent;

  // 1. Food security impact (surplus vs. famine)
  let foodHappinessDelta = 0;
  let foodStabilityDelta = 0;
  if (isFamine) {
    const deficitMagnitude = Math.max(10, effectiveDeficit);
    const severity = clamp(deficitMagnitude / 45, 0.25, 1);
    foodHappinessDelta = -Math.round(18 + severity * 24);
    foodStabilityDelta = -Math.round(14 + severity * 22);
  } else if (foodBalance > 0) {
    const surplusStrength = clamp(foodBalance / 30, 0, 1);
    foodHappinessDelta = Math.round(4 + surplusStrength * 10);
    foodStabilityDelta = Math.round(3 + surplusStrength * 7);
  }

  // 2. Housing utilization impact
  let housingHappinessDelta = 0;
  let housingStabilityDelta = 0;
  if (housingUtilizationPercent <= 75) {
    housingHappinessDelta = 6;
    housingStabilityDelta = 4;
  } else if (housingUtilizationPercent >= SOCIETY_POLITICS_CONFIG.overcrowdingSeverePercent) {
    const excessRatio = clamp(
      (housingUtilizationPercent - SOCIETY_POLITICS_CONFIG.overcrowdingSeverePercent) / 35,
      0,
      1,
    );
    housingHappinessDelta = -Math.round(14 + excessRatio * 14);
    housingStabilityDelta = -Math.round(10 + excessRatio * 12);
  } else if (housingUtilizationPercent > SOCIETY_POLITICS_CONFIG.overcrowdingWarnPercent) {
    const bandWidth =
      SOCIETY_POLITICS_CONFIG.overcrowdingSeverePercent -
      SOCIETY_POLITICS_CONFIG.overcrowdingWarnPercent;
    const bandRatio = clamp(
      (housingUtilizationPercent - SOCIETY_POLITICS_CONFIG.overcrowdingWarnPercent) /
        Math.max(1, bandWidth),
      0,
      1,
    );
    housingHappinessDelta = -Math.round(4 + bandRatio * 8);
    housingStabilityDelta = -Math.round(2 + bandRatio * 6);
  }

  // 3. Taxation & governance impacts
  const taxHappinessDelta = taxConfig.happinessImpact;
  const taxStabilityDelta = taxConfig.stabilityImpact;
  const governmentHappinessDelta = govConfig.happinessBonus;
  const governmentStabilityDelta = govConfig.stabilityBonus;

  const happiness = Math.round(
    clamp(
      SOCIETY_POLITICS_CONFIG.baseHappiness +
        foodHappinessDelta +
        housingHappinessDelta +
        taxHappinessDelta +
        governmentHappinessDelta,
      0,
      100,
    ),
  );

  // Extreme morale feeds back into political stability cleanly
  let moraleStabilityDelta = 0;
  if (happiness >= 75) {
    moraleStabilityDelta = Math.round(((happiness - 75) / 25) * 6);
  } else if (happiness < 45) {
    moraleStabilityDelta = -Math.round(((45 - happiness) / 45) * 12);
  }

  const stability = Math.round(
    clamp(
      SOCIETY_POLITICS_CONFIG.baseStability +
        foodStabilityDelta +
        housingStabilityDelta +
        taxStabilityDelta +
        governmentStabilityDelta +
        moraleStabilityDelta,
      0,
      100,
    ),
  );

  let nextStability = stability;
  if (typeof params?.currentStability === 'number' && Number.isFinite(params.currentStability)) {
    const current = Math.round(clamp(params.currentStability, 0, 100));
    const diff = stability - current;
    if (diff === 0) {
      nextStability = current;
    } else {
      const stepMagnitude = Math.max(
        1,
        Math.round(Math.abs(diff) * SOCIETY_POLITICS_CONFIG.stabilityStepFactor),
      );
      nextStability = Math.round(
        clamp(current + Math.sign(diff) * Math.min(Math.abs(diff), stepMagnitude), 0, 100),
      );
    }
  }

  return {
    happiness,
    stability,
    nextStability,
    government,
    taxPolicy,
    isFamine,
    isOvercrowded,
    housingUtilizationPercent,
    breakdown: {
      foodHappinessDelta,
      foodStabilityDelta,
      housingHappinessDelta,
      housingStabilityDelta,
      taxHappinessDelta,
      taxStabilityDelta,
      governmentHappinessDelta,
      governmentStabilityDelta,
      moraleStabilityDelta,
    },
  };
}

/**
 * Translates governance structure, tax policy, happiness, and stability into
 * bounded production/tax multipliers and `unrestRisk` (0–1).
 *
 * High stability & happiness reward production smoothly; sustained crisis or
 * punitive taxation increases unrest risk and lowers efficiency cleanly without
 * NaN, Infinity, or negative multipliers.
 */
export function calculatePoliticsEconomyModifiers(
  government: GovernmentType | undefined,
  taxPolicy: TaxPolicy | undefined,
  happiness: number,
  stability: number,
): PoliticsEconomyModifiers {
  const safeGov = sanitizeGovernmentType(government);
  const safeTax = sanitizeTaxPolicy(taxPolicy);
  const govConfig = GOVERNMENT_CONFIGS[safeGov];
  const taxConfig = TAX_POLICY_CONFIGS[safeTax];

  const safeHappiness = clamp(toSafeFinite(happiness, 65), 0, 100);
  const safeStability = clamp(toSafeFinite(stability, 65), 0, 100);

  // Unrest risk rises smoothly when happiness or stability drop below 55
  const happinessPressure = safeHappiness < 55 ? (55 - safeHappiness) / 55 : 0;
  const stabilityPressure = safeStability < 55 ? (55 - safeStability) / 55 : 0;
  const overTaxPressure =
    safeTax === 'high' && (safeHappiness < 60 || safeStability < 60) ? 0.12 : 0;
  const unrestRisk = roundToThree(
    clamp(happinessPressure * 0.5 + stabilityPressure * 0.5 + overTaxPressure, 0, 1),
  );

  // Civic productivity index centered at 0.65 -> 1.0x
  const civicIndex = (safeHappiness * 0.55 + safeStability * 0.45) / 100;
  const neutral = SOCIETY_POLITICS_CONFIG.neutralCivicIndex;
  let rawProduction = 1;
  if (civicIndex >= neutral) {
    const surplusRatio = (civicIndex - neutral) / (1 - neutral);
    rawProduction = 1 + surplusRatio * 0.15;
  } else {
    const deficitRatio = (neutral - civicIndex) / neutral;
    rawProduction = 1 - deficitRatio * 0.32 - unrestRisk * 0.1;
  }

  const productionMultiplier = roundToThree(
    clamp(
      rawProduction,
      SOCIETY_POLITICS_CONFIG.minProductionMultiplier,
      SOCIETY_POLITICS_CONFIG.maxProductionMultiplier,
    ),
  );

  const researchMultiplier = roundToThree(
    clamp(
      productionMultiplier * govConfig.researchBonus,
      SOCIETY_POLITICS_CONFIG.minResearchMultiplier,
      SOCIETY_POLITICS_CONFIG.maxResearchMultiplier,
    ),
  );

  const militaryMultiplier = roundToThree(
    clamp(
      productionMultiplier * govConfig.militaryBonus,
      SOCIETY_POLITICS_CONFIG.minMilitaryMultiplier,
      SOCIETY_POLITICS_CONFIG.maxMilitaryMultiplier,
    ),
  );

  const prosperityTaxBonus = safeHappiness >= 80 && safeStability >= 80 ? 1.05 : 1;
  const unrestTaxPenalty = 1 - unrestRisk * 0.35;
  const taxMultiplier = roundToThree(
    clamp(
      govConfig.taxEfficiency *
        taxConfig.goldMultiplier *
        prosperityTaxBonus *
        unrestTaxPenalty,
      SOCIETY_POLITICS_CONFIG.minTaxMultiplier,
      SOCIETY_POLITICS_CONFIG.maxTaxMultiplier,
    ),
  );

  return {
    productionMultiplier,
    energyMultiplier: productionMultiplier,
    taxMultiplier,
    researchMultiplier,
    militaryMultiplier,
    unrestRisk,
    government: safeGov,
    taxPolicy: safeTax,
  };
}

function resolvePrimaryGrievanceFa(
  happiness: number,
  stability: number,
  context?: SocietyStatusContext,
): string {
  if (context?.isFamine) {
    return 'قحطی و کمبود انرژی حیاتی';
  }
  if (
    typeof context?.housingUtilizationPercent === 'number' &&
    Number.isFinite(context.housingUtilizationPercent) &&
    context.housingUtilizationPercent >= SOCIETY_POLITICS_CONFIG.overcrowdingSeverePercent
  ) {
    return 'ازدحام شدید و کمبود مسکن';
  }
  if (context?.taxPolicy === 'high') {
    return 'فشار مالیات سنگین بر شهروندان';
  }
  if (stability <= happiness) {
    return 'بی‌ثباتی ساختار سیاسی و حاکمیت';
  }
  return 'افت رضایت عمومی و رفاه شهروندان';
}

/**
 * Produces a compact UI-ready society status summary across all 4 states:
 * `'golden_age' | 'harmonious' | 'tense' | 'unrest'`, with natural Persian labels
 * and the primary civic grievance when under stress.
 */
export function getSocietyStatusSummary(
  happiness: number,
  stability: number,
  unrestRisk: number,
  government: GovernmentType | undefined,
  context?: SocietyStatusContext,
): SocietyStatusSummary {
  const safeGov = sanitizeGovernmentType(government);
  const govConfig = GOVERNMENT_CONFIGS[safeGov];
  const safeHappiness = Math.round(clamp(toSafeFinite(happiness, 65), 0, 100));
  const safeStability = Math.round(clamp(toSafeFinite(stability, 65), 0, 100));
  const safeUnrestRisk = roundToThree(clamp(toSafeFinite(unrestRisk, 0), 0, 1));
  const unrestRiskPercent = Math.round(safeUnrestRisk * 100);

  if (safeUnrestRisk >= 0.45 || safeHappiness < 35 || safeStability < 35) {
    const grievance = resolvePrimaryGrievanceFa(safeHappiness, safeStability, context);
    return {
      status: 'unrest',
      labelFa: 'ناآرامی و شورش',
      shortLabelFa: 'ناآرام',
      descriptionFa: `جامعه در آستانه بحران اجتماعی است؛ ${grievance} بهره‌وری سیاره را کاهش داده است.`,
      government: safeGov,
      governmentLabelFa: govConfig.labelFa,
      happiness: safeHappiness,
      stability: safeStability,
      unrestRisk: safeUnrestRisk,
      unrestRiskPercent,
      primaryGrievance: grievance,
    };
  }

  if (safeUnrestRisk >= 0.15 || safeHappiness < 58 || safeStability < 58) {
    const grievance = resolvePrimaryGrievanceFa(safeHappiness, safeStability, context);
    return {
      status: 'tense',
      labelFa: 'جامعه پرتنش',
      shortLabelFa: 'پرتنش',
      descriptionFa: `نارضایتی در حال افزایش است؛ ${grievance} نیازمند اصلاح سیاست‌هاست.`,
      government: safeGov,
      governmentLabelFa: govConfig.labelFa,
      happiness: safeHappiness,
      stability: safeStability,
      unrestRisk: safeUnrestRisk,
      unrestRiskPercent,
      primaryGrievance: grievance,
    };
  }

  if (safeUnrestRisk <= 0.05 && safeHappiness >= 80 && safeStability >= 80) {
    return {
      status: 'golden_age',
      labelFa: 'عصر طلایی',
      shortLabelFa: 'عصر طلایی',
      descriptionFa: 'رفاه گسترده و ثبات کامل، شکوفایی و بهره‌وری تمام بخش‌های تمدن را تقویت کرده است.',
      government: safeGov,
      governmentLabelFa: govConfig.labelFa,
      happiness: safeHappiness,
      stability: safeStability,
      unrestRisk: safeUnrestRisk,
      unrestRiskPercent,
      primaryGrievance: null,
    };
  }

  return {
    status: 'harmonious',
    labelFa: 'جامعه همبسته',
    shortLabelFa: 'همبسته',
    descriptionFa: 'تعادل مطلوب میان رضایت شهروندان، ثبات حکومت و مالیات برقرار است.',
    government: safeGov,
    governmentLabelFa: govConfig.labelFa,
    happiness: safeHappiness,
    stability: safeStability,
    unrestRisk: safeUnrestRisk,
    unrestRiskPercent,
    primaryGrievance: null,
  };
}
