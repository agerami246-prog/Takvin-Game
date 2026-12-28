/**
 * Pure, SSR/test-safe runtime bridge connecting thermalPerformanceEngine
 * with Three.js / WebGLRenderer configuration and live preset events.
 * Zero side effects on import.
 */
import { isCapacitorNativeApp } from './apkAuthModeHelper';
import {
  getThermalProfile,
  isThermalPresetId,
  loadSavedThermalPreset,
  recommendDefaultThermalPreset,
  resolveEffectiveDpr,
  type DeviceThermalHints,
  type ThermalPresetId,
  type ThermalProfileConfig,
} from './thermalPerformanceEngine';

export const THERMAL_PROFILE_CHANGE_EVENT = 'takvin:thermal-profile-changed' as const;

const MOBILE_VIEWPORT_MAX_WIDTH = 768;
const FALLBACK_DEVICE_PIXEL_RATIO = 1;
const FALLBACK_HARDWARE_CONCURRENCY = 8;
const FALLBACK_SHADOW_MAP_SIZE = 1024;

export interface ThermalRendererLike {
  setPixelRatio: (v: number) => void;
  shadowMap?: {
    enabled: boolean;
    needsUpdate?: boolean;
    autoUpdate?: boolean;
  };
}

export interface ThermalShadowLightLike {
  castShadow: boolean;
  shadow?: {
    mapSize?: {
      width?: number;
      height?: number;
      set: (w: number, h: number) => void;
    };
    map?: {
      dispose?: () => void;
    } | null;
  };
}

export interface AppliedThermalRendererState {
  readonly effectiveDpr: number;
  readonly shadowsEnabled: boolean;
}

/**
 * Safely collects hardware and viewport thermal hints from browser globals
 * with deterministic SSR/headless fallbacks and zero throws.
 */
export function collectDeviceThermalHints(): DeviceThermalHints {
  let isMobileViewport = false;
  let devicePixelRatio = FALLBACK_DEVICE_PIXEL_RATIO;

  if (typeof window !== 'undefined') {
    try {
      const innerWidth = window.innerWidth;
      if (typeof innerWidth === 'number' && Number.isFinite(innerWidth) && innerWidth > 0) {
        isMobileViewport = innerWidth <= MOBILE_VIEWPORT_MAX_WIDTH;
      }
    } catch {
      isMobileViewport = false;
    }

    try {
      const rawDpr = window.devicePixelRatio;
      if (typeof rawDpr === 'number' && Number.isFinite(rawDpr) && rawDpr > 0) {
        devicePixelRatio = rawDpr;
      }
    } catch {
      devicePixelRatio = FALLBACK_DEVICE_PIXEL_RATIO;
    }
  }

  const isCapacitorNative = isCapacitorNativeApp();

  let hardwareConcurrency = FALLBACK_HARDWARE_CONCURRENCY;
  let deviceMemoryGb: number | null = null;

  if (typeof navigator !== 'undefined') {
    try {
      const rawCores = navigator.hardwareConcurrency;
      if (typeof rawCores === 'number' && Number.isFinite(rawCores) && rawCores > 0) {
        hardwareConcurrency = rawCores;
      }
    } catch {
      hardwareConcurrency = FALLBACK_HARDWARE_CONCURRENCY;
    }

    try {
      const rawMemory = (navigator as { deviceMemory?: number }).deviceMemory ?? null;
      if (typeof rawMemory === 'number' && Number.isFinite(rawMemory) && rawMemory > 0) {
        deviceMemoryGb = rawMemory;
      }
    } catch {
      deviceMemoryGb = null;
    }
  }

  return {
    isMobileViewport,
    isCapacitorNative,
    devicePixelRatio,
    hardwareConcurrency,
    deviceMemoryGb,
  };
}

/**
 * Resolves the initial thermal profile using strict priority:
 * 1. Explicit valid `overridePresetId`
 * 2. Saved localStorage preset (`loadSavedThermalPreset()`)
 * 3. Device-recommended default (`recommendDefaultThermalPreset(collectDeviceThermalHints())`)
 */
export function resolveInitialThermalProfile(
  overridePresetId?: ThermalPresetId | null,
): ThermalProfileConfig {
  if (isThermalPresetId(overridePresetId)) {
    return getThermalProfile(overridePresetId);
  }

  const savedPresetId = loadSavedThermalPreset();
  if (savedPresetId !== null) {
    return getThermalProfile(savedPresetId);
  }

  const recommendedPresetId = recommendDefaultThermalPreset(collectDeviceThermalHints());
  return getThermalProfile(recommendedPresetId);
}

/**
 * Safely applies DPR clamping, shadow map toggling, and shadow light updates
 * to a Three.js WebGLRenderer (or compatible test double) without throwing
 * when optional properties are omitted.
 */
export function applyThermalProfileToRenderer(
  renderer: ThermalRendererLike,
  profile: ThermalProfileConfig,
  rawDevicePixelRatio: number,
  shadowLights?: ReadonlyArray<ThermalShadowLightLike | null | undefined>,
): AppliedThermalRendererState {
  const effectiveDpr = resolveEffectiveDpr(rawDevicePixelRatio, profile);
  const shadowsEnabled = Boolean(profile?.enableShadows);

  if (renderer && typeof renderer.setPixelRatio === 'function') {
    renderer.setPixelRatio(effectiveDpr);
  }

  if (renderer?.shadowMap) {
    renderer.shadowMap.enabled = shadowsEnabled;
    if (typeof renderer.shadowMap.autoUpdate === 'boolean') {
      renderer.shadowMap.autoUpdate = shadowsEnabled;
    }
    if (shadowsEnabled) {
      renderer.shadowMap.needsUpdate = true;
    }
  }

  if (Array.isArray(shadowLights) && shadowLights.length > 0) {
    const safeShadowMapSize =
      typeof profile?.shadowMapSize === 'number' &&
      Number.isFinite(profile.shadowMapSize) &&
      profile.shadowMapSize > 0
        ? Math.round(profile.shadowMapSize)
        : FALLBACK_SHADOW_MAP_SIZE;

    for (let i = 0; i < shadowLights.length; i += 1) {
      const light = shadowLights[i];
      if (!light) continue;

      light.castShadow = shadowsEnabled;

      const mapSize = light.shadow?.mapSize;
      if (mapSize && typeof mapSize.set === 'function') {
        const sizeChanged =
          mapSize.width === undefined ||
          mapSize.height === undefined ||
          mapSize.width !== safeShadowMapSize ||
          mapSize.height !== safeShadowMapSize;

        if (sizeChanged) {
          mapSize.set(safeShadowMapSize, safeShadowMapSize);
          if (light.shadow?.map) {
            light.shadow.map.dispose?.();
            light.shadow.map = null;
          }
        } else if (!shadowsEnabled && light.shadow?.map) {
          light.shadow.map.dispose?.();
          light.shadow.map = null;
        }
      } else if (!shadowsEnabled && light.shadow?.map) {
        light.shadow.map.dispose?.();
        light.shadow.map = null;
      }
    }
  }

  return {
    effectiveDpr,
    shadowsEnabled,
  };
}
