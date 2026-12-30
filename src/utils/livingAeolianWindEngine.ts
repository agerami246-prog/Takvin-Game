import * as THREE from 'three';
import {
  LivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
} from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';
import type { LivingForestGroveState } from './livingForestGroveEngine';
import type { LivingAtmosphereState } from './livingAtmosphereLightingEngine';
import type { LivingSnowAccumulationState } from './livingSnowAccumulationEngine';
import type { LivingGeothermalVentsState } from './livingGeothermalVentsEngine';
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
} from './livingTerrainStorageEngine';
import { sampleBilinearTerrainHeight } from './terraformingPreviewZoning';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_AEOLIAN_WIND_SCHEMA_VERSION = 2 as const;

export const MAX_LIVING_AEOLIAN_DUNES = 48;
export const MAX_LIVING_YARDANG_SPIRES = 36;
export const MAX_LIVING_WIND_RIBBONS = 64;
export const MAX_AEOLIAN_DELTA_SEC = 0.25;

export const DEFAULT_WIND_HEADING_DEG = 35;
export const DEFAULT_BASE_WIND_SPEED01 = 0.58;
export const DEFAULT_AEOLIAN_EROSION_RATE = 0.14;
export const DEFAULT_AEOLIAN_DEPOSITION_RATE = 0.22;
export const DEFAULT_MAX_DUNE_HEIGHT = 0.85;
export const DEFAULT_MAX_SCOUR_DEPTH = 0.42;
export const DEFAULT_AEOLIAN_SPRING_STIFFNESS = 19;
export const DEFAULT_AEOLIAN_SPRING_DAMPING = 6.4;

export interface LivingAeolianWindState {
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly duneCapacity: number;
  readonly yardangCapacity: number;
  readonly ribbonCapacity: number;

  windVx: Float32Array;
  windVz: Float32Array;
  windSpeed01: Float32Array;
  duneDepth: Float32Array;
  scourDepth: Float32Array;
  airborneSand: Float32Array;
  nextAirborneSand: Float32Array;

  duneScale: Float32Array;
  duneVelocity: Float32Array;
  yardangScale: Float32Array;
  yardangVelocity: Float32Array;

  activeDuneCellX: Int32Array;
  activeDuneCellZ: Int32Array;
  activeDuneCount: number;

  activeYardangCellX: Int32Array;
  activeYardangCellZ: Int32Array;
  activeYardangCount: number;

  seedDuneCellX: Int32Array;
  seedDuneCellZ: Int32Array;
  seedDuneDepth: Float32Array;
  seedDuneCount: number;

  ribbonX: Float32Array;
  ribbonY: Float32Array;
  ribbonZ: Float32Array;
  ribbonDirX: Float32Array;
  ribbonDirZ: Float32Array;
  ribbonUpdraft: Float32Array;
  ribbonPhase: Float32Array;
  ribbonIntensity01: Float32Array;
  activeRibbonCount: number;

  windHeadingDeg: number;
  baseWindSpeed01: number;
  gustBoost01: number;
  enabled: boolean;
  heightRevision: number;
  duneCellCount: number;
  scouredCellCount: number;
  migratedSandVolume: number;
  totalGustBursts: number;
  peakWindSpeed01: number;
  elapsedSimTime: number;
  tick: number;
}

export interface CreateLivingAeolianWindOptions {
  enabled?: boolean;
  seedDunes?: boolean;
  windHeadingDeg?: number;
  baseWindSpeed01?: number;
  flow?: LivingWaterFlowState | null;
  targetSeedDuneCount?: number;
}

export interface StepLivingAeolianWindOptions {
  flow?: LivingWaterFlowState | null;
  moisture?: LivingSoilMoistureState | null;
  forest?: LivingForestGroveState | null;
  atmosphere?: LivingAtmosphereState | null;
  snow?: LivingSnowAccumulationState | null;
  geothermal?: LivingGeothermalVentsState | null;
  erosionRate?: number;
  depositionRate?: number;
  maxDuneHeight?: number;
  maxScourDepth?: number;
  springStiffness?: number;
  springDamping?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
}

export interface WriteAeolianMatricesOptions {
  prefersReducedMotion?: boolean;
  ribbonTravelDistance?: number;
  ribbonLiftAmplitude?: number;
  scaleMultiplier?: number;
}

export interface ApplyAeolianToTerrainColorsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  aeolian: LivingAeolianWindState;
  duneSandRgb?: readonly [number, number, number];
  scouredScreeRgb?: readonly [number, number, number];
}

export interface LivingAeolianWindSummary {
  enabled: boolean;
  windHeadingDeg: number;
  compassLabelFa: string;
  activeDuneCount: number;
  activeYardangCount: number;
  activeRibbonCount: number;
  duneCoveragePercent: number;
  peakWindSpeed01: number;
  migratedSandVolume: number;
  totalGustBursts: number;
  isGusting: boolean;
}

export interface LivingAeolianWindSnapshot {
  schemaVersion: 2;
  width: number;
  height: number;
  enabled: boolean;
  windHeadingDeg: number;
  baseWindSpeed01: number;
  duneDepthB64: string;
  scourDepthB64: string;
  migratedSandVolume: number;
  totalGustBursts: number;
}

const DEFAULT_DUNE_SAND_RGB: readonly [number, number, number] = [0.89, 0.76, 0.49];
const DEFAULT_SCOURED_SCREE_RGB: readonly [number, number, number] = [0.64, 0.55, 0.43];

const COMPASS_LABELS_FA: readonly string[] = [
  'شرق',
  'جنوب‌شرق',
  'جنوب',
  'جنوب‌غرب',
  'غرب',
  'شمال‌غرب',
  'شمال',
  'شمال‌شرق',
] as const;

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

function sanitizePositive(value: unknown, fallback: number, max = 100): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.min(max, value);
}

function normalizeHeadingDeg(deg: number): number {
  if (!Number.isFinite(deg)) return DEFAULT_WIND_HEADING_DEG;
  const wrapped = ((deg % 360) + 360) % 360;
  return wrapped === 360 ? 0 : wrapped;
}

function resolveSafeCellSize(grid: LivingTerrainGrid): number {
  return typeof grid.cellSize === 'number' && Number.isFinite(grid.cellSize) && grid.cellSize > 0
    ? grid.cellSize
    : 1.15;
}

function deterministicCellHash01(x: number, z: number, salt: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return (h & 0x00ffffff) / 0x01000000;
}

export function getLivingWindCompassLabelFa(headingDeg: number): string {
  const normalized = normalizeHeadingDeg(headingDeg);
  const sector = Math.round(normalized / 45) % 8;
  return COMPASS_LABELS_FA[sector] ?? 'شرق';
}

