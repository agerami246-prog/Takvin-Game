import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { toArchetypeSeedId } from '../config/seedSkins';
import type { ConcreteSeedId, LegacySeedId } from '../types/game';

interface BackgroundMusicProps {
  seedId: ConcreteSeedId;
  accentColor: string;
  inline?: boolean;
  headless?: boolean;
  externalMuted?: boolean;
}

interface SeedAudioProfile {
  baseFreq: number;
  harmonicRatios: readonly [number, number, number];
  scaleRatios: readonly number[];
  chordProgressions: readonly number[];
  droneWave: OscillatorType;
  shimmerWave: OscillatorType;
  filterCutoff: number;
  lfoRate: number;
  chimeIntervalMs: number;
}

const BGM_MUTE_STORAGE_KEY = 'takvin_bgm_muted';

const SEED_AUDIO_PROFILES: Record<LegacySeedId, SeedAudioProfile> = {
  shadow: {
    baseFreq: 55,
    harmonicRatios: [1, 1.498, 2.0],
    scaleRatios: [1, 1.189, 1.498, 1.587, 2.0],
    chordProgressions: [1, 0.891, 0.794, 0.891],
    droneWave: 'triangle',
    shimmerWave: 'sine',
    filterCutoff: 380,
    lfoRate: 0.07,
    chimeIntervalMs: 3600,
  },
  cthulhu: {
    baseFreq: 51.91,
    harmonicRatios: [1, 1.414, 1.888],
    scaleRatios: [1, 1.059, 1.414, 1.682, 2.0],
    chordProgressions: [1, 0.944, 0.794, 0.891],
    droneWave: 'triangle',
    shimmerWave: 'sine',
    filterCutoff: 340,
    lfoRate: 0.06,
    chimeIntervalMs: 3800,
  },
  apocalyptic: {
    baseFreq: 61.74,
    harmonicRatios: [1, 1.498, 2.0],
    scaleRatios: [1, 1.122, 1.498, 1.782, 2.0],
    chordProgressions: [1, 0.891, 0.749, 0.841],
    droneWave: 'triangle',
    shimmerWave: 'triangle',
    filterCutoff: 440,
    lfoRate: 0.09,
    chimeIntervalMs: 3400,
  },
  norse: {
    baseFreq: 73.42,
    harmonicRatios: [1, 1.498, 2.0],
    scaleRatios: [1, 1.122, 1.335, 1.498, 1.782, 2.0],
    chordProgressions: [1, 0.891, 0.794, 0.891],
    droneWave: 'triangle',
    shimmerWave: 'sine',
    filterCutoff: 580,
    lfoRate: 0.08,
    chimeIntervalMs: 3100,
  },
  mythic: {
    baseFreq: 82.41,
    harmonicRatios: [1, 1.498, 2.0],
    scaleRatios: [1, 1.26, 1.498, 1.888, 2.245],
    chordProgressions: [1, 0.891, 0.794, 0.891],
    droneWave: 'triangle',
    shimmerWave: 'sine',
    filterCutoff: 680,
    lfoRate: 0.09,
    chimeIntervalMs: 3000,
  },
  egyptian: {
    baseFreq: 98.0,
    harmonicRatios: [1, 1.498, 2.119],
    scaleRatios: [1, 1.059, 1.26, 1.498, 1.587, 2.0],
    chordProgressions: [1, 0.891, 0.794, 0.944],
    droneWave: 'triangle',
    shimmerWave: 'triangle',
    filterCutoff: 720,
    lfoRate: 0.1,
    chimeIntervalMs: 3100,
  },
  steampunk: {
    baseFreq: 110.0,
    harmonicRatios: [1, 1.498, 2.0],
    scaleRatios: [1, 1.122, 1.335, 1.498, 1.782, 2.0],
    chordProgressions: [1, 0.891, 0.749, 0.891],
    droneWave: 'triangle',
    shimmerWave: 'sine',
    filterCutoff: 640,
    lfoRate: 0.12,
    chimeIntervalMs: 2900,
  },
  cyberpunk: {
    baseFreq: 123.47,
    harmonicRatios: [1, 1.498, 2.0],
    scaleRatios: [1, 1.189, 1.498, 1.782, 2.0, 2.378],
    chordProgressions: [1, 0.891, 0.794, 0.841],
    droneWave: 'sawtooth',
    shimmerWave: 'triangle',
    filterCutoff: 880,
    lfoRate: 0.14,
    chimeIntervalMs: 2700,
  },
  science: {
    baseFreq: 130.81,
    harmonicRatios: [1, 1.498, 2.0],
    scaleRatios: [1, 1.26, 1.498, 1.888, 2.245, 2.52],
    chordProgressions: [1, 0.891, 0.794, 0.891],
    droneWave: 'sine',
    shimmerWave: 'triangle',
    filterCutoff: 980,
    lfoRate: 0.11,
    chimeIntervalMs: 2800,
  },
  atlantis: {
    baseFreq: 146.83,
    harmonicRatios: [1, 1.498, 2.0],
    scaleRatios: [1, 1.189, 1.335, 1.498, 1.782, 2.245],
    chordProgressions: [1, 0.891, 0.794, 0.891],
    droneWave: 'sine',
    shimmerWave: 'sine',
    filterCutoff: 950,
    lfoRate: 0.09,
    chimeIntervalMs: 3000,
  },
  magic: {
    baseFreq: 164.81,
    harmonicRatios: [1, 1.498, 2.0],
    scaleRatios: [1, 1.189, 1.498, 1.888, 2.245, 2.52],
    chordProgressions: [1, 0.891, 0.794, 0.891],
    droneWave: 'triangle',
    shimmerWave: 'sine',
    filterCutoff: 1120,
    lfoRate: 0.1,
    chimeIntervalMs: 2800,
  },
  dreams: {
    baseFreq: 196.0,
    harmonicRatios: [1, 1.498, 2.0],
    scaleRatios: [1, 1.26, 1.498, 1.888, 2.245, 2.997],
    chordProgressions: [1, 0.891, 0.794, 0.891],
    droneWave: 'sine',
    shimmerWave: 'sine',
    filterCutoff: 1320,
    lfoRate: 0.08,
    chimeIntervalMs: 3000,
  },
  mystic: {
    baseFreq: 220.0,
    harmonicRatios: [1, 1.498, 2.0],
    scaleRatios: [1, 1.122, 1.498, 1.682, 2.0, 2.245],
    chordProgressions: [1, 0.891, 0.749, 0.891],
    droneWave: 'sine',
    shimmerWave: 'sine',
    filterCutoff: 1400,
    lfoRate: 0.07,
    chimeIntervalMs: 3300,
  },
  celestial: {
    baseFreq: 196.0,
    harmonicRatios: [1, 1.498, 2.0],
    scaleRatios: [1, 1.26, 1.498, 1.888, 2.245, 2.997],
    chordProgressions: [1, 0.891, 0.794, 0.891],
    droneWave: 'sine',
    shimmerWave: 'triangle',
    filterCutoff: 1550,
    lfoRate: 0.09,
    chimeIntervalMs: 2700,
  },
};

