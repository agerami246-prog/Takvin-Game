import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingSpringPlacementState } from './livingSpringPlacementEngine';
import type { LivingDayNightPaletteState } from './livingDayNightPaletteEngine';
import type { LivingAtmosphereState } from './livingAtmosphereLightingEngine';
import { sampleBilinearTerrainHeight } from './terraformingPreviewZoning';

const MATRIX_ELEMENT_COUNT = 16;
const COLOR_ELEMENT_COUNT = 3;

export const LUMINOUS_FIREFLIES_SCHEMA_VERSION = 2 as const;

export const MAX_OBELISK_MOTES = 32;
export const MAX_SPRING_FIREFLIES = 48;
export const MAX_LUMINOUS_DELTA_SEC = 0.25;
export const DEFAULT_OBELISK_HEIGHT = 4.2;

/** Palette of warm golden amber tones for ancient obelisk motes */
export const OBELISK_MOTE_PALETTE = [
  [1.0, 0.84, 0.12], // Radiance gold
  [1.0, 0.93, 0.42], // Sunburst core
  [0.98, 0.72, 0.08], // Deep amber gold
  [1.0, 0.98, 0.76], // Stellar gold highlight
] as const;

/** Palette of vibrant bio-luminescent turquoise and aquamarine tones for spring fireflies */
export const SPRING_FIREFLY_PALETTE = [
  [0.24, 0.95, 0.84], // Luminous turquoise
  [0.15, 0.88, 0.75], // Emerald-cyan
  [0.32, 1.0, 0.92], // Celestial bright aquamarine
  [0.09, 0.82, 0.96], // Deep lagoon cyan
] as const;

export interface LivingLuminousFirefliesOptions {
  enabled?: boolean;
  obeliskAnchor?: readonly [number, number, number];
  obeliskHeight?: number;
  initialTime?: number;
  initialSurge?: number;
}

export interface StepLuminousFirefliesOptions {
  dayNight?: LivingDayNightPaletteState | null;
  atmosphere?: LivingAtmosphereState | null;
  springs?: LivingSpringPlacementState | null;
  prefersReducedMotion?: boolean;
}

export interface WriteLuminousTransformOptions {
  prefersReducedMotion?: boolean;
  scaleMultiplier?: number;
}

export interface LivingLuminousFirefliesState {
  readonly schemaVersion: 2;
  enabled: boolean;
  timeSeconds: number;
  pulseSurge01: number;

  // Obelisk Anchor
  obeliskAnchorX: number;
  obeliskAnchorY: number;
  obeliskAnchorZ: number;
  obeliskHeight: number;

  // Global metric state
  activeObeliskMoteCount: number;
  activeFireflyCount: number;
  averageGlow01: number;
  ambientNightBoost01: number;

  // --- Buffers for Golden Obelisk Motes ---
  moteBaseRadius: Float32Array;
  moteRadiusAmp: Float32Array;
  moteOrbitSpeed: Float32Array;
  moteBaseHeight: Float32Array;
  moteHeightAmp: Float32Array;
  moteRadialFreq: Float32Array;
  moteHeightFreq: Float32Array;
  motePhase: Float32Array;
  moteBaseScale: Float32Array;
  moteColorR: Float32Array;
  moteColorG: Float32Array;
  moteColorB: Float32Array;

  moteWorldX: Float32Array;
  moteWorldY: Float32Array;
  moteWorldZ: Float32Array;
  moteScale: Float32Array;
  moteGlow: Float32Array;

  // --- Buffers for Turquoise Spring Fireflies ---
  fireflySpringIndex: Int16Array;
  fireflyBaseRadius: Float32Array;
  fireflyFreqX: Float32Array;
  fireflyFreqY: Float32Array;
  fireflyFreqZ: Float32Array;
  fireflyPhaseX: Float32Array;
  fireflyPhaseY: Float32Array;
  fireflyPhaseZ: Float32Array;
  fireflyBaseHeight: Float32Array;
  fireflyHeightAmp: Float32Array;
  fireflyPulseFreq: Float32Array;
  fireflyPulsePhase: Float32Array;
  fireflyBaseScale: Float32Array;
  fireflyColorR: Float32Array;
  fireflyColorG: Float32Array;
  fireflyColorB: Float32Array;

