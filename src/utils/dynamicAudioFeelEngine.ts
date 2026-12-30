import {
  getSharedAudioHapticController,
  type AudioChannelKind,
} from './audioHapticConcurrencyEngine';
import type { HapticPatternId } from './mobileFeedbackTooltipEngine';

export type TactileSfxKind =
  | 'ui_tap'
  | 'build_place'
  | 'upgrade_chime'
  | 'combat_hit'
  | 'dao_unlock'
  | 'coin_gain'
  | 'alert_warn';

export type AmbientSceneMood =
  | 'planet_peace'
  | 'city_bustle'
  | 'dungeon_tension'
  | 'hell_inferno'
  | 'reincarnation_ethereal'
  | 'combat_clash';

export interface SfxSynthSpec {
  kind: TactileSfxKind;
  wave: 'sine' | 'triangle' | 'sawtooth' | 'square';
  startFreqHz: number;
  endFreqHz: number;
  durationMs: number;
  gain: number;
  hapticMs: number;
}

export interface AmbientAudioProfile {
  mood: AmbientSceneMood;
  titleFa: string;
  baseDroneHz: number;
  harmonicRatio: number;
  filterCutoffHz: number;
  pulseBpm: number;
  gain: number;
}

const BASE_SFX_SPECS: Record<TactileSfxKind, Omit<SfxSynthSpec, 'kind'>> = {
  ui_tap: {
    wave: 'sine',
    startFreqHz: 520,
    endFreqHz: 680,
    durationMs: 45,
    gain: 0.12,
    hapticMs: 8,
  },
  build_place: {
    wave: 'triangle',
    startFreqHz: 240,
    endFreqHz: 360,
    durationMs: 110,
    gain: 0.22,
    hapticMs: 18,
  },
  upgrade_chime: {
    wave: 'sine',
    startFreqHz: 440,
    endFreqHz: 880,
    durationMs: 190,
    gain: 0.25,
    hapticMs: 22,
  },
  combat_hit: {
    wave: 'sawtooth',
    startFreqHz: 190,
    endFreqHz: 85,
    durationMs: 95,
    gain: 0.28,
    hapticMs: 28,
  },
  dao_unlock: {
    wave: 'triangle',
    startFreqHz: 330,
    endFreqHz: 990,
    durationMs: 260,
    gain: 0.26,
    hapticMs: 32,
  },
  coin_gain: {
    wave: 'sine',
    startFreqHz: 740,
    endFreqHz: 1120,
    durationMs: 120,
    gain: 0.18,
    hapticMs: 12,
  },
  alert_warn: {
    wave: 'square',
    startFreqHz: 410,
    endFreqHz: 290,
    durationMs: 150,
    gain: 0.24,
    hapticMs: 35,
  },
};

const BASE_AMBIENT_PROFILES: Record<AmbientSceneMood, AmbientAudioProfile> = {
  planet_peace: {
    mood: 'planet_peace',
    titleFa: 'آرامش کیهانی سیاره',
    baseDroneHz: 110,
    harmonicRatio: 1.5,
    filterCutoffHz: 640,
    pulseBpm: 56,
    gain: 0.14,
  },
  city_bustle: {
    mood: 'city_bustle',
    titleFa: 'پویایی و هیاهوی شهر',
    baseDroneHz: 130.81,
    harmonicRatio: 1.25,
    filterCutoffHz: 920,
    pulseBpm: 78,
    gain: 0.16,
  },
  dungeon_tension: {
    mood: 'dungeon_tension',
    titleFa: 'التهاب سیاه‌چال باستانی',
    baseDroneHz: 82.41,
    harmonicRatio: 1.414,
    filterCutoffHz: 460,
    pulseBpm: 92,
    gain: 0.19,
  },
  hell_inferno: {
    mood: 'hell_inferno',
    titleFa: 'شعله‌های دوزخ و عذاب',
    baseDroneHz: 73.42,
    harmonicRatio: 1.333,
    filterCutoffHz: 520,
    pulseBpm: 108,
    gain: 0.21,
  },
  reincarnation_ethereal: {
    mood: 'reincarnation_ethereal',
    titleFa: 'نواهای اثیری تناسخ',
    baseDroneHz: 146.83,
    harmonicRatio: 2.0,
    filterCutoffHz: 1280,
    pulseBpm: 48,
    gain: 0.15,
  },
  combat_clash: {
    mood: 'combat_clash',
    titleFa: 'چکاچک نبرد و حماسه',
    baseDroneHz: 98.0,
    harmonicRatio: 1.5,
    filterCutoffHz: 1100,
    pulseBpm: 126,
    gain: 0.24,
  },
};

