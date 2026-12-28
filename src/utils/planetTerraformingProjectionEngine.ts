import * as THREE from 'three';
import type { FloodSeverity } from './livingWaterHazardAndRewardEngine';
import type { FluidHazardLevel } from './fluidHazardHeightfieldEngine';
import {
  createLivingTerrainGrid,
  type LivingTerrainGrid,
} from './livingTerrainGridEngine';
import {
  createLivingWaterFlowState,
  setLivingWaterSource,
  stepLivingWaterFlow,
  type LivingWaterFlowState,
} from './livingWaterFlowEngine';
import {
  createLivingSoilMoistureState,
  disposeLivingSoilMoistureState,
  stepLivingSoilMoisture,
  type LivingSoilMoistureState,
} from './livingSoilMoistureEngine';
import {
  applySnowfallBurst,
  createLivingSnowAccumulationState,
  disposeLivingSnowAccumulationState,
  stepLivingSnowAccumulation,
  triggerWarmThawBurst,
  type LivingSnowAccumulationState,
} from './livingSnowAccumulationEngine';
import {
  applyDayNightPaletteToAtmosphere,
  createLivingDayNightPaletteState,
  disposeLivingDayNightPaletteState,
  setDayNightAutoCycle,
  setDayNightStage,
  setDayNightTargetHour,
  stepLivingDayNightPalette,
  type DayNightStageId,
  type LivingDayNightPaletteState,
} from './livingDayNightPaletteEngine';
import {
  createLivingAtmosphereState,
  disposeLivingAtmosphereState,
  stepLivingAtmosphere,
  type LivingAtmosphereState,
  type StepLivingAtmosphereOptions,
} from './livingAtmosphereLightingEngine';
import {
  createLivingWaterSurfaceState,
  disposeLivingWaterSurfaceState,
  type LivingWaterSurfaceState,
} from './livingWaterSurfaceEngine';
import {
  createLivingForestGroveState,
  disposeLivingForestGroveState,
  stepLivingForestGrove,
  type LivingForestGroveState,
  type StepLivingForestGroveOptions,
} from './livingForestGroveEngine';
import {
  createLivingBiomeFaunaState,
  disposeLivingBiomeFaunaState,
  stepLivingBiomeFauna,
  type LivingBiomeFaunaState,
  type StepLivingBiomeFaunaOptions,
} from './livingBiomeFaunaEngine';
import {
  createLivingValleyMistAndGlowState,
  disposeLivingValleyMistAndGlowState,
  stepLivingValleyMistAndGlow,
  type LivingValleyMistAndGlowState,
  type StepLivingValleyMistAndGlowOptions,
} from './livingValleyMistAndGlowEngine';
import {
  createAdaptiveMobileQualityState,
  disposeAdaptiveMobileQualityState,
  type AdaptiveMobileQualityState,
} from './adaptiveMobileQualityEngine';
import {
  createLivingSpringPlacementState,
  plantLivingSpring,
  type LivingSpringPlacementState,
} from './livingSpringPlacementEngine';
import { applyRaiseMountainBrush } from './terraformingRaiseBrushEngine';
import { applyDigChannelBrush } from './terraformingDigChannelEngine';
import {
  applyLivingTerraformingSaveToWorld,
  serializeLivingTerraformingState,
  type LivingTerraformingSaveData,
} from './livingTerraformingSaveEngine';
import {
  createTerraformingAudioObserverOutput,
  createTerraformingAudioObserverState,
  type TerraformingAudioObserverOutput,
  type TerraformingAudioObserverState,
} from './terraformingTactileAudioEngine';
import {
  createTerraformingAmbientAudioOutput,
  createTerraformingAmbientAudioState,
  createTerraformingAmbientSyncResult,
  type TerraformingAmbientAudioOutput,
  type TerraformingAmbientAudioState,
  type TerraformingAmbientSyncResult,
} from './terraformingAmbientAudioEngine';
import {
  createTerraformingZenCameraState,
  createTerraformingZenCameraStepOutput,
  type TerraformingZenCameraState,
  type TerraformingZenCameraStepOutput,
} from './terraformingZenCameraEngine';
import type { SculptToolId } from './terraformingMinimalToolbarEngine';

export const PLANET_TERRAFORMING_GRID_SIZE = 24;
export const PLANET_TERRAFORMING_CELL_SIZE = 1.15;
export const PLANET_TERRAFORMING_MIN_HEIGHT = 0;
export const PLANET_TERRAFORMING_MAX_HEIGHT = 12;
export const PLANET_TERRAFORMING_BASELINE_HEIGHT = 2.0;
export const DEFAULT_VAST_TERRAIN_HEIGHT_SCALE = 3.2;
export const DEFAULT_ORBITAL_SPHERE_HEIGHT_SCALE = 2.4;

/** Focused Low-Poly surface terraforming arena centered around the player city (world units). */
export const PLANET_SURFACE_TERRAFORMING_ARENA_SPAN = 480;
/** Dramatic vertical height scale in surface arena mode matching TerraformingPreview proportions. */
export const PLANET_SURFACE_TERRAFORMING_HEIGHT_SCALE = 13.5;
/** Inner safe-zone radius around the central citadel (0% displacement so core buildings are never buried). */
export const PLANET_CITY_SAFE_ZONE_INNER_RADIUS = 36;
/** Outer safe-zone transition radius around the central city (smooth ramp to 100% sculpt amplitude). */
export const PLANET_CITY_SAFE_ZONE_OUTER_RADIUS = 66;

/** City-proportioned brush radius defaults and quick size presets (in simulation units). */
export const MIN_PLANET_TERRAFORMING_BRUSH_RADIUS = 0.9;
export const DEFAULT_PLANET_TERRAFORMING_BRUSH_RADIUS = 1.8;
export const MAX_PLANET_TERRAFORMING_BRUSH_RADIUS = 4.6;
export const PLANET_TERRAFORMING_BRUSH_STEP = 0.35;

export type PlanetBrushSizePresetId = 'small' | 'medium' | 'large';

export interface PlanetBrushSizePreset {
  readonly id: PlanetBrushSizePresetId;
  readonly labelFa: string;
  readonly radius: number;
}

export const PLANET_TERRAFORMING_BRUSH_PRESETS: readonly PlanetBrushSizePreset[] = Object.freeze([
  Object.freeze({ id: 'small', labelFa: 'کوچک', radius: 1.2 }),
  Object.freeze({ id: 'medium', labelFa: 'متوسط', radius: 1.8 }),
  Object.freeze({ id: 'large', labelFa: 'بزرگ', radius: 3.0 }),
]);

export interface PlanetTerraformingArenaConfig {
  readonly centerX: number;
  readonly centerZ: number;
  readonly arenaSpan: number;
  readonly heightScale: number;
  readonly safeZoneCenterX: number;
  readonly safeZoneCenterZ: number;
  readonly safeZoneInnerRadius: number;
  readonly safeZoneOuterRadius: number;
}

const TWO_PI = Math.PI * 2;
const INV_TWO_PI = 1 / TWO_PI;
const INV_PI = 1 / Math.PI;
const POLE_EPSILON = 1e-6;

export interface UvCoord2D {
  u: number;
  v: number;
}

export interface Vec3Out {
  x: number;
  y: number;
  z: number;
}

export interface WorldXZOut {
  worldX: number;
  worldZ: number;
}

export interface GridCoord2DOut {
  gx: number;
  gz: number;
}

export interface TerraformingFieldSample {
  rawHeight: number;
  heightDelta: number;
  waterDepth: number;
  moisture01: number;
  snowDepth01: number;
  slope: number;
}

export interface GeometryBaselineSnapshot {
  readonly basePositions: Float32Array;
  readonly baseColors: Float32Array;
  readonly vertexCount: number;
}

export interface ApplyTerraformingGeometryOptions {
  readonly baselineHeight?: number;
  readonly heightScale?: number;
  readonly isHellMode?: boolean;
  readonly oceanLevel?: number;
  readonly snowBoost01?: number;
  /** Optional focused regional arena config (used by Planet3D surface mode for dramatic Low-Poly relief & safe zone). */
  readonly arena?: PlanetTerraformingArenaConfig | null;
}

export interface LiveTerraformingClimateMetrics {
  readonly greeneryPercent: number;
  readonly waterCoveragePercent: number;
  readonly snowCoveragePercent: number;
  readonly springCount: number;
  readonly peakDelta: number;
  readonly valleyDelta: number;
  readonly sculptedCellRatio: number;
  readonly hasUserEdits: boolean;
  readonly isVillageFlooded?: boolean;
  readonly floodSeverity?: FloodSeverity;
  readonly floodedVillageCells?: number;
  readonly maxVillageWaterDepth?: number;
  readonly floodWarningFa?: string | null;
  readonly floodHintFa?: string | null;
  readonly isDeepLavaWarning?: boolean;
  readonly lavaWarningFa?: string | null;
  readonly healthyWaterRewardActive?: boolean;
  readonly boatRewardCount?: number;
  readonly simurghRewardCount?: number;
  readonly waterRewardBadgeFa?: string | null;
  readonly floodRisk?: FluidHazardLevel;
  readonly magmaRisk?: FluidHazardLevel;
  readonly magmaVillageCells?: number;
  readonly maxVillageMagmaDepth?: number;
  readonly magmaWarningFa?: string | null;
  readonly magmaHintFa?: string | null;
  readonly coolingEventCount?: number;
  readonly totalBasaltCells?: number;
  readonly activeSteamCount?: number;
  readonly coolingNoteFa?: string | null;
}

export interface PlanetBiomeStateMergeTarget {
  forestCoveragePercent: number;
  oceanCoveragePercent: number;
  isHellModeActive: boolean;
  terraformingClimate?: LiveTerraformingClimateMetrics;
}

