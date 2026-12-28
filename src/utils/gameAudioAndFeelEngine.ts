import {
  getSharedAudioHapticController,
  type AudioChannelKind,
} from './audioHapticConcurrencyEngine';
import {
  DEFAULT_HAPTIC_MIN_GAP_MS,
  createHapticCooldownState,
  shouldTriggerHapticInPlace,
  triggerSafeHaptic,
  type HapticPatternId,
} from './mobileFeedbackTooltipEngine';
import {
  createSensoryRenderState,
  mapSensorySignalToRenderStateInto,
  type MutableSensoryRenderState,
  type SensoryBridgeOptions,
} from './takvinAiSensoryBridge';
import type { PrecipType, SensoryFeedbackSignal } from './takvinAi/types';
import { playMicroSfx, type MicroSfxId } from './zzfxMicroSfxEngine';

export type GameSfxId =
  | 'ui_tap'
  | 'panel_open'
  | 'panel_close'
  | 'build_hammer'
  | 'coin_trade'
  | 'sword_clash'
  | 'magic_cast'
  | 'decree_horn'
  | 'ritual_chime'
  | 'victory_fanfare'
  | 'iran_prologue_ney'
  | 'iran_monument_built'
  | 'iran_literary_solved'
  | 'iran_nowruz_festival';

export type GameAmbientSceneId =
  | 'silent'
  | 'planet_peaceful'
  | 'laws_temple'
  | 'dungeon_deep'
  | 'hell_forge'
  | 'reincarnation_astral'
  | 'iranshahr_dawn';

export type IranShahrSfxCue =
  | 'iran_prologue_ney'
  | 'iran_monument_built'
  | 'iran_literary_solved'
  | 'iran_nowruz_festival';

export interface AudioFeelSettings {
  muted: boolean;
  sfxVolume: number;
  ambientVolume: number;
  hapticsEnabled: boolean;
}

export type MicroHapticStyle = 'light' | 'medium' | 'success';

const STORAGE_KEY = 'takvin_audio_feel_v1';
const MIN_EXP_GAIN = 0.0001;
const AMBIENT_CROSSFADE_SEC = 1.2;

const DEFAULT_SETTINGS: AudioFeelSettings = {
  muted: false,
  sfxVolume: 0.65,
  ambientVolume: 0.25,
  hapticsEnabled: true,
};

const GAME_SFX_META: Readonly<
  Record<GameSfxId, { readonly channel: AudioChannelKind; readonly durationMs: number; readonly priority: number }>
> = Object.freeze({
  ui_tap: { channel: 'ui', durationMs: 60, priority: 2 },
  panel_open: { channel: 'ui', durationMs: 165, priority: 3 },
  panel_close: { channel: 'ui', durationMs: 135, priority: 3 },
  coin_trade: { channel: 'ui', durationMs: 310, priority: 5 },
  build_hammer: { channel: 'sfx', durationMs: 160, priority: 6 },
  sword_clash: { channel: 'combat', durationMs: 185, priority: 5 },
  magic_cast: { channel: 'combat', durationMs: 440, priority: 6 },
  decree_horn: { channel: 'sfx', durationMs: 470, priority: 7 },
  ritual_chime: { channel: 'sfx', durationMs: 560, priority: 7 },
  victory_fanfare: { channel: 'sfx', durationMs: 750, priority: 9 },
  iran_prologue_ney: { channel: 'sfx', durationMs: 1180, priority: 7 },
  iran_monument_built: { channel: 'sfx', durationMs: 760, priority: 8 },
  iran_literary_solved: { channel: 'sfx', durationMs: 820, priority: 7 },
  iran_nowruz_festival: { channel: 'sfx', durationMs: 1080, priority: 9 },
});

// Pre-allocated Persian modal note tables (zero per-call allocations in playback paths)
// Root D3/D4 tuned near Dastgah Shur / Homayoun colorings for warm ney & santur timbre.
const IRAN_PROLOGUE_NEY_NOTES: readonly (readonly [number, number, number])[] = Object.freeze([
  [293.66, 0.08, 0.42], // D4
  [311.13, 0.42, 0.34], // Eb4 (atmospheric sigh)
  [392.0, 0.72, 0.46], // G4
]);
const IRAN_MONUMENT_NOTES: readonly (readonly [number, number, number])[] = Object.freeze([
  [293.66, 0.06, 0.24], // D4
  [369.99, 0.2, 0.26], // F#4
  [440.0, 0.36, 0.38], // A4
]);
const IRAN_LITERARY_SANTUR_NOTES: readonly (readonly [number, number, number])[] = Object.freeze([
  [440.0, 0.0, 0.34], // A4
  [523.25, 0.09, 0.36], // C5
  [587.33, 0.19, 0.42], // D5
  [739.99, 0.31, 0.48], // F#5
]);
const IRAN_NOWRUZ_NOTES: readonly (readonly [number, number, number])[] = Object.freeze([
  [293.66, 0.0, 0.26], // D4
  [369.99, 0.12, 0.26], // F#4
  [440.0, 0.24, 0.3], // A4
  [587.33, 0.38, 0.46], // D5
  [880.0, 0.54, 0.52], // A5
]);

const microHapticCooldownState = createHapticCooldownState();

function nowTimestampMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function syncSharedAudioSettings(settings: AudioFeelSettings): void {
  getSharedAudioHapticController().updateSettings({
    muted: settings.muted,
    sfx: settings.sfxVolume,
    ui: settings.sfxVolume,
    combat: settings.sfxVolume,
    ambient: settings.ambientVolume,
    hapticsEnabled: settings.hapticsEnabled,
  });
}

interface ActiveAmbientPad {
  sceneId: GameAmbientSceneId;
  masterGain: GainNode;
  baseGain: number;
  oscillators: OscillatorNode[];
  nodes: AudioNode[];
  disposeTimer: ReturnType<typeof setTimeout> | null;
  disposed: boolean;
}

interface AmbientScenePreset {
  frequencies: readonly number[];
  waveforms: readonly OscillatorType[];
  detunes: readonly number[];
  filterFreq: number;
  filterQ: number;
  lfoFreq: number;
  lfoDepth: number;
  baseGain: number;
}

