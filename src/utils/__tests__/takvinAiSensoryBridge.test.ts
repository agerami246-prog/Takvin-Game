import { describe, expect, it, vi } from 'vitest';
import {
  clampFinite,
  createSensoryRenderState,
  mapSensorySignalToRenderStateInto,
  MAX_SENSORY_ATMOSPHERE_TINT_BLEND,
  MAX_SENSORY_FOG_DENSITY,
  MAX_SENSORY_OBLIVION_GAIN,
  MAX_SENSORY_PRECIP_GAIN,
  MAX_SENSORY_WIND_GAIN,
  MIN_SENSORY_FOG_FAR_MUL,
  MIN_SENSORY_FOG_NEAR_MUL,
  OBLIVION_PULSE_THRESHOLD,
  parseHexColorRgbInto,
  SENSORY_PRECIP_MAX_INSTANCES_COOL,
  SENSORY_PRECIP_MAX_INSTANCES_WARM,
} from '../takvinAiSensoryBridge';
import {
  createSensoryAudioController,
  disposeSensoryAmbienceAudio,
  updateSensoryAmbienceAudio,
} from '../gameAudioAndFeelEngine';
import type { SensoryFeedbackSignal } from '../takvinAi/types';

function makeSignal(overrides: Partial<SensoryFeedbackSignal> = {}): SensoryFeedbackSignal {
  return {
    tensionLevel: 0.4,
    biomeShiftRatio: 0.25,
    nesyanPresence: 0.2,
    dominantClimateId: 30, // X_MAGMA
    fogDensity: 0.36,
    precipType: 'ash',
    precipIntensity: 0.78,
    atmosphereTintHex: '#d95b2b',
    atmosphereTintBlendWeight: 0.21,
    audioAmbienceKey: 'ambience_volcanic_rumble',
    ...overrides,
  };
}

function createMockAudioContext() {
  const stopCalls = { buffer: 0, osc: 0 };
  const disconnectCalls = { total: 0 };
  const paramEvents: Array<{ kind: string; val: number }> = [];

  const makeParam = (initial = 0) => ({
    value: initial,
    setValueAtTime: vi.fn((val: number) => {
      paramEvents.push({ kind: 'set', val });
    }),
    setTargetAtTime: vi.fn((val: number) => {
      paramEvents.push({ kind: 'target', val });
    }),
    exponentialRampToValueAtTime: vi.fn((val: number) => {
      paramEvents.push({ kind: 'exp', val });
    }),
    linearRampToValueAtTime: vi.fn((val: number) => {
      paramEvents.push({ kind: 'lin', val });
    }),
    cancelScheduledValues: vi.fn(),
  });

  const makeNode = () => ({
    connect: vi.fn(),
    disconnect: vi.fn(() => {
      disconnectCalls.total += 1;
    }),
  });

  const gains: Array<ReturnType<typeof makeParam>> = [];
  const filters: Array<{ type: string; frequency: ReturnType<typeof makeParam>; Q: ReturnType<typeof makeParam> }> = [];
  const oscs: Array<{ type: string; frequency: ReturnType<typeof makeParam> }> = [];

  const ctx = {
    currentTime: 1.5,
    sampleRate: 44100,
    state: 'running',
    destination: makeNode(),
    createBuffer: vi.fn(() => ({
      sampleRate: 44100,
      getChannelData: () => new Float32Array(256),
    })),
    createBufferSource: vi.fn(() => ({
      ...makeNode(),
      buffer: null,
      loop: false,
      start: vi.fn(),
      stop: vi.fn(() => {
        stopCalls.buffer += 1;
      }),
    })),
    createBiquadFilter: vi.fn(() => {
      const f = {
        ...makeNode(),
        type: 'lowpass',
        frequency: makeParam(400),
        Q: makeParam(1),
      };
      filters.push(f);
      return f;
    }),
    createGain: vi.fn(() => {
      const g = {
        ...makeNode(),
        gain: makeParam(0),
      };
      gains.push(g.gain);
      return g;
    }),
    createOscillator: vi.fn(() => {
      const o = {
        ...makeNode(),
        type: 'sine',
        frequency: makeParam(440),
        start: vi.fn(),
        stop: vi.fn(() => {
          stopCalls.osc += 1;
        }),
      };
      oscs.push(o);
      return o;
    }),
    resume: vi.fn(() => Promise.resolve()),
  };

  return {
    ctx: ctx as unknown as AudioContext,
    raw: ctx,
    stopCalls,
    disconnectCalls,
    gains,
    filters,
    oscs,
    paramEvents,
  };
}

