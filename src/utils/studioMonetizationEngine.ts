export type StorefrontId = 'cafebazaar' | 'myket' | 'google_play';
export type AdNetworkId = 'tapsell' | 'adivery' | 'admob';
export type RewardedAdPlacement =
  | 'battle_energy'
  | 'expedition_boost'
  | 'stardust_drop';
export type AbPricingVariant = 'A' | 'B';
export type UaChannelId =
  | 'vertical_trailer_9_16'
  | 'store_aso_polish'
  | 'creator_spotlight';

export interface StorefrontSpec {
  id: StorefrontId;
  nameFa: string;
  nameEn: string;
  regionFa: string;
  regionEn: string;
  currencyCode: 'IRT' | 'USD';
  currencySymbol: string;
}

export interface IapPackageSpec {
  id: string;
  nameFa: string;
  nameEn: string;
  priceIrt: number;
  priceUsd: number;
  stardustGrant: number;
  isSubscription?: boolean;
}

export interface AdNetworkSpec {
  id: AdNetworkId;
  nameFa: string;
  nameEn: string;
  region: 'iran' | 'global';
  eCpmUsd: number;
}

export interface StudioMonetizationLog {
  id: string;
  titleFa: string;
  titleEn: string;
  year: number;
}

export interface StudioMonetizationState {
  activeStorefront: StorefrontId;
  activeAdNetwork: AdNetworkId;
  seniorArchitectSubActive: boolean;
  subMonthsActive: number;
  dailyRewardedAdsWatched: number;
  maxDailyRewardedAds: number;
  totalRewardedAdsWatched: number;
  abPricingVariant: AbPricingVariant;
  seasonalSaleActive: boolean;
  seasonalSaleDiscountPercent: number;
  asoOptimizationScore: number;
  verticalTrailersPublished: number;
  referralCode: string;
  referralsRedeemed: number;
  activeUsersCount: number;
  payingUsersCount: number;
  totalRevenueUsd: number;
  retentionD1Percent: number;
  retentionD7Percent: number;
  retentionD30Percent: number;
  recentLogs: StudioMonetizationLog[];
}

export interface StudioKpiSummary {
  conversionRatePercent: number;
  arpuUsd: number;
  arppuUsd: number;
  estimatedMonthlyRunRateUsd: number;
  growthStageFa: string;
  growthStageEn: string;
  forcedAdsCount: 0;
}

export interface EffectivePackagePrice {
  amount: number;
  currencyCode: 'IRT' | 'USD';
  currencySymbol: string;
  discounted: boolean;
}

export interface SelectStorefrontResult {
  success: boolean;
  updatedState: StudioMonetizationState;
  store: StorefrontSpec | null;
}

export interface SelectAdNetworkResult {
  success: boolean;
  updatedState: StudioMonetizationState;
  network: AdNetworkSpec | null;
}

export interface PurchaseIapResult {
  success: boolean;
  updatedState: StudioMonetizationState;
  stardustGranted: number;
  subscriptionActivated: boolean;
  revenueUsd: number;
  reasonFa: string;
  reasonEn: string;
}

export interface WatchRewardedAdResult {
  success: boolean;
  updatedState: StudioMonetizationState;
  rewardEnergy: number;
  rewardMaterials: number;
  rewardStardust: number;
  reasonFa: string;
  reasonEn: string;
}

export interface ToggleSeasonalSaleResult {
  updatedState: StudioMonetizationState;
  seasonalSaleActive: boolean;
}

export interface LaunchUaCampaignResult {
  success: boolean;
  updatedState: StudioMonetizationState;
  updatedGold: number;
  newUsersAcquired: number;
  reasonFa: string;
  reasonEn: string;
}

export interface RedeemReferralResult {
  success: boolean;
  updatedState: StudioMonetizationState;
  rewardGold: number;
  rewardEnergy: number;
  rewardStardust: number;
  reasonFa: string;
  reasonEn: string;
}

export interface StudioMonetizationTickResult {
  updatedState: StudioMonetizationState;
  organicUsersAdded: number;
  recurringRevenueUsd: number;
  summary: StudioKpiSummary;
}

export const MAX_RECENT_LOGS = 10;
export const DEFAULT_MAX_DAILY_REWARDED_ADS = 5;
export const SEASONAL_SALE_DISCOUNT_PERCENT = 25;
export const VARIANT_B_DISCOUNT_MULTIPLIER = 0.9;
export const UA_CAMPAIGN_GOLD_COST = 60;

