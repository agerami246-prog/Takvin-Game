/**
 * نگهبان خودکار فریم‌ریت Zero-Allocation (Runtime FPS Scaler Engine — ROLE_23)
 *
 * با استفاده از بافر حلقوی ثابت Float32Array(30) بدون هیچ تخصیص حافظه در حلقه رندر،
 * فریم‌ریت واقعی را می‌سنجد و در صورت افت پایدار زیر 26 FPS سطح بار گرافیکی را
 * به‌صورت خودکار کاهش می‌دهد (0 -> 1 -> 2) و هنگام آزادی سخت‌افزار بازیابی می‌کند.
 */

export type RuntimeFpsScaleLevel = 0 | 1 | 2;

export const FPS_RING_SIZE = 30 as const;
export const FPS_DOWNGRADE_THRESHOLD = 26 as const;
export const FPS_RECOVER_THRESHOLD = 50 as const;
export const FPS_DOWNGRADE_HOLD_MS = 2400 as const;
export const FPS_RECOVER_HOLD_MS = 6500 as const;

export interface RuntimeFpsScalerState {
  readonly samplesMs: Float32Array;
  cursor: number;
  sampleCount: number;
  sumMs: number;
  scaleLevel: RuntimeFpsScaleLevel;
  lowFpsAccumMs: number;
  highFpsAccumMs: number;
  smoothedFps: number;
}

export function createRuntimeFpsScalerState(): RuntimeFpsScalerState {
  return {
    samplesMs: new Float32Array(FPS_RING_SIZE),
    cursor: 0,
    sampleCount: 0,
    sumMs: 0,
    scaleLevel: 0,
    lowFpsAccumMs: 0,
    highFpsAccumMs: 0,
    smoothedFps: 60,
  };
}

/**
 * Records a frame delta (in ms) in-place with ZERO heap allocations.
 * Returns `true` ONLY when `state.scaleLevel` changed so React commits happen rarely.
 */
export function recordFrameDeltaInPlace(
  state: RuntimeFpsScalerState,
  deltaMs: number,
): boolean {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
    return false;
  }
  // Ignore tab-switch / modal-pause spikes (> 500ms)
  if (deltaMs > 500) {
    return false;
  }

  const clampedDelta = Math.max(4, deltaMs);
  if (state.sampleCount >= FPS_RING_SIZE) {
    state.sumMs -= state.samplesMs[state.cursor];
  } else {
    state.sampleCount += 1;
  }
  state.samplesMs[state.cursor] = clampedDelta;
  state.sumMs += clampedDelta;
  state.cursor = (state.cursor + 1) % FPS_RING_SIZE;

  if (state.sampleCount < 10) {
    return false;
  }

  const avgMs = state.sumMs / state.sampleCount;
  const fps = avgMs > 0 ? 1000 / avgMs : 60;
  state.smoothedFps = Math.round(fps);

  if (fps < FPS_DOWNGRADE_THRESHOLD) {
    state.lowFpsAccumMs += clampedDelta;
    state.highFpsAccumMs = 0;
    if (state.lowFpsAccumMs >= FPS_DOWNGRADE_HOLD_MS && state.scaleLevel < 2) {
      state.scaleLevel = (state.scaleLevel + 1) as RuntimeFpsScaleLevel;
      state.lowFpsAccumMs = 0;
      return true;
    }
  } else if (fps >= FPS_RECOVER_THRESHOLD) {
    state.highFpsAccumMs += clampedDelta;
    state.lowFpsAccumMs = 0;
    if (state.highFpsAccumMs >= FPS_RECOVER_HOLD_MS && state.scaleLevel > 0) {
      state.scaleLevel = (state.scaleLevel - 1) as RuntimeFpsScaleLevel;
      state.highFpsAccumMs = 0;
      return true;
    }
  } else {
    state.lowFpsAccumMs = Math.max(0, state.lowFpsAccumMs - clampedDelta * 0.5);
    state.highFpsAccumMs = Math.max(0, state.highFpsAccumMs - clampedDelta * 0.5);
  }

  return false;
}

export function resetRuntimeFpsScalerInPlace(state: RuntimeFpsScalerState): void {
  state.samplesMs.fill(0);
  state.cursor = 0;
  state.sampleCount = 0;
  state.sumMs = 0;
  state.lowFpsAccumMs = 0;
  state.highFpsAccumMs = 0;
  state.smoothedFps = 60;
}