function computeOrographicWindField(
  grid: LivingTerrainGrid,
  state: LivingAeolianWindState,
  forest: LivingForestGroveState | null,
  atmosphere: LivingAtmosphereState | null,
): void {
  const width = state.width;
  const height = state.height;
  const cellSize = resolveSafeCellSize(grid);
  const rad = (normalizeHeadingDeg(state.windHeadingDeg) * Math.PI) / 180;
  const dirX = Math.cos(rad);
  const dirZ = Math.sin(rad);

  const coldNightBoost =
    atmosphere && Number.isFinite(atmosphere.snowIntensity01)
      ? clamp01(atmosphere.snowIntensity01) * 0.22
      : 0;
  const baseSpeed = clampRange(
    state.baseWindSpeed01 + state.gustBoost01 * 0.52 + coldNightBoost,
    0.1,
    1.25,
  );

  const heights = grid.heights;
  const canopy = forest && forest.canopyMaturity.length >= state.cellCount
    ? forest.canopyMaturity
    : null;

  let peakSpeed = 0;
  for (let z = 0; z < height; z += 1) {
    const zPrev = z > 0 ? z - 1 : z;
    const zNext = z < height - 1 ? z + 1 : z;
    const dzSpan = Math.max(cellSize, (zNext - zPrev) * cellSize);

    for (let x = 0; x < width; x += 1) {
      const idx = z * width + x;
      const xPrev = x > 0 ? x - 1 : x;
      const xNext = x < width - 1 ? x + 1 : x;
      const dxSpan = Math.max(cellSize, (xNext - xPrev) * cellSize);

      const hCenter = Number.isFinite(heights[idx]) ? heights[idx] : 0;
      const hL = Number.isFinite(heights[z * width + xPrev]) ? heights[z * width + xPrev] : hCenter;
      const hR = Number.isFinite(heights[z * width + xNext]) ? heights[z * width + xNext] : hCenter;
      const hD = Number.isFinite(heights[zPrev * width + x]) ? heights[zPrev * width + x] : hCenter;
      const hU = Number.isFinite(heights[zNext * width + x]) ? heights[zNext * width + x] : hCenter;

      const gx = (hR - hL) / dxSpan;
      const gz = (hU - hD) / dzSpan;

      // Sample upwind cell (2 steps upwind) to compute lee-side wind shadow behind cliffs
      const upwindX = clampRange(Math.round(x - dirX * 2), 0, width - 1);
      const upwindZ = clampRange(Math.round(z - dirZ * 2), 0, height - 1);
      const upwindH = Number.isFinite(heights[upwindZ * width + upwindX])
        ? heights[upwindZ * width + upwindX]
        : hCenter;
      const leeDrop = Math.max(0, upwindH - hCenter);
      const leeShelter01 = clamp01(leeDrop / 3.6);

      // Venturi speedup on elevated exposed ridges
      const hSpan = Math.max(1, grid.maxHeight - grid.minHeight);
      const elev01 = clamp01((hCenter - grid.minHeight) / hSpan);
      const ridgeBoost = 1 + elev01 * 0.34;

      // Orographic tangent deflection around steep walls
      const dotGrad = gx * dirX + gz * dirZ;
      const deflectStrength = 0.28;
      let vx = dirX - gx * Math.max(0, dotGrad) * deflectStrength;
      let vz = dirZ - gz * Math.max(0, dotGrad) * deflectStrength;

      // Gentle cross-slope swirl using deterministic curl
      const curl = (deterministicCellHash01(x, z, 709) - 0.5) * 0.16;
      const norm = Math.hypot(vx, vz);
      if (norm > 1e-5) {
        vx = vx / norm - dirZ * curl;
        vz = vz / norm + dirX * curl;
        const n2 = Math.hypot(vx, vz) || 1;
        vx /= n2;
        vz /= n2;
      } else {
        vx = dirX;
        vz = dirZ;
      }

      // Forest canopies act as living windbreaks
      const canopyDrag = canopy ? 1 - clamp01(canopy[idx]) * 0.48 : 1;
      const localSpeed = clamp01(baseSpeed * ridgeBoost * (1 - leeShelter01 * 0.58) * canopyDrag);

      state.windVx[idx] = vx * localSpeed;
      state.windVz[idx] = vz * localSpeed;
      state.windSpeed01[idx] = localSpeed;
      if (localSpeed > peakSpeed) {
        peakSpeed = localSpeed;
      }
    }
  }

  state.peakWindSpeed01 = peakSpeed;
}

