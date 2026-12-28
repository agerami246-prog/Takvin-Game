import * as THREE from 'three';
import {
  DEFAULT_ROCK_SLOPE_THRESHOLD,
  LivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
} from './livingTerrainGridEngine';
import {
  LivingWaterFlowState,
  recomputeLivingWaterSpilloverLevels,
} from './livingWaterFlowEngine';
import type { LivingSnowAccumulationState } from './livingSnowAccumulationEngine';
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
} from './livingTerrainStorageEngine';
import {
  sampleBilinearTerrainHeight,
  sampleCellMaxNeighborDrop,
} from './terraformingPreviewZoning';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_HYDRAULIC_EROSION_SCHEMA_VERSION = 2 as const;

export const MAX_LIVING_EROSION_BOULDERS = 72;
export const MAX_LIVING_SEDIMENT_SHOALS = 64;
export const MAX_LIVING_EROSION_PLUMES = 48;
export const MAX_EROSION_DELTA_SEC = 0.25;

export const DEFAULT_HYDRAULIC_CARVE_RATE = 0.16;
export const DEFAULT_SEDIMENT_DEPOSIT_RATE = 0.24;
export const DEFAULT_THERMAL_TALUS_THRESHOLD = 1.1;
export const DEFAULT_THERMAL_RELAX_RATE = 0.1;
export const DEFAULT_MAX_CARVE_DEPTH = 1.65;
export const DEFAULT_MAX_DEPOSIT_HEIGHT = 1.15;
export const DEFAULT_BOULDER_SHEAR_THRESHOLD = 0.12;
export const DEFAULT_SHOAL_DEPOSIT_THRESHOLD = 0.06;
export const DEFAULT_EROSION_SPRING_STIFFNESS = 21;
export const DEFAULT_EROSION_SPRING_DAMPING = 6.8;

export interface LivingHydraulicErosionState {
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly boulderCapacity: number;
  readonly shoalCapacity: number;
  readonly plumeCapacity: number;

  baselineHeights: Float32Array;
  carvedDepth: Float32Array;
  depositedSediment: Float32Array;
  suspendedSediment: Float32Array;
  nextSuspendedSediment: Float32Array;
  shearStress01: Float32Array;

  boulderScale: Float32Array;
  boulderVelocity: Float32Array;
  shoalScale: Float32Array;
  shoalVelocity: Float32Array;

  activeBoulderCellX: Int32Array;
  activeBoulderCellZ: Int32Array;
  activeBoulderCount: number;

  activeShoalCellX: Int32Array;
  activeShoalCellZ: Int32Array;
  activeShoalCount: number;

  plumeX: Float32Array;
  plumeY: Float32Array;
  plumeZ: Float32Array;
  plumePhase: Float32Array;
  plumeIntensity01: Float32Array;
  activePlumeCount: number;

  enabled: boolean;
  heightRevision: number;
  carvedCellCount: number;
  depositedCellCount: number;
  totalErodedVolume: number;
  totalDepositedVolume: number;
  maxCarvedDepth: number;
  elapsedSimTime: number;
  tick: number;
}

export interface StepLivingHydraulicErosionOptions {
  snow?: LivingSnowAccumulationState | null;
  carveRate?: number;
  depositRate?: number;
  thermalTalusThreshold?: number;
  thermalRelaxRate?: number;
  maxCarveDepth?: number;
  maxDepositHeight?: number;
  boulderThreshold?: number;
  shoalThreshold?: number;
  springStiffness?: number;
  springDamping?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
}

export interface WriteErosionMatricesOptions {
  prefersReducedMotion?: boolean;
  plumeJitterAmplitude?: number;
}

export interface ApplyErosionToTerrainColorsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  erosion: LivingHydraulicErosionState;
  carvedRockRgb?: readonly [number, number, number];
  alluvialSiltRgb?: readonly [number, number, number];
}

export interface LivingHydraulicErosionSummary {
  enabled: boolean;
  carvedCellCount: number;
  depositedCellCount: number;
  depositionCoveragePercent: number;
  activeBoulderCount: number;
  activeShoalCount: number;
  activePlumeCount: number;
  totalErodedVolume: number;
  totalDepositedVolume: number;
  maxCarvedDepth: number;
  heightRevision: number;
}

export interface LivingHydraulicErosionSnapshot {
  schemaVersion: 2;
  width: number;
  height: number;
  enabled: boolean;
  carvedDepthB64: string;
  depositedSedimentB64: string;
  totalErodedVolume: number;
  totalDepositedVolume: number;
}

const DEFAULT_CARVED_CANYON_RGB: readonly [number, number, number] = [0.24, 0.29, 0.33];
const DEFAULT_ALLUVIAL_SILT_RGB: readonly [number, number, number] = [0.76, 0.65, 0.45];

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

function sanitizeNonNegative(value: unknown, fallback: number, max = 100): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.min(max, value);
}

function resolveSafeCellSize(grid: LivingTerrainGrid): number {
  return typeof grid.cellSize === 'number' && Number.isFinite(grid.cellSize) && grid.cellSize > 0
    ? grid.cellSize
    : 1.15;
}

function resolveHeightLimits(grid: LivingTerrainGrid): { minH: number; maxH: number } {
  const rawMin = Number.isFinite(grid.minHeight) ? grid.minHeight : 0;
  const rawMax = Number.isFinite(grid.maxHeight) ? grid.maxHeight : 12;
  return {
    minH: Math.min(rawMin, rawMax),
    maxH: Math.max(rawMin, rawMax),
  };
}

function deterministicCellHash01(x: number, z: number, salt: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return (h & 0x00ffffff) / 0x01000000;
}

function isNaturalBoulderSite(x: number, z: number): boolean {
  const blockX = x >> 1;
  const blockZ = z >> 1;
  const pick = Math.floor(deterministicCellHash01(blockX, blockZ, 881) * 4);
  const localX = x & 1;
  const localZ = z & 1;
  return localZ * 2 + localX === pick;
}

