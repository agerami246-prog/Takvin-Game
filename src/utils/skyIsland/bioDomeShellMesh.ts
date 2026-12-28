/**
 * @file bioDomeShellMesh.ts
 * @description Roadmap 4 — Wave 6, Phase 26/50 (Global Phase 156/200):
 * Geodesic Bio-Dome Glass Shell («گنبد بلورین زیستگاه»)
 * using `depthWrite: false` and `renderOrder: 12` (> interior `10`) to prevent
 * mobile WebGL alpha-sorting glitches.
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

export type BioDomeShellMode = 'crystal_canopy' | 'solar_tint' | 'mist_conservatory';

export interface BioDomeShellSpec {
  readonly centerX: number;
  readonly centerZ: number;
  readonly baseY: number;
  readonly radius: number;
  readonly detailLevel: number;
  readonly glassOpacity: number;
  readonly renderOrder: number;
  readonly depthWrite: false;
  readonly frameHex: string;
  readonly glassHex: string;
}

export const BIO_DOME_SHELL_STORAGE_PREFIX = 'takvin_sky_island_biodome_shell_v1_';

export const BIO_DOME_SHELL_CONFIG: SkyIslandDistrictConfig<BioDomeShellMode> = Object.freeze({
  phaseNumber: 26,
  globalPhaseNumber: 156,
  waveNumber: 6,
  districtId: 'bio_dome_shell',
  storagePrefix: BIO_DOME_SHELL_STORAGE_PREFIX,
  titleFa: 'گنبد بلورین زیستگاه',
  subtitleFa: 'سازه ژئودزیک چندضلعی با قاب سفید و شیشه نیمه‌شفاف دارای بازتاب نرم آسمان',
  loreSummaryFa:
    'در قوس شمالی جزیره، بلورهای هم‌بافته سپهری آرام می‌سازند تا نسیم و نور آسمان بدون گزند در باغ درونی جاری شوند.',
  defaultMode: 'crystal_canopy',
  modeOrder: Object.freeze(['crystal_canopy', 'solar_tint', 'mist_conservatory'] as const),
  presets: Object.freeze({
    crystal_canopy: {
      id: 'crystal_canopy',
      titleFa: 'تاق بلورین شفاف',
      shortLabelFa: 'بلورین',
      loreNoteFa: 'شفافیت حداکثری برای نمایش باغ درونی و نور طبیعی.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.06,
      wisdomBonusRatio: 0.1,
      resilienceBonusRatio: 0.12,
      wearPerTick: 0.85,
    },
    solar_tint: {
      id: 'solar_tint',
      titleFa: 'شیشه فوتوولتائیک',
      shortLabelFa: 'خورشیدی',
      loreNoteFa: 'فیلتر فیروزه‌ای جاذب انرژی از بازتاب آسمان.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.14,
      wisdomBonusRatio: 0.08,
      resilienceBonusRatio: 0.1,
      wearPerTick: 1.0,
    },
    mist_conservatory: {
      id: 'mist_conservatory',
      titleFa: 'گلخانه مه‌آلود',
      shortLabelFa: 'گلخانه',
      loreNoteFa: 'حفظ رطوبت و پایداری اکوسیستم داخلی با حداقل استهلاک.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.16,
      wearPerTick: 0.55,
    },
  }),
  buildCost: Object.freeze({ gold: 1460, energy: 730, manaStones: 14 }),
  maintenanceCost: Object.freeze({ gold: 200, energy: 105, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.06,
});

export type BioDomeShellState = SkyIslandDistrictState<BioDomeShellMode>;
export type BioDomeShellSnapshot = SkyIslandDistrictSnapshot<BioDomeShellMode>;

export function computeBioDomeShellSpec(): BioDomeShellSpec {
  return Object.freeze({
    centerX: 0.2,
    centerZ: -4.15,
    baseY: 0.05,
    radius: 1.15,
    detailLevel: 1,
    glassOpacity: 0.34,
    renderOrder: 12,
    depthWrite: false,
    frameHex: '#f8fafc',
    glassHex: '#bae6fd',
  });
}

export const loadBioDomeShellState = (saveId?: string | null) =>
  loadDistrictState(BIO_DOME_SHELL_CONFIG, saveId);
export const saveBioDomeShellState = (
  saveId: string | null | undefined,
  state: BioDomeShellState,
) => saveDistrictState(BIO_DOME_SHELL_CONFIG, saveId, state);
export const constructBioDomeShell = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(BIO_DOME_SHELL_CONFIG, saveId, nowMs);
export const setBioDomeShellMode = (
  saveId: string | null | undefined,
  mode: BioDomeShellMode,
  nowMs?: number,
) => setDistrictMode(BIO_DOME_SHELL_CONFIG, saveId, mode, nowMs);
export const maintainBioDomeShell = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(BIO_DOME_SHELL_CONFIG, saveId, nowMs);
export const computeBioDomeShellSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: BioDomeShellState,
  activeDistrictCount: number,
  requiredPrereqCount = 25,
): BioDomeShellSnapshot =>
  computeDistrictSnapshot(
    BIO_DOME_SHELL_CONFIG,
    save,
    state,
    activeDistrictCount,
    requiredPrereqCount,
  );
