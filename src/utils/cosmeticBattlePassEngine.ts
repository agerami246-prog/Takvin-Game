export type CosmeticCategory = 'architecture_skin' | 'dao_vfx' | 'planet_emblem';

export type CosmeticRarity = 'rare' | 'epic' | 'legendary';

export type BattlePassTrack = 'free' | 'premium';

export interface CosmeticItemSpec {
  id: string;
  nameFa: string;
  nameEn: string;
  category: CosmeticCategory;
  rarity: CosmeticRarity;
  stardustCost: number;
  accentHex: string;
  combatPowerBonus: 0;
  resourceBonusPercent: 0;
}

export interface BattlePassTierSpec {
  tier: number;
  requiredXp: number;
  freeRewardTitleFa: string;
  freeRewardTitleEn: string;
  freeStardust: number;
  freeCosmeticId?: string;
  premiumRewardTitleFa: string;
  premiumRewardTitleEn: string;
  premiumStardust: number;
  premiumCosmeticId?: string;
}

export interface CosmeticPassLogEntry {
  id: string;
  titleFa: string;
  titleEn: string;
  year: number;
}

export interface CosmeticBattlePassState {
  seasonNumber: number;
  seasonNameFa: string;
  seasonNameEn: string;
  stardustBalance: number;
  battlePassXp: number;
  premiumPassUnlocked: boolean;
  ownedCosmeticIds: string[];
  equippedByCategory: Record<CosmeticCategory, string | null>;
  claimedFreeTiers: number[];
  claimedPremiumTiers: number[];
  recentLogs: CosmeticPassLogEntry[];
}

export interface CosmeticBattlePassSummary {
  currentTier: number;
  maxTier: number;
  xpIntoCurrentTier: number;
  ownedCount: number;
  totalCatalogCount: number;
  claimableFreeCount: number;
  claimablePremiumCount: number;
  payToWinPowerDelta: 0;
  fairPlayBadgeFa: string;
  fairPlayBadgeEn: string;
}

export interface AddBattlePassXpResult {
  updatedState: CosmeticBattlePassState;
  xpAdded: number;
  previousTier: number;
  newTier: number;
  tieredUp: boolean;
}

export interface UnlockPremiumTrackResult {
  success: boolean;
  updatedState: CosmeticBattlePassState;
  reasonFa: string;
  reasonEn: string;
}

export interface ClaimBattlePassTierResult {
  success: boolean;
  updatedState: CosmeticBattlePassState;
  stardustAwarded: number;
  unlockedCosmeticId: string | null;
  reasonFa: string;
  reasonEn: string;
}

export interface PurchaseCosmeticItemResult {
  success: boolean;
  updatedState: CosmeticBattlePassState;
  purchasedItem: CosmeticItemSpec | null;
  reasonFa: string;
  reasonEn: string;
}

export interface EquipCosmeticItemResult {
  success: boolean;
  updatedState: CosmeticBattlePassState;
  reasonFa: string;
  reasonEn: string;
}

export interface AdvanceCosmeticTickResult {
  updatedState: CosmeticBattlePassState;
  xpAdded: number;
  stardustAdded: number;
  tieredUp: boolean;
  summary: CosmeticBattlePassSummary;
}

export const MAX_BATTLE_PASS_TIER = 10;
export const XP_PER_BATTLE_PASS_TIER = 100;
export const MAX_BATTLE_PASS_XP = MAX_BATTLE_PASS_TIER * XP_PER_BATTLE_PASS_TIER;
export const MAX_COSMETIC_LOG_ENTRIES = 10;
export const PREMIUM_COSMETIC_PASS_COST = 300;
export const YEARLY_BATTLE_PASS_XP_GAIN = 25;
export const YEARLY_STARDUST_GAIN = 10;

export const FAIR_PLAY_BADGE_FA = '۱۰۰٪ منصفانه — بدون Pay-to-Win';
export const FAIR_PLAY_BADGE_EN = '100% Fair Play — Zero Pay-to-Win';

const VALID_CATEGORIES: readonly CosmeticCategory[] = [
  'architecture_skin',
  'dao_vfx',
  'planet_emblem',
];

