import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Minimize2, Volume2, VolumeX, X } from 'lucide-react';
import {
  computeAdvisorHighlightPulse,
  type CosmicAdvisorCue,
  type CosmicAdvisorMood,
  type CosmicAdvisorTargetKey,
} from '../utils/cosmicAdvisorEngine';
import { playTactileSfxSafe, type TactileSfxKind } from '../utils/dynamicAudioFeelEngine';

export interface CosmicAdvisorOverlayProps {
  cue: CosmicAdvisorCue | null;
  isAdvisorMuted?: boolean;
  portraitSrc?: string;
  topOffsetPx?: number;
  maxWidthPx?: number;
  onCollapseWidget?: () => void;
  onMeasuredHeightChange?: (heightPx: number) => void;
  onSelectTarget: (targetKey: CosmicAdvisorTargetKey, cue: CosmicAdvisorCue) => void;
  onDismissCue: (cueId: string) => void;
  onToggleMute: () => void;
}

interface MoodPalette {
  ringColor: string;
  accentHex: string;
  secondaryHex: string;
  cardBorderClass: string;
  titleTextClass: string;
  actionButtonClass: string;
  pointerTextClass: string;
  glowRgba: string;
}

const MOOD_PALETTES: Record<CosmicAdvisorMood, MoodPalette> = {
  welcome: {
    ringColor: '#F59E0B',
    accentHex: '#FBBF24',
    secondaryHex: '#FDE68A',
    cardBorderClass: 'border-amber-400/45',
    titleTextClass: 'text-amber-200',
    actionButtonClass:
      'bg-amber-400 hover:bg-amber-300 text-slate-950 focus-visible:ring-amber-200',
    pointerTextClass: 'text-amber-300',
    glowRgba: 'rgba(245, 158, 11, 0.36)',
  },
  guide: {
    ringColor: '#38BDF8',
    accentHex: '#38BDF8',
    secondaryHex: '#BAE6FD',
    cardBorderClass: 'border-sky-400/45',
    titleTextClass: 'text-sky-200',
    actionButtonClass:
      'bg-sky-400 hover:bg-sky-300 text-slate-950 focus-visible:ring-sky-200',
    pointerTextClass: 'text-sky-300',
    glowRgba: 'rgba(56, 189, 248, 0.36)',
  },
  celebrate: {
    ringColor: '#34D399',
    accentHex: '#34D399',
    secondaryHex: '#A7F3D0',
    cardBorderClass: 'border-emerald-400/45',
    titleTextClass: 'text-emerald-200',
    actionButtonClass:
      'bg-emerald-400 hover:bg-emerald-300 text-slate-950 focus-visible:ring-emerald-200',
    pointerTextClass: 'text-emerald-300',
    glowRgba: 'rgba(52, 211, 153, 0.36)',
  },
  alert: {
    ringColor: '#FB7185',
    accentHex: '#FB7185',
    secondaryHex: '#FECDD3',
    cardBorderClass: 'border-rose-400/50',
    titleTextClass: 'text-rose-200',
    actionButtonClass:
      'bg-rose-400 hover:bg-rose-300 text-slate-950 focus-visible:ring-rose-200',
    pointerTextClass: 'text-rose-300',
    glowRgba: 'rgba(251, 113, 133, 0.38)',
  },
};

function resolveTargetSfx(targetKey: CosmicAdvisorTargetKey): TactileSfxKind {
  switch (targetKey) {
    case 'build':
      return 'build_place';
    case 'hall_of_laws':
      return 'dao_unlock';
    case 'market':
      return 'coin_gain';
    case 'dungeon':
      return 'combat_hit';
    case 'evolution':
    case 'council':
      return 'upgrade_chime';
    default:
      return 'ui_tap';
  }
}

function triggerOptionalSfx(kind: TactileSfxKind, muted: boolean): void {
  try {
    playTactileSfxSafe(kind, { muted });
  } catch {
    // Safe no-op in SSR or headless test environments
  }
}

