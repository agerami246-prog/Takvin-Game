/**
 * Phase 10 — Pure Hero Story & 3D Training Skill Tree Engine.
 *
 * Pure, deterministic, SSR/test-safe, offline-first engine with zero side effects
 * on import and strict Number.isFinite guards on all numeric inputs.
 * Integrates with `resolveHeroRaceProfile` so every hero across all 100
 * canonical races (`race_1`..`race_100`) receives race-aware lore, epithets,
 * and training affinities.
 */

import type { RaceCategory } from '../data/raceData';
import { resolveHeroRaceProfile, type HeroRaceProfile } from './heroRaceSyncEngine';

export interface HeroStoryChapter {
  readonly id: string;
  readonly chapterIndex: number;
  readonly titleFa: string;
  readonly bodyFa: string;
  readonly unlockedAtLevel: number;
  readonly isUnlocked: boolean;
}

export interface HeroStoryProfile {
  readonly heroId: string;
  readonly heroName: string;
  readonly epithetFa: string;
  readonly raceId: string;
  readonly raceNameFa: string;
  readonly originSummaryFa: string;
  readonly chapters: ReadonlyArray<HeroStoryChapter>;
}

export type HeroTrainingAnimationKind = 'strike' | 'guard' | 'channel' | 'cheer';

export type HeroTrainingSkillCategory = 'combat' | 'defense' | 'command' | 'dao';

export interface HeroTrainingSkillNode {
  readonly id: string;
  readonly titleFa: string;
  readonly descriptionFa: string;
  readonly category: HeroTrainingSkillCategory;
  readonly maxRank: number;
  readonly currentRank: number;
  readonly goldCost: number;
  readonly energyCost: number;
  readonly statBonusLabelFa: string;
  readonly animationKind: HeroTrainingAnimationKind;
  readonly canTrain: boolean;
  readonly blockingReasonFa: string | null;
}

export interface HeroTrainingPlan {
  readonly heroId: string;
  readonly totalLearnedRanks: number;
  readonly totalAttackBonus: number;
  readonly totalDefenseBonus: number;
  readonly totalLeadershipBonus: number;
  readonly skills: ReadonlyArray<HeroTrainingSkillNode>;
}

export interface BuildHeroStoryInput {
  readonly id: string;
  readonly name?: string;
  readonly raceId?: string;
  readonly level?: number;
  readonly role?: string;
}

export interface EvaluateHeroTrainingInput {
  readonly heroId: string;
  readonly heroLevel?: number;
  readonly raceId?: string;
  readonly learnedRanks?: Record<string, number>;
  readonly resources: {
    readonly gold?: number;
    readonly energy?: number;
  };
}

export interface ApplyHeroTrainingInput extends EvaluateHeroTrainingInput {
  readonly skillId: string;
}

export interface ApplyHeroTrainingResult {
  readonly trained: boolean;
  readonly nextLearnedRanks: Record<string, number>;
  readonly nextGold: number;
  readonly nextEnergy: number;
  readonly animationKind: HeroTrainingAnimationKind;
  readonly messageFa: string;
}

interface SkillBlueprint {
  readonly id: string;
  readonly titleFa: string;
  readonly baseDescriptionFa: string;
  readonly category: HeroTrainingSkillCategory;
  readonly maxRank: number;
  readonly baseGoldCost: number;
  readonly goldStep: number;
  readonly baseEnergyCost: number;
  readonly energyStep: number;
  readonly attackPerRank: number;
  readonly defensePerRank: number;
  readonly leadershipPerRank: number;
  readonly statBonusLabelFa: string;
  readonly animationKind: HeroTrainingAnimationKind;
}

