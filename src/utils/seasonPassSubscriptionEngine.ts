/**
 * Phase 32 — Master Architect Convenience Subscription & Seasonal Battle Pass Engine
 * Pure, SSR/test-safe catalog, finite-guarded progress evaluator, deterministic tier claimer,
 * IAP-ready toggle helper, and local persistence (schemaVersion: 2).
 *
 * Strictly Fair Play: zero Pay-to-Win combat, economy, or stat multipliers.
 */

export type SubscriptionPerk = {
  id: string;
  titleFa: string;
  detailFa: string;
  isConvenienceOnly: true;
};

export const MASTER_ARCHITECT_PERKS: readonly SubscriptionPerk[] = Object.freeze([
  Object.freeze({
    id: 'remove_optional_ads',
    titleFa: 'حذف کامل تبلیغات اختیاری',
    detailFa: 'دریافت مستقیم پاداش‌های اختیاری بدون نمایش تبلیغ و بدون توقف در ریتم بازی.',
    isConvenienceOnly: true,
  }),
  Object.freeze({
    id: 'build_queue_three',
    titleFa: 'صف ساخت هم‌زمان تا ۳ بنا',
    detailFa: 'چیدمان خودکار تا ۳ دستور ساخت‌وساز پشت‌سرهم برای راحتی مدیریت پایتخت بدون تغییر آمار نبرد.',
    isConvenienceOnly: true,
  }),
  Object.freeze({
    id: 'master_architect_badge',
    titleFa: 'نشان اختصاصی معمار ارشد',
    detailFa: 'نشان افتخاری و حاشیه طلایی اختصاصی در نمایه و تالار شهر؛ کاملاً تزئینی.',
    isConvenienceOnly: true,
  }),
  Object.freeze({
    id: 'daily_cosmetic_crystals',
    titleFa: 'پاداش کریستال تزئینی روزانه',
    detailFa: 'دریافت روزانه ۲۵ کریستال تزئینی برای آزادسازی اسکین‌ها و جلوه‌های بصری فروشگاه.',
    isConvenienceOnly: true,
  }),
]);

export type BattlePassRewardTrack = 'free' | 'premium';

export type BattlePassTierSpec = {
  tier: number;
  xpRequired: number;
  freeRewardFa: string;
  freeCrystals: number;
  premiumRewardFa: string;
  premiumCrystals: number;
  highlightCosmeticId?: string;
};

export const SEASON_1_ID = 'season_1_sepeededam_takvin';
export const SEASON_1_TITLE_FA = 'فصل ۱: سپیده‌دم تکوین';
export const SEASON_PASS_SUBSCRIPTION_STORAGE_KEY = 'takvin_season_pass_subscription_v2';

