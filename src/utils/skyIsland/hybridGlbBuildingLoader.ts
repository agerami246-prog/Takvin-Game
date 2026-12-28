/**
 * @file hybridGlbBuildingLoader.ts
 * @description Roadmap 4 — Wave 10, Phase 48/50 (Global Phase 178/200):
 * Hybrid procedural + Blender `.glb` building loader registry («تالار تندیس‌های ترکیبی»)
 * enabling instant drop-in `.glb` replacement for key structures without altering game logic.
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

export type HybridGlbLoaderMode = 'hybrid_auto' | 'glb_preferred' | 'procedural_only';

export type HybridBuildingSlotId =
  | 'sky_island_core'
  | 'grand_town_hall'
  | 'bio_dome_shell'
  | 'galactic_rocket'
  | 'observatory_dome';

export interface HybridBuildingAssetSpec {
  readonly slotId: HybridBuildingSlotId;
  readonly titleFa: string;
  readonly glbPublicPath: string | null;
  readonly proceduralFallbackKey: string;
  readonly scale: number;
  readonly yOffset: number;
}

export interface HybridBuildingResolution {
  readonly slotId: HybridBuildingSlotId;
  readonly strategy: 'glb' | 'procedural_fallback';
  readonly resolvedPath: string | null;
  readonly proceduralFallbackKey: string;
  readonly scale: number;
}

export const HYBRID_GLB_LOADER_STORAGE_PREFIX = 'takvin_sky_island_hybrid_glb_loader_v1_' as const;

/**
 * Verified public `.glb` assets under `public/models/` paired with deterministic procedural fallbacks.
 */
export const HYBRID_GLB_BUILDING_REGISTRY: Readonly<
  Record<HybridBuildingSlotId, HybridBuildingAssetSpec>
> = Object.freeze({
  sky_island_core: Object.freeze({
    slotId: 'sky_island_core',
    titleFa: 'پیکره اصلی جزیره شناور',
    glbPublicPath: '/models/sky_island.glb',
    proceduralFallbackKey: 'floatingIslandBaseMesh',
    scale: 1.0,
    yOffset: 0,
  }),
  grand_town_hall: Object.freeze({
    slotId: 'grand_town_hall',
    titleFa: 'دیوان‌خانه بزرگ آفتاب',
    glbPublicPath: '/models/citadel_ancient.glb',
    proceduralFallbackKey: 'grandTownHallMesh',
    scale: 1.0,
    yOffset: 0.06,
  }),
  bio_dome_shell: Object.freeze({
    slotId: 'bio_dome_shell',
    titleFa: 'گنبد زیستگاه شیشه‌ای',
    glbPublicPath: '/models/citadel_scifi.glb',
    proceduralFallbackKey: 'bioDomeShellMesh',
    scale: 0.92,
    yOffset: 0.05,
  }),
  galactic_rocket: Object.freeze({
    slotId: 'galactic_rocket',
    titleFa: 'سفینه کهکشانی تکوین',
    glbPublicPath: null,
    proceduralFallbackKey: 'galacticRocketMesh',
    scale: 1.0,
    yOffset: 0.05,
  }),
  observatory_dome: Object.freeze({
    slotId: 'observatory_dome',
    titleFa: 'رصدخانه کیهانی',
    glbPublicPath: null,
    proceduralFallbackKey: 'observatoryBuildingMesh',
    scale: 1.0,
    yOffset: 0.05,
  }),
});

