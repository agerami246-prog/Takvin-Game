import { describe, expect, it } from 'vitest';
import {
  buildHudSnapshotSignature,
  createHudThrottleState,
  resolveHudThrottleIntervalMs,
  shouldCommitHudSnapshotInPlace,
} from '../hudRenderThrottleEngine';
import { THERMAL_PRESETS, type ThermalProfileConfig } from '../thermalPerformanceEngine';

describe('hudRenderThrottleEngine', () => {
  describe('createHudThrottleState', () => {
    it('initializes default state with -Infinity timestamp so the first snapshot always commits', () => {
      const state = createHudThrottleState();
      expect(state).toEqual({
        lastCommitTimestampMs: Number.NEGATIVE_INFINITY,
        committedCount: 0,
        suppressedCount: 0,
        lastSignature: '',
      });
    });

    it('accepts finite initialTimestampMs and falls back to -Infinity for non-finite inputs', () => {
      expect(createHudThrottleState(1250).lastCommitTimestampMs).toBe(1250);
      expect(createHudThrottleState(0).lastCommitTimestampMs).toBe(0);
      expect(createHudThrottleState(Number.NaN).lastCommitTimestampMs).toBe(
        Number.NEGATIVE_INFINITY,
      );
      expect(createHudThrottleState(Number.POSITIVE_INFINITY).lastCommitTimestampMs).toBe(
        Number.NEGATIVE_INFINITY,
      );
    });
  });

  describe('resolveHudThrottleIntervalMs', () => {
    it('returns stricter intervals for ultra_cool vs balanced vs high_quality', () => {
      const ultraCool = resolveHudThrottleIntervalMs(THERMAL_PRESETS.ultra_cool);
      const balanced = resolveHudThrottleIntervalMs(THERMAL_PRESETS.balanced);
      const highQuality = resolveHudThrottleIntervalMs(THERMAL_PRESETS.high_quality);

      expect(ultraCool).toBe(350);
      expect(balanced).toBe(200);
      expect(highQuality).toBe(120);
      expect(ultraCool).toBeGreaterThan(balanced);
      expect(balanced).toBeGreaterThan(highQuality);
    });

    it('relaxes interval by 1.5x (capped at 600 ms) during active 3D canvas interaction', () => {
      expect(
        resolveHudThrottleIntervalMs(THERMAL_PRESETS.ultra_cool, { isCanvasInteracting: true }),
      ).toBe(525);
      expect(
        resolveHudThrottleIntervalMs(THERMAL_PRESETS.balanced, { isCanvasInteracting: true }),
      ).toBe(300);
      expect(
        resolveHudThrottleIntervalMs(THERMAL_PRESETS.high_quality, { isCanvasInteracting: true }),
      ).toBe(180);
    });

    it('relaxes background HUD interval to at least 500 ms when a modal is open', () => {
      expect(resolveHudThrottleIntervalMs(THERMAL_PRESETS.ultra_cool, { isModalOpen: true })).toBe(
        500,
      );
      expect(resolveHudThrottleIntervalMs(THERMAL_PRESETS.balanced, { isModalOpen: true })).toBe(
        500,
      );
      expect(
        resolveHudThrottleIntervalMs(THERMAL_PRESETS.high_quality, { isModalOpen: true }),
      ).toBe(500);

      // Combined modal + canvas interaction preserves the higher safe relaxation (525 ms <= 600 ms)
      expect(
        resolveHudThrottleIntervalMs(THERMAL_PRESETS.ultra_cool, {
          isCanvasInteracting: true,
          isModalOpen: true,
        }),
      ).toBe(525);
    });

    it('falls back safely to balanced base interval for unknown preset IDs', () => {
      const unknownProfile = {
        ...THERMAL_PRESETS.balanced,
        presetId: 'unknown_preset',
      } as unknown as ThermalProfileConfig;

      expect(resolveHudThrottleIntervalMs(unknownProfile)).toBe(200);
      expect(resolveHudThrottleIntervalMs(unknownProfile, { isModalOpen: true })).toBe(500);
    });
  });

  describe('buildHudSnapshotSignature', () => {
    it('quantizes noisy sub-integer floats so 10.01 and 10.4 produce identical signatures at 0 decimals', () => {
      const sigA = buildHudSnapshotSignature([10.01, 99.2, 'spring', true], 0);
      const sigB = buildHudSnapshotSignature([10.4, 99.49, 'spring', true], 0);
      const sigDefault = buildHudSnapshotSignature([10.2, 99.1, 'spring', true]);

      expect(sigA).toBe('10|99|spring|1');
      expect(sigA).toBe(sigB);
      expect(sigA).toBe(sigDefault);
    });

    it('supports custom decimalPlaces and normalizes -0 to 0', () => {
      expect(buildHudSnapshotSignature([10.04, -0.001], 1)).toBe('10.0|0.0');
      expect(buildHudSnapshotSignature([10.01, 0.001], 1)).toBe('10.0|0.0');
      expect(buildHudSnapshotSignature([-0.01, 0.01], 0)).toBe('0|0');
      expect(buildHudSnapshotSignature([3.14159], 2)).toBe('3.14');
      expect(buildHudSnapshotSignature([10.4], Number.NaN)).toBe('10');
    });

    it('sanitizes NaN, Infinity, and -Infinity to "0" and handles null/undefined/booleans cleanly', () => {
      expect(
        buildHudSnapshotSignature([
          Number.NaN,
          Number.POSITIVE_INFINITY,
          Number.NEGATIVE_INFINITY,
          null,
          undefined,
          false,
          true,
          'stable',
        ]),
      ).toBe('0|0|0|||0|1|stable');
    });
  });

  describe('shouldCommitHudSnapshotInPlace', () => {
    it('always commits the first valid snapshot and suppresses unchanged signatures thereafter', () => {
      const state = createHudThrottleState();

      expect(shouldCommitHudSnapshotInPlace(state, 100, 'gold:100', 200)).toBe(true);
      expect(state.committedCount).toBe(1);
      expect(state.suppressedCount).toBe(0);
      expect(state.lastCommitTimestampMs).toBe(100);
      expect(state.lastSignature).toBe('gold:100');

      // Same signature within interval -> suppressed
      expect(shouldCommitHudSnapshotInPlace(state, 150, 'gold:100', 200)).toBe(false);
      // Same signature even well after minIntervalMs -> still suppressed (no visible change)
      expect(shouldCommitHudSnapshotInPlace(state, 1000, 'gold:100', 200)).toBe(false);

      expect(state.committedCount).toBe(1);
      expect(state.suppressedCount).toBe(2);
      expect(state.lastCommitTimestampMs).toBe(100);
    });

    it('throttles rapid changed updates within minIntervalMs and commits once minIntervalMs elapses', () => {
      const state = createHudThrottleState();

      expect(shouldCommitHudSnapshotInPlace(state, 1000, 'v1', 200)).toBe(true);
      expect(shouldCommitHudSnapshotInPlace(state, 1050, 'v2', 200)).toBe(false);
      expect(shouldCommitHudSnapshotInPlace(state, 1199, 'v3', 200)).toBe(false);
      expect(state.committedCount).toBe(1);
      expect(state.suppressedCount).toBe(2);
      expect(state.lastSignature).toBe('v1');

      // Exactly at minIntervalMs boundary -> commits
      expect(shouldCommitHudSnapshotInPlace(state, 1200, 'v4', 200)).toBe(true);
      expect(state.committedCount).toBe(2);
      expect(state.suppressedCount).toBe(2);
      expect(state.lastCommitTimestampMs).toBe(1200);
      expect(state.lastSignature).toBe('v4');
    });

    it('honors force: true immediately even within minIntervalMs or with an identical signature', () => {
      const state = createHudThrottleState();

      expect(shouldCommitHudSnapshotInPlace(state, 500, 'tool:raise', 350)).toBe(true);
      // Forced update 10ms later with new signature
      expect(shouldCommitHudSnapshotInPlace(state, 510, 'tool:dig', 350, true)).toBe(true);
      expect(state.committedCount).toBe(2);
      expect(state.lastCommitTimestampMs).toBe(510);
      expect(state.lastSignature).toBe('tool:dig');

      // Forced update with identical signature still commits
      expect(shouldCommitHudSnapshotInPlace(state, 520, 'tool:dig', 350, true)).toBe(true);
      expect(state.committedCount).toBe(3);
      expect(state.lastCommitTimestampMs).toBe(520);
    });

    it('commits on clock rollback and safely guards non-finite timestamps and intervals', () => {
      const state = createHudThrottleState();

      // Non-finite timestamps are always suppressed without mutating commit metadata
      expect(shouldCommitHudSnapshotInPlace(state, Number.NaN, 'v1', 200)).toBe(false);
      expect(shouldCommitHudSnapshotInPlace(state, Number.POSITIVE_INFINITY, 'v1', 200, true)).toBe(
        false,
      );
      expect(state.committedCount).toBe(0);
      expect(state.suppressedCount).toBe(2);

      // Valid commit
      expect(shouldCommitHudSnapshotInPlace(state, 1000, 'v1', 200)).toBe(true);

      // Clock rollback (nowMs < lastCommitTimestampMs) commits changed signature immediately
      expect(shouldCommitHudSnapshotInPlace(state, 500, 'v2', 200)).toBe(true);
      expect(state.lastCommitTimestampMs).toBe(500);
      expect(state.lastSignature).toBe('v2');

      // Non-finite minIntervalMs treated safely as 0
      expect(shouldCommitHudSnapshotInPlace(state, 501, 'v3', Number.NaN)).toBe(true);
      expect(state.committedCount).toBe(3);
    });
  });
});
