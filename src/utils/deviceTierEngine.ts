/**
 * Pure, SSR/test-safe Hardware Device Tier Detection & Auto Lite Mobile Mode Engine
 * for «تکوین: معمار سیارات».
 *
 * Classifies runtime hardware into 'low' | 'medium' | 'high' tiers using:
 * - navigator.deviceMemory (<= 4 GB -> low)
 * - navigator.hardwareConcurrency (<= 4 cores -> low)
 * - Mobile viewport / touch / Capacitor native + unknown mobile RAM (-> low by default)
 * - WebGL renderer GPU probe (software or legacy low-end mobile GPUs -> low)
 *
 * Zero side effects on module import; safe fallback defaults in SSR/Node/Vitest.
 */
import { isCapacitorNativeApp } from './apkAuthModeHelper';
import type { GraphicsQuality } from './graphicsProfile';
import {
  getThermalProfile,
  isThermalPresetId,
  loadSavedThermalPreset,
  type ThermalPresetId,
  type ThermalProfileConfig,
  type WebGLPowerPreference,
} from './thermalPerformanceEngine';

export type DeviceTier = 'low' | 'medium' | 'high';

export const DEVICE_LOW_MEMORY_GB_THRESHOLD = 4 as const;
export const DEVICE_LOW_CORES_THRESHOLD = 4 as const;
export const DEVICE_MOBILE_VIEWPORT_MAX_WIDTH = 768 as const;

export const AUTO_LITE_MODE_LABEL_FA = 'حالت سبک ایمن (موبایل / رم محدود)' as const;

export interface DeviceHardwareSnapshot {
  readonly deviceMemoryGb: number | null;
  readonly hardwareConcurrency: number | null;
  readonly viewportWidth: number | null;
  readonly isMobileViewport: boolean;
  readonly hasTouchInput: boolean;
  readonly isCapacitorNative: boolean;
  readonly isMobileDevice: boolean;
  readonly devicePixelRatio: number;
  readonly webglRenderer: string | null;
  readonly isLowEndOrSoftwareGpu: boolean;
}

export interface DeviceTierClassification {
  readonly tier: DeviceTier;
  readonly isAutoLiteMode: boolean;
  readonly recommendedGraphicsQuality: GraphicsQuality;
  readonly recommendedThermalPreset: ThermalPresetId;
  readonly reasons: ReadonlyArray<string>;
  readonly summaryFa: string;
}

export interface AutoLiteCanvasConfig {
  readonly tier: DeviceTier;
  readonly isLowSafeMode: boolean;
  readonly maxDpr: number;
  readonly dprRange: [number, number];
  readonly antialias: boolean;
  readonly powerPreference: WebGLPowerPreference;
  readonly enableShadows: boolean;
  readonly shadowMapSize: number;
  readonly enablePostProcessing: boolean;
  readonly enableHeavyAtmosphereShader: boolean;
}

export interface LivingWorldLayerBudget {
  readonly tier: DeviceTier;
  readonly isLowSafeMode: boolean;
  readonly terrainSegments: number;
  readonly terrainLowPolyCapSegments: number;
  readonly terrainScatterLoopCount: number;
  readonly terrainScatterBudgetScale: number;
  readonly enableTerrainBumpTexture: boolean;
  readonly maxCloudInstances: number;
  readonly maxWeatherParticles: number;
  readonly maxCaravanseraiHubs: number;
  readonly maxMercenariesPerGuild: number;
  readonly maxCitizensPerHub: number;
  readonly maxOceanShips: number;
  readonly maxRiverSkiffs: number;
  readonly maxHarborPiers: number;
  readonly maxUnderwaterHubs: number;
  readonly enableSatelliteUnderwaterDomes: boolean;
  readonly maxCoralsPerHub: number;
  readonly maxUnderwaterBubbles: number;
  readonly maxMarineAgentsPerHub: number;
  readonly maxWildlifeCreatures: number;
  readonly maxWildlifeHerds: number;
  readonly maxTerraformingWaterfallSpouts: number;
  readonly maxTerraformingAtmosphereParticles: number;
  readonly maxNightFireflies: number;
  readonly enablePointLights: boolean;
  readonly enableSelectiveGlowOverlays: boolean;
  readonly enableShadows: boolean;
}

