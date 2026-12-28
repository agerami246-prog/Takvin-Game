/**
 * Phase 31 — Fair Cosmetic Store Engine (Architectural Skins, Race Skins,
 * Dao Visual Effects & Atmosphere Themes — Zero Pay-to-Win).
 * Pure, SSR/test-safe catalog, purchase evaluation, equip resolver,
 * and local persistence helpers. Strictly zero gameplay/combat/economy stat bonuses.
 */

import { mergeCosmeticPurchaseSafely } from './offlineStateIntegrityEngine';

// ============================================================================
// Phase 31 Fair Cosmetic Store Core Types & Pure Engine
// ============================================================================

export type CosmeticCategory =
  | 'all'
  | 'arch_skin'
  | 'race_skin'
  | 'dao_effect'
  | 'atmosphere_theme';

export type CosmeticItemCategory = Exclude<CosmeticCategory, 'all'>;

export type CosmeticRarity = 'common' | 'rare' | 'epic' | 'mythic';

export interface CosmeticItemSpec {
  id: string;
  category: CosmeticItemCategory;
  rarity: CosmeticRarity;
  titleFa: string;
  descriptionFa: string;
  previewHex: string;
  secondaryHex: string;
  priceCrystals: number;
  isPurelyCosmetic: true;
}

export type EquippedCosmeticsMap = Partial<Record<CosmeticItemCategory, string>>;

export interface FilterCosmeticCatalogParams {
  category?: CosmeticCategory;
  ownedIds?: readonly string[];
  onlyOwned?: boolean;
}

export interface EvaluateCosmeticPurchaseParams {
  itemId: string;
  currentCrystals: number;
  ownedIds: readonly string[];
}

export interface EvaluateCosmeticPurchaseResult {
  ok: boolean;
  reasonFa: string;
  nextCrystals: number;
  nextOwnedIds: string[];
}

export interface ToggleEquipCosmeticParams {
  itemId: string;
  ownedIds: readonly string[];
  equipped: EquippedCosmeticsMap;
}

export interface FairCosmeticStorePersistedState {
  schemaVersion: 2;
  cosmeticCrystals: number;
  ownedCosmeticIds: string[];
  equippedCosmetics: EquippedCosmeticsMap;
}

export const FAIR_COSMETIC_STORE_STORAGE_KEY = 'takvin_fair_cosmetic_store_v2';
export const DEFAULT_FAIR_COSMETIC_CRYSTALS = 400;

const FAIR_CATEGORIES: readonly CosmeticItemCategory[] = Object.freeze([
  'arch_skin',
  'race_skin',
  'dao_effect',
  'atmosphere_theme',
]);

