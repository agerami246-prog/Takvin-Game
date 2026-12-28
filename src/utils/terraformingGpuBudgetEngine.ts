import {
  getThermalProfile,
  isThermalPresetId,
  type ThermalPresetId,
  type ThermalProfileConfig,
} from './thermalPerformanceEngine';

export const TERRAFORMING_GPU_BUDGET_SCHEMA_VERSION = 2 as const;

export const GPU_FRAME_SAMPLE_WINDOW = 60 as const;

export type TerraformingGpuBudgetStatus = 'optimal' | 'caution' | 'over_budget';

export interface TerraformingGpuBudgetThresholds {
  readonly presetId: ThermalPresetId;
  readonly labelFa: string;
  readonly targetFps: number;
  readonly maxFrameTimeMs: number;
  readonly maxDrawCalls: number;
  readonly maxTriangles: number;
  readonly maxGeometries: number;
  readonly maxTextures: number;
  readonly maxActivePointLights: number;
  readonly maxDpr: number;
  readonly enableShadows: boolean;
  readonly shadowMapSize: number;
  readonly enableAntialias: boolean;
}

export const TERRAFORMING_GPU_BUDGET_THRESHOLDS: Readonly<
  Record<ThermalPresetId, TerraformingGpuBudgetThresholds>
> = Object.freeze({
  ultra_cool: Object.freeze({
    presetId: 'ultra_cool',
    labelFa: 'فوق‌خنک',
    targetFps: 30,
    maxFrameTimeMs: 34.5,
    maxDrawCalls: 48,
    maxTriangles: 55_000,
    maxGeometries: 64,
    maxTextures: 10,
    maxActivePointLights: 2,
    maxDpr: 1.0,
    enableShadows: false,
    shadowMapSize: 512,
    enableAntialias: false,
  }),
  balanced: Object.freeze({
    presetId: 'balanced',
    labelFa: 'متعادل',
    targetFps: 45,
    maxFrameTimeMs: 23.5,
    maxDrawCalls: 72,
    maxTriangles: 85_000,
    maxGeometries: 88,
    maxTextures: 14,
    maxActivePointLights: 4,
    maxDpr: 1.25,
    enableShadows: true,
    shadowMapSize: 1024,
    enableAntialias: false,
  }),
  high_quality: Object.freeze({
    presetId: 'high_quality',
    labelFa: 'کیفیت بالا',
    targetFps: 60,
    maxFrameTimeMs: 17.5,
    maxDrawCalls: 96,
    maxTriangles: 120_000,
    maxGeometries: 112,
    maxTextures: 18,
    maxActivePointLights: 6,
    maxDpr: 1.5,
    enableShadows: true,
    shadowMapSize: 2048,
    enableAntialias: true,
  }),
});

export interface TerraformingGpuFrameSample {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  frameDeltaSec: number;
  activeLayerCount: number;
  activePointLightCount: number;
  prefersReducedMotion: boolean;
}

export interface TerraformingGpuBudgetState {
  readonly schemaVersion: typeof TERRAFORMING_GPU_BUDGET_SCHEMA_VERSION;
  thermalPresetId: ThermalPresetId;
  frameCount: number;
  skippedFrameCount: number;
  // Rolling frame-time ring buffer (pre-allocated once, mutated in-place)
  frameTimeMsRing: Float32Array;
  ringWriteIndex: number;
  ringFilledCount: number;
  frameTimeMsSum: number;
  emaFps: number;
  lastFrameTimeMs: number;
  // Current WebGL renderer counters
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  activeLayerCount: number;
  activePointLightCount: number;
  // Session baseline & peaks for leak / spike detection
  baselineGeometries: number;
  baselineTextures: number;
  hasBaseline: boolean;
  peakDrawCalls: number;
  peakTriangles: number;
  peakGeometries: number;
  peakTextures: number;
  // Utilization ratios [0..2+]
  drawCallRatio: number;
  triangleRatio: number;
  geometryRatio: number;
  textureRatio: number;
  frameTimeRatio: number;
  status: TerraformingGpuBudgetStatus;
  prefersReducedMotion: boolean;
  disposed: boolean;
}