export interface StartupAutoLitePreferences {
  readonly graphicsQuality: GraphicsQuality;
  readonly thermalPresetId: ThermalPresetId;
  readonly classification: DeviceTierClassification;
  readonly hasManualGraphicsOverride: boolean;
  readonly hasManualThermalOverride: boolean;
  readonly isAutoLockedLite: boolean;
}

export interface WebGLContextRecoveryStepResult {
  readonly nextGraphicsQuality: GraphicsQuality;
  readonly nextThermalPreset: ThermalPresetId;
  readonly didDowngrade: boolean;
  readonly noticeTitleFa: string;
  readonly noticeMessageFa: string;
  readonly restoredMessageFa: string;
  readonly retryButtonLabelFa: string;
}

const LOW_END_GPU_PATTERNS: ReadonlyArray<RegExp> = [
  /swiftshader/i,
  /llvmpipe/i,
  /softpipe/i,
  /software\s*rasterizer/i,
  /microsoft\s*basic\s*render/i,
  /mali[-\s]?4\d{2}/i,
  /mali[-\s]?t\d{3}/i,
  /mali[-\s]?g31/i,
  /mali[-\s]?g51/i,
  /mali[-\s]?g52/i,
  /adreno[\s(tm)]*3\d{2}/i,
  /adreno[\s(tm)]*4\d{2}/i,
  /adreno[\s(tm)]*50[45689]/i,
  /adreno[\s(tm)]*510/i,
  /adreno[\s(tm)]*610/i,
  /powervr/i,
  /\bge8\d{3}\b/i,
  /\bgx6\d{3}\b/i,
  /vivante/i,
  /videocore/i,
  /tegra\s*[234k]/i,
];

let cachedProbedRenderer: string | null | undefined;

function sanitizePositiveNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value;
}

function sanitizePositiveInt(value: unknown): number | null {
  const num = sanitizePositiveNumber(value);
  if (num === null) return null;
  const floored = Math.floor(num);
  return floored > 0 ? floored : null;
}

export function isLowEndOrSoftwareWebGLRenderer(renderer: string | null | undefined): boolean {
  if (typeof renderer !== 'string') return false;
  const trimmed = renderer.trim();
  if (!trimmed) return false;
  for (let i = 0; i < LOW_END_GPU_PATTERNS.length; i += 1) {
    if (LOW_END_GPU_PATTERNS[i].test(trimmed)) {
      return true;
    }
  }
  return false;
}

export function resetWebGLRendererProbeCacheForTests(): void {
  cachedProbedRenderer = undefined;
}

/**
 * Safely probes WebGL renderer string once per session and immediately frees the probe context.
 * Never runs on module import and never throws in headless/SSR environments.
 */
export function probeWebGLRendererInfo(): string | null {
  if (cachedProbedRenderer !== undefined) {
    return cachedProbedRenderer;
  }

  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    cachedProbedRenderer = null;
    return null;
  }

  try {
    const canvas = document.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') {
      cachedProbedRenderer = null;
      return null;
    }

    const gl = (canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false })) as
      | WebGLRenderingContext
      | WebGL2RenderingContext
      | null;

    if (!gl) {
      cachedProbedRenderer = null;
      return null;
    }

    let rendererName: string | null = null;
    try {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        const unmasked = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
        if (typeof unmasked === 'string' && unmasked.trim().length > 0) {
          rendererName = unmasked.trim();
        }
      }
      if (!rendererName) {
        const baseRenderer = gl.getParameter(gl.RENDERER);
        if (typeof baseRenderer === 'string' && baseRenderer.trim().length > 0) {
          rendererName = baseRenderer.trim();
        }
      }
    } finally {
      try {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        // Ignore cleanup errors on mock contexts
      }
    }

    cachedProbedRenderer = rendererName;
    return rendererName;
  } catch {
    cachedProbedRenderer = null;
    return null;
  }
}

/**
 * Collects a sanitized hardware & WebGL snapshot from browser globals.
 * Safe in SSR, Node, restricted WebViews, and mocked Vitest environments.
 */
