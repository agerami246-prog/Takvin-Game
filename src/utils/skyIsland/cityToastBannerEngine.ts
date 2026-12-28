/**
 * @file cityToastBannerEngine.ts
 * @description Roadmap 4 — Wave 9, Phase 42/50 (Global Phase 172/200):
 * Non-blocking dark glass toast banner queue («پیام‌رسان شیشه‌ای شهر»)
 * with green check icon and strict pointer-events pass-through.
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

export type CityToastBannerMode = 'crisp_glass' | 'whisper_brief' | 'celebration_glow';

export interface CityToastEntry {
  readonly id: string;
  readonly messageFa: string;
  readonly createdAtMs: number;
  readonly expiresAtMs: number;
  readonly pointerEvents: 'none';
  readonly accent: 'emerald' | 'amber' | 'cyan';
}

export const CITY_TOAST_BANNER_STORAGE_PREFIX = 'takvin_sky_island_toast_banner_v1_' as const;
export const CITY_TOAST_MAX_VISIBLE = 3 as const;

export const CITY_TOAST_BANNER_CONFIG: SkyIslandDistrictConfig<CityToastBannerMode> = Object.freeze({
  districtId: 'city_toast_banner',
  waveNumber: 9,
  phaseNumber: 42,
  globalPhaseNumber: 172,
  storagePrefix: CITY_TOAST_BANNER_STORAGE_PREFIX,
  titleFa: 'پیام‌رسان شیشه‌ای شهر',
  subtitleFa: 'کارت اعلان شیشه‌ای تیره با نشان تیک سبز بدون مسدود کردن لمس صفحه',
  loreSummaryFa: 'گامی در تکمیل معماری و بهینه‌سازی نهایی شهر سه‌بعدی جزیره شناور تکوین.',
  minMainHouseLevel: 5,
  buildCost: Object.freeze({ gold: 520, energy: 300, manaStones: 4 }),
  maintenanceCost: Object.freeze({ gold: 120, energy: 60, manaStones: 0 }),
  synergyBonusPerMatch: 0.05,
  defaultMode: 'crisp_glass',
  modeOrder: Object.freeze(['crisp_glass', 'whisper_brief', 'celebration_glow'] as const),
  presets: Object.freeze({
    crisp_glass: Object.freeze({
      id: 'crisp_glass',
      titleFa: 'اعلان شفاف استاندارد',
      shortLabelFa: 'اعلان',
      loreNoteFa: 'نمایش کوتاه ۳ ثانیه‌ای بدون مزاحمت برای لمس نقشه و سازه‌ها.',
      tradeBonusRatio: 0.12,
      energyBonusRatio: 0.1,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.6,
    }),
    whisper_brief: Object.freeze({
      id: 'whisper_brief',
      titleFa: 'نجوای سریع',
      shortLabelFa: 'نجوای',
      loreNoteFa: 'نمایش بسیار کوتاه ۲ ثانیه‌ای مناسب مدیریت سریع موبایل.',
      tradeBonusRatio: 0.1,
      energyBonusRatio: 0.12,
      wisdomBonusRatio: 0.1,
      resilienceBonusRatio: 0.12,
      wearPerTick: 0.6,
    }),
    celebration_glow: Object.freeze({
      id: 'celebration_glow',
      titleFa: 'درخشش جشن',
      shortLabelFa: 'درخشش',
      loreNoteFa: 'تأکید ملایم روی دستاوردها و ارتقاهای بزرگ با هاله زمردی.',
      tradeBonusRatio: 0.16,
      energyBonusRatio: 0.1,
      wisdomBonusRatio: 0.16,
      resilienceBonusRatio: 0.06,
      wearPerTick: 0.6,
    }),
  }),
});

export type CityToastBannerState = SkyIslandDistrictState<CityToastBannerMode>;
export type CityToastBannerSnapshot = SkyIslandDistrictSnapshot<CityToastBannerMode>;

export function enqueueCityToast(
  queue: readonly CityToastEntry[],
  id: string,
  messageFa: string,
  nowMs: number,
  mode: CityToastBannerMode = 'crisp_glass',
  accent: 'emerald' | 'amber' | 'cyan' = 'emerald',
): readonly CityToastEntry[] {
  const durationMs = mode === 'whisper_brief' ? 2000 : mode === 'celebration_glow' ? 4200 : 3000;
  const safeNow = Number.isFinite(nowMs) ? nowMs : 0;
  const active = queue.filter((item) => item.expiresAtMs > safeNow && item.id !== id);
  const next: CityToastEntry = {
    id,
    messageFa,
    createdAtMs: safeNow,
    expiresAtMs: safeNow + durationMs,
    pointerEvents: 'none',
    accent,
  };
  return [...active, next].slice(-CITY_TOAST_MAX_VISIBLE);
}

export function pruneExpiredToasts(
  queue: readonly CityToastEntry[],
  nowMs: number,
): readonly CityToastEntry[] {
  const safeNow = Number.isFinite(nowMs) ? nowMs : 0;
  return queue.filter((item) => item.expiresAtMs > safeNow);
}

export const loadCityToastBannerState = (saveId?: string | null): CityToastBannerState =>
  loadDistrictState(CITY_TOAST_BANNER_CONFIG, saveId);
export const saveCityToastBannerState = (saveId: string | null | undefined, state: CityToastBannerState) =>
  saveDistrictState(CITY_TOAST_BANNER_CONFIG, saveId, state);
export const constructCityToastBanner = (saveId?: string | null, nowMs?: number): CityToastBannerState =>
  constructDistrict(CITY_TOAST_BANNER_CONFIG, saveId, nowMs);
export const setCityToastBannerMode = (
  saveId: string | null | undefined,
  mode: CityToastBannerMode,
  nowMs?: number,
): CityToastBannerState => setDistrictMode(CITY_TOAST_BANNER_CONFIG, saveId, mode, nowMs);
export const maintainCityToastBanner = (saveId?: string | null, nowMs?: number): CityToastBannerState =>
  maintainDistrict(CITY_TOAST_BANNER_CONFIG, saveId, nowMs);
export const computeCityToastBannerSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CityToastBannerState,
  priorWavesCompletedCount: number,
  requiredPriorCount = 40,
): CityToastBannerSnapshot =>
  computeDistrictSnapshot(CITY_TOAST_BANNER_CONFIG, saveLike, state, priorWavesCompletedCount, requiredPriorCount);
