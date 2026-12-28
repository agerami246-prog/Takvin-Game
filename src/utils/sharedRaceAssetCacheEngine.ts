import type { RaceVisualArchetype } from './raceVisualRegistryEngine';
import { isThermalPresetId, type ThermalPresetId } from './thermalPerformanceEngine';

export type GeometryDetailLevel = 'low' | 'medium' | 'high';

export interface GlbAssetBudgetPolicy {
  readonly maxFileSizeKb: number;
  readonly maxTriangles: number;
  readonly maxDrawCallsPerUnit: number;
}

export interface GlbAssetMetadata {
  readonly path: string;
  readonly fileSizeKb: number;
  readonly triangles?: number;
  readonly drawCalls?: number;
}

export type GlbBudgetReasonCode =
  | 'OK'
  | 'FILE_TOO_LARGE'
  | 'TOO_MANY_TRIANGLES'
  | 'TOO_MANY_DRAW_CALLS'
  | 'INVALID_METADATA';

export interface GlbBudgetEvaluation {
  readonly allowed: boolean;
  readonly reasonCode: GlbBudgetReasonCode;
  readonly reasonFa: string;
}

export interface DisposableResource {
  dispose?: () => void;
}

export interface SharedAssetCacheStats {
  readonly geometryCount: number;
  readonly materialCount: number;
  readonly hits: number;
  readonly misses: number;
  readonly disposedCount: number;
}

export interface SharedRaceAssetCache<
  G extends DisposableResource = DisposableResource,
  M extends DisposableResource = DisposableResource,
> {
  readonly maxEntries: number;
  getOrCreateGeometry(key: string, factory: () => G): G;
  getOrCreateMaterial(key: string, factory: () => M): M;
  getStats(): SharedAssetCacheStats;
  evictOldestIfNeeded(): number;
  disposeAll(): number;
}

export const DEFAULT_SHARED_ASSET_CACHE_MAX_ENTRIES = 256 as const;

const DEFAULT_PRIMARY_HEX = '#cccccc';
const DEFAULT_ROUGHNESS = 0.75;
const DEFAULT_METALNESS = 0.08;

const GLB_BUDGET_POLICIES: Readonly<Record<ThermalPresetId, GlbAssetBudgetPolicy>> = Object.freeze({
  ultra_cool: Object.freeze({
    maxFileSizeKb: 350,
    maxTriangles: 1500,
    maxDrawCallsPerUnit: 2,
  }),
  balanced: Object.freeze({
    maxFileSizeKb: 500,
    maxTriangles: 2500,
    maxDrawCallsPerUnit: 3,
  }),
  high_quality: Object.freeze({
    maxFileSizeKb: 500,
    maxTriangles: 4000,
    maxDrawCallsPerUnit: 4,
  }),
});

/**
 * Resolves the thermal `.glb` asset budget policy for a given preset.
 * Always enforces a hard `<= 500 KB` ceiling across all presets, with tighter
 * geometry and draw-call caps in `ultra_cool` mode.
 */
export function resolveGlbBudgetPolicy(presetId?: ThermalPresetId): GlbAssetBudgetPolicy {
  if (isThermalPresetId(presetId)) {
    return GLB_BUDGET_POLICIES[presetId];
  }
  return GLB_BUDGET_POLICIES.balanced;
}

/**
 * Evaluates `.glb` asset metadata against the active thermal budget policy.
 * Oversized or malformed assets are rejected with a clear Persian explanation
 * so runtime assemblers automatically fall back to lightweight procedural meshes.
 */
