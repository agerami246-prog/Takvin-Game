/**
 * @file dungeonWfcLayoutEngine.ts
 * @description Pure, deterministic Wave Function Collapse (WFC) dungeon layout engine
 * powered by Uint32Array bitmasks, AC-3 constraint propagation, bounded retries with
 * guaranteed solvable fallback, and BFS connectivity verification.
 *
 * Inspired by Fennec-hub/three-wfc — zero external dependencies, zero window/document/WebGL
 * requirements, zero side effects on import, and < 2ms execution on 5x5 / 7x7 grids.
 */

import type {
  DungeonCreatureProfile,
  DungeonDangerRank,
  DungeonDirection,
  DungeonRoomNode,
  DungeonRoomType,
  MultiRoomDungeonMap,
} from './multiRoomDungeonGenerator';

// ---------------------------------------------------------------------------
// 4-Directional Bitmask Constants (N / E / S / W)
// ---------------------------------------------------------------------------

export const WFC_DIR_N = 1 << 0; // 1 (y - 1)
export const WFC_DIR_E = 1 << 1; // 2 (x + 1)
export const WFC_DIR_S = 1 << 2; // 4 (y + 1)
export const WFC_DIR_W = 1 << 3; // 8 (x - 1)

export const WFC_DIRECTIONS: readonly DungeonDirection[] = ['N', 'E', 'S', 'W'] as const;
export const WFC_DIR_BITS = new Uint32Array([WFC_DIR_N, WFC_DIR_E, WFC_DIR_S, WFC_DIR_W]);
export const WFC_OPP_BITS = new Uint32Array([WFC_DIR_S, WFC_DIR_W, WFC_DIR_N, WFC_DIR_E]);
export const WFC_DIR_DX = new Int32Array([0, 1, 0, -1]);
export const WFC_DIR_DY = new Int32Array([-1, 0, 1, 0]);
export const WFC_OPP_DIR_INDEX = new Uint32Array([2, 3, 0, 1]);

// Canonical tile types (10 distinct semantic dungeon tiles)
export type WfcTileType =
  | 'solid_wall'
  | 'corridor_ns'
  | 'corridor_ew'
  | 'corner'
  | 't_junction'
  | 'cross_hall'
  | 'entry_chamber'
  | 'treasure_alcove'
  | 'shrine_rest'
  | 'boss_sanctum';

export const WFC_CANONICAL_TILE_TYPES: readonly WfcTileType[] = [
  'solid_wall',
  'corridor_ns',
  'corridor_ew',
  'corner',
  't_junction',
  'cross_hall',
  'entry_chamber',
  'treasure_alcove',
  'shrine_rest',
  'boss_sanctum',
] as const;

export type WfcGridSize = 5 | 7;
export type WfcRotationDeg = 0 | 90 | 180 | 270;

export interface WfcPrototypeRule {
  readonly id: number;
  readonly tileType: WfcTileType;
  readonly openMask: number;
  readonly rotationDeg: WfcRotationDeg;
  readonly weight: number;
}

/**
 * 16 base structural prototypes encoded inside bits 0..15 of a single Uint32Array cell mask.
 * Keeping structural prototypes in a 32-bit mask allows O(1) bitwise compatibility checks.
 * Semantic special tiles (`entry_chamber`, `treasure_alcove`, `shrine_rest`, `boss_sanctum`)
 * overlay exact matching openMasks after the structural WFC collapse passes BFS validation.
 */
export const WFC_PROTOTYPE_RULES: readonly WfcPrototypeRule[] = [
  // 0: solid_wall (no openings)
  { id: 0, tileType: 'solid_wall', openMask: 0, rotationDeg: 0, weight: 2.2 },
  // 1: corridor_ns (N|S)
  { id: 1, tileType: 'corridor_ns', openMask: WFC_DIR_N | WFC_DIR_S, rotationDeg: 0, weight: 2.8 },
  // 2: corridor_ew (E|W)
  { id: 2, tileType: 'corridor_ew', openMask: WFC_DIR_E | WFC_DIR_W, rotationDeg: 90, weight: 2.8 },
  // 3..6: corner (2 perpendicular openings)
  { id: 3, tileType: 'corner', openMask: WFC_DIR_N | WFC_DIR_E, rotationDeg: 0, weight: 2.2 },
  { id: 4, tileType: 'corner', openMask: WFC_DIR_E | WFC_DIR_S, rotationDeg: 90, weight: 2.2 },
  { id: 5, tileType: 'corner', openMask: WFC_DIR_S | WFC_DIR_W, rotationDeg: 180, weight: 2.2 },
  { id: 6, tileType: 'corner', openMask: WFC_DIR_W | WFC_DIR_N, rotationDeg: 270, weight: 2.2 },
  // 7..10: t_junction (3 openings)
  {
    id: 7,
    tileType: 't_junction',
    openMask: WFC_DIR_N | WFC_DIR_E | WFC_DIR_W,
    rotationDeg: 0,
    weight: 1.65,
  },
  {
    id: 8,
    tileType: 't_junction',
    openMask: WFC_DIR_N | WFC_DIR_E | WFC_DIR_S,
    rotationDeg: 90,
    weight: 1.65,
  },
  {
    id: 9,
    tileType: 't_junction',
    openMask: WFC_DIR_E | WFC_DIR_S | WFC_DIR_W,
    rotationDeg: 180,
    weight: 1.65,
  },
  {
    id: 10,
    tileType: 't_junction',
    openMask: WFC_DIR_N | WFC_DIR_S | WFC_DIR_W,
    rotationDeg: 270,
    weight: 1.65,
  },
  // 11: cross_hall (all 4 openings)
  {
    id: 11,
    tileType: 'cross_hall',
    openMask: WFC_DIR_N | WFC_DIR_E | WFC_DIR_S | WFC_DIR_W,
    rotationDeg: 0,
    weight: 1.15,
  },
  // 12..15: single-opening alcoves (ideal leaves for treasure_alcove / dead-end chambers)
  { id: 12, tileType: 'corridor_ns', openMask: WFC_DIR_N, rotationDeg: 0, weight: 0.9 },
  { id: 13, tileType: 'corridor_ew', openMask: WFC_DIR_E, rotationDeg: 90, weight: 0.9 },
  { id: 14, tileType: 'corridor_ns', openMask: WFC_DIR_S, rotationDeg: 180, weight: 0.9 },
  { id: 15, tileType: 'corridor_ew', openMask: WFC_DIR_W, rotationDeg: 270, weight: 0.9 },
] as const;

export const WFC_PROTOTYPE_COUNT = WFC_PROTOTYPE_RULES.length; // 16
export const WFC_FULL_WAVE_MASK = ((1 << WFC_PROTOTYPE_COUNT) - 1) >>> 0;

// Precomputed compatibility bitmask table: WFC_COMPAT_MASK[protoId * 4 + dirIndex]
// Holds the Uint32 bitmask of all neighbor prototypes allowed in direction `dirIndex`.
export const WFC_COMPAT_MASK = new Uint32Array(WFC_PROTOTYPE_COUNT * 4);
const WFC_PROTO_OPEN_MASKS = new Uint32Array(WFC_PROTOTYPE_COUNT);
const WFC_PROTO_WEIGHTS = new Float32Array(WFC_PROTOTYPE_COUNT);

// Precompute masks closing each border direction (for outer grid edges)
const WFC_BORDER_ALLOWED_MASK = new Uint32Array(4);

