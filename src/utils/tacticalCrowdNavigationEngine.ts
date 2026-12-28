/**
 * Tactical Crowd & Obstacle-Avoidance Navigation Engine
 *
 * Bundle decision:
 *   `navcat@0.5.0` is ~2.27 MB unpacked (`dist.unpackedSize = 2274660`), which would
 *   inflate mobile bundles and memory usage. This module provides a pure, deterministic,
 *   Zero-Dependency, Zero-Allocation alternative using:
 *     1) O(N) sparse-reset spatial hash grid (`Int32Array` / `Float32Array`)
 *     2) Soft crowd separation with deterministic tie-breaking on exact overlap
 *     3) Smooth tangential circular-obstacle avoidance (`villageLocalObstacles` compatible)
 *     4) Penetration push-out & safe map-radius clamping
 *     5) Strict `Number.isFinite` guards on every numeric input and output
 *
 * Zero side effects on import, zero `window`/`document`/`WebGL` dependencies.
 */

import {
  computeInfluenceSteerBiasInto,
  createInfluenceTargetPointOut,
  type InfluenceTargetPointOut,
  type SpatialInfluenceMapBuffer,
} from './takvinAi/spatialInfluenceMapEngine';

export interface NavObstacleCircle {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly id?: string;
}

export interface CrowdSpatialGrid {
  readonly capacity: number;
  readonly gridDim: number;
  readonly cellSize: number;
  readonly invCellSize: number;
  readonly halfWorldExtent: number;
  readonly cellHeads: Int32Array;
  readonly nextAgent: Int32Array;
  readonly posX: Float32Array;
  readonly posZ: Float32Array;
  readonly touchedCells: Int32Array;
  touchedCount: number;
}

export interface CrowdSteerOut {
  steerX: number;
  steerZ: number;
  avoided: boolean;
  nearestObstacleDist: number;
}

export interface CrowdSeparationOut {
  sepX: number;
  sepZ: number;
  neighborCount: number;
}

export interface CrowdPositionOut {
  x: number;
  z: number;
  collided: boolean;
  clampedToMap: boolean;
}

export interface ObstacleAvoidanceOptions {
  readonly lookAheadDist?: number;
  readonly clearancePadding?: number;
  readonly avoidWeight?: number;
  readonly sideSign?: 1 | -1;
}

export interface TacticalUnitStepInput {
  readonly x: number;
  readonly z: number;
  readonly targetX: number;
  readonly targetZ: number;
  readonly yaw: number;
  readonly speed: number;
  readonly dtSec: number;
  readonly unitIndex: number;
  readonly unitRadius: number;
  readonly separationRadius: number;
  readonly separationWeight?: number;
  readonly avoidWeight?: number;
  readonly lookAheadDist?: number;
  readonly clearancePadding?: number;
  readonly mapRadius?: number;
  readonly arriveDist?: number;
  readonly obstacles?: ReadonlyArray<NavObstacleCircle> | null;
  readonly grid?: CrowdSpatialGrid | null;
}

export interface CrowdNavUnitStepOut {
  x: number;
  z: number;
  yaw: number;
  movedDist: number;
  avoidedObstacle: boolean;
  collidedObstacle: boolean;
  clampedToMap: boolean;
  neighborCount: number;
}

export const DEFAULT_SAFE_MAP_RADIUS = 960;
const GOLDEN_ANGLE_RAD = 2.399963229728653;
const EPS = 1e-6;

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function createCrowdSteerOut(): CrowdSteerOut {
  return {
    steerX: 0,
    steerZ: 0,
    avoided: false,
    nearestObstacleDist: Number.POSITIVE_INFINITY,
  };
}

export function createCrowdSeparationOut(): CrowdSeparationOut {
  return {
    sepX: 0,
    sepZ: 0,
    neighborCount: 0,
  };
}

export function createCrowdPositionOut(): CrowdPositionOut {
  return {
    x: 0,
    z: 0,
    collided: false,
    clampedToMap: false,
  };
}

export function createCrowdNavUnitStepOut(): CrowdNavUnitStepOut {
  return {
    x: 0,
    z: 0,
    yaw: 0,
    movedDist: 0,
    avoidedObstacle: false,
    collidedObstacle: false,
    clampedToMap: false,
    neighborCount: 0,
  };
}

