import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type {
  LivingAtmospherePresetId,
  LivingAtmosphereState,
  RgbTriple,
} from './livingAtmosphereLightingEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const DAY_NIGHT_PALETTE_SCHEMA_VERSION = 2 as const;

export type DayNightStageId =
  | 'warm_day'
  | 'pink_orange_sunset'
  | 'violet_twilight'
  | 'deep_night';

export const DAY_NIGHT_STAGE_ORDER: readonly DayNightStageId[] = [
  'warm_day',
  'pink_orange_sunset',
  'violet_twilight',
  'deep_night',
] as const;

export const DEFAULT_DAY_NIGHT_CYCLE_DURATION_SEC = 48;
export const MAX_DAY_NIGHT_DELTA_SEC = 0.25;
export const DEFAULT_HOUR_DAMP_SPEED = 2.6;
export const MAX_NIGHT_STARS = 72;

export interface DayNightStageSpec {
  readonly id: DayNightStageId;
  readonly labelFa: string;
  readonly shortLabelFa: string;
  readonly shortHintFa: string;
  readonly anchorHour: number;
  readonly legacyPresetId: LivingAtmospherePresetId;
}

export const DAY_NIGHT_STAGES: Readonly<Record<DayNightStageId, DayNightStageSpec>> = {
  warm_day: {
    id: 'warm_day',
    labelFa: 'روز آفتابی گرم',
    shortLabelFa: 'روز گرم',
    shortHintFa: 'نور گرم نیمروزی، آسمان فیروزه‌ای روشن و بیشترین روشنایی زمین',
    anchorHour: 12.25,
    legacyPresetId: 'golden_day',
  },
  pink_orange_sunset: {
    id: 'pink_orange_sunset',
    labelFa: 'غروب صورتی‌نارنجی',
    shortLabelFa: 'غروب',
    shortHintFa: 'گذار سینمایی افق از طلایی به سرخابی‌نارنجی و سایه‌های کشیده',
    anchorHour: 17.75,
    legacyPresetId: 'amber_sunset',
  },
  violet_twilight: {
    id: 'violet_twilight',
    labelFa: 'گرگ‌ومیش بنفش',
    shortLabelFa: 'گرگ‌ومیش',
    shortHintFa: 'آسمان نیلوفری و بنفش، افق ارغوانی و بیداری تدریجی ستارگان و شب‌تاب‌ها',
    anchorHour: 19.5,
    legacyPresetId: 'amber_sunset',
  },
  deep_night: {
    id: 'deep_night',
    labelFa: 'شب آبی عمیق',
    shortLabelFa: 'شب عمیق',
    shortHintFa: 'شب لاجوردی و مهتاب نقره‌ای، ستارگان پرنور و درخشش چشمه‌ها',
    anchorHour: 23.0,
    legacyPresetId: 'snowy_night',
  },
};

export interface DayNightPaletteKeyframe {
  readonly hour: number;
  readonly stageId: DayNightStageId;
  readonly skyRgb: RgbTriple;
  readonly fogRgb: RgbTriple;
  readonly fogNear: number;
  readonly fogFar: number;
  readonly ambientIntensity: number;
  readonly hemiSkyRgb: RgbTriple;
  readonly hemiGroundRgb: RgbTriple;
  readonly hemiIntensity: number;
  readonly keyLightRgb: RgbTriple;
  readonly keyLightIntensity: number;
  readonly rimLightRgb: RgbTriple;
  readonly rimLightIntensity: number;
  readonly rimLightPos: readonly [number, number, number];
  readonly springGlowRgb: RgbTriple;
  readonly springGlowIntensity: number;
  readonly celestialRgb: RgbTriple;
  readonly celestialHaloRgb: RgbTriple;
  readonly celestialScale: number;
  readonly particleRgb: RgbTriple;
  readonly starVisibility01: number;
  readonly moteIntensity01: number;
  readonly fireflyGlow01: number;
  readonly snowFactor01: number;
  readonly windowWarmGlow01: number;
}

/**
 * 8-keyframe continuous 24-hour cinematic lighting palette table.
 * Sorted strictly ascending by hour in [0, 24). Wraps smoothly across midnight.
 */
