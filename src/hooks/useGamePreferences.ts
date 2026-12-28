import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { ambientAudioEngine } from '../utils/ambientAudio';
import {
  detectDefaultGraphicsQuality,
  type GraphicsQuality,
} from '../utils/graphicsProfile';
import { resolveStartupAutoLitePreferences } from '../utils/deviceTierEngine';

import {
  applyReducedMotionDocumentFlag,
  clearTemporaryAppCaches,
  persistReducedMotionPreference,
  readEffectiveReducedMotion,
  REDUCED_MOTION_CHANGE_EVENT,
  resolveEffectiveReducedMotion,
  resolveStoredReducedMotionOverride,
  resolveSystemPrefersReducedMotion,
  TAKVIN_REDUCED_MOTION_KEY,
  type ClearTempCachesResult,
} from '../utils/reducedMotionAndCacheUtils';

export {
  applyReducedMotionDocumentFlag,
  clearTemporaryAppCaches,
  persistReducedMotionPreference,
  readEffectiveReducedMotion,
  REDUCED_MOTION_CHANGE_EVENT,
  resolveEffectiveReducedMotion,
  resolveStoredReducedMotionOverride,
  resolveSystemPrefersReducedMotion,
  TAKVIN_REDUCED_MOTION_KEY,
  type ClearTempCachesResult,
};

export const TAKVIN_GUIDE_STORAGE_KEY = 'takvin_guide_completed';
export const TAKVIN_GRAPHICS_QUALITY_KEY = 'takvin_graphics_quality';

export function resolveInitialGraphicsQuality(): GraphicsQuality {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = window.localStorage.getItem(TAKVIN_GRAPHICS_QUALITY_KEY);
      if (stored === 'low' || stored === 'medium' || stored === 'high') {
        return stored;
      }
    }
  } catch {
    // Ignore storage error and fall back to smart device default
  }

  return detectDefaultGraphicsQuality();
}

export function resolveStartupGraphicsQuality(): GraphicsQuality {
  let stored: string | null = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      stored = window.localStorage.getItem(TAKVIN_GRAPHICS_QUALITY_KEY);
    }
  } catch {
    stored = null;
  }

  return resolveStartupAutoLitePreferences({
    storedGraphicsQuality: stored,
  }).graphicsQuality;
}

export interface GamePreferencesState {
  graphicsQuality: GraphicsQuality;
  setAndPersistGraphicsQuality: (next: GraphicsQuality) => void;
  handleToggleGraphicsQuality: () => void;
  reducedMotion: boolean;
  reducedMotionOverride: boolean | null;
  setReducedMotionEnabled: (enabled: boolean | null) => void;
  handleToggleReducedMotion: () => void;
  isAmbientMuted: boolean;
  isAmbientNight: boolean;
  handleTimeOfDayChange: (timeOfDay: number, nightIntensity: number) => void;
  handleToggleAmbientAudio: () => void;
  isInteractiveGuideOpen: boolean;
  setIsInteractiveGuideOpen: Dispatch<SetStateAction<boolean>>;
  dismissInteractiveGuide: () => void;
  toggleInteractiveGuide: () => void;
}

