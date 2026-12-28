/**
 * Phase 33 — Optional Rewarded Ads Engine (Tapsell / Adivery / AdMob)
 * Pure, deterministic, SSR/test-safe state & placement helpers.
 * Stored strictly under its own localStorage key, separate from schemaVersion: 2 saves.
 */

export type AdNetworkProviderId = 'tapsell' | 'adivery' | 'admob' | 'web_preview';

export type RewardedAdPlacementId =
  | 'bonus_energy'
  | 'double_dungeon_loot'
  | 'build_speedup'
  | 'daily_cosmic_shards';

export interface RewardedAdPlacementSpec {
  id: RewardedAdPlacementId;
  titleFa: string;
  descriptionFa: string;
  rewardLabelFa: string;
  dailyLimit: number;
  cooldownMinutes: number;
  rewardKind: 'energy' | 'gold' | 'build_boost' | 'cosmic_shards';
  rewardAmount: number;
  placementKeys: Record<'tapsell' | 'adivery' | 'admob', string>;
}

export interface RewardedAdsState {
  activeProvider: AdNetworkProviderId;
  dayKey: string;
  claimsTodayByPlacement: Record<string, number>;
  lastClaimTimestampByPlacement: Record<string, number>;
  totalCompletedViews: number;
}

export interface RewardedAdBridgeResult {
  completed: boolean;
  bypassedViaSubscription: boolean;
  provider: AdNetworkProviderId;
  messageFa: string;
}

export interface RewardedAdPlacementAvailability {
  canClaim: boolean;
  remainingToday: number;
  cooldownSecondsLeft: number;
  reasonFa: string;
}

export interface RecordRewardedAdClaimResult {
  ok: boolean;
  nextState: RewardedAdsState;
  spec?: RewardedAdPlacementSpec;
  messageFa: string;
}

export const REWARDED_ADS_STORAGE_KEY = 'takvin_rewarded_ads_v1';

const VALID_PROVIDERS: ReadonlySet<AdNetworkProviderId> = new Set([
  'tapsell',
  'adivery',
  'admob',
  'web_preview',
]);

const LEGACY_REWARDED_AD_PLACEMENTS: readonly RewardedAdPlacementSpec[] = Object.freeze([
  Object.freeze({
    id: 'bonus_energy',
    titleFa: 'انرژی اضطراری معمار',
    descriptionFa: 'با مشاهده یک ویدیوی کوتاه اختیاری، ۴۰ واحد انرژی فوری دریافت کنید.',
    rewardLabelFa: '+۴۰ انرژی',
    dailyLimit: 3,
    cooldownMinutes: 10,
    rewardKind: 'energy',
    rewardAmount: 40,
    placementKeys: Object.freeze({
      tapsell: 'takvin_tapsell_bonus_energy',
      adivery: 'takvin_adivery_bonus_energy',
      admob: 'ca-app-pub-takvin/bonus_energy',
    }),
  }),
  Object.freeze({
    id: 'double_dungeon_loot',
    titleFa: 'دو برابر کردن غنیمت دانجن',
    descriptionFa: 'معادل ۲۵۰ طلای اضافی از غنیمت سیاهچاله به خزانه پایتخت بیفزایید.',
    rewardLabelFa: '+۲۵۰ طلا',
    dailyLimit: 2,
    cooldownMinutes: 15,
    rewardKind: 'gold',
    rewardAmount: 250,
    placementKeys: Object.freeze({
      tapsell: 'takvin_tapsell_double_dungeon_loot',
      adivery: 'takvin_adivery_double_dungeon_loot',
      admob: 'ca-app-pub-takvin/double_dungeon_loot',
    }),
  }),
  Object.freeze({
    id: 'build_speedup',
    titleFa: 'تسریع فوری ساخت‌وساز',
    descriptionFa: 'پروژه فعال ساخت‌وساز یا ارتقای بنا را به‌صورت فوری تسریع و تکمیل کنید.',
    rewardLabelFa: 'تسریع فوری پروژه',
    dailyLimit: 3,
    cooldownMinutes: 10,
    rewardKind: 'build_boost',
    rewardAmount: 1,
    placementKeys: Object.freeze({
      tapsell: 'takvin_tapsell_build_speedup',
      adivery: 'takvin_adivery_build_speedup',
      admob: 'ca-app-pub-takvin/build_speedup',
    }),
  }),
  Object.freeze({
    id: 'daily_cosmic_shards',
    titleFa: 'کریستال کیهانی رایگان',
    descriptionFa: 'روزی یک بار ۲۵ کریستال کیهانی رایگان برای فروشگاه تزئینی دریافت کنید.',
    rewardLabelFa: '+۲۵ کریستال کیهانی',
    dailyLimit: 1,
    cooldownMinutes: 0,
    rewardKind: 'cosmic_shards',
    rewardAmount: 25,
    placementKeys: Object.freeze({
      tapsell: 'takvin_tapsell_daily_cosmic_shards',
      adivery: 'takvin_adivery_daily_cosmic_shards',
      admob: 'ca-app-pub-takvin/daily_cosmic_shards',
    }),
  }),
]);