export const COSMETIC_CATALOG: CosmeticItemSpec[] = [
  {
    id: 'arch_golden_persepolis',
    nameFa: 'معماری زرین هخامنشی',
    nameEn: 'Golden Persepolis Architecture',
    category: 'architecture_skin',
    rarity: 'legendary',
    stardustCost: 220,
    accentHex: '#F59E0B',
    combatPowerBonus: 0,
    resourceBonusPercent: 0,
  },
  {
    id: 'arch_astral_crystal',
    nameFa: 'برج‌های بلورین اختر',
    nameEn: 'Astral Crystal Spires',
    category: 'architecture_skin',
    rarity: 'epic',
    stardustCost: 160,
    accentHex: '#38BDF8',
    combatPowerBonus: 0,
    resourceBonusPercent: 0,
  },
  {
    id: 'arch_obsidian_citadel',
    nameFa: 'دژ ابسیدین کهن',
    nameEn: 'Ancient Obsidian Citadel',
    category: 'architecture_skin',
    rarity: 'rare',
    stardustCost: 120,
    accentHex: '#6366F1',
    combatPowerBonus: 0,
    resourceBonusPercent: 0,
  },
  {
    id: 'vfx_golden_dao_aura',
    nameFa: 'هاله طلایی دائو',
    nameEn: 'Golden Dao Aura',
    category: 'dao_vfx',
    rarity: 'legendary',
    stardustCost: 240,
    accentHex: '#FBBF24',
    combatPowerBonus: 0,
    resourceBonusPercent: 0,
  },
  {
    id: 'vfx_violet_nebula_aurora',
    nameFa: 'شفق سحابی بنفش',
    nameEn: 'Violet Nebula Aurora',
    category: 'dao_vfx',
    rarity: 'epic',
    stardustCost: 150,
    accentHex: '#A855F7',
    combatPowerBonus: 0,
    resourceBonusPercent: 0,
  },
  {
    id: 'vfx_emerald_cosmic_sparks',
    nameFa: 'جرقه زمردین کیهانی',
    nameEn: 'Emerald Cosmic Sparks',
    category: 'dao_vfx',
    rarity: 'rare',
    stardustCost: 100,
    accentHex: '#10B981',
    combatPowerBonus: 0,
    resourceBonusPercent: 0,
  },
  {
    id: 'emblem_starlight_simurgh',
    nameFa: 'نشان سیمرغ ستاره‌ای',
    nameEn: 'Starlight Simurgh Crest',
    category: 'planet_emblem',
    rarity: 'legendary',
    stardustCost: 200,
    accentHex: '#F97316',
    combatPowerBonus: 0,
    resourceBonusPercent: 0,
  },
  {
    id: 'emblem_galactic_crown',
    nameFa: 'حلقه تاج کهکشان',
    nameEn: 'Galactic Crown Ring',
    category: 'planet_emblem',
    rarity: 'epic',
    stardustCost: 140,
    accentHex: '#EAB308',
    combatPowerBonus: 0,
    resourceBonusPercent: 0,
  },
];