function isNaturalShoalSite(x: number, z: number): boolean {
  const blockX = x >> 1;
  const blockZ = z >> 1;
  const pick = Math.floor(deterministicCellHash01(blockX, blockZ, 1453) * 4);
  const localX = x & 1;
  const localZ = z & 1;
  return localZ * 2 + localX === pick;
}

export function createLivingHydraulicErosionState(
  grid: LivingTerrainGrid,
  options?: { enabled?: boolean },
): LivingHydraulicErosionState {
  const width = Math.max(2, Math.floor(Number.isFinite(grid?.width) ? grid.width : 16));
  const height = Math.max(2, Math.floor(Number.isFinite(grid?.height) ? grid.height : 16));
  const cellCount = width * height;

  const baselineHeights = new Float32Array(cellCount);
  if (grid && grid.heights && grid.heights.length >= cellCount) {
    for (let i = 0; i < cellCount; i += 1) {
      const h = grid.heights[i];
      baselineHeights[i] = Number.isFinite(h) ? h : 0;
    }
  }

  return {
    width,
    height,
    cellCount,
    boulderCapacity: MAX_LIVING_EROSION_BOULDERS,
    shoalCapacity: MAX_LIVING_SEDIMENT_SHOALS,
    plumeCapacity: MAX_LIVING_EROSION_PLUMES,

    baselineHeights,
    carvedDepth: new Float32Array(cellCount),
    depositedSediment: new Float32Array(cellCount),
    suspendedSediment: new Float32Array(cellCount),
    nextSuspendedSediment: new Float32Array(cellCount),
    shearStress01: new Float32Array(cellCount),

    boulderScale: new Float32Array(cellCount),
    boulderVelocity: new Float32Array(cellCount),
    shoalScale: new Float32Array(cellCount),
    shoalVelocity: new Float32Array(cellCount),

    activeBoulderCellX: new Int32Array(MAX_LIVING_EROSION_BOULDERS),
    activeBoulderCellZ: new Int32Array(MAX_LIVING_EROSION_BOULDERS),
    activeBoulderCount: 0,

    activeShoalCellX: new Int32Array(MAX_LIVING_SEDIMENT_SHOALS),
    activeShoalCellZ: new Int32Array(MAX_LIVING_SEDIMENT_SHOALS),
    activeShoalCount: 0,

    plumeX: new Float32Array(MAX_LIVING_EROSION_PLUMES),
    plumeY: new Float32Array(MAX_LIVING_EROSION_PLUMES),
    plumeZ: new Float32Array(MAX_LIVING_EROSION_PLUMES),
    plumePhase: new Float32Array(MAX_LIVING_EROSION_PLUMES),
    plumeIntensity01: new Float32Array(MAX_LIVING_EROSION_PLUMES),
    activePlumeCount: 0,

    enabled: options?.enabled !== false,
    heightRevision: 0,
    carvedCellCount: 0,
    depositedCellCount: 0,
    totalErodedVolume: 0,
    totalDepositedVolume: 0,
    maxCarvedDepth: 0,
    elapsedSimTime: 0,
    tick: 0,
  };
}

export function setLivingHydraulicErosionEnabled(
  state: LivingHydraulicErosionState | null,
  enabled: boolean,
): boolean {
  if (!state) return false;
  state.enabled = Boolean(enabled);
  return state.enabled;
}

/**
 * Triggers a deterministic monsoon / flash-flood hydraulic carving & alluvial deposition pulse
 * along active river channels, waterfall plunge pools, and steep wet slopes.
 */
export function applyFlashFloodErosionBurst(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  state: LivingHydraulicErosionState | null,
  intensity01 = 0.85,
  options?: {
    snow?: LivingSnowAccumulationState | null;
    prefersReducedMotion?: boolean;
  },
): boolean {
  if (
    !grid ||
    !flow ||
    !state ||
    grid.width !== state.width ||
    grid.height !== state.height ||
    flow.width !== state.width ||
    flow.height !== state.height
  ) {
    return false;
  }

  const strength = clamp01(intensity01);
  if (strength <= 0) return false;

  const prevEnabled = state.enabled;
  state.enabled = true;

  const burstSteps = Math.max(4, Math.round(6 + strength * 8));
  const stepOptions: StepLivingHydraulicErosionOptions = {
    snow: options?.snow ?? null,
    carveRate: DEFAULT_HYDRAULIC_CARVE_RATE * (2.4 + strength * 2.2),
    depositRate: DEFAULT_SEDIMENT_DEPOSIT_RATE * (2.0 + strength * 1.8),
    thermalRelaxRate: DEFAULT_THERMAL_RELAX_RATE * (1.6 + strength),
    prefersReducedMotion: options?.prefersReducedMotion,
  };

  // Seed extra suspended silt at waterfall crowns and active flowing channels
  for (let i = 0; i < state.cellCount; i += 1) {
    const flowAmt = Number.isFinite(flow.flowAmount[i]) ? flow.flowAmount[i] : 0;
    const depth = Number.isFinite(flow.waterDepth[i]) ? flow.waterDepth[i] : 0;
    if (flowAmt > 0.002 || depth > 0.03) {
      state.suspendedSediment[i] = clampRange(
        state.suspendedSediment[i] + strength * (0.04 + Math.min(0.2, flowAmt * 0.4)),
        0,
        2,
      );
    }
  }

  for (let s = 0; s < burstSteps; s += 1) {
    stepLivingHydraulicErosion(grid, flow, state, 0.08, stepOptions);
  }

  state.enabled = prevEnabled;
  return true;
}

/**
 * Restores the terrain heightfield cleanly back to its baseline snapshot and clears
 * accumulated erosion/deposition buffers without breaking schemaVersion 2 saves.
 */
