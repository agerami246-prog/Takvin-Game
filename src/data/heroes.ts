import { getSeedSkin, resolveSeedId, toArchetypeSeedId } from '../config/seedSkins';
import {
  getHeroPathBonuses,
  resolveHeroProgressionPath,
  type HeroPathBonuses,
  type HeroProgressionPath,
} from '../utils/heroIdentity';
import {
  applyHeroXpGain,
  getXpRequiredForLevel,
  HERO_XP_CONFIG,
} from '../utils/rpgProgression';
import {
  computeCompanionBonuses,
  getAssignedCompanionForHero,
  resolveHeroCompanionDisplay,
  type CompanionCombatAndExplorationBonus,
  type HeroCompanionDisplayInfo,
  type TamedCompanionRecord,
} from '../utils/heroCompanionTamingEngine';
import { resolveInheritedUnitRaceId } from '../utils/heroHunterDungeonBalanceEngine';
import {
  pickRecruitableRaceId,
  resolveHeroDisplayRaceProfile,
  resolveHeroRaceProfile,
} from '../utils/heroRaceSyncEngine';
import type { NativeCitySpec } from './planetLore';
import type {
  ConcreteSeedId,
  Hero,
  HeroRarity,
  HeroRole,
  LegacySeedId,
  PlanetResources,
  ResourceKey,
  SeedId,
} from '../types/game';

interface SeedHeroPool {
  names: string[];
  titles: string[];
  races: string[];
  classes: string[];
}

const SEED_HERO_POOLS: Record<LegacySeedId, SeedHeroPool> = {
  magic: {
    names: ['آرکانوس', 'سِلِنا', 'مالاکور', 'لیریا', 'تالیس', 'والدور'],
    titles: ['بافنده مانا', 'نگهبان برج کبود', 'استاد طلسم‌های کهن', 'کیمیاگر نور'],
    races: ['الف والا', 'جادوزاده', 'انسان آرکین', 'ارواح اتر'],
    classes: ['آرک‌میج', 'کیمیاگر', 'طلسم‌شکن', 'احضارگر'],
  },
  science: {
    names: ['دکتر آریون', 'نوا-۷', 'کایوس', 'اِلِنا ونس', 'اوریون', 'زِتا'],
    titles: ['معمار کوانتوم', 'ناظر مداری', 'پژوهشگر افق', 'فرمانده ناوگان'],
    races: ['انسان تکامل‌یافته', 'اندروید هوشمند', 'ترابشری', 'سینتتیک'],
    classes: ['فیزیکدان میدانی', 'مهندس راکتور', 'خلبان تکینگی', 'تحلیلگر داده'],
  },
  mystic: {
    names: ['سوهراب', 'آناهیتا', 'راوین', 'مهتاب', 'داریا', 'پارسا'],
    titles: ['سالک سکوت', 'چشم بیدار', 'نگهبان چاکرا', 'پیر اشراق'],
    races: ['عارف نورانی', 'روح متعالی', 'فرزند باد', 'انسان بیدار'],
    classes: ['مراقبه‌گر', 'شفابخش روح', 'تلفیق‌گر نور', 'راهب کیهانی'],
  },
  mythic: {
    names: ['رستم‌زاد', 'آرتمیس', 'تورین', 'آتِنا', 'گیلگمش', 'والکریا'],
    titles: ['شکارچی اژدها', 'شیر دژ کهن', 'حماسه جاوید', 'نگهبان پیمان'],
    races: ['نیمه‌خدایان', 'سنتور', 'انسان پهلوان', 'اژدهازاده'],
    classes: ['قهرمان شمشیرزن', 'کماندار افسانه', 'نیزه‌دار سپید', 'پهلوان میدان'],
  },
  steampunk: {
    names: ['کاپیتان برنز', 'آملیا گییر', 'ادوارد پرفشار', 'کلارا والو', 'فینیس', 'ولکان'],
    titles: ['ناخدای آسمان', 'استاد چرخ‌دنده', 'مهندس بخار', 'تک‌تیرانداز برنجی'],
    races: ['ساعت‌ساز انسان', 'اتوماتون برنجی', 'کوتوله کوره', 'آسمان‌نورد'],
    classes: ['مهندس رزم', 'ناخدای کشتی هوایی', 'تفنگدار بخار', 'مخترع مکانیکی'],
  },
  cyberpunk: {
    names: ['کای-۹۹', 'وِکس', 'نئون', 'ریوِن', 'سایفر', 'اکو'],
    titles: ['روح شبکه', 'شبح نئون', 'تیغ کرومی', 'نفوذگر مرکزی'],
    races: ['سایبورگ', 'هکر عصبی', 'رپلیکانت', 'انسان تقویت‌شده'],
    classes: ['نت‌رانر', 'سامورایی خیابانی', 'تکنو-پزشک', 'تک‌تیرانداز سایبری'],
  },
  norse: {
    names: ['توروالد', 'فرییا', 'اولاف', 'سیگرید', 'بیورن', 'آسترید'],
    titles: ['طوفان‌شکن', 'گرگ یخ‌زده', 'نگهبان بیفراست', 'بافنده رون'],
    races: ['نورس شمالی', 'غول یخی', 'والکیری', 'دورف آهنگری'],
    classes: ['برسرکر', 'اسکالد رونی', 'سپر‌بان', 'شکارچی یخ'],
  },
  egyptian: {
    names: ['آمون-رع', 'نِفِرتاری', 'تحوتمس', 'ایزیس', 'سِتی', 'حوروس'],
    titles: ['کاهن خورشید', 'نگهبان ابلیسک', 'ترازو‌دار حقیقت', 'فرزند نیل'],
    races: ['اشراف نیل', 'آنوبیس‌زاده', 'نگهبان ابوالهول', 'انسان خورشیدی'],
    classes: ['کاهن خورشید', 'شمشیرزن خُپش', 'جنگجوی هرم', 'کاتب اسرار'],
  },
  cthulhu: {
    names: ['آزاتوتیس', 'میرابل', 'نارلات', 'کاساندرا', 'مالکوم', 'اورسولا'],
    titles: ['زمزمه‌گر ژرفا', 'ناظر ستارگان کژ', 'حامل نشان کهن', 'کاهن اقیانوس سیاه'],
    races: ['ژرفانشین', 'انسان طلسم‌شده', 'هیبرید کیهانی', 'سایه بی‌چهره'],
    classes: ['آیین‌گر تاریک', 'محقق ممنوعه', 'احضارگر اعماق', 'شکارچی هیولا'],
  },
  atlantis: {
    names: ['ترایتون', 'تالاسا', 'نِرئوس', 'مرجانا', 'پوسیدونیس', 'کورال'],
    titles: ['نگهبان سه‌شاخه', 'خواننده مرجان', 'ارباب بلور آبی', 'پیشوای ژرفا'],
    races: ['آتلانتی اصیل', 'دریامرد', 'سیرن نورانی', 'گالم مرجانی'],
    classes: ['بلورکار', 'نگهبان سه‌شاخه', 'موج‌سوار جنگی', 'حکیم اقیانوس'],
  },
  apocalyptic: {
    names: ['مکس آهنی', 'فیوری', 'آش', 'اسکارلت', 'رِکس', 'کایرا'],
    titles: ['سلطان بزرگراه', 'شکارچی خاکستر', 'زره‌پوش برهوت', 'نگهبان پناهگاه'],
    races: ['بازمانده برهوت', 'جهش‌یافته مقاوم', 'زرهی‌ساز', 'سوارکار شن'],
    classes: ['غارتگر زرهی', 'تعمیرکار جنگی', 'پیشاهنگ برهوت', 'تک‌تیرانداز زنگار'],
  },
  dreams: {
    names: ['مورفئوس', 'لونا', 'سراب', 'رویا', 'نیلوفر', 'اِتِر'],
    titles: ['معمار ابرها', 'بافنده خیال', 'نگهبان بیداری', 'مسافر شب'],
    races: ['رویاپرداز', 'شبح لطیف', 'فرزند مهتاب', 'موجود خیالی'],
    classes: ['رویاساز', 'تعبیرگر', 'آینه‌دار', 'جنگجوی خیال'],
  },
  celestial: {
    names: ['سرافیل', 'آورورا', 'کاسپین', 'ستاره', 'میکائیل', 'سلستیا'],
    titles: ['شمشیر فجر', 'سرودخوان افلاک', 'نگهبان تاج نور', 'فرستاده خورشید'],
    races: ['ستاره‌زاده', 'فرشته نگهبان', 'نوران', 'انسان متبرک'],
    classes: ['پالادین نور', 'ناظر افلاک', 'کماندار اختری', 'داور آسمانی'],
  },
  shadow: {
    names: ['نوکتیس', 'ومبرا', 'سایه‌ور', 'لیلیت', 'دارکون', 'وِیل'],
    titles: ['تیغ بی‌صدا', 'ارباب شب', 'نگهبان ابسیدین', 'قاتل مه'],
    races: ['سایه‌زاد', 'ومپایر اصیل', 'شبح شب', 'انسان گرگ‌ومیش'],
    classes: ['آدمکش سایه', 'ساحر ظلمت', 'شکارچی شب', 'نفوذگر خاموش'],
  },
};