export const BATTLE_PASS_TIERS: BattlePassTierSpec[] = [
  {
    tier: 1,
    requiredXp: 100,
    freeRewardTitleFa: '۳۰ غبار ستاره‌ای',
    freeRewardTitleEn: '30 Stardust',
    freeStardust: 30,
    premiumRewardTitleFa: '۴۰ غبار ستاره‌ای ویژه',
    premiumRewardTitleEn: '40 Bonus Stardust',
    premiumStardust: 40,
  },
  {
    tier: 2,
    requiredXp: 200,
    freeRewardTitleFa: '۳۵ غبار ستاره‌ای',
    freeRewardTitleEn: '35 Stardust',
    freeStardust: 35,
    premiumRewardTitleFa: '۴۵ غبار ستاره‌ای ویژه',
    premiumRewardTitleEn: '45 Bonus Stardust',
    premiumStardust: 45,
  },
  {
    tier: 3,
    requiredXp: 300,
    freeRewardTitleFa: '۴۰ غبار ستاره‌ای',
    freeRewardTitleEn: '40 Stardust',
    freeStardust: 40,
    premiumRewardTitleFa: '۵۰ غبار + جرقه زمردین کیهانی',
    premiumRewardTitleEn: '50 Stardust + Emerald Cosmic Sparks',
    premiumStardust: 50,
    premiumCosmeticId: 'vfx_emerald_cosmic_sparks',
  },
  {
    tier: 4,
    requiredXp: 400,
    freeRewardTitleFa: '۴۵ غبار ستاره‌ای',
    freeRewardTitleEn: '45 Stardust',
    freeStardust: 45,
    premiumRewardTitleFa: '۵۵ غبار ستاره‌ای ویژه',
    premiumRewardTitleEn: '55 Bonus Stardust',
    premiumStardust: 55,
  },
  {
    tier: 5,
    requiredXp: 500,
    freeRewardTitleFa: '۵۰ غبار + دژ ابسیدین کهن',
    freeRewardTitleEn: '50 Stardust + Ancient Obsidian Citadel',
    freeStardust: 50,
    freeCosmeticId: 'arch_obsidian_citadel',
    premiumRewardTitleFa: '۶۰ غبار ستاره‌ای ویژه',
    premiumRewardTitleEn: '60 Bonus Stardust',
    premiumStardust: 60,
  },
  {
    tier: 6,
    requiredXp: 600,
    freeRewardTitleFa: '۵۵ غبار ستاره‌ای',
    freeRewardTitleEn: '55 Stardust',
    freeStardust: 55,
    premiumRewardTitleFa: '۶۵ غبار + شفق سحابی بنفش',
    premiumRewardTitleEn: '65 Stardust + Violet Nebula Aurora',
    premiumStardust: 65,
    premiumCosmeticId: 'vfx_violet_nebula_aurora',
  },
  {
    tier: 7,
    requiredXp: 700,
    freeRewardTitleFa: '۶۰ غبار ستاره‌ای',
    freeRewardTitleEn: '60 Stardust',
    freeStardust: 60,
    premiumRewardTitleFa: '۷۰ غبار ستاره‌ای ویژه',
    premiumRewardTitleEn: '70 Bonus Stardust',
    premiumStardust: 70,
  },
  {
    tier: 8,
    requiredXp: 800,
    freeRewardTitleFa: '۶۵ غبار ستاره‌ای',
    freeRewardTitleEn: '65 Stardust',
    freeStardust: 65,
    premiumRewardTitleFa: '۸۰ غبار ستاره‌ای ویژه',
    premiumRewardTitleEn: '80 Bonus Stardust',
    premiumStardust: 80,
  },
  {
    tier: 9,
    requiredXp: 900,
    freeRewardTitleFa: '۷۵ غبار ستاره‌ای',
    freeRewardTitleEn: '75 Stardust',
    freeStardust: 75,
    premiumRewardTitleFa: '۹۰ غبار ستاره‌ای ویژه',
    premiumRewardTitleEn: '90 Bonus Stardust',
    premiumStardust: 90,
  },
  {
    tier: 10,
    requiredXp: 1000,
    freeRewardTitleFa: '۱۰۰ غبار + حلقه تاج کهکشان',
    freeRewardTitleEn: '100 Stardust + Galactic Crown Ring',
    freeStardust: 100,
    freeCosmeticId: 'emblem_galactic_crown',
    premiumRewardTitleFa: '۱۵۰ غبار + معماری زرین هخامنشی',
    premiumRewardTitleEn: '150 Stardust + Golden Persepolis Architecture',
    premiumStardust: 150,
    premiumCosmeticId: 'arch_golden_persepolis',
  },
];

function isValidCategory(category: unknown): category is CosmeticCategory {
  return (
    typeof category === 'string' &&
    (VALID_CATEGORIES as readonly string[]).includes(category)
  );
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.floor(value);
}

function sanitizeYear(year: unknown): number {
  if (typeof year !== 'number' || !Number.isFinite(year) || year < 0) {
    return 0;
  }
  return Math.floor(year);
}

function sanitizeXp(xp: unknown): number {
  if (typeof xp !== 'number' || !Number.isFinite(xp) || xp <= 0) {
    return 0;
  }
  return Math.min(MAX_BATTLE_PASS_XP, Math.floor(xp));
}

