export type AppLanguage = 'fa' | 'en';
export type TextDirection = 'rtl' | 'ltr';

export const DEFAULT_LANGUAGE: AppLanguage = 'fa';
export const LANGUAGE_STORAGE_KEY = 'takvin_app_language';

export type TranslationKey =
  // App branding
  | 'app_title'
  | 'app_subtitle'
  // Core HUD & resources
  | 'res_food'
  | 'res_materials'
  | 'res_energy'
  | 'res_gold'
  | 'res_population'
  | 'hud_year'
  | 'hud_galaxy_btn'
  | 'hud_save_btn'
  | 'hud_play'
  | 'hud_pause'
  | 'hud_language'
  // Common actions
  | 'action_upgrade'
  | 'action_close'
  | 'action_confirm'
  | 'action_cancel'
  | 'action_skip'
  | 'action_buy'
  | 'action_sell'
  | 'action_active'
  | 'action_locked'
  | 'action_retry'
  // Galaxy & System modal tabs
  | 'tab_overview'
  | 'tab_colonies'
  | 'tab_ships'
  | 'tab_fleets'
  | 'tab_expeditions'
  | 'tab_diplomacy'
  | 'tab_war'
  | 'tab_megastructures'
  | 'tab_weapons'
  | 'tab_sects'
  | 'tab_chronicle'
  | 'tab_crisis'
  | 'tab_multiverse'
  | 'tab_dynamic_world'
  | 'tab_audio_vfx'
  | 'tab_optimization'
  | 'tab_modes_intro'
  | 'tab_release_v1'
  | 'tab_macro_economy'
  | 'tab_justice_security'
  | 'tab_genetics'
  | 'tab_terraforming'
  | 'tab_language'
  // Interpolated templates
  | 'year_label'
  | 'level_label'
  | 'language_switched_notice'
  // Localization settings panel
  | 'lang_name_fa'
  | 'lang_name_en'
  | 'lang_panel_title'
  | 'lang_panel_subtitle'
  | 'lang_active_label'
  | 'lang_direction_label'
  | 'lang_direction_rtl'
  | 'lang_direction_ltr'
  | 'lang_coverage_label'
  | 'lang_preview_title'
  | 'lang_selected_badge';

