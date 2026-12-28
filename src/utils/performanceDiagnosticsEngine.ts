/**
 * Pure, deterministic, SSR/test-safe runtime performance diagnostics & telemetry engine
 * (Stability & UX Overhaul — Phase 14, Wave 3).
 *
 * Guarantees:
 * - Zero side effects on import (safe in Node, Vitest, Bun, SSR, and restricted WebViews).
 * - Fixed-size ring buffer (`FpsRollingWindow`) for zero per-frame allocations.
 * - All numeric inputs guarded with `Number.isFinite`.
 * - Opt-in overlay preference defaults to `false` so standard gameplay remains clutter-free.
 */

import type { SaveHealthStatus, StorageLike } from './localSaveResilienceEngine';
import { isThermalPresetId, type ThermalPresetId } from './thermalPerformanceEngine';

export const PERF_DIAGNOSTICS_STORAGE_KEY = 'takvin_perf_diagnostics_v1' as const;

export type PerformanceHealthGrade = 'excellent' | 'good' | 'fair' | 'strained';

export type RuntimeHealthSample = {
  readonly fps: number;
  readonly targetFps: number;
  readonly frameTimeMs: number;
  readonly drawCalls?: number;
  readonly triangles?: number;
  readonly memoryUsedMb?: number;
  readonly presetId: ThermalPresetId;
  readonly saveStatus?: SaveHealthStatus;
};

export type PerformanceHealthSummary = {
  readonly grade: PerformanceHealthGrade;
  readonly gradeLabelFa: string;
  readonly tone: 'success' | 'info' | 'warning' | 'error';
  readonly fpsRatio: number;
  readonly recommendationFa: string;
};

export type FpsRollingWindow = {
  samples: number[];
  cursor: number;
  count: number;
  capacity: number;
};

const MIN_WINDOW_CAPACITY = 8;
const MAX_WINDOW_CAPACITY = 60;
const DEFAULT_WINDOW_CAPACITY = 24;
const FALLBACK_TARGET_FPS = 30;
const MAX_FPS_RATIO = 1.5;