function findCatalogItem(itemId: string): CosmeticItemSpec | undefined {
  return COSMETIC_CATALOG.find((item) => item.id === itemId);
}

function sanitizeTierList(tiers: unknown): number[] {
  if (!Array.isArray(tiers)) {
    return [];
  }
  const unique = new Set<number>();
  for (const tier of tiers) {
    if (
      typeof tier === 'number' &&
      Number.isInteger(tier) &&
      tier >= 1 &&
      tier <= MAX_BATTLE_PASS_TIER
    ) {
      unique.add(tier);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

function sanitizeOwnedIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) {
    return [];
  }
  const unique = new Set<string>();
  for (const id of ids) {
    if (typeof id === 'string' && findCatalogItem(id)) {
      unique.add(id);
    }
  }
  return Array.from(unique);
}

function sanitizeLogs(logs: unknown): CosmeticPassLogEntry[] {
  if (!Array.isArray(logs)) {
    return [];
  }
  return logs
    .filter(
      (entry): entry is CosmeticPassLogEntry =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof (entry as CosmeticPassLogEntry).id === 'string' &&
        typeof (entry as CosmeticPassLogEntry).titleFa === 'string' &&
        typeof (entry as CosmeticPassLogEntry).titleEn === 'string',
    )
    .slice(0, MAX_COSMETIC_LOG_ENTRIES)
    .map((entry) => ({
      id: entry.id,
      titleFa: entry.titleFa,
      titleEn: entry.titleEn,
      year: sanitizeYear(entry.year),
    }));
}

function sanitizeState(state: CosmeticBattlePassState): CosmeticBattlePassState {
  const initial = createInitialCosmeticBattlePassState();
  if (!state || typeof state !== 'object') {
    return initial;
  }

  const ownedCosmeticIds = sanitizeOwnedIds(state.ownedCosmeticIds);
  const ownedSet = new Set(ownedCosmeticIds);

  const rawEquipped =
    state.equippedByCategory && typeof state.equippedByCategory === 'object'
      ? state.equippedByCategory
      : initial.equippedByCategory;

  const equippedByCategory: Record<CosmeticCategory, string | null> = {
    architecture_skin: null,
    dao_vfx: null,
    planet_emblem: null,
  };

  for (const category of VALID_CATEGORIES) {
    const candidate = rawEquipped[category];
    if (typeof candidate === 'string' && ownedSet.has(candidate)) {
      const item = findCatalogItem(candidate);
      if (item && item.category === category) {
        equippedByCategory[category] = candidate;
      }
    }
  }

  return {
    seasonNumber: Math.max(1, sanitizeNonNegativeInt(state.seasonNumber, 1)),
    seasonNameFa:
      typeof state.seasonNameFa === 'string' && state.seasonNameFa.trim().length > 0
        ? state.seasonNameFa
        : initial.seasonNameFa,
    seasonNameEn:
      typeof state.seasonNameEn === 'string' && state.seasonNameEn.trim().length > 0
        ? state.seasonNameEn
        : initial.seasonNameEn,
    stardustBalance: sanitizeNonNegativeInt(state.stardustBalance, 0),
    battlePassXp: sanitizeXp(state.battlePassXp),
    premiumPassUnlocked: Boolean(state.premiumPassUnlocked),
    ownedCosmeticIds,
    equippedByCategory,
    claimedFreeTiers: sanitizeTierList(state.claimedFreeTiers),
    claimedPremiumTiers: sanitizeTierList(state.claimedPremiumTiers),
    recentLogs: sanitizeLogs(state.recentLogs),
  };
}

function prependLog(
  existingLogs: CosmeticPassLogEntry[],
  prefix: string,
  titleFa: string,
  titleEn: string,
  year: number,
): CosmeticPassLogEntry[] {
  const safeYear = sanitizeYear(year);
  const existingIds = new Set(existingLogs.map((entry) => entry.id));
  let seq = 1;
  let id = `${prefix}-${safeYear}-${seq}`;
  while (existingIds.has(id)) {
    seq += 1;
    id = `${prefix}-${safeYear}-${seq}`;
  }

  const nextEntry: CosmeticPassLogEntry = {
    id,
    titleFa,
    titleEn,
    year: safeYear,
  };

  return [nextEntry, ...existingLogs].slice(0, MAX_COSMETIC_LOG_ENTRIES);
}

export function createInitialCosmeticBattlePassState(): CosmeticBattlePassState {
  return {
    seasonNumber: 1,
    seasonNameFa: 'فصل سپیده‌دم معماران',
    seasonNameEn: 'Season of the Dawn Architects',
    stardustBalance: 150,
    battlePassXp: 0,
    premiumPassUnlocked: false,
    ownedCosmeticIds: [],
    equippedByCategory: {
      architecture_skin: null,
      dao_vfx: null,
      planet_emblem: null,
    },
    claimedFreeTiers: [],
    claimedPremiumTiers: [],
    recentLogs: [],
  };
}

export function getBattlePassTierFromXp(xp: number): number {
  const sanitized = sanitizeXp(xp);
  return Math.min(MAX_BATTLE_PASS_TIER, Math.floor(sanitized / XP_PER_BATTLE_PASS_TIER));
}

export function addBattlePassXp(
  state: CosmeticBattlePassState,
  xpDelta: number,
  currentYear: number,
): AddBattlePassXpResult {
  const safeState = sanitizeState(state);
  const previousTier = getBattlePassTierFromXp(safeState.battlePassXp);

  if (typeof xpDelta !== 'number' || !Number.isFinite(xpDelta) || xpDelta <= 0) {
    return {
      updatedState: safeState,
      xpAdded: 0,
      previousTier,
      newTier: previousTier,
      tieredUp: false,
    };
  }

  const deltaInt = Math.floor(xpDelta);
  if (deltaInt <= 0) {
    return {
      updatedState: safeState,
      xpAdded: 0,
      previousTier,
      newTier: previousTier,
      tieredUp: false,
    };
  }

  const nextXp = Math.min(MAX_BATTLE_PASS_XP, safeState.battlePassXp + deltaInt);
  const xpAdded = nextXp - safeState.battlePassXp;
  const newTier = getBattlePassTierFromXp(nextXp);
  const tieredUp = newTier > previousTier;

  const recentLogs = tieredUp
    ? prependLog(
        safeState.recentLogs,
        `tier-up-${newTier}`,
        `ارتقا به سطح ${newTier} بتل‌پس تزئینی`,
        `Reached Cosmetic Battle Pass Tier ${newTier}`,
        currentYear,
      )
    : safeState.recentLogs;

  return {
    updatedState: {
      ...safeState,
      battlePassXp: nextXp,
      recentLogs,
    },
    xpAdded,
    previousTier,
    newTier,
    tieredUp,
  };
}

export function unlockPremiumCosmeticTrack(
  state: CosmeticBattlePassState,
  currentYear: number,
): UnlockPremiumTrackResult {
  const safeState = sanitizeState(state);

  if (safeState.premiumPassUnlocked) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'مسیر ویژه تزئینی قبلاً فعال شده است.',
      reasonEn: 'Premium cosmetic track is already unlocked.',
    };
  }

  if (safeState.stardustBalance < PREMIUM_COSMETIC_PASS_COST) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: `برای فعال‌سازی مسیر ویژه تزئینی به ${PREMIUM_COSMETIC_PASS_COST} غبار ستاره‌ای نیاز است.`,
      reasonEn: `Requires ${PREMIUM_COSMETIC_PASS_COST} Stardust to unlock the premium cosmetic track.`,
    };
  }

  const updatedState: CosmeticBattlePassState = {
    ...safeState,
    stardustBalance: safeState.stardustBalance - PREMIUM_COSMETIC_PASS_COST,
    premiumPassUnlocked: true,
    recentLogs: prependLog(
      safeState.recentLogs,
      'unlock-premium',
      `باز شدن مسیر ویژه تزئینی (${PREMIUM_COSMETIC_PASS_COST} غبار ستاره‌ای)`,
      `Unlocked Premium Cosmetic Pass (${PREMIUM_COSMETIC_PASS_COST} Stardust)`,
      currentYear,
    ),
  };

  return {
    success: true,
    updatedState,
    reasonFa: 'مسیر ویژه تزئینی با موفقیت باز شد (۱۰۰٪ تزئینی، بدون برتری رزمی).',
    reasonEn: 'Premium cosmetic track unlocked (100% cosmetic, zero combat advantage).',
  };
}

