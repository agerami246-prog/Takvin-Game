import { describe, expect, it } from 'vitest';
import type { StorageLike } from '../localSaveResilienceEngine';
import {
  PERF_DIAGNOSTICS_STORAGE_KEY,
  createFpsRollingWindow,
  evaluatePerformanceHealth,
  loadDiagnosticsOverlayEnabled,
  pushFpsSampleInPlace,
  saveDiagnosticsOverlayEnabled,
} from '../performanceDiagnosticsEngine';

function createMemoryStorage(initial?: Record<string, string>): StorageLike & {
  readonly store: Map<string, string>;
} {
  const store = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    store,
    getItem(key: string): string | null {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
    removeItem(key: string): void {
      store.delete(key);
    },
  };
}

describe('performanceDiagnosticsEngine — Rolling FPS Ring Buffer', () => {
  it('clamps capacity between 8 and 60 with a default of 24', () => {
    const defaultWindow = createFpsRollingWindow();
    expect(defaultWindow.capacity).toBe(24);
    expect(defaultWindow.samples).toHaveLength(24);
    expect(defaultWindow.cursor).toBe(0);
    expect(defaultWindow.count).toBe(0);

    const smallWindow = createFpsRollingWindow(2);
    expect(smallWindow.capacity).toBe(8);
    expect(smallWindow.samples).toHaveLength(8);

    const largeWindow = createFpsRollingWindow(200);
    expect(largeWindow.capacity).toBe(60);
    expect(largeWindow.samples).toHaveLength(60);

    const nonFiniteWindow = createFpsRollingWindow(Number.NaN);
    expect(nonFiniteWindow.capacity).toBe(24);
    expect(nonFiniteWindow.samples).toHaveLength(24);
  });

  it('computes accurate rolling averages, wraps around in-place without growing array, and ignores NaN/negative inputs', () => {
    const win = createFpsRollingWindow(8);
    const originalSamplesRef = win.samples;

    expect(pushFpsSampleInPlace(win, 30)).toBe(30);
    expect(pushFpsSampleInPlace(win, 40)).toBe(35);
    expect(pushFpsSampleInPlace(win, 50)).toBe(40);
    expect(win.count).toBe(3);
    expect(win.cursor).toBe(3);

    // Invalid inputs must be ignored without altering cursor, count, or average
    expect(pushFpsSampleInPlace(win, Number.NaN)).toBe(40);
    expect(pushFpsSampleInPlace(win, Number.POSITIVE_INFINITY)).toBe(40);
    expect(pushFpsSampleInPlace(win, Number.NEGATIVE_INFINITY)).toBe(40);
    expect(pushFpsSampleInPlace(win, -15)).toBe(40);
    expect(win.count).toBe(3);
    expect(win.cursor).toBe(3);

    // Fill remaining 5 slots with 40 so all 8 slots average to (30 + 40 + 50 + 5*40) / 8 = 40
    for (let i = 0; i < 5; i += 1) {
      pushFpsSampleInPlace(win, 40);
    }
    expect(win.count).toBe(8);
    expect(win.cursor).toBe(0);
    expect(win.samples).toBe(originalSamplesRef);
    expect(win.samples).toHaveLength(8);

    // Wrap around: overwrites index 0 (was 30) with 62 -> sum increases by 32 -> avg = 44.0
    const avgAfterWrap = pushFpsSampleInPlace(win, 62);
    expect(avgAfterWrap).toBe(44);
    expect(win.cursor).toBe(1);
    expect(win.count).toBe(8);
    expect(win.samples).toBe(originalSamplesRef);
    expect(win.samples).toHaveLength(8);

    // Decimal rounding check: overwrite index 1 (was 40) with 41 -> sum = 353 -> 353/8 = 44.125 -> 44.1
    const roundedAvg = pushFpsSampleInPlace(win, 41);
    expect(roundedAvg).toBe(44.1);
    expect(win.samples).toHaveLength(8);
  });
});

