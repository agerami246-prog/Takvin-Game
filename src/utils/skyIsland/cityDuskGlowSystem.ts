/**
 * @file cityDuskGlowSystem.ts
 * @description Roadmap 4 — Wave 8, Phase 37/50 (Global Phase 167/200):
 * Dusk Window & Streetlamp Glow («چراغانی شبانگاه و پنجره‌ها») illuminating
 * residential windows, streetlamps, and quantum reactor accents at twilight.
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
import type { ThermalPresetId } from '../thermalPerformanceEngine';

export type CityDuskGlowMode = 'warm_lanterns' | 'quantum_twilight' | 'eco_dim';

export interface DuskGlowProfile {
  readonly windowEmissiveIntensity: number;
  readonly lampEmissiveIntensity: number;
  readonly reactorBoostRatio: number;
  readonly glowHex: string;
}

export const CITY_DUSK_GLOW_STORAGE_PREFIX = 'takvin_sky_island_dusk_glow_v1_';

export const CITY_DUSK_GLOW_CONFIG: SkyIslandDistrictConfig<CityDuskGlowMode> = Object.freeze({
  phaseNumber: 37,
  globalPhaseNumber: 167,
  waveNumber: 8,
  districtId: 'city_dusk_glow_system',
  storagePrefix: CITY_DUSK_GLOW_STORAGE_PREFIX,
  titleFa: 'چراغانی شبانگاه و پنجره‌ها',
  subtitleFa: 'روشن شدن تدریجی پنجره خانه‌ها، چراغ معابر و درخشش بیشتر راکتور در غروب',
  loreSummaryFa:
    'با فرود خورشید، فانوس‌های گرم کهربایی در کوچه‌ها و پنجره‌ها جان می‌گیرند و جزیره چون گوهری در شب می‌درخشد.',
  defaultMode: 'warm_lanterns',
  modeOrder: Object.freeze(['warm_lanterns', 'quantum_twilight', 'eco_dim'] as const),
  presets: Object.freeze({
    warm_lanterns: {
      id: 'warm_lanterns',
      titleFa: 'فانوس‌های کهربایی',
      shortLabelFa: 'کهربایی',
      loreNoteFa: 'نور گرم خانگی در پنجره‌ها و معابر برای نشاط شبانه شهر.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.7,
    },
    quantum_twilight: {
      id: 'quantum_twilight',
      titleFa: 'شفق کوانتومی',
      shortLabelFa: 'کوانتومی',
      loreNoteFa: 'افزایش تابش فیروزه‌ای راکتور و برج‌های علمی در غروب.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.1,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.06,
      wearPerTick: 0.85,
    },
    eco_dim: {
      id: 'eco_dim',
      titleFa: 'صرفه‌جویی شبانه',
      shortLabelFa: 'کم‌مصرف',
      loreNoteFa: 'تابش ملایم با حداقل مصرف انرژی و حرارت.',
      tradeBonusRatio: 0.05,
      energyBonusRatio: 0.08,
      wisdomBonusRatio: 0.07,
      resilienceBonusRatio: 0.12,
      wearPerTick: 0.45,
    },
  }),
  buildCost: Object.freeze({ gold: 960, energy: 460, manaStones: 9 }),
  maintenanceCost: Object.freeze({ gold: 130, energy: 72, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.06,
});

export type CityDuskGlowState = SkyIslandDistrictState<CityDuskGlowMode>;
export type CityDuskGlowSnapshot = SkyIslandDistrictSnapshot<CityDuskGlowMode>;

export function computeDuskGlowProfile(
  hourOfDay: number,
  mode: CityDuskGlowMode,
  thermalPresetId?: ThermalPresetId,
): DuskGlowProfile {
  const h = ((Number.isFinite(hourOfDay) ? hourOfDay : 19) % 24 + 24) % 24;
  // Dusk ramps up between 17..20, stays full 20..5, ramps down 5..7
  let nightFactor = 0;
  if (h >= 20 || h < 5) nightFactor = 1;
  else if (h >= 17 && h < 20) nightFactor = (h - 17) / 3;
  else if (h >= 5 && h < 7) nightFactor = 1 - (h - 5) / 2;

  const thermalScale = thermalPresetId === 'ultra_cool' ? 0.55 : 1;
  const modeScale = mode === 'eco_dim' ? 0.65 : mode === 'quantum_twilight' ? 1.15 : 1.0;

  return Object.freeze({
    windowEmissiveIntensity: Number((nightFactor * 0.85 * modeScale * thermalScale).toFixed(3)),
    lampEmissiveIntensity: Number((nightFactor * 1.1 * modeScale * thermalScale).toFixed(3)),
    reactorBoostRatio: Number((1 + nightFactor * (mode === 'quantum_twilight' ? 0.45 : 0.25) * thermalScale).toFixed(3)),
    glowHex: mode === 'quantum_twilight' ? '#38bdf8' : '#fbbf24',
  });
}

export const loadCityDuskGlowState = (saveId?: string | null) =>
  loadDistrictState(CITY_DUSK_GLOW_CONFIG, saveId);
export const saveCityDuskGlowState = (saveId: string | null | undefined, state: CityDuskGlowState) =>
  saveDistrictState(CITY_DUSK_GLOW_CONFIG, saveId, state);
export const constructCityDuskGlow = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(CITY_DUSK_GLOW_CONFIG, saveId, nowMs);
export const setCityDuskGlowMode = (
  saveId: string | null | undefined,
  mode: CityDuskGlowMode,
  nowMs?: number,
) => setDistrictMode(CITY_DUSK_GLOW_CONFIG, saveId, mode, nowMs);
export const maintainCityDuskGlow = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(CITY_DUSK_GLOW_CONFIG, saveId, nowMs);
export const computeCityDuskGlowSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CityDuskGlowState,
  completedPriorCount: number,
  requiredPriorCount = 36,
): CityDuskGlowSnapshot =>
  computeDistrictSnapshot(CITY_DUSK_GLOW_CONFIG, saveLike, state, completedPriorCount, requiredPriorCount);
