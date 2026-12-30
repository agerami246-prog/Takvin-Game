import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Hammer,
  Hand,
  Layers,
  MountainSnow,
  Mouse,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import {
  computeSpotlightLayout,
  getSpotlightStepCopy,
  SPOTLIGHT_TUTORIAL_STEP_COUNT,
  type SpotlightRect,
  type TutorialInputMode,
} from '../utils/tutorialSpotlightEngine';

export interface FtueCoachOverlayProps {
  stepIndex: number;
  inputMode?: TutorialInputMode;
  isLiveTerraformingActive?: boolean;
  isBuildPlacementMode?: boolean;
  isCardsModalOpen?: boolean;
  hasEmptyPlotModalOpen?: boolean;
  stepTitleFa?: string;
  shortHintFa?: string;
  onSkip: () => void;
  onNext?: () => void;
}

const stopPropagation = (event: React.SyntheticEvent) => {
  event.stopPropagation();
};

function readCssSafeAreaPx(): { top: number; bottom: number; left: number; right: number } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { top: 0, bottom: 0, left: 0, right: 0 };
  }
  try {
    const styles = window.getComputedStyle(document.documentElement);
    const parsePx = (prop: string) => {
      const val = Number.parseFloat(styles.getPropertyValue(prop));
      return Number.isFinite(val) && val > 0 ? val : 0;
    };
    return {
      top: parsePx('--safe-top'),
      bottom: parsePx('--safe-bottom'),
      left: parsePx('--safe-left'),
      right: parsePx('--safe-right'),
    };
  } catch {
    return { top: 0, bottom: 0, left: 0, right: 0 };
  }
}