function isValidProvider(value: unknown): value is AdNetworkProviderId {
  return typeof value === 'string' && VALID_PROVIDERS.has(value as AdNetworkProviderId);
}

function sanitizeNowMs(nowMs?: number): number {
  if (typeof nowMs === 'number' && Number.isFinite(nowMs) && nowMs >= 0) {
    return Math.floor(nowMs);
  }
  const fallback = Date.now();
  return Number.isFinite(fallback) && fallback >= 0 ? Math.floor(fallback) : 0;
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.floor(value);
}

function toUtcDayKey(nowMs: number): string {
  const date = new Date(sanitizeNowMs(nowMs));
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function sanitizeNumericMap(raw: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const clean = sanitizeNonNegativeInt(value, -1);
    if (clean >= 0) {
      result[key] = clean;
    }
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

function normalizeStateForDay(raw: unknown, nowMs: number): RewardedAdsState {
  const currentDayKey = toUtcDayKey(nowMs);
  const detectedProvider = detectPreferredAdProvider();

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      activeProvider: detectedProvider,
      dayKey: currentDayKey,
      claimsTodayByPlacement: {},
      lastClaimTimestampByPlacement: {},
      totalCompletedViews: 0,
    };
  }

  const candidate = raw as Partial<RewardedAdsState>;
  const savedDayKey =
    typeof candidate.dayKey === 'string' && candidate.dayKey.trim().length > 0
      ? candidate.dayKey.trim()
      : '';
  const sameDay = savedDayKey === currentDayKey;

  return {
    activeProvider: isValidProvider(candidate.activeProvider)
      ? candidate.activeProvider
      : detectedProvider,
    dayKey: currentDayKey,
    claimsTodayByPlacement: sameDay ? sanitizeNumericMap(candidate.claimsTodayByPlacement) : {},
    lastClaimTimestampByPlacement: sanitizeNumericMap(candidate.lastClaimTimestampByPlacement),
    totalCompletedViews: sanitizeNonNegativeInt(candidate.totalCompletedViews, 0),
  };
}

export function getRewardedAdPlacements(): readonly RewardedAdPlacementSpec[] {
  return LEGACY_REWARDED_AD_PLACEMENTS;
}

export function detectPreferredAdProvider(): AdNetworkProviderId {
  try {
    if (typeof window === 'undefined') {
      return 'web_preview';
    }
    const win = window as unknown as Record<string, unknown>;

    const customBridge = win.TakvinAdBridge;
    if (customBridge && typeof customBridge === 'object') {
      const bridgeRecord = customBridge as Record<string, unknown>;
      if (isValidProvider(bridgeRecord.provider)) {
        return bridgeRecord.provider;
      }
      if (typeof bridgeRecord.getProvider === 'function') {
        const reported = (bridgeRecord.getProvider as () => unknown)();
        if (isValidProvider(reported)) {
          return reported;
        }
      }
    }

    const capacitor = win.Capacitor as { Plugins?: Record<string, unknown> } | undefined;
    const plugins = capacitor?.Plugins;

    if (win.Tapsell || win.TapsellPlus || plugins?.Tapsell || plugins?.TapsellPlus) {
      return 'tapsell';
    }
    if (win.Adivery || plugins?.Adivery) {
      return 'adivery';
    }
    if (win.AdMob || win.admob || plugins?.AdMob) {
      return 'admob';
    }
  } catch {
    return 'web_preview';
  }

  return 'web_preview';
}