export interface PlanetTerraformingRuntime {
  readonly grid: LivingTerrainGrid;
  /** Mirror terrain grid synced to VastTerrain world elevation for 1:1 50-phase 3D layer alignment (Zero-GC). */
  readonly visualGrid: LivingTerrainGrid;
  readonly flow: LivingWaterFlowState;
  readonly waterSurface: LivingWaterSurfaceState;
  readonly moisture: LivingSoilMoistureState;
  readonly forest: LivingForestGroveState;
  readonly fauna: LivingBiomeFaunaState;
  readonly valleyMistGlow: LivingValleyMistAndGlowState;
  readonly atmosphere: LivingAtmosphereState;
  readonly snow: LivingSnowAccumulationState;
  readonly dayNight: LivingDayNightPaletteState;
  readonly placementState: LivingSpringPlacementState;
  readonly adaptiveQuality: AdaptiveMobileQualityState;
  readonly audioObserverState: TerraformingAudioObserverState;
  readonly audioObserverOut: TerraformingAudioObserverOutput;
  readonly ambientAudioState: TerraformingAmbientAudioState;
  readonly ambientAudioOut: TerraformingAmbientAudioOutput;
  readonly ambientSyncOut: TerraformingAmbientSyncResult;
  readonly zenCameraState: TerraformingZenCameraState;
  readonly zenCameraOut: TerraformingZenCameraStepOutput;
  readonly baselineHeight: number;
  readonly scratchUv: UvCoord2D;
  readonly scratchSimXZ: WorldXZOut;
  readonly scratchField: TerraformingFieldSample;
  readonly scratchNormal: Vec3Out;
  readonly scratchAtmosphereOpts: {
    prefersReducedMotion: boolean;
    moisture: LivingSoilMoistureState | null;
  };
  readonly scratchForestOpts: {
    prefersReducedMotion: boolean;
  };
  readonly scratchFaunaOpts: {
    prefersReducedMotion: boolean;
  };
  readonly scratchValleyMistOpts: {
    flow: LivingWaterFlowState | null;
    moisture: LivingSoilMoistureState | null;
    atmosphere: LivingAtmosphereState | null;
    dayNight: LivingDayNightPaletteState | null;
    placementState: LivingSpringPlacementState | null;
    applyToAtmosphereFog: boolean;
    prefersReducedMotion: boolean;
  };
  arenaOriginY: number;
  visualGridSyncedVersion: number;
  geometryDirty: boolean;
  lightingOverrideActive: boolean;
  hasUserEdits: boolean;
  version: number;
  simAccumulatorSec: number;
  disposed: boolean;
}

export interface PlanetSurfaceSculptResult {
  readonly modified: boolean;
  readonly springPlanted: boolean;
  readonly affectedCells: number;
  readonly u: number;
  readonly v: number;
  readonly simWorldX: number;
  readonly simWorldZ: number;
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

function wrap01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const mod = value % 1;
  return mod < 0 ? mod + 1 : mod;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(edge0) || !Number.isFinite(edge1)) return 0;
  const span = edge1 - edge0;
  if (Math.abs(span) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / span);
  return t * t * (3 - 2 * t);
}

/**
 * Pure, Zero-Allocation spherical normal -> [0, 1] UV projection matching Three.js SphereGeometry.
 * v = 1 at North Pole (+Y), v = 0 at South Pole (-Y).
 */
export function sphericalNormalToGridUvInPlace(
  nx: number,
  ny: number,
  nz: number,
  out: UvCoord2D,
): UvCoord2D {
  const sx = Number.isFinite(nx) ? nx : 0;
  const sy = Number.isFinite(ny) ? ny : 1;
  const sz = Number.isFinite(nz) ? nz : 0;
  const len = Math.hypot(sx, sy, sz);
  if (len <= POLE_EPSILON) {
    out.u = 0.5;
    out.v = 0.5;
    return out;
  }

  const ux = sx / len;
  const uy = clampRange(sy / len, -1, 1);
  const uz = sz / len;

  const polar = Math.acos(uy); // [0, PI]
  let phi = Math.atan2(uz, -ux); // (-PI, PI]
  if (phi < 0) phi += TWO_PI;

  out.u = wrap01(phi * INV_TWO_PI);
  out.v = clamp01(1 - polar * INV_PI);
  return out;
}

/**
 * Pure, Zero-Allocation inverse [0, 1] UV -> unit spherical normal.
 */
export function gridUvToSphericalNormalInPlace(
  u: number,
  v: number,
  out: Vec3Out,
): Vec3Out {
  const safeU = wrap01(u);
  const safeV = clamp01(v);
  const phi = safeU * TWO_PI;
  const polar = (1 - safeV) * Math.PI;
  const sinPolar = Math.sin(polar);

  out.x = -Math.cos(phi) * sinPolar;
  out.y = Math.cos(polar);
  out.z = Math.sin(phi) * sinPolar;
  return out;
}

/**
 * Pure, Zero-Allocation planar VastTerrain (worldX, worldZ) -> [0, 1] UV projection.
 */
export function worldXZToGridUvInPlace(
  worldX: number,
  worldZ: number,
  worldSize: number,
  out: UvCoord2D,
): UvCoord2D {
  const safeSize = Number.isFinite(worldSize) && worldSize > 1 ? worldSize : 2400;
  const safeX = Number.isFinite(worldX) ? worldX : 0;
  const safeZ = Number.isFinite(worldZ) ? worldZ : 0;
  out.u = clamp01(safeX / safeSize + 0.5);
  out.v = clamp01(safeZ / safeSize + 0.5);
  return out;
}

/**
 * Pure, Zero-Allocation inverse [0, 1] UV -> planar VastTerrain (worldX, worldZ).
 */
export function gridUvToWorldXZInPlace(
  u: number,
  v: number,
  worldSize: number,
  out: WorldXZOut,
): WorldXZOut {
  const safeSize = Number.isFinite(worldSize) && worldSize > 1 ? worldSize : 2400;
  out.worldX = (clamp01(u) - 0.5) * safeSize;
  out.worldZ = (clamp01(v) - 0.5) * safeSize;
  return out;
}

/**
 * Maps normalized [0, 1] UV coordinates to floating-point grid coordinates [0, width-1] x [0, height-1].
 */
export function uvToGridCoordsInPlace(
  u: number,
  v: number,
  gridWidth: number,
  gridHeight: number,
  out: GridCoord2DOut,
): GridCoord2DOut {
  const safeW = Number.isFinite(gridWidth) && gridWidth >= 2 ? Math.floor(gridWidth) : 2;
  const safeH = Number.isFinite(gridHeight) && gridHeight >= 2 ? Math.floor(gridHeight) : 2;
  out.gx = clamp01(u) * (safeW - 1);
  out.gz = clamp01(v) * (safeH - 1);
  return out;
}

/**
 * Inverse maps grid coordinates (gx, gz) back to normalized [0, 1] UV.
 */
export function gridCoordsToUvInPlace(
  gx: number,
  gz: number,
  gridWidth: number,
  gridHeight: number,
  out: UvCoord2D,
): UvCoord2D {
  const safeW = Number.isFinite(gridWidth) && gridWidth >= 2 ? Math.floor(gridWidth) : 2;
  const safeH = Number.isFinite(gridHeight) && gridHeight >= 2 ? Math.floor(gridHeight) : 2;
  const safeGx = Number.isFinite(gx) ? gx : 0;
  const safeGz = Number.isFinite(gz) ? gz : 0;
  out.u = clamp01(safeGx / (safeW - 1));
  out.v = clamp01(safeGz / (safeH - 1));
  return out;
}

/**
 * Maps normalized [0, 1] UV directly to LivingTerrainGrid's centered local world (worldX, worldZ)
 * expected by applyRaiseMountainBrush, applyDigChannelBrush, and plantLivingSpring.
 */
export function uvToSimWorldXZInPlace(
  u: number,
  v: number,
  grid: LivingTerrainGrid,
  out: WorldXZOut,
): WorldXZOut {
  const width = grid && grid.width >= 2 ? grid.width : PLANET_TERRAFORMING_GRID_SIZE;
  const height = grid && grid.height >= 2 ? grid.height : PLANET_TERRAFORMING_GRID_SIZE;
  const cellSize =
    grid && Number.isFinite(grid.cellSize) && grid.cellSize > 0
      ? grid.cellSize
      : PLANET_TERRAFORMING_CELL_SIZE;

  const spanX = (width - 1) * cellSize;
  const spanZ = (height - 1) * cellSize;
  out.worldX = (clamp01(u) - 0.5) * spanX;
  out.worldZ = (clamp01(v) - 0.5) * spanZ;
  return out;
}

/**
 * Bilinearly samples height, delta, water depth, moisture, snowpack, and local slope
 * from the terraforming grids at normalized (u, v) without any heap allocations.
 */