export const DAY_NIGHT_KEYFRAMES: readonly DayNightPaletteKeyframe[] = [
  {
    // 00:00 — Deep midnight blue
    hour: 0.0,
    stageId: 'deep_night',
    skyRgb: [0.03, 0.055, 0.145],
    fogRgb: [0.042, 0.078, 0.19],
    fogNear: 18,
    fogFar: 46,
    ambientIntensity: 0.34,
    hemiSkyRgb: [0.42, 0.62, 0.96],
    hemiGroundRgb: [0.07, 0.11, 0.21],
    hemiIntensity: 0.84,
    keyLightRgb: [0.68, 0.83, 1.0],
    keyLightIntensity: 1.48,
    rimLightRgb: [0.34, 0.56, 0.96],
    rimLightIntensity: 0.58,
    rimLightPos: [-14, 9, 13],
    springGlowRgb: [0.45, 0.9, 1.0],
    springGlowIntensity: 1.18,
    celestialRgb: [0.9, 0.95, 1.0],
    celestialHaloRgb: [0.54, 0.76, 1.0],
    celestialScale: 1.22,
    particleRgb: [0.88, 0.95, 1.0],
    starVisibility01: 1.0,
    moteIntensity01: 0.0,
    fireflyGlow01: 1.0,
    snowFactor01: 0.65,
    windowWarmGlow01: 1.0,
  },
  {
    // 05:30 — Pre-dawn violet-rose transition
    hour: 5.5,
    stageId: 'violet_twilight',
    skyRgb: [0.11, 0.085, 0.195],
    fogRgb: [0.165, 0.12, 0.245],
    fogNear: 20,
    fogFar: 49,
    ambientIntensity: 0.4,
    hemiSkyRgb: [0.68, 0.55, 0.88],
    hemiGroundRgb: [0.14, 0.12, 0.2],
    hemiIntensity: 0.88,
    keyLightRgb: [0.96, 0.68, 0.78],
    keyLightIntensity: 1.65,
    rimLightRgb: [0.76, 0.52, 0.9],
    rimLightIntensity: 0.52,
    rimLightPos: [14, 7, -11],
    springGlowRgb: [0.52, 0.88, 0.98],
    springGlowIntensity: 0.82,
    celestialRgb: [1.0, 0.76, 0.7],
    celestialHaloRgb: [0.92, 0.54, 0.68],
    celestialScale: 1.45,
    particleRgb: [0.96, 0.84, 0.88],
    starVisibility01: 0.42,
    moteIntensity01: 0.45,
    fireflyGlow01: 0.55,
    snowFactor01: 0.15,
    windowWarmGlow01: 0.58,
  },
  {
    // 08:30 — Fresh warm morning gold
    hour: 8.5,
    stageId: 'warm_day',
    skyRgb: [0.095, 0.175, 0.235],
    fogRgb: [0.125, 0.215, 0.255],
    fogNear: 24,
    fogFar: 56,
    ambientIntensity: 0.58,
    hemiSkyRgb: [0.84, 0.92, 0.94],
    hemiGroundRgb: [0.2, 0.27, 0.21],
    hemiIntensity: 1.08,
    keyLightRgb: [1.0, 0.92, 0.78],
    keyLightIntensity: 2.15,
    rimLightRgb: [0.72, 0.9, 0.98],
    rimLightIntensity: 0.36,
    rimLightPos: [12, 10, 12],
    springGlowRgb: [0.56, 0.92, 1.0],
    springGlowIntensity: 0.48,
    celestialRgb: [1.0, 0.92, 0.68],
    celestialHaloRgb: [1.0, 0.84, 0.52],
    celestialScale: 1.38,
    particleRgb: [0.98, 0.93, 0.7],
    starVisibility01: 0.0,
    moteIntensity01: 0.68,
    fireflyGlow01: 0.0,
    snowFactor01: 0.0,
    windowWarmGlow01: 0.0,
  },
  {
    // 12:15 — Warm sunny noon
    hour: 12.25,
    stageId: 'warm_day',
    skyRgb: [0.105, 0.195, 0.25],
    fogRgb: [0.135, 0.23, 0.265],
    fogNear: 26,
    fogFar: 58,
    ambientIntensity: 0.64,
    hemiSkyRgb: [0.82, 0.93, 0.96],
    hemiGroundRgb: [0.22, 0.29, 0.21],
    hemiIntensity: 1.18,
    keyLightRgb: [1.0, 0.96, 0.86],
    keyLightIntensity: 2.35,
    rimLightRgb: [0.78, 0.92, 1.0],
    rimLightIntensity: 0.34,
    rimLightPos: [14, 12, 10],
    springGlowRgb: [0.56, 0.92, 1.0],
    springGlowIntensity: 0.42,
    celestialRgb: [1.0, 0.95, 0.74],
    celestialHaloRgb: [1.0, 0.87, 0.55],
    celestialScale: 1.32,
    particleRgb: [0.99, 0.94, 0.72],
    starVisibility01: 0.0,
    moteIntensity01: 0.74,
    fireflyGlow01: 0.0,
    snowFactor01: 0.0,
    windowWarmGlow01: 0.0,
  },
  {
    // 16:00 — Warm afternoon amber bridge
    hour: 16.0,
    stageId: 'warm_day',
    skyRgb: [0.145, 0.165, 0.215],
    fogRgb: [0.195, 0.195, 0.225],
    fogNear: 23,
    fogFar: 53,
    ambientIntensity: 0.55,
    hemiSkyRgb: [0.93, 0.84, 0.74],
    hemiGroundRgb: [0.22, 0.22, 0.19],
    hemiIntensity: 1.05,
    keyLightRgb: [1.0, 0.84, 0.58],
    keyLightIntensity: 2.42,
    rimLightRgb: [0.96, 0.74, 0.62],
    rimLightIntensity: 0.44,
    rimLightPos: [15, 9, 10],
    springGlowRgb: [0.54, 0.9, 0.98],
    springGlowIntensity: 0.54,
    celestialRgb: [1.0, 0.84, 0.52],
    celestialHaloRgb: [1.0, 0.68, 0.4],
    celestialScale: 1.52,
    particleRgb: [1.0, 0.86, 0.6],
    starVisibility01: 0.0,
    moteIntensity01: 0.82,
    fireflyGlow01: 0.18,
    snowFactor01: 0.0,
    windowWarmGlow01: 0.12,
  },
  {
    // 17:45 — Pink-orange sunset (غروب صورتی‌نارنجی)
    hour: 17.75,
    stageId: 'pink_orange_sunset',
    skyRgb: [0.235, 0.112, 0.168],
    fogRgb: [0.335, 0.162, 0.188],
    fogNear: 19,
    fogFar: 48,
    ambientIntensity: 0.45,
    hemiSkyRgb: [1.0, 0.61, 0.56],
    hemiGroundRgb: [0.22, 0.13, 0.19],
    hemiIntensity: 0.96,
    keyLightRgb: [1.0, 0.54, 0.34],
    keyLightIntensity: 2.55,
    rimLightRgb: [0.96, 0.44, 0.64],
    rimLightIntensity: 0.64,
    rimLightPos: [16, 6.5, 11],
    springGlowRgb: [0.54, 0.88, 0.96],
    springGlowIntensity: 0.76,
    celestialRgb: [1.0, 0.58, 0.34],
    celestialHaloRgb: [0.98, 0.38, 0.44],
    celestialScale: 1.78,
    particleRgb: [1.0, 0.72, 0.54],
    starVisibility01: 0.16,
    moteIntensity01: 0.88,
    fireflyGlow01: 0.68,
    snowFactor01: 0.0,
    windowWarmGlow01: 0.64,
  },
  {
    // 19:30 — Violet-purple twilight (گرگ‌ومیش بنفش)
    hour: 19.5,
    stageId: 'violet_twilight',
    skyRgb: [0.112, 0.068, 0.205],
    fogRgb: [0.155, 0.092, 0.255],
    fogNear: 18,
    fogFar: 46,
    ambientIntensity: 0.37,
    hemiSkyRgb: [0.68, 0.49, 0.94],
    hemiGroundRgb: [0.13, 0.1, 0.22],
    hemiIntensity: 0.88,
    keyLightRgb: [0.83, 0.62, 0.98],
    keyLightIntensity: 1.78,
    rimLightRgb: [0.84, 0.44, 0.88],
    rimLightIntensity: 0.68,
    rimLightPos: [15, 7, 12],
    springGlowRgb: [0.5, 0.89, 1.0],
    springGlowIntensity: 1.02,
    celestialRgb: [0.92, 0.78, 1.0],
    celestialHaloRgb: [0.72, 0.46, 0.96],
    celestialScale: 1.48,
    particleRgb: [0.88, 0.76, 1.0],
    starVisibility01: 0.74,
    moteIntensity01: 0.32,
    fireflyGlow01: 0.94,
    snowFactor01: 0.22,
    windowWarmGlow01: 0.92,
  },
  {
    // 21:30 — Deep sapphire blue night (شب آبی عمیق)
    hour: 21.5,
    stageId: 'deep_night',
    skyRgb: [0.034, 0.06, 0.155],
    fogRgb: [0.048, 0.086, 0.205],
    fogNear: 18,
    fogFar: 45,
    ambientIntensity: 0.34,
    hemiSkyRgb: [0.46, 0.66, 0.98],
    hemiGroundRgb: [0.075, 0.115, 0.215],
    hemiIntensity: 0.84,
    keyLightRgb: [0.7, 0.84, 1.0],
    keyLightIntensity: 1.5,
    rimLightRgb: [0.36, 0.58, 0.98],
    rimLightIntensity: 0.6,
    rimLightPos: [-14, 9.5, 13],
    springGlowRgb: [0.46, 0.9, 1.0],
    springGlowIntensity: 1.16,
    celestialRgb: [0.89, 0.95, 1.0],
    celestialHaloRgb: [0.56, 0.78, 1.0],
    celestialScale: 1.24,
    particleRgb: [0.9, 0.96, 1.0],
    starVisibility01: 1.0,
    moteIntensity01: 0.0,
    fireflyGlow01: 1.0,
    snowFactor01: 0.58,
    windowWarmGlow01: 1.0,
  },
];

