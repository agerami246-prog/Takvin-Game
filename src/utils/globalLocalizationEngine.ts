import type { AppLanguage } from './i18nEngine';

export type GlobalLocaleId = 'fa' | 'en' | 'ar' | 'tr' | 'zh' | 'es' | 'ru';
export type TextDirection = 'rtl' | 'ltr';

export type GlobalDictionaryKey =
  | 'game_title'
  | 'nav_galaxy'
  | 'nav_empire'
  | 'nav_combat'
  | 'nav_online'
  | 'nav_settings'
  | 'res_food'
  | 'res_materials'
  | 'res_energy'
  | 'res_gold'
  | 'btn_play'
  | 'btn_save'
  | 'era_label'
  | 'market_ready';

export const GLOBAL_DICTIONARY_KEYS: readonly GlobalDictionaryKey[] = [
  'game_title',
  'nav_galaxy',
  'nav_empire',
  'nav_combat',
  'nav_online',
  'nav_settings',
  'res_food',
  'res_materials',
  'res_energy',
  'res_gold',
  'btn_play',
  'btn_save',
  'era_label',
  'market_ready',
] as const;

export const MAX_CUSTOM_OVERRIDES = 25;
export const MAX_LOCALIZATION_LOGS = 10;

export interface GlobalLocaleSpec {
  id: GlobalLocaleId;
  nativeName: string;
  englishName: string;
  direction: TextDirection;
  regionCode: string;
  currencyCode: string;
  currencySymbol: string;
  usesEasternDigits: boolean;
  baseAppLanguage: AppLanguage;
}

export interface LocaleOverrideEntry {
  localeId: GlobalLocaleId;
  key: GlobalDictionaryKey;
  customText: string;
}

export interface LocalizationLogEntry {
  id: string;
  messageFa: string;
  messageEn: string;
  year: number;
}

export interface GlobalLocalizationState {
  activeLocaleId: GlobalLocaleId;
  useNativeDigits: boolean;
  compactNumbersEnabled: boolean;
  autoDetectRegion: boolean;
  customOverrides: LocaleOverrideEntry[];
  switchCount: number;
  recentLogs: LocalizationLogEntry[];
}

export interface LocalizationCoverageReport {
  activeLocale: GlobalLocaleSpec;
  supportedLanguagesCount: number;
  rtlLanguagesCount: number;
  ltrLanguagesCount: number;
  totalDictionaryKeys: number;
  overallCoveragePercent: number;
  overrideCount: number;
  readinessTierFa: string;
  readinessTierEn: string;
}

export const INTERNATIONAL_LOCALES: GlobalLocaleSpec[] = [
  {
    id: 'fa',
    nativeName: 'فارسی',
    englishName: 'Persian',
    direction: 'rtl',
    regionCode: 'IR',
    currencyCode: 'IRT',
    currencySymbol: 'تومان',
    usesEasternDigits: true,
    baseAppLanguage: 'fa',
  },
  {
    id: 'en',
    nativeName: 'English',
    englishName: 'English',
    direction: 'ltr',
    regionCode: 'US',
    currencyCode: 'USD',
    currencySymbol: '$',
    usesEasternDigits: false,
    baseAppLanguage: 'en',
  },
  {
    id: 'ar',
    nativeName: 'العربية',
    englishName: 'Arabic',
    direction: 'rtl',
    regionCode: 'SA',
    currencyCode: 'SAR',
    currencySymbol: 'ر.س',
    usesEasternDigits: true,
    baseAppLanguage: 'en',
  },
  {
    id: 'tr',
    nativeName: 'Türkçe',
    englishName: 'Turkish',
    direction: 'ltr',
    regionCode: 'TR',
    currencyCode: 'TRY',
    currencySymbol: '₺',
    usesEasternDigits: false,
    baseAppLanguage: 'en',
  },
  {
    id: 'zh',
    nativeName: '中文',
    englishName: 'Chinese',
    direction: 'ltr',
    regionCode: 'CN',
    currencyCode: 'CNY',
    currencySymbol: '¥',
    usesEasternDigits: false,
    baseAppLanguage: 'en',
  },
  {
    id: 'es',
    nativeName: 'Español',
    englishName: 'Spanish',
    direction: 'ltr',
    regionCode: 'ES',
    currencyCode: 'EUR',
    currencySymbol: '€',
    usesEasternDigits: false,
    baseAppLanguage: 'en',
  },
  {
    id: 'ru',
    nativeName: 'Русский',
    englishName: 'Russian',
    direction: 'ltr',
    regionCode: 'RU',
    currencyCode: 'RUB',
    currencySymbol: '₽',
    usesEasternDigits: false,
    baseAppLanguage: 'en',
  },
];

