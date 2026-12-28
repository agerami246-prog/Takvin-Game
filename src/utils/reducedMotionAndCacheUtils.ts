export const TAKVIN_REDUCED_MOTION_KEY = 'takvin_reduced_motion';
export const REDUCED_MOTION_CHANGE_EVENT = 'takvin:reduced-motion-change';

const TEMP_CACHE_KEY_PREFIXES: readonly string[] = [
  'takvin_tmp_',
  'takvin_temp_',
  'takvin_perf_',
  'takvin_preview_',
  'takvin_ui_cache_',
  'takvin_http_cache_',
  'takvin_diag_tmp_',
];

const PROTECTED_SAVE_KEY_PREFIXES: readonly string[] = [
  'takvin_save_cache_',
  'takvin_planets_cache_',
  'takvin_local_guest_',
  'takvin_spotlight_tutorial_',
  'takvin_tutorial_done_',
  'takvin_ftue_step_',
  'takvin_prog_unlock_tier_',
  'takvin_starter_steps_',
  'takvin_panel_tour_',
  'takvin_graphics_quality',
  'takvin_reduced_motion',
  'takvin_guide_completed',
  'takvin_app_language',
  'takvin_audio_',
  'takvin_shop_',
];

export interface ClearTempCachesResult {
  readonly removedKeys: number;
  readonly removedCacheEntries: number;
  readonly messageFa: string;
}

export function resolveSystemPrefersReducedMotion(): boolean {
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches === true;
    }
  } catch {
    return false;
  }
  return false;
}

export function resolveStoredReducedMotionOverride(): boolean | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = window.localStorage.getItem(TAKVIN_REDUCED_MOTION_KEY);
      if (stored === '1' || stored === 'true') return true;
      if (stored === '0' || stored === 'false') return false;
    }
  } catch {
    return null;
  }
  return null;
}

export function resolveEffectiveReducedMotion(
  override?: boolean | null,
  systemMatches?: boolean,
): boolean {
  if (typeof override === 'boolean') {
    return override;
  }
  if (typeof systemMatches === 'boolean') {
    return systemMatches;
  }
  return resolveSystemPrefersReducedMotion();
}

export function readEffectiveReducedMotion(): boolean {
  return resolveEffectiveReducedMotion(
    resolveStoredReducedMotionOverride(),
    resolveSystemPrefersReducedMotion(),
  );
}

export function applyReducedMotionDocumentFlag(enabled: boolean): void {
  try {
    if (typeof document !== 'undefined' && document.documentElement) {
      if (enabled) {
        document.documentElement.setAttribute('data-reduced-motion', 'on');
      } else {
        document.documentElement.removeAttribute('data-reduced-motion');
      }
    }
  } catch {
    // Ignore restricted DOM environments
  }
}

export function persistReducedMotionPreference(enabled: boolean | null): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (enabled === null) {
        window.localStorage.removeItem(TAKVIN_REDUCED_MOTION_KEY);
      } else {
        window.localStorage.setItem(TAKVIN_REDUCED_MOTION_KEY, enabled ? '1' : '0');
      }
    }
  } catch {
    // Ignore storage quota or restricted-privacy errors
  }

  const effective = resolveEffectiveReducedMotion(
    enabled,
    resolveSystemPrefersReducedMotion(),
  );
  applyReducedMotionDocumentFlag(effective);

  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent(REDUCED_MOTION_CHANGE_EVENT, {
          detail: { override: enabled, effective },
        }),
      );
    }
  } catch {
    // Ignore event dispatch errors in minimal test environments
  }

  return effective;
}

function isProtectedSaveKey(key: string): boolean {
  return PROTECTED_SAVE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

function isTemporaryCacheKey(key: string): boolean {
  if (!key || isProtectedSaveKey(key)) {
    return false;
  }
  if (TEMP_CACHE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
    return true;
  }
  return key.includes('_temp_cache') || key.endsWith('_tmp') || key.endsWith('_transient');
}

/**
 * پاک‌سازی ایمن کش‌های موقت بدون دست‌زدن به سیو اصلی، بکاپ‌ها، کلید مهمان و تنظیمات کاربر.
 */
export function clearTemporaryAppCaches(): ClearTempCachesResult {
  let removedKeys = 0;
  let removedCacheEntries = 0;

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const toRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && isTemporaryCacheKey(key)) {
          toRemove.push(key);
        }
      }
      for (const key of toRemove) {
        window.localStorage.removeItem(key);
        removedKeys += 1;
      }
    }
  } catch {
    // Ignore storage access errors
  }

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const toRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const key = window.sessionStorage.key(i);
        if (key && !isProtectedSaveKey(key) && key.startsWith('takvin_')) {
          toRemove.push(key);
        }
      }
      for (const key of toRemove) {
        window.sessionStorage.removeItem(key);
        removedCacheEntries += 1;
      }
    }
  } catch {
    // Ignore sessionStorage access errors
  }

  const totalRemoved =
    (Number.isFinite(removedKeys) ? Math.max(0, removedKeys) : 0) +
    (Number.isFinite(removedCacheEntries) ? Math.max(0, removedCacheEntries) : 0);

  return {
    removedKeys: Number.isFinite(removedKeys) ? Math.max(0, removedKeys) : 0,
    removedCacheEntries: Number.isFinite(removedCacheEntries)
      ? Math.max(0, removedCacheEntries)
      : 0,
    messageFa:
      totalRemoved > 0
        ? `کش موقت با موفقیت پاک‌سازی شد (${totalRemoved.toLocaleString('fa-IR')} مورد). پیشرفت سیاره شما دست‌نخورده باقی ماند.`
        : 'کش موقت تمیز است و هیچ مورد اضافی وجود نداشت. پیشرفت سیاره شما محفوظ است.',
  };
}
