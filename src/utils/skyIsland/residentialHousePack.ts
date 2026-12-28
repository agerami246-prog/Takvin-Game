/**
 * @file residentialHousePack.ts
 * @description Roadmap 4 — Wave 4, Phase 17/50 (Global Phase 147/200):
 * «کوی سفال‌سرخ — پک خانه‌های مسکونی Low-Poly»
 * 4 cozy Low-Poly house variants with terracotta roofs, chimneys, warm lit windows, and porches.
 */

import {
  clearDistrictState,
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
import { computeSmartPlotAlignments } from './smartPlotAlignmentGrid';

export const SKY_ISLAND_RESIDENTIAL_PACK_DISTRICT_ID = 'residential_house_pack' as const;
export const SKY_ISLAND_RESIDENTIAL_PACK_STORAGE_PREFIX = 'takvin_sky_island_residential_pack_v1_' as const;

export type ResidentialPackMode = 'cozy_hearth' | 'artisan_courtyards' | 'sunlit_terraces';
export type ResidentialHouseVariantId = 'cottage_terracotta' | 'porch_gable' | 'chimney_villa' | 'courtyard_duplex';

export interface ResidentialHouseInstanceSpec {
  readonly plotId: string;
  readonly variant: ResidentialHouseVariantId;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly facingRad: number;
  readonly roofHex: string;
  readonly wallHex: string;
  readonly hasChimney: boolean;
  readonly hasPorch: boolean;
}

const HOUSE_VARIANTS: readonly ResidentialHouseVariantId[] = Object.freeze([
  'cottage_terracotta',
  'porch_gable',
  'chimney_villa',
  'courtyard_duplex',
]);

const ROOF_PALETTE: readonly string[] = Object.freeze(['#c94a38', '#d95f43', '#b83f32', '#cf553b']);
const WALL_PALETTE: readonly string[] = Object.freeze(['#f6efe2', '#f3e9d7', '#f8f2e7', '#efe4cf']);

export const RESIDENTIAL_PACK_CONFIG: SkyIslandDistrictConfig<ResidentialPackMode> = Object.freeze({
  phaseNumber: 17,
  globalPhaseNumber: 147,
  waveNumber: 4,
  districtId: SKY_ISLAND_RESIDENTIAL_PACK_DISTRICT_ID,
  storagePrefix: SKY_ISLAND_RESIDENTIAL_PACK_STORAGE_PREFIX,
  titleFa: 'کوی سفال‌سرخ (پک خانه‌های مسکونی)',
  subtitleFa: 'چهار تنوع خانه دنج با سقف سفالی، دودکش، پنجره روشن و ایوان',
  loreSummaryFa: 'خانه‌های دنج با بام‌های سفالی و ایوان‌های گرم پیرامون میدان قد می‌کشند و چراغ زندگی در محله روشن می‌شود.',
  defaultMode: 'cozy_hearth',
  modeOrder: ['cozy_hearth', 'artisan_courtyards', 'sunlit_terraces'] as const,
  presets: Object.freeze({
    cozy_hearth: {
      id: 'cozy_hearth',
      titleFa: 'اجاق‌های گرم',
      shortLabelFa: 'اجاق گرم',
      loreNoteFa: 'خانه‌های آرام با دودکش‌های روشن؛ آسایش خانواده‌ها و استواری جمعیت را بالا می‌برد.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.05,
      resilienceBonusRatio: 0.10,
      wearPerTick: 0.8,
    },
    artisan_courtyards: {
      id: 'artisan_courtyards',
      titleFa: 'حیاط‌های پیشه‌وری',
      shortLabelFa: 'پیشه‌وری',
      loreNoteFa: 'ایوان‌ها به کارگاه‌های خانگی بدل می‌شوند و چرخه تولید و تجارت رونق می‌گیرد.',
      tradeBonusRatio: 0.13,
      energyBonusRatio: 0.06,
      wisdomBonusRatio: 0.04,
      resilienceBonusRatio: 0.05,
      wearPerTick: 1.0,
    },
    sunlit_terraces: {
      id: 'sunlit_terraces',
      titleFa: 'مهتابی‌های آفتاب‌گیر',
      shortLabelFa: 'مهتابی',
      loreNoteFa: 'پنجره‌های روشن و ایوان‌های رو به افق، بهره‌وری انرژی و آرامش فکری می‌آفرینند.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.10,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.06,
      wearPerTick: 0.9,
    },
  }),
  buildCost: Object.freeze({ gold: 800, energy: 400, manaStones: 7 }),
  maintenanceCost: Object.freeze({ gold: 125, energy: 70, manaStones: 0 }),
  synergyBonusPerMatch: 0.045,
});

export type ResidentialPackState = SkyIslandDistrictState<ResidentialPackMode>;
export type ResidentialPackSnapshot = SkyIslandDistrictSnapshot<ResidentialPackMode>;

export function computeResidentialHouseInstances(): readonly ResidentialHouseInstanceSpec[] {
  const plots = computeSmartPlotAlignments().filter((p) => p.zone === 'residential');
  return plots.map((plot, idx) => ({
    plotId: plot.plotId,
    variant: HOUSE_VARIANTS[idx % HOUSE_VARIANTS.length],
    x: plot.x,
    y: 0.045,
    z: plot.z,
    facingRad: plot.facingRad,
    roofHex: ROOF_PALETTE[idx % ROOF_PALETTE.length],
    wallHex: WALL_PALETTE[idx % WALL_PALETTE.length],
    hasChimney: idx % 2 === 0 || idx % 4 === 2,
    hasPorch: idx % 4 !== 0,
  }));
}

export const loadResidentialPackState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  loadDistrictState(RESIDENTIAL_PACK_CONFIG, saveId, storage);
export const saveResidentialPackState = (saveId: string | null | undefined, state: ResidentialPackState, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  saveDistrictState(RESIDENTIAL_PACK_CONFIG, saveId, state, storage);
export const clearResidentialPackState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  clearDistrictState(RESIDENTIAL_PACK_CONFIG, saveId, storage);
export const constructResidentialHousePack = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  constructDistrict(RESIDENTIAL_PACK_CONFIG, saveId, nowMs, storage);
export const setResidentialPackMode = (saveId: string | null | undefined, mode: ResidentialPackMode, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  setDistrictMode(RESIDENTIAL_PACK_CONFIG, saveId, mode, nowMs, storage);
export const maintainResidentialHousePack = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  maintainDistrict(RESIDENTIAL_PACK_CONFIG, saveId, nowMs, storage);
export const computeResidentialPackSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: ResidentialPackState | null | undefined,
  prereqBuiltCount: number,
): ResidentialPackSnapshot => computeDistrictSnapshot(RESIDENTIAL_PACK_CONFIG, save, state, prereqBuiltCount, 16);
