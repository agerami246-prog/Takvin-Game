/**
 * موتور بهینه‌سازی دوگانه ویندوز دسکتاپ + موبایل (Dual-Platform Performance Engine)
 *
 * هدف: جلوگیری از رندر بیش‌ازحد سنگین (Supersampling 2K/4K + PostProcessing + سایه 2048)
 * روی لپ‌تاپ‌های ویندوز (Tauri / WebView2 / گرافیک آنبورد) و گوشی‌های میان‌رده/اقتصادی،
 * بدون افت کیفیت بصری روی سخت‌افزارهای قوی و بدون شکستن سازگاری تست‌های قبلی.
 */

import type { GraphicsQuality } from '../graphicsProfile';
import type { ThermalPresetId } from '../thermalPerformanceEngine';

export interface RuntimePlatformProfile {
  readonly isTauriDesktop: boolean;
  readonly isWindows: boolean;
  readonly isWebView2: boolean;
  readonly isDesktop: boolean;
  readonly isMobile: boolean;
  readonly hasTouch: boolean;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly devicePixelRatio: number;
}

export interface DualPlatformRenderBudgetInput {
  readonly platform?: RuntimePlatformProfile;
  readonly graphicsQuality: GraphicsQuality;
  readonly thermalPresetId: ThermalPresetId;
  readonly webglRenderer?: string | null;
  readonly isLowSafeMode: boolean;
  readonly baseMinDpr: number;
  readonly baseMaxDpr: number;
  readonly baseShadowMapSize: number;
  readonly baseEnableShadows: boolean;
  readonly baseAntialias: boolean;
  readonly runtimeFpsScaleLevel?: 0 | 1 | 2;
  readonly deviceMemoryGb?: number | null;
}

export interface DualPlatformRenderBudget {
  readonly minDpr: number;
  readonly maxDpr: number;
  readonly dprRange: [number, number];
  readonly antialias: boolean;
  readonly enableShadows: boolean;
  readonly shadowMapSize: number;
  readonly allowPostProcessing: boolean;
  readonly recommendedTargetFps: number;
  readonly isIntegratedDesktopGpu: boolean;
  readonly isUltraBudgetMobile: boolean;
  readonly enableIblEnvironment: boolean;
  readonly enableProceduralPbrMaps: boolean;
  readonly recommendedSceneQuality: GraphicsQuality;
  readonly powerPreference: 'default' | 'low-power' | 'high-performance';
  readonly bypassSecondaryCanvas: boolean;
  readonly pixelBudgetCap: number;
  readonly reasonTag:
    | 'ultra_budget_mobile'
    | 'desktop_integrated_safe'
    | 'desktop_discrete_balanced'
    | 'mobile_adaptive'
    | 'fps_emergency_downgrade';
}

