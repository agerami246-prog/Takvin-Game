/**
 * @file iranShahrAssetLoaderEngine.ts
 * @description Pure deterministic asset loader, portrait coverage, HUD palette tokens,
 * and fallback registry for Iran-Shahr 2D textures, turquoise tiles, lapis-gold borders,
 * brick patterns, and hero/monument portraits (Roadmap 3, Phases 4 & 47).
 * Fully offline-first, schemaVersion: 2 compatible, zero side effects on import.
 */

import type { LiteraryPortraitId } from './iranShahrLiteraryEngine';

export interface IranShahrTextureAsset {
  id: string;
  nameFa: string;
  category: 'brick' | 'turquoise_tile' | 'portrait' | 'monument_icon';
  fallbackColor: string;
  assetPath: string;
  isLoaded: boolean;
}

export type IranShahrExtendedPortraitId =
  | LiteraryPortraitId
  | 'gundishapur_sage'
  | 'white_demon'
  | 'siavash'
  | 'zal'
  | 'kaveh'
  | 'arash';

export interface IranShahrPortraitMeta {
  readonly id: IranShahrExtendedPortraitId;
  readonly nameFa: string;
  readonly glyph: string;
  readonly fallbackColor: string;
  readonly gradientClass: string;
  readonly accentClass: string;
  readonly assetPath: string;
  readonly isAvailable: boolean;
}

export const IRANSHAHR_PORTRAIT_IDS: readonly LiteraryPortraitId[] = Object.freeze([
  'simurgh',
  'rostam',
  'cyrus',
  'ferdowsi',
  'saadi',
  'rumi',
  'hafez',
  'khajeh_nasir',
  'master_architect',
]);

export const IRANSHAHR_EXTENDED_PORTRAIT_IDS: readonly IranShahrExtendedPortraitId[] = Object.freeze([
  ...IRANSHAHR_PORTRAIT_IDS,
  'gundishapur_sage',
  'white_demon',
  'siavash',
  'zal',
  'kaveh',
  'arash',
]);

export const IRANSHAHR_PORTRAIT_CATALOG: Readonly<
  Record<LiteraryPortraitId, IranShahrPortraitMeta>
> = Object.freeze({
  simurgh: {
    id: 'simurgh',
    nameFa: 'سیمرغ',
    glyph: 'س',
    fallbackColor: '#0d9488',
    gradientClass: 'from-amber-700 via-teal-800 to-indigo-950',
    accentClass: 'text-amber-200',
    assetPath: '/assets/iran_shahr/portraits/simurgh.png',
    isAvailable: true,
  },
  rostam: {
    id: 'rostam',
    nameFa: 'رستم',
    glyph: 'ر',
    fallbackColor: '#d97706',
    gradientClass: 'from-amber-800 via-stone-800 to-slate-950',
    accentClass: 'text-amber-300',
    assetPath: '/assets/iran_shahr/portraits/rostam.png',
    isAvailable: true,
  },
  cyrus: {
    id: 'cyrus',
    nameFa: 'کوروش',
    glyph: 'ک',
    fallbackColor: '#0891b2',
    gradientClass: 'from-cyan-900 via-teal-900 to-slate-950',
    accentClass: 'text-teal-200',
    assetPath: '/assets/iran_shahr/portraits/cyrus.png',
    isAvailable: true,
  },
  ferdowsi: {
    id: 'ferdowsi',
    nameFa: 'فردوسی',
    glyph: 'ف',
    fallbackColor: '#1e3a8a',
    gradientClass: 'from-teal-900 via-indigo-950 to-slate-950',
    accentClass: 'text-amber-200',
    assetPath: '/assets/iran_shahr/portraits/ferdowsi.png',
    isAvailable: true,
  },
  saadi: {
    id: 'saadi',
    nameFa: 'سعدی',
    glyph: 'ع',
    fallbackColor: '#047857',
    gradientClass: 'from-emerald-900 via-teal-950 to-slate-950',
    accentClass: 'text-emerald-200',
    assetPath: '/assets/iran_shahr/portraits/saadi.png',
    isAvailable: true,
  },
  rumi: {
    id: 'rumi',
    nameFa: 'مولانا',
    glyph: 'م',
    fallbackColor: '#312e81',
    gradientClass: 'from-indigo-900 via-sky-950 to-slate-950',
    accentClass: 'text-amber-100',
    assetPath: '/assets/iran_shahr/portraits/rumi.png',
    isAvailable: true,
  },
  hafez: {
    id: 'hafez',
    nameFa: 'حافظ',
    glyph: 'ح',
    fallbackColor: '#0f766e',
    gradientClass: 'from-teal-800 via-emerald-950 to-indigo-950',
    accentClass: 'text-teal-100',
    assetPath: '/assets/iran_shahr/portraits/hafez.png',
    isAvailable: true,
  },
  khajeh_nasir: {
    id: 'khajeh_nasir',
    nameFa: 'خواجه نصیر',
    glyph: 'خ',
    fallbackColor: '#0369a1',
    gradientClass: 'from-sky-900 via-indigo-950 to-slate-950',
    accentClass: 'text-cyan-200',
    assetPath: '/assets/iran_shahr/portraits/khajeh_nasir.png',
    isAvailable: true,
  },
  master_architect: {
    id: 'master_architect',
    nameFa: 'معمار شهر',
    glyph: 'م',
    fallbackColor: '#b45309',
    gradientClass: 'from-amber-800 via-teal-900 to-slate-950',
    accentClass: 'text-amber-200',
    assetPath: '/assets/iran_shahr/portraits/master_architect.png',
    isAvailable: true,
  },
});