/**
 * Allocates a reusable spatial hash grid for O(N) neighborhood queries with O(active) reset.
 */
export function createCrowdSpatialGrid(
  capacity = 64,
  cellSize = 24,
  gridDim = 96,
): CrowdSpatialGrid {
  const safeCap = Math.max(1, Math.min(4096, Math.floor(finiteOr(capacity, 64))));
  const safeCellSize = clamp(finiteOr(cellSize, 24), 1, 512);
  const safeDim = Math.max(4, Math.min(256, Math.floor(finiteOr(gridDim, 96))));
  const cellCount = safeDim * safeDim;
  const cellHeads = new Int32Array(cellCount);
  cellHeads.fill(-1);
  const nextAgent = new Int32Array(safeCap);
  nextAgent.fill(-1);
  const touchedCells = new Int32Array(safeCap);

  return {
    capacity: safeCap,
    gridDim: safeDim,
    cellSize: safeCellSize,
    invCellSize: 1 / safeCellSize,
    halfWorldExtent: safeDim * safeCellSize * 0.5,
    cellHeads,
    nextAgent,
    posX: new Float32Array(safeCap),
    posZ: new Float32Array(safeCap),
    touchedCells,
    touchedCount: 0,
  };
}

/**
 * Resets only the cells written in the previous tick (strictly zero-allocation).
 */
export function resetCrowdSpatialGrid(grid: CrowdSpatialGrid): void {
  const heads = grid.cellHeads;
  const touched = grid.touchedCells;
  const count = grid.touchedCount;
  for (let i = 0; i < count; i += 1) {
    heads[touched[i]] = -1;
  }
  grid.touchedCount = 0;
}

function toGridCoord(value: number, grid: CrowdSpatialGrid): number {
  const raw = Math.floor((value + grid.halfWorldExtent) * grid.invCellSize);
  if (raw < 0) return 0;
  if (raw >= grid.gridDim) return grid.gridDim - 1;
  return raw;
}

/**
 * Inserts an agent position into the spatial grid in-place (zero allocations).
 */
export function insertCrowdAgentInPlace(
  grid: CrowdSpatialGrid,
  agentIndex: number,
  x: number,
  z: number,
): boolean {
  if (agentIndex < 0 || agentIndex >= grid.capacity) return false;
  const sx = finiteOr(x, 0);
  const sz = finiteOr(z, 0);
  const gx = toGridCoord(sx, grid);
  const gz = toGridCoord(sz, grid);
  const cellIdx = gz * grid.gridDim + gx;

  grid.posX[agentIndex] = sx;
  grid.posZ[agentIndex] = sz;

  const prevHead = grid.cellHeads[cellIdx];
  if (prevHead === -1 && grid.touchedCount < grid.capacity) {
    grid.touchedCells[grid.touchedCount] = cellIdx;
    grid.touchedCount += 1;
  }
  grid.nextAgent[agentIndex] = prevHead;
  grid.cellHeads[cellIdx] = agentIndex;
  return true;
}

/**
 * Computes soft crowd separation using the pre-built spatial grid (zero allocations).
 * Handles exact overlapping coordinates `(x, z)` deterministically with zero `NaN`.
 */
