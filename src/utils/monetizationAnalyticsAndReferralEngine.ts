/**
 * Phase 35 — Financial Analytics, A/B Pricing Tests, Two-Sided Referral & ASO Engine
 * Pure, deterministic, SSR/test-safe growth telemetry, cohort assignment, referral redemption,
 * and store listing metadata stored strictly under its own localStorage key.
 */

export type PricingExperimentCohort = 'control_a' | 'value_bundle_b';

export type GrowthEventKind =
  | 'session_start'
  | 'store_open'
  | 'purchase_verified'
  | 'rewarded_ad_complete'
  | 'referral_redeemed'
  | 'cosmetic_unlock';

export interface GrowthTelemetryEvent {
  id: string;
  kind: GrowthEventKind;
  amountToman?: number;
  amountUsd?: number;
  metaKey?: string;
  timestampIso: string;
}

export interface RetentionAndKpiSummary {
  firstSeenDayKey: string;
  activeDayKeys: string[];
  d1Retained: boolean;
  d7Retained: boolean;
  storeOpens: number;
  verifiedPurchases: number;
  conversionRatePct: number;
  totalRevenueToman: number;
  totalRevenueUsd: number;
  arpuToman: number;
  rewardedAdViews: number;
}

export interface ReferralState {
  myInviteCode: string;
  redeemedFriendCode: string | null;
  invitedCount: number;
  totalShardsEarned: number;
}

export interface GrowthAnalyticsState {
  cohort: PricingExperimentCohort;
  firstSeenDayKey: string;
  activeDayKeys: string[];
  events: GrowthTelemetryEvent[];
  referral: ReferralState;
}

export interface AsoListingPack {
  storeNameFa: string;
  titleFa: string;
  shortDescFa: string;
  keywordsFa: readonly string[];
}

export const GROWTH_ANALYTICS_STORAGE_KEY = 'takvin_growth_analytics_v1';

const MAX_ACTIVE_DAYS = 60;
const MAX_TELEMETRY_EVENTS = 100;
const REFERRAL_REWARD_SHARDS = 60;
const REFERRAL_REWARD_GOLD = 200;
const MS_PER_DAY = 86_400_000;
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DAY_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const REFERRAL_CODE_REGEX = /^TKV-[A-Z0-9]{3,}$/;

const VALID_EVENT_KINDS: ReadonlySet<GrowthEventKind> = new Set([
  'session_start',
  'store_open',
  'purchase_verified',
  'rewarded_ad_complete',
  'referral_redeemed',
  'cosmetic_unlock',
]);

const ASO_LISTING_PACKS: readonly AsoListingPack[] = Object.freeze([
  Object.freeze({
    storeNameFa: 'کافه‌بازار / مایکت',
    titleFa: 'تکوین: ساخت امپراتوری سه‌بعدی و فتح سیاهچاله‌ها',
    shortDescFa:
      'شهر باستانی خود را بسازید، قهرمانان را ارتقا دهید و در نبردهای سیاهچاله باس‌های افسانه‌ای را شکست دهید!',
    keywordsFa: Object.freeze([
      'شهرسازی سه‌بعدی',
      'بازی استراتژیک ایرانی',
      'نقش‌آفرینی فانتزی',
      'فتح سیاهچاله',
      'تکوین',
      'بازی آفلاین و آنلاین',
    ]),
  }),
  Object.freeze({
    storeNameFa: 'گوگل‌پلی',
    titleFa: 'تکوین — امپراتوری سه‌بعدی، مانا و نبرد باس‌ها',
    shortDescFa:
      'از یک سکونتگاه کوچک تا تمدنی کیهانی: مدیریت منابع، ارتقای قهرمان، بتل‌پس فصلی و نبردهای تاکتیکی در دنیای زنده سه‌بعدی.',
    keywordsFa: Object.freeze([
      'تکوین',
      'امپراتوری سه‌بعدی',
      'استراتژی و نقش‌آفرینی',
      'ساخت شهر فانتزی',
      'نبرد باس',
      'بازی موبایل فارسی',
    ]),
  }),
]);

function safeNowMs(nowMs?: number): number {
  return typeof nowMs === 'number' && Number.isFinite(nowMs) ? Math.floor(nowMs) : Date.now();
}

function toDayKeyUtc(ms: number): string {
  return new Date(safeNowMs(ms)).toISOString().slice(0, 10);
}

function parseDayKeyUtcMs(dayKey: string): number | null {
  if (typeof dayKey !== 'string' || !DAY_KEY_REGEX.test(dayKey)) {
    return null;
  }
  const parsed = Date.parse(`${dayKey}T00:00:00.000Z`);
  return Number.isFinite(parsed) ? parsed : null;
}

