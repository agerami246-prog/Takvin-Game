/**
 * Phase 34 — In-App Purchase Gateways (Cafe Bazaar, Myket & Google Play),
 * Fair Starter Packs & Secure Client-Side Receipt Verification Engine.
 *
 * Pure, SSR/test-safe catalog, deterministic integrity checksum (ready to pair
 * with Phase 19 server-side verification), replay/one-time-pack guards,
 * pluggable native BillingGatewayAdapter (Poolakey / Myket IAB / Play Billing),
 * and SSR-safe localStorage persistence preserving `schemaVersion: 2`.
 *
 * Strictly Fair Monetization: zero Pay-to-Win combat, economy, or stat bonuses.
 */

export type StoreBillingProvider =
  | 'cafebazaar'
  | 'myket'
  | 'google_play'
  | 'web_sandbox';

export type IapProductKind =
  | 'starter_pack'
  | 'crystal_bundle'
  | 'master_subscription'
  | 'premium_battle_pass';

export type IapSkuSpec = {
  sku: string;
  kind: IapProductKind;
  titleFa: string;
  subtitleFa: string;
  priceToman: number;
  priceUsd: number;
  crystalsGrant: number;
  grantsMasterSub?: boolean;
  grantsPremiumPass?: boolean;
  oneTimeOnly?: boolean;
  badgeFa?: string;
  isFairMonetization: true;
};

export type PurchaseReceiptPayload = {
  receiptId: string;
  sku: string;
  provider: StoreBillingProvider;
  purchaseToken: string;
  timestampMs: number;
  signatureHash: string;
};

export type IapLedgerState = {
  processedReceiptIds: readonly string[];
  purchasedOneTimeSkus: readonly string[];
  preferredProvider: StoreBillingProvider;
};

export interface ComputeReceiptIntegrityHashParams {
  receiptId: string;
  sku: string;
  provider: StoreBillingProvider;
  purchaseToken: string;
  timestampMs: number;
}

export interface ValidateAndApplyPurchaseReceiptParams {
  receipt: PurchaseReceiptPayload;
  ledger: IapLedgerState;
  nowMs?: number;
}

export interface ValidateAndApplyPurchaseReceiptResult {
  ok: boolean;
  reasonFa: string;
  crystalsAwarded: number;
  unlockMasterSub: boolean;
  unlockPremiumPass: boolean;
  nextLedger: IapLedgerState;
}

export interface BillingPurchaseResult {
  cancelled?: boolean;
  receipt?: PurchaseReceiptPayload;
}

export interface BillingGatewayAdapter {
  purchaseSku(
    sku: string,
    provider: StoreBillingProvider,
  ): Promise<BillingPurchaseResult>;
}

export const IAP_LEDGER_STORAGE_KEY = 'takvin_iap_gateway_ledger_v2';

const VALID_PROVIDERS: readonly StoreBillingProvider[] = Object.freeze([
  'cafebazaar',
  'myket',
  'google_play',
  'web_sandbox',
]);

const VALID_PROVIDER_SET: ReadonlySet<string> = new Set<string>(VALID_PROVIDERS);

const MAX_STORED_RECEIPT_IDS = 500;
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;
const SAFE_ID_PATTERN = /^[A-Za-z0-9._:-]{6,128}$/;
const SAFE_TOKEN_PATTERN = /^[A-Za-z0-9._~+/=-]{12,512}$/;

