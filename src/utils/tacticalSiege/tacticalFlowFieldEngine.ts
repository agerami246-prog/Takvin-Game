/**
 * @file tacticalFlowFieldEngine.ts
 * @description Roadmap 5 — Wave 1, Phase 3 (Global Phase 183/200):
 * Zero-Allocation Flow Field pathfinding & spatial crowd collision solver for up to 500
 * simultaneous units using Structure-of-Arrays (SoA) TypedArrays.
 */

import {
  isSiegeTilePassable,
  type TacticalSiegeMapGrid,
} from './tacticalSiegeMapEngine';

export const TACTICAL_SIEGE_FLOW_STORAGE_PREFIX = 'takvin_tactical_siege_flow_v1_' as const;
export const MAX_TACTICAL_CROWD_UNITS = 500 as const;

const INF_COST = 65535;
const NEIGHBOR_DX = new Int8Array([1, -1, 0, 0]);
const NEIGHBOR_DZ = new Int8Array([0, 0, 1, -1]);

export interface TacticalFlowFieldContext {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  /** Pre-allocated BFS integration cost field */
  readonly costField: Uint16Array;
  /** Pre-allocated BFS ring queue (cell indices) */
  readonly bfsQueue: Int32Array;
  /** Pre-allocated normalized flow direction per cell */
  readonly flowX: Float32Array;
  readonly flowZ: Float32Array;
  /** Spatial hash head per cell (-1 = empty) for O(N) zero-alloc separation */
  readonly spatialHead: Int16Array;
  /** Spatial hash next pointer per unit (-1 = end) */
  readonly spatialNext: Int16Array;
  /** SoA unit buffers (up to 500 units) */
  unitCount: number;
  readonly posX: Float32Array;
  readonly posZ: Float32Array;
  readonly velX: Float32Array;
  readonly velZ: Float32Array;
  readonly facingRad: Float32Array;
  readonly speed: Float32Array;
  readonly radius: Float32Array;
  readonly alive: Uint8Array;
  readonly team: Uint8Array; // 0 = attacker, 1 = defender
  readonly classCode: Uint8Array; // 0..3
  readonly morale: Float32Array;
  lastTargetCellX: number;
  lastTargetCellZ: number;
}

export function createTacticalFlowFieldContext(
  map: TacticalSiegeMapGrid,
  maxUnits: number = MAX_TACTICAL_CROWD_UNITS,
): TacticalFlowFieldContext {
  const cap = Math.max(1, Math.min(MAX_TACTICAL_CROWD_UNITS, Math.floor(maxUnits)));
  const totalCells = map.width * map.height;

  const spatialHead = new Int16Array(totalCells);
  spatialHead.fill(-1);
  const spatialNext = new Int16Array(cap);
  spatialNext.fill(-1);

  return {
    width: map.width,
    height: map.height,
    cellSize: map.cellSize,
    costField: new Uint16Array(totalCells),
    bfsQueue: new Int32Array(totalCells),
    flowX: new Float32Array(totalCells),
    flowZ: new Float32Array(totalCells),
    spatialHead,
    spatialNext,
    unitCount: 0,
    posX: new Float32Array(cap),
    posZ: new Float32Array(cap),
    velX: new Float32Array(cap),
    velZ: new Float32Array(cap),
    facingRad: new Float32Array(cap),
    speed: new Float32Array(cap),
    radius: new Float32Array(cap),
    alive: new Uint8Array(cap),
    team: new Uint8Array(cap),
    classCode: new Uint8Array(cap),
    morale: new Float32Array(cap),
    lastTargetCellX: -1,
    lastTargetCellZ: -1,
  };
}

export function spawnUnitIntoCrowd(
  ctx: TacticalFlowFieldContext,
  x: number,
  z: number,
  team: 0 | 1,
  classCode: 0 | 1 | 2 | 3,
  speed: number,
  radius: number,
  morale = 100,
): number {
  if (ctx.unitCount >= ctx.posX.length) return -1;
  const idx = ctx.unitCount;
  ctx.unitCount += 1;
  ctx.posX[idx] = x;
  ctx.posZ[idx] = z;
  ctx.velX[idx] = 0;
  ctx.velZ[idx] = 0;
  ctx.facingRad[idx] = team === 0 ? Math.PI : 0;
  ctx.speed[idx] = speed;
  ctx.radius[idx] = radius;
  ctx.alive[idx] = 1;
  ctx.team[idx] = team;
  ctx.classCode[idx] = classCode;
  ctx.morale[idx] = morale;
  return idx;
}

