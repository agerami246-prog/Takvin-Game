/**
 * Phase 26 — Lazy `.glb` Asset Loader, Priority Queue & Smart LRU Cache Engine.
 *
 * Pure, deterministic, SSR/test-safe controller with zero side effects on import
 * and zero mandatory `window` / `fetch` / `WebGL` dependencies.
 * Builds on `ThermalPresetId` and `evaluateGlbAssetBudget` to enforce strict
 * thermal budgets (`<= 500 KB`), in-flight deduplication, priority scheduling,
 * LRU eviction with deterministic `.dispose()` cleanup, and graceful offline
 * procedural fallback.
 */
import {
  evaluateGlbAssetBudget,
  type DisposableResource,
  type GlbBudgetEvaluation,
} from './sharedRaceAssetCacheEngine';
import { isThermalPresetId, type ThermalPresetId } from './thermalPerformanceEngine';

export type GlbLoadPriority = 'critical' | 'normal' | 'prefetch';

export type GlbLoadStatus =
  | 'idle'
  | 'queued'
  | 'loading'
  | 'ready'
  | 'fallback_procedural'
  | 'rejected_budget'
  | 'failed';

export interface GlbLoaderThermalPolicy {
  readonly maxConcurrentLoads: number;
  readonly maxCachedModels: number;
  readonly maxCacheMemoryKb: number;
  readonly allowBackgroundPrefetch: boolean;
}

export interface GlbCachedEntry<T extends DisposableResource = DisposableResource> {
  readonly path: string;
  readonly asset: T;
  readonly fileSizeKb: number;
  readonly lastUsedAtMs: number;
  readonly hitCount: number;
}

export interface GlbLoaderStats {
  readonly cachedCount: number;
  readonly totalCachedKb: number;
  readonly activeLoads: number;
  readonly queuedCount: number;
  readonly cacheHits: number;
  readonly cacheMisses: number;
  readonly evictedCount: number;
  readonly fallbackCount: number;
}

export interface GlbLoadPayload<T extends DisposableResource = DisposableResource> {
  readonly asset: T;
  readonly fileSizeKb: number;
  readonly triangles?: number;
  readonly drawCalls?: number;
}

export type GlbAssetLoaderFn<T extends DisposableResource = DisposableResource> = (
  path: string,
) => Promise<GlbLoadPayload<T>>;

export interface GlbRequestOptions {
  readonly priority?: GlbLoadPriority;
  readonly presetId?: ThermalPresetId;
}

export interface GlbRequestResult<T extends DisposableResource = DisposableResource> {
  readonly status: GlbLoadStatus;
  readonly path: string | null;
  readonly asset: T | null;
  readonly fileSizeKb: number;
  readonly fromCache: boolean;
  readonly reasonFa: string;
  readonly budgetEvaluation?: GlbBudgetEvaluation;
}

export interface GlbLazyAssetLoaderOptions<T extends DisposableResource = DisposableResource> {
  readonly presetId?: ThermalPresetId;
  readonly loaderFn?: GlbAssetLoaderFn<T>;
  readonly nowFn?: () => number;
}

export interface GlbLazyAssetLoader<T extends DisposableResource = DisposableResource> {
  requestAsset(path: string, options?: GlbRequestOptions): Promise<GlbRequestResult<T>>;
  setThermalPreset(presetId?: ThermalPresetId): GlbLoaderThermalPolicy;
  getThermalPolicy(): GlbLoaderThermalPolicy;
  getCached(path: string): GlbCachedEntry<T> | null;
  getStatus(path: string): GlbLoadStatus;
  getStats(): GlbLoaderStats;
  disposeAll(): number;
}

const GLB_LOADER_THERMAL_POLICIES: Readonly<Record<ThermalPresetId, GlbLoaderThermalPolicy>> =
  Object.freeze({
    ultra_cool: Object.freeze({
      maxConcurrentLoads: 1,
      maxCachedModels: 10,
      maxCacheMemoryKb: 3500,
      allowBackgroundPrefetch: false,
    }),
    balanced: Object.freeze({
      maxConcurrentLoads: 2,
      maxCachedModels: 20,
      maxCacheMemoryKb: 8000,
      allowBackgroundPrefetch: true,
    }),
    high_quality: Object.freeze({
      maxConcurrentLoads: 3,
      maxCachedModels: 32,
      maxCacheMemoryKb: 14000,
      allowBackgroundPrefetch: true,
    }),
  });

