/**
 * Dual-Fluid Heightfield Hazard Engine (Low-Viscosity Water vs High-Viscosity Magma)
 * with Water-Magma Cooling Reaction into Basalt Rock & Steam Events.
 *
 * Pure, deterministic, SSR/test-safe module with ZERO side effects on import,
 * ZERO window/document/WebGL dependencies, strict Number.isFinite guards,
 * and ZERO heap allocations inside hot step/snapshot/matrix writer functions.
 */

import { resolveLivingWorldLayerBudget } from './deviceTierEngine';
import type { GraphicsQuality } from './graphicsProfile';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { ThermalPresetId } from './thermalPerformanceEngine';

export type FluidKind = 'water' | 'magma';
export type FluidHazardLevel = 'none' | 'warning' | 'active';
export type DominantFluidHazard = 'none' | 'flood' | 'magma' | 'both';

export const MIN_FLUID_GRID_SIZE = 4;
export const MAX_FLUID_GRID_SIZE = 48;
export const DEFAULT_FLUID_GRID_SIZE = 32;
export const MAX_FLUID_STEAM_EVENTS = 64;
export const MAX_FLUID_MAGMA_BASALT_INSTANCES = 192;
export const MAX_FLUID_STEAM_INSTANCES = 48;
export const VOLCANIC_MAGMA_VENT_CARVE_THRESHOLD = -2.25;

const MATRIX_STRIDE = 16;
const COLOR_STRIDE = 3;
const EPS = 1e-5;

export interface FluidHazardConfig {
  /** Low viscosity: water flows downhill quickly. */
  readonly waterViscosityRate: number;
  /** High viscosity: magma flows downhill slowly and heavily. */
  readonly magmaViscosityRate: number;
  readonly waterMinThreshold: number;
  readonly magmaMinThreshold: number;
  /** Rate at which overlapping water and magma cool into basalt rock. */
  readonly coolingRate: number;
  /** Solid basalt height added per unit of cooled magma volume. */
  readonly basaltGainPerUnitCooled: number;
  /** Duration in seconds for rising steam puffs spawned at contact points. */
  readonly steamDurationSec: number;
  readonly waterEvaporationPerSec: number;
  readonly magmaAmbientCoolingPerSec: number;
  readonly maxFluidDepth: number;
  readonly maxBasaltHeight: number;
  readonly maxOutflowFraction: number;
  readonly villageRadiusCells: number;
  readonly floodWarningDepth: number;
  readonly floodActiveDepth: number;
  readonly magmaWarningDepth: number;
  readonly magmaActiveDepth: number;
  readonly floodWarningCellCount: number;
  readonly floodActiveCellCount: number;
  readonly magmaWarningCellCount: number;
  readonly magmaActiveCellCount: number;
  readonly minPopulationFloor: number;
  readonly minMoraleFloor: number;
  readonly minStabilityFloor: number;
  readonly minBuildingIntegrityFloor: number;
}

export const DEFAULT_FLUID_HAZARD_CONFIG: Readonly<FluidHazardConfig> = Object.freeze({
  waterViscosityRate: 4.8,
  magmaViscosityRate: 0.95,
  waterMinThreshold: 0.002,
  magmaMinThreshold: 0.003,
  coolingRate: 3.2,
  basaltGainPerUnitCooled: 0.45,
  steamDurationSec: 2.8,
  waterEvaporationPerSec: 0.008,
  magmaAmbientCoolingPerSec: 0.002,
  maxFluidDepth: 12,
  maxBasaltHeight: 6,
  maxOutflowFraction: 0.85,
  villageRadiusCells: 3.4,
  floodWarningDepth: 0.14,
  floodActiveDepth: 0.28,
  magmaWarningDepth: 0.08,
  magmaActiveDepth: 0.16,
  floodWarningCellCount: 2,
  floodActiveCellCount: 4,
  magmaWarningCellCount: 1,
  magmaActiveCellCount: 2,
  minPopulationFloor: 10,
  minMoraleFloor: 20,
  minStabilityFloor: 18,
  minBuildingIntegrityFloor: 25,
});

export interface FluidHazardCoolingEvent {
  cellIndex: number;
  gridX: number;
  gridZ: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  cooledVolume: number;
  basaltDelta: number;
}

export interface FluidHazardHeightfieldState {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  readonly cellCount: number;
  readonly terrainHeight: Float32Array;
  readonly waterDepth: Float32Array;
  readonly magmaDepth: Float32Array;
  readonly basaltHeight: Float32Array;
  readonly magmaSourceRate: Float32Array;
  readonly waterOutDelta: Float32Array;
  readonly magmaOutDelta: Float32Array;
  readonly steamX: Float32Array;
  readonly steamY: Float32Array;
  readonly steamZ: Float32Array;
  readonly steamLife: Float32Array;
  readonly steamMaxLife: Float32Array;
  readonly steamIntensity: Float32Array;
  readonly steamCellIndex: Int32Array;
  steamCursor: number;
  steamActiveCount: number;
  totalCoolingEvents: number;
  coolingEventsThisStep: number;
  cooledBasaltVolume: number;
  lastCoolingCellIndex: number;
  hasActiveMagma: boolean;
  hasActiveBasalt: boolean;
  simTimeSec: number;
  readonly scratchCoolingEvent: FluidHazardCoolingEvent;
}

export interface FluidHazardSnapshot {
  floodRisk: FluidHazardLevel;
  magmaRisk: FluidHazardLevel;
  dominantHazard: DominantFluidHazard;
  floodedVillageCells: number;
  magmaVillageCells: number;
  maxVillageWaterDepth: number;
  maxVillageMagmaDepth: number;
  activeWaterCells: number;
  activeMagmaCells: number;
  coolingEventCount: number;
  recentCoolingEvents: number;
  totalBasaltCells: number;
  cooledBasaltVolume: number;
  activeSteamCount: number;
  floodPopulationPenalty: number;
  floodMoralePenalty: number;
  floodStabilityPenalty: number;
  floodBuildingPenalty: number;
  magmaPopulationPenalty: number;
  magmaMoralePenalty: number;
  magmaStabilityPenalty: number;
  magmaBuildingPenalty: number;
  floodWarningFa: string | null;
  floodHintFa: string | null;
  magmaWarningFa: string | null;
  magmaHintFa: string | null;
  coolingNoteFa: string | null;
}

export interface FluidHazardSnapshotOptions {
  readonly villageCenterX?: number;
  readonly villageCenterZ?: number;
  readonly villageRadiusCells?: number;
  readonly config?: FluidHazardConfig;
}

export interface FluidHazardImpactParams {
  readonly snapshot: Readonly<FluidHazardSnapshot>;
  readonly population: number;
  readonly morale: number;
  readonly stability: number;
  readonly buildingIntegrity: number;
  readonly config?: FluidHazardConfig;
}