export function computeCrowdSeparationInPlace(
  grid: CrowdSpatialGrid,
  selfIndex: number,
  x: number,
  z: number,
  sepRadius: number,
  out: CrowdSeparationOut,
): CrowdSeparationOut {
  out.sepX = 0;
  out.sepZ = 0;
  out.neighborCount = 0;

  const sr = clamp(finiteOr(sepRadius, 8), 0.1, 200);
  const sx = finiteOr(x, 0);
  const sz = finiteOr(z, 0);
  const sr2 = sr * sr;
  const cellSpan = Math.max(1, Math.min(4, Math.ceil(sr * grid.invCellSize)));

  const cgx = toGridCoord(sx, grid);
  const cgz = toGridCoord(sz, grid);
  const minGx = Math.max(0, cgx - cellSpan);
  const maxGx = Math.min(grid.gridDim - 1, cgx + cellSpan);
  const minGz = Math.max(0, cgz - cellSpan);
  const maxGz = Math.min(grid.gridDim - 1, cgz + cellSpan);

  let accX = 0;
  let accZ = 0;
  let neighbors = 0;

  for (let gz = minGz; gz <= maxGz; gz += 1) {
    const rowBase = gz * grid.gridDim;
    for (let gx = minGx; gx <= maxGx; gx += 1) {
      let idx = grid.cellHeads[rowBase + gx];
      while (idx !== -1) {
        if (idx !== selfIndex) {
          const dx = sx - grid.posX[idx];
          const dz = sz - grid.posZ[idx];
          const d2 = dx * dx + dz * dz;
          if (d2 < sr2) {
            neighbors += 1;
            if (d2 < 1e-8) {
              // Deterministic opposite separation when two agents occupy the exact same point
              const pairAngle =
                (selfIndex < idx ? 0 : Math.PI) +
                ((Math.min(selfIndex, idx) * 1.13 + Math.max(selfIndex, idx) * 0.47) % (Math.PI * 2));
              accX += Math.cos(pairAngle);
              accZ += Math.sin(pairAngle);
            } else {
              const dist = Math.sqrt(d2);
              const weight = 1 - dist / sr;
              const invDist = weight / dist;
              accX += dx * invDist;
              accZ += dz * invDist;
            }
          }
        }
        idx = grid.nextAgent[idx];
      }
    }
  }

  const mag = Math.hypot(accX, accZ);
  if (mag > 1.5) {
    const scale = 1.5 / mag;
    accX *= scale;
    accZ *= scale;
  }

  out.sepX = Number.isFinite(accX) ? accX : 0;
  out.sepZ = Number.isFinite(accZ) ? accZ : 0;
  out.neighborCount = neighbors;
  return out;
}

/**
 * Computes smooth tangential avoidance steering around circular obstacles (zero allocations).
 * When a unit aims straight at the center of an obstacle, `sideSign` deterministically picks
 * a consistent bypass tangent so the unit flows smoothly around instead of oscillating.
 */
