/**
 * @file solarIsletStructures.ts
 * @description Roadmap 4 — Wave 5, Phase 24/50 (Global Phase 154/200):
 * Satellite Islet Solar Farms («مزارع خورشیدی جزایر اقماری»)
 * placing blue photovoltaic arrays and wireless energy relays on the 6 satellite islets.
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

export type SolarIsletsMode = 'helios_harvest' | 'relay_beam' | 'dawn_angle';

export interface SolarIsletArraySpec {
  readonly isletIndex: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly facingRad: number;
  readonly panelTiltRad: number;
  readonly hasRelayPylon: boolean;
}

export const SOLAR_ISLETS_STORAGE_PREFIX = 'takvin_sky_island_solar_islets_v1_';
export const SOLAR_ISLET_ARRAY_COUNT = 6;

export const SOLAR_ISLETS_CONFIG: SkyIslandDistrictConfig<SolarIsletsMode> = Object.freeze({
  phaseNumber: 24,
  globalPhaseNumber: 154,
  waveNumber: 5,
  districtId: 'solar_islet_structures',
  storagePrefix: SOLAR_ISLETS_STORAGE_PREFIX,
  titleFa: 'مزارع خورشیدی جزایر اقماری',
  subtitleFa: 'پنل‌های خورشیدی آبی‌رنگ و رله‌های انتقال انرژی روی ۶ جزیره کوچک اطراف',
  loreSummaryFa:
    'بر فراز صخره‌های معلق پیرامون، آینه‌ها و صفحه‌های لاجوردی نور آفتاب را مستقیم به کوره کوانتومی می‌فرستند.',
  defaultMode: 'helios_harvest',
  modeOrder: Object.freeze(['helios_harvest', 'relay_beam', 'dawn_angle'] as const),
  presets: Object.freeze({
    helios_harvest: {
      id: 'helios_harvest',
      titleFa: 'برداشت آفتاب',
      shortLabelFa: 'آفتاب',
      loreNoteFa: 'بیشینه جذب تابش روی هر شش جزیره اقماری.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.18,
      wisdomBonusRatio: 0.05,
      resilienceBonusRatio: 0.05,
      wearPerTick: 0.8,
    },
    relay_beam: {
      id: 'relay_beam',
      titleFa: 'پرتو رله مرکزی',
      shortLabelFa: 'رله',
      loreNoteFa: 'انتقال متمرکز توان به راکتور کوانتومی و بندرگاه فضایی.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.2,
      wisdomBonusRatio: 0.06,
      resilienceBonusRatio: 0.04,
      wearPerTick: 1.05,
    },
    dawn_angle: {
      id: 'dawn_angle',
      titleFa: 'زاویه سپیده‌دم',
      shortLabelFa: 'سپیده',
      loreNoteFa: 'آرایش محافظه‌کارانه پنل‌ها برای ایمنی در بادهای مرتفع.',
      tradeBonusRatio: 0.05,
      energyBonusRatio: 0.13,
      wisdomBonusRatio: 0.05,
      resilienceBonusRatio: 0.09,
      wearPerTick: 0.5,
    },
  }),
  buildCost: Object.freeze({ gold: 1290, energy: 640, manaStones: 12 }),
  maintenanceCost: Object.freeze({ gold: 180, energy: 85, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.06,
});

export type SolarIsletsState = SkyIslandDistrictState<SolarIsletsMode>;
export type SolarIsletsSnapshot = SkyIslandDistrictSnapshot<SolarIsletsMode>;

export function getSolarPanelCountForQuality(
  quality: GraphicsQualityMode | undefined,
  thermalPresetId?: ThermalPresetId,
): number {
  if (thermalPresetId === 'ultra_cool') return 3;
  if (quality === 'medium' && thermalPresetId === 'balanced') return 4;
  return SOLAR_ISLET_ARRAY_COUNT;
}

export function computeSolarIsletArraySpecs(count = SOLAR_ISLET_ARRAY_COUNT): readonly SolarIsletArraySpec[] {
  const safeCount = Math.max(1, Math.min(SOLAR_ISLET_ARRAY_COUNT, Math.floor(count)));
  const out: SolarIsletArraySpec[] = [];
  const orbitRadius = 6.55;
  for (let i = 0; i < safeCount; i += 1) {
    const angle = (i / SOLAR_ISLET_ARRAY_COUNT) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(angle) * orbitRadius;
    const z = Math.sin(angle) * orbitRadius;
    const y = 0.24 + (i % 2 === 0 ? 0.14 : -0.06);
    out.push(
      Object.freeze({
        isletIndex: i,
        x: Math.round(x * 1000) / 1000,
        y: Math.round(y * 1000) / 1000,
        z: Math.round(z * 1000) / 1000,
        facingRad: Math.round((angle + Math.PI) * 1000) / 1000,
        panelTiltRad: 0.38,
        hasRelayPylon: true,
      }),
    );
  }
  return Object.freeze(out);
}

export const loadSolarIsletsState = (saveId?: string | null) =>
  loadDistrictState(SOLAR_ISLETS_CONFIG, saveId);
export const saveSolarIsletsState = (saveId: string | null | undefined, state: SolarIsletsState) =>
  saveDistrictState(SOLAR_ISLETS_CONFIG, saveId, state);
export const constructSolarIslets = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(SOLAR_ISLETS_CONFIG, saveId, nowMs);
export const setSolarIsletsMode = (
  saveId: string | null | undefined,
  mode: SolarIsletsMode,
  nowMs?: number,
) => setDistrictMode(SOLAR_ISLETS_CONFIG, saveId, mode, nowMs);
export const maintainSolarIslets = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(SOLAR_ISLETS_CONFIG, saveId, nowMs);
export const computeSolarIsletsSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: SolarIsletsState,
  activeDistrictCount: number,
  requiredPrereqCount = 23,
): SolarIsletsSnapshot =>
  computeDistrictSnapshot(
    SOLAR_ISLETS_CONFIG,
    save,
    state,
    activeDistrictCount,
    requiredPrereqCount,
  );