export const COSMETIC_STORE_CATALOG: readonly CosmeticItemSpec[] = Object.freeze([
  // Architectural Skins (arch_skin)
  Object.freeze({
    id: 'arch_persian_turquoise',
    category: 'arch_skin',
    rarity: 'epic',
    titleFa: 'اسکین معماری فیروزه‌ای پارسی',
    descriptionFa: 'گنبدهای کاشی‌کاری فیروزه‌ای و ایوان‌های زرین برای نمای پایتخت؛ صرفاً تزئینی.',
    previewHex: '#14B8A6',
    secondaryHex: '#F59E0B',
    priceCrystals: 180,
    isPurelyCosmetic: true,
  }),
  Object.freeze({
    id: 'arch_celestial_jade',
    category: 'arch_skin',
    rarity: 'mythic',
    titleFa: 'اسکین معماری یشم آسمانی',
    descriptionFa: 'برج‌های تراش‌خورده از یشم درخشان با خطوط نورانی آسمانی بدون هیچ مزیت عددی.',
    previewHex: '#10B981',
    secondaryHex: '#A7F3D0',
    priceCrystals: 320,
    isPurelyCosmetic: true,
  }),
  Object.freeze({
    id: 'arch_marble_sanctuary',
    category: 'arch_skin',
    rarity: 'common',
    titleFa: 'اسکین معماری مرمرین کلاسیک',
    descriptionFa: 'ستون‌های سنگی صیقلی و طاق‌های متعادل با جلوه آرام و اصیل.',
    previewHex: '#CBD5E1',
    secondaryHex: '#C4A46B',
    priceCrystals: 60,
    isPurelyCosmetic: true,
  }),

  // Race Skins (race_skin)
  Object.freeze({
    id: 'race_golden_armor',
    category: 'race_skin',
    rarity: 'epic',
    titleFa: 'پوسته نژادی زره‌طلایی',
    descriptionFa: 'پوشش تشریفاتی با نقش‌ونگار طلایی برای نژادها و قهرمانان بدون تغییر آمار نبرد.',
    previewHex: '#F59E0B',
    secondaryHex: '#FEF08A',
    priceCrystals: 210,
    isPurelyCosmetic: true,
  }),
  Object.freeze({
    id: 'race_starlight_robe',
    category: 'race_skin',
    rarity: 'mythic',
    titleFa: 'پوسته نژادی ردای ستاره‌بافت',
    descriptionFa: 'شنل ابریشمی با تلالو کهکشانی و رگه‌های نور ستاره‌ای ویژه نمایش ظاهری.',
    previewHex: '#6366F1',
    secondaryHex: '#67E8F9',
    priceCrystals: 340,
    isPurelyCosmetic: true,
  }),
  Object.freeze({
    id: 'race_jade_emissary',
    category: 'race_skin',
    rarity: 'rare',
    titleFa: 'پوسته نژادی سفیر زمردین',
    descriptionFa: 'لباس فاخر دیپلماتیک با حاشیه زمردین برای هویت بصری متمایز.',
    previewHex: '#059669',
    secondaryHex: '#99F6E4',
    priceCrystals: 120,
    isPurelyCosmetic: true,
  }),

  // Dao Visual Effects (dao_effect)
  Object.freeze({
    id: 'dao_galactic_halo',
    category: 'dao_effect',
    rarity: 'mythic',
    titleFa: 'هاله دائوی کهکشانی',
    descriptionFa: 'حلقه‌های نورانی سحابی و ذرات ستاره‌ای پیرامون تجلی قوانین دائو.',
    previewHex: '#8B5CF6',
    secondaryHex: '#38BDF8',
    priceCrystals: 350,
    isPurelyCosmetic: true,
  }),
  Object.freeze({
    id: 'dao_golden_lotus',
    category: 'dao_effect',
    rarity: 'epic',
    titleFa: 'افکت دائوی نیلوفر زرین',
    descriptionFa: 'گلبرگ‌های طلایی ملایم هنگام فعال‌سازی جلوه‌های بصری دائو؛ کاملاً تزئینی.',
    previewHex: '#FBBF24',
    secondaryHex: '#FDE68A',
    priceCrystals: 200,
    isPurelyCosmetic: true,
  }),
  Object.freeze({
    id: 'dao_azure_mist',
    category: 'dao_effect',
    rarity: 'rare',
    titleFa: 'مه لاجوردی دائو',
    descriptionFa: 'جریان آرام بخار فیروزه‌ای و لاجوردی با حس عرفانی و سبک.',
    previewHex: '#0EA5E9',
    secondaryHex: '#BAE6FD',
    priceCrystals: 110,
    isPurelyCosmetic: true,
  }),

  // Atmosphere Themes (atmosphere_theme)
  Object.freeze({
    id: 'atmo_aurora_borealis',
    category: 'atmosphere_theme',
    rarity: 'epic',
    titleFa: 'افکت شفق قطبی اتمسفر',
    descriptionFa: 'پرده‌های نورانی سبز و فیروزه‌ای در افق آسمان سیاره بدون تأثیر بر اقلیم یا تولید.',
    previewHex: '#22D3EE',
    secondaryHex: '#34D399',
    priceCrystals: 220,
    isPurelyCosmetic: true,
  }),
  Object.freeze({
    id: 'atmo_crimson_violet_dusk',
    category: 'atmosphere_theme',
    rarity: 'rare',
    titleFa: 'تم غروب ارغوانی',
    descriptionFa: 'ته‌رنگ باشکوه ارغوانی و رزگلد برای فضای افق در هنگام غروب سیاره.',
    previewHex: '#C026D3',
    secondaryHex: '#FB7185',
    priceCrystals: 140,
    isPurelyCosmetic: true,
  }),
  Object.freeze({
    id: 'atmo_amber_horizon',
    category: 'atmosphere_theme',
    rarity: 'common',
    titleFa: 'تم افق کهربایی سپیده‌دم',
    descriptionFa: 'نور گرم طلایی و کهربایی در حاشیه جو برای منظره‌ای دل‌نشین و آرام.',
    previewHex: '#F97316',
    secondaryHex: '#FDE047',
    priceCrystals: 75,
    isPurelyCosmetic: true,
  }),
]);

