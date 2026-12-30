import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, Crosshair, Shield, Sparkles, UserCheck, X } from 'lucide-react';

export const TAKVIN_BATTLE_GUIDE_STORAGE_KEY = 'takvin_battle_guide_seen';

export interface BattleGuideProps {
  isOpen: boolean;
  onClose: () => void;
}

interface BattleGuideStep {
  stepNumber: number;
  title: string;
  description: string;
  hintLabel: string;
  accentClass: string;
  ringClass: string;
  icon: 'hero' | 'field' | 'actions';
}

const BATTLE_GUIDE_STEPS: readonly BattleGuideStep[] = [
  {
    stepNumber: 1,
    title: 'انتخاب قهرمان',
    description: 'ابتدا روی آیکون قهرمان خود در پایین صفحه کلیک کنید.',
    hintLabel: 'نوار قهرمانان در پایین صفحه',
    accentClass: 'text-sky-300 border-sky-400/70 bg-sky-500/15',
    ringClass: 'ring-sky-400/50 border-sky-300/80 shadow-[0_0_24px_rgba(56,189,248,0.45)]',
    icon: 'hero',
  },
  {
    stepNumber: 2,
    title: 'حرکت و حمله در میدان',
    description: 'روی زمین کلیک کنید تا قهرمان حرکت کند، یا روی دشمن کلیک کنید تا حمله کند.',
    hintLabel: 'میدان نبرد سه‌بعدی',
    accentClass: 'text-amber-300 border-amber-400/70 bg-amber-500/15',
    ringClass: 'ring-amber-400/50 border-amber-300/80 shadow-[0_0_24px_rgba(251,191,36,0.45)]',
    icon: 'field',
  },
  {
    stepNumber: 3,
    title: 'مهارت ویژه و تاکتیک',
    description: 'از آیکون‌های اکشن پایین صفحه برای مهارت ویژه، دفاع یا عقب‌نشینی استفاده کنید.',
    hintLabel: 'اکشن‌های سریع نبرد',
    accentClass: 'text-rose-300 border-rose-400/70 bg-rose-500/15',
    ringClass: 'ring-rose-400/50 border-rose-300/80 shadow-[0_0_24px_rgba(244,63,94,0.45)]',
    icon: 'actions',
  },
];

export const BattleGuide: React.FC<BattleGuideProps> = ({ isOpen, onClose }) => {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  const handleCloseAndMarkSeen = useCallback(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(TAKVIN_BATTLE_GUIDE_STORAGE_KEY, 'true');
      }
    } catch {
      // Ignore storage write errors (e.g. private browsing)
    }
    onClose();
  }, [onClose]);

  const handleNext = useCallback(() => {
    if (stepIndex >= BATTLE_GUIDE_STEPS.length - 1) {
      handleCloseAndMarkSeen();
    } else {
      setStepIndex((prev) => prev + 1);
    }
  }, [handleCloseAndMarkSeen, stepIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleCloseAndMarkSeen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleCloseAndMarkSeen, isOpen]);

  if (!isOpen) return null;

  const currentStep = BATTLE_GUIDE_STEPS[stepIndex] ?? BATTLE_GUIDE_STEPS[0];
  const isLastStep = stepIndex >= BATTLE_GUIDE_STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="راهنمای تعاملی میدان نبرد"
      dir="rtl"
      onClick={handleCloseAndMarkSeen}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm max-h-[88dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900/90 backdrop-blur-md border border-amber-400/55 shadow-[0_20px_55px_rgba(0,0,0,0.85)] p-4 sm:p-5 text-right text-slate-100 space-y-4"
      >
        {/* سربرگ راهنما و دکمه بستن */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/45 text-[11px] font-black text-amber-300 tabular-nums shrink-0">
              مرحله {currentStep.stepNumber.toLocaleString('fa-IR')} از{' '}
              {BATTLE_GUIDE_STEPS.length.toLocaleString('fa-IR')}
            </span>
            <h2 className="text-sm sm:text-base font-black text-white truncate">
              {currentStep.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleCloseAndMarkSeen}
            aria-label="بستن راهنمای نبرد"
            className="relative z-50 w-9 h-9 min-w-9 min-h-9 rounded-full bg-slate-800/90 hover:bg-slate-700 border border-white/15 text-slate-300 hover:text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* حلقه نورانی و آیکون مرحله */}
        <div className="flex items-center gap-3.5 rounded-xl bg-slate-950/65 border border-white/10 p-3.5">
          <div
            aria-hidden="true"
            className={`w-12 h-12 rounded-full border-2 ring-4 flex items-center justify-center shrink-0 ${currentStep.accentClass} ${currentStep.ringClass}`}
          >
            {currentStep.icon === 'hero' && <UserCheck className="w-6 h-6" />}
            {currentStep.icon === 'field' && <Crosshair className="w-6 h-6" />}
            {currentStep.icon === 'actions' && <Sparkles className="w-6 h-6" />}
          </div>

          <div className="space-y-1 min-w-0">
            <div className="text-[11px] font-bold text-slate-400">
              {currentStep.hintLabel}
            </div>
            <p className="text-xs sm:text-sm font-extrabold text-slate-50 leading-relaxed">
              {currentStep.description}
            </p>
          </div>
        </div>

        {/* پیش‌نمایش آیکون‌های اکشن در مرحله سوم */}
        {isLastStep && (
          <div
            aria-hidden="true"
            className="flex items-center justify-center gap-3 py-1 text-[11px] font-bold text-slate-300"
          >
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-500/15 border border-violet-400/40 text-violet-200">
              <Sparkles className="w-3.5 h-3.5" />
              مهارت ویژه
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/40 text-sky-200">
              <Shield className="w-3.5 h-3.5" />
              دفاع
            </span>
          </div>
        )}

        {/* نشانگر پیشرفت و دکمه مرحله بعد / شروع نبرد */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {BATTLE_GUIDE_STEPS.map((step, idx) => (
              <span
                key={step.stepNumber}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-5 bg-amber-400'
                    : idx < stepIndex
                      ? 'w-2 bg-emerald-400'
                      : 'w-2 bg-slate-700'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 text-xs sm:text-sm font-black shadow-lg transition-transform active:scale-95 cursor-pointer"
          >
            <span>{isLastStep ? 'شروع نبرد ⚔️' : 'مرحله بعد'}</span>
            {!isLastStep && <ChevronLeft className="w-4 h-4" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </div>
  );
};
