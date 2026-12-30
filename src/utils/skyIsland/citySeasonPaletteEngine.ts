/**
 * @file citySeasonPaletteEngine.ts
 * @description Roadmap 4 — Wave 8, Phase 36/50 (Global Phase 166/200):
 * Seasonal Color Palette Engine («آیین چهارفصل شهر») smoothly shifting grass,
 * foliage, and ambient light tones across spring, summer, autumn, and winter
 * using Zero-Allocation RGB buffers.
 */

import {
  computeDistrictSnapshot,
  constructDistrict,
  loadDistrictState,
  maintainDistrict,
  saveDistrictState,
  setDistrictMode,
  type SkyIslandDistrictConfig,
  type SkyIslandDistrictSnapshot,
  type SkyIslandDistrictState,
} from './skyIslandDistrictFactory';
import type { SkyIslandSaveLike } from './skyIslandCoreEngine';

export type CitySeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type CitySeasonPaletteMode = 'four_season_cycle' | 'eternal_spring' | 'golden_autumn';

export interface CitySeasonPaletteSpec {
  readonly season: CitySeasonId;
  readonly titleFa: string;
  readonly grassHex: string;
  readonly foliageHex: string;
  readonly ambientHex: string;
  readonly sunIntensity: number;
}

export interface SeasonRgbBuffer {
  r: number;
  g: number;
  b: number;
}

export const CITY_SEASON_PALETTE_STORAGE_PREFIX = 'takvin_sky_island_season_palette_v1_';

export const CITY_SEASON_PALETTES: Readonly<Record<CitySeasonId, CitySeasonPaletteSpec>> = Object.freeze({
  spring: Object.freeze({
    season: 'spring',
    titleFa: 'بهار شکوفه',
    grassHex: '#4ade80',
    foliageHex: '#22c55e',
    ambientHex: '#dbeafe',
    sunIntensity: 1.05,
  }),
  summer: Object.freeze({
    season: 'summer',
    titleFa: 'تابستان آفتابی',
    grassHex: '#22c55e',
    foliageHex: '#15803d',
    ambientHex: '#fef3c7',
    sunIntensity: 1.18,
  }),
  autumn: Object.freeze({
    season: 'autumn',
    titleFa: 'پاییز زرین',
    grassHex: '#ca8a04',
    foliageHex: '#ea580c',
    ambientHex: '#ffedd5',
    sunIntensity: 0.96,
  }),
  winter: Object.freeze({
    season: 'winter',
    titleFa: 'زمستان بلورین',
    grassHex: '#cbd5e1',
    foliageHex: '#94a3b8',
    ambientHex: '#e0f2fe',
    sunIntensity: 0.88,
  }),
});