export function sampleTerraformingFieldAtUvInPlace(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState | null | undefined,
  moisture: LivingSoilMoistureState | null | undefined,
  snow: LivingSnowAccumulationState | null | undefined,
  u: number,
  v: number,
  out: TerraformingFieldSample,
  baselineHeight = PLANET_TERRAFORMING_BASELINE_HEIGHT,
): TerraformingFieldSample {
  const width = grid.width;
  const height = grid.height;
  if (width < 2 || height < 2 || grid.heights.length < width * height) {
    out.rawHeight = baselineHeight;
    out.heightDelta = 0;
    out.waterDepth = 0;
    out.moisture01 = 0;
    out.snowDepth01 = 0;
    out.slope = 0;
    return out;
  }

  const fx = clamp01(u) * (width - 1);
  const fz = clamp01(v) * (height - 1);
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const x1 = x0 + 1 < width ? x0 + 1 : width - 1;
  const z1 = z0 + 1 < height ? z0 + 1 : height - 1;
  const tx = fx - x0;
  const tz = fz - z0;
  const invTx = 1 - tx;
  const invTz = 1 - tz;

  const w00 = invTx * invTz;
  const w10 = tx * invTz;
  const w01 = invTx * tz;
  const w11 = tx * tz;

  const i00 = z0 * width + x0;
  const i10 = z0 * width + x1;
  const i01 = z1 * width + x0;
  const i11 = z1 * width + x1;

  const h00 = Number.isFinite(grid.heights[i00]) ? grid.heights[i00] : baselineHeight;
  const h10 = Number.isFinite(grid.heights[i10]) ? grid.heights[i10] : baselineHeight;
  const h01 = Number.isFinite(grid.heights[i01]) ? grid.heights[i01] : baselineHeight;
  const h11 = Number.isFinite(grid.heights[i11]) ? grid.heights[i11] : baselineHeight;

  const rawHeight = h00 * w00 + h10 * w10 + h01 * w01 + h11 * w11;
  const safeBase = Number.isFinite(baselineHeight)
    ? baselineHeight
    : PLANET_TERRAFORMING_BASELINE_HEIGHT;

  let waterDepth = 0;
  if (flow && flow.waterDepth.length >= width * height) {
    const wa00 = Number.isFinite(flow.waterDepth[i00]) ? flow.waterDepth[i00] : 0;
    const wa10 = Number.isFinite(flow.waterDepth[i10]) ? flow.waterDepth[i10] : 0;
    const wa01 = Number.isFinite(flow.waterDepth[i01]) ? flow.waterDepth[i01] : 0;
    const wa11 = Number.isFinite(flow.waterDepth[i11]) ? flow.waterDepth[i11] : 0;
    waterDepth = Math.max(0, wa00 * w00 + wa10 * w10 + wa01 * w01 + wa11 * w11);
  }

  let moisture01 = 0;
  if (moisture && moisture.moisture.length >= width * height) {
    const m00 = Number.isFinite(moisture.moisture[i00]) ? moisture.moisture[i00] : 0;
    const m10 = Number.isFinite(moisture.moisture[i10]) ? moisture.moisture[i10] : 0;
    const m01 = Number.isFinite(moisture.moisture[i01]) ? moisture.moisture[i01] : 0;
    const m11 = Number.isFinite(moisture.moisture[i11]) ? moisture.moisture[i11] : 0;
    moisture01 = clamp01(m00 * w00 + m10 * w10 + m01 * w01 + m11 * w11);
  }

  let snowDepth01 = 0;
  if (snow && snow.snowDepth.length >= width * height) {
    const s00 = Number.isFinite(snow.snowDepth[i00]) ? snow.snowDepth[i00] : 0;
    const s10 = Number.isFinite(snow.snowDepth[i10]) ? snow.snowDepth[i10] : 0;
    const s01 = Number.isFinite(snow.snowDepth[i01]) ? snow.snowDepth[i01] : 0;
    const s11 = Number.isFinite(snow.snowDepth[i11]) ? snow.snowDepth[i11] : 0;
    snowDepth01 = clamp01(s00 * w00 + s10 * w10 + s01 * w01 + s11 * w11);
  }

  const dhx = (h10 - h00) * invTz + (h11 - h01) * tz;
  const dhz = (h01 - h00) * invTx + (h11 - h10) * tx;
  const slope = Math.hypot(dhx, dhz);

  out.rawHeight = Number.isFinite(rawHeight) ? rawHeight : safeBase;
  out.heightDelta = Number.isFinite(rawHeight - safeBase) ? rawHeight - safeBase : 0;
  out.waterDepth = Number.isFinite(waterDepth) ? waterDepth : 0;
  out.moisture01 = Number.isFinite(moisture01) ? moisture01 : 0;
  out.snowDepth01 = Number.isFinite(snowDepth01) ? snowDepth01 : 0;
  out.slope = Number.isFinite(slope) ? slope : 0;
  return out;
}

const _offsetUvScratch: UvCoord2D = { u: 0.5, v: 0.5 };
const _offsetSampleScratch: TerraformingFieldSample = {
  rawHeight: PLANET_TERRAFORMING_BASELINE_HEIGHT,
  heightDelta: 0,
  waterDepth: 0,
  moisture01: 0,
  snowDepth01: 0,
  slope: 0,
};

/**
 * Clamps brush radius cleanly into the city-proportioned range.
 */
export function clampPlanetBrushRadius(radius: number): number {
  if (!Number.isFinite(radius)) return DEFAULT_PLANET_TERRAFORMING_BRUSH_RADIUS;
  return clampRange(
    Number(radius.toFixed(2)),
    MIN_PLANET_TERRAFORMING_BRUSH_RADIUS,
    MAX_PLANET_TERRAFORMING_BRUSH_RADIUS,
  );
}

/**
 * Increments or decrements the brush radius by a safe step.
 */
export function stepPlanetBrushRadius(currentRadius: number, direction: -1 | 1): number {
  const safeCurrent = clampPlanetBrushRadius(currentRadius);
  const step = direction < 0 ? -PLANET_TERRAFORMING_BRUSH_STEP : PLANET_TERRAFORMING_BRUSH_STEP;
  return clampPlanetBrushRadius(safeCurrent + step);
}

/**
 * Resolves which quick brush preset (کوچک / متوسط / بزرگ) best matches a given radius.
 */
export function resolveBrushSizePresetId(radius: number): PlanetBrushSizePresetId {
  const safe = clampPlanetBrushRadius(radius);
  if (safe <= 1.45) return 'small';
  if (safe >= 2.45) return 'large';
  return 'medium';
}

/**
 * Creates a sanitized, city-centered Living Terraforming Arena config for Planet3D surface mode.
 */
export function createPlanetSurfaceTerraformingArenaConfig(
  centerX: number,
  centerZ: number,
  overrides?: Partial<PlanetTerraformingArenaConfig>,
): PlanetTerraformingArenaConfig {
  const safeCenterX = Number.isFinite(centerX) ? centerX : 0;
  const safeCenterZ = Number.isFinite(centerZ) ? centerZ : 600;
  const arenaSpan =
    overrides && Number.isFinite(overrides.arenaSpan) && (overrides.arenaSpan as number) >= 60
      ? (overrides.arenaSpan as number)
      : PLANET_SURFACE_TERRAFORMING_ARENA_SPAN;
  const heightScale =
    overrides && Number.isFinite(overrides.heightScale) && (overrides.heightScale as number) > 0
      ? (overrides.heightScale as number)
      : PLANET_SURFACE_TERRAFORMING_HEIGHT_SCALE;
  const safeZoneCenterX =
    overrides && Number.isFinite(overrides.safeZoneCenterX)
      ? (overrides.safeZoneCenterX as number)
      : safeCenterX;
  const safeZoneCenterZ =
    overrides && Number.isFinite(overrides.safeZoneCenterZ)
      ? (overrides.safeZoneCenterZ as number)
      : safeCenterZ;
  const safeZoneInnerRadius =
    overrides && Number.isFinite(overrides.safeZoneInnerRadius) && (overrides.safeZoneInnerRadius as number) >= 0
      ? (overrides.safeZoneInnerRadius as number)
      : PLANET_CITY_SAFE_ZONE_INNER_RADIUS;
  const rawOuter =
    overrides && Number.isFinite(overrides.safeZoneOuterRadius) && (overrides.safeZoneOuterRadius as number) >= 0
      ? (overrides.safeZoneOuterRadius as number)
      : PLANET_CITY_SAFE_ZONE_OUTER_RADIUS;
  const safeZoneOuterRadius = Math.max(safeZoneInnerRadius, rawOuter);

  return {
    centerX: safeCenterX,
    centerZ: safeCenterZ,
    arenaSpan,
    heightScale,
    safeZoneCenterX,
    safeZoneCenterZ,
    safeZoneInnerRadius,
    safeZoneOuterRadius,
  };
}

/**
 * Computes the horizontal scale factor mapping simulation grid units -> Planet3D world XZ units.
 */
export function computeArenaHorizontalScale(
  grid: LivingTerrainGrid | null | undefined,
  arena: PlanetTerraformingArenaConfig,
): number {
  const width = grid && Number.isFinite(grid.width) && grid.width > 1 ? grid.width : PLANET_TERRAFORMING_GRID_SIZE;
  const cellSize =
    grid && Number.isFinite(grid.cellSize) && grid.cellSize > 0
      ? grid.cellSize
      : PLANET_TERRAFORMING_CELL_SIZE;
  const simSpan = (width - 1) * cellSize;
  if (simSpan <= 1e-4) return 1;
  return arena.arenaSpan / simSpan;
}

/**
 * Computes the exact WYSIWYG world-space radius of the 3D brush ring so the visual ring matches
 * the sculpted footprint on VastTerrain or Orbital Planet Sphere.
 */
export function computeBrushWorldRadius(
  brushRadius: number,
  grid: LivingTerrainGrid | null | undefined,
  mode: 'city' | 'planet',
  arena?: PlanetTerraformingArenaConfig | null,
): number {
  const safeRadius = clampPlanetBrushRadius(brushRadius);
  if (mode === 'planet') {
    return Math.max(12, safeRadius * 11.5);
  }
  if (arena) {
    const scaleXZ = computeArenaHorizontalScale(grid, arena);
    return Math.max(10, safeRadius * scaleXZ);
  }
  return Math.max(16, safeRadius * 18.0);
}

/**
 * Smooth safe-zone attenuation around the central citadel (0 inside core -> 1 outside safe zone)
 * so mountains never bury central buildings while outer structures sit cleanly on sculpted relief.
 */