export interface FluidHazardImpactResult {
  readonly nextPopulation: number;
  readonly nextMorale: number;
  readonly nextStability: number;
  readonly nextBuildingIntegrity: number;
  readonly appliedFloodPopulationLoss: number;
  readonly appliedMagmaPopulationLoss: number;
  readonly appliedPopulationLoss: number;
  readonly appliedMoraleLoss: number;
  readonly appliedStabilityLoss: number;
  readonly appliedBuildingLoss: number;
  readonly antiSoftLockClamped: boolean;
}

export interface FluidHazardVisualBudget {
  readonly enabled: boolean;
  readonly simIntervalSec: number;
  readonly maxMagmaBasaltInstances: number;
  readonly maxSteamInstances: number;
  readonly isLowSafeMode: boolean;
}

export const FLUID_HAZARD_TEXT_FA = Object.freeze({
  floodActiveWarning: 'سیلاب در روستا! آب وارد محدوده سکونت شده است.',
  floodActiveHint: 'با ابزار «بلندی» زمین پیرامون روستا را بالا بیاورید یا مسیر آب را منحرف کنید.',
  floodWarning: 'هشدار آب‌گرفتگی در حاشیه روستا',
  floodWarningHint: 'بستر روستا را کمی بالا بیاورید تا جلوی پیشروی آب گرفته شود.',
  magmaActiveWarning: 'جریان مذاب به روستا نزدیک شد! خطر حرارتی شدید برای بناها.',
  magmaActiveHint: 'آب را به مسیر مذاب هدایت کنید تا به سنگ سرد شود یا با بالا آوردن زمین سد بسازید.',
  magmaWarning: 'هشدار جریان مذاب آتشفشانی',
  magmaWarningHint: 'با چشمه آب مذاب را سرد کنید تا به سنگ بازالتی ایمن تبدیل شود.',
  coolingNote: 'برخورد آب و مذاب باعث سرد شدن گدازه و شکل‌گیری سنگ بازالتی شد.',
});

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const v = Math.floor(value);
  if (v < min) return min;
  if (v > max) return max;
  return v;
}

/**
 * Allocates a reusable dual-fluid heightfield state once.
 * Subsequent simulation steps perform zero heap allocations.
 */
export function createFluidHazardHeightfieldState(
  width: number = DEFAULT_FLUID_GRID_SIZE,
  height: number = width,
  cellSize: number = 1,
  options?: { readonly initialTerrainHeight?: number },
): FluidHazardHeightfieldState {
  const safeW = clampInt(width, MIN_FLUID_GRID_SIZE, MAX_FLUID_GRID_SIZE, DEFAULT_FLUID_GRID_SIZE);
  const safeH = clampInt(height, MIN_FLUID_GRID_SIZE, MAX_FLUID_GRID_SIZE, safeW);
  const safeCellSize = clamp(finiteOr(cellSize, 1), 0.1, 100);
  const cellCount = safeW * safeH;
  const baseH = finiteOr(options?.initialTerrainHeight, 0);

  const terrainHeight = new Float32Array(cellCount);
  if (baseH !== 0) {
    terrainHeight.fill(baseH);
  }

  return {
    width: safeW,
    height: safeH,
    cellSize: safeCellSize,
    cellCount,
    terrainHeight,
    waterDepth: new Float32Array(cellCount),
    magmaDepth: new Float32Array(cellCount),
    basaltHeight: new Float32Array(cellCount),
    magmaSourceRate: new Float32Array(cellCount),
    waterOutDelta: new Float32Array(cellCount),
    magmaOutDelta: new Float32Array(cellCount),
    steamX: new Float32Array(MAX_FLUID_STEAM_EVENTS),
    steamY: new Float32Array(MAX_FLUID_STEAM_EVENTS),
    steamZ: new Float32Array(MAX_FLUID_STEAM_EVENTS),
    steamLife: new Float32Array(MAX_FLUID_STEAM_EVENTS),
    steamMaxLife: new Float32Array(MAX_FLUID_STEAM_EVENTS),
    steamIntensity: new Float32Array(MAX_FLUID_STEAM_EVENTS),
    steamCellIndex: new Int32Array(MAX_FLUID_STEAM_EVENTS),
    steamCursor: 0,
    steamActiveCount: 0,
    totalCoolingEvents: 0,
    coolingEventsThisStep: 0,
    cooledBasaltVolume: 0,
    lastCoolingCellIndex: -1,
    hasActiveMagma: false,
    hasActiveBasalt: false,
    simTimeSec: 0,
    scratchCoolingEvent: {
      cellIndex: -1,
      gridX: 0,
      gridZ: 0,
      worldX: 0,
      worldY: 0,
      worldZ: 0,
      cooledVolume: 0,
      basaltDelta: 0,
    },
  };
}

/**
 * Creates a reusable empty snapshot object for zero-allocation polling.
 */
export function createEmptyFluidHazardSnapshot(): FluidHazardSnapshot {
  return {
    floodRisk: 'none',
    magmaRisk: 'none',
    dominantHazard: 'none',
    floodedVillageCells: 0,
    magmaVillageCells: 0,
    maxVillageWaterDepth: 0,
    maxVillageMagmaDepth: 0,
    activeWaterCells: 0,
    activeMagmaCells: 0,
    coolingEventCount: 0,
    recentCoolingEvents: 0,
    totalBasaltCells: 0,
    cooledBasaltVolume: 0,
    activeSteamCount: 0,
    floodPopulationPenalty: 0,
    floodMoralePenalty: 0,
    floodStabilityPenalty: 0,
    floodBuildingPenalty: 0,
    magmaPopulationPenalty: 0,
    magmaMoralePenalty: 0,
    magmaStabilityPenalty: 0,
    magmaBuildingPenalty: 0,
    floodWarningFa: null,
    floodHintFa: null,
    magmaWarningFa: null,
    magmaHintFa: null,
    coolingNoteFa: null,
  };
}

/**
 * Resets all fluids, basalt, steam events, and counters cleanly in-place (zero allocation).
 */
export function resetFluidHazardHeightfieldStateInPlace(state: FluidHazardHeightfieldState): void {
  state.waterDepth.fill(0);
  state.magmaDepth.fill(0);
  state.basaltHeight.fill(0);
  state.magmaSourceRate.fill(0);
  state.waterOutDelta.fill(0);
  state.magmaOutDelta.fill(0);
  state.steamLife.fill(0);
  state.steamIntensity.fill(0);
  state.steamCellIndex.fill(-1);
  state.steamCursor = 0;
  state.steamActiveCount = 0;
  state.totalCoolingEvents = 0;
  state.coolingEventsThisStep = 0;
  state.cooledBasaltVolume = 0;
  state.lastCoolingCellIndex = -1;
  state.hasActiveMagma = false;
  state.hasActiveBasalt = false;
  state.simTimeSec = 0;
}

/**
 * Copies terrain heights (and optionally water depth) from a LivingTerrainGrid/LivingWaterFlowState
 * into the fluid hazard heightfield in-place without allocating memory.
 */
