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
import { sampleTerrainHeightBilinear } from './terraformingBrushRingEngine';

export const TERRAFORMING_FLATTEN_PLATEAU_SCHEMA_VERSION = 2 as const;

export const DEFAULT_FLATTEN_BRUSH_RADIUS_WORLD = 3.0;
export const DEFAULT_FLATTEN_BRUSH_STRENGTH = 4.0;
export const DEFAULT_PLATEAU_CORE_RATIO = 0.5;

export interface FlattenPlateauStrokeParams {
  grid: LivingTerrainGrid;
  worldX: number;
  worldZ: number;
  targetHeight?: number;
  radiusWorld?: number;
  strength?: number;
  deltaSec?: number;
  plateauCoreRatio?: number;
  rockSlopeThreshold?: number;
  enforceSafeRim?: boolean;
}

export interface FlattenPlateauDragPathParams {
  grid: LivingTerrainGrid;
  points: ReadonlyArray<{ worldX: number; worldZ: number }>;
  targetHeight?: number;
  radiusWorld?: number;
  strength?: number;
  deltaSec?: number;
  stepSpacingWorld?: number;
  plateauCoreRatio?: number;
  rockSlopeThreshold?: number;
  enforceSafeRim?: boolean;
}

export interface FlattenPlateauStrokeResult {
  affectedCellCount: number;
  targetHeightUsed: number;
  maxAdjustment: number;
  dirtyBounds: TerrainDirtyBounds | null;
}

const EMPTY_FLATTEN_STROKE_RESULT: FlattenPlateauStrokeResult = {
  affectedCellCount: 0,
  targetHeightUsed: 0,
  maxAdjustment: 0,
  dirtyBounds: null,
};

function clamp01(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  if (value >= 1) {
    return 1;
  }
  return value;
}