const RARITY_MULTIPLIER: Record<HeroRarity, number> = {
  common: 1,
  rare: 1.35,
  epic: 1.8,
  legendary: 2.5,
  mythic: 3.4,
};

const SEED_ABILITIES: Record<LegacySeedId, string[]> = {
  magic: ['طوفان مانا', 'سپر آرکین', 'آتش اتر', 'بیداری طلسم'],
  science: ['شکافت کوانتومی', 'میدان جاذبه', 'لیزر مداری', 'تحلیل پیش‌بین'],
  mystic: ['موج اشراق', 'پیوند روح', 'نفس کیهانی', 'آرامش ابدی'],
  mythic: ['ضربه پهلوانی', 'شعله اژدها', 'تیر شکست‌ناپذیر', 'فریاد حماسه'],
  steampunk: ['فشار بخار', 'رگبار برنجی', 'سپر چرخ‌دنده', 'جرقه آهنی'],
  cyberpunk: ['هک عصبی', 'تیغ کرومی', 'اضافه‌بار شبکه', 'شبح دیجیتال'],
  norse: ['خشم آذرخش', 'سرمای یوتون', 'رون حفاظت', 'طوفان بیفراست'],
  egyptian: ['داغ خورشید', 'طلسم ابلیسک', 'نفرین شن‌ها', 'توازن ماعت'],
  cthulhu: ['نجوای ژرفا', 'شکاف ذهنی', 'تاریکی مطلق', 'احضار موج'],
  atlantis: ['خیزش مرجان', 'نیزه سه‌شاخه', 'بلور اقیانوس', 'گرداب آبی'],
  apocalyptic: ['موج انفجار', 'زره خاکستر', 'شتاب سوخت', 'ضربه زنگار'],
  dreams: ['بافت رویا', 'سراب آینه', 'خواب عمیق', 'طلوع خیال'],
  celestial: ['نور فجر', 'داوری اختری', 'تاج خورشید', 'بال فرشته'],
  shadow: ['گام سایه', 'تیغ خاموش', 'مه شبانه', 'انفجار ظلمت'],
};

const MUTATED_ABILITIES = [
  'جهش کیهانی: نبض تکینگی',
  'جهش ژنتیکی: خون ستارگان',
  'جهش اختری: شکست زمان',
  'جهش مانا: رعد بی‌نهایت',
  'جهش سایه: محو در بعد چهارم',
  'جهش بلوری: سپر کوانتومی',
];

const DESCENDANT_TITLES = [
  'وارث نسل دوم',
  'برگزیده دودمان',
  'نگهبان میراث کهن',
  'فرزند افق نو',
];

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function determineRarity(knowledgeLevel: number): HeroRarity {
  const clampedKnowledge = Math.max(1, knowledgeLevel);
  const roll = Math.random() * 100;

  const mythicChance = Math.min(18, Math.max(0, (clampedKnowledge - 12) * 0.8));
  const legendaryChance = Math.min(24, Math.max(1, (clampedKnowledge - 5) * 1.1));
  const epicChance = Math.min(30, 5 + clampedKnowledge * 1.2);
  const rareChance = Math.min(35, 18 + clampedKnowledge * 1.5);

  if (roll < mythicChance) return 'mythic';
  if (roll < mythicChance + legendaryChance) return 'legendary';
  if (roll < mythicChance + legendaryChance + epicChance) return 'epic';
  if (roll < mythicChance + legendaryChance + epicChance + rareChance) return 'rare';
  return 'common';
}

function generateHeroId(): string {
  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `hero_${timestamp}_${randomPart}`;
}

export function getDefaultHeroAbility(seedId: SeedId): string {
  const archetype = toArchetypeSeedId(seedId);
  return SEED_ABILITIES[archetype][0];
}

const ROLE_KEYWORDS: ReadonlyArray<{ role: HeroRole; keywords: readonly string[] }> = [
  {
    role: 'researcher',
    keywords: [
      'researcher',
      'محقق',
      'پژوهشگر',
      'تحلیلگر',
      'فیزیکدان',
      'کاتب',
      'تعبیرگر',
      'کیمیاگر',
      'تکنو-پزشک',
      'حکیم',
      'مخترع',
      'معمار',
    ],
  },
  {
    role: 'guardian',
    keywords: [
      'guardian',
      'محافظ',
      'نگهبان',
      'سپر',
      'پالادین',
      'داور',
      'ناظر',
      'ناخدا',
      'مهندس',
      'تعمیرکار',
      'آینه‌دار',
    ],
  },
  {
    role: 'warrior',
    keywords: [
      'warrior',
      'جنگجو',
      'شمشیر',
      'پهلوان',
      'قهرمان',
      'نیزه',
      'برسرکر',
      'شکارچی',
      'آدمکش',
      'سامورایی',
      'غارتگر',
      'تفنگدار',
      'کمان',
      'تیر',
      'خلبان',
      'موج‌سوار',
      'پیشاهنگ',
    ],
  },
  {
    role: 'mage',
    keywords: [
      'mage',
      'جادوگر',
      'آرک‌میج',
      'احضارگر',
      'طلسم',
      'ساحر',
      'کاهن',
      'مراقبه',
      'تلفیق',
      'راهب',
      'آیین',
      'رویاساز',
      'شفابخش',
      'اسکالد',
      'نت‌رانر',
      'بلورکار',
      'نفوذگر',
    ],
  },
];

export function resolveHeroRole(heroClass: string, existingRole?: HeroRole): HeroRole {
  if (
    existingRole === 'researcher' ||
    existingRole === 'warrior' ||
    existingRole === 'mage' ||
    existingRole === 'guardian'
  ) {
    return existingRole;
  }
  const normalized = (heroClass || '').trim().toLowerCase();
  for (const entry of ROLE_KEYWORDS) {
    if (entry.keywords.some((kw) => normalized.includes(kw.toLowerCase()))) {
      return entry.role;
    }
  }
  return 'mage';
}

export interface HeroRoleContributionInfo {
  role: HeroRole;
  roleLabelFa: string;
  seniorityTitleFa: string;
  resourceKey: ResourceKey;
  resourceLabelFa: string;
  amountPerYear: number;
  summaryText: string;
}

const RARITY_ROLE_BONUS: Record<HeroRarity, number> = {
  common: 1,
  rare: 2,
  epic: 4,
  legendary: 6,
  mythic: 9,
};

export const HERO_DEFAULT_MAX_LEVEL = HERO_XP_CONFIG.defaultMaxLevel;
export const HERO_LEVEL_UP_GOLD_COST = 500;
export const HERO_LEVEL_UP_ENERGY_COST = 100;
export const HERO_LEVEL_UP_WISDOM_COST = 50;
export const HERO_LEVEL_UP_POWER_MULTIPLIER = 1.15;
export const HERO_PASSIVE_TICK_XP = HERO_XP_CONFIG.passiveTickXp;
export const HERO_BATTLE_XP_GAIN = HERO_XP_CONFIG.battleXpGain;

/**
 * زمان‌های تصاعدی تایمر ارتقای قهرمان بر حسب سطح فعلی (از سطح L به L+1):
 * Lv.1 -> Lv.2: ۱ دقیقه
 * Lv.2 -> Lv.3: ۵ دقیقه
 * Lv.3 -> Lv.4: ۲۵ دقیقه
 * Lv.4 -> Lv.5: ۲ ساعت (۱۲۰ دقیقه)
 * Lv.5 به بالا: دو برابر شدن تصاعدی در هر سطح
 */
const HERO_UPGRADE_DURATION_MS_BY_LEVEL: Record<number, number> = {
  1: 1 * 60 * 1000, // 1 minute
  2: 5 * 60 * 1000, // 5 minutes
  3: 25 * 60 * 1000, // 25 minutes
  4: 2 * 60 * 60 * 1000, // 2 hours
  5: 4 * 60 * 60 * 1000, // 4 hours
  6: 8 * 60 * 60 * 1000, // 8 hours
  7: 16 * 60 * 60 * 1000, // 16 hours
  8: 32 * 60 * 60 * 1000, // 32 hours
  9: 64 * 60 * 60 * 1000, // 64 hours
};

export function getHeroUpgradeDurationMs(currentLevel: number): number {
  const safeLv = Math.max(1, Math.floor(currentLevel));
  if (HERO_UPGRADE_DURATION_MS_BY_LEVEL[safeLv]) {
    return HERO_UPGRADE_DURATION_MS_BY_LEVEL[safeLv];
  }
  return 2 * 60 * 60 * 1000 * Math.pow(2, Math.max(0, safeLv - 4));
}

