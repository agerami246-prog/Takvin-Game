/**
 * @file cityTopGlassHudEngine.ts
 * @description Roadmap 4 — Wave 9, Phase 41/50 (Global Phase 171/200):
 * Glass top HUD capsule orchestration («نوار بلورین فراز آسمان») for resources,
 * season, date, level, shop, and offline indicator with zero-overlap layout guarantees.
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

export type CityTopGlassHudMode = 'compact_glass' | 'full_telemetry' | 'zen_minimal';

export interface TopGlassHudCapsuleLayout {
  readonly viewportWidthPx: number;
  readonly capsuleCount: number;
  readonly maxCapsuleWidthPx: number;
  readonly showSecondaryBadges: boolean;
  readonly hasOverlapRisk: boolean;
  readonly offlineBadgeLabelFa: string;
}

export const CITY_TOP_GLASS_HUD_STORAGE_PREFIX = 'takvin_sky_island_top_glass_hud_v1_' as const;

export const CITY_TOP_GLASS_HUD_CONFIG: SkyIslandDistrictConfig<CityTopGlassHudMode> = Object.freeze({
  districtId: 'city_top_glass_hud',
  waveNumber: 9,
  phaseNumber: 41,
  globalPhaseNumber: 171,
  storagePrefix: CITY_TOP_GLASS_HUD_STORAGE_PREFIX,
  titleFa: 'نوار بلورین فراز آسمان',
  subtitleFa: 'چینش شیشه‌ای و بی‌تداخل کپسول‌های منابع، فصل، تاریخ، سطح و وضعیت آفلاین',
  loreSummaryFa: 'گامی در تکمیل معماری و بهینه‌سازی نهایی شهر سه‌بعدی جزیره شناور تکوین.',
  minMainHouseLevel: 5,
  buildCost: Object.freeze({ gold: 560, energy: 330, manaStones: 5 }),
  maintenanceCost: Object.freeze({ gold: 120, energy: 60, manaStones: 0 }),
  synergyBonusPerMatch: 0.05,
  defaultMode: 'compact_glass',
  modeOrder: Object.freeze(['compact_glass', 'full_telemetry', 'zen_minimal'] as const),
  presets: Object.freeze({
    compact_glass: Object.freeze({
      id: 'compact_glass',
      titleFa: 'شیشه‌ای فشرده',
      shortLabelFa: 'شیشه‌ای',
      loreNoteFa: 'چینش خوانا و بدون هم‌پوشانی برای صفحه‌های موبایل و دسکتاپ.',
      tradeBonusRatio: 0.14,
      energyBonusRatio: 0.1,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.6,
    }),
    full_telemetry: Object.freeze({
      id: 'full_telemetry',
      titleFa: 'نمای کامل آمار',
      shortLabelFa: 'نمای',
      loreNoteFa: 'نمایش هم‌زمان منابع، فصل، تاریخ و نشانگر فروشگاه با شفافیت بالا.',
      tradeBonusRatio: 0.18,
      energyBonusRatio: 0.12,
      wisdomBonusRatio: 0.16,
      resilienceBonusRatio: 0.04,
      wearPerTick: 0.6,
    }),
    zen_minimal: Object.freeze({
      id: 'zen_minimal',
      titleFa: 'آرامش آسمان',
      shortLabelFa: 'آرامش',
      loreNoteFa: 'نمایش گزیده منابع کلیدی با بیشترین فضای دید برای جزیره شناور.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.08,
      wisdomBonusRatio: 0.1,
      resilienceBonusRatio: 0.14,
      wearPerTick: 0.6,
    }),
  }),
});

export type CityTopGlassHudState = SkyIslandDistrictState<CityTopGlassHudMode>;
export type CityTopGlassHudSnapshot = SkyIslandDistrictSnapshot<CityTopGlassHudMode>;

export function computeTopGlassHudLayout(
  viewportWidthPx: number,
  mode: CityTopGlassHudMode = 'compact_glass',
  isOffline = true,
): TopGlassHudCapsuleLayout {
  const safeWidth = Number.isFinite(viewportWidthPx) ? Math.max(320, Math.min(3840, viewportWidthPx)) : 390;
  const isCompactMobile = safeWidth < 460;
  const capsuleCount = mode === 'zen_minimal' ? 3 : isCompactMobile ? 4 : 6;
  const paddingReserve = 24;
  const gapReserve = (capsuleCount - 1) * 6;
  const maxCapsuleWidthPx = Math.floor((safeWidth - paddingReserve - gapReserve) / capsuleCount);
  return {
    viewportWidthPx: safeWidth,
    capsuleCount,
    maxCapsuleWidthPx,
    showSecondaryBadges: !isCompactMobile && mode !== 'zen_minimal',
    hasOverlapRisk: maxCapsuleWidthPx < 64,
    offlineBadgeLabelFa: isOffline ? 'آفلاین امن' : 'همگام',
  };
}

export const loadCityTopGlassHudState = (saveId?: string | null): CityTopGlassHudState =>
  loadDistrictState(CITY_TOP_GLASS_HUD_CONFIG, saveId);
export const saveCityTopGlassHudState = (saveId: string | null | undefined, state: CityTopGlassHudState) =>
  saveDistrictState(CITY_TOP_GLASS_HUD_CONFIG, saveId, state);
export const constructCityTopGlassHud = (saveId?: string | null, nowMs?: number): CityTopGlassHudState =>
  constructDistrict(CITY_TOP_GLASS_HUD_CONFIG, saveId, nowMs);
export const setCityTopGlassHudMode = (
  saveId: string | null | undefined,
  mode: CityTopGlassHudMode,
  nowMs?: number,
): CityTopGlassHudState => setDistrictMode(CITY_TOP_GLASS_HUD_CONFIG, saveId, mode, nowMs);
export const maintainCityTopGlassHud = (saveId?: string | null, nowMs?: number): CityTopGlassHudState =>
  maintainDistrict(CITY_TOP_GLASS_HUD_CONFIG, saveId, nowMs);
export const computeCityTopGlassHudSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CityTopGlassHudState,
  priorWavesCompletedCount: number,
  requiredPriorCount = 40,
): CityTopGlassHudSnapshot =>
  computeDistrictSnapshot(CITY_TOP_GLASS_HUD_CONFIG, saveLike, state, priorWavesCompletedCount, requiredPriorCount);
