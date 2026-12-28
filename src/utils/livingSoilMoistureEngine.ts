import * as THREE from 'three';
import {
  DEFAULT_ROCK_SLOPE_THRESHOLD,
  LivingTerrainGrid,
  TERRAIN_SOIL_TYPE,
} from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const MAX_MOISTURE_DELTA_SEC = 0.25;
export const DEFAULT_MOISTURE_ABSORPTION_RATE = 2.6;
export const DEFAULT_MOISTURE_DIFFUSION_RATE = 1.35;
export const DEFAULT_MOISTURE_EVAPORATION_RATE = 0.14;
export const DEFAULT_WATERFALL_MIST_HYDRATION_RATE = 2.1;
export const DEFAULT_WATER_HYDRATION_DEPTH = 0.015;
export const DEFAULT_FLORA_MOISTURE_THRESHOLD = 0.26;
export const DEFAULT_FLORA_MAX_SLOPE = 0.72;
export const DEFAULT_FLORA_MAX_WATER_DEPTH = 0.005;
export const DEFAULT_FLORA_WATER_CLEARANCE = 0.15;
export const DEFAULT_BLOSSOM_SPROUT_THRESHOLD = 0.54;
export const DEFAULT_SPROUT_SPRING_STIFFNESS = 26;
export const DEFAULT_SPROUT_SPRING_DAMPING = 7.2;

export const MAX_SHORELINE_FLORA_CELLS = 192;
export const GRASS_TUFTS_PER_CELL = 3;
export const BLOSSOMS_PER_CELL = 1;

export interface LivingSoilMoistureState {
  readonly width: number;
  readonly height: number;
  moisture: Float32Array;
  nextMoisture: Float32Array;
  sproutProgress: Float32Array;
  sproutVelocity: Float32Array;
  floraCellX: Int32Array;
  floraCellZ: Int32Array;
  floraCount: number;
  wetCellCount: number;
  lushCellCount: number;
  tick: number;
}

export interface StepLivingSoilMoistureOptions {
  absorptionRate?: number;
  diffusionRate?: number;
  evaporationRate?: number;
  waterfallMistHydrationRate?: number;
  waterHydrationDepth?: number;
  floraMoistureThreshold?: number;
  maxFloraSlope?: number;
  maxFloraWaterDepth?: number;
  /** Optional basin water surface elevation; flora requires terrainHeight > waterLevel + clearance. */
  waterLevel?: number;
  /** Minimum dry vertical clearance above water surface (default 0.15). */
  minTerrainAboveWaterMargin?: number;
  rockSlopeThreshold?: number;
  sproutStiffness?: number;
  sproutDamping?: number;
  maxDeltaSec?: number;
}

export interface WriteShorelineFloraOptions {
  prefersReducedMotion?: boolean;
  swayAmplitude?: number;
  swaySpeed?: number;
  blossomSproutThreshold?: number;
  /** Optional water flow state used to reject jittered tufts over or near standing water. */
  flow?: LivingWaterFlowState | null;
  /** Optional explicit basin water surface elevation. */
  waterLevel?: number;
  /** Minimum dry vertical clearance above water surface (default 0.15). */
  minTerrainAboveWaterMargin?: number;
}

export interface LivingSoilMoistureSummary {
  wetCellCount: number;
  lushCellCount: number;
  floraCount: number;
  averageMoisture01: number;
}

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

