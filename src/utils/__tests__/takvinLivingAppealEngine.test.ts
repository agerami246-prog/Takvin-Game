import { describe, it, expect } from 'vitest';
import {
  ARCHITECT_MOMENTUM_MAX_STREAK,
  ARCHITECT_MOMENTUM_WINDOW_MS,
  INITIAL_ARCHITECT_MOMENTUM_STATE,
  advanceArchitectMomentumStreak,
  computePersianAtmosphericFraming,
  resolveAdaptiveHudBlurMode,
  resolvePersianAtmospherePhase,
  shouldStepDecorativeFrame,
} from '../takvinLivingAppealEngine';

describe('takvinLivingAppealEngine', () => {
  it('resolves Persian atmospheric phases accurately across day/night cycle and handles non-finite inputs', () => {
    expect(resolvePersianAtmospherePhase(0.22, 0.15)).toBe('dawn');
    expect(resolvePersianAtmospherePhase(0.5, 0.05)).toBe('day');
    expect(resolvePersianAtmospherePhase(0.75, 0.25)).toBe('golden_hour');
    expect(resolvePersianAtmospherePhase(0.95, 0.85)).toBe('night');
    expect(resolvePersianAtmospherePhase(Number.NaN, Number.POSITIVE_INFINITY)).toBe('day');
  });

  it('computes zero-WebGL Persian atmospheric framing with Iran-Shahr boost and reduced-motion attenuation', () => {
    const standardGolden = computePersianAtmosphericFraming({
      dayProgress01: 0.76,
      nightIntensity: 0.28,
      isIranShahrActive: false,
      prefersReducedMotion: false,
    });
    const iranShahrGolden = computePersianAtmosphericFraming({
      dayProgress01: 0.76,
      nightIntensity: 0.28,
      isIranShahrActive: true,
      prefersReducedMotion: false,
    });
    const reducedNight = computePersianAtmosphericFraming({
      dayProgress01: 0.95,
      nightIntensity: 0.9,
      isIranShahrActive: false,
      prefersReducedMotion: true,
    });

    expect(standardGolden.phase).toBe('golden_hour');
    expect(standardGolden.accentHex).toBe('#F59E0B');
    expect(iranShahrGolden.opacity).toBeGreaterThan(standardGolden.opacity);
    expect(reducedNight.phase).toBe('night');
    expect(reducedNight.accentHex).toBe('#14B8A6');
    expect(reducedNight.opacity).toBeLessThan(0.6);
  });

  it('escalates Architect Momentum Streak within window, caps cleanly, resets after timeout, and enforces 2-4 word Show-Dont-Tell badges', () => {
    let state = INITIAL_ARCHITECT_MOMENTUM_STATE;

    state = advanceArchitectMomentumStreak(state, 'build', 10_000);
    expect(state.streakCount).toBe(1);
    expect(state.badgeFa).toBeNull();

    state = advanceArchitectMomentumStreak(state, 'build', 12_000);
    expect(state.streakCount).toBe(2);
    expect(state.tier).toBe('spark');
    expect(state.badgeFa).toBeTruthy();
    expect(state.badgeFa!.split(/\s+/).length).toBeLessThanOrEqual(4);

    state = advanceArchitectMomentumStreak(state, 'upgrade', 14_000);
    expect(state.streakCount).toBe(4);
    expect(state.tier).toBe('radiance');
    expect(state.badgeFa!.split(/\s+/).length).toBeLessThanOrEqual(4);

    state = advanceArchitectMomentumStreak(state, 'milestone', 15_000);
    expect(state.streakCount).toBe(6);
    expect(state.tier).toBe('golden_age');
    expect(state.sfxId).toBe('level_up');
    expect(state.badgeFa!.split(/\s+/).length).toBeLessThanOrEqual(4);

    // Cap at max streak
    for (let i = 0; i < 10; i += 1) {
      state = advanceArchitectMomentumStreak(state, 'milestone', 16_000 + i * 200);
    }
    expect(state.streakCount).toBe(ARCHITECT_MOMENTUM_MAX_STREAK);

    // Reset after window expires
    state = advanceArchitectMomentumStreak(
      state,
      'build',
      state.lastActionMs + ARCHITECT_MOMENTUM_WINDOW_MS + 500,
    );
    expect(state.streakCount).toBe(1);
    expect(state.tier).toBe('idle');
  });

  it('forces HUD blur OFF on constrained Windows WebView2 / integrated laptops / ultra-budget phones', () => {
    expect(resolveAdaptiveHudBlurMode('on', true)).toBe('off');
    expect(resolveAdaptiveHudBlurMode('off', true)).toBe('off');
    expect(resolveAdaptiveHudBlurMode('on', false)).toBe('on');
    expect(resolveAdaptiveHudBlurMode('off', false)).toBe('off');
  });

  it('strides decorative useFrame updates on low quality and pauses cleanly under reduced motion', () => {
    expect(shouldStepDecorativeFrame(0, 'low', false)).toBe(true);
    expect(shouldStepDecorativeFrame(1, 'low', false)).toBe(false);
    expect(shouldStepDecorativeFrame(2, 'low', false)).toBe(true);
    expect(shouldStepDecorativeFrame(1, 'medium', false)).toBe(true);
    expect(shouldStepDecorativeFrame(1, 'high', false)).toBe(true);
    expect(shouldStepDecorativeFrame(0, 'high', true)).toBe(false);
    expect(shouldStepDecorativeFrame(Number.NaN, 'low', false)).toBe(true);
  });
});