const PRIORITY_RANK: Readonly<Record<GlbLoadPriority, number>> = Object.freeze({
  critical: 0,
  normal: 1,
  prefetch: 2,
});

const UNSAFE_CHAR_PATTERN = /[\x00-\x1f\x7f\\<>"'`]/;
const PROTOCOL_PATTERN = /^([a-zA-Z][a-zA-Z\d+\-.]*):/;
const GLB_FILENAME_PATTERN = /^[^/]+\.(glb|gltf)$/i;

/**
 * Resolves the thermal concurrency, LRU capacity, memory budget, and prefetch
 * policy for lazy `.glb` asset loading.
 */
export function resolveGlbLoaderThermalPolicy(
  presetId?: ThermalPresetId,
): GlbLoaderThermalPolicy {
  if (isThermalPresetId(presetId)) {
    return GLB_LOADER_THERMAL_POLICIES[presetId];
  }
  return GLB_LOADER_THERMAL_POLICIES.balanced;
}

/**
 * Trims and validates a `.glb`/`.gltf` asset path, rejecting blank, traversal,
 * non-model, or unsafe protocol paths cleanly.
 */
export function normalizeGlbAssetPath(path: string | null | undefined): string | null {
  if (typeof path !== 'string') {
    return null;
  }

  const trimmed = path.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (UNSAFE_CHAR_PATTERN.test(trimmed) || trimmed.startsWith('//')) {
    return null;
  }

  const protocolMatch = PROTOCOL_PATTERN.exec(trimmed);
  if (protocolMatch) {
    const scheme = protocolMatch[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return null;
    }
  }

  const queryOrHashIdx = trimmed.search(/[?#]/);
  const pathPart = queryOrHashIdx >= 0 ? trimmed.slice(0, queryOrHashIdx) : trimmed;
  if (!pathPart) {
    return null;
  }

  let pathnameToCheck = pathPart;
  if (protocolMatch) {
    const schemeEnd = pathPart.indexOf('://');
    if (schemeEnd < 0) {
      return null;
    }
    const afterOriginSlash = pathPart.indexOf('/', schemeEnd + 3);
    if (afterOriginSlash < 0) {
      return null;
    }
    pathnameToCheck = pathPart.slice(afterOriginSlash);
  }

  const segments = pathnameToCheck.split('/');
  for (let i = 0; i < segments.length; i += 1) {
    if (segments[i] === '..') {
      return null;
    }
  }

  const lastSegment = segments[segments.length - 1] ?? '';
  if (!GLB_FILENAME_PATTERN.test(lastSegment)) {
    return null;
  }

  return trimmed;
}

function normalizePriority(priority?: GlbLoadPriority): GlbLoadPriority {
  if (priority === 'critical' || priority === 'normal' || priority === 'prefetch') {
    return priority;
  }
  return 'normal';
}

function safeNonNegativeFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function safeDisposeResource(resource: DisposableResource | null | undefined): void {
  if (!resource || typeof resource.dispose !== 'function') {
    return;
  }
  try {
    resource.dispose();
  } catch {
    // Guard against double-dispose or lost WebGL context errors during teardown.
  }
}

async function defaultFallbackLoader<T extends DisposableResource>(): Promise<GlbLoadPayload<T>> {
  throw new Error('No GLB loader configured for current runtime');
}

interface QueuedTask<T extends DisposableResource> {
  readonly path: string;
  readonly seq: number;
  readonly generation: number;
  priority: GlbLoadPriority;
  presetId: ThermalPresetId;
  state: 'queued' | 'loading';
  readonly promise: Promise<GlbRequestResult<T>>;
  readonly resolve: (result: GlbRequestResult<T>) => void;
}

/**
 * Creates a lazy `.glb` asset loader with zero startup blocking, in-flight
 * deduplication, thermal budget enforcement, priority scheduling, and smart
 * LRU cache eviction.
 */
export function createGlbLazyAssetLoader<T extends DisposableResource = DisposableResource>(
  options?: GlbLazyAssetLoaderOptions<T>,
): GlbLazyAssetLoader<T> {
  let activePresetId: ThermalPresetId = isThermalPresetId(options?.presetId)
    ? options.presetId
    : 'balanced';
  let activePolicy: GlbLoaderThermalPolicy = resolveGlbLoaderThermalPolicy(activePresetId);

  const loaderFn: GlbAssetLoaderFn<T> =
    typeof options?.loaderFn === 'function' ? options.loaderFn : defaultFallbackLoader;
  const nowFn: () => number =
    typeof options?.nowFn === 'function' ? options.nowFn : () => Date.now();

  const cache = new Map<string, GlbCachedEntry<T>>();
  const inFlight = new Map<string, QueuedTask<T>>();
  const queue: QueuedTask<T>[] = [];
  const statusMap = new Map<string, GlbLoadStatus>();

  let activeLoads = 0;
  let cacheHits = 0;
  let cacheMisses = 0;
  let evictedCount = 0;
  let fallbackCount = 0;
  let sequenceCounter = 0;
  let loaderGeneration = 0;

  function safeNow(): number {
    try {
      return safeNonNegativeFinite(nowFn(), 0);
    } catch {
      return 0;
    }
  }

  function computeTotalCachedKb(): number {
    let sum = 0;
    for (const entry of cache.values()) {
      sum += safeNonNegativeFinite(entry.fileSizeKb, 0);
    }
    return Math.round(sum * 1000) / 1000;
  }

  function evictLruEntriesForCapacity(reserveCount: number, reserveKb: number): void {
    const safeReserveCount = safeNonNegativeFinite(reserveCount, 0);
    const safeReserveKb = safeNonNegativeFinite(reserveKb, 0);

    while (cache.size > 0) {
      const overCount = cache.size + safeReserveCount > activePolicy.maxCachedModels;
      const overMemory = computeTotalCachedKb() + safeReserveKb > activePolicy.maxCacheMemoryKb;
      if (!overCount && !overMemory) {
        break;
      }

      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }

      const oldestEntry = cache.get(oldestKey);
      cache.delete(oldestKey);
      if (oldestEntry) {
        safeDisposeResource(oldestEntry.asset);
        evictedCount += 1;
        statusMap.set(oldestKey, 'idle');
      }
    }
  }

  function pickNextTaskIndex(): number {
    if (queue.length === 0) {
      return -1;
    }
    let bestIdx = 0;
    let bestTask = queue[0];
    for (let i = 1; i < queue.length; i += 1) {
      const candidate = queue[i];
      const candidateRank = PRIORITY_RANK[candidate.priority];
      const bestRank = PRIORITY_RANK[bestTask.priority];
      if (candidateRank < bestRank || (candidateRank === bestRank && candidate.seq < bestTask.seq)) {
        bestIdx = i;
        bestTask = candidate;
      }
    }
    return bestIdx;
  }

  function cancelDisallowedPrefetchTasks(): void {
    if (activePolicy.allowBackgroundPrefetch) {
      return;
    }
    for (let i = queue.length - 1; i >= 0; i -= 1) {
      const task = queue[i];
      if (task.priority === 'prefetch') {
        queue.splice(i, 1);
        inFlight.delete(task.path);
        statusMap.set(task.path, 'idle');
        task.resolve({
          status: 'idle',
          path: task.path,
          asset: null,
          fileSizeKb: 0,
          fromCache: false,
          reasonFa: 'پیش‌بارگذاری پس‌زمینه در حالت صرفه‌جویی حرارتی متوقف شد.',
        });
      }
    }
  }

  function executeTask(task: QueuedTask<T>): void {
    void (async () => {
      try {
        const payload = await loaderFn(task.path);

        if (task.generation !== loaderGeneration) {
          safeDisposeResource(payload?.asset);
          task.resolve({
            status: 'fallback_procedural',
            path: task.path,
            asset: null,
            fileSizeKb: 0,
            fromCache: false,
            reasonFa: 'بارگذاری مدل پیش از تکمیل آزادسازی حافظه لغو شد؛ مدل رویه‌ای جایگزین می‌شود.',
          });
          return;
        }

        if (!payload || !payload.asset || typeof payload.asset !== 'object') {
          fallbackCount += 1;
          statusMap.set(task.path, 'fallback_procedural');
          task.resolve({
            status: 'fallback_procedural',
            path: task.path,
            asset: null,
            fileSizeKb: 0,
            fromCache: false,
            reasonFa: 'داده فایل سه‌بعدی (.glb) دریافت نشد؛ مدل سبک رویه‌ای جایگزین می‌شود.',
          });
          return;
        }

        const budgetEvaluation = evaluateGlbAssetBudget(
          {
            path: task.path,
            fileSizeKb: payload.fileSizeKb,
            triangles: payload.triangles,
            drawCalls: payload.drawCalls,
          },
          task.presetId,
        );

        if (!budgetEvaluation.allowed) {
          safeDisposeResource(payload.asset);
          fallbackCount += 1;
          statusMap.set(task.path, 'rejected_budget');
          task.resolve({
            status: 'rejected_budget',
            path: task.path,
            asset: null,
            fileSizeKb: safeNonNegativeFinite(payload.fileSizeKb, 0),
            fromCache: false,
            reasonFa: budgetEvaluation.reasonFa,
            budgetEvaluation,
          });
          return;
        }

        const safeFileSizeKb = safeNonNegativeFinite(payload.fileSizeKb, 0);

        if (safeFileSizeKb > activePolicy.maxCacheMemoryKb) {
          safeDisposeResource(payload.asset);
          fallbackCount += 1;
          statusMap.set(task.path, 'rejected_budget');
          task.resolve({
            status: 'rejected_budget',
            path: task.path,
            asset: null,
            fileSizeKb: safeFileSizeKb,
            fromCache: false,
            reasonFa: 'حجم مدل از ظرفیت کل حافظه کش حرارتی بیشتر است؛ مدل سبک رویه‌ای جایگزین می‌شود.',
            budgetEvaluation,
          });
          return;
        }

        // If an identical entry somehow exists, replace cleanly without leaking it
        const previousEntry = cache.get(task.path);
        if (previousEntry) {
          cache.delete(task.path);
          safeDisposeResource(previousEntry.asset);
        }

        evictLruEntriesForCapacity(1, safeFileSizeKb);

        const cachedEntry: GlbCachedEntry<T> = {
          path: task.path,
          asset: payload.asset,
          fileSizeKb: safeFileSizeKb,
          lastUsedAtMs: safeNow(),
          hitCount: 1,
        };
        cache.set(task.path, cachedEntry);
        statusMap.set(task.path, 'ready');

        task.resolve({
          status: 'ready',
          path: task.path,
          asset: cachedEntry.asset,
          fileSizeKb: cachedEntry.fileSizeKb,
          fromCache: false,
          reasonFa: budgetEvaluation.reasonFa,
          budgetEvaluation,
        });
      } catch {
        fallbackCount += 1;
        statusMap.set(task.path, 'fallback_procedural');
        task.resolve({
          status: 'fallback_procedural',
          path: task.path,
          asset: null,
          fileSizeKb: 0,
          fromCache: false,
          reasonFa: 'بارگذاری فایل سه‌بعدی در حالت آفلاین یا خطای شبکه ناموفق بود؛ مدل سبک رویه‌ای جایگزین شد.',
        });
      } finally {
        activeLoads = Math.max(0, activeLoads - 1);
        inFlight.delete(task.path);
        pumpQueue();
      }
    })();
  }

  function pumpQueue(): void {
    cancelDisallowedPrefetchTasks();

    while (activeLoads < activePolicy.maxConcurrentLoads && queue.length > 0) {
      const nextIdx = pickNextTaskIndex();
      if (nextIdx < 0) {
        break;
      }

      const [task] = queue.splice(nextIdx, 1);
      if (!task) {
        break;
      }

      if (task.priority === 'prefetch' && !activePolicy.allowBackgroundPrefetch) {
        inFlight.delete(task.path);
        statusMap.set(task.path, 'idle');
        task.resolve({
          status: 'idle',
          path: task.path,
          asset: null,
          fileSizeKb: 0,
          fromCache: false,
          reasonFa: 'پیش‌بارگذاری پس‌زمینه در حالت صرفه‌جویی حرارتی متوقف شد.',
        });
        continue;
      }

      task.state = 'loading';
      statusMap.set(task.path, 'loading');
      activeLoads += 1;
      executeTask(task);
    }
  }

  async function requestAsset(
    path: string,
    reqOptions?: GlbRequestOptions,
  ): Promise<GlbRequestResult<T>> {
    const normalizedPath = normalizeGlbAssetPath(path);
    if (!normalizedPath) {
      fallbackCount += 1;
      return {
        status: 'fallback_procedural',
        path: null,
        asset: null,
        fileSizeKb: 0,
        fromCache: false,
        reasonFa: 'مسیر فایل سه‌بعدی (.glb) نامعتبر است؛ مدل سبک رویه‌ای جایگزین می‌شود.',
      };
    }

    const priority = normalizePriority(reqOptions?.priority);
    const effectivePresetId = isThermalPresetId(reqOptions?.presetId)
      ? reqOptions.presetId
      : activePresetId;
    const effectivePolicy = resolveGlbLoaderThermalPolicy(effectivePresetId);

    const existingCached = cache.get(normalizedPath);
    if (existingCached) {
      cacheHits += 1;
      const refreshed: GlbCachedEntry<T> = {
        path: existingCached.path,
        asset: existingCached.asset,
        fileSizeKb: existingCached.fileSizeKb,
        lastUsedAtMs: safeNow(),
        hitCount: existingCached.hitCount + 1,
      };
      // Re-insert at the tail to mark as Most Recently Used (MRU)
      cache.delete(normalizedPath);
      cache.set(normalizedPath, refreshed);
      statusMap.set(normalizedPath, 'ready');

      return {
        status: 'ready',
        path: refreshed.path,
        asset: refreshed.asset,
        fileSizeKb: refreshed.fileSizeKb,
        fromCache: true,
        reasonFa: 'مدل سه‌بعدی از حافظه کش هوشمند بارگذاری شد.',
      };
    }

    const existingInFlight = inFlight.get(normalizedPath);
    if (existingInFlight) {
      if (
        existingInFlight.state === 'queued' &&
        PRIORITY_RANK[priority] < PRIORITY_RANK[existingInFlight.priority]
      ) {
        existingInFlight.priority = priority;
        existingInFlight.presetId = effectivePresetId;
        pumpQueue();
      }
      return existingInFlight.promise;
    }

    if (priority === 'prefetch' && !effectivePolicy.allowBackgroundPrefetch) {
      statusMap.set(normalizedPath, 'idle');
      return {
        status: 'idle',
        path: normalizedPath,
        asset: null,
        fileSizeKb: 0,
        fromCache: false,
        reasonFa: 'پیش‌بارگذاری پس‌زمینه در حالت حرارتی فوق‌خنک غیرفعال است.',
      };
    }

    cacheMisses += 1;
    sequenceCounter += 1;

    let resolveTask!: (result: GlbRequestResult<T>) => void;
    const promise = new Promise<GlbRequestResult<T>>((resolve) => {
      resolveTask = resolve;
    });

    const task: QueuedTask<T> = {
      path: normalizedPath,
      seq: sequenceCounter,
      generation: loaderGeneration,
      priority,
      presetId: effectivePresetId,
      state: 'queued',
      promise,
      resolve: resolveTask,
    };

    inFlight.set(normalizedPath, task);
    queue.push(task);
    statusMap.set(normalizedPath, 'queued');
    pumpQueue();

    return promise;
  }

  function setThermalPreset(presetId?: ThermalPresetId): GlbLoaderThermalPolicy {
    activePresetId = isThermalPresetId(presetId) ? presetId : 'balanced';
    activePolicy = resolveGlbLoaderThermalPolicy(activePresetId);
    evictLruEntriesForCapacity(0, 0);
    pumpQueue();
    return activePolicy;
  }

  function getThermalPolicy(): GlbLoaderThermalPolicy {
    return activePolicy;
  }

  function getCached(path: string): GlbCachedEntry<T> | null {
    const normalizedPath = normalizeGlbAssetPath(path);
    if (!normalizedPath) {
      return null;
    }
    return cache.get(normalizedPath) ?? null;
  }

  function getStatus(path: string): GlbLoadStatus {
    const normalizedPath = normalizeGlbAssetPath(path);
    if (!normalizedPath) {
      return 'idle';
    }
    return statusMap.get(normalizedPath) ?? 'idle';
  }

  function getStats(): GlbLoaderStats {
    return Object.freeze({
      cachedCount: cache.size,
      totalCachedKb: computeTotalCachedKb(),
      activeLoads,
      queuedCount: queue.length,
      cacheHits,
      cacheMisses,
      evictedCount,
      fallbackCount,
    });
  }

  function disposeAll(): number {
    loaderGeneration += 1;

    while (queue.length > 0) {
      const task = queue.shift();
      if (!task) continue;
      inFlight.delete(task.path);
      statusMap.set(task.path, 'idle');
      task.resolve({
        status: 'idle',
        path: task.path,
        asset: null,
        fileSizeKb: 0,
        fromCache: false,
        reasonFa: 'صف بارگذاری مدل‌های سه‌بعدی پاک‌سازی شد.',
      });
    }

    inFlight.clear();

    let disposedNow = 0;
    for (const entry of cache.values()) {
      safeDisposeResource(entry.asset);
      disposedNow += 1;
    }
    cache.clear();
    statusMap.clear();
    return disposedNow;
  }

  return {
    requestAsset,
    setThermalPreset,
    getThermalPolicy,
    getCached,
    getStatus,
    getStats,
    disposeAll,
  };
}
