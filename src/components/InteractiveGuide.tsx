import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, SkipForward } from 'lucide-react';
import { useTutorialInputMode } from '../hooks/useTutorialInputMode';
import { computeSpotlightLayout, type SpotlightRect } from '../utils/tutorialSpotlightEngine';

export { TAKVIN_GUIDE_STORAGE_KEY } from '../hooks/useGamePreferences';

export interface GuideStepConfig {
  targetId:
    | 'btn-cards'
    | 'btn-army'
    | 'btn-map'
    | 'btn-battle'
    | 'btn-quests'
    | 'btn-planet';
  title: string;
  descriptionDesktop: string;
  descriptionTouch: string;
  preferredSide: 'top' | 'right';
}

export const INTERACTIVE_GUIDE_STEPS: readonly GuideStepConfig[] = [
  {
    targetId: 'btn-cards',
    title: '📜 کارت‌های سرنوشت',
    descriptionDesktop:
      'اینجا با تصمیم‌های مهم، جمعیت و دانش تمدنت را رشد می‌دهی. برای امتحان کردن، روی این آیکون کلیک کن!',
    descriptionTouch:
      'اینجا با تصمیم‌های مهم، جمعیت و دانش تمدنت را رشد می‌دهی. برای امتحان کردن، این آیکون را لمس کن!',
    preferredSide: 'top',
  },
  {
    targetId: 'btn-army',
    title: '🛡️ ارتش و قهرمانان',
    descriptionDesktop:
      'قهرمانان، سربازان و نیروهای نژادهای بومی را اینجا مدیریت و ارتقا بده. برای ادامه، روی این آیکون کلیک کن!',
    descriptionTouch:
      'قهرمانان، سربازان و نیروهای نژادهای بومی را اینجا مدیریت و ارتقا بده. برای ادامه، این آیکون را لمس کن!',
    preferredSide: 'top',
  },
  {
    targetId: 'btn-map',
    title: '🌌 نقشه کهکشان',
    descriptionDesktop:
      'قاره‌های سیاره، منظومه شمسی و دنیاهای جدید کهکشان را از اینجا کاوش و فتح کن. روی این آیکون کلیک کن!',
    descriptionTouch:
      'قاره‌های سیاره، منظومه شمسی و دنیاهای جدید کهکشان را از اینجا کاوش و فتح کن. این آیکون را لمس کن!',
    preferredSide: 'top',
  },
  {
    targetId: 'btn-battle',
    title: '⚔️ میدان نبرد (PvP)',
    descriptionDesktop:
      'با تیمت وارد نبرد سه‌بعدی شو و طلا، الماس و تجربه به دست بیاور. برای ادامه، روی این آیکون کلیک کن!',
    descriptionTouch:
      'با تیمت وارد نبرد سه‌بعدی شو و طلا، الماس و تجربه به دست بیاور. برای ادامه، این آیکون را لمس کن!',
    preferredSide: 'top',
  },
  {
    targetId: 'btn-quests',
    title: '🏆 چالش‌ها و جوایز',
    descriptionDesktop:
      'ماموریت‌های روزانه و جایزه رتبه استاد بزرگ اینجا منتظر تو هستند. روی این آیکون کلیک کن!',
    descriptionTouch:
      'ماموریت‌های روزانه و جایزه رتبه استاد بزرگ اینجا منتظر تو هستند. این آیکون را لمس کن!',
    preferredSide: 'right',
  },
  {
    targetId: 'btn-planet',
    title: '🪐 مشخصات سیاره',
    descriptionDesktop:
      'آمار منابع، کارگاه ساخت، سفینه کهکشانی و تعویض سیاره‌ها اینجاست. برای پایان راهنما، روی این آیکون کلیک کن!',
    descriptionTouch:
      'آمار منابع، کارگاه ساخت، سفینه کهکشانی و تعویض سیاره‌ها اینجاست. برای پایان راهنما، این آیکون را لمس کن!',
    preferredSide: 'right',
  },
];

