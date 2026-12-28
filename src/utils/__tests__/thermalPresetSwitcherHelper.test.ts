import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  THERMAL_PRESETS,
  THERMAL_PROFILE_STORAGE_KEY,
  type ThermalPresetId,
} from '../thermalPerformanceEngine';
import { THERMAL_PROFILE_CHANGE_EVENT } from '../planetThermalRuntimeBridge';
import {
  THERMAL_PRESET_OPTIONS,
  cycleNextThermalPreset,
  dispatchThermalPresetChange,
  getThermalPresetOption,
} from '../thermalPresetSwitcherHelper';

describe('thermalPresetSwitcherHelper', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('THERMAL_PRESET_OPTIONS', () => {
    it('contains all 3 presets in canonical order with non-empty Persian labels and spec summaries', () => {
      expect(THERMAL_PRESET_OPTIONS.map((option) => option.id)).toEqual([
        'ultra_cool',
        'balanced',
        'high_quality',
      ]);

      for (const option of THERMAL_PRESET_OPTIONS) {
        expect(option.labelFa.trim().length).toBeGreaterThan(0);
        expect(option.shortLabelFa.trim().length).toBeGreaterThan(0);
        expect(option.descriptionFa.trim().length).toBeGreaterThan(0);
        expect(option.specsSummaryFa.trim().length).toBeGreaterThan(0);
        expect(option.specsSummaryFa).toContain('FPS');
        expect(option.specsSummaryFa).toContain('DPR');
      }

      expect(THERMAL_PRESET_OPTIONS[0].shortLabelFa).toBe('فوق‌خنک');
      expect(THERMAL_PRESET_OPTIONS[1].shortLabelFa).toBe('متعادل');
      expect(THERMAL_PRESET_OPTIONS[2].shortLabelFa).toBe('کیفیت بالا');
    });
  });

  describe('cycleNextThermalPreset', () => {
    it('cycles cleanly across ultra_cool -> balanced -> high_quality -> ultra_cool', () => {
      expect(cycleNextThermalPreset('ultra_cool')).toBe('balanced');
      expect(cycleNextThermalPreset('balanced')).toBe('high_quality');
      expect(cycleNextThermalPreset('high_quality')).toBe('ultra_cool');
    });

    it('falls back safely to balanced for unknown runtime values', () => {
      expect(cycleNextThermalPreset('unknown' as ThermalPresetId)).toBe('balanced');
    });
  });

  describe('getThermalPresetOption', () => {
    it('returns the matching preset option for each valid preset ID', () => {
      expect(getThermalPresetOption('ultra_cool').id).toBe('ultra_cool');
      expect(getThermalPresetOption('balanced').id).toBe('balanced');
      expect(getThermalPresetOption('high_quality').id).toBe('high_quality');
    });

    it('falls back to balanced on unknown, empty, null, or undefined inputs', () => {
      expect(getThermalPresetOption(undefined).id).toBe('balanced');
      expect(getThermalPresetOption(null).id).toBe('balanced');
      expect(getThermalPresetOption('').id).toBe('balanced');
      expect(getThermalPresetOption('turbo_max').id).toBe('balanced');
    });
  });

  describe('dispatchThermalPresetChange', () => {
    it('persists the preset, returns the matching ThermalProfileConfig, and dispatches THERMAL_PROFILE_CHANGE_EVENT in a browser-like environment', () => {
      const storageMap = new Map<string, string>();
      const localStorageMock = {
        getItem: vi.fn((key: string) => storageMap.get(key) ?? null),
        setItem: vi.fn((key: string, value: string) => {
          storageMap.set(key, value);
        }),
      };

      const dispatchedEvents: Array<{ type: string; detail: unknown }> = [];
      const dispatchEventMock = vi.fn((event: { type: string; detail?: unknown }) => {
        dispatchedEvents.push({ type: event.type, detail: event.detail });
        return true;
      });

      class MockCustomEvent<T = unknown> {
        readonly type: string;
        readonly detail: T | undefined;
        constructor(type: string, init?: { detail?: T }) {
          this.type = type;
          this.detail = init?.detail;
        }
      }

      vi.stubGlobal('CustomEvent', MockCustomEvent);
      vi.stubGlobal('window', {
        localStorage: localStorageMock,
        dispatchEvent: dispatchEventMock,
      });

      const profile = dispatchThermalPresetChange('ultra_cool');

      expect(profile).toBe(THERMAL_PRESETS.ultra_cool);
      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        THERMAL_PROFILE_STORAGE_KEY,
        'ultra_cool',
      );
      expect(storageMap.get(THERMAL_PROFILE_STORAGE_KEY)).toBe('ultra_cool');
      expect(dispatchEventMock).toHaveBeenCalledTimes(1);
      expect(dispatchedEvents).toEqual([
        {
          type: THERMAL_PROFILE_CHANGE_EVENT,
          detail: 'ultra_cool',
        },
      ]);
    });

    it('degrades safely without throwing in SSR/headless environments', () => {
      vi.stubGlobal('window', undefined);
      vi.stubGlobal('localStorage', undefined);
      vi.stubGlobal('CustomEvent', undefined);

      expect(() => dispatchThermalPresetChange('high_quality')).not.toThrow();
      const profile = dispatchThermalPresetChange('high_quality');
      expect(profile).toBe(THERMAL_PRESETS.high_quality);
    });

    it('does not throw when window.dispatchEvent throws in restricted environments', () => {
      const localStorageMock = {
        getItem: vi.fn(() => null),
        setItem: vi.fn(),
      };
      vi.stubGlobal('window', {
        localStorage: localStorageMock,
        dispatchEvent: vi.fn(() => {
          throw new Error('blocked');
        }),
      });

      expect(() => dispatchThermalPresetChange('balanced')).not.toThrow();
      expect(dispatchThermalPresetChange('balanced')).toBe(THERMAL_PRESETS.balanced);
      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        THERMAL_PROFILE_STORAGE_KEY,
        'balanced',
      );
    });
  });
});