const AMBIENT_PRESETS: Record<Exclude<GameAmbientSceneId, 'silent'>, AmbientScenePreset> = {
  planet_peaceful: {
    frequencies: [130.81, 196.0, 293.66, 329.63], // C3, G3, D4, E4 (warm Cadd9)
    waveforms: ['sine', 'sine', 'triangle', 'sine'],
    detunes: [0, -3, 4, 2],
    filterFreq: 680,
    filterQ: 0.7,
    lfoFreq: 0.11,
    lfoDepth: 90,
    baseGain: 0.095,
  },
  laws_temple: {
    frequencies: [146.83, 220.0, 293.66, 440.0], // D3, A3, D4, A4 (sacred fifths)
    waveforms: ['sine', 'triangle', 'sine', 'sine'],
    detunes: [0, 2, -2, 3],
    filterFreq: 860,
    filterQ: 1.0,
    lfoFreq: 0.08,
    lfoDepth: 110,
    baseGain: 0.085,
  },
  dungeon_deep: {
    frequencies: [73.42, 110.0, 130.81, 174.61], // D2, A2, C3, F3 (deep resonant Dm7)
    waveforms: ['sine', 'triangle', 'sine', 'triangle'],
    detunes: [-4, 3, -2, 5],
    filterFreq: 360,
    filterQ: 1.4,
    lfoFreq: 0.07,
    lfoDepth: 65,
    baseGain: 0.1,
  },
  hell_forge: {
    frequencies: [65.41, 98.0, 130.81, 155.56], // C2, G2, C3, Eb3 (dark smoldering drone)
    waveforms: ['sawtooth', 'triangle', 'sine', 'sawtooth'],
    detunes: [-6, 4, 0, 7],
    filterFreq: 280,
    filterQ: 1.8,
    lfoFreq: 0.16,
    lfoDepth: 75,
    baseGain: 0.075,
  },
  reincarnation_astral: {
    frequencies: [220.0, 329.63, 493.88, 659.25], // A3, E4, B4, E5 (ethereal suspended shimmer)
    waveforms: ['sine', 'sine', 'sine', 'triangle'],
    detunes: [-5, 5, -3, 6],
    filterFreq: 1400,
    filterQ: 0.8,
    lfoFreq: 0.14,
    lfoDepth: 220,
    baseGain: 0.07,
  },
  iranshahr_dawn: {
    frequencies: [146.83, 220.0, 293.66, 369.99], // D3, A3, D4, F#4 (warm Ney & modal drone)
    waveforms: ['sine', 'triangle', 'sine', 'sine'],
    detunes: [0, -2, 3, -3],
    filterFreq: 780,
    filterQ: 1.15,
    lfoFreq: 0.09,
    lfoDepth: 115,
    baseGain: 0.068,
  },
};

let cachedSettings: AudioFeelSettings | null = null;
let audioContext: AudioContext | null = null;
let sharedNoiseBuffer: AudioBuffer | null = null;
let desiredAmbientScene: GameAmbientSceneId = 'silent';
let activeAmbientPad: ActiveAmbientPad | null = null;
let hasUserGesture = false;
let gestureListenerAttached = false;

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function safeFreq(hz: number, fallback = 440): number {
  return clampFinite(hz, 20, 18000, fallback);
}

function safeGain(gain: number, fallback = MIN_EXP_GAIN): number {
  return clampFinite(gain, MIN_EXP_GAIN, 1, fallback);
}

function safeDuration(sec: number, fallback = 0.05): number {
  return clampFinite(sec, 0.005, 10, fallback);
}

function safeTime(ctx: AudioContext, offsetSec = 0): number {
  const base = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
  const offset = clampFinite(offsetSec, 0, 30, 0);
  return Math.max(0, base + offset);
}

function sanitizeSettings(raw: Partial<AudioFeelSettings> | null | undefined): AudioFeelSettings {
  const base = cachedSettings ?? DEFAULT_SETTINGS;
  return {
    muted: typeof raw?.muted === 'boolean' ? raw.muted : base.muted,
    sfxVolume: clampFinite(raw?.sfxVolume, 0, 1, base.sfxVolume),
    ambientVolume: clampFinite(raw?.ambientVolume, 0, 1, base.ambientVolume),
    hapticsEnabled:
      typeof raw?.hapticsEnabled === 'boolean' ? raw.hapticsEnabled : base.hapticsEnabled,
  };
}

function readSettingsFromStorage(): AudioFeelSettings {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_SETTINGS };
    }
    const obj = parsed as Partial<AudioFeelSettings>;
    return {
      muted: typeof obj.muted === 'boolean' ? obj.muted : DEFAULT_SETTINGS.muted,
      sfxVolume: clampFinite(obj.sfxVolume, 0, 1, DEFAULT_SETTINGS.sfxVolume),
      ambientVolume: clampFinite(obj.ambientVolume, 0, 1, DEFAULT_SETTINGS.ambientVolume),
      hapticsEnabled:
        typeof obj.hapticsEnabled === 'boolean'
          ? obj.hapticsEnabled
          : DEFAULT_SETTINGS.hapticsEnabled,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function persistSettingsToStorage(settings: AudioFeelSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function getAudioContextCtor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window &
    typeof globalThis & { webkitAudioContext?: new () => AudioContext };
  const ctor = win.AudioContext ?? win.webkitAudioContext;
  return typeof ctor === 'function' ? ctor : null;
}

function canAutoStartAudio(): boolean {
  if (hasUserGesture) return true;
  if (typeof navigator !== 'undefined') {
    const navWithActivation = navigator as Navigator & {
      userActivation?: { hasBeenActive?: boolean };
    };
    if (navWithActivation.userActivation?.hasBeenActive) {
      hasUserGesture = true;
      return true;
    }
  }
  return false;
}

function ensureAudioContext(fromUserGesture: boolean): AudioContext | null {
  if (fromUserGesture) {
    hasUserGesture = true;
  }
  if (!audioContext) {
    if (!canAutoStartAudio()) {
      return null;
    }
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    try {
      audioContext = new Ctor();
    } catch {
      return null;
    }
  }

  if (audioContext.state === 'suspended') {
    try {
      const resumePromise = audioContext.resume();
      if (resumePromise && typeof resumePromise.catch === 'function') {
        resumePromise.catch(() => {});
      }
    } catch {
      // Ignore autoplay restriction errors
    }
  }

  return audioContext;
}

function attachUserGestureUnlock(): void {
  if (gestureListenerAttached || typeof window === 'undefined') return;
  if (typeof window.addEventListener !== 'function') return;
  gestureListenerAttached = true;

  const onFirstGesture = (): void => {
    hasUserGesture = true;
    gestureListenerAttached = false;
    try {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('touchstart', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    } catch {
      // Ignore cleanup failures
    }

    const settings = getAudioFeelSettings();
    if (!settings.muted && settings.ambientVolume > 0 && desiredAmbientScene !== 'silent') {
      const ctx = ensureAudioContext(true);
      if (ctx) {
        applyAmbientScene(ctx, desiredAmbientScene, settings);
      }
    }
    if (!settings.muted && settings.ambientVolume > 0 && lastDesiredSensorySignal) {
      sharedSensoryAudioController.update(lastDesiredSensorySignal, lastDesiredSensoryOptions);
    }
  };

  try {
    window.addEventListener('pointerdown', onFirstGesture, { passive: true, once: true });
    window.addEventListener('touchstart', onFirstGesture, { passive: true, once: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true, once: true });
  } catch {
    gestureListenerAttached = false;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedNoiseBuffer;
  }
  try {
    const sampleRate = clampFinite(ctx.sampleRate, 8000, 96000, 44100);
    const length = Math.max(1, Math.floor(sampleRate * 0.45));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      channel[i] = Math.random() * 2 - 1;
    }
    sharedNoiseBuffer = buffer;
    return buffer;
  } catch {
    return null;
  }
}

function disconnectSafely(nodes: readonly AudioNode[]): void {
  for (const node of nodes) {
    try {
      node.disconnect();
    } catch {
      // Node already disconnected
    }
  }
}

function stopOscillatorSafely(osc: OscillatorNode): void {
  try {
    osc.stop();
  } catch {
    // Already stopped
  }
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    type: OscillatorType;
    startFreq: number;
    endFreq?: number;
    startOffset?: number;
    attack?: number;
    duration: number;
    peakGain: number;
    filterType?: BiquadFilterType;
    filterFreq?: number;
    filterEndFreq?: number;
    filterQ?: number;
    detune?: number;
  },
): void {
  const startTime = safeTime(ctx, opts.startOffset ?? 0);
  const duration = safeDuration(opts.duration, 0.1);
  const attack = Math.min(safeDuration(opts.attack ?? 0.008, 0.008), duration * 0.45);
  const stopTime = startTime + duration + 0.015;
  const startFreq = safeFreq(opts.startFreq);
  const endFreq = opts.endFreq !== undefined ? safeFreq(opts.endFreq, startFreq) : startFreq;
  const peak = safeGain(opts.peakGain, MIN_EXP_GAIN);

  if (peak <= MIN_EXP_GAIN * 1.1) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const nodes: AudioNode[] = [osc, gain];

  osc.type = opts.type;
  osc.frequency.setValueAtTime(startFreq, startTime);
  if (Math.abs(endFreq - startFreq) > 0.01) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
  }
  if (typeof opts.detune === 'number' && Number.isFinite(opts.detune)) {
    osc.detune.setValueAtTime(clampFinite(opts.detune, -1200, 1200, 0), startTime);
  }

  gain.gain.setValueAtTime(MIN_EXP_GAIN, startTime);
  gain.gain.linearRampToValueAtTime(peak, startTime + attack);
  gain.gain.exponentialRampToValueAtTime(MIN_EXP_GAIN, startTime + duration);

  if (opts.filterType && opts.filterFreq !== undefined) {
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    const fStart = safeFreq(opts.filterFreq, 1200);
    filter.frequency.setValueAtTime(fStart, startTime);
    if (opts.filterEndFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        safeFreq(opts.filterEndFreq, fStart),
        startTime + duration,
      );
    }
    filter.Q.setValueAtTime(clampFinite(opts.filterQ ?? 1, 0.1, 20, 1), startTime);
    osc.connect(filter);
    filter.connect(gain);
    nodes.push(filter);
  } else {
    osc.connect(gain);
  }

  gain.connect(ctx.destination);

  osc.onended = () => {
    disconnectSafely(nodes);
  };

  osc.start(startTime);
  osc.stop(stopTime);
}

