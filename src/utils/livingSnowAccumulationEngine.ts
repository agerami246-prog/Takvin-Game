import * as THREE from 'three';
import {
  DEFAULT_ROCK_SLOPE_THRESHOLD,
  LivingTerrainGrid,
} from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';
import type { LivingAtmosphereState } from './livingAtmosphereLightingEngine';
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
} from './livingTerrainStorageEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_SNOW_ACCUMULATION_SCHEMA_VERSION = 2 as const;

export const MAX_LIVING_SNOWDRIFTS = 96;
export const MAX_LIVING_FROST_CRYSTALS = 48;
export const MAX_SNOW_DELTA_SEC = 0.25;

export const DEFAULT_SNOW_ACCUMULATION_RATE = 0.24;
export const DEFAULT_SNOW_MELT_RATE = 0.18;
export const DEFAULT_ALPINE_SNOW_LINE_RATIO = 0.72;
export const DEFAULT_SNOW_MAX_SLOPE = 0.78;
export const DEFAULT_SNOWMELT_MOISTURE_FACTOR = 0.95;
export const DEFAULT_SNOWMELT_WATER_FACTOR = 0.14;
export const DEFAULT_SNOW_DRIFT_THRESHOLD = 0.18;
export const DEFAULT_FROST_CRYSTAL_THRESHOLD = 0.34;
export const DEFAULT_SNOW_SPRING_STIFFNESS = 20;
export const DEFAULT_SNOW_SPRING_DAMPING = 6.5;

export interface LivingSnowAccumulationState {
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly driftCapacity: number;
  readonly crystalCapacity: number;

  snowDepth: Float32Array;
  frostIntensity: Float32Array;
  driftScale: Float32Array;
  driftVelocity: Float32Array;

  activeDriftCellX: Int32Array;
  activeDriftCellZ: Int32Array;
  activeDriftCount: number;

  activeCrystalCellX: Int32Array;
  activeCrystalCellZ: Int32Array;
  activeCrystalCount: number;

  snowCoveredCellCount: number;
  frostCellCount: number;
  averageSnowDepth01: number;
  lastMeltRunoffVolume: number;
  totalMeltRunoffVolume: number;
  manualSnowBias: number;
  elapsedSimTime: number;
  tick: number;
}

export interface StepLivingSnowAccumulationOptions {
  flow?: LivingWaterFlowState | null;
  moisture?: LivingSoilMoistureState | null;
  accumulationRate?: number;
  meltRate?: number;
  alpineSnowLineRatio?: number;
  maxSnowSlope?: number;
  meltMoistureFactor?: number;
  meltWaterFactor?: number;
  driftThreshold?: number;
  frostThreshold?: number;
  springStiffness?: number;
  springDamping?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
}

export interface WriteSnowMatricesOptions {
  prefersReducedMotion?: boolean;
  shimmerAmplitude?: number;
}

export interface ApplySnowpackToTerrainColorsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  snow: LivingSnowAccumulationState;
  snowRgb?: readonly [number, number, number];
  frostRgb?: readonly [number, number, number];
}

export interface LivingSnowAccumulationSummary {
  snowCoveragePercent: number;
  averageSnowDepth01: number;
  snowCoveredCellCount: number;
  frostCellCount: number;
  activeDriftCount: number;
  activeCrystalCount: number;
  isMelting: boolean;
  lastMeltRunoffVolume: number;
  totalMeltRunoffVolume: number;
}

export interface LivingSnowAccumulationSnapshot {
  schemaVersion: 2;
  width: number;
  height: number;
  snowDepthB64: string;
  manualSnowBias: number;
  totalMeltRunoffVolume: number;
}

const DEFAULT_SNOW_SURFACE_RGB: readonly [number, number, number] = [0.92, 0.96, 0.99];
const DEFAULT_FROST_GLAZE_RGB: readonly [number, number, number] = [0.72, 0.88, 0.97];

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

function deterministicCellHash01(x: number, z: number, salt: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return (h & 0x00ffffff) / 0x01000000;
}

function isNaturalDriftSite(x: number, z: number): boolean {
  // Deterministic 2x2 blue-noise spacing so snowdrifts sculpt terraces organically
  const blockX = x >> 1;
  const blockZ = z >> 1;
  const pick = Math.floor(deterministicCellHash01(blockX, blockZ, 709) * 4);
  const localX = x & 1;
  const localZ = z & 1;
  return localZ * 2 + localX === pick;
}

