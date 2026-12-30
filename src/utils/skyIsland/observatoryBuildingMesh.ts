/**
 * @file observatoryBuildingMesh.ts
 * @description Roadmap 4 — Wave 5, Phase 21/50 (Global Phase 151/200):
 * Cosmic Research Observatory («زیجِ کیهانی رصدخانه») with white slit dome,
 * rotating telescope barrel, 3 communication dishes, and circular balconies.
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

export type ObservatoryMode = 'celestial_survey' | 'deep_telemetry' | 'harmonic_orbit';

export interface ObservatoryBuildingSpec {
  readonly centerX: number;
  readonly centerZ: number;
  readonly baseY: number;
  readonly domeRadius: number;
  readonly towerHeight: number;
  readonly balconyRadius: number;
  readonly dishCount: number;
  readonly telescopeTiltRad: number;
}

export const OBSERVATORY_STORAGE_PREFIX = 'takvin_sky_island_observatory_v1_';

export const OBSERVATORY_CONFIG: SkyIslandDistrictConfig<ObservatoryMode> = Object.freeze({
  phaseNumber: 21,
  globalPhaseNumber: 151,
  waveNumber: 5,
  districtId: 'observatory_building',
  storagePrefix: OBSERVATORY_STORAGE_PREFIX,
  titleFa: 'زیجِ کیهانی رصدخانه',
  subtitleFa: 'گنبد سفید رصدخانه با شکاف تلسکوپ چرخان، دیش‌های ارتباطی و بالکن‌های مدور',
  loreSummaryFa:
    'در بلندای قوس شمال‌غربی جزیره، اخترشناسان کتابخانه ازلی مدار ستارگان را بر لوح‌های نور ثبت می‌کنند.',
  defaultMode: 'celestial_survey',
  modeOrder: Object.freeze(['celestial_survey', 'deep_telemetry', 'harmonic_orbit'] as const),
  presets: Object.freeze({
    celestial_survey: {
      id: 'celestial_survey',
      titleFa: 'پایش ستارگان',
      shortLabelFa: 'پایش',
      loreNoteFa: 'گردش پیوسته تلسکوپ برای کشف مسیرهای تازه در آسمان.',
      tradeBonusRatio: 0.04,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.14,
      resilienceBonusRatio: 0.04,
      wearPerTick: 0.9,
    },
    deep_telemetry: {
      id: 'deep_telemetry',
      titleFa: 'دوربین اعماق کیهان',
      shortLabelFa: 'اعماق',
      loreNoteFa: 'هم‌ترازی سه دیش ارتباطی برای دریافت سیگنال‌های کهکشانی.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.06,
      wisdomBonusRatio: 0.17,
      resilienceBonusRatio: 0.03,
      wearPerTick: 1.2,
    },
    harmonic_orbit: {
      id: 'harmonic_orbit',
      titleFa: 'هم‌نوایی مداری',
      shortLabelFa: 'مداری',
      loreNoteFa: 'کاهش چرخش تلسکوپ برای پایداری درازمدت ابزارهای نوری.',
      tradeBonusRatio: 0.05,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.11,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.65,
    },
  }),
  buildCost: Object.freeze({ gold: 1020, energy: 520, manaStones: 10 }),
  maintenanceCost: Object.freeze({ gold: 150, energy: 85, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.055,
});

export type ObservatoryState = SkyIslandDistrictState<ObservatoryMode>;
export type ObservatorySnapshot = SkyIslandDistrictSnapshot<ObservatoryMode>;

export function computeObservatorySpec(): ObservatoryBuildingSpec {
  return Object.freeze({
    centerX: -3.2,
    centerZ: -3.1,
    baseY: 0.05,
    domeRadius: 0.72,
    towerHeight: 1.15,
    balconyRadius: 0.88,
    dishCount: 3,
    telescopeTiltRad: 0.42,
  });
}

export function getObservatorySweepAngle(elapsedSec: number, prefersReducedMotion: boolean): number {
  if (prefersReducedMotion || !Number.isFinite(elapsedSec)) return 0.35;
  return 0.35 + Math.sin(elapsedSec * 0.28) * 0.65;
}

export const loadObservatoryState = (saveId?: string | null) =>
  loadDistrictState(OBSERVATORY_CONFIG, saveId);
export const saveObservatoryState = (saveId: string | null | undefined, state: ObservatoryState) =>
  saveDistrictState(OBSERVATORY_CONFIG, saveId, state);
export const constructObservatory = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(OBSERVATORY_CONFIG, saveId, nowMs);
export const setObservatoryMode = (
  saveId: string | null | undefined,
  mode: ObservatoryMode,
  nowMs?: number,
) => setDistrictMode(OBSERVATORY_CONFIG, saveId, mode, nowMs);
export const maintainObservatory = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(OBSERVATORY_CONFIG, saveId, nowMs);
export const computeObservatorySnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: ObservatoryState,
  activeDistrictCount: number,
  requiredPrereqCount = 20,
): ObservatorySnapshot =>
  computeDistrictSnapshot(OBSERVATORY_CONFIG, save, state, activeDistrictCount, requiredPrereqCount);
