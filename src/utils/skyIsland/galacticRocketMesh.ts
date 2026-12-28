/**
 * @file galacticRocketMesh.ts
 * @description Roadmap 4 — Wave 6, Phase 29/50 (Global Phase 159/200):
 * Multi-Stage Galactic Rocket («سفینهٔ شهابِ ازل»)
 * docked vertically on the eastern Spaceport Pad with 4 fins and 2 side boosters.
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
import { computeSpaceportPadSpec } from './spaceportPadMesh';

export type GalacticRocketMode = 'deep_explorer' | 'aether_freighter' | 'orbital_relay';

export interface GalacticRocketSpec {
  readonly padX: number;
  readonly padZ: number;
  readonly restY: number;
  readonly bodyHeight: number;
  readonly bodyRadius: number;
  readonly finCount: number;
  readonly boosterCount: number;
  readonly hullHex: string;
  readonly trimHex: string;
  readonly noseHex: string;
}

export const GALACTIC_ROCKET_STORAGE_PREFIX = 'takvin_sky_island_galactic_rocket_v1_';

export const GALACTIC_ROCKET_CONFIG: SkyIslandDistrictConfig<GalacticRocketMode> = Object.freeze({
  phaseNumber: 29,
  globalPhaseNumber: 159,
  waveNumber: 6,
  districtId: 'galactic_rocket',
  storagePrefix: GALACTIC_ROCKET_STORAGE_PREFIX,
  titleFa: 'سفینهٔ شهابِ ازل',
  subtitleFa: 'موشک چندمرحله‌ای سفید و خاکستری با بالک‌ها، بوسترها و بخار خنک‌کننده ملایم',
  loreSummaryFa:
    'بدنه سفید و زرین شهابِ ازل بر سکوی خاوری ایستاده و آماده حمل پیام معمار سیاره به فراسوی سحابی‌هاست.',
  defaultMode: 'deep_explorer',
  modeOrder: Object.freeze(['deep_explorer', 'aether_freighter', 'orbital_relay'] as const),
  presets: Object.freeze({
    deep_explorer: {
      id: 'deep_explorer',
      titleFa: 'پیک اکتشافی',
      shortLabelFa: 'اکتشاف',
      loreNoteFa: 'پیکربندی سبک برای مأموریت‌های علمی و رصد سیارات دوردست.',
      tradeBonusRatio: 0.11,
      energyBonusRatio: 0.08,
      wisdomBonusRatio: 0.18,
      resilienceBonusRatio: 0.07,
      wearPerTick: 1.0,
    },
    aether_freighter: {
      id: 'aether_freighter',
      titleFa: 'باربر کهکشانی',
      shortLabelFa: 'باربر',
      loreNoteFa: 'بوسترهای تقویت‌شده برای بازگرداندن محموله‌های ارزشمند.',
      tradeBonusRatio: 0.2,
      energyBonusRatio: 0.09,
      wisdomBonusRatio: 0.08,
      resilienceBonusRatio: 0.06,
      wearPerTick: 1.25,
    },
    orbital_relay: {
      id: 'orbital_relay',
      titleFa: 'ماهواره‌بر مداری',
      shortLabelFa: 'مداری',
      loreNoteFa: 'سوخت‌رسانی بهینه و هماهنگی کامل با رصدخانه و سپر سیاره‌ای.',
      tradeBonusRatio: 0.12,
      energyBonusRatio: 0.12,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.11,
      wearPerTick: 0.65,
    },
  }),
  buildCost: Object.freeze({ gold: 1740, energy: 870, manaStones: 17 }),
  maintenanceCost: Object.freeze({ gold: 235, energy: 120, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.065,
});

export type GalacticRocketState = SkyIslandDistrictState<GalacticRocketMode>;
export type GalacticRocketSnapshot = SkyIslandDistrictSnapshot<GalacticRocketMode>;

export function computeGalacticRocketSpec(): GalacticRocketSpec {
  const pad = computeSpaceportPadSpec();
  return Object.freeze({
    padX: pad.centerX,
    padZ: pad.centerZ,
    restY: pad.baseY + 0.12,
    bodyHeight: 1.65,
    bodyRadius: 0.22,
    finCount: 4,
    boosterCount: 2,
    hullHex: '#f8fafc',
    trimHex: '#475569',
    noseHex: '#f59e0b',
  });
}

export const loadGalacticRocketState = (saveId?: string | null) =>
  loadDistrictState(GALACTIC_ROCKET_CONFIG, saveId);
export const saveGalacticRocketState = (
  saveId: string | null | undefined,
  state: GalacticRocketState,
) => saveDistrictState(GALACTIC_ROCKET_CONFIG, saveId, state);
export const constructGalacticRocket = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(GALACTIC_ROCKET_CONFIG, saveId, nowMs);
export const setGalacticRocketMode = (
  saveId: string | null | undefined,
  mode: GalacticRocketMode,
  nowMs?: number,
) => setDistrictMode(GALACTIC_ROCKET_CONFIG, saveId, mode, nowMs);
export const maintainGalacticRocket = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(GALACTIC_ROCKET_CONFIG, saveId, nowMs);
export const computeGalacticRocketSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: GalacticRocketState,
  activeDistrictCount: number,
  requiredPrereqCount = 28,
): GalacticRocketSnapshot =>
  computeDistrictSnapshot(
    GALACTIC_ROCKET_CONFIG,
    save,
    state,
    activeDistrictCount,
    requiredPrereqCount,
  );
