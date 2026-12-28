import * as THREE from 'three';

const MATRIX_ELEMENT_COUNT = 16;
export const MAX_INSTANCED_SNOW_FLAKES = 120;

export interface LivingInstancedSnowState {
  flakeCount: number;
  volumeRadius: number;
  volumeHeight: number;
  centerX: number;
  centerZ: number;
  posX: Float32Array;
  posY: Float32Array;
  posZ: Float32Array;
  velX: Float32Array;
  velY: Float32Array;
  velZ: Float32Array;
  rotSpeed: Float32Array;
  scale: Float32Array;
  tick: number;
  elapsedSimTime: number;
}

export interface StepLivingInstancedSnowOptions {
  prefersReducedMotion?: boolean;
  windX?: number;
  windZ?: number;
  boundRadius?: number;
  boundHeight?: number;
}

/**
  * Creates a deterministic camera-bound instanced snow simulation state with zero heap allocations in step/render loops.
  */
export function createLivingInstancedSnowState(
  count: number = MAX_INSTANCED_SNOW_FLAKES,
  volumeRadius: number = 14,
  volumeHeight: number = 12,
): LivingInstancedSnowState {
  const safeCount = Math.max(16, Math.min(256, Math.floor(count)));
  const posX = new Float32Array(safeCount);
  const posY = new Float32Array(safeCount);
  const posZ = new Float32Array(safeCount);
  const velX = new Float32Array(safeCount);
  const velY = new Float32Array(safeCount);
  const velZ = new Float32Array(safeCount);
  const rotSpeed = new Float32Array(safeCount);
  const scale = new Float32Array(safeCount);

  // Deterministic Pseudo-Random Generator (LCG) for reproducible flake initialization
  let seed = 1337;
  const lcg = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };

  for (let i = 0; i < safeCount; i += 1) {
    const angle = lcg() * Math.PI * 2;
    const radius = Math.sqrt(lcg()) * volumeRadius;
    posX[i] = Math.cos(angle) * radius;
    posZ[i] = Math.sin(angle) * radius;
    posY[i] = lcg() * volumeHeight;

    velX[i] = (lcg() - 0.5) * 0.35;
    velY[i] = -(1.2 + lcg() * 1.6); // Falling down
    velZ[i] = (lcg() - 0.5) * 0.35;

    rotSpeed[i] = (lcg() - 0.5) * 2.2;
    scale[i] = 0.04 + lcg() * 0.055;
  }

  return {
    flakeCount: safeCount,
    volumeRadius,
    volumeHeight,
    centerX: 2.2,
    centerZ: 0.8,
    posX,
    posY,
    posZ,
    velX,
    velY,
    velZ,
    rotSpeed,
    scale,
    tick: 0,
    elapsedSimTime: 0,
  };
}

/**
  * Steps camera-bound instanced snow particles with zero heap allocations.
  */
export function stepLivingInstancedSnow(
  state: LivingInstancedSnowState | null | undefined,
  delta: number,
  options?: StepLivingInstancedSnowOptions,
): boolean {
  if (!state || !state.posX || !Number.isFinite(delta) || delta <= 0 || delta > 1.0) {
    return false;
  }

  const reducedMotion = options?.prefersReducedMotion === true;
  const timeStep = reducedMotion ? delta * 0.15 : delta;
  state.elapsedSimTime += timeStep;
  state.tick += 1;

  const windX = Number.isFinite(options?.windX) ? options!.windX! : 0.4;
  const windZ = Number.isFinite(options?.windZ) ? options!.windZ! : -0.25;
  const radius = Number.isFinite(options?.boundRadius) ? options!.boundRadius! : state.volumeRadius;
  const height = Number.isFinite(options?.boundHeight) ? options!.boundHeight! : state.volumeHeight;

  const count = state.flakeCount;
  const posX = state.posX;
  const posY = state.posY;
  const posZ = state.posZ;
  const velX = state.velX;
  const velY = state.velY;
  const velZ = state.velZ;

  for (let i = 0; i < count; i += 1) {
    if (!Number.isFinite(posX[i]) || !Number.isFinite(posY[i]) || !Number.isFinite(posZ[i])) {
      posX[i] = 0;
      posY[i] = height * 0.5;
      posZ[i] = 0;
      continue;
    }

    // Apply wind drift and falling velocity
    posX[i] += (velX[i] + windX * 0.5) * timeStep;
    posY[i] += velY[i] * timeStep;
    posZ[i] += (velZ[i] + windZ * 0.5) * timeStep;

    // Gentle swirling oscillation
    const wobble = Math.sin(state.elapsedSimTime * 2.5 + i * 1.7) * 0.08 * timeStep;
    posX[i] += wobble;
    posZ[i] += Math.cos(state.elapsedSimTime * 2.1 + i * 1.3) * 0.08 * timeStep;

    // Wrap around camera bounds when falling below ground or drifting outside radius
    const distSq = posX[i] * posX[i] + posZ[i] * posZ[i];
    if (posY[i] < -0.5 || distSq > radius * radius * 1.4) {
      posY[i] = height;
      const angle = (i / count) * Math.PI * 2 + state.elapsedSimTime * 0.2;
      const r = Math.sqrt(((i * 37) % 100) / 100) * radius * 0.85;
      posX[i] = Math.cos(angle) * r;
      posZ[i] = Math.sin(angle) * r;
    }
  }

  return true;
}

/**
  * Writes transformation matrices for instanced snow flakes into a Float32Array with zero heap allocations.
  */
export function writeLivingInstancedSnowMatrices(
  state: LivingInstancedSnowState | null | undefined,
  matrices: Float32Array | null | undefined,
  elapsedTime: number,
  options?: { prefersReducedMotion?: boolean },
): number {
  if (!state || !matrices || !state.posX || matrices.length < state.flakeCount * MATRIX_ELEMENT_COUNT) {
    return 0;
  }

  const count = state.flakeCount;
  const posX = state.posX;
  const posY = state.posY;
  const posZ = state.posZ;
  const rotSpeed = state.rotSpeed;
  const scale = state.scale;
  const reducedMotion = options?.prefersReducedMotion === true;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const offset = written * MATRIX_ELEMENT_COUNT;
    const s = scale[i];
    const angle = reducedMotion ? 0 : elapsedTime * rotSpeed[i] + i;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);

    // Simple rotation around Y axis combined with uniform scale
    matrices[offset] = cosine * s;
    matrices[offset + 1] = 0;
    matrices[offset + 2] = -sine * s;
    matrices[offset + 3] = 0;

    matrices[offset + 4] = 0;
    matrices[offset + 5] = s;
    matrices[offset + 6] = 0;
    matrices[offset + 7] = 0;

    matrices[offset + 8] = sine * s;
    matrices[offset + 9] = 0;
    matrices[offset + 10] = cosine * s;
    matrices[offset + 11] = 0;

    matrices[offset + 12] = state.centerX + posX[i];
    matrices[offset + 13] = posY[i];
    matrices[offset + 14] = state.centerZ + posZ[i];
    matrices[offset + 15] = 1;

    written += 1;
  }

  return written;
}

export function disposeLivingInstancedSnowState(state: LivingInstancedSnowState | null | undefined): void {
  if (!state) return;
  // Clear typed arrays
  state.flakeCount = 0;
}

export function disposeLivingInstancedSnowResources(
  ...resources: Array<{ dispose?: () => void } | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}
