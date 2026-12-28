export const MOBILE_DRAW_CALL_BUDGET = 100 as const;
export const MOBILE_TARGET_FRAME_TIME_MS = 33.4 as const;
export const DEV_GPU_WARNING_COOLDOWN_MS = 4000 as const;

export type GpuBudgetHealthStatus = 'optimal' | 'warning' | 'over_budget';

export interface DevGpuBudgetSnapshot {
  drawCalls: number;
  triangles: number;
  frameTimeMs: number;
  avgFrameTimeMs: number;
  peakDrawCalls: number;
  activeCanvasCount: number;
  activeSceneLabel: string;
  isDrawCallOverBudget: boolean;
  isMultiCanvasViolation: boolean;
  lastUpdatedAtMs: number;
  sampleCount: number;
}

const EMA_ALPHA = 0.12;
const MAX_REASONABLE_FRAME_TIME_MS = 2000;

/**
 * Single pre-allocated mutable telemetry struct.
 * Written in place inside `useFrame` with zero object allocations and zero React `setState`.
 */
export const DEV_GPU_BUDGET_STATE: DevGpuBudgetSnapshot = {
  drawCalls: 0,
  triangles: 0,
  frameTimeMs: 0,
  avgFrameTimeMs: 0,
  peakDrawCalls: 0,
  activeCanvasCount: 0,
  activeSceneLabel: 'none',
  isDrawCallOverBudget: false,
  isMultiCanvasViolation: false,
  lastUpdatedAtMs: 0,
  sampleCount: 0,
};

function sanitizeNonNegativeFinite(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return value;
}

function sanitizeFrameTimeMs(value: number): number {
  const safe = sanitizeNonNegativeFinite(value);
  return safe > MAX_REASONABLE_FRAME_TIME_MS ? MAX_REASONABLE_FRAME_TIME_MS : safe;
}

/**
 * Updates the pre-allocated telemetry struct in place.
 * Safe to invoke directly inside R3F `useFrame` (0 allocations, 0 React state updates).
 */
export function recordGpuFrameSampleInPlace(
  drawCalls: number,
  triangles: number,
  frameTimeMs: number,
  activeCanvasCount?: number,
  sceneLabel?: string,
  nowMs?: number,
): void {
  const safeCalls = Math.floor(sanitizeNonNegativeFinite(drawCalls));
  const safeTriangles = Math.floor(sanitizeNonNegativeFinite(triangles));
  const safeFrameMs = sanitizeFrameTimeMs(frameTimeMs);

  DEV_GPU_BUDGET_STATE.drawCalls = safeCalls;
  DEV_GPU_BUDGET_STATE.triangles = safeTriangles;
  DEV_GPU_BUDGET_STATE.frameTimeMs = safeFrameMs;

  if (DEV_GPU_BUDGET_STATE.sampleCount === 0) {
    DEV_GPU_BUDGET_STATE.avgFrameTimeMs = safeFrameMs;
  } else {
    DEV_GPU_BUDGET_STATE.avgFrameTimeMs =
      DEV_GPU_BUDGET_STATE.avgFrameTimeMs * (1 - EMA_ALPHA) + safeFrameMs * EMA_ALPHA;
  }

  if (safeCalls > DEV_GPU_BUDGET_STATE.peakDrawCalls) {
    DEV_GPU_BUDGET_STATE.peakDrawCalls = safeCalls;
  }

  if (typeof activeCanvasCount === 'number' && Number.isFinite(activeCanvasCount)) {
    const safeCount = Math.max(0, Math.floor(activeCanvasCount));
    DEV_GPU_BUDGET_STATE.activeCanvasCount = safeCount;
    DEV_GPU_BUDGET_STATE.isMultiCanvasViolation = safeCount > 1;
  }

  if (typeof sceneLabel === 'string' && sceneLabel.length > 0) {
    DEV_GPU_BUDGET_STATE.activeSceneLabel = sceneLabel;
  }

  DEV_GPU_BUDGET_STATE.isDrawCallOverBudget = safeCalls >= MOBILE_DRAW_CALL_BUDGET;
  DEV_GPU_BUDGET_STATE.sampleCount += 1;
  DEV_GPU_BUDGET_STATE.lastUpdatedAtMs =
    typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
}

export function syncActiveCanvasCountInPlace(count: number, sceneLabel?: string): void {
  const safeCount =
    typeof count === 'number' && Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  DEV_GPU_BUDGET_STATE.activeCanvasCount = safeCount;
  DEV_GPU_BUDGET_STATE.isMultiCanvasViolation = safeCount > 1;
  if (typeof sceneLabel === 'string' && sceneLabel.length > 0) {
    DEV_GPU_BUDGET_STATE.activeSceneLabel = sceneLabel;
  }
}

export function resetGpuBudgetSnapshotInPlace(): void {
  DEV_GPU_BUDGET_STATE.drawCalls = 0;
  DEV_GPU_BUDGET_STATE.triangles = 0;
  DEV_GPU_BUDGET_STATE.frameTimeMs = 0;
  DEV_GPU_BUDGET_STATE.avgFrameTimeMs = 0;
  DEV_GPU_BUDGET_STATE.peakDrawCalls = 0;
  DEV_GPU_BUDGET_STATE.activeCanvasCount = 0;
  DEV_GPU_BUDGET_STATE.activeSceneLabel = 'none';
  DEV_GPU_BUDGET_STATE.isDrawCallOverBudget = false;
  DEV_GPU_BUDGET_STATE.isMultiCanvasViolation = false;
  DEV_GPU_BUDGET_STATE.lastUpdatedAtMs = 0;
  DEV_GPU_BUDGET_STATE.sampleCount = 0;
}

export function evaluateGpuBudgetStatus(snapshot: DevGpuBudgetSnapshot): GpuBudgetHealthStatus {
  if (snapshot.isMultiCanvasViolation || snapshot.drawCalls >= MOBILE_DRAW_CALL_BUDGET) {
    return 'over_budget';
  }
  if (
    snapshot.drawCalls >= Math.floor(MOBILE_DRAW_CALL_BUDGET * 0.8) ||
    snapshot.avgFrameTimeMs > MOBILE_TARGET_FRAME_TIME_MS
  ) {
    return 'warning';
  }
  return 'optimal';
}
