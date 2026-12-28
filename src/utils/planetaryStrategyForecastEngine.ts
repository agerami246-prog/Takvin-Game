/**
 * Pure, Deterministic, 100% Offline Planetary Strategy & Cosmic Crisis Forecast Engine
 * for «تکوین: معمار سیارات».
 *
 * Engineering Guarantees:
 * - Zero external API calls; zero `window` / `document` / `WebGL` dependencies.
 * - Zero allocations inside `computePlanetaryStrategyForecastInto(input, out)` via
 *   pre-allocated output & scratch buffers (`createPlanetaryStrategyForecastBuffer`).
 * - Every numeric input guarded by `clampFinite` (immune to `NaN`, `Infinity`, negatives).
 * - Early-Game Calm Rule: at `mainHouseLevel <= 2`, suppresses frightening cosmic/Nesyan
 *   alerts and focuses calmly on basic water, food, and energy guidance.
 * - 100% natural Persian (`fa-IR`) player-facing strings with zero raw keys or English tokens.
 */

import type { OracleActionTarget } from './aiOracleGuideEngine';
import type { CivilizationCyclesSnapshot } from './civilizationCyclesEngine';
import { toPersianDigits } from './mainHouseProgressionEngine';
import { getClimateProfile, isAridClimate, sanitizeClimateId } from './takvinAi/koppenClimateEngine';
import { clampFinite } from './takvinAi/prngAndSecurity';
import {
  resolveSpatialDefenseInsightFa,
  type TacticalSectorSummaryOut,
} from './takvinAi/spatialInfluenceMapEngine';
import {
  resolveStorytellerInsightFa,
  type StorytellerPulseSummaryOut,
} from './takvinAi/emergentStorytellerEngine';
import type { KoppenClimateId } from './takvinAi/types';

export type PlanetaryStrategyAxisId =
  | 'economy_treasury'
  | 'vital_resources'
  | 'climate_balance'
  | 'defense_readiness'
  | 'civilization_progress';

export type PlanetaryStrategyAxisStatus = 'healthy' | 'warning' | 'critical';

export interface PlanetaryStrategyAxisScore {
  id: PlanetaryStrategyAxisId;
  labelFa: string;
  score: number;
  status: PlanetaryStrategyAxisStatus;
  noteFa: string;
}

export type DominantPlayerPatternId =
  | 'vital_deficit'
  | 'economic_surge'
  | 'military_focus'
  | 'climate_transition'
  | 'scientific_renaissance'
  | 'balanced_architect';

export type PredictedCrisisId =
  | 'famine_vital_drop'
  | 'drought_climate_instability'
  | 'nesyan_rift_surge'
  | 'treasury_inflation_strain'
  | 'high_tier_defense_gap';

export type PredictedCrisisRiskLevel = 'low' | 'medium' | 'high';

export type PredictedCrisisHorizonFa = 'فوری' | 'در چند چرخه آینده' | 'میان‌مدت';

export interface PredictedCosmicCrisis {
  id: PredictedCrisisId;
  titleFa: string;
  probabilityPct: number;
  riskLevel: PredictedCrisisRiskLevel;
  horizonLabelFa: PredictedCrisisHorizonFa;
  causeFa: string;
  preventiveActionTarget: OracleActionTarget;
  preventiveActionLabelFa: string;
}

export interface PlanetaryStrategyInput {
  readonly mainHouseLevel?: number | null;
  readonly gold?: number | null;
  readonly goldRate?: number | null;
  readonly energy?: number | null;
  readonly energyCap?: number | null;
  readonly energyRate?: number | null;
  readonly waterCoveragePercent?: number | null;
  readonly waterRate?: number | null;
  readonly foodBalance?: number | null;
  readonly foodRate?: number | null;
  readonly wisdom?: number | null;
  readonly wisdomRate?: number | null;
  readonly manaStones?: number | null;
  readonly manaStoneRate?: number | null;
  readonly power?: number | null;
  readonly powerRate?: number | null;
  readonly population?: number | null;
  readonly populationCap?: number | null;
  readonly cyclesSnapshot?: CivilizationCyclesSnapshot | null;
  readonly hasActiveCrisis?: boolean | null;
  readonly activeCrisisPhase?: 'forewarning' | 'active' | 'resolved' | null;
  readonly activeCrisisMitigationProgress?: number | null;
  readonly crisisPressurePct?: number | null;
  readonly dominantClimateId?: KoppenClimateId | null;
  readonly tensionLevel?: number | null;
  readonly nesyanPresence?: number | null;
  readonly biomeShiftRatio?: number | null;
  readonly planetNameFa?: string | null;
  readonly isIranShahrActive?: boolean | null;
  readonly farmCount?: number | null;
  readonly bakeryCount?: number | null;
  readonly waterMillCount?: number | null;
  readonly barracksCount?: number | null;
  readonly spatialInfluenceSummary?: TacticalSectorSummaryOut | null;
  readonly storytellerPulse?: StorytellerPulseSummaryOut | null;
}