function seedInitialAeolianDunes(
  grid: LivingTerrainGrid,
  state: LivingAeolianWindState,
  flow: LivingWaterFlowState | null,
  targetCount: number,
): void {
  const width = state.width;
  const height = state.height;
  const clampedTarget = clampRange(Math.round(targetCount), 1, Math.min(18, state.duneCapacity));
  let seeded = 0;

  // Deterministic scan for sheltered moderate-elevation dry plateau/slope cells away from water springs
  for (let pass = 0; pass < 2 && seeded < clampedTarget; pass += 1) {
    for (let z = 2; z < height - 2 && seeded < clampedTarget; z += 1) {
      for (let x = 2; x < width - 2 && seeded < clampedTarget; x += 1) {
        const idx = z * width + x;
        const h = grid.heights[idx];
        const slope = grid.slopes[idx];
        if (!Number.isFinite(h) || !Number.isFinite(slope)) continue;

        const waterDepth = flow && idx < flow.waterDepth.length ? flow.waterDepth[idx] : 0;
        const hasWaterSource = flow && idx < flow.sourceMask.length ? flow.sourceMask[idx] > 0 : false;
        if (waterDepth > 0.04 || hasWaterSource) continue;

        // Avoid crowding adjacent dunes
        let tooClose = false;
        for (let k = 0; k < seeded; k += 1) {
          const dx = state.seedDuneCellX[k] - x;
          const dz = state.seedDuneCellZ[k] - z;
          if (dx * dx + dz * dz < 6) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        const hash = deterministicCellHash01(x, z, 401 + pass * 131);
        const slopeOk = pass === 0 ? slope <= 0.42 : slope <= 0.65;
        const heightOk = pass === 0 ? h >= 1.2 && h <= 7.8 : h >= 0.4;
        const threshold = pass === 0 ? 0.72 : 0.45;
        if (!slopeOk || !heightOk || hash < threshold) continue;

        const depth = clampRange(0.24 + (hash - threshold) * 0.65, 0.2, 0.48);
        state.seedDuneCellX[seeded] = x;
        state.seedDuneCellZ[seeded] = z;
        state.seedDuneDepth[seeded] = depth;
        state.duneDepth[idx] = depth;
        state.duneScale[idx] = 0.65;

        // Apply subtle sand cushion to terrain height safely
        const nextH = clampRange(h + depth * 0.35, grid.minHeight, grid.maxHeight);
        grid.heights[idx] = nextH;
        seeded += 1;
      }
    }
  }

  state.seedDuneCount = seeded;
  if (seeded > 0) {
    recomputeTerrainSlopesAndSoil(grid);
    state.heightRevision += 1;
  }
}

function rebuildActiveAeolianPools(
  grid: LivingTerrainGrid,
  state: LivingAeolianWindState,
  geothermal: LivingGeothermalVentsState | null,
  dt: number,
  stiffness: number,
  damping: number,
  reducedMotion: boolean,
): void {
  const width = state.width;
  const height = state.height;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  let duneActive = 0;
  let yardangActive = 0;
  let duneCells = 0;
  let scouredCells = 0;

  for (let z = 1; z < height - 1; z += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      const dune = state.duneDepth[idx];
      const scour = state.scourDepth[idx];
      const speed = state.windSpeed01[idx];

      if (dune >= 0.08) duneCells += 1;
      if (scour >= 0.04) scouredCells += 1;

      const targetDuneScale = dune >= 0.12 ? clampRange(0.32 + dune * 0.95, 0.3, 1.15) : 0;
      if (reducedMotion) {
        state.duneScale[idx] = targetDuneScale;
        state.duneVelocity[idx] = 0;
      } else {
        const accel = (targetDuneScale - state.duneScale[idx]) * stiffness - state.duneVelocity[idx] * damping;
        state.duneVelocity[idx] += accel * dt;
        state.duneScale[idx] = clampRange(state.duneScale[idx] + state.duneVelocity[idx] * dt, 0, 1.25);
      }

      if (
        state.duneScale[idx] > 0.08 &&
        duneActive < state.duneCapacity &&
        ((x + z) % 2 === 0 || dune >= 0.22)
      ) {
        state.activeDuneCellX[duneActive] = x;
        state.activeDuneCellZ[duneActive] = z;
        duneActive += 1;
      }

      // Wind-carved sandstone yardangs emerge on high-shear windward ridges or scoured crests
      const siteHash = deterministicCellHash01(x, z, 829);
      const isYardangCandidate =
        (scour >= 0.035 || (speed >= 0.54 && grid.heights[idx] >= 3.2)) &&
        grid.slopes[idx] <= 0.88 &&
        siteHash >= 0.74;
      const targetYardangScale = isYardangCandidate
        ? clampRange(0.38 + scour * 1.45 + (speed - 0.45) * 0.55, 0.35, 1.15)
        : 0;

      if (reducedMotion) {
        state.yardangScale[idx] = targetYardangScale;
        state.yardangVelocity[idx] = 0;
      } else {
        const yAccel =
          (targetYardangScale - state.yardangScale[idx]) * stiffness -
          state.yardangVelocity[idx] * damping;
        state.yardangVelocity[idx] += yAccel * dt;
        state.yardangScale[idx] = clampRange(
          state.yardangScale[idx] + state.yardangVelocity[idx] * dt,
          0,
          1.25,
        );
      }

      if (state.yardangScale[idx] > 0.08 && yardangActive < state.yardangCapacity) {
        state.activeYardangCellX[yardangActive] = x;
        state.activeYardangCellZ[yardangActive] = z;
        yardangActive += 1;
      }
    }
  }

  state.activeDuneCount = duneActive;
  state.activeYardangCount = yardangActive;
  state.duneCellCount = duneCells;
  state.scouredCellCount = scouredCells;

  // Build deterministic flowing wind-stream ribbons over active high-wind / dune corridors
  if (!state.enabled) {
    state.activeRibbonCount = 0;
    return;
  }

  const geoHeat =
    geothermal && geothermal.heatField01.length >= state.cellCount ? geothermal.heatField01 : null;
  let ribbonCount = 0;
  const stride = Math.max(2, Math.floor(Math.sqrt(state.cellCount / Math.max(16, state.ribbonCapacity))));

  for (let z = 1; z < height - 1 && ribbonCount < state.ribbonCapacity; z += stride) {
    for (let x = 1; x < width - 1 && ribbonCount < state.ribbonCapacity; x += stride) {
      const idx = z * width + x;
      const speed = state.windSpeed01[idx];
      if (!Number.isFinite(speed) || speed < 0.22) continue;

      const terrainY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
      const vx = state.windVx[idx];
      const vz = state.windVz[idx];
      const mag = Math.hypot(vx, vz);
      const dirX = mag > 1e-4 ? vx / mag : 1;
      const dirZ = mag > 1e-4 ? vz / mag : 0;

      const phase = deterministicCellHash01(x, z, 1151) * Math.PI * 2;
      const jitterX = (deterministicCellHash01(x, z, 1301) - 0.5) * cellSize * 0.65;
      const jitterZ = (deterministicCellHash01(x, z, 1451) - 0.5) * cellSize * 0.65;
      const updraft = geoHeat ? clamp01(geoHeat[idx]) : 0;

      state.ribbonX[ribbonCount] = x * cellSize - halfSpanX + jitterX;
      state.ribbonY[ribbonCount] = terrainY + 0.55 + deterministicCellHash01(x, z, 1601) * 1.45;
      state.ribbonZ[ribbonCount] = z * cellSize - halfSpanZ + jitterZ;
      state.ribbonDirX[ribbonCount] = dirX;
      state.ribbonDirZ[ribbonCount] = dirZ;
      state.ribbonUpdraft[ribbonCount] = updraft;
      state.ribbonPhase[ribbonCount] = phase;
      state.ribbonIntensity01[ribbonCount] = clamp01(speed * 0.85 + state.gustBoost01 * 0.45);
      ribbonCount += 1;
    }
  }

  state.activeRibbonCount = ribbonCount;
}

