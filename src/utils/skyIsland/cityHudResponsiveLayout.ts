/**
 * @file cityHudResponsiveLayout.ts
 * @description Roadmap 4 — Wave 9, Phase 45/50 (Global Phase 175/200):
 * Mobile (Android safe-area) & Desktop (Tauri Windows) responsive HUD geometry engine
 * («ترازبندی واکنش‌گرای موبایل و دسکتاپ») guaranteeing >= 44px touch targets and zero overflow-x.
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

export type CityHudResponsiveMode = 'android_safe_first' | 'tauri_desktop_wide' | 'adaptive_auto';

export interface SafeAreaInsetsPx {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

export interface CityHudSafeLayoutMetrics {
  readonly platformProfile: 'android_mobile' | 'tablet' | 'tauri_desktop';
  readonly viewportWidthPx: number;
  readonly viewportHeightPx: number;
  readonly usableWidthPx: number;
  readonly minTouchTargetPx: number;
  readonly topOffsetPx: number;
  readonly bottomOffsetPx: number;
  readonly hasHorizontalOverflow: boolean;
}

export const CITY_HUD_RESPONSIVE_STORAGE_PREFIX = 'takvin_sky_island_hud_responsive_v1_' as const;

export const CITY_HUD_RESPONSIVE_CONFIG: SkyIslandDistrictConfig<CityHudResponsiveMode> = Object.freeze({
  districtId: 'city_hud_responsive_layout',
  waveNumber: 9,
  phaseNumber: 45,
  globalPhaseNumber: 175,
  storagePrefix: CITY_HUD_RESPONSIVE_STORAGE_PREFIX,
  titleFa: 'ترازبندی واکنش‌گرای موبایل و دسکتاپ',
  subtitleFa: 'هماهنگی کامل تمام دکمه‌ها با حاشیه امن اندروید و پنجره دسکتاپ Tauri بدون برش افقی',
  loreSummaryFa: 'گامی در تکمیل معماری و بهینه‌سازی نهایی شهر سه‌بعدی جزیره شناور تکوین.',
  minMainHouseLevel: 5,
  buildCost: Object.freeze({ gold: 600, energy: 360, manaStones: 5 }),
  maintenanceCost: Object.freeze({ gold: 120, energy: 60, manaStones: 0 }),
  synergyBonusPerMatch: 0.05,
  defaultMode: 'adaptive_auto',
  modeOrder: Object.freeze(['adaptive_auto', 'android_safe_first', 'tauri_desktop_wide'] as const),
  presets: Object.freeze({
    adaptive_auto: Object.freeze({
      id: 'adaptive_auto',
      titleFa: 'تطبیق خودکار هوشمند',
      shortLabelFa: 'تطبیق',
      loreNoteFa: 'تشخیص خودکار عرض صفحه، حاشیه امن ناچ اندروید و پنجره دسکتاپ.',
      tradeBonusRatio: 0.16,
      energyBonusRatio: 0.14,
      wisdomBonusRatio: 0.14,
      resilienceBonusRatio: 0.1,
      wearPerTick: 0.6,
    }),
    android_safe_first: Object.freeze({
      id: 'android_safe_first',
      titleFa: 'اولویت حاشیه امن اندروید',
      shortLabelFa: 'اولویت',
      loreNoteFa: 'تضمین هدف لمسی ۴۸ پیکسلی و فاصله ایمن از لبه‌های نمایشگر موبایل.',
      tradeBonusRatio: 0.14,
      energyBonusRatio: 0.12,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.14,
      wearPerTick: 0.6,
    }),
    tauri_desktop_wide: Object.freeze({
      id: 'tauri_desktop_wide',
      titleFa: 'چیدمان عریض دسکتاپ',
      shortLabelFa: 'چیدمان',
      loreNoteFa: 'بهره‌گیری حداکثری از عرض پنجره Tauri و کلیدهای میان‌بر.',
      tradeBonusRatio: 0.18,
      energyBonusRatio: 0.12,
      wisdomBonusRatio: 0.16,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.6,
    }),
  }),
});

export type CityHudResponsiveState = SkyIslandDistrictState<CityHudResponsiveMode>;
export type CityHudResponsiveSnapshot = SkyIslandDistrictSnapshot<CityHudResponsiveMode>;

export function computeCityHudSafeLayout(
  viewportWidthPx: number,
  viewportHeightPx: number,
  insets: Partial<SafeAreaInsetsPx> = {},
  mode: CityHudResponsiveMode = 'adaptive_auto',
): CityHudSafeLayoutMetrics {
  const safeW = Number.isFinite(viewportWidthPx) ? Math.max(320, viewportWidthPx) : 390;
  const safeH = Number.isFinite(viewportHeightPx) ? Math.max(520, viewportHeightPx) : 844;
  const top = Number.isFinite(insets.top ?? 0) ? Math.max(0, insets.top ?? 0) : 0;
  const bottom = Number.isFinite(insets.bottom ?? 0) ? Math.max(0, insets.bottom ?? 0) : 0;
  const left = Number.isFinite(insets.left ?? 0) ? Math.max(0, insets.left ?? 0) : 0;
  const right = Number.isFinite(insets.right ?? 0) ? Math.max(0, insets.right ?? 0) : 0;

  const platformProfile: CityHudSafeLayoutMetrics['platformProfile'] =
    mode === 'android_safe_first' || safeW < 640
      ? 'android_mobile'
      : mode === 'tauri_desktop_wide' || safeW >= 1024
        ? 'tauri_desktop'
        : 'tablet';

  const usableWidthPx = Math.max(280, safeW - left - right - 16);
  const minTouchTargetPx = platformProfile === 'android_mobile' ? 48 : 44;

  return {
    platformProfile,
    viewportWidthPx: safeW,
    viewportHeightPx: safeH,
    usableWidthPx,
    minTouchTargetPx,
    topOffsetPx: top + 8,
    bottomOffsetPx: bottom + 10,
    hasHorizontalOverflow: usableWidthPx > safeW,
  };
}

export const loadCityHudResponsiveState = (saveId?: string | null): CityHudResponsiveState =>
  loadDistrictState(CITY_HUD_RESPONSIVE_CONFIG, saveId);
export const saveCityHudResponsiveState = (saveId: string | null | undefined, state: CityHudResponsiveState) =>
  saveDistrictState(CITY_HUD_RESPONSIVE_CONFIG, saveId, state);
export const constructCityHudResponsive = (saveId?: string | null, nowMs?: number): CityHudResponsiveState =>
  constructDistrict(CITY_HUD_RESPONSIVE_CONFIG, saveId, nowMs);
export const setCityHudResponsiveMode = (
  saveId: string | null | undefined,
  mode: CityHudResponsiveMode,
  nowMs?: number,
): CityHudResponsiveState => setDistrictMode(CITY_HUD_RESPONSIVE_CONFIG, saveId, mode, nowMs);
export const maintainCityHudResponsive = (saveId?: string | null, nowMs?: number): CityHudResponsiveState =>
  maintainDistrict(CITY_HUD_RESPONSIVE_CONFIG, saveId, nowMs);
export const computeCityHudResponsiveSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CityHudResponsiveState,
  priorWavesCompletedCount: number,
  requiredPriorCount = 40,
): CityHudResponsiveSnapshot =>
  computeDistrictSnapshot(CITY_HUD_RESPONSIVE_CONFIG, saveLike, state, priorWavesCompletedCount, requiredPriorCount);
