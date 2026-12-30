import {
  DEFAULT_MAX_TERRAIN_HEIGHT,
  DEFAULT_MIN_TERRAIN_HEIGHT,
  DEFAULT_ROCK_SLOPE_THRESHOLD,
  DEFAULT_TERRAIN_CELL_SIZE,
  LivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
} from './livingTerrainGridEngine';
import {
  TerrainDirtyBounds,
  worldToGridCoords,
} from './livingTerrainMeshEngine';
import {
  applyTerrainHeightLimitsAndSafeRim,
  clampTerrainHeightValue,
} from './livingTerrainBoundsEngine';

export const DEFAULT_RAISE_BRUSH_RADIUS_WORLD = 3.2;
export const DEFAULT_RAISE_BRUSH_STRENGTH = 1.6;
export const DEFAULT_GAUSSIAN_SIGMA_RATIO = 0.42;

export interface RaiseBrushStrokeParams {
  grid: LivingTerrainGrid;
  worldX: number;
  worldZ: number;
  radiusWorld?: number;
  strength?: number;
  deltaSec?: number;
  sigmaRatio?: number;
  rockSlopeThreshold?: number;
  enforceSafeRim?: boolean;
}

export interface RaiseBrushDragPathParams {
  grid: LivingTerrainGrid;
  points: ReadonlyArray<{ worldX: number; worldZ: number }>;
  radiusWorld?: number;
  strength?: number;
  deltaSec?: number;
  stepSpacingWorld?: number;
  sigmaRatio?: number;
  rockSlopeThreshold?: number;
  enforceSafeRim?: boolean;
}

export interface RaiseBrushStrokeResult {
  affectedCellCount: number;
  peakDeltaHeight: number;
  dirtyBounds: TerrainDirtyBounds | null;
}

const EMPTY_STROKE_RESULT: RaiseBrushStrokeResult = {
  affectedCellCount: 0,
  peakDeltaHeight: 0,
  dirtyBounds: null,
};

function resolveSigmaRatio(sigmaRatio?: number): number {
  if (
    typeof sigmaRatio !== 'number' ||
    !Number.isFinite(sigmaRatio) ||
    sigmaRatio <= 0
  ) {
    return DEFAULT_GAUSSIAN_SIGMA_RATIO;
  }
  if (sigmaRatio < 0.05) return 0.05;
  if (sigmaRatio > 2) return 2;
  return sigmaRatio;
}

function resolveSafeCellSize(grid: LivingTerrainGrid): number {
  const raw = grid.cellSize;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0
    ? raw
    : DEFAULT_TERRAIN_CELL_SIZE;
}

function resolveGridHeightBounds(grid: LivingTerrainGrid): {
  minHeight: number;
  maxHeight: number;
} {
  const rawMin =
    typeof grid.minHeight === 'number' && Number.isFinite(grid.minHeight)
      ? grid.minHeight
      : DEFAULT_MIN_TERRAIN_HEIGHT;
  const rawMax =
    typeof grid.maxHeight === 'number' && Number.isFinite(grid.maxHeight)
      ? grid.maxHeight
      : DEFAULT_MAX_TERRAIN_HEIGHT;
  return {
    minHeight: rawMin <= rawMax ? rawMin : rawMax,
    maxHeight: rawMin <= rawMax ? rawMax : rawMin,
  };
}

/**
 * Pure, finite-guarded normalized bell-curve weight in [0, 1].
 * - Returns 1 at distance01 <= 0 (for valid finite non-negative-or-zero center inputs).
 * - Returns 0 at distance01 >= 1 or on NaN/Infinity.
 * - Smoothly tapers to exact 0 at distance01 === 1 so raising mountains never leaves a harsh ring edge.
 */
