import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';
import type { LivingAtmosphereState } from './livingAtmosphereLightingEngine';
import type { LivingSnowAccumulationState } from './livingSnowAccumulationEngine';
import type { LivingHydraulicErosionState } from './livingHydraulicErosionEngine';
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
} from './livingTerrainStorageEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_GEOTHERMAL_VENTS_SCHEMA_VERSION = 2 as const;

export const MAX_LIVING_GEOTHERMAL_VENTS = 18;
export const MAX_LIVING_MINERAL_CHIMNEYS = 54;
export const MAX_LIVING_STEAM_PLUMES = 72;
export const MAX_GEOTHERMAL_DELTA_SEC = 0.25;

export const DEFAULT_HEAT_DIFFUSION_RATE = 1.45;
export const DEFAULT_HEAT_COOLING_RATE = 0.48;
export const DEFAULT_MINERAL_DEPOSITION_RATE = 0.14;
export const DEFAULT_GEOTHERMAL_SNOW_MELT_RATE = 0.55;
export const DEFAULT_GEOTHERMAL_SPRING_STIFFNESS = 20;
export const DEFAULT_GEOTHERMAL_SPRING_DAMPING = 6.6;

export interface LivingGeothermalVentsState {
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly ventCapacity: number;
  readonly chimneyCapacity: number;
  readonly steamCapacity: number;

  heatField01: Float32Array;
  nextHeatField01: Float32Array;
  mineralCrust01: Float32Array;

  ventRimScale: Float32Array;
  ventRimVelocity: Float32Array;
  chimneyScale: Float32Array;
  chimneyVelocity: Float32Array;

  ventCellX: Int32Array;
  ventCellZ: Int32Array;
  ventHeatOutput01: Float32Array;
  ventPulseBoost01: Float32Array;
  ventPhase: Float32Array;
  activeVentCount: number;

  seedVentCellX: Int32Array;
  seedVentCellZ: Int32Array;
  seedVentHeatOutput01: Float32Array;
  seedVentCount: number;

  chimneyCellX: Int32Array;
  chimneyCellZ: Int32Array;
  chimneyOffsetX: Float32Array;
  chimneyOffsetZ: Float32Array;
  chimneySeed: Float32Array;
  activeChimneyCount: number;

  steamX: Float32Array;
  steamY: Float32Array;
  steamZ: Float32Array;
  steamPhase: Float32Array;
  steamIntensity01: Float32Array;
  steamColdBoost01: Float32Array;
  activeSteamCount: number;

  enabled: boolean;
  warmCellCount: number;
  crustCellCount: number;
  meltedSnowVolume: number;
  totalGeyserPulses: number;
  maxHeat01: number;
  averageVentPulse01: number;
  elapsedSimTime: number;
  tick: number;
}

export interface CreateLivingGeothermalOptions {
  enabled?: boolean;
  seedVents?: boolean;
  flow?: LivingWaterFlowState | null;
  targetVentCount?: number;
}

export interface StepLivingGeothermalOptions {
  flow?: LivingWaterFlowState | null;
  snow?: LivingSnowAccumulationState | null;
  moisture?: LivingSoilMoistureState | null;
  atmosphere?: LivingAtmosphereState | null;
  erosion?: LivingHydraulicErosionState | null;
  heatDiffusionRate?: number;
  heatCoolingRate?: number;
  mineralDepositionRate?: number;
  snowMeltRate?: number;
  springStiffness?: number;
  springDamping?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
}

export interface WriteGeothermalMatricesOptions {
  prefersReducedMotion?: boolean;
  steamRiseHeight?: number;
  steamDriftAmplitude?: number;
}

export interface ApplyGeothermalToTerrainColorsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  geothermal: LivingGeothermalVentsState;
  travertineRgb?: readonly [number, number, number];
  hotBasinRgb?: readonly [number, number, number];
}

export interface LivingGeothermalVentsSummary {
  enabled: boolean;
  activeVentCount: number;
  warmCoveragePercent: number;
  activeChimneyCount: number;
  activeSteamCount: number;
  meltedSnowVolume: number;
  totalGeyserPulses: number;
  isSurging: boolean;
}

export interface LivingGeothermalVentRecord {
  x: number;
  z: number;
  heatOutput01: number;
}

export interface LivingGeothermalVentsSnapshot {
  schemaVersion: 2;
  width: number;
  height: number;
  enabled: boolean;
  vents: LivingGeothermalVentRecord[];
  heatFieldB64: string;
  mineralCrustB64: string;
  meltedSnowVolume: number;
  totalGeyserPulses: number;
}

const DEFAULT_TRAVERTINE_RGB: readonly [number, number, number] = [0.85, 0.72, 0.49];
const DEFAULT_HOT_BASIN_RGB: readonly [number, number, number] = [0.22, 0.78, 0.76];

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

function resolveSafeCellSize(grid: LivingTerrainGrid): number {
  return typeof grid.cellSize === 'number' && Number.isFinite(grid.cellSize) && grid.cellSize > 0
    ? grid.cellSize
    : 1.15;
}

function deterministicCellHash01(x: number, z: number, salt: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return (h & 0x00ffffff) / 0x01000000;
}

function rebuildChimneySitesForVents(
  grid: LivingTerrainGrid,
  state: LivingGeothermalVentsState,
): void {
  const cellSize = resolveSafeCellSize(grid);
  let count = 0;

  for (let v = 0; v < state.activeVentCount && count < state.chimneyCapacity; v += 1) {
    const vx = state.ventCellX[v];
    const vz = state.ventCellZ[v];
    const localChimneys = 3;
    for (let c = 0; c < localChimneys && count < state.chimneyCapacity; c += 1) {
      const angle =
        deterministicCellHash01(vx, vz, 311 + c * 97) * Math.PI * 2 +
        (c / localChimneys) * Math.PI * 2;
      const dist = cellSize * (0.42 + deterministicCellHash01(vx, vz, 523 + c * 41) * 0.36);
      state.chimneyCellX[count] = vx;
      state.chimneyCellZ[count] = vz;
      state.chimneyOffsetX[count] = Math.cos(angle) * dist;
      state.chimneyOffsetZ[count] = Math.sin(angle) * dist;
      state.chimneySeed[count] = deterministicCellHash01(vx + c, vz - c, 907);
      count += 1;
    }
  }

  state.activeChimneyCount = count;
}

