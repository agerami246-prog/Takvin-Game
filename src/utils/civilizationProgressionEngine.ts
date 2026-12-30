/**
 * Deterministic Civilization Progression Engine
 * (Phase 5 · Module 5.4a · TK-25, TK-28, TK-29, TK-19).
 *
 * Pure, side-effect-free engine providing:
 * 1. Race Mechanical Standardization (scalable to 100+ races without manual hardcoding)
 *    with deterministic biome compatibility & bounded mismatch penalties.
 * 2. Tree-Structured Jobs across 10 canonical branches and 7 Mastery Tiers
 *    (کارآموز → استاد اعظم) with bounded efficiency formulas and XP advancement.
 * 3. Hunter Guild Ranks (F–S) with wealth tiers, contract mortality risk, and
 *    Rank-S Hero Awakening eligibility.
 * 4. 6 Skill Mastery Tiers (مقدماتی → متعالی) with TK-19 lineage inheritance
 *    probabilities, power bonuses, and XP advancement.
 * 5. Directed Acyclic Tech Tree Engine spanning 5 domains and 6 eras with
 *    prerequisite validation, immutable unlocking, and bounded civilization modifiers.
 */

import { ALL_RACES, resolveRaceBonus, type RaceCategory, type RaceDataItem } from '../data/raceData';
import {
  CORE_BIOME_IDS,
  CORE_BIOME_LABELS_FA,
  normalizeCoreBiomeId,
  type CoreBiomeId,
} from './ecologyEngine';

// ============================================================================
// Configuration & Global Bounds
// ============================================================================

export const CIVILIZATION_PROGRESSION_CONFIG = {
  race: {
    minMod: 0.85,
    maxMod: 1.35,
    minEffectiveMod: 0.65,
    maxEffectiveMod: 1.35,
    minLifespanYears: 55,
    maxLifespanYears: 1200,
    minBiomeMismatchPenalty: 0,
    maxBiomeMismatchPenalty: 0.25,
  },
  job: {
    minTier: 1,
    maxTier: 7,
    minBaseEfficiency: 0.6,
    maxBaseEfficiency: 3.5,
    minCitizenEfficiency: 0.25,
    maxCitizenEfficiency: 6.0,
    minToolFactor: 0.5,
    maxToolFactor: 2.0,
    minMoraleFactor: 0.5,
    maxMoraleFactor: 1.5,
    minAptitude: 0.5,
    maxAptitude: 2.5,
  },
  skill: {
    minTier: 1,
    maxTier: 6,
    minPowerBonus: 0.05,
    maxPowerBonus: 0.95,
    minInheritanceChance: 0.05,
    maxInheritanceChance: 0.95,
  },
  hunter: {
    minMortalityRisk: 0.01,
    maxMortalityRisk: 0.35,
    minWealthMultiplier: 0.7,
    maxWealthMultiplier: 5.5,
    maxAwakeningChance: 0.85,
  },
  tech: {
    minEra: 1,
    maxEra: 6,
    maxEconomyMultiplier: 2.2,
    maxCombatMultiplier: 2.2,
    maxResearchMultiplier: 2.2,
    maxFoodMultiplier: 2.0,
    maxToolFactor: 2.0,
  },
} as const;

// ============================================================================
// Internal Deterministic Helpers
// ============================================================================

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function roundToThree(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1000) / 1000;
}

function roundToFour(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10000) / 10000;
}

function toSafeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.floor(value));
}

function deterministicHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Returns a deterministic float in [0, 1] for a given key and salt. */
function hashUnit(key: string, salt: string): number {
  const h = deterministicHash(`${key}::${salt}`);
  return (h % 10000) / 9999;
}

