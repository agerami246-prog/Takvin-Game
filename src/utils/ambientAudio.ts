/**
 * Dynamic Day/Night Ambient Audio Engine (Web Audio API)
 * Pure procedural synthesis using oscillators, filtered noise buffers, and LFOs —
 * no external MP3 assets required.
 *
 * - Daytime: gentle warm breeze + soft procedural birdsong chirps.
 * - Nighttime: calm nocturnal wind + rhythmic stereophonic cricket stridulation.
 * - Smooth equal-power crossfade driven directly by Planet3D's `timeOfDay` (0..24).
 */

import {
  disposeMicroSfxCache,
  playMicroSfx as playZzfxMicroSfx,
  type MicroSfxId,
} from './zzfxMicroSfxEngine';

const AMBIENT_MUTE_STORAGE_KEY = 'takvin_ambient_audio_muted';

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes night blend factor [0..1] from 24-hour `timeOfDay`,
 * matching Planet3D's dawn (4.8–7.2) and dusk (16.8–19.2) lighting curve.
 */
export function computeNightFactorFromTimeOfDay(timeOfDay: number): number {
  const hour = ((timeOfDay % 24) + 24) % 24;
  if (hour >= 16.8 && hour < 19.2) {
    return smoothstep(16.8, 19.2, hour);
  }
  if (hour >= 19.2 || hour < 4.8) {
    return 1;
  }
  if (hour >= 4.8 && hour < 7.2) {
    return 1 - smoothstep(4.8, 7.2, hour);
  }
  return 0;
}

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function createPinkNoiseBuffer(ctx: AudioContext, durationSeconds = 4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSeconds);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  // Paul Kellet's refined pink noise approximation for natural wind/breeze texture
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.065;
    b6 = white * 0.115926;

    // Gentle fade-in/out at loop boundaries for seamless looping
    const fadeSamples = Math.min(2048, Math.floor(length * 0.05));
    let env = 1;
    if (i < fadeSamples) {
      env = i / fadeSamples;
    } else if (i > length - fadeSamples) {
      env = (length - i) / fadeSamples;
    }
    data[i] = pink * env;
  }

  return buffer;
}

