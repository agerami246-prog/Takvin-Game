import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_ATMOSPHERE_SCHEMA_VERSION = 2 as const;

export type LivingAtmospherePresetId = 'golden_day' | 'amber_sunset' | 'snowy_night';

export type AtmosphereWeatherParticleMode = 'pollen' | 'dust_embers' | 'snowflakes';

export const MAX_ATMOSPHERE_PARTICLES = 96;
export const MAX_TWILIGHT_FIREFLIES = 28;
export const MAX_ATMOSPHERE_DELTA_SEC = 0.25;
export const DEFAULT_ATMOSPHERE_BLEND_SPEED = 2.8;
export const DEFAULT_ATMOSPHERE_CYCLE_DURATION_SEC = 36;

export type RgbTriple = readonly [number, number, number];

export interface LivingAtmospherePresetSpec {
  readonly id: LivingAtmospherePresetId;
  readonly labelFa: string;
  readonly shortHintFa: string;
  readonly weatherMode: AtmosphereWeatherParticleMode;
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
  readonly keyLightPos: readonly [number, number, number];
  readonly springGlowRgb: RgbTriple;
  readonly springGlowIntensity: number;
  readonly celestialRgb: RgbTriple;
  readonly celestialHaloRgb: RgbTriple;
  readonly celestialPos: readonly [number, number, number];
  readonly celestialScale: number;
  readonly particleRgb: RgbTriple;
  readonly snowIntensity01: number;
  readonly moteIntensity01: number;
  readonly fireflyGlow01: number;
}

export const LIVING_ATMOSPHERE_PRESETS: Readonly<
  Record<LivingAtmospherePresetId, LivingAtmospherePresetSpec>
> = {
  golden_day: {
    id: 'golden_day',
    labelFa: 'روز طلایی',
    shortHintFa: 'نور آفتاب گرم، آسمان فیروزه‌ای و گرده‌های شناور روی سبزینگی',
    weatherMode: 'pollen',
    skyRgb: [0.09, 0.16, 0.19],
    fogRgb: [0.11, 0.19, 0.21],
    fogNear: 24,
    fogFar: 54,
    ambientIntensity: 0.62,
    hemiSkyRgb: [0.78, 0.91, 0.94],
    hemiGroundRgb: [0.18, 0.26, 0.2],
    hemiIntensity: 1.15,
    keyLightRgb: [1.0, 0.95, 0.85],
    keyLightIntensity: 2.25,
    keyLightPos: [-10, 18, 8],
    springGlowRgb: [0.56, 0.92, 1.0],
    springGlowIntensity: 0.45,
    celestialRgb: [1.0, 0.94, 0.72],
    celestialHaloRgb: [1.0, 0.86, 0.52],
    celestialPos: [-14, 17, -11],
    celestialScale: 1.35,
    particleRgb: [0.98, 0.93, 0.68],
    snowIntensity01: 0,
    moteIntensity01: 0.72,
    fireflyGlow01: 0.0,
  },
  amber_sunset: {
    id: 'amber_sunset',
    labelFa: 'غروب کهربایی',
    shortHintFa: 'خورشید نارنجی کم‌ارتفاع، سایه‌های کشیده و آغاز درخشش کرم‌های شب‌تاب',
    weatherMode: 'dust_embers',
    skyRgb: [0.19, 0.11, 0.14],
    fogRgb: [0.27, 0.15, 0.16],
    fogNear: 20,
    fogFar: 48,
    ambientIntensity: 0.44,
    hemiSkyRgb: [0.98, 0.64, 0.46],
    hemiGroundRgb: [0.21, 0.14, 0.19],
    hemiIntensity: 0.95,
    keyLightRgb: [1.0, 0.56, 0.3],
    keyLightIntensity: 2.55,
    keyLightPos: [-18, 7.5, -5],
    springGlowRgb: [0.52, 0.88, 0.96],
    springGlowIntensity: 0.75,
    celestialRgb: [1.0, 0.62, 0.29],
    celestialHaloRgb: [0.96, 0.42, 0.28],
    celestialPos: [-19, 8.2, -9],
    celestialScale: 1.75,
    particleRgb: [1.0, 0.76, 0.46],
    snowIntensity01: 0.0,
    moteIntensity01: 0.9,
    fireflyGlow01: 0.78,
  },
  snowy_night: {
    id: 'snowy_night',
    labelFa: 'شب برفی',
    shortHintFa: 'مهتاب نقره‌ای، بارش آرام بلورهای برف و درخشش چشمه و شب‌تاب‌ها',
    weatherMode: 'snowflakes',
    skyRgb: [0.045, 0.075, 0.135],
    fogRgb: [0.06, 0.1, 0.175],
    fogNear: 18,
    fogFar: 44,
    ambientIntensity: 0.34,
    hemiSkyRgb: [0.54, 0.72, 0.96],
    hemiGroundRgb: [0.09, 0.13, 0.2],
    hemiIntensity: 0.82,
    keyLightRgb: [0.74, 0.87, 1.0],
    keyLightIntensity: 1.48,
    keyLightPos: [12, 16, -9],
    springGlowRgb: [0.46, 0.9, 1.0],
    springGlowIntensity: 1.15,
    celestialRgb: [0.89, 0.95, 1.0],
    celestialHaloRgb: [0.56, 0.78, 1.0],
    celestialPos: [13, 15.5, -13],
    celestialScale: 1.2,
    particleRgb: [0.92, 0.97, 1.0],
    snowIntensity01: 1.0,
    moteIntensity01: 0.0,
    fireflyGlow01: 1.0,
  },
};

export const LIVING_ATMOSPHERE_PRESET_ORDER: readonly LivingAtmospherePresetId[] = [
  'golden_day',
  'amber_sunset',
  'snowy_night',
] as const;