function normalizeLookupText(input: string): string {
  return input
    .trim()
    .replace(/\u200c/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

// ============================================================================
// 1. Tree-Structured Jobs & 7 Mastery Tiers (TK-25, TK-29)
// ============================================================================

export type JobBranchId =
  | 'nature_food'
  | 'mining_water'
  | 'industry'
  | 'trade'
  | 'science_edu'
  | 'medicine'
  | 'governance'
  | 'arts_media'
  | 'military'
  | 'hunter_guild';

export const JOB_BRANCH_IDS: readonly JobBranchId[] = [
  'nature_food',
  'mining_water',
  'industry',
  'trade',
  'science_edu',
  'medicine',
  'governance',
  'arts_media',
  'military',
  'hunter_guild',
] as const;

export type JobMasteryTierNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const MIN_JOB_MASTERY_TIER: JobMasteryTierNumber = 1;
export const MAX_JOB_MASTERY_TIER: JobMasteryTierNumber = 7;

export type TechEraNumber = 1 | 2 | 3 | 4 | 5 | 6;

export interface JobMasteryTierSpec {
  tier: JobMasteryTierNumber;
  titleFa: string;
  titleEn: string;
  /** Strictly bounded efficiency multiplier in [0.6, 3.5]. */
  efficiencyMultiplier: number;
  /** XP required to advance to the next tier (0 at Tier 7). */
  xpRequiredForNext: number;
}

export const JOB_MASTERY_TIERS: readonly JobMasteryTierSpec[] = [
  {
    tier: 1,
    titleFa: 'کارآموز',
    titleEn: 'Apprentice',
    efficiencyMultiplier: 0.6,
    xpRequiredForNext: 100,
  },
  {
    tier: 2,
    titleFa: 'نوظهور',
    titleEn: 'Novice',
    efficiencyMultiplier: 0.9,
    xpRequiredForNext: 220,
  },
  {
    tier: 3,
    titleFa: 'کارورز ماهر',
    titleEn: 'Journeyman',
    efficiencyMultiplier: 1.25,
    xpRequiredForNext: 400,
  },
  {
    tier: 4,
    titleFa: 'متخصص',
    titleEn: 'Specialist',
    efficiencyMultiplier: 1.65,
    xpRequiredForNext: 680,
  },
  {
    tier: 5,
    titleFa: 'استادکار',
    titleEn: 'Artisan Master',
    efficiencyMultiplier: 2.15,
    xpRequiredForNext: 1100,
  },
  {
    tier: 6,
    titleFa: 'ارشد برجسته',
    titleEn: 'Grand Artisan',
    efficiencyMultiplier: 2.8,
    xpRequiredForNext: 1800,
  },
  {
    tier: 7,
    titleFa: 'استاد اعظم',
    titleEn: 'Grandmaster',
    efficiencyMultiplier: 3.5,
    xpRequiredForNext: 0,
  },
] as const;

export type JobOutputAxis =
  | 'food'
  | 'energy'
  | 'gold'
  | 'wisdom'
  | 'power'
  | 'stability'
  | 'population'
  | 'hunting';

export interface JobRoleNode {
  id: string;
  branchId: JobBranchId;
  titleFa: string;
  parentRoleId: string | null;
  minMasteryTier: JobMasteryTierNumber;
  minTechEra: TechEraNumber;
  outputAxis: JobOutputAxis;
  specializationBonus: number;
}

export interface JobBranchSpec {
  id: JobBranchId;
  labelFa: string;
  shortLabelFa: string;
  descriptionFa: string;
  workforceSector: 'agriculture' | 'industry' | 'research' | 'defense';
  roles: readonly JobRoleNode[];
}

export const JOB_BRANCH_SPECS: Record<JobBranchId, JobBranchSpec> = {
  nature_food: {
    id: 'nature_food',
    labelFa: 'طبیعت و تأمین غذا',
    shortLabelFa: 'کشاورزی',
    descriptionFa: 'کشت، دامپروری، جنگل‌داری و صید پایدار برای امنیت غذایی تمدن.',
    workforceSector: 'agriculture',
    roles: [
      {
        id: 'nf_forager',
        branchId: 'nature_food',
        titleFa: 'گردآورنده و برزگر',
        parentRoleId: null,
        minMasteryTier: 1,
        minTechEra: 1,
        outputAxis: 'food',
        specializationBonus: 1.0,
      },
      {
        id: 'nf_agronomist',
        branchId: 'nature_food',
        titleFa: 'کشاورز و دامپرور ماهر',
        parentRoleId: 'nf_forager',
        minMasteryTier: 3,
        minTechEra: 2,
        outputAxis: 'food',
        specializationBonus: 1.12,
      },
      {
        id: 'nf_aquaculturist',
        branchId: 'nature_food',
        titleFa: 'استاد آبزی‌پروری و باغداری',
        parentRoleId: 'nf_agronomist',
        minMasteryTier: 5,
        minTechEra: 3,
        outputAxis: 'population',
        specializationBonus: 1.22,
      },
      {
        id: 'nf_biosphere_warden',
        branchId: 'nature_food',
        titleFa: 'نگهبان اعظم زیست‌سپهر',
        parentRoleId: 'nf_aquaculturist',
        minMasteryTier: 7,
        minTechEra: 5,
        outputAxis: 'food',
        specializationBonus: 1.35,
      },
    ],
  },
  mining_water: {
    id: 'mining_water',
    labelFa: 'معدن و مدیریت آب',
    shortLabelFa: 'معدن و آب',
    descriptionFa: 'استخراج کانی‌ها، حفر چاه و قنات، و مهار منابع زیرزمینی سیاره.',
    workforceSector: 'industry',
    roles: [
      {
        id: 'mw_excavator',
        branchId: 'mining_water',
        titleFa: 'معدنچی و چاه‌کن',
        parentRoleId: null,
        minMasteryTier: 1,
        minTechEra: 1,
        outputAxis: 'energy',
        specializationBonus: 1.0,
      },
      {
        id: 'mw_hydrologist',
        branchId: 'mining_water',
        titleFa: 'مهندس قنات و آبیاری',
        parentRoleId: 'mw_excavator',
        minMasteryTier: 3,
        minTechEra: 2,
        outputAxis: 'food',
        specializationBonus: 1.12,
      },
      {
        id: 'mw_geologist',
        branchId: 'mining_water',
        titleFa: 'زمین‌شناس و استاد استخراج',
        parentRoleId: 'mw_excavator',
        minMasteryTier: 5,
        minTechEra: 3,
        outputAxis: 'energy',
        specializationBonus: 1.24,
      },
      {
        id: 'mw_core_tapping_master',
        branchId: 'mining_water',
        titleFa: 'استاد اعظم استخراج هسته',
        parentRoleId: 'mw_geologist',
        minMasteryTier: 7,
        minTechEra: 5,
        outputAxis: 'energy',
        specializationBonus: 1.35,
      },
    ],
  },
  industry: {
    id: 'industry',
    labelFa: 'صنعت و پیشه‌وری',
    shortLabelFa: 'صنعت',
    descriptionFa: 'آهنگری، ابزارسازی، معماری، مهندسی ماشین‌آلات و تولید کلان.',
    workforceSector: 'industry',
    roles: [
      {
        id: 'ind_artisan',
        branchId: 'industry',
        titleFa: 'پیشه ور و ابزارساز',
        parentRoleId: null,
        minMasteryTier: 1,
        minTechEra: 1,
        outputAxis: 'energy',
        specializationBonus: 1.0,
      },
      {
        id: 'ind_smith_builder',
        branchId: 'industry',
        titleFa: 'آهنگر و معمار شهری',
        parentRoleId: 'ind_artisan',
        minMasteryTier: 3,
        minTechEra: 2,
        outputAxis: 'gold',
        specializationBonus: 1.14,
      },
      {
        id: 'ind_mechanist',
        branchId: 'industry',
        titleFa: 'مهندس کارخانه و سازه',
        parentRoleId: 'ind_smith_builder',
        minMasteryTier: 5,
        minTechEra: 4,
        outputAxis: 'energy',
        specializationBonus: 1.24,
      },
      {
        id: 'ind_megastructure_architect',
        branchId: 'industry',
        titleFa: 'معمار اعظم ابرسازه‌ها',
        parentRoleId: 'ind_mechanist',
        minMasteryTier: 7,
        minTechEra: 6,
        outputAxis: 'energy',
        specializationBonus: 1.35,
      },
    ],
  },
  trade: {
    id: 'trade',
    labelFa: 'تجارت و خزانه‌داری',
    shortLabelFa: 'تجارت',
    descriptionFa: 'بازرگانی کاروانی، صرافی، شبکه‌های تدارکات و مدیریت ثروت.',
    workforceSector: 'industry',
    roles: [
      {
        id: 'trd_peddler',
        branchId: 'trade',
        titleFa: 'بازاریاب و کاروان‌دار',
        parentRoleId: null,
        minMasteryTier: 1,
        minTechEra: 1,
        outputAxis: 'gold',
        specializationBonus: 1.0,
      },
      {
        id: 'trd_merchant',
        branchId: 'trade',
        titleFa: 'بازرگان و صراف صنفی',
        parentRoleId: 'trd_peddler',
        minMasteryTier: 3,
        minTechEra: 2,
        outputAxis: 'gold',
        specializationBonus: 1.15,
      },
      {
        id: 'trd_guild_factor',
        branchId: 'trade',
        titleFa: 'مدیر تدارکات و بانکدار',
        parentRoleId: 'trd_merchant',
        minMasteryTier: 5,
        minTechEra: 4,
        outputAxis: 'gold',
        specializationBonus: 1.25,
      },
      {
        id: 'trd_stellar_magnate',
        branchId: 'trade',
        titleFa: 'بازرگان اعظم میان‌قاره‌ای',
        parentRoleId: 'trd_guild_factor',
        minMasteryTier: 7,
        minTechEra: 5,
        outputAxis: 'gold',
        specializationBonus: 1.35,
      },
    ],
  },
  science_edu: {
    id: 'science_edu',
    labelFa: 'علم، پژوهش و آموزش',
    shortLabelFa: 'علم و آموزش',
    descriptionFa: 'آموزش نسل‌ها، ثبت دانش، کشف فناوری و پژوهش در قوانین هستی.',
    workforceSector: 'research',
    roles: [
      {
        id: 'sci_scribe',
        branchId: 'science_edu',
        titleFa: 'کاتب و آموزگار',
        parentRoleId: null,
        minMasteryTier: 1,
        minTechEra: 1,
        outputAxis: 'wisdom',
        specializationBonus: 1.0,
      },
      {
        id: 'sci_scholar',
        branchId: 'science_edu',
        titleFa: 'پژوهشگر و اخترشناس',
        parentRoleId: 'sci_scribe',
        minMasteryTier: 3,
        minTechEra: 2,
        outputAxis: 'wisdom',
        specializationBonus: 1.15,
      },
      {
        id: 'sci_savant',
        branchId: 'science_edu',
        titleFa: 'دانشمند و نظریه‌پرداز',
        parentRoleId: 'sci_scholar',
        minMasteryTier: 5,
        minTechEra: 4,
        outputAxis: 'wisdom',
        specializationBonus: 1.25,
      },
      {
        id: 'sci_grand_sage',
        branchId: 'science_edu',
        titleFa: 'حکیم اعظم کیهانی',
        parentRoleId: 'sci_savant',
        minMasteryTier: 7,
        minTechEra: 6,
        outputAxis: 'wisdom',
        specializationBonus: 1.35,
      },
    ],
  },
  medicine: {
    id: 'medicine',
    labelFa: 'پزشکی و کیمیاگری زیستی',
    shortLabelFa: 'پزشکی',
    descriptionFa: 'درمان بیماری‌ها، افزایش طول عمر، داروهای گیاهی و بازسازی زیستی.',
    workforceSector: 'research',
    roles: [
      {
        id: 'med_herbalist',
        branchId: 'medicine',
        titleFa: 'گیاه‌پزشک و درمانگر',
        parentRoleId: null,
        minMasteryTier: 1,
        minTechEra: 1,
        outputAxis: 'population',
        specializationBonus: 1.0,
      },
      {
        id: 'med_physician',
        branchId: 'medicine',
        titleFa: 'طبیب و جراح شهری',
        parentRoleId: 'med_herbalist',
        minMasteryTier: 3,
        minTechEra: 2,
        outputAxis: 'population',
        specializationBonus: 1.14,
      },
      {
        id: 'med_alchemist',
        branchId: 'medicine',
        titleFa: 'کیمیاگر حیات و اکسیرساز',
        parentRoleId: 'med_physician',
        minMasteryTier: 5,
        minTechEra: 4,
        outputAxis: 'population',
        specializationBonus: 1.24,
      },
      {
        id: 'med_vital_archmaster',
        branchId: 'medicine',
        titleFa: 'استاد اعظم جاودانگی زیستی',
        parentRoleId: 'med_alchemist',
        minMasteryTier: 7,
        minTechEra: 6,
        outputAxis: 'population',
        specializationBonus: 1.35,
      },
    ],
  },
  governance: {
    id: 'governance',
    labelFa: 'حکمرانی و دیپلماسی',
    shortLabelFa: 'حکمرانی',
    descriptionFa: 'قانون‌گذاری، قضاوت، مدیریت شهرها و روابط دیپلماتیک تمدن.',
    workforceSector: 'research',
    roles: [
      {
        id: 'gov_steward',
        branchId: 'governance',
        titleFa: 'کدخدا و مباشر محلی',
        parentRoleId: null,
        minMasteryTier: 1,
        minTechEra: 1,
        outputAxis: 'stability',
        specializationBonus: 1.0,
      },
      {
        id: 'gov_magistrate',
        branchId: 'governance',
        titleFa: 'قاضی و دیپلمات',
        parentRoleId: 'gov_steward',
        minMasteryTier: 3,
        minTechEra: 2,
        outputAxis: 'stability',
        specializationBonus: 1.14,
      },
      {
        id: 'gov_chancellor',
        branchId: 'governance',
        titleFa: 'وزیر و راهبردپرداز کلان',
        parentRoleId: 'gov_magistrate',
        minMasteryTier: 5,
        minTechEra: 3,
        outputAxis: 'stability',
        specializationBonus: 1.24,
      },
      {
        id: 'gov_grand_archon',
        branchId: 'governance',
        titleFa: 'آرکون اعظم تمدن',
        parentRoleId: 'gov_chancellor',
        minMasteryTier: 7,
        minTechEra: 5,
        outputAxis: 'stability',
        specializationBonus: 1.35,
      },
    ],
  },
  arts_media: {
    id: 'arts_media',
    labelFa: 'هنر، فرهنگ و رسانه',
    shortLabelFa: 'هنر و فرهنگ',
    descriptionFa: 'موسیقی، حماسه‌سرایی، فرهنگ‌سازی و ارتقای روحیه و همبستگی جامعه.',
    workforceSector: 'research',
    roles: [
      {
        id: 'art_bard',
        branchId: 'arts_media',
        titleFa: 'خنیاگر و داستان‌سرا',
        parentRoleId: null,
        minMasteryTier: 1,
        minTechEra: 1,
        outputAxis: 'stability',
        specializationBonus: 1.0,
      },
      {
        id: 'art_sculptor',
        branchId: 'arts_media',
        titleFa: 'نگارگر و تندیس‌ساز',
        parentRoleId: 'art_bard',
        minMasteryTier: 3,
        minTechEra: 2,
        outputAxis: 'stability',
        specializationBonus: 1.13,
      },
      {
        id: 'art_chronicler',
        branchId: 'arts_media',
        titleFa: 'وقایع‌نگار و مدیر فرهنگستان',
        parentRoleId: 'art_sculptor',
        minMasteryTier: 5,
        minTechEra: 4,
        outputAxis: 'wisdom',
        specializationBonus: 1.23,
      },
      {
        id: 'art_cultural_icon',
        branchId: 'arts_media',
        titleFa: 'استاد اعظم فرهنگ سیاره‌ای',
        parentRoleId: 'art_chronicler',
        minMasteryTier: 7,
        minTechEra: 5,
        outputAxis: 'stability',
        specializationBonus: 1.35,
      },
    ],
  },
  military: {
    id: 'military',
    labelFa: 'نظام و دفاع سیاره‌ای',
    shortLabelFa: 'نظامی',
    descriptionFa: 'نگهبانی، صف‌آرایی سپاه، تاکتیک نبرد و فرماندهی ارتش تمدن.',
    workforceSector: 'defense',
    roles: [
      {
        id: 'mil_militia',
        branchId: 'military',
        titleFa: 'نگهبان و سرباز پیاده',
        parentRoleId: null,
        minMasteryTier: 1,
        minTechEra: 1,
        outputAxis: 'power',
        specializationBonus: 1.0,
      },
      {
        id: 'mil_vanguard',
        branchId: 'military',
        titleFa: 'سواره‌نظام و پیش‌قراول',
        parentRoleId: 'mil_militia',
        minMasteryTier: 3,
        minTechEra: 2,
        outputAxis: 'power',
        specializationBonus: 1.15,
      },
      {
        id: 'mil_strategist',
        branchId: 'military',
        titleFa: 'فرمانده سپاه و تاکتیسین',
        parentRoleId: 'mil_vanguard',
        minMasteryTier: 5,
        minTechEra: 4,
        outputAxis: 'power',
        specializationBonus: 1.25,
      },
      {
        id: 'mil_grand_marshal',
        branchId: 'military',
        titleFa: 'سپهسالار اعظم کهکشانی',
        parentRoleId: 'mil_strategist',
        minMasteryTier: 7,
        minTechEra: 6,
        outputAxis: 'power',
        specializationBonus: 1.35,
      },
    ],
  },
  hunter_guild: {
    id: 'hunter_guild',
    labelFa: 'انجمن شکارچیان و اکتشاف',
    shortLabelFa: 'شکارچیان',
    descriptionFa: 'ردیابی وحوش بیدارشده، پاک‌سازی سیاه‌چال‌ها و کشف غنائم کمیاب.',
    workforceSector: 'defense',
    roles: [
      {
        id: 'hnt_tracker',
        branchId: 'hunter_guild',
        titleFa: 'ردیاب و شکارچی مرزی',
        parentRoleId: null,
        minMasteryTier: 1,
        minTechEra: 1,
        outputAxis: 'hunting',
        specializationBonus: 1.0,
      },
      {
        id: 'hnt_slayer',
        branchId: 'hunter_guild',
        titleFa: 'شکارچی وحوش بیدارشده',
        parentRoleId: 'hnt_tracker',
        minMasteryTier: 3,
        minTechEra: 2,
        outputAxis: 'hunting',
        specializationBonus: 1.15,
      },
      {
        id: 'hnt_dungeon_raider',
        branchId: 'hunter_guild',
        titleFa: 'فاتح سیاه‌چال و استاد غنائم',
        parentRoleId: 'hnt_slayer',
        minMasteryTier: 5,
        minTechEra: 3,
        outputAxis: 'hunting',
        specializationBonus: 1.26,
      },
      {
        id: 'hnt_apex_hunter',
        branchId: 'hunter_guild',
        titleFa: 'شکارچی اعظم اسطوره‌ای',
        parentRoleId: 'hnt_dungeon_raider',
        minMasteryTier: 7,
        minTechEra: 5,
        outputAxis: 'hunting',
        specializationBonus: 1.35,
      },
    ],
  },
};

export function isJobBranchId(value: unknown): value is JobBranchId {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(JOB_BRANCH_SPECS, value)
  );
}

export function getJobMasteryTierSpec(tier: number): JobMasteryTierSpec {
  const safeTier = Math.round(
    clamp(
      tier,
      CIVILIZATION_PROGRESSION_CONFIG.job.minTier,
      CIVILIZATION_PROGRESSION_CONFIG.job.maxTier,
      1,
    ),
  ) as JobMasteryTierNumber;
  return JOB_MASTERY_TIERS[safeTier - 1];
}

export function getJobBranchTree(branchId: JobBranchId): readonly JobRoleNode[] {
  const safeBranch = isJobBranchId(branchId) ? branchId : 'nature_food';
  return JOB_BRANCH_SPECS[safeBranch].roles;
}

export function resolveAvailableJobRoles(
  branchId: JobBranchId,
  masteryTier: number,
  unlockedEra = 6,
): JobRoleNode[] {
  const safeTier = Math.round(
    clamp(
      masteryTier,
      CIVILIZATION_PROGRESSION_CONFIG.job.minTier,
      CIVILIZATION_PROGRESSION_CONFIG.job.maxTier,
      1,
    ),
  );
  const safeEra = Math.round(
    clamp(
      unlockedEra,
      CIVILIZATION_PROGRESSION_CONFIG.tech.minEra,
      CIVILIZATION_PROGRESSION_CONFIG.tech.maxEra,
      1,
    ),
  );
  return getJobBranchTree(branchId).filter(
    (role) => role.minMasteryTier <= safeTier && role.minTechEra <= safeEra,
  );
}

export interface CitizenJobEfficiencyInput {
  jobTier: number;
  skillTierAvg?: number;
  toolFactor?: number;
  moraleFactor?: number;
  biomeMismatchPenalty?: number;
}

/**
 * Computes a bounded, deterministic citizen productivity multiplier from job
 * mastery tier (1–7), average skill mastery tier (1–6), tool factor, morale
 * factor, and optional biome mismatch penalty. Guaranteed finite and positive.
 */
export function calculateCitizenJobEfficiency(input: CitizenJobEfficiencyInput): number {
  const tierSpec = getJobMasteryTierSpec(input?.jobTier ?? 1);
  const safeSkillTierAvg = clamp(
    input?.skillTierAvg ?? 1,
    CIVILIZATION_PROGRESSION_CONFIG.skill.minTier,
    CIVILIZATION_PROGRESSION_CONFIG.skill.maxTier,
    1,
  );
  const safeToolFactor = clamp(
    input?.toolFactor ?? 1,
    CIVILIZATION_PROGRESSION_CONFIG.job.minToolFactor,
    CIVILIZATION_PROGRESSION_CONFIG.job.maxToolFactor,
    1,
  );
  const safeMoraleFactor = clamp(
    input?.moraleFactor ?? 1,
    CIVILIZATION_PROGRESSION_CONFIG.job.minMoraleFactor,
    CIVILIZATION_PROGRESSION_CONFIG.job.maxMoraleFactor,
    1,
  );
  const safeBiomePenalty = clamp(
    input?.biomeMismatchPenalty ?? 0,
    CIVILIZATION_PROGRESSION_CONFIG.race.minBiomeMismatchPenalty,
    CIVILIZATION_PROGRESSION_CONFIG.race.maxBiomeMismatchPenalty,
    0,
  );

  // Skill tier 1 -> 0.85x, Tier 2 -> 0.98x, Tier 3 -> 1.11x, ..., Tier 6 -> 1.50x
  const skillFactor = 0.85 + (safeSkillTierAvg - 1) * 0.13;
  const rawEfficiency =
    tierSpec.efficiencyMultiplier *
    skillFactor *
    safeToolFactor *
    safeMoraleFactor *
    (1 - safeBiomePenalty);

  return roundToThree(
    clamp(
      rawEfficiency,
      CIVILIZATION_PROGRESSION_CONFIG.job.minCitizenEfficiency,
      CIVILIZATION_PROGRESSION_CONFIG.job.maxCitizenEfficiency,
      tierSpec.efficiencyMultiplier,
    ),
  );
}

export interface JobMasteryProgressResult {
  tier: JobMasteryTierNumber;
  titleFa: string;
  xp: number;
  xpToNext: number;
  effectiveXpGained: number;
  tiersGained: number;
  efficiencyMultiplier: number;
  isMaxTier: boolean;
}

/**
 * Deterministically advances a citizen's job mastery XP and tier up to Tier 7
 * (استاد اعظم), applying bounded aptitude scaling and clean XP carry-over.
 */
export function advanceJobMastery(
  tier: number,
  xp: number,
  gainedXp: number,
  aptitude = 1,
): JobMasteryProgressResult {
  let currentTier = Math.round(
    clamp(
      tier,
      CIVILIZATION_PROGRESSION_CONFIG.job.minTier,
      CIVILIZATION_PROGRESSION_CONFIG.job.maxTier,
      1,
    ),
  ) as JobMasteryTierNumber;

  let currentXp = toSafeNonNegativeInt(xp, 0);
  const safeGained = toSafeNonNegativeInt(gainedXp, 0);
  const safeAptitude = clamp(
    aptitude,
    CIVILIZATION_PROGRESSION_CONFIG.job.minAptitude,
    CIVILIZATION_PROGRESSION_CONFIG.job.maxAptitude,
    1,
  );

  if (currentTier >= MAX_JOB_MASTERY_TIER) {
    const maxSpec = getJobMasteryTierSpec(MAX_JOB_MASTERY_TIER);
    return {
      tier: MAX_JOB_MASTERY_TIER,
      titleFa: maxSpec.titleFa,
      xp: 0,
      xpToNext: 0,
      effectiveXpGained: 0,
      tiersGained: 0,
      efficiencyMultiplier: maxSpec.efficiencyMultiplier,
      isMaxTier: true,
    };
  }

  const effectiveXpGained = Math.min(
    Number.MAX_SAFE_INTEGER,
    Math.floor(safeGained * safeAptitude),
  );
  currentXp = Math.min(Number.MAX_SAFE_INTEGER, currentXp + effectiveXpGained);

  let tiersGained = 0;
  while (currentTier < MAX_JOB_MASTERY_TIER) {
    const required = getJobMasteryTierSpec(currentTier).xpRequiredForNext;
    if (required <= 0 || currentXp < required) {
      break;
    }
    currentXp -= required;
    currentTier = (currentTier + 1) as JobMasteryTierNumber;
    tiersGained += 1;
  }

  const finalSpec = getJobMasteryTierSpec(currentTier);
  const isMaxTier = currentTier >= MAX_JOB_MASTERY_TIER;

  return {
    tier: currentTier,
    titleFa: finalSpec.titleFa,
    xp: isMaxTier ? 0 : currentXp,
    xpToNext: isMaxTier ? 0 : finalSpec.xpRequiredForNext,
    effectiveXpGained,
    tiersGained,
    efficiencyMultiplier: finalSpec.efficiencyMultiplier,
    isMaxTier,
  };
}

// ============================================================================
// 2. Race Mechanical Standardization (Scalable to 100+ Races)
// ============================================================================

export type RaceBiomeCompatibility = 'ideal' | 'compatible' | 'harsh' | 'neutral';

export interface RaceMechanicalProfile {
  raceId: string;
  raceName: string;
  category: RaceCategory;
  /** Base economic productivity modifier bounded in [0.85, 1.35]. */
  economyMod: number;
  /** Base combat power modifier bounded in [0.85, 1.35]. */
  combatMod: number;
  /** Base research/wisdom modifier bounded in [0.85, 1.35]. */
  researchMod: number;
  /** Base population growth modifier bounded in [0.85, 1.30]. */
  populationGrowthMod: number;
  /** Base natural lifespan in years bounded in [55, 1200]. */
  lifespanBaseYears: number;
  /** Race's ancestral/ideal CoreBiomeId. */
  preferredBiome: CoreBiomeId;
  /** Active biome evaluated (defaults to preferredBiome when omitted). */
  activeBiome: CoreBiomeId;
  biomeCompatibility: RaceBiomeCompatibility;
  /** Bounded mismatch penalty in [0, 0.25]; 0 on ideal match or omitted biome. */
  biomeMismatchPenalty: number;
  /** Economy modifier after applying biome mismatch penalty. */
  effectiveEconomyMod: number;
  /** Combat modifier after applying biome mismatch penalty. */
  effectiveCombatMod: number;
  /** Research modifier after applying biome mismatch penalty. */
  effectiveResearchMod: number;
  /** Canonical job branches where this race has natural affinity. */
  preferredJobBranches: readonly JobBranchId[];
  summaryFa: string;
}

const RACE_CATEGORY_CYCLE: readonly RaceCategory[] = [
  'فانتزی',
  'اساطیری',
  'علمی-تخیلی',
  'کیهانی',
  'جهش‌یافته',
] as const;

interface CategoryMechanicalBaseline {
  economyBase: number;
  combatBase: number;
  researchBase: number;
  popBase: number;
  lifespanBase: number;
  defaultBiome: CoreBiomeId;
  defaultJobs: readonly JobBranchId[];
}

const CATEGORY_BASELINES: Record<RaceCategory, CategoryMechanicalBaseline> = {
  'فانتزی': {
    economyBase: 1.03,
    combatBase: 1.02,
    researchBase: 1.01,
    popBase: 1.05,
    lifespanBase: 140,
    defaultBiome: 'temperate',
    defaultJobs: ['nature_food', 'industry', 'trade'],
  },
  'اساطیری': {
    economyBase: 1.0,
    combatBase: 1.12,
    researchBase: 1.06,
    popBase: 0.96,
    lifespanBase: 520,
    defaultBiome: 'mountain',
    defaultJobs: ['military', 'hunter_guild', 'governance'],
  },
  'علمی-تخیلی': {
    economyBase: 1.1,
    combatBase: 1.03,
    researchBase: 1.12,
    popBase: 1.0,
    lifespanBase: 260,
    defaultBiome: 'temperate',
    defaultJobs: ['science_edu', 'industry', 'medicine'],
  },
  'کیهانی': {
    economyBase: 1.04,
    combatBase: 1.06,
    researchBase: 1.14,
    popBase: 0.94,
    lifespanBase: 760,
    defaultBiome: 'exotic',
    defaultJobs: ['science_edu', 'arts_media', 'governance'],
  },
  'جهش‌یافته': {
    economyBase: 1.0,
    combatBase: 1.1,
    researchBase: 0.98,
    popBase: 1.08,
    lifespanBase: 115,
    defaultBiome: 'forest',
    defaultJobs: ['hunter_guild', 'military', 'nature_food'],
  },
};

const BIOME_KEYWORD_RULES: readonly { biome: CoreBiomeId; keywords: readonly string[] }[] = [
  {
    biome: 'ocean',
    keywords: ['اقیانوس', 'دریا', 'مرجان', 'دوزیست', 'سیرن', 'آب', 'ocean', 'sea', 'aqua', 'coral'],
  },
  {
    biome: 'volcanic',
    keywords: ['آتشفشان', 'گدازه', 'آتش', 'ققنوس', 'اژدها', 'ماگما', 'volcan', 'lava', 'magma', 'flame'],
  },
  {
    biome: 'polar',
    keywords: ['قطب', 'یخ', 'برف', 'والکیری', 'نورس', 'سرما', 'polar', 'ice', 'frost', 'snow'],
  },
  {
    biome: 'desert',
    keywords: ['بیابان', 'کویر', 'خورشید', 'اهرام', 'شن', 'آنوبیس', 'desert', 'sand', 'arid', 'solar'],
  },
  {
    biome: 'mountain',
    keywords: ['کوه', 'صخره', 'معدن', 'دورف', 'کوتوله', 'ترول', 'تایتان', 'mountain', 'alpine', 'stone'],
  },
  {
    biome: 'forest',
    keywords: ['جنگل', 'پری', 'فیری', 'الف والا', 'قارچ', 'میسلیوم', 'مرداب', 'لیزارد', 'forest', 'wood'],
  },
  {
    biome: 'exotic',
    keywords: [
      'کیهان',
      'کوانتوم',
      'سحابی',
      'اثیر',
      'خلأ',
      'خلاء',
      'افق رویداد',
      'تکینگی',
      'بعد',
      'آرکین',
      'ماتریکس',
      'مدار',
      'سایبر',
      'روح',
      'بلور',
      'رادیواکتیو',
      'سایونیک',
      'exotic',
      'void',
      'astral',
      'quantum',
    ],
  },
  {
    biome: 'temperate',
    keywords: ['انسان', 'دشت', 'هابیت', 'سنتور', 'تپه', 'temperate', 'plains', 'human'],
  },
];

const RELATED_BIOME_PAIRS: ReadonlySet<string> = new Set([
  'temperate:forest',
  'forest:temperate',
  'temperate:ocean',
  'ocean:temperate',
  'temperate:mountain',
  'mountain:temperate',
  'forest:mountain',
  'mountain:forest',
  'mountain:polar',
  'polar:mountain',
  'mountain:volcanic',
  'volcanic:mountain',
  'volcanic:desert',
  'desert:volcanic',
  'desert:temperate',
  'temperate:desert',
  'ocean:polar',
  'polar:ocean',
  'exotic:mountain',
  'mountain:exotic',
  'exotic:ocean',
  'ocean:exotic',
  'exotic:volcanic',
  'volcanic:exotic',
]);

const HARSH_BIOME_PAIRS: ReadonlySet<string> = new Set([
  'ocean:volcanic',
  'volcanic:ocean',
  'ocean:desert',
  'desert:ocean',
  'polar:volcanic',
  'volcanic:polar',
  'polar:desert',
  'desert:polar',
  'forest:volcanic',
  'volcanic:forest',
  'forest:desert',
  'desert:forest',
  'forest:polar',
  'polar:forest',
  'temperate:volcanic',
  'volcanic:temperate',
]);

function findExactRegisteredRace(raceIdOrName?: string | null): RaceDataItem | null {
  if (typeof raceIdOrName !== 'string') return null;
  const trimmed = raceIdOrName.trim();
  if (!trimmed) return null;
  const normalized = normalizeLookupText(trimmed);

  for (const race of ALL_RACES) {
    if (normalizeLookupText(race.id) === normalized) return race;
    if (normalizeLookupText(race.name) === normalized) return race;
  }
  return null;
}

function inferPreferredBiome(
  keyForHash: string,
  textHint: string,
  category: RaceCategory,
  isRegistered: boolean,
): CoreBiomeId {
  const normHint = normalizeLookupText(textHint);
  for (const rule of BIOME_KEYWORD_RULES) {
    for (const kw of rule.keywords) {
      if (normHint.includes(normalizeLookupText(kw))) {
        return rule.biome;
      }
    }
  }
  if (isRegistered) {
    return CATEGORY_BASELINES[category].defaultBiome;
  }
  const idx = deterministicHash(`${keyForHash}::preferred_biome`) % CORE_BIOME_IDS.length;
  return CORE_BIOME_IDS[idx];
}

function computeBiomeMismatch(
  preferredBiome: CoreBiomeId,
  activeBiome: CoreBiomeId,
  hasExplicitBiome: boolean,
  adaptabilityFactor: number,
  hashKey: string,
): { compatibility: RaceBiomeCompatibility; penalty: number } {
  if (!hasExplicitBiome) {
    return { compatibility: 'neutral', penalty: 0 };
  }
  if (preferredBiome === activeBiome) {
    return { compatibility: 'ideal', penalty: 0 };
  }

  const pairKey = `${preferredBiome}:${activeBiome}`;
  const microVariance = hashUnit(hashKey, `biome_var_${pairKey}`) * 0.03;

  let basePenalty = 0.12 + microVariance;
  let compatibility: RaceBiomeCompatibility = 'compatible';

  if (RELATED_BIOME_PAIRS.has(pairKey)) {
    basePenalty = 0.06 + microVariance;
    compatibility = 'compatible';
  } else if (HARSH_BIOME_PAIRS.has(pairKey)) {
    basePenalty = 0.19 + microVariance * 1.4;
    compatibility = 'harsh';
  }

  const adjusted = basePenalty * adaptabilityFactor;
  const clamped = roundToThree(
    clamp(
      adjusted,
      CIVILIZATION_PROGRESSION_CONFIG.race.minBiomeMismatchPenalty,
      CIVILIZATION_PROGRESSION_CONFIG.race.maxBiomeMismatchPenalty,
      0,
    ),
  );
  return { compatibility, penalty: clamped };
}

/**
 * Deterministically standardizes ANY race ID or name (existing `race_1..race_50`,
 * scalable `race_51..race_100+`, or arbitrary custom race identifiers) into a
 * bounded mechanical gameplay profile with biome compatibility and mismatch penalty.
 */
export function deriveRaceMechanicalProfile(
  raceIdOrName?: string | null,
  primaryBiome?: CoreBiomeId | string | null,
): RaceMechanicalProfile {
  const rawInput = typeof raceIdOrName === 'string' ? raceIdOrName.trim() : '';
  const registered = rawInput ? findExactRegisteredRace(rawInput) : ALL_RACES[0];

  let raceId: string;
  let raceName: string;
  let category: RaceCategory;
  let economyMod: number;
  let combatMod: number;
  let researchMod: number;
  let populationGrowthMod: number;
  let lifespanBaseYears: number;
  let textHint: string;

  if (registered) {
    raceId = registered.id;
    raceName = registered.name;
    category = registered.category;
    textHint = `${registered.name} ${registered.description}`;
    const baseline = CATEGORY_BASELINES[category];
    const bonus = resolveRaceBonus(registered.id);
    const bonusDelta = Math.max(0, bonus.multiplier - 1);

    // Deterministic micro-offsets so even races in the same category feel distinct
    const econJitter = (hashUnit(raceId, 'econ') - 0.5) * 0.08;
    const combatJitter = (hashUnit(raceId, 'combat') - 0.5) * 0.08;
    const researchJitter = (hashUnit(raceId, 'research') - 0.5) * 0.08;
    const popJitter = (hashUnit(raceId, 'pop') - 0.5) * 0.06;

    economyMod =
      baseline.economyBase +
      econJitter +
      (bonus.targetResource === 'energy' ? bonusDelta * 0.85 : bonus.targetResource === 'population' ? bonusDelta * 0.25 : 0);
    combatMod =
      baseline.combatBase +
      combatJitter +
      (bonus.targetResource === 'power' ? bonusDelta * 0.9 : 0);
    researchMod =
      baseline.researchBase +
      researchJitter +
      (bonus.targetResource === 'wisdom' ? bonusDelta * 0.9 : 0);
    populationGrowthMod =
      baseline.popBase +
      popJitter +
      (bonus.targetResource === 'population' ? bonusDelta * 0.85 : 0);

    const lifespanSpread = hashUnit(raceId, 'lifespan');
    lifespanBaseYears = Math.round(baseline.lifespanBase * (0.7 + lifespanSpread * 0.65));

    // Special lore-faithful touch for iconic races
    if (registered.id === 'race_1') {
      lifespanBaseYears = 80;
    } else if (registered.name.includes('جاویدان') || registered.description.includes('جاویدان') || registered.description.includes('جاودان')) {
      lifespanBaseYears = Math.max(lifespanBaseYears, 650);
    }
  } else {
    // Scalable deterministic derivation for race_51..race_100 and any custom race
    const normalizedKey = normalizeLookupText(rawInput);
    raceId = /^race_\d+$/i.test(rawInput) ? rawInput.toLowerCase() : `race_custom_${deterministicHash(normalizedKey).toString(16)}`;
    raceName = rawInput;
    textHint = rawInput;

    const numMatch = /^race_(\d+)$/i.exec(rawInput);
    const categoryIdx = numMatch
      ? Math.floor((Math.max(1, parseInt(numMatch[1], 10)) - 1) / 10) % RACE_CATEGORY_CYCLE.length
      : deterministicHash(`${normalizedKey}::category`) % RACE_CATEGORY_CYCLE.length;
    category = RACE_CATEGORY_CYCLE[categoryIdx];

    const baseline = CATEGORY_BASELINES[category];
    const uEcon = hashUnit(normalizedKey, 'econ');
    const uCombat = hashUnit(normalizedKey, 'combat');
    const uResearch = hashUnit(normalizedKey, 'research');
    const uPop = hashUnit(normalizedKey, 'pop');
    const uLife = hashUnit(normalizedKey, 'lifespan');

    // Create a clear specialization axis so every generated race has an identity
    const specialtyAxis = deterministicHash(`${normalizedKey}::specialty`) % 4;
    economyMod = baseline.economyBase + (uEcon - 0.45) * 0.2 + (specialtyAxis === 0 ? 0.12 : 0);
    combatMod = baseline.combatBase + (uCombat - 0.45) * 0.2 + (specialtyAxis === 1 ? 0.12 : 0);
    researchMod = baseline.researchBase + (uResearch - 0.45) * 0.2 + (specialtyAxis === 2 ? 0.12 : 0);
    populationGrowthMod = baseline.popBase + (uPop - 0.45) * 0.16 + (specialtyAxis === 3 ? 0.1 : 0);
    lifespanBaseYears = Math.round(baseline.lifespanBase * (0.65 + uLife * 0.75));
  }

  economyMod = roundToThree(
    clamp(
      economyMod,
      CIVILIZATION_PROGRESSION_CONFIG.race.minMod,
      CIVILIZATION_PROGRESSION_CONFIG.race.maxMod,
      1,
    ),
  );
  combatMod = roundToThree(
    clamp(
      combatMod,
      CIVILIZATION_PROGRESSION_CONFIG.race.minMod,
      CIVILIZATION_PROGRESSION_CONFIG.race.maxMod,
      1,
    ),
  );
  researchMod = roundToThree(
    clamp(
      researchMod,
      CIVILIZATION_PROGRESSION_CONFIG.race.minMod,
      CIVILIZATION_PROGRESSION_CONFIG.race.maxMod,
      1,
    ),
  );
  populationGrowthMod = roundToThree(clamp(populationGrowthMod, 0.85, 1.3, 1));
  lifespanBaseYears = Math.round(
    clamp(
      lifespanBaseYears,
      CIVILIZATION_PROGRESSION_CONFIG.race.minLifespanYears,
      CIVILIZATION_PROGRESSION_CONFIG.race.maxLifespanYears,
      90,
    ),
  );

  const preferredBiome = inferPreferredBiome(raceId, textHint, category, Boolean(registered));
  const parsedPrimaryBiome = normalizeCoreBiomeId(primaryBiome ?? undefined);
  const hasExplicitBiome = parsedPrimaryBiome !== null;
  const activeBiome = parsedPrimaryBiome ?? preferredBiome;

  // Humans (race_1) and adaptable races suffer lower biome mismatch penalties
  const adaptabilityFactor = raceId === 'race_1' ? 0.6 : category === 'کیهانی' ? 0.8 : 1.0;
  const { compatibility, penalty } = computeBiomeMismatch(
    preferredBiome,
    activeBiome,
    hasExplicitBiome,
    adaptabilityFactor,
    raceId,
  );

  const effectiveEconomyMod = roundToThree(
    clamp(
      economyMod * (1 - penalty),
      CIVILIZATION_PROGRESSION_CONFIG.race.minEffectiveMod,
      CIVILIZATION_PROGRESSION_CONFIG.race.maxEffectiveMod,
      economyMod,
    ),
  );
  const effectiveCombatMod = roundToThree(
    clamp(
      combatMod * (1 - penalty * 0.65),
      CIVILIZATION_PROGRESSION_CONFIG.race.minEffectiveMod,
      CIVILIZATION_PROGRESSION_CONFIG.race.maxEffectiveMod,
      combatMod,
    ),
  );
  const effectiveResearchMod = roundToThree(
    clamp(
      researchMod * (1 - penalty * 0.5),
      CIVILIZATION_PROGRESSION_CONFIG.race.minEffectiveMod,
      CIVILIZATION_PROGRESSION_CONFIG.race.maxEffectiveMod,
      researchMod,
    ),
  );

  const preferredJobBranches = derivePreferredJobBranches(
    category,
    economyMod,
    combatMod,
    researchMod,
    preferredBiome,
  );

  const biomeNoteFa =
    compatibility === 'ideal'
      ? `سازگاری کامل با اقلیم ${CORE_BIOME_LABELS_FA[activeBiome]}`
      : compatibility === 'harsh'
        ? `ناسازگاری شدید با اقلیم ${CORE_BIOME_LABELS_FA[activeBiome]} (−${Math.round(penalty * 100).toLocaleString('fa-IR')}٪)`
        : compatibility === 'compatible'
          ? `سازگاری نسبی با اقلیم ${CORE_BIOME_LABELS_FA[activeBiome]} (−${Math.round(penalty * 100).toLocaleString('fa-IR')}٪)`
          : `اقلیم مطلوب: ${CORE_BIOME_LABELS_FA[preferredBiome]}`;

  return {
    raceId,
    raceName,
    category,
    economyMod,
    combatMod,
    researchMod,
    populationGrowthMod,
    lifespanBaseYears,
    preferredBiome,
    activeBiome,
    biomeCompatibility: compatibility,
    biomeMismatchPenalty: penalty,
    effectiveEconomyMod,
    effectiveCombatMod,
    effectiveResearchMod,
    preferredJobBranches,
    summaryFa: `${raceName} (${category}) · ${biomeNoteFa}`,
  };
}

function derivePreferredJobBranches(
  category: RaceCategory,
  economyMod: number,
  combatMod: number,
  researchMod: number,
  preferredBiome: CoreBiomeId,
): readonly JobBranchId[] {
  const picked: JobBranchId[] = [];
  const pushUnique = (branch: JobBranchId) => {
    if (!picked.includes(branch)) picked.push(branch);
  };

  if (combatMod >= economyMod && combatMod >= researchMod) {
    pushUnique('military');
    pushUnique('hunter_guild');
  } else if (researchMod >= economyMod && researchMod >= combatMod) {
    pushUnique('science_edu');
    pushUnique('medicine');
  } else {
    pushUnique('industry');
    pushUnique('trade');
  }

  if (preferredBiome === 'mountain' || preferredBiome === 'volcanic') {
    pushUnique('mining_water');
  } else if (preferredBiome === 'forest' || preferredBiome === 'temperate' || preferredBiome === 'ocean') {
    pushUnique('nature_food');
  }

  for (const fallback of CATEGORY_BASELINES[category].defaultJobs) {
    if (picked.length >= 3) break;
    pushUnique(fallback);
  }

  return picked.slice(0, 3);
}

// ============================================================================
// 3. Hunter Ranks (F–S) & 6 Skill Mastery Tiers (TK-28, TK-29, TK-19)
// ============================================================================

export type HunterRank = 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S';

export const HUNTER_RANKS: readonly HunterRank[] = [
  'F',
  'E',
  'D',
  'C',
  'B',
  'A',
  'S',
] as const;

export type HunterWealthTier =
  | 'subsistence'
  | 'modest'
  | 'comfortable'
  | 'prosperous'
  | 'affluent'
  | 'elite'
  | 'legendary';

export interface HunterRankSpec {
  rank: HunterRank;
  order: number;
  titleFa: string;
  shortTitleFa: string;
  minPowerScore: number;
  minHuntsCompleted: number;
  wealthTier: HunterWealthTier;
  wealthTierLabelFa: string;
  /** Bounded gold/loot multiplier in [0.7, 5.5]. */
  wealthMultiplier: number;
  /** Bounded per-expedition mortality risk in [0.01, 0.35]. */
  mortalityRisk: number;
  /** Only Rank S hunters qualify for Hero Awakening (TK-28). */
  heroAwakeningEligible: boolean;
  /** Base awakening probability upon clearing an apex hunt (0 for F–A, >0 for S). */
  awakeningChanceBase: number;
}

export const HUNTER_RANK_SPECS: Record<HunterRank, HunterRankSpec> = {
  F: {
    rank: 'F',
    order: 1,
    titleFa: 'شکارچی رده F (تازه‌کار)',
    shortTitleFa: 'رده F',
    minPowerScore: 0,
    minHuntsCompleted: 0,
    wealthTier: 'subsistence',
    wealthTierLabelFa: 'معیشتی',
    wealthMultiplier: 0.75,
    mortalityRisk: 0.03,
    heroAwakeningEligible: false,
    awakeningChanceBase: 0,
  },
  E: {
    rank: 'E',
    order: 2,
    titleFa: 'شکارچی رده E (ردیاب)',
    shortTitleFa: 'رده E',
    minPowerScore: 120,
    minHuntsCompleted: 3,
    wealthTier: 'modest',
    wealthTierLabelFa: 'معمولی',
    wealthMultiplier: 1.0,
    mortalityRisk: 0.05,
    heroAwakeningEligible: false,
    awakeningChanceBase: 0,
  },
  D: {
    rank: 'D',
    order: 3,
    titleFa: 'شکارچی رده D (آزموده)',
    shortTitleFa: 'رده D',
    minPowerScore: 320,
    minHuntsCompleted: 8,
    wealthTier: 'comfortable',
    wealthTierLabelFa: 'مرفه',
    wealthMultiplier: 1.4,
    mortalityRisk: 0.08,
    heroAwakeningEligible: false,
    awakeningChanceBase: 0,
  },
  C: {
    rank: 'C',
    order: 4,
    titleFa: 'شکارچی رده C (ماهر)',
    shortTitleFa: 'رده C',
    minPowerScore: 700,
    minHuntsCompleted: 18,
    wealthTier: 'prosperous',
    wealthTierLabelFa: 'ثروتمند',
    wealthMultiplier: 1.95,
    mortalityRisk: 0.12,
    heroAwakeningEligible: false,
    awakeningChanceBase: 0,
  },
  B: {
    rank: 'B',
    order: 5,
    titleFa: 'شکارچی رده B (نخبه)',
    shortTitleFa: 'رده B',
    minPowerScore: 1500,
    minHuntsCompleted: 35,
    wealthTier: 'affluent',
    wealthTierLabelFa: 'اشرافی',
    wealthMultiplier: 2.75,
    mortalityRisk: 0.16,
    heroAwakeningEligible: false,
    awakeningChanceBase: 0,
  },
  A: {
    rank: 'A',
    order: 6,
    titleFa: 'شکارچی رده A (استاد شکار)',
    shortTitleFa: 'رده A',
    minPowerScore: 3200,
    minHuntsCompleted: 65,
    wealthTier: 'elite',
    wealthTierLabelFa: 'برگزیده',
    wealthMultiplier: 3.9,
    mortalityRisk: 0.21,
    heroAwakeningEligible: false,
    awakeningChanceBase: 0,
  },
  S: {
    rank: 'S',
    order: 7,
    titleFa: 'شکارچی رده S (اسطوره‌ای)',
    shortTitleFa: 'رده S',
    minPowerScore: 6500,
    minHuntsCompleted: 110,
    wealthTier: 'legendary',
    wealthTierLabelFa: 'افسانه‌ای',
    wealthMultiplier: 5.2,
    mortalityRisk: 0.26,
    heroAwakeningEligible: true,
    awakeningChanceBase: 0.28,
  },
};

export function isHunterRank(value: unknown): value is HunterRank {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(HUNTER_RANK_SPECS, value)
  );
}

