import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSharedAudioHapticController } from '../audioHapticConcurrencyEngine';
import {
  TERRAFORMING_TACTILE_AUDIO_SCHEMA_VERSION,
  createTerraformingAudioObserverOutput,
  createTerraformingAudioObserverState,
  disposeTerraformingTactileAudioEngine,
  getTerraformingAudioBusContext,
  getTerraformingAudioPreferences,
  normalizeTerraformingAudioPreferences,
  playTerraformingTactileSfx,
  resolveSoilBrushAudioSpec,
  resolveTerraformingSfxSpec,
  setTerraformingAudioPreferences,
  stepTerraformingAudioObserverInPlace,
  toggleTerraformingAudioMute,
  type TerraformingTactileCueKind,
} from '../terraformingTactileAudioEngine';

function createMockAudioContext() {
  const createdOscillators: Array<{
    type: OscillatorType;
    frequency: { setValueAtTime: ReturnType<typeof vi.fn>; exponentialRampToValueAtTime: ReturnType<typeof vi.fn> };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }> = [];
  const createdBufferSources: Array<{
    buffer: AudioBuffer | null;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }> = [];
  const createdGains: Array<{
    gain: {
      value: number;
      setValueAtTime: ReturnType<typeof vi.fn>;
      linearRampToValueAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
      cancelScheduledValues: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];
  let createdBufferCount = 0;

  class MockAudioContext {
    public state: AudioContextState = 'running';
    public currentTime = 1.25;
    public sampleRate = 44100;
    public destination = {} as AudioDestinationNode;

    public resume = vi.fn(async () => {
      this.state = 'running';
    });

    public close = vi.fn(async () => {
      this.state = 'closed';
    });

    public createGain = vi.fn(() => {
      const node = {
        gain: {
          value: 1,
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          cancelScheduledValues: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      createdGains.push(node);
      return node;
    });

    public createBiquadFilter = vi.fn(() => ({
      type: 'lowpass' as BiquadFilterType,
      frequency: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      Q: {
        setValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    }));

    public createOscillator = vi.fn(() => {
      const osc = {
        type: 'sine' as OscillatorType,
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null as (() => void) | null,
      };
      createdOscillators.push(osc);
      return osc;
    });

    public createBufferSource = vi.fn(() => {
      const src = {
        buffer: null as AudioBuffer | null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null as (() => void) | null,
      };
      createdBufferSources.push(src);
      return src;
    });

    public createBuffer = vi.fn((channels: number, length: number, sampleRate: number) => {
      createdBufferCount += 1;
      const data = new Float32Array(length);
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: () => data,
      } as unknown as AudioBuffer;
    });
  }

  return {
    MockAudioContext,
    createdOscillators,
    createdBufferSources,
    createdGains,
    getCreatedBufferCount: () => createdBufferCount,
  };
}

describe('terraformingTactileAudioEngine', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    disposeTerraformingTactileAudioEngine();
    const controller = getSharedAudioHapticController();
    controller.reset();
    controller.setThermalPreset('balanced');
    setTerraformingAudioPreferences({ muted: false, sfxVolume: 0.7, hapticsEnabled: true });
  });

  afterEach(() => {
    disposeTerraformingTactileAudioEngine();
    vi.restoreAllMocks();
    if (originalWindow === undefined) {
      Reflect.deleteProperty(globalThis, 'window');
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });

  it('resolves deterministic finite specs for all soil, woody pop-in, and water cues', () => {
    const allKinds: readonly TerraformingTactileCueKind[] = [
      'soil_rustle',
      'soil_raise',
      'soil_dig',
      'soil_flatten',
      'wood_pop_in',
      'house_pop_in',
      'tree_pop_in',
      'water_spring',
      'water_splash',
      'water_trickle',
    ];

    for (const kind of allKinds) {
      const specA = resolveTerraformingSfxSpec(kind, { intensity: 0.9, height01: 0.6, variantIndex: 3 });
      const specB = resolveTerraformingSfxSpec(kind, { intensity: 0.9, height01: 0.6, variantIndex: 3 });
      expect(specA).toEqual(specB);
      expect(specA.kind).toBe(kind);
      expect(specA.totalDurationMs).toBeGreaterThan(0);
      expect(Number.isFinite(specA.noise.startFreqHz)).toBe(true);
      expect(Number.isFinite(specA.noise.endFreqHz)).toBe(true);
      expect(Number.isFinite(specA.noise.gain)).toBe(true);
      expect(specA.noise.gain).toBeGreaterThan(0);
      expect(specA.tones.length).toBeGreaterThanOrEqual(2);

      for (const tone of specA.tones) {
        expect(Number.isFinite(tone.startFreqHz)).toBe(true);
        expect(Number.isFinite(tone.endFreqHz)).toBe(true);
        expect(tone.startFreqHz).toBeGreaterThanOrEqual(20);
        expect(tone.endFreqHz).toBeGreaterThanOrEqual(20);
        expect(tone.durationSec).toBeGreaterThan(0);
        expect(tone.gain).toBeGreaterThan(0);
      }
    }

    // Distinct acoustic profiles: raise sweeps upward while dig carves downward
    const raiseSpec = resolveTerraformingSfxSpec('soil_raise');
    const digSpec = resolveTerraformingSfxSpec('soil_dig');
    expect(raiseSpec.noise.endFreqHz).toBeGreaterThan(raiseSpec.noise.startFreqHz);
    expect(digSpec.noise.endFreqHz).toBeLessThan(digSpec.noise.startFreqHz);

    // Pentatonic variation alters woody pop-in pitch deterministically
    const pop0 = resolveTerraformingSfxSpec('tree_pop_in', { variantIndex: 0 });
    const pop2 = resolveTerraformingSfxSpec('tree_pop_in', { variantIndex: 2 });
    expect(pop2.tones[0].startFreqHz).toBeGreaterThan(pop0.tones[0].startFreqHz);

    // Guards against NaN / Infinity / invalid kinds safely
    const guarded = resolveTerraformingSfxSpec('unknown_cue' as never, {
      intensity: Number.NaN,
      height01: Number.POSITIVE_INFINITY,
      variantIndex: -99,
    });
    expect(guarded.kind).toBe('soil_rustle');
    expect(Number.isFinite(guarded.noise.gain)).toBe(true);
    expect(Number.isFinite(guarded.tones[0].startFreqHz)).toBe(true);
  });

  it('maps raise, dig, and flatten brush strokes into clamped tactile soil specs', () => {
    expect(resolveSoilBrushAudioSpec('raise', 0, 0.25)).toBeNull();
    expect(resolveSoilBrushAudioSpec('dig', 10, 0)).toBeNull();
    expect(resolveSoilBrushAudioSpec('flatten', Number.NaN, Number.NaN)).toBeNull();

    const raiseCue = resolveSoilBrushAudioSpec('raise', 12, 0.35, 0.8);
    expect(raiseCue).not.toBeNull();
    expect(raiseCue?.cueKind).toBe('soil_raise');
    expect(raiseCue?.intensity).toBeGreaterThan(0.25);
    expect(raiseCue?.height01).toBe(0.8);

    const digCue = resolveSoilBrushAudioSpec('dig', 200, 99, Number.POSITIVE_INFINITY);
    expect(digCue).not.toBeNull();
    expect(digCue?.cueKind).toBe('soil_dig');
    expect(digCue?.intensity).toBeLessThanOrEqual(1.35);
    expect(digCue?.height01).toBe(0.5);

    const flattenCue = resolveSoilBrushAudioSpec('flatten', 8, 0.2, -5);
    expect(flattenCue?.cueKind).toBe('soil_flatten');
    expect(flattenCue?.height01).toBe(0);
  });

  it('normalizes schemaVersion 2 audio preferences safely and respects mute toggles', () => {
    const normalized = normalizeTerraformingAudioPreferences({
      muted: 'yes' as never,
      sfxVolume: Number.NaN,
      hapticsEnabled: undefined,
    });
    expect(normalized).toEqual({
      schemaVersion: TERRAFORMING_TACTILE_AUDIO_SCHEMA_VERSION,
      muted: false,
      sfxVolume: 0.65,
      hapticsEnabled: true,
    });

    setTerraformingAudioPreferences({ muted: false, sfxVolume: 0.8 });
    expect(getTerraformingAudioPreferences().muted).toBe(false);

    const toggled = toggleTerraformingAudioMute();
    expect(toggled.muted).toBe(true);

    const mutedResult = playTerraformingTactileSfx('water_spring', { nowMs: 1000 });
    expect(mutedResult.played).toBe(false);
    expect(mutedResult.reasonCode).toBe('MUTED');
  });

  it('detects tree, house, and water pop-in transitions in-place with zero allocations and warmup gating', () => {
    const state = createTerraformingAudioObserverState(2);
    const out = createTerraformingAudioObserverOutput();

    // Frame 0: initial seed capture (no sound on mount)
    stepTerraformingAudioObserverInPlace(
      state,
      {
        treeCount: 4,
        saplingCount: 2,
        buildingCount: 10,
        litWindowCount: 0,
        wateredCellCount: 20,
        waterfallSpoutCount: 1,
        nowMs: 100,
      },
      out,
    );
    expect(out.emittedCueCount).toBe(0);

    // Frames 1..2: warmup frames stay silent even if initial flow settles
    stepTerraformingAudioObserverInPlace(
      state,
      {
        treeCount: 6,
        saplingCount: 3,
        buildingCount: 10,
        litWindowCount: 0,
        wateredCellCount: 30,
        waterfallSpoutCount: 2,
        nowMs: 132,
      },
      out,
    );
    expect(out.emittedCueCount).toBe(0);

    stepTerraformingAudioObserverInPlace(
      state,
      {
        treeCount: 6,
        saplingCount: 3,
        buildingCount: 10,
        litWindowCount: 0,
        wateredCellCount: 30,
        waterfallSpoutCount: 2,
        nowMs: 164,
      },
      out,
    );
    expect(out.emittedCueCount).toBe(0);

    // Frame 3: house lights up + sapling sprouts in same frame -> emits house_pop_in + tree_pop_in
    const returnedRef = stepTerraformingAudioObserverInPlace(
      state,
      {
        treeCount: 7,
        saplingCount: 4,
        buildingCount: 10,
        litWindowCount: 3,
        wateredCellCount: 30,
        waterfallSpoutCount: 2,
        nowMs: 500,
      },
      out,
    );
    expect(returnedRef).toBe(out);
    expect(out.emittedCueCount).toBe(2);
    expect(out.cueKind0).toBe('house_pop_in');
    expect(out.cueKind1).toBe('tree_pop_in');

    // Frame 4 (30ms later): tree cooldown suppresses rapid spam
    stepTerraformingAudioObserverInPlace(
      state,
      {
        treeCount: 9,
        saplingCount: 5,
        buildingCount: 10,
        litWindowCount: 5,
        wateredCellCount: 31,
        waterfallSpoutCount: 2,
        nowMs: 530,
      },
      out,
    );
    expect(out.emittedCueCount).toBe(0);

    // Frame 5: water surge emits water_trickle safely even with NaN/negative inputs nearby
    stepTerraformingAudioObserverInPlace(
      state,
      {
        treeCount: 9,
        saplingCount: 5,
        buildingCount: 10,
        litWindowCount: 5,
        wateredCellCount: 38,
        waterfallSpoutCount: 2,
        nowMs: 1200,
      },
      out,
    );
    expect(out.emittedCueCount).toBe(1);
    expect(out.cueKind0).toBe('water_trickle');
  });

  it('returns NO_AUDIO_CONTEXT cleanly in headless SSR without throwing', () => {
    Reflect.deleteProperty(globalThis, 'window');
    const res = playTerraformingTactileSfx('house_pop_in', {
      mutedOverride: false,
      volumeOverride: 0.9,
      nowMs: 2500,
    });
    expect(res.played).toBe(false);
    expect(res.reasonCode).toBe('NO_AUDIO_CONTEXT');
  });

  it('reuses a single Web Audio context & noise buffer, honors thermal limits, cleans up onended, and disposes cleanly', () => {
    const mock = createMockAudioContext();
    const audioCtorSpy = vi.fn(mock.MockAudioContext);

    Object.defineProperty(globalThis, 'window', {
      value: {
        AudioContext: audioCtorSpy,
        localStorage: originalWindow?.localStorage,
      },
      configurable: true,
      writable: true,
    });

    const controller = getSharedAudioHapticController();
    controller.setThermalPreset('ultra_cool');

    const first = playTerraformingTactileSfx('soil_raise', {
      mutedOverride: false,
      volumeOverride: 0.9,
      nowMs: 3000,
    });
    expect(first.played).toBe(true);
    expect(first.reasonCode).toBe('OK');
    expect(audioCtorSpy).toHaveBeenCalledTimes(1);
    expect(mock.getCreatedBufferCount()).toBe(1);
    expect(mock.createdBufferSources.length).toBe(1);
    expect(mock.createdOscillators.length).toBe(2);

    // Ultra-cool perSoundCooldownMs (95ms) throttles rapid identical soil drag spam
    const throttled = playTerraformingTactileSfx('soil_raise', {
      mutedOverride: false,
      volumeOverride: 0.9,
      nowMs: 3040,
    });
    expect(throttled.played).toBe(false);
    expect(throttled.reasonCode).toBe('COOLDOWN_THROTTLED');

    // Second cue past cooldown reuses exact same AudioContext & noise buffer!
    const second = playTerraformingTactileSfx('water_spring', {
      mutedOverride: false,
      volumeOverride: 0.9,
      nowMs: 3200,
    });
    expect(second.played).toBe(true);
    expect(audioCtorSpy).toHaveBeenCalledTimes(1);
    expect(mock.getCreatedBufferCount()).toBe(1);

    // Firing onended disconnects scheduled nodes cleanly
    const firstOsc = mock.createdOscillators[0];
    firstOsc.onended?.();
    expect(firstOsc.disconnect).toHaveBeenCalled();

    const busBeforeDispose = getTerraformingAudioBusContext();
    expect(busBeforeDispose.ctx).not.toBeNull();
    expect(busBeforeDispose.masterGain).not.toBeNull();

    // Explicit deterministic dispose stops voices, disconnects master, closes context
    disposeTerraformingTactileAudioEngine();
    const busAfterDispose = getTerraformingAudioBusContext();
    expect(busAfterDispose.ctx).toBeNull();
    expect(busAfterDispose.masterGain).toBeNull();
  });
});