export function syncFluidTerrainFromLivingGridInPlace(
  state: FluidHazardHeightfieldState,
  grid: LivingTerrainGrid | null | undefined,
  flow?: LivingWaterFlowState | null | undefined,
  options?: { readonly syncWaterDepth?: boolean },
): boolean {
  if (!grid || !grid.heights) return false;
  const count = Math.min(state.cellCount, grid.heights.length);
  if (count <= 0) return false;

  const shouldSyncWater = options?.syncWaterDepth !== false && flow?.waterDepth != null;
  const waterArr = flow?.waterDepth;

  for (let i = 0; i < count; i += 1) {
    const h = grid.heights[i];
    state.terrainHeight[i] = Number.isFinite(h) ? h : 0;
    if (shouldSyncWater && waterArr && i < waterArr.length) {
      const w = waterArr[i];
      state.waterDepth[i] = Number.isFinite(w) && w > 0 ? Math.min(12, w) : 0;
    }
  }
  return true;
}

/**
 * Injects a localized volume of water or magma at cell (x, z) safely.
 */
export function injectFluidSourceInPlace(
  state: FluidHazardHeightfieldState,
  kind: FluidKind,
  x: number,
  z: number,
  amount: number,
  config: FluidHazardConfig = DEFAULT_FLUID_HAZARD_CONFIG,
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(amount) || amount <= 0) {
    return false;
  }
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  if (ix < 0 || ix >= state.width || iz < 0 || iz >= state.height) {
    return false;
  }
  const idx = iz * state.width + ix;
  const maxD = clamp(finiteOr(config.maxFluidDepth, 12), 0.5, 50);

  if (kind === 'water') {
    const cur = Number.isFinite(state.waterDepth[idx]) && state.waterDepth[idx] > 0 ? state.waterDepth[idx] : 0;
    state.waterDepth[idx] = Math.min(maxD, cur + amount);
  } else {
    const cur = Number.isFinite(state.magmaDepth[idx]) && state.magmaDepth[idx] > 0 ? state.magmaDepth[idx] : 0;
    const next = Math.min(maxD, cur + amount);
    state.magmaDepth[idx] = next;
    if (next > config.magmaMinThreshold) {
      state.hasActiveMagma = true;
    }
  }
  return true;
}

/**
 * Sets or clears a continuous magma vent emission rate at cell (x, z).
 */
export function setMagmaVentSourceInPlace(
  state: FluidHazardHeightfieldState,
  x: number,
  z: number,
  ratePerSec: number,
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  if (ix < 0 || ix >= state.width || iz < 0 || iz >= state.height) return false;
  const idx = iz * state.width + ix;
  const safeRate = Number.isFinite(ratePerSec) && ratePerSec > 0 ? Math.min(4, ratePerSec) : 0;
  state.magmaSourceRate[idx] = safeRate;
  if (safeRate > 0) {
    state.hasActiveMagma = true;
  }
  return true;
}

/**
 * Activates a deep volcanic magma seep when player excavates deeply inside a volcanic biome.
 * Never activates outside volcanic biomes.
 */
export function updateVolcanicDeepExcavationVentInPlace(
  state: FluidHazardHeightfieldState,
  isVolcanicBiome: boolean,
  baselineHeight: number,
  carveThreshold: number = VOLCANIC_MAGMA_VENT_CARVE_THRESHOLD,
  ventRatePerSec = 0.28,
): number {
  if (!isVolcanicBiome) {
    state.magmaSourceRate.fill(0);
    return 0;
  }
  const safeBase = finiteOr(baselineHeight, 0);
  const safeThreshold = Number.isFinite(carveThreshold) ? carveThreshold : VOLCANIC_MAGMA_VENT_CARVE_THRESHOLD;
  const safeRate = clamp(finiteOr(ventRatePerSec, 0.28), 0.05, 2.0);
  let activeVents = 0;

  for (let i = 0; i < state.cellCount; i += 1) {
    const h = Number.isFinite(state.terrainHeight[i]) ? state.terrainHeight[i] : safeBase;
    if (h - safeBase <= safeThreshold) {
      state.magmaSourceRate[i] = safeRate;
      activeVents += 1;
    } else if (state.magmaSourceRate[i] > 0) {
      state.magmaSourceRate[i] = 0;
    }
  }
  if (activeVents > 0) {
    state.hasActiveMagma = true;
  }
  return activeVents;
}

/**
 * Records a short-lived steam puff event into the pre-allocated ring buffer (zero allocation).
 */
function recordSteamEventInPlace(
  state: FluidHazardHeightfieldState,
  cellIndex: number,
  worldX: number,
  worldY: number,
  worldZ: number,
  intensity: number,
  durationSec: number,
): void {
  const slot = state.steamCursor;
  state.steamCursor = (slot + 1) % MAX_FLUID_STEAM_EVENTS;

  const wasActive = state.steamLife[slot] > EPS;
  state.steamCellIndex[slot] = cellIndex;
  state.steamX[slot] = worldX;
  state.steamY[slot] = worldY;
  state.steamZ[slot] = worldZ;
  const safeDur = clamp(finiteOr(durationSec, 2.8), 0.4, 12);
  state.steamMaxLife[slot] = safeDur;
  state.steamLife[slot] = safeDur;
  state.steamIntensity[slot] = clamp(finiteOr(intensity, 0.5), 0.15, 2.0);
  if (!wasActive) {
    state.steamActiveCount = Math.min(MAX_FLUID_STEAM_EVENTS, state.steamActiveCount + 1);
  }
}

/**
 * Performs water-magma contact cooling inside a single cell:
 * - Reduces volume of both water and magma at the contact point
 * - Raises solid basalt rock height slightly
 * - Records coordinates in the pre-allocated steam event ring buffer
 *
 * Returns true when a cooling reaction occurred. Zero heap allocations.
 */