export function getHunterRankSpec(rank?: HunterRank | string | null): HunterRankSpec {
  if (typeof rank === 'string') {
    const upper = rank.trim().toUpperCase();
    if (isHunterRank(upper)) {
      return HUNTER_RANK_SPECS[upper];
    }
  }
  return HUNTER_RANK_SPECS.F;
}

export interface HunterRankEvaluationInput {
  powerScore: number;
  huntsCompleted?: number;
  jobTier?: number;
  skillTierAvg?: number;
}

export interface HunterRankEvaluation {
  rank: HunterRank;
  spec: HunterRankSpec;
  nextRank: HunterRankSpec | null;
  effectivePowerScore: number;
  huntsCompleted: number;
  heroAwakeningEligible: boolean;
  progressToNextPercent: number;
}

/**
 * Deterministically evaluates a hunter's canonical rank (`F`–`S`) from combat
 * power score, completed hunts, job mastery tier, and skill mastery average.
 */
export function evaluateHunterRank(input: HunterRankEvaluationInput): HunterRankEvaluation {
  const basePower = toSafeNonNegativeInt(input?.powerScore, 0);
  const huntsCompleted = toSafeNonNegativeInt(input?.huntsCompleted, 0);
  const jobSpec = getJobMasteryTierSpec(input?.jobTier ?? 1);
  const skillAvg = clamp(
    input?.skillTierAvg ?? 1,
    CIVILIZATION_PROGRESSION_CONFIG.skill.minTier,
    CIVILIZATION_PROGRESSION_CONFIG.skill.maxTier,
    1,
  );

  // Job mastery & skill mastery grant a bounded tactical edge to effective power
  const masteryFactor = 1 + (jobSpec.tier - 1) * 0.05 + (skillAvg - 1) * 0.06;
  const effectivePowerScore = Math.round(basePower * masteryFactor);

  let resolved: HunterRankSpec = HUNTER_RANK_SPECS.F;
  for (const rankId of HUNTER_RANKS) {
    const candidate = HUNTER_RANK_SPECS[rankId];
    if (
      effectivePowerScore >= candidate.minPowerScore &&
      huntsCompleted >= candidate.minHuntsCompleted
    ) {
      resolved = candidate;
    } else {
      break;
    }
  }

  const nextRankIndex = resolved.order; // 1-based order matches next index in 0-based HUNTER_RANKS
  const nextRank =
    nextRankIndex < HUNTER_RANKS.length
      ? HUNTER_RANK_SPECS[HUNTER_RANKS[nextRankIndex]]
      : null;

  let progressToNextPercent = 100;
  if (nextRank) {
    const powerSpan = Math.max(1, nextRank.minPowerScore - resolved.minPowerScore);
    const huntsSpan = Math.max(1, nextRank.minHuntsCompleted - resolved.minHuntsCompleted);
    const powerRatio = clamp(
      (effectivePowerScore - resolved.minPowerScore) / powerSpan,
      0,
      1,
      0,
    );
    const huntsRatio = clamp(
      (huntsCompleted - resolved.minHuntsCompleted) / huntsSpan,
      0,
      1,
      0,
    );
    progressToNextPercent = Math.round(((powerRatio + huntsRatio) / 2) * 100);
  }

  return {
    rank: resolved.rank,
    spec: resolved,
    nextRank,
    effectivePowerScore,
    huntsCompleted,
    heroAwakeningEligible: resolved.heroAwakeningEligible,
    progressToNextPercent,
  };
}