export function claimBattlePassTierReward(
  state: CosmeticBattlePassState,
  tier: number,
  track: BattlePassTrack,
  currentYear: number,
): ClaimBattlePassTierResult {
  const safeState = sanitizeState(state);

  if (track !== 'free' && track !== 'premium') {
    return {
      success: false,
      updatedState: safeState,
      stardustAwarded: 0,
      unlockedCosmeticId: null,
      reasonFa: 'مسیر پاداش نامعتبر است.',
      reasonEn: 'Invalid battle pass reward track.',
    };
  }

  if (typeof tier !== 'number' || !Number.isInteger(tier)) {
    return {
      success: false,
      updatedState: safeState,
      stardustAwarded: 0,
      unlockedCosmeticId: null,
      reasonFa: 'سطح انتخاب‌شده نامعتبر است.',
      reasonEn: 'Invalid battle pass tier.',
    };
  }

  const tierSpec = BATTLE_PASS_TIERS.find((entry) => entry.tier === tier);
  if (!tierSpec) {
    return {
      success: false,
      updatedState: safeState,
      stardustAwarded: 0,
      unlockedCosmeticId: null,
      reasonFa: 'این سطح در بتل‌پس فصل وجود ندارد.',
      reasonEn: 'Battle pass tier does not exist.',
    };
  }

  const currentTier = getBattlePassTierFromXp(safeState.battlePassXp);
  if (currentTier < tierSpec.tier) {
    return {
      success: false,
      updatedState: safeState,
      stardustAwarded: 0,
      unlockedCosmeticId: null,
      reasonFa: `سطح ${tierSpec.tier} هنوز باز نشده است.`,
      reasonEn: `Tier ${tierSpec.tier} is not unlocked yet.`,
    };
  }

  if (track === 'premium' && !safeState.premiumPassUnlocked) {
    return {
      success: false,
      updatedState: safeState,
      stardustAwarded: 0,
      unlockedCosmeticId: null,
      reasonFa: 'ابتدا مسیر ویژه تزئینی را فعال کنید.',
      reasonEn: 'Unlock the premium cosmetic track first.',
    };
  }

  const claimedList =
    track === 'free' ? safeState.claimedFreeTiers : safeState.claimedPremiumTiers;
  if (claimedList.includes(tierSpec.tier)) {
    return {
      success: false,
      updatedState: safeState,
      stardustAwarded: 0,
      unlockedCosmeticId: null,
      reasonFa: `پاداش سطح ${tierSpec.tier} قبلاً دریافت شده است.`,
      reasonEn: `Tier ${tierSpec.tier} reward has already been claimed.`,
    };
  }

  const stardustAwarded =
    track === 'free' ? tierSpec.freeStardust : tierSpec.premiumStardust;
  const attachedCosmeticId =
    track === 'free' ? tierSpec.freeCosmeticId : tierSpec.premiumCosmeticId;
  const validCosmetic =
    typeof attachedCosmeticId === 'string'
      ? findCatalogItem(attachedCosmeticId) ?? null
      : null;

  const ownedCosmeticIds =
    validCosmetic && !safeState.ownedCosmeticIds.includes(validCosmetic.id)
      ? [...safeState.ownedCosmeticIds, validCosmetic.id]
      : safeState.ownedCosmeticIds;

  const claimedFreeTiers =
    track === 'free'
      ? [...safeState.claimedFreeTiers, tierSpec.tier].sort((a, b) => a - b)
      : safeState.claimedFreeTiers;

  const claimedPremiumTiers =
    track === 'premium'
      ? [...safeState.claimedPremiumTiers, tierSpec.tier].sort((a, b) => a - b)
      : safeState.claimedPremiumTiers;

  const rewardTitleFa =
    track === 'free' ? tierSpec.freeRewardTitleFa : tierSpec.premiumRewardTitleFa;
  const rewardTitleEn =
    track === 'free' ? tierSpec.freeRewardTitleEn : tierSpec.premiumRewardTitleEn;
  const trackFa = track === 'free' ? 'رایگان' : 'ویژه';
  const trackEn = track === 'free' ? 'Free' : 'Premium';

  const updatedState: CosmeticBattlePassState = {
    ...safeState,
    stardustBalance: safeState.stardustBalance + stardustAwarded,
    ownedCosmeticIds,
    claimedFreeTiers,
    claimedPremiumTiers,
    recentLogs: prependLog(
      safeState.recentLogs,
      `claim-${track}-${tierSpec.tier}`,
      `دریافت پاداش ${trackFa} سطح ${tierSpec.tier}: ${rewardTitleFa}`,
      `Claimed Tier ${tierSpec.tier} ${trackEn} reward: ${rewardTitleEn}`,
      currentYear,
    ),
  };

  return {
    success: true,
    updatedState,
    stardustAwarded,
    unlockedCosmeticId: validCosmetic ? validCosmetic.id : null,
    reasonFa: `پاداش سطح ${tierSpec.tier} با موفقیت دریافت شد.`,
    reasonEn: `Claimed Tier ${tierSpec.tier} reward successfully.`,
  };
}

