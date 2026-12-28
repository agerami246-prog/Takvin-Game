export type AudioEraTheme = 'genesis' | 'medieval' | 'industrial' | 'galactic' | 'ascended';
export type SfxCueType =
  | 'city_ambient'
  | 'forge_hammer'
  | 'market_chime'
  | 'war_horn'
  | 'dao_resonance'
  | 'ui_click'
  | 'terra_touch'
  | 'spring_plant'
  | 'day_scrub'
  | 'biome_burst'
  | 'upgrade_spark';
export type VfxIntensity = 'off' | 'low' | 'medium' | 'high';

export interface AudioVfxSettings {
  muted: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  vfxIntensity: VfxIntensity;
  activeEraTheme: AudioEraTheme;
  lastPlayedCue: SfxCueType | null;
  cuePlayCount: number;
}

export interface EraAudioProfile {
  era: AudioEraTheme;
  titleFa: string;
  moodFa: string;
  baseFrequencyHz: number;
  tempoBpm: number;
}

export interface VfxPerformanceProfile {
  intensity: VfxIntensity;
  maxParticles: number;
  bloomEnabled: boolean;
  daoAuraEnabled: boolean;
}

export interface SfxCueTriggerResult {
  updatedSettings: AudioVfxSettings;
  shouldPlay: boolean;
  effectiveVolume: number;
  labelFa: string;
}

const ERA_PROFILES: Record<AudioEraTheme, EraAudioProfile> = {
  genesis: {
    era: 'genesis',
    titleFa: 'عصر آفرینش',
    moodFa: 'رازآلود و کیهانی',
    baseFrequencyHz: 174,
    tempoBpm: 68,
  },
  medieval: {
    era: 'medieval',
    titleFa: 'عصر کهن',
    moodFa: 'حماسی و باستانی',
    baseFrequencyHz: 220,
    tempoBpm: 84,
  },
  industrial: {
    era: 'industrial',
    titleFa: 'عصر صنعت',
    moodFa: 'کوبنده و ماشینی',
    baseFrequencyHz: 261.63,
    tempoBpm: 108,
  },
  galactic: {
    era: 'galactic',
    titleFa: 'عصر کهکشانی',
    moodFa: 'فضایی و پیشرفته',
    baseFrequencyHz: 329.63,
    tempoBpm: 122,
  },
  ascended: {
    era: 'ascended',
    titleFa: 'عصر صعود',
    moodFa: 'ملکوتی و طنین دائو',
    baseFrequencyHz: 432,
    tempoBpm: 96,
  },
};

const SFX_CUE_LABELS_FA: Record<SfxCueType, string> = {
  city_ambient: 'محیط شهر',
  forge_hammer: 'چکش آهنگری',
  market_chime: 'بازار',
  war_horn: 'شیپور جنگ',
  dao_resonance: 'طنین دائو',
  ui_click: 'کلیک رابط',
  terra_touch: 'لمس خاک و آب',
  spring_plant: 'کاشت چشمه',
  day_scrub: 'گردش شبانه‌روز',
  biome_burst: 'رویداد اقلیمی',
  upgrade_spark: 'ارتقای جهان',
};

const VFX_PROFILES: Record<VfxIntensity, VfxPerformanceProfile> = {
  off: {
    intensity: 'off',
    maxParticles: 0,
    bloomEnabled: false,
    daoAuraEnabled: false,
  },
  low: {
    intensity: 'low',
    maxParticles: 40,
    bloomEnabled: false,
    daoAuraEnabled: true,
  },
  medium: {
    intensity: 'medium',
    maxParticles: 120,
    bloomEnabled: true,
    daoAuraEnabled: true,
  },
  high: {
    intensity: 'high',
    maxParticles: 250,
    bloomEnabled: true,
    daoAuraEnabled: true,
  },
};

