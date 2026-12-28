import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';
import type { LivingForestGroveState } from './livingForestGroveEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_FAUNA_ARCHETYPE = {
  NONE: 0,
  BUTTERFLY: 1,
  DRAGONFLY: 2,
  SONGBIRD: 3,
} as const;

export type LivingFaunaArchetype =
  (typeof LIVING_FAUNA_ARCHETYPE)[keyof typeof LIVING_FAUNA_ARCHETYPE];

export type FaunaWingSide = -1 | 1;

export const MAX_LIVING_BUTTERFLIES = 14;
export const MAX_LIVING_DRAGONFLIES = 10;
export const MAX_LIVING_SONGBIRDS = 12;
export const MAX_LIVING_FAUNA_COUNT =
  MAX_LIVING_BUTTERFLIES + MAX_LIVING_DRAGONFLIES + MAX_LIVING_SONGBIRDS;

export const MAX_FAUNA_DELTA_SEC = 0.25;
export const DEFAULT_FAUNA_MIN_FLORA_SPROUT = 0.32;
export const DEFAULT_FAUNA_MIN_WATER_DEPTH = 0.04;
export const DEFAULT_FAUNA_MIN_FOREST_GROWTH = 0.35;
export const DEFAULT_FAUNA_SPRING_STIFFNESS = 20;
export const DEFAULT_FAUNA_SPRING_DAMPING = 6.4;

export interface LivingBiomeFaunaState {
  readonly width: number;
  readonly height: number;
  readonly capacity: number;
  readonly maxButterflies: number;
  readonly maxDragonflies: number;
  readonly maxSongbirds: number;
  archetype: Uint8Array;
  activeMask: Uint8Array;
  anchorCellX: Int32Array;
  anchorCellZ: Int32Array;
  posX: Float32Array;
  posY: Float32Array;
  posZ: Float32Array;
  headingRad: Float32Array;
  pitchRad: Float32Array;
  bankRad: Float32Array;
  orbitPhase: Float32Array;
  orbitRadius: Float32Array;
  orbitSpeed: Float32Array;
  altitudeOffset: Float32Array;
  wingPhase: Float32Array;
  wingSpeed: Float32Array;
  scaleFactor: Float32Array;
  emergence01: Float32Array;
  emergenceVelocity: Float32Array;
  // Pre-allocated candidate scratch buffers (zero per-frame heap allocations)
  candidateButterflyX: Int32Array;
  candidateButterflyZ: Int32Array;
  candidateDragonflyX: Int32Array;
  candidateDragonflyZ: Int32Array;
  candidateSongbirdX: Int32Array;
  candidateSongbirdZ: Int32Array;
  activeCount: number;
  butterflyCount: number;
  dragonflyCount: number;
  songbirdCount: number;
  elapsedSimTime: number;
  tick: number;
}

export interface StepLivingBiomeFaunaOptions {
  minFloraSprout?: number;
  minWaterDepth?: number;
  minForestGrowth?: number;
  springStiffness?: number;
  springDamping?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
}

export interface WriteLivingFaunaMatricesOptions {
  prefersReducedMotion?: boolean;
  wingFlapScale?: number;
}