export function loadRewardedAdsState(nowMs?: number): RewardedAdsState {
  const safeNow = sanitizeNowMs(nowMs);
  const storage = getSafeLocalStorage();
  if (!storage) {
    return normalizeStateForDay(null, safeNow);
  }
  try {
    const serialized = storage.getItem(REWARDED_ADS_STORAGE_KEY);
    if (!serialized) {
      return normalizeStateForDay(null, safeNow);
    }
    return normalizeStateForDay(JSON.parse(serialized), safeNow);
  } catch {
    return normalizeStateForDay(null, safeNow);
  }
}

export function saveRewardedAdsState(state: RewardedAdsState): void {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return;
  }
  try {
    const cleanState: RewardedAdsState = {
      activeProvider: isValidProvider(state?.activeProvider)
        ? state.activeProvider
        : detectPreferredAdProvider(),
      dayKey:
        typeof state?.dayKey === 'string' && state.dayKey.trim().length > 0
          ? state.dayKey.trim()
          : toUtcDayKey(sanitizeNowMs()),
      claimsTodayByPlacement: sanitizeNumericMap(state?.claimsTodayByPlacement),
      lastClaimTimestampByPlacement: sanitizeNumericMap(state?.lastClaimTimestampByPlacement),
      totalCompletedViews: sanitizeNonNegativeInt(state?.totalCompletedViews, 0),
    };
    storage.setItem(REWARDED_ADS_STORAGE_KEY, JSON.stringify(cleanState));
  } catch {
    // Ignore quota or storage restriction errors safely.
  }
}

export function getPlacementAvailability(
  state: RewardedAdsState,
  placementId: RewardedAdPlacementId,
  nowMs?: number,
): RewardedAdPlacementAvailability {
  const spec = LEGACY_REWARDED_AD_PLACEMENTS.find((item) => item.id === placementId);
  if (!spec) {
    return {
      canClaim: false,
      remainingToday: 0,
      cooldownSecondsLeft: 0,
      reasonFa: 'جایگاه تبلیغ پاداش‌دار معتبر نیست.',
    };
  }

  const safeNow = sanitizeNowMs(nowMs);
  const normalized = normalizeStateForDay(state, safeNow);
  const dailyLimit = sanitizeNonNegativeInt(spec.dailyLimit, 0);
  const claimsToday = sanitizeNonNegativeInt(normalized.claimsTodayByPlacement[placementId], 0);
  const remainingToday = Math.max(0, dailyLimit - claimsToday);

  if (remainingToday <= 0) {
    return {
      canClaim: false,
      remainingToday: 0,
      cooldownSecondsLeft: 0,
      reasonFa: 'سقف روزانه این پاداش تکمیل شده است.',
    };
  }

  const cooldownMinutes = sanitizeNonNegativeInt(spec.cooldownMinutes, 0);
  const cooldownMs = cooldownMinutes * 60_000;
  const lastClaimTs = sanitizeNonNegativeInt(normalized.lastClaimTimestampByPlacement[placementId], 0);

  if (cooldownMs > 0 && lastClaimTs > 0) {
    const elapsedMs = safeNow - lastClaimTs;
    if (Number.isFinite(elapsedMs) && elapsedMs < cooldownMs) {
      const remainingMs = cooldownMs - Math.max(0, elapsedMs);
      const cooldownSecondsLeft = Math.max(1, Math.ceil(remainingMs / 1000));
      const minutesLeft = Math.ceil(cooldownSecondsLeft / 60);
      return {
        canClaim: false,
        remainingToday,
        cooldownSecondsLeft,
        reasonFa: `تا دریافت بعدی حدود ${minutesLeft.toLocaleString('fa-IR')} دقیقه زمان باقی است.`,
      };
    }
  }

  return {
    canClaim: true,
    remainingToday,
    cooldownSecondsLeft: 0,
    reasonFa: 'آماده دریافت پاداش',
  };
}

