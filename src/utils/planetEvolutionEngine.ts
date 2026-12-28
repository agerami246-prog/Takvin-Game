/**
 * Deterministic Planet Evolution Stages, Origin Energy Cap & Visual Scaling Engine
 * (Phase 5 · Module 5.1 · TK-17).
 *
 * Pure, side-effect-free progression table and helpers covering all 6 Planet
 * Evolution Stages (Stage 1: هسته اولیه / Primordial Core through Stage 6:
 * جهان متعالی / Ascended World), physical planet diameter growth, hard Origin
 * Energy & civilization ceilings, immutable evolution history tracking, and
 * bounded lightweight visual profiles for Planet3D.
 *
 * Fully backward-compatible with `schemaVersion: 2` saves: when optional stage,
 * Origin Energy, or history fields are absent, deterministic defaults
 * (`stage = 1`, `originEnergy = 0`, `evolutionHistory = []`) are derived without
 * mutating input objects or requiring save schema migrations.
 */

import type { PlanetResources, PlanetStage } from '../types/game';
import type { GraphicsQuality } from './graphicsProfile';

export type PlanetEvolutionStageNumber = 1 | 2 | 3 | 4 | 5 | 6;

export const MIN_PLANET_STAGE: PlanetEvolutionStageNumber = 1;
export const MAX_PLANET_STAGE: PlanetEvolutionStageNumber = 6;

export interface PlanetEvolutionStageSpec {
  stage: PlanetEvolutionStageNumber;
  /** Canonical PlanetState.stage slug aligned with schemaVersion: 2 saves. */
  stageSlug: PlanetStage;
  nameFa: string;
  nameEn: string;
  descriptionFa: string;
  minOriginEnergy: number;
  minPopulation: number;
  /** Satisfied when either planet era >= minEraOrBuildings OR buildingsCount >= minEraOrBuildings. */
  minEraOrBuildings: number;
  /** Physical planet diameter in kilometers. */
  diameterKm: number;
  /** Hard Origin Energy ceiling unlocked at this stage. */
  originEnergyCap: number;
  /** Multiplier applied to civilization population ceiling / housing capacity. */
  populationCeilingMultiplier: number;
  /** Hard civilization military/power ceiling for this planetary scale. */
  powerCeiling: number;
  /** Probability [0..1] for wildlife awakening / mutation events (TK-30 hook). */
  wildlifeAwakeningChance: number;
  /** Newly unlocked capabilities shown in the Planet Overview panel. */
  unlockedFeaturesFa: readonly string[];
}