export interface LivingBiomeFaunaSummary {
  activeCount: number;
  butterflyCount: number;
  dragonflyCount: number;
  songbirdCount: number;
  averageEmergence01: number;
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
function hashFaunaSlot(a: number, b: number, salt: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

/**
 * Writes a column-major 4x4 TRS matrix with Euler order Y (yaw) -> X (pitch) -> Z (roll)
 * directly into a Float32Array. Forward is +Z, Up is +Y, Right is +X. Zero allocations.
 */
function writeFaunaTransformMatrix(
  matrices: Float32Array,
  instanceIndex: number,
  x: number,
  y: number,
  z: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
  yaw: number,
  pitch: number,
  roll: number,
): void {
  const offset = instanceIndex * MATRIX_ELEMENT_COUNT;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cx = Math.cos(pitch);
  const sx = Math.sin(pitch);
  const cz = Math.cos(roll);
  const sz = Math.sin(roll);

  // R = Ry(yaw) * Rx(pitch) * Rz(roll)
  const r00 = cy * cz + sy * sx * sz;
  const r10 = cx * sz;
  const r20 = -sy * cz + cy * sx * sz;

  const r01 = -cy * sz + sy * sx * cz;
  const r11 = cx * cz;
  const r21 = sy * sz + cy * sx * cz;

  const r02 = sy * cx;
  const r12 = -sx;
  const r22 = cy * cx;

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

function initializeSlotMotionSeeds(state: LivingBiomeFaunaState): void {
  const {
    capacity,
    maxButterflies,
    maxDragonflies,
    archetype,
    orbitPhase,
    orbitRadius,
    orbitSpeed,
    altitudeOffset,
    wingPhase,
    wingSpeed,
    scaleFactor,
  } = state;

  const dragonflyStart = maxButterflies;
  const songbirdStart = maxButterflies + maxDragonflies;

  for (let i = 0; i < capacity; i += 1) {
    const h0 = hashFaunaSlot(i, 11, 101);
    const h1 = hashFaunaSlot(i, 23, 211);
    const h2 = hashFaunaSlot(i, 37, 307);
    const h3 = hashFaunaSlot(i, 53, 409);
    const h4 = hashFaunaSlot(i, 71, 503);

    orbitPhase[i] = h0 * Math.PI * 2;
    wingPhase[i] = h1 * Math.PI * 2;

    if (i < dragonflyStart) {
      archetype[i] = LIVING_FAUNA_ARCHETYPE.BUTTERFLY;
      orbitRadius[i] = 0.55 + h2 * 0.65;
      orbitSpeed[i] = 0.72 + h3 * 0.48;
      altitudeOffset[i] = 0.45 + h4 * 0.55;
      wingSpeed[i] = 11.5 + h2 * 4.5;
      scaleFactor[i] = 0.85 + h3 * 0.34;
    } else if (i < songbirdStart) {
      archetype[i] = LIVING_FAUNA_ARCHETYPE.DRAGONFLY;
      orbitRadius[i] = 0.65 + h2 * 0.85;
      orbitSpeed[i] = 1.1 + h3 * 0.65;
      altitudeOffset[i] = 0.32 + h4 * 0.38;
      wingSpeed[i] = 24 + h2 * 8;
      scaleFactor[i] = 0.88 + h3 * 0.32;
    } else {
      archetype[i] = LIVING_FAUNA_ARCHETYPE.SONGBIRD;
      orbitRadius[i] = 1.6 + h2 * 1.9;
      orbitSpeed[i] = 0.48 + h3 * 0.34;
      altitudeOffset[i] = 2.1 + h4 * 1.45;
      wingSpeed[i] = 7.4 + h2 * 3.1;
      scaleFactor[i] = 0.86 + h3 * 0.34;
    }
  }
}

export function createLivingBiomeFaunaState(
  grid: LivingTerrainGrid,
): LivingBiomeFaunaState {
  const width = Number.isFinite(grid?.width) ? Math.max(0, Math.trunc(grid.width)) : 0;
  const height = Number.isFinite(grid?.height) ? Math.max(0, Math.trunc(grid.height)) : 0;
  const maxButterflies = MAX_LIVING_BUTTERFLIES;
  const maxDragonflies = MAX_LIVING_DRAGONFLIES;
  const maxSongbirds = MAX_LIVING_SONGBIRDS;
  const capacity = MAX_LIVING_FAUNA_COUNT;
  const maxCandidatePool = Math.max(capacity, Math.min(256, Math.max(1, width * height)));

  const state: LivingBiomeFaunaState = {
    width,
    height,
    capacity,
    maxButterflies,
    maxDragonflies,
    maxSongbirds,
    archetype: new Uint8Array(capacity),
    activeMask: new Uint8Array(capacity),
    anchorCellX: new Int32Array(capacity),
    anchorCellZ: new Int32Array(capacity),
    posX: new Float32Array(capacity),
    posY: new Float32Array(capacity),
    posZ: new Float32Array(capacity),
    headingRad: new Float32Array(capacity),
    pitchRad: new Float32Array(capacity),
    bankRad: new Float32Array(capacity),
    orbitPhase: new Float32Array(capacity),
    orbitRadius: new Float32Array(capacity),
    orbitSpeed: new Float32Array(capacity),
    altitudeOffset: new Float32Array(capacity),
    wingPhase: new Float32Array(capacity),
    wingSpeed: new Float32Array(capacity),
    scaleFactor: new Float32Array(capacity),
    emergence01: new Float32Array(capacity),
    emergenceVelocity: new Float32Array(capacity),
    candidateButterflyX: new Int32Array(maxCandidatePool),
    candidateButterflyZ: new Int32Array(maxCandidatePool),
    candidateDragonflyX: new Int32Array(maxCandidatePool),
    candidateDragonflyZ: new Int32Array(maxCandidatePool),
    candidateSongbirdX: new Int32Array(maxCandidatePool),
    candidateSongbirdZ: new Int32Array(maxCandidatePool),
    activeCount: 0,
    butterflyCount: 0,
    dragonflyCount: 0,
    songbirdCount: 0,
    elapsedSimTime: 0,
    tick: 0,
  };

  initializeSlotMotionSeeds(state);
  return state;
}

export function resetLivingBiomeFaunaState(
  state: LivingBiomeFaunaState | null,
): void {
  if (!state) return;
  state.activeMask.fill(0);
  state.anchorCellX.fill(0);
  state.anchorCellZ.fill(0);
  state.posX.fill(0);
  state.posY.fill(0);
  state.posZ.fill(0);
  state.headingRad.fill(0);
  state.pitchRad.fill(0);
  state.bankRad.fill(0);
  state.emergence01.fill(0);
  state.emergenceVelocity.fill(0);
  state.candidateButterflyX.fill(0);
  state.candidateButterflyZ.fill(0);
  state.candidateDragonflyX.fill(0);
  state.candidateDragonflyZ.fill(0);
  state.candidateSongbirdX.fill(0);
  state.candidateSongbirdZ.fill(0);
  state.activeCount = 0;
  state.butterflyCount = 0;
  state.dragonflyCount = 0;
  state.songbirdCount = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;
  initializeSlotMotionSeeds(state);
}

export function disposeLivingBiomeFaunaState(
  state: LivingBiomeFaunaState | null,
): void {
  resetLivingBiomeFaunaState(state);
}

export function disposeLivingBiomeFaunaResources(
  ...resources: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const resource = resources[i];
    if (resource && typeof resource.dispose === 'function') {
      resource.dispose();
    }
  }
}

/**
 * Advances one deterministic, zero-allocation tick of biome-coupled ambient fauna:
 * - Pollinator butterflies above blooming shoreline flora (Phase 21)
 * - Shimmering dragonflies hovering over shallow water & waterfall basins (Phase 14–20)
 * - Soaring songbirds gliding above mature broadleaf & cypress/pine groves (Phase 22)
 */
export function stepLivingBiomeFauna(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  moisture: LivingSoilMoistureState,
  forest: LivingForestGroveState,
  state: LivingBiomeFaunaState,
  deltaSec: number,
  options?: StepLivingBiomeFaunaOptions,
): boolean {
  if (
    !grid ||
    !flow ||
    !moisture ||
    !forest ||
    !state ||
    grid.width !== state.width ||
    grid.height !== state.height ||
    flow.width !== state.width ||
    flow.height !== state.height ||
    moisture.width !== state.width ||
    moisture.height !== state.height ||
    forest.width !== state.width ||
    forest.height !== state.height ||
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
    flow.waterDepth.length < cellCount ||
    moisture.sproutProgress.length < cellCount ||
    forest.growthProgress.length < cellCount
  ) {
    return false;
  }

  const maxDelta = sanitizePositive(options?.maxDeltaSec, MAX_FAUNA_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDelta);
  const reducedMotion = Boolean(options?.prefersReducedMotion);

  const minFloraSprout = clampRange(
    options?.minFloraSprout ?? DEFAULT_FAUNA_MIN_FLORA_SPROUT,
    0.05,
    1,
  );
  const minWaterDepth = sanitizePositive(
    options?.minWaterDepth,
    DEFAULT_FAUNA_MIN_WATER_DEPTH,
    10,
  );
  const minForestGrowth = clampRange(
    options?.minForestGrowth ?? DEFAULT_FAUNA_MIN_FOREST_GROWTH,
    0.05,
    1,
  );
  const stiffness = sanitizePositive(
    options?.springStiffness,
    DEFAULT_FAUNA_SPRING_STIFFNESS,
    200,
  );
  const damping = sanitizePositive(
    options?.springDamping,
    DEFAULT_FAUNA_SPRING_DAMPING,
    50,
  );

  const cellSize = Number.isFinite(grid.cellSize) && grid.cellSize > 0 ? grid.cellSize : 1;
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  // 1. Collect butterfly habitat candidates from blooming shoreline flora cells
  const maxPool = state.candidateButterflyX.length;
  let butterflyCandCount = 0;
  const safeFloraCount = Math.max(
    0,
    Math.min(
      Math.floor(moisture.floraCount),
      moisture.floraCellX.length,
      moisture.floraCellZ.length,
    ),
  );
  for (let i = 0; i < safeFloraCount; i += 1) {
    if (butterflyCandCount >= maxPool) break;
    const cx = moisture.floraCellX[i];
    const cz = moisture.floraCellZ[i];
    if (cx < 0 || cz < 0 || cx >= width || cz >= height) continue;
    const idx = cz * width + cx;
    const sprout = moisture.sproutProgress[idx];
    const depth = flow.waterDepth[idx];
    if (
      Number.isFinite(sprout) &&
      sprout >= minFloraSprout &&
      (!Number.isFinite(depth) || depth <= 0.18)
    ) {
      state.candidateButterflyX[butterflyCandCount] = cx;
      state.candidateButterflyZ[butterflyCandCount] = cz;
      butterflyCandCount += 1;
    }
  }

  // 2. Collect dragonfly habitat candidates from waterfall landings & active water surfaces
  let dragonflyCandCount = 0;
  const safeCrownCount = Math.max(
    0,
    Math.min(
      Math.floor(flow.waterfallCrownCount),
      flow.waterfallLowerCellX.length,
      flow.waterfallLowerCellZ.length,
    ),
  );
  for (let i = 0; i < safeCrownCount; i += 1) {
    if (dragonflyCandCount >= maxPool) break;
    const lx = flow.waterfallLowerCellX[i];
    const lz = flow.waterfallLowerCellZ[i];
    if (lx >= 0 && lz >= 0 && lx < width && lz < height) {
      state.candidateDragonflyX[dragonflyCandCount] = lx;
      state.candidateDragonflyZ[dragonflyCandCount] = lz;
      dragonflyCandCount += 1;
    }
  }
  for (let z = 0; z < height; z += 1) {
    if (dragonflyCandCount >= maxPool) break;
    const rowOffset = z * width;
    for (let x = 0; x < width; x += 1) {
      if (dragonflyCandCount >= maxPool) break;
      const idx = rowOffset + x;
      const depth = flow.waterDepth[idx];
      if (Number.isFinite(depth) && depth >= minWaterDepth) {
        // Deterministic spatial spacing so dragonflies distribute across streams & pools
        if (((x + z) & 1) === 0 || dragonflyCandCount < 4) {
          state.candidateDragonflyX[dragonflyCandCount] = x;
          state.candidateDragonflyZ[dragonflyCandCount] = z;
          dragonflyCandCount += 1;
        }
      }
    }
  }

  // 3. Collect songbird habitat candidates from thriving forest grove canopies
  let songbirdCandCount = 0;
  const safeForestCount = Math.max(
    0,
    Math.min(
      Math.floor(forest.activeCount),
      forest.activeCellX.length,
      forest.activeCellZ.length,
    ),
  );
  for (let i = 0; i < safeForestCount; i += 1) {
    if (songbirdCandCount >= maxPool) break;
    const cx = forest.activeCellX[i];
    const cz = forest.activeCellZ[i];
    if (cx < 0 || cz < 0 || cx >= width || cz >= height) continue;
    const idx = cz * width + cx;
    const growth = forest.growthProgress[idx];
    if (Number.isFinite(growth) && growth >= minForestGrowth) {
      state.candidateSongbirdX[songbirdCandCount] = cx;
      state.candidateSongbirdZ[songbirdCandCount] = cz;
      songbirdCandCount += 1;
    }
  }

  // 4. Determine how many slots per archetype are supported by current habitat richness
  const desiredButterflies =
    butterflyCandCount > 0
      ? Math.min(state.maxButterflies, Math.max(1, Math.ceil(butterflyCandCount * 0.45)))
      : 0;
  const desiredDragonflies =
    dragonflyCandCount > 0
      ? Math.min(state.maxDragonflies, Math.max(1, Math.ceil(dragonflyCandCount * 0.4)))
      : 0;
  const desiredSongbirds =
    songbirdCandCount > 0
      ? Math.min(state.maxSongbirds, Math.max(1, Math.ceil(songbirdCandCount * 0.55)))
      : 0;

  const dragonflyStart = state.maxButterflies;
  const songbirdStart = state.maxButterflies + state.maxDragonflies;

  let activeCount = 0;
  let butterflyCount = 0;
  let dragonflyCount = 0;
  let songbirdCount = 0;

  if (!reducedMotion) {
    state.elapsedSimTime += dt;
  }

  for (let i = 0; i < state.capacity; i += 1) {
    const type = state.archetype[i];
    let hasHabitat = false;

    if (type === LIVING_FAUNA_ARCHETYPE.BUTTERFLY) {
      const localIdx = i;
      if (localIdx < desiredButterflies && butterflyCandCount > 0) {
        const pick = Math.floor((localIdx * butterflyCandCount) / desiredButterflies) % butterflyCandCount;
        state.anchorCellX[i] = state.candidateButterflyX[pick];
        state.anchorCellZ[i] = state.candidateButterflyZ[pick];
        hasHabitat = true;
      }
    } else if (type === LIVING_FAUNA_ARCHETYPE.DRAGONFLY) {
      const localIdx = i - dragonflyStart;
      if (localIdx >= 0 && localIdx < desiredDragonflies && dragonflyCandCount > 0) {
        const pick = Math.floor((localIdx * dragonflyCandCount) / desiredDragonflies) % dragonflyCandCount;
        state.anchorCellX[i] = state.candidateDragonflyX[pick];
        state.anchorCellZ[i] = state.candidateDragonflyZ[pick];
        hasHabitat = true;
      }
    } else if (type === LIVING_FAUNA_ARCHETYPE.SONGBIRD) {
      const localIdx = i - songbirdStart;
      if (localIdx >= 0 && localIdx < desiredSongbirds && songbirdCandCount > 0) {
        const pick = Math.floor((localIdx * songbirdCandCount) / desiredSongbirds) % songbirdCandCount;
        state.anchorCellX[i] = state.candidateSongbirdX[pick];
        state.anchorCellZ[i] = state.candidateSongbirdZ[pick];
        hasHabitat = true;
      }
    }

    state.activeMask[i] = hasHabitat ? 1 : 0;

    // Damped spring emergence (or calm monotonic transition in reduced-motion mode)
    const targetEmergence = hasHabitat ? 1 : 0;
    let curEmergence = state.emergence01[i];
    let curVel = state.emergenceVelocity[i];
    if (!Number.isFinite(curEmergence)) curEmergence = 0;
    if (!Number.isFinite(curVel)) curVel = 0;

    if (reducedMotion) {
      const stepFactor = Math.min(1, dt * 8);
      curEmergence += (targetEmergence - curEmergence) * stepFactor;
      curVel = 0;
      if (targetEmergence === 0 && curEmergence < 0.01) curEmergence = 0;
      if (targetEmergence === 1 && curEmergence > 0.995) curEmergence = 1;
    } else {
      const accel = stiffness * (targetEmergence - curEmergence) - damping * curVel;
      curVel += accel * dt;
      curEmergence += curVel * dt;
      if (curEmergence <= 0) {
        curEmergence = 0;
        if (curVel < 0) curVel = 0;
      } else if (curEmergence > 1.12) {
        curEmergence = 1.12;
        if (curVel > 0) curVel = 0;
      }
      if (targetEmergence === 0 && curEmergence < 0.015 && Math.abs(curVel) < 0.04) {
        curEmergence = 0;
        curVel = 0;
      }
    }

    state.emergence01[i] = curEmergence;
    state.emergenceVelocity[i] = curVel;

    if (curEmergence <= 0.02) {
      continue;
    }

    // Advance phase only when motion is allowed
    if (!reducedMotion) {
      state.orbitPhase[i] = (state.orbitPhase[i] + state.orbitSpeed[i] * dt) % (Math.PI * 4);
      state.wingPhase[i] = (state.wingPhase[i] + state.wingSpeed[i] * dt) % (Math.PI * 2);
    }

    const ax = clampRange(state.anchorCellX[i], 0, width - 1) | 0;
    const az = clampRange(state.anchorCellZ[i], 0, height - 1) | 0;
    const anchorIdx = az * width + ax;
    const rawGroundY = grid.heights[anchorIdx];
    const groundY = Number.isFinite(rawGroundY) ? rawGroundY : 0;
    const rawWaterDepth = flow.waterDepth[anchorIdx];
    const waterY = groundY + (Number.isFinite(rawWaterDepth) && rawWaterDepth > 0 ? rawWaterDepth : 0);

    const anchorWorldX = ax * cellSize - halfSpanX;
    const anchorWorldZ = az * cellSize - halfSpanZ;
    const phase = state.orbitPhase[i];
    const radius = state.orbitRadius[i] * cellSize;
    const alt = state.altitudeOffset[i];

    let dx = 0;
    let dy = 0;
    let dz = 0;
    let vx = 0;
    let vz = 1;
    let pitch = 0;
    let bank = 0;

    if (type === LIVING_FAUNA_ARCHETYPE.BUTTERFLY) {
      // Gentle figure-8 Lissajous flutter over blossoms
      dx = Math.sin(phase) * radius;
      dz = Math.sin(phase * 2) * radius * 0.55;
      const bob = reducedMotion ? 0 : Math.sin(phase * 3) * 0.14;
      dy = Math.max(groundY, waterY) + alt + bob;

      vx = Math.cos(phase) * radius;
      vz = Math.cos(phase * 2) * 2 * radius * 0.55;
      pitch = reducedMotion ? 0 : Math.cos(phase * 3) * 0.14;
      bank = reducedMotion ? 0 : clampRange(-Math.sin(phase * 2) * 0.24, -0.32, 0.32);
      butterflyCount += 1;
    } else if (type === LIVING_FAUNA_ARCHETYPE.DRAGONFLY) {
      // Skimming hover-arc over streams, pools, and waterfall impact zones
      dx = Math.cos(phase) * radius;
      dz = Math.sin(phase * 1.5) * radius * 0.62;
      const hover = reducedMotion ? 0 : Math.sin(phase * 4) * 0.06;
      dy = waterY + alt + hover;

      vx = -Math.sin(phase) * radius;
      vz = Math.cos(phase * 1.5) * 1.5 * radius * 0.62;
      pitch = reducedMotion ? 0 : 0.06;
      bank = reducedMotion ? 0 : clampRange(Math.sin(phase) * 0.22, -0.3, 0.3);
      dragonflyCount += 1;
    } else {
      // Wide, banking canopy glide above broadleaf & highland cypress/pine groves
      const dir = (i & 1) === 0 ? 1 : -1;
      const theta = phase * dir;
      dx = Math.cos(theta) * radius;
      dz = Math.sin(theta) * radius * 0.78;
      const glideWave = reducedMotion ? 0 : Math.sin(phase * 2) * 0.24;
      dy = groundY + alt + glideWave;

      vx = -Math.sin(theta) * dir * radius;
      vz = Math.cos(theta) * dir * radius * 0.78;
      pitch = reducedMotion ? 0 : -Math.cos(phase * 2) * 0.1;
      bank = reducedMotion ? 0 : dir * 0.28;
      songbirdCount += 1;
    }

    const posX = anchorWorldX + dx;
    const posZ = anchorWorldZ + dz;
    // Clamp creature safely above the local terrain/water at its current world coordinates
    const sampleCellX = clampRange(Math.round((posX + halfSpanX) / cellSize), 0, width - 1) | 0;
    const sampleCellZ = clampRange(Math.round((posZ + halfSpanZ) / cellSize), 0, height - 1) | 0;
    const sampleIdx = sampleCellZ * width + sampleCellX;
    const localGround = Number.isFinite(grid.heights[sampleIdx]) ? grid.heights[sampleIdx] : groundY;
    const localWater = Number.isFinite(flow.waterDepth[sampleIdx]) ? flow.waterDepth[sampleIdx] : 0;
    const minSafeY = localGround + Math.max(0, localWater) + (type === LIVING_FAUNA_ARCHETYPE.SONGBIRD ? 1.45 : 0.24);

    state.posX[i] = posX;
    state.posY[i] = Math.max(dy, minSafeY);
    state.posZ[i] = posZ;
    state.headingRad[i] = Math.atan2(vx, vz);
    state.pitchRad[i] = pitch;
    state.bankRad[i] = bank;

    activeCount += 1;
  }

  state.activeCount = activeCount;
  state.butterflyCount = butterflyCount;
  state.dragonflyCount = dragonflyCount;
  state.songbirdCount = songbirdCount;
  state.tick += 1;
  return true;
}

function writeArchetypeBodyMatrices(
  state: LivingBiomeFaunaState,
  targetArchetype: LivingFaunaArchetype,
  matrices: Float32Array,
  baseScale: number,
): number {
  if (!state || !matrices || state.capacity <= 0) return 0;

  const matrixCapacity = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  if (matrixCapacity <= 0) return 0;

  let written = 0;
  for (let i = 0; i < state.capacity; i += 1) {
    if (written >= matrixCapacity) break;
    if (state.archetype[i] !== targetArchetype) continue;

    const emergence = state.emergence01[i];
    if (!Number.isFinite(emergence) || emergence <= 0.02) continue;

    const x = state.posX[i];
    const y = state.posY[i];
    const z = state.posZ[i];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;

    const s = baseScale * state.scaleFactor[i] * clampRange(emergence, 0, 1.12);
    writeFaunaTransformMatrix(
      matrices,
      written,
      x,
      y,
      z,
      s,
      s,
      s,
      state.headingRad[i],
      state.pitchRad[i],
      state.bankRad[i],
    );
    written += 1;
  }
  return written;
}

function writeArchetypeWingMatrices(
  state: LivingBiomeFaunaState,
  targetArchetype: LivingFaunaArchetype,
  side: FaunaWingSide,
  matrices: Float32Array,
  baseScale: number,
  neutralDihedralRad: number,
  flapAmplitudeRad: number,
  options?: WriteLivingFaunaMatricesOptions,
): number {
  if (!state || !matrices || state.capacity <= 0) return 0;
  if (side !== -1 && side !== 1) return 0;

  const matrixCapacity = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  if (matrixCapacity <= 0) return 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const flapScale = reducedMotion
    ? 0
    : sanitizeNonNegative(options?.wingFlapScale, 1, 2);

  let written = 0;
  for (let i = 0; i < state.capacity; i += 1) {
    if (written >= matrixCapacity) break;
    if (state.archetype[i] !== targetArchetype) continue;

    const emergence = state.emergence01[i];
    if (!Number.isFinite(emergence) || emergence <= 0.02) continue;

    const x = state.posX[i];
    const y = state.posY[i];
    const z = state.posZ[i];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;

    const s = baseScale * state.scaleFactor[i] * clampRange(emergence, 0, 1.12);
    const flapRad =
      neutralDihedralRad +
      (flapScale > 0 ? Math.sin(state.wingPhase[i]) * flapAmplitudeRad * flapScale : 0);

    // Roll around creature's local +Z forward axis combines body bank and symmetrical wing flap
    const wingRoll = state.bankRad[i] + side * flapRad;

    writeFaunaTransformMatrix(
      matrices,
      written,
      x,
      y,
      z,
      s,
      s,
      s,
      state.headingRad[i],
      state.pitchRad[i],
      wingRoll,
    );
    written += 1;
  }
  return written;
}

/** Writes butterfly body transforms into a preallocated InstancedMesh matrix array. Zero allocations. */
export function writeButterflyBodyMatrices(
  state: LivingBiomeFaunaState,
  matrices: Float32Array,
): number {
  return writeArchetypeBodyMatrices(state, LIVING_FAUNA_ARCHETYPE.BUTTERFLY, matrices, 0.28);
}

/** Writes articulated left (-1) or right (+1) butterfly wing matrices. Zero allocations. */
export function writeButterflyWingMatrices(
  state: LivingBiomeFaunaState,
  side: FaunaWingSide,
  matrices: Float32Array,
  options?: WriteLivingFaunaMatricesOptions,
): number {
  return writeArchetypeWingMatrices(
    state,
    LIVING_FAUNA_ARCHETYPE.BUTTERFLY,
    side,
    matrices,
    0.28,
    0.24,
    0.72,
    options,
  );
}

/** Writes dragonfly body transforms into a preallocated InstancedMesh matrix array. Zero allocations. */
export function writeDragonflyBodyMatrices(
  state: LivingBiomeFaunaState,
  matrices: Float32Array,
): number {
  return writeArchetypeBodyMatrices(state, LIVING_FAUNA_ARCHETYPE.DRAGONFLY, matrices, 0.34);
}

/** Writes articulated left (-1) or right (+1) dragonfly wing matrices. Zero allocations. */
export function writeDragonflyWingMatrices(
  state: LivingBiomeFaunaState,
  side: FaunaWingSide,
  matrices: Float32Array,
  options?: WriteLivingFaunaMatricesOptions,
): number {
  return writeArchetypeWingMatrices(
    state,
    LIVING_FAUNA_ARCHETYPE.DRAGONFLY,
    side,
    matrices,
    0.34,
    0.08,
    0.34,
    options,
  );
}

/** Writes songbird body transforms into a preallocated InstancedMesh matrix array. Zero allocations. */
export function writeSongbirdBodyMatrices(
  state: LivingBiomeFaunaState,
  matrices: Float32Array,
): number {
  return writeArchetypeBodyMatrices(state, LIVING_FAUNA_ARCHETYPE.SONGBIRD, matrices, 0.42);
}

/** Writes articulated left (-1) or right (+1) songbird wing matrices. Zero allocations. */
export function writeSongbirdWingMatrices(
  state: LivingBiomeFaunaState,
  side: FaunaWingSide,
  matrices: Float32Array,
  options?: WriteLivingFaunaMatricesOptions,
): number {
  return writeArchetypeWingMatrices(
    state,
    LIVING_FAUNA_ARCHETYPE.SONGBIRD,
    side,
    matrices,
    0.42,
    0.1,
    0.58,
    options,
  );
}

export function sampleLivingBiomeFaunaSummary(
  state: LivingBiomeFaunaState | null,
): LivingBiomeFaunaSummary {
  if (!state || !state.emergence01 || state.activeCount <= 0) {
    return {
      activeCount: 0,
      butterflyCount: 0,
      dragonflyCount: 0,
      songbirdCount: 0,
      averageEmergence01: 0,
    };
  }

  let sum = 0;
  let counted = 0;
  for (let i = 0; i < state.capacity; i += 1) {
    const val = state.emergence01[i];
    if (Number.isFinite(val) && val > 0.02) {
      sum += clamp01(val);
      counted += 1;
    }
  }

  const avg = counted > 0 ? sum / counted : 0;
  return {
    activeCount: Math.max(0, state.activeCount | 0),
    butterflyCount: Math.max(0, state.butterflyCount | 0),
    dragonflyCount: Math.max(0, state.dragonflyCount | 0),
    songbirdCount: Math.max(0, state.songbirdCount | 0),
    averageEmergence01: Number.isFinite(avg) ? clamp01(avg) : 0,
  };
}
