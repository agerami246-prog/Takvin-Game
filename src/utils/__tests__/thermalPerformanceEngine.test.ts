import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  THERMAL_PRESETS,
  THERMAL_PROFILE_STORAGE_KEY,
  getThermalProfile,
  loadSavedThermalPreset,
  recommendDefaultThermalPreset,
  resolveActiveTargetFps,
  resolveEffectiveDpr,
  saveThermalPreset,
  type DeviceThermalHints,
  type ThermalProfileConfig,
} from '../thermalPerformanceEngine';

describe('thermalPerformanceEngine', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('THERMAL_PRESETS', () => {
    it('defines expected deterministic thermal presets with Persian labels', () => {
      expect(THERMAL_PROFILE_STORAGE_KEY).toBe('takvin_thermal_profile_v1');

      expect(THERMAL_PRESETS.ultra_cool).toEqual({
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
      });

      expect(THERMAL_PRESETS.balanced).toEqual({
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
      });

      expect(THERMAL_PRESETS.high_quality).toEqual({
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
      });
    });
  });

  describe('recommendDefaultThermalPreset', () => {
    const standardDesktopHints: DeviceThermalHints = {
      isMobileViewport: false,
      isCapacitorNative: false,
      devicePixelRatio: 2,
      hardwareConcurrency: 8,
      deviceMemoryGb: 16,
    };

    it('chooses balanced for standard desktops and laptops (never high_quality by default)', () => {
      expect(recommendDefaultThermalPreset(standardDesktopHints)).toBe('balanced');
      expect(
        recommendDefaultThermalPreset({
          isMobileViewport: false,
          isCapacitorNative: false,
          devicePixelRatio: 3,
          hardwareConcurrency: 16,
          deviceMemoryGb: 32,
        }),
      ).toBe('balanced');
    });

    it('chooses balanced for desktop when deviceMemoryGb is unavailable (null)', () => {
      expect(
        recommendDefaultThermalPreset({
          ...standardDesktopHints,
          deviceMemoryGb: null,
        }),
      ).toBe('balanced');
    });

    it('chooses ultra_cool for mobile viewports even with high core count and RAM', () => {
      expect(
        recommendDefaultThermalPreset({
          ...standardDesktopHints,
          isMobileViewport: true,
        }),
      ).toBe('ultra_cool');
    });

    it('chooses ultra_cool for Capacitor native environments', () => {
      expect(
        recommendDefaultThermalPreset({
          ...standardDesktopHints,
          isCapacitorNative: true,
        }),
      ).toBe('ultra_cool');
    });

    it('chooses ultra_cool for low-core devices (<= 4 cores)', () => {
      expect(
        recommendDefaultThermalPreset({
          ...standardDesktopHints,
          hardwareConcurrency: 4,
        }),
      ).toBe('ultra_cool');

      expect(
        recommendDefaultThermalPreset({
          ...standardDesktopHints,
          hardwareConcurrency: 2,
        }),
      ).toBe('ultra_cool');
    });

    it('chooses ultra_cool for low-RAM devices (<= 4 GB)', () => {
      expect(
        recommendDefaultThermalPreset({
          ...standardDesktopHints,
          deviceMemoryGb: 4,
        }),
      ).toBe('ultra_cool');

      expect(
        recommendDefaultThermalPreset({
          ...standardDesktopHints,
          deviceMemoryGb: 2,
        }),
      ).toBe('ultra_cool');
    });

    it('handles non-finite hardware hints safely without crashing', () => {
      expect(
        recommendDefaultThermalPreset({
          isMobileViewport: false,
          isCapacitorNative: false,
          devicePixelRatio: Number.NaN,
          hardwareConcurrency: Number.NaN,
          deviceMemoryGb: Number.POSITIVE_INFINITY,
        }),
      ).toBe('balanced');
    });
  });

  describe('resolveEffectiveDpr', () => {
    it('clamps high-DPI mobile and Retina displays strictly to profile.maxDpr', () => {
      expect(resolveEffectiveDpr(3, THERMAL_PRESETS.ultra_cool)).toBe(1.0);
      expect(resolveEffectiveDpr(2, THERMAL_PRESETS.ultra_cool)).toBe(1.0);
      expect(resolveEffectiveDpr(3, THERMAL_PRESETS.balanced)).toBe(1.25);
      expect(resolveEffectiveDpr(2, THERMAL_PRESETS.balanced)).toBe(1.25);
      expect(resolveEffectiveDpr(3, THERMAL_PRESETS.high_quality)).toBe(1.5);
      expect(resolveEffectiveDpr(2, THERMAL_PRESETS.high_quality)).toBe(1.5);
    });

    it('preserves values within [0.75, profile.maxDpr] and clamps sub-minimum values to 0.75', () => {
      expect(resolveEffectiveDpr(1.1, THERMAL_PRESETS.balanced)).toBe(1.1);
      expect(resolveEffectiveDpr(0.85, THERMAL_PRESETS.ultra_cool)).toBe(0.85);
      expect(resolveEffectiveDpr(0.5, THERMAL_PRESETS.ultra_cool)).toBe(0.75);
      expect(resolveEffectiveDpr(0.2, THERMAL_PRESETS.high_quality)).toBe(0.75);
    });

    it('sanitizes NaN, Infinity, -Infinity, 0, and negative values safely to 1 before clamping', () => {
      const invalidInputs = [
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        0,
        -1,
        -3.5,
      ];

      for (const raw of invalidInputs) {
        expect(resolveEffectiveDpr(raw, THERMAL_PRESETS.ultra_cool)).toBe(1.0);
        expect(resolveEffectiveDpr(raw, THERMAL_PRESETS.balanced)).toBe(1.0);
        expect(resolveEffectiveDpr(raw, THERMAL_PRESETS.high_quality)).toBe(1.0);
      }
    });

    it('clamps safely even if a custom profile has non-finite or below-minimum maxDpr', () => {
      const lowMaxProfile: ThermalProfileConfig = {
        ...THERMAL_PRESETS.ultra_cool,
        maxDpr: 0.5,
      };
      expect(resolveEffectiveDpr(2, lowMaxProfile)).toBe(0.75);

      const badMaxProfile: ThermalProfileConfig = {
        ...THERMAL_PRESETS.ultra_cool,
        maxDpr: Number.NaN,
      };
      expect(resolveEffectiveDpr(2, badMaxProfile)).toBe(1.25);
    });
  });

  describe('resolveActiveTargetFps', () => {
    it('returns 0 whenever the document tab is hidden regardless of modal or interaction state', () => {
      expect(
        resolveActiveTargetFps(THERMAL_PRESETS.high_quality, {
          isDocumentHidden: true,
          isModalOverlayOpen: false,
          isUserInteracting: true,
        }),
      ).toBe(0);

      expect(
        resolveActiveTargetFps(THERMAL_PRESETS.balanced, {
          isDocumentHidden: true,
          isModalOverlayOpen: true,
          isUserInteracting: false,
        }),
      ).toBe(0);
    });

    it('drops to menuIdleFps when a modal/menu overlay is open and user is not interacting', () => {
      expect(
        resolveActiveTargetFps(THERMAL_PRESETS.ultra_cool, {
          isDocumentHidden: false,
          isModalOverlayOpen: true,
          isUserInteracting: false,
        }),
      ).toBe(10);

      expect(
        resolveActiveTargetFps(THERMAL_PRESETS.balanced, {
          isDocumentHidden: false,
          isModalOverlayOpen: true,
          isUserInteracting: false,
        }),
      ).toBe(15);

      expect(
        resolveActiveTargetFps(THERMAL_PRESETS.high_quality, {
          isDocumentHidden: false,
          isModalOverlayOpen: true,
          isUserInteracting: false,
        }),
      ).toBe(20);
    });

    it('restores targetFps during active play and active user interaction', () => {
      expect(
        resolveActiveTargetFps(THERMAL_PRESETS.ultra_cool, {
          isDocumentHidden: false,
          isModalOverlayOpen: false,
          isUserInteracting: false,
        }),
      ).toBe(30);

      expect(
        resolveActiveTargetFps(THERMAL_PRESETS.balanced, {
          isDocumentHidden: false,
          isModalOverlayOpen: true,
          isUserInteracting: true,
        }),
      ).toBe(45);

      expect(
        resolveActiveTargetFps(THERMAL_PRESETS.high_quality, {
          isDocumentHidden: false,
          isModalOverlayOpen: false,
          isUserInteracting: true,
        }),
      ).toBe(60);
    });
  });

  describe('getThermalProfile', () => {
    it('returns exact preset profiles for valid preset IDs', () => {
      expect(getThermalProfile('ultra_cool')).toBe(THERMAL_PRESETS.ultra_cool);
      expect(getThermalProfile('balanced')).toBe(THERMAL_PRESETS.balanced);
      expect(getThermalProfile('high_quality')).toBe(THERMAL_PRESETS.high_quality);
    });

    it('falls back safely to balanced for null, undefined, unknown, or prototype keys', () => {
      expect(getThermalProfile(null)).toBe(THERMAL_PRESETS.balanced);
      expect(getThermalProfile(undefined)).toBe(THERMAL_PRESETS.balanced);
      expect(getThermalProfile('')).toBe(THERMAL_PRESETS.balanced);
      expect(getThermalProfile('ultra_extreme')).toBe(THERMAL_PRESETS.balanced);
      expect(getThermalProfile('toString')).toBe(THERMAL_PRESETS.balanced);
      expect(getThermalProfile('__proto__')).toBe(THERMAL_PRESETS.balanced);
    });
  });

  describe('loadSavedThermalPreset & saveThermalPreset', () => {
    it('saves and loads valid thermal presets via localStorage', () => {
      const store = new Map<string, string>();
      const localStorageMock = {
        getItem: vi.fn((key: string) => store.get(key) ?? null),
        setItem: vi.fn((key: string, value: string) => {
          store.set(key, value);
        }),
      };

      vi.stubGlobal('window', { localStorage: localStorageMock });

      expect(loadSavedThermalPreset()).toBeNull();
      expect(saveThermalPreset('ultra_cool')).toBe(true);
      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        THERMAL_PROFILE_STORAGE_KEY,
        'ultra_cool',
      );
      expect(loadSavedThermalPreset()).toBe('ultra_cool');

      expect(saveThermalPreset('high_quality')).toBe(true);
      expect(loadSavedThermalPreset()).toBe('high_quality');
    });

    it('returns null when stored value is invalid or corrupted', () => {
      const localStorageMock = {
        getItem: vi.fn(() => 'corrupted_preset_value'),
        setItem: vi.fn(),
      };

      vi.stubGlobal('window', { localStorage: localStorageMock });

      expect(loadSavedThermalPreset()).toBeNull();
    });

    it('degrades safely in SSR when window and localStorage are absent', () => {
      vi.stubGlobal('window', undefined);
      vi.stubGlobal('localStorage', undefined);

      expect(loadSavedThermalPreset()).toBeNull();
      expect(saveThermalPreset('balanced')).toBe(false);
    });

    it('degrades safely when localStorage getter or methods throw', () => {
      const throwingStorage = {
        getItem: vi.fn(() => {
          throw new Error('QuotaExceededError');
        }),
        setItem: vi.fn(() => {
          throw new Error('SecurityError');
        }),
      };

      vi.stubGlobal('window', { localStorage: throwingStorage });

      expect(loadSavedThermalPreset()).toBeNull();
      expect(saveThermalPreset('ultra_cool')).toBe(false);

      const windowWithThrowingGetter = {};
      Object.defineProperty(windowWithThrowingGetter, 'localStorage', {
        get() {
          throw new Error('Access denied');
        },
      });
      vi.stubGlobal('window', windowWithThrowingGetter);

      expect(loadSavedThermalPreset()).toBeNull();
      expect(saveThermalPreset('balanced')).toBe(false);
    });
  });
});
