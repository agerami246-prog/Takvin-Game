/**
 * @file cityThermalLodBridge.ts
 * @description Roadmap 4 — Wave 10, Phase 47/50 (Global Phase 177/200):
 * Bridge between Sky Island 3D city layers and `thermalPerformanceEngine`
 * («موازنه گرمایی و جزئیات هوشمند») dynamically scaling particles, water reflections, and LOD.
 */

import type { GraphicsQualityMode } from '../../types/game';
import type { ThermalPresetId } from '../thermalPerformanceEngine';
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

export type CityThermalLodMode = 'adaptive_thermal' | 'ultra_cool_guard' | 'visual_showcase';

export interface CityThermalLodProfile {
  readonly lodTier: 'high' | 'medium' | 'low';
  readonly particleBudgetRatio: number;
  readonly waterReflectionEnabled: boolean;
  readonly shadowMapEnabled: boolean;
  readonly maxDpr: number;
  readonly targetFpsCap: number;
}

export const CITY_THERMAL_LOD_STORAGE_PREFIX = 'takvin_sky_island_thermal_lod_bridge_v1_' as const;

export const CITY_THERMAL_LOD_CONFIG: SkyIslandDistrictConfig<CityThermalLodMode> = Object.freeze({
  districtId: 'city_thermal_lod_bridge',
  waveNumber: 10,
  phaseNumber: 47,
  globalPhaseNumber: 177,
  storagePrefix: CITY_THERMAL_LOD_STORAGE_PREFIX,
  titleFa: 'موازنه گرمایی و جزئیات هوشمند',
  subtitleFa: 'هماهنگی کامل با موتور حرارتی، کاهش ذرات و بازتاب آب در حالت فوق خنک موبایل',
  loreSummaryFa: 'گامی در تکمیل معماری و بهینه‌سازی نهایی شهر سه‌بعدی جزیره شناور تکوین.',
  minMainHouseLevel: 5,
  buildCost: Object.freeze({ gold: 620, energy: 370, manaStones: 5 }),
  maintenanceCost: Object.freeze({ gold: 120, energy: 60, manaStones: 0 }),
  synergyBonusPerMatch: 0.05,
  defaultMode: 'adaptive_thermal',
  modeOrder: Object.freeze(['adaptive_thermal', 'ultra_cool_guard', 'visual_showcase'] as const),
  presets: Object.freeze({
    adaptive_thermal: Object.freeze({
      id: 'adaptive_thermal',
      titleFa: 'تعادل هوشمند گرما',
      shortLabelFa: 'تعادل',
      loreNoteFa: 'تنظیم پویا و نامحسوس ذرات و بازتاب آب همگام با دمای دستگاه.',
      tradeBonusRatio: 0.14,
      energyBonusRatio: 0.18,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.14,
      wearPerTick: 0.6,
    }),
    ultra_cool_guard: Object.freeze({
      id: 'ultra_cool_guard',
      titleFa: 'سپر فوق‌خنک باتری',
      shortLabelFa: 'سپر',
      loreNoteFa: 'حداقل مصرف انرژی گوشی با خاموش کردن بازتاب‌های سنگین آب.',
      tradeBonusRatio: 0.1,
      energyBonusRatio: 0.22,
      wisdomBonusRatio: 0.1,
      resilienceBonusRatio: 0.18,
      wearPerTick: 0.6,
    }),
    visual_showcase: Object.freeze({
      id: 'visual_showcase',
      titleFa: 'نمایش باشکوه',
      shortLabelFa: 'نمایش',
      loreNoteFa: 'حداکثر بازتاب آب و تراکم ذرات روی دستگاه‌های قدرتمند.',
      tradeBonusRatio: 0.18,
      energyBonusRatio: 0.1,
      wisdomBonusRatio: 0.18,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.6,
    }),
  }),
});

export type CityThermalLodState = SkyIslandDistrictState<CityThermalLodMode>;
export type CityThermalLodSnapshot = SkyIslandDistrictSnapshot<CityThermalLodMode>;

export function computeCityThermalLodProfile(
  thermalPresetId?: ThermalPresetId,
  graphicsQuality?: GraphicsQualityMode,
  prefersReducedMotion = false,
  mode: CityThermalLodMode = 'adaptive_thermal',
): CityThermalLodProfile {
  if (thermalPresetId === 'ultra_cool' || mode === 'ultra_cool_guard') {
    return {
      lodTier: 'low',
      particleBudgetRatio: prefersReducedMotion ? 0 : 0.2,
      waterReflectionEnabled: false,
      shadowMapEnabled: false,
      maxDpr: 1.0,
      targetFpsCap: 30,
    };
  }
  if (thermalPresetId === 'balanced' || graphicsQuality === 'medium') {
    return {
      lodTier: 'medium',
      particleBudgetRatio: prefersReducedMotion ? 0 : 0.55,
      waterReflectionEnabled: true,
      shadowMapEnabled: false,
      maxDpr: 1.35,
      targetFpsCap: 45,
    };
  }
  return {
    lodTier: 'high',
    particleBudgetRatio: prefersReducedMotion ? 0 : 1.0,
    waterReflectionEnabled: true,
    shadowMapEnabled: true,
    maxDpr: 1.75,
    targetFpsCap: 60,
  };
}

export const loadCityThermalLodState = (saveId?: string | null): CityThermalLodState =>
  loadDistrictState(CITY_THERMAL_LOD_CONFIG, saveId);
export const saveCityThermalLodState = (saveId: string | null | undefined, state: CityThermalLodState) =>
  saveDistrictState(CITY_THERMAL_LOD_CONFIG, saveId, state);
export const constructCityThermalLod = (saveId?: string | null, nowMs?: number): CityThermalLodState =>
  constructDistrict(CITY_THERMAL_LOD_CONFIG, saveId, nowMs);
export const setCityThermalLodMode = (
  saveId: string | null | undefined,
  mode: CityThermalLodMode,
  nowMs?: number,
): CityThermalLodState => setDistrictMode(CITY_THERMAL_LOD_CONFIG, saveId, mode, nowMs);
export const maintainCityThermalLod = (saveId?: string | null, nowMs?: number): CityThermalLodState =>
  maintainDistrict(CITY_THERMAL_LOD_CONFIG, saveId, nowMs);
export const computeCityThermalLodSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CityThermalLodState,
  priorWavesCompletedCount: number,
  requiredPriorCount = 40,
): CityThermalLodSnapshot =>
  computeDistrictSnapshot(CITY_THERMAL_LOD_CONFIG, saveLike, state, priorWavesCompletedCount, requiredPriorCount);