function resolvePlateauCoreRatio(plateauCoreRatio?: number): number {
  if (typeof plateauCoreRatio !== 'number' || !Number.isFinite(plateauCoreRatio)) {
    return DEFAULT_PLATEAU_CORE_RATIO;
  }
  if (plateauCoreRatio <= 0) return 0;
  if (plateauCoreRatio >= 1) return 1;
  return plateauCoreRatio;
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

function resolveTargetHeight(
  grid: LivingTerrainGrid,
  worldX: number,
  worldZ: number,
  explicitTargetHeight?: number,
): number {
  const { minHeight, maxHeight } = resolveGridHeightBounds(grid);
  if (
    typeof explicitTargetHeight === 'number' &&
    Number.isFinite(explicitTargetHeight)
  ) {
    return clampTerrainHeightValue(explicitTargetHeight, minHeight, maxHeight);
  }
  const sampled = sampleTerrainHeightBilinear(grid, worldX, worldZ);
  return clampTerrainHeightValue(sampled, minHeight, maxHeight);
}

/**
 * Pure, finite-guarded flat-top plateau profile in [0, 1]:
 * - Stays at 1 across the inner plateau core (distance01 <= plateauCoreRatio)
 *   for crisp level building pads or lakebeds.
 * - Smoothly tapers to exact 0 at distance01 >= 1 via Hermite smoothstep so
 *   flattened mesas blend naturally into neighboring hills.
 * - Safely returns 0 on NaN/Infinity or distance01 >= 1 and 1 at distance01 <= 0.
 */
export function evaluatePlateauBlendFalloff(
  distance01: number,
  plateauCoreRatio?: number,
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

  const coreRatio = resolvePlateauCoreRatio(plateauCoreRatio);
  if (distance01 <= coreRatio) {
    return 1;
  }

  const span = 1 - coreRatio;
  if (!Number.isFinite(span) || span <= 1e-9) {
    return 0;
  }

  const t = (distance01 - coreRatio) / span;
  if (t <= 0) {
    return 1;
  }
  if (t >= 1) {
    return 0;
  }

  const smooth = t * t * (3 - 2 * t);
  const weight = 1 - smooth;
  if (!Number.isFinite(weight) || weight <= 0) {
    return 0;
  }
  if (weight >= 1) {
    return 1;
  }
  return weight;
}

interface FlattenStampAccumulation {
  affectedCellCount: number;
  maxAdjustment: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function stampFlattenPlateauInPlace(
  grid: LivingTerrainGrid,
  worldX: number,
  worldZ: number,
  targetHeightUsed: number,
  radiusWorld: number,
  effectiveStrength: number,
  plateauCoreRatio: number,
): FlattenStampAccumulation {
  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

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
      maxAdjustment: 0,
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
      maxAdjustment: 0,
      minX: width,
      maxX: -1,
      minZ: height,
      maxZ: -1,
    };
  }

  if (rawMaxX < 0 || rawMinX >= width || rawMaxZ < 0 || rawMinZ >= height) {
    return {
      affectedCellCount: 0,
      maxAdjustment: 0,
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
  const safeTarget = clampTerrainHeightValue(targetHeightUsed, minHeight, maxHeight);
  const heights = grid.heights;

  let affectedCellCount = 0;
  let maxAdjustment = 0;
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
      const weight = evaluatePlateauBlendFalloff(distance01, plateauCoreRatio);
      if (weight <= 0) {
        continue;
      }

      const blend = clamp01(effectiveStrength * weight);
      if (blend <= 0) {
        continue;
      }

      const idx = rowOffset + x;
      const prevH = clampTerrainHeightValue(heights[idx], minHeight, maxHeight);

      let nextH: number;
      if (blend >= 1) {
        nextH = safeTarget;
      } else {
        const lerped = prevH + (safeTarget - prevH) * blend;
        if (!Number.isFinite(lerped)) {
          nextH = safeTarget;
        } else if (safeTarget >= prevH && lerped > safeTarget) {
          nextH = safeTarget;
        } else if (safeTarget <= prevH && lerped < safeTarget) {
          nextH = safeTarget;
        } else {
          nextH = lerped;
        }
      }

      const clampedNext = clampTerrainHeightValue(nextH, minHeight, maxHeight);
      heights[idx] = clampedNext;

      const storedH = heights[idx];
      const adjustment = Math.abs(storedH - prevH);
      if (Number.isFinite(adjustment) && adjustment > maxAdjustment) {
        maxAdjustment = adjustment;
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
    maxAdjustment,
    minX: dirtyMinX,
    maxX: dirtyMaxX,
    minZ: dirtyMinZ,
    maxZ: dirtyMaxZ,
  };
}

/**
 * Levels terrain in-place toward a target plateau/lakebed elevation using a flat-top
 * core and smoothstep outer edge, with zero typed-array allocations, safe rim border
 * clamping, and automatic slope/soil updates.
 */
export function applyFlattenPlateauBrush(
  params: FlattenPlateauStrokeParams,
): FlattenPlateauStrokeResult {
  if (!params || !params.grid || !params.grid.heights || !params.grid.soilTypes) {
    return EMPTY_FLATTEN_STROKE_RESULT;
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
    return EMPTY_FLATTEN_STROKE_RESULT;
  }

  const { worldX, worldZ } = params;
  if (
    typeof worldX !== 'number' ||
    !Number.isFinite(worldX) ||
    typeof worldZ !== 'number' ||
    !Number.isFinite(worldZ)
  ) {
    return EMPTY_FLATTEN_STROKE_RESULT;
  }

  const radiusWorld =
    params.radiusWorld === undefined
      ? DEFAULT_FLATTEN_BRUSH_RADIUS_WORLD
      : params.radiusWorld;
  if (
    typeof radiusWorld !== 'number' ||
    !Number.isFinite(radiusWorld) ||
    radiusWorld <= 0
  ) {
    return EMPTY_FLATTEN_STROKE_RESULT;
  }

  const strength =
    params.strength === undefined
      ? DEFAULT_FLATTEN_BRUSH_STRENGTH
      : params.strength;
  if (
    typeof strength !== 'number' ||
    !Number.isFinite(strength) ||
    strength <= 0
  ) {
    return EMPTY_FLATTEN_STROKE_RESULT;
  }

  const deltaSec = params.deltaSec === undefined ? 1 : params.deltaSec;
  if (
    typeof deltaSec !== 'number' ||
    !Number.isFinite(deltaSec) ||
    deltaSec <= 0
  ) {
    return EMPTY_FLATTEN_STROKE_RESULT;
  }

  const effectiveStrength = strength * deltaSec;
  if (!Number.isFinite(effectiveStrength) || effectiveStrength <= 0) {
    return EMPTY_FLATTEN_STROKE_RESULT;
  }

  const targetHeightUsed = resolveTargetHeight(
    grid,
    worldX,
    worldZ,
    params.targetHeight,
  );
  const plateauCoreRatio = resolvePlateauCoreRatio(params.plateauCoreRatio);

  const stamp = stampFlattenPlateauInPlace(
    grid,
    worldX,
    worldZ,
    targetHeightUsed,
    radiusWorld,
    effectiveStrength,
    plateauCoreRatio,
  );

  if (
    stamp.affectedCellCount <= 0 ||
    stamp.maxX < stamp.minX ||
    stamp.maxZ < stamp.minZ
  ) {
    return EMPTY_FLATTEN_STROKE_RESULT;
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
    targetHeightUsed,
    maxAdjustment: stamp.maxAdjustment,
    dirtyBounds,
  };
}

/**
 * Locks onto the first valid point's elevation (unless targetHeight is explicitly provided)
 * and interpolates evenly spaced plateau-leveling stamps along a continuous drag polyline.
 */
export function applyFlattenPlateauDragPath(
  params: FlattenPlateauDragPathParams,
): FlattenPlateauStrokeResult {
  if (
    !params ||
    !params.grid ||
    !params.grid.heights ||
    !params.grid.soilTypes ||
    !Array.isArray(params.points) ||
    params.points.length === 0
  ) {
    return EMPTY_FLATTEN_STROKE_RESULT;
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
    return EMPTY_FLATTEN_STROKE_RESULT;
  }

  const radiusWorld =
    params.radiusWorld === undefined
      ? DEFAULT_FLATTEN_BRUSH_RADIUS_WORLD
      : params.radiusWorld;
  if (
    typeof radiusWorld !== 'number' ||
    !Number.isFinite(radiusWorld) ||
    radiusWorld <= 0
  ) {
    return EMPTY_FLATTEN_STROKE_RESULT;
  }

  const strength =
    params.strength === undefined
      ? DEFAULT_FLATTEN_BRUSH_STRENGTH
      : params.strength;
  if (
    typeof strength !== 'number' ||
    !Number.isFinite(strength) ||
    strength <= 0
  ) {
    return EMPTY_FLATTEN_STROKE_RESULT;
  }

  const deltaSec = params.deltaSec === undefined ? 1 : params.deltaSec;
  if (
    typeof deltaSec !== 'number' ||
    !Number.isFinite(deltaSec) ||
    deltaSec <= 0
  ) {
    return EMPTY_FLATTEN_STROKE_RESULT;
  }

  const effectiveStrength = strength * deltaSec;
  if (!Number.isFinite(effectiveStrength) || effectiveStrength <= 0) {
    return EMPTY_FLATTEN_STROKE_RESULT;
  }

  const defaultSpacing = Math.max(0.25, radiusWorld * 0.35);
  const stepSpacingWorld =
    typeof params.stepSpacingWorld === 'number' &&
    Number.isFinite(params.stepSpacingWorld) &&
    params.stepSpacingWorld > 0
      ? Math.max(0.05, params.stepSpacingWorld)
      : defaultSpacing;

  const plateauCoreRatio = resolvePlateauCoreRatio(params.plateauCoreRatio);

  let totalAffectedCells = 0;
  let maxAdjustment = 0;
  let targetHeightUsed = 0;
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
      targetHeightUsed = resolveTargetHeight(
        grid,
        currX,
        currZ,
        params.targetHeight,
      );

      const firstStamp = stampFlattenPlateauInPlace(
        grid,
        currX,
        currZ,
        targetHeightUsed,
        radiusWorld,
        effectiveStrength,
        plateauCoreRatio,
      );
      if (firstStamp.affectedCellCount > 0) {
        totalAffectedCells += firstStamp.affectedCellCount;
        if (firstStamp.maxAdjustment > maxAdjustment) {
          maxAdjustment = firstStamp.maxAdjustment;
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

      const stamp = stampFlattenPlateauInPlace(
        grid,
        sampleX,
        sampleZ,
        targetHeightUsed,
        radiusWorld,
        effectiveStrength,
        plateauCoreRatio,
      );
      if (stamp.affectedCellCount > 0) {
        totalAffectedCells += stamp.affectedCellCount;
        if (stamp.maxAdjustment > maxAdjustment) {
          maxAdjustment = stamp.maxAdjustment;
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
    return EMPTY_FLATTEN_STROKE_RESULT;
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
    targetHeightUsed,
    maxAdjustment,
    dirtyBounds,
  };
}
