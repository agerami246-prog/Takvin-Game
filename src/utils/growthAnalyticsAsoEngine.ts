/**
 * Phase 35 — Retention & Conversion Analytics, Fair A/B Pricing Buckets,
 * Friend Referral System & Store ASO Metadata Engine.
 *
 * Pure, deterministic, SSR/test-safe helper with all numeric inputs guarded
 * via `Number.isFinite` and `schemaVersion: 2` localStorage persistence.
 */

export type PricingExperimentVariant = 'control_A' | 'value_bundle_B';

export type AnalyticsEventType =
  | 'session_start'
  | 'store_open'
  | 'pack_view'
  | 'purchase_verified'
  | 'referral_shared'
  | 'referral_redeemed';

export type GrowthTelemetryState = {
  anonymousPlayerId: string;
  experimentVariant: PricingExperimentVariant;
  sessionCount: number;
  firstSeenDayKey: string;
  lastSeenDayKey: string;
  activeDaysCount: number;
  storeOpens: number;
  verifiedPurchases: number;
  totalRevenueToman: number;
  referralCode: string;
  redeemedFriendCodes: readonly string[];
  invitedFriendsCount: number;
};

export interface EvaluateExperimentOfferPriceParams {
  baseToman: number;
  baseUsd: number;
  variant: PricingExperimentVariant;
}

export interface EvaluateExperimentOfferPriceResult {
  displayToman: number;
  displayUsd: number;
  bonusCrystalsPct: number;
  badgeFa: string | null;
}

export interface RedeemFriendReferralCodeParams {
  code: string;
  state: GrowthTelemetryState;
}

export interface RedeemFriendReferralCodeResult {
  ok: boolean;
  reasonFa: string;
  crystalsAwarded: number;
  nextState: GrowthTelemetryState;
}

export interface GrowthKpiSummary {
  retentionDays: number;
  conversionRatePct: number;
  arpuToman: number;
  referralCount: number;
}

export interface StoreAsoChannelPack {
  storeId: 'cafebazaar' | 'myket' | 'google_play';
  storeNameFa: string;
  storeNameEn: string;
  titleFa: string;
  titleEn: string;
  shortDescriptionFa: string;
  shortDescriptionEn: string;
  keywordsFa: readonly string[];
  keywordsEn: readonly string[];
  highlightBulletsFa: readonly string[];
  highlightBulletsEn: readonly string[];
}

export interface StoreAsoMetadataPack {
  titleFa: string;
  titleEn: string;
  shortDescriptionFa: string;
  shortDescriptionEn: string;
  keywordsFa: readonly string[];
  keywordsEn: readonly string[];
  highlightBulletsFa: readonly string[];
  highlightBulletsEn: readonly string[];
  stores: {
    cafebazaar: StoreAsoChannelPack;
    myket: StoreAsoChannelPack;
    google_play: StoreAsoChannelPack;
  };
}

export const GROWTH_TELEMETRY_STORAGE_KEY = 'takvin_growth_telemetry_aso_v2';
export const REFERRAL_REWARD_COSMETIC_CRYSTALS = 50;

const REFERRAL_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_REFERRAL_CODE_PATTERN = /^TKV[N]?-[A-Z0-9]{4,8}$/;
const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_REDEEMED_CODES = 100;

function sanitizeFiniteNonNegative(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  return Math.floor(sanitizeFiniteNonNegative(value, fallback));
}

function roundToTwoDecimals(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.round(value * 100) / 100;
}

function fnv1aHash32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function getGrowthDayKey(nowMs?: number): string {
  const safeMs =
    typeof nowMs === 'number' && Number.isFinite(nowMs) && nowMs > 0
      ? Math.floor(nowMs)
      : Date.now();
  return new Date(safeMs).toISOString().slice(0, 10);
}

function normalizePlayerId(playerId: unknown): string {
  if (typeof playerId === 'string' && playerId.trim().length > 0) {
    return playerId.trim();
  }
  return 'takvin_anon_architect';
}

/**
 * Deterministic, pure hash-based A/B bucket assignment so a player always
 * sees a consistent, fair variant without flickering across sessions.
 */