function isNaturalCrystalSite(x: number, z: number): boolean {
  const blockX = x >> 1;
  const blockZ = z >> 1;
  const pick = Math.floor(deterministicCellHash01(blockX, blockZ, 1301) * 4);
  const localX = x & 1;
  const localZ = z & 1;
  return localZ * 2 + localX === pick;
}

function resolveHeightSpan(grid: LivingTerrainGrid): { minH: number; spanH: number } {
  const rawMin = Number.isFinite(grid.minHeight) ? grid.minHeight : 0;
  const rawMax = Number.isFinite(grid.maxHeight) ? grid.maxHeight : 12;
  const minH = Math.min(rawMin, rawMax);
  const maxH = Math.max(rawMin, rawMax);
  const spanH = Math.max(0.5, maxH - minH);
  return { minH, spanH };
}

function resolveSafeCellSize(grid: LivingTerrainGrid): number {
  return typeof grid.cellSize === 'number' && Number.isFinite(grid.cellSize) && grid.cellSize > 0
    ? grid.cellSize
    : 1.15;
}

function computeCellSlopeRetention01(slope: number, maxSlope: number): number {
  const safeSlope = Number.isFinite(slope) && slope > 0 ? slope : 0;
  if (safeSlope >= maxSlope) return 0;
  const ratio = clamp01(safeSlope / Math.max(0.05, maxSlope));
  // Smooth shedding curve: flat plateaus retain 100%, steep cliffs shed cleanly
  const inv = 1 - ratio;
  return inv * inv * (3 - 2 * inv);
}

export function createLivingSnowAccumulationState(
  grid: LivingTerrainGrid,
  options?: { seedAlpineCaps?: boolean },
): LivingSnowAccumulationState {
  const width = Math.max(2, Math.floor(Number.isFinite(grid?.width) ? grid.width : 16));
  const height = Math.max(2, Math.floor(Number.isFinite(grid?.height) ? grid.height : 16));
  const cellCount = width * height;

  const state: LivingSnowAccumulationState = {
    width,
    height,
    cellCount,
    driftCapacity: MAX_LIVING_SNOWDRIFTS,
    crystalCapacity: MAX_LIVING_FROST_CRYSTALS,

    snowDepth: new Float32Array(cellCount),
    frostIntensity: new Float32Array(cellCount),
    driftScale: new Float32Array(cellCount),
    driftVelocity: new Float32Array(cellCount),

    activeDriftCellX: new Int32Array(MAX_LIVING_SNOWDRIFTS),
    activeDriftCellZ: new Int32Array(MAX_LIVING_SNOWDRIFTS),
    activeDriftCount: 0,

    activeCrystalCellX: new Int32Array(MAX_LIVING_FROST_CRYSTALS),
    activeCrystalCellZ: new Int32Array(MAX_LIVING_FROST_CRYSTALS),
    activeCrystalCount: 0,

    snowCoveredCellCount: 0,
    frostCellCount: 0,
    averageSnowDepth01: 0,
    lastMeltRunoffVolume: 0,
    totalMeltRunoffVolume: 0,
    manualSnowBias: 0,
    elapsedSimTime: 0,
    tick: 0,
  };

  if (options?.seedAlpineCaps && grid && grid.heights && grid.heights.length >= cellCount) {
    const { minH, spanH } = resolveHeightSpan(grid);
    for (let i = 0; i < cellCount; i += 1) {
      const h = Number.isFinite(grid.heights[i]) ? grid.heights[i] : minH;
      const elevation01 = clamp01((h - minH) / spanH);
      const slope = grid.slopes && i < grid.slopes.length ? grid.slopes[i] : 0;
      const retention = computeCellSlopeRetention01(slope, DEFAULT_SNOW_MAX_SLOPE);
      if (elevation01 >= DEFAULT_ALPINE_SNOW_LINE_RATIO && retention > 0.25) {
        const cap = clamp01(
          ((elevation01 - DEFAULT_ALPINE_SNOW_LINE_RATIO) / (1 - DEFAULT_ALPINE_SNOW_LINE_RATIO)) *
            0.75 *
            retention,
        );
        state.snowDepth[i] = cap;
        state.driftScale[i] = cap;
        state.frostIntensity[i] = clamp01(cap * 0.85);
      }
    }
  }

  return state;
}

/**
 * Deterministically applies an immediate winter snowfall blanket across the terrain,
 * respecting slope shedding (cliffs stay rocky) and open water exclusion (water forms frost rims).
 */
