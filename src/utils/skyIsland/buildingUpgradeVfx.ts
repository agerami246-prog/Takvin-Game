/**
 * @file buildingUpgradeVfx.ts
 * @description Roadmap 4 — Wave 8, Phase 39/50 (Global Phase 169/200):
 * Building Upgrade & Construction VFX («هاله شکوفایی و ارتقا») providing
 * Zero-Allocation spring pop-in curves, golden light pillars, and thermal-capped sparks.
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

export type BuildingUpgradeVfxMode = 'golden_pillar' | 'azure_surge' | 'minimal_flash';

export interface UpgradeVfxFrameBuffer {
  popScale: number;
  pillarOpacity: number;
  pillarHeight: number;
  sparkRadius: number;
}

export const BUILDING_UPGRADE_VFX_STORAGE_PREFIX = 'takvin_sky_island_upgrade_vfx_v1_';

export const BUILDING_UPGRADE_VFX_CONFIG: SkyIslandDistrictConfig<BuildingUpgradeVfxMode> = Object.freeze({
  phaseNumber: 39,
  globalPhaseNumber: 169,
  waveNumber: 8,
  districtId: 'building_upgrade_vfx',
  storagePrefix: BUILDING_UPGRADE_VFX_STORAGE_PREFIX,
  titleFa: 'هاله شکوفایی و ارتقا',
  subtitleFa: 'انیمیشن فنری ساخت‌وساز، ستون نور طلایی و جرقه‌های کوتاه هنگام ارتقای سازه‌ها',
  loreSummaryFa:
    'هر بار که بنایی به سطحی بالاتر می‌رسد، ستونی از نور زرین به آسمان برمی‌خیزد و پیشرفت شهر را جشن می‌گیرد.',
  defaultMode: 'golden_pillar',
  modeOrder: Object.freeze(['golden_pillar', 'azure_surge', 'minimal_flash'] as const),
  presets: Object.freeze({
    golden_pillar: {
      id: 'golden_pillar',
      titleFa: 'ستون نور زرین',
      shortLabelFa: 'زرین',
      loreNoteFa: 'ستون نور طلایی همراه با جرقه‌های کوتاه جشن ارتقا.',
      tradeBonusRatio: 0.09,
      energyBonusRatio: 0.07,
      wisdomBonusRatio: 0.1,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.7,
    },
    azure_surge: {
      id: 'azure_surge',
      titleFa: 'موج فیروزه‌ای',
      shortLabelFa: 'فیروزه‌ای',
      loreNoteFa: 'درخشش انرژی آبی هم‌رنگ بلورهای اتر جزیره.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.11,
      wisdomBonusRatio: 0.11,
      resilienceBonusRatio: 0.07,
      wearPerTick: 0.8,
    },
    minimal_flash: {
      id: 'minimal_flash',
      titleFa: 'درخشش سبک',
      shortLabelFa: 'سبک',
      loreNoteFa: 'افکت کوتاه و بسیار کم‌هزینه برای دستگاه‌های موبایل.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.08,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.12,
      wearPerTick: 0.45,
    },
  }),
  buildCost: Object.freeze({ gold: 1050, energy: 500, manaStones: 11 }),
  maintenanceCost: Object.freeze({ gold: 145, energy: 78, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.06,
});

export type BuildingUpgradeVfxState = SkyIslandDistrictState<BuildingUpgradeVfxMode>;
export type BuildingUpgradeVfxSnapshot = SkyIslandDistrictSnapshot<BuildingUpgradeVfxMode>;

export function getUpgradeSparkCountForQuality(
  quality?: GraphicsQualityMode,
  thermalPresetId?: ThermalPresetId,
  prefersReducedMotion = false,
): number {
  if (prefersReducedMotion || thermalPresetId === 'ultra_cool') return 0;
  if (quality === 'medium' || thermalPresetId === 'balanced') return 12;
  return 28;
}

export function createUpgradeVfxBuffer(): UpgradeVfxFrameBuffer {
  return { popScale: 1, pillarOpacity: 0, pillarHeight: 0, sparkRadius: 0 };
}

export function fillUpgradeVfxInto(
  out: UpgradeVfxFrameBuffer,
  progress01: number,
  prefersReducedMotion: boolean,
): UpgradeVfxFrameBuffer {
  const p = Math.max(0, Math.min(1, Number.isFinite(progress01) ? progress01 : 1));
  if (prefersReducedMotion) {
    out.popScale = 1;
    out.pillarOpacity = p > 0 && p < 1 ? 0.35 : 0;
    out.pillarHeight = 1.6;
    out.sparkRadius = 0;
    return out;
  }
  // Damped spring overshoot on pop-in
  out.popScale = p >= 1 ? 1 : 1 + Math.sin(p * Math.PI * 2.5) * 0.18 * (1 - p);
  out.pillarOpacity = Math.sin(p * Math.PI) * 0.72;
  out.pillarHeight = 0.6 + p * 2.4;
  out.sparkRadius = 0.25 + p * 0.95;
  return out;
}

export const loadBuildingUpgradeVfxState = (saveId?: string | null) =>
  loadDistrictState(BUILDING_UPGRADE_VFX_CONFIG, saveId);
export const saveBuildingUpgradeVfxState = (
  saveId: string | null | undefined,
  state: BuildingUpgradeVfxState,
) => saveDistrictState(BUILDING_UPGRADE_VFX_CONFIG, saveId, state);
export const constructBuildingUpgradeVfx = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(BUILDING_UPGRADE_VFX_CONFIG, saveId, nowMs);
export const setBuildingUpgradeVfxMode = (
  saveId: string | null | undefined,
  mode: BuildingUpgradeVfxMode,
  nowMs?: number,
) => setDistrictMode(BUILDING_UPGRADE_VFX_CONFIG, saveId, mode, nowMs);
export const maintainBuildingUpgradeVfx = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(BUILDING_UPGRADE_VFX_CONFIG, saveId, nowMs);
export const computeBuildingUpgradeVfxSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: BuildingUpgradeVfxState,
  completedPriorCount: number,
  requiredPriorCount = 38,
): BuildingUpgradeVfxSnapshot =>
  computeDistrictSnapshot(
    BUILDING_UPGRADE_VFX_CONFIG,
    saveLike,
    state,
    completedPriorCount,
    requiredPriorCount,
  );