export function computeObstacleAvoidanceSteeringInPlace(
  x: number,
  z: number,
  desiredDirX: number,
  desiredDirZ: number,
  unitRadius: number,
  obstacles: ReadonlyArray<NavObstacleCircle> | null | undefined,
  out: CrowdSteerOut,
  options?: ObstacleAvoidanceOptions,
): CrowdSteerOut {
  out.steerX = 0;
  out.steerZ = 0;
  out.avoided = false;
  out.nearestObstacleDist = Number.POSITIVE_INFINITY;

  if (!obstacles || obstacles.length === 0) return out;

  const sx = finiteOr(x, 0);
  const sz = finiteOr(z, 0);
  let dxDir = finiteOr(desiredDirX, 0);
  let dzDir = finiteOr(desiredDirZ, 1);
  const dirLen = Math.hypot(dxDir, dzDir);
  if (dirLen < EPS) {
    dxDir = 0;
    dzDir = 1;
  } else {
    dxDir /= dirLen;
    dzDir /= dirLen;
  }

  const uR = clamp(finiteOr(unitRadius, 1), 0.05, 50);
  const lookAhead = clamp(finiteOr(options?.lookAheadDist, Math.max(6, uR * 4.5)), 0.5, 160);
  const padding = clamp(finiteOr(options?.clearancePadding, Math.max(1.2, uR * 0.9)), 0.1, 40);
  const weight = clamp(finiteOr(options?.avoidWeight, 1.9), 0, 8);
  const sideBias: 1 | -1 = options?.sideSign === -1 ? -1 : 1;

  let accX = 0;
  let accZ = 0;
  let avoided = false;
  let nearestDist = Number.POSITIVE_INFINITY;

  // Track the single strongest forward-blocking tangent so units never bounce between sides
  let primaryThreatScore = 0;
  let primaryTangX = 0;
  let primaryTangZ = 0;

  for (let i = 0; i < obstacles.length; i += 1) {
    const obs = obstacles[i];
    if (!obs) continue;
    const ox = finiteOr(obs.x, NaN);
    const oz = finiteOr(obs.z, NaN);
    const oR = finiteOr(obs.radius, NaN);
    if (!Number.isFinite(ox) || !Number.isFinite(oz) || !Number.isFinite(oR) || oR <= 0) {
      continue;
    }

    const toObsX = ox - sx;
    const toObsZ = oz - sz;
    const dist = Math.hypot(toObsX, toObsZ);
    const combinedR = uR + oR;
    const surfaceDist = dist - combinedR;
    if (surfaceDist < nearestDist) {
      nearestDist = surfaceDist;
    }

    const influenceR = combinedR + lookAhead + padding;
    if (dist > influenceR) continue;

    // 1) Direct skin repulsion so unit smoothly slides outside clearance shell
    if (dist < combinedR + padding) {
      avoided = true;
      let awayX: number;
      let awayZ: number;
      if (dist < EPS) {
        const escAngle = GOLDEN_ANGLE_RAD * (i + 1) + (sideBias > 0 ? 0 : Math.PI);
        awayX = Math.cos(escAngle);
        awayZ = Math.sin(escAngle);
      } else {
        awayX = -toObsX / dist;
        awayZ = -toObsZ / dist;
      }
      const repStrength = clamp((combinedR + padding - dist) / padding, 0.15, 2.2);
      accX += awayX * repStrength * weight;
      accZ += awayZ * repStrength * weight;
    }

    // 2) Forward corridor look-ahead tangential steering
    const forwardProj = toObsX * dxDir + toObsZ * dzDir;
    if (forwardProj < -combinedR * 0.35 || forwardProj > lookAhead + combinedR) {
      continue;
    }

    const perpDistSigned = dxDir * toObsZ - dzDir * toObsX;
    const absPerp = Math.abs(perpDistSigned);
    const safeCorridor = combinedR + padding;
    if (absPerp >= safeCorridor) continue;

    avoided = true;
    const proxFactor = 1 - Math.max(0, forwardProj) / Math.max(1, lookAhead + combinedR);
    const lateralFactor = 1 - absPerp / safeCorridor;
    const threatScore = (0.35 + proxFactor * 0.95) * (0.45 + lateralFactor * 0.95);

    // Choose tangent away from obstacle center; break exact dead-center ties deterministically
    let turnSign: number;
    if (absPerp < 0.08 * safeCorridor) {
      turnSign = sideBias;
    } else {
      turnSign = perpDistSigned > 0 ? -1 : 1;
    }

    // Left/right perpendicular to travel direction
    const tangX = -dzDir * turnSign;
    const tangZ = dxDir * turnSign;

    if (threatScore > primaryThreatScore) {
      primaryThreatScore = threatScore;
      primaryTangX = tangX;
      primaryTangZ = tangZ;
    }
  }

  if (primaryThreatScore > 0) {
    const tangMag = Math.max(1.15, primaryThreatScore * 1.9) * weight;
    accX += primaryTangX * tangMag;
    accZ += primaryTangZ * tangMag;
  }

  out.steerX = Number.isFinite(accX) ? accX : 0;
  out.steerZ = Number.isFinite(accZ) ? accZ : 0;
  out.avoided = avoided;
  out.nearestObstacleDist = nearestDist;
  return out;
}

/**
 * Clamps a 2D map coordinate to a circular safe radius in-place (zero allocations).
 */
export function clampToSafeMapRadiusInPlace(
  x: number,
  z: number,
  mapRadius: number,
  out: CrowdPositionOut,
): CrowdPositionOut {
  const sx = finiteOr(x, 0);
  const sz = finiteOr(z, 0);
  const maxR = clamp(finiteOr(mapRadius, DEFAULT_SAFE_MAP_RADIUS), 1, 20000);
  const d = Math.hypot(sx, sz);
  if (d > maxR && d > EPS) {
    const scale = maxR / d;
    out.x = sx * scale;
    out.z = sz * scale;
    out.clampedToMap = true;
  } else {
    out.x = sx;
    out.z = sz;
    out.clampedToMap = false;
  }
  return out;
}

/**
 * Deterministically pushes a position strictly outside any overlapping circular obstacle
 * and clamps it to `mapRadius` (zero allocations).
 */