export function createLivingAeolianWindState(
  grid: LivingTerrainGrid,
  options?: CreateLivingAeolianWindOptions,
): LivingAeolianWindState {
  const width = Math.max(2, grid?.width | 0);
  const height = Math.max(2, grid?.height | 0);
  const cellCount = width * height;

  const state: LivingAeolianWindState = {
    width,
    height,
    cellCount,
    duneCapacity: MAX_LIVING_AEOLIAN_DUNES,
    yardangCapacity: MAX_LIVING_YARDANG_SPIRES,
    ribbonCapacity: MAX_LIVING_WIND_RIBBONS,

    windVx: new Float32Array(cellCount),
    windVz: new Float32Array(cellCount),
    windSpeed01: new Float32Array(cellCount),
    duneDepth: new Float32Array(cellCount),
    scourDepth: new Float32Array(cellCount),
    airborneSand: new Float32Array(cellCount),
    nextAirborneSand: new Float32Array(cellCount),

    duneScale: new Float32Array(cellCount),
    duneVelocity: new Float32Array(cellCount),
    yardangScale: new Float32Array(cellCount),
    yardangVelocity: new Float32Array(cellCount),

    activeDuneCellX: new Int32Array(MAX_LIVING_AEOLIAN_DUNES),
    activeDuneCellZ: new Int32Array(MAX_LIVING_AEOLIAN_DUNES),
    activeDuneCount: 0,

    activeYardangCellX: new Int32Array(MAX_LIVING_YARDANG_SPIRES),
    activeYardangCellZ: new Int32Array(MAX_LIVING_YARDANG_SPIRES),
    activeYardangCount: 0,

    seedDuneCellX: new Int32Array(MAX_LIVING_AEOLIAN_DUNES),
    seedDuneCellZ: new Int32Array(MAX_LIVING_AEOLIAN_DUNES),
    seedDuneDepth: new Float32Array(MAX_LIVING_AEOLIAN_DUNES),
    seedDuneCount: 0,

    ribbonX: new Float32Array(MAX_LIVING_WIND_RIBBONS),
    ribbonY: new Float32Array(MAX_LIVING_WIND_RIBBONS),
    ribbonZ: new Float32Array(MAX_LIVING_WIND_RIBBONS),
    ribbonDirX: new Float32Array(MAX_LIVING_WIND_RIBBONS),
    ribbonDirZ: new Float32Array(MAX_LIVING_WIND_RIBBONS),
    ribbonUpdraft: new Float32Array(MAX_LIVING_WIND_RIBBONS),
    ribbonPhase: new Float32Array(MAX_LIVING_WIND_RIBBONS),
    ribbonIntensity01: new Float32Array(MAX_LIVING_WIND_RIBBONS),
    activeRibbonCount: 0,

    windHeadingDeg: normalizeHeadingDeg(options?.windHeadingDeg ?? DEFAULT_WIND_HEADING_DEG),
    baseWindSpeed01: clampRange(options?.baseWindSpeed01 ?? DEFAULT_BASE_WIND_SPEED01, 0.15, 1.0),
    gustBoost01: 0,
    enabled: options?.enabled !== false,
    heightRevision: 0,
    duneCellCount: 0,
    scouredCellCount: 0,
    migratedSandVolume: 0,
    totalGustBursts: 0,
    peakWindSpeed01: 0,
    elapsedSimTime: 0,
    tick: 0,
  };

  if (options?.seedDunes !== false) {
    seedInitialAeolianDunes(grid, state, options?.flow ?? null, options?.targetSeedDuneCount ?? 10);
  }
  computeOrographicWindField(grid, state, null, null);
  rebuildActiveAeolianPools(
    grid,
    state,
    null,
    0.05,
    DEFAULT_AEOLIAN_SPRING_STIFFNESS,
    DEFAULT_AEOLIAN_SPRING_DAMPING,
    true,
  );

  return state;
}

export function setLivingAeolianEnabled(
  state: LivingAeolianWindState | null,
  enabled: boolean,
): boolean {
  if (!state) return false;
  state.enabled = Boolean(enabled);
  if (!state.enabled) {
    state.activeRibbonCount = 0;
  }
  return state.enabled;
}

export function setLivingWindHeading(
  state: LivingAeolianWindState | null,
  headingDeg: number,
): number {
  if (!state) return DEFAULT_WIND_HEADING_DEG;
  if (!Number.isFinite(headingDeg)) return state.windHeadingDeg;
  state.windHeadingDeg = normalizeHeadingDeg(headingDeg);
  state.tick += 1;
  return state.windHeadingDeg;
}

export function rotateLivingWindHeading(
  state: LivingAeolianWindState | null,
  deltaDeg = 45,
): number {
  if (!state) return DEFAULT_WIND_HEADING_DEG;
  const safeDelta = Number.isFinite(deltaDeg) ? deltaDeg : 45;
  state.windHeadingDeg = normalizeHeadingDeg(state.windHeadingDeg + safeDelta);
  state.tick += 1;
  return state.windHeadingDeg;
}

/**
 * Advances terrain-deflected wind currents, dry-soil deflation, downwind sand advection,
 * lee-side dune deposition, spring pop-in scaling & aerodynamic wind ribbons.
 * Zero heap allocations per frame.
 */
