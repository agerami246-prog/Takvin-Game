/**
 * Pure, SSR/test-safe helper for the Live Thermal & Graphics Mode Quick Switcher.
 * Builds on thermalPerformanceEngine and planetThermalRuntimeBridge with zero
 * side effects on module import.
 */
import { THERMAL_PROFILE_CHANGE_EVENT } from './planetThermalRuntimeBridge';
import {
  THERMAL_PRESETS,
  getThermalProfile,
  isThermalPresetId,
  saveThermalPreset,
  type ThermalPresetId,
  type ThermalProfileConfig,
} from './thermalPerformanceEngine';

export interface ThermalPresetOption {
  readonly id: ThermalPresetId;
  readonly labelFa: string;
  readonly shortLabelFa: string;
  readonly descriptionFa: string;
  readonly specsSummaryFa: string;
}

export const THERMAL_PRESET_OPTIONS: ReadonlyArray<ThermalPresetOption> = Object.freeze([
  Object.freeze({
    id: 'ultra_cool',
    labelFa: THERMAL_PRESETS.ultra_cool.labelFa,
    shortLabelFa: 'فوق‌خنک',
    descriptionFa: 'حداقل گرما و مصرف باتری؛ مناسب موبایل و اجرای طولانی',
    specsSummaryFa: '30 FPS • DPR 1.0 • بدون سایه',
  }),
  Object.freeze({
    id: 'balanced',
    labelFa: THERMAL_PRESETS.balanced.labelFa,
    shortLabelFa: 'متعادل',
    descriptionFa: 'تعادل ایده‌آل بین روانی تصویر، سایه و دمای دستگاه',
    specsSummaryFa: '45 FPS • DPR 1.25 • سایه متعادل',
  }),
  Object.freeze({
    id: 'high_quality',
    labelFa: THERMAL_PRESETS.high_quality.labelFa,
    shortLabelFa: 'کیفیت بالا',
    descriptionFa: 'حداکثر جزئیات سه‌بعدی، آنتی‌آلیاسینگ و سایه‌های کامل',
    specsSummaryFa: '60 FPS • DPR 1.5 • کیفیت کامل',
  }),
]);

const DEFAULT_PRESET_OPTION: ThermalPresetOption = THERMAL_PRESET_OPTIONS[1];

const PRESET_CYCLE_ORDER: ReadonlyArray<ThermalPresetId> = Object.freeze([
  'ultra_cool',
  'balanced',
  'high_quality',
]);

/**
 * Cycles through the thermal presets in deterministic order:
 * ultra_cool -> balanced -> high_quality -> ultra_cool.
 */
export function cycleNextThermalPreset(current: ThermalPresetId): ThermalPresetId {
  const index = PRESET_CYCLE_ORDER.indexOf(current);
  if (index === -1) {
    return 'balanced';
  }
  return PRESET_CYCLE_ORDER[(index + 1) % PRESET_CYCLE_ORDER.length];
}

/**
 * Resolves the UI metadata option for any thermal preset identifier,
 * safely falling back to 'balanced'.
 */
export function getThermalPresetOption(presetId?: string | null): ThermalPresetOption {
  if (isThermalPresetId(presetId)) {
    const matched = THERMAL_PRESET_OPTIONS.find((option) => option.id === presetId);
    if (matched) {
      return matched;
    }
  }
  return DEFAULT_PRESET_OPTION;
}

/**
 * Persists the selected thermal preset, broadcasts the live thermal change event
 * safely in browser environments (no-op without throwing in SSR/headless tests),
 * and returns the resolved ThermalProfileConfig.
 */
export function dispatchThermalPresetChange(presetId: ThermalPresetId): ThermalProfileConfig {
  const safePresetId: ThermalPresetId = isThermalPresetId(presetId) ? presetId : 'balanced';

  saveThermalPreset(safePresetId);
  const profile = getThermalProfile(safePresetId);

  if (
    typeof window !== 'undefined' &&
    typeof window.dispatchEvent === 'function' &&
    typeof CustomEvent !== 'undefined'
  ) {
    try {
      window.dispatchEvent(
        new CustomEvent<ThermalPresetId>(THERMAL_PROFILE_CHANGE_EVENT, {
          detail: safePresetId,
        }),
      );
    } catch {
      // Ignore event dispatch failures in restricted or non-standard environments
    }
  }

  return profile;
}