export function evaluateGlbAssetBudget(
  meta: GlbAssetMetadata,
  presetId?: ThermalPresetId,
): GlbBudgetEvaluation {
  if (!meta || typeof meta !== 'object') {
    return {
      allowed: false,
      reasonCode: 'INVALID_METADATA',
      reasonFa: 'اطلاعات فایل سه‌بعدی (.glb) نامعتبر است؛ مدل سبک رویه‌ای جایگزین می‌شود.',
    };
  }

  const hasValidPath = typeof meta.path === 'string' && meta.path.trim().length > 0;
  const hasValidSize =
    typeof meta.fileSizeKb === 'number' &&
    Number.isFinite(meta.fileSizeKb) &&
    meta.fileSizeKb > 0;
  const hasValidTriangles =
    meta.triangles === undefined ||
    (typeof meta.triangles === 'number' &&
      Number.isFinite(meta.triangles) &&
      meta.triangles >= 0);
  const hasValidDrawCalls =
    meta.drawCalls === undefined ||
    (typeof meta.drawCalls === 'number' &&
      Number.isFinite(meta.drawCalls) &&
      meta.drawCalls >= 0);

  if (!hasValidPath || !hasValidSize || !hasValidTriangles || !hasValidDrawCalls) {
    return {
      allowed: false,
      reasonCode: 'INVALID_METADATA',
      reasonFa: 'متادیتای فایل سه‌بعدی (.glb) ناقص یا نامعتبر است؛ مدل سبک رویه‌ای جایگزین می‌شود.',
    };
  }

  const policy = resolveGlbBudgetPolicy(presetId);

  if (meta.fileSizeKb > policy.maxFileSizeKb) {
    return {
      allowed: false,
      reasonCode: 'FILE_TOO_LARGE',
      reasonFa: `حجم فایل سه‌بعدی (${Math.round(meta.fileSizeKb)} کیلوبایت) از سقف مجاز حرارتی (${policy.maxFileSizeKb} کیلوبایت) بیشتر است؛ برای جلوگیری از داغ‌شدن پردازنده گرافیکی، مدل سبک رویه‌ای جایگزین می‌شود.`,
    };
  }

  if (meta.triangles !== undefined && meta.triangles > policy.maxTriangles) {
    return {
      allowed: false,
      reasonCode: 'TOO_MANY_TRIANGLES',
      reasonFa: `تعداد مثلث‌های مدل (${Math.round(meta.triangles)}) از سقف مجاز پروفایل حرارتی (${policy.maxTriangles}) بیشتر است؛ مدل سبک رویه‌ای جایگزین می‌شود.`,
    };
  }

  if (meta.drawCalls !== undefined && meta.drawCalls > policy.maxDrawCallsPerUnit) {
    return {
      allowed: false,
      reasonCode: 'TOO_MANY_DRAW_CALLS',
      reasonFa: `تعداد فراخوانی‌های رسم مدل (${Math.round(meta.drawCalls)}) از سقف مجاز هر واحد (${policy.maxDrawCallsPerUnit}) بیشتر است؛ مدل سبک رویه‌ای جایگزین می‌شود.`,
    };
  }

  return {
    allowed: true,
    reasonCode: 'OK',
    reasonFa: 'مدل سه‌بعدی (.glb) در محدوده بودجه حرارتی قرار دارد و آماده بارگذاری است.',
  };
}

function normalizeCanonicalHex(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) {
    return fallback;
  }
  const body = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (/^[0-9a-f]{3}$/.test(body)) {
    return `#${body[0]}${body[0]}${body[1]}${body[1]}${body[2]}${body[2]}`;
  }
  if (/^[0-9a-f]{6}$/.test(body)) {
    return `#${body}`;
  }
  return trimmed.replace(/\s+/g, '_');
}

function sanitizeUnitScalar(value: number | undefined, fallback: number): string {
  const safe =
    typeof value === 'number' && Number.isFinite(value)
      ? Math.min(1, Math.max(0, value))
      : fallback;
  return safe.toFixed(3);
}

/**
 * Produces a deterministic canonical material cache key so races and units
 * sharing identical surface colors and PBR properties reuse the same GPU material.
 */
export function buildMaterialCacheKey(
  primaryHex: string,
  secondaryHex?: string,
  roughness?: number,
  metalness?: number,
  flatShading?: boolean,
): string {
  const primary = normalizeCanonicalHex(primaryHex, DEFAULT_PRIMARY_HEX);
  const secondary =
    typeof secondaryHex === 'string' && secondaryHex.trim().length > 0
      ? normalizeCanonicalHex(secondaryHex, 'none')
      : 'none';
  const rough = sanitizeUnitScalar(roughness, DEFAULT_ROUGHNESS);
  const metal = sanitizeUnitScalar(metalness, DEFAULT_METALNESS);
  const flat = flatShading === true ? '1' : '0';

  return `mat|p:${primary}|s:${secondary}|r:${rough}|m:${metal}|f:${flat}`;
}

/**
 * Produces a deterministic canonical geometry cache key for procedural race parts.
 */
