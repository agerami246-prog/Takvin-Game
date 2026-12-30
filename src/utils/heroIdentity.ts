import type { Hero, HeroRole } from '../types/game';

/**
 * Pure, deterministic Hero Identity & Progression Path system.
 * Derives canonical archetype paths, rank titles, milestone perks, and combat bonuses
 * solely from existing Hero fields for 100% backward compatibility with schemaVersion: 2 saves.
 */

export type HeroProgressionPath = 'vanguard' | 'striker' | 'arcanist' | 'tactician';

export const HERO_PROGRESSION_PATHS: readonly HeroProgressionPath[] = [
  'vanguard',
  'striker',
  'arcanist',
  'tactician',
] as const;

export const HERO_PROGRESSION_MILESTONES = [5, 10, 20, 35] as const;

export interface HeroPathMeta {
  path: HeroProgressionPath;
  labelFa: string;
  labelEn: string;
  badgeIcon: string;
  summaryFa: string;
}

export const HERO_PATH_METADATA: Record<HeroProgressionPath, HeroPathMeta> = {
  vanguard: {
    path: 'vanguard',
    labelFa: 'پیشتاز',
    labelEn: 'Vanguard',
    badgeIcon: '🛡️',
    summaryFa: 'سپربان خط مقدم با تمرکز بر دفاع و پایداری جان',
  },
  striker: {
    path: 'striker',
    labelFa: 'تهاجمی',
    labelEn: 'Striker',
    badgeIcon: '⚔️',
    summaryFa: 'مهاجم خط‌شکن با قدرت ضربه و شانس بحرانی بالا',
  },
  arcanist: {
    path: 'arcanist',
    labelFa: 'آرکانیست',
    labelEn: 'Arcanist',
    badgeIcon: '✨',
    summaryFa: 'بافنده انرژی و طلسم با آسیب جادویی و انفجار بحرانی',
  },
  tactician: {
    path: 'tactician',
    labelFa: 'تاکتیک‌دان',
    labelEn: 'Tactician',
    badgeIcon: '🧭',
    summaryFa: 'فرمانده متوازن با هماهنگی حمله، دفاع و دقت رزمی',
  },
};

export interface HeroRankTier {
  tierIndex: number;
  minLevel: number;
  titleFa: string;
  titleEn: string;
}

export const HERO_RANK_TIERS: readonly HeroRankTier[] = [
  { tierIndex: 0, minLevel: 1, titleFa: 'تازه‌کار', titleEn: 'Novice' },
  { tierIndex: 1, minLevel: 5, titleFa: 'کهنه‌کار', titleEn: 'Veteran' },
  { tierIndex: 2, minLevel: 10, titleFa: 'قهرمان', titleEn: 'Champion' },
  { tierIndex: 3, minLevel: 20, titleFa: 'جنگ‌سالار', titleEn: 'Warlord' },
  { tierIndex: 4, minLevel: 35, titleFa: 'اسطوره‌ای', titleEn: 'Mythic' },
] as const;

export interface HeroRankInfo {
  tierIndex: number;
  titleFa: string;
  titleEn: string;
  minLevel: number;
  nextRankLevel: number | null;
}

export interface HeroPathBonuses {
  attackMultiplier: number;
  defenseMultiplier: number;
  hpMultiplier: number;
  critBonus: number;
  unlockedPerks: string[];
  milestoneCount: number;
}

export type HeroIdentityInput = Partial<
  Pick<Hero, 'heroClass' | 'role' | 'seedId' | 'level' | 'maxLevel'>
>;

export interface HeroIdentityProfile {
  path: HeroProgressionPath;
  pathLabelFa: string;
  pathLabelEn: string;
  pathBadgeIcon: string;
  rank: HeroRankInfo;
  bonuses: HeroPathBonuses;
  nextMilestoneLevel: number | null;
  activePerkSummaryFa: string;
}

interface PathScalingProfile {
  attackPerLevel: number;
  attackPerMilestone: number;
  defensePerLevel: number;
  defensePerMilestone: number;
  hpPerLevel: number;
  hpPerMilestone: number;
  baseCritBonus: number;
  critPerMilestone: number;
  milestonePerksFa: readonly [string, string, string, string];
}

const MAX_EFFECTIVE_LEVEL_STEPS = 60;

