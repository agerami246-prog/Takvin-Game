import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';
import type { LivingAtmosphereState } from './livingAtmosphereLightingEngine';
import type { LivingWeatherCloudsState } from './livingWeatherCloudsEngine';
import type { LivingGeothermalVentsState } from './livingGeothermalVentsEngine';
import type { LivingTectonicVolcanismState } from './livingTectonicVolcanismEngine';
import type { LivingCrystalGeodeState } from './livingCrystalGeodeEngine';
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
} from './livingTerrainStorageEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_CORAL_REEF_SCHEMA_VERSION = 2 as const;

export const MAX_LIVING_REEF_CLUSTERS = 48;
export const MAX_LIVING_KELP_FRONDS = 36;
export const MAX_LIVING_PLANKTON_MOTES = 64;
export const MAX_CORAL_DELTA_SEC = 0.25;

export const DEFAULT_CORAL_GROWTH_RATE = 0.22;
export const DEFAULT_REEF_SPRING_STIFFNESS = 18;
export const DEFAULT_REEF_SPRING_DAMPING = 6.0;

export const CORAL_KIND_STAGHORN = 0;
export const CORAL_KIND_KELP = 1;
export const CORAL_KIND_ANEMONE = 2;

export interface LivingCoralReefState {
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly clusterCapacity: number;
  readonly kelpCapacity: number;
  readonly moteCapacity: number;

  calcareousCrust01: Float32Array;
  polypVitality01: Float32Array;
  bleaching01: Float32Array;
  reefScale: Float32Array;
  reefVelocity: Float32Array;

  kelpCellX: Int32Array;
  kelpCellZ: Int32Array;
  kelpFrondHeight: Float32Array;
  kelpSwayAngle: Float32Array;
  kelpSwayVelocity: Float32Array;
  kelpPhase: Float32Array;
  kelpGlow01: Float32Array;
  activeKelpCount: number;

  clusterCellX: Int32Array;
  clusterCellZ: Int32Array;
  clusterTiltX: Float32Array;
  clusterTiltZ: Float32Array;
  clusterYawRad: Float32Array;
  clusterKind: Uint8Array;
  clusterGlow01: Float32Array;
  clusterMaturity01: Float32Array;
  activeClusterCount: number;

  planktonAnchorX: Float32Array;
  planktonAnchorY: Float32Array;
  planktonAnchorZ: Float32Array;
  planktonPhase: Float32Array;
  planktonSpeed: Float32Array;
  planktonOrbitRadius: Float32Array;
  planktonScale: Float32Array;
  activePlanktonCount: number;

  enabled: boolean;
  spawningBoost01: number;
  reefWorldX: number;
  reefWorldY: number;
  reefWorldZ: number;
  spawningIntensity01: number;
  calcareousCellCount: number;
  activePolypCellCount: number;
  peakCalcification01: number;
  totalSpawningEvents: number;
  totalPolypsSprouted: number;
  elapsedSimTime: number;
  tick: number;
}

export interface CreateLivingCoralReefOptions {
  enabled?: boolean;
  seedReefs?: boolean;
  flow?: LivingWaterFlowState | null;
  moisture?: LivingSoilMoistureState | null;
  crystalGeode?: LivingCrystalGeodeState | null;
  volcanism?: LivingTectonicVolcanismState | null;
  targetKelpCount?: number;
}

export interface StepLivingCoralReefOptions {
  flow?: LivingWaterFlowState | null;
  moisture?: LivingSoilMoistureState | null;
  atmosphere?: LivingAtmosphereState | null;
  weather?: LivingWeatherCloudsState | null;
  geothermal?: LivingGeothermalVentsState | null;
  volcanism?: LivingTectonicVolcanismState | null;
  crystalGeode?: LivingCrystalGeodeState | null;
  coralGrowthRate?: number;
  springStiffness?: number;
  springDamping?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
}

export interface WriteCoralReefMatricesOptions {
  prefersReducedMotion?: boolean;
  pulseAmplitude?: number;
  scaleMultiplier?: number;
}

export interface ApplyCoralReefToTerrainColorsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  coralReef: LivingCoralReefState;
  reefSandRgb?: readonly [number, number, number];
  polypGlowRgb?: readonly [number, number, number];
}

