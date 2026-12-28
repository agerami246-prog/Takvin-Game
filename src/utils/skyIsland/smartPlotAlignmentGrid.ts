/**
 * @file smartPlotAlignmentGrid.ts
 * @description Roadmap 4 — Wave 3, Phase 14/50 (Global Phase 144/200):
 * «شبکه هوشمند قطعات ساخت»
 * Automatically orients every building plot toward the nearest road and connects its entrance walkway.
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
  RADIAL_ROAD_INNER_RING_RADIUS,
  RADIAL_ROAD_OUTER_RING_RADIUS,
} from './radialRoadNetwork';

export const SKY_ISLAND_SMART_PLOTS_DISTRICT_ID = 'smart_plot_alignment_grid' as const;
export const SKY_ISLAND_SMART_PLOTS_STORAGE_PREFIX = 'takvin_sky_island_smart_plots_v1_' as const;
export const SMART_PLOT_WALKWAY_SURFACE_Y = 0.052 as const;
export const SMART_PLOT_TOTAL_SLOTS = 16 as const;

export type SmartPlotGridMode = 'harmonious_ring' | 'dense_artisans' | 'garden_estates';

export interface SmartAlignedPlotSpec {
  readonly plotId: string;
  readonly ring: 'inner' | 'outer';
  readonly zone: 'residential' | 'cultural' | 'civic';
  readonly x: number;
  readonly z: number;
  /** Exact Y-rotation (radians) so the front door faces the nearest ring road. */
  readonly facingRad: number;
  readonly walkwayStartX: number;
  readonly walkwayStartZ: number;
  readonly walkwayEndX: number;
  readonly walkwayEndZ: number;
}

export const SMART_PLOTS_CONFIG: SkyIslandDistrictConfig<SmartPlotGridMode> = Object.freeze({
  phaseNumber: 14,
  globalPhaseNumber: 144,
  waveNumber: 3,
  districtId: SKY_ISLAND_SMART_PLOTS_DISTRICT_ID,
  storagePrefix: SKY_ISLAND_SMART_PLOTS_STORAGE_PREFIX,
  titleFa: 'شبکه هوشمند قطعات ساخت',
  subtitleFa: 'تراز خودکار بناها رو به خیابان و اتصال مسیر ورودی',
  loreSummaryFa: 'هر قطعه زمین با پرگار معمار تراز می‌شود تا درِ هر خانه دقیقاً رو به خیابان بگشاید و کوچه‌ای تنگ نماند.',
  defaultMode: 'harmonious_ring',
  modeOrder: ['harmonious_ring', 'dense_artisans', 'garden_estates'] as const,
  presets: Object.freeze({
    harmonious_ring: {
      id: 'harmonious_ring',
      titleFa: 'چیدمان هم‌آهنگ حلقوی',
      shortLabelFa: 'هم‌آهنگ',
      loreNoteFa: 'توازن میان فضای سبز و دسترسی سریع به شاهراه؛ مناسب رشد متعادل محله‌ها.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.06,
      resilienceBonusRatio: 0.06,
      wearPerTick: 0.8,
    },
    dense_artisans: {
      id: 'dense_artisans',
      titleFa: 'راسته پیشه‌وران',
      shortLabelFa: 'پیشه‌وران',
      loreNoteFa: 'پیوند فشرده قطعات به مسیر بازار؛ تولید و بازرگانی شهری را شتاب می‌دهد.',
      tradeBonusRatio: 0.11,
      energyBonusRatio: 0.06,
      wisdomBonusRatio: 0.03,
      resilienceBonusRatio: 0.04,
      wearPerTick: 1.1,
    },
    garden_estates: {
      id: 'garden_estates',
      titleFa: 'باغ‌محله‌های گشوده',
      shortLabelFa: 'باغ‌محله',
      loreNoteFa: 'حیاط‌های دلباز و نورگیر میان بناها؛ دانش، آرامش و پایداری شهر را تقویت می‌کند.',
      tradeBonusRatio: 0.04,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.10,
      resilienceBonusRatio: 0.09,
      wearPerTick: 0.7,
    },
  }),
  buildCost: Object.freeze({ gold: 630, energy: 320, manaStones: 6 }),
  maintenanceCost: Object.freeze({ gold: 105, energy: 60, manaStones: 0 }),
  synergyBonusPerMatch: 0.04,
});