export function coolMagmaWithWater(
  state: FluidHazardHeightfieldState,
  cellIndex: number,
  dt: number = 0.1,
  config: FluidHazardConfig = DEFAULT_FLUID_HAZARD_CONFIG,
  outEvent?: FluidHazardCoolingEvent | null,
): boolean {
  if (!Number.isFinite(cellIndex) || !Number.isFinite(dt) || dt <= 0) return false;
  const idx = Math.floor(cellIndex);
  if (idx < 0 || idx >= state.cellCount) return false;

  const wRaw = state.waterDepth[idx];
  const mRaw = state.magmaDepth[idx];
  const water = Number.isFinite(wRaw) && wRaw > 0 ? wRaw : 0;
  const magma = Number.isFinite(mRaw) && mRaw > 0 ? mRaw : 0;
  if (water <= config.waterMinThreshold || magma <= config.magmaMinThreshold) {
    return false;
  }

  const maxCoolRate = clamp(finiteOr(config.coolingRate, 3.2), 0.1, 20);
  const cooled = Math.min(water, magma, maxCoolRate * Math.min(0.25, dt));
  if (cooled <= EPS) return false;

  const nextWater = water - cooled;
  const nextMagma = magma - cooled;
  state.waterDepth[idx] = nextWater > config.waterMinThreshold ? nextWater : 0;
  state.magmaDepth[idx] = nextMagma > config.magmaMinThreshold ? nextMagma : 0;

  const basaltGain = cooled * clamp(finiteOr(config.basaltGainPerUnitCooled, 0.45), 0.05, 2.0);
  const prevBasalt = Number.isFinite(state.basaltHeight[idx]) && state.basaltHeight[idx] > 0
    ? state.basaltHeight[idx]
    : 0;
  const maxBasalt = clamp(finiteOr(config.maxBasaltHeight, 6), 0.5, 20);
  const nextBasalt = Math.min(maxBasalt, prevBasalt + basaltGain);
  const appliedBasaltDelta = nextBasalt - prevBasalt;
  state.basaltHeight[idx] = nextBasalt;
  if (nextBasalt > EPS) {
    state.hasActiveBasalt = true;
  }

  const gridZ = Math.floor(idx / state.width);
  const gridX = idx - gridZ * state.width;
  const halfSpanX = (state.width - 1) * state.cellSize * 0.5;
  const halfSpanZ = (state.height - 1) * state.cellSize * 0.5;
  const worldX = gridX * state.cellSize - halfSpanX;
  const worldZ = gridZ * state.cellSize - halfSpanZ;
  const terrainY = Number.isFinite(state.terrainHeight[idx]) ? state.terrainHeight[idx] : 0;
  const worldY = terrainY + nextBasalt;

  state.totalCoolingEvents += 1;
  state.coolingEventsThisStep += 1;
  state.cooledBasaltVolume += appliedBasaltDelta;
  state.lastCoolingCellIndex = idx;

  recordSteamEventInPlace(
    state,
    idx,
    worldX,
    worldY,
    worldZ,
    Math.min(2, 0.35 + cooled * 2.5),
    config.steamDurationSec,
  );

  const target = outEvent ?? state.scratchCoolingEvent;
  target.cellIndex = idx;
  target.gridX = gridX;
  target.gridZ = gridZ;
  target.worldX = worldX;
  target.worldY = worldY;
  target.worldZ = worldZ;
  target.cooledVolume = cooled;
  target.basaltDelta = appliedBasaltDelta;
  return true;
}

/**
 * Pure helper computing 4-neighbor downhill outflow into a pre-allocated delta buffer.
 * Strictly zero heap allocation and mass-conserving.
 */
function computeFluidOutflowInPlace(
  depthArr: Float32Array,
  deltaArr: Float32Array,
  terrainArr: Float32Array,
  basaltArr: Float32Array,
  width: number,
  height: number,
  cellSize: number,
  flowRate: number,
  minThreshold: number,
  maxOutflowFraction: number,
  dt: number,
): void {
  deltaArr.fill(0);
  const invCellScale = 1 / Math.max(0.25, cellSize);
  const stepFactor = clamp(flowRate * dt * invCellScale * 0.5, 0, 0.95);

  for (let z = 0; z < height; z += 1) {
    const row = z * width;
    for (let x = 0; x < width; x += 1) {
      const idx = row + x;
      const rawD = depthArr[idx];
      if (!Number.isFinite(rawD) || rawD <= minThreshold) {
        depthArr[idx] = 0;
        continue;
      }

      const tY = Number.isFinite(terrainArr[idx]) ? terrainArr[idx] : 0;
      const bY = Number.isFinite(basaltArr[idx]) && basaltArr[idx] > 0 ? basaltArr[idx] : 0;
      const surfaceY = tY + bY + rawD;

      let diffL = 0;
      let diffR = 0;
      let diffU = 0;
      let diffD = 0;
      let totalDiff = 0;
      let maxDiff = 0;

      if (x > 0) {
        const n = idx - 1;
        const nY =
          (Number.isFinite(terrainArr[n]) ? terrainArr[n] : 0) +
          (Number.isFinite(basaltArr[n]) && basaltArr[n] > 0 ? basaltArr[n] : 0) +
          (Number.isFinite(depthArr[n]) && depthArr[n] > 0 ? depthArr[n] : 0);
        const diff = surfaceY - nY;
        if (diff > EPS) {
          diffL = diff;
          totalDiff += diff;
          if (diff > maxDiff) maxDiff = diff;
        }
      }
      if (x + 1 < width) {
        const n = idx + 1;
        const nY =
          (Number.isFinite(terrainArr[n]) ? terrainArr[n] : 0) +
          (Number.isFinite(basaltArr[n]) && basaltArr[n] > 0 ? basaltArr[n] : 0) +
          (Number.isFinite(depthArr[n]) && depthArr[n] > 0 ? depthArr[n] : 0);
        const diff = surfaceY - nY;
        if (diff > EPS) {
          diffR = diff;
          totalDiff += diff;
          if (diff > maxDiff) maxDiff = diff;
        }
      }
      if (z > 0) {
        const n = idx - width;
        const nY =
          (Number.isFinite(terrainArr[n]) ? terrainArr[n] : 0) +
          (Number.isFinite(basaltArr[n]) && basaltArr[n] > 0 ? basaltArr[n] : 0) +
          (Number.isFinite(depthArr[n]) && depthArr[n] > 0 ? depthArr[n] : 0);
        const diff = surfaceY - nY;
        if (diff > EPS) {
          diffU = diff;
          totalDiff += diff;
          if (diff > maxDiff) maxDiff = diff;
        }
      }
      if (z + 1 < height) {
        const n = idx + width;
        const nY =
          (Number.isFinite(terrainArr[n]) ? terrainArr[n] : 0) +
          (Number.isFinite(basaltArr[n]) && basaltArr[n] > 0 ? basaltArr[n] : 0) +
          (Number.isFinite(depthArr[n]) && depthArr[n] > 0 ? depthArr[n] : 0);
        const diff = surfaceY - nY;
        if (diff > EPS) {
          diffD = diff;
          totalDiff += diff;
          if (diff > maxDiff) maxDiff = diff;
        }
      }

      if (totalDiff <= EPS) continue;

      // Limit outflow both by maxDiff (prevents overshoot/sloshing) and rawD * maxOutflowFraction
      const desiredOut = Math.min(rawD * maxOutflowFraction, Math.max(rawD * stepFactor, maxDiff * stepFactor * 0.5));
      const clampedOut = Math.min(rawD * maxOutflowFraction, desiredOut);
      if (clampedOut <= EPS) continue;

      const invTotal = clampedOut / totalDiff;
      deltaArr[idx] -= clampedOut;
      if (diffL > 0) deltaArr[idx - 1] += diffL * invTotal;
      if (diffR > 0) deltaArr[idx + 1] += diffR * invTotal;
      if (diffU > 0) deltaArr[idx - width] += diffU * invTotal;
      if (diffD > 0) deltaArr[idx + width] += diffD * invTotal;
    }
  }
}

/**
 * Advances both fluids (water & magma) by one deterministic step, executes water-magma
 * cooling into basalt rock, and updates steam event lifetimes in-place.
 *
 * Strictly ZERO heap allocations. Safe against NaN, Infinity, and negative values.
 * Returns number of water-magma cooling reactions triggered this step.
 */