export const MARKET_STORES: StorefrontSpec[] = [
  {
    id: 'cafebazaar',
    nameFa: 'کافه‌بازار',
    nameEn: 'CafeBazaar',
    regionFa: 'ایران (تومان)',
    regionEn: 'Iran (IRT)',
    currencyCode: 'IRT',
    currencySymbol: 'تومان',
  },
  {
    id: 'myket',
    nameFa: 'مایکت',
    nameEn: 'Myket',
    regionFa: 'ایران (تومان)',
    regionEn: 'Iran (IRT)',
    currencyCode: 'IRT',
    currencySymbol: 'تومان',
  },
  {
    id: 'google_play',
    nameFa: 'گوگل‌پلی',
    nameEn: 'Google Play',
    regionFa: 'جهانی (دلار)',
    regionEn: 'Global (USD)',
    currencyCode: 'USD',
    currencySymbol: '$',
  },
];

export const AD_NETWORKS: AdNetworkSpec[] = [
  {
    id: 'tapsell',
    nameFa: 'تپسل',
    nameEn: 'Tapsell',
    region: 'iran',
    eCpmUsd: 4.5,
  },
  {
    id: 'adivery',
    nameFa: 'ادوری',
    nameEn: 'Adivery',
    region: 'iran',
    eCpmUsd: 4.0,
  },
  {
    id: 'admob',
    nameFa: 'ادماوب',
    nameEn: 'AdMob',
    region: 'global',
    eCpmUsd: 12.0,
  },
];

export const IAP_PACKAGES: IapPackageSpec[] = [
  {
    id: 'senior_architect_monthly',
    nameFa: 'اشتراک ماهانه معمار ارشد',
    nameEn: 'Senior Architect Monthly Pass',
    priceIrt: 199000,
    priceUsd: 4.99,
    stardustGrant: 300,
    isSubscription: true,
  },
  {
    id: 'stardust_starter',
    nameFa: 'بسته آغازین غبار ستاره‌ای',
    nameEn: 'Stardust Starter Pack',
    priceIrt: 79000,
    priceUsd: 1.99,
    stardustGrant: 120,
  },
  {
    id: 'stardust_cosmos',
    nameFa: 'خزانه کیهانی غبار ستاره‌ای',
    nameEn: 'Cosmic Stardust Vault',
    priceIrt: 299000,
    priceUsd: 7.99,
    stardustGrant: 600,
  },
  {
    id: 'founders_cosmetic_bundle',
    nameFa: 'بسته تزئینی بنیان‌گذاران',
    nameEn: 'Founders Cosmetic Bundle',
    priceIrt: 399000,
    priceUsd: 9.99,
    stardustGrant: 850,
  },
];

const REFERRAL_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function sanitizeFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  const safe = sanitizeFinite(value, min);
  return Math.max(min, Math.min(max, safe));
}

