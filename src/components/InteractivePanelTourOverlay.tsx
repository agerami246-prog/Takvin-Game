import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, HelpCircle, X } from 'lucide-react';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import {
  formatPanelTourStepBadgeFa,
  PANEL_TOUR_SCRIM_COLOR,
  resolvePanelTourCardLayout,
  type PanelTourRect,
  type PanelTourState,
} from '../utils/interactivePanelTourEngine';

export interface InteractivePanelTourOverlayProps {
  readonly state: PanelTourState;
  readonly onNext: () => void;
  readonly onPrev: () => void;
  readonly onClose: (markCompleted?: boolean) => void;
}

const blockEvent = (event: React.SyntheticEvent) => {
  event.stopPropagation();
};

/**
 * Interactive Panel Tour Overlay.
 *
 * Performance & guardrails compliance:
 * - Uses 4 lightweight scrim panels with `rgba(0, 0, 0, 0.65)` and ZERO `backdrop-filter`.
 * - Keeps only the active panel illuminated via a clean cutout.
 * - Supports RTL mobile (360px–430px), desktop, Escape key, and Android hardware Back.
 */
export const InteractivePanelTourOverlay: React.FC<InteractivePanelTourOverlayProps> = ({
  state,
  onNext,
  onPrev,
  onClose,
}) => {
  const activeStep =
    state.isOpen && state.steps.length > 0
      ? state.steps[Math.min(state.steps.length - 1, Math.max(0, state.currentIndex))] ?? null
      : null;
  const isVisible = Boolean(state.isOpen && activeStep);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const [cardHeight, setCardHeight] = useState<number>(176);
  const [targetRect, setTargetRect] = useState<PanelTourRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' && Number.isFinite(window.innerWidth) ? window.innerWidth : 390,
    height:
      typeof window !== 'undefined' && Number.isFinite(window.innerHeight) ? window.innerHeight : 844,
  }));

  const handleCloseTour = useCallback(() => {
    onClose(true);
  }, [onClose]);

  useHardwareBackDismiss(isVisible, handleCloseTour, {
    id: 'interactive-panel-tour',
    priority: 68,
    labelFa: 'بستن معرفی پنل‌ها',
  });

  // Explicit Escape key support for Windows/Desktop
  useEffect(() => {
    if (!isVisible || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        handleCloseTour();
      } else if (event.key === 'ArrowLeft') {
        // In RTL, left arrow moves forward to the next step
        event.preventDefault();
        onNext();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        onPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCloseTour, isVisible, onNext, onPrev]);

  const measureTarget = useCallback(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const vw = Number.isFinite(window.innerWidth) ? window.innerWidth : 390;
    const vh = Number.isFinite(window.innerHeight) ? window.innerHeight : 844;
    setViewport((prev) =>
      prev.width === vw && prev.height === vh ? prev : { width: vw, height: vh },
    );

    if (cardRef.current) {
      const box = cardRef.current.getBoundingClientRect();
      if (Number.isFinite(box.height) && box.height > 40) {
        const rounded = Math.ceil(box.height);
        setCardHeight((prev) => (Math.abs(prev - rounded) <= 2 ? prev : rounded));
      }
    }

    if (!isVisible || !activeStep) {
      setTargetRect(null);
      return;
    }

    const el = document.querySelector<HTMLElement>(
      `[data-tutorial-id="${activeStep.targetId}"]`,
    );
    if (!el) {
      setTargetRect(null);
      return;
    }

    try {
      el.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'center' });
    } catch {
      // Safe fallback in headless environments
    }

    const rect = el.getBoundingClientRect();
    if (
      !Number.isFinite(rect.width) ||
      !Number.isFinite(rect.height) ||
      rect.width <= 1 ||
      rect.height <= 1
    ) {
      setTargetRect(null);
      return;
    }

    setTargetRect({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
      right: rect.right,
      bottom: rect.bottom,
    });
  }, [activeStep, isVisible]);

  useLayoutEffect(() => {
    if (!isVisible) return;
    measureTarget();
    const rafId =
      typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(measureTarget)
        : 0;
    const settleId = typeof window !== 'undefined' ? window.setTimeout(measureTarget, 120) : 0;

    window.addEventListener('resize', measureTarget, { passive: true });
    window.addEventListener('orientationchange', measureTarget);
    window.addEventListener('scroll', measureTarget, true);

    return () => {
      if (rafId && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
      if (settleId) {
        window.clearTimeout(settleId);
      }
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('orientationchange', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [isVisible, measureTarget]);

  if (!isVisible || !activeStep) {
    return null;
  }

  const totalSteps = state.steps.length;
  const isFirst = state.currentIndex <= 0;
  const isLast = state.currentIndex >= totalSteps - 1;
  const stepBadgeFa = formatPanelTourStepBadgeFa(state.currentIndex, totalSteps);

  const layout = resolvePanelTourCardLayout({
    targetRect,
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
    paddingPx: 6,
    safeTopPx: 8,
    safeBottomPx: 8,
    estimatedCardHeightPx: cardHeight,
  });

  const hole = layout.hole;

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`معرفی پنل‌ها: ${activeStep.titleFa}`}
      data-panel-tour-step={activeStep.id}
      className="fixed inset-0 z-[72] pointer-events-none"
    >
      {/* 4 lightweight scrim panels with rgba(0,0,0,0.65) and NO backdrop-filter */}
      {layout.hasTargetHole && hole ? (
        <>
          <div
            aria-hidden="true"
            onClick={blockEvent}
            onPointerDown={blockEvent}
            onTouchStart={blockEvent}
            onWheel={blockEvent}
            className="fixed top-0 left-0 right-0 pointer-events-auto"
            style={{ height: hole.top, backgroundColor: PANEL_TOUR_SCRIM_COLOR }}
          />
          <div
            aria-hidden="true"
            onClick={blockEvent}
            onPointerDown={blockEvent}
            onTouchStart={blockEvent}
            onWheel={blockEvent}
            className="fixed left-0 right-0 bottom-0 pointer-events-auto"
            style={{ top: hole.bottom, backgroundColor: PANEL_TOUR_SCRIM_COLOR }}
          />
          <div
            aria-hidden="true"
            onClick={blockEvent}
            onPointerDown={blockEvent}
            onTouchStart={blockEvent}
            onWheel={blockEvent}
            className="fixed left-0 pointer-events-auto"
            style={{
              top: hole.top,
              height: hole.height,
              width: hole.left,
              backgroundColor: PANEL_TOUR_SCRIM_COLOR,
            }}
          />
          <div
            aria-hidden="true"
            onClick={blockEvent}
            onPointerDown={blockEvent}
            onTouchStart={blockEvent}
            onWheel={blockEvent}
            className="fixed right-0 pointer-events-auto"
            style={{
              top: hole.top,
              height: hole.height,
              left: hole.right,
              backgroundColor: PANEL_TOUR_SCRIM_COLOR,
            }}
          />

          {/* Illuminated highlight frame around the active panel only */}
          <div
            aria-hidden="true"
            className="fixed pointer-events-none rounded-2xl border-2 border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.75)]"
            style={{
              top: hole.top,
              left: hole.left,
              width: hole.width,
              height: hole.height,
            }}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          onClick={blockEvent}
          onPointerDown={blockEvent}
          onTouchStart={blockEvent}
          onWheel={blockEvent}
          className="fixed inset-0 pointer-events-auto"
          style={{ backgroundColor: PANEL_TOUR_SCRIM_COLOR }}
        />
      )}

      {/* RTL Explanation Card (solid dark slate, zero backdrop-filter) */}
      <div
        ref={cardRef}
        onClick={blockEvent}
        onPointerDown={blockEvent}
        onTouchStart={blockEvent}
        onWheel={blockEvent}
        style={{
          left: `${layout.cardLeft}px`,
          top: `${layout.cardTop}px`,
          width: `${layout.cardWidth}px`,
        }}
        className="fixed z-[74] pointer-events-auto rounded-2xl border-2 border-amber-300/80 bg-[#0b1326] p-3.5 text-right shadow-[0_18px_40px_rgba(0,0,0,0.85)] space-y-2.5"
      >
        {layout.arrowDirection === 'down' && (
          <span
            aria-hidden="true"
            className="absolute -bottom-2 w-3.5 h-3.5 rotate-45 bg-[#0b1326] border-r-2 border-b-2 border-amber-300/80"
            style={{ left: `${layout.arrowCenterOffsetPx - 7}px` }}
          />
        )}
        {layout.arrowDirection === 'up' && (
          <span
            aria-hidden="true"
            className="absolute -top-2 w-3.5 h-3.5 rotate-45 bg-[#0b1326] border-l-2 border-t-2 border-amber-300/80"
            style={{ left: `${layout.arrowCenterOffsetPx - 7}px` }}
          />
        )}

        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-amber-400/15 border border-amber-300/45 flex items-center justify-center shrink-0">
              <HelpCircle className="w-4 h-4 text-amber-300" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-amber-200 truncate leading-tight">
                {activeStep.titleFa}
              </h3>
              <span className="text-[11px] font-bold text-slate-300 tabular-nums">
                مرحله {stepBadgeFa}
              </span>
            </div>
          </div>

          <button
            type="button"
            data-testid="panel-tour-close-btn"
            onClick={(e) => {
              e.stopPropagation();
              handleCloseTour();
            }}
            aria-label="بستن معرفی پنل‌ها"
            className="min-w-[44px] min-h-[44px] w-11 h-11 inline-flex items-center justify-center rounded-xl border border-white/15 bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white cursor-pointer shrink-0 active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* 1-2 line plain Persian explanation */}
        <p className="text-xs sm:text-[13px] leading-relaxed font-medium text-slate-100">
          {activeStep.descriptionFa}
        </p>

        {/* Controls */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            data-testid="panel-tour-prev-btn"
            disabled={isFirst}
            onClick={(e) => {
              e.stopPropagation();
              onPrev();
            }}
            className="min-h-[44px] min-w-[76px] inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed px-3 text-xs font-bold text-slate-100 cursor-pointer active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>قبلی</span>
          </button>

          <button
            type="button"
            data-testid="panel-tour-skip-btn"
            onClick={(e) => {
              e.stopPropagation();
              handleCloseTour();
            }}
            className="min-h-[44px] px-2.5 rounded-xl text-[11px] font-bold text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            بستن
          </button>

          <button
            type="button"
            data-testid="panel-tour-next-btn"
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            className="min-h-[44px] min-w-[84px] inline-flex items-center justify-center gap-1 rounded-xl bg-amber-400 hover:bg-amber-300 px-3.5 text-xs font-black text-slate-950 cursor-pointer active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span>{isLast ? 'پایان' : 'بعدی'}</span>
            {!isLast && <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </div>
  );
};

export default InteractivePanelTourOverlay;