export class DayNightAmbientEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dayGain: GainNode | null = null;
  private nightGain: GainNode | null = null;
  private activeSources: AudioScheduledSourceNode[] = [];
  private birdTimerId: number | null = null;
  private cricketTimerId: number | null = null;

  private isInitialized = false;
  private muted: boolean;
  private timeOfDay = 9.5;
  private nightFactor = 0;
  private readonly masterVolume = 0.34;

  constructor() {
    this.muted = this.readInitialMutePreference();
  }

  private readInitialMutePreference(): boolean {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(AMBIENT_MUTE_STORAGE_KEY) === '1';
      }
    } catch {
      // Ignore restricted storage environments
    }
    return false;
  }

  private persistMutePreference(muted: boolean): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(AMBIENT_MUTE_STORAGE_KEY, muted ? '1' : '0');
      }
    } catch {
      // Ignore restricted storage environments
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getTimeOfDay(): number {
    return this.timeOfDay;
  }

  public getNightFactor(): number {
    return this.nightFactor;
  }

  public getAudioContext(): AudioContext | null {
    return this.ctx;
  }

  public getOrCreateAudioContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx = getAudioContextConstructor();
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  public playMicroSfx(id: MicroSfxId, gain?: number): boolean {
    if (this.muted) return false;
    const ctx = this.getOrCreateAudioContext();
    return playZzfxMicroSfx(id, { audioContext: ctx, muted: this.muted, gain });
  }

  /**
   * Initializes the Web Audio graph. Safe to call repeatedly; must be invoked
   * after or during a user gesture to satisfy browser autoplay policies.
   */
  public start(): boolean {
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Will retry on next user gesture
      });
    }

    if (!this.isInitialized && this.ctx) {
      this.buildAudioGraph(this.ctx);
      this.isInitialized = true;
      this.scheduleNextBirdChirp();
      this.scheduleNextCricketPhrase();
    }

    this.applyGains(0.35);
    return true;
  }

  public setMuted(muted: boolean): boolean {
    this.muted = muted;
    this.persistMutePreference(muted);

    if (!muted) {
      this.start();
    }
    this.applyGains(0.25);
    return this.muted;
  }

  public toggleMute(): boolean {
    return this.setMuted(!this.muted);
  }

  /**
   * Updates the soundscape smoothly based on Planet3D's `timeOfDay` (0..24)
   * and optional pre-computed `nightIntensity` (0..1).
   */
  public setTimeOfDay(timeOfDay: number, nightIntensity?: number): void {
    this.timeOfDay = ((timeOfDay % 24) + 24) % 24;
    this.nightFactor =
      typeof nightIntensity === 'number' && Number.isFinite(nightIntensity)
        ? clamp01(nightIntensity)
        : computeNightFactorFromTimeOfDay(this.timeOfDay);

    this.applyGains(0.85);
  }

  private buildAudioGraph(ctx: AudioContext): void {
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(this.muted ? 0 : this.masterVolume, ctx.currentTime);
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    const dayGain = ctx.createGain();
    const nightGain = ctx.createGain();
    dayGain.connect(masterGain);
    nightGain.connect(masterGain);
    this.dayGain = dayGain;
    this.nightGain = nightGain;

    const noiseBuffer = createPinkNoiseBuffer(ctx, 5);

    // --- 1. Daytime Gentle Breeze ---
    const dayWindSource = ctx.createBufferSource();
    dayWindSource.buffer = noiseBuffer;
    dayWindSource.loop = true;

    const dayBandpass = ctx.createBiquadFilter();
    dayBandpass.type = 'bandpass';
    dayBandpass.frequency.setValueAtTime(520, ctx.currentTime);
    dayBandpass.Q.setValueAtTime(0.75, ctx.currentTime);

    const dayLowpass = ctx.createBiquadFilter();
    dayLowpass.type = 'lowpass';
    dayLowpass.frequency.setValueAtTime(1450, ctx.currentTime);

    const dayBreezeLevel = ctx.createGain();
    dayBreezeLevel.gain.setValueAtTime(0.26, ctx.currentTime);

    // Slow gust LFO modulating daytime breeze cutoff
    const dayWindLfo = ctx.createOscillator();
    dayWindLfo.type = 'sine';
    dayWindLfo.frequency.setValueAtTime(0.085, ctx.currentTime);
    const dayWindLfoDepth = ctx.createGain();
    dayWindLfoDepth.gain.setValueAtTime(185, ctx.currentTime);
    dayWindLfo.connect(dayWindLfoDepth);
    dayWindLfoDepth.connect(dayBandpass.frequency);

    dayWindSource.connect(dayBandpass);
    dayBandpass.connect(dayLowpass);
    dayLowpass.connect(dayBreezeLevel);
    dayBreezeLevel.connect(dayGain);

    dayWindSource.start();
    dayWindLfo.start();
    this.activeSources.push(dayWindSource, dayWindLfo);

    // --- 2. Nighttime Calm Nocturnal Wind ---
    const nightWindSource = ctx.createBufferSource();
    nightWindSource.buffer = noiseBuffer;
    nightWindSource.loop = true;

    const nightBandpass = ctx.createBiquadFilter();
    nightBandpass.type = 'bandpass';
    nightBandpass.frequency.setValueAtTime(245, ctx.currentTime);
    nightBandpass.Q.setValueAtTime(1.35, ctx.currentTime);

    const nightLowpass = ctx.createBiquadFilter();
    nightLowpass.type = 'lowpass';
    nightLowpass.frequency.setValueAtTime(620, ctx.currentTime);

    const nightWindLevel = ctx.createGain();
    nightWindLevel.gain.setValueAtTime(0.36, ctx.currentTime);

    const nightWindLfo = ctx.createOscillator();
    nightWindLfo.type = 'sine';
    nightWindLfo.frequency.setValueAtTime(0.055, ctx.currentTime);
    const nightWindLfoDepth = ctx.createGain();
    nightWindLfoDepth.gain.setValueAtTime(85, ctx.currentTime);
    nightWindLfo.connect(nightWindLfoDepth);
    nightWindLfoDepth.connect(nightBandpass.frequency);

    // Subtle soft breath modulation on night wind amplitude
    const nightAmpLfo = ctx.createOscillator();
    nightAmpLfo.type = 'sine';
    nightAmpLfo.frequency.setValueAtTime(0.04, ctx.currentTime);
    const nightAmpLfoDepth = ctx.createGain();
    nightAmpLfoDepth.gain.setValueAtTime(0.08, ctx.currentTime);
    nightAmpLfo.connect(nightAmpLfoDepth);
    nightAmpLfoDepth.connect(nightWindLevel.gain);

    nightWindSource.connect(nightBandpass);
    nightBandpass.connect(nightLowpass);
    nightLowpass.connect(nightWindLevel);
    nightWindLevel.connect(nightGain);

    nightWindSource.start(0, 1.7);
    nightWindLfo.start();
    nightAmpLfo.start();
    this.activeSources.push(nightWindSource, nightWindLfo, nightAmpLfo);
  }

  private applyGains(timeConstant: number): void {
    if (!this.ctx || !this.masterGain || !this.dayGain || !this.nightGain) return;
    const now = this.ctx.currentTime;
    const targetMaster = this.muted ? 0 : this.masterVolume;

    // Equal-power crossfade between day and night soundscapes
    const angle = this.nightFactor * Math.PI * 0.5;
    const dayWeight = Math.cos(angle);
    const nightWeight = Math.sin(angle);

    this.masterGain.gain.setTargetAtTime(targetMaster, now, timeConstant * 0.45);
    this.dayGain.gain.setTargetAtTime(dayWeight, now, timeConstant);
    this.nightGain.gain.setTargetAtTime(nightWeight, now, timeConstant);
  }

  private createOptionalPanner(ctx: AudioContext, panValue: number): AudioNode {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, panValue)), ctx.currentTime);
      return panner;
    }
    return ctx.createGain();
  }

  /**
   * Synthesizes a delicate, naturalistic daytime bird chirp sequence (2–4 notes).
   */
  private triggerBirdChirp(): void {
    if (!this.ctx || !this.dayGain || this.muted) return;
    if (this.ctx.state !== 'running') return;
    if (1 - this.nightFactor < 0.14) return;

    const ctx = this.ctx;
    const now = ctx.currentTime + 0.02;

    const noteCount = 2 + Math.floor(Math.random() * 3); // 2 to 4 chirps
    const baseFreq = 2500 + Math.random() * 1400; // 2.5kHz - 3.9kHz
    const panNode = this.createOptionalPanner(ctx, (Math.random() * 2 - 1) * 0.72);

    const chirpFilter = ctx.createBiquadFilter();
    chirpFilter.type = 'bandpass';
    chirpFilter.frequency.setValueAtTime(baseFreq * 1.1, now);
    chirpFilter.Q.setValueAtTime(2.2, now);

    panNode.connect(chirpFilter);
    chirpFilter.connect(this.dayGain);

    let cursor = now;
    for (let i = 0; i < noteCount; i += 1) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';

      const noteDuration = 0.065 + Math.random() * 0.055;
      const startPitch = baseFreq * (0.92 + Math.random() * 0.24);
      const peakPitch = startPitch * (1.18 + Math.random() * 0.22);
      const endPitch = startPitch * (0.95 + Math.random() * 0.15);

      osc.frequency.setValueAtTime(startPitch, cursor);
      osc.frequency.exponentialRampToValueAtTime(peakPitch, cursor + noteDuration * 0.45);
      osc.frequency.exponentialRampToValueAtTime(endPitch, cursor + noteDuration);

      const peakAmp = 0.055 + Math.random() * 0.035;
      env.gain.setValueAtTime(0.0001, cursor);
      env.gain.linearRampToValueAtTime(peakAmp, cursor + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, cursor + noteDuration);

      osc.connect(env);
      env.connect(panNode);

      osc.start(cursor);
      osc.stop(cursor + noteDuration + 0.02);

      cursor += noteDuration + 0.055 + Math.random() * 0.075;
    }
  }

  private scheduleNextBirdChirp(): void {
    if (typeof window === 'undefined') return;
    if (this.birdTimerId !== null) {
      window.clearTimeout(this.birdTimerId);
    }
    const delayMs = 2200 + Math.random() * 3600;
    this.birdTimerId = window.setTimeout(() => {
      this.triggerBirdChirp();
      this.scheduleNextBirdChirp();
    }, delayMs);
  }

  /**
   * Synthesizes a rhythmic, soothing nocturnal cricket stridulation pulse train.
   */
  private triggerCricketPhrase(): void {
    if (!this.ctx || !this.nightGain || this.muted) return;
    if (this.ctx.state !== 'running') return;
    if (this.nightFactor < 0.14) return;

    const ctx = this.ctx;
    const now = ctx.currentTime + 0.02;

    const pulses = 3 + Math.floor(Math.random() * 3); // 3 to 5 quick pulses
    const carrierFreq = 4150 + Math.random() * 520; // Typical cricket carrier band
    const panNode = this.createOptionalPanner(ctx, (Math.random() * 2 - 1) * 0.78);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(carrierFreq, now);
    bandpass.Q.setValueAtTime(6.5, now);

    panNode.connect(bandpass);
    bandpass.connect(this.nightGain);

    let cursor = now;
    for (let i = 0; i < pulses; i += 1) {
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const pulseEnv = ctx.createGain();

      osc.type = 'sine';
      overtone.type = 'triangle';
      osc.frequency.setValueAtTime(carrierFreq, cursor);
      overtone.frequency.setValueAtTime(carrierFreq * 1.008, cursor);

      const pulseDur = 0.036 + Math.random() * 0.012;
      const peakAmp = 0.042 + Math.random() * 0.02;

      pulseEnv.gain.setValueAtTime(0.0001, cursor);
      pulseEnv.gain.linearRampToValueAtTime(peakAmp, cursor + 0.007);
      pulseEnv.gain.exponentialRampToValueAtTime(0.0001, cursor + pulseDur);

      osc.connect(pulseEnv);
      overtone.connect(pulseEnv);
      pulseEnv.connect(panNode);

      osc.start(cursor);
      overtone.start(cursor);
      osc.stop(cursor + pulseDur + 0.015);
      overtone.stop(cursor + pulseDur + 0.015);

      cursor += pulseDur + 0.028;
    }
  }

  private scheduleNextCricketPhrase(): void {
    if (typeof window === 'undefined') return;
    if (this.cricketTimerId !== null) {
      window.clearTimeout(this.cricketTimerId);
    }
    const delayMs = 950 + Math.random() * 1950;
    this.cricketTimerId = window.setTimeout(() => {
      this.triggerCricketPhrase();
      this.scheduleNextCricketPhrase();
    }, delayMs);
  }

  public dispose(): void {
    if (typeof window !== 'undefined') {
      if (this.birdTimerId !== null) {
        window.clearTimeout(this.birdTimerId);
        this.birdTimerId = null;
      }
      if (this.cricketTimerId !== null) {
        window.clearTimeout(this.cricketTimerId);
        this.cricketTimerId = null;
      }
    }

    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources = [];
    this.isInitialized = false;
    disposeMicroSfxCache();

    if (this.ctx) {
      const toClose = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      this.dayGain = null;
      this.nightGain = null;
      void toClose.close().catch(() => {
        // Ignore close errors
      });
    }
  }
}

export const ambientAudioEngine = new DayNightAmbientEngine();