export const PLANET_EVOLUTION_STAGES: readonly PlanetEvolutionStageSpec[] = [
  {
    stage: 1,
    stageSlug: 'nebula',
    nameFa: 'هسته اولیه',
    nameEn: 'Primordial Core',
    descriptionFa: 'هسته جوان سیاره با جوّ نازک و نخستین سکونتگاه‌های بومی شکل گرفته است.',
    minOriginEnergy: 0,
    minPopulation: 0,
    minEraOrBuildings: 0,
    diameterKm: 1200,
    originEnergyCap: 500,
    populationCeilingMultiplier: 1.0,
    powerCeiling: 2500,
    wildlifeAwakeningChance: 0.05,
    unlockedFeaturesFa: [
      'بنیان‌گذاری دهکده نخستین و جمع‌آوری انرژی منشأ پایه',
      'سقف اولیه انرژی منشأ ۵۰۰ واحد',
      'زیست‌بوم آغازین با حیات وحش خام',
    ],
  },
  {
    stage: 2,
    stageSlug: 'molten',
    nameFa: 'پوسته تکتونیکی',
    nameEn: 'Tectonic Crust',
    descriptionFa: 'صفحات قاره‌ای تثبیت شده و رگه‌های غنی انرژی منشأ در پوسته پدیدار گشته‌اند.',
    minOriginEnergy: 180,
    minPopulation: 80,
    minEraOrBuildings: 2,
    diameterKm: 3200,
    originEnergyCap: 1500,
    populationCeilingMultiplier: 1.5,
    powerCeiling: 6000,
    wildlifeAwakeningChance: 0.15,
    unlockedFeaturesFa: [
      'توسعه فیزیکی سیاره تا قطر ۳٬۲۰۰ کیلومتر',
      'افزایش سقف انرژی منشأ به ۱٬۵۰۰ واحد',
      'ضریب ظرفیت جمعیت ۱٫۵× و تقویت شبکه سکونتگاه‌ها',
    ],
  },
  {
    stage: 3,
    stageSlug: 'primordial',
    nameFa: 'زیست‌سپهر بیدار',
    nameEn: 'Awakened Biosphere',
    descriptionFa: 'جوّ زنده و پرانرژی سراسر سیاره را فرا گرفته و زیست‌بوم‌ها وارد عصر شکوفایی شده‌اند.',
    minOriginEnergy: 650,
    minPopulation: 250,
    minEraOrBuildings: 4,
    diameterKm: 6400,
    originEnergyCap: 4000,
    populationCeilingMultiplier: 2.2,
    powerCeiling: 15000,
    wildlifeAwakeningChance: 0.3,
    unlockedFeaturesFa: [
      'گسترش سیاره تا قطر ۶٬۴۰۰ کیلومتر با هاله جوّی پرنور',
      'افزایش سقف انرژی منشأ به ۴٬۰۰۰ واحد',
      'ضریب ظرفیت جمعیت ۲٫۲× و بیداری حیات وحش (۳۰٪)',
    ],
  },
  {
    stage: 4,
    stageSlug: 'living',
    nameFa: 'تمدن قاره‌ای',
    nameEn: 'Continental Civilization',
    descriptionFa: 'شهرهای قاره‌ای با شبکه نورانی شبانه و نخستین حلقه‌های انرژی مداری به هم پیوسته‌اند.',
    minOriginEnergy: 1800,
    minPopulation: 750,
    minEraOrBuildings: 6,
    diameterKm: 12800,
    originEnergyCap: 10000,
    populationCeilingMultiplier: 3.2,
    powerCeiling: 35000,
    wildlifeAwakeningChance: 0.5,
    unlockedFeaturesFa: [
      'مقیاس زمین‌مانند با قطر ۱۲٬۸۰۰ کیلومتر و روشنایی شهرها',
      'افزایش سقف انرژی منشأ به ۱۰٬۰۰۰ واحد',
      'ضریب ظرفیت جمعیت ۳٫۲× و شکل‌گیری حلقه مداری اولیه',
    ],
  },
  {
    stage: 5,
    stageSlug: 'civilized',
    nameFa: 'امپراتوری سیاره‌ای',
    nameEn: 'Planetary Dominion',
    descriptionFa: 'تمدن بر تمام قاره‌ها و مدار سیاره مسلط شده و میدان انرژی منشأ در مقیاس ابرسیاره‌ای می‌تپد.',
    minOriginEnergy: 4800,
    minPopulation: 2000,
    minEraOrBuildings: 9,
    diameterKm: 24000,
    originEnergyCap: 25000,
    populationCeilingMultiplier: 4.5,
    powerCeiling: 80000,
    wildlifeAwakeningChance: 0.72,
    unlockedFeaturesFa: [
      'ابر‌سیاره با قطر ۲۴٬۰۰۰ کیلومتر و حلقه مداری دوگانه',
      'افزایش سقف انرژی منشأ به ۲۵٬۰۰۰ واحد',
      'ضریب ظرفیت جمعیت ۴٫۵× و بیداری گسترده جانوران (۷۲٪)',
    ],
  },
  {
    stage: 6,
    stageSlug: 'ascended',
    nameFa: 'جهان متعالی',
    nameEn: 'Ascended World',
    descriptionFa: 'سیاره به اوج تکامل کیهانی رسیده؛ هاله اتمسفری و حلقه مداری آن در سراسر منظومه می‌درخشد.',
    minOriginEnergy: 12000,
    minPopulation: 5000,
    minEraOrBuildings: 12,
    diameterKm: 48000,
    originEnergyCap: 60000,
    populationCeilingMultiplier: 6.5,
    powerCeiling: 200000,
    wildlifeAwakeningChance: 0.95,
    unlockedFeaturesFa: [
      'اوج رشد فیزیکی تا قطر ۴۸٬۰۰۰ کیلومتر با شکوه کیهانی',
      'سقف نهایی انرژی منشأ ۶۰٬۰۰۰ واحد و قدرت تمدنی ۲۰۰٬۰۰۰',
      'ضریب ظرفیت جمعیت ۶٫۵× و آستانه بیداری اسطوره‌ای (۹۵٪)',
    ],
  },
] as const;

