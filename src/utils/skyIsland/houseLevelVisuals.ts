/**
 * @file houseLevelVisuals.ts
 * @description Roadmap 4 — Wave 4, Phase 18/50 (Global Phase 148/200):
 * «تکامل بصری خانه‌ها سطح ۱ تا ۵»
 * Real architectural transformation from Lv.1 simple cottage to Lv.5 double-story solar sky villa.
 */

import {
  clearDistrictState,
  computeDistrictSnapshot,
  constructDistrict,
  loadDistrictState,
  maintainDistrict,
  saveDistrictState,
  setDistrictMode,
  upgradeDistrictLevel,
  type SkyIslandDistrictConfig,
  type SkyIslandDistrictSnapshot,
  type SkyIslandDistrictState,
} from './skyIslandDistrictFactory';
import type { SkyIslandSaveLike } from './skyIslandCoreEngine';

export const SKY_ISLAND_HOUSE_VISUALS_DISTRICT_ID = 'house_level_visuals' as const;
export const SKY_ISLAND_HOUSE_VISUALS_STORAGE_PREFIX = 'takvin_sky_island_house_visuals_v1_' as const;
export const HOUSE_VISUAL_MAX_LEVEL = 5 as const;

export type HouseEvolutionMode = 'heritage_timber' | 'solar_sky_villa' | 'balanced_craft';

export interface HouseLevelVisualSpec {
  readonly level: 1 | 2 | 3 | 4 | 5;
  readonly titleFa: string;
  readonly stories: 1 | 2;
  readonly heightScale: number;
  readonly footprintScale: number;
  readonly hasPorch: boolean;
  readonly hasChimney: boolean;
  readonly hasUpperBalcony: boolean;
  readonly hasSolarRoofPanels: boolean;
  readonly hasGoldenEaves: boolean;
  readonly windowGlowIntensity: number;
}

const HOUSE_LEVEL_SPECS: readonly HouseLevelVisualSpec[] = Object.freeze([
  {
    level: 1,
    titleFa: 'سطح ۱: کلبه ساده سفالی',
    stories: 1,
    heightScale: 0.78,
    footprintScale: 0.85,
    hasPorch: false,
    hasChimney: false,
    hasUpperBalcony: false,
    hasSolarRoofPanels: false,
    hasGoldenEaves: false,
    windowGlowIntensity: 0.35,
  },
  {
    level: 2,
    titleFa: 'سطح ۲: خانه دودکش‌دار با ایوان',
    stories: 1,
    heightScale: 0.92,
    footprintScale: 0.95,
    hasPorch: true,
    hasChimney: true,
    hasUpperBalcony: false,
    hasSolarRoofPanels: false,
    hasGoldenEaves: false,
    windowGlowIntensity: 0.5,
  },
  {
    level: 3,
    titleFa: 'سطح ۳: عمارت سنگی شیروانی',
    stories: 1,
    heightScale: 1.06,
    footprintScale: 1.04,
    hasPorch: true,
    hasChimney: true,
    hasUpperBalcony: false,
    hasSolarRoofPanels: false,
    hasGoldenEaves: true,
    windowGlowIntensity: 0.65,
  },
  {
    level: 4,
    titleFa: 'سطح ۴: ویلای دوطبقه ایوان‌دار',
    stories: 2,
    heightScale: 1.32,
    footprintScale: 1.12,
    hasPorch: true,
    hasChimney: true,
    hasUpperBalcony: true,
    hasSolarRoofPanels: false,
    hasGoldenEaves: true,
    windowGlowIntensity: 0.82,
  },
  {
    level: 5,
    titleFa: 'سطح ۵: ویلای دوطبقه خورشیدی',
    stories: 2,
    heightScale: 1.48,
    footprintScale: 1.18,
    hasPorch: true,
    hasChimney: true,
    hasUpperBalcony: true,
    hasSolarRoofPanels: true,
    hasGoldenEaves: true,
    windowGlowIntensity: 1.0,
  },
]);