export const IRANSHAHR_EXTENDED_PORTRAIT_CATALOG: Readonly<
  Record<IranShahrExtendedPortraitId, IranShahrPortraitMeta>
> = Object.freeze({
  ...IRANSHAHR_PORTRAIT_CATALOG,
  gundishapur_sage: {
    id: 'gundishapur_sage',
    nameFa: 'حکیم جندی‌شاپور',
    glyph: 'ج',
    fallbackColor: '#0f766e',
    gradientClass: 'from-teal-900 via-emerald-950 to-slate-950',
    accentClass: 'text-emerald-200',
    assetPath: '/assets/iran_shahr/portraits/gundishapur_sage.png',
    isAvailable: false,
  },
  white_demon: {
    id: 'white_demon',
    nameFa: 'دیو سپید',
    glyph: 'د',
    fallbackColor: '#475569',
    gradientClass: 'from-slate-700 via-rose-950 to-slate-950',
    accentClass: 'text-slate-100',
    assetPath: '/assets/iran_shahr/portraits/white_demon.png',
    isAvailable: true,
  },
  siavash: {
    id: 'siavash',
    nameFa: 'سیاوش',
    glyph: 'ش',
    fallbackColor: '#9f1239',
    gradientClass: 'from-rose-900 via-amber-950 to-slate-950',
    accentClass: 'text-amber-200',
    assetPath: '/assets/iran_shahr/portraits/siavash.png',
    isAvailable: false,
  },
  zal: {
    id: 'zal',
    nameFa: 'زال زر',
    glyph: 'ز',
    fallbackColor: '#4f46e5',
    gradientClass: 'from-indigo-900 via-slate-800 to-amber-950',
    accentClass: 'text-amber-100',
    assetPath: '/assets/iran_shahr/portraits/zal.png',
    isAvailable: false,
  },
  kaveh: {
    id: 'kaveh',
    nameFa: 'کاوه آهنگر',
    glyph: 'و',
    fallbackColor: '#b45309',
    gradientClass: 'from-amber-900 via-stone-900 to-slate-950',
    accentClass: 'text-amber-300',
    assetPath: '/assets/iran_shahr/portraits/kaveh.png',
    isAvailable: false,
  },
  arash: {
    id: 'arash',
    nameFa: 'آرش کمانگیر',
    glyph: 'آ',
    fallbackColor: '#0369a1',
    gradientClass: 'from-sky-900 via-blue-950 to-slate-950',
    accentClass: 'text-sky-200',
    assetPath: '/assets/iran_shahr/portraits/arash.png',
    isAvailable: false,
  },
});

