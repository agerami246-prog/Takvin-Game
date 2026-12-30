import type {
  ShopCatalogItem,
  ShopCurrencyMode,
} from './monetizationShopEngine';

export type PaymentGatewayProvider =
  | 'sandbox'
  | 'cafebazaar'
  | 'myket'
  | 'zarinpal';

export type RewardedAdProvider = 'sandbox' | 'tapsell' | 'crazygames';

export interface MonetizationBridgeHost {
  cafebazaar?: {
    purchaseSku: (
      sku: string,
      payload: string,
    ) => Promise<{ ok: boolean; purchaseToken?: string; errorCode?: string }>;
  };
  myket?: {
    purchaseSku: (
      sku: string,
      payload: string,
    ) => Promise<{ ok: boolean; purchaseToken?: string; errorCode?: string }>;
  };
  zarinpal?: {
    startCheckout: (req: {
      sku: string;
      amountToman: number;
      description: string;
      orderId: string;
    }) => Promise<{ ok: boolean; authority?: string; errorCode?: string }>;
  };
  tapsell?: {
    showRewardedAd: (
      zoneId: string,
    ) => Promise<{ completed: boolean; rewardToken?: string; errorCode?: string }>;
  };
  crazygames?: {
    showRewardedAd: () => Promise<{ completed: boolean; errorCode?: string }>;
  };
}

export interface GatewayConfig {
  paymentProvider: PaymentGatewayProvider;
  adProvider: RewardedAdProvider;
  tapsellZoneId: string;
  sandboxDelayMs: number;
}

export type GatewayTransactionMode =
  | 'iap'
  | 'web_checkout'
  | 'rewarded_ad'
  | 'in_game_currency'
  | 'sandbox';

export type GatewayTransactionErrorCode =
  | 'bridge_unavailable'
  | 'user_cancelled'
  | 'ad_not_completed'
  | 'invalid_item'
  | 'gateway_error';

export interface GatewayTransactionResult {
  ok: boolean;
  provider: PaymentGatewayProvider | RewardedAdProvider;
  transactionId: string;
  sku: string;
  mode: GatewayTransactionMode;
  errorCode?: GatewayTransactionErrorCode;
}

const DEFAULT_TAPSELL_ZONE_ID = 'takvin_rewarded_default';

const VALID_CURRENCY_MODES: readonly ShopCurrencyMode[] = [
  'free_ad',
  'diamonds',
  'real_money',
];

const VALID_PAYMENT_PROVIDERS: readonly PaymentGatewayProvider[] = [
  'sandbox',
  'cafebazaar',
  'myket',
  'zarinpal',
];

const VALID_AD_PROVIDERS: readonly RewardedAdProvider[] = [
  'sandbox',
  'tapsell',
  'crazygames',
];

function sanitizeIdentifier(raw: unknown, fallback = 'unknown_item'): string {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return normalized.length > 0 ? normalized : fallback;
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.floor(Object.is(value, -0) ? 0 : value);
}

function sanitizePositiveInt(value: unknown, fallback = 1): number {
  const safe = sanitizeNonNegativeInt(value, fallback);
  return safe >= 1 ? safe : fallback;
}

