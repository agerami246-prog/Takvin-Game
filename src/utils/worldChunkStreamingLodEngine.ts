/**
 * Stability & UX Overhaul — Phase 29 (Wave 6):
 * 10x World & Late-Game City Chunk/LOD Streaming Engine.
 *
 * Pure, deterministic, SSR/test-safe chunk-streaming and Chebyshev-distance LOD
 * controller with zero side effects on import and zero mandatory `window` / `WebGL`
 * dependencies. All numeric inputs are guarded with `Number.isFinite`.
 */
import { isThermalPresetId, type ThermalPresetId } from './thermalPerformanceEngine';

export type WorldChunkLodTier = 'high' | 'medium' | 'low' | 'unloaded';

export type WorldChunkCoord = {
  readonly cx: number;
  readonly cz: number;
};

export type WorldChunkThermalPolicy = {
  readonly chunkSize: number;
  readonly highRadiusChunks: number;
  readonly mediumRadiusChunks: number;
  readonly lowRadiusChunks: number;
  readonly maxLoadedChunks: number;
  readonly maxActivationsPerFrame: number;
  readonly maxUnloadsPerFrame: number;
};

export type WorldChunkEntry = {
  readonly key: string;
  readonly cx: number;
  readonly cz: number;
  lod: WorldChunkLodTier;
  distanceChebyshev: number;
  lastTouchedTick: number;
};

export type WorldChunkStreamingStats = {
  readonly loadedCount: number;
  readonly highCount: number;
  readonly mediumCount: number;
  readonly lowCount: number;
  readonly totalActivations: number;
  readonly totalUnloads: number;
  readonly pendingActivationCount: number;
  readonly focusChunkKey: string;
};

export type WorldChunkUpdateDelta = {
  readonly activatedKeys: ReadonlyArray<string>;
  readonly unloadedKeys: ReadonlyArray<string>;
  readonly lodChangedKeys: ReadonlyArray<string>;
  readonly stats: WorldChunkStreamingStats;
};

export interface WorldChunkStreamingControllerOptions {
  readonly presetId?: ThermalPresetId;
  readonly worldRadiusChunks?: number;
}

export interface WorldChunkUpdateFocusOptions {
  readonly presetId?: ThermalPresetId;
  readonly onUnloadChunk?: (key: string) => void;
}

export interface WorldChunkStreamingController {
  updateFocus(
    focusX: number,
    focusZ: number,
    options?: WorldChunkUpdateFocusOptions,
  ): WorldChunkUpdateDelta;
  setThermalPreset(presetId?: ThermalPresetId): WorldChunkThermalPolicy;
  getThermalPolicy(): WorldChunkThermalPolicy;
  getChunkLod(cx: number, cz: number): WorldChunkLodTier;
  getLoadedChunks(): ReadonlyArray<WorldChunkEntry>;
  getStats(): WorldChunkStreamingStats;
  disposeAll(onUnloadChunk?: (key: string) => void): number;
}

const DEFAULT_WORLD_CHUNK_SIZE = 32;
const DEFAULT_WORLD_RADIUS_CHUNKS = 12;
const EMPTY_KEYS: ReadonlyArray<string> = Object.freeze([]);

const WORLD_CHUNK_THERMAL_POLICIES: Readonly<
  Record<ThermalPresetId, WorldChunkThermalPolicy>
> = Object.freeze({
  ultra_cool: Object.freeze({
    chunkSize: 32,
    highRadiusChunks: 1,
    mediumRadiusChunks: 2,
    lowRadiusChunks: 3,
    maxLoadedChunks: 25,
    maxActivationsPerFrame: 2,
    maxUnloadsPerFrame: 4,
  }),
  balanced: Object.freeze({
    chunkSize: 32,
    highRadiusChunks: 2,
    mediumRadiusChunks: 3,
    lowRadiusChunks: 5,
    maxLoadedChunks: 64,
    maxActivationsPerFrame: 4,
    maxUnloadsPerFrame: 6,
  }),
  high_quality: Object.freeze({
    chunkSize: 32,
    highRadiusChunks: 3,
    mediumRadiusChunks: 5,
    lowRadiusChunks: 7,
    maxLoadedChunks: 121,
    maxActivationsPerFrame: 6,
    maxUnloadsPerFrame: 8,
  }),
});

interface DesiredChunkCandidate {
  key: string;
  cx: number;
  cz: number;
  lod: Exclude<WorldChunkLodTier, 'unloaded'>;
  distChebyshev: number;
  distSq: number;
}

function normalizeChunkInt(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  const truncated = Math.trunc(value);
  return truncated === 0 ? 0 : truncated;
}

function clampInt(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value === 0 ? 0 : value;
}