function roundTo(value: number, decimals: number): number {
  const safe = sanitizeFinite(value, 0);
  const factor = 10 ** decimals;
  const rounded = Math.round((safe + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function sanitizeYear(year: number): number {
  return Math.max(0, Math.floor(sanitizeFinite(year, 1)));
}

function sanitizeSeed(seed: number): number {
  return Math.abs(Math.floor(sanitizeFinite(seed, 41)));
}

function deterministicMix(seed: number, salt: number): number {
  let h = (sanitizeSeed(seed) ^ Math.imul(salt | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function deterministicInt(
  seed: number,
  salt: number,
  minInclusive: number,
  maxInclusive: number,
): number {
  const span = Math.max(1, maxInclusive - minInclusive + 1);
  return minInclusive + (deterministicMix(seed, salt) % span);
}

function generateDeterministicReferralCode(seed: number): string {
  const safeSeed = sanitizeSeed(seed);
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    const idx = deterministicMix(safeSeed, 101 + i * 37) % REFERRAL_ALPHABET.length;
    suffix += REFERRAL_ALPHABET[idx];
  }
  return `TKV-REF-${suffix}`;
}

function findStorefront(id: unknown): StorefrontSpec | undefined {
  return MARKET_STORES.find((store) => store.id === id);
}

function findAdNetwork(id: unknown): AdNetworkSpec | undefined {
  return AD_NETWORKS.find((network) => network.id === id);
}

function findIapPackage(id: unknown): IapPackageSpec | undefined {
  return IAP_PACKAGES.find((pkg) => pkg.id === id);
}

function prependLog(
  logs: StudioMonetizationLog[],
  entry: StudioMonetizationLog,
): StudioMonetizationLog[] {
  const existing = Array.isArray(logs) ? logs : [];
  return [entry, ...existing].slice(0, MAX_RECENT_LOGS);
}

function sanitizeState(state: StudioMonetizationState): StudioMonetizationState {
  const store = findStorefront(state?.activeStorefront) ?? MARKET_STORES[0];
  const network = findAdNetwork(state?.activeAdNetwork) ?? AD_NETWORKS[0];
  const maxDailyRewardedAds = Math.max(
    1,
    Math.floor(sanitizeFinite(state?.maxDailyRewardedAds, DEFAULT_MAX_DAILY_REWARDED_ADS)),
  );
  const dailyRewardedAdsWatched = clamp(
    Math.floor(sanitizeFinite(state?.dailyRewardedAdsWatched, 0)),
    0,
    maxDailyRewardedAds,
  );
  const totalRewardedAdsWatched = Math.max(
    dailyRewardedAdsWatched,
    Math.floor(sanitizeFinite(state?.totalRewardedAdsWatched, 0)),
  );
  const activeUsersCount = Math.max(
    1,
    Math.floor(sanitizeFinite(state?.activeUsersCount, 1)),
  );
  const payingUsersCount = clamp(
    Math.floor(sanitizeFinite(state?.payingUsersCount, 0)),
    0,
    activeUsersCount,
  );
  const seasonalSaleActive = Boolean(state?.seasonalSaleActive);
  const rawDiscount = sanitizeFinite(
    state?.seasonalSaleDiscountPercent,
    seasonalSaleActive ? SEASONAL_SALE_DISCOUNT_PERCENT : 0,
  );
  const seasonalSaleDiscountPercent = seasonalSaleActive
    ? clamp(Math.round(rawDiscount > 0 ? rawDiscount : SEASONAL_SALE_DISCOUNT_PERCENT), 0, 90)
    : 0;
  const referralCode =
    typeof state?.referralCode === 'string' && state.referralCode.trim().length >= 4
      ? state.referralCode.trim().toUpperCase()
      : generateDeterministicReferralCode(41);

  return {
    activeStorefront: store.id,
    activeAdNetwork: network.id,
    seniorArchitectSubActive: Boolean(state?.seniorArchitectSubActive),
    subMonthsActive: Math.max(0, Math.floor(sanitizeFinite(state?.subMonthsActive, 0))),
    dailyRewardedAdsWatched,
    maxDailyRewardedAds,
    totalRewardedAdsWatched,
    abPricingVariant: state?.abPricingVariant === 'B' ? 'B' : 'A',
    seasonalSaleActive,
    seasonalSaleDiscountPercent,
    asoOptimizationScore: clamp(
      Math.round(sanitizeFinite(state?.asoOptimizationScore, 55)),
      0,
      100,
    ),
    verticalTrailersPublished: Math.max(
      0,
      Math.floor(sanitizeFinite(state?.verticalTrailersPublished, 0)),
    ),
    referralCode,
    referralsRedeemed: Math.max(
      0,
      Math.floor(sanitizeFinite(state?.referralsRedeemed, 0)),
    ),
    activeUsersCount,
    payingUsersCount,
    totalRevenueUsd: Math.max(0, roundTo(sanitizeFinite(state?.totalRevenueUsd, 0), 4)),
    retentionD1Percent: clamp(roundTo(sanitizeFinite(state?.retentionD1Percent, 0), 1), 0, 100),
    retentionD7Percent: clamp(roundTo(sanitizeFinite(state?.retentionD7Percent, 0), 1), 0, 100),
    retentionD30Percent: clamp(roundTo(sanitizeFinite(state?.retentionD30Percent, 0), 1), 0, 100),
    recentLogs: Array.isArray(state?.recentLogs)
      ? state.recentLogs.slice(0, MAX_RECENT_LOGS)
      : [],
  };
}

export function createInitialStudioMonetizationState(
  seed = 41,
): StudioMonetizationState {
  return {
    activeStorefront: 'cafebazaar',
    activeAdNetwork: 'tapsell',
    seniorArchitectSubActive: false,
    subMonthsActive: 0,
    dailyRewardedAdsWatched: 0,
    maxDailyRewardedAds: DEFAULT_MAX_DAILY_REWARDED_ADS,
    totalRewardedAdsWatched: 0,
    abPricingVariant: 'A',
    seasonalSaleActive: false,
    seasonalSaleDiscountPercent: 0,
    asoOptimizationScore: 55,
    verticalTrailersPublished: 0,
    referralCode: generateDeterministicReferralCode(seed),
    referralsRedeemed: 0,
    activeUsersCount: 250,
    payingUsersCount: 12,
    totalRevenueUsd: 96,
    retentionD1Percent: 44,
    retentionD7Percent: 21,
    retentionD30Percent: 10,
    recentLogs: [],
  };
}

export function getEffectivePackagePrice(
  pkg: IapPackageSpec,
  state: Pick<
    StudioMonetizationState,
    | 'activeStorefront'
    | 'abPricingVariant'
    | 'seasonalSaleActive'
    | 'seasonalSaleDiscountPercent'
  >,
): EffectivePackagePrice {
  const store = findStorefront(state?.activeStorefront) ?? MARKET_STORES[0];
  const baseAmount =
    store.currencyCode === 'USD'
      ? Math.max(0, sanitizeFinite(pkg?.priceUsd, 0))
      : Math.max(0, sanitizeFinite(pkg?.priceIrt, 0));

  const isVariantB = state?.abPricingVariant === 'B';
  const variantMultiplier = isVariantB ? VARIANT_B_DISCOUNT_MULTIPLIER : 1;

  const saleActive = Boolean(state?.seasonalSaleActive);
  const rawSaleDiscount = sanitizeFinite(
    state?.seasonalSaleDiscountPercent,
    saleActive ? SEASONAL_SALE_DISCOUNT_PERCENT : 0,
  );
  const effectiveSalePercent = saleActive
    ? clamp(rawSaleDiscount > 0 ? rawSaleDiscount : SEASONAL_SALE_DISCOUNT_PERCENT, 0, 90)
    : 0;
  const saleMultiplier = 1 - effectiveSalePercent / 100;

  const rawPrice = baseAmount * variantMultiplier * saleMultiplier;
  const amount =
    store.currencyCode === 'USD'
      ? Math.max(0, roundTo(rawPrice, 2))
      : Math.max(0, Math.round(rawPrice));

  return {
    amount,
    currencyCode: store.currencyCode,
    currencySymbol: store.currencySymbol,
    discounted: isVariantB || (saleActive && effectiveSalePercent > 0),
  };
}

export function selectStorefront(
  state: StudioMonetizationState,
  storefrontId: StorefrontId,
): SelectStorefrontResult {
  const safeState = sanitizeState(state);
  const store = findStorefront(storefrontId);
  if (!store) {
    return {
      success: false,
      updatedState: safeState,
      store: null,
    };
  }
  return {
    success: true,
    updatedState: {
      ...safeState,
      activeStorefront: store.id,
    },
    store,
  };
}

export function selectAdNetwork(
  state: StudioMonetizationState,
  networkId: AdNetworkId,
): SelectAdNetworkResult {
  const safeState = sanitizeState(state);
  const network = findAdNetwork(networkId);
  if (!network) {
    return {
      success: false,
      updatedState: safeState,
      network: null,
    };
  }
  return {
    success: true,
    updatedState: {
      ...safeState,
      activeAdNetwork: network.id,
    },
    network,
  };
}

export function purchaseIapPackage(
  state: StudioMonetizationState,
  packageId: string,
  currentYear: number,
): PurchaseIapResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizeYear(currentYear);
  const pkg = findIapPackage(packageId);

  if (!pkg) {
    return {
      success: false,
      updatedState: safeState,
      stardustGranted: 0,
      subscriptionActivated: false,
      revenueUsd: 0,
      reasonFa: 'بسته خرید درون‌برنامه‌ای معتبر نیست.',
      reasonEn: 'Invalid in-app purchase package.',
    };
  }

  const usdEffective = getEffectivePackagePrice(pkg, {
    activeStorefront: 'google_play',
    abPricingVariant: safeState.abPricingVariant,
    seasonalSaleActive: safeState.seasonalSaleActive,
    seasonalSaleDiscountPercent: safeState.seasonalSaleDiscountPercent,
  });
  const revenueUsd = usdEffective.amount;
  const subscriptionActivated = Boolean(pkg.isSubscription);
  const nextSubMonths = subscriptionActivated
    ? safeState.subMonthsActive + 1
    : safeState.subMonthsActive;
  const nextPayingUsers = Math.min(
    safeState.activeUsersCount,
    safeState.payingUsersCount + 1,
  );
  const nextRevenue = roundTo(safeState.totalRevenueUsd + revenueUsd, 4);
  const nextD30 = clamp(roundTo(safeState.retentionD30Percent + 1, 1), 0, 100);

  const store = findStorefront(safeState.activeStorefront) ?? MARKET_STORES[0];
  const logEntry: StudioMonetizationLog = {
    id: `iap-${pkg.id}-${safeYear}-${safeState.payingUsersCount + 1}-${nextSubMonths}`,
    titleFa: `خرید ${pkg.nameFa} از ${store.nameFa}`,
    titleEn: `Purchased ${pkg.nameEn} via ${store.nameEn}`,
    year: safeYear,
  };

  const updatedState: StudioMonetizationState = {
    ...safeState,
    seniorArchitectSubActive:
      subscriptionActivated || safeState.seniorArchitectSubActive,
    subMonthsActive: nextSubMonths,
    payingUsersCount: nextPayingUsers,
    totalRevenueUsd: nextRevenue,
    retentionD30Percent: nextD30,
    recentLogs: prependLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    stardustGranted: pkg.stardustGrant,
    subscriptionActivated,
    revenueUsd,
    reasonFa: subscriptionActivated
      ? 'اشتراک ماهانه معمار ارشد فعال شد و پاداش غبار ستاره‌ای واریز گردید.'
      : `بسته «${pkg.nameFa}» با موفقیت خریداری شد.`,
    reasonEn: subscriptionActivated
      ? 'Senior Architect Monthly Pass activated and Stardust credited.'
      : `Successfully purchased "${pkg.nameEn}".`,
  };
}

export function watchRewardedAd(
  state: StudioMonetizationState,
  placement: RewardedAdPlacement,
  currentYear: number,
): WatchRewardedAdResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizeYear(currentYear);

  const placementRewards: Record<
    RewardedAdPlacement,
    {
      energy: number;
      materials: number;
      stardust: number;
      labelFa: string;
      labelEn: string;
    }
  > = {
    battle_energy: {
      energy: 45,
      materials: 0,
      stardust: 0,
      labelFa: 'انرژی نبرد (+۴۵ انرژی)',
      labelEn: 'Battle Energy (+45 Energy)',
    },
    expedition_boost: {
      energy: 25,
      materials: 40,
      stardust: 0,
      labelFa: 'تسریع اکتشاف (+۴۰ مصالح، +۲۵ انرژی)',
      labelEn: 'Expedition Boost (+40 Materials, +25 Energy)',
    },
    stardust_drop: {
      energy: 0,
      materials: 0,
      stardust: 35,
      labelFa: 'بارش غبار ستاره‌ای (+۳۵ غبار ستاره‌ای)',
      labelEn: 'Stardust Drop (+35 Stardust)',
    },
  };

  const spec = placementRewards[placement];
  if (!spec) {
    return {
      success: false,
      updatedState: safeState,
      rewardEnergy: 0,
      rewardMaterials: 0,
      rewardStardust: 0,
      reasonFa: 'جایگاه تبلیغ جایزه‌دار نامعتبر است.',
      reasonEn: 'Invalid rewarded ad placement.',
    };
  }

  if (safeState.dailyRewardedAdsWatched >= safeState.maxDailyRewardedAds) {
    return {
      success: false,
      updatedState: safeState,
      rewardEnergy: 0,
      rewardMaterials: 0,
      rewardStardust: 0,
      reasonFa: 'سقف روزانه تبلیغات اختیاری تکمیل شده است (تبلیغ اجباری هرگز نمایش داده نمی‌شود).',
      reasonEn: 'Daily optional rewarded ad cap reached (zero forced ads enforced).',
    };
  }

  const network = findAdNetwork(safeState.activeAdNetwork) ?? AD_NETWORKS[0];
  const adMicroRevenueUsd = roundTo(network.eCpmUsd / 1000, 4);
  const nextDaily = safeState.dailyRewardedAdsWatched + 1;
  const nextTotal = safeState.totalRewardedAdsWatched + 1;

  const logEntry: StudioMonetizationLog = {
    id: `ad-${placement}-${safeYear}-${nextTotal}`,
    titleFa: `تبلیغ اختیاری ${network.nameFa}: ${spec.labelFa}`,
    titleEn: `Opt-in ${network.nameEn} ad: ${spec.labelEn}`,
    year: safeYear,
  };

  const updatedState: StudioMonetizationState = {
    ...safeState,
    dailyRewardedAdsWatched: nextDaily,
    totalRewardedAdsWatched: nextTotal,
    totalRevenueUsd: roundTo(safeState.totalRevenueUsd + adMicroRevenueUsd, 4),
    recentLogs: prependLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    rewardEnergy: spec.energy,
    rewardMaterials: spec.materials,
    rewardStardust: spec.stardust,
    reasonFa: `پاداش تبلیغ اختیاری ${network.nameFa} دریافت شد: ${spec.labelFa}.`,
    reasonEn: `Opt-in ${network.nameEn} reward claimed: ${spec.labelEn}.`,
  };
}

export function setPricingAbVariant(
  state: StudioMonetizationState,
  variant: AbPricingVariant,
): StudioMonetizationState {
  const safeState = sanitizeState(state);
  const nextVariant: AbPricingVariant = variant === 'B' ? 'B' : 'A';
  return {
    ...safeState,
    abPricingVariant: nextVariant,
  };
}

export function toggleSeasonalLiveOpsSale(
  state: StudioMonetizationState,
  currentYear: number,
): ToggleSeasonalSaleResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizeYear(currentYear);
  const seasonalSaleActive = !safeState.seasonalSaleActive;
  const seasonalSaleDiscountPercent = seasonalSaleActive
    ? SEASONAL_SALE_DISCOUNT_PERCENT
    : 0;

  const logEntry: StudioMonetizationLog = {
    id: `sale-${seasonalSaleActive ? 'on' : 'off'}-${safeYear}-${safeState.recentLogs.length}`,
    titleFa: seasonalSaleActive
      ? 'رویداد تخفیف فصلی ۲۵٪ فعال شد'
      : 'رویداد تخفیف فصلی غیرفعال شد',
    titleEn: seasonalSaleActive
      ? '25% Seasonal LiveOps Sale activated'
      : 'Seasonal LiveOps Sale ended',
    year: safeYear,
  };

  const updatedState: StudioMonetizationState = {
    ...safeState,
    seasonalSaleActive,
    seasonalSaleDiscountPercent,
    recentLogs: prependLog(safeState.recentLogs, logEntry),
  };

  return {
    updatedState,
    seasonalSaleActive,
  };
}

export function launchUaCampaign(
  state: StudioMonetizationState,
  channel: UaChannelId,
  resources: { gold: number },
  currentYear: number,
  seed: number,
): LaunchUaCampaignResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizeYear(currentYear);
  const safeSeed = sanitizeSeed(seed);
  const safeGold = Math.max(0, sanitizeFinite(resources?.gold, 0));

  const channelSpecs: Record<
    UaChannelId,
    {
      baseUsers: number;
      asoBoost: number;
      d1Boost: number;
      d7Boost: number;
      salt: number;
      nameFa: string;
      nameEn: string;
    }
  > = {
    vertical_trailer_9_16: {
      baseUsers: 28,
      asoBoost: 3,
      d1Boost: 1,
      d7Boost: 0.8,
      salt: 19,
      nameFa: 'تریلر عمودی ۹:۱۶',
      nameEn: '9:16 Vertical Trailer',
    },
    store_aso_polish: {
      baseUsers: 18,
      asoBoost: 8,
      d1Boost: 1.5,
      d7Boost: 1,
      salt: 37,
      nameFa: 'بهینه‌سازی صفحه فروشگاه (ASO)',
      nameEn: 'Store Listing ASO Polish',
    },
    creator_spotlight: {
      baseUsers: 34,
      asoBoost: 3,
      d1Boost: 1.2,
      d7Boost: 1.1,
      salt: 53,
      nameFa: 'همکاری با تولیدکنندگان محتوا',
      nameEn: 'Creator Spotlight',
    },
  };

  const spec = channelSpecs[channel];
  if (!spec) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      newUsersAcquired: 0,
      reasonFa: 'کانال جذب کاربر انتخاب‌شده نامعتبر است.',
      reasonEn: 'Selected user acquisition channel is invalid.',
    };
  }

  if (safeGold < UA_CAMPAIGN_GOLD_COST) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      newUsersAcquired: 0,
      reasonFa: 'طلای کافی برای اجرای کمپین جذب کاربر وجود ندارد (۶۰ طلا لازم است).',
      reasonEn: 'Insufficient gold to launch UA campaign (60 gold required).',
    };
  }

  const updatedGold = roundTo(safeGold - UA_CAMPAIGN_GOLD_COST, 2);
  const asoMultiplier = 1 + safeState.asoOptimizationScore / 100;
  const deterministicVariance = deterministicInt(safeSeed, spec.salt + safeYear, 0, 12);
  const newUsersAcquired = Math.max(
    5,
    Math.round(spec.baseUsers * asoMultiplier) + deterministicVariance,
  );
  const nextAso = clamp(safeState.asoOptimizationScore + spec.asoBoost, 0, 100);
  const nextTrailers =
    channel === 'vertical_trailer_9_16'
      ? safeState.verticalTrailersPublished + 1
      : safeState.verticalTrailersPublished;
  const nextD1 = clamp(roundTo(safeState.retentionD1Percent + spec.d1Boost, 1), 0, 100);
  const nextD7 = clamp(roundTo(safeState.retentionD7Percent + spec.d7Boost, 1), 0, 100);
  const nextUsers = safeState.activeUsersCount + newUsersAcquired;

  const logEntry: StudioMonetizationLog = {
    id: `ua-${channel}-${safeYear}-${nextUsers}`,
    titleFa: `کمپین ${spec.nameFa}: جذب ${newUsersAcquired} کاربر جدید`,
    titleEn: `${spec.nameEn} campaign: +${newUsersAcquired} new users`,
    year: safeYear,
  };

  const updatedState: StudioMonetizationState = {
    ...safeState,
    activeUsersCount: nextUsers,
    asoOptimizationScore: nextAso,
    verticalTrailersPublished: nextTrailers,
    retentionD1Percent: nextD1,
    retentionD7Percent: nextD7,
    recentLogs: prependLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    updatedGold,
    newUsersAcquired,
    reasonFa: `کمپین «${spec.nameFa}» اجرا شد و ${newUsersAcquired} بازیکن جدید جذب کرد.`,
    reasonEn: `"${spec.nameEn}" launched and acquired ${newUsersAcquired} new players.`,
  };
}

