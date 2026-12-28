/**
 * @file planetaryDefenseMesh.ts
 * @description Roadmap 4 — Wave 5, Phase 23/50 (Global Phase 153/200):
 * Planetary Defense & Shield Bastion («سپرِ سیمرغی و برجک دفاعی»)
 * positioned on the western sector of the floating city.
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

export type PlanetaryDefenseMode = 'aegis_dome' | 'radar_sentinel' | 'bastion_reserve';

export interface PlanetaryDefenseSpec {
  readonly centerX: number;
  readonly centerZ: number;
  readonly baseY: number;
  readonly turretCount: number;
  readonly radarHeight: number;
  readonly shieldPadRadius: number;
  readonly armorHex: string;
  readonly energyHex: string;
}

export const PLANETARY_DEFENSE_STORAGE_PREFIX = 'takvin_sky_island_planetary_defense_v1_';

export const PLANETARY_DEFENSE_CONFIG: SkyIslandDistrictConfig<PlanetaryDefenseMode> =
  Object.freeze({
    phaseNumber: 23,
    globalPhaseNumber: 153,
    waveNumber: 5,
    districtId: 'planetary_defense',
    storagePrefix: PLANETARY_DEFENSE_STORAGE_PREFIX,
    titleFa: 'سپرِ سیمرغی و برجک دفاعی',
    subtitleFa: 'برجک دفاعی زرهی، برج رادار و سکوی انرژی آبی‌رنگ در بخش غربی شهر',
    loreSummaryFa:
      'در لبه غربی جزیره، برجک‌های زرهی و سکوی سپر لاجوردی آسمان شهر را از شهاب‌سنگ و تهاجم مصون می‌دارند.',
    defaultMode: 'aegis_dome',
    modeOrder: Object.freeze(['aegis_dome', 'radar_sentinel', 'bastion_reserve'] as const),
    presets: Object.freeze({
      aegis_dome: {
        id: 'aegis_dome',
        titleFa: 'سپر فراگیر',
        shortLabelFa: 'سپر',
        loreNoteFa: 'گسترش میدان حفاظتی آبی بر فراز محله‌های مسکونی و کانال.',
        tradeBonusRatio: 0.04,
        energyBonusRatio: 0.05,
        wisdomBonusRatio: 0.05,
        resilienceBonusRatio: 0.18,
        wearPerTick: 1.0,
      },
      radar_sentinel: {
        id: 'radar_sentinel',
        titleFa: 'پایش راداری',
        shortLabelFa: 'رادار',
        loreNoteFa: 'اسکن مداوم افق و هماهنگی با رصدخانه کیهانی.',
        tradeBonusRatio: 0.06,
        energyBonusRatio: 0.06,
        wisdomBonusRatio: 0.1,
        resilienceBonusRatio: 0.14,
        wearPerTick: 0.85,
      },
      bastion_reserve: {
        id: 'bastion_reserve',
        titleFa: 'آماده‌باش کم‌مصرف',
        shortLabelFa: 'ذخیره',
        loreNoteFa: 'نگهداری انرژی در خازن‌های زرهی با استهلاک بسیار کم.',
        tradeBonusRatio: 0.05,
        energyBonusRatio: 0.08,
        wisdomBonusRatio: 0.04,
        resilienceBonusRatio: 0.13,
        wearPerTick: 0.55,
      },
    }),
    buildCost: Object.freeze({ gold: 1220, energy: 610, manaStones: 12 }),
    maintenanceCost: Object.freeze({ gold: 175, energy: 95, manaStones: 0 }),
    minMainHouseLevel: 5,
    synergyBonusPerMatch: 0.055,
  });

export type PlanetaryDefenseState = SkyIslandDistrictState<PlanetaryDefenseMode>;
export type PlanetaryDefenseSnapshot = SkyIslandDistrictSnapshot<PlanetaryDefenseMode>;

export function computePlanetaryDefenseSpec(): PlanetaryDefenseSpec {
  return Object.freeze({
    centerX: -4.15,
    centerZ: 1.25,
    baseY: 0.05,
    turretCount: 2,
    radarHeight: 1.45,
    shieldPadRadius: 0.86,
    armorHex: '#475569',
    energyHex: '#0ea5e9',
  });
}

export const loadPlanetaryDefenseState = (saveId?: string | null) =>
  loadDistrictState(PLANETARY_DEFENSE_CONFIG, saveId);
export const savePlanetaryDefenseState = (
  saveId: string | null | undefined,
  state: PlanetaryDefenseState,
) => saveDistrictState(PLANETARY_DEFENSE_CONFIG, saveId, state);
export const constructPlanetaryDefense = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(PLANETARY_DEFENSE_CONFIG, saveId, nowMs);
export const setPlanetaryDefenseMode = (
  saveId: string | null | undefined,
  mode: PlanetaryDefenseMode,
  nowMs?: number,
) => setDistrictMode(PLANETARY_DEFENSE_CONFIG, saveId, mode, nowMs);
export const maintainPlanetaryDefense = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(PLANETARY_DEFENSE_CONFIG, saveId, nowMs);
export const computePlanetaryDefenseSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: PlanetaryDefenseState,
  activeDistrictCount: number,
  requiredPrereqCount = 22,
): PlanetaryDefenseSnapshot =>
  computeDistrictSnapshot(
    PLANETARY_DEFENSE_CONFIG,
    save,
    state,
    activeDistrictCount,
    requiredPrereqCount,
  );