export function recordRewardedAdClaim(
  state: RewardedAdsState,
  placementId: RewardedAdPlacementId,
  nowMs?: number,
): RecordRewardedAdClaimResult {
  const safeNow = sanitizeNowMs(nowMs);
  const normalized = normalizeStateForDay(state, safeNow);
  const spec = LEGACY_REWARDED_AD_PLACEMENTS.find((item) => item.id === placementId);

  if (!spec) {
    return {
      ok: false,
      nextState: normalized,
      messageFa: 'جایگاه تبلیغ پاداش‌دار معتبر نیست.',
    };
  }

  const availability = getPlacementAvailability(normalized, placementId, safeNow);
  if (!availability.canClaim) {
    return {
      ok: false,
      nextState: normalized,
      spec,
      messageFa: availability.reasonFa,
    };
  }

  const prevClaims = sanitizeNonNegativeInt(normalized.claimsTodayByPlacement[placementId], 0);
  const nextState: RewardedAdsState = {
    ...normalized,
    claimsTodayByPlacement: {
      ...normalized.claimsTodayByPlacement,
      [placementId]: prevClaims + 1,
    },
    lastClaimTimestampByPlacement: {
      ...normalized.lastClaimTimestampByPlacement,
      [placementId]: safeNow,
    },
    totalCompletedViews: normalized.totalCompletedViews + 1,
  };

  return {
    ok: true,
    nextState,
    spec,
    messageFa: `پاداش «${spec.titleFa}» (${spec.rewardLabelFa}) با موفقیت دریافت شد.`,
  };
}

// ---------------------------------------------------------------------------
// Phase 33 — Optional Rewarded Ads (Tapsell / Adivery / AdMob Adapter Layer)
// Zero Forced / Interstitial Ads · Instant Ad-Free Claim for Master Architects
// ---------------------------------------------------------------------------

export type AdNetworkProvider = 'tapsell' | 'adivery' | 'admob' | 'web_preview';

export type RewardedPlacementId =
  | 'daily_crystal_chest'
  | 'construction_boost'
  | 'dungeon_second_wind'
  | 'caravan_bonus';

export type RewardedPlacementSpec = {
  id: RewardedPlacementId;
  titleFa: string;
  descriptionFa: string;
  rewardLabelFa: string;
  crystalsReward: number;
  dailyCap: number;
  cooldownSec: number;
  isStrictlyOptional: true;
};

export const REWARDED_AD_PLACEMENTS: readonly RewardedPlacementSpec[] = Object.freeze([
  Object.freeze({
    id: 'daily_crystal_chest',
    titleFa: 'صندوقچه کریستال روزانه',
    descriptionFa:
      'با یک انتخاب کاملاً اختیاری در روز، صندوقچه کریستال تزئینی پایتخت را باز کنید.',
    rewardLabelFa: '+۳۵ کریستال تزئینی',
    crystalsReward: 35,
    dailyCap: 1,
    cooldownSec: 0,
    isStrictlyOptional: true,
  }),
  Object.freeze({
    id: 'construction_boost',
    titleFa: 'شتاب ساخت بنا',
    descriptionFa:
      'برای تسریع برنامه‌ریزی ساخت‌وساز و تزئین شهر، کریستال پاداش ساختمانی دریافت کنید.',
    rewardLabelFa: '+۲۰ کریستال تزئینی',
    crystalsReward: 20,
    dailyCap: 3,
    cooldownSec: 600,
    isStrictlyOptional: true,
  }),
  Object.freeze({
    id: 'dungeon_second_wind',
    titleFa: 'فرصت دوم در دانجن',
    descriptionFa:
      'پس از نبردهای دشوار سیاهچاله، روحیه تیم را بازیابی کرده و پاداش کریستال بگیرید.',
    rewardLabelFa: '+۲۵ کریستال تزئینی',
    crystalsReward: 25,
    dailyCap: 2,
    cooldownSec: 900,
    isStrictlyOptional: true,
  }),
  Object.freeze({
    id: 'caravan_bonus',
    titleFa: 'پاداش کاروان تجاری',
    descriptionFa:
      'با همراهی کاروان‌های بازرگانی، سهمیه اضافی کریستال تزئینی برای فروشگاه بگیرید.',
    rewardLabelFa: '+۲۰ کریستال تزئینی',
    crystalsReward: 20,
    dailyCap: 3,
    cooldownSec: 600,
    isStrictlyOptional: true,
  }),
]);

