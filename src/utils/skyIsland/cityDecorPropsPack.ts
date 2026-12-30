/**
 * @file cityDecorPropsPack.ts
 * @description Roadmap 4 — Wave 7, Phase 33/50 (Global Phase 163/200):
 * Urban Decor & Festival Props («آذین‌بندی و تندیس‌های میدان») including
 * stone obelisks, vertical banners, festival pennants, and plaza fountains.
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

export type CityDecorPropsMode = 'grand_festival' | 'marble_obelisks' | 'plaza_fountains';

export interface CityDecorPropPlacement {
  readonly id: string;
  readonly kind: 'obelisk' | 'banner' | 'fountain' | 'pennant_arch';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly accentHex: string;
}

export const CITY_DECOR_PROPS_STORAGE_PREFIX = 'takvin_sky_island_decor_props_v1_';

export const CITY_DECOR_PROPS_CONFIG: SkyIslandDistrictConfig<CityDecorPropsMode> = Object.freeze({
  phaseNumber: 33,
  globalPhaseNumber: 163,
  waveNumber: 7,
  districtId: 'city_decor_props_pack',
  storagePrefix: CITY_DECOR_PROPS_STORAGE_PREFIX,
  titleFa: 'آذین‌بندی و تندیس‌های میدان',
  subtitleFa: 'ابلیسک‌های سنگی، پرچم‌های عمودی، ریسه‌های جشن و فواره‌های میدانی',
  loreSummaryFa:
    'در میدان‌های شهر، ستون‌های یادبود و پرچم‌های رنگی شکوه جشن‌های پیروزی و همبستگی مردم را فریاد می‌زنند.',
  defaultMode: 'grand_festival',
  modeOrder: Object.freeze(['grand_festival', 'marble_obelisks', 'plaza_fountains'] as const),
  presets: Object.freeze({
    grand_festival: {
      id: 'grand_festival',
      titleFa: 'جشن بزرگ شهر',
      shortLabelFa: 'جشن',
      loreNoteFa: 'ریسه‌های پرچم رنگی و پرچم‌های افراشته برای رونق بازار.',
      tradeBonusRatio: 0.1,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.07,
      resilienceBonusRatio: 0.06,
      wearPerTick: 0.85,
    },
    marble_obelisks: {
      id: 'marble_obelisks',
      titleFa: 'ابلیسک‌های یادبود',
      shortLabelFa: 'ابلیسک',
      loreNoteFa: 'تندیس‌ها و ستون‌های سنگی ماندگار با استحکام بالا.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.11,
      resilienceBonusRatio: 0.1,
      wearPerTick: 0.55,
    },
    plaza_fountains: {
      id: 'plaza_fountains',
      titleFa: 'فواره‌های فیروزه‌ای',
      shortLabelFa: 'فواره',
      loreNoteFa: 'طراوت آب در میدان‌های فرعی برای آرامش و پایداری شهر.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.06,
      wisdomBonusRatio: 0.08,
      resilienceBonusRatio: 0.09,
      wearPerTick: 0.7,
    },
  }),
  buildCost: Object.freeze({ gold: 940, energy: 380, manaStones: 9 }),
  maintenanceCost: Object.freeze({ gold: 130, energy: 65, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.055,
});

export type CityDecorPropsState = SkyIslandDistrictState<CityDecorPropsMode>;
export type CityDecorPropsSnapshot = SkyIslandDistrictSnapshot<CityDecorPropsMode>;

export function computeCityDecorPlacements(): readonly CityDecorPropPlacement[] {
  return Object.freeze([
    Object.freeze({ id: 'obelisk_n', kind: 'obelisk', x: 0.0, y: 0.06, z: -2.25, accentHex: '#f59e0b' }),
    Object.freeze({ id: 'obelisk_s', kind: 'obelisk', x: 0.0, y: 0.06, z: 2.25, accentHex: '#f59e0b' }),
    Object.freeze({ id: 'fountain_e', kind: 'fountain', x: 2.15, y: 0.06, z: 0.45, accentHex: '#38bdf8' }),
    Object.freeze({ id: 'fountain_w', kind: 'fountain', x: -2.15, y: 0.06, z: -0.45, accentHex: '#38bdf8' }),
    Object.freeze({ id: 'banner_ne', kind: 'banner', x: 1.55, y: 0.06, z: -1.55, accentHex: '#ec4899' }),
    Object.freeze({ id: 'banner_nw', kind: 'banner', x: -1.55, y: 0.06, z: -1.55, accentHex: '#22d3ee' }),
    Object.freeze({ id: 'banner_se', kind: 'banner', x: 1.55, y: 0.06, z: 1.55, accentHex: '#a855f7' }),
    Object.freeze({ id: 'banner_sw', kind: 'banner', x: -1.55, y: 0.06, z: 1.55, accentHex: '#facc15' }),
  ]);
}

export const loadCityDecorPropsState = (saveId?: string | null) =>
  loadDistrictState(CITY_DECOR_PROPS_CONFIG, saveId);
export const saveCityDecorPropsState = (saveId: string | null | undefined, state: CityDecorPropsState) =>
  saveDistrictState(CITY_DECOR_PROPS_CONFIG, saveId, state);
export const constructCityDecorProps = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(CITY_DECOR_PROPS_CONFIG, saveId, nowMs);
export const setCityDecorPropsMode = (
  saveId: string | null | undefined,
  mode: CityDecorPropsMode,
  nowMs?: number,
) => setDistrictMode(CITY_DECOR_PROPS_CONFIG, saveId, mode, nowMs);
export const maintainCityDecorProps = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(CITY_DECOR_PROPS_CONFIG, saveId, nowMs);
export const computeCityDecorPropsSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CityDecorPropsState,
  completedPriorCount: number,
  requiredPriorCount = 32,
): CityDecorPropsSnapshot =>
  computeDistrictSnapshot(CITY_DECOR_PROPS_CONFIG, saveLike, state, completedPriorCount, requiredPriorCount);
