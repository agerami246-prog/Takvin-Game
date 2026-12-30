import React, { useState, useMemo, useEffect } from 'react';
import { Sparkles, BookOpen, CheckCircle2, XCircle, ArrowRight, Compass, Zap, RotateCcw } from 'lucide-react';

export interface LawComprehensionTrialProps {
  law: {
    id: string;
    name: string;
    description?: string;
    category?: string;
  };
  onPass: () => void;
  onCancel: () => void;
}

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  hint: string;
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function getCategoryLabel(category?: string): string {
  if (!category) return 'حکمت کیهانی';
  const map: Record<string, string> = {
    mentalism: 'ذهن‌گرایی و آگاهی',
    correspondence: 'تناظر و هماهنگی',
    vibration: 'ارتعاش و فرکانس',
    polarity: 'قطبیت و تعادل',
    rhythm: 'ریتم و چرخه',
    cause_effect: 'علت و معلول',
    gender: 'آفرینش و قطب‌های مکمل',
    abundance: 'فراوانی و برکت',
    harmony: 'هم‌نوایی کیهانی',
    unity: 'وحدت وجود',
  };
  return map[category.toLowerCase()] || category;
}

function deriveCorePrinciple(name: string, description?: string, category?: string): string {
  if (description && description.trim().length > 10) {
    return description.trim();
  }
  const catLabel = getCategoryLabel(category);
  return `قانون «${name}» بر پایه اصل ${catLabel} استوار است؛ هر تغییر پایدار در جهان بیرونی از هم‌راستایی آگاهانه درون و درک نظم پنهان هستی آغاز می‌شود.`;
}

function generateDeterministicQuestions(
  id: string,
  name: string,
  principle: string,
  categoryLabel: string
): QuizQuestion[] {
  const seed = hashString(id + name);

  // Extract a meaningful phrase from principle if available
  const cleanPrinciple = principle.replace(/«|»/g, '').trim();
  const shortExcerpt =
    cleanPrinciple.length > 75
      ? cleanPrinciple.slice(0, 72).trim() + '...'
      : cleanPrinciple;

  const q1CorrectIndex = seed % 3;
  const q1CorrectOption = `هم‌سویی آگاهانه با اصل «${name}» و به‌کارگیری آن در تصمیم‌گیری و نگرش روزانه`;
  const q1Distractors = [
    'نادیده‌گرفتن چرخه‌های درونی و تکیه صرف بر اتفاقات تصادفی بیرونی',
    'مقاومت در برابر جریان طبیعی و تلاش برای کنترل اجباری محیط',
  ];

  const q1Options: string[] = [];
  let d1Idx = 0;
  for (let i = 0; i < 3; i++) {
    if (i === q1CorrectIndex) {
      q1Options.push(q1CorrectOption);
    } else {
      q1Options.push(q1Distractors[d1Idx++]);
    }
  }

  const q2CorrectIndex = (seed + 1) % 3;
  const q2CorrectOption = `درک عمیق «${categoryLabel}» که بیان می‌کند: ${shortExcerpt}`;
  const q2Distractors = [
    'جدایی کامل میان افکار درونی انسان و تجربه‌های ملموس زندگی',
    'ثابت و بی‌تحرک بودن تمام پدیده‌های جهان بدون هیچ‌گونه پیوند متقابل',
  ];

  const q2Options: string[] = [];
  let d2Idx = 0;
  for (let i = 0; i < 3; i++) {
    if (i === q2CorrectIndex) {
      q2Options.push(q2CorrectOption);
    } else {
      q2Options.push(q2Distractors[d2Idx++]);
    }
  }

  return [
    {
      question: `بر اساس قانون «${name}»، کلید اصلی هماهنگی و رشد حقیقی چیست؟`,
      options: q1Options,
      correctIndex: q1CorrectIndex,
      hint: 'به ارتباط میان آگاهی درونی و نظم قانون دقت کنید.',
    },
    {
      question: `کدام گزاره پیام بنیادین این قانون در قلمرو «${categoryLabel}» را به‌درستی بازتاب می‌دهد؟`,
      options: q2Options,
      correctIndex: q2CorrectIndex,
      hint: 'به اصل بنیادین نمایش‌داده‌شده در مرحله مطالعه توجه کنید.',
    },
  ];
}

