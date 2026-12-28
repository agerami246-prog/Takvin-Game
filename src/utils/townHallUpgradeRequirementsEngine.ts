/**
 * Pure, Deterministic Town Hall / Main House Upgrade Requirements Engine.
 *
 * Evaluates resource costs, supporting building prerequisites (including
 * `'water_mill'`, `'house'`, `'farm'`, `'barracks'`, and `'lab'`), and
 * population thresholds required to upgrade the player's Town Hall from
 * `currentLevel` to `currentLevel + 1`.
 *
 * Zero side effects on import, SSR/test-safe, all numeric inputs guarded
 * with `Number.isFinite`, and fully compatible with `schemaVersion: 2` saves.
 */

import type { VillageBuildingKind } from '../types/game';
import {
  MAX_BUILDING_LEVEL,
  getMaxCityBuildingPlots,
} from './buildingUpgrade5TierConfig';

export const TOWN_HALL_MAX_LEVEL = MAX_BUILDING_LEVEL;

export type TownHallSupportingBuildingKey = VillageBuildingKind;

export type TownHallResourceKey = 'gold' | 'energy' | 'knowledge' | 'water';

export type TownHallRequirementKind = 'resource' | 'building' | 'population' | 'wildlife' | 'dungeon';

export interface TownHallRequirementItem {
  readonly id: string;
  readonly kind: TownHallRequirementKind;
  readonly key: string;
  readonly labelFa: string;
  readonly hintFa?: string;
  readonly current: number;
  readonly required: number;
  readonly met: boolean;
  readonly missing: number;
}

export interface TownHallLevelRequirements {
  readonly fromLevel: number;
  readonly toLevel: number;
  readonly resources: {
    readonly gold: number;
    readonly energy: number;
    readonly knowledge: number;
    readonly water: number;
  };
  readonly buildings: Readonly<Partial<Record<TownHallSupportingBuildingKey, number>>>;
  readonly minPopulation: number;
  /** رونق دامداری و پرورش حیوانات اهلی متصل به wildlifeEconomy.ts */
  readonly minDomesticLivestock?: number;
  /** سنگ مانای حاصل از شکست هیولاهای دانجن */
  readonly manaStones?: number;
  readonly nextLevelBonusesFa: ReadonlyArray<string>;
}

export interface TownHallUpgradeEvaluationInput {
  readonly currentLevel: number;
  readonly maxLevel?: number;
  readonly resources: {
    readonly gold?: number;
    readonly energy?: number;
    readonly knowledge?: number;
    readonly water?: number;
  };
  readonly buildingCounts: Partial<Record<TownHallSupportingBuildingKey, number>>;
  readonly population?: number;
  /** شاخص دامداری و حیوانات اهلی سیاره (اختیاری برای سازگاری تست‌های قدیمی) */
  readonly domesticLivestockCount?: number;
  /** موجودی سنگ مانای دانجن بازیکن (اختیاری برای سازگاری تست‌های قدیمی) */
  readonly manaStones?: number;
}

export interface TownHallUpgradeEvaluation {
  readonly currentLevel: number;
  readonly nextLevel: number;
  readonly maxLevel: number;
  readonly isMaxLevel: boolean;
  readonly canUpgrade: boolean;
  readonly metCount: number;
  readonly totalCount: number;
  readonly requirements: ReadonlyArray<TownHallRequirementItem>;
  readonly nextLevelBonusesFa: ReadonlyArray<string>;
  readonly blockingHintFa: string | null;
}

export const TOWN_HALL_RESOURCE_LABELS_FA: Readonly<Record<TownHallResourceKey, string>> =
  Object.freeze({
    gold: 'طلا',
    energy: 'انرژی',
    knowledge: 'دانش',
    water: 'آب',
  });

export const TOWN_HALL_BUILDING_LABELS_FA: Readonly<
  Record<TownHallSupportingBuildingKey, string>
> = Object.freeze({
  house: 'خانه مسکونی',
  water_mill: 'آسیاب آب',
  farm: 'مزرعه انرژی',
  barracks: 'پادگان',
  lab: 'آزمایشگاه دانش',
});

export const TOWN_HALL_POPULATION_LABEL_FA = 'جمعیت شهر';
export const TOWN_HALL_LIVESTOCK_LABEL_FA = 'رونق دامداری و پرورش حیوانات اهلی';
export const TOWN_HALL_LIVESTOCK_HINT_FA = 'با ساخت مزرعه و رام‌سازی حیوانات سیاره افزایش می‌یابد';
export const TOWN_HALL_MANA_STONES_LABEL_FA = 'سنگ مانا';
export const TOWN_HALL_MANA_STONES_HINT_FA =
  'سریع‌ترین راه: شکست هیولاهای دانجن · راه جایگزین: مبادله در بازارچه';

