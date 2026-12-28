export const THERMAL_PROFILE_STORAGE_KEY = 'takvin_thermal_profile_v1' as const;

export type ThermalPresetId = 'ultra_cool' | 'balanced' | 'high_quality';

export type WebGLPowerPreference = 'low-power' | 'default' | 'high-performance';

export interface ThermalProfileConfig {
  readonly presetId: ThermalPresetId;
  readonly labelFa: string;
  readonly maxDpr: number;
  readonly targetFps: number;
  readonly menuIdleFps: number;
  readonly enableShadows: boolean;
  readonly shadowMapSize: number;
  readonly enableAntialias: boolean;
  readonly maxParticleMultiplier: number;
  readonly powerPreference: WebGLPowerPreference;
}

export interface DeviceThermalHints {
  readonly isMobileViewport: boolean;
  readonly isCapacitorNative: boolean;
  readonly devicePixelRatio: number;
  readonly hardwareConcurrency: number;
  readonly deviceMemoryGb: number | null;
}

export interface ActiveTargetFpsOptions {
  readonly isDocumentHidden: boolean;
  readonly isModalOverlayOpen: boolean;
  readonly isUserInteracting: boolean;
}

const MIN_EFFECTIVE_DPR = 0.75;
const FALLBACK_RAW_DPR = 1;
const LOW_CORE_COUNT_THRESHOLD = 4;
const LOW_MEMORY_GB_THRESHOLD = 4;

export const THERMAL_PRESETS: Record<ThermalPresetId, ThermalProfileConfig> = Object.freeze({
  ultra_cool: Object.freeze({
    presetId: 'ultra_cool',
    labelFa: 'فوق‌خنک (موبایل و لپ‌تاپ کم‌مصرف)',
    maxDpr: 1.0,
    targetFps: 30,
    menuIdleFps: 10,
    enableShadows: false,
    shadowMapSize: 512,
    enableAntialias: false,
    maxParticleMultiplier: 0.35,
    powerPreference: 'low-power',
  }),
  balanced: Object.freeze({
    presetId: 'balanced',
    labelFa: 'متعادل (پیشنهادی)',
    maxDpr: 1.25,
    targetFps: 45,
    menuIdleFps: 15,
    enableShadows: true,
    shadowMapSize: 1024,
    enableAntialias: false,
    maxParticleMultiplier: 0.65,
    powerPreference: 'low-power',
  }),
  high_quality: Object.freeze({
    presetId: 'high_quality',
    labelFa: 'کیفیت بالا',
    maxDpr: 1.5,
    targetFps: 60,
    menuIdleFps: 20,
    enableShadows: true,
    shadowMapSize: 2048,
    enableAntialias: true,
    maxParticleMultiplier: 1.0,
    powerPreference: 'default',
  }),
});

export function isThermalPresetId(value: unknown): value is ThermalPresetId {
  return value === 'ultra_cool' || value === 'balanced' || value === 'high_quality';
}

function sanitizePositiveFinite(value: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function sanitizeNonNegativeFinite(value: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

/**
 * Sanitizes raw devicePixelRatio (non-finite or non-positive values fall back to 1)
 * and clamps cleanly to [0.75, profile.maxDpr].
 */
export function resolveEffectiveDpr(
  rawDevicePixelRatio: number,
  profile: ThermalProfileConfig,
): number {
  const safeRawDpr = sanitizePositiveFinite(rawDevicePixelRatio, FALLBACK_RAW_DPR);
  const safeMaxDpr = Math.max(
    MIN_EFFECTIVE_DPR,
    sanitizePositiveFinite(profile?.maxDpr, THERMAL_PRESETS.balanced.maxDpr),
  );
  return Math.min(safeMaxDpr, Math.max(MIN_EFFECTIVE_DPR, safeRawDpr));
}

/**
 * Selects the safest thermal default for first launch:
 * - 'ultra_cool' for mobile viewports, Capacitor native builds, low-core (<= 4), or low-RAM (<= 4 GB) devices.
 * - 'balanced' for standard laptops/desktops (never defaults to uncapped 'high_quality').
 */
export function recommendDefaultThermalPreset(hints: DeviceThermalHints): ThermalPresetId {
  if (hints.isMobileViewport || hints.isCapacitorNative) {
    return 'ultra_cool';
  }

  const hasLowCoreCount =
    typeof hints.hardwareConcurrency === 'number' &&
    Number.isFinite(hints.hardwareConcurrency) &&
    hints.hardwareConcurrency > 0 &&
    hints.hardwareConcurrency <= LOW_CORE_COUNT_THRESHOLD;

  const hasLowMemory =
    hints.deviceMemoryGb !== null &&
    typeof hints.deviceMemoryGb === 'number' &&
    Number.isFinite(hints.deviceMemoryGb) &&
    hints.deviceMemoryGb > 0 &&
    hints.deviceMemoryGb <= LOW_MEMORY_GB_THRESHOLD;

  if (hasLowCoreCount || hasLowMemory) {
    return 'ultra_cool';
  }

  return 'balanced';
}

/**
 * Safely resolves a ThermalProfileConfig for any preset identifier, falling back to 'balanced'.
 */
export function getThermalProfile(presetId?: string | null): ThermalProfileConfig {
  if (isThermalPresetId(presetId)) {
    return THERMAL_PRESETS[presetId];
  }
  return THERMAL_PRESETS.balanced;
}

/**
 * Computes the effective render loop target FPS based on document visibility,
 * modal overlay state, and active user interaction with the 3D canvas.
 */
export function resolveActiveTargetFps(
  profile: ThermalProfileConfig,
  options: ActiveTargetFpsOptions,
): number {
  if (options.isDocumentHidden) {
    return 0;
  }

  const safeTargetFps = sanitizeNonNegativeFinite(
    profile?.targetFps,
    THERMAL_PRESETS.balanced.targetFps,
  );
  const safeMenuIdleFps = sanitizeNonNegativeFinite(
    profile?.menuIdleFps,
    THERMAL_PRESETS.balanced.menuIdleFps,
  );

  if (options.isModalOverlayOpen && !options.isUserInteracting) {
    return safeMenuIdleFps;
  }

  return safeTargetFps;
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined') {
      const storage = window.localStorage;
      if (
        storage &&
        typeof storage.getItem === 'function' &&
        typeof storage.setItem === 'function'
      ) {
        return storage;
      }
      return null;
    }

    if (typeof localStorage !== 'undefined') {
      const storage = localStorage;
      if (
        storage &&
        typeof storage.getItem === 'function' &&
        typeof storage.setItem === 'function'
      ) {
        return storage;
      }
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * SSR- and privacy-mode-safe loader for the persisted thermal preset.
 */
export function loadSavedThermalPreset(): ThermalPresetId | null {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return null;
  }

  try {
    const raw = storage.getItem(THERMAL_PROFILE_STORAGE_KEY);
    return isThermalPresetId(raw) ? raw : null;
  } catch {
    return null;
  }
}

/**
 * SSR- and privacy-mode-safe saver for the selected thermal preset.
 */
export function saveThermalPreset(presetId: ThermalPresetId): boolean {
  if (!isThermalPresetId(presetId)) {
    return false;
  }

  const storage = getSafeLocalStorage();
  if (!storage) {
    return false;
  }

  try {
    storage.setItem(THERMAL_PROFILE_STORAGE_KEY, presetId);
    return true;
  } catch {
    return false;
  }
}