const STAGE_SLUG_TO_NUMBER: Record<PlanetStage, PlanetEvolutionStageNumber> = {
  nebula: 1,
  molten: 2,
  primordial: 3,
  living: 4,
  civilized: 5,
  ascended: 6,
};

export interface PlanetEvolutionHistoryEntry {
  stage: PlanetEvolutionStageNumber;
  year: number;
  titleFa: string;
  diameterKm: number;
}

export interface PlanetEvolutionStateInput {
  /** Numeric planet stage (1–6). Takes priority when provided. */
  planetStage?: number;
  /** Optional stage number or schemaVersion: 2 PlanetStage slug. */
  stage?: number | PlanetStage;
  /** Current Origin Energy pool. Defaults to 0 when omitted. */
  originEnergy?: number;
  /** Current planet population. Defaults to 0 when omitted. */
  population?: number;
  /** Current civilization era (1+). Defaults to 1 when omitted. */
  era?: number;
  /** Built structures count (village plots, upgrades, etc.). Defaults to 0 when omitted. */
  buildingsCount?: number;
  /** Recorded evolution milestones. Defaults to [] when omitted. */
  evolutionHistory?: readonly PlanetEvolutionHistoryEntry[];
}

export interface PlanetStageEligibilityResult {
  currentStage: PlanetEvolutionStageSpec;
  nextStage: PlanetEvolutionStageSpec | null;
  canAdvance: boolean;
  missingRequirements: string[];
  progressPercent: number;
  originEnergyCap: number;
  currentDiameterKm: number;
  /** Effective Origin Energy bounded within [0, originEnergyCap]. */
  clampedOriginEnergy: number;
  /** Current stage population ceiling multiplier. */
  populationCeilingMultiplier: number;
  /** Current stage wildlife awakening probability [0..1]. */
  wildlifeAwakeningChance: number;
}

export interface AdvancePlanetStageResult<
  T extends PlanetEvolutionStateInput = PlanetEvolutionStateInput,
> {
  advanced: boolean;
  reasonFa?: string;
  previousStage: PlanetEvolutionStageNumber;
  nextStage: PlanetEvolutionStageNumber;
  stageSpec: PlanetEvolutionStageSpec;
  historyEntry: PlanetEvolutionHistoryEntry | null;
  state: T & {
    planetStage: PlanetEvolutionStageNumber;
    stage: PlanetStage;
    originEnergy: number;
    evolutionHistory: PlanetEvolutionHistoryEntry[];
  };
}

export interface PlanetStageVisualProfile {
  stage: PlanetEvolutionStageNumber;
  /** Bounded physical scale multiplier for Planet3D visual accents [0.85..1.35]. */
  planetScale: number;
  /** Bounded Fresnel atmosphere glow intensity [0.25..1.5]. */
  atmosphereIntensity: number;
  /** Bounded settlement/city night-light intensity & density [0.1..1.0]. */
  cityLightDensity: number;
  /** Bounded orbital ring opacity [0.0..0.9] (0 on early stages, rising on higher stages). */
  orbitalRingOpacity: number;
  /** Lightweight detail multiplier derived from graphicsQuality [0.55..1.0]. */
  detailFactor: number;
  /** True when the orbital energy ring should be rendered. */
  showOrbitalRing: boolean;
}

export interface PlanetStageCeilings {
  stage: PlanetEvolutionStageNumber;
  originEnergyCap: number;
  populationCeiling: number;
  powerCeiling: number;
  populationCeilingMultiplier: number;
}