export type RewardedAdUsageState = {
  dateKey: string;
  claimsByPlacement: Record<string, number>;
  lastClaimTsByPlacement: Record<string, number>;
  preferredProvider: AdNetworkProvider;
};

export const DEFAULT_REWARDED_AD_USAGE: RewardedAdUsageState = Object.freeze({
  dateKey: '',
  claimsByPlacement: Object.freeze({}),
  lastClaimTsByPlacement: Object.freeze({}),
  preferredProvider: 'web_preview',
});

export interface EvaluateRewardedPlacementAvailabilityParams {
  placementId: RewardedPlacementId;
  usage: RewardedAdUsageState;
  nowMs: number;
  dateKey: string;
  hasMasterSubscription?: boolean;
}

export interface RewardedPlacementAvailabilityResult {
  canClaim: boolean;
  remainingToday: number;
  cooldownRemainingSec: number;
  instantSkipBySubscription: boolean;
  reasonFa: string;
}

export interface RecordRewardedPlacementClaimParams {
  placementId: RewardedPlacementId;
  usage: RewardedAdUsageState;
  nowMs: number;
  dateKey: string;
  hasMasterSubscription?: boolean;
}

export interface RecordRewardedPlacementClaimResult {
  ok: boolean;
  crystalsAwarded: number;
  reasonFa: string;
  nextUsage: RewardedAdUsageState;
}

export interface RewardedAdAdapter {
  readonly provider?: AdNetworkProvider;
  showRewardedAd(
    placementId: RewardedPlacementId,
  ): Promise<{ completed: boolean; provider: AdNetworkProvider }>;
}

export const REWARDED_AD_USAGE_STORAGE_KEY = 'takvin_rewarded_ad_usage_v2';

const PLACEMENT_BY_ID: ReadonlyMap<RewardedPlacementId, RewardedPlacementSpec> = new Map(
  REWARDED_AD_PLACEMENTS.map((spec) => [spec.id, spec]),
);

function sanitizeDateKey(dateKey: unknown, fallbackNowMs: number): string {
  if (typeof dateKey === 'string' && dateKey.trim().length > 0) {
    return dateKey.trim();
  }
  return toUtcDayKey(fallbackNowMs);
}

export function getRewardedAdDateKey(nowMs?: number): string {
  return toUtcDayKey(sanitizeNowMs(nowMs));
}

function normalizeUsageForDateKey(
  rawUsage: RewardedAdUsageState | unknown,
  dateKey: string,
  safeNowMs: number,
): RewardedAdUsageState {
  const targetDateKey = sanitizeDateKey(dateKey, safeNowMs);
  const candidate =
    rawUsage && typeof rawUsage === 'object' && !Array.isArray(rawUsage)
      ? (rawUsage as Partial<RewardedAdUsageState>)
      : null;

  const preferredProvider: AdNetworkProvider =
    candidate && isValidProvider(candidate.preferredProvider)
      ? candidate.preferredProvider
      : 'web_preview';

  const savedDateKey =
    candidate && typeof candidate.dateKey === 'string' ? candidate.dateKey.trim() : '';

  const isSameDay = savedDateKey.length > 0 && savedDateKey === targetDateKey;

  return {
    dateKey: targetDateKey,
    claimsByPlacement: isSameDay ? sanitizeNumericMap(candidate?.claimsByPlacement) : {},
    lastClaimTsByPlacement: isSameDay
      ? sanitizeNumericMap(candidate?.lastClaimTsByPlacement)
      : {},
    preferredProvider,
  };
}

