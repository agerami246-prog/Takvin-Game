/**
 * Phase 32 — Fair Non-P2W Seasonal Battle Pass & Master Architect Subscription Engine
 * Pure, deterministic catalog, mission progress, tier summary, and state helpers.
 * Strictly zero combat Pay-to-Win multipliers.
 */

export type BattlePassTrack = 'free' | 'premium';
export type BattlePassMissionCadence = 'daily' | 'weekly';
export type BattlePassMissionId =
  | 'daily_build'
  | 'daily_trade'
  | 'daily_dungeon'
  | 'weekly_dungeon_clear'
  | 'weekly_decrees'
  | 'weekly_ritual';

export type BattlePassRewardKind =
  | 'gold'
  | 'mana_stones'
  | 'cosmic_shards'
  | 'cosmetic_skin';

export interface BattlePassMissionSpec {
  id: BattlePassMissionId;
  cadence: BattlePassMissionCadence;
  titleFa: string;
  target: number;
  xpReward: number;
}

export interface BattlePassRewardSpec {
  titleFa: string;
  kind: BattlePassRewardKind;
  amount: number;
  cosmeticId?: string;
}

export interface BattlePassTierSpec {
  tier: number;
  requiredXp: number;
  freeReward: BattlePassRewardSpec;
  premiumReward: BattlePassRewardSpec;
}

export interface BattlePassLevelSummary {
  currentTier: number;
  maxTier: number;
  totalXp: number;
  xpIntoCurrentTier: number;
  xpPerTier: number;
  xpToNextTier: number;
  progressPercent: number;
  isMaxTier: boolean;
}

export interface SubscriptionAndPassState {
  seasonId: string;
  seasonNameFa: string;
  battlePassXp: number;
  isPremiumPassUnlocked: boolean;
  claimedFreeTiers: number[];
  claimedPremiumTiers: number[];
  missionProgressById: Record<string, number>;
  isMasterArchitectSubscribed: boolean;
  subscriptionExpiresAtMs: number | null;
}

export interface PassActionResult {
  ok: boolean;
  nextState: SubscriptionAndPassState;
  messageFa: string;
}

export interface ClaimBattlePassTierRewardResult extends PassActionResult {
  reward: BattlePassRewardSpec | null;
}

export const SEASON_PASS_STORAGE_KEY = 'takvin_season_pass_sub_v1';
export const MAX_SEASON_PASS_TIER = 10;
export const XP_PER_SEASON_TIER = 100;
export const MAX_SEASON_PASS_XP = MAX_SEASON_PASS_TIER * XP_PER_SEASON_TIER;
export const DEFAULT_SEASON_ID = 'season_1_dawn_architects';
export const DEFAULT_SEASON_NAME_FA = 'فصل اول: سپیده‌دم معماران';
export const SUBSCRIPTION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

const BATTLE_PASS_MISSIONS: readonly BattlePassMissionSpec[] = Object.freeze([
  Object.freeze({
    id: 'daily_build',
    cadence: 'daily',
    titleFa: 'ساخت یا ارتقای ۲ بنا در پایتخت',
    target: 2,
    xpReward: 40,
  }),
  Object.freeze({
    id: 'daily_trade',
    cadence: 'daily',
    titleFa: 'خرید از بازار یا فروشگاه شهر',
    target: 2,
    xpReward: 35,
  }),
  Object.freeze({
    id: 'daily_dungeon',
    cadence: 'daily',
    titleFa: 'دریافت ۱ غنیمت از سیاهچاله',
    target: 1,
    xpReward: 45,
  }),
  Object.freeze({
    id: 'weekly_dungeon_clear',
    cadence: 'weekly',
    titleFa: 'پاکسازی و دریافت ۵ غنیمت سیاهچاله',
    target: 5,
    xpReward: 130,
  }),
  Object.freeze({
    id: 'weekly_decrees',
    cadence: 'weekly',
    titleFa: 'صدور ۳ فرمان سیاستی در تالار شورا',
    target: 3,
    xpReward: 115,
  }),
  Object.freeze({
    id: 'weekly_ritual',
    cadence: 'weekly',
    titleFa: 'انجام ۳ آیین آرامستان یا تناسخ',
    target: 3,
    xpReward: 120,
  }),
]);