const STORE_CATALOG_BY_ID: ReadonlyMap<string, CosmeticItemSpec> = new Map(
  COSMETIC_STORE_CATALOG.map((item) => [item.id, item]),
);

function sanitizeNonNegativeInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.floor(value);
}

function dedupeStringIds(ids: readonly string[] | undefined): string[] {
  if (!Array.isArray(ids)) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    if (typeof id === 'string' && id.length > 0 && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

export function filterCosmeticCatalog(
  params: FilterCosmeticCatalogParams = {},
): CosmeticItemSpec[] {
  const category = params.category ?? 'all';
  const onlyOwned = Boolean(params.onlyOwned);
  const ownedSet = onlyOwned ? new Set<string>(dedupeStringIds(params.ownedIds)) : null;

  const result: CosmeticItemSpec[] = [];
  for (const item of COSMETIC_STORE_CATALOG) {
    if (category !== 'all' && item.category !== category) {
      continue;
    }
    if (ownedSet && !ownedSet.has(item.id)) {
      continue;
    }
    result.push(item);
  }
  return result;
}

export function evaluateCosmeticPurchase(
  params: EvaluateCosmeticPurchaseParams,
): EvaluateCosmeticPurchaseResult {
  const nextOwnedIds = dedupeStringIds(params.ownedIds);
  const currentCrystalsFinite =
    typeof params.currentCrystals === 'number' &&
    Number.isFinite(params.currentCrystals) &&
    params.currentCrystals >= 0;
  const safeCrystals = currentCrystalsFinite ? Math.floor(params.currentCrystals) : 0;

  if (!currentCrystalsFinite) {
    return {
      ok: false,
      reasonFa: 'موجودی کریستال تزئینی معتبر نیست.',
      nextCrystals: safeCrystals,
      nextOwnedIds,
    };
  }

  const item = typeof params.itemId === 'string' ? STORE_CATALOG_BY_ID.get(params.itemId) : undefined;
  if (!item) {
    return {
      ok: false,
      reasonFa: 'آیتم تزئینی انتخاب‌شده در فروشگاه یافت نشد.',
      nextCrystals: safeCrystals,
      nextOwnedIds,
    };
  }

  if (nextOwnedIds.includes(item.id)) {
    return {
      ok: false,
      reasonFa: `«${item.titleFa}» پیش‌تر خریداری شده و در مجموعه شماست.`,
      nextCrystals: safeCrystals,
      nextOwnedIds,
    };
  }

  if (!Number.isFinite(item.priceCrystals) || item.priceCrystals < 0) {
    return {
      ok: false,
      reasonFa: 'قیمت آیتم تزئینی نامعتبر است.',
      nextCrystals: safeCrystals,
      nextOwnedIds,
    };
  }

  const price = Math.floor(item.priceCrystals);
  if (safeCrystals < price) {
    const deficit = price - safeCrystals;
    return {
      ok: false,
      reasonFa: `کریستال کافی نیست؛ برای «${item.titleFa}» به ${deficit} کریستال بیشتر نیاز دارید.`,
      nextCrystals: safeCrystals,
      nextOwnedIds,
    };
  }

  return {
    ok: true,
    reasonFa: `«${item.titleFa}» با موفقیت باز شد (۱۰۰٪ تزئینی).`,
    nextCrystals: safeCrystals - price,
    nextOwnedIds: [...nextOwnedIds, item.id],
  };
}

export function toggleEquipCosmetic(
  params: ToggleEquipCosmeticParams,
): EquippedCosmeticsMap {
  const baseEquipped: EquippedCosmeticsMap = {};
  if (params.equipped && typeof params.equipped === 'object') {
    for (const cat of FAIR_CATEGORIES) {
      const value = params.equipped[cat];
      if (typeof value === 'string' && value.length > 0) {
        baseEquipped[cat] = value;
      }
    }
  }

  const item = typeof params.itemId === 'string' ? STORE_CATALOG_BY_ID.get(params.itemId) : undefined;
  if (!item) {
    return baseEquipped;
  }

  const ownedSet = new Set<string>(dedupeStringIds(params.ownedIds));
  if (!ownedSet.has(item.id)) {
    return baseEquipped;
  }

  if (baseEquipped[item.category] === item.id) {
    delete baseEquipped[item.category];
    return baseEquipped;
  }

  baseEquipped[item.category] = item.id;
  return baseEquipped;
}

export function createDefaultFairCosmeticStoreState(): FairCosmeticStorePersistedState {
  return {
    schemaVersion: 2,
    cosmeticCrystals: DEFAULT_FAIR_COSMETIC_CRYSTALS,
    ownedCosmeticIds: [],
    equippedCosmetics: {},
  };
}

export function sanitizeFairCosmeticStoreState(
  raw: unknown,
): FairCosmeticStorePersistedState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultFairCosmeticStoreState();
  }

  const candidate = raw as Partial<FairCosmeticStorePersistedState>;
  const cosmeticCrystals = sanitizeNonNegativeInt(
    candidate.cosmeticCrystals,
    DEFAULT_FAIR_COSMETIC_CRYSTALS,
  );

  const ownedCosmeticIds: string[] = [];
  const ownedSet = new Set<string>();
  if (Array.isArray(candidate.ownedCosmeticIds)) {
    for (const id of candidate.ownedCosmeticIds) {
      if (typeof id === 'string' && STORE_CATALOG_BY_ID.has(id) && !ownedSet.has(id)) {
        ownedSet.add(id);
        ownedCosmeticIds.push(id);
      }
    }
  }

  const equippedCosmetics: EquippedCosmeticsMap = {};
  if (candidate.equippedCosmetics && typeof candidate.equippedCosmetics === 'object') {
    for (const cat of FAIR_CATEGORIES) {
      const equippedId = candidate.equippedCosmetics[cat];
      if (typeof equippedId === 'string' && ownedSet.has(equippedId)) {
        const spec = STORE_CATALOG_BY_ID.get(equippedId);
        if (spec && spec.category === cat) {
          equippedCosmetics[cat] = equippedId;
        }
      }
    }
  }

  return {
    schemaVersion: 2,
    cosmeticCrystals,
    ownedCosmeticIds,
    equippedCosmetics,
  };
}

