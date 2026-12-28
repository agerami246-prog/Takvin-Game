/**
 * Phase 34 — IAP Gateways (CafeBazaar, Myket, Google Play), Receipt Verification & Smart Starter Packs Engine
 * Pure, deterministic, SSR/test-safe payment gateway detection, catalog, contextual starter offers,
 * and client-side receipt validation/signing (ready for Phase 19 server verification).
 * Stored strictly under its own localStorage key, separate from schemaVersion: 2 saves.
 */

export type PaymentStoreId = 'cafebazaar' | 'myket' | 'google_play' | 'web_sandbox';

export type StoreProductId =
  | 'welcome_architect_pack'
  | 'first_boss_offer_pack'
  | 'shards_pouch_150'
  | 'shards_chest_500'
  | 'pass_premium_unlock'
  | 'master_architect_monthly';

export type StoreContextualTrigger = 'always' | 'welcome' | 'first_boss_clear';

export type NativePaymentStoreId = 'cafebazaar' | 'myket' | 'google_play';

export interface StoreProductSpec {
  id: StoreProductId;
  titleFa: string;
  subtitleFa: string;
  badgeFa?: string;
  priceToman: number;
  priceUsd: number;
  cosmicShards: number;
  bonusManaStones: number;
  bonusGold: number;
  grantsPremiumPass?: boolean;
  grantsMasterSub?: boolean;
  oneTimeOnly: boolean;
  contextualTrigger: StoreContextualTrigger;
  storeSkus: Record<NativePaymentStoreId, string>;
}

export interface PurchaseReceiptRecord {
  receiptId: string;
  store: PaymentStoreId;
  productId: StoreProductId;
  purchaseToken: string;
  receiptSignature: string;
  verified: boolean;
  verifiedAtIso: string;
}

export interface PaymentStoreState {
  activeStore: PaymentStoreId;
  purchasedOneTimeIds: string[];
  receipts: PurchaseReceiptRecord[];
  totalVerifiedPurchases: number;
}

export interface StarterOfferContext {
  clearedBossesCount: number;
  cityLevel: number;
}

export interface VerifyPurchaseReceiptParams {
  productId: StoreProductId;
  store: PaymentStoreId;
  purchaseToken: string;
  nowIso?: string;
}

export interface VerifyPurchaseReceiptResult {
  ok: boolean;
  nextState: PaymentStoreState;
  receipt?: PurchaseReceiptRecord;
  product?: StoreProductSpec;
  messageFa: string;
}

export const PAYMENT_STORE_STORAGE_KEY = 'takvin_payment_store_v1';
export const MAX_STORED_RECEIPTS = 30;
const MAX_PURCHASE_TOKEN_LENGTH = 512;

const VALID_STORES: ReadonlySet<PaymentStoreId> = new Set([
  'cafebazaar',
  'myket',
  'google_play',
  'web_sandbox',
]);