function sanitizeFiniteNonNegative(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  return Math.floor(sanitizeFiniteNonNegative(value, fallback));
}

function roundTo2(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.round(value * 100) / 100;
}

function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function deriveCohort(seed: number): PricingExperimentCohort {
  return fnv1a32(`takvin_cohort_v1|${seed}`) % 2 === 0 ? 'control_a' : 'value_bundle_b';
}

function generateInviteCode(seed: number): string {
  let state = fnv1a32(`takvin_invite_v1|${seed}`) || 0x9e3779b9;
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    suffix += INVITE_ALPHABET[state % INVITE_ALPHABET.length];
  }
  return `TKV-${suffix}`;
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

function isValidCohort(value: unknown): value is PricingExperimentCohort {
  return value === 'control_a' || value === 'value_bundle_b';
}

function isValidEventKind(value: unknown): value is GrowthEventKind {
  return typeof value === 'string' && VALID_EVENT_KINDS.has(value as GrowthEventKind);
}

function normalizeActiveDayKeys(rawKeys: unknown, fallbackDayKey: string): string[] {
  const unique = new Set<string>();
  if (Array.isArray(rawKeys)) {
    for (const key of rawKeys) {
      if (typeof key === 'string' && parseDayKeyUtcMs(key) !== null) {
        unique.add(key);
      }
    }
  }
  if (parseDayKeyUtcMs(fallbackDayKey) !== null) {
    unique.add(fallbackDayKey);
  }
  return Array.from(unique).sort().slice(-MAX_ACTIVE_DAYS);
}

function sanitizeEvent(raw: unknown): GrowthTelemetryEvent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const candidate = raw as Partial<GrowthTelemetryEvent>;
  if (!isValidEventKind(candidate.kind)) {
    return null;
  }
  const id = typeof candidate.id === 'string' ? candidate.id.trim() : '';
  const timestampIso =
    typeof candidate.timestampIso === 'string' && Number.isFinite(Date.parse(candidate.timestampIso))
      ? candidate.timestampIso
      : '';
  if (!id || !timestampIso) {
    return null;
  }

  const event: GrowthTelemetryEvent = {
    id,
    kind: candidate.kind,
    timestampIso,
  };
  if (typeof candidate.amountToman === 'number' && Number.isFinite(candidate.amountToman) && candidate.amountToman >= 0) {
    event.amountToman = Math.floor(candidate.amountToman);
  }
  if (typeof candidate.amountUsd === 'number' && Number.isFinite(candidate.amountUsd) && candidate.amountUsd >= 0) {
    event.amountUsd = roundTo2(candidate.amountUsd);
  }
  if (typeof candidate.metaKey === 'string' && candidate.metaKey.trim().length > 0) {
    event.metaKey = candidate.metaKey.trim();
  }
  return event;
}

function createInitialState(nowMs?: number): GrowthAnalyticsState {
  const ms = safeNowMs(nowMs);
  const dayKey = toDayKeyUtc(ms);
  return {
    cohort: deriveCohort(ms),
    firstSeenDayKey: dayKey,
    activeDayKeys: [dayKey],
    events: [],
    referral: {
      myInviteCode: generateInviteCode(ms),
      redeemedFriendCode: null,
      invitedCount: 0,
      totalShardsEarned: 0,
    },
  };
}

function sanitizeState(raw: unknown, nowMs?: number): GrowthAnalyticsState {
  const fallback = createInitialState(nowMs);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback;
  }
  const candidate = raw as Partial<GrowthAnalyticsState>;
  const firstSeenDayKey =
    typeof candidate.firstSeenDayKey === 'string' && parseDayKeyUtcMs(candidate.firstSeenDayKey) !== null
      ? candidate.firstSeenDayKey
      : fallback.firstSeenDayKey;
  const activeDayKeys = normalizeActiveDayKeys(candidate.activeDayKeys, firstSeenDayKey);

  const cleanEvents: GrowthTelemetryEvent[] = [];
  if (Array.isArray(candidate.events)) {
    for (const entry of candidate.events) {
      const sanitized = sanitizeEvent(entry);
      if (sanitized) {
        cleanEvents.push(sanitized);
      }
    }
  }

  const rawRef = candidate.referral && typeof candidate.referral === 'object' ? candidate.referral : undefined;
  const myInviteCode =
    typeof rawRef?.myInviteCode === 'string' && REFERRAL_CODE_REGEX.test(rawRef.myInviteCode.trim().toUpperCase())
      ? rawRef.myInviteCode.trim().toUpperCase()
      : fallback.referral.myInviteCode;
  const redeemedFriendCode =
    typeof rawRef?.redeemedFriendCode === 'string' &&
    REFERRAL_CODE_REGEX.test(rawRef.redeemedFriendCode.trim().toUpperCase())
      ? rawRef.redeemedFriendCode.trim().toUpperCase()
      : null;

  return {
    cohort: isValidCohort(candidate.cohort) ? candidate.cohort : fallback.cohort,
    firstSeenDayKey,
    activeDayKeys,
    events: cleanEvents.slice(-MAX_TELEMETRY_EVENTS),
    referral: {
      myInviteCode,
      redeemedFriendCode,
      invitedCount: sanitizeNonNegativeInt(rawRef?.invitedCount, 0),
      totalShardsEarned: sanitizeNonNegativeInt(rawRef?.totalShardsEarned, 0),
    },
  };
}