export interface SampledDayNightPalette {
  hourOfDay: number;
  stageId: DayNightStageId;
  legacyPresetId: LivingAtmospherePresetId;
  skyRgb: Float32Array;
  fogRgb: Float32Array;
  fogNear: number;
  fogFar: number;
  ambientIntensity: number;
  hemiSkyRgb: Float32Array;
  hemiGroundRgb: Float32Array;
  hemiIntensity: number;
  keyLightRgb: Float32Array;
  keyLightIntensity: number;
  keyLightPos: Float32Array;
  rimLightRgb: Float32Array;
  rimLightIntensity: number;
  rimLightPos: Float32Array;
  springGlowRgb: Float32Array;
  springGlowIntensity: number;
  celestialRgb: Float32Array;
  celestialHaloRgb: Float32Array;
  celestialPos: Float32Array;
  celestialScale: number;
  particleRgb: Float32Array;
  starVisibility01: number;
  moteIntensity01: number;
  fireflyGlow01: number;
  snowFactor01: number;
  windowWarmGlow01: number;
  sunElevationDeg: number;
}

export interface LivingDayNightPaletteState {
  readonly starCapacity: number;
  hourOfDay: number;
  targetHourOfDay: number;
  autoCycle: boolean;
  cycleDurationSec: number;
  snowStormOverride01: number;
  elapsedSimTime: number;
  tick: number;
  palette: SampledDayNightPalette;
  starX: Float32Array;
  starY: Float32Array;
  starZ: Float32Array;
  starPhase: Float32Array;
  starScale: Float32Array;
  activeStarCount: number;
}

export interface DayNightPaletteSnapshot {
  schemaVersion: 2;
  hourOfDay: number;
  targetHourOfDay: number;
  autoCycle: boolean;
  snowStormOverride01: number;
}

export interface StepDayNightPaletteOptions {
  maxDeltaSec?: number;
  hourDampSpeed?: number;
  prefersReducedMotion?: boolean;
  atmosphere?: LivingAtmosphereState | null;
  blendSpeed?: number;
  moisture?: Parameters<typeof import('./livingAtmosphereLightingEngine').stepLivingAtmosphere>[3] extends infer T
    ? T extends { moisture?: infer M }
      ? M
      : never
    : never;
}

export interface LivingDayNightPaletteSummary {
  hourOfDay: number;
  targetHourOfDay: number;
  formattedTimeFa: string;
  stageId: DayNightStageId;
  stageLabelFa: string;
  stageHintFa: string;
  autoCycle: boolean;
  starVisibility01: number;
  fireflyGlow01: number;
  windowWarmGlow01: number;
  sunElevationDeg: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function clampRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitizePositive(value: unknown, fallback: number, max = 1000): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.min(max, value);
}