export interface LivingAtmosphereSnapshot {
  schemaVersion: 2;
  presetId: LivingAtmospherePresetId;
  autoCycle: boolean;
  cyclePhase01: number;
}

export interface LivingAtmosphereState {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  readonly worldHalfSpanX: number;
  readonly worldHalfSpanZ: number;
  readonly maxHeight: number;
  readonly particleCapacity: number;
  readonly fireflyCapacity: number;

  targetPreset: LivingAtmospherePresetId;
  autoCycle: boolean;
  cyclePhase01: number;
  cycleDurationSec: number;
  elapsedSimTime: number;
  tick: number;

  // Blended live lighting & atmosphere parameters (mutated in-place, zero GC)
  skyRgb: Float32Array;
  fogRgb: Float32Array;
  hemiSkyRgb: Float32Array;
  hemiGroundRgb: Float32Array;
  keyLightRgb: Float32Array;
  springGlowRgb: Float32Array;
  celestialRgb: Float32Array;
  celestialHaloRgb: Float32Array;
  particleRgb: Float32Array;

  fogNear: number;
  fogFar: number;
  ambientIntensity: number;
  hemiIntensity: number;
  keyLightIntensity: number;
  keyLightPosX: number;
  keyLightPosY: number;
  keyLightPosZ: number;
  springGlowIntensity: number;
  celestialPosX: number;
  celestialPosY: number;
  celestialPosZ: number;
  celestialScale: number;
  snowIntensity01: number;
  moteIntensity01: number;
  fireflyGlow01: number;

  // Pre-allocated weather particle buffers (snowflakes / pollen / golden motes)
  particleX: Float32Array;
  particleY: Float32Array;
  particleZ: Float32Array;
  particlePhase: Float32Array;
  particleDriftRadius: Float32Array;
  particleFallSpeed: Float32Array;
  particleScale: Float32Array;
  particleSpin: Float32Array;
  activeWeatherParticleCount: number;

  // Pre-allocated twilight firefly buffers
  fireflyAnchorX: Float32Array;
  fireflyAnchorY: Float32Array;
  fireflyAnchorZ: Float32Array;
  fireflyX: Float32Array;
  fireflyY: Float32Array;
  fireflyZ: Float32Array;
  fireflyPhase: Float32Array;
  fireflyOrbitRadius: Float32Array;
  fireflySpeed: Float32Array;
  fireflyPulse01: Float32Array;
  fireflyActiveMask: Uint8Array;
  activeFireflyCount: number;
}

export interface StepLivingAtmosphereOptions {
  blendSpeed?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
  moisture?: LivingSoilMoistureState | null;
}

export interface WriteAtmosphereMatricesOptions {
  prefersReducedMotion?: boolean;
}