export function resolveObstaclePenetrationInPlace(
  x: number,
  z: number,
  unitRadius: number,
  obstacles: ReadonlyArray<NavObstacleCircle> | null | undefined,
  out: CrowdPositionOut,
  maxIterations = 3,
  mapRadius = DEFAULT_SAFE_MAP_RADIUS,
  tieBreakIndex = 0,
): CrowdPositionOut {
  let px = finiteOr(x, 0);
  let pz = finiteOr(z, 0);
  const uR = clamp(finiteOr(unitRadius, 1), 0.05, 50);
  const iters = Math.max(1, Math.min(6, Math.floor(finiteOr(maxIterations, 3))));
  let collided = false;

  if (obstacles && obstacles.length > 0) {
    for (let it = 0; it < iters; it += 1) {
      let movedInPass = false;
      for (let i = 0; i < obstacles.length; i += 1) {
        const obs = obstacles[i];
        if (!obs) continue;
        const ox = finiteOr(obs.x, NaN);
        const oz = finiteOr(obs.z, NaN);
        const oR = finiteOr(obs.radius, NaN);
        if (!Number.isFinite(ox) || !Number.isFinite(oz) || !Number.isFinite(oR) || oR <= 0) {
          continue;
        }
        const dx = px - ox;
        const dz = pz - oz;
        const minDist = uR + oR;
        const d2 = dx * dx + dz * dz;
        if (d2 >= minDist * minDist) continue;

        collided = true;
        movedInPass = true;
        if (d2 < 1e-8) {
          const escAngle = GOLDEN_ANGLE_RAD * (tieBreakIndex + i + 1);
          px = ox + Math.cos(escAngle) * (minDist + 0.02);
          pz = oz + Math.sin(escAngle) * (minDist + 0.02);
        } else {
          const dist = Math.sqrt(d2);
          const push = (minDist - dist) + 0.01;
          px += (dx / dist) * push;
          pz += (dz / dist) * push;
        }
      }
      if (!movedInPass) break;
    }
  }

  clampToSafeMapRadiusInPlace(px, pz, mapRadius, out);
  out.collided = collided;
  return out;
}

// Pre-allocated internal scratch objects for `stepTacticalCrowdUnitInPlace`
const _navSteerScratch: CrowdSteerOut = createCrowdSteerOut();
const _navSepScratch: CrowdSeparationOut = createCrowdSeparationOut();
const _navPosScratch: CrowdPositionOut = createCrowdPositionOut();

/**
 * Performs a single deterministic, Zero-Allocation tactical navigation step:
 *  seek goal -> tangential obstacle avoidance -> soft crowd separation
 *  -> safe displacement -> penetration resolution -> map-radius clamp.
 */
