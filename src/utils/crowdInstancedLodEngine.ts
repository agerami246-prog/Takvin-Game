import { isThermalPresetId, type ThermalPresetId } from './thermalPerformanceEngine';

export type CrowdEntityCategory = 'citizen' | 'wildlife' | 'soldier';

export type CrowdLodTier = 'near_full' | 'mid_simple' | 'far_billboard' | 'culled';

export interface CrowdThermalBatchPolicy {
  readonly maxTotalInstances: number;
  readonly maxCitizens: number;
  readonly maxWildlife: number;
  readonly maxSoldiers: number;
  readonly nearDistance: number;
  readonly midDistance: number;
  readonly cullDistance: number;
  readonly maxDrawCallsTarget: number;
}

export interface CrowdInstanceInput {
  readonly id: string;
  readonly category: CrowdEntityCategory;
  readonly batchKey: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotationY: number;
  readonly scale: number;
  readonly colorHex?: string;
}

export interface CrowdMatrixWriteBuffer {
  matrices: Float32Array;
  count: number;
  capacity: number;
}

export interface CrowdBatchSummary {
  readonly batchKey: string;
  readonly category: CrowdEntityCategory;
  readonly nearCount: number;
  readonly midCount: number;
  readonly farCount: number;
  readonly culledCount: number;
  readonly activeDrawCount: number;
}

export interface CrowdFrameBatchPlan {
  readonly totalInputCount: number;
  readonly totalRenderedCount: number;
  readonly totalCulledCount: number;
  readonly estimatedDrawCalls: number;
  readonly batches: ReadonlyArray<CrowdBatchSummary>;
  readonly budget: CrowdThermalBatchPolicy;
}

const MIN_MATRIX_BUFFER_CAPACITY = 1;
const MAX_MATRIX_BUFFER_CAPACITY = 1024;
const MATRIX_STRIDE = 16;

const CROWD_THERMAL_POLICIES: Readonly<Record<ThermalPresetId, CrowdThermalBatchPolicy>> =
  Object.freeze({
    ultra_cool: Object.freeze({
      maxTotalInstances: 60,
      maxCitizens: 24,
      maxWildlife: 14,
      maxSoldiers: 22,
      nearDistance: 14,
      midDistance: 30,
      cullDistance: 48,
      maxDrawCallsTarget: 12,
    }),
    balanced: Object.freeze({
      maxTotalInstances: 120,
      maxCitizens: 48,
      maxWildlife: 28,
      maxSoldiers: 44,
      nearDistance: 22,
      midDistance: 45,
      cullDistance: 72,
      maxDrawCallsTarget: 20,
    }),
    high_quality: Object.freeze({
      maxTotalInstances: 220,
      maxCitizens: 88,
      maxWildlife: 48,
      maxSoldiers: 84,
      nearDistance: 32,
      midDistance: 64,
      cullDistance: 105,
      maxDrawCallsTarget: 30,
    }),
  });

const CATEGORY_SORT_ORDER: Readonly<Record<CrowdEntityCategory, number>> = {
  citizen: 0,
  wildlife: 1,
  soldier: 2,
};