export function assignPricingExperimentVariant(
  playerId: string,
): PricingExperimentVariant {
  const normalizedId = normalizePlayerId(playerId);
  const hash = fnv1aHash32(`takvin_ab_pricing_v2|${normalizedId}`);
  return hash % 2 === 0 ? 'control_A' : 'value_bundle_B';
}

/**
 * Finite-guarded experiment offer evaluator. Never produces negative or NaN prices.
 * `value_bundle_B` grants a fair +20% cosmetic crystal bonus badge at the same transparent price.
 */
export function evaluateExperimentOfferPrice(
  params: EvaluateExperimentOfferPriceParams,
): EvaluateExperimentOfferPriceResult {
  const safeBaseToman = sanitizeNonNegativeInt(params?.baseToman, 0);
  const safeBaseUsd = roundToTwoDecimals(sanitizeFiniteNonNegative(params?.baseUsd, 0));
  const variant: PricingExperimentVariant =
    params?.variant === 'value_bundle_B' ? 'value_bundle_B' : 'control_A';

  if (variant === 'value_bundle_B') {
    return {
      displayToman: safeBaseToman,
      displayUsd: safeBaseUsd,
      bonusCrystalsPct: 20,
      badgeFa: 'پیشنهاد ویژه · +۲۰٪ کریستال تزئینی هدیه',
    };
  }

  return {
    displayToman: safeBaseToman,
    displayUsd: safeBaseUsd,
    bonusCrystalsPct: 0,
    badgeFa: null,
  };
}

/**
 * Produces a clean, readable deterministic referral code (e.g., `TKVN-XXXX`).
 */
export function generateDeterministicReferralCode(playerId: string): string {
  const normalizedId = normalizePlayerId(playerId);
  let state = fnv1aHash32(`takvin_referral_code_v2|${normalizedId}`) || 0x9e3779b9;
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const index = state % REFERRAL_ALPHABET.length;
    suffix += REFERRAL_ALPHABET[index];
  }
  return `TKVN-${suffix}`;
}

export function createInitialGrowthTelemetryState(
  playerId = 'takvin_anon_architect',
  nowMs?: number,
): GrowthTelemetryState {
  const cleanId = normalizePlayerId(playerId);
  const dayKey = getGrowthDayKey(nowMs);
  return {
    anonymousPlayerId: cleanId,
    experimentVariant: assignPricingExperimentVariant(cleanId),
    sessionCount: 0,
    firstSeenDayKey: dayKey,
    lastSeenDayKey: dayKey,
    activeDaysCount: 1,
    storeOpens: 0,
    verifiedPurchases: 0,
    totalRevenueToman: 0,
    referralCode: generateDeterministicReferralCode(cleanId),
    redeemedFriendCodes: [],
    invitedFriendsCount: 0,
  };
}

