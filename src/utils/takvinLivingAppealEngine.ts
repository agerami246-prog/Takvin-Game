/**
 * Takvin Living Appeal & Ultra-Light Polish Engine
 *
 * Synthesizes:
 * - Art & Lore Director + Graphics Studio: Official Takvin Persian Palette
 *   (#14B8A6 Nishapur Turquoise, #1E3A8A Lapis, #D97706 Achaemenid Gold, #C27849 Ochre)
 *   for zero-WebGL atmospheric framing across Dawn / Day / Golden Hour / Starry Night.
 * - Gamification Squad + Show, Don't Tell Squad: Zero-text-wall Architect Momentum Streak
 *   (2-3 word Persian badges + ZzFX micro-SFX escalation) with Zero-Allocation safety.
 * - Graphics & Performance Architect + 3D Optimization Studio: Adaptive HUD blur bypass
 *   for Windows WebView2 / integrated laptops + decorative useFrame frame-striding.
 */

import type { GraphicsQuality } from './graphicsProfile';
import type { MicroSfxId } from './zzfxMicroSfxEngine';

export type PersianAtmospherePhase = 'dawn' | 'day' | 'golden_hour' | 'night';

export interface PersianAtmosphericFraming {
  readonly phase: PersianAtmospherePhase;
  readonly radialOverlayGradient: string;
  readonly topRimGradient: string;
  readonly opacity: number;
  readonly accentHex: string;
}

export type ArchitectActionKind = 'build' | 'upgrade' | 'terraform' | 'milestone' | 'reward';

export interface ArchitectMomentumState {
  readonly streakCount: number;
  readonly lastActionMs: number;
  readonly badgeFa: string | null;
  readonly badgeEn: string | null;
  readonly tier: 'idle' | 'spark' | 'bloom' | 'radiance' | 'golden_age';
  readonly accentHex: string;
  readonly sfxId: MicroSfxId;
  readonly pulseId: number;
}

export const INITIAL_ARCHITECT_MOMENTUM_STATE: ArchitectMomentumState = {
  streakCount: 0,
  lastActionMs: 0,
  badgeFa: null,
  badgeEn: null,
  tier: 'idle',
  accentHex: '#14B8A6',
  sfxId: 'ui_click',
  pulseId: 0,
};

export const ARCHITECT_MOMENTUM_WINDOW_MS = 8_000;
export const ARCHITECT_MOMENTUM_MAX_STREAK = 12;

