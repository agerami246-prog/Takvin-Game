import {
  DEFAULT_ROCK_SLOPE_THRESHOLD,
  DEFAULT_TERRAIN_CELL_SIZE,
  DEFAULT_TERRAIN_GRID_SIZE,
  LivingTerrainGrid,
  TERRAIN_SOIL_TYPE,
  createLivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
} from './livingTerrainGridEngine';

export type TerrainPresetId = 'terraced_plateau' | 'arid_island' | 'central_valley';

export interface TerrainPresetSpec {
  id: TerrainPresetId;
  titleFa: string;
  descriptionFa: string;
  defaultSeaLevel: number;
  terraceSteps: number;
}

export interface GenerateLivingTerrainPresetParams {
  presetId: TerrainPresetId;
  width?: number;
  height?: number;
  cellSize?: number;
  seed?: number;
}

export interface SpringAnchorPoint {
  x: number;
  z: number;
  height: number;
}

export const DEFAULT_TERRAIN_PRESET_SEED = 1337;
export const COASTAL_SAND_MAX_HEIGHT = 0.65;
export const HIGH_PEAK_SNOW_MIN_HEIGHT = 11.2;

export const LIVING_TERRAIN_PRESETS: readonly TerrainPresetSpec[] = [
  {
    id: 'terraced_plateau',
    titleFa: 'فلات طبقاتی',
    descriptionFa: 'سه طبقه صخره‌ای پلکانی با لبه‌های تند، ایده‌آل برای آبشارهای چندطبقه و هدایت جویبارها.',
    defaultSeaLevel: 0,
    terraceSteps: 3,
  },
  {
    id: 'arid_island',
    titleFa: 'جزیره خشک',
    descriptionFa: 'مرکز صخره‌ای مرتفع با سواحل شنی ملایم در اطراف، آماده برای سرسبزسازی شعاعی از مرکز.',
    defaultSeaLevel: 0.4,
    terraceSteps: 4,
  },
  {
    id: 'central_valley',
    titleFa: 'دره مرکزی',
    descriptionFa: 'دیواره‌های کوهستانی پلکانی در اطراف و حوضچه فرورفته مرکزی برای تشکیل دریاچه طبیعی.',
    defaultSeaLevel: -0.2,
    terraceSteps: 4,
  },
] as const;

function sanitizeSeed(seed: unknown): number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return DEFAULT_TERRAIN_PRESET_SEED;
  }
  return Math.trunc(seed) | 0;
}

function sanitizePresetId(presetId: unknown): TerrainPresetId {
  if (presetId === 'terraced_plateau' || presetId === 'arid_island' || presetId === 'central_valley') {
    return presetId;
  }
  return 'terraced_plateau';
}

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function smoothstep01(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/**
 * Pure deterministic integer hash -> [0, 1] with zero external dependencies or Math.random().
 */
function hashGrid2D(ix: number, iz: number, seed: number): number {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return (h & 0x00ffffff) / 0x01000000;
}

/**
 * Pure deterministic 2D value noise in [-1, 1].
 */
function sampleValueNoise2D(x: number, z: number, seed: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(z)) {
    return 0;
  }
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = smoothstep01(x - x0);
  const fz = smoothstep01(z - z0);

  const n00 = hashGrid2D(x0, z0, seed);
  const n10 = hashGrid2D(x0 + 1, z0, seed);
  const n01 = hashGrid2D(x0, z0 + 1, seed);
  const n11 = hashGrid2D(x0 + 1, z0 + 1, seed);

  const nx0 = n00 + (n10 - n00) * fx;
  const nx1 = n01 + (n11 - n01) * fx;
  const n = nx0 + (nx1 - nx0) * fz;
  return n * 2 - 1;
}

/**
 * Quantizes normalized elevation [0, 1] into crisp stepped terraces with controllable cliff sharpness.
 */
function quantizeTerrace01(value01: number, steps: number, sharpness = 0.82): number {
  const safeVal = clamp01(value01);
  const safeSteps = Number.isFinite(steps) && steps >= 1 ? Math.round(steps) : 3;
  const scaled = safeVal * safeSteps;
  const bandIndex = Math.floor(scaled);
  if (bandIndex >= safeSteps) {
    return 1;
  }
  const frac = scaled - bandIndex;
  const k = clamp01(sharpness);
  const plateauPortion = 1 - k * 0.75;
  let steppedFrac = 0;
  if (frac > plateauPortion) {
    const rampT = (frac - plateauPortion) / Math.max(0.05, 1 - plateauPortion);
    steppedFrac = smoothstep01(rampT);
  } else {
    steppedFrac = (frac / Math.max(0.05, plateauPortion)) * 0.08;
  }
  return clamp01((bandIndex + steppedFrac) / safeSteps);
}