export interface TerraformingGpuBudgetSummary {
  readonly schemaVersion: typeof TERRAFORMING_GPU_BUDGET_SCHEMA_VERSION;
  readonly thermalPresetId: ThermalPresetId;
  readonly thermalLabelFa: string;
  readonly status: TerraformingGpuBudgetStatus;
  readonly statusFa: string;
  readonly targetFps: number;
  readonly currentFps: number;
  readonly avgFrameTimeMs: number;
  readonly drawCalls: number;
  readonly maxDrawCalls: number;
  readonly drawCallPercent: number;
  readonly triangles: number;
  readonly maxTriangles: number;
  readonly trianglePercent: number;
  readonly geometries: number;
  readonly maxGeometries: number;
  readonly geometryDeltaFromBaseline: number;
  readonly textures: number;
  readonly maxTextures: number;
  readonly textureDeltaFromBaseline: number;
  readonly activeLayerCount: number;
  readonly activePointLightCount: number;
  readonly maxActivePointLights: number;
  readonly peakDrawCalls: number;
  readonly peakTriangles: number;
  readonly frameCount: number;
  readonly skippedFrameCount: number;
  readonly prefersReducedMotion: boolean;
}

export interface TerraformingGpuAuditPersistedPrefsV2 {
  readonly schemaVersion: typeof TERRAFORMING_GPU_BUDGET_SCHEMA_VERSION;
  readonly thermalPresetId?: ThermalPresetId;
  readonly lastPeakDrawCalls?: number;
  readonly lastPeakTriangles?: number;
}

export interface DisposableGpuResource {
  dispose(): void;
}

export interface TerraformingDisposalTracker {
  readonly registeredCount: number;
  readonly disposedCount: number;
  readonly activeCount: number;
  readonly isClean: boolean;
  register(resource: DisposableGpuResource | null | undefined): boolean;
  disposeAll(): number;
}

function sanitizeNonNegativeInt(value: number, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.trunc(value);
}

function sanitizePositiveFinite(value: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return value;
}

function clampRatio(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.min(2.5, value);
}

/**
 * Resolves the GPU/memory budget thresholds for a given thermal preset,
 * falling back safely to 'balanced' for unknown or missing inputs.
 */
export function getTerraformingGpuBudgetThresholds(
  presetId?: string | null,
): TerraformingGpuBudgetThresholds {
  if (isThermalPresetId(presetId)) {
    return TERRAFORMING_GPU_BUDGET_THRESHOLDS[presetId];
  }
  return TERRAFORMING_GPU_BUDGET_THRESHOLDS.balanced;
}

/**
 * Maps a ThermalProfileConfig directly to its corresponding GPU budget thresholds.
 */
export function resolveTerraformingGpuThresholdsFromProfile(
  profile?: ThermalProfileConfig | null,
): TerraformingGpuBudgetThresholds {
  return getTerraformingGpuBudgetThresholds(profile?.presetId);
}

/**
 * Creates a pre-allocated reusable frame sample struct (zero allocations in useFrame).
 */
export function createTerraformingGpuFrameSample(): TerraformingGpuFrameSample {
  return {
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    frameDeltaSec: 1 / 60,
    activeLayerCount: 0,
    activePointLightCount: 0,
    prefersReducedMotion: false,
  };
}

/**
 * Creates a pre-allocated mutable GPU budget auditor state intended for in-place updates.
 */
export function createTerraformingGpuBudgetState(
  presetId: ThermalPresetId = 'balanced',
): TerraformingGpuBudgetState {
  const safePreset: ThermalPresetId = isThermalPresetId(presetId) ? presetId : 'balanced';
  const thresholds = TERRAFORMING_GPU_BUDGET_THRESHOLDS[safePreset];

  return {
    schemaVersion: TERRAFORMING_GPU_BUDGET_SCHEMA_VERSION,
    thermalPresetId: safePreset,
    frameCount: 0,
    skippedFrameCount: 0,
    frameTimeMsRing: new Float32Array(GPU_FRAME_SAMPLE_WINDOW),
    ringWriteIndex: 0,
    ringFilledCount: 0,
    frameTimeMsSum: 0,
    emaFps: thresholds.targetFps,
    lastFrameTimeMs: 1000 / thresholds.targetFps,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    activeLayerCount: 0,
    activePointLightCount: 0,
    baselineGeometries: 0,
    baselineTextures: 0,
    hasBaseline: false,
    peakDrawCalls: 0,
    peakTriangles: 0,
    peakGeometries: 0,
    peakTextures: 0,
    drawCallRatio: 0,
    triangleRatio: 0,
    geometryRatio: 0,
    textureRatio: 0,
    frameTimeRatio: 0,
    status: 'optimal',
    prefersReducedMotion: false,
    disposed: false,
  };
}

/**
 * Updates the active thermal preset in-place and immediately re-evaluates budget ratios.
 */
export function setTerraformingGpuBudgetPresetInPlace(
  state: TerraformingGpuBudgetState,
  presetId: ThermalPresetId,
): void {
  if (!state || state.disposed || !isThermalPresetId(presetId)) {
    return;
  }
  state.thermalPresetId = presetId;
  recomputeBudgetStatusInPlace(state);
}