interface ActiveAudioNodes {
  ctx: AudioContext;
  masterGain: GainNode;
  oscillators: OscillatorNode[];
  chimeIntervalId: number;
  chordLoopIntervalId: number;
}

function readInitialMutePreference(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(BGM_MUTE_STORAGE_KEY) === '1';
    }
  } catch {
    // Ignore storage read errors
  }
  return false;
}

export const BackgroundMusic: React.FC<BackgroundMusicProps> = ({
  seedId,
  accentColor,
  inline = false,
  headless = false,
  externalMuted,
}) => {
  const [isMuted, setIsMuted] = useState<boolean>(() =>
    externalMuted !== undefined ? externalMuted : readInitialMutePreference(),
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSupported] = useState(
    () =>
      typeof window !== 'undefined' &&
      Boolean(
        window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext,
      ),
  );
  const nodesRef = useRef<ActiveAudioNodes | null>(null);

  const stopAudioEngine = useCallback(() => {
    const active = nodesRef.current;
    if (!active) return;

    window.clearInterval(active.chimeIntervalId);
    window.clearInterval(active.chordLoopIntervalId);
    const { ctx, masterGain, oscillators } = active;
    const now = ctx.currentTime;

    try {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
    } catch {
      // Ignore gain ramp errors on already closed context
    }

    window.setTimeout(() => {
      oscillators.forEach((osc) => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // Ignore already stopped oscillator
        }
      });
      if (ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    }, 280);

    nodesRef.current = null;
  }, []);

  const startAudioEngine = useCallback((targetSeedId: ConcreteSeedId) => {
    if (nodesRef.current) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const archetype = toArchetypeSeedId(targetSeedId);
    const profile = SEED_AUDIO_PROFILES[archetype];
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.14, now + 1.4);
    masterGain.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(profile.filterCutoff, now);
    filter.Q.setValueAtTime(1.2, now);
    filter.connect(masterGain);

    // افکت اکوی فضایی برای حس عمق و آرامش حماسی
    const delay = ctx.createDelay(1.2);
    delay.delayTime.setValueAtTime(0.45, now);
    const feedback = ctx.createGain();
    feedback.gain.setValueAtTime(0.36, now);
    const wetGain = ctx.createGain();
    wetGain.gain.setValueAtTime(0.3, now);

    filter.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wetGain);
    wetGain.connect(masterGain);

    // LFO برای تنفس آرام و سینمایی فیلتر
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(profile.lfoRate, now);
    lfoGain.gain.setValueAtTime(profile.filterCutoff * 0.26, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    const oscillators: OscillatorNode[] = [lfo];
    const padVoices: Array<{ osc: OscillatorNode; ratio: number }> = [];
    const voiceGains = [0.36, 0.22, 0.14];
    const detunes = [-5, 4, -7];

    profile.harmonicRatios.forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      const voiceGain = ctx.createGain();
      osc.type = idx === 2 ? profile.shimmerWave : profile.droneWave;
      osc.frequency.setValueAtTime(profile.baseFreq * ratio, now);
      osc.detune.setValueAtTime(detunes[idx] ?? 0, now);
      voiceGain.gain.setValueAtTime(voiceGains[idx] ?? 0.16, now);
      osc.connect(voiceGain);
      voiceGain.connect(filter);
      osc.start(now);
      oscillators.push(osc);
      padVoices.push({ osc, ratio });
    });

    // چرخه آکوردهای حماسی تکرارشونده (Loop)
    let chordStep = 0;
    const stepEpicChordLoop = () => {
      if (ctx.state === 'closed') return;
      chordStep = (chordStep + 1) % profile.chordProgressions.length;
      const chordRootRatio = profile.chordProgressions[chordStep];
      const t = ctx.currentTime;
      padVoices.forEach(({ osc, ratio }) => {
        osc.frequency.setTargetAtTime(profile.baseFreq * chordRootRatio * ratio, t, 0.85);
      });
    };

    const chordLoopIntervalId = window.setInterval(stepEpicChordLoop, 4200);

    // نت‌های آرام و حماسی ملودیک روی گام بذر (تکرار شونده)
    let noteCursor = 0;
    const triggerEpicMelodyNote = () => {
      if (ctx.state === 'closed') return;
      const t = ctx.currentTime;
      const chordRoot = profile.chordProgressions[chordStep];
      const scaleRatio = profile.scaleRatios[noteCursor % profile.scaleRatios.length];
      noteCursor += 1;

      const chimeOsc = ctx.createOscillator();
      const chimeGain = ctx.createGain();

      chimeOsc.type = 'sine';
      chimeOsc.frequency.setValueAtTime(profile.baseFreq * chordRoot * scaleRatio * 2, t);
      chimeGain.gain.setValueAtTime(0.0001, t);
      chimeGain.gain.linearRampToValueAtTime(0.095, t + 0.3);
      chimeGain.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);

      chimeOsc.connect(chimeGain);
      chimeGain.connect(filter);
      chimeOsc.start(t);
      chimeOsc.stop(t + 2.9);
    };

    triggerEpicMelodyNote();
    const chimeIntervalId = window.setInterval(
      triggerEpicMelodyNote,
      profile.chimeIntervalMs,
    );

    nodesRef.current = {
      ctx,
      masterGain,
      oscillators,
      chimeIntervalId,
      chordLoopIntervalId,
    };
    setIsPlaying(true);
  }, []);

  // Auto-start looping BGM smoothly on first user interaction unless explicitly muted
  useEffect(() => {
    if (!isSupported || isMuted || isPlaying) return;

    const unlockAndStart = () => {
      startAudioEngine(seedId);
    };

    window.addEventListener('pointerdown', unlockAndStart, { once: true, passive: true });
    window.addEventListener('keydown', unlockAndStart, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAndStart);
      window.removeEventListener('keydown', unlockAndStart);
    };
  }, [isSupported, isMuted, isPlaying, seedId, startAudioEngine]);

  // Switch musical scale smoothly when seedId changes while playing
  useEffect(() => {
    if (!isPlaying || isMuted) return;
    stopAudioEngine();
    startAudioEngine(seedId);
  }, [seedId, isPlaying, isMuted, startAudioEngine, stopAudioEngine]);

  useEffect(() => {
    return () => {
      stopAudioEngine();
    };
  }, [stopAudioEngine]);

  const handleToggle = () => {
    if (!isSupported) return;
    if (isPlaying && !isMuted) {
      stopAudioEngine();
      setIsPlaying(false);
      setIsMuted(true);
      try {
        window.localStorage.setItem(BGM_MUTE_STORAGE_KEY, '1');
      } catch {
        // Ignore storage write errors
      }
    } else {
      setIsMuted(false);
      try {
        window.localStorage.setItem(BGM_MUTE_STORAGE_KEY, '0');
      } catch {
        // Ignore storage write errors
      }
      startAudioEngine(seedId);
    }
  };

  // Sync with external mute state when controlled by parent menu/preferences
  useEffect(() => {
    if (externalMuted === undefined) return;
    setIsMuted(externalMuted);
    if (externalMuted) {
      if (isPlaying) {
        stopAudioEngine();
        setIsPlaying(false);
      }
      try {
        window.localStorage.setItem(BGM_MUTE_STORAGE_KEY, '1');
      } catch {
        // Ignore storage write errors
      }
    } else {
      try {
        window.localStorage.setItem(BGM_MUTE_STORAGE_KEY, '0');
      } catch {
        // Ignore storage write errors
      }
      if (isSupported && !isPlaying) {
        startAudioEngine(seedId);
      }
    }
  }, [externalMuted, isPlaying, isSupported, seedId, startAudioEngine, stopAudioEngine]);

  if (!isSupported || headless) return null;

  const isActive = isPlaying && !isMuted;

  if (inline) {
    return (
      <button
        type="button"
        onClick={handleToggle}
        aria-pressed={isActive}
        aria-label={isActive ? 'قطع موسیقی پس‌زمینه' : 'پخش موسیقی پس‌زمینه'}
        title={isActive ? 'قطع موسیقی' : 'پخش موسیقی'}
        className={`pointer-events-auto min-w-[44px] min-h-[44px] px-2 py-1 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 shrink-0 cursor-pointer ${
          isActive
            ? 'bg-slate-900/90 text-white'
            : 'bg-slate-900/85 text-slate-400 border-white/15 hover:text-white hover:border-slate-500'
        }`}
        style={
          isActive
            ? {
                borderColor: `${accentColor}aa`,
              }
            : undefined
        }
      >
        {isActive ? (
          <Volume2
            className="w-4 h-4 shrink-0"
            style={{ color: accentColor }}
            aria-hidden="true"
          />
        ) : (
          <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span className="text-[10px] font-extrabold leading-none whitespace-nowrap">
          {isActive ? 'صدا' : 'بی‌صدا'}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={isActive}
      aria-label={isActive ? 'قطع موسیقی پس‌زمینه' : 'پخش موسیقی پس‌زمینه'}
      title={isActive ? 'قطع موسیقی' : 'پخش موسیقی'}
      className={`fixed portrait:bottom-[70px] landscape:bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-3 sm:right-4 z-40 w-11 h-11 rounded-full border-2 flex items-center justify-center bg-[#0b1120]/95 transition-all cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 shadow-[0_8px_24px_rgba(0,0,0,0.65)] ${
        isActive
          ? 'bg-[#171130]/95 text-white'
          : 'bg-[#0b1120]/95 text-slate-400 border-slate-700 hover:text-white hover:border-slate-500'
      }`}
      style={
        isActive
          ? {
              borderColor: accentColor,
              boxShadow: `0 0 20px -4px ${accentColor}88`,
            }
          : undefined
      }
    >
      {isActive ? (
        <Volume2
          className="w-5 h-5"
          style={{ color: accentColor }}
          aria-hidden="true"
        />
      ) : (
        <VolumeX className="w-5 h-5" aria-hidden="true" />
      )}
    </button>
  );
};