export function normalizeHourOfDay(hour: unknown, fallback = 17.75): number {
  if (typeof hour !== 'number' || !Number.isFinite(hour)) {
    return ((fallback % 24) + 24) % 24;
  }
  const wrapped = ((hour % 24) + 24) % 24;
  return wrapped >= 24 ? 0 : wrapped;
}

function smoothstep01(t: number): number {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgbInto(
  out: Float32Array,
  from: RgbTriple,
  to: RgbTriple,
  t: number,
): void {
  out[0] = clamp01(lerp(from[0], to[0], t));
  out[1] = clamp01(lerp(from[1], to[1], t));
  out[2] = clamp01(lerp(from[2], to[2], t));
}

function deterministicHash01(seed: number): number {
  let h = (Math.imul(seed | 0, 374761393) + 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return (h & 0x00ffffff) / 0x01000000;
}

export function isDayNightStageId(value: unknown): value is DayNightStageId {
  return (
    value === 'warm_day' ||
    value === 'pink_orange_sunset' ||
    value === 'violet_twilight' ||
    value === 'deep_night'
  );
}

export function sanitizeDayNightStageId(
  value: unknown,
  fallback: DayNightStageId = 'pink_orange_sunset',
): DayNightStageId {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (isDayNightStageId(normalized)) {
      return normalized;
    }
  }
  return fallback;
}

export function getDayNightStageSpec(stageId?: unknown): DayNightStageSpec {
  return DAY_NIGHT_STAGES[sanitizeDayNightStageId(stageId, 'pink_orange_sunset')];
}

/**
 * Resolves the canonical 4-stage label for any hour in [0, 24).
 */
export function resolveDayNightStageForHour(hourOfDay: number): DayNightStageId {
  const h = normalizeHourOfDay(hourOfDay);
  if (h >= 6.5 && h < 16.5) {
    return 'warm_day';
  }
  if (h >= 16.5 && h < 18.75) {
    return 'pink_orange_sunset';
  }
  if ((h >= 18.75 && h < 20.75) || (h >= 4.75 && h < 6.5)) {
    return 'violet_twilight';
  }
  return 'deep_night';
}

export function resolveLegacyPresetForHour(
  hourOfDay: number,
  snowFactor01 = 0,
): LivingAtmospherePresetId {
  const h = normalizeHourOfDay(hourOfDay);
  if (snowFactor01 >= 0.5 || h >= 20.5 || h < 5.0) {
    return 'snowy_night';
  }
  if (h >= 16.5 || h < 6.75) {
    return 'amber_sunset';
  }
  return 'golden_day';
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

export function toPersianDigits(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      out += PERSIAN_DIGITS[code - 48];
    } else {
      out += input[i];
    }
  }
  return out;
}

export function formatHourOfDayFa(hourOfDay: number): string {
  const hNorm = normalizeHourOfDay(hourOfDay);
  let totalMinutes = Math.round(hNorm * 60);
  if (totalMinutes >= 24 * 60) {
    totalMinutes = 0;
  }
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  const ascii = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  return toPersianDigits(ascii);
}

export function createSampledDayNightPalette(): SampledDayNightPalette {
  return {
    hourOfDay: 17.75,
    stageId: 'pink_orange_sunset',
    legacyPresetId: 'amber_sunset',
    skyRgb: new Float32Array(3),
    fogRgb: new Float32Array(3),
    fogNear: 19,
    fogFar: 48,
    ambientIntensity: 0.45,
    hemiSkyRgb: new Float32Array(3),
    hemiGroundRgb: new Float32Array(3),
    hemiIntensity: 0.96,
    keyLightRgb: new Float32Array(3),
    keyLightIntensity: 2.55,
    keyLightPos: new Float32Array(3),
    rimLightRgb: new Float32Array(3),
    rimLightIntensity: 0.64,
    rimLightPos: new Float32Array(3),
    springGlowRgb: new Float32Array(3),
    springGlowIntensity: 0.76,
    celestialRgb: new Float32Array(3),
    celestialHaloRgb: new Float32Array(3),
    celestialPos: new Float32Array(3),
    celestialScale: 1.78,
    particleRgb: new Float32Array(3),
    starVisibility01: 0.16,
    moteIntensity01: 0.88,
    fireflyGlow01: 0.68,
    snowFactor01: 0,
    windowWarmGlow01: 0.64,
    sunElevationDeg: 18,
  };
}

/**
 * Samples the 24-hour palette smoothly in-place with zero heap allocations.
 * Keyframe interpolation wraps cleanly from 21:30 across 24:00/00:00.
 */