export interface LivingAtmosphereSummary {
  targetPreset: LivingAtmospherePresetId;
  autoCycle: boolean;
  cyclePhase01: number;
  snowIntensity01: number;
  moteIntensity01: number;
  fireflyGlow01: number;
  activeWeatherParticleCount: number;
  activeFireflyCount: number;
  keyLightElevationDeg: number;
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

function deterministicHash01(seed: number): number {
  let h = (Math.imul(seed | 0, 374761393) + 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return (h & 0x00ffffff) / 0x01000000;
}

function writeRgbTriple(target: Float32Array, rgb: RgbTriple): void {
  target[0] = clamp01(rgb[0]);
  target[1] = clamp01(rgb[1]);
  target[2] = clamp01(rgb[2]);
}

function dampScalar(current: number, target: number, alpha: number): number {
  const safeCurrent = Number.isFinite(current) ? current : target;
  const safeTarget = Number.isFinite(target) ? target : safeCurrent;
  return safeCurrent + (safeTarget - safeCurrent) * alpha;
}

function dampRgbInPlace(
  target: Float32Array,
  goalR: number,
  goalG: number,
  goalB: number,
  alpha: number,
): void {
  target[0] = clamp01(dampScalar(target[0], goalR, alpha));
  target[1] = clamp01(dampScalar(target[1], goalG, alpha));
  target[2] = clamp01(dampScalar(target[2], goalB, alpha));
}

export function isLivingAtmospherePresetId(value: unknown): value is LivingAtmospherePresetId {
  return value === 'golden_day' || value === 'amber_sunset' || value === 'snowy_night';
}

export function sanitizeLivingAtmospherePresetId(
  value: unknown,
  fallback: LivingAtmospherePresetId = 'golden_day',
): LivingAtmospherePresetId {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (isLivingAtmospherePresetId(normalized)) {
      return normalized;
    }
  }
  return fallback;
}

export function getLivingAtmospherePresetSpec(
  presetId?: unknown,
): LivingAtmospherePresetSpec {
  const safeId = sanitizeLivingAtmospherePresetId(presetId, 'golden_day');
  return LIVING_ATMOSPHERE_PRESETS[safeId];
}

// Reusable scratch struct for blended auto-cycle target (zero heap allocations)
const _cycleGoal = {
  skyR: 0,
  skyG: 0,
  skyB: 0,
  fogR: 0,
  fogG: 0,
  fogB: 0,
  fogNear: 25,
  fogFar: 60,
  ambientIntensity: 0.62,
  hemiSkyR: 0,
  hemiSkyG: 0,
  hemiSkyB: 0,
  hemiGroundR: 0,
  hemiGroundG: 0,
  hemiGroundB: 0,
  hemiIntensity: 1.15,
  keyLightR: 0,
  keyLightG: 0,
  keyLightB: 0,
  keyLightIntensity: 2.25,
  keyLightPosX: -10,
  keyLightPosY: 18,
  keyLightPosZ: 8,
  springGlowR: 0,
  springGlowG: 0,
  springGlowB: 0,
  springGlowIntensity: 22,
  celestialR: 0,
  celestialG: 0,
  celestialB: 0,
  celestialHaloR: 0,
  celestialHaloG: 0,
  celestialHaloB: 0,
  celestialPosX: -14,
  celestialPosY: 17,
  celestialPosZ: -11,
  celestialScale: 1.35,
  particleR: 0,
  particleG: 0,
  particleB: 0,
  snowIntensity01: 0,
  moteIntensity01: 0.72,
  fireflyGlow01: 0,
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function populateGoalFromSpecs(
  from: LivingAtmospherePresetSpec,
  to: LivingAtmospherePresetSpec,
  t: number,
): void {
  const u = clamp01(t);
  _cycleGoal.skyR = lerp(from.skyRgb[0], to.skyRgb[0], u);
  _cycleGoal.skyG = lerp(from.skyRgb[1], to.skyRgb[1], u);
  _cycleGoal.skyB = lerp(from.skyRgb[2], to.skyRgb[2], u);

  _cycleGoal.fogR = lerp(from.fogRgb[0], to.fogRgb[0], u);
  _cycleGoal.fogG = lerp(from.fogRgb[1], to.fogRgb[1], u);
  _cycleGoal.fogB = lerp(from.fogRgb[2], to.fogRgb[2], u);
  _cycleGoal.fogNear = lerp(from.fogNear, to.fogNear, u);
  _cycleGoal.fogFar = lerp(from.fogFar, to.fogFar, u);

  _cycleGoal.ambientIntensity = lerp(from.ambientIntensity, to.ambientIntensity, u);

  _cycleGoal.hemiSkyR = lerp(from.hemiSkyRgb[0], to.hemiSkyRgb[0], u);
  _cycleGoal.hemiSkyG = lerp(from.hemiSkyRgb[1], to.hemiSkyRgb[1], u);
  _cycleGoal.hemiSkyB = lerp(from.hemiSkyRgb[2], to.hemiSkyRgb[2], u);
  _cycleGoal.hemiGroundR = lerp(from.hemiGroundRgb[0], to.hemiGroundRgb[0], u);
  _cycleGoal.hemiGroundG = lerp(from.hemiGroundRgb[1], to.hemiGroundRgb[1], u);
  _cycleGoal.hemiGroundB = lerp(from.hemiGroundRgb[2], to.hemiGroundRgb[2], u);
  _cycleGoal.hemiIntensity = lerp(from.hemiIntensity, to.hemiIntensity, u);

  _cycleGoal.keyLightR = lerp(from.keyLightRgb[0], to.keyLightRgb[0], u);
  _cycleGoal.keyLightG = lerp(from.keyLightRgb[1], to.keyLightRgb[1], u);
  _cycleGoal.keyLightB = lerp(from.keyLightRgb[2], to.keyLightRgb[2], u);
  _cycleGoal.keyLightIntensity = lerp(from.keyLightIntensity, to.keyLightIntensity, u);
  _cycleGoal.keyLightPosX = lerp(from.keyLightPos[0], to.keyLightPos[0], u);
  _cycleGoal.keyLightPosY = lerp(from.keyLightPos[1], to.keyLightPos[1], u);
  _cycleGoal.keyLightPosZ = lerp(from.keyLightPos[2], to.keyLightPos[2], u);

  _cycleGoal.springGlowR = lerp(from.springGlowRgb[0], to.springGlowRgb[0], u);
  _cycleGoal.springGlowG = lerp(from.springGlowRgb[1], to.springGlowRgb[1], u);
  _cycleGoal.springGlowB = lerp(from.springGlowRgb[2], to.springGlowRgb[2], u);
  _cycleGoal.springGlowIntensity = lerp(from.springGlowIntensity, to.springGlowIntensity, u);

  _cycleGoal.celestialR = lerp(from.celestialRgb[0], to.celestialRgb[0], u);
  _cycleGoal.celestialG = lerp(from.celestialRgb[1], to.celestialRgb[1], u);
  _cycleGoal.celestialB = lerp(from.celestialRgb[2], to.celestialRgb[2], u);
  _cycleGoal.celestialHaloR = lerp(from.celestialHaloRgb[0], to.celestialHaloRgb[0], u);
  _cycleGoal.celestialHaloG = lerp(from.celestialHaloRgb[1], to.celestialHaloRgb[1], u);
  _cycleGoal.celestialHaloB = lerp(from.celestialHaloRgb[2], to.celestialHaloRgb[2], u);
  _cycleGoal.celestialPosX = lerp(from.celestialPos[0], to.celestialPos[0], u);
  _cycleGoal.celestialPosY = lerp(from.celestialPos[1], to.celestialPos[1], u);
  _cycleGoal.celestialPosZ = lerp(from.celestialPos[2], to.celestialPos[2], u);
  _cycleGoal.celestialScale = lerp(from.celestialScale, to.celestialScale, u);

  _cycleGoal.particleR = lerp(from.particleRgb[0], to.particleRgb[0], u);
  _cycleGoal.particleG = lerp(from.particleRgb[1], to.particleRgb[1], u);
  _cycleGoal.particleB = lerp(from.particleRgb[2], to.particleRgb[2], u);

  _cycleGoal.snowIntensity01 = lerp(from.snowIntensity01, to.snowIntensity01, u);
  _cycleGoal.moteIntensity01 = lerp(from.moteIntensity01, to.moteIntensity01, u);
  _cycleGoal.fireflyGlow01 = lerp(from.fireflyGlow01, to.fireflyGlow01, u);
}

function initializeParticleAndFireflySeeds(state: LivingAtmosphereState): void {
  const spanX = state.worldHalfSpanX;
  const spanZ = state.worldHalfSpanZ;
  const ceilingY = Math.max(10, state.maxHeight + 5.5);

  for (let i = 0; i < state.particleCapacity; i += 1) {
    const h0 = deterministicHash01(i * 19 + 7);
    const h1 = deterministicHash01(i * 31 + 13);
    const h2 = deterministicHash01(i * 47 + 29);
    const h3 = deterministicHash01(i * 61 + 43);
    const h4 = deterministicHash01(i * 73 + 59);

    state.particleX[i] = (h0 * 2 - 1) * spanX * 1.15;
    state.particleY[i] = 1.0 + h1 * (ceilingY - 1.0);
    state.particleZ[i] = (h2 * 2 - 1) * spanZ * 1.15;
    state.particlePhase[i] = h3 * Math.PI * 2;
    state.particleDriftRadius[i] = 0.4 + h4 * 1.1;
    state.particleFallSpeed[i] = 1.15 + h1 * 1.35;
    state.particleScale[i] = 0.65 + h0 * 0.75;
    state.particleSpin[i] = (h2 - 0.5) * 2.2;
  }

  for (let i = 0; i < state.fireflyCapacity; i += 1) {
    const h0 = deterministicHash01(i * 23 + 101);
    const h1 = deterministicHash01(i * 37 + 131);
    const h2 = deterministicHash01(i * 53 + 167);
    const h3 = deterministicHash01(i * 71 + 193);

    const anchorX = (h0 * 2 - 1) * spanX * 0.85;
    const anchorZ = (h1 * 2 - 1) * spanZ * 0.85;
    const anchorY = 1.4 + h2 * Math.max(4, state.maxHeight * 0.55);

    state.fireflyAnchorX[i] = anchorX;
    state.fireflyAnchorY[i] = anchorY;
    state.fireflyAnchorZ[i] = anchorZ;
    state.fireflyX[i] = anchorX;
    state.fireflyY[i] = anchorY;
    state.fireflyZ[i] = anchorZ;
    state.fireflyPhase[i] = h3 * Math.PI * 2;
    state.fireflyOrbitRadius[i] = 0.55 + h2 * 1.15;
    state.fireflySpeed[i] = 0.7 + h0 * 0.85;
    state.fireflyPulse01[i] = 0.5 + 0.5 * Math.sin(state.fireflyPhase[i]);
    state.fireflyActiveMask[i] = 1;
  }
}

function applyPresetImmediateToState(
  state: LivingAtmosphereState,
  preset: LivingAtmospherePresetSpec,
): void {
  writeRgbTriple(state.skyRgb, preset.skyRgb);
  writeRgbTriple(state.fogRgb, preset.fogRgb);
  writeRgbTriple(state.hemiSkyRgb, preset.hemiSkyRgb);
  writeRgbTriple(state.hemiGroundRgb, preset.hemiGroundRgb);
  writeRgbTriple(state.keyLightRgb, preset.keyLightRgb);
  writeRgbTriple(state.springGlowRgb, preset.springGlowRgb);
  writeRgbTriple(state.celestialRgb, preset.celestialRgb);
  writeRgbTriple(state.celestialHaloRgb, preset.celestialHaloRgb);
  writeRgbTriple(state.particleRgb, preset.particleRgb);

  state.fogNear = preset.fogNear;
  state.fogFar = preset.fogFar;
  state.ambientIntensity = preset.ambientIntensity;
  state.hemiIntensity = preset.hemiIntensity;
  state.keyLightIntensity = preset.keyLightIntensity;
  state.keyLightPosX = preset.keyLightPos[0];
  state.keyLightPosY = preset.keyLightPos[1];
  state.keyLightPosZ = preset.keyLightPos[2];
  state.springGlowIntensity = preset.springGlowIntensity;
  state.celestialPosX = preset.celestialPos[0];
  state.celestialPosY = preset.celestialPos[1];
  state.celestialPosZ = preset.celestialPos[2];
  state.celestialScale = preset.celestialScale;
  state.snowIntensity01 = preset.snowIntensity01;
  state.moteIntensity01 = preset.moteIntensity01;
  state.fireflyGlow01 = preset.fireflyGlow01;
}

export function createLivingAtmosphereState(
  grid: LivingTerrainGrid,
  initialPreset: LivingAtmospherePresetId = 'golden_day',
): LivingAtmosphereState {
  const width = Math.max(2, Math.floor(Number.isFinite(grid?.width) ? grid.width : 16));
  const height = Math.max(2, Math.floor(Number.isFinite(grid?.height) ? grid.height : 16));
  const cellSize = sanitizePositive(grid?.cellSize, 1.15, 32);
  const maxHeight = sanitizePositive(grid?.maxHeight, 12, 128);
  const safePreset = sanitizeLivingAtmospherePresetId(initialPreset, 'golden_day');
  const spec = LIVING_ATMOSPHERE_PRESETS[safePreset];

  const worldHalfSpanX = Math.max(4, ((width - 1) * cellSize) * 0.5);
  const worldHalfSpanZ = Math.max(4, ((height - 1) * cellSize) * 0.5);

  const state: LivingAtmosphereState = {
    width,
    height,
    cellSize,
    worldHalfSpanX,
    worldHalfSpanZ,
    maxHeight,
    particleCapacity: MAX_ATMOSPHERE_PARTICLES,
    fireflyCapacity: MAX_TWILIGHT_FIREFLIES,

    targetPreset: safePreset,
    autoCycle: false,
    cyclePhase01:
      safePreset === 'golden_day' ? 0 : safePreset === 'amber_sunset' ? 1 / 3 : 2 / 3,
    cycleDurationSec: DEFAULT_ATMOSPHERE_CYCLE_DURATION_SEC,
    elapsedSimTime: 0,
    tick: 0,

    skyRgb: new Float32Array(3),
    fogRgb: new Float32Array(3),
    hemiSkyRgb: new Float32Array(3),
    hemiGroundRgb: new Float32Array(3),
    keyLightRgb: new Float32Array(3),
    springGlowRgb: new Float32Array(3),
    celestialRgb: new Float32Array(3),
    celestialHaloRgb: new Float32Array(3),
    particleRgb: new Float32Array(3),

    fogNear: spec.fogNear,
    fogFar: spec.fogFar,
    ambientIntensity: spec.ambientIntensity,
    hemiIntensity: spec.hemiIntensity,
    keyLightIntensity: spec.keyLightIntensity,
    keyLightPosX: spec.keyLightPos[0],
    keyLightPosY: spec.keyLightPos[1],
    keyLightPosZ: spec.keyLightPos[2],
    springGlowIntensity: spec.springGlowIntensity,
    celestialPosX: spec.celestialPos[0],
    celestialPosY: spec.celestialPos[1],
    celestialPosZ: spec.celestialPos[2],
    celestialScale: spec.celestialScale,
    snowIntensity01: spec.snowIntensity01,
    moteIntensity01: spec.moteIntensity01,
    fireflyGlow01: spec.fireflyGlow01,

    particleX: new Float32Array(MAX_ATMOSPHERE_PARTICLES),
    particleY: new Float32Array(MAX_ATMOSPHERE_PARTICLES),
    particleZ: new Float32Array(MAX_ATMOSPHERE_PARTICLES),
    particlePhase: new Float32Array(MAX_ATMOSPHERE_PARTICLES),
    particleDriftRadius: new Float32Array(MAX_ATMOSPHERE_PARTICLES),
    particleFallSpeed: new Float32Array(MAX_ATMOSPHERE_PARTICLES),
    particleScale: new Float32Array(MAX_ATMOSPHERE_PARTICLES),
    particleSpin: new Float32Array(MAX_ATMOSPHERE_PARTICLES),
    activeWeatherParticleCount: 0,

    fireflyAnchorX: new Float32Array(MAX_TWILIGHT_FIREFLIES),
    fireflyAnchorY: new Float32Array(MAX_TWILIGHT_FIREFLIES),
    fireflyAnchorZ: new Float32Array(MAX_TWILIGHT_FIREFLIES),
    fireflyX: new Float32Array(MAX_TWILIGHT_FIREFLIES),
    fireflyY: new Float32Array(MAX_TWILIGHT_FIREFLIES),
    fireflyZ: new Float32Array(MAX_TWILIGHT_FIREFLIES),
    fireflyPhase: new Float32Array(MAX_TWILIGHT_FIREFLIES),
    fireflyOrbitRadius: new Float32Array(MAX_TWILIGHT_FIREFLIES),
    fireflySpeed: new Float32Array(MAX_TWILIGHT_FIREFLIES),
    fireflyPulse01: new Float32Array(MAX_TWILIGHT_FIREFLIES),
    fireflyActiveMask: new Uint8Array(MAX_TWILIGHT_FIREFLIES),
    activeFireflyCount: 0,
  };

  applyPresetImmediateToState(state, spec);
  initializeParticleAndFireflySeeds(state);
  return state;
}

export function setLivingAtmospherePreset(
  state: LivingAtmosphereState | null,
  presetId: unknown,
  options?: { immediate?: boolean; disableAutoCycle?: boolean },
): LivingAtmospherePresetId {
  const safePreset = sanitizeLivingAtmospherePresetId(presetId, 'golden_day');
  if (!state) return safePreset;

  state.targetPreset = safePreset;
  if (options?.disableAutoCycle !== false) {
    state.autoCycle = false;
  }
  state.cyclePhase01 =
    safePreset === 'golden_day' ? 0 : safePreset === 'amber_sunset' ? 1 / 3 : 2 / 3;

  if (options?.immediate) {
    applyPresetImmediateToState(state, LIVING_ATMOSPHERE_PRESETS[safePreset]);
  }
  return safePreset;
}

export function setLivingAtmosphereAutoCycle(
  state: LivingAtmosphereState | null,
  enabled: boolean,
): boolean {
  if (!state) return false;
  state.autoCycle = Boolean(enabled);
  return state.autoCycle;
}

export function createLivingAtmosphereSnapshot(
  state: LivingAtmosphereState | null,
): LivingAtmosphereSnapshot {
  if (!state) {
    return {
      schemaVersion: LIVING_ATMOSPHERE_SCHEMA_VERSION,
      presetId: 'golden_day',
      autoCycle: false,
      cyclePhase01: 0,
    };
  }
  return {
    schemaVersion: LIVING_ATMOSPHERE_SCHEMA_VERSION,
    presetId: sanitizeLivingAtmospherePresetId(state.targetPreset, 'golden_day'),
    autoCycle: Boolean(state.autoCycle),
    cyclePhase01: clamp01(state.cyclePhase01),
  };
}

export function restoreLivingAtmosphereSnapshot(
  state: LivingAtmosphereState | null,
  snapshot: unknown,
  immediate = true,
): boolean {
  if (!state || !snapshot || typeof snapshot !== 'object') {
    return false;
  }
  const raw = snapshot as Partial<LivingAtmosphereSnapshot>;
  const safePreset = sanitizeLivingAtmospherePresetId(raw.presetId, 'golden_day');
  state.targetPreset = safePreset;
  state.autoCycle = Boolean(raw.autoCycle);
  state.cyclePhase01 =
    typeof raw.cyclePhase01 === 'number' && Number.isFinite(raw.cyclePhase01)
      ? ((raw.cyclePhase01 % 1) + 1) % 1
      : safePreset === 'golden_day'
        ? 0
        : safePreset === 'amber_sunset'
          ? 1 / 3
          : 2 / 3;
  if (immediate) {
    applyPresetImmediateToState(state, LIVING_ATMOSPHERE_PRESETS[safePreset]);
  }
  return true;
}

export function resetLivingAtmosphereState(
  state: LivingAtmosphereState | null,
  presetId: LivingAtmospherePresetId = 'golden_day',
): void {
  if (!state) return;
  const safePreset = sanitizeLivingAtmospherePresetId(presetId, 'golden_day');
  state.targetPreset = safePreset;
  state.autoCycle = false;
  state.cyclePhase01 =
    safePreset === 'golden_day' ? 0 : safePreset === 'amber_sunset' ? 1 / 3 : 2 / 3;
  state.elapsedSimTime = 0;
  state.tick = 0;
  state.activeWeatherParticleCount = 0;
  state.activeFireflyCount = 0;
  applyPresetImmediateToState(state, LIVING_ATMOSPHERE_PRESETS[safePreset]);
  initializeParticleAndFireflySeeds(state);
}

export function disposeLivingAtmosphereState(state: LivingAtmosphereState | null): void {
  if (!state) return;
  state.activeWeatherParticleCount = 0;
  state.activeFireflyCount = 0;
  state.fireflyActiveMask.fill(0);
  state.particleScale.fill(0);
  state.fireflyPulse01.fill(0);
  state.elapsedSimTime = 0;
  state.tick = 0;
}

export function disposeLivingAtmosphereResources(
  ...resources: Array<{ dispose?: () => void } | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}

function updateFireflyAnchorsFromMoisture(
  grid: LivingTerrainGrid,
  moisture: LivingSoilMoistureState | null | undefined,
  state: LivingAtmosphereState,
): void {
  if (
    !moisture ||
    moisture.width !== grid.width ||
    moisture.height !== grid.height ||
    moisture.floraCount <= 0
  ) {
    return;
  }

  const floraCount = Math.min(
    moisture.floraCount,
    moisture.floraCellX.length,
    moisture.floraCellZ.length,
  );
  if (floraCount <= 0) return;

  const halfX = ((grid.width - 1) * grid.cellSize) * 0.5;
  const halfZ = ((grid.height - 1) * grid.cellSize) * 0.5;

  for (let i = 0; i < state.fireflyCapacity; i += 1) {
    const floraIndex = (i * 5) % floraCount;
    const cx = moisture.floraCellX[floraIndex];
    const cz = moisture.floraCellZ[floraIndex];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const idx = cz * grid.width + cx;
    const rawH = grid.heights[idx];
    const terrainY = Number.isFinite(rawH) ? rawH : 0;

    state.fireflyAnchorX[i] = cx * grid.cellSize - halfX;
    state.fireflyAnchorZ[i] = cz * grid.cellSize - halfZ;
    state.fireflyAnchorY[i] = terrainY + 0.9 + (i % 4) * 0.42;
  }
}

/**
 * Advances living atmosphere lighting, fog, celestial arc, snowfall/mote drift,
 * and twilight firefly motion completely in-place with zero heap allocations.
 */
export function stepLivingAtmosphere(
  grid: LivingTerrainGrid,
  state: LivingAtmosphereState,
  deltaSec: number,
  options?: StepLivingAtmosphereOptions,
): boolean {
  if (
    !grid ||
    !state ||
    !Number.isFinite(deltaSec) ||
    deltaSec <= 0 ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return false;
  }

  const maxDt = sanitizePositive(options?.maxDeltaSec, MAX_ATMOSPHERE_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDt);
  const blendSpeed = sanitizePositive(options?.blendSpeed, DEFAULT_ATMOSPHERE_BLEND_SPEED, 30);
  const reducedMotion = Boolean(options?.prefersReducedMotion);

  state.elapsedSimTime += reducedMotion ? dt * 0.15 : dt;
  state.tick += 1;

  if (state.autoCycle && !reducedMotion) {
    const duration = sanitizePositive(
      state.cycleDurationSec,
      DEFAULT_ATMOSPHERE_CYCLE_DURATION_SEC,
      600,
    );
    state.cyclePhase01 = (state.cyclePhase01 + dt / duration) % 1;
    const segmentFloat = state.cyclePhase01 * 3;
    const segmentIndex = Math.floor(segmentFloat) % 3;
    const segmentT = segmentFloat - Math.floor(segmentFloat);
    const fromId = LIVING_ATMOSPHERE_PRESET_ORDER[segmentIndex];
    const toId = LIVING_ATMOSPHERE_PRESET_ORDER[(segmentIndex + 1) % 3];
    state.targetPreset = segmentT < 0.5 ? fromId : toId;
    populateGoalFromSpecs(
      LIVING_ATMOSPHERE_PRESETS[fromId],
      LIVING_ATMOSPHERE_PRESETS[toId],
      segmentT,
    );
  } else {
    const spec = LIVING_ATMOSPHERE_PRESETS[sanitizeLivingAtmospherePresetId(state.targetPreset)];
    populateGoalFromSpecs(spec, spec, 0);
  }

  const effectiveBlendSpeed = reducedMotion ? Math.max(blendSpeed * 2.5, 8) : blendSpeed;
  const alpha = clamp01(1 - Math.exp(-effectiveBlendSpeed * dt));

  dampRgbInPlace(state.skyRgb, _cycleGoal.skyR, _cycleGoal.skyG, _cycleGoal.skyB, alpha);
  dampRgbInPlace(state.fogRgb, _cycleGoal.fogR, _cycleGoal.fogG, _cycleGoal.fogB, alpha);
  dampRgbInPlace(
    state.hemiSkyRgb,
    _cycleGoal.hemiSkyR,
    _cycleGoal.hemiSkyG,
    _cycleGoal.hemiSkyB,
    alpha,
  );
  dampRgbInPlace(
    state.hemiGroundRgb,
    _cycleGoal.hemiGroundR,
    _cycleGoal.hemiGroundG,
    _cycleGoal.hemiGroundB,
    alpha,
  );
  dampRgbInPlace(
    state.keyLightRgb,
    _cycleGoal.keyLightR,
    _cycleGoal.keyLightG,
    _cycleGoal.keyLightB,
    alpha,
  );
  dampRgbInPlace(
    state.springGlowRgb,
    _cycleGoal.springGlowR,
    _cycleGoal.springGlowG,
    _cycleGoal.springGlowB,
    alpha,
  );
  dampRgbInPlace(
    state.celestialRgb,
    _cycleGoal.celestialR,
    _cycleGoal.celestialG,
    _cycleGoal.celestialB,
    alpha,
  );
  dampRgbInPlace(
    state.celestialHaloRgb,
    _cycleGoal.celestialHaloR,
    _cycleGoal.celestialHaloG,
    _cycleGoal.celestialHaloB,
    alpha,
  );
  dampRgbInPlace(
    state.particleRgb,
    _cycleGoal.particleR,
    _cycleGoal.particleG,
    _cycleGoal.particleB,
    alpha,
  );

  state.fogNear = dampScalar(state.fogNear, _cycleGoal.fogNear, alpha);
  state.fogFar = dampScalar(state.fogFar, _cycleGoal.fogFar, alpha);
  state.ambientIntensity = dampScalar(state.ambientIntensity, _cycleGoal.ambientIntensity, alpha);
  state.hemiIntensity = dampScalar(state.hemiIntensity, _cycleGoal.hemiIntensity, alpha);
  state.keyLightIntensity = dampScalar(
    state.keyLightIntensity,
    _cycleGoal.keyLightIntensity,
    alpha,
  );
  state.keyLightPosX = dampScalar(state.keyLightPosX, _cycleGoal.keyLightPosX, alpha);
  state.keyLightPosY = dampScalar(state.keyLightPosY, _cycleGoal.keyLightPosY, alpha);
  state.keyLightPosZ = dampScalar(state.keyLightPosZ, _cycleGoal.keyLightPosZ, alpha);
  state.springGlowIntensity = dampScalar(
    state.springGlowIntensity,
    _cycleGoal.springGlowIntensity,
    alpha,
  );
  state.celestialPosX = dampScalar(state.celestialPosX, _cycleGoal.celestialPosX, alpha);
  state.celestialPosY = dampScalar(state.celestialPosY, _cycleGoal.celestialPosY, alpha);
  state.celestialPosZ = dampScalar(state.celestialPosZ, _cycleGoal.celestialPosZ, alpha);
  state.celestialScale = dampScalar(state.celestialScale, _cycleGoal.celestialScale, alpha);
  state.snowIntensity01 = clamp01(dampScalar(state.snowIntensity01, _cycleGoal.snowIntensity01, alpha));
  state.moteIntensity01 = clamp01(dampScalar(state.moteIntensity01, _cycleGoal.moteIntensity01, alpha));
  state.fireflyGlow01 = clamp01(dampScalar(state.fireflyGlow01, _cycleGoal.fireflyGlow01, alpha));

  // Refresh firefly anchors periodically from living shoreline moisture when available
  if (options?.moisture && (state.tick === 1 || state.tick % 20 === 0)) {
    updateFireflyAnchorsFromMoisture(grid, options.moisture, state);
  }

  // Advance weather particles (snowflakes falling or sunlit motes drifting gently)
  const weatherStrength = Math.max(state.snowIntensity01, state.moteIntensity01);
  const desiredWeatherCount =
    weatherStrength <= 0.03
      ? 0
      : Math.min(
          state.particleCapacity,
          Math.max(12, Math.round(state.particleCapacity * weatherStrength)),
        );
  state.activeWeatherParticleCount = desiredWeatherCount;

  const spanX = state.worldHalfSpanX * 1.18;
  const spanZ = state.worldHalfSpanZ * 1.18;
  const ceilingY = Math.max(10, state.maxHeight + 5.5);
  const floorY = 0.25;
  const isSnowDominant = state.snowIntensity01 >= state.moteIntensity01;
  const motionScale = reducedMotion ? 0 : 1;

  for (let i = 0; i < desiredWeatherCount; i += 1) {
    const phase = state.particlePhase[i];
    const drift = state.particleDriftRadius[i];

    if (motionScale > 0) {
      if (isSnowDominant) {
        const fallSpeed = state.particleFallSpeed[i] * (0.75 + state.snowIntensity01 * 0.65);
        state.particleY[i] -= fallSpeed * dt;
        state.particleX[i] += Math.sin(state.elapsedSimTime * 0.9 + phase) * drift * 0.45 * dt;
        state.particleZ[i] += Math.cos(state.elapsedSimTime * 0.75 + phase * 1.3) * drift * 0.35 * dt;

        if (state.particleY[i] < floorY) {
          state.particleY[i] = ceilingY - (floorY - state.particleY[i]) % 2.5;
          const wrapHashX = deterministicHash01(i * 17 + state.tick * 7);
          const wrapHashZ = deterministicHash01(i * 29 + state.tick * 11);
          state.particleX[i] = (wrapHashX * 2 - 1) * spanX;
          state.particleZ[i] = (wrapHashZ * 2 - 1) * spanZ;
        }
      } else {
        // Gentle buoyant pollen / sunset dust motes
        state.particleY[i] += Math.sin(state.elapsedSimTime * 0.7 + phase) * 0.32 * dt;
        state.particleX[i] += Math.cos(state.elapsedSimTime * 0.55 + phase) * drift * 0.28 * dt;
        state.particleZ[i] += Math.sin(state.elapsedSimTime * 0.48 + phase * 1.2) * drift * 0.24 * dt;

        if (state.particleY[i] < floorY + 0.6) {
          state.particleY[i] = floorY + 0.6;
        } else if (state.particleY[i] > ceilingY) {
          state.particleY[i] = ceilingY - 0.5;
        }
      }

      if (state.particleX[i] < -spanX) state.particleX[i] = spanX;
      else if (state.particleX[i] > spanX) state.particleX[i] = -spanX;

      if (state.particleZ[i] < -spanZ) state.particleZ[i] = spanZ;
      else if (state.particleZ[i] > spanZ) state.particleZ[i] = -spanZ;
    }
  }

  // Advance twilight fireflies (emerge cleanly at sunset & snowy night)
  const desiredFireflyCount =
    state.fireflyGlow01 <= 0.04
      ? 0
      : Math.min(
          state.fireflyCapacity,
          Math.max(4, Math.round(state.fireflyCapacity * state.fireflyGlow01)),
        );
  state.activeFireflyCount = desiredFireflyCount;

  for (let i = 0; i < state.fireflyCapacity; i += 1) {
    if (i >= desiredFireflyCount) {
      state.fireflyActiveMask[i] = 0;
      state.fireflyPulse01[i] = 0;
      continue;
    }
    state.fireflyActiveMask[i] = 1;
    const speed = state.fireflySpeed[i];
    const radius = state.fireflyOrbitRadius[i];

    if (motionScale > 0) {
      state.fireflyPhase[i] += speed * dt;
    }

    const angle = state.fireflyPhase[i];
    const offsetScale = reducedMotion ? 0.35 : 1;
    state.fireflyX[i] = state.fireflyAnchorX[i] + Math.cos(angle) * radius * offsetScale;
    state.fireflyZ[i] = state.fireflyAnchorZ[i] + Math.sin(angle * 1.15) * radius * 0.85 * offsetScale;
    state.fireflyY[i] =
      state.fireflyAnchorY[i] + Math.sin(angle * 1.8 + i * 0.7) * 0.38 * offsetScale;
    state.fireflyPulse01[i] = reducedMotion
      ? state.fireflyGlow01 * 0.8
      : state.fireflyGlow01 * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(angle * 2.4 + i)));
  }

