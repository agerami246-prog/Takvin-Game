/**
 * @file workshopLevelVisuals.ts
 * @description Roadmap 4 — Wave 5, Phase 25/50 (Global Phase 155/200):
 * Workshop Visual Evolution Lv.1–10 («تکامل بصری کارگاه‌ها ۱ تا ۱۰»)
 * scaling spires, luminous aura rings, and golden-cyan accents up to Lv.10/10 glory.
 */

import {
  computeDistrictSnapshot,
  constructDistrict,
  loadDistrictState,
  maintainDistrict,
  saveDistrictState,
  setDistrictMode,
  upgradeDistrictLevel,
  type SkyIslandDistrictConfig,
  type SkyIslandDistrictSnapshot,
  type SkyIslandDistrictState,
} from './skyIslandDistrictFactory';
import type { SkyIslandSaveLike } from './skyIslandCoreEngine';

export type WorkshopVisualsMode = 'master_forge' | 'aether_halo' | 'artisan_balance';

export interface WorkshopLevelVisualSpec {
  readonly level: number;
  readonly spireCount: number;
  readonly auraRadius: number;
  readonly auraOpacity: number;
  readonly accentHex: string;
  readonly hasCrownRing: boolean;
  readonly badgeFa: string;
}

export const WORKSHOP_VISUALS_STORAGE_PREFIX = 'takvin_sky_island_workshop_visuals_v1_';
export const WORKSHOP_VISUALS_MAX_LEVEL = 10;

export const WORKSHOP_VISUALS_CONFIG: SkyIslandDistrictConfig<WorkshopVisualsMode> = Object.freeze({
  phaseNumber: 25,
  globalPhaseNumber: 155,
  waveNumber: 5,
  districtId: 'workshop_level_visuals',
  storagePrefix: WORKSHOP_VISUALS_STORAGE_PREFIX,
  titleFa: 'تکامل بصری کارگاه‌ها ۱ تا ۱۰',
  subtitleFa: 'ارتقای تدریجی جزئیات و هاله‌های نورانی سازه‌های علمی تا شکوه حداکثر سطح ۱۰/۱۰',
  loreSummaryFa:
    'هر گام ارتقا، مناره‌های ظریف‌تر و هاله‌های فیروزه‌ای-طلایی تازه‌ای به کارگاه‌های علمی جزیره می‌افزاید.',
  defaultMode: 'master_forge',
  modeOrder: Object.freeze(['master_forge', 'aether_halo', 'artisan_balance'] as const),
  presets: Object.freeze({
    master_forge: {
      id: 'master_forge',
      titleFa: 'کارگاه استادکاران',
      shortLabelFa: 'استادکار',
      loreNoteFa: 'تاکید بر مناره‌های دقیق و بازده ساخت‌وساز علمی.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.08,
      wisdomBonusRatio: 0.14,
      resilienceBonusRatio: 0.06,
      wearPerTick: 0.9,
    },
    aether_halo: {
      id: 'aether_halo',
      titleFa: 'هاله اتر درخشان',
      shortLabelFa: 'هاله',
      loreNoteFa: 'درخشش حلقه‌های نورانی پیرامون کارگاه‌های سطح بالا.',
      tradeBonusRatio: 0.1,
      energyBonusRatio: 0.1,
      wisdomBonusRatio: 0.16,
      resilienceBonusRatio: 0.05,
      wearPerTick: 1.15,
    },
    artisan_balance: {
      id: 'artisan_balance',
      titleFa: 'توازن هنر و دوام',
      shortLabelFa: 'توازن',
      loreNoteFa: 'نگهداری آسان‌تر سازه‌های علمی با پایداری بلندمدت.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.07,
      wisdomBonusRatio: 0.11,
      resilienceBonusRatio: 0.1,
      wearPerTick: 0.6,
    },
  }),
  buildCost: Object.freeze({ gold: 1380, energy: 690, manaStones: 13 }),
  maintenanceCost: Object.freeze({ gold: 190, energy: 100, manaStones: 0 }),
  minMainHouseLevel: 5,
  maxLevel: WORKSHOP_VISUALS_MAX_LEVEL,
  synergyBonusPerMatch: 0.06,
});

export type WorkshopVisualsState = SkyIslandDistrictState<WorkshopVisualsMode>;
export type WorkshopVisualsSnapshot = SkyIslandDistrictSnapshot<WorkshopVisualsMode>;

const LEVEL_BADGES_FA: readonly string[] = Object.freeze([
  'سطح ۱ · کارگاه نوپا',
  'سطح ۲ · کارگاه سنگی',
  'سطح ۳ · کوره برنزی',
  'سطح ۴ · تالار ابزار',
  'سطح ۵ · برج دانش',
  'سطح ۶ · پژوهشگاه فیروزه‌ای',
  'سطح ۷ · کارگاه اتر',
  'سطح ۸ · آکادمی سیمرغ',
  'سطح ۹ · کانون کیهانی',
  'سطح ۱۰ · شکوه ازلی ۱۰/۱۰',
]);

export function resolveWorkshopLevelVisualSpec(rawLevel: number): WorkshopLevelVisualSpec {
  const level = Math.max(1, Math.min(WORKSHOP_VISUALS_MAX_LEVEL, Math.floor(Number.isFinite(rawLevel) ? rawLevel : 1)));
  const spireCount = level <= 2 ? 1 : level <= 5 ? 2 : level <= 8 ? 3 : 4;
  const auraRadius = Math.round((0.45 + level * 0.085) * 1000) / 1000;
  const auraOpacity = Math.round((0.18 + level * 0.055) * 1000) / 1000;
  const accentHex = level >= 9 ? '#fbbf24' : level >= 6 ? '#38bdf8' : level >= 3 ? '#2dd4bf' : '#94a3b8';
  return Object.freeze({
    level,
    spireCount,
    auraRadius,
    auraOpacity,
    accentHex,
    hasCrownRing: level >= 7,
    badgeFa: LEVEL_BADGES_FA[level - 1] ?? LEVEL_BADGES_FA[0],
  });
}

export const loadWorkshopVisualsState = (saveId?: string | null) =>
  loadDistrictState(WORKSHOP_VISUALS_CONFIG, saveId);
export const saveWorkshopVisualsState = (
  saveId: string | null | undefined,
  state: WorkshopVisualsState,
) => saveDistrictState(WORKSHOP_VISUALS_CONFIG, saveId, state);
export const constructWorkshopVisuals = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(WORKSHOP_VISUALS_CONFIG, saveId, nowMs);
export const setWorkshopVisualsMode = (
  saveId: string | null | undefined,
  mode: WorkshopVisualsMode,
  nowMs?: number,
) => setDistrictMode(WORKSHOP_VISUALS_CONFIG, saveId, mode, nowMs);
export const maintainWorkshopVisuals = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(WORKSHOP_VISUALS_CONFIG, saveId, nowMs);
export const upgradeWorkshopVisualsLevel = (saveId?: string | null, nowMs?: number) =>
  upgradeDistrictLevel(WORKSHOP_VISUALS_CONFIG, saveId, nowMs);
export const computeWorkshopVisualsSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: WorkshopVisualsState,
  activeDistrictCount: number,
  requiredPrereqCount = 24,
): WorkshopVisualsSnapshot =>
  computeDistrictSnapshot(
    WORKSHOP_VISUALS_CONFIG,
    save,
    state,
    activeDistrictCount,
    requiredPrereqCount,
  );
