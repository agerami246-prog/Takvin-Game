import React, { useState, useEffect } from 'react';
import {
  INTRO_DURATION_SEC,
  GameModeId,
  GameModesHubState,
  createInitialGameModesHubState,
  getIntroSceneAtTime,
  getGameModeConfig,
  getTutorialProgressPercent,
} from '../utils/gameModesIntroEngine';

export interface GameModesIntroPanelProps {
  hubState?: GameModesHubState | null;
  currentYear: number;
  currentScore: number;
  onSelectMode: (mode: GameModeId) => void;
  onMarkIntroSeen: () => void;
  onCompleteTutorialStep: (stepId: string) => void;
  onRecordHallOfFame: (empireNameFa: string) => void;
}

const MODE_IDS: GameModeId[] = ['campaign', 'sandbox', 'hardcore'];

export const GameModesIntroPanel: React.FC<GameModesIntroPanelProps> = ({
  hubState: rawHubState,
  currentYear,
  currentScore,
  onSelectMode,
  onMarkIntroSeen,
  onCompleteTutorialStep,
  onRecordHallOfFame,
}) => {
  const fallbackHubState = createInitialGameModesHubState();
  const hubState: GameModesHubState = {
    activeMode: rawHubState?.activeMode ?? fallbackHubState.activeMode,
    introSeen: Boolean(rawHubState?.introSeen),
    tutorialSteps:
      Array.isArray(rawHubState?.tutorialSteps) && rawHubState.tutorialSteps.length > 0
        ? rawHubState.tutorialSteps
        : fallbackHubState.tutorialSteps,
    hallOfFame: Array.isArray(rawHubState?.hallOfFame) ? rawHubState.hallOfFame : [],
  };

  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [isPlayingIntro, setIsPlayingIntro] = useState<boolean>(false);
  const [empireNameInput, setEmpireNameInput] = useState<string>('');

  useEffect(() => {
    if (!isPlayingIntro) return;

    const timer = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = Math.min(INTRO_DURATION_SEC, Number((prev + 0.1).toFixed(2)));
        if (next >= INTRO_DURATION_SEC) {
          setIsPlayingIntro(false);
          onMarkIntroSeen();
        }
        return next;
      });
    }, 100);

    return () => window.clearInterval(timer);
  }, [isPlayingIntro, onMarkIntroSeen]);

  const frame = getIntroSceneAtTime(elapsedSec);
  const tutorialProgress = getTutorialProgressPercent(hubState.tutorialSteps);

  const handleStartIntro = () => {
    setElapsedSec(0);
    setIsPlayingIntro(true);
  };

  const handleSkipIntro = () => {
    if (!frame.canSkip) return;
    setIsPlayingIntro(false);
    setElapsedSec(INTRO_DURATION_SEC);
    onMarkIntroSeen();
  };

  const handleRecordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRecordHallOfFame(empireNameInput.trim() || 'امپراتوری کیهانی');
    setEmpireNameInput('');
  };

  return (
    <div
      dir="rtl"
      className="bg-slate-900/90 border border-amber-500/30 rounded-2xl p-4 text-slate-100 space-y-5 shadow-xl"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-base font-bold text-amber-400">
            🎬 اینتروی سینمایی، حالت‌های بازی و تالار افتخارات
          </h3>
          <p className="text-xs text-slate-400">
            پیش‌نمایش ۱۰ ثانیه‌ای آفرینش تا تولد دوباره، انتخاب حالت سندباکس و آموزش تعاملی
          </p>
        </div>
        <span className="text-xs px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30">
          حالت فعال: {getGameModeConfig(hubState.activeMode).nameFa}
        </span>
      </div>

      {/* 1. 10-Second Cinematic Intro Player */}
      <div className="bg-slate-950/80 border border-indigo-500/30 rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-indigo-300">
            اینتروی سینمایی ۱۰ ثانیه‌ای ({elapsedSec.toFixed(1)}s / {INTRO_DURATION_SEC}s)
          </span>
          <span className="text-slate-400">
            {hubState.introSeen ? '✅ مشاهده شده' : '⏳ مشاهده نشده'}
          </span>
        </div>

        <div className="p-3 rounded-lg bg-gradient-to-l from-indigo-950/70 via-slate-900 to-amber-950/40 border border-slate-800">
          <div className="text-sm font-bold text-amber-300">{frame.titleFa}</div>
          <div className="text-xs text-slate-300 mt-1">{frame.subtitleFa}</div>
        </div>

        <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
          <div
            className="bg-gradient-to-l from-amber-400 to-indigo-500 h-full transition-all duration-100"
            style={{ width: `${frame.progressPercent}%` }}
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleStartIntro}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
          >
            پخش اینترو (۱۰ ثانیه)
          </button>
          <button
            type="button"
            onClick={handleSkipIntro}
            disabled={!frame.canSkip}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              frame.canSkip
                ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40'
                : 'bg-slate-900 text-slate-600 border border-slate-800 cursor-not-allowed'
            }`}
          >
            رد کردن (Skip)
          </button>
        </div>
      </div>

      {/* 2. Game Modes / Sandbox Selector */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold text-slate-300">حالت‌های بازی (Game Modes)</h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {MODE_IDS.map((modeId) => {
            const cfg = getGameModeConfig(modeId);
            const isActive = hubState.activeMode === modeId;
            return (
              <button
                key={modeId}
                type="button"
                onClick={() => onSelectMode(modeId)}
                className={`text-right p-3 rounded-xl border transition flex flex-col justify-between ${
                  isActive
                    ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                    : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold">{cfg.nameFa}</span>
                    {isActive && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300">
                        فعال
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                    {cfg.descriptionFa}
                  </p>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-800/80 flex flex-wrap gap-1.5 text-[10px] text-slate-300">
                  <span>منابع: ×{cfg.resourceMultiplier}</span>
                  <span>•</span>
                  <span>تهدید بحران: ×{cfg.crisisThreatMultiplier}</span>
                  {cfg.freeBuildEnabled && (
                    <>
                      <span>•</span>
                      <span className="text-emerald-400">ساخت آزاد</span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Interactive Tutorial Steps */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-emerald-400">آموزش تعاملی (Interactive Tutorial)</span>
          <span className="text-slate-400">{tutorialProgress}% تکمیل شده</span>
        </div>

        <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
          <div
            className="bg-emerald-500 h-full transition-all"
            style={{ width: `${tutorialProgress}%` }}
          />
        </div>

        <div className="space-y-1.5">
          {hubState.tutorialSteps.map((step) => (
            <div
              key={step.id}
              className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-900/80 border border-slate-800/80 text-xs"
            >
              <div>
                <div className="font-semibold text-slate-200">
                  {step.completed ? '✅ ' : '⭕ '}
                  {step.titleFa}
                </div>
                <div className="text-[11px] text-slate-400">{step.hintFa}</div>
              </div>
              {!step.completed && (
                <button
                  type="button"
                  onClick={() => onCompleteTutorialStep(step.id)}
                  className="px-2.5 py-1 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white text-[11px] shrink-0"
                >
                  تکمیل شد
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 4. Hall of Fame */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-amber-400">🏆 تالار افتخارات (Hall of Fame)</span>
          <span className="text-slate-400">
            سال فعلی: {currentYear} | امتیاز: {currentScore}
          </span>
        </div>

        <form onSubmit={handleRecordSubmit} className="flex gap-2">
          <input
            type="text"
            value={empireNameInput}
            onChange={(e) => setEmpireNameInput(e.target.value)}
            placeholder="نام امپراتوری برای ثبت در تاریخ..."
            className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs shrink-0 transition"
          >
            ثبت رکورد در تالار افتخارات
          </button>
        </form>

        {hubState.hallOfFame.length === 0 ? (
          <div className="text-xs text-slate-500 text-center py-2">
            هنوز رکوردی در تالار افتخارات ثبت نشده است.
          </div>
        ) : (
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {hubState.hallOfFame.map((entry, idx) => (
              <div
                key={entry.id}
                className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-900/90 border border-slate-800"
              >
                <div className="flex items-center gap-2">
                  <span className="text-amber-400 font-bold">#{idx + 1}</span>
                  <span className="font-semibold text-slate-200">{entry.empireNameFa}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                    {getGameModeConfig(entry.mode).nameFa}
                  </span>
                </div>
                <div className="text-slate-300 text-[11px]">
                  امتیاز: <strong className="text-amber-300">{entry.score}</strong> | سال:{' '}
                  {entry.yearReached}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
