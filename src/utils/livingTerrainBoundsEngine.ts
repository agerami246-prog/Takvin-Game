import {
  DEFAULT_MAX_TERRAIN_HEIGHT,
  DEFAULT_MIN_TERRAIN_HEIGHT,
  DEFAULT_ROCK_SLOPE_THRESHOLD,
  LivingTerrainGrid,
  TERRAIN_SOIL_TYPE,
} from './livingTerrainGridEngine';
import { TerrainDirtyBounds } from './livingTerrainMeshEngine';

export interface TerrainBoundsConfig {
  minHeight?: number;
  maxHeight?: number;
  rimWidthCells?: number;
  rimTargetHeight?: number;
  coastSandHeight?: number;
  enforceRimTaper?: boolean;
}

export interface TerrainBoundsApplyResult {
  clampedCellCount: number;
  rimAdjustedCellCount: number;
  coastCellCount: number;
  minHeightObserved: number;
  maxHeightObserved: number;
}

export interface TerrainMeshSafetyAudit {
  isSafe: boolean;
  nonFiniteCount: number;
  outOfRangeCount: number;
  rimTearCount: number;
}

export const DEFAULT_TERRAIN_BOUNDS_CONFIG: Required<TerrainBoundsConfig> = {
  minHeight: DEFAULT_MIN_TERRAIN_HEIGHT,
  maxHeight: DEFAULT_MAX_TERRAIN_HEIGHT,
  rimWidthCells: 2,
  rimTargetHeight: 0,
  coastSandHeight: 0.45,
  enforceRimTaper: true,
};

const RIM_TEAR_EPSILON = 1e-4;

function clampGridCoord(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Finite-guarded height clamp.
 * Safely swaps inverted bounds and falls back to the resolved minHeight on NaN/Infinity.
 */
export function clampTerrainHeightValue(
  value: number,
  minHeight: number,
  maxHeight: number,
): number {
  const safeA =
    typeof minHeight === 'number' && Number.isFinite(minHeight)
      ? minHeight
      : DEFAULT_MIN_TERRAIN_HEIGHT;
  const safeB =
    typeof maxHeight === 'number' && Number.isFinite(maxHeight)
      ? maxHeight
      : DEFAULT_MAX_TERRAIN_HEIGHT;

  const lo = safeA <= safeB ? safeA : safeB;
  const hi = safeA <= safeB ? safeB : safeA;

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return lo;
  }
  if (value < lo) return lo;
  if (value > hi) return hi;
  return value;
}

/**
 * Pure smoothstep [0, 1] edge safety factor:
 * - Returns 0 on the outermost boundary ring (x === 0 || z === 0 || x === width - 1 || z === height - 1).
 * - Smoothly ramps via Hermite smoothstep (3t^2 - 2t^3) up to 1 once inside rimWidthCells from the border.
 */
export function computeEdgeSafeFactor(
  x: number,
  z: number,
  width: number,
  height: number,
  rimWidthCells: number,
): number {
  if (
    typeof x !== 'number' ||
    !Number.isFinite(x) ||
    typeof z !== 'number' ||
    !Number.isFinite(z) ||
    typeof width !== 'number' ||
    !Number.isFinite(width) ||
    typeof height !== 'number' ||
    !Number.isFinite(height)
  ) {
    return 0;
  }

  const w = width | 0;
  const h = height | 0;
  if (w <= 2 || h <= 2) {
    return 0;
  }

  const ix = clampGridCoord(Math.floor(x), 0, w - 1);
  const iz = clampGridCoord(Math.floor(z), 0, h - 1);

  const distX = ix < w - 1 - ix ? ix : w - 1 - ix;
  const distZ = iz < h - 1 - iz ? iz : h - 1 - iz;
  const distFromEdge = distX < distZ ? distX : distZ;

  if (distFromEdge <= 0) {
    return 0;
  }

  const safeRimWidth =
    typeof rimWidthCells === 'number' && Number.isFinite(rimWidthCells) && rimWidthCells > 0
      ? rimWidthCells
      : 1;

  if (distFromEdge >= safeRimWidth) {
    return 1;
  }

  const t = distFromEdge / safeRimWidth;
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * (3 - 2 * t);
}