export function loadGrowthAnalyticsState(nowMs?: number): GrowthAnalyticsState {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return createInitialState(nowMs);
  }
  try {
    const raw = storage.getItem(GROWTH_ANALYTICS_STORAGE_KEY);
    if (!raw) {
      return createInitialState(nowMs);
    }
    return sanitizeState(JSON.parse(raw), nowMs);
  } catch {
    return createInitialState(nowMs);
  }
}

export function saveGrowthAnalyticsState(state: GrowthAnalyticsState): void {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(GROWTH_ANALYTICS_STORAGE_KEY, JSON.stringify(sanitizeState(state)));
  } catch {
    // Ignore storage quota or restricted-context errors safely.
  }
}

export function recordGrowthEvent(
  state: GrowthAnalyticsState,
  event: Omit<GrowthTelemetryEvent, 'id' | 'timestampIso'>,
  nowMs?: number,
): GrowthAnalyticsState {
  const safeState = sanitizeState(state, nowMs);
  if (!event || !isValidEventKind(event.kind)) {
    return safeState;
  }

  const ms = safeNowMs(nowMs);
  const timestampIso = new Date(ms).toISOString();
  const metaKey = typeof event.metaKey === 'string' && event.metaKey.trim().length > 0 ? event.metaKey.trim() : undefined;
  const amountToman =
    typeof event.amountToman === 'number' && Number.isFinite(event.amountToman) && event.amountToman >= 0
      ? Math.floor(event.amountToman)
      : undefined;
  const amountUsd =
    typeof event.amountUsd === 'number' && Number.isFinite(event.amountUsd) && event.amountUsd >= 0
      ? roundTo2(event.amountUsd)
      : undefined;

  const digest = fnv1a32(
    `${event.kind}|${timestampIso}|${metaKey ?? ''}|${amountToman ?? ''}|${amountUsd ?? ''}|${safeState.events.length}`,
  )
    .toString(16)
    .padStart(8, '0');

  const nextEvent: GrowthTelemetryEvent = {
    id: `evt_${event.kind}_${digest}`,
    kind: event.kind,
    ...(amountToman !== undefined ? { amountToman } : {}),
    ...(amountUsd !== undefined ? { amountUsd } : {}),
    ...(metaKey !== undefined ? { metaKey } : {}),
    timestampIso,
  };

  return {
    ...safeState,
    events: [...safeState.events, nextEvent].slice(-MAX_TELEMETRY_EVENTS),
  };
}

export function recordSessionRetentionPing(
  state: GrowthAnalyticsState,
  nowMs?: number,
): GrowthAnalyticsState {
  const ms = safeNowMs(nowMs);
  const safeState = sanitizeState(state, ms);
  const todayKey = toDayKeyUtc(ms);

  const nextActiveDayKeys = normalizeActiveDayKeys([...safeState.activeDayKeys, todayKey], todayKey);
  const alreadyLoggedToday = safeState.events.some(
    (entry) =>
      entry.kind === 'session_start' &&
      (entry.metaKey === todayKey || entry.timestampIso.startsWith(todayKey)),
  );

  const baseNext: GrowthAnalyticsState = {
    ...safeState,
    activeDayKeys: nextActiveDayKeys,
  };

  if (alreadyLoggedToday) {
    return baseNext;
  }

  return recordGrowthEvent(
    baseNext,
    {
      kind: 'session_start',
      metaKey: todayKey,
    },
    ms,
  );
}