export function purchaseCosmeticItem(
  state: CosmeticBattlePassState,
  itemId: string,
  currentYear: number,
): PurchaseCosmeticItemResult {
  const safeState = sanitizeState(state);

  if (typeof itemId !== 'string' || itemId.trim().length === 0) {
    return {
      success: false,
      updatedState: safeState,
      purchasedItem: null,
      reasonFa: 'شناسه آیتم تزئینی نامعتبر است.',
      reasonEn: 'Invalid cosmetic item identifier.',
    };
  }

  const item = findCatalogItem(itemId.trim());
  if (!item) {
    return {
      success: false,
      updatedState: safeState,
      purchasedItem: null,
      reasonFa: 'آیتم تزئینی مورد نظر در فروشگاه یافت نشد.',
      reasonEn: 'Cosmetic item not found in catalog.',
    };
  }

  if (safeState.ownedCosmeticIds.includes(item.id)) {
    return {
      success: false,
      updatedState: safeState,
      purchasedItem: null,
      reasonFa: 'این آیتم تزئینی قبلاً خریداری شده است.',
      reasonEn: 'This cosmetic item is already owned.',
    };
  }

  if (safeState.stardustBalance < item.stardustCost) {
    return {
      success: false,
      updatedState: safeState,
      purchasedItem: null,
      reasonFa: 'غبار ستاره‌ای کافی برای خرید این آیتم تزئینی ندارید.',
      reasonEn: 'Insufficient stardust to purchase this cosmetic item.',
    };
  }

  const equippedByCategory: Record<CosmeticCategory, string | null> = {
    ...safeState.equippedByCategory,
  };
  if (equippedByCategory[item.category] === null) {
    equippedByCategory[item.category] = item.id;
  }

  const updatedState: CosmeticBattlePassState = {
    ...safeState,
    stardustBalance: safeState.stardustBalance - item.stardustCost,
    ownedCosmeticIds: [...safeState.ownedCosmeticIds, item.id],
    equippedByCategory,
    recentLogs: prependLog(
      safeState.recentLogs,
      `buy-${item.id}`,
      `خرید آیتم تزئینی «${item.nameFa}» (${item.stardustCost} غبار)`,
      `Purchased cosmetic "${item.nameEn}" (${item.stardustCost} Stardust)`,
      currentYear,
    ),
  };

  return {
    success: true,
    updatedState,
    purchasedItem: item,
    reasonFa: `آیتم تزئینی «${item.nameFa}» خریداری شد.`,
    reasonEn: `Purchased cosmetic "${item.nameEn}".`,
  };
}

