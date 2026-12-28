/**
 * @file rocketLaunchSequence.ts
 * @description Roadmap 4 — Wave 6, Phase 30/50 (Global Phase 160/200, Wave 6 Finale):
 * Rocket Launch & Return Sequence («مراسم پرتاب و بازگشت سفینه»)
 * featuring a deterministic, reload-safe state machine (`idle | countdown | ascending | orbital_return`),
 * Zero-Allocation trajectory & plume writers, and thermal/reduced-motion scaling.
 */

import type { GraphicsQualityMode } from '../../types/game';
import type { ThermalPresetId } from '../thermalPerformanceEngine';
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

export type RocketLaunchMode = 'ceremonial_cycle' | 'rapid_ascent' | 'quiet_glide';
export type RocketLaunchPhase = 'idle' | 'countdown' | 'ascending' | 'orbital_return';

export interface RocketLaunchFrameBuffer {
  phase: RocketLaunchPhase;
  altitudeOffset: number;
  tiltZ: number;
  plumeIntensity: number;
  shakeOffsetX: number;
}

export const ROCKET_LAUNCH_STORAGE_PREFIX = 'takvin_sky_island_rocket_launch_v1_';
export const ROCKET_LAUNCH_CYCLE_SECONDS = 18;
export const ROCKET_EXHAUST_MAX_PARTICLES = 48;