export interface LivingCoralReefSummary {
  enabled: boolean;
  activeClusterCount: number;
  activeKelpCount: number;
  activePlanktonCount: number;
  calcareousCellCount: number;
  activePolypCellCount: number;
  calcareousCoveragePercent: number;
  polypCoveragePercent: number;
  peakCalcificationPercent: number;
  totalSpawningEvents: number;
  totalPolypsSprouted: number;
  isSpawning: boolean;
  statusFa: string;
}

export interface LivingCoralReefSnapshot {
  schemaVersion: 2;
  width: number;
  height: number;
  enabled: boolean;
  calcareousCrustB64: string;
  polypVitalityB64: string;
  bleachingB64: string;
  totalSpawningEvents: number;
  totalPolypsSprouted: number;
}

const DEFAULT_REEF_SAND_RGB: readonly [number, number, number] = [0.82, 0.91, 0.88];
const DEFAULT_POLYP_GLOW_RGB: readonly [number, number, number] = [0.98, 0.45, 0.58];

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

function sanitizePositive(value: unknown, fallback: number, max = 120): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.min(max, value);
}

function resolveSafeCellSize(grid: LivingTerrainGrid): number {
  return typeof grid.cellSize === 'number' && Number.isFinite(grid.cellSize) && grid.cellSize > 0
    ? grid.cellSize
    : 1.15;
}

function computeIndex(x: number, z: number, width: number): number {
  return z * width + x;
}

export function createLivingCoralReefState(
  grid: LivingTerrainGrid,
  options?: CreateLivingCoralReefOptions,
): LivingCoralReefState {
  const width = Math.max(2, Math.min(128, Math.floor(sanitizePositive(grid?.width, 24))));
  const height = Math.max(2, Math.min(128, Math.floor(sanitizePositive(grid?.height, 24))));
  const cellCount = width * height;

  const clusterCapacity = MAX_LIVING_REEF_CLUSTERS;
  const kelpCapacity = MAX_LIVING_KELP_FRONDS;
  const moteCapacity = MAX_LIVING_PLANKTON_MOTES;

  const calcareousCrust01 = new Float32Array(cellCount);
  const polypVitality01 = new Float32Array(cellCount);
  const bleaching01 = new Float32Array(cellCount);
  const reefScale = new Float32Array(clusterCapacity);
  const reefVelocity = new Float32Array(clusterCapacity);

  const kelpCellX = new Int32Array(kelpCapacity);
  const kelpCellZ = new Int32Array(kelpCapacity);
  const kelpFrondHeight = new Float32Array(kelpCapacity);
  const kelpSwayAngle = new Float32Array(kelpCapacity);
  const kelpSwayVelocity = new Float32Array(kelpCapacity);
  const kelpPhase = new Float32Array(kelpCapacity);
  const kelpGlow01 = new Float32Array(kelpCapacity);

  const clusterCellX = new Int32Array(clusterCapacity);
  const clusterCellZ = new Int32Array(clusterCapacity);
  const clusterTiltX = new Float32Array(clusterCapacity);
  const clusterTiltZ = new Float32Array(clusterCapacity);
  const clusterYawRad = new Float32Array(clusterCapacity);
  const clusterKind = new Uint8Array(clusterCapacity);
  const clusterGlow01 = new Float32Array(clusterCapacity);
  const clusterMaturity01 = new Float32Array(clusterCapacity);

  const planktonAnchorX = new Float32Array(moteCapacity);
  const planktonAnchorY = new Float32Array(moteCapacity);
  const planktonAnchorZ = new Float32Array(moteCapacity);
  const planktonPhase = new Float32Array(moteCapacity);
  const planktonSpeed = new Float32Array(moteCapacity);
  const planktonOrbitRadius = new Float32Array(moteCapacity);
  const planktonScale = new Float32Array(moteCapacity);

  kelpCellX.fill(-1);
  kelpCellZ.fill(-1);
  clusterCellX.fill(-1);
  clusterCellZ.fill(-1);

  const state: LivingCoralReefState = {
    width,
    height,
    cellCount,
    clusterCapacity,
    kelpCapacity,
    moteCapacity,

    calcareousCrust01,
    polypVitality01,
    bleaching01,
    reefScale,
    reefVelocity,

    kelpCellX,
    kelpCellZ,
    kelpFrondHeight,
    kelpSwayAngle,
    kelpSwayVelocity,
    kelpPhase,
    kelpGlow01,
    activeKelpCount: 0,

    clusterCellX,
    clusterCellZ,
    clusterTiltX,
    clusterTiltZ,
    clusterYawRad,
    clusterKind,
    clusterGlow01,
    clusterMaturity01,
    activeClusterCount: 0,

    planktonAnchorX,
    planktonAnchorY,
    planktonAnchorZ,
    planktonPhase,
    planktonSpeed,
    planktonOrbitRadius,
    planktonScale,
    activePlanktonCount: 0,

    enabled: options?.enabled ?? true,
    spawningBoost01: 0,
    reefWorldX: 0,
    reefWorldY: 0,
    reefWorldZ: 0,
    spawningIntensity01: 0,
    calcareousCellCount: 0,
    activePolypCellCount: 0,
    peakCalcification01: 0,
    totalSpawningEvents: 0,
    totalPolypsSprouted: 0,
    elapsedSimTime: 0,
    tick: 0,
  };

  if (options?.seedReefs !== false) {
    seedInitialCoralReefs(grid, state, options);
  }

  return state;
}