function scheduleNoiseBurst(
  ctx: AudioContext,
  opts: {
    startOffset?: number;
    attack?: number;
    duration: number;
    peakGain: number;
    filterType: BiquadFilterType;
    startFreq: number;
    endFreq: number;
    filterQ?: number;
  },
): void {
  const buffer = getNoiseBuffer(ctx);
  if (!buffer) return;

  const startTime = safeTime(ctx, opts.startOffset ?? 0);
  const duration = safeDuration(opts.duration, 0.12);
  const attack = Math.min(safeDuration(opts.attack ?? 0.015, 0.015), duration * 0.45);
  const stopTime = startTime + duration + 0.015;
  const peak = safeGain(opts.peakGain, MIN_EXP_GAIN);

  if (peak <= MIN_EXP_GAIN * 1.1) return;

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType;
  const fStart = safeFreq(opts.startFreq, 800);
  const fEnd = safeFreq(opts.endFreq, fStart);
  filter.frequency.setValueAtTime(fStart, startTime);
  if (Math.abs(fEnd - fStart) > 0.5) {
    filter.frequency.exponentialRampToValueAtTime(fEnd, startTime + duration);
  }
  filter.Q.setValueAtTime(clampFinite(opts.filterQ ?? 1.2, 0.1, 20, 1.2), startTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(MIN_EXP_GAIN, startTime);
  gain.gain.linearRampToValueAtTime(peak, startTime + attack);
  gain.gain.exponentialRampToValueAtTime(MIN_EXP_GAIN, startTime + duration);

  const nodes: AudioNode[] = [src, filter, gain];
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  src.onended = () => {
    disconnectSafely(nodes);
  };

  src.start(startTime);
  src.stop(stopTime);
}

function disposeAmbientPadImmediately(pad: ActiveAmbientPad): void {
  if (pad.disposed) return;
  pad.disposed = true;
  if (pad.disposeTimer !== null) {
    clearTimeout(pad.disposeTimer);
    pad.disposeTimer = null;
  }
  for (const osc of pad.oscillators) {
    stopOscillatorSafely(osc);
  }
  disconnectSafely(pad.nodes);
}

function fadeOutAndDisposePad(ctx: AudioContext, pad: ActiveAmbientPad, fadeSec: number): void {
  if (pad.disposed) return;
  if (pad.disposeTimer !== null) {
    clearTimeout(pad.disposeTimer);
    pad.disposeTimer = null;
  }

  const now = safeTime(ctx, 0);
  const dur = safeDuration(fadeSec, AMBIENT_CROSSFADE_SEC);
  try {
    const currentVal = safeGain(pad.masterGain.gain.value, MIN_EXP_GAIN);
    pad.masterGain.gain.cancelScheduledValues(now);
    pad.masterGain.gain.setValueAtTime(currentVal, now);
    pad.masterGain.gain.exponentialRampToValueAtTime(MIN_EXP_GAIN, now + dur);
  } catch {
    disposeAmbientPadImmediately(pad);
    return;
  }

  pad.disposeTimer = setTimeout(() => {
    disposeAmbientPadImmediately(pad);
  }, Math.ceil((dur + 0.12) * 1000));
}

function createAmbientPad(
  ctx: AudioContext,
  sceneId: Exclude<GameAmbientSceneId, 'silent'>,
  ambientVolume: number,
): ActiveAmbientPad | null {
  const preset = AMBIENT_PRESETS[sceneId];
  const targetGain = safeGain(preset.baseGain * clampFinite(ambientVolume, 0, 1, 0), MIN_EXP_GAIN);
  if (targetGain <= MIN_EXP_GAIN * 1.1) {
    return null;
  }

  const now = safeTime(ctx, 0);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(safeFreq(preset.filterFreq, 600), now);
  filter.Q.setValueAtTime(clampFinite(preset.filterQ, 0.2, 12, 1), now);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(MIN_EXP_GAIN, now);
  masterGain.gain.exponentialRampToValueAtTime(targetGain, now + AMBIENT_CROSSFADE_SEC);

  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(clampFinite(preset.lfoFreq, 0.02, 4, 0.1), now);

  const lfoGain = ctx.createGain();
  lfoGain.gain.setValueAtTime(clampFinite(preset.lfoDepth, 0, 600, 60), now);

  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);

  const oscillators: OscillatorNode[] = [lfo];
  const nodes: AudioNode[] = [filter, masterGain, lfo, lfoGain];
  const voiceCount = Math.max(1, preset.frequencies.length);
  const perVoiceGain = safeGain(1 / voiceCount, 0.25);

  for (let i = 0; i < preset.frequencies.length; i += 1) {
    const osc = ctx.createOscillator();
    osc.type = preset.waveforms[i] ?? 'sine';
    osc.frequency.setValueAtTime(safeFreq(preset.frequencies[i], 220), now);
    osc.detune.setValueAtTime(clampFinite(preset.detunes[i] ?? 0, -50, 50, 0), now);

    const vGain = ctx.createGain();
    vGain.gain.setValueAtTime(perVoiceGain, now);

    osc.connect(vGain);
    vGain.connect(filter);
    osc.start(now);

    oscillators.push(osc);
    nodes.push(osc, vGain);
  }

  filter.connect(masterGain);
  masterGain.connect(ctx.destination);
  lfo.start(now);

  return {
    sceneId,
    masterGain,
    baseGain: preset.baseGain,
    oscillators,
    nodes,
    disposeTimer: null,
    disposed: false,
  };
}