export interface PlanetaryStrategyForecastResult {
  mainHouseLevel: number;
  resilienceScore: number;
  resilienceStatusFa: string;
  axes: PlanetaryStrategyAxisScore[];
  dominantPatternId: DominantPlayerPatternId;
  dominantPatternLabelFa: string;
  macroStrategyFa: string;
  predictedCrises: PredictedCosmicCrisis[];
  calmEarlyGameActive: boolean;
  spatialDefenseInsightFa: string | null;
  storytellerInsightFa: string | null;
}

export const MAX_PREDICTED_COSMIC_CRISES = 3 as const;

export const STRATEGY_AXIS_LABELS_FA: Readonly<Record<PlanetaryStrategyAxisId, string>> =
  Object.freeze({
    economy_treasury: 'اقتصاد و خزانه',
    vital_resources: 'پایداری منابع حیاتی',
    climate_balance: 'توازن اقلیم',
    defense_readiness: 'آمادگی دفاعی',
    civilization_progress: 'پیشرفت تمدنی',
  });

export const DOMINANT_PATTERN_LABELS_FA: Readonly<Record<DominantPlayerPatternId, string>> =
  Object.freeze({
    vital_deficit: 'کمبود زیرساخت آب و خوراک',
    economic_surge: 'رشد سریع اقتصادی و خزانه',
    military_focus: 'تمرکز دفاعی و آماده‌باش مرزها',
    climate_transition: 'گذار و دگرگونی اقلیمی',
    scientific_renaissance: 'شکوفایی دانش و پژوهش',
    balanced_architect: 'معماری متوازن تمدن',
  });

interface ForecastScratch {
  readonly candidatePool: [
    PredictedCosmicCrisis,
    PredictedCosmicCrisis,
    PredictedCosmicCrisis,
    PredictedCosmicCrisis,
    PredictedCosmicCrisis,
  ];
  readonly topPool: [PredictedCosmicCrisis, PredictedCosmicCrisis, PredictedCosmicCrisis];
  readonly activeIndices: Uint8Array;
  readonly candidateProbs: Float64Array;
}

const FORECAST_SCRATCH_MAP = new WeakMap<PlanetaryStrategyForecastResult, ForecastScratch>();

function createEmptyPredictedCrisis(id: PredictedCrisisId): PredictedCosmicCrisis {
  return {
    id,
    titleFa: '',
    probabilityPct: 0,
    riskLevel: 'low',
    horizonLabelFa: 'میان‌مدت',
    causeFa: '',
    preventiveActionTarget: 'open_town_hall',
    preventiveActionLabelFa: 'بررسی شهر',
  };
}

function createScratchForResult(): ForecastScratch {
  return {
    candidatePool: [
      createEmptyPredictedCrisis('famine_vital_drop'),
      createEmptyPredictedCrisis('drought_climate_instability'),
      createEmptyPredictedCrisis('nesyan_rift_surge'),
      createEmptyPredictedCrisis('treasury_inflation_strain'),
      createEmptyPredictedCrisis('high_tier_defense_gap'),
    ],
    topPool: [
      createEmptyPredictedCrisis('famine_vital_drop'),
      createEmptyPredictedCrisis('drought_climate_instability'),
      createEmptyPredictedCrisis('treasury_inflation_strain'),
    ],
    activeIndices: new Uint8Array(5),
    candidateProbs: new Float64Array(5),
  };
}

function getOrCreateScratch(out: PlanetaryStrategyForecastResult): ForecastScratch {
  let scratch = FORECAST_SCRATCH_MAP.get(out);
  if (!scratch) {
    scratch = createScratchForResult();
    FORECAST_SCRATCH_MAP.set(out, scratch);
  }
  return scratch;
}

function createEmptyAxis(id: PlanetaryStrategyAxisId): PlanetaryStrategyAxisScore {
  return {
    id,
    labelFa: STRATEGY_AXIS_LABELS_FA[id],
    score: 50,
    status: 'warning',
    noteFa: '',
  };
}

/**
 * Allocates a reusable forecast buffer once outside hot paths / timers.
 * Passing this buffer to `computePlanetaryStrategyForecastInto` performs zero heap allocations
 * on the result structure and predicted-crisis slots.
 */
export function createPlanetaryStrategyForecastBuffer(): PlanetaryStrategyForecastResult {
  const result: PlanetaryStrategyForecastResult = {
    mainHouseLevel: 1,
    resilienceScore: 60,
    resilienceStatusFa: 'پایدار',
    axes: [
      createEmptyAxis('economy_treasury'),
      createEmptyAxis('vital_resources'),
      createEmptyAxis('climate_balance'),
      createEmptyAxis('defense_readiness'),
      createEmptyAxis('civilization_progress'),
    ],
    dominantPatternId: 'balanced_architect',
    dominantPatternLabelFa: DOMINANT_PATTERN_LABELS_FA.balanced_architect,
    macroStrategyFa: '',
    predictedCrises: [],
    calmEarlyGameActive: true,
    spatialDefenseInsightFa: null,
    storytellerInsightFa: null,
  };
  FORECAST_SCRATCH_MAP.set(result, createScratchForResult());
  return result;
}