export function plantLivingGeothermalVent(
  grid: LivingTerrainGrid,
  state: LivingGeothermalVentsState | null,
  cellX: number,
  cellZ: number,
  heatOutput01 = 0.86,
): boolean {
  if (
    !grid ||
    !state ||
    !Number.isFinite(cellX) ||
    !Number.isFinite(cellZ) ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return false;
  }

  const cx = Math.floor(cellX);
  const cz = Math.floor(cellZ);
  if (cx < 1 || cz < 1 || cx >= state.width - 1 || cz >= state.height - 1) {
    return false;
  }

  const clampedHeat = clampRange(heatOutput01, 0.25, 1.0);

  // If a vent already exists at this cell, update its heat output in-place
  for (let i = 0; i < state.activeVentCount; i += 1) {
    if (state.ventCellX[i] === cx && state.ventCellZ[i] === cz) {
      state.ventHeatOutput01[i] = clampedHeat;
      const idx = cz * state.width + cx;
      state.heatField01[idx] = Math.max(state.heatField01[idx], clampedHeat);
      return true;
    }
  }

  if (state.activeVentCount >= state.ventCapacity) {
    return false;
  }

  const slot = state.activeVentCount;
  state.ventCellX[slot] = cx;
  state.ventCellZ[slot] = cz;
  state.ventHeatOutput01[slot] = clampedHeat;
  state.ventPulseBoost01[slot] = 0;
  state.ventPhase[slot] = deterministicCellHash01(cx, cz, 1217) * Math.PI * 2;
  state.activeVentCount = slot + 1;

  const idx = cz * state.width + cx;
  state.heatField01[idx] = Math.max(state.heatField01[idx], clampedHeat * 0.9);
  state.mineralCrust01[idx] = Math.max(state.mineralCrust01[idx], 0.32);

  rebuildChimneySitesForVents(grid, state);
  return true;
}

/**
 * Deterministically selects scenic geothermal vent locations along mid-terrace shelves,
 * rocky ridge flanks, and basin margins without colliding with existing spring plinths.
 */
export function seedNaturalGeothermalVents(
  grid: LivingTerrainGrid,
  state: LivingGeothermalVentsState | null,
  options?: {
    flow?: LivingWaterFlowState | null;
    targetVentCount?: number;
  },
): number {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return 0;
  }

  const targetCount = Math.round(
    clampRange(
      typeof options?.targetVentCount === 'number' && Number.isFinite(options.targetVentCount)
        ? options.targetVentCount
        : 4,
      1,
      state.ventCapacity,
    ),
  );

  const flow = options?.flow;
  const width = state.width;
  const height = state.height;
  const minH = Number.isFinite(grid.minHeight) ? grid.minHeight : 0;
  const maxH = Number.isFinite(grid.maxHeight) ? grid.maxHeight : 12;
  const spanH = Math.max(0.5, maxH - minH);

  let planted = 0;
  const minSpacingSq = 12; // ~3.5 cells apart so geothermal oases stay distinct

  for (let pass = 0; pass < targetCount; pass += 1) {
    let bestScore = -1;
    let bestX = -1;
    let bestZ = -1;

    for (let z = 2; z < height - 2; z += 1) {
      const rowOffset = z * width;
      for (let x = 2; x < width - 2; x += 1) {
        const idx = rowOffset + x;
        if (flow && flow.sourceMask && flow.sourceMask[idx] !== 0) {
          continue;
        }

        // Enforce spacing from already-planted vents
        let tooClose = false;
        for (let v = 0; v < state.activeVentCount; v += 1) {
          const dx = x - state.ventCellX[v];
          const dz = z - state.ventCellZ[v];
          if (dx * dx + dz * dz < minSpacingSq) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        const h = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : minH;
        const slope =
          grid.slopes && idx < grid.slopes.length && Number.isFinite(grid.slopes[idx])
            ? grid.slopes[idx]
            : 0;
        const relH = clamp01((h - minH) / spanH);

        // Favor scenic mid-elevation travertine terraces & gentle foothill rims (not sheer cliffs)
        const terracePreference = 1 - Math.min(1, Math.abs(relH - 0.48) * 1.9);
        const slopeSafety = slope <= 0.65 ? 1 - slope * 0.6 : 0.15;
        const hashBias = deterministicCellHash01(x, z, 1993 + pass * 173);

        // Gently reward cells in the visible central/mid-terrace band
        const centerDist =
          Math.hypot(x - width * 0.52, z - height * 0.48) / Math.max(1, Math.hypot(width, height) * 0.5);
        const framingScore = clamp01(1 - centerDist * 0.75);

        const score =
          terracePreference * 0.42 +
          slopeSafety * 0.28 +
          framingScore * 0.18 +
          hashBias * 0.12;

        if (score > bestScore) {
          bestScore = score;
          bestX = x;
          bestZ = z;
        }
      }
    }

    if (bestX < 0 || bestZ < 0) break;

    const heatOut = clampRange(0.76 + deterministicCellHash01(bestX, bestZ, 2671) * 0.22, 0.55, 1.0);
    if (plantLivingGeothermalVent(grid, state, bestX, bestZ, heatOut)) {
      planted += 1;
    }
  }

  // Record seeded vents for clean deterministic resets
  state.seedVentCount = state.activeVentCount;
  for (let i = 0; i < state.activeVentCount; i += 1) {
    state.seedVentCellX[i] = state.ventCellX[i];
    state.seedVentCellZ[i] = state.ventCellZ[i];
    state.seedVentHeatOutput01[i] = state.ventHeatOutput01[i];
  }

  return planted;
}

