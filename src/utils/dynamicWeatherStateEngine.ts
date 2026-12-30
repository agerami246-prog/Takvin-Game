/**
 * Takvin: Architect of Planets — Wave 7B Dynamic Weather State Machine
 *
 * Pure, deterministic, Zero-Allocation weather state machine connected to all
 * 33 Köppen-Geiger + extraterrestrial climates and `takvinAiSensoryBridge`.
 *
 * Engineering guarantees:
 * - Zero side effects on import, zero mandatory `window`/`document`/`WebGL` deps.
 * - Zero per-frame heap allocations inside `stepDynamicWeatherInPlace`.
 * - Strict `Number.isFinite` clamping on all inputs and outputs (`NaN`/`Infinity`/`< 0` safe).
 * - Smooth 2.5s transitions across 6 modes (`clear`, `rain`, `storm_lightning`,
 *   `snow`, `sandstorm`, `aurora_borealis`).
 * - Hard safety & accessibility locks: `lightningFlashIntensity === 0` in
 *   `prefersReducedMotion`, `low`/`Auto-Lite`, `Lv.1`, `isModalOverlayOpen`,
 *   `isHellModeActive`, and `isUnderwater`.
 */

import type { KoppenClimateCode } from './takvinAi/koppenClimateEngine';
import type { GraphicsQuality } from './graphicsProfile';

export type DynamicWeatherMode =
  | 'clear'
  | 'rain'
  | 'storm_lightning'
  | 'snow'
  | 'sandstorm'
  | 'aurora_borealis';

export const DYNAMIC_WEATHER_MODES: readonly DynamicWeatherMode[] = Object.freeze([
  'clear',
  'rain',
  'storm_lightning',
  'snow',
  'sandstorm',
  'aurora_borealis',
]);

export const WEATHER_TRANSITION_DURATION_SEC = 2.5 as const;

export const WEATHER_PARTICLE_CAP_HIGH = 320 as const;
export const WEATHER_PARTICLE_CAP_MEDIUM = 170 as const;
export const WEATHER_PARTICLE_CAP_LOW = 70 as const;

export const AURORA_NIGHT_THRESHOLD = 0.45 as const;
export const DESERT_SANDSTORM_WIND_THRESHOLD = 0.55 as const;
export const MAX_WEATHER_FOG_BOOST = 0.45 as const;
export const MAX_LIGHTNING_FLASH_INTENSITY = 0.55 as const;

/**
 * Exact 0..32 lookup table aligned 1:1 with `KOPPEN_CLIMATE_CODES` in
 * `src/utils/takvinAi/koppenClimateEngine.ts` (keeps Planet3D chunk isolated).
 */
export const KOPPEN_CLIMATE_ID_TO_CODE: readonly KoppenClimateCode[] = Object.freeze([
  'Af',
  'Am',
  'Aw',
  'BWh',
  'BWk',
  'BSh',
  'BSk',
  'Csa',
  'Csb',
  'Csc',
  'Cwa',
  'Cwb',
  'Cwc',
  'Cfa',
  'Cfb',
  'Cfc',
  'Dsa',
  'Dsb',
  'Dsc',
  'Dsd',
  'Dwa',
  'Dwb',
  'Dwc',
  'Dwd',
  'Dfa',
  'Dfb',
  'Dfc',
  'Dfd',
  'ET',
  'EF',
  'X_MAGMA',
  'X_VOID_ICE',
  'X_ORIGIN_CRYSTAL',
]);

const COLD_AURORA_CLIMATE_CODES = new Set<string>([
  'ET',
  'EF',
  'Dfc',
  'Dfd',
  'Dwc',
  'Dwd',
  'Dsc',
  'Dsd',
  'X_VOID_ICE',
]);

const ARID_SANDSTORM_CLIMATE_CODES = new Set<string>(['BWh', 'BSh', 'BWk']);

const HUMID_RAIN_CLIMATE_CODES = new Set<string>(['Af', 'Am', 'Cfb', 'Cfa']);

const SECONDARY_SNOW_CLIMATE_CODES = new Set<string>(['Dsa', 'Dsb', 'Dfb', 'Dwb']);

const VALID_CLIMATE_CODE_SET = new Set<string>(KOPPEN_CLIMATE_ID_TO_CODE);

export interface WeatherModeResolutionInput {
  readonly climateCode?: string | null;
  readonly dominantClimateId?: number | null;
  readonly nightIntensity?: number;
  readonly windGain?: number;
  readonly precipIntensity?: number;
  readonly humidity?: number;
  readonly precipType?: string | null;
  readonly tensionLevel?: number;
  readonly stormPressure?: number;
  readonly mainHouseLevel?: number;
  readonly isHellModeActive?: boolean;
  readonly isUnderwater?: boolean;
  readonly isOrbitalSpace?: boolean;
}

