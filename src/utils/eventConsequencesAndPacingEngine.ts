/**
 * Event Consequences, Blind-Tap Penalty & Balanced Progression Pacing Engine.
 *
 * Pure, deterministic, SSR/test-safe module with strict `Number.isFinite` guards
 * and zero side effects on import. Preserves full anti-Soft-Lock recovery floors
 * so wrong choices inflict tangible strategic damage without ever deadlocking saves.
 */

import type { EventChoice, PlanetResources, ResourceKey } from '../types/game';

export type ConsequenceTier = 'optimal' | 'tradeoff' | 'reckless' | 'blunder';

export interface EventConsequenceConfig {
  readonly fastDecisionThresholdMs: number;
  readonly hasteStreakThreshold: number;
  readonly maxHasteStreak: number;
  readonly minStabilityFloor: number;
  readonly minMoraleFloor: number;
  readonly minEnergyFloor: number;
  readonly minPopulationFloor: number;
  readonly minPowerFloor: number;
  readonly minWisdomFloor: number;
  readonly baseActionsPerEra: number;
  readonly eraActionGrowth: number;
  readonly progressionPacingMultiplier: number;
}

export const EVENT_CONSEQUENCE_CONFIG: Readonly<EventConsequenceConfig> = Object.freeze({
  fastDecisionThresholdMs: 1100,
  hasteStreakThreshold: 2,
  maxHasteStreak: 8,
  minStabilityFloor: 15,
  minMoraleFloor: 18,
  minEnergyFloor: 10,
  minPopulationFloor: 8,
  minPowerFloor: 0,
  minWisdomFloor: 0,
  baseActionsPerEra: 14,
  eraActionGrowth: 6,
  progressionPacingMultiplier: 0.78,
});

export interface EvaluateEventConsequenceParams {
  readonly choice: EventChoice;
  readonly currentResources: PlanetResources;
  readonly resourceCaps: PlanetResources;
  readonly currentStability: number;
  readonly currentMorale?: number;
  readonly era: number;
  readonly decisionElapsedMs?: number;
  readonly hasteStreak?: number;
  readonly riskyStreak?: number;
  readonly raceBonusTarget?: ResourceKey;
  readonly raceBonusMultiplier?: number;
}

export interface EvaluateEventConsequenceResult {
  readonly nextResources: PlanetResources;
  readonly appliedDeltas: Partial<PlanetResources>;
  readonly nextStability: number;
  readonly stabilityDelta: number;
  readonly nextMorale: number;
  readonly moraleDelta: number;
  readonly nextHasteStreak: number;
  readonly hastePenaltyApplied: boolean;
  readonly nextRiskyStreak: number;
  readonly unrestEscalationPct: number;
  readonly defenseDragPct: number;
  readonly raidAttractionTriggered: boolean;
  readonly consequenceTier: ConsequenceTier;
  readonly antiSoftLockClamped: boolean;
  readonly feedbackTitleFa: string;
  readonly feedbackDetailFa: string;
}

export interface EvaluateEraProgressionParams {
  readonly currentEra: number;
  readonly totalActions: number;
  readonly eraActionsProgress?: number;
  readonly resources: PlanetResources;
  readonly stability: number;
}

export interface EvaluateEraProgressionResult {
  readonly nextEra: number;
  readonly advanced: boolean;
  readonly requiredActionsForNextEra: number;
  readonly requiredWisdom: number;
  readonly requiredPopulation: number;
  readonly requiredStability: number;
  readonly readinessPercent: number;
  readonly blockerFa: string | null;
}

const RESOURCE_KEYS: readonly ResourceKey[] = ['energy', 'population', 'power', 'wisdom'];

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function getAntiSoftLockFloor(key: ResourceKey): number {
  switch (key) {
    case 'energy':
      return EVENT_CONSEQUENCE_CONFIG.minEnergyFloor;
    case 'population':
      return EVENT_CONSEQUENCE_CONFIG.minPopulationFloor;
    case 'power':
      return EVENT_CONSEQUENCE_CONFIG.minPowerFloor;
    case 'wisdom':
      return EVENT_CONSEQUENCE_CONFIG.minWisdomFloor;
  }
}