export const SEASON_1_BATTLE_PASS_TIERS: readonly BattlePassTierSpec[] = Object.freeze([
  Object.freeze({
    tier: 1,
    xpRequired: 100,
    freeRewardFa: '۴۰ کریستال تزئینی آغاز فصل',
    freeCrystals: 40,
    premiumRewardFa: '۷۵ کریستال تزئینی + افق کهربایی سپیده‌دم',
    premiumCrystals: 75,
    highlightCosmeticId: 'atmo_amber_horizon',
  }),
  Object.freeze({
    tier: 2,
    xpRequired: 250,
    freeRewardFa: '۴۵ کریستال تزئینی + نشان سپیده‌دم',
    freeCrystals: 45,
    premiumRewardFa: '۹۰ کریستال تزئینی ویژه فصل',
    premiumCrystals: 90,
  }),
  Object.freeze({
    tier: 3,
    xpRequired: 450,
    freeRewardFa: '۵۰ کریستال تزئینی',
    freeCrystals: 50,
    premiumRewardFa: '۱۱۰ کریستال تزئینی + مه لاجوردی دائو',
    premiumCrystals: 110,
    highlightCosmeticId: 'dao_azure_mist',
  }),
  Object.freeze({
    tier: 4,
    xpRequired: 700,
    freeRewardFa: '۵۵ کریستال تزئینی + قاب نقره‌ای پایتخت',
    freeCrystals: 55,
    premiumRewardFa: '۱۲۰ کریستال تزئینی',
    premiumCrystals: 120,
  }),
  Object.freeze({
    tier: 5,
    xpRequired: 1000,
    freeRewardFa: '۷۵ کریستال تزئینی (نقطه عطف نیم‌فصل)',
    freeCrystals: 75,
    premiumRewardFa: '۱۵۰ کریستال تزئینی + اسکین معماری فیروزه‌ای پارسی',
    premiumCrystals: 150,
    highlightCosmeticId: 'arch_persian_turquoise',
  }),
  Object.freeze({
    tier: 6,
    xpRequired: 1350,
    freeRewardFa: '۶۵ کریستال تزئینی',
    freeCrystals: 65,
    premiumRewardFa: '۱۳۵ کریستال تزئینی + تم غروب ارغوانی',
    premiumCrystals: 135,
    highlightCosmeticId: 'atmo_crimson_violet_dusk',
  }),
  Object.freeze({
    tier: 7,
    xpRequired: 1750,
    freeRewardFa: '۷۵ کریستال تزئینی',
    freeCrystals: 75,
    premiumRewardFa: '۱۶۰ کریستال تزئینی + افکت دائوی نیلوفر زرین',
    premiumCrystals: 160,
    highlightCosmeticId: 'dao_golden_lotus',
  }),
  Object.freeze({
    tier: 8,
    xpRequired: 2200,
    freeRewardFa: '۸۵ کریستال تزئینی + عنوان پیشتاز تکوین',
    freeCrystals: 85,
    premiumRewardFa: '۱۷۵ کریستال تزئینی + پوسته نژادی زره‌طلایی',
    premiumCrystals: 175,
    highlightCosmeticId: 'race_golden_armor',
  }),
  Object.freeze({
    tier: 9,
    xpRequired: 2700,
    freeRewardFa: '۹۵ کریستال تزئینی',
    freeCrystals: 95,
    premiumRewardFa: '۲۰۰ کریستال تزئینی + اسکین معماری یشم آسمانی',
    premiumCrystals: 200,
    highlightCosmeticId: 'arch_celestial_jade',
  }),
  Object.freeze({
    tier: 10,
    xpRequired: 3250,
    freeRewardFa: '۱۵۰ کریستال تزئینی + نشان پایان‌فصل',
    freeCrystals: 150,
    premiumRewardFa: '۳۰۰ کریستال تزئینی + هاله دائوی کهکشانی',
    premiumCrystals: 300,
    highlightCosmeticId: 'dao_galactic_halo',
  }),
]);

export type SeasonPassState = {
  seasonId: string;
  seasonXp: number;
  hasMasterSubscription: boolean;
  hasPremiumPass: boolean;
  claimedFreeTiers: readonly number[];
  claimedPremiumTiers: readonly number[];
};

export const DEFAULT_SEASON_PASS_STATE: SeasonPassState = Object.freeze({
  seasonId: SEASON_1_ID,
  seasonXp: 120,
  hasMasterSubscription: false,
  hasPremiumPass: false,
  claimedFreeTiers: Object.freeze([]),
  claimedPremiumTiers: Object.freeze([]),
});

export interface SeasonPassProgressSummary {
  currentTier: number;
  maxTier: number;
  nextTierXp: number;
  tierProgress01: number;
  claimableFreeCount: number;
  claimablePremiumCount: number;
}

export interface ClaimBattlePassTierParams {
  state: SeasonPassState;
  tier: number;
  track: BattlePassRewardTrack;
}

export interface ClaimBattlePassTierResult {
  ok: boolean;
  reasonFa: string;
  crystalsAwarded: number;
  nextState: SeasonPassState;
}

export interface ToggleSubscriptionOrPassParams {
  state: SeasonPassState;
  target: 'subscription' | 'premium_pass';
  active: boolean;
}

const TIER_BY_NUMBER: ReadonlyMap<number, BattlePassTierSpec> = new Map(
  SEASON_1_BATTLE_PASS_TIERS.map((spec) => [spec.tier, spec]),
);

function toSafeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.floor(value);
}

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  if (value >= 1) {
    return 1;
  }
  return value;
}

function sanitizeClaimedTiers(tiers: readonly number[] | unknown): number[] {
  if (!Array.isArray(tiers)) {
    return [];
  }
  const seen = new Set<number>();
  const clean: number[] = [];
  for (const entry of tiers) {
    if (typeof entry === 'number' && Number.isFinite(entry)) {
      const normalized = Math.floor(entry);
      if (TIER_BY_NUMBER.has(normalized) && !seen.has(normalized)) {
        seen.add(normalized);
        clean.push(normalized);
      }
    }
  }
  clean.sort((a, b) => a - b);
  return clean;
}