export function sampleDayNightPaletteInPlace(
  hourOfDay: number,
  out: SampledDayNightPalette,
  snowStormOverride01 = 0,
): SampledDayNightPalette {
  const h = normalizeHourOfDay(hourOfDay);
  const kfCount = DAY_NIGHT_KEYFRAMES.length;

  let prevIdx = kfCount - 1;
  let nextIdx = 0;

  for (let i = 0; i < kfCount; i += 1) {
    if (h >= DAY_NIGHT_KEYFRAMES[i].hour) {
      prevIdx = i;
      nextIdx = (i + 1) % kfCount;
    } else {
      break;
    }
  }

  const from = DAY_NIGHT_KEYFRAMES[prevIdx];
  const to = DAY_NIGHT_KEYFRAMES[nextIdx];

  const spanHours =
    to.hour > from.hour ? to.hour - from.hour : 24 - from.hour + to.hour;
  const elapsedHours = h >= from.hour ? h - from.hour : 24 - from.hour + h;
  const rawT = spanHours > 0 ? elapsedHours / spanHours : 0;
  const t = smoothstep01(rawT);

  out.hourOfDay = h;
  out.stageId = resolveDayNightStageForHour(h);

  lerpRgbInto(out.skyRgb, from.skyRgb, to.skyRgb, t);
  lerpRgbInto(out.fogRgb, from.fogRgb, to.fogRgb, t);
  out.fogNear = lerp(from.fogNear, to.fogNear, t);
  out.fogFar = lerp(from.fogFar, to.fogFar, t);
  out.ambientIntensity = lerp(from.ambientIntensity, to.ambientIntensity, t);

  lerpRgbInto(out.hemiSkyRgb, from.hemiSkyRgb, to.hemiSkyRgb, t);
  lerpRgbInto(out.hemiGroundRgb, from.hemiGroundRgb, to.hemiGroundRgb, t);
  out.hemiIntensity = lerp(from.hemiIntensity, to.hemiIntensity, t);

  lerpRgbInto(out.keyLightRgb, from.keyLightRgb, to.keyLightRgb, t);
  out.keyLightIntensity = lerp(from.keyLightIntensity, to.keyLightIntensity, t);

  lerpRgbInto(out.rimLightRgb, from.rimLightRgb, to.rimLightRgb, t);
  out.rimLightIntensity = lerp(from.rimLightIntensity, to.rimLightIntensity, t);
  out.rimLightPos[0] = lerp(from.rimLightPos[0], to.rimLightPos[0], t);
  out.rimLightPos[1] = lerp(from.rimLightPos[1], to.rimLightPos[1], t);
  out.rimLightPos[2] = lerp(from.rimLightPos[2], to.rimLightPos[2], t);

  lerpRgbInto(out.springGlowRgb, from.springGlowRgb, to.springGlowRgb, t);
  out.springGlowIntensity = lerp(from.springGlowIntensity, to.springGlowIntensity, t);

  lerpRgbInto(out.celestialRgb, from.celestialRgb, to.celestialRgb, t);
  lerpRgbInto(out.celestialHaloRgb, from.celestialHaloRgb, to.celestialHaloRgb, t);
  out.celestialScale = lerp(from.celestialScale, to.celestialScale, t);
  lerpRgbInto(out.particleRgb, from.particleRgb, to.particleRgb, t);

  out.starVisibility01 = clamp01(lerp(from.starVisibility01, to.starVisibility01, t));
  out.moteIntensity01 = clamp01(lerp(from.moteIntensity01, to.moteIntensity01, t));
  out.fireflyGlow01 = clamp01(lerp(from.fireflyGlow01, to.fireflyGlow01, t));

  const snowBoost = clamp01(snowStormOverride01);
  const baseSnow = clamp01(lerp(from.snowFactor01, to.snowFactor01, t));
  out.snowFactor01 = clamp01(Math.max(baseSnow, snowBoost));
  out.windowWarmGlow01 = clamp01(lerp(from.windowWarmGlow01, to.windowWarmGlow01, t));

  // Continuous solar / lunar arc across the sky:
  // Sun rises at ~06:00 (azimuth East +X), peaks at 12:30, sets at ~18:30 (azimuth West -X).
  // During night (18:45 -> 05:45), lunar key light glides gracefully across a higher opposite arc.
  const solarPhaseRad = ((h - 6.0) / 24) * Math.PI * 2;
  const rawSunSin = Math.sin(solarPhaseRad);
  const isDayOrSunset = rawSunSin >= -0.12;

  if (isDayOrSunset) {
    const clampedSunSin = Math.max(0.08, rawSunSin);
    const azimuth = ((h - 6.0) / 13.0) * Math.PI; // 0 (East) -> PI (West)
    const radius = 21.5;
    const keyX = Math.cos(azimuth) * -radius * 0.92;
    const keyY = 4.6 + clampedSunSin * 15.2;
    const keyZ = -6.5 + Math.sin(azimuth) * 11.5;
    out.keyLightPos[0] = keyX;
    out.keyLightPos[1] = keyY;
    out.keyLightPos[2] = keyZ;

    out.celestialPos[0] = keyX * 1.08;
    out.celestialPos[1] = Math.max(4.8, keyY * 0.98);
    out.celestialPos[2] = keyZ - 4.5;
  } else {
    // Lunar arc across deep twilight / night
    const nightProgress = h >= 18.0 ? (h - 18.0) / 12.0 : (h + 6.0) / 12.0;
    const moonAzimuth = clamp01(nightProgress) * Math.PI;
    const moonRadius = 19.5;
    const keyX = Math.cos(moonAzimuth) * moonRadius * 0.82;
    const keyY = 7.5 + Math.sin(moonAzimuth) * 10.5;
    const keyZ = -9.5 + Math.cos(moonAzimuth * 0.5) * 4.5;
    out.keyLightPos[0] = keyX;
    out.keyLightPos[1] = keyY;
    out.keyLightPos[2] = keyZ;

    out.celestialPos[0] = keyX * 1.1;
    out.celestialPos[1] = keyY * 0.96;
    out.celestialPos[2] = keyZ - 4.0;
  }

  const horiz = Math.hypot(out.keyLightPos[0], out.keyLightPos[2]);
  const elevDeg = (Math.atan2(out.keyLightPos[1], Math.max(0.001, horiz)) * 180) / Math.PI;
  out.sunElevationDeg = clampRange(elevDeg, 0, 90);
  out.legacyPresetId = resolveLegacyPresetForHour(h, out.snowFactor01);

  return out;
}