/**
 * Evaluates the full strategic consequence of choosing an event card option:
 * - Applies real negative resource deltas, stability loss, and morale loss for risky/wrong choices.
 * - Detects rapid blind tapping (`decisionElapsedMs < fastDecisionThresholdMs`) and escalates
 *   an anti-spam haste penalty without ever soft-locking the player.
 * - Strictly guards against NaN/Infinity and clamps outputs to safe recovery floors.
 */
export function evaluateEventConsequence(
  params: EvaluateEventConsequenceParams,
): EvaluateEventConsequenceResult {
  const cfg = EVENT_CONSEQUENCE_CONFIG;
  const safeEra = Math.max(1, Math.round(finiteOr(params.era, 1)));
  const eraScale = 1 + Math.min(1.4, (safeEra - 1) * 0.1);

  const rawStability = finiteOr(params.currentStability, 75);
  const safeStability = clamp(rawStability, cfg.minStabilityFloor, 100);
  const rawMorale = finiteOr(params.currentMorale, safeStability);
  const safeMorale = clamp(rawMorale, cfg.minMoraleFloor, 100);

  const prevHaste = Math.max(0, Math.min(cfg.maxHasteStreak, Math.floor(finiteOr(params.hasteStreak, 0))));
  const hasElapsedSample =
    typeof params.decisionElapsedMs === 'number' && Number.isFinite(params.decisionElapsedMs);
  const elapsedMs = hasElapsedSample ? Math.max(0, params.decisionElapsedMs as number) : Number.POSITIVE_INFINITY;
  const isFastTap = hasElapsedSample && elapsedMs < cfg.fastDecisionThresholdMs;

  const nextHasteStreak = isFastTap
    ? Math.min(cfg.maxHasteStreak, prevHaste + 1)
    : Math.max(0, prevHaste - 1);
  const hastePenaltyApplied = isFastTap && nextHasteStreak >= cfg.hasteStreakThreshold;

  const isRiskyChoice =
    params.choice?.riskLevel === 'blunder' ||
    params.choice?.riskLevel === 'reckless' ||
    params.choice?.isReckless === true;
  const prevRiskyStreak = Math.max(0, Math.min(6, Math.floor(finiteOr(params.riskyStreak, 0))));
  const nextRiskyStreak = isRiskyChoice
    ? Math.min(6, prevRiskyStreak + 1)
    : Math.max(0, prevRiskyStreak - 1);
  const riskyEscalationSteps = isRiskyChoice && nextRiskyStreak >= 2 ? nextRiskyStreak - 1 : 0;

  const nextResources: PlanetResources = {
    energy: Math.max(0, finiteOr(params.currentResources.energy, 0)),
    population: Math.max(0, finiteOr(params.currentResources.population, 0)),
    power: Math.max(0, finiteOr(params.currentResources.power, 0)),
    wisdom: Math.max(0, finiteOr(params.currentResources.wisdom, 0)),
  };
  const baseResourcesSnapshot: PlanetResources = { ...nextResources };
  const appliedDeltas: Partial<PlanetResources> = {};

  let antiSoftLockClamped = false;
  let totalPositive = 0;
  let totalNegative = 0;

  const effects = params.choice?.effects ?? {};
  const bonusTarget = params.raceBonusTarget;
  const rawBonusMult = finiteOr(params.raceBonusMultiplier, 1);
  const bonusMult = clamp(rawBonusMult, 1, 2.2);

  for (const key of RESOURCE_KEYS) {
    const rawCap = Math.max(1, finiteOr(params.resourceCaps[key], 1000));
    const rawDelta = finiteOr(effects[key], 0);
    let adjustedDelta = rawDelta;

    if (adjustedDelta > 0) {
      // Slightly temper explosive positive gains so progression has genuine weight
      adjustedDelta = Math.round(adjustedDelta * cfg.progressionPacingMultiplier);
      if (bonusTarget === key) {
        adjustedDelta = Math.max(adjustedDelta + 1, Math.round(adjustedDelta * bonusMult));
      }
      // Hurried blind clicking cuts strategic gains
      if (hastePenaltyApplied) {
        adjustedDelta = Math.max(0, Math.round(adjustedDelta * 0.55));
      }
      totalPositive += adjustedDelta;
    } else if (adjustedDelta < 0) {
      // Wrong choices hurt tangibly; hurried tapping amplifies losses
      const hasteAmp = hastePenaltyApplied ? 1 + Math.min(0.45, (nextHasteStreak - 1) * 0.12) : 1;
      adjustedDelta = -Math.round(Math.abs(adjustedDelta) * hasteAmp);
      totalNegative += Math.abs(adjustedDelta);
    }

    const candidate = nextResources[key] + adjustedDelta;
    const floor = getAntiSoftLockFloor(key);

    if (candidate < floor && adjustedDelta < 0) {
      // Preserve anti-Soft-Lock floor only when starting above floor or already at floor
      const clampedValue = Math.min(rawCap, Math.max(Math.min(floor, baseResourcesSnapshot[key]), candidate));
      if (candidate < Math.min(floor, baseResourcesSnapshot[key])) {
        antiSoftLockClamped = true;
      }
      nextResources[key] = clampedValue;
    } else {
      nextResources[key] = clamp(candidate, 0, rawCap);
    }

    const actualDelta = Math.round(nextResources[key] - baseResourcesSnapshot[key]);
    if (actualDelta !== 0) {
      appliedDeltas[key] = actualDelta;
    }
  }

  // Extra haste resource penalty on energy/wisdom when spamming blindly
  if (hastePenaltyApplied) {
    const hasteEnergyLoss = Math.round(clamp(4 + (nextHasteStreak - 1) * 2.5, 4, 16) * Math.min(1.35, eraScale));
    const energyFloor = Math.min(cfg.minEnergyFloor, nextResources.energy);
    const afterEnergy = Math.max(energyFloor, nextResources.energy - hasteEnergyLoss);
    if (afterEnergy < nextResources.energy) {
      nextResources.energy = afterEnergy;
      appliedDeltas.energy = Math.round(nextResources.energy - baseResourcesSnapshot.energy);
      totalNegative += hasteEnergyLoss;
    } else if (hasteEnergyLoss > 0) {
      antiSoftLockClamped = true;
    }
  }

  // Compute stability & morale impact from explicit choice metadata + outcome balance
  let rawStabilityDelta = finiteOr(params.choice?.stabilityDelta, 0);
  let rawMoraleDelta = finiteOr(params.choice?.moraleDelta, 0);

  if (params.choice?.riskLevel === 'blunder') {
    rawStabilityDelta = rawStabilityDelta === 0 ? -12 : rawStabilityDelta;
    rawMoraleDelta = rawMoraleDelta === 0 ? -10 : rawMoraleDelta;
  } else if (params.choice?.riskLevel === 'reckless' || params.choice?.isReckless) {
    rawStabilityDelta = rawStabilityDelta === 0 ? -7 : rawStabilityDelta;
    rawMoraleDelta = rawMoraleDelta === 0 ? -6 : rawMoraleDelta;
  } else if (rawStabilityDelta === 0 && totalNegative > totalPositive * 1.15) {
    rawStabilityDelta = -Math.max(4, Math.min(12, Math.round((totalNegative - totalPositive) * 0.2)));
  }

  if (hastePenaltyApplied) {
    rawStabilityDelta -= Math.min(10, 3 + nextHasteStreak);
    rawMoraleDelta -= Math.min(9, 2 + nextHasteStreak);
  }

  // Consecutive risky choices genuinely erode city security, morale, and reserves
  if (riskyEscalationSteps > 0) {
    rawStabilityDelta -= Math.min(12, riskyEscalationSteps * 3);
    rawMoraleDelta -= Math.min(10, riskyEscalationSteps * 2 + 1);
    const powerFloor = getAntiSoftLockFloor('power');
    const powerDrag = Math.min(20, riskyEscalationSteps * 4);
    const nextPower = Math.max(
      Math.min(powerFloor, baseResourcesSnapshot.power),
      nextResources.power - powerDrag,
    );
    if (nextPower < nextResources.power) {
      nextResources.power = nextPower;
      appliedDeltas.power = Math.round(nextResources.power - baseResourcesSnapshot.power);
      totalNegative += powerDrag;
    }
  }

  const boundedStabilityDelta = clamp(Math.round(rawStabilityDelta), -30, 10);
  const boundedMoraleDelta = clamp(Math.round(rawMoraleDelta), -26, 10);

  const rawNextStability = safeStability + boundedStabilityDelta;
  const rawNextMorale = safeMorale + boundedMoraleDelta;
  if (rawNextStability < cfg.minStabilityFloor || rawNextMorale < cfg.minMoraleFloor) {
    antiSoftLockClamped = true;
  }

  const nextStability = clamp(rawNextStability, cfg.minStabilityFloor, 100);
  const nextMorale = clamp(rawNextMorale, cfg.minMoraleFloor, 100);
  const stabilityDelta = Math.round(nextStability - safeStability);
  const moraleDelta = Math.round(nextMorale - safeMorale);

  const unrestEscalationPct = Math.round(
    clamp(
      (nextRiskyStreak >= 2 ? (nextRiskyStreak - 1) * 14 : 0) +
        (nextStability < 45 ? (45 - nextStability) * 0.9 : 0),
      0,
      75,
    ),
  );
  const defenseDragPct = Math.round(clamp(riskyEscalationSteps * 6, 0, 28));
  const raidAttractionTriggered = isRiskyChoice && nextRiskyStreak >= 3;

  let consequenceTier: ConsequenceTier = 'tradeoff';
  if (
    params.choice?.riskLevel === 'blunder' ||
    (hastePenaltyApplied && nextHasteStreak >= 4) ||
    stabilityDelta <= -10
  ) {
    consequenceTier = 'blunder';
  } else if (
    params.choice?.riskLevel === 'reckless' ||
    params.choice?.isReckless ||
    hastePenaltyApplied ||
    stabilityDelta <= -5 ||
    totalNegative > totalPositive
  ) {
    consequenceTier = 'reckless';
  } else if (stabilityDelta >= 0 && totalPositive > totalNegative) {
    consequenceTier = 'optimal';
  }

  let feedbackTitleFa = 'تصمیم ثبت شد';
  let feedbackDetailFa = params.choice?.consequenceNoteFa ?? 'پیامد انتخاب شما در وضعیت سیاره اعمال شد.';

  if (hastePenaltyApplied) {
    feedbackTitleFa = 'خطای تصمیم عجولانه!';
    feedbackDetailFa = `انتخاب سریع و بدون بررسی به ثبات (${stabilityDelta.toLocaleString('fa-IR')}٪) و منابع آسیب زد. برای تصمیم بهتر لحظه‌ای مکث کنید.`;
  } else if (consequenceTier === 'blunder') {
    feedbackTitleFa = 'پیامد سنگین تصمیم نادرست';
    feedbackDetailFa =
      params.choice?.consequenceNoteFa ??
      `این فرمان نادرست ثبات حکومت را ${Math.abs(stabilityDelta).toLocaleString('fa-IR')}٪ کاهش داد.`;
  } else if (consequenceTier === 'reckless') {
    feedbackTitleFa = 'هزینه سنگین راهکار پرریسک';
    feedbackDetailFa =
      params.choice?.consequenceNoteFa ??
      'انتخاب پرمخاطره باعث افت روحیه یا منابع تمدن شد.';
  } else if (consequenceTier === 'optimal') {
    feedbackTitleFa = 'تدبیر راهبردی موفق';
    feedbackDetailFa = params.choice?.consequenceNoteFa ?? 'تصمیم سنجیده شما تعادل تمدن را تقویت کرد.';
  }

  if (antiSoftLockClamped && consequenceTier !== 'optimal') {
    feedbackDetailFa = `${feedbackDetailFa} (حداقل منابع بقا برای جلوگیری از بن‌بست حفظ شد.)`;
  }

  if (raidAttractionTriggered) {
    feedbackDetailFa = `${feedbackDetailFa} (خطر شورش ${unrestEscalationPct.toLocaleString('fa-IR')}٪ و احتمال جذب یورش هیولاها افزایش یافت!)`;
  }

  return {
    nextResources,
    appliedDeltas,
    nextStability,
    stabilityDelta,
    nextMorale,
    moraleDelta,
    nextHasteStreak,
    hastePenaltyApplied,
    nextRiskyStreak,
    unrestEscalationPct,
    defenseDragPct,
    raidAttractionTriggered,
    consequenceTier,
    antiSoftLockClamped,
    feedbackTitleFa,
    feedbackDetailFa,
  };
}

