import { useEffect, useState } from 'react';
import {
  DEFAULT_VIEWPORT_DELTA_THRESHOLD_PX,
  DEFAULT_VIEWPORT_HEIGHT,
  DEFAULT_VIEWPORT_WIDTH,
  resolveViewportMetrics,
  shouldUpdateViewportMetrics,
  type ViewportMetrics,
} from '../utils/touchViewportGuardEngine';

function readCurrentViewportMetrics(): ViewportMetrics {
  if (typeof window === 'undefined') {
    return resolveViewportMetrics(DEFAULT_VIEWPORT_WIDTH, DEFAULT_VIEWPORT_HEIGHT);
  }
  return resolveViewportMetrics(window.innerWidth, window.innerHeight);
}

/**
 * SSR-safe React hook returning responsive `ViewportMetrics` via rAF-coalesced
 * `resize` and `orientationchange` listeners.
 *
 * Avoids redundant re-renders when `tier`, `isLandscape`, and `isShortViewport`
 * are unchanged and dimension deltas stay under 16px. Completely inert when
 * `typeof window === 'undefined'`.
 */
export function useViewportMetrics(): ViewportMetrics {
  const [metrics, setMetrics] = useState<ViewportMetrics>(() => readCurrentViewportMetrics());

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    let rafId: number | null = null;
    let fallbackTimerId: ReturnType<typeof setTimeout> | null = null;

    const commitMetricsIfChanged = () => {
      const next = readCurrentViewportMetrics();
      setMetrics((prev) =>
        shouldUpdateViewportMetrics(prev, next, DEFAULT_VIEWPORT_DELTA_THRESHOLD_PX) ? next : prev,
      );
    };

    const scheduleCoalescedUpdate = () => {
      if (rafId !== null || fallbackTimerId !== null) {
        return;
      }

      if (typeof window.requestAnimationFrame === 'function') {
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          commitMetricsIfChanged();
        });
      } else {
        fallbackTimerId = setTimeout(() => {
          fallbackTimerId = null;
          commitMetricsIfChanged();
        }, 16);
      }
    };

    commitMetricsIfChanged();

    window.addEventListener('resize', scheduleCoalescedUpdate, { passive: true });
    window.addEventListener('orientationchange', scheduleCoalescedUpdate, { passive: true });

    return () => {
      window.removeEventListener('resize', scheduleCoalescedUpdate);
      window.removeEventListener('orientationchange', scheduleCoalescedUpdate);

      if (rafId !== null && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (fallbackTimerId !== null) {
        clearTimeout(fallbackTimerId);
        fallbackTimerId = null;
      }
    };
  }, []);

  return metrics;
}
