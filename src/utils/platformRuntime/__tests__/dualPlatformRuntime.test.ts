import { describe, expect, it } from 'vitest';
import {
  computeDualPlatformRenderBudget,
  computePixelCappedDpr,
  createRuntimeFpsScalerState,
  isEditableEventTarget,
  isIntegratedOrConstrainedDesktopGpu,
  isUltraBudgetMobileHardware,
  MAX_ULTRA_BUDGET_MOBILE_PIXELS,
  MAX_DESKTOP_INTEGRATED_PIXELS,
  recordFrameDeltaInPlace,
  resetRuntimeFpsScalerInPlace,
  resolveDesktopShortcutAction,
  shouldBypassSecondaryWebGLCanvas,
  type RuntimePlatformProfile,
} from '../index';

const WINDOWS_TAURI_PLATFORM: RuntimePlatformProfile = {
  isTauriDesktop: true,
  isWindows: true,
  isWebView2: true,
  isDesktop: true,
  isMobile: false,
  hasTouch: false,
  viewportWidth: 1920,
  viewportHeight: 1080,
  devicePixelRatio: 1.5,
};

const DISCRETE_DESKTOP_PLATFORM: RuntimePlatformProfile = {
  isTauriDesktop: false,
  isWindows: true,
  isWebView2: false,
  isDesktop: true,
  isMobile: false,
  hasTouch: false,
  viewportWidth: 1920,
  viewportHeight: 1080,
  devicePixelRatio: 1.5,
};

const MOBILE_ANDROID_PLATFORM: RuntimePlatformProfile = {
  isTauriDesktop: false,
  isWindows: false,
  isWebView2: false,
  isDesktop: false,
  isMobile: true,
  hasTouch: true,
  viewportWidth: 390,
  viewportHeight: 844,
  devicePixelRatio: 3,
};