function seedInitialCoralReefs(
  grid: LivingTerrainGrid,
  state: LivingCoralReefState,
  options?: CreateLivingCoralReefOptions,
): void {
  const cellSize = resolveSafeCellSize(grid);
  const halfWidth = (state.width - 1) * cellSize * 0.5;
  const halfHeight = (state.height - 1) * cellSize * 0.5;

  let seededClusters = 0;
  let seededKelp = 0;
  let seededPlankton = 0;

  const flow = options?.flow;

  for (let z = 2; z < state.height - 2; z += 1) {
    for (let x = 2; x < state.width - 2; x += 1) {
      const idx = computeIndex(x, z, state.width);
      const waterDepth = flow && flow.waterDepth ? flow.waterDepth[idx] : 0;
      const heightVal = grid.heights[idx] ?? 0;

      // Seed in shallow depressions or waters
      const isSubmerged = waterDepth > 0.05 || heightVal < 5.0;
      if (isSubmerged && (x + z * 3) % 4 === 0) {
        state.calcareousCrust01[idx] = 0.55 + ((x * 13 + z * 7) % 25) * 0.015;
        state.polypVitality01[idx] = 0.48 + ((x * 17 + z * 11) % 30) * 0.015;
        state.totalPolypsSprouted += 1;

        if (seededClusters < state.clusterCapacity && (x + z) % 2 === 0) {
          const cIdx = seededClusters;
          state.clusterCellX[cIdx] = x;
          state.clusterCellZ[cIdx] = z;
          state.clusterTiltX[cIdx] = (((x * 23) % 20) - 10) * 0.012;
          state.clusterTiltZ[cIdx] = (((z * 29) % 20) - 10) * 0.012;
          state.clusterYawRad[cIdx] = ((x * 47 + z * 31) % 628) * 0.01;
          state.clusterKind[cIdx] = cIdx % 3 === 0 ? CORAL_KIND_STAGHORN : cIdx % 3 === 1 ? CORAL_KIND_ANEMONE : CORAL_KIND_KELP;
          state.clusterGlow01[cIdx] = 0.6;
          state.clusterMaturity01[cIdx] = 0.75;
          state.reefScale[cIdx] = 0.75;
          seededClusters += 1;
        }

        if (seededKelp < state.kelpCapacity && (x * 7 + z * 5) % 3 === 0) {
          const kIdx = seededKelp;
          state.kelpCellX[kIdx] = x;
          state.kelpCellZ[kIdx] = z;
          state.kelpFrondHeight[kIdx] = 0.8 + ((x * 11 + z * 13) % 15) * 0.06;
          state.kelpPhase[kIdx] = ((x * 19 + z * 23) % 628) * 0.01;
          state.kelpGlow01[kIdx] = 0.5;
          seededKelp += 1;
        }

        if (seededPlankton < state.moteCapacity && seededPlankton < 24) {
          const mIdx = seededPlankton;
          state.planktonAnchorX[mIdx] = x * cellSize - halfWidth + (((x * 3) % 10) - 5) * 0.08;
          state.planktonAnchorY[mIdx] = heightVal + 0.35 + (mIdx % 6) * 0.12;
          state.planktonAnchorZ[mIdx] = z * cellSize - halfHeight + (((z * 3) % 10) - 5) * 0.08;
          state.planktonPhase[mIdx] = (mIdx * 0.4) % (Math.PI * 2);
          state.planktonSpeed[mIdx] = 1.0 + (mIdx % 5) * 0.2;
          state.planktonOrbitRadius[mIdx] = 0.25 + (mIdx % 4) * 0.1;
          state.planktonScale[mIdx] = 0.8;
          seededPlankton += 1;
        }
      }
    }
  }

  state.activeClusterCount = seededClusters;
  state.activeKelpCount = seededKelp;
  state.activePlanktonCount = seededPlankton;
}