/** Deterministic integer hash mapped into [0, 1) with zero allocations. */
function hashCellUnit(x: number, z: number, salt: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

/** Zero-allocation bilinear terrain height sampler at world coordinates. */
function sampleBilinearGridHeight(
  grid: LivingTerrainGrid,
  worldX: number,
  worldZ: number,
  cellSize: number,
  halfSpanX: number,
  halfSpanZ: number,
): number {
  const width = grid.width | 0;
  const height = grid.height | 0;
  if (width < 2 || height < 2) {
    const h0 = grid.heights[0];
    return Number.isFinite(h0) ? h0 : 0;
  }
  const gx = clampRange((worldX + halfSpanX) / cellSize, 0, width - 1);
  const gz = clampRange((worldZ + halfSpanZ) / cellSize, 0, height - 1);
  const x0 = Math.min(width - 2, Math.floor(gx));
  const z0 = Math.min(height - 2, Math.floor(gz));
  const x1 = x0 + 1;
  const z1 = z0 + 1;
  const fx = gx - x0;
  const fz = gz - z0;
  const heights = grid.heights;
  const h00 = heights[z0 * width + x0];
  const h10 = heights[z0 * width + x1];
  const h01 = heights[z1 * width + x0];
  const h11 = heights[z1 * width + x1];
  const s00 = Number.isFinite(h00) ? h00 : 0;
  const s10 = Number.isFinite(h10) ? h10 : s00;
  const s01 = Number.isFinite(h01) ? h01 : s00;
  const s11 = Number.isFinite(h11) ? h11 : s00;
  const hx0 = s00 + (s10 - s00) * fx;
  const hx1 = s01 + (s11 - s01) * fx;
  const result = hx0 + (hx1 - hx0) * fz;
  return Number.isFinite(result) ? result : s00;
}

/**
 * Checks whether a jittered world coordinate sits cleanly on dry land above water:
 * requires sampled terrainHeight > effectiveWaterLevel + clearance and no standing water.
 */
function isWorldPointDryAboveWater(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState | null | undefined,
  worldX: number,
  worldZ: number,
  sampledTerrainY: number,
  cellSize: number,
  halfSpanX: number,
  halfSpanZ: number,
  explicitWaterLevel: number,
  clearance: number,
): boolean {
  if (!Number.isFinite(sampledTerrainY)) return false;
  if (Number.isFinite(explicitWaterLevel) && sampledTerrainY <= explicitWaterLevel + clearance) {
    return false;
  }
  if (
    !flow ||
    !flow.waterDepth ||
    flow.width !== grid.width ||
    flow.height !== grid.height
  ) {
    return true;
  }
  const width = grid.width | 0;
  const height = grid.height | 0;
  if (width < 2 || height < 2) return true;

  const gx = clampRange((worldX + halfSpanX) / cellSize, 0, width - 1);
  const gz = clampRange((worldZ + halfSpanZ) / cellSize, 0, height - 1);
  const x0 = Math.min(width - 2, Math.floor(gx));
  const z0 = Math.min(height - 2, Math.floor(gz));
  const x1 = x0 + 1;
  const z1 = z0 + 1;
  const fx = gx - x0;
  const fz = gz - z0;

  const i00 = z0 * width + x0;
  const i10 = z0 * width + x1;
  const i01 = z1 * width + x0;
  const i11 = z1 * width + x1;

  const d00 = Number.isFinite(flow.waterDepth[i00]) && flow.waterDepth[i00] > 0 ? flow.waterDepth[i00] : 0;
  const d10 = Number.isFinite(flow.waterDepth[i10]) && flow.waterDepth[i10] > 0 ? flow.waterDepth[i10] : 0;
  const d01 = Number.isFinite(flow.waterDepth[i01]) && flow.waterDepth[i01] > 0 ? flow.waterDepth[i01] : 0;
  const d11 = Number.isFinite(flow.waterDepth[i11]) && flow.waterDepth[i11] > 0 ? flow.waterDepth[i11] : 0;

  const wx0 = d00 + (d10 - d00) * fx;
  const wx1 = d01 + (d11 - d01) * fx;
  const interpDepth = wx0 + (wx1 - wx0) * fz;
  if (interpDepth > 0.005) return false;

  // Reject any point below an adjacent wet basin surface + clearance
  let localWaterSurface = Number.NEGATIVE_INFINITY;
  if (d00 > 0.014 && Number.isFinite(grid.heights[i00])) {
    const ws = grid.heights[i00] + d00;
    if (ws > localWaterSurface) localWaterSurface = ws;
  }
  if (d10 > 0.014 && Number.isFinite(grid.heights[i10])) {
    const ws = grid.heights[i10] + d10;
    if (ws > localWaterSurface) localWaterSurface = ws;
  }
  if (d01 > 0.014 && Number.isFinite(grid.heights[i01])) {
    const ws = grid.heights[i01] + d01;
    if (ws > localWaterSurface) localWaterSurface = ws;
  }
  if (d11 > 0.014 && Number.isFinite(grid.heights[i11])) {
    const ws = grid.heights[i11] + d11;
    if (ws > localWaterSurface) localWaterSurface = ws;
  }
  if (localWaterSurface > Number.NEGATIVE_INFINITY && sampledTerrainY <= localWaterSurface + clearance) {
    return false;
  }
  return true;
}

/** Writes a bottom-pivoted transform matrix (yaw + wind pitch/roll + non-uniform scale) directly into a Float32Array. */
function writeFloraMatrix(
  matrices: Float32Array,
  instanceIndex: number,
  x: number,
  y: number,
  z: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
  yaw: number,
  tiltX: number,
  tiltZ: number,
): void {
  const offset = instanceIndex * MATRIX_ELEMENT_COUNT;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cx = Math.cos(tiltX);
  const sx = Math.sin(tiltX);
  const cz = Math.cos(tiltZ);
  const sz = Math.sin(tiltZ);

  // R = Ry(yaw) * Rz(tiltZ) * Rx(tiltX)
  const r00 = cy * cz;
  const r01 = cy * (-sz * cx) + sy * sx;
  const r02 = cy * (sz * sx) + sy * cx;

  const r10 = sz;
  const r11 = cz * cx;
  const r12 = -cz * sx;

  const r20 = -sy * cz;
  const r21 = sy * (sz * cx) + cy * sx;
  const r22 = -sy * (sz * sx) + cy * cx;

  matrices[offset] = r00 * scaleX;
  matrices[offset + 1] = r10 * scaleX;
  matrices[offset + 2] = r20 * scaleX;
  matrices[offset + 3] = 0;

  matrices[offset + 4] = r01 * scaleY;
  matrices[offset + 5] = r11 * scaleY;
  matrices[offset + 6] = r21 * scaleY;
  matrices[offset + 7] = 0;

  matrices[offset + 8] = r02 * scaleZ;
  matrices[offset + 9] = r12 * scaleZ;
  matrices[offset + 10] = r22 * scaleZ;
  matrices[offset + 11] = 0;

  matrices[offset + 12] = x;
  matrices[offset + 13] = y;
  matrices[offset + 14] = z;
  matrices[offset + 15] = 1;
}

export function createLivingSoilMoistureState(
  grid: LivingTerrainGrid,
): LivingSoilMoistureState {
  const width = Number.isFinite(grid?.width) ? Math.max(0, Math.trunc(grid.width)) : 0;
  const height = Number.isFinite(grid?.height) ? Math.max(0, Math.trunc(grid.height)) : 0;
  const cellCount = width * height;
  const floraCapacity = Math.min(MAX_SHORELINE_FLORA_CELLS, Math.max(1, cellCount));

  return {
    width,
    height,
    moisture: new Float32Array(cellCount),
    nextMoisture: new Float32Array(cellCount),
    sproutProgress: new Float32Array(cellCount),
    sproutVelocity: new Float32Array(cellCount),
    floraCellX: new Int32Array(floraCapacity),
    floraCellZ: new Int32Array(floraCapacity),
    floraCount: 0,
    wetCellCount: 0,
    lushCellCount: 0,
    tick: 0,
  };
}

export function resetLivingSoilMoistureState(
  state: LivingSoilMoistureState | null,
): void {
  if (!state) return;
  state.moisture.fill(0);
  state.nextMoisture.fill(0);
  state.sproutProgress.fill(0);
  state.sproutVelocity.fill(0);
  state.floraCellX.fill(0);
  state.floraCellZ.fill(0);
  state.floraCount = 0;
  state.wetCellCount = 0;
  state.lushCellCount = 0;
  state.tick = 0;
}

export function disposeLivingSoilMoistureState(
  state: LivingSoilMoistureState | null,
): void {
  resetLivingSoilMoistureState(state);
}

export function disposeLivingSoilMoistureResources(
  grassGeometry?: THREE.BufferGeometry | null,
  grassMaterial?: THREE.Material | null,
  blossomGeometry?: THREE.BufferGeometry | null,
  blossomMaterial?: THREE.Material | null,
): void {
  if (grassGeometry && typeof grassGeometry.dispose === 'function') grassGeometry.dispose();
  if (grassMaterial && typeof grassMaterial.dispose === 'function') grassMaterial.dispose();
  if (blossomGeometry && typeof blossomGeometry.dispose === 'function') blossomGeometry.dispose();
  if (blossomMaterial && typeof blossomMaterial.dispose === 'function') blossomMaterial.dispose();
}

export function getLivingSoilMoisture(
  state: LivingSoilMoistureState | null,
  x: number,
  z: number,
): number {
  if (!state || !Number.isInteger(x) || !Number.isInteger(z)) return 0;
  if (x < 0 || z < 0 || x >= state.width || z >= state.height) return 0;
  const value = state.moisture[z * state.width + x];
  return clamp01(value);
}

export function setLivingSoilMoisture(
  state: LivingSoilMoistureState | null,
  x: number,
  z: number,
  moisture01: number,
): boolean {
  if (!state || !Number.isInteger(x) || !Number.isInteger(z) || !Number.isFinite(moisture01)) {
    return false;
  }
  if (x < 0 || z < 0 || x >= state.width || z >= state.height) return false;
  state.moisture[z * state.width + x] = clamp01(moisture01);
  return true;
}

function hydrateWaterfallSprayCell(
  nextMoisture: Float32Array,
  width: number,
  height: number,
  x: number,
  z: number,
  boost: number,
): void {
  if (x < 0 || z < 0 || x >= width || z >= height) return;
  const idx = z * width + x;
  nextMoisture[idx] = clamp01(nextMoisture[idx] + boost);
}

/**
 * Advances one deterministic, zero-allocation tick of soil moisture absorption,
 * lateral diffusion, slope-aware retention, evaporation, and spring-in shoreline flora growth.
 */
export function stepLivingSoilMoisture(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  state: LivingSoilMoistureState,
  deltaSec: number,
  options?: StepLivingSoilMoistureOptions,
): boolean {
  if (
    !grid ||
    !flow ||
    !state ||
    grid.width !== state.width ||
    grid.height !== state.height ||
    flow.width !== state.width ||
    flow.height !== state.height ||
    !Number.isFinite(deltaSec) ||
    deltaSec <= 0
  ) {
    return false;
  }

  const width = state.width | 0;
  const height = state.height | 0;
  const cellCount = width * height;
  if (
    cellCount <= 0 ||
    grid.heights.length < cellCount ||
    grid.slopes.length < cellCount ||
    grid.soilTypes.length < cellCount ||
    flow.waterDepth.length < cellCount ||
    state.moisture.length < cellCount ||
    state.nextMoisture.length < cellCount ||
    state.sproutProgress.length < cellCount ||
    state.sproutVelocity.length < cellCount
  ) {
    return false;
  }

  const maxDelta = sanitizePositive(options?.maxDeltaSec, MAX_MOISTURE_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDelta);

  const absorptionRate = sanitizePositive(
    options?.absorptionRate,
    DEFAULT_MOISTURE_ABSORPTION_RATE,
  );
  const diffusionRate = sanitizeNonNegative(
    options?.diffusionRate,
    DEFAULT_MOISTURE_DIFFUSION_RATE,
    10,
  );
  const evaporationRate = sanitizeNonNegative(
    options?.evaporationRate,
    DEFAULT_MOISTURE_EVAPORATION_RATE,
    10,
  );
  const waterfallMistRate = sanitizeNonNegative(
    options?.waterfallMistHydrationRate,
    DEFAULT_WATERFALL_MIST_HYDRATION_RATE,
    20,
  );
  const waterHydrationDepth = sanitizePositive(
    options?.waterHydrationDepth,
    DEFAULT_WATER_HYDRATION_DEPTH,
    10,
  );
  const floraThreshold = clampRange(
    options?.floraMoistureThreshold ?? DEFAULT_FLORA_MOISTURE_THRESHOLD,
    0.05,
    0.95,
  );
  const maxFloraSlope = sanitizePositive(options?.maxFloraSlope, DEFAULT_FLORA_MAX_SLOPE, 10);
  const maxFloraWaterDepth = sanitizeNonNegative(
    options?.maxFloraWaterDepth,
    DEFAULT_FLORA_MAX_WATER_DEPTH,
    10,
  );
  const explicitWaterLevel =
    typeof options?.waterLevel === 'number' && Number.isFinite(options.waterLevel)
      ? options.waterLevel
      : Number.NEGATIVE_INFINITY;
  const waterClearance = sanitizeNonNegative(
    options?.minTerrainAboveWaterMargin,
    DEFAULT_FLORA_WATER_CLEARANCE,
    5,
  );
  const rockSlopeThreshold = sanitizePositive(
    options?.rockSlopeThreshold,
    DEFAULT_ROCK_SLOPE_THRESHOLD,
    10,
  );
  const springStiffness = sanitizePositive(
    options?.sproutStiffness,
    DEFAULT_SPROUT_SPRING_STIFFNESS,
    200,
  );
  const springDamping = sanitizePositive(
    options?.sproutDamping,
    DEFAULT_SPROUT_SPRING_DAMPING,
    50,
  );

  const moisture = state.moisture;
  const nextMoisture = state.nextMoisture;
  const sproutProgress = state.sproutProgress;
  const sproutVelocity = state.sproutVelocity;
  const waterDepth = flow.waterDepth;
  const heights = grid.heights;
  const slopes = grid.slopes;
  const soilTypes = grid.soilTypes;

  const absorbAlpha = clamp01(1 - Math.exp(-absorptionRate * dt));
  const diffAlpha = clampRange(diffusionRate * dt * 0.25, 0, 0.22);
  const evapFactor = Math.exp(-evaporationRate * dt);

  // Pass 1: absorption from active water + 4-neighbor lateral diffusion + slope-aware drying
  for (let z = 0; z < height; z += 1) {
    const rowOffset = z * width;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      const cur = clamp01(moisture[idx]);
      const rawDepth = waterDepth[idx];
      const depth = Number.isFinite(rawDepth) && rawDepth > 0 ? rawDepth : 0;
      const rawSlope = slopes[idx];
      const slope = Number.isFinite(rawSlope) && rawSlope > 0 ? rawSlope : 0;
      const isRock = soilTypes[idx] === TERRAIN_SOIL_TYPE.ROCK || slope >= rockSlopeThreshold;

      let neighborSum = 0;
      let neighborMax = 0;
      let neighborCount = 0;
      if (x > 0) {
        const n = clamp01(moisture[idx - 1]);
        neighborSum += n;
        if (n > neighborMax) neighborMax = n;
        neighborCount += 1;
      }
      if (x + 1 < width) {
        const n = clamp01(moisture[idx + 1]);
        neighborSum += n;
        if (n > neighborMax) neighborMax = n;
        neighborCount += 1;
      }
      if (z > 0) {
        const n = clamp01(moisture[idx - width]);
        neighborSum += n;
        if (n > neighborMax) neighborMax = n;
        neighborCount += 1;
      }
      if (z + 1 < height) {
        const n = clamp01(moisture[idx + width]);
        neighborSum += n;
        if (n > neighborMax) neighborMax = n;
        neighborCount += 1;
      }

      const neighborAvg = neighborCount > 0 ? neighborSum / neighborCount : cur;
      const capillaryTarget = neighborMax * 0.56 + neighborAvg * 0.44;
      const soilPermeability = isRock ? 0.12 : 1.0;

      let nextVal = cur;
      if (depth >= waterHydrationDepth) {
        const saturationTarget = clamp01(0.62 + Math.min(1, depth / 0.25) * 0.38);
        nextVal = cur + (saturationTarget - cur) * absorbAlpha;
      } else {
        const diffused = cur + (capillaryTarget - cur) * (diffAlpha * 4 * soilPermeability);
        // Retain moisture longer when neighbors are wet; gently evaporate when isolated
        const localEvap = Math.pow(evapFactor, isRock ? 2.2 : 1.0);
        nextVal = diffused * localEvap;
      }

      nextMoisture[idx] = nextVal < 1e-4 ? 0 : clamp01(nextVal);
    }
  }

  // Pass 2: waterfall landing mist spray hydrates the plunge pool rim & nearby banks
  const crownCount = Number.isFinite(flow.waterfallCrownCount)
    ? Math.max(0, Math.min(Math.floor(flow.waterfallCrownCount), flow.waterfallLowerCellX.length, flow.waterfallLowerCellZ.length))
    : 0;
  if (crownCount > 0 && waterfallMistRate > 0) {
    const centerBoost = clamp01(1 - Math.exp(-waterfallMistRate * dt));
    const rimBoost = centerBoost * 0.55;
    for (let k = 0; k < crownCount; k += 1) {
      const lx = flow.waterfallLowerCellX[k];
      const lz = flow.waterfallLowerCellZ[k];
      hydrateWaterfallSprayCell(nextMoisture, width, height, lx, lz, centerBoost);
      hydrateWaterfallSprayCell(nextMoisture, width, height, lx - 1, lz, rimBoost);
      hydrateWaterfallSprayCell(nextMoisture, width, height, lx + 1, lz, rimBoost);
      hydrateWaterfallSprayCell(nextMoisture, width, height, lx, lz - 1, rimBoost);
      hydrateWaterfallSprayCell(nextMoisture, width, height, lx, lz + 1, rimBoost);
    }
  }

  // Pass 3: commit moisture, integrate spring pop-in shoreline flora, collect active flora cells
  const floraCapacity = state.floraCellX.length;
  let floraCount = 0;
  let wetCellCount = 0;
  let lushCellCount = 0;

  for (let z = 0; z < height; z += 1) {
    const rowOffset = z * width;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      const m = clamp01(nextMoisture[idx]);
      moisture[idx] = m;

      if (m >= 0.1) wetCellCount += 1;
      if (m >= floraThreshold) lushCellCount += 1;

      const rawDepth = waterDepth[idx];
      const depth = Number.isFinite(rawDepth) && rawDepth > 0 ? rawDepth : 0;
      const rawH = heights[idx];
      const cellH = Number.isFinite(rawH) ? rawH : 0;
      const rawSlope = slopes[idx];
      const slope = Number.isFinite(rawSlope) && rawSlope > 0 ? rawSlope : 0;
      const isRock = soilTypes[idx] === TERRAIN_SOIL_TYPE.ROCK || slope >= maxFloraSlope;

      // Strictly forbid flora inside lakes or within waterClearance (0.15) of a lower basin water level
      let localWaterLevel = explicitWaterLevel;
      if (depth <= maxFloraWaterDepth) {
        const minNx = x > 0 ? x - 1 : 0;
        const maxNx = x + 1 < width ? x + 1 : width - 1;
        const minNz = z > 0 ? z - 1 : 0;
        const maxNz = z + 1 < height ? z + 1 : height - 1;
        for (let nz = minNz; nz <= maxNz; nz += 1) {
          const nRow = nz * width;
          for (let nx = minNx; nx <= maxNx; nx += 1) {
            if (nx === x && nz === z) continue;
            const nIdx = nRow + nx;
            const nDepth = waterDepth[nIdx];
            if (!Number.isFinite(nDepth) || nDepth <= 0.014) continue;
            const nH = heights[nIdx];
            if (Number.isFinite(nH) && nH < cellH - 0.02) {
              const surfaceY = nH + nDepth;
              if (surfaceY > localWaterLevel) localWaterLevel = surfaceY;
            }
          }
        }
      }
      const isAboveWaterClearance =
        localWaterLevel === Number.NEGATIVE_INFINITY || cellH > localWaterLevel + waterClearance;

      const isEligibleShoreline =
        !isRock &&
        m >= floraThreshold &&
        depth <= maxFloraWaterDepth &&
        isAboveWaterClearance;

      const targetSprout = isEligibleShoreline
        ? clamp01((m - floraThreshold) / Math.max(0.001, 1 - floraThreshold))
        : 0;

      const curSprout = Number.isFinite(sproutProgress[idx]) ? sproutProgress[idx] : 0;
      const curVel = Number.isFinite(sproutVelocity[idx]) ? sproutVelocity[idx] : 0;

      // Second-order damped spring for tactile pop-in growth
      const accel = (targetSprout - curSprout) * springStiffness - curVel * springDamping;
      const nextVel = clampRange(curVel + accel * dt, -6, 6);
      const nextSprout = clampRange(curSprout + nextVel * dt, 0, 1.18);

      if (targetSprout === 0 && nextSprout < 0.005 && Math.abs(nextVel) < 0.01) {
        sproutProgress[idx] = 0;
        sproutVelocity[idx] = 0;
      } else {
        sproutProgress[idx] = nextSprout;
        sproutVelocity[idx] = nextVel;
      }

      if (sproutProgress[idx] > 0.025 && floraCount < floraCapacity) {
        state.floraCellX[floraCount] = x;
        state.floraCellZ[floraCount] = z;
        floraCount += 1;
      }
    }
  }

  state.floraCount = floraCount;
  state.wetCellCount = wetCellCount;
  state.lushCellCount = lushCellCount;
  state.tick += 1;
  return true;
}

