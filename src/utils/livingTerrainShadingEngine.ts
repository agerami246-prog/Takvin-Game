import * as THREE from 'three';
import {
  DEFAULT_TERRAIN_CELL_SIZE,
  LivingTerrainGrid,
  TERRAIN_SOIL_TYPE,
  TerrainSoilType,
} from './livingTerrainGridEngine';
import { TerrainDirtyBounds } from './livingTerrainMeshEngine';

export type RgbTuple = readonly [number, number, number];

export interface TerrainVertexPalette {
  drySoil: RgbTuple;
  grass: RgbTuple;
  rock: RgbTuple;
  sand: RgbTuple;
  snow: RgbTuple;
  cliffShadowTint: number;
}

export const DEFAULT_TERRAIN_VERTEX_PALETTE: TerrainVertexPalette = {
  drySoil: [0.76, 0.64, 0.48],
  grass: [0.34, 0.68, 0.32],
  rock: [0.46, 0.49, 0.54],
  sand: [0.88, 0.79, 0.58],
  snow: [0.95, 0.97, 0.99],
  cliffShadowTint: 0.14,
};

export const DEFAULT_ROCK_SLOPE_START = 0.35;
export const DEFAULT_ROCK_SLOPE_FULL = 0.75;

export interface TerrainShadingOptions {
  rockSlopeStart?: number;
  rockSlopeFull?: number;
  palette?: Partial<TerrainVertexPalette>;
}

export interface TerrainShadingSyncResult {
  updatedVertexCount: number;
  rockVertexCount: number;
}

export interface ComputeTerrainRegionNormalsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  dirtyBounds?: TerrainDirtyBounds | null;
}

export interface WriteCellTerrainColorParams {
  height: number;
  slope: number;
  soilType: TerrainSoilType;
  moisture01?: number;
  options?: TerrainShadingOptions;
  outArray: Float32Array;
  outOffset: number;
}

export interface SyncTerrainNormalsAndColorsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  dirtyBounds?: TerrainDirtyBounds | null;
  moistureGrid?: Float32Array | null;
  options?: TerrainShadingOptions;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function clampCoord(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function resolveSafeCellSize(grid: LivingTerrainGrid): number {
  const raw = grid.cellSize;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0
    ? raw
    : DEFAULT_TERRAIN_CELL_SIZE;
}

function isValidRgbTuple(tuple: unknown): tuple is RgbTuple {
  return (
    Array.isArray(tuple) &&
    tuple.length >= 3 &&
    typeof tuple[0] === 'number' &&
    Number.isFinite(tuple[0]) &&
    typeof tuple[1] === 'number' &&
    Number.isFinite(tuple[1]) &&
    typeof tuple[2] === 'number' &&
    Number.isFinite(tuple[2])
  );
}

function resolveRgbTuple(candidate: unknown, fallback: RgbTuple): RgbTuple {
  return isValidRgbTuple(candidate) ? candidate : fallback;
}

function resolveRockSlopeRange(options?: TerrainShadingOptions): {
  start: number;
  full: number;
} {
  const rawStart = options?.rockSlopeStart;
  const rawFull = options?.rockSlopeFull;

  const start =
    typeof rawStart === 'number' && Number.isFinite(rawStart) && rawStart >= 0
      ? rawStart
      : DEFAULT_ROCK_SLOPE_START;

  const fullCandidate =
    typeof rawFull === 'number' && Number.isFinite(rawFull) && rawFull >= 0
      ? rawFull
      : DEFAULT_ROCK_SLOPE_FULL;

  const full = fullCandidate > start ? fullCandidate : start + 0.0001;
  return { start, full };
}

function smoothstep01(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/**
 * Computes smooth central-difference surface normals from `grid.heights` and `grid.cellSize`
 * directly into the existing `normal` Float32Array buffer for the `dirtyBounds` region
 * (expanded by 1 cell on each side and clamped to grid bounds).
 * Zero allocations.
 */
export function computeTerrainRegionNormals(params: ComputeTerrainRegionNormalsParams): number {
  const geometry = params?.geometry;
  const grid = params?.grid;

  if (!geometry || !grid || !grid.heights) {
    return 0;
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellCount = width * height;
  if (width <= 0 || height <= 0 || grid.heights.length < cellCount) {
    return 0;
  }

  const normalAttr = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!normalAttr || !(normalAttr.array instanceof Float32Array)) {
    return 0;
  }

  const normalArray = normalAttr.array;
  if (normalArray.length < cellCount * 3) {
    return 0;
  }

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

    const orderedMinX = Math.min(rawMinX, rawMaxX) - 1;
    const orderedMaxX = Math.max(rawMinX, rawMaxX) + 1;
    const orderedMinZ = Math.min(rawMinZ, rawMaxZ) - 1;
    const orderedMaxZ = Math.max(rawMinZ, rawMaxZ) + 1;

    if (
      orderedMaxX < 0 ||
      orderedMinX >= width ||
      orderedMaxZ < 0 ||
      orderedMinZ >= height
    ) {
      return 0;
    }

    minX = clampCoord(orderedMinX, 0, width - 1);
    maxX = clampCoord(orderedMaxX, 0, width - 1);
    minZ = clampCoord(orderedMinZ, 0, height - 1);
    maxZ = clampCoord(orderedMaxZ, 0, height - 1);
  }

  const cellSize = resolveSafeCellSize(grid);
  const heights = grid.heights;
  let updatedVertexCount = 0;

  for (let z = minZ; z <= maxZ; z += 1) {
    const rowOffset = z * width;
    const zPrev = z > 0 ? z - 1 : z;
    const zNext = z < height - 1 ? z + 1 : z;
    const dzSpan = (zNext - zPrev) * cellSize;

    for (let x = minX; x <= maxX; x += 1) {
      const idx = rowOffset + x;
      const vOffset = idx * 3;
      const xPrev = x > 0 ? x - 1 : x;
      const xNext = x < width - 1 ? x + 1 : x;
      const dxSpan = (xNext - xPrev) * cellSize;

      const hLeft = heights[rowOffset + xPrev];
      const hRight = heights[rowOffset + xNext];
      const hDown = heights[zPrev * width + x];
      const hUp = heights[zNext * width + x];

      const safeLeft = Number.isFinite(hLeft) ? hLeft : 0;
      const safeRight = Number.isFinite(hRight) ? hRight : 0;
      const safeDown = Number.isFinite(hDown) ? hDown : 0;
      const safeUp = Number.isFinite(hUp) ? hUp : 0;

      const dhdx = dxSpan > 0 ? (safeRight - safeLeft) / dxSpan : 0;
      const dhdz = dzSpan > 0 ? (safeUp - safeDown) / dzSpan : 0;

      const rawNx = -dhdx;
      const rawNy = 1;
      const rawNz = -dhdz;
      const len = Math.hypot(rawNx, rawNy, rawNz);

      if (Number.isFinite(len) && len > 1e-6) {
        const invLen = 1 / len;
        const nx = rawNx * invLen;
        const ny = rawNy * invLen;
        const nz = rawNz * invLen;

        if (Number.isFinite(nx) && Number.isFinite(ny) && Number.isFinite(nz)) {
          normalArray[vOffset] = nx;
          normalArray[vOffset + 1] = ny;
          normalArray[vOffset + 2] = nz;
        } else {
          normalArray[vOffset] = 0;
          normalArray[vOffset + 1] = 1;
          normalArray[vOffset + 2] = 0;
        }
      } else {
        normalArray[vOffset] = 0;
        normalArray[vOffset + 1] = 1;
        normalArray[vOffset + 2] = 0;
      }

      updatedVertexCount += 1;
    }
  }

  if (updatedVertexCount > 0) {
    normalAttr.needsUpdate = true;
  }

  return updatedVertexCount;
}

/**
 * Zero-allocation vertex color writer that blends base soil color (DRY_SOIL, GRASS, SAND, SNOW,
 * plus optional moisture01 greening blend) smoothly into rock as slope transitions from
 * rockSlopeStart to rockSlopeFull.
 * Returns true when the vertex is predominantly rock (rockBlend >= 0.5).
 */
export function writeCellTerrainColor(params: WriteCellTerrainColorParams): boolean {
  const outArray = params?.outArray;
  const rawOffset = params?.outOffset;
  if (
    !(outArray instanceof Float32Array) ||
    typeof rawOffset !== 'number' ||
    !Number.isFinite(rawOffset)
  ) {
    return false;
  }

  const outOffset = rawOffset | 0;
  if (outOffset < 0 || outOffset + 2 >= outArray.length) {
    return false;
  }

  const customPalette = params.options?.palette;
  const drySoil = resolveRgbTuple(
    customPalette?.drySoil,
    DEFAULT_TERRAIN_VERTEX_PALETTE.drySoil,
  );
  const grass = resolveRgbTuple(
    customPalette?.grass,
    DEFAULT_TERRAIN_VERTEX_PALETTE.grass,
  );
  const rock = resolveRgbTuple(
    customPalette?.rock,
    DEFAULT_TERRAIN_VERTEX_PALETTE.rock,
  );
  const sand = resolveRgbTuple(
    customPalette?.sand,
    DEFAULT_TERRAIN_VERTEX_PALETTE.sand,
  );
  const snow = resolveRgbTuple(
    customPalette?.snow,
    DEFAULT_TERRAIN_VERTEX_PALETTE.snow,
  );

  const rawCliffShadow = customPalette?.cliffShadowTint;
  const cliffShadowTint =
    typeof rawCliffShadow === 'number' && Number.isFinite(rawCliffShadow)
      ? clamp01(rawCliffShadow)
      : DEFAULT_TERRAIN_VERTEX_PALETTE.cliffShadowTint;

  const soilType = params.soilType;
  let baseR = drySoil[0];
  let baseG = drySoil[1];
  let baseB = drySoil[2];

  if (soilType === TERRAIN_SOIL_TYPE.GRASS) {
    baseR = grass[0];
    baseG = grass[1];
    baseB = grass[2];
  } else if (soilType === TERRAIN_SOIL_TYPE.SAND) {
    baseR = sand[0];
    baseG = sand[1];
    baseB = sand[2];
  } else if (soilType === TERRAIN_SOIL_TYPE.SNOW) {
    baseR = snow[0];
    baseG = snow[1];
    baseB = snow[2];
  }

  const rawMoisture = params.moisture01;
  const moisture01 =
    typeof rawMoisture === 'number' && Number.isFinite(rawMoisture)
      ? clamp01(rawMoisture)
      : 0;

  if (
    moisture01 > 0 &&
    (soilType === TERRAIN_SOIL_TYPE.DRY_SOIL ||
      soilType === TERRAIN_SOIL_TYPE.SAND ||
      soilType === TERRAIN_SOIL_TYPE.ROCK)
  ) {
    baseR = baseR + (grass[0] - baseR) * moisture01;
    baseG = baseG + (grass[1] - baseG) * moisture01;
    baseB = baseB + (grass[2] - baseB) * moisture01;
  }

  const safeSlope =
    typeof params.slope === 'number' && Number.isFinite(params.slope) && params.slope > 0
      ? params.slope
      : 0;

  const { start, full } = resolveRockSlopeRange(params.options);
  const slopeNormalized = clamp01((safeSlope - start) / (full - start));
  let rockBlend = smoothstep01(slopeNormalized);

  if (soilType === TERRAIN_SOIL_TYPE.ROCK && rockBlend < 0.5) {
    rockBlend = 1;
  }

  const shadowFactor = 1 - cliffShadowTint * rockBlend;
  const targetRockR = rock[0] * shadowFactor;
  const targetRockG = rock[1] * shadowFactor;
  const targetRockB = rock[2] * shadowFactor;

  const finalR = clamp01(baseR + (targetRockR - baseR) * rockBlend);
  const finalG = clamp01(baseG + (targetRockG - baseG) * rockBlend);
  const finalB = clamp01(baseB + (targetRockB - baseB) * rockBlend);

  outArray[outOffset] = finalR;
  outArray[outOffset + 1] = finalG;
  outArray[outOffset + 2] = finalB;

  return rockBlend >= 0.5;
}

const _regionNormalScratch: {
  geometry: THREE.BufferGeometry | null;
  grid: LivingTerrainGrid | null;
  dirtyBounds: TerrainDirtyBounds | null | undefined;
} = {
  geometry: null,
  grid: null,
  dirtyBounds: null,
};

const _cellColorScratch: {
  height: number;
  slope: number;
  soilType: TerrainSoilType;
  moisture01: number;
  options: TerrainShadingOptions | undefined;
  outArray: Float32Array | null;
  outOffset: number;
} = {
  height: 0,
  slope: 0,
  soilType: TERRAIN_SOIL_TYPE.DRY_SOIL,
  moisture01: 0,
  options: undefined,
  outArray: null,
  outOffset: 0,
};

function writeShadingSyncResult(
  outResult: TerrainShadingSyncResult | undefined,
  updatedVertexCount: number,
  rockVertexCount: number,
): TerrainShadingSyncResult {
  if (outResult) {
    outResult.updatedVertexCount = updatedVertexCount;
    outResult.rockVertexCount = rockVertexCount;
    return outResult;
  }
  return { updatedVertexCount, rockVertexCount };
}

/**
 * Updates both `normal` and `color` attributes in-place with zero per-vertex allocations,
 * marks `normalAttr.needsUpdate = true` and `colorAttr.needsUpdate = true`,
 * and populates optional `outResult` (or returns a result object for legacy callers).
 */
export function syncTerrainNormalsAndColors(
  params: SyncTerrainNormalsAndColorsParams,
  outResult?: TerrainShadingSyncResult,
): TerrainShadingSyncResult {
  const geometry = params?.geometry;
  const grid = params?.grid;

  if (!geometry || !grid || !grid.heights) {
    return writeShadingSyncResult(outResult, 0, 0);
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellCount = width * height;
  if (width <= 0 || height <= 0 || grid.heights.length < cellCount) {
    return writeShadingSyncResult(outResult, 0, 0);
  }

  const normalAttr = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;

  if (
    !normalAttr ||
    !(normalAttr.array instanceof Float32Array) ||
    !colorAttr ||
    !(colorAttr.array instanceof Float32Array)
  ) {
    return writeShadingSyncResult(outResult, 0, 0);
  }

  const normalArray = normalAttr.array;
  const colorArray = colorAttr.array;
  if (normalArray.length < cellCount * 3 || colorArray.length < cellCount * 3) {
    return writeShadingSyncResult(outResult, 0, 0);
  }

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

    const orderedMinX = Math.min(rawMinX, rawMaxX) - 1;
    const orderedMaxX = Math.max(rawMinX, rawMaxX) + 1;
    const orderedMinZ = Math.min(rawMinZ, rawMaxZ) - 1;
    const orderedMaxZ = Math.max(rawMinZ, rawMaxZ) + 1;

    if (
      orderedMaxX < 0 ||
      orderedMinX >= width ||
      orderedMaxZ < 0 ||
      orderedMinZ >= height
    ) {
      return writeShadingSyncResult(outResult, 0, 0);
    }

    minX = clampCoord(orderedMinX, 0, width - 1);
    maxX = clampCoord(orderedMaxX, 0, width - 1);
    minZ = clampCoord(orderedMinZ, 0, height - 1);
    maxZ = clampCoord(orderedMaxZ, 0, height - 1);
  }

  _regionNormalScratch.geometry = geometry;
  _regionNormalScratch.grid = grid;
  _regionNormalScratch.dirtyBounds = dirty;
  const updatedVertexCount = computeTerrainRegionNormals(
    _regionNormalScratch as ComputeTerrainRegionNormalsParams,
  );
  _regionNormalScratch.geometry = null;
  _regionNormalScratch.grid = null;
  _regionNormalScratch.dirtyBounds = null;

  if (updatedVertexCount <= 0) {
    return writeShadingSyncResult(outResult, 0, 0);
  }

  const cellSize = resolveSafeCellSize(grid);
  const heights = grid.heights;
  const slopes = grid.slopes;
  const soilTypes = grid.soilTypes;
  const moistureGrid =
    params.moistureGrid instanceof Float32Array ? params.moistureGrid : null;

  let rockVertexCount = 0;
  _cellColorScratch.options = params.options;
  _cellColorScratch.outArray = colorArray;

  try {
    for (let z = minZ; z <= maxZ; z += 1) {
      const rowOffset = z * width;
      const zPrev = z > 0 ? z - 1 : z;
      const zNext = z < height - 1 ? z + 1 : z;
      const dzSpan = (zNext - zPrev) * cellSize;

      for (let x = minX; x <= maxX; x += 1) {
        const idx = rowOffset + x;
        const vOffset = idx * 3;
        const xPrev = x > 0 ? x - 1 : x;
        const xNext = x < width - 1 ? x + 1 : x;
        const dxSpan = (xNext - xPrev) * cellSize;

        const hCenter = heights[idx];
        const safeHeight = Number.isFinite(hCenter) ? hCenter : 0;

        const hLeft = heights[rowOffset + xPrev];
        const hRight = heights[rowOffset + xNext];
        const hDown = heights[zPrev * width + x];
        const hUp = heights[zNext * width + x];

        const safeLeft = Number.isFinite(hLeft) ? hLeft : 0;
        const safeRight = Number.isFinite(hRight) ? hRight : 0;
        const safeDown = Number.isFinite(hDown) ? hDown : 0;
        const safeUp = Number.isFinite(hUp) ? hUp : 0;

        const dhdx = dxSpan > 0 ? (safeRight - safeLeft) / dxSpan : 0;
        const dhdz = dzSpan > 0 ? (safeUp - safeDown) / dzSpan : 0;
        const computedSlope = Math.hypot(dhdx, dhdz);
        const storedSlope =
          slopes && idx < slopes.length && Number.isFinite(slopes[idx]) ? slopes[idx] : 0;
        const effectiveSlope =
          Number.isFinite(computedSlope) && computedSlope > 0
            ? computedSlope
            : storedSlope;

        const rawSoil =
          soilTypes && idx < soilTypes.length
            ? (soilTypes[idx] as TerrainSoilType)
            : TERRAIN_SOIL_TYPE.DRY_SOIL;

        const moisture01 =
          moistureGrid && idx < moistureGrid.length && Number.isFinite(moistureGrid[idx])
            ? moistureGrid[idx]
            : 0;

        _cellColorScratch.height = safeHeight;
        _cellColorScratch.slope = effectiveSlope;
        _cellColorScratch.soilType = rawSoil;
        _cellColorScratch.moisture01 = moisture01;
        _cellColorScratch.outOffset = vOffset;

        const isRock = writeCellTerrainColor(
          _cellColorScratch as WriteCellTerrainColorParams,
        );

        if (isRock) {
          rockVertexCount += 1;
        }
      }
    }
  } finally {
    _cellColorScratch.options = undefined;
    _cellColorScratch.outArray = null;
  }

  colorAttr.needsUpdate = true;

  return writeShadingSyncResult(outResult, updatedVertexCount, rockVertexCount);
}