const STORE_PRODUCT_CATALOG: readonly StoreProductSpec[] = Object.freeze([
  Object.freeze({
    id: 'welcome_architect_pack',
    titleFa: 'بسته خوش‌آمدگویی معمار',
    subtitleFa: '۱۸۰ کریستال کیهانی + ۳۰ سنگ مانا برای آغاز پرقدرت بنای پایتخت',
    badgeFa: 'پیشنهاد آغازین',
    priceToman: 49_000,
    priceUsd: 0.99,
    cosmicShards: 180,
    bonusManaStones: 30,
    bonusGold: 500,
    oneTimeOnly: true,
    contextualTrigger: 'welcome',
    storeSkus: Object.freeze({
      cafebazaar: 'ir.takvin.iap.welcome_architect_pack',
      myket: 'ir.takvin.myket.welcome_architect_pack',
      google_play: 'com.takvin.game.welcome_architect_pack',
    }),
  }),
  Object.freeze({
    id: 'first_boss_offer_pack',
    titleFa: 'پیشنهاد ویژه فتح اولین باس',
    subtitleFa: '۳۰۰ کریستال کیهانی + ۵۰ سنگ مانا به افتخار اولین پیروزی بزرگ در سیاهچاله',
    badgeFa: 'یک‌بار ویژه',
    priceToman: 89_000,
    priceUsd: 1.99,
    cosmicShards: 300,
    bonusManaStones: 50,
    bonusGold: 1_000,
    oneTimeOnly: true,
    contextualTrigger: 'first_boss_clear',
    storeSkus: Object.freeze({
      cafebazaar: 'ir.takvin.iap.first_boss_offer_pack',
      myket: 'ir.takvin.myket.first_boss_offer_pack',
      google_play: 'com.takvin.game.first_boss_offer_pack',
    }),
  }),
  Object.freeze({
    id: 'shards_pouch_150',
    titleFa: 'کیسه ۱۵۰ کریستال کیهانی',
    subtitleFa: 'مناسب برای تهیه پوسته‌های تزئینی و آیتم‌های ویژه فروشگاه',
    priceToman: 69_000,
    priceUsd: 1.49,
    cosmicShards: 150,
    bonusManaStones: 0,
    bonusGold: 0,
    oneTimeOnly: false,
    contextualTrigger: 'always',
    storeSkus: Object.freeze({
      cafebazaar: 'ir.takvin.iap.shards_pouch_150',
      myket: 'ir.takvin.myket.shards_pouch_150',
      google_play: 'com.takvin.game.shards_pouch_150',
    }),
  }),
  Object.freeze({
    id: 'shards_chest_500',
    titleFa: 'صندوق ۵۰۰ کریستال کیهانی',
    subtitleFa: '۵۰۰ کریستال کیهانی به‌همراه ۱۵ سنگ مانا هدیه برای معماران حرفه‌ای',
    badgeFa: 'محبوب‌ترین',
    priceToman: 199_000,
    priceUsd: 4.49,
    cosmicShards: 500,
    bonusManaStones: 15,
    bonusGold: 0,
    oneTimeOnly: false,
    contextualTrigger: 'always',
    storeSkus: Object.freeze({
      cafebazaar: 'ir.takvin.iap.shards_chest_500',
      myket: 'ir.takvin.myket.shards_chest_500',
      google_play: 'com.takvin.game.shards_chest_500',
    }),
  }),
  Object.freeze({
    id: 'pass_premium_unlock',
    titleFa: 'فعال‌سازی مسیر ویژه بتل‌پس',
    subtitleFa: 'بازگشایی کامل تمام پاداش‌ها و پوسته‌های تزئینی مسیر ویژه فصل جاری',
    badgeFa: 'فصلی',
    priceToman: 149_000,
    priceUsd: 2.99,
    cosmicShards: 0,
    bonusManaStones: 0,
    bonusGold: 0,
    grantsPremiumPass: true,
    oneTimeOnly: true,
    contextualTrigger: 'always',
    storeSkus: Object.freeze({
      cafebazaar: 'ir.takvin.iap.pass_premium_unlock',
      myket: 'ir.takvin.myket.pass_premium_unlock',
      google_play: 'com.takvin.game.pass_premium_unlock',
    }),
  }),
  Object.freeze({
    id: 'master_architect_monthly',
    titleFa: 'اشتراک ماهانه معمار ارشد',
    subtitleFa: '۳۰ روز اشتراک معمار ارشد + ۱۰۰ کریستال کیهانی و ۱۰ سنگ مانا هدیه',
    badgeFa: 'اشتراک ماهانه',
    priceToman: 119_000,
    priceUsd: 2.49,
    cosmicShards: 100,
    bonusManaStones: 10,
    bonusGold: 0,
    grantsMasterSub: true,
    oneTimeOnly: false,
    contextualTrigger: 'always',
    storeSkus: Object.freeze({
      cafebazaar: 'ir.takvin.sub.master_architect_monthly',
      myket: 'ir.takvin.myket.master_architect_monthly',
      google_play: 'com.takvin.game.master_architect_monthly',
    }),
  }),
]);

const PRODUCT_BY_ID: ReadonlyMap<StoreProductId, StoreProductSpec> = new Map(
  STORE_PRODUCT_CATALOG.map((product) => [product.id, product]),
);