const BATTLE_PASS_TIERS: readonly BattlePassTierSpec[] = Object.freeze([
  Object.freeze({
    tier: 1,
    requiredXp: 100,
    freeReward: Object.freeze({ titleFa: '۳۰۰ طلای خزانه', kind: 'gold', amount: 300 }),
    premiumReward: Object.freeze({ titleFa: '۵۰ کریستال کیهانی', kind: 'cosmic_shards', amount: 50 }),
  }),
  Object.freeze({
    tier: 2,
    requiredXp: 200,
    freeReward: Object.freeze({ titleFa: '۲ سنگ مانا', kind: 'mana_stones', amount: 2 }),
    premiumReward: Object.freeze({ titleFa: '۶۰ کریستال کیهانی', kind: 'cosmic_shards', amount: 60 }),
  }),
  Object.freeze({
    tier: 3,
    requiredXp: 300,
    freeReward: Object.freeze({ titleFa: '۳۵ کریستال کیهانی', kind: 'cosmic_shards', amount: 35 }),
    premiumReward: Object.freeze({
      titleFa: 'شعله‌های نیلی کیهانی (تزئینی)',
      kind: 'cosmetic_skin',
      amount: 0,
      cosmeticId: 'dao_cosmic_indigo_flames',
    }),
  }),
  Object.freeze({
    tier: 4,
    requiredXp: 400,
    freeReward: Object.freeze({ titleFa: '۵۰۰ طلای خزانه', kind: 'gold', amount: 500 }),
    premiumReward: Object.freeze({ titleFa: '۵ سنگ مانا', kind: 'mana_stones', amount: 5 }),
  }),
  Object.freeze({
    tier: 5,
    requiredXp: 500,
    freeReward: Object.freeze({ titleFa: '۴۵ کریستال کیهانی', kind: 'cosmic_shards', amount: 45 }),
    premiumReward: Object.freeze({
      titleFa: 'زره زرین نگهبانان (تزئینی)',
      kind: 'cosmetic_skin',
      amount: 0,
      cosmeticId: 'hero_golden_guardian_armor',
    }),
  }),
  Object.freeze({
    tier: 6,
    requiredXp: 600,
    freeReward: Object.freeze({ titleFa: '۳ سنگ مانا', kind: 'mana_stones', amount: 3 }),
    premiumReward: Object.freeze({ titleFa: '۸۵ کریستال کیهانی', kind: 'cosmic_shards', amount: 85 }),
  }),
  Object.freeze({
    tier: 7,
    requiredXp: 700,
    freeReward: Object.freeze({ titleFa: '۷۵۰ طلای خزانه', kind: 'gold', amount: 750 }),
    premiumReward: Object.freeze({
      titleFa: 'شفق قطبی زمردین (تزئینی)',
      kind: 'cosmetic_skin',
      amount: 0,
      cosmeticId: 'atmosphere_emerald_aurora',
    }),
  }),
  Object.freeze({
    tier: 8,
    requiredXp: 800,
    freeReward: Object.freeze({ titleFa: '۵۵ کریستال کیهانی', kind: 'cosmic_shards', amount: 55 }),
    premiumReward: Object.freeze({ titleFa: '۸ سنگ مانا', kind: 'mana_stones', amount: 8 }),
  }),
  Object.freeze({
    tier: 9,
    requiredXp: 900,
    freeReward: Object.freeze({ titleFa: '۱٬۰۰۰ طلای خزانه', kind: 'gold', amount: 1000 }),
    premiumReward: Object.freeze({ titleFa: '۱۲۰ کریستال کیهانی', kind: 'cosmic_shards', amount: 120 }),
  }),
  Object.freeze({
    tier: 10,
    requiredXp: 1000,
    freeReward: Object.freeze({ titleFa: '۱۰۰ کریستال کیهانی', kind: 'cosmic_shards', amount: 100 }),
    premiumReward: Object.freeze({
      titleFa: 'کاخ طلایی ساسانی (تزئینی)',
      kind: 'cosmetic_skin',
      amount: 0,
      cosmeticId: 'capital_sassanian_gold',
    }),
  }),
]);

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.floor(value);
}

