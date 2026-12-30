import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ALERT_HINT_DURATION_MS,
  DEFAULT_HAPTIC_MIN_GAP_MS,
  DEFAULT_INFO_HINT_DURATION_MS,
  MAX_ACTION_HINT_DURATION_MS,
  MAX_ACTION_HINT_LENGTH,
  MIN_ACTION_HINT_DURATION_MS,
  createHapticCooldownState,
  normalizeActionHint,
  resolveHapticVibrationPattern,
  shouldTriggerHapticInPlace,
  triggerSafeHaptic,
  type HapticPatternId,
} from '../mobileFeedbackTooltipEngine';

describe('mobileFeedbackTooltipEngine', () => {
  const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalNavigatorDescriptor) {
      Object.defineProperty(globalThis, 'navigator', originalNavigatorDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, 'navigator');
    }
  });

  describe('resolveHapticVibrationPattern', () => {
    it('returns non-empty positive ms arrays for all 4 HapticPatternId values', () => {
      const patterns: ReadonlyArray<HapticPatternId> = ['tap', 'confirm', 'warning', 'error'];

      for (const patternId of patterns) {
        const durations = resolveHapticVibrationPattern(patternId);
        expect(durations.length).toBeGreaterThan(0);
        for (const ms of durations) {
          expect(Number.isFinite(ms)).toBe(true);
          expect(ms).toBeGreaterThan(0);
        }
      }

      expect(resolveHapticVibrationPattern('tap')).toEqual([10]);
      expect(resolveHapticVibrationPattern('confirm')).toEqual([14, 24, 18]);
      expect(resolveHapticVibrationPattern('warning')).toEqual([25, 35, 25]);
      expect(resolveHapticVibrationPattern('error')).toEqual([35, 30, 35, 30, 45]);
    });
  });

  describe('shouldTriggerHapticInPlace', () => {
    it('enforces cooldown gap and updates triggered/suppressed counters accurately', () => {
      const state = createHapticCooldownState();
      expect(state).toEqual({
        lastTriggeredAtMs: 0,
        triggeredCount: 0,
        suppressedCount: 0,
      });

      // First trigger succeeds immediately even near timestamp 0
      expect(shouldTriggerHapticInPlace(state, 10)).toBe(true);
      expect(state).toEqual({
        lastTriggeredAtMs: 10,
        triggeredCount: 1,
        suppressedCount: 0,
      });

      // Within default 65ms cooldown -> suppressed
      expect(shouldTriggerHapticInPlace(state, 10 + DEFAULT_HAPTIC_MIN_GAP_MS - 1)).toBe(false);
      expect(state).toEqual({
        lastTriggeredAtMs: 10,
        triggeredCount: 1,
        suppressedCount: 1,
      });

      // Exactly at cooldown boundary -> triggers again
      expect(shouldTriggerHapticInPlace(state, 10 + DEFAULT_HAPTIC_MIN_GAP_MS)).toBe(true);
      expect(state).toEqual({
        lastTriggeredAtMs: 75,
        triggeredCount: 2,
        suppressedCount: 1,
      });

      // Custom cooldown window respected
      expect(shouldTriggerHapticInPlace(state, 150, 100)).toBe(false);
      expect(shouldTriggerHapticInPlace(state, 175, 100)).toBe(true);
      expect(state).toEqual({
        lastTriggeredAtMs: 175,
        triggeredCount: 3,
        suppressedCount: 2,
      });
    });

    it('respects enabled: false and handles non-finite timestamps safely', () => {
      const state = createHapticCooldownState();

      expect(shouldTriggerHapticInPlace(state, 1000, 65, false)).toBe(false);
      expect(state.triggeredCount).toBe(0);
      expect(state.suppressedCount).toBe(1);

      expect(shouldTriggerHapticInPlace(state, Number.NaN)).toBe(false);
      expect(shouldTriggerHapticInPlace(state, Number.POSITIVE_INFINITY)).toBe(false);
      expect(shouldTriggerHapticInPlace(state, Number.NEGATIVE_INFINITY)).toBe(false);
      expect(state.triggeredCount).toBe(0);
      expect(state.suppressedCount).toBe(4);

      // Subsequent valid call still succeeds cleanly
      expect(shouldTriggerHapticInPlace(state, 2000, Number.NaN, true)).toBe(true);
      expect(state.lastTriggeredAtMs).toBe(2000);
      expect(state.triggeredCount).toBe(1);
      expect(state.suppressedCount).toBe(4);
    });
  });

  describe('triggerSafeHaptic', () => {
    it('degrades safely in SSR/headless environments when navigator or vibrate is unavailable', () => {
      Object.defineProperty(globalThis, 'navigator', {
        value: undefined,
        configurable: true,
        writable: true,
      });
      expect(triggerSafeHaptic('tap')).toBe(false);

      Object.defineProperty(globalThis, 'navigator', {
        value: {},
        configurable: true,
        writable: true,
      });
      expect(triggerSafeHaptic('confirm')).toBe(false);
    });

    it('invokes navigator.vibrate when available and respects reducedMotion and enabled flags', () => {
      const vibrateMock = vi.fn(() => true);
      Object.defineProperty(globalThis, 'navigator', {
        value: { vibrate: vibrateMock },
        configurable: true,
        writable: true,
      });

      expect(triggerSafeHaptic('confirm', { reducedMotion: true })).toBe(false);
      expect(vibrateMock).not.toHaveBeenCalled();

      expect(triggerSafeHaptic('confirm', { enabled: false })).toBe(false);
      expect(vibrateMock).not.toHaveBeenCalled();

      expect(triggerSafeHaptic('confirm', { enabled: true, reducedMotion: false })).toBe(true);
      expect(vibrateMock).toHaveBeenCalledTimes(1);
      expect(vibrateMock).toHaveBeenCalledWith([14, 24, 18]);

      // Catches browser restriction errors gracefully
      vibrateMock.mockImplementationOnce(() => {
        throw new Error('Vibration blocked by browser policy');
      });
      expect(triggerSafeHaptic('warning')).toBe(false);
    });
  });

  describe('normalizeActionHint', () => {
    it('rejects empty and whitespace-only messages', () => {
      expect(normalizeActionHint('')).toBeNull();
      expect(normalizeActionHint('    \t\n  ')).toBeNull();
    });

    it('truncates overly long hints cleanly to mobile-friendly max length with ellipsis', () => {
      const longMessage = 'حالت گرافیک فوق‌خنک با موفقیت فعال شد '.repeat(6);
      const hint = normalizeActionHint(longMessage, 'success', 123456);

      expect(hint).not.toBeNull();
      expect(hint!.messageFa.length).toBeLessThanOrEqual(MAX_ACTION_HINT_LENGTH);
      expect(hint!.messageFa.endsWith('…')).toBe(true);
      expect(hint!.tone).toBe('success');
      expect(hint!.createdAtMs).toBe(123456);
      expect(hint!.durationMs).toBe(DEFAULT_INFO_HINT_DURATION_MS);
    });

    it('applies tone-aware default durations and clamps explicit durationMs into [1200, 5000]', () => {
      const infoHint = normalizeActionHint('  پنجره بسته شد  ', 'info', 500);
      expect(infoHint?.messageFa).toBe('پنجره بسته شد');
      expect(infoHint?.durationMs).toBe(DEFAULT_INFO_HINT_DURATION_MS);

      const warnHint = normalizeActionHint('دمای دستگاه افزایش یافت', 'warning', 600);
      expect(warnHint?.durationMs).toBe(DEFAULT_ALERT_HINT_DURATION_MS);

      const errHint = normalizeActionHint('خطا در ذخیره تنظیمات', 'error', 700, Number.NaN);
      expect(errHint?.durationMs).toBe(DEFAULT_ALERT_HINT_DURATION_MS);

      const tooShort = normalizeActionHint('پیام کوتاه', 'info', 800, 250);
      expect(tooShort?.durationMs).toBe(MIN_ACTION_HINT_DURATION_MS);

      const tooLong = normalizeActionHint('پیام طولانی', 'error', 900, 99999);
      expect(tooLong?.durationMs).toBe(MAX_ACTION_HINT_DURATION_MS);

      const exactValid = normalizeActionHint('پیام دقیق', 'success', Number.POSITIVE_INFINITY, 2750);
      expect(exactValid?.createdAtMs).toBe(0);
      expect(exactValid?.durationMs).toBe(2750);
    });
  });
});
