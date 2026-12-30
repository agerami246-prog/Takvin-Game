/**
 * @file quantumReactorMesh.ts
 * @description Roadmap 4 — Wave 5, Phase 22/50 (Global Phase 152/200):
 * Quantum Energy Reactor («کورهٔ آذر کوانتومی») with glowing azure core,
 * 3 counter-rotating energy rings, and 4 power transfer conduits.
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

export type QuantumReactorMode = 'steady_flux' | 'overdrive_pulse' | 'cool_containment';

export interface QuantumReactorSpec {
  readonly centerX: number;
  readonly centerZ: number;
  readonly baseY: number;
  readonly coreRadius: number;
  readonly ringRadii: readonly [number, number, number];
  readonly conduitCount: number;
  readonly coreHex: string;
  readonly ringHex: string;
}

export const QUANTUM_REACTOR_STORAGE_PREFIX = 'takvin_sky_island_quantum_reactor_v1_';

export const QUANTUM_REACTOR_CONFIG: SkyIslandDistrictConfig<QuantumReactorMode> = Object.freeze({
  phaseNumber: 22,
  globalPhaseNumber: 152,
  waveNumber: 5,
  districtId: 'quantum_reactor',
  storagePrefix: QUANTUM_REACTOR_STORAGE_PREFIX,
  titleFa: 'کورهٔ آذر کوانتومی',
  subtitleFa: 'هسته آبی درخشان، حلقه‌های انرژی چرخان و لوله‌های انتقال توان با افکت نوسان نور',
  loreSummaryFa:
    'آذرِ مهارشده در قلب سه حلقه مغناطیسی می‌تپد و نبض انرژی کل جزیره شناور را یکنواخت نگه می‌دارد.',
  defaultMode: 'steady_flux',
  modeOrder: Object.freeze(['steady_flux', 'overdrive_pulse', 'cool_containment'] as const),
  presets: Object.freeze({
    steady_flux: {
      id: 'steady_flux',
      titleFa: 'شارش پایدار',
      shortLabelFa: 'پایدار',
      loreNoteFa: 'تولید یکنواخت توان برای کارگاه‌ها و گنبد زیستگاه.',
      tradeBonusRatio: 0.05,
      energyBonusRatio: 0.16,
      wisdomBonusRatio: 0.08,
      resilienceBonusRatio: 0.05,
      wearPerTick: 1.0,
    },
    overdrive_pulse: {
      id: 'overdrive_pulse',
      titleFa: 'تپش بیش‌بار',
      shortLabelFa: 'بیش‌بار',
      loreNoteFa: 'افزایش شدت حلقه‌ها برای شارژ سریع سپر سیاره‌ای و سکوی پرتاب.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.21,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.03,
      wearPerTick: 1.4,
    },
    cool_containment: {
      id: 'cool_containment',
      titleFa: 'مهار خنک',
      shortLabelFa: 'خنک',
      loreNoteFa: 'کاهش دمای حلقه‌های انرژی برای بیشینه دوام و ایمنی.',
      tradeBonusRatio: 0.04,
      energyBonusRatio: 0.12,
      wisdomBonusRatio: 0.06,
      resilienceBonusRatio: 0.1,
      wearPerTick: 0.6,
    },
  }),
  buildCost: Object.freeze({ gold: 1120, energy: 560, manaStones: 11 }),
  maintenanceCost: Object.freeze({ gold: 165, energy: 90, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.055,
});

export type QuantumReactorState = SkyIslandDistrictState<QuantumReactorMode>;
export type QuantumReactorSnapshot = SkyIslandDistrictSnapshot<QuantumReactorMode>;

export function computeQuantumReactorSpec(): QuantumReactorSpec {
  return Object.freeze({
    centerX: -3.7,
    centerZ: -1.1,
    baseY: 0.05,
    coreRadius: 0.34,
    ringRadii: Object.freeze([0.52, 0.64, 0.76] as const),
    conduitCount: 4,
    coreHex: '#38bdf8',
    ringHex: '#7dd3fc',
  });
}

export function getQuantumCorePulse(elapsedSec: number, prefersReducedMotion: boolean): number {
  if (prefersReducedMotion || !Number.isFinite(elapsedSec)) return 1;
  return 1 + Math.sin(elapsedSec * 2.6) * 0.075;
}

export const loadQuantumReactorState = (saveId?: string | null) =>
  loadDistrictState(QUANTUM_REACTOR_CONFIG, saveId);
export const saveQuantumReactorState = (
  saveId: string | null | undefined,
  state: QuantumReactorState,
) => saveDistrictState(QUANTUM_REACTOR_CONFIG, saveId, state);
export const constructQuantumReactor = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(QUANTUM_REACTOR_CONFIG, saveId, nowMs);
export const setQuantumReactorMode = (
  saveId: string | null | undefined,
  mode: QuantumReactorMode,
  nowMs?: number,
) => setDistrictMode(QUANTUM_REACTOR_CONFIG, saveId, mode, nowMs);
export const maintainQuantumReactor = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(QUANTUM_REACTOR_CONFIG, saveId, nowMs);
export const computeQuantumReactorSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: QuantumReactorState,
  activeDistrictCount: number,
  requiredPrereqCount = 21,
): QuantumReactorSnapshot =>
  computeDistrictSnapshot(
    QUANTUM_REACTOR_CONFIG,
    save,
    state,
    activeDistrictCount,
    requiredPrereqCount,
  );