export function restoreOriginalTerrainRelief(
  grid: LivingTerrainGrid,
  state: LivingHydraulicErosionState | null,
  flow?: LivingWaterFlowState | null,
): boolean {
  if (
    !grid ||
    !state ||
    grid.width !== state.width ||
    grid.height !== state.height ||
    grid.heights.length < state.cellCount
  ) {
    return false;
  }

  const { minH, maxH } = resolveHeightLimits(grid);
  for (let i = 0; i < state.cellCount; i += 1) {
    const base = state.baselineHeights[i];
    grid.heights[i] = clampRange(Number.isFinite(base) ? base : minH, minH, maxH);
  }

  recomputeTerrainSlopesAndSoil(grid, DEFAULT_ROCK_SLOPE_THRESHOLD);
  if (flow && flow.width === grid.width && flow.height === grid.height) {
    recomputeLivingWaterSpilloverLevels(grid, flow);
  }

  state.carvedDepth.fill(0);
  state.depositedSediment.fill(0);
  state.suspendedSediment.fill(0);
  state.nextSuspendedSediment.fill(0);
  state.shearStress01.fill(0);
  state.boulderScale.fill(0);
  state.boulderVelocity.fill(0);
  state.shoalScale.fill(0);
  state.shoalVelocity.fill(0);
  state.activeBoulderCount = 0;
  state.activeShoalCount = 0;
  state.activePlumeCount = 0;
  state.carvedCellCount = 0;
  state.depositedCellCount = 0;
  state.totalErodedVolume = 0;
  state.totalDepositedVolume = 0;
  state.maxCarvedDepth = 0;
  state.heightRevision += 1;
  state.tick += 1;

  return true;
}

/**
 * Advances deterministic hydraulic riverbed carving, downstream sediment transport,
 * alluvial fan deposition, thermal scree relaxation, and spring-scaled boulder/shoal visuals
 * completely in-place with zero heap allocations.
 */