export function stepLivingCoralReef(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState | null | undefined,
  state: LivingCoralReefState,
  deltaSec: number,
  options?: StepLivingCoralReefOptions,
): void {
  if (!state || !state.enabled) return;

  const dt = clampRange(
    Number.isFinite(deltaSec) ? deltaSec : 0.016,
    0,
    options?.maxDeltaSec ?? MAX_CORAL_DELTA_SEC,
  );
  if (dt <= 0) return;

  state.elapsedSimTime += dt;
  state.tick += 1;

  const growthRate = clampRange(options?.coralGrowthRate ?? DEFAULT_CORAL_GROWTH_RATE, 0.02, 1.0);
  const stiffness = clampRange(options?.springStiffness ?? DEFAULT_REEF_SPRING_STIFFNESS, 2, 80);
  const damping = clampRange(options?.springDamping ?? DEFAULT_REEF_SPRING_DAMPING, 0.5, 30);
  const reducedMotion = options?.prefersReducedMotion ?? false;

  const cellSize = resolveSafeCellSize(grid);
  const halfWidth = (state.width - 1) * cellSize * 0.5;
  const halfHeight = (state.height - 1) * cellSize * 0.5;

  // Fade spawning boost
  if (state.spawningBoost01 > 0) {
    state.spawningBoost01 = Math.max(0, state.spawningBoost01 - dt * 0.35);
  }
  state.spawningIntensity01 = clamp01(state.spawningBoost01);

  // Environmental inputs
  const atmosphere = options?.atmosphere;
  const isNight = atmosphere?.targetPreset === 'snowy_night';
  const isBleachingStress = isNight;

  let activePolyps = 0;
  let calcareousCells = 0;
  let peakCalc = 0;

  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  let sampleCount = 0;

  const cellCount = state.cellCount;
  for (let i = 0; i < cellCount; i += 1) {
    const depth = flow && flow.waterDepth ? flow.waterDepth[i] : 0;
    const isSubmerged = depth > 0.04;

    let crust = state.calcareousCrust01[i];
    let vitality = state.polypVitality01[i];
    let bleaching = state.bleaching01[i];

    if (isBleachingStress) {
      bleaching = Math.min(1, bleaching + dt * 0.12);
    } else {
      bleaching = Math.max(0, bleaching - dt * 0.08);
    }
    state.bleaching01[i] = bleaching;

    if (isSubmerged) {
      // Submerged: optimal shallow water (0.1 - 2.0 depth) yields highest calcification
      const depthFitness = depth < 1.8 ? 1.0 : Math.max(0.2, 1.0 - (depth - 1.8) * 0.5);
      const effectiveGrowth = growthRate * depthFitness * (1 - bleaching * 0.75) * (1 + state.spawningBoost01 * 0.8);

      vitality = Math.min(1, vitality + effectiveGrowth * dt * 0.25);
      crust = Math.min(1, crust + vitality * effectiveGrowth * dt * 0.15);
    } else {
      // Exposed to air: slow desiccation unless tide pools or splash moisture exist
      vitality = Math.max(0, vitality - dt * 0.15);
      // Calcareous skeleton persists even when polyps dry
      crust = Math.max(0, crust - dt * 0.01);
    }

    state.calcareousCrust01[i] = crust;
    state.polypVitality01[i] = vitality;

    if (crust > 0.1) {
      calcareousCells += 1;
      if (crust > peakCalc) peakCalc = crust;
    }
    if (vitality > 0.15) {
      activePolyps += 1;
    }
  }

  state.calcareousCellCount = calcareousCells;
  state.activePolypCellCount = activePolyps;
  state.peakCalcification01 = peakCalc;

  // Step clusters with spring damping physics
  const clusterCount = state.activeClusterCount;
  for (let c = 0; c < clusterCount; c += 1) {
    const cx = state.clusterCellX[c];
    const cz = state.clusterCellZ[c];
    if (cx < 0 || cz < 0) continue;

    const idx = computeIndex(cx, cz, state.width);
    const vitality = state.polypVitality01[idx];
    const targetScale = vitality > 0.1 ? 0.35 + vitality * 0.65 + state.spawningBoost01 * 0.25 : 0;

    let curScale = state.reefScale[c];
    let vel = state.reefVelocity[c];

    if (reducedMotion) {
      curScale = targetScale;
      vel = 0;
    } else {
      const force = (targetScale - curScale) * stiffness - vel * damping;
      vel += force * dt;
      curScale += vel * dt;
    }

    state.reefScale[c] = clampRange(curScale, 0, 1.8);
    state.reefVelocity[c] = vel;
    state.clusterMaturity01[c] = clamp01(vitality);

    // Glowing anemones & spawning luminescence
    const kind = state.clusterKind[c];
    const baseGlow = kind === CORAL_KIND_ANEMONE ? 0.65 : 0.35;
    const pulse = reducedMotion ? 1 : Math.sin(state.elapsedSimTime * 2.2 + c * 0.8) * 0.2 + 0.8;
    state.clusterGlow01[c] = clamp01((baseGlow + state.spawningBoost01 * 0.5) * pulse * (1 - state.bleaching01[idx] * 0.7));

    // World tracking coordinates
    const wx = cx * cellSize - halfWidth;
    const wy = (grid.heights[idx] ?? 0) + (flow && flow.waterDepth ? flow.waterDepth[idx] * 0.5 : 0.2);
    const wz = cz * cellSize - halfHeight;
    sumX += wx;
    sumY += wy;
    sumZ += wz;
    sampleCount += 1;
  }

  // Step Kelp Fronds (hydrodynamic wave sway with spring)
  const kelpCount = state.activeKelpCount;
  for (let k = 0; k < kelpCount; k += 1) {
    const kx = state.kelpCellX[k];
    const kz = state.kelpCellZ[k];
    if (kx < 0 || kz < 0) continue;

    const idx = computeIndex(kx, kz, state.width);
    const depth = flow && flow.waterDepth ? flow.waterDepth[idx] : 0.5;

    // Kelp grows tall to reach sunlight
    state.kelpFrondHeight[k] = Math.max(0.6, Math.min(2.8, depth * 1.35 + 0.4));

    if (reducedMotion) {
      state.kelpSwayAngle[k] = 0;
      state.kelpSwayVelocity[k] = 0;
    } else {
      const waveFreq = 1.4;
      const waveAmp = 0.28;
      const targetAngle = Math.sin(state.elapsedSimTime * waveFreq + state.kelpPhase[k]) * waveAmp;

      let angle = state.kelpSwayAngle[k];
      let vel = state.kelpSwayVelocity[k];
      const force = (targetAngle - angle) * 14.0 - vel * 4.5;
      vel += force * dt;
      angle += vel * dt;

      state.kelpSwayAngle[k] = angle;
      state.kelpSwayVelocity[k] = vel;
    }
  }

  // Step Plankton Motes
  const planktonCount = state.activePlanktonCount;
  for (let m = 0; m < planktonCount; m += 1) {
    if (!reducedMotion) {
      state.planktonPhase[m] += dt * state.planktonSpeed[m] * (1.0 + state.spawningBoost01 * 1.5);
    }
  }

  if (sampleCount > 0) {
    state.reefWorldX = sumX / sampleCount;
    state.reefWorldY = sumY / sampleCount;
    state.reefWorldZ = sumZ / sampleCount;
  }
}