export function redeemFriendReferral(
  state: StudioMonetizationState,
  friendCode: string,
  currentYear: number,
): RedeemReferralResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizeYear(currentYear);
  const normalizedCode =
    typeof friendCode === 'string' ? friendCode.trim().toUpperCase() : '';

  if (normalizedCode.length < 4) {
    return {
      success: false,
      updatedState: safeState,
      rewardGold: 0,
      rewardEnergy: 0,
      rewardStardust: 0,
      reasonFa: 'کد دعوت معتبر نیست (حداقل ۴ کاراکتر لازم است).',
      reasonEn: 'Invalid referral code (minimum 4 characters required).',
    };
  }

  if (normalizedCode === safeState.referralCode.trim().toUpperCase()) {
    return {
      success: false,
      updatedState: safeState,
      rewardGold: 0,
      rewardEnergy: 0,
      rewardStardust: 0,
      reasonFa: 'امکان ثبت کد دعوت خودتان وجود ندارد.',
      reasonEn: 'You cannot redeem your own referral code.',
    };
  }

  const nextReferrals = safeState.referralsRedeemed + 1;
  const nextActiveUsers = safeState.activeUsersCount + 2;

  const logEntry: StudioMonetizationLog = {
    id: `ref-${normalizedCode}-${safeYear}-${nextReferrals}`,
    titleFa: `ثبت کد دعوت ${normalizedCode} (+۸۰ طلا، +۴۰ انرژی، +۵۰ غبار ستاره‌ای)`,
    titleEn: `Redeemed referral ${normalizedCode} (+80 Gold, +40 Energy, +50 Stardust)`,
    year: safeYear,
  };

  const updatedState: StudioMonetizationState = {
    ...safeState,
    referralsRedeemed: nextReferrals,
    activeUsersCount: nextActiveUsers,
    recentLogs: prependLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    rewardGold: 80,
    rewardEnergy: 40,
    rewardStardust: 50,
    reasonFa: 'کد دعوت با موفقیت ثبت شد! پاداش دوطرفه برای شما و دوستتان فعال گردید.',
    reasonEn: 'Referral code redeemed! Dual-sided rewards credited for you and your friend.',
  };
}