function resolveBoundsParameters(grid: LivingTerrainGrid, config?: TerrainBoundsConfig): {
  minHeight: number;
  maxHeight: number;
  rimWidthCells: number;
  rimTargetHeight: number;
  coastSandHeight: number;
  enforceRimTaper: boolean;
} {
  const gridMin =
    typeof grid?.minHeight === 'number' && Number.isFinite(grid.minHeight)
      ? grid.minHeight
      : DEFAULT_TERRAIN_BOUNDS_CONFIG.minHeight;
  const gridMax =
    typeof grid?.maxHeight === 'number' && Number.isFinite(grid.maxHeight)
      ? grid.maxHeight
      : DEFAULT_TERRAIN_BOUNDS_CONFIG.maxHeight;

  const rawMin =
    typeof config?.minHeight === 'number' && Number.isFinite(config.minHeight)
      ? config.minHeight
      : gridMin;
  const rawMax =
    typeof config?.maxHeight === 'number' && Number.isFinite(config.maxHeight)
      ? config.maxHeight
      : gridMax;

  const minHeight = rawMin <= rawMax ? rawMin : rawMax;
  const maxHeight = rawMin <= rawMax ? rawMax : rawMin;

  const rimWidthCells =
    typeof config?.rimWidthCells === 'number' &&
    Number.isFinite(config.rimWidthCells) &&
    config.rimWidthCells >= 1
      ? config.rimWidthCells
      : DEFAULT_TERRAIN_BOUNDS_CONFIG.rimWidthCells;

  const rawRimTarget =
    typeof config?.rimTargetHeight === 'number' && Number.isFinite(config.rimTargetHeight)
      ? config.rimTargetHeight
      : DEFAULT_TERRAIN_BOUNDS_CONFIG.rimTargetHeight;
  const rimTargetHeight = clampTerrainHeightValue(rawRimTarget, minHeight, maxHeight);

  const rawCoastHeight =
    typeof config?.coastSandHeight === 'number' && Number.isFinite(config.coastSandHeight)
      ? config.coastSandHeight
      : DEFAULT_TERRAIN_BOUNDS_CONFIG.coastSandHeight;
  const coastSandHeight = clampTerrainHeightValue(rawCoastHeight, minHeight, maxHeight);

  const enforceRimTaper =
    typeof config?.enforceRimTaper === 'boolean'
      ? config.enforceRimTaper
      : DEFAULT_TERRAIN_BOUNDS_CONFIG.enforceRimTaper;

  return {
    minHeight,
    maxHeight,
    rimWidthCells,
    rimTargetHeight,
    coastSandHeight,
    enforceRimTaper,
  };
}

/**
 * In-place, 100% zero-allocation terrain height limiter, coastal rim taper, and shoreline sand classifier.
 */