export function sanitizeSeasonPassState(raw: unknown): SeasonPassState {
  if (!raw || typeof raw !== 'object') {
    return {
      seasonId: DEFAULT_SEASON_PASS_STATE.seasonId,
      seasonXp: DEFAULT_SEASON_PASS_STATE.seasonXp,
      hasMasterSubscription: DEFAULT_SEASON_PASS_STATE.hasMasterSubscription,
      hasPremiumPass: DEFAULT_SEASON_PASS_STATE.hasPremiumPass,
      claimedFreeTiers: [],
      claimedPremiumTiers: [],
    };
  }

  const candidate = raw as Partial<SeasonPassState>;
  const seasonId =
    typeof candidate.seasonId === 'string' && candidate.seasonId.trim().length > 0
      ? candidate.seasonId.trim()
      : SEASON_1_ID;

  return {
    seasonId,
    seasonXp: toSafeNonNegativeInt(candidate.seasonXp, 0),
    hasMasterSubscription: Boolean(candidate.hasMasterSubscription),
    hasPremiumPass: Boolean(candidate.hasPremiumPass),
    claimedFreeTiers: sanitizeClaimedTiers(candidate.claimedFreeTiers),
    claimedPremiumTiers: sanitizeClaimedTiers(candidate.claimedPremiumTiers),
  };
}

export function evaluateSeasonPassProgress(
  state: SeasonPassState,
): SeasonPassProgressSummary {
  const safeState = sanitizeSeasonPassState(state);
  const xp = safeState.seasonXp;
  const maxTier = SEASON_1_BATTLE_PASS_TIERS.length;

  let currentTier = 0;
  let prevTierXp = 0;
  let nextTierXp = SEASON_1_BATTLE_PASS_TIERS[0]?.xpRequired ?? 100;

  for (let i = 0; i < SEASON_1_BATTLE_PASS_TIERS.length; i += 1) {
    const spec = SEASON_1_BATTLE_PASS_TIERS[i];
    if (xp >= spec.xpRequired) {
      currentTier = spec.tier;
      prevTierXp = spec.xpRequired;
    } else {
      nextTierXp = spec.xpRequired;
      break;
    }
  }

  const lastTierSpec = SEASON_1_BATTLE_PASS_TIERS[maxTier - 1];
  let tierProgress01 = 0;
  if (currentTier >= maxTier && lastTierSpec) {
    nextTierXp = lastTierSpec.xpRequired;
    tierProgress01 = 1;
  } else {
    const span = nextTierXp - prevTierXp;
    tierProgress01 = span > 0 && Number.isFinite(span) ? clamp01((xp - prevTierXp) / span) : 0;
  }

  const claimedFreeSet = new Set<number>(safeState.claimedFreeTiers);
  const claimedPremiumSet = new Set<number>(safeState.claimedPremiumTiers);

  let claimableFreeCount = 0;
  let claimablePremiumCount = 0;

  for (const spec of SEASON_1_BATTLE_PASS_TIERS) {
    if (xp < spec.xpRequired) {
      continue;
    }
    if (!claimedFreeSet.has(spec.tier)) {
      claimableFreeCount += 1;
    }
    if (safeState.hasPremiumPass && !claimedPremiumSet.has(spec.tier)) {
      claimablePremiumCount += 1;
    }
  }

  return {
    currentTier,
    maxTier,
    nextTierXp,
    tierProgress01,
    claimableFreeCount,
    claimablePremiumCount,
  };
}

