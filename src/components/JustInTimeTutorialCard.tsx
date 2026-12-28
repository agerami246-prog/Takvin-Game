import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Check, Clock, Sparkles, X } from 'lucide-react';
import {
  evaluateJitTutorialProgress,
  type JitSystemId,
  type JitTutorialGuide,
} from '../utils/justInTimeTutorialEngine';
import { playTactileSfxSafe } from '../utils/dynamicAudioFeelEngine';

export interface JustInTimeTutorialCardProps {
  guide: JitTutorialGuide | null;
  isMuted?: boolean;
  onDismiss: (systemId: JitSystemId) => void;
  onComplete?: (systemId: JitSystemId) => void;
}

const TICK_INTERVAL_MS = 100;

function formatPersianSeconds(sec: number): string {
  const safe = Number.isFinite(sec) ? Math.max(0, Math.ceil(sec)) : 0;
  try {
    return safe.toLocaleString('fa-IR');
  } catch {
    return String(safe);
  }
}

function triggerOptionalTapSfx(muted: boolean): void {
  try {
    playTactileSfxSafe('ui_tap', { muted });
  } catch {
    // Safe no-op in SSR or headless test environments
  }
}

export const JustInTimeTutorialCard: React.FC<JustInTimeTutorialCardProps> = ({
  guide,
  isMuted = false,
  onDismiss,
  onComplete,
}) => {
  const [elapsedSec, setElapsedSec] = useState(0);
  const completedGuideRef = useRef<JitSystemId | null>(null);
  const onDismissRef = useRef(onDismiss);
  const onCompleteRef = useRef(onComplete);

  onDismissRef.current = onDismiss;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    setElapsedSec(0);
    completedGuideRef.current = null;
  }, [guide?.systemId]);

  useEffect(() => {
    if (!guide || typeof window === 'undefined') {
      return;
    }

    let lastTickMs = Date.now();
    const intervalId = window.setInterval(() => {
      const nowMs = Date.now();
      const rawDeltaSec = (nowMs - lastTickMs) / 1000;
      lastTickMs = nowMs;
      const safeDeltaSec = Number.isFinite(rawDeltaSec) && rawDeltaSec > 0
        ? Math.min(rawDeltaSec, 1)
        : TICK_INTERVAL_MS / 1000;

      setElapsedSec((prev) => {
        const safePrev = Number.isFinite(prev) ? Math.max(0, prev) : 0;
        return safePrev + safeDeltaSec;
      });
    }, TICK_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [guide?.systemId]);

  const progress = useMemo(() => {
    if (!guide) {
      return {
        activeStepIndex: 0,
        progress01: 0,
        remainingSec: 0,
        isComplete: false,
      };
    }
    return evaluateJitTutorialProgress(elapsedSec, guide);
  }, [elapsedSec, guide]);

  useEffect(() => {
    if (!guide || !progress.isComplete) {
      return;
    }
    if (completedGuideRef.current === guide.systemId) {
      return;
    }
    completedGuideRef.current = guide.systemId;
    if (onCompleteRef.current) {
      onCompleteRef.current(guide.systemId);
    } else {
      onDismissRef.current(guide.systemId);
    }
  }, [guide, progress.isComplete]);

  if (!guide || isMuted || guide.steps.length === 0) {
    return null;
  }

  const activeStep = guide.steps[progress.activeStepIndex] ?? guide.steps[0];
  const isFinalStep = progress.activeStepIndex >= guide.steps.length - 1;
  const accentHex = guide.accentHex || '#38BDF8';
  const progressPct = Math.min(100, Math.max(0, Math.round(progress.progress01 * 100)));

  const handleNextStep = () => {
    triggerOptionalTapSfx(isMuted);
    if (isFinalStep) {
      completedGuideRef.current = guide.systemId;
      onDismiss(guide.systemId);
      return;
    }

    let nextElapsed = 0;
    for (let i = 0; i <= progress.activeStepIndex; i += 1) {
      const stepDur = guide.steps[i]?.durationSec;
      nextElapsed += typeof stepDur === 'number' && Number.isFinite(stepDur) && stepDur > 0 ? stepDur : 5;
    }
    setElapsedSec(nextElapsed);
  };

  const handleAcknowledge = () => {
    triggerOptionalTapSfx(isMuted);
    completedGuideRef.current = guide.systemId;
    onDismiss(guide.systemId);
  };

  return (
    <aside
      dir="rtl"
      role="status"
      aria-live="polite"
      aria-label={`راهنمای سریع ${guide.titleFa}`}
      className="fixed bottom-[calc(var(--safe-bottom,0px)+1rem)] md:bottom-[calc(var(--safe-bottom,0px)+1.5rem)] inset-x-2.5 sm:inset-x-auto sm:end-4 z-[65] pointer-events-none flex justify-center sm:justify-end"
    >
      <div
        className="pointer-events-auto w-full max-w-[min(94vw,384px)] rounded-2xl border bg-slate-950/95 text-slate-100 shadow-[0_16px_38px_rgba(2,6,23,0.82)] backdrop-blur-md p-3.5 transition-opacity duration-200"
        style={{
          borderColor: `${accentHex}66`,
          boxShadow: `0 16px 38px rgba(2, 6, 23, 0.82), 0 0 22px ${accentHex}24`,
        }}
      >
        {/* Header: Badge + Title + Countdown Pill + Close */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 text-right">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border"
                style={{
                  color: accentHex,
                  borderColor: `${accentHex}55`,
                  backgroundColor: `${accentHex}1A`,
                }}
              >
                <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{guide.badgeFa}</span>
              </span>

              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-900/95 border border-white/10 text-slate-200 tabular-nums"
                aria-label={`${formatPersianSeconds(progress.remainingSec)} ثانیه باقی‌مانده`}
              >
                <Clock className="w-3 h-3 shrink-0 text-slate-300" aria-hidden="true" />
                <span>{formatPersianSeconds(progress.remainingSec)} ثانیه</span>
              </span>
            </div>

            <h3 className="mt-1.5 text-sm font-extrabold text-white truncate leading-snug">
              {guide.titleFa}
            </h3>
          </div>

          <button
            type="button"
            onClick={handleAcknowledge}
            aria-label="بستن راهنمای سریع"
            title="بستن"
            className="shrink-0 inline-flex items-center justify-center min-w-[44px] min-h-[44px] -mt-1.5 -me-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/80 active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Active Step Copy */}
        <div className="mt-2 rounded-xl bg-slate-900/80 border border-white/10 px-3 py-2.5 text-right">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold truncate" style={{ color: accentHex }}>
              {activeStep.headlineFa}
            </p>
            <span className="shrink-0 text-[11px] font-semibold text-slate-400 tabular-nums">
              {formatPersianSeconds(progress.activeStepIndex + 1)} / {formatPersianSeconds(guide.steps.length)}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-slate-200 leading-relaxed">
            {activeStep.tipFa}
          </p>
        </div>

        {/* Smooth Step Progress Bar + Step Dots */}
        <div className="mt-2.5 space-y-1.5" aria-hidden="true">
          <div className="h-1.5 w-full rounded-full bg-slate-800/95 overflow-hidden">
            <div
              className="h-full rounded-full transition-[width] duration-150 ease-linear"
              style={{
                width: `${progressPct}%`,
                backgroundColor: accentHex,
              }}
            />
          </div>
          <div className="grid grid-cols-3 gap-1">
            {guide.steps.map((step, idx) => {
              const isActive = idx === progress.activeStepIndex;
              const isPast = idx < progress.activeStepIndex;
              return (
                <span
                  key={step.stepIndex}
                  className="h-1 rounded-full transition-opacity duration-200"
                  style={{
                    backgroundColor: isActive || isPast ? accentHex : 'rgba(148, 163, 184, 0.25)',
                    opacity: isActive ? 1 : isPast ? 0.55 : 0.4,
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Mobile-friendly >=44px Action Controls */}
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={handleNextStep}
            className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-extrabold border border-white/15 bg-slate-900/90 hover:bg-slate-800 text-slate-100 active:scale-[0.98] transition cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
          >
            <span>مرحله بعد</span>
            <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleAcknowledge}
            className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-extrabold text-slate-950 shadow-md active:scale-[0.98] transition cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            style={{ backgroundColor: accentHex }}
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>متوجه شدم</span>
          </button>
        </div>
      </div>
    </aside>
  );
};

export default JustInTimeTutorialCard;
