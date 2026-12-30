import * as THREE from 'three';
import {
  TERRAIN_SOIL_TYPE,
  type LivingTerrainGrid,
} from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';
import type { LivingAtmosphereState } from './livingAtmosphereLightingEngine';
import type { LivingWeatherCloudsState } from './livingWeatherCloudsEngine';
import type { LivingGeothermalVentsState } from './livingGeothermalVentsEngine';
import type { LivingTectonicVolcanismState } from './livingTectonicVolcanismEngine';
import type { LivingCrystalGeodeState } from './livingCrystalGeodeEngine';
import type { LivingCoralReefState } from './livingCoralReefEngine';
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
} from './livingTerrainStorageEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_MANGROVE_ESTUARY_SCHEMA_VERSION = 2 as const;

export const MAX_LIVING_MANGROVE_TREES = 48;
export const MAX_LIVING_PNEUMATOPHORES = 64;
export const MAX_LIVING_ESTUARY_MOTES = 64;
export const MAX_MANGROVE_DELTA_SEC = 0.25;

export const DEFAULT_MANGROVE_GROWTH_RATE = 0.22;
export const DEFAULT_MANGROVE_SPRING_STIFFNESS = 18;
export const DEFAULT_MANGROVE_SPRING_DAMPING = 5.8;

export const MANGROVE_KIND_STILT = 0;       // Rhizophora (چندل با ریشه‌های پایه‌دار کمانی)
export const MANGROVE_KIND_AVICENNIA = 1;   // Avicennia marina (حرا با ریشه‌های تنفسی و سایه‌سار فشرده)
export const MANGROVE_KIND_ESTUARY_SHRUB = 2; // بوته‌های شورپسند حاشیه تالاب

export interface LivingMangroveEstuaryState {
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly treeCapacity: number;
  readonly pneumatophoreCapacity: number;
  readonly moteCapacity: number;

  // Grid layers (width * height)
  brackishSilt01: Float32Array;
  halophyteVitality01: Float32Array;
  salinitySediment01: Float32Array;
  mangroveScale: Float32Array;
  mangroveVelocity: Float32Array;

  // Tree instances (up to MAX_LIVING_MANGROVE_TREES)
  treeCellX: Int32Array;
  treeCellZ: Int32Array;
  treeTiltX: Float32Array;
  treeTiltZ: Float32Array;
  treeYawRad: Float32Array;
  treeKind: Uint8Array;
  treeSwayAngle: Float32Array;
  treeSwayVelocity: Float32Array;
  treeCanopyHeight: Float32Array;
  treeMaturity01: Float32Array;
  activeTreeCount: number;

  // Pneumatophore instances (slender vertical breathing roots poking through mud)
  pneumatophoreCellX: Int32Array;
  pneumatophoreCellZ: Int32Array;
  pneumatophoreHeight: Float32Array;
  pneumatophoreTilt: Float32Array;
  pneumatophoreSwayAngle: Float32Array;
  pneumatophoreSwayVelocity: Float32Array;
  pneumatophorePhase: Float32Array;
  activePneumatophoreCount: number;

  // Estuary Motes (phosphorescent wetland fireflies / humid vapor motes)
  moteAnchorX: Float32Array;
  moteAnchorY: Float32Array;
  moteAnchorZ: Float32Array;
  motePhase: Float32Array;
  moteSpeed: Float32Array;
  moteOrbitRadius: Float32Array;
  moteScale: Float32Array;
  activeMoteCount: number;

  // Global simulation properties
  enabled: boolean;
  surgeBoost01: number;
  estuaryGlow01: number;
  estuaryWorldX: number;
  estuaryWorldY: number;
  estuaryWorldZ: number;
  siltCellCount: number;
  activeHalophyteCellCount: number;
  peakSedimentation01: number;
  totalSurgeEvents: number;
  totalTreesSprouted: number;
  elapsedSimTime: number;
  tick: number;
}

export interface CreateLivingMangroveEstuaryOptions {
  enabled?: boolean;
  seedTrees?: boolean;
  flow?: LivingWaterFlowState | null;
  moisture?: LivingSoilMoistureState | null;
  coralReef?: LivingCoralReefState | null;
  targetTreeCount?: number;
}

export interface StepLivingMangroveEstuaryOptions {
  flow?: LivingWaterFlowState | null;
  moisture?: LivingSoilMoistureState | null;
  atmosphere?: LivingAtmosphereState | null;
  weather?: LivingWeatherCloudsState | null;
  geothermal?: LivingGeothermalVentsState | null;
  volcanism?: LivingTectonicVolcanismState | null;
  crystalGeode?: LivingCrystalGeodeState | null;
  coralReef?: LivingCoralReefState | null;
  mangroveGrowthRate?: number;
  springStiffness?: number;
  springDamping?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
}

export interface WriteMangroveEstuaryMatricesOptions {
  prefersReducedMotion?: boolean;
  pulseAmplitude?: number;
  scaleMultiplier?: number;
}

export interface ApplyMangroveEstuaryToTerrainColorsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  estuary: LivingMangroveEstuaryState;
  siltMudRgb?: readonly [number, number, number];
  halophyteGlowRgb?: readonly [number, number, number];
}

export interface LivingMangroveEstuarySummary {
  enabled: boolean;
  activeTreeCount: number;
  activePneumatophoreCount: number;
  activeMoteCount: number;
  siltCellCount: number;
  activeHalophyteCellCount: number;
  siltCoveragePercent: number;
  halophyteCoveragePercent: number;
  peakSedimentationPercent: number;
  totalSurgeEvents: number;
  totalTreesSprouted: number;
  isSurging: boolean;
  statusFa: string;
}

export interface LivingMangroveEstuarySnapshot {
  schemaVersion: 2;
  width: number;
  height: number;
  enabled: boolean;
  brackishSiltB64: string;
  halophyteVitalityB64: string;
  salinitySedimentB64: string;
  totalSurgeEvents: number;
  totalTreesSprouted: number;
}

export interface MangroveDisposableResource {
  dispose: () => void;
}

const DEFAULT_SILT_MUD_RGB: readonly [number, number, number] = [0.22, 0.28, 0.19];
const DEFAULT_HALOPHYTE_GLOW_RGB: readonly [number, number, number] = [0.30, 0.58, 0.36];