export function computeCitySafeZoneMask(
  worldX: number,
  worldZ: number,
  arena: PlanetTerraformingArenaConfig | null | undefined,
): number {
  if (!arena || !Number.isFinite(worldX) || !Number.isFinite(worldZ)) return 1;
  if (arena.safeZoneOuterRadius <= 0) return 1;
  const dist = Math.hypot(worldX - arena.safeZoneCenterX, worldZ - arena.safeZoneCenterZ);
  if (dist <= arena.safeZoneInnerRadius) return 0;
  if (dist >= arena.safeZoneOuterRadius) return 1;
  return smoothstep(arena.safeZoneInnerRadius, arena.safeZoneOuterRadius, dist);
}

/**
 * Smooth outer edge fade mask for the regional terraforming arena (1 inside -> 0 at boundary)
 * so sculpted mountains merge seamlessly into VastTerrain without cliff seams.
 */
export function computeArenaEdgeFadeMask(
  worldX: number,
  worldZ: number,
  arena: PlanetTerraformingArenaConfig | null | undefined,
): number {
  if (!arena || !Number.isFinite(worldX) || !Number.isFinite(worldZ)) return 1;
  const halfSpan = arena.arenaSpan * 0.5;
  if (halfSpan <= 1e-4) return 0;
  const norm = Math.max(
    Math.abs(worldX - arena.centerX) / halfSpan,
    Math.abs(worldZ - arena.centerZ) / halfSpan,
  );
  if (norm >= 1) return 0;
  if (norm <= 0.84) return 1;
  return 1 - smoothstep(0.84, 1.0, norm);
}

/**
 * Projects a world (x, z) coordinate into normalized [0, 1] UV within the focused surface arena (Zero-GC).
 * Returns true if (worldX, worldZ) is inside the arena footprint.
 */
export function worldXZToArenaUvInPlace(
  worldX: number,
  worldZ: number,
  arena: PlanetTerraformingArenaConfig,
  out: UvCoord2D,
): boolean {
  const safeSpan = Number.isFinite(arena.arenaSpan) && arena.arenaSpan > 1 ? arena.arenaSpan : PLANET_SURFACE_TERRAFORMING_ARENA_SPAN;
  const half = safeSpan * 0.5;
  const dx = Number.isFinite(worldX) ? worldX - arena.centerX : 0;
  const dz = Number.isFinite(worldZ) ? worldZ - arena.centerZ : 0;
  const inside = Math.abs(dx) <= half && Math.abs(dz) <= half;
  out.u = clamp01((dx + half) / safeSpan);
  out.v = clamp01((dz + half) / safeSpan);
  return inside;
}

/**
 * Maps normalized [0, 1] UV back to world (x, z) inside the focused surface arena (Zero-GC).
 */
export function arenaUvToWorldXZInPlace(
  u: number,
  v: number,
  arena: PlanetTerraformingArenaConfig,
  out: WorldXZOut,
): WorldXZOut {
  const safeSpan = Number.isFinite(arena.arenaSpan) && arena.arenaSpan > 1 ? arena.arenaSpan : PLANET_SURFACE_TERRAFORMING_ARENA_SPAN;
  const half = safeSpan * 0.5;
  out.worldX = arena.centerX + clamp01(u) * safeSpan - half;
  out.worldZ = arena.centerZ + clamp01(v) * safeSpan - half;
  return out;
}

const _visualSyncUvScratch: UvCoord2D = { u: 0.5, v: 0.5 };
const _visualSyncXZScratch: WorldXZOut = { worldX: 0, worldZ: 0 };

/**
 * Synchronizes `runtime.visualGrid.heights` in-place to match `VastTerrain`'s exact real-world
 * elevation (base terrain hills + sculpted relief * edge/safeZone masks) relative to `arenaOriginY`.
 * Enables 100% flush mounting of all 50-phase 3D components on Planet3D (Zero-Allocation).
 */
export function syncVisualGridToVastTerrainInPlace(
  runtime: PlanetTerraformingRuntime,
  arena: PlanetTerraformingArenaConfig,
  getBaseGroundY: (worldX: number, worldZ: number) => number,
): number {
  const grid = runtime.grid;
  const visual = runtime.visualGrid;
  const width = grid.width;
  const height = grid.height;
  const safeHeightScale = Number.isFinite(arena.heightScale) && arena.heightScale > 0.1
    ? arena.heightScale
    : PLANET_SURFACE_TERRAFORMING_HEIGHT_SCALE;

  const rawOriginY = getBaseGroundY(arena.centerX, arena.centerZ);
  const originY = Number.isFinite(rawOriginY) ? rawOriginY : 0;
  runtime.arenaOriginY = originY;

  for (let gz = 0; gz < height; gz += 1) {
    const rowOffset = gz * width;
    for (let gx = 0; gx < width; gx += 1) {
      const idx = rowOffset + gx;
      gridCoordsToUvInPlace(gx, gz, width, height, _visualSyncUvScratch);
      arenaUvToWorldXZInPlace(
        _visualSyncUvScratch.u,
        _visualSyncUvScratch.v,
        arena,
        _visualSyncXZScratch,
      );
      const wx = _visualSyncXZScratch.worldX;
      const wz = _visualSyncXZScratch.worldZ;

      const rawBaseY = getBaseGroundY(wx, wz);
      const baseY = Number.isFinite(rawBaseY) ? rawBaseY : originY;

      const edgeMask = computeArenaEdgeFadeMask(wx, wz, arena);
      const safeMask = computeCitySafeZoneMask(wx, wz, arena);
      const simH = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : runtime.baselineHeight;
      const deltaSim = simH - runtime.baselineHeight;

      const worldSurfaceY = baseY + deltaSim * safeHeightScale * edgeMask * safeMask;
      const localSimY = (worldSurfaceY - originY) / safeHeightScale;
      visual.heights[idx] = Number.isFinite(localSimY) ? clampRange(localSimY, -24, 32) : 0;
    }
  }

  runtime.visualGridSyncedVersion = runtime.version;
  return originY;
}

/**
 * Computes the exact vertical offset applied to VastTerrain at (worldX, worldZ),
 * including the outer horizon edge taper (or regional arena feathering + city safe-zone mask)
 * so buildings, landmarks, citizens, and wildlife align accurately with the displaced terrain surface.
 */
export function samplePlanetTerrainHeightOffset(
  grid: LivingTerrainGrid | null | undefined,
  worldX: number,
  worldZ: number,
  worldSize = 2400,
  heightScale = DEFAULT_VAST_TERRAIN_HEIGHT_SCALE,
  baselineHeight = PLANET_TERRAFORMING_BASELINE_HEIGHT,
  arena?: PlanetTerraformingArenaConfig | null,
): number {
  if (!grid || !Number.isFinite(worldX) || !Number.isFinite(worldZ)) return 0;

  if (arena) {
    const inside = worldXZToArenaUvInPlace(worldX, worldZ, arena, _offsetUvScratch);
    if (!inside) return 0;
    const edgeMask = computeArenaEdgeFadeMask(worldX, worldZ, arena);
    if (edgeMask <= 1e-4) return 0;
    const safeMask = computeCitySafeZoneMask(worldX, worldZ, arena);
    if (safeMask <= 1e-4) return 0;

    sampleTerraformingFieldAtUvInPlace(
      grid,
      null,
      null,
      null,
      _offsetUvScratch.u,
      _offsetUvScratch.v,
      _offsetSampleScratch,
      baselineHeight,
    );
    const effectiveScale = Number.isFinite(arena.heightScale)
      ? arena.heightScale
      : PLANET_SURFACE_TERRAFORMING_HEIGHT_SCALE;
    const offset = _offsetSampleScratch.heightDelta * effectiveScale * edgeMask * safeMask;
    return Number.isFinite(offset) ? offset : 0;
  }

  const safeSize = Number.isFinite(worldSize) && worldSize > 1 ? worldSize : 2400;
  const safeScale = Number.isFinite(heightScale) ? heightScale : DEFAULT_VAST_TERRAIN_HEIGHT_SCALE;

  worldXZToGridUvInPlace(worldX, worldZ, safeSize, _offsetUvScratch);
  sampleTerraformingFieldAtUvInPlace(
    grid,
    null,
    null,
    null,
    _offsetUvScratch.u,
    _offsetUvScratch.v,
    _offsetSampleScratch,
    baselineHeight,
  );

  const edgeChebyshev = Math.max(Math.abs(worldX), Math.abs(worldZ));
  const edgeTaper = smoothstep(safeSize * 0.43, safeSize * 0.495, edgeChebyshev);
  const offset = _offsetSampleScratch.heightDelta * safeScale * (1 - edgeTaper);
  return Number.isFinite(offset) ? offset : 0;
}

/**
 * Computes the grounded Y coordinate for buildings, landmarks, and structures after terraforming.
 * Guarantees finite output and prevents sinking below terrain or floating in mid-air.
 */
export function computeBuildingFoundationElevation(
  baseTerrainY: number,
  terraformingOffset: number,
  minFloorY?: number,
): number {
  const safeBase = Number.isFinite(baseTerrainY) ? baseTerrainY : 0;
  const safeOffset = Number.isFinite(terraformingOffset) ? terraformingOffset : 0;
  const combined = safeBase + safeOffset;
  if (typeof minFloorY === 'number' && Number.isFinite(minFloorY)) {
    return Math.max(minFloorY, combined);
  }
  return combined;
}

/**
 * Captures immutable typed-array snapshots of a geometry's base positions and vertex colors
 * once upon geometry creation so live terraforming updates run 100% zero-allocation.
 */
