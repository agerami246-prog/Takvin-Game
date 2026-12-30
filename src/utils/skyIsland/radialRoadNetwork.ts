/**
 * @file radialRoadNetwork.ts
 * @description Roadmap 4 — Wave 3, Phase 11/50 (Global Phase 141/200):
 * «شاهراه سپید — مولد راه‌های شعاعی و حلقوی»
 * Cobblestone radial avenues & concentric ring boulevards around the central canal.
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

export const SKY_ISLAND_RADIAL_ROADS_DISTRICT_ID = 'radial_road_network' as const;
export const SKY_ISLAND_RADIAL_ROADS_STORAGE_PREFIX = 'takvin_sky_island_radial_roads_v1_' as const;
export const RADIAL_ROAD_SURFACE_Y = 0.045 as const;
export const RADIAL_ROAD_INNER_RING_RADIUS = 4.6 as const;
export const RADIAL_ROAD_OUTER_RING_RADIUS = 7.9 as const;
export const RADIAL_ROAD_AVENUE_COUNT = 8 as const;

export type RadialRoadMode = 'merchant_cobble' | 'ceremonial_marble' | 'swift_relay';

export interface RadialRoadSegmentSpec {
  readonly id: string;
  readonly kind: 'radial' | 'ring';
  readonly angleRad: number;
  readonly innerRadius: number;
  readonly outerRadius: number;
  readonly width: number;
  readonly surfaceY: number;
}

export const RADIAL_ROAD_CONFIG: SkyIslandDistrictConfig<RadialRoadMode> = Object.freeze({
  phaseNumber: 11,
  globalPhaseNumber: 141,
  waveNumber: 3,
  districtId: SKY_ISLAND_RADIAL_ROADS_DISTRICT_ID,
  storagePrefix: SKY_ISLAND_RADIAL_ROADS_STORAGE_PREFIX,
  titleFa: 'شاهراه سپید (راه‌های شعاعی و حلقوی)',
  subtitleFa: 'خیابان‌های سنگفرش منظم حول کانال مرکزی',
  loreSummaryFa: 'سنگفرش‌های تراش‌خورده از مرکز تا لبه جزیره می‌کشند تا کاروان و شهروند بی‌درنگ به هر کوی برسند.',
  defaultMode: 'merchant_cobble',
  modeOrder: ['merchant_cobble', 'ceremonial_marble', 'swift_relay'] as const,
  presets: Object.freeze({
    merchant_cobble: {
      id: 'merchant_cobble',
      titleFa: 'سنگفرش کاروانی',
      shortLabelFa: 'کاروانی',
      loreNoteFa: 'گذرگاه پهن بازرگانان؛ چرخ گردونه‌ها بی‌لغزش از پل تا بازار می‌چرخد.',
      tradeBonusRatio: 0.09,
      energyBonusRatio: 0.02,
      wisdomBonusRatio: 0.02,
      resilienceBonusRatio: 0.03,
      wearPerTick: 1.0,
    },
    ceremonial_marble: {
      id: 'ceremonial_marble',
      titleFa: 'آیین‌راه مرمری',
      shortLabelFa: 'آیین‌راه',
      loreNoteFa: 'سنگ سپید جلایافته برای آیین‌های شهر؛ شکوه معمار را در هر گام نشان می‌دهد.',
      tradeBonusRatio: 0.05,
      energyBonusRatio: 0.03,
      wisdomBonusRatio: 0.08,
      resilienceBonusRatio: 0.04,
      wearPerTick: 1.2,
    },
    swift_relay: {
      id: 'swift_relay',
      titleFa: 'پیک‌راه تندرو',
      shortLabelFa: 'پیک‌راه',
      loreNoteFa: 'مسیر سبک و مستحکم برای پیک‌ها و نگهبانان؛ نگهداری اندک و پایداری بالا.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.06,
      wisdomBonusRatio: 0.03,
      resilienceBonusRatio: 0.07,
      wearPerTick: 0.6,
    },
  }),
  buildCost: Object.freeze({ gold: 520, energy: 280, manaStones: 5 }),
  maintenanceCost: Object.freeze({ gold: 95, energy: 55, manaStones: 0 }),
  synergyBonusPerMatch: 0.04,
});

export type RadialRoadState = SkyIslandDistrictState<RadialRoadMode>;
export type RadialRoadSnapshot = SkyIslandDistrictSnapshot<RadialRoadMode>;

export function computeRadialRoadLayout(): readonly RadialRoadSegmentSpec[] {
  const segments: RadialRoadSegmentSpec[] = [
    {
      id: 'ring_inner',
      kind: 'ring',
      angleRad: 0,
      innerRadius: RADIAL_ROAD_INNER_RING_RADIUS - 0.36,
      outerRadius: RADIAL_ROAD_INNER_RING_RADIUS + 0.36,
      width: 0.72,
      surfaceY: RADIAL_ROAD_SURFACE_Y,
    },
    {
      id: 'ring_outer',
      kind: 'ring',
      angleRad: 0,
      innerRadius: RADIAL_ROAD_OUTER_RING_RADIUS - 0.32,
      outerRadius: RADIAL_ROAD_OUTER_RING_RADIUS + 0.32,
      width: 0.64,
      surfaceY: RADIAL_ROAD_SURFACE_Y,
    },
  ];
  for (let i = 0; i < RADIAL_ROAD_AVENUE_COUNT; i += 1) {
    const angleRad = (i * Math.PI * 2) / RADIAL_ROAD_AVENUE_COUNT;
    segments.push({
      id: `avenue_${i}`,
      kind: 'radial',
      angleRad,
      innerRadius: 2.35,
      outerRadius: RADIAL_ROAD_OUTER_RING_RADIUS + 0.32,
      width: i % 2 === 0 ? 0.68 : 0.46,
      surfaceY: RADIAL_ROAD_SURFACE_Y,
    });
  }
  return segments;
}

export const loadRadialRoadState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  loadDistrictState(RADIAL_ROAD_CONFIG, saveId, storage);
export const saveRadialRoadState = (saveId: string | null | undefined, state: RadialRoadState, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  saveDistrictState(RADIAL_ROAD_CONFIG, saveId, state, storage);
export const clearRadialRoadState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  clearDistrictState(RADIAL_ROAD_CONFIG, saveId, storage);
export const constructRadialRoadNetwork = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  constructDistrict(RADIAL_ROAD_CONFIG, saveId, nowMs, storage);
export const setRadialRoadMode = (saveId: string | null | undefined, mode: RadialRoadMode, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  setDistrictMode(RADIAL_ROAD_CONFIG, saveId, mode, nowMs, storage);
export const maintainRadialRoadNetwork = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  maintainDistrict(RADIAL_ROAD_CONFIG, saveId, nowMs, storage);
export const computeRadialRoadSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: RadialRoadState | null | undefined,
  prereqBuiltCount: number,
): RadialRoadSnapshot => computeDistrictSnapshot(RADIAL_ROAD_CONFIG, save, state, prereqBuiltCount, 10);
