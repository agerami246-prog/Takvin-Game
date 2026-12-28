import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createToastCountdownState,
  getToastProgressRatio,
  getToastRemainingMs,
  pauseToastCountdown,
  resolveLiterarySealDurationMs,
  resumeToastCountdown,
  type LiterarySealPayload,
  type ToastCountdownState,
} from '../utils/iranShahrLiterarySealEngine';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import { IranShahrPortraitBadge } from './IranShahrPortraitBadge';
import type { LiteraryPoet } from '../utils/iranShahrLiterarySealEngine';
import type { LiteraryPortraitId } from '../utils/iranShahrLiteraryEngine';

const POET_PORTRAIT_MAP: Readonly<Record<LiteraryPoet, LiteraryPortraitId>> = {
  فردوسی: 'ferdowsi',
  سعدی: 'saadi',
  مولانا: 'rumi',
};

export interface IranShahrLiterarySealToastProps {
  readonly seal: LiterarySealPayload | null;
  readonly isIranShahrActive: boolean;
  readonly queuedCount?: number;
  readonly onDismiss: () => void;
}

const stopOverlayEventPropagation = (
  event: React.SyntheticEvent<HTMLElement>,
): void => {
  event.stopPropagation();
};

/**
 * Literary & Narrative Seal Toast (سعدی، فردوسی/شاهنامه، مولانا).
 * - Adaptive 9–12s reading duration based on text length.
 * - Pause on Hover / Focus / Touch (resumes cleanly with remaining time).
 * - Subtle GPU-composited progress bar at bottom edge.
 * - Accessible close button (44x44px), Escape key, and Android hardware Back.
 * - Supports FIFO queue count badge so no unread literary text is dropped.
 */
export const IranShahrLiterarySealToast: React.FC<
  IranShahrLiterarySealToastProps