export const FtueCoachOverlay: React.FC<FtueCoachOverlayProps> = ({
  stepIndex,
  inputMode = 'desktop',
  isLiveTerraformingActive = false,
  isBuildPlacementMode = false,
  isCardsModalOpen = false,
  hasEmptyPlotModalOpen = false,
  stepTitleFa,
  shortHintFa,
  onSkip,
  onNext,
}) => {
  const safeStepIndex = Math.max(
    0,
    Math.min(
      SPOTLIGHT_TUTORIAL_STEP_COUNT - 1,
      Number.isFinite(stepIndex) ? Math.floor(stepIndex) : 0,
    ),
  );

  const stepCopy = getSpotlightStepCopy(safeStepIndex, inputMode, {
    isLiveTerraformingActive,
    isBuildPlacementMode,
    isCardsModalOpen,
  });

  const effectiveTitle = stepTitleFa && stepTitleFa.trim().length > 0 ? stepTitleFa : stepCopy.titleFa;
  const effectiveDescription =
    shortHintFa && shortHintFa.trim().length > 0 ? shortHintFa : stepCopy.descriptionFa;

  const isInInteractiveSubStage = Boolean(
    (safeStepIndex === 1 && isLiveTerraformingActive) ||
      (safeStepIndex === 2 && (isBuildPlacementMode || hasEmptyPlotModalOpen)) ||
      (safeStepIndex === 3 && isCardsModalOpen),
  );

  const shouldShowSpotlightCutout = Boolean(stepCopy.targetId && !isInInteractiveSubStage);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const scrolledTargetKeyRef = useRef<string | null>(null);
  const [cardHeight, setCardHeight] = useState<number>(220);
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' && Number.isFinite(window.innerWidth) ? window.innerWidth : 390,
    height:
      typeof window !== 'undefined' && Number.isFinite(window.innerHeight) ? window.innerHeight : 844,
  }));

  useHardwareBackDismiss(true, onSkip, {
    id: 'spotlight-coach-marks-tutorial',
    priority: 5,
    labelFa: 'راهنمای شروع بازی',
  });

  const measureAll = useCallback(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const vw = Number.isFinite(window.innerWidth) ? window.innerWidth : 390;
    const vh = Number.isFinite(window.innerHeight) ? window.innerHeight : 844;
    setViewport((prev) =>
      prev.width === vw && prev.height === vh ? prev : { width: vw, height: vh },
    );

    if (cardRef.current) {
      const cardBox = cardRef.current.getBoundingClientRect();
      if (Number.isFinite(cardBox.height) && cardBox.height > 40) {
        const rounded = Math.ceil(cardBox.height);
        setCardHeight((prev) => (Math.abs(prev - rounded) <= 1 ? prev : rounded));
      }
    }

    if (!shouldShowSpotlightCutout || !stepCopy.targetId) {
      setTargetRect(null);
      return;
    }

    const el = document.querySelector<HTMLElement>(`[data-tutorial-id="${stepCopy.targetId}"]`);
    if (!el) {
      setTargetRect(null);
      return;
    }

    const r = el.getBoundingClientRect();
    const scrollKey = `${safeStepIndex}:${stepCopy.targetId}`;
    if (
      scrolledTargetKeyRef.current !== scrollKey &&
      (r.left < 8 || r.right > vw - 8 || r.top < 8 || r.bottom > vh - 8)
    ) {
      scrolledTargetKeyRef.current = scrollKey;
      try {
        el.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'center' });
      } catch {
        // Ignore in headless environments
      }
    } else {
      scrolledTargetKeyRef.current = scrollKey;
    }

    const finalRect = el.getBoundingClientRect();
    if (finalRect.width <= 0 || finalRect.height <= 0) {
      setTargetRect(null);
      return;
    }
    setTargetRect({
      top: finalRect.top,
      left: finalRect.left,
      width: finalRect.width,
      height: finalRect.height,
      right: finalRect.right,
      bottom: finalRect.bottom,
    });
  }, [safeStepIndex, shouldShowSpotlightCutout, stepCopy.targetId]);

  useLayoutEffect(() => {
    scrolledTargetKeyRef.current = null;
    measureAll();
    if (typeof window === 'undefined') return;
    const rafId = window.requestAnimationFrame(measureAll);
    const timerId = window.setTimeout(measureAll, 120);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(() => measureAll());
      if (cardRef.current) {
        observer.observe(cardRef.current);
      }
      if (shouldShowSpotlightCutout && stepCopy.targetId) {
        const targetEl = document.querySelector<HTMLElement>(
          `[data-tutorial-id="${stepCopy.targetId}"]`,
        );
        if (targetEl) {
          observer.observe(targetEl);
        }
      }
    }

    window.addEventListener('resize', measureAll, { passive: true });
    window.addEventListener('orientationchange', measureAll);
    window.addEventListener('scroll', measureAll, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      observer?.disconnect();
      window.removeEventListener('resize', measureAll);
      window.removeEventListener('orientationchange', measureAll);
      window.removeEventListener('scroll', measureAll, true);
    };
  }, [measureAll, shouldShowSpotlightCutout, stepCopy.targetId]);

  const safeArea = readCssSafeAreaPx();
  const layout = computeSpotlightLayout({
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
    targetRect: shouldShowSpotlightCutout ? targetRect : null,
    cardHeightEstimate: cardHeight,
    safeArea,
    padding: 8,
  });

  const isLastStep = safeStepIndex >= SPOTLIGHT_TUTORIAL_STEP_COUNT - 1;
  const stepBadgeLabel = `${(safeStepIndex + 1).toLocaleString('fa-IR')} از ${SPOTLIGHT_TUTORIAL_STEP_COUNT.toLocaleString('fa-IR')}`;

  const renderStepIcon = () => {
    if (stepCopy.key === 'camera') {
      return inputMode === 'desktop' ? (
        <Mouse className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
      ) : (
        <Hand className="w-4 h-4 text-amber-300 shrink-0 animate-pulse" aria-hidden="true" />
      );
    }
    if (stepCopy.key === 'terraforming') {
      return <MountainSnow className="w-4 h-4 text-teal-300 shrink-0" aria-hidden="true" />;
    }
    if (stepCopy.key === 'build') {
      return <Hammer className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />;
    }
    return <Layers className="w-4 h-4 text-violet-300 shrink-0" aria-hidden="true" />;
  };

  // Non-blocking compact top guidance pill when player is actively sculpting, placing a building, or picking a card
  if (isInInteractiveSubStage) {
    return (
      <div
        dir="rtl"
        role="region"
        aria-live="polite"
        aria-label={effectiveTitle}
        className="fixed inset-x-0 top-[calc(max(12px,env(safe-area-inset-top,0px))+4.25rem)] z-[56] flex justify-center px-3 pointer-events-none"
      >
        <div
          onPointerDown={stopPropagation}
          onTouchStart={stopPropagation}
          onWheel={stopPropagation}
          className="pointer-events-auto w-full max-w-[min(94vw,410px)] rounded-2xl border border-amber-400/50 bg-[#0b1326]/92 px-3 py-2 text-slate-100 shadow-[0_10px_24px_rgba(0,0,0,0.55)] flex items-center justify-between gap-2"
        >
          <div className="min-w-0 flex-1 flex items-center gap-2 text-right">
            {renderStepIcon()}
            <p className="text-xs font-semibold text-slate-100 truncate">{effectiveDescription}</p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onSkip}
              aria-label="بستن این نکته"
              className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-white/10 bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
            >
              × بستن
            </button>
            {onNext && (
              <button
                type="button"
                onClick={onNext}
                className="min-h-[44px] inline-flex items-center gap-1 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black transition-colors cursor-pointer"
              >
                <span>{stepCopy.primaryCtaLabelFa}</span>
                {isLastStep ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="false"
      aria-label="راهنمای تعاملی نورمتمرکز"
      data-tutorial-input-mode={inputMode}
      data-tutorial-step-key={stepCopy.key}
      className="fixed inset-0 z-[55] pointer-events-none"
    >
      {/* ۴ پنل نیمه‌تیره آرام اطراف فقط یک دکمه هدف */}
      {layout.hole && (
        <>
          <div
            aria-hidden="true"
            className="fixed top-0 left-0 right-0 bg-slate-950/45 pointer-events-auto"
            style={{ height: layout.hole.top }}
          />
          <div
            aria-hidden="true"
            className="fixed left-0 right-0 bottom-0 bg-slate-950/45 pointer-events-auto"
            style={{ top: layout.hole.bottom }}
          />
          <div
            aria-hidden="true"
            className="fixed left-0 bg-slate-950/45 pointer-events-auto"
            style={{
              top: layout.hole.top,
              height: layout.hole.height,
              width: layout.hole.left,
            }}
          />
          <div
            aria-hidden="true"
            className="fixed right-0 bg-slate-950/45 pointer-events-auto"
            style={{
              top: layout.hole.top,
              height: layout.hole.height,
              left: layout.hole.right,
            }}
          />

          {/* حلقه آرام دور دکمه هدف */}
          <div
            aria-hidden="true"
            className="fixed pointer-events-none rounded-2xl border-2 border-amber-300/90 shadow-[0_0_16px_rgba(251,191,36,0.45)]"
            style={{
              top: layout.hole.top,
              left: layout.hole.left,
              width: layout.hole.width,
              height: layout.hole.height,
            }}
          />
        </>
      )}

      {/* کارت راهنمای آرام و تک‌خطی */}
      <div
        ref={cardRef}
        onPointerDown={stopPropagation}
        onTouchStart={stopPropagation}
        onWheel={stopPropagation}
        style={{
          left: `${layout.card.left}px`,
          top: `${layout.card.top}px`,
          width: `${layout.card.width}px`,
        }}
        className="fixed z-[58] pointer-events-auto rounded-2xl bg-[#0b1326]/95 border border-amber-400/55 p-3 shadow-[0_14px_34px_rgba(0,0,0,0.68)] space-y-2 text-right"
      >
        {layout.arrow.direction === 'down' && (
          <span
            aria-hidden="true"
            className="absolute -bottom-2 w-3.5 h-3.5 rotate-45 bg-[#0b1326] border-r border-b border-amber-400/55"
            style={{ left: `${layout.arrow.offsetPx - 7}px` }}
          />
        )}
        {layout.arrow.direction === 'up' && (
          <span
            aria-hidden="true"
            className="absolute -top-2 w-3.5 h-3.5 rotate-45 bg-[#0b1326] border-l border-t border-amber-400/55"
            style={{ left: `${layout.arrow.offsetPx - 7}px` }}
          />
        )}
        {layout.arrow.direction === 'left' && (
          <span
            aria-hidden="true"
            className="absolute -left-2 w-3.5 h-3.5 rotate-45 bg-[#0b1326] border-l border-b border-amber-400/55"
            style={{ top: `${layout.arrow.offsetPx - 7}px` }}
          />
        )}

        {/* هدر خلاصه */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
              {renderStepIcon()}
            </span>
            <h3 className="text-xs font-black text-amber-300 truncate">{effectiveTitle}</h3>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-[10px] font-extrabold text-amber-200 tabular-nums shrink-0">
            {stepBadgeLabel}
          </span>
        </div>

        {/* متن تک‌خطی آرام */}
        <p className="text-xs text-slate-100 leading-relaxed font-medium flex items-center gap-1.5">
          {stepCopy.key === 'camera' && (
            <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
          )}
          <span>{effectiveDescription}</span>
        </p>

        {stepCopy.key === 'camera' && stepCopy.controlHintsFa.length > 0 && (
          <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-0.5">
            {stepCopy.controlHintsFa.map((hintLine) => (
              <span key={hintLine}>{hintLine}</span>
            ))}
          </div>
        )}

        {/* پیشرفت و دکمه‌ها */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1" aria-hidden="true">
            {Array.from({ length: SPOTLIGHT_TUTORIAL_STEP_COUNT }).map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === safeStepIndex
                    ? 'w-4 bg-amber-400'
                    : idx < safeStepIndex
                      ? 'w-1.5 bg-emerald-400'
                      : 'w-1.5 bg-slate-700'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onSkip}
              aria-label="رد کردن راهنما"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>رد کردن</span>
            </button>

            {onNext && (
              <button
                type="button"
                onClick={onNext}
                className="min-h-[44px] inline-flex items-center justify-center gap-1 px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 text-xs font-black transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>{stepCopy.primaryCtaLabelFa}</span>
                {isLastStep ? (
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : stepCopy.key !== 'camera' ? (
                  <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : null}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FtueCoachOverlay;