/**
 * Records a frame-pacer skipped frame cleanly in-place (zero allocations).
 */
export function recordTerraformingGpuSkippedFrameInPlace(
  state: TerraformingGpuBudgetState,
): void {
  if (!state || state.disposed) {
    return;
  }
  state.skippedFrameCount += 1;
}

/**
 * Resets peak and baseline leak counters in-place without reallocating the ring buffer.
 */
export function resetTerraformingGpuBudgetPeaksInPlace(
  state: TerraformingGpuBudgetState,
): void {
  if (!state || state.disposed) {
    return;
  }
  state.peakDrawCalls = state.drawCalls;
  state.peakTriangles = state.triangles;
  state.peakGeometries = state.geometries;
  state.peakTextures = state.textures;
  state.baselineGeometries = state.geometries;
  state.baselineTextures = state.textures;
  state.hasBaseline = state.frameCount > 0;
}

function recomputeBudgetStatusInPlace(state: TerraformingGpuBudgetState): void {
  const thresholds = TERRAFORMING_GPU_BUDGET_THRESHOLDS[state.thermalPresetId];
  state.drawCallRatio = clampRatio(state.drawCalls / thresholds.maxDrawCalls);
  state.triangleRatio = clampRatio(state.triangles / thresholds.maxTriangles);
  state.geometryRatio = clampRatio(state.geometries / thresholds.maxGeometries);
  state.textureRatio = clampRatio(state.textures / thresholds.maxTextures);

  const avgMs =
    state.ringFilledCount > 0
      ? state.frameTimeMsSum / state.ringFilledCount
      : state.lastFrameTimeMs;
  state.frameTimeRatio = clampRatio(avgMs / thresholds.maxFrameTimeMs);

  const maxCoreRatio = Math.max(
    state.drawCallRatio,
    state.triangleRatio,
    state.geometryRatio,
    state.textureRatio,
  );

  if (maxCoreRatio > 1.0 || state.activePointLightCount > thresholds.maxActivePointLights) {
    state.status = 'over_budget';
  } else if (maxCoreRatio >= 0.8 || state.frameTimeRatio > 1.08) {
    state.status = 'caution';
  } else {
    state.status = 'optimal';
  }
}

/**
 * 100% Zero-Allocation hot-loop GPU budget recorder.
 * Mutates `state` in-place from WebGLRenderer.info counters and frame delta.
 */
export function recordTerraformingGpuFrameInPlace(
  state: TerraformingGpuBudgetState,
  sample: TerraformingGpuFrameSample,
): void {
  if (!state || state.disposed || !sample) {
    return;
  }

  const drawCalls = sanitizeNonNegativeInt(sample.drawCalls, 0);
  const triangles = sanitizeNonNegativeInt(sample.triangles, 0);
  const geometries = sanitizeNonNegativeInt(sample.geometries, 0);
  const textures = sanitizeNonNegativeInt(sample.textures, 0);
  const activeLayerCount = sanitizeNonNegativeInt(sample.activeLayerCount, 0);
  const activePointLightCount = sanitizeNonNegativeInt(sample.activePointLightCount, 0);

  const thresholds = TERRAFORMING_GPU_BUDGET_THRESHOLDS[state.thermalPresetId];
  const fallbackDeltaSec = 1 / thresholds.targetFps;
  const clampedDeltaSec = Math.min(
    0.25,
    Math.max(1 / 240, sanitizePositiveFinite(sample.frameDeltaSec, fallbackDeltaSec)),
  );
  const frameTimeMs = clampedDeltaSec * 1000;
  const instantFps = 1 / clampedDeltaSec;

  const ring = state.frameTimeMsRing;
  const ringLen = ring.length;
  if (ringLen > 0) {
    const idx = state.ringWriteIndex;
    if (state.ringFilledCount >= ringLen) {
      state.frameTimeMsSum -= ring[idx];
    } else {
      state.ringFilledCount += 1;
    }
    ring[idx] = frameTimeMs;
    state.frameTimeMsSum += frameTimeMs;
    if (state.frameTimeMsSum < 0 || !Number.isFinite(state.frameTimeMsSum)) {
      state.frameTimeMsSum = frameTimeMs;
    }
    state.ringWriteIndex = (idx + 1) % ringLen;
  }

  state.frameCount += 1;
  state.lastFrameTimeMs = frameTimeMs;
  if (state.frameCount === 1) {
    state.emaFps = instantFps;
  } else {
    state.emaFps = state.emaFps * 0.88 + instantFps * 0.12;
  }

  state.drawCalls = drawCalls;
  state.triangles = triangles;
  state.geometries = geometries;
  state.textures = textures;
  state.activeLayerCount = activeLayerCount;
  state.activePointLightCount = activePointLightCount;
  state.prefersReducedMotion = sample.prefersReducedMotion === true;

  if (!state.hasBaseline && state.frameCount >= 4) {
    state.baselineGeometries = geometries;
    state.baselineTextures = textures;
    state.hasBaseline = true;
  }

  if (drawCalls > state.peakDrawCalls) state.peakDrawCalls = drawCalls;
  if (triangles > state.peakTriangles) state.peakTriangles = triangles;
  if (geometries > state.peakGeometries) state.peakGeometries = geometries;
  if (textures > state.peakTextures) state.peakTextures = textures;

  recomputeBudgetStatusInPlace(state);
}

