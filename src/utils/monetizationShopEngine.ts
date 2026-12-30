import {
  type AppLanguage,
  formatLocalizedNumber,
  normalizeLanguage,
} from './i18nEngine';

export type ShopCategoryId =
  | 'rewarded_ads'
  | 'passes_unlock'
  | 'cosmetics_3d'
  | 'diamond_packs';

export type ShopCurrencyMode = 'free_ad' | 'diamonds' | 'real_money';

export type CosmeticSlot = 'planet_skin' | 'avatar_aura' | 'city_theme';

export interface ShopCatalogItem {
  id: string;
  category: ShopCategoryId;
  currencyMode: ShopCurrencyMode;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  priceToman: number;
  priceUsd: number;
  priceDiamonds: number;
  grantGold: number;
  grantDiamonds: number;
  grantEnergy: number;
  cosmeticSlot?: CosmeticSlot;
  adCooldownSeconds?: number;
  adDailyLimit?: number;
  passDurationDays?: number;
  unlocksFullEdition?: boolean;
  badgeFa?: string;
  badgeEn?: string;
}

export interface ShopEntitlementState {
  ownedCosmeticIds: string[];
  equippedCosmetics: Partial<Record<CosmeticSlot, string>>;
  hasFullEdition: boolean;
  cosmicPassExpiresAtMs: number;
  adCooldownUntilMs: Record<string, number>;
  adDailyCounts: Record<string, number>;
  adDayStamp: string;
  totalOrdersCompleted: number;
}

export type ShopPurchaseFailureReason =
  | 'not_found'
  | 'already_owned'
  | 'insufficient_diamonds'
  | 'ad_on_cooldown'
  | 'ad_daily_limit_reached';

export interface ShopPurchaseResult {
  success: boolean;
  reason?: ShopPurchaseFailureReason;
  nextState: ShopEntitlementState;
  diamondsDelta: number;
  goldDelta: number;
  energyDelta: number;
}