(() => {
  for (let p = 0; p < WFC_PROTOTYPE_COUNT; p += 1) {
    const rule = WFC_PROTOTYPE_RULES[p];
    WFC_PROTO_OPEN_MASKS[p] = rule.openMask;
    WFC_PROTO_WEIGHTS[p] = rule.weight;
  }

  for (let dir = 0; dir < 4; dir += 1) {
    const dirBit = WFC_DIR_BITS[dir];
    const oppBit = WFC_OPP_BITS[dir];
    let borderMask = 0;

    for (let p = 0; p < WFC_PROTOTYPE_COUNT; p += 1) {
      const pOpen = (WFC_PROTO_OPEN_MASKS[p] & dirBit) !== 0;
      if (!pOpen) {
        borderMask |= 1 << p;
      }

      let allowed = 0;
      for (let q = 0; q < WFC_PROTOTYPE_COUNT; q += 1) {
        const qOpen = (WFC_PROTO_OPEN_MASKS[q] & oppBit) !== 0;
        if (pOpen === qOpen) {
          allowed |= 1 << q;
        }
      }
      WFC_COMPAT_MASK[p * 4 + dir] = allowed >>> 0;
    }

    WFC_BORDER_ALLOWED_MASK[dir] = borderMask >>> 0;
  }
})();

// ---------------------------------------------------------------------------
// Public Output Interfaces
// ---------------------------------------------------------------------------

export interface WfcDungeonCell {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly tileType: WfcTileType;
  readonly prototypeId: number;
  readonly openMask: number;
  readonly rotationDeg: WfcRotationDeg;
  readonly worldX: number;
  readonly worldZ: number;
  readonly walkable: boolean;
  readonly bfsDistance: number;
}

export interface WfcPlacementTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly scaleZ: number;
  readonly tileType?: WfcTileType;
}

export interface WfcTorchSpawn {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly isLeft: boolean;
  readonly hasLight: boolean;
  readonly phase: number;
}

export interface WfcWorldSpawn {
  readonly gridX: number;
  readonly gridY: number;
  readonly worldX: number;
  readonly worldY: number;
  readonly worldZ: number;
  readonly kind: 'entry' | 'enemy' | 'treasure' | 'shrine' | 'boss';
}

export interface WfcBfsConnectivityReport {
  readonly entryToBossConnected: boolean;
  readonly reachableCount: number;
  readonly walkableCount: number;
  readonly shortestPathLength: number;
  readonly validAdjacency: boolean;
  readonly reachableSpecialRooms: {
    readonly entry: boolean;
    readonly shrine: boolean;
    readonly treasure: boolean;
    readonly boss: boolean;
  };
}

export interface DungeonWfcLayoutResult {
  readonly seedKey: string;
  readonly seedHash: number;
  readonly floorLevel: number;
  readonly gridSize: WfcGridSize;
  readonly attemptsUsed: number;
  readonly usedFallback: boolean;
  readonly generationMs: number;
  readonly cells: readonly WfcDungeonCell[];
  readonly waveMasks: Uint32Array;
  readonly tileMaskByCell: Uint32Array;
  readonly entryCell: WfcDungeonCell;
  readonly bossCell: WfcDungeonCell;
  readonly shrineCell: WfcDungeonCell;
  readonly treasureCell: WfcDungeonCell;
  readonly bfsConnectivity: WfcBfsConnectivityReport;
  readonly walls: readonly WfcPlacementTransform[];
  readonly pillars: readonly WfcPlacementTransform[];
  readonly arches: readonly WfcPlacementTransform[];
  readonly torches: readonly WfcTorchSpawn[];
  readonly enemySpawns: readonly WfcWorldSpawn[];
  readonly treasureSpawn: WfcWorldSpawn;
  readonly shrineSpawn: WfcWorldSpawn;
  readonly bossSpawn: WfcWorldSpawn;
}

export interface GenerateDungeonWfcOptions {
  readonly gridSize?: number;
  readonly maxAttempts?: number;
  readonly cellWorldSize?: number;
}

export interface WfcRoomArchitecturePlan {
  readonly columnZList: readonly number[];
  readonly pillarInstances: readonly WfcPlacementTransform[];
  readonly wallBlockInstances: readonly WfcPlacementTransform[];
  readonly archInstances: readonly WfcPlacementTransform[];
  readonly runeBandInstances: readonly WfcPlacementTransform[];
  readonly mossTuftInstances: readonly WfcPlacementTransform[];
  readonly torchMounts: readonly WfcTorchSpawn[];
  readonly brazierOffset: { readonly x: number; readonly z: number };
  readonly chestOffset: { readonly x: number; readonly z: number };
  readonly bossAltarOffset: { readonly x: number; readonly z: number };
  readonly enemyAnchorOffsets: readonly { readonly x: number; readonly z: number }[];
  readonly tileType: WfcTileType;
  readonly isCornerOrJunction: boolean;
}

// ---------------------------------------------------------------------------
// Deterministic Hashing & Mulberry32 PRNG
// ---------------------------------------------------------------------------