export function sanitizeGrowthTelemetryState(
  raw: unknown,
  fallbackPlayerId = 'takvin_anon_architect',
  nowMs?: number,
): GrowthTelemetryState {
  const fallback = createInitialGrowthTelemetryState(fallbackPlayerId, nowMs);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback;
  }

  const candidate = raw as Partial<GrowthTelemetryState>;
  const anonymousPlayerId = normalizePlayerId(
    candidate.anonymousPlayerId ?? fallbackPlayerId,
  );
  const experimentVariant: PricingExperimentVariant =
    candidate.experimentVariant === 'control_A' ||
    candidate.experimentVariant === 'value_bundle_B'
      ? candidate.experimentVariant
      : assignPricingExperimentVariant(anonymousPlayerId);

  const firstSeenDayKey =
    typeof candidate.firstSeenDayKey === 'string' &&
    DAY_KEY_PATTERN.test(candidate.firstSeenDayKey)
      ? candidate.firstSeenDayKey
      : fallback.firstSeenDayKey;

  const lastSeenDayKey =
    typeof candidate.lastSeenDayKey === 'string' &&
    DAY_KEY_PATTERN.test(candidate.lastSeenDayKey)
      ? candidate.lastSeenDayKey
      : firstSeenDayKey;

  const referralCode =
    typeof candidate.referralCode === 'string' &&
    VALID_REFERRAL_CODE_PATTERN.test(candidate.referralCode.trim().toUpperCase())
      ? candidate.referralCode.trim().toUpperCase()
      : generateDeterministicReferralCode(anonymousPlayerId);

  const redeemedFriendCodes: string[] = [];
  const seenCodes = new Set<string>();
  if (Array.isArray(candidate.redeemedFriendCodes)) {
    for (const item of candidate.redeemedFriendCodes) {
      if (typeof item !== 'string') continue;
      const normalized = item.trim().toUpperCase();
      if (
        !normalized ||
        normalized === referralCode ||
        !VALID_REFERRAL_CODE_PATTERN.test(normalized) ||
        seenCodes.has(normalized)
      ) {
        continue;
      }
      seenCodes.add(normalized);
      redeemedFriendCodes.push(normalized);
      if (redeemedFriendCodes.length >= MAX_REDEEMED_CODES) {
        break;
      }
    }
  }

  return {
    anonymousPlayerId,
    experimentVariant,
    sessionCount: sanitizeNonNegativeInt(candidate.sessionCount, 0),
    firstSeenDayKey,
    lastSeenDayKey,
    activeDaysCount: Math.max(1, sanitizeNonNegativeInt(candidate.activeDaysCount, 1)),
    storeOpens: sanitizeNonNegativeInt(candidate.storeOpens, 0),
    verifiedPurchases: sanitizeNonNegativeInt(candidate.verifiedPurchases, 0),
    totalRevenueToman: sanitizeNonNegativeInt(candidate.totalRevenueToman, 0),
    referralCode,
    redeemedFriendCodes,
    invitedFriendsCount: sanitizeNonNegativeInt(
      candidate.invitedFriendsCount,
      redeemedFriendCodes.length,
    ),
  };
}

/**
 * Blocks empty/malformed codes, self-referral (`code === state.referralCode`),
 * and duplicate redemptions; awards fair cosmetic crystals (`+50`) on valid redemption.
 */
export function redeemFriendReferralCode(
  params: RedeemFriendReferralCodeParams,
): RedeemFriendReferralCodeResult {
  const safeState = sanitizeGrowthTelemetryState(params?.state);
  const normalizedCode =
    typeof params?.code === 'string' ? params.code.trim().toUpperCase() : '';

  if (!normalizedCode || !VALID_REFERRAL_CODE_PATTERN.test(normalizedCode)) {
    return {
      ok: false,
      reasonFa: 'کد دعوت واردشده معتبر نیست (فرمت صحیح: TKVN-XXXX).',
      crystalsAwarded: 0,
      nextState: safeState,
    };
  }

  if (normalizedCode === safeState.referralCode.toUpperCase()) {
    return {
      ok: false,
      reasonFa: 'امکان استفاده از کد دعوت شخصی خودتان وجود ندارد.',
      crystalsAwarded: 0,
      nextState: safeState,
    };
  }

  if (
    safeState.redeemedFriendCodes.some(
      (existing) => existing.toUpperCase() === normalizedCode,
    )
  ) {
    return {
      ok: false,
      reasonFa: 'این کد دعوت پیش‌تر ثبت شده و پاداش آن دریافت گردیده است.',
      crystalsAwarded: 0,
      nextState: safeState,
    };
  }

  const nextRedeemed = [...safeState.redeemedFriendCodes, normalizedCode].slice(
    -MAX_REDEEMED_CODES,
  );
  const nextState: GrowthTelemetryState = {
    ...safeState,
    redeemedFriendCodes: nextRedeemed,
    invitedFriendsCount: safeState.invitedFriendsCount + 1,
  };

  return {
    ok: true,
    reasonFa: `کد دعوت «${normalizedCode}» با موفقیت ثبت شد و +۵۰ کریستال تزئینی به حساب شما افزوده شد!`,
    crystalsAwarded: REFERRAL_REWARD_COSMETIC_CRYSTALS,
    nextState,
  };
}

/**
 * Pure finite-guarded KPI summary (zero division-by-zero).
 */
