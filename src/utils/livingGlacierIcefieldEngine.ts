import * as THREE from 'three';
import {
  TERRAIN_SOIL_TYPE,
  type LivingTerrainGrid,
} from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';
import type { LivingAtmosphereState } from './livingAtmosphereLightingEngine';
import type { LivingSnowAccumulationState } from './livingSnowAccumulationEngine';
import type { LivingHydraulicErosionState } from './livingHydraulicErosionEngine';
import type { LivingGeothermalVentsState } from './livingGeothermalVentsEngine';
import type { LivingAeolianWindState } from './livingAeolianWindEngine';
import type { LivingWeatherCloudsState } from './livingWeatherCloudsEngine';
import type { LivingTectonicVolcanismState } from './livingTectonicVolcanismEngine';
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
} from './livingTerrainStorageEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_GLACIER_ICEFIELD_SCHEMA_VERSION = 2 as const;

export const MAX_LIVING_GLACIER_FORMATIONS = 48;
export const MAX_LIVING_MORAINE_RIDGES = 64;
export const MAX_LIVING_SPINDRIFT_MOTES = 64;
export const MAX_GLACIER_DELTA_SEC = 0.25;

export const DEFAULT_GLACIER_ACCUMULATION_RATE = 0.2;
export const DEFAULT_GLACIER_SPRING_STIFFNESS = 16;
export const DEFAULT_GLACIER_SPRING_DAMPING = 5.4;

export const GLACIER_KIND_SERAC = 0;      // تیغه‌های یخی پلکانی (Serac Spire)
export const GLACIER_KIND_SHELF = 1;      // فلات و سکوی یخی شکاف‌خورده (Tabular Ice Shelf)
export const GLACIER_KIND_PENITENTE = 2;  // سوزن‌های یخی خورشیدتراش (Penitente Blades)

export interface LivingGlacierIcefieldState {
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly formationCapacity: number;
  readonly moraineCapacity: number;
  readonly moteCapacity: number;

  // Grid layers (width * height)
  iceThickness01: Float32Array;
  firnCompaction01: Float32Array;
  moraineSediment01: Float32Array;

  // Glacier formation instances (up to MAX_LIVING_GLACIER_FORMATIONS)
  glacierScale: Float32Array;
  glacierVelocity: Float32Array;
  formationCellX: Int32Array;
  formationCellZ: Int32Array;
  formationTiltX: Float32Array;
  formationTiltZ: Float32Array;
  formationYawRad: Float32Array;
  formationKind: Uint8Array;
  formationCreakAngle: Float32Array;
  formationCreakVelocity: Float32Array;
  formationHeight: Float32Array;
  formationPurity01: Float32Array;
  activeFormationCount: number;

  // Terminal & lateral moraine ridges (glacial till boulders along ice margins)
  moraineCellX: Int32Array;
  moraineCellZ: Int32Array;
  moraineScale: Float32Array;
  moraineYawRad: Float32Array;
  moraineTilt: Float32Array;
  activeMoraineCount: number;

  // Spindrift alpine ice-crystal motes drifting over glacial crests
  moteAnchorX: Float32Array;
  moteAnchorY: Float32Array;
  moteAnchorZ: Float32Array;
  motePhase: Float32Array;
  moteSpeed: Float32Array;
  moteDriftRadius: Float32Array;
  moteScale: Float32Array;
  activeMoteCount: number;

  // Global simulation metrics
  enabled: boolean;
  glaciationSurge01: number;
  calvingPulse01: number;
  iceGlow01: number;
  glacierWorldX: number;
  glacierWorldY: number;
  glacierWorldZ: number;
  glaciatedCellCount: number;
  moraineCellCount: number;
  peakIceThickness01: number;
  totalAdvanceSurges: number;
  totalCalvingEvents: number;
  elapsedSimTime: number;
  tick: number;
}

export interface CreateLivingGlacierIcefieldOptions {
  enabled?: boolean;
  seedFormations?: boolean;
  snow?: LivingSnowAccumulationState | null;
  erosion?: LivingHydraulicErosionState | null;
  geothermal?: LivingGeothermalVentsState | null;
  volcanism?: LivingTectonicVolcanismState | null;
  targetFormationCount?: number;
}

export interface StepLivingGlacierIcefieldOptions {
  flow?: LivingWaterFlowState | null;
  moisture?: LivingSoilMoistureState | null;
  atmosphere?: LivingAtmosphereState | null;
  snow?: LivingSnowAccumulationState | null;
  erosion?: LivingHydraulicErosionState | null;
  geothermal?: LivingGeothermalVentsState | null;
  aeolian?: LivingAeolianWindState | null;
  weather?: LivingWeatherCloudsState | null;
  volcanism?: LivingTectonicVolcanismState | null;
  accumulationRate?: number;
  springStiffness?: number;
  springDamping?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
}

export interface TriggerGlacierCalvingMeltOptions {
  flow?: LivingWaterFlowState | null;
  moisture?: LivingSoilMoistureState | null;
}

export interface WriteGlacierIcefieldMatricesOptions {
  prefersReducedMotion?: boolean;
  pulseAmplitude?: number;
}

export interface ApplyGlacierIcefieldToTerrainColorsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  glacier: LivingGlacierIcefieldState;
  glacialIceRgb?: readonly [number, number, number];
  moraineSlateRgb?: readonly [number, number, number];
}

export interface LivingGlacierIcefieldSummary {
  enabled: boolean;
  activeFormationCount: number;
  activeMoraineCount: number;
  activeMoteCount: number;
  glaciatedCellCount: number;
  moraineCellCount: number;
  iceCoveragePercent: number;
  moraineCoveragePercent: number;
  peakIceThicknessPercent: number;
  totalAdvanceSurges: number;
  totalCalvingEvents: number;
  isSurging: boolean;
  isCalving: boolean;
  statusFa: string;
}

export interface LivingGlacierIcefieldSnapshot {
  schemaVersion: 2;
  width: number;
  height: number;
  enabled: boolean;
  iceThicknessB64: string;
  firnCompactionB64: string;
  moraineSedimentB64: string;
  totalAdvanceSurges: number;
  totalCalvingEvents: number;
}

export interface GlacierDisposableResource {
  dispose: () => void;
}

const DEFAULT_GLACIAL_ICE_RGB: readonly [number, number, number] = [0.68, 0.89, 0.96];
const DEFAULT_MORAINE_SLATE_RGB: readonly [number, number, number] = [0.30, 0.34, 0.39];

const MORAINE_RING_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
];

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
    : 1.0;
}

function computeIndex(x: number, z: number, width: number): number {
  return z * width + x;
}

function computeDistanceSq(x1: number, z1: number, x2: number, z2: number): number {
  const dx = x1 - x2;
  const dz = z1 - z2;
  return dx * dx + dz * dz;
}

function resolveAlpineSuitability01(grid: LivingTerrainGrid, idx: number): number {
  const soilType = grid.soilTypes ? grid.soilTypes[idx] : TERRAIN_SOIL_TYPE.ROCK;
  switch (soilType) {
    case TERRAIN_SOIL_TYPE.SNOW:
      return 1.0;
    case TERRAIN_SOIL_TYPE.ROCK:
      return 0.84;
    case TERRAIN_SOIL_TYPE.DRY_SOIL:
      return 0.56;
    case TERRAIN_SOIL_TYPE.GRASS:
      return 0.42;
    case TERRAIN_SOIL_TYPE.SAND:
      return 0.14;
    default:
      return 0.5;
  }
}