function initializeNightStars(state: LivingDayNightPaletteState): void {
  const skyRadius = 38;
  for (let i = 0; i < state.starCapacity; i += 1) {
    const h0 = deterministicHash01(i * 31 + 17);
    const h1 = deterministicHash01(i * 47 + 53);
    const h2 = deterministicHash01(i * 71 + 89);
    const h3 = deterministicHash01(i * 97 + 113);

    const theta = h0 * Math.PI * 2;
    const phi = 0.22 + h1 * (Math.PI * 0.36); // upper sky hemisphere above horizon
    const r = skyRadius + (h2 - 0.5) * 5;

    state.starX[i] = Math.cos(theta) * Math.cos(phi) * r + 2.2;
    state.starY[i] = Math.sin(phi) * r + 1.5;
    state.starZ[i] = Math.sin(theta) * Math.cos(phi) * r + 0.8;
    state.starPhase[i] = h3 * Math.PI * 2;
    state.starScale[i] = 0.11 + h2 * 0.14;
  }
}

export function createLivingDayNightPaletteState(
  initialHourOrStage: number | DayNightStageId = 'pink_orange_sunset',
): LivingDayNightPaletteState {
  const startHour = isDayNightStageId(initialHourOrStage)
    ? DAY_NIGHT_STAGES[initialHourOrStage].anchorHour
    : normalizeHourOfDay(initialHourOrStage, 17.75);

  const palette = createSampledDayNightPalette();
  sampleDayNightPaletteInPlace(startHour, palette, 0);

  const state: LivingDayNightPaletteState = {
    starCapacity: MAX_NIGHT_STARS,
    hourOfDay: startHour,
    targetHourOfDay: startHour,
    autoCycle: false,
    cycleDurationSec: DEFAULT_DAY_NIGHT_CYCLE_DURATION_SEC,
    snowStormOverride01: 0,
    elapsedSimTime: 0,
    tick: 0,
    palette,
    starX: new Float32Array(MAX_NIGHT_STARS),
    starY: new Float32Array(MAX_NIGHT_STARS),
    starZ: new Float32Array(MAX_NIGHT_STARS),
    starPhase: new Float32Array(MAX_NIGHT_STARS),
    starScale: new Float32Array(MAX_NIGHT_STARS),
    activeStarCount: 0,
  };

  initializeNightStars(state);
  state.activeStarCount =
    palette.starVisibility01 <= 0.04
      ? 0
      : Math.max(8, Math.round(state.starCapacity * palette.starVisibility01));

  return state;
}

export function setDayNightTargetHour(
  state: LivingDayNightPaletteState | null,
  hourOfDay: number,
  options?: { immediate?: boolean; disableAutoCycle?: boolean; snowStormOverride01?: number },
): number {
  const safeHour = normalizeHourOfDay(hourOfDay, 17.75);
  if (!state) return safeHour;

  state.targetHourOfDay = safeHour;
  if (options?.disableAutoCycle !== false) {
    state.autoCycle = false;
  }
  if (typeof options?.snowStormOverride01 === 'number' && Number.isFinite(options.snowStormOverride01)) {
    state.snowStormOverride01 = clamp01(options.snowStormOverride01);
  }
  if (options?.immediate) {
    state.hourOfDay = safeHour;
    sampleDayNightPaletteInPlace(safeHour, state.palette, state.snowStormOverride01);
  }
  return safeHour;
}

export function setDayNightStage(
  state: LivingDayNightPaletteState | null,
  stageId: unknown,
  options?: { immediate?: boolean; disableAutoCycle?: boolean },
): DayNightStageId {
  const safeStage = sanitizeDayNightStageId(stageId, 'pink_orange_sunset');
  if (!state) return safeStage;
  const spec = DAY_NIGHT_STAGES[safeStage];
  setDayNightTargetHour(state, spec.anchorHour, {
    immediate: options?.immediate,
    disableAutoCycle: options?.disableAutoCycle,
    snowStormOverride01: safeStage === 'warm_day' ? 0 : undefined,
  });
  return safeStage;
}

export function setDayNightAutoCycle(
  state: LivingDayNightPaletteState | null,
  enabled: boolean,
): boolean {
  if (!state) return false;
  state.autoCycle = Boolean(enabled);
  return state.autoCycle;
}

function shortestHourDelta(fromHour: number, toHour: number): number {
  let diff = normalizeHourOfDay(toHour) - normalizeHourOfDay(fromHour);
  if (diff > 12) diff -= 24;
  if (diff < -12) diff += 24;
  return diff;
}

function dampScalar(current: number, target: number, alpha: number): number {
  const safeCurrent = Number.isFinite(current) ? current : target;
  const safeTarget = Number.isFinite(target) ? target : safeCurrent;
  return safeCurrent + (safeTarget - safeCurrent) * alpha;
}

function dampRgbInPlace(
  target: Float32Array,
  goal: Float32Array,
  alpha: number,
): void {
  target[0] = clamp01(dampScalar(target[0], goal[0], alpha));
  target[1] = clamp01(dampScalar(target[1], goal[1], alpha));
  target[2] = clamp01(dampScalar(target[2], goal[2], alpha));
}

/**
 * Projects the live 24-hour palette onto a `LivingAtmosphereState` in-place
 * with zero heap allocations so all biome subsystems stay synchronized.
 */