export function applyTerrainHeightLimitsAndSafeRim(params: {
  grid: LivingTerrainGrid;
  config?: TerrainBoundsConfig;
  dirtyBounds?: TerrainDirtyBounds | null;
}): TerrainBoundsApplyResult {
  const grid = params?.grid;
  if (!grid || !grid.heights || !grid.soilTypes) {
    return {
      clampedCellCount: 0,
      rimAdjustedCellCount: 0,
      coastCellCount: 0,
      minHeightObserved: 0,
      maxHeightObserved: 0,
    };
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellCount = width * height;
  if (
    width <= 0 ||
    height <= 0 ||
    grid.heights.length < cellCount ||
    grid.soilTypes.length < cellCount
  ) {
    return {
      clampedCellCount: 0,
      rimAdjustedCellCount: 0,
      coastCellCount: 0,
      minHeightObserved: 0,
      maxHeightObserved: 0,
    };
  }

  const resolved = resolveBoundsParameters(grid, params.config);
  const lo = resolved.minHeight;
  const hi = resolved.maxHeight;
  const rimWidthCells = resolved.rimWidthCells;
  const rimTargetHeight = resolved.rimTargetHeight;
  const coastSandHeight = resolved.coastSandHeight;
  const enforceRimTaper = resolved.enforceRimTaper;

  let minX = 0;
  let maxX = width - 1;
  let minZ = 0;
  let maxZ = height - 1;

  const dirty = params.dirtyBounds;
  if (dirty != null) {
    const rawMinX =
      typeof dirty.minX === 'number' && Number.isFinite(dirty.minX)
        ? Math.floor(dirty.minX)
        : 0;
    const rawMaxX =
      typeof dirty.maxX === 'number' && Number.isFinite(dirty.maxX)
        ? Math.ceil(dirty.maxX)
        : width - 1;
    const rawMinZ =
      typeof dirty.minZ === 'number' && Number.isFinite(dirty.minZ)
        ? Math.floor(dirty.minZ)
        : 0;
    const rawMaxZ =
      typeof dirty.maxZ === 'number' && Number.isFinite(dirty.maxZ)
        ? Math.ceil(dirty.maxZ)
        : height - 1;

    const orderedMinX = rawMinX <= rawMaxX ? rawMinX : rawMaxX;
    const orderedMaxX = rawMinX <= rawMaxX ? rawMaxX : rawMinX;
    const orderedMinZ = rawMinZ <= rawMaxZ ? rawMinZ : rawMaxZ;
    const orderedMaxZ = rawMinZ <= rawMaxZ ? rawMaxZ : rawMinZ;

    if (
      orderedMaxX < 0 ||
      orderedMinX >= width ||
      orderedMaxZ < 0 ||
      orderedMinZ >= height
    ) {
      return {
        clampedCellCount: 0,
        rimAdjustedCellCount: 0,
        coastCellCount: 0,
        minHeightObserved: 0,
        maxHeightObserved: 0,
      };
    }

    minX = clampGridCoord(orderedMinX, 0, width - 1);
    maxX = clampGridCoord(orderedMaxX, 0, width - 1);
    minZ = clampGridCoord(orderedMinZ, 0, height - 1);
    maxZ = clampGridCoord(orderedMaxZ, 0, height - 1);
  }

  const heights = grid.heights;
  const slopes = grid.slopes;
  const soilTypes = grid.soilTypes;
  const hasSlopes = Boolean(slopes && slopes.length >= cellCount);

  let clampedCellCount = 0;
  let rimAdjustedCellCount = 0;
  let coastCellCount = 0;
  let minHeightObserved = Infinity;
  let maxHeightObserved = -Infinity;

  for (let z = minZ; z <= maxZ; z += 1) {
    const rowOffset = z * width;
    for (let x = minX; x <= maxX; x += 1) {
      const idx = rowOffset + x;
      const rawH = heights[idx];
      const isFiniteRaw = Number.isFinite(rawH);

      let nextH = clampTerrainHeightValue(rawH, lo, hi);
      if (!isFiniteRaw || rawH < lo || rawH > hi) {
        clampedCellCount += 1;
      }

      if (enforceRimTaper) {
        const edgeFactor = computeEdgeSafeFactor(x, z, width, height, rimWidthCells);
        if (edgeFactor < 1) {
          const blended =
            edgeFactor <= 0
              ? rimTargetHeight
              : rimTargetHeight + (nextH - rimTargetHeight) * edgeFactor;
          const safeBlended = clampTerrainHeightValue(blended, lo, hi);
          if (Math.abs(safeBlended - nextH) > RIM_TEAR_EPSILON || edgeFactor === 0) {
            rimAdjustedCellCount += 1;
          }
          nextH = safeBlended;
        }
      }

      heights[idx] = nextH;
      const storedH = heights[idx];

      if (storedH < minHeightObserved) minHeightObserved = storedH;
      if (storedH > maxHeightObserved) maxHeightObserved = storedH;

      const cellSlope = hasSlopes && Number.isFinite(slopes[idx]) ? slopes[idx] : 0;
      const isSteep =
        cellSlope >= DEFAULT_ROCK_SLOPE_THRESHOLD ||
        soilTypes[idx] === TERRAIN_SOIL_TYPE.ROCK;

      if (storedH <= coastSandHeight && !isSteep) {
        soilTypes[idx] = TERRAIN_SOIL_TYPE.SAND;
        coastCellCount += 1;
      }
    }
  }

  if (!Number.isFinite(minHeightObserved)) minHeightObserved = 0;
  if (!Number.isFinite(maxHeightObserved)) maxHeightObserved = 0;

  return {
    clampedCellCount,
    rimAdjustedCellCount,
    coastCellCount,
    minHeightObserved,
    maxHeightObserved,
  };
}

/**
 * Pure deterministic safety verifier confirming zero non-finite heights,
 * zero out-of-range spikes, and clean rim border alignment.
 */
export function auditTerrainMeshSafety(
  grid: LivingTerrainGrid,
  config?: TerrainBoundsConfig,
): TerrainMeshSafetyAudit {
  if (!grid || !grid.heights) {
    return {
      isSafe: false,
      nonFiniteCount: 0,
      outOfRangeCount: 0,
      rimTearCount: 0,
    };
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellCount = width * height;
  if (width <= 0 || height <= 0 || grid.heights.length < cellCount) {
    return {
      isSafe: false,
      nonFiniteCount: 0,
      outOfRangeCount: 0,
      rimTearCount: 0,
    };
  }

  const resolved = resolveBoundsParameters(grid, config);
  const lo = resolved.minHeight - RIM_TEAR_EPSILON;
  const hi = resolved.maxHeight + RIM_TEAR_EPSILON;
  const rimTarget = resolved.rimTargetHeight;
  const checkRim = resolved.enforceRimTaper;

  const heights = grid.heights;
  let nonFiniteCount = 0;
  let outOfRangeCount = 0;
  let rimTearCount = 0;

  for (let z = 0; z < height; z += 1) {
    const rowOffset = z * width;
    const isOuterZ = z === 0 || z === height - 1;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      const h = heights[idx];

      if (!Number.isFinite(h)) {
        nonFiniteCount += 1;
        if (checkRim && (isOuterZ || x === 0 || x === width - 1)) {
          rimTearCount += 1;
        }
        continue;
      }

      if (h < lo || h > hi) {
        outOfRangeCount += 1;
      }

      if (checkRim && (isOuterZ || x === 0 || x === width - 1)) {
        if (Math.abs(h - rimTarget) > RIM_TEAR_EPSILON) {
          rimTearCount += 1;
        }
      }
    }
  }

  return {
    isSafe: nonFiniteCount === 0 && outOfRangeCount === 0 && rimTearCount === 0,
    nonFiniteCount,
    outOfRangeCount,
    rimTearCount,
  };
}
