import { describe, expect, it } from 'vitest';
import { THERMAL_PRESETS, type ThermalProfileConfig } from '../thermalPerformanceEngine';
import {
  DEFAULT_INTERACTION_WAKE_MS,
  DEFAULT_MAX_DELTA_SEC,
  computeMinFrameIntervalMs,
  createFramePacerState,
  markFramePacerInteraction,
  resetFramePacerStats,
  shouldRenderFrameInPlace,
  type FramePacerContext,
} from '../framePacerEngine';

describe('framePacerEngine', () => {
  describe('constants, createFramePacerState, and computeMinFrameIntervalMs', () => {
    it('exports expected default constants and initializes clean state', () => {
      expect(DEFAULT_INTERACTION_WAKE_MS).toBe(1200);
      expect(DEFAULT_MAX_DELTA_SEC).toBe(0.1);

      const defaultState = createFramePacerState();
      expect(defaultState).toEqual({
        lastRenderTimestampMs: 0,
        lastInteractionTimestampMs: Number.NEGATIVE_INFINITY,
        renderedFrameCount: 0,
        skippedFrameCount: 0,
        lastDeltaSec: 0,
        effectiveTargetFps: 0,
        isPaused: false,
      });

      const anchoredState = createFramePacerState(250);
      expect(anchoredState.lastRenderTimestampMs).toBe(250);

      expect(createFramePacerState(Number.NaN).lastRenderTimestampMs).toBe(0);
      expect(createFramePacerState(Number.POSITIVE_INFINITY).lastRenderTimestampMs).toBe(0);
      expect(createFramePacerState(Number.NEGATIVE_INFINITY).lastRenderTimestampMs).toBe(0);
    });

    it('computes clamped frame intervals and returns Infinity for invalid/paused FPS', () => {
      expect(computeMinFrameIntervalMs(0)).toBe(Number.POSITIVE_INFINITY);
      expect(computeMinFrameIntervalMs(-15)).toBe(Number.POSITIVE_INFINITY);
      expect(computeMinFrameIntervalMs(Number.NaN)).toBe(Number.POSITIVE_INFINITY);
      expect(computeMinFrameIntervalMs(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY);

      expect(computeMinFrameIntervalMs(0.25)).toBe(1000);
      expect(computeMinFrameIntervalMs(1)).toBe(1000);
      expect(computeMinFrameIntervalMs(30)).toBeCloseTo(1000 / 30, 6);
      expect(computeMinFrameIntervalMs(45)).toBeCloseTo(1000 / 45, 6);
      expect(computeMinFrameIntervalMs(60)).toBeCloseTo(1000 / 60, 6);
      expect(computeMinFrameIntervalMs(120)).toBeCloseTo(1000 / 120, 6);
      expect(computeMinFrameIntervalMs(240)).toBeCloseTo(1000 / 120, 6);
    });
  });

  describe('ultra_cool (30 FPS) pacing at 60 Hz', () => {
    it('renders approximately half the 60 Hz frames and skips the rest deterministically', () => {
      const state = createFramePacerState(0);
      const context: FramePacerContext = {
        profile: THERMAL_PRESETS.ultra_cool,
        isDocumentHidden: false,
        isModalOverlayOpen: false,
      };

      const stepMs = 1000 / 60;
      const results: boolean[] = [];

      for (let i = 0; i < 60; i += 1) {
        results.push(shouldRenderFrameInPlace(state, i * stepMs, context));
      }

      expect(state.effectiveTargetFps).toBe(30);
      expect(state.isPaused).toBe(false);
      expect(state.renderedFrameCount).toBe(30);
      expect(state.skippedFrameCount).toBe(30);
      expect(results.filter(Boolean)).toHaveLength(30);
      expect(state.lastDeltaSec).toBeCloseTo(1 / 30, 4);

      // Verify exact alternating pattern on deterministic 60 Hz cadence
      for (let i = 0; i < 60; i += 1) {
        expect(results[i]).toBe(i % 2 === 0);
      }
    });
  });

  describe('balanced (45 FPS) pacing and tab sleep delta clamping', () => {
    it('throttles 60 Hz ticks cleanly and clamps lastDeltaSec to maxDeltaSec after a 10-second sleep', () => {
      const state = createFramePacerState(0);
      const context: FramePacerContext = {
        profile: THERMAL_PRESETS.balanced,
        isDocumentHidden: false,
        isModalOverlayOpen: false,
      };

      const stepMs = 1000 / 60;
      for (let i = 0; i < 60; i += 1) {
        shouldRenderFrameInPlace(state, i * stepMs, context);
      }

      expect(state.effectiveTargetFps).toBe(45);
      expect(state.isPaused).toBe(false);
      expect(state.renderedFrameCount).toBe(30);
      expect(state.skippedFrameCount).toBe(30);
      expect(state.lastDeltaSec).toBeLessThanOrEqual(DEFAULT_MAX_DELTA_SEC);

      // Simulate 10-second tab sleep
      const afterSleepMs = state.lastRenderTimestampMs + 10_000;
      const renderedAfterSleep = shouldRenderFrameInPlace(state, afterSleepMs, context);
      expect(renderedAfterSleep).toBe(true);
      expect(state.lastDeltaSec).toBe(DEFAULT_MAX_DELTA_SEC);
      expect(state.lastRenderTimestampMs).toBe(afterSleepMs);

      // Also verify custom maxDeltaSec clamp
      const customAfterSleepMs = afterSleepMs + 10_000;
      const renderedWithCustomMax = shouldRenderFrameInPlace(state, customAfterSleepMs, {
        ...context,
        maxDeltaSec: 0.05,
      });
      expect(renderedWithCustomMax).toBe(true);
      expect(state.lastDeltaSec).toBe(0.05);
    });
  });

  describe('hidden document pausing', () => {
    it('always returns false, sets isPaused: true, and increments skippedFrameCount when hidden', () => {
      const state = createFramePacerState(0);
      const activeContext: FramePacerContext = {
        profile: THERMAL_PRESETS.high_quality,
        isDocumentHidden: false,
        isModalOverlayOpen: false,
      };
      const hiddenContext: FramePacerContext = {
        profile: THERMAL_PRESETS.high_quality,
        isDocumentHidden: true,
        isModalOverlayOpen: false,
      };

      // Render one initial frame
      expect(shouldRenderFrameInPlace(state, 100, activeContext)).toBe(true);
      expect(state.renderedFrameCount).toBe(1);
      expect(state.isPaused).toBe(false);

      // Even with active interaction marked, hidden tab must stay paused
      markFramePacerInteraction(state, 150);

      for (let i = 1; i <= 10; i += 1) {
        const rendered = shouldRenderFrameInPlace(state, 100 + i * 50, hiddenContext);
        expect(rendered).toBe(false);
        expect(state.isPaused).toBe(true);
        expect(state.effectiveTargetFps).toBe(0);
        expect(state.lastDeltaSec).toBe(0);
      }

      expect(state.renderedFrameCount).toBe(1);
      expect(state.skippedFrameCount).toBe(10);
      expect(state.lastRenderTimestampMs).toBe(100);
    });
  });

  describe('modal overlay idle throttling and interaction wake window', () => {
    it('drops to menuIdleFps when modal is open and wakes to targetFps for interactionWakeMs', () => {
      const state = createFramePacerState(0);
      const modalContext: FramePacerContext = {
        profile: THERMAL_PRESETS.ultra_cool, // targetFps: 30, menuIdleFps: 10 (100ms interval)
        isDocumentHidden: false,
        isModalOverlayOpen: true,
        interactionWakeMs: 1200,
      };

      // First frame renders immediately at menuIdleFps (10 FPS)
      expect(shouldRenderFrameInPlace(state, 0, modalContext)).toBe(true);
      expect(state.effectiveTargetFps).toBe(10);

      // At 50ms (< 100ms interval), frame is skipped under menuIdleFps
      expect(shouldRenderFrameInPlace(state, 50, modalContext)).toBe(false);
      expect(state.effectiveTargetFps).toBe(10);

      // At 100ms, idle frame renders
      expect(shouldRenderFrameInPlace(state, 100, modalContext)).toBe(true);
      expect(state.effectiveTargetFps).toBe(10);

      // User interacts at 120ms -> wakes to targetFps (30 FPS, ~33.33ms interval) for 1200ms
      markFramePacerInteraction(state, 120);

      // At 134ms (34ms since last render at 100ms >= 33.33ms), renders immediately at 30 FPS
      expect(shouldRenderFrameInPlace(state, 134, modalContext)).toBe(true);
      expect(state.effectiveTargetFps).toBe(30);

      // Still inside wake window at boundary 1320ms (120 + 1200)
      expect(shouldRenderFrameInPlace(state, 1320, modalContext)).toBe(true);
      expect(state.effectiveTargetFps).toBe(30);

      // Past wake window at 1354ms (1234ms > 1200ms): drops back to menuIdleFps (10 FPS) and skips
      expect(shouldRenderFrameInPlace(state, 1354, modalContext)).toBe(false);
      expect(state.effectiveTargetFps).toBe(10);

      // At 1420ms (100ms since 1320ms): renders again at menuIdleFps
      expect(shouldRenderFrameInPlace(state, 1420, modalContext)).toBe(true);
      expect(state.effectiveTargetFps).toBe(10);
    });
  });

  describe('defensive handling of non-finite timestamps, backward clock jumps, and stat resets', () => {
    it('safely skips NaN and Infinity timestamps without corrupting state', () => {
      const state = createFramePacerState(0);
      const context: FramePacerContext = {
        profile: THERMAL_PRESETS.balanced,
        isDocumentHidden: false,
        isModalOverlayOpen: false,
      };

      expect(shouldRenderFrameInPlace(state, 100, context)).toBe(true);
      const prevRenderTs = state.lastRenderTimestampMs;
      const prevDelta = state.lastDeltaSec;

      markFramePacerInteraction(state, Number.NaN);
      markFramePacerInteraction(state, Number.POSITIVE_INFINITY);
      markFramePacerInteraction(state, Number.NEGATIVE_INFINITY);
      expect(state.lastInteractionTimestampMs).toBe(Number.NEGATIVE_INFINITY);

      const invalidTimestamps = [
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
      ];

      for (const badNow of invalidTimestamps) {
        expect(shouldRenderFrameInPlace(state, badNow, context)).toBe(false);
      }

      expect(state.renderedFrameCount).toBe(1);
      expect(state.skippedFrameCount).toBe(3);
      expect(state.lastRenderTimestampMs).toBe(prevRenderTs);
      expect(state.lastDeltaSec).toBe(prevDelta);

      // Normal ticks still work cleanly afterward
      expect(shouldRenderFrameInPlace(state, 130, context)).toBe(true);
      expect(state.renderedFrameCount).toBe(2);
      expect(state.lastRenderTimestampMs).toBe(130);
    });

    it('recovers cleanly from backward clock jumps with a safe clamped delta', () => {
      const state = createFramePacerState(0);
      const slowProfile: ThermalProfileConfig = {
        ...THERMAL_PRESETS.ultra_cool,
        targetFps: 5, // 1 / 5 = 0.2s, should clamp to DEFAULT_MAX_DELTA_SEC (0.1s)
      };
      const context: FramePacerContext = {
        profile: slowProfile,
        isDocumentHidden: false,
        isModalOverlayOpen: false,
      };

      expect(shouldRenderFrameInPlace(state, 1000, context)).toBe(true);
      expect(state.lastRenderTimestampMs).toBe(1000);
      expect(state.lastDeltaSec).toBe(DEFAULT_MAX_DELTA_SEC);

      // Backward jump from 1000ms to 200ms
      expect(shouldRenderFrameInPlace(state, 200, context)).toBe(true);
      expect(state.lastRenderTimestampMs).toBe(200);
      expect(state.lastDeltaSec).toBe(DEFAULT_MAX_DELTA_SEC);
      expect(state.renderedFrameCount).toBe(2);

      // Subsequent tick advances cleanly from the new clock base (200ms)
      expect(shouldRenderFrameInPlace(state, 250, context)).toBe(false);
      expect(shouldRenderFrameInPlace(state, 400, context)).toBe(true);
      expect(state.lastRenderTimestampMs).toBe(400);
    });

    it('resets frame counters in-place without reallocating state', () => {
      const state = createFramePacerState(0);
      const originalRef = state;
      const context: FramePacerContext = {
        profile: THERMAL_PRESETS.ultra_cool,
        isDocumentHidden: false,
        isModalOverlayOpen: false,
      };

      shouldRenderFrameInPlace(state, 0, context);
      shouldRenderFrameInPlace(state, 16, context);
      shouldRenderFrameInPlace(state, 34, context);
      expect(state.renderedFrameCount).toBe(2);
      expect(state.skippedFrameCount).toBe(1);

      resetFramePacerStats(state, 500);
      expect(state).toBe(originalRef);
      expect(state.renderedFrameCount).toBe(0);
      expect(state.skippedFrameCount).toBe(0);
      expect(state.lastDeltaSec).toBe(0);
      expect(state.effectiveTargetFps).toBe(0);
      expect(state.isPaused).toBe(false);
      expect(state.lastRenderTimestampMs).toBe(500);

      // Ignores non-finite nowMs during reset
      resetFramePacerStats(state, Number.NaN);
      expect(state.lastRenderTimestampMs).toBe(500);
    });
  });
});