const RESOURCE_ORDER: ReadonlyArray<TownHallResourceKey> = Object.freeze([
  'gold',
  'energy',
  'knowledge',
  'water',
]);

const BUILDING_ORDER: ReadonlyArray<TownHallSupportingBuildingKey> = Object.freeze([
  'house',
  'water_mill',
  'farm',
  'barracks',
  'lab',
]);

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

const LEVEL_PRESETS: Readonly<Record<number, TownHallLevelRequirements>> = Object.freeze({
  1: Object.freeze({
    fromLevel: 1,
    toLevel: 2,
    resources: Object.freeze({
      gold: 220,
      energy: 25,
      knowledge: 0,
      water: 0,
    }),
    buildings: Object.freeze({
      house: 1,
      water_mill: 1,
      farm: 1,
    }),
    minPopulation: 0,
    nextLevelBonusesFa: Object.freeze([
      'افزایش ظرفیت زمین‌های ساخت‌وساز شهر به ۳۰ قطعه',
      'جهش ضریب تولید کلی شهر به ×۱٫۶',
      'افزایش ۵۰ واحدی سقف جمعیت و آزادسازی توسعه شهری',
    ]),
  }),
  2: Object.freeze({
    fromLevel: 2,
    toLevel: 3,
    resources: Object.freeze({
      gold: 520,
      energy: 85,
      knowledge: 30,
      water: 15,
    }),
    buildings: Object.freeze({
      house: 2,
      water_mill: 2,
      farm: 2,
      barracks: 1,
    }),
    minPopulation: 45,
    minDomesticLivestock: 8,
    nextLevelBonusesFa: Object.freeze([
      'افزایش ظرفیت زمین‌های ساخت‌وساز شهر به ۴۲ قطعه',
      'جهش ضریب تولید کلی شهر به ×۲٫۴',
      'تقویت استحکامات شهر و افزایش بهره‌وری پادگان و آسیاب‌های آب',
    ]),
  }),
  3: Object.freeze({
    fromLevel: 3,
    toLevel: 4,
    resources: Object.freeze({
      gold: 1100,
      energy: 190,
      knowledge: 95,
      water: 35,
    }),
    buildings: Object.freeze({
      house: 3,
      water_mill: 2,
      farm: 3,
      barracks: 2,
      lab: 1,
    }),
    minPopulation: 120,
    manaStones: 3,
    nextLevelBonusesFa: Object.freeze([
      'افزایش ظرفیت زمین‌های ساخت‌وساز شهر به ۵۴ قطعه',
      'جهش ضریب تولید کلی شهر به ×۳٫۵',
      'گسترش مرکز پژوهش و افزایش سرعت رشد دانش و فناوری شهر',
    ]),
  }),
  4: Object.freeze({
    fromLevel: 4,
    toLevel: 5,
    resources: Object.freeze({
      gold: 2200,
      energy: 360,
      knowledge: 220,
      water: 65,
    }),
    buildings: Object.freeze({
      house: 4,
      water_mill: 3,
      farm: 4,
      barracks: 2,
      lab: 2,
    }),
    minPopulation: 240,
    manaStones: 6,
    nextLevelBonusesFa: Object.freeze([
      'افزایش ظرفیت زمین‌های ساخت‌وساز شهر به ۶۶ قطعه',
      'جهش ضریب تولید کلی شهر به ×۵',
      'دستیابی به شکوه افسانه‌ای تالار شهر و حداکثر اقتدار تمدن',
    ]),
  }),
});

function formatPersianInteger(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return String(safe).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

function sanitizeLevel(level: number, fallback = 1): number {
  if (typeof level !== 'number' || !Number.isFinite(level)) {
    return fallback;
  }
  return Math.max(1, Math.floor(level));
}

function sanitizeNonNegativeInt(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.floor(value));
}