export const GLOBAL_UI_DICTIONARY: Record<
  GlobalLocaleId,
  Record<GlobalDictionaryKey, string>
> = {
  fa: {
    game_title: 'تکوین: تمدن کیهانی',
    nav_galaxy: 'کهکشان',
    nav_empire: 'امپراتوری',
    nav_combat: 'نبرد',
    nav_online: 'آنلاین',
    nav_settings: 'تنظیمات',
    res_food: 'غذا',
    res_materials: 'مصالح',
    res_energy: 'انرژی',
    res_gold: 'طلا',
    btn_play: 'ادامه',
    btn_save: 'ذخیره',
    era_label: 'عصر کیهانی',
    market_ready: 'آماده بازار جهانی',
  },
  en: {
    game_title: 'Takvin: Cosmic Civilization',
    nav_galaxy: 'Galaxy',
    nav_empire: 'Empire',
    nav_combat: 'Combat',
    nav_online: 'Online',
    nav_settings: 'Settings',
    res_food: 'Food',
    res_materials: 'Materials',
    res_energy: 'Energy',
    res_gold: 'Gold',
    btn_play: 'Play',
    btn_save: 'Save',
    era_label: 'Cosmic Era',
    market_ready: 'Global Market Ready',
  },
  ar: {
    game_title: 'تكوين: الحضارة الكونية',
    nav_galaxy: 'المجرة',
    nav_empire: 'الإمبراطورية',
    nav_combat: 'القتال',
    nav_online: 'متصل',
    nav_settings: 'الإعدادات',
    res_food: 'الغذاء',
    res_materials: 'المواد',
    res_energy: 'الطاقة',
    res_gold: 'الذهب',
    btn_play: 'العب',
    btn_save: 'حفظ',
    era_label: 'العصر الكوني',
    market_ready: 'جاهز للسوق العالمي',
  },
  tr: {
    game_title: 'Takvin: Kozmik Medeniyet',
    nav_galaxy: 'Galaksi',
    nav_empire: 'İmparatorluk',
    nav_combat: 'Savaş',
    nav_online: 'Çevrimiçi',
    nav_settings: 'Ayarlar',
    res_food: 'Yiyecek',
    res_materials: 'Malzeme',
    res_energy: 'Enerji',
    res_gold: 'Altın',
    btn_play: 'Oyna',
    btn_save: 'Kaydet',
    era_label: 'Kozmik Çağ',
    market_ready: 'Küresel Pazara Hazır',
  },
  zh: {
    game_title: '天演：宇宙文明',
    nav_galaxy: '星系',
    nav_empire: '帝国',
    nav_combat: '战斗',
    nav_online: '联机',
    nav_settings: '设置',
    res_food: '食物',
    res_materials: '材料',
    res_energy: '能量',
    res_gold: '黄金',
    btn_play: '开始',
    btn_save: '保存',
    era_label: '宇宙纪元',
    market_ready: '全球市场就绪',
  },
  es: {
    game_title: 'Takvin: Civilización Cósmica',
    nav_galaxy: 'Galaxia',
    nav_empire: 'Imperio',
    nav_combat: 'Combate',
    nav_online: 'En línea',
    nav_settings: 'Ajustes',
    res_food: 'Comida',
    res_materials: 'Materiales',
    res_energy: 'Energía',
    res_gold: 'Oro',
    btn_play: 'Jugar',
    btn_save: 'Guardar',
    era_label: 'Era Cósmica',
    market_ready: 'Listo para Mercado Global',
  },
  ru: {
    game_title: 'Таквин: Космическая Цивилизация',
    nav_galaxy: 'Галактика',
    nav_empire: 'Империя',
    nav_combat: 'Бой',
    nav_online: 'Онлайн',
    nav_settings: 'Настройки',
    res_food: 'Пища',
    res_materials: 'Материалы',
    res_energy: 'Энергия',
    res_gold: 'Золото',
    btn_play: 'Играть',
    btn_save: 'Сохранить',
    era_label: 'Космическая эра',
    market_ready: 'Готово к мировому рынку',
  },
};

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

function isValidLocaleId(localeId: unknown): localeId is GlobalLocaleId {
  return (
    typeof localeId === 'string' &&
    INTERNATIONAL_LOCALES.some((item) => item.id === localeId)
  );
}

function isValidDictionaryKey(key: unknown): key is GlobalDictionaryKey {
  return (
    typeof key === 'string' &&
    (GLOBAL_DICTIONARY_KEYS as readonly string[]).includes(key)
  );
}