function sanitizeTierArray(tiers: unknown): number[] {
  if (!Array.isArray(tiers)) {
    return [];
  }
  const unique = new Set<number>();
  for (const tier of tiers) {
    if (
      typeof tier === 'number' &&
      Number.isInteger(tier) &&
      tier >= 1 &&
      tier <= MAX_SEASON_PASS_TIER
    ) {
      unique.add(tier);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

function sanitizeMissionProgress(raw: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  const record =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  for (const mission of BATTLE_PASS_MISSIONS) {
    result[mission.id] = Math.min(
      mission.target,
      sanitizeNonNegativeInt(record[mission.id], 0),
    );
  }
  return result;
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return null;
    }
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function getBattlePassMissions(): readonly BattlePassMissionSpec[] {
  return BATTLE_PASS_MISSIONS;
}

export function getBattlePassTiers(): readonly BattlePassTierSpec[] {
  return BATTLE_PASS_TIERS;
}

export function createDefaultSubscriptionAndPassState(): SubscriptionAndPassState {
  const missionProgressById: Record<string, number> = {};
  for (const mission of BATTLE_PASS_MISSIONS) {
    missionProgressById[mission.id] = 0;
  }
  return {
    seasonId: DEFAULT_SEASON_ID,
    seasonNameFa: DEFAULT_SEASON_NAME_FA,
    battlePassXp: 0,
    isPremiumPassUnlocked: false,
    claimedFreeTiers: [],
    claimedPremiumTiers: [],
    missionProgressById,
    isMasterArchitectSubscribed: false,
    subscriptionExpiresAtMs: null,
  };
}

export function sanitizeSubscriptionAndPassState(raw: unknown): SubscriptionAndPassState {
  const fallback = createDefaultSubscriptionAndPassState();
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }
  const candidate = raw as Partial<SubscriptionAndPassState>;
  const expiresAt =
    typeof candidate.subscriptionExpiresAtMs === 'number' &&
    Number.isFinite(candidate.subscriptionExpiresAtMs) &&
    candidate.subscriptionExpiresAtMs > 0
      ? Math.floor(candidate.subscriptionExpiresAtMs)
      : null;

  return {
    seasonId:
      typeof candidate.seasonId === 'string' && candidate.seasonId.trim().length > 0
        ? candidate.seasonId.trim()
        : fallback.seasonId,
    seasonNameFa:
      typeof candidate.seasonNameFa === 'string' && candidate.seasonNameFa.trim().length > 0
        ? candidate.seasonNameFa.trim()
        : fallback.seasonNameFa,
    battlePassXp: Math.min(MAX_SEASON_PASS_XP, sanitizeNonNegativeInt(candidate.battlePassXp, 0)),
    isPremiumPassUnlocked: Boolean(candidate.isPremiumPassUnlocked),
    claimedFreeTiers: sanitizeTierArray(candidate.claimedFreeTiers),
    claimedPremiumTiers: sanitizeTierArray(candidate.claimedPremiumTiers),
    missionProgressById: sanitizeMissionProgress(candidate.missionProgressById),
    isMasterArchitectSubscribed: Boolean(candidate.isMasterArchitectSubscribed),
    subscriptionExpiresAtMs: expiresAt,
  };
}

export function getBattlePassLevelSummary(
  state: SubscriptionAndPassState,
): BattlePassLevelSummary {
  const totalXp = Math.min(MAX_SEASON_PASS_XP, sanitizeNonNegativeInt(state?.battlePassXp, 0));
  const currentTier = Math.min(MAX_SEASON_PASS_TIER, Math.floor(totalXp / XP_PER_SEASON_TIER));
  const isMaxTier = currentTier >= MAX_SEASON_PASS_TIER;
  const xpIntoCurrentTier = isMaxTier ? XP_PER_SEASON_TIER : totalXp % XP_PER_SEASON_TIER;
  const xpToNextTier = isMaxTier ? 0 : XP_PER_SEASON_TIER - xpIntoCurrentTier;
  const progressPercent = isMaxTier
    ? 100
    : Math.max(0, Math.min(100, Math.round((xpIntoCurrentTier / XP_PER_SEASON_TIER) * 100)));

  return {
    currentTier,
    maxTier: MAX_SEASON_PASS_TIER,
    totalXp,
    xpIntoCurrentTier,
    xpPerTier: XP_PER_SEASON_TIER,
    xpToNextTier,
    progressPercent,
    isMaxTier,
  };
}

export function countClaimableBattlePassRewards(state: SubscriptionAndPassState): number {
  const safe = sanitizeSubscriptionAndPassState(state);
  const { currentTier } = getBattlePassLevelSummary(safe);
  if (currentTier <= 0) {
    return 0;
  }

  const claimedFree = new Set<number>(safe.claimedFreeTiers);
  const claimedPremium = new Set<number>(safe.claimedPremiumTiers);
  let count = 0;

  for (const tierSpec of BATTLE_PASS_TIERS) {
    if (tierSpec.tier <= currentTier) {
      if (!claimedFree.has(tierSpec.tier)) {
        count += 1;
      }
      if (safe.isPremiumPassUnlocked && !claimedPremium.has(tierSpec.tier)) {
        count += 1;
      }
    }
  }
  return count;
}

export function loadSubscriptionAndPassState(): SubscriptionAndPassState {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return createDefaultSubscriptionAndPassState();
  }
  try {
    const serialized = storage.getItem(SEASON_PASS_STORAGE_KEY);
    if (!serialized) {
      return createDefaultSubscriptionAndPassState();
    }
    return sanitizeSubscriptionAndPassState(JSON.parse(serialized));
  } catch {
    return createDefaultSubscriptionAndPassState();
  }
}

export function saveSubscriptionAndPassState(state: SubscriptionAndPassState): void {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(
      SEASON_PASS_STORAGE_KEY,
      JSON.stringify(sanitizeSubscriptionAndPassState(state)),
    );
  } catch {
    // Ignore quota or storage restriction errors safely.
  }
}