export function applyDayNightPaletteToAtmosphere(
  atmosphere: LivingAtmosphereState | null | undefined,
  palette: SampledDayNightPalette,
  alpha = 1,
): void {
  if (!atmosphere || !palette) return;
  const u = clamp01(alpha);

  atmosphere.targetPreset = palette.legacyPresetId;
  atmosphere.cyclePhase01 = clamp01(palette.hourOfDay / 24);

  dampRgbInPlace(atmosphere.skyRgb, palette.skyRgb, u);
  dampRgbInPlace(atmosphere.fogRgb, palette.fogRgb, u);
  dampRgbInPlace(atmosphere.hemiSkyRgb, palette.hemiSkyRgb, u);
  dampRgbInPlace(atmosphere.hemiGroundRgb, palette.hemiGroundRgb, u);
  dampRgbInPlace(atmosphere.keyLightRgb, palette.keyLightRgb, u);
  dampRgbInPlace(atmosphere.springGlowRgb, palette.springGlowRgb, u);
  dampRgbInPlace(atmosphere.celestialRgb, palette.celestialRgb, u);
  dampRgbInPlace(atmosphere.celestialHaloRgb, palette.celestialHaloRgb, u);
  dampRgbInPlace(atmosphere.particleRgb, palette.particleRgb, u);

  atmosphere.fogNear = dampScalar(atmosphere.fogNear, palette.fogNear, u);
  atmosphere.fogFar = dampScalar(atmosphere.fogFar, palette.fogFar, u);
  atmosphere.ambientIntensity = dampScalar(
    atmosphere.ambientIntensity,
    palette.ambientIntensity,
    u,
  );
  atmosphere.hemiIntensity = dampScalar(atmosphere.hemiIntensity, palette.hemiIntensity, u);
  atmosphere.keyLightIntensity = dampScalar(
    atmosphere.keyLightIntensity,
    palette.keyLightIntensity,
    u,
  );
  atmosphere.keyLightPosX = dampScalar(atmosphere.keyLightPosX, palette.keyLightPos[0], u);
  atmosphere.keyLightPosY = dampScalar(atmosphere.keyLightPosY, palette.keyLightPos[1], u);
  atmosphere.keyLightPosZ = dampScalar(atmosphere.keyLightPosZ, palette.keyLightPos[2], u);

  atmosphere.springGlowIntensity = dampScalar(
    atmosphere.springGlowIntensity,
    palette.springGlowIntensity,
    u,
  );
  atmosphere.celestialPosX = dampScalar(atmosphere.celestialPosX, palette.celestialPos[0], u);
  atmosphere.celestialPosY = dampScalar(atmosphere.celestialPosY, palette.celestialPos[1], u);
  atmosphere.celestialPosZ = dampScalar(atmosphere.celestialPosZ, palette.celestialPos[2], u);
  atmosphere.celestialScale = dampScalar(atmosphere.celestialScale, palette.celestialScale, u);

  atmosphere.snowIntensity01 = clamp01(
    dampScalar(atmosphere.snowIntensity01, palette.snowFactor01, u),
  );
  atmosphere.moteIntensity01 = clamp01(
    dampScalar(atmosphere.moteIntensity01, palette.moteIntensity01, u),
  );
  atmosphere.fireflyGlow01 = clamp01(
    dampScalar(atmosphere.fireflyGlow01, palette.fireflyGlow01, u),
  );
}

/**
 * Advances the 24-hour lighting clock and smoothly interpolates lighting & stars
 * completely in-place with zero heap allocations.
 */
export function stepLivingDayNightPalette(
  grid: LivingTerrainGrid | null | undefined,
  state: LivingDayNightPaletteState,
  deltaSec: number,
  options?: StepDayNightPaletteOptions,
): boolean {
  if (!state || !Number.isFinite(deltaSec) || deltaSec <= 0) {
    return false;
  }

  const maxDt = sanitizePositive(options?.maxDeltaSec, MAX_DAY_NIGHT_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDt);
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const dampSpeed = sanitizePositive(options?.hourDampSpeed, DEFAULT_HOUR_DAMP_SPEED, 30);

  state.elapsedSimTime += reducedMotion ? dt * 0.15 : dt;
  state.tick += 1;

  if (state.autoCycle && !reducedMotion) {
    const duration = sanitizePositive(
      state.cycleDurationSec,
      DEFAULT_DAY_NIGHT_CYCLE_DURATION_SEC,
      600,
    );
    const advanceHours = (dt / duration) * 24;
    state.hourOfDay = normalizeHourOfDay(state.hourOfDay + advanceHours);
    state.targetHourOfDay = state.hourOfDay;
  } else {
    const diff = shortestHourDelta(state.hourOfDay, state.targetHourOfDay);
    if (reducedMotion || Math.abs(diff) < 0.002) {
      state.hourOfDay = normalizeHourOfDay(state.targetHourOfDay);
    } else {
      const alpha = clamp01(1 - Math.exp(-dampSpeed * dt));
      state.hourOfDay = normalizeHourOfDay(state.hourOfDay + diff * alpha);
    }
  }

  // Snow storm override decays gently unless night cold sustains it
  if (state.snowStormOverride01 > 0) {
    state.snowStormOverride01 = Math.max(0, state.snowStormOverride01 - dt * 0.04);
  }

  sampleDayNightPaletteInPlace(state.hourOfDay, state.palette, state.snowStormOverride01);

  state.activeStarCount =
    state.palette.starVisibility01 <= 0.04
      ? 0
      : Math.min(
          state.starCapacity,
          Math.max(8, Math.round(state.starCapacity * state.palette.starVisibility01)),
        );

  const atmosphere = options?.atmosphere;
  if (atmosphere) {
    const atmoAlpha = reducedMotion
      ? 1
      : clamp01(1 - Math.exp(-sanitizePositive(options?.blendSpeed, 6.5, 30) * dt));
    applyDayNightPaletteToAtmosphere(atmosphere, state.palette, atmoAlpha);
  }

  // Grid check is optional here (allows standalone 24h sampling even before terrain sync)
  if (grid && (!Number.isFinite(grid.width) || grid.width <= 0)) {
    return false;
  }

  return true;
}

// Reusable pre-allocated Three.js math helpers (zero GC inside render loop)
const _starPos = new THREE.Vector3();
const _starQuat = new THREE.Quaternion();
const _starEuler = new THREE.Euler();
const _starScale = new THREE.Vector3();
const _starMat = new THREE.Matrix4();