function sanitizeYear(year: number): number {
  if (typeof year !== 'number' || !Number.isFinite(year)) {
    return 0;
  }
  return Math.max(0, Math.floor(year));
}

function addCommaSeparators(integerStr: string): string {
  return integerStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function convertDigits(
  input: string,
  localeId: GlobalLocaleId,
  useNativeDigits: boolean,
): string {
  if (!useNativeDigits) {
    return input;
  }
  if (localeId === 'fa') {
    return input.replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
  }
  if (localeId === 'ar') {
    return input.replace(/\d/g, (d) => ARABIC_INDIC_DIGITS[Number(d)] ?? d);
  }
  return input;
}

export function createInitialGlobalLocalizationState(
  initialLocale: GlobalLocaleId = 'fa',
): GlobalLocalizationState {
  const safeLocale: GlobalLocaleId = isValidLocaleId(initialLocale)
    ? initialLocale
    : 'fa';

  return {
    activeLocaleId: safeLocale,
    useNativeDigits: true,
    compactNumbersEnabled: true,
    autoDetectRegion: false,
    customOverrides: [],
    switchCount: 0,
    recentLogs: [],
  };
}

export function getLocaleSpec(localeId: GlobalLocaleId): GlobalLocaleSpec {
  const found = INTERNATIONAL_LOCALES.find((item) => item.id === localeId);
  return found ?? INTERNATIONAL_LOCALES[0];
}

export function getLocaleDirection(localeId: GlobalLocaleId): TextDirection {
  const spec = getLocaleSpec(localeId);
  return spec.id === 'fa' || spec.id === 'ar' ? 'rtl' : 'ltr';
}

export function resolveBridgeAppLanguage(
  localeId: GlobalLocaleId,
): 'fa' | 'en' {
  const spec = getLocaleSpec(localeId);
  return spec.id === 'fa' ? 'fa' : 'en';
}

export function selectGlobalLocale(
  state: GlobalLocalizationState,
  localeId: GlobalLocaleId,
  currentYear: number,
): {
  success: boolean;
  updatedState: GlobalLocalizationState;
  locale: GlobalLocaleSpec;
  reasonFa: string;
  reasonEn: string;
} {
  const safeYear = sanitizeYear(currentYear);
  const currentSpec = getLocaleSpec(state.activeLocaleId);

  if (!isValidLocaleId(localeId)) {
    return {
      success: false,
      updatedState: state,
      locale: currentSpec,
      reasonFa: 'کد زبان انتخاب‌شده معتبر نیست.',
      reasonEn: 'Selected locale identifier is invalid.',
    };
  }

  const nextLocale = getLocaleSpec(localeId);
  const nextSwitchCount = Math.max(0, Math.floor(state.switchCount || 0)) + 1;

  const logEntry: LocalizationLogEntry = {
    id: `locale-switch-${nextSwitchCount}-${safeYear}-${nextLocale.id}`,
    messageFa: `زبان نمایش به ${nextLocale.nativeName} (${nextLocale.direction.toUpperCase()}) تغییر یافت.`,
    messageEn: `Display locale switched to ${nextLocale.englishName} (${nextLocale.direction.toUpperCase()}).`,
    year: safeYear,
  };

  const updatedState: GlobalLocalizationState = {
    ...state,
    activeLocaleId: nextLocale.id,
    switchCount: nextSwitchCount,
    recentLogs: [logEntry, ...state.recentLogs].slice(0, MAX_LOCALIZATION_LOGS),
  };

  return {
    success: true,
    updatedState,
    locale: nextLocale,
    reasonFa: `زبان بازی با موفقیت به ${nextLocale.nativeName} تغییر کرد.`,
    reasonEn: `Game locale switched to ${nextLocale.englishName}.`,
  };
}

export function toggleLocalizationOption(
  state: GlobalLocalizationState,
  option: 'useNativeDigits' | 'compactNumbersEnabled' | 'autoDetectRegion',
): { updatedState: GlobalLocalizationState } {
  if (
    option !== 'useNativeDigits' &&
    option !== 'compactNumbersEnabled' &&
    option !== 'autoDetectRegion'
  ) {
    return { updatedState: state };
  }

  return {
    updatedState: {
      ...state,
      [option]: !state[option],
    },
  };
}

export function applyCommunityTranslationOverride(
  state: GlobalLocalizationState,
  localeId: GlobalLocaleId,
  key: GlobalDictionaryKey,
  customText: string,
  currentYear: number,
): {
  success: boolean;
  updatedState: GlobalLocalizationState;
  reasonFa: string;
  reasonEn: string;
} {
  const safeYear = sanitizeYear(currentYear);

  if (!isValidLocaleId(localeId)) {
    return {
      success: false,
      updatedState: state,
      reasonFa: 'زبان مقصد برای بازنویسی واژه‌نامه معتبر نیست.',
      reasonEn: 'Target locale for glossary override is invalid.',
    };
  }

  if (!isValidDictionaryKey(key)) {
    return {
      success: false,
      updatedState: state,
      reasonFa: 'کلید واژه‌نامه انتخاب‌شده معتبر نیست.',
      reasonEn: 'Selected dictionary key is invalid.',
    };
  }

  const trimmedText = typeof customText === 'string' ? customText.trim() : '';
  if (trimmedText.length < 1 || trimmedText.length > 60) {
    return {
      success: false,
      updatedState: state,
      reasonFa: 'متن سفارشی باید بین ۱ تا ۶۰ کاراکتر باشد.',
      reasonEn: 'Custom translation text must be between 1 and 60 characters.',
    };
  }

  const existingIndex = state.customOverrides.findIndex(
    (entry) => entry.localeId === localeId && entry.key === key,
  );

  const nextEntry: LocaleOverrideEntry = {
    localeId,
    key,
    customText: trimmedText,
  };

  let nextOverrides: LocaleOverrideEntry[];
  if (existingIndex >= 0) {
    nextOverrides = state.customOverrides.map((entry, idx) =>
      idx === existingIndex ? nextEntry : entry,
    );
  } else {
    nextOverrides = [nextEntry, ...state.customOverrides].slice(
      0,
      MAX_CUSTOM_OVERRIDES,
    );
  }

  const localeSpec = getLocaleSpec(localeId);
  const logEntry: LocalizationLogEntry = {
    id: `locale-override-${safeYear}-${localeId}-${key}-${nextOverrides.length}-${state.recentLogs.length + 1}`,
    messageFa: `واژه «${key}» برای ${localeSpec.nativeName} به «${trimmedText}» به‌روزرسانی شد.`,
    messageEn: `Updated "${key}" override for ${localeSpec.englishName} to "${trimmedText}".`,
    year: safeYear,
  };

  return {
    success: true,
    updatedState: {
      ...state,
      customOverrides: nextOverrides,
      recentLogs: [logEntry, ...state.recentLogs].slice(0, MAX_LOCALIZATION_LOGS),
    },
    reasonFa: `ترجمه سفارشی برای کلید «${key}» ثبت شد.`,
    reasonEn: `Custom override saved for key "${key}".`,
  };
}

export function resetLocaleOverrides(
  state: GlobalLocalizationState,
  localeId?: GlobalLocaleId,
): { updatedState: GlobalLocalizationState; removedCount: number } {
  if (localeId !== undefined) {
    const remaining = state.customOverrides.filter(
      (entry) => entry.localeId !== localeId,
    );
    const removedCount = state.customOverrides.length - remaining.length;
    return {
      updatedState: {
        ...state,
        customOverrides: remaining,
      },
      removedCount,
    };
  }

  const removedCount = state.customOverrides.length;
  return {
    updatedState: {
      ...state,
      customOverrides: [],
    },
    removedCount,
  };
}

export function translateGlobalKey(
  state: GlobalLocalizationState,
  key: GlobalDictionaryKey,
  localeOverride?: GlobalLocaleId,
): string {
  const targetLocale: GlobalLocaleId = isValidLocaleId(localeOverride)
    ? localeOverride
    : isValidLocaleId(state.activeLocaleId)
      ? state.activeLocaleId
      : 'fa';

  const customEntry = state.customOverrides.find(
    (entry) => entry.localeId === targetLocale && entry.key === key,
  );
  if (customEntry && customEntry.customText.trim().length > 0) {
    return customEntry.customText;
  }

  const dictValue = GLOBAL_UI_DICTIONARY[targetLocale]?.[key];
  if (typeof dictValue === 'string' && dictValue.trim().length > 0) {
    return dictValue;
  }

  const enFallback = GLOBAL_UI_DICTIONARY.en?.[key];
  if (typeof enFallback === 'string' && enFallback.trim().length > 0) {
    return enFallback;
  }

  return String(key);
}

export function formatGlobalNumber(
  value: number,
  state: Pick<
    GlobalLocalizationState,
    'activeLocaleId' | 'useNativeDigits' | 'compactNumbersEnabled'
  >,
): string {
  const localeSpec = getLocaleSpec(state.activeLocaleId);
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '0';
  }

  const normalized = Object.is(value, -0) ? 0 : value;
  const isNegative = normalized < 0;
  const absValue = Math.abs(normalized);

  let formattedCore: string;

  if (state.compactNumbersEnabled && absValue >= 10000) {
    let divisor = 1000;
    let suffix = 'K';

    if (absValue >= 1_000_000_000) {
      divisor = 1_000_000_000;
      suffix = 'B';
    } else if (absValue >= 1_000_000) {
      divisor = 1_000_000;
      suffix = 'M';
    }

    const scaled = Math.round((absValue / divisor) * 10) / 10;
    const scaledText = Number.isInteger(scaled)
      ? String(scaled)
      : scaled.toFixed(1).replace(/\.0$/, '');
    const [intPart, fracPart] = scaledText.split('.');
    formattedCore =
      fracPart !== undefined
        ? `${addCommaSeparators(intPart)}.${fracPart}${suffix}`
        : `${addCommaSeparators(intPart)}${suffix}`;
  } else {
    const roundedInt = Math.round(absValue);
    formattedCore = addCommaSeparators(String(roundedInt));
  }

  const signedText = isNegative && absValue > 0 ? `-${formattedCore}` : formattedCore;
  return convertDigits(signedText, localeSpec.id, Boolean(state.useNativeDigits));
}