export function sampleLivingCoralReefSummary(
  state: LivingCoralReefState,
): LivingCoralReefSummary {
  if (!state) {
    return {
      enabled: false,
      activeClusterCount: 0,
      activeKelpCount: 0,
      activePlanktonCount: 0,
      calcareousCellCount: 0,
      activePolypCellCount: 0,
      calcareousCoveragePercent: 0,
      polypCoveragePercent: 0,
      peakCalcificationPercent: 0,
      totalSpawningEvents: 0,
      totalPolypsSprouted: 0,
      isSpawning: false,
      statusFa: 'غیرفعال',
    };
  }

  const cellCount = Math.max(1, state.cellCount);
  const calcPercent = Math.round((state.calcareousCellCount / cellCount) * 100);
  const polypPercent = Math.round((state.activePolypCellCount / cellCount) * 100);
  const peakPercent = Math.round(state.peakCalcification01 * 100);
  const isSpawning = state.spawningBoost01 > 0.05;

  let statusFa = 'پایدار و مستقر';
  if (isSpawning) {
    statusFa = 'شکوفایی و تخم‌ریزی شبانه مرجان‌ها';
  } else if (state.activePolypCellCount > cellCount * 0.3) {
    statusFa = 'سد مرجانی متراکم و انبوه';
  } else if (state.activePolypCellCount > 0) {
    statusFa = 'رشد پولیپ‌های آهکی و کتانجک';
  }

  return {
    enabled: state.enabled,
    activeClusterCount: state.activeClusterCount,
    activeKelpCount: state.activeKelpCount,
    activePlanktonCount: state.activePlanktonCount,
    calcareousCellCount: state.calcareousCellCount,
    activePolypCellCount: state.activePolypCellCount,
    calcareousCoveragePercent: calcPercent,
    polypCoveragePercent: polypPercent,
    peakCalcificationPercent: peakPercent,
    totalSpawningEvents: state.totalSpawningEvents,
    totalPolypsSprouted: state.totalPolypsSprouted,
    isSpawning,
    statusFa,
  };
}