function scoreToAxisStatus(score: number): PlanetaryStrategyAxisStatus {
  if (score >= 68) return 'healthy';
  if (score >= 42) return 'warning';
  return 'critical';
}

function probabilityToRiskLevel(prob: number): PredictedCrisisRiskLevel {
  if (prob >= 65) return 'high';
  if (prob >= 38) return 'medium';
  return 'low';
}

function probabilityToHorizonFa(prob: number): PredictedCrisisHorizonFa {
  if (prob >= 68) return 'فوری';
  if (prob >= 42) return 'در چند چرخه آینده';
  return 'میان‌مدت';
}

function sanitizePlanetTitleFa(raw: string | null | undefined, isIranShahr: boolean): string {
  if (isIranShahr) return 'ایران‌شهر';
  if (typeof raw !== 'string') return 'این سیاره';
  const trimmed = raw.trim();
  if (trimmed.length === 0) return 'این سیاره';
  // Guard against accidental ASCII-only placeholder planet IDs in player-facing prose
  if (/^[a-zA-Z0-9_-]+$/.test(trimmed)) return 'این سیاره';
  return trimmed.slice(0, 36);
}

function setAxis(
  axis: PlanetaryStrategyAxisScore,
  score: number,
  noteFa: string,
): void {
  const clamped = Math.round(clampFinite(score, 0, 100, 50));
  axis.score = clamped;
  axis.status = scoreToAxisStatus(clamped);
  axis.noteFa = noteFa;
}

function copyCrisisSlot(dst: PredictedCosmicCrisis, src: PredictedCosmicCrisis): void {
  dst.id = src.id;
  dst.titleFa = src.titleFa;
  dst.probabilityPct = src.probabilityPct;
  dst.riskLevel = src.riskLevel;
  dst.horizonLabelFa = src.horizonLabelFa;
  dst.causeFa = src.causeFa;
  dst.preventiveActionTarget = src.preventiveActionTarget;
  dst.preventiveActionLabelFa = src.preventiveActionLabelFa;
}

function buildMacroStrategyFa(
  patternId: DominantPlayerPatternId,
  level: number,
  planetTitleFa: string,
  isIranShahr: boolean,
  isHarshClimate: boolean,
  resilienceScore: number,
): string {
  const lvlFa = toPersianDigits(level);
  const planetPrefix = isIranShahr ? 'در ایران‌شهر' : `در ${planetTitleFa}`;

  switch (patternId) {
    case 'vital_deficit':
      return level <= 2
        ? `${planetPrefix} (سطح ${lvlFa}) نخست آب، مزرعه و ذخیره خوراک را پایدار کنید تا رشد شهر بدون وقفه ادامه یابد.`
        : `${planetPrefix} (سطح ${lvlFa}) شکاف آب و خوراک تاب‌آوری را پایین آورده است؛ فوری چرخه غذا و آبیاری را تقویت کنید.`;
    case 'climate_transition':
      return isHarshClimate
        ? `${planetPrefix} اقلیم سخت و دگرگونی بوم فشار می‌آورد؛ با آفرینش اقلیم و آسیاب آب رطوبت و تعادل را برگردانید.`
        : `${planetPrefix} تغییرات اقلیمی شتاب گرفته است؛ با چشمه و درخت‌کاری در آفرینش اقلیم پایداری بوم را تثبیت کنید.`;
    case 'military_focus':
      return `${planetPrefix} (سطح ${lvlFa}) توان دفاعی جلوتر از زیرساخت است؛ در کنار آماده نگه داشتن مرزها، خوراک و خزانه را هم‌تراز کنید.`;
    case 'economic_surge':
      return level < 5
        ? `${planetPrefix} (سطح ${lvlFa}) خزانه پرشتاب است؛ این مازاد را برای ارتقای خانه اصلی و تکمیل زنجیره‌های دانش و دفاع به کار بگیرید.`
        : `${planetPrefix} خزانه و تولید در اوج است؛ با حفظ ذخایر حیاتی و پژوهش، شکوفایی تمدن را پایدار نگه دارید.`;
    case 'scientific_renaissance':
      return `${planetPrefix} (سطح ${lvlFa}) شتاب علمی عالی است؛ هم‌زمان با پژوهش، از تعادل غذا، آیین و دفاع غافل نشوید.`;
    case 'balanced_architect':
      return resilienceScore >= 75
        ? `${planetPrefix} (سطح ${lvlFa}) چرخه‌های شهر در تعادل مطلوبی هستند؛ با آرامش به گام بعدی پیشرفت و گسترش بپردازید.`
        : `${planetPrefix} (سطح ${lvlFa}) روند شهر متعادل است؛ با تقویت ملایم ضعیف‌ترین محور، تاب‌آوری را به بالای ۷۵ برسانید.`;
  }
}

/**
 * Zero-allocation evaluator that writes the complete planetary strategy analysis
 * and up to 3 prioritized cosmic crisis predictions into `out` in place.
 */