export const IRANSHAHR_HUD_PALETTE = Object.freeze({
  turquoise: '#14b8a6',
  lapis: '#1e3a8a',
  antiqueGold: '#fbbf24',
  nightSurface: '#050b18',
});

export const IRANSHAHR_ASSET_REGISTRY: Record<string, IranShahrTextureAsset> = {
  brick_clay: {
    id: 'brick_clay',
    nameFa: 'خشت و آجر باستانی',
    category: 'brick',
    fallbackColor: '#b45309',
    assetPath: '/assets/iran_shahr/brick_clay.png',
    isLoaded: true,
  },
  turquoise_tile: {
    id: 'turquoise_tile',
    nameFa: 'کاشی فیروزه‌ای اصیل',
    category: 'turquoise_tile',
    fallbackColor: '#0d9488',
    assetPath: '/assets/iran_shahr/turquoise_tile.png',
    isLoaded: true,
  },
  lapis_lazuli_tile: {
    id: 'lapis_lazuli_tile',
    nameFa: 'کاشی لاجوردی تخت‌جمشید',
    category: 'turquoise_tile',
    fallbackColor: '#1e3a8a',
    assetPath: '/assets/iran_shahr/lapis_lazuli_tile.png',
    isLoaded: false,
  },
  gold_arabesque_border: {
    id: 'gold_arabesque_border',
    nameFa: 'حاشیه اسلیمی طلایی',
    category: 'monument_icon',
    fallbackColor: '#fbbf24',
    assetPath: '/assets/iran_shahr/gold_arabesque_border.png',
    isLoaded: false,
  },
  rostam_portrait: {
    id: 'rostam_portrait',
    nameFa: 'پرتره پهلوان (رستم دستان)',
    category: 'portrait',
    fallbackColor: '#d97706',
    assetPath: '/assets/iran_shahr/portraits/rostam.png',
    isLoaded: true,
  },
  simurgh_portrait: {
    id: 'simurgh_portrait',
    nameFa: 'پرتره سیمرغ نورین',
    category: 'portrait',
    fallbackColor: '#0d9488',
    assetPath: '/assets/iran_shahr/portraits/simurgh.png',
    isLoaded: true,
  },
  cyrus_portrait: {
    id: 'cyrus_portrait',
    nameFa: 'پرتره کوروش بزرگ',
    category: 'portrait',
    fallbackColor: '#0891b2',
    assetPath: '/assets/iran_shahr/portraits/cyrus.png',
    isLoaded: true,
  },
  ferdowsi_portrait: {
    id: 'ferdowsi_portrait',
    nameFa: 'پرتره حکیم فردوسی',
    category: 'portrait',
    fallbackColor: '#1e3a8a',
    assetPath: '/assets/iran_shahr/portraits/ferdowsi.png',
    isLoaded: true,
  },
  saadi_portrait: {
    id: 'saadi_portrait',
    nameFa: 'پرتره شیخ اجل سعدی',
    category: 'portrait',
    fallbackColor: '#047857',
    assetPath: '/assets/iran_shahr/portraits/saadi.png',
    isLoaded: true,
  },
  rumi_portrait: {
    id: 'rumi_portrait',
    nameFa: 'پرتره مولانا جلال‌الدین',
    category: 'portrait',
    fallbackColor: '#312e81',
    assetPath: '/assets/iran_shahr/portraits/rumi.png',
    isLoaded: true,
  },
  hafez_portrait: {
    id: 'hafez_portrait',
    nameFa: 'پرتره لسان‌الغیب حافظ',
    category: 'portrait',
    fallbackColor: '#0f766e',
    assetPath: '/assets/iran_shahr/portraits/hafez.png',
    isLoaded: true,
  },
  khajeh_nasir_portrait: {
    id: 'khajeh_nasir_portrait',
    nameFa: 'پرتره خواجه نصیرالدین طوسی',
    category: 'portrait',
    fallbackColor: '#0369a1',
    assetPath: '/assets/iran_shahr/portraits/khajeh_nasir.png',
    isLoaded: true,
  },
  master_architect_portrait: {
    id: 'master_architect_portrait',
    nameFa: 'پرتره معمار ایران‌شهر',
    category: 'portrait',
    fallbackColor: '#b45309',
    assetPath: '/assets/iran_shahr/portraits/master_architect.png',
    isLoaded: true,
  },
  gundishapur_sage_portrait: {
    id: 'gundishapur_sage_portrait',
    nameFa: 'پرتره حکیم جندی‌شاپور',
    category: 'portrait',
    fallbackColor: '#0f766e',
    assetPath: '/assets/iran_shahr/portraits/gundishapur_sage.png',
    isLoaded: false,
  },
  white_demon_portrait: {
    id: 'white_demon_portrait',
    nameFa: 'پرتره دیو سپید مازندران',
    category: 'portrait',
    fallbackColor: '#475569',
    assetPath: '/assets/iran_shahr/portraits/white_demon.png',
    isLoaded: true,
  },
  siavash_portrait: {
    id: 'siavash_portrait',
    nameFa: 'پرتره سیاوش (شاهنامه)',
    category: 'portrait',
    fallbackColor: '#9f1239',
    assetPath: '/assets/iran_shahr/portraits/siavash.png',
    isLoaded: false,
  },
  zal_portrait: {
    id: 'zal_portrait',
    nameFa: 'پرتره زال زر (شاهنامه)',
    category: 'portrait',
    fallbackColor: '#4f46e5',
    assetPath: '/assets/iran_shahr/portraits/zal.png',
    isLoaded: false,
  },
  kaveh_portrait: {
    id: 'kaveh_portrait',
    nameFa: 'پرتره کاوه آهنگر',
    category: 'portrait',
    fallbackColor: '#b45309',
    assetPath: '/assets/iran_shahr/portraits/kaveh.png',
    isLoaded: false,
  },
  arash_portrait: {
    id: 'arash_portrait',
    nameFa: 'پرتره آرش کمانگیر',
    category: 'portrait',
    fallbackColor: '#0369a1',
    assetPath: '/assets/iran_shahr/portraits/arash.png',
    isLoaded: false,
  },
  simorgh_emblem: {
    id: 'simorgh_emblem',
    nameFa: 'مدالیون سیمرغ نورین',
    category: 'monument_icon',
    fallbackColor: '#f59e0b',
    assetPath: '/assets/iran_shahr/icons/simorgh.png',
    isLoaded: true,
  },
};

