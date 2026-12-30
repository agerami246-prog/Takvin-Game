import { describe, expect, it } from 'vitest';
import {
  ADAPTIVE_MOBILE_QUALITY_SCHEMA_VERSION,
  ADAPTIVE_QUALITY_TIER_PROFILES,
  createAdaptiveMobileQualityState,
  deserializeAdaptiveMobileQualityPreferences,
  detectMobileDeviceSpecs,
  disposeAdaptiveMobileQualityState,
  DOWNGRADE_CONFIRMATION_FRAMES,
  EMERGENCY_DOWNGRADE_FRAMES,
  getAdaptiveQualityTierProfile,
  loadSavedAdaptiveQualityPreferences,
  resolveInitialAdaptiveQualityTier,
  sampleAdaptiveMobileQualitySummary,
  saveAdaptiveQualityPreferences,
  serializeAdaptiveMobileQualityPreferences,
  setAdaptiveQualityModeInPlace,
  setManualThermalPresetInPlace,
  stepAdaptiveMobileQualityInPlace,
  TIER_SWITCH_COOLDOWN_FRAMES,
  UPGRADE_CONFIRMATION_FRAMES,
} from '../adaptiveMobileQualityEngine';

describe('adaptiveMobileQualityEngine (Phase 48 Adaptive Mobile Quality & DPR Scaling)', () => {
  describe('Device Detection & Initial Tier Resolution', () => {
    it('correctly classifies mobile viewports and Capacitor native environments as ultra_cool', () => {
      const mobileSpecs = detectMobileDeviceSpecs({
        isMobileViewport: true,
        isCapacitorNative: false,
        hardwareConcurrency: 8,
        deviceMemoryGb: 8,
      });
      expect(mobileSpecs.isMobileViewport).toBe(true);
      expect(resolveInitialAdaptiveQualityTier(mobileSpecs)).toBe('ultra_cool');

      const capacitorSpecs = detectMobileDeviceSpecs({
        isMobileViewport: false,
        isCapacitorNative: true,
        hardwareConcurrency: 8,
        deviceMemoryGb: 8,
      });
      expect(capacitorSpecs.isCapacitorNative).toBe(true);
      expect(resolveInitialAdaptiveQualityTier(capacitorSpecs)).toBe('ultra_cool');
    });

    it('classifies low-spec hardware (low core count or low RAM) as ultra_cool', () => {
      const lowCoreSpecs = detectMobileDeviceSpecs({
        isMobileViewport: false,
        isCapacitorNative: false,
        hardwareConcurrency: 4,
        deviceMemoryGb: 8,
      });
      expect(resolveInitialAdaptiveQualityTier(lowCoreSpecs)).toBe('ultra_cool');

      const lowRamSpecs = detectMobileDeviceSpecs({
        isMobileViewport: false,
        isCapacitorNative: false,
        hardwareConcurrency: 8,
        deviceMemoryGb: 3,
      });
      expect(resolveInitialAdaptiveQualityTier(lowRamSpecs)).toBe('ultra_cool');
    });

    it('classifies standard desktop/laptop hardware as balanced', () => {
      const desktopSpecs = detectMobileDeviceSpecs({
        isMobileViewport: false,
        isCapacitorNative: false,
        hardwareConcurrency: 8,
        deviceMemoryGb: 16,
      });
      expect(resolveInitialAdaptiveQualityTier(desktopSpecs)).toBe('balanced');
    });

    it('handles SSR / undefined window safely with defensive fallbacks', () => {
      const specs = detectMobileDeviceSpecs();
      expect(specs.devicePixelRatio).toBeGreaterThan(0);
      expect(specs.hardwareConcurrency).toBeGreaterThan(0);
    });
  });

  describe('Tier Profiles & Monotonicity', () => {
    it('enforces monotonic DPR, target FPS, and particle multiplier scaling across tiers', () => {
      const cool = getAdaptiveQualityTierProfile('ultra_cool');
      const balanced = getAdaptiveQualityTierProfile('balanced');
      const high = getAdaptiveQualityTierProfile('high_quality');

      expect(cool.targetFps).toBe(30);
      expect(balanced.targetFps).toBe(45);
      expect(high.targetFps).toBe(60);

      expect(cool.maxDpr).toBeLessThan(balanced.maxDpr);
      expect(balanced.maxDpr).toBeLessThan(high.maxDpr);

      expect(cool.particleMultiplier).toBeLessThan(balanced.particleMultiplier);
      expect(balanced.particleMultiplier).toBeLessThan(high.particleMultiplier);

      expect(cool.enableShadows).toBe(false);
      expect(balanced.enableShadows).toBe(true);
      expect(high.enableShadows).toBe(true);

      expect(cool.shadowMapSize).toBeLessThan(balanced.shadowMapSize);
      expect(balanced.shadowMapSize).toBeLessThan(high.shadowMapSize);

      expect(getAdaptiveQualityTierProfile('invalid_tier')).toBe(
        ADAPTIVE_QUALITY_TIER_PROFILES.balanced,
      );
    });
  });

  describe('Hysteresis: Downscaling & Frame Drop Protection', () => {
    it('does NOT downgrade tier on isolated single-frame spikes (hysteresis damping)', () => {
      const state = createAdaptiveMobileQualityState({
        mode: 'auto',
        initialTier: 'high_quality',
      });
      expect(state.currentTier).toBe('high_quality');

      // 1 isolated long frame of 50ms (20 FPS)
      const changed = stepAdaptiveMobileQualityInPlace(state, 0.05, 'caution', 2.0);
      expect(changed).toBe(false);
      expect(state.currentTier).toBe('high_quality');
      expect(state.consecutiveOverBudgetFrames).toBe(1);
    });

    it('downgrades tier only after sustained frame drops (DOWNGRADE_CONFIRMATION_FRAMES)', () => {
      const state = createAdaptiveMobileQualityState({
        mode: 'auto',
        initialTier: 'high_quality',
      });

      // Feed frames slower than high_quality downscaleThresholdMs (e.g. 25ms / 40 FPS)
      for (let i = 0; i < DOWNGRADE_CONFIRMATION_FRAMES - 1; i += 1) {
        const changed = stepAdaptiveMobileQualityInPlace(state, 0.025, 'caution', 2.0);
        expect(changed).toBe(false);
        expect(state.currentTier).toBe('high_quality');
      }

      // The exact frame meeting the threshold triggers downgrade to 'balanced'
      const changed = stepAdaptiveMobileQualityInPlace(state, 0.025, 'caution', 2.0);
      expect(changed).toBe(true);
      expect(state.currentTier).toBe('balanced');
      expect(state.lastTierChangeReason).toBe('downgrade_frame_drop');
    });

    it('triggers emergency faster downgrade when GPU budget reports over_budget', () => {
      const state = createAdaptiveMobileQualityState({
        mode: 'auto',
        initialTier: 'high_quality',
      });

      // Feed emergency over_budget frames
      for (let i = 0; i < EMERGENCY_DOWNGRADE_FRAMES - 1; i += 1) {
        stepAdaptiveMobileQualityInPlace(state, 0.03, 'over_budget', 2.0);
        expect(state.currentTier).toBe('high_quality');
      }

      const changed = stepAdaptiveMobileQualityInPlace(state, 0.03, 'over_budget', 2.0);
      expect(changed).toBe(true);
      expect(state.currentTier).toBe('balanced');
      expect(state.lastTierChangeReason).toBe('emergency_budget');
    });

    it('reduces DPR down towards 0.75 when experiencing severe pressure already at ultra_cool', () => {
      const state = createAdaptiveMobileQualityState({
        mode: 'auto',
        initialTier: 'ultra_cool',
      });
      state.effectiveDpr = 1.0;

      for (let i = 0; i < DOWNGRADE_CONFIRMATION_FRAMES; i += 1) {
        stepAdaptiveMobileQualityInPlace(state, 0.05, 'caution', 1.0);
      }

      expect(state.currentTier).toBe('ultra_cool');
      expect(state.effectiveDpr).toBeLessThan(1.0);
      expect(state.effectiveDpr).toBeGreaterThanOrEqual(0.75);
    });
  });

  describe('Hysteresis: Upscaling & Sustained Headroom Confirmation', () => {
    it('does NOT upgrade tier on a few fast frames (requires UPGRADE_CONFIRMATION_FRAMES and cooldown)', () => {
      const state = createAdaptiveMobileQualityState({
        mode: 'auto',
        initialTier: 'ultra_cool',
      });
      expect(state.currentTier).toBe('ultra_cool');

      // Feed 20 fast frames of 15ms (66 FPS)
      for (let i = 0; i < 20; i += 1) {
        const changed = stepAdaptiveMobileQualityInPlace(state, 0.015, 'optimal', 1.0);
        expect(changed).toBe(false);
        expect(state.currentTier).toBe('ultra_cool');
      }
    });

    it('upgrades tier after sustained headroom and cooldown period have elapsed', () => {
      const state = createAdaptiveMobileQualityState({
        mode: 'auto',
        initialTier: 'ultra_cool',
      });
      // Simulate that some frames already passed since initial mount
      state.framesSinceLastTierChange = TIER_SWITCH_COOLDOWN_FRAMES + 1;

      for (let i = 0; i < UPGRADE_CONFIRMATION_FRAMES - 1; i += 1) {
        const changed = stepAdaptiveMobileQualityInPlace(state, 0.015, 'optimal', 1.25);
        expect(changed).toBe(false);
      }

      const changed = stepAdaptiveMobileQualityInPlace(state, 0.015, 'optimal', 1.25);
      expect(changed).toBe(true);
      expect(state.currentTier).toBe('balanced');
      expect(state.lastTierChangeReason).toBe('upgrade_headroom');
    });

    it('clamps at high_quality and does not exceed maximum tier', () => {
      const state = createAdaptiveMobileQualityState({
        mode: 'auto',
        initialTier: 'high_quality',
      });
      state.framesSinceLastTierChange = 200;

      for (let i = 0; i < 100; i += 1) {
        stepAdaptiveMobileQualityInPlace(state, 0.01, 'optimal', 1.5);
      }
      expect(state.currentTier).toBe('high_quality');
    });
  });

  describe('Manual vs Auto Modes', () => {
    it('locks tier to manualPresetId when mode is manual regardless of frame drops', () => {
      const state = createAdaptiveMobileQualityState({
        mode: 'manual',
        initialTier: 'high_quality',
      });
      expect(state.mode).toBe('manual');

      // Feed 50 severe frame drop frames
      for (let i = 0; i < 50; i += 1) {
        stepAdaptiveMobileQualityInPlace(state, 0.08, 'over_budget', 1.5);
      }

      expect(state.currentTier).toBe('high_quality');
      expect(state.mode).toBe('manual');
    });

    it('switches between auto and manual cleanly in-place', () => {
      const state = createAdaptiveMobileQualityState({
        mode: 'manual',
        initialTier: 'ultra_cool',
      });

      setManualThermalPresetInPlace(state, 'high_quality', 1.5);
      expect(state.manualPresetId).toBe('high_quality');
      expect(state.currentTier).toBe('high_quality');

      setAdaptiveQualityModeInPlace(state, 'auto', 1.5);
      expect(state.mode).toBe('auto');

      // Now under heavy drop it should adapt
      for (let i = 0; i < DOWNGRADE_CONFIRMATION_FRAMES; i += 1) {
        stepAdaptiveMobileQualityInPlace(state, 0.05, 'caution', 1.5);
      }
      expect(state.currentTier).toBe('balanced');
    });
  });

  describe('PrefersReducedMotion Support', () => {
    it('clamps particle multipliers and disables shadows when prefersReducedMotion is active', () => {
      const state = createAdaptiveMobileQualityState({
        mode: 'auto',
        initialTier: 'high_quality',
        prefersReducedMotion: true,
      });

      expect(state.enableShadows).toBe(false);
      expect(state.particleMultiplier).toBeLessThanOrEqual(0.35);
      expect(state.snowParticleMultiplier).toBeLessThanOrEqual(0.35);
      expect(state.fireflyMultiplier).toBeLessThanOrEqual(0.35);
    });
  });

  describe('Zero-Allocation & Memory Disposal', () => {
    it('executes 300 consecutive frames with in-place mutation and deterministic disposal', () => {
      const state = createAdaptiveMobileQualityState({
        mode: 'auto',
        initialTier: 'balanced',
      });

      for (let i = 0; i < 300; i += 1) {
        const delta = i % 2 === 0 ? 0.016 : 0.022;
        stepAdaptiveMobileQualityInPlace(state, delta, 'optimal', 1.25);
      }

      expect(state.sampleCount).toBe(300);
      expect(state.disposed).toBe(false);

      disposeAdaptiveMobileQualityState(state);
      expect(state.disposed).toBe(true);

      // Disposed state ignores subsequent step calls
      const stepped = stepAdaptiveMobileQualityInPlace(state, 0.016, 'optimal', 1.25);
      expect(stepped).toBe(false);
    });
  });

  describe('Number.isFinite & Input Defensive Guards', () => {
    it('safely handles NaN, Infinity, negative delta, and extreme DPR without throwing', () => {
      const state = createAdaptiveMobileQualityState();

      expect(() => {
        stepAdaptiveMobileQualityInPlace(state, Number.NaN, 'optimal', Number.NaN);
        stepAdaptiveMobileQualityInPlace(state, Number.POSITIVE_INFINITY, 'caution', 2.0);
        stepAdaptiveMobileQualityInPlace(state, -0.5, 'optimal', 1.0);
        stepAdaptiveMobileQualityInPlace(state, 1000, 'caution', 999);
      }).not.toThrow();

      expect(Number.isFinite(state.rollingFrameTimeMs)).toBe(true);
      expect(Number.isFinite(state.smoothedFps)).toBe(true);
      expect(Number.isFinite(state.effectiveDpr)).toBe(true);
      expect(state.effectiveDpr).toBeGreaterThanOrEqual(0.75);
    });
  });

  describe('schemaVersion: 2 Backward Compatibility & Serialization', () => {
    it('serializes and deserializes preferences matching schemaVersion: 2', () => {
      const state = createAdaptiveMobileQualityState({
        mode: 'auto',
        initialTier: 'balanced',
      });
      state.effectiveDpr = 1.15;

      const serialized = serializeAdaptiveMobileQualityPreferences(state);
      expect(serialized.schemaVersion).toBe(ADAPTIVE_MOBILE_QUALITY_SCHEMA_VERSION);
      expect(serialized.mode).toBe('auto');
      expect(serialized.manualPresetId).toBe('balanced');
      expect(serialized.lastEffectiveDpr).toBe(1.15);

      const deserialized = deserializeAdaptiveMobileQualityPreferences(serialized);
      expect(deserialized.schemaVersion).toBe(2);
      expect(deserialized.mode).toBe('auto');
      expect(deserialized.manualPresetId).toBe('balanced');
      expect(deserialized.lastEffectiveDpr).toBe(1.15);
    });

    it('safely hydrates corrupted or legacy preferences with defensive defaults', () => {
      const fromNull = deserializeAdaptiveMobileQualityPreferences(null);
      expect(fromNull.schemaVersion).toBe(2);
      expect(fromNull.mode).toBe('auto');

      const fromGarbage = deserializeAdaptiveMobileQualityPreferences({
        schemaVersion: 1,
        mode: 'unknown_mode',
        manualPresetId: 'non_existent',
      });
      expect(fromGarbage.schemaVersion).toBe(2);
      expect(fromGarbage.mode).toBe('auto');
      expect(fromGarbage.manualPresetId).toBe('ultra_cool'); // mobile default or balanced
    });

    it('produces Persian UI summary snapshot accurately', () => {
      const state = createAdaptiveMobileQualityState({
        mode: 'auto',
        initialTier: 'balanced',
      });

      const summary = sampleAdaptiveMobileQualitySummary(state);
      expect(summary.schemaVersion).toBe(2);
      expect(summary.modeFa).toBe('خودکار');
      expect(summary.currentTierFa).toBe('متعادل');
      expect(summary.effectiveDprText).toBeDefined();
      expect(summary.lodLabelFa).toBe('استاندارد');
    });
  });
});
