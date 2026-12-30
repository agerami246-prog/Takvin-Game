/**
 * @file cityAmbientLifeEngine.ts
 * @description Roadmap 4 — Wave 8, Phase 38/50 (Global Phase 168/200):
 * Island Ambient Life Core («نبض حیات جزیره») driving circling sky-birds,
 * harmonic observatory pulses, and Zero-Allocation ambient motion transforms.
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

export type CityAmbientLifeMode = 'sky_flock' | 'harmonic_pulse' | 'tranquil_breeze';

export interface AmbientBirdBuffer {
  x: number;
  y: number;
  z: number;
  yaw: number;
  wingFlap: number;
}

export const CITY_AMBIENT_LIFE_STORAGE_PREFIX = 'takvin_sky_island_ambient_life_v1_';
export const CITY_AMBIENT_BIRD_MAX_COUNT = 12;

export const CITY_AMBIENT_LIFE_CONFIG: SkyIslandDistrictConfig<CityAmbientLifeMode> = Object.freeze({
  phaseNumber: 38,
  globalPhaseNumber: 168,
  waveNumber: 8,
  districtId: 'city_ambient_life_engine',
  storagePrefix: CITY_AMBIENT_LIFE_STORAGE_PREFIX,
  titleFa: 'نبض حیات جزیره',
  subtitleFa: 'پرواز آرام پرندگان آسمانی، چرخش موزون دیش‌ها و تپش حرکت‌های زنده محیطی',
  loreSummaryFa:
    'پرندگان سپیدبال بر فراز گنبدها می‌چرخند و آهنگ آرام زندگی در سراسر جزیره شناور جریان می‌یابد.',
  defaultMode: 'sky_flock',
  modeOrder: Object.freeze(['sky_flock', 'harmonic_pulse', 'tranquil_breeze'] as const),
  presets: Object.freeze({
    sky_flock: {
      id: 'sky_flock',
      titleFa: 'دسته پرندگان آسمان',
      shortLabelFa: 'پرندگان',
      loreNoteFa: 'پرواز حلقوی پرندگان بر فراز میدان و باغ‌های شهر.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.06,
      wisdomBonusRatio: 0.1,
      resilienceBonusRatio: 0.09,
      wearPerTick: 0.7,
    },
    harmonic_pulse: {
      id: 'harmonic_pulse',
      titleFa: 'تپش هم‌نوا',
      shortLabelFa: 'هم‌نوا',
      loreNoteFa: 'هماهنگی ریتم نوری سازه‌های علمی و حرکت‌های محیطی.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.1,
      wisdomBonusRatio: 0.11,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.8,
    },
    tranquil_breeze: {
      id: 'tranquil_breeze',
      titleFa: 'نسیم آرام',
      shortLabelFa: 'نسیم',
      loreNoteFa: 'حرکت بسیار ملایم و کم‌مصرف برای پایداری حداکثری.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.07,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.13,
      wearPerTick: 0.5,
    },
  }),
  buildCost: Object.freeze({ gold: 1020, energy: 480, manaStones: 10 }),
  maintenanceCost: Object.freeze({ gold: 140, energy: 75, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.06,
});

export type CityAmbientLifeState = SkyIslandDistrictState<CityAmbientLifeMode>;
export type CityAmbientLifeSnapshot = SkyIslandDistrictSnapshot<CityAmbientLifeMode>;

export function getAmbientBirdCountForQuality(
  quality?: GraphicsQualityMode,
  thermalPresetId?: ThermalPresetId,
  prefersReducedMotion = false,
): number {
  if (prefersReducedMotion || thermalPresetId === 'ultra_cool') return 0;
  if (quality === 'medium' || thermalPresetId === 'balanced') return 6;
  return CITY_AMBIENT_BIRD_MAX_COUNT;
}

export function createAmbientBirdBuffer(): AmbientBirdBuffer {
  return { x: 0, y: 2.2, z: 0, yaw: 0, wingFlap: 0 };
}

export function fillAmbientBirdOrbitInto(
  out: AmbientBirdBuffer,
  birdIndex: number,
  elapsedSec: number,
  prefersReducedMotion: boolean,
): AmbientBirdBuffer {
  const safeIdx = Math.max(0, Math.floor(birdIndex));
  const radius = 2.6 + (safeIdx % 4) * 0.55;
  const speed = 0.24 + (safeIdx % 3) * 0.05;
  const baseAngle = (safeIdx / CITY_AMBIENT_BIRD_MAX_COUNT) * Math.PI * 2;
  const angle = prefersReducedMotion || !Number.isFinite(elapsedSec)
    ? baseAngle
    : baseAngle + elapsedSec * speed;
  out.x = Math.cos(angle) * radius;
  out.z = Math.sin(angle) * radius;
  out.y = 2.1 + (safeIdx % 3) * 0.35 + (prefersReducedMotion ? 0 : Math.sin(angle * 2) * 0.16);
  out.yaw = -angle;
  out.wingFlap = prefersReducedMotion ? 0 : Math.sin(elapsedSec * 7.5 + safeIdx) * 0.38;
  return out;
}

export const loadCityAmbientLifeState = (saveId?: string | null) =>
  loadDistrictState(CITY_AMBIENT_LIFE_CONFIG, saveId);
export const saveCityAmbientLifeState = (saveId: string | null | undefined, state: CityAmbientLifeState) =>
  saveDistrictState(CITY_AMBIENT_LIFE_CONFIG, saveId, state);
export const constructCityAmbientLife = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(CITY_AMBIENT_LIFE_CONFIG, saveId, nowMs);
export const setCityAmbientLifeMode = (
  saveId: string | null | undefined,
  mode: CityAmbientLifeMode,
  nowMs?: number,
) => setDistrictMode(CITY_AMBIENT_LIFE_CONFIG, saveId, mode, nowMs);
export const maintainCityAmbientLife = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(CITY_AMBIENT_LIFE_CONFIG, saveId, nowMs);
export const computeCityAmbientLifeSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CityAmbientLifeState,
  completedPriorCount: number,
  requiredPriorCount = 37,
): CityAmbientLifeSnapshot =>
  computeDistrictSnapshot(
    CITY_AMBIENT_LIFE_CONFIG,
    saveLike,
    state,
    completedPriorCount,
    requiredPriorCount,
  );