export function collectDeviceHardwareSnapshot(options?: {
  skipWebGLProbe?: boolean;
}): DeviceHardwareSnapshot {
  let viewportWidth: number | null = null;
  let devicePixelRatio = 1;
  let hasCoarsePointer = false;

  if (typeof window !== 'undefined') {
    try {
      viewportWidth = sanitizePositiveNumber(window.innerWidth);
    } catch {
      viewportWidth = null;
    }

    try {
      devicePixelRatio = sanitizePositiveNumber(window.devicePixelRatio) ?? 1;
    } catch {
      devicePixelRatio = 1;
    }

    try {
      if (typeof window.matchMedia === 'function') {
        hasCoarsePointer = Boolean(window.matchMedia('(pointer: coarse)')?.matches);
      }
    } catch {
      hasCoarsePointer = false;
    }
  }

  let hardwareConcurrency: number | null = null;
  let deviceMemoryGb: number | null = null;
  let hasTouchPoints = false;

  if (typeof navigator !== 'undefined') {
    try {
      hardwareConcurrency = sanitizePositiveInt(navigator.hardwareConcurrency);
    } catch {
      hardwareConcurrency = null;
    }

    try {
      const rawMem = (navigator as Navigator & { deviceMemory?: unknown }).deviceMemory;
      deviceMemoryGb = sanitizePositiveNumber(rawMem);
    } catch {
      deviceMemoryGb = null;
    }

    try {
      const rawTouch = navigator.maxTouchPoints;
      hasTouchPoints = typeof rawTouch === 'number' && Number.isFinite(rawTouch) && rawTouch > 0;
    } catch {
      hasTouchPoints = false;
    }
  }

  const isCapacitorNative = isCapacitorNativeApp();
  const isMobileViewport =
    viewportWidth !== null && viewportWidth <= DEVICE_MOBILE_VIEWPORT_MAX_WIDTH;
  const hasTouchInput = hasCoarsePointer || hasTouchPoints;
  const isMobileDevice = isMobileViewport || hasTouchInput || isCapacitorNative;
  const webglRenderer = options?.skipWebGLProbe ? null : probeWebGLRendererInfo();
  const isLowEndOrSoftwareGpu = isLowEndOrSoftwareWebGLRenderer(webglRenderer);

  return {
    deviceMemoryGb,
    hardwareConcurrency,
    viewportWidth,
    isMobileViewport,
    hasTouchInput,
    isCapacitorNative,
    isMobileDevice,
    devicePixelRatio,
    webglRenderer,
    isLowEndOrSoftwareGpu,
  };
}

/**
 * Classifies a device into 'low' | 'medium' | 'high' deterministically.
 * Mobile devices with unknown RAM, <= 4 GB RAM, <= 4 CPU cores, or weak/software GPUs
 * are locked into 'low' (Auto Lite Mobile Mode) from frame 1.
 */