export function loadFairCosmeticStoreState(): FairCosmeticStorePersistedState {
  if (typeof window === 'undefined') {
    return createDefaultFairCosmeticStoreState();
  }
  try {
    const serialized = window.localStorage.getItem(FAIR_COSMETIC_STORE_STORAGE_KEY);
    if (!serialized) {
      return createDefaultFairCosmeticStoreState();
    }
    return sanitizeFairCosmeticStoreState(JSON.parse(serialized));
  } catch {
    return createDefaultFairCosmeticStoreState();
  }
}

export function saveFairCosmeticStoreState(
  state: FairCosmeticStorePersistedState,
): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const sanitized = sanitizeFairCosmeticStoreState(state);
    window.localStorage.setItem(
      FAIR_COSMETIC_STORE_STORAGE_KEY,
      JSON.stringify(sanitized),
    );
  } catch {
    // Ignore storage quota or restricted browser mode errors safely.
  }
}

// ============================================================================
// Backward-Compatible Legacy Exports (preserved so existing modals & GamePage
// props/exports remain 100% intact without breaking any caller)
// ============================================================================

export type CosmeticCategoryId =
  | 'capital_skin'
  | 'race_hero_skin'
  | 'dao_vfx'
  | 'planet_atmosphere';

export type LegacyCosmeticRarity = 'rare' | 'epic' | 'mythic';