export function createLivingGeothermalVentsState(
  grid: LivingTerrainGrid,
  options?: CreateLivingGeothermalOptions,
): LivingGeothermalVentsState {
  const width = Math.max(2, Math.floor(Number.isFinite(grid?.width) ? grid.width : 16));
  const height = Math.max(2, Math.floor(Number.isFinite(grid?.height) ? grid.height : 16));
  const cellCount = width * height;

  const state: LivingGeothermalVentsState = {
    width,
    height,
    cellCount,
    ventCapacity: MAX_LIVING_GEOTHERMAL_VENTS,
    chimneyCapacity: MAX_LIVING_MINERAL_CHIMNEYS,
    steamCapacity: MAX_LIVING_STEAM_PLUMES,

    heatField01: new Float32Array(cellCount),
    nextHeatField01: new Float32Array(cellCount),
    mineralCrust01: new Float32Array(cellCount),

    ventRimScale: new Float32Array(MAX_LIVING_GEOTHERMAL_VENTS),
    ventRimVelocity: new Float32Array(MAX_LIVING_GEOTHERMAL_VENTS),
    chimneyScale: new Float32Array(MAX_LIVING_MINERAL_CHIMNEYS),
    chimneyVelocity: new Float32Array(MAX_LIVING_MINERAL_CHIMNEYS),

    ventCellX: new Int32Array(MAX_LIVING_GEOTHERMAL_VENTS),
    ventCellZ: new Int32Array(MAX_LIVING_GEOTHERMAL_VENTS),
    ventHeatOutput01: new Float32Array(MAX_LIVING_GEOTHERMAL_VENTS),
    ventPulseBoost01: new Float32Array(MAX_LIVING_GEOTHERMAL_VENTS),
    ventPhase: new Float32Array(MAX_LIVING_GEOTHERMAL_VENTS),
    activeVentCount: 0,

    seedVentCellX: new Int32Array(MAX_LIVING_GEOTHERMAL_VENTS),
    seedVentCellZ: new Int32Array(MAX_LIVING_GEOTHERMAL_VENTS),
    seedVentHeatOutput01: new Float32Array(MAX_LIVING_GEOTHERMAL_VENTS),
    seedVentCount: 0,

    chimneyCellX: new Int32Array(MAX_LIVING_MINERAL_CHIMNEYS),
    chimneyCellZ: new Int32Array(MAX_LIVING_MINERAL_CHIMNEYS),
    chimneyOffsetX: new Float32Array(MAX_LIVING_MINERAL_CHIMNEYS),
    chimneyOffsetZ: new Float32Array(MAX_LIVING_MINERAL_CHIMNEYS),
    chimneySeed: new Float32Array(MAX_LIVING_MINERAL_CHIMNEYS),
    activeChimneyCount: 0,

    steamX: new Float32Array(MAX_LIVING_STEAM_PLUMES),
    steamY: new Float32Array(MAX_LIVING_STEAM_PLUMES),
    steamZ: new Float32Array(MAX_LIVING_STEAM_PLUMES),
    steamPhase: new Float32Array(MAX_LIVING_STEAM_PLUMES),
    steamIntensity01: new Float32Array(MAX_LIVING_STEAM_PLUMES),
    steamColdBoost01: new Float32Array(MAX_LIVING_STEAM_PLUMES),
    activeSteamCount: 0,

    enabled: options?.enabled !== false,
    warmCellCount: 0,
    crustCellCount: 0,
    meltedSnowVolume: 0,
    totalGeyserPulses: 0,
    maxHeat01: 0,
    averageVentPulse01: 0,
    elapsedSimTime: 0,
    tick: 0,
  };

  if (options?.seedVents !== false && grid && grid.heights && grid.heights.length >= cellCount) {
    seedNaturalGeothermalVents(grid, state, {
      flow: options?.flow ?? null,
      targetVentCount: options?.targetVentCount ?? 4,
    });
  }

  return state;
}

export function setLivingGeothermalEnabled(
  state: LivingGeothermalVentsState | null,
  enabled: boolean,
): boolean {
  if (!state) return false;
  state.enabled = Boolean(enabled);
  return state.enabled;
}

/**
 * Triggers a deterministic hydrothermal geyser surge across active vents:
 * boosts vent heat output & steam plumes, melts surrounding snowpack into runoff,
 * and deposits fresh mineral travertine rims while preserving the caller's enabled flag.
 */
export function triggerGeothermalGeyserPulse(
  grid: LivingTerrainGrid,
  state: LivingGeothermalVentsState | null,
  intensity01 = 0.9,
  options?: Pick<
    StepLivingGeothermalOptions,
    'flow' | 'snow' | 'moisture' | 'atmosphere' | 'erosion' | 'prefersReducedMotion'
  >,
): boolean {
  if (
    !grid ||
    !state ||
    state.activeVentCount <= 0 ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return false;
  }

  const strength = clamp01(intensity01);
  if (strength <= 0) return false;

  const prevEnabled = state.enabled;
  state.enabled = true;
  state.totalGeyserPulses += 1;

  for (let v = 0; v < state.activeVentCount; v += 1) {
    state.ventPulseBoost01[v] = clampRange(state.ventPulseBoost01[v] + strength, 0, 1.35);
    const vx = state.ventCellX[v];
    const vz = state.ventCellZ[v];
    const idx = vz * state.width + vx;
    if (idx >= 0 && idx < state.cellCount) {
      state.heatField01[idx] = clamp01(state.heatField01[idx] + strength * 0.45);
      state.mineralCrust01[idx] = clamp01(state.mineralCrust01[idx] + strength * 0.22);
    }
  }

  const burstSteps = Math.max(3, Math.round(4 + strength * 6));
  const stepOpts: StepLivingGeothermalOptions = {
    flow: options?.flow ?? null,
    snow: options?.snow ?? null,
    moisture: options?.moisture ?? null,
    atmosphere: options?.atmosphere ?? null,
    erosion: options?.erosion ?? null,
    heatDiffusionRate: DEFAULT_HEAT_DIFFUSION_RATE * (1.5 + strength),
    mineralDepositionRate: DEFAULT_MINERAL_DEPOSITION_RATE * (2.2 + strength * 1.4),
    snowMeltRate: DEFAULT_GEOTHERMAL_SNOW_MELT_RATE * (1.8 + strength),
    prefersReducedMotion: options?.prefersReducedMotion,
  };

  for (let s = 0; s < burstSteps; s += 1) {
    stepLivingGeothermalVents(grid, state, 0.08, stepOpts);
  }

  state.enabled = prevEnabled;
  return true;
}

/**
 * Restores geothermal vents cleanly back to their initially seeded locations & clears
 * transient heat/crust buffers without breaking schemaVersion 2 saves.
 */
export function resetLivingGeothermalVentsToSeed(
  grid: LivingTerrainGrid,
  state: LivingGeothermalVentsState | null,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  const savedSeedCount = state.seedVentCount;
  state.heatField01.fill(0);
  state.nextHeatField01.fill(0);
  state.mineralCrust01.fill(0);
  state.ventRimScale.fill(0);
  state.ventRimVelocity.fill(0);
  state.chimneyScale.fill(0);
  state.chimneyVelocity.fill(0);
  state.ventPulseBoost01.fill(0);
  state.activeVentCount = 0;
  state.activeChimneyCount = 0;
  state.activeSteamCount = 0;
  state.warmCellCount = 0;
  state.crustCellCount = 0;
  state.meltedSnowVolume = 0;
  state.totalGeyserPulses = 0;
  state.maxHeat01 = 0;
  state.averageVentPulse01 = 0;

  for (let i = 0; i < savedSeedCount && i < state.ventCapacity; i += 1) {
    plantLivingGeothermalVent(
      grid,
      state,
      state.seedVentCellX[i],
      state.seedVentCellZ[i],
      state.seedVentHeatOutput01[i],
    );
  }

  state.tick += 1;
  return true;
}

