import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { LivingAtmosphereState } from './livingAtmosphereLightingEngine';
import type { LivingDayNightPaletteState } from './livingDayNightPaletteEngine';
import {
  sampleBilinearTerrainHeight,
  sampleCellMaxNeighborDrop,
} from './terraformingPreviewZoning';

const MATRIX_ELEMENT_COUNT = 16;
const COLOR_ELEMENT_COUNT = 3;

export const LIVING_SETTLEMENT_WINDOWS_SCHEMA_VERSION = 2 as const;

export const MAX_SETTLEMENT_STRUCTURES = 24;
export const MAX_SETTLEMENT_WINDOWS = 64;
export const MAX_SETTLEMENT_DELTA_SEC = 0.25;

export const SETTLEMENT_KIND_COTTAGE = 0 as const; // کلبه سقف قرمز
export const SETTLEMENT_KIND_HALL = 1 as const; // تالار

export type SettlementBuildingKind =
  | typeof SETTLEMENT_KIND_COTTAGE
  | typeof SETTLEMENT_KIND_HALL;

export interface SettlementWindowAnchor {
  readonly localX: number;
  readonly localY: number;
  readonly localZ: number;
  readonly localYaw: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Exact window pane anchors matching `createSettlementCottageGeometry()` in local building space.
 * Local +Z is the front door facade.
 */
export const COTTAGE_WINDOW_ANCHORS: readonly SettlementWindowAnchor[] = Object.freeze([
  Object.freeze({ localX: -0.175, localY: 0.34, localZ: 0.256, localYaw: 0, width: 0.115, height: 0.13 }),
  Object.freeze({ localX: 0.175, localY: 0.34, localZ: 0.256, localYaw: 0, width: 0.115, height: 0.13 }),
  Object.freeze({ localX: 0, localY: 0.34, localZ: -0.256, localYaw: Math.PI, width: 0.13, height: 0.13 }),
  Object.freeze({ localX: 0.316, localY: 0.34, localZ: 0, localYaw: Math.PI * 0.5, width: 0.125, height: 0.13 }),
]);

/**
 * Exact window pane anchors matching `createSettlementHallGeometry()` in local building space.
 * Includes tall main-hall arched windows and upper clerestory lantern windows.
 */
export const HALL_WINDOW_ANCHORS: readonly SettlementWindowAnchor[] = Object.freeze([
  Object.freeze({ localX: -0.26, localY: 0.42, localZ: 0.368, localYaw: 0, width: 0.135, height: 0.21 }),
  Object.freeze({ localX: 0.26, localY: 0.42, localZ: 0.368, localYaw: 0, width: 0.135, height: 0.21 }),
  Object.freeze({ localX: -0.488, localY: 0.42, localZ: 0, localYaw: -Math.PI * 0.5, width: 0.15, height: 0.21 }),
  Object.freeze({ localX: 0.488, localY: 0.42, localZ: 0, localYaw: Math.PI * 0.5, width: 0.15, height: 0.21 }),
  Object.freeze({ localX: 0, localY: 0.83, localZ: 0.188, localYaw: 0, width: 0.14, height: 0.13 }),
  Object.freeze({ localX: 0, localY: 0.83, localZ: -0.188, localYaw: Math.PI, width: 0.14, height: 0.13 }),
]);

export interface SettlementBuildingPlacementSpec {
  readonly cellX: number;
  readonly cellZ: number;
  readonly kind: SettlementBuildingKind;
  readonly yawRad: number;
  readonly scale?: number;
  readonly offsetX?: number;
  readonly offsetZ?: number;
}

export interface LivingSettlementWindowsState {
  readonly width: number;
  readonly height: number;
  readonly buildingCapacity: number;
  readonly windowCapacity: number;

  // Per-building buffers
  buildingCellX: Int32Array;
  buildingCellZ: Int32Array;
  buildingWorldX: Float32Array;
  buildingWorldY: Float32Array;
  buildingWorldZ: Float32Array;
  buildingYawRad: Float32Array;
  buildingScale: Float32Array;
  buildingKind: Uint8Array;
  buildingVariant: Uint8Array;
  activeBuildingCount: number;
  cottageCount: number;
  hallCount: number;

  // Per-window buffers
  windowBuildingIndex: Int16Array;
  windowWorldX: Float32Array;
  windowWorldY: Float32Array;
  windowWorldZ: Float32Array;
  windowWorldYaw: Float32Array;
  windowWidth: Float32Array;
  windowHeight: Float32Array;
  windowDelay01: Float32Array;
  windowRiseRate: Float32Array;
  windowWarmthHue: Float32Array;
  windowFlickerPhase: Float32Array;
  windowGlow01: Float32Array;
  windowTargetGlow01: Float32Array;
  activeWindowCount: number;