/**
 * Produces a UI-ready immutable summary snapshot (only called on UI polling intervals, NEVER in useFrame).
 */
export function sampleTerraformingGpuBudgetSummary(
  state: TerraformingGpuBudgetState,
): TerraformingGpuBudgetSummary {
  const safePreset: ThermalPresetId =
    state && isThermalPresetId(state.thermalPresetId) ? state.thermalPresetId : 'balanced';
  const thresholds = TERRAFORMING_GPU_BUDGET_THRESHOLDS[safePreset];
  const profile = getThermalProfile(safePreset);

  if (!state) {
    return {
      schemaVersion: TERRAFORMING_GPU_BUDGET_SCHEMA_VERSION,
      thermalPresetId: safePreset,
      thermalLabelFa: thresholds.labelFa,
      status: 'optimal',
      statusFa: 'بهینه',
      targetFps: profile.targetFps,
      currentFps: profile.targetFps,
      avgFrameTimeMs: Number((1000 / profile.targetFps).toFixed(1)),
      drawCalls: 0,
      maxDrawCalls: thresholds.maxDrawCalls,
      drawCallPercent: 0,
      triangles: 0,
      maxTriangles: thresholds.maxTriangles,
      trianglePercent: 0,
      geometries: 0,
      maxGeometries: thresholds.maxGeometries,
      geometryDeltaFromBaseline: 0,
      textures: 0,
      maxTextures: thresholds.maxTextures,
      textureDeltaFromBaseline: 0,
      activeLayerCount: 0,
      activePointLightCount: 0,
      maxActivePointLights: thresholds.maxActivePointLights,
      peakDrawCalls: 0,
      peakTriangles: 0,
      frameCount: 0,
      skippedFrameCount: 0,
      prefersReducedMotion: false,
    };
  }

  const avgMs =
    state.ringFilledCount > 0 && Number.isFinite(state.frameTimeMsSum)
      ? state.frameTimeMsSum / state.ringFilledCount
      : state.lastFrameTimeMs;
  const safeAvgMs = Number.isFinite(avgMs) && avgMs > 0 ? avgMs : 1000 / thresholds.targetFps;
  const safeFps =
    Number.isFinite(state.emaFps) && state.emaFps > 0
      ? Math.min(120, Math.round(state.emaFps))
      : thresholds.targetFps;

  const statusFa =
    state.status === 'over_budget'
      ? 'فشار بالا'
      : state.status === 'caution'
        ? 'مرزی'
        : 'بهینه';

  const drawCallPercent = Math.min(
    200,
    Math.round((state.drawCalls / Math.max(1, thresholds.maxDrawCalls)) * 100),
  );
  const trianglePercent = Math.min(
    200,
    Math.round((state.triangles / Math.max(1, thresholds.maxTriangles)) * 100),
  );

  return {
    schemaVersion: TERRAFORMING_GPU_BUDGET_SCHEMA_VERSION,
    thermalPresetId: safePreset,
    thermalLabelFa: thresholds.labelFa,
    status: state.status,
    statusFa,
    targetFps: thresholds.targetFps,
    currentFps: safeFps,
    avgFrameTimeMs: Number(safeAvgMs.toFixed(1)),
    drawCalls: state.drawCalls,
    maxDrawCalls: thresholds.maxDrawCalls,
    drawCallPercent,
    triangles: state.triangles,
    maxTriangles: thresholds.maxTriangles,
    trianglePercent,
    geometries: state.geometries,
    maxGeometries: thresholds.maxGeometries,
    geometryDeltaFromBaseline: state.hasBaseline
      ? state.geometries - state.baselineGeometries
      : 0,
    textures: state.textures,
    maxTextures: thresholds.maxTextures,
    textureDeltaFromBaseline: state.hasBaseline
      ? state.textures - state.baselineTextures
      : 0,
    activeLayerCount: state.activeLayerCount,
    activePointLightCount: state.activePointLightCount,
    maxActivePointLights: thresholds.maxActivePointLights,
    peakDrawCalls: state.peakDrawCalls,
    peakTriangles: state.peakTriangles,
    frameCount: state.frameCount,
    skippedFrameCount: state.skippedFrameCount,
    prefersReducedMotion: state.prefersReducedMotion,
  };
}