function sanitizePositiveThreshold(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function normalizeCategory(category: unknown): CrowdEntityCategory {
  if (category === 'citizen' || category === 'wildlife' || category === 'soldier') {
    return category;
  }
  return 'citizen';
}

function normalizeBatchKey(batchKey: unknown, category: CrowdEntityCategory): string {
  if (typeof batchKey === 'string') {
    const trimmed = batchKey.trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }
  return `${category}_default`;
}

/**
 * Resolves the thermal-aware instancing and distance LOD policy for crowds.
 * Always falls back safely to `'balanced'` when `presetId` is omitted or invalid.
 */
export function resolveCrowdThermalBatchPolicy(
  presetId?: ThermalPresetId,
): CrowdThermalBatchPolicy {
  if (isThermalPresetId(presetId)) {
    return CROWD_THERMAL_POLICIES[presetId];
  }
  return CROWD_THERMAL_POLICIES.balanced;
}

/**
 * Classifies an entity's distance-based LOD tier using squared-distance comparisons
 * (zero `Math.sqrt` overhead). Non-finite entity coordinates degrade safely to `'culled'`.
 */
export function classifyCrowdEntityLod(
  entityX: number,
  entityZ: number,
  cameraX: number,
  cameraZ: number,
  policy: CrowdThermalBatchPolicy,
): CrowdLodTier {
  if (
    typeof entityX !== 'number' ||
    typeof entityZ !== 'number' ||
    !Number.isFinite(entityX) ||
    !Number.isFinite(entityZ)
  ) {
    return 'culled';
  }

  const safeCamX = typeof cameraX === 'number' && Number.isFinite(cameraX) ? cameraX : 0;
  const safeCamZ = typeof cameraZ === 'number' && Number.isFinite(cameraZ) ? cameraZ : 0;

  const activePolicy = policy ?? CROWD_THERMAL_POLICIES.balanced;
  const nearDist = sanitizePositiveThreshold(
    activePolicy.nearDistance,
    CROWD_THERMAL_POLICIES.balanced.nearDistance,
  );
  const rawMidDist = sanitizePositiveThreshold(
    activePolicy.midDistance,
    CROWD_THERMAL_POLICIES.balanced.midDistance,
  );
  const midDist = rawMidDist >= nearDist ? rawMidDist : nearDist;
  const rawCullDist = sanitizePositiveThreshold(
    activePolicy.cullDistance,
    CROWD_THERMAL_POLICIES.balanced.cullDistance,
  );
  const cullDist = rawCullDist >= midDist ? rawCullDist : midDist;

  const dx = entityX - safeCamX;
  const dz = entityZ - safeCamZ;
  const distSq = dx * dx + dz * dz;

  if (!Number.isFinite(distSq)) {
    return 'culled';
  }

  const nearSq = nearDist * nearDist;
  if (distSq <= nearSq) {
    return 'near_full';
  }

  const midSq = midDist * midDist;
  if (distSq <= midSq) {
    return 'mid_simple';
  }

  const cullSq = cullDist * cullDist;
  if (distSq <= cullSq) {
    return 'far_billboard';
  }

  return 'culled';
}

/**
 * Pre-allocates a single contiguous column-major matrix buffer (`capacity * 16` floats)
 * clamped cleanly to `[1, 1024]` for zero per-frame garbage collection.
 */
export function createCrowdMatrixWriteBuffer(capacity: number): CrowdMatrixWriteBuffer {
  const safeCapacity =
    typeof capacity === 'number' && Number.isFinite(capacity)
      ? Math.min(
          MAX_MATRIX_BUFFER_CAPACITY,
          Math.max(MIN_MATRIX_BUFFER_CAPACITY, Math.floor(capacity)),
        )
      : MIN_MATRIX_BUFFER_CAPACITY;

  return {
    matrices: new Float32Array(safeCapacity * MATRIX_STRIDE),
    count: 0,
    capacity: safeCapacity,
  };
}

/**
 * Writes a column-major 4x4 Y-rotation TRS matrix directly into `buffer.matrices`
 * at `slotIndex * 16` with strictly zero allocations.
 * Rejects out-of-bounds slots or non-finite transform parameters safely.
 */
export function writeInstanceTransformMatrixInPlace(
  buffer: CrowdMatrixWriteBuffer,
  slotIndex: number,
  x: number,
  y: number,
  z: number,
  rotationY: number,
  scale: number,
): boolean {
  if (
    !buffer ||
    !(buffer.matrices instanceof Float32Array) ||
    typeof buffer.capacity !== 'number' ||
    !Number.isFinite(buffer.capacity) ||
    buffer.capacity <= 0
  ) {
    return false;
  }

  if (
    typeof slotIndex !== 'number' ||
    !Number.isFinite(slotIndex) ||
    !Number.isInteger(slotIndex) ||
    slotIndex < 0 ||
    slotIndex >= buffer.capacity
  ) {
    return false;
  }

  const offset = slotIndex * MATRIX_STRIDE;
  if (offset + 15 >= buffer.matrices.length) {
    return false;
  }

  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    typeof z !== 'number' ||
    typeof rotationY !== 'number' ||
    typeof scale !== 'number' ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(z) ||
    !Number.isFinite(rotationY) ||
    !Number.isFinite(scale)
  ) {
    return false;
  }

  const safeScale = scale < 0 ? 0 : scale;
  const cosY = Math.cos(rotationY);
  const sinY = Math.sin(rotationY);
  const c = cosY * safeScale;
  const s = sinY * safeScale;

  const m = buffer.matrices;
  // Column 0
  m[offset] = c;
  m[offset + 1] = 0;
  m[offset + 2] = -s;
  m[offset + 3] = 0;
  // Column 1
  m[offset + 4] = 0;
  m[offset + 5] = safeScale;
  m[offset + 6] = 0;
  m[offset + 7] = 0;
  // Column 2
  m[offset + 8] = s;
  m[offset + 9] = 0;
  m[offset + 10] = c;
  m[offset + 11] = 0;
  // Column 3 (translation)
  m[offset + 12] = x;
  m[offset + 13] = y;
  m[offset + 14] = z;
  m[offset + 15] = 1;

  if (slotIndex + 1 > buffer.count) {
    buffer.count = slotIndex + 1;
  }

  return true;
}

interface MutableBatchAccum {
  readonly batchKey: string;
  readonly category: CrowdEntityCategory;
  nearCount: number;
  midCount: number;
  farCount: number;
  culledCount: number;
}

interface VisibleCrowdCandidate {
  readonly index: number;
  readonly category: CrowdEntityCategory;
  readonly batch: MutableBatchAccum;
  readonly lod: Exclude<CrowdLodTier, 'culled'>;
  readonly distSq: number;
}