export interface RewardedAdAvailability {
  available: boolean;
  remainingCooldownSeconds: number;
  remainingToday: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_DAY_STAMP = '2026-01-01';
const VALID_COSMETIC_SLOTS: readonly CosmeticSlot[] = [
  'planet_skin',
  'avatar_aura',
  'city_theme',
];

export const SHOP_CATALOG: readonly ShopCatalogItem[] = [
  // 1. Rewarded Video Ads
  {
    id: 'ad_dao_insight',
    category: 'rewarded_ads',
    currencyMode: 'free_ad',
    titleFa: 'الهام دائو (تبلیغ جایزه‌دار)',
    titleEn: 'Dao Insight (Rewarded Ad)',
    descriptionFa: 'با تماشای یک ویدیوی کوتاه، ۱۵ الماس و ۶۰۰ طلای کیهانی دریافت کنید.',
    descriptionEn: 'Watch a short video to claim 15 Diamonds and 600 Cosmic Gold.',
    priceToman: 0,
    priceUsd: 0,
    priceDiamonds: 0,
    grantGold: 600,
    grantDiamonds: 15,
    grantEnergy: 0,
    adCooldownSeconds: 180,
    adDailyLimit: 8,
    badgeFa: 'پاداش الماس',
    badgeEn: 'Diamond Bonus',
  },
  {
    id: 'ad_energy_refill',
    category: 'rewarded_ads',
    currencyMode: 'free_ad',
    titleFa: 'شارژ هسته انرژی',
    titleEn: 'Core Energy Refill',
    descriptionFa: 'تماشای ویدیوی تبلیغاتی برای دریافت فوری ۱۰ واحد انرژی کیهانی.',
    descriptionEn: 'Watch a rewarded video for an instant +10 Cosmic Energy boost.',
    priceToman: 0,
    priceUsd: 0,
    priceDiamonds: 0,
    grantGold: 0,
    grantDiamonds: 0,
    grantEnergy: 10,
    adCooldownSeconds: 300,
    adDailyLimit: 5,
    badgeFa: 'شارژ فوری',
    badgeEn: 'Instant Boost',
  },
  {
    id: 'ad_gold_treasury',
    category: 'rewarded_ads',
    currencyMode: 'free_ad',
    titleFa: 'گنجینه خزانه تمدن',
    titleEn: 'Imperial Gold Treasury',
    descriptionFa: 'پشتیبانی از خزانه سیاره با تماشای تبلیغ و دریافت ۱٬۸۰۰ طلا.',
    descriptionEn: 'Support your planetary treasury via ad to receive 1,800 Gold.',
    priceToman: 0,
    priceUsd: 0,
    priceDiamonds: 0,
    grantGold: 1800,
    grantDiamonds: 0,
    grantEnergy: 0,
    adCooldownSeconds: 240,
    adDailyLimit: 6,
  },

  // 2. Cosmic Pass & Full Freemium Unlock
  {
    id: 'pass_cosmic_monthly',
    category: 'passes_unlock',
    currencyMode: 'real_money',
    titleFa: 'گذرنامه کیهانی (۳۰ روزه)',
    titleEn: 'Cosmic Pass (30 Days)',
    descriptionFa:
      'جایگاه چهارم دائوی فعال، الماس روزانه، پاداش بدون تبلیغ به همراه ۲۵۰ الماس و ۳٬۰۰۰ طلای فوری.',
    descriptionEn:
      '4th Active Dao Slot, daily Diamonds, ad-free bonus, plus 250 Diamonds and 3,000 Gold immediately.',
    priceToman: 49000,
    priceUsd: 2.99,
    priceDiamonds: 0,
    grantGold: 3000,
    grantDiamonds: 250,
    grantEnergy: 0,
    passDurationDays: 30,
    badgeFa: 'محبوب‌ترین',
    badgeEn: 'Most Popular',
  },
  {
    id: 'unlock_full_architect',
    category: 'passes_unlock',
    currencyMode: 'real_money',
    titleFa: 'نسخه کامل معمار کیهان (دائمی)',
    titleEn: 'Full Architect Edition (One-Time)',
    descriptionFa:
      'بازگشایی دائمی هر ۳٬۰۰۰ دائو، کهکشان بی‌نهایت، حذف همیشگی تبلیغات و ۵۰۰ الماس + ۱۰٬۰۰۰ طلا.',
    descriptionEn:
      'Permanently unlocks all 3,000 Daos, Infinite Galaxy, No Ads, plus 500 Diamonds and 10,000 Gold.',
    priceToman: 149000,
    priceUsd: 7.99,
    priceDiamonds: 0,
    grantGold: 10000,
    grantDiamonds: 500,
    grantEnergy: 0,
    unlocksFullEdition: true,
    badgeFa: 'بازگشایی کامل',
    badgeEn: 'Full Unlock',
  },

  // 3. 3D Cosmetic Packs
  {
    id: 'cosmetic_obsidian_planet',
    category: 'cosmetics_3d',
    currencyMode: 'diamonds',
    titleFa: 'پوسته سیاره کسوف ابسیدین',
    titleEn: 'Obsidian Eclipse 3D Planet Skin',
    descriptionFa:
      'پوسته سه‌بعدی آتش‌فشانی-طلایی با هاله کسوفی برای سیاره اصلی شما.',
    descriptionEn:
      'Volcanic obsidian and gilded eclipse 3D planet shader skin for your homeworld.',
    priceToman: 0,
    priceUsd: 0,
    priceDiamonds: 180,
    grantGold: 0,
    grantDiamonds: 0,
    grantEnergy: 0,
    cosmeticSlot: 'planet_skin',
    badgeFa: 'پوسته سیاره',
    badgeEn: 'Planet Skin',
  },
  {
    id: 'cosmetic_aurora_avatar',
    category: 'cosmetics_3d',
    currencyMode: 'diamonds',
    titleFa: 'هاله شفق آسمانی آواتار',
    titleEn: 'Celestial Aurora 3D Avatar Aura',
    descriptionFa:
      'افکت هاله سه‌بعدی شفق قطبی و ذرات ستاره‌ای پیرامون قهرمان و آواتار.',
    descriptionEn:
      'Radiant aurora particles and astral halo 3D aura around your hero avatar.',
    priceToman: 0,
    priceUsd: 0,
    priceDiamonds: 220,
    grantGold: 0,
    grantDiamonds: 0,
    grantEnergy: 0,
    cosmeticSlot: 'avatar_aura',
    badgeFa: 'هاله قهرمان',
    badgeEn: 'Avatar Aura',
  },
  {
    id: 'cosmetic_jade_skycity',
    category: 'cosmetics_3d',
    currencyMode: 'diamonds',
    titleFa: 'تم شهر آسمانی یشم امپراتوری',
    titleEn: 'Imperial Jade 3D Sky-City Theme',
    descriptionFa:
      'معماری سه‌بعدی برج‌های یشمی و پل‌های نورانی برای سکونت‌گاه مداری.',
    descriptionEn:
      'Jade pagoda spires and luminous sky-bridges 3D theme for your settlement.',
    priceToman: 0,
    priceUsd: 0,
    priceDiamonds: 250,
    grantGold: 0,
    grantDiamonds: 0,
    grantEnergy: 0,
    cosmeticSlot: 'city_theme',
    badgeFa: 'تم شهر',
    badgeEn: 'City Theme',
  },

  // 4. Diamond Packs
  {
    id: 'pack_diamonds_starter',
    category: 'diamond_packs',
    currencyMode: 'real_money',
    titleFa: 'بسته الماس آغازگر',
    titleEn: 'Starter Diamond Pack',
    descriptionFa: '۱۵۰ الماس خالص به همراه ۱٬۵۰۰ طلا برای شروع سریع ساخت‌وساز.',
    descriptionEn: '150 pure Diamonds plus 1,500 Gold to jumpstart your realm.',
    priceToman: 29000,
    priceUsd: 1.99,
    priceDiamonds: 0,
    grantGold: 1500,
    grantDiamonds: 150,
    grantEnergy: 0,
  },
  {
    id: 'pack_diamonds_architect',
    category: 'diamond_packs',
    currencyMode: 'real_money',
    titleFa: 'بسته الماس معمار',
    titleEn: 'Architect Diamond Pack',
    descriptionFa: '۶۰۰ الماس به همراه ۸٬۰۰۰ طلا با ارزش اقتصادی ویژه برای پیشرفت.',
    descriptionEn: '600 Diamonds plus 8,000 Gold with high-value architect bonus.',
    priceToman: 89000,
    priceUsd: 4.99,
    priceDiamonds: 0,
    grantGold: 8000,
    grantDiamonds: 600,
    grantEnergy: 0,
    badgeFa: 'ارزش بالا',
    badgeEn: 'Best Value',
  },
  {
    id: 'pack_diamonds_sovereign',
    category: 'diamond_packs',
    currencyMode: 'real_money',
    titleFa: 'خزانه الماس فرمانروا',
    titleEn: 'Sovereign Diamond Vault',
    descriptionFa: '۱٬۸۰۰ الماس و ۲۵٬۰۰۰ طلا برای تسلط کامل بر کهکشان و خرید پوسته‌ها.',
    descriptionEn: '1,800 Diamonds and 25,000 Gold for total galactic mastery.',
    priceToman: 199000,
    priceUsd: 11.99,
    priceDiamonds: 0,
    grantGold: 25000,
    grantDiamonds: 1800,
    grantEnergy: 0,
    badgeFa: 'بسته ویژه',
    badgeEn: 'Sovereign',
  },
];

function sanitizeNonNegativeFinite(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Object.is(value, -0) ? 0 : value;
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  return Math.floor(sanitizeNonNegativeFinite(value, fallback));
}

function sanitizeDayStamp(value: unknown, fallback = DEFAULT_DAY_STAMP): string {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeNumberRecord(
  record: unknown,
  asInt: boolean,
): Record<string, number> {
  const clean: Record<string, number> = {};
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return clean;
  }
  for (const [key, val] of Object.entries(record)) {
    const trimmedKey = key.trim();
    if (trimmedKey.length === 0) continue;
    clean[trimmedKey] = asInt
      ? sanitizeNonNegativeInt(val, 0)
      : sanitizeNonNegativeFinite(val, 0);
  }
  return clean;
}

function cloneAndSanitizeState(
  state: ShopEntitlementState | null | undefined,
): ShopEntitlementState {
  const rawOwned = Array.isArray(state?.ownedCosmeticIds)
    ? state.ownedCosmeticIds
    : [];
  const ownedSet = new Set<string>();
  for (const id of rawOwned) {
    if (typeof id === 'string' && id.trim().length > 0) {
      ownedSet.add(id.trim());
    }
  }

  const equippedCosmetics: Partial<Record<CosmeticSlot, string>> = {};
  if (
    state?.equippedCosmetics &&
    typeof state.equippedCosmetics === 'object' &&
    !Array.isArray(state.equippedCosmetics)
  ) {
    for (const slot of VALID_COSMETIC_SLOTS) {
      const equippedId = state.equippedCosmetics[slot];
      if (
        typeof equippedId === 'string' &&
        equippedId.trim().length > 0 &&
        ownedSet.has(equippedId.trim())
      ) {
        equippedCosmetics[slot] = equippedId.trim();
      }
    }
  }

  return {
    ownedCosmeticIds: Array.from(ownedSet),
    equippedCosmetics,
    hasFullEdition: Boolean(state?.hasFullEdition),
    cosmicPassExpiresAtMs: sanitizeNonNegativeFinite(
      state?.cosmicPassExpiresAtMs,
      0,
    ),
    adCooldownUntilMs: sanitizeNumberRecord(state?.adCooldownUntilMs, false),
    adDailyCounts: sanitizeNumberRecord(state?.adDailyCounts, true),
    adDayStamp: sanitizeDayStamp(state?.adDayStamp, DEFAULT_DAY_STAMP),
    totalOrdersCompleted: sanitizeNonNegativeInt(
      state?.totalOrdersCompleted,
      0,
    ),
  };
}

function findCatalogItem(itemId: unknown): ShopCatalogItem | undefined {
  if (typeof itemId !== 'string') {
    return undefined;
  }
  const normalized = itemId.trim();
  if (normalized.length === 0) {
    return undefined;
  }
  return SHOP_CATALOG.find((item) => item.id === normalized);
}

export function createInitialShopEntitlementState(
  adDayStamp = DEFAULT_DAY_STAMP,
): ShopEntitlementState {
  return {
    ownedCosmeticIds: [],
    equippedCosmetics: {},
    hasFullEdition: false,
    cosmicPassExpiresAtMs: 0,
    adCooldownUntilMs: {},
    adDailyCounts: {},
    adDayStamp: sanitizeDayStamp(adDayStamp, DEFAULT_DAY_STAMP),
    totalOrdersCompleted: 0,
  };
}

export function isCosmicPassActive(
  state: ShopEntitlementState,
  nowMs: number,
): boolean {
  const safeNow = sanitizeNonNegativeFinite(nowMs, 0);
  const expiresAt = sanitizeNonNegativeFinite(state?.cosmicPassExpiresAtMs, 0);
  return expiresAt > 0 && expiresAt > safeNow;
}

export function getRewardedAdAvailability(
  state: ShopEntitlementState,
  itemId: string,
  nowMs: number,
  dayStamp: string,
): RewardedAdAvailability {
  const item = findCatalogItem(itemId);
  if (!item || item.currencyMode !== 'free_ad') {
    return {
      available: false,
      remainingCooldownSeconds: 0,
      remainingToday: 0,
    };
  }

  const safeState = cloneAndSanitizeState(state);
  const safeNow = sanitizeNonNegativeFinite(nowMs, 0);
  const safeDay = sanitizeDayStamp(dayStamp, safeState.adDayStamp);

  const dailyLimit = sanitizeNonNegativeInt(item.adDailyLimit, 0);
  const usedToday =
    safeDay === safeState.adDayStamp
      ? sanitizeNonNegativeInt(safeState.adDailyCounts[item.id], 0)
      : 0;
  const remainingToday = Math.max(0, dailyLimit - usedToday);

  const cooldownUntilMs = sanitizeNonNegativeFinite(
    safeState.adCooldownUntilMs[item.id],
    0,
  );
  const remainingCooldownSeconds =
    cooldownUntilMs > safeNow
      ? Math.ceil((cooldownUntilMs - safeNow) / 1000)
      : 0;

  return {
    available: remainingToday > 0 && remainingCooldownSeconds === 0,
    remainingCooldownSeconds,
    remainingToday,
  };
}

export function formatShopPriceLabel(
  item: ShopCatalogItem,
  language: AppLanguage,
): string {
  const safeLang = normalizeLanguage(language);

  if (item.currencyMode === 'free_ad') {
    return safeLang === 'en' ? 'Watch Ad (Free)' : 'تماشای ویدیو (رایگان)';
  }

  if (item.currencyMode === 'diamonds') {
    const diamonds = sanitizeNonNegativeInt(item.priceDiamonds, 0);
    const formatted = formatLocalizedNumber(diamonds, safeLang);
    return safeLang === 'en' ? `${formatted} Diamonds` : `${formatted} الماس`;
  }

  if (safeLang === 'en') {
    const usd = sanitizeNonNegativeFinite(item.priceUsd, 0);
    return `$${usd.toFixed(2)}`;
  }

  const toman = sanitizeNonNegativeInt(item.priceToman, 0);
  return `${formatLocalizedNumber(toman, 'fa')} تومان`;
}

export function applyShopPurchase(input: {
  state: ShopEntitlementState;
  itemId: string;
  currentDiamonds: number;
  nowMs: number;
  dayStamp: string;
}): ShopPurchaseResult {
  const baseState = cloneAndSanitizeState(input?.state);
  const safeDiamonds = sanitizeNonNegativeInt(input?.currentDiamonds, 0);
  const safeNow = sanitizeNonNegativeFinite(input?.nowMs, 0);
  const safeDay = sanitizeDayStamp(input?.dayStamp, baseState.adDayStamp);

  const item = findCatalogItem(input?.itemId);
  if (!item) {
    return {
      success: false,
      reason: 'not_found',
      nextState: baseState,
      diamondsDelta: 0,
      goldDelta: 0,
      energyDelta: 0,
    };
  }

  const grantGold = sanitizeNonNegativeInt(item.grantGold, 0);
  const grantDiamonds = sanitizeNonNegativeInt(item.grantDiamonds, 0);
  const grantEnergy = sanitizeNonNegativeInt(item.grantEnergy, 0);

  // 1. Rewarded Video Ad Claim
  if (item.currencyMode === 'free_ad') {
    const availability = getRewardedAdAvailability(
      baseState,
      item.id,
      safeNow,
      safeDay,
    );
    if (availability.remainingToday <= 0) {
      return {
        success: false,
        reason: 'ad_daily_limit_reached',
        nextState: baseState,
        diamondsDelta: 0,
        goldDelta: 0,
        energyDelta: 0,
      };
    }
    if (availability.remainingCooldownSeconds > 0) {
      return {
        success: false,
        reason: 'ad_on_cooldown',
        nextState: baseState,
        diamondsDelta: 0,
        goldDelta: 0,
        energyDelta: 0,
      };
    }

    const nextDailyCounts =
      safeDay === baseState.adDayStamp ? { ...baseState.adDailyCounts } : {};
    nextDailyCounts[item.id] = (nextDailyCounts[item.id] ?? 0) + 1;

    const cooldownSeconds = sanitizeNonNegativeInt(item.adCooldownSeconds, 0);
    const nextCooldownUntilMs = {
      ...baseState.adCooldownUntilMs,
      [item.id]: safeNow + cooldownSeconds * 1000,
    };

    const nextState: ShopEntitlementState = {
      ...baseState,
      adDayStamp: safeDay,
      adDailyCounts: nextDailyCounts,
      adCooldownUntilMs: nextCooldownUntilMs,
      totalOrdersCompleted: baseState.totalOrdersCompleted + 1,
    };

    return {
      success: true,
      nextState,
      diamondsDelta: grantDiamonds,
      goldDelta: grantGold,
      energyDelta: grantEnergy,
    };
  }

  // 2. Ownership checks before charging
  if (item.cosmeticSlot && baseState.ownedCosmeticIds.includes(item.id)) {
    return {
      success: false,
      reason: 'already_owned',
      nextState: baseState,
      diamondsDelta: 0,
      goldDelta: 0,
      energyDelta: 0,
    };
  }

  if (item.unlocksFullEdition && baseState.hasFullEdition) {
    return {
      success: false,
      reason: 'already_owned',
      nextState: baseState,
      diamondsDelta: 0,
      goldDelta: 0,
      energyDelta: 0,
    };
  }

  // 3. Currency sufficiency check for diamond items
  const diamondCost =
    item.currencyMode === 'diamonds'
      ? sanitizeNonNegativeInt(item.priceDiamonds, 0)
      : 0;
  if (diamondCost > 0 && safeDiamonds < diamondCost) {
    return {
      success: false,
      reason: 'insufficient_diamonds',
      nextState: baseState,
      diamondsDelta: 0,
      goldDelta: 0,
      energyDelta: 0,
    };
  }

  // 4. Apply entitlement updates
  let nextOwnedCosmeticIds = baseState.ownedCosmeticIds;
  let nextEquippedCosmetics = baseState.equippedCosmetics;
  if (item.cosmeticSlot) {
    nextOwnedCosmeticIds = [...baseState.ownedCosmeticIds, item.id];
    nextEquippedCosmetics = {
      ...baseState.equippedCosmetics,
      [item.cosmeticSlot]: item.id,
    };
  }

  const nextHasFullEdition = item.unlocksFullEdition
    ? true
    : baseState.hasFullEdition;

  let nextCosmicPassExpiresAtMs = baseState.cosmicPassExpiresAtMs;
  const passDays = sanitizeNonNegativeInt(item.passDurationDays, 0);
  if (passDays > 0) {
    const extensionBase =
      baseState.cosmicPassExpiresAtMs > safeNow
        ? baseState.cosmicPassExpiresAtMs
        : safeNow;
    nextCosmicPassExpiresAtMs = extensionBase + passDays * MS_PER_DAY;
  }

  const nextState: ShopEntitlementState = {
    ...baseState,
    ownedCosmeticIds: nextOwnedCosmeticIds,
    equippedCosmetics: nextEquippedCosmetics,
    hasFullEdition: nextHasFullEdition,
    cosmicPassExpiresAtMs: nextCosmicPassExpiresAtMs,
    totalOrdersCompleted: baseState.totalOrdersCompleted + 1,
  };

  return {
    success: true,
    nextState,
    diamondsDelta: grantDiamonds - diamondCost,
    goldDelta: grantGold,
    energyDelta: grantEnergy,
  };
}

export function equipCosmeticItem(
  state: ShopEntitlementState,
  itemId: string,
): ShopEntitlementState {
  const safeState = cloneAndSanitizeState(state);
  const item = findCatalogItem(itemId);
  if (!item || !item.cosmeticSlot) {
    return safeState;
  }
  if (!safeState.ownedCosmeticIds.includes(item.id)) {
    return safeState;
  }
  return {
    ...safeState,
    equippedCosmetics: {
      ...safeState.equippedCosmetics,
      [item.cosmeticSlot]: item.id,
    },
  };
}