function sanitizeNonNegativeFinite(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

/**
 * Resolves the thermal chunk-streaming and Chebyshev LOD policy for a given
 * `ThermalPresetId`, safely falling back to `'balanced'` when omitted or invalid.
 */
export function resolveWorldChunkThermalPolicy(
  presetId?: ThermalPresetId,
): WorldChunkThermalPolicy {
  if (isThermalPresetId(presetId)) {
    return WORLD_CHUNK_THERMAL_POLICIES[presetId];
  }
  return WORLD_CHUNK_THERMAL_POLICIES.balanced;
}

/**
 * Builds the canonical `"{cx}:{cz}"` chunk identifier with safe integer normalization.
 */
export function buildWorldChunkKey(cx: number, cz: number): string {
  return `${normalizeChunkInt(cx)}:${normalizeChunkInt(cz)}`;
}

/**
 * Converts world `(x, z)` coordinates into deterministic integer chunk coordinates,
 * guarding non-finite inputs and invalid/non-positive `chunkSize` (defaults to `32`).
 */
export function worldPosToChunkCoord(
  x: number,
  z: number,
  chunkSize: number = DEFAULT_WORLD_CHUNK_SIZE,
): WorldChunkCoord {
  const safeX = typeof x === 'number' && Number.isFinite(x) ? x : 0;
  const safeZ = typeof z === 'number' && Number.isFinite(z) ? z : 0;
  const safeSize =
    typeof chunkSize === 'number' && Number.isFinite(chunkSize) && chunkSize > 0
      ? chunkSize
      : DEFAULT_WORLD_CHUNK_SIZE;

  const rawCx = Math.floor(safeX / safeSize);
  const rawCz = Math.floor(safeZ / safeSize);
  return {
    cx: rawCx === 0 ? 0 : rawCx,
    cz: rawCz === 0 ? 0 : rawCz,
  };
}

/**
 * Classifies a chunk's LOD tier from chunk-space offsets `(dx, dz)` using
 * Chebyshev distance (`Math.max(Math.abs(dx), Math.abs(dz))`).
 * Non-finite offsets safely resolve to `'unloaded'`.
 */
export function classifyChunkLodByDistance(
  dx: number,
  dz: number,
  policy: WorldChunkThermalPolicy,
): WorldChunkLodTier {
  if (
    typeof dx !== 'number' ||
    typeof dz !== 'number' ||
    !Number.isFinite(dx) ||
    !Number.isFinite(dz)
  ) {
    return 'unloaded';
  }

  const dist = Math.max(Math.abs(dx), Math.abs(dz));
  if (!Number.isFinite(dist)) {
    return 'unloaded';
  }

  const fallback = WORLD_CHUNK_THERMAL_POLICIES.balanced;
  const highR = sanitizeNonNegativeFinite(policy?.highRadiusChunks, fallback.highRadiusChunks);
  const rawMedR = sanitizeNonNegativeFinite(
    policy?.mediumRadiusChunks,
    fallback.mediumRadiusChunks,
  );
  const medR = rawMedR >= highR ? rawMedR : highR;
  const rawLowR = sanitizeNonNegativeFinite(policy?.lowRadiusChunks, fallback.lowRadiusChunks);
  const lowR = rawLowR >= medR ? rawLowR : medR;

  if (dist <= highR) {
    return 'high';
  }
  if (dist <= medR) {
    return 'medium';
  }
  if (dist <= lowR) {
    return 'low';
  }
  return 'unloaded';
}

function compareDesiredClosestFirst(
  a: DesiredChunkCandidate,
  b: DesiredChunkCandidate,
): number {
  if (a.distChebyshev !== b.distChebyshev) {
    return a.distChebyshev - b.distChebyshev;
  }
  if (a.distSq !== b.distSq) {
    return a.distSq - b.distSq;
  }
  if (a.cx !== b.cx) {
    return a.cx - b.cx;
  }
  return a.cz - b.cz;
}

function compareEvictFarthestOldestFirst(a: WorldChunkEntry, b: WorldChunkEntry): number {
  if (a.distanceChebyshev !== b.distanceChebyshev) {
    return b.distanceChebyshev - a.distanceChebyshev;
  }
  if (a.lastTouchedTick !== b.lastTouchedTick) {
    return a.lastTouchedTick - b.lastTouchedTick;
  }
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

/**
 * Creates a deterministic, frame-budgeted chunk-streaming & LOD controller
 * supporting 10x worlds and smooth camera panning without frame-time hitches.
 */
export function createWorldChunkStreamingController(
  options?: WorldChunkStreamingControllerOptions,
): WorldChunkStreamingController {
  const worldRadiusChunks =
    typeof options?.worldRadiusChunks === 'number' &&
    Number.isFinite(options.worldRadiusChunks) &&
    options.worldRadiusChunks >= 0
      ? Math.floor(options.worldRadiusChunks)
      : DEFAULT_WORLD_RADIUS_CHUNKS;

  let activePresetId: ThermalPresetId = isThermalPresetId(options?.presetId)
    ? options.presetId
    : 'balanced';
  let activePolicy: WorldChunkThermalPolicy = resolveWorldChunkThermalPolicy(activePresetId);

  const loaded = new Map<string, WorldChunkEntry>();
  const desiredByKey = new Map<string, DesiredChunkCandidate>();
  const candidatePool: DesiredChunkCandidate[] = [];
  const desiredCandidates: DesiredChunkCandidate[] = [];
  const evictCandidates: WorldChunkEntry[] = [];

  let tick = 0;
  let totalActivations = 0;
  let totalUnloads = 0;
  let pendingActivationCount = 0;
  let focusChunkKey = buildWorldChunkKey(0, 0);

  const acquireCandidateSlot = (index: number): DesiredChunkCandidate => {
    let slot = candidatePool[index];
    if (!slot) {
      slot = {
        key: '0:0',
        cx: 0,
        cz: 0,
        lod: 'low',
        distChebyshev: 0,
        distSq: 0,
      };
      candidatePool[index] = slot;
    }
    return slot;
  };

  const computeStatsSnapshot = (): WorldChunkStreamingStats => {
    let highCount = 0;
    let mediumCount = 0;
    let lowCount = 0;

    for (const entry of loaded.values()) {
      if (entry.lod === 'high') {
        highCount += 1;
      } else if (entry.lod === 'medium') {
        mediumCount += 1;
      } else if (entry.lod === 'low') {
        lowCount += 1;
      }
    }

    return {
      loadedCount: loaded.size,
      highCount,
      mediumCount,
      lowCount,
      totalActivations,
      totalUnloads,
      pendingActivationCount,
      focusChunkKey,
    };
  };

  const setThermalPreset = (presetId?: ThermalPresetId): WorldChunkThermalPolicy => {
    activePresetId = isThermalPresetId(presetId) ? presetId : 'balanced';
    activePolicy = resolveWorldChunkThermalPolicy(activePresetId);
    return activePolicy;
  };

  const getThermalPolicy = (): WorldChunkThermalPolicy => activePolicy;

  const getChunkLod = (cx: number, cz: number): WorldChunkLodTier => {
    if (
      typeof cx !== 'number' ||
      typeof cz !== 'number' ||
      !Number.isFinite(cx) ||
      !Number.isFinite(cz)
    ) {
      return 'unloaded';
    }
    const entry = loaded.get(buildWorldChunkKey(cx, cz));
    return entry ? entry.lod : 'unloaded';
  };

  const getLoadedChunks = (): ReadonlyArray<WorldChunkEntry> => {
    const snapshot: WorldChunkEntry[] = [];
    for (const entry of loaded.values()) {
      snapshot.push({ ...entry });
    }
    snapshot.sort((a, b) => {
      if (a.distanceChebyshev !== b.distanceChebyshev) {
        return a.distanceChebyshev - b.distanceChebyshev;
      }
      return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    });
    return snapshot;
  };

  const getStats = (): WorldChunkStreamingStats => computeStatsSnapshot();

  const updateFocus = (
    focusX: number,
    focusZ: number,
    focusOptions?: WorldChunkUpdateFocusOptions,
  ): WorldChunkUpdateDelta => {
    if (focusOptions?.presetId !== undefined) {
      setThermalPreset(focusOptions.presetId);
    }

    const onUnloadChunk = focusOptions?.onUnloadChunk;
    const rawCoord = worldPosToChunkCoord(focusX, focusZ, activePolicy.chunkSize);
    const focusCx = clampInt(rawCoord.cx, -worldRadiusChunks, worldRadiusChunks);
    const focusCz = clampInt(rawCoord.cz, -worldRadiusChunks, worldRadiusChunks);
    focusChunkKey = buildWorldChunkKey(focusCx, focusCz);
    tick += 1;

    const minCx = Math.max(-worldRadiusChunks, focusCx - activePolicy.lowRadiusChunks);
    const maxCx = Math.min(worldRadiusChunks, focusCx + activePolicy.lowRadiusChunks);
    const minCz = Math.max(-worldRadiusChunks, focusCz - activePolicy.lowRadiusChunks);
    const maxCz = Math.min(worldRadiusChunks, focusCz + activePolicy.lowRadiusChunks);

    desiredCandidates.length = 0;
    let poolIndex = 0;

    for (let cx = minCx; cx <= maxCx; cx += 1) {
      for (let cz = minCz; cz <= maxCz; cz += 1) {
        const dx = cx - focusCx;
        const dz = cz - focusCz;
        const lod = classifyChunkLodByDistance(dx, dz, activePolicy);
        if (lod === 'unloaded') {
          continue;
        }
        const slot = acquireCandidateSlot(poolIndex);
        poolIndex += 1;
        slot.cx = cx === 0 ? 0 : cx;
        slot.cz = cz === 0 ? 0 : cz;
        slot.key = buildWorldChunkKey(slot.cx, slot.cz);
        slot.lod = lod;
        slot.distChebyshev = Math.max(Math.abs(dx), Math.abs(dz));
        slot.distSq = dx * dx + dz * dz;
        desiredCandidates.push(slot);
      }
    }

    desiredCandidates.sort(compareDesiredClosestFirst);

    const desiredBudgetCount = Math.min(
      desiredCandidates.length,
      activePolicy.maxLoadedChunks,
    );
    desiredByKey.clear();
    for (let i = 0; i < desiredBudgetCount; i += 1) {
      const candidate = desiredCandidates[i];
      desiredByKey.set(candidate.key, candidate);
    }

    // 1. Collect out-of-budget / out-of-range loaded chunks and unload farthest-first
    evictCandidates.length = 0;
    for (const entry of loaded.values()) {
      entry.distanceChebyshev = Math.max(
        Math.abs(entry.cx - focusCx),
        Math.abs(entry.cz - focusCz),
      );
      if (!desiredByKey.has(entry.key)) {
        evictCandidates.push(entry);
      }
    }

    let unloadedKeys: string[] | null = null;
    if (evictCandidates.length > 0) {
      evictCandidates.sort(compareEvictFarthestOldestFirst);
      const unloadLimit = Math.min(
        evictCandidates.length,
        activePolicy.maxUnloadsPerFrame,
      );
      for (let i = 0; i < unloadLimit; i += 1) {
        const victim = evictCandidates[i];
        loaded.delete(victim.key);
        totalUnloads += 1;
        if (!unloadedKeys) {
          unloadedKeys = [];
        }
        unloadedKeys.push(victim.key);
        if (onUnloadChunk) {
          onUnloadChunk(victim.key);
        }
      }
    }

    // 2. Update LOD tiers for already-loaded chunks
    let lodChangedKeys: string[] | null = null;
    for (const entry of loaded.values()) {
      const desired = desiredByKey.get(entry.key);
      if (desired) {
        entry.lastTouchedTick = tick;
        entry.distanceChebyshev = desired.distChebyshev;
        if (entry.lod !== desired.lod) {
          entry.lod = desired.lod;
          if (!lodChangedKeys) {
            lodChangedKeys = [];
          }
          lodChangedKeys.push(entry.key);
        }
      } else if (entry.lod !== 'low') {
        entry.lod = 'low';
        if (!lodChangedKeys) {
          lodChangedKeys = [];
        }
        lodChangedKeys.push(entry.key);
      }
    }

    // 3. Activate closest missing desired chunks within per-frame & maxLoadedChunks caps
    let activatedKeys: string[] | null = null;
    let activationsThisFrame = 0;
    let nextPendingCount = 0;

    for (let i = 0; i < desiredBudgetCount; i += 1) {
      const candidate = desiredCandidates[i];
      if (loaded.has(candidate.key)) {
        continue;
      }
      if (
        activationsThisFrame < activePolicy.maxActivationsPerFrame &&
        loaded.size < activePolicy.maxLoadedChunks
      ) {
        loaded.set(candidate.key, {
          key: candidate.key,
          cx: candidate.cx,
          cz: candidate.cz,
          lod: candidate.lod,
          distanceChebyshev: candidate.distChebyshev,
          lastTouchedTick: tick,
        });
        totalActivations += 1;
        activationsThisFrame += 1;
        if (!activatedKeys) {
          activatedKeys = [];
        }
        activatedKeys.push(candidate.key);
      } else {
        nextPendingCount += 1;
      }
    }

    pendingActivationCount = nextPendingCount;

    return {
      activatedKeys: activatedKeys ?? EMPTY_KEYS,
      unloadedKeys: unloadedKeys ?? EMPTY_KEYS,
      lodChangedKeys: lodChangedKeys ?? EMPTY_KEYS,
      stats: computeStatsSnapshot(),
    };
  };

  const disposeAll = (onUnloadChunk?: (key: string) => void): number => {
    if (loaded.size === 0) {
      pendingActivationCount = 0;
      return 0;
    }

    const keys = Array.from(loaded.keys());
    loaded.clear();
    pendingActivationCount = 0;
    totalUnloads += keys.length;

    if (onUnloadChunk) {
      for (let i = 0; i < keys.length; i += 1) {
        onUnloadChunk(keys[i]);
      }
    }

    return keys.length;
  };

  return {
    updateFocus,
    setThermalPreset,
    getThermalPolicy,
    getChunkLod,
    getLoadedChunks,
    getStats,
    disposeAll,
  };
}