/**
 * Computes the cumulative total actions required to reach the next era.
 * Much slower and more strategic than the old flat `totalActions % 8 === 0` rule.
 */
export function getRequiredTotalActionsForNextEra(currentEra: number): number {
  const safeEra = Math.max(1, Math.floor(finiteOr(currentEra, 1)));
  let total = 0;
  for (let era = 1; era <= safeEra; era += 1) {
    total +=
      EVENT_CONSEQUENCE_CONFIG.baseActionsPerEra +
      (era - 1) * EVENT_CONSEQUENCE_CONFIG.eraActionGrowth;
  }
  return total;
}

/**
 * Evaluates whether the civilization has earned advancement to the next era.
 * Requires BOTH accumulated strategic actions AND minimum wisdom, population, and stability.
 */
export function evaluateEraProgressionPacing(
  params: EvaluateEraProgressionParams,
): EvaluateEraProgressionResult {
  const currentEra = Math.max(1, Math.floor(finiteOr(params.currentEra, 1)));
  const totalActions = Math.max(0, Math.floor(finiteOr(params.totalActions, 0)));
  const stability = clamp(finiteOr(params.stability, 75), 0, 100);
  const population = Math.max(0, finiteOr(params.resources?.population, 0));
  const wisdom = Math.max(0, finiteOr(params.resources?.wisdom, 0));

  const requiredActionsForNextEra = getRequiredTotalActionsForNextEra(currentEra);
  const requiredWisdom = Math.round(28 + (currentEra - 1) * 34);
  const requiredPopulation = Math.round(45 + (currentEra - 1) * 55);
  const requiredStability = Math.min(62, 38 + (currentEra - 1) * 4);

  const actionRatio = clamp(totalActions / Math.max(1, requiredActionsForNextEra), 0, 1);
  const wisdomRatio = clamp(wisdom / Math.max(1, requiredWisdom), 0, 1);
  const popRatio = clamp(population / Math.max(1, requiredPopulation), 0, 1);
  const stabRatio = clamp(stability / Math.max(1, requiredStability), 0, 1);

  const readinessPercent = Math.round(
    (actionRatio * 0.45 + wisdomRatio * 0.2 + popRatio * 0.2 + stabRatio * 0.15) * 100,
  );

  let blockerFa: string | null = null;
  if (totalActions < requiredActionsForNextEra) {
    blockerFa = `نیاز به ${(requiredActionsForNextEra - totalActions).toLocaleString('fa-IR')} تصمیم راهبردی دیگر`;
  } else if (stability < requiredStability) {
    blockerFa = `ثبات فرمانروایی باید حداقل ${requiredStability.toLocaleString('fa-IR')}٪ باشد`;
  } else if (wisdom < requiredWisdom) {
    blockerFa = `دانش باید حداقل به ${requiredWisdom.toLocaleString('fa-IR')} برسد`;
  } else if (population < requiredPopulation) {
    blockerFa = `جمعیت باید حداقل به ${requiredPopulation.toLocaleString('fa-IR')} برسد`;
  }

  const advanced = blockerFa === null;
  return {
    nextEra: advanced ? currentEra + 1 : currentEra,
    advanced,
    requiredActionsForNextEra,
    requiredWisdom,
    requiredPopulation,
    requiredStability,
    readinessPercent,
    blockerFa,
  };
}