  return true;
}

// Reusable pre-allocated Three.js math helpers (zero GC inside render loop)
const _scratchPos = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchEuler = new THREE.Euler();
const _scratchScale = new THREE.Vector3();
const _scratchMat = new THREE.Matrix4();

/**
 * Writes weather particle transforms (snow crystals or golden motes) directly into
 * a pre-allocated InstancedMesh matrix buffer. Zero heap allocations.
 */
export function writeAtmosphereWeatherParticleMatrices(
  state: LivingAtmosphereState,
  matrices: Float32Array,
  options?: WriteAtmosphereMatricesOptions,
): number {
  if (!state || !(matrices instanceof Float32Array) || matrices.length < MATRIX_ELEMENT_COUNT) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeWeatherParticleCount, state.particleCapacity, maxSlots);
  if (count <= 0) return 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const snowWeight = state.snowIntensity01;
  const moteWeight = state.moteIntensity01;
  const strength = clamp01(Math.max(snowWeight, moteWeight));
  const baseRadius = 0.065 + snowWeight * 0.055;
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const px = state.particleX[i];
    const py = state.particleY[i];
    const pz = state.particleZ[i];
    if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) {
      continue;
    }

    const scale = clampRange(state.particleScale[i] * baseRadius * (0.5 + 0.5 * strength), 0.02, 0.26);
    const spin = state.particleSpin[i] * t + state.particlePhase[i];
    const flattenY = snowWeight > 0.35 ? 0.55 : 1.0;

    _scratchPos.set(px, py, pz);
    _scratchEuler.set(spin * 0.65, spin, spin * 0.4);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(scale, scale * flattenY, scale);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes twilight firefly transforms directly into a pre-allocated InstancedMesh
 * matrix buffer. Zero heap allocations.
 */