function applyAmbientScene(
  ctx: AudioContext,
  sceneId: GameAmbientSceneId,
  settings: AudioFeelSettings,
): void {
  const allowAmbient = getSharedAudioHapticController().getThermalPolicy().allowAmbientLayer;
  const shouldPlay =
    allowAmbient &&
    sceneId !== 'silent' &&
    !settings.muted &&
    clampFinite(settings.ambientVolume, 0, 1, 0) > 0.001;

  if (!shouldPlay) {
    if (activeAmbientPad) {
      const oldPad = activeAmbientPad;
      activeAmbientPad = null;
      fadeOutAndDisposePad(ctx, oldPad, 0.8);
    }
    return;
  }

  if (activeAmbientPad && activeAmbientPad.sceneId === sceneId && !activeAmbientPad.disposed) {
    const now = safeTime(ctx, 0);
    const targetGain = safeGain(
      activeAmbientPad.baseGain * clampFinite(settings.ambientVolume, 0, 1, 0),
      MIN_EXP_GAIN,
    );
    try {
      const current = safeGain(activeAmbientPad.masterGain.gain.value, MIN_EXP_GAIN);
      activeAmbientPad.masterGain.gain.cancelScheduledValues(now);
      activeAmbientPad.masterGain.gain.setValueAtTime(current, now);
      activeAmbientPad.masterGain.gain.exponentialRampToValueAtTime(targetGain, now + 0.35);
    } catch {
      // Ignore audio param race
    }
    return;
  }

  if (activeAmbientPad) {
    const oldPad = activeAmbientPad;
    activeAmbientPad = null;
    fadeOutAndDisposePad(ctx, oldPad, AMBIENT_CROSSFADE_SEC);
  }

  try {
    activeAmbientPad = createAmbientPad(ctx, sceneId, settings.ambientVolume);
  } catch {
    activeAmbientPad = null;
  }
}

export function getAudioFeelSettings(): AudioFeelSettings {
  if (!cachedSettings) {
    cachedSettings = readSettingsFromStorage();
  }
  return { ...cachedSettings };
}

export function setAudioFeelSettings(patch: Partial<AudioFeelSettings>): AudioFeelSettings {
  if (!cachedSettings) {
    cachedSettings = readSettingsFromStorage();
  }
  const next = sanitizeSettings(patch);
  cachedSettings = next;
  persistSettingsToStorage(next);
  syncSharedAudioSettings(next);

  if (audioContext) {
    applyAmbientScene(audioContext, desiredAmbientScene, next);
  } else if (!next.muted && next.ambientVolume > 0 && desiredAmbientScene !== 'silent') {
    if (canAutoStartAudio()) {
      const ctx = ensureAudioContext(false);
      if (ctx) {
        applyAmbientScene(ctx, desiredAmbientScene, next);
      }
    } else {
      attachUserGestureUnlock();
    }
  }

  if (next.muted || next.ambientVolume <= 0.001) {
    sharedSensoryAudioController.silence();
  } else if (lastDesiredSensorySignal) {
    sharedSensoryAudioController.update(lastDesiredSensorySignal, lastDesiredSensoryOptions);
  }

  return { ...next };
}