export function classifyDeviceTier(
  snapshot?: Partial<DeviceHardwareSnapshot> | null,
): DeviceTierClassification {
  const safeSnapshot = snapshot ?? collectDeviceHardwareSnapshot();
  const deviceMemoryGb = sanitizePositiveNumber(safeSnapshot.deviceMemoryGb);
  const hardwareConcurrency = sanitizePositiveInt(safeSnapshot.hardwareConcurrency);
  const viewportWidth = sanitizePositiveNumber(safeSnapshot.viewportWidth);
  const isMobileViewport =
    Boolean(safeSnapshot.isMobileViewport) ||
    (viewportWidth !== null && viewportWidth <= DEVICE_MOBILE_VIEWPORT_MAX_WIDTH);
  const hasTouchInput = Boolean(safeSnapshot.hasTouchInput);
  const isCapacitorNative = Boolean(safeSnapshot.isCapacitorNative);
  const isMobileDevice =
    Boolean(safeSnapshot.isMobileDevice) ||
    isMobileViewport ||
    hasTouchInput ||
    isCapacitorNative;
  const webglRenderer =
    typeof safeSnapshot.webglRenderer === 'string' && safeSnapshot.webglRenderer.trim().length > 0
      ? safeSnapshot.webglRenderer.trim()
      : null;
  const isLowEndOrSoftwareGpu =
    Boolean(safeSnapshot.isLowEndOrSoftwareGpu) ||
    isLowEndOrSoftwareWebGLRenderer(webglRenderer);

  const reasons: string[] = [];

  if (deviceMemoryGb !== null && deviceMemoryGb <= DEVICE_LOW_MEMORY_GB_THRESHOLD) {
    reasons.push('low_memory_gb');
  }
  if (hardwareConcurrency !== null && hardwareConcurrency <= DEVICE_LOW_CORES_THRESHOLD) {
    reasons.push('low_cpu_cores');
  }
  if (isLowEndOrSoftwareGpu) {
    reasons.push('low_end_or_software_gpu');
  }
  if (isMobileDevice && deviceMemoryGb === null) {
    reasons.push('mobile_unknown_memory');
  }

  if (reasons.length > 0) {
    return {
      tier: 'low',
      isAutoLiteMode: true,
      recommendedGraphicsQuality: 'low',
      recommendedThermalPreset: 'ultra_cool',
      reasons,
      summaryFa: AUTO_LITE_MODE_LABEL_FA,
    };
  }

  if (isMobileDevice) {
    return {
      tier: 'medium',
      isAutoLiteMode: false,
      recommendedGraphicsQuality: 'medium',
      recommendedThermalPreset: 'balanced',
      reasons: ['mobile_mid_high_ram'],
      summaryFa: 'حالت متعادل (موبایل قدرتمند)',
    };
  }

  return {
    tier: 'high',
    isAutoLiteMode: false,
    recommendedGraphicsQuality: 'high',
    recommendedThermalPreset: 'balanced',
    reasons: ['desktop_class'],
    summaryFa: 'کیفیت بالا (دسکتاپ)',
  };
}

function normalizeGraphicsQuality(value: unknown): GraphicsQuality {
  if (value === 'low' || value === 'medium' || value === 'high') {
    return value;
  }
  return 'high';
}

/**
 * Resolves strict Canvas/WebGLRenderer limits:
 * - low / ultra_cool: maxDpr = 1, antialias = false, powerPreference = 'default', shadows = false, postFX = false
 * - medium / balanced: maxDpr = 1.25, antialias = false, shadows enabled on balanced
 * - high + high_quality: maxDpr = 1.5, antialias = true, shadows = true, postFX = true
 */
export function resolveAutoLiteCanvasConfig(
  graphicsQuality?: GraphicsQuality | string | null,
  thermalProfileOrPreset?: ThermalProfileConfig | ThermalPresetId | string | null,
): AutoLiteCanvasConfig {
  const safeQuality = normalizeGraphicsQuality(graphicsQuality);
  const thermalProfile =
    thermalProfileOrPreset && typeof thermalProfileOrPreset === 'object'
      ? thermalProfileOrPreset
      : getThermalProfile(
          typeof thermalProfileOrPreset === 'string' && isThermalPresetId(thermalProfileOrPreset)
            ? thermalProfileOrPreset
            : undefined,
        );

  const isLowSafeMode =
    safeQuality === 'low' || thermalProfile.presetId === 'ultra_cool';

  if (isLowSafeMode) {
    return {
      tier: 'low',
      isLowSafeMode: true,
      maxDpr: 1,
      dprRange: [0.75, 1],
      antialias: false,
      powerPreference: 'default',
      enableShadows: false,
      shadowMapSize: 512,
      enablePostProcessing: false,
      enableHeavyAtmosphereShader: false,
    };
  }

  if (safeQuality === 'medium' || thermalProfile.presetId === 'balanced') {
    return {
      tier: 'medium',
      isLowSafeMode: false,
      maxDpr: 1.25,
      dprRange: [0.75, 1.25],
      antialias: false,
      powerPreference: thermalProfile.powerPreference,
      enableShadows: thermalProfile.enableShadows,
      shadowMapSize: Math.min(1024, thermalProfile.shadowMapSize || 1024),
      enablePostProcessing: false,
      enableHeavyAtmosphereShader: true,
    };
  }

  return {
    tier: 'high',
    isLowSafeMode: false,
    maxDpr: 1.5,
    dprRange: [0.75, 1.5],
    antialias: thermalProfile.enableAntialias,
    powerPreference: thermalProfile.powerPreference,
    enableShadows: thermalProfile.enableShadows,
    shadowMapSize: Math.min(2048, thermalProfile.shadowMapSize || 2048),
    enablePostProcessing: true,
    enableHeavyAtmosphereShader: true,
  };
}

