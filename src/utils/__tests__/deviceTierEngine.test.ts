import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  classifyDeviceTier,
  collectDeviceHardwareSnapshot,
  isLowEndOrSoftwareWebGLRenderer,
  probeWebGLRendererInfo,
  resetWebGLRendererProbeCacheForTests,
  resolveAutoLiteCanvasConfig,
  resolveLivingWorldLayerBudget,
  resolveStartupAutoLitePreferences,
  stepDownQualityOnContextLost,
} from '../deviceTierEngine';

describe('deviceTierEngine', () => {
  afterEach(() => {
    resetWebGLRendererProbeCacheForTests();
    vi.unstubAllGlobals();
  });

  describe('isLowEndOrSoftwareWebGLRenderer', () => {
    it('flags software rasterizers and constrained mobile GPUs as low-end', () => {
      expect(isLowEndOrSoftwareWebGLRenderer('Google SwiftShader')).toBe(true);
      expect(isLowEndOrSoftwareWebGLRenderer('llvmpipe (LLVM 15.0.7, 256 bits)')).toBe(true);
      expect(isLowEndOrSoftwareWebGLRenderer('ARM Mali-G52 MC2')).toBe(true);
      expect(isLowEndOrSoftwareWebGLRenderer('ARM Mali-T830')).toBe(true);
      expect(isLowEndOrSoftwareWebGLRenderer('Qualcomm Adreno (TM) 505')).toBe(true);
      expect(isLowEndOrSoftwareWebGLRenderer('Qualcomm Adreno (TM) 610')).toBe(true);
      expect(isLowEndOrSoftwareWebGLRenderer('Imagination Technologies PowerVR Rogue GE8320')).toBe(
        true,
      );
    });

    it('does not flag mid/high GPUs or empty/null inputs as low-end', () => {
      expect(isLowEndOrSoftwareWebGLRenderer('ARM Mali-G78')).toBe(false);
      expect(isLowEndOrSoftwareWebGLRenderer('Qualcomm Adreno (TM) 740')).toBe(false);
      expect(isLowEndOrSoftwareWebGLRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070)')).toBe(
        false,
      );
      expect(isLowEndOrSoftwareWebGLRenderer(null)).toBe(false);
      expect(isLowEndOrSoftwareWebGLRenderer('')).toBe(false);
    });
  });

  describe('classifyDeviceTier', () => {
    it('classifies devices with <= 4 GB RAM as low and enables Auto Lite mode', () => {
      const result = classifyDeviceTier({
        deviceMemoryGb: 4,
        hardwareConcurrency: 8,
        viewportWidth: 412,
        isMobileDevice: true,
        webglRenderer: 'Qualcomm Adreno (TM) 650',
      });

      expect(result.tier).toBe('low');
      expect(result.isAutoLiteMode).toBe(true);
      expect(result.recommendedGraphicsQuality).toBe('low');
      expect(result.recommendedThermalPreset).toBe('ultra_cool');
      expect(result.reasons).toContain('low_memory_gb');
    });

    it('classifies devices with <= 4 CPU cores as low', () => {
      const result = classifyDeviceTier({
        deviceMemoryGb: 8,
        hardwareConcurrency: 4,
        viewportWidth: 1280,
        isMobileDevice: false,
      });

      expect(result.tier).toBe('low');
      expect(result.isAutoLiteMode).toBe(true);
      expect(result.reasons).toContain('low_cpu_cores');
    });

    it('locks mobile devices with unknown RAM into low (Auto Lite) by default', () => {
      const result = classifyDeviceTier({
        deviceMemoryGb: null,
        hardwareConcurrency: 8,
        viewportWidth: 390,
        isMobileViewport: true,
        isMobileDevice: true,
        webglRenderer: 'Qualcomm Adreno (TM) 642L',
      });

      expect(result.tier).toBe('low');
      expect(result.isAutoLiteMode).toBe(true);
      expect(result.recommendedGraphicsQuality).toBe('low');
      expect(result.recommendedThermalPreset).toBe('ultra_cool');
      expect(result.reasons).toContain('mobile_unknown_memory');
    });

    it('classifies weak/software WebGL renderers as low even with higher RAM and desktop width', () => {
      const result = classifyDeviceTier({
        deviceMemoryGb: 8,
        hardwareConcurrency: 8,
        viewportWidth: 1440,
        isMobileDevice: false,
        webglRenderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))',
      });

      expect(result.tier).toBe('low');
      expect(result.isAutoLiteMode).toBe(true);
      expect(result.reasons).toContain('low_end_or_software_gpu');
    });

    it('classifies powerful mobile phones (> 4 GB RAM, > 4 cores, solid GPU) as medium', () => {
      const result = classifyDeviceTier({
        deviceMemoryGb: 8,
        hardwareConcurrency: 8,
        viewportWidth: 412,
        isMobileViewport: true,
        isMobileDevice: true,
        webglRenderer: 'Qualcomm Adreno (TM) 740',
      });

      expect(result.tier).toBe('medium');
      expect(result.isAutoLiteMode).toBe(false);
      expect(result.recommendedGraphicsQuality).toBe('medium');
      expect(result.recommendedThermalPreset).toBe('balanced');
    });

    it('classifies capable desktops as high', () => {
      const result = classifyDeviceTier({
        deviceMemoryGb: 8,
        hardwareConcurrency: 12,
        viewportWidth: 1920,
        isMobileViewport: false,
        isMobileDevice: false,
        webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)',
      });

      expect(result.tier).toBe('high');
      expect(result.isAutoLiteMode).toBe(false);
      expect(result.recommendedGraphicsQuality).toBe('high');
      expect(result.recommendedThermalPreset).toBe('balanced');
    });

    it('handles non-finite or negative telemetry safely without NaN propagation', () => {
      const result = classifyDeviceTier({
        deviceMemoryGb: Number.NaN,
        hardwareConcurrency: -4,
        viewportWidth: Number.POSITIVE_INFINITY,
        isMobileDevice: true,
      });

      expect(result.tier).toBe('low');
      expect(result.isAutoLiteMode).toBe(true);
      expect(result.reasons).toContain('mobile_unknown_memory');
    });
  });

  describe('collectDeviceHardwareSnapshot & WebGL probe', () => {
    it('returns safe SSR defaults when browser globals are undefined', () => {
      vi.stubGlobal('window', undefined);
      vi.stubGlobal('navigator', undefined);
      vi.stubGlobal('document', undefined);

      const snapshot = collectDeviceHardwareSnapshot();
      expect(snapshot.deviceMemoryGb).toBeNull();
      expect(snapshot.hardwareConcurrency).toBeNull();
      expect(snapshot.viewportWidth).toBeNull();
      expect(snapshot.isMobileDevice).toBe(false);
      expect(snapshot.webglRenderer).toBeNull();
      expect(probeWebGLRendererInfo()).toBeNull();
    });

    it('detects Nokia-class constrained Android device via browser globals and WebGL renderer', () => {
      const loseContext = vi.fn();
      const mockGl = {
        RENDERER: 0x1f01,
        getExtension: vi.fn((name: string) => {
          if (name === 'WEBGL_debug_renderer_info') {
            return { UNMASKED_RENDERER_WEBGL: 0x9246 };
          }
          if (name === 'WEBGL_lose_context') {
            return { loseContext };
          }
          return null;
        }),
        getParameter: vi.fn((param: number) =>
          param === 0x9246 ? 'PowerVR Rogue GE8320' : 'WebKit WebGL',
        ),
      };

      vi.stubGlobal('window', {
        innerWidth: 360,
        devicePixelRatio: 2.5,
        matchMedia: vi.fn(() => ({ matches: true })),
      });
      vi.stubGlobal('navigator', {
        deviceMemory: 3,
        hardwareConcurrency: 4,
        maxTouchPoints: 5,
      });
      vi.stubGlobal('document', {
        createElement: vi.fn(() => ({
          getContext: vi.fn(() => mockGl),
        })),
      });

      const snapshot = collectDeviceHardwareSnapshot();
      expect(snapshot.deviceMemoryGb).toBe(3);
      expect(snapshot.hardwareConcurrency).toBe(4);
      expect(snapshot.isMobileDevice).toBe(true);
      expect(snapshot.webglRenderer).toBe('PowerVR Rogue GE8320');
      expect(snapshot.isLowEndOrSoftwareGpu).toBe(true);
      expect(loseContext).toHaveBeenCalledTimes(1);

      const classification = classifyDeviceTier(snapshot);
      expect(classification.tier).toBe('low');
      expect(classification.isAutoLiteMode).toBe(true);
    });
  });

  describe('resolveAutoLiteCanvasConfig', () => {
    it('enforces maxDpr = 1, antialias = false, powerPreference = default, shadows = false, and no post-FX in low mode', () => {
      const cfg = resolveAutoLiteCanvasConfig('low', 'high_quality');

      expect(cfg.tier).toBe('low');
      expect(cfg.isLowSafeMode).toBe(true);
      expect(cfg.maxDpr).toBe(1);
      expect(cfg.dprRange).toEqual([0.75, 1]);
      expect(cfg.antialias).toBe(false);
      expect(cfg.powerPreference).toBe('default');
      expect(cfg.enableShadows).toBe(false);
      expect(cfg.enablePostProcessing).toBe(false);
      expect(cfg.enableHeavyAtmosphereShader).toBe(false);
    });

    it('caps dpr at 1.25 and disables antialias in medium mode', () => {
      const cfg = resolveAutoLiteCanvasConfig('medium', 'balanced');

      expect(cfg.tier).toBe('medium');
      expect(cfg.maxDpr).toBe(1.25);
      expect(cfg.dprRange).toEqual([0.75, 1.25]);
      expect(cfg.antialias).toBe(false);
      expect(cfg.enableShadows).toBe(true);
      expect(cfg.shadowMapSize).toBeLessThanOrEqual(1024);
    });

    it('allows full quality settings only on high + high_quality', () => {
      const cfg = resolveAutoLiteCanvasConfig('high', 'high_quality');

      expect(cfg.tier).toBe('high');
      expect(cfg.maxDpr).toBe(1.5);
      expect(cfg.antialias).toBe(true);
      expect(cfg.enableShadows).toBe(true);
      expect(cfg.enablePostProcessing).toBe(true);
      expect(cfg.enableHeavyAtmosphereShader).toBe(true);
    });
  });

  describe('resolveLivingWorldLayerBudget', () => {
    it('cuts terrain, weather, cloud, wildlife, waterfall, and underwater budgets by >= 50% in low mode vs high mode', () => {
      const lowBudget = resolveLivingWorldLayerBudget('low', 'ultra_cool');
      const mediumBudget = resolveLivingWorldLayerBudget('medium', 'balanced');
      const highBudget = resolveLivingWorldLayerBudget('high', 'high_quality');

      expect(lowBudget.isLowSafeMode).toBe(true);
      expect(lowBudget.enableShadows).toBe(false);
      expect(lowBudget.enableTerrainBumpTexture).toBe(false);
      expect(lowBudget.enableSatelliteUnderwaterDomes).toBe(false);
      expect(lowBudget.enablePointLights).toBe(false);
      expect(lowBudget.enableSelectiveGlowOverlays).toBe(false);

      expect(lowBudget.terrainSegments).toBe(64);
      expect(lowBudget.terrainLowPolyCapSegments).toBe(64);
      expect(lowBudget.terrainSegments).toBeLessThanOrEqual(highBudget.terrainSegments * 0.5);
      expect(lowBudget.terrainScatterLoopCount).toBeLessThanOrEqual(
        highBudget.terrainScatterLoopCount * 0.5,
      );
      expect(lowBudget.terrainScatterBudgetScale).toBeLessThanOrEqual(0.5);

      expect(lowBudget.maxCloudInstances).toBeLessThanOrEqual(highBudget.maxCloudInstances * 0.5);
      expect(lowBudget.maxWeatherParticles).toBeLessThanOrEqual(
        highBudget.maxWeatherParticles * 0.5,
      );
      expect(lowBudget.maxCaravanseraiHubs).toBeLessThanOrEqual(
        highBudget.maxCaravanseraiHubs * 0.5,
      );
      expect(lowBudget.maxCitizensPerHub).toBeLessThanOrEqual(highBudget.maxCitizensPerHub * 0.5);
      expect(lowBudget.maxOceanShips).toBeLessThanOrEqual(highBudget.maxOceanShips * 0.5);
      expect(lowBudget.maxUnderwaterHubs).toBeLessThanOrEqual(highBudget.maxUnderwaterHubs * 0.5);
      expect(lowBudget.maxCoralsPerHub).toBeLessThanOrEqual(highBudget.maxCoralsPerHub * 0.5);
      expect(lowBudget.maxUnderwaterBubbles).toBeLessThanOrEqual(
        highBudget.maxUnderwaterBubbles * 0.5,
      );
      expect(lowBudget.maxMarineAgentsPerHub).toBeLessThanOrEqual(
        highBudget.maxMarineAgentsPerHub * 0.5,
      );
      expect(lowBudget.maxWildlifeCreatures).toBeLessThanOrEqual(
        highBudget.maxWildlifeCreatures * 0.5,
      );
      expect(lowBudget.maxWildlifeHerds).toBeLessThanOrEqual(highBudget.maxWildlifeHerds * 0.5);
      expect(lowBudget.maxTerraformingWaterfallSpouts).toBeLessThanOrEqual(
        highBudget.maxTerraformingWaterfallSpouts * 0.5,
      );
      expect(lowBudget.maxTerraformingAtmosphereParticles).toBeLessThanOrEqual(
        highBudget.maxTerraformingAtmosphereParticles * 0.5,
      );
      expect(lowBudget.maxNightFireflies).toBeLessThanOrEqual(highBudget.maxNightFireflies * 0.5);

      // Medium sits cleanly between low and high
      expect(mediumBudget.terrainSegments).toBeGreaterThan(lowBudget.terrainSegments);
      expect(mediumBudget.terrainSegments).toBeLessThan(highBudget.terrainSegments);
    });
  });

  describe('resolveStartupAutoLitePreferences', () => {
    it('locks low-tier or unknown-RAM mobile startup into low + ultra_cool unless user manually overrode it', () => {
      const startup = resolveStartupAutoLitePreferences({
        storedGraphicsQuality: null,
        storedThermalPreset: null,
        snapshot: {
          deviceMemoryGb: null,
          hardwareConcurrency: 8,
          isMobileDevice: true,
          isMobileViewport: true,
        },
      });

      expect(startup.graphicsQuality).toBe('low');
      expect(startup.thermalPresetId).toBe('ultra_cool');
      expect(startup.isAutoLockedLite).toBe(true);
      expect(startup.hasManualGraphicsOverride).toBe(false);
    });

    it('respects manual user overrides saved in settings', () => {
      const startup = resolveStartupAutoLitePreferences({
        storedGraphicsQuality: 'medium',
        storedThermalPreset: 'balanced',
        snapshot: {
          deviceMemoryGb: 4,
          hardwareConcurrency: 4,
          isMobileDevice: true,
        },
      });

      expect(startup.graphicsQuality).toBe('medium');
      expect(startup.thermalPresetId).toBe('balanced');
      expect(startup.isAutoLockedLite).toBe(false);
      expect(startup.hasManualGraphicsOverride).toBe(true);
      expect(startup.hasManualThermalOverride).toBe(true);
    });
  });

  describe('stepDownQualityOnContextLost', () => {
    it('steps quality down one tier and returns polite Persian RTL recovery messages', () => {
      const fromHigh = stepDownQualityOnContextLost('high', 'high_quality');
      expect(fromHigh.nextGraphicsQuality).toBe('medium');
      expect(fromHigh.nextThermalPreset).toBe('balanced');
      expect(fromHigh.didDowngrade).toBe(true);
      expect(fromHigh.noticeMessageFa.length).toBeGreaterThan(10);
      expect(fromHigh.restoredMessageFa.length).toBeGreaterThan(10);

      const fromMedium = stepDownQualityOnContextLost('medium', 'balanced');
      expect(fromMedium.nextGraphicsQuality).toBe('low');
      expect(fromMedium.nextThermalPreset).toBe('ultra_cool');
      expect(fromMedium.didDowngrade).toBe(true);

      const fromLow = stepDownQualityOnContextLost('low', 'ultra_cool');
      expect(fromLow.nextGraphicsQuality).toBe('low');
      expect(fromLow.nextThermalPreset).toBe('ultra_cool');
      expect(fromLow.didDowngrade).toBe(false);
    });
  });
});