export function evaluateGaussianFalloff(
  distance01: number,
  sigmaRatio?: number,
): number {
  if (typeof distance01 !== 'number' || !Number.isFinite(distance01)) {
    return 0;
  }
  if (distance01 <= 0) {
    return 1;
  }
  if (distance01 >= 1) {
    return 0;
  }

  const s = resolveSigmaRatio(sigmaRatio);
  const invSigmaSq = 1 / (s * s);
  const edgeExp = Math.exp(-0.5 * invSigmaSq);
  const denom = 1 - edgeExp;

  if (!Number.isFinite(denom) || denom <= 1e-12) {
    return 1 - distance01;
  }

  const ratio = distance01 / s;
  const valExp = Math.exp(-0.5 * ratio * ratio);
  const weight = (valExp - edgeExp) / denom;

  if (!Number.isFinite(weight) || weight <= 0) {
    return 0;
  }
  if (weight >= 1) {
    return 1;
  }
  return weight;
}

interface StampAccumulation {
  affectedCellCount: number;
  peakDeltaHeight: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function stampGaussianMountainInPlace(
  grid: LivingTerrainGrid,
  worldX: number,
  worldZ: number,
  radiusWorld: number,
  effectiveStrength: number,
  sigmaRatio: number,
): StampAccumulation {
  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  // Map center via worldToGridCoords and compute continuous grid coordinates for sub-cell accuracy
  const centerLookup = worldToGridCoords(grid, worldX, worldZ);
  const continuousX = (worldX + halfSpanX) / cellSize;
  const continuousZ = (worldZ + halfSpanZ) / cellSize;
  const radiusCells = radiusWorld / cellSize;

  if (
    !Number.isFinite(continuousX) ||
    !Number.isFinite(continuousZ) ||
    !Number.isFinite(radiusCells) ||
    radiusCells <= 0
  ) {
    return {
      affectedCellCount: 0,
      peakDeltaHeight: 0,
      minX: width,
      maxX: -1,
      minZ: height,
      maxZ: -1,
    };
  }

  const rawMinX = Math.floor(continuousX - radiusCells);
  const rawMaxX = Math.ceil(continuousX + radiusCells);
  const rawMinZ = Math.floor(continuousZ - radiusCells);
  const rawMaxZ = Math.ceil(continuousZ + radiusCells);

  if (
    !centerLookup.inBounds &&
    (rawMaxX < 0 || rawMinX >= width || rawMaxZ < 0 || rawMinZ >= height)
  ) {
    return {
      affectedCellCount: 0,
      peakDeltaHeight: 0,
      minX: width,
      maxX: -1,
      minZ: height,
      maxZ: -1,
    };
  }

  if (rawMaxX < 0 || rawMinX >= width || rawMaxZ < 0 || rawMinZ >= height) {
    return {
      affectedCellCount: 0,
      peakDeltaHeight: 0,
      minX: width,
      maxX: -1,
      minZ: height,
      maxZ: -1,
    };
  }

  const scanMinX = rawMinX > 0 ? rawMinX : 0;
  const scanMaxX = rawMaxX < width - 1 ? rawMaxX : width - 1;
  const scanMinZ = rawMinZ > 0 ? rawMinZ : 0;
  const scanMaxZ = rawMaxZ < height - 1 ? rawMaxZ : height - 1;

  const { minHeight, maxHeight } = resolveGridHeightBounds(grid);
  const heights = grid.heights;

  let affectedCellCount = 0;
  let peakDeltaHeight = 0;
  let dirtyMinX = width;
  let dirtyMaxX = -1;
  let dirtyMinZ = height;
  let dirtyMaxZ = -1;

  for (let z = scanMinZ; z <= scanMaxZ; z += 1) {
    const cellWorldZ = z * cellSize - halfSpanZ;
    const dz = cellWorldZ - worldZ;
    const rowOffset = z * width;

    for (let x = scanMinX; x <= scanMaxX; x += 1) {
      const cellWorldX = x * cellSize - halfSpanX;
      const dx = cellWorldX - worldX;
      const distWorld = Math.hypot(dx, dz);

      if (distWorld >= radiusWorld) {
        continue;
      }

      const distance01 = distWorld / radiusWorld;
      const weight = evaluateGaussianFalloff(distance01, sigmaRatio);
      if (weight <= 0) {
        continue;
      }

      const idx = rowOffset + x;
      const rawPrev = heights[idx];
      const prevH = clampTerrainHeightValue(rawPrev, minHeight, maxHeight);
      const rawNext = prevH + effectiveStrength * weight;
      const nextH = clampTerrainHeightValue(rawNext, minHeight, maxHeight);

      heights[idx] = nextH;
      const appliedDelta = nextH - prevH;
      if (appliedDelta > peakDeltaHeight) {
        peakDeltaHeight = appliedDelta;
      }

      affectedCellCount += 1;
      if (x < dirtyMinX) dirtyMinX = x;
      if (x > dirtyMaxX) dirtyMaxX = x;
      if (z < dirtyMinZ) dirtyMinZ = z;
      if (z > dirtyMaxZ) dirtyMaxZ = z;
    }
  }

  return {
    affectedCellCount,
    peakDeltaHeight,
    minX: dirtyMinX,
    maxX: dirtyMaxX,
    minZ: dirtyMinZ,
    maxZ: dirtyMaxZ,
  };
}

/**
 * Raises terrain in-place with a smooth Gaussian falloff bell curve,
 * zero typed-array allocations, safe rim border tapering, and automatic ROCK slope updates.
 */
export function applyRaiseMountainBrush(
  params: RaiseBrushStrokeParams,
): RaiseBrushStrokeResult {
  if (!params || !params.grid || !params.grid.heights || !params.grid.soilTypes) {
    return EMPTY_STROKE_RESULT;
  }

  const grid = params.grid;
  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellCount = width * height;
  if (
    width <= 0 ||
    height <= 0 ||
    grid.heights.length < cellCount ||
    grid.soilTypes.length < cellCount
  ) {
    return EMPTY_STROKE_RESULT;
  }

  const { worldX, worldZ } = params;
  if (
    typeof worldX !== 'number' ||
    !Number.isFinite(worldX) ||
    typeof worldZ !== 'number' ||
    !Number.isFinite(worldZ)
  ) {
    return EMPTY_STROKE_RESULT;
  }

  const radiusWorld =
    params.radiusWorld === undefined
      ? DEFAULT_RAISE_BRUSH_RADIUS_WORLD
      : params.radiusWorld;
  if (
    typeof radiusWorld !== 'number' ||
    !Number.isFinite(radiusWorld) ||
    radiusWorld <= 0
  ) {
    return EMPTY_STROKE_RESULT;
  }

  const strength =
    params.strength === undefined
      ? DEFAULT_RAISE_BRUSH_STRENGTH
      : params.strength;
  if (
    typeof strength !== 'number' ||
    !Number.isFinite(strength) ||
    strength <= 0
  ) {
    return EMPTY_STROKE_RESULT;
  }

  const deltaSec = params.deltaSec === undefined ? 1 : params.deltaSec;
  if (
    typeof deltaSec !== 'number' ||
    !Number.isFinite(deltaSec) ||
    deltaSec <= 0
  ) {
    return EMPTY_STROKE_RESULT;
  }

  const effectiveStrength = strength * deltaSec;
  if (!Number.isFinite(effectiveStrength) || effectiveStrength <= 0) {
    return EMPTY_STROKE_RESULT;
  }

  const sigmaRatio = resolveSigmaRatio(params.sigmaRatio);
  const stamp = stampGaussianMountainInPlace(
    grid,
    worldX,
    worldZ,
    radiusWorld,
    effectiveStrength,
    sigmaRatio,
  );

  if (stamp.affectedCellCount <= 0 || stamp.maxX < stamp.minX || stamp.maxZ < stamp.minZ) {
    return EMPTY_STROKE_RESULT;
  }

  const dirtyBounds: TerrainDirtyBounds = {
    minX: stamp.minX,
    maxX: stamp.maxX,
    minZ: stamp.minZ,
    maxZ: stamp.maxZ,
  };

  if (params.enforceSafeRim !== false) {
    applyTerrainHeightLimitsAndSafeRim({
      grid,
      dirtyBounds,
    });
  } else {
    applyTerrainHeightLimitsAndSafeRim({
      grid,
      dirtyBounds,
      config: { enforceRimTaper: false },
    });
  }

  const rockThreshold =
    typeof params.rockSlopeThreshold === 'number' &&
    Number.isFinite(params.rockSlopeThreshold) &&
    params.rockSlopeThreshold > 0
      ? params.rockSlopeThreshold
      : DEFAULT_ROCK_SLOPE_THRESHOLD;
  recomputeTerrainSlopesAndSoil(grid, rockThreshold);

  return {
    affectedCellCount: stamp.affectedCellCount,
    peakDeltaHeight: stamp.peakDeltaHeight,
    dirtyBounds,
  };
}

/**
 * Interpolates evenly spaced mountain-raising brush stamps along a continuous finger-drag polyline.
 * Guards against empty paths, duplicate points, and non-finite coordinates, then applies safe rim
 * limits and slope/ROCK classification once across the merged stroke dirtyBounds.
 */
export function applyRaiseMountainDragPath(
  params: RaiseBrushDragPathParams,
): RaiseBrushStrokeResult {
  if (
    !params ||
    !params.grid ||
    !params.grid.heights ||
    !params.grid.soilTypes ||
    !Array.isArray(params.points) ||
    params.points.length === 0
  ) {
    return EMPTY_STROKE_RESULT;
  }

  const grid = params.grid;
  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellCount = width * height;
  if (
    width <= 0 ||
    height <= 0 ||
    grid.heights.length < cellCount ||
    grid.soilTypes.length < cellCount
  ) {
    return EMPTY_STROKE_RESULT;
  }

  const radiusWorld =
    params.radiusWorld === undefined
      ? DEFAULT_RAISE_BRUSH_RADIUS_WORLD
      : params.radiusWorld;
  if (
    typeof radiusWorld !== 'number' ||
    !Number.isFinite(radiusWorld) ||
    radiusWorld <= 0
  ) {
    return EMPTY_STROKE_RESULT;
  }

  const strength =
    params.strength === undefined
      ? DEFAULT_RAISE_BRUSH_STRENGTH
      : params.strength;
  if (
    typeof strength !== 'number' ||
    !Number.isFinite(strength) ||
    strength <= 0
  ) {
    return EMPTY_STROKE_RESULT;
  }

  const deltaSec = params.deltaSec === undefined ? 1 : params.deltaSec;
  if (
    typeof deltaSec !== 'number' ||
    !Number.isFinite(deltaSec) ||
    deltaSec <= 0
  ) {
    return EMPTY_STROKE_RESULT;
  }

  const effectiveStrength = strength * deltaSec;
  if (!Number.isFinite(effectiveStrength) || effectiveStrength <= 0) {
    return EMPTY_STROKE_RESULT;
  }

  const defaultSpacing = Math.max(0.25, radiusWorld * 0.35);
  const stepSpacingWorld =
    typeof params.stepSpacingWorld === 'number' &&
    Number.isFinite(params.stepSpacingWorld) &&
    params.stepSpacingWorld > 0
      ? Math.max(0.05, params.stepSpacingWorld)
      : defaultSpacing;

  const sigmaRatio = resolveSigmaRatio(params.sigmaRatio);

  let totalAffectedCells = 0;
  let peakDeltaHeight = 0;
  let unionMinX = width;
  let unionMaxX = -1;
  let unionMinZ = height;
  let unionMaxZ = -1;

  let hasPrevValidPoint = false;
  let prevX = 0;
  let prevZ = 0;

  for (let i = 0; i < params.points.length; i += 1) {
    const pt = params.points[i];
    if (
      !pt ||
      typeof pt.worldX !== 'number' ||
      !Number.isFinite(pt.worldX) ||
      typeof pt.worldZ !== 'number' ||
      !Number.isFinite(pt.worldZ)
    ) {
      continue;
    }

    const currX = pt.worldX;
    const currZ = pt.worldZ;

    if (!hasPrevValidPoint) {
      const firstStamp = stampGaussianMountainInPlace(
        grid,
        currX,
        currZ,
        radiusWorld,
        effectiveStrength,
        sigmaRatio,
      );
      if (firstStamp.affectedCellCount > 0) {
        totalAffectedCells += firstStamp.affectedCellCount;
        if (firstStamp.peakDeltaHeight > peakDeltaHeight) {
          peakDeltaHeight = firstStamp.peakDeltaHeight;
        }
        if (firstStamp.minX < unionMinX) unionMinX = firstStamp.minX;
        if (firstStamp.maxX > unionMaxX) unionMaxX = firstStamp.maxX;
        if (firstStamp.minZ < unionMinZ) unionMinZ = firstStamp.minZ;
        if (firstStamp.maxZ > unionMaxZ) unionMaxZ = firstStamp.maxZ;
      }
      prevX = currX;
      prevZ = currZ;
      hasPrevValidPoint = true;
      continue;
    }

    const segDx = currX - prevX;
    const segDz = currZ - prevZ;
    const segLen = Math.hypot(segDx, segDz);

    // Skip duplicate or near-zero-length points
    if (!Number.isFinite(segLen) || segLen <= 1e-6) {
      continue;
    }

    const steps = Math.max(1, Math.ceil(segLen / stepSpacingWorld));
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      const sampleX = prevX + segDx * t;
      const sampleZ = prevZ + segDz * t;

      const stamp = stampGaussianMountainInPlace(
        grid,
        sampleX,
        sampleZ,
        radiusWorld,
        effectiveStrength,
        sigmaRatio,
      );
      if (stamp.affectedCellCount > 0) {
        totalAffectedCells += stamp.affectedCellCount;
        if (stamp.peakDeltaHeight > peakDeltaHeight) {
          peakDeltaHeight = stamp.peakDeltaHeight;
        }
        if (stamp.minX < unionMinX) unionMinX = stamp.minX;
        if (stamp.maxX > unionMaxX) unionMaxX = stamp.maxX;
        if (stamp.minZ < unionMinZ) unionMinZ = stamp.minZ;
        if (stamp.maxZ > unionMaxZ) unionMaxZ = stamp.maxZ;
      }
    }

    prevX = currX;
    prevZ = currZ;
  }