export function equipCosmeticItem(
  state: CosmeticBattlePassState,
  itemId: string | null,
  category: CosmeticCategory,
): EquipCosmeticItemResult {
  const safeState = sanitizeState(state);

  if (!isValidCategory(category)) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'دسته تزئینی نامعتبر است.',
      reasonEn: 'Invalid cosmetic category.',
    };
  }

  if (itemId === null) {
    const updatedState: CosmeticBattlePassState = {
      ...safeState,
      equippedByCategory: {
        ...safeState.equippedByCategory,
        [category]: null,
      },
    };
    return {
      success: true,
      updatedState,
      reasonFa: 'آیتم تزئینی این بخش برداشته شد.',
      reasonEn: 'Unequipped cosmetic slot.',
    };
  }

  if (typeof itemId !== 'string' || itemId.trim().length === 0) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'شناسه آیتم تزئینی نامعتبر است.',
      reasonEn: 'Invalid cosmetic item identifier.',
    };
  }

  const item = findCatalogItem(itemId.trim());
  if (!item) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'آیتم تزئینی یافت نشد.',
      reasonEn: 'Cosmetic item not found.',
    };
  }

  if (!safeState.ownedCosmeticIds.includes(item.id)) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'ابتدا باید این آیتم تزئینی را مالک شوید.',
      reasonEn: 'You must own this cosmetic item before equipping it.',
    };
  }

  if (item.category !== category) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'این آیتم به دسته انتخاب‌شده تعلق ندارد.',
      reasonEn: 'Cosmetic item does not match the selected category.',
    };
  }

  const updatedState: CosmeticBattlePassState = {
    ...safeState,
    equippedByCategory: {
      ...safeState.equippedByCategory,
      [category]: item.id,
    },
  };

  return {
    success: true,
    updatedState,
    reasonFa: `آیتم تزئینی «${item.nameFa}» تجهیز شد.`,
    reasonEn: `Equipped "${item.nameEn}".`,
  };
}