export function playGameSfx(sfxId: GameSfxId): void {
  const settings = getAudioFeelSettings();
  const rawVol = clampFinite(settings.sfxVolume, 0, 1, 0);
  if (settings.muted || rawVol <= 0.001) return;

  syncSharedAudioSettings(settings);
  const controller = getSharedAudioHapticController();
  const meta = GAME_SFX_META[sfxId] ?? GAME_SFX_META.ui_tap;
  const decision = controller.requestPlayback({
    soundId: `game_${sfxId}`,
    channel: meta.channel,
    durationMs: meta.durationMs,
    nowMs: nowTimestampMs(),
    priority: meta.priority,
  });
  if (!decision.allowed || decision.effectiveGain <= 0.001) return;

  const vol = decision.effectiveGain;

  const ctx = ensureAudioContext(true);
  if (!ctx) return;

  // If an ambient scene was queued before the first user gesture, gently start it now.
  if (
    desiredAmbientScene !== 'silent' &&
    controller.getThermalPolicy().allowAmbientLayer &&
    (!activeAmbientPad || activeAmbientPad.sceneId !== desiredAmbientScene) &&
    settings.ambientVolume > 0.001
  ) {
    applyAmbientScene(ctx, desiredAmbientScene, settings);
  }

  try {
    switch (sfxId) {
      case 'ui_tap': {
        playMicroSfx('ui_click', { audioContext: ctx, muted: settings.muted, gain: 0.45 * vol });
        scheduleTone(ctx, {
          type: 'sine',
          startFreq: 680,
          endFreq: 420,
          attack: 0.003,
          duration: 0.048,
          peakGain: 0.16 * vol,
        });
        scheduleTone(ctx, {
          type: 'triangle',
          startFreq: 1320,
          endFreq: 880,
          attack: 0.002,
          duration: 0.024,
          peakGain: 0.055 * vol,
        });
        break;
      }

      case 'panel_open': {
        scheduleNoiseBurst(ctx, {
          attack: 0.025,
          duration: 0.16,
          peakGain: 0.09 * vol,
          filterType: 'bandpass',
          startFreq: 420,
          endFreq: 1450,
          filterQ: 1.6,
        });
        scheduleTone(ctx, {
          type: 'sine',
          startFreq: 260,
          endFreq: 520,
          attack: 0.02,
          duration: 0.14,
          peakGain: 0.075 * vol,
        });
        break;
      }

      case 'panel_close': {
        scheduleNoiseBurst(ctx, {
          attack: 0.015,
          duration: 0.13,
          peakGain: 0.08 * vol,
          filterType: 'bandpass',
          startFreq: 1200,
          endFreq: 360,
          filterQ: 1.6,
        });
        scheduleTone(ctx, {
          type: 'sine',
          startFreq: 460,
          endFreq: 220,
          attack: 0.01,
          duration: 0.11,
          peakGain: 0.065 * vol,
        });
        break;
      }

      case 'build_hammer': {
        playMicroSfx('build_thud', { audioContext: ctx, muted: settings.muted, gain: 0.5 * vol });
        // Warm wooden thump
        scheduleTone(ctx, {
          type: 'triangle',
          startFreq: 210,
          endFreq: 72,
          attack: 0.003,
          duration: 0.11,
          peakGain: 0.28 * vol,
        });
        // Crisp anvil/hammer metallic ring
        scheduleTone(ctx, {
          type: 'sine',
          startFreq: 1480,
          endFreq: 1360,
          attack: 0.002,
          duration: 0.15,
          peakGain: 0.09 * vol,
        });
        scheduleTone(ctx, {
          type: 'triangle',
          startFreq: 2240,
          endFreq: 2110,
          attack: 0.002,
          duration: 0.08,
          peakGain: 0.05 * vol,
        });
        // Short percussive strike transient
        scheduleNoiseBurst(ctx, {
          attack: 0.002,
          duration: 0.032,
          peakGain: 0.14 * vol,
          filterType: 'bandpass',
          startFreq: 1100,
          endFreq: 520,
          filterQ: 1.4,
        });
        break;
      }

      case 'coin_trade': {
        playMicroSfx('coin_chime', { audioContext: ctx, muted: settings.muted, gain: 0.42 * vol });
        // Two bright metallic coin chimes (B5 -> E6) with airy shimmer
        scheduleTone(ctx, {
          type: 'sine',
          startFreq: 987.77,
          endFreq: 992,
          startOffset: 0,
          attack: 0.003,
          duration: 0.14,
          peakGain: 0.15 * vol,
        });
        scheduleTone(ctx, {
          type: 'triangle',
          startFreq: 1975.53,
          startOffset: 0,
          attack: 0.003,
          duration: 0.09,
          peakGain: 0.055 * vol,
        });
        scheduleTone(ctx, {
          type: 'sine',
          startFreq: 1318.51,
          endFreq: 1326,
          startOffset: 0.065,
          attack: 0.003,
          duration: 0.24,
          peakGain: 0.17 * vol,
        });
        scheduleTone(ctx, {
          type: 'sine',
          startFreq: 2637.02,
          startOffset: 0.065,
          attack: 0.004,
          duration: 0.18,
          peakGain: 0.06 * vol,
        });
        break;
      }

      case 'sword_clash': {
        // Sharp blade swipe
        scheduleNoiseBurst(ctx, {
          attack: 0.004,
          duration: 0.12,
          peakGain: 0.19 * vol,
          filterType: 'highpass',
          startFreq: 1800,
          endFreq: 4200,
          filterQ: 1.8,
        });
        // Metallic clang partials
        scheduleTone(ctx, {
          type: 'sawtooth',
          startFreq: 1680,
          endFreq: 1120,
          attack: 0.002,
          duration: 0.14,
          peakGain: 0.08 * vol,
          filterType: 'bandpass',
          filterFreq: 2400,
          filterEndFreq: 1500,
          filterQ: 4.0,
        });
        scheduleTone(ctx, {
          type: 'triangle',
          startFreq: 2890,
          endFreq: 2410,
          startOffset: 0.006,
          attack: 0.002,
          duration: 0.17,
          peakGain: 0.075 * vol,
        });
        break;
      }

      case 'magic_cast': {
        // Mystical harmonic chord shimmer (D4, A4, E5, F#5)
        const notes = [293.66, 440.0, 659.25, 739.99];
        for (let i = 0; i < notes.length; i += 1) {
          const base = notes[i];
          scheduleTone(ctx, {
            type: i % 2 === 0 ? 'sine' : 'triangle',
            startFreq: base * 0.96,
            endFreq: base * 1.02,
            startOffset: i * 0.032,
            attack: 0.028,
            duration: 0.34,
            peakGain: (0.095 - i * 0.012) * vol,
            filterType: 'lowpass',
            filterFreq: 2600,
            filterEndFreq: 1200,
          });
        }
        scheduleNoiseBurst(ctx, {
          attack: 0.03,
          duration: 0.22,
          peakGain: 0.045 * vol,
          filterType: 'bandpass',
          startFreq: 900,
          endFreq: 2800,
          filterQ: 2.4,
        });
        break;
      }

      case 'decree_horn': {
        // Warm brass fifth (G3 + D4)
        scheduleTone(ctx, {
          type: 'sawtooth',
          startFreq: 196.0,
          endFreq: 197.5,
          attack: 0.045,
          duration: 0.42,
          peakGain: 0.13 * vol,
          filterType: 'lowpass',
          filterFreq: 480,
          filterEndFreq: 1050,
          filterQ: 1.2,
        });
        scheduleTone(ctx, {
          type: 'sawtooth',
          startFreq: 293.66,
          endFreq: 295.0,
          startOffset: 0.025,
          attack: 0.05,
          duration: 0.44,
          peakGain: 0.11 * vol,
          filterType: 'lowpass',
          filterFreq: 560,
          filterEndFreq: 1250,
          filterQ: 1.1,
          detune: 4,
        });
        scheduleTone(ctx, {
          type: 'triangle',
          startFreq: 196.0,
          attack: 0.035,
          duration: 0.38,
          peakGain: 0.09 * vol,
        });
        break;
      }

      case 'ritual_chime': {
        // Pure resonant bell harmonics with shimmer tail
        const partials: readonly [number, number, number][] = [
          [523.25, 0.15, 0.55],
          [1046.5, 0.08, 0.42],
          [1567.98, 0.055, 0.34],
          [2637.02, 0.03, 0.26],
        ];
        for (const [freq, gainMul, dur] of partials) {
          scheduleTone(ctx, {
            type: 'sine',
            startFreq: freq,
            attack: 0.005,
            duration: dur,
            peakGain: gainMul * vol,
          });
        }
        break;
      }

      case 'victory_fanfare': {
        playMicroSfx('level_up', { audioContext: ctx, muted: settings.muted, gain: 0.45 * vol });
        // Bright uplifting triad + octave fanfare (C5, E5, G5, C6)
        const steps: readonly [number, number, number][] = [
          [523.25, 0.0, 0.16],
          [659.25, 0.09, 0.16],
          [783.99, 0.18, 0.2],
          [1046.5, 0.28, 0.46],
        ];
        for (const [freq, offset, dur] of steps) {
          scheduleTone(ctx, {
            type: 'triangle',
            startFreq: freq,
            startOffset: offset,
            attack: 0.012,
            duration: dur,
            peakGain: 0.13 * vol,
            filterType: 'lowpass',
            filterFreq: 2400,
          });
          scheduleTone(ctx, {
            type: 'sine',
            startFreq: freq * 0.5,
            startOffset: offset,
            attack: 0.016,
            duration: dur,
            peakGain: 0.07 * vol,
          });
        }
        // Subtle crowning shimmer
        scheduleTone(ctx, {
          type: 'sine',
          startFreq: 1567.98,
          startOffset: 0.3,
          attack: 0.02,
          duration: 0.4,
          peakGain: 0.055 * vol,
        });
        break;
      }

      case 'iran_prologue_ney': {
        // Gentle low Daf pulse ("tom") opening the prologue
        scheduleTone(ctx, {
          type: 'sine',
          startFreq: 118,
          endFreq: 68,
          startOffset: 0,
          attack: 0.01,
          duration: 0.24,
          peakGain: 0.16 * vol,
        });
        scheduleNoiseBurst(ctx, {
          startOffset: 0.02,
          attack: 0.05,
          duration: 0.36,
          peakGain: 0.032 * vol,
          filterType: 'bandpass',
          startFreq: 780,
          endFreq: 1120,
          filterQ: 3.2,
        });
        // Warm breathy Ney phrases
        for (let i = 0; i < IRAN_PROLOGUE_NEY_NOTES.length; i += 1) {
          const note = IRAN_PROLOGUE_NEY_NOTES[i];
          scheduleTone(ctx, {
            type: 'triangle',
            startFreq: note[0] * 0.992,
            endFreq: note[0],
            startOffset: note[1],
            attack: 0.065,
            duration: note[2],
            peakGain: 0.09 * vol,
            filterType: 'lowpass',
            filterFreq: 1350,
            filterEndFreq: 980,
            filterQ: 1.4,
          });
          scheduleTone(ctx, {
            type: 'sine',
            startFreq: note[0] * 2,
            startOffset: note[1],
            attack: 0.08,
            duration: note[2] * 0.85,
            peakGain: 0.024 * vol,
          });
        }
        break;
      }

      case 'iran_monument_built': {
        // Soft Daf double-beat ("tom" + lighter "bak")
        scheduleTone(ctx, {
          type: 'sine',
          startFreq: 126,
          endFreq: 70,
          startOffset: 0,
          attack: 0.006,
          duration: 0.19,
          peakGain: 0.2 * vol,
        });
        scheduleTone(ctx, {
          type: 'triangle',
          startFreq: 255,
          endFreq: 160,
          startOffset: 0.16,
          attack: 0.004,
          duration: 0.11,
          peakGain: 0.11 * vol,
        });
        scheduleNoiseBurst(ctx, {
          startOffset: 0.16,
          attack: 0.004,
          duration: 0.045,
          peakGain: 0.06 * vol,
          filterType: 'bandpass',
          startFreq: 1400,
          endFreq: 760,
          filterQ: 1.8,
        });
        for (let i = 0; i < IRAN_MONUMENT_NOTES.length; i += 1) {
          const note = IRAN_MONUMENT_NOTES[i];
          scheduleTone(ctx, {
            type: 'triangle',
            startFreq: note[0],
            startOffset: note[1],
            attack: 0.025,
            duration: note[2],
            peakGain: 0.105 * vol,
            filterType: 'lowpass',
            filterFreq: 1900,
          });
        }
        break;
      }

      case 'iran_literary_solved': {
        // Delicate Santur/Setar shimmer + light Daf whisper
        scheduleTone(ctx, {
          type: 'sine',
          startFreq: 132,
          endFreq: 84,
          startOffset: 0,
          attack: 0.008,
          duration: 0.16,
          peakGain: 0.11 * vol,
        });
        for (let i = 0; i < IRAN_LITERARY_SANTUR_NOTES.length; i += 1) {
          const note = IRAN_LITERARY_SANTUR_NOTES[i];
          scheduleTone(ctx, {
            type: 'triangle',
            startFreq: note[0],
            startOffset: note[1],
            attack: 0.006,
            duration: note[2],
            peakGain: (0.1 - i * 0.014) * vol,
            filterType: 'lowpass',
            filterFreq: 2600,
          });
          scheduleTone(ctx, {
            type: 'sine',
            startFreq: note[0] * 2,
            startOffset: note[1],
            attack: 0.005,
            duration: note[2] * 0.65,
            peakGain: 0.026 * vol,
          });
        }
        break;
      }

      case 'iran_nowruz_festival': {
        // Festive Daf cadence + uplifting Persian modal ascent
        scheduleTone(ctx, {
          type: 'sine',
          startFreq: 122,
          endFreq: 68,
          startOffset: 0,
          attack: 0.006,
          duration: 0.22,
          peakGain: 0.19 * vol,
        });
        scheduleTone(ctx, {
          type: 'triangle',
          startFreq: 280,
          endFreq: 185,
          startOffset: 0.18,
          attack: 0.004,
          duration: 0.12,
          peakGain: 0.1 * vol,
        });
        scheduleTone(ctx, {
          type: 'sine',
          startFreq: 128,
          endFreq: 72,
          startOffset: 0.36,
          attack: 0.006,
          duration: 0.2,
          peakGain: 0.15 * vol,
        });
        for (let i = 0; i < IRAN_NOWRUZ_NOTES.length; i += 1) {
          const note = IRAN_NOWRUZ_NOTES[i];
          scheduleTone(ctx, {
            type: i % 2 === 0 ? 'triangle' : 'sine',
            startFreq: note[0],
            startOffset: note[1],
            attack: 0.022,
            duration: note[2],
            peakGain: 0.105 * vol,
            filterType: 'lowpass',
            filterFreq: 2400,
          });
        }
        break;
      }
    }
  } catch {
    // Gracefully ignore audio node errors in constrained environments
  }
}

