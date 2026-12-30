/**
 * @file cityBottomDockEngine.ts
 * @description Roadmap 4 — Wave 9, Phase 43/50 (Global Phase 173/200):
 * Categorized bottom dock («اسکله فرماندهی پایین صفحه») grouping City, Army & Heroes,
 * Dao Laws, Ascension, and Medals with clear «حداکثر سطح» badges.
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

export type CityBottomDockMode = 'categorized_pills' | 'thumb_arc' | 'compact_icons';

export type BottomDockCategoryId = 'city' | 'army_heroes' | 'dao_laws' | 'ascension' | 'medals';

export interface BottomDockCategoryView {
  readonly id: BottomDockCategoryId;
  readonly labelFa: string;
  readonly isMaxLevel: boolean;
  readonly badgeFa: string | null;
  readonly minTouchHeightPx: number;
}

export const CITY_BOTTOM_DOCK_STORAGE_PREFIX = 'takvin_sky_island_bottom_dock_v1_' as const;

export const CITY_BOTTOM_DOCK_CONFIG: SkyIslandDistrictConfig<CityBottomDockMode> = Object.freeze({
  districtId: 'city_bottom_dock',
  waveNumber: 9,
  phaseNumber: 43,
  globalPhaseNumber: 173,
  storagePrefix: CITY_BOTTOM_DOCK_STORAGE_PREFIX,
  titleFa: 'اسکله فرماندهی پایین صفحه',
  subtitleFa: 'گروه‌بندی شفاف شهر، ارتش و قهرمانان، قوانین دائو، جهش و مدال‌ها با برچسب حداکثر سطح',
  loreSummaryFa: 'گامی در تکمیل معماری و بهینه‌سازی نهایی شهر سه‌بعدی جزیره شناور تکوین.',
  minMainHouseLevel: 5,
  buildCost: Object.freeze({ gold: 580, energy: 340, manaStones: 5 }),
  maintenanceCost: Object.freeze({ gold: 120, energy: 60, manaStones: 0 }),
  synergyBonusPerMatch: 0.05,
  defaultMode: 'categorized_pills',
  modeOrder: Object.freeze(['categorized_pills', 'thumb_arc', 'compact_icons'] as const),
  presets: Object.freeze({
    categorized_pills: Object.freeze({
      id: 'categorized_pills',
      titleFa: 'دسته‌های کپسولی شفاف',
      shortLabelFa: 'دسته‌های',
      loreNoteFa: 'تفکیک پنج دسته اصلی با دسترسی تک‌لمسی و برچسب واضح حداکثر سطح.',
      tradeBonusRatio: 0.14,
      energyBonusRatio: 0.12,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.6,
    }),
    thumb_arc: Object.freeze({
      id: 'thumb_arc',
      titleFa: 'دسترسی شست موبایل',
      shortLabelFa: 'دسترسی',
      loreNoteFa: 'چینش ارگونومیک دکمه‌های ۴۸ پیکسلی در دسترس شست روی گوشی.',
      tradeBonusRatio: 0.16,
      energyBonusRatio: 0.1,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.1,
      wearPerTick: 0.6,
    }),
    compact_icons: Object.freeze({
      id: 'compact_icons',
      titleFa: 'نمای نمادین جمع‌وجور',
      shortLabelFa: 'نمای',
      loreNoteFa: 'بیشترین دید از شهر سه‌بعدی با حفظ دسترسی به هر پنج دسته.',
      tradeBonusRatio: 0.1,
      energyBonusRatio: 0.1,
      wisdomBonusRatio: 0.14,
      resilienceBonusRatio: 0.12,
      wearPerTick: 0.6,
    }),
  }),
});

export type CityBottomDockState = SkyIslandDistrictState<CityBottomDockMode>;
export type CityBottomDockSnapshot = SkyIslandDistrictSnapshot<CityBottomDockMode>;

export function resolveBottomDockCategories(
  mainHouseLevel: number,
  maxHouseLevel = 10,
  mode: CityBottomDockMode = 'categorized_pills',
): readonly BottomDockCategoryView[] {
  const safeLevel = Number.isFinite(mainHouseLevel) ? mainHouseLevel : 1;
  const safeMax = Number.isFinite(maxHouseLevel) && maxHouseLevel > 0 ? maxHouseLevel : 10;
  const isCityMaxed = safeLevel >= safeMax;
  const touchHeight = mode === 'thumb_arc' ? 48 : 44;

  return Object.freeze([
    {
      id: 'city',
      labelFa: 'شهر',
      isMaxLevel: isCityMaxed,
      badgeFa: isCityMaxed ? 'حداکثر سطح' : null,
      minTouchHeightPx: touchHeight,
    },
    {
      id: 'army_heroes',
      labelFa: 'ارتش و قهرمانان',
      isMaxLevel: false,
      badgeFa: null,
      minTouchHeightPx: touchHeight,
    },
    {
      id: 'dao_laws',
      labelFa: 'قوانین دائو',
      isMaxLevel: false,
      badgeFa: null,
      minTouchHeightPx: touchHeight,
    },
    {
      id: 'ascension',
      labelFa: 'جهش',
      isMaxLevel: isCityMaxed,
      badgeFa: isCityMaxed ? 'آماده' : null,
      minTouchHeightPx: touchHeight,
    },
    {
      id: 'medals',
      labelFa: 'مدال‌ها',
      isMaxLevel: false,
      badgeFa: null,
      minTouchHeightPx: touchHeight,
    },
  ]);
}

export const loadCityBottomDockState = (saveId?: string | null): CityBottomDockState =>
  loadDistrictState(CITY_BOTTOM_DOCK_CONFIG, saveId);
export const saveCityBottomDockState = (saveId: string | null | undefined, state: CityBottomDockState) =>
  saveDistrictState(CITY_BOTTOM_DOCK_CONFIG, saveId, state);
export const constructCityBottomDock = (saveId?: string | null, nowMs?: number): CityBottomDockState =>
  constructDistrict(CITY_BOTTOM_DOCK_CONFIG, saveId, nowMs);
export const setCityBottomDockMode = (
  saveId: string | null | undefined,
  mode: CityBottomDockMode,
  nowMs?: number,
): CityBottomDockState => setDistrictMode(CITY_BOTTOM_DOCK_CONFIG, saveId, mode, nowMs);
export const maintainCityBottomDock = (saveId?: string | null, nowMs?: number): CityBottomDockState =>
  maintainDistrict(CITY_BOTTOM_DOCK_CONFIG, saveId, nowMs);
export const computeCityBottomDockSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CityBottomDockState,
  priorWavesCompletedCount: number,
  requiredPriorCount = 40,
): CityBottomDockSnapshot =>
  computeDistrictSnapshot(CITY_BOTTOM_DOCK_CONFIG, saveLike, state, priorWavesCompletedCount, requiredPriorCount);