export function computeGrowthKpiSummary(
  state: GrowthTelemetryState,
): GrowthKpiSummary {
  const safeState = sanitizeGrowthTelemetryState(state);
  const retentionDays = Math.max(1, sanitizeNonNegativeInt(safeState.activeDaysCount, 1));
  const storeOpens = sanitizeNonNegativeInt(safeState.storeOpens, 0);
  const verifiedPurchases = sanitizeNonNegativeInt(safeState.verifiedPurchases, 0);
  const totalRevenueToman = sanitizeNonNegativeInt(safeState.totalRevenueToman, 0);
  const referralCount = sanitizeNonNegativeInt(safeState.invitedFriendsCount, 0);

  const rawConversionPct =
    storeOpens > 0 ? (verifiedPurchases / storeOpens) * 100 : 0;
  const conversionRatePct = Number.isFinite(rawConversionPct)
    ? Math.min(100, roundToTwoDecimals(Math.max(0, rawConversionPct)))
    : 0;

  return {
    retentionDays,
    conversionRatePct,
    arpuToman: totalRevenueToman,
    referralCount,
  };
}

export function recordGrowthAnalyticsEvent(params: {
  state: GrowthTelemetryState;
  eventType: AnalyticsEventType;
  revenueToman?: number;
  nowMs?: number;
  dayKey?: string;
}): GrowthTelemetryState {
  const safeState = sanitizeGrowthTelemetryState(
    params?.state,
    params?.state?.anonymousPlayerId,
    params?.nowMs,
  );
  const eventType = params?.eventType;
  const currentDayKey =
    typeof params?.dayKey === 'string' && DAY_KEY_PATTERN.test(params.dayKey)
      ? params.dayKey
      : getGrowthDayKey(params?.nowMs);

  const isNewActiveDay = currentDayKey !== safeState.lastSeenDayKey;
  const nextLastSeenDayKey =
    currentDayKey > safeState.lastSeenDayKey ? currentDayKey : safeState.lastSeenDayKey;
  const nextActiveDaysCount = isNewActiveDay
    ? safeState.activeDaysCount + 1
    : safeState.activeDaysCount;

  switch (eventType) {
    case 'session_start':
      return {
        ...safeState,
        sessionCount: safeState.sessionCount + 1,
        lastSeenDayKey: nextLastSeenDayKey,
        activeDaysCount: nextActiveDaysCount,
      };
    case 'store_open':
      return {
        ...safeState,
        storeOpens: safeState.storeOpens + 1,
        lastSeenDayKey: nextLastSeenDayKey,
        activeDaysCount: nextActiveDaysCount,
      };
    case 'purchase_verified': {
      const addedRevenue = sanitizeNonNegativeInt(params?.revenueToman, 0);
      return {
        ...safeState,
        verifiedPurchases: safeState.verifiedPurchases + 1,
        totalRevenueToman: safeState.totalRevenueToman + addedRevenue,
        lastSeenDayKey: nextLastSeenDayKey,
        activeDaysCount: nextActiveDaysCount,
      };
    }
    case 'referral_shared':
    case 'referral_redeemed':
    case 'pack_view':
    default:
      return {
        ...safeState,
        lastSeenDayKey: nextLastSeenDayKey,
        activeDaysCount: nextActiveDaysCount,
      };
  }
}

interface PersistedGrowthTelemetryEnvelope {
  schemaVersion: 2;
  telemetry: GrowthTelemetryState;
}

export function loadGrowthTelemetryState(
  playerId = 'takvin_anon_architect',
  nowMs?: number,
): GrowthTelemetryState {
  if (typeof window === 'undefined') {
    return createInitialGrowthTelemetryState(playerId, nowMs);
  }
  try {
    const raw = window.localStorage.getItem(GROWTH_TELEMETRY_STORAGE_KEY);
    if (!raw) {
      return createInitialGrowthTelemetryState(playerId, nowMs);
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      'telemetry' in (parsed as Record<string, unknown>)
    ) {
      return sanitizeGrowthTelemetryState(
        (parsed as PersistedGrowthTelemetryEnvelope).telemetry,
        playerId,
        nowMs,
      );
    }
    return sanitizeGrowthTelemetryState(parsed, playerId, nowMs);
  } catch {
    return createInitialGrowthTelemetryState(playerId, nowMs);
  }
}

