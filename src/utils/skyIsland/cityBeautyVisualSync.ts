/**
 * @file cityBeautyVisualSync.ts
 * @description Roadmap 4 — Wave 8, Phase 40/50 (Global Phase 170/200):
 * City Beauty Visual Sync («آیینه زیبایی و توازن شهر») reflecting city stability
 * and beauty score onto foliage lushness, water clarity, and ambient liveliness
 * with an anti-Soft-Lock floor (>= 0.6).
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

export type CityBeautySyncMode = 'radiant_harmony' | 'crystal_waters' | 'vibrant_bustle';

export interface CityBeautyVisualProfile {
  readonly beautyScore: number;
  readonly lushnessFactor: number;
  readonly waterClarityRatio: number;
  readonly livelinessMultiplier: number;
  readonly tierLabelFa: string;
}

export const CITY_BEAUTY_SYNC_STORAGE_PREFIX = 'takvin_sky_island_beauty_sync_v1_';

export const CITY_BEAUTY_SYNC_CONFIG: SkyIslandDistrictConfig<CityBeautySyncMode> = Object.freeze({
  phaseNumber: 40,
  globalPhaseNumber: 170,
  waveNumber: 8,
  districtId: 'city_beauty_visual_sync',
  storagePrefix: CITY_BEAUTY_SYNC_STORAGE_PREFIX,
  titleFa: 'آیینه زیبایی و توازن شهر',
  subtitleFa: 'بازتاب مستقیم شاخص ثبات و زیبایی شهر بر پرپشتی گل‌ها، زلالی آب و تحرک محیط',
  loreSummaryFa:
    'هرچه توازن و آرامش شهر فزون‌تر شود، باغ‌ها شکوفاتر، آبراهه‌ها زلال‌تر و آسمان جزیره پرجنب‌وجوش‌تر می‌گردد.',
  defaultMode: 'radiant_harmony',
  modeOrder: Object.freeze(['radiant_harmony', 'crystal_waters', 'vibrant_bustle'] as const),
  presets: Object.freeze({
    radiant_harmony: {
      id: 'radiant_harmony',
      titleFa: 'توازن تابان',
      shortLabelFa: 'توازن',
      loreNoteFa: 'هم‌افزایی متعادل میان سرسبزی، زلالی آب و نشاط شهروندان.',
      tradeBonusRatio: 0.1,
      energyBonusRatio: 0.08,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.11,
      wearPerTick: 0.65,
    },
    crystal_waters: {
      id: 'crystal_waters',
      titleFa: 'آبراهه زلال',
      shortLabelFa: 'زلال',
      loreNoteFa: 'تمرکز بر درخشش آب‌ها و پایداری بلندمدت اکوسیستم شهر.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.09,
      wisdomBonusRatio: 0.11,
      resilienceBonusRatio: 0.14,
      wearPerTick: 0.55,
    },
    vibrant_bustle: {
      id: 'vibrant_bustle',
      titleFa: 'جوش‌وخروش پرشور',
      shortLabelFa: 'پرشور',
      loreNoteFa: 'اوج تحرک بازارها و کاروان‌ها هنگام رونق زیبایی شهر.',
      tradeBonusRatio: 0.13,
      energyBonusRatio: 0.08,
      wisdomBonusRatio: 0.1,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.8,
    },
  }),
  buildCost: Object.freeze({ gold: 1120, energy: 540, manaStones: 12 }),
  maintenanceCost: Object.freeze({ gold: 155, energy: 82, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.065,
});

export type CityBeautySyncState = SkyIslandDistrictState<CityBeautySyncMode>;
export type CityBeautySyncSnapshot = SkyIslandDistrictSnapshot<CityBeautySyncMode>;

export function computeBeautyVisualSyncProfile(
  stabilityPercent: number,
  cosmeticCount: number,
  mode: CityBeautySyncMode = 'radiant_harmony',
): CityBeautyVisualProfile {
  const safeStability = Math.max(0, Math.min(100, Number.isFinite(stabilityPercent) ? stabilityPercent : 60));
  const cosmeticBoost = Math.min(25, Math.max(0, Math.floor(cosmeticCount)) * 4);
  const beautyScore = Math.min(100, Math.round(safeStability * 0.75 + cosmeticBoost));
  const normalized = beautyScore / 100;

  // Anti-Soft-Lock floor: lushness never drops below 0.60
  const lushnessFactor = Number((0.6 + normalized * 0.6).toFixed(3));
  const waterClarityRatio = Number(
    (0.65 + normalized * (mode === 'crystal_waters' ? 0.35 : 0.28)).toFixed(3),
  );
  const livelinessMultiplier = Number(
    (0.7 + normalized * (mode === 'vibrant_bustle' ? 0.55 : 0.4)).toFixed(3),
  );

  const tierLabelFa =
    beautyScore >= 85
      ? 'باغ‌شهر اسطوره‌ای'
      : beautyScore >= 65
        ? 'شهر شکوفا و متوازن'
        : 'در حال شکوفایی';

  return Object.freeze({
    beautyScore,
    lushnessFactor,
    waterClarityRatio,
    livelinessMultiplier,
    tierLabelFa,
  });
}

export const loadCityBeautySyncState = (saveId?: string | null) =>
  loadDistrictState(CITY_BEAUTY_SYNC_CONFIG, saveId);
export const saveCityBeautySyncState = (saveId: string | null | undefined, state: CityBeautySyncState) =>
  saveDistrictState(CITY_BEAUTY_SYNC_CONFIG, saveId, state);
export const constructCityBeautySync = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(CITY_BEAUTY_SYNC_CONFIG, saveId, nowMs);
export const setCityBeautySyncMode = (
  saveId: string | null | undefined,
  mode: CityBeautySyncMode,
  nowMs?: number,
) => setDistrictMode(CITY_BEAUTY_SYNC_CONFIG, saveId, mode, nowMs);
export const maintainCityBeautySync = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(CITY_BEAUTY_SYNC_CONFIG, saveId, nowMs);
export const computeCityBeautySyncSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CityBeautySyncState,
  completedPriorCount: number,
  requiredPriorCount = 39,
): CityBeautySyncSnapshot =>
  computeDistrictSnapshot(
    CITY_BEAUTY_SYNC_CONFIG,
    saveLike,
    state,
    completedPriorCount,
    requiredPriorCount,
  );