export function writeNightStarMatrices(
  state: LivingDayNightPaletteState,
  matrices: Float32Array,
  options?: { prefersReducedMotion?: boolean },
): number {
  if (!state || !(matrices instanceof Float32Array) || matrices.length < MATRIX_ELEMENT_COUNT) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeStarCount, state.starCapacity, maxSlots);
  if (count <= 0) return 0;

  const vis = clamp01(state.palette.starVisibility01);
  if (vis <= 0.03) return 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const sx = state.starX[i];
    const sy = state.starY[i];
    const sz = state.starZ[i];
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sz)) {
      continue;
    }

    const phase = state.starPhase[i];
    const twinkle = reducedMotion ? 0.85 : 0.62 + 0.38 * Math.sin(t * 1.9 + phase);
    const radius = clampRange(state.starScale[i] * vis * twinkle, 0.02, 0.35);

    _starPos.set(sx, sy, sz);
    _starEuler.set(phase, t * 0.35 + phase, 0);
    _starQuat.setFromEuler(_starEuler);
    _starScale.set(radius, radius * 1.35, radius);
    _starMat.compose(_starPos, _starQuat, _starScale);
    _starMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function createDayNightPaletteSnapshot(
  state: LivingDayNightPaletteState | null,
): DayNightPaletteSnapshot {
  if (!state) {
    return {
      schemaVersion: DAY_NIGHT_PALETTE_SCHEMA_VERSION,
      hourOfDay: 17.75,
      targetHourOfDay: 17.75,
      autoCycle: false,
      snowStormOverride01: 0,
    };
  }
  return {
    schemaVersion: DAY_NIGHT_PALETTE_SCHEMA_VERSION,
    hourOfDay: normalizeHourOfDay(state.hourOfDay, 17.75),
    targetHourOfDay: normalizeHourOfDay(state.targetHourOfDay, 17.75),
    autoCycle: Boolean(state.autoCycle),
    snowStormOverride01: clamp01(state.snowStormOverride01),
  };
}

export function restoreDayNightPaletteSnapshot(
  state: LivingDayNightPaletteState | null,
  snapshot: unknown,
  immediate = true,
): boolean {
  if (!state || !snapshot || typeof snapshot !== 'object') {
    return false;
  }
  const raw = snapshot as Partial<DayNightPaletteSnapshot>;
  const safeHour = normalizeHourOfDay(raw.hourOfDay, 17.75);
  const safeTarget = normalizeHourOfDay(raw.targetHourOfDay, safeHour);
  state.hourOfDay = safeHour;
  state.targetHourOfDay = safeTarget;
  state.autoCycle = Boolean(raw.autoCycle);
  state.snowStormOverride01 = clamp01(
    typeof raw.snowStormOverride01 === 'number' ? raw.snowStormOverride01 : 0,
  );
  if (immediate) {
    sampleDayNightPaletteInPlace(safeHour, state.palette, state.snowStormOverride01);
    state.activeStarCount =
      state.palette.starVisibility01 <= 0.04
        ? 0
        : Math.min(
            state.starCapacity,
            Math.max(8, Math.round(state.starCapacity * state.palette.starVisibility01)),
          );
  }
  return true;
}

export function resetLivingDayNightPaletteState(
  state: LivingDayNightPaletteState | null,
  initialHourOrStage: number | DayNightStageId = 'pink_orange_sunset',
): void {
  if (!state) return;
  const startHour = isDayNightStageId(initialHourOrStage)
    ? DAY_NIGHT_STAGES[initialHourOrStage].anchorHour
    : normalizeHourOfDay(initialHourOrStage, 17.75);
  state.hourOfDay = startHour;
  state.targetHourOfDay = startHour;
  state.autoCycle = false;
  state.snowStormOverride01 = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;
  sampleDayNightPaletteInPlace(startHour, state.palette, 0);
  initializeNightStars(state);
  state.activeStarCount =
    state.palette.starVisibility01 <= 0.04
      ? 0
      : Math.min(
          state.starCapacity,
          Math.max(8, Math.round(state.starCapacity * state.palette.starVisibility01)),
        );
}

export function disposeLivingDayNightPaletteState(
  state: LivingDayNightPaletteState | null,
): void {
  if (!state) return;
  state.activeStarCount = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;
  state.snowStormOverride01 = 0;
  state.starScale.fill(0);
}

export function sampleLivingDayNightPaletteSummary(
  state: LivingDayNightPaletteState | null,
): LivingDayNightPaletteSummary {
  if (!state) {
    const fallbackSpec = DAY_NIGHT_STAGES.pink_orange_sunset;
    return {
      hourOfDay: fallbackSpec.anchorHour,
      targetHourOfDay: fallbackSpec.anchorHour,
      formattedTimeFa: formatHourOfDayFa(fallbackSpec.anchorHour),
      stageId: fallbackSpec.id,
      stageLabelFa: fallbackSpec.labelFa,
      stageHintFa: fallbackSpec.shortHintFa,
      autoCycle: false,
      starVisibility01: 0.16,
      fireflyGlow01: 0.68,
      windowWarmGlow01: 0.64,
      sunElevationDeg: 18,
    };
  }

  const stageId = state.palette.stageId;
  const spec = DAY_NIGHT_STAGES[stageId];
  return {
    hourOfDay: normalizeHourOfDay(state.hourOfDay),
    targetHourOfDay: normalizeHourOfDay(state.targetHourOfDay),
    formattedTimeFa: formatHourOfDayFa(state.hourOfDay),
    stageId,
    stageLabelFa: spec.labelFa,
    stageHintFa: spec.shortHintFa,
    autoCycle: Boolean(state.autoCycle),
    starVisibility01: clamp01(state.palette.starVisibility01),
    fireflyGlow01: clamp01(state.palette.fireflyGlow01),
    windowWarmGlow01: clamp01(state.palette.windowWarmGlow01),
    sunElevationDeg: clampRange(state.palette.sunElevationDeg, 0, 90),
  };
}