export function saveGrowthTelemetryState(state: GrowthTelemetryState): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const envelope: PersistedGrowthTelemetryEnvelope = {
      schemaVersion: 2,
      telemetry: sanitizeGrowthTelemetryState(state, state?.anonymousPlayerId),
    };
    window.localStorage.setItem(
      GROWTH_TELEMETRY_STORAGE_KEY,
      JSON.stringify(envelope),
    );
  } catch {
    // Ignore quota or restricted storage errors safely.
  }
}

/**
 * Structured Persian & English ASO metadata pack tailored for
 * Cafe Bazaar, Myket, and Google Play.
 */
export const STORE_ASO_METADATA: StoreAsoMetadataPack = Object.freeze({
  titleFa: 'تکوین: ساخت تمدن کیهانی، شهرسازی سه‌بعدی و نبرد سیاهچاله',
  titleEn: 'Takvin: 3D Cosmic Civilization Builder & Dungeon RPG',
  shortDescriptionFa:
    'سیاره و شهر باستانی خود را در دنیای سه‌بعدی بسازید، قوانین دائو را کشف کنید و با قهرمانان افسانه‌ای سیاهچاله‌ها را فتح نمایید!',
  shortDescriptionEn:
    'Build a living 3D planetary civilization, comprehend Dao laws, and lead legendary heroes through tactical dungeon raids—100% fair, zero Pay-to-Win.',
  keywordsFa: Object.freeze([
    'تکوین',
    'شهرسازی سه‌بعدی',
    'بازی استراتژیک ایرانی',
    'نقش‌آفرینی و سیاهچاله',
    'ساخت تمدن کیهانی',
    'نبرد باس‌ها',
  ]),
  keywordsEn: Object.freeze([
    'Takvin',
    '3D city builder',
    'cosmic civilization strategy',
    'dungeon crawler RPG',
    'Dao cultivation game',
    'fair mobile strategy',
  ]),
  highlightBulletsFa: Object.freeze([
    'جهان سه‌بعدی زنده با چرخه شبانه‌روز، آب‌وهوا و معماری ۵ سطحی شهرها',
    'سیستم ۳۰۰۰ قانون دائو، تناسخ ارواح و تکامل بیوم‌های سیاره',
    'نبردهای تاکتیکی سیاهچاله با غنیمت‌های اسرارآمیز و بدون Pay-to-Win',
    'بهینه‌سازی‌شده برای موبایل‌های اندروید با پشتیبانی کامل از کافه‌بازار، مایکت و گوگل‌پلی',
  ]),
  highlightBulletsEn: Object.freeze([
    'Living 3D planetary world with dynamic day/night cycles, weather, and 5-tier city architecture',
    '3,000 Dao laws, soul reincarnation, and multi-stage planetary biome evolution',
    'Tactical multi-room dungeon raids and boss encounters with strictly fair, cosmetic-only monetization',
    '60 FPS mobile-optimized 3D rendering with offline-resilient cloud save security',
  ]),
  stores: Object.freeze({
    cafebazaar: Object.freeze({
      storeId: 'cafebazaar',
      storeNameFa: 'کافه‌بازار',
      storeNameEn: 'Cafe Bazaar',
      titleFa: 'تکوین: شهرسازی سه‌بعدی و فتح سیاهچاله‌ها',
      titleEn: 'Takvin: 3D City Builder & Dungeon Conquest',
      shortDescriptionFa:
        'ساخت امپراتوری سه‌بعدی، ارتقای قهرمانان و نبرد با باس‌های باستانی با پرداخت امن تومانی و بدون Pay-to-Win.',
      shortDescriptionEn:
        '3D fantasy empire builder and dungeon RPG tailored for Iranian strategy players with Poolakey billing support.',
      keywordsFa: Object.freeze([
        'تکوین',
        'بازی استراتژیک فارسی',
        'شهرسازی سه‌بعدی',
        'فتح سیاهچاله',
        'قهرمانان فانتزی',
      ]),
      keywordsEn: Object.freeze([
        'Takvin',
        'Persian strategy RPG',
        '3D city builder',
        'dungeon boss raid',
      ]),
      highlightBulletsFa: Object.freeze([
        'پشتیبانی مستقیم از کیف پول کافه‌بازار و بسته‌های شروعی منصفانه تومانی',
        'گیم‌پلی عمیق شهرسازی، دیپلماسی، اصناف شکارچیان و برج آزمون',
      ]),
      highlightBulletsEn: Object.freeze([
        'Native Cafe Bazaar Poolakey billing integration with fair Toman starter packs',
        'Deep city management, diplomacy, hunter guilds, and Trial Tower progression',
      ]),
    }),
    myket: Object.freeze({
      storeId: 'myket',
      storeNameFa: 'مایکت',
      storeNameEn: 'Myket',
      titleFa: 'تکوین — امپراتوری سه‌بعدی و قوانین کیهانی',
      titleEn: 'Takvin — 3D Empire & Cosmic Laws',
      shortDescriptionFa:
        'از یک دهکده مرزی تا کلان‌شهر کهکشانی؛ قهرمانان خود را پرورش دهید و در نبردهای سیاهچاله پیروز شوید.',
      shortDescriptionEn:
        'Evolve from a frontier village to a galactic megacity, train heroes, and conquer ancient dungeons.',
      keywordsFa: Object.freeze([
        'تکوین',
        'ساخت شهر و امپراتوری',
        'نقش‌آفرینی سه‌بعدی',
        'نبرد سیاهچاله',
        'بازی موبایل ایرانی',
      ]),
      keywordsEn: Object.freeze([
        'Takvin',
        'empire building game',
        '3D RPG strategy',
        'dungeon conquest',
      ]),
      highlightBulletsFa: Object.freeze([
        'سازگار با درگاه پرداخت درون‌برنامه‌ای مایکت و اجرای روان ۶۰ فریم بر ثانیه',
        'سیستم دعوت دوستان با پاداش کریستال تزئینی رایگان برای هر دو بازیکن',
      ]),
      highlightBulletsEn: Object.freeze([
        'Integrated with Myket IAB and tuned for smooth 60 FPS Android performance',
        'Friend referral rewards granting free cosmetic crystals',
      ]),
    }),
    google_play: Object.freeze({
      storeId: 'google_play',
      storeNameFa: 'گوگل‌پلی',
      storeNameEn: 'Google Play',
      titleFa: 'تکوین: شبیه‌ساز سه‌بعدی تمدن و نقش‌آفرینی کیهانی',
      titleEn: 'Takvin: 3D Civilization Sim & Cosmic RPG',
      shortDescriptionFa:
        'ترکیب منحصربه‌فرد شبیه‌ساز سیاره سه‌بعدی، شهرسازی ایزومتریک، قوانین دائو و نبردهای سیاهچاله.',
      shortDescriptionEn:
        'A unique blend of 3D planetary god-sim, city architecture, Dao law cultivation, and tactical dungeon RPG.',
      keywordsFa: Object.freeze([
        'تکوین',
        'شبیه‌ساز تمدن سه‌بعدی',
        'استراتژی و نقش‌آفرینی',
        'بتل‌پس منصفانه',
      ]),
      keywordsEn: Object.freeze([
        'Takvin',
        '3D god game',
        'civilization simulator',
        'isometric city builder',
        'tactical dungeon RPG',
      ]),
      highlightBulletsFa: Object.freeze([
        'پشتیبانی دوزبانه (فارسی و انگلیسی) و پرداخت دلاری Google Play Billing',
        'تضمین ۱۰۰٪ منصفانه: تمام خریدها صرفاً تزئینی و رفاهی هستند',
      ]),
      highlightBulletsEn: Object.freeze([
        'Bilingual support (Persian & English) with Google Play Billing USD checkout',
        '100% Fair Play Guarantee: all store items are strictly cosmetic or quality-of-life',
      ]),
    }),
  }),
});