export function addBattlePassXp(
  state: SubscriptionAndPassState,
  xpDelta: number,
): SubscriptionAndPassState {
  const safe = sanitizeSubscriptionAndPassState(state);
  const delta = sanitizeNonNegativeInt(xpDelta, 0);
  if (delta <= 0) {
    return safe;
  }
  return {
    ...safe,
    battlePassXp: Math.min(MAX_SEASON_PASS_XP, safe.battlePassXp + delta),
  };
}

export function recordBattlePassMissionProgress(
  state: SubscriptionAndPassState,
  missionId: BattlePassMissionId,
  delta = 1,
): SubscriptionAndPassState {
  const safe = sanitizeSubscriptionAndPassState(state);
  const mission = BATTLE_PASS_MISSIONS.find((item) => item.id === missionId);
  const safeDelta = sanitizeNonNegativeInt(delta, 0);
  if (!mission || safeDelta <= 0) {
    return safe;
  }

  const prevCount = safe.missionProgressById[mission.id] ?? 0;
  if (prevCount >= mission.target) {
    return safe;
  }

  const nextCount = Math.min(mission.target, prevCount + safeDelta);
  const completedNow = prevCount < mission.target && nextCount >= mission.target;

  return {
    ...safe,
    battlePassXp: completedNow
      ? Math.min(MAX_SEASON_PASS_XP, safe.battlePassXp + mission.xpReward)
      : safe.battlePassXp,
    missionProgressById: {
      ...safe.missionProgressById,
      [mission.id]: nextCount,
    },
  };
}