export interface HeroAwakeningEligibilityResult {
  eligible: boolean;
  rank: HunterRank;
  awakeningChance: number;
  reasonFa: string;
}

/**
 * Evaluates whether a hunter is eligible to awaken as a Hero (strictly Rank S),
 * returning a bounded awakening probability in [0, 0.85] and Persian explanation.
 */
export function evaluateHunterHeroAwakening(
  rank: HunterRank | string | null | undefined,
  skillTierAvg = 1,
  hasApexBeastKill = false,
): HeroAwakeningEligibilityResult {
  const spec = getHunterRankSpec(rank);
  if (!spec.heroAwakeningEligible) {
    return {
      eligible: false,
      rank: spec.rank,
      awakeningChance: 0,
      reasonFa: `بیداری قهرمانی تنها برای شکارچیان رده S مجاز است (رده فعلی: ${spec.rank}).`,
    };
  }

  const safeSkillAvg = clamp(
    skillTierAvg,
    CIVILIZATION_PROGRESSION_CONFIG.skill.minTier,
    CIVILIZATION_PROGRESSION_CONFIG.skill.maxTier,
    1,
  );
  const skillBoost = (safeSkillAvg - 1) * 0.06;
  const apexBoost = hasApexBeastKill ? 0.18 : 0;
  const awakeningChance = roundToThree(
    clamp(
      spec.awakeningChanceBase + skillBoost + apexBoost,
      0,
      CIVILIZATION_PROGRESSION_CONFIG.hunter.maxAwakeningChance,
      spec.awakeningChanceBase,
    ),
  );

  return {
    eligible: true,
    rank: spec.rank,
    awakeningChance,
    reasonFa: 'شکارچی رده S واجد شرایط بیداری قهرمانی و پیوستن به تالار قهرمانان است.',
  };
}