export function stepTacticalCrowdUnitInPlace(
  input: TacticalUnitStepInput,
  out: CrowdNavUnitStepOut,
): CrowdNavUnitStepOut {
  const sx = finiteOr(input.x, 0);
  const sz = finiteOr(input.z, 0);
  const tx = finiteOr(input.targetX, sx);
  const tz = finiteOr(input.targetZ, sz);
  const prevYaw = finiteOr(input.yaw, 0);
  const speed = clamp(finiteOr(input.speed, 28), 0, 500);
  const dt = clamp(finiteOr(input.dtSec, 0.016), 0, 0.25);
  const unitIdx = Math.max(0, Math.floor(finiteOr(input.unitIndex, 0)));
  const unitR = clamp(finiteOr(input.unitRadius, 1.8), 0.05, 50);
  const sepR = clamp(finiteOr(input.separationRadius, unitR * 3.5), 0.1, 200);
  const sepWeight = clamp(finiteOr(input.separationWeight, 0.85), 0, 6);
  const avoidWeight = clamp(finiteOr(input.avoidWeight, 1.9), 0, 8);
  const mapRadius = clamp(finiteOr(input.mapRadius, DEFAULT_SAFE_MAP_RADIUS), 1, 20000);
  const arriveDist = clamp(finiteOr(input.arriveDist, 0.5), 0.05, 40);

  const toGoalX = tx - sx;
  const toGoalZ = tz - sz;
  const distToGoal = Math.hypot(toGoalX, toGoalZ);

  let dirX = 0;
  let dirZ = 0;
  let wantsMove = false;
  if (distToGoal > arriveDist) {
    dirX = toGoalX / distToGoal;
    dirZ = toGoalZ / distToGoal;
    wantsMove = true;
  }

  let sepX = 0;
  let sepZ = 0;
  let neighborCount = 0;
  if (input.grid) {
    computeCrowdSeparationInPlace(input.grid, unitIdx, sx, sz, sepR, _navSepScratch);
    sepX = _navSepScratch.sepX;
    sepZ = _navSepScratch.sepZ;
    neighborCount = _navSepScratch.neighborCount;
  }

  let avoidX = 0;
  let avoidZ = 0;
  let avoidedObstacle = false;
  if (wantsMove && input.obstacles && input.obstacles.length > 0) {
    const sideSign: 1 | -1 = (unitIdx & 1) === 0 ? 1 : -1;
    computeObstacleAvoidanceSteeringInPlace(
      sx,
      sz,
      dirX,
      dirZ,
      unitR,
      input.obstacles,
      _navSteerScratch,
      {
        lookAheadDist: input.lookAheadDist ?? Math.max(8, unitR * 4.5),
        clearancePadding: input.clearancePadding ?? Math.max(1.5, unitR * 1.15),
        avoidWeight,
        sideSign,
      },
    );
    avoidX = _navSteerScratch.steerX;
    avoidZ = _navSteerScratch.steerZ;
    avoidedObstacle = _navSteerScratch.avoided;
  }

  let nextX = sx;
  let nextZ = sz;

  if (wantsMove) {
    // When several units converge on the same target (e.g., engaging a raid monster),
    // let soft crowd separation dominate within close range so they spread around the target
    // instead of oscillating onto the exact same pixel.
    const crowdNearTargetFactor =
      neighborCount > 0 && distToGoal < sepR * 0.65 ? 1.95 : 1.0;
    const effSepWeight = sepWeight * crowdNearTargetFactor;
    let steerX = dirX + avoidX + sepX * effSepWeight;
    let steerZ = dirZ + avoidZ + sepZ * effSepWeight;
    const steerLen = Math.hypot(steerX, steerZ);
    if (steerLen > EPS) {
      steerX /= steerLen;
      steerZ /= steerLen;
    } else {
      steerX = dirX;
      steerZ = dirZ;
    }

    const stepDist = avoidedObstacle
      ? speed * dt
      : Math.min(distToGoal, speed * dt);
    nextX = sx + steerX * stepDist;
    nextZ = sz + steerZ * stepDist;
  } else if (neighborCount > 0 && (Math.abs(sepX) > 0.01 || Math.abs(sepZ) > 0.01)) {
    // Soft idle crowd push so fighters/hunters don't stack on the exact same pixel
    const pushStep = Math.min(speed * 0.5, 18) * sepWeight * dt;
    nextX = sx + sepX * pushStep;
    nextZ = sz + sepZ * pushStep;
  }

  resolveObstaclePenetrationInPlace(
    nextX,
    nextZ,
    unitR,
    input.obstacles,
    _navPosScratch,
    3,
    mapRadius,
    unitIdx,
  );

  const fx = _navPosScratch.x;
  const fz = _navPosScratch.z;
  const movedDx = fx - sx;
  const movedDz = fz - sz;
  const movedDist = Math.hypot(movedDx, movedDz);

  out.x = Number.isFinite(fx) ? fx : 0;
  out.z = Number.isFinite(fz) ? fz : 0;
  out.movedDist = Number.isFinite(movedDist) ? movedDist : 0;
  out.yaw = wantsMove && movedDist > 0.05 ? Math.atan2(movedDx, movedDz) : prevYaw;
  out.avoidedObstacle = avoidedObstacle;
  out.collidedObstacle = _navPosScratch.collided;
  out.clampedToMap = _navPosScratch.clampedToMap;
  out.neighborCount = neighborCount;
  return out;
}

/**
 * Pure, immutable-friendly single-step navigation helper for raid monster waves
 * (outside the tight `useFrame` loop). Prevents stacking and steers smoothly around
 * village walls/buildings while guarding `NaN`/`Infinity` and safe map radius.
 */
const _monsterInfluenceBiasScratch: InfluenceTargetPointOut = createInfluenceTargetPointOut();

