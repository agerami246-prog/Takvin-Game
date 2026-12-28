/**
 * TakvinGenesisAI — Pure Zero-Allocation Sensory Signal Bridge
 *
 * Maps `SensoryFeedbackSignal` (33 living Köppen-Geiger + extraterrestrial climates
 * & Nesyan tension emitted by `src/utils/takvinAi/`) into bounded, smoothed render
 * and WebAudio synthesis parameters.
 *
 * Engineering guarantees:
 * - Zero side effects on import, zero mandatory `window`/`document`/`WebGL`/`AudioContext`.
 * - Zero per-frame heap allocations inside `mapSensorySignalToRenderStateInto`.
 * - Strict `clampFinite` guards against `NaN` / `Infinity` / negative values.
 * - Hard readability cap: `atmosphereTintBlendWeight <= 0.22` (22%) at all times.
 * - Automatic precipitation suppression on `prefersReducedMotion`, `thermalTier === 'hot'`,
 *   `isModalOverlayOpen`, or calm Lv.1 start (`effectiveMainHouseLevel <= 1`).
 */

import type { PrecipType, SensoryFeedbackSignal, ThermalTier } from './takvinAi/types';

export const MAX_SENSORY_ATMOSPHERE_TINT_BLEND = 0.22 as const;
export const MAX_SENSORY_FOG_DENSITY = 0.55 as const;
export const MIN_SENSORY_FOG_NEAR_MUL = 0.82 as const;
export const MIN_SENSORY_FOG_FAR_MUL = 0.68 as const;
export const OBLIVION_PULSE_THRESHOLD = 0.35 as const;
export const MAX_SENSORY_WIND_GAIN = 0.065 as const;
export const MAX_SENSORY_PRECIP_GAIN = 0.075 as const;
export const MAX_SENSORY_OBLIVION_GAIN = 0.052 as const;
export const SENSORY_PRECIP_MAX_INSTANCES_COOL = 120 as const;
export const SENSORY_PRECIP_MAX_INSTANCES_WARM = 72 as const;

const DEFAULT_TINT_R = 168 / 255;
const DEFAULT_TINT_G = 213 / 255;
const DEFAULT_TINT_B = 229 / 255;
const DEFAULT_AMBIENCE_KEY = 'ambience_mediterranean_sun';
const DEFAULT_LERP_RATE = 2.6;

export interface RgbNormalized {
  r: number;
  g: number;
  b: number;
}

export interface SensoryBridgeOptions {
  /** Frame delta seconds; omit or pass `undefined` for immediate snap without smoothing. */
  dtSeconds?: number;
  /** Exponential smoothing speed in Hz (default 2.6). */
  lerpRate?: number;
  prefersReducedMotion?: boolean;
  thermalTier?: ThermalTier;
  isModalOverlayOpen?: boolean;
  effectiveMainHouseLevel?: number;
  isOrbitalSpace?: boolean;
  isHellMode?: boolean;
  isUnderwater?: boolean;
}

export interface MutableSensoryRenderState {
  hasSignal: boolean;
  dominantClimateId: number;
  tensionLevel: number;
  biomeShiftRatio: number;
  nesyanPresence: number;
  /** RGB in [0, 1] linear-friendly normalized range (parsed without allocating THREE.Color). */
  atmosphereTintR: number;
  atmosphereTintG: number;
  atmosphereTintB: number;
  /** Strictly clamped in [0, 0.22] so buildings & UI always stay crisp and readable. */
  atmosphereTintBlendWeight: number;
  /** Safe fog color tint target RGB in [0, 1]. */
  fogTintR: number;
  fogTintG: number;
  fogTintB: number;
  /** Smoothed normalized fog density clamped in [0, 0.55]. */
  fogDensity: number;
  /** Multiplier for `fog.near`, clamped in [0.82, 1.0] to preserve village center clarity. */
  fogNearMultiplier: number;
  /** Multiplier for `fog.far`, clamped in [0.68, 1.0] to preserve horizon readability. */
  fogFarMultiplier: number;
  precipType: PrecipType;
  precipIntensity: number;
  precipActive: boolean;
  precipParticleCount: number;
  /** Normalized precipitation color RGB in [0, 1]. */
  precipColorR: number;
  precipColorG: number;
  precipColorB: number;
  /** Lightweight WebAudio synthesis target parameters. */
  audioAmbienceKey: string;
  windGain: number;
  precipGain: number;
  oblivionPulseGain: number;
  oblivionPulseHz: number;
}