export interface LegacyCosmeticItemSpec {
  id: string;
  category: CosmeticCategoryId;
  nameFa: string;
  descriptionFa: string;
  rarity: LegacyCosmeticRarity;
  priceShards: number;
  storeSkuId: string;
  primaryHex: string;
  accentHex: string;
  atmosphereHex?: string;
  isDefaultFree?: boolean;
}

export interface PlayerCosmeticsState {
  cosmicShards: number;
  ownedIds: string[];
  equippedByCategory: Record<CosmeticCategoryId, string>;
}

export interface CosmeticActionResult {
  ok: boolean;
  nextState: PlayerCosmeticsState;
  messageFa: string;
}

export interface ActiveCosmeticVisualTheme {
  capitalPrimaryHex: string;
  capitalAccentHex: string;
  daoVfxHex: string;
  atmosphereTintHex: string | null;
  activeTitlesFa: string[];
}

export const COSMETIC_STORAGE_KEY = 'takvin_cosmetics_v1';
export const WELCOME_COSMIC_SHARDS = 150;

const LEGACY_CATEGORY_ORDER: readonly CosmeticCategoryId[] = Object.freeze([
  'capital_skin',
  'race_hero_skin',
  'dao_vfx',
  'planet_atmosphere',
]);

const LEGACY_COSMETIC_CATALOG: readonly LegacyCosmeticItemSpec[] = Object.freeze([
  Object.freeze({
    id: 'capital_classic_marble',
    category: 'capital_skin',
    nameFa: 'سنگ‌مرمر کلاسیک (پیش‌فرض)',
    descriptionFa: 'معماری اصیل مرمرین پایتخت با ستون‌های متعادل و نورپردازی طبیعی.',
    rarity: 'rare',
    priceShards: 0,
    storeSkuId: 'cosmetic.capital.classic_marble',
    primaryHex: '#E8E2D5',
    accentHex: '#B89B5E',
    isDefaultFree: true,
  }),
  Object.freeze({
    id: 'capital_sassanian_gold',
    category: 'capital_skin',
    nameFa: 'کاخ طلایی ساسانی',
    descriptionFa: 'ایوان‌های زراندود و گنبدهای باشکوه با الهام از شکوه معماری ایران باستان.',
    rarity: 'epic',
    priceShards: 120,
    storeSkuId: 'cosmetic.capital.sassanian_gold',
    primaryHex: '#D9A441',
    accentHex: '#8C3B2B',
  }),
  Object.freeze({
    id: 'capital_astral_citadel',
    category: 'capital_skin',
    nameFa: 'ارگ کریستالی اختری',
    descriptionFa: 'برج‌های بلورین شفاف با درخشش نیلی که نور ستارگان را بازتاب می‌دهند.',
    rarity: 'mythic',
    priceShards: 240,
    storeSkuId: 'cosmetic.capital.astral_citadel',
    primaryHex: '#6EC8FF',
    accentHex: '#A78BFA',
  }),
  Object.freeze({
    id: 'hero_standard_robe',
    category: 'race_hero_skin',
    nameFa: 'ردای استاندارد نژادی (پیش‌فرض)',
    descriptionFa: 'پوشش رسمی و متمایز رهبران هر نژاد بدون تغییر در ویژگی‌های نبرد.',
    rarity: 'rare',
    priceShards: 0,
    storeSkuId: 'cosmetic.hero.standard_robe',
    primaryHex: '#4F6D7A',
    accentHex: '#C0D6DF',
    isDefaultFree: true,
  }),
  Object.freeze({
    id: 'hero_golden_guardian_armor',
    category: 'race_hero_skin',
    nameFa: 'زره زرین نگهبانان',
    descriptionFa: 'زره تشریفاتی با نقش‌ونگارهای طلایی درخشان، کاملاً نمایشی و افتخاری.',
    rarity: 'epic',
    priceShards: 110,
    storeSkuId: 'cosmetic.hero.golden_guardian_armor',
    primaryHex: '#E5B84B',
    accentHex: '#FFF1C1',
  }),
  Object.freeze({
    id: 'hero_architect_star_cloak',
    category: 'race_hero_skin',
    nameFa: 'شنل ستاره‌ای معمار',
    descriptionFa: 'شنل ابریشمی با بافت کهکشانی و رد نورهای ریز آسمانی هنگام حرکت.',
    rarity: 'mythic',
    priceShards: 220,
    storeSkuId: 'cosmetic.hero.architect_star_cloak',
    primaryHex: '#3B2F63',
    accentHex: '#7CE8FF',
  }),
  Object.freeze({
    id: 'dao_classic_aura',
    category: 'dao_vfx',
    nameFa: 'هاله کلاسیک دائو (پیش‌فرض)',
    descriptionFa: 'جریان متعادل و شفاف انرژی دائو با ذرات نورانی استاندارد.',
    rarity: 'rare',
    priceShards: 0,
    storeSkuId: 'cosmetic.dao.classic_aura',
    primaryHex: '#38BDF8',
    accentHex: '#BAE6FD',
    isDefaultFree: true,
  }),
  Object.freeze({
    id: 'dao_cosmic_indigo_flames',
    category: 'dao_vfx',
    nameFa: 'شعله‌های نیلی کیهانی',
    descriptionFa: 'زبانه‌های آرام آتش نیلی و بنفش که جلوه‌ای شکوهمند به هاله دائو می‌دهد.',
    rarity: 'epic',
    priceShards: 100,
    storeSkuId: 'cosmetic.dao.cosmic_indigo_flames',
    primaryHex: '#6366F1',
    accentHex: '#C084FC',
  }),
  Object.freeze({
    id: 'dao_eternal_light_blossoms',
    category: 'dao_vfx',
    nameFa: 'شکوفه‌های نورانی ابدی',
    descriptionFa: 'گلبرگ‌های درخشان طلایی و مرواریدی که در اطراف قلمرو شناور می‌شوند.',
    rarity: 'mythic',
    priceShards: 210,
    storeSkuId: 'cosmetic.dao.eternal_light_blossoms',
    primaryHex: '#F9A8D4',
    accentHex: '#FDE68A',
  }),
  Object.freeze({
    id: 'atmosphere_natural_sky',
    category: 'planet_atmosphere',
    nameFa: 'آسمان طبیعی سیاره (پیش‌فرض)',
    descriptionFa: 'جو طبیعی و بدون فیلتر رنگی اضافه برای نمایش اصیل اقلیم سیاره.',
    rarity: 'rare',
    priceShards: 0,
    storeSkuId: 'cosmetic.atmosphere.natural_sky',
    primaryHex: '#7DD3FC',
    accentHex: '#E0F2FE',
    isDefaultFree: true,
  }),
  Object.freeze({
    id: 'atmosphere_emerald_aurora',
    category: 'planet_atmosphere',
    nameFa: 'شفق قطبی زمردین',
    descriptionFa: 'پرده نورانی سبز زمردین و فیروزه‌ای در افق بالای سیاره.',
    rarity: 'epic',
    priceShards: 130,
    storeSkuId: 'cosmetic.atmosphere.emerald_aurora',
    primaryHex: '#10B981',
    accentHex: '#6EE7B7',
    atmosphereHex: '#10B981',
  }),
  Object.freeze({
    id: 'atmosphere_imperial_ruby_dusk',
    category: 'planet_atmosphere',
    nameFa: 'غروب یاقوتی شاهنشاهی',
    descriptionFa: 'ته‌رنگ باشکوه یاقوتی و کهربایی در جو سیاره، الهام‌گرفته از غروب‌های افسانه‌ای.',
    rarity: 'mythic',
    priceShards: 230,
    storeSkuId: 'cosmetic.atmosphere.imperial_ruby_dusk',
    primaryHex: '#E11D48',
    accentHex: '#FDBA74',
    atmosphereHex: '#BE123C',
  }),
]);