const PATH_SCALING: Record<HeroProgressionPath, PathScalingProfile> = {
  vanguard: {
    attackPerLevel: 0.004,
    attackPerMilestone: 0.025,
    defensePerLevel: 0.012,
    defensePerMilestone: 0.08,
    hpPerLevel: 0.014,
    hpPerMilestone: 0.09,
    baseCritBonus: 0.02,
    critPerMilestone: 0.015,
    milestonePerksFa: [
      'سپر سنگی (+دفاع خط مقدم)',
      'استقامت پولادین (+پایداری جان)',
      'دژ تسخیرناپذیر (+دفع ضربه)',
      'نگهبان جاویدان (+اوج دفاع و جان)',
    ],
  },
  striker: {
    attackPerLevel: 0.014,
    attackPerMilestone: 0.09,
    defensePerLevel: 0.005,
    defensePerMilestone: 0.03,
    hpPerLevel: 0.007,
    hpPerMilestone: 0.04,
    baseCritBonus: 0.05,
    critPerMilestone: 0.035,
    milestonePerksFa: [
      'تیغ برق‌آسا (+قدرت ضربه)',
      'ضربه مهلک (+شانس بحرانی)',
      'شکارچی صفوف (+نفوذ تهاجمی)',
      'خشم افسانه‌ای (+اوج حمله و بحرانی)',
    ],
  },
  arcanist: {
    attackPerLevel: 0.013,
    attackPerMilestone: 0.085,
    defensePerLevel: 0.006,
    defensePerMilestone: 0.04,
    hpPerLevel: 0.006,
    hpPerMilestone: 0.035,
    baseCritBonus: 0.04,
    critPerMilestone: 0.03,
    milestonePerksFa: [
      'جریان اتر (+قدرت جادویی)',
      'پژواک طلسم (+انفجار بحرانی)',
      'هاله آرکین (+حفاظت و قدرت)',
      'استاد تکینگی (+اوج نیروی آرکین)',
    ],
  },
  tactician: {
    attackPerLevel: 0.009,
    attackPerMilestone: 0.06,
    defensePerLevel: 0.009,
    defensePerMilestone: 0.06,
    hpPerLevel: 0.01,
    hpPerMilestone: 0.06,
    baseCritBonus: 0.04,
    critPerMilestone: 0.025,
    milestonePerksFa: [
      'آرایش هوشمند (+تعادل رزمی)',
      'تحلیل میدان (+دقت بحرانی)',
      'فرماندهی برتر (+هماهنگی حمله و دفاع)',
      'نبوغ راهبردی (+اوج تسلط رزمی)',
    ],
  },
};

const ROLE_TO_PATH: Record<HeroRole, HeroProgressionPath> = {
  guardian: 'vanguard',
  warrior: 'striker',
  mage: 'arcanist',
  researcher: 'tactician',
};

