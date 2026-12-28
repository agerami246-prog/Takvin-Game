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

export const DEFAULT_DIG_BRUSH_RADIUS_WORLD = 2.4;
export const DEFAULT_DIG_BRUSH_STRENGTH = 1.8;
export const DEFAULT_CHANNEL_FLATNESS = 0.45;

export interface DigChannelStrokeParams {
  grid: LivingTerrainGrid;
  worldX: number;
  worldZ: number;
  radiusWorld?: number;
  strength?: number;
  deltaSec?: number;
  channelFlatness?: number;
  floorHeightLimit?: number;
  rockSlopeThreshold?: number;
  enforceSafeRim?: boolean;
}

export interface DigChannelDragPathParams {
  grid: LivingTerrainGrid;
  points: ReadonlyArray<{ worldX: number; worldZ: number }>;
  radiusWorld?: number;
  strength?: number;
  deltaSec?: number;
  stepSpacingWorld?: number;
  channelFlatness?: number;
  floorHeightLimit?: number;
  rockSlopeThreshold?: number;
  enforceSafeRim?: boolean;
}

export interface DigChannelStrokeResult {
  affectedCellCount: number;
  deepestDeltaHeight: number;
  minCarvedHeight: number;
  dirtyBounds: TerrainDirtyBounds | null;
}

const EMPTY_DIG_STROKE_RESULT: DigChannelStrokeResult = {
  affectedCellCount: 0,
  deepestDeltaHeight: 0,
  minCarvedHeight: 0,
  dirtyBounds: null,
};

function resolveChannelFlatness(channelFlatness?: number): number {
  if (typeof channelFlatness !== 'number' || !Number.isFinite(channelFlatness)) {
    return DEFAULT_CHANNEL_FLATNESS;
  }
  if (channelFlatness < 0) return 0;
  if (channelFlatness > 0.95) return 0.95;
  return channelFlatness;
}

function resolveSafeCellSize(grid: LivingTerrainGrid): number {
  const raw = grid.cellSize;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0
    ? raw
    : DEFAULT_TERRAIN_CELL_SIZE;
}

function resolveDigHeightBounds(
  grid: LivingTerrainGrid,
  floorHeightLimit?: number,
): {
  minHeight: number;
  maxHeight: number;
  effectiveMinHeight: number;
} {
  const rawMin =
    typeof grid.minHeight === 'number' && Number.isFinite(grid.minHeight)
      ? grid.minHeight
      : DEFAULT_MIN_TERRAIN_HEIGHT;
  const rawMax =
    typeof grid.maxHeight === 'number' && Number.isFinite(grid.maxHeight)
      ? grid.maxHeight
      : DEFAULT_MAX_TERRAIN_HEIGHT;
  const minHeight = rawMin <= rawMax ? rawMin : rawMax;
  const maxHeight = rawMin <= rawMax ? rawMax : rawMin;

  const candidateFloor =
    typeof floorHeightLimit === 'number' && Number.isFinite(floorHeightLimit)
      ? Math.max(minHeight, floorHeightLimit)
      : minHeight;
  const effectiveMinHeight =
    candidateFloor <= maxHeight ? candidateFloor : maxHeight;

  return {
    minHeight,
    maxHeight,
    effectiveMinHeight,
  };
}

/**
 * Pure, finite-guarded U-shaped channel profile in [0, 1]:
 * - Returns 1 across the inner channel bed (distance01 <= channelFlatness) for clean water flow.
 * - Smoothly drops to exact 0 at distance01 >= 1 via Hermite smoothstep to carve crisp canyon/channel banks.
 * - Safely returns 0 on NaN/Infinity or distance01 >= 1 and 1 at distance01 <= 0.
 */