export function computeRetentionAndKpiSummary(state: GrowthAnalyticsState): RetentionAndKpiSummary {
  const safeState = sanitizeState(state);
  const firstMs = parseDayKeyUtcMs(safeState.firstSeenDayKey);

  let d1Retained = false;
  let d7Retained = false;
  if (firstMs !== null) {
    for (const dayKey of safeState.activeDayKeys) {
      const dayMs = parseDayKeyUtcMs(dayKey);
      if (dayMs === null) {
        continue;
      }
      const diffDays = Math.floor((dayMs - firstMs) / MS_PER_DAY);
      if (Number.isFinite(diffDays)) {
        if (diffDays >= 1) {
          d1Retained = true;
        }
        if (diffDays >= 7) {
          d7Retained = true;
        }
      }
    }
  }

  let storeOpens = 0;
  let verifiedPurchases = 0;
  let totalRevenueToman = 0;
  let totalRevenueUsd = 0;
  let rewardedAdViews = 0;

  for (const event of safeState.events) {
    if (event.kind === 'store_open') {
      storeOpens += 1;
    } else if (event.kind === 'purchase_verified') {
      verifiedPurchases += 1;
      totalRevenueToman += sanitizeNonNegativeInt(event.amountToman, 0);
      totalRevenueUsd += sanitizeFiniteNonNegative(event.amountUsd, 0);
    } else if (event.kind === 'rewarded_ad_complete') {
      rewardedAdViews += 1;
    }
  }

  const safeRevenueToman = sanitizeNonNegativeInt(totalRevenueToman, 0);
  const safeRevenueUsd = roundTo2(sanitizeFiniteNonNegative(totalRevenueUsd, 0));
  const rawConversion = storeOpens > 0 ? (verifiedPurchases / storeOpens) * 100 : 0;
  const conversionRatePct = Number.isFinite(rawConversion) ? roundTo2(rawConversion) : 0;
  const arpuToman = sanitizeNonNegativeInt(safeRevenueToman, 0);

  return {
    firstSeenDayKey: safeState.firstSeenDayKey,
    activeDayKeys: [...safeState.activeDayKeys],
    d1Retained,
    d7Retained,
    storeOpens,
    verifiedPurchases,
    conversionRatePct,
    totalRevenueToman: safeRevenueToman,
    totalRevenueUsd: safeRevenueUsd,
    arpuToman,
    rewardedAdViews,
  };
}

export function getAbPricingOfferNote(cohort: PricingExperimentCohort): {
  cohortLabelFa: string;
  starterBonusShards: number;
  summaryFa: string;
} {
  if (cohort === 'value_bundle_b') {
    return {
      cohortLabelFa: 'گروه آزمون B (بسته ارزشمند)',
      starterBonusShards: 20,
      summaryFa: 'بسته آغازین در این گروه شامل +۲۰ کریستال کیهانی هدیه اضافه برای ارزیابی ارزش پیشنهادی است.',
    };
  }
  return {
    cohortLabelFa: 'گروه شاهد A (استاندارد)',
    starterBonusShards: 0,
    summaryFa: 'قیمت‌گذاری و پاداش‌های بسته آغازین مطابق نسخه استاندارد فروشگاه ارائه می‌شود.',
  };
}

export function redeemFriendReferralCode(
  state: GrowthAnalyticsState,
  rawCode: string,
): {
  ok: boolean;
  nextState: GrowthAnalyticsState;
  rewardShards: number;
  rewardGold: number;
  messageFa: string;
} {
  const safeState = sanitizeState(state);
  const normalized = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';

  if (normalized.length < 7 || !REFERRAL_CODE_REGEX.test(normalized)) {
    return {
      ok: false,
      nextState: safeState,
      rewardShards: 0,
      rewardGold: 0,
      messageFa: 'کد دعوت معتبر نیست. کد باید با TKV- آغاز شده و حداقل ۷ کاراکتر باشد.',
    };
  }

  if (safeState.referral.redeemedFriendCode !== null) {
    return {
      ok: false,
      nextState: safeState,
      rewardShards: 0,
      rewardGold: 0,
      messageFa: 'شما قبلاً یک کد دعوت دوستی را ثبت و پاداش آن را دریافت کرده‌اید.',
    };
  }

  if (normalized === safeState.referral.myInviteCode) {
    return {
      ok: false,
      nextState: safeState,
      rewardShards: 0,
      rewardGold: 0,
      messageFa: 'امکان ثبت کد دعوت شخصی خودتان وجود ندارد.',
    };
  }

  const updatedState: GrowthAnalyticsState = {
    ...safeState,
    referral: {
      ...safeState.referral,
      redeemedFriendCode: normalized,
      invitedCount: safeState.referral.invitedCount + 1,
      totalShardsEarned: safeState.referral.totalShardsEarned + REFERRAL_REWARD_SHARDS,
    },
  };

  const nextState = recordGrowthEvent(updatedState, {
    kind: 'referral_redeemed',
    metaKey: normalized,
  });

  return {
    ok: true,
    nextState,
    rewardShards: REFERRAL_REWARD_SHARDS,
    rewardGold: REFERRAL_REWARD_GOLD,
    messageFa: `کد دعوت ${normalized} با موفقیت ثبت شد! ۶۰ کریستال کیهانی و ۲۰۰ سکه طلا به شما و دوستتان اهدا شد.`,
  };
}

export function getAsoStoreListingPacks(): readonly AsoListingPack[] {
  return ASO_LISTING_PACKS;
}