export function setAmbientAudioScene(sceneId: GameAmbientSceneId): void {
  desiredAmbientScene = sceneId;
  const settings = getAudioFeelSettings();
  syncSharedAudioSettings(settings);
  const allowAmbient = getSharedAudioHapticController().getThermalPolicy().allowAmbientLayer;

  if (!allowAmbient || sceneId === 'silent' || settings.muted || settings.ambientVolume <= 0.001) {
    if (audioContext) {
      applyAmbientScene(audioContext, 'silent', settings);
    } else if (activeAmbientPad) {
      const oldPad = activeAmbientPad;
      activeAmbientPad = null;
      disposeAmbientPadImmediately(oldPad);
    }
    return;
  }

  if (audioContext) {
    applyAmbientScene(audioContext, sceneId, settings);
    return;
  }

  if (canAutoStartAudio()) {
    const ctx = ensureAudioContext(false);
    if (ctx) {
      applyAmbientScene(ctx, sceneId, settings);
    }
  } else {
    attachUserGestureUnlock();
  }
}

export function triggerMicroHaptic(style: MicroHapticStyle = 'light'): void {
  const settings = getAudioFeelSettings();
  syncSharedAudioSettings(settings);
  const policy = getSharedAudioHapticController().getThermalPolicy();
  if (!settings.hapticsEnabled || !policy.allowHaptics) return;

  const gapMs = Math.max(DEFAULT_HAPTIC_MIN_GAP_MS, policy.perSoundCooldownMs);
  if (!shouldTriggerHapticInPlace(microHapticCooldownState, nowTimestampMs(), gapMs, true)) {
    return;
  }

  const pattern: HapticPatternId = style === 'light' ? 'tap' : 'confirm';
  triggerSafeHaptic(pattern, { enabled: true });
}