function clampVolume100(value: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function createInitialAudioVfxSettings(): AudioVfxSettings {
  return {
    muted: false,
    masterVolume: 75,
    musicVolume: 60,
    sfxVolume: 80,
    ambientVolume: 50,
    vfxIntensity: 'medium',
    activeEraTheme: 'genesis',
    lastPlayedCue: null,
    cuePlayCount: 0,
  };
}

export function updateAudioVolumes(
  settings: AudioVfxSettings,
  patch: Partial<
    Pick<
      AudioVfxSettings,
      'masterVolume' | 'musicVolume' | 'sfxVolume' | 'ambientVolume' | 'muted'
    >
  >
): AudioVfxSettings {
  return {
    ...settings,
    muted: typeof patch.muted === 'boolean' ? patch.muted : settings.muted,
    masterVolume:
      patch.masterVolume !== undefined
        ? clampVolume100(patch.masterVolume, settings.masterVolume)
        : clampVolume100(settings.masterVolume, 75),
    musicVolume:
      patch.musicVolume !== undefined
        ? clampVolume100(patch.musicVolume, settings.musicVolume)
        : clampVolume100(settings.musicVolume, 60),
    sfxVolume:
      patch.sfxVolume !== undefined
        ? clampVolume100(patch.sfxVolume, settings.sfxVolume)
        : clampVolume100(settings.sfxVolume, 80),
    ambientVolume:
      patch.ambientVolume !== undefined
        ? clampVolume100(patch.ambientVolume, settings.ambientVolume)
        : clampVolume100(settings.ambientVolume, 50),
  };
}

export function selectEraMusicTheme(era: AudioEraTheme): EraAudioProfile {
  return ERA_PROFILES[era] ?? ERA_PROFILES.genesis;
}

export function resolveEffectiveChannelVolume(
  settings: AudioVfxSettings,
  channel: 'music' | 'sfx' | 'ambient'
): number {
  if (settings.muted) {
    return 0;
  }
  const master = clampVolume100(settings.masterVolume, 0) / 100;
  const rawChannel =
    channel === 'music'
      ? settings.musicVolume
      : channel === 'sfx'
        ? settings.sfxVolume
        : settings.ambientVolume;
  const channelNorm = clampVolume100(rawChannel, 0) / 100;
  const product = master * channelNorm;
  if (!Number.isFinite(product) || product <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(1, Number(product.toFixed(4))));
}

export function triggerSfxCueState(
  settings: AudioVfxSettings,
  cue: SfxCueType
): SfxCueTriggerResult {
  const channel = cue === 'city_ambient' ? 'ambient' : 'sfx';
  const effectiveVolume = resolveEffectiveChannelVolume(settings, channel);
  const shouldPlay = effectiveVolume > 0;
  const safeCount =
    Number.isFinite(settings.cuePlayCount) && settings.cuePlayCount >= 0
      ? Math.floor(settings.cuePlayCount)
      : 0;

  const updatedSettings: AudioVfxSettings = {
    ...settings,
    lastPlayedCue: cue,
    cuePlayCount: safeCount + 1,
  };

  return {
    updatedSettings,
    shouldPlay,
    effectiveVolume,
    labelFa: SFX_CUE_LABELS_FA[cue] ?? 'کلیک رابط',
  };
}

export function getVfxPerformanceProfile(intensity: VfxIntensity): VfxPerformanceProfile {
  return VFX_PROFILES[intensity] ?? VFX_PROFILES.medium;
}

export function playProceduralSfxCue(cue: SfxCueType, effectiveVolume: number): boolean {
  if (!Number.isFinite(effectiveVolume) || effectiveVolume <= 0) {
    return false;
  }
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return false;
    }

    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const cueConfig: Record<
      SfxCueType,
      { freq: number; type: OscillatorType; durationSec: number }
    > = {
      city_ambient: { freq: 196, type: 'sine', durationSec: 0.35 },
      forge_hammer: { freq: 140, type: 'triangle', durationSec: 0.18 },
      market_chime: { freq: 587.33, type: 'sine', durationSec: 0.25 },
      war_horn: { freq: 110, type: 'sawtooth', durationSec: 0.45 },
      dao_resonance: { freq: 432, type: 'sine', durationSec: 0.5 },
      ui_click: { freq: 720, type: 'square', durationSec: 0.08 },
      terra_touch: { freq: 480, type: 'sine', durationSec: 0.09 },
      spring_plant: { freq: 587.33, type: 'sine', durationSec: 0.22 },
      day_scrub: { freq: 330, type: 'sine', durationSec: 0.07 },
      biome_burst: { freq: 659.25, type: 'triangle', durationSec: 0.24 },
      upgrade_spark: { freq: 880, type: 'sine', durationSec: 0.28 },
    };

    const cfg = cueConfig[cue] ?? cueConfig.ui_click;
    const clampedGain = Math.max(0.001, Math.min(1, effectiveVolume)) * 0.25;

    osc.type = cfg.type;
    osc.frequency.setValueAtTime(cfg.freq, ctx.currentTime);
    gain.gain.setValueAtTime(clampedGain, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + cfg.durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + cfg.durationSec);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, Math.ceil(cfg.durationSec * 1000) + 60);

    return true;
  } catch {
    return false;
  }
}
