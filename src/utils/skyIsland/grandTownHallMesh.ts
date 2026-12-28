/**
 * @file grandTownHallMesh.ts
 * @description Roadmap 4 — Wave 4, Phase 16/50 (Global Phase 146/200):
 * «عمارت سپید فرمانروایی — عمارت اصلی شهر در مرکز جزیره»
 * White marble town hall with crimson pitched roof, arched windows, 6 entrance columns, and flower courtyard.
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
import { CENTRAL_PLAZA_SURFACE_Y } from './centralPlazaTerrace';

export const SKY_ISLAND_TOWN_HALL_DISTRICT_ID = 'grand_town_hall_mesh' as const;
export const SKY_ISLAND_TOWN_HALL_STORAGE_PREFIX = 'takvin_sky_island_town_hall_v1_' as const;

export type GrandTownHallMode = 'charter_of_balance' | 'guild_assembly' | 'radiant_beacon';

export interface GrandTownHallSpec {
  readonly baseY: number;
  readonly width: number;
  readonly depth: number;
  readonly wallHeight: number;
  readonly roofHeight: number;
  readonly columnCount: number;
  readonly archedWindowCount: number;
  readonly flowerBedCount: number;
  readonly wallHex: string;
  readonly roofHex: string;
  readonly accentGoldHex: string;
}

export const GRAND_TOWN_HALL_CONFIG: SkyIslandDistrictConfig<GrandTownHallMode> = Object.freeze({
  phaseNumber: 16,
  globalPhaseNumber: 146,
  waveNumber: 4,
  districtId: SKY_ISLAND_TOWN_HALL_DISTRICT_ID,
  storagePrefix: SKY_ISLAND_TOWN_HALL_STORAGE_PREFIX,
  titleFa: 'عمارت سپید فرمانروایی',
  subtitleFa: 'بنای سپید با سقف شیروانی سرخ، ستون‌های ورودی و حیاط گل‌کاری‌شده',
  loreSummaryFa: 'در مرکز جزیره، عمارت سپید با بام سرخ و شش ستون برافراشته می‌شود تا آیین دادگری معمار بر شهر سایه بگسترد.',
  defaultMode: 'charter_of_balance',
  modeOrder: ['charter_of_balance', 'guild_assembly', 'radiant_beacon'] as const,
  presets: Object.freeze({
    charter_of_balance: {
      id: 'charter_of_balance',
      titleFa: 'منشور تعادل',
      shortLabelFa: 'منشور تعادل',
      loreNoteFa: 'تقسیم عادلانه منابع میان محله‌ها؛ رشد هم‌زمان بازرگانی، دانش و تاب‌آوری.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.07,
      wisdomBonusRatio: 0.08,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.9,
    },
    guild_assembly: {
      id: 'guild_assembly',
      titleFa: 'شورای اصناف',
      shortLabelFa: 'شورای اصناف',
      loreNoteFa: 'نمایندگان بازار و کارگاه‌ها زیر سقف سرخ گرد می‌آیند و جریان سکه شتاب می‌گیرد.',
      tradeBonusRatio: 0.14,
      energyBonusRatio: 0.06,
      wisdomBonusRatio: 0.05,
      resilienceBonusRatio: 0.05,
      wearPerTick: 1.1,
    },
    radiant_beacon: {
      id: 'radiant_beacon',
      titleFa: 'مشعل شکوه',
      shortLabelFa: 'مشعل شکوه',
      loreNoteFa: 'برجک نورانی عمارت در شب می‌درخشد و استواری مردم در بحران‌ها را بالا می‌برد.',
      tradeBonusRatio: 0.05,
      energyBonusRatio: 0.09,
      wisdomBonusRatio: 0.07,
      resilienceBonusRatio: 0.12,
      wearPerTick: 0.8,
    },
  }),
  buildCost: Object.freeze({ gold: 760, energy: 380, manaStones: 7 }),
  maintenanceCost: Object.freeze({ gold: 120, energy: 70, manaStones: 0 }),
  synergyBonusPerMatch: 0.045,
});

export type GrandTownHallState = SkyIslandDistrictState<GrandTownHallMode>;
export type GrandTownHallSnapshot = SkyIslandDistrictSnapshot<GrandTownHallMode>;

export function computeGrandTownHallSpec(): GrandTownHallSpec {
  return {
    baseY: CENTRAL_PLAZA_SURFACE_Y + 0.12,
    width: 1.95,
    depth: 1.48,
    wallHeight: 1.12,
    roofHeight: 0.68,
    columnCount: 6,
    archedWindowCount: 8,
    flowerBedCount: 4,
    wallHex: '#f8fafc',
    roofHex: '#c83e37',
    accentGoldHex: '#f5b942',
  };
}

export const loadGrandTownHallState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  loadDistrictState(GRAND_TOWN_HALL_CONFIG, saveId, storage);
export const saveGrandTownHallState = (saveId: string | null | undefined, state: GrandTownHallState, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  saveDistrictState(GRAND_TOWN_HALL_CONFIG, saveId, state, storage);
export const clearGrandTownHallState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  clearDistrictState(GRAND_TOWN_HALL_CONFIG, saveId, storage);
export const constructGrandTownHall = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  constructDistrict(GRAND_TOWN_HALL_CONFIG, saveId, nowMs, storage);
export const setGrandTownHallMode = (saveId: string | null | undefined, mode: GrandTownHallMode, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  setDistrictMode(GRAND_TOWN_HALL_CONFIG, saveId, mode, nowMs, storage);
export const maintainGrandTownHall = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  maintainDistrict(GRAND_TOWN_HALL_CONFIG, saveId, nowMs, storage);
export const computeGrandTownHallSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: GrandTownHallState | null | undefined,
  prereqBuiltCount: number,
): GrandTownHallSnapshot => computeDistrictSnapshot(GRAND_TOWN_HALL_CONFIG, save, state, prereqBuiltCount, 15);