export function triggerCoralReefSpawningBurst(
  state: LivingCoralReefState,
  burstStrength = 1.0,
): void {
  if (!state) return;
  state.spawningBoost01 = clamp01(burstStrength);
  state.totalSpawningEvents += 1;

  // Awaken and spawn more polyps across the grid
  const cellCount = state.cellCount;
  for (let i = 0; i < cellCount; i += 1) {
    if (state.calcareousCrust01[i] > 0.1 || state.polypVitality01[i] > 0.1) {
      state.polypVitality01[i] = Math.min(1.0, state.polypVitality01[i] + 0.35);
      state.calcareousCrust01[i] = Math.min(1.0, state.calcareousCrust01[i] + 0.2);
      state.bleaching01[i] = Math.max(0, state.bleaching01[i] - 0.4);
      state.totalPolypsSprouted += 1;
    }
  }
}

export function pruneCoralAndKelp(state: LivingCoralReefState): void {
  if (!state) return;
  const cellCount = state.cellCount;
  for (let i = 0; i < cellCount; i += 1) {
    state.polypVitality01[i] *= 0.35;
    state.calcareousCrust01[i] *= 0.6;
  }
  for (let c = 0; c < state.activeClusterCount; c += 1) {
    state.reefScale[c] *= 0.4;
    state.reefVelocity[c] = -0.5;
  }
}

export function resetLivingCoralReef(
  grid: LivingTerrainGrid,
  state: LivingCoralReefState,
): void {
  if (!state) return;
  state.calcareousCrust01.fill(0);
  state.polypVitality01.fill(0);
  state.bleaching01.fill(0);
  state.reefScale.fill(0);
  state.reefVelocity.fill(0);
  state.kelpFrondHeight.fill(0);
  state.kelpSwayAngle.fill(0);
  state.kelpSwayVelocity.fill(0);
  state.activeKelpCount = 0;
  state.activeClusterCount = 0;
  state.activePlanktonCount = 0;
  state.spawningBoost01 = 0;
  state.calcareousCellCount = 0;
  state.activePolypCellCount = 0;
  state.peakCalcification01 = 0;

  seedInitialCoralReefs(grid, state);
}

export function disposeLivingCoralReefState(state: LivingCoralReefState): void {
  if (!state) return;
  state.calcareousCrust01.fill(0);
  state.polypVitality01.fill(0);
  state.bleaching01.fill(0);
  state.reefScale.fill(0);
  state.reefVelocity.fill(0);
  state.activeClusterCount = 0;
  state.activeKelpCount = 0;
  state.activePlanktonCount = 0;
}

