import * as THREE from 'three';
import {
  DEFAULT_ROCK_SLOPE_THRESHOLD,
  LivingTerrainGrid,
  TERRAIN_SOIL_TYPE,
} from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_TREE_ARCHETYPE = {
  NONE: 0,
  BROADLEAF: 1,
  CYPRESS_PINE: 2,
} as const;

export type LivingTreeArchetype =
  (typeof LIVING_TREE_ARCHETYPE)[keyof typeof LIVING_TREE_ARCHETYPE];

export const MAX_FOREST_DELTA_SEC = 0.25;
export const MAX_LIVING_FOREST_TREES = 96;

export const DEFAULT_FOREST_MIN_MOISTURE = 0.34;
export const DEFAULT_FOREST_MAX_SLOPE = 0.58;
export const DEFAULT_FOREST_MAX_WATER_DEPTH = 0.005;
export const DEFAULT_FOREST_WATER_CLEARANCE = 0.15;
export const DEFAULT_FOREST_HIGHLAND_ALTITUDE = 4.4;
export const DEFAULT_FOREST_MATURITY_GAIN_RATE = 0.72;
export const DEFAULT_FOREST_MATURITY_DECAY_RATE = 0.38;
export const DEFAULT_FOREST_SPRING_STIFFNESS = 22;
export const DEFAULT_FOREST_SPRING_DAMPING = 6.8;
export const DEFAULT_FOREST_SITE_DENSITY = 0.42;

export interface LivingForestGroveState {
  readonly width: number;
  readonly height: number;
  canopyMaturity: Float32Array;
  growthProgress: Float32Array;
  growthVelocity: Float32Array;
  treeArchetype: Uint8Array;
  activeCellX: Int32Array;
  activeCellZ: Int32Array;
  activeArchetype: Uint8Array;
  activeCount: number;
  broadleafCount: number;
  pineCount: number;
  saplingCount: number;
  matureCount: number;
  tick: number;
}

export interface StepLivingForestGroveOptions {
  minMoisture?: number;
  maxSlope?: number;
  maxWaterDepth?: number;
  /** Optional basin water surface elevation; trees require terrainHeight > waterLevel + clearance. */
  waterLevel?: number;
  /** Minimum dry vertical clearance above water surface (default 0.15). */
  minTerrainAboveWaterMargin?: number;
  rockSlopeThreshold?: number;
  highlandAltitudeThreshold?: number;
  maturityGainRate?: number;
  maturityDecayRate?: number;
  springStiffness?: number;
  springDamping?: number;
  siteDensity?: number;
  maxDeltaSec?: number;
}

export interface WriteLivingForestMatricesOptions {
  prefersReducedMotion?: boolean;
  swayAmplitude?: number;
  swaySpeed?: number;
  flow?: LivingWaterFlowState | null;
  waterLevel?: number;
  minTerrainAboveWaterMargin?: number;
}