export interface InteractiveGuideProps {
  isOpen: boolean;
  onComplete: () => void;
  onSkip: () => void;
}

export const InteractiveGuide: React.FC<InteractiveGuideProps> = ({
  isOpen,
  onComplete,
  onSkip,
}) => {
  const inputMode = useTutorialInputMode();
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [cardHeight, setCardHeight] = useState(190);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  const currentStep = INTERACTIVE_GUIDE_STEPS[stepIndex] ?? INTERACTIVE_GUIDE_STEPS[0];
  const totalSteps = INTERACTIVE_GUIDE_STEPS.length;
  const isLastStep = stepIndex >= totalSteps - 1;
  const activeDescription =
    inputMode === 'desktop' ? currentStep.descriptionDesktop : currentStep.descriptionTouch;

  const advanceStep = useCallback(() => {
    if (stepIndex >= totalSteps - 1) {
      onComplete();
    } else {
      setStepIndex((prev) => prev + 1);
    }
  }, [stepIndex, totalSteps, onComplete]);

  const measureTarget = useCallback(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ width: vw, height: vh });

    if (cardRef.current) {
      const box = cardRef.current.getBoundingClientRect();
      if (Number.isFinite(box.height) && box.height > 40) {
        setCardHeight(Math.ceil(box.height));
      }
    }

    const el = document.querySelector<HTMLElement>(
      `[data-tutorial-id="${currentStep.targetId}"]`,
    );
    if (!el) {
      setTargetRect(null);
      return;
    }

    const r = el.getBoundingClientRect();
    if (r.left < 8 || r.right > vw - 8) {
      try {
        el.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'center' });
      } catch {
        // Ignore in headless environments
      }
    }
    const finalRect = el.getBoundingClientRect();
    setTargetRect({
      top: finalRect.top,
      left: finalRect.left,
      width: finalRect.width,
      height: finalRect.height,
      right: finalRect.right,
      bottom: finalRect.bottom,
    });
  }, [isOpen, currentStep.targetId]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    measureTarget();
    const rafId = window.requestAnimationFrame(measureTarget);
    const timerId = window.setTimeout(measureTarget, 120);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(measureTarget);
      if (cardRef.current) observer.observe(cardRef.current);
    }

    window.addEventListener('resize', measureTarget, { passive: true });
    window.addEventListener('orientationchange', measureTarget);
    window.addEventListener('scroll', measureTarget, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      observer?.disconnect();
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('orientationchange', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [isOpen, measureTarget]);

  // اجبار تعاملی: با کلیک یا لمس واقعی کاربر روی آیکون هدف، راهنما به مرحله بعدی می‌رود
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const handleDocumentClickCapture = (event: MouseEvent) => {
      const targetEl = document.querySelector<HTMLElement>(
        `[data-tutorial-id="${currentStep.targetId}"]`,
      );
      if (!targetEl) return;

      const clickedNode = event.target as Node | null;
      if (clickedNode && targetEl.contains(clickedNode)) {
        event.preventDefault();
        event.stopPropagation();
        advanceStep();
      }
    };

    document.addEventListener('click', handleDocumentClickCapture, true);
    return () => {
      document.removeEventListener('click', handleDocumentClickCapture, true);
    };
  }, [isOpen, currentStep.targetId, advanceStep]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onSkip();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onSkip]);

  if (!isOpen) return null;

  const layout = computeSpotlightLayout({
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
    targetRect,
    cardHeightEstimate: cardHeight,
    padding: 8,
    preferredPlacement: currentStep.preferredSide === 'right' ? 'right' : 'top',
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="راهنمای تعاملی بازی"
      dir="rtl"
      data-tutorial-input-mode={inputMode}
      className="fixed inset-0 z-[60] pointer-events-none"
    >
      {/* ۴ پنل تیره اطراف آیکون هدف تا فقط آیکون هدف روشن و قابل کلیک باقی بماند */}
      {layout.hole ? (
        <>
          <div
            aria-hidden="true"
            className="fixed top-0 left-0 right-0 bg-slate-950/75 pointer-events-auto"
            style={{ height: layout.hole.top }}
          />
          <div
            aria-hidden="true"
            className="fixed left-0 right-0 bottom-0 bg-slate-950/75 pointer-events-auto"
            style={{ top: layout.hole.bottom }}
          />
          <div
            aria-hidden="true"
            className="fixed left-0 bg-slate-950/75 pointer-events-auto"
            style={{
              top: layout.hole.top,
              height: layout.hole.height,
              width: layout.hole.left,
            }}
          />
          <div
            aria-hidden="true"
            className="fixed right-0 bg-slate-950/75 pointer-events-auto"
            style={{
              top: layout.hole.top,
              height: layout.hole.height,
              left: layout.hole.right,
            }}
          />

          {/* حلقه نورانی چشمک‌زن (Spotlight Ring) دور آیکون هدف */}
          <div
            aria-hidden="true"
            className="fixed pointer-events-none rounded-2xl border-2 border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.75)] animate-pulse"
            style={{
              top: layout.hole.top,
              left: layout.hole.left,
              width: layout.hole.width,
              height: layout.hole.height,
            }}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 bg-slate-950/75 pointer-events-auto"
        />
      )}

      {/* کارت راهنمای کوچک کنار آیکون هدف */}
      <div
        ref={cardRef}
        className="fixed z-[62] pointer-events-auto rounded-2xl bg-[#0e152b]/96 border-2 border-amber-400/80 p-3.5 shadow-[0_18px_45px_rgba(0,0,0,0.85)] space-y-2.5 text-right"
        style={{
          left: `${layout.card.left}px`,
          top: `${layout.card.top}px`,
          width: `${layout.card.width}px`,
        }}
      >
        {/* نشانگر فلش به سمت آیکون هدف */}
        {layout.arrow.direction === 'down' && (
          <span
            aria-hidden="true"
            className="absolute -bottom-2.5 w-4 h-4 rotate-45 bg-[#0e152b] border-r-2 border-b-2 border-amber-400/80"
            style={{ left: `${layout.arrow.offsetPx - 8}px` }}
          />
        )}
        {layout.arrow.direction === 'up' && (
          <span
            aria-hidden="true"
            className="absolute -top-2.5 w-4 h-4 rotate-45 bg-[#0e152b] border-l-2 border-t-2 border-amber-400/80"
            style={{ left: `${layout.arrow.offsetPx - 8}px` }}
          />
        )}
        {layout.arrow.direction === 'left' && (
          <span
            aria-hidden="true"
            className="absolute -left-2.5 w-4 h-4 rotate-45 bg-[#0e152b] border-l-2 border-b-2 border-amber-400/80"
            style={{ top: `${layout.arrow.offsetPx - 8}px` }}
          />
        )}

        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs sm:text-sm font-black text-amber-300 truncate">
            {currentStep.title}
          </h3>
          <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/40 text-[10px] font-extrabold text-amber-200 tabular-nums shrink-0">
            {(stepIndex + 1).toLocaleString('fa-IR')} از{' '}
            {totalSteps.toLocaleString('fa-IR')}
          </span>
        </div>

        <p className="text-[11.5px] sm:text-xs text-slate-100 leading-relaxed font-medium">
          {activeDescription}
        </p>

        {/* نقطه‌های پیشرفت و دکمه‌های مرحله بعد / رد کردن */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1" aria-hidden="true">
            {INTERACTIVE_GUIDE_STEPS.map((s, idx) => (
              <span
                key={s.targetId}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-4 bg-amber-400'
                    : idx < stepIndex
                      ? 'w-1.5 bg-emerald-400'
                      : 'w-1.5 bg-slate-600'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onSkip}
              className="min-h-[44px] min-w-[44px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <SkipForward className="w-3 h-3" aria-hidden="true" />
              <span>رد کردن</span>
            </button>

            <button
              type="button"
              onClick={advanceStep}
              className="min-h-[44px] inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black transition-colors cursor-pointer"
            >
              <span>{isLastStep ? 'پایان' : 'مرحله بعد'}</span>
              {!isLastStep && <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