export function getIranShahrAsset(assetId: string): IranShahrTextureAsset {
  if (!assetId || typeof assetId !== 'string') {
    return IRANSHAHR_ASSET_REGISTRY.brick_clay!;
  }
  return (
    IRANSHAHR_ASSET_REGISTRY[assetId] || {
      id: assetId,
      nameFa: 'دارایی سفارشی ایران‌شهر',
      category: 'brick',
      fallbackColor: '#78350f',
      assetPath: `/assets/iran_shahr/${assetId}.png`,
      isLoaded: false,
    }
  );
}

export function getIranShahrPortraitMeta(
  portraitId: IranShahrExtendedPortraitId,
): IranShahrPortraitMeta {
  return (
    IRANSHAHR_EXTENDED_PORTRAIT_CATALOG[portraitId] ??
    IRANSHAHR_PORTRAIT_CATALOG.ferdowsi
  );
}

export function isIranShahrPortraitPathAvailable(assetPath: string): boolean {
  if (!assetPath || typeof assetPath !== 'string') return false;
  for (let i = 0; i < IRANSHAHR_EXTENDED_PORTRAIT_IDS.length; i += 1) {
    const id = IRANSHAHR_EXTENDED_PORTRAIT_IDS[i];
    const meta = IRANSHAHR_EXTENDED_PORTRAIT_CATALOG[id];
    if (meta.assetPath === assetPath) {
      return meta.isAvailable;
    }
  }
  return true;
}

export function resolveIranShahrAssetFallbackStyle(assetId: string): {
  backgroundColor: string;
  borderColor: string;
} {
  const asset = getIranShahrAsset(assetId);
  return {
    backgroundColor: asset.fallbackColor,
    borderColor: IRANSHAHR_HUD_PALETTE.antiqueGold,
  };
}

export function resolveIranShahrHudThemeAttr(isIranShahrActive: boolean): 'active' | undefined {
  return isIranShahrActive ? 'active' : undefined;
}