function finiteOr(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.floor(finiteOr(value, fallback));
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

export function hashDungeonWfcSeed(input: string): number {
  const safe = typeof input === 'string' && input.length > 0 ? input : 'takvin-wfc-default';
  let hash = 2166136261;
  for (let i = 0; i < safe.length; i += 1) {
    hash ^= safe.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 0x9e3779b9;
}

export function createMulberry32(seed: number): () => number {
  let state = (Number.isFinite(seed) ? Math.floor(seed) : 0x9e3779b9) >>> 0;
  if (state === 0) state = 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const out = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return Number.isFinite(out) ? out : 0.5;
  };
}

function popcount32(v: number): number {
  let x = v >>> 0;
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  x = (x + (x >>> 4)) & 0x0f0f0f0f;
  return ((Math.imul(x, 0x01010101) >>> 24) & 0xff) | 0;
}

function trailingZeroIndex32(mask: number): number {
  const m = mask >>> 0;
  if (m === 0) return -1;
  return 31 - Math.clz32(m & -m);
}

function classifyStructuralOpenMask(openMask: number): {
  tileType: WfcTileType;
  rotationDeg: WfcRotationDeg;
  prototypeId: number;
} {
  const m = openMask & 0x0f;
  for (let i = 0; i < WFC_PROTOTYPE_COUNT; i += 1) {
    if (WFC_PROTO_OPEN_MASKS[i] === m) {
      const rule = WFC_PROTOTYPE_RULES[i];
      return {
        tileType: rule.tileType,
        rotationDeg: rule.rotationDeg,
        prototypeId: rule.id,
      };
    }
  }
  return { tileType: 'solid_wall', rotationDeg: 0, prototypeId: 0 };
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export function resolveWfcGridSize(rawGridSize: unknown, floorLevel: number): WfcGridSize {
  if (rawGridSize !== undefined && rawGridSize !== null && Number.isFinite(Number(rawGridSize))) {
    const n = Math.floor(Number(rawGridSize));
    return n >= 6 ? 7 : 5;
  }
  return floorLevel >= 4 ? 7 : 5;
}

// ---------------------------------------------------------------------------
// Pre-allocated Scratch Buffers for Solver (Zero Per-Attempt Allocations)
// ---------------------------------------------------------------------------

const MAX_CELLS = 49; // 7x7 max
const _wave = new Uint32Array(MAX_CELLS);
const _propQueue = new Uint16Array(MAX_CELLS * 4);
const _inQueue = new Uint8Array(MAX_CELLS);
const _bfsDist = new Int16Array(MAX_CELLS);
const _bfsQueue = new Uint16Array(MAX_CELLS);
const _candidateIdx = new Uint16Array(MAX_CELLS);
const _protoIdsScratch = new Uint8Array(WFC_PROTOTYPE_COUNT);

function buildNonWallMask(): number {
  return (WFC_FULL_WAVE_MASK & ~1) >>> 0;
}

function buildOpenMaskWithDir(requiredBit: number, forbiddenBit: number): number {
  let mask = 0;
  for (let p = 1; p < WFC_PROTOTYPE_COUNT; p += 1) {
    const om = WFC_PROTO_OPEN_MASKS[p];
    if ((om & requiredBit) !== 0 && (om & forbiddenBit) === 0) {
      mask |= 1 << p;
    }
  }
  return mask >>> 0;
}

function propagateConstraints(gridSize: number, seedCellIdx: number): boolean {
  const totalCells = gridSize * gridSize;
  let head = 0;
  let tail = 0;

  if (seedCellIdx >= 0 && seedCellIdx < totalCells) {
    _propQueue[tail++] = seedCellIdx;
    _inQueue[seedCellIdx] = 1;
  } else {
    for (let i = 0; i < totalCells; i += 1) {
      _propQueue[tail++] = i;
      _inQueue[i] = 1;
    }
  }

  while (head < tail) {
    const idx = _propQueue[head++];
    _inQueue[idx] = 0;
    const cellMask = _wave[idx];
    if (cellMask === 0) return false;

    const x = idx % gridSize;
    const y = (idx - x) / gridSize;

    for (let dir = 0; dir < 4; dir += 1) {
      const nx = x + WFC_DIR_DX[dir];
      const ny = y + WFC_DIR_DY[dir];
      if (nx < 0 || ny < 0 || nx >= gridSize || ny >= gridSize) {
        continue;
      }

      const nIdx = ny * gridSize + nx;
      const oldNeighbor = _wave[nIdx];

      // Union of compatible neighbor prototypes for every remaining bit in `cellMask`
      let allowed = 0;
      let tmp = cellMask;
      while (tmp !== 0) {
        const bitIdx = trailingZeroIndex32(tmp);
        tmp &= tmp - 1;
        allowed |= WFC_COMPAT_MASK[bitIdx * 4 + dir];
      }

      const nextNeighbor = (oldNeighbor & allowed) >>> 0;
      if (nextNeighbor === 0) {
        return false; // Contradiction
      }

      if (nextNeighbor !== oldNeighbor) {
        _wave[nIdx] = nextNeighbor;
        if (_inQueue[nIdx] === 0) {
          _propQueue[tail++] = nIdx;
          _inQueue[nIdx] = 1;
        }
      }
    }
  }

  return true;
}

function runBfsOnMasks(
  gridSize: number,
  openMasks: Uint32Array,
  startIdx: number,
): number {
  const totalCells = gridSize * gridSize;
  for (let i = 0; i < totalCells; i += 1) _bfsDist[i] = -1;
  if (startIdx < 0 || startIdx >= totalCells || openMasks[startIdx] === 0) {
    return 0;
  }

  let head = 0;
  let tail = 0;
  _bfsDist[startIdx] = 0;
  _bfsQueue[tail++] = startIdx;

  while (head < tail) {
    const idx = _bfsQueue[head++];
    const x = idx % gridSize;
    const y = (idx - x) / gridSize;
    const d = _bfsDist[idx];
    const mask = openMasks[idx];

    for (let dir = 0; dir < 4; dir += 1) {
      if ((mask & WFC_DIR_BITS[dir]) === 0) continue;
      const nx = x + WFC_DIR_DX[dir];
      const ny = y + WFC_DIR_DY[dir];
      if (nx < 0 || ny < 0 || nx >= gridSize || ny >= gridSize) continue;
      const nIdx = ny * gridSize + nx;
      if ((openMasks[nIdx] & WFC_OPP_BITS[dir]) === 0) continue;
      if (_bfsDist[nIdx] !== -1) continue;
      _bfsDist[nIdx] = d + 1;
      _bfsQueue[tail++] = nIdx;
    }
  }

  return tail;
}

function verifyAdjacencyMasks(gridSize: number, openMasks: Uint32Array): boolean {
  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      const idx = y * gridSize + x;
      const m = openMasks[idx];
      for (let dir = 0; dir < 4; dir += 1) {
        const hasOpen = (m & WFC_DIR_BITS[dir]) !== 0;
        const nx = x + WFC_DIR_DX[dir];
        const ny = y + WFC_DIR_DY[dir];
        if (nx < 0 || ny < 0 || nx >= gridSize || ny >= gridSize) {
          if (hasOpen) return false;
        } else {
          const nIdx = ny * gridSize + nx;
          const neighborOpen = (openMasks[nIdx] & WFC_OPP_BITS[dir]) !== 0;
          if (hasOpen !== neighborOpen) return false;
        }
      }
    }
  }
  return true;
}

function attemptBitmaskWfcSolve(
  gridSize: number,
  entryIdx: number,
  rng: () => number,
): boolean {
  const totalCells = gridSize * gridSize;
  const center = (gridSize - 1) >> 1;

  // 1) Initialize wave bitmasks and apply outer-border closure constraints
  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      const idx = y * gridSize + x;
      let mask = WFC_FULL_WAVE_MASK;
      if (y === 0) mask &= WFC_BORDER_ALLOWED_MASK[0];
      if (x === gridSize - 1) mask &= WFC_BORDER_ALLOWED_MASK[1];
      if (y === gridSize - 1) mask &= WFC_BORDER_ALLOWED_MASK[2];
      if (x === 0) mask &= WFC_BORDER_ALLOWED_MASK[3];
      _wave[idx] = mask >>> 0;
      _inQueue[idx] = 0;
    }
  }

  // 2) Pin entry chamber opening inward (north) so we always start inside a navigable chamber
  const entryAllowed = (_wave[entryIdx] & buildOpenMaskWithDir(WFC_DIR_N, WFC_DIR_S)) >>> 0;
  _wave[entryIdx] = entryAllowed !== 0 ? entryAllowed : buildNonWallMask() & _wave[entryIdx];

  // Encourage a central spine hub to keep dungeons spacious & richly connected
  const hubIdx = center * gridSize + center;
  const hubPreferred = (1 << 11) | (1 << 7) | (1 << 8) | (1 << 9) | (1 << 10) | (1 << 1);
  if (hubIdx !== entryIdx && (_wave[hubIdx] & hubPreferred) !== 0) {
    _wave[hubIdx] = (_wave[hubIdx] & hubPreferred) >>> 0;
  }

  if (!propagateConstraints(gridSize, -1)) {
    return false;
  }

  // 3) Minimum Entropy Collapse Loop (strictly bounded by totalCells iterations)
  for (let step = 0; step < totalCells; step += 1) {
    let minEntropy = 999;
    let candCount = 0;

    for (let i = 0; i < totalCells; i += 1) {
      const mask = _wave[i];
      if (mask === 0) return false;
      const count = popcount32(mask);
      if (count <= 1) continue;

      if (count < minEntropy) {
        minEntropy = count;
        candCount = 0;
        _candidateIdx[candCount++] = i;
      } else if (count === minEntropy) {
        _candidateIdx[candCount++] = i;
      }
    }

    if (candCount === 0) {
      // Every cell collapsed to 1 prototype!
      return true;
    }

    const chosenCell = _candidateIdx[Math.floor(rng() * candCount)];
    const mask = _wave[chosenCell];

    // Weighted random prototype selection using Mulberry32
    let protoLen = 0;
    let totalWeight = 0;
    let tmp = mask;
    while (tmp !== 0) {
      const p = trailingZeroIndex32(tmp);
      tmp &= tmp - 1;
      _protoIdsScratch[protoLen++] = p;
      // Slightly reduce solid_wall probability on inner cells for richer multi-room dungeons
      const cx = chosenCell % gridSize;
      const cy = (chosenCell - cx) / gridSize;
      const isInterior = cx > 0 && cy > 0 && cx < gridSize - 1 && cy < gridSize - 1;
      const w = p === 0 && isInterior ? WFC_PROTO_WEIGHTS[p] * 0.45 : WFC_PROTO_WEIGHTS[p];
      totalWeight += w;
    }

    let roll = rng() * Math.max(0.0001, totalWeight);
    let chosenProto = _protoIdsScratch[0];
    for (let i = 0; i < protoLen; i += 1) {
      const p = _protoIdsScratch[i];
      const cx = chosenCell % gridSize;
      const cy = (chosenCell - cx) / gridSize;
      const isInterior = cx > 0 && cy > 0 && cx < gridSize - 1 && cy < gridSize - 1;
      const w = p === 0 && isInterior ? WFC_PROTO_WEIGHTS[p] * 0.45 : WFC_PROTO_WEIGHTS[p];
      roll -= w;
      if (roll <= 0) {
        chosenProto = p;
        break;
      }
    }

    _wave[chosenCell] = (1 << chosenProto) >>> 0;
    if (!propagateConstraints(gridSize, chosenCell)) {
      return false;
    }
  }

  // Final sanity check: every cell must be a single bit
  for (let i = 0; i < totalCells; i += 1) {
    if (popcount32(_wave[i]) !== 1) return false;
  }
  return true;
}