export function evaluateChannelCarveFalloff(
  distance01: number,
  channelFlatness?: number,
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

  const flatness = resolveChannelFlatness(channelFlatness);
  if (distance01 <= flatness) {
    return 1;
  }

  const bankSpan = 1 - flatness;
  if (!Number.isFinite(bankSpan) || bankSpan <= 1e-9) {
    return 0;
  }

  const t = (distance01 - flatness) / bankSpan;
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

interface DigStampAccumulation {
  affectedCellCount: number;
  deepestDeltaHeight: number;
  minCarvedHeight: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function stampDigChannelInPlace(
  grid: LivingTerrainGrid,
  worldX: number,
  worldZ: number,
  radiusWorld: number,
  effectiveStrength: number,
  channelFlatness: number,
  floorHeightLimit?: number,
): DigStampAccumulation {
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
      deepestDeltaHeight: 0,
      minCarvedHeight: 0,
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
      deepestDeltaHeight: 0,
      minCarvedHeight: 0,
      minX: width,
      maxX: -1,
      minZ: height,
      maxZ: -1,
    };
  }

  if (rawMaxX < 0 || rawMinX >= width || rawMaxZ < 0 || rawMinZ >= height) {
    return {
      affectedCellCount: 0,
      deepestDeltaHeight: 0,
      minCarvedHeight: 0,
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

  const { minHeight, maxHeight, effectiveMinHeight } = resolveDigHeightBounds(
    grid,
    floorHeightLimit,
  );
  const heights = grid.heights;

  let affectedCellCount = 0;
  let deepestDeltaHeight = 0;
  let minCarvedHeight = Infinity;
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
      const weight = evaluateChannelCarveFalloff(distance01, channelFlatness);
      if (weight <= 0) {
        continue;
      }

      const idx = rowOffset + x;
      const rawPrev = heights[idx];
      const prevH = clampTerrainHeightValue(rawPrev, minHeight, maxHeight);
      const rawNext = prevH - effectiveStrength * weight;
      const nextH = clampTerrainHeightValue(
        rawNext,
        effectiveMinHeight,
        maxHeight,
      );

      heights[idx] = nextH;
      const storedH = heights[idx];
      const carvedDelta = prevH > storedH ? prevH - storedH : 0;
      if (carvedDelta > deepestDeltaHeight) {
        deepestDeltaHeight = carvedDelta;
      }
      if (storedH < minCarvedHeight) {
        minCarvedHeight = storedH;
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
    deepestDeltaHeight,
    minCarvedHeight: Number.isFinite(minCarvedHeight) ? minCarvedHeight : 0,
    minX: dirtyMinX,
    maxX: dirtyMaxX,
    minZ: dirtyMinZ,
    maxZ: dirtyMaxZ,
  };
}

/**
 * Carves a clean U-shaped water channel or valley in-place with zero typed-array allocations,
 * floor height clamping, tear-free safe rim tapering, and automatic ROCK cliff-bank classification.
 */
export function applyDigChannelBrush(
  params: DigChannelStrokeParams,
): DigChannelStrokeResult {
  if (!params || !params.grid || !params.grid.heights || !params.grid.soilTypes) {
    return EMPTY_DIG_STROKE_RESULT;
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
    return EMPTY_DIG_STROKE_RESULT;
  }

  const { worldX, worldZ } = params;
  if (
    typeof worldX !== 'number' ||
    !Number.isFinite(worldX) ||
    typeof worldZ !== 'number' ||
    !Number.isFinite(worldZ)
  ) {
    return EMPTY_DIG_STROKE_RESULT;
  }

  const radiusWorld =
    params.radiusWorld === undefined
      ? DEFAULT_DIG_BRUSH_RADIUS_WORLD
      : params.radiusWorld;
  if (
    typeof radiusWorld !== 'number' ||
    !Number.isFinite(radiusWorld) ||
    radiusWorld <= 0
  ) {
    return EMPTY_DIG_STROKE_RESULT;
  }

  const strength =
    params.strength === undefined ? DEFAULT_DIG_BRUSH_STRENGTH : params.strength;
  if (
    typeof strength !== 'number' ||
    !Number.isFinite(strength) ||
    strength <= 0
  ) {
    return EMPTY_DIG_STROKE_RESULT;
  }

  const deltaSec = params.deltaSec === undefined ? 1 : params.deltaSec;
  if (
    typeof deltaSec !== 'number' ||
    !Number.isFinite(deltaSec) ||
    deltaSec <= 0
  ) {
    return EMPTY_DIG_STROKE_RESULT;
  }

  const effectiveStrength = strength * deltaSec;
  if (!Number.isFinite(effectiveStrength) || effectiveStrength <= 0) {
    return EMPTY_DIG_STROKE_RESULT;
  }

  const channelFlatness = resolveChannelFlatness(params.channelFlatness);
  const stamp = stampDigChannelInPlace(
    grid,
    worldX,
    worldZ,
    radiusWorld,
    effectiveStrength,
    channelFlatness,
    params.floorHeightLimit,
  );

  if (
    stamp.affectedCellCount <= 0 ||
    stamp.maxX < stamp.minX ||
    stamp.maxZ < stamp.minZ
  ) {
    return EMPTY_DIG_STROKE_RESULT;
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
    deepestDeltaHeight: stamp.deepestDeltaHeight,
    minCarvedHeight: stamp.minCarvedHeight,
    dirtyBounds,
  };
}

/**
 * Interpolates evenly spaced U-shaped channel carving stamps along a finger-drag polyline.
 * Guards against empty paths, duplicate points, and non-finite coordinates, then applies safe rim
 * limits and slope/ROCK classification across the merged stroke dirtyBounds.
 */
export function applyDigChannelDragPath(
  params: DigChannelDragPathParams,
): DigChannelStrokeResult {
  if (
    !params ||
    !params.grid ||
    !params.grid.heights ||
    !params.grid.soilTypes ||
    !Array.isArray(params.points) ||
    params.points.length === 0
  ) {
    return EMPTY_DIG_STROKE_RESULT;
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
    return EMPTY_DIG_STROKE_RESULT;
  }

  const radiusWorld =
    params.radiusWorld === undefined
      ? DEFAULT_DIG_BRUSH_RADIUS_WORLD
      : params.radiusWorld;
  if (
    typeof radiusWorld !== 'number' ||
    !Number.isFinite(radiusWorld) ||
    radiusWorld <= 0
  ) {
    return EMPTY_DIG_STROKE_RESULT;
  }

  const strength =
    params.strength === undefined ? DEFAULT_DIG_BRUSH_STRENGTH : params.strength;
  if (
    typeof strength !== 'number' ||
    !Number.isFinite(strength) ||
    strength <= 0
  ) {
    return EMPTY_DIG_STROKE_RESULT;
  }

  const deltaSec = params.deltaSec === undefined ? 1 : params.deltaSec;
  if (
    typeof deltaSec !== 'number' ||
    !Number.isFinite(deltaSec) ||
    deltaSec <= 0
  ) {
    return EMPTY_DIG_STROKE_RESULT;
  }

  const effectiveStrength = strength * deltaSec;
  if (!Number.isFinite(effectiveStrength) || effectiveStrength <= 0) {
    return EMPTY_DIG_STROKE_RESULT;
  }

  const defaultSpacing = Math.max(0.2, radiusWorld * 0.35);
  const stepSpacingWorld =
    typeof params.stepSpacingWorld === 'number' &&
    Number.isFinite(params.stepSpacingWorld) &&
    params.stepSpacingWorld > 0
      ? Math.max(0.05, params.stepSpacingWorld)
      : defaultSpacing;

  const channelFlatness = resolveChannelFlatness(params.channelFlatness);

  let totalAffectedCells = 0;
  let deepestDeltaHeight = 0;
  let minCarvedHeight = Infinity;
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
      const firstStamp = stampDigChannelInPlace(
        grid,
        currX,
        currZ,
        radiusWorld,
        effectiveStrength,
        channelFlatness,
        params.floorHeightLimit,
      );
      if (firstStamp.affectedCellCount > 0) {
        totalAffectedCells += firstStamp.affectedCellCount;
        if (firstStamp.deepestDeltaHeight > deepestDeltaHeight) {
          deepestDeltaHeight = firstStamp.deepestDeltaHeight;
        }
        if (firstStamp.minCarvedHeight < minCarvedHeight) {
          minCarvedHeight = firstStamp.minCarvedHeight;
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

      const stamp = stampDigChannelInPlace(
        grid,
        sampleX,
        sampleZ,
        radiusWorld,
        effectiveStrength,
        channelFlatness,
        params.floorHeightLimit,
      );
      if (stamp.affectedCellCount > 0) {
        totalAffectedCells += stamp.affectedCellCount;
        if (stamp.deepestDeltaHeight > deepestDeltaHeight) {
          deepestDeltaHeight = stamp.deepestDeltaHeight;
        }
        if (stamp.minCarvedHeight < minCarvedHeight) {
          minCarvedHeight = stamp.minCarvedHeight;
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
    return EMPTY_DIG_STROKE_RESULT;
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
    deepestDeltaHeight,
    minCarvedHeight: Number.isFinite(minCarvedHeight) ? minCarvedHeight : 0,
    dirtyBounds,
  };
}