  if (totalAffectedCells <= 0 || unionMaxX < unionMinX || unionMaxZ < unionMinZ) {
    return EMPTY_STROKE_RESULT;
  }

  const dirtyBounds: TerrainDirtyBounds = {
    minX: unionMinX,
    maxX: unionMaxX,
    minZ: unionMinZ,
    maxZ: unionMaxZ,
  };

  if (params.enforceSafeRim !== false) {
    applyTerrainHeightLimitsAndSafeRim({
      grid,
      dirtyBounds,
    });
  } else {
    applyTerrainHeightLimitsAndSafeRim({
      grid,
      dirtyBounds,
      config: { enforceRimTaper: false },
    });
  }

  const rockThreshold =
    typeof params.rockSlopeThreshold === 'number' &&
    Number.isFinite(params.rockSlopeThreshold) &&
    params.rockSlopeThreshold > 0
      ? params.rockSlopeThreshold
      : DEFAULT_ROCK_SLOPE_THRESHOLD;
  recomputeTerrainSlopesAndSoil(grid, rockThreshold);

  const uniqueDirtyCells =
    (dirtyBounds.maxX - dirtyBounds.minX + 1) *
    (dirtyBounds.maxZ - dirtyBounds.minZ + 1);

  return {
    affectedCellCount: Math.min(totalAffectedCells, uniqueDirtyCells),
    peakDeltaHeight,
    dirtyBounds,
  };
}