export function claimBattlePassTier(
  params: ClaimBattlePassTierParams,
): ClaimBattlePassTierResult {
  const safeState = sanitizeSeasonPassState(params?.state);

  if (typeof params?.tier !== 'number' || !Number.isFinite(params.tier)) {
    return {
      ok: false,
      reasonFa: 'شماره سطح انتخاب‌شده معتبر نیست.',
      crystalsAwarded: 0,
      nextState: safeState,
    };
  }

  const targetTier = Math.floor(params.tier);
  const spec = TIER_BY_NUMBER.get(targetTier);
  if (!spec) {
    return {
      ok: false,
      reasonFa: 'سطح انتخاب‌شده در بتل‌پس فصل جاری یافت نشد.',
      crystalsAwarded: 0,
      nextState: safeState,
    };
  }

  const track: BattlePassRewardTrack = params.track === 'premium' ? 'premium' : 'free';

  if (safeState.seasonXp < spec.xpRequired) {
    const neededXp = spec.xpRequired - safeState.seasonXp;
    return {
      ok: false,
      reasonFa: `برای باز کردن سطح ${spec.tier} به ${neededXp} امتیاز فصلی بیشتر نیاز دارید.`,
      crystalsAwarded: 0,
      nextState: safeState,
    };
  }

  if (track === 'premium') {
    if (!safeState.hasPremiumPass) {
      return {
        ok: false,
        reasonFa: 'برای دریافت جوایز مسیر ویژه، ابتدا بتل‌پس ویژه را فعال کنید.',
        crystalsAwarded: 0,
        nextState: safeState,
      };
    }

    if (safeState.claimedPremiumTiers.includes(spec.tier)) {
      return {
        ok: false,
        reasonFa: `جایزه مسیر ویژه سطح ${spec.tier} پیش‌تر دریافت شده است.`,
        crystalsAwarded: 0,
        nextState: safeState,
      };
    }

    const crystalsAwarded = toSafeNonNegativeInt(spec.premiumCrystals, 0);
    const nextClaimedPremium = sanitizeClaimedTiers([
      ...safeState.claimedPremiumTiers,
      spec.tier,
    ]);

    return {
      ok: true,
      reasonFa: `جایزه مسیر ویژه سطح ${spec.tier} دریافت شد (+${crystalsAwarded} کریستال تزئینی).`,
      crystalsAwarded,
      nextState: {
        ...safeState,
        claimedPremiumTiers: nextClaimedPremium,
      },
    };
  }

  if (safeState.claimedFreeTiers.includes(spec.tier)) {
    return {
      ok: false,
      reasonFa: `جایزه مسیر رایگان سطح ${spec.tier} پیش‌تر دریافت شده است.`,
      crystalsAwarded: 0,
      nextState: safeState,
    };
  }

  const crystalsAwarded = toSafeNonNegativeInt(spec.freeCrystals, 0);
  const nextClaimedFree = sanitizeClaimedTiers([
    ...safeState.claimedFreeTiers,
    spec.tier,
  ]);

  return {
    ok: true,
    reasonFa: `جایزه مسیر رایگان سطح ${spec.tier} دریافت شد (+${crystalsAwarded} کریستال تزئینی).`,
    crystalsAwarded,
    nextState: {
      ...safeState,
      claimedFreeTiers: nextClaimedFree,
    },
  };
}

export function toggleSubscriptionOrPass(
  params: ToggleSubscriptionOrPassParams,
): SeasonPassState {
  const safeState = sanitizeSeasonPassState(params?.state);
  const isActive = Boolean(params?.active);

  if (params?.target === 'subscription') {
    return {
      ...safeState,
      hasMasterSubscription: isActive,
    };
  }

  return {
    ...safeState,
    hasPremiumPass: isActive,
  };
}

interface PersistedSeasonPassEnvelope {
  schemaVersion: 2;
  state: SeasonPassState;
}

export function loadSeasonPassState(): SeasonPassState {
  if (typeof window === 'undefined') {
    return sanitizeSeasonPassState(DEFAULT_SEASON_PASS_STATE);
  }
  try {
    const raw = window.localStorage.getItem(SEASON_PASS_SUBSCRIPTION_STORAGE_KEY);
    if (!raw) {
      return sanitizeSeasonPassState(DEFAULT_SEASON_PASS_STATE);
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      'state' in (parsed as Record<string, unknown>)
    ) {
      return sanitizeSeasonPassState((parsed as PersistedSeasonPassEnvelope).state);
    }
    return sanitizeSeasonPassState(parsed);
  } catch {
    return sanitizeSeasonPassState(DEFAULT_SEASON_PASS_STATE);
  }
}

export function saveSeasonPassState(state: SeasonPassState): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const envelope: PersistedSeasonPassEnvelope = {
      schemaVersion: 2,
      state: sanitizeSeasonPassState(state),
    };
    window.localStorage.setItem(
      SEASON_PASS_SUBSCRIPTION_STORAGE_KEY,
      JSON.stringify(envelope),
    );
  } catch {
    // Ignore storage quota or restricted browser mode errors safely.
  }
}
