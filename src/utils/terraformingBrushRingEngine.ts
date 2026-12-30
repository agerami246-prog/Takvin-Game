import {
  DEFAULT_TERRAIN_CELL_SIZE,
  LivingTerrainGrid,
} from './livingTerrainGridEngine';
import { worldToGridCoords } from './livingTerrainMeshEngine';

export const TERRAFORMING_BRUSH_RING_SCHEMA_VERSION = 2 as const;

export interface BrushRingVisualState {
  visible: boolean;
  worldX: number;
  worldY: number;
  worldZ: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  radius: number;
  primaryHex: string;
  haloHex: string;
}

export interface BrushRingPulseSample {
  scaleMultiplier: number;
  primaryOpacity: number;
  haloOpacity: number;
  yHoverOffset: number;
}

export interface ResolveBrushRingTransformParams {
  grid: LivingTerrainGrid;
  worldX: number;
  worldZ: number;
  radius?: number;
  elapsedSec?: number;
  isActivePress?: boolean;
  primaryHex?: string;
  haloHex?: string;
}

export const DEFAULT_BRUSH_RING_COLORS = {
  primaryHex: '#FBBF24',
  haloHex: '#38BDF8',
} as const;

export const DEFAULT_BRUSH_RING_RADIUS = 2.5;
export const MIN_BRUSH_RING_RADIUS = 0.25;
export const MAX_BRUSH_RING_RADIUS = 24;