export function buildGeometryCacheKey(
  archetype: RaceVisualArchetype,
  partId: string,
  detailLevel?: GeometryDetailLevel,
): string {
  const safeArchetype =
    typeof archetype === 'string' && archetype.trim().length > 0
      ? archetype.trim().toLowerCase()
      : 'humanoid';
  const safePartId =
    typeof partId === 'string' && partId.trim().length > 0
      ? partId.trim().toLowerCase().replace(/\s+/g, '_')
      : 'part';
  const safeDetail: GeometryDetailLevel =
    detailLevel === 'low' || detailLevel === 'medium' || detailLevel === 'high'
      ? detailLevel
      : 'medium';

  return `geo|a:${safeArchetype}|p:${safePartId}|d:${safeDetail}`;
}

function safeDisposeResource(resource: DisposableResource | undefined): void {
  if (!resource || typeof resource.dispose !== 'function') {
    return;
  }
  try {
    resource.dispose();
  } catch {
    // Guard against double-dispose or lost WebGL context errors during teardown.
  }
}

interface CacheOrderEntry {
  readonly kind: 'geometry' | 'material';
  readonly key: string;
}

/**
 * Creates a bounded, SSR/test-safe GPU geometry & material cache that prevents
 * unbounded WebGL memory growth via FIFO eviction and clean teardown disposal.
 */
export function createSharedRaceAssetCache<
  G extends DisposableResource = DisposableResource,
  M extends DisposableResource = DisposableResource,
>(maxEntries?: number): SharedRaceAssetCache<G, M> {
  const safeMaxEntries =
    typeof maxEntries === 'number' && Number.isFinite(maxEntries) && maxEntries >= 1
      ? Math.floor(maxEntries)
      : DEFAULT_SHARED_ASSET_CACHE_MAX_ENTRIES;

  const geometries = new Map<string, G>();
  const materials = new Map<string, M>();
  const insertionOrder: CacheOrderEntry[] = [];

  let hits = 0;
  let misses = 0;
  let disposedCount = 0;

  function evictOldestIfNeeded(): number {
    let evicted = 0;
    while (geometries.size + materials.size > safeMaxEntries && insertionOrder.length > 0) {
      const oldest = insertionOrder.shift();
      if (!oldest) {
        break;
      }

      if (oldest.kind === 'geometry') {
        const resource = geometries.get(oldest.key);
        if (resource !== undefined) {
          geometries.delete(oldest.key);
          safeDisposeResource(resource);
          disposedCount += 1;
          evicted += 1;
        }
      } else {
        const resource = materials.get(oldest.key);
        if (resource !== undefined) {
          materials.delete(oldest.key);
          safeDisposeResource(resource);
          disposedCount += 1;
          evicted += 1;
        }
      }
    }
    return evicted;
  }

  function getOrCreateGeometry(key: string, factory: () => G): G {
    const canonicalKey = String(key);
    const existing = geometries.get(canonicalKey);
    if (existing !== undefined) {
      hits += 1;
      return existing;
    }

    misses += 1;
    const created = factory();
    geometries.set(canonicalKey, created);
    insertionOrder.push({ kind: 'geometry', key: canonicalKey });
    evictOldestIfNeeded();
    return created;
  }

  function getOrCreateMaterial(key: string, factory: () => M): M {
    const canonicalKey = String(key);
    const existing = materials.get(canonicalKey);
    if (existing !== undefined) {
      hits += 1;
      return existing;
    }

    misses += 1;
    const created = factory();
    materials.set(canonicalKey, created);
    insertionOrder.push({ kind: 'material', key: canonicalKey });
    evictOldestIfNeeded();
    return created;
  }

  function disposeAll(): number {
    let disposedNow = 0;
    for (const geometry of geometries.values()) {
      safeDisposeResource(geometry);
      disposedNow += 1;
    }
    for (const material of materials.values()) {
      safeDisposeResource(material);
      disposedNow += 1;
    }
    geometries.clear();
    materials.clear();
    insertionOrder.length = 0;
    disposedCount += disposedNow;
    return disposedNow;
  }

  function getStats(): SharedAssetCacheStats {
    return Object.freeze({
      geometryCount: geometries.size,
      materialCount: materials.size,
      hits,
      misses,
      disposedCount,
    });
  }

  return {
    maxEntries: safeMaxEntries,
    getOrCreateGeometry,
    getOrCreateMaterial,
    getStats,
    evictOldestIfNeeded,
    disposeAll,
  };
}