export function resolveRaidMonsterNavStep(params: {
  readonly x: number;
  readonly z: number;
  readonly targetX: number;
  readonly targetZ: number;
  readonly stepSize: number;
  readonly monsterIndex: number;
  readonly monsterRadius?: number;
  readonly peers?: ReadonlyArray<{ readonly x: number; readonly z: number }>;
  readonly obstacles?: ReadonlyArray<NavObstacleCircle> | null;
  readonly mapRadius?: number;
  /** Optional 32×32 Spatial Influence Map so raiders favor prosperous, weakly-defended lanes. */
  readonly influenceMap?: SpatialInfluenceMapBuffer | null;
  /** Gentle bias weight in [0, 0.65] (default 0.35) preserving forward pressure toward target. */
  readonly influenceWeight?: number;
}): { readonly x: number; readonly z: number; readonly avoided: boolean } {
  const safeRadius = clamp(finiteOr(params.monsterRadius, 5.2), 0.5, 40);
  const safeMapR = clamp(finiteOr(params.mapRadius, 760), 10, 20000);
  const peers = params.peers;
  let sepX = 0;
  let sepZ = 0;
  if (peers && peers.length > 0) {
    const sx = finiteOr(params.x, 0);
    const sz = finiteOr(params.z, 0);
    const sepR = safeRadius * 3.2;
    const sepR2 = sepR * sepR;
    for (let i = 0; i < peers.length; i += 1) {
      if (i === params.monsterIndex) continue;
      const p = peers[i];
      if (!p) continue;
      const dx = sx - finiteOr(p.x, sx);
      const dz = sz - finiteOr(p.z, sz);
      const d2 = dx * dx + dz * dz;
      if (d2 >= sepR2) continue;
      if (d2 < 1e-8) {
        const ang = GOLDEN_ANGLE_RAD * (params.monsterIndex + i + 1);
        sepX += Math.cos(ang);
        sepZ += Math.sin(ang);
      } else {
        const d = Math.sqrt(d2);
        const w = 1 - d / sepR;
        sepX += (dx / d) * w;
        sepZ += (dz / d) * w;
      }
    }
  }

  const dx = finiteOr(params.targetX, params.x) - finiteOr(params.x, 0);
  const dz = finiteOr(params.targetZ, params.z) - finiteOr(params.z, 0);
  const dist = Math.hypot(dx, dz);
  const dirX = dist > EPS ? dx / dist : 0;
  const dirZ = dist > EPS ? dz / dist : 1;

  const steerOut = createCrowdSteerOut();
  computeObstacleAvoidanceSteeringInPlace(
    params.x,
    params.z,
    dirX,
    dirZ,
    safeRadius,
    params.obstacles,
    steerOut,
    {
      lookAheadDist: Math.max(24, safeRadius * 5.0),
      clearancePadding: Math.max(6, safeRadius * 1.1),
      avoidWeight: 2.0,
      sideSign: (params.monsterIndex & 1) === 0 ? 1 : -1,
    },
  );

  let infX = 0;
  let infZ = 0;
  if (params.influenceMap) {
    const infWeight = clamp(finiteOr(params.influenceWeight, 0.35), 0, 0.65);
    if (infWeight > 0) {
      computeInfluenceSteerBiasInto(
        params.influenceMap,
        params.x,
        params.z,
        Math.max(96, safeRadius * 24),
        'raid_monster',
        _monsterInfluenceBiasScratch,
      );
      if (_monsterInfluenceBiasScratch.found) {
        infX = _monsterInfluenceBiasScratch.x * infWeight;
        infZ = _monsterInfluenceBiasScratch.z * infWeight;
      }
    }
  }

  let mx = dirX + steerOut.steerX + sepX * 0.7 + infX;
  let mz = dirZ + steerOut.steerZ + sepZ * 0.7 + infZ;
  const mLen = Math.hypot(mx, mz);
  if (mLen > EPS) {
    mx /= mLen;
    mz /= mLen;
  } else {
    mx = dirX;
    mz = dirZ;
  }

  const step = Math.max(0, finiteOr(params.stepSize, 14.5));
  const rawX = finiteOr(params.x, 0) + mx * step;
  const rawZ = finiteOr(params.z, 0) + mz * step;

  const posOut = createCrowdPositionOut();
  resolveObstaclePenetrationInPlace(
    rawX,
    rawZ,
    safeRadius,
    params.obstacles,
    posOut,
    3,
    safeMapR,
    params.monsterIndex,
  );

  return {
    x: posOut.x,
    z: posOut.z,
    avoided: steerOut.avoided || posOut.collided,
  };
}
