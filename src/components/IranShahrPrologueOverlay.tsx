/**
 * @file IranShahrPrologueOverlay.tsx
 * @description Lazy-loaded 4-verse Genesis Prologue overlay for Iran-Shahr Planet
 * (Narrative Pack v1.1 — Roadmap 3, Phases 47–48).
 *
 * Design & engineering guarantees:
 * - Zero heavy `backdrop-filter` (solid translucent lapis-turquoise-gold surface).
 * - Persian RTL (`dir="rtl"`), mobile-first (`360px–430px`), zero `overflow-x`.
 * - Minimum 44x44px touch targets, safe-area insets, `stopPropagation` isolation.
 * - Full `useHardwareBackDismiss` + `Escape` dismissal.
 * - Respects `prefersReducedMotion` & pauses auto-advance on touch/pointer/hover/focus.
 * - Saves seen state scoped strictly to `saveId` and triggers traditional Ney/Daf WebAudio cue.
 */

'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Mountain,
  Pause,
  Play,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  IRANSHAHR_PROLOGUE_VERSES,
  IRANSHAHR_PROLOGUE_VERSE_COUNT,
  computePrologueVerseProgressRatio,
  getIranShahrPrologueVerseByIndex,
  markIranShahrPrologueSeen,
  stepPrologueVerseIndex,
  type IranShahrPrologueTone,
} from '../utils/iranShahrPrologueEngine';
import { playIranShahrSfx } from '../utils/gameAudioAndFeelEngine';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';

export interface IranShahrPrologueOverlayProps {
  readonly isOpen: boolean;
  readonly isIranShahrActive: boolean;
  readonly saveId?: string;
  readonly isReplay?: boolean;
  readonly prefersReducedMotion?: boolean;
  readonly onClose: (completed: boolean) => void;
}

const TONE_ACCENT_CLASSES: Readonly<Record<IranShahrPrologueTone, string>> = Object.freeze({
  library: 'from-indigo-950/95 via-[#07152e]/95 to-teal-950/90',
  alborz: 'from-[#07172d]/95 via-teal-950/92 to-slate-950/95',
  eclipse: 'from-[#0c0a24]/96 via-[#081229]/95 to-[#061826]/95',
  dawn: 'from-[#071c2b]/95 via-teal-950/90 to-[#1f190c]/92',
});

const stopOverlayPropagation = (event: React.SyntheticEvent<HTMLElement>): void => {
  event.stopPropagation();
};

function renderToneIcon(tone: IranShahrPrologueTone): React.ReactNode {
  switch (tone) {
    case 'library':
      return <BookOpen className="w-5 h-5 text-amber-200" aria-hidden="true" />;
    case 'alborz':
      return <Mountain className="w-5 h-5 text-teal-200" aria-hidden="true" />;
    case 'eclipse':
      return <Sparkles className="w-5 h-5 text-sky-200" aria-hidden="true" />;
    case 'dawn':
    default:
      return <Sun className="w-5 h-5 text-amber-300" aria-hidden="true" />;
  }
}