export function captureGeometryBaselineSnapshot(
  geometry: THREE.BufferGeometry,
): GeometryBaselineSnapshot {
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const colorAttr = geometry.attributes.color as THREE.BufferAttribute | undefined;
  const vertexCount = posAttr ? posAttr.count : 0;

  const basePositions = new Float32Array(vertexCount * 3);
  const baseColors = new Float32Array(vertexCount * 3);

  if (posAttr && posAttr.array) {
    basePositions.set(posAttr.array as ArrayLike<number>);
  }
  if (colorAttr && colorAttr.array) {
    baseColors.set(colorAttr.array as ArrayLike<number>);
  } else {
    baseColors.fill(0.5);
  }

  return {
    basePositions,
    baseColors,
    vertexCount,
  };
}

// Pre-allocated biome target colors (linear RGB) for zero-allocation vertex blending
const GRASS_R = 0.16;
const GRASS_G = 0.56;
const GRASS_B = 0.22;

const ROCK_R = 0.42;
const ROCK_G = 0.41;
const ROCK_B = 0.39;

const SOIL_R = 0.34;
const SOIL_G = 0.31;
const SOIL_B = 0.27;

const WATER_R = 0.05;
const WATER_G = 0.58;
const WATER_B = 0.80;

const SNOW_R = 0.91;
const SNOW_G = 0.95;
const SNOW_B = 0.99;

const _geoUvScratch: UvCoord2D = { u: 0.5, v: 0.5 };
const _geoSampleScratch: TerraformingFieldSample = {
  rawHeight: PLANET_TERRAFORMING_BASELINE_HEIGHT,
  heightDelta: 0,
  waterDepth: 0,
  moisture01: 0,
  snowDepth01: 0,
  slope: 0,
};

function blendBiomeVertexColorInPlace(
  colors: Float32Array,
  idx3: number,
  baseR: number,
  baseG: number,
  baseB: number,
  sample: TerraformingFieldSample,
  snowBoost01: number,
): void {
  let r = baseR;
  let g = baseG;
  let b = baseB;

  // Dug basin / exposed damp earth (suppressed immediately when water is present so it never looks like red lava)
  if (sample.heightDelta < -0.15 && sample.waterDepth <= 0.02) {
    const digMix = clamp01((-sample.heightDelta - 0.15) / 1.8) * 0.52;
    r += (SOIL_R - r) * digMix;
    g += (SOIL_G - g) * digMix;
    b += (SOIL_B - b) * digMix;
  }

  // Raised highland rock/cliff tint
  if (sample.heightDelta > 0.6 || sample.slope > 0.45) {
    const heightRock = clamp01((sample.heightDelta - 0.6) / 4.2);
    const slopeRock = clamp01((sample.slope - 0.45) / 1.4);
    const rockMix = clamp01(Math.max(heightRock * 0.65, slopeRock * 0.72));
    r += (ROCK_R - r) * rockMix;
    g += (ROCK_G - g) * rockMix;
    b += (ROCK_B - b) * rockMix;
  }

  // Living soil moisture -> lush emerald grass
  if (sample.moisture01 > 0.05) {
    const grassMix = clamp01((sample.moisture01 - 0.05) * 0.95) * 0.72;
    r += (GRASS_R - r) * grassMix;
    g += (GRASS_G - g) * grassMix;
    b += (GRASS_B - b) * grassMix;
  }

  // Flowing water & springs -> vibrant turquoise channel/pool tint
  if (sample.waterDepth > 0.015) {
    const waterMix = clamp01((sample.waterDepth - 0.015) * 2.2) * 0.94;
    r += (WATER_R - r) * waterMix;
    g += (WATER_G - g) * waterMix;
    b += (WATER_B - b) * waterMix;
  }

  // Alpine peaks & winter snowpack
  const effectiveSnow = clamp01(
    sample.snowDepth01 +
      snowBoost01 * 0.35 +
      (sample.heightDelta > 4.2 ? (sample.heightDelta - 4.2) * 0.16 : 0),
  );
  if (effectiveSnow > 0.08 && sample.waterDepth < 0.25) {
    const snowMix = clamp01((effectiveSnow - 0.08) * 1.1) * 0.88;
    r += (SNOW_R - r) * snowMix;
    g += (SNOW_G - g) * snowMix;
    b += (SNOW_B - b) * snowMix;
  }

  colors[idx3] = Number.isFinite(r) ? clamp01(r) : baseR;
  colors[idx3 + 1] = Number.isFinite(g) ? clamp01(g) : baseG;
  colors[idx3 + 2] = Number.isFinite(b) ? clamp01(b) : baseB;
}

/**
 * Directly applies LivingTerraforming grid heights, water, moisture, and snowpack
 * onto the 3D orbital planet sphere geometry in-place (Zero-Allocation).
 */
export function applyTerraformingToOrbitalSphereGeometryInPlace(
  landGeo: THREE.BufferGeometry,
  baseline: GeometryBaselineSnapshot,
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState | null | undefined,
  moisture: LivingSoilMoistureState | null | undefined,
  snow: LivingSnowAccumulationState | null | undefined,
  options?: ApplyTerraformingGeometryOptions,
): number {
  const posAttr = landGeo.attributes.position as THREE.BufferAttribute | undefined;
  const colorAttr = landGeo.attributes.color as THREE.BufferAttribute | undefined;
  if (!posAttr || !colorAttr) return 0;

  const count = Math.min(posAttr.count, baseline.vertexCount);
  const posArr = posAttr.array as Float32Array;
  const colArr = colorAttr.array as Float32Array;
  const basePos = baseline.basePositions;
  const baseCol = baseline.baseColors;

  const baselineHeight = options?.baselineHeight ?? PLANET_TERRAFORMING_BASELINE_HEIGHT;
  const heightScale = options?.heightScale ?? DEFAULT_ORBITAL_SPHERE_HEIGHT_SCALE;
  const snowBoost01 = clamp01(options?.snowBoost01 ?? 0);

  for (let i = 0; i < count; i += 1) {
    const idx3 = i * 3;
    const bx = basePos[idx3];
    const by = basePos[idx3 + 1];
    const bz = basePos[idx3 + 2];
    const baseLen = Math.hypot(bx, by, bz);
    if (baseLen <= POLE_EPSILON) continue;

    const nx = bx / baseLen;
    const ny = by / baseLen;
    const nz = bz / baseLen;

    sphericalNormalToGridUvInPlace(nx, ny, nz, _geoUvScratch);
    sampleTerraformingFieldAtUvInPlace(
      grid,
      flow,
      moisture,
      snow,
      _geoUvScratch.u,
      _geoUvScratch.v,
      _geoSampleScratch,
      baselineHeight,
    );

    const disp = _geoSampleScratch.heightDelta * heightScale;
    const nextR = Math.max(10, baseLen + (Number.isFinite(disp) ? disp : 0));
    posArr[idx3] = nx * nextR;
    posArr[idx3 + 1] = ny * nextR;
    posArr[idx3 + 2] = nz * nextR;

    if (options?.isHellMode) {
      colArr[idx3] = baseCol[idx3];
      colArr[idx3 + 1] = baseCol[idx3 + 1];
      colArr[idx3 + 2] = baseCol[idx3 + 2];
    } else {
      blendBiomeVertexColorInPlace(
        colArr,
        idx3,
        baseCol[idx3],
        baseCol[idx3 + 1],
        baseCol[idx3 + 2],
        _geoSampleScratch,
        snowBoost01,
      );
    }
  }

  posAttr.needsUpdate = true;
  colorAttr.needsUpdate = true;
  landGeo.computeVertexNormals();
  landGeo.computeBoundingSphere();
  return count;
}

/**
 * Directly applies LivingTerraforming grid heights, water, moisture, and snowpack
 * onto the 2400x2400 VastTerrain geometry in-place (Zero-Allocation).
 */