const INTEGRATED_OR_CONSTRAINED_DESKTOP_GPU_PATTERNS: ReadonlyArray<RegExp> = [
  /intel.*(hd|uhd|iris|xe|graphics)/i,
  /angle\s*\(\s*intel/i,
  /angle\s*\(\s*microsoft/i,
  /amd\s+radeon(\(tm\))?\s+graphics\b/i,
  /radeon\s+vega\s*[23678]\b/i,
  /geforce\s+mx\s*\d{2,3}/i,
  /microsoft\s+basic\s+render/i,
  /swiftshader/i,
  /llvmpipe/i,
  /mesa\s+intel/i,
];

const DISCRETE_HIGH_PERF_GPU_PATTERNS: ReadonlyArray<RegExp> = [
  /nvidia.*(rtx|gtx\s*(10|16|20|30|40|50)|quadro|titan)/i,
  /amd.*radeon\s+rx\s*[56789]\d{2,3}/i,
  /apple\s+m[1-9]\s*(pro|max|ultra)/i,
];

export const MAX_DESKTOP_INTEGRATED_PIXELS = 560_000 as const; // ~1024x760 ultra-smooth mid/low Windows laptop cap
export const MAX_ULTRA_BUDGET_MOBILE_PIXELS = 310_000 as const; // Nokia 6 (Adreno 505 / 3GB RAM) 30 FPS survival cap
export const MAX_DESKTOP_DISCRETE_PIXELS = 2_073_600 as const; // 1920x1080 cap (never 4K supersample)
export const MAX_MOBILE_PIXELS = 760_000 as const;

const ULTRA_BUDGET_MOBILE_GPU_PATTERNS: ReadonlyArray<RegExp> = [
  /adreno[\s(tm)]*3\d{2}/i,
  /adreno[\s(tm)]*4\d{2}/i,
  /adreno[\s(tm)]*50[45689]/i,
  /adreno[\s(tm)]*510/i,
  /mali[-\s]?4\d{2}/i,
  /mali[-\s]?t[678]\d{2}/i,
  /mali[-\s]?g31/i,
  /mali[-\s]?g51/i,
  /mali[-\s]?g52/i,
  /powervr/i,
  /\bge8\d{3}\b/i,
  /vivante/i,
  /swiftshader/i,
];

export function isUltraBudgetMobileHardware(
  renderer: string | null | undefined,
  deviceMemoryGb?: number | null,
): boolean {
  if (typeof deviceMemoryGb === 'number' && Number.isFinite(deviceMemoryGb) && deviceMemoryGb > 0 && deviceMemoryGb <= 3) {
    return true;
  }
  if (typeof renderer !== 'string') return false;
  const trimmed = renderer.trim();
  if (!trimmed) return false;
  for (let i = 0; i < ULTRA_BUDGET_MOBILE_GPU_PATTERNS.length; i += 1) {
    if (ULTRA_BUDGET_MOBILE_GPU_PATTERNS[i].test(trimmed)) {
      return true;
    }
  }
  return false;
}

export function isIntegratedOrConstrainedDesktopGpu(
  renderer: string | null | undefined,
): boolean {
  if (typeof renderer !== 'string') return false;
  const trimmed = renderer.trim();
  if (!trimmed) return false;
  for (let i = 0; i < DISCRETE_HIGH_PERF_GPU_PATTERNS.length; i += 1) {
    if (DISCRETE_HIGH_PERF_GPU_PATTERNS[i].test(trimmed)) {
      return false;
    }
  }
  for (let i = 0; i < INTEGRATED_OR_CONSTRAINED_DESKTOP_GPU_PATTERNS.length; i += 1) {
    if (INTEGRATED_OR_CONSTRAINED_DESKTOP_GPU_PATTERNS[i].test(trimmed)) {
      return true;
    }
  }
  return false;
}

export function detectRuntimePlatform(): RuntimePlatformProfile {
  if (typeof window === 'undefined') {
    return {
      isTauriDesktop: false,
      isWindows: false,
      isWebView2: false,
      isDesktop: true,
      isMobile: false,
      hasTouch: false,
      viewportWidth: 1280,
      viewportHeight: 800,
      devicePixelRatio: 1,
    };
  }

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const platformStr = typeof navigator !== 'undefined' ? navigator.platform || '' : '';
  const winRecord = window as unknown as Record<string, unknown>;

  const isTauriDesktop =
    Boolean(winRecord.__TAURI__) ||
    Boolean(winRecord.__TAURI_INTERNALS__) ||
    (typeof window.location?.protocol === 'string' &&
      (window.location.protocol === 'tauri:' ||
        window.location.hostname === 'tauri.localhost'));

  const isWindows = /Win/i.test(platformStr) || /Windows NT/i.test(ua);
  const isWebView2 = isWindows && (/Edg\//i.test(ua) || isTauriDesktop);

  let hasCoarsePointer = false;
  try {
    if (typeof window.matchMedia === 'function') {
      hasCoarsePointer = Boolean(window.matchMedia('(pointer: coarse)')?.matches);
    }
  } catch {
    hasCoarsePointer = false;
  }

  const maxTouchPoints =
    typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number'
      ? navigator.maxTouchPoints
      : 0;
  const hasTouch = hasCoarsePointer || maxTouchPoints > 0;

  const viewportWidth =
    typeof window.innerWidth === 'number' && window.innerWidth > 0 ? window.innerWidth : 1280;
  const viewportHeight =
    typeof window.innerHeight === 'number' && window.innerHeight > 0 ? window.innerHeight : 800;
  const rawDpr =
    typeof window.devicePixelRatio === 'number' &&
    Number.isFinite(window.devicePixelRatio) &&
    window.devicePixelRatio > 0
      ? window.devicePixelRatio
      : 1;

  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const isMobile = !isTauriDesktop && (isMobileUa || (hasTouch && viewportWidth <= 820));
  const isDesktop = !isMobile;

  return {
    isTauriDesktop,
    isWindows,
    isWebView2,
    isDesktop,
    isMobile,
    hasTouch,
    viewportWidth,
    viewportHeight,
    devicePixelRatio: rawDpr,
  };
}

/**
 * Computes maximum DPR that keeps total WebGL drawing-buffer pixels strictly under `maxPixels`.
 */
export function computePixelCappedDpr(
  viewportWidth: number,
  viewportHeight: number,
  desiredMaxDpr: number,
  maxPixels: number,
): number {
  const safeW = Math.max(320, Number.isFinite(viewportWidth) ? viewportWidth : 1280);
  const safeH = Math.max(240, Number.isFinite(viewportHeight) ? viewportHeight : 800);
  const cssPixels = safeW * safeH;
  if (cssPixels <= 0 || maxPixels <= 0) {
    return Math.max(0.75, Math.min(1, desiredMaxDpr));
  }
  const maxDprForBudget = Math.sqrt(maxPixels / cssPixels);
  const clamped = Math.min(desiredMaxDpr, maxDprForBudget);
  return Math.max(0.6, Math.round(clamped * 100) / 100);
}

/**
 * Resolves balanced, butter-smooth render budget for both Windows Desktop (Tauri/Browser)
 * and Mobile Android/iOS without 4K supersampling or WebView2 GPU overload.
 */
/**
 * Returns true on Windows Tauri/WebView2, integrated laptop GPUs, or ultra-budget phones
 * so secondary/loading/intro screens skip spawning extra WebGL contexts (prevents WebView2 hangs & context loss).
 */
export function shouldBypassSecondaryWebGLCanvas(
  platform?: RuntimePlatformProfile,
  webglRenderer?: string | null,
  deviceMemoryGb?: number | null,
): boolean {
  const p = platform ?? detectRuntimePlatform();
  if (p.isTauriDesktop || p.isWebView2) return true;
  if (p.isDesktop && isIntegratedOrConstrainedDesktopGpu(webglRenderer)) return true;
  if (p.isMobile && isUltraBudgetMobileHardware(webglRenderer, deviceMemoryGb)) return true;
  return false;
}

export function computeDualPlatformRenderBudget(
  input: DualPlatformRenderBudgetInput,
): DualPlatformRenderBudget {
  const platform = input.platform ?? detectRuntimePlatform();
  const fpsLevel = input.runtimeFpsScaleLevel ?? 0;
  const isIntegratedGpu = isIntegratedOrConstrainedDesktopGpu(input.webglRenderer);
  const navMem =
    input.deviceMemoryGb !== undefined
      ? input.deviceMemoryGb
      : typeof navigator !== 'undefined' && typeof (navigator as Navigator & { deviceMemory?: number }).deviceMemory === 'number'
        ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
        : null;
  const isUltraBudgetMobile =
    platform.isMobile && isUltraBudgetMobileHardware(input.webglRenderer, navMem);
  const isWindowsWebViewOrIntegrated =
    platform.isDesktop && (isIntegratedGpu || platform.isTauriDesktop || platform.isWebView2);

  // Nokia 6 / Ultra-Budget Android survival path (Adreno 505 / <= 3GB RAM / Mali-G31)
  if (isUltraBudgetMobile) {
    const pixelCap = fpsLevel >= 1 ? MAX_ULTRA_BUDGET_MOBILE_PIXELS * 0.8 : MAX_ULTRA_BUDGET_MOBILE_PIXELS;
    const maxDpr = computePixelCappedDpr(
      platform.viewportWidth,
      platform.viewportHeight,
      fpsLevel >= 1 ? 0.72 : 0.78,
      pixelCap,
    );
    const minDpr = Math.min(0.65, maxDpr);
    return {
      minDpr,
      maxDpr,
      dprRange: [minDpr, maxDpr],
      antialias: false,
      enableShadows: false,
      shadowMapSize: 256,
      allowPostProcessing: false,
      recommendedTargetFps: 30,
      isIntegratedDesktopGpu: false,
      isUltraBudgetMobile: true,
      enableIblEnvironment: false,
      enableProceduralPbrMaps: false,
      recommendedSceneQuality: 'low',
      powerPreference: 'low-power',
      bypassSecondaryCanvas: true,
      pixelBudgetCap: Math.round(pixelCap),
      reasonTag: 'ultra_budget_mobile',
    };
  }

  // Emergency runtime FPS step-down (Level 2: <26 FPS sustained)
  if (fpsLevel >= 2 || input.isLowSafeMode || input.thermalPresetId === 'ultra_cool') {
    const pixelCap = platform.isDesktop
      ? MAX_DESKTOP_INTEGRATED_PIXELS * 0.72
      : MAX_MOBILE_PIXELS * 0.72;
    const maxDpr = computePixelCappedDpr(
      platform.viewportWidth,
      platform.viewportHeight,
      fpsLevel >= 2 ? 0.8 : 0.95,
      pixelCap,
    );
    const minDpr = Math.min(0.75, maxDpr);
    return {
      minDpr,
      maxDpr,
      dprRange: [minDpr, maxDpr],
      antialias: false,
      enableShadows: false,
      shadowMapSize: 512,
      allowPostProcessing: false,
      recommendedTargetFps: 30,
      isIntegratedDesktopGpu: isIntegratedGpu,
      isUltraBudgetMobile: false,
      enableIblEnvironment: false,
      enableProceduralPbrMaps: false,
      recommendedSceneQuality: 'low',
      powerPreference: 'default',
      bypassSecondaryCanvas: true,
      pixelBudgetCap: Math.round(pixelCap),
      reasonTag: fpsLevel >= 2 ? 'fps_emergency_downgrade' : platform.isDesktop ? 'desktop_integrated_safe' : 'mobile_adaptive',
    };
  }

  // Windows / Tauri / WebView2 or integrated laptop GPU path (instant boot, 9x lighter terrain, zero IBL/PBR stall)
  if (isWindowsWebViewOrIntegrated) {
    const pixelCap =
      fpsLevel === 1 ? MAX_DESKTOP_INTEGRATED_PIXELS * 0.78 : MAX_DESKTOP_INTEGRATED_PIXELS;
    const desiredMax = fpsLevel === 1 ? 0.78 : 0.9;
    const maxDpr = computePixelCappedDpr(
      platform.viewportWidth,
      platform.viewportHeight,
      Math.min(input.baseMaxDpr, desiredMax),
      pixelCap,
    );
    // CRITICAL: never force minDpr > 1.0 on desktop (prevents supersampling on 1x monitors)
    const minDpr = Math.min(0.75, maxDpr);
    return {
      minDpr,
      maxDpr,
      dprRange: [minDpr, maxDpr],
      antialias: false,
      enableShadows: false,
      shadowMapSize: 512,
      allowPostProcessing: false,
      recommendedTargetFps: fpsLevel === 1 ? 24 : 30,
      isIntegratedDesktopGpu: isIntegratedGpu || platform.isTauriDesktop || platform.isWebView2,
      isUltraBudgetMobile: false,
      enableIblEnvironment: false,
      enableProceduralPbrMaps: false,
      recommendedSceneQuality: 'low',
      powerPreference: 'default',
      bypassSecondaryCanvas: true,
      pixelBudgetCap: Math.round(pixelCap),
      reasonTag: fpsLevel === 1 ? 'fps_emergency_downgrade' : 'desktop_integrated_safe',
    };
  }

  // Discrete high-performance desktop GPU path
  if (platform.isDesktop) {
    const pixelCap =
      fpsLevel === 1 ? MAX_DESKTOP_DISCRETE_PIXELS * 0.78 : MAX_DESKTOP_DISCRETE_PIXELS;
    const desiredMax =
      fpsLevel === 1 ? 1.0 : input.graphicsQuality === 'high' ? 1.25 : 1.05;
    const maxDpr = computePixelCappedDpr(
      platform.viewportWidth,
      platform.viewportHeight,
      Math.min(input.baseMaxDpr, desiredMax),
      pixelCap,
    );
    const minDpr = Math.min(0.95, maxDpr);
    return {
      minDpr,
      maxDpr,
      dprRange: [minDpr, maxDpr],
      antialias: fpsLevel === 0 && input.baseAntialias && input.graphicsQuality === 'high',
      enableShadows: fpsLevel === 0 && input.baseEnableShadows && input.graphicsQuality !== 'low',
      shadowMapSize: Math.min(1024, input.baseShadowMapSize),
      allowPostProcessing:
        fpsLevel === 0 && input.graphicsQuality === 'high' && input.thermalPresetId === 'high_quality',
      recommendedTargetFps: fpsLevel === 1 ? 45 : 60,
      isIntegratedDesktopGpu: false,
      isUltraBudgetMobile: false,
      enableIblEnvironment: true,
      enableProceduralPbrMaps: true,
      recommendedSceneQuality: fpsLevel === 1 ? 'medium' : input.graphicsQuality,
      powerPreference: 'high-performance',
      bypassSecondaryCanvas: false,
      pixelBudgetCap: Math.round(pixelCap),
      reasonTag: fpsLevel === 1 ? 'fps_emergency_downgrade' : 'desktop_discrete_balanced',
    };
  }

  // Mobile Android / iOS adaptive path
  const mobileCap = fpsLevel === 1 ? MAX_MOBILE_PIXELS * 0.8 : MAX_MOBILE_PIXELS;
  const mobileDesiredMax =
    fpsLevel === 1 ? 0.9 : input.graphicsQuality === 'high' ? 1.2 : 1.05;
  const maxDpr = computePixelCappedDpr(
    platform.viewportWidth,
    platform.viewportHeight,
    Math.min(input.baseMaxDpr, mobileDesiredMax),
    mobileCap,
  );
  const minDpr = Math.min(0.85, maxDpr);
  return {
    minDpr,
    maxDpr,
    dprRange: [minDpr, maxDpr],
    antialias: fpsLevel === 0 && input.baseAntialias && input.graphicsQuality === 'high',
    enableShadows: fpsLevel === 0 && input.baseEnableShadows && input.graphicsQuality === 'high',
    shadowMapSize: Math.min(512, input.baseShadowMapSize),
    allowPostProcessing: false,
    recommendedTargetFps: fpsLevel === 1 ? 30 : 45,
    isIntegratedDesktopGpu: false,
    isUltraBudgetMobile: false,
    enableIblEnvironment: fpsLevel === 0 && input.graphicsQuality !== 'low',
    enableProceduralPbrMaps: fpsLevel === 0 && input.graphicsQuality !== 'low',
    recommendedSceneQuality: fpsLevel === 1 ? 'low' : input.graphicsQuality === 'high' ? 'medium' : input.graphicsQuality,
    powerPreference: 'default',
    bypassSecondaryCanvas: fpsLevel >= 1,
    pixelBudgetCap: Math.round(mobileCap),
    reasonTag: fpsLevel === 1 ? 'fps_emergency_downgrade' : 'mobile_adaptive',
  };
}
