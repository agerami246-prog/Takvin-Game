import React from 'react';
import { ChevronLeft, Compass } from 'lucide-react';
import type { StarterNextStepQuest } from '../utils/progressiveUnlockEngine';

export interface NextStepQuestPillProps {
  readonly activeStep: StarterNextStepQuest | null;
  readonly onActivateStep: (step: StarterNextStepQuest) => void;
}

const stopCanvasEvent = (event: React.SyntheticEvent) => {
  event.stopPropagation();
};

/**
 * Calm, unobtrusive upper-corner 1-line "Next Step" (قدم بعدی) capsule.
 * Clicking it directly opens or highlights the exact target panel/button so
 * new players never wonder what to do first.
 */
export const NextStepQuestPill: React.FC<NextStepQuestPillProps> = ({
  activeStep,
  onActivateStep,
}) => {
  if (!activeStep) return null;

  const progressText = `${activeStep.stepNumber.toLocaleString('fa-IR')}/${activeStep.totalSteps.toLocaleString('fa-IR')}`;

  return (
    <div
      dir="rtl"
      className="pointer-events-none w-full flex justify-start"
      onPointerDown={stopCanvasEvent}
      onTouchStart={stopCanvasEvent}
      onWheel={stopCanvasEvent}
    >
      <button
        type="button"
        data-testid="next-step-quest-pill"
        onClick={(e) => {
          e.stopPropagation();
          onActivateStep(activeStep);
        }}
        aria-label={`قدم بعدی (${progressText}): ${activeStep.oneLineFa}`}
        title={activeStep.oneLineFa}
        className="pointer-events-auto min-h-[44px] max-w-[min(calc(100vw-1.5rem),400px)] rounded-2xl border border-amber-400/45 bg-[#070d1c]/88 hover:bg-[#0c162f]/95 backdrop-blur-xl px-3 py-1.5 text-right shadow-[0_8px_24px_rgba(2,6,23,0.68)] inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
      >
        <span className="w-7 h-7 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
          <Compass className="w-4 h-4 text-amber-300" aria-hidden="true" />
        </span>

        <span className="min-w-0 flex-1 flex flex-col">
          <span className="flex items-center gap-1.5 text-[10px] font-black text-amber-300 leading-none">
            <span>قدم بعدی</span>
            <span className="px-1.5 py-0.5 rounded bg-amber-400/15 text-[9.5px] tabular-nums text-amber-200">
              {progressText}
            </span>
          </span>
          <span className="mt-0.5 text-[11px] font-bold text-slate-100 truncate">
            {activeStep.oneLineFa}
          </span>
        </span>

        <span className="shrink-0 inline-flex items-center gap-0.5 px-2 py-1 rounded-xl bg-amber-400/20 border border-amber-300/40 text-[10.5px] font-extrabold text-amber-100 whitespace-nowrap">
          <span>{activeStep.ctaLabelFa}</span>
          <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </span>
      </button>
    </div>
  );
};

export default NextStepQuestPill;