export function disposeLivingCoralReefResources(
  resources: Array<{ dispose?: () => void } | null | undefined>,
): void {
  for (const res of resources) {
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}

export function createLivingCoralReefSnapshot(
  state: LivingCoralReefState,
): LivingCoralReefSnapshot {
  return {
    schemaVersion: 2,
    width: state.width,
    height: state.height,
    enabled: state.enabled,
    calcareousCrustB64: encodeBytesToBase64(new Uint8Array(state.calcareousCrust01.buffer)),
    polypVitalityB64: encodeBytesToBase64(new Uint8Array(state.polypVitality01.buffer)),
    bleachingB64: encodeBytesToBase64(new Uint8Array(state.bleaching01.buffer)),
    totalSpawningEvents: state.totalSpawningEvents,
    totalPolypsSprouted: state.totalPolypsSprouted,
  };
}

export function restoreLivingCoralReefSnapshot(
  grid: LivingTerrainGrid,
  snapshot: LivingCoralReefSnapshot,
): LivingCoralReefState | null {
  if (!snapshot || snapshot.schemaVersion !== 2) return null;

  const state = createLivingCoralReefState(grid, { enabled: snapshot.enabled, seedReefs: false });
  if (snapshot.calcareousCrustB64) {
    const bytes = decodeBase64ToBytes(snapshot.calcareousCrustB64);
    if (bytes && bytes.length === state.calcareousCrust01.byteLength) {
      new Uint8Array(state.calcareousCrust01.buffer).set(bytes);
    }
  }
  if (snapshot.polypVitalityB64) {
    const bytes = decodeBase64ToBytes(snapshot.polypVitalityB64);
    if (bytes && bytes.length === state.polypVitality01.byteLength) {
      new Uint8Array(state.polypVitality01.buffer).set(bytes);
    }
  }
  if (snapshot.bleachingB64) {
    const bytes = decodeBase64ToBytes(snapshot.bleachingB64);
    if (bytes && bytes.length === state.bleaching01.byteLength) {
      new Uint8Array(state.bleaching01.buffer).set(bytes);
    }
  }
  state.totalSpawningEvents = snapshot.totalSpawningEvents ?? 0;
  state.totalPolypsSprouted = snapshot.totalPolypsSprouted ?? 0;
  return state;
}

export function applyCoralReefToTerrainColors(
  params: ApplyCoralReefToTerrainColorsParams,
): number {
  const { geometry, grid, coralReef } = params;
  if (!geometry || !grid || !coralReef || !coralReef.enabled) return 0;

  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr || !colorAttr.array) return 0;

  const colors = colorAttr.array as Float32Array;
  const sandRgb = params.reefSandRgb ?? DEFAULT_REEF_SAND_RGB;
  const polypRgb = params.polypGlowRgb ?? DEFAULT_POLYP_GLOW_RGB;

  const width = coralReef.width;
  const height = coralReef.height;
  let tintedCount = 0;

  for (let z = 0; z < height; z += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = computeIndex(x, z, width);
      const crust = coralReef.calcareousCrust01[idx];
      const vitality = coralReef.polypVitality01[idx];

      if (crust <= 0.05 && vitality <= 0.05) continue;

      const vertexOffset = idx * 3;
      if (vertexOffset + 2 >= colors.length) continue;

      const cr = colors[vertexOffset];
      const cg = colors[vertexOffset + 1];
      const cb = colors[vertexOffset + 2];

      const blendCrust = Math.min(0.85, crust * 0.7);
      const r1 = cr * (1 - blendCrust) + sandRgb[0] * blendCrust;
      const g1 = cg * (1 - blendCrust) + sandRgb[1] * blendCrust;
      const b1 = cb * (1 - blendCrust) + sandRgb[2] * blendCrust;

      const blendPolyp = Math.min(0.9, vitality * 0.65);
      colors[vertexOffset] = clamp01(r1 * (1 - blendPolyp) + polypRgb[0] * blendPolyp);
      colors[vertexOffset + 1] = clamp01(g1 * (1 - blendPolyp) + polypRgb[1] * blendPolyp);
      colors[vertexOffset + 2] = clamp01(b1 * (1 - blendPolyp) + polypRgb[2] * blendPolyp);
      tintedCount += 1;
    }
  }

  if (tintedCount > 0) {
    colorAttr.needsUpdate = true;
  }
  return tintedCount;
}

// Module-level pre-allocated reusable math structs for ZERO-ALLOCATION render loops
const _tempPos = new THREE.Vector3();
const _tempScale = new THREE.Vector3();
const _tempQuat = new THREE.Quaternion();
const _tempEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tempMatrix = new THREE.Matrix4();

