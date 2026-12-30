import { useEffect, useRef, useState } from 'react';
import {
  resolveTutorialInputMode,
  type TutorialInputMode,
  type TutorialPointerType,
} from '../utils/tutorialSpotlightEngine';

function readCurrentMode(observedPointerType: TutorialPointerType | null): TutorialInputMode {
  return resolveTutorialInputMode({
    lastObservedPointerType: observedPointerType,
  });
}

/**
 * Reactively resolves whether the active tutorial should show `'desktop'` (mouse + keyboard)
 * or `'touch'` (mobile/touch) guidance, and dynamically switches to `'desktop'` if the player
 * uses a mouse or scroll wheel on a touch-capable laptop.
 */
export function useTutorialInputMode(): TutorialInputMode {
  const observedPointerTypeRef = useRef<TutorialPointerType | null>(null);
  const [inputMode, setInputMode] = useState<TutorialInputMode>(() => readCurrentMode(null));

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const syncMode = () => {
      const next = readCurrentMode(observedPointerTypeRef.current);
      setInputMode((prev) => (prev === next ? prev : next));
    };

    syncMode();

    const handlePointerActivity = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') {
        if (observedPointerTypeRef.current !== 'mouse') {
          observedPointerTypeRef.current = 'mouse';
          syncMode();
        }
      } else if (
        event.pointerType === 'touch' &&
        observedPointerTypeRef.current === null
      ) {
        observedPointerTypeRef.current = 'touch';
        syncMode();
      }
    };

    const handleWheelActivity = (event: WheelEvent) => {
      if (
        (Math.abs(event.deltaY) > 0 || Math.abs(event.deltaX) > 0) &&
        observedPointerTypeRef.current !== 'mouse'
      ) {
        observedPointerTypeRef.current = 'mouse';
        syncMode();
      }
    };

    window.addEventListener('pointerdown', handlePointerActivity, { passive: true, capture: true });
    window.addEventListener('pointermove', handlePointerActivity, { passive: true, capture: true });
    window.addEventListener('wheel', handleWheelActivity, { passive: true, capture: true });

    const mediaQueries: MediaQueryList[] = [];
    if (typeof window.matchMedia === 'function') {
      const queries = ['(pointer: fine)', '(any-pointer: fine)', '(pointer: coarse)'];
      for (const query of queries) {
        try {
          const mql = window.matchMedia(query);
          mediaQueries.push(mql);
          if (typeof mql.addEventListener === 'function') {
            mql.addEventListener('change', syncMode);
          } else if (typeof mql.addListener === 'function') {
            mql.addListener(syncMode);
          }
        } catch {
          // Ignore unsupported media query
        }
      }
    }

    return () => {
      window.removeEventListener('pointerdown', handlePointerActivity, true);
      window.removeEventListener('pointermove', handlePointerActivity, true);
      window.removeEventListener('wheel', handleWheelActivity, true);
      for (const mql of mediaQueries) {
        try {
          if (typeof mql.removeEventListener === 'function') {
            mql.removeEventListener('change', syncMode);
          } else if (typeof mql.removeListener === 'function') {
            mql.removeListener(syncMode);
          }
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  return inputMode;
}

export default useTutorialInputMode;