function formatCooldownFa(cooldownRemainingSec: number): string {
  const safeSec = sanitizeNonNegativeInt(cooldownRemainingSec, 0);
  if (safeSec <= 0) {
    return 'آماده دریافت';
  }
  if (safeSec < 60) {
    return `تا دریافت بعدی ${safeSec.toLocaleString('fa-IR')} ثانیه زمان باقی است.`;
  }
  const minutes = Math.floor(safeSec / 60);
  const seconds = safeSec % 60;
  if (seconds === 0) {
    return `تا دریافت بعدی ${minutes.toLocaleString('fa-IR')} دقیقه زمان باقی است.`;
  }
  return `تا دریافت بعدی ${minutes.toLocaleString('fa-IR')} دقیقه و ${seconds.toLocaleString('fa-IR')} ثانیه زمان باقی است.`;
}

export function evaluateRewardedPlacementAvailability(
  params: EvaluateRewardedPlacementAvailabilityParams,
): RewardedPlacementAvailabilityResult {
  const instantSkipBySubscription = Boolean(params?.hasMasterSubscription);
  const spec = PLACEMENT_BY_ID.get(params?.placementId);
  if (!spec) {
    return {
      canClaim: false,
      remainingToday: 0,
      cooldownRemainingSec: 0,
      instantSkipBySubscription,
      reasonFa: 'جایگاه پاداش اختیاری معتبر نیست.',
    };
  }

  const safeNowMs = sanitizeNowMs(params?.nowMs);
  const normalizedUsage = normalizeUsageForDateKey(params?.usage, params?.dateKey, safeNowMs);

  const dailyCap = sanitizeNonNegativeInt(spec.dailyCap, 0);
  const claimsToday = sanitizeNonNegativeInt(normalizedUsage.claimsByPlacement[spec.id], 0);
  const remainingToday = Math.max(0, dailyCap - claimsToday);

  if (remainingToday <= 0) {
    return {
      canClaim: false,
      remainingToday: 0,
      cooldownRemainingSec: 0,
      instantSkipBySubscription,
      reasonFa: 'سقف روزانه این پاداش اختیاری تکمیل شده است.',
    };
  }

  const cooldownSec = sanitizeNonNegativeInt(spec.cooldownSec, 0);
  const lastClaimTs = sanitizeNonNegativeInt(normalizedUsage.lastClaimTsByPlacement[spec.id], 0);

  if (cooldownSec > 0 && lastClaimTs > 0) {
    const cooldownMs = cooldownSec * 1000;
    const elapsedMs = safeNowMs - lastClaimTs;
    if (Number.isFinite(elapsedMs) && elapsedMs >= 0 && elapsedMs < cooldownMs) {
      const remainingMs = cooldownMs - elapsedMs;
      const cooldownRemainingSec = Math.max(1, Math.ceil(remainingMs / 1000));
      return {
        canClaim: false,
        remainingToday,
        cooldownRemainingSec,
        instantSkipBySubscription,
        reasonFa: formatCooldownFa(cooldownRemainingSec),
      };
    }
  }

  return {
    canClaim: true,
    remainingToday,
    cooldownRemainingSec: 0,
    instantSkipBySubscription,
    reasonFa: instantSkipBySubscription
      ? 'دریافت فوری بدون تبلیغ (اشتراک معمار ارشد)'
      : 'آماده دریافت پاداش اختیاری',
  };
}