/**
 * Serializes optional schemaVersion: 2 GPU audit preferences without mutating or breaking older saves.
 */
export function serializeTerraformingGpuAuditPreferences(
  state: TerraformingGpuBudgetState,
): TerraformingGpuAuditPersistedPrefsV2 {
  const safePreset: ThermalPresetId =
    state && isThermalPresetId(state.thermalPresetId) ? state.thermalPresetId : 'balanced';
  return {
    schemaVersion: TERRAFORMING_GPU_BUDGET_SCHEMA_VERSION,
    thermalPresetId: safePreset,
    lastPeakDrawCalls: sanitizeNonNegativeInt(state?.peakDrawCalls ?? 0, 0),
    lastPeakTriangles: sanitizeNonNegativeInt(state?.peakTriangles ?? 0, 0),
  };
}

/**
 * Safely hydrates optional schemaVersion: 2 GPU audit preferences with defensive defaults.
 */
export function deserializeTerraformingGpuAuditPreferences(
  raw: unknown,
  fallbackPreset: ThermalPresetId = 'balanced',
): TerraformingGpuAuditPersistedPrefsV2 {
  const safeFallback: ThermalPresetId = isThermalPresetId(fallbackPreset)
    ? fallbackPreset
    : 'balanced';

  if (!raw || typeof raw !== 'object') {
    return {
      schemaVersion: TERRAFORMING_GPU_BUDGET_SCHEMA_VERSION,
      thermalPresetId: safeFallback,
      lastPeakDrawCalls: 0,
      lastPeakTriangles: 0,
    };
  }

  const record = raw as Record<string, unknown>;
  const presetId = isThermalPresetId(record.thermalPresetId)
    ? record.thermalPresetId
    : safeFallback;
  const lastPeakDrawCalls = sanitizeNonNegativeInt(
    typeof record.lastPeakDrawCalls === 'number' ? record.lastPeakDrawCalls : 0,
    0,
  );
  const lastPeakTriangles = sanitizeNonNegativeInt(
    typeof record.lastPeakTriangles === 'number' ? record.lastPeakTriangles : 0,
    0,
  );

  return {
    schemaVersion: TERRAFORMING_GPU_BUDGET_SCHEMA_VERSION,
    thermalPresetId: presetId,
    lastPeakDrawCalls,
    lastPeakTriangles,
  };
}

/**
 * Creates a deterministic, idempotent GPU resource disposal tracker
 * guaranteeing every registered geometry/material/texture is disposed exactly once on cleanup.
 */
export function createTerraformingDisposalTracker(): TerraformingDisposalTracker {
  const registry = new Set<DisposableGpuResource>();
  let registeredCount = 0;
  let disposedCount = 0;

  return {
    get registeredCount(): number {
      return registeredCount;
    },
    get disposedCount(): number {
      return disposedCount;
    },
    get activeCount(): number {
      return registry.size;
    },
    get isClean(): boolean {
      return registry.size === 0;
    },
    register(resource: DisposableGpuResource | null | undefined): boolean {
      if (!resource || typeof resource.dispose !== 'function') {
        return false;
      }
      if (registry.has(resource)) {
        return false;
      }
      registry.add(resource);
      registeredCount += 1;
      return true;
    },
    disposeAll(): number {
      let newlyDisposed = 0;
      for (const resource of registry) {
        try {
          resource.dispose();
        } catch {
          // Swallow individual WebGL disposal faults so remaining resources still release
        }
        newlyDisposed += 1;
      }
      registry.clear();
      disposedCount += newlyDisposed;
      return newlyDisposed;
    },
  };
}

/**
 * Deterministically clears and marks the GPU budget state as disposed. Idempotent.
 */
export function disposeTerraformingGpuBudgetState(
  state: TerraformingGpuBudgetState | null | undefined,
): void {
  if (!state) {
    return;
  }
  state.frameTimeMsRing.fill(0);
  state.ringWriteIndex = 0;
  state.ringFilledCount = 0;
  state.frameTimeMsSum = 0;
  state.drawCalls = 0;
  state.triangles = 0;
  state.geometries = 0;
  state.textures = 0;
  state.activeLayerCount = 0;
  state.activePointLightCount = 0;
  state.disposed = true;
}
