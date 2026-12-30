/**
 * @file spaceportPadMesh.ts
 * @description Roadmap 4 — Wave 6, Phase 28/50 (Global Phase 158/200):
 * Spaceport Launch Pad & Steel Gantry Tower («بندرگاهِ سیمرغ کیهانی»)
 * positioned on the eastern arc of the floating island.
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

export type SpaceportPadMode = 'flight_ready' | 'cargo_turnaround' | 'beacon_standby';

export interface SpaceportPadSpec {
  readonly centerX: number;
  readonly centerZ: number;
  readonly baseY: number;
  readonly padRadius: number;
  readonly gantryHeight: number;
  readonly beaconCount: number;
  readonly hazardStripeCount: number;
  readonly concreteHex: string;
  readonly hazardHex: string;
}

export const SPACEPORT_PAD_STORAGE_PREFIX = 'takvin_sky_island_spaceport_pad_v1_';

export const SPACEPORT_PAD_CONFIG: SkyIslandDistrictConfig<SpaceportPadMode> = Object.freeze({
  phaseNumber: 28,
  globalPhaseNumber: 158,
  waveNumber: 6,
  districtId: 'spaceport_pad',
  storagePrefix: SPACEPORT_PAD_STORAGE_PREFIX,
  titleFa: 'بندرگاهِ سیمرغ کیهانی',
  subtitleFa: 'سکوی بتنی با خطوط هشدار، برجک خرپایی فولادی و چراغ‌های راهنمای پرواز در شرق شهر',
  loreSummaryFa:
    'در خاور جزیره، سکوی هشت‌ضلعی و برجک فولادی دروازه پیوند شهر شناور با مدارهای کهکشانی است.',
  defaultMode: 'flight_ready',
  modeOrder: Object.freeze(['flight_ready', 'cargo_turnaround', 'beacon_standby'] as const),
  presets: Object.freeze({
    flight_ready: {
      id: 'flight_ready',
      titleFa: 'آماده پرواز',
      shortLabelFa: 'پرواز',
      loreNoteFa: 'چراغ‌های راهنما و برجک آماده اعزام فوری مأموریت کهکشانی.',
      tradeBonusRatio: 0.14,
      energyBonusRatio: 0.08,
      wisdomBonusRatio: 0.08,
      resilienceBonusRatio: 0.08,
      wearPerTick: 1.0,
    },
    cargo_turnaround: {
      id: 'cargo_turnaround',
      titleFa: 'ترابری کاروان فضایی',
      shortLabelFa: 'ترابری',
      loreNoteFa: 'شتاب‌دهی به بارگیری محموله‌های تجاری و منابع میان‌سیاره‌ای.',
      tradeBonusRatio: 0.19,
      energyBonusRatio: 0.07,
      wisdomBonusRatio: 0.06,
      resilienceBonusRatio: 0.06,
      wearPerTick: 1.25,
    },
    beacon_standby: {
      id: 'beacon_standby',
      titleFa: 'چراغ راهنمای کم‌مصرف',
      shortLabelFa: 'راهنما',
      loreNoteFa: 'نگهداری ایمن سکو و برجک خرپایی در فواصل بین پرتاب‌ها.',
      tradeBonusRatio: 0.1,
      energyBonusRatio: 0.09,
      wisdomBonusRatio: 0.07,
      resilienceBonusRatio: 0.12,
      wearPerTick: 0.55,
    },
  }),
  buildCost: Object.freeze({ gold: 1620, energy: 810, manaStones: 16 }),
  maintenanceCost: Object.freeze({ gold: 220, energy: 115, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.065,
});

export type SpaceportPadState = SkyIslandDistrictState<SpaceportPadMode>;
export type SpaceportPadSnapshot = SkyIslandDistrictSnapshot<SpaceportPadMode>;

export function computeSpaceportPadSpec(): SpaceportPadSpec {
  return Object.freeze({
    centerX: 4.15,
    centerZ: -0.35,
    baseY: 0.055,
    padRadius: 1.05,
    gantryHeight: 1.85,
    beaconCount: 4,
    hazardStripeCount: 8,
    concreteHex: '#64748b',
    hazardHex: '#f59e0b',
  });
}

export const loadSpaceportPadState = (saveId?: string | null) =>
  loadDistrictState(SPACEPORT_PAD_CONFIG, saveId);
export const saveSpaceportPadState = (
  saveId: string | null | undefined,
  state: SpaceportPadState,
) => saveDistrictState(SPACEPORT_PAD_CONFIG, saveId, state);
export const constructSpaceportPad = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(SPACEPORT_PAD_CONFIG, saveId, nowMs);
export const setSpaceportPadMode = (
  saveId: string | null | undefined,
  mode: SpaceportPadMode,
  nowMs?: number,
) => setDistrictMode(SPACEPORT_PAD_CONFIG, saveId, mode, nowMs);
export const maintainSpaceportPad = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(SPACEPORT_PAD_CONFIG, saveId, nowMs);
export const computeSpaceportPadSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: SpaceportPadState,
  activeDistrictCount: number,
  requiredPrereqCount = 27,
): SpaceportPadSnapshot =>
  computeDistrictSnapshot(
    SPACEPORT_PAD_CONFIG,
    save,
    state,
    activeDistrictCount,
    requiredPrereqCount,
  );