export interface DynamicWeatherStepInput {
  climateCode?: string | null;
  dominantClimateId?: number | null;
  nightIntensity?: number;
  windGain?: number;
  precipIntensity?: number;
  humidity?: number;
  precipType?: string | null;
  tensionLevel?: number;
  stormPressure?: number;
  mainHouseLevel?: number;
  isHellModeActive?: boolean;
  isUnderwater?: boolean;
  isOrbitalSpace?: boolean;
  dtSeconds: number;
  graphicsQuality?: GraphicsQuality | string | null;
  isAutoLite?: boolean;
  prefersReducedMotion?: boolean;
  isModalOverlayOpen?: boolean;
}

export interface MutableDynamicWeatherState {
  targetMode: DynamicWeatherMode;
  resolvedClimateCode: KoppenClimateCode;
  rainWeight: number;
  stormWeight: number;
  snowWeight: number;
  sandstormWeight: number;
  auroraWeight: number;
  fogBoost: number;
  lightningFlashIntensity: number;
  lightningTimerSec: number;
  animTime: number;
  auroraTime: number;
  particleCap: number;
  activeParticleCount: number;
  auroraEnabled: boolean;
  isSuppressed: boolean;
}

export function clampFiniteWeather(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function resolveClimateCodeFromInput(
  climateCode?: string | null,
  dominantClimateId?: number | null,
): KoppenClimateCode {
  if (typeof climateCode === 'string' && VALID_CLIMATE_CODE_SET.has(climateCode)) {
    return climateCode as KoppenClimateCode;
  }
  if (typeof dominantClimateId === 'number' && Number.isFinite(dominantClimateId)) {
    const idx = Math.floor(dominantClimateId);
    if (idx >= 0 && idx < KOPPEN_CLIMATE_ID_TO_CODE.length) {
      return KOPPEN_CLIMATE_ID_TO_CODE[idx];
    }
  }
  return 'Csa';
}

export function resolveWeatherParticleCap(
  graphicsQuality?: GraphicsQuality | string | null,
  isAutoLite?: boolean,
): number {
  if (isAutoLite === true || graphicsQuality === 'low') {
    return WEATHER_PARTICLE_CAP_LOW;
  }
  if (graphicsQuality === 'medium') {
    return WEATHER_PARTICLE_CAP_MEDIUM;
  }
  if (graphicsQuality === 'high') {
    return WEATHER_PARTICLE_CAP_HIGH;
  }
  return WEATHER_PARTICLE_CAP_MEDIUM;
}

/**
 * Normalizes `takvinAiSensoryBridge`'s `windGain` (`0..0.065`) into `[0..1]`.
 */
export function normalizeSensoryWindToWeatherGain(
  sensoryWindGain: unknown,
  maxSensoryWindGain: number = 0.065,
): number {
  const safeMax = clampFiniteWeather(maxSensoryWindGain, 0.001, 1, 0.065);
  const safeRaw = clampFiniteWeather(sensoryWindGain, 0, safeMax * 2, 0);
  return clampFiniteWeather(safeRaw / safeMax, 0, 1, 0);
}

/**
 * Deterministically maps any of the 33 Köppen-Geiger + extraterrestrial climates
 * and live sensory/time signals into one of the 6 weather modes.
 */
export function resolveTargetWeatherMode(
  input: WeatherModeResolutionInput | null | undefined,
): DynamicWeatherMode {
  if (!input || typeof input !== 'object') {
    return 'clear';
  }

  if (input.isHellModeActive === true || input.isUnderwater === true || input.isOrbitalSpace === true) {
    return 'clear';
  }

  const code = resolveClimateCodeFromInput(input.climateCode, input.dominantClimateId);
  const nightIntensity = clampFiniteWeather(input.nightIntensity, 0, 1, 0);
  const windGain = clampFiniteWeather(input.windGain, 0, 1, 0);
  const precipIntensity = clampFiniteWeather(input.precipIntensity, 0, 1, 0);
  const humidity = clampFiniteWeather(input.humidity, 0, 1, 0);
  const tensionLevel = clampFiniteWeather(input.tensionLevel, 0, 1, 0);
  const stormPressure = clampFiniteWeather(input.stormPressure, 0, 1, 0);
  const mainHouseLevel = Math.max(1, Math.floor(clampFiniteWeather(input.mainHouseLevel, 1, 100, 2)));

  // 1. Cold & Polar climates -> Snow by day, Aurora Borealis on clear/cold nights
  if (COLD_AURORA_CLIMATE_CODES.has(code)) {
    if (nightIntensity > AURORA_NIGHT_THRESHOLD) {
      return 'aurora_borealis';
    }
    return 'snow';
  }

  // 2. Arid & Desert climates -> Sandstorm under high wind
  if (ARID_SANDSTORM_CLIMATE_CODES.has(code)) {
    if (windGain > DESERT_SANDSTORM_WIND_THRESHOLD) {
      return 'sandstorm';
    }
    return 'clear';
  }

  // Extraterrestrial magma/crystal climates stay clear of standard precipitation here
  if (code === 'X_MAGMA' || code === 'X_ORIGIN_CRYSTAL') {
    return 'clear';
  }

  const moistureSignal = Math.max(precipIntensity, humidity);
  const stormSignal = Math.max(tensionLevel, stormPressure);

  // 3. Humid / Tropical / Oceanic climates -> Rain or Storm Lightning (Lv.2+)
  if (HUMID_RAIN_CLIMATE_CODES.has(code)) {
    const isHighStorm =
      stormSignal >= 0.62 || (moistureSignal >= 0.78 && stormSignal >= 0.48);
    if (isHighStorm && mainHouseLevel >= 2) {
      return 'storm_lightning';
    }
    if (
      moistureSignal >= 0.25 ||
      (input.precipType === 'rain' && precipIntensity >= 0.15)
    ) {
      return 'rain';
    }
    return 'clear';
  }

  // 4. Secondary snowy continental climates
  if (SECONDARY_SNOW_CLIMATE_CODES.has(code)) {
    if (input.precipType === 'snow' && precipIntensity >= 0.2) {
      return 'snow';
    }
  }

  // 5. Remaining temperate / steppe / continental climates under strong rain
  if (precipIntensity >= 0.35 || humidity >= 0.55) {
    if (stormSignal >= 0.68 && mainHouseLevel >= 2) {
      return 'storm_lightning';
    }
    return 'rain';
  }

  return 'clear';
}

function moveToward(current: number, target: number, maxDelta: number): number {
  const safeCurrent = Number.isFinite(current) ? current : 0;
  if (maxDelta <= 0) return safeCurrent;
  const diff = target - safeCurrent;
  if (Math.abs(diff) <= maxDelta) return target;
  return safeCurrent + Math.sign(diff) * maxDelta;
}

/**
 * Computes a gentle, deterministic lightning flash envelope without strobe flicker.
 * Guaranteed 0 unless storm lighting is explicitly safe & active.
 */
function evaluateGentleLightningPulse(timerSec: number, stormWeight: number): number {
  if (stormWeight <= 0.25 || !Number.isFinite(timerSec)) {
    return 0;
  }
  const cyclePeriod = 7.4;
  const phase = ((timerSec % cyclePeriod) + cyclePeriod) % cyclePeriod;

  // Primary soft flash around t = 0.08s, gentle secondary flicker around t = 0.25s
  let envelope = 0;
  if (phase >= 0.0 && phase <= 0.42) {
    const p1 = Math.exp(-Math.pow((phase - 0.08) / 0.045, 2));
    const p2 = 0.62 * Math.exp(-Math.pow((phase - 0.25) / 0.055, 2));
    envelope = Math.min(1, p1 + p2);
  }

  return clampFiniteWeather(
    envelope * stormWeight * 0.48,
    0,
    MAX_LIGHTNING_FLASH_INTENSITY,
    0,
  );
}

/**
 * Allocates the mutable dynamic weather state struct once outside `useFrame`.
 */
export function createDynamicWeatherState(): MutableDynamicWeatherState {
  return {
    targetMode: 'clear',
    resolvedClimateCode: 'Csa',
    rainWeight: 0,
    stormWeight: 0,
    snowWeight: 0,
    sandstormWeight: 0,
    auroraWeight: 0,
    fogBoost: 0,
    lightningFlashIntensity: 0,
    lightningTimerSec: 0,
    animTime: 0,
    auroraTime: 0,
    particleCap: WEATHER_PARTICLE_CAP_MEDIUM,
    activeParticleCount: 0,
    auroraEnabled: false,
    isSuppressed: false,
  };
}

/**
 * Zero-Allocation per-frame state update.
 * Mutates `out` in-place with smooth 2.5s transitions and strict safety clamps.
 */
export function stepDynamicWeatherInPlace(
  input: DynamicWeatherStepInput | null | undefined,
  out: MutableDynamicWeatherState,
): MutableDynamicWeatherState {
  if (!input || typeof input !== 'object') {
    out.lightningFlashIntensity = 0;
    out.activeParticleCount = 0;
    out.auroraEnabled = false;
    out.isSuppressed = true;
    return out;
  }

  const rawDt = input.dtSeconds;
  const safeDt =
    typeof rawDt === 'number' && Number.isFinite(rawDt) && rawDt > 0 ? rawDt : 0;

  const isLowSafe = input.isAutoLite === true || input.graphicsQuality === 'low';
  const prefersReducedMotion = input.prefersReducedMotion === true;
  const isModalOverlayOpen = input.isModalOverlayOpen === true;
  const isHellMode = input.isHellModeActive === true;
  const isUnderwater = input.isUnderwater === true;
  const isOrbitalSpace = input.isOrbitalSpace === true;
  const mainHouseLevel = Math.max(
    1,
    Math.floor(clampFiniteWeather(input.mainHouseLevel, 1, 100, 2)),
  );

  const particleCap = resolveWeatherParticleCap(input.graphicsQuality, input.isAutoLite);
  out.particleCap = particleCap;
  out.resolvedClimateCode = resolveClimateCodeFromInput(
    input.climateCode,
    input.dominantClimateId,
  );

  // Hard pause when modal overlay is open
  if (isModalOverlayOpen) {
    out.isSuppressed = true;
    out.lightningFlashIntensity = 0;
    out.activeParticleCount = 0;
    out.auroraEnabled = false;
    return out;
  }

  // Hard hide in Hell mode, Underwater, or Orbital Space
  if (isHellMode || isUnderwater || isOrbitalSpace) {
    out.targetMode = 'clear';
    out.rainWeight = 0;
    out.stormWeight = 0;
    out.snowWeight = 0;
    out.sandstormWeight = 0;
    out.auroraWeight = 0;
    out.fogBoost = 0;
    out.lightningFlashIntensity = 0;
    out.activeParticleCount = 0;
    out.auroraEnabled = false;
    out.isSuppressed = true;
    return out;
  }

  out.isSuppressed = false;
  const targetMode = resolveTargetWeatherMode(input);
  out.targetMode = targetMode;

  const targetRain = targetMode === 'rain' || targetMode === 'storm_lightning' ? 1 : 0;
  const targetStorm = targetMode === 'storm_lightning' ? 1 : 0;
  const targetSnow = targetMode === 'snow' ? 1 : 0;
  const targetSand = targetMode === 'sandstorm' ? 1 : 0;
  const targetAurora = targetMode === 'aurora_borealis' ? 1 : 0;

  const transitionStep = Math.min(1, safeDt / WEATHER_TRANSITION_DURATION_SEC);

  out.rainWeight = clampFiniteWeather(
    moveToward(out.rainWeight, targetRain, transitionStep),
    0,
    1,
    0,
  );
  out.stormWeight = clampFiniteWeather(
    moveToward(out.stormWeight, targetStorm, transitionStep),
    0,
    1,
    0,
  );
  out.snowWeight = clampFiniteWeather(
    moveToward(out.snowWeight, targetSnow, transitionStep),
    0,
    1,
    0,
  );
  out.sandstormWeight = clampFiniteWeather(
    moveToward(out.sandstormWeight, targetSand, transitionStep),
    0,
    1,
    0,
  );
  out.auroraWeight = clampFiniteWeather(
    moveToward(out.auroraWeight, targetAurora, transitionStep),
    0,
    1,
    0,
  );

  // Calm visual guard at Lv.1: suppress intense storm weight & storm fog spike
  if (mainHouseLevel <= 1) {
    out.stormWeight = 0;
  }

  out.fogBoost = clampFiniteWeather(
    out.rainWeight * 0.22 +
      out.stormWeight * 0.16 +
      out.snowWeight * 0.18 +
      out.sandstormWeight * 0.34,
    0,
    MAX_WEATHER_FOG_BOOST,
    0,
  );

  const precipWeight = clampFiniteWeather(
    out.rainWeight + out.snowWeight + out.sandstormWeight,
    0,
    1,
    0,
  );

  // Precipitation animation & particle count
  if (prefersReducedMotion || precipWeight <= 0.01) {
    out.activeParticleCount = 0;
  } else {
    out.animTime += Math.min(safeDt, 0.25);
    const desired = Math.round(particleCap * (0.25 + 0.75 * precipWeight));
    out.activeParticleCount = Math.max(12, Math.min(particleCap, desired));
  }

  // Aurora Borealis ribbon gating (disabled in low / Auto-Lite; wave frozen in reduced motion)
  const auroraAllowed = !isLowSafe && out.auroraWeight > 0.02;
  out.auroraEnabled = auroraAllowed;
  if (auroraAllowed && !prefersReducedMotion) {
    out.auroraTime += Math.min(safeDt, 0.25);
  }

  // Safe deterministic lightning pulse (strictly 0 in reducedMotion, low/Auto-Lite, Lv.1)
  const lightningAllowed =
    !prefersReducedMotion &&
    !isLowSafe &&
    mainHouseLevel >= 2 &&
    out.stormWeight > 0.25;

  if (!lightningAllowed) {
    out.lightningFlashIntensity = 0;
  } else {
    out.lightningTimerSec += Math.min(safeDt, 0.25);
    out.lightningFlashIntensity = evaluateGentleLightningPulse(
      out.lightningTimerSec,
      out.stormWeight,
    );
  }

  return out;
}