export function recordRewardedPlacementClaim(
  params: RecordRewardedPlacementClaimParams,
): RecordRewardedPlacementClaimResult {
  const safeNowMs = sanitizeNowMs(params?.nowMs);
  const normalizedUsage = normalizeUsageForDateKey(params?.usage, params?.dateKey, safeNowMs);
  const spec = PLACEMENT_BY_ID.get(params?.placementId);

  if (!spec) {
    return {
      ok: false,
      crystalsAwarded: 0,
      reasonFa: 'جایگاه پاداش اختیاری معتبر نیست.',
      nextUsage: normalizedUsage,
    };
  }

  const availability = evaluateRewardedPlacementAvailability({
    placementId: spec.id,
    usage: normalizedUsage,
    nowMs: safeNowMs,
    dateKey: normalizedUsage.dateKey,
    hasMasterSubscription: params?.hasMasterSubscription,
  });

  if (!availability.canClaim) {
    return {
      ok: false,
      crystalsAwarded: 0,
      reasonFa: availability.reasonFa,
      nextUsage: normalizedUsage,
    };
  }

  const crystalsAwarded = sanitizeNonNegativeInt(spec.crystalsReward, 0);
  const prevClaims = sanitizeNonNegativeInt(normalizedUsage.claimsByPlacement[spec.id], 0);

  const nextUsage: RewardedAdUsageState = {
    dateKey: normalizedUsage.dateKey,
    claimsByPlacement: {
      ...normalizedUsage.claimsByPlacement,
      [spec.id]: prevClaims + 1,
    },
    lastClaimTsByPlacement: {
      ...normalizedUsage.lastClaimTsByPlacement,
      [spec.id]: safeNowMs,
    },
    preferredProvider: normalizedUsage.preferredProvider,
  };

  return {
    ok: true,
    crystalsAwarded,
    reasonFa: availability.instantSkipBySubscription
      ? `پاداش «${spec.titleFa}» به‌صورت فوری بدون تبلیغ دریافت شد (+${crystalsAwarded.toLocaleString('fa-IR')} کریستال تزئینی).`
      : `پاداش «${spec.titleFa}» با موفقیت دریافت شد (+${crystalsAwarded.toLocaleString('fa-IR')} کریستال تزئینی).`,
    nextUsage,
  };
}

interface NativeRewardedBridgeHost {
  TakvinAdBridge?: {
    provider?: unknown;
    showRewardedAd?: (placementId: RewardedPlacementId) => Promise<unknown>;
  };
  TapsellPlus?: {
    showRewardedAd?: (placementId: RewardedPlacementId) => Promise<unknown>;
  };
  Tapsell?: {
    showRewardedAd?: (placementId: RewardedPlacementId) => Promise<unknown>;
  };
  Adivery?: {
    showRewardedAd?: (placementId: RewardedPlacementId) => Promise<unknown>;
  };
  AdMob?: {
    showRewardedAd?: (placementId: RewardedPlacementId) => Promise<unknown>;
  };
  Capacitor?: {
    Plugins?: Record<
      string,
      { showRewardedAd?: (args: { placementId: RewardedPlacementId }) => Promise<unknown> }
    >;
  };
}

function interpretNativeAdOutcome(
  rawResult: unknown,
  fallbackProvider: AdNetworkProvider,
): { completed: boolean; provider: AdNetworkProvider } {
  if (typeof rawResult === 'boolean') {
    return { completed: rawResult, provider: fallbackProvider };
  }
  if (rawResult && typeof rawResult === 'object') {
    const record = rawResult as Record<string, unknown>;
    const completed = Boolean(record.completed ?? record.rewarded ?? record.ok);
    const provider = isValidProvider(record.provider) ? record.provider : fallbackProvider;
    return { completed, provider };
  }
  return { completed: false, provider: fallbackProvider };
}