/**
 * Guaranteed contradiction-free, BFS-connected fallback generator used only if
 * all bounded WFC attempts hit contradictions or lack enough connected special rooms.
 * Uses Mulberry32 so fallback layouts still vary deterministically per seed.
 */
function buildGuaranteedConnectedMasks(
  gridSize: number,
  openMasks: Uint32Array,
  waveMasks: Uint32Array,
  entryX: number,
  entryY: number,
  rng: () => number,
): void {
  const totalCells = gridSize * gridSize;
  for (let i = 0; i < totalCells; i += 1) openMasks[i] = 0;

  const carveEdge = (x1: number, y1: number, x2: number, y2: number): void => {
    const i1 = y1 * gridSize + x1;
    const i2 = y2 * gridSize + x2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (dy === -1 && dx === 0) {
      openMasks[i1] |= WFC_DIR_N;
      openMasks[i2] |= WFC_DIR_S;
    } else if (dy === 1 && dx === 0) {
      openMasks[i1] |= WFC_DIR_S;
      openMasks[i2] |= WFC_DIR_N;
    } else if (dx === 1 && dy === 0) {
      openMasks[i1] |= WFC_DIR_E;
      openMasks[i2] |= WFC_DIR_W;
    } else if (dx === -1 && dy === 0) {
      openMasks[i1] |= WFC_DIR_W;
      openMasks[i2] |= WFC_DIR_E;
    }
  };

  // Carve guaranteed spine from entry (bottom) to boss (top) with deterministic bends
  let cx = entryX;
  let cy = entryY;
  const bossX = Math.max(0, Math.min(gridSize - 1, entryX + (rng() < 0.33 ? -1 : rng() < 0.66 ? 1 : 0)));
  while (cy > 0) {
    const goHorizontal =
      cx !== bossX && (cy === 1 || rng() < 0.36);
    if (goHorizontal) {
      const nx = cx + (bossX > cx ? 1 : -1);
      carveEdge(cx, cy, nx, cy);
      cx = nx;
    } else {
      const ny = cy - 1;
      carveEdge(cx, cy, cx, ny);
      cy = ny;
    }
  }
  while (cx !== bossX) {
    const nx = cx + (bossX > cx ? 1 : -1);
    carveEdge(cx, 0, nx, 0);
    cx = nx;
  }

  // Add side alcoves / branches (left & right wings) for treasure_alcove and shrine_rest
  const targetMinRooms = gridSize === 7 ? 12 : 8;
  let carvedCount = 0;
  for (let i = 0; i < totalCells; i += 1) {
    if (openMasks[i] !== 0) carvedCount += 1;
  }

  for (let guard = 0; guard < 40 && carvedCount < targetMinRooms; guard += 1) {
    const pickIdx = Math.floor(rng() * totalCells);
    if (openMasks[pickIdx] === 0) continue;
    const px = pickIdx % gridSize;
    const py = (pickIdx - px) / gridSize;
    const dirStart = Math.floor(rng() * 4);
    for (let d = 0; d < 4; d += 1) {
      const dir = (dirStart + d) & 3;
      const nx = px + WFC_DIR_DX[dir];
      const ny = py + WFC_DIR_DY[dir];
      if (nx < 0 || ny < 0 || nx >= gridSize || ny >= gridSize) continue;
      const nIdx = ny * gridSize + nx;
      if (openMasks[nIdx] !== 0) continue;
      carveEdge(px, py, nx, ny);
      carvedCount += 1;
      break;
    }
  }

  // Populate final collapsed waveMasks matching exact structural prototypes
  for (let i = 0; i < totalCells; i += 1) {
    const classified = classifyStructuralOpenMask(openMasks[i]);
    waveMasks[i] = (1 << classified.prototypeId) >>> 0;
  }
}

// ---------------------------------------------------------------------------
// Primary Public API: generateDungeonWfcLayout
// ---------------------------------------------------------------------------