describe('Dual-Platform Performance & Desktop Controls Runtime', () => {
  it('classifies Intel/AMD integrated laptop GPUs as constrained while keeping discrete RTX/RX unrestricted', () => {
    expect(isIntegratedOrConstrainedDesktopGpu('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)')).toBe(true);
    expect(isIntegratedOrConstrainedDesktopGpu('Intel(R) Iris(R) Xe Graphics')).toBe(true);
    expect(isIntegratedOrConstrainedDesktopGpu('AMD Radeon(TM) Graphics')).toBe(true);
    expect(isIntegratedOrConstrainedDesktopGpu('NVIDIA GeForce MX250')).toBe(true);
    expect(isIntegratedOrConstrainedDesktopGpu('NVIDIA GeForce RTX 4060 Laptop GPU')).toBe(false);
    expect(isIntegratedOrConstrainedDesktopGpu('AMD Radeon RX 7800 XT')).toBe(false);
  });

  it('prevents 4K supersampling and disables heavy PostFX/2048 shadows on Windows Tauri integrated laptops', () => {
    const budget = computeDualPlatformRenderBudget({
      platform: WINDOWS_TAURI_PLATFORM,
      graphicsQuality: 'high',
      thermalPresetId: 'high_quality',
      webglRenderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)',
      isLowSafeMode: false,
      baseMinDpr: 1.25,
      baseMaxDpr: 1.75,
      baseShadowMapSize: 2048,
      baseEnableShadows: true,
      baseAntialias: true,
      runtimeFpsScaleLevel: 0,
    });

    expect(budget.minDpr).toBeLessThanOrEqual(0.85);
    expect(budget.maxDpr).toBeLessThanOrEqual(1.0);
    expect(budget.allowPostProcessing).toBe(false);
    expect(budget.enableShadows).toBe(false);
    expect(budget.shadowMapSize).toBeLessThanOrEqual(512);
    expect(budget.antialias).toBe(false);
    expect(budget.recommendedSceneQuality).toBe('low');
    expect(budget.enableIblEnvironment).toBe(false);
    expect(budget.enableProceduralPbrMaps).toBe(false);
    expect(budget.powerPreference).toBe('default');
    expect(budget.bypassSecondaryCanvas).toBe(true);
    expect(shouldBypassSecondaryWebGLCanvas(WINDOWS_TAURI_PLATFORM)).toBe(true);
    expect(budget.reasonTag).toBe('desktop_integrated_safe');

    const totalPixels =
      WINDOWS_TAURI_PLATFORM.viewportWidth *
      WINDOWS_TAURI_PLATFORM.viewportHeight *
      budget.maxDpr *
      budget.maxDpr;
    expect(totalPixels).toBeLessThanOrEqual(MAX_DESKTOP_INTEGRATED_PIXELS * 1.05);
  });

  it('caps DPR cleanly on both discrete 1080p desktops and high-DPI 3x mobile phones', () => {
    const discreteBudget = computeDualPlatformRenderBudget({
      platform: DISCRETE_DESKTOP_PLATFORM,
      graphicsQuality: 'high',
      thermalPresetId: 'high_quality',
      webglRenderer: 'NVIDIA GeForce RTX 4070',
      isLowSafeMode: false,
      baseMinDpr: 1.25,
      baseMaxDpr: 1.75,
      baseShadowMapSize: 2048,
      baseEnableShadows: true,
      baseAntialias: true,
      runtimeFpsScaleLevel: 0,
    });
    expect(discreteBudget.minDpr).toBeLessThanOrEqual(1.0);
    expect(discreteBudget.maxDpr).toBeLessThanOrEqual(1.25);
    expect(discreteBudget.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(discreteBudget.allowPostProcessing).toBe(true);

    const mobileBudget = computeDualPlatformRenderBudget({
      platform: MOBILE_ANDROID_PLATFORM,
      graphicsQuality: 'medium',
      thermalPresetId: 'balanced',
      webglRenderer: 'Adreno (TM) 640',
      isLowSafeMode: false,
      baseMinDpr: 1.1,
      baseMaxDpr: 1.5,
      baseShadowMapSize: 1024,
      baseEnableShadows: true,
      baseAntialias: true,
      runtimeFpsScaleLevel: 0,
    });
    expect(mobileBudget.maxDpr).toBeLessThanOrEqual(1.05);
    expect(mobileBudget.allowPostProcessing).toBe(false);
    expect(computePixelCappedDpr(1920, 1080, 2.0, MAX_DESKTOP_INTEGRATED_PIXELS)).toBeLessThanOrEqual(0.85);
  });

  it('steps down scaleLevel under sustained low FPS and recovers smoothly without heap churn', () => {
    const state = createRuntimeFpsScalerState();
    let changedTo1 = false;
    // Simulate ~18 FPS (55ms frames) for > 3 seconds
    for (let i = 0; i < 70; i += 1) {
      if (recordFrameDeltaInPlace(state, 55)) {
        changedTo1 = true;
        break;
      }
    }
    expect(changedTo1).toBe(true);
    expect(state.scaleLevel).toBe(1);
    expect(state.smoothedFps).toBeLessThan(26);

    // Ignore giant tab-switch spikes (> 500ms)
    expect(recordFrameDeltaInPlace(state, 4000)).toBe(false);

    // Simulate smooth 60 FPS (16.6ms) for > 7 seconds -> recover back to 0
    let recovered = false;
    for (let i = 0; i < 500; i += 1) {
      if (recordFrameDeltaInPlace(state, 16.6)) {
        recovered = true;
        break;
      }
    }
    expect(recovered).toBe(true);
    expect(state.scaleLevel).toBe(0);

    resetRuntimeFpsScalerInPlace(state);
    expect(state.sampleCount).toBe(0);
    expect(state.smoothedFps).toBe(60);
  });

  it('resolves Windows desktop keyboard shortcuts safely and ignores editable inputs', () => {
    expect(resolveDesktopShortcutAction({ code: 'KeyW', key: 'w' })?.type).toBe('camera_nudge');
    expect(resolveDesktopShortcutAction({ code: 'Space', key: ' ' })?.type).toBe('toggle_pause');
    expect(resolveDesktopShortcutAction({ code: 'Escape', key: 'Escape' })?.type).toBe('close_modal');
    expect(resolveDesktopShortcutAction({ code: 'F11', key: 'F11' })?.type).toBe('toggle_fullscreen');
    expect(resolveDesktopShortcutAction({ code: 'Digit3', key: '3' })).toEqual({
      type: 'fly_to_landmark',
      index: 2,
    });
    expect(resolveDesktopShortcutAction({ code: 'KeyW', key: 'w', ctrlKey: true })).toBeNull();
    expect(isEditableEventTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableEventTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(isEditableEventTarget({ tagName: 'CANVAS' } as unknown as EventTarget)).toBe(false);
  });

  it('enforces ultra-budget Nokia 6 (Adreno 505 / 3GB RAM) survival budget with IBL & PBR maps disabled', () => {
    expect(isUltraBudgetMobileHardware('Adreno (TM) 505', 3)).toBe(true);
    expect(isUltraBudgetMobileHardware('Mali-G31', 4)).toBe(true);
    expect(isUltraBudgetMobileHardware('Adreno (TM) 640', 6)).toBe(false);

    const budget = computeDualPlatformRenderBudget({
      platform: MOBILE_ANDROID_PLATFORM,
      graphicsQuality: 'medium',
      thermalPresetId: 'balanced',
      webglRenderer: 'Adreno (TM) 505',
      deviceMemoryGb: 3,
      isLowSafeMode: false,
      baseMinDpr: 1.0,
      baseMaxDpr: 1.5,
      baseShadowMapSize: 1024,
      baseEnableShadows: true,
      baseAntialias: true,
      runtimeFpsScaleLevel: 0,
    });

    expect(budget.isUltraBudgetMobile).toBe(true);
    expect(budget.reasonTag).toBe('ultra_budget_mobile');
    expect(budget.maxDpr).toBeLessThanOrEqual(0.78);
    expect(budget.enableShadows).toBe(false);
    expect(budget.allowPostProcessing).toBe(false);
    expect(budget.enableIblEnvironment).toBe(false);
    expect(budget.enableProceduralPbrMaps).toBe(false);
    expect(budget.pixelBudgetCap).toBeLessThanOrEqual(MAX_ULTRA_BUDGET_MOBILE_PIXELS);
  });
});