/**
 * Non-tearing boundary envelope that smoothly tapers outer cells towards a clean coastal rim.
 */
function computeBoundaryFalloff01(u01: number, v01: number): number {
  const edgeDist = Math.min(u01, 1 - u01, v01, 1 - v01);
  return smoothstep01(edgeDist / 0.16);
}

export function generateLivingTerrainPreset(
  params: GenerateLivingTerrainPresetParams,
): LivingTerrainGrid {
  const presetId = sanitizePresetId(params?.presetId);
  const seed = sanitizeSeed(params?.seed);

  const grid = createLivingTerrainGrid({
    width: params?.width,
    height: params?.height,
    cellSize: params?.cellSize,
  });

  const width = grid.width;
  const height = grid.height;
  const heights = grid.heights;
  const soilTypes = grid.soilTypes;

  const presetSalt =
    presetId === 'terraced_plateau' ? 101 : presetId === 'arid_island' ? 202 : 303;
  const effectiveSeed = (seed ^ Math.imul(presetSalt, 2654435761)) | 0;

  const invW = width > 1 ? 1 / (width - 1) : 0;
  const invH = height > 1 ? 1 / (height - 1) : 0;

  for (let z = 0; z < height; z += 1) {
    const v01 = z * invH;
    const nz = v01 * 2 - 1;
    const rowOffset = z * width;

    for (let x = 0; x < width; x += 1) {
      const u01 = x * invW;
      const nx = u01 * 2 - 1;
      const idx = rowOffset + x;

      const boundaryEnvelope = computeBoundaryFalloff01(u01, v01);
      const n1 = sampleValueNoise2D(u01 * 4.2 + 1.7, v01 * 4.2 + 2.3, effectiveSeed);
      const n2 = sampleValueNoise2D(u01 * 8.5 + 5.1, v01 * 8.5 + 3.9, effectiveSeed + 97);
      const organicWarp = n1 * 0.08 + n2 * 0.035;

      let targetHeight = 0;

      if (presetId === 'terraced_plateau') {
        // Slightly off-center 3-stepped highland plateau for natural multi-tier waterfalls
        const dx = nx + 0.08;
        const dz = nz - 0.06;
        const radial = Math.hypot(dx, dz) + organicWarp;
        const dome01 = clamp01(1 - radial / 0.96);
        const terraced01 = quantizeTerrace01(dome01, 3, 0.88);
        const baseCoast = -0.6;
        const plateauPeak = 11.8;
        const rawElevation = baseCoast + terraced01 * (plateauPeak - baseCoast) + n2 * 0.14;
        targetHeight = -0.8 + (rawElevation + 0.8) * boundaryEnvelope;
      } else if (presetId === 'arid_island') {
        // Raised rocky island core tapering down to a wide sandy coastal perimeter
        const radial = Math.hypot(nx * 1.04, nz * 1.04) + organicWarp * 1.15;
        const islandMask = clamp01(1 - radial / 0.86);
        const coreStep01 = quantizeTerrace01(islandMask, 4, 0.76);
        const ridgeBoost = Math.max(0, 1 - radial / 0.45) * 2.4;
        const rawElevation = -1.6 + coreStep01 * 9.2 + ridgeBoost + n1 * 0.25;
        targetHeight = -1.4 + (rawElevation + 1.4) * boundaryEnvelope;
      } else {
        // 'central_valley': sunken central lake basin framed by high terraced mountain walls
        const radial = Math.hypot(nx, nz) + organicWarp * 0.85;
        // Rim peaks around r ~ 0.62, while r < 0.34 drops into a sunken basin
        const rimProfile01 = clamp01((radial - 0.18) / 0.54);
        const terracedRim01 = quantizeTerrace01(rimProfile01, 4, 0.86);
        const basinDepth = -2.2;
        const mountainHeight = 13.0;
        const rawElevation =
          basinDepth + terracedRim01 * (mountainHeight - basinDepth) + n1 * 0.22;
        const outerTaper = smoothstep01((1.12 - radial) / 0.34);
        targetHeight =
          -0.4 + (rawElevation + 0.4) * Math.min(boundaryEnvelope, outerTaper * 0.92 + 0.08);
      }

      const clampedHeight = Math.max(
        grid.minHeight,
        Math.min(grid.maxHeight, Number.isFinite(targetHeight) ? targetHeight : 0),
      );
      heights[idx] = clampedHeight;
      soilTypes[idx] = TERRAIN_SOIL_TYPE.DRY_SOIL;
    }
  }

  recomputeTerrainSlopesAndSoil(grid, DEFAULT_ROCK_SLOPE_THRESHOLD);

  // Classify non-cliff coastal rim cells as SAND and highest peaks as SNOW with zero object allocations
  const cellCount = width * height;
  for (let i = 0; i < cellCount; i += 1) {
    if (soilTypes[i] === TERRAIN_SOIL_TYPE.ROCK) {
      continue;
    }
    const h = heights[i];
    if (h <= COASTAL_SAND_MAX_HEIGHT) {
      soilTypes[i] = TERRAIN_SOIL_TYPE.SAND;
    } else if (h >= HIGH_PEAK_SNOW_MIN_HEIGHT) {
      soilTypes[i] = TERRAIN_SOIL_TYPE.SNOW;
    }
  }

  return grid;
}