// ============================================================================
// 4. 6 Skill Mastery Tiers (TK-29, TK-19 Lineage Inheritance)
// ============================================================================

export type SkillMasteryTierNumber = 1 | 2 | 3 | 4 | 5 | 6;

export const MIN_SKILL_MASTERY_TIER: SkillMasteryTierNumber = 1;
export const MAX_SKILL_MASTERY_TIER: SkillMasteryTierNumber = 6;

export interface SkillMasteryTierSpec {
  tier: SkillMasteryTierNumber;
  titleFa: string;
  titleEn: string;
  /** Additive combat/craft power bonus (e.g. 0.05 = +5%, up to 0.95 = +95%). */
  powerBonus: number;
  /** TK-19 base bloodline/lineage inheritance probability in [0.05, 0.78]. */
  inheritanceChance: number;
  /** XP required to advance to the next skill tier (0 at Tier 6). */
  xpRequiredForNext: number;
}

export const SKILL_MASTERY_TIERS: readonly SkillMasteryTierSpec[] = [
  {
    tier: 1,
    titleFa: 'مقدماتی',
    titleEn: 'Basic',
    powerBonus: 0.05,
    inheritanceChance: 0.05,
    xpRequiredForNext: 80,
  },
  {
    tier: 2,
    titleFa: 'متوسط',
    titleEn: 'Intermediate',
    powerBonus: 0.14,
    inheritanceChance: 0.12,
    xpRequiredForNext: 180,
  },
  {
    tier: 3,
    titleFa: 'پیشرفته',
    titleEn: 'Advanced',
    powerBonus: 0.26,
    inheritanceChance: 0.22,
    xpRequiredForNext: 340,
  },
  {
    tier: 4,
    titleFa: 'استادی',
    titleEn: 'Master',
    powerBonus: 0.42,
    inheritanceChance: 0.36,
    xpRequiredForNext: 620,
  },
  {
    tier: 5,
    titleFa: 'اسطوره‌ای',
    titleEn: 'Mythic',
    powerBonus: 0.65,
    inheritanceChance: 0.55,
    xpRequiredForNext: 1100,
  },
  {
    tier: 6,
    titleFa: 'متعالی',
    titleEn: 'Transcendent',
    powerBonus: 0.95,
    inheritanceChance: 0.78,
    xpRequiredForNext: 0,
  },
] as const;