export function stepLivingHydraulicErosion(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  state: LivingHydraulicErosionState,
  deltaSec: number,
  options?: StepLivingHydraulicErosionOptions,
): boolean {
  if (
    !grid ||
    !flow ||
    !state ||
    !Number.isFinite(deltaSec) ||
    deltaSec <= 0 ||
    grid.width !== state.width ||
    grid.height !== state.height ||
    flow.width !== state.width ||
    flow.height !== state.height ||
    grid.heights.length < state.cellCount
  ) {
    return false;
  }

  const maxDt = sanitizePositive(options?.maxDeltaSec, MAX_EROSION_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDt);
  const reducedMotion = Boolean(options?.prefersReducedMotion);

  state.elapsedSimTime += reducedMotion ? dt * 0.15 : dt;
  state.tick += 1;

  const width = state.width;
  const height = state.height;
  const cellCount = state.cellCount;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;
  const { minH, maxH } = resolveHeightLimits(grid);

  const carveRate = sanitizePositive(options?.carveRate, DEFAULT_HYDRAULIC_CARVE_RATE, 10);
  const depositRate = sanitizePositive(options?.depositRate, DEFAULT_SEDIMENT_DEPOSIT_RATE, 10);
  const talusThreshold = sanitizePositive(
    options?.thermalTalusThreshold,
    DEFAULT_THERMAL_TALUS_THRESHOLD,
    6,
  );
  const thermalRelaxRate = sanitizeNonNegative(
    options?.thermalRelaxRate,
    DEFAULT_THERMAL_RELAX_RATE,
    4,
  );
  const maxCarveDepth = sanitizePositive(options?.maxCarveDepth, DEFAULT_MAX_CARVE_DEPTH, 8);
  const maxDepositHeight = sanitizePositive(
    options?.maxDepositHeight,
    DEFAULT_MAX_DEPOSIT_HEIGHT,
    6,
  );
  const boulderThreshold = clampRange(
    typeof options?.boulderThreshold === 'number' && Number.isFinite(options.boulderThreshold)
      ? options.boulderThreshold
      : DEFAULT_BOULDER_SHEAR_THRESHOLD,
    0.02,
    0.9,
  );
  const shoalThreshold = clampRange(
    typeof options?.shoalThreshold === 'number' && Number.isFinite(options.shoalThreshold)
      ? options.shoalThreshold
      : DEFAULT_SHOAL_DEPOSIT_THRESHOLD,
    0.01,
    0.9,
  );
  const stiffness = sanitizePositive(
    options?.springStiffness,
    DEFAULT_EROSION_SPRING_STIFFNESS,
    120,
  );
  const damping = sanitizePositive(options?.springDamping, DEFAULT_EROSION_SPRING_DAMPING, 60);

  const snow = options?.snow;
  const snowMeltBoost =
    snow && Number.isFinite(snow.lastMeltRunoffVolume) && snow.lastMeltRunoffVolume > 0
      ? 1 + Math.min(1.1, snow.lastMeltRunoffVolume * 0.35)
      : 1;

  const heights = grid.heights;
  const slopes = grid.slopes;
  const waterDepthArr = flow.waterDepth;
  const flowAmountArr = flow.flowAmount;
  const suspended = state.suspendedSediment;
  const nextSuspended = state.nextSuspendedSediment;

  let heightChangedThisStep = false;

  if (state.enabled) {
    nextSuspended.set(suspended);

    // 1. Hydraulic shear carving, sediment transport to downhill neighbor, & basin deposition
    for (let z = 1; z < height - 1; z += 1) {
      const rowOffset = z * width;
      for (let x = 1; x < width - 1; x += 1) {
        const idx = rowOffset + x;
        const h = Number.isFinite(heights[idx]) ? heights[idx] : minH;
        const slope = slopes && idx < slopes.length && Number.isFinite(slopes[idx]) ? slopes[idx] : 0;
        const waterD = Number.isFinite(waterDepthArr[idx]) ? Math.max(0, waterDepthArr[idx]) : 0;
        const flowAmt = Number.isFinite(flowAmountArr[idx]) ? Math.max(0, flowAmountArr[idx]) : 0;

        // Protect spring source cells so the glowing spring plinth never collapses
        const isSpringSource = flow.sourceMask[idx] !== 0;

        // Find steepest downhill 4-neighbor for sediment advection and thermal talus shedding
        let steepestIdx = -1;
        let maxDrop = 0;

        const dLeft = h - (Number.isFinite(heights[idx - 1]) ? heights[idx - 1] : h);
        if (dLeft > maxDrop) {
          maxDrop = dLeft;
          steepestIdx = idx - 1;
        }
        const dRight = h - (Number.isFinite(heights[idx + 1]) ? heights[idx + 1] : h);
        if (dRight > maxDrop) {
          maxDrop = dRight;
          steepestIdx = idx + 1;
        }
        const dUp = h - (Number.isFinite(heights[idx - width]) ? heights[idx - width] : h);
        if (dUp > maxDrop) {
          maxDrop = dUp;
          steepestIdx = idx - width;
        }
        const dDown = h - (Number.isFinite(heights[idx + width]) ? heights[idx + width] : h);
        if (dDown > maxDrop) {
          maxDrop = dDown;
          steepestIdx = idx + width;
        }

        const localGradient = maxDrop / cellSize;
        const hydraulicVelocity = Math.min(1.5, flowAmt * 6.5 + (waterD > 0.01 ? localGradient * 0.45 : 0));
        const shear = clamp01(hydraulicVelocity * Math.min(1.2, slope * 0.85 + 0.15) * snowMeltBoost);
        state.shearStress01[idx] = state.shearStress01[idx] * 0.65 + shear * 0.35;

        const baseH = state.baselineHeights[idx];
        const sedimentCapacity = clampRange(
          (flowAmt * 3.8 + waterD * 0.35) * (0.2 + localGradient * 1.15) * snowMeltBoost,
          0,
          1.2,
        );
        const curSed = clampRange(suspended[idx], 0, 2.0);

        if (!isSpringSource && waterD > 0.004 && sedimentCapacity > curSed && localGradient > 0.06) {
          // Carve riverbed / canyon chute bounded by maxCarveDepth below baseline
          const remainingAllowance = Math.max(0, maxCarveDepth - state.carvedDepth[idx]);
          const desiredCarve = (sedimentCapacity - curSed) * carveRate * dt;
          const carved = Math.min(remainingAllowance, desiredCarve, maxDrop * 0.25);

          if (carved > 1e-5) {
            const nextH = clampRange(h - carved, minH, maxH);
            const actualCarved = Math.max(0, h - nextH);
            if (actualCarved > 1e-5) {
              heights[idx] = nextH;
              state.carvedDepth[idx] = Math.min(maxCarveDepth, state.carvedDepth[idx] + actualCarved);
              nextSuspended[idx] = clampRange(nextSuspended[idx] + actualCarved * 1.15, 0, 2.0);
              state.totalErodedVolume += actualCarved;
              heightChangedThisStep = true;
            }
          }
        } else if (curSed > sedimentCapacity + 0.002 && (localGradient < 0.45 || waterD > 0.04)) {
          // Deposit alluvial silt in calm flat pools, river bends, and plunge-pool deltas
          const remainingCap = Math.max(0, maxDepositHeight - state.depositedSediment[idx]);
          const desiredDeposit = (curSed - sedimentCapacity) * depositRate * dt;
          const deposited = Math.min(remainingCap, desiredDeposit, curSed * 0.55);

          if (deposited > 1e-5) {
            const nextH = clampRange(h + deposited, minH, Math.min(maxH, baseH + maxDepositHeight));
            const actualDeposited = Math.max(0, nextH - h);
            if (actualDeposited > 1e-5) {
              heights[idx] = nextH;
              state.depositedSediment[idx] = Math.min(
                maxDepositHeight,
                state.depositedSediment[idx] + actualDeposited,
              );
              nextSuspended[idx] = Math.max(0, nextSuspended[idx] - actualDeposited);
              state.totalDepositedVolume += actualDeposited;
              heightChangedThisStep = true;
            }
          }
        }

        // Advect suspended silt down the steepest gradient
        if (steepestIdx >= 0 && nextSuspended[idx] > 0.0005 && (waterD > 0.004 || flowAmt > 0.001)) {
          const transportFraction = clampRange((0.35 + localGradient * 0.45) * dt * 2.5, 0.05, 0.72);
          const movedSediment = nextSuspended[idx] * transportFraction;
          nextSuspended[idx] -= movedSediment;
          nextSuspended[steepestIdx] = clampRange(nextSuspended[steepestIdx] + movedSediment, 0, 2.0);
        }

        // 2. Thermal talus / scree relaxation on wet or eroded over-steep cliffs
        if (
          !isSpringSource &&
          thermalRelaxRate > 0 &&
          steepestIdx >= 0 &&
          localGradient > talusThreshold &&
          (waterD > 0.005 || state.carvedDepth[idx] > 0.02)
        ) {
          const excess = (localGradient - talusThreshold) * cellSize;
          const talusShift = Math.min(excess * 0.25, thermalRelaxRate * dt * 0.35);
          if (talusShift > 1e-5) {
            const curH = heights[idx];
            const lowH = heights[steepestIdx];
            const nextHigh = clampRange(curH - talusShift, minH, maxH);
            const actualDrop = Math.max(0, curH - nextHigh);
            if (actualDrop > 1e-5) {
              heights[idx] = nextHigh;
              heights[steepestIdx] = clampRange(lowH + actualDrop * 0.75, minH, maxH);
              state.carvedDepth[idx] = Math.min(maxCarveDepth, state.carvedDepth[idx] + actualDrop * 0.5);
              state.depositedSediment[steepestIdx] = Math.min(
                maxDepositHeight,
                state.depositedSediment[steepestIdx] + actualDrop * 0.75,
              );
              state.totalErodedVolume += actualDrop * 0.5;
              state.totalDepositedVolume += actualDrop * 0.75;
              heightChangedThisStep = true;
            }
          }
        }
      }
    }

    // 3. Waterfall plunge-pool scouring & delta alluvial fan seeding (couples directly with waterfall crowns)
    const crownCount = Math.min(flow.waterfallCrownCount, flow.waterfallLowerCellX.length);
    for (let c = 0; c < crownCount; c += 1) {
      const lx = flow.waterfallLowerCellX[c];
      const lz = flow.waterfallLowerCellZ[c];
      if (lx <= 0 || lz <= 0 || lx >= width - 1 || lz >= height - 1) continue;
      const lowerIdx = lz * width + lx;
      state.shearStress01[lowerIdx] = Math.max(state.shearStress01[lowerIdx], 0.85);
      const fanSeed = 0.065 * dt * snowMeltBoost;
      nextSuspended[lowerIdx] = clampRange(nextSuspended[lowerIdx] + fanSeed, 0, 2.0);
      // Fan suspended silt outward into calm adjacent delta cells
      if (lx + 1 < width - 1) {
        nextSuspended[lowerIdx + 1] = clampRange(nextSuspended[lowerIdx + 1] + fanSeed * 0.45, 0, 2.0);
      }
      if (lx - 1 > 0) {
        nextSuspended[lowerIdx - 1] = clampRange(nextSuspended[lowerIdx - 1] + fanSeed * 0.45, 0, 2.0);
      }
      if (lz + 1 < height - 1) {
        nextSuspended[lowerIdx + width] = clampRange(nextSuspended[lowerIdx + width] + fanSeed * 0.45, 0, 2.0);
      }
      if (lz - 1 > 0) {
        nextSuspended[lowerIdx - width] = clampRange(nextSuspended[lowerIdx - width] + fanSeed * 0.45, 0, 2.0);
      }
    }

    // Gentle suspended sediment settling decay so pools eventually clear when springs stop
    const settleDecay = Math.exp(-0.22 * dt);
    for (let i = 0; i < cellCount; i += 1) {
      suspended[i] = clampRange(nextSuspended[i] * settleDecay, 0, 2.0);
    }

    if (heightChangedThisStep) {
      recomputeTerrainSlopesAndSoil(grid, DEFAULT_ROCK_SLOPE_THRESHOLD);
      state.heightRevision += 1;
    }
  } else {
    // When paused, gently decay transient shear plumes while keeping carved/deposited forms intact
    const calmDecay = Math.exp(-2.0 * dt);
    for (let i = 0; i < cellCount; i += 1) {
      state.shearStress01[i] *= calmDecay;
    }
  }

  // 4. Update spring-scaled boulders, alluvial shoals, and active silt plumes (zero allocation)
  let carvedCells = 0;
  let depositedCells = 0;
  let maxCarved = 0;
  let boulderCount = 0;
  let shoalCount = 0;
  let plumeCount = 0;

  for (let z = 0; z < height; z += 1) {
    const rowOffset = z * width;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      const carved = state.carvedDepth[idx];
      const deposited = state.depositedSediment[idx];
      const shear = state.shearStress01[idx];
      const slope = slopes && idx < slopes.length && Number.isFinite(slopes[idx]) ? slopes[idx] : 0;
      const waterD = Number.isFinite(waterDepthArr[idx]) ? waterDepthArr[idx] : 0;

      if (carved >= 0.025) {
        carvedCells += 1;
        if (carved > maxCarved) maxCarved = carved;
      }
      if (deposited >= 0.02) {
        depositedCells += 1;
      }

      // Riverbed boulders & scree rocks emerge at carved chutes, wet rock edges, and talus feet
      const boulderSignal = Math.max(
        carved / Math.max(0.15, maxCarveDepth * 0.45),
        shear * 0.9,
        slope >= DEFAULT_ROCK_SLOPE_THRESHOLD && waterD > 0.01 ? 0.55 : 0,
      );
      const targetBoulder =
        boulderSignal >= boulderThreshold
          ? clamp01((boulderSignal - boulderThreshold) / Math.max(0.15, 1 - boulderThreshold))
          : 0;

      // Alluvial silt shoals grow in flatter deposition zones and calm delta margins
      const shoalSignal = deposited / Math.max(0.06, maxDepositHeight * 0.3);
      const targetShoal =
        shoalSignal >= shoalThreshold && slope < 0.78
          ? clamp01((shoalSignal - shoalThreshold) / Math.max(0.15, 1 - shoalThreshold))
          : 0;

      if (reducedMotion) {
        const calmAlpha = clamp01(1 - Math.exp(-6.0 * dt));
        state.boulderScale[idx] = clamp01(
          state.boulderScale[idx] + (targetBoulder - state.boulderScale[idx]) * calmAlpha,
        );
        state.boulderVelocity[idx] = 0;
        state.shoalScale[idx] = clamp01(
          state.shoalScale[idx] + (targetShoal - state.shoalScale[idx]) * calmAlpha,
        );
        state.shoalVelocity[idx] = 0;
      } else {
        const curB = Number.isFinite(state.boulderScale[idx]) ? state.boulderScale[idx] : 0;
        const velB = Number.isFinite(state.boulderVelocity[idx]) ? state.boulderVelocity[idx] : 0;
        const accB = (targetBoulder - curB) * stiffness - velB * damping;
        const nextVelB = velB + accB * dt;
        const nextB = clampRange(curB + nextVelB * dt, 0, 1.15);
        state.boulderScale[idx] = nextB;
        state.boulderVelocity[idx] = nextB <= 0.001 && targetBoulder <= 0.001 ? 0 : nextVelB;

        const curS = Number.isFinite(state.shoalScale[idx]) ? state.shoalScale[idx] : 0;
        const velS = Number.isFinite(state.shoalVelocity[idx]) ? state.shoalVelocity[idx] : 0;
        const accS = (targetShoal - curS) * stiffness - velS * damping;
        const nextVelS = velS + accS * dt;
        const nextS = clampRange(curS + nextVelS * dt, 0, 1.15);
        state.shoalScale[idx] = nextS;
        state.shoalVelocity[idx] = nextS <= 0.001 && targetShoal <= 0.001 ? 0 : nextVelS;
      }

      if (
        boulderCount < state.boulderCapacity &&
        state.boulderScale[idx] > 0.05 &&
        isNaturalBoulderSite(x, z)
      ) {
        state.activeBoulderCellX[boulderCount] = x;
        state.activeBoulderCellZ[boulderCount] = z;
        boulderCount += 1;
      }

      if (
        shoalCount < state.shoalCapacity &&
        state.shoalScale[idx] > 0.05 &&
        (isNaturalShoalSite(x, z) || deposited >= 0.06)
      ) {
        state.activeShoalCellX[shoalCount] = x;
        state.activeShoalCellZ[shoalCount] = z;
        shoalCount += 1;
      }

      // Pack active silt/pebble splash plumes where hydraulic shear is vigorous
      if (
        state.enabled &&
        plumeCount < state.plumeCapacity &&
        shear >= 0.22
      ) {
        const worldX = x * cellSize - halfSpanX;
        const worldZ = z * cellSize - halfSpanZ;
        const terrainY = Number.isFinite(heights[idx]) ? heights[idx] : minH;
        const hPhase = deterministicCellHash01(x, z, 2503) * Math.PI * 2;
        state.plumeX[plumeCount] = worldX;
        state.plumeY[plumeCount] = terrainY + Math.max(0.06, waterD * 0.75);
        state.plumeZ[plumeCount] = worldZ;
        state.plumePhase[plumeCount] = hPhase;
        state.plumeIntensity01[plumeCount] = shear;
        plumeCount += 1;
      }
    }
  }

  state.carvedCellCount = carvedCells;
  state.depositedCellCount = depositedCells;
  state.maxCarvedDepth = maxCarved;
  state.activeBoulderCount = boulderCount;
  state.activeShoalCount = shoalCount;
  state.activePlumeCount = plumeCount;

  return true;
}