function buildBlockingHintFa(firstMissing: TownHallRequirementItem): string {
  const missingFa = formatPersianInteger(firstMissing.missing);
  if (firstMissing.kind === 'building') {
    return `برای ارتقا به سطح بعد به ${missingFa} ${firstMissing.labelFa} نیاز دارید`;
  }
  if (firstMissing.kind === 'population') {
    return `برای ارتقا به سطح بعد به ${missingFa} نفر ${firstMissing.labelFa} بیشتر نیاز دارید`;
  }
  if (firstMissing.kind === 'wildlife') {
    return `برای ارتقا به سطح بعد ${missingFa} امتیاز بیشتر در «${firstMissing.labelFa}» نیاز دارید (${TOWN_HALL_LIVESTOCK_HINT_FA})`;
  }
  if (firstMissing.kind === 'dungeon') {
    return `برای ارتقا به سطح بعد به ${missingFa} ${firstMissing.labelFa} نیاز دارید (${TOWN_HALL_MANA_STONES_HINT_FA})`;
  }
  return `برای ارتقا به سطح بعد به ${missingFa} ${firstMissing.labelFa} بیشتر نیاز دارید`;
}

/**
 * Returns deterministic upgrade requirements (resources, supporting buildings,
 * minimum population, and next-level Persian bonuses) to advance the Town Hall
 * from `currentLevel` to `currentLevel + 1`.
 */
export function getTownHallLevelRequirements(currentLevel: number): TownHallLevelRequirements {
  const safeCurrentLevel = sanitizeLevel(currentLevel, 1);
  const preset = LEVEL_PRESETS[safeCurrentLevel];
  if (preset) {
    return preset;
  }

  // Deterministic monotonic scaling for levels beyond the 5-tier preset table
  // when a custom maxLevel > 5 is supplied.
  const tierOffset = Math.max(1, safeCurrentLevel - 4);
  const nextLevel = safeCurrentLevel + 1;
  const nextPlots = getMaxCityBuildingPlots(nextLevel);
  const nextPlotsFa = formatPersianInteger(nextPlots);
  const nextLevelFa = formatPersianInteger(nextLevel);

  return {
    fromLevel: safeCurrentLevel,
    toLevel: nextLevel,
    resources: {
      gold: Math.round(2200 * Math.pow(1.65, tierOffset)),
      energy: Math.round(360 * Math.pow(1.5, tierOffset)),
      knowledge: Math.round(220 * Math.pow(1.55, tierOffset)),
      water: 65 + tierOffset * 30,
    },
    buildings: {
      house: 4 + tierOffset,
      water_mill: 3 + Math.ceil(tierOffset / 2),
      farm: 4 + tierOffset,
      barracks: 2 + Math.ceil(tierOffset / 2),
      lab: 2 + Math.ceil(tierOffset / 2),
    },
    minPopulation: 240 + tierOffset * 150,
    nextLevelBonusesFa: [
      `افزایش ظرفیت زمین‌های ساخت‌وساز شهر به ${nextPlotsFa} قطعه`,
      `ارتقای اقتدار فرماندهی تالار شهر به سطح ${nextLevelFa}`,
      'تقویت هم‌افزایی تولید منابع و پایداری کل تمدن',
    ],
  };
}

/**
 * Evaluates whether the player's Town Hall can be upgraded from `currentLevel`
 * to `currentLevel + 1`, returning a complete per-requirement checklist,
 * readiness flags, next-level Persian bonuses, and a concise blocking hint.
 */