export function getSkillMasteryTierSpec(tier: number): SkillMasteryTierSpec {
  const safeTier = Math.round(
    clamp(
      tier,
      CIVILIZATION_PROGRESSION_CONFIG.skill.minTier,
      CIVILIZATION_PROGRESSION_CONFIG.skill.maxTier,
      1,
    ),
  ) as SkillMasteryTierNumber;
  return SKILL_MASTERY_TIERS[safeTier - 1];
}

export interface SkillMasteryProgressResult {
  tier: SkillMasteryTierNumber;
  titleFa: string;
  xp: number;
  xpToNext: number;
  effectiveXpGained: number;
  tiersGained: number;
  powerBonus: number;
  inheritanceChance: number;
  isMaxTier: boolean;
}

/**
 * Deterministically advances a skill's mastery XP and tier up to Tier 6 (متعالی).
 */
export function advanceSkillMastery(
  tier: number,
  xp: number,
  gainedXp: number,
  aptitude = 1,
): SkillMasteryProgressResult {
  let currentTier = Math.round(
    clamp(
      tier,
      CIVILIZATION_PROGRESSION_CONFIG.skill.minTier,
      CIVILIZATION_PROGRESSION_CONFIG.skill.maxTier,
      1,
    ),
  ) as SkillMasteryTierNumber;

  let currentXp = toSafeNonNegativeInt(xp, 0);
  const safeGained = toSafeNonNegativeInt(gainedXp, 0);
  const safeAptitude = clamp(
    aptitude,
    CIVILIZATION_PROGRESSION_CONFIG.job.minAptitude,
    CIVILIZATION_PROGRESSION_CONFIG.job.maxAptitude,
    1,
  );

  if (currentTier >= MAX_SKILL_MASTERY_TIER) {
    const maxSpec = getSkillMasteryTierSpec(MAX_SKILL_MASTERY_TIER);
    return {
      tier: MAX_SKILL_MASTERY_TIER,
      titleFa: maxSpec.titleFa,
      xp: 0,
      xpToNext: 0,
      effectiveXpGained: 0,
      tiersGained: 0,
      powerBonus: maxSpec.powerBonus,
      inheritanceChance: maxSpec.inheritanceChance,
      isMaxTier: true,
    };
  }

  const effectiveXpGained = Math.min(
    Number.MAX_SAFE_INTEGER,
    Math.floor(safeGained * safeAptitude),
  );
  currentXp = Math.min(Number.MAX_SAFE_INTEGER, currentXp + effectiveXpGained);

  let tiersGained = 0;
  while (currentTier < MAX_SKILL_MASTERY_TIER) {
    const required = getSkillMasteryTierSpec(currentTier).xpRequiredForNext;
    if (required <= 0 || currentXp < required) {
      break;
    }
    currentXp -= required;
    currentTier = (currentTier + 1) as SkillMasteryTierNumber;
    tiersGained += 1;
  }

  const finalSpec = getSkillMasteryTierSpec(currentTier);
  const isMaxTier = currentTier >= MAX_SKILL_MASTERY_TIER;

  return {
    tier: currentTier,
    titleFa: finalSpec.titleFa,
    xp: isMaxTier ? 0 : currentXp,
    xpToNext: isMaxTier ? 0 : finalSpec.xpRequiredForNext,
    effectiveXpGained,
    tiersGained,
    powerBonus: finalSpec.powerBonus,
    inheritanceChance: finalSpec.inheritanceChance,
    isMaxTier,
  };
}

/**
 * TK-19 deterministic skill inheritance probability calculator for offspring/heirs.
 * Strictly bounded within [0.05, 0.95].
 */
export function calculateSkillInheritanceChance(
  parentSkillTier: number,
  lineageAffinity = 1,
  hasActiveMentor = false,
): number {
  const spec = getSkillMasteryTierSpec(parentSkillTier);
  const safeAffinity = clamp(lineageAffinity, 0.6, 1.5, 1);
  const mentorBonus = hasActiveMentor ? 0.08 : 0;
  const raw = spec.inheritanceChance * safeAffinity + mentorBonus;
  return roundToThree(
    clamp(
      raw,
      CIVILIZATION_PROGRESSION_CONFIG.skill.minInheritanceChance,
      CIVILIZATION_PROGRESSION_CONFIG.skill.maxInheritanceChance,
      spec.inheritanceChance,
    ),
  );
}

// ============================================================================
// 5. Civilization Tech Tree Engine (5 Domains × 6 Eras DAG)
// ============================================================================

export type TechBranchId =
  | 'agriculture_ecology'
  | 'industry_craft'
  | 'science_arcane'
  | 'military_defense'
  | 'governance_trade';