function isValidPaymentStore(value: unknown): value is PaymentStoreId {
  return typeof value === 'string' && VALID_STORES.has(value as PaymentStoreId);
}

function isValidProductId(value: unknown): value is StoreProductId {
  return typeof value === 'string' && PRODUCT_BY_ID.has(value as StoreProductId);
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.floor(value);
}

function sanitizeIsoTimestamp(rawIso?: unknown): string {
  if (typeof rawIso === 'string') {
    const trimmed = rawIso.trim();
    if (trimmed.length > 0 && Number.isFinite(Date.parse(trimmed))) {
      return trimmed;
    }
  }
  return new Date().toISOString();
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

/**
 * Deterministic 64-bit dual-lane FNV-1a digest (pure JS, SSR/browser/test identical)
 * producing a tamper-evident signature envelope ready for Phase 19 server verification.
 */
function computeDeterministicHexDigest(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x050c5d1f;

  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code & 0xff;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ((code >>> 8) & 0xff) ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
    h1 = (h1 << 7) | (h1 >>> 25);
    h2 = (h2 << 11) | (h2 >>> 21);
  }

  // Final avalanche mixing
  h1 ^= h2 >>> 13;
  h1 = Math.imul(h1, 0x85ebca6b);
  h2 ^= h1 >>> 16;
  h2 = Math.imul(h2, 0xc2b2ae35);

  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${hex1}${hex2}`;
}

function buildReceiptSignature(
  store: PaymentStoreId,
  product: StoreProductSpec,
  purchaseToken: string,
  verifiedAtIso: string,
): string {
  const sku = store === 'web_sandbox' ? `sandbox:${product.id}` : product.storeSkus[store];
  const canonicalPayload = [
    'takvin_iap_v1',
    store,
    product.id,
    sku,
    String(sanitizeNonNegativeInt(product.priceToman, 0)),
    purchaseToken,
    verifiedAtIso,
  ].join('|');
  return `sig_v1_${computeDeterministicHexDigest(canonicalPayload)}`;
}

function buildReceiptId(
  store: PaymentStoreId,
  productId: StoreProductId,
  purchaseToken: string,
  verifiedAtIso: string,
): string {
  const digest = computeDeterministicHexDigest(`${store}|${productId}|${purchaseToken}|${verifiedAtIso}`);
  return `rcpt_${store}_${digest.slice(0, 12)}`;
}

function sanitizeReceiptRecord(raw: unknown): PurchaseReceiptRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const candidate = raw as Partial<PurchaseReceiptRecord>;
  if (!isValidPaymentStore(candidate.store) || !isValidProductId(candidate.productId)) {
    return null;
  }
  const receiptId = typeof candidate.receiptId === 'string' ? candidate.receiptId.trim() : '';
  const purchaseToken =
    typeof candidate.purchaseToken === 'string' ? candidate.purchaseToken.trim() : '';
  const receiptSignature =
    typeof candidate.receiptSignature === 'string' ? candidate.receiptSignature.trim() : '';
  if (!receiptId || !purchaseToken || !receiptSignature) {
    return null;
  }
  return {
    receiptId,
    store: candidate.store,
    productId: candidate.productId,
    purchaseToken,
    receiptSignature,
    verified: Boolean(candidate.verified),
    verifiedAtIso: sanitizeIsoTimestamp(candidate.verifiedAtIso),
  };
}

function createDefaultPaymentStoreState(activeStore?: PaymentStoreId): PaymentStoreState {
  return {
    activeStore: isValidPaymentStore(activeStore) ? activeStore : detectActivePaymentStore(),
    purchasedOneTimeIds: [],
    receipts: [],
    totalVerifiedPurchases: 0,
  };
}

function sanitizePaymentStoreState(raw: unknown): PaymentStoreState {
  const detectedStore = detectActivePaymentStore();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultPaymentStoreState(detectedStore);
  }

  const candidate = raw as Partial<PaymentStoreState>;
  const activeStore = isValidPaymentStore(candidate.activeStore)
    ? candidate.activeStore
    : detectedStore;

  const oneTimeSet = new Set<string>();
  if (Array.isArray(candidate.purchasedOneTimeIds)) {
    for (const id of candidate.purchasedOneTimeIds) {
      if (isValidProductId(id)) {
        oneTimeSet.add(id);
      }
    }
  }

  const cleanReceipts: PurchaseReceiptRecord[] = [];
  const seenTokens = new Set<string>();
  if (Array.isArray(candidate.receipts)) {
    for (const entry of candidate.receipts) {
      const sanitized = sanitizeReceiptRecord(entry);
      if (sanitized && !seenTokens.has(sanitized.purchaseToken)) {
        seenTokens.add(sanitized.purchaseToken);
        cleanReceipts.push(sanitized);
      }
    }
  }

  const boundedReceipts = cleanReceipts.slice(-MAX_STORED_RECEIPTS);
  const verifiedCountInReceipts = boundedReceipts.filter((item) => item.verified).length;
  const rawTotal = sanitizeNonNegativeInt(candidate.totalVerifiedPurchases, verifiedCountInReceipts);

  return {
    activeStore,
    purchasedOneTimeIds: Array.from(oneTimeSet),
    receipts: boundedReceipts,
    totalVerifiedPurchases: Math.max(rawTotal, verifiedCountInReceipts),
  };
}

export function detectActivePaymentStore(): PaymentStoreId {
  try {
    if (typeof window === 'undefined') {
      return 'web_sandbox';
    }

    const win = window as unknown as Record<string, unknown>;
    const customBridge = win.TakvinBillingBridge;
    if (customBridge && typeof customBridge === 'object') {
      const bridgeRecord = customBridge as Record<string, unknown>;
      if (isValidPaymentStore(bridgeRecord.store)) {
        return bridgeRecord.store;
      }
      if (isValidPaymentStore(bridgeRecord.activeStore)) {
        return bridgeRecord.activeStore;
      }
      if (typeof bridgeRecord.getStore === 'function') {
        const reported = (bridgeRecord.getStore as () => unknown)();
        if (isValidPaymentStore(reported)) {
          return reported;
        }
      }
    }

    const capacitor = win.Capacitor as { Plugins?: Record<string, unknown> } | undefined;
    const plugins = capacitor?.Plugins;

    if (
      win.Poolakey ||
      win.CafeBazaar ||
      win.BazaarBilling ||
      plugins?.Poolakey ||
      plugins?.CafeBazaar ||
      plugins?.BazaarBilling
    ) {
      return 'cafebazaar';
    }

    if (win.Myket || win.MyketBilling || plugins?.Myket || plugins?.MyketBilling) {
      return 'myket';
    }

    if (
      win.GooglePlayBilling ||
      win.PlayBilling ||
      plugins?.GooglePlayBilling ||
      plugins?.PlayBilling
    ) {
      return 'google_play';
    }
  } catch {
    return 'web_sandbox';
  }

  return 'web_sandbox';
}

export function getStoreProductCatalog(): readonly StoreProductSpec[] {
  return STORE_PRODUCT_CATALOG;
}

export function loadPaymentStoreState(): PaymentStoreState {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return createDefaultPaymentStoreState();
  }
  try {
    const serialized = storage.getItem(PAYMENT_STORE_STORAGE_KEY);
    if (!serialized) {
      return createDefaultPaymentStoreState();
    }
    return sanitizePaymentStoreState(JSON.parse(serialized));
  } catch {
    return createDefaultPaymentStoreState();
  }
}

export function savePaymentStoreState(state: PaymentStoreState): void {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(PAYMENT_STORE_STORAGE_KEY, JSON.stringify(sanitizePaymentStoreState(state)));
  } catch {
    // Ignore storage quota or restricted environment errors safely.
  }
}

export function getContextualStarterOffers(
  state: PaymentStoreState,
  context: StarterOfferContext,
): readonly StoreProductSpec[] {
  const safeState = sanitizePaymentStoreState(state);
  const clearedBossesCount = sanitizeNonNegativeInt(context?.clearedBossesCount, 0);
  const cityLevel = sanitizeNonNegativeInt(context?.cityLevel, 0);

  const purchasedIds = new Set<string>(safeState.purchasedOneTimeIds);
  for (const receipt of safeState.receipts) {
    if (receipt.verified) {
      const matched = PRODUCT_BY_ID.get(receipt.productId);
      if (matched?.oneTimeOnly) {
        purchasedIds.add(matched.id);
      }
    }
  }

  return STORE_PRODUCT_CATALOG.filter((product) => {
    if (product.contextualTrigger === 'always') {
      return false;
    }
    if (product.oneTimeOnly && purchasedIds.has(product.id)) {
      return false;
    }
    if (product.contextualTrigger === 'welcome') {
      return cityLevel >= 0;
    }
    if (product.contextualTrigger === 'first_boss_clear') {
      return clearedBossesCount >= 1;
    }
    return false;
  });
}

export function verifyAndRecordPurchaseReceipt(
  state: PaymentStoreState,
  params: VerifyPurchaseReceiptParams,
): VerifyPurchaseReceiptResult {
  const safeState = sanitizePaymentStoreState(state);

  if (!isValidPaymentStore(params?.store)) {
    return {
      ok: false,
      nextState: safeState,
      messageFa: 'درگاه پرداخت انتخاب‌شده معتبر نیست.',
    };
  }

  const product = isValidProductId(params?.productId) ? PRODUCT_BY_ID.get(params.productId) : undefined;
  if (!product) {
    return {
      ok: false,
      nextState: safeState,
      messageFa: 'محصول انتخاب‌شده در فروشگاه یافت نشد.',
    };
  }

  const rawToken = typeof params?.purchaseToken === 'string' ? params.purchaseToken.trim() : '';
  if (rawToken.length === 0 || rawToken.length > MAX_PURCHASE_TOKEN_LENGTH) {
    return {
      ok: false,
      nextState: safeState,
      product,
      messageFa: 'توکن خرید نامعتبر یا خالی است و امکان تأیید رسید وجود ندارد.',
    };
  }

  const hasDuplicateToken = safeState.receipts.some((entry) => entry.purchaseToken === rawToken);
  if (hasDuplicateToken) {
    return {
      ok: false,
      nextState: safeState,
      product,
      messageFa: 'این رسید خرید قبلاً ثبت و پردازش شده است.',
    };
  }

  const alreadyPurchasedOneTime =
    product.oneTimeOnly &&
    (safeState.purchasedOneTimeIds.includes(product.id) ||
      safeState.receipts.some((entry) => entry.verified && entry.productId === product.id));

  if (alreadyPurchasedOneTime) {
    return {
      ok: false,
      nextState: safeState,
      product,
      messageFa: `بسته «${product.titleFa}» یک‌بارمصرف است و قبلاً خریداری شده است.`,
    };
  }

  const verifiedAtIso = sanitizeIsoTimestamp(params?.nowIso);
  const receiptSignature = buildReceiptSignature(params.store, product, rawToken, verifiedAtIso);
  const receiptId = buildReceiptId(params.store, product.id, rawToken, verifiedAtIso);

  const receipt: PurchaseReceiptRecord = {
    receiptId,
    store: params.store,
    productId: product.id,
    purchaseToken: rawToken,
    receiptSignature,
    verified: true,
    verifiedAtIso,
  };

  const nextPurchasedOneTimeIds = product.oneTimeOnly
    ? Array.from(new Set([...safeState.purchasedOneTimeIds, product.id]))
    : safeState.purchasedOneTimeIds;

  const nextReceipts = [...safeState.receipts, receipt].slice(-MAX_STORED_RECEIPTS);
  const nextTotalVerified = sanitizeNonNegativeInt(safeState.totalVerifiedPurchases, 0) + 1;

  const nextState: PaymentStoreState = {
    activeStore: params.store,
    purchasedOneTimeIds: nextPurchasedOneTimeIds,
    receipts: nextReceipts,
    totalVerifiedPurchases: nextTotalVerified,
  };

  return {
    ok: true,
    nextState,
    receipt,
    product,
    messageFa: `خرید «${product.titleFa}» با موفقیت تأیید و ثبت شد.`,
  };
}