export function generateDungeonWfcLayout(
  seed: string | number,
  floorLevel = 1,
  options?: GenerateDungeonWfcOptions,
): DungeonWfcLayoutResult {
  const startTime = nowMs();

  const safeFloor = clampInt(floorLevel, 1, 999, 1);
  const gridSize = resolveWfcGridSize(options?.gridSize, safeFloor);
  const maxAttempts = clampInt(options?.maxAttempts, 1, 24, 8);
  const cellWorldSize = Math.max(4, Math.min(20, finiteOr(options?.cellWorldSize, 10)));
  const rawSeedStr =
    seed === null || seed === undefined || String(seed).trim() === ''
      ? 'dungeon'
      : String(seed).trim();
  const seedKey = `${rawSeedStr}-f${safeFloor}-g${gridSize}`;
  const seedHash = hashDungeonWfcSeed(seedKey);

  const totalCells = gridSize * gridSize;
  const entryX = (gridSize - 1) >> 1;
  const entryY = gridSize - 1;
  const entryIdx = entryY * gridSize + entryX;

  const waveMasks = new Uint32Array(totalCells);
  const tileMaskByCell = new Uint32Array(totalCells);

  let solved = false;
  let usedFallback = false;
  let attemptsUsed = 0;
  let bestBossIdx = -1;
  let bestReachableCount = 0;
  const minRequiredReachable = gridSize === 7 ? 8 : 5;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    attemptsUsed = attempt;
    const attemptRng = createMulberry32((seedHash + Math.imul(attempt, 0x9e3779b1)) >>> 0);
    const collapsedOk = attemptBitmaskWfcSolve(gridSize, entryIdx, attemptRng);
    if (!collapsedOk) continue;

    // Extract openMasks from collapsed waveMasks
    for (let i = 0; i < totalCells; i += 1) {
      const pIdx = trailingZeroIndex32(_wave[i]);
      tileMaskByCell[i] = pIdx >= 0 && pIdx < WFC_PROTOTYPE_COUNT ? WFC_PROTO_OPEN_MASKS[pIdx] : 0;
    }

    if (!verifyAdjacencyMasks(gridSize, tileMaskByCell)) {
      continue;
    }

    const reachableCount = runBfsOnMasks(gridSize, tileMaskByCell, entryIdx);
    if (reachableCount < minRequiredReachable) {
      continue;
    }

    // Choose farthest BFS-reachable cell from entry as boss sanctum
    let farthestIdx = -1;
    let maxDist = -1;
    for (let i = 0; i < totalCells; i += 1) {
      if (i === entryIdx) continue;
      const dist = _bfsDist[i];
      if (dist > maxDist) {
        maxDist = dist;
        farthestIdx = i;
      } else if (dist === maxDist && dist > 0) {
        // Tie-break toward north row (lower y)
        const iy = Math.floor(i / gridSize);
        const by = Math.floor(farthestIdx / gridSize);
        if (iy < by) {
          farthestIdx = i;
        }
      }
    }

    if (farthestIdx >= 0 && maxDist >= 2) {
      for (let i = 0; i < totalCells; i += 1) {
        waveMasks[i] = _wave[i];
      }
      bestBossIdx = farthestIdx;
      bestReachableCount = reachableCount;
      solved = true;
      break;
    }
  }

  if (!solved) {
    usedFallback = true;
    const fallbackRng = createMulberry32((seedHash ^ 0xa5a5a5a5) >>> 0);
    buildGuaranteedConnectedMasks(
      gridSize,
      tileMaskByCell,
      waveMasks,
      entryX,
      entryY,
      fallbackRng,
    );
    bestReachableCount = runBfsOnMasks(gridSize, tileMaskByCell, entryIdx);
    let maxDist = -1;
    for (let i = 0; i < totalCells; i += 1) {
      if (i === entryIdx) continue;
      const d = _bfsDist[i];
      if (d > maxDist) {
        maxDist = d;
        bestBossIdx = i;
      }
    }
    if (bestBossIdx < 0) {
      bestBossIdx = Math.max(0, entryIdx - gridSize);
    }
  }

  // Final BFS run on finalized tileMaskByCell to populate exact distances
  const finalReachableCount = runBfsOnMasks(gridSize, tileMaskByCell, entryIdx);
  const validAdjacency = verifyAdjacencyMasks(gridSize, tileMaskByCell);

  // Assign semantic special rooms strictly inside BFS-reachable cells
  const reachableIndices: number[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    if (_bfsDist[i] >= 0 && tileMaskByCell[i] !== 0) {
      reachableIndices.push(i);
    }
  }

  const bossDist = Math.max(1, _bfsDist[bestBossIdx]);

  // 1) shrine_rest: reachable cell closest to ~60% of entry->boss distance (not entry or boss)
  let shrineIdx = -1;
  let bestShrineScore = Infinity;
  for (const idx of reachableIndices) {
    if (idx === entryIdx || idx === bestBossIdx) continue;
    const targetDist = Math.max(1, Math.round(bossDist * 0.6));
    const score = Math.abs(_bfsDist[idx] - targetDist) * 10 + (idx % gridSize);
    if (score < bestShrineScore) {
      bestShrineScore = score;
      shrineIdx = idx;
    }
  }
  if (shrineIdx < 0) {
    shrineIdx = reachableIndices.find((i) => i !== entryIdx && i !== bestBossIdx) ?? entryIdx;
  }

  // 2) treasure_alcove: prefer reachable degree-1 leaf (dead-end alcove), else farthest remaining
  let treasureIdx = -1;
  let bestTreasureScore = -1;
  for (const idx of reachableIndices) {
    if (idx === entryIdx || idx === bestBossIdx || idx === shrineIdx) continue;
    const deg = popcount32(tileMaskByCell[idx]);
    const isLeafBonus = deg === 1 ? 100 : deg === 2 ? 25 : 0;
    const score = isLeafBonus + _bfsDist[idx] * 3;
    if (score > bestTreasureScore) {
      bestTreasureScore = score;
      treasureIdx = idx;
    }
  }
  if (treasureIdx < 0) {
    treasureIdx =
      reachableIndices.find((i) => i !== entryIdx && i !== bestBossIdx && i !== shrineIdx) ??
      shrineIdx;
  }

  // Build final WfcDungeonCell array
  const halfSpan = ((gridSize - 1) * cellWorldSize) * 0.5;
  const cells: WfcDungeonCell[] = new Array(totalCells);
  let walkableCount = 0;

  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      const idx = y * gridSize + x;
      const openMask = tileMaskByCell[idx] & 0x0f;
      const walkable = openMask !== 0 && _bfsDist[idx] >= 0;
      if (walkable) walkableCount += 1;

      const structural = classifyStructuralOpenMask(openMask);
      let tileType: WfcTileType = structural.tileType;
      if (idx === entryIdx) tileType = 'entry_chamber';
      else if (idx === bestBossIdx) tileType = 'boss_sanctum';
      else if (idx === shrineIdx) tileType = 'shrine_rest';
      else if (idx === treasureIdx) tileType = 'treasure_alcove';

      cells[idx] = {
        index: idx,
        x,
        y,
        tileType,
        prototypeId: structural.prototypeId,
        openMask,
        rotationDeg: structural.rotationDeg,
        worldX: x * cellWorldSize - halfSpan,
        worldZ: y * cellWorldSize - halfSpan,
        walkable,
        bfsDistance: _bfsDist[idx],
      };
    }
  }

  const entryCell = cells[entryIdx];
  const bossCell = cells[bestBossIdx];
  const shrineCell = cells[shrineIdx];
  const treasureCell = cells[treasureIdx];

  // Extract world placement lists for walls, pillars, arches, torches, and spawns
  const walls: WfcPlacementTransform[] = [];
  const pillars: WfcPlacementTransform[] = [];
  const arches: WfcPlacementTransform[] = [];
  const torches: WfcTorchSpawn[] = [];
  const enemySpawns: WfcWorldSpawn[] = [];
  const propRng = createMulberry32((seedHash ^ 0x5f3759df) >>> 0);

  for (let i = 0; i < totalCells; i += 1) {
    const cell = cells[i];
    if (!cell.walkable) {
      walls.push({
        x: cell.worldX,
        y: 4.5,
        z: cell.worldZ,
        rotY: 0,
        scaleX: cellWorldSize * 0.96,
        scaleY: 9,
        scaleZ: cellWorldSize * 0.96,
        tileType: 'solid_wall',
      });
      continue;
    }

    const halfCell = cellWorldSize * 0.5;
    // Closed edges emit wall segment descriptors
    for (let dir = 0; dir < 4; dir += 1) {
      if ((cell.openMask & WFC_DIR_BITS[dir]) === 0) {
        walls.push({
          x: cell.worldX + WFC_DIR_DX[dir] * (halfCell - 0.35),
          y: 4.2,
          z: cell.worldZ + WFC_DIR_DY[dir] * (halfCell - 0.35),
          rotY: dir === 1 || dir === 3 ? Math.PI * 0.5 : 0,
          scaleX: cellWorldSize * 0.92,
          scaleY: 8.4,
          scaleZ: 0.7,
          tileType: cell.tileType,
        });
      }
    }

    // Corner pillars inside each walkable cell
    pillars.push(
      {
        x: cell.worldX - halfCell + 0.9,
        y: 0,
        z: cell.worldZ - halfCell + 0.9,
        rotY: 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
        tileType: cell.tileType,
      },
      {
        x: cell.worldX + halfCell - 0.9,
        y: 0,
        z: cell.worldZ + halfCell - 0.9,
        rotY: 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
        tileType: cell.tileType,
      },
    );

    if (
      cell.tileType === 'corridor_ns' ||
      cell.tileType === 'corridor_ew' ||
      cell.tileType === 't_junction' ||
      cell.tileType === 'cross_hall'
    ) {
      arches.push({
        x: cell.worldX,
        y: 8.6,
        z: cell.worldZ,
        rotY: cell.tileType === 'corridor_ew' ? Math.PI * 0.5 : 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
        tileType: cell.tileType,
      });
    }

    // Keep torch light budget strictly bounded (max 4 point lights globally)
    torches.push({
      x: cell.worldX - halfCell + 1.2,
      y: 3.3,
      z: cell.worldZ,
      isLeft: true,
      hasLight: torches.length < 4 && (cell.tileType === 'entry_chamber' || cell.tileType === 'boss_sanctum' || cell.tileType === 'shrine_rest' || cell.tileType === 'cross_hall'),
      phase: propRng() * Math.PI * 2,
    });

    if (
      cell.index !== entryIdx &&
      cell.index !== bestBossIdx &&
      cell.index !== shrineIdx &&
      cell.index !== treasureIdx
    ) {
      enemySpawns.push({
        gridX: cell.x,
        gridY: cell.y,
        worldX: cell.worldX,
        worldY: 0,
        worldZ: cell.worldZ,
        kind: 'enemy',
      });
    }
  }

  const treasureSpawn: WfcWorldSpawn = {
    gridX: treasureCell.x,
    gridY: treasureCell.y,
    worldX: treasureCell.worldX,
    worldY: 0,
    worldZ: treasureCell.worldZ,
    kind: 'treasure',
  };

  const shrineSpawn: WfcWorldSpawn = {
    gridX: shrineCell.x,
    gridY: shrineCell.y,
    worldX: shrineCell.worldX,
    worldY: 0,
    worldZ: shrineCell.worldZ,
    kind: 'shrine',
  };

  const bossSpawn: WfcWorldSpawn = {
    gridX: bossCell.x,
    gridY: bossCell.y,
    worldX: bossCell.worldX,
    worldY: 0.28,
    worldZ: bossCell.worldZ,
    kind: 'boss',
  };

  const generationMs = Math.max(0, nowMs() - startTime);

  return {
    seedKey,
    seedHash,
    floorLevel: safeFloor,
    gridSize,
    attemptsUsed,
    usedFallback,
    generationMs,
    cells,
    waveMasks,
    tileMaskByCell,
    entryCell,
    bossCell,
    shrineCell,
    treasureCell,
    bfsConnectivity: {
      entryToBossConnected: bossCell.bfsDistance >= 0 && bestReachableCount > 0,
      reachableCount: finalReachableCount,
      walkableCount,
      shortestPathLength: bossCell.bfsDistance,
      validAdjacency,
      reachableSpecialRooms: {
        entry: entryCell.bfsDistance === 0,
        shrine: shrineCell.bfsDistance >= 0,
        treasure: treasureCell.bfsDistance >= 0,
        boss: bossCell.bfsDistance >= 0,
      },
    },
    walls,
    pillars,
    arches,
    torches,
    enemySpawns,
    treasureSpawn,
    shrineSpawn,
    bossSpawn,
  };
}