/**
 * Strictly gated playback helper for Iran-Shahr traditional synthesized cues.
 * Guarantees no Iranian motif plays on non-Iran-Shahr planets or when muted/in jsdom.
 */
export function playIranShahrSfx(cue: IranShahrSfxCue, isIranShahrActive: boolean): boolean {
  if (!isIranShahrActive) return false;
  const settings = getAudioFeelSettings();
  if (settings.muted || clampFinite(settings.sfxVolume, 0, 1, 0) <= 0.001) return false;
  playGameSfx(cue);
  return true;
}

/* -------------------------------------------------------------------------- */
/* TakvinAI Sensory Climate & Oblivion Tension WebAudio Controller            */
/* -------------------------------------------------------------------------- */

interface ActiveSensoryAudioGraph {
  ctx: AudioContext;
  windSrc: AudioBufferSourceNode;
  windFilter: BiquadFilterNode;
  windGain: GainNode;
  precipSrc: AudioBufferSourceNode;
  precipFilter: BiquadFilterNode;
  precipGain: GainNode;
  pulseOsc: OscillatorNode;
  pulseLfo: OscillatorNode;
  pulseLfoGain: GainNode;
  pulseGain: GainNode;
  masterGain: GainNode;
  nodes: AudioNode[];
  lastPrecipType: PrecipType;
  disposed: boolean;
}

export interface SensoryAudioControllerOptions {
  getAudioContext?: () => AudioContext | null;
  isMuted?: () => boolean;
  getAmbientVolume?: () => number;
  allowStartWithoutGesture?: boolean;
}

export interface SensoryAudioController {
  update: (
    signal: SensoryFeedbackSignal | null | undefined,
    options?: SensoryBridgeOptions | null,
  ) => boolean;
  silence: () => void;
  dispose: () => void;
  isActive: () => boolean;
  getLastState: () => Readonly<MutableSensoryRenderState>;
}

function setParamSmooth(
  param: AudioParam | undefined,
  value: number,
  now: number,
  timeConstant = 0.25,
): void {
  if (!param) return;
  const safeVal = Number.isFinite(value) ? Math.max(0, value) : 0;
  try {
    if (typeof param.setTargetAtTime === 'function') {
      param.setTargetAtTime(safeVal, now, timeConstant);
    } else if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(safeVal, now);
    } else {
      param.value = safeVal;
    }
  } catch {
    // Ignore audio param race in restricted environments
  }
}

function configurePrecipFilter(
  filter: BiquadFilterNode,
  precipType: PrecipType,
  now: number,
): void {
  switch (precipType) {
    case 'rain':
      filter.type = 'bandpass';
      setParamSmooth(filter.frequency, 1850, now, 0.3);
      setParamSmooth(filter.Q, 0.85, now, 0.3);
      break;
    case 'snow':
      filter.type = 'lowpass';
      setParamSmooth(filter.frequency, 620, now, 0.35);
      setParamSmooth(filter.Q, 0.7, now, 0.35);
      break;
    case 'ash':
      filter.type = 'bandpass';
      setParamSmooth(filter.frequency, 460, now, 0.35);
      setParamSmooth(filter.Q, 1.15, now, 0.35);
      break;
    case 'ether':
      filter.type = 'bandpass';
      setParamSmooth(filter.frequency, 1120, now, 0.4);
      setParamSmooth(filter.Q, 2.4, now, 0.4);
      break;
    default:
      filter.type = 'lowpass';
      setParamSmooth(filter.frequency, 400, now, 0.3);
      setParamSmooth(filter.Q, 0.7, now, 0.3);
      break;
  }
}

function disposeSensoryGraph(graph: ActiveSensoryAudioGraph): void {
  if (graph.disposed) return;
  graph.disposed = true;
  try {
    graph.windSrc.stop();
  } catch {
    // Already stopped
  }
  try {
    graph.precipSrc.stop();
  } catch {
    // Already stopped
  }
  stopOscillatorSafely(graph.pulseOsc);
  stopOscillatorSafely(graph.pulseLfo);
  disconnectSafely(graph.nodes);
}

/**
 * Lightweight, zero-MP3 WebAudio controller synthesizing:
 * - Soft filtered wind / climate precipitation noise beds
 * - Subtle sub-bass oblivion tension pulse (only above `OBLIVION_PULSE_THRESHOLD`)
 * Safely no-ops when `AudioContext` is absent, muted, or awaiting user gesture.
 */
