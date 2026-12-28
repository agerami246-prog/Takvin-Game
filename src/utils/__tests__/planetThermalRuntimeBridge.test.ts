import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  THERMAL_PRESETS,
  THERMAL_PROFILE_STORAGE_KEY,
  type ThermalPresetId,
} from '../thermalPerformanceEngine';
import {
  THERMAL_PROFILE_CHANGE_EVENT,
  applyThermalProfileToRenderer,
  collectDeviceThermalHints,
  resolveInitialThermalProfile,
} from '../planetThermalRuntimeBridge';

describe('planetThermalRuntimeBridge', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('THERMAL_PROFILE_CHANGE_EVENT', () => {
    it('exports the canonical event name', () => {
      expect(THERMAL_PROFILE_CHANGE_EVENT).toBe('takvin:thermal-profile-changed');
    });
  });

  describe('collectDeviceThermalHints', () => {
    it('returns safe defaults in headless/SSR environments without throwing', () => {
      vi.stubGlobal('window', undefined);
      vi.stubGlobal('navigator', undefined);

      const hints = collectDeviceThermalHints();
      expect(hints).toEqual({
        isMobileViewport: false,
        isCapacitorNative: false,
        devicePixelRatio: 1,
        hardwareConcurrency: 8,
        deviceMemoryGb: null,
      });
    });

    it('reads mobile viewport, Capacitor native flag, DPR, cores, and deviceMemory accurately', () => {
      vi.stubGlobal('window', {
        innerWidth: 390,
        devicePixelRatio: 3,
        Capacitor: {
          isNativePlatform: () => true,
        },
      });
      vi.stubGlobal('navigator', {
        hardwareConcurrency: 6,
        deviceMemory: 4,
      });

      expect(collectDeviceThermalHints()).toEqual({
        isMobileViewport: true,
        isCapacitorNative: true,
        devicePixelRatio: 3,
        hardwareConcurrency: 6,
        deviceMemoryGb: 4,
      });
    });

    it('treats desktop viewports (> 768px) and missing deviceMemory safely', () => {
      vi.stubGlobal('window', {
        innerWidth: 1440,
        devicePixelRatio: 2,
      });
      vi.stubGlobal('navigator', {
        hardwareConcurrency: 12,
      });

      expect(collectDeviceThermalHints()).toEqual({
        isMobileViewport: false,
        isCapacitorNative: false,
        devicePixelRatio: 2,
        hardwareConcurrency: 12,
        deviceMemoryGb: null,
      });
    });

    it('recovers safely when browser globals throw or contain non-finite numbers', () => {
      const hostileWindow = {};
      Object.defineProperty(hostileWindow, 'innerWidth', {
        get() {
          throw new Error('restricted');
        },
      });
      Object.defineProperty(hostileWindow, 'devicePixelRatio', {
        get() {
          return Number.NaN;
        },
      });
      Object.defineProperty(hostileWindow, 'Capacitor', {
        get() {
          throw new Error('bridge error');
        },
      });

      const hostileNavigator = {};
      Object.defineProperty(hostileNavigator, 'hardwareConcurrency', {
        get() {
          return -4;
        },
      });
      Object.defineProperty(hostileNavigator, 'deviceMemory', {
        get() {
          throw new Error('privacy blocked');
        },
      });

      vi.stubGlobal('window', hostileWindow);
      vi.stubGlobal('navigator', hostileNavigator);

      expect(collectDeviceThermalHints()).toEqual({
        isMobileViewport: false,
        isCapacitorNative: false,
        devicePixelRatio: 1,
        hardwareConcurrency: 8,
        deviceMemoryGb: null,
      });
    });
  });

  describe('resolveInitialThermalProfile', () => {
    it('prioritizes explicit overridePresetId over saved localStorage and device hints', () => {
      const localStorageMock = {
        getItem: vi.fn((key: string) =>
          key === THERMAL_PROFILE_STORAGE_KEY ? 'ultra_cool' : null,
        ),
        setItem: vi.fn(),
      };
      vi.stubGlobal('window', {
        innerWidth: 360,
        devicePixelRatio: 3,
        localStorage: localStorageMock,
      });
      vi.stubGlobal('navigator', {
        hardwareConcurrency: 2,
        deviceMemory: 2,
      });

      expect(resolveInitialThermalProfile('high_quality')).toBe(THERMAL_PRESETS.high_quality);
      expect(resolveInitialThermalProfile('balanced')).toBe(THERMAL_PRESETS.balanced);
    });

    it('uses saved localStorage preset when override is absent or invalid', () => {
      const localStorageMock = {
        getItem: vi.fn((key: string) =>
          key === THERMAL_PROFILE_STORAGE_KEY ? 'high_quality' : null,
        ),
        setItem: vi.fn(),
      };
      vi.stubGlobal('window', {
        innerWidth: 375,
        devicePixelRatio: 3,
        localStorage: localStorageMock,
      });
      vi.stubGlobal('navigator', {
        hardwareConcurrency: 4,
        deviceMemory: 4,
      });

      expect(resolveInitialThermalProfile()).toBe(THERMAL_PRESETS.high_quality);
      expect(resolveInitialThermalProfile(null)).toBe(THERMAL_PRESETS.high_quality);
      expect(resolveInitialThermalProfile('invalid_preset' as ThermalPresetId)).toBe(
        THERMAL_PRESETS.high_quality,
      );
    });

    it('falls back to device-recommended default when neither override nor saved preset exists', () => {
      const emptyStorage = {
        getItem: vi.fn(() => null),
        setItem: vi.fn(),
      };

      // Mobile / low-end device -> ultra_cool
      vi.stubGlobal('window', {
        innerWidth: 412,
        devicePixelRatio: 3,
        localStorage: emptyStorage,
      });
      vi.stubGlobal('navigator', {
        hardwareConcurrency: 8,
        deviceMemory: 8,
      });
      expect(resolveInitialThermalProfile()).toBe(THERMAL_PRESETS.ultra_cool);

      // Standard desktop -> balanced
      vi.stubGlobal('window', {
        innerWidth: 1440,
        devicePixelRatio: 2,
        localStorage: emptyStorage,
      });
      vi.stubGlobal('navigator', {
        hardwareConcurrency: 8,
        deviceMemory: 16,
      });
      expect(resolveInitialThermalProfile()).toBe(THERMAL_PRESETS.balanced);
    });
  });

  describe('applyThermalProfileToRenderer', () => {
    it('clamps high-DPI values and disables shadows and light castShadow in ultra_cool', () => {
      const setPixelRatio = vi.fn();
      const mapSizeSet = vi.fn();
      const disposeMap = vi.fn();

      const renderer = {
        setPixelRatio,
        shadowMap: {
          enabled: true,
          needsUpdate: false,
          autoUpdate: true,
        },
      };
      const light = {
        castShadow: true,
        shadow: {
          mapSize: {
            width: 2048,
            height: 2048,
            set: mapSizeSet,
          },
          map: {
            dispose: disposeMap,
          },
        },
      };

      const result = applyThermalProfileToRenderer(renderer, THERMAL_PRESETS.ultra_cool, 3, [
        light,
      ]);

      expect(result).toEqual({ effectiveDpr: 1.0, shadowsEnabled: false });
      expect(setPixelRatio).toHaveBeenCalledWith(1.0);
      expect(renderer.shadowMap.enabled).toBe(false);
      expect(renderer.shadowMap.autoUpdate).toBe(false);
      expect(light.castShadow).toBe(false);
      expect(mapSizeSet).toHaveBeenCalledWith(512, 512);
      expect(disposeMap).toHaveBeenCalledTimes(1);
      expect(light.shadow.map).toBeNull();
    });

    it('clamps DPR to 1.25 and configures 1024 shadowMapSize in balanced mode', () => {
      const setPixelRatio = vi.fn();
      const mapSizeSet = vi.fn();

      const renderer = {
        setPixelRatio,
        shadowMap: {
          enabled: false,
          needsUpdate: false,
        },
      };
      const light = {
        castShadow: false,
        shadow: {
          mapSize: {
            set: mapSizeSet,
          },
        },
      };

      const result = applyThermalProfileToRenderer(renderer, THERMAL_PRESETS.balanced, 3, [light]);

      expect(result).toEqual({ effectiveDpr: 1.25, shadowsEnabled: true });
      expect(setPixelRatio).toHaveBeenCalledWith(1.25);
      expect(renderer.shadowMap.enabled).toBe(true);
      expect(renderer.shadowMap.needsUpdate).toBe(true);
      expect(light.castShadow).toBe(true);
      expect(mapSizeSet).toHaveBeenCalledWith(1024, 1024);
    });

    it('clamps DPR to 1.5 and configures 2048 shadowMapSize in high_quality mode', () => {
      const setPixelRatio = vi.fn();
      const mapSizeSet = vi.fn();

      const renderer = {
        setPixelRatio,
        shadowMap: {
          enabled: false,
          needsUpdate: false,
        },
      };
      const light = {
        castShadow: false,
        shadow: {
          mapSize: {
            set: mapSizeSet,
          },
        },
      };

      const result = applyThermalProfileToRenderer(renderer, THERMAL_PRESETS.high_quality, 3, [
        light,
      ]);

      expect(result).toEqual({ effectiveDpr: 1.5, shadowsEnabled: true });
      expect(setPixelRatio).toHaveBeenCalledWith(1.5);
      expect(renderer.shadowMap.enabled).toBe(true);
      expect(renderer.shadowMap.needsUpdate).toBe(true);
      expect(light.castShadow).toBe(true);
      expect(mapSizeSet).toHaveBeenCalledWith(2048, 2048);
    });

    it('operates safely without throwing when optional shadowMap and light fields are absent', () => {
      const setPixelRatio = vi.fn();
      const minimalRenderer = { setPixelRatio };
      const lightWithoutShadow = { castShadow: true };
      const lightWithoutMapSize = { castShadow: false, shadow: {} };

      const result = applyThermalProfileToRenderer(
        minimalRenderer,
        THERMAL_PRESETS.balanced,
        2,
        [lightWithoutShadow, lightWithoutMapSize],
      );

      expect(result).toEqual({ effectiveDpr: 1.25, shadowsEnabled: true });
      expect(setPixelRatio).toHaveBeenCalledWith(1.25);
      expect(lightWithoutShadow.castShadow).toBe(true);
      expect(lightWithoutMapSize.castShadow).toBe(true);

      // Also works with no shadowLights argument at all
      expect(
        applyThermalProfileToRenderer(minimalRenderer, THERMAL_PRESETS.ultra_cool, 2),
      ).toEqual({ effectiveDpr: 1.0, shadowsEnabled: false });
    });
  });
});