/**
 * Recomputes BFS integration field + flow vectors with ZERO heap allocations.
 */
export function recomputeFlowFieldZeroAlloc(
  ctx: TacticalFlowFieldContext,
  map: TacticalSiegeMapGrid,
  targetCellX: number,
  targetCellZ: number,
): boolean {
  const w = ctx.width;
  const h = ctx.height;
  if (targetCellX < 0 || targetCellX >= w || targetCellZ < 0 || targetCellZ >= h) {
    return false;
  }

  const cost = ctx.costField;
  const queue = ctx.bfsQueue;
  const tiles = map.tiles;
  cost.fill(INF_COST);

  const startIdx = targetCellZ * w + targetCellX;
  cost[startIdx] = 0;

  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;

  while (head < tail) {
    const currIdx = queue[head++];
    const cx = currIdx % w;
    const cz = (currIdx - cx) / w;
    const nextCost = cost[currIdx] + 1;

    for (let d = 0; d < 4; d++) {
      const nx = cx + NEIGHBOR_DX[d];
      const nz = cz + NEIGHBOR_DZ[d];
      if (nx < 0 || nx >= w || nz < 0 || nz >= h) continue;
      const nIdx = nz * w + nx;
      if (!isSiegeTilePassable(tiles[nIdx])) continue;
      if (nextCost < cost[nIdx]) {
        cost[nIdx] = nextCost;
        queue[tail++] = nIdx;
      }
    }
  }

  // Compute normalized gradient flow vectors
  const fx = ctx.flowX;
  const fz = ctx.flowZ;
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      const idx = z * w + x;
      let bestCost = cost[idx];
      let bestDx = 0;
      let bestDz = 0;
      if (bestCost < INF_COST && bestCost > 0) {
        for (let d = 0; d < 4; d++) {
          const nx = x + NEIGHBOR_DX[d];
          const nz = z + NEIGHBOR_DZ[d];
          if (nx < 0 || nx >= w || nz < 0 || nz >= h) continue;
          const nCost = cost[nz * w + nx];
          if (nCost < bestCost) {
            bestCost = nCost;
            bestDx = NEIGHBOR_DX[d];
            bestDz = NEIGHBOR_DZ[d];
          }
        }
      }
      fx[idx] = bestDx;
      fz[idx] = bestDz;
    }
  }

  ctx.lastTargetCellX = targetCellX;
  ctx.lastTargetCellZ = targetCellZ;
  return true;
}

/**
 * Steps up to 500 units using Fixed Timestep Flow Field steering + O(N) spatial-hash separation.
 * Strictly Zero-Allocation inside the loop.
 */