// ---------------------------------------------------------------------------
// Per-Room Instanced Architecture Plan for DungeonInterior3D
// (Stays strictly within chamber outer walls & keeps arena combat clear!)
// ---------------------------------------------------------------------------

export function computeWfcRoomArchitecture(
  layout: DungeonWfcLayoutResult,
  roomGridX: number,
  roomGridY: number,
  roomType: DungeonRoomType,
  isLowQuality = false,
): WfcRoomArchitecturePlan {
  const safeGridX = clampInt(roomGridX, 0, layout.gridSize - 1, layout.entryCell.x);
  const safeGridY = clampInt(roomGridY, 0, layout.gridSize - 1, layout.entryCell.y);
  const cell = layout.cells[safeGridY * layout.gridSize + safeGridX] ?? layout.entryCell;
  const rng = createMulberry32(
    (layout.seedHash ^ Math.imul(safeGridX + 13, 0x27d4eb2f) ^ Math.imul(safeGridY + 7, 0x165667b1)) >>>
      0,
  );

  // Choose pillar rhythm from WFC tile archetype (unique feel per corridor/junction/chamber!)
  const isCornerOrJunction =
    cell.tileType === 'corner' ||
    cell.tileType === 't_junction' ||
    cell.tileType === 'cross_hall';

  const baseZRows: number[] =
    cell.tileType === 'boss_sanctum'
      ? [10.8, 4.6, -1.8, -8.2, -13.6]
      : cell.tileType === 'shrine_rest'
        ? [10.0, 3.5, -3.5, -10.5]
        : cell.tileType === 'treasure_alcove'
          ? [9.6, 2.4, -4.8, -12.0]
          : isCornerOrJunction
            ? [10.4, 5.0, -0.4, -5.8, -11.8]
            : [10.5, 4.5, -1.5, -7.5, -13.2];

  // Low-quality / Auto-Lite keeps slightly fewer decorative instances
  const columnZList = isLowQuality && baseZRows.length > 4 ? baseZRows.filter((_, i) => i !== 2) : baseZRows;

  const pillarInstances: WfcPlacementTransform[] = [];
  const runeBandInstances: WfcPlacementTransform[] = [];
  const mossTuftInstances: WfcPlacementTransform[] = [];
  const archInstances: WfcPlacementTransform[] = [];
  const wallBlockInstances: WfcPlacementTransform[] = [];

  for (let rowIdx = 0; rowIdx < columnZList.length; rowIdx += 1) {
    const cz = columnZList[rowIdx];
    const jitterZ = (rng() - 0.5) * 0.32;
    const pz = cz + jitterZ;

    // Slight chamber-wide variation derived from WFC tile rotation
    const xInset =
      cell.tileType === 'corridor_ns' ? 7.15 : cell.tileType === 'cross_hall' ? 7.55 : 7.35;

    for (let side = 0; side < 2; side += 1) {
      const sx = side === 0 ? -xInset : xInset;
      const heightScale = 0.96 + rng() * 0.08;
      pillarInstances.push({
        x: sx,
        y: 0,
        z: pz,
        rotY: rng() * Math.PI * 2,
        scaleX: 0.96 + rng() * 0.08,
        scaleY: heightScale,
        scaleZ: 0.96 + rng() * 0.08,
        tileType: cell.tileType,
      });
      runeBandInstances.push({
        x: sx,
        y: 4.55 * heightScale,
        z: pz,
        rotY: 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
        tileType: cell.tileType,
      });
      if (!isLowQuality) {
        mossTuftInstances.push({
          x: sx + (side === 0 ? 0.85 : -0.85),
          y: 0.16,
          z: pz + (rng() - 0.5) * 0.8,
          rotY: rng() * Math.PI,
          scaleX: 0.82 + rng() * 0.45,
          scaleY: 0.72 + rng() * 0.38,
          scaleZ: 0.82 + rng() * 0.45,
          tileType: cell.tileType,
        });
      }
    }

    // Overhead vaulted arch rib spanning the chamber
    archInstances.push({
      x: 0,
      y: 9.05 + (rowIdx % 2 === 0 ? 0.1 : -0.05),
      z: pz,
      rotY: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      tileType: cell.tileType,
    });
  }

  // WFC decorative architectural wall pilasters / buttresses strictly on outer walls
  // (never protruding into combat arena X in [-6.2, 6.2])
  const buttressCount = isLowQuality ? 4 : 8;
  for (let i = 0; i < buttressCount; i += 1) {
    const isLeft = i % 2 === 0;
    const t = buttressCount > 2 ? Math.floor(i / 2) / Math.max(1, Math.floor(buttressCount / 2) - 1) : 0.5;
    const bz = -13.8 + t * 24.4 + (rng() - 0.5) * 0.6;
    const widthScale = cell.tileType === 'solid_wall' ? 1.2 : 0.85 + rng() * 0.35;
    wallBlockInstances.push({
      x: isLeft ? -8.52 : 8.52,
      y: 1.85 + rng() * 0.35,
      z: bz,
      rotY: 0,
      scaleX: widthScale,
      scaleY: 3.4 + rng() * 1.4,
      scaleZ: 1.15 + rng() * 0.5,
      tileType: cell.tileType,
    });
  }

  // Wall-mounted torch configurations — strictly capped at 4 point lights (zero new point lights!)
  const torchZ =
    columnZList.length >= 4
      ? [columnZList[0], columnZList[1], columnZList[2], columnZList[3]]
      : [10.5, 4.5, -1.5, -7.5];
  const torchMounts: WfcTorchSpawn[] = [];
  let lightsUsed = 0;
  for (let i = 0; i < torchZ.length; i += 1) {
    const tz = torchZ[i];
    const leftLight = (i === 0 || i === 2) && lightsUsed < 4;
    if (leftLight) lightsUsed += 1;
    torchMounts.push({
      x: -6.5,
      y: 3.3,
      z: tz,
      isLeft: true,
      hasLight: leftLight,
      phase: 0.2 + i * 1.35,
    });

    const rightLight = (i === 1 || i === 3) && lightsUsed < 4;
    if (rightLight) lightsUsed += 1;
    torchMounts.push({
      x: 6.5,
      y: 3.3,
      z: tz,
      isLeft: false,
      hasLight: rightLight,
      phase: 1.1 + i * 1.35,
    });
  }

  // Safe, subtle WFC prop offsets for centerpiece room interactables (never clip doors/walls)
  const brazierOffset =
    roomType === 'rest'
      ? {
          x: (rng() - 0.5) * 1.2,
          z: -1.4 + (rng() - 0.5) * 1.0,
        }
      : { x: 0, z: -1.4 };

  const chestOffset =
    roomType === 'treasure'
      ? {
          x: (rng() - 0.5) * 1.3,
          z: -2.6 + (rng() - 0.5) * 1.1,
        }
      : { x: 0, z: -2.6 };

  const bossAltarOffset =
    roomType === 'boss' || roomType === 'secret_boss'
      ? {
          x: 0,
          z: -10.8,
        }
      : { x: 0, z: -10.8 };

  const enemyAnchorOffsets = [
    { x: (rng() - 0.5) * 0.8, z: -0.4 + (rng() - 0.5) * 0.5 },
    { x: (rng() - 0.5) * 0.9, z: 0.3 + (rng() - 0.5) * 0.5 },
    { x: (rng() - 0.5) * 0.8, z: -0.6 + (rng() - 0.5) * 0.4 },
  ];

  return {
    columnZList,
    pillarInstances,
    wallBlockInstances,
    archInstances,
    runeBandInstances,
    mossTuftInstances,
    torchMounts,
    brazierOffset,
    chestOffset,
    bossAltarOffset,
    enemyAnchorOffsets,
    tileType: cell.tileType,
    isCornerOrJunction,
  };
}

