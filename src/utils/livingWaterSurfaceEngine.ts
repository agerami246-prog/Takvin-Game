import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';

const SHIMMER_CELL_COUNT = 128;
const SHIMMER_FREQUENCY = 0.06;
const SHIMMER_SPEED = 1.15;
const SHIMMER_AMPLITUDE = 0.015;
const SHIMMER_SPEED_VARIATION = 0.35;
const RIPPLE_MAX_AGE = 1.5;
const RIPPLE_FADE_DURATION = 1.2;

export interface LivingWaterSurfaceState {
  shimmerOffsets: Float32Array;
  rippleCentersX: Float32Array;
  rippleCentersZ: Float32Array;
  rippleAges: Float32Array;
  rippleStrengths: Float32Array;
  rippleCount: number;
}

export function createLivingWaterSurfaceState(
  grid: LivingTerrainGrid,
): LivingWaterSurfaceState {
  const width = Number.isFinite(grid?.width) && grid.width > 0 ? Math.trunc(grid.width) : 1;
  const height = Number.isFinite(grid?.height) && grid.height > 0 ? Math.trunc(grid.height) : 1;
  const cellCount = width * height;
  const shimmerCount = Math.min(SHIMMER_CELL_COUNT, cellCount);
  const rippleCapacity = Math.max(1, Math.floor(cellCount * 0.25));

  return {
    shimmerOffsets: new Float32Array(shimmerCount),
    rippleCentersX: new Float32Array(rippleCapacity),
    rippleCentersZ: new Float32Array(rippleCapacity),
    rippleAges: new Float32Array(rippleCapacity),
    rippleStrengths: new Float32Array(rippleCapacity),
    rippleCount: 0,
  };
}

export function disposeLivingWaterSurfaceState(state: LivingWaterSurfaceState | null): void {
  if (!state) return;
  state.shimmerOffsets.fill(0);
  state.rippleCentersX.fill(0);
  state.rippleCentersZ.fill(0);
  state.rippleAges.fill(0);
  state.rippleStrengths.fill(0);
  state.rippleCount = 0;
}

export function resetLivingWaterSurfaceRipples(state: LivingWaterSurfaceState | null): void {
  if (!state) return;
  state.rippleAges.fill(0);
  state.rippleStrengths.fill(0);
  state.rippleCount = 0;
}

function clampGridCoord(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function emitLivingWaterRipple(
  state: LivingWaterSurfaceState | null,
  x: number,
  z: number,
  strength: number,
): void {
  if (!state) return;
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(strength)) return;
  if (strength <= 0) return;
  if (state.rippleCount >= state.rippleCentersX.length) return;

  const index = state.rippleCount;
  state.rippleCentersX[index] = x;
  state.rippleCentersZ[index] = z;
  state.rippleAges[index] = 0;
  state.rippleStrengths[index] = Math.min(1, strength);
  state.rippleCount += 1;
}

export function updateLivingWaterSurface(
  state: LivingWaterSurfaceState | null,
  grid: LivingTerrainGrid | null,
  flow: LivingWaterFlowState | null,
  elapsedTime: number,
): void {
  if (!state || !grid || !Number.isFinite(elapsedTime)) return;

  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellCount = width * height;

  if (flow) {
    const shimmerCount = state.shimmerOffsets.length;
    for (let i = 0; i < shimmerCount; i += 1) {
      const cellIndex = (i * Math.max(1, Math.floor(cellCount / Math.max(1, shimmerCount)))) % cellCount;
      const x = cellIndex % width;
      const z = (cellIndex / width) | 0;
      const idx = z * width + x;
      const depth = idx < flow.waterDepth.length ? flow.waterDepth[idx] : 0;
      const phase =
        (x * SHIMMER_FREQUENCY + z * SHIMMER_FREQUENCY * 0.7 + elapsedTime * SHIMMER_SPEED) %
        (Math.PI * 2);
      const speedVariation = 1 + Math.sin(elapsedTime * 0.5 + i * 0.77) * SHIMMER_SPEED_VARIATION;
      const shimmer =
        Math.sin(phase) * SHIMMER_AMPLITUDE * speedVariation * Math.min(1, depth * 0.5 + 0.5);
      state.shimmerOffsets[i] = Number.isFinite(shimmer) ? shimmer : 0;
    }
  }

  const rippleCount = state.rippleCount;
  for (let i = 0; i < rippleCount; i += 1) {
    state.rippleAges[i] += 0.016;
    if (state.rippleAges[i] > RIPPLE_MAX_AGE) {
      state.rippleAges[i] = 0;
      state.rippleStrengths[i] = 0;
    }
  }
}

export function disposeLivingWaterSurfaceResources(
  geometry?: THREE.BufferGeometry | null,
  material?: THREE.Material | null,
  texture?: THREE.Texture | null,
): void {
  if (geometry && typeof geometry.dispose === 'function') geometry.dispose();
  if (material && typeof material.dispose === 'function') material.dispose();
  if (texture && typeof texture.dispose === 'function') texture.dispose();
}
