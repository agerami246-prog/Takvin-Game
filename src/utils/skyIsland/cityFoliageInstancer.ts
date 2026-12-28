/**
 * @file cityFoliageInstancer.ts
 * @description Roadmap 4 — Wave 7, Phase 31/50 (Global Phase 161/200):
 * Stylized Trees & Persian Cypresses («سروستان سپهر») with multi-tone canopy
 * shading, thermal-aware instance counts, and Zero-Allocation breeze sway.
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
import type { GraphicsQualityMode } from '../../types/game';
import type { ThermalPresetId } from '../thermalPerformanceEngine';

export type CityFoliageMode = 'cypress_avenue' | 'lush_canopy' | 'zen_grove';

export interface FoliageTreeInstance {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly kind: 'cypress' | 'broadleaf';
  readonly scale: number;
  readonly phaseOffset: number;
  readonly tintHex: string;
}

export interface FoliageSwayBuffer {
  tiltX: number;
  tiltZ: number;
  scaleY: number;
}

export const CITY_FOLIAGE_STORAGE_PREFIX = 'takvin_sky_island_city_foliage_v1_';
export const CITY_FOLIAGE_MAX_INSTANCES = 36;

export const CITY_FOLIAGE_CONFIG: SkyIslandDistrictConfig<CityFoliageMode> = Object.freeze({
  phaseNumber: 31,
  globalPhaseNumber: 161,
  waveNumber: 7,
  districtId: 'city_foliage_instancer',
  storagePrefix: CITY_FOLIAGE_STORAGE_PREFIX,
  titleFa: 'سروستان سپهر',
  subtitleFa: 'درختان پهن‌برگ و سروهای بلند استایلیزه با سایه‌روشن سبز و نسیم آرام',
  loreSummaryFa:
    'سروهای افراشته و درختان باغ‌شهر، پیرامون گذرگاه‌های جزیره سایه می‌گسترند و نسیم آسمان را به رقص درمی‌آورند.',
  defaultMode: 'cypress_avenue',
  modeOrder: Object.freeze(['cypress_avenue', 'lush_canopy', 'zen_grove'] as const),
  presets: Object.freeze({
    cypress_avenue: {
      id: 'cypress_avenue',
      titleFa: 'خیابان سروستان',
      shortLabelFa: 'سروستان',
      loreNoteFa: 'صف منظم سروهای بلند در کنار معابر اصلی شهر.',
      tradeBonusRatio: 0.05,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.08,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.7,
    },
    lush_canopy: {
      id: 'lush_canopy',
      titleFa: 'تاج‌برگ انبوه',
      shortLabelFa: 'انبوه',
      loreNoteFa: 'پوشش سرسبز متراکم برای افزایش شکوه و آرامش ساکنان.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.1,
      resilienceBonusRatio: 0.07,
      wearPerTick: 0.9,
    },
    zen_grove: {
      id: 'zen_grove',
      titleFa: 'بیشه آرامش',
      shortLabelFa: 'آرامش',
      loreNoteFa: 'باغ کم‌تراکم با نگهداری ساده و پایداری بلندمدت.',
      tradeBonusRatio: 0.04,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.11,
      wearPerTick: 0.5,
    },
  }),
  buildCost: Object.freeze({ gold: 880, energy: 360, manaStones: 8 }),
  maintenanceCost: Object.freeze({ gold: 120, energy: 60, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.05,
});

export type CityFoliageState = SkyIslandDistrictState<CityFoliageMode>;
export type CityFoliageSnapshot = SkyIslandDistrictSnapshot<CityFoliageMode>;

export function getCityFoliageCountForQuality(
  quality?: GraphicsQualityMode,
  thermalPresetId?: ThermalPresetId,
): number {
  if (thermalPresetId === 'ultra_cool') return 12;
  if (quality === 'medium' || thermalPresetId === 'balanced') return 20;
  return CITY_FOLIAGE_MAX_INSTANCES;
}

const FOLIAGE_PALETTE = ['#22c55e', '#16a34a', '#15803d', '#34d399'] as const;

export function computeCityFoliageInstances(count = CITY_FOLIAGE_MAX_INSTANCES): readonly FoliageTreeInstance[] {
  const safeCount = Math.max(0, Math.min(CITY_FOLIAGE_MAX_INSTANCES, Math.floor(count)));
  const out: FoliageTreeInstance[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    const ring = i < 18 ? 2.55 : 4.15;
    const angle = (i / Math.max(1, i < 18 ? 18 : safeCount - 18)) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.14);
    const kind: 'cypress' | 'broadleaf' = i % 2 === 0 ? 'cypress' : 'broadleaf';
    out.push(
      Object.freeze({
        index: i,
        x: Number((Math.cos(angle) * ring).toFixed(3)),
        y: 0.06,
        z: Number((Math.sin(angle) * ring).toFixed(3)),
        kind,
        scale: Number((0.82 + ((i * 7) % 5) * 0.09).toFixed(3)),
        phaseOffset: Number((i * 0.47).toFixed(3)),
        tintHex: FOLIAGE_PALETTE[i % FOLIAGE_PALETTE.length],
      }),
    );
  }
  return Object.freeze(out);
}

export function createFoliageSwayBuffer(): FoliageSwayBuffer {
  return { tiltX: 0, tiltZ: 0, scaleY: 1 };
}

export function fillFoliageSwayInto(
  out: FoliageSwayBuffer,
  elapsedSec: number,
  phaseOffset: number,
  prefersReducedMotion: boolean,
  thermalPresetId?: ThermalPresetId,
): FoliageSwayBuffer {
  if (prefersReducedMotion || thermalPresetId === 'ultra_cool' || !Number.isFinite(elapsedSec)) {
    out.tiltX = 0;
    out.tiltZ = 0;
    out.scaleY = 1;
    return out;
  }
  const t = elapsedSec * 1.15 + phaseOffset;
  out.tiltX = Math.sin(t) * 0.045;
  out.tiltZ = Math.cos(t * 0.85) * 0.035;
  out.scaleY = 1 + Math.sin(t * 0.5) * 0.015;
  return out;
}

export const loadCityFoliageState = (saveId?: string | null) =>
  loadDistrictState(CITY_FOLIAGE_CONFIG, saveId);
export const saveCityFoliageState = (saveId: string | null | undefined, state: CityFoliageState) =>
  saveDistrictState(CITY_FOLIAGE_CONFIG, saveId, state);
export const constructCityFoliage = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(CITY_FOLIAGE_CONFIG, saveId, nowMs);
export const setCityFoliageMode = (
  saveId: string | null | undefined,
  mode: CityFoliageMode,
  nowMs?: number,
) => setDistrictMode(CITY_FOLIAGE_CONFIG, saveId, mode, nowMs);
export const maintainCityFoliage = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(CITY_FOLIAGE_CONFIG, saveId, nowMs);
export const computeCityFoliageSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CityFoliageState,
  completedPriorCount: number,
  requiredPriorCount = 30,
): CityFoliageSnapshot =>
  computeDistrictSnapshot(CITY_FOLIAGE_CONFIG, saveLike, state, completedPriorCount, requiredPriorCount);