export const ROCKET_LAUNCH_CONFIG: SkyIslandDistrictConfig<RocketLaunchMode> = Object.freeze({
  phaseNumber: 30,
  globalPhaseNumber: 160,
  waveNumber: 6,
  districtId: 'rocket_launch_sequence',
  storagePrefix: ROCKET_LAUNCH_STORAGE_PREFIX,
  titleFa: 'مراسم پرتاب و بازگشت سفینه',
  subtitleFa: 'افکت روشن شدن موتورها، ابر دود سبک و صعود سینمایی سفینه هنگام اعزام مأموریت کهکشانی',
  loreSummaryFa:
    'با شمارش معکوس بندرگاه، شعلهٔ زرین بر سکو می‌درخشد و شهابِ ازل در میان ابرهای سبک به سوی ستارگان اوج می‌گیرد.',
  defaultMode: 'ceremonial_cycle',
  modeOrder: Object.freeze(['ceremonial_cycle', 'rapid_ascent', 'quiet_glide'] as const),
  presets: Object.freeze({
    ceremonial_cycle: {
      id: 'ceremonial_cycle',
      titleFa: 'پرتاب باشکوه',
      shortLabelFa: 'باشکوه',
      loreNoteFa: 'چرخه کامل شمارش معکوس، صعود آرام و فرود دقیق روی سکو.',
      tradeBonusRatio: 0.16,
      energyBonusRatio: 0.1,
      wisdomBonusRatio: 0.16,
      resilienceBonusRatio: 0.1,
      wearPerTick: 1.0,
    },
    rapid_ascent: {
      id: 'rapid_ascent',
      titleFa: 'صعود شتابان',
      shortLabelFa: 'شتابان',
      loreNoteFa: 'اعزام سریع‌تر مأموریت‌های کهکشانی با پاداش تجاری بیشتر.',
      tradeBonusRatio: 0.22,
      energyBonusRatio: 0.12,
      wisdomBonusRatio: 0.14,
      resilienceBonusRatio: 0.07,
      wearPerTick: 1.3,
    },
    quiet_glide: {
      id: 'quiet_glide',
      titleFa: 'پرواز آرام کم‌دود',
      shortLabelFa: 'آرام',
      loreNoteFa: 'صعود نرم و کم‌مصرف با حداقل ذرات و فشار گرافیکی.',
      tradeBonusRatio: 0.12,
      energyBonusRatio: 0.12,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.14,
      wearPerTick: 0.55,
    },
  }),
  buildCost: Object.freeze({ gold: 1880, energy: 940, manaStones: 18 }),
  maintenanceCost: Object.freeze({ gold: 250, energy: 125, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.07,
});

export type RocketLaunchState = SkyIslandDistrictState<RocketLaunchMode>;
export type RocketLaunchSnapshot = SkyIslandDistrictSnapshot<RocketLaunchMode>;

export function getRocketExhaustParticleCount(
  quality: GraphicsQualityMode | undefined,
  thermalPresetId?: ThermalPresetId,
  prefersReducedMotion = false,
): number {
  if (prefersReducedMotion || thermalPresetId === 'ultra_cool') return 0;
  if (quality === 'medium' && thermalPresetId === 'balanced') return 18;
  if (quality === 'medium') return 28;
  return ROCKET_EXHAUST_MAX_PARTICLES;
}

export function createRocketLaunchFrameBuffer(): RocketLaunchFrameBuffer {
  return {
    phase: 'idle',
    altitudeOffset: 0,
    tiltZ: 0,
    plumeIntensity: 0,
    shakeOffsetX: 0,
  };
}

/**
 * Strict Zero-Allocation, deterministic reload-safe launch trajectory writer for `useFrame`.
 */
export function fillRocketLaunchFrameInto(
  out: RocketLaunchFrameBuffer,
  elapsedSec: number,
  mode: RocketLaunchMode,
  prefersReducedMotion: boolean,
): RocketLaunchFrameBuffer {
  if (prefersReducedMotion || !Number.isFinite(elapsedSec)) {
    out.phase = 'idle';
    out.altitudeOffset = 0;
    out.tiltZ = 0;
    out.plumeIntensity = 0;
    out.shakeOffsetX = 0;
    return out;
  }

  const speedMult = mode === 'rapid_ascent' ? 1.35 : mode === 'quiet_glide' ? 0.85 : 1;
  const cyclePos = ((elapsedSec * speedMult) % ROCKET_LAUNCH_CYCLE_SECONDS + ROCKET_LAUNCH_CYCLE_SECONDS) % ROCKET_LAUNCH_CYCLE_SECONDS;

  if (cyclePos < 4) {
    out.phase = 'idle';
    out.altitudeOffset = 0;
    out.tiltZ = 0;
    out.plumeIntensity = 0.08;
    out.shakeOffsetX = 0;
  } else if (cyclePos < 6.5) {
    const t = (cyclePos - 4) / 2.5;
    out.phase = 'countdown';
    out.altitudeOffset = 0;
    out.tiltZ = 0;
    out.plumeIntensity = 0.25 + t * 0.75;
    out.shakeOffsetX = Math.sin(elapsedSec * 42) * 0.015 * t;
  } else if (cyclePos < 12.5) {
    const t = (cyclePos - 6.5) / 6;
    const ease = t * t;
    out.phase = 'ascending';
    out.altitudeOffset = ease * 7.5;
    out.tiltZ = -0.08 * t;
    out.plumeIntensity = 1 - t * 0.25;
    out.shakeOffsetX = 0;
  } else {
    const t = (cyclePos - 12.5) / 5.5;
    const desc = (1 - t) * (1 - t);
    out.phase = 'orbital_return';
    out.altitudeOffset = desc * 7.5;
    out.tiltZ = 0.05 * (1 - t);
    out.plumeIntensity = 0.35 + (1 - t) * 0.45;
    out.shakeOffsetX = 0;
  }

  return out;
}

export const loadRocketLaunchState = (saveId?: string | null) =>
  loadDistrictState(ROCKET_LAUNCH_CONFIG, saveId);
export const saveRocketLaunchState = (
  saveId: string | null | undefined,
  state: RocketLaunchState,
) => saveDistrictState(ROCKET_LAUNCH_CONFIG, saveId, state);
export const constructRocketLaunch = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(ROCKET_LAUNCH_CONFIG, saveId, nowMs);
export const setRocketLaunchMode = (
  saveId: string | null | undefined,
  mode: RocketLaunchMode,
  nowMs?: number,
) => setDistrictMode(ROCKET_LAUNCH_CONFIG, saveId, mode, nowMs);
export const maintainRocketLaunch = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(ROCKET_LAUNCH_CONFIG, saveId, nowMs);
export const computeRocketLaunchSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: RocketLaunchState,
  activeDistrictCount: number,
  requiredPrereqCount = 29,
): RocketLaunchSnapshot =>
  computeDistrictSnapshot(
    ROCKET_LAUNCH_CONFIG,
    save,
    state,
    activeDistrictCount,
    requiredPrereqCount,
  );