const CLASS_PATH_KEYWORDS: ReadonlyArray<{
  path: HeroProgressionPath;
  keywords: readonly string[];
}> = [
  {
    path: 'tactician',
    keywords: [
      'tactician',
      'researcher',
      'تاکتیک',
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
    path: 'vanguard',
    keywords: [
      'vanguard',
      'guardian',
      'پیشتاز',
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
    path: 'striker',
    keywords: [
      'striker',
      'warrior',
      'تهاجمی',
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
    path: 'arcanist',
    keywords: [
      'arcanist',
      'mage',
      'آرکانیست',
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

const SEED_PATH_FALLBACK: ReadonlyArray<{
  path: HeroProgressionPath;
  tokens: readonly string[];
}> = [
  { path: 'striker', tokens: ['norse', 'apocalyptic', 'mythic', 'shadow', 'war', 'fire', 'blood'] },
  { path: 'vanguard', tokens: ['celestial', 'steampunk', 'atlantis', 'stone', 'iron', 'titan'] },
  { path: 'tactician', tokens: ['science', 'cyberpunk', 'egyptian', 'quantum', 'tech', 'mech'] },
  { path: 'arcanist', tokens: ['magic', 'mystic', 'cthulhu', 'dreams', 'arcane', 'void'] },
];

function sanitizeLevel(level: number | undefined): number {
  if (typeof level !== 'number' || !Number.isFinite(level)) {
    return 1;
  }
  return Math.max(1, Math.floor(level));
}

function round4(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Number(value.toFixed(4));
}

function isHeroProgressionPath(value: unknown): value is HeroProgressionPath {
  return (
    value === 'vanguard' ||
    value === 'striker' ||
    value === 'arcanist' ||
    value === 'tactician'
  );
}

/**
 * Deterministically maps any existing or legacy hero to a canonical HeroProgressionPath
 * using role -> heroClass keywords -> seedId element fallback.
 */
export function resolveHeroProgressionPath(
  hero?: Pick<HeroIdentityInput, 'role' | 'heroClass' | 'seedId'> | null,
): HeroProgressionPath {
  if (!hero) {
    return 'arcanist';
  }

  if (hero.role && Object.prototype.hasOwnProperty.call(ROLE_TO_PATH, hero.role)) {
    return ROLE_TO_PATH[hero.role];
  }

  const normalizedClass =
    typeof hero.heroClass === 'string' ? hero.heroClass.trim().toLowerCase() : '';
  if (normalizedClass.length > 0) {
    for (const entry of CLASS_PATH_KEYWORDS) {
      if (entry.keywords.some((kw) => normalizedClass.includes(kw.toLowerCase()))) {
        return entry.path;
      }
    }
  }

  const normalizedSeed = typeof hero.seedId === 'string' ? hero.seedId.trim().toLowerCase() : '';
  if (normalizedSeed.length > 0) {
    for (const entry of SEED_PATH_FALLBACK) {
      if (entry.tokens.some((token) => normalizedSeed.includes(token))) {
        return entry.path;
      }
    }
  }

  return 'arcanist';
}

/**
 * Returns the hero's Persian & English rank title and tier index for a given level.
 */
export function getHeroRankTitle(level: number): HeroRankInfo {
  const safeLevel = sanitizeLevel(level);

  let matchedIndex = 0;
  for (let i = 0; i < HERO_RANK_TIERS.length; i += 1) {
    if (safeLevel >= HERO_RANK_TIERS[i].minLevel) {
      matchedIndex = i;
    } else {
      break;
    }
  }

  const tier = HERO_RANK_TIERS[matchedIndex];
  const nextTier = HERO_RANK_TIERS[matchedIndex + 1];

  return {
    tierIndex: tier.tierIndex,
    titleFa: tier.titleFa,
    titleEn: tier.titleEn,
    minLevel: tier.minLevel,
    nextRankLevel: nextTier ? nextTier.minLevel : null,
  };
}

/**
 * Returns deterministic combat stat multipliers and unlocked Persian milestone perks
 * for the given progression path and hero level.
 */
export function getHeroPathBonuses(
  path: HeroProgressionPath,
  level: number,
): HeroPathBonuses {
  const safePath: HeroProgressionPath = isHeroProgressionPath(path) ? path : 'arcanist';
  const safeLevel = sanitizeLevel(level);
  const scaling = PATH_SCALING[safePath];

  let milestoneCount = 0;
  const unlockedPerks: string[] = [];

  for (let i = 0; i < HERO_PROGRESSION_MILESTONES.length; i += 1) {
    if (safeLevel >= HERO_PROGRESSION_MILESTONES[i]) {
      milestoneCount += 1;
      unlockedPerks.push(scaling.milestonePerksFa[i]);
    }
  }

  const effectiveSteps = Math.min(MAX_EFFECTIVE_LEVEL_STEPS, safeLevel - 1);

  const attackMultiplier = Math.max(
    1,
    round4(1 + effectiveSteps * scaling.attackPerLevel + milestoneCount * scaling.attackPerMilestone),
  );
  const defenseMultiplier = Math.max(
    1,
    round4(
      1 + effectiveSteps * scaling.defensePerLevel + milestoneCount * scaling.defensePerMilestone,
    ),
  );
  const hpMultiplier = Math.max(
    1,
    round4(1 + effectiveSteps * scaling.hpPerLevel + milestoneCount * scaling.hpPerMilestone),
  );
  const critBonus = Math.min(
    0.5,
    Math.max(0, round4(scaling.baseCritBonus + milestoneCount * scaling.critPerMilestone)),
  );

  return {
    attackMultiplier,
    defenseMultiplier,
    hpMultiplier,
    critBonus,
    unlockedPerks,
    milestoneCount,
  };
}

/**
 * Convenience helper returning the complete derived hero identity profile
 * for UI rendering and combat calculations without mutating or migrating saved data.
 */
export function getHeroIdentityProfile(hero?: HeroIdentityInput | null): HeroIdentityProfile {
  const path = resolveHeroProgressionPath(hero);
  const meta = HERO_PATH_METADATA[path];
  const level = sanitizeLevel(hero?.level);
  const rank = getHeroRankTitle(level);
  const bonuses = getHeroPathBonuses(path, level);

  let nextMilestoneLevel: number | null = null;
  for (const milestone of HERO_PROGRESSION_MILESTONES) {
    if (milestone > level) {
      nextMilestoneLevel = milestone;
      break;
    }
  }

  const activePerkSummaryFa =
    bonuses.unlockedPerks.length > 0
      ? bonuses.unlockedPerks[bonuses.unlockedPerks.length - 1]
      : 'آماده بیداری مسیر';

  return {
    path,
    pathLabelFa: meta.labelFa,
    pathLabelEn: meta.labelEn,
    pathBadgeIcon: meta.badgeIcon,
    rank,
    bonuses,
    nextMilestoneLevel,
    activePerkSummaryFa,
  };
}