/**
 * Advances deterministic geothermal heat diffusion, hydrothermal snowpack melting,
 * travertine mineral rim deposition, spring-scaled caldera/chimney geometry, and
 * cold-air-amplified rising steam plumes completely in-place with zero heap allocations.
 */
export function stepLivingGeothermalVents(
  grid: LivingTerrainGrid,
  state: LivingGeothermalVentsState,
  deltaSec: number,
  options?: StepLivingGeothermalOptions,
): boolean {
  if (
    !grid ||
    !state ||
    !Number.isFinite(deltaSec) ||
    deltaSec <= 0 ||
    grid.width !== state.width ||
    grid.height !== state.height ||
    grid.heights.length < state.cellCount
  ) {
    return false;
  }

  const maxDt = sanitizePositive(options?.maxDeltaSec, MAX_GEOTHERMAL_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDt);
  const reducedMotion = Boolean(options?.prefersReducedMotion);

  state.elapsedSimTime += reducedMotion ? dt * 0.15 : dt;
  state.tick += 1;

  const width = state.width;
  const height = state.height;
  const cellCount = state.cellCount;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  const diffusionRate = sanitizePositive(
    options?.heatDiffusionRate,
    DEFAULT_HEAT_DIFFUSION_RATE,
    8,
  );
  const coolingRate = sanitizeNonNegative(
    options?.heatCoolingRate,
    DEFAULT_HEAT_COOLING_RATE,
    4,
  );
  const mineralRate = sanitizeNonNegative(
    options?.mineralDepositionRate,
    DEFAULT_MINERAL_DEPOSITION_RATE,
    4,
  );
  const snowMeltRate = sanitizeNonNegative(
    options?.snowMeltRate,
    DEFAULT_GEOTHERMAL_SNOW_MELT_RATE,
    4,
  );
  const stiffness = sanitizePositive(
    options?.springStiffness,
    DEFAULT_GEOTHERMAL_SPRING_STIFFNESS,
    120,
  );
  const damping = sanitizePositive(
    options?.springDamping,
    DEFAULT_GEOTHERMAL_SPRING_DAMPING,
    60,
  );

  const flow = options?.flow ?? null;
  const snow = options?.snow ?? null;
  const moisture = options?.moisture ?? null;
  const atmosphere = options?.atmosphere ?? null;
  const erosion = options?.erosion ?? null;

  const hasFlow = Boolean(flow && flow.width === width && flow.height === height);
  const hasSnow = Boolean(snow && snow.width === width && snow.height === height);
  const hasMoisture = Boolean(moisture && moisture.width === width && moisture.height === height);
  const hasErosion = Boolean(erosion && erosion.width === width && erosion.height === height);

  const coldAirBoost01 =
    atmosphere && Number.isFinite(atmosphere.snowIntensity01)
      ? clamp01(atmosphere.snowIntensity01)
      : 0.25;

  const heat = state.heatField01;
  const nextHeat = state.nextHeatField01;
  const crust = state.mineralCrust01;

  // 1. Inject geothermal heat from active vents & decay pulse boosts
  let pulseSum = 0;
  const pulseDecay = Math.exp(-0.52 * dt);

  for (let v = 0; v < state.activeVentCount; v += 1) {
    const vx = state.ventCellX[v];
    const vz = state.ventCellZ[v];
    const idx = vz * width + vx;

    state.ventPulseBoost01[v] *= pulseDecay;
    if (state.ventPulseBoost01[v] < 0.004) {
      state.ventPulseBoost01[v] = 0;
    }
    pulseSum += state.ventPulseBoost01[v];

    if (state.enabled && idx >= 0 && idx < cellCount) {
      const baseOut = clamp01(state.ventHeatOutput01[v]);
      const surge = state.ventPulseBoost01[v];
      const targetVentHeat = clamp01(baseOut + surge * 0.42);
      heat[idx] = clamp01(heat[idx] + (targetVentHeat - heat[idx]) * clamp01(1 - Math.exp(-4.2 * dt)));

      // Gentle mineral-rich geothermal groundwater seepage around active vents
      if (hasMoisture && moisture) {
        moisture.moisture[idx] = clamp01(moisture.moisture[idx] + (0.04 + surge * 0.08) * dt);
      }
      if (hasFlow && flow && surge > 0.15) {
        flow.waterDepth[idx] = clampRange(flow.waterDepth[idx] + surge * 0.025 * dt, 0, 4);
      }
    }
  }

  state.averageVentPulse01 =
    state.activeVentCount > 0 ? clampRange(pulseSum / state.activeVentCount, 0, 1.5) : 0;

  // 2. Diffuse ground heat across 4-neighbors, cool gently, melt snowpack, & build travertine crust
  const diffAlpha = clampRange(diffusionRate * dt * 0.2, 0, 0.22);
  const coolFactor = Math.exp(-(state.enabled ? coolingRate : coolingRate * 2.4) * dt);

  let warmCells = 0;
  let crustCells = 0;
  let peakHeat = 0;

  for (let z = 0; z < height; z += 1) {
    const rowOffset = z * width;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      const centerH = Number.isFinite(heat[idx]) ? heat[idx] : 0;

      const leftH = x > 0 ? heat[idx - 1] : centerH;
      const rightH = x < width - 1 ? heat[idx + 1] : centerH;
      const upH = z > 0 ? heat[idx - width] : centerH;
      const downH = z < height - 1 ? heat[idx + width] : centerH;

      const avgNeighbor = (leftH + rightH + upH + downH) * 0.25;
      // Wet soil conducts geothermal warmth slightly faster
      const waterDepth = hasFlow && flow && Number.isFinite(flow.waterDepth[idx]) ? flow.waterDepth[idx] : 0;
      const wetConduction = waterDepth > 0.01 ? 1.18 : 1.0;

      const diffused = centerH + (avgNeighbor - centerH) * Math.min(0.24, diffAlpha * wetConduction);
      const cooled = clamp01(diffused * coolFactor);
      nextHeat[idx] = cooled < 0.002 ? 0 : cooled;

      if (nextHeat[idx] >= 0.12) {
        warmCells += 1;
      }
      if (nextHeat[idx] > peakHeat) {
        peakHeat = nextHeat[idx];
      }

      // Snowpack melting inside geothermal thermal halos -> feeds runoff into moisture & water flow
      if (hasSnow && snow && nextHeat[idx] > 0.14 && snow.snowDepth[idx] > 0.002) {
        const meltAmount = Math.min(
          snow.snowDepth[idx],
          (nextHeat[idx] - 0.12) * snowMeltRate * dt,
        );
        if (meltAmount > 1e-5) {
          snow.snowDepth[idx] = Math.max(0, snow.snowDepth[idx] - meltAmount);
          state.meltedSnowVolume += meltAmount;
          if (hasMoisture && moisture) {
            moisture.moisture[idx] = clamp01(moisture.moisture[idx] + meltAmount * 0.85);
          }
          if (hasFlow && flow) {
            flow.waterDepth[idx] = clampRange(flow.waterDepth[idx] + meltAmount * 0.22, 0, 4);
          }
        }
      }

      // Mineral travertine crust builds on warm rims & freshly carved canyons
      const carvedBoost =
        hasErosion && erosion && erosion.carvedDepth[idx] > 0.05 ? 1.25 : 1.0;
      if (state.enabled && nextHeat[idx] > 0.18) {
        const mineralGain =
          (nextHeat[idx] - 0.16) * mineralRate * (waterDepth > 0.005 ? 1.35 : 0.85) * carvedBoost * dt;
        crust[idx] = clamp01(crust[idx] + mineralGain);
      } else if (!state.enabled && crust[idx] > 0) {
        // Crust hardens & stays intact when geothermal heating is paused
        crust[idx] = clamp01(crust[idx]);
      }

      if (crust[idx] >= 0.08) {
        crustCells += 1;
      }
    }
  }

  heat.set(nextHeat);
  state.warmCellCount = warmCells;
  state.crustCellCount = crustCells;
  state.maxHeat01 = peakHeat;

  // 3. Spring-scale vent rims and mineral chimneys (zero overshoot under prefersReducedMotion)
  for (let v = 0; v < state.activeVentCount; v += 1) {
    const idx = state.ventCellZ[v] * width + state.ventCellX[v];
    const localHeat = idx >= 0 && idx < cellCount ? heat[idx] : 0;
    const localCrust = idx >= 0 && idx < cellCount ? crust[idx] : 0;
    const targetRim = clamp01(
      Math.max(state.enabled ? 0.52 + localHeat * 0.48 : 0.45, 0.38 + localCrust * 0.62) +
        state.ventPulseBoost01[v] * 0.14,
    );

    if (reducedMotion) {
      const calmAlpha = clamp01(1 - Math.exp(-6.0 * dt));
      state.ventRimScale[v] = clamp01(
        state.ventRimScale[v] + (targetRim - state.ventRimScale[v]) * calmAlpha,
      );
      state.ventRimVelocity[v] = 0;
    } else {
      const cur = Number.isFinite(state.ventRimScale[v]) ? state.ventRimScale[v] : 0;
      const vel = Number.isFinite(state.ventRimVelocity[v]) ? state.ventRimVelocity[v] : 0;
      const acc = (targetRim - cur) * stiffness - vel * damping;
      const nextVel = vel + acc * dt;
      const nextVal = clampRange(cur + nextVel * dt, 0, 1.2);
      state.ventRimScale[v] = nextVal;
      state.ventRimVelocity[v] = nextVal <= 0.001 && targetRim <= 0.001 ? 0 : nextVel;
    }
  }

  for (let c = 0; c < state.activeChimneyCount; c += 1) {
    const idx = state.chimneyCellZ[c] * width + state.chimneyCellX[c];
    const localCrust = idx >= 0 && idx < cellCount ? crust[idx] : 0;
    const localHeat = idx >= 0 && idx < cellCount ? heat[idx] : 0;
    const targetChimney = clamp01(localCrust * 0.78 + localHeat * 0.35);

    if (reducedMotion) {
      const calmAlpha = clamp01(1 - Math.exp(-5.5 * dt));
      state.chimneyScale[c] = clamp01(
        state.chimneyScale[c] + (targetChimney - state.chimneyScale[c]) * calmAlpha,
      );
      state.chimneyVelocity[c] = 0;
    } else {
      const cur = Number.isFinite(state.chimneyScale[c]) ? state.chimneyScale[c] : 0;
      const vel = Number.isFinite(state.chimneyVelocity[c]) ? state.chimneyVelocity[c] : 0;
      const acc = (targetChimney - cur) * stiffness - vel * damping;
      const nextVel = vel + acc * dt;
      const nextVal = clampRange(cur + nextVel * dt, 0, 1.18);
      state.chimneyScale[c] = nextVal;
      state.chimneyVelocity[c] = nextVal <= 0.001 && targetChimney <= 0.001 ? 0 : nextVel;
    }
  }

  // 4. Pack rising steam plumes over active vents and hot-spring water pools (zero allocation)
  let steamCount = 0;
  if (state.enabled) {
    // Primary vent plumes (3 staggered puffs per vent)
    for (let v = 0; v < state.activeVentCount && steamCount < state.steamCapacity; v += 1) {
      const vx = state.ventCellX[v];
      const vz = state.ventCellZ[v];
      const idx = vz * width + vx;
      const localHeat = heat[idx];
      if (localHeat < 0.14) continue;

      const worldX = vx * cellSize - halfSpanX;
      const worldZ = vz * cellSize - halfSpanZ;
      const terrainY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
      const waterD = hasFlow && flow && Number.isFinite(flow.waterDepth[idx]) ? flow.waterDepth[idx] : 0;
      const pulse = state.ventPulseBoost01[v];
      const puffsForVent = pulse > 0.25 ? 4 : 3;

      for (let p = 0; p < puffsForVent && steamCount < state.steamCapacity; p += 1) {
        state.steamX[steamCount] = worldX;
        state.steamY[steamCount] = terrainY + Math.max(0.18, waterD + 0.14);
        state.steamZ[steamCount] = worldZ;
        state.steamPhase[steamCount] = state.ventPhase[v] + (p / puffsForVent) * Math.PI * 2;
        state.steamIntensity01[steamCount] = clamp01(
          localHeat * 0.78 + pulse * 0.35 + (waterD > 0.01 ? 0.16 : 0),
        );
        state.steamColdBoost01[steamCount] = coldAirBoost01;
        steamCount += 1;
      }
    }

    // Secondary hydrothermal mist rising from warm wet riverbanks & heated pools
    for (let z = 1; z < height - 1 && steamCount < state.steamCapacity; z += 1) {
      const rowOffset = z * width;
      for (let x = 1; x < width - 1 && steamCount < state.steamCapacity; x += 1) {
        const idx = rowOffset + x;
        const hVal = heat[idx];
        if (hVal < 0.2) continue;
        const waterD = hasFlow && flow && Number.isFinite(flow.waterDepth[idx]) ? flow.waterDepth[idx] : 0;
        if (waterD <= 0.015 && hVal < 0.42) continue;

        const worldX = x * cellSize - halfSpanX;
        const worldZ = z * cellSize - halfSpanZ;
        const terrainY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
        state.steamX[steamCount] = worldX;
        state.steamY[steamCount] = terrainY + waterD + 0.1;
        state.steamZ[steamCount] = worldZ;
        state.steamPhase[steamCount] = deterministicCellHash01(x, z, 3511) * Math.PI * 2;
        state.steamIntensity01[steamCount] = clamp01(hVal * 0.65 + Math.min(0.35, waterD * 0.8));
        state.steamColdBoost01[steamCount] = coldAirBoost01;
        steamCount += 1;
      }
    }
  }

  state.activeSteamCount = steamCount;
  return true;
}

