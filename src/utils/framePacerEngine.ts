import {
  resolveActiveTargetFps,
  type ActiveTargetFpsOptions,
  type ThermalProfileConfig,
} from './thermalPerformanceEngine';

export const DEFAULT_INTERACTION_WAKE_MS = 1200;
export const DEFAULT_MAX_DELTA_SEC = 0.1;

const MIN_CLAMPED_FPS = 1;
const MAX_CLAMPED_FPS = 120;
const FRAME_JITTER_TOLERANCE_MS = 0.5;

export interface FramePacerState {
  lastRenderTimestampMs: number;
  lastInteractionTimestampMs: number;
  renderedFrameCount: number;
  skippedFrameCount: number;
  lastDeltaSec: number;
  effectiveTargetFps: number;
  isPaused: boolean;
}

export interface FramePacerContext {
  readonly profile: ThermalProfileConfig;
  readonly isDocumentHidden: boolean;
  readonly isModalOverlayOpen: boolean;
  readonly interactionWakeMs?: number;
  readonly maxDeltaSec?: number;
}

/**
 * Pre-allocated lookup table for all 8 boolean combinations of ActiveTargetFpsOptions
 * so `shouldRenderFrameInPlace` incurs zero heap allocations per frame.
 */
const ACTIVE_FPS_OPTIONS_TABLE: readonly ActiveTargetFpsOptions[] = Object.freeze([
  Object.freeze({ isDocumentHidden: false, isModalOverlayOpen: false, isUserInteracting: false }),
  Object.freeze({ isDocumentHidden: false, isModalOverlayOpen: false, isUserInteracting: true }),
  Object.freeze({ isDocumentHidden: false, isModalOverlayOpen: true, isUserInteracting: false }),
  Object.freeze({ isDocumentHidden: false, isModalOverlayOpen: true, isUserInteracting: true }),
  Object.freeze({ isDocumentHidden: true, isModalOverlayOpen: false, isUserInteracting: false }),
  Object.freeze({ isDocumentHidden: true, isModalOverlayOpen: false, isUserInteracting: true }),
  Object.freeze({ isDocumentHidden: true, isModalOverlayOpen: true, isUserInteracting: false }),
  Object.freeze({ isDocumentHidden: true, isModalOverlayOpen: true, isUserInteracting: true }),
]);

/**
 * Creates a fresh mutable FramePacerState intended to be reused in-place across the render loop.
 */
export function createFramePacerState(initialTimestampMs?: number): FramePacerState {
  const safeInitialTimestampMs =
    typeof initialTimestampMs === 'number' && Number.isFinite(initialTimestampMs)
      ? initialTimestampMs
      : 0;

  return {
    lastRenderTimestampMs: safeInitialTimestampMs,
    lastInteractionTimestampMs: Number.NEGATIVE_INFINITY,
    renderedFrameCount: 0,
    skippedFrameCount: 0,
    lastDeltaSec: 0,
    effectiveTargetFps: 0,
    isPaused: false,
  };
}

/**
 * Records a user interaction timestamp in-place (ignoring non-finite timestamps)
 * to temporarily keep active FPS during pointer/wheel/touch activity.
 */
export function markFramePacerInteraction(state: FramePacerState, nowMs: number): void {
  if (typeof nowMs !== 'number' || !Number.isFinite(nowMs)) {
    return;
  }
  state.lastInteractionTimestampMs = nowMs;
}

/**
 * Computes the minimum frame interval in milliseconds for a target FPS,
 * clamped cleanly to [1, 120] FPS. Returns Infinity when paused or invalid.
 */
export function computeMinFrameIntervalMs(targetFps: number): number {
  if (typeof targetFps !== 'number' || !Number.isFinite(targetFps) || targetFps <= 0) {
    return Number.POSITIVE_INFINITY;
  }
  const clampedFps = Math.min(MAX_CLAMPED_FPS, Math.max(MIN_CLAMPED_FPS, targetFps));
  return 1000 / clampedFps;
}

