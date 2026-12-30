import { describe, expect, it } from 'vitest';
import { getGraphicsProfile } from '../graphicsProfile';
import {
  MAX_DESKTOP_INTEGRATED_PIXELS,
  MAX_MOBILE_PIXELS,
  MAX_ULTRA_BUDGET_MOBILE_PIXELS,
  computeDualPlatformRenderBudget,
  shouldBypassSecondaryWebGLCanvas,
} from '../platformRuntime/dualPlatformPerformanceEngine';
import {
  STORYTELLER_MIN_RELIEF_TICKS,
  createDirectorDecisionOut,
  createStorytellerRuntimeBuffer,
  evaluateDirectorDecisionInto,
} from '../takvinAi/emergentStorytellerEngine';

describe('20-Phase Anti-Freeze & Dual-Platform Performance Audit', () => {
  it('enforces tightened laptop WebView2 & ultra-budget mobile pixel fillrate caps', () => {
    expect(MAX_DESKTOP_INTEGRATED_PIXELS).toBeLessThanOrEqual(560_000);
    expect(MAX_ULTRA_BUDGET_MOBILE_PIXELS).toBeLessThanOrEqual(310_000);
    expect(MAX_MOBILE_PIXELS).toBeLessThanOrEqual(760_000);

    const laptopBudget = computeDualPlatformRenderBudget({
      platform: {
        isTauriDesktop: true,
        isWindows: true,
        isWebView2: true,
        isDesktop: true,
        isMobile: false,
        hasTouch: false,
        viewportWidth: 1366,
        viewportHeight: 768,
        devicePixelRatio: 1.5,
      },
      graphicsQuality: 'high',
      thermalPresetId: 'balanced',
      webglRenderer: 'ANGLE (Intel(R) UHD Graphics 620)',
      isLowSafeMode: false,
      baseMinDpr: 1,
      baseMaxDpr: 1.5,
      baseShadowMapSize: 2048,
      baseEnableShadows: true,
      baseAntialias: true,
    });
    expect(laptopBudget.enableShadows).toBe(false);
    expect(laptopBudget.allowPostProcessing).toBe(false);
    expect(laptopBudget.antialias).toBe(false);
    expect(laptopBudget.bypassSecondaryCanvas).toBe(true);
    expect(laptopBudget.pixelBudgetCap).toBeLessThanOrEqual(560_000);
    expect(laptopBudget.recommendedTargetFps).toBeLessThanOrEqual(30);
  });

  it('enforces survival caps on budget Android phones (3GB RAM / Adreno 505)', () => {
    const budget = computeDualPlatformRenderBudget({
      platform: {
        isTauriDesktop: false,
        isWindows: false,
        isWebView2: false,
        isDesktop: false,
        isMobile: true,
        hasTouch: true,
        viewportWidth: 360,
        viewportHeight: 800,
        devicePixelRatio: 2,
      },
      graphicsQuality: 'medium',
      thermalPresetId: 'balanced',
      webglRenderer: 'Adreno (TM) 505',
      deviceMemoryGb: 3,
      isLowSafeMode: false,
      baseMinDpr: 1,
      baseMaxDpr: 2,
      baseShadowMapSize: 1024,
      baseEnableShadows: true,
      baseAntialias: false,
    });
    expect(budget.isUltraBudgetMobile).toBe(true);
    expect(budget.pixelBudgetCap).toBeLessThanOrEqual(310_000);
    expect(budget.enableShadows).toBe(false);
    expect(budget.allowPostProcessing).toBe(false);
    expect(budget.recommendedTargetFps).toBe(30);
    expect(
      shouldBypassSecondaryWebGLCanvas(
        {
          isTauriDesktop: false,
          isWindows: false,
          isWebView2: false,
          isDesktop: false,
          isMobile: true,
          hasTouch: true,
          viewportWidth: 360,
          viewportHeight: 800,
          devicePixelRatio: 2,
        },
        'Adreno (TM) 505',
        3,
      ),
    ).toBe(true);
  });

  it('caps terrain mesh segments & weather particles across all quality tiers', () => {
    const low = getGraphicsProfile('low');
    const med = getGraphicsProfile('medium');
    const high = getGraphicsProfile('high');

    expect(low.terrainSegments).toBeLessThanOrEqual(48);
    expect(med.terrainSegments).toBeLessThanOrEqual(88);
    expect(high.terrainSegments).toBeLessThanOrEqual(144);
    expect(low.maxWeatherParticles).toBeLessThanOrEqual(240);
    expect(med.maxWeatherParticles).toBeLessThanOrEqual(600);
    expect(high.maxWeatherParticles).toBeLessThanOrEqual(1400);
  });

  it('verifies unified narrative director stays well under 0.05ms per tick across 2,000 ticks', () => {
    const buf = createStorytellerRuntimeBuffer();
    const out = createDirectorDecisionOut();
    buf.ticksSinceLastCrisis = STORYTELLER_MIN_RELIEF_TICKS;

    const start = performance.now();
    for (let i = 0; i < 2000; i += 1) {
      evaluateDirectorDecisionInto(
        buf,
        {
          mainHouseLevel: (i % 5) + 1,
          cityHealth: 0.6,
          economyHealth: 0.65,
          resourceRatio: 0.7,
          ecosystemDanger: 0.25,
          combatIntensity: 0.3,
          dungeonPressure: 0.2,
          nesyanPresence: 0.2,
          crisesInLast24h: i % 4,
          activeCrisis: false,
          mainStoryBeatActive: false,
        },
        out,
      );
    }
    const avgMs = (performance.now() - start) / 2000;
    expect(avgMs).toBeLessThan(0.05);
  });
});