const RUNE_LABELS = [
  { name: 'رونِ آگاهی (ذهن)', symbol: '✦' },
  { name: 'رونِ ارتعاش (انرژی)', symbol: '◈' },
  { name: 'رونِ تجلی (عمل)', symbol: '❂' },
];

export const LawComprehensionTrial: React.FC<LawComprehensionTrialProps> = ({
  law,
  onPass,
  onCancel,
}) => {
  const [step, setStep] = useState<'study' | 'challenge' | 'celebration'>('study');

  const seed = useMemo(() => hashString(law.id || law.name), [law.id, law.name]);
  // Deterministically choose Mode A ('resonance') or Mode B ('quiz') per law.id
  const challengeMode: 'resonance' | 'quiz' = useMemo(
    () => (seed % 2 === 0 ? 'resonance' : 'quiz'),
    [seed]
  );

  const categoryLabel = useMemo(() => getCategoryLabel(law.category), [law.category]);
  const corePrinciple = useMemo(
    () => deriveCorePrinciple(law.name, law.description, law.category),
    [law.name, law.description, law.category]
  );

  // --- Mode A: Elemental Resonance Mini-Game State ---
  const targetZones = useMemo(() => {
    return [
      30 + (seed % 45),
      25 + ((seed >> 3) % 50),
      35 + ((seed >> 6) % 40),
    ];
  }, [seed]);

  const [runeValues, setRuneValues] = useState<number[]>(() => [10, 85, 15]);
  const TOLERANCE = 8;

  const runeAligned = useMemo(() => {
    return runeValues.map((val, idx) => Math.abs(val - targetZones[idx]) <= TOLERANCE);
  }, [runeValues, targetZones]);

  const alignedCount = useMemo(
    () => runeAligned.filter(Boolean).length,
    [runeAligned]
  );

  const resonanceProgress = useMemo(() => {
    const scores = runeValues.map((val, idx) => {
      const dist = Math.abs(val - targetZones[idx]);
      if (dist <= TOLERANCE) return 100;
      return Math.max(0, Math.round(100 - (dist - TOLERANCE) * 1.4));
    });
    return Math.round((scores[0] + scores[1] + scores[2]) / 3);
  }, [runeValues, targetZones]);

  const allRunesAligned = alignedCount === 3;

  // --- Mode B: 2-Question Conceptual Quiz State ---
  const questions = useMemo(
    () => generateDeterministicQuestions(law.id, law.name, corePrinciple, categoryLabel),
    [law.id, law.name, corePrinciple, categoryLabel]
  );
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [quizFeedback, setQuizFeedback] = useState<'idle' | 'correct' | 'wrong'>('idle');

  const handlePassTrigger = () => {
    setStep('celebration');
  };

  useEffect(() => {
    if (step !== 'celebration') return;
    const timer = setTimeout(() => {
      onPass();
    }, 1350);
    return () => clearTimeout(timer);
  }, [step, onPass]);

  const handleRuneStep = (index: number, delta: number) => {
    setRuneValues((prev) => {
      const next = [...prev];
      next[index] = Math.min(100, Math.max(0, next[index] + delta));
      return next;
    });
  };

  const handleOptionSelect = (optionIdx: number) => {
    if (quizFeedback === 'correct') return;
    setSelectedOption(optionIdx);
    const currentQ = questions[currentQuestionIdx];
    if (optionIdx === currentQ.correctIndex) {
      setQuizFeedback('correct');
      setTimeout(() => {
        if (currentQuestionIdx + 1 < questions.length) {
          setCurrentQuestionIdx((prev) => prev + 1);
          setSelectedOption(null);
          setQuizFeedback('idle');
        } else {
          handlePassTrigger();
        }
      }, 750);
    } else {
      setQuizFeedback('wrong');
    }
  };

  const handleRetryQuestion = () => {
    setSelectedOption(null);
    setQuizFeedback('idle');
  };

  // SVG Ring calculation for Mode A
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (resonanceProgress / 100) * ringCircumference;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto"
    >
      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-indigo-500/30 bg-gradient-to-b from-slate-900 via-indigo-950/90 to-slate-900 text-slate-100 shadow-[0_0_40px_rgba(99,102,241,0.25)] p-4 sm:p-6 transition-all">
        {/* Top Ambient Cosmic Glow */}
        <div className="pointer-events-none absolute -top-16 right-1/2 translate-x-1/2 h-32 w-64 rounded-full bg-amber-400/10 blur-2xl" />

        {/* Header Bar */}
        <div className="relative flex items-center justify-between gap-2 pb-3 mb-4 border-b border-indigo-500/20">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-amber-300">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="truncate">
              <span className="block text-[11px] text-indigo-300/80">آزمون درک قانون کیهانی</span>
              <h2 className="text-sm sm:text-base font-bold text-white truncate">{law.name}</h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700 hover:text-white transition-colors cursor-pointer"
          >
            <span>بازگشت</span>
            <ArrowRight className="h-3.5 w-3.5 rotate-180" />
          </button>
        </div>

        {/* STEP 1: Short Visual Study */}
        {step === 'study' && (
          <div className="space-y-4">
            {/* Category Badge & Mode Indicator */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 px-3 py-1 text-xs font-medium text-indigo-200">
                <Compass className="h-3.5 w-3.5 text-amber-300" />
                <span>دسته: {categoryLabel}</span>
              </span>
              <span className="text-[11px] text-slate-400">
                {challengeMode === 'resonance' ? 'چالش: هم‌نوایی عناصر' : 'چالش: سنجش مفهومی'}
              </span>
            </div>

            {/* Cosmic Concept Card */}
            <div className="relative rounded-xl border border-amber-400/25 bg-slate-950/60 p-4 shadow-inner">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold mb-2">
                <BookOpen className="h-4 w-4 shrink-0" />
                <span>اصل بنیادین قانون</span>
              </div>
              <p className="text-xs sm:text-sm leading-relaxed text-slate-200 text-justify">
                {corePrinciple}
              </p>

              <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-indigo-300/90">
                <span>شناسه کیهانی: {law.id}</span>
                <span>آمادگی برای تثبیت دانش</span>
              </div>
            </div>

            {/* Action Button */}
            <button
              type="button"
              onClick={() => setStep('challenge')}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-amber-500 via-amber-400 to-yellow-500 px-4 py-3 text-xs sm:text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer"
            >
              <Zap className="h-4 w-4" />
              <span>شروع آزمون درک قانون</span>
            </button>
          </div>
        )}

        {/* STEP 2A: Elemental Resonance Mini-Game */}
        {step === 'challenge' && challengeMode === 'resonance' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-950/60 border border-indigo-500/25 p-3">
              <div className="space-y-1">
                <h3 className="text-xs sm:text-sm font-bold text-amber-300">
                  هم‌نوایی رون‌های کیهانی
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
                  هر سه رون را جابه‌جا کنید تا در ناحیه طلاییِ هدف قرار گیرند و حلقه هماهنگی کامل شود.
                </p>
              </div>

              {/* Progress Ring */}
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                <svg className="h-20 w-20 -rotate-90 transform" viewBox="0 0 80 80">
                  <circle
                    cx="40"
                    cy="40"
                    r={ringRadius}
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth="6"
                    className="text-slate-800"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r={ringRadius}
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth="6"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    strokeLinecap="round"
                    className={`transition-all duration-300 ${
                      allRunesAligned
                        ? 'text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.85)]'
                        : 'text-indigo-400'
                    }`}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span
                    className={`text-xs font-extrabold ${
                      allRunesAligned ? 'text-amber-300' : 'text-indigo-200'
                    }`}
                  >
                    {alignedCount}/3
                  </span>
                  <span className="text-[10px] text-slate-400">هم‌راستا</span>
                </div>
              </div>
            </div>

            {/* 3 Cosmic Rune Sliders */}
            <div className="space-y-3">
              {RUNE_LABELS.map((rune, idx) => {
                const target = targetZones[idx];
                const val = runeValues[idx];
                const isAligned = runeAligned[idx];
                const zoneMin = Math.max(0, target - TOLERANCE);
                const zoneWidth = Math.min(100, target + TOLERANCE) - zoneMin;

                return (
                  <div
                    key={rune.name}
                    className={`rounded-xl border p-3 transition-all ${
                      isAligned
                        ? 'border-amber-400/60 bg-amber-500/10 shadow-[0_0_15px_rgba(251,191,36,0.15)]'
                        : 'border-slate-800 bg-slate-900/70'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-2">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <span
                          className={`text-base ${
                            isAligned ? 'text-amber-300 animate-pulse' : 'text-indigo-400'
                          }`}
                        >
                          {rune.symbol}
                        </span>
                        <span className={isAligned ? 'text-amber-200' : 'text-slate-200'}>
                          {rune.name}
                        </span>
                      </div>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                          isAligned
                            ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {isAligned ? 'هم‌نوا شد ✓' : 'نیازمند تنظیم'}
                      </span>
                    </div>

                    {/* Visual Track with Target Harmony Zone */}
                    <div className="relative h-6 flex items-center" dir="ltr">
                      <div className="relative w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                        {/* Target Harmony Zone */}
                        <div
                          style={{
                            left: `${zoneMin}%`,
                            width: `${zoneWidth}%`,
                          }}
                          className="absolute top-0 bottom-0 bg-amber-400/35 border-x border-amber-300/80"
                        />
                      </div>

                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={val}
                        onChange={(e) => {
                          const newVal = Number(e.target.value);
                          setRuneValues((prev) => {
                            const next = [...prev];
                            next[idx] = newVal;
                            return next;
                          });
                        }}
                        aria-label={rune.name}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />

                      {/* Glowing Rune Thumb Indicator */}
                      <div
                        style={{ left: `calc(${val}% - 10px)` }}
                        className={`pointer-events-none absolute h-5 w-5 rounded-full border-2 flex items-center justify-center text-[10px] transition-all ${
                          isAligned
                            ? 'bg-amber-400 border-white text-slate-950 shadow-[0_0_12px_rgba(251,191,36,0.95)] scale-110'
                            : 'bg-indigo-600 border-indigo-300 text-white'
                        }`}
                      >
                        {rune.symbol}
                      </div>
                    </div>

                    {/* Quick Tap Alignment Buttons for Mobile Ease */}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleRuneStep(idx, -6)}
                        className="rounded-lg bg-slate-800/90 hover:bg-slate-700 px-2.5 py-1 text-[11px] text-slate-300 cursor-pointer"
                      >
                        کاهش فرکانس
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRuneValues((prev) => {
                            const next = [...prev];
                            next[idx] = target;
                            return next;
                          })
                        }
                        className="rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 px-2.5 py-1 text-[11px] text-indigo-200 cursor-pointer"
                      >
                        تثبیت روی موج هدف
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRuneStep(idx, 6)}
                        className="rounded-lg bg-slate-800/90 hover:bg-slate-700 px-2.5 py-1 text-[11px] text-slate-300 cursor-pointer"
                      >
                        افزایش فرکانس
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Confirm Resonance Button */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep('study')}
                className="rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-700 cursor-pointer"
              >
                مرور اصل
              </button>
              <button
                type="button"
                disabled={!allRunesAligned}
                onClick={handlePassTrigger}
                className={`flex-1 flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition-all ${
                  allRunesAligned
                    ? 'bg-gradient-to-l from-amber-500 via-amber-400 to-yellow-500 text-slate-950 shadow-lg shadow-amber-500/30 cursor-pointer hover:brightness-110'
                    : 'bg-slate-800 text-slate-500 border border-slate-700/60 cursor-not-allowed'
                }`}
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {allRunesAligned
                    ? 'تثبیت هم‌نوایی و دریافت درک قانون'
                    : 'هر ۳ رون را در ناحیه طلایی تنظیم کنید'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 2B: 2-Question Conceptual Quiz */}
        {step === 'challenge' && challengeMode === 'quiz' && (
          <div className="space-y-4">
            {/* Progress Header */}
            <div className="flex items-center justify-between text-xs text-indigo-200 bg-slate-950/60 border border-indigo-500/20 rounded-xl px-3 py-2">
              <span>
                پرسش {currentQuestionIdx + 1} از {questions.length}
              </span>
              <div className="flex items-center gap-1.5">
                {questions.map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-2 w-6 rounded-full transition-all ${
                      idx < currentQuestionIdx
                        ? 'bg-emerald-400'
                        : idx === currentQuestionIdx
                        ? 'bg-amber-400'
                        : 'bg-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Question Card */}
            <div className="rounded-xl border border-indigo-500/25 bg-slate-950/50 p-3.5 sm:p-4 space-y-3">
              <h3 className="text-xs sm:text-sm font-bold text-white leading-relaxed">
                {questions[currentQuestionIdx].question}
              </h3>

              <div className="space-y-2">
                {questions[currentQuestionIdx].options.map((option, idx) => {
                  const isSelected = selectedOption === idx;
                  const isCorrect = idx === questions[currentQuestionIdx].correctIndex;

                  let optionStyle =
                    'border-slate-800 bg-slate-900/80 text-slate-200 hover:border-indigo-400/50 hover:bg-slate-800/90';
                  if (isSelected && quizFeedback === 'correct' && isCorrect) {
                    optionStyle =
                      'border-emerald-400 bg-emerald-500/20 text-emerald-200 shadow-[0_0_15px_rgba(16,185,129,0.2)]';
                  } else if (isSelected && quizFeedback === 'wrong') {
                    optionStyle =
                      'border-rose-400 bg-rose-500/20 text-rose-200';
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleOptionSelect(idx)}
                      className={`w-full text-right rounded-xl border p-3 text-xs leading-relaxed transition-all flex items-start gap-2.5 cursor-pointer ${optionStyle}`}
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] font-bold">
                        {idx + 1}
                      </span>
                      <span className="flex-1">{option}</span>
                      {isSelected && quizFeedback === 'correct' && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                      )}
                      {isSelected && quizFeedback === 'wrong' && (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Instant Feedback & Retry */}
              {quizFeedback === 'wrong' && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-950/40 p-2.5 flex items-center justify-between gap-2 text-xs text-rose-200">
                  <span>{questions[currentQuestionIdx].hint}</span>
                  <button
                    type="button"
                    onClick={handleRetryQuestion}
                    className="shrink-0 inline-flex items-center gap-1 rounded-md bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 px-2.5 py-1 text-[11px] font-semibold text-rose-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>تلاش مجدد</span>
                  </button>
                </div>
              )}

              {quizFeedback === 'correct' && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-2.5 flex items-center gap-2 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>پاسخ صحیح است! در حال پیشروی...</span>
                </div>
              )}
            </div>

            <div className="flex justify-start">
              <button
                type="button"
                onClick={() => setStep('study')}
                className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-700 cursor-pointer"
              >
                بازگشت به مطالعه اصل
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Celebratory Glow */}
        {step === 'celebration' && (
          <div className="py-6 text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-400/20 border-2 border-amber-300 text-amber-300 shadow-[0_0_30px_rgba(251,191,36,0.6)] animate-bounce">
              <Sparkles className="h-8 w-8" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base sm:text-lg font-extrabold text-amber-300 drop-shadow">
                درک قانون کامل شد!
              </h3>
              <p className="text-xs text-indigo-200">
                حکمت «{law.name}» با موفقیت در آگاهی شما تثبیت گردید.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LawComprehensionTrial;