export function applyTerraformingToVastTerrainGeometryInPlace(
  terrainGeo: THREE.BufferGeometry,
  baseline: GeometryBaselineSnapshot,
  worldSize: number,
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState | null | undefined,
  moisture: LivingSoilMoistureState | null | undefined,
  snow: LivingSnowAccumulationState | null | undefined,
  options?: ApplyTerraformingGeometryOptions,
): number {
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute | undefined;
  const colorAttr = terrainGeo.attributes.color as THREE.BufferAttribute | undefined;
  if (!posAttr || !colorAttr) return 0;

  const count = Math.min(posAttr.count, baseline.vertexCount);
  const posArr = posAttr.array as Float32Array;
  const colArr = colorAttr.array as Float32Array;
  const basePos = baseline.basePositions;
  const baseCol = baseline.baseColors;

  const safeSize = Number.isFinite(worldSize) && worldSize > 1 ? worldSize : 2400;
  const baselineHeight = options?.baselineHeight ?? PLANET_TERRAFORMING_BASELINE_HEIGHT;
  const arena = options?.arena ?? null;
  const heightScale = arena
    ? arena.heightScale
    : (options?.heightScale ?? DEFAULT_VAST_TERRAIN_HEIGHT_SCALE);
  const snowBoost01 = clamp01(options?.snowBoost01 ?? 0);

  for (let i = 0; i < count; i += 1) {
    const idx3 = i * 3;
    const vx = basePos[idx3];
    const baseY = basePos[idx3 + 1];
    const vz = basePos[idx3 + 2];

    if (options?.isHellMode) {
      posArr[idx3] = vx;
      posArr[idx3 + 1] = baseY;
      posArr[idx3 + 2] = vz;
      colArr[idx3] = baseCol[idx3];
      colArr[idx3 + 1] = baseCol[idx3 + 1];
      colArr[idx3 + 2] = baseCol[idx3 + 2];
      continue;
    }

    if (arena) {
      const inside = worldXZToArenaUvInPlace(vx, vz, arena, _geoUvScratch);
      if (!inside) {
        posArr[idx3] = vx;
        posArr[idx3 + 1] = baseY;
        posArr[idx3 + 2] = vz;
        colArr[idx3] = baseCol[idx3];
        colArr[idx3 + 1] = baseCol[idx3 + 1];
        colArr[idx3 + 2] = baseCol[idx3 + 2];
        continue;
      }

      const edgeMask = computeArenaEdgeFadeMask(vx, vz, arena);
      const safeMask = computeCitySafeZoneMask(vx, vz, arena);

      sampleTerraformingFieldAtUvInPlace(
        grid,
        flow,
        moisture,
        snow,
        _geoUvScratch.u,
        _geoUvScratch.v,
        _geoSampleScratch,
        baselineHeight,
      );

      const dispMask = edgeMask * safeMask;
      const deltaY = _geoSampleScratch.heightDelta * heightScale * dispMask;
      const nextY = baseY + (Number.isFinite(deltaY) ? deltaY : 0);

      posArr[idx3] = vx;
      posArr[idx3 + 1] = nextY;
      posArr[idx3 + 2] = vz;

      // Preserve central building plateau color blending smoothly while tinting sculpted relief & moisture richly
      _geoSampleScratch.heightDelta *= dispMask;
      blendBiomeVertexColorInPlace(
        colArr,
        idx3,
        baseCol[idx3],
        baseCol[idx3 + 1],
        baseCol[idx3 + 2],
        _geoSampleScratch,
        snowBoost01 * edgeMask,
      );
      continue;
    }

    worldXZToGridUvInPlace(vx, vz, safeSize, _geoUvScratch);
    sampleTerraformingFieldAtUvInPlace(
      grid,
      flow,
      moisture,
      snow,
      _geoUvScratch.u,
      _geoUvScratch.v,
      _geoSampleScratch,
      baselineHeight,
    );

    const edgeChebyshev = Math.max(Math.abs(vx), Math.abs(vz));
    const edgeTaper = smoothstep(safeSize * 0.43, safeSize * 0.495, edgeChebyshev);
    const deltaY = _geoSampleScratch.heightDelta * heightScale * (1 - edgeTaper);
    const nextY = baseY + (Number.isFinite(deltaY) ? deltaY : 0);

    posArr[idx3] = vx;
    posArr[idx3 + 1] = nextY;
    posArr[idx3 + 2] = vz;

    blendBiomeVertexColorInPlace(
      colArr,
      idx3,
      baseCol[idx3],
      baseCol[idx3 + 1],
      baseCol[idx3 + 2],
      _geoSampleScratch,
      snowBoost01 * (1 - edgeTaper),
    );
  }

  posAttr.needsUpdate = true;
  colorAttr.needsUpdate = true;
  terrainGeo.computeVertexNormals();
  terrainGeo.computeBoundingBox();
  terrainGeo.computeBoundingSphere();
  return count;
}

/**
 * Computes concise, finite climate percentages (greenery, water, snow, springs) from live terraforming grids.
 */
export interface ComputeLiveClimateExtra {
  readonly isVillageFlooded?: boolean;
  readonly floodSeverity?: FloodSeverity;
  readonly floodedVillageCells?: number;
  readonly maxVillageWaterDepth?: number;
  readonly floodWarningFa?: string | null;
  readonly floodHintFa?: string | null;
  readonly isDeepLavaWarning?: boolean;
  readonly lavaWarningFa?: string | null;
  readonly healthyWaterRewardActive?: boolean;
  readonly boatRewardCount?: number;
  readonly simurghRewardCount?: number;
  readonly waterRewardBadgeFa?: string | null;
  readonly floodRisk?: FluidHazardLevel;
  readonly magmaRisk?: FluidHazardLevel;
  readonly magmaVillageCells?: number;
  readonly maxVillageMagmaDepth?: number;
  readonly magmaWarningFa?: string | null;
  readonly magmaHintFa?: string | null;
  readonly coolingEventCount?: number;
  readonly totalBasaltCells?: number;
  readonly activeSteamCount?: number;
  readonly coolingNoteFa?: string | null;
}

export function computeLiveTerraformingClimateMetrics(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState | null | undefined,
  moisture: LivingSoilMoistureState | null | undefined,
  snow: LivingSnowAccumulationState | null | undefined,
  springsCount: number,
  baselineHeight = PLANET_TERRAFORMING_BASELINE_HEIGHT,
  extra?: ComputeLiveClimateExtra,
): LiveTerraformingClimateMetrics {
  const cellCount = grid.heights.length;
  if (cellCount <= 0) {
    return {
      greeneryPercent: 0,
      waterCoveragePercent: 0,
      snowCoveragePercent: 0,
      springCount: Math.max(0, Math.floor(Number.isFinite(springsCount) ? springsCount : 0)),
      peakDelta: 0,
      valleyDelta: 0,
      sculptedCellRatio: 0,
      hasUserEdits: false,
      ...(extra ?? {}),
    };
  }

  const safeBase = Number.isFinite(baselineHeight)
    ? baselineHeight
    : PLANET_TERRAFORMING_BASELINE_HEIGHT;

  let greenCells = 0;
  let waterCells = 0;
  let snowCells = 0;
  let sculptedCells = 0;
  let peakDelta = 0;
  let valleyDelta = 0;

  for (let i = 0; i < cellCount; i += 1) {
    const h = Number.isFinite(grid.heights[i]) ? grid.heights[i] : safeBase;
    const delta = h - safeBase;
    if (delta > peakDelta) peakDelta = delta;
    if (delta < valleyDelta) valleyDelta = delta;
    if (Math.abs(delta) > 0.08) sculptedCells += 1;

    const w =
      flow && i < flow.waterDepth.length && Number.isFinite(flow.waterDepth[i])
        ? flow.waterDepth[i]
        : 0;
    const m =
      moisture && i < moisture.moisture.length && Number.isFinite(moisture.moisture[i])
        ? moisture.moisture[i]
        : 0;
    const s =
      snow && i < snow.snowDepth.length && Number.isFinite(snow.snowDepth[i])
        ? snow.snowDepth[i]
        : 0;

    if (w > 0.04) waterCells += 1;
    if (m > 0.16 && w < 0.35) greenCells += 1;
    if (s > 0.12 || delta > 4.4) snowCells += 1;
  }

  const safeSprings = Math.max(0, Math.floor(Number.isFinite(springsCount) ? springsCount : 0));
  const sculptedCellRatio = clamp01(sculptedCells / cellCount);
  const hasUserEdits = sculptedCells > 0 || safeSprings > 0 || waterCells > 0;

  return {
    greeneryPercent: Math.round(clamp01(greenCells / cellCount) * 100),
    waterCoveragePercent: Math.round(clamp01(waterCells / cellCount) * 100),
    snowCoveragePercent: Math.round(clamp01(snowCells / cellCount) * 100),
    springCount: safeSprings,
    peakDelta: Number(peakDelta.toFixed(2)),
    valleyDelta: Number(valleyDelta.toFixed(2)),
    sculptedCellRatio: Number(sculptedCellRatio.toFixed(3)),
    hasUserEdits,
    ...(extra ?? {}),
  };
}

/**
 * Pure structural equality check for LiveTerraformingClimateMetrics to prevent redundant React re-renders.
 */
export function areLiveTerraformingClimateMetricsEqual(
  a: LiveTerraformingClimateMetrics | null | undefined,
  b: LiveTerraformingClimateMetrics | null | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.greeneryPercent === b.greeneryPercent &&
    a.waterCoveragePercent === b.waterCoveragePercent &&
    a.snowCoveragePercent === b.snowCoveragePercent &&
    a.springCount === b.springCount &&
    a.peakDelta === b.peakDelta &&
    a.valleyDelta === b.valleyDelta &&
    a.sculptedCellRatio === b.sculptedCellRatio &&
    a.hasUserEdits === b.hasUserEdits &&
    Boolean(a.isVillageFlooded) === Boolean(b.isVillageFlooded) &&
    (a.floodSeverity ?? 'none') === (b.floodSeverity ?? 'none') &&
    Boolean(a.isDeepLavaWarning) === Boolean(b.isDeepLavaWarning) &&
    Boolean(a.healthyWaterRewardActive) === Boolean(b.healthyWaterRewardActive) &&
    (a.boatRewardCount ?? 0) === (b.boatRewardCount ?? 0) &&
    (a.simurghRewardCount ?? 0) === (b.simurghRewardCount ?? 0) &&
    (a.floodRisk ?? 'none') === (b.floodRisk ?? 'none') &&
    (a.magmaRisk ?? 'none') === (b.magmaRisk ?? 'none') &&
    (a.coolingEventCount ?? 0) === (b.coolingEventCount ?? 0) &&
    (a.totalBasaltCells ?? 0) === (b.totalBasaltCells ?? 0) &&
    (a.activeSteamCount ?? 0) === (b.activeSteamCount ?? 0)
  );
}

/**
 * Merges live terraforming climate metrics into Planet3DBiomeState without losing base biome identity.
 */
export function applyTerraformingMetricsToBiomeState<T extends PlanetBiomeStateMergeTarget>(
  baseState: T,
  metrics: LiveTerraformingClimateMetrics | null | undefined,
): T {
  if (!metrics || baseState.isHellModeActive) {
    return baseState;
  }
  if (!metrics.hasUserEdits) {
    return {
      ...baseState,
      terraformingClimate: metrics,
    };
  }

  const forestBoost = Math.round(metrics.greeneryPercent * 0.45);
  const waterBoost = Math.round(metrics.waterCoveragePercent * 0.4 + metrics.springCount * 2);

  return {
    ...baseState,
    forestCoveragePercent: Math.min(100, Math.max(0, baseState.forestCoveragePercent + forestBoost)),
    oceanCoveragePercent: Math.min(100, Math.max(0, baseState.oceanCoveragePercent + waterBoost)),
    terraformingClimate: metrics,
  };
}

/**
 * Creates the full inline terraforming simulation runtime bound to Planet3D.
 */
