import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSharedAudioHapticController } from '../audioHapticConcurrencyEngine';
import { createLivingBiomeFaunaState } from '../livingBiomeFaunaEngine';
import { createLivingDayNightPaletteState, setDayNightTargetHour } from '../livingDayNightPaletteEngine';
import { createLivingForestGroveState } from '../livingForestGroveEngine';
import { createLivingSoilMoistureState } from '../livingSoilMoistureEngine';
import { createLivingTerrainGrid } from '../livingTerrainGridEngine';
import { createLivingWaterFlowState, setLivingWaterDepth, stepLivingWaterFlow } from '../livingWaterFlowEngine';
import {
  createTerraformingAmbientAudioOutput,
  createTerraformingAmbientAudioState,
  computeDiurnalBirdFactor01,
  computeDistanceProximity01,
  computeGreeneryRatio,
  disposeTerraformingAmbientAudio,
  getTerraformingAmbientAudioRuntimeSnapshot,
  resolveBirdChirpPhraseSpec,
  stepTerraformingAmbientAudioInPlace,
  syncTerraformingAmbientAudioRuntime,
  TERRAFORMING_AMBIENT_AUDIO_SCHEMA_VERSION,
} from '../terraformingAmbientAudioEngine';
import {
  disposeTerraformingTactileAudioEngine,
  ensureTerraformingAudioBusContext,
  getTerraformingAudioBusContext,
  setTerraformingAudioPreferences,
} from '../terraformingTactileAudioEngine';