export function applySnowfallBurst(
  grid: LivingTerrainGrid,
  state: LivingSnowAccumulationState | null,
  intensity01 = 0.82,
  flow?: LivingWaterFlowState | null,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  const strength = clamp01(intensity01);
  if (strength <= 0) return false;

  const { minH, spanH } = resolveHeightSpan(grid);
  const waterArr =
    flow && flow.width === grid.width && flow.height === grid.height ? flow.waterDepth : null;

  for (let i = 0; i < state.cellCount; i += 1) {
    const h = Number.isFinite(grid.heights[i]) ? grid.heights[i] : minH;
    const elevation01 = clamp01((h - minH) / spanH);
    const slope = grid.slopes && i < grid.slopes.length ? grid.slopes[i] : 0;
    const retention = computeCellSlopeRetention01(slope, DEFAULT_SNOW_MAX_SLOPE);
    const waterDepth = waterArr && Number.isFinite(waterArr[i]) ? waterArr[i] : 0;

    if (waterDepth > 0.04) {
      // Rivers/pools resist deep burial and gain crisp shoreline frost instead
      state.snowDepth[i] = Math.min(state.snowDepth[i], 0.08);
      state.frostIntensity[i] = Math.max(state.frostIntensity[i], clamp01(strength * 0.82));
      continue;
    }

    const elevationWeight = 0.45 + elevation01 * 0.55;
    const targetDepth = clamp01(strength * elevationWeight * retention);
    if (targetDepth > state.snowDepth[i]) {
      state.snowDepth[i] = targetDepth;
    }
    const targetFrost = clamp01(
      (slope >= DEFAULT_ROCK_SLOPE_THRESHOLD ? 0.65 : 0.4) * strength * (0.35 + elevation01 * 0.65),
    );
    if (targetFrost > state.frostIntensity[i]) {
      state.frostIntensity[i] = targetFrost;
    }
  }

  state.manualSnowBias = clampRange(state.manualSnowBias + 0.15, -1, 1);
  return true;
}

/**
 * Triggers a warm spring thaw pulse that accelerates snowmelt and clears frost buildup.
 */
export function triggerWarmThawBurst(
  state: LivingSnowAccumulationState | null,
  intensity01 = 0.55,
  options?: {
    moisture?: LivingSoilMoistureState | null;
    flow?: LivingWaterFlowState | null;
  },
): number {
  if (!state) return 0;
  const strength = clamp01(intensity01);
  if (strength <= 0) return 0;

  const moistureArr =
    options?.moisture &&
    options.moisture.width === state.width &&
    options.moisture.height === state.height
      ? options.moisture.moisture
      : null;
  const waterArr =
    options?.flow &&
    options.flow.width === state.width &&
    options.flow.height === state.height
      ? options.flow.waterDepth
      : null;

  let meltedTotal = 0;
  for (let i = 0; i < state.cellCount; i += 1) {
    const prev = clamp01(state.snowDepth[i]);
    if (prev <= 0.001) {
      state.frostIntensity[i] = clamp01(state.frostIntensity[i] * (1 - strength * 0.8));
      continue;
    }
    const melted = prev * strength;
    state.snowDepth[i] = clamp01(prev - melted);
    state.frostIntensity[i] = clamp01(state.frostIntensity[i] * (1 - strength * 0.75));
    meltedTotal += melted;

    if (moistureArr) {
      moistureArr[i] = clamp01(
        (Number.isFinite(moistureArr[i]) ? moistureArr[i] : 0) +
          melted * DEFAULT_SNOWMELT_MOISTURE_FACTOR,
      );
    }
    if (waterArr) {
      const curW = Number.isFinite(waterArr[i]) ? waterArr[i] : 0;
      waterArr[i] = clampRange(curW + melted * DEFAULT_SNOWMELT_WATER_FACTOR, 0, 1000);
    }
  }

  state.lastMeltRunoffVolume = meltedTotal;
  state.totalMeltRunoffVolume += meltedTotal;
  state.manualSnowBias = clampRange(-0.25, -1, 1);
  return meltedTotal;
}

/**
 * Advances snowpack accumulation, cliff slope shedding, frost crystal rim formation,
 * spring-driven snowdrift scaling, and snowmelt hydrology coupling completely in-place
 * with zero heap allocations.
 */