export function stepFluidHeightfieldInto(
  state: FluidHazardHeightfieldState,
  rawDt: number,
  config: FluidHazardConfig = DEFAULT_FLUID_HAZARD_CONFIG,
): number {
  state.coolingEventsThisStep = 0;
  if (!Number.isFinite(rawDt) || rawDt <= 0) {
    return 0;
  }
  const dt = Math.min(0.15, rawDt);
  state.simTimeSec += dt;

  const {
    cellCount,
    width,
    height,
    cellSize,
    terrainHeight,
    waterDepth,
    magmaDepth,
    basaltHeight,
    magmaSourceRate,
    waterOutDelta,
    magmaOutDelta,
  } = state;

  const maxDepth = clamp(finiteOr(config.maxFluidDepth, 12), 0.5, 50);
  const waterMin = clamp(finiteOr(config.waterMinThreshold, 0.002), 1e-5, 0.1);
  const magmaMin = clamp(finiteOr(config.magmaMinThreshold, 0.003), 1e-5, 0.1);
  const maxOutFrac = clamp(finiteOr(config.maxOutflowFraction, 0.85), 0.1, 0.95);
  const waterRate = clamp(finiteOr(config.waterViscosityRate, 4.8), 0.05, 20);
  const magmaRate = clamp(finiteOr(config.magmaViscosityRate, 0.95), 0.01, 20);
  const waterEvap = clamp(finiteOr(config.waterEvaporationPerSec, 0.008), 0, 1) * dt;
  const magmaAmbient = clamp(finiteOr(config.magmaAmbientCoolingPerSec, 0.002), 0, 1) * dt;

  // 1. Emit active magma vents & sanitize buffers against NaN/negative drift
  let anyMagma = false;
  let anyBasalt = false;
  for (let i = 0; i < cellCount; i += 1) {
    if (!Number.isFinite(terrainHeight[i])) terrainHeight[i] = 0;
    if (!Number.isFinite(basaltHeight[i]) || basaltHeight[i] < 0) basaltHeight[i] = 0;
    if (basaltHeight[i] > EPS) anyBasalt = true;

    const w = waterDepth[i];
    waterDepth[i] = Number.isFinite(w) && w > waterMin ? Math.min(maxDepth, w) : 0;

    const rate = magmaSourceRate[i];
    let m = magmaDepth[i];
    m = Number.isFinite(m) && m > 0 ? m : 0;
    if (Number.isFinite(rate) && rate > 0) {
      m = Math.min(maxDepth, m + rate * dt);
    }
    magmaDepth[i] = m > magmaMin ? Math.min(maxDepth, m) : 0;
    if (magmaDepth[i] > 0) anyMagma = true;
  }

  // 2. Low-viscosity water downhill step
  computeFluidOutflowInPlace(
    waterDepth,
    waterOutDelta,
    terrainHeight,
    basaltHeight,
    width,
    height,
    cellSize,
    waterRate,
    waterMin,
    maxOutFrac,
    dt,
  );

  // 3. High-viscosity magma downhill step (only when magma is present to save mobile CPU!)
  const hadMagma = anyMagma;
  if (hadMagma) {
    computeFluidOutflowInPlace(
      magmaDepth,
      magmaOutDelta,
      terrainHeight,
      basaltHeight,
      width,
      height,
      cellSize,
      magmaRate,
      magmaMin,
      maxOutFrac,
      dt,
    );
  }

  // 4. Integrate deltas + gentle ambient decay + execute water-magma cooling reaction
  anyMagma = false;
  for (let i = 0; i < cellCount; i += 1) {
    let nextW = waterDepth[i] + waterOutDelta[i];
    if (!Number.isFinite(nextW) || nextW <= waterMin) {
      nextW = 0;
    } else {
      nextW = Math.max(0, Math.min(maxDepth, nextW - waterEvap));
      if (nextW <= waterMin) nextW = 0;
    }
    waterDepth[i] = nextW;

    if (hadMagma) {
      let nextM = magmaDepth[i] + magmaOutDelta[i];
      if (!Number.isFinite(nextM) || nextM <= magmaMin) {
        nextM = 0;
      } else {
        nextM = Math.max(0, Math.min(maxDepth, nextM - magmaAmbient));
        if (nextM <= magmaMin) nextM = 0;
      }
      magmaDepth[i] = nextM;

      if (nextW > waterMin && nextM > magmaMin) {
        coolMagmaWithWater(state, i, dt, config, state.scratchCoolingEvent);
        if (basaltHeight[i] > EPS) anyBasalt = true;
      }
      if (magmaDepth[i] > magmaMin) {
        anyMagma = true;
      }
    }
  }

  state.hasActiveMagma = anyMagma;
  state.hasActiveBasalt = anyBasalt;

  // 5. Update active steam puffs in-place (zero allocations)
  let activeSteam = 0;
  for (let i = 0; i < MAX_FLUID_STEAM_EVENTS; i += 1) {
    const life = state.steamLife[i];
    if (life > EPS) {
      const nextLife = life - dt;
      if (nextLife > EPS) {
        state.steamLife[i] = nextLife;
        state.steamY[i] += dt * 0.45;
        activeSteam += 1;
      } else {
        state.steamLife[i] = 0;
        state.steamIntensity[i] = 0;
      }
    }
  }
  state.steamActiveCount = activeSteam;

  return state.coolingEventsThisStep;
}

/**
 * Evaluates separate floodRisk vs magmaRisk and cooling counts inside the village zone.
 * Strictly zero heap allocations: writes directly into caller-provided `out`.
 */
