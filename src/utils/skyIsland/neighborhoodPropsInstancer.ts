/**
 * @file neighborhoodPropsInstancer.ts
 * @description Roadmap 4 — Wave 4, Phase 20/50 (Global Phase 150/200 — Wave 4 Finale):
 * «آرایه‌های محله و حیاط»
 * Quality-scaled InstancedMesh placement for wooden fences, benches, warm street lanterns, and garden beds.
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
import type { GraphicsQualityMode } from '../../types/game';
import type { ThermalPresetId } from '../thermalPerformanceEngine';
import {
  RADIAL_ROAD_INNER_RING_RADIUS,
  RADIAL_ROAD_OUTER_RING_RADIUS,
} from './radialRoadNetwork';

export const SKY_ISLAND_NEIGHBORHOOD_PROPS_DISTRICT_ID = 'neighborhood_props_instancer' as const;
export const SKY_ISLAND_NEIGHBORHOOD_PROPS_STORAGE_PREFIX = 'takvin_sky_island_neighborhood_props_v1_' as const;
export const NEIGHBORHOOD_PROPS_MAX_COUNT = 64 as const;

export type NeighborhoodPropsMode = 'lantern_boulevards' | 'wooden_gardens' | 'civic_harmony';
export type NeighborhoodPropKind = 'lantern' | 'bench' | 'fence' | 'garden_bed';

export interface NeighborhoodPropTransformBuffer {
  kind: NeighborhoodPropKind;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
}

const PROP_KINDS: readonly NeighborhoodPropKind[] = Object.freeze([
  'lantern',
  'bench',
  'fence',
  'garden_bed',
]);

export const NEIGHBORHOOD_PROPS_CONFIG: SkyIslandDistrictConfig<NeighborhoodPropsMode> = Object.freeze({
  phaseNumber: 20,
  globalPhaseNumber: 150,
  waveNumber: 4,
  districtId: SKY_ISLAND_NEIGHBORHOOD_PROPS_DISTRICT_ID,
  storagePrefix: SKY_ISLAND_NEIGHBORHOOD_PROPS_STORAGE_PREFIX,
  titleFa: 'آرایه‌های محله و حیاط (پایان موج ۴)',
  subtitleFa: 'چراغ‌های خیابانی، نیمکت‌ها، نرده‌های چوبی و باغچه‌ها با رندر جمعیتی',
  loreSummaryFa: 'چراغ‌های گرم، نیمکت‌های چوبی و باغچه‌های کوچک کوچه به کوچه چیده می‌شوند تا جزیره حس خانه واقعی بگیرد.',
  defaultMode: 'lantern_boulevards',
  modeOrder: ['lantern_boulevards', 'wooden_gardens', 'civic_harmony'] as const,
  presets: Object.freeze({
    lantern_boulevards: {
      id: 'lantern_boulevards',
      titleFa: 'بلوارهای چراغانی',
      shortLabelFa: 'چراغانی',
      loreNoteFa: 'فانوس‌های گرم در شب راه بازرگانان و نگهبانان را روشن و امن نگه می‌دارند.',
      tradeBonusRatio: 0.11,
      energyBonusRatio: 0.08,
      wisdomBonusRatio: 0.07,
      resilienceBonusRatio: 0.10,
      wearPerTick: 0.8,
    },
    wooden_gardens: {
      id: 'wooden_gardens',
      titleFa: 'باغچه‌ها و نرده‌های چوبی',
      shortLabelFa: 'باغچه‌ها',
      loreNoteFa: 'حیاط‌های سرسبز کنار هر خانه نشاط شهروندان و بهره‌وری علمی را بالا می‌برد.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.07,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.09,
      wearPerTick: 0.7,
    },
    civic_harmony: {
      id: 'civic_harmony',
      titleFa: 'آراستگی کامل محله',
      shortLabelFa: 'آراستگی',
      loreNoteFa: 'تعادل نور، سایه نیمکت‌ها و باغچه‌ها؛ پایان باشکوه موج مسکونی و طلایی.',
      tradeBonusRatio: 0.10,
      energyBonusRatio: 0.09,
      wisdomBonusRatio: 0.10,
      resilienceBonusRatio: 0.11,
      wearPerTick: 0.75,
    },
  }),
  buildCost: Object.freeze({ gold: 940, energy: 460, manaStones: 9 }),
  maintenanceCost: Object.freeze({ gold: 140, energy: 80, manaStones: 0 }),
  synergyBonusPerMatch: 0.05,
});

export type NeighborhoodPropsState = SkyIslandDistrictState<NeighborhoodPropsMode>;
export type NeighborhoodPropsSnapshot = SkyIslandDistrictSnapshot<NeighborhoodPropsMode>;

export function getNeighborhoodPropCountForQuality(
  quality: GraphicsQualityMode | undefined,
  thermalPresetId?: ThermalPresetId,
): number {
  if (thermalPresetId === 'ultra_cool') return 12;
  if (quality === 'medium' && thermalPresetId === 'balanced') return 20;
  if (quality === 'medium') return 40;
  return NEIGHBORHOOD_PROPS_MAX_COUNT;
}

export function createNeighborhoodPropTransformBuffer(): NeighborhoodPropTransformBuffer {
  return { kind: 'lantern', x: 0, y: 0.08, z: 0, rotY: 0, scale: 1 };
}

/**
 * Strict Zero-Allocation deterministic prop placement along inner & outer boulevard verges.
 */
export function fillNeighborhoodPropTransformInto(
  out: NeighborhoodPropTransformBuffer,
  index: number,
  totalCount: number,
): NeighborhoodPropTransformBuffer {
  const safeTotal = Math.max(1, totalCount);
  const ring = index % 2 === 0 ? RADIAL_ROAD_INNER_RING_RADIUS + 0.56 : RADIAL_ROAD_OUTER_RING_RADIUS + 0.52;
  const theta = (index / safeTotal) * Math.PI * 2;
  out.kind = PROP_KINDS[index % PROP_KINDS.length];
  out.x = Math.cos(theta) * ring;
  out.z = Math.sin(theta) * ring;
  out.y = out.kind === 'lantern' ? 0.34 : 0.10;
  out.rotY = -theta + Math.PI / 2;
  out.scale = 0.88 + (index % 3) * 0.1;
  return out;
}

export const loadNeighborhoodPropsState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  loadDistrictState(NEIGHBORHOOD_PROPS_CONFIG, saveId, storage);
export const saveNeighborhoodPropsState = (saveId: string | null | undefined, state: NeighborhoodPropsState, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  saveDistrictState(NEIGHBORHOOD_PROPS_CONFIG, saveId, state, storage);
export const clearNeighborhoodPropsState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  clearDistrictState(NEIGHBORHOOD_PROPS_CONFIG, saveId, storage);
export const constructNeighborhoodProps = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  constructDistrict(NEIGHBORHOOD_PROPS_CONFIG, saveId, nowMs, storage);
export const setNeighborhoodPropsMode = (saveId: string | null | undefined, mode: NeighborhoodPropsMode, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  setDistrictMode(NEIGHBORHOOD_PROPS_CONFIG, saveId, mode, nowMs, storage);
export const maintainNeighborhoodProps = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  maintainDistrict(NEIGHBORHOOD_PROPS_CONFIG, saveId, nowMs, storage);
export const computeNeighborhoodPropsSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: NeighborhoodPropsState | null | undefined,
  prereqBuiltCount: number,
): NeighborhoodPropsSnapshot => computeDistrictSnapshot(NEIGHBORHOOD_PROPS_CONFIG, save, state, prereqBuiltCount, 19);