export function formatGlobalCurrency(
  amount: number,
  state: Pick<
    GlobalLocalizationState,
    'activeLocaleId' | 'useNativeDigits' | 'compactNumbersEnabled'
  >,
): string {
  const localeSpec = getLocaleSpec(state.activeLocaleId);
  const safeAmount =
    typeof amount === 'number' && Number.isFinite(amount)
      ? Math.max(0, amount)
      : 0;
  const formattedNumber = formatGlobalNumber(safeAmount, state);

  if (
    localeSpec.id === 'en' ||
    localeSpec.id === 'zh' ||
    localeSpec.id === 'tr' ||
    localeSpec.id === 'es'
  ) {
    return `${localeSpec.currencySymbol}${formattedNumber}`;
  }

  return `${formattedNumber} ${localeSpec.currencySymbol}`;
}

export function formatCosmicEraLabel(
  year: number,
  state: Pick<
    GlobalLocalizationState,
    'activeLocaleId' | 'useNativeDigits' | 'compactNumbersEnabled'
  >,
): string {
  const safeYear = sanitizeYear(year);
  const localeSpec = getLocaleSpec(state.activeLocaleId);
  const eraWord =
    GLOBAL_UI_DICTIONARY[localeSpec.id]?.era_label ??
    GLOBAL_UI_DICTIONARY.en.era_label;
  const formattedYear = formatGlobalNumber(safeYear, {
    activeLocaleId: localeSpec.id,
    useNativeDigits: state.useNativeDigits,
    compactNumbersEnabled: false,
  });

  return `${eraWord} ${formattedYear}`;
}