/**
 * Resolves strict triangle/instance/particle budgets for Planet3D, LivingWorldLayers3D,
 * PlanetWildlife3D, and Planet3DTerraformingLayer so 'low' cuts triangle & VRAM load by > 50%.
 */
export function resolveLivingWorldLayerBudget(
  graphicsQuality?: GraphicsQuality | string | null,
  thermalPresetId?: ThermalPresetId | string | null,
): LivingWorldLayerBudget {
  const safeQuality = normalizeGraphicsQuality(graphicsQuality);
  const safePreset: ThermalPresetId = isThermalPresetId(thermalPresetId)
    ? thermalPresetId
    : safeQuality === 'low'
      ? 'ultra_cool'
      : safeQuality === 'medium'
        ? 'balanced'
        : 'high_quality';

  if (safeQuality === 'low' || safePreset === 'ultra_cool') {
    return {
      tier: 'low',
      isLowSafeMode: true,
      terrainSegments: 64,
      terrainLowPolyCapSegments: 64,
      terrainScatterLoopCount: 620,
      terrainScatterBudgetScale: 0.42,
      enableTerrainBumpTexture: false,
      maxCloudInstances: 10,
      maxWeatherParticles: 180,
      maxCaravanseraiHubs: 2,
      maxMercenariesPerGuild: 2,
      maxCitizensPerHub: 2,
      maxOceanShips: 2,
      maxRiverSkiffs: 1,
      maxHarborPiers: 2,
      maxUnderwaterHubs: 1,
      enableSatelliteUnderwaterDomes: false,
      maxCoralsPerHub: 10,
      maxUnderwaterBubbles: 18,
      maxMarineAgentsPerHub: 2,
      maxWildlifeCreatures: 12,
      maxWildlifeHerds: 3,
      maxTerraformingWaterfallSpouts: 2,
      maxTerraformingAtmosphereParticles: 28,
      maxNightFireflies: 8,
      enablePointLights: false,
      enableSelectiveGlowOverlays: false,
      enableShadows: false,
    };
  }

  if (safeQuality === 'medium' || safePreset === 'balanced') {
    return {
      tier: 'medium',
      isLowSafeMode: false,
      terrainSegments: 112,
      terrainLowPolyCapSegments: 112,
      terrainScatterLoopCount: 1050,
      terrainScatterBudgetScale: 0.75,
      enableTerrainBumpTexture: true,
      maxCloudInstances: 24,
      maxWeatherParticles: 650,
      maxCaravanseraiHubs: 4,
      maxMercenariesPerGuild: 4,
      maxCitizensPerHub: 4,
      maxOceanShips: 4,
      maxRiverSkiffs: 2,
      maxHarborPiers: 4,
      maxUnderwaterHubs: 3,
      enableSatelliteUnderwaterDomes: true,
      maxCoralsPerHub: 24,
      maxUnderwaterBubbles: 48,
      maxMarineAgentsPerHub: 5,
      maxWildlifeCreatures: 28,
      maxWildlifeHerds: 7,
      maxTerraformingWaterfallSpouts: 6,
      maxTerraformingAtmosphereParticles: 64,
      maxNightFireflies: 18,
      enablePointLights: false,
      enableSelectiveGlowOverlays: true,
      enableShadows: true,
    };
  }

  return {
    tier: 'high',
    isLowSafeMode: false,
    terrainSegments: 192,
    terrainLowPolyCapSegments: 160,
    terrainScatterLoopCount: 1380,
    terrainScatterBudgetScale: 1.0,
    enableTerrainBumpTexture: true,
    maxCloudInstances: 60,
    maxWeatherParticles: 2500,
    maxCaravanseraiHubs: 4,
    maxMercenariesPerGuild: 4,
    maxCitizensPerHub: 6,
    maxOceanShips: 6,
    maxRiverSkiffs: 2,
    maxHarborPiers: 4,
    maxUnderwaterHubs: 4,
    enableSatelliteUnderwaterDomes: true,
    maxCoralsPerHub: 52,
    maxUnderwaterBubbles: 120,
    maxMarineAgentsPerHub: 8,
    maxWildlifeCreatures: 48,
    maxWildlifeHerds: 10,
    maxTerraformingWaterfallSpouts: 10,
    maxTerraformingAtmosphereParticles: 96,
    maxNightFireflies: 28,
    enablePointLights: true,
    enableSelectiveGlowOverlays: true,
    enableShadows: true,
  };
}