export function stepLivingAeolianWind(
  grid: LivingTerrainGrid,
  state: LivingAeolianWindState | null,
  deltaSec: number,
  options?: StepLivingAeolianWindOptions,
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

  const maxDelta = sanitizePositive(options?.maxDeltaSec, MAX_AEOLIAN_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDelta);
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const stiffness = sanitizePositive(options?.springStiffness, DEFAULT_AEOLIAN_SPRING_STIFFNESS, 120);
  const damping = sanitizePositive(options?.springDamping, DEFAULT_AEOLIAN_SPRING_DAMPING, 40);

  const flow = options?.flow ?? null;
  const moisture = options?.moisture ?? null;
  const forest = options?.forest ?? null;
  const atmosphere = options?.atmosphere ?? null;
  const snow = options?.snow ?? null;
  const geothermal = options?.geothermal ?? null;

  if (!reducedMotion) {
    state.elapsedSimTime += dt;
  }

  // Always refresh wind vectors when heading changed or active
  computeOrographicWindField(grid, state, forest, atmosphere);

  if (!state.enabled) {
    state.gustBoost01 = Math.max(0, state.gustBoost01 - dt * 0.85);
    rebuildActiveAeolianPools(grid, state, geothermal, dt, stiffness, damping, reducedMotion);
    state.tick += 1;
    return true;
  }

  const erosionRate = sanitizePositive(options?.erosionRate, DEFAULT_AEOLIAN_EROSION_RATE, 2);
  const depositionRate = sanitizePositive(options?.depositionRate, DEFAULT_AEOLIAN_DEPOSITION_RATE, 2);
  const maxDuneHeight = sanitizePositive(options?.maxDuneHeight, DEFAULT_MAX_DUNE_HEIGHT, 3);
  const maxScourDepth = sanitizePositive(options?.maxScourDepth, DEFAULT_MAX_SCOUR_DEPTH, 2);

  const width = state.width;
  const height = state.height;
  const waterDepthArr = flow && flow.waterDepth.length >= state.cellCount ? flow.waterDepth : null;
  const sourceMaskArr = flow && flow.sourceMask.length >= state.cellCount ? flow.sourceMask : null;
  const moistureArr = moisture && moisture.moisture.length >= state.cellCount ? moisture.moisture : null;
  const canopyArr = forest && forest.canopyMaturity.length >= state.cellCount ? forest.canopyMaturity : null;
  const snowArr = snow && snow.snowDepth.length >= state.cellCount ? snow.snowDepth : null;

  state.nextAirborneSand.fill(0);
  let heightChanged = false;
  let movedVolume = 0;

  // Pass 1: Windward saltation pickup (erosion) & downwind transport
  for (let z = 1; z < height - 1; z += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      const speed = state.windSpeed01[idx];
      const waterDepth = waterDepthArr ? waterDepthArr[idx] : 0;
      const hasWaterSource = sourceMaskArr ? sourceMaskArr[idx] > 0 : false;
      const wet01 = moistureArr ? clamp01(moistureArr[idx]) : 0;
      const canopy01 = canopyArr ? clamp01(canopyArr[idx]) : 0;
      const snow01 = snowArr ? clamp01(snowArr[idx]) : 0;

      // Water, springs, lush moisture, forest roots & deep snow anchor the ground
      const anchor01 = clamp01(
        (waterDepth > 0.02 || hasWaterSource ? 1 : 0) +
          wet01 * 0.72 +
          canopy01 * 0.85 +
          snow01 * 0.9,
      );
      const dryness01 = 1 - anchor01;

      let sand = state.airborneSand[idx];

      // Deflate exposed dry crests above critical wind shear
      if (dryness01 > 0.15 && speed > 0.42 && state.scourDepth[idx] < maxScourDepth) {
        const shearExcess = speed - 0.42;
        const rawPickup = shearExcess * dryness01 * erosionRate * dt * (1 + state.gustBoost01 * 1.4);
        const remainingCap = maxScourDepth - state.scourDepth[idx];
        const pickup = Math.min(rawPickup, remainingCap, 0.04);

        if (pickup > 1e-5) {
          state.scourDepth[idx] += pickup;
          sand += pickup * 1.35;
          movedVolume += pickup;

          const curH = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
          const nextH = clampRange(curH - pickup * 0.35, grid.minHeight, grid.maxHeight);
          if (Math.abs(nextH - curH) > 1e-4) {
            grid.heights[idx] = nextH;
            heightChanged = true;
          }
        }
      }

      // Advect airborne sand to downwind neighbor along local wind vector
      if (sand > 1e-5) {
        const vx = state.windVx[idx];
        const vz = state.windVz[idx];
        const stepX = vx > 0.08 ? 1 : vx < -0.08 ? -1 : 0;
        const stepZ = vz > 0.08 ? 1 : vz < -0.08 ? -1 : 0;
        const tx = clampRange(x + stepX, 1, width - 2);
        const tz = clampRange(z + stepZ, 1, height - 2);
        const targetIdx = tz * width + tx;

        const advectFraction = clampRange(0.32 + speed * 0.46, 0.25, 0.82);
        const transported = sand * advectFraction;
        state.nextAirborneSand[targetIdx] += transported;
        state.nextAirborneSand[idx] += sand - transported;
      }
    }
  }

  // Pass 2: Lee-side deposition into sculpted dunes where wind decelerates
  for (let z = 1; z < height - 1; z += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      let sand = state.nextAirborneSand[idx];
      if (sand <= 1e-5) {
        state.airborneSand[idx] = 0;
        continue;
      }

      const speed = state.windSpeed01[idx];
      const waterDepth = waterDepthArr ? waterDepthArr[idx] : 0;
      const slope = Number.isFinite(grid.slopes[idx]) ? grid.slopes[idx] : 0;

      // Sand settles rapidly in lee shadows (low wind speed) and moderate slopes out of deep water
      const settleAffinity = clamp01((0.76 - speed) * 1.4) * clamp01(1 - slope * 0.85);
      if (waterDepth <= 0.05 && settleAffinity > 0.08 && state.duneDepth[idx] < maxDuneHeight) {
        const rawDeposit = sand * settleAffinity * depositionRate * (1 + dt * 6);
        const deposit = Math.min(rawDeposit, sand, maxDuneHeight - state.duneDepth[idx], 0.045);

        if (deposit > 1e-5) {
          state.duneDepth[idx] += deposit;
          sand -= deposit;
          movedVolume += deposit;

          const curH = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
          const nextH = clampRange(curH + deposit * 0.35, grid.minHeight, grid.maxHeight);
          if (Math.abs(nextH - curH) > 1e-4) {
            grid.heights[idx] = nextH;
            heightChanged = true;
          }
        }
      }

      // Gentle atmospheric settling decay so airborne sand stays bounded
      state.airborneSand[idx] = clampRange(sand * Math.max(0.5, 1 - dt * 0.42), 0, 2.5);
    }
  }

  state.migratedSandVolume += movedVolume;
  state.gustBoost01 = Math.max(0, state.gustBoost01 - dt * 0.42);

  if (heightChanged) {
    recomputeTerrainSlopesAndSoil(grid);
    state.heightRevision += 1;
  }

  rebuildActiveAeolianPools(grid, state, geothermal, dt, stiffness, damping, reducedMotion);
  state.tick += 1;
  return true;
}

/**
 * Triggers a concentrated desert/alpine wind gust burst that accelerates sand transport,
 * grows lee-side dunes, and surges wind ribbons while preserving the prior `enabled` flag.
 */
export function triggerAeolianGustBurst(
  grid: LivingTerrainGrid,
  state: LivingAeolianWindState | null,
  intensity01 = 0.9,
  options?: StepLivingAeolianWindOptions,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  const safeIntensity = clampRange(intensity01, 0.2, 1.0);
  const wasEnabled = state.enabled;
  state.enabled = true;
  state.gustBoost01 = Math.max(state.gustBoost01, safeIntensity);
  state.totalGustBursts += 1;

  // Inject a small deterministic pulse of windborne sand across exposed dry crests
  const waterDepthArr =
    options?.flow && options.flow.waterDepth.length >= state.cellCount
      ? options.flow.waterDepth
      : null;
  for (let i = 0; i < state.cellCount; i += 1) {
    const waterDepth = waterDepthArr ? waterDepthArr[i] : 0;
    if (waterDepth <= 0.03 && state.windSpeed01[i] >= 0.35) {
      state.airborneSand[i] = Math.min(2.0, state.airborneSand[i] + safeIntensity * 0.14);
    }
  }

  for (let s = 0; s < 6; s += 1) {
    stepLivingAeolianWind(grid, state, 0.08, options);
  }

  state.enabled = wasEnabled;
  return true;
}

/**
 * Cleanly undoes accumulated aeolian dune/scour relief offsets on `grid.heights`
 * and restores the initial seeded wind/dune state without overwriting hydraulic erosion.
 */
