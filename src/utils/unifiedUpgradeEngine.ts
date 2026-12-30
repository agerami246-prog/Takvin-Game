/**
 * Unified Upgrade Engine for Individual Citizens, Soldiers, and Multi-Category Skills.
 *
 * Guarantees fair, transparent resource costs, anti-soft-lock scaling,
 * schemaVersion: 2 compatibility, and 100% offline persistence.
 */

export const MAX_CITIZEN_UPGRADE_LEVEL = 10 as const;
export const MAX_SKILL_UPGRADE_LEVEL = 5 as const;

export type SkillCategoryId = 'hero' | 'citizen' | 'empire';

export interface CitizenUpgradeCost {
  readonly nextLevel: number;
  readonly gold: number;
  readonly energy: number;
  readonly isMaxLevel: boolean;
  readonly bonusLabelFa: string;
  readonly rankTitleFa: string;
}

export interface UnifiedSkillDefinition {
  readonly id: string;
  readonly category: SkillCategoryId;
  readonly titleFa: string;
  readonly descriptionFa: string;
  readonly baseGoldCost: number;
  readonly baseEnergyCost: number;
  readonly bonusPerLevelPct: number;
  readonly bonusMetricFa: string;
}

export interface UnifiedSkillCost {
  readonly nextLevel: number;
  readonly gold: number;
  readonly energy: number;
  readonly isMaxLevel: boolean;
}

export interface CitizenUpgradeState {
  level: number;
  updatedAt: number;
}

const CITIZEN_RANKS_FA = [
  'تازه‌کار',
  'کارآموز',
  'ماهر',
  'استادکار',
  'سرپرست صنف',
  'پیشوای شهر',
  'حکیم برجسته',
  'پهلوان نامدار',
  'نگهبان اسطوره‌ای',
  'جاویدان تکوین',
] as const;

export function getCitizenRankTitleFa(level: number): string {
  const idx = Math.max(0, Math.min(CITIZEN_RANKS_FA.length - 1, Math.floor(level) - 1));
  return CITIZEN_RANKS_FA[idx];
}

export function computeCitizenUpgradeCost(
  currentLevel: number,
  kind: 'citizen' | 'soldier',
): CitizenUpgradeCost {
  const safeLevel = Math.max(1, Math.min(MAX_CITIZEN_UPGRADE_LEVEL, Math.floor(currentLevel || 1)));
  if (safeLevel >= MAX_CITIZEN_UPGRADE_LEVEL) {
    return {
      nextLevel: MAX_CITIZEN_UPGRADE_LEVEL,
      gold: 0,
      energy: 0,
      isMaxLevel: true,
      bonusLabelFa: kind === 'soldier' ? 'حداکثر قدرت رزمی' : 'حداکثر بهره‌وری صنفی',
      rankTitleFa: getCitizenRankTitleFa(safeLevel),
    };
  }
  const nextLevel = safeLevel + 1;
  const gold = Math.round((kind === 'soldier' ? 55 : 40) * Math.pow(safeLevel, 1.25));
  const energy = Math.round((kind === 'soldier' ? 18 : 12) * Math.pow(safeLevel, 1.15));
  return {
    nextLevel,
    gold,
    energy,
    isMaxLevel: false,
    bonusLabelFa:
      kind === 'soldier'
        ? `+۱۸٪ قدرت نبرد و پایداری (سطح ${nextLevel})`
        : `+۱۵٪ سرعت تولید و بازده شغلی (سطح ${nextLevel})`,
    rankTitleFa: getCitizenRankTitleFa(nextLevel),
  };
}

