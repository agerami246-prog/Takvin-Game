import { describe, expect, it } from 'vitest';
import {
  BUILD_PLOT_CATALOG,
  WATER_MILL_3D_WHEEL_CONFIG,
  formatWaterMillSupplyBonusFa,
  resolveWaterWheelAngularStep,
} from '../waterMillVisualConfig';
import { WATER_MILL_BUILDING_DEFINITION } from '../waterMillEconomyEngine';

describe('waterMillVisualConfig', () => {
  describe('BUILD_PLOT_CATALOG', () => {
    it('includes water_mill alongside the 4 existing buildings with finite positive cost, Persian label, and water bonus', () => {
      const kinds = BUILD_PLOT_CATALOG.map((entry) => entry.kind);
      expect(kinds).toContain('house');
      expect(kinds).toContain('barracks');
      expect(kinds).toContain('lab');
      expect(kinds).toContain('farm');
      expect(kinds).toContain('water_mill');
      expect(new Set(kinds).size).toBe(BUILD_PLOT_CATALOG.length);

      const waterMillEntry = BUILD_PLOT_CATALOG.find((entry) => entry.kind === 'water_mill');
      expect(waterMillEntry).toBeDefined();
      expect(waterMillEntry?.title).toBe('آسیاب آب (Water Mill)');
      expect(waterMillEntry?.effectText).toBe(
        'تأمین آب پایدار شهر، رفع بحران کم‌آبی و افزایش رشد جمعیت',
      );
      expect(Number.isFinite(waterMillEntry?.goldCost)).toBe(true);
      expect(waterMillEntry?.goldCost).toBe(WATER_MILL_BUILDING_DEFINITION.goldCost);
      expect(waterMillEntry?.goldCost).toBeGreaterThan(0);

      expect(Number.isFinite(waterMillEntry?.energyCost)).toBe(true);
      expect(waterMillEntry?.energyCost).toBe(WATER_MILL_BUILDING_DEFINITION.energyCost);
      expect(waterMillEntry?.energyCost).toBeGreaterThan(0);

      expect(waterMillEntry?.diamondCost).toBe(WATER_MILL_BUILDING_DEFINITION.diamondCost);
      expect(waterMillEntry?.waterSupplyBonusPerTick).toBe(
        WATER_MILL_BUILDING_DEFINITION.baseWaterOutputPerTick,
      );
      expect(formatWaterMillSupplyBonusFa(waterMillEntry?.waterSupplyBonusPerTick)).toContain(
        'آب/سال',
      );
    });
  });

  describe('WATER_MILL_3D_WHEEL_CONFIG & resolveWaterWheelAngularStep', () => {
    it('exposes valid low-poly wheel geometry dimensions, palette, and thermal rotation scaling', () => {
      expect(Number.isFinite(WATER_MILL_3D_WHEEL_CONFIG.baseAngularVelocityRadPerSec)).toBe(true);
      expect(WATER_MILL_3D_WHEEL_CONFIG.baseAngularVelocityRadPerSec).toBeGreaterThan(0);
      expect(Number.isFinite(WATER_MILL_3D_WHEEL_CONFIG.maxDeltaSec)).toBe(true);
      expect(WATER_MILL_3D_WHEEL_CONFIG.maxDeltaSec).toBeGreaterThan(0);
      expect(WATER_MILL_3D_WHEEL_CONFIG.maxDeltaSec).toBeLessThanOrEqual(0.1);
      expect(WATER_MILL_3D_WHEEL_CONFIG.bladeCount).toBeGreaterThanOrEqual(4);
      expect(WATER_MILL_3D_WHEEL_CONFIG.wheelRadius).toBeGreaterThan(0);
      expect(WATER_MILL_3D_WHEEL_CONFIG.wheelWidth).toBeGreaterThan(0);
      expect(['x', 'y', 'z']).toContain(WATER_MILL_3D_WHEEL_CONFIG.axleAxis);

      const { thermalSpeedMultipliers } = WATER_MILL_3D_WHEEL_CONFIG;
      expect(thermalSpeedMultipliers.ultra_cool).toBeGreaterThan(0);
      expect(thermalSpeedMultipliers.balanced).toBeGreaterThanOrEqual(
        thermalSpeedMultipliers.ultra_cool,
      );
      expect(thermalSpeedMultipliers.high_quality).toBeGreaterThanOrEqual(
        thermalSpeedMultipliers.balanced,
      );

      for (const hex of Object.values(WATER_MILL_3D_WHEEL_CONFIG.palette)) {
        expect(hex).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    });

    it('computes finite, clamped, reduced-motion-safe angular steps per frame', () => {
      const ultraCoolStep = resolveWaterWheelAngularStep(0.016, 'ultra_cool', false);
      const balancedStep = resolveWaterWheelAngularStep(0.016, 'balanced', false);
      const highQualityStep = resolveWaterWheelAngularStep(0.016, 'high_quality', false);

      expect(ultraCoolStep).toBeGreaterThan(0);
      expect(balancedStep).toBeGreaterThanOrEqual(ultraCoolStep);
      expect(highQualityStep).toBeGreaterThanOrEqual(balancedStep);

      // Clamps large frame spikes cleanly to maxDeltaSec
      const spikeStep = resolveWaterWheelAngularStep(5.0, 'high_quality', false);
      const clampedExpected = resolveWaterWheelAngularStep(
        WATER_MILL_3D_WHEEL_CONFIG.maxDeltaSec,
        'high_quality',
        false,
      );
      expect(spikeStep).toBeCloseTo(clampedExpected, 6);

      // Respects prefersReducedMotion and invalid deltas safely
      expect(resolveWaterWheelAngularStep(0.016, 'high_quality', true)).toBe(0);
      expect(resolveWaterWheelAngularStep(0, 'balanced', false)).toBe(0);
      expect(resolveWaterWheelAngularStep(-0.2, 'balanced', false)).toBe(0);
      expect(resolveWaterWheelAngularStep(Number.NaN, 'balanced', false)).toBe(0);
      expect(resolveWaterWheelAngularStep(Number.POSITIVE_INFINITY, 'balanced', false)).toBe(0);
    });
  });
});