/**
 * Zero-allocation in-place terrain vertex color pass that darkens carved wet canyon channels
 * and warms alluvial sediment sandbars without mutating `grid.soilTypes` or breaking
 * `schemaVersion: 2` saves.
 */
export function applyErosionToTerrainColors(
  params: ApplyErosionToTerrainColorsParams,
): number {
  const geometry = params?.geometry;
  const grid = params?.grid;
  const erosion = params?.erosion;
  if (!geometry || !grid || !erosion || grid.width !== erosion.width || grid.height !== erosion.height) {
    return 0;
  }

  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr || !(colorAttr.array instanceof Float32Array)) {
    return 0;
  }

  const colorArray = colorAttr.array;
  const cellCount = erosion.cellCount;
  if (colorArray.length < cellCount * 3) {
    return 0;
  }

  const carvedRgb = params.carvedRockRgb ?? DEFAULT_CARVED_CANYON_RGB;
  const siltRgb = params.alluvialSiltRgb ?? DEFAULT_ALLUVIAL_SILT_RGB;
  const carvedArr = erosion.carvedDepth;
  const depositedArr = erosion.depositedSediment;

  let tintedCount = 0;
  for (let i = 0; i < cellCount; i += 1) {
    const carved = Number.isFinite(carvedArr[i]) && carvedArr[i] > 0 ? carvedArr[i] : 0;
    const deposited = Number.isFinite(depositedArr[i]) && depositedArr[i] > 0 ? depositedArr[i] : 0;
    if (carved <= 0.015 && deposited <= 0.015) {
      continue;
    }

    const offset = i * 3;
    let r = colorArray[offset];
    let g = colorArray[offset + 1];
    let b = colorArray[offset + 2];

    if (carved > 0.015) {
      const carveBlend = clamp01(Math.pow(clamp01(carved / 0.65), 0.72) * 0.78);
      r = r + (carvedRgb[0] - r) * carveBlend;
      g = g + (carvedRgb[1] - g) * carveBlend;
      b = b + (carvedRgb[2] - b) * carveBlend;
    }

    if (deposited > 0.015) {
      const siltBlend = clamp01(Math.pow(clamp01(deposited / 0.48), 0.75) * 0.72);
      r = r + (siltRgb[0] - r) * siltBlend;
      g = g + (siltRgb[1] - g) * siltBlend;
      b = b + (siltRgb[2] - b) * siltBlend;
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

// Reusable pre-allocated Three.js scratch helpers (zero GC inside render loop)
const _scratchPos = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchEuler = new THREE.Euler();
const _scratchScale = new THREE.Vector3();
const _scratchMat = new THREE.Matrix4();

/**
 * Writes low-poly riverbed & scree boulder transforms directly into a pre-allocated
 * InstancedMesh matrix buffer. Zero heap allocations.
 */
export function writeLivingErosionBoulderMatrices(
  grid: LivingTerrainGrid,
  state: LivingHydraulicErosionState,
  matrices: Float32Array,
  options?: WriteErosionMatricesOptions,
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
  const count = Math.min(state.activeBoulderCount, state.boulderCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const cx = state.activeBoulderCellX[i];
    const cz = state.activeBoulderCellZ[i];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const idx = cz * grid.width + cx;
    const scale01 = state.boulderScale[idx];
    const terrainY = grid.heights[idx];
    if (!Number.isFinite(scale01) || scale01 <= 0.03 || !Number.isFinite(terrainY)) {
      continue;
    }

    const hSize = deterministicCellHash01(cx, cz, 503);
    const hAngle = deterministicCellHash01(cx, cz, 719);
    const hTilt = (deterministicCellHash01(cx, cz, 947) - 0.5) * 0.22;
    const hOffX = (deterministicCellHash01(cx, cz, 1109) - 0.5) * cellSize * 0.42;
    const hOffZ = (deterministicCellHash01(cx, cz, 1327) - 0.5) * cellSize * 0.42;

    const worldX = cx * cellSize - halfSpanX + hOffX;
    const worldZ = cz * cellSize - halfSpanZ + hOffZ;
    const surfaceY = sampleBilinearTerrainHeight(grid, worldX, worldZ);

    // Subtle hydraulic shudder only when shear is active and motion is enabled
    const tremor =
      reducedMotion || !state.enabled
        ? 0
        : Math.sin(t * 7.5 + hAngle * Math.PI * 2) * state.shearStress01[idx] * 0.014;

    const radiusXZ = cellSize * (0.22 + hSize * 0.22) * scale01;
    const rockHeight = cellSize * (0.18 + hSize * 0.2) * scale01;

    _scratchPos.set(worldX + tremor, Math.max(0, surfaceY - 0.04), worldZ - tremor * 0.7);
    _scratchEuler.set(hTilt, hAngle * Math.PI * 2, -hTilt * 0.5);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(
      clampRange(radiusXZ, 0.04, cellSize * 0.75),
      clampRange(rockHeight, 0.04, cellSize * 0.7),
      clampRange(radiusXZ * (0.85 + hAngle * 0.3), 0.04, cellSize * 0.75),
    );
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes low-poly alluvial sandbar / sediment shoal transforms directly into a pre-allocated
 * InstancedMesh matrix buffer. Zero heap allocations.
 */
export function writeLivingSedimentShoalMatrices(
  grid: LivingTerrainGrid,
  state: LivingHydraulicErosionState,
  matrices: Float32Array,
  options?: WriteErosionMatricesOptions,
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
  const count = Math.min(state.activeShoalCount, state.shoalCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const cx = state.activeShoalCellX[i];
    const cz = state.activeShoalCellZ[i];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const idx = cz * grid.width + cx;
    const scale01 = state.shoalScale[idx];
    const terrainY = grid.heights[idx];
    if (!Number.isFinite(scale01) || scale01 <= 0.03 || !Number.isFinite(terrainY)) {
      continue;
    }

    if (sampleCellMaxNeighborDrop(grid, cx, cz) > 1.35) continue;

    const hSpread = deterministicCellHash01(cx, cz, 1601);
    const hAngle = deterministicCellHash01(cx, cz, 1879);
    const hOffX = (deterministicCellHash01(cx, cz, 2081) - 0.5) * cellSize * 0.34;
    const hOffZ = (deterministicCellHash01(cx, cz, 2267) - 0.5) * cellSize * 0.34;

    const worldX = cx * cellSize - halfSpanX + hOffX;
    const worldZ = cz * cellSize - halfSpanZ + hOffZ;
    const surfaceY = sampleBilinearTerrainHeight(grid, worldX, worldZ);

    const gentleRipple = reducedMotion ? 1 : 1 + Math.sin(t * 0.8 + hAngle * Math.PI * 2) * 0.012;
    const radiusXZ = cellSize * (0.44 + hSpread * 0.32) * scale01 * gentleRipple;
    const shoalHeight = cellSize * (0.12 + clamp01(state.depositedSediment[idx]) * 0.22) * scale01;

    _scratchPos.set(worldX, Math.max(0, surfaceY - 0.035), worldZ);
    _scratchEuler.set(0, hAngle * Math.PI * 2, 0);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(
      clampRange(radiusXZ, 0.05, cellSize * 1.25),
      clampRange(shoalHeight, 0.025, cellSize * 0.55),
      clampRange(radiusXZ * (0.72 + hSpread * 0.35), 0.05, cellSize * 1.25),
    );
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes tumbling silt & pebble erosion plume motes directly into a pre-allocated
 * InstancedMesh matrix buffer along active carving rapids and plunge pools.
 * Zero heap allocations.
 */
export function writeLivingErosionPlumeMatrices(
  state: LivingHydraulicErosionState,
  matrices: Float32Array,
  options?: WriteErosionMatricesOptions,
): number {
  if (!state || !(matrices instanceof Float32Array) || matrices.length < MATRIX_ELEMENT_COUNT) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activePlumeCount, state.plumeCapacity, maxSlots);
  if (count <= 0) return 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const jitterAmp = reducedMotion
    ? 0
    : clampRange(
        typeof options?.plumeJitterAmplitude === 'number' &&
          Number.isFinite(options.plumeJitterAmplitude)
          ? options.plumeJitterAmplitude
          : 0.24,
        0,
        0.65,
      );
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const px = state.plumeX[i];
    const py = state.plumeY[i];
    const pz = state.plumeZ[i];
    const intensity = clamp01(state.plumeIntensity01[i]);
    if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz) || intensity <= 0.08) {
      continue;
    }

    const phase = state.plumePhase[i];
    const cycle01 = reducedMotion ? 0.45 : ((t * 1.35 + phase) % 1 + 1) % 1;
    const arcY = Math.sin(cycle01 * Math.PI) * (0.28 + intensity * 0.36);
    const driftX = Math.cos(phase + t * 1.9) * jitterAmp * cycle01;
    const driftZ = Math.sin(phase * 1.3 + t * 1.7) * jitterAmp * cycle01;
    const fade = Math.sin(cycle01 * Math.PI);
    const scale = clampRange((0.055 + intensity * 0.085) * (0.45 + fade * 0.65), 0.02, 0.22);

    _scratchPos.set(px + driftX, py + arcY, pz + driftZ);
    _scratchEuler.set(phase + t * 2.1, phase * 1.4 + t * 1.6, phase * 0.7);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(scale, scale * 0.82, scale);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function sampleLivingHydraulicErosionSummary(
  state: LivingHydraulicErosionState | null,
): LivingHydraulicErosionSummary {
  if (!state || state.cellCount <= 0) {
    return {
      enabled: false,
      carvedCellCount: 0,
      depositedCellCount: 0,
      depositionCoveragePercent: 0,
      activeBoulderCount: 0,
      activeShoalCount: 0,
      activePlumeCount: 0,
      totalErodedVolume: 0,
      totalDepositedVolume: 0,
      maxCarvedDepth: 0,
      heightRevision: 0,
    };
  }

  const depositionPct = clampRange(
    Math.round((state.depositedCellCount / state.cellCount) * 100),
    0,
    100,
  );

  return {
    enabled: Boolean(state.enabled),
    carvedCellCount: Math.max(0, state.carvedCellCount | 0),
    depositedCellCount: Math.max(0, state.depositedCellCount | 0),
    depositionCoveragePercent: depositionPct,
    activeBoulderCount: Math.max(0, state.activeBoulderCount | 0),
    activeShoalCount: Math.max(0, state.activeShoalCount | 0),
    activePlumeCount: Math.max(0, state.activePlumeCount | 0),
    totalErodedVolume:
      Number.isFinite(state.totalErodedVolume) && state.totalErodedVolume > 0
        ? state.totalErodedVolume
        : 0,
    totalDepositedVolume:
      Number.isFinite(state.totalDepositedVolume) && state.totalDepositedVolume > 0
        ? state.totalDepositedVolume
        : 0,
    maxCarvedDepth:
      Number.isFinite(state.maxCarvedDepth) && state.maxCarvedDepth > 0 ? state.maxCarvedDepth : 0,
    heightRevision: Math.max(0, state.heightRevision | 0),
  };
}

export function createLivingHydraulicErosionSnapshot(
  state: LivingHydraulicErosionState | null,
): LivingHydraulicErosionSnapshot {
  if (!state || state.cellCount <= 0) {
    return {
      schemaVersion: LIVING_HYDRAULIC_EROSION_SCHEMA_VERSION,
      width: 0,
      height: 0,
      enabled: true,
      carvedDepthB64: '',
      depositedSedimentB64: '',
      totalErodedVolume: 0,
      totalDepositedVolume: 0,
    };
  }

  const carvedBytes = new Uint8Array(state.cellCount);
  const depositedBytes = new Uint8Array(state.cellCount);

  for (let i = 0; i < state.cellCount; i += 1) {
    carvedBytes[i] = Math.round(clamp01(state.carvedDepth[i] / DEFAULT_MAX_CARVE_DEPTH) * 255);
    depositedBytes[i] = Math.round(
      clamp01(state.depositedSediment[i] / DEFAULT_MAX_DEPOSIT_HEIGHT) * 255,
    );
  }

  return {
    schemaVersion: LIVING_HYDRAULIC_EROSION_SCHEMA_VERSION,
    width: state.width,
    height: state.height,
    enabled: Boolean(state.enabled),
    carvedDepthB64: encodeBytesToBase64(carvedBytes),
    depositedSedimentB64: encodeBytesToBase64(depositedBytes),
    totalErodedVolume:
      Number.isFinite(state.totalErodedVolume) && state.totalErodedVolume >= 0
        ? state.totalErodedVolume
        : 0,
    totalDepositedVolume:
      Number.isFinite(state.totalDepositedVolume) && state.totalDepositedVolume >= 0
        ? state.totalDepositedVolume
        : 0,
  };
}

export function restoreLivingHydraulicErosionSnapshot(
  state: LivingHydraulicErosionState | null,
  snapshot: unknown,
): boolean {
  if (!state || !snapshot || typeof snapshot !== 'object') {
    return false;
  }

  const raw = snapshot as Partial<LivingHydraulicErosionSnapshot>;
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

  if (typeof raw.carvedDepthB64 === 'string' && raw.carvedDepthB64.length > 0) {
    const decoded = decodeBase64ToBytes(raw.carvedDepthB64);
    if (!decoded || decoded.length !== state.cellCount) {
      return false;
    }
    let carvedCells = 0;
    let maxCarved = 0;
    for (let i = 0; i < state.cellCount; i += 1) {
      const depth = (decoded[i] / 255) * DEFAULT_MAX_CARVE_DEPTH;
      state.carvedDepth[i] = depth;
      state.boulderScale[i] = clamp01(depth / (DEFAULT_MAX_CARVE_DEPTH * 0.45));
      state.boulderVelocity[i] = 0;
      if (depth >= 0.025) {
        carvedCells += 1;
        if (depth > maxCarved) maxCarved = depth;
      }
    }
    state.carvedCellCount = carvedCells;
    state.maxCarvedDepth = maxCarved;
  }

  if (typeof raw.depositedSedimentB64 === 'string' && raw.depositedSedimentB64.length > 0) {
    const decoded = decodeBase64ToBytes(raw.depositedSedimentB64);
    if (!decoded || decoded.length !== state.cellCount) {
      return false;
    }
    let depositedCells = 0;
    for (let i = 0; i < state.cellCount; i += 1) {
      const dep = (decoded[i] / 255) * DEFAULT_MAX_DEPOSIT_HEIGHT;
      state.depositedSediment[i] = dep;
      state.shoalScale[i] = clamp01(dep / (DEFAULT_MAX_DEPOSIT_HEIGHT * 0.42));
      state.shoalVelocity[i] = 0;
      if (dep >= 0.02) depositedCells += 1;
    }
    state.depositedCellCount = depositedCells;
  }

  if (typeof raw.enabled === 'boolean') {
    state.enabled = raw.enabled;
  }
  state.totalErodedVolume =
    typeof raw.totalErodedVolume === 'number' &&
    Number.isFinite(raw.totalErodedVolume) &&
    raw.totalErodedVolume >= 0
      ? raw.totalErodedVolume
      : 0;
  state.totalDepositedVolume =
    typeof raw.totalDepositedVolume === 'number' &&
    Number.isFinite(raw.totalDepositedVolume) &&
    raw.totalDepositedVolume >= 0
      ? raw.totalDepositedVolume
      : 0;

  return true;
}

export function resetLivingHydraulicErosionState(
  state: LivingHydraulicErosionState | null,
): void {
  if (!state) return;
  state.carvedDepth.fill(0);
  state.depositedSediment.fill(0);
  state.suspendedSediment.fill(0);
  state.nextSuspendedSediment.fill(0);
  state.shearStress01.fill(0);
  state.boulderScale.fill(0);
  state.boulderVelocity.fill(0);
  state.shoalScale.fill(0);
  state.shoalVelocity.fill(0);
  state.activeBoulderCellX.fill(0);
  state.activeBoulderCellZ.fill(0);
  state.activeShoalCellX.fill(0);
  state.activeShoalCellZ.fill(0);
  state.plumeX.fill(0);
  state.plumeY.fill(0);
  state.plumeZ.fill(0);
  state.plumePhase.fill(0);
  state.plumeIntensity01.fill(0);
  state.activeBoulderCount = 0;
  state.activeShoalCount = 0;
  state.activePlumeCount = 0;
  state.carvedCellCount = 0;
  state.depositedCellCount = 0;
  state.totalErodedVolume = 0;
  state.totalDepositedVolume = 0;
  state.maxCarvedDepth = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;
}

export function disposeLivingHydraulicErosionState(
  state: LivingHydraulicErosionState | null,
): void {
  resetLivingHydraulicErosionState(state);
}

export function disposeLivingHydraulicErosionResources(
  ...resources: Array<{ dispose?: () => void } | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}