/**
 * Classifies crowd entities by distance LOD, enforces per-category and global
 * thermal budgets (prioritizing closer visible entities), and groups active
 * instances by `(category, batchKey)` to minimize draw calls.
 */
export function planCrowdInstancedBatches(
  entities: ReadonlyArray<CrowdInstanceInput>,
  camera: { x: number; z: number },
  presetId?: ThermalPresetId,
): CrowdFrameBatchPlan {
  const budget = resolveCrowdThermalBatchPolicy(presetId);

  if (!Array.isArray(entities) || entities.length === 0) {
    return {
      totalInputCount: 0,
      totalRenderedCount: 0,
      totalCulledCount: 0,
      estimatedDrawCalls: 0,
      batches: [],
      budget,
    };
  }

  const camX = camera && typeof camera.x === 'number' && Number.isFinite(camera.x) ? camera.x : 0;
  const camZ = camera && typeof camera.z === 'number' && Number.isFinite(camera.z) ? camera.z : 0;

  const batchMap = new Map<string, MutableBatchAccum>();
  const visibleCandidates: VisibleCrowdCandidate[] = [];
  let totalCulledCount = 0;

  for (let i = 0; i < entities.length; i += 1) {
    const entity = entities[i];
    const category = normalizeCategory(entity?.category);
    const batchKey = normalizeBatchKey(entity?.batchKey, category);
    const groupId = `${category}\u0000${batchKey}`;

    let batch = batchMap.get(groupId);
    if (!batch) {
      batch = {
        batchKey,
        category,
        nearCount: 0,
        midCount: 0,
        farCount: 0,
        culledCount: 0,
      };
      batchMap.set(groupId, batch);
    }

    const ex = entity?.x ?? Number.NaN;
    const ez = entity?.z ?? Number.NaN;
    const lod = classifyCrowdEntityLod(ex, ez, camX, camZ, budget);

    if (lod === 'culled') {
      batch.culledCount += 1;
      totalCulledCount += 1;
      continue;
    }

    const dx = ex - camX;
    const dz = ez - camZ;
    const distSq = dx * dx + dz * dz;

    visibleCandidates.push({
      index: i,
      category,
      batch,
      lod,
      distSq: Number.isFinite(distSq) ? distSq : Number.POSITIVE_INFINITY,
    });
  }

  visibleCandidates.sort((a, b) => a.distSq - b.distSq || a.index - b.index);

  let renderedCitizens = 0;
  let renderedWildlife = 0;
  let renderedSoldiers = 0;
  let totalRenderedCount = 0;

  for (let i = 0; i < visibleCandidates.length; i += 1) {
    const candidate = visibleCandidates[i];
    const withinTotal = totalRenderedCount < budget.maxTotalInstances;
    let withinCategory = false;

    if (candidate.category === 'citizen') {
      withinCategory = renderedCitizens < budget.maxCitizens;
    } else if (candidate.category === 'wildlife') {
      withinCategory = renderedWildlife < budget.maxWildlife;
    } else {
      withinCategory = renderedSoldiers < budget.maxSoldiers;
    }

    if (withinTotal && withinCategory) {
      totalRenderedCount += 1;
      if (candidate.category === 'citizen') {
        renderedCitizens += 1;
      } else if (candidate.category === 'wildlife') {
        renderedWildlife += 1;
      } else {
        renderedSoldiers += 1;
      }

      if (candidate.lod === 'near_full') {
        candidate.batch.nearCount += 1;
      } else if (candidate.lod === 'mid_simple') {
        candidate.batch.midCount += 1;
      } else {
        candidate.batch.farCount += 1;
      }
    } else {
      candidate.batch.culledCount += 1;
      totalCulledCount += 1;
    }
  }

  const summaries: CrowdBatchSummary[] = [];
  let estimatedDrawCalls = 0;

  for (const acc of batchMap.values()) {
    const activeDrawCount = acc.nearCount + acc.midCount + acc.farCount;
    if (activeDrawCount > 0) {
      estimatedDrawCalls += 1;
    }
    summaries.push({
      batchKey: acc.batchKey,
      category: acc.category,
      nearCount: acc.nearCount,
      midCount: acc.midCount,
      farCount: acc.farCount,
      culledCount: acc.culledCount,
      activeDrawCount,
    });
  }

  summaries.sort((a, b) => {
    const catDiff = CATEGORY_SORT_ORDER[a.category] - CATEGORY_SORT_ORDER[b.category];
    if (catDiff !== 0) return catDiff;
    return a.batchKey < b.batchKey ? -1 : a.batchKey > b.batchKey ? 1 : 0;
  });

  return {
    totalInputCount: entities.length,
    totalRenderedCount,
    totalCulledCount,
    estimatedDrawCalls,
    batches: summaries,
    budget,
  };
}