export interface LivingForestGroveSummary {
  activeCount: number;
  broadleafCount: number;
  pineCount: number;
  saplingCount: number;
  matureCount: number;
  averageGrowth01: number;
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
function hashTreeCell(x: number, z: number, salt: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

function sampleTreeBilinearHeight(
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

function isTreeWorldPointDryAboveWater(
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
  if (!flow || !flow.waterDepth || flow.width !== grid.width || flow.height !== grid.height) {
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
  if (wx0 + (wx1 - wx0) * fz > 0.005) return false;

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

/**
 * Deterministic natural grove spacing filter:
 * Uses a 2x2 blue-noise-style cell selection so trees cluster organically
 * without forming dense grid walls or overlapping trunks.
 */
function isNaturalTreeSite(x: number, z: number, density: number): boolean {
  const blockX = x >> 1;
  const blockZ = z >> 1;
  const pick = Math.floor(hashTreeCell(blockX, blockZ, 31) * 4);
  const localSlot = ((z & 1) << 1) | (x & 1);
  if (localSlot !== pick) return false;
  return hashTreeCell(x, z, 59) <= density;
}

/** Checks if a cell is directly on a waterfall crown or plunge impact cell. */
function isWaterfallHazardCell(flow: LivingWaterFlowState, x: number, z: number): boolean {
  const crownCount = Number.isFinite(flow.waterfallCrownCount)
    ? Math.max(
        0,
        Math.min(
          Math.floor(flow.waterfallCrownCount),
          flow.waterfallCrownX.length,
          flow.waterfallCrownZ.length,
          flow.waterfallLowerCellX.length,
          flow.waterfallLowerCellZ.length,
        ),
      )
    : 0;
  for (let k = 0; k < crownCount; k += 1) {
    if (flow.waterfallCrownX[k] === x && flow.waterfallCrownZ[k] === z) return true;
    if (flow.waterfallLowerCellX[k] === x && flow.waterfallLowerCellZ[k] === z) return true;
  }
  return false;
}

/** Writes a bottom-pivoted 4x4 TRS + wind tilt matrix directly into a Float32Array. */
function writeTreeMatrix(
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

export function createLivingForestGroveState(
  grid: LivingTerrainGrid,
): LivingForestGroveState {
  const width = Number.isFinite(grid?.width) ? Math.max(0, Math.trunc(grid.width)) : 0;
  const height = Number.isFinite(grid?.height) ? Math.max(0, Math.trunc(grid.height)) : 0;
  const cellCount = width * height;
  const capacity = Math.min(MAX_LIVING_FOREST_TREES, Math.max(1, cellCount));

  return {
    width,
    height,
    canopyMaturity: new Float32Array(cellCount),
    growthProgress: new Float32Array(cellCount),
    growthVelocity: new Float32Array(cellCount),
    treeArchetype: new Uint8Array(cellCount),
    activeCellX: new Int32Array(capacity),
    activeCellZ: new Int32Array(capacity),
    activeArchetype: new Uint8Array(capacity),
    activeCount: 0,
    broadleafCount: 0,
    pineCount: 0,
    saplingCount: 0,
    matureCount: 0,
    tick: 0,
  };
}

export function resetLivingForestGroveState(
  state: LivingForestGroveState | null,
): void {
  if (!state) return;
  state.canopyMaturity.fill(0);
  state.growthProgress.fill(0);
  state.growthVelocity.fill(0);
  state.treeArchetype.fill(LIVING_TREE_ARCHETYPE.NONE);
  state.activeCellX.fill(0);
  state.activeCellZ.fill(0);
  state.activeArchetype.fill(LIVING_TREE_ARCHETYPE.NONE);
  state.activeCount = 0;
  state.broadleafCount = 0;
  state.pineCount = 0;
  state.saplingCount = 0;
  state.matureCount = 0;
  state.tick = 0;
}

export function disposeLivingForestGroveState(
  state: LivingForestGroveState | null,
): void {
  resetLivingForestGroveState(state);
}

export function disposeLivingForestGroveResources(
  trunkGeometry?: THREE.BufferGeometry | null,
  trunkMaterial?: THREE.Material | null,
  broadleafGeometry?: THREE.BufferGeometry | null,
  broadleafMaterial?: THREE.Material | null,
  pineGeometry?: THREE.BufferGeometry | null,
  pineMaterial?: THREE.Material | null,
): void {
  if (trunkGeometry && typeof trunkGeometry.dispose === 'function') trunkGeometry.dispose();
  if (trunkMaterial && typeof trunkMaterial.dispose === 'function') trunkMaterial.dispose();
  if (broadleafGeometry && typeof broadleafGeometry.dispose === 'function') {
    broadleafGeometry.dispose();
  }
  if (broadleafMaterial && typeof broadleafMaterial.dispose === 'function') {
    broadleafMaterial.dispose();
  }
  if (pineGeometry && typeof pineGeometry.dispose === 'function') pineGeometry.dispose();
  if (pineMaterial && typeof pineMaterial.dispose === 'function') pineMaterial.dispose();
}

export function getLivingForestGrowth(
  state: LivingForestGroveState | null,
  x: number,
  z: number,
): number {
  if (!state || !Number.isInteger(x) || !Number.isInteger(z)) return 0;
  if (x < 0 || z < 0 || x >= state.width || z >= state.height) return 0;
  const val = state.growthProgress[z * state.width + x];
  return Number.isFinite(val) && val > 0 ? val : 0;
}

export function getLivingTreeArchetype(
  state: LivingForestGroveState | null,
  x: number,
  z: number,
): LivingTreeArchetype {
  if (!state || !Number.isInteger(x) || !Number.isInteger(z)) {
    return LIVING_TREE_ARCHETYPE.NONE;
  }
  if (x < 0 || z < 0 || x >= state.width || z >= state.height) {
    return LIVING_TREE_ARCHETYPE.NONE;
  }
  const raw = state.treeArchetype[z * state.width + x];
  if (raw === LIVING_TREE_ARCHETYPE.BROADLEAF) return LIVING_TREE_ARCHETYPE.BROADLEAF;
  if (raw === LIVING_TREE_ARCHETYPE.CYPRESS_PINE) return LIVING_TREE_ARCHETYPE.CYPRESS_PINE;
  return LIVING_TREE_ARCHETYPE.NONE;
}

/**
 * Advances one deterministic, zero-allocation tick of biome-aware forest grove
 * sapling maturity and damped-spring pop-in tree growth driven by soil moisture,
 * terrain elevation, slope, and water hazards.
 */
export function stepLivingForestGrove(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  moisture: LivingSoilMoistureState,
  state: LivingForestGroveState,
  deltaSec: number,
  options?: StepLivingForestGroveOptions,
): boolean {
  if (
    !grid ||
    !flow ||
    !moisture ||
    !state ||
    grid.width !== state.width ||
    grid.height !== state.height ||
    flow.width !== state.width ||
    flow.height !== state.height ||
    moisture.width !== state.width ||
    moisture.height !== state.height ||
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
    flow.sourceMask.length < cellCount ||
    moisture.moisture.length < cellCount ||
    state.canopyMaturity.length < cellCount ||
    state.growthProgress.length < cellCount ||
    state.growthVelocity.length < cellCount ||
    state.treeArchetype.length < cellCount
  ) {
    return false;
  }

  const maxDelta = sanitizePositive(options?.maxDeltaSec, MAX_FOREST_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDelta);

  const minMoisture = clampRange(
    options?.minMoisture ?? DEFAULT_FOREST_MIN_MOISTURE,
    0.05,
    0.95,
  );
  const maxSlope = sanitizePositive(options?.maxSlope, DEFAULT_FOREST_MAX_SLOPE, 10);
  const maxWaterDepth = sanitizeNonNegative(
    options?.maxWaterDepth,
    DEFAULT_FOREST_MAX_WATER_DEPTH,
    10,
  );
  const explicitWaterLevel =
    typeof options?.waterLevel === 'number' && Number.isFinite(options.waterLevel)
      ? options.waterLevel
      : Number.NEGATIVE_INFINITY;
  const waterClearance = sanitizeNonNegative(
    options?.minTerrainAboveWaterMargin,
    DEFAULT_FOREST_WATER_CLEARANCE,
    5,
  );
  const rockSlopeThreshold = sanitizePositive(
    options?.rockSlopeThreshold,
    DEFAULT_ROCK_SLOPE_THRESHOLD,
    10,
  );
  const highlandAltitude =
    typeof options?.highlandAltitudeThreshold === 'number' &&
    Number.isFinite(options.highlandAltitudeThreshold)
      ? options.highlandAltitudeThreshold
      : DEFAULT_FOREST_HIGHLAND_ALTITUDE;
  const gainRate = sanitizePositive(
    options?.maturityGainRate,
    DEFAULT_FOREST_MATURITY_GAIN_RATE,
    20,
  );
  const decayRate = sanitizePositive(
    options?.maturityDecayRate,
    DEFAULT_FOREST_MATURITY_DECAY_RATE,
    20,
  );
  const stiffness = sanitizePositive(
    options?.springStiffness,
    DEFAULT_FOREST_SPRING_STIFFNESS,
    200,
  );
  const damping = sanitizePositive(
    options?.springDamping,
    DEFAULT_FOREST_SPRING_DAMPING,
    50,
  );
  const siteDensity = clampRange(
    options?.siteDensity ?? DEFAULT_FOREST_SITE_DENSITY,
    0.05,
    1,
  );

  const heights = grid.heights;
  const slopes = grid.slopes;
  const soilTypes = grid.soilTypes;
  const waterDepth = flow.waterDepth;
  const sourceMask = flow.sourceMask;
  const moistureArr = moisture.moisture;

  const canopyMaturity = state.canopyMaturity;
  const growthProgress = state.growthProgress;
  const growthVelocity = state.growthVelocity;
  const treeArchetype = state.treeArchetype;

  const capacity = state.activeCellX.length;
  let activeCount = 0;
  let broadleafCount = 0;
  let pineCount = 0;
  let saplingCount = 0;
  let matureCount = 0;

  for (let z = 0; z < height; z += 1) {
    const rowOffset = z * width;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      const rawH = heights[idx];
      const cellH = Number.isFinite(rawH) ? rawH : 0;
      const rawSlope = slopes[idx];
      const slope = Number.isFinite(rawSlope) && rawSlope > 0 ? rawSlope : 0;
      const rawDepth = waterDepth[idx];
      const depth = Number.isFinite(rawDepth) && rawDepth > 0 ? rawDepth : 0;
      const m = clamp01(moistureArr[idx]);

      const isRock =
        soilTypes[idx] === TERRAIN_SOIL_TYPE.ROCK ||
        slope >= rockSlopeThreshold ||
        slope > maxSlope;
      const isSpringCell = sourceMask[idx] !== 0;
      const isHazard = isSpringCell || isWaterfallHazardCell(flow, x, z);

      let localWaterLevel = explicitWaterLevel;
      if (depth <= maxWaterDepth) {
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

      const isSite =
        !isRock &&
        !isHazard &&
        depth <= maxWaterDepth &&
        isAboveWaterClearance &&
        m >= minMoisture &&
        isNaturalTreeSite(x, z, siteDensity);

      const curMaturity = clamp01(canopyMaturity[idx]);
      let nextMaturity = curMaturity;

      if (isSite) {
        const hydrationExcess = clamp01(
          (m - minMoisture) / Math.max(0.01, 1 - minMoisture),
        );
        const targetMaturity = 0.45 + hydrationExcess * 0.55;
        const gainAlpha = clamp01(1 - Math.exp(-gainRate * dt));
        nextMaturity = curMaturity + (targetMaturity - curMaturity) * gainAlpha;

        // Assign deterministic biome archetype once when maturing
        const desiredArchetype =
          cellH >= highlandAltitude
            ? LIVING_TREE_ARCHETYPE.CYPRESS_PINE
            : LIVING_TREE_ARCHETYPE.BROADLEAF;
        treeArchetype[idx] = desiredArchetype;
      } else {
        const decayAlpha = clamp01(1 - Math.exp(-decayRate * dt));
        nextMaturity = curMaturity * (1 - decayAlpha);
        if (nextMaturity < 0.005) nextMaturity = 0;
      }

      canopyMaturity[idx] = clamp01(nextMaturity);

      const curGrowth = Number.isFinite(growthProgress[idx]) ? growthProgress[idx] : 0;
      const curVel = Number.isFinite(growthVelocity[idx]) ? growthVelocity[idx] : 0;
      const targetGrowth = canopyMaturity[idx];

      // Second-order damped spring for tactile sapling-to-tree pop-in
      const accel = (targetGrowth - curGrowth) * stiffness - curVel * damping;
      const nextVel = clampRange(curVel + accel * dt, -5, 5);
      const nextGrowth = clampRange(curGrowth + nextVel * dt, 0, 1.16);

      if (targetGrowth === 0 && nextGrowth < 0.006 && Math.abs(nextVel) < 0.01) {
        growthProgress[idx] = 0;
        growthVelocity[idx] = 0;
        treeArchetype[idx] = LIVING_TREE_ARCHETYPE.NONE;
      } else {
        growthProgress[idx] = nextGrowth;
        growthVelocity[idx] = nextVel;
      }

      const finalGrowth = growthProgress[idx];
      const archetype = treeArchetype[idx];
      if (
        finalGrowth > 0.04 &&
        archetype !== LIVING_TREE_ARCHETYPE.NONE &&
        activeCount < capacity
      ) {
        state.activeCellX[activeCount] = x;
        state.activeCellZ[activeCount] = z;
        state.activeArchetype[activeCount] = archetype;
        activeCount += 1;

        if (archetype === LIVING_TREE_ARCHETYPE.CYPRESS_PINE) {
          pineCount += 1;
        } else {
          broadleafCount += 1;
        }

        if (finalGrowth >= 0.72) {
          matureCount += 1;
        } else {
          saplingCount += 1;
        }
      }
    }
  }

  state.activeCount = activeCount;
  state.broadleafCount = broadleafCount;
  state.pineCount = pineCount;
  state.saplingCount = saplingCount;
  state.matureCount = matureCount;
  state.tick += 1;
  return true;
}

/**
 * Writes bottom-pivoted low-poly trunk matrices for all active trees directly
 * into a reusable InstancedMesh matrix buffer. Zero allocations.
 */
export function writeLivingForestTrunkMatrices(
  grid: LivingTerrainGrid,
  state: LivingForestGroveState,
  matrices: Float32Array,
  elapsedTime: number,
  options?: WriteLivingForestMatricesOptions,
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
  const safeCount = Number.isFinite(state.activeCount)
    ? Math.max(
        0,
        Math.min(
          Math.floor(state.activeCount),
          state.activeCellX.length,
          state.activeCellZ.length,
          state.activeArchetype.length,
        ),
      )
    : 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const swayAmp = reducedMotion
    ? 0
    : sanitizeNonNegative(options?.swayAmplitude, 0.032, 0.25);
  const swaySpeed = sanitizePositive(options?.swaySpeed, 1.35, 10);
  const flow = options?.flow ?? null;
  const explicitWaterLevel =
    typeof options?.waterLevel === 'number' && Number.isFinite(options.waterLevel)
      ? options.waterLevel
      : Number.NEGATIVE_INFINITY;
  const waterClearance = sanitizeNonNegative(
    options?.minTerrainAboveWaterMargin,
    DEFAULT_FOREST_WATER_CLEARANCE,
    5,
  );
  const checkWaterClearance = flow !== null || Number.isFinite(explicitWaterLevel);

  let written = 0;

  for (let i = 0; i < safeCount; i += 1) {
    if (written >= matrixCapacity) break;
    const cx = state.activeCellX[i];
    const cz = state.activeCellZ[i];
    if (cx < 0 || cz < 0 || cx >= width || cz >= height) continue;

    const cellIdx = cz * width + cx;
    const terrainY = grid.heights[cellIdx];
    const growth = state.growthProgress[cellIdx];
    if (!Number.isFinite(terrainY) || !Number.isFinite(growth) || growth <= 0.04) continue;

    const archetype = state.activeArchetype[i];
    const isPine = archetype === LIVING_TREE_ARCHETYPE.CYPRESS_PINE;

    const jitterX = (hashTreeCell(cx, cz, 71) - 0.5) * cellSize * 0.42;
    const jitterZ = (hashTreeCell(cx, cz, 73) - 0.5) * cellSize * 0.42;
    const worldX = cx * cellSize - halfSpanX + jitterX;
    const worldZ = cz * cellSize - halfSpanZ + jitterZ;
    const sampledY = sampleTreeBilinearHeight(grid, worldX, worldZ, cellSize, halfSpanX, halfSpanZ);
    if (
      checkWaterClearance &&
      !isTreeWorldPointDryAboveWater(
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

    const yaw = hashTreeCell(cx, cz, 79) * Math.PI * 2;
    const sizeVar = 0.84 + hashTreeCell(cx, cz, 83) * 0.34;
    const phase = hashTreeCell(cx, cz, 89) * Math.PI * 2;

    const clampedGrowth = clampRange(growth, 0, 1.16);
    const trunkScaleXZ = cellSize * (isPine ? 0.22 : 0.27) * sizeVar * (0.4 + clampedGrowth * 0.6);
    const trunkScaleY = cellSize * (isPine ? 0.66 : 0.72) * sizeVar * clampedGrowth;

    const tiltX = swayAmp > 0 ? Math.sin(elapsedTime * swaySpeed + phase) * swayAmp : 0;
    const tiltZ = swayAmp > 0 ? Math.cos(elapsedTime * swaySpeed * 0.82 + phase) * swayAmp * 0.72 : 0;

    writeTreeMatrix(
      matrices,
      written,
      worldX,
      sampledY - 0.04,
      worldZ,
      trunkScaleXZ,
      trunkScaleY,
      trunkScaleXZ,
      yaw,
      tiltX,
      tiltZ,
    );
    written += 1;
  }

  return written;
}

/**
 * Shared zero-allocation canopy matrix writer filtered by tree archetype.
 */
function writeCanopyMatricesForArchetype(
  grid: LivingTerrainGrid,
  state: LivingForestGroveState,
  matrices: Float32Array,
  elapsedTime: number,
  targetArchetype: LivingTreeArchetype,
  options?: WriteLivingForestMatricesOptions,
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
  const safeCount = Number.isFinite(state.activeCount)
    ? Math.max(
        0,
        Math.min(
          Math.floor(state.activeCount),
          state.activeCellX.length,
          state.activeCellZ.length,
          state.activeArchetype.length,
        ),
      )
    : 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const isPine = targetArchetype === LIVING_TREE_ARCHETYPE.CYPRESS_PINE;
  const defaultSway = isPine ? 0.055 : 0.068;
  const swayAmp = reducedMotion
    ? 0
    : sanitizeNonNegative(options?.swayAmplitude, defaultSway, 0.35);
  const swaySpeed = sanitizePositive(options?.swaySpeed, isPine ? 1.45 : 1.35, 10);
  const flow = options?.flow ?? null;
  const explicitWaterLevel =
    typeof options?.waterLevel === 'number' && Number.isFinite(options.waterLevel)
      ? options.waterLevel
      : Number.NEGATIVE_INFINITY;
  const waterClearance = sanitizeNonNegative(
    options?.minTerrainAboveWaterMargin,
    DEFAULT_FOREST_WATER_CLEARANCE,
    5,
  );
  const checkWaterClearance = flow !== null || Number.isFinite(explicitWaterLevel);

  let written = 0;

  for (let i = 0; i < safeCount; i += 1) {
    if (written >= matrixCapacity) break;
    if (state.activeArchetype[i] !== targetArchetype) continue;

    const cx = state.activeCellX[i];
    const cz = state.activeCellZ[i];
    if (cx < 0 || cz < 0 || cx >= width || cz >= height) continue;

    const cellIdx = cz * width + cx;
    const terrainY = grid.heights[cellIdx];
    const growth = state.growthProgress[cellIdx];
    if (!Number.isFinite(terrainY) || !Number.isFinite(growth) || growth <= 0.04) continue;

    const jitterX = (hashTreeCell(cx, cz, 71) - 0.5) * cellSize * 0.42;
    const jitterZ = (hashTreeCell(cx, cz, 73) - 0.5) * cellSize * 0.42;
    const worldX = cx * cellSize - halfSpanX + jitterX;
    const worldZ = cz * cellSize - halfSpanZ + jitterZ;
    const sampledY = sampleTreeBilinearHeight(grid, worldX, worldZ, cellSize, halfSpanX, halfSpanZ);
    if (
      checkWaterClearance &&
      !isTreeWorldPointDryAboveWater(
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

    const yaw = hashTreeCell(cx, cz, 79) * Math.PI * 2;
    const sizeVar = 0.84 + hashTreeCell(cx, cz, 83) * 0.34;
    const phase = hashTreeCell(cx, cz, 89) * Math.PI * 2;

    const clampedGrowth = clampRange(growth, 0, 1.16);
    const trunkHeight = cellSize * (isPine ? 0.66 : 0.72) * sizeVar * clampedGrowth;
    const seatY = sampledY - 0.04 + trunkHeight * (isPine ? 0.74 : 0.84);

    const canopyScaleXZ = cellSize * (isPine ? 0.62 : 0.76) * sizeVar * clampedGrowth;
    const canopyScaleY = cellSize * (isPine ? 1.18 : 0.78) * sizeVar * clampedGrowth;

    const tiltX = swayAmp > 0 ? Math.sin(elapsedTime * swaySpeed + phase) * swayAmp : 0;
    const tiltZ = swayAmp > 0 ? Math.cos(elapsedTime * swaySpeed * 0.85 + phase) * swayAmp * 0.75 : 0;

    writeTreeMatrix(
      matrices,
      written,
      worldX,
      seatY,
      worldZ,
      canopyScaleXZ,
      canopyScaleY,
      canopyScaleXZ,
      yaw,
      tiltX,
      tiltZ,
    );
    written += 1;
  }

  return written;
}

/**
 * Writes bottom-pivoted low-poly broadleaf foliage canopy matrices directly into
 * a reusable InstancedMesh matrix buffer. Zero allocations.
 */
export function writeLivingForestBroadleafCanopyMatrices(
  grid: LivingTerrainGrid,
  state: LivingForestGroveState,
  matrices: Float32Array,
  elapsedTime: number,
  options?: WriteLivingForestMatricesOptions,
): number {
  return writeCanopyMatricesForArchetype(
    grid,
    state,
    matrices,
    elapsedTime,
    LIVING_TREE_ARCHETYPE.BROADLEAF,
    options,
  );
}

/**
 * Writes bottom-pivoted low-poly highland cypress/pine canopy matrices directly
 * into a reusable InstancedMesh matrix buffer. Zero allocations.
 */
export function writeLivingForestPineCanopyMatrices(
  grid: LivingTerrainGrid,
  state: LivingForestGroveState,
  matrices: Float32Array,
  elapsedTime: number,
  options?: WriteLivingForestMatricesOptions,
): number {
  return writeCanopyMatricesForArchetype(
    grid,
    state,
    matrices,
    elapsedTime,
    LIVING_TREE_ARCHETYPE.CYPRESS_PINE,
    options,
  );
}

export function sampleLivingForestSummary(
  state: LivingForestGroveState | null,
): LivingForestGroveSummary {
  if (!state || !state.growthProgress || state.activeCount <= 0) {
    return {
      activeCount: 0,
      broadleafCount: 0,
      pineCount: 0,
      saplingCount: 0,
      matureCount: 0,
      averageGrowth01: 0,
    };
  }

  const width = state.width | 0;
  const safeCount = Math.max(
    0,
    Math.min(Math.floor(state.activeCount), state.activeCellX.length, state.activeCellZ.length),
  );
  let sum = 0;
  for (let i = 0; i < safeCount; i += 1) {
    const cx = state.activeCellX[i];
    const cz = state.activeCellZ[i];
    const idx = cz * width + cx;
    if (idx >= 0 && idx < state.growthProgress.length) {
      sum += clamp01(state.growthProgress[idx]);
    }
  }

  const avg = safeCount > 0 ? sum / safeCount : 0;
  return {
    activeCount: safeCount,
    broadleafCount: Math.max(0, state.broadleafCount | 0),
    pineCount: Math.max(0, state.pineCount | 0),
    saplingCount: Math.max(0, state.saplingCount | 0),
    matureCount: Math.max(0, state.matureCount | 0),
    averageGrowth01: Number.isFinite(avg) ? clamp01(avg) : 0,
  };
}