function toSafeNonNegative(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, value);
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function roundToThree(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Resolves a numeric stage (1–6) or schemaVersion: 2 PlanetStage slug into a
 * guaranteed valid PlanetEvolutionStageNumber (defaulting deterministically to 1).
 */
export function resolvePlanetStageNumber(
  stage?: number | PlanetStage | null,
): PlanetEvolutionStageNumber {
  if (typeof stage === 'number' && Number.isFinite(stage)) {
    const clamped = Math.min(MAX_PLANET_STAGE, Math.max(MIN_PLANET_STAGE, Math.floor(stage)));
    return clamped as PlanetEvolutionStageNumber;
  }
  if (typeof stage === 'string' && stage in STAGE_SLUG_TO_NUMBER) {
    return STAGE_SLUG_TO_NUMBER[stage as PlanetStage];
  }
  return MIN_PLANET_STAGE;
}

/**
 * Maps a stage number (1–6) back to its canonical schemaVersion: 2 PlanetStage slug.
 */
export function planetStageNumberToSlug(stage?: number | PlanetStage | null): PlanetStage {
  return getPlanetStageSpec(stage).stageSlug;
}

/**
 * Returns the canonical immutable stage specification for any stage (1–6) or slug.
 */
export function getPlanetStageSpec(
  stage?: number | PlanetStage | null,
): PlanetEvolutionStageSpec {
  const num = resolvePlanetStageNumber(stage);
  return PLANET_EVOLUTION_STAGES[num - 1] ?? PLANET_EVOLUTION_STAGES[0];
}

/**
 * Sanitizes an arbitrary evolution history array into clean, cloned entries
 * without mutating the source array.
 */
export function sanitizePlanetEvolutionHistory(
  entries?: readonly unknown[] | null,
): PlanetEvolutionHistoryEntry[] {
  if (!Array.isArray(entries)) {
    return [];
  }
  const result: PlanetEvolutionHistoryEntry[] = [];
  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<PlanetEvolutionHistoryEntry>;
    const stageNum = resolvePlanetStageNumber(rec.stage);
    const spec = getPlanetStageSpec(stageNum);
    const year = Math.max(1, Math.floor(toSafeNonNegative(rec.year, 1)));
    const titleFa =
      typeof rec.titleFa === 'string' && rec.titleFa.trim().length > 0
        ? rec.titleFa.trim()
        : spec.nameFa;
    const diameterKm =
      typeof rec.diameterKm === 'number' && Number.isFinite(rec.diameterKm) && rec.diameterKm > 0
        ? Math.round(rec.diameterKm)
        : spec.diameterKm;
    result.push({
      stage: stageNum,
      year,
      titleFa,
      diameterKm,
    });
  }
  return result;
}

/**
 * Computes hard Origin Energy, population, and military power ceilings for a given
 * planet evolution stage without mutating input caps.
 */
export function computePlanetStageCeilings(
  stage?: number | PlanetStage | null,
  baseCaps?: Partial<PlanetResources> | null,
): PlanetStageCeilings {
  const spec = getPlanetStageSpec(stage);
  const basePopCap = Math.max(500, Math.round(toSafeNonNegative(baseCaps?.population, 5000)));
  const populationCeiling = Math.round(basePopCap * spec.populationCeilingMultiplier);

  return {
    stage: spec.stage,
    originEnergyCap: spec.originEnergyCap,
    populationCeiling,
    powerCeiling: spec.powerCeiling,
    populationCeilingMultiplier: spec.populationCeilingMultiplier,
  };
}

/**
 * Evaluates current planet stage, Origin Energy cap, diameter, next-stage
 * eligibility, human-readable Persian missing requirements, and overall progress
 * percentage (0–100). Missing fields deterministically default to Stage 1 and 0.
 */