function clampFinite(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function resolveSafeCellSize(grid?: LivingTerrainGrid | null): number {
  const raw = grid?.cellSize;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0
    ? raw
    : DEFAULT_TERRAIN_CELL_SIZE;
}

function isValidGrid(grid?: LivingTerrainGrid | null): grid is LivingTerrainGrid {
  if (!grid || !grid.heights) return false;
  const width = grid.width | 0;
  const height = grid.height | 0;
  return width > 0 && height > 0 && grid.heights.length >= width * height;
}

function readSafeGridHeightAtCell(grid: LivingTerrainGrid, ix: number, iz: number): number {
  const width = grid.width | 0;
  const height = grid.height | 0;
  const clampedX = clampFinite(ix, 0, width - 1) | 0;
  const clampedZ = clampFinite(iz, 0, height - 1) | 0;
  const index = clampedZ * width + clampedX;
  const raw = grid.heights[index];
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

function sanitizeRadius(value: unknown, fallback = DEFAULT_BRUSH_RING_RADIUS): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return clampFinite(value, MIN_BRUSH_RING_RADIUS, MAX_BRUSH_RING_RADIUS);
}

/**
 * Smooth bilinear height interpolation across the 4 surrounding grid cells,
 * clamped cleanly to grid bounds and guarded against NaN/Infinity.
 */
export function sampleTerrainHeightBilinear(
  grid: LivingTerrainGrid,
  worldX: number,
  worldZ: number,
): number {
  if (
    !isValidGrid(grid) ||
    typeof worldX !== 'number' ||
    !Number.isFinite(worldX) ||
    typeof worldZ !== 'number' ||
    !Number.isFinite(worldZ)
  ) {
    return 0;
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  const rawGridX = (worldX + halfSpanX) / cellSize;
  const rawGridZ = (worldZ + halfSpanZ) / cellSize;

  if (!Number.isFinite(rawGridX) || !Number.isFinite(rawGridZ)) {
    return 0;
  }

  const maxGridX = Math.max(0, width - 1);
  const maxGridZ = Math.max(0, height - 1);

  const clampedX = clampFinite(rawGridX, 0, maxGridX);
  const clampedZ = clampFinite(rawGridZ, 0, maxGridZ);

  const x0 = Math.floor(clampedX);
  const z0 = Math.floor(clampedZ);
  const x1 = x0 < maxGridX ? x0 + 1 : maxGridX;
  const z1 = z0 < maxGridZ ? z0 + 1 : maxGridZ;

  const tx = clampFinite(clampedX - x0, 0, 1);
  const tz = clampFinite(clampedZ - z0, 0, 1);

  const h00 = readSafeGridHeightAtCell(grid, x0, z0);
  const h10 = readSafeGridHeightAtCell(grid, x1, z0);
  const h01 = readSafeGridHeightAtCell(grid, x0, z1);
  const h11 = readSafeGridHeightAtCell(grid, x1, z1);

  const h0 = h00 + (h10 - h00) * tx;
  const h1 = h01 + (h11 - h01) * tx;
  const interpolated = h0 + (h1 - h0) * tz;

  return Number.isFinite(interpolated) ? interpolated : 0;
}

/**
 * Zero-allocation surface normal solver that writes a finite-guarded unit normal
 * at (worldX, worldZ) directly into `outVec`, falling back to (0, 1, 0).
 */
export function writeTerrainNormalAtWorld(
  grid: LivingTerrainGrid,
  worldX: number,
  worldZ: number,
  outVec: { x: number; y: number; z: number },
): void {
  if (!outVec) {
    return;
  }

  if (
    !isValidGrid(grid) ||
    typeof worldX !== 'number' ||
    !Number.isFinite(worldX) ||
    typeof worldZ !== 'number' ||
    !Number.isFinite(worldZ)
  ) {
    outVec.x = 0;
    outVec.y = 1;
    outVec.z = 0;
    return;
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  if (width < 2 || height < 2) {
    outVec.x = 0;
    outVec.y = 1;
    outVec.z = 0;
    return;
  }

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  const minWorldX = -halfSpanX;
  const maxWorldX = halfSpanX;
  const minWorldZ = -halfSpanZ;
  const maxWorldZ = halfSpanZ;

  const clampedWorldX = clampFinite(worldX, minWorldX, maxWorldX);
  const clampedWorldZ = clampFinite(worldZ, minWorldZ, maxWorldZ);
  const sampleStep = cellSize * 0.5;

  const xLeft = clampFinite(clampedWorldX - sampleStep, minWorldX, maxWorldX);
  const xRight = clampFinite(clampedWorldX + sampleStep, minWorldX, maxWorldX);
  const zDown = clampFinite(clampedWorldZ - sampleStep, minWorldZ, maxWorldZ);
  const zUp = clampFinite(clampedWorldZ + sampleStep, minWorldZ, maxWorldZ);

  const dxSpan = xRight - xLeft;
  const dzSpan = zUp - zDown;

  const hLeft = sampleTerrainHeightBilinear(grid, xLeft, clampedWorldZ);
  const hRight = sampleTerrainHeightBilinear(grid, xRight, clampedWorldZ);
  const hDown = sampleTerrainHeightBilinear(grid, clampedWorldX, zDown);
  const hUp = sampleTerrainHeightBilinear(grid, clampedWorldX, zUp);

  const dhdx = dxSpan > 1e-6 ? (hRight - hLeft) / dxSpan : 0;
  const dhdz = dzSpan > 1e-6 ? (hUp - hDown) / dzSpan : 0;

  const rawNx = Number.isFinite(dhdx) ? -dhdx : 0;
  const rawNy = 1;
  const rawNz = Number.isFinite(dhdz) ? -dhdz : 0;

  const length = Math.hypot(rawNx, rawNy, rawNz);
  if (!Number.isFinite(length) || length <= 1e-8) {
    outVec.x = 0;
    outVec.y = 1;
    outVec.z = 0;
    return;
  }

  const nx = rawNx / length;
  const ny = rawNy / length;
  const nz = rawNz / length;

  outVec.x = nx === 0 ? 0 : nx;
  outVec.y = ny === 0 ? 0 : ny;
  outVec.z = nz === 0 ? 0 : nz;
}

/**
 * Computes a finite-guarded unit surface normal at (worldX, worldZ),
 * falling back to (0, 1, 0) on flat or invalid inputs.
 */
export function sampleTerrainNormalAtWorld(
  grid: LivingTerrainGrid,
  worldX: number,
  worldZ: number,
): { nx: number; ny: number; nz: number } {
  const scratch = { x: 0, y: 1, z: 0 };
  writeTerrainNormalAtWorld(grid, worldX, worldZ, scratch);
  return {
    nx: scratch.x,
    ny: scratch.y,
    nz: scratch.z,
  };
}

/**
 * Pure, finite-guarded gentle breathing pulse for the dual-layer luminous brush ring.
 * Accepts an optional `outSample` target for zero-allocation per-frame evaluation.
 */
export function evaluateBrushRingPulse(
  elapsedSec: number,
  isActivePress = false,
  outSample?: BrushRingPulseSample,
): BrushRingPulseSample {
  const safeElapsed =
    typeof elapsedSec === 'number' && Number.isFinite(elapsedSec) && elapsedSec >= 0
      ? elapsedSec
      : 0;
  const active = Boolean(isActivePress);

  const frequency = active ? 4.8 : 2.6;
  const wave = Math.sin(safeElapsed * frequency);
  const wave01 = 0.5 + 0.5 * wave;

  const scaleMultiplier = active
    ? 0.985 + 0.045 * wave
    : 1.0 + 0.035 * wave;

  const primaryOpacity = active
    ? clampFinite(0.86 + 0.11 * wave01, 0.82, 0.98)
    : clampFinite(0.62 + 0.12 * wave01, 0.55, 0.78);

  const haloOpacity = active
    ? clampFinite(0.44 + 0.12 * wave01, 0.4, 0.6)
    : clampFinite(0.24 + 0.08 * wave01, 0.18, 0.36);

  const yHoverOffset = clampFinite(0.035 + 0.008 * wave01, 0.025, 0.06);

  if (outSample) {
    outSample.scaleMultiplier = scaleMultiplier;
    outSample.primaryOpacity = primaryOpacity;
    outSample.haloOpacity = haloOpacity;
    outSample.yHoverOffset = yHoverOffset;
    return outSample;
  }

  return {
    scaleMultiplier,
    primaryOpacity,
    haloOpacity,
    yHoverOffset,
  };
}

/**
 * Deterministic all-in-one transform snapshot combining bilinear surface elevation,
 * slope normal alignment, and breathing pulse parameters.
 */
export function resolveBrushRingTransform(
  params: ResolveBrushRingTransformParams,
): BrushRingVisualState & { pulse: BrushRingPulseSample } {
  const grid = params?.grid;
  const rawWorldX = params?.worldX;
  const rawWorldZ = params?.worldZ;
  const radius = sanitizeRadius(params?.radius, DEFAULT_BRUSH_RING_RADIUS);
  const primaryHex = sanitizeHexColor(
    params?.primaryHex,
    DEFAULT_BRUSH_RING_COLORS.primaryHex,
  );
  const haloHex = sanitizeHexColor(
    params?.haloHex,
    DEFAULT_BRUSH_RING_COLORS.haloHex,
  );
  const pulse = evaluateBrushRingPulse(
    params?.elapsedSec ?? 0,
    Boolean(params?.isActivePress),
  );

  const hasFiniteCoords =
    typeof rawWorldX === 'number' &&
    Number.isFinite(rawWorldX) &&
    typeof rawWorldZ === 'number' &&
    Number.isFinite(rawWorldZ);

  if (!isValidGrid(grid) || !hasFiniteCoords) {
    return {
      visible: false,
      worldX: 0,
      worldY: pulse.yHoverOffset,
      worldZ: 0,
      normalX: 0,
      normalY: 1,
      normalZ: 0,
      radius,
      primaryHex,
      haloHex,
      pulse,
    };
  }

  const gridLookup = worldToGridCoords(grid, rawWorldX, rawWorldZ);
  const terrainY = sampleTerrainHeightBilinear(grid, rawWorldX, rawWorldZ);
  const normal = sampleTerrainNormalAtWorld(grid, rawWorldX, rawWorldZ);
  const worldY = terrainY + pulse.yHoverOffset;

  return {
    visible: gridLookup.inBounds,
    worldX: rawWorldX,
    worldY: Number.isFinite(worldY) ? worldY : pulse.yHoverOffset,
    worldZ: rawWorldZ,
    normalX: normal.nx,
    normalY: normal.ny,
    normalZ: normal.nz,
    radius,
    primaryHex,
    haloHex,
    pulse,
  };
}