export const TECH_BRANCH_IDS: readonly TechBranchId[] = [
  'agriculture_ecology',
  'industry_craft',
  'science_arcane',
  'military_defense',
  'governance_trade',
] as const;

export const TECH_BRANCH_LABELS_FA: Record<TechBranchId, string> = {
  agriculture_ecology: 'کشاورزی و زیست‌بوم',
  industry_craft: 'صنعت و ابزارسازی',
  science_arcane: 'علم و قوانین هستی',
  military_defense: 'نظامی و انجمن شکار',
  governance_trade: 'حکمرانی و تجارت',
};

export interface TechNodeEffects {
  economyBonus?: number;
  combatBonus?: number;
  researchBonus?: number;
  foodBonus?: number;
  toolFactorBonus?: number;
  unlocksJobBranches?: readonly JobBranchId[];
  unlocksHunterRankCap?: HunterRank;
}

export interface TechNode {
  id: string;
  nameFa: string;
  descriptionFa: string;
  branch: TechBranchId;
  era: TechEraNumber;
  prerequisites: readonly string[];
  researchCost: number;
  effects: TechNodeEffects;
}

export const TECH_TREE_NODES: readonly TechNode[] = [
  // Era 1 — Primordial Foundations
  {
    id: 'tech_stone_tools',
    nameFa: 'ابزارهای سنگی و آتش',
    descriptionFa: 'ساخت نخستین ابزارهای کارآمد برای استخراج و تولید پایه.',
    branch: 'industry_craft',
    era: 1,
    prerequisites: [],
    researchCost: 40,
    effects: { economyBonus: 0.05, toolFactorBonus: 0.08, unlocksJobBranches: ['industry', 'mining_water'] },
  },
  {
    id: 'tech_domestication',
    nameFa: 'اهلی‌سازی و کشاورزی اولیه',
    descriptionFa: 'تأمین پایدار غذا از طریق کشت بومی و پرورش دام‌های سازگار با اقلیم.',
    branch: 'agriculture_ecology',
    era: 1,
    prerequisites: [],
    researchCost: 40,
    effects: { foodBonus: 0.08, unlocksJobBranches: ['nature_food'] },
  },
  {
    id: 'tech_tribal_spears',
    nameFa: 'نیزه‌سازی و ردیابی شکار',
    descriptionFa: 'سازمان‌دهی نخستین گروه‌های نگهبانی و شکارچیان مرزی.',
    branch: 'military_defense',
    era: 1,
    prerequisites: [],
    researchCost: 45,
    effects: { combatBonus: 0.06, unlocksJobBranches: ['military', 'hunter_guild'], unlocksHunterRankCap: 'E' },
  },
  {
    id: 'tech_oral_tradition',
    nameFa: 'سنت شفاهی و شورای ریش‌سفیدان',
    descriptionFa: 'انتقال تجربه نسل‌ها و ایجاد نظم پایه در سکونتگاه.',
    branch: 'governance_trade',
    era: 1,
    prerequisites: [],
    researchCost: 45,
    effects: { researchBonus: 0.05, economyBonus: 0.04, unlocksJobBranches: ['governance', 'arts_media'] },
  },

  // Era 2 — Agrarian & Bronze Age
  {
    id: 'tech_irrigation_canals',
    nameFa: 'قنات و شبکه‌های آبیاری',
    descriptionFa: 'هدایت آب‌های زیرزمینی و افزایش چشمگیر حاصلخیزی مزارع.',
    branch: 'agriculture_ecology',
    era: 2,
    prerequisites: ['tech_domestication', 'tech_stone_tools'],
    researchCost: 110,
    effects: { foodBonus: 0.12, economyBonus: 0.05 },
  },
  {
    id: 'tech_bronze_metallurgy',
    nameFa: 'ذوب فلز و ابزارهای مفرغی',
    descriptionFa: 'ارتقای ابزارهای کارگاهی و جنگ‌افزارها با آلیاژهای مقاوم.',
    branch: 'industry_craft',
    era: 2,
    prerequisites: ['tech_stone_tools'],
    researchCost: 120,
    effects: { economyBonus: 0.08, combatBonus: 0.05, toolFactorBonus: 0.14 },
  },
  {
    id: 'tech_writing_archives',
    nameFa: 'خط، کتیبه و دارالکتابه',
    descriptionFa: 'ثبت نظام‌مند دانش، دستورهای پزشکی و نقشه زیست‌بوم‌ها.',
    branch: 'science_arcane',
    era: 2,
    prerequisites: ['tech_oral_tradition'],
    researchCost: 120,
    effects: { researchBonus: 0.12, unlocksJobBranches: ['science_edu', 'medicine'] },
  },
  {
    id: 'tech_currency_guilds',
    nameFa: 'سکه، بازار و اصناف بازرگانی',
    descriptionFa: 'استانداردسازی مبادلات و تأسیس شبکه‌های تجاری میان شهرها.',
    branch: 'governance_trade',
    era: 2,
    prerequisites: ['tech_oral_tradition'],
    researchCost: 115,
    effects: { economyBonus: 0.1, unlocksJobBranches: ['trade'] },
  },
  {
    id: 'tech_hunter_charter',
    nameFa: 'منشور انجمن شکارچیان',
    descriptionFa: 'رتبه‌بندی رسمی شکارچیان و اعزام گروه‌های متخصص به زیست‌بوم‌های خشن.',
    branch: 'military_defense',
    era: 2,
    prerequisites: ['tech_tribal_spears', 'tech_bronze_metallurgy'],
    researchCost: 140,
    effects: { combatBonus: 0.09, economyBonus: 0.04, unlocksHunterRankCap: 'C' },
  },

  // Era 3 — Classical & Iron Mastery
  {
    id: 'tech_steel_forging',
    nameFa: 'فولادسازی و کوره‌های دمنده',
    descriptionFa: 'تولید ابزارهای دقیق، زره‌های سنگین و سازه‌های مستحکم شهری.',
    branch: 'industry_craft',
    era: 3,
    prerequisites: ['tech_bronze_metallurgy'],
    researchCost: 260,
    effects: { economyBonus: 0.1, combatBonus: 0.08, toolFactorBonus: 0.18 },
  },
  {
    id: 'tech_herbal_alchemy',
    nameFa: 'پزشکی جامع و کیمیاگری',
    descriptionFa: 'کاهش تلفات بیماری و بهبود بهداشت و نرخ بقای شهروندان.',
    branch: 'science_arcane',
    era: 3,
    prerequisites: ['tech_writing_archives', 'tech_irrigation_canals'],
    researchCost: 270,
    effects: { researchBonus: 0.1, foodBonus: 0.08 },
  },
  {
    id: 'tech_civic_codex',
    nameFa: 'قانون مدون و دیوان‌سالاری',
    descriptionFa: 'یکپارچه‌سازی نظام مالیاتی، قضاوت و آموزش رسمی اصناف.',
    branch: 'governance_trade',
    era: 3,
    prerequisites: ['tech_currency_guilds', 'tech_writing_archives'],
    researchCost: 260,
    effects: { economyBonus: 0.1, researchBonus: 0.06 },
  },
  {
    id: 'tech_tactical_formations',
    nameFa: 'آرایش‌های تاکتیکی و استحکامات',
    descriptionFa: 'آموزش سپاه منظم و هماهنگی ارتش با شکارچیان نخبه.',
    branch: 'military_defense',
    era: 3,
    prerequisites: ['tech_hunter_charter', 'tech_steel_forging'],
    researchCost: 290,
    effects: { combatBonus: 0.14, unlocksHunterRankCap: 'B' },
  },

  // Era 4 — Industrial & Arcane Synthesis
  {
    id: 'tech_mechanized_workshops',
    nameFa: 'کارگاه‌های مکانیکی و انرژی بخار',
    descriptionFa: 'اتوماسیون تولید ابزار و جهش بهره‌وری نیروی کار صنعتی.',
    branch: 'industry_craft',
    era: 4,
    prerequisites: ['tech_steel_forging'],
    researchCost: 560,
    effects: { economyBonus: 0.14, toolFactorBonus: 0.22 },
  },
  {
    id: 'tech_planetary_academies',
    nameFa: 'آکادمی‌های قاره‌ای و پژوهش دائو',
    descriptionFa: 'ترکیب روش علمی با ادراک قوانین هستی برای تسریع کشفیات.',
    branch: 'science_arcane',
    era: 4,
    prerequisites: ['tech_herbal_alchemy', 'tech_civic_codex'],
    researchCost: 580,
    effects: { researchBonus: 0.18 },
  },
  {
    id: 'tech_ecological_engineering',
    nameFa: 'مهندسی زیست‌بوم و گلخانه‌های اقلیمی',
    descriptionFa: 'تولید غذای پایدار حتی در اقلیم‌های سخت بیابانی و قطبی.',
    branch: 'agriculture_ecology',
    era: 4,
    prerequisites: ['tech_irrigation_canals', 'tech_mechanized_workshops'],
    researchCost: 540,
    effects: { foodBonus: 0.18, economyBonus: 0.06 },
  },
  {
    id: 'tech_awakened_arsenal',
    nameFa: 'زرادخانه بیدارشده و شکار رده A',
    descriptionFa: 'ساخت سلاح‌های آغشته به انرژی منشأ برای رویارویی با وحوش عظیم.',
    branch: 'military_defense',
    era: 4,
    prerequisites: ['tech_tactical_formations', 'tech_mechanized_workshops'],
    researchCost: 620,
    effects: { combatBonus: 0.18, unlocksHunterRankCap: 'A' },
  },

  // Era 5 — Orbital & Quantum Dominion
  {
    id: 'tech_quantum_synthesis',
    nameFa: 'سنتز کوانتومی و شبکه عصبی',
    descriptionFa: 'پردازش ابری دانش سیاره‌ای و ابزارهای هوشمند خودتنظیم.',
    branch: 'science_arcane',
    era: 5,
    prerequisites: ['tech_planetary_academies', 'tech_mechanized_workshops'],
    researchCost: 1200,
    effects: { researchBonus: 0.22, economyBonus: 0.1, toolFactorBonus: 0.22 },
  },
  {
    id: 'tech_orbital_logistics',
    nameFa: 'لجستیک مداری و تجارت سیاره‌ای',
    descriptionFa: 'شبکه حمل‌ونقل فرااقلیمی و پیوند اقتصادی سراسر قاره‌ها و مستعمرات.',
    branch: 'governance_trade',
    era: 5,
    prerequisites: ['tech_civic_codex', 'tech_ecological_engineering'],
    researchCost: 1150,
    effects: { economyBonus: 0.18, foodBonus: 0.12 },
  },
  {
    id: 'tech_apex_hunter_sanctum',
    nameFa: 'محفل شکارچیان رده S و بیداری قهرمان',
    descriptionFa: 'آیین و فناوری رسمی برای پرورش شکارچیان اسطوره‌ای و بیداری قهرمانان.',
    branch: 'military_defense',
    era: 5,
    prerequisites: ['tech_awakened_arsenal', 'tech_planetary_academies'],
    researchCost: 1300,
    effects: { combatBonus: 0.22, unlocksHunterRankCap: 'S' },
  },

  // Era 6 — Ascended Civilization
  {
    id: 'tech_ascended_synthesis',
    nameFa: 'هم‌افزایی متعالی تمدن و کیهان',
    descriptionFa: 'اوج شکوفایی فناوری، خرد، تولید و قدرت دفاعی در مقیاس کهکشانی.',
    branch: 'science_arcane',
    era: 6,
    prerequisites: ['tech_quantum_synthesis', 'tech_orbital_logistics', 'tech_apex_hunter_sanctum'],
    researchCost: 2500,
    effects: {
      economyBonus: 0.2,
      combatBonus: 0.2,
      researchBonus: 0.24,
      foodBonus: 0.16,
      toolFactorBonus: 0.16,
    },
  },
] as const;