function clamp01(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function toPersianDigits(num: number): string {
  const digits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(Math.max(0, Math.floor(num))).replace(/\d/g, (d) => digits[Number(d)] ?? d);
}

/**
 * Resolves the atmospheric phase from normalized day progress (0..1) and night intensity (0..1).
 */
export function resolvePersianAtmospherePhase(
  dayProgress01: number,
  nightIntensity: number,
): PersianAtmospherePhase {
  const p = clamp01(dayProgress01);
  const night = clamp01(nightIntensity);

  if (night >= 0.62) return 'night';
  if (p >= 0.16 && p <= 0.30) return 'dawn';
  if (p >= 0.68 && p <= 0.84) return 'golden_hour';
  if (night >= 0.35) return 'golden_hour';
  return 'day';
}

/**
 * Computes zero-WebGL, zero-Draw-Call CSS atmospheric framing using Takvin's official Persian palette.
 */
export function computePersianAtmosphericFraming(input: {
  readonly dayProgress01: number;
  readonly nightIntensity: number;
  readonly isIranShahrActive?: boolean;
  readonly prefersReducedMotion?: boolean;
}): PersianAtmosphericFraming {
  const phase = resolvePersianAtmospherePhase(input.dayProgress01, input.nightIntensity);
  const boost = input.isIranShahrActive ? 1.12 : 1;
  const motionScale = input.prefersReducedMotion ? 0.72 : 1;

  switch (phase) {
    case 'dawn':
      return {
        phase,
        accentHex: '#D97706',
        opacity: Number(Math.min(0.9, 0.58 * boost * motionScale).toFixed(3)),
        radialOverlayGradient:
          'radial-gradient(ellipse at 50% 42%, transparent 60%, rgba(194, 120, 73, 0.16) 86%, rgba(30, 58, 138, 0.28) 100%)',
        topRimGradient:
          'linear-gradient(180deg, rgba(217, 119, 6, 0.14) 0%, transparent 18%)',
      };
    case 'golden_hour':
      return {
        phase,
        accentHex: '#F59E0B',
        opacity: Number(Math.min(0.92, 0.66 * boost * motionScale).toFixed(3)),
        radialOverlayGradient:
          'radial-gradient(ellipse at 50% 44%, transparent 56%, rgba(217, 119, 6, 0.20) 84%, rgba(120, 53, 15, 0.30) 100%)',
        topRimGradient:
          'linear-gradient(180deg, rgba(245, 158, 11, 0.18) 0%, transparent 20%)',
      };
    case 'night':
      return {
        phase,
        accentHex: '#14B8A6',
        opacity: Number(Math.min(0.92, 0.68 * boost * motionScale).toFixed(3)),
        radialOverlayGradient:
          'radial-gradient(ellipse at 50% 45%, transparent 56%, rgba(20, 184, 166, 0.10) 80%, rgba(15, 23, 42, 0.42) 100%)',
        topRimGradient:
          'linear-gradient(180deg, rgba(30, 58, 138, 0.22) 0%, transparent 22%)',
      };
    case 'day':
    default:
      return {
        phase: 'day',
        accentHex: '#14B8A6',
        opacity: Number(Math.min(0.85, 0.46 * boost * motionScale).toFixed(3)),
        radialOverlayGradient:
          'radial-gradient(ellipse at 50% 45%, transparent 64%, rgba(20, 184, 166, 0.08) 88%, rgba(30, 58, 138, 0.18) 100%)',
        topRimGradient:
          'linear-gradient(180deg, rgba(20, 184, 166, 0.10) 0%, transparent 16%)',
      };
  }
}

/**
 * Advances the Architect Momentum Streak (Gamification + Show, Don't Tell).
 * Keeps badges strictly within 2-4 words in fluent Persian with zero text walls.
 */
export function advanceArchitectMomentumStreak(
  prev: ArchitectMomentumState,
  actionKind: ArchitectActionKind,
  nowMs: number,
): ArchitectMomentumState {
  const safeNow = Number.isFinite(nowMs) && nowMs > 0 ? nowMs : prev.lastActionMs + 1000;
  const withinWindow =
    prev.lastActionMs > 0 &&
    safeNow >= prev.lastActionMs &&
    safeNow - prev.lastActionMs <= ARCHITECT_MOMENTUM_WINDOW_MS;

  const weight = actionKind === 'milestone' || actionKind === 'upgrade' ? 2 : 1;
  const nextCount = Math.min(
    ARCHITECT_MOMENTUM_MAX_STREAK,
    withinWindow ? prev.streakCount + weight : weight,
  );
  const nextPulseId = prev.pulseId + 1;

  if (nextCount >= 5) {
    return {
      streakCount: nextCount,
      lastActionMs: safeNow,
      badgeFa: `عصر طلایی ×${toPersianDigits(nextCount)}`,
      badgeEn: `Golden Surge ×${nextCount}`,
      tier: 'golden_age',
      accentHex: '#F59E0B',
      sfxId: 'level_up',
      pulseId: nextPulseId,
    };
  }
  if (nextCount >= 4) {
    return {
      streakCount: nextCount,
      lastActionMs: safeNow,
      badgeFa: `اوج معماری ×${toPersianDigits(nextCount)}`,
      badgeEn: `Master Flow ×${nextCount}`,
      tier: 'radiance',
      accentHex: '#D97706',
      sfxId: 'coin_chime',
      pulseId: nextPulseId,
    };
  }
  if (nextCount >= 3) {
    return {
      streakCount: nextCount,
      lastActionMs: safeNow,
      badgeFa: `شکوفایی ×${toPersianDigits(nextCount)}`,
      badgeEn: `Flourish ×${nextCount}`,
      tier: 'bloom',
      accentHex: '#14B8A6',
      sfxId: 'coin_chime',
      pulseId: nextPulseId,
    };
  }
  if (nextCount >= 2) {
    return {
      streakCount: nextCount,
      lastActionMs: safeNow,
      badgeFa: `نبض سازندگی ×${toPersianDigits(nextCount)}`,
      badgeEn: `Momentum ×${nextCount}`,
      tier: 'spark',
      accentHex: '#38BDF8',
      sfxId: 'build_thud',
      pulseId: nextPulseId,
    };
  }

  return {
    streakCount: nextCount,
    lastActionMs: safeNow,
    badgeFa: null,
    badgeEn: null,
    tier: 'idle',
    accentHex: '#14B8A6',
    sfxId: actionKind === 'build' ? 'build_thud' : 'ui_click',
    pulseId: nextPulseId,
  };
}

/**
 * Forces backdrop-blur OFF on Windows Tauri/WebView2, integrated laptop GPUs, and
 * ultra-budget phones to eliminate 10-20ms per-frame compositor blur readbacks over WebGL.
 */
export function resolveAdaptiveHudBlurMode(
  baseBlurMode: 'on' | 'off',
  bypassSecondaryCanvas: boolean,
): 'on' | 'off' {
  if (bypassSecondaryCanvas) return 'off';
  return baseBlurMode;
}

/**
 * Zero-allocation decorative useFrame stride helper.
 * On 'low' quality (laptops/Nokia 6), decorative ambient loops run every 2nd frame
 * (accumulating delta so motion stays smooth at half the CPU overhead).
 */
export function shouldStepDecorativeFrame(
  frameIndex: number,
  graphicsQuality: GraphicsQuality,
  prefersReducedMotion: boolean,
): boolean {
  if (prefersReducedMotion) return false;
  if (!Number.isFinite(frameIndex)) return true;
  if (graphicsQuality === 'low') {
    return (Math.floor(frameIndex) & 1) === 0;
  }
  return true;
}