export function unlockPremiumBattlePass(state: SubscriptionAndPassState): PassActionResult {
  const safe = sanitizeSubscriptionAndPassState(state);
  if (safe.isPremiumPassUnlocked) {
    return {
      ok: false,
      nextState: safe,
      messageFa: 'مسیر ویژه بتل‌پس از قبل فعال است.',
    };
  }
  return {
    ok: true,
    nextState: {
      ...safe,
      isPremiumPassUnlocked: true,
    },
    messageFa: 'مسیر ویژه بتل‌پس فصلی با موفقیت فعال شد.',
  };
}

export function claimBattlePassTierReward(
  state: SubscriptionAndPassState,
  tier: number,
  track: BattlePassTrack,
): ClaimBattlePassTierRewardResult {
  const safe = sanitizeSubscriptionAndPassState(state);
  const tierSpec = BATTLE_PASS_TIERS.find((item) => item.tier === tier);
  if (!tierSpec) {
    return {
      ok: false,
      nextState: safe,
      reward: null,
      messageFa: 'سطح انتخاب‌شده معتبر نیست.',
    };
  }

  const summary = getBattlePassLevelSummary(safe);
  if (summary.currentTier < tierSpec.tier) {
    return {
      ok: false,
      nextState: safe,
      reward: null,
      messageFa: `سطح ${tierSpec.tier.toLocaleString('fa-IR')} هنوز باز نشده است.`,
    };
  }

  if (track === 'premium' && !safe.isPremiumPassUnlocked) {
    return {
      ok: false,
      nextState: safe,
      reward: null,
      messageFa: 'برای دریافت پاداش‌های مسیر ویژه ابتدا بتل‌پس را ارتقا دهید.',
    };
  }

  const claimedList = track === 'free' ? safe.claimedFreeTiers : safe.claimedPremiumTiers;
  if (claimedList.includes(tierSpec.tier)) {
    return {
      ok: false,
      nextState: safe,
      reward: null,
      messageFa: 'این پاداش قبلاً دریافت شده است.',
    };
  }

  const reward = track === 'free' ? tierSpec.freeReward : tierSpec.premiumReward;

  const nextState: SubscriptionAndPassState = {
    ...safe,
    claimedFreeTiers:
      track === 'free'
        ? [...safe.claimedFreeTiers, tierSpec.tier].sort((a, b) => a - b)
        : safe.claimedFreeTiers,
    claimedPremiumTiers:
      track === 'premium'
        ? [...safe.claimedPremiumTiers, tierSpec.tier].sort((a, b) => a - b)
        : safe.claimedPremiumTiers,
  };

  return {
    ok: true,
    nextState,
    reward,
    messageFa: `پاداش «${reward.titleFa}» دریافت شد.`,
  };
}

export const claimBattlePassReward = claimBattlePassTierReward;

export function activateMasterArchitectSubscription(
  state: SubscriptionAndPassState,
  nowMs = Date.now(),
): PassActionResult {
  const safe = sanitizeSubscriptionAndPassState(state);
  const safeNow = sanitizeNonNegativeInt(nowMs, Date.now());
  const baseMs =
    safe.subscriptionExpiresAtMs && safe.subscriptionExpiresAtMs > safeNow
      ? safe.subscriptionExpiresAtMs
      : safeNow;

  return {
    ok: true,
    nextState: {
      ...safe,
      isMasterArchitectSubscribed: true,
      subscriptionExpiresAtMs: baseMs + SUBSCRIPTION_DURATION_MS,
    },
    messageFa: 'اشتراک ماهانه معمار ارشد با موفقیت فعال شد.',
  };
}