/**
 * Zero-allocation hot-loop frame pacer decision function.
 * Mutates `state` in-place and returns `true` when the caller should render a frame,
 * or `false` when the frame should be skipped to conserve thermal/battery headroom.
 */
export function shouldRenderFrameInPlace(
  state: FramePacerState,
  nowMs: number,
  context: FramePacerContext,
): boolean {
  if (typeof nowMs !== 'number' || !Number.isFinite(nowMs)) {
    state.skippedFrameCount += 1;
    return false;
  }

  const rawWakeMs = context.interactionWakeMs;
  const safeWakeMs =
    typeof rawWakeMs === 'number' && Number.isFinite(rawWakeMs) && rawWakeMs >= 0
      ? rawWakeMs
      : DEFAULT_INTERACTION_WAKE_MS;

  const rawMaxDeltaSec = context.maxDeltaSec;
  const safeMaxDeltaSec =
    typeof rawMaxDeltaSec === 'number' && Number.isFinite(rawMaxDeltaSec) && rawMaxDeltaSec > 0
      ? rawMaxDeltaSec
      : DEFAULT_MAX_DELTA_SEC;

  const sinceInteractionMs = nowMs - state.lastInteractionTimestampMs;
  const isUserInteracting =
    Number.isFinite(state.lastInteractionTimestampMs) &&
    sinceInteractionMs >= 0 &&
    sinceInteractionMs <= safeWakeMs;

  const optionsIndex =
    (context.isDocumentHidden ? 4 : 0) |
    (context.isModalOverlayOpen ? 2 : 0) |
    (isUserInteracting ? 1 : 0);

  const rawTargetFps = resolveActiveTargetFps(
    context.profile,
    ACTIVE_FPS_OPTIONS_TABLE[optionsIndex],
  );
  const targetFps =
    typeof rawTargetFps === 'number' && Number.isFinite(rawTargetFps) && rawTargetFps > 0
      ? rawTargetFps
      : 0;

  state.effectiveTargetFps = targetFps;
  state.isPaused = targetFps <= 0;

  if (targetFps <= 0) {
    state.skippedFrameCount += 1;
    state.lastDeltaSec = 0;
    return false;
  }

  const minIntervalMs = computeMinFrameIntervalMs(targetFps);
  if (!Number.isFinite(minIntervalMs)) {
    state.skippedFrameCount += 1;
    state.lastDeltaSec = 0;
    return false;
  }

  const hasValidLastRender = Number.isFinite(state.lastRenderTimestampMs);
  if (
    state.renderedFrameCount <= 0 ||
    !hasValidLastRender ||
    nowMs < state.lastRenderTimestampMs
  ) {
    const fallbackDeltaSec = Math.min(safeMaxDeltaSec, Math.max(0, 1 / targetFps));
    state.lastDeltaSec = fallbackDeltaSec;
    state.lastRenderTimestampMs = nowMs;
    state.renderedFrameCount += 1;
    return true;
  }

  const elapsedMs = nowMs - state.lastRenderTimestampMs;
  if (elapsedMs + FRAME_JITTER_TOLERANCE_MS < minIntervalMs) {
    state.skippedFrameCount += 1;
    return false;
  }

  const rawDeltaSec = elapsedMs / 1000;
  state.lastDeltaSec = Math.min(safeMaxDeltaSec, Math.max(0, rawDeltaSec));
  state.lastRenderTimestampMs = nowMs;
  state.renderedFrameCount += 1;
  return true;
}

/**
 * Resets frame counters and timing stats cleanly in-place without reallocating `state`.
 */
export function resetFramePacerStats(state: FramePacerState, nowMs?: number): void {
  state.renderedFrameCount = 0;
  state.skippedFrameCount = 0;
  state.lastDeltaSec = 0;
  state.effectiveTargetFps = 0;
  state.isPaused = false;

  if (typeof nowMs === 'number' && Number.isFinite(nowMs)) {
    state.lastRenderTimestampMs = nowMs;
  } else if (!Number.isFinite(state.lastRenderTimestampMs)) {
    state.lastRenderTimestampMs = 0;
  }
}
