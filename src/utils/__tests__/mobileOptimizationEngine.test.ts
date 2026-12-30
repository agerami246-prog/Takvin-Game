import { describe, it, expect } from 'vitest';
import {
  createOptimizationPreset,
  evaluatePerformanceHealth,
  recommendTierForTelemetry,
  calculateSafeAgentCap,
  trimCachedRecords,
  type RuntimeTelemetrySnapshot,
} from '../mobileOptimizationEngine';

describe('mobileOptimizationEngine', () => {
  it('creates deterministic hardware presets for all 3 tiers', () => {
    const budget = createOptimizationPreset('budget_mobile');
    expect(budget).toEqual({
      tier: 'budget_mobile',
      targetFps: 30,
      maxAnimatedAgents: 30,
      lazyLoadPanels: true,
      reduceShadows: true,
      autoTrimLogs: true,
    });

    const midrange = createOptimizationPreset('midrange_mobile');
    expect(midrange).toEqual({
      tier: 'midrange_mobile',
      targetFps: 45,
      maxAnimatedAgents: 75,
      lazyLoadPanels: true,
      reduceShadows: false,
      autoTrimLogs: true,
    });

    const flagship = createOptimizationPreset('flagship_desktop');
    expect(flagship).toEqual({
      tier: 'flagship_desktop',
      targetFps: 60,
      maxAnimatedAgents: 160,
      lazyLoadPanels: false,
      reduceShadows: false,
      autoTrimLogs: false,
    });
  });

  it('evaluates healthy and stable performance with high score and Persian status', () => {
    const settings = createOptimizationPreset('midrange_mobile');
    const telemetry: RuntimeTelemetrySnapshot = {
      currentFps: 45,
      estimatedRamMb: 190,
      activeEntityCount: 40,
      mountedPanelCount: 2,
    };

    const report = evaluatePerformanceHealth(telemetry, settings);
    expect(report.fpsStable).toBe(true);
    expect(report.memoryPressure).toBe('low');
    expect(report.score).toBeGreaterThanOrEqual(90);
    expect(report.statusFa).toBe('پایدار و روان');
    expect(report.recommendationsFa.length).toBeGreaterThan(0);
  });

  it('detects high memory pressure and returns actionable Persian recommendations', () => {
    const settings = createOptimizationPreset('flagship_desktop');
    const telemetry: RuntimeTelemetrySnapshot = {
      currentFps: 58,
      estimatedRamMb: 510,
      activeEntityCount: 190,
      mountedPanelCount: 5,
    };

    const report = evaluatePerformanceHealth(telemetry, settings);
    expect(report.memoryPressure).toBe('high');
    expect(report.statusFa).toBe('فشار بالا');
    expect(report.recommendationsFa.some((r) => r.includes('رم'))).toBe(true);
  });

  it('detects unstable FPS when currentFps drops below 85% of targetFps', () => {
    const settings = createOptimizationPreset('flagship_desktop'); // target 60 -> 85% is 51
    const telemetry: RuntimeTelemetrySnapshot = {
      currentFps: 42,
      estimatedRamMb: 210,
      activeEntityCount: 80,
      mountedPanelCount: 1,
    };

    const report = evaluatePerformanceHealth(telemetry, settings);
    expect(report.fpsStable).toBe(false);
    expect(report.statusFa).toBe('نیاز به بهینه‌سازی');
    expect(report.recommendationsFa.some((r) => r.includes('نرخ فریم'))).toBe(true);
  });

  it('recommends appropriate device tier across budget, midrange, and flagship telemetry', () => {
    expect(
      recommendTierForTelemetry({
        currentFps: 24,
        estimatedRamMb: 320,
        activeEntityCount: 50,
        mountedPanelCount: 2,
      })
    ).toBe('budget_mobile');

    expect(
      recommendTierForTelemetry({
        currentFps: 58,
        estimatedRamMb: 480,
        activeEntityCount: 50,
        mountedPanelCount: 2,
      })
    ).toBe('budget_mobile');

    expect(
      recommendTierForTelemetry({
        currentFps: 44,
        estimatedRamMb: 240,
        activeEntityCount: 60,
        mountedPanelCount: 2,
      })
    ).toBe('midrange_mobile');

    expect(
      recommendTierForTelemetry({
        currentFps: 59,
        estimatedRamMb: 190,
        activeEntityCount: 100,
        mountedPanelCount: 2,
      })
    ).toBe('flagship_desktop');
  });

  it('scales down calculateSafeAgentCap under moderate (75%) and high (50%) memory pressure', () => {
    const settings = createOptimizationPreset('flagship_desktop'); // 160 agents
    expect(calculateSafeAgentCap(settings, 'low')).toBe(160);
    expect(calculateSafeAgentCap(settings, 'moderate')).toBe(120);
    expect(calculateSafeAgentCap(settings, 'high')).toBe(80);
  });

  it('clamps calculateSafeAgentCap to a minimum lower bound of 10', () => {
    const lowCapSettings = {
      ...createOptimizationPreset('budget_mobile'),
      maxAnimatedAgents: 12,
    };
    expect(calculateSafeAgentCap(lowCapSettings, 'high')).toBe(10);
  });

  it('trims cached records without mutating input array', () => {
    const original = ['log1', 'log2', 'log3', 'log4', 'log5'];
    const trimmed = trimCachedRecords(original, 3);

    expect(trimmed).toEqual(['log3', 'log4', 'log5']);
    expect(original).toHaveLength(5);
    expect(trimmed).not.toBe(original);
  });

  it('handles zero, negative, or non-finite maxItems in trimCachedRecords safely', () => {
    const sample = [1, 2, 3];
    expect(trimCachedRecords(sample, 0)).toEqual([]);
    expect(trimCachedRecords(sample, -5)).toEqual([]);
    expect(trimCachedRecords(sample, Number.NaN)).toEqual([]);
    expect(trimCachedRecords(sample, 10)).toEqual([1, 2, 3]);
  });

  it('guards against NaN, Infinity, and negative values in telemetry and settings', () => {
    const brokenSettings = {
      ...createOptimizationPreset('midrange_mobile'),
      maxAnimatedAgents: Number.NaN,
    };
    const brokenTelemetry: RuntimeTelemetrySnapshot = {
      currentFps: -20,
      estimatedRamMb: Number.POSITIVE_INFINITY,
      activeEntityCount: Number.NaN,
      mountedPanelCount: -4,
    };

    const report = evaluatePerformanceHealth(brokenTelemetry, brokenSettings);
    expect(Number.isFinite(report.score)).toBe(true);
    expect(report.score).toBeGreaterThanOrEqual(0);
    expect(report.score).toBeLessThanOrEqual(100);
    expect(calculateSafeAgentCap(brokenSettings, 'high')).toBeGreaterThanOrEqual(10);
  });
});