export function computeFluidHazardSnapshotInto(
  state: FluidHazardHeightfieldState,
  out: FluidHazardSnapshot,
  options?: FluidHazardSnapshotOptions,
): FluidHazardSnapshot {
  const cfg = options?.config ?? DEFAULT_FLUID_HAZARD_CONFIG;
  const cx = finiteOr(options?.villageCenterX, (state.width - 1) * 0.5);
  const cz = finiteOr(options?.villageCenterZ, (state.height - 1) * 0.5);
  const radius = clamp(
    finiteOr(options?.villageRadiusCells, cfg.villageRadiusCells),
    1.0,
    Math.max(state.width, state.height) * 0.5,
  );
  const radiusSq = radius * radius;

  let activeWaterCells = 0;
  let activeMagmaCells = 0;
  let totalBasaltCells = 0;
  let floodedVillageCells = 0;
  let deepFloodVillageCells = 0;
  let maxVillageWaterDepth = 0;
  let magmaVillageCells = 0;
  let deepMagmaVillageCells = 0;
  let maxVillageMagmaDepth = 0;

  for (let z = 0; z < state.height; z += 1) {
    const dz = z - cz;
    const dzSq = dz * dz;
    const row = z * state.width;
    for (let x = 0; x < state.width; x += 1) {
      const idx = row + x;
      const w = Number.isFinite(state.waterDepth[idx]) ? state.waterDepth[idx] : 0;
      const m = Number.isFinite(state.magmaDepth[idx]) ? state.magmaDepth[idx] : 0;
      const b = Number.isFinite(state.basaltHeight[idx]) ? state.basaltHeight[idx] : 0;

      if (w > cfg.waterMinThreshold) activeWaterCells += 1;
      if (m > cfg.magmaMinThreshold) activeMagmaCells += 1;
      if (b > 0.01) totalBasaltCells += 1;

      const dx = x - cx;
      if (dx * dx + dzSq <= radiusSq) {
        if (w > maxVillageWaterDepth) maxVillageWaterDepth = w;
        if (w >= cfg.floodWarningDepth) floodedVillageCells += 1;
        if (w >= cfg.floodActiveDepth) deepFloodVillageCells += 1;

        if (m > maxVillageMagmaDepth) maxVillageMagmaDepth = m;
        if (m >= cfg.magmaWarningDepth) magmaVillageCells += 1;
        if (m >= cfg.magmaActiveDepth) deepMagmaVillageCells += 1;
      }
    }
  }

  // Distinct flood risk classification
  let floodRisk: FluidHazardLevel = 'none';
  if (
    deepFloodVillageCells >= cfg.floodActiveCellCount ||
    (floodedVillageCells >= cfg.floodActiveCellCount + 2 &&
      maxVillageWaterDepth >= cfg.floodWarningDepth * 1.45)
  ) {
    floodRisk = 'active';
  } else if (floodedVillageCells >= cfg.floodWarningCellCount) {
    floodRisk = 'warning';
  }

  // Distinct magma risk classification
  let magmaRisk: FluidHazardLevel = 'none';
  if (
    deepMagmaVillageCells >= cfg.magmaActiveCellCount ||
    (magmaVillageCells >= cfg.magmaActiveCellCount + 1 &&
      maxVillageMagmaDepth >= cfg.magmaWarningDepth * 1.35)
  ) {
    magmaRisk = 'active';
  } else if (magmaVillageCells >= cfg.magmaWarningCellCount) {
    magmaRisk = 'warning';
  }

  let dominantHazard: DominantFluidHazard = 'none';
  if (floodRisk !== 'none' && magmaRisk !== 'none') {
    dominantHazard = 'both';
  } else if (magmaRisk !== 'none') {
    dominantHazard = 'magma';
  } else if (floodRisk !== 'none') {
    dominantHazard = 'flood';
  }

  // Penalties: magma exerts heavier thermal damage on buildings & population than water flood
  let floodPop = 0;
  let floodMorale = 0;
  let floodStab = 0;
  let floodBuild = 0;
  if (floodRisk === 'active') {
    const fInt = clamp((deepFloodVillageCells + floodedVillageCells * 0.5) / 10 + maxVillageWaterDepth * 0.35, 0.5, 1.8);
    floodPop = Math.max(1, Math.min(5, Math.round(2 * fInt)));
    floodMorale = Math.max(2, Math.min(8, Math.round(4 * fInt)));
    floodStab = Math.max(1, Math.min(6, Math.round(3 * fInt)));
    floodBuild = Math.max(0, Math.min(4, Math.round(1.5 * fInt)));
  } else if (floodRisk === 'warning') {
    floodMorale = 1;
  }

  let magmaPop = 0;
  let magmaMorale = 0;
  let magmaStab = 0;
  let magmaBuild = 0;
  if (magmaRisk === 'active') {
    const mInt = clamp((deepMagmaVillageCells + magmaVillageCells * 0.65) / 6 + maxVillageMagmaDepth * 0.55, 0.7, 2.2);
    magmaPop = Math.max(2, Math.min(9, Math.round(3.5 * mInt)));
    magmaMorale = Math.max(4, Math.min(14, Math.round(6 * mInt)));
    magmaStab = Math.max(3, Math.min(10, Math.round(5 * mInt)));
    magmaBuild = Math.max(3, Math.min(14, Math.round(5.5 * mInt)));
  } else if (magmaRisk === 'warning') {
    magmaMorale = 2;
    magmaBuild = 1;
  }

  out.floodRisk = floodRisk;
  out.magmaRisk = magmaRisk;
  out.dominantHazard = dominantHazard;
  out.floodedVillageCells = floodedVillageCells;
  out.magmaVillageCells = magmaVillageCells;
  out.maxVillageWaterDepth = Math.round(maxVillageWaterDepth * 100) / 100;
  out.maxVillageMagmaDepth = Math.round(maxVillageMagmaDepth * 100) / 100;
  out.activeWaterCells = activeWaterCells;
  out.activeMagmaCells = activeMagmaCells;
  out.coolingEventCount = state.totalCoolingEvents;
  out.recentCoolingEvents = state.coolingEventsThisStep;
  out.totalBasaltCells = totalBasaltCells;
  out.cooledBasaltVolume = Math.round(state.cooledBasaltVolume * 100) / 100;
  out.activeSteamCount = state.steamActiveCount;

  out.floodPopulationPenalty = floodPop;
  out.floodMoralePenalty = floodMorale;
  out.floodStabilityPenalty = floodStab;
  out.floodBuildingPenalty = floodBuild;
  out.magmaPopulationPenalty = magmaPop;
  out.magmaMoralePenalty = magmaMorale;
  out.magmaStabilityPenalty = magmaStab;
  out.magmaBuildingPenalty = magmaBuild;

  out.floodWarningFa =
    floodRisk === 'active'
      ? FLUID_HAZARD_TEXT_FA.floodActiveWarning
      : floodRisk === 'warning'
        ? FLUID_HAZARD_TEXT_FA.floodWarning
        : null;
  out.floodHintFa =
    floodRisk === 'active'
      ? FLUID_HAZARD_TEXT_FA.floodActiveHint
      : floodRisk === 'warning'
        ? FLUID_HAZARD_TEXT_FA.floodWarningHint
        : null;

  out.magmaWarningFa =
    magmaRisk === 'active'
      ? FLUID_HAZARD_TEXT_FA.magmaActiveWarning
      : magmaRisk === 'warning'
        ? FLUID_HAZARD_TEXT_FA.magmaWarning
        : null;
  out.magmaHintFa =
    magmaRisk === 'active'
      ? FLUID_HAZARD_TEXT_FA.magmaActiveHint
      : magmaRisk === 'warning'
        ? FLUID_HAZARD_TEXT_FA.magmaWarningHint
        : null;

  out.coolingNoteFa = state.steamActiveCount > 0 ? FLUID_HAZARD_TEXT_FA.coolingNote : null;
  return out;
}

/**
 * Applies separated flood & magma village penalties with strict anti-Soft-Lock floors
 * so the player's settlement can never become deadlocked.
 */