export function stepCrowdZeroAlloc(
  ctx: TacticalFlowFieldContext,
  map: TacticalSiegeMapGrid,
  dtSecInput: number,
): number {
  const dt = Number.isFinite(dtSecInput) ? Math.max(0.001, Math.min(0.05, dtSecInput)) : 0.016;
  const w = ctx.width;
  const h = ctx.height;
  const cellSize = ctx.cellSize;
  const invCell = 1 / cellSize;
  const maxWorldX = w * cellSize - 0.5;
  const maxWorldZ = h * cellSize - 0.5;
  const n = ctx.unitCount;

  // 1. Rebuild spatial hash linked list (zero alloc)
  const head = ctx.spatialHead;
  const next = ctx.spatialNext;
  head.fill(-1);

  for (let i = 0; i < n; i++) {
    if (ctx.alive[i] === 0) continue;
    let cx = Math.floor(ctx.posX[i] * invCell);
    let cz = Math.floor(ctx.posZ[i] * invCell);
    if (cx < 0) cx = 0;
    else if (cx >= w) cx = w - 1;
    if (cz < 0) cz = 0;
    else if (cz >= h) cz = h - 1;
    const cellIdx = cz * w + cx;
    next[i] = head[cellIdx];
    head[cellIdx] = i;
  }

  // 2. Steer along Flow Field + separate from neighbors in 3x3 cells
  let activeMoved = 0;
  for (let i = 0; i < n; i++) {
    if (ctx.alive[i] === 0) continue;
    const px = ctx.posX[i];
    const pz = ctx.posZ[i];
    const rA = ctx.radius[i];

    let cx = Math.floor(px * invCell);
    let cz = Math.floor(pz * invCell);
    if (cx < 0) cx = 0;
    else if (cx >= w) cx = w - 1;
    if (cz < 0) cz = 0;
    else if (cz >= h) cz = h - 1;

    const cellIdx = cz * w + cx;
    let steerX = ctx.flowX[cellIdx];
    let steerZ = ctx.flowZ[cellIdx];

    // Routed units retreat south (+Z)
    if (ctx.morale[i] < 25) {
      steerX = 0;
      steerZ = ctx.team[i] === 0 ? 1 : -1;
    }

    // Neighbor separation
    let sepX = 0;
    let sepZ = 0;
    for (let dz = -1; dz <= 1; dz++) {
      const nz = cz + dz;
      if (nz < 0 || nz >= h) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx;
        if (nx < 0 || nx >= w) continue;
        let j = head[nz * w + nx];
        while (j !== -1) {
          if (j !== i && ctx.alive[j] !== 0) {
            const diffX = px - ctx.posX[j];
            const diffZ = pz - ctx.posZ[j];
            const minDist = rA + ctx.radius[j];
            const distSq = diffX * diffX + diffZ * diffZ;
            if (distSq > 0.0001 && distSq < minDist * minDist) {
              const dist = Math.sqrt(distSq);
              const push = (minDist - dist) / minDist;
              sepX += (diffX / dist) * push * 1.4;
              sepZ += (diffZ / dist) * push * 1.4;
            }
          }
          j = next[j];
        }
      }
    }

    let dirX = steerX + sepX;
    let dirZ = steerZ + sepZ;
    const lenSq = dirX * dirX + dirZ * dirZ;
    if (lenSq > 0.0001) {
      const invLen = 1 / Math.sqrt(lenSq);
      dirX *= invLen;
      dirZ *= invLen;
      const spd = ctx.speed[i];
      const nextX = Math.max(0.5, Math.min(maxWorldX, px + dirX * spd * dt));
      const nextZ = Math.max(0.5, Math.min(maxWorldZ, pz + dirZ * spd * dt));
      const nextCellX = Math.min(w - 1, Math.max(0, Math.floor(nextX * invCell)));
      const nextCellZ = Math.min(h - 1, Math.max(0, Math.floor(nextZ * invCell)));

      if (isSiegeTilePassable(map.tiles[nextCellZ * w + nextCellX])) {
        ctx.posX[i] = nextX;
        ctx.posZ[i] = nextZ;
        ctx.velX[i] = dirX * spd;
        ctx.velZ[i] = dirZ * spd;
        ctx.facingRad[i] = Math.atan2(dirX, dirZ);
        activeMoved += 1;
      } else {
        ctx.velX[i] = 0;
        ctx.velZ[i] = 0;
      }
    }
  }

  return activeMoved;
}

/**
 * Packs compact per-unit render state (x, z, facingRad, classCode) into a flat Float32Array
 * (stride = 4 floats per unit) for direct consumption by Wave 3 InstancedMesh renderer.
 */
export function packCrowdRenderBufferInto(
  ctx: TacticalFlowFieldContext,
  outBuffer: Float32Array,
): number {
  const maxEntries = Math.floor(outBuffer.length / 4);
  let written = 0;
  for (let i = 0; i < ctx.unitCount && written < maxEntries; i++) {
    if (ctx.alive[i] === 0) continue;
    const base = written * 4;
    outBuffer[base] = ctx.posX[i];
    outBuffer[base + 1] = ctx.posZ[i];
    outBuffer[base + 2] = ctx.facingRad[i];
    outBuffer[base + 3] = ctx.classCode[i];
    written += 1;
  }
  return written;
}

export function buildTacticalFlowStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_FLOW_STORAGE_PREFIX}${safeId}`;
}