const CosmicAdvisorPortraitMedallion: React.FC<{
  mood: CosmicAdvisorMood;
  titleFa: string;
  portraitSrc?: string;
}> = ({ mood, titleFa, portraitSrc }) => {
  const [imageError, setImageError] = useState(false);
  const palette = MOOD_PALETTES[mood] ?? MOOD_PALETTES.guide;

  useEffect(() => {
    setImageError(false);
  }, [portraitSrc]);

  const showImage = Boolean(portraitSrc && portraitSrc.trim().length > 0 && !imageError);

  return (
    <div
      className="relative w-12 h-12 shrink-0 rounded-full p-[2px] bg-slate-900/95 border border-white/15 shadow-[0_6px_18px_rgba(2,6,23,0.75)]"
      style={{ borderColor: `${palette.ringColor}88` }}
    >
      <div className="relative w-full h-full rounded-full overflow-hidden bg-slate-950 flex items-center justify-center">
        {showImage ? (
          <img
            src={portraitSrc}
            alt={titleFa}
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <svg
            viewBox="0 0 64 64"
            className="w-full h-full"
            role="img"
            aria-label="پرتره مشاور کیهانی"
          >
            <defs>
              <radialGradient id={`advisor-bg-${mood}`} cx="50%" cy="35%" r="65%">
                <stop offset="0%" stopColor={palette.accentHex} stopOpacity="0.34" />
                <stop offset="55%" stopColor="#0F172A" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#020617" stopOpacity="1" />
              </radialGradient>
              <linearGradient id={`advisor-cloak-${mood}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#1E293B" />
                <stop offset="100%" stopColor="#0F172A" />
              </linearGradient>
            </defs>

            {/* Deep celestial backdrop */}
            <circle cx="32" cy="32" r="31" fill={`url(#advisor-bg-${mood})`} />

            {/* Subtle astrolabe orbital arc */}
            <ellipse
              cx="32"
              cy="30"
              rx="24"
              ry="10"
              fill="none"
              stroke={palette.accentHex}
              strokeOpacity="0.4"
              strokeWidth="1.25"
              transform="rotate(-20 32 30)"
            />

            {/* Distant star points */}
            <circle cx="15" cy="18" r="1.2" fill={palette.secondaryHex} fillOpacity="0.85" />
            <circle cx="50" cy="16" r="1.4" fill={palette.secondaryHex} fillOpacity="0.75" />
            <circle cx="48" cy="42" r="1" fill={palette.secondaryHex} fillOpacity="0.65" />

            {/* Cosmic sage hood & shoulders */}
            <path
              d="M12 58 C14 45 21 40 32 40 C43 40 50 45 52 58 Z"
              fill={`url(#advisor-cloak-${mood})`}
              stroke={palette.accentHex}
              strokeOpacity="0.5"
              strokeWidth="1.2"
            />
            <path
              d="M19 36 C19 21 24 14 32 14 C40 14 45 21 45 36 C45 41 41 44 32 44 C23 44 19 41 19 36 Z"
              fill="#0F172A"
              stroke={palette.accentHex}
              strokeOpacity="0.65"
              strokeWidth="1.25"
            />

            {/* Serene luminous visage */}
            <ellipse cx="32" cy="30" rx="8.2" ry="9.5" fill="#1E293B" />
            {/* Luminous eyes */}
            <circle cx="28.7" cy="29.5" r="1.5" fill={palette.secondaryHex} />
            <circle cx="35.3" cy="29.5" r="1.5" fill={palette.secondaryHex} />
            {/* Forehead star crest */}
            <path
              d="M32 21.5 L33.1 24.4 L36 25.5 L33.1 26.6 L32 29.5 L30.9 26.6 L28 25.5 L30.9 24.4 Z"
              fill={palette.accentHex}
              fillOpacity="0.92"
              transform="scale(0.58) translate(23.1 13.8)"
            />
            {/* Calm collar filigree */}
            <path
              d="M25 42.5 Q32 46.5 39 42.5"
              fill="none"
              stroke={palette.accentHex}
              strokeOpacity="0.75"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>
    </div>
  );
};

export const CosmicAdvisorOverlay: React.FC<CosmicAdvisorOverlayProps> = ({
  cue,
  isAdvisorMuted = false,
  portraitSrc,
  topOffsetPx,
  maxWidthPx,
  onCollapseWidget,
  onMeasuredHeightChange,
  onSelectTarget,
  onDismissCue,
  onToggleMute,
}) => {
  const glowHaloRef = useRef<HTMLSpanElement | null>(null);
  const pointerArrowRef = useRef<HTMLSpanElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const onMeasuredHeightChangeRef = useRef(onMeasuredHeightChange);
  onMeasuredHeightChangeRef.current = onMeasuredHeightChange;
  const lastReportedHeightRef = useRef<number | null>(null);

  useEffect(() => {
    const emitHeight = (height: number) => {
      if (lastReportedHeightRef.current === height) return;
      lastReportedHeightRef.current = height;
      onMeasuredHeightChangeRef.current?.(height);
    };

    if (!cue || isAdvisorMuted) {
      emitHeight(0);
      return;
    }
    const cardEl = cardRef.current;
    if (!cardEl || typeof window === 'undefined') {
      return;
    }

    const reportHeight = () => {
      const measured = Math.ceil(cardEl.getBoundingClientRect().height);
      if (Number.isFinite(measured) && measured > 0) {
        emitHeight(measured);
      }
    };

    reportHeight();

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => reportHeight());
      observer.observe(cardEl);
      return () => {
        observer.disconnect();
      };
    }

    window.addEventListener('resize', reportHeight, { passive: true });
    return () => {
      window.removeEventListener('resize', reportHeight);
    };
  }, [cue?.id, isAdvisorMuted]);

  useEffect(() => {
    if (!cue || typeof window === 'undefined') {
      return;
    }

    const applyPulse = (elapsedSec: number) => {
      const pulse = computeAdvisorHighlightPulse(elapsedSec);
      if (glowHaloRef.current) {
        glowHaloRef.current.style.opacity = String(pulse.glowOpacity);
        glowHaloRef.current.style.transform = `scale(${pulse.scale})`;
      }
      if (pointerArrowRef.current) {
        pointerArrowRef.current.style.transform = `translate3d(0, ${pulse.offsetY}px, 0)`;
      }
    };

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || typeof window.requestAnimationFrame !== 'function') {
      applyPulse(0);
      return;
    }

    let rafId = 0;
    const startMs = performance.now();

    const tick = (nowMs: number) => {
      const elapsedSec = (nowMs - startMs) / 1000;
      applyPulse(elapsedSec);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [cue?.id]);

  if (!cue || isAdvisorMuted) {
    return null;
  }

  const palette = MOOD_PALETTES[cue.mood] ?? MOOD_PALETTES.guide;
  const baselinePulse = computeAdvisorHighlightPulse(0);

  const hasExplicitTopOffset =
    typeof topOffsetPx === 'number' && Number.isFinite(topOffsetPx) && topOffsetPx >= 0;
  const hasExplicitMaxWidth =
    typeof maxWidthPx === 'number' && Number.isFinite(maxWidthPx) && maxWidthPx > 0;

  const asideStyle: React.CSSProperties | undefined =
    hasExplicitTopOffset || hasExplicitMaxWidth
      ? {
          ...(hasExplicitTopOffset ? { top: `${Math.ceil(topOffsetPx)}px` } : {}),
          ...(hasExplicitMaxWidth ? { maxWidth: `${Math.floor(maxWidthPx)}px` } : {}),
        }
      : undefined;

  return (
    <aside
      dir="rtl"
      aria-live="polite"
      aria-label="راهنمای مشاور کیهانی"
      style={asideStyle}
      className={`fixed ${
        hasExplicitTopOffset
          ? ''
          : 'top-[calc(var(--safe-top,0px)+4.5rem)] md:top-[calc(var(--safe-top,0px)+4.25rem)]'
      } start-2.5 md:start-4 z-30 pointer-events-none ${
        hasExplicitMaxWidth ? '' : 'max-w-[min(92vw,372px)]'
      } w-full`}
    >
      <div
        ref={cardRef}
        className={`pointer-events-auto rounded-2xl border ${palette.cardBorderClass} bg-slate-950/92 text-slate-100 shadow-[0_14px_34px_rgba(2,6,23,0.74)] backdrop-blur-md p-3 transition-opacity duration-200`}
      >
        <div className="flex items-start gap-2.5">
          {/* Sleek cosmic advisor portrait medallion */}
          <CosmicAdvisorPortraitMedallion
            mood={cue.mood}
            titleFa={cue.titleFa}
            portraitSrc={portraitSrc}
          />

          {/* Compact RTL speech card copy */}
          <div className="min-w-0 flex-1 text-right">
            <div className="flex items-center justify-between gap-1.5">
              <h3 className={`text-xs font-extrabold truncate leading-snug ${palette.titleTextClass}`}>
                {cue.titleFa}
              </h3>

              {/* Collapse, Mute & Dismiss actions with >= 44px mobile tap targets */}
              <div className="flex items-center gap-1 shrink-0 -mt-1.5 -me-1">
                {onCollapseWidget && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerOptionalSfx('ui_tap', isAdvisorMuted);
                      onCollapseWidget();
                    }}
                    aria-label="جمع کردن کارت مشاور کیهانی"
                    title="جمع کردن کارت مشاور"
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-w-[34px] md:min-h-[34px] rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/80 active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                  >
                    <Minimize2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    triggerOptionalSfx('ui_tap', isAdvisorMuted);
                    onToggleMute();
                  }}
                  aria-label="بی‌صدا کردن مشاور کیهانی"
                  aria-pressed={isAdvisorMuted}
                  title="بی‌صدا کردن مشاور"
                  className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-w-[34px] md:min-h-[34px] rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/80 active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                >
                  {isAdvisorMuted ? (
                    <VolumeX className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerOptionalSfx('ui_tap', isAdvisorMuted);
                    onDismissCue(cue.id);
                  }}
                  aria-label="بستن این پیشنهاد مشاور"
                  title="بستن پیشنهاد"
                  className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-w-[34px] md:min-h-[34px] rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/80 active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Single-line crisp Persian advisor message */}
            <p
              title={cue.messageFa}
              className="mt-0.5 text-xs font-medium text-slate-200 truncate leading-relaxed"
            >
              {cue.messageFa}
            </p>
          </div>
        </div>

        {/* Tactile glowing action pill + gently animated pointing indicator */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="relative flex-1 min-w-0">
            {/* Luminous highlight aura driven by computeAdvisorHighlightPulse */}
            <span
              ref={glowHaloRef}
              aria-hidden="true"
              className="pointer-events-none absolute -inset-0.5 rounded-full blur-sm will-change-transform"
              style={{
                backgroundColor: palette.glowRgba,
                opacity: baselinePulse.glowOpacity,
                transform: `scale(${baselinePulse.scale})`,
              }}
            />

            <button
              type="button"
              onClick={() => {
                triggerOptionalSfx(resolveTargetSfx(cue.targetKey), isAdvisorMuted);
                onSelectTarget(cue.targetKey, cue);
              }}
              className={`relative w-full inline-flex items-center justify-between gap-2 min-h-[44px] px-4 py-2 rounded-full text-xs font-extrabold shadow-md active:scale-[0.98] transition cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 ${palette.actionButtonClass}`}
            >
              <span className="truncate">{cue.targetLabelFa}</span>
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>

          {/* Tactile pointing indicator */}
          <span
            ref={pointerArrowRef}
            aria-hidden="true"
            className={`shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-full border border-white/10 bg-slate-900/90 will-change-transform ${palette.pointerTextClass}`}
            style={{
              transform: `translate3d(0, ${baselinePulse.offsetY}px, 0)`,
            }}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
              <path
                d="M12 4V18M12 18L6.5 12.5M12 18L17.5 12.5"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </div>
      </div>
    </aside>
  );
};

export default CosmicAdvisorOverlay;