export function writeTwilightFireflyMatrices(
  state: LivingAtmosphereState,
  matrices: Float32Array,
  options?: WriteAtmosphereMatricesOptions,
): number {
  if (!state || !(matrices instanceof Float32Array) || matrices.length < MATRIX_ELEMENT_COUNT) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeFireflyCount, state.fireflyCapacity, maxSlots);
  if (count <= 0) return 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    if (state.fireflyActiveMask[i] === 0) continue;
    const px = state.fireflyX[i];
    const py = state.fireflyY[i];
    const pz = state.fireflyZ[i];
    const pulse = clamp01(state.fireflyPulse01[i]);
    if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz) || pulse <= 0.02) {
      continue;
    }

    const scale = clampRange(0.055 + pulse * 0.095, 0.03, 0.18);
    _scratchPos.set(px, py, pz);
    _scratchEuler.set(0, t * 1.4 + i, 0);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(scale, scale * 1.25, scale);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function sampleLivingAtmosphereSummary(
  state: LivingAtmosphereState | null,
): LivingAtmosphereSummary {
  if (!state) {
    return {
      targetPreset: 'golden_day',
      autoCycle: false,
      cyclePhase01: 0,
      snowIntensity01: 0,
      moteIntensity01: 0,
      fireflyGlow01: 0,
      activeWeatherParticleCount: 0,
      activeFireflyCount: 0,
      keyLightElevationDeg: 0,
    };
  }

  const horiz = Math.hypot(state.keyLightPosX, state.keyLightPosZ);
  const elevationRad = Math.atan2(state.keyLightPosY, Math.max(0.001, horiz));
  const elevationDeg = clampRange((elevationRad * 180) / Math.PI, 0, 90);

  return {
    targetPreset: sanitizeLivingAtmospherePresetId(state.targetPreset, 'golden_day'),
    autoCycle: Boolean(state.autoCycle),
    cyclePhase01: clamp01(state.cyclePhase01),
    snowIntensity01: clamp01(state.snowIntensity01),
    moteIntensity01: clamp01(state.moteIntensity01),
    fireflyGlow01: clamp01(state.fireflyGlow01),
    activeWeatherParticleCount: Math.max(0, state.activeWeatherParticleCount | 0),
    activeFireflyCount: Math.max(0, state.activeFireflyCount | 0),
    keyLightElevationDeg: Number.isFinite(elevationDeg) ? elevationDeg : 0,
  };
}