export const CITY_SEASON_PALETTE_CONFIG: SkyIslandDistrictConfig<CitySeasonPaletteMode> = Object.freeze({
  phaseNumber: 36,
  globalPhaseNumber: 166,
  waveNumber: 8,
  districtId: 'city_season_palette',
  storagePrefix: CITY_SEASON_PALETTE_STORAGE_PREFIX,
  titleFa: 'آیین چهارفصل شهر',
  subtitleFa: 'دگرگونی ملایم رنگ چمن، برگ درختان و نور محیط در بهار، تابستان، پاییز و زمستان',
  loreSummaryFa:
    'گردش چهارفصل بر فراز جزیره، رنگ باغ‌ها و نور آسمان را هم‌گام با تقویم تکوین دگرگون می‌کند.',
  defaultMode: 'four_season_cycle',
  modeOrder: Object.freeze(['four_season_cycle', 'eternal_spring', 'golden_autumn'] as const),
  presets: Object.freeze({
    four_season_cycle: {
      id: 'four_season_cycle',
      titleFa: 'چرخه چهارفصل',
      shortLabelFa: 'چهارفصل',
      loreNoteFa: 'گذار آرام و پیوسته میان هر چهار فصل سال.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.06,
      wisdomBonusRatio: 0.1,
      resilienceBonusRatio: 0.09,
      wearPerTick: 0.7,
    },
    eternal_spring: {
      id: 'eternal_spring',
      titleFa: 'بهار جاودان',
      shortLabelFa: 'بهار',
      loreNoteFa: 'طراوت همیشگی چمنزار و شکوفه‌ها با پایداری بالا.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.07,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.11,
      wearPerTick: 0.55,
    },
    golden_autumn: {
      id: 'golden_autumn',
      titleFa: 'پاییز زرین',
      shortLabelFa: 'پاییز',
      loreNoteFa: 'پالت گرم طلایی و نارنجی برای رونق برداشت و تجارت.',
      tradeBonusRatio: 0.11,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.07,
      wearPerTick: 0.65,
    },
  }),
  buildCost: Object.freeze({ gold: 980, energy: 440, manaStones: 10 }),
  maintenanceCost: Object.freeze({ gold: 135, energy: 70, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.06,
});

export type CitySeasonPaletteState = SkyIslandDistrictState<CitySeasonPaletteMode>;
export type CitySeasonPaletteSnapshot = SkyIslandDistrictSnapshot<CitySeasonPaletteMode>;

export function resolveSeasonForMode(mode: CitySeasonPaletteMode, elapsedSec: number): CitySeasonId {
  if (mode === 'eternal_spring') return 'spring';
  if (mode === 'golden_autumn') return 'autumn';
  const seasons: readonly CitySeasonId[] = ['spring', 'summer', 'autumn', 'winter'];
  const idx = Math.floor(Math.max(0, elapsedSec) / 24) % seasons.length;
  return seasons[idx];
}

export function getCitySeasonPalette(season: CitySeasonId): CitySeasonPaletteSpec {
  return CITY_SEASON_PALETTES[season];
}

export function createSeasonRgbBuffer(): SeasonRgbBuffer {
  return { r: 0, g: 0, b: 0 };
}

export function blendHexIntoRgbBuffer(
  out: SeasonRgbBuffer,
  fromHex: string,
  toHex: string,
  t: number,
): SeasonRgbBuffer {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  const a = parseInt(fromHex.replace('#', ''), 16) || 0;
  const b = parseInt(toHex.replace('#', ''), 16) || 0;
  const ar = ((a >> 16) & 255) / 255;
  const ag = ((a >> 8) & 255) / 255;
  const ab = (a & 255) / 255;
  const br = ((b >> 16) & 255) / 255;
  const bg = ((b >> 8) & 255) / 255;
  const bb = (b & 255) / 255;
  out.r = ar + (br - ar) * clamped;
  out.g = ag + (bg - ag) * clamped;
  out.b = ab + (bb - ab) * clamped;
  return out;
}

export const loadCitySeasonPaletteState = (saveId?: string | null) =>
  loadDistrictState(CITY_SEASON_PALETTE_CONFIG, saveId);
export const saveCitySeasonPaletteState = (
  saveId: string | null | undefined,
  state: CitySeasonPaletteState,
) => saveDistrictState(CITY_SEASON_PALETTE_CONFIG, saveId, state);
export const constructCitySeasonPalette = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(CITY_SEASON_PALETTE_CONFIG, saveId, nowMs);
export const setCitySeasonPaletteMode = (
  saveId: string | null | undefined,
  mode: CitySeasonPaletteMode,
  nowMs?: number,
) => setDistrictMode(CITY_SEASON_PALETTE_CONFIG, saveId, mode, nowMs);
export const maintainCitySeasonPalette = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(CITY_SEASON_PALETTE_CONFIG, saveId, nowMs);
export const computeCitySeasonPaletteSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CitySeasonPaletteState,
  completedPriorCount: number,
  requiredPriorCount = 35,
): CitySeasonPaletteSnapshot =>
  computeDistrictSnapshot(
    CITY_SEASON_PALETTE_CONFIG,
    saveLike,
    state,
    completedPriorCount,
    requiredPriorCount,
  );