export function stepLivingSnowAccumulation(
  grid: LivingTerrainGrid,
  atmosphere: LivingAtmosphereState,
  state: LivingSnowAccumulationState,
  deltaSec: number,
  options?: StepLivingSnowAccumulationOptions,
): boolean {
  if (
    !grid ||
    !atmosphere ||
    !state ||
    !Number.isFinite(deltaSec) ||
    deltaSec <= 0 ||
    grid.width !== state.width ||
    grid.height !== state.height ||
    grid.heights.length < state.cellCount
  ) {
    return false;
  }

  const maxDt = sanitizePositive(options?.maxDeltaSec, MAX_SNOW_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDt);
  const accumRate = sanitizePositive(options?.accumulationRate, DEFAULT_SNOW_ACCUMULATION_RATE, 10);
  const meltRate = sanitizePositive(options?.meltRate, DEFAULT_SNOW_MELT_RATE, 10);
  const alpineRatio = clampRange(
    typeof options?.alpineSnowLineRatio === 'number' && Number.isFinite(options.alpineSnowLineRatio)
      ? options.alpineSnowLineRatio
      : DEFAULT_ALPINE_SNOW_LINE_RATIO,
    0.2,
    0.98,
  );
  const maxSnowSlope = sanitizePositive(options?.maxSnowSlope, DEFAULT_SNOW_MAX_SLOPE, 4);
  const meltMoistureFactor = sanitizeNonNegative(
    options?.meltMoistureFactor,
    DEFAULT_SNOWMELT_MOISTURE_FACTOR,
    4,
  );
  const meltWaterFactor = sanitizeNonNegative(
    options?.meltWaterFactor,
    DEFAULT_SNOWMELT_WATER_FACTOR,
    2,
  );
  const driftThreshold = clampRange(
    typeof options?.driftThreshold === 'number' && Number.isFinite(options.driftThreshold)
      ? options.driftThreshold
      : DEFAULT_SNOW_DRIFT_THRESHOLD,
    0.05,
    0.85,
  );
  const frostThreshold = clampRange(
    typeof options?.frostThreshold === 'number' && Number.isFinite(options.frostThreshold)
      ? options.frostThreshold
      : DEFAULT_FROST_CRYSTAL_THRESHOLD,
    0.08,
    0.9,
  );
  const stiffness = sanitizePositive(options?.springStiffness, DEFAULT_SNOW_SPRING_STIFFNESS, 120);
  const damping = sanitizePositive(options?.springDamping, DEFAULT_SNOW_SPRING_DAMPING, 60);
  const reducedMotion = Boolean(options?.prefersReducedMotion);

  const flow = options?.flow;
  const waterArr =
    flow && flow.width === grid.width && flow.height === grid.height ? flow.waterDepth : null;
  const moisture = options?.moisture;
  const moistureArr =
    moisture && moisture.width === grid.width && moisture.height === grid.height
      ? moisture.moisture
      : null;

  const snowIntensity01 = clamp01(atmosphere.snowIntensity01);
  // Warmth rises during sunlit golden_day and falls to 0 during snowy_night
  const warmth01 = clamp01(
    (1 - snowIntensity01) * (0.45 + clamp01(atmosphere.keyLightIntensity / 2.6) * 0.55),
  );
  // Gently decay manual climate bias back toward 0
  state.manualSnowBias *= Math.exp(-0.35 * dt);

  const { minH, spanH } = resolveHeightSpan(grid);
  const width = state.width;
  const height = state.height;

  state.elapsedSimTime += reducedMotion ? dt * 0.15 : dt;
  state.tick += 1;

  let snowSum = 0;
  let snowCoveredCount = 0;
  let frostCellCount = 0;
  let meltRunoffThisStep = 0;
  let driftCount = 0;
  let crystalCount = 0;

  for (let z = 0; z < height; z += 1) {
    const rowOffset = z * width;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      const rawH = grid.heights[idx];
      const cellH = Number.isFinite(rawH) ? rawH : minH;
      const elevation01 = clamp01((cellH - minH) / spanH);

      const rawSlope = grid.slopes && idx < grid.slopes.length ? grid.slopes[idx] : 0;
      const slope = Number.isFinite(rawSlope) && rawSlope > 0 ? rawSlope : 0;
      const slopeRetention = computeCellSlopeRetention01(slope, maxSnowSlope);

      const waterDepth = waterArr && Number.isFinite(waterArr[idx]) ? Math.max(0, waterArr[idx]) : 0;
      const isDeepWater = waterDepth > 0.045;
      const isShorelineWater = waterDepth > 0.008 && waterDepth <= 0.12;

      const prevSnow = clamp01(state.snowDepth[idx]);
      const prevFrost = clamp01(state.frostIntensity[idx]);

      // High alpine terraces above snow-line accumulate faster and resist warm daytime melt
      const alpineExcess =
        elevation01 > alpineRatio
          ? (elevation01 - alpineRatio) / Math.max(0.05, 1 - alpineRatio)
          : 0;

      const coldDrive = clamp01(
        snowIntensity01 * (0.55 + elevation01 * 0.55) + alpineExcess * 0.22 + Math.max(0, state.manualSnowBias) * 0.35,
      );
      const meltDrive = clamp01(
        warmth01 * (1 - alpineExcess * 0.82) * (1.1 - elevation01 * 0.35) +
          Math.max(0, -state.manualSnowBias) * 0.5,
      );

      let nextSnow = prevSnow;
      if (isDeepWater) {
        // Open rivers/pools dissolve snow rapidly into water
        nextSnow = clamp01(prevSnow - meltRate * 2.2 * dt);
      } else {
        const gain = coldDrive * slopeRetention * accumRate * dt;
        const loss = meltDrive * meltRate * dt;
        const maxCellCap = clamp01(slopeRetention * (0.45 + elevation01 * 0.55));
        nextSnow = clamp01(prevSnow + gain - loss);
        if (nextSnow > maxCellCap && gain > loss) {
          // Soft cap proportional to slope retention
          nextSnow = Math.max(prevSnow, maxCellCap);
        }
      }

      const meltedAmount = prevSnow > nextSnow ? prevSnow - nextSnow : 0;
      if (meltedAmount > 0.0001) {
        meltRunoffThisStep += meltedAmount;
        if (moistureArr) {
          const curMoist = Number.isFinite(moistureArr[idx]) ? moistureArr[idx] : 0;
          moistureArr[idx] = clamp01(curMoist + meltedAmount * meltMoistureFactor);
        }
        if (waterArr && !isDeepWater) {
          const curWater = Number.isFinite(waterArr[idx]) ? waterArr[idx] : 0;
          waterArr[idx] = clampRange(curWater + meltedAmount * meltWaterFactor, 0, 1000);
        }
      }

      state.snowDepth[idx] = nextSnow;

      // Frost crystal glaze forms along cold high peaks, cliff lips, and chilly water shorelines
      const isColdCliff = slope >= DEFAULT_ROCK_SLOPE_THRESHOLD && elevation01 >= 0.4;
      const targetFrost = clamp01(
        snowIntensity01 * (isShorelineWater ? 0.92 : isColdCliff ? 0.78 : elevation01 * 0.65) +
          alpineExcess * 0.55 +
          nextSnow * 0.38 -
          warmth01 * (1 - alpineExcess * 0.7) * 0.55,
      );
      const frostAlpha = clamp01(1 - Math.exp(-2.4 * dt));
      const nextFrost = clamp01(prevFrost + (targetFrost - prevFrost) * frostAlpha);
      state.frostIntensity[idx] = nextFrost;

      // Tactile spring pop-in / melt-out scale for snowdrift mounds
      const targetDrift =
        nextSnow >= driftThreshold && !isDeepWater && slopeRetention > 0.25
          ? clamp01((nextSnow - driftThreshold) / Math.max(0.1, 1 - driftThreshold))
          : 0;

      if (reducedMotion) {
        const calmAlpha = clamp01(1 - Math.exp(-6.0 * dt));
        state.driftScale[idx] = clamp01(
          state.driftScale[idx] + (targetDrift - state.driftScale[idx]) * calmAlpha,
        );
        state.driftVelocity[idx] = 0;
      } else {
        const curScale = Number.isFinite(state.driftScale[idx]) ? state.driftScale[idx] : 0;
        const curVel = Number.isFinite(state.driftVelocity[idx]) ? state.driftVelocity[idx] : 0;
        const accel = (targetDrift - curScale) * stiffness - curVel * damping;
        const nextVel = curVel + accel * dt;
        const nextScale = clampRange(curScale + nextVel * dt, 0, 1.18);
        state.driftScale[idx] = nextScale;
        state.driftVelocity[idx] = nextScale <= 0.001 && targetDrift <= 0.001 ? 0 : nextVel;
      }

      snowSum += nextSnow;
      if (nextSnow >= 0.12) {
        snowCoveredCount += 1;
      }
      if (nextFrost >= frostThreshold) {
        frostCellCount += 1;
      }

      // Pack active snowdrift mounds (organic blue-noise cell selection)
      if (
        driftCount < state.driftCapacity &&
        state.driftScale[idx] > 0.05 &&
        isNaturalDriftSite(x, z)
      ) {
        state.activeDriftCellX[driftCount] = x;
        state.activeDriftCellZ[driftCount] = z;
        driftCount += 1;
      }

      // Pack crystalline frost spires along cold rims, high plateaus, and chilled shorelines
      if (
        crystalCount < state.crystalCapacity &&
        nextFrost >= frostThreshold &&
        (isShorelineWater || isColdCliff || alpineExcess > 0.15) &&
        isNaturalCrystalSite(x, z)
      ) {
        state.activeCrystalCellX[crystalCount] = x;
        state.activeCrystalCellZ[crystalCount] = z;
        crystalCount += 1;
      }
    }
  }

  state.snowCoveredCellCount = snowCoveredCount;
  state.frostCellCount = frostCellCount;
  state.averageSnowDepth01 = state.cellCount > 0 ? clamp01(snowSum / state.cellCount) : 0;
  state.lastMeltRunoffVolume = meltRunoffThisStep;
  state.totalMeltRunoffVolume += meltRunoffThisStep;
  state.activeDriftCount = driftCount;
  state.activeCrystalCount = crystalCount;

  return true;
}