function sanitizeNonEmptyString(value: unknown, fallback: string): string {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function normalizePaymentProvider(
  provider: unknown,
): PaymentGatewayProvider {
  if (
    typeof provider === 'string' &&
    VALID_PAYMENT_PROVIDERS.includes(provider as PaymentGatewayProvider)
  ) {
    return provider as PaymentGatewayProvider;
  }
  return 'sandbox';
}

function normalizeAdProvider(provider: unknown): RewardedAdProvider {
  if (
    typeof provider === 'string' &&
    VALID_AD_PROVIDERS.includes(provider as RewardedAdProvider)
  ) {
    return provider as RewardedAdProvider;
  }
  return 'sandbox';
}

function normalizeGatewayConfig(
  config: GatewayConfig | null | undefined,
): GatewayConfig {
  return {
    paymentProvider: normalizePaymentProvider(config?.paymentProvider),
    adProvider: normalizeAdProvider(config?.adProvider),
    tapsellZoneId: sanitizeNonEmptyString(
      config?.tapsellZoneId,
      DEFAULT_TAPSELL_ZONE_ID,
    ),
    sandboxDelayMs: sanitizeNonNegativeInt(config?.sandboxDelayMs, 0),
  };
}

function mapPaymentErrorCode(
  rawErrorCode: unknown,
): GatewayTransactionErrorCode {
  if (rawErrorCode === 'gateway_error') return 'gateway_error';
  if (rawErrorCode === 'bridge_unavailable') return 'bridge_unavailable';
  if (rawErrorCode === 'invalid_item') return 'invalid_item';
  return 'user_cancelled';
}

function mapAdErrorCode(rawErrorCode: unknown): GatewayTransactionErrorCode {
  if (rawErrorCode === 'gateway_error') return 'gateway_error';
  if (rawErrorCode === 'bridge_unavailable') return 'bridge_unavailable';
  return 'ad_not_completed';
}

export function resolveStoreSku(
  itemId: string,
  provider: PaymentGatewayProvider,
): string {
  const safeId = sanitizeIdentifier(itemId, 'unknown_item');
  const safeProvider = normalizePaymentProvider(provider);

  if (safeProvider === 'cafebazaar' || safeProvider === 'myket') {
    return `takvin_iap_${safeId}`;
  }
  if (safeProvider === 'zarinpal') {
    return `takvin_web_${safeId}`;
  }
  return `sandbox_${safeId}`;
}

export function detectActiveGatewayConfig(
  host?: MonetizationBridgeHost | null,
): GatewayConfig {
  let paymentProvider: PaymentGatewayProvider = 'sandbox';
  if (typeof host?.cafebazaar?.purchaseSku === 'function') {
    paymentProvider = 'cafebazaar';
  } else if (typeof host?.myket?.purchaseSku === 'function') {
    paymentProvider = 'myket';
  } else if (typeof host?.zarinpal?.startCheckout === 'function') {
    paymentProvider = 'zarinpal';
  }

  let adProvider: RewardedAdProvider = 'sandbox';
  if (typeof host?.tapsell?.showRewardedAd === 'function') {
    adProvider = 'tapsell';
  } else if (typeof host?.crazygames?.showRewardedAd === 'function') {
    adProvider = 'crazygames';
  }

  return {
    paymentProvider,
    adProvider,
    tapsellZoneId: DEFAULT_TAPSELL_ZONE_ID,
    sandboxDelayMs: 0,
  };
}

export function buildDeterministicOrderId(
  itemId: string,
  nowMs: number,
  sequence = 1,
): string {
  const safeId = sanitizeIdentifier(itemId, 'item');
  const safeNow = sanitizeNonNegativeInt(nowMs, 0);
  const safeSequence = sanitizePositiveInt(sequence, 1);
  return `ord_${safeId}_${safeNow}_${safeSequence}`;
}

export function getGatewayStatusLabel(
  config: GatewayConfig,
  language: 'fa' | 'en',
): string {
  const safeConfig = normalizeGatewayConfig(config);
  const isEnglish = language === 'en';

  if (
    safeConfig.paymentProvider === 'sandbox' &&
    safeConfig.adProvider === 'sandbox'
  ) {
    return isEnglish ? 'Shop Sandbox' : 'حالت آزمایشی فروشگاه';
  }

  const paymentLabelsFa: Record<PaymentGatewayProvider, string> = {
    sandbox: 'آزمایشی',
    cafebazaar: 'کافه‌بازار',
    myket: 'مایکت',
    zarinpal: 'زرین‌پال',
  };
  const paymentLabelsEn: Record<PaymentGatewayProvider, string> = {
    sandbox: 'Sandbox',
    cafebazaar: 'CafeBazaar',
    myket: 'Myket',
    zarinpal: 'ZarinPal',
  };

  const adLabelsFa: Record<RewardedAdProvider, string> = {
    sandbox: 'آزمایشی',
    tapsell: 'تپسل',
    crazygames: 'کریزی‌گیمز',
  };
  const adLabelsEn: Record<RewardedAdProvider, string> = {
    sandbox: 'Sandbox',
    tapsell: 'Tapsell',
    crazygames: 'CrazyGames',
  };

  const paymentText = isEnglish
    ? paymentLabelsEn[safeConfig.paymentProvider]
    : paymentLabelsFa[safeConfig.paymentProvider];
  const adText = isEnglish
    ? adLabelsEn[safeConfig.adProvider]
    : adLabelsFa[safeConfig.adProvider];

  return `${paymentText} + ${adText}`;
}

export async function executeMonetizationRequest(input: {
  item: ShopCatalogItem;
  config: GatewayConfig;
  host?: MonetizationBridgeHost | null;
  nowMs: number;
  sequence?: number;
}): Promise<GatewayTransactionResult> {
  const safeConfig = normalizeGatewayConfig(input?.config);
  const item = input?.item;

  if (
    !item ||
    typeof item.id !== 'string' ||
    item.id.trim().length === 0 ||
    !VALID_CURRENCY_MODES.includes(item.currencyMode)
  ) {
    return {
      ok: false,
      provider: safeConfig.paymentProvider,
      transactionId: '',
      sku: '',
      mode: 'sandbox',
      errorCode: 'invalid_item',
    };
  }

  const safeNow = sanitizeNonNegativeInt(input.nowMs, 0);
  const orderId = buildDeterministicOrderId(item.id, safeNow, input.sequence);

  // 1. In-game Diamond Currency Purchase
  if (item.currencyMode === 'diamonds') {
    return {
      ok: true,
      provider: 'sandbox',
      transactionId: `gem_${orderId}`,
      sku: resolveStoreSku(item.id, 'sandbox'),
      mode: 'in_game_currency',
    };
  }

  // 2. Rewarded Video Ad
  if (item.currencyMode === 'free_ad') {
    const adProvider = safeConfig.adProvider;
    const sku = resolveStoreSku(item.id, 'sandbox');

    if (adProvider === 'sandbox') {
      return {
        ok: true,
        provider: 'sandbox',
        transactionId: `ad_sbx_${orderId}`,
        sku,
        mode: 'sandbox',
      };
    }

    if (adProvider === 'tapsell') {
      const showRewardedAd = input.host?.tapsell?.showRewardedAd;
      if (typeof showRewardedAd !== 'function') {
        return {
          ok: false,
          provider: 'tapsell',
          transactionId: '',
          sku,
          mode: 'rewarded_ad',
          errorCode: 'bridge_unavailable',
        };
      }

      try {
        const res = await showRewardedAd(safeConfig.tapsellZoneId);
        if (!res || !res.completed) {
          return {
            ok: false,
            provider: 'tapsell',
            transactionId: '',
            sku,
            mode: 'rewarded_ad',
            errorCode: mapAdErrorCode(res?.errorCode),
          };
        }
        return {
          ok: true,
          provider: 'tapsell',
          transactionId: sanitizeNonEmptyString(
            res.rewardToken,
            `tapsell_${orderId}`,
          ),
          sku,
          mode: 'rewarded_ad',
        };
      } catch {
        return {
          ok: false,
          provider: 'tapsell',
          transactionId: '',
          sku,
          mode: 'rewarded_ad',
          errorCode: 'gateway_error',
        };
      }
    }

    // CrazyGames rewarded ad
    const showCgAd = input.host?.crazygames?.showRewardedAd;
    if (typeof showCgAd !== 'function') {
      return {
        ok: false,
        provider: 'crazygames',
        transactionId: '',
        sku,
        mode: 'rewarded_ad',
        errorCode: 'bridge_unavailable',
      };
    }

    try {
      const res = await showCgAd();
      if (!res || !res.completed) {
        return {
          ok: false,
          provider: 'crazygames',
          transactionId: '',
          sku,
          mode: 'rewarded_ad',
          errorCode: mapAdErrorCode(res?.errorCode),
        };
      }
      return {
        ok: true,
        provider: 'crazygames',
        transactionId: `cg_${orderId}`,
        sku,
        mode: 'rewarded_ad',
      };
    } catch {
      return {
        ok: false,
        provider: 'crazygames',
        transactionId: '',
        sku,
        mode: 'rewarded_ad',
        errorCode: 'gateway_error',
      };
    }
  }

  // 3. Real-money IAP / Web Checkout
  const paymentProvider = safeConfig.paymentProvider;
  const sku = resolveStoreSku(item.id, paymentProvider);

  if (
    typeof item.priceToman !== 'number' ||
    !Number.isFinite(item.priceToman) ||
    item.priceToman < 0
  ) {
    return {
      ok: false,
      provider: paymentProvider,
      transactionId: '',
      sku,
      mode: paymentProvider === 'zarinpal' ? 'web_checkout' : 'iap',
      errorCode: 'invalid_item',
    };
  }

  if (paymentProvider === 'sandbox') {
    return {
      ok: true,
      provider: 'sandbox',
      transactionId: `pay_sbx_${orderId}`,
      sku,
      mode: 'sandbox',
    };
  }

  if (paymentProvider === 'cafebazaar' || paymentProvider === 'myket') {
    const bridge =
      paymentProvider === 'cafebazaar'
        ? input.host?.cafebazaar
        : input.host?.myket;
    if (typeof bridge?.purchaseSku !== 'function') {
      return {
        ok: false,
        provider: paymentProvider,
        transactionId: '',
        sku,
        mode: 'iap',
        errorCode: 'bridge_unavailable',
      };
    }

    const payload = JSON.stringify({
      orderId,
      itemId: item.id.trim(),
      nowMs: safeNow,
    });

    try {
      const res = await bridge.purchaseSku(sku, payload);
      if (!res || !res.ok) {
        return {
          ok: false,
          provider: paymentProvider,
          transactionId: '',
          sku,
          mode: 'iap',
          errorCode: mapPaymentErrorCode(res?.errorCode),
        };
      }
      return {
        ok: true,
        provider: paymentProvider,
        transactionId: sanitizeNonEmptyString(
          res.purchaseToken,
          `${paymentProvider}_${orderId}`,
        ),
        sku,
        mode: 'iap',
      };
    } catch {
      return {
        ok: false,
        provider: paymentProvider,
        transactionId: '',
        sku,
        mode: 'iap',
        errorCode: 'gateway_error',
      };
    }
  }

  // ZarinPal web checkout
  const startCheckout = input.host?.zarinpal?.startCheckout;
  if (typeof startCheckout !== 'function') {
    return {
      ok: false,
      provider: 'zarinpal',
      transactionId: '',
      sku,
      mode: 'web_checkout',
      errorCode: 'bridge_unavailable',
    };
  }

  const amountToman = sanitizeNonNegativeInt(item.priceToman, 0);
  const description = sanitizeNonEmptyString(
    item.titleFa || item.titleEn,
    item.id,
  );

  try {
    const res = await startCheckout({
      sku,
      amountToman,
      description,
      orderId,
    });
    if (!res || !res.ok) {
      return {
        ok: false,
        provider: 'zarinpal',
        transactionId: '',
        sku,
        mode: 'web_checkout',
        errorCode: mapPaymentErrorCode(res?.errorCode),
      };
    }
    return {
      ok: true,
      provider: 'zarinpal',
      transactionId: sanitizeNonEmptyString(res.authority, `zp_${orderId}`),
      sku,
      mode: 'web_checkout',
    };
  } catch {
    return {
      ok: false,
      provider: 'zarinpal',
      transactionId: '',
      sku,
      mode: 'web_checkout',
      errorCode: 'gateway_error',
    };
  }
}