export const IAP_STORE_CATALOG: readonly IapSkuSpec[] = Object.freeze([
  // 2 One-Time Fair Starter Packs (cosmetic crystals + fair theme bonus, strictly zero Pay-to-Win)
  Object.freeze({
    sku: 'sku_starter_architect',
    kind: 'starter_pack',
    titleFa: 'بسته شروعی معمار',
    subtitleFa:
      '۳۰۰ کریستال تزئینی + هدیه تم سپیده‌دم برای شخصی‌سازی پایتخت؛ کاملاً تزئینی و بدون اثر بر نبرد.',
    priceToman: 49_000,
    priceUsd: 0.99,
    crystalsGrant: 300,
    oneTimeOnly: true,
    badgeFa: 'یک‌بار خرید · ارزش ویژه',
    isFairMonetization: true,
  }),
  Object.freeze({
    sku: 'sku_starter_galactic',
    kind: 'starter_pack',
    titleFa: 'بسته شروعی کهکشانی',
    subtitleFa:
      '۷۵۰ کریستال تزئینی + هدیه جلوه کهکشانی و قاب افتخاری؛ ۱۰۰٪ منصفانه و بدون Pay-to-Win.',
    priceToman: 129_000,
    priceUsd: 2.99,
    crystalsGrant: 750,
    oneTimeOnly: true,
    badgeFa: 'یک‌بار خرید · محبوب',
    isFairMonetization: true,
  }),

  // 2 Transparent Crystal Bundles
  Object.freeze({
    sku: 'sku_crystals_pouch',
    kind: 'crystal_bundle',
    titleFa: 'کیسه کریستال',
    subtitleFa:
      '۲۵۰ کریستال تزئینی برای آزادسازی اسکین‌های معماری، نژاد و افکت‌های دائو در فروشگاه تزئینی.',
    priceToman: 59_000,
    priceUsd: 1.49,
    crystalsGrant: 250,
    isFairMonetization: true,
  }),
  Object.freeze({
    sku: 'sku_crystals_chest',
    kind: 'crystal_bundle',
    titleFa: 'صندوقچه کریستال',
    subtitleFa:
      '۱٬۰۰۰ کریستال تزئینی با صرفه‌جویی شفاف ویژه کلکسیونرهای اسکین و تم‌های اتمسفر.',
    priceToman: 199_000,
    priceUsd: 4.99,
    crystalsGrant: 1000,
    badgeFa: 'صرفه‌جویی بیشتر',
    isFairMonetization: true,
  }),

  // Direct Phase 32 SKUs (Master Architect Subscription & Season 1 Premium Battle Pass)
  Object.freeze({
    sku: 'sku_master_architect_monthly',
    kind: 'master_subscription',
    titleFa: 'اشتراک معمار ارشد (ماهانه)',
    subtitleFa:
      'حذف کامل تبلیغات اختیاری، صف ساخت ۳تایی، نشان افتخاری + ۱۵۰ کریستال تزئینی خوش‌آمدگویی؛ صرفاً رفاهی.',
    priceToman: 149_000,
    priceUsd: 3.99,
    crystalsGrant: 150,
    grantsMasterSub: true,
    badgeFa: 'رفاهی و بدون تبلیغ',
    isFairMonetization: true,
  }),
  Object.freeze({
    sku: 'sku_season1_premium_pass',
    kind: 'premium_battle_pass',
    titleFa: 'بتل‌پس ویژه فصل ۱: سپیده‌دم تکوین',
    subtitleFa:
      'بازگشایی کامل مسیر ویژه ۱۰ سطحی فصل ۱ (تمامی اسکین‌ها و کریستال‌های تزئینی) + ۱۰۰ کریستال هدیه.',
    priceToman: 179_000,
    priceUsd: 4.99,
    crystalsGrant: 100,
    grantsPremiumPass: true,
    oneTimeOnly: true,
    badgeFa: 'فصل ۱ · یک‌بار خرید',
    isFairMonetization: true,
  }),
]);

const SKU_BY_ID: ReadonlyMap<string, IapSkuSpec> = new Map(
  IAP_STORE_CATALOG.map((spec) => [spec.sku, spec]),
);

export const DEFAULT_IAP_LEDGER_STATE: IapLedgerState = Object.freeze({
  processedReceiptIds: Object.freeze([]),
  purchasedOneTimeSkus: Object.freeze([]),
  preferredProvider: 'cafebazaar',
});

export function getIapSkuById(sku: string): IapSkuSpec | undefined {
  if (typeof sku !== 'string') {
    return undefined;
  }
  return SKU_BY_ID.get(sku.trim());
}

export function isValidStoreBillingProvider(
  value: unknown,
): value is StoreBillingProvider {
  return typeof value === 'string' && VALID_PROVIDER_SET.has(value);
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.floor(value);
}

function dedupeStrings(
  items: readonly string[] | unknown,
  maxCount: number,
  predicate?: (val: string) => boolean,
): string[] {
  if (!Array.isArray(items)) {
    return [];
  }
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of items) {
    if (typeof raw !== 'string') {
      continue;
    }
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }
    if (predicate && !predicate(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    clean.push(trimmed);
  }
  if (clean.length > maxCount) {
    return clean.slice(clean.length - maxCount);
  }
  return clean;
}