/**
 * Writes lush low-poly grass tuft transforms directly into a reusable InstancedMesh matrix buffer.
 * Zero allocations; deterministic per-cell placement; respects prefersReducedMotion.
 */
export function writeLushGrassTuftMatrices(
  grid: LivingTerrainGrid,
  state: LivingSoilMoistureState,
  matrices: Float32Array,
  elapsedTime: number,
  options?: WriteShorelineFloraOptions,
): number {
  if (
    !grid ||
    !state ||
    !matrices ||
    grid.width !== state.width ||
    grid.height !== state.height ||
    !Number.isFinite(elapsedTime)
  ) {
    return 0;
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellSize = Number.isFinite(grid.cellSize) && grid.cellSize > 0 ? grid.cellSize : 1;
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  const matrixCapacity = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const safeFloraCount = Number.isFinite(state.floraCount)
    ? Math.max(0, Math.min(Math.floor(state.floraCount), state.floraCellX.length, state.floraCellZ.length))
    : 0;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const swayAmp = reducedMotion
    ? 0
    : sanitizeNonNegative(options?.swayAmplitude, 0.14, 0.6);
  const swaySpeed = sanitizePositive(options?.swaySpeed, 2.1, 12);
  const flow = options?.flow ?? null;
  const explicitWaterLevel =
    typeof options?.waterLevel === 'number' && Number.isFinite(options.waterLevel)
      ? options.waterLevel
      : Number.NEGATIVE_INFINITY;
  const waterClearance = sanitizeNonNegative(
    options?.minTerrainAboveWaterMargin,
    DEFAULT_FLORA_WATER_CLEARANCE,
    5,
  );
  const checkWaterClearance = flow !== null || Number.isFinite(explicitWaterLevel);

  let written = 0;

  for (let f = 0; f < safeFloraCount; f += 1) {
    if (written >= matrixCapacity) break;
    const cx = state.floraCellX[f];
    const cz = state.floraCellZ[f];
    if (cx < 0 || cz < 0 || cx >= width || cz >= height) continue;

    const cellIdx = cz * width + cx;
    const terrainY = grid.heights[cellIdx];
    const sprout = state.sproutProgress[cellIdx];
    if (!Number.isFinite(terrainY) || !Number.isFinite(sprout) || sprout <= 0.025) continue;

    const baseWorldX = cx * cellSize - halfSpanX;
    const baseWorldZ = cz * cellSize - halfSpanZ;

    for (let tuft = 0; tuft < GRASS_TUFTS_PER_CELL; tuft += 1) {
      if (written >= matrixCapacity) break;

      const jitterX = (hashCellUnit(cx, cz, tuft * 3 + 1) - 0.5) * cellSize * 0.68;
      const jitterZ = (hashCellUnit(cx, cz, tuft * 3 + 2) - 0.5) * cellSize * 0.68;
      const worldX = baseWorldX + jitterX;
      const worldZ = baseWorldZ + jitterZ;
      const sampledY = sampleBilinearGridHeight(grid, worldX, worldZ, cellSize, halfSpanX, halfSpanZ);
      if (
        checkWaterClearance &&
        !isWorldPointDryAboveWater(
          grid,
          flow,
          worldX,
          worldZ,
          sampledY,
          cellSize,
          halfSpanX,
          halfSpanZ,
          explicitWaterLevel,
          waterClearance,
        )
      ) {
        continue;
      }

      const yaw = hashCellUnit(cx, cz, tuft * 3 + 3) * Math.PI * 2;
      const sizeVar = 0.78 + hashCellUnit(cx, cz, tuft * 5 + 11) * 0.44;
      const phaseOffset = hashCellUnit(cx, cz, tuft * 7 + 19) * Math.PI * 2;

      const growth = clampRange(sprout, 0, 1.18);
      const scaleXZ = cellSize * 0.24 * sizeVar * (0.45 + growth * 0.55);
      const scaleY = cellSize * 0.34 * sizeVar * growth;

      const tiltX = swayAmp > 0 ? Math.sin(elapsedTime * swaySpeed + phaseOffset) * swayAmp : 0;
      const tiltZ = swayAmp > 0 ? Math.cos(elapsedTime * swaySpeed * 0.83 + phaseOffset) * swayAmp * 0.7 : 0;

      writeFloraMatrix(
        matrices,
        written,
        worldX,
        sampledY - 0.02,
        worldZ,
        scaleXZ,
        scaleY,
        scaleXZ,
        yaw,
        tiltX,
        tiltZ,
      );
      written += 1;
    }
  }

  return written;
}

/**
 * Writes mature shoreline blossom/reed accent transforms directly into a reusable InstancedMesh matrix buffer.
 * Zero allocations; deterministic placement; respects prefersReducedMotion.
 */
export function writeShorelineBlossomMatrices(
  grid: LivingTerrainGrid,
  state: LivingSoilMoistureState,
  matrices: Float32Array,
  elapsedTime: number,
  options?: WriteShorelineFloraOptions,
): number {
  if (
    !grid ||
    !state ||
    !matrices ||
    grid.width !== state.width ||
    grid.height !== state.height ||
    !Number.isFinite(elapsedTime)
  ) {
    return 0;
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellSize = Number.isFinite(grid.cellSize) && grid.cellSize > 0 ? grid.cellSize : 1;
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  const matrixCapacity = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const safeFloraCount = Number.isFinite(state.floraCount)
    ? Math.max(0, Math.min(Math.floor(state.floraCount), state.floraCellX.length, state.floraCellZ.length))
    : 0;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const swayAmp = reducedMotion
    ? 0
    : sanitizeNonNegative(options?.swayAmplitude, 0.11, 0.5);
  const swaySpeed = sanitizePositive(options?.swaySpeed, 1.85, 12);
  const blossomThreshold = clampRange(
    options?.blossomSproutThreshold ?? DEFAULT_BLOSSOM_SPROUT_THRESHOLD,
    0.1,
    0.98,
  );
  const flow = options?.flow ?? null;
  const explicitWaterLevel =
    typeof options?.waterLevel === 'number' && Number.isFinite(options.waterLevel)
      ? options.waterLevel
      : Number.NEGATIVE_INFINITY;
  const waterClearance = sanitizeNonNegative(
    options?.minTerrainAboveWaterMargin,
    DEFAULT_FLORA_WATER_CLEARANCE,
    5,
  );
  const checkWaterClearance = flow !== null || Number.isFinite(explicitWaterLevel);

  let written = 0;

  for (let f = 0; f < safeFloraCount; f += 1) {
    if (written >= matrixCapacity) break;
    const cx = state.floraCellX[f];
    const cz = state.floraCellZ[f];
    if (cx < 0 || cz < 0 || cx >= width || cz >= height) continue;

    // Sparse natural rhythm (~50% of lush cells sprout a shoreline blossom)
    if (hashCellUnit(cx, cz, 97) < 0.45) continue;

    const cellIdx = cz * width + cx;
    const terrainY = grid.heights[cellIdx];
    const sprout = state.sproutProgress[cellIdx];
    if (!Number.isFinite(terrainY) || !Number.isFinite(sprout) || sprout < blossomThreshold) {
      continue;
    }

    const bloomGrowth = clampRange(
      (sprout - blossomThreshold) / Math.max(0.01, 1 - blossomThreshold),
      0,
      1.15,
    );
    if (bloomGrowth <= 0.02) continue;

    const jitterX = (hashCellUnit(cx, cz, 101) - 0.5) * cellSize * 0.55;
    const jitterZ = (hashCellUnit(cx, cz, 103) - 0.5) * cellSize * 0.55;
    const worldX = cx * cellSize - halfSpanX + jitterX;
    const worldZ = cz * cellSize - halfSpanZ + jitterZ;
    const sampledY = sampleBilinearGridHeight(grid, worldX, worldZ, cellSize, halfSpanX, halfSpanZ);
    if (
      checkWaterClearance &&
      !isWorldPointDryAboveWater(
        grid,
        flow,
        worldX,
        worldZ,
        sampledY,
        cellSize,
        halfSpanX,
        halfSpanZ,
        explicitWaterLevel,
        waterClearance,
      )
    ) {
      continue;
    }

    const yaw = hashCellUnit(cx, cz, 107) * Math.PI * 2;
    const sizeVar = 0.82 + hashCellUnit(cx, cz, 109) * 0.36;
    const phaseOffset = hashCellUnit(cx, cz, 113) * Math.PI * 2;

    const scaleXZ = cellSize * 0.19 * sizeVar * bloomGrowth;
    const scaleY = cellSize * 0.36 * sizeVar * bloomGrowth;
    const tiltX = swayAmp > 0 ? Math.sin(elapsedTime * swaySpeed + phaseOffset) * swayAmp : 0;
    const tiltZ = swayAmp > 0 ? Math.cos(elapsedTime * swaySpeed * 0.9 + phaseOffset) * swayAmp * 0.75 : 0;

    writeFloraMatrix(
      matrices,
      written,
      worldX,
      sampledY - 0.015,
      worldZ,
      scaleXZ,
      scaleY,
      scaleXZ,
      yaw,
      tiltX,
      tiltZ,
    );
    written += 1;
  }

  return written;
}

export function sampleLivingSoilMoistureSummary(
  state: LivingSoilMoistureState | null,
): LivingSoilMoistureSummary {
  if (!state || !state.moisture || state.moisture.length === 0) {
    return {
      wetCellCount: 0,
      lushCellCount: 0,
      floraCount: 0,
      averageMoisture01: 0,
    };
  }

  let sum = 0;
  const len = state.moisture.length;
  for (let i = 0; i < len; i += 1) {
    sum += clamp01(state.moisture[i]);
  }
  const avg = sum / len;

  return {
    wetCellCount: Math.max(0, state.wetCellCount | 0),
    lushCellCount: Math.max(0, state.lushCellCount | 0),
    floraCount: Math.max(0, state.floraCount | 0),
    averageMoisture01: Number.isFinite(avg) ? clamp01(avg) : 0,
  };
}