export function evaluateMonetizationKpis(
  state: StudioMonetizationState,
): StudioKpiSummary {
  const safeState = sanitizeState(state);

  const conversionRatePercent = clamp(
    roundTo((safeState.payingUsersCount / safeState.activeUsersCount) * 100, 1),
    0,
    100,
  );
  const arpuUsd = roundTo(safeState.totalRevenueUsd / safeState.activeUsersCount, 2);
  const arppuUsd =
    safeState.payingUsersCount > 0
      ? roundTo(safeState.totalRevenueUsd / safeState.payingUsersCount, 2)
      : 0;

  const subMrrBoost = safeState.seniorArchitectSubActive
    ? Math.max(4.99, safeState.payingUsersCount * 1.5)
    : 0;
  const estimatedMonthlyRunRateUsd = roundTo(
    safeState.totalRevenueUsd * 0.35 +
      subMrrBoost +
      safeState.activeUsersCount * 0.08 * (safeState.retentionD30Percent / 10),
    2,
  );

  let growthStageFa = 'راه‌اندازی اولیه';
  let growthStageEn = 'Early Launch';

  if (safeState.totalRevenueUsd >= 300 && safeState.asoOptimizationScore >= 75) {
    growthStageFa = 'استودیوی خودکفا (آماده فاز ۴۲ تا ۸۰)';
    growthStageEn = 'Self-Sustaining Studio (Ready for Phases 42–80)';
  } else if (safeState.totalRevenueUsd >= 120 || safeState.referralsRedeemed >= 2) {
    growthStageFa = 'رشد پایدار';
    growthStageEn = 'Steady Growth';
  }

  return {
    conversionRatePercent,
    arpuUsd,
    arppuUsd,
    estimatedMonthlyRunRateUsd,
    growthStageFa,
    growthStageEn,
    forcedAdsCount: 0,
  };
}