export function computePlanetaryStrategyForecastInto(
  input: PlanetaryStrategyInput | null | undefined,
  out: PlanetaryStrategyForecastResult,
): PlanetaryStrategyForecastResult {
  const scratch = getOrCreateScratch(out);

  const level = Math.floor(clampFinite(input?.mainHouseLevel, 1, 5, 1));
  const calmEarlyGameActive = level <= 2;

  const gold = clampFinite(input?.gold, 0, 1_000_000_000, 120);
  const goldRate = clampFinite(input?.goldRate, -100_000, 100_000, 2);
  const energyCap = clampFinite(input?.energyCap, 10, 1_000_000_000, 200);
  const energy = clampFinite(input?.energy, 0, 1_000_000_000, 120);
  const energyRate = clampFinite(input?.energyRate, -100_000, 100_000, 3);
  const waterPct = clampFinite(input?.waterCoveragePercent, 0, 100, 42);
  const waterRate = clampFinite(input?.waterRate, -100, 100, 0.5);
  const foodBalance = clampFinite(input?.foodBalance, -100_000, 100_000, 8);
  const foodRate = clampFinite(input?.foodRate, -100_000, 100_000, 2);
  const wisdom = clampFinite(input?.wisdom, 0, 1_000_000_000, 40);
  const wisdomRate = clampFinite(input?.wisdomRate, -100_000, 100_000, 1);
  const manaStones = clampFinite(input?.manaStones, 0, 1_000_000, level >= 3 ? 1 : 0);
  const manaStoneRate = clampFinite(input?.manaStoneRate, -10_000, 10_000, 0);
  const power = clampFinite(input?.power, 0, 1_000_000_000, 50);
  const powerRate = clampFinite(input?.powerRate, -100_000, 100_000, 1);
  const populationCap = clampFinite(input?.populationCap, 10, 1_000_000_000, 100);
  const population = clampFinite(input?.population, 0, 1_000_000_000, 40);

  const hasActiveCrisis = Boolean(input?.hasActiveCrisis);
  const activeCrisisPhase = input?.activeCrisisPhase ?? null;
  const activeCrisisMitigation = clampFinite(input?.activeCrisisMitigationProgress, 0, 100, 0);
  const cycles = input?.cyclesSnapshot?.cycles;
  const crisisPressurePct = clampFinite(
    input?.crisisPressurePct ?? input?.cyclesSnapshot?.crisisPressurePct,
    0,
    100,
    0,
  );

  const climateId = sanitizeClimateId(input?.dominantClimateId, 7);
  const climateProfile = getClimateProfile(climateId);
  const isArid = isAridClimate(climateId);
  const isHarshClimate =
    climateProfile.habitabilityMultiplier < 0.6 || climateId === 30 || climateId === 31;
  const tensionLevel = clampFinite(input?.tensionLevel, 0, 1, 0.15);
  const nesyanPresence = clampFinite(input?.nesyanPresence, 0, 1, 0.1);
  const biomeShiftRatio = clampFinite(input?.biomeShiftRatio, 0, 1, 0.08);

  const isIranShahr = Boolean(input?.isIranShahrActive);
  const planetTitleFa = sanitizePlanetTitleFa(input?.planetNameFa, isIranShahr);
  const farmCount = Math.floor(clampFinite(input?.farmCount, 0, 1000, 1));
  const waterMillCount = Math.floor(clampFinite(input?.waterMillCount, 0, 1000, 0));

  const energyRatio01 = clampFinite(energy / energyCap, 0, 1, 0.6);
  const popUtilization01 = clampFinite(population / populationCap, 0, 2, 0.4);

  const foodCycle = cycles && cycles[0] && cycles[0].unlocked ? cycles[0] : null;
  const econCycle = cycles && cycles[1] && cycles[1].unlocked ? cycles[1] : null;
  const weaponsCycle = cycles && cycles[2] && cycles[2].unlocked ? cycles[2] : null;
  const knowledgeCycle = cycles && cycles[3] && cycles[3].unlocked ? cycles[3] : null;
  const faithCycle = cycles && cycles[4] && cycles[4].unlocked ? cycles[4] : null;

  // -------------------------------------------------------------------------
  // 1. Compute 5 Strategic Axes (0..100)
  // -------------------------------------------------------------------------

  // Axis 0: Economy & Treasury
  const goldTarget = Math.max(80, level * 140);
  const goldStockScore = clampFinite((gold / goldTarget) * 55, 0, 55, 35);
  const goldFlowScore =
    goldRate >= 0
      ? clampFinite(22 + goldRate * 2.5, 22, 45, 28)
      : clampFinite(22 + goldRate * 4, 0, 22, 10);
  const energyBufferScore = clampFinite(
    energyRatio01 * 70 + (energyRate >= 0 ? 30 : Math.max(0, 30 + energyRate * 4)),
    0,
    100,
    65,
  );
  const econCycleScore = econCycle ? econCycle.scorePct : goldStockScore + goldFlowScore;
  const economyAxisScore = clampFinite(
    (goldStockScore + goldFlowScore) * 0.4 + energyBufferScore * 0.3 + econCycleScore * 0.3,
    0,
    100,
    60,
  );
  setAxis(
    out.axes[0],
    economyAxisScore,
    goldRate < 0 || energyRate < 0
      ? 'جریان درآمد یا انرژی نیازمند تقویت است'
      : economyAxisScore >= 70
        ? 'خزانه و گردش طلا پرقدرت است'
        : 'جریان اقتصادی شهر در مسیر متعادل قرار دارد',
  );

  // Axis 1: Vital Resources (water, food, energy, housing capacity)
  const waterScore = clampFinite(
    waterPct * 1.45 + (waterRate >= 0 ? 12 : waterRate * 6),
    0,
    100,
    65,
  );
  const foodScore = clampFinite(
    (foodBalance >= 0
      ? 55 + Math.min(35, foodBalance * 2.5)
      : Math.max(0, 45 + foodBalance * 4)) +
      (foodRate >= 0 ? 10 : foodRate * 4),
    0,
    100,
    65,
  );
  const housingPenalty =
    popUtilization01 > 0.92 ? clampFinite((popUtilization01 - 0.92) * 35, 0, 20, 0) : 0;
  const foodCycleScore = foodCycle ? foodCycle.scorePct : foodScore;
  const vitalAxisScore = clampFinite(
    waterScore * 0.32 +
      foodScore * 0.3 +
      energyRatio01 * 100 * 0.2 +
      foodCycleScore * 0.18 -
      housingPenalty,
    0,
    100,
    65,
  );
  setAxis(
    out.axes[1],
    vitalAxisScore,
    vitalAxisScore < 45
      ? 'ذخایر آب، خوراک یا انرژی نیاز به تقویت فوری دارد'
      : vitalAxisScore >= 72
        ? 'ذخایر حیاتی آب و خوراک شهر مطمئن است'
        : 'توازن ذخایر حیاتی قابل بهبود است',
  );

  // Axis 2: Climate Balance
  const climateHabitScore = clampFinite(
    (climateProfile.habitabilityMultiplier / 1.16) * 84,
    14,
    88,
    72,
  );
  const waterClimateBonus = clampFinite(waterPct >= 25 ? 20 : (waterPct / 25) * 20, 0, 20, 14);
  const biomeShiftPenalty = clampFinite(biomeShiftRatio * 52, 0, 42, 0);
  const tensionClimatePenalty = clampFinite(tensionLevel * 16, 0, 16, 0);
  const climateAxisScore = clampFinite(
    climateHabitScore + waterClimateBonus - biomeShiftPenalty - tensionClimatePenalty,
    0,
    100,
    70,
  );
  setAxis(
    out.axes[2],
    climateAxisScore,
    biomeShiftRatio > 0.45
      ? 'دگرگونی اقلیمی بالا نیازمند تثبیت زیست‌بوم است'
      : isHarshClimate
        ? 'اقلیم سخت سیاره به آبیاری و زیست‌پذیری نیاز دارد'
        : 'اقلیم و بوم سیاره در توازن است',
  );

  // Axis 3: Defense Readiness
  let defenseAxisScore: number;
  if (level === 1) {
    defenseAxisScore = clampFinite(80 - tensionLevel * 16, 55, 95, 78);
  } else {
    const weaponsScore = weaponsCycle
      ? weaponsCycle.scorePct
      : clampFinite(52 + Math.min(38, power / Math.max(10, level * 22)), 25, 90, 60);
    const powerFlowScore = clampFinite(
      55 + (powerRate >= 0 ? Math.min(30, powerRate * 5) : Math.max(-35, powerRate * 6)),
      10,
      95,
      60,
    );
    const threatDrag = clampFinite(
      tensionLevel * 28 + (level >= 3 ? nesyanPresence * 24 : 0),
      0,
      44,
      0,
    );
    defenseAxisScore = clampFinite(
      weaponsScore * 0.55 + powerFlowScore * 0.45 - threatDrag * 0.42,
      0,
      100,
      60,
    );
  }
  const spatialDefenseInsightFa = resolveSpatialDefenseInsightFa(
    input?.spatialInfluenceSummary,
    level,
  );
  out.spatialDefenseInsightFa = spatialDefenseInsightFa;
  out.storytellerInsightFa = resolveStorytellerInsightFa(input?.storytellerPulse, level);
  setAxis(
    out.axes[3],
    defenseAxisScore,
    level === 1
      ? 'مرزهای دهکده در آرامش آغازین است'
      : spatialDefenseInsightFa
        ? spatialDefenseInsightFa
        : defenseAxisScore < 48
          ? 'آمادگی دفاعی برای سطوح بالاتر کافی نیست'
          : 'نیروها و توان دفاعی شهر آماده است',
  );

  // Axis 4: Civilization Progress
  const levelProgressBase = clampFinite((level / 5) * 44, 12, 44, 16);
  const wisdomTarget = Math.max(30, level * 60);
  const wisdomScore = clampFinite(
    (wisdom / wisdomTarget) * 24 + (wisdomRate >= 0 ? Math.min(14, wisdomRate * 2.4) : 0),
    0,
    38,
    20,
  );
  let cycleAdvanceBonus = 14;
  if (knowledgeCycle && faithCycle) {
    cycleAdvanceBonus = (knowledgeCycle.scorePct + faithCycle.scorePct) * 0.1;
  } else if (knowledgeCycle) {
    cycleAdvanceBonus = knowledgeCycle.scorePct * 0.2;
  } else if (level <= 2) {
    cycleAdvanceBonus = 16 + (farmCount > 0 ? 4 : 0);
  }
  const manaBonus = manaStones > 0 || manaStoneRate > 0 ? 6 : 0;
  const civAxisScore = clampFinite(
    levelProgressBase + wisdomScore + cycleAdvanceBonus + manaBonus,
    0,
    100,
    55,
  );
  setAxis(
    out.axes[4],
    civAxisScore,
    civAxisScore >= 70
      ? 'مسیر پیشرفت علمی و تمدنی پرشتاب است'
      : 'تکمیل پژوهش و کارگاه‌های سطح جدید رشد را تسریع می‌کند',
  );

  // -------------------------------------------------------------------------
  // 2. Overall Resilience Score (0..100)
  // -------------------------------------------------------------------------
  const weightedAxes =
    out.axes[0].score * 0.22 +
    out.axes[1].score * 0.28 +
    out.axes[2].score * 0.18 +
    out.axes[3].score * 0.16 +
    out.axes[4].score * 0.16;

  const activeCrisisPenalty =
    hasActiveCrisis && activeCrisisPhase === 'active'
      ? clampFinite((100 - activeCrisisMitigation) * 0.14, 0, 14, 8)
      : hasActiveCrisis
        ? 4
        : 0;
  const pressurePenalty = level >= 3 ? clampFinite(crisisPressurePct * 0.12, 0, 12, 0) : 0;
  const resilienceScore = Math.round(
    clampFinite(weightedAxes - activeCrisisPenalty - pressurePenalty, 0, 100, 60),
  );

  out.mainHouseLevel = level;
  out.resilienceScore = resilienceScore;
  out.resilienceStatusFa =
    resilienceScore >= 72
      ? 'پایدار و استوار'
      : resilienceScore >= 45
        ? 'نیازمند مراقبت'
        : 'آسیب‌پذیر';

  // -------------------------------------------------------------------------
  // 3. Dominant Player Pattern & 1-2 line Persian Macro Strategy
  // -------------------------------------------------------------------------
  let patternId: DominantPlayerPatternId = 'balanced_architect';
  if (out.axes[1].score < 48 || foodBalance < 0 || waterPct < 18 || energyRatio01 < 0.2) {
    patternId = 'vital_deficit';
  } else if (biomeShiftRatio > 0.42 || (isHarshClimate && out.axes[2].score < 58)) {
    patternId = 'climate_transition';
  } else if (
    level >= 2 &&
    out.axes[3].score >= 72 &&
    out.axes[3].score >= out.axes[0].score + 10
  ) {
    patternId = 'military_focus';
  } else if (level >= 3 && wisdomRate >= 4 && out.axes[4].score >= 68) {
    patternId = 'scientific_renaissance';
  } else if (out.axes[0].score >= 74 && goldRate > 0) {
    patternId = 'economic_surge';
  }

  out.dominantPatternId = patternId;
  out.dominantPatternLabelFa = DOMINANT_PATTERN_LABELS_FA[patternId];
  out.macroStrategyFa = buildMacroStrategyFa(
    patternId,
    level,
    planetTitleFa,
    isIranShahr,
    isHarshClimate,
    resilienceScore,
  );
  out.calmEarlyGameActive = calmEarlyGameActive;

  // -------------------------------------------------------------------------
  // 4. Cosmic Crisis Prediction Engine (Max 3, Early-Game Calm Enforced)
  // -------------------------------------------------------------------------
  const cPool = scratch.candidatePool;
  const probs = scratch.candidateProbs;
  const active = scratch.activeIndices;
  for (let i = 0; i < 5; i += 1) {
    probs[i] = 0;
    active[i] = 0;
  }

  // Candidate 0: Famine / Vital Resource Drop (Calm educational variant in Lv.1-2)
  {
    let rawProb = 0;
    if (foodBalance < 0) rawProb += clampFinite(28 + Math.abs(foodBalance) * 1.8, 0, 52, 28);
    if (foodRate < 0) rawProb += clampFinite(Math.abs(foodRate) * 4.5, 0, 26, 0);
    if (energyRate < 0) rawProb += clampFinite(Math.abs(energyRate) * 4.0, 0, 24, 0);
    if (energyRatio01 < 0.35) rawProb += clampFinite((0.35 - energyRatio01) * 115, 0, 38, 0);
    if (popUtilization01 > 0.9) rawProb += clampFinite((popUtilization01 - 0.9) * 80, 0, 18, 0);
    if (foodCycle && foodCycle.scorePct < 55) {
      rawProb += clampFinite((55 - foodCycle.scorePct) * 0.65, 0, 28, 0);
    }

    const prob = Math.round(clampFinite(rawProb, 0, calmEarlyGameActive ? 78 : 96, 0));
    const threshold = calmEarlyGameActive ? 22 : 25;
    if (prob >= threshold) {
      probs[0] = prob;
      active[0] = 1;
      const slot = cPool[0];
      slot.id = 'famine_vital_drop';
      slot.probabilityPct = prob;
      slot.riskLevel = probabilityToRiskLevel(prob);
      slot.horizonLabelFa = probabilityToHorizonFa(prob);

      const energyPctFa = toPersianDigits(Math.round(energyRatio01 * 100));
      if (calmEarlyGameActive) {
        slot.titleFa = 'کمبود تدریجی خوراک و انرژی';
        slot.causeFa =
          energyRatio01 < 0.35
            ? `ذخیره انرژی اکنون ${energyPctFa}٪ است؛ افزودن مزرعه و نانوایی رشد آرام شهر را تضمین می‌کند.`
            : 'تولید خوراک از رشد جمعیت عقب مانده است؛ تکمیل مزرعه و نانوایی بسیار کمک می‌کند.';
        slot.preventiveActionTarget = farmCount < 1 ? 'open_build_plots' : 'open_build_workplaces';
        slot.preventiveActionLabelFa =
          farmCount < 1 ? 'ساخت مزرعه پایه' : 'ساخت یا تقویت نانوایی';
      } else {
        slot.titleFa = 'قحطی و افت ذخایر حیاتی';
        slot.causeFa = `با ذخیره انرژی ${energyPctFa}٪ و تراز منفی خوراک، شهر در آستانه افت جمعیت قرار دارد.`;
        slot.preventiveActionTarget = 'open_build_workplaces';
        slot.preventiveActionLabelFa = 'تقویت مزرعه و نانوایی';
      }
    }
  }

  // Candidate 1: Drought & Climate Instability (Calm water guidance in Lv.1-2)
  {
    let rawProb = 0;
    if (waterPct < 30) rawProb += clampFinite((30 - waterPct) * 2.35, 0, 60, 0);
    if (waterRate < 0) rawProb += clampFinite(Math.abs(waterRate) * 7, 0, 28, 0);
    if (isArid && waterPct < 36) rawProb += 16;
    if (!calmEarlyGameActive) {
      if (biomeShiftRatio > 0.35) rawProb += clampFinite((biomeShiftRatio - 0.35) * 65, 0, 34, 0);
      if (isHarshClimate) rawProb += 14;
    }

    const prob = Math.round(clampFinite(rawProb, 0, calmEarlyGameActive ? 76 : 95, 0));
    const threshold = calmEarlyGameActive ? 22 : 25;
    if (prob >= threshold) {
      probs[1] = prob;
      active[1] = 1;
      const slot = cPool[1];
      slot.id = 'drought_climate_instability';
      slot.probabilityPct = prob;
      slot.riskLevel = probabilityToRiskLevel(prob);
      slot.horizonLabelFa = probabilityToHorizonFa(prob);

      const waterPctFa = toPersianDigits(Math.round(waterPct));
      if (calmEarlyGameActive) {
        slot.titleFa = 'نیاز به آبیاری و پوشش آب';
        slot.causeFa = `پوشش آب سطح سیاره ${waterPctFa}٪ است؛ با ساخت آسیاب آب یا حفر چشمه زمین سرسبز می‌ماند.`;
        slot.preventiveActionTarget =
          waterMillCount < 1 ? 'open_build_plots' : 'open_terraforming';
        slot.preventiveActionLabelFa =
          waterMillCount < 1 ? 'ساخت آسیاب آب' : 'آبیاری در آفرینش اقلیم';
      } else {
        slot.titleFa = 'بحران خشکسالی و ناپایداری اقلیمی';
        slot.causeFa = `پوشش آب ${waterPctFa}٪ و فشار دگرگونی بوم (${toPersianDigits(Math.round(biomeShiftRatio * 100))}٪) تعادل اقلیم را تهدید می‌کند.`;
        slot.preventiveActionTarget = 'open_terraforming';
        slot.preventiveActionLabelFa = 'آبیاری و آفرینش اقلیم';
      }
    }
  }

  // Candidates 2, 3, 4 ONLY unlocked at Lv.3+ (Strict Early-Game Calm Rule for Lv.1 & Lv.2)
  if (!calmEarlyGameActive) {
    // Candidate 2: Nesyan Rift Surge
    {
      let rawProb = 0;
      if (nesyanPresence > 0.3) rawProb += clampFinite((nesyanPresence - 0.3) * 85, 0, 55, 0);
      if (tensionLevel > 0.4) rawProb += clampFinite((tensionLevel - 0.4) * 55, 0, 30, 0);
      if (faithCycle && faithCycle.scorePct < 50) {
        rawProb += clampFinite((50 - faithCycle.scorePct) * 0.65, 0, 25, 0);
      }
      if (crisisPressurePct > 45) {
        rawProb += clampFinite((crisisPressurePct - 45) * 0.4, 0, 18, 0);
      }

      const prob = Math.round(clampFinite(rawProb, 0, 96, 0));
      if (prob >= 25) {
        probs[2] = prob;
        active[2] = 1;
        const slot = cPool[2];
        slot.id = 'nesyan_rift_surge';
        slot.probabilityPct = prob;
        slot.riskLevel = probabilityToRiskLevel(prob);
        slot.horizonLabelFa = probabilityToHorizonFa(prob);
        slot.titleFa = 'طغیان و شکاف نسیان';
        slot.causeFa = `حضور نسیان (${toPersianDigits(Math.round(nesyanPresence * 100))}٪) همراه با تنش کیهانی (${toPersianDigits(Math.round(tensionLevel * 100))}٪) رو به افزایش است.`;
        slot.preventiveActionTarget = level >= 4 ? 'open_cemetery' : 'open_crisis';
        slot.preventiveActionLabelFa =
          level >= 4 ? 'آیین آرامستان و معبد' : 'آمادگی مهار بحران';
      }
    }

    // Candidate 3: Treasury & Inflation Strain
    {
      let rawProb = 0;
      if (goldRate < 0) rawProb += clampFinite(26 + Math.abs(goldRate) * 3.5, 0, 50, 26);
      if (gold < Math.max(50, level * 45)) {
        rawProb += clampFinite((1 - gold / Math.max(50, level * 45)) * 34, 0, 34, 0);
      }
      if (econCycle && econCycle.scorePct < 52) {
        rawProb += clampFinite((52 - econCycle.scorePct) * 0.65, 0, 26, 0);
      }
      if (energyRate < -2) rawProb += 12;

      const prob = Math.round(clampFinite(rawProb, 0, 94, 0));
      if (prob >= 25) {
        probs[3] = prob;
        active[3] = 1;
        const slot = cPool[3];
        slot.id = 'treasury_inflation_strain';
        slot.probabilityPct = prob;
        slot.riskLevel = probabilityToRiskLevel(prob);
        slot.horizonLabelFa = probabilityToHorizonFa(prob);
        slot.titleFa = 'فشار تورم و تنش خزانه';
        slot.causeFa = `موجودی طلا (${toPersianDigits(Math.round(gold))}) یا نرخ خالص خزانه برای هزینه‌های سطح ${toPersianDigits(level)} شکننده شده است.`;
        slot.preventiveActionTarget = 'open_build_workplaces';
        slot.preventiveActionLabelFa = 'رونق بازارچه و کارگاه';
      }
    }

    // Candidate 4: High-Tier Defense Gap
    {
      let rawProb = 0;
      if (weaponsCycle && weaponsCycle.scorePct < 55) {
        rawProb += clampFinite((55 - weaponsCycle.scorePct) * 0.95, 0, 46, 0);
      } else if (out.axes[3].score < 52) {
        rawProb += clampFinite((52 - out.axes[3].score) * 0.85, 0, 40, 0);
      }
      if (tensionLevel > 0.35 && out.axes[3].score < 62) {
        rawProb += clampFinite((tensionLevel - 0.35) * 48, 0, 30, 0);
      }
      if (powerRate < 0) rawProb += 14;

      const prob = Math.round(clampFinite(rawProb, 0, 92, 0));
      if (prob >= 25) {
        probs[4] = prob;
        active[4] = 1;
        const slot = cPool[4];
        slot.id = 'high_tier_defense_gap';
        slot.probabilityPct = prob;
        slot.riskLevel = probabilityToRiskLevel(prob);
        slot.horizonLabelFa = probabilityToHorizonFa(prob);
        slot.titleFa = 'ناهماهنگی دفاعی در سطوح بالا';
        slot.causeFa = `آمادگی دفاعی (${toPersianDigits(out.axes[3].score)}٪) با تنش مرزها در سطح ${toPersianDigits(level)} هم‌تراز نیست.`;
        slot.preventiveActionTarget = 'open_build_workplaces';
        slot.preventiveActionLabelFa = 'تقویت آهنگری و پادگان';
      }
    }
  }

  // Pick top up to 3 active candidates by descending probabilityPct (zero allocation selection)
  let selectedCount = 0;
  let usedMask = 0;
  for (let slotIdx = 0; slotIdx < MAX_PREDICTED_COSMIC_CRISES; slotIdx += 1) {
    let bestIdx = -1;
    let bestProb = -1;
    for (let c = 0; c < 5; c += 1) {
      if (active[c] === 0 || (usedMask & (1 << c)) !== 0) continue;
      if (probs[c] > bestProb) {
        bestProb = probs[c];
        bestIdx = c;
      }
    }
    if (bestIdx < 0) break;
    usedMask |= 1 << bestIdx;
    copyCrisisSlot(scratch.topPool[slotIdx], cPool[bestIdx]);
    selectedCount += 1;
  }

  out.predictedCrises.length = selectedCount;
  for (let i = 0; i < selectedCount; i += 1) {
    out.predictedCrises[i] = scratch.topPool[i];
  }

  return out;
}

/**
 * Convenience wrapper for React UI / non-hot-path callers.
 */
export function computePlanetaryStrategyForecast(
  input: PlanetaryStrategyInput | null | undefined,
): PlanetaryStrategyForecastResult {
  const out = createPlanetaryStrategyForecastBuffer();
  return computePlanetaryStrategyForecastInto(input, out);
}