/**
 * Deterministically locates a high, relatively flat interior terrace cell ideal for planting
 * the initial water spring so water cascades down the stepped cliff ledges.
 */
export function findOptimalSpringAnchor(grid: LivingTerrainGrid): SpringAnchorPoint {
  if (!grid || !grid.heights || !grid.slopes) {
    return { x: 0, z: 0, height: 0 };
  }
  const width = grid.width | 0;
  const height = grid.height | 0;
  if (width <= 0 || height <= 0 || grid.heights.length < width * height) {
    return { x: 0, z: 0, height: 0 };
  }

  const margin = width >= 8 && height >= 8 ? 2 : 1;
  const minX = Math.min(margin, Math.max(0, width - 1));
  const maxX = Math.max(minX, width - 1 - margin);
  const minZ = Math.min(margin, Math.max(0, height - 1));
  const maxZ = Math.max(minZ, height - 1 - margin);

  const heights = grid.heights;
  const slopes = grid.slopes;

  let bestX = Math.floor(width / 2);
  let bestZ = Math.floor(height / 2);
  let bestScore = -Infinity;

  for (let z = minZ; z <= maxZ; z += 1) {
    const rowOffset = z * width;
    for (let x = minX; x <= maxX; x += 1) {
      const idx = rowOffset + x;
      const cellH = Number.isFinite(heights[idx]) ? heights[idx] : 0;
      const cellSlope = Number.isFinite(slopes[idx]) ? slopes[idx] : 0;

      // Check local neighborhood drop so the spring sits near a terrace ledge where water can cascade
      let maxDropToNeighbor = 0;
      if (x > 0) {
        const d = cellH - (Number.isFinite(heights[idx - 1]) ? heights[idx - 1] : cellH);
        if (d > maxDropToNeighbor) maxDropToNeighbor = d;
      }
      if (x < width - 1) {
        const d = cellH - (Number.isFinite(heights[idx + 1]) ? heights[idx + 1] : cellH);
        if (d > maxDropToNeighbor) maxDropToNeighbor = d;
      }
      if (z > 0) {
        const d = cellH - (Number.isFinite(heights[idx - width]) ? heights[idx - width] : cellH);
        if (d > maxDropToNeighbor) maxDropToNeighbor = d;
      }
      if (z < height - 1) {
        const d = cellH - (Number.isFinite(heights[idx + width]) ? heights[idx + width] : cellH);
        if (d > maxDropToNeighbor) maxDropToNeighbor = d;
      }

      // Favor high elevation, relatively flat terrace footing, and a nearby downhill drop
      const flatnessPenalty =
        cellSlope > DEFAULT_ROCK_SLOPE_THRESHOLD ? cellSlope * 4.5 : cellSlope * 1.2;
      const score = cellH * 2.0 - flatnessPenalty + Math.min(maxDropToNeighbor, 4.0) * 0.75;

      if (score > bestScore) {
        bestScore = score;
        bestX = x;
        bestZ = z;
      }
    }
  }

  const bestIdx = bestZ * width + bestX;
  const rawBestHeight = heights[bestIdx];
  return {
    x: bestX,
    z: bestZ,
    height: Number.isFinite(rawBestHeight) ? rawBestHeight : 0,
  };
}