describe('takvinAiSensoryBridge', () => {
  it('guards NaN, Infinity, -Infinity, and malformed hex colors safely', () => {
    expect(clampFinite(NaN, 0, 1, 0.25)).toBe(0.25);
    expect(clampFinite(Infinity, 0, 1, 0.25)).toBe(0.25);
    expect(clampFinite(-Infinity, 0, 1, 0.25)).toBe(0.25);
    expect(clampFinite(2.5, 0, 1, 0.25)).toBe(1);
    expect(clampFinite(-5, 0, 1, 0.25)).toBe(0);

    const rgb = { r: 0, g: 0, b: 0 };
    parseHexColorRgbInto('#ff8000', rgb);
    expect(rgb.r).toBeCloseTo(1, 3);
    expect(rgb.g).toBeCloseTo(128 / 255, 3);
    expect(rgb.b).toBeCloseTo(0, 3);

    parseHexColorRgbInto('#0f0', rgb);
    expect(rgb.r).toBeCloseTo(0, 3);
    expect(rgb.g).toBeCloseTo(1, 3);
    expect(rgb.b).toBeCloseTo(0, 3);

    parseHexColorRgbInto('not-a-color', rgb, 0.2, 0.4, 0.6);
    expect(rgb.r).toBeCloseTo(0.2, 3);
    expect(rgb.g).toBeCloseTo(0.4, 3);
    expect(rgb.b).toBeCloseTo(0.6, 3);

    const out = createSensoryRenderState();
    const result = mapSensorySignalToRenderStateInto(
      makeSignal({
        tensionLevel: Number.NaN,
        biomeShiftRatio: Number.POSITIVE_INFINITY,
        nesyanPresence: Number.NEGATIVE_INFINITY,
        dominantClimateId: Number.NaN,
        fogDensity: Number.POSITIVE_INFINITY,
        precipType: 'invalid_precip' as unknown as SensoryFeedbackSignal['precipType'],
        precipIntensity: Number.NaN,
        atmosphereTintHex: '###invalid',
        atmosphereTintBlendWeight: Number.POSITIVE_INFINITY,
        audioAmbienceKey: '',
      }),
      { dtSeconds: Number.NaN, lerpRate: Number.POSITIVE_INFINITY, effectiveMainHouseLevel: 3 },
      out,
    );

    expect(result).toBe(out);
    expect(Number.isFinite(out.tensionLevel)).toBe(true);
    expect(Number.isFinite(out.biomeShiftRatio)).toBe(true);
    expect(Number.isFinite(out.nesyanPresence)).toBe(true);
    expect(Number.isFinite(out.atmosphereTintBlendWeight)).toBe(true);
    expect(out.atmosphereTintBlendWeight).toBeGreaterThanOrEqual(0);
    expect(out.atmosphereTintBlendWeight).toBeLessThanOrEqual(MAX_SENSORY_ATMOSPHERE_TINT_BLEND);
    expect(Number.isFinite(out.fogDensity)).toBe(true);
    expect(Number.isFinite(out.fogNearMultiplier)).toBe(true);
    expect(Number.isFinite(out.fogFarMultiplier)).toBe(true);
    expect(out.precipType).toBe('none');
    expect(out.precipActive).toBe(false);
    expect(out.precipIntensity).toBe(0);
    expect(out.precipParticleCount).toBe(0);
    expect(Number.isFinite(out.windGain)).toBe(true);
    expect(Number.isFinite(out.precipGain)).toBe(true);
    expect(Number.isFinite(out.oblivionPulseGain)).toBe(true);
    expect(Number.isFinite(out.oblivionPulseHz)).toBe(true);
  });

  it('strictly caps atmosphereTintBlendWeight <= 0.22 and keeps fog within readable village limits', () => {
    const out = createSensoryRenderState();
    mapSensorySignalToRenderStateInto(
      makeSignal({
        dominantClimateId: 30, // X_MAGMA
        tensionLevel: 1.0,
        fogDensity: 1.0,
        atmosphereTintBlendWeight: 0.99,
      }),
      { effectiveMainHouseLevel: 5, thermalTier: 'cool' },
      out,
    );

    expect(out.atmosphereTintBlendWeight).toBe(MAX_SENSORY_ATMOSPHERE_TINT_BLEND);
    expect(out.atmosphereTintBlendWeight).toBeLessThanOrEqual(0.22);
    expect(out.fogDensity).toBeLessThanOrEqual(MAX_SENSORY_FOG_DENSITY);
    expect(out.fogNearMultiplier).toBeGreaterThanOrEqual(MIN_SENSORY_FOG_NEAR_MUL);
    expect(out.fogNearMultiplier).toBeLessThanOrEqual(1);
    expect(out.fogFarMultiplier).toBeGreaterThanOrEqual(MIN_SENSORY_FOG_FAR_MUL);
    expect(out.fogFarMultiplier).toBeLessThanOrEqual(1);
  });

  it('mutates output in-place with zero-allocation exponential smoothing', () => {
    const out = createSensoryRenderState();
    const signal = makeSignal({
      atmosphereTintBlendWeight: 0.22,
      tensionLevel: 0.9,
      fogDensity: 0.4,
      precipType: 'rain',
      precipIntensity: 0.8,
      nesyanPresence: 0.85,
    });

    const firstRef = mapSensorySignalToRenderStateInto(
      signal,
      { dtSeconds: 1 / 60, lerpRate: 2.5, effectiveMainHouseLevel: 3, thermalTier: 'cool' },
      out,
    );
    expect(firstRef).toBe(out);
    const step1Blend = out.atmosphereTintBlendWeight;
    expect(step1Blend).toBeGreaterThan(0);
    expect(step1Blend).toBeLessThan(0.22);

    for (let i = 0; i < 120; i += 1) {
      const nextRef = mapSensorySignalToRenderStateInto(
        signal,
        { dtSeconds: 1 / 60, lerpRate: 2.5, effectiveMainHouseLevel: 3, thermalTier: 'cool' },
        out,
      );
      expect(nextRef).toBe(out);
      expect(out.atmosphereTintBlendWeight).toBeLessThanOrEqual(0.22);
    }

    expect(out.atmosphereTintBlendWeight).toBeGreaterThan(step1Blend);
    expect(out.atmosphereTintBlendWeight).toBeCloseTo(0.22, 2);
  });

  it('suppresses precipitation on prefersReducedMotion, thermalTier === hot, modal open, Lv.1, orbital, hell, and underwater', () => {
    const activeSignal = makeSignal({
      precipType: 'rain',
      precipIntensity: 0.9,
      tensionLevel: 0.8,
      nesyanPresence: 0.9,
    });

    const cases: Array<[string, Parameters<typeof mapSensorySignalToRenderStateInto>[1]]> = [
      ['prefersReducedMotion', { prefersReducedMotion: true, effectiveMainHouseLevel: 3, thermalTier: 'cool' }],
      ['thermalTier hot', { thermalTier: 'hot', effectiveMainHouseLevel: 3 }],
      ['isModalOverlayOpen', { isModalOverlayOpen: true, effectiveMainHouseLevel: 3, thermalTier: 'cool' }],
      ['Lv.1 calm start', { effectiveMainHouseLevel: 1, thermalTier: 'cool' }],
      ['orbital space', { isOrbitalSpace: true, effectiveMainHouseLevel: 3, thermalTier: 'cool' }],
      ['hell mode', { isHellMode: true, effectiveMainHouseLevel: 3, thermalTier: 'cool' }],
      ['underwater', { isUnderwater: true, effectiveMainHouseLevel: 3, thermalTier: 'cool' }],
    ];

    for (const [label, opts] of cases) {
      const out = createSensoryRenderState();
      mapSensorySignalToRenderStateInto(activeSignal, opts, out);
      expect(out.precipType, label).toBe('none');
      expect(out.precipActive, label).toBe(false);
      expect(out.precipIntensity, label).toBe(0);
      expect(out.precipParticleCount, label).toBe(0);
      expect(out.precipGain, label).toBe(0);
    }
  });

  it('enables bounded single-draw-call precipitation counts per climate type and thermal tier', () => {
    const out = createSensoryRenderState();
    const types: Array<SensoryFeedbackSignal['precipType']> = ['rain', 'snow', 'ash', 'ether'];

    for (const precipType of types) {
      mapSensorySignalToRenderStateInto(
        makeSignal({ precipType, precipIntensity: 1.0 }),
        { effectiveMainHouseLevel: 4, thermalTier: 'cool' },
        out,
      );
      expect(out.precipActive).toBe(true);
      expect(out.precipType).toBe(precipType);
      expect(out.precipParticleCount).toBe(SENSORY_PRECIP_MAX_INSTANCES_COOL);

      mapSensorySignalToRenderStateInto(
        makeSignal({ precipType, precipIntensity: 1.0 }),
        { effectiveMainHouseLevel: 4, thermalTier: 'warm' },
        out,
      );
      expect(out.precipParticleCount).toBe(SENSORY_PRECIP_MAX_INSTANCES_WARM);
    }
  });

  it('computes audio parameters and triggers oblivion pulse only above threshold', () => {
    const out = createSensoryRenderState();

    // Below threshold => oblivion pulse strictly silent
    mapSensorySignalToRenderStateInto(
      makeSignal({
        nesyanPresence: OBLIVION_PULSE_THRESHOLD - 0.05,
        precipType: 'rain',
        precipIntensity: 0.7,
        fogDensity: 0.3,
      }),
      { effectiveMainHouseLevel: 3, thermalTier: 'cool' },
      out,
    );
    expect(out.oblivionPulseGain).toBe(0);
    expect(out.windGain).toBeGreaterThan(0);
    expect(out.windGain).toBeLessThanOrEqual(MAX_SENSORY_WIND_GAIN);
    expect(out.precipGain).toBeGreaterThan(0);
    expect(out.precipGain).toBeLessThanOrEqual(MAX_SENSORY_PRECIP_GAIN);

    // Above threshold => subtle sub-bass pulse active
    mapSensorySignalToRenderStateInto(
      makeSignal({ nesyanPresence: 0.92, precipType: 'ether', precipIntensity: 0.6 }),
      { effectiveMainHouseLevel: 3, thermalTier: 'cool' },
      out,
    );
    expect(out.oblivionPulseGain).toBeGreaterThan(0);
    expect(out.oblivionPulseGain).toBeLessThanOrEqual(MAX_SENSORY_OBLIVION_GAIN);
    expect(out.oblivionPulseHz).toBeGreaterThanOrEqual(42);
    expect(out.oblivionPulseHz).toBeLessThanOrEqual(68);
  });

  it('decays gracefully when signal is null/undefined', () => {
    const out = createSensoryRenderState();
    mapSensorySignalToRenderStateInto(
      makeSignal({ precipType: 'rain', precipIntensity: 0.8, nesyanPresence: 0.9 }),
      { effectiveMainHouseLevel: 3, thermalTier: 'cool' },
      out,
    );
    expect(out.hasSignal).toBe(true);
    expect(out.atmosphereTintBlendWeight).toBeGreaterThan(0);

    mapSensorySignalToRenderStateInto(null, { effectiveMainHouseLevel: 3, thermalTier: 'cool' }, out);
    expect(out.hasSignal).toBe(false);
    expect(out.atmosphereTintBlendWeight).toBe(0);
    expect(out.fogDensity).toBe(0);
    expect(out.precipActive).toBe(false);
    expect(out.windGain).toBe(0);
    expect(out.precipGain).toBe(0);
    expect(out.oblivionPulseGain).toBe(0);
  });

  it('WebAudio controller handles missing AudioContext, mute state, mock updates, and deterministic dispose()', () => {
    // 1. Safe no-op in Vitest/SSR without AudioContext
    expect(() => updateSensoryAmbienceAudio(makeSignal(), { effectiveMainHouseLevel: 3 })).not.toThrow();
    expect(() => disposeSensoryAmbienceAudio()).not.toThrow();

    // 2. Explicit null AudioContext returns false cleanly
    const noCtxCtrl = createSensoryAudioController({
      getAudioContext: () => null,
      isMuted: () => false,
      getAmbientVolume: () => 0.3,
    });
    expect(noCtxCtrl.update(makeSignal(), { effectiveMainHouseLevel: 3, thermalTier: 'cool' })).toBe(false);
    expect(noCtxCtrl.isActive()).toBe(false);
    noCtxCtrl.dispose();

    // 3. Muted prevents creating audio nodes & silences active graph
    let muted = true;
    const mock = createMockAudioContext();
    const ctrl = createSensoryAudioController({
      getAudioContext: () => mock.ctx,
      isMuted: () => muted,
      getAmbientVolume: () => 0.25,
      allowStartWithoutGesture: true,
    });

    expect(ctrl.update(makeSignal(), { effectiveMainHouseLevel: 3, thermalTier: 'cool' })).toBe(false);
    expect(ctrl.isActive()).toBe(false);
    expect(mock.raw.createBufferSource).not.toHaveBeenCalled();

    // 4. Unmute starts wind, precip, and oblivion pulse nodes cleanly
    muted = false;
    expect(
      ctrl.update(
        makeSignal({ precipType: 'rain', precipIntensity: 0.85, nesyanPresence: 0.9 }),
        { effectiveMainHouseLevel: 3, thermalTier: 'cool' },
      ),
    ).toBe(true);
    expect(ctrl.isActive()).toBe(true);
    expect(mock.raw.createBufferSource).toHaveBeenCalledTimes(2); // wind + precip
    expect(mock.raw.createOscillator).toHaveBeenCalledTimes(2); // pulse + LFO
    expect(mock.filters[1].type).toBe('bandpass'); // rain filter

    // Switch climate precip type reconfigures filter without recreating nodes
    ctrl.update(
      makeSignal({ precipType: 'snow', precipIntensity: 0.7, nesyanPresence: 0.1 }),
      { effectiveMainHouseLevel: 3, thermalTier: 'cool' },
    );
    expect(mock.raw.createBufferSource).toHaveBeenCalledTimes(2);
    expect(mock.filters[1].type).toBe('lowpass'); // snow filter

    // Mute silences gains immediately
    muted = true;
    expect(ctrl.update(makeSignal(), { effectiveMainHouseLevel: 3, thermalTier: 'cool' })).toBe(false);
    // Gains were targeted back to 0
    expect(mock.gains.some((g) => g.setTargetAtTime.mock.calls.some((c) => c[0] === 0))).toBe(true);

    // Deterministic dispose stops and disconnects every node
    ctrl.dispose();
    expect(ctrl.isActive()).toBe(false);
    expect(mock.stopCalls.buffer).toBe(2);
    expect(mock.stopCalls.osc).toBe(2);
    expect(mock.disconnectCalls.total).toBeGreaterThanOrEqual(11);

    // Idempotent second dispose
    ctrl.dispose();
    expect(mock.stopCalls.buffer).toBe(2);
  });
});