// ---------------------------------------------------------------------------
// Seamless Minimap Adapter: WFC Layout -> MultiRoomDungeonMap
// ---------------------------------------------------------------------------

interface WfcCreatureTemplate {
  readonly nameFa: string;
  readonly elementFa: string;
  readonly weaknessFa: string;
  readonly biologyNoteFa: string;
  readonly powerFactor: number;
  readonly possibleDropsFa: readonly string[];
}

const WFC_ROOM_TITLES_FA: Readonly<Record<DungeonRoomType, readonly string[]>> = {
  entrance: ['دروازه ورودی سیاه‌چال', 'تالار آغازین دخمه'],
  corridor: ['دالان سنگی خاموش', 'گذرگاه مه‌آلود', 'معبر چهارسو', 'راهروی مشعل‌ها'],
  combat: ['میدان کمین نگهبانان', 'تالار شکارچیان سایه', 'قرارگاه هیولاهای خفته'],
  treasure: ['خزانه گمشده باستانی', 'انبار عتیقه‌های مهرشده', 'اتاق صندوقچه زرین'],
  trap: ['دهلیز تیغ‌های پنهان', 'تالار تله‌های مکانیکی', 'گذرگاه سنگ‌فرش سمی'],
  rest: ['آتشدان آرامش', 'پناهگاه آتش گرم', 'خلوتگاه امن ماجراجویان'],
  boss: ['تالار فرمانروای سیاه‌چال', 'محراب نگهبان اعظم'],
  secret_boss: ['نهان‌خانه سایه فراموش‌شده', 'تالار مخفی عهد کهن'],
};

const WFC_COMBAT_CREATURES: readonly WfcCreatureTemplate[] = [
  {
    nameFa: 'خزنده سایه‌رو',
    elementFa: 'تاریکی',
    weaknessFa: 'نور و آتش',
    biologyNoteFa: 'پوست این موجود در تاریکی مطلق استتار می‌کند و با لرزش زمین شکار را می‌یابد.',
    powerFactor: 1.0,
    possibleDropsFa: ['چنگال سایه', 'جوهر تاریک', 'سکه کهن'],
  },
  {
    nameFa: 'نگهبان زنگارپوش',
    elementFa: 'فلز',
    weaknessFa: 'صاعقه و اسید',
    biologyNoteFa: 'زره فرسوده‌ای که با هسته جادویی کهن به حرکت درآمده است.',
    powerFactor: 1.12,
    possibleDropsFa: ['تکه زره باستانی', 'هسته آهنین'],
  },
  {
    nameFa: 'شبح خاکستر',
    elementFa: 'آتش',
    weaknessFa: 'یخ و آب',
    biologyNoteFa: 'از بقایای مشعل‌داران گمشده شکل گرفته و موجی از اخگر پراکنده می‌کند.',
    powerFactor: 1.08,
    possibleDropsFa: ['خاکستر جادویی', 'اخگر پایدار'],
  },
];

const WFC_BOSS_CREATURES: readonly WfcCreatureTemplate[] = [
  {
    nameFa: 'تایتان ابسیدین',
    elementFa: 'سنگ و تاریکی',
    weaknessFa: 'نور و ضربه کوبنده',
    biologyNoteFa: 'پیکره عظیم شیشه‌سنگ آتشفشانی که نگهبان تالار پایانی سیاه‌چال است.',
    powerFactor: 2.15,
    possibleDropsFa: ['قلب ابسیدین', 'تاج نگهبان'],
  },
  {
    nameFa: 'اژدهای خاکستر خفته',
    elementFa: 'آتش',
    weaknessFa: 'یخ مطلق و صاعقه',
    biologyNoteFa: 'نفس سوزان آن دالان‌های عمیق را به کوره بدل می‌کند.',
    powerFactor: 2.25,
    possibleDropsFa: ['فلس اژدها', 'گوهر آتشین'],
  },
];

const WFC_SECRET_BOSS_CREATURES: readonly WfcCreatureTemplate[] = [
  {
    nameFa: 'سایه پادشاه فراموش‌شده',
    elementFa: 'خلأ و تاریکی',
    weaknessFa: 'نور خالص',
    biologyNoteFa: 'بازمانده‌ای از عهد کهن پشت دیوارهای شکاف‌دار.',
    powerFactor: 2.6,
    possibleDropsFa: ['تاج گمشده عهد کهن', 'جوهر خلأ'],
  },
];

const WFC_DANGER_RANKS: readonly DungeonDangerRank[] = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];

function buildWfcCreature(
  seedKey: string,
  roomIndex: number,
  creatureIndex: number,
  dungeonLevel: number,
  tpl: WfcCreatureTemplate,
  rng: () => number,
  isBoss = false,
  isSecretBoss = false,
): DungeonCreatureProfile {
  const rankIdx = clampInt(
    Math.floor((dungeonLevel - 1) / 3) + (isSecretBoss ? 2 : isBoss ? 1 : 0),
    0,
    WFC_DANGER_RANKS.length - 1,
    0,
  );
  const variance = 0.92 + rng() * 0.16;
  const power = Math.max(10, Math.round((18 + dungeonLevel * 14) * tpl.powerFactor * variance));
  return {
    id: `${seedKey}-wfc-r${roomIndex}-c${creatureIndex}`,
    nameFa: tpl.nameFa,
    elementFa: tpl.elementFa,
    dangerRank: WFC_DANGER_RANKS[rankIdx],
    weaknessFa: tpl.weaknessFa,
    biologyNoteFa: tpl.biologyNoteFa,
    power,
    ...(isBoss ? { isBoss: true } : {}),
    ...(isSecretBoss ? { isSecretBoss: true } : {}),
    possibleDropsFa: [...tpl.possibleDropsFa],
  };
}

/**
 * Converts a solved `DungeonWfcLayoutResult` directly into a `MultiRoomDungeonMap`
 * so `DungeonMinimapHud`, door portals, combat encounters, rest brazier, treasure room,
 * and boss sanctum stay 100% synchronized with the exact WFC Bitmask grid.
 */