  // Global simulation metrics
  enabled: boolean;
  masterDuskGlow01: number;
  manualWarmBoost01: number;
  litWindowCount: number;
  brightWindowCount: number;
  averageWindowGlow01: number;
  plazaAnchorX: number;
  plazaAnchorY: number;
  plazaAnchorZ: number;
  elapsedSimTime: number;
  tick: number;
}

export interface CreateLivingSettlementWindowsOptions {
  enabled?: boolean;
  flow?: LivingWaterFlowState | null;
  waterLevel?: number;
  minTerrainAboveWaterMargin?: number;
  maxSlope?: number;
  maxNeighborDrop?: number;
  seedBuildings?: boolean;
  placements?: readonly SettlementBuildingPlacementSpec[];
  initialDuskGlow01?: number;
}

export interface StepLivingSettlementWindowsOptions {
  dayNight?: LivingDayNightPaletteState | null;
  atmosphere?: LivingAtmosphereState | null;
  duskGlowOverride01?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
  immediate?: boolean;
}

export interface WriteSettlementMatricesOptions {
  prefersReducedMotion?: boolean;
}

export interface LivingSettlementWindowsSummary {
  enabled: boolean;
  activeBuildingCount: number;
  cottageCount: number;
  hallCount: number;
  activeWindowCount: number;
  litWindowCount: number;
  brightWindowCount: number;
  averageWindowGlowPercent: number;
  masterDuskGlowPercent: number;
  statusFa: string;
}

export interface SettlementWindowsSnapshot {
  schemaVersion: 2;
  enabled: boolean;
  manualWarmBoost01: number;
  masterDuskGlow01: number;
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

function smoothstep01(t: number): number {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

function deterministicHash01(seed: number): number {
  let h = (Math.imul(seed | 0, 374761393) + 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return (h & 0x00ffffff) / 0x01000000;
}

function resolveGridCellSize(grid: LivingTerrainGrid | null | undefined): number {
  const raw = grid?.cellSize;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 1.15;
}

/**
 * Default curated village placements for 24x24 grids (South-Central Lakeside Meadow & NE Overlook).
 * Validated against terrain slope, neighbor drop, and water clearance so every structure stays grounded.
 */
export const DEFAULT_SETTLEMENT_PLACEMENTS: readonly SettlementBuildingPlacementSpec[] =
  Object.freeze([
    // South-Central Lakeside Plaza: Grand Town Hall + clustered red-roofed cottages
    Object.freeze({ cellX: 10, cellZ: 16, kind: SETTLEMENT_KIND_HALL, yawRad: 0.48, scale: 1.04 }),
    Object.freeze({ cellX: 9, cellZ: 15, kind: SETTLEMENT_KIND_COTTAGE, yawRad: 0.25, scale: 0.96, offsetX: -0.06, offsetZ: 0.08 }),
    Object.freeze({ cellX: 11, cellZ: 15, kind: SETTLEMENT_KIND_COTTAGE, yawRad: -0.45, scale: 0.94, offsetX: 0.05, offsetZ: 0.05 }),
    Object.freeze({ cellX: 9, cellZ: 17, kind: SETTLEMENT_KIND_COTTAGE, yawRad: 0.72, scale: 0.98, offsetX: 0.08, offsetZ: -0.05 }),
    Object.freeze({ cellX: 11, cellZ: 17, kind: SETTLEMENT_KIND_COTTAGE, yawRad: -0.82, scale: 0.92, offsetX: -0.08, offsetZ: 0.04 }),
    Object.freeze({ cellX: 10, cellZ: 18, kind: SETTLEMENT_KIND_COTTAGE, yawRad: 0.12, scale: 0.95, offsetX: 0.04, offsetZ: -0.06 }),
    Object.freeze({ cellX: 11, cellZ: 19, kind: SETTLEMENT_KIND_COTTAGE, yawRad: 1.15, scale: 0.91, offsetX: -0.05, offsetZ: -0.08 }),
    Object.freeze({ cellX: 9, cellZ: 19, kind: SETTLEMENT_KIND_COTTAGE, yawRad: 0.58, scale: 0.95, offsetX: 0.06, offsetZ: 0.02 }),
    // North-East Waterfall Overlook: Upper Manor Hall + hillside cottages on gentle dry ridge
    Object.freeze({ cellX: 15, cellZ: 7, kind: SETTLEMENT_KIND_HALL, yawRad: -0.52, scale: 0.96 }),
    Object.freeze({ cellX: 15, cellZ: 6, kind: SETTLEMENT_KIND_COTTAGE, yawRad: 0.65, scale: 0.9, offsetX: 0.06, offsetZ: -0.04 }),
    Object.freeze({ cellX: 14, cellZ: 6, kind: SETTLEMENT_KIND_COTTAGE, yawRad: 0.22, scale: 0.92, offsetX: -0.04, offsetZ: 0.04 }),
  ]);

function isCellSuitableForSettlement(
  grid: LivingTerrainGrid,
  cellX: number,
  cellZ: number,
  flow: LivingWaterFlowState | null | undefined,
  waterLevel: number,
  minClearance: number,
  maxSlope: number,
  maxNeighborDrop: number,
): boolean {
  if (
    !Number.isInteger(cellX) ||
    !Number.isInteger(cellZ) ||
    cellX < 1 ||
    cellZ < 1 ||
    cellX >= grid.width - 1 ||
    cellZ >= grid.height - 1
  ) {
    return false;
  }

  const idx = cellZ * grid.width + cellX;
  const h = grid.heights[idx];
  const slope = grid.slopes[idx];
  if (!Number.isFinite(h) || h <= waterLevel + minClearance) {
    return false;
  }
  if (Number.isFinite(slope) && slope > maxSlope) {
    return false;
  }
  if (flow && flow.waterDepth && idx < flow.waterDepth.length) {
    const depth = flow.waterDepth[idx];
    if (Number.isFinite(depth) && depth > 0.01) {
      return false;
    }
  }
  const neighborDrop = sampleCellMaxNeighborDrop(grid, cellX, cellZ);
  if (neighborDrop > maxNeighborDrop) {
    return false;
  }

  return true;
}

/**
 * Computes individual window target glow [0, 1] from master dusk progress [0, 1]
 * using a natural staggered delay curve: early dusk lights a few windows first,
 * sunset lights the village progressively, and deep night illuminates every window.
 */
export function computeWindowTargetGlow01(
  masterDuskGlow01: number,
  windowDelay01: number,
): number {
  const master = clamp01(masterDuskGlow01);
  if (master <= 0.001) return 0;

  // Delay threshold compresses into [0, 0.42] so:
  // - At 0.00 (day): all windows 0
  // - At 0.64 (sunset): wide organic spread from ~0.42 to ~0.92
  // - At 1.00 (night): (1 - d) / (1 - d) = 1.0 so every window glows warmly
  const delayShift = clampRange(windowDelay01, 0, 1) * 0.42;
  const denom = Math.max(0.25, 1 - delayShift);
  const progress = clamp01((master - delayShift) / denom);
  return smoothstep01(progress);
}

function resolveDuskGlowFromOptions(
  state: LivingSettlementWindowsState,
  options?: StepLivingSettlementWindowsOptions,
): number {
  if (
    typeof options?.duskGlowOverride01 === 'number' &&
    Number.isFinite(options.duskGlowOverride01)
  ) {
    return clamp01(Math.max(options.duskGlowOverride01, state.manualWarmBoost01));
  }

  if (options?.dayNight && options.dayNight.palette) {
    return clamp01(
      Math.max(options.dayNight.palette.windowWarmGlow01, state.manualWarmBoost01),
    );
  }

  if (options?.atmosphere) {
    const firefly = clamp01(options.atmosphere.fireflyGlow01);
    const duskProxy = clamp01(firefly * 0.92);
    return clamp01(Math.max(duskProxy, state.manualWarmBoost01));
  }

  return clamp01(Math.max(state.masterDuskGlow01, state.manualWarmBoost01));
}

function registerBuildingWithWindows(
  grid: LivingTerrainGrid,
  state: LivingSettlementWindowsState,
  spec: SettlementBuildingPlacementSpec,
): boolean {
  if (state.activeBuildingCount >= state.buildingCapacity) {
    return false;
  }

  const width = grid.width;
  const height = grid.height;
  const cellSize = resolveGridCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  const bIdx = state.activeBuildingCount;
  const safeScale = clampRange(spec.scale ?? 1, 0.6, 1.5);
  const offX = clampRange(spec.offsetX ?? 0, -0.35, 0.35);
  const offZ = clampRange(spec.offsetZ ?? 0, -0.35, 0.35);

  const worldX = spec.cellX * cellSize - halfSpanX + offX;
  const worldZ = spec.cellZ * cellSize - halfSpanZ + offZ;
  const groundY = sampleBilinearTerrainHeight(grid, worldX, worldZ);

  state.buildingCellX[bIdx] = spec.cellX;
  state.buildingCellZ[bIdx] = spec.cellZ;
  state.buildingWorldX[bIdx] = worldX;
  state.buildingWorldY[bIdx] = Number.isFinite(groundY) ? groundY : 0;
  state.buildingWorldZ[bIdx] = worldZ;
  state.buildingYawRad[bIdx] = Number.isFinite(spec.yawRad) ? spec.yawRad : 0;
  state.buildingScale[bIdx] = safeScale;
  state.buildingKind[bIdx] = spec.kind;
  state.buildingVariant[bIdx] = (bIdx * 7 + spec.cellX + spec.cellZ) & 0xff;

  if (spec.kind === SETTLEMENT_KIND_HALL) {
    state.hallCount += 1;
  } else {
    state.cottageCount += 1;
  }
  state.activeBuildingCount += 1;

  const anchors =
    spec.kind === SETTLEMENT_KIND_HALL ? HALL_WINDOW_ANCHORS : COTTAGE_WINDOW_ANCHORS;
  const cosYaw = Math.cos(state.buildingYawRad[bIdx]);
  const sinYaw = Math.sin(state.buildingYawRad[bIdx]);

  // Building-level hearth cadence + per-window staggered random delay
  const buildingStagger = deterministicHash01(
    spec.cellX * 97 + spec.cellZ * 193 + bIdx * 41 + 17,
  );

  for (let w = 0; w < anchors.length; w += 1) {
    if (state.activeWindowCount >= state.windowCapacity) {
      break;
    }
    const anchor = anchors[w];
    const wIdx = state.activeWindowCount;

    const lx = anchor.localX * safeScale;
    const ly = anchor.localY * safeScale;
    const lz = anchor.localZ * safeScale;

    const rx = lx * cosYaw + lz * sinYaw;
    const rz = -lx * sinYaw + lz * cosYaw;

    state.windowBuildingIndex[wIdx] = bIdx;
    state.windowWorldX[wIdx] = worldX + rx;
    state.windowWorldY[wIdx] = state.buildingWorldY[bIdx] + ly;
    state.windowWorldZ[wIdx] = worldZ + rz;
    state.windowWorldYaw[wIdx] = state.buildingYawRad[bIdx] + anchor.localYaw;
    state.windowWidth[wIdx] = anchor.width * safeScale;
    state.windowHeight[wIdx] = anchor.height * safeScale;

    const windowJitter = deterministicHash01(wIdx * 73 + bIdx * 131 + w * 29 + 5);
    const hueHash = deterministicHash01(wIdx * 59 + bIdx * 83 + 11);
    const rateHash = deterministicHash01(wIdx * 107 + bIdx * 43 + 3);
    const phaseHash = deterministicHash01(wIdx * 149 + bIdx * 67 + 19);

    // Combine building-level rhythm (65%) with individual room delay (35%)
    const combinedDelay = clamp01(buildingStagger * 0.65 + windowJitter * 0.35);
    state.windowDelay01[wIdx] = combinedDelay;
    state.windowRiseRate[wIdx] = 1.45 + rateHash * 1.85;
    state.windowWarmthHue[wIdx] = hueHash;
    state.windowFlickerPhase[wIdx] = phaseHash * Math.PI * 2;
    state.windowGlow01[wIdx] = 0;
    state.windowTargetGlow01[wIdx] = 0;

    state.activeWindowCount += 1;
  }

  return true;
}

export function populateSettlementBuildings(
  grid: LivingTerrainGrid,
  state: LivingSettlementWindowsState,
  options?: CreateLivingSettlementWindowsOptions,
): void {
  if (!grid || !state) return;

  state.buildingCellX.fill(-1);
  state.buildingCellZ.fill(-1);
  state.activeBuildingCount = 0;
  state.cottageCount = 0;
  state.hallCount = 0;
  state.activeWindowCount = 0;
  state.litWindowCount = 0;
  state.brightWindowCount = 0;
  state.averageWindowGlow01 = 0;

  if (options?.seedBuildings === false) {
    return;
  }

  const waterLevel =
    typeof options?.waterLevel === 'number' && Number.isFinite(options.waterLevel)
      ? options.waterLevel
      : 1.12;
  const minClearance =
    typeof options?.minTerrainAboveWaterMargin === 'number' &&
    Number.isFinite(options.minTerrainAboveWaterMargin)
      ? options.minTerrainAboveWaterMargin
      : 0.15;
  const maxSlope =
    typeof options?.maxSlope === 'number' && Number.isFinite(options.maxSlope)
      ? options.maxSlope
      : 0.58;
  const maxNeighborDrop =
    typeof options?.maxNeighborDrop === 'number' && Number.isFinite(options.maxNeighborDrop)
      ? options.maxNeighborDrop
      : 1.45;

  const candidateList = options?.placements ?? DEFAULT_SETTLEMENT_PLACEMENTS;
  for (let i = 0; i < candidateList.length; i += 1) {
    const spec = candidateList[i];
    if (
      !isCellSuitableForSettlement(
        grid,
        spec.cellX,
        spec.cellZ,
        options?.flow,
        waterLevel,
        minClearance,
        maxSlope,
        maxNeighborDrop,
      )
    ) {
      continue;
    }
    registerBuildingWithWindows(grid, state, spec);
  }

  // Fallback procedural scan if custom test grid had none of the default cells dry/flat
  if (state.activeBuildingCount === 0) {
    const stepX = Math.max(2, Math.floor(grid.width / 5));
    const stepZ = Math.max(2, Math.floor(grid.height / 5));
    let placed = 0;
    for (let z = 1; z < grid.height - 1 && placed < 8; z += stepZ) {
      for (let x = 1; x < grid.width - 1 && placed < 8; x += stepX) {
        if (
          !isCellSuitableForSettlement(
            grid,
            x,
            z,
            options?.flow,
            waterLevel,
            minClearance,
            maxSlope,
            maxNeighborDrop,
          )
        ) {
          continue;
        }
        registerBuildingWithWindows(grid, state, {
          cellX: x,
          cellZ: z,
          kind: placed === 0 ? SETTLEMENT_KIND_HALL : SETTLEMENT_KIND_COTTAGE,
          yawRad: ((x + z) % 4) * 0.45,
          scale: placed === 0 ? 1.0 : 0.94,
        });
        placed += 1;
      }
    }
  }

  // Compute village plaza anchor (centroid of active buildings for warm bounce light)
  if (state.activeBuildingCount > 0) {
    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;
    for (let i = 0; i < state.activeBuildingCount; i += 1) {
      sumX += state.buildingWorldX[i];
      sumY += state.buildingWorldY[i];
      sumZ += state.buildingWorldZ[i];
    }
    state.plazaAnchorX = sumX / state.activeBuildingCount;
    state.plazaAnchorY = sumY / state.activeBuildingCount + 1.1;
    state.plazaAnchorZ = sumZ / state.activeBuildingCount;
  }

  // Initialize window glows cleanly to initialDuskGlow01
  const initialGlow = clamp01(
    typeof options?.initialDuskGlow01 === 'number' ? options.initialDuskGlow01 : 0.64,
  );
  state.masterDuskGlow01 = initialGlow;
  let sumGlow = 0;
  let litCount = 0;
  let brightCount = 0;
  for (let w = 0; w < state.activeWindowCount; w += 1) {
    const target = computeWindowTargetGlow01(initialGlow, state.windowDelay01[w]);
    state.windowTargetGlow01[w] = target;
    state.windowGlow01[w] = target;
    sumGlow += target;
    if (target >= 0.08) litCount += 1;
    if (target >= 0.65) brightCount += 1;
  }
  state.litWindowCount = litCount;
  state.brightWindowCount = brightCount;
  state.averageWindowGlow01 =
    state.activeWindowCount > 0 ? sumGlow / state.activeWindowCount : 0;
}

export function createLivingSettlementWindowsState(
  grid: LivingTerrainGrid,
  options?: CreateLivingSettlementWindowsOptions,
): LivingSettlementWindowsState {
  const safeWidth = Math.max(4, Math.round(grid?.width || 24));
  const safeHeight = Math.max(4, Math.round(grid?.height || 24));

  const state: LivingSettlementWindowsState = {
    width: safeWidth,
    height: safeHeight,
    buildingCapacity: MAX_SETTLEMENT_STRUCTURES,
    windowCapacity: MAX_SETTLEMENT_WINDOWS,

    buildingCellX: new Int32Array(MAX_SETTLEMENT_STRUCTURES),
    buildingCellZ: new Int32Array(MAX_SETTLEMENT_STRUCTURES),
    buildingWorldX: new Float32Array(MAX_SETTLEMENT_STRUCTURES),
    buildingWorldY: new Float32Array(MAX_SETTLEMENT_STRUCTURES),
    buildingWorldZ: new Float32Array(MAX_SETTLEMENT_STRUCTURES),
    buildingYawRad: new Float32Array(MAX_SETTLEMENT_STRUCTURES),
    buildingScale: new Float32Array(MAX_SETTLEMENT_STRUCTURES),
    buildingKind: new Uint8Array(MAX_SETTLEMENT_STRUCTURES),
    buildingVariant: new Uint8Array(MAX_SETTLEMENT_STRUCTURES),
    activeBuildingCount: 0,
    cottageCount: 0,
    hallCount: 0,

    windowBuildingIndex: new Int16Array(MAX_SETTLEMENT_WINDOWS),
    windowWorldX: new Float32Array(MAX_SETTLEMENT_WINDOWS),
    windowWorldY: new Float32Array(MAX_SETTLEMENT_WINDOWS),
    windowWorldZ: new Float32Array(MAX_SETTLEMENT_WINDOWS),
    windowWorldYaw: new Float32Array(MAX_SETTLEMENT_WINDOWS),
    windowWidth: new Float32Array(MAX_SETTLEMENT_WINDOWS),
    windowHeight: new Float32Array(MAX_SETTLEMENT_WINDOWS),
    windowDelay01: new Float32Array(MAX_SETTLEMENT_WINDOWS),
    windowRiseRate: new Float32Array(MAX_SETTLEMENT_WINDOWS),
    windowWarmthHue: new Float32Array(MAX_SETTLEMENT_WINDOWS),
    windowFlickerPhase: new Float32Array(MAX_SETTLEMENT_WINDOWS),
    windowGlow01: new Float32Array(MAX_SETTLEMENT_WINDOWS),
    windowTargetGlow01: new Float32Array(MAX_SETTLEMENT_WINDOWS),
    activeWindowCount: 0,

    enabled: options?.enabled !== false,
    masterDuskGlow01: 0,
    manualWarmBoost01: 0,
    litWindowCount: 0,
    brightWindowCount: 0,
    averageWindowGlow01: 0,
    plazaAnchorX: 0,
    plazaAnchorY: 2.4,
    plazaAnchorZ: 0,
    elapsedSimTime: 0,
    tick: 0,
  };

  populateSettlementBuildings(grid, state, options);
  return state;
}

export function setLivingSettlementWindowsEnabled(
  state: LivingSettlementWindowsState | null | undefined,
  enabled: boolean,
): boolean {
  if (!state) return false;
  state.enabled = Boolean(enabled);
  return state.enabled;
}

export function triggerSettlementHearthWarmthBoost(
  state: LivingSettlementWindowsState | null | undefined,
  boost01 = 0.85,
): number {
  if (!state) return 0;
  const safeBoost = clamp01(boost01);
  state.manualWarmBoost01 = Math.max(state.manualWarmBoost01, safeBoost);
  return state.manualWarmBoost01;
}

/**
 * Advances all cottage and hall window glows smoothly with staggered natural delays.
 * Strictly zero heap allocations inside this step loop.
 */
export function stepLivingSettlementWindows(
  grid: LivingTerrainGrid | null | undefined,
  state: LivingSettlementWindowsState,
  deltaSec: number,
  options?: StepLivingSettlementWindowsOptions,
): boolean {
  if (!state || !Number.isFinite(deltaSec) || deltaSec <= 0) {
    return false;
  }
  if (grid && (!Number.isFinite(grid.width) || grid.width <= 0)) {
    return false;
  }

  const maxDt = sanitizePositive(options?.maxDeltaSec, MAX_SETTLEMENT_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDt);
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const immediate = Boolean(options?.immediate) || reducedMotion;

  state.elapsedSimTime += reducedMotion ? dt * 0.1 : dt;
  state.tick += 1;

  if (state.manualWarmBoost01 > 0) {
    state.manualWarmBoost01 = Math.max(0, state.manualWarmBoost01 - dt * 0.08);
  }

  const masterGlow = state.enabled ? resolveDuskGlowFromOptions(state, options) : 0;
  state.masterDuskGlow01 = masterGlow;

  const count = Math.min(state.activeWindowCount, state.windowCapacity);
  let litCount = 0;
  let brightCount = 0;
  let glowSum = 0;

  for (let i = 0; i < count; i += 1) {
    const target = state.enabled
      ? computeWindowTargetGlow01(masterGlow, state.windowDelay01[i])
      : 0;
    state.windowTargetGlow01[i] = target;

    const current = Number.isFinite(state.windowGlow01[i]) ? state.windowGlow01[i] : 0;
    let next: number;
    if (immediate || Math.abs(target - current) < 0.001) {
      next = target;
    } else {
      const rate = sanitizePositive(state.windowRiseRate[i], 2.1, 12);
      const alpha = clamp01(1 - Math.exp(-rate * dt));
      next = clamp01(current + (target - current) * alpha);
    }

    state.windowGlow01[i] = next;
    glowSum += next;
    if (next >= 0.08) litCount += 1;
    if (next >= 0.65) brightCount += 1;
  }

  state.litWindowCount = litCount;
  state.brightWindowCount = brightCount;
  state.averageWindowGlow01 = count > 0 ? glowSum / count : 0;

  return true;
}

// Pre-allocated scratch helpers (zero GC in render loop)
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _mat = new THREE.Matrix4();

function writeBuildingsByKind(
  state: LivingSettlementWindowsState,
  matrices: Float32Array,
  targetKind: SettlementBuildingKind,
): number {
  if (!state || !state.enabled || !(matrices instanceof Float32Array)) {
    return 0;
  }
  if (matrices.length < MATRIX_ELEMENT_COUNT) return 0;

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeBuildingCount, state.buildingCapacity);
  let written = 0;

  for (let i = 0; i < count && written < maxSlots; i += 1) {
    if (state.buildingKind[i] !== targetKind) continue;
    const x = state.buildingWorldX[i];
    const y = state.buildingWorldY[i];
    const z = state.buildingWorldZ[i];
    const yaw = state.buildingYawRad[i];
    const s = state.buildingScale[i];
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(z) ||
      !Number.isFinite(yaw) ||
      !Number.isFinite(s) ||
      s <= 0
    ) {
      continue;
    }

    _pos.set(x, y, z);
    _euler.set(0, yaw, 0);
    _quat.setFromEuler(_euler);
    _scale.setScalar(s);
    _mat.compose(_pos, _quat, _scale);
    _mat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function writeSettlementCottageMatrices(
  state: LivingSettlementWindowsState,
  matrices: Float32Array,
): number {
  return writeBuildingsByKind(state, matrices, SETTLEMENT_KIND_COTTAGE);
}

export function writeSettlementHallMatrices(
  state: LivingSettlementWindowsState,
  matrices: Float32Array,
): number {
  return writeBuildingsByKind(state, matrices, SETTLEMENT_KIND_HALL);
}

export function writeSettlementWindowPaneMatrices(
  state: LivingSettlementWindowsState,
  matrices: Float32Array,
): number {
  if (!state || !state.enabled || !(matrices instanceof Float32Array)) {
    return 0;
  }
  if (matrices.length < MATRIX_ELEMENT_COUNT) return 0;

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeWindowCount, state.windowCapacity, maxSlots);
  let written = 0;

  for (let i = 0; i < count; i += 1) {
    const x = state.windowWorldX[i];
    const y = state.windowWorldY[i];
    const z = state.windowWorldZ[i];
    const yaw = state.windowWorldYaw[i];
    const w = state.windowWidth[i];
    const h = state.windowHeight[i];
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(z) ||
      !Number.isFinite(yaw) ||
      !Number.isFinite(w) ||
      !Number.isFinite(h)
    ) {
      continue;
    }

    _pos.set(x, y, z);
    _euler.set(0, yaw, 0);
    _quat.setFromEuler(_euler);
    _scale.set(w, h, 1);
    _mat.compose(_pos, _quat, _scale);
    _mat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes smooth daytime-slate -> warm dusk amber/orange -> bright night hearth glow RGB
 * into an InstancedMesh `instanceColor` Float32Array with zero heap allocations.
 */
export function writeSettlementWindowGlowColors(
  state: LivingSettlementWindowsState,
  instanceColors: Float32Array,
  options?: WriteSettlementMatricesOptions,
): number {
  if (!state || !state.enabled || !(instanceColors instanceof Float32Array)) {
    return 0;
  }
  if (instanceColors.length < COLOR_ELEMENT_COUNT) return 0;

  const maxSlots = Math.floor(instanceColors.length / COLOR_ELEMENT_COUNT);
  const count = Math.min(state.activeWindowCount, state.windowCapacity, maxSlots);
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const glow = clamp01(state.windowGlow01[i]);
    const hueShift = clamp01(state.windowWarmthHue[i]);
    const phase = state.windowFlickerPhase[i];

    // Subtle organic hearth breath at night (disabled in prefersReducedMotion)
    const flicker =
      reducedMotion || glow <= 0.05
        ? 1.0
        : 0.94 + 0.06 * Math.sin(t * 2.4 + phase) * Math.cos(t * 1.1 + phase * 0.5);

    // Cool slate-teal window glass during midday -> rich warm orange/amber glow at sunset & night
    const dayR = 0.15;
    const dayG = 0.21;
    const dayB = 0.27;

    // Warm palette spans deep tangerine-orange (hueShift=0) to honey amber-gold (hueShift=1)
    const warmR = 1.24 + hueShift * 0.14;
    const warmG = 0.52 + hueShift * 0.22;
    const warmB = 0.12 + hueShift * 0.1;

    const blend = smoothstep01(glow);
    const outR = (dayR + (warmR - dayR) * blend) * (blend > 0.04 ? flicker : 1);
    const outG = (dayG + (warmG - dayG) * blend) * (blend > 0.04 ? flicker : 1);
    const outB = (dayB + (warmB - dayB) * blend) * (blend > 0.04 ? flicker : 1);

    const offset = written * COLOR_ELEMENT_COUNT;
    instanceColors[offset] = Number.isFinite(outR) ? outR : dayR;
    instanceColors[offset + 1] = Number.isFinite(outG) ? outG : dayG;
    instanceColors[offset + 2] = Number.isFinite(outB) ? outB : dayB;
    written += 1;
  }

  return written;
}

/**
 * Writes billboarded/facade-aligned soft warm glow halo matrices for lit windows.
 * Zero allocations; unlit daytime windows are excluded cleanly (`count` reflects active halos).
 */
export function writeSettlementWindowHaloMatrices(
  state: LivingSettlementWindowsState,
  matrices: Float32Array,
  options?: WriteSettlementMatricesOptions,
): number {
  if (!state || !state.enabled || !(matrices instanceof Float32Array)) {
    return 0;
  }
  if (matrices.length < MATRIX_ELEMENT_COUNT) return 0;

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeWindowCount, state.windowCapacity);
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count && written < maxSlots; i += 1) {
    const glow = clamp01(state.windowGlow01[i]);
    if (glow <= 0.06) continue;

    const x = state.windowWorldX[i];
    const y = state.windowWorldY[i];
    const z = state.windowWorldZ[i];
    const yaw = state.windowWorldYaw[i];
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(z) ||
      !Number.isFinite(yaw)
    ) {
      continue;
    }