const TECH_NODE_MAP: ReadonlyMap<string, TechNode> = new Map(
  TECH_TREE_NODES.map((node) => [node.id, node]),
);

export function getTechNodeById(techId?: string | null): TechNode | undefined {
  if (typeof techId !== 'string') return undefined;
  return TECH_NODE_MAP.get(techId.trim());
}

function sanitizeUnlockedTechIds(unlockedTechIds?: readonly string[] | null): string[] {
  if (!Array.isArray(unlockedTechIds)) return [];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const id of unlockedTechIds) {
    if (typeof id !== 'string') continue;
    const trimmed = id.trim();
    if (!trimmed || seen.has(trimmed) || !TECH_NODE_MAP.has(trimmed)) continue;
    seen.add(trimmed);
    valid.push(trimmed);
  }
  return valid;
}

export interface TechUnlockEligibility {
  techId: string;
  exists: boolean;
  alreadyUnlocked: boolean;
  eraMet: boolean;
  affordable: boolean;
  missingPrerequisites: string[];
  canUnlock: boolean;
  reasonFa: string;
}

/**
 * Purely checks whether a technology node can be unlocked given currently
 * unlocked tech IDs, civilization era, and optional available research points.
 */
export function canUnlockTech(
  techId: string,
  unlockedTechIds?: readonly string[] | null,
  currentEra = 6,
  availableResearch?: number,
): TechUnlockEligibility {
  const node = getTechNodeById(techId);
  if (!node) {
    return {
      techId: typeof techId === 'string' ? techId : '',
      exists: false,
      alreadyUnlocked: false,
      eraMet: false,
      affordable: false,
      missingPrerequisites: [],
      canUnlock: false,
      reasonFa: 'فناوری درخواستی در درخت فناوری یافت نشد.',
    };
  }

  const unlockedSet = new Set(sanitizeUnlockedTechIds(unlockedTechIds));
  const alreadyUnlocked = unlockedSet.has(node.id);
  const safeEra = Math.round(
    clamp(
      currentEra,
      CIVILIZATION_PROGRESSION_CONFIG.tech.minEra,
      CIVILIZATION_PROGRESSION_CONFIG.tech.maxEra,
      1,
    ),
  );
  const eraMet = safeEra >= node.era;
  const missingPrerequisites = node.prerequisites.filter((prereq) => !unlockedSet.has(prereq));

  const hasBudgetCheck = typeof availableResearch === 'number';
  const safeResearch = hasBudgetCheck ? toSafeNonNegativeInt(availableResearch, 0) : node.researchCost;
  const affordable = !hasBudgetCheck || safeResearch >= node.researchCost;

  if (alreadyUnlocked) {
    return {
      techId: node.id,
      exists: true,
      alreadyUnlocked: true,
      eraMet,
      affordable,
      missingPrerequisites,
      canUnlock: false,
      reasonFa: `فناوری «${node.nameFa}» پیش‌تر گشوده شده است.`,
    };
  }

  if (!eraMet) {
    return {
      techId: node.id,
      exists: true,
      alreadyUnlocked: false,
      eraMet: false,
      affordable,
      missingPrerequisites,
      canUnlock: false,
      reasonFa: `برای پژوهش «${node.nameFa}» رسیدن به عصر ${node.era.toLocaleString('fa-IR')} الزامی است.`,
    };
  }

  if (missingPrerequisites.length > 0) {
    return {
      techId: node.id,
      exists: true,
      alreadyUnlocked: false,
      eraMet: true,
      affordable,
      missingPrerequisites,
      canUnlock: false,
      reasonFa: `پیش‌نیازهای فناوری «${node.nameFa}» هنوز تکمیل نشده‌اند.`,
    };
  }

  if (!affordable) {
    return {
      techId: node.id,
      exists: true,
      alreadyUnlocked: false,
      eraMet: true,
      affordable: false,
      missingPrerequisites: [],
      canUnlock: false,
      reasonFa: `دانش کافی برای گشودن «${node.nameFa}» موجود نیست.`,
    };
  }

  return {
    techId: node.id,
    exists: true,
    alreadyUnlocked: false,
    eraMet: true,
    affordable: true,
    missingPrerequisites: [],
    canUnlock: true,
    reasonFa: `فناوری «${node.nameFa}» آماده پژوهش و گشایش است.`,
  };
}

export function getAvailableTechNodes(
  unlockedTechIds?: readonly string[] | null,
  currentEra = 6,
): TechNode[] {
  const cleanUnlocked = sanitizeUnlockedTechIds(unlockedTechIds);
  return TECH_TREE_NODES.filter(
    (node) => canUnlockTech(node.id, cleanUnlocked, currentEra).canUnlock,
  );
}

export interface TechUnlockResult {
  unlocked: boolean;
  techNode: TechNode | null;
  unlockedTechIds: string[];
  spentResearch: number;
  remainingResearch: number;
  reasonFa: string;
}

/**
 * Immutably unlocks a technology node when eligible, deducting its research cost
 * if `availableResearch` is provided.
 */
export function unlockTechNode(
  techId: string,
  unlockedTechIds?: readonly string[] | null,
  currentEra = 6,
  availableResearch?: number,
): TechUnlockResult {
  const cleanUnlocked = sanitizeUnlockedTechIds(unlockedTechIds);
  const eligibility = canUnlockTech(techId, cleanUnlocked, currentEra, availableResearch);
  const node = getTechNodeById(techId) ?? null;
  const safeBudget =
    typeof availableResearch === 'number' ? toSafeNonNegativeInt(availableResearch, 0) : 0;

  if (!eligibility.canUnlock || !node) {
    return {
      unlocked: false,
      techNode: node,
      unlockedTechIds: [...cleanUnlocked],
      spentResearch: 0,
      remainingResearch: safeBudget,
      reasonFa: eligibility.reasonFa,
    };
  }

  const spentResearch = typeof availableResearch === 'number' ? node.researchCost : 0;
  return {
    unlocked: true,
    techNode: node,
    unlockedTechIds: [...cleanUnlocked, node.id],
    spentResearch,
    remainingResearch: Math.max(0, safeBudget - spentResearch),
    reasonFa: `فناوری «${node.nameFa}» با موفقیت گشوده شد.`,
  };
}

export interface TechTreeModifiers {
  economyMultiplier: number;
  combatMultiplier: number;
  researchMultiplier: number;
  foodMultiplier: number;
  /** Tool factor bonus usable directly by `calculateCitizenJobEfficiency`. */
  toolFactor: number;
  highestUnlockedEra: TechEraNumber;
  maxHunterRankCap: HunterRank;
  unlockedJobBranches: JobBranchId[];
  unlockedTechIds: string[];
  unlockedCount: number;
  totalCount: number;
  completionPercent: number;
}

export const NEUTRAL_TECH_TREE_MODIFIERS: TechTreeModifiers = {
  economyMultiplier: 1,
  combatMultiplier: 1,
  researchMultiplier: 1,
  foodMultiplier: 1,
  toolFactor: 1,
  highestUnlockedEra: 1,
  maxHunterRankCap: 'F',
  unlockedJobBranches: [],
  unlockedTechIds: [],
  unlockedCount: 0,
  totalCount: TECH_TREE_NODES.length,
  completionPercent: 0,
};

/**
 * Aggregates all valid unlocked tech nodes into strictly bounded civilization
 * multipliers, tool factor, unlocked job branches, and Hunter Guild rank ceiling.
 */
export function evaluateTechTreeModifiers(
  unlockedTechIds?: readonly string[] | null,
): TechTreeModifiers {
  const cleanUnlocked = sanitizeUnlockedTechIds(unlockedTechIds);
  if (cleanUnlocked.length === 0) {
    return {
      ...NEUTRAL_TECH_TREE_MODIFIERS,
      unlockedJobBranches: [],
      unlockedTechIds: [],
    };
  }

  let economySum = 0;
  let combatSum = 0;
  let researchSum = 0;
  let foodSum = 0;
  let toolSum = 0;
  let highestEra: TechEraNumber = 1;
  let maxHunterRank: HunterRank = 'F';
  const branchSet = new Set<JobBranchId>();

  for (const id of cleanUnlocked) {
    const node = TECH_NODE_MAP.get(id);
    if (!node) continue;

    if (node.era > highestEra) highestEra = node.era;
    economySum += node.effects.economyBonus ?? 0;
    combatSum += node.effects.combatBonus ?? 0;
    researchSum += node.effects.researchBonus ?? 0;
    foodSum += node.effects.foodBonus ?? 0;
    toolSum += node.effects.toolFactorBonus ?? 0;

    if (node.effects.unlocksJobBranches) {
      for (const branch of node.effects.unlocksJobBranches) {
        branchSet.add(branch);
      }
    }

    if (node.effects.unlocksHunterRankCap) {
      const currentOrder = HUNTER_RANK_SPECS[maxHunterRank].order;
      const candidateOrder = HUNTER_RANK_SPECS[node.effects.unlocksHunterRankCap].order;
      if (candidateOrder > currentOrder) {
        maxHunterRank = node.effects.unlocksHunterRankCap;
      }
    }
  }

  const totalCount = TECH_TREE_NODES.length;
  const completionPercent = Math.round((cleanUnlocked.length / Math.max(1, totalCount)) * 100);

  return {
    economyMultiplier: roundToFour(
      clamp(1 + economySum, 1, CIVILIZATION_PROGRESSION_CONFIG.tech.maxEconomyMultiplier, 1),
    ),
    combatMultiplier: roundToFour(
      clamp(1 + combatSum, 1, CIVILIZATION_PROGRESSION_CONFIG.tech.maxCombatMultiplier, 1),
    ),
    researchMultiplier: roundToFour(
      clamp(1 + researchSum, 1, CIVILIZATION_PROGRESSION_CONFIG.tech.maxResearchMultiplier, 1),
    ),
    foodMultiplier: roundToFour(
      clamp(1 + foodSum, 1, CIVILIZATION_PROGRESSION_CONFIG.tech.maxFoodMultiplier, 1),
    ),
    toolFactor: roundToThree(
      clamp(1 + toolSum, 1, CIVILIZATION_PROGRESSION_CONFIG.tech.maxToolFactor, 1),
    ),
    highestUnlockedEra: highestEra,
    maxHunterRankCap: maxHunterRank,
    unlockedJobBranches: JOB_BRANCH_IDS.filter((b) => branchSet.has(b)),
    unlockedTechIds: cleanUnlocked,
    unlockedCount: cleanUnlocked.length,
    totalCount,
    completionPercent,
  };
}
