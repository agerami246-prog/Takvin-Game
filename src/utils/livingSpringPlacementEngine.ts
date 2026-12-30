import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import { worldToGridCoords } from './livingTerrainMeshEngine';
import {
  LivingWaterFlowState,
  clearLivingWaterSource,
  setLivingWaterSource,
} from './livingWaterFlowEngine';

export const LIVING_SPRING_SCHEMA_VERSION = 2 as const;
export const DEFAULT_LIVING_SPRING_WATER_RATE = 1.5;
export const DEFAULT_LIVING_SPRING_MIN_ELEVATION = 1;
export const DEFAULT_LIVING_SPRING_MIN_RISE = 0.25;
export const DEFAULT_MAX_LIVING_SPRINGS = 24;

export interface LivingSpring {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  waterRate: number;
}

export interface LivingSpringPlacementState {
  readonly schemaVersion: 2;
  readonly width: number;
  readonly height: number;
  readonly maxSprings: number;
  springs: LivingSpring[];
  nextId: number;
}

export interface PlantLivingSpringOptions {
  waterRate?: number;
  minimumElevation?: number;
  minimumRise?: number;
}

export type LivingSpringPlacementFailure =
  | 'invalid-grid'
  | 'outside-grid'
  | 'not-elevated'
  | 'already-planted'
  | 'capacity-reached'
  | 'invalid-water-rate';

export interface LivingSpringPlacementResult {
  ok: boolean;
  spring?: LivingSpring;
  reason?: LivingSpringPlacementFailure;
}

export function createLivingSpringPlacementState(
  grid: LivingTerrainGrid,
  maxSprings = DEFAULT_MAX_LIVING_SPRINGS,
): LivingSpringPlacementState {
  const safeMax = Number.isFinite(maxSprings) ? Math.max(1, Math.trunc(maxSprings)) : DEFAULT_MAX_LIVING_SPRINGS;
  return {
    schemaVersion: LIVING_SPRING_SCHEMA_VERSION,
    width: grid?.width ?? 0,
    height: grid?.height ?? 0,
    maxSprings: safeMax,
    springs: [],
    nextId: 1,
  };
}

function isCompatibleGrid(grid: LivingTerrainGrid, flow: LivingWaterFlowState, state: LivingSpringPlacementState): boolean {
  return Boolean(
    grid && flow && state &&
    grid.width === flow.width && grid.height === flow.height &&
    grid.width === state.width && grid.height === state.height &&
    grid.heights && grid.heights.length >= grid.width * grid.height,
  );
}

function isElevatedCell(
  grid: LivingTerrainGrid,
  x: number,
  z: number,
  minimumElevation: number,
  minimumRise: number,
): boolean {
  const index = z * grid.width + x;
  const elevation = grid.heights[index];
  if (!Number.isFinite(elevation) || elevation < minimumElevation) return false;

  let hasLowerNeighbor = false;
  if (x > 0 && elevation - grid.heights[index - 1] >= minimumRise) hasLowerNeighbor = true;
  if (x + 1 < grid.width && elevation - grid.heights[index + 1] >= minimumRise) hasLowerNeighbor = true;
  if (z > 0 && elevation - grid.heights[index - grid.width] >= minimumRise) hasLowerNeighbor = true;
  if (z + 1 < grid.height && elevation - grid.heights[index + grid.width] >= minimumRise) hasLowerNeighbor = true;
  return hasLowerNeighbor;
}

export function plantLivingSpring(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  state: LivingSpringPlacementState,
  worldX: number,
  worldZ: number,
  options: PlantLivingSpringOptions = {},
): LivingSpringPlacementResult {
  if (!isCompatibleGrid(grid, flow, state)) return { ok: false, reason: 'invalid-grid' };

  const cell = worldToGridCoords(grid, worldX, worldZ);
  if (!cell.inBounds) return { ok: false, reason: 'outside-grid' };

  const minimumElevation = Number.isFinite(options.minimumElevation)
    ? options.minimumElevation as number
    : DEFAULT_LIVING_SPRING_MIN_ELEVATION;
  const minimumRise = Number.isFinite(options.minimumRise) && (options.minimumRise as number) >= 0
    ? options.minimumRise as number
    : DEFAULT_LIVING_SPRING_MIN_RISE;
  const waterRate = options.waterRate ?? DEFAULT_LIVING_SPRING_WATER_RATE;
  if (!Number.isFinite(waterRate) || waterRate < 0) return { ok: false, reason: 'invalid-water-rate' };
  if (!isElevatedCell(grid, cell.x, cell.z, minimumElevation, minimumRise)) {
    return { ok: false, reason: 'not-elevated' };
  }
  if (state.springs.some((spring) => spring.x === cell.x && spring.z === cell.z)) {
    return { ok: false, reason: 'already-planted' };
  }
  if (state.springs.length >= state.maxSprings) return { ok: false, reason: 'capacity-reached' };
  if (!setLivingWaterSource(flow, cell.x, cell.z, waterRate)) {
    return { ok: false, reason: 'invalid-grid' };
  }

  const spring: LivingSpring = {
    id: state.nextId,
    x: cell.x,
    z: cell.z,
    waterRate: Math.min(waterRate, 1000),
  };
  state.nextId += 1;
  state.springs.push(spring);
  return { ok: true, spring };
}

export function removeLivingSpring(
  flow: LivingWaterFlowState,
  state: LivingSpringPlacementState,
  springId: number,
): boolean {
  if (!flow || !state || !Number.isInteger(springId)) return false;
  const index = state.springs.findIndex((spring) => spring.id === springId);
  if (index < 0) return false;
  const [spring] = state.springs.splice(index, 1);
  clearLivingWaterSource(flow, spring.x, spring.z);
  return true;
}