function clampNumber(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function roundToOneDecimal(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.round(value * 10) / 10;
}

function resolveRollingAverage(window: FpsRollingWindow): number {
  if (!window || !Array.isArray(window.samples) || window.samples.length === 0) {
    return 0;
  }

  const activeCount = Math.min(
    Math.max(0, Number.isFinite(window.count) ? Math.floor(window.count) : 0),
    window.samples.length,
    Number.isFinite(window.capacity) && window.capacity > 0
      ? Math.floor(window.capacity)
      : window.samples.length,
  );

  if (activeCount <= 0) {
    return 0;
  }

  let sum = 0;
  let validCount = 0;
  for (let i = 0; i < activeCount; i += 1) {
    const sample = window.samples[i];
    if (typeof sample === 'number' && Number.isFinite(sample) && sample >= 0) {
      sum += sample;
      validCount += 1;
    }
  }

  if (validCount <= 0) {
    return 0;
  }

  return roundToOneDecimal(sum / validCount);
}

/**
 * Allocates a fixed-size ring buffer for rolling FPS tracking.
 * Clamps capacity strictly to [8, 60] (defaults to 24).
 */
export function createFpsRollingWindow(capacity: number = DEFAULT_WINDOW_CAPACITY): FpsRollingWindow {
  const safeCapacity =
    typeof capacity === 'number' && Number.isFinite(capacity)
      ? Math.floor(clampNumber(capacity, MIN_WINDOW_CAPACITY, MAX_WINDOW_CAPACITY))
      : DEFAULT_WINDOW_CAPACITY;

  return {
    samples: new Array<number>(safeCapacity).fill(0),
    cursor: 0,
    count: 0,
    capacity: safeCapacity,
  };
}

/**
 * Writes a finite non-negative FPS sample into the pre-allocated ring buffer in-place
 * (zero allocation) and returns the current rolling average FPS rounded to 1 decimal.
 * Non-finite or negative inputs are safely ignored.
 */
export function pushFpsSampleInPlace(window: FpsRollingWindow, fps: number): number {
  if (!window || !Array.isArray(window.samples) || window.samples.length === 0) {
    return 0;
  }

  const effectiveCapacity = Math.min(
    window.samples.length,
    typeof window.capacity === 'number' && Number.isFinite(window.capacity) && window.capacity > 0
      ? Math.floor(window.capacity)
      : window.samples.length,
  );

  if (effectiveCapacity <= 0) {
    return 0;
  }

  if (typeof fps === 'number' && Number.isFinite(fps) && fps >= 0) {
    const safeCursor =
      typeof window.cursor === 'number' && Number.isFinite(window.cursor) && window.cursor >= 0
        ? Math.floor(window.cursor) % effectiveCapacity
        : 0;

    window.samples[safeCursor] = fps;
    window.cursor = (safeCursor + 1) % effectiveCapacity;
    const prevCount =
      typeof window.count === 'number' && Number.isFinite(window.count) && window.count >= 0
        ? Math.floor(window.count)
        : 0;
    window.count = Math.min(prevCount + 1, effectiveCapacity);
  }

  return resolveRollingAverage(window);
}

/**
 * Evaluates a runtime telemetry snapshot into a deterministic health grade,
 * Persian status badge, semantic tone, and actionable optimization hint.
 */
export function evaluatePerformanceHealth(sample: RuntimeHealthSample): PerformanceHealthSummary {
  const safeFps =
    typeof sample?.fps === 'number' && Number.isFinite(sample.fps) && sample.fps >= 0
      ? sample.fps
      : 0;

  const safeTargetFps =
    typeof sample?.targetFps === 'number' &&
    Number.isFinite(sample.targetFps) &&
    sample.targetFps > 0
      ? sample.targetFps
      : FALLBACK_TARGET_FPS;

  const safePresetId: ThermalPresetId = isThermalPresetId(sample?.presetId)
    ? sample.presetId
    : 'balanced';

  const fpsRatio = clampNumber(safeFps / safeTargetFps, 0, MAX_FPS_RATIO);

  if (fpsRatio >= 0.9) {
    return {
      grade: 'excellent',
      gradeLabelFa: 'عالی',
      tone: 'success',
      fpsRatio,
      recommendationFa: 'عملکرد کاملاً روان و هماهنگ با نرخ فریم هدف است.',
    };
  }

  if (fpsRatio >= 0.72) {
    return {
      grade: 'good',
      gradeLabelFa: 'خوب',
      tone: 'info',
      fpsRatio,
      recommendationFa: 'عملکرد پایدار است و نیازی به تغییر تنظیمات نیست.',
    };
  }

  if (fpsRatio >= 0.5) {
    return {
      grade: 'fair',
      gradeLabelFa: 'متوسط',
      tone: 'warning',
      fpsRatio,
      recommendationFa:
        safePresetId === 'high_quality'
          ? 'برای پایداری بیشتر فریم‌ریت، حالت گرافیک را روی «متعادل» یا «فوق‌خنک» بگذارید.'
          : 'افت فریم خفیف دیده می‌شود؛ در صورت داغ شدن دستگاه حالت «فوق‌خنک» را انتخاب کنید.',
    };
  }

  return {
    grade: 'strained',
    gradeLabelFa: 'زیر فشار',
    tone: 'error',
    fpsRatio,
    recommendationFa:
      safePresetId !== 'ultra_cool'
        ? 'دستگاه زیر فشار است؛ برای کاهش گرما و افزایش روانی به حالت «فوق‌خنک» تغییر دهید.'
        : 'دستگاه زیر فشار است؛ بستن تب‌ها یا برنامه‌های پس‌زمینه به بهبود سرعت کمک می‌کند.',
  };
}

function isStorageLike(candidate: unknown): candidate is StorageLike {
  if (!candidate || typeof candidate !== 'object') {
    return false;
  }
  const maybe = candidate as Partial<StorageLike>;
  return (
    typeof maybe.getItem === 'function' &&
    typeof maybe.setItem === 'function' &&
    typeof maybe.removeItem === 'function'
  );
}

function resolveStorage(explicitStorage?: StorageLike | null): StorageLike | null {
  if (explicitStorage === null) {
    return null;
  }
  if (explicitStorage !== undefined) {
    return isStorageLike(explicitStorage) ? explicitStorage : null;
  }

  try {
    if (typeof window !== 'undefined' && isStorageLike(window.localStorage)) {
      return window.localStorage;
    }
    if (typeof localStorage !== 'undefined' && isStorageLike(localStorage)) {
      return localStorage;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Loads the persisted optional diagnostics overlay preference.
 * Defaults safely to `false` when unset, invalid, or storage is unavailable/throws.
 */
export function loadDiagnosticsOverlayEnabled(storage?: StorageLike | null): boolean {
  const targetStorage = resolveStorage(storage);
  if (!targetStorage) {
    return false;
  }

  try {
    const raw = targetStorage.getItem(PERF_DIAGNOSTICS_STORAGE_KEY);
    return raw === '1' || raw === 'true';
  } catch {
    return false;
  }
}

/**
 * Persists the optional diagnostics overlay toggle safely without throwing
 * in SSR, private browsing, or quota-restricted environments.
 */
export function saveDiagnosticsOverlayEnabled(
  enabled: boolean,
  storage?: StorageLike | null,
): void {
  const targetStorage = resolveStorage(storage);
  if (!targetStorage) {
    return;
  }

  try {
    targetStorage.setItem(PERF_DIAGNOSTICS_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage write failures cleanly
  }
}