/**
 * Zero-allocation in-place terrain vertex color tinting for warm ochre/ivory travertine
 * terraces and glowing turquoise hydrothermal vent throats. Preserves `grid.soilTypes`
 * and `schemaVersion: 2` save compatibility.
 */
export function applyGeothermalToTerrainColors(
  params: ApplyGeothermalToTerrainColorsParams,
): number {
  const geometry = params?.geometry;
  const grid = params?.grid;
  const geothermal = params?.geothermal;
  if (
    !geometry ||
    !grid ||
    !geothermal ||
    grid.width !== geothermal.width ||
    grid.height !== geothermal.height
  ) {
    return 0;
  }

  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr || !(colorAttr.array instanceof Float32Array)) {
    return 0;
  }

  const colorArray = colorAttr.array;
  const cellCount = geothermal.cellCount;
  if (colorArray.length < cellCount * 3) {
    return 0;
  }

  const travertineRgb = params.travertineRgb ?? DEFAULT_TRAVERTINE_RGB;
  const hotBasinRgb = params.hotBasinRgb ?? DEFAULT_HOT_BASIN_RGB;
  const heatArr = geothermal.heatField01;
  const crustArr = geothermal.mineralCrust01;

  let tintedCount = 0;
  for (let i = 0; i < cellCount; i += 1) {
    const crust = Number.isFinite(crustArr[i]) && crustArr[i] > 0 ? crustArr[i] : 0;
    const heat = Number.isFinite(heatArr[i]) && heatArr[i] > 0 ? heatArr[i] : 0;
    if (crust <= 0.03 && heat <= 0.16) {
      continue;
    }

    const offset = i * 3;
    let r = colorArray[offset];
    let g = colorArray[offset + 1];
    let b = colorArray[offset + 2];

    if (crust > 0.03) {
      const crustBlend = clamp01(Math.pow(clamp01(crust), 0.78) * 0.68);
      r = r + (travertineRgb[0] - r) * crustBlend;
      g = g + (travertineRgb[1] - g) * crustBlend;
      b = b + (travertineRgb[2] - b) * crustBlend;
    }

    if (heat > 0.24) {
      const throatBlend = clamp01(((heat - 0.24) / 0.76) * 0.62);
      r = r + (hotBasinRgb[0] - r) * throatBlend;
      g = g + (hotBasinRgb[1] - g) * throatBlend;
      b = b + (hotBasinRgb[2] - b) * throatBlend;
    }

    colorArray[offset] = clamp01(r);
    colorArray[offset + 1] = clamp01(g);
    colorArray[offset + 2] = clamp01(b);
    tintedCount += 1;
  }

  if (tintedCount > 0) {
    colorAttr.needsUpdate = true;
  }
  return tintedCount;
}