export const HYBRID_GLB_LOADER_CONFIG: SkyIslandDistrictConfig<HybridGlbLoaderMode> = Object.freeze({
  districtId: 'hybrid_glb_building_loader',
  waveNumber: 10,
  phaseNumber: 48,
  globalPhaseNumber: 178,
  storagePrefix: HYBRID_GLB_LOADER_STORAGE_PREFIX,
  titleFa: 'تالار تندیس‌های ترکیبی',
  subtitleFa: 'قابلیت جایگزینی آنی عمارت، گنبد و سفینه با مدل سه‌بعدی بلندر بدون تغییر منطق بازی',
  loreSummaryFa: 'گامی در تکمیل معماری و بهینه‌سازی نهایی شهر سه‌بعدی جزیره شناور تکوین.',
  minMainHouseLevel: 5,
  buildCost: Object.freeze({ gold: 660, energy: 390, manaStones: 6 }),
  maintenanceCost: Object.freeze({ gold: 120, energy: 60, manaStones: 0 }),
  synergyBonusPerMatch: 0.05,
  defaultMode: 'hybrid_auto',
  modeOrder: Object.freeze(['hybrid_auto', 'glb_preferred', 'procedural_only'] as const),
  presets: Object.freeze({
    hybrid_auto: Object.freeze({
      id: 'hybrid_auto',
      titleFa: 'ترکیب خودکار امن',
      shortLabelFa: 'ترکیب',
      loreNoteFa: 'بارگذاری مدل‌های آماده و جایگزینی آنی با مدل رویه‌ای در صورت نبود فایل.',
      tradeBonusRatio: 0.16,
      energyBonusRatio: 0.14,
      wisdomBonusRatio: 0.16,
      resilienceBonusRatio: 0.12,
      wearPerTick: 0.6,
    }),
    glb_preferred: Object.freeze({
      id: 'glb_preferred',
      titleFa: 'اولویت مدل‌های بلندر',
      shortLabelFa: 'اولویت',
      loreNoteFa: 'اولویت استفاده از مش‌های سفارشی برای سازه‌های شاخص شهر.',
      tradeBonusRatio: 0.18,
      energyBonusRatio: 0.12,
      wisdomBonusRatio: 0.18,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.6,
    }),
    procedural_only: Object.freeze({
      id: 'procedural_only',
      titleFa: 'حالت سبک رویه‌ای',
      shortLabelFa: 'حالت',
      loreNoteFa: 'رندر صددرصد سبک رویه‌ای برای کمترین مصرف رم در گوشی‌های اقتصادی.',
      tradeBonusRatio: 0.12,
      energyBonusRatio: 0.18,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.16,
      wearPerTick: 0.6,
    }),
  }),
});

export type HybridGlbLoaderState = SkyIslandDistrictState<HybridGlbLoaderMode>;
export type HybridGlbLoaderSnapshot = SkyIslandDistrictSnapshot<HybridGlbLoaderMode>;

export function resolveHybridBuildingAsset(
  slotId: HybridBuildingSlotId,
  mode: HybridGlbLoaderMode = 'hybrid_auto',
  customGlbOverrides?: Partial<Record<HybridBuildingSlotId, string>>,
): HybridBuildingResolution {
  const spec = HYBRID_GLB_BUILDING_REGISTRY[slotId];
  const candidatePath = customGlbOverrides?.[slotId] ?? spec.glbPublicPath;
  const isValidGlbPath =
    typeof candidatePath === 'string' && candidatePath.trim().toLowerCase().endsWith('.glb');

  if (mode === 'procedural_only' || !isValidGlbPath) {
    return {
      slotId,
      strategy: 'procedural_fallback',
      resolvedPath: null,
      proceduralFallbackKey: spec.proceduralFallbackKey,
      scale: spec.scale,
    };
  }
  return {
    slotId,
    strategy: 'glb',
    resolvedPath: candidatePath.trim(),
    proceduralFallbackKey: spec.proceduralFallbackKey,
    scale: spec.scale,
  };
}

export const loadHybridGlbLoaderState = (saveId?: string | null): HybridGlbLoaderState =>
  loadDistrictState(HYBRID_GLB_LOADER_CONFIG, saveId);
export const saveHybridGlbLoaderState = (saveId: string | null | undefined, state: HybridGlbLoaderState) =>
  saveDistrictState(HYBRID_GLB_LOADER_CONFIG, saveId, state);
export const constructHybridGlbLoader = (saveId?: string | null, nowMs?: number): HybridGlbLoaderState =>
  constructDistrict(HYBRID_GLB_LOADER_CONFIG, saveId, nowMs);
export const setHybridGlbLoaderMode = (
  saveId: string | null | undefined,
  mode: HybridGlbLoaderMode,
  nowMs?: number,
): HybridGlbLoaderState => setDistrictMode(HYBRID_GLB_LOADER_CONFIG, saveId, mode, nowMs);
export const maintainHybridGlbLoader = (saveId?: string | null, nowMs?: number): HybridGlbLoaderState =>
  maintainDistrict(HYBRID_GLB_LOADER_CONFIG, saveId, nowMs);
export const computeHybridGlbLoaderSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: HybridGlbLoaderState,
  priorWavesCompletedCount: number,
  requiredPriorCount = 40,
): HybridGlbLoaderSnapshot =>
  computeDistrictSnapshot(HYBRID_GLB_LOADER_CONFIG, saveLike, state, priorWavesCompletedCount, requiredPriorCount);
