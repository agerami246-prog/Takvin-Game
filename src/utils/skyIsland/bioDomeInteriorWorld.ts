/**
 * @file bioDomeInteriorWorld.ts
 * @description Roadmap 4 — Wave 6, Phase 27/50 (Global Phase 157/200):
 * Bio-Dome Interior Sanctuary («باغِ درونی گنبد زیستگاه»)
 * featuring miniature trees, mossy rock spire, and glowing azure waterfall
 * rendered at `renderOrder: 10` (strictly below glass shell `12`).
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
import { computeBioDomeShellSpec } from './bioDomeShellMesh';

export type BioDomeInteriorMode = 'eden_grove' | 'luminous_spring' | 'seed_archive';

export interface BioDomeInteriorTree {
  readonly offsetX: number;
  readonly offsetZ: number;
  readonly height: number;
  readonly crownRadius: number;
  readonly foliageHex: string;
}

export interface BioDomeInteriorSpec {
  readonly centerX: number;
  readonly centerZ: number;
  readonly baseY: number;
  readonly renderOrder: number;
  readonly rockSpireHeight: number;
  readonly waterfallHex: string;
  readonly trees: readonly BioDomeInteriorTree[];
}

export const BIO_DOME_INTERIOR_STORAGE_PREFIX = 'takvin_sky_island_biodome_interior_v1_';

export const BIO_DOME_INTERIOR_CONFIG: SkyIslandDistrictConfig<BioDomeInteriorMode> = Object.freeze({
  phaseNumber: 27,
  globalPhaseNumber: 157,
  waveNumber: 6,
  districtId: 'bio_dome_interior',
  storagePrefix: BIO_DOME_INTERIOR_STORAGE_PREFIX,
  titleFa: 'باغِ درونی گنبد زیستگاه',
  subtitleFa: 'درختان مینیاتوری، صخره سبز و آبشار آبی درخشان در داخل گنبد شیشه‌ای',
  loreSummaryFa:
    'درون سپهر بلورین، چشمه‌ای فیروزه‌ای از صخره‌ای خزه‌پوش می‌جوشد و بذرهای کهن سیاره را زنده نگه می‌دارد.',
  defaultMode: 'eden_grove',
  modeOrder: Object.freeze(['eden_grove', 'luminous_spring', 'seed_archive'] as const),
  presets: Object.freeze({
    eden_grove: {
      id: 'eden_grove',
      titleFa: 'بیشه سرسبز',
      shortLabelFa: 'بیشه',
      loreNoteFa: 'رشد متوازن درختان مینیاتوری برای آرامش و ثبات شهر.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.06,
      wisdomBonusRatio: 0.11,
      resilienceBonusRatio: 0.14,
      wearPerTick: 0.75,
    },
    luminous_spring: {
      id: 'luminous_spring',
      titleFa: 'چشمه تابان',
      shortLabelFa: 'چشمه',
      loreNoteFa: 'جریان پرنور آبشار آبی برای تقویت هم‌افزایی انرژی و دانش.',
      tradeBonusRatio: 0.09,
      energyBonusRatio: 0.11,
      wisdomBonusRatio: 0.13,
      resilienceBonusRatio: 0.1,
      wearPerTick: 0.95,
    },
    seed_archive: {
      id: 'seed_archive',
      titleFa: 'خزانه بذر ازلی',
      shortLabelFa: 'خزانه',
      loreNoteFa: 'حفاظت ژنتیکی از گونه‌های گیاهی با استهلاک بسیار کم.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.14,
      resilienceBonusRatio: 0.15,
      wearPerTick: 0.5,
    },
  }),
  buildCost: Object.freeze({ gold: 1540, energy: 770, manaStones: 15 }),
  maintenanceCost: Object.freeze({ gold: 210, energy: 105, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.06,
});

export type BioDomeInteriorState = SkyIslandDistrictState<BioDomeInteriorMode>;
export type BioDomeInteriorSnapshot = SkyIslandDistrictSnapshot<BioDomeInteriorMode>;

export function computeBioDomeInteriorSpec(): BioDomeInteriorSpec {
  const shell = computeBioDomeShellSpec();
  return Object.freeze({
    centerX: shell.centerX,
    centerZ: shell.centerZ,
    baseY: shell.baseY + 0.02,
    renderOrder: 10,
    rockSpireHeight: 0.56,
    waterfallHex: '#22d3ee',
    trees: Object.freeze([
      Object.freeze({ offsetX: -0.44, offsetZ: 0.24, height: 0.34, crownRadius: 0.16, foliageHex: '#22c55e' }),
      Object.freeze({ offsetX: 0.46, offsetZ: 0.22, height: 0.38, crownRadius: 0.17, foliageHex: '#16a34a' }),
      Object.freeze({ offsetX: -0.32, offsetZ: -0.36, height: 0.32, crownRadius: 0.15, foliageHex: '#4ade80' }),
      Object.freeze({ offsetX: 0.36, offsetZ: -0.32, height: 0.36, crownRadius: 0.16, foliageHex: '#15803d' }),
      Object.freeze({ offsetX: 0.05, offsetZ: 0.48, height: 0.28, crownRadius: 0.14, foliageHex: '#34d399' }),
    ]),
  });
}

export const loadBioDomeInteriorState = (saveId?: string | null) =>
  loadDistrictState(BIO_DOME_INTERIOR_CONFIG, saveId);
export const saveBioDomeInteriorState = (
  saveId: string | null | undefined,
  state: BioDomeInteriorState,
) => saveDistrictState(BIO_DOME_INTERIOR_CONFIG, saveId, state);
export const constructBioDomeInterior = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(BIO_DOME_INTERIOR_CONFIG, saveId, nowMs);
export const setBioDomeInteriorMode = (
  saveId: string | null | undefined,
  mode: BioDomeInteriorMode,
  nowMs?: number,
) => setDistrictMode(BIO_DOME_INTERIOR_CONFIG, saveId, mode, nowMs);
export const maintainBioDomeInterior = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(BIO_DOME_INTERIOR_CONFIG, saveId, nowMs);
export const computeBioDomeInteriorSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: BioDomeInteriorState,
  activeDistrictCount: number,
  requiredPrereqCount = 26,
): BioDomeInteriorSnapshot =>
  computeDistrictSnapshot(
    BIO_DOME_INTERIOR_CONFIG,
    save,
    state,
    activeDistrictCount,
    requiredPrereqCount,
  );