export function sanitizeIapLedgerState(raw: unknown): IapLedgerState {
  if (!raw || typeof raw !== 'object') {
    return {
      processedReceiptIds: [],
      purchasedOneTimeSkus: [],
      preferredProvider: DEFAULT_IAP_LEDGER_STATE.preferredProvider,
    };
  }

  const candidate = raw as Partial<IapLedgerState>;
  const preferredProvider: StoreBillingProvider = isValidStoreBillingProvider(
    candidate.preferredProvider,
  )
    ? candidate.preferredProvider
    : DEFAULT_IAP_LEDGER_STATE.preferredProvider;

  const processedReceiptIds = dedupeStrings(
    candidate.processedReceiptIds,
    MAX_STORED_RECEIPT_IDS,
    (id) => id.length >= 6 && id.length <= 128,
  );

  const purchasedOneTimeSkus = dedupeStrings(
    candidate.purchasedOneTimeSkus,
    64,
    (sku) => {
      const spec = SKU_BY_ID.get(sku);
      return Boolean(spec && spec.oneTimeOnly);
    },
  );

  return {
    processedReceiptIds,
    purchasedOneTimeSkus,
    preferredProvider,
  };
}

/**
 * Deterministic, pure client-side integrity checksum (zero Node/DOM deps).
 * Uses 4 independent 32-bit FNV-1a + Murmur-style avalanche lanes over the
 * canonical receipt envelope so malformed or tampered client payloads are
 * rejected immediately while remaining ready to pair with server-side
 * cryptographic verification in Phase 19.
 */