> = ({ seal, isIranShahrActive, queuedCount = 0, onDismiss }) => {
  const isVisible = Boolean(seal && isIranShahrActive);
  const totalDurationMs = useMemo(
    () => (seal ? resolveLiterarySealDurationMs(seal) : 9000),
    [seal],
  );

  const [isPaused, setIsPaused] = useState(false);
  const [progressRatio, setProgressRatio] = useState(1);
  const countdownRef = useRef<ToastCountdownState>(
    createToastCountdownState(totalDurationMs, Date.now()),
  );
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const sealIdentityKey = seal
    ? `${seal.couplet.id}:${seal.trigger}:${seal.contextLabel}:${totalDurationMs}`
    : '';

  useHardwareBackDismiss(isVisible, onDismiss, {
    id: 'iranshahr-literary-seal-toast',
    priority: 95,
    labelFa: 'امضای ادبی ایران‌شهر',
  });

  // Explicit Escape key dismiss for Windows/Desktop
  useEffect(() => {
    if (!isVisible || typeof window === 'undefined') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onDismissRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isVisible]);

  // Reset countdown whenever a new seal appears
  useEffect(() => {
    if (!isVisible || !seal) {
      setIsPaused(false);
      setProgressRatio(1);
      return;
    }
    countdownRef.current = createToastCountdownState(totalDurationMs, Date.now());
    setIsPaused(false);
    setProgressRatio(1);
  }, [isVisible, seal, sealIdentityKey, totalDurationMs]);

  const handlePause = useCallback(() => {
    countdownRef.current = pauseToastCountdown(countdownRef.current, Date.now());
    setIsPaused(true);
  }, []);

  const handleResume = useCallback(() => {
    countdownRef.current = resumeToastCountdown(countdownRef.current, Date.now());
    setIsPaused(false);
  }, []);

  // Lightweight interval-based timer (updates progress bar gently every 120ms, zero rAF churn)
  useEffect(() => {
    if (!isVisible || !seal || isPaused || typeof window === 'undefined') {
      return;
    }

    const tickInterval = window.setInterval(() => {
      const now = Date.now();
      const remaining = getToastRemainingMs(countdownRef.current, now);
      if (remaining <= 0) {
        window.clearInterval(tickInterval);
        onDismissRef.current();
        return;
      }
      setProgressRatio(getToastProgressRatio(countdownRef.current, now));
    }, 120);

    return () => {
      window.clearInterval(tickInterval);
    };
  }, [isVisible, seal, sealIdentityKey, isPaused]);

  if (!isVisible || !seal) {
    return null;
  }

  const safeQueuedCount = Number.isFinite(queuedCount) ? Math.max(0, Math.floor(queuedCount)) : 0;

  return (
    <aside
      dir="rtl"
      role="status"
      aria-live="polite"
      aria-label="امضای ادبی ایران‌شهر"
      data-toast-paused={isPaused ? 'true' : 'false'}
      data-toast-duration-ms={totalDurationMs}
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top,0px)+4.5rem)] z-[65] flex justify-center pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))]"
    >
      <div
        onClick={stopOverlayEventPropagation}
        onPointerDown={(e) => {
          stopOverlayEventPropagation(e);
          handlePause();
        }}
        onPointerUp={handleResume}
        onPointerCancel={handleResume}
        onMouseEnter={handlePause}
        onMouseLeave={handleResume}
        onFocus={handlePause}
        onBlur={handleResume}
        onTouchStart={(e) => {
          stopOverlayEventPropagation(e);
          handlePause();
        }}
        onTouchEnd={handleResume}
        onTouchCancel={handleResume}
        onWheel={stopOverlayEventPropagation}
        className={`pointer-events-auto relative w-[min(92vw,26rem)] max-w-full overflow-hidden rounded-2xl border border-teal-400/65 bg-gradient-to-b from-slate-950/96 via-indigo-950/96 to-slate-950/96 px-3.5 py-2.5 text-right shadow-[0_10px_28px_rgba(13,148,136,0.28)] ${
          seal.reducedMotion ? '' : 'transition-all duration-300 ease-out'
        }`}
      >
        {/* نوار تزئینی طلایی و فیروزه‌ای */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300/80 to-transparent"
        />

        <div className="flex items-start justify-between gap-2 pb-1">
          <div className="shrink-0 pt-0.5">
            <IranShahrPortraitBadge
              portraitId={POET_PORTRAIT_MAP[seal.couplet.poet] ?? 'ferdowsi'}
              altFa={seal.couplet.poet}
              size="sm"
              shape="circle"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-teal-300">
              <span className="inline-flex items-center rounded-md border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 text-amber-200">
                {seal.contextLabel}
              </span>
              <span className="text-slate-400" aria-hidden="true">
                •
              </span>
              <span className="text-teal-200/90">
                {seal.couplet.poet} ({seal.couplet.work})
              </span>
              {safeQueuedCount > 0 && (
                <span className="inline-flex items-center rounded-md border border-teal-400/40 bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-bold text-teal-200 tabular-nums">
                  +{safeQueuedCount.toLocaleString('fa-IR')} در صف
                </span>
              )}
              {isPaused && (
                <span className="inline-flex items-center rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                  توقف
                </span>
              )}
            </div>

            <p className="text-xs leading-relaxed font-semibold text-amber-100 sm:text-[13px] break-words">
              {seal.couplet.misra1}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed font-semibold text-amber-200/95 sm:text-[13px] break-words">
              {seal.couplet.misra2}
            </p>
          </div>

          <button
            type="button"
            data-testid="literary-toast-close-btn"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss();
            }}
            onPointerDown={stopOverlayEventPropagation}
            onTouchStart={stopOverlayEventPropagation}
            aria-label="بستن امضای ادبی"
            className="flex min-h-[44px] min-w-[44px] w-11 h-11 shrink-0 items-center justify-center rounded-xl border border-teal-500/30 bg-teal-950/50 text-sm font-bold text-teal-200 hover:border-amber-300/60 hover:text-amber-200 active:scale-95 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* نوار زمان ظریف (GPU scaleX transform) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-slate-800/80 overflow-hidden"
        >
          <div
            data-testid="literary-toast-progress"
            style={{
              transform: `scaleX(${progressRatio.toFixed(3)})`,
              transformOrigin: 'right center',
            }}
            className={`h-full w-full ${
              isPaused
                ? 'bg-amber-300'
                : 'bg-gradient-to-l from-amber-300 via-teal-300 to-emerald-400'
            } ${seal.reducedMotion ? '' : 'transition-transform duration-100 linear'}`}
          />
        </div>
      </div>
    </aside>
  );
};