const PNEUMATOPHORE_OFFSETS: ReadonlyArray<readonly [number, number]> = [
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

function resolveSoilSuitability01(grid: LivingTerrainGrid, idx: number): number {
  const soilType = grid.soilTypes ? grid.soilTypes[idx] : TERRAIN_SOIL_TYPE.DRY_SOIL;
  switch (soilType) {
    case TERRAIN_SOIL_TYPE.SAND:
      return 0.92;
    case TERRAIN_SOIL_TYPE.GRASS:
      return 0.78;
    case TERRAIN_SOIL_TYPE.DRY_SOIL:
      return 0.65;
    case TERRAIN_SOIL_TYPE.ROCK:
      return 0.12;
    case TERRAIN_SOIL_TYPE.SNOW:
      return 0.05;
    default:
      return 0.5;
  }
}

function resolveSafeWaterDepth(
  flow: LivingWaterFlowState | null | undefined,
  idx: number,
  fallback: number,
): number {
  if (!flow || !flow.waterDepth || idx >= flow.waterDepth.length) return fallback;
  const depth = flow.waterDepth[idx];
  return Number.isFinite(depth) && depth > 0 ? depth : 0;
}

function resolveSafeMoisture(
  moisture: LivingSoilMoistureState | null | undefined,
  idx: number,
  fallback: number,
): number {
  if (!moisture || !moisture.moisture || idx >= moisture.moisture.length) return fallback;
  const value = moisture.moisture[idx];
  return Number.isFinite(value) ? clamp01(value) : fallback;
}

function isEstuaryCandidate(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState | null | undefined,
  moisture: LivingSoilMoistureState | null | undefined,
  x: number,
  z: number,
): boolean {
  const idx = computeIndex(x, z, grid.width);
  const rawSlope = grid.slopes && idx < grid.slopes.length ? grid.slopes[idx] : 0;
  const slope = Number.isFinite(rawSlope) ? rawSlope : 0;
  if (slope > 0.48) return false;

  const waterDepth = resolveSafeWaterDepth(flow, idx, 0);
  const moist = resolveSafeMoisture(moisture, idx, 0.5);
  const heightVal = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;

  // Mangroves thrive in shallow tidal margins, low coastal flats, or high-moisture basins
  return (
    (waterDepth >= 0.03 && waterDepth <= 1.25) ||
    (waterDepth < 0.03 && moist >= 0.35 && heightVal <= 3.6) ||
    heightVal <= 1.35
  );
}

function recomputeEstuaryCentroid(
  grid: LivingTerrainGrid,
  state: LivingMangroveEstuaryState,
): void {
  const count = state.activeTreeCount;
  if (count <= 0) {
    state.estuaryWorldX = 0;
    state.estuaryWorldY = 0;
    state.estuaryWorldZ = 0;
    return;
  }

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (state.width - 1) * cellSize * 0.5;
  const halfSpanZ = (state.height - 1) * cellSize * 0.5;

  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  let valid = 0;

  for (let t = 0; t < count; t += 1) {
    const tx = state.treeCellX[t];
    const tz = state.treeCellZ[t];
    if (tx < 0 || tz < 0 || tx >= state.width || tz >= state.height) continue;
    const idx = computeIndex(tx, tz, state.width);
    const groundY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    sumX += tx * cellSize - halfSpanX;
    sumY += groundY + 0.9;
    sumZ += tz * cellSize - halfSpanZ;
    valid += 1;
  }

  if (valid > 0) {
    state.estuaryWorldX = sumX / valid;
    state.estuaryWorldY = sumY / valid;
    state.estuaryWorldZ = sumZ / valid;
  } else {
    state.estuaryWorldX = 0;
    state.estuaryWorldY = 0;
    state.estuaryWorldZ = 0;
  }
}

function populateInstancesFromChosenTrees(
  grid: LivingTerrainGrid,
  state: LivingMangroveEstuaryState,
  chosenTrees: ReadonlyArray<{ x: number; z: number }>,
  preserveLayerData: boolean,
): void {
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (state.width - 1) * cellSize * 0.5;
  const halfSpanZ = (state.height - 1) * cellSize * 0.5;

  let treeCount = 0;
  for (let i = 0; i < chosenTrees.length && treeCount < state.treeCapacity; i += 1) {
    const pos = chosenTrees[i];
    const idx = computeIndex(pos.x, pos.z, state.width);
    state.treeCellX[treeCount] = pos.x;
    state.treeCellZ[treeCount] = pos.z;
    state.treeTiltX[treeCount] = Math.sin(pos.x * 2.7 + pos.z) * 0.07;
    state.treeTiltZ[treeCount] = Math.cos(pos.z * 2.3 - pos.x) * 0.07;
    state.treeYawRad[treeCount] = (pos.x * 1.618 + pos.z * 2.718) % (Math.PI * 2);

    const kindRoll = (pos.x * 7 + pos.z * 13) % 10;
    state.treeKind[treeCount] =
      kindRoll < 4
        ? MANGROVE_KIND_STILT
        : kindRoll < 7
          ? MANGROVE_KIND_AVICENNIA
          : MANGROVE_KIND_ESTUARY_SHRUB;

    state.treeSwayAngle[treeCount] = 0;
    state.treeSwayVelocity[treeCount] = 0;
    state.treeCanopyHeight[treeCount] = 0.92 + ((pos.x + pos.z) % 5) * 0.11;
    state.treeMaturity01[treeCount] = 0.72 + ((pos.x * pos.z) % 4) * 0.07;
    state.mangroveScale[treeCount] = 0.86;
    state.mangroveVelocity[treeCount] = 0;

    if (!preserveLayerData) {
      state.brackishSilt01[idx] = Math.max(state.brackishSilt01[idx], 0.65);
      state.halophyteVitality01[idx] = Math.max(state.halophyteVitality01[idx], 0.8);
      state.salinitySediment01[idx] = Math.max(state.salinitySediment01[idx], 0.45);
    }
    treeCount += 1;
  }
  state.activeTreeCount = treeCount;
  if (!preserveLayerData) {
    state.totalTreesSprouted = treeCount;
  }

  // Seed pneumatophores (breathing roots) around trees in shallow tidal mud
  let pCount = 0;
  for (let t = 0; t < treeCount && pCount < state.pneumatophoreCapacity; t += 1) {
    const tx = state.treeCellX[t];
    const tz = state.treeCellZ[t];

    for (let o = 0; o < PNEUMATOPHORE_OFFSETS.length; o += 1) {
      if (pCount >= state.pneumatophoreCapacity) break;
      const ox = PNEUMATOPHORE_OFFSETS[o][0];
      const oz = PNEUMATOPHORE_OFFSETS[o][1];
      const px = tx + ox;
      const pz = tz + oz;
      if (px < 0 || px >= state.width || pz < 0 || pz >= state.height) continue;

      const pidx = computeIndex(px, pz, state.width);
      const pSlope = grid.slopes && pidx < grid.slopes.length ? grid.slopes[pidx] : 0;
      if (Number.isFinite(pSlope) && pSlope > 0.62) continue;

      state.pneumatophoreCellX[pCount] = px;
      state.pneumatophoreCellZ[pCount] = pz;
      state.pneumatophoreHeight[pCount] = 0.36 + ((px * 3 + pz * 7) % 5) * 0.08;
      state.pneumatophoreTilt[pCount] = (((px + pz) % 3) - 1) * 0.06;
      state.pneumatophoreSwayAngle[pCount] = 0;
      state.pneumatophoreSwayVelocity[pCount] = 0;
      state.pneumatophorePhase[pCount] = (px * 1.3 + pz * 2.1) % (Math.PI * 2);
      pCount += 1;

      if (!preserveLayerData) {
        state.brackishSilt01[pidx] = Math.max(state.brackishSilt01[pidx], 0.42);
      }
    }
  }
  state.activePneumatophoreCount = pCount;

  // Seed phosphorescent estuary firefly motes
  const moteCount = treeCount > 0 ? Math.min(state.moteCapacity, treeCount * 3) : 0;
  for (let m = 0; m < moteCount; m += 1) {
    const tIdx = m % treeCount;
    const tx = state.treeCellX[tIdx];
    const tz = state.treeCellZ[tIdx];
    const tidx = computeIndex(tx, tz, state.width);
    const th = Number.isFinite(grid.heights[tidx]) ? grid.heights[tidx] : 0;

    const wx = tx * cellSize - halfSpanX + (((m * 17) % 7) - 3) * 0.14;
    const wy = th + 0.55 + ((m * 13) % 5) * 0.22;
    const wz = tz * cellSize - halfSpanZ + (((m * 23) % 7) - 3) * 0.14;

    state.moteAnchorX[m] = wx;
    state.moteAnchorY[m] = wy;
    state.moteAnchorZ[m] = wz;
    state.motePhase[m] = (m * 1.25) % (Math.PI * 2);
    state.moteSpeed[m] = 0.75 + ((m * 11) % 6) * 0.18;
    state.moteOrbitRadius[m] = 0.24 + ((m * 19) % 5) * 0.08;
    state.moteScale[m] = 0.075 + ((m * 7) % 4) * 0.025;
  }
  state.activeMoteCount = moteCount;

  recomputeEstuaryCentroid(grid, state);
  updateGlobalMetrics(state);
}

function seedInitialMangroveEstuary(
  grid: LivingTerrainGrid,
  state: LivingMangroveEstuaryState,
  options?: CreateLivingMangroveEstuaryOptions,
): void {
  const candidates: Array<{ x: number; z: number; score: number }> = [];
  const flow = options?.flow;
  const moisture = options?.moisture;
  const coralReef = options?.coralReef;

  const minBound = state.width > 4 && state.height > 4 ? 1 : 0;
  const maxX = state.width - minBound;
  const maxZ = state.height - minBound;

  for (let z = minBound; z < maxZ; z += 1) {
    for (let x = minBound; x < maxX; x += 1) {
      if (isEstuaryCandidate(grid, flow, moisture, x, z)) {
        const idx = computeIndex(x, z, state.width);
        const waterDepth = resolveSafeWaterDepth(flow, idx, 0.35);
        const soilSuitability = resolveSoilSuitability01(grid, idx);
        const reefCalcareous =
          coralReef && coralReef.calcareousCrust01 && idx < coralReef.calcareousCrust01.length
            ? clamp01(coralReef.calcareousCrust01[idx])
            : 0;
        const heightVal = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
        const lowElevationBonus = clamp01(1 - heightVal / 5.5) * 0.6;
        const score =
          1.0 -
          Math.abs(waterDepth - 0.35) * 0.9 +
          soilSuitability * 0.45 +
          lowElevationBonus +
          reefCalcareous * 0.25;
        candidates.push({ x, z, score });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.z - b.z || a.x - b.x);

  const requestedTarget =
    typeof options?.targetTreeCount === 'number' && Number.isFinite(options.targetTreeCount)
      ? Math.max(1, Math.floor(options.targetTreeCount))
      : Math.max(8, Math.min(24, Math.floor(candidates.length * 0.35)));
  const targetTrees = Math.min(state.treeCapacity, requestedTarget);

  const chosenTrees: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < candidates.length; i += 1) {
    if (chosenTrees.length >= targetTrees) break;
    const cand = candidates[i];
    const tooClose = chosenTrees.some(
      (c) => computeDistanceSq(c.x, c.z, cand.x, cand.z) < 2.6,
    );
    if (!tooClose) {
      chosenTrees.push({ x: cand.x, z: cand.z });
    }
  }

  if (chosenTrees.length === 0) {
    const cx = Math.floor(state.width * 0.5);
    const cz = Math.floor(state.height * 0.5);
    chosenTrees.push({ x: cx, z: cz });
  }

  populateInstancesFromChosenTrees(grid, state, chosenTrees, false);
}

function updateGlobalMetrics(state: LivingMangroveEstuaryState): void {
  let siltCells = 0;
  let halophyteCells = 0;
  let peakSediment = 0;

  for (let i = 0; i < state.cellCount; i += 1) {
    const silt = state.brackishSilt01[i];
    const halo = state.halophyteVitality01[i];
    if (silt > 0.1) siltCells += 1;
    if (halo > 0.1) halophyteCells += 1;
    if (silt > peakSediment) peakSediment = silt;
  }

  state.siltCellCount = siltCells;
  state.activeHalophyteCellCount = halophyteCells;
  state.peakSedimentation01 = clamp01(peakSediment);
}

/**
 * Creates the typed-array state for Living Mangrove Estuary simulation (Phase 35).
 */
export function createLivingMangroveEstuaryState(
  grid: LivingTerrainGrid,
  options?: CreateLivingMangroveEstuaryOptions,
): LivingMangroveEstuaryState {
  const width = Math.max(2, Math.floor(Number.isFinite(grid.width) ? grid.width : 8));
  const height = Math.max(2, Math.floor(Number.isFinite(grid.height) ? grid.height : 8));
  const cellCount = width * height;

  const treeCapacity = MAX_LIVING_MANGROVE_TREES;
  const pneumatophoreCapacity = MAX_LIVING_PNEUMATOPHORES;
  const moteCapacity = MAX_LIVING_ESTUARY_MOTES;

  const state: LivingMangroveEstuaryState = {
    width,
    height,
    cellCount,
    treeCapacity,
    pneumatophoreCapacity,
    moteCapacity,

    brackishSilt01: new Float32Array(cellCount),
    halophyteVitality01: new Float32Array(cellCount),
    salinitySediment01: new Float32Array(cellCount),
    mangroveScale: new Float32Array(treeCapacity),
    mangroveVelocity: new Float32Array(treeCapacity),

    treeCellX: new Int32Array(treeCapacity).fill(-1),
    treeCellZ: new Int32Array(treeCapacity).fill(-1),
    treeTiltX: new Float32Array(treeCapacity),
    treeTiltZ: new Float32Array(treeCapacity),
    treeYawRad: new Float32Array(treeCapacity),
    treeKind: new Uint8Array(treeCapacity),
    treeSwayAngle: new Float32Array(treeCapacity),
    treeSwayVelocity: new Float32Array(treeCapacity),
    treeCanopyHeight: new Float32Array(treeCapacity),
    treeMaturity01: new Float32Array(treeCapacity),
    activeTreeCount: 0,

    pneumatophoreCellX: new Int32Array(pneumatophoreCapacity).fill(-1),
    pneumatophoreCellZ: new Int32Array(pneumatophoreCapacity).fill(-1),
    pneumatophoreHeight: new Float32Array(pneumatophoreCapacity),
    pneumatophoreTilt: new Float32Array(pneumatophoreCapacity),
    pneumatophoreSwayAngle: new Float32Array(pneumatophoreCapacity),
    pneumatophoreSwayVelocity: new Float32Array(pneumatophoreCapacity),
    pneumatophorePhase: new Float32Array(pneumatophoreCapacity),
    activePneumatophoreCount: 0,

    moteAnchorX: new Float32Array(moteCapacity),
    moteAnchorY: new Float32Array(moteCapacity),
    moteAnchorZ: new Float32Array(moteCapacity),
    motePhase: new Float32Array(moteCapacity),
    moteSpeed: new Float32Array(moteCapacity),
    moteOrbitRadius: new Float32Array(moteCapacity),
    moteScale: new Float32Array(moteCapacity),
    activeMoteCount: 0,

    enabled: options?.enabled ?? true,
    surgeBoost01: 0,
    estuaryGlow01: 0.35,
    estuaryWorldX: 0,
    estuaryWorldY: 0,
    estuaryWorldZ: 0,
    siltCellCount: 0,
    activeHalophyteCellCount: 0,
    peakSedimentation01: 0,
    totalSurgeEvents: 0,
    totalTreesSprouted: 0,
    elapsedSimTime: 0,
    tick: 0,
  };

  const seed = options?.seedTrees ?? true;
  if (seed) {
    seedInitialMangroveEstuary(grid, state, options);
  }

  return state;
}

/**
 * Steps the mangrove estuary simulation forward by deltaSec seconds with zero heap allocation.
 */
export function stepLivingMangroveEstuary(
  grid: LivingTerrainGrid,
  state: LivingMangroveEstuaryState,
  deltaSec: number,
  options?: StepLivingMangroveEstuaryOptions,
): void {
  if (!grid || !state || !state.enabled) return;

  const maxDelta = sanitizePositive(options?.maxDeltaSec, MAX_MANGROVE_DELTA_SEC, 1.0);
  const rawDelta =
    typeof deltaSec === 'number' && Number.isFinite(deltaSec) && deltaSec > 0
      ? deltaSec
      : 0.016;
  const dt = Math.max(0.001, Math.min(rawDelta, maxDelta));

  state.elapsedSimTime += dt;
  state.tick += 1;

  const reduced = Boolean(options?.prefersReducedMotion);
  const growthRate = sanitizePositive(
    options?.mangroveGrowthRate,
    DEFAULT_MANGROVE_GROWTH_RATE,
    2.0,
  );
  const stiffness = sanitizePositive(
    options?.springStiffness,
    DEFAULT_MANGROVE_SPRING_STIFFNESS,
    100,
  );
  const damping = sanitizePositive(
    options?.springDamping,
    DEFAULT_MANGROVE_SPRING_DAMPING,
    50,
  );

  const flow = options?.flow;
  const moisture = options?.moisture;
  const weather = options?.weather;
  const atmosphere = options?.atmosphere;
  const geothermal = options?.geothermal;
  const volcanism = options?.volcanism;
  const coralReef = options?.coralReef;

  // Decay tidal surge boost smoothly
  if (state.surgeBoost01 > 0) {
    state.surgeBoost01 = Math.max(0, state.surgeBoost01 - dt * 0.26);
  }

  const surge = clamp01(state.surgeBoost01);
  const globalRainFactor =
    weather && weather.cellCount > 0 && Number.isFinite(weather.rainCellCount)
      ? clamp01(weather.rainCellCount / Math.max(1, weather.cellCount) * 2.5)
      : 0;

  // Compute twilight/nocturnal bioluminescent glow factor from atmosphere
  const twilightFactor =
    atmosphere && Number.isFinite(atmosphere.fireflyGlow01)
      ? clamp01(0.32 + atmosphere.fireflyGlow01 * 0.68)
      : atmosphere && atmosphere.targetPreset === 'snowy_night'
        ? 1.0
        : atmosphere && atmosphere.targetPreset === 'amber_sunset'
          ? 0.72
          : 0.34;
  state.estuaryGlow01 = clamp01(twilightFactor * 0.75 + surge * 0.35);

  const hasRainRate = Boolean(weather && weather.rainRate01 && weather.rainRate01.length >= state.cellCount);
  const hasCoralCrust = Boolean(
    coralReef && coralReef.calcareousCrust01 && coralReef.calcareousCrust01.length >= state.cellCount,
  );
  const hasGeothermalHeat = Boolean(
    geothermal && geothermal.heatField01 && geothermal.heatField01.length >= state.cellCount,
  );
  const hasLavaDepth = Boolean(
    volcanism && volcanism.lavaDepth01 && volcanism.lavaDepth01.length >= state.cellCount,
  );

  // 1. Grid brackish silt, halophyte vitality & salinity sediment dynamics
  for (let i = 0; i < state.cellCount; i += 1) {
    const waterDepth = resolveSafeWaterDepth(flow, i, 0.28);
    const moist = resolveSafeMoisture(moisture, i, 0.5);
    const localRain = hasRainRate ? clamp01(weather!.rainRate01[i]) : globalRainFactor;
    const coralBoost = hasCoralCrust ? clamp01(coralReef!.calcareousCrust01[i]) * 0.18 : 0;
    const warmBoost = hasGeothermalHeat ? clamp01(geothermal!.heatField01[i]) * 0.12 : 0;
    const lavaStress = hasLavaDepth ? clamp01(volcanism!.lavaDepth01[i] * 1.4) : 0;
    const groundHeight = Number.isFinite(grid.heights[i]) ? grid.heights[i] : 0;

    const inTidalZone =
      (waterDepth >= 0.02 && waterDepth <= 1.25) ||
      (moist >= 0.38 && groundHeight <= 2.8);

    if (inTidalZone && lavaStress < 0.35) {
      const siltTarget = clamp01(0.32 + moist * 0.42 + surge * 0.34 + coralBoost);
      state.brackishSilt01[i] = clamp01(
        state.brackishSilt01[i] + (siltTarget - state.brackishSilt01[i]) * (growthRate * 0.85 * dt),
      );

      const haloTarget = clamp01(
        0.38 + moist * 0.44 + localRain * 0.22 + warmBoost - lavaStress * 0.5,
      );
      state.halophyteVitality01[i] = clamp01(
        state.halophyteVitality01[i] + (haloTarget - state.halophyteVitality01[i]) * (growthRate * dt),
      );

      // Salinity rises on tidal surge and calcareous marine mixing, dilutes with rainfall
      const salinityTarget = clamp01(
        0.38 + surge * 0.42 + coralBoost * 0.8 - localRain * 0.24,
      );
      state.salinitySediment01[i] = clamp01(
        state.salinitySediment01[i] +
          (salinityTarget - state.salinitySediment01[i]) * (growthRate * 0.65 * dt),
      );
    } else {
      const decayMult = 1 + lavaStress * 3.0;
      state.brackishSilt01[i] = Math.max(0, state.brackishSilt01[i] - dt * 0.022 * decayMult);
      state.halophyteVitality01[i] = Math.max(
        0,
        state.halophyteVitality01[i] - dt * 0.03 * decayMult,
      );
      state.salinitySediment01[i] = Math.max(0, state.salinitySediment01[i] - dt * 0.018);
    }
  }

  // 2. Tree spring growth & tidal current sway dynamics
  const treeCount = state.activeTreeCount;
  for (let t = 0; t < treeCount; t += 1) {
    const tx = state.treeCellX[t];
    const tz = state.treeCellZ[t];
    if (tx < 0 || tz < 0 || tx >= state.width || tz >= state.height) continue;

    const idx = computeIndex(tx, tz, state.width);
    const vitality = state.halophyteVitality01[idx];
    const maturity = clampRange(state.treeMaturity01[t], 0.4, 1.2);
    const targetScale = clampRange(
      (0.45 + vitality * 0.58 + surge * 0.22) * maturity,
      0.15,
      1.65,
    );

    if (reduced) {
      state.mangroveScale[t] = targetScale;
      state.mangroveVelocity[t] = 0;
      state.treeSwayAngle[t] = 0;
      state.treeSwayVelocity[t] = 0;
    } else {
      // Spring-damper scale pop-in
      const disp = targetScale - state.mangroveScale[t];
      const accel = disp * stiffness - state.mangroveVelocity[t] * damping;
      state.mangroveVelocity[t] = clampRange(state.mangroveVelocity[t] + accel * dt, -8, 8);
      state.mangroveScale[t] = clampRange(
        state.mangroveScale[t] + state.mangroveVelocity[t] * dt,
        0.08,
        1.85,
      );

      // Tidal breeze & water current sway
      const swayTarget =
        Math.sin(state.elapsedSimTime * 1.35 + t * 0.72) * (0.045 + surge * 0.075);
      const sDisp = swayTarget - state.treeSwayAngle[t];
      const sAccel = sDisp * (stiffness * 0.55) - state.treeSwayVelocity[t] * damping;
      state.treeSwayVelocity[t] = clampRange(state.treeSwayVelocity[t] + sAccel * dt, -4, 4);
      state.treeSwayAngle[t] = clampRange(
        state.treeSwayAngle[t] + state.treeSwayVelocity[t] * dt,
        -0.32,
        0.32,
      );
    }
  }

  // 3. Pneumatophore breathing root oscillation
  const pCount = state.activePneumatophoreCount;
  for (let p = 0; p < pCount; p += 1) {
    if (reduced) {
      state.pneumatophoreSwayAngle[p] = 0;
      state.pneumatophoreSwayVelocity[p] = 0;
    } else {
      state.pneumatophorePhase[p] += dt * (1.7 + surge * 0.9);
      state.pneumatophoreSwayAngle[p] =
        Math.sin(state.pneumatophorePhase[p]) * (0.038 + surge * 0.03);
    }
  }

  // 4. Phosphorescent estuary firefly motes
  const mCount = state.activeMoteCount;
  for (let m = 0; m < mCount; m += 1) {
    if (!reduced) {
      const speed = state.moteSpeed[m];
      state.motePhase[m] += dt * speed * (1.0 + surge * 0.55);
    }
  }

  updateGlobalMetrics(state);
}

/**
 * Triggers an energetic tidal surge and mangrove sedimentation burst.
 */
export function triggerMangroveTidalSurgeBurst(
  state: LivingMangroveEstuaryState,
  intensity = 0.9,
): void {
  if (!state) return;
  const factor = clamp01(intensity);
  if (factor <= 0) return;

  state.surgeBoost01 = clamp01(state.surgeBoost01 + factor);
  state.estuaryGlow01 = clamp01(state.estuaryGlow01 + factor * 0.35);
  state.totalSurgeEvents += 1;

  for (let t = 0; t < state.activeTreeCount; t += 1) {
    state.mangroveVelocity[t] = clampRange(state.mangroveVelocity[t] + 0.45 * factor, -8, 8);
    state.treeSwayVelocity[t] = clampRange(state.treeSwayVelocity[t] + 0.24 * factor, -4, 4);
  }
  for (let i = 0; i < state.cellCount; i += 1) {
    if (state.brackishSilt01[i] > 0.05) {
      state.brackishSilt01[i] = clamp01(state.brackishSilt01[i] + 0.26 * factor);
      state.halophyteVitality01[i] = clamp01(state.halophyteVitality01[i] + 0.22 * factor);
      state.salinitySediment01[i] = clamp01(state.salinitySediment01[i] + 0.24 * factor);
    }
  }
  updateGlobalMetrics(state);
}

/**
 * Prunes overgrown root clusters and relieves silt buildup non-destructively.
 */
export function pruneMangroveRootsAndCanopy(state: LivingMangroveEstuaryState): void {
  if (!state) return;
  for (let t = 0; t < state.activeTreeCount; t += 1) {
    state.mangroveScale[t] = Math.max(0.38, state.mangroveScale[t] * 0.68);
    state.mangroveVelocity[t] = 0;
    state.treeSwayVelocity[t] = 0;
  }
  for (let i = 0; i < state.cellCount; i += 1) {
    state.brackishSilt01[i] *= 0.6;
    state.halophyteVitality01[i] *= 0.72;
    state.salinitySediment01[i] *= 0.65;
  }
  state.surgeBoost01 = 0;
  updateGlobalMetrics(state);
}

/**
 * Resets the mangrove estuary to deterministic initial seed conditions.
 */
export function resetLivingMangroveEstuary(
  grid: LivingTerrainGrid,
  state: LivingMangroveEstuaryState,
  options?: CreateLivingMangroveEstuaryOptions,
): void {
  if (!grid || !state) return;

  state.brackishSilt01.fill(0);
  state.halophyteVitality01.fill(0);
  state.salinitySediment01.fill(0);
  state.mangroveScale.fill(0);
  state.mangroveVelocity.fill(0);

  state.treeCellX.fill(-1);
  state.treeCellZ.fill(-1);
  state.treeTiltX.fill(0);
  state.treeTiltZ.fill(0);
  state.treeYawRad.fill(0);
  state.treeKind.fill(0);
  state.treeSwayAngle.fill(0);
  state.treeSwayVelocity.fill(0);
  state.treeCanopyHeight.fill(0);
  state.treeMaturity01.fill(0);
  state.activeTreeCount = 0;

  state.pneumatophoreCellX.fill(-1);
  state.pneumatophoreCellZ.fill(-1);
  state.pneumatophoreHeight.fill(0);
  state.pneumatophoreTilt.fill(0);
  state.pneumatophoreSwayAngle.fill(0);
  state.pneumatophoreSwayVelocity.fill(0);
  state.pneumatophorePhase.fill(0);
  state.activePneumatophoreCount = 0;

  state.moteAnchorX.fill(0);
  state.moteAnchorY.fill(0);
  state.moteAnchorZ.fill(0);
  state.motePhase.fill(0);
  state.moteSpeed.fill(0);
  state.moteOrbitRadius.fill(0);
  state.moteScale.fill(0);
  state.activeMoteCount = 0;

  state.surgeBoost01 = 0;
  state.estuaryGlow01 = 0.35;
  state.estuaryWorldX = 0;
  state.estuaryWorldY = 0;
  state.estuaryWorldZ = 0;
  state.siltCellCount = 0;
  state.activeHalophyteCellCount = 0;
  state.peakSedimentation01 = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;

  seedInitialMangroveEstuary(grid, state, options);
}

/**
 * Samples a formatted summary object for the HUD drawer (never called inside useFrame).
 */
export function sampleLivingMangroveEstuarySummary(
  state: LivingMangroveEstuaryState,
): LivingMangroveEstuarySummary {
  const siltCoveragePercent =
    state.cellCount > 0 ? Math.round((state.siltCellCount / state.cellCount) * 100) : 0;
  const halophyteCoveragePercent =
    state.cellCount > 0
      ? Math.round((state.activeHalophyteCellCount / state.cellCount) * 100)
      : 0;
  const peakSedimentationPercent = Math.round(clamp01(state.peakSedimentation01) * 100);
  const isSurging = state.surgeBoost01 > 0.15;

  let statusFa = 'تالاب پایدار و سرسبز';
  if (!state.enabled) {
    statusFa = 'متوقف (حفظ ساختار حرا)';
  } else if (isSurging) {
    statusFa = 'جهش جزرومدی و رسوب‌گذاری فعال';
  } else if (state.activeTreeCount === 0) {
    statusFa = 'بدون پوشش حرا';
  } else if (halophyteCoveragePercent > 30) {
    statusFa = 'جنگل حرا و تالاب انبوه';
  }

  return {
    enabled: state.enabled,
    activeTreeCount: state.activeTreeCount,
    activePneumatophoreCount: state.activePneumatophoreCount,
    activeMoteCount: state.activeMoteCount,
    siltCellCount: state.siltCellCount,
    activeHalophyteCellCount: state.activeHalophyteCellCount,
    siltCoveragePercent,
    halophyteCoveragePercent,
    peakSedimentationPercent,
    totalSurgeEvents: state.totalSurgeEvents,
    totalTreesSprouted: state.totalTreesSprouted,
    isSurging,
    statusFa,
  };
}

/**
 * Snapshot for persistence (strictly schemaVersion: 2).
 */
export function createLivingMangroveEstuarySnapshot(
  state: LivingMangroveEstuaryState,
): LivingMangroveEstuarySnapshot {
  return {
    schemaVersion: LIVING_MANGROVE_ESTUARY_SCHEMA_VERSION,
    width: state.width,
    height: state.height,
    enabled: state.enabled,
    brackishSiltB64: encodeBytesToBase64(new Uint8Array(state.brackishSilt01.buffer)),
    halophyteVitalityB64: encodeBytesToBase64(new Uint8Array(state.halophyteVitality01.buffer)),
    salinitySedimentB64: encodeBytesToBase64(new Uint8Array(state.salinitySediment01.buffer)),
    totalSurgeEvents: state.totalSurgeEvents,
    totalTreesSprouted: state.totalTreesSprouted,
  };
}

/**
 * Restores state from a schemaVersion: 2 snapshot and rebuilds tree/root/mote instances.
 */
export function restoreLivingMangroveEstuarySnapshot(
  grid: LivingTerrainGrid,
  snapshot: LivingMangroveEstuarySnapshot,
): LivingMangroveEstuaryState | null {
  if (
    !grid ||
    !snapshot ||
    snapshot.schemaVersion !== LIVING_MANGROVE_ESTUARY_SCHEMA_VERSION ||
    snapshot.width !== grid.width ||
    snapshot.height !== grid.height
  ) {
    return null;
  }

  const state = createLivingMangroveEstuaryState(grid, {
    enabled: Boolean(snapshot.enabled),
    seedTrees: false,
  });

  if (snapshot.brackishSiltB64) {
    const bytes = decodeBase64ToBytes(snapshot.brackishSiltB64);
    if (bytes && bytes.length === state.brackishSilt01.byteLength) {
      new Uint8Array(state.brackishSilt01.buffer).set(bytes);
    }
  }
  if (snapshot.halophyteVitalityB64) {
    const bytes = decodeBase64ToBytes(snapshot.halophyteVitalityB64);
    if (bytes && bytes.length === state.halophyteVitality01.byteLength) {
      new Uint8Array(state.halophyteVitality01.buffer).set(bytes);
    }
  }
  if (snapshot.salinitySedimentB64) {
    const bytes = decodeBase64ToBytes(snapshot.salinitySedimentB64);
    if (bytes && bytes.length === state.salinitySediment01.byteLength) {
      new Uint8Array(state.salinitySediment01.buffer).set(bytes);
    }
  }

  // Sanitize any restored non-finite floats
  for (let i = 0; i < state.cellCount; i += 1) {
    state.brackishSilt01[i] = clamp01(state.brackishSilt01[i]);
    state.halophyteVitality01[i] = clamp01(state.halophyteVitality01[i]);
    state.salinitySediment01[i] = clamp01(state.salinitySediment01[i]);
  }

  state.totalSurgeEvents =
    typeof snapshot.totalSurgeEvents === 'number' && Number.isFinite(snapshot.totalSurgeEvents)
      ? Math.max(0, Math.floor(snapshot.totalSurgeEvents))
      : 0;
  state.totalTreesSprouted =
    typeof snapshot.totalTreesSprouted === 'number' &&
    Number.isFinite(snapshot.totalTreesSprouted)
      ? Math.max(0, Math.floor(snapshot.totalTreesSprouted))
      : 0;

  // Rebuild mangrove trees deterministically from restored halophyte/silt peaks
  const candidates: Array<{ x: number; z: number; score: number }> = [];
  for (let z = 1; z < state.height - 1; z += 1) {
    for (let x = 1; x < state.width - 1; x += 1) {
      const idx = computeIndex(x, z, state.width);
      const score = state.halophyteVitality01[idx] * 0.65 + state.brackishSilt01[idx] * 0.35;
      if (score >= 0.35) {
        candidates.push({ x, z, score });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score || a.z - b.z || a.x - b.x);

  const chosenTrees: Array<{ x: number; z: number }> = [];
  const cap = Math.min(state.treeCapacity, Math.max(1, state.totalTreesSprouted || 16));
  for (let i = 0; i < candidates.length && chosenTrees.length < cap; i += 1) {
    const cand = candidates[i];
    const tooClose = chosenTrees.some(
      (c) => computeDistanceSq(c.x, c.z, cand.x, cand.z) < 2.6,
    );
    if (!tooClose) {
      chosenTrees.push({ x: cand.x, z: cand.z });
    }
  }
  if (chosenTrees.length > 0) {
    populateInstancesFromChosenTrees(grid, state, chosenTrees, true);
  } else {
    updateGlobalMetrics(state);
  }

  return state;
}

/**
 * Modifies terrain vertex colors in place to paint brackish estuary mudflats and halophyte beds.
 */
export function applyMangroveEstuaryToTerrainColors(
  params: ApplyMangroveEstuaryToTerrainColorsParams,
): number {
  const { geometry, grid, estuary } = params;
  if (!geometry || !grid || !estuary || !estuary.enabled) return 0;
  if (grid.width !== estuary.width || grid.height !== estuary.height) return 0;

  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr || !colorAttr.array) return 0;

  const colors = colorAttr.array as Float32Array;
  const mudRgb = params.siltMudRgb ?? DEFAULT_SILT_MUD_RGB;
  const haloRgb = params.halophyteGlowRgb ?? DEFAULT_HALOPHYTE_GLOW_RGB;

  const width = estuary.width;
  const height = estuary.height;
  let tintedCount = 0;

  for (let z = 0; z < height; z += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = computeIndex(x, z, width);
      const silt = clamp01(estuary.brackishSilt01[idx]);
      const halo = clamp01(estuary.halophyteVitality01[idx]);

      if (silt <= 0.05 && halo <= 0.05) continue;

      const vertexOffset = idx * 3;
      if (vertexOffset + 2 >= colors.length) continue;

      const cr = Number.isFinite(colors[vertexOffset]) ? colors[vertexOffset] : 0.4;
      const cg = Number.isFinite(colors[vertexOffset + 1]) ? colors[vertexOffset + 1] : 0.4;
      const cb = Number.isFinite(colors[vertexOffset + 2]) ? colors[vertexOffset + 2] : 0.4;

      // Blend rich organic brackish mudflat silt
      const blendMud = Math.min(0.72, silt * 0.65);
      const r1 = cr * (1 - blendMud) + mudRgb[0] * blendMud;
      const g1 = cg * (1 - blendMud) + mudRgb[1] * blendMud;
      const b1 = cb * (1 - blendMud) + mudRgb[2] * blendMud;

      // Blend coastal halophyte moss & mangrove root bed
      const blendHalo = Math.min(0.68, halo * 0.52);
      colors[vertexOffset] = clamp01(r1 * (1 - blendHalo) + haloRgb[0] * blendHalo);
      colors[vertexOffset + 1] = clamp01(g1 * (1 - blendHalo) + haloRgb[1] * blendHalo);
      colors[vertexOffset + 2] = clamp01(b1 * (1 - blendHalo) + haloRgb[2] * blendHalo);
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
 * Writes transformation matrices for living mangrove trees/shrubs to an InstancedMesh buffer.
 */
export function writeLivingMangroveTreeMatrices(
  grid: LivingTerrainGrid,
  state: LivingMangroveEstuaryState,
  matrixArray: Float32Array,
  kindFilter?: number,
  options?: WriteMangroveEstuaryMatricesOptions,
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
  const count = Math.min(state.activeTreeCount, state.treeCapacity);
  const reduced = Boolean(options?.prefersReducedMotion);
  const pulseAmp = reduced
    ? 0
    : clampRange(
        typeof options?.pulseAmplitude === 'number' && Number.isFinite(options.pulseAmplitude)
          ? options.pulseAmplitude
          : 0.03,
        0,
        0.2,
      );

  const scaleMult = clampRange(
    typeof options?.scaleMultiplier === 'number' && Number.isFinite(options.scaleMultiplier)
      ? options.scaleMultiplier
      : 1,
    0.2,
    2.0,
  );

  let written = 0;
  for (let t = 0; t < count && written < maxSlots; t += 1) {
    if (kindFilter !== undefined && state.treeKind[t] !== kindFilter) {
      continue;
    }

    const tx = state.treeCellX[t];
    const tz = state.treeCellZ[t];
    if (tx < 0 || tz < 0 || tx >= state.width || tz >= state.height) continue;

    const idx = computeIndex(tx, tz, state.width);
    const heightVal = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    const rawScale = state.mangroveScale[t];
    const scale = (Number.isFinite(rawScale) ? clampRange(rawScale, 0, 2.0) : 0) * scaleMult;

    if (scale <= 0.02) continue;

    const breathe = reduced
      ? 1.0
      : 1.0 + Math.sin(state.elapsedSimTime * 1.6 + t * 0.9) * pulseAmp;
    const wx = tx * cellSize - halfSpanX;
    const wy = Math.max(0, heightVal - 0.04 * scaleMult);
    const wz = tz * cellSize - halfSpanZ;
    const sway = reduced ? 0 : state.treeSwayAngle[t];
    const canopyHeight = Number.isFinite(state.treeCanopyHeight[t])
      ? clampRange(state.treeCanopyHeight[t], 0.5, 1.8)
      : 1.0;

    _tempPos.set(wx, wy, wz);
    _tempEuler.set(
      state.treeTiltX[t] + sway * 0.5,
      state.treeYawRad[t],
      state.treeTiltZ[t] + sway,
      'YXZ',
    );
    _tempQuat.setFromEuler(_tempEuler);
    _tempScale.set(scale * breathe, scale * canopyHeight, scale * breathe);

    _tempMatrix.compose(_tempPos, _tempQuat, _tempScale);
    _tempMatrix.toArray(matrixArray, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes transformation matrices for pneumatophores (breathing root field).
 */
export function writeLivingPneumatophoreMatrices(
  grid: LivingTerrainGrid,
  state: LivingMangroveEstuaryState,
  matrixArray: Float32Array,
  options?: WriteMangroveEstuaryMatricesOptions,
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
  const count = Math.min(state.activePneumatophoreCount, state.pneumatophoreCapacity, maxSlots);
  const reduced = Boolean(options?.prefersReducedMotion);

  const scaleMult = clampRange(
    typeof options?.scaleMultiplier === 'number' && Number.isFinite(options.scaleMultiplier)
      ? options.scaleMultiplier
      : 1,
    0.2,
    2.0,
  );

  let written = 0;
  for (let p = 0; p < count; p += 1) {
    const px = state.pneumatophoreCellX[p];
    const pz = state.pneumatophoreCellZ[p];
    if (px < 0 || pz < 0 || px >= state.width || pz >= state.height) continue;

    const idx = computeIndex(px, pz, state.width);
    const heightVal = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    const pHeight = (Number.isFinite(state.pneumatophoreHeight[p])
      ? clampRange(state.pneumatophoreHeight[p], 0.15, 1.5)
      : 0.4) * scaleMult;
    const sway = reduced ? 0 : state.pneumatophoreSwayAngle[p];

    const wx = px * cellSize - halfSpanX;
    const wy = Math.max(0, heightVal - 0.025 * scaleMult);
    const wz = pz * cellSize - halfSpanZ;

    _tempPos.set(wx, wy, wz);
    _tempEuler.set(
      state.pneumatophoreTilt[p] + sway,
      state.pneumatophorePhase[p],
      sway * 0.6,
      'YXZ',
    );
    _tempQuat.setFromEuler(_tempEuler);
    _tempScale.set(scaleMult, pHeight, scaleMult);

    _tempMatrix.compose(_tempPos, _tempQuat, _tempScale);
    _tempMatrix.toArray(matrixArray, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes transformation matrices for phosphorescent estuary firefly motes.
 */
export function writeLivingEstuaryMoteMatrices(
  state: LivingMangroveEstuaryState,
  matrixArray: Float32Array,
  options?: WriteMangroveEstuaryMatricesOptions,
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
  const surge = clamp01(state.surgeBoost01);

  let written = 0;
  for (let m = 0; m < count; m += 1) {
    const phase = Number.isFinite(state.motePhase[m]) ? state.motePhase[m] : 0;
    const radius = reduced ? 0 : clampRange(state.moteOrbitRadius[m], 0, 1.5);
    const baseScale = clampRange(state.moteScale[m], 0.02, 0.35);
    const pulse = reduced ? 1.0 : 0.85 + Math.sin(phase * 2.2) * 0.22;
    const scale = baseScale * (1.0 + surge * 0.45) * pulse;

    const ax = Number.isFinite(state.moteAnchorX[m]) ? state.moteAnchorX[m] : 0;
    const ay = Number.isFinite(state.moteAnchorY[m]) ? state.moteAnchorY[m] : 0.5;
    const az = Number.isFinite(state.moteAnchorZ[m]) ? state.moteAnchorZ[m] : 0;

    const x = ax + Math.cos(phase) * radius;
    const y = ay + (reduced ? 0 : Math.sin(phase * 1.6) * 0.14) + surge * 0.24;
    const z = az + Math.sin(phase) * radius;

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
export function disposeLivingMangroveEstuaryState(
  state: LivingMangroveEstuaryState,
): void {
  if (!state) return;
  state.enabled = false;
  state.surgeBoost01 = 0;
  state.estuaryGlow01 = 0;
  state.activeTreeCount = 0;
  state.activePneumatophoreCount = 0;
  state.activeMoteCount = 0;
  state.siltCellCount = 0;
  state.activeHalophyteCellCount = 0;
  state.peakSedimentation01 = 0;
}

/**
 * Disposes Three.js geometries or materials cleanly without throwing on null/undefined.
 */
export function disposeLivingMangroveEstuaryResources(
  resources: ReadonlyArray<MangroveDisposableResource | null | undefined>,
): void {
  if (!resources) return;
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (!res || typeof res.dispose !== 'function') continue;
    try {
      res.dispose();
    } catch {
      // Safe fallback against double-disposal
    }
  }
}