  fireflyWorldX: Float32Array;
  fireflyWorldY: Float32Array;
  fireflyWorldZ: Float32Array;
  fireflyScale: Float32Array;
  fireflyGlow: Float32Array;
}

export interface LivingLuminousFirefliesSummary {
  readonly enabled: boolean;
  readonly activeMoteCount: number;
  readonly activeFireflyCount: number;
  readonly obeliskMoteCount: number;
  readonly fireflyCount: number;
  readonly totalParticleCount: number;
  readonly averageGlow01: number;
  readonly averageGlowPercent: number;
  readonly obeliskAnchorX: number;
  readonly obeliskAnchorY: number;
  readonly obeliskAnchorZ: number;
  readonly ambientNightBoost01: number;
}

export interface LivingLuminousFirefliesSnapshot {
  readonly schemaVersion: 2;
  readonly enabled: boolean;
  readonly timeSeconds: number;
  readonly pulseSurge01: number;
  readonly obeliskAnchorX: number;
  readonly obeliskAnchorY: number;
  readonly obeliskAnchorZ: number;
  readonly obeliskHeight: number;
}

// Scratch objects for zero-allocation Three.js transform & color generation
const scratchPosition = new THREE.Vector3();
const scratchRotation = new THREE.Euler();
const scratchQuaternion = new THREE.Quaternion();
const scratchScale = new THREE.Vector3();
const scratchMatrix = new THREE.Matrix4();
const scratchColor = new THREE.Color();

