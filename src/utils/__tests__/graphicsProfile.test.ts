import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  detectDefaultGraphicsQuality,
  getGraphicsProfile,
  type GraphicsQuality,
} from '../graphicsProfile';
import {
  resolveInitialGraphicsQuality,
  TAKVIN_GRAPHICS_QUALITY_KEY,
} from '../../hooks/useGamePreferences';

interface MockEnvironmentOptions {
  innerWidth?: number;
  coarsePointer?: boolean;
  maxTouchPoints?: number;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  storedQuality?: string | null;
  throwOnStorage?: boolean;
}

function stubBrowserEnvironment(options: MockEnvironmentOptions = {}) {
  const {
    innerWidth = 1440,
    coarsePointer = false,
    maxTouchPoints = 0,
    hardwareConcurrency = 8,
    deviceMemory,
    storedQuality = null,
    throwOnStorage = false,
  } = options;

  const localStorageMock = {
    getItem: vi.fn((key: string) => {
      if (throwOnStorage) {
        throw new Error('Storage disabled');
      }
      return key === TAKVIN_GRAPHICS_QUALITY_KEY ? storedQuality : null;
    }),
    setItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
  };

  vi.stubGlobal('window', {
    innerWidth,
    matchMedia: vi.fn((query: string) => ({
      matches: query === '(pointer: coarse)' ? coarsePointer : false,
      media: query,
    })),
    localStorage: localStorageMock,
  });

  vi.stubGlobal('navigator', {
    maxTouchPoints,
    hardwareConcurrency,
    ...(deviceMemory !== undefined ? { deviceMemory } : {}),
  });

  return { localStorageMock };
}