export const IranShahrPrologueOverlay: React.FC<IranShahrPrologueOverlayProps> = ({
  isOpen,
  isIranShahrActive,
  saveId,
  isReplay = false,
  prefersReducedMotion,
  onClose,
}) => {
  const isVisible = Boolean(isOpen && isIranShahrActive);

  const reducedMotion = useMemo(() => {
    if (typeof prefersReducedMotion === 'boolean') return prefersReducedMotion;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      try {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      } catch {
        return false;
      }
    }
    return false;
  }, [prefersReducedMotion]);

  const [verseIndex, setVerseIndex] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [isHoldingCard, setIsHoldingCard] = useState(false);

  const elapsedRef = useRef(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const saveIdRef = useRef(saveId);
  saveIdRef.current = saveId;
  const playedOpeningAudioRef = useRef(false);

  const currentVerse = getIranShahrPrologueVerseByIndex(verseIndex);
  const isLastVerse = verseIndex >= IRANSHAHR_PROLOGUE_VERSE_COUNT - 1;
  const isAutoPaused = reducedMotion || isUserPaused || isHoldingCard;

  const finalizeAndClose = useCallback((completed: boolean) => {
    markIranShahrPrologueSeen(saveIdRef.current);
    onCloseRef.current(completed);
  }, []);

  const handleSkip = useCallback(() => {
    finalizeAndClose(false);
  }, [finalizeAndClose]);

  const handleNext = useCallback(() => {
    const step = stepPrologueVerseIndex(verseIndex, 1);
    if (step.completed) {
      finalizeAndClose(true);
      return;
    }
    elapsedRef.current = 0;
    setElapsedMs(0);
    setVerseIndex(step.nextIndex);
  }, [verseIndex, finalizeAndClose]);

  const handlePrev = useCallback(() => {
    const step = stepPrologueVerseIndex(verseIndex, -1);
    elapsedRef.current = 0;
    setElapsedMs(0);
    setVerseIndex(step.nextIndex);
  }, [verseIndex]);

  useHardwareBackDismiss(isVisible, handleSkip, {
    id: 'iranshahr-prologue-overlay',
    priority: 88,
    labelFa: 'اسطوره پیدایش ایران‌شهر',
  });

  // Reset state and play gentle traditional Ney opening cue when opened
  useEffect(() => {
    if (!isVisible) {
      playedOpeningAudioRef.current = false;
      return;
    }
    setVerseIndex(0);
    elapsedRef.current = 0;
    setElapsedMs(0);
    setIsUserPaused(false);
    setIsHoldingCard(false);

    if (!playedOpeningAudioRef.current) {
      playedOpeningAudioRef.current = true;
      playIranShahrSfx('iran_prologue_ney', true);
    }
  }, [isVisible, isReplay]);

  // Explicit Escape / arrow keys for Desktop/Tauri
  useEffect(() => {
    if (!isVisible || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        handleSkip();
      } else if (event.key === 'ArrowLeft' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        handleNext();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopPropagation();
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVisible, handleSkip, handleNext, handlePrev]);

  // Lightweight interval auto-advance (~18–22s total across 4 verses; stops on touch or reduced motion)
  useEffect(() => {
    if (!isVisible || isAutoPaused || typeof window === 'undefined') {
      return;
    }
    const TICK_MS = 100;
    const intervalId = window.setInterval(() => {
      const nextElapsed = elapsedRef.current + TICK_MS;
      if (nextElapsed >= currentVerse.durationMs) {
        if (isLastVerse) {
          window.clearInterval(intervalId);
          finalizeAndClose(true);
          return;
        }
        elapsedRef.current = 0;
        setElapsedMs(0);
        setVerseIndex((prev) =>
          prev < IRANSHAHR_PROLOGUE_VERSE_COUNT - 1 ? prev + 1 : prev,
        );
        return;
      }
      elapsedRef.current = nextElapsed;
      setElapsedMs(nextElapsed);
    }, TICK_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isVisible, isAutoPaused, currentVerse.durationMs, isLastVerse, finalizeAndClose]);

  if (!isVisible) {
    return null;
  }

  const verseProgress = computePrologueVerseProgressRatio(elapsedMs, currentVerse.durationMs);

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="iranshahr-prologue-title"
      data-testid="iranshahr-prologue-overlay"
      data-prologue-verse={verseIndex + 1}
      data-prologue-paused={isAutoPaused ? 'true' : 'false'}
      onClick={stopOverlayPropagation}
      onPointerDown={stopOverlayPropagation}
      onTouchStart={stopOverlayPropagation}
      onWheel={stopOverlayPropagation}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#040914]/92 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] overflow-x-hidden"
    >
      <div
        onMouseEnter={() => setIsHoldingCard(true)}
        onMouseLeave={() => setIsHoldingCard(false)}
        onTouchStart={(e) => {
          stopOverlayPropagation(e);
          setIsHoldingCard(true);
        }}
        onTouchEnd={() => setIsHoldingCard(false)}
        onTouchCancel={() => setIsHoldingCard(false)}
        onFocus={() => setIsHoldingCard(true)}
        onBlur={() => setIsHoldingCard(false)}
        className={`relative w-full max-w-lg max-h-[90dvh] overflow-y-auto overflow-x-hidden overscroll-contain rounded-3xl border border-teal-400/50 bg-gradient-to-b ${TONE_ACCENT_CLASSES[currentVerse.tone]} p-4 sm:p-6 shadow-[0_18px_50px_rgba(5,11,24,0.88)] iranshahr-tile-pattern`}
      >
        {/* Top & bottom turquoise-gold ornamental hairlines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-[2px] iranshahr-ornament-line"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 bottom-0 h-[2px] iranshahr-ornament-line"
        />

        {/* Corner diamond motifs (pure CSS, zero SVG overhead) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 h-2 w-2 rotate-45 border border-amber-300/60 bg-teal-400/20"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 left-3 h-2 w-2 rotate-45 border border-amber-300/60 bg-teal-400/20"
        />

        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-teal-400/20">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/45 bg-teal-950/80">
              {renderToneIcon(currentVerse.tone)}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-teal-300/90 leading-tight truncate">
                اسطوره پیدایش ایران‌شهر
              </p>
              <h2
                id="iranshahr-prologue-title"
                className="text-sm sm:text-base font-black text-amber-200 leading-snug truncate"
              >
                {currentVerse.titleFa}
              </h2>
            </div>
          </div>

          <button
            type="button"
            data-testid="iranshahr-prologue-skip-btn"
            onClick={(e) => {
              e.stopPropagation();
              handleSkip();
            }}
            aria-label="رد کردن مقدمه"
            className="min-h-[44px] min-w-[44px] shrink-0 px-3 py-2 rounded-xl border border-teal-400/35 bg-slate-950/70 hover:bg-teal-950/80 text-xs font-bold text-teal-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>رد کردن</span>
            <X className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        </div>

        {/* Progress segments for 4 verses */}
        <div
          aria-label={`بخش ${(verseIndex + 1).toLocaleString('fa-IR')} از ${IRANSHAHR_PROLOGUE_VERSE_COUNT.toLocaleString('fa-IR')}`}
          className="mt-3.5 grid grid-cols-4 gap-1.5"
        >
          {IRANSHAHR_PROLOGUE_VERSES.map((verse, idx) => {
            const fillRatio = idx < verseIndex ? 1 : idx === verseIndex ? verseProgress : 0;
            return (
              <div
                key={verse.id}
                className="h-1.5 rounded-full bg-slate-800/90 overflow-hidden border border-teal-500/20"
              >
                <div
                  style={{
                    transform: `scaleX(${fillRatio.toFixed(3)})`,
                    transformOrigin: 'right center',
                  }}
                  className={`h-full w-full ${
                    idx <= verseIndex
                      ? 'bg-gradient-to-l from-amber-300 via-teal-300 to-cyan-400'
                      : 'bg-transparent'
                  } ${reducedMotion ? '' : 'transition-transform duration-100 linear'}`}
                />
              </div>
            );
          })}
        </div>

        {/* Verse Body */}
        <div className="my-5 sm:my-7 px-1 text-center space-y-3 min-h-[120px] sm:min-h-[132px] flex flex-col items-center justify-center">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-200 tabular-nums">
            <span>
              بخش {(verseIndex + 1).toLocaleString('fa-IR')} از{' '}
              {IRANSHAHR_PROLOGUE_VERSE_COUNT.toLocaleString('fa-IR')}
            </span>
            {isAutoPaused && (
              <>
                <span aria-hidden="true" className="text-amber-300/50">
                  •
                </span>
                <span className="text-teal-200">توقف موقت</span>
              </>
            )}
          </div>

          <p
            data-testid="iranshahr-prologue-text"
            className="text-sm sm:text-base leading-8 font-semibold text-amber-50 max-w-[38ch] break-words"
          >
            {currentVerse.textFa}
          </p>
        </div>

        {/* Controls Footer */}
        <div className="pt-3 border-t border-teal-400/20 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {!reducedMotion && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsUserPaused((prev) => !prev);
                }}
                aria-label={isUserPaused ? 'ادامه پخش خودکار' : 'توقف موقت'}
                aria-pressed={isUserPaused}
                className="min-h-[44px] min-w-[44px] w-11 h-11 rounded-xl border border-teal-400/30 bg-slate-950/70 hover:bg-teal-950/80 text-teal-200 flex items-center justify-center cursor-pointer"
              >
                {isUserPaused ? (
                  <Play className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Pause className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            )}

            {verseIndex > 0 && (
              <button
                type="button"
                data-testid="iranshahr-prologue-prev-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePrev();
                }}
                className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 text-xs font-bold text-slate-100 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>قبلی</span>
              </button>
            )}
          </div>

          <button
            type="button"
            data-testid="iranshahr-prologue-next-btn"
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
            className="min-h-[44px] min-w-[44px] px-5 py-2.5 rounded-xl border border-amber-300/60 bg-gradient-to-l from-teal-700 via-teal-600 to-amber-600 hover:brightness-110 text-xs sm:text-sm font-black text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shadow-[0_6px_18px_rgba(20,184,166,0.3)]"
          >
            <span>{isLastVerse ? 'آغاز تکوین ایران‌شهر' : 'بعدی'}</span>
            {!isLastVerse && <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </div>
  );
};

export default IranShahrPrologueOverlay;