export function evaluatePlanetStageEligibility(
  state?: PlanetEvolutionStateInput | null,
): PlanetStageEligibilityResult {
  const rawStage =
    state?.planetStage !== undefined ? state.planetStage : state?.stage;
  const currentStage = getPlanetStageSpec(rawStage);
  const nextStage =
    currentStage.stage < MAX_PLANET_STAGE
      ? PLANET_EVOLUTION_STAGES[currentStage.stage] ?? null
      : null;

  const rawOriginEnergy = Math.floor(toSafeNonNegative(state?.originEnergy, 0));
  const clampedOriginEnergy = Math.min(rawOriginEnergy, currentStage.originEnergyCap);
  const population = Math.floor(toSafeNonNegative(state?.population, 0));
  const era = Math.max(1, Math.floor(toSafeNonNegative(state?.era, 1)));
  const buildingsCount = Math.floor(toSafeNonNegative(state?.buildingsCount, 0));

  if (!nextStage) {
    return {
      currentStage,
      nextStage: null,
      canAdvance: false,
      missingRequirements: [],
      progressPercent: 100,
      originEnergyCap: currentStage.originEnergyCap,
      currentDiameterKm: currentStage.diameterKm,
      clampedOriginEnergy,
      populationCeilingMultiplier: currentStage.populationCeilingMultiplier,
      wildlifeAwakeningChance: currentStage.wildlifeAwakeningChance,
    };
  }

  const missingRequirements: string[] = [];

  if (rawOriginEnergy < nextStage.minOriginEnergy) {
    missingRequirements.push(
      `انرژی منشأ: ${rawOriginEnergy.toLocaleString('fa-IR')} از ${nextStage.minOriginEnergy.toLocaleString('fa-IR')}`,
    );
  }

  if (population < nextStage.minPopulation) {
    missingRequirements.push(
      `جمعیت: ${population.toLocaleString('fa-IR')} از ${nextStage.minPopulation.toLocaleString('fa-IR')}`,
    );
  }

  const meetsEraOrBuildings =
    nextStage.minEraOrBuildings <= 0 ||
    era >= nextStage.minEraOrBuildings ||
    buildingsCount >= nextStage.minEraOrBuildings;

  if (!meetsEraOrBuildings) {
    missingRequirements.push(
      `عصر ${nextStage.minEraOrBuildings.toLocaleString('fa-IR')} یا حداقل ${nextStage.minEraOrBuildings.toLocaleString('fa-IR')} سازه (فعلی: عصر ${era.toLocaleString('fa-IR')} / ${buildingsCount.toLocaleString('fa-IR')} سازه)`,
    );
  }

  const canAdvance = missingRequirements.length === 0;

  const energyRatio =
    nextStage.minOriginEnergy > 0
      ? clamp(rawOriginEnergy / nextStage.minOriginEnergy, 0, 1)
      : 1;
  const popRatio =
    nextStage.minPopulation > 0
      ? clamp(population / nextStage.minPopulation, 0, 1)
      : 1;
  const eraOrBuildingRatio =
    nextStage.minEraOrBuildings > 0
      ? clamp(Math.max(era, buildingsCount) / nextStage.minEraOrBuildings, 0, 1)
      : 1;

  const rawPercent = Math.round(((energyRatio + popRatio + eraOrBuildingRatio) / 3) * 100);
  const progressPercent = canAdvance ? 100 : Math.min(99, Math.max(0, rawPercent));

  return {
    currentStage,
    nextStage,
    canAdvance,
    missingRequirements,
    progressPercent,
    originEnergyCap: currentStage.originEnergyCap,
    currentDiameterKm: currentStage.diameterKm,
    clampedOriginEnergy,
    populationCeilingMultiplier: currentStage.populationCeilingMultiplier,
    wildlifeAwakeningChance: currentStage.wildlifeAwakeningChance,
  };
}

/**
 * Validates eligibility and advances the planet safely by one stage (clamped at
 * Stage 6), updating stage metadata and appending `{ stage, year, titleFa, diameterKm }`
 * to `evolutionHistory` without mutating the input state or history array.
 */
export function advancePlanetStage<
  T extends PlanetEvolutionStateInput = PlanetEvolutionStateInput,
>(state: T, currentYear: number): AdvancePlanetStageResult<T> {
  const eligibility = evaluatePlanetStageEligibility(state);
  const existingHistory = sanitizePlanetEvolutionHistory(state?.evolutionHistory);
  const safeOriginEnergy = Math.floor(toSafeNonNegative(state?.originEnergy, 0));

  if (!eligibility.nextStage) {
    return {
      advanced: false,
      reasonFa: 'سیاره به بالاترین مرحله تکامل (مرحله ۶: جهان متعالی) رسیده است.',
      previousStage: eligibility.currentStage.stage,
      nextStage: eligibility.currentStage.stage,
      stageSpec: eligibility.currentStage,
      historyEntry: null,
      state: {
        ...state,
        planetStage: eligibility.currentStage.stage,
        stage: eligibility.currentStage.stageSlug,
        originEnergy: Math.min(safeOriginEnergy, eligibility.currentStage.originEnergyCap),
        evolutionHistory: existingHistory,
      },
    };
  }

  if (!eligibility.canAdvance) {
    return {
      advanced: false,
      reasonFa: eligibility.missingRequirements[0] ?? 'پیش‌نیازهای ارتقای مرحله سیاره کامل نیست.',
      previousStage: eligibility.currentStage.stage,
      nextStage: eligibility.currentStage.stage,
      stageSpec: eligibility.currentStage,
      historyEntry: null,
      state: {
        ...state,
        planetStage: eligibility.currentStage.stage,
        stage: eligibility.currentStage.stageSlug,
        originEnergy: Math.min(safeOriginEnergy, eligibility.currentStage.originEnergyCap),
        evolutionHistory: existingHistory,
      },
    };
  }

  const targetStage = getPlanetStageSpec(
    Math.min(MAX_PLANET_STAGE, eligibility.nextStage.stage),
  );
  const safeYear = Math.max(1, Math.floor(toSafeNonNegative(currentYear, 1)));
  const historyEntry: PlanetEvolutionHistoryEntry = {
    stage: targetStage.stage,
    year: safeYear,
    titleFa: targetStage.nameFa,
    diameterKm: targetStage.diameterKm,
  };

  return {
    advanced: true,
    previousStage: eligibility.currentStage.stage,
    nextStage: targetStage.stage,
    stageSpec: targetStage,
    historyEntry,
    state: {
      ...state,
      planetStage: targetStage.stage,
      stage: targetStage.stageSlug,
      originEnergy: Math.min(safeOriginEnergy, targetStage.originEnergyCap),
      evolutionHistory: [...existingHistory, historyEntry],
    },
  };
}