export function writeLivingCoralReefClusterMatrices(
  grid: LivingTerrainGrid,
  state: LivingCoralReefState,
  matrixArray: Float32Array,
  kindFilter?: number,
  options?: WriteCoralReefMatricesOptions,
): number {
  if (!grid || !state || !matrixArray) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfWidth = (state.width - 1) * cellSize * 0.5;
  const halfHeight = (state.height - 1) * cellSize * 0.5;
  const count = state.activeClusterCount;
  const scaleMult = clampRange(
    typeof options?.scaleMultiplier === 'number' && Number.isFinite(options.scaleMultiplier)
      ? options.scaleMultiplier
      : 1,
    0.2,
    2.0,
  );

  let written = 0;
  for (let c = 0; c < count; c += 1) {
    if (kindFilter !== undefined && state.clusterKind[c] !== kindFilter) {
      continue;
    }

    const cx = state.clusterCellX[c];
    const cz = state.clusterCellZ[c];
    if (cx < 0 || cz < 0) continue;

    const idx = computeIndex(cx, cz, state.width);
    const heightVal = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    const scale = state.reefScale[c] * scaleMult;

    if (scale <= 0.01) {
      _tempMatrix.identity().makeScale(0, 0, 0);
      _tempMatrix.toArray(matrixArray, written * MATRIX_ELEMENT_COUNT);
      written += 1;
      continue;
    }

    const wx = cx * cellSize - halfWidth;
    const wy = Math.max(0, heightVal - 0.03 * scaleMult);
    const wz = cz * cellSize - halfHeight;

    _tempPos.set(wx, wy, wz);
    _tempEuler.set(state.clusterTiltX[c], state.clusterYawRad[c], state.clusterTiltZ[c], 'YXZ');
    _tempQuat.setFromEuler(_tempEuler);
    _tempScale.set(scale, scale, scale);

    _tempMatrix.compose(_tempPos, _tempQuat, _tempScale);
    _tempMatrix.toArray(matrixArray, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function writeLivingKelpFrondMatrices(
  grid: LivingTerrainGrid,
  state: LivingCoralReefState,
  matrixArray: Float32Array,
  options?: WriteCoralReefMatricesOptions,
): number {
  if (!grid || !state || !matrixArray) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfWidth = (state.width - 1) * cellSize * 0.5;
  const halfHeight = (state.height - 1) * cellSize * 0.5;
  const count = state.activeKelpCount;
  const scaleMult = clampRange(
    typeof options?.scaleMultiplier === 'number' && Number.isFinite(options.scaleMultiplier)
      ? options.scaleMultiplier
      : 1,
    0.2,
    2.0,
  );

  let written = 0;
  for (let k = 0; k < count; k += 1) {
    const kx = state.kelpCellX[k];
    const kz = state.kelpCellZ[k];
    if (kx < 0 || kz < 0) continue;

    const idx = computeIndex(kx, kz, state.width);
    const heightVal = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    const frondHeight = state.kelpFrondHeight[k] * scaleMult;

    const wx = kx * cellSize - halfWidth;
    const wy = Math.max(0, heightVal - 0.025 * scaleMult);
    const wz = kz * cellSize - halfHeight;

    _tempPos.set(wx, wy, wz);
    _tempEuler.set(state.kelpSwayAngle[k] * 0.7, state.kelpPhase[k], state.kelpSwayAngle[k], 'YXZ');
    _tempQuat.setFromEuler(_tempEuler);
    _tempScale.set(scaleMult, frondHeight, scaleMult);

    _tempMatrix.compose(_tempPos, _tempQuat, _tempScale);
    _tempMatrix.toArray(matrixArray, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function writeLivingPlanktonMoteMatrices(
  state: LivingCoralReefState,
  matrixArray: Float32Array,
  options?: WriteCoralReefMatricesOptions,
): number {
  if (!state || !matrixArray) return 0;

  const count = state.activePlanktonCount;
  const scaleMult = clampRange(
    typeof options?.scaleMultiplier === 'number' && Number.isFinite(options.scaleMultiplier)
      ? options.scaleMultiplier
      : 1,
    0.2,
    2.0,
  );
  let written = 0;

  for (let m = 0; m < count; m += 1) {
    const phase = state.planktonPhase[m];
    const radius = state.planktonOrbitRadius[m] * scaleMult;
    const scale = state.planktonScale[m] * (1.0 + state.spawningBoost01 * 0.6) * scaleMult;

    const x = state.planktonAnchorX[m] + Math.cos(phase) * radius;
    const y = state.planktonAnchorY[m] + Math.sin(phase * 1.5) * 0.15 + (state.spawningBoost01 * 0.4);
    const z = state.planktonAnchorZ[m] + Math.sin(phase) * radius;

    _tempPos.set(x, y, z);
    _tempQuat.identity();
    _tempScale.set(scale, scale, scale);

    _tempMatrix.compose(_tempPos, _tempQuat, _tempScale);
    _tempMatrix.toArray(matrixArray, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}