export const HOUSE_VISUALS_CONFIG: SkyIslandDistrictConfig<HouseEvolutionMode> = Object.freeze({
  phaseNumber: 18,
  globalPhaseNumber: 148,
  waveNumber: 4,
  districtId: SKY_ISLAND_HOUSE_VISUALS_DISTRICT_ID,
  storagePrefix: SKY_ISLAND_HOUSE_VISUALS_STORAGE_PREFIX,
  titleFa: 'تکامل بصری خانه‌ها (سطح ۱ تا ۵)',
  subtitleFa: 'تحول واقعی از کلبه ساده تا ویلای دوطبقه خورشیدی',
  loreSummaryFa: 'با هر ارتقا، سقف‌ها افراشته‌تر، ایوان‌ها دوطبقه و در سطح ۵ بام‌ها به پنل خورشیدی آراسته می‌شوند.',
  defaultMode: 'solar_sky_villa',
  modeOrder: ['heritage_timber', 'solar_sky_villa', 'balanced_craft'] as const,
  presets: Object.freeze({
    heritage_timber: {
      id: 'heritage_timber',
      titleFa: 'معماری چوب و سنگ اصیل',
      shortLabelFa: 'اصیل',
      loreNoteFa: 'گرمای سنتی در ایوان‌ها و بام‌های سفالی؛ پایداری و همبستگی محله را اوج می‌دهد.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.07,
      resilienceBonusRatio: 0.11,
      wearPerTick: 0.7,
    },
    solar_sky_villa: {
      id: 'solar_sky_villa',
      titleFa: 'بام‌های خورشیدی سطح ۵',
      shortLabelFa: 'خورشیدی',
      loreNoteFa: 'پنل‌های آبی خورشیدی روی ویلاهای دوطبقه، هر خانه را به چشمه کوچک انرژی بدل می‌کند.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.15,
      wisdomBonusRatio: 0.08,
      resilienceBonusRatio: 0.06,
      wearPerTick: 0.9,
    },
    balanced_craft: {
      id: 'balanced_craft',
      titleFa: 'تکامل متعادل محله',
      shortLabelFa: 'متعادل',
      loreNoteFa: 'هماهنگی ظریف میان معماری اصیل و فناوری خورشیدی با کمترین استهلاک.',
      tradeBonusRatio: 0.10,
      energyBonusRatio: 0.09,
      wisdomBonusRatio: 0.08,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.8,
    },
  }),
  buildCost: Object.freeze({ gold: 840, energy: 420, manaStones: 8 }),
  maintenanceCost: Object.freeze({ gold: 130, energy: 75, manaStones: 0 }),
  maxLevel: HOUSE_VISUAL_MAX_LEVEL,
  synergyBonusPerMatch: 0.045,
});

export type HouseVisualsState = SkyIslandDistrictState<HouseEvolutionMode>;
export type HouseVisualsSnapshot = SkyIslandDistrictSnapshot<HouseEvolutionMode>;

export function resolveHouseLevelVisualSpec(level: number): HouseLevelVisualSpec {
  const clamped = Math.max(1, Math.min(HOUSE_VISUAL_MAX_LEVEL, Math.round(Number.isFinite(level) ? level : 1)));
  return HOUSE_LEVEL_SPECS[clamped - 1];
}

export const loadHouseVisualsState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  loadDistrictState(HOUSE_VISUALS_CONFIG, saveId, storage);
export const saveHouseVisualsState = (saveId: string | null | undefined, state: HouseVisualsState, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  saveDistrictState(HOUSE_VISUALS_CONFIG, saveId, state, storage);
export const clearHouseVisualsState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  clearDistrictState(HOUSE_VISUALS_CONFIG, saveId, storage);
export const constructHouseLevelVisuals = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  constructDistrict(HOUSE_VISUALS_CONFIG, saveId, nowMs, storage);
export const upgradeHouseVisualTier = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  upgradeDistrictLevel(HOUSE_VISUALS_CONFIG, saveId, nowMs, storage);
export const setHouseVisualsMode = (saveId: string | null | undefined, mode: HouseEvolutionMode, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  setDistrictMode(HOUSE_VISUALS_CONFIG, saveId, mode, nowMs, storage);
export const maintainHouseLevelVisuals = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  maintainDistrict(HOUSE_VISUALS_CONFIG, saveId, nowMs, storage);
export const computeHouseVisualsSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: HouseVisualsState | null | undefined,
  prereqBuiltCount: number,
): HouseVisualsSnapshot => computeDistrictSnapshot(HOUSE_VISUALS_CONFIG, save, state, prereqBuiltCount, 17);