function resolveSafeSnowDepth(
  snow: LivingSnowAccumulationState | null | undefined,
  idx: number,
  fallback: number,
): number {
  if (!snow || !snow.snowDepth || idx >= snow.snowDepth.length) return fallback;
  const value = snow.snowDepth[idx];
  return Number.isFinite(value) ? clamp01(value) : fallback;
}

function resolveSafeThermalStress(
  geothermal: LivingGeothermalVentsState | null | undefined,
  volcanism: LivingTectonicVolcanismState | null | undefined,
  idx: number,
): number {
  const geoHeat =
    geothermal && geothermal.heatField01 && idx < geothermal.heatField01.length
      ? clamp01(geothermal.heatField01[idx])
      : 0;
  const lavaHeat =
    volcanism && volcanism.lavaDepth01 && idx < volcanism.lavaDepth01.length
      ? clamp01(volcanism.lavaDepth01[idx] * 1.6)
      : 0;
  return clamp01(geoHeat * 0.7 + lavaHeat);
}

function computeGridHeightRange(grid: LivingTerrainGrid): { minH: number; maxH: number } {
  let minH = Number.POSITIVE_INFINITY;
  let maxH = Number.NEGATIVE_INFINITY;
  const len = grid.heights ? grid.heights.length : 0;
  for (let i = 0; i < len; i += 1) {
    const h = grid.heights[i];
    if (!Number.isFinite(h)) continue;
    if (h < minH) minH = h;
    if (h > maxH) maxH = h;
  }
  if (!Number.isFinite(minH) || !Number.isFinite(maxH)) {
    return { minH: 0, maxH: 10 };
  }
  return { minH, maxH };
}

function isGlacierCandidate(
  grid: LivingTerrainGrid,
  snow: LivingSnowAccumulationState | null | undefined,
  geothermal: LivingGeothermalVentsState | null | undefined,
  volcanism: LivingTectonicVolcanismState | null | undefined,
  x: number,
  z: number,
  alpineThreshold: number,
): boolean {
  const idx = computeIndex(x, z, grid.width);
  const rawSlope = grid.slopes && idx < grid.slopes.length ? grid.slopes[idx] : 0;
  const slope = Number.isFinite(rawSlope) ? rawSlope : 0;
  if (slope > 0.68) return false;

  const thermalStress = resolveSafeThermalStress(geothermal, volcanism, idx);
  if (thermalStress > 0.45) return false;

  const snowDepth = resolveSafeSnowDepth(snow, idx, 0);
  const heightVal = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;

  return heightVal >= alpineThreshold || snowDepth >= 0.34;
}

function recomputeGlacierCentroid(
  grid: LivingTerrainGrid,
  state: LivingGlacierIcefieldState,
): void {
  const count = state.activeFormationCount;
  if (count <= 0) {
    state.glacierWorldX = 0;
    state.glacierWorldY = 0;
    state.glacierWorldZ = 0;
    return;
  }

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (state.width - 1) * cellSize * 0.5;
  const halfSpanZ = (state.height - 1) * cellSize * 0.5;

  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  let valid = 0;

  for (let f = 0; f < count; f += 1) {
    const fx = state.formationCellX[f];
    const fz = state.formationCellZ[f];
    if (fx < 0 || fz < 0 || fx >= state.width || fz >= state.height) continue;
    const idx = computeIndex(fx, fz, state.width);
    const groundY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    sumX += fx * cellSize - halfSpanX;
    sumY += groundY + 1.25;
    sumZ += fz * cellSize - halfSpanZ;
    valid += 1;
  }

  if (valid > 0) {
    state.glacierWorldX = sumX / valid;
    state.glacierWorldY = sumY / valid;
    state.glacierWorldZ = sumZ / valid;
  } else {
    state.glacierWorldX = 0;
    state.glacierWorldY = 0;
    state.glacierWorldZ = 0;
  }
}

function updateGlobalMetrics(state: LivingGlacierIcefieldState): void {
  let glaciatedCells = 0;
  let moraineCells = 0;
  let peakIce = 0;

  for (let i = 0; i < state.cellCount; i += 1) {
    const ice = state.iceThickness01[i];
    const moraine = state.moraineSediment01[i];
    if (ice > 0.12) glaciatedCells += 1;
    if (moraine > 0.12) moraineCells += 1;
    if (ice > peakIce) peakIce = ice;
  }

  state.glaciatedCellCount = glaciatedCells;
  state.moraineCellCount = moraineCells;
  state.peakIceThickness01 = clamp01(peakIce);
}