export function resetLivingAeolianWind(
  grid: LivingTerrainGrid,
  state: LivingAeolianWindState | null,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  for (let i = 0; i < state.cellCount; i += 1) {
    const appliedOffset = (state.duneDepth[i] - state.scourDepth[i]) * 0.35;
    if (Math.abs(appliedOffset) > 1e-6 && Number.isFinite(grid.heights[i])) {
      grid.heights[i] = clampRange(grid.heights[i] - appliedOffset, grid.minHeight, grid.maxHeight);
    }
    state.duneDepth[i] = 0;
    state.scourDepth[i] = 0;
    state.airborneSand[i] = 0;
    state.nextAirborneSand[i] = 0;
    state.duneScale[i] = 0;
    state.duneVelocity[i] = 0;
    state.yardangScale[i] = 0;
    state.yardangVelocity[i] = 0;
  }

  for (let k = 0; k < state.seedDuneCount; k += 1) {
    const sx = state.seedDuneCellX[k];
    const sz = state.seedDuneCellZ[k];
    if (sx < 0 || sz < 0 || sx >= state.width || sz >= state.height) continue;
    const idx = sz * state.width + sx;
    const depth = state.seedDuneDepth[k];
    state.duneDepth[idx] = depth;
    state.duneScale[idx] = 0.65;
    if (Number.isFinite(grid.heights[idx])) {
      grid.heights[idx] = clampRange(grid.heights[idx] + depth * 0.35, grid.minHeight, grid.maxHeight);
    }
  }

  state.gustBoost01 = 0;
  state.migratedSandVolume = 0;
  state.totalGustBursts = 0;
  recomputeTerrainSlopesAndSoil(grid);
  computeOrographicWindField(grid, state, null, null);
  rebuildActiveAeolianPools(
    grid,
    state,
    null,
    0.05,
    DEFAULT_AEOLIAN_SPRING_STIFFNESS,
    DEFAULT_AEOLIAN_SPRING_DAMPING,
    true,
  );
  state.heightRevision += 1;
  state.tick += 1;
  return true;
}

/**
 * Zero-allocation terrain vertex color tinting for golden aeolian dune sand and
 * wind-scoured ochre deflation crests.
 */
export function applyAeolianToTerrainColors(
  params: ApplyAeolianToTerrainColorsParams,
): number {
  const geometry = params?.geometry;
  const grid = params?.grid;
  const aeolian = params?.aeolian;
  if (!geometry || !grid || !aeolian || grid.width !== aeolian.width || grid.height !== aeolian.height) {
    return 0;
  }

  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr || !(colorAttr.array instanceof Float32Array)) {
    return 0;
  }

  const colorArray = colorAttr.array;
  const cellCount = aeolian.cellCount;
  if (colorArray.length < cellCount * 3) {
    return 0;
  }

  const duneRgb = params.duneSandRgb ?? DEFAULT_DUNE_SAND_RGB;
  const screeRgb = params.scouredScreeRgb ?? DEFAULT_SCOURED_SCREE_RGB;
  let tintedCount = 0;

  for (let i = 0; i < cellCount; i += 1) {
    const dune01 = clamp01(aeolian.duneDepth[i] / 0.55);
    const scour01 = clamp01(aeolian.scourDepth[i] / 0.32);
    if (dune01 <= 0.03 && scour01 <= 0.03) continue;

    const offset = i * 3;
    let r = colorArray[offset];
    let g = colorArray[offset + 1];
    let b = colorArray[offset + 2];

    if (scour01 > 0.03) {
      const k = scour01 * 0.42;
      r += (screeRgb[0] - r) * k;
      g += (screeRgb[1] - g) * k;
      b += (screeRgb[2] - b) * k;
    }

    if (dune01 > 0.03) {
      const k = dune01 * 0.68;
      r += (duneRgb[0] - r) * k;
      g += (duneRgb[1] - g) * k;
      b += (duneRgb[2] - b) * k;
    }

    colorArray[offset] = clamp01(r);
    colorArray[offset + 1] = clamp01(g);
    colorArray[offset + 2] = clamp01(b);
    tintedCount += 1;
  }

  if (tintedCount > 0) {
    colorAttr.needsUpdate = true;
  }
  return tintedCount;
}

// Pre-allocated Three.js scratch helpers (zero GC inside render loop)
const _scratchPos = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchEuler = new THREE.Euler();
const _scratchScale = new THREE.Vector3();
const _scratchMat = new THREE.Matrix4();

/**
 * Writes wind-aligned crescent sand dune transforms into a pre-allocated InstancedMesh buffer.
 * Zero heap allocations.
 */