function createMockAudioContext() {
  const createdOscillators: Array<{
    type: OscillatorType;
    frequency: {
      setValueAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }> = [];

  const createdBufferSources: Array<{
    buffer: AudioBuffer | null;
    loop: boolean;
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
      setTargetAtTime: ReturnType<typeof vi.fn>;
      linearRampToValueAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
      cancelScheduledValues: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  const createdFilters: Array<{
    type: BiquadFilterType;
    frequency: {
      setValueAtTime: ReturnType<typeof vi.fn>;
      setTargetAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    };
    Q: {
      setValueAtTime: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  let createdBufferCount = 0;

  class MockAudioContext {
    public state: AudioContextState = 'running';
    public currentTime = 2.0;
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
          setTargetAtTime: vi.fn(),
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

    public createBiquadFilter = vi.fn(() => {
      const filter = {
        type: 'lowpass' as BiquadFilterType,
        frequency: {
          setValueAtTime: vi.fn(),
          setTargetAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        Q: {
          setValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      createdFilters.push(filter);
      return filter;
    });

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
        loop: false,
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
    createdFilters,
    getCreatedBufferCount: () => createdBufferCount,
  };
}

function buildWaterfallWorld() {
  const grid = createLivingTerrainGrid({
    width: 12,
    height: 12,
    cellSize: 1.0,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 1,
  });

  // High plateau on x <= 5, steep drop at x = 6 down to lagoon on x >= 6
  for (let z = 0; z < grid.height; z += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const idx = z * grid.width + x;
      grid.heights[idx] = x <= 5 ? 6.0 : 1.0;
    }
  }

  const flow = createLivingWaterFlowState(grid);
  setLivingWaterDepth(flow, 5, 6, 0.8);
  setLivingWaterDepth(flow, 4, 6, 0.6);
  stepLivingWaterFlow(grid, flow, 0.08);

  const moisture = createLivingSoilMoistureState(grid);
  const forest = createLivingForestGroveState(grid);
  const fauna = createLivingBiomeFaunaState(grid);
  const dayNight = createLivingDayNightPaletteState('warm_day');
  setDayNightTargetHour(dayNight, 9.0, { immediate: true, disableAutoCycle: true });

  return { grid, flow, moisture, forest, fauna, dayNight };
}

describe('terraformingAmbientAudioEngine', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    disposeTerraformingAmbientAudio();
    disposeTerraformingTactileAudioEngine();
    const controller = getSharedAudioHapticController();
    controller.reset();
    controller.setThermalPreset('balanced');
    setTerraformingAudioPreferences({ muted: false, sfxVolume: 0.7, hapticsEnabled: true });
  });

  afterEach(() => {
    disposeTerraformingAmbientAudio();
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

  it('computes finite distance proximity attenuation and guards non-finite inputs', () => {
    expect(TERRAFORMING_AMBIENT_AUDIO_SCHEMA_VERSION).toBe(2);
    expect(computeDistanceProximity01(2, 7.5, 34)).toBe(1);
    expect(computeDistanceProximity01(7.5, 7.5, 34)).toBe(1);
    expect(computeDistanceProximity01(34, 7.5, 34)).toBe(0);
    expect(computeDistanceProximity01(50, 7.5, 34)).toBe(0);

    const mid = computeDistanceProximity01(20, 7.5, 34);
    expect(mid).toBeGreaterThan(0.3);
    expect(mid).toBeLessThan(0.7);

    expect(computeDistanceProximity01(Number.NaN, 7.5, 34)).toBe(0);
    expect(computeDistanceProximity01(Number.POSITIVE_INFINITY, 7.5, 34)).toBe(0);
    expect(computeDistanceProximity01(-4, 7.5, 34)).toBe(0);
  });

  it('scales greenery ratio from zero on barren terrain to rich lush canopy and follows diurnal bird curves', () => {
    const { grid, moisture, forest, fauna } = buildWaterfallWorld();

    const barren = computeGreeneryRatio(grid, moisture, forest, fauna);
    expect(barren.greenery01).toBe(0);
    expect(barren.greeneryPercent).toBe(0);

    moisture.floraCount = 24;
    moisture.lushCellCount = 30;
    forest.activeCount = 8;
    forest.matureCount = 5;
    fauna.songbirdCount = 4;

    const lush = computeGreeneryRatio(grid, moisture, forest, fauna);
    expect(lush.greenery01).toBeGreaterThan(0.5);
    expect(lush.greeneryPercent).toBeGreaterThan(50);
    expect(lush.greeneryPercent).toBeLessThanOrEqual(100);

    expect(computeGreeneryRatio(null, null, null, null)).toEqual({
      greenery01: 0,
      greeneryPercent: 0,
    });

    const morningBird = computeDiurnalBirdFactor01(7.5);
    const sunsetBird = computeDiurnalBirdFactor01(18.0);
    const midnightBird = computeDiurnalBirdFactor01(23.5);
    expect(morningBird).toBeGreaterThan(sunsetBird);
    expect(sunsetBird).toBeGreaterThan(midnightBird);
    expect(midnightBird).toBeCloseTo(0.06, 2);
    expect(computeDiurnalBirdFactor01(Number.NaN)).toBeGreaterThan(0.5);
  });

  it('builds deterministic thermal-aware songbird phrases', () => {
    const coolPhrase = resolveBirdChirpPhraseSpec(3, 0.8, 0.9, 'ultra_cool');
    const highPhrase = resolveBirdChirpPhraseSpec(3, 0.8, 0.9, 'high_quality');
    expect(coolPhrase.notes.length).toBe(2);
    expect(highPhrase.notes.length).toBe(4);
    expect(resolveBirdChirpPhraseSpec(3, 0.8, 0.9, 'high_quality')).toEqual(highPhrase);

    for (const note of highPhrase.notes) {
      expect(Number.isFinite(note.startFreqHz)).toBe(true);
      expect(Number.isFinite(note.peakFreqHz)).toBe(true);
      expect(Number.isFinite(note.endFreqHz)).toBe(true);
      expect(note.gain).toBeGreaterThan(0);
    }
  });

  it('attenuates waterfall volume with 3D camera distance and drives birdsong by greenery & time of day in-place', () => {
    const { grid, flow, moisture, forest, fauna, dayNight } = buildWaterfallWorld();
    const state = createTerraformingAmbientAudioState();
    const out = createTerraformingAmbientAudioOutput();

    // Camera right next to waterfall at x=5..6 (world ~ 0), z=6 (world ~ 0.5), y=4
    const nearRef = stepTerraformingAmbientAudioInPlace(
      state,
      grid,
      flow,
      moisture,
      forest,
      fauna,
      dayNight,
      0.5,
      4.5,
      0.5,
      100,
      0.016,
      out,
      { prefersReducedMotion: true, ambientVolumeOverride: 0.4 },
    );
    expect(nearRef).toBe(out);
    expect(out.waterfallProximity01).toBeGreaterThan(0.85);
    expect(out.waterfallGain).toBeGreaterThan(0.45);
    expect(out.greeneryPercent).toBe(0);
    expect(out.birdGain).toBe(0);
    expect(out.birdChirpTriggered).toBe(false);

    // Move camera far away -> waterfall gain drops to 0
    stepTerraformingAmbientAudioInPlace(
      state,
      grid,
      flow,
      moisture,
      forest,
      fauna,
      dayNight,
      42,
      30,
      42,
      250,
      0.016,
      out,
      { prefersReducedMotion: true, ambientVolumeOverride: 0.4 },
    );
    expect(out.waterfallProximity01).toBe(0);
    expect(out.waterfallGain).toBe(0);

    // Grow lush trees and flora near center, bring camera close during morning chorus -> birdsong activates and triggers chirp
    moisture.floraCount = 22;
    moisture.floraCellX[0] = 5;
    moisture.floraCellZ[0] = 5;
    moisture.lushCellCount = 26;
    forest.activeCount = 9;
    forest.matureCount = 6;
    forest.activeCellX[0] = 4;
    forest.activeCellZ[0] = 5;
    fauna.songbirdCount = 5;

    stepTerraformingAmbientAudioInPlace(
      state,
      grid,
      flow,
      moisture,
      forest,
      fauna,
      dayNight,
      -1.5,
      5.0,
      -0.5,
      2500,
      0.016,
      out,
      { prefersReducedMotion: true, ambientVolumeOverride: 0.4 },
    );
    expect(out.greeneryPercent).toBeGreaterThan(50);
    expect(out.birdGain).toBeGreaterThan(0.3);
    expect(out.birdChirpTriggered).toBe(true);
    expect(out.birdChirpGain).toBeGreaterThan(0);

    // Muted or hidden immediately silences all gains and suppresses chirps
    stepTerraformingAmbientAudioInPlace(
      state,
      grid,
      flow,
      moisture,
      forest,
      fauna,
      dayNight,
      -1.5,
      5.0,
      -0.5,
      6500,
      0.016,
      out,
      { mutedOverride: true, ambientVolumeOverride: 0.4 },
    );
    expect(out.waterfallGain).toBe(0);
    expect(out.streamGain).toBe(0);
    expect(out.birdGain).toBe(0);
    expect(out.birdChirpTriggered).toBe(false);
    expect(out.effectiveMasterAmbientGain).toBe(0);

    // Non-finite camera coordinates never inject NaN
    stepTerraformingAmbientAudioInPlace(
      state,
      grid,
      flow,
      moisture,
      forest,
      fauna,
      dayNight,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      6700,
      Number.NaN,
      out,
      { ambientVolumeOverride: 0.4 },
    );
    expect(Number.isFinite(out.waterfallGain)).toBe(true);
    expect(Number.isFinite(out.streamGain)).toBe(true);
    expect(Number.isFinite(out.birdGain)).toBe(true);
  });

  it('handles headless SSR safely without AudioContext', () => {
    Reflect.deleteProperty(globalThis, 'window');
    const out = createTerraformingAmbientAudioOutput();
    out.effectiveMasterAmbientGain = 0.3;
    const sync = syncTerraformingAmbientAudioRuntime(out, {
      mutedOverride: false,
      ambientVolumeOverride: 0.3,
    });
    expect(sync.active).toBe(false);
    expect(sync.reasonCode).toBe('NO_AUDIO_BUS');
  });

  it('reuses Phase 43 shared audio bus, avoids per-frame node leaks, honors mute & reduced motion, and disposes cleanly', () => {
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

    const { grid, flow, moisture, forest, fauna, dayNight } = buildWaterfallWorld();
    moisture.floraCount = 24;
    moisture.floraCellX[0] = 5;
    moisture.floraCellZ[0] = 5;
    moisture.lushCellCount = 28;
    forest.activeCount = 8;
    forest.matureCount = 5;
    forest.activeCellX[0] = 4;
    forest.activeCellZ[0] = 5;

    // Wake shared Phase 43 bus once
    const bus = ensureTerraformingAudioBusContext();
    expect(bus.ctx).not.toBeNull();
    expect(bus.masterGain).not.toBeNull();
    expect(getTerraformingAudioBusContext().ctx).toBe(bus.ctx);

    const state = createTerraformingAmbientAudioState();
    const out = createTerraformingAmbientAudioOutput();

    // Frame 1: builds persistent ambient graph once
    stepTerraformingAmbientAudioInPlace(
      state,
      grid,
      flow,
      moisture,
      forest,
      fauna,
      dayNight,
      0.5,
      4.5,
      0.5,
      200,
      0.016,
      out,
      { ambientVolumeOverride: 0.35, mutedOverride: false },
    );
    const sync1 = syncTerraformingAmbientAudioRuntime(out, {
      ambientVolumeOverride: 0.35,
      mutedOverride: false,
    });
    expect(sync1.active).toBe(true);
    expect(sync1.reasonCode).toBe('OK');
    expect(audioCtorSpy).toHaveBeenCalledTimes(1);
    expect(mock.getCreatedBufferCount()).toBe(1);
    expect(mock.createdBufferSources.length).toBe(1);
    expect(mock.createdBufferSources[0].loop).toBe(true);

    const initialFilterCount = mock.createdFilters.length;
    const initialGainCount = mock.createdGains.length;

    // Frame 2 (no bird chirp yet): zero new AudioNodes or buffers allocated
    stepTerraformingAmbientAudioInPlace(
      state,
      grid,
      flow,
      moisture,
      forest,
      fauna,
      dayNight,
      0.6,
      4.5,
      0.6,
      232,
      0.016,
      out,
      { ambientVolumeOverride: 0.35, mutedOverride: false, prefersReducedMotion: true },
    );
    const sync2 = syncTerraformingAmbientAudioRuntime(out, {
      ambientVolumeOverride: 0.35,
      mutedOverride: false,
      prefersReducedMotion: true,
    });
    expect(sync2.active).toBe(true);
    expect(mock.createdBufferSources.length).toBe(1);
    expect(mock.createdFilters.length).toBe(initialFilterCount);
    expect(mock.createdGains.length).toBe(initialGainCount);
    expect(mock.getCreatedBufferCount()).toBe(1);

    // Frame 3 past bird chirp cooldown: schedules melodic bird notes cleanly & cleans up onended
    stepTerraformingAmbientAudioInPlace(
      state,
      grid,
      flow,
      moisture,
      forest,
      fauna,
      dayNight,
      0.6,
      4.5,
      0.6,
      2600,
      0.016,
      out,
      { ambientVolumeOverride: 0.35, mutedOverride: false },
    );
    expect(out.birdChirpTriggered).toBe(true);
    const sync3 = syncTerraformingAmbientAudioRuntime(out, {
      ambientVolumeOverride: 0.35,
      mutedOverride: false,
    });
    expect(sync3.birdChirpScheduled).toBe(true);
    expect(getTerraformingAmbientAudioRuntimeSnapshot().activeBirdOscillatorCount).toBeGreaterThan(0);

    // Fire onended on scheduled bird oscillators
    for (let i = 1; i < mock.createdOscillators.length; i += 1) {
      mock.createdOscillators[i].onended?.();
    }
    expect(getTerraformingAmbientAudioRuntimeSnapshot().activeBirdOscillatorCount).toBe(0);

    // Mute silences immediately
    const mutedSync = syncTerraformingAmbientAudioRuntime(out, { mutedOverride: true });
    expect(mutedSync.active).toBe(false);
    expect(mutedSync.reasonCode).toBe('MUTED');

    // Full deterministic dispose stops looping noise + LFO and releases graph
    disposeTerraformingAmbientAudio();
    disposeTerraformingTactileAudioEngine();
    const snap = getTerraformingAmbientAudioRuntimeSnapshot();
    expect(snap.active).toBe(false);
    expect(snap.hasNoiseSource).toBe(false);
    expect(snap.hasBuffer).toBe(false);
    expect(mock.createdBufferSources[0].stop).toHaveBeenCalled();
    expect(mock.createdBufferSources[0].disconnect).toHaveBeenCalled();
  });
});