export const UNIFIED_SKILL_CATALOG: readonly UnifiedSkillDefinition[] = Object.freeze([
  // 1. Hero Skills (مهارت‌های قهرمانان)
  {
    id: 'hero_valor_strike',
    category: 'hero',
    titleFa: 'ضربه پهلوانی',
    descriptionFa: 'افزایش آسیب ضربات بحرانی قهرمانان در نبردها و دخمه‌ها.',
    baseGoldCost: 90,
    baseEnergyCost: 25,
    bonusPerLevelPct: 12,
    bonusMetricFa: 'آسیب بحرانی قهرمانان',
  },
  {
    id: 'hero_aegis_ward',
    category: 'hero',
    titleFa: 'سپر کیهانی',
    descriptionFa: 'کاهش آسیب دریافتی قهرمانان و سربازان همراه در دخمه و محاصره.',
    baseGoldCost: 95,
    baseEnergyCost: 25,
    bonusPerLevelPct: 10,
    bonusMetricFa: 'دفاع تیم قهرمانان',
  },
  {
    id: 'hero_swift_march',
    category: 'hero',
    titleFa: 'راهپیمایی سیمرغ',
    descriptionFa: 'افزایش سرعت حرکت و بازیابی جان قهرمانان بین اتاق‌های دخمه.',
    baseGoldCost: 85,
    baseEnergyCost: 20,
    bonusPerLevelPct: 11,
    bonusMetricFa: 'سرعت و بازیابی قهرمانان',
  },
  {
    id: 'hero_arcane_mastery',
    category: 'hero',
    titleFa: 'استادی مانا و رازها',
    descriptionFa: 'افزایش غنیمت سنگ مانا و قدرت مهارت‌های ویژه قهرمانان.',
    baseGoldCost: 110,
    baseEnergyCost: 30,
    bonusPerLevelPct: 14,
    bonusMetricFa: 'قدرت مهارتی و مانا',
  },

  // 2. Citizen & Guild Skills (مهارت‌های شهروندان و اصناف)
  {
    id: 'citizen_master_harvest',
    category: 'citizen',
    titleFa: 'کشاورزی و صیادی پیشرفته',
    descriptionFa: 'افزایش تولید غذا از مزارع، آسیاب آبی و اکوسیستم دریا.',
    baseGoldCost: 70,
    baseEnergyCost: 20,
    bonusPerLevelPct: 15,
    bonusMetricFa: 'تولید غذا و صید',
  },
  {
    id: 'citizen_guild_craft',
    category: 'citizen',
    titleFa: 'استادکاری اصناف و آهنگری',
    descriptionFa: 'افزایش درآمد سکه و کیفیت ابزار کارگاه‌های شهروندان.',
    baseGoldCost: 80,
    baseEnergyCost: 22,
    bonusPerLevelPct: 14,
    bonusMetricFa: 'درآمد اصناف و ساخت‌وساز',
  },
  {
    id: 'citizen_race_harmony',
    category: 'citizen',
    titleFa: 'هم‌افزایی نژادی',
    descriptionFa: 'تقویت روحیه، سرعت کار روزانه و مقاومت نژادها در برابر طوفان.',
    baseGoldCost: 75,
    baseEnergyCost: 18,
    bonusPerLevelPct: 12,
    bonusMetricFa: 'روحیه و بازده نژادی',
  },
  {
    id: 'citizen_militia_drill',
    category: 'citizen',
    titleFa: 'آموزش رزم نگهبانان',
    descriptionFa: 'افزایش قدرت دفاعی تمام سربازان و نگهبانان شهر.',
    baseGoldCost: 90,
    baseEnergyCost: 24,
    bonusPerLevelPct: 15,
    bonusMetricFa: 'قدرت نگهبانان و سربازان',
  },

  // 3. Empire & Ecosystem Skills (مهارت‌های تمدن و اکوسیستم)
  {
    id: 'empire_ocean_stewardship',
    category: 'empire',
    titleFa: 'نگهبانی اکوسیستم دریا',
    descriptionFa: 'رشد سریع‌تر صخره‌های مرجانی، دسته‌های ماهی و منابع دریایی.',
    baseGoldCost: 85,
    baseEnergyCost: 25,
    bonusPerLevelPct: 16,
    bonusMetricFa: 'باروری اکوسیستم دریا',
  },
  {
    id: 'empire_forest_vitality',
    category: 'empire',
    titleFa: 'احیای جنگل و بیوم‌ها',
    descriptionFa: 'گسترش سریع‌تر جنگل‌های زنده، حیات وحش و تجدید منابع طبیعی.',
    baseGoldCost: 85,
    baseEnergyCost: 25,
    bonusPerLevelPct: 16,
    bonusMetricFa: 'تنوع زیستی جنگل و بیوم‌ها',
  },
  {
    id: 'empire_architect_discount',
    category: 'empire',
    titleFa: 'معماری بهینه ایران‌شهر',
    descriptionFa: 'افزایش بهره‌وری تمام ساختمان‌های ۵-سطحی و کاهش هزینه نگهداری.',
    baseGoldCost: 100,
    baseEnergyCost: 28,
    bonusPerLevelPct: 10,
    bonusMetricFa: 'بازده کل ساختمان‌ها',
  },
  {
    id: 'empire_wisdom_observatory',
    category: 'empire',
    titleFa: 'رصدخانه دانش و خرد',
    descriptionFa: 'افزایش سرعت پژوهش، دانش و تولید انرژی مبدأ در سراسر سیاره.',
    baseGoldCost: 105,
    baseEnergyCost: 30,
    bonusPerLevelPct: 15,
    bonusMetricFa: 'تولید دانش و انرژی',
  },
]);

export function computeSkillUpgradeCost(
  skill: UnifiedSkillDefinition,
  currentLevel: number,
): UnifiedSkillCost {
  const safeLevel = Math.max(0, Math.min(MAX_SKILL_UPGRADE_LEVEL, Math.floor(currentLevel || 0)));
  if (safeLevel >= MAX_SKILL_UPGRADE_LEVEL) {
    return {
      nextLevel: MAX_SKILL_UPGRADE_LEVEL,
      gold: 0,
      energy: 0,
      isMaxLevel: true,
    };
  }
  const nextLevel = safeLevel + 1;
  const mult = Math.pow(1.45, safeLevel);
  return {
    nextLevel,
    gold: Math.round(skill.baseGoldCost * mult),
    energy: Math.round(skill.baseEnergyCost * mult),
    isMaxLevel: false,
  };
}