export function createPlanetTerraformingRuntime(
  initialSaveData?: LivingTerraformingSaveData | null,
): PlanetTerraformingRuntime {
  const width =
    initialSaveData && Number.isFinite(initialSaveData.gridWidth) && initialSaveData.gridWidth >= 4
      ? Math.floor(initialSaveData.gridWidth)
      : PLANET_TERRAFORMING_GRID_SIZE;
  const height =
    initialSaveData && Number.isFinite(initialSaveData.gridHeight) && initialSaveData.gridHeight >= 4
      ? Math.floor(initialSaveData.gridHeight)
      : PLANET_TERRAFORMING_GRID_SIZE;
  const cellSize =
    initialSaveData && Number.isFinite(initialSaveData.cellSize) && initialSaveData.cellSize > 0
      ? initialSaveData.cellSize
      : PLANET_TERRAFORMING_CELL_SIZE;

  const grid = createLivingTerrainGrid({
    width,
    height,
    cellSize,
    minHeight: PLANET_TERRAFORMING_MIN_HEIGHT,
    maxHeight: PLANET_TERRAFORMING_MAX_HEIGHT,
    initialHeight: PLANET_TERRAFORMING_BASELINE_HEIGHT,
  });
  const visualGrid = createLivingTerrainGrid({
    width,
    height,
    cellSize,
    minHeight: -24,
    maxHeight: 32,
    initialHeight: 0,
  });
  const flow = createLivingWaterFlowState(grid);
  const waterSurface = createLivingWaterSurfaceState(grid);
  const moisture = createLivingSoilMoistureState(grid);
  const forest = createLivingForestGroveState(grid);
  const fauna = createLivingBiomeFaunaState(grid);
  const atmosphere = createLivingAtmosphereState(grid, 'amber_sunset');
  const snow = createLivingSnowAccumulationState(grid, { seedAlpineCaps: false });
  const dayNight = createLivingDayNightPaletteState(
    initialSaveData?.dayNight?.stageId ?? 'pink_orange_sunset',
  );
  applyDayNightPaletteToAtmosphere(atmosphere, dayNight.palette, 1);
  const placementState = createLivingSpringPlacementState(grid);
  const valleyMistGlow = createLivingValleyMistAndGlowState(grid, { presetId: 'gentle_valley' });
  const adaptiveQuality = createAdaptiveMobileQualityState({ mode: 'auto' });

  const runtime: PlanetTerraformingRuntime = {
    grid,
    visualGrid,
    flow,
    waterSurface,
    moisture,
    forest,
    fauna,
    valleyMistGlow,
    atmosphere,
    snow,
    dayNight,
    placementState,
    adaptiveQuality,
    audioObserverState: createTerraformingAudioObserverState(),
    audioObserverOut: createTerraformingAudioObserverOutput(),
    ambientAudioState: createTerraformingAmbientAudioState(),
    ambientAudioOut: createTerraformingAmbientAudioOutput(),
    ambientSyncOut: createTerraformingAmbientSyncResult(),
    zenCameraState: createTerraformingZenCameraState(),
    zenCameraOut: createTerraformingZenCameraStepOutput(),
    baselineHeight: PLANET_TERRAFORMING_BASELINE_HEIGHT,
    scratchUv: { u: 0.5, v: 0.5 },
    scratchSimXZ: { worldX: 0, worldZ: 0 },
    scratchField: {
      rawHeight: PLANET_TERRAFORMING_BASELINE_HEIGHT,
      heightDelta: 0,
      waterDepth: 0,
      moisture01: 0,
      snowDepth01: 0,
      slope: 0,
    },
    scratchNormal: { x: 0, y: 1, z: 0 },
    scratchAtmosphereOpts: {
      prefersReducedMotion: false,
      moisture,
    },
    scratchForestOpts: {
      prefersReducedMotion: false,
    },
    scratchFaunaOpts: {
      prefersReducedMotion: false,
    },
    scratchValleyMistOpts: {
      flow,
      moisture,
      atmosphere,
      dayNight,
      placementState,
      applyToAtmosphereFog: false,
      prefersReducedMotion: false,
    },
    arenaOriginY: 0,
    visualGridSyncedVersion: -1,
    geometryDirty: false,
    lightingOverrideActive: false,
    hasUserEdits: false,
    version: 0,
    simAccumulatorSec: 0,
    disposed: false,
  };

  if (initialSaveData) {
    syncPlanetTerraformingRuntimeFromSave(runtime, initialSaveData);
  }

  return runtime;
}

/**
 * Restores a persisted LivingTerraformingSaveData snapshot into an existing PlanetTerraformingRuntime.
 */
export function syncPlanetTerraformingRuntimeFromSave(
  runtime: PlanetTerraformingRuntime,
  saveData: LivingTerraformingSaveData | null | undefined,
): boolean {
  if (!runtime || runtime.disposed) return false;

  if (!saveData) {
    runtime.grid.heights.fill(runtime.baselineHeight);
    runtime.visualGrid.heights.fill(0);
    runtime.flow.waterDepth.fill(0);
    runtime.flow.nextWaterDepth.fill(0);
    runtime.flow.sourceMask.fill(0);
    runtime.flow.sourceRate.fill(0);
    runtime.moisture.moisture.fill(0);
    runtime.snow.snowDepth.fill(0);
    runtime.forest.activeCount = 0;
    runtime.forest.canopyMaturity.fill(0);
    runtime.forest.growthProgress.fill(0);
    runtime.forest.growthVelocity.fill(0);
    runtime.fauna.activeCount = 0;
    runtime.placementState.springs.length = 0;
    runtime.hasUserEdits = false;
    runtime.geometryDirty = true;
    runtime.visualGridSyncedVersion = -1;
    runtime.version += 1;
    return true;
  }

  const hasSavedHeights = Array.isArray(saveData.heights) && saveData.heights.length > 0;
  const hasSavedSprings = Array.isArray(saveData.springs) && saveData.springs.length > 0;

  if (hasSavedHeights) {
    applyLivingTerraformingSaveToWorld({
      saveData,
      grid: runtime.grid,
      flow: runtime.flow,
    });
  } else {
    runtime.grid.heights.fill(runtime.baselineHeight);
    runtime.flow.waterDepth.fill(0);
    runtime.flow.nextWaterDepth.fill(0);
    runtime.flow.sourceMask.fill(0);
    runtime.flow.sourceRate.fill(0);
  }

  runtime.placementState.springs.length = 0;
  runtime.placementState.nextId = 1;
  if (hasSavedSprings) {
    for (let i = 0; i < saveData.springs.length; i += 1) {
      const rec = saveData.springs[i];
      const sx = Math.floor(rec.x);
      const sz = Math.floor(rec.z);
      if (sx >= 0 && sx < runtime.grid.width && sz >= 0 && sz < runtime.grid.height) {
        const rate = Number.isFinite(rec.waterRate) && rec.waterRate > 0 ? rec.waterRate : 0.36;
        runtime.placementState.springs.push({
          id: runtime.placementState.nextId++,
          x: sx,
          z: sz,
          waterRate: rate,
        });
        setLivingWaterSource(runtime.flow, sx, sz, rate);
      }
    }
  }

  if (saveData.dayNight) {
    if (saveData.dayNight.stageId) {
      setDayNightStage(runtime.dayNight, saveData.dayNight.stageId);
    }
    if (typeof saveData.dayNight.hour === 'number' && Number.isFinite(saveData.dayNight.hour)) {
      setDayNightTargetHour(runtime.dayNight, saveData.dayNight.hour, {
        immediate: true,
        snowStormOverride01: saveData.dayNight.isSnowyNight ? 1 : 0,
      });
    }
    setDayNightAutoCycle(runtime.dayNight, Boolean(saveData.dayNight.autoCycle));
    runtime.dayNight.snowStormOverride01 = saveData.dayNight.isSnowyNight ? 1 : 0;
    stepLivingDayNightPalette(runtime.grid, runtime.dayNight, 0.016);
    applyDayNightPaletteToAtmosphere(runtime.atmosphere, runtime.dayNight.palette, 1);
  }

  // Prime water flow & moisture for saved springs so loaded planets immediately show lush greenery & streams
  if (hasSavedSprings) {
    for (let step = 0; step < 12; step += 1) {
      stepLivingWaterFlow(runtime.grid, runtime.flow, 0.08);
      stepLivingSoilMoisture(runtime.grid, runtime.flow, runtime.moisture, 0.08);
    }
  }
  if (saveData.dayNight?.isSnowyNight) {
    applySnowfallBurst(runtime.grid, runtime.snow, 0.36, runtime.flow);
  }

  runtime.hasUserEdits = hasSavedHeights || hasSavedSprings;
  runtime.geometryDirty = true;
  runtime.visualGridSyncedVersion = -1;
  runtime.version += 1;
  return true;
}

/**
 * Applies a direct surface sculpt stroke (raise / dig / spring) at normalized (u, v) on Planet3D.
 */
