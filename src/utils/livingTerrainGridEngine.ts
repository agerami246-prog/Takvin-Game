export const TERRAIN_SOIL_TYPE = {
  DRY_SOIL: 0,
  GRASS: 1,
  ROCK: 2,
  SAND: 3,
  SNOW: 4,
} as const;

export type TerrainSoilType = 0 | 1 | 2 | 3 | 4;

export const MIN_TERRAIN_GRID_SIZE = 8;
export const DEFAULT_TERRAIN_GRID_SIZE = 32;
export const MAX_TERRAIN_GRID_SIZE = 48;

export const DEFAULT_TERRAIN_CELL_SIZE = 1;
export const DEFAULT_MIN_TERRAIN_HEIGHT = -12;
export const DEFAULT_MAX_TERRAIN_HEIGHT = 24;
export const DEFAULT_ROCK_SLOPE_THRESHOLD = 0.65;

export interface LivingTerrainGrid {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  readonly minHeight: number;
  readonly maxHeight: number;
  readonly heights: Float32Array;
  readonly slopes: Float32Array;
  readonly soilTypes: Uint8Array;
}

export interface CreateLivingTerrainGridParams {
  width?: number;
  height?: number;
  cellSize?: number;
  minHeight?: number;
  maxHeight?: number;
  initialHeight?: number;
}

export interface TerrainGridSummary {
  cellCount: number;
  minHeight: number;
  maxHeight: number;
  avgHeight: number;
  rockRatio01: number;
}

function clampGridSize(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.round(value);
  if (rounded < MIN_TERRAIN_GRID_SIZE) return MIN_TERRAIN_GRID_SIZE;
  if (rounded > MAX_TERRAIN_GRID_SIZE) return MAX_TERRAIN_GRID_SIZE;
  return rounded;
}