export function evaluateLocalizationCoverage(
  state: GlobalLocalizationState,
): LocalizationCoverageReport {
  const activeLocale = getLocaleSpec(state.activeLocaleId);
  const supportedLanguagesCount = INTERNATIONAL_LOCALES.length;
  const rtlLanguagesCount = INTERNATIONAL_LOCALES.filter(
    (item) => item.direction === 'rtl',
  ).length;
  const ltrLanguagesCount = supportedLanguagesCount - rtlLanguagesCount;
  const totalDictionaryKeys = GLOBAL_DICTIONARY_KEYS.length;

  const totalCells = supportedLanguagesCount * totalDictionaryKeys;
  let filledCells = 0;

  for (const locale of INTERNATIONAL_LOCALES) {
    const dict = GLOBAL_UI_DICTIONARY[locale.id];
    for (const key of GLOBAL_DICTIONARY_KEYS) {
      const value = dict?.[key];
      if (typeof value === 'string' && value.trim().length > 0) {
        filledCells += 1;
      }
    }
  }

  const overallCoveragePercent =
    totalCells === 0
      ? 100
      : Math.max(0, Math.min(100, Math.round((filledCells / totalCells) * 100)));

  let readinessTierFa = 'در حال بومیسازی';
  let readinessTierEn = 'Localization In Progress';

  if (overallCoveragePercent === 100) {
    readinessTierFa = 'آماده انتشار جهانی';
    readinessTierEn = 'Global Launch Ready';
  } else if (overallCoveragePercent >= 75) {
    readinessTierFa = 'آماده بازار منطقهای';
    readinessTierEn = 'Regional Launch Ready';
  }

  return {
    activeLocale,
    supportedLanguagesCount,
    rtlLanguagesCount,
    ltrLanguagesCount,
    totalDictionaryKeys,
    overallCoveragePercent,
    overrideCount: state.customOverrides.length,
    readinessTierFa,
    readinessTierEn,
  };
}