function populateInstancesFromChosenFormations(
  grid: LivingTerrainGrid,
  state: LivingGlacierIcefieldState,
  chosenFormations: ReadonlyArray<{ x: number; z: number }>,
  preserveLayerData: boolean,
): void {
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (state.width - 1) * cellSize * 0.5;
  const halfSpanZ = (state.height - 1) * cellSize * 0.5;

  let formationCount = 0;
  for (let i = 0; i < chosenFormations.length && formationCount < state.formationCapacity; i += 1) {
    const pos = chosenFormations[i];
    const idx = computeIndex(pos.x, pos.z, state.width);
    state.formationCellX[formationCount] = pos.x;
    state.formationCellZ[formationCount] = pos.z;
    state.formationTiltX[formationCount] = Math.sin(pos.x * 2.1 + pos.z * 1.3) * 0.055;
    state.formationTiltZ[formationCount] = Math.cos(pos.z * 2.5 - pos.x * 1.1) * 0.055;
    state.formationYawRad[formationCount] = (pos.x * 1.732 + pos.z * 2.236) % (Math.PI * 2);

    const kindRoll = (pos.x * 11 + pos.z * 5) % 10;
    state.formationKind[formationCount] =
      kindRoll < 4
        ? GLACIER_KIND_SERAC
        : kindRoll < 7
          ? GLACIER_KIND_SHELF
          : GLACIER_KIND_PENITENTE;

    state.formationCreakAngle[formationCount] = 0;
    state.formationCreakVelocity[formationCount] = 0;
    state.formationHeight[formationCount] = 0.88 + ((pos.x * 3 + pos.z) % 5) * 0.12;
    state.formationPurity01[formationCount] = 0.72 + ((pos.x + pos.z * 2) % 4) * 0.07;
    state.glacierScale[formationCount] = 0.85;
    state.glacierVelocity[formationCount] = 0;

    if (!preserveLayerData) {
      state.iceThickness01[idx] = Math.max(state.iceThickness01[idx], 0.76);
      state.firnCompaction01[idx] = Math.max(state.firnCompaction01[idx], 0.82);
    }
    formationCount += 1;
  }
  state.activeFormationCount = formationCount;

  // Seed terminal & lateral moraine ridges along the outer margin of glacier formations
  const occupiedFormationSet = new Uint8Array(state.cellCount);
  for (let f = 0; f < formationCount; f += 1) {
    const idx = computeIndex(state.formationCellX[f], state.formationCellZ[f], state.width);
    if (idx >= 0 && idx < state.cellCount) occupiedFormationSet[idx] = 1;
  }

  let mCount = 0;
  const occupiedMoraineSet = new Uint8Array(state.cellCount);
  for (let f = 0; f < formationCount && mCount < state.moraineCapacity; f += 1) {
    const fx = state.formationCellX[f];
    const fz = state.formationCellZ[f];
    const fIdx = computeIndex(fx, fz, state.width);
    const fHeight = Number.isFinite(grid.heights[fIdx]) ? grid.heights[fIdx] : 0;

    for (let o = 0; o < MORAINE_RING_OFFSETS.length; o += 1) {
      if (mCount >= state.moraineCapacity) break;
      const mx = fx + MORAINE_RING_OFFSETS[o][0];
      const mz = fz + MORAINE_RING_OFFSETS[o][1];
      if (mx < 0 || mx >= state.width || mz < 0 || mz >= state.height) continue;

      const mIdx = computeIndex(mx, mz, state.width);
      if (occupiedFormationSet[mIdx] || occupiedMoraineSet[mIdx]) continue;
      const mSlope = grid.slopes && mIdx < grid.slopes.length ? grid.slopes[mIdx] : 0;
      if (Number.isFinite(mSlope) && mSlope > 0.72) continue;

      const mHeight = Number.isFinite(grid.heights[mIdx]) ? grid.heights[mIdx] : 0;
      // Prefer terminal / downhill glacial margin cells
      if (mHeight > fHeight + 0.4) continue;

      occupiedMoraineSet[mIdx] = 1;
      state.moraineCellX[mCount] = mx;
      state.moraineCellZ[mCount] = mz;
      state.moraineScale[mCount] = 0.56 + ((mx * 5 + mz * 9) % 5) * 0.11;
      state.moraineYawRad[mCount] = (mx * 1.91 + mz * 2.63) % (Math.PI * 2);
      state.moraineTilt[mCount] = (((mx + mz) % 3) - 1) * 0.08;
      mCount += 1;

      if (!preserveLayerData) {
        state.moraineSediment01[mIdx] = Math.max(state.moraineSediment01[mIdx], 0.54);
        state.iceThickness01[mIdx] = Math.max(state.iceThickness01[mIdx], 0.24);
      }
    }
  }
  state.activeMoraineCount = mCount;

  // Seed alpine spindrift ice-crystal motes above glacial ridges
  const moteCount = formationCount > 0 ? Math.min(state.moteCapacity, formationCount * 3) : 0;
  for (let m = 0; m < moteCount; m += 1) {
    const fIdx = m % formationCount;
    const fx = state.formationCellX[fIdx];
    const fz = state.formationCellZ[fIdx];
    const gridIdx = computeIndex(fx, fz, state.width);
    const groundY = Number.isFinite(grid.heights[gridIdx]) ? grid.heights[gridIdx] : 0;

    const wx = fx * cellSize - halfSpanX + (((m * 19) % 7) - 3) * 0.16;
    const wy = groundY + 0.7 + ((m * 11) % 5) * 0.26;
    const wz = fz * cellSize - halfSpanZ + (((m * 29) % 7) - 3) * 0.16;

    state.moteAnchorX[m] = wx;
    state.moteAnchorY[m] = wy;
    state.moteAnchorZ[m] = wz;
    state.motePhase[m] = (m * 1.37) % (Math.PI * 2);
    state.moteSpeed[m] = 0.85 + ((m * 13) % 6) * 0.22;
    state.moteDriftRadius[m] = 0.28 + ((m * 17) % 5) * 0.09;
    state.moteScale[m] = 0.065 + ((m * 7) % 4) * 0.022;
  }
  state.activeMoteCount = moteCount;

  recomputeGlacierCentroid(grid, state);
  updateGlobalMetrics(state);
}