export function createDefaultRewardedAdAdapter(
  preferredProvider?: AdNetworkProvider,
): RewardedAdAdapter {
  const detected: AdNetworkProvider =
    preferredProvider && isValidProvider(preferredProvider)
      ? preferredProvider
      : detectPreferredAdProvider();

  return {
    provider: detected,
    async showRewardedAd(
      placementId: RewardedPlacementId,
    ): Promise<{ completed: boolean; provider: AdNetworkProvider }> {
      if (!PLACEMENT_BY_ID.has(placementId)) {
        return { completed: false, provider: detected };
      }

      if (typeof window === 'undefined') {
        return { completed: true, provider: 'web_preview' };
      }

      try {
        const host = window as unknown as NativeRewardedBridgeHost;

        if (typeof host.TakvinAdBridge?.showRewardedAd === 'function') {
          const bridgeProvider = isValidProvider(host.TakvinAdBridge.provider)
            ? host.TakvinAdBridge.provider
            : detected;
          const res = await host.TakvinAdBridge.showRewardedAd(placementId);
          return interpretNativeAdOutcome(res, bridgeProvider);
        }

        const tapsellFn =
          host.TapsellPlus?.showRewardedAd ?? host.Tapsell?.showRewardedAd;
        if (typeof tapsellFn === 'function') {
          const res = await tapsellFn(placementId);
          return interpretNativeAdOutcome(res, 'tapsell');
        }

        if (typeof host.Adivery?.showRewardedAd === 'function') {
          const res = await host.Adivery.showRewardedAd(placementId);
          return interpretNativeAdOutcome(res, 'adivery');
        }

        if (typeof host.AdMob?.showRewardedAd === 'function') {
          const res = await host.AdMob.showRewardedAd(placementId);
          return interpretNativeAdOutcome(res, 'admob');
        }

        const plugins = host.Capacitor?.Plugins;
        if (plugins) {
          const pluginMap: Array<{
            key: string;
            provider: AdNetworkProvider;
          }> = [
            { key: 'TapsellPlus', provider: 'tapsell' },
            { key: 'Tapsell', provider: 'tapsell' },
            { key: 'Adivery', provider: 'adivery' },
            { key: 'AdMob', provider: 'admob' },
          ];
          for (const entry of pluginMap) {
            const plugin = plugins[entry.key];
            if (typeof plugin?.showRewardedAd === 'function') {
              const res = await plugin.showRewardedAd({ placementId });
              return interpretNativeAdOutcome(res, entry.provider);
            }
          }
        }
      } catch {
        return { completed: false, provider: detected };
      }

      return { completed: true, provider: 'web_preview' };
    },
  };
}

export const DEFAULT_REWARDED_AD_ADAPTER: RewardedAdAdapter =
  createDefaultRewardedAdAdapter('web_preview');

interface PersistedRewardedUsageEnvelope {
  schemaVersion: 2;
  usage: RewardedAdUsageState;
}

export function loadRewardedAdUsageState(nowMs?: number): RewardedAdUsageState {
  const safeNowMs = sanitizeNowMs(nowMs);
  const todayKey = toUtcDayKey(safeNowMs);
  const detectedProvider = detectPreferredAdProvider();

  if (typeof window === 'undefined') {
    return {
      ...normalizeUsageForDateKey(DEFAULT_REWARDED_AD_USAGE, todayKey, safeNowMs),
      preferredProvider: detectedProvider,
    };
  }

  try {
    const raw = window.localStorage.getItem(REWARDED_AD_USAGE_STORAGE_KEY);
    if (!raw) {
      return {
        ...normalizeUsageForDateKey(DEFAULT_REWARDED_AD_USAGE, todayKey, safeNowMs),
        preferredProvider: detectedProvider,
      };
    }
    const parsed: unknown = JSON.parse(raw);
    const payload =
      parsed && typeof parsed === 'object' && 'usage' in (parsed as Record<string, unknown>)
        ? (parsed as PersistedRewardedUsageEnvelope).usage
        : parsed;
    const normalized = normalizeUsageForDateKey(payload, todayKey, safeNowMs);
    return {
      ...normalized,
      preferredProvider:
        normalized.preferredProvider === 'web_preview' && detectedProvider !== 'web_preview'
          ? detectedProvider
          : normalized.preferredProvider,
    };
  } catch {
    return {
      ...normalizeUsageForDateKey(DEFAULT_REWARDED_AD_USAGE, todayKey, safeNowMs),
      preferredProvider: detectedProvider,
    };
  }
}

export function saveRewardedAdUsageState(usage: RewardedAdUsageState): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const safeNowMs = sanitizeNowMs();
    const normalized = normalizeUsageForDateKey(usage, usage?.dateKey ?? '', safeNowMs);
    const envelope: PersistedRewardedUsageEnvelope = {
      schemaVersion: 2,
      usage: normalized,
    };
    window.localStorage.setItem(REWARDED_AD_USAGE_STORAGE_KEY, JSON.stringify(envelope));
  } catch {
    // Ignore storage quota or restricted browser mode errors safely.
  }
}