interface RoleStoryMeta {
  readonly roleTitleFa: string;
  readonly weaponOrFocusFa: string;
  readonly oathFa: string;
  readonly legacyFeatFa: string;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

const ROLE_STORY_META: Readonly<Record<string, RoleStoryMeta>> = Object.freeze({
  warrior: Object.freeze({
    roleTitleFa: 'جنگاور خط‌مقدم',
    weaponOrFocusFa: 'شمشیر و تک‌تاز میدان نبرد',
    oathFa: 'در هم شکستن خطوط دشمن پیش از سپیده‌دم',
    legacyFeatFa: 'نخستین ضربه‌ای که توازن نبرد را به سود تمدن برگرداند',
  }),
  guardian: Object.freeze({
    roleTitleFa: 'نگهبان دژ و سپردار',
    weaponOrFocusFa: 'سپر استوار و آرایش دفاعی بی‌خلل',
    oathFa: 'پاسداری از جان شهروندان تا آخرین نفس',
    legacyFeatFa: 'پایداری افسانه‌ای در برابر موج محاصره‌های بی‌امان',
  }),
  researcher: Object.freeze({
    roleTitleFa: 'حکیم و پژوهشگر رازها',
    weaponOrFocusFa: 'اخترلاب دانش و محاسبات کیهانی',
    oathFa: 'گشودن قفل‌های ناشناخته تاریخ و فناوری',
    legacyFeatFa: 'کشف پیوندی پنهان میان ریشه‌های نژادی و قوانین تائو',
  }),
  mage: Object.freeze({
    roleTitleFa: 'بافنده مانا و نیروهای اثیری',
    weaponOrFocusFa: 'عصای کانونی و حلقه افسون‌های کهن',
    oathFa: 'مهار جریان‌های سرکش انرژی برای آبادانی سرزمین',
    legacyFeatFa: 'فروخواندن طوفان نور که لشکر تاریکی را پراکنده ساخت',
  }),
});

const DEFAULT_ROLE_META: RoleStoryMeta = Object.freeze({
  roleTitleFa: 'پیشگام و راهبر قبیله',
  weaponOrFocusFa: 'اراده پولادین و فرماندهی همه‌جانبه',
  oathFa: 'هم‌پیمان کردن تبارهای پراکنده زیر یک پرچم',
  legacyFeatFa: 'ساختن پلی استوار میان گذشته کهن و افق آینده',
});

const CATEGORY_LORE_CONFIG: Readonly<
  Record<
    RaceCategory,
    {
      readonly realmFa: string;
      readonly trialFa: string;
      readonly epithetPrefixes: readonly string[];
      readonly trainingAffinityFa: string;
    }
  >
> = Object.freeze({
  'فانتزی': Object.freeze({
    realmFa: 'دره‌ها و کهن‌جنگل‌های رازآلود',
    trialFa: 'پیمان باستانی با عناصر طبیعت و فولاد',
    epithetPrefixes: ['شوالیه', 'نگهبان', 'دلیر', 'راهبر'],
    trainingAffinityFa: 'هم‌افزایی رزمی و استقامت سنتی',
  }),
  'اساطیری': Object.freeze({
    realmFa: 'دژهای اسطوره‌ای و معابد کهن',
    trialFa: 'آزمون سرنوشت در برابر حماسه‌های جاودان',
    epithetPrefixes: ['پهلوان', 'حماسه‌ساز', 'قهرمان', 'سردار'],
    trainingAffinityFa: 'نیرومندی اساطیری و شکوه فرماندهی',
  }),
  'علمی-تخیلی': Object.freeze({
    realmFa: 'ایستگاه‌های مداری و کارگاه‌های کوانتومی',
    trialFa: 'هم‌ترازی شبکه‌های عصبی با کانون انرژی',
    epithetPrefixes: ['فرمانده', 'معمار', 'پیشاهنگ', 'ناوبر'],
    trainingAffinityFa: 'دقت تاکتیکی و بهینه‌سازی راکتور انرژی',
  }),
  'کیهانی': Object.freeze({
    realmFa: 'سحابی‌های تپنده و افق‌های بی‌کران اثیر',
    trialFa: 'عبور از سکوت مطلق میان ستارگان دوردست',
    epithetPrefixes: ['ستاره‌بان', 'روشنی‌بخش', 'مسافر', 'نگاهبان'],
    trainingAffinityFa: 'جریان‌پذیری بالای تائو و طنین کیهانی',
  }),
  'جهش‌یافته': Object.freeze({
    realmFa: 'سرزمین‌های دگرگون‌شده و ژرفاهای ناشناخته',
    trialFa: 'تبدیل زخم‌های تکامل به نیروی شکست‌ناپذیر',
    epithetPrefixes: ['شکارچی', 'ببر', 'سایه‌شکن', 'بازمانده'],
    trainingAffinityFa: 'سازگاری سریع بدنی و واکنش تهاجمی',
  }),
});

const EPITHET_SUFFIXES: readonly string[] = Object.freeze([
  'سپیده‌دم',
  'آهنین‌پیمان',
  'افق‌های دور',
  'آتش و خرد',
  'تائوی جاوید',
  'سرزمین پدری',
]);

const SKILL_BLUEPRINTS: readonly SkillBlueprint[] = Object.freeze([
  Object.freeze({
    id: 'combat_strike',
    titleFa: 'تیغ ضربت‌زن',
    baseDescriptionFa: 'تمرین ضربات دقیق و پیاپی برای افزایش توان هجومی در نبردهای مستقیم.',
    category: 'combat',
    maxRank: 5,
    baseGoldCost: 40,
    goldStep: 25,
    baseEnergyCost: 12,
    energyStep: 8,
    attackPerRank: 8,
    defensePerRank: 0,
    leadershipPerRank: 0,
    statBonusLabelFa: '+۸ قدرت حمله در هر رتبه',
    animationKind: 'strike',
  }),
  Object.freeze({
    id: 'defense_bastion',
    titleFa: 'سپر سنگرآهن',
    baseDescriptionFa: 'تقویت گارد دفاعی، زمان‌بندی مهار ضربه و ایستادگی در خطوط محاصره.',
    category: 'defense',
    maxRank: 5,
    baseGoldCost: 35,
    goldStep: 22,
    baseEnergyCost: 10,
    energyStep: 7,
    attackPerRank: 0,
    defensePerRank: 8,
    leadershipPerRank: 0,
    statBonusLabelFa: '+۸ دفاع در هر رتبه',
    animationKind: 'guard',
  }),
  Object.freeze({
    id: 'command_banner',
    titleFa: 'بانگ فرماندهی',
    baseDescriptionFa: 'الهام‌بخشی به هم‌رزمان، هماهنگی آرایش سپاه و بالا بردن روحیه یگان‌ها.',
    category: 'command',
    maxRank: 4,
    baseGoldCost: 50,
    goldStep: 30,
    baseEnergyCost: 15,
    energyStep: 10,
    attackPerRank: 2,
    defensePerRank: 2,
    leadershipPerRank: 6,
    statBonusLabelFa: '+۶ رهبری، +۲ حمله، +۲ دفاع در هر رتبه',
    animationKind: 'cheer',
  }),
  Object.freeze({
    id: 'dao_channeling',
    titleFa: 'هم‌نوایی تائو',
    baseDescriptionFa: 'کانون‌سازی جریان درونی تائو برای توازن هم‌زمان قدرت، پایداری و درایت.',
    category: 'dao',
    maxRank: 5,
    baseGoldCost: 60,
    goldStep: 35,
    baseEnergyCost: 18,
    energyStep: 12,
    attackPerRank: 4,
    defensePerRank: 4,
    leadershipPerRank: 4,
    statBonusLabelFa: '+۴ حمله، +۴ دفاع، +۴ رهبری در هر رتبه',
    animationKind: 'channel',
  }),
  Object.freeze({
    id: 'combat_vanguard',
    titleFa: 'یورش برق‌آسا',
    baseDescriptionFa: 'ترکیب پیشروی سریع با فرماندهی تهاجمی برای شکستن صفوف نخست حریف.',
    category: 'combat',
    maxRank: 3,
    baseGoldCost: 55,
    goldStep: 30,
    baseEnergyCost: 14,
    energyStep: 9,
    attackPerRank: 6,
    defensePerRank: 0,
    leadershipPerRank: 3,
    statBonusLabelFa: '+۶ حمله، +۳ رهبری در هر رتبه',
    animationKind: 'strike',
  }),
  Object.freeze({
    id: 'dao_aegis',
    titleFa: 'حصار اثیری',
    baseDescriptionFa: 'تنیدن هاله محافظتی تائو پیرامون قهرمان و یگان‌های هم‌تبار.',
    category: 'dao',
    maxRank: 3,
    baseGoldCost: 50,
    goldStep: 28,
    baseEnergyCost: 14,
    energyStep: 9,
    attackPerRank: 0,
    defensePerRank: 7,
    leadershipPerRank: 3,
    statBonusLabelFa: '+۷ دفاع، +۳ رهبری در هر رتبه',
    animationKind: 'guard',
  }),
]);

function toPersianDigits(value: number): string {
  const safe = Number.isFinite(value) ? Math.trunc(value) : 0;
  return String(safe).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

function hashDeterministic(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function sanitizePositiveInt(value: number | undefined, fallback: number, min = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const truncated = Math.trunc(value);
  return truncated >= min ? truncated : fallback;
}

function sanitizeNonNegativeInt(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  const truncated = Math.trunc(value);
  return truncated > 0 ? truncated : 0;
}

function sanitizeSafeId(rawId: unknown, fallback: string): string {
  if (typeof rawId !== 'string') return fallback;
  const trimmed = rawId.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeSafeName(rawName: unknown, raceProfile: HeroRaceProfile): string {
  if (typeof rawName === 'string') {
    const trimmed = rawName.trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }
  return `قهرمان ${raceProfile.persianName}`;
}

function resolveRoleStoryMeta(role: unknown): RoleStoryMeta {
  if (typeof role !== 'string') return DEFAULT_ROLE_META;
  const normalized = role.trim().toLowerCase();
  return ROLE_STORY_META[normalized] ?? DEFAULT_ROLE_META;
}

function sanitizeLearnedRanksRecord(
  rawRanks: Record<string, number> | undefined,
): Record<string, number> {
  const clean: Record<string, number> = {};
  if (!rawRanks || typeof rawRanks !== 'object') {
    return clean;
  }

  const maxRankBySkillId = new Map<string, number>(
    SKILL_BLUEPRINTS.map((blueprint) => [blueprint.id, blueprint.maxRank]),
  );

  for (const [key, rawValue] of Object.entries(rawRanks)) {
    const trimmedKey = key.trim();
    if (!trimmedKey) continue;
    const baseVal = sanitizeNonNegativeInt(rawValue);
    const skillMax = maxRankBySkillId.get(trimmedKey);
    clean[trimmedKey] = skillMax !== undefined ? Math.min(baseVal, skillMax) : baseVal;
  }

  return clean;
}

/**
 * Deterministically generates a rich Persian hero story profile — epithet,
 * race-aware origin summary, and 3 lore chapters unlocked at Lv.1, Lv.3, and Lv.5.
 */
export function buildHeroStoryProfile(hero: BuildHeroStoryInput): HeroStoryProfile {
  const safeHeroId = sanitizeSafeId(hero?.id, 'hero_unknown');
  const raceProfile = resolveHeroRaceProfile(hero?.raceId ?? '');
  const heroName = sanitizeSafeName(hero?.name, raceProfile);
  const safeLevel = sanitizePositiveInt(hero?.level, 1, 1);
  const roleMeta = resolveRoleStoryMeta(hero?.role);
  const categoryLore = CATEGORY_LORE_CONFIG[raceProfile.category] ?? CATEGORY_LORE_CONFIG['فانتزی'];

  const seedHash = hashDeterministic(`${safeHeroId}::${raceProfile.raceId}::${roleMeta.roleTitleFa}`);
  const prefix =
    categoryLore.epithetPrefixes[seedHash % categoryLore.epithetPrefixes.length] ?? 'قهرمان';
  const suffix =
    EPITHET_SUFFIXES[(seedHash >>> 4) % EPITHET_SUFFIXES.length] ?? 'سپیده‌دم';

  const epithetFa = `${prefix} ${raceProfile.persianName} · نگهبان ${suffix}`;
  const originSummaryFa =
    `${heroName} از تبار ${raceProfile.persianName} (${raceProfile.category} · ${raceProfile.archetypeLabelFa}) است ` +
    `که به عنوان ${roleMeta.roleTitleFa} با ${roleMeta.weaponOrFocusFa} در ${categoryLore.realmFa} پرورش یافت. ` +
    `ویژگی دودمانی «${raceProfile.bonusText}» در سرشت او ریشه دوانده است.`;

  const chapters: readonly HeroStoryChapter[] = Object.freeze([
    Object.freeze({
      id: `${safeHeroId}_ch_1`,
      chapterIndex: 1,
      titleFa: `فصل اول: ریشه‌های ${raceProfile.persianName}`,
      bodyFa:
        `در آغاز راه، ${heroName} در ${categoryLore.realmFa} چشم به جهان گشود و رسم ${roleMeta.roleTitleFa} را آموخت. ` +
        `در نخستین گام، میراث نژادی ${raceProfile.persianName} (${raceProfile.bonusText}) در وجود او بیدار شد ` +
        `و پیمان بست که ${roleMeta.oathFa}.`,
      unlockedAtLevel: 1,
      isUnlocked: safeLevel >= 1,
    }),
    Object.freeze({
      id: `${safeHeroId}_ch_2`,
      chapterIndex: 2,
      titleFa: 'فصل دوم: آزمون میدان و پیمان تبار',
      bodyFa:
        `با رسیدن به بلوغ رزمی، ${heroName} از ${categoryLore.trialFa} سربلند بیرون آمد. ` +
        `او با اتکا به ${roleMeta.weaponOrFocusFa} نشان داد که خوی ${raceProfile.archetypeLabelFa} ` +
        `تنها در افسانه‌ها نیست و ${roleMeta.legacyFeatFa} را رقم زد.`,
      unlockedAtLevel: 3,
      isUnlocked: safeLevel >= 3,
    }),
    Object.freeze({
      id: `${safeHeroId}_ch_3`,
      chapterIndex: 3,
      titleFa: `فصل سوم: عروج ${suffix}`,
      bodyFa:
        `اکنون نام ${heroName}، ${epithetFa}، در طومارهای کهن ${raceProfile.persianName} ثبت شده است. ` +
        `تجربه نبردها و ${categoryLore.trainingAffinityFa} او را به ستونی استوار برای آینده تمام تبارهای سیاره بدل کرده است.`,
      unlockedAtLevel: 5,
      isUnlocked: safeLevel >= 5,
    }),
  ]);

  return Object.freeze({
    heroId: safeHeroId,
    heroName,
    epithetFa,
    raceId: raceProfile.raceId,
    raceNameFa: raceProfile.persianName,
    originSummaryFa,
    chapters,
  });
}

/**
 * Evaluates the hero's 3D training skill tree deterministically:
 * returns 6 trainable nodes across combat, defense, command, and dao with
 * rank-scaled Gold/Energy costs, exact cumulative stat bonuses, animation kind,
 * and `canTrain` / `blockingReasonFa`.
 */
export function evaluateHeroTrainingPlan(input: EvaluateHeroTrainingInput): HeroTrainingPlan {
  const safeHeroId = sanitizeSafeId(input?.heroId, 'hero_unknown');
  // Guard heroLevel cleanly so NaN/negative/undefined inputs never propagate
  void sanitizePositiveInt(input?.heroLevel, 1, 1);
  const raceProfile = resolveHeroRaceProfile(input?.raceId ?? '');
  const categoryLore = CATEGORY_LORE_CONFIG[raceProfile.category] ?? CATEGORY_LORE_CONFIG['فانتزی'];

  const safeGold = sanitizeNonNegativeInt(input?.resources?.gold);
  const safeEnergy = sanitizeNonNegativeInt(input?.resources?.energy);
  const cleanRanks = sanitizeLearnedRanksRecord(input?.learnedRanks);

  let totalLearnedRanks = 0;
  let totalAttackBonus = 0;
  let totalDefenseBonus = 0;
  let totalLeadershipBonus = 0;

  const skills: HeroTrainingSkillNode[] = SKILL_BLUEPRINTS.map((blueprint, index) => {
    const currentRank = Math.min(
      blueprint.maxRank,
      sanitizeNonNegativeInt(cleanRanks[blueprint.id]),
    );
    const isMaxed = currentRank >= blueprint.maxRank;

    const goldCost = isMaxed ? 0 : blueprint.baseGoldCost + currentRank * blueprint.goldStep;
    const energyCost = isMaxed ? 0 : blueprint.baseEnergyCost + currentRank * blueprint.energyStep;

    const hasEnoughGold = safeGold >= goldCost;
    const hasEnoughEnergy = safeEnergy >= energyCost;
    const canTrain = !isMaxed && hasEnoughGold && hasEnoughEnergy;

    let blockingReasonFa: string | null = null;
    if (isMaxed) {
      blockingReasonFa = 'حداکثر رتبه این مهارت تکمیل شده است.';
    } else if (!hasEnoughGold && !hasEnoughEnergy) {
      blockingReasonFa = 'طلا و انرژی کافی برای این تمرین وجود ندارد.';
    } else if (!hasEnoughGold) {
      blockingReasonFa = 'طلای کافی برای این تمرین وجود ندارد.';
    } else if (!hasEnoughEnergy) {
      blockingReasonFa = 'انرژی کافی برای این تمرین وجود ندارد.';
    }

    totalLearnedRanks += currentRank;
    totalAttackBonus += currentRank * blueprint.attackPerRank;
    totalDefenseBonus += currentRank * blueprint.defensePerRank;
    totalLeadershipBonus += currentRank * blueprint.leadershipPerRank;

    const raceFlavor =
      index === 0 || index === 3
        ? ` (سازگار با ${categoryLore.trainingAffinityFa} تبار ${raceProfile.persianName})`
        : '';

    return Object.freeze({
      id: blueprint.id,
      titleFa: blueprint.titleFa,
      descriptionFa: `${blueprint.baseDescriptionFa}${raceFlavor}`,
      category: blueprint.category,
      maxRank: blueprint.maxRank,
      currentRank,
      goldCost,
      energyCost,
      statBonusLabelFa: blueprint.statBonusLabelFa,
      animationKind: blueprint.animationKind,
      canTrain,
      blockingReasonFa,
    });
  });

  return Object.freeze({
    heroId: safeHeroId,
    totalLearnedRanks,
    totalAttackBonus,
    totalDefenseBonus,
    totalLeadershipBonus,
    skills: Object.freeze(skills),
  });
}

/**
 * Immutably applies one rank upgrade to `skillId` only when `canTrain === true`,
 * deducting exact Gold/Energy and returning `trained: false` with untouched
 * resource values and ranks when unaffordable, maxed, or unknown.
 */
export function applyHeroSkillTraining(
  input: ApplyHeroTrainingInput,
): ApplyHeroTrainingResult {
  const safeGold = sanitizeNonNegativeInt(input?.resources?.gold);
  const safeEnergy = sanitizeNonNegativeInt(input?.resources?.energy);
  const cleanRanks = sanitizeLearnedRanksRecord(input?.learnedRanks);
  const safeSkillId = typeof input?.skillId === 'string' ? input.skillId.trim() : '';

  const plan = evaluateHeroTrainingPlan({
    heroId: input?.heroId,
    heroLevel: input?.heroLevel,
    raceId: input?.raceId,
    learnedRanks: cleanRanks,
    resources: { gold: safeGold, energy: safeEnergy },
  });

  const targetNode = plan.skills.find((node) => node.id === safeSkillId);
  if (!targetNode) {
    return Object.freeze({
      trained: false,
      nextLearnedRanks: { ...cleanRanks },
      nextGold: safeGold,
      nextEnergy: safeEnergy,
      animationKind: 'channel',
      messageFa: 'مهارت انتخاب‌شده در درخت تمرین یافت نشد.',
    });
  }

  if (!targetNode.canTrain) {
    return Object.freeze({
      trained: false,
      nextLearnedRanks: { ...cleanRanks },
      nextGold: safeGold,
      nextEnergy: safeEnergy,
      animationKind: targetNode.animationKind,
      messageFa: targetNode.blockingReasonFa ?? 'امکان ارتقای این مهارت وجود ندارد.',
    });
  }

  const nextRank = Math.min(targetNode.maxRank, targetNode.currentRank + 1);
  const nextLearnedRanks: Record<string, number> = {
    ...cleanRanks,
    [targetNode.id]: nextRank,
  };

  const nextGold = Math.max(0, safeGold - targetNode.goldCost);
  const nextEnergy = Math.max(0, safeEnergy - targetNode.energyCost);

  return Object.freeze({
    trained: true,
    nextLearnedRanks,
    nextGold,
    nextEnergy,
    animationKind: targetNode.animationKind,
    messageFa: `مهارت «${targetNode.titleFa}» به رتبه ${toPersianDigits(nextRank)} ارتقا یافت.`,
  });
}