const LEGACY_CATALOG_BY_ID: ReadonlyMap<string, LegacyCosmeticItemSpec> = new Map(
  LEGACY_COSMETIC_CATALOG.map((item) => [item.id, item]),
);

const DEFAULT_EQUIPPED_BY_CATEGORY: Readonly<Record<CosmeticCategoryId, string>> = Object.freeze({
  capital_skin: 'capital_classic_marble',
  race_hero_skin: 'hero_standard_robe',
  dao_vfx: 'dao_classic_aura',
  planet_atmosphere: 'atmosphere_natural_sky',
});

const DEFAULT_FREE_IDS: readonly string[] = Object.freeze(
  LEGACY_COSMETIC_CATALOG.filter((item) => item.isDefaultFree === true).map((item) => item.id),
);

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

function createDefaultPlayerCosmeticsState(): PlayerCosmeticsState {
  return {
    cosmicShards: WELCOME_COSMIC_SHARDS,
    ownedIds: [...DEFAULT_FREE_IDS],
    equippedByCategory: { ...DEFAULT_EQUIPPED_BY_CATEGORY },
  };
}

function sanitizePlayerCosmeticsState(raw: unknown): PlayerCosmeticsState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultPlayerCosmeticsState();
  }

  const candidate = raw as Partial<PlayerCosmeticsState>;
  const cosmicShards = sanitizeNonNegativeInt(candidate.cosmicShards, WELCOME_COSMIC_SHARDS);

  const ownedSet = new Set<string>(DEFAULT_FREE_IDS);
  if (Array.isArray(candidate.ownedIds)) {
    for (const id of candidate.ownedIds) {
      if (typeof id === 'string' && LEGACY_CATALOG_BY_ID.has(id)) {
        ownedSet.add(id);
      }
    }
  }

  const rawEquipped =
    candidate.equippedByCategory && typeof candidate.equippedByCategory === 'object'
      ? (candidate.equippedByCategory as Partial<Record<CosmeticCategoryId, unknown>>)
      : {};

  const equippedByCategory: Record<CosmeticCategoryId, string> = {
    ...DEFAULT_EQUIPPED_BY_CATEGORY,
  };

  for (const category of LEGACY_CATEGORY_ORDER) {
    const equippedId = rawEquipped[category];
    if (typeof equippedId === 'string' && ownedSet.has(equippedId)) {
      const spec = LEGACY_CATALOG_BY_ID.get(equippedId);
      if (spec && spec.category === category) {
        equippedByCategory[category] = equippedId;
      }
    }
  }

  return {
    cosmicShards,
    ownedIds: Array.from(ownedSet),
    equippedByCategory,
  };
}