function seedInitialGlacierIcefield(
  grid: LivingTerrainGrid,
  state: LivingGlacierIcefieldState,
  options?: CreateLivingGlacierIcefieldOptions,
): void {
  const candidates: Array<{ x: number; z: number; score: number }> = [];
  const snow = options?.snow;
  const erosion = options?.erosion;
  const geothermal = options?.geothermal;
  const volcanism = options?.volcanism;

  const { minH, maxH } = computeGridHeightRange(grid);
  const heightSpan = Math.max(0.5, maxH - minH);
  const alpineThreshold = minH + heightSpan * 0.56;

  const minBound = state.width > 4 && state.height > 4 ? 1 : 0;
  const maxX = state.width - minBound;
  const maxZ = state.height - minBound;

  for (let z = minBound; z < maxZ; z += 1) {
    for (let x = minBound; x < maxX; x += 1) {
      if (isGlacierCandidate(grid, snow, geothermal, volcanism, x, z, alpineThreshold)) {
        const idx = computeIndex(x, z, state.width);
        const heightVal = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
        const heightNorm = clamp01((heightVal - minH) / heightSpan);
        const snowDepth = resolveSafeSnowDepth(snow, idx, 0.25);
        const soilScore = resolveAlpineSuitability01(grid, idx);
        const carvedBonus =
          erosion && erosion.carvedDepth && idx < erosion.carvedDepth.length
            ? clamp01(erosion.carvedDepth[idx] * 0.35)
            : 0;
        const thermalPenalty = resolveSafeThermalStress(geothermal, volcanism, idx) * 1.1;

        const score =
          heightNorm * 1.15 +
          snowDepth * 0.55 +
          soilScore * 0.35 +
          carvedBonus -
          thermalPenalty;
        candidates.push({ x, z, score });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.z - b.z || a.x - b.x);

  const requestedTarget =
    typeof options?.targetFormationCount === 'number' &&
    Number.isFinite(options.targetFormationCount)
      ? Math.max(1, Math.floor(options.targetFormationCount))
      : Math.max(8, Math.min(20, Math.floor(candidates.length * 0.32)));
  const targetFormations = Math.min(state.formationCapacity, requestedTarget);

  const chosenFormations: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < candidates.length; i += 1) {
    if (chosenFormations.length >= targetFormations) break;
    const cand = candidates[i];
    const tooClose = chosenFormations.some(
      (c) => computeDistanceSq(c.x, c.z, cand.x, cand.z) < 2.4,
    );
    if (!tooClose) {
      chosenFormations.push({ x: cand.x, z: cand.z });
    }
  }

  if (chosenFormations.length === 0) {
    // Fallback to highest terrain cell deterministically
    let bestX = Math.floor(state.width * 0.5);
    let bestZ = Math.floor(state.height * 0.5);
    let bestH = Number.NEGATIVE_INFINITY;
    for (let z = 0; z < state.height; z += 1) {
      for (let x = 0; x < state.width; x += 1) {
        const h = grid.heights[computeIndex(x, z, state.width)];
        if (Number.isFinite(h) && h > bestH) {
          bestH = h;
          bestX = x;
          bestZ = z;
        }
      }
    }
    chosenFormations.push({ x: bestX, z: bestZ });
  }

  populateInstancesFromChosenFormations(grid, state, chosenFormations, false);
}

/**
 * Creates the typed-array state for Living Glacier Icefield & Calving Seracs (Phase 36).
 */
export function createLivingGlacierIcefieldState(
  grid: LivingTerrainGrid,
  options?: CreateLivingGlacierIcefieldOptions,
): LivingGlacierIcefieldState {
  const width = Math.max(2, Math.floor(Number.isFinite(grid.width) ? grid.width : 8));
  const height = Math.max(2, Math.floor(Number.isFinite(grid.height) ? grid.height : 8));
  const cellCount = width * height;

  const formationCapacity = MAX_LIVING_GLACIER_FORMATIONS;
  const moraineCapacity = MAX_LIVING_MORAINE_RIDGES;
  const moteCapacity = MAX_LIVING_SPINDRIFT_MOTES;

  const state: LivingGlacierIcefieldState = {
    width,
    height,
    cellCount,
    formationCapacity,
    moraineCapacity,
    moteCapacity,

    iceThickness01: new Float32Array(cellCount),
    firnCompaction01: new Float32Array(cellCount),
    moraineSediment01: new Float32Array(cellCount),

    glacierScale: new Float32Array(formationCapacity),
    glacierVelocity: new Float32Array(formationCapacity),
    formationCellX: new Int32Array(formationCapacity).fill(-1),
    formationCellZ: new Int32Array(formationCapacity).fill(-1),
    formationTiltX: new Float32Array(formationCapacity),
    formationTiltZ: new Float32Array(formationCapacity),
    formationYawRad: new Float32Array(formationCapacity),
    formationKind: new Uint8Array(formationCapacity),
    formationCreakAngle: new Float32Array(formationCapacity),
    formationCreakVelocity: new Float32Array(formationCapacity),
    formationHeight: new Float32Array(formationCapacity),
    formationPurity01: new Float32Array(formationCapacity),
    activeFormationCount: 0,

    moraineCellX: new Int32Array(moraineCapacity).fill(-1),
    moraineCellZ: new Int32Array(moraineCapacity).fill(-1),
    moraineScale: new Float32Array(moraineCapacity),
    moraineYawRad: new Float32Array(moraineCapacity),
    moraineTilt: new Float32Array(moraineCapacity),
    activeMoraineCount: 0,

    moteAnchorX: new Float32Array(moteCapacity),
    moteAnchorY: new Float32Array(moteCapacity),
    moteAnchorZ: new Float32Array(moteCapacity),
    motePhase: new Float32Array(moteCapacity),
    moteSpeed: new Float32Array(moteCapacity),
    moteDriftRadius: new Float32Array(moteCapacity),
    moteScale: new Float32Array(moteCapacity),
    activeMoteCount: 0,

    enabled: options?.enabled ?? true,
    glaciationSurge01: 0,
    calvingPulse01: 0,
    iceGlow01: 0.42,
    glacierWorldX: 0,
    glacierWorldY: 0,
    glacierWorldZ: 0,
    glaciatedCellCount: 0,
    moraineCellCount: 0,
    peakIceThickness01: 0,
    totalAdvanceSurges: 0,
    totalCalvingEvents: 0,
    elapsedSimTime: 0,
    tick: 0,
  };

  const seed = options?.seedFormations ?? true;
  if (seed) {
    seedInitialGlacierIcefield(grid, state, options);
  }

  return state;
}

/**
 * Steps the living glacier icefield forward by deltaSec with zero heap allocations.
 */
export function stepLivingGlacierIcefield(
  grid: LivingTerrainGrid,
  state: LivingGlacierIcefieldState,
  deltaSec: number,
  options?: StepLivingGlacierIcefieldOptions,
): void {
  if (!grid || !state || !state.enabled) return;

  const maxDelta = sanitizePositive(options?.maxDeltaSec, MAX_GLACIER_DELTA_SEC, 1.0);
  const rawDelta =
    typeof deltaSec === 'number' && Number.isFinite(deltaSec) && deltaSec > 0
      ? deltaSec
      : 0.016;
  const dt = Math.max(0.001, Math.min(rawDelta, maxDelta));

  state.elapsedSimTime += dt;
  state.tick += 1;

  const reduced = Boolean(options?.prefersReducedMotion);
  const accumulationRate = sanitizePositive(
    options?.accumulationRate,
    DEFAULT_GLACIER_ACCUMULATION_RATE,
    2.0,
  );
  const stiffness = sanitizePositive(
    options?.springStiffness,
    DEFAULT_GLACIER_SPRING_STIFFNESS,
    100,
  );
  const damping = sanitizePositive(
    options?.springDamping,
    DEFAULT_GLACIER_SPRING_DAMPING,
    50,
  );

  const flow = options?.flow;
  const moisture = options?.moisture;
  const atmosphere = options?.atmosphere;
  const snow = options?.snow;
  const geothermal = options?.geothermal;
  const aeolian = options?.aeolian;
  const weather = options?.weather;
  const volcanism = options?.volcanism;

  if (state.glaciationSurge01 > 0) {
    state.glaciationSurge01 = Math.max(0, state.glaciationSurge01 - dt * 0.22);
  }
  if (state.calvingPulse01 > 0) {
    state.calvingPulse01 = Math.max(0, state.calvingPulse01 - dt * 0.34);
  }

  const surge = clamp01(state.glaciationSurge01);
  const calving = clamp01(state.calvingPulse01);

  const isColdSky = atmosphere?.targetPreset === 'snowy_night';
  const isWarmSky = atmosphere?.targetPreset === 'golden_day';
  const climateColdFactor = isColdSky ? 0.92 : isWarmSky ? 0.32 : 0.6;

  const windBoost =
    aeolian && Number.isFinite(aeolian.gustBoost01)
      ? clamp01(aeolian.gustBoost01) * 0.65
      : 0.15;
  const weatherFreezeBoost =
    weather && weather.cellCount > 0 && Number.isFinite(weather.rainCellCount) && isColdSky
      ? clamp01((weather.rainCellCount / Math.max(1, weather.cellCount)) * 2.2)
      : 0;

  // Polar/nocturnal blue glacial sheen intensifies in cold skies and surges
  const ambientGlow = isColdSky ? 0.88 : isWarmSky ? 0.42 : 0.64;
  state.iceGlow01 = clamp01(ambientGlow * 0.72 + surge * 0.32 + calving * 0.18);

  const hasSnow = Boolean(snow && snow.snowDepth && snow.snowDepth.length >= state.cellCount);
  const hasGeo = Boolean(
    geothermal && geothermal.heatField01 && geothermal.heatField01.length >= state.cellCount,
  );
  const hasLava = Boolean(
    volcanism && volcanism.lavaDepth01 && volcanism.lavaDepth01.length >= state.cellCount,
  );
  const hasFlow = Boolean(flow && flow.waterDepth && flow.waterDepth.length >= state.cellCount);
  const hasMoisture = Boolean(
    moisture && moisture.moisture && moisture.moisture.length >= state.cellCount,
  );

  // 1. Grid firn compaction, glacial ice thickness & moraine sediment dynamics
  for (let i = 0; i < state.cellCount; i += 1) {
    const groundHeight = Number.isFinite(grid.heights[i]) ? grid.heights[i] : 0;
    const localSnow = hasSnow ? clamp01(snow!.snowDepth[i]) : 0.25;
    const geoHeat = hasGeo ? clamp01(geothermal!.heatField01[i]) : 0;
    const lavaHeat = hasLava ? clamp01(volcanism!.lavaDepth01[i] * 1.5) : 0;
    const thermalAblation = clamp01(geoHeat * 0.75 + lavaHeat + calving * 0.45);

    const existingIce = state.iceThickness01[i];
    const inAlpineBand = groundHeight >= 4.4 || localSnow >= 0.38 || existingIce > 0.12;

    if (inAlpineBand && thermalAblation < 0.55) {
      const firnTarget = clamp01(
        0.3 + localSnow * 0.48 + climateColdFactor * 0.28 + weatherFreezeBoost * 0.2 + surge * 0.26,
      );
      state.firnCompaction01[i] = clamp01(
        state.firnCompaction01[i] +
          (firnTarget - state.firnCompaction01[i]) * (accumulationRate * 0.75 * dt),
      );

      const iceTarget = clamp01(
        0.24 +
          state.firnCompaction01[i] * 0.58 +
          surge * 0.34 -
          thermalAblation * 0.42 -
          (isWarmSky ? 0.14 : 0),
      );
      const prevIce = state.iceThickness01[i];
      const nextIce = clamp01(
        prevIce + (iceTarget - prevIce) * (accumulationRate * dt),
      );
      state.iceThickness01[i] = nextIce;

      // Subglacial meltwater runoff feeds flow & moisture gently when ablating
      if (nextIce < prevIce) {
        const meltVolume = (prevIce - nextIce) * 0.35;
        if (hasFlow) {
          const curWater = Number.isFinite(flow!.waterDepth[i]) ? flow!.waterDepth[i] : 0;
          flow!.waterDepth[i] = Math.min(4.0, curWater + meltVolume * 0.6);
        }
        if (hasMoisture) {
          const curMoist = Number.isFinite(moisture!.moisture[i]) ? moisture!.moisture[i] : 0;
          moisture!.moisture[i] = clamp01(curMoist + meltVolume * 0.8);
        }
      }

      // Glacial scouring slowly enriches terminal moraine till at ice margins
      if (state.moraineSediment01[i] > 0.05) {
        const moraineTarget = clamp01(0.45 + surge * 0.25 + calving * 0.3);
        state.moraineSediment01[i] = clamp01(
          state.moraineSediment01[i] +
            (moraineTarget - state.moraineSediment01[i]) * (accumulationRate * 0.4 * dt),
        );
      }
    } else if (existingIce > 0) {
      const meltDelta = Math.min(existingIce, dt * (0.035 + thermalAblation * 0.18));
      state.iceThickness01[i] = Math.max(0, existingIce - meltDelta);
      state.firnCompaction01[i] = Math.max(0, state.firnCompaction01[i] - meltDelta * 0.8);

      if (meltDelta > 0) {
        if (hasFlow) {
          const curWater = Number.isFinite(flow!.waterDepth[i]) ? flow!.waterDepth[i] : 0;
          flow!.waterDepth[i] = Math.min(4.0, curWater + meltDelta * 0.45);
        }
        if (hasMoisture) {
          const curMoist = Number.isFinite(moisture!.moisture[i]) ? moisture!.moisture[i] : 0;
          moisture!.moisture[i] = clamp01(curMoist + meltDelta * 0.65);
        }
      }
    }
  }

  // 2. Glacier formation spring pop-in & subtle glacial creak tilt
  const formationCount = state.activeFormationCount;
  for (let f = 0; f < formationCount; f += 1) {
    const fx = state.formationCellX[f];
    const fz = state.formationCellZ[f];
    if (fx < 0 || fz < 0 || fx >= state.width || fz >= state.height) continue;

    const idx = computeIndex(fx, fz, state.width);
    const iceThick = state.iceThickness01[idx];
    const purity = clampRange(state.formationPurity01[f], 0.45, 1.2);
    const targetScale = clampRange(
      (0.42 + iceThick * 0.62 + surge * 0.24 - calving * 0.16) * purity,
      0.18,
      1.68,
    );

    if (reduced) {
      state.glacierScale[f] = targetScale;
      state.glacierVelocity[f] = 0;
      state.formationCreakAngle[f] = 0;
      state.formationCreakVelocity[f] = 0;
    } else {
      const disp = targetScale - state.glacierScale[f];
      const accel = disp * stiffness - state.glacierVelocity[f] * damping;
      state.glacierVelocity[f] = clampRange(state.glacierVelocity[f] + accel * dt, -8, 8);
      state.glacierScale[f] = clampRange(
        state.glacierScale[f] + state.glacierVelocity[f] * dt,
        0.1,
        1.85,
      );

      const creakTarget =
        Math.sin(state.elapsedSimTime * 0.95 + f * 0.85) * (0.02 + calving * 0.065 + surge * 0.025);
      const cDisp = creakTarget - state.formationCreakAngle[f];
      const cAccel = cDisp * (stiffness * 0.6) - state.formationCreakVelocity[f] * damping;
      state.formationCreakVelocity[f] = clampRange(
        state.formationCreakVelocity[f] + cAccel * dt,
        -3,
        3,
      );
      state.formationCreakAngle[f] = clampRange(
        state.formationCreakAngle[f] + state.formationCreakVelocity[f] * dt,
        -0.24,
        0.24,
      );
    }
  }

  // 3. Spindrift alpine ice-crystal motes
  const moteCount = state.activeMoteCount;
  for (let m = 0; m < moteCount; m += 1) {
    if (!reduced) {
      const speed = state.moteSpeed[m];
      state.motePhase[m] += dt * speed * (1.0 + windBoost + surge * 0.55 + calving * 0.35);
    }
  }

  updateGlobalMetrics(state);
}

/**
 * Triggers an alpine glaciation advance surge, thickening firn & serac spires.
 */
export function triggerGlacierAdvanceSurge(
  state: LivingGlacierIcefieldState,
  intensity = 0.9,
): void {
  if (!state) return;
  const factor = clamp01(intensity);
  if (factor <= 0) return;

  state.glaciationSurge01 = clamp01(state.glaciationSurge01 + factor);
  state.iceGlow01 = clamp01(state.iceGlow01 + factor * 0.3);
  state.totalAdvanceSurges += 1;

  for (let f = 0; f < state.activeFormationCount; f += 1) {
    state.glacierVelocity[f] = clampRange(state.glacierVelocity[f] + 0.52 * factor, -8, 8);
    state.formationCreakVelocity[f] = clampRange(
      state.formationCreakVelocity[f] + 0.14 * factor,
      -3,
      3,
    );
  }

  for (let i = 0; i < state.cellCount; i += 1) {
    if (state.iceThickness01[i] > 0.05 || state.firnCompaction01[i] > 0.05) {
      state.iceThickness01[i] = clamp01(state.iceThickness01[i] + 0.28 * factor);
      state.firnCompaction01[i] = clamp01(state.firnCompaction01[i] + 0.24 * factor);
    }
  }

  updateGlobalMetrics(state);
}

/**
 * Triggers a calving and glacial melt pulse, depositing moraine till and releasing meltwater runoff.
 */
export function triggerGlacierCalvingMelt(
  state: LivingGlacierIcefieldState,
  intensity = 0.8,
  options?: TriggerGlacierCalvingMeltOptions,
): void {
  if (!state) return;
  const factor = clamp01(intensity);
  if (factor <= 0) return;

  state.calvingPulse01 = clamp01(state.calvingPulse01 + factor);
  state.glaciationSurge01 = Math.max(0, state.glaciationSurge01 - factor * 0.45);
  state.totalCalvingEvents += 1;

  const flow = options?.flow;
  const moisture = options?.moisture;
  const hasFlow = Boolean(flow && flow.waterDepth && flow.waterDepth.length >= state.cellCount);
  const hasMoisture = Boolean(
    moisture && moisture.moisture && moisture.moisture.length >= state.cellCount,
  );

  for (let f = 0; f < state.activeFormationCount; f += 1) {
    state.glacierScale[f] = Math.max(0.36, state.glacierScale[f] * (1 - 0.22 * factor));
    state.glacierVelocity[f] = clampRange(state.glacierVelocity[f] - 0.35 * factor, -8, 8);
    state.formationCreakVelocity[f] = clampRange(
      state.formationCreakVelocity[f] + 0.28 * factor,
      -3,
      3,
    );
  }

  for (let i = 0; i < state.cellCount; i += 1) {
    const ice = state.iceThickness01[i];
    if (ice > 0.08) {
      const meltAmount = ice * 0.26 * factor;
      state.iceThickness01[i] = clamp01(ice - meltAmount);
      state.moraineSediment01[i] = clamp01(state.moraineSediment01[i] + meltAmount * 0.65);

      if (hasFlow) {
        const curWater = Number.isFinite(flow!.waterDepth[i]) ? flow!.waterDepth[i] : 0;
        flow!.waterDepth[i] = Math.min(4.0, curWater + meltAmount * 0.55);
      }
      if (hasMoisture) {
        const curMoist = Number.isFinite(moisture!.moisture[i]) ? moisture!.moisture[i] : 0;
        moisture!.moisture[i] = clamp01(curMoist + meltAmount * 0.75);
      }
    }
  }

  updateGlobalMetrics(state);
}

/**
 * Resets the glacier icefield to deterministic initial alpine seed conditions.
 */
export function resetLivingGlacierIcefield(
  grid: LivingTerrainGrid,
  state: LivingGlacierIcefieldState,
  options?: CreateLivingGlacierIcefieldOptions,
): void {
  if (!grid || !state) return;

  state.iceThickness01.fill(0);
  state.firnCompaction01.fill(0);
  state.moraineSediment01.fill(0);

  state.glacierScale.fill(0);
  state.glacierVelocity.fill(0);
  state.formationCellX.fill(-1);
  state.formationCellZ.fill(-1);
  state.formationTiltX.fill(0);
  state.formationTiltZ.fill(0);
  state.formationYawRad.fill(0);
  state.formationKind.fill(0);
  state.formationCreakAngle.fill(0);
  state.formationCreakVelocity.fill(0);
  state.formationHeight.fill(0);
  state.formationPurity01.fill(0);
  state.activeFormationCount = 0;

  state.moraineCellX.fill(-1);
  state.moraineCellZ.fill(-1);
  state.moraineScale.fill(0);
  state.moraineYawRad.fill(0);
  state.moraineTilt.fill(0);
  state.activeMoraineCount = 0;

  state.moteAnchorX.fill(0);
  state.moteAnchorY.fill(0);
  state.moteAnchorZ.fill(0);
  state.motePhase.fill(0);
  state.moteSpeed.fill(0);
  state.moteDriftRadius.fill(0);
  state.moteScale.fill(0);
  state.activeMoteCount = 0;

  state.glaciationSurge01 = 0;
  state.calvingPulse01 = 0;
  state.iceGlow01 = 0.42;
  state.glacierWorldX = 0;
  state.glacierWorldY = 0;
  state.glacierWorldZ = 0;
  state.glaciatedCellCount = 0;
  state.moraineCellCount = 0;
  state.peakIceThickness01 = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;

  seedInitialGlacierIcefield(grid, state, options);
}

/**
 * Samples a formatted summary object for the HUD drawer (never called inside useFrame).
 */
export function sampleLivingGlacierIcefieldSummary(
  state: LivingGlacierIcefieldState,
): LivingGlacierIcefieldSummary {
  const iceCoveragePercent =
    state.cellCount > 0 ? Math.round((state.glaciatedCellCount / state.cellCount) * 100) : 0;
  const moraineCoveragePercent =
    state.cellCount > 0 ? Math.round((state.moraineCellCount / state.cellCount) * 100) : 0;
  const peakIceThicknessPercent = Math.round(clamp01(state.peakIceThickness01) * 100);
  const isSurging = state.glaciationSurge01 > 0.15;
  const isCalving = state.calvingPulse01 > 0.15;

  let statusFa = 'یخچال پایدار و درخشان';
  if (!state.enabled) {
    statusFa = 'متوقف (حفظ توده‌های یخی)';
  } else if (isCalving) {
    statusFa = 'ریزش یخچالی و روان‌آب ذوب';
  } else if (isSurging) {
    statusFa = 'پیشروی یخبندان و رشد تیغه‌ها';
  } else if (state.activeFormationCount === 0) {
    statusFa = 'بدون توده یخچالی';
  } else if (iceCoveragePercent > 28) {
    statusFa = 'پهنه یخچالی انبوه و سردسیر';
  }

  return {
    enabled: state.enabled,
    activeFormationCount: state.activeFormationCount,
    activeMoraineCount: state.activeMoraineCount,
    activeMoteCount: state.activeMoteCount,
    glaciatedCellCount: state.glaciatedCellCount,
    moraineCellCount: state.moraineCellCount,
    iceCoveragePercent,
    moraineCoveragePercent,
    peakIceThicknessPercent,
    totalAdvanceSurges: state.totalAdvanceSurges,
    totalCalvingEvents: state.totalCalvingEvents,
    isSurging,
    isCalving,
    statusFa,
  };
}

/**
 * Snapshot for persistence (strictly schemaVersion: 2).
 */
export function createLivingGlacierIcefieldSnapshot(
  state: LivingGlacierIcefieldState,
): LivingGlacierIcefieldSnapshot {
  return {
    schemaVersion: LIVING_GLACIER_ICEFIELD_SCHEMA_VERSION,
    width: state.width,
    height: state.height,
    enabled: state.enabled,
    iceThicknessB64: encodeBytesToBase64(new Uint8Array(state.iceThickness01.buffer)),
    firnCompactionB64: encodeBytesToBase64(new Uint8Array(state.firnCompaction01.buffer)),
    moraineSedimentB64: encodeBytesToBase64(new Uint8Array(state.moraineSediment01.buffer)),
    totalAdvanceSurges: state.totalAdvanceSurges,
    totalCalvingEvents: state.totalCalvingEvents,
  };
}

/**
 * Restores state from a schemaVersion: 2 snapshot and rebuilds glacier/moraine/mote instances.
 */
export function restoreLivingGlacierIcefieldSnapshot(
  grid: LivingTerrainGrid,
  snapshot: LivingGlacierIcefieldSnapshot,
): LivingGlacierIcefieldState | null {
  if (
    !grid ||
    !snapshot ||
    snapshot.schemaVersion !== LIVING_GLACIER_ICEFIELD_SCHEMA_VERSION ||
    snapshot.width !== grid.width ||
    snapshot.height !== grid.height
  ) {
    return null;
  }

  const state = createLivingGlacierIcefieldState(grid, {
    enabled: Boolean(snapshot.enabled),
    seedFormations: false,
  });

  if (snapshot.iceThicknessB64) {
    const bytes = decodeBase64ToBytes(snapshot.iceThicknessB64);
    if (bytes && bytes.length === state.iceThickness01.byteLength) {
      new Uint8Array(state.iceThickness01.buffer).set(bytes);
    }
  }
  if (snapshot.firnCompactionB64) {
    const bytes = decodeBase64ToBytes(snapshot.firnCompactionB64);
    if (bytes && bytes.length === state.firnCompaction01.byteLength) {
      new Uint8Array(state.firnCompaction01.buffer).set(bytes);
    }
  }
  if (snapshot.moraineSedimentB64) {
    const bytes = decodeBase64ToBytes(snapshot.moraineSedimentB64);
    if (bytes && bytes.length === state.moraineSediment01.byteLength) {
      new Uint8Array(state.moraineSediment01.buffer).set(bytes);
    }
  }

  for (let i = 0; i < state.cellCount; i += 1) {
    state.iceThickness01[i] = clamp01(state.iceThickness01[i]);
    state.firnCompaction01[i] = clamp01(state.firnCompaction01[i]);
    state.moraineSediment01[i] = clamp01(state.moraineSediment01[i]);
  }

  state.totalAdvanceSurges =
    typeof snapshot.totalAdvanceSurges === 'number' && Number.isFinite(snapshot.totalAdvanceSurges)
      ? Math.max(0, Math.floor(snapshot.totalAdvanceSurges))
      : 0;
  state.totalCalvingEvents =
    typeof snapshot.totalCalvingEvents === 'number' && Number.isFinite(snapshot.totalCalvingEvents)
      ? Math.max(0, Math.floor(snapshot.totalCalvingEvents))
      : 0;

  // Rebuild glacier formations deterministically from restored ice/firn peaks
  const candidates: Array<{ x: number; z: number; score: number }> = [];
  for (let z = 1; z < state.height - 1; z += 1) {
    for (let x = 1; x < state.width - 1; x += 1) {
      const idx = computeIndex(x, z, state.width);
      const score = state.iceThickness01[idx] * 0.7 + state.firnCompaction01[idx] * 0.3;
      if (score >= 0.35) {
        candidates.push({ x, z, score });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score || a.z - b.z || a.x - b.x);

  const chosenFormations: Array<{ x: number; z: number }> = [];
  const cap = Math.min(state.formationCapacity, 18);
  for (let i = 0; i < candidates.length && chosenFormations.length < cap; i += 1) {
    const cand = candidates[i];
    const tooClose = chosenFormations.some(
      (c) => computeDistanceSq(c.x, c.z, cand.x, cand.z) < 2.4,
    );
    if (!tooClose) {
      chosenFormations.push({ x: cand.x, z: cand.z });
    }
  }

  if (chosenFormations.length > 0) {
    populateInstancesFromChosenFormations(grid, state, chosenFormations, true);
  } else {
    updateGlobalMetrics(state);
  }

  return state;
}

/**
 * Modifies terrain vertex colors in place to paint glacial blue-white ice sheets and dark slate moraine till.
 */
export function applyGlacierIcefieldToTerrainColors(
  params: ApplyGlacierIcefieldToTerrainColorsParams,
): number {
  const { geometry, grid, glacier } = params;
  if (!geometry || !grid || !glacier || !glacier.enabled) return 0;
  if (grid.width !== glacier.width || grid.height !== glacier.height) return 0;

  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr || !colorAttr.array) return 0;

  const colors = colorAttr.array as Float32Array;
  const iceRgb = params.glacialIceRgb ?? DEFAULT_GLACIAL_ICE_RGB;
  const moraineRgb = params.moraineSlateRgb ?? DEFAULT_MORAINE_SLATE_RGB;

  const width = glacier.width;
  const height = glacier.height;
  let tintedCount = 0;

  for (let z = 0; z < height; z += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = computeIndex(x, z, width);
      const ice = clamp01(glacier.iceThickness01[idx]);
      const moraine = clamp01(glacier.moraineSediment01[idx]);

      if (ice <= 0.05 && moraine <= 0.05) continue;

      const vertexOffset = idx * 3;
      if (vertexOffset + 2 >= colors.length) continue;

      const cr = Number.isFinite(colors[vertexOffset]) ? colors[vertexOffset] : 0.4;
      const cg = Number.isFinite(colors[vertexOffset + 1]) ? colors[vertexOffset + 1] : 0.4;
      const cb = Number.isFinite(colors[vertexOffset + 2]) ? colors[vertexOffset + 2] : 0.4;

      // Blend terminal moraine striated slate first
      const blendMoraine = Math.min(0.65, moraine * 0.56);
      const r1 = cr * (1 - blendMoraine) + moraineRgb[0] * blendMoraine;
      const g1 = cg * (1 - blendMoraine) + moraineRgb[1] * blendMoraine;
      const b1 = cb * (1 - blendMoraine) + moraineRgb[2] * blendMoraine;

      // Blend luminous compressed glacial blue-white ice on top
      const blendIce = Math.min(0.78, ice * 0.68);
      colors[vertexOffset] = clamp01(r1 * (1 - blendIce) + iceRgb[0] * blendIce);
      colors[vertexOffset + 1] = clamp01(g1 * (1 - blendIce) + iceRgb[1] * blendIce);
      colors[vertexOffset + 2] = clamp01(b1 * (1 - blendIce) + iceRgb[2] * blendIce);
      tintedCount += 1;
    }
  }

  if (tintedCount > 0) {
    colorAttr.needsUpdate = true;
  }
  return tintedCount;
}

// Module-scoped scratch objects for guaranteed zero per-frame heap allocations
const _tempPos = new THREE.Vector3();
const _tempEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tempQuat = new THREE.Quaternion();
const _tempScale = new THREE.Vector3();
const _tempMatrix = new THREE.Matrix4();

/**
 * Writes transformation matrices for glacial ice formations (seracs, ice shelves, penitentes).
 */
export function writeLivingGlacierFormationMatrices(
  grid: LivingTerrainGrid,
  state: LivingGlacierIcefieldState,
  matrixArray: Float32Array,
  kindFilter?: number,
  options?: WriteGlacierIcefieldMatricesOptions,
): number {
  if (
    !grid ||
    !state ||
    !(matrixArray instanceof Float32Array) ||
    matrixArray.length < MATRIX_ELEMENT_COUNT ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return 0;
  }

  const maxSlots = Math.floor(matrixArray.length / MATRIX_ELEMENT_COUNT);
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (state.width - 1) * cellSize * 0.5;
  const halfSpanZ = (state.height - 1) * cellSize * 0.5;
  const count = Math.min(state.activeFormationCount, state.formationCapacity);
  const reduced = Boolean(options?.prefersReducedMotion);
  const pulseAmp = reduced
    ? 0
    : clampRange(
        typeof options?.pulseAmplitude === 'number' && Number.isFinite(options.pulseAmplitude)
          ? options.pulseAmplitude
          : 0.02,
        0,
        0.15,
      );

  let written = 0;
  for (let f = 0; f < count && written < maxSlots; f += 1) {
    if (kindFilter !== undefined && state.formationKind[f] !== kindFilter) {
      continue;
    }

    const fx = state.formationCellX[f];
    const fz = state.formationCellZ[f];
    if (fx < 0 || fz < 0 || fx >= state.width || fz >= state.height) continue;

    const idx = computeIndex(fx, fz, state.width);
    const heightVal = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    const rawScale = state.glacierScale[f];
    const scale = Number.isFinite(rawScale) ? clampRange(rawScale, 0, 2.0) : 0;
    if (scale <= 0.02) continue;

    const pulse = reduced
      ? 1.0
      : 1.0 + Math.sin(state.elapsedSimTime * 1.15 + f * 0.8) * pulseAmp;
    const wx = fx * cellSize - halfSpanX;
    const wy = Math.max(0, heightVal - 0.04);
    const wz = fz * cellSize - halfSpanZ;
    const creak = reduced ? 0 : state.formationCreakAngle[f];
    const fHeight = Number.isFinite(state.formationHeight[f])
      ? clampRange(state.formationHeight[f], 0.5, 1.8)
      : 1.0;

    _tempPos.set(wx, wy, wz);
    _tempEuler.set(
      state.formationTiltX[f] + creak * 0.45,
      state.formationYawRad[f],
      state.formationTiltZ[f] + creak,
      'YXZ',
    );
    _tempQuat.setFromEuler(_tempEuler);
    _tempScale.set(scale * pulse, scale * fHeight, scale * pulse);

    _tempMatrix.compose(_tempPos, _tempQuat, _tempScale);
    _tempMatrix.toArray(matrixArray, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes transformation matrices for terminal & lateral moraine boulder ridges.
 */
export function writeLivingMoraineRidgeMatrices(
  grid: LivingTerrainGrid,
  state: LivingGlacierIcefieldState,
  matrixArray: Float32Array,
): number {
  if (
    !grid ||
    !state ||
    !(matrixArray instanceof Float32Array) ||
    matrixArray.length < MATRIX_ELEMENT_COUNT ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return 0;
  }

  const maxSlots = Math.floor(matrixArray.length / MATRIX_ELEMENT_COUNT);
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (state.width - 1) * cellSize * 0.5;
  const halfSpanZ = (state.height - 1) * cellSize * 0.5;
  const count = Math.min(state.activeMoraineCount, state.moraineCapacity, maxSlots);

  let written = 0;
  for (let m = 0; m < count; m += 1) {
    const mx = state.moraineCellX[m];
    const mz = state.moraineCellZ[m];
    if (mx < 0 || mz < 0 || mx >= state.width || mz >= state.height) continue;

    const idx = computeIndex(mx, mz, state.width);
    const heightVal = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    const baseScale = Number.isFinite(state.moraineScale[m])
      ? clampRange(state.moraineScale[m], 0.25, 1.5)
      : 0.6;
    const tillBoost = 0.85 + clamp01(state.moraineSediment01[idx]) * 0.35;
    const scale = baseScale * tillBoost;

    const wx = mx * cellSize - halfSpanX;
    const wy = Math.max(0, heightVal - 0.03);
    const wz = mz * cellSize - halfSpanZ;

    _tempPos.set(wx, wy, wz);
    _tempEuler.set(state.moraineTilt[m], state.moraineYawRad[m], -state.moraineTilt[m] * 0.6, 'YXZ');
    _tempQuat.setFromEuler(_tempEuler);
    _tempScale.set(scale, scale * 0.92, scale);

    _tempMatrix.compose(_tempPos, _tempQuat, _tempScale);
    _tempMatrix.toArray(matrixArray, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes transformation matrices for alpine spindrift ice-crystal motes.
 */
export function writeLivingSpindriftMoteMatrices(
  state: LivingGlacierIcefieldState,
  matrixArray: Float32Array,
  options?: WriteGlacierIcefieldMatricesOptions,
): number {
  if (
    !state ||
    !(matrixArray instanceof Float32Array) ||
    matrixArray.length < MATRIX_ELEMENT_COUNT
  ) {
    return 0;
  }

  const maxSlots = Math.floor(matrixArray.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeMoteCount, state.moteCapacity, maxSlots);
  const reduced = Boolean(options?.prefersReducedMotion);
  const surge = clamp01(state.glaciationSurge01);
  const calving = clamp01(state.calvingPulse01);

  let written = 0;
  for (let m = 0; m < count; m += 1) {
    const phase = Number.isFinite(state.motePhase[m]) ? state.motePhase[m] : 0;
    const radius = reduced ? 0 : clampRange(state.moteDriftRadius[m], 0, 1.8);
    const baseScale = clampRange(state.moteScale[m], 0.02, 0.35);
    const shimmer = reduced ? 1.0 : 0.86 + Math.sin(phase * 2.6) * 0.2;
    const scale = baseScale * (1.0 + surge * 0.4 + calving * 0.25) * shimmer;

    const ax = Number.isFinite(state.moteAnchorX[m]) ? state.moteAnchorX[m] : 0;
    const ay = Number.isFinite(state.moteAnchorY[m]) ? state.moteAnchorY[m] : 1.0;
    const az = Number.isFinite(state.moteAnchorZ[m]) ? state.moteAnchorZ[m] : 0;

    const x = ax + Math.cos(phase) * radius;
    const y = ay + (reduced ? 0 : Math.sin(phase * 1.45) * 0.16) + surge * 0.22;
    const z = az + Math.sin(phase * 0.85) * radius;

    _tempPos.set(x, y, z);
    _tempQuat.identity();
    _tempScale.set(scale, scale, scale);

    _tempMatrix.compose(_tempPos, _tempQuat, _tempScale);
    _tempMatrix.toArray(matrixArray, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Clears active counts and disables simulation cleanly on teardown.
 */
export function disposeLivingGlacierIcefieldState(
  state: LivingGlacierIcefieldState,
): void {
  if (!state) return;
  state.enabled = false;
  state.glaciationSurge01 = 0;
  state.calvingPulse01 = 0;
  state.iceGlow01 = 0;
  state.activeFormationCount = 0;
  state.activeMoraineCount = 0;
  state.activeMoteCount = 0;
  state.glaciatedCellCount = 0;
  state.moraineCellCount = 0;
  state.peakIceThickness01 = 0;
}

/**
 * Disposes Three.js geometries or materials cleanly without throwing on null/undefined.
 */
export function disposeLivingGlacierIcefieldResources(
  resources: ReadonlyArray<GlacierDisposableResource | null | undefined>,
): void {
  if (!resources) return;
  for (let i = 0; i < resources.length; i += 1) {
    const resource = resources[i];
    if (resource && typeof resource.dispose === 'function') {
      resource.dispose();
    }
  }
}
