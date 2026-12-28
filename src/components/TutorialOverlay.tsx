import React from 'react';
import { Compass, Shield, Sparkles, Swords } from 'lucide-react';

export type TutorialStep = 'welcome' | 'swipe_cards' | 'open_army' | 'done';

interface TutorialWelcomeModalProps {
  planetName: string;
  onStart: () => void;
  onSkip: () => void;
}

export const TutorialWelcomeModal: React.FC<TutorialWelcomeModalProps> = ({
  planetName,
  onStart,
  onSkip,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-4 pb-20 landscape:pb-16 bg-black/80 backdrop-blur-sm overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-welcome-title"
    >
      <div className="w-full max-w-md max-h-[86dvh] my-auto overflow-y-auto overscroll-contain rounded-2xl border border-amber-400/50 bg-[#0d1428] shadow-[0_24px_70px_rgba(0,0,0,0.85)] p-6 space-y-5 text-right">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-amber-400/15 border border-amber-400/45 flex items-center justify-center text-amber-300 shrink-0">
            <Sparkles className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xs font-bold text-amber-300">راهنمای آغاز بازی</div>
            <h2
              id="tutorial-welcome-title"
              className="text-lg sm:text-xl font-black text-white"
            >
              به سیاره «{planetName}» خوش آمدید!
            </h2>
          </div>
        </div>

        <p className="text-sm sm:text-base font-bold text-slate-100 leading-relaxed bg-[#080d1c] border border-slate-800 rounded-xl p-4">
          هدف شما ساخت یک تمدن فضایی، پرورش قهرمانان و فتح کهکشان است.
        </p>

        <div className="space-y-2 text-xs text-slate-300">
          <div className="flex items-center gap-2.5">
            <Swords className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
            <span>۱. تصمیم‌گیری با کارت‌های رویداد برای رشد منابع سیاره</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>۲. شناخت قهرمانان در «ارتش من»</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Compass className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>۳. اتحاد قاره‌ها و فتح منظومه‌های کهکشان</span>
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={onStart}
            className="min-h-[48px] w-full px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-black transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            شروع آموزش
          </button>

          <button
            type="button"
            onClick={onSkip}
            className="min-h-[44px] w-full px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            رد کردن آموزش
          </button>
        </div>
      </div>
    </div>
  );
};

interface TutorialTooltipBoxProps {
  stepNumber: number;
  totalSteps: number;
  message: string;
  progressText?: string;
  onSkip: () => void;
}

export const TutorialTooltipBox: React.FC<TutorialTooltipBoxProps> = ({
  stepNumber,
  totalSteps,
  message,
  progressText,
  onSkip,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="relative w-full max-w-sm mx-auto rounded-2xl border-2 border-amber-400 bg-[#0d1428] text-white p-4 shadow-[0_18px_48px_rgba(0,0,0,0.85)] space-y-2.5 text-center"
    >
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-amber-300 tabular-nums">
        <span>
          آموزش · قدم {stepNumber.toLocaleString('fa-IR')} از{' '}
          {totalSteps.toLocaleString('fa-IR')}
        </span>
        {progressText ? (
          <span className="text-sky-300">{progressText}</span>
        ) : null}
      </div>

      <p className="text-xs sm:text-sm font-extrabold text-white leading-relaxed">
        {message}
      </p>

      <div className="flex justify-center pt-0.5">
        <button
          type="button"
          onClick={onSkip}
          className="text-[11px] font-bold text-slate-400 hover:text-slate-200 underline underline-offset-4 cursor-pointer"
        >
          بستن راهنما
        </button>
      </div>

      {/* فلش راهنما به سمت المان زیرین */}
      <span
        aria-hidden="true"
        className="absolute left-1/2 -bottom-2.5 -translate-x-1/2 w-4 h-4 rotate-45 bg-[#0d1428] border-r-2 border-b-2 border-amber-400"
      />
    </div>
  );
};