    const flicker = reducedMotion
      ? 1.0
      : 0.94 + 0.06 * Math.sin(t * 2.1 + state.windowFlickerPhase[i]);
    const forwardPush = 0.036;
    const wx = x + Math.sin(yaw) * forwardPush;
    const wz = z + Math.cos(yaw) * forwardPush;

    const baseSize = Math.max(state.windowWidth[i], state.windowHeight[i]);
    const haloScale = baseSize * (1.25 + glow * 1.45) * flicker;

    _pos.set(wx, y, wz);
    _euler.set(0, yaw, 0);
    _quat.setFromEuler(_euler);
    _scale.set(haloScale, haloScale * 1.12, 1);
    _mat.compose(_pos, _quat, _scale);
    _mat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function sampleLivingSettlementWindowsSummary(
  state: LivingSettlementWindowsState | null | undefined,
): LivingSettlementWindowsSummary {
  if (!state) {
    return {
      enabled: false,
      activeBuildingCount: 0,
      cottageCount: 0,
      hallCount: 0,
      activeWindowCount: 0,
      litWindowCount: 0,
      brightWindowCount: 0,
      averageWindowGlowPercent: 0,
      masterDuskGlowPercent: 0,
      statusFa: 'خاموش',
    };
  }

  const avgPct = Math.round(clamp01(state.averageWindowGlow01) * 100);
  const duskPct = Math.round(clamp01(state.masterDuskGlow01) * 100);

  let statusFa = 'خاموش (نور روز)';
  if (!state.enabled) {
    statusFa = 'غیرفعال';
  } else if (state.averageWindowGlow01 >= 0.72) {
    statusFa = 'درخشش گرم شبانه';
  } else if (state.averageWindowGlow01 >= 0.15) {
    statusFa = 'روشن‌شدن تدریجی غروب';
  } else if (state.litWindowCount > 0) {
    statusFa = 'آغاز چراغانی سرشب';
  }

  return {
    enabled: Boolean(state.enabled),
    activeBuildingCount: state.activeBuildingCount,
    cottageCount: state.cottageCount,
    hallCount: state.hallCount,
    activeWindowCount: state.activeWindowCount,
    litWindowCount: state.litWindowCount,
    brightWindowCount: state.brightWindowCount,
    averageWindowGlowPercent: avgPct,
    masterDuskGlowPercent: duskPct,
    statusFa,
  };
}

export function createSettlementWindowsSnapshot(
  state: LivingSettlementWindowsState | null | undefined,
): SettlementWindowsSnapshot {
  if (!state) {
    return {
      schemaVersion: LIVING_SETTLEMENT_WINDOWS_SCHEMA_VERSION,
      enabled: true,
      manualWarmBoost01: 0,
      masterDuskGlow01: 0.64,
    };
  }
  return {
    schemaVersion: LIVING_SETTLEMENT_WINDOWS_SCHEMA_VERSION,
    enabled: Boolean(state.enabled),
    manualWarmBoost01: clamp01(state.manualWarmBoost01),
    masterDuskGlow01: clamp01(state.masterDuskGlow01),
  };
}

export function restoreSettlementWindowsSnapshot(
  state: LivingSettlementWindowsState | null | undefined,
  snapshot: unknown,
  immediate = true,
): boolean {
  if (!state || !snapshot || typeof snapshot !== 'object') {
    return false;
  }
  const raw = snapshot as Partial<SettlementWindowsSnapshot>;
  if (typeof raw.enabled === 'boolean') {
    state.enabled = raw.enabled;
  }
  state.manualWarmBoost01 = clamp01(
    typeof raw.manualWarmBoost01 === 'number' ? raw.manualWarmBoost01 : 0,
  );
  state.masterDuskGlow01 = clamp01(
    typeof raw.masterDuskGlow01 === 'number' ? raw.masterDuskGlow01 : state.masterDuskGlow01,
  );

  if (immediate) {
    const effective = state.enabled
      ? clamp01(Math.max(state.masterDuskGlow01, state.manualWarmBoost01))
      : 0;
    let sum = 0;
    let lit = 0;
    let bright = 0;
    for (let i = 0; i < state.activeWindowCount; i += 1) {
      const val = state.enabled
        ? computeWindowTargetGlow01(effective, state.windowDelay01[i])
        : 0;
      state.windowTargetGlow01[i] = val;
      state.windowGlow01[i] = val;
      sum += val;
      if (val >= 0.08) lit += 1;
      if (val >= 0.65) bright += 1;
    }
    state.litWindowCount = lit;
    state.brightWindowCount = bright;
    state.averageWindowGlow01 =
      state.activeWindowCount > 0 ? sum / state.activeWindowCount : 0;
  }

  return true;
}

export function disposeLivingSettlementWindowsState(
  state: LivingSettlementWindowsState | null | undefined,
): void {
  if (!state) return;
  state.activeBuildingCount = 0;
  state.cottageCount = 0;
  state.hallCount = 0;
  state.activeWindowCount = 0;
  state.litWindowCount = 0;
  state.brightWindowCount = 0;
  state.averageWindowGlow01 = 0;
  state.masterDuskGlow01 = 0;
  state.manualWarmBoost01 = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;
  state.buildingScale.fill(0);
  state.windowGlow01.fill(0);
  state.windowTargetGlow01.fill(0);
}

export function applySnowToSettlementRoofs(
  cottageGeo: THREE.BufferGeometry,
  hallGeo: THREE.BufferGeometry,
  snowIntensity01: number,
): number {
  const strength = clamp01(snowIntensity01);
  if (strength <= 0.01) return 0;

  let tinted = 0;
  for (const geo of [cottageGeo, hallGeo]) {
    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
    const colAttr = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (
      !posAttr ||
      !colAttr ||
      !(posAttr.array instanceof Float32Array) ||
      !(colAttr.array instanceof Float32Array)
    ) {
      continue;
    }
    const pos = posAttr.array;
    const col = colAttr.array;
    const count = posAttr.count;

    for (let i = 0; i < count; i += 1) {
      const y = pos[i * 3 + 1];
      if (y > 0.44) {
        const offset = i * 3;
        const snowBlend = strength * 0.88;
        col[offset] = clamp01(col[offset] + (0.93 - col[offset]) * snowBlend);
        col[offset + 1] = clamp01(col[offset + 1] + (0.96 - col[offset + 1]) * snowBlend);
        col[offset + 2] = clamp01(col[offset + 2] + (0.99 - col[offset + 2]) * snowBlend);
        tinted += 1;
      }
    }
    colAttr.needsUpdate = true;
  }
  return tinted;
}

export function disposeLivingSettlementWindowsResources(
  ...resources: Array<{ dispose?: () => void } | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}