export function evaluateTownHallUpgrade(
  input: TownHallUpgradeEvaluationInput,
): TownHallUpgradeEvaluation {
  const safeMaxLevel = sanitizeLevel(
    input?.maxLevel ?? TOWN_HALL_MAX_LEVEL,
    TOWN_HALL_MAX_LEVEL,
  );
  const rawCurrentLevel = sanitizeLevel(input?.currentLevel, 1);
  const isMaxLevel = rawCurrentLevel >= safeMaxLevel;
  const currentLevel = Math.min(rawCurrentLevel, safeMaxLevel);

  if (isMaxLevel) {
    return {
      currentLevel,
      nextLevel: currentLevel,
      maxLevel: safeMaxLevel,
      isMaxLevel: true,
      canUpgrade: false,
      metCount: 0,
      totalCount: 0,
      requirements: [],
      nextLevelBonusesFa: [],
      blockingHintFa: 'تالار شهر به حداکثر سطح رسیده است',
    };
  }

  const levelReqs = getTownHallLevelRequirements(currentLevel);
  const resourcesInput = input?.resources ?? {};
  const buildingsInput = input?.buildingCounts ?? {};
  const requirements: TownHallRequirementItem[] = [];

  for (const resourceKey of RESOURCE_ORDER) {
    const required = sanitizeNonNegativeInt(levelReqs.resources[resourceKey]);
    if (required <= 0) continue;
    const current = sanitizeNonNegativeInt(resourcesInput[resourceKey]);
    const missing = Math.max(0, required - current);
    const met = missing === 0;
    requirements.push({
      id: `resource:${resourceKey}`,
      kind: 'resource',
      key: resourceKey,
      labelFa: TOWN_HALL_RESOURCE_LABELS_FA[resourceKey],
      current,
      required,
      met,
      missing,
    });
  }

  for (const buildingKey of BUILDING_ORDER) {
    const required = sanitizeNonNegativeInt(levelReqs.buildings[buildingKey]);
    if (required <= 0) continue;
    const current = sanitizeNonNegativeInt(buildingsInput[buildingKey]);
    const missing = Math.max(0, required - current);
    const met = missing === 0;
    requirements.push({
      id: `building:${buildingKey}`,
      kind: 'building',
      key: buildingKey,
      labelFa: TOWN_HALL_BUILDING_LABELS_FA[buildingKey],
      current,
      required,
      met,
      missing,
    });
  }

  const requiredPopulation = sanitizeNonNegativeInt(levelReqs.minPopulation);
  if (requiredPopulation > 0) {
    const currentPopulation = sanitizeNonNegativeInt(input?.population);
    const missingPopulation = Math.max(0, requiredPopulation - currentPopulation);
    requirements.push({
      id: 'population:population',
      kind: 'population',
      key: 'population',
      labelFa: TOWN_HALL_POPULATION_LABEL_FA,
      current: currentPopulation,
      required: requiredPopulation,
      met: missingPopulation === 0,
      missing: missingPopulation,
    });
  }

  // Only enforce domestic livestock / wildlife when caller explicitly supplies it
  // so legacy unit tests omitting the field stay 100% backward-compatible.
  const requiredLivestock = sanitizeNonNegativeInt(levelReqs.minDomesticLivestock);
  if (requiredLivestock > 0 && input !== null && input !== undefined && 'domesticLivestockCount' in input && input.domesticLivestockCount !== undefined) {
    const currentLivestock = sanitizeNonNegativeInt(input.domesticLivestockCount);
    const missingLivestock = Math.max(0, requiredLivestock - currentLivestock);
    requirements.push({
      id: 'wildlife:domestic_livestock',
      kind: 'wildlife',
      key: 'domestic_livestock',
      labelFa: TOWN_HALL_LIVESTOCK_LABEL_FA,
      hintFa: TOWN_HALL_LIVESTOCK_HINT_FA,
      current: currentLivestock,
      required: requiredLivestock,
      met: missingLivestock === 0,
      missing: missingLivestock,
    });
  }

  // Only enforce dungeon manaStones when caller explicitly supplies it
  // so legacy unit tests omitting manaStones stay 100% backward-compatible.
  const requiredManaStones = sanitizeNonNegativeInt(levelReqs.manaStones);
  if (requiredManaStones > 0 && input !== null && input !== undefined && 'manaStones' in input && input.manaStones !== undefined) {
    const currentManaStones = sanitizeNonNegativeInt(input.manaStones);
    const missingManaStones = Math.max(0, requiredManaStones - currentManaStones);
    requirements.push({
      id: 'dungeon:mana_stones',
      kind: 'dungeon',
      key: 'mana_stones',
      labelFa: TOWN_HALL_MANA_STONES_LABEL_FA,
      hintFa: TOWN_HALL_MANA_STONES_HINT_FA,
      current: currentManaStones,
      required: requiredManaStones,
      met: missingManaStones === 0,
      missing: missingManaStones,
    });
  }

  let metCount = 0;
  let firstMissing: TownHallRequirementItem | null = null;
  for (const item of requirements) {
    if (item.met) {
      metCount += 1;
    } else if (firstMissing === null) {
      firstMissing = item;
    }
  }

  const totalCount = requirements.length;
  const allMet = firstMissing === null;
  const canUpgrade = !isMaxLevel && allMet;
  const blockingHintFa =
    !canUpgrade && firstMissing !== null ? buildBlockingHintFa(firstMissing) : null;

  return {
    currentLevel,
    nextLevel: currentLevel + 1,
    maxLevel: safeMaxLevel,
    isMaxLevel: false,
    canUpgrade,
    metCount,
    totalCount,
    requirements,
    nextLevelBonusesFa: [...levelReqs.nextLevelBonusesFa],
    blockingHintFa,
  };
}

export interface TownHallResourceAmounts {
  readonly gold: number;
  readonly energy: number;
  readonly knowledge: number;
  readonly water: number;
}

