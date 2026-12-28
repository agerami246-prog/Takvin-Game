/**
 * @file centralPlazaTerrace.ts
 * @description Roadmap 4 — Wave 3, Phase 12/50 (Global Phase 142/200):
 * «میدان آفتاب‌تاب — سنگفرش میدان مرکزی و پلکان‌ها»
 * Marble central plaza, 4 ceremonial staircase flights, and clean grass border trim.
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

export const SKY_ISLAND_CENTRAL_PLAZA_DISTRICT_ID = 'central_plaza_terrace' as const;
export const SKY_ISLAND_CENTRAL_PLAZA_STORAGE_PREFIX = 'takvin_sky_island_central_plaza_v1_' as const;
export const CENTRAL_PLAZA_SURFACE_Y = 0.085 as const;
export const CENTRAL_PLAZA_RADIUS = 2.65 as const;
export const CENTRAL_PLAZA_STAIR_FLIGHTS = 4 as const;
export const CENTRAL_PLAZA_STEPS_PER_FLIGHT = 4 as const;

export type CentralPlazaMode = 'sunlit_marble' | 'scholars_forum' | 'civic_festivals';

export interface CentralPlazaStairFlightSpec {
  readonly index: number;
  readonly angleRad: number;
  readonly radius: number;
  readonly width: number;
  readonly stepCount: number;
  readonly baseY: number;
  readonly topY: number;
}

export interface CentralPlazaTerraceSpec {
  readonly radius: number;
  readonly surfaceY: number;
  readonly borderWidth: number;
  readonly stairFlights: readonly CentralPlazaStairFlightSpec[];
}

export const CENTRAL_PLAZA_CONFIG: SkyIslandDistrictConfig<CentralPlazaMode> = Object.freeze({
  phaseNumber: 12,
  globalPhaseNumber: 142,
  waveNumber: 3,
  districtId: SKY_ISLAND_CENTRAL_PLAZA_DISTRICT_ID,
  storagePrefix: SKY_ISLAND_CENTRAL_PLAZA_STORAGE_PREFIX,
  titleFa: 'میدان آفتاب‌تاب (سنگفرش مرکزی و پلکان‌ها)',
  subtitleFa: 'کفسازی مرمری و چهار پلکان ورودی عمارت',
  loreSummaryFa: 'مرمر سپید در قلب جزیره گسترده می‌شود و چهار پلکان سنگی راه مردم را به آستان عمارت باز می‌کند.',
  defaultMode: 'sunlit_marble',
  modeOrder: ['sunlit_marble', 'scholars_forum', 'civic_festivals'] as const,
  presets: Object.freeze({
    sunlit_marble: {
      id: 'sunlit_marble',
      titleFa: 'مرمر آفتاب‌تاب',
      shortLabelFa: 'آفتاب‌تاب',
      loreNoteFa: 'بازتاب گرم آفتاب روی مرمر؛ تعادل دلپذیر میان دادوستد و وقار شهر.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.06,
      resilienceBonusRatio: 0.04,
      wearPerTick: 0.9,
    },
    scholars_forum: {
      id: 'scholars_forum',
      titleFa: 'انجمن خردمندان',
      shortLabelFa: 'انجمن خرد',
      loreNoteFa: 'پلکان‌ها محل گفت‌وگوی حکیمان و شاگردان می‌شود و سرعت پژوهش اوج می‌گیرد.',
      tradeBonusRatio: 0.04,
      energyBonusRatio: 0.03,
      wisdomBonusRatio: 0.11,
      resilienceBonusRatio: 0.05,
      wearPerTick: 1.0,
    },
    civic_festivals: {
      id: 'civic_festivals',
      titleFa: 'آیین‌گاه همبستگی',
      shortLabelFa: 'همبستگی',
      loreNoteFa: 'جشن‌های فصلی در میدان مرکزی روحیه شهروندان و تاب‌آوری شهر را استوار می‌کند.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.02,
      wisdomBonusRatio: 0.04,
      resilienceBonusRatio: 0.09,
      wearPerTick: 1.1,
    },
  }),
  buildCost: Object.freeze({ gold: 560, energy: 290, manaStones: 5 }),
  maintenanceCost: Object.freeze({ gold: 100, energy: 55, manaStones: 0 }),
  synergyBonusPerMatch: 0.04,
});

export type CentralPlazaState = SkyIslandDistrictState<CentralPlazaMode>;
export type CentralPlazaSnapshot = SkyIslandDistrictSnapshot<CentralPlazaMode>;

export function computeCentralPlazaTerraceSpec(): CentralPlazaTerraceSpec {
  const stairFlights: CentralPlazaStairFlightSpec[] = [];
  for (let i = 0; i < CENTRAL_PLAZA_STAIR_FLIGHTS; i += 1) {
    stairFlights.push({
      index: i,
      angleRad: (i * Math.PI) / 2,
      radius: CENTRAL_PLAZA_RADIUS + 0.18,
      width: 0.92,
      stepCount: CENTRAL_PLAZA_STEPS_PER_FLIGHT,
      baseY: 0.045,
      topY: CENTRAL_PLAZA_SURFACE_Y + 0.14,
    });
  }
  return {
    radius: CENTRAL_PLAZA_RADIUS,
    surfaceY: CENTRAL_PLAZA_SURFACE_Y,
    borderWidth: 0.24,
    stairFlights,
  };
}

export const loadCentralPlazaState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  loadDistrictState(CENTRAL_PLAZA_CONFIG, saveId, storage);
export const saveCentralPlazaState = (saveId: string | null | undefined, state: CentralPlazaState, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  saveDistrictState(CENTRAL_PLAZA_CONFIG, saveId, state, storage);
export const clearCentralPlazaState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  clearDistrictState(CENTRAL_PLAZA_CONFIG, saveId, storage);
export const constructCentralPlazaTerrace = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  constructDistrict(CENTRAL_PLAZA_CONFIG, saveId, nowMs, storage);
export const setCentralPlazaMode = (saveId: string | null | undefined, mode: CentralPlazaMode, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  setDistrictMode(CENTRAL_PLAZA_CONFIG, saveId, mode, nowMs, storage);
export const maintainCentralPlazaTerrace = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  maintainDistrict(CENTRAL_PLAZA_CONFIG, saveId, nowMs, storage);
export const computeCentralPlazaSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: CentralPlazaState | null | undefined,
  prereqBuiltCount: number,
): CentralPlazaSnapshot => computeDistrictSnapshot(CENTRAL_PLAZA_CONFIG, save, state, prereqBuiltCount, 11);