export type SmartPlotsState = SkyIslandDistrictState<SmartPlotGridMode>;
export type SmartPlotsSnapshot = SkyIslandDistrictSnapshot<SmartPlotGridMode>;

/**
 * Pure deterministic plot alignment solver:
 * Places 8 inner-ring plots (facing inward to the inner ring road) and 8 outer-ring plots
 * (facing inward to the outer ring road), automatically computing exact facing radians and walkways.
 */
export function computeSmartPlotAlignments(): readonly SmartAlignedPlotSpec[] {
  const plots: SmartAlignedPlotSpec[] = [];
  const innerPlotRadius = RADIAL_ROAD_INNER_RING_RADIUS + 1.35;
  const outerPlotRadius = RADIAL_ROAD_OUTER_RING_RADIUS + 1.15;

  for (let i = 0; i < 8; i += 1) {
    const theta = ((i + 0.5) * Math.PI * 2) / 8;
    const x = Math.cos(theta) * innerPlotRadius;
    const z = Math.sin(theta) * innerPlotRadius;
    const roadX = Math.cos(theta) * (RADIAL_ROAD_INNER_RING_RADIUS + 0.34);
    const roadZ = Math.sin(theta) * (RADIAL_ROAD_INNER_RING_RADIUS + 0.34);
    const facingRad = Math.atan2(roadX - x, roadZ - z);
    plots.push({
      plotId: `plot_inner_${i}`,
      ring: 'inner',
      zone: i >= 4 && i <= 6 ? 'cultural' : 'residential',
      x,
      z,
      facingRad,
      walkwayStartX: x,
      walkwayStartZ: z,
      walkwayEndX: roadX,
      walkwayEndZ: roadZ,
    });
  }

  for (let i = 0; i < 8; i += 1) {
    const theta = ((i + 0.5) * Math.PI * 2) / 8;
    const x = Math.cos(theta) * outerPlotRadius;
    const z = Math.sin(theta) * outerPlotRadius;
    const roadX = Math.cos(theta) * (RADIAL_ROAD_OUTER_RING_RADIUS + 0.30);
    const roadZ = Math.sin(theta) * (RADIAL_ROAD_OUTER_RING_RADIUS + 0.30);
    const facingRad = Math.atan2(roadX - x, roadZ - z);
    plots.push({
      plotId: `plot_outer_${i}`,
      ring: 'outer',
      zone: i === 5 ? 'cultural' : 'residential',
      x,
      z,
      facingRad,
      walkwayStartX: x,
      walkwayStartZ: z,
      walkwayEndX: roadX,
      walkwayEndZ: roadZ,
    });
  }

  return plots;
}

export const loadSmartPlotsState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  loadDistrictState(SMART_PLOTS_CONFIG, saveId, storage);
export const saveSmartPlotsState = (saveId: string | null | undefined, state: SmartPlotsState, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  saveDistrictState(SMART_PLOTS_CONFIG, saveId, state, storage);
export const clearSmartPlotsState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  clearDistrictState(SMART_PLOTS_CONFIG, saveId, storage);
export const constructSmartPlotAlignmentGrid = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  constructDistrict(SMART_PLOTS_CONFIG, saveId, nowMs, storage);
export const setSmartPlotsMode = (saveId: string | null | undefined, mode: SmartPlotGridMode, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  setDistrictMode(SMART_PLOTS_CONFIG, saveId, mode, nowMs, storage);
export const maintainSmartPlotAlignmentGrid = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  maintainDistrict(SMART_PLOTS_CONFIG, saveId, nowMs, storage);
export const computeSmartPlotsSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: SmartPlotsState | null | undefined,
  prereqBuiltCount: number,
): SmartPlotsSnapshot => computeDistrictSnapshot(SMART_PLOTS_CONFIG, save, state, prereqBuiltCount, 13);