export function writeLivingAeolianDuneMatrices(
  grid: LivingTerrainGrid,
  state: LivingAeolianWindState,
  matrices: Float32Array,
  options?: WriteAeolianMatricesOptions,
): number {
  if (
    !grid ||
    !state ||
    !(matrices instanceof Float32Array) ||
    matrices.length < MATRIX_ELEMENT_COUNT ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeDuneCount, state.duneCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;
  const scaleMult = clampRange(
    typeof options?.scaleMultiplier === 'number' && Number.isFinite(options.scaleMultiplier)
      ? options.scaleMultiplier
      : 1,
    0.2,
    2.0,
  );

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const dx = state.activeDuneCellX[i];
    const dz = state.activeDuneCellZ[i];
    if (dx < 0 || dz < 0 || dx >= grid.width || dz >= grid.height) continue;

    const idx = dz * grid.width + dx;
    const terrainY = grid.heights[idx];
    const scale01 = state.duneScale[idx];
    const depth = state.duneDepth[idx];
    if (!Number.isFinite(terrainY) || !Number.isFinite(scale01) || scale01 <= 0.05) continue;

    const vx = state.windVx[idx];
    const vz = state.windVz[idx];
    const yaw = Math.atan2(vx, vz);
    const seed = deterministicCellHash01(dx, dz, 313);
    const ripple = reducedMotion || !state.enabled ? 1 : 1 + Math.sin(t * 1.4 + seed * 9) * 0.02;

    const worldX = dx * cellSize - halfSpanX;
    const worldZ = dz * cellSize - halfSpanZ;
    const surfaceY = sampleBilinearTerrainHeight(grid, worldX, worldZ);
    const widthX = cellSize * (0.68 + seed * 0.24) * scale01 * ripple * scaleMult;
    const heightY = cellSize * (0.18 + clamp01(depth / 0.65) * 0.28) * scale01 * scaleMult;
    const lengthZ = cellSize * (0.56 + seed * 0.22) * scale01 * scaleMult;

    _scratchPos.set(worldX, Math.max(0, surfaceY - 0.06 * scaleMult), worldZ);
    _scratchEuler.set(0, yaw, 0);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(
      clampRange(widthX, 0.12, cellSize * 1.3),
      clampRange(heightY, 0.06, cellSize * 0.62),
      clampRange(lengthZ, 0.12, cellSize * 1.2),
    );
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes wind-fluted sandstone yardang spire transforms into a pre-allocated InstancedMesh buffer.
 * Zero heap allocations.
 */
export function writeLivingYardangSpireMatrices(
  grid: LivingTerrainGrid,
  state: LivingAeolianWindState,
  matrices: Float32Array,
  options?: WriteAeolianMatricesOptions,
): number {
  if (
    !grid ||
    !state ||
    !(matrices instanceof Float32Array) ||
    matrices.length < MATRIX_ELEMENT_COUNT ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeYardangCount, state.yardangCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;
  const scaleMult = clampRange(
    typeof options?.scaleMultiplier === 'number' && Number.isFinite(options.scaleMultiplier)
      ? options.scaleMultiplier
      : 1,
    0.2,
    2.0,
  );

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const yx = state.activeYardangCellX[i];
    const yz = state.activeYardangCellZ[i];
    if (yx < 0 || yz < 0 || yx >= grid.width || yz >= grid.height) continue;

    const idx = yz * grid.width + yx;
    const terrainY = grid.heights[idx];
    const scale01 = state.yardangScale[idx];
    if (!Number.isFinite(terrainY) || !Number.isFinite(scale01) || scale01 <= 0.05) continue;

    const seed = deterministicCellHash01(yx, yz, 619);
    const vx = state.windVx[idx];
    const vz = state.windVz[idx];
    const yaw = Math.atan2(vx, vz) + (seed - 0.5) * 0.25;
    const microVibe = reducedMotion || !state.enabled ? 0 : Math.sin(t * 2.2 + seed * 11) * 0.004;

    const worldX = yx * cellSize - halfSpanX + (seed - 0.5) * cellSize * 0.26;
    const worldZ = yz * cellSize - halfSpanZ + (deterministicCellHash01(yx, yz, 733) - 0.5) * cellSize * 0.26;
    const surfaceY = sampleBilinearTerrainHeight(grid, worldX, worldZ);
    const wXZ = cellSize * (0.24 + seed * 0.16) * scale01 * scaleMult;
    const hY = cellSize * (0.36 + seed * 0.34) * scale01 * scaleMult;

    _scratchPos.set(worldX + microVibe, Math.max(0, surfaceY - 0.045 * scaleMult), worldZ);
    _scratchEuler.set((seed - 0.5) * 0.12, yaw, (0.5 - seed) * 0.1);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(
      clampRange(wXZ, 0.08, cellSize * 0.6),
      clampRange(hY, 0.1, cellSize * 0.95),
      clampRange(wXZ * 1.45, 0.1, cellSize * 0.85),
    );
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes aerodynamic flowing wind-current ribbon transforms aligned along terrain-deflected
 * wind vectors and curved upward over geothermal heat halos.
 * Freezes cleanly at deterministic static poses when `prefersReducedMotion` is true.
 * Zero heap allocations.
 */
export function writeLivingWindRibbonMatrices(
  state: LivingAeolianWindState,
  matrices: Float32Array,
  options?: WriteAeolianMatricesOptions,
): number {
  if (!state || !(matrices instanceof Float32Array) || matrices.length < MATRIX_ELEMENT_COUNT) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeRibbonCount, state.ribbonCapacity, maxSlots);
  if (count <= 0) return 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const travelDistance = clampRange(
    typeof options?.ribbonTravelDistance === 'number' && Number.isFinite(options.ribbonTravelDistance)
      ? options.ribbonTravelDistance
      : 3.1,
    0.6,
    8.0,
  );
  const liftAmplitude = reducedMotion
    ? 0
    : clampRange(
        typeof options?.ribbonLiftAmplitude === 'number' && Number.isFinite(options.ribbonLiftAmplitude)
          ? options.ribbonLiftAmplitude
          : 0.34,
        0,
        1.4,
      );
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const rx = state.ribbonX[i];
    const ry = state.ribbonY[i];
    const rz = state.ribbonZ[i];
    const dirX = state.ribbonDirX[i];
    const dirZ = state.ribbonDirZ[i];
    const intensity = clamp01(state.ribbonIntensity01[i]);
    if (
      !Number.isFinite(rx) ||
      !Number.isFinite(ry) ||
      !Number.isFinite(rz) ||
      !Number.isFinite(dirX) ||
      !Number.isFinite(dirZ) ||
      intensity <= 0.08
    ) {
      continue;
    }

    const phase = state.ribbonPhase[i];
    const updraft = clamp01(state.ribbonUpdraft[i]);

    // Deterministic static phase distribution when reduced motion is enabled
    const cycle01 = reducedMotion
      ? ((phase / (Math.PI * 2)) % 1 + 1) % 1
      : ((t * (0.48 + intensity * 0.55) + phase / (Math.PI * 2)) % 1 + 1) % 1;

    const along = (cycle01 - 0.5) * travelDistance;
    const crossWave = reducedMotion ? 0 : Math.sin(cycle01 * Math.PI * 2 + phase) * 0.22;
    const liftY =
      Math.sin(cycle01 * Math.PI) * liftAmplitude +
      updraft * (0.35 + cycle01 * 0.9);

    const posX = rx + dirX * along - dirZ * crossWave;
    const posY = ry + liftY;
    const posZ = rz + dirZ * along + dirX * crossWave;

    const envelope = Math.sin(cycle01 * Math.PI);
    const lengthScale = clampRange((0.55 + intensity * 0.85) * (0.35 + envelope * 0.85), 0.12, 1.85);
    const widthScale = clampRange((0.12 + intensity * 0.14) * (0.45 + envelope * 0.65), 0.04, 0.36);
    const yaw = Math.atan2(dirX, dirZ);
    const pitch = -updraft * 0.28 * (0.4 + cycle01 * 0.6);

    _scratchPos.set(posX, posY, posZ);
    _scratchEuler.set(pitch, yaw, Math.sin(phase) * 0.12);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(widthScale, widthScale * 0.58, lengthScale);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function sampleLivingAeolianSummary(
  state: LivingAeolianWindState | null,
): LivingAeolianWindSummary {
  if (!state || state.cellCount <= 0) {
    return {
      enabled: false,
      windHeadingDeg: DEFAULT_WIND_HEADING_DEG,
      compassLabelFa: getLivingWindCompassLabelFa(DEFAULT_WIND_HEADING_DEG),
      activeDuneCount: 0,
      activeYardangCount: 0,
      activeRibbonCount: 0,
      duneCoveragePercent: 0,
      peakWindSpeed01: 0,
      migratedSandVolume: 0,
      totalGustBursts: 0,
      isGusting: false,
    };
  }

  const dunePct = clampRange(Math.round((state.duneCellCount / state.cellCount) * 100), 0, 100);
  const heading = normalizeHeadingDeg(state.windHeadingDeg);

  return {
    enabled: Boolean(state.enabled),
    windHeadingDeg: Math.round(heading),
    compassLabelFa: getLivingWindCompassLabelFa(heading),
    activeDuneCount: Math.max(0, state.activeDuneCount | 0),
    activeYardangCount: Math.max(0, state.activeYardangCount | 0),
    activeRibbonCount: Math.max(0, state.activeRibbonCount | 0),
    duneCoveragePercent: dunePct,
    peakWindSpeed01: clamp01(state.peakWindSpeed01),
    migratedSandVolume:
      Number.isFinite(state.migratedSandVolume) && state.migratedSandVolume > 0
        ? state.migratedSandVolume
        : 0,
    totalGustBursts: Math.max(0, state.totalGustBursts | 0),
    isGusting: Boolean(state.enabled && state.gustBoost01 > 0.14),
  };
}

export function createLivingAeolianWindSnapshot(
  state: LivingAeolianWindState | null,
): LivingAeolianWindSnapshot {
  if (!state || state.cellCount <= 0) {
    return {
      schemaVersion: LIVING_AEOLIAN_WIND_SCHEMA_VERSION,
      width: 0,
      height: 0,
      enabled: true,
      windHeadingDeg: DEFAULT_WIND_HEADING_DEG,
      baseWindSpeed01: DEFAULT_BASE_WIND_SPEED01,
      duneDepthB64: '',
      scourDepthB64: '',
      migratedSandVolume: 0,
      totalGustBursts: 0,
    };
  }

  const duneBytes = new Uint8Array(state.cellCount);
  const scourBytes = new Uint8Array(state.cellCount);
  for (let i = 0; i < state.cellCount; i += 1) {
    duneBytes[i] = Math.round(clamp01(state.duneDepth[i] / DEFAULT_MAX_DUNE_HEIGHT) * 255);
    scourBytes[i] = Math.round(clamp01(state.scourDepth[i] / DEFAULT_MAX_SCOUR_DEPTH) * 255);
  }

  return {
    schemaVersion: LIVING_AEOLIAN_WIND_SCHEMA_VERSION,
    width: state.width,
    height: state.height,
    enabled: Boolean(state.enabled),
    windHeadingDeg: Math.round(normalizeHeadingDeg(state.windHeadingDeg)),
    baseWindSpeed01: Number(clampRange(state.baseWindSpeed01, 0.15, 1.0).toFixed(3)),
    duneDepthB64: encodeBytesToBase64(duneBytes),
    scourDepthB64: encodeBytesToBase64(scourBytes),
    migratedSandVolume:
      Number.isFinite(state.migratedSandVolume) && state.migratedSandVolume >= 0
        ? state.migratedSandVolume
        : 0,
    totalGustBursts: Math.max(0, state.totalGustBursts | 0),
  };
}

export function restoreLivingAeolianWindSnapshot(
  grid: LivingTerrainGrid,
  state: LivingAeolianWindState | null,
  snapshot: unknown,
): boolean {
  if (
    !grid ||
    !state ||
    !snapshot ||
    typeof snapshot !== 'object' ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return false;
  }

  const raw = snapshot as Partial<LivingAeolianWindSnapshot>;
  if (raw.schemaVersion !== undefined && raw.schemaVersion !== 2) {
    return false;
  }

  if (
    typeof raw.width === 'number' &&
    typeof raw.height === 'number' &&
    (raw.width !== state.width || raw.height !== state.height)
  ) {
    return false;
  }

  let decodedDunes: Uint8Array | null = null;
  if (typeof raw.duneDepthB64 === 'string' && raw.duneDepthB64.length > 0) {
    decodedDunes = decodeBase64ToBytes(raw.duneDepthB64);
    if (!decodedDunes || decodedDunes.length !== state.cellCount) {
      return false;
    }
  }

  let decodedScour: Uint8Array | null = null;
  if (typeof raw.scourDepthB64 === 'string' && raw.scourDepthB64.length > 0) {
    decodedScour = decodeBase64ToBytes(raw.scourDepthB64);
    if (!decodedScour || decodedScour.length !== state.cellCount) {
      return false;
    }
  }

  if (typeof raw.enabled === 'boolean') {
    state.enabled = raw.enabled;
  }
  if (typeof raw.windHeadingDeg === 'number' && Number.isFinite(raw.windHeadingDeg)) {
    state.windHeadingDeg = normalizeHeadingDeg(raw.windHeadingDeg);
  }
  if (typeof raw.baseWindSpeed01 === 'number' && Number.isFinite(raw.baseWindSpeed01)) {
    state.baseWindSpeed01 = clampRange(raw.baseWindSpeed01, 0.15, 1.0);
  }

  if (decodedDunes) {
    for (let i = 0; i < state.cellCount; i += 1) {
      state.duneDepth[i] = (decodedDunes[i] / 255) * DEFAULT_MAX_DUNE_HEIGHT;
    }
  }

  if (decodedScour) {
    for (let i = 0; i < state.cellCount; i += 1) {
      state.scourDepth[i] = (decodedScour[i] / 255) * DEFAULT_MAX_SCOUR_DEPTH;
    }
  }

  state.migratedSandVolume =
    typeof raw.migratedSandVolume === 'number' &&
    Number.isFinite(raw.migratedSandVolume) &&
    raw.migratedSandVolume >= 0
      ? raw.migratedSandVolume
      : 0;
  state.totalGustBursts =
    typeof raw.totalGustBursts === 'number' &&
    Number.isFinite(raw.totalGustBursts) &&
    raw.totalGustBursts >= 0
      ? Math.floor(raw.totalGustBursts)
      : 0;

  computeOrographicWindField(grid, state, null, null);
  rebuildActiveAeolianPools(
    grid,
    state,
    null,
    0.05,
    DEFAULT_AEOLIAN_SPRING_STIFFNESS,
    DEFAULT_AEOLIAN_SPRING_DAMPING,
    true,
  );
  state.tick += 1;
  return true;
}

export function resetLivingAeolianWindState(state: LivingAeolianWindState | null): void {
  if (!state) return;
  state.windVx.fill(0);
  state.windVz.fill(0);
  state.windSpeed01.fill(0);
  state.duneDepth.fill(0);
  state.scourDepth.fill(0);
  state.airborneSand.fill(0);
  state.nextAirborneSand.fill(0);
  state.duneScale.fill(0);
  state.duneVelocity.fill(0);
  state.yardangScale.fill(0);
  state.yardangVelocity.fill(0);
  state.activeDuneCellX.fill(0);
  state.activeDuneCellZ.fill(0);
  state.activeYardangCellX.fill(0);
  state.activeYardangCellZ.fill(0);
  state.ribbonX.fill(0);
  state.ribbonY.fill(0);
  state.ribbonZ.fill(0);
  state.ribbonDirX.fill(0);
  state.ribbonDirZ.fill(0);
  state.ribbonUpdraft.fill(0);
  state.ribbonPhase.fill(0);
  state.ribbonIntensity01.fill(0);
  state.activeDuneCount = 0;
  state.activeYardangCount = 0;
  state.activeRibbonCount = 0;
  state.gustBoost01 = 0;
  state.duneCellCount = 0;
  state.scouredCellCount = 0;
  state.migratedSandVolume = 0;
  state.totalGustBursts = 0;
  state.peakWindSpeed01 = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;
}

export function disposeLivingAeolianWindState(state: LivingAeolianWindState | null): void {
  resetLivingAeolianWindState(state);
}

export function disposeLivingAeolianResources(
  ...resources: Array<{ dispose?: () => void } | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}