export function computeReceiptIntegrityHash(
  params: ComputeReceiptIntegrityHashParams,
): string {
  const safeReceiptId =
    typeof params?.receiptId === 'string' ? params.receiptId.trim() : '';
  const safeSku = typeof params?.sku === 'string' ? params.sku.trim() : '';
  const safeProvider = isValidStoreBillingProvider(params?.provider)
    ? params.provider
    : 'web_sandbox';
  const safeToken =
    typeof params?.purchaseToken === 'string' ? params.purchaseToken.trim() : '';
  const safeTimestamp =
    typeof params?.timestampMs === 'number' &&
    Number.isFinite(params.timestampMs) &&
    params.timestampMs >= 0
      ? Math.floor(params.timestampMs)
      : 0;

  const canonical = `takvin_iap_v2|${safeProvider}|${safeSku}|${safeReceiptId}|${safeToken}|${safeTimestamp}`;

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;

  for (let i = 0; i < canonical.length; i += 1) {
    const code = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ((code + i) & 0xffff), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ ((code << 3) ^ i), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (code + ((i * 31) & 0xff)), 0x27d4eb2d) >>> 0;
  }

  const mix = (v: number): string => {
    let x = v >>> 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d) >>> 0;
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b) >>> 0;
    x ^= x >>> 16;
    return (x >>> 0).toString(16).padStart(8, '0');
  };

  return `rcpt_v2_${mix(h1 ^ h3)}${mix(h2 ^ h4)}${mix(h3 ^ h1)}${mix(h4 ^ h2)}`;
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function validateAndApplyPurchaseReceipt(
  params: ValidateAndApplyPurchaseReceiptParams,
): ValidateAndApplyPurchaseReceiptResult {
  const safeLedger = sanitizeIapLedgerState(params?.ledger);

  const reject = (reasonFa: string): ValidateAndApplyPurchaseReceiptResult => ({
    ok: false,
    reasonFa,
    crystalsAwarded: 0,
    unlockMasterSub: false,
    unlockPremiumPass: false,
    nextLedger: safeLedger,
  });

  const receipt = params?.receipt;
  if (!receipt || typeof receipt !== 'object') {
    return reject('رسید پرداخت معتبر نیست یا ساختار آن ناقص است.');
  }

  if (!isValidStoreBillingProvider(receipt.provider)) {
    return reject('درگاه پرداخت انتخاب‌شده در فهرست فروشگاه‌های مجاز نیست.');
  }

  const receiptId =
    typeof receipt.receiptId === 'string' ? receipt.receiptId.trim() : '';
  if (!SAFE_ID_PATTERN.test(receiptId)) {
    return reject('شناسه رسید خرید نامعتبر است.');
  }

  const purchaseToken =
    typeof receipt.purchaseToken === 'string' ? receipt.purchaseToken.trim() : '';
  if (!SAFE_TOKEN_PATTERN.test(purchaseToken)) {
    return reject('توکن خرید نامعتبر یا مخدوش است.');
  }

  if (
    typeof receipt.timestampMs !== 'number' ||
    !Number.isFinite(receipt.timestampMs) ||
    receipt.timestampMs <= 0
  ) {
    return reject('زمان ثبت رسید پرداخت نامعتبر است.');
  }
  const normalizedTimestampMs = Math.floor(receipt.timestampMs);

  if (
    typeof params.nowMs === 'number' &&
    Number.isFinite(params.nowMs) &&
    params.nowMs > 0
  ) {
    const safeNowMs = Math.floor(params.nowMs);
    if (normalizedTimestampMs > safeNowMs + MAX_FUTURE_SKEW_MS) {
      return reject('زمان رسید خرید با ساعت سیستم همخوانی ندارد.');
    }
  }

  const sku = typeof receipt.sku === 'string' ? receipt.sku.trim() : '';
  const spec = SKU_BY_ID.get(sku);
  if (!spec) {
    return reject('بسته انتخاب‌شده در فهرست محصولات رسمی فروشگاه یافت نشد.');
  }

  const providedHash =
    typeof receipt.signatureHash === 'string' ? receipt.signatureHash.trim() : '';
  if (!providedHash) {
    return reject('امضای صحت رسید خرید وجود ندارد.');
  }

  const expectedHash = computeReceiptIntegrityHash({
    receiptId,
    sku: spec.sku,
    provider: receipt.provider,
    purchaseToken,
    timestampMs: normalizedTimestampMs,
  });

  if (!constantTimeEquals(providedHash, expectedHash)) {
    return reject('تأیید صحت امضای رسید خرید ناموفق بود.');
  }

  if (safeLedger.processedReceiptIds.includes(receiptId)) {
    return reject('این رسید خرید پیش‌تر پردازش و اعمال شده است.');
  }

  if (spec.oneTimeOnly && safeLedger.purchasedOneTimeSkus.includes(spec.sku)) {
    return reject(`«${spec.titleFa}» یک بسته یک‌بار خرید است و پیش‌تر فعال شده است.`);
  }

  const crystalsAwarded = sanitizeNonNegativeInt(spec.crystalsGrant, 0);
  const unlockMasterSub = Boolean(spec.grantsMasterSub);
  const unlockPremiumPass = Boolean(spec.grantsPremiumPass);

  const nextProcessed = dedupeStrings(
    [...safeLedger.processedReceiptIds, receiptId],
    MAX_STORED_RECEIPT_IDS,
  );
  const nextOneTimeSkus = spec.oneTimeOnly
    ? dedupeStrings([...safeLedger.purchasedOneTimeSkus, spec.sku], 64)
    : [...safeLedger.purchasedOneTimeSkus];

  const nextLedger: IapLedgerState = {
    processedReceiptIds: nextProcessed,
    purchasedOneTimeSkus: nextOneTimeSkus,
    preferredProvider: receipt.provider,
  };

  const rewardsParts: string[] = [];
  if (crystalsAwarded > 0) {
    rewardsParts.push(`+${crystalsAwarded.toLocaleString('fa-IR')} کریستال تزئینی`);
  }
  if (unlockMasterSub) {
    rewardsParts.push('فعال‌سازی اشتراک معمار ارشد');
  }
  if (unlockPremiumPass) {
    rewardsParts.push('بازگشایی مسیر ویژه بتل‌پس فصل ۱');
  }

  const detailSuffix = rewardsParts.length > 0 ? ` (${rewardsParts.join(' · ')})` : '';

  return {
    ok: true,
    reasonFa: `رسید «${spec.titleFa}» با موفقیت تأیید و اعمال شد${detailSuffix}.`,
    crystalsAwarded,
    unlockMasterSub,
    unlockPremiumPass,
    nextLedger,
  };
}

/**
 * Formats SKU price transparently in Toman for Iranian stores (Cafe Bazaar, Myket, Web Sandbox)
 * or USD for Google Play. All numeric inputs are finite-guarded.
 */
export function formatIapPriceFa(
  spec: IapSkuSpec,
  provider: StoreBillingProvider,
): string {
  if (provider === 'google_play') {
    const safeUsd =
      typeof spec?.priceUsd === 'number' && Number.isFinite(spec.priceUsd) && spec.priceUsd >= 0
        ? spec.priceUsd
        : 0;
    return `$${safeUsd.toFixed(2)}`;
  }

  const safeToman = sanitizeNonNegativeInt(spec?.priceToman, 0);
  return `${safeToman.toLocaleString('fa-IR')} تومان`;
}