export function applyFluidHazardVillageImpact(
  params: FluidHazardImpactParams,
): FluidHazardImpactResult {
  const cfg = params.config ?? DEFAULT_FLUID_HAZARD_CONFIG;
  const snap = params.snapshot;
  const safePop = Math.max(0, Math.round(finiteOr(params.population, 0)));
  const safeMorale = clamp(finiteOr(params.morale, 75), 0, 100);
  const safeStab = clamp(finiteOr(params.stability, 75), 0, 100);
  const safeBuild = clamp(finiteOr(params.buildingIntegrity, 100), 0, 100);

  const floodPopLoss = snap.floodRisk === 'active' ? Math.max(0, Math.round(finiteOr(snap.floodPopulationPenalty, 0))) : 0;
  const magmaPopLoss = snap.magmaRisk === 'active' ? Math.max(0, Math.round(finiteOr(snap.magmaPopulationPenalty, 0))) : 0;
  const totalPopLoss = floodPopLoss + magmaPopLoss;

  const totalMoraleLoss =
    (snap.floodRisk === 'active' ? Math.max(0, Math.round(finiteOr(snap.floodMoralePenalty, 0))) : 0) +
    (snap.magmaRisk === 'active' ? Math.max(0, Math.round(finiteOr(snap.magmaMoralePenalty, 0))) : 0);

  const totalStabLoss =
    (snap.floodRisk === 'active' ? Math.max(0, Math.round(finiteOr(snap.floodStabilityPenalty, 0))) : 0) +
    (snap.magmaRisk === 'active' ? Math.max(0, Math.round(finiteOr(snap.magmaStabilityPenalty, 0))) : 0);

  const totalBuildLoss =
    (snap.floodRisk === 'active' ? Math.max(0, Math.round(finiteOr(snap.floodBuildingPenalty, 0))) : 0) +
    (snap.magmaRisk === 'active' ? Math.max(0, Math.round(finiteOr(snap.magmaBuildingPenalty, 0))) : 0);

  if (totalPopLoss === 0 && totalMoraleLoss === 0 && totalStabLoss === 0 && totalBuildLoss === 0) {
    return {
      nextPopulation: safePop,
      nextMorale: safeMorale,
      nextStability: safeStab,
      nextBuildingIntegrity: safeBuild,
      appliedFloodPopulationLoss: 0,
      appliedMagmaPopulationLoss: 0,
      appliedPopulationLoss: 0,
      appliedMoraleLoss: 0,
      appliedStabilityLoss: 0,
      appliedBuildingLoss: 0,
      antiSoftLockClamped: false,
    };
  }

  const popFloor = Math.min(safePop, cfg.minPopulationFloor);
  const moraleFloor = Math.min(safeMorale, cfg.minMoraleFloor);
  const stabFloor = Math.min(safeStab, cfg.minStabilityFloor);
  const buildFloor = Math.min(safeBuild, cfg.minBuildingIntegrityFloor);

  const rawPop = safePop - totalPopLoss;
  const rawMorale = safeMorale - totalMoraleLoss;
  const rawStab = safeStab - totalStabLoss;
  const rawBuild = safeBuild - totalBuildLoss;

  const antiSoftLockClamped =
    rawPop < popFloor || rawMorale < moraleFloor || rawStab < stabFloor || rawBuild < buildFloor;

  const nextPopulation = Math.max(popFloor, rawPop);
  const nextMorale = Math.max(moraleFloor, rawMorale);
  const nextStability = Math.max(stabFloor, rawStab);
  const nextBuildingIntegrity = Math.max(buildFloor, rawBuild);

  const appliedPop = safePop - nextPopulation;
  const appliedMagmaPop = Math.min(appliedPop, magmaPopLoss);
  const appliedFloodPop = Math.max(0, appliedPop - appliedMagmaPop);

  return {
    nextPopulation,
    nextMorale,
    nextStability,
    nextBuildingIntegrity,
    appliedFloodPopulationLoss: appliedFloodPop,
    appliedMagmaPopulationLoss: appliedMagmaPop,
    appliedPopulationLoss: appliedPop,
    appliedMoraleLoss: safeMorale - nextMorale,
    appliedStabilityLoss: safeStab - nextStability,
    appliedBuildingLoss: safeBuild - nextBuildingIntegrity,
    antiSoftLockClamped,
  };
}

/**
 * Resolves update frequency and InstancedMesh budgets honoring Auto-Lite,
 * deviceTierEngine, thermal presets, and prefersReducedMotion.
 */
export function resolveFluidHazardVisualBudget(
  thermalPresetId: ThermalPresetId = 'balanced',
  graphicsQuality: GraphicsQuality = 'high',
  prefersReducedMotion = false,
): FluidHazardVisualBudget {
  const layerBudget = resolveLivingWorldLayerBudget(graphicsQuality, thermalPresetId);
  if (layerBudget.isLowSafeMode || thermalPresetId === 'ultra_cool') {
    return {
      enabled: true,
      simIntervalSec: 0.18,
      maxMagmaBasaltInstances: 72,
      maxSteamInstances: prefersReducedMotion ? 10 : 18,
      isLowSafeMode: true,
    };
  }
  if (thermalPresetId === 'balanced') {
    return {
      enabled: true,
      simIntervalSec: 0.11,
      maxMagmaBasaltInstances: 128,
      maxSteamInstances: prefersReducedMotion ? 14 : 30,
      isLowSafeMode: false,
    };
  }
  return {
    enabled: true,
    simIntervalSec: 0.065,
    maxMagmaBasaltInstances: MAX_FLUID_MAGMA_BASALT_INSTANCES,
    maxSteamInstances: prefersReducedMotion ? 18 : MAX_FLUID_STEAM_INSTANCES,
    isLowSafeMode: false,
  };
}

/**
 * Writes combined Magma flow & cooled Basalt rock transforms + RGB colors into
 * a SINGLE InstancedMesh (1 Draw Call max) with ZERO heap allocations.
 */
