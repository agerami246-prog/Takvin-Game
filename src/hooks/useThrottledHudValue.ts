import { useEffect, useRef, useState } from 'react';
import {
  createHudThrottleState,
  shouldCommitHudSnapshotInPlace,
  type HudThrottleState,
} from '../utils/hudRenderThrottleEngine';

export interface UseThrottledHudValueOptions {
  readonly force?: boolean;
}

function getSafeMonotonicNowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    const now = performance.now();
    if (Number.isFinite(now)) {
      return now;
    }
  }
  const fallback = Date.now();
  return Number.isFinite(fallback) ? fallback : 0;
}

function sanitizeMinIntervalMs(minIntervalMs: number): number {
  return typeof minIntervalMs === 'number' && Number.isFinite(minIntervalMs) && minIntervalMs > 0
    ? minIntervalMs
    : 0;
}

/**
 * Lightweight, SSR-safe React hook that coalesces high-frequency HUD simulation updates
 * into `minIntervalMs` intervals using `hudRenderThrottleEngine`, while guaranteeing
 * trailing settled values are never dropped and `force: true` commits immediately.
 */
export function useThrottledHudValue<T>(
  value: T,
  signature: string,
  minIntervalMs: number,
  options?: UseThrottledHudValueOptions,
): T {
  const isForced = options?.force === true;
  const safeMinIntervalMs = sanitizeMinIntervalMs(minIntervalMs);

  const [committedValue, setCommittedValue] = useState<T>(() => value);

  const throttleStateRef = useRef<HudThrottleState | null>(null);
  const trailingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestValueRef = useRef<T>(value);
  const latestSignatureRef = useRef<string>(signature);
  const latestMinIntervalRef = useRef<number>(safeMinIntervalMs);
  const committedValueRef = useRef<T>(committedValue);

  latestValueRef.current = value;
  latestSignatureRef.current = signature;
  latestMinIntervalRef.current = safeMinIntervalMs;

  useEffect(() => {
    const nowMs = getSafeMonotonicNowMs();

    if (throttleStateRef.current === null) {
      const initialState = createHudThrottleState();
      shouldCommitHudSnapshotInPlace(initialState, nowMs, signature, safeMinIntervalMs, true);
      throttleStateRef.current = initialState;
      if (!Object.is(committedValueRef.current, latestValueRef.current)) {
        committedValueRef.current = latestValueRef.current;
        setCommittedValue(latestValueRef.current);
      }
      return;
    }

    const state = throttleStateRef.current;
    const didCommit = shouldCommitHudSnapshotInPlace(
      state,
      nowMs,
      signature,
      safeMinIntervalMs,
      isForced,
    );

    if (didCommit) {
      if (trailingTimerRef.current !== null) {
        clearTimeout(trailingTimerRef.current);
        trailingTimerRef.current = null;
      }
      if (!Object.is(committedValueRef.current, latestValueRef.current)) {
        committedValueRef.current = latestValueRef.current;
        setCommittedValue(latestValueRef.current);
      }
      return;
    }

    // Schedule a single trailing flush when the signature differs so the final
    // settled simulation state is never dropped.
    if (signature !== state.lastSignature && trailingTimerRef.current === null) {
      const elapsedMs = nowMs - state.lastCommitTimestampMs;
      const remainingMs =
        Number.isFinite(elapsedMs) && elapsedMs >= 0
          ? Math.max(0, safeMinIntervalMs - elapsedMs)
          : safeMinIntervalMs;

      trailingTimerRef.current = setTimeout(() => {
        trailingTimerRef.current = null;
        const activeState = throttleStateRef.current;
        if (!activeState) return;

        const flushSignature = latestSignatureRef.current;
        if (flushSignature === activeState.lastSignature) {
          return;
        }

        const flushNowMs = getSafeMonotonicNowMs();
        if (
          shouldCommitHudSnapshotInPlace(
            activeState,
            flushNowMs,
            flushSignature,
            latestMinIntervalRef.current,
            true,
          )
        ) {
          const nextValue = latestValueRef.current;
          committedValueRef.current = nextValue;
          setCommittedValue(nextValue);
        }
      }, Math.ceil(remainingMs));
    }
  }, [signature, safeMinIntervalMs, isForced]);

  useEffect(() => {
    return () => {
      if (trailingTimerRef.current !== null) {
        clearTimeout(trailingTimerRef.current);
        trailingTimerRef.current = null;
      }
    };
  }, []);

  return isForced ? value : committedValue;
}