export function getHeroRemainingUpgradeMs(
  hero: Pick<Hero, 'upgradeEndsAt'>,
  nowMs = Date.now(),
): number {
  if (typeof hero.upgradeEndsAt !== 'number' || !Number.isFinite(hero.upgradeEndsAt)) {
    return 0;
  }
  return Math.max(0, Math.round(hero.upgradeEndsAt - nowMs));
}

export function isHeroUpgrading(
  hero: Pick<Hero, 'upgradeEndsAt'>,
  nowMs = Date.now(),
): boolean {
  return getHeroRemainingUpgradeMs(hero, nowMs) > 0;
}

export function hasHeroFinishedUpgradeTimer(
  hero: Pick<Hero, 'upgradeEndsAt'>,
  nowMs = Date.now(),
): boolean {
  return (
    typeof hero.upgradeEndsAt === 'number' &&
    Number.isFinite(hero.upgradeEndsAt) &&
    hero.upgradeEndsAt > 0 &&
    nowMs >= hero.upgradeEndsAt
  );
}

const FIVE_MINUTES_MS = 5 * 60 * 1000;

export function getInstantUpgradeDiamondCost(hero: Hero, nowMs = Date.now()): number {
  const remainingMs = getHeroRemainingUpgradeMs(hero, nowMs);
  if (remainingMs <= 0) return 0;

  // هر ۵ دقیقه زمان باقی‌مانده = ۱ الماس (حداقل ۱ الماس)
  return Math.max(1, Math.ceil(remainingMs / FIVE_MINUTES_MS));
}