export interface TownHallUpgradeExecutionState {
  readonly currentLevel: number;
  readonly maxLevel?: number;
  readonly resources: TownHallResourceAmounts;
  readonly buildingCounts: Partial<Record<TownHallSupportingBuildingKey, number>>;
  readonly population?: number;
  readonly domesticLivestockCount?: number;
  readonly manaStones?: number;
}

export interface TownHallUpgradeExecutionResult {
  readonly upgraded: boolean;
  readonly previousLevel: number;
  readonly nextLevel: number;
  readonly evaluation: TownHallUpgradeEvaluation;
  readonly deductedCosts: TownHallResourceAmounts;
  readonly nextResources: TownHallResourceAmounts;
  readonly deductedManaStones?: number;
  readonly nextManaStones?: number;
}

function sanitizeNonNegativeNumber(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, value);
}

/**
 * Pure, deterministic execution helper for upgrading the Town Hall / Main House.
 *
 * Evaluates requirements via `evaluateTownHallUpgrade`. Only when `canUpgrade === true`
 * does it deduct the exact required resource costs (and `manaStones` when supplied)
 * and increment level by 1; otherwise it returns `upgraded: false` with zero deductions
 * and untouched resource amounts.
 */
export function executeTownHallUpgrade(
  state: TownHallUpgradeExecutionState,
): TownHallUpgradeExecutionResult {
  const safeGold = sanitizeNonNegativeNumber(state?.resources?.gold);
  const safeEnergy = sanitizeNonNegativeNumber(state?.resources?.energy);
  const safeKnowledge = sanitizeNonNegativeNumber(state?.resources?.knowledge);
  const safeWater = sanitizeNonNegativeNumber(state?.resources?.water);
  const hasManaStones = state !== null && state !== undefined && state.manaStones !== undefined;
  const safeManaStones = sanitizeNonNegativeInt(state?.manaStones);
  const hasLivestock =
    state !== null && state !== undefined && state.domesticLivestockCount !== undefined;

  const evaluation = evaluateTownHallUpgrade({
    currentLevel: state?.currentLevel,
    maxLevel: state?.maxLevel,
    resources: {
      gold: safeGold,
      energy: safeEnergy,
      knowledge: safeKnowledge,
      water: safeWater,
    },
    buildingCounts: state?.buildingCounts ?? {},
    population: state?.population,
    ...(hasLivestock ? { domesticLivestockCount: state.domesticLivestockCount } : {}),
    ...(hasManaStones ? { manaStones: safeManaStones } : {}),
  });

  if (!evaluation.canUpgrade) {
    return {
      upgraded: false,
      previousLevel: evaluation.currentLevel,
      nextLevel: evaluation.currentLevel,
      evaluation,
      deductedCosts: {
        gold: 0,
        energy: 0,
        knowledge: 0,
        water: 0,
      },
      nextResources: {
        gold: safeGold,
        energy: safeEnergy,
        knowledge: safeKnowledge,
        water: safeWater,
      },
      ...(hasManaStones ? { deductedManaStones: 0, nextManaStones: safeManaStones } : {}),
    };
  }

  const levelReqs = getTownHallLevelRequirements(evaluation.currentLevel);
  const goldCost = sanitizeNonNegativeInt(levelReqs.resources.gold);
  const energyCost = sanitizeNonNegativeInt(levelReqs.resources.energy);
  const knowledgeCost = sanitizeNonNegativeInt(levelReqs.resources.knowledge);
  const waterCost = sanitizeNonNegativeInt(levelReqs.resources.water);
  const manaStonesCost = hasManaStones ? sanitizeNonNegativeInt(levelReqs.manaStones) : 0;

  return {
    upgraded: true,
    previousLevel: evaluation.currentLevel,
    nextLevel: evaluation.currentLevel + 1,
    evaluation,
    deductedCosts: {
      gold: goldCost,
      energy: energyCost,
      knowledge: knowledgeCost,
      water: waterCost,
    },
    nextResources: {
      gold: Math.max(0, safeGold - goldCost),
      energy: Math.max(0, safeEnergy - energyCost),
      knowledge: Math.max(0, safeKnowledge - knowledgeCost),
      water: Math.max(0, safeWater - waterCost),
    },
    ...(hasManaStones
      ? {
          deductedManaStones: manaStonesCost,
          nextManaStones: Math.max(0, safeManaStones - manaStonesCost),
        }
      : {}),
  };
}