export function createSensoryAudioController(
  config: SensoryAudioControllerOptions = {},
): SensoryAudioController {
  const scratchState = createSensoryRenderState();
  let graph: ActiveSensoryAudioGraph | null = null;

  const resolveContext = (): AudioContext | null => {
    if (config.getAudioContext) {
      try {
        return config.getAudioContext();
      } catch {
        return null;
      }
    }
    if (!config.allowStartWithoutGesture && !canAutoStartAudio()) {
      attachUserGestureUnlock();
      return null;
    }
    return ensureAudioContext(Boolean(config.allowStartWithoutGesture));
  };

  const resolveMuted = (): boolean => {
    if (config.isMuted) {
      try {
        return Boolean(config.isMuted());
      } catch {
        return true;
      }
    }
    return getAudioFeelSettings().muted;
  };

  const resolveAmbientVolume = (): number => {
    if (config.getAmbientVolume) {
      try {
        return clampFinite(config.getAmbientVolume(), 0, 1, 0);
      } catch {
        return 0;
      }
    }
    return clampFinite(getAudioFeelSettings().ambientVolume, 0, 1, 0);
  };

  const ensureGraph = (ctx: AudioContext): ActiveSensoryAudioGraph | null => {
    if (graph && !graph.disposed && graph.ctx === ctx) {
      return graph;
    }
    if (graph) {
      disposeSensoryGraph(graph);
      graph = null;
    }
    const buffer = getNoiseBuffer(ctx);
    if (!buffer) return null;

    try {
      const now = safeTime(ctx, 0);
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(1, now);
      masterGain.connect(ctx.destination);

      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(320, now);
      windFilter.Q.setValueAtTime(0.9, now);
      const windGain = ctx.createGain();
      windGain.gain.setValueAtTime(0, now);
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(masterGain);

      const precipSrc = ctx.createBufferSource();
      precipSrc.buffer = buffer;
      precipSrc.loop = true;
      const precipFilter = ctx.createBiquadFilter();
      precipFilter.type = 'bandpass';
      precipFilter.frequency.setValueAtTime(1600, now);
      precipFilter.Q.setValueAtTime(0.85, now);
      const precipGain = ctx.createGain();
      precipGain.gain.setValueAtTime(0, now);
      precipSrc.connect(precipFilter);
      precipFilter.connect(precipGain);
      precipGain.connect(masterGain);

      const pulseOsc = ctx.createOscillator();
      pulseOsc.type = 'sine';
      pulseOsc.frequency.setValueAtTime(46, now);
      const pulseGain = ctx.createGain();
      pulseGain.gain.setValueAtTime(0, now);
      const pulseLfo = ctx.createOscillator();
      pulseLfo.type = 'sine';
      pulseLfo.frequency.setValueAtTime(0.32, now);
      const pulseLfoGain = ctx.createGain();
      pulseLfoGain.gain.setValueAtTime(0, now);
      pulseLfo.connect(pulseLfoGain);
      pulseLfoGain.connect(pulseGain.gain);
      pulseOsc.connect(pulseGain);
      pulseGain.connect(masterGain);

      windSrc.start(now);
      precipSrc.start(now);
      pulseOsc.start(now);
      pulseLfo.start(now);

      graph = {
        ctx,
        windSrc,
        windFilter,
        windGain,
        precipSrc,
        precipFilter,
        precipGain,
        pulseOsc,
        pulseLfo,
        pulseLfoGain,
        pulseGain,
        masterGain,
        nodes: [
          windSrc,
          windFilter,
          windGain,
          precipSrc,
          precipFilter,
          precipGain,
          pulseOsc,
          pulseLfo,
          pulseLfoGain,
          pulseGain,
          masterGain,
        ],
        lastPrecipType: 'none',
        disposed: false,
      };
      return graph;
    } catch {
      return null;
    }
  };

  const silence = (): void => {
    if (!graph || graph.disposed) return;
    const now = safeTime(graph.ctx, 0);
    setParamSmooth(graph.windGain.gain, 0, now, 0.12);
    setParamSmooth(graph.precipGain.gain, 0, now, 0.12);
    setParamSmooth(graph.pulseGain.gain, 0, now, 0.12);
    setParamSmooth(graph.pulseLfoGain.gain, 0, now, 0.12);
  };

  const update = (
    signal: SensoryFeedbackSignal | null | undefined,
    options?: SensoryBridgeOptions | null,
  ): boolean => {
    mapSensorySignalToRenderStateInto(signal, options, scratchState);

    const muted = resolveMuted();
    const ambientVol = resolveAmbientVolume();
    const thermalAllows =
      config.getAudioContext !== undefined ||
      getSharedAudioHapticController().getThermalPolicy().allowAmbientLayer;

    if (muted || ambientVol <= 0.001 || !thermalAllows || !signal) {
      silence();
      return false;
    }

    const totalWanted =
      scratchState.windGain + scratchState.precipGain + scratchState.oblivionPulseGain;
    if (totalWanted <= 0.0005) {
      silence();
      return false;
    }

    const ctx = resolveContext();
    if (!ctx) return false;

    const active = ensureGraph(ctx);
    if (!active) return false;

    const now = safeTime(ctx, 0);
    const scale = clampFinite(ambientVol / 0.25, 0, 1.5, 1);

    setParamSmooth(active.windFilter.frequency, 260 + scratchState.tensionLevel * 220, now, 0.45);
    setParamSmooth(active.windGain.gain, scratchState.windGain * scale, now, 0.4);

    if (active.lastPrecipType !== scratchState.precipType) {
      configurePrecipFilter(active.precipFilter, scratchState.precipType, now);
      active.lastPrecipType = scratchState.precipType;
    }
    setParamSmooth(active.precipGain.gain, scratchState.precipGain * scale, now, 0.4);

    const pulseTarget = scratchState.oblivionPulseGain * scale;
    setParamSmooth(active.pulseOsc.frequency, scratchState.oblivionPulseHz, now, 0.35);
    setParamSmooth(active.pulseGain.gain, pulseTarget * 0.65, now, 0.35);
    setParamSmooth(active.pulseLfoGain.gain, pulseTarget * 0.32, now, 0.35);
    return true;
  };

  const dispose = (): void => {
    if (graph) {
      const target = graph;
      graph = null;
      disposeSensoryGraph(target);
    }
  };

  return {
    update,
    silence,
    dispose,
    isActive: () => Boolean(graph && !graph.disposed),
    getLastState: () => scratchState,
  };
}

let lastDesiredSensorySignal: SensoryFeedbackSignal | null = null;
let lastDesiredSensoryOptions: SensoryBridgeOptions | null = null;
const sharedSensoryAudioController = createSensoryAudioController();

/**
 * Updates the shared procedural WebAudio climate/oblivion layer from `SensoryFeedbackSignal`.
 * Fully safe when muted, awaiting first user gesture, or running without `AudioContext`.
 */
export function updateSensoryAmbienceAudio(
  signal: SensoryFeedbackSignal | null | undefined,
  options?: SensoryBridgeOptions | null,
): boolean {
  lastDesiredSensorySignal = signal ?? null;
  lastDesiredSensoryOptions = options ?? null;
  return sharedSensoryAudioController.update(signal, options);
}

/**
 * Deterministically stops and disconnects the shared sensory WebAudio climate/oblivion nodes.
 */
export function disposeSensoryAmbienceAudio(): void {
  lastDesiredSensorySignal = null;
  lastDesiredSensoryOptions = null;
  sharedSensoryAudioController.dispose();
}

/**
 * Deterministically stops and disconnects active ambient WebAudio nodes and clears pending timers.
 * Safe to call repeatedly during component unmount or test teardown.
 */
export function disposeGameAudioResources(): void {
  desiredAmbientScene = 'silent';
  if (activeAmbientPad) {
    const pad = activeAmbientPad;
    activeAmbientPad = null;
    disposeAmbientPadImmediately(pad);
  }
  disposeSensoryAmbienceAudio();
  sharedNoiseBuffer = null;
}

export function getActiveAmbientSceneId(): GameAmbientSceneId {
  return desiredAmbientScene;
}

/**
 * Triggers a Wave 6 ZzFX micro-SFX preset (e.g. `combat_hit`, `boss_rage`, `level_up`)
 * while strictly honoring mute state, SFX volume, and the shared AudioContext.
 */
export function triggerMicroSfxCue(sfxId: MicroSfxId, gainScale = 0.7): boolean {
  const settings = getAudioFeelSettings();
  const rawVol = clampFinite(settings.sfxVolume, 0, 1, 0);
  if (settings.muted || rawVol <= 0.001) return false;
  const ctx = ensureAudioContext(true);
  if (!ctx) return false;
  return playMicroSfx(sfxId, {
    audioContext: ctx,
    muted: settings.muted,
    gain: Math.max(0, Math.min(1, rawVol * gainScale)),
  });
}