export function useGamePreferences(): GamePreferencesState {
  const [isInteractiveGuideOpen, setIsInteractiveGuideOpen] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(TAKVIN_GUIDE_STORAGE_KEY) !== '1';
      }
    } catch {
      return true;
    }
    return false;
  });

  const [isAmbientMuted, setIsAmbientMuted] = useState<boolean>(() =>
    ambientAudioEngine.isMuted(),
  );
  const [isAmbientNight, setIsAmbientNight] = useState<boolean>(false);

  const [reducedMotionOverride, setReducedMotionOverride] = useState<boolean | null>(() =>
    resolveStoredReducedMotionOverride(),
  );
  const [systemPrefersReducedMotion, setSystemPrefersReducedMotion] = useState<boolean>(() =>
    resolveSystemPrefersReducedMotion(),
  );

  const reducedMotion = resolveEffectiveReducedMotion(
    reducedMotionOverride,
    systemPrefersReducedMotion,
  );

  useEffect(() => {
    applyReducedMotionDocumentFlag(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleCustomChange = (event: Event) => {
      const detail = (event as CustomEvent<{ override?: boolean | null }> | undefined)?.detail;
      if (detail && 'override' in detail) {
        setReducedMotionOverride(typeof detail.override === 'boolean' ? detail.override : null);
      } else {
        setReducedMotionOverride(resolveStoredReducedMotionOverride());
      }
    };

    window.addEventListener(REDUCED_MOTION_CHANGE_EVENT, handleCustomChange);

    let mediaQuery: MediaQueryList | null = null;
    const handleMediaChange = (event: MediaQueryListEvent) => {
      setSystemPrefersReducedMotion(event.matches === true);
    };

    if (typeof window.matchMedia === 'function') {
      mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      setSystemPrefersReducedMotion(mediaQuery.matches === true);
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', handleMediaChange);
      }
    }

    return () => {
      window.removeEventListener(REDUCED_MOTION_CHANGE_EVENT, handleCustomChange);
      if (mediaQuery && typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleMediaChange);
      }
    };
  }, []);

  const setReducedMotionEnabled = useCallback((enabled: boolean | null) => {
    setReducedMotionOverride(enabled);
    persistReducedMotionPreference(enabled);
  }, []);

  const handleToggleReducedMotion = useCallback(() => {
    const next = !resolveEffectiveReducedMotion(
      resolveStoredReducedMotionOverride(),
      resolveSystemPrefersReducedMotion(),
    );
    setReducedMotionOverride(next);
    persistReducedMotionPreference(next);
  }, []);

  const handleTimeOfDayChange = useCallback((timeOfDay: number, nightIntensity: number) => {
    ambientAudioEngine.setTimeOfDay(timeOfDay, nightIntensity);
    setIsAmbientNight(nightIntensity >= 0.5);
  }, []);

  const handleToggleAmbientAudio = useCallback(() => {
    const nextMuted = ambientAudioEngine.toggleMute();
    setIsAmbientMuted(nextMuted);
  }, []);

  useEffect(() => {
    const unlockAmbientOnGesture = () => {
      if (!ambientAudioEngine.isMuted()) {
        ambientAudioEngine.start();
      }
      window.removeEventListener('pointerdown', unlockAmbientOnGesture);
      window.removeEventListener('keydown', unlockAmbientOnGesture);
    };

    window.addEventListener('pointerdown', unlockAmbientOnGesture, { passive: true });
    window.addEventListener('keydown', unlockAmbientOnGesture);

    return () => {
      window.removeEventListener('pointerdown', unlockAmbientOnGesture);
      window.removeEventListener('keydown', unlockAmbientOnGesture);
      ambientAudioEngine.dispose();
    };
  }, []);

  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(
    resolveStartupGraphicsQuality,
  );

  const setAndPersistGraphicsQuality = useCallback((next: GraphicsQuality) => {
    setGraphicsQuality(next);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(TAKVIN_GRAPHICS_QUALITY_KEY, next);
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  const handleToggleGraphicsQuality = useCallback(() => {
    setGraphicsQuality((prev) => {
      const next: GraphicsQuality =
        prev === 'high' ? 'medium' : prev === 'medium' ? 'low' : 'high';
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(TAKVIN_GRAPHICS_QUALITY_KEY, next);
        }
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const dismissInteractiveGuide = useCallback(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(TAKVIN_GUIDE_STORAGE_KEY, '1');
      }
    } catch {
      // Ignore storage error
    }
    setIsInteractiveGuideOpen(false);
  }, []);

  const toggleInteractiveGuide = useCallback(() => {
    setIsInteractiveGuideOpen((prev) => !prev);
  }, []);

  return {
    graphicsQuality,
    setAndPersistGraphicsQuality,
    handleToggleGraphicsQuality,
    reducedMotion,
    reducedMotionOverride,
    setReducedMotionEnabled,
    handleToggleReducedMotion,
    isAmbientMuted,
    isAmbientNight,
    handleTimeOfDayChange,
    handleToggleAmbientAudio,
    isInteractiveGuideOpen,
    setIsInteractiveGuideOpen,
    dismissInteractiveGuide,
    toggleInteractiveGuide,
  };
}
