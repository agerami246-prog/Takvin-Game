import {
  type AppLanguage,
  formatLocalizedNumber,
} from './i18nEngine';

export type HudTextKey =
  // Top bar & Menu
  | 'menu'
  | 'settingsAndMenu'
  | 'language'
  | 'audio'
  | 'muted'
  | 'soundOn'
  | 'profile'
  | 'guide'
  | 'cloudSave'
  | 'cloudSaved'
  | 'worldMap'
  | 'shop'
  | 'close'
  // City & Action Overlay
  | 'efficiencyAndFuel'
  | 'knowledge'
  | 'emptyPlot'
  | 'trainSoldier'
  | 'levelShort'
  | 'cityPrefix'
  | 'dayLabel'
  // Bottom Navigation & Sections
  | 'cityManagement'
  | 'armyAndHeroes'
  | 'events'
  | 'planet'
  | 'evolution'
  | 'galaxy'
  | 'army'
  | 'battle'
  | 'quests';

export const HUD_TEXT: Record<HudTextKey, { fa: string; en: string }> = {
  // Top bar & Menu
  menu: { fa: 'منو', en: 'Menu' },
  settingsAndMenu: { fa: 'منوی بازی و تنظیمات', en: 'Game Menu & Settings' },
  language: { fa: 'زبان بازی', en: 'Language' },
  audio: { fa: 'صدا و موسیقی', en: 'Audio & Sound' },
  muted: { fa: 'بیصدا', en: 'Muted' },
  soundOn: { fa: 'صدا روشن', en: 'Sound On' },
  profile: { fa: 'پروفایل فرمانروا', en: 'Ruler Profile' },
  guide: { fa: 'راهنمای بازی', en: 'Game Guide' },
  cloudSave: { fa: 'ذخیره ابری', en: 'Cloud Save' },
  cloudSaved: { fa: 'ذخیره ابری فعال', en: 'Cloud Synced' },
  worldMap: { fa: 'نقشه جهان', en: 'World Map' },
  shop: { fa: 'فروشگاه', en: 'Shop' },
  close: { fa: 'بستن', en: 'Close' },

  // City & Action Overlay
  efficiencyAndFuel: { fa: 'بهرهوری و سوخت', en: 'Efficiency & Fuel' },
  knowledge: { fa: 'دانش', en: 'Knowledge' },
  emptyPlot: { fa: 'زمین خالی (کلیک برای ساخت)', en: 'Empty Plot (Tap to Build)' },
  trainSoldier: { fa: 'ساخت سرباز', en: 'Train Soldier' },
  levelShort: { fa: 'سطح', en: 'Lv.' },
  cityPrefix: { fa: 'شهرک', en: 'Settlement' },
  dayLabel: { fa: 'روز', en: 'Day' },

  // Bottom Navigation & Sections
  cityManagement: { fa: 'مدیریت شهر', en: 'City Management' },
  armyAndHeroes: { fa: 'ارتش و قهرمانان', en: 'Army & Heroes' },
  events: { fa: 'رویدادها', en: 'Events' },
  planet: { fa: 'سیاره', en: 'Planet' },
  evolution: { fa: 'تکامل', en: 'Evolution' },
  galaxy: { fa: 'کهکشان', en: 'Galaxy' },
  army: { fa: 'ارتش', en: 'Army' },
  battle: { fa: 'نبرد', en: 'Battle' },
  quests: { fa: 'مأموریتها', en: 'Quests' },
};

function sanitizeNonNegativeInt(value: number, min = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.floor(value));
}

export function normalizeHudLanguage(language?: unknown): AppLanguage {
  return language === 'en' ? 'en' : 'fa';
}

export function getHudText(key: HudTextKey, language?: AppLanguage): string {
  const safeLang = normalizeHudLanguage(language);
  const entry = HUD_TEXT[key];
  if (!entry) {
    return String(key ?? '');
  }
  return entry[safeLang];
}

export function formatCityBannerTitle(
  cityName: string,
  level: number,
  language?: AppLanguage,
): string {
  const safeLang = normalizeHudLanguage(language);
  const trimmedName = typeof cityName === 'string' ? cityName.trim() : '';
  const safeName = trimmedName.length > 0 ? trimmedName : getHudText('cityPrefix', safeLang);
  const safeLevel = sanitizeNonNegativeInt(level, 1);
  const formattedLevel = formatLocalizedNumber(safeLevel, safeLang);
  const levelLabel = getHudText('levelShort', safeLang);
  return `${safeName} - ${levelLabel} ${formattedLevel}`;
}

export function formatEmptyPlotPrompt(
  count: number,
  language?: AppLanguage,
): string {
  const safeLang = normalizeHudLanguage(language);
  const safeCount = sanitizeNonNegativeInt(count, 0);
  const formattedCount = formatLocalizedNumber(safeCount, safeLang);
  return `${getHudText('emptyPlot', safeLang)} (${formattedCount})`;
}

export function formatTrainSoldierLabel(
  energyCost: number,
  currentCount: number,
  language?: AppLanguage,
): string {
  const safeLang = normalizeHudLanguage(language);
  const safeCost = sanitizeNonNegativeInt(energyCost, 0);
  const safeCount = sanitizeNonNegativeInt(currentCount, 0);
  const formattedCost = formatLocalizedNumber(safeCost, safeLang);
  const formattedCount = formatLocalizedNumber(safeCount, safeLang);
  const baseLabel = getHudText('trainSoldier', safeLang);
  const energyUnit = safeLang === 'en' ? 'Energy' : 'انرژی';
  return `${baseLabel} (${formattedCost} ${energyUnit} • ${formattedCount})`;
}

export function formatArmyNavLabel(
  armyCount: number,
  language?: AppLanguage,
): string {
  const safeLang = normalizeHudLanguage(language);
  const safeCount = sanitizeNonNegativeInt(armyCount, 0);
  const formattedCount = formatLocalizedNumber(safeCount, safeLang);
  return `${getHudText('army', safeLang)} (${formattedCount})`;
}
