/**
 * @file citySideWidgetsEngine.ts
 * @description Roadmap 4 — Wave 9, Phase 44/50 (Global Phase 174/200):
 * Collapsible side widgets («پنل‌های کشویی نقشه و راهنما») anchoring World Map on the left
 * and Guide card on the right with full one-tap collapse for uncluttered 3D viewing.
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

export type CitySideWidgetsMode = 'balanced_drawers' | 'auto_collapse' | 'cinematic_hidden';

export interface SideWidgetsVisibilityState {
  readonly worldMapSide: 'left';
  readonly guideCardSide: 'right';
  readonly isWorldMapExpanded: boolean;
  readonly isGuideCardExpanded: boolean;
  readonly canCollapseFully: boolean;
}

export const CITY_SIDE_WIDGETS_STORAGE_PREFIX = 'takvin_sky_island_side_widgets_v1_' as const;

export const CITY_SIDE_WIDGETS_CONFIG: SkyIslandDistrictConfig<CitySideWidgetsMode> = Object.freeze({
  districtId: 'city_side_widgets',
  waveNumber: 9,
  phaseNumber: 44,
  globalPhaseNumber: 174,
  storagePrefix: CITY_SIDE_WIDGETS_STORAGE_PREFIX,
  titleFa: 'پنل‌های کشویی نقشه و راهنما',
  subtitleFa: 'جانمایی تمیز ویجت نقشه جهان در چپ و کارت راهنما در راست با قابلیت جمع شدن کامل',
  loreSummaryFa: 'گامی در تکمیل معماری و بهینه‌سازی نهایی شهر سه‌بعدی جزیره شناور تکوین.',
  minMainHouseLevel: 5,
  buildCost: Object.freeze({ gold: 540, energy: 320, manaStones: 4 }),
  maintenanceCost: Object.freeze({ gold: 120, energy: 60, manaStones: 0 }),
  synergyBonusPerMatch: 0.05,
  defaultMode: 'balanced_drawers',
  modeOrder: Object.freeze(['balanced_drawers', 'auto_collapse', 'cinematic_hidden'] as const),
  presets: Object.freeze({
    balanced_drawers: Object.freeze({
      id: 'balanced_drawers',
      titleFa: 'کشوهای متعادل',
      shortLabelFa: 'کشوهای',
      loreNoteFa: 'نمایش جمع‌وجور نقشه و راهنما در کناره‌ها با دکمه بستن آنی.',
      tradeBonusRatio: 0.12,
      energyBonusRatio: 0.1,
      wisdomBonusRatio: 0.14,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.6,
    }),
    auto_collapse: Object.freeze({
      id: 'auto_collapse',
      titleFa: 'جمع‌شوندگی هوشمند',
      shortLabelFa: 'جمع‌شوندگی',
      loreNoteFa: 'در صفحه‌های کوچک موبایل پنل‌های کناری به‌طور خودکار بسته می‌شوند.',
      tradeBonusRatio: 0.14,
      energyBonusRatio: 0.12,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.1,
      wearPerTick: 0.6,
    }),
    cinematic_hidden: Object.freeze({
      id: 'cinematic_hidden',
      titleFa: 'نمای سینمایی آزاد',
      shortLabelFa: 'نمای',
      loreNoteFa: 'جمع شدن کامل هر دو ویجت برای تماشای تمام‌صفحه جزیره شناور.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.1,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.14,
      wearPerTick: 0.6,
    }),
  }),
});

export type CitySideWidgetsState = SkyIslandDistrictState<CitySideWidgetsMode>;
export type CitySideWidgetsSnapshot = SkyIslandDistrictSnapshot<CitySideWidgetsMode>;

export function computeSideWidgetsVisibility(
  viewportWidthPx: number,
  mode: CitySideWidgetsMode = 'balanced_drawers',
): SideWidgetsVisibilityState {
  const safeWidth = Number.isFinite(viewportWidthPx) ? viewportWidthPx : 390;
  if (mode === 'cinematic_hidden') {
    return {
      worldMapSide: 'left',
      guideCardSide: 'right',
      isWorldMapExpanded: false,
      isGuideCardExpanded: false,
      canCollapseFully: true,
    };
  }
  if (mode === 'auto_collapse' && safeWidth < 640) {
    return {
      worldMapSide: 'left',
      guideCardSide: 'right',
      isWorldMapExpanded: false,
      isGuideCardExpanded: false,
      canCollapseFully: true,
    };
  }
  return {
    worldMapSide: 'left',
    guideCardSide: 'right',
    isWorldMapExpanded: safeWidth >= 420,
    isGuideCardExpanded: safeWidth >= 768,
    canCollapseFully: true,
  };
}

export const loadCitySideWidgetsState = (saveId?: string | null): CitySideWidgetsState =>
  loadDistrictState(CITY_SIDE_WIDGETS_CONFIG, saveId);
export const saveCitySideWidgetsState = (saveId: string | null | undefined, state: CitySideWidgetsState) =>
  saveDistrictState(CITY_SIDE_WIDGETS_CONFIG, saveId, state);
export const constructCitySideWidgets = (saveId?: string | null, nowMs?: number): CitySideWidgetsState =>
  constructDistrict(CITY_SIDE_WIDGETS_CONFIG, saveId, nowMs);
export const setCitySideWidgetsMode = (
  saveId: string | null | undefined,
  mode: CitySideWidgetsMode,
  nowMs?: number,
): CitySideWidgetsState => setDistrictMode(CITY_SIDE_WIDGETS_CONFIG, saveId, mode, nowMs);
export const maintainCitySideWidgets = (saveId?: string | null, nowMs?: number): CitySideWidgetsState =>
  maintainDistrict(CITY_SIDE_WIDGETS_CONFIG, saveId, nowMs);
export const computeCitySideWidgetsSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CitySideWidgetsState,
  priorWavesCompletedCount: number,
  requiredPriorCount = 40,
): CitySideWidgetsSnapshot =>
  computeDistrictSnapshot(CITY_SIDE_WIDGETS_CONFIG, saveLike, state, priorWavesCompletedCount, requiredPriorCount);
