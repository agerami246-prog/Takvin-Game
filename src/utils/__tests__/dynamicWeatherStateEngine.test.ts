import { describe, expect, it } from 'vitest';
import {
  AURORA_NIGHT_THRESHOLD,
  DESERT_SANDSTORM_WIND_THRESHOLD,
  DYNAMIC_WEATHER_MODES,
  KOPPEN_CLIMATE_ID_TO_CODE,
  MAX_LIGHTNING_FLASH_INTENSITY,
  WEATHER_PARTICLE_CAP_HIGH,
  WEATHER_PARTICLE_CAP_LOW,
  WEATHER_PARTICLE_CAP_MEDIUM,
  WEATHER_TRANSITION_DURATION_SEC,
  createDynamicWeatherState,
  normalizeSensoryWindToWeatherGain,
  resolveClimateCodeFromInput,
  resolveTargetWeatherMode,
  resolveWeatherParticleCap,
  stepDynamicWeatherInPlace,
} from '../dynamicWeatherStateEngine';
import { KOPPEN_CLIMATE_CODES } from '../takvinAi/koppenClimateEngine';

describe('dynamicWeatherStateEngine — Wave 7B', () => {
  it('stays strictly aligned 1:1 with all 33 Köppen-Geiger + extraterrestrial climate codes', () => {
    expect(KOPPEN_CLIMATE_ID_TO_CODE).toHaveLength(33);
    expect(KOPPEN_CLIMATE_ID_TO_CODE).toEqual(KOPPEN_CLIMATE_CODES);
    expect(DYNAMIC_WEATHER_MODES).toEqual([
      'clear',
      'rain',
      'storm_lightning',
      'snow',
      'sandstorm',
      'aurora_borealis',
    ]);

    for (let id = 0; id < 33; id += 1) {
      expect(resolveClimateCodeFromInput(null, id)).toBe(KOPPEN_CLIMATE_CODES[id]);
    }
    expect(resolveClimateCodeFromInput('ET', 0)).toBe('ET');
    expect(resolveClimateCodeFromInput('INVALID_CODE', 999)).toBe('Csa');
  });

  it('maps cold/polar climates to snow by day and aurora_borealis at night', () => {
    const coldCodes = ['ET', 'EF', 'Dfc', 'Dfd', 'Dwc', 'Dwd'] as const;
    for (const code of coldCodes) {
      expect(
        resolveTargetWeatherMode({
          climateCode: code,
          nightIntensity: AURORA_NIGHT_THRESHOLD - 0.1,
        }),
      ).toBe('snow');

      expect(
        resolveTargetWeatherMode({
          climateCode: code,
          nightIntensity: AURORA_NIGHT_THRESHOLD + 0.15,
        }),
      ).toBe('aurora_borealis');
    }
  });

  it('maps arid desert climates (BWh, BSh, BWk) to sandstorm when windGain > 0.55', () => {
    for (const code of ['BWh', 'BSh', 'BWk'] as const) {
      expect(
        resolveTargetWeatherMode({
          climateCode: code,
          windGain: DESERT_SANDSTORM_WIND_THRESHOLD - 0.05,
        }),
      ).toBe('clear');

      expect(
        resolveTargetWeatherMode({
          climateCode: code,
          windGain: DESERT_SANDSTORM_WIND_THRESHOLD + 0.1,
        }),
      ).toBe('sandstorm');
    }
  });

  it('maps humid climates (Af, Am, Cfb, Cfa) to rain and storm_lightning (Lv.2+ only)', () => {
    for (const code of ['Af', 'Am', 'Cfb', 'Cfa'] as const) {
      expect(
        resolveTargetWeatherMode({
          climateCode: code,
          humidity: 0.65,
          tensionLevel: 0.1,
          mainHouseLevel: 2,
        }),
      ).toBe('rain');

      expect(
        resolveTargetWeatherMode({
          climateCode: code,
          humidity: 0.85,
          stormPressure: 0.72,
          mainHouseLevel: 2,
        }),
      ).toBe('storm_lightning');

      // Lv.1 calm visual guard downgrades intense storm to gentle rain
      expect(
        resolveTargetWeatherMode({
          climateCode: code,
          humidity: 0.9,
          stormPressure: 0.9,
          mainHouseLevel: 1,
        }),
      ).toBe('rain');
    }
  });

  it('suppresses weather in Hell mode, Underwater, and Orbital Space', () => {
    expect(
      resolveTargetWeatherMode({
        climateCode: 'Af',
        humidity: 0.95,
        stormPressure: 0.95,
        isHellModeActive: true,
      }),
    ).toBe('clear');

    expect(
      resolveTargetWeatherMode({
        climateCode: 'ET',
        nightIntensity: 0.9,
        isUnderwater: true,
      }),
    ).toBe('clear');

    expect(
      resolveTargetWeatherMode({
        climateCode: 'BWh',
        windGain: 0.95,
        isOrbitalSpace: true,
      }),
    ).toBe('clear');

    const state = createDynamicWeatherState();
    stepDynamicWeatherInPlace(
      { dtSeconds: 2.5, climateCode: 'ET', nightIntensity: 0.9, graphicsQuality: 'high' },
      state,
    );
    expect(state.auroraWeight).toBe(1);
    expect(state.auroraEnabled).toBe(true);

    stepDynamicWeatherInPlace(
      { dtSeconds: 0.016, climateCode: 'ET', nightIntensity: 0.9, isHellModeActive: true },
      state,
    );
    expect(state.isSuppressed).toBe(true);
    expect(state.auroraWeight).toBe(0);
    expect(state.activeParticleCount).toBe(0);
    expect(state.lightningFlashIntensity).toBe(0);

    stepDynamicWeatherInPlace(
      { dtSeconds: 0.016, climateCode: 'Af', humidity: 0.9, isUnderwater: true },
      state,
    );
    expect(state.isSuppressed).toBe(true);
    expect(state.rainWeight).toBe(0);
    expect(state.activeParticleCount).toBe(0);
  });

  it('performs smooth 2.5s Zero-Allocation transitions and clamps NaN / Infinity / negative dt', () => {
    const state = createDynamicWeatherState();
    const initialRef = state;

    // Step half the transition duration (1.25s of 2.5s) -> weight should be 0.5, no sudden jump to 1.0
    const returned = stepDynamicWeatherInPlace(
      {
        dtSeconds: WEATHER_TRANSITION_DURATION_SEC * 0.5,
        climateCode: 'BWh',
        windGain: 0.82,
        graphicsQuality: 'high',
        mainHouseLevel: 3,
      },
      state,
    );
    expect(returned).toBe(initialRef);
    expect(state.targetMode).toBe('sandstorm');
    expect(state.sandstormWeight).toBeCloseTo(0.5, 5);
    expect(state.rainWeight).toBe(0);

    // Complete remaining 1.25s -> converges cleanly to 1.0
    stepDynamicWeatherInPlace(
      {
        dtSeconds: WEATHER_TRANSITION_DURATION_SEC * 0.5,
        climateCode: 'BWh',
        windGain: 0.82,
        graphicsQuality: 'high',
        mainHouseLevel: 3,
      },
      state,
    );
    expect(state.sandstormWeight).toBeCloseTo(1.0, 5);

    // Hostile non-finite and negative dt inputs must never poison state with NaN or Infinity
    stepDynamicWeatherInPlace(
      {
        dtSeconds: Number.NaN,
        climateCode: 'Af',
        humidity: Number.POSITIVE_INFINITY,
        windGain: Number.NEGATIVE_INFINITY,
        nightIntensity: Number.NaN,
        tensionLevel: Number.NaN,
        mainHouseLevel: Number.NaN,
      },
      state,
    );
    expect(Number.isFinite(state.rainWeight)).toBe(true);
    expect(Number.isFinite(state.sandstormWeight)).toBe(true);
    expect(Number.isFinite(state.fogBoost)).toBe(true);
    expect(Number.isFinite(state.animTime)).toBe(true);
    expect(Number.isFinite(state.lightningFlashIntensity)).toBe(true);

    stepDynamicWeatherInPlace(
      {
        dtSeconds: -5,
        climateCode: 'ET',
        nightIntensity: 0.9,
      },
      state,
    );
    expect(state.animTime).toBeGreaterThanOrEqual(0);
    expect(state.auroraWeight).toBe(0); // negative dt clamped to 0, no backward jump
  });

  it('guarantees lightningFlashIntensity === 0 in prefersReducedMotion, low/Auto-Lite, Lv.1, and modal overlays', () => {
    const stepStorm = (overrides: Partial<Parameters<typeof stepDynamicWeatherInPlace>[0]>) => {
      const state = createDynamicWeatherState();
      // First ramp stormWeight up to 1.0 on high Lv.3
      stepDynamicWeatherInPlace(
        {
          dtSeconds: 2.5,
          climateCode: 'Af',
          humidity: 0.95,
          stormPressure: 0.95,
          mainHouseLevel: 3,
          graphicsQuality: 'high',
        },
        state,
      );
      // Align lightning timer near flash peak (~0.08s into 7.4s cycle)
      state.lightningTimerSec = 0.04;
      stepDynamicWeatherInPlace(
        {
          dtSeconds: 0.04,
          climateCode: 'Af',
          humidity: 0.95,
          stormPressure: 0.95,
          mainHouseLevel: 3,
          graphicsQuality: 'high',
          ...overrides,
        },
        state,
      );
      return state;
    };

    // Baseline high quality Lv.3 does produce a gentle capped lightning pulse
    const baseline = stepStorm({});
    expect(baseline.lightningFlashIntensity).toBeGreaterThan(0);
    expect(baseline.lightningFlashIntensity).toBeLessThanOrEqual(MAX_LIGHTNING_FLASH_INTENSITY);

    // prefersReducedMotion: strictly 0 lightning, 0 active precipitation particles
    const reduced = stepStorm({ prefersReducedMotion: true });
    expect(reduced.lightningFlashIntensity).toBe(0);
    expect(reduced.activeParticleCount).toBe(0);

    // graphicsQuality === 'low' and Auto-Lite: strictly 0 lightning and aurora disabled
    const lowQuality = stepStorm({ graphicsQuality: 'low' });
    expect(lowQuality.lightningFlashIntensity).toBe(0);
    expect(lowQuality.auroraEnabled).toBe(false);

    const autoLite = stepStorm({ isAutoLite: true });
    expect(autoLite.lightningFlashIntensity).toBe(0);
    expect(autoLite.auroraEnabled).toBe(false);

    // Lv.1 main house: strictly 0 lightning and 0 stormWeight
    const lv1 = stepStorm({ mainHouseLevel: 1 });
    expect(lv1.lightningFlashIntensity).toBe(0);
    expect(lv1.stormWeight).toBe(0);

    // Modal overlay open: strictly paused & 0 lightning / 0 active particles
    const modal = stepStorm({ isModalOverlayOpen: true });
    expect(modal.isSuppressed).toBe(true);
    expect(modal.lightningFlashIntensity).toBe(0);
    expect(modal.activeParticleCount).toBe(0);
  });

  it('enforces exact adaptive particle caps (high: 320, medium: 170, low/Auto-Lite: 70) and sensory wind normalization', () => {
    expect(resolveWeatherParticleCap('high', false)).toBe(WEATHER_PARTICLE_CAP_HIGH);
    expect(resolveWeatherParticleCap('high', false)).toBe(320);

    expect(resolveWeatherParticleCap('medium', false)).toBe(WEATHER_PARTICLE_CAP_MEDIUM);
    expect(resolveWeatherParticleCap('medium', false)).toBe(170);

    expect(resolveWeatherParticleCap('low', false)).toBe(WEATHER_PARTICLE_CAP_LOW);
    expect(resolveWeatherParticleCap('high', true)).toBe(WEATHER_PARTICLE_CAP_LOW);
    expect(resolveWeatherParticleCap('low', true)).toBe(70);

    for (const [quality, autoLite, expectedCap] of [
      ['high', false, 320],
      ['medium', false, 170],
      ['low', false, 70],
      ['high', true, 70],
    ] as const) {
      const state = createDynamicWeatherState();
      stepDynamicWeatherInPlace(
        {
          dtSeconds: 2.5,
          climateCode: 'Af',
          humidity: 0.9,
          graphicsQuality: quality,
          isAutoLite: autoLite,
          mainHouseLevel: 2,
        },
        state,
      );
      expect(state.particleCap).toBe(expectedCap);
      expect(state.activeParticleCount).toBe(expectedCap);
    }

    expect(normalizeSensoryWindToWeatherGain(0.065)).toBeCloseTo(1, 5);
    expect(normalizeSensoryWindToWeatherGain(0.04)).toBeGreaterThan(DESERT_SANDSTORM_WIND_THRESHOLD);
    expect(normalizeSensoryWindToWeatherGain(Number.NaN)).toBe(0);
  });

  it('freezes aurora wave timer in prefersReducedMotion and disables aurora in low/Auto-Lite', () => {
    const state = createDynamicWeatherState();
    stepDynamicWeatherInPlace(
      {
        dtSeconds: 2.5,
        climateCode: 'ET',
        nightIntensity: 0.85,
        graphicsQuality: 'high',
        prefersReducedMotion: true,
      },
      state,
    );
    expect(state.auroraWeight).toBe(1);
    expect(state.auroraEnabled).toBe(true);
    expect(state.auroraTime).toBe(0);
    expect(state.activeParticleCount).toBe(0);

    stepDynamicWeatherInPlace(
      {
        dtSeconds: 0.5,
        climateCode: 'ET',
        nightIntensity: 0.85,
        graphicsQuality: 'low',
      },
      state,
    );
    expect(state.auroraEnabled).toBe(false);
  });
});