export const TRANSLATIONS: Record<AppLanguage, Record<TranslationKey, string>> = {
  fa: {
    // App branding
    app_title: 'تکوین: شبیه‌ساز تمدن کیهانی',
    app_subtitle: 'از بذر آفرینش تا امپراتوری کهکشانی',

    // Core HUD & resources
    res_food: 'غذا',
    res_materials: 'مصالح',
    res_energy: 'انرژی',
    res_gold: 'طلا',
    res_population: 'جمعیت',
    hud_year: 'سال',
    hud_galaxy_btn: 'کهکشان',
    hud_save_btn: 'ذخیره',
    hud_play: 'ادامه',
    hud_pause: 'توقف',
    hud_language: 'زبان',

    // Common actions
    action_upgrade: 'ارتقا',
    action_close: 'بستن',
    action_confirm: 'تایید',
    action_cancel: 'انصراف',
    action_skip: 'رد کردن',
    action_buy: 'خرید',
    action_sell: 'فروش',
    action_active: 'فعال',
    action_locked: 'قفل‌شده',
    action_retry: 'تلاش مجدد',

    // Galaxy & System modal tabs
    tab_overview: 'نمای کلی',
    tab_colonies: 'مستعمره‌ها',
    tab_ships: 'کارخانه کشتی‌سازی',
    tab_fleets: 'ناوگان‌ها',
    tab_expeditions: 'سفرهای اکتشافی',
    tab_diplomacy: 'دیپلماسی',
    tab_war: 'نبرد فضایی',
    tab_megastructures: 'ابرسازه‌ها',
    tab_weapons: 'تسلیحات و دفاع',
    tab_sects: 'فرقه‌های تزکیه',
    tab_chronicle: 'سالنامه و نسب‌نامه',
    tab_crisis: 'بحران آخرالزمانی',
    tab_multiverse: 'چندجهانی',
    tab_dynamic_world: 'جهان پویا',
    tab_audio_vfx: 'صدا و جلوه‌های بصری',
    tab_optimization: 'بهینه‌سازی عملکرد',
    tab_modes_intro: 'حالت‌های بازی',
    tab_release_v1: 'آمادگی نسخه ۱.۰',
    tab_macro_economy: 'اقتصاد کلان',
    tab_justice_security: 'عدالت و امنیت',
    tab_genetics: 'مهندسی ژنتیک',
    tab_terraforming: 'زمینی‌سازی و اقلیم',
    tab_language: 'زبان و چیدمان',

    // Interpolated templates
    year_label: 'سال {year}',
    level_label: 'سطح {level}',
    language_switched_notice: 'زبان بازی به {lang} تغییر یافت',

    // Localization settings panel
    lang_name_fa: 'فارسی',
    lang_name_en: 'انگلیسی',
    lang_panel_title: 'تنظیمات زبان و چیدمان',
    lang_panel_subtitle: 'تغییر فوری زبان رابط کاربری و جهت نمایش متن',
    lang_active_label: 'زبان فعال',
    lang_direction_label: 'جهت چیدمان',
    lang_direction_rtl: 'راست‌به‌چپ (RTL)',
    lang_direction_ltr: 'چپ‌به‌راست (LTR)',
    lang_coverage_label: 'پوشش ترجمه',
    lang_preview_title: 'پیش‌نمایش زنده برچسب منابع',
    lang_selected_badge: 'انتخاب‌شده',
  },
  en: {
    // App branding
    app_title: 'Takvin: Cosmic Civilization',
    app_subtitle: 'From the Seed of Genesis to a Galactic Empire',

    // Core HUD & resources
    res_food: 'Food',
    res_materials: 'Materials',
    res_energy: 'Energy',
    res_gold: 'Gold',
    res_population: 'Population',
    hud_year: 'Year',
    hud_galaxy_btn: 'Galaxy',
    hud_save_btn: 'Save',
    hud_play: 'Play',
    hud_pause: 'Pause',
    hud_language: 'Language',

    // Common actions
    action_upgrade: 'Upgrade',
    action_close: 'Close',
    action_confirm: 'Confirm',
    action_cancel: 'Cancel',
    action_skip: 'Skip',
    action_buy: 'Buy',
    action_sell: 'Sell',
    action_active: 'Active',
    action_locked: 'Locked',
    action_retry: 'Retry',

    // Galaxy & System modal tabs
    tab_overview: 'Overview',
    tab_colonies: 'Colonies',
    tab_ships: 'Shipyard',
    tab_fleets: 'Fleets',
    tab_expeditions: 'Expeditions',
    tab_diplomacy: 'Diplomacy',
    tab_war: 'Space Combat',
    tab_megastructures: 'Megastructures',
    tab_weapons: 'Weapons & Defense',
    tab_sects: 'Cultivation Sects',
    tab_chronicle: 'Chronicle & Lineage',
    tab_crisis: 'Apocalypse Crisis',
    tab_multiverse: 'Multiverse',
    tab_dynamic_world: 'Dynamic World',
    tab_audio_vfx: 'Audio & VFX',
    tab_optimization: 'Optimization',
    tab_modes_intro: 'Game Modes',
    tab_release_v1: 'Release v1.0',
    tab_macro_economy: 'Macro Economy',
    tab_justice_security: 'Justice & Security',
    tab_genetics: 'Genetic Engineering',
    tab_terraforming: 'Terraforming & Climate',
    tab_language: 'Language & Layout',

    // Interpolated templates
    year_label: 'Year {year}',
    level_label: 'Level {level}',
    language_switched_notice: 'Game language switched to {lang}',

    // Localization settings panel
    lang_name_fa: 'Persian (فارسی)',
    lang_name_en: 'English',
    lang_panel_title: 'Language & Layout Settings',
    lang_panel_subtitle: 'Switch interface language and reading direction instantly',
    lang_active_label: 'Active Language',
    lang_direction_label: 'Layout Direction',
    lang_direction_rtl: 'Right-to-Left (RTL)',
    lang_direction_ltr: 'Left-to-Right (LTR)',
    lang_coverage_label: 'Translation Coverage',
    lang_preview_title: 'Live Resource Labels Preview',
    lang_selected_badge: 'Selected',
  },
};

export interface LocalizationCoverage {
  totalKeys: number;
  faCount: number;
  enCount: number;
  completenessPercent: number;
}