export function evaluateCosmeticBattlePassSummary(
  state: CosmeticBattlePassState,
): CosmeticBattlePassSummary {
  const safeState = sanitizeState(state);
  const currentTier = getBattlePassTierFromXp(safeState.battlePassXp);
  const xpIntoCurrentTier =
    safeState.battlePassXp >= MAX_BATTLE_PASS_XP
      ? XP_PER_BATTLE_PASS_TIER
      : safeState.battlePassXp % XP_PER_BATTLE_PASS_TIER;

  const claimedFreeSet = new Set(safeState.claimedFreeTiers);
  const claimedPremiumSet = new Set(safeState.claimedPremiumTiers);

  let claimableFreeCount = 0;
  let claimablePremiumCount = 0;

  for (const tierSpec of BATTLE_PASS_TIERS) {
    if (tierSpec.tier <= currentTier) {
      if (!claimedFreeSet.has(tierSpec.tier)) {
        claimableFreeCount += 1;
      }
      if (safeState.premiumPassUnlocked && !claimedPremiumSet.has(tierSpec.tier)) {
        claimablePremiumCount += 1;
      }
    }
  }

  return {
    currentTier,
    maxTier: MAX_BATTLE_PASS_TIER,
    xpIntoCurrentTier,
    ownedCount: safeState.ownedCosmeticIds.length,
    totalCatalogCount: COSMETIC_CATALOG.length,
    claimableFreeCount,
    claimablePremiumCount,
    payToWinPowerDelta: 0,
    fairPlayBadgeFa: FAIR_PLAY_BADGE_FA,
    fairPlayBadgeEn: FAIR_PLAY_BADGE_EN,
  };
}

export function advanceCosmeticBattlePassTick(
  state: CosmeticBattlePassState,
  currentYear: number,
): AdvanceCosmeticTickResult {
  const safeState = sanitizeState(state);
  const xpResult = addBattlePassXp(safeState, YEARLY_BATTLE_PASS_XP_GAIN, currentYear);

  const updatedState: CosmeticBattlePassState = {
    ...xpResult.updatedState,
    stardustBalance: xpResult.updatedState.stardustBalance + YEARLY_STARDUST_GAIN,
  };

  return {
    updatedState,
    xpAdded: xpResult.xpAdded,
    stardustAdded: YEARLY_STARDUST_GAIN,
    tieredUp: xpResult.tieredUp,
    summary: evaluateCosmeticBattlePassSummary(updatedState),
  };
}