// Pre-allocated Three.js scratch helpers (zero GC inside render loop)
const _scratchPos = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchEuler = new THREE.Euler();
const _scratchScale = new THREE.Vector3();
const _scratchMat = new THREE.Matrix4();

/**
 * Writes stepped travertine / basalt geothermal vent rim transforms directly into a
 * pre-allocated InstancedMesh matrix buffer. Zero heap allocations.
 */
export function writeLivingGeothermalVentMatrices(
  grid: LivingTerrainGrid,
  state: LivingGeothermalVentsState,
  matrices: Float32Array,
  options?: WriteGeothermalMatricesOptions,
): number {
  if (
    !grid ||
    !state ||
    !(matrices instanceof Float32Array) ||
    matrices.length < MATRIX_ELEMENT_COUNT ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeVentCount, state.ventCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const vx = state.ventCellX[i];
    const vz = state.ventCellZ[i];
    if (vx < 0 || vz < 0 || vx >= grid.width || vz >= grid.height) continue;

    const idx = vz * grid.width + vx;
    const terrainY = grid.heights[idx];
    const rimScale = Math.max(0.25, Number.isFinite(state.ventRimScale[i]) ? state.ventRimScale[i] : 0.65);
    if (!Number.isFinite(terrainY)) continue;

    const phase = state.ventPhase[i];
    const breathe =
      reducedMotion || !state.enabled
        ? 1
        : 1 + Math.sin(t * 2.1 + phase) * (0.02 + state.ventPulseBoost01[i] * 0.045);

    const worldX = vx * cellSize - halfSpanX;
    const worldZ = vz * cellSize - halfSpanZ;
    const radiusXZ = cellSize * (0.64 + state.ventHeatOutput01[i] * 0.24) * rimScale * breathe;
    const rimHeight = cellSize * (0.28 + state.mineralCrust01[idx] * 0.22) * rimScale;

    _scratchPos.set(worldX, terrainY - 0.035, worldZ);
    _scratchEuler.set(0, phase, 0);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(
      clampRange(radiusXZ, 0.15, cellSize * 1.35),
      clampRange(rimHeight, 0.08, cellSize * 0.85),
      clampRange(radiusXZ * 0.94, 0.15, cellSize * 1.35),
    );
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes faceted sulfur/calcite mineral chimney transforms clustered around active vents.
 * Zero heap allocations.
 */
export function writeLivingMineralChimneyMatrices(
  grid: LivingTerrainGrid,
  state: LivingGeothermalVentsState,
  matrices: Float32Array,
  options?: WriteGeothermalMatricesOptions,
): number {
  if (
    !grid ||
    !state ||
    !(matrices instanceof Float32Array) ||
    matrices.length < MATRIX_ELEMENT_COUNT ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeChimneyCount, state.chimneyCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const cx = state.chimneyCellX[i];
    const cz = state.chimneyCellZ[i];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const scale01 = state.chimneyScale[i];
    const idx = cz * grid.width + cx;
    const terrainY = grid.heights[idx];
    if (!Number.isFinite(scale01) || scale01 <= 0.04 || !Number.isFinite(terrainY)) continue;

    const seed = state.chimneySeed[i];
    const worldX = cx * cellSize - halfSpanX + state.chimneyOffsetX[i];
    const worldZ = cz * cellSize - halfSpanZ + state.chimneyOffsetZ[i];

    const shimmer = reducedMotion || !state.enabled ? 0 : Math.sin(t * 3.2 + seed * 12) * 0.008;
    const widthXZ = cellSize * (0.13 + seed * 0.12) * scale01;
    const heightY = cellSize * (0.28 + seed * 0.34) * scale01;
    const lean = (seed - 0.5) * 0.24;

    _scratchPos.set(worldX + shimmer, terrainY - 0.03, worldZ - shimmer * 0.6);
    _scratchEuler.set(lean, seed * Math.PI * 2, -lean * 0.7);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(
      clampRange(widthXZ, 0.04, cellSize * 0.45),
      clampRange(heightY, 0.06, cellSize * 0.95),
      clampRange(widthXZ * 0.92, 0.04, cellSize * 0.45),
    );
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes billowing low-poly rising steam & warm mist transforms into a pre-allocated
 * InstancedMesh buffer. Freezes motion cleanly at a calm static pose when `prefersReducedMotion`
 * is active. Zero heap allocations.
 */
export function writeLivingThermalSteamMatrices(
  state: LivingGeothermalVentsState,
  matrices: Float32Array,
  options?: WriteGeothermalMatricesOptions,
): number {
  if (!state || !(matrices instanceof Float32Array) || matrices.length < MATRIX_ELEMENT_COUNT) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeSteamCount, state.steamCapacity, maxSlots);
  if (count <= 0) return 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const riseHeight = clampRange(
    typeof options?.steamRiseHeight === 'number' && Number.isFinite(options.steamRiseHeight)
      ? options.steamRiseHeight
      : 2.35,
    0.4,
    6.0,
  );
  const driftAmp = reducedMotion
    ? 0
    : clampRange(
        typeof options?.steamDriftAmplitude === 'number' && Number.isFinite(options.steamDriftAmplitude)
          ? options.steamDriftAmplitude
          : 0.42,
        0,
        1.5,
      );
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const sx = state.steamX[i];
    const sy = state.steamY[i];
    const sz = state.steamZ[i];
    const intensity = clamp01(state.steamIntensity01[i]);
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(sz) || intensity <= 0.06) {
      continue;
    }

    const phase = state.steamPhase[i];
    const coldBoost = 1 + clamp01(state.steamColdBoost01[i]) * 0.65;

    // Deterministic static phase distribution when reduced motion is enabled
    const cycle01 = reducedMotion
      ? ((phase / (Math.PI * 2)) % 1 + 1) % 1
      : ((t * (0.34 + intensity * 0.24) + phase / (Math.PI * 2)) % 1 + 1) % 1;

    const liftY = cycle01 * riseHeight * (0.65 + intensity * 0.55) * (0.85 + coldBoost * 0.18);
    const windX = reducedMotion
      ? Math.cos(phase) * 0.12
      : Math.sin(t * 0.85 + phase) * driftAmp * cycle01 + cycle01 * 0.22;
    const windZ = reducedMotion
      ? Math.sin(phase) * 0.12
      : Math.cos(t * 0.72 + phase * 1.3) * driftAmp * cycle01;

    // Smooth puff bloom & taper near dissipation
    const envelope = Math.sin(cycle01 * Math.PI);
    const puffRadius = clampRange(
      (0.16 + intensity * 0.22) * coldBoost * (0.45 + cycle01 * 0.95) * (0.35 + envelope * 0.75),
      0.04,
      0.95,
    );
    const puffHeight = puffRadius * (0.78 + envelope * 0.28);

    _scratchPos.set(sx + windX, sy + liftY, sz + windZ);
    _scratchEuler.set(phase * 0.25, phase + t * 0.45, phase * 0.18);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(puffRadius, puffHeight, puffRadius * 0.92);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function sampleLivingGeothermalSummary(
  state: LivingGeothermalVentsState | null,
): LivingGeothermalVentsSummary {
  if (!state || state.cellCount <= 0) {
    return {
      enabled: false,
      activeVentCount: 0,
      warmCoveragePercent: 0,
      activeChimneyCount: 0,
      activeSteamCount: 0,
      meltedSnowVolume: 0,
      totalGeyserPulses: 0,
      isSurging: false,
    };
  }

  const warmPct = clampRange(Math.round((state.warmCellCount / state.cellCount) * 100), 0, 100);
  return {
    enabled: Boolean(state.enabled),
    activeVentCount: Math.max(0, state.activeVentCount | 0),
    warmCoveragePercent: warmPct,
    activeChimneyCount: Math.max(0, state.activeChimneyCount | 0),
    activeSteamCount: Math.max(0, state.activeSteamCount | 0),
    meltedSnowVolume:
      Number.isFinite(state.meltedSnowVolume) && state.meltedSnowVolume > 0
        ? state.meltedSnowVolume
        : 0,
    totalGeyserPulses: Math.max(0, state.totalGeyserPulses | 0),
    isSurging: Boolean(state.enabled && state.averageVentPulse01 > 0.12),
  };
}

export function createLivingGeothermalVentsSnapshot(
  state: LivingGeothermalVentsState | null,
): LivingGeothermalVentsSnapshot {
  if (!state || state.cellCount <= 0) {
    return {
      schemaVersion: LIVING_GEOTHERMAL_VENTS_SCHEMA_VERSION,
      width: 0,
      height: 0,
      enabled: true,
      vents: [],
      heatFieldB64: '',
      mineralCrustB64: '',
      meltedSnowVolume: 0,
      totalGeyserPulses: 0,
    };
  }

  const vents: LivingGeothermalVentRecord[] = [];
  for (let i = 0; i < state.activeVentCount; i += 1) {
    vents.push({
      x: state.ventCellX[i],
      z: state.ventCellZ[i],
      heatOutput01: Number(clamp01(state.ventHeatOutput01[i]).toFixed(3)),
    });
  }

  const heatBytes = new Uint8Array(state.cellCount);
  const crustBytes = new Uint8Array(state.cellCount);
  for (let i = 0; i < state.cellCount; i += 1) {
    heatBytes[i] = Math.round(clamp01(state.heatField01[i]) * 255);
    crustBytes[i] = Math.round(clamp01(state.mineralCrust01[i]) * 255);
  }

  return {
    schemaVersion: LIVING_GEOTHERMAL_VENTS_SCHEMA_VERSION,
    width: state.width,
    height: state.height,
    enabled: Boolean(state.enabled),
    vents,
    heatFieldB64: encodeBytesToBase64(heatBytes),
    mineralCrustB64: encodeBytesToBase64(crustBytes),
    meltedSnowVolume:
      Number.isFinite(state.meltedSnowVolume) && state.meltedSnowVolume >= 0
        ? state.meltedSnowVolume
        : 0,
    totalGeyserPulses: Math.max(0, state.totalGeyserPulses | 0),
  };
}

export function restoreLivingGeothermalVentsSnapshot(
  grid: LivingTerrainGrid,
  state: LivingGeothermalVentsState | null,
  snapshot: unknown,
): boolean {
  if (
    !grid ||
    !state ||
    !snapshot ||
    typeof snapshot !== 'object' ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return false;
  }

  const raw = snapshot as Partial<LivingGeothermalVentsSnapshot>;
  if (raw.schemaVersion !== undefined && raw.schemaVersion !== 2) {
    return false;
  }

  if (
    typeof raw.width === 'number' &&
    typeof raw.height === 'number' &&
    (raw.width !== state.width || raw.height !== state.height)
  ) {
    return false;
  }

  let decodedHeat: Uint8Array | null = null;
  if (typeof raw.heatFieldB64 === 'string' && raw.heatFieldB64.length > 0) {
    decodedHeat = decodeBase64ToBytes(raw.heatFieldB64);
    if (!decodedHeat || decodedHeat.length !== state.cellCount) {
      return false;
    }
  }

  let decodedCrust: Uint8Array | null = null;
  if (typeof raw.mineralCrustB64 === 'string' && raw.mineralCrustB64.length > 0) {
    decodedCrust = decodeBase64ToBytes(raw.mineralCrustB64);
    if (!decodedCrust || decodedCrust.length !== state.cellCount) {
      return false;
    }
  }

  if (Array.isArray(raw.vents)) {
    state.activeVentCount = 0;
    state.activeChimneyCount = 0;
    for (let i = 0; i < raw.vents.length && state.activeVentCount < state.ventCapacity; i += 1) {
      const rec = raw.vents[i];
      if (!rec || typeof rec !== 'object') continue;
      if (typeof rec.x === 'number' && typeof rec.z === 'number') {
        plantLivingGeothermalVent(
          grid,
          state,
          rec.x,
          rec.z,
          typeof rec.heatOutput01 === 'number' ? rec.heatOutput01 : 0.85,
        );
      }
    }
  }

  if (decodedHeat) {
    let warmCells = 0;
    let peak = 0;
    for (let i = 0; i < state.cellCount; i += 1) {
      const h = decodedHeat[i] / 255;
      state.heatField01[i] = h;
      if (h >= 0.12) warmCells += 1;
      if (h > peak) peak = h;
    }
    state.warmCellCount = warmCells;
    state.maxHeat01 = peak;
  }

  if (decodedCrust) {
    let crustCells = 0;
    for (let i = 0; i < state.cellCount; i += 1) {
      const c = decodedCrust[i] / 255;
      state.mineralCrust01[i] = c;
      if (c >= 0.08) crustCells += 1;
    }
    state.crustCellCount = crustCells;
  }

  if (typeof raw.enabled === 'boolean') {
    state.enabled = raw.enabled;
  }
  state.meltedSnowVolume =
    typeof raw.meltedSnowVolume === 'number' &&
    Number.isFinite(raw.meltedSnowVolume) &&
    raw.meltedSnowVolume >= 0
      ? raw.meltedSnowVolume
      : 0;
  state.totalGeyserPulses =
    typeof raw.totalGeyserPulses === 'number' &&
    Number.isFinite(raw.totalGeyserPulses) &&
    raw.totalGeyserPulses >= 0
      ? Math.floor(raw.totalGeyserPulses)
      : 0;

  return true;
}

export function resetLivingGeothermalVentsState(
  state: LivingGeothermalVentsState | null,
): void {
  if (!state) return;
  state.heatField01.fill(0);
  state.nextHeatField01.fill(0);
  state.mineralCrust01.fill(0);
  state.ventRimScale.fill(0);
  state.ventRimVelocity.fill(0);
  state.chimneyScale.fill(0);
  state.chimneyVelocity.fill(0);
  state.ventCellX.fill(0);
  state.ventCellZ.fill(0);
  state.ventHeatOutput01.fill(0);
  state.ventPulseBoost01.fill(0);
  state.ventPhase.fill(0);
  state.chimneyCellX.fill(0);
  state.chimneyCellZ.fill(0);
  state.chimneyOffsetX.fill(0);
  state.chimneyOffsetZ.fill(0);
  state.chimneySeed.fill(0);
  state.steamX.fill(0);
  state.steamY.fill(0);
  state.steamZ.fill(0);
  state.steamPhase.fill(0);
  state.steamIntensity01.fill(0);
  state.steamColdBoost01.fill(0);
  state.activeVentCount = 0;
  state.activeChimneyCount = 0;
  state.activeSteamCount = 0;
  state.warmCellCount = 0;
  state.crustCellCount = 0;
  state.meltedSnowVolume = 0;
  state.totalGeyserPulses = 0;
  state.maxHeat01 = 0;
  state.averageVentPulse01 = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;
}

export function disposeLivingGeothermalVentsState(
  state: LivingGeothermalVentsState | null,
): void {
  resetLivingGeothermalVentsState(state);
}

export function disposeLivingGeothermalResources(
  ...resources: Array<{ dispose?: () => void } | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}