function clampFinite(value: number | undefined, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

export function resolveTactileSfxSpec(kind: TactileSfxKind, intensity?: number): SfxSynthSpec {
  const base = BASE_SFX_SPECS[kind] ?? BASE_SFX_SPECS.ui_tap;
  const resolvedKind: TactileSfxKind = BASE_SFX_SPECS[kind] ? kind : 'ui_tap';
  const scale = clampFinite(intensity, 1.0, 0.2, 1.5);

  const freqFactor = 0.92 + scale * 0.08;
  const durationFactor = 0.85 + scale * 0.15;

  return {
    kind: resolvedKind,
    wave: base.wave,
    startFreqHz: Math.round(base.startFreqHz * freqFactor),
    endFreqHz: Math.round(base.endFreqHz * freqFactor),
    durationMs: Math.max(20, Math.round(base.durationMs * durationFactor)),
    gain: Number(Math.min(0.45, Math.max(0.02, base.gain * scale)).toFixed(3)),
    hapticMs: Math.max(4, Math.round(base.hapticMs * scale)),
  };
}

export function resolveAmbientAudioProfile(params: {
  scene?: AmbientSceneMood;
  isNight?: boolean;
  inCombat?: boolean;
  happiness?: number;
}): AmbientAudioProfile {
  const safeParams = params || {};
  const rawScene = safeParams.scene && BASE_AMBIENT_PROFILES[safeParams.scene] ? safeParams.scene : 'planet_peace';
  const effectiveMood: AmbientSceneMood = safeParams.inCombat ? 'combat_clash' : rawScene;
  const base = BASE_AMBIENT_PROFILES[effectiveMood];

  const isNight = Boolean(safeParams.isNight);
  const happiness = clampFinite(safeParams.happiness, 70, 0, 100);
  const happinessDelta = (happiness - 50) / 100; // -0.5 .. +0.5

  const nightDroneFactor = isNight ? 0.88 : 1.0;
  const nightCutoffFactor = isNight ? 0.78 : 1.0;
  const nightPulseOffset = isNight && !safeParams.inCombat ? -8 : 0;

  const baseDroneHz = Number((base.baseDroneHz * nightDroneFactor).toFixed(2));
  const harmonicRatio = Number(Math.max(1.1, Math.min(2.4, base.harmonicRatio + happinessDelta * 0.12)).toFixed(3));
  const filterCutoffHz = Math.round(
    Math.max(240, Math.min(2400, base.filterCutoffHz * nightCutoffFactor * (1 + happinessDelta * 0.15)))
  );
  const pulseBpm = Math.max(36, Math.min(160, Math.round(base.pulseBpm + nightPulseOffset)));
  const gain = Number(Math.max(0.05, Math.min(0.35, base.gain * (isNight ? 0.92 : 1.0))).toFixed(3));

  return {
    mood: effectiveMood,
    titleFa: isNight && !safeParams.inCombat ? `${base.titleFa} (شبانه)` : base.titleFa,
    baseDroneHz,
    harmonicRatio,
    filterCutoffHz,
    pulseBpm,
    gain,
  };
}

let sharedAudioCtx: AudioContext | null = null;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioCtx && sharedAudioCtx.state !== 'closed') {
    return sharedAudioCtx;
  }
  const AudioCtxCtor =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (typeof AudioCtxCtor !== 'function') return null;
  try {
    sharedAudioCtx = new AudioCtxCtor();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function resolveChannelForTactileSfx(kind: TactileSfxKind): AudioChannelKind {
  if (kind === 'combat_hit') return 'combat';
  if (kind === 'build_place' || kind === 'upgrade_chime' || kind === 'dao_unlock') return 'sfx';
  return 'ui';
}

function resolveHapticPatternForTactileSfx(kind: TactileSfxKind): HapticPatternId {
  if (kind === 'alert_warn') return 'warning';
  if (kind === 'upgrade_chime' || kind === 'dao_unlock' || kind === 'build_place') return 'confirm';
  return 'tap';
}

export function playTactileSfxSafe(
  kind: TactileSfxKind,
  options?: { muted?: boolean; volume?: number; enableHaptics?: boolean }
): boolean {
  if (typeof window === 'undefined') return false;
  if (options?.muted) return false;

  const volume = clampFinite(options?.volume, 1.0, 0, 1.5);
  if (volume <= 0) return false;

  const spec = resolveTactileSfxSpec(kind, volume);
  const nowMs =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  const priority =
    kind === 'dao_unlock' ? 8 : kind === 'upgrade_chime' ? 6 : kind === 'combat_hit' ? 5 : 2;

  const decision = getSharedAudioHapticController().requestPlayback({
    soundId: `tactile_${spec.kind}`,
    channel: resolveChannelForTactileSfx(spec.kind),
    durationMs: spec.durationMs,
    nowMs,
    priority,
    hapticPattern:
      options?.enableHaptics !== false
        ? resolveHapticPatternForTactileSfx(spec.kind)
        : undefined,
  });

  if (!decision.allowed || decision.effectiveGain <= 0.0005) {
    return false;
  }

  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const durationSec = spec.durationMs / 1000;
    const duckedGain = Math.max(0.001, Math.min(0.45, spec.gain * decision.effectiveGain));

    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.type = spec.wave;
    osc.frequency.setValueAtTime(spec.startFreqHz, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, spec.endFreqHz), now + durationSec);

    gainNode.gain.setValueAtTime(0.001, now);
    gainNode.gain.linearRampToValueAtTime(duckedGain, now + Math.min(0.012, durationSec * 0.25));
    gainNode.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.005);
    return true;
  } catch {
    return false;
  }
}