describe('graphicsProfile', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('getGraphicsProfile', () => {
    it('returns the expected mobile-safe profile for low quality', () => {
      expect(getGraphicsProfile('low')).toEqual({
        dpr: [1, 1],
        shadows: false,
        shadowMapSize: 512,
        antialias: false,
        terrainSegments: 64,
        maxWeatherParticles: 400,
      });
    });

    it('returns the expected balanced profile for medium quality', () => {
      expect(getGraphicsProfile('medium')).toEqual({
        dpr: [1, 1.25],
        shadows: true,
        shadowMapSize: 1024,
        antialias: false,
        terrainSegments: 112,
        maxWeatherParticles: 1000,
      });
    });

    it('returns the expected desktop profile for high quality', () => {
      expect(getGraphicsProfile('high')).toEqual({
        dpr: [1, 1.5],
        shadows: true,
        shadowMapSize: 2048,
        antialias: true,
        terrainSegments: 192,
        maxWeatherParticles: 2500,
      });
    });

    it('returns a fresh copy so callers cannot mutate shared presets', () => {
      const tiers: GraphicsQuality[] = ['low', 'medium', 'high'];
      for (const tier of tiers) {
        const first = getGraphicsProfile(tier);
        first.dpr[1] = 99;
        const second = getGraphicsProfile(tier);
        expect(second.dpr[1]).not.toBe(99);
      }
    });
  });

  describe('detectDefaultGraphicsQuality', () => {
    it('returns high safely in SSR/Node environments when window and navigator are undefined', () => {
      vi.stubGlobal('window', undefined);
      vi.stubGlobal('navigator', undefined);

      expect(detectDefaultGraphicsQuality()).toBe('high');
    });

    it('returns high on desktop environments (wide viewport, fine pointer, no touch)', () => {
      stubBrowserEnvironment({
        innerWidth: 1920,
        coarsePointer: false,
        maxTouchPoints: 0,
        hardwareConcurrency: 8,
      });

      expect(detectDefaultGraphicsQuality()).toBe('high');
    });

    it('returns high on desktop even with <= 4 cores when not mobile/touch', () => {
      stubBrowserEnvironment({
        innerWidth: 1440,
        coarsePointer: false,
        maxTouchPoints: 0,
        hardwareConcurrency: 4,
      });

      expect(detectDefaultGraphicsQuality()).toBe('high');
    });

    it('returns medium on standard mobile/touch devices with > 4 cores', () => {
      stubBrowserEnvironment({
        innerWidth: 390,
        coarsePointer: true,
        maxTouchPoints: 5,
        hardwareConcurrency: 6,
      });

      expect(detectDefaultGraphicsQuality()).toBe('medium');
    });

    it('returns medium on touch devices when hardwareConcurrency is unavailable', () => {
      vi.stubGlobal('window', {
        innerWidth: 412,
        matchMedia: vi.fn((query: string) => ({
          matches: query === '(pointer: coarse)',
        })),
      });
      vi.stubGlobal('navigator', {
        maxTouchPoints: 5,
      });

      expect(detectDefaultGraphicsQuality()).toBe('medium');
    });

    it('returns low on constrained mobile devices with coarse pointer and <= 4 cores', () => {
      stubBrowserEnvironment({
        innerWidth: 360,
        coarsePointer: true,
        maxTouchPoints: 5,
        hardwareConcurrency: 4,
      });

      expect(detectDefaultGraphicsQuality()).toBe('low');
    });

    it('returns low on narrow viewport (<= 768px) with <= 4 cores', () => {
      stubBrowserEnvironment({
        innerWidth: 768,
        coarsePointer: false,
        maxTouchPoints: 0,
        hardwareConcurrency: 2,
      });

      expect(detectDefaultGraphicsQuality()).toBe('low');
    });

    it('returns low on touch device with <= 4 cores even on wider tablet viewport', () => {
      stubBrowserEnvironment({
        innerWidth: 1024,
        coarsePointer: true,
        maxTouchPoints: 10,
        hardwareConcurrency: 4,
      });

      expect(detectDefaultGraphicsQuality()).toBe('low');
    });
  });

  describe('resolveInitialGraphicsQuality (useGamePreferences fallback)', () => {
    it('preserves saved high preference from localStorage even on mobile', () => {
      stubBrowserEnvironment({
        innerWidth: 360,
        coarsePointer: true,
        maxTouchPoints: 5,
        hardwareConcurrency: 4,
        storedQuality: 'high',
      });

      expect(resolveInitialGraphicsQuality()).toBe('high');
    });

    it('preserves saved medium preference from localStorage even on desktop', () => {
      stubBrowserEnvironment({
        innerWidth: 1920,
        coarsePointer: false,
        maxTouchPoints: 0,
        hardwareConcurrency: 12,
        storedQuality: 'medium',
      });

      expect(resolveInitialGraphicsQuality()).toBe('medium');
    });

    it('falls back to smart detection when no value is stored in localStorage', () => {
      stubBrowserEnvironment({
        innerWidth: 390,
        coarsePointer: true,
        maxTouchPoints: 5,
        hardwareConcurrency: 6,
        storedQuality: null,
      });

      expect(resolveInitialGraphicsQuality()).toBe('medium');

      stubBrowserEnvironment({
        innerWidth: 1440,
        coarsePointer: false,
        maxTouchPoints: 0,
        hardwareConcurrency: 8,
        storedQuality: null,
      });

      expect(resolveInitialGraphicsQuality()).toBe('high');
    });

    it('preserves saved low preference from localStorage even on desktop', () => {
      stubBrowserEnvironment({
        innerWidth: 1920,
        coarsePointer: false,
        maxTouchPoints: 0,
        hardwareConcurrency: 12,
        storedQuality: 'low',
      });

      expect(resolveInitialGraphicsQuality()).toBe('low');
    });

    it('falls back safely to smart detection when localStorage throws', () => {
      stubBrowserEnvironment({
        innerWidth: 390,
        coarsePointer: true,
        maxTouchPoints: 5,
        hardwareConcurrency: 4,
        throwOnStorage: true,
      });

      expect(resolveInitialGraphicsQuality()).toBe('low');
    });
  });
});