export function buildMultiRoomDungeonMapFromWfc(
  layout: DungeonWfcLayoutResult,
  options?: { readonly hasHotelRumor?: boolean },
): MultiRoomDungeonMap {
  const rng = createMulberry32((layout.seedHash ^ 0x3c6ef372) >>> 0);
  const hasHotelRumor = Boolean(options?.hasHotelRumor);
  const rooms: Record<string, DungeonRoomNode> = {};
  const roomOrder: string[] = [];
  const coordToId = new Map<string, string>();

  // First pass: assign stable IDs to all BFS-reachable walkable WFC cells
  const walkableCells = layout.cells.filter((c) => c.walkable && c.bfsDistance >= 0);
  for (let i = 0; i < walkableCells.length; i += 1) {
    const cell = walkableCells[i];
    const id = `wfc-${cell.x}-${cell.y}`;
    coordToId.set(`${cell.x},${cell.y}`, id);
    roomOrder.push(id);
  }

  const entranceRoomId = coordToId.get(`${layout.entryCell.x},${layout.entryCell.y}`) ?? roomOrder[0];
  const bossRoomId = coordToId.get(`${layout.bossCell.x},${layout.bossCell.y}`) ?? roomOrder[roomOrder.length - 1];
  const shrineRoomId = coordToId.get(`${layout.shrineCell.x},${layout.shrineCell.y}`);
  const treasureRoomId = coordToId.get(`${layout.treasureCell.x},${layout.treasureCell.y}`);

  // Determine combat / trap / corridor roles deterministically for intermediate cells
  const nonSpecialIds = roomOrder.filter(
    (id) => id !== entranceRoomId && id !== bossRoomId && id !== shrineRoomId && id !== treasureRoomId,
  );
  const assignedTypes = new Map<string, DungeonRoomType>();
  assignedTypes.set(entranceRoomId, 'entrance');
  assignedTypes.set(bossRoomId, 'boss');
  if (shrineRoomId && shrineRoomId !== entranceRoomId && shrineRoomId !== bossRoomId) {
    assignedTypes.set(shrineRoomId, 'rest');
  }
  if (
    treasureRoomId &&
    treasureRoomId !== entranceRoomId &&
    treasureRoomId !== bossRoomId &&
    treasureRoomId !== shrineRoomId
  ) {
    assignedTypes.set(treasureRoomId, 'treasure');
  }

  let combatAssigned = 0;
  let trapAssigned = 0;
  for (let i = 0; i < nonSpecialIds.length; i += 1) {
    const id = nonSpecialIds[i];
    if (combatAssigned < 2 && (i === 0 || i === 2 || i === nonSpecialIds.length - 1)) {
      assignedTypes.set(id, 'combat');
      combatAssigned += 1;
    } else if (trapAssigned < 1 && i >= 1) {
      assignedTypes.set(id, 'trap');
      trapAssigned += 1;
    } else {
      const roll = rng();
      if (roll < 0.42) {
        assignedTypes.set(id, 'combat');
        combatAssigned += 1;
      } else if (roll < 0.62) {
        assignedTypes.set(id, 'trap');
        trapAssigned += 1;
      } else {
        assignedTypes.set(id, 'corridor');
      }
    }
  }

  const entranceAdjacent = new Set<string>();
  const entryMask = layout.entryCell.openMask;
  for (let dir = 0; dir < 4; dir += 1) {
    if ((entryMask & WFC_DIR_BITS[dir]) === 0) continue;
    const adjId = coordToId.get(
      `${layout.entryCell.x + WFC_DIR_DX[dir]},${layout.entryCell.y + WFC_DIR_DY[dir]}`,
    );
    if (adjId) entranceAdjacent.add(adjId);
  }

  for (let i = 0; i < walkableCells.length; i += 1) {
    const cell = walkableCells[i];
    const id = coordToId.get(`${cell.x},${cell.y}`)!;
    const type = assignedTypes.get(id) ?? 'corridor';
    const connections: Partial<Record<DungeonDirection, string>> = {};

    for (let dir = 0; dir < 4; dir += 1) {
      if ((cell.openMask & WFC_DIR_BITS[dir]) === 0) continue;
      const nx = cell.x + WFC_DIR_DX[dir];
      const ny = cell.y + WFC_DIR_DY[dir];
      const neighborId = coordToId.get(`${nx},${ny}`);
      if (neighborId) {
        connections[WFC_DIRECTIONS[dir]] = neighborId;
      }
    }

    const titles = WFC_ROOM_TITLES_FA[type];
    const titleFa = titles[Math.floor(rng() * titles.length)] ?? titles[0];
    const creatures: DungeonCreatureProfile[] = [];

    if (type === 'combat') {
      const tpl = WFC_COMBAT_CREATURES[Math.floor(rng() * WFC_COMBAT_CREATURES.length)];
      creatures.push(buildWfcCreature(layout.seedKey, i, 0, layout.floorLevel, tpl, rng));
    } else if (type === 'boss') {
      const tpl = WFC_BOSS_CREATURES[Math.floor(rng() * WFC_BOSS_CREATURES.length)];
      creatures.push(buildWfcCreature(layout.seedKey, i, 0, layout.floorLevel, tpl, rng, true));
    }

    const isEntrance = id === entranceRoomId;
    rooms[id] = {
      id,
      index: i,
      gridX: cell.x,
      gridY: cell.y,
      type,
      titleFa,
      connections,
      discovered: isEntrance || entranceAdjacent.has(id),
      visited: isEntrance,
      cleared: isEntrance,
      ...(type === 'trap' ? { trapDisarmed: false } : {}),
      ...(type === 'treasure' ? { treasureOpened: false } : {}),
      creatures,
    };
  }

  // Optional hidden secret boss room attached to a solid wall cell adjacent to a mid/late room
  let secretBossRoomId: string | null = null;
  for (let i = 0; i < walkableCells.length && !secretBossRoomId; i += 1) {
    const cell = walkableCells[i];
    const hostId = coordToId.get(`${cell.x},${cell.y}`)!;
    if (hostId === entranceRoomId || hostId === bossRoomId) continue;
    if (cell.bfsDistance < 1) continue;

    for (let dir = 0; dir < 4; dir += 1) {
      const nx = cell.x + WFC_DIR_DX[dir];
      const ny = cell.y + WFC_DIR_DY[dir];
      if (nx < 0 || ny < 0 || nx >= layout.gridSize || ny >= layout.gridSize) continue;
      if (coordToId.has(`${nx},${ny}`)) continue;

      const secretId = `wfc-secret-${nx}-${ny}`;
      const oppDir = WFC_DIRECTIONS[WFC_OPP_DIR_INDEX[dir]];
      const dirName = WFC_DIRECTIONS[dir];
      const hostNode = rooms[hostId];
      hostNode.connections[dirName] = secretId;

      rooms[secretId] = {
        id: secretId,
        index: roomOrder.length,
        gridX: nx,
        gridY: ny,
        type: 'secret_boss',
        titleFa: WFC_ROOM_TITLES_FA.secret_boss[0],
        connections: { [oppDir]: hostId },
        isHiddenSecret: !hasHotelRumor,
        discovered: hasHotelRumor,
        visited: false,
        cleared: false,
        creatures: [
          buildWfcCreature(
            layout.seedKey,
            roomOrder.length,
            0,
            layout.floorLevel,
            WFC_SECRET_BOSS_CREATURES[0],
            rng,
            true,
            true,
          ),
        ],
      };
      roomOrder.push(secretId);
      secretBossRoomId = secretId;
      break;
    }
  }

  return {
    seedKey: layout.seedKey,
    dungeonLevel: layout.floorLevel,
    rooms,
    roomOrder,
    currentRoomId: entranceRoomId,
    entranceRoomId,
    bossRoomId,
    secretBossRoomId,
  };
}