describe('performanceDiagnosticsEngine — Performance Health Evaluation', () => {
  it('grades excellent, good, fair, and strained accurately with Persian labels and tones', () => {
    const excellent = evaluatePerformanceHealth({
      fps: 58,
      targetFps: 60,
      frameTimeMs: 17.2,
      presetId: 'high_quality',
    });
    expect(excellent.grade).toBe('excellent');
    expect(excellent.gradeLabelFa).toBe('عالی');
    expect(excellent.tone).toBe('success');
    expect(excellent.fpsRatio).toBeCloseTo(58 / 60, 4);

    const good = evaluatePerformanceHealth({
      fps: 36,
      targetFps: 45,
      frameTimeMs: 27.8,
      presetId: 'balanced',
    });
    expect(good.grade).toBe('good');
    expect(good.gradeLabelFa).toBe('خوب');
    expect(good.tone).toBe('info');
    expect(good.fpsRatio).toBeCloseTo(0.8, 4);

    const fair = evaluatePerformanceHealth({
      fps: 24,
      targetFps: 45,
      frameTimeMs: 41.6,
      presetId: 'balanced',
    });
    expect(fair.grade).toBe('fair');
    expect(fair.gradeLabelFa).toBe('متوسط');
    expect(fair.tone).toBe('warning');
    expect(fair.fpsRatio).toBeCloseTo(24 / 45, 4);

    const strained = evaluatePerformanceHealth({
      fps: 18,
      targetFps: 45,
      frameTimeMs: 55.5,
      presetId: 'balanced',
    });
    expect(strained.grade).toBe('strained');
    expect(strained.gradeLabelFa).toBe('زیر فشار');
    expect(strained.tone).toBe('error');
    expect(strained.fpsRatio).toBeCloseTo(0.4, 4);
  });

  it('recommends ultra_cool (فوق‌خنک) when strained on higher presets and gives a safe fallback on ultra_cool', () => {
    const strainedHigh = evaluatePerformanceHealth({
      fps: 20,
      targetFps: 60,
      frameTimeMs: 50,
      presetId: 'high_quality',
    });
    expect(strainedHigh.grade).toBe('strained');
    expect(strainedHigh.recommendationFa).toContain('فوق‌خنک');

    const strainedBalanced = evaluatePerformanceHealth({
      fps: 15,
      targetFps: 45,
      frameTimeMs: 66.7,
      presetId: 'balanced',
    });
    expect(strainedBalanced.grade).toBe('strained');
    expect(strainedBalanced.recommendationFa).toContain('فوق‌خنک');

    const strainedUltraCool = evaluatePerformanceHealth({
      fps: 10,
      targetFps: 30,
      frameTimeMs: 100,
      presetId: 'ultra_cool',
    });
    expect(strainedUltraCool.grade).toBe('strained');
    expect(strainedUltraCool.recommendationFa.length).toBeGreaterThan(0);
    expect(strainedUltraCool.recommendationFa).not.toContain('به حالت «فوق‌خنک» تغییر دهید');
  });

  it('handles non-finite inputs safely, falling back targetFps to 30 and clamping fpsRatio to [0, 1.5]', () => {
    const nanSample = evaluatePerformanceHealth({
      fps: Number.NaN,
      targetFps: Number.NaN,
      frameTimeMs: Number.POSITIVE_INFINITY,
      presetId: 'balanced',
    });
    expect(nanSample.grade).toBe('strained');
    expect(nanSample.fpsRatio).toBe(0);
    expect(Number.isFinite(nanSample.fpsRatio)).toBe(true);

    // targetFps invalid -> falls back to 30; fps = 30 -> fpsRatio = 1.0 (excellent)
    const fallbackTarget = evaluatePerformanceHealth({
      fps: 30,
      targetFps: 0,
      frameTimeMs: 33.3,
      presetId: 'ultra_cool',
    });
    expect(fallbackTarget.grade).toBe('excellent');
    expect(fallbackTarget.fpsRatio).toBe(1);

    // Extreme high fps clamps fpsRatio cleanly to 1.5
    const uncappedHigh = evaluatePerformanceHealth({
      fps: 240,
      targetFps: 30,
      frameTimeMs: 4.1,
      presetId: 'ultra_cool',
    });
    expect(uncappedHigh.grade).toBe('excellent');
    expect(uncappedHigh.fpsRatio).toBe(1.5);
  });
});

describe('performanceDiagnosticsEngine — Persisted Toggle Preference', () => {
  it('persists and loads the optional diagnostics overlay toggle under takvin_perf_diagnostics_v1', () => {
    const storage = createMemoryStorage();
    expect(PERF_DIAGNOSTICS_STORAGE_KEY).toBe('takvin_perf_diagnostics_v1');

    // Defaults to false when unset
    expect(loadDiagnosticsOverlayEnabled(storage)).toBe(false);

    saveDiagnosticsOverlayEnabled(true, storage);
    expect(storage.store.get(PERF_DIAGNOSTICS_STORAGE_KEY)).toBe('1');
    expect(loadDiagnosticsOverlayEnabled(storage)).toBe(true);

    saveDiagnosticsOverlayEnabled(false, storage);
    expect(storage.store.get(PERF_DIAGNOSTICS_STORAGE_KEY)).toBe('0');
    expect(loadDiagnosticsOverlayEnabled(storage)).toBe(false);
  });

  it('defaults safely to false when storage is null, missing, or throws', () => {
    expect(loadDiagnosticsOverlayEnabled(null)).toBe(false);
    expect(() => saveDiagnosticsOverlayEnabled(true, null)).not.toThrow();

    const throwingStorage: StorageLike = {
      getItem() {
        throw new Error('SecurityError: storage blocked');
      },
      setItem() {
        throw new Error('QuotaExceededError: storage blocked');
      },
      removeItem() {
        throw new Error('SecurityError: storage blocked');
      },
    };

    expect(loadDiagnosticsOverlayEnabled(throwingStorage)).toBe(false);
    expect(() => saveDiagnosticsOverlayEnabled(true, throwingStorage)).not.toThrow();
  });
});
