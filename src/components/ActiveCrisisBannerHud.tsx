import React, { useCallback, useEffect, useRef } from 'react';
import { AlertTriangle, Clock, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  formatCrisisRemainingMmSs,
  type ActiveTangibleCrisis,
} from '../utils/realTimeCrisisLifecycleEngine';

export interface ActiveCrisisBannerHudProps {
  readonly activeCrisis: ActiveTangibleCrisis | null;
  readonly nowMs: number;
  readonly topOffsetPx: number;
  readonly isMobile: boolean;
  readonly prefersReducedMotion?: boolean;
  readonly onOpenCommandCenter: () => void;
  readonly onMeasuredHeightChange?: (heightPx: number) => void;
}

function stopCanvasPropagation(event: React.SyntheticEvent): void {
  event.stopPropagation();
}

/**
 * Ultra-slim single-line HUD crisis banner (`⚠️ عنوان کوتاه · تایمر · واکنش سریع`).
 * Full description, mitigation progress, and choices stay inside `CrisisModal`.
 */
export const ActiveCrisisBannerHud: React.FC<ActiveCrisisBannerHudProps> = ({
  activeCrisis,
  nowMs,
  topOffsetPx,
  isMobile,
  prefersReducedMotion = false,
  onOpenCommandCenter,
  onMeasuredHeightChange,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const measuredCbRef = useRef(onMeasuredHeightChange);
  measuredCbRef.current = onMeasuredHeightChange;
  const lastHeightRef = useRef<number | null>(null);

  const isVisible =
    activeCrisis !== null &&
    (activeCrisis.phase === 'forewarning' || activeCrisis.phase === 'active');

  useEffect(() => {
    const emit = (h: number) => {
      if (lastHeightRef.current === h) return;
      lastHeightRef.current = h;
      measuredCbRef.current?.(h);
    };

    if (!isVisible) {
      emit(0);
      return;
    }

    const el = cardRef.current;
    if (!el || typeof window === 'undefined') {
      emit(isMobile ? 52 : 52);
      return;
    }

    const report = () => {
      const measured = Math.ceil(el.getBoundingClientRect().height);
      if (Number.isFinite(measured) && measured > 0) {
        emit(measured);
      }
    };

    report();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(() => report());
      observer.observe(el);
    }
    window.addEventListener('resize', report, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', report);
    };
  }, [isVisible, activeCrisis?.phase, activeCrisis?.id, isMobile]);

  const handleOpenClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      onOpenCommandCenter();
    },
    [onOpenCommandCenter],
  );

  if (!isVisible || !activeCrisis) {
    return null;
  }

  const isForewarning = activeCrisis.phase === 'forewarning';
  const remainingLabel = formatCrisisRemainingMmSs(activeCrisis.phaseEndsAtMs, nowMs);
  const safeTopPx = Math.max(8, Math.round(Number.isFinite(topOffsetPx) ? topOffsetPx : 60));

  return (
    <div
      dir="rtl"
      style={{ top: `${safeTopPx}px` }}
      className="pointer-events-none fixed inset-x-2 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-[49] w-auto sm:w-[min(92vw,520px)] max-w-full"
    >
      <div
        ref={cardRef}
        role="region"
        aria-label={isForewarning ? 'هشدار رویداد' : 'آشوب فعال'}
        onPointerDown={stopCanvasPropagation}
        onPointerMove={stopCanvasPropagation}
        onTouchStart={stopCanvasPropagation}
        onTouchMove={stopCanvasPropagation}
        onWheel={stopCanvasPropagation}
        className={`pointer-events-auto w-full min-h-[48px] rounded-xl sm:backdrop-blur-md border px-2 py-1 shadow-[0_8px_22px_rgba(2,6,23,0.72)] flex items-center gap-2 ${
          isForewarning
            ? 'bg-[#1a1206]/96 border-amber-400/55 text-amber-50'
            : 'bg-[#1b0710]/96 border-rose-500/65 text-rose-50'
        } ${prefersReducedMotion ? '' : 'transition-colors duration-200'}`}
      >
        <span
          className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
            isForewarning
              ? 'bg-amber-500/20 border-amber-400/45 text-amber-300'
              : 'bg-rose-500/20 border-rose-400/55 text-rose-300'
          }`}
          aria-hidden="true"
        >
          {isForewarning ? (
            <AlertTriangle className="w-3.5 h-3.5" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5" />
          )}
        </span>

        <div className="flex items-center gap-1.5 min-w-0 flex-1 text-xs font-extrabold">
          <span className="text-white truncate min-w-0">{activeCrisis.crisisEvent.title}</span>
          <span aria-hidden="true" className="text-white/35 shrink-0">
            ·
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-amber-100/95 tabular-nums shrink-0 whitespace-nowrap">
            <Clock className="w-3 h-3 opacity-80 shrink-0" aria-hidden="true" />
            <span>{remainingLabel}</span>
          </span>
        </div>

        <button
          type="button"
          onClick={handleOpenClick}
          className={`min-w-[44px] min-h-[44px] px-2.5 py-1.5 rounded-lg border text-[11px] font-extrabold inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 ${
            isForewarning
              ? 'bg-amber-400 hover:bg-amber-300 border-amber-200 text-slate-950 focus-visible:ring-amber-200'
              : 'bg-rose-500 hover:bg-rose-400 border-rose-300 text-white focus-visible:ring-rose-200'
          } ${prefersReducedMotion ? '' : 'active:scale-95 transition-transform'}`}
        >
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>واکنش سریع</span>
        </button>
      </div>
    </div>
  );
};

export interface CrisisAtmosphericOverlayProps {
  readonly activeCrisis: ActiveTangibleCrisis | null;
  readonly prefersReducedMotion?: boolean;
}

/**
 * Lightweight, non-blocking ambient atmospheric overlay rendered only while
 * a real-time crisis is in its `active` phase. Zero JS animation loops.
 */
export const CrisisAtmosphericOverlay: React.FC<CrisisAtmosphericOverlayProps> = ({
  activeCrisis,
  prefersReducedMotion = false,
}) => {
  if (!activeCrisis || activeCrisis.phase !== 'active') {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[2] ${
        prefersReducedMotion ? '' : 'transition-opacity duration-500'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 45%, transparent 54%, rgba(225, 29, 72, 0.16) 100%)',
      }}
    />
  );
};
