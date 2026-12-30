import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Hand,
  MoveHorizontal,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import {
  getSpotlightStepSpec,
  resolveSpotlightOverlayLayout,
  SPOTLIGHT_CELEBRATION_TEXT_FA,
  SPOTLIGHT_DISMISS_TIP_LABEL_FA,
  SPOTLIGHT_SKIP_BUTTON_LABEL_FA,
  type SpotlightRectInput,
  type SpotlightTutorialState,
  type SpotlightTutorialStepId,
} from '../utils/spotlightTutorialEngine';

export interface SpotlightCoachOverlayProps {
  readonly state: SpotlightTutorialState;
  readonly isTerraformingActive: boolean;
  readonly isBuildPlacementMode?: boolean;
  readonly isSubModalOpen: boolean;
  readonly prefersReducedMotion: boolean;
  readonly onStep1Ack: () => void;
  readonly onFallbackAction: (stepId: SpotlightTutorialStepId) => void;
  readonly onDismissTip?: () => void;
  readonly onSkip: () => void;
  readonly onDismissCelebration: () => void;
}

const SCRIM_BG = 'rgba(0, 0, 0, 0.72)';

const blockScrimEvent = (event: React.SyntheticEvent) => {
  event.stopPropagation();
};

export const SpotlightCoachOverlay: React.FC<SpotlightCoachOverlayProps> = ({
  state,
  isTerraformingActive,
  isBuildPlacementMode = false,
  isSubModalOpen,
  prefersReducedMotion,
  onStep1Ack,
  onFallbackAction,
  onDismissTip,
  onSkip,
  onDismissCelebration,
}) => {
  const activeStep = state.active ? getSpotlightStepSpec(state.currentStepIndex) : null;
  const isStepDismissed = Boolean(
    activeStep &&
      Array.isArray(state.dismissedStepIds) &&
      state.dismissedStepIds.includes(activeStep.id),
  );
  const isStep1PlanetControls = activeStep?.id === 'planet_controls';
  const isStep2TerraformingActive =
    activeStep?.id === 'terraform_planet' && isTerraformingActive;
  const isStep3BuildPlacementActive =
    activeStep?.id === 'build_first_building' && isBuildPlacementMode;

  const isOverlayVisible = Boolean(
    state.active && activeStep && !isSubModalOpen && !isStepDismissed,
  );

  useHardwareBackDismiss(isOverlayVisible, onDismissTip ?? onSkip, {
    id: 'spotlight-coach-tutorial',
    priority: 28,
    labelFa: 'بستن نکته راهنما',
  });

  // Auto-dismiss celebration toast after 4.5s
  useEffect(() => {
    if (!state.showCelebration || typeof window === 'undefined') {
      return;
    }
    const timerId = window.setTimeout(() => {
      onDismissCelebration();
    }, 4500);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [onDismissCelebration, state.showCelebration]);

  const [targetRect, setTargetRect] = useState<SpotlightRectInput | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));

  const measureTarget = useCallback(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    const vw = window.innerWidth || 390;
    const vh = window.innerHeight || 844;
    setViewport((prev) => (prev.width === vw && prev.height === vh ? prev : { width: vw, height: vh }));

    if (!isOverlayVisible || !activeStep) {
      setTargetRect(null);
      return;
    }

    if (
      activeStep.id === 'planet_controls' ||
      isStep2TerraformingActive ||
      isStep3BuildPlacementActive
    ) {
      // Cutout central planet area so user can rotate/zoom/sculpt/click build rings freely on the 3D planet
      const top = Math.round(Math.max(88, vh * 0.14));
      const bottom = Math.round(Math.min(vh - 96, vh * 0.84));
      const left = 12;
      const right = Math.max(left + 40, vw - 12);
      setTargetRect({
        top,
        left,
        right,
        bottom,
        width: right - left,
        height: Math.max(80, bottom - top),
      });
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
      el.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'center' });
    } catch {
      // Safe fallback in headless/test environments without scrollIntoView options
    }

    const rect = el.getBoundingClientRect();
    if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width <= 1 || rect.height <= 1) {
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
  }, [activeStep, isOverlayVisible, isStep2TerraformingActive, isStep3BuildPlacementActive]);

  useLayoutEffect(() => {
    if (!isOverlayVisible) {
      return;
    }
    measureTarget();
    const rafId =
      typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(measureTarget)
        : 0;
    const settleTimer =
      typeof window !== 'undefined' ? window.setTimeout(measureTarget, 140) : 0;

    window.addEventListener('resize', measureTarget, { passive: true });
    window.addEventListener('orientationchange', measureTarget, { passive: true });
    window.addEventListener('scroll', measureTarget, true);

    return () => {
      if (rafId && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
      if (settleTimer) {
        window.clearTimeout(settleTimer);
      }
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('orientationchange', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [isOverlayVisible, measureTarget]);

  // Retry briefly if target element mounts asynchronously; stops immediately once found
  useEffect(() => {
    if (!isOverlayVisible || targetRect !== null || typeof window === 'undefined') {
      return;
    }
    const retryTimer = window.setInterval(measureTarget, 260);
    return () => {
      window.clearInterval(retryTimer);
    };
  }, [isOverlayVisible, measureTarget, targetRect]);

  if (state.showCelebration) {
    return (
      <div
        dir="rtl"
        role="status"
        aria-live="polite"
        className="fixed inset-x-0 top-[max(4.5rem,calc(env(safe-area-inset-top,0px)+4rem))] z-[74] flex justify-center px-3 pointer-events-none"
      >
        <div className="pointer-events-auto flex items-center gap-2.5 w-full max-w-[min(92vw,390px)] rounded-2xl border-2 border-emerald-400/80 bg-[#08151d]/95 px-3.5 py-2.5 text-emerald-100 shadow-[0_14px_34px_rgba(0,0,0,0.75)]">
          <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" aria-hidden="true" />
          <p className="flex-1 text-xs font-extrabold leading-snug text-right">
            {SPOTLIGHT_CELEBRATION_TEXT_FA}
          </p>
          <button
            type="button"
            onClick={onDismissCelebration}
            className="shrink-0 min-h-[44px] min-w-[44px] px-3 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-black cursor-pointer active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            ادامه
          </button>
        </div>
      </div>
    );
  }

  if (!isOverlayVisible || !activeStep) {
    return null;
  }

  const layout = resolveSpotlightOverlayLayout({
    targetRect,
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
    paddingPx:
      isStep1PlanetControls || isStep2TerraformingActive || isStep3BuildPlacementActive ? 0 : 8,
    safeTopPx: 8,
    safeBottomPx: 8,
  });

  const hole = layout.hole;
  const coachText = isStep3BuildPlacementActive
    ? 'روی یکی از حلقه‌های زرد یا سبز زمین بزن تا ساخت‌وساز باز شود'
    : isStep2TerraformingActive && activeStep.activeSubTextFa
      ? activeStep.activeSubTextFa
      : activeStep.shortTextFa;

  const isNonBlockingGroundMode = isStep2TerraformingActive || isStep3BuildPlacementActive;
  const arrowMotionClass = prefersReducedMotion ? '' : 'animate-bounce';
  const ringPulseClass = prefersReducedMotion ? '' : 'animate-pulse';

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="false"
      aria-label={`آموزش تعاملی: ${activeStep.titleFa}`}
      data-spotlight-step={activeStep.id}
      className="fixed inset-0 z-[70] pointer-events-none"
    >
      {/* Always-visible top-corner Skip whole tutorial button */}
      <div
        style={{
          top: 'max(0.75rem, env(safe-area-inset-top, 0px))',
          insetInlineEnd: 'max(0.75rem, env(safe-area-inset-right, 0px))',
        }}
        className="fixed z-[75] pointer-events-auto flex items-center gap-1.5"
      >
        {onDismissTip && (
          <button
            type="button"
            data-testid="spotlight-dismiss-tip-btn"
            onClick={(e) => {
              e.stopPropagation();
              onDismissTip();
            }}
            onPointerDown={blockScrimEvent}
            onTouchStart={blockScrimEvent}
            aria-label={SPOTLIGHT_DISMISS_TIP_LABEL_FA}
            className="min-h-[44px] min-w-[44px] inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-amber-400/55 bg-[#0b1326]/95 hover:bg-slate-800 text-amber-200 text-xs font-extrabold shadow-lg cursor-pointer active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <X className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{SPOTLIGHT_DISMISS_TIP_LABEL_FA}</span>
          </button>
        )}
        <button
          type="button"
          data-testid="spotlight-skip-btn"
          onClick={(e) => {
            e.stopPropagation();
            onSkip();
          }}
          onPointerDown={blockScrimEvent}
          onTouchStart={blockScrimEvent}
          className="min-h-[44px] min-w-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/25 bg-slate-950/95 hover:bg-slate-900 text-slate-100 text-xs font-extrabold shadow-lg cursor-pointer active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <span className="whitespace-nowrap">{SPOTLIGHT_SKIP_BUTTON_LABEL_FA}</span>
        </button>
      </div>

      {/* 4 dark scrim panels (rgba(0,0,0,0.72), zero blur) — disabled during build placement & terraforming so ground rings stay 100% clickable */}
      {!isNonBlockingGroundMode && (layout.hasTargetHole && hole ? (
        <>
          <div
            aria-hidden="true"
            onClick={blockScrimEvent}
            onPointerDown={blockScrimEvent}
            onTouchStart={blockScrimEvent}
            onWheel={blockScrimEvent}
            className="fixed top-0 left-0 right-0 pointer-events-auto"
            style={{ height: hole.top, backgroundColor: SCRIM_BG }}
          />
          <div
            aria-hidden="true"
            onClick={blockScrimEvent}
            onPointerDown={blockScrimEvent}
            onTouchStart={blockScrimEvent}
            onWheel={blockScrimEvent}
            className="fixed left-0 right-0 bottom-0 pointer-events-auto"
            style={{ top: hole.bottom, backgroundColor: SCRIM_BG }}
          />
          <div
            aria-hidden="true"
            onClick={blockScrimEvent}
            onPointerDown={blockScrimEvent}
            onTouchStart={blockScrimEvent}
            onWheel={blockScrimEvent}
            className="fixed left-0 pointer-events-auto"
            style={{
              top: hole.top,
              height: hole.height,
              width: hole.left,
              backgroundColor: SCRIM_BG,
            }}
          />
          <div
            aria-hidden="true"
            onClick={blockScrimEvent}
            onPointerDown={blockScrimEvent}
            onTouchStart={blockScrimEvent}
            onWheel={blockScrimEvent}
            className="fixed right-0 pointer-events-auto"
            style={{
              top: hole.top,
              height: hole.height,
              left: hole.right,
              backgroundColor: SCRIM_BG,
            }}
          />

          {/* Glowing target frame (non-blocking) */}
          <div
            aria-hidden="true"
            className={`fixed pointer-events-none rounded-2xl border-2 border-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.75)] ${ringPulseClass}`}
            style={{
              top: hole.top,
              left: hole.left,
              width: hole.width,
              height: hole.height,
            }}
          />
        </>
      ) : (
        /* Safe fallback scrim when target element is temporarily unavailable */
        <div
          aria-hidden="true"
          onClick={blockScrimEvent}
          onPointerDown={blockScrimEvent}
          onTouchStart={blockScrimEvent}
          className="fixed inset-0 pointer-events-auto"
          style={{ backgroundColor: SCRIM_BG }}
        />
      ))}

      {/* Step 1: Center Visual Gesture Animation (1-finger drag to rotate + 2-finger pinch to zoom) */}
      {isStep1PlanetControls && (
        <div className="fixed inset-x-0 top-1/2 -translate-y-1/2 z-[73] flex flex-col items-center justify-center px-3 pointer-events-none">
          <div className="w-full max-w-[min(92vw,340px)] rounded-2xl border border-amber-300/60 bg-[#0b1326]/92 px-3.5 py-3 shadow-[0_18px_42px_rgba(0,0,0,0.85)] space-y-2.5 text-center">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/45 text-[11px] font-black text-amber-200 tabular-nums">
                <Sparkles className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                <span>{activeStep.stepBadgeFa}</span>
              </span>
              <span className="text-xs font-black text-white">{activeStep.titleFa}</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {/* Gesture 1: 1-finger drag */}
              <div className="rounded-xl border border-sky-400/30 bg-slate-900/80 px-2 py-2.5 flex flex-col items-center gap-1.5">
                <div className="relative flex items-center justify-center h-9 w-full overflow-hidden">
                  <MoveHorizontal
                    className="w-7 h-7 text-sky-400/45"
                    aria-hidden="true"
                  />
                  <Hand
                    className={`absolute w-5 h-5 text-amber-300 ${
                      prefersReducedMotion ? '' : 'animate-spotlight-swipe'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <span className="text-[11px] font-extrabold text-slate-100 leading-tight">
                  یک انگشت: چرخش سیاره
                </span>
              </div>

              {/* Gesture 2: 2-finger pinch */}
              <div className="rounded-xl border border-emerald-400/30 bg-slate-900/80 px-2 py-2.5 flex flex-col items-center gap-1.5">
                <div className="relative flex items-center justify-center h-9 w-full overflow-hidden">
                  <ZoomIn
                    className="w-6 h-6 text-emerald-300/60"
                    aria-hidden="true"
                  />
                  <span
                    aria-hidden="true"
                    className={`absolute w-2.5 h-2.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)] ${
                      prefersReducedMotion ? '-translate-x-2.5 -translate-y-1.5' : 'animate-spotlight-pinch-left'
                    }`}
                  />
                  <span
                    aria-hidden="true"
                    className={`absolute w-2.5 h-2.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)] ${
                      prefersReducedMotion ? 'translate-x-2.5 translate-y-1.5' : 'animate-spotlight-pinch-right'
                    }`}
                  />
                </div>
                <span className="text-[11px] font-extrabold text-slate-100 leading-tight">
                  دو انگشت: زوم سیاره
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <p className="text-[11px] font-bold text-amber-200 truncate">
                سیاره را کمی بچرخان یا بزن:
              </p>
              <button
                type="button"
                data-testid="spotlight-step1-ack"
                onClick={(e) => {
                  e.stopPropagation();
                  onStep1Ack();
                }}
                onPointerDown={blockScrimEvent}
                onTouchStart={blockScrimEvent}
                className="pointer-events-auto shrink-0 min-h-[44px] min-w-[84px] px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {activeStep.fallbackActionLabelFa}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Steps 2, 3, 4: Directional Arrow + Short Coach Box */}
      {!isStep1PlanetControls && (
        <div
          style={
            isNonBlockingGroundMode
              ? {
                  left: '50%',
                  transform: 'translateX(-50%)',
                  top: 'max(4.5rem, calc(env(safe-area-inset-top, 0px) + 4rem))',
                  width: 'min(94vw, 390px)',
                }
              : {
                  left: layout.coachBox.left,
                  top: layout.coachBox.top,
                  width: layout.coachBox.width,
                }
          }
          className={`fixed z-[73] ${isNonBlockingGroundMode ? 'pointer-events-none' : 'pointer-events-auto'}`}
        >
          {/* Arrow pointing UP when coach box is below target */}
          {!isNonBlockingGroundMode && layout.coachBox.arrowDirection === 'up' && (
            <div
              aria-hidden="true"
              style={{ left: layout.coachBox.arrowCenterOffsetPx - 14 }}
              className={`absolute -top-8 flex items-center justify-center w-7 h-7 rounded-full bg-amber-400 text-slate-950 shadow-[0_0_14px_rgba(251,191,36,0.9)] ${arrowMotionClass}`}
            >
              <ArrowUp className="w-4 h-4 stroke-[2.8]" />
            </div>
          )}

          {/* Compact RTL coach card with distinct single-tip close button */}
          <div className="pointer-events-auto rounded-2xl border-2 border-amber-400/90 bg-[#0b1326]/95 px-2.5 py-2 shadow-[0_14px_36px_rgba(0,0,0,0.9)] flex items-center gap-2">
            <span className="shrink-0 inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/50 text-[10.5px] font-black text-amber-200 tabular-nums">
              {activeStep.stepBadgeFa}
            </span>
            <p className="flex-1 min-w-0 text-xs font-extrabold text-white leading-snug text-right">
              {coachText}
            </p>
            {!isNonBlockingGroundMode && !layout.hasTargetHole && (
              <button
                type="button"
                data-testid="spotlight-fallback-action"
                onClick={(e) => {
                  e.stopPropagation();
                  onFallbackAction(activeStep.id);
                }}
                className="shrink-0 min-h-[44px] px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black cursor-pointer active:scale-95 transition-transform"
              >
                {activeStep.fallbackActionLabelFa}
              </button>
            )}
            {onDismissTip && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismissTip();
                }}
                onPointerDown={blockScrimEvent}
                onTouchStart={blockScrimEvent}
                aria-label={SPOTLIGHT_DISMISS_TIP_LABEL_FA}
                title={SPOTLIGHT_DISMISS_TIP_LABEL_FA}
                className="shrink-0 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-amber-400/35 bg-slate-900/90 hover:bg-slate-800 text-amber-200 cursor-pointer active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Arrow pointing DOWN when coach box is above target */}
          {!isNonBlockingGroundMode && layout.coachBox.arrowDirection === 'down' && (
            <div
              aria-hidden="true"
              style={{ left: layout.coachBox.arrowCenterOffsetPx - 14 }}
              className={`absolute -bottom-8 flex items-center justify-center w-7 h-7 rounded-full bg-amber-400 text-slate-950 shadow-[0_0_14px_rgba(251,191,36,0.9)] ${arrowMotionClass}`}
            >
              <ArrowDown className="w-4 h-4 stroke-[2.8]" />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SpotlightCoachOverlay;