function sanitizePositiveNumber(value: unknown, fallback: number, min = 0.1, max = 100): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function clampFinite(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function isFlatSoilType(soil: number): boolean {
  return (
    soil === TERRAIN_SOIL_TYPE.DRY_SOIL ||
    soil === TERRAIN_SOIL_TYPE.GRASS ||
    soil === TERRAIN_SOIL_TYPE.SAND ||
    soil === TERRAIN_SOIL_TYPE.SNOW
  );
}

export function createLivingTerrainGrid(params?: CreateLivingTerrainGridParams): LivingTerrainGrid {
  const width = clampGridSize(params?.width, DEFAULT_TERRAIN_GRID_SIZE);
  const height = clampGridSize(params?.height, width);
  const cellSize = sanitizePositiveNumber(params?.cellSize, DEFAULT_TERRAIN_CELL_SIZE);

  const rawMin =
    typeof params?.minHeight === 'number' && Number.isFinite(params.minHeight)
      ? params.minHeight
      : DEFAULT_MIN_TERRAIN_HEIGHT;
  const rawMax =
    typeof params?.maxHeight === 'number' && Number.isFinite(params.maxHeight)
      ? params.maxHeight
      : DEFAULT_MAX_TERRAIN_HEIGHT;

  const minHeight = Math.min(rawMin, rawMax);
  const maxHeight = Math.max(rawMin, rawMax);

  const rawInitial =
    typeof params?.initialHeight === 'number' && Number.isFinite(params.initialHeight)
      ? params.initialHeight
      : 0;
  const initialHeight = clampFinite(rawInitial, minHeight, maxHeight);

  const cellCount = width * height;
  const heights = new Float32Array(cellCount);
  const slopes = new Float32Array(cellCount);
  const soilTypes = new Uint8Array(cellCount);

  if (initialHeight !== 0) {
    heights.fill(initialHeight);
  }
  soilTypes.fill(TERRAIN_SOIL_TYPE.DRY_SOIL);

  return {
    width,
    height,
    cellSize,
    minHeight,
    maxHeight,
    heights,
    slopes,
    soilTypes,
  };
}

export function getTerrainCellIndex(grid: LivingTerrainGrid, x: number, z: number): number {
  if (!grid || typeof x !== 'number' || !Number.isFinite(x) || typeof z !== 'number' || !Number.isFinite(z)) {
    return -1;
  }
  const width = grid.width | 0;
  const height = grid.height | 0;
  if (width <= 0 || height <= 0) {
    return -1;
  }
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  if (ix < 0 || ix >= width || iz < 0 || iz >= height) {
    return -1;
  }
  return iz * width + ix;
}

export function getTerrainHeight(grid: LivingTerrainGrid, x: number, z: number): number {
  const index = getTerrainCellIndex(grid, x, z);
  if (index < 0 || !grid.heights || index >= grid.heights.length) {
    return 0;
  }
  const value = grid.heights[index];
  return Number.isFinite(value) ? value : 0;
}

export function setTerrainHeight(
  grid: LivingTerrainGrid,
  x: number,
  z: number,
  nextHeight: number,
): boolean {
  if (typeof nextHeight !== 'number' || !Number.isFinite(nextHeight)) {
    return false;
  }
  const index = getTerrainCellIndex(grid, x, z);
  if (index < 0 || !grid.heights || index >= grid.heights.length) {
    return false;
  }
  const minH = Number.isFinite(grid.minHeight) ? grid.minHeight : DEFAULT_MIN_TERRAIN_HEIGHT;
  const maxH = Number.isFinite(grid.maxHeight) ? grid.maxHeight : DEFAULT_MAX_TERRAIN_HEIGHT;
  const lo = Math.min(minH, maxH);
  const hi = Math.max(minH, maxH);
  grid.heights[index] = clampFinite(nextHeight, lo, hi);
  return true;
}

export function recomputeTerrainSlopesAndSoil(
  grid: LivingTerrainGrid,
  rockSlopeThreshold = DEFAULT_ROCK_SLOPE_THRESHOLD,
): void {
  if (!grid || !grid.heights || !grid.slopes || !grid.soilTypes) {
    return;
  }
  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellCount = width * height;
  if (
    width <= 0 ||
    height <= 0 ||
    grid.heights.length < cellCount ||
    grid.slopes.length < cellCount ||
    grid.soilTypes.length < cellCount
  ) {
    return;
  }

  const threshold =
    typeof rockSlopeThreshold === 'number' && Number.isFinite(rockSlopeThreshold) && rockSlopeThreshold > 0
      ? rockSlopeThreshold
      : DEFAULT_ROCK_SLOPE_THRESHOLD;
  const cellSize =
    typeof grid.cellSize === 'number' && Number.isFinite(grid.cellSize) && grid.cellSize > 0
      ? grid.cellSize
      : DEFAULT_TERRAIN_CELL_SIZE;

  const heights = grid.heights;
  const slopes = grid.slopes;
  const soilTypes = grid.soilTypes;

  for (let z = 0; z < height; z += 1) {
    const rowOffset = z * width;
    const zPrev = z > 0 ? z - 1 : z;
    const zNext = z < height - 1 ? z + 1 : z;
    const dzSpan = (zNext - zPrev) * cellSize;

    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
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
      const slope = Math.hypot(dhdx, dhdz);
      const safeSlope = Number.isFinite(slope) ? slope : 0;

      slopes[idx] = safeSlope;

      const currentSoil = soilTypes[idx];
      if (safeSlope >= threshold) {
        soilTypes[idx] = TERRAIN_SOIL_TYPE.ROCK;
      } else if (currentSoil === TERRAIN_SOIL_TYPE.ROCK || !isFlatSoilType(currentSoil)) {
        soilTypes[idx] = TERRAIN_SOIL_TYPE.DRY_SOIL;
      }
    }
  }
}

export function summarizeTerrainGrid(grid: LivingTerrainGrid): TerrainGridSummary {
  if (!grid || !grid.heights || !grid.soilTypes) {
    return {
      cellCount: 0,
      minHeight: 0,
      maxHeight: 0,
      avgHeight: 0,
      rockRatio01: 0,
    };
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  const expectedCount = width > 0 && height > 0 ? width * height : 0;
  const cellCount = Math.min(expectedCount, grid.heights.length, grid.soilTypes.length);

  if (cellCount <= 0) {
    return {
      cellCount: 0,
      minHeight: 0,
      maxHeight: 0,
      avgHeight: 0,
      rockRatio01: 0,
    };
  }

  let minHeight = Infinity;
  let maxHeight = -Infinity;
  let sumHeight = 0;
  let rockCount = 0;

  for (let i = 0; i < cellCount; i += 1) {
    const rawH = grid.heights[i];
    const h = Number.isFinite(rawH) ? rawH : 0;
    if (h < minHeight) minHeight = h;
    if (h > maxHeight) maxHeight = h;
    sumHeight += h;
    if (grid.soilTypes[i] === TERRAIN_SOIL_TYPE.ROCK) {
      rockCount += 1;
    }
  }

  if (!Number.isFinite(minHeight)) minHeight = 0;
  if (!Number.isFinite(maxHeight)) maxHeight = 0;
  const avgHeight = Number.isFinite(sumHeight / cellCount) ? sumHeight / cellCount : 0;
  const rockRatio01 = clampFinite(rockCount / cellCount, 0, 1);

  return {
    cellCount,
    minHeight,
    maxHeight,
    avgHeight,
    rockRatio01,
  };
}
