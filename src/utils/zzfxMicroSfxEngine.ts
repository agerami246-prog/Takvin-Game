/**
 * Ultra-lightweight ZzFX-inspired procedural micro-SFX synthesizer (< 2 KB core).
 * Zero external dependencies, SSR/Vitest-safe, reuses an existing AudioContext,
 * strictly respects `muted` state, and caches AudioBuffers for low CPU overhead.
 */

export type MicroSfxId =
  | 'ui_click'
  | 'build_thud'
  | 'coin_chime'
  | 'combat_hit'
  | 'boss_rage'
  | 'level_up';

/**
 * Compact ZzFX-style parameter tuple:
 * [vol, freq, attack, sustain, release, shape(0=sin,1=tri,2=saw,3=noise), slide, pitchJump, jumpTime, bitCrush, tremolo]
 */
export type MicroSfxParams = readonly [
  vol: number,
  freq: number,
  attack: number,
  sustain: number,
  release: number,
  shape: number,
  slide?: number,
  pitchJump?: number,
  jumpTime?: number,
  bitCrush?: number,
  tremolo?: number,
];

export const MICRO_SFX_PRESETS: Readonly<Record<MicroSfxId, MicroSfxParams>> = {
  ui_click: [0.22, 680, 0.004, 0.022, 0.04, 0, -4.5],
  build_thud: [0.34, 152, 0.006, 0.055, 0.14, 1, -6.2, -32, 0.03, 0.08],
  coin_chime: [0.24, 988, 0.005, 0.075, 0.18, 0, 0.35, 330, 0.055],
  combat_hit: [0.32, 210, 0.003, 0.045, 0.1, 3, -5.0, -60, 0.02, 0.18],
  boss_rage: [0.36, 98, 0.035, 0.24, 0.26, 2, -0.8, -18, 0.12, 0.22, 0.38],
  level_up: [0.28, 523, 0.008, 0.12, 0.28, 0, 0.4, 261, 0.085],
};

function fin(v: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return v < min ? min : v > max ? max : v;
}

/**
 * Pure ZzFX-inspired sample synthesizer.
 * Guarantees every sample is finite and clamped strictly to `[-1, 1]`.
 */
export function synthesizeZzfxSamples(
  params: MicroSfxParams,
  sampleRate = 44100,
  deterministicNoise = false,
): Float32Array {
  const sr = Math.max(8000, Math.min(96000, Math.floor(fin(sampleRate, 8000, 96000, 44100))));
  const vol = fin(params[0], 0, 1, 0.2);
  let freq = fin(params[1], 24, 8000, 440);
  const atk = Math.max(1, Math.floor(fin(params[2], 0, 2, 0.005) * sr));
  const sus = Math.max(0, Math.floor(fin(params[3], 0, 2, 0.05) * sr));
  const rel = Math.max(1, Math.floor(fin(params[4], 0.001, 2, 0.1) * sr));
  const shape = Math.round(fin(params[5], 0, 3, 0));
  const slide = fin(params[6], -40, 40, 0);
  const jump = fin(params[7], -2000, 2000, 0);
  const jumpAt = Math.floor(fin(params[8], 0, 2, 0) * sr);
  const crush = fin(params[9], 0, 1, 0);
  const tremolo = fin(params[10], 0, 1, 0);

  const length = Math.max(1, atk + sus + rel);
  const out = new Float32Array(length);
  const tau = Math.PI * 2;
  let phase = 0;
  let jumped = false;
  let nState = 1337;

  for (let i = 0; i < length; i += 1) {
    if (jump && !jumped && i >= jumpAt) {
      freq = Math.max(24, Math.min(12000, freq + jump));
      jumped = true;
    }
    freq = Math.max(24, Math.min(12000, freq + (slide * freq) / sr));
    phase += (tau * freq) / sr;

    let sample: number;
    if (shape === 0) {
      sample = Math.sin(phase);
    } else if (shape === 1) {
      sample = Math.asin(Math.sin(phase)) * (2 / Math.PI);
    } else if (shape === 2) {
      sample = ((phase / tau) % 1) * 2 - 1;
    } else {
      nState = (nState * 16807) % 2147483647;
      const noiseVal = deterministicNoise ? (nState / 1073741823.5 - 1) : (Math.random() * 2 - 1);
      sample = noiseVal * 0.65 + Math.sin(phase) * 0.35;
    }

    if (crush > 0) {
      const steps = Math.max(2, Math.round(16 * (1 - crush * 0.85)));
      sample = Math.round(sample * steps) / steps;
    }

    let env = 1;
    if (i < atk) env = i / atk;
    else if (i >= atk + sus) env = Math.max(0, 1 - (i - atk - sus) / rel);

    const mod = tremolo > 0 ? 1 - tremolo * 0.5 * (1 + Math.sin((i / sr) * 72)) : 1;
    const raw = sample * env * vol * mod;
    out[i] = Number.isFinite(raw) ? (raw < -1 ? -1 : raw > 1 ? 1 : raw) : 0;
  }

  return out;
}

const _bufferCache = new Map<string, AudioBuffer>();

export interface PlayMicroSfxOptions {
  readonly audioContext?: AudioContext | null;
  readonly muted?: boolean;
  readonly gain?: number;
}

/**
 * Plays one of the 6 procedural micro-SFX presets reusing the provided AudioContext.
 * Returns `false` safely when muted, locked, or in non-WebAudio environments.
 */
export function playMicroSfx(id: MicroSfxId, options?: PlayMicroSfxOptions): boolean {
  if (options?.muted) return false;
  const ctx = options?.audioContext ?? null;
  if (!ctx || typeof ctx.createBuffer !== 'function' || typeof ctx.createBufferSource !== 'function') {
    return false;
  }
  if (ctx.state === 'suspended') {
    try {
      void ctx.resume?.().catch(() => {});
    } catch {
      // Ignore autoplay lock rejection
    }
    return false;
  }
  if (ctx.state !== 'running') return false;

  const preset = MICRO_SFX_PRESETS[id];
  if (!preset) return false;

  try {
    const cacheKey = `${id}_${ctx.sampleRate}`;
    let buffer = _bufferCache.get(cacheKey);
    if (!buffer) {
      const samples = synthesizeZzfxSamples(preset, ctx.sampleRate, true);
      buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      _bufferCache.set(cacheKey, buffer);
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = fin(options?.gain, 0, 1, 0.85);
    src.connect(gainNode);
    gainNode.connect(ctx.destination);
    src.onended = () => {
      try {
        src.disconnect();
        gainNode.disconnect();
      } catch {
        // Ignore teardown errors
      }
    };
    src.start();
    return true;
  } catch {
    return false;
  }
}

export function disposeMicroSfxCache(): void {
  _bufferCache.clear();
}