/**
 * Resolves initial startup graphics quality + thermal preset while respecting any manual user save.
 * If no manual preference is saved, low-tier or unknown-RAM mobile devices start locked in Low/Safe.
 */
export function resolveStartupAutoLitePreferences(options?: {
  storedGraphicsQuality?: string | null;
  storedThermalPreset?: string | null;
  snapshot?: Partial<DeviceHardwareSnapshot> | null;
}): StartupAutoLitePreferences {
  const classification = classifyDeviceTier(options?.snapshot);

  let rawGraphics = options?.storedGraphicsQuality;
  if (rawGraphics === undefined) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        rawGraphics = window.localStorage.getItem('takvin_graphics_quality');
      }
    } catch {
      rawGraphics = null;
    }
  }

  const hasManualGraphicsOverride =
    rawGraphics === 'low' || rawGraphics === 'medium' || rawGraphics === 'high';
  const graphicsQuality: GraphicsQuality = hasManualGraphicsOverride
    ? (rawGraphics as GraphicsQuality)
    : classification.recommendedGraphicsQuality;

  let rawThermal = options?.storedThermalPreset;
  if (rawThermal === undefined) {
    rawThermal = loadSavedThermalPreset();
  }

  const hasManualThermalOverride = isThermalPresetId(rawThermal);
  const thermalPresetId: ThermalPresetId = hasManualThermalOverride
    ? (rawThermal as ThermalPresetId)
    : graphicsQuality === 'low'
      ? 'ultra_cool'
      : classification.recommendedThermalPreset;

  return {
    graphicsQuality,
    thermalPresetId,
    classification,
    hasManualGraphicsOverride,
    hasManualThermalOverride,
    isAutoLockedLite:
      !hasManualGraphicsOverride && !hasManualThermalOverride && classification.isAutoLiteMode,
  };
}

/**
 * Steps graphics quality and thermal preset down by one tier when `webglcontextlost` occurs,
 * returning polite Persian RTL recovery messages for the player.
 */
export function stepDownQualityOnContextLost(
  currentQuality?: GraphicsQuality | string | null,
  currentThermalPreset?: ThermalPresetId | string | null,
): WebGLContextRecoveryStepResult {
  const safeQuality = normalizeGraphicsQuality(currentQuality);
  const safeThermal: ThermalPresetId = isThermalPresetId(currentThermalPreset)
    ? currentThermalPreset
    : 'balanced';

  const nextGraphicsQuality: GraphicsQuality =
    safeQuality === 'high' ? 'medium' : 'low';
  const nextThermalPreset: ThermalPresetId =
    safeThermal === 'high_quality' ? 'balanced' : 'ultra_cool';

  const didDowngrade =
    nextGraphicsQuality !== safeQuality || nextThermalPreset !== safeThermal;

  return {
    nextGraphicsQuality,
    nextThermalPreset,
    didDowngrade,
    noticeTitleFa: 'بازیابی هوشمند صحنه سه‌بعدی',
    noticeMessageFa: didDowngrade
      ? 'برای جلوگیری از فشار روی حافظه گرافیکی گوشی، کیفیت گرافیک به‌صورت خودکار یک پله کاهش یافت و صحنه در حال بازیابی است.'
      : 'در حال بازیابی ایمن صحنه سه‌بعدی با سبک‌ترین حالت گرافیکی روی دستگاه شما…',
    restoredMessageFa: 'صحنه سه‌بعدی با تنظیمات سبک و پایدار بازیابی شد.',
    retryButtonLabelFa: 'بازیابی صحنه سه‌بعدی',
  };
}