export function clampFinite(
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

function sanitizePrecipType(value: unknown): PrecipType {
  if (
    value === 'none' ||
    value === 'rain' ||
    value === 'snow' ||
    value === 'ash' ||
    value === 'ether'
  ) {
    return value;
  }
  return 'none';
}

function sanitizeThermalTier(value: unknown): ThermalTier {
  if (value === 'cool' || value === 'warm' || value === 'hot') {
    return value;
  }
  return 'warm';
}

function hexNibble(code: number): number {
  if (code >= 48 && code <= 57) return code - 48; // 0-9
  if (code >= 65 && code <= 70) return code - 55; // A-F
  if (code >= 97 && code <= 102) return code - 87; // a-f
  return -1;
}

/**
 * Zero-allocation hex color parser supporting `#RGB` and `#RRGGBB`.
 * Writes normalized [0, 1] RGB channels into `out` and falls back cleanly on malformed input.
 */
export function parseHexColorRgbInto(
  hex: unknown,
  out: RgbNormalized,
  fallbackR = DEFAULT_TINT_R,
  fallbackG = DEFAULT_TINT_G,
  fallbackB = DEFAULT_TINT_B,
): RgbNormalized {
  if (typeof hex !== 'string') {
    out.r = fallbackR;
    out.g = fallbackG;
    out.b = fallbackB;
    return out;
  }

  const start = hex.charCodeAt(0) === 35 ? 1 : 0; // '#'
  const len = hex.length - start;

  if (len === 3) {
    const r = hexNibble(hex.charCodeAt(start));
    const g = hexNibble(hex.charCodeAt(start + 1));
    const b = hexNibble(hex.charCodeAt(start + 2));
    if (r >= 0 && g >= 0 && b >= 0) {
      out.r = (r * 17) / 255;
      out.g = (g * 17) / 255;
      out.b = (b * 17) / 255;
      return out;
    }
  } else if (len === 6) {
    const r1 = hexNibble(hex.charCodeAt(start));
    const r2 = hexNibble(hex.charCodeAt(start + 1));
    const g1 = hexNibble(hex.charCodeAt(start + 2));
    const g2 = hexNibble(hex.charCodeAt(start + 3));
    const b1 = hexNibble(hex.charCodeAt(start + 4));
    const b2 = hexNibble(hex.charCodeAt(start + 5));
    if (r1 >= 0 && r2 >= 0 && g1 >= 0 && g2 >= 0 && b1 >= 0 && b2 >= 0) {
      out.r = (r1 * 16 + r2) / 255;
      out.g = (g1 * 16 + g2) / 255;
      out.b = (b1 * 16 + b2) / 255;
      return out;
    }
  }

  out.r = fallbackR;
  out.g = fallbackG;
  out.b = fallbackB;
  return out;
}

function writePrecipColorInto(precipType: PrecipType, out: MutableSensoryRenderState): void {
  switch (precipType) {
    case 'rain':
      out.precipColorR = 0.68;
      out.precipColorG = 0.85;
      out.precipColorB = 0.98;
      break;
    case 'snow':
      out.precipColorR = 0.94;
      out.precipColorG = 0.97;
      out.precipColorB = 1.0;
      break;
    case 'ash':
      out.precipColorR = 0.95;
      out.precipColorG = 0.56;
      out.precipColorB = 0.34;
      break;
    case 'ether':
      out.precipColorR = 0.36;
      out.precipColorG = 0.93;
      out.precipColorB = 0.88;
      break;
    default:
      out.precipColorR = 1.0;
      out.precipColorG = 1.0;
      out.precipColorB = 1.0;
      break;
  }
}

function smoothToward(current: number, target: number, alpha: number): number {
  const safeCurrent = Number.isFinite(current) ? current : target;
  return safeCurrent + (target - safeCurrent) * alpha;
}

// Module-level scratch RGB struct so parsing inside mapSensorySignalToRenderStateInto never allocates.
const _parsedTintRgb: RgbNormalized = {
  r: DEFAULT_TINT_R,
  g: DEFAULT_TINT_G,
  b: DEFAULT_TINT_B,
};

/**
 * Allocates a reusable sensory render state struct once (outside `useFrame`).
 */
export function createSensoryRenderState(): MutableSensoryRenderState {
  return {
    hasSignal: false,
    dominantClimateId: 7, // Csa default
    tensionLevel: 0,
    biomeShiftRatio: 0,
    nesyanPresence: 0,
    atmosphereTintR: DEFAULT_TINT_R,
    atmosphereTintG: DEFAULT_TINT_G,
    atmosphereTintB: DEFAULT_TINT_B,
    atmosphereTintBlendWeight: 0,
    fogTintR: DEFAULT_TINT_R,
    fogTintG: DEFAULT_TINT_G,
    fogTintB: DEFAULT_TINT_B,
    fogDensity: 0,
    fogNearMultiplier: 1,
    fogFarMultiplier: 1,
    precipType: 'none',
    precipIntensity: 0,
    precipActive: false,
    precipParticleCount: 0,
    precipColorR: 1,
    precipColorG: 1,
    precipColorB: 1,
    audioAmbienceKey: DEFAULT_AMBIENCE_KEY,
    windGain: 0,
    precipGain: 0,
    oblivionPulseGain: 0,
    oblivionPulseHz: 46,
  };
}

/**
 * Zero-allocation mapping from `SensoryFeedbackSignal` into smoothed lighting, fog,
 * single-draw-call precipitation, and WebAudio synthesis targets.
 * Mutates and returns `out` directly without creating any heap objects.
 */
export function mapSensorySignalToRenderStateInto(
  signal: SensoryFeedbackSignal | null | undefined,
  options: SensoryBridgeOptions | null | undefined,
  out: MutableSensoryRenderState,
): MutableSensoryRenderState {
  const prefersReducedMotion = Boolean(options?.prefersReducedMotion);
  const thermalTier = sanitizeThermalTier(options?.thermalTier);
  const isModalOverlayOpen = Boolean(options?.isModalOverlayOpen);
  const effectiveMainHouseLevel = clampFinite(
    options?.effectiveMainHouseLevel,
    1,
    100,
    2,
  );
  const isOrbitalSpace = Boolean(options?.isOrbitalSpace);
  const isHellMode = Boolean(options?.isHellMode);
  const isUnderwater = Boolean(options?.isUnderwater);

  const hasDt = typeof options?.dtSeconds === 'number' && Number.isFinite(options.dtSeconds);
  const lerpRate = clampFinite(options?.lerpRate, 0.1, 30, DEFAULT_LERP_RATE);
  const alpha = hasDt
    ? clampFinite(1 - Math.exp(-lerpRate * Math.max(0, options!.dtSeconds!)), 0, 1, 1)
    : 1;

  const suppressParticles =
    prefersReducedMotion ||
    thermalTier === 'hot' ||
    isModalOverlayOpen ||
    effectiveMainHouseLevel <= 1 ||
    isOrbitalSpace ||
    isHellMode ||
    isUnderwater;

  const suppressAtmosphere = isHellMode || isUnderwater;
  const suppressAudio = thermalTier === 'hot' || effectiveMainHouseLevel <= 1;

  if (!signal || typeof signal !== 'object') {
    out.hasSignal = false;
    out.tensionLevel = clampFinite(smoothToward(out.tensionLevel, 0, alpha), 0, 1, 0);
    out.biomeShiftRatio = clampFinite(smoothToward(out.biomeShiftRatio, 0, alpha), 0, 1, 0);
    out.nesyanPresence = clampFinite(smoothToward(out.nesyanPresence, 0, alpha), 0, 1, 0);
    out.atmosphereTintBlendWeight = clampFinite(
      smoothToward(out.atmosphereTintBlendWeight, 0, alpha),
      0,
      MAX_SENSORY_ATMOSPHERE_TINT_BLEND,
      0,
    );
    out.fogDensity = clampFinite(smoothToward(out.fogDensity, 0, alpha), 0, MAX_SENSORY_FOG_DENSITY, 0);
    out.fogNearMultiplier = clampFinite(
      1 - (out.fogDensity / MAX_SENSORY_FOG_DENSITY) * (1 - MIN_SENSORY_FOG_NEAR_MUL),
      MIN_SENSORY_FOG_NEAR_MUL,
      1,
      1,
    );
    out.fogFarMultiplier = clampFinite(
      1 - (out.fogDensity / MAX_SENSORY_FOG_DENSITY) * (1 - MIN_SENSORY_FOG_FAR_MUL),
      MIN_SENSORY_FOG_FAR_MUL,
      1,
      1,
    );
    out.precipType = 'none';
    out.precipIntensity = 0;
    out.precipActive = false;
    out.precipParticleCount = 0;
    out.windGain = clampFinite(smoothToward(out.windGain, 0, alpha), 0, MAX_SENSORY_WIND_GAIN, 0);
    out.precipGain = clampFinite(
      smoothToward(out.precipGain, 0, alpha),
      0,
      MAX_SENSORY_PRECIP_GAIN,
      0,
    );
    out.oblivionPulseGain = clampFinite(
      smoothToward(out.oblivionPulseGain, 0, alpha),
      0,
      MAX_SENSORY_OBLIVION_GAIN,
      0,
    );
    return out;
  }

  const targetClimateId = Math.floor(clampFinite(signal.dominantClimateId, 0, 32, 7));
  const targetTension = clampFinite(signal.tensionLevel, 0, 1, 0);
  const targetBiomeShift = clampFinite(signal.biomeShiftRatio, 0, 1, 0);
  const targetNesyan = clampFinite(signal.nesyanPresence, 0, 1, 0);
  const rawFogDensity = clampFinite(signal.fogDensity, 0, 1, 0);
  const targetFogDensity = clampFinite(
    suppressAtmosphere ? 0 : rawFogDensity * (0.72 + targetTension * 0.22),
    0,
    MAX_SENSORY_FOG_DENSITY,
    0,
  );
  const targetBlendWeight = suppressAtmosphere
    ? 0
    : clampFinite(
        signal.atmosphereTintBlendWeight,
        0,
        MAX_SENSORY_ATMOSPHERE_TINT_BLEND,
        0,
      );

  const rawPrecipType = sanitizePrecipType(signal.precipType);
  const rawPrecipIntensity =
    rawPrecipType === 'none' ? 0 : clampFinite(signal.precipIntensity, 0, 1, 0);

  parseHexColorRgbInto(signal.atmosphereTintHex, _parsedTintRgb);

  out.hasSignal = true;
  out.dominantClimateId = targetClimateId;
  out.tensionLevel = clampFinite(smoothToward(out.tensionLevel, targetTension, alpha), 0, 1, 0);
  out.biomeShiftRatio = clampFinite(
    smoothToward(out.biomeShiftRatio, targetBiomeShift, alpha),
    0,
    1,
    0,
  );
  out.nesyanPresence = clampFinite(
    smoothToward(out.nesyanPresence, targetNesyan, alpha),
    0,
    1,
    0,
  );

  out.atmosphereTintR = clampFinite(
    smoothToward(out.atmosphereTintR, _parsedTintRgb.r, alpha),
    0,
    1,
    DEFAULT_TINT_R,
  );
  out.atmosphereTintG = clampFinite(
    smoothToward(out.atmosphereTintG, _parsedTintRgb.g, alpha),
    0,
    1,
    DEFAULT_TINT_G,
  );
  out.atmosphereTintB = clampFinite(
    smoothToward(out.atmosphereTintB, _parsedTintRgb.b, alpha),
    0,
    1,
    DEFAULT_TINT_B,
  );

  // Final hard ceiling guard: never exceed 0.22 even under floating-point drift or bad inputs.
  out.atmosphereTintBlendWeight = clampFinite(
    smoothToward(out.atmosphereTintBlendWeight, targetBlendWeight, alpha),
    0,
    MAX_SENSORY_ATMOSPHERE_TINT_BLEND,
    0,
  );

  out.fogTintR = out.atmosphereTintR;
  out.fogTintG = out.atmosphereTintG;
  out.fogTintB = out.atmosphereTintB;
  out.fogDensity = clampFinite(
    smoothToward(out.fogDensity, targetFogDensity, alpha),
    0,
    MAX_SENSORY_FOG_DENSITY,
    0,
  );

  const fogRatio = out.fogDensity / MAX_SENSORY_FOG_DENSITY;
  out.fogNearMultiplier = clampFinite(
    1 - fogRatio * (1 - MIN_SENSORY_FOG_NEAR_MUL),
    MIN_SENSORY_FOG_NEAR_MUL,
    1,
    1,
  );
  out.fogFarMultiplier = clampFinite(
    1 - fogRatio * (1 - MIN_SENSORY_FOG_FAR_MUL),
    MIN_SENSORY_FOG_FAR_MUL,
    1,
    1,
  );

  if (suppressParticles || rawPrecipType === 'none' || rawPrecipIntensity <= 0.01) {
    out.precipType = 'none';
    out.precipIntensity = 0;
    out.precipActive = false;
    out.precipParticleCount = 0;
  } else {
    const nextIntensity = clampFinite(
      smoothToward(out.precipIntensity, rawPrecipIntensity, alpha),
      0,
      1,
      rawPrecipIntensity,
    );
    const maxBudget =
      thermalTier === 'cool'
        ? SENSORY_PRECIP_MAX_INSTANCES_COOL
        : SENSORY_PRECIP_MAX_INSTANCES_WARM;
    const desiredCount = Math.max(
      12,
      Math.min(maxBudget, Math.round(maxBudget * (0.28 + 0.72 * rawPrecipIntensity))),
    );
    out.precipType = rawPrecipType;
    out.precipIntensity = nextIntensity;
    out.precipActive = nextIntensity > 0.01;
    out.precipParticleCount = out.precipActive ? desiredCount : 0;
  }
  writePrecipColorInto(out.precipType, out);

  const safeAmbienceKey =
    typeof signal.audioAmbienceKey === 'string' && signal.audioAmbienceKey.length > 0
      ? signal.audioAmbienceKey
      : DEFAULT_AMBIENCE_KEY;
  out.audioAmbienceKey = safeAmbienceKey;

  // Lightweight procedural WebAudio synthesis targets
  const targetWindGain = suppressAudio
    ? 0
    : clampFinite(
        (0.012 + rawFogDensity * 0.032 + targetBiomeShift * 0.012 + targetTension * 0.014) *
          (isModalOverlayOpen ? 0.35 : 1),
        0,
        MAX_SENSORY_WIND_GAIN,
        0,
      );

  const targetPrecipGain =
    suppressAudio || suppressParticles || rawPrecipType === 'none' || rawPrecipIntensity <= 0.01
      ? 0
      : clampFinite(
          rawPrecipIntensity *
            (rawPrecipType === 'rain'
              ? MAX_SENSORY_PRECIP_GAIN
              : rawPrecipType === 'ash'
                ? MAX_SENSORY_PRECIP_GAIN * 0.72
                : rawPrecipType === 'snow'
                  ? MAX_SENSORY_PRECIP_GAIN * 0.55
                  : MAX_SENSORY_PRECIP_GAIN * 0.48),
          0,
          MAX_SENSORY_PRECIP_GAIN,
          0,
        );

  const nesyanExcess =
    targetNesyan > OBLIVION_PULSE_THRESHOLD
      ? (targetNesyan - OBLIVION_PULSE_THRESHOLD) / (1 - OBLIVION_PULSE_THRESHOLD)
      : 0;
  const targetOblivionGain = suppressAudio
    ? 0
    : clampFinite(
        nesyanExcess * MAX_SENSORY_OBLIVION_GAIN * (isModalOverlayOpen ? 0.3 : 1),
        0,
        MAX_SENSORY_OBLIVION_GAIN,
        0,
      );
  const targetOblivionHz = clampFinite(44 + nesyanExcess * 24, 42, 68, 46);

  out.windGain = clampFinite(
    smoothToward(out.windGain, targetWindGain, alpha),
    0,
    MAX_SENSORY_WIND_GAIN,
    0,
  );
  out.precipGain = clampFinite(
    smoothToward(out.precipGain, targetPrecipGain, alpha),
    0,
    MAX_SENSORY_PRECIP_GAIN,
    0,
  );
  out.oblivionPulseGain = clampFinite(
    smoothToward(out.oblivionPulseGain, targetOblivionGain, alpha),
    0,
    MAX_SENSORY_OBLIVION_GAIN,
    0,
  );
  out.oblivionPulseHz = clampFinite(
    smoothToward(out.oblivionPulseHz, targetOblivionHz, alpha),
    42,
    68,
    46,
  );

  return out;
}