function pseudoDeterministicUnit(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Creates initial deterministic state for the ancient obelisk golden motes
 * and bio-luminescent turquoise spring fireflies.
 */
export function createLivingLuminousFirefliesState(
  grid: LivingTerrainGrid,
  options: LivingLuminousFirefliesOptions = {},
): LivingLuminousFirefliesState {
  const enabled = options.enabled ?? true;
  const initialTime = Number.isFinite(options.initialTime) ? (options.initialTime as number) : 0;
  const initialSurge = Number.isFinite(options.initialSurge)
    ? Math.max(0, Math.min(1, options.initialSurge as number))
    : 0;

  // Determine ground anchor for central obelisk
  let obeliskX = 0.5;
  let obeliskZ = -0.5;
  let obeliskY = 2.4;
  const obeliskHeight = Number.isFinite(options.obeliskHeight) && (options.obeliskHeight as number) > 0.5
    ? (options.obeliskHeight as number)
    : DEFAULT_OBELISK_HEIGHT;

  if (options.obeliskAnchor && options.obeliskAnchor.length >= 3) {
    if (Number.isFinite(options.obeliskAnchor[0])) obeliskX = options.obeliskAnchor[0];
    if (Number.isFinite(options.obeliskAnchor[1])) obeliskY = options.obeliskAnchor[1];
    if (Number.isFinite(options.obeliskAnchor[2])) obeliskZ = options.obeliskAnchor[2];
  } else if (grid && grid.heights && grid.width > 0 && grid.height > 0) {
    const groundY = sampleBilinearTerrainHeight(grid, obeliskX, obeliskZ);
    if (Number.isFinite(groundY)) {
      obeliskY = groundY;
    }
  }

  // Allocate typed arrays
  const moteBaseRadius = new Float32Array(MAX_OBELISK_MOTES);
  const moteRadiusAmp = new Float32Array(MAX_OBELISK_MOTES);
  const moteOrbitSpeed = new Float32Array(MAX_OBELISK_MOTES);
  const moteBaseHeight = new Float32Array(MAX_OBELISK_MOTES);
  const moteHeightAmp = new Float32Array(MAX_OBELISK_MOTES);
  const moteRadialFreq = new Float32Array(MAX_OBELISK_MOTES);
  const moteHeightFreq = new Float32Array(MAX_OBELISK_MOTES);
  const motePhase = new Float32Array(MAX_OBELISK_MOTES);
  const moteBaseScale = new Float32Array(MAX_OBELISK_MOTES);
  const moteColorR = new Float32Array(MAX_OBELISK_MOTES);
  const moteColorG = new Float32Array(MAX_OBELISK_MOTES);
  const moteColorB = new Float32Array(MAX_OBELISK_MOTES);

  const moteWorldX = new Float32Array(MAX_OBELISK_MOTES);
  const moteWorldY = new Float32Array(MAX_OBELISK_MOTES);
  const moteWorldZ = new Float32Array(MAX_OBELISK_MOTES);
  const moteScale = new Float32Array(MAX_OBELISK_MOTES);
  const moteGlow = new Float32Array(MAX_OBELISK_MOTES);

  for (let i = 0; i < MAX_OBELISK_MOTES; i += 1) {
    const tier = i % 3; // 0: inner intimate swirl, 1: mid vortex, 2: outer aura
    const r1 = pseudoDeterministicUnit(i * 13.7 + 1.1);
    const r2 = pseudoDeterministicUnit(i * 19.3 + 3.7);
    const r3 = pseudoDeterministicUnit(i * 29.1 + 7.3);
    const r4 = pseudoDeterministicUnit(i * 37.9 + 11.2);

    const baseRadius = tier === 0 ? 0.75 + r1 * 0.45 : tier === 1 ? 1.35 + r1 * 0.65 : 2.1 + r1 * 0.85;
    moteBaseRadius[i] = baseRadius;
    moteRadiusAmp[i] = 0.15 + r2 * 0.22;
    // Alternate direction and speeds
    const dir = i % 2 === 0 ? 1 : -1;
    moteOrbitSpeed[i] = dir * (0.65 + r3 * 0.95) * (tier === 0 ? 1.25 : tier === 1 ? 0.95 : 0.72);

    // Height span along obelisk shaft & apex crystal
    moteBaseHeight[i] = 0.65 + (i / MAX_OBELISK_MOTES) * (obeliskHeight + 0.6);
    moteHeightAmp[i] = 0.18 + r4 * 0.28;
    moteRadialFreq[i] = 1.1 + r2 * 1.5;
    moteHeightFreq[i] = 0.85 + r3 * 1.4;
    motePhase[i] = (i / MAX_OBELISK_MOTES) * Math.PI * 2;
    moteBaseScale[i] = 0.055 + r1 * 0.035;

    const paletteIndex = i % OBELISK_MOTE_PALETTE.length;
    const color = OBELISK_MOTE_PALETTE[paletteIndex];
    moteColorR[i] = color[0];
    moteColorG[i] = color[1];
    moteColorB[i] = color[2];

    moteWorldX[i] = obeliskX;
    moteWorldY[i] = obeliskY + moteBaseHeight[i];
    moteWorldZ[i] = obeliskZ;
    moteScale[i] = moteBaseScale[i];
    moteGlow[i] = 0.8;
  }

  // Buffers for Spring Fireflies
  const fireflySpringIndex = new Int16Array(MAX_SPRING_FIREFLIES);
  const fireflyBaseRadius = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyFreqX = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyFreqY = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyFreqZ = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyPhaseX = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyPhaseY = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyPhaseZ = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyBaseHeight = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyHeightAmp = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyPulseFreq = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyPulsePhase = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyBaseScale = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyColorR = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyColorG = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyColorB = new Float32Array(MAX_SPRING_FIREFLIES);

  const fireflyWorldX = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyWorldY = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyWorldZ = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyScale = new Float32Array(MAX_SPRING_FIREFLIES);
  const fireflyGlow = new Float32Array(MAX_SPRING_FIREFLIES);

  for (let j = 0; j < MAX_SPRING_FIREFLIES; j += 1) {
    const r1 = pseudoDeterministicUnit(j * 17.3 + 5.1);
    const r2 = pseudoDeterministicUnit(j * 23.7 + 9.3);
    const r3 = pseudoDeterministicUnit(j * 31.9 + 13.7);
    const r4 = pseudoDeterministicUnit(j * 41.3 + 17.9);

    fireflySpringIndex[j] = 0;
    fireflyBaseRadius[j] = 0.75 + r1 * 2.35;
    fireflyFreqX[j] = 0.55 + r2 * 0.75;
    fireflyFreqY[j] = 0.85 + r3 * 0.95;
    fireflyFreqZ[j] = 0.45 + r4 * 0.85;

    fireflyPhaseX[j] = (j / MAX_SPRING_FIREFLIES) * Math.PI * 2;
    fireflyPhaseY[j] = r2 * Math.PI * 2;
    fireflyPhaseZ[j] = (r3 + 0.5) * Math.PI * 2;

    fireflyBaseHeight[j] = 0.45 + r1 * 0.95;
    fireflyHeightAmp[j] = 0.22 + r2 * 0.32;
    fireflyPulseFreq[j] = 1.35 + r3 * 1.85;
    fireflyPulsePhase[j] = r4 * Math.PI * 2;
    fireflyBaseScale[j] = 0.05 + r1 * 0.032;

    const paletteIndex = j % SPRING_FIREFLY_PALETTE.length;
    const color = SPRING_FIREFLY_PALETTE[paletteIndex];
    fireflyColorR[j] = color[0];
    fireflyColorG[j] = color[1];
    fireflyColorB[j] = color[2];

    fireflyWorldX[j] = 0;
    fireflyWorldY[j] = 2;
    fireflyWorldZ[j] = 0;
    fireflyScale[j] = fireflyBaseScale[j];
    fireflyGlow[j] = 0.8;
  }

  const state: LivingLuminousFirefliesState = {
    schemaVersion: LUMINOUS_FIREFLIES_SCHEMA_VERSION,
    enabled,
    timeSeconds: initialTime,
    pulseSurge01: initialSurge,
    obeliskAnchorX: obeliskX,
    obeliskAnchorY: obeliskY,
    obeliskAnchorZ: obeliskZ,
    obeliskHeight,
    activeObeliskMoteCount: MAX_OBELISK_MOTES,
    activeFireflyCount: MAX_SPRING_FIREFLIES,
    averageGlow01: 0.85,
    ambientNightBoost01: 0,
    moteBaseRadius,
    moteRadiusAmp,
    moteOrbitSpeed,
    moteBaseHeight,
    moteHeightAmp,
    moteRadialFreq,
    moteHeightFreq,
    motePhase,
    moteBaseScale,
    moteColorR,
    moteColorG,
    moteColorB,
    moteWorldX,
    moteWorldY,
    moteWorldZ,
    moteScale,
    moteGlow,
    fireflySpringIndex,
    fireflyBaseRadius,
    fireflyFreqX,
    fireflyFreqY,
    fireflyFreqZ,
    fireflyPhaseX,
    fireflyPhaseY,
    fireflyPhaseZ,
    fireflyBaseHeight,
    fireflyHeightAmp,
    fireflyPulseFreq,
    fireflyPulsePhase,
    fireflyBaseScale,
    fireflyColorR,
    fireflyColorG,
    fireflyColorB,
    fireflyWorldX,
    fireflyWorldY,
    fireflyWorldZ,
    fireflyScale,
    fireflyGlow,
  };

  return state;
}

/**
 * Steps the luminous fireflies and obelisk motes harmonic motion in-place with zero memory allocation.
 */
export function stepLivingLuminousFireflies(
  grid: LivingTerrainGrid,
  state: LivingLuminousFirefliesState,
  deltaSec: number,
  options: StepLuminousFirefliesOptions = {},
): void {
  if (!state || !state.enabled) return;

  const rawDelta = Number.isFinite(deltaSec) ? deltaSec : 0;
  const safeDelta = Math.max(0, Math.min(MAX_LUMINOUS_DELTA_SEC, rawDelta));
  const prefersReducedMotion = options.prefersReducedMotion ?? false;
  const timeStepScale = prefersReducedMotion ? 0.35 : 1.0;

  state.timeSeconds += safeDelta * timeStepScale;
  const t = state.timeSeconds;

  // Fade surge decay
  if (state.pulseSurge01 > 0.001) {
    state.pulseSurge01 = Math.max(0, state.pulseSurge01 - safeDelta * 0.85);
  } else {
    state.pulseSurge01 = 0;
  }

  // Nighttime ambient bio-luminescence modulation
  let nightFactor = 0;
  if (options.dayNight && options.dayNight.palette) {
    if (Number.isFinite(options.dayNight.palette.fireflyGlow01)) {
      nightFactor = options.dayNight.palette.fireflyGlow01;
    } else if (Number.isFinite(options.dayNight.palette.starVisibility01)) {
      nightFactor = options.dayNight.palette.starVisibility01;
    }
  } else if (options.atmosphere) {
    nightFactor = Math.min(1, Math.max(0, options.atmosphere.springGlowIntensity));
  }
  state.ambientNightBoost01 = Number.isFinite(nightFactor) ? Math.max(0, Math.min(1, nightFactor)) : 0;

  // Ground obelisk anchor if grid is available
  if (grid && grid.heights) {
    const currentGround = sampleBilinearTerrainHeight(grid, state.obeliskAnchorX, state.obeliskAnchorZ);
    if (Number.isFinite(currentGround)) {
      state.obeliskAnchorY = currentGround;
    }
  }

  const obeliskX = state.obeliskAnchorX;
  const obeliskY = state.obeliskAnchorY;
  const obeliskZ = state.obeliskAnchorZ;
  const surge = state.pulseSurge01;
  const nightBoost = state.ambientNightBoost01;

  // 1. Step Golden Obelisk Motes (Swirling Sinusoidal Vortex)
  let totalGlow = 0;
  for (let i = 0; i < MAX_OBELISK_MOTES; i += 1) {
    const phase = state.motePhase[i];
    const speed = state.moteOrbitSpeed[i] * (prefersReducedMotion ? 0.45 : 1.0);
    const radFreq = state.moteRadialFreq[i];
    const hFreq = state.moteHeightFreq[i];

    const currentRadius =
      state.moteBaseRadius[i] +
      Math.sin(t * radFreq + phase) * state.moteRadiusAmp[i] * (prefersReducedMotion ? 0.3 : 1.0) +
      surge * 0.4;

    const angle = phase + t * speed;
    const currentHeight =
      obeliskY +
      state.moteBaseHeight[i] +
      Math.sin(t * hFreq + phase * 1.5) * state.moteHeightAmp[i] * (prefersReducedMotion ? 0.25 : 1.0) +
      surge * 0.25;

    const px = obeliskX + Math.cos(angle) * currentRadius;
    const pz = obeliskZ + Math.sin(angle) * currentRadius;
    const py = Math.max(obeliskY + 0.15, currentHeight);

    state.moteWorldX[i] = px;
    state.moteWorldY[i] = py;
    state.moteWorldZ[i] = pz;

    const twinkle = prefersReducedMotion
      ? 0.85
      : 0.7 + 0.3 * Math.sin(t * 3.2 + phase * 2.1);
    const glow = (twinkle + surge * 0.8 + nightBoost * 0.35);
    state.moteGlow[i] = Math.max(0.2, Math.min(2.5, glow));
    state.moteScale[i] = state.moteBaseScale[i] * (1.0 + surge * 0.6 + (glow - 0.7) * 0.25);
    totalGlow += state.moteGlow[i];
  }

  // 2. Step Turquoise Spring Fireflies
  const springs = options.springs?.springs ?? [];
  const springCount = springs.length;

  for (let j = 0; j < MAX_SPRING_FIREFLIES; j += 1) {
    let targetSpringX = obeliskX - 2.5;
    let targetSpringZ = obeliskZ + 2.0;
    let springGroundY = obeliskY;

    if (springCount > 0) {
      const assignedSpringIndex = j % springCount;
      state.fireflySpringIndex[j] = assignedSpringIndex;
      const s = springs[assignedSpringIndex];
      if (s) {
        // Compute world coordinates of spring
        if (grid) {
          const originX = -((grid.width - 1) * grid.cellSize) * 0.5;
          const originZ = -((grid.height - 1) * grid.cellSize) * 0.5;
          targetSpringX = originX + s.x * grid.cellSize;
          targetSpringZ = originZ + s.z * grid.cellSize;
          const sy = sampleBilinearTerrainHeight(grid, targetSpringX, targetSpringZ);
          if (Number.isFinite(sy)) springGroundY = sy;
        }
      }
    } else {
      state.fireflySpringIndex[j] = -1;
    }

    const fx = state.fireflyFreqX[j] * (prefersReducedMotion ? 0.35 : 1.0);
    const fy = state.fireflyFreqY[j] * (prefersReducedMotion ? 0.35 : 1.0);
    const fz = state.fireflyFreqZ[j] * (prefersReducedMotion ? 0.35 : 1.0);
    const rBase = state.fireflyBaseRadius[j] + surge * 0.5;

    // Harmonic 3D Lissajous floating motion
    const dx = Math.sin(t * fx + state.fireflyPhaseX[j]) * rBase +
      (prefersReducedMotion ? 0 : Math.cos(t * fx * 1.8 + state.fireflyPhaseX[j]) * 0.22);
    const dz = Math.cos(t * fz + state.fireflyPhaseZ[j]) * rBase +
      (prefersReducedMotion ? 0 : Math.sin(t * fz * 2.1 + state.fireflyPhaseZ[j]) * 0.22);

    const worldX = targetSpringX + dx;
    const worldZ = targetSpringZ + dz;

    // Local ground altitude clamp
    let localGround = springGroundY;
    if (grid && grid.heights) {
      const gY = sampleBilinearTerrainHeight(grid, worldX, worldZ);
      if (Number.isFinite(gY)) localGround = gY;
    }

    const dy = state.fireflyBaseHeight[j] +
      Math.sin(t * fy + state.fireflyPhaseY[j]) * state.fireflyHeightAmp[j] * (prefersReducedMotion ? 0.3 : 1.0);
    const worldY = Math.max(localGround + 0.2, localGround + dy + surge * 0.3);

    state.fireflyWorldX[j] = worldX;
    state.fireflyWorldY[j] = worldY;
    state.fireflyWorldZ[j] = worldZ;

    // Breathing bio-luminescence pulse
    const pFreq = state.fireflyPulseFreq[j] * (prefersReducedMotion ? 0.5 : 1.0);
    const pulseSin = Math.sin(t * pFreq + state.fireflyPulsePhase[j]);
    const breath01 = (pulseSin * 0.5 + 0.5);
    const bioGlow = prefersReducedMotion
      ? 0.75 + nightBoost * 0.4
      : (0.35 + breath01 * 0.65 + nightBoost * 0.55 + surge * 0.7);

    state.fireflyGlow[j] = Math.max(0.15, Math.min(2.5, bioGlow));
    state.fireflyScale[j] = state.fireflyBaseScale[j] * (0.8 + breath01 * 0.4 + surge * 0.5);
    totalGlow += state.fireflyGlow[j];
  }

  const totalParticles = MAX_OBELISK_MOTES + MAX_SPRING_FIREFLIES;
  state.averageGlow01 = totalParticles > 0 ? totalGlow / totalParticles : 0.8;
}

/**
 * Writes instance transform matrices for golden obelisk motes into a Float32Array.
 * Zero-allocation during render loops.
 */
export function writeObeliskMoteMatrices(
  state: LivingLuminousFirefliesState,
  matrixArray: Float32Array,
  options: WriteLuminousTransformOptions = {},
): number {
  if (!state || !state.enabled || !matrixArray) return 0;

  const count = Math.min(MAX_OBELISK_MOTES, Math.floor(matrixArray.length / MATRIX_ELEMENT_COUNT));
  const mult = Number.isFinite(options.scaleMultiplier) ? (options.scaleMultiplier as number) : 1.0;

  for (let i = 0; i < count; i += 1) {
    const offset = i * MATRIX_ELEMENT_COUNT;
    scratchPosition.set(state.moteWorldX[i], state.moteWorldY[i], state.moteWorldZ[i]);

    // Face rotation or gentle spin
    const spin = options.prefersReducedMotion ? 0 : state.timeSeconds * (state.moteOrbitSpeed[i] * 1.5);
    scratchRotation.set(spin * 0.5, spin, 0);
    scratchQuaternion.setFromEuler(scratchRotation);

    const s = Math.max(0.001, state.moteScale[i] * mult);
    scratchScale.set(s, s * 1.25, s);

    scratchMatrix.compose(scratchPosition, scratchQuaternion, scratchScale);
    scratchMatrix.toArray(matrixArray, offset);
  }

  return count;
}

/**
 * Writes instance RGB colors for golden obelisk motes into a Float32Array.
 * Zero-allocation during render loops.
 */
export function writeObeliskMoteColors(
  state: LivingLuminousFirefliesState,
  colorArray: Float32Array,
): number {
  if (!state || !state.enabled || !colorArray) return 0;

  const count = Math.min(MAX_OBELISK_MOTES, Math.floor(colorArray.length / COLOR_ELEMENT_COUNT));

  for (let i = 0; i < count; i += 1) {
    const offset = i * COLOR_ELEMENT_COUNT;
    const glow = state.moteGlow[i];

    scratchColor.setRGB(
      Math.min(1, state.moteColorR[i] * glow),
      Math.min(1, state.moteColorG[i] * glow),
      Math.min(1, state.moteColorB[i] * glow),
    );

    scratchColor.toArray(colorArray, offset);
  }

  return count;
}

/**
 * Writes instance transform matrices for turquoise spring fireflies into a Float32Array.
 * Zero-allocation during render loops.
 */
export function writeSpringFireflyMatrices(
  state: LivingLuminousFirefliesState,
  matrixArray: Float32Array,
  options: WriteLuminousTransformOptions = {},
): number {
  if (!state || !state.enabled || !matrixArray) return 0;

  const count = Math.min(MAX_SPRING_FIREFLIES, Math.floor(matrixArray.length / MATRIX_ELEMENT_COUNT));
  const mult = Number.isFinite(options.scaleMultiplier) ? (options.scaleMultiplier as number) : 1.0;

  for (let j = 0; j < count; j += 1) {
    const offset = j * MATRIX_ELEMENT_COUNT;
    scratchPosition.set(state.fireflyWorldX[j], state.fireflyWorldY[j], state.fireflyWorldZ[j]);

    const spin = options.prefersReducedMotion ? 0 : state.timeSeconds * 1.2 + state.fireflyPhaseX[j];
    scratchRotation.set(spin * 0.4, spin * 0.8, 0);
    scratchQuaternion.setFromEuler(scratchRotation);

    const s = Math.max(0.001, state.fireflyScale[j] * mult);
    scratchScale.set(s, s, s);

    scratchMatrix.compose(scratchPosition, scratchQuaternion, scratchScale);
    scratchMatrix.toArray(matrixArray, offset);
  }

  return count;
}

/**
 * Writes instance RGB colors for turquoise spring fireflies into a Float32Array.
 * Zero-allocation during render loops.
 */
export function writeSpringFireflyColors(
  state: LivingLuminousFirefliesState,
  colorArray: Float32Array,
): number {
  if (!state || !state.enabled || !colorArray) return 0;

  const count = Math.min(MAX_SPRING_FIREFLIES, Math.floor(colorArray.length / COLOR_ELEMENT_COUNT));

  for (let j = 0; j < count; j += 1) {
    const offset = j * COLOR_ELEMENT_COUNT;
    const glow = state.fireflyGlow[j];

    scratchColor.setRGB(
      Math.min(1, state.fireflyColorR[j] * glow),
      Math.min(1, state.fireflyColorG[j] * glow),
      Math.min(1, state.fireflyColorB[j] * glow),
    );

    scratchColor.toArray(colorArray, offset);
  }

  return count;
}

/**
 * Triggers an energetic bio-luminescent surge pulse across all motes and fireflies.
 */
export function triggerFirefliesPulseSurge(
  state: LivingLuminousFirefliesState,
  intensity = 1.0,
): void {
  if (!state) return;
  const safeIntensity = Number.isFinite(intensity) ? Math.max(0, Math.min(2.0, intensity)) : 1.0;
  state.pulseSurge01 = Math.min(1.0, state.pulseSurge01 + safeIntensity);
}

/**
 * Toggles fireflies on or off safely.
 */
export function setLuminousFirefliesEnabled(
  state: LivingLuminousFirefliesState,
  enabled: boolean,
): void {
  if (!state) return;
  state.enabled = Boolean(enabled);
}

/**
 * Updates the ancient obelisk ground anchor coordinates.
 */
export function setLuminousFirefliesObeliskAnchor(
  state: LivingLuminousFirefliesState,
  x: number,
  y: number,
  z: number,
  height = DEFAULT_OBELISK_HEIGHT,
): void {
  if (!state) return;
  if (Number.isFinite(x)) state.obeliskAnchorX = x;
  if (Number.isFinite(y)) state.obeliskAnchorY = y;
  if (Number.isFinite(z)) state.obeliskAnchorZ = z;
  if (Number.isFinite(height) && height > 0.5) state.obeliskHeight = height;
}

/**
 * Produces an immutable, compact summary object for UI display and status indicators.
 */
export function sampleLivingLuminousFirefliesSummary(
  state: LivingLuminousFirefliesState,
): LivingLuminousFirefliesSummary {
  if (!state) {
    return {
      enabled: false,
      activeMoteCount: 0,
      activeFireflyCount: 0,
      obeliskMoteCount: 0,
      fireflyCount: 0,
      totalParticleCount: 0,
      averageGlow01: 0,
      averageGlowPercent: 0,
      obeliskAnchorX: 0,
      obeliskAnchorY: 0,
      obeliskAnchorZ: 0,
      ambientNightBoost01: 0,
    };
  }

  const activeMoteCount = state.enabled ? state.activeObeliskMoteCount : 0;
  const activeFireflyCount = state.enabled ? state.activeFireflyCount : 0;
  const avgGlow = state.enabled ? state.averageGlow01 : 0;

  return {
    enabled: state.enabled,
    activeMoteCount,
    activeFireflyCount,
    obeliskMoteCount: state.activeObeliskMoteCount,
    fireflyCount: state.activeFireflyCount,
    totalParticleCount: activeMoteCount + activeFireflyCount,
    averageGlow01: avgGlow,
    averageGlowPercent: Math.round(Math.min(100, Math.max(0, avgGlow * 100))),
    obeliskAnchorX: state.obeliskAnchorX,
    obeliskAnchorY: state.obeliskAnchorY,
    obeliskAnchorZ: state.obeliskAnchorZ,
    ambientNightBoost01: state.ambientNightBoost01,
  };
}

/**
 * Creates a schema-v2 compatible snapshot for game save and undo/redo operations.
 */
export function createLuminousFirefliesSnapshot(
  state: LivingLuminousFirefliesState,
): LivingLuminousFirefliesSnapshot {
  return {
    schemaVersion: LUMINOUS_FIREFLIES_SCHEMA_VERSION,
    enabled: state?.enabled ?? true,
    timeSeconds: state?.timeSeconds ?? 0,
    pulseSurge01: state?.pulseSurge01 ?? 0,
    obeliskAnchorX: state?.obeliskAnchorX ?? 0,
    obeliskAnchorY: state?.obeliskAnchorY ?? 0,
    obeliskAnchorZ: state?.obeliskAnchorZ ?? 0,
    obeliskHeight: state?.obeliskHeight ?? DEFAULT_OBELISK_HEIGHT,
  };
}

/**
 * Restores state from a schema-v2 snapshot safely.
 */
export function restoreLuminousFirefliesSnapshot(
  state: LivingLuminousFirefliesState,
  snapshot: LivingLuminousFirefliesSnapshot,
): void {
  if (!state || !snapshot) return;
  state.enabled = Boolean(snapshot.enabled);
  if (Number.isFinite(snapshot.timeSeconds)) state.timeSeconds = snapshot.timeSeconds;
  if (Number.isFinite(snapshot.pulseSurge01)) state.pulseSurge01 = snapshot.pulseSurge01;
  if (Number.isFinite(snapshot.obeliskAnchorX)) state.obeliskAnchorX = snapshot.obeliskAnchorX;
  if (Number.isFinite(snapshot.obeliskAnchorY)) state.obeliskAnchorY = snapshot.obeliskAnchorY;
  if (Number.isFinite(snapshot.obeliskAnchorZ)) state.obeliskAnchorZ = snapshot.obeliskAnchorZ;
  if (Number.isFinite(snapshot.obeliskHeight)) state.obeliskHeight = snapshot.obeliskHeight;
}

/**
 * Clears typed arrays and marks state as disposed.
 */
export function disposeLivingLuminousFirefliesState(
  state: LivingLuminousFirefliesState,
): void {
  if (!state) return;
  state.enabled = false;
  state.activeObeliskMoteCount = 0;
  state.activeFireflyCount = 0;
}

/**
 * Safely disposes Three.js geometries, materials, or textures.
 */
export function disposeLivingLuminousFirefliesResources(
  resources: ReadonlyArray<
    | THREE.BufferGeometry
    | THREE.Material
    | THREE.Texture
    | null
    | undefined
  >,
): void {
  if (!Array.isArray(resources)) return;
  for (const item of resources) {
    if (!item) continue;
    try {
      if (typeof item.dispose === 'function') {
        item.dispose();
      }
    } catch {
      // Safe no-op on already disposed objects
    }
  }
}
