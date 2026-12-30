import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_HAPTIC_MIN_GAP_MS,
  createHapticCooldownState,
  normalizeActionHint,
  shouldTriggerHapticInPlace,
  triggerSafeHaptic,
  type ActionHintItem,
  type ActionHintTone,
  type HapticCooldownState,
  type HapticPatternId,
} from '../utils/mobileFeedbackTooltipEngine';

export interface UseMobileActionFeedbackOptions {
  readonly hapticsEnabled?: boolean;
  readonly minHapticGapMs?: number;
  readonly reducedMotion?: boolean;
}

export interface MobileActionFeedbackController {
  readonly activeHint: ActionHintItem | null;
  readonly showHint: (
    messageFa: string,
    tone?: ActionHintTone,
    durationMs?: number,
  ) => ActionHintItem | null;
  readonly clearHint: () => void;
  readonly fireHaptic: (pattern: HapticPatternId) => boolean;
}

function detectPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Lightweight, SSR-safe React hook managing brief non-blocking mobile action hints
 * and cooldown-guarded tactile haptics with automatic timer cleanup on unmount.
 */
export function useMobileActionFeedback(
  options?: UseMobileActionFeedbackOptions,
): MobileActionFeedbackController {
  const hapticsEnabled = options?.hapticsEnabled ?? true;
  const minHapticGapMs = options?.minHapticGapMs ?? DEFAULT_HAPTIC_MIN_GAP_MS;
  const reducedMotionOverride = options?.reducedMotion;

  const [activeHint, setActiveHint] = useState<ActionHintItem | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hapticCooldownRef = useRef<HapticCooldownState>(createHapticCooldownState());
  const lastHintTimestampRef = useRef<number>(0);

  const clearPendingTimer = useCallback(() => {
    if (dismissTimerRef.current !== null) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  }, []);

  const clearHint = useCallback(() => {
    clearPendingTimer();
    setActiveHint(null);
  }, [clearPendingTimer]);

  const showHint = useCallback(
    (
      messageFa: string,
      tone: ActionHintTone = 'info',
      durationMs?: number,
    ): ActionHintItem | null => {
      const nowMs = Math.max(Date.now(), lastHintTimestampRef.current + 1);
      const normalized = normalizeActionHint(messageFa, tone, nowMs, durationMs);
      if (!normalized) {
        return null;
      }

      lastHintTimestampRef.current = normalized.createdAtMs;
      clearPendingTimer();
      setActiveHint(normalized);

      dismissTimerRef.current = setTimeout(() => {
        dismissTimerRef.current = null;
        setActiveHint((current) => (current?.id === normalized.id ? null : current));
      }, normalized.durationMs);

      return normalized;
    },
    [clearPendingTimer],
  );

  const fireHaptic = useCallback(
    (pattern: HapticPatternId): boolean => {
      if (!hapticsEnabled) {
        return false;
      }
      const allowed = shouldTriggerHapticInPlace(
        hapticCooldownRef.current,
        Date.now(),
        minHapticGapMs,
        hapticsEnabled,
      );
      if (!allowed) {
        return false;
      }
      const isReducedMotion =
        reducedMotionOverride !== undefined ? reducedMotionOverride : detectPrefersReducedMotion();
      return triggerSafeHaptic(pattern, {
        enabled: hapticsEnabled,
        reducedMotion: isReducedMotion,
      });
    },
    [hapticsEnabled, minHapticGapMs, reducedMotionOverride],
  );

  useEffect(() => {
    return () => {
      clearPendingTimer();
    };
  }, [clearPendingTimer]);

  return {
    activeHint,
    showHint,
    clearHint,
    fireHaptic,
  };
}