function resolveEquippedSpec(
  state: PlayerCosmeticsState,
  category: CosmeticCategoryId,
): LegacyCosmeticItemSpec {
  const ownedSet = new Set<string>([...DEFAULT_FREE_IDS, ...(state?.ownedIds ?? [])]);
  const equippedId = state?.equippedByCategory?.[category];
  if (typeof equippedId === 'string' && ownedSet.has(equippedId)) {
    const item = LEGACY_CATALOG_BY_ID.get(equippedId);
    if (item && item.category === category) {
      return item;
    }
  }
  return LEGACY_CATALOG_BY_ID.get(DEFAULT_EQUIPPED_BY_CATEGORY[category])!;
}

export function getCosmeticCatalog(): readonly LegacyCosmeticItemSpec[] {
  return LEGACY_COSMETIC_CATALOG;
}

export function loadPlayerCosmeticsState(): PlayerCosmeticsState {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return createDefaultPlayerCosmeticsState();
  }

  try {
    const serialized = storage.getItem(COSMETIC_STORAGE_KEY);
    if (!serialized) {
      return createDefaultPlayerCosmeticsState();
    }
    const parsed: unknown = JSON.parse(serialized);
    return sanitizePlayerCosmeticsState(parsed);
  } catch {
    return createDefaultPlayerCosmeticsState();
  }
}

export function savePlayerCosmeticsState(state: PlayerCosmeticsState): void {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return;
  }

  try {
    const sanitized = sanitizePlayerCosmeticsState(state);
    storage.setItem(COSMETIC_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Safely ignore storage quota or privacy-mode errors.
  }
}