export function formatUpgradeDurationLabelFa(durationMs: number): string {
  const totalSeconds = Math.max(1, Math.round(durationMs / 1000));
  const totalMinutes = Math.round(totalSeconds / 60);
  if (totalMinutes < 60) {
    return `${totalMinutes.toLocaleString('fa-IR')} دقیقه`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  if (remMinutes === 0) {
    return `${hours.toLocaleString('fa-IR')} ساعت`;
  }
  return `${hours.toLocaleString('fa-IR')} ساعت و ${remMinutes.toLocaleString('fa-IR')} دقیقه`;
}

export function formatCountdownClock(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function startHeroUpgradeTimer(hero: Hero, nowMs = Date.now()): Hero {
  const maxLevel = getHeroMaxLevel(hero);
  const currentLevel = getHeroLevel(hero);
  if (currentLevel >= maxLevel) {
    return hero;
  }
  const durationMs = getHeroUpgradeDurationMs(currentLevel);
  return {
    ...hero,
    upgradeStartedAt: nowMs,
    upgradeEndsAt: nowMs + durationMs,
  };
}

export function getHeroLevel(hero: Pick<Hero, 'level' | 'maxLevel'>): number {
  const maxLv = getHeroMaxLevel(hero);
  const raw = typeof hero.level === 'number' && Number.isFinite(hero.level) ? Math.floor(hero.level) : 1;
  return Math.min(maxLv, Math.max(1, raw));
}

export function getHeroMaxLevel(hero: Pick<Hero, 'maxLevel'>): number {
  const raw =
    typeof hero.maxLevel === 'number' && Number.isFinite(hero.maxLevel) && hero.maxLevel > 0
      ? Math.floor(hero.maxLevel)
      : HERO_DEFAULT_MAX_LEVEL;
  return Math.max(1, raw);
}

export function getXpRequiredForNextLevel(level: number): number {
  return getXpRequiredForLevel(level);
}

export function addHeroXp(
  hero: Hero,
  xpGain: number,
): { hero: Hero; leveledUp: boolean; levelsGained: number } {
  const maxLevel = getHeroMaxLevel(hero);
  const currentLevel = getHeroLevel(hero);
  const currentXp =
    typeof hero.xp === 'number' && Number.isFinite(hero.xp) ? Math.max(0, Math.floor(hero.xp)) : 0;

  // در طول تایمر ارتقا، کارت قهرمان قفل است و فقط XP تا یک واحد کمتر از حد نصاب ذخیره می‌شود
  if (currentLevel < maxLevel && isHeroUpgrading(hero)) {
    const capXp = Math.max(0, getXpRequiredForLevel(currentLevel) - 1);
    const safeGain =
      typeof xpGain === 'number' && Number.isFinite(xpGain) ? Math.max(0, Math.floor(xpGain)) : 0;
    return {
      hero: {
        ...hero,
        xp: Math.min(capXp, currentXp + safeGain),
      },
      leveledUp: false,
      levelsGained: 0,
    };
  }

  const progression = applyHeroXpGain(currentLevel, currentXp, xpGain, maxLevel);
  let power = hero.power;
  for (let i = 0; i < progression.levelsGained; i += 1) {
    power = Math.max(power + 1, Math.round(power * HERO_LEVEL_UP_POWER_MULTIPLIER));
  }

  return {
    hero: {
      ...hero,
      level: progression.level,
      maxLevel,
      xp: progression.xp,
      power,
    },
    leveledUp: progression.levelsGained > 0,
    levelsGained: progression.levelsGained,
  };
}

export function levelUpHeroManually(hero: Hero): Hero {
  const maxLevel = getHeroMaxLevel(hero);
  const currentLevel = getHeroLevel(hero);
  const { upgradeStartedAt: _s, upgradeEndsAt: _e, ...restHero } = hero;
  if (currentLevel >= maxLevel) {
    return {
      ...restHero,
      level: maxLevel,
      maxLevel,
      xp: getXpRequiredForLevel(maxLevel),
    };
  }

  const nextLevel = currentLevel + 1;
  const nextPower = Math.max(
    hero.power + 1,
    Math.round(hero.power * HERO_LEVEL_UP_POWER_MULTIPLIER),
  );
  const nextXp =
    nextLevel >= maxLevel
      ? getXpRequiredForLevel(maxLevel)
      : Math.min(Math.max(0, hero.xp ?? 0), getXpRequiredForLevel(nextLevel) - 1);

  return {
    ...restHero,
    level: nextLevel,
    maxLevel,
    xp: nextXp,
    power: nextPower,
  };
}

export function getHeroRoleContribution(hero: Hero): HeroRoleContributionInfo {
  const role = resolveHeroRole(hero.heroClass, hero.role);
  const rarityBoost = RARITY_ROLE_BONUS[hero.rarity] ?? 1;
  const powerBoost = Math.max(1, Math.floor((hero.power || 20) / 25));
  const levelBoost = Math.max(0, getHeroLevel(hero) - 1);
  const amountPerYear = rarityBoost + powerBoost + levelBoost;

  const isSenior = hero.rarity === 'legendary' || hero.rarity === 'mythic' || hero.power >= 80;
  const isVeteran = !isSenior && (hero.rarity === 'epic' || hero.power >= 45);

  switch (role) {
    case 'researcher': {
      const seniorityTitleFa = isSenior ? 'محقق اعظم' : isVeteran ? 'محقق ارشد' : 'محقق';
      return {
        role,
        roleLabelFa: 'محقق',
        seniorityTitleFa,
        resourceKey: 'wisdom',
        resourceLabelFa: 'دانش',
        amountPerYear,
        summaryText: `${seniorityTitleFa}: +${amountPerYear} دانش در هر سال`,
      };
    }
    case 'warrior': {
      const seniorityTitleFa = isSenior ? 'فرمانده جنگجو' : isVeteran ? 'جنگجوی ارشد' : 'جنگجو';
      return {
        role,
        roleLabelFa: 'جنگجو',
        seniorityTitleFa,
        resourceKey: 'power',
        resourceLabelFa: 'قدرت',
        amountPerYear,
        summaryText: `${seniorityTitleFa}: +${amountPerYear} قدرت در هر سال`,
      };
    }
    case 'mage': {
      const seniorityTitleFa = isSenior ? 'جادوگر اعظم' : isVeteran ? 'جادوگر ارشد' : 'جادوگر';
      return {
        role,
        roleLabelFa: 'جادوگر',
        seniorityTitleFa,
        resourceKey: 'energy',
        resourceLabelFa: 'انرژی',
        amountPerYear,
        summaryText: `${seniorityTitleFa}: +${amountPerYear} انرژی در هر سال`,
      };
    }
    case 'guardian': {
      const seniorityTitleFa = isSenior ? 'محافظ اعظم' : isVeteran ? 'محافظ ارشد' : 'محافظ';
      return {
        role,
        roleLabelFa: 'محافظ',
        seniorityTitleFa,
        resourceKey: 'population',
        resourceLabelFa: 'جمعیت',
        amountPerYear,
        summaryText: `${seniorityTitleFa}: +${amountPerYear} رشد جمعیت در هر سال`,
      };
    }
  }
}

export function calculateArmyRoleContributions(heroes: readonly Hero[]): PlanetResources {
  const totals: PlanetResources = {
    energy: 0,
    population: 0,
    power: 0,
    wisdom: 0,
  };

  for (const hero of heroes) {
    const info = getHeroRoleContribution(hero);
    totals[info.resourceKey] += info.amountPerYear;
  }

  return totals;
}

export interface HeroEffectiveCombatStats {
  basePower: number;
  effectivePower: number;
  attackPower: number;
  defensePower: number;
  maxHp: number;
  critChance: number;
  path: HeroProgressionPath;
  bonuses: HeroPathBonuses;
  companionBonus?: CompanionCombatAndExplorationBonus;
}

function resolveHeroActiveCompanion(
  hero: Partial<Pick<Hero, 'id'>>,
  companionOrList?: TamedCompanionRecord | ReadonlyArray<TamedCompanionRecord> | null,
): TamedCompanionRecord | null {
  if (!companionOrList) {
    return null;
  }
  if (Array.isArray(companionOrList)) {
    return getAssignedCompanionForHero(companionOrList, hero.id);
  }
  if (typeof companionOrList === 'object' && 'animalId' in companionOrList) {
    const record = companionOrList as TamedCompanionRecord;
    if (record.assignedHeroId && hero.id && record.assignedHeroId !== hero.id) {
      return null;
    }
    return record;
  }
  return null;
}

/**
 * Resolves the active companion's visual profile, bonuses, and follow anchor for a hero.
 */
export function getHeroCompanionDisplay(
  hero: Partial<Pick<Hero, 'id'>>,
  companionOrList?: TamedCompanionRecord | ReadonlyArray<TamedCompanionRecord> | null,
): HeroCompanionDisplayInfo | null {
  if (!companionOrList) {
    return null;
  }
  if (Array.isArray(companionOrList)) {
    return resolveHeroCompanionDisplay(companionOrList, hero.id);
  }
  const active = resolveHeroActiveCompanion(hero, companionOrList);
  if (!active) {
    return null;
  }
  const effectiveHeroId = hero.id || active.assignedHeroId || '__hero__';
  return resolveHeroCompanionDisplay(
    [{ ...active, assignedHeroId: effectiveHeroId }],
    effectiveHeroId,
  );
}

/**
 * Computes deterministic effective combat stats for a hero by applying
 * progression path bonuses (`attackMultiplier`, `defenseMultiplier`, `hpMultiplier`, `critBonus`)
 * and optional assigned companion bonuses (`attackMultiplier`, `defenseMultiplier`, `maxHpMultiplier`).
 */
export function getHeroEffectiveCombatStats(
  hero: Pick<Hero, 'power' | 'level' | 'maxLevel' | 'role' | 'heroClass' | 'seedId'> &
    Partial<Pick<Hero, 'id'>>,
  assignedCompanionOrList?: TamedCompanionRecord | ReadonlyArray<TamedCompanionRecord> | null,
): HeroEffectiveCombatStats {
  const basePower =
    typeof hero.power === 'number' && Number.isFinite(hero.power)
      ? Math.max(1, Math.round(hero.power))
      : 10;
  const level = getHeroLevel(hero);
  const path = resolveHeroProgressionPath(hero);
  const bonuses = getHeroPathBonuses(path, level);

  const activeCompanion = resolveHeroActiveCompanion(hero, assignedCompanionOrList);
  const companionBonus = activeCompanion
    ? computeCompanionBonuses(activeCompanion)
    : undefined;

  const companionAttackMultiplier = companionBonus ? companionBonus.attackMultiplier : 1;
  const companionDefenseMultiplier = companionBonus ? companionBonus.defenseMultiplier : 1;
  const companionMaxHpMultiplier = companionBonus ? companionBonus.maxHpMultiplier : 1;

  const effectiveAttackMultiplier = bonuses.attackMultiplier * companionAttackMultiplier;
  const effectiveDefenseMultiplier = bonuses.defenseMultiplier * companionDefenseMultiplier;
  const effectiveHpMultiplier = bonuses.hpMultiplier * companionMaxHpMultiplier;

  const attackPower = Math.max(1, Math.round(basePower * effectiveAttackMultiplier));
  const defensePower = Math.max(1, Math.round(basePower * effectiveDefenseMultiplier));
  const maxHp = Math.max(45, Math.round((basePower * 1.45 + 25) * effectiveHpMultiplier));
  const compositeMultiplier =
    (effectiveAttackMultiplier + effectiveDefenseMultiplier + effectiveHpMultiplier) / 3;
  const effectivePower = Math.max(1, Math.round(basePower * compositeMultiplier));
  const critChance = Number(Math.min(0.65, Math.max(0, bonuses.critBonus)).toFixed(4));

  return {
    basePower,
    effectivePower,
    attackPower,
    defensePower,
    maxHp,
    critChance,
    path,
    bonuses,
    ...(companionBonus ? { companionBonus } : {}),
  };
}

export function getHeroEffectivePower(
  hero: Pick<Hero, 'power' | 'level' | 'maxLevel' | 'role' | 'heroClass' | 'seedId'> &
    Partial<Pick<Hero, 'id'>>,
  assignedCompanionOrList?: TamedCompanionRecord | ReadonlyArray<TamedCompanionRecord> | null,
): number {
  return getHeroEffectiveCombatStats(hero, assignedCompanionOrList).effectivePower;
}

export interface HeroGenerationContext {
  existingHeroes?: readonly Pick<Hero, 'name' | 'backstory'>[];
  era?: number;
  planetName?: string;
  year?: number;
  civilizationRace?: string;
  civilizationRaceId?: string;
  recruitSeed?: number;
}

const MYTHIC_UNIVERSAL_FIRST_NAMES: readonly string[] = [
  'کیخسرو',
  'سیاوش',
  'اسفندیار',
  'گردآفرید',
  'فرنگیس',
  'سیندخت',
  'زال',
  'تهمینه',
  'بیژن',
  'کاوه',
  'فریدون',
  'آرش',
  'زروان',
  'میترا',
  'تیشتار',
  'ورهرام',
  'سروش',
  'سپندار',
  'هیپاتیا',
  'پرومته',
  'هایپریون',
  'سلنه',
  'آسترا',
  'زفیروس',
  'سیگورد',
  'برونهیلد',
  'انکیدو',
  'ایشتار',
  'مردوک',
  'رامسس',
  'اوزیریس',
  'تالوس',
  'کالیپسو',
  'آسترئا',
  'کاسیوپیا',
  'والریون',
  'لیراندور',
  'سایلوس',
  'زایرون',
  'آریان',
  'کیانا',
  'بهرام',
  'آذرخش',
  'پریسا',
  'داریوش',
  'نارسیس',
  'اوریانا',
  'تارون',
];

const MYTHIC_EPITHETS_BY_ARCHETYPE: Record<LegacySeedId, readonly string[]> = {
  magic: ['اخترتاب', 'ماناباف', 'طلسم‌یار', 'کبودچشم', 'فروزان', 'جادوگستر'],
  science: ['کوانتومی', 'مدارپیما', 'تکینگی‌جو', 'نورپژوه', 'اخترسنج', 'افق‌بین'],
  mystic: ['اشراق‌جو', 'بادنشین', 'سپیدجان', 'بیداردل', 'رازدار', 'نورآیین'],
  mythic: ['اژدهاکش', 'دژشکن', 'سیمرغ‌پر', 'پهلوان‌زاد', 'آذرخش‌نشان', 'جاویدنام'],
  steampunk: ['آهن‌چرخ', 'بخارپیکر', 'برنج‌تیغ', 'آسمان‌تاز', 'کوره دل', 'چرخ‌ساز'],
  cyberpunk: ['کروم‌تیغ', 'نئون‌سایه', 'شبکه‌شکن', 'لیزرچشم', 'صفر-یک', 'پلاسماکوب'],
  norse: ['طوفان‌زاد', 'یخ‌شکن', 'رون‌خوان', 'گرگ‌سرشت', 'بیفراستی', 'تبرآذر'],
  egyptian: ['خورشیدچهر', 'ابلیسک‌یار', 'نیل‌زاده', 'زرین‌تاج', 'ماعت‌بان', 'شن‌توفان'],
  cthulhu: ['ژرفانگر', 'اخترسیاه', 'نجواگر', 'مه‌آیین', 'اقیانوس‌شب', 'بی‌مرز'],
  atlantis: ['مرجان‌تاج', 'موج‌شکن', 'بلورآبی', 'سه‌شاخه‌دار', 'ژرفاپیما', 'دریاسرشت'],
  apocalyptic: ['خاکسترشکن', 'زنگارپوش', 'فولادجان', 'توفان‌گرد', 'شن‌نشین', 'آتش‌پوی'],
  dreams: ['خیال‌باف', 'مهتاب‌رو', 'ابرپیما', 'آینه‌ساز', 'رویاشکن', 'شب‌فروز'],
  celestial: ['بال‌فجر', 'تاج‌نور', 'خورشیدبال', 'افلاک‌تاب', 'سحرخیز', 'زرین‌هاله'],
  shadow: ['سایه‌گزار', 'تیغ‌خاموش', 'شب‌شکار', 'ابسیدین', 'مه‌گام', 'گرگ‌ومیش'],
};

const UNIVERSAL_MYTHIC_EPITHETS: readonly string[] = [
  'پاسدار فجر',
  'ستاره‌تاز',
  'کوه‌پیکر',
  'تیغ‌سحر',
  'خورشیدپناه',
  'آسمان‌پیما',
  'شعله‌ور',
  'دژبان',
  'سپیدبال',
  'آهنین‌دل',
  'دریاشکاف',
  'اخترشناس',
  'پیمان‌دار',
  'آذرین',
  'سنگ‌شکن',
  'بامداد',
  'رعدآفرین',
  'نیلوفری',
];

const PERSIAN_ORDINALS: readonly string[] = [
  'یکم',
  'دوم',
  'سوم',
  'چهارم',
  'پنجم',
  'ششم',
  'هفتم',
  'هشتم',
  'نهم',
  'دهم',
  'یازدهم',
  'دوازدهم',
];

// رجیستری زمان اجرا جهت تضمین مطلق عدم تکرار نام و داستان در طول نشست
const sessionUsedHeroNames = new Set<string>();
const sessionUsedBackstories = new Set<string>();

function normalizeUniqueKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function hashStringDeterministic(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function shuffleCopy<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function collectUsedNames(
  existingHeroes?: readonly Pick<Hero, 'name' | 'backstory'>[],
  extraExcluded?: readonly string[],
): Set<string> {
  const used = new Set<string>(sessionUsedHeroNames);
  if (existingHeroes) {
    for (const h of existingHeroes) {
      if (h?.name) {
        const key = normalizeUniqueKey(h.name);
        used.add(key);
        sessionUsedHeroNames.add(key);
      }
    }
  }
  if (extraExcluded) {
    for (const raw of extraExcluded) {
      if (raw) used.add(normalizeUniqueKey(raw));
    }
  }
  return used;
}

function collectUsedBackstories(
  existingHeroes?: readonly Pick<Hero, 'name' | 'backstory'>[],
): Set<string> {
  const used = new Set<string>(sessionUsedBackstories);
  if (existingHeroes) {
    for (const h of existingHeroes) {
      if (h?.backstory) {
        const key = normalizeUniqueKey(h.backstory);
        used.add(key);
        sessionUsedBackstories.add(key);
      }
    }
  }
  return used;
}

/**
 * تولید نام غیرتکراری با ترکیب بانک اسامی اساطیری و القاب منحصربه‌فرد
 * تضمین می‌کند هیچ دو قهرمانی هرگز نام تکراری نداشته باشند.
 */
function generateUniqueHeroName(
  archetype: LegacySeedId,
  existingHeroes?: readonly Pick<Hero, 'name' | 'backstory'>[],
  preferredFirstNames: readonly string[] = [],
  excludedNames: readonly string[] = [],
): string {
  const used = collectUsedNames(existingHeroes, excludedNames);
  const pool = SEED_HERO_POOLS[archetype];
  const archetypeEpithets = MYTHIC_EPITHETS_BY_ARCHETYPE[archetype];

  const firstNames = shuffleCopy(
    Array.from(new Set([...preferredFirstNames, ...pool.names, ...MYTHIC_UNIVERSAL_FIRST_NAMES])),
  );
  const epithets = shuffleCopy(
    Array.from(new Set([...archetypeEpithets, ...UNIVERSAL_MYTHIC_EPITHETS])),
  );

  // ۱. اولویت اول: ترکیب اسم اساطیری + لقب اختصاصی (فضای ترکیبی بیش از ۴۰۰۰ نام یکتا)
  for (const first of firstNames) {
    for (const ep of epithets) {
      const candidate = `${first} ${ep}`.trim().slice(0, 80);
      const norm = normalizeUniqueKey(candidate);
      if (!used.has(norm)) {
        sessionUsedHeroNames.add(norm);
        return candidate;
      }
    }
  }

  // ۲. پشتیبان تضمینی با پسوند ترتیبی اساطیری در صورت پر شدن تمام ترکیب‌های دوکلمه‌ای
  const baseFirst = firstNames[0] ?? 'آریون';
  const baseEpithet = epithets[0] ?? 'جاویدنام';
  let ordinalIndex = 0;
  while (ordinalIndex < 1000) {
    const suffix =
      ordinalIndex < PERSIAN_ORDINALS.length
        ? PERSIAN_ORDINALS[ordinalIndex]
        : `نسل ${(ordinalIndex + 1).toLocaleString('fa-IR')}`;
    const candidate = `${baseFirst} ${baseEpithet} ${suffix}`.slice(0, 80);
    const norm = normalizeUniqueKey(candidate);
    if (!used.has(norm)) {
      sessionUsedHeroNames.add(norm);
      return candidate;
    }
    ordinalIndex += 1;
  }

  const fallback = `${baseFirst} ${Date.now().toString(36).slice(-4)}`.slice(0, 80);
  sessionUsedHeroNames.add(normalizeUniqueKey(fallback));
  return fallback;
}

function describePlanetEra(era: number): { label: string; atmosphere: string } {
  const safeEra = Math.max(1, Math.floor(Number.isFinite(era) ? era : 1));
  const eraFa = safeEra.toLocaleString('fa-IR');
  if (safeEra === 1) {
    return {
      label: `عصر ${eraFa} (سپیده‌دم پیدایش)`,
      atmosphere: 'هنگامی که نخستین آتشگاه‌ها و برج‌های دیده‌بانی بر خاک تازه شکل می‌گرفتند',
    };
  }
  if (safeEra === 2) {
    return {
      label: `عصر ${eraFa} (بیداری تمدن)`,
      atmosphere: 'در روزگاری که قبیله‌ها دیوارهای نخستین شهرها را با سنگ و سوگند بنا می‌کردند',
    };
  }
  if (safeEra === 3) {
    return {
      label: `عصر ${eraFa} (عصر دژها و پیمان‌ها)`,
      atmosphere: 'در بحبوحه رقابت قلمروها و کشف اسرار کهن در دل کوهستان‌ها و دره‌ها',
    };
  }
  if (safeEra === 4) {
    return {
      label: `عصر ${eraFa} (رستاخیز خرد)`,
      atmosphere: 'زمانی که رصدخانه‌ها، کتابخانه‌های زنده و کارگاه‌های کیمیاگری سرنوشت سیاره را دگرگون کردند',
    };
  }
  if (safeEra === 5) {
    return {
      label: `عصر ${eraFa} (شکوه طلایی)`,
      atmosphere: 'در اوج شکوفایی تمدن، آنگاه که پرچم‌های امپراتوری بر فراز قله‌ها و اقیانوس‌ها به اهتزاز درآمد',
    };
  }
  return {
    label: `عصر ${eraFa} (عروج کیهانی)`,
    atmosphere: 'در دورانی که دروازه‌های ستارگان گشوده شد و سرنوشت این دنیا با کهکشان گره خورد',
  };
}

type NarrativeRaceBucket = 'human' | 'elf' | 'dragon' | 'angel' | 'cyborg' | 'orc' | 'alien';

function resolveNarrativeRaceBucket(race: string): NarrativeRaceBucket {
  const n = (race || '').toLowerCase();
  if (
    n.includes('فرشته') ||
    n.includes('والکیری') ||
    n.includes('ستاره') ||
    n.includes('نوران') ||
    n.includes('خورشید') ||
    n.includes('پری') ||
    n.includes('سیمرغ') ||
    n.includes('پگاسوس') ||
    n.includes('گارودا') ||
    n.includes('کیتسونه') ||
    n.includes('تپ‌اختر') ||
    n.includes('ابرنواختر') ||
    n.includes('کرم‌چاله')
  ) {
    return 'angel';
  }
  if (
    n.includes('اژدها') ||
    n.includes('لویاتان') ||
    n.includes('کیمرا') ||
    n.includes('سوسمار') ||
    n.includes('گریفین') ||
    n.includes('اسفینکس') ||
    n.includes('ویورن')
  ) {
    return 'dragon';
  }
  if (
    n.includes('سایبورگ') ||
    n.includes('اندروید') ||
    n.includes('سینتتیک') ||
    n.includes('اتوماتون') ||
    n.includes('ترابشر') ||
    n.includes('مکانیک') ||
    n.includes('رپلیکانت') ||
    n.includes('پادمایه') ||
    n.includes('اگزوآهن') ||
    n.includes('هولوگرام') ||
    n.includes('لیزرپرتو') ||
    n.includes('پهپاد') ||
    n.includes('چرخ‌زمان')
  ) {
    return 'cyborg';
  }
  if (
    n.includes('الف') ||
    n.includes('آتلانتی') ||
    n.includes('سیرن') ||
    n.includes('سنتور') ||
    n.includes('ناگا') ||
    n.includes('تریتون') ||
    n.includes('مرجان') ||
    n.includes('گیاه')
  ) {
    return 'elf';
  }
  if (
    n.includes('اورک') ||
    n.includes('غول') ||
    n.includes('ترول') ||
    n.includes('دورف') ||
    n.includes('دیو') ||
    n.includes('مینوتور') ||
    n.includes('نوم') ||
    n.includes('کوبولد') ||
    n.includes('گارگویل')
  ) {
    return 'orc';
  }
  if (
    n.includes('بیگانه') ||
    n.includes('ژرفانشین') ||
    n.includes('حشره') ||
    n.includes('قارچ') ||
    n.includes('سایه') ||
    n.includes('هیبرید') ||
    n.includes('اسکلت') ||
    n.includes('لیچ') ||
    n.includes('هارپی')
  ) {
    return 'alien';
  }
  return 'human';
}

const RACE_ORIGIN_SCENES: Record<NarrativeRaceBucket, readonly string[]> = {
  human: [
    'در کارگاه‌های زره‌سازی دژهای مرزی و زیر برق کوره فولاد پرورش یافت',
    'در خانواده‌ای از دیده‌بانان کهن که نسل‌به‌نسل مرزهای سیاره را پاس می‌داشتند بالید',
    'از میان تالارهای سنگی و میدان‌های نبرد سخت‌گذر سر برآورد',
    'در بندرگاه‌های طوفانی و دژهای بلند بشری آبدیده شد',
    'در سایه برج‌های دیده‌بانی و در کنار پیشگامان نخستین شهرها بزرگ شد',
  ],
  elf: [
    'زیر سایه‌سار درختان نقره‌ای و در مه صبحگاهی بیشه‌های کهن الفی چشم به جهان گشود',
    'در میان رازداران جنگل‌های زمردین، هنر تیراندازی و شنیدن نجوای باد را آموخت',
    'در معابد شاخه‌باف و چشمه سارهای مهتابی الف‌ها با نظم طبیعت هم‌عهد شد',
    'در تالارهای بلورین و پل‌های معلق بیشه‌های باستانی پرورش یافت',
    'از تبار دیده‌بانان چابک جنگل‌های بلند بود که پیش از طلوع، مسیر ستارگان را می‌خواندند',
  ],
  dragon: [
    'بر فراز قله‌های آتشفشانی و میان شکاف‌های گدازه‌ای اژدهایان از تخم بیرون آمد',
    'در غارهای ابسیدینی که از نفس آتشین نیاکان اژدها می‌درخشیدند بال و پر گشود',
    'در طوفان‌های گوگردی و آسمان‌های سرخ، پرواز بر فراز ابرها را مشق کرد',
    'از دودمان اژدهایان کهن بود که نگهبانی از رگه‌های آتش زیرزمینی را بر دوش داشتند',
    'در میان صخره‌های سوزان و آشیانه‌های بلند کوهستان، خشم و وقار نیاکانش را به ارث برد',
  ],
  angel: [
    'از قلب سحابی‌های زرین و دژهای معلق نورانی بر خاک سیاره فرود آمد',
    'در سرودخانه‌های افلاک و زیر هاله ستارگان سپید، بال‌های پرمانندش را گشود',
    'هنگام طلوع خورشید دوگانه از شکاف ابرهای روشن پدیدار شد تا تعادل را پاس بدارد',
    'در محراب‌های بلورین آسمان پرورش یافت و نور فجر را در رگ‌های خود جای داد',
    'از صفوف نگهبانان سپیدبال بود که برای نجات سرزمین‌های زمینی سوگند فداکاری خورد',
  ],
  cyborg: [
    'در قلب کارخانه‌های مداری و آزمایشگاه‌های تیتانیومی با پیوند هوش انسانی و فولاد بیدار شد',
    'پس از نبردی سهمگین، بدن آسیب‌دیده‌اش با راکتور قوسی و چشم لیزری بازآفرینی شد',
    'در تالارهای زیرزمینی کلان‌شهرهای فلزی، نخستین کدهای آگاهی مستقل خود را نوشت',
    'به‌عنوان شاهکار مهندسی کوانتومی، برای هدایت خطوط مقدم و شکستن محاصره‌ها ساخته شد',
    'از دل شبکه‌های پرنوسان نئون و کارگاه‌های دقیق سایبرنتیک با چشمی تیزبین برخاست',
  ],
  orc: [
    'در اردوگاه‌های آهنین و دشت‌های سخت‌گذر، با نبرد تن‌به‌تن در برابر هیولاها قد کشید',
    'در پای کوره‌های سنگی قبایل جنگجو، نخستین سلاح سنگین خود را با دست‌هایش آهنگری کرد',
    'در گذرگاه‌های صخره‌ای و در میان طبل‌های رزم قبیله، شجاعتش زبانزد همگان شد',
    'از نسل پهلوانان پرصلابت کوهستان بود که هرگز گامی از میدان نبرد پس نگذاشتند',
    'در شکارگاه‌های پرخطر و شب‌های یخبندان با اراده‌ای شکست‌ناپذیر آبدیده شد',
  ],
  alien: [
    'از دل ژرفناهای بلورین و شبکه‌های هم‌زیست بیگانه با ادراکی فراتر از زمان برخاست',
    'در دالان‌های درخشان قارچ‌زارها و غارهای مغناطیسی، پیوند ذهنی با کیهان را کشف کرد',
    'از اعماق اقیانوس‌های مه‌آلود و گودال‌های پررمزوراز به سطح سیاره قدم گذاشت',
    'با چشمان مرکب و حسگرهای کیهانی، ارتعاشات پنهان سیاره را پیش از دیگران دریافت کرد',
    'در میان سازه‌های زیست‌فناورانه کهن، مأموریت پاسداری از توازن زیستی را برگزید',
  ],
};

const CLASS_CRUCIBLE_ARCS: Record<HeroRole, readonly string[]> = {
  warrior: [
    'در آزمون‌های خونین رزم، با شکست دادن سه نگهبان نامدار ردای «{class}» را از آن خود کرد',
    'هنگامی که یورش ناگهانی دشمنان تا دروازه رسید، یک‌تنه صف شکن شد و نامش به‌عنوان «{class}» جاودانه گشت',
    'سال‌ها در نبردهای تن‌به‌تن و محاصره‌های دشوار، فنون شمشیر و تاکتیک «{class}» را به کمال رساند',
    'زیر نظر کهنه‌سربازان گمنام، هنر حمله برق‌آسا و رهبری خط مقدم را در جامه «{class}» فرا گرفت',
    'در نبردی سرنوشت‌ساز زیر باران تیر و آتش، پرچم سقوط‌کرده ارتش را برافراشت و مقام «{class}» یافت',
  ],
  mage: [
    'پس از هفت شبانه‌روز مکاشفه در کتابخانه ممنوعه، توانست جریان انرژی پنهان را در قالب «{class}» مهار کند',
    'در میانه طوفانی از آذرخش‌های کیهانی، شکاف انرژی را با اراده خویش بست و به مقام «{class}» رسید',
    'راز پیوند میان عنصرهای بنیادین و ذهن را در سکوت برج‌های کهن گشود و لباس «{class}» بر تن کرد',
    'با شکستن طلسمی باستانی که دشت‌های پیرامون را می‌بلعید، به‌عنوان «{class}» برگزیده شد',
    'از ژرفای خواب‌های کیهانی و تالارهای رمزآلود با تسلطی کم‌نظیر در هنر «{class}» بازگشت',
  ],
  researcher: [
    'با رمزگشایی از الواح باستانی و نقشه‌های ستاره‌ای، راه‌های تازه‌ای برای شکوفایی تمدن در جایگاه «{class}» گشود',
    'در آزمایشگاه‌های شبانه‌روزی، میان علم کهن و فناوری نو پلی زد و عنوان «{class}» را به دست آورد',
    'هنگامی که بحرانی ناشناخته منابع سیاره را تهدید می‌کرد، طرح نجات‌بخش او به‌عنوان «{class}» همگان را نجات داد',
    'سال‌ها به کاوش در ویرانه‌های پیشینیان پرداخت تا در کسوت «{class}» دانش گمشده را زنده کند',
    'با رصد دقیق مدارها و زیست‌بوم سیاره، اسرار تحول نسل‌ها را در قامت «{class}» آشکار ساخت',
  ],
  guardian: [
    'در شبی که دیوارهای شهر در آستانه فروپاشی بود، با سپر و اراده‌اش راه مهاجمان را بست و «{class}» لقب گرفت',
    'سوگند خورد پیش از آنکه آسیبی به مردم و کاروان‌ها برسد، در مقام «{class}» نخستین سپر سیاره باشد',
    'با بازسازی برج‌های دفاعی و آموزش نگهبانان جوان، ستون استوار امنیت در جامه «{class}» شد',
    'در بحران قحطی و هجوم درندگان، پناهگاه‌های امن ساخت و اعتماد تمامی قبایل را به‌عنوان «{class}» جلب کرد',
    'سال‌ها در گذرگاه‌های مه‌آلود کشیک داد و با هوشیاری بی‌نظیرش به «{class}» نامدار تبدیل شد',
  ],
};

const OATH_FINALES: readonly string[] = [
  'اکنون با بیدار کردن نیروی «{ability}»، عهد بسته است سرنوشت «{planet}» را از دل توفان‌ها به پیروزی برساند.',
  'امروز با تکیه بر مهارت «{ability}»، در خط مقدم «{planet}» ایستاده تا سایه شکست هرگز بر این سرزمین نیفتد.',
  'تسلط او بر «{ability}» باعث شده نامش در تالارهای «{planet}» به‌عنوان امید روزهای سرنوشت‌ساز نجوا شود.',
  'او قدرت «{ability}» را نه برای شکوه فردی، بلکه برای جاودانگی و سربلندی مردم «{planet}» به کار می‌گیرد.',
  'با درخشش نیروی «{ability}» در دستانش، فصل تازه‌ای از حماسه و افتخار را در تاریخ «{planet}» رقم می‌زند.',
  'هر جا که نبردی دشوار در «{planet}» در بگیرد، طنین «{ability}» نشانه حضور شکست‌ناپذیر اوست.',
];

interface BackstoryParams {
  idSeed: string;
  name: string;
  title: string;
  race: string;
  heroClass: string;
  role: HeroRole;
  ability: string;
  rarity: HeroRarity;
  era: number;
  planetName: string;
  knowledgeLevel: number;
  parentName?: string;
  nativeCityName?: string;
  existingBackstories?: ReadonlySet<string>;
}

function generateUniqueHeroBackstory(params: BackstoryParams): string {
  const raceBucket = resolveNarrativeRaceBucket(params.race);
  const eraInfo = describePlanetEra(params.era);
  const origins = RACE_ORIGIN_SCENES[raceBucket];
  const crucibles = CLASS_CRUCIBLE_ARCS[params.role];
  const finales = OATH_FINALES;

  const baseHash = hashStringDeterministic(
    `${params.idSeed}|${params.name}|${params.race}|${params.heroClass}|${params.era}|${params.ability}`,
  );

  const rarityTag =
    params.rarity === 'mythic'
      ? 'با هاله‌ای اسطوره‌ای و نادر'
      : params.rarity === 'legendary'
        ? 'با اقبالی افسانه‌ای'
        : params.rarity === 'epic'
          ? 'با عزمی حماسی'
          : params.rarity === 'rare'
            ? 'با استعدادی کم‌نظیر'
            : 'با اراده‌ای پولادین';

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const h = baseHash + attempt * 7919;
    const origin = origins[h % origins.length];
    const crucibleRaw = crucibles[Math.floor(h / 7) % crucibles.length];
    const crucible = crucibleRaw.replace(/\{class\}/g, params.heroClass);
    const finaleRaw = finales[Math.floor(h / 31) % finales.length];
    const finale = finaleRaw
      .replace(/\{ability\}/g, params.ability)
      .replace(/\{planet\}/g, params.planetName);

    let intro: string;
    if (params.parentName) {
      intro = `در ${eraInfo.label} سیاره «${params.planetName}»، ${eraInfo.atmosphere}، «${params.name}» (${params.title}) به‌عنوان وارث «${params.parentName}» از تبار «${params.race}» و ${rarityTag} پا به عرصه گذاشت؛ او ${origin}.`;
    } else if (params.nativeCityName) {
      intro = `در ${eraInfo.label} سیاره «${params.planetName}»، ${eraInfo.atmosphere}، «${params.name}» از شهر «${params.nativeCityName}» و تبار «${params.race}» ${rarityTag} برخاست؛ او ${origin}.`;
    } else {
      intro = `در ${eraInfo.label} سیاره «${params.planetName}» و هم‌زمان با سطح دانش ${params.knowledgeLevel.toLocaleString('fa-IR')}، ${eraInfo.atmosphere}، «${params.name}» از تبار «${params.race}» ${rarityTag} ظهور کرد؛ او ${origin}.`;
    }

    const candidate = `${intro} ${crucible}. ${finale}`.slice(0, 900);
    const norm = normalizeUniqueKey(candidate);
    if (!params.existingBackstories?.has(norm) && !sessionUsedBackstories.has(norm)) {
      sessionUsedBackstories.add(norm);
      return candidate;
    }
  }

  const fallbackStory = `در ${eraInfo.label} سیاره «${params.planetName}»، «${params.name}» (${params.title}) از نژاد «${params.race}» در کسوت «${params.heroClass}» برخاست و با نیروی «${params.ability}» سرنوشت تازه‌ای برای این سرزمین رقم زد.`.slice(
    0,
    900,
  );
  sessionUsedBackstories.add(normalizeUniqueKey(fallbackStory));
  return fallbackStory;
}

export function generateHero(
  seedId: SeedId,
  knowledgeLevel: number,
  context?: HeroGenerationContext,
): Hero {
  const safeKnowledge = Math.max(1, Math.floor(Number.isFinite(knowledgeLevel) ? knowledgeLevel : 1));
  const concreteSeed = resolveSeedId(seedId);
  const archetype = toArchetypeSeedId(concreteSeed);
  const pool = SEED_HERO_POOLS[archetype];
  const skin = getSeedSkin(concreteSeed);
  const rarity = determineRarity(safeKnowledge);

  const basePower = 15 + safeKnowledge * 12;
  const variance = 0.85 + Math.random() * 0.3;
  const power = Math.round(basePower * RARITY_MULTIPLIER[rarity] * variance);
  const initialAge = 18 + Math.floor(Math.random() * 9);

  const customAbilities = [
    ...SEED_ABILITIES[archetype],
    `مهار ${skin.variables.energy.name}`,
    `خشم ${skin.variables.power.name}`,
  ];
  const chosenClass = pickRandom(pool.classes);
  const chosenRole = resolveHeroRole(chosenClass);
  const civRaceHint = context?.civilizationRaceId?.trim() || context?.civilizationRace?.trim();
  const civHintProfile = civRaceHint ? resolveHeroRaceProfile(civRaceHint) : null;
  let chosenRace: string;
  let inheritedRaceId: string;

  if (civRaceHint && civHintProfile?.isCanonical) {
    inheritedRaceId = civHintProfile.raceId;
    chosenRace = civHintProfile.persianName;
  } else if (civRaceHint) {
    chosenRace = context?.civilizationRace?.trim() || civHintProfile?.persianName || civRaceHint;
    inheritedRaceId = resolveInheritedUnitRaceId(undefined, civRaceHint);
  } else {
    const recruitSeed =
      typeof context?.recruitSeed === 'number' && Number.isFinite(context.recruitSeed)
        ? context.recruitSeed
        : Math.floor(Math.random() * 1_000_000_000);
    inheritedRaceId = pickRecruitableRaceId(recruitSeed);
    chosenRace = resolveHeroRaceProfile(inheritedRaceId).persianName;
  }
  const chosenTitle = pickRandom([...pool.titles, `نگهبان ${skin.title}`]);
  const chosenAbility = pickRandom(customAbilities).slice(0, 140);
  const heroId = generateHeroId();
  const uniqueName = generateUniqueHeroName(archetype, context?.existingHeroes);
  const eraAtCreation = Math.max(1, Math.floor(context?.era ?? 1));
  const planetName = (context?.planetName || 'سیاره مادری').trim();
  const existingBackstories = collectUsedBackstories(context?.existingHeroes);

  const backstory = generateUniqueHeroBackstory({
    idSeed: heroId,
    name: uniqueName,
    title: chosenTitle,
    race: chosenRace,
    heroClass: chosenClass,
    role: chosenRole,
    ability: chosenAbility,
    rarity,
    era: eraAtCreation,
    planetName,
    knowledgeLevel: safeKnowledge,
    existingBackstories,
  });

  return {
    id: heroId,
    name: uniqueName,
    title: chosenTitle,
    race: chosenRace,
    raceId: inheritedRaceId,
    heroClass: chosenClass,
    role: chosenRole,
    level: 1,
    maxLevel: HERO_DEFAULT_MAX_LEVEL,
    xp: 0,
    power,
    age: initialAge,
    ability: chosenAbility,
    rarity,
    seedId: concreteSeed,
    knowledgeLevelAtCreation: safeKnowledge,
    eraAtCreation,
    backstory,
    createdAt: new Date().toISOString(),
  };
}

const NATIVE_HERO_NAMES = [
  'برونتس',
  'آرگس',
  'استروپس',
  'کایرون',
  'هیپریون',
  'آتلاس',
  'تالیس',
  'دریان',
  'رادمهر',
  'تورج',
  'سورن',
  'اردشیر',
  'کاسپین',
  'ویستا',
  'پانته‌آ',
  'آریوبرزن',
];

function pickClassAndRoleForNativeCity(specialty: string): {
  heroClass: string;
  role: HeroRole;
} {
  const s = specialty;
  if (s.includes('دفاع') || s.includes('سپر') || s.includes('دژ') || s.includes('پناهگاه')) {
    return { heroClass: 'نگهبان دژ', role: 'guardian' };
  }
  if (s.includes('دانش') || s.includes('حکمت') || s.includes('هوش') || s.includes('فناوری')) {
    return { heroClass: 'حکیم و محقق', role: 'researcher' };
  }
  if (s.includes('مانا') || s.includes('جادو') || s.includes('انرژی') || s.includes('کیمیا')) {
    return { heroClass: 'جادوگر قبیله', role: 'mage' };
  }
  return { heroClass: 'پهلوان میدان', role: 'warrior' };
}

/**
 * استخدام قهرمان اختصاصی از یک نژاد بومی جذب‌شده (متحد یا فتح‌شده)
 */
export function generateNativeRaceHero(
  seedId: SeedId,
  nativeCity: NativeCitySpec,
  knowledgeLevel: number,
  context?: HeroGenerationContext,
): Hero {
  const safeKnowledge = Math.max(
    1,
    Math.floor(Number.isFinite(knowledgeLevel) ? knowledgeLevel : 1),
  );
  const concreteSeed = resolveSeedId(seedId);
  const archetype = toArchetypeSeedId(concreteSeed);
  const rarity = determineRarity(safeKnowledge + Math.floor(nativeCity.unlockLevel / 2));

  const basePower = 18 + safeKnowledge * 12 + nativeCity.unlockLevel * 6;
  const variance = 0.9 + Math.random() * 0.25;
  const power = Math.round(basePower * RARITY_MULTIPLIER[rarity] * variance);
  const initialAge = 20 + Math.floor(Math.random() * 10);
  const { heroClass, role } = pickClassAndRoleForNativeCity(nativeCity.specialty);

  const heroId = generateHeroId();
  const chosenName = generateUniqueHeroName(
    archetype,
    context?.existingHeroes,
    NATIVE_HERO_NAMES,
  );
  const nativeRaceProfile = resolveHeroRaceProfile(nativeCity.raceName);
  const chosenTitle = `سردار ${nativeCity.raceName}`.slice(0, 100);
  const chosenRace = nativeRaceProfile.isCanonical
    ? nativeRaceProfile.persianName
    : nativeCity.raceName.slice(0, 80);
  const inheritedRaceId = nativeRaceProfile.isCanonical
    ? nativeRaceProfile.raceId
    : resolveInheritedUnitRaceId(
        chosenRace,
        context?.civilizationRaceId ?? context?.civilizationRace,
      );
  const chosenAbility = `${nativeCity.specialty} (${nativeCity.raceName})`.slice(0, 140);
  const eraAtCreation = Math.max(1, Math.floor(context?.era ?? 1));
  const planetName = (context?.planetName || 'سیاره مادری').trim();
  const existingBackstories = collectUsedBackstories(context?.existingHeroes);

  const backstory = generateUniqueHeroBackstory({
    idSeed: heroId,
    name: chosenName,
    title: chosenTitle,
    race: chosenRace,
    heroClass,
    role,
    ability: chosenAbility,
    rarity,
    era: eraAtCreation,
    planetName,
    knowledgeLevel: safeKnowledge,
    nativeCityName: nativeCity.name,
    existingBackstories,
  });

  return {
    id: heroId,
    name: chosenName,
    title: chosenTitle,
    race: chosenRace,
    raceId: inheritedRaceId,
    heroClass,
    role,
    level: 1,
    maxLevel: HERO_DEFAULT_MAX_LEVEL,
    xp: 0,
    power,
    age: initialAge,
    ability: chosenAbility,
    rarity,
    seedId: concreteSeed,
    knowledgeLevelAtCreation: safeKnowledge,
    eraAtCreation,
    backstory,
    createdAt: new Date().toISOString(),
  };
}

export function generateDescendantHero(
  parent: Hero,
  knowledgeLevel: number,
  context?: HeroGenerationContext,
): Hero {
  const safeKnowledge = Math.max(1, Math.floor(Number.isFinite(knowledgeLevel) ? knowledgeLevel : 1));
  const concreteSeed: ConcreteSeedId = resolveSeedId(parent.seedId);
  const archetype = toArchetypeSeedId(concreteSeed);

  const heroId = generateHeroId();
  const childName = generateUniqueHeroName(
    archetype,
    context?.existingHeroes,
    [],
    [parent.name],
  );

  const parentBaseAbility = (parent.ability || getDefaultHeroAbility(concreteSeed))
    .replace(/^ترکیب:\s*/, '')
    .split(' + ')[0]
    .trim();
  const partnerAbilities = SEED_ABILITIES[archetype].filter(
    (ab) => ab !== parentBaseAbility,
  );
  const partnerAbility =
    partnerAbilities.length > 0
      ? pickRandom(partnerAbilities)
      : SEED_ABILITIES[archetype][0];

  const isMutated = Math.random() < 0.42;
  const newAbility = isMutated
    ? pickRandom(MUTATED_ABILITIES)
    : `ترکیب: ${parentBaseAbility} + ${partnerAbility}`.slice(0, 140);

  const rarity = determineRarity(safeKnowledge + 2);
  const basePower = 18 + safeKnowledge * 12;
  const inheritedPower = Math.round(parent.power * (0.95 + Math.random() * 0.2));
  const power = Math.max(
    inheritedPower,
    Math.round(basePower * RARITY_MULTIPLIER[rarity] * (0.9 + Math.random() * 0.25)),
  );
  const chosenTitle = pickRandom(DESCENDANT_TITLES);
  const resolvedRole = resolveHeroRole(parent.heroClass, parent.role);
  const eraAtCreation = Math.max(1, Math.floor(context?.era ?? parent.eraAtCreation ?? 1));
  const planetName = (context?.planetName || 'سیاره مادری').trim();
  const existingBackstories = collectUsedBackstories(context?.existingHeroes);

  const civRaceHint = context?.civilizationRaceId?.trim() || context?.civilizationRace?.trim();
  const parentDisplayProfile = resolveHeroDisplayRaceProfile(parent);
  const civHintProfile = civRaceHint ? resolveHeroRaceProfile(civRaceHint) : null;

  let inheritedRaceId: string;
  let resolvedRaceLabel: string;

  if (parentDisplayProfile.isCanonical && (parentDisplayProfile.raceId !== 'race_1' || !civRaceHint)) {
    inheritedRaceId = parentDisplayProfile.raceId;
    resolvedRaceLabel = parentDisplayProfile.persianName;
  } else if (civHintProfile?.isCanonical) {
    inheritedRaceId = civHintProfile.raceId;
    resolvedRaceLabel = civHintProfile.persianName;
  } else {
    inheritedRaceId = resolveInheritedUnitRaceId(parent.raceId ?? parent.race, civRaceHint);
    resolvedRaceLabel =
      civRaceHint && (!parent.race || parent.race === 'انسان')
        ? civHintProfile?.persianName || context?.civilizationRace?.trim() || civRaceHint
        : parentDisplayProfile.persianName || parent.race;
  }

  const backstory = generateUniqueHeroBackstory({
    idSeed: heroId,
    name: childName,
    title: chosenTitle,
    race: resolvedRaceLabel,
    heroClass: parent.heroClass,
    role: resolvedRole,
    ability: newAbility,
    rarity,
    era: eraAtCreation,
    planetName,
    knowledgeLevel: safeKnowledge,
    parentName: parent.name,
    existingBackstories,
  });

  return {
    id: heroId,
    name: childName,
    title: chosenTitle,
    race: resolvedRaceLabel,
    raceId: inheritedRaceId,
    heroClass: parent.heroClass,
    role: resolvedRole,
    level: 1,
    maxLevel: HERO_DEFAULT_MAX_LEVEL,
    xp: 0,
    power,
    age: 18,
    ability: newAbility,
    rarity,
    seedId: concreteSeed,
    knowledgeLevelAtCreation: safeKnowledge,
    eraAtCreation,
    backstory,
    createdAt: new Date().toISOString(),
  };
}

export function getSeedPrimaryRace(seedId: SeedId): string {
  const archetype = toArchetypeSeedId(seedId);
  return SEED_HERO_POOLS[archetype].races[0];
}

export function buildHeroBirthStory(hero: Hero, planetName: string, currentEra?: number): string {
  if (typeof hero.backstory === 'string' && hero.backstory.trim().length > 0) {
    return hero.backstory.trim();
  }
  // برای قهرمانان ذخیره‌شده قدیمی که هنوز فیلد backstory ندارند، داستان اختصاصی و قطعی بر اساس شناسه تولید می‌شود
  const ability = hero.ability || getDefaultHeroAbility(hero.seedId);
  const role = resolveHeroRole(hero.heroClass, hero.role);
  const era = Math.max(1, Math.floor(hero.eraAtCreation ?? currentEra ?? 1));
  const displayRace = resolveHeroDisplayRaceProfile(hero).persianName;
  return generateUniqueHeroBackstory({
    idSeed: hero.id,
    name: hero.name,
    title: hero.title,
    race: displayRace,
    heroClass: hero.heroClass,
    role,
    ability,
    rarity: hero.rarity,
    era,
    planetName,
    knowledgeLevel: hero.knowledgeLevelAtCreation || 1,
  });
}