interface RawVisualTier {
  planetScale: number;
  atmosphereIntensity: number;
  cityLightDensity: number;
  orbitalRingOpacity: number;
}

const STAGE_VISUAL_TIERS: Record<PlanetEvolutionStageNumber, RawVisualTier> = {
  1: {
    planetScale: 0.88,
    atmosphereIntensity: 0.4,
    cityLightDensity: 0.15,
    orbitalRingOpacity: 0,
  },
  2: {
    planetScale: 0.96,
    atmosphereIntensity: 0.58,
    cityLightDensity: 0.3,
    orbitalRingOpacity: 0,
  },
  3: {
    planetScale: 1.04,
    atmosphereIntensity: 0.78,
    cityLightDensity: 0.48,
    orbitalRingOpacity: 0.08,
  },
  4: {
    planetScale: 1.12,
    atmosphereIntensity: 0.98,
    cityLightDensity: 0.68,
    orbitalRingOpacity: 0.28,
  },
  5: {
    planetScale: 1.21,
    atmosphereIntensity: 1.2,
    cityLightDensity: 0.86,
    orbitalRingOpacity: 0.54,
  },
  6: {
    planetScale: 1.3,
    atmosphereIntensity: 1.42,
    cityLightDensity: 1.0,
    orbitalRingOpacity: 0.82,
  },
};

const QUALITY_VISUAL_MODIFIERS: Record<
  GraphicsQuality,
  { detailFactor: number; atmosphereMult: number; cityLightMult: number; ringMult: number }
> = {
  low: {
    detailFactor: 0.6,
    atmosphereMult: 0.82,
    cityLightMult: 0.78,
    ringMult: 0.7,
  },
  medium: {
    detailFactor: 0.82,
    atmosphereMult: 0.92,
    cityLightMult: 0.9,
    ringMult: 0.85,
  },
  high: {
    detailFactor: 1.0,
    atmosphereMult: 1.0,
    cityLightMult: 1.0,
    ringMult: 1.0,
  },
};

/**
 * Returns bounded, lightweight 3D visual scaling and atmospheric/lighting
 * parameters for Planet3D across Stages 1–6 while respecting graphicsQuality.
 */
export function getPlanetStageVisualProfile(
  stage?: number | PlanetStage | null,
  graphicsQuality: GraphicsQuality = 'high',
): PlanetStageVisualProfile {
  const stageNum = resolvePlanetStageNumber(stage);
  const tier = STAGE_VISUAL_TIERS[stageNum];
  const qMod = QUALITY_VISUAL_MODIFIERS[graphicsQuality] ?? QUALITY_VISUAL_MODIFIERS.high;

  const planetScale = roundToThree(clamp(tier.planetScale, 0.85, 1.35));
  const atmosphereIntensity = roundToThree(
    clamp(tier.atmosphereIntensity * qMod.atmosphereMult, 0.25, 1.5),
  );
  const cityLightDensity = roundToThree(
    clamp(tier.cityLightDensity * qMod.cityLightMult, 0.1, 1.0),
  );
  const orbitalRingOpacity = roundToThree(
    clamp(tier.orbitalRingOpacity * qMod.ringMult, 0, 0.9),
  );

  return {
    stage: stageNum,
    planetScale,
    atmosphereIntensity,
    cityLightDensity,
    orbitalRingOpacity,
    detailFactor: qMod.detailFactor,
    showOrbitalRing: orbitalRingOpacity > 0.02,
  };
}