export function advanceStudioMonetizationTick(
  state: StudioMonetizationState,
  seed: number,
): StudioMonetizationTickResult {
  const safeState = sanitizeState(state);
  const safeSeed = sanitizeSeed(seed);

  const organicBase = Math.max(1, Math.floor(safeState.asoOptimizationScore / 15));
  const trailerBonus = safeState.verticalTrailersPublished * 3;
  const saleBonus = safeState.seasonalSaleActive ? 4 : 0;
  const seedVariance = deterministicInt(
    safeSeed,
    safeState.activeUsersCount + safeState.asoOptimizationScore + 7,
    0,
    5,
  );
  const organicUsersAdded = organicBase + trailerBonus + saleBonus + seedVariance;

  const subRecurring = safeState.seniorArchitectSubActive ? 4.99 : 0;
  const storefrontRecurring =
    safeState.activeUsersCount * (safeState.asoOptimizationScore / 100) * 0.02;
  const saleMultiplier = safeState.seasonalSaleActive ? 1.25 : 1;
  const recurringRevenueUsd = roundTo(
    (subRecurring + storefrontRecurring) * saleMultiplier,
    2,
  );

  const nextActiveUsers = safeState.activeUsersCount + organicUsersAdded;
  const organicPayersAdded = Math.floor(organicUsersAdded / 15);
  const nextPayingUsers = Math.min(
    nextActiveUsers,
    safeState.payingUsersCount + organicPayersAdded,
  );

  const updatedState: StudioMonetizationState = {
    ...safeState,
    dailyRewardedAdsWatched: 0,
    activeUsersCount: nextActiveUsers,
    payingUsersCount: nextPayingUsers,
    totalRevenueUsd: roundTo(safeState.totalRevenueUsd + recurringRevenueUsd, 4),
  };

  const summary = evaluateMonetizationKpis(updatedState);

  return {
    updatedState,
    organicUsersAdded,
    recurringRevenueUsd,
    summary,
  };
}