export function applyPlanetSurfaceSculptAtUv(
  runtime: PlanetTerraformingRuntime,
  tool: SculptToolId,
  u: number,
  v: number,
  brushRadius: number,
  brushStrength: number,
  dtSec: number,
): PlanetSurfaceSculptResult {
  const safeU = clamp01(u);
  const safeV = clamp01(v);
  const safeRadius = clampRange(brushRadius, 0.8, 7.5);
  const safeStrength = clampRange(brushStrength, 0.25, 3.2);
  const safeDt = clampRange(dtSec, 0.016, 0.25);

  uvToSimWorldXZInPlace(safeU, safeV, runtime.grid, runtime.scratchSimXZ);
  const simX = runtime.scratchSimXZ.worldX;
  const simZ = runtime.scratchSimXZ.worldZ;

  let modified = false;
  let springPlanted = false;
  let affectedCells = 0;

  if (tool === 'raise') {
    const res = applyRaiseMountainBrush({
      grid: runtime.grid,
      worldX: simX,
      worldZ: simZ,
      radiusWorld: safeRadius,
      strength: safeStrength * 2.4,
      deltaSec: safeDt,
    });
    modified = res.affectedCellCount > 0;
    affectedCells = res.affectedCellCount;
  } else if (tool === 'dig') {
    const res = applyDigChannelBrush({
      grid: runtime.grid,
      worldX: simX,
      worldZ: simZ,
      radiusWorld: safeRadius,
      strength: safeStrength * 2.2,
      deltaSec: safeDt,
    });
    modified = res.affectedCellCount > 0;
    affectedCells = res.affectedCellCount;
  } else if (tool === 'spring') {
    // Gently raise a crisp springhead mound if flat so turquoise streams & cascades immediately flow downhill
    applyRaiseMountainBrush({
      grid: runtime.grid,
      worldX: simX,
      worldZ: simZ,
      radiusWorld: Math.max(1.5, safeRadius * 0.85),
      strength: 2.1,
      deltaSec: 0.14,
    });
    const res = plantLivingSpring(
      runtime.grid,
      runtime.flow,
      runtime.placementState,
      simX,
      simZ,
      {
        waterRate: 0.48,
        minimumElevation: runtime.baselineHeight + 0.05,
        minimumRise: 0.02,
      },
    );
    springPlanted = res.ok;
    modified = res.ok;
    affectedCells = res.ok ? 5 : 0;
    if (res.ok) {
      // Prime 3 immediate micro-ticks so turquoise pool & waterfall stream appear right on tap
      for (let i = 0; i < 3; i += 1) {
        stepLivingWaterFlow(runtime.grid, runtime.flow, 0.075);
        stepLivingSoilMoisture(runtime.grid, runtime.flow, runtime.moisture, 0.075);
      }
    }
  }

  if (modified) {
    runtime.hasUserEdits = true;
    runtime.geometryDirty = true;
    runtime.version += 1;
  }

  return {
    modified,
    springPlanted,
    affectedCells,
    u: safeU,
    v: safeV,
    simWorldX: simX,
    simWorldZ: simZ,
  };
}

/**
 * Advances live hydrology, moisture, forest grove, fauna, valley mist/glow, snowpack, atmosphere,
 * and 24h day/night palette in-place (100% Zero-Allocation).
 * Returns true if terrain vertex colors/heights should be re-synced.
 */
export function stepPlanetTerraformingRuntimeInPlace(
  runtime: PlanetTerraformingRuntime,
  dtSec: number,
  options: {
    readonly isTerraformingActive: boolean;
    readonly simStepIntervalSec: number;
    readonly prefersReducedMotion?: boolean;
    readonly useVisualGridForVisualEngines?: boolean;
  },
): boolean {
  if (runtime.disposed) return false;
  const dt = clampRange(dtSec, 0, 0.1);
  const reduced = options.prefersReducedMotion === true;
  const visualTargetGrid =
    options.useVisualGridForVisualEngines === true ? runtime.visualGrid : runtime.grid;

  if (options.isTerraformingActive || runtime.lightingOverrideActive) {
    stepLivingDayNightPalette(runtime.grid, runtime.dayNight, dt);
    applyDayNightPaletteToAtmosphere(runtime.atmosphere, runtime.dayNight.palette, 1);
    runtime.scratchAtmosphereOpts.prefersReducedMotion = reduced;
    runtime.scratchAtmosphereOpts.moisture = runtime.moisture;
    stepLivingAtmosphere(
      visualTargetGrid,
      runtime.atmosphere,
      dt,
      runtime.scratchAtmosphereOpts as StepLivingAtmosphereOptions,
    );
  }

  const hasActiveEcosystem =
    runtime.placementState.springs.length > 0 ||
    runtime.hasUserEdits ||
    runtime.dayNight.palette.snowFactor01 > 0.1;

  // Step continuous lightweight visual agents (fauna, valley mist/glow) at frame rate when active
  if (hasActiveEcosystem || options.isTerraformingActive) {
    runtime.scratchFaunaOpts.prefersReducedMotion = reduced;
    stepLivingBiomeFauna(
      visualTargetGrid,
      runtime.flow,
      runtime.moisture,
      runtime.forest,
      runtime.fauna,
      dt,
      runtime.scratchFaunaOpts as StepLivingBiomeFaunaOptions,
    );

    runtime.scratchValleyMistOpts.flow = runtime.flow;
    runtime.scratchValleyMistOpts.moisture = runtime.moisture;
    runtime.scratchValleyMistOpts.atmosphere = runtime.atmosphere;
    runtime.scratchValleyMistOpts.dayNight = runtime.dayNight;
    runtime.scratchValleyMistOpts.placementState = runtime.placementState;
    runtime.scratchValleyMistOpts.applyToAtmosphereFog = false;
    runtime.scratchValleyMistOpts.prefersReducedMotion = reduced;
    stepLivingValleyMistAndGlow(
      visualTargetGrid,
      runtime.valleyMistGlow,
      dt,
      runtime.scratchValleyMistOpts as StepLivingValleyMistAndGlowOptions,
    );
  }

  if (!hasActiveEcosystem) {
    return runtime.geometryDirty;
  }

  runtime.simAccumulatorSec += dt;
  const interval = clampRange(options.simStepIntervalSec, 0.033, 0.5);
  if (runtime.simAccumulatorSec < interval) {
    return runtime.geometryDirty;
  }

  const stepDt = Math.min(0.12, runtime.simAccumulatorSec);
  runtime.simAccumulatorSec = 0;

  stepLivingWaterFlow(runtime.grid, runtime.flow, stepDt);
  stepLivingSoilMoisture(runtime.grid, runtime.flow, runtime.moisture, stepDt);
  runtime.scratchForestOpts.prefersReducedMotion = reduced;
  stepLivingForestGrove(
    visualTargetGrid,
    runtime.flow,
    runtime.moisture,
    runtime.forest,
    stepDt,
    runtime.scratchForestOpts as StepLivingForestGroveOptions,
  );
  stepLivingSnowAccumulation(runtime.grid, runtime.atmosphere, runtime.snow, stepDt, {
    flow: runtime.flow,
    moisture: runtime.moisture,
  });

  if (runtime.placementState.springs.length > 0 || runtime.dayNight.palette.snowFactor01 > 0.1) {
    runtime.geometryDirty = true;
  }

  return runtime.geometryDirty;
}

/**
 * Triggers a snowfall or thaw burst directly on the runtime snowpack.
 */
export function setPlanetTerraformingSnowyNightInPlace(
  runtime: PlanetTerraformingRuntime,
  enabled: boolean,
): void {
  if (runtime.disposed) return;
  runtime.dayNight.snowStormOverride01 = enabled ? 1 : 0;
  runtime.lightingOverrideActive = true;
  if (enabled) {
    setDayNightStage(runtime.dayNight, 'deep_night');
    stepLivingDayNightPalette(runtime.grid, runtime.dayNight, 0.016);
    applyDayNightPaletteToAtmosphere(runtime.atmosphere, runtime.dayNight.palette, 1);
    applySnowfallBurst(runtime.grid, runtime.snow, 0.42, runtime.flow);
  } else {
    triggerWarmThawBurst(runtime.snow, 0.35, {
      moisture: runtime.moisture,
      flow: runtime.flow,
    });
  }
  runtime.geometryDirty = true;
  runtime.version += 1;
}

/**
 * Applies a 24h day/night stage on the runtime and activates lighting sync.
 */
export function setPlanetTerraformingDayNightStageInPlace(
  runtime: PlanetTerraformingRuntime,
  stageId: DayNightStageId,
): void {
  if (runtime.disposed) return;
  setDayNightStage(runtime.dayNight, stageId);
  runtime.dayNight.snowStormOverride01 = stageId === 'deep_night' ? 0.65 : 0;
  runtime.lightingOverrideActive = true;
  stepLivingDayNightPalette(runtime.grid, runtime.dayNight, 0.016);
  applyDayNightPaletteToAtmosphere(runtime.atmosphere, runtime.dayNight.palette, 1);
  if (stageId === 'deep_night') {
    applySnowfallBurst(runtime.grid, runtime.snow, 0.28, runtime.flow);
    runtime.geometryDirty = true;
  }
}

/**
 * Serializes the live runtime back into schemaVersion: 2 LivingTerraformingSaveData.
 */
export function serializePlanetTerraformingRuntime(
  runtime: PlanetTerraformingRuntime,
  planetId: string,
): LivingTerraformingSaveData {
  return serializeLivingTerraformingState({
    planetId,
    grid: runtime.grid,
    springs: runtime.placementState.springs,
    dayNight: runtime.dayNight,
  });
}

/**
 * Deterministically disposes all sub-engines inside PlanetTerraformingRuntime.
 */
export function disposePlanetTerraformingRuntime(runtime: PlanetTerraformingRuntime): void {
  if (!runtime || runtime.disposed) return;
  runtime.disposed = true;
  disposeLivingWaterSurfaceState(runtime.waterSurface);
  disposeLivingSoilMoistureState(runtime.moisture);
  disposeLivingForestGroveState(runtime.forest);
  disposeLivingBiomeFaunaState(runtime.fauna);
  disposeLivingValleyMistAndGlowState(runtime.valleyMistGlow);
  disposeLivingAtmosphereState(runtime.atmosphere);
  disposeLivingSnowAccumulationState(runtime.snow);
  disposeLivingDayNightPaletteState(runtime.dayNight);
  disposeAdaptiveMobileQualityState(runtime.adaptiveQuality);
  runtime.placementState.springs.length = 0;
}