/**
 * Normalizes any external language input to a supported AppLanguage.
 * Returns 'en' for 'en' or strings starting with 'en' (case-insensitive),
 * otherwise safely defaults to 'fa'.
 */
export function normalizeLanguage(input: unknown): AppLanguage {
  if (typeof input !== 'string') {
    return DEFAULT_LANGUAGE;
  }
  const normalized = input.trim().toLowerCase();
  if (normalized === 'en' || normalized.startsWith('en')) {
    return 'en';
  }
  return DEFAULT_LANGUAGE;
}

/**
 * Returns the text direction ('rtl' for Persian, 'ltr' for English).
 */
export function getLanguageDirection(lang: AppLanguage): TextDirection {
  return normalizeLanguage(lang) === 'en' ? 'ltr' : 'rtl';
}

/**
 * Toggles cleanly between Persian ('fa') and English ('en').
 */
export function toggleAppLanguage(lang: AppLanguage): AppLanguage {
  return normalizeLanguage(lang) === 'en' ? 'fa' : 'en';
}

/**
 * Resolves a translation key for the given language with safe fallback to Persian,
 * and replaces `{paramName}` placeholders when `params` is provided.
 */
export function t(
  key: TranslationKey,
  lang: AppLanguage,
  params?: Record<string, string | number>,
): string {
  const safeLang = normalizeLanguage(lang);
  const localized = TRANSLATIONS[safeLang]?.[key];
  const fallback = TRANSLATIONS[DEFAULT_LANGUAGE]?.[key];
  const template =
    typeof localized === 'string' && localized.length > 0
      ? localized
      : typeof fallback === 'string'
        ? fallback
        : String(key ?? '');

  if (!params || typeof params !== 'object') {
    return template;
  }

  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, token: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, token)) {
      return match;
    }
    const raw = params[token];
    if (raw === null || raw === undefined) {
      return '';
    }
    if (typeof raw === 'number') {
      return Number.isFinite(raw) ? String(raw) : '0';
    }
    return String(raw);
  });
}

/**
 * Picks between inline Persian and English strings for the active language.
 */
export function pickLocalizedText(
  fa: string,
  en: string,
  lang: AppLanguage,
): string {
  const safeFa = typeof fa === 'string' ? fa : '';
  const safeEn = typeof en === 'string' ? en : '';
  return normalizeLanguage(lang) === 'en' ? safeEn : safeFa;
}

/**
 * Formats numbers using 'fa-IR' for Persian and 'en-US' for English,
 * safely guarding against NaN, Infinity, -Infinity, and non-numeric inputs.
 */
export function formatLocalizedNumber(
  value: number,
  lang: AppLanguage,
): string {
  const safeLang = normalizeLanguage(lang);
  const locale = safeLang === 'en' ? 'en-US' : 'fa-IR';

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return safeLang === 'en' ? '0' : '۰';
  }

  const normalizedValue = Object.is(value, -0) ? 0 : value;
  try {
    return new Intl.NumberFormat(locale).format(normalizedValue);
  } catch {
    if (safeLang === 'en') {
      return String(normalizedValue);
    }
    return String(normalizedValue).replace(
      /\d/g,
      (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)] ?? digit,
    );
  }
}

/**
 * Computes exact dictionary parity and completeness percentage (0..100).
 */
export function getLocalizationCoverage(): LocalizationCoverage {
  const faEntries = TRANSLATIONS.fa;
  const enEntries = TRANSLATIONS.en;
  const allKeys = Array.from(
    new Set([...Object.keys(faEntries), ...Object.keys(enEntries)]),
  ) as TranslationKey[];

  const totalKeys = allKeys.length;
  let faCount = 0;
  let enCount = 0;
  let completePairs = 0;

  for (const key of allKeys) {
    const faVal = faEntries[key];
    const enVal = enEntries[key];
    const hasFa = typeof faVal === 'string' && faVal.trim().length > 0;
    const hasEn = typeof enVal === 'string' && enVal.trim().length > 0;
    if (hasFa) faCount += 1;
    if (hasEn) enCount += 1;
    if (hasFa && hasEn) completePairs += 1;
  }

  const completenessPercent =
    totalKeys === 0
      ? 100
      : Math.max(0, Math.min(100, Math.round((completePairs / totalKeys) * 100)));

  return {
    totalKeys,
    faCount,
    enCount,
    completenessPercent,
  };
}