let sandboxSequenceCounter = 0;

function generateSandboxReceiptId(
  provider: StoreBillingProvider,
  timestampMs: number,
): string {
  sandboxSequenceCounter = (sandboxSequenceCounter + 1) % 1_000_000;
  const seq = String(sandboxSequenceCounter).padStart(4, '0');
  const suffix = Math.floor(Math.random() * 0xffff)
    .toString(16)
    .padStart(4, '0');
  return `sbx_${provider}_${timestampMs}_${seq}_${suffix}`;
}

function generateSandboxPurchaseToken(
  sku: string,
  provider: StoreBillingProvider,
  timestampMs: number,
): string {
  const randA = Math.floor(Math.random() * 0xffffffff)
    .toString(36)
    .padStart(7, '0');
  const randB = Math.floor(Math.random() * 0xffffffff)
    .toString(36)
    .padStart(7, '0');
  return `tok_${provider}_${sku}_${timestampMs.toString(36)}_${randA}${randB}`;
}

export function createWebSandboxBillingAdapter(options?: {
  delayMs?: number;
  nowProvider?: () => number;
}): BillingGatewayAdapter {
  const rawDelay = options?.delayMs ?? 0;
  const safeDelayMs =
    typeof rawDelay === 'number' && Number.isFinite(rawDelay) && rawDelay > 0
      ? Math.min(2000, Math.floor(rawDelay))
      : 0;
  const getNow = options?.nowProvider ?? (() => Date.now());

  return {
    async purchaseSku(
      sku: string,
      provider: StoreBillingProvider,
    ): Promise<BillingPurchaseResult> {
      const normalizedSku = typeof sku === 'string' ? sku.trim() : '';
      const spec = SKU_BY_ID.get(normalizedSku);
      if (!spec) {
        return { cancelled: true };
      }

      const resolvedProvider: StoreBillingProvider = isValidStoreBillingProvider(provider)
        ? provider
        : 'web_sandbox';

      if (safeDelayMs > 0) {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, safeDelayMs);
        });
      }

      const rawNow = getNow();
      const timestampMs =
        typeof rawNow === 'number' && Number.isFinite(rawNow) && rawNow > 0
          ? Math.floor(rawNow)
          : Date.now();

      const receiptId = generateSandboxReceiptId(resolvedProvider, timestampMs);
      const purchaseToken = generateSandboxPurchaseToken(
        spec.sku,
        resolvedProvider,
        timestampMs,
      );
      const signatureHash = computeReceiptIntegrityHash({
        receiptId,
        sku: spec.sku,
        provider: resolvedProvider,
        purchaseToken,
        timestampMs,
      });

      return {
        cancelled: false,
        receipt: {
          receiptId,
          sku: spec.sku,
          provider: resolvedProvider,
          purchaseToken,
          timestampMs,
          signatureHash,
        },
      };
    },
  };
}

export const DEFAULT_WEB_SANDBOX_BILLING_ADAPTER: BillingGatewayAdapter =
  createWebSandboxBillingAdapter({ delayMs: 250 });

interface PersistedIapLedgerEnvelope {
  schemaVersion: 2;
  ledger: IapLedgerState;
}

export function loadIapLedgerState(): IapLedgerState {
  if (typeof window === 'undefined') {
    return sanitizeIapLedgerState(DEFAULT_IAP_LEDGER_STATE);
  }
  try {
    const raw = window.localStorage.getItem(IAP_LEDGER_STORAGE_KEY);
    if (!raw) {
      return sanitizeIapLedgerState(DEFAULT_IAP_LEDGER_STATE);
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      'ledger' in (parsed as Record<string, unknown>)
    ) {
      return sanitizeIapLedgerState((parsed as PersistedIapLedgerEnvelope).ledger);
    }
    return sanitizeIapLedgerState(parsed);
  } catch {
    return sanitizeIapLedgerState(DEFAULT_IAP_LEDGER_STATE);
  }
}

export function saveIapLedgerState(ledger: IapLedgerState): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const envelope: PersistedIapLedgerEnvelope = {
      schemaVersion: 2,
      ledger: sanitizeIapLedgerState(ledger),
    };
    window.localStorage.setItem(IAP_LEDGER_STORAGE_KEY, JSON.stringify(envelope));
  } catch {
    // Ignore storage quota or restricted browser mode errors safely.
  }
}
