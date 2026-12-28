/**
 * @file roadCurbDetails.ts
 * @description Roadmap 4 — Wave 3, Phase 13/50 (Global Phase 143/200):
 * «جدول‌بندی سنگی راه‌گذر — جزئیات لبه مسیر»
 * Carved stone curbs and soft grass-to-cobble border trim along every road edge.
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
import {
  RADIAL_ROAD_AVENUE_COUNT,
  RADIAL_ROAD_INNER_RING_RADIUS,
  RADIAL_ROAD_OUTER_RING_RADIUS,
} from './radialRoadNetwork';

export const SKY_ISLAND_ROAD_CURBS_DISTRICT_ID = 'road_curb_details' as const;
export const SKY_ISLAND_ROAD_CURBS_STORAGE_PREFIX = 'takvin_sky_island_road_curbs_v1_' as const;
export const ROAD_CURB_SURFACE_Y = 0.115 as const;

export type RoadCurbMode = 'carved_limestone' | 'turquoise_inlay' | 'garden_verge';

export interface RoadCurbSegmentSpec {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly length: number;
  readonly height: number;
}

export const ROAD_CURBS_CONFIG: SkyIslandDistrictConfig<RoadCurbMode> = Object.freeze({
  phaseNumber: 13,
  globalPhaseNumber: 143,
  waveNumber: 3,
  districtId: SKY_ISLAND_ROAD_CURBS_DISTRICT_ID,
  storagePrefix: SKY_ISLAND_ROAD_CURBS_STORAGE_PREFIX,
  titleFa: 'جدول‌بندی سنگی راه‌گذر',
  subtitleFa: 'حاشیه سنگی لبه جاده‌ها و گذار نرم چمن به سنگفرش',
  loreSummaryFa: 'جدول‌های سنگی لبه‌های راه را مهار می‌کنند تا باران و خاک به سنگفرش رخنه نکند و چمن‌زار آراسته بماند.',
  defaultMode: 'carved_limestone',
  modeOrder: ['carved_limestone', 'turquoise_inlay', 'garden_verge'] as const,
  presets: Object.freeze({
    carved_limestone: {
      id: 'carved_limestone',
      titleFa: 'سنگ‌آهک تراش‌خورده',
      shortLabelFa: 'سنگ‌آهک',
      loreNoteFa: 'حاشیه مقاوم در برابر فرسایش باد و باران؛ هزینه نگهداری را به حداقل می‌رساند.',
      tradeBonusRatio: 0.05,
      energyBonusRatio: 0.03,
      wisdomBonusRatio: 0.03,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.6,
    },
    turquoise_inlay: {
      id: 'turquoise_inlay',
      titleFa: 'نگین‌کاری فیروزه‌ای',
      shortLabelFa: 'فیروزه‌کوب',
      loreNoteFa: 'رگه‌های فیروزه در حاشیه راه‌ها نور غروب را بازتاب می‌دهند و شکوه علمی می‌آفرینند.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.04,
      wearPerTick: 1.0,
    },
    garden_verge: {
      id: 'garden_verge',
      titleFa: 'حاشیه گل‌کاری‌شده',
      shortLabelFa: 'گل‌حاشیه',
      loreNoteFa: 'گذار نرم چمن و گل‌های کم‌آب کنار سنگفرش، نشاط محله و رونق بازار را بالا می‌برد.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.05,
      resilienceBonusRatio: 0.05,
      wearPerTick: 0.9,
    },
  }),
  buildCost: Object.freeze({ gold: 590, energy: 300, manaStones: 5 }),
  maintenanceCost: Object.freeze({ gold: 100, energy: 60, manaStones: 0 }),
  synergyBonusPerMatch: 0.04,
});

export type RoadCurbsState = SkyIslandDistrictState<RoadCurbMode>;
export type RoadCurbsSnapshot = SkyIslandDistrictSnapshot<RoadCurbMode>;

export function computeRoadCurbSegments(): readonly RoadCurbSegmentSpec[] {
  const curbs: RoadCurbSegmentSpec[] = [];
  const rings = [RADIAL_ROAD_INNER_RING_RADIUS, RADIAL_ROAD_OUTER_RING_RADIUS];
  const segmentsPerRing = 24;
  for (let rIdx = 0; rIdx < rings.length; rIdx += 1) {
    const r = rings[rIdx];
    for (let side = -1; side <= 1; side += 2) {
      const curbRadius = r + side * 0.38;
      for (let i = 0; i < segmentsPerRing; i += 1) {
        const theta = (i * Math.PI * 2) / segmentsPerRing;
        curbs.push({
          id: `ring_${rIdx}_${side > 0 ? 'out' : 'in'}_${i}`,
          x: Math.cos(theta) * curbRadius,
          y: ROAD_CURB_SURFACE_Y,
          z: Math.sin(theta) * curbRadius,
          rotY: -theta,
          length: (2 * Math.PI * curbRadius) / segmentsPerRing * 0.88,
          height: 0.08,
        });
      }
    }
  }
  for (let a = 0; a < RADIAL_ROAD_AVENUE_COUNT; a += 1) {
    const angle = (a * Math.PI * 2) / RADIAL_ROAD_AVENUE_COUNT;
    const midR = (RADIAL_ROAD_INNER_RING_RADIUS + RADIAL_ROAD_OUTER_RING_RADIUS) * 0.5;
    const perpX = -Math.sin(angle) * 0.36;
    const perpZ = Math.cos(angle) * 0.36;
    for (let side = -1; side <= 1; side += 2) {
      curbs.push({
        id: `ave_${a}_${side > 0 ? 'l' : 'r'}`,
        x: Math.cos(angle) * midR + perpX * side,
        y: ROAD_CURB_SURFACE_Y,
        z: Math.sin(angle) * midR + perpZ * side,
        rotY: -angle + Math.PI / 2,
        length: RADIAL_ROAD_OUTER_RING_RADIUS - RADIAL_ROAD_INNER_RING_RADIUS - 0.85,
        height: 0.08,
      });
    }
  }
  return curbs;
}

export const loadRoadCurbsState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  loadDistrictState(ROAD_CURBS_CONFIG, saveId, storage);
export const saveRoadCurbsState = (saveId: string | null | undefined, state: RoadCurbsState, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  saveDistrictState(ROAD_CURBS_CONFIG, saveId, state, storage);
export const clearRoadCurbsState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  clearDistrictState(ROAD_CURBS_CONFIG, saveId, storage);
export const constructRoadCurbDetails = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  constructDistrict(ROAD_CURBS_CONFIG, saveId, nowMs, storage);
export const setRoadCurbsMode = (saveId: string | null | undefined, mode: RoadCurbMode, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  setDistrictMode(ROAD_CURBS_CONFIG, saveId, mode, nowMs, storage);
export const maintainRoadCurbDetails = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  maintainDistrict(ROAD_CURBS_CONFIG, saveId, nowMs, storage);
export const computeRoadCurbsSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: RoadCurbsState | null | undefined,
  prereqBuiltCount: number,
): RoadCurbsSnapshot => computeDistrictSnapshot(ROAD_CURBS_CONFIG, save, state, prereqBuiltCount, 12);