export function purchaseCosmeticItem(
  state: PlayerCosmeticsState,
  itemId: string,
): CosmeticActionResult {
  const item = LEGACY_CATALOG_BY_ID.get(itemId);
  if (!item) {
    return {
      ok: false,
      nextState: state,
      messageFa: 'آیتم تزئینی مورد نظر در فروشگاه یافت نشد.',
    };
  }

  const ownedSet = new Set<string>([...DEFAULT_FREE_IDS, ...(state.ownedIds ?? [])]);
  if (item.isDefaultFree || ownedSet.has(item.id)) {
    return {
      ok: false,
      nextState: state,
      messageFa: `آیتم «${item.nameFa}» از قبل در مجموعه شما وجود دارد.`,
    };
  }

  if (!Number.isFinite(state.cosmicShards) || state.cosmicShards < 0) {
    return {
      ok: false,
      nextState: state,
      messageFa: 'موجودی خرده‌های کیهانی نامعتبر است.',
    };
  }

  if (!Number.isFinite(item.priceShards) || item.priceShards < 0) {
    return {
      ok: false,
      nextState: state,
      messageFa: 'قیمت آیتم تزئینی نامعتبر است.',
    };
  }

  const currentShards = Math.floor(state.cosmicShards);
  const priceShards = Math.floor(item.priceShards);

  if (currentShards < priceShards) {
    const deficit = priceShards - currentShards;
    return {
      ok: false,
      nextState: state,
      messageFa: `خرده‌های کیهانی کافی نیست؛ برای باز کردن «${item.nameFa}» به ${deficit} خرده دیگر نیاز دارید.`,
    };
  }

  ownedSet.add(item.id);
  const nextState: PlayerCosmeticsState = mergeCosmeticPurchaseSafely(
    state as unknown as Record<string, unknown>,
    {
      cosmicShards: currentShards - priceShards,
      ownedIds: Array.from(ownedSet),
      equippedByCategory: { ...state.equippedByCategory },
    },
  ) as unknown as PlayerCosmeticsState;

  return {
    ok: true,
    nextState,
    messageFa: `آیتم تزئینی «${item.nameFa}» با موفقیت باز شد.`,
  };
}

export function equipCosmeticItem(
  state: PlayerCosmeticsState,
  itemId: string,
): CosmeticActionResult {
  const item = LEGACY_CATALOG_BY_ID.get(itemId);
  if (!item) {
    return {
      ok: false,
      nextState: state,
      messageFa: 'آیتم تزئینی انتخاب‌شده معتبر نیست.',
    };
  }

  const ownedSet = new Set<string>([...DEFAULT_FREE_IDS, ...(state.ownedIds ?? [])]);
  if (!item.isDefaultFree && !ownedSet.has(item.id)) {
    return {
      ok: false,
      nextState: state,
      messageFa: `ابتدا باید «${item.nameFa}» را از فروشگاه باز کنید.`,
    };
  }

  if (state.equippedByCategory?.[item.category] === item.id) {
    return {
      ok: true,
      nextState: state,
      messageFa: `«${item.nameFa}» هم‌اکنون فعال است.`,
    };
  }

  const nextState: PlayerCosmeticsState = mergeCosmeticPurchaseSafely(
    state as unknown as Record<string, unknown>,
    {
      cosmicShards: sanitizeNonNegativeInt(state.cosmicShards, 0),
      ownedIds: Array.from(ownedSet),
      equippedByCategory: {
        ...DEFAULT_EQUIPPED_BY_CATEGORY,
        ...state.equippedByCategory,
        [item.category]: item.id,
      },
    },
  ) as unknown as PlayerCosmeticsState;

  return {
    ok: true,
    nextState,
    messageFa: `نمای تزئینی «${item.nameFa}» با موفقیت فعال شد.`,
  };
}

export function getActiveCosmeticVisualTheme(
  state: PlayerCosmeticsState,
): ActiveCosmeticVisualTheme {
  const capital = resolveEquippedSpec(state, 'capital_skin');
  const hero = resolveEquippedSpec(state, 'race_hero_skin');
  const dao = resolveEquippedSpec(state, 'dao_vfx');
  const atmosphere = resolveEquippedSpec(state, 'planet_atmosphere');

  return {
    capitalPrimaryHex: capital.primaryHex,
    capitalAccentHex: capital.accentHex,
    daoVfxHex: dao.primaryHex,
    atmosphereTintHex: atmosphere.atmosphereHex ?? null,
    activeTitlesFa: [
      capital.nameFa,
      hero.nameFa,
      dao.nameFa,
      atmosphere.nameFa,
    ],
  };
}