/**
 * Zero-allocation in-place terrain vertex color snow & frost overlay pass.
 * Runs right after `syncTerrainNormalsAndColors` without mutating `grid.soilTypes`,
 * preserving `schemaVersion: 2` terrain saves cleanly.
 */
export function applySnowpackToTerrainColors(
  params: ApplySnowpackToTerrainColorsParams,
): number {
  const geometry = params?.geometry;
  const grid = params?.grid;
  const snow = params?.snow;
  if (!geometry || !grid || !snow || grid.width !== snow.width || grid.height !== snow.height) {
    return 0;
  }

  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr || !(colorAttr.array instanceof Float32Array)) {
    return 0;
  }

  const colorArray = colorAttr.array;
  const cellCount = snow.cellCount;
  if (colorArray.length < cellCount * 3) {
    return 0;
  }

  const snowRgb = params.snowRgb ?? DEFAULT_SNOW_SURFACE_RGB;
  const frostRgb = params.frostRgb ?? DEFAULT_FROST_GLAZE_RGB;
  const snowDepth = snow.snowDepth;
  const frostIntensity = snow.frostIntensity;

  let tintedCount = 0;
  for (let i = 0; i < cellCount; i += 1) {
    const depth = clamp01(snowDepth[i]);
    const frost = clamp01(frostIntensity[i]);
    if (depth <= 0.01 && frost <= 0.04) {
      continue;
    }

    const offset = i * 3;
    let r = colorArray[offset];
    let g = colorArray[offset + 1];
    let b = colorArray[offset + 2];

    if (frost > 0.04) {
      const frostBlend = clamp01(frost * 0.38);
      r = r + (frostRgb[0] - r) * frostBlend;
      g = g + (frostRgb[1] - g) * frostBlend;
      b = b + (frostRgb[2] - b) * frostBlend;
    }

    if (depth > 0.01) {
      // Smooth non-linear snow blanket curve so light dustings reveal soil beneath
      const snowBlend = clamp01(Math.pow(depth, 0.78) * 0.94);
      r = r + (snowRgb[0] - r) * snowBlend;
      g = g + (snowRgb[1] - g) * snowBlend;
      b = b + (snowRgb[2] - b) * snowBlend;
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

// Reusable pre-allocated Three.js math helpers (zero GC inside render loop)
const _scratchPos = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchEuler = new THREE.Euler();
const _scratchScale = new THREE.Vector3();
const _scratchMat = new THREE.Matrix4();

/**
 * Writes low-poly snowdrift mound transforms directly into a pre-allocated InstancedMesh
 * matrix buffer. Zero heap allocations.
 */
export function writeLivingSnowdriftMatrices(
  grid: LivingTerrainGrid,
  state: LivingSnowAccumulationState,
  matrices: Float32Array,
  options?: WriteSnowMatricesOptions,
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
  const count = Math.min(state.activeDriftCount, state.driftCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const cx = state.activeDriftCellX[i];
    const cz = state.activeDriftCellZ[i];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const idx = cz * grid.width + cx;
    const scale01 = state.driftScale[idx];
    const terrainY = grid.heights[idx];
    if (!Number.isFinite(scale01) || scale01 <= 0.03 || !Number.isFinite(terrainY)) {
      continue;
    }

    const hJitter = deterministicCellHash01(cx, cz, 401);
    const hAngle = deterministicCellHash01(cx, cz, 613);
    const hOffX = (deterministicCellHash01(cx, cz, 823) - 0.5) * cellSize * 0.36;
    const hOffZ = (deterministicCellHash01(cx, cz, 977) - 0.5) * cellSize * 0.36;

    const worldX = cx * cellSize - halfSpanX + hOffX;
    const worldZ = cz * cellSize - halfSpanZ + hOffZ;

    const breath = reducedMotion ? 1 : 1 + Math.sin(t * 0.6 + hAngle * Math.PI * 2) * 0.015;
    const radiusXZ = cellSize * (0.48 + hJitter * 0.34) * scale01 * breath;
    const moundHeight = cellSize * (0.2 + state.snowDepth[idx] * 0.24) * scale01;

    _scratchPos.set(worldX, terrainY - 0.03, worldZ);
    _scratchEuler.set(0, hAngle * Math.PI * 2, 0);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(
      clampRange(radiusXZ, 0.05, cellSize * 1.4),
      clampRange(moundHeight, 0.03, cellSize * 0.8),
      clampRange(radiusXZ * (0.82 + hAngle * 0.3), 0.05, cellSize * 1.4),
    );
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes crystalline frost spire transforms directly into a pre-allocated InstancedMesh
 * matrix buffer along cold ridges and chilled shorelines. Zero heap allocations.
 */
export function writeLivingFrostCrystalMatrices(
  grid: LivingTerrainGrid,
  state: LivingSnowAccumulationState,
  matrices: Float32Array,
  options?: WriteSnowMatricesOptions,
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
  const count = Math.min(state.activeCrystalCount, state.crystalCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const shimmerAmp = reducedMotion
    ? 0
    : clampRange(
        typeof options?.shimmerAmplitude === 'number' && Number.isFinite(options.shimmerAmplitude)
          ? options.shimmerAmplitude
          : 0.06,
        0,
        0.2,
      );
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const cx = state.activeCrystalCellX[i];
    const cz = state.activeCrystalCellZ[i];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const idx = cz * grid.width + cx;
    const frost = clamp01(state.frostIntensity[idx]);
    const terrainY = grid.heights[idx];
    if (frost <= 0.08 || !Number.isFinite(terrainY)) continue;

    const hScale = deterministicCellHash01(cx, cz, 1511);
    const hAngle = deterministicCellHash01(cx, cz, 1733);
    const hTilt = (deterministicCellHash01(cx, cz, 1997) - 0.5) * 0.24;
    const hOffX = (deterministicCellHash01(cx, cz, 2111) - 0.5) * cellSize * 0.42;
    const hOffZ = (deterministicCellHash01(cx, cz, 2333) - 0.5) * cellSize * 0.42;

    const worldX = cx * cellSize - halfSpanX + hOffX;
    const worldZ = cz * cellSize - halfSpanZ + hOffZ;

    const shimmer = 1 + Math.sin(t * 2.2 + hAngle * Math.PI * 2) * shimmerAmp;
    const baseScale = cellSize * (0.16 + hScale * 0.16) * (0.45 + frost * 0.75) * shimmer;

    _scratchPos.set(worldX, terrainY - 0.02, worldZ);
    _scratchEuler.set(hTilt, hAngle * Math.PI * 2, -hTilt * 0.65);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(
      clampRange(baseScale * 0.85, 0.04, cellSize * 0.65),
      clampRange(baseScale * 1.45, 0.06, cellSize * 1.15),
      clampRange(baseScale * 0.85, 0.04, cellSize * 0.65),
    );
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function sampleLivingSnowAccumulationSummary(
  state: LivingSnowAccumulationState | null,
): LivingSnowAccumulationSummary {
  if (!state || state.cellCount <= 0) {
    return {
      snowCoveragePercent: 0,
      averageSnowDepth01: 0,
      snowCoveredCellCount: 0,
      frostCellCount: 0,
      activeDriftCount: 0,
      activeCrystalCount: 0,
      isMelting: false,
      lastMeltRunoffVolume: 0,
      totalMeltRunoffVolume: 0,
    };
  }

  const coveragePct = clampRange(
    Math.round((state.snowCoveredCellCount / state.cellCount) * 100),
    0,
    100,
  );
  const lastMelt =
    Number.isFinite(state.lastMeltRunoffVolume) && state.lastMeltRunoffVolume > 0
      ? state.lastMeltRunoffVolume
      : 0;
  const totalMelt =
    Number.isFinite(state.totalMeltRunoffVolume) && state.totalMeltRunoffVolume > 0
      ? state.totalMeltRunoffVolume
      : 0;

  return {
    snowCoveragePercent: coveragePct,
    averageSnowDepth01: clamp01(state.averageSnowDepth01),
    snowCoveredCellCount: Math.max(0, state.snowCoveredCellCount | 0),
    frostCellCount: Math.max(0, state.frostCellCount | 0),
    activeDriftCount: Math.max(0, state.activeDriftCount | 0),
    activeCrystalCount: Math.max(0, state.activeCrystalCount | 0),
    isMelting: lastMelt > 0.002,
    lastMeltRunoffVolume: lastMelt,
    totalMeltRunoffVolume: totalMelt,
  };
}

export function createLivingSnowAccumulationSnapshot(
  state: LivingSnowAccumulationState | null,
): LivingSnowAccumulationSnapshot {
  if (!state || state.cellCount <= 0) {
    return {
      schemaVersion: LIVING_SNOW_ACCUMULATION_SCHEMA_VERSION,
      width: 0,
      height: 0,
      snowDepthB64: '',
      manualSnowBias: 0,
      totalMeltRunoffVolume: 0,
    };
  }

  const quantized = new Uint8Array(state.cellCount);
  for (let i = 0; i < state.cellCount; i += 1) {
    quantized[i] = Math.round(clamp01(state.snowDepth[i]) * 255);
  }

  return {
    schemaVersion: LIVING_SNOW_ACCUMULATION_SCHEMA_VERSION,
    width: state.width,
    height: state.height,
    snowDepthB64: encodeBytesToBase64(quantized),
    manualSnowBias: clampRange(state.manualSnowBias, -1, 1),
    totalMeltRunoffVolume:
      Number.isFinite(state.totalMeltRunoffVolume) && state.totalMeltRunoffVolume >= 0
        ? state.totalMeltRunoffVolume
        : 0,
  };
}

export function restoreLivingSnowAccumulationSnapshot(
  state: LivingSnowAccumulationState | null,
  snapshot: unknown,
): boolean {
  if (!state || !snapshot || typeof snapshot !== 'object') {
    return false;
  }

  const raw = snapshot as Partial<LivingSnowAccumulationSnapshot>;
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

  if (typeof raw.snowDepthB64 === 'string' && raw.snowDepthB64.length > 0) {
    const decoded = decodeBase64ToBytes(raw.snowDepthB64);
    if (!decoded || decoded.length !== state.cellCount) {
      return false;
    }
    let snowSum = 0;
    let covered = 0;
    for (let i = 0; i < state.cellCount; i += 1) {
      const depth = decoded[i] / 255;
      state.snowDepth[i] = depth;
      state.driftScale[i] = depth;
      state.driftVelocity[i] = 0;
      state.frostIntensity[i] = clamp01(depth * 0.75);
      snowSum += depth;
      if (depth >= 0.12) covered += 1;
    }
    state.snowCoveredCellCount = covered;
    state.averageSnowDepth01 = state.cellCount > 0 ? snowSum / state.cellCount : 0;
  }

  state.manualSnowBias =
    typeof raw.manualSnowBias === 'number' && Number.isFinite(raw.manualSnowBias)
      ? clampRange(raw.manualSnowBias, -1, 1)
      : 0;
  state.totalMeltRunoffVolume =
    typeof raw.totalMeltRunoffVolume === 'number' &&
    Number.isFinite(raw.totalMeltRunoffVolume) &&
    raw.totalMeltRunoffVolume >= 0
      ? raw.totalMeltRunoffVolume
      : 0;

  return true;
}

export function resetLivingSnowAccumulationState(
  state: LivingSnowAccumulationState | null,
): void {
  if (!state) return;
  state.snowDepth.fill(0);
  state.frostIntensity.fill(0);
  state.driftScale.fill(0);
  state.driftVelocity.fill(0);
  state.activeDriftCellX.fill(0);
  state.activeDriftCellZ.fill(0);
  state.activeCrystalCellX.fill(0);
  state.activeCrystalCellZ.fill(0);
  state.activeDriftCount = 0;
  state.activeCrystalCount = 0;
  state.snowCoveredCellCount = 0;
  state.frostCellCount = 0;
  state.averageSnowDepth01 = 0;
  state.lastMeltRunoffVolume = 0;
  state.totalMeltRunoffVolume = 0;
  state.manualSnowBias = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;
}

export function disposeLivingSnowAccumulationState(
  state: LivingSnowAccumulationState | null,
): void {
  resetLivingSnowAccumulationState(state);
}

export function disposeLivingSnowAccumulationResources(
  ...resources: Array<{ dispose?: () => void } | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}
