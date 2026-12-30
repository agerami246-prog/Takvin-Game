import type { CityPolicyDecreeId } from './cityPolicyVisualEngine';

export type CityStreetMood = 'festival' | 'calm' | 'unrest';

export interface CityMoraleVisualProfile {
  mood: CityStreetMood;
  moodLabelFa: string;
  shortStreetStatusFa: string;
  badgeAccentHex: string;
  lanternCount: number;
  lanternColorsHex: readonly string[];
  protesterCount: number;
  smokeIntensity01: number;
  marketActivityScale: number;
}

const DEFAULT_MORALE_PCT = 50;

const EMPTY_LANTERN_COLORS: readonly string[] = Object.freeze([]);
const CALM_LANTERN_COLORS: readonly string[] = Object.freeze(['#fde68a', '#fbbf24']);
const FESTIVAL_LANTERN_COLORS: readonly string[] = Object.freeze([
  '#fbbf24',
  '#f43f5e',
  '#34d399',
  '#38bdf8',
]);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sanitizeMoralePct(moralePct: number): number {
  return Number.isFinite(moralePct) ? clamp(moralePct, 0, 100) : DEFAULT_MORALE_PCT;
}

export function computeCityMoraleVisualProfile(params: {
  moralePct: number;
  activeDecreeId: CityPolicyDecreeId;
}): CityMoraleVisualProfile {
  const morale = sanitizeMoralePct(params.moralePct);
  const { activeDecreeId } = params;

  const isUnrest =
    morale <= 42 || (activeDecreeId === 'heavy_tax' && morale < 60);

  if (isUnrest) {
    const severity01 = clamp((60 - morale) / 60, 0, 1);
    const protesterCount = clamp(10 + Math.round(severity01 * 6), 10, 16);
    const smokeIntensity01 = Number(
      clamp(0.45 + severity01 * 0.4, 0.45, 0.85).toFixed(2)
    );

    return {
      mood: 'unrest',
      moodLabelFa: 'نارضایتی و اعتراض خیابانی',
      shortStreetStatusFa: 'تجمع معترضان در خیابان‌ها، دود تنش و کاهش تحرک بازار',
      badgeAccentHex: '#ef4444',
      lanternCount: 0,
      lanternColorsHex: EMPTY_LANTERN_COLORS,
      protesterCount,
      smokeIntensity01,
      marketActivityScale: 0.65,
    };
  }

  const isFestival =
    morale >= 74 ||
    ((activeDecreeId === 'light_tax' || activeDecreeId === 'free_trade') &&
      morale >= 66);

  if (isFestival) {
    const festive01 = clamp((morale - 66) / 34, 0, 1);
    const lanternCount = clamp(16 + Math.round(festive01 * 4), 16, 20);

    return {
      mood: 'festival',
      moodLabelFa: 'جشن و رونق بازار',
      shortStreetStatusFa: 'چراغانی پرشور خیابان‌ها و اوج جنب‌وجوش در بازار شهر',
      badgeAccentHex: '#f59e0b',
      lanternCount,
      lanternColorsHex: FESTIVAL_LANTERN_COLORS,
      protesterCount: 0,
      smokeIntensity01: 0,
      marketActivityScale: 1.18,
    };
  }

  return {
    mood: 'calm',
    moodLabelFa: 'آرامش عادی شهر',
    shortStreetStatusFa: 'نورپردازی گرم و آرام در گذرگاه‌ها و جریان متعادل بازار',
    badgeAccentHex: '#38bdf8',
    lanternCount: 6,
    lanternColorsHex: CALM_LANTERN_COLORS,
    protesterCount: 0,
    smokeIntensity01: 0,
    marketActivityScale: 1.0,
  };
}
