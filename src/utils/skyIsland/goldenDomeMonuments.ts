/**
 * @file goldenDomeMonuments.ts
 * @description Roadmap 4 — Wave 4, Phase 19/50 (Global Phase 149/200):
 * «تالار گنبد زرین — بناهای فرهنگی و گنبدهای طلایی»
 * Cultural halls with warm metallic golden domes and arched courtyards in the southern sector.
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

export const SKY_ISLAND_GOLDEN_DOMES_DISTRICT_ID = 'golden_dome_monuments' as const;
export const SKY_ISLAND_GOLDEN_DOMES_STORAGE_PREFIX = 'takvin_sky_island_golden_domes_v1_' as const;

export type GoldenDomeMode = 'house_of_wisdom' | 'golden_bazaar_hall' | 'eternal_archive';

export interface GoldenDomeMonumentSpec {
  readonly id: string;
  readonly titleFa: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly facingRad: number;
  readonly domeRadius: number;
  readonly domeHex: string;
  readonly metalness: number;
  readonly roughness: number;
  readonly archCount: number;
}

const MONUMENT_TITLES_FA: readonly string[] = Object.freeze([
  'تالار گنبد زرین حکمت',
  'ایوان آیین و شعر',
  'گنجینه کتابخانه ازلی',
  'بارگاه خورشید جنوب',
]);

export const GOLDEN_DOMES_CONFIG: SkyIslandDistrictConfig<GoldenDomeMode> = Object.freeze({
  phaseNumber: 19,
  globalPhaseNumber: 149,
  waveNumber: 4,
  districtId: SKY_ISLAND_GOLDEN_DOMES_DISTRICT_ID,
  storagePrefix: SKY_ISLAND_GOLDEN_DOMES_STORAGE_PREFIX,
  titleFa: 'تالار گنبد زرین (بناهای فرهنگی جنوب)',
  subtitleFa: 'گنبدهای طلایی متالیک گرم با حیاط‌های قوسی در بخش جنوبی',
  loreSummaryFa: 'در بخش جنوبی جزیره، گنبدهای طلایی در نور آفتاب می‌درخشند تا یادگار فرهنگ و کتابخانه ازلی جاودان بماند.',
  defaultMode: 'house_of_wisdom',
  modeOrder: ['house_of_wisdom', 'golden_bazaar_hall', 'eternal_archive'] as const,
  presets: Object.freeze({
    house_of_wisdom: {
      id: 'house_of_wisdom',
      titleFa: 'دارالحکمه زرین',
      shortLabelFa: 'دارالحکمه',
      loreNoteFa: 'حیاط‌های قوسی میزبان حکیمان و شاعران می‌شود و شتاب پژوهش به اوج می‌رسد.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.06,
      wisdomBonusRatio: 0.16,
      resilienceBonusRatio: 0.07,
      wearPerTick: 0.9,
    },
    golden_bazaar_hall: {
      id: 'golden_bazaar_hall',
      titleFa: 'تالار گوهر و هنر',
      shortLabelFa: 'گوهر و هنر',
      loreNoteFa: 'آثار هنرمندان جزیره بازرگانان سرزمین‌های دور را می‌کشاند و خزانه پر می‌شود.',
      tradeBonusRatio: 0.15,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.06,
      wearPerTick: 1.0,
    },
    eternal_archive: {
      id: 'eternal_archive',
      titleFa: 'آرشیو کتابخانه ازلی',
      shortLabelFa: 'کتابخانه ازلی',
      loreNoteFa: 'پیوند مستقیم گنبدهای زرین با میراث بذر سیاره؛ دانش و تاب‌آوری در برابر نسیان.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.08,
      wisdomBonusRatio: 0.13,
      resilienceBonusRatio: 0.12,
      wearPerTick: 0.7,
    },
  }),
  buildCost: Object.freeze({ gold: 900, energy: 450, manaStones: 9 }),
  maintenanceCost: Object.freeze({ gold: 135, energy: 80, manaStones: 0 }),
  synergyBonusPerMatch: 0.05,
});

export type GoldenDomesState = SkyIslandDistrictState<GoldenDomeMode>;
export type GoldenDomesSnapshot = SkyIslandDistrictSnapshot<GoldenDomeMode>;

export function computeGoldenDomeMonumentsSpec(): readonly GoldenDomeMonumentSpec[] {
  const culturalPlots = computeSmartPlotAlignments().filter((p) => p.zone === 'cultural');
  return culturalPlots.map((plot, idx) => ({
    id: `golden_dome_${idx}`,
    titleFa: MONUMENT_TITLES_FA[idx % MONUMENT_TITLES_FA.length],
    x: plot.x,
    y: 0.055,
    z: plot.z,
    facingRad: plot.facingRad,
    domeRadius: idx === 1 ? 0.62 : 0.48,
    domeHex: '#f0b840',
    metalness: 0.78,
    roughness: 0.24,
    archCount: 4,
  }));
}

export const loadGoldenDomesState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  loadDistrictState(GOLDEN_DOMES_CONFIG, saveId, storage);
export const saveGoldenDomesState = (saveId: string | null | undefined, state: GoldenDomesState, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  saveDistrictState(GOLDEN_DOMES_CONFIG, saveId, state, storage);
export const clearGoldenDomesState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  clearDistrictState(GOLDEN_DOMES_CONFIG, saveId, storage);
export const constructGoldenDomeMonuments = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  constructDistrict(GOLDEN_DOMES_CONFIG, saveId, nowMs, storage);
export const setGoldenDomesMode = (saveId: string | null | undefined, mode: GoldenDomeMode, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  setDistrictMode(GOLDEN_DOMES_CONFIG, saveId, mode, nowMs, storage);
export const maintainGoldenDomeMonuments = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  maintainDistrict(GOLDEN_DOMES_CONFIG, saveId, nowMs, storage);
export const computeGoldenDomesSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: GoldenDomesState | null | undefined,
  prereqBuiltCount: number,
): GoldenDomesSnapshot => computeDistrictSnapshot(GOLDEN_DOMES_CONFIG, save, state, prereqBuiltCount, 18);