export function writeFluidMagmaAndBasaltInstances(
  state: FluidHazardHeightfieldState,
  outMatrices: Float32Array,
  outColors: Float32Array | null,
  maxInstances: number,
  elapsedSec: number,
  prefersReducedMotion = false,
  renderTerrainHeights?: Float32Array | null,
): number {
  const cap = Math.min(
    Math.max(0, Math.floor(finiteOr(maxInstances, 0))),
    Math.floor(outMatrices.length / MATRIX_STRIDE),
    outColors ? Math.floor(outColors.length / COLOR_STRIDE) : Number.MAX_SAFE_INTEGER,
  );
  if (cap <= 0 || (!state.hasActiveMagma && !state.hasActiveBasalt)) {
    return 0;
  }

  const { width, height, cellSize, terrainHeight, magmaDepth, basaltHeight } = state;
  const hArr =
    renderTerrainHeights && renderTerrainHeights.length >= state.cellCount
      ? renderTerrainHeights
      : terrainHeight;
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;
  const safeTime = finiteOr(elapsedSec, 0);
  let written = 0;

  // First pass: cooled basalt rock formations (dark faceted charcoal stone)
  for (let z = 0; z < height && written < cap; z += 1) {
    const row = z * width;
    for (let x = 0; x < width && written < cap; x += 1) {
      const idx = row + x;
      const b = basaltHeight[idx];
      if (!Number.isFinite(b) || b < 0.03) continue;

      const tY = Number.isFinite(hArr[idx]) ? hArr[idx] : 0;
      const sx = cellSize * (0.72 + ((idx * 17) % 11) * 0.025);
      const sy = Math.max(0.14, b * 1.15);
      const sz = cellSize * (0.72 + ((idx * 29) % 11) * 0.025);
      const wx = x * cellSize - halfSpanX;
      const wy = tY + sy * 0.42;
      const wz = z * cellSize - halfSpanZ;

      const mo = written * MATRIX_STRIDE;
      outMatrices[mo + 0] = sx;
      outMatrices[mo + 1] = 0;
      outMatrices[mo + 2] = 0;
      outMatrices[mo + 3] = 0;
      outMatrices[mo + 4] = 0;
      outMatrices[mo + 5] = sy;
      outMatrices[mo + 6] = 0;
      outMatrices[mo + 7] = 0;
      outMatrices[mo + 8] = 0;
      outMatrices[mo + 9] = 0;
      outMatrices[mo + 10] = sz;
      outMatrices[mo + 11] = 0;
      outMatrices[mo + 12] = wx;
      outMatrices[mo + 13] = wy;
      outMatrices[mo + 14] = wz;
      outMatrices[mo + 15] = 1;

      if (outColors) {
        const co = written * COLOR_STRIDE;
        const shade = 0.16 + ((idx * 13) % 7) * 0.018;
        outColors[co + 0] = shade;
        outColors[co + 1] = shade * 1.05;
        outColors[co + 2] = shade * 1.18;
      }
      written += 1;
    }
  }

  // Second pass: active glowing magma blobs (fiery orange-gold, visually distinct from turquoise water)
  for (let z = 0; z < height && written < cap; z += 1) {
    const row = z * width;
    for (let x = 0; x < width && written < cap; x += 1) {
      const idx = row + x;
      const m = magmaDepth[idx];
      if (!Number.isFinite(m) || m < 0.02) continue;

      const tY = Number.isFinite(hArr[idx]) ? hArr[idx] : 0;
      const bY = Number.isFinite(basaltHeight[idx]) && basaltHeight[idx] > 0 ? basaltHeight[idx] : 0;
      const pulse = prefersReducedMotion ? 1.0 : 0.94 + Math.sin(safeTime * 2.8 + idx * 0.73) * 0.09;
      const sx = cellSize * 0.92 * pulse;
      const sy = Math.max(0.12, Math.min(0.95, m * 0.95)) * pulse;
      const sz = cellSize * 0.92 * pulse;
      const wx = x * cellSize - halfSpanX;
      const wy = tY + bY + sy * 0.45;
      const wz = z * cellSize - halfSpanZ;

      const mo = written * MATRIX_STRIDE;
      outMatrices[mo + 0] = sx;
      outMatrices[mo + 1] = 0;
      outMatrices[mo + 2] = 0;
      outMatrices[mo + 3] = 0;
      outMatrices[mo + 4] = 0;
      outMatrices[mo + 5] = sy;
      outMatrices[mo + 6] = 0;
      outMatrices[mo + 7] = 0;
      outMatrices[mo + 8] = 0;
      outMatrices[mo + 9] = 0;
      outMatrices[mo + 10] = sz;
      outMatrices[mo + 11] = 0;
      outMatrices[mo + 12] = wx;
      outMatrices[mo + 13] = wy;
      outMatrices[mo + 14] = wz;
      outMatrices[mo + 15] = 1;

      if (outColors) {
        const co = written * COLOR_STRIDE;
        const heat = prefersReducedMotion
          ? 0.55
          : 0.45 + 0.5 * (0.5 + 0.5 * Math.sin(safeTime * 3.4 + idx * 1.1));
        outColors[co + 0] = 0.98;
        outColors[co + 1] = 0.28 + heat * 0.42;
        outColors[co + 2] = 0.04 + heat * 0.1;
      }
      written += 1;
    }
  }

  return written;
}

/**
 * Writes rising steam puff matrices spawned at water-magma cooling points
 * into a single InstancedMesh (1 Draw Call max) with ZERO heap allocations.
 */
export function writeFluidSteamInstances(
  state: FluidHazardHeightfieldState,
  outMatrices: Float32Array,
  maxInstances: number,
  elapsedSec: number,
  prefersReducedMotion = false,
  renderTerrainHeights?: Float32Array | null,
): number {
  const cap = Math.min(
    Math.max(0, Math.floor(finiteOr(maxInstances, 0))),
    Math.floor(outMatrices.length / MATRIX_STRIDE),
    MAX_FLUID_STEAM_EVENTS,
  );
  if (cap <= 0 || state.steamActiveCount <= 0) {
    return 0;
  }

  const useRenderHeights =
    renderTerrainHeights != null && renderTerrainHeights.length >= state.cellCount;
  const safeTime = finiteOr(elapsedSec, 0);
  let written = 0;
  for (let i = 0; i < MAX_FLUID_STEAM_EVENTS && written < cap; i += 1) {
    const life = state.steamLife[i];
    if (!Number.isFinite(life) || life <= EPS) continue;
    const maxLife = Math.max(0.2, finiteOr(state.steamMaxLife[i], 2.8));
    const norm = clamp(life / maxLife, 0, 1);
    const fade = Math.sin(norm * Math.PI);
    const intensity = clamp(finiteOr(state.steamIntensity[i], 0.5), 0.15, 2.0);
    const drift = prefersReducedMotion ? 0 : Math.sin(safeTime * 1.8 + i * 1.37) * 0.14;
    const s = Math.max(0.05, (0.28 + (1 - norm) * 0.72) * intensity * fade);

    const cellIdx = state.steamCellIndex[i];
    let baseY = state.steamY[i];
    if (useRenderHeights && cellIdx >= 0 && cellIdx < state.cellCount) {
      const rY = renderTerrainHeights[cellIdx];
      const bY = state.basaltHeight[cellIdx];
      if (Number.isFinite(rY)) {
        baseY = rY + (Number.isFinite(bY) && bY > 0 ? bY : 0) + 0.12;
      }
    }

    const mo = written * MATRIX_STRIDE;
    outMatrices[mo + 0] = s;
    outMatrices[mo + 1] = 0;
    outMatrices[mo + 2] = 0;
    outMatrices[mo + 3] = 0;
    outMatrices[mo + 4] = 0;
    outMatrices[mo + 5] = s * 0.85;
    outMatrices[mo + 6] = 0;
    outMatrices[mo + 7] = 0;
    outMatrices[mo + 8] = 0;
    outMatrices[mo + 9] = 0;
    outMatrices[mo + 10] = s;
    outMatrices[mo + 11] = 0;
    outMatrices[mo + 12] = state.steamX[i] + drift;
    outMatrices[mo + 13] = baseY + (1 - norm) * 0.85;
    outMatrices[mo + 14] = state.steamZ[i] - drift * 0.6;
    outMatrices[mo + 15] = 1;
    written += 1;
  }

  return written;
}
