import React, { useEffect, useState } from 'react';
import { Minimize2 } from 'lucide-react';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  type AppLanguage,
} from '../utils/i18nEngine';
import type {
  GuidanceActionTarget,
  GuidanceStepState,
  LevelGuidanceEvaluation,
} from '../utils/levelGuidanceEngine';

export interface LevelGuidanceBannerProps {
  evaluation: LevelGuidanceEvaluation;
  language: AppLanguage;
  onTriggerAction: (target: GuidanceActionTarget) => void;
  onClaimReward: (stepId: string) => void;
  onCollapseCard?: () => void;
  onExpandedChange?: (expanded: boolean) => void;
}

export const LevelGuidanceBanner: React.FC<LevelGuidanceBannerProps> = ({
  evaluation,
  language,
  onTriggerAction,
  onClaimReward,
  onCollapseCard,
  onExpandedChange,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    onExpandedChange?.(isExpanded);
  }, [isExpanded, onExpandedChange]);

  const activeStep = evaluation.activeStep;
  if (!activeStep) {
    return null;
  }

  const isEn = language === 'en';
  const dir = getLanguageDirection(language);

  const getStepTitle = (step: GuidanceStepState) =>
    isEn ? step.titleEn : step.titleFa;
  const getStepInstruction = (step: GuidanceStepState) =>
    isEn ? step.instructionEn : step.instructionFa;
  const getStepActionLabel = (step: GuidanceStepState) =>
    isEn ? step.actionLabelEn : step.actionLabelFa;

  const progressRatio =
    activeStep.progressTarget > 0
      ? Math.max(
          0,
          Math.min(100, (activeStep.progressCurrent / activeStep.progressTarget) * 100),
        )
      : 0;

  const isClaimable =
    activeStep.isUnlocked && activeStep.isCompleted && !activeStep.isClaimed;

  const renderPrimaryCta = (step: GuidanceStepState, compact = false) => {
    const canClaim = step.isUnlocked && step.isCompleted && !step.isClaimed;

    if (canClaim) {
      return (
        <button
          type="button"
          onClick={() => onClaimReward(step.id)}
          className={`${
            compact ? 'px-2.5 py-1 text-[11px] min-h-[36px]' : 'px-3 py-2 text-xs min-h-[44px]'
          } shrink-0 inline-flex items-center justify-center rounded-lg font-bold bg-gradient-to-r from-emerald-500 to-amber-400 text-slate-950 shadow-md shadow-emerald-500/25 hover:brightness-110 active:scale-95 transition cursor-pointer`}
        >
          {isEn ? 'Claim' : 'دریافت جایزه'}
        </button>
      );
    }

    if (step.isUnlocked && !step.isClaimed) {
      return (
        <button
          type="button"
          onClick={() => onTriggerAction(step.actionTarget)}
          className={`${
            compact ? 'px-2.5 py-1 text-[11px] min-h-[36px]' : 'px-3 py-2 text-xs min-h-[44px]'
          } shrink-0 inline-flex items-center justify-center rounded-lg font-semibold bg-amber-500/90 hover:bg-amber-400 text-slate-950 shadow-sm shadow-amber-500/20 active:scale-95 transition cursor-pointer`}
        >
          {getStepActionLabel(step)}
        </button>
      );
    }

    if (step.isClaimed) {
      return (
        <span
          className={`${
            compact ? 'px-2 py-0.5 text-[10px] min-h-[32px]' : 'px-2.5 py-1.5 text-[11px] min-h-[38px]'
          } shrink-0 inline-flex items-center justify-center rounded-lg font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30`}
        >
          {isEn ? 'Claimed' : 'دریافت شد'}
        </span>
      );
    }

    return (
      <span
        className={`${
          compact ? 'px-2 py-0.5 text-[10px] min-h-[32px]' : 'px-2.5 py-1.5 text-[11px] min-h-[38px]'
        } shrink-0 inline-flex items-center justify-center rounded-lg font-medium bg-slate-800/90 text-slate-300 border border-slate-700/80`}
      >
        {isEn
          ? `Unlocks Lv.${formatLocalizedNumber(step.minLevel, language)}`
          : `باز در سطح ${formatLocalizedNumber(step.minLevel, language)}`}
      </span>
    );
  };

  return (
    <div
      dir={dir}
      className="pointer-events-auto w-full max-w-md rounded-2xl border border-amber-500/35 bg-slate-950/90 text-slate-100 shadow-xl shadow-black/50 backdrop-blur-md overflow-hidden"
    >
      {/* Compact Guidance Bar */}
      <div className="px-3 py-2.5 flex flex-col gap-2">
        <div className="flex items-center gap-2.5">
          {/* Level Badge */}
          <div className="shrink-0 flex flex-col items-center justify-center rounded-xl bg-amber-500/15 border border-amber-400/40 px-2 py-1 min-w-[46px]">
            <span className="text-[10px] font-bold text-amber-300 leading-tight">
              {isEn
                ? `Lv.${formatLocalizedNumber(activeStep.minLevel, language)}`
                : `سطح ${formatLocalizedNumber(activeStep.minLevel, language)}`}
            </span>
            <span className="text-[9px] text-amber-200/75 leading-tight">
              {formatLocalizedNumber(evaluation.claimedCount, language)}/
              {formatLocalizedNumber(evaluation.totalCount, language)}
            </span>
          </div>

          {/* Title & Concise 1-line Instruction */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-amber-200 truncate">
                {getStepTitle(activeStep)}
              </span>
              {isClaimable && (
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              )}
            </div>
            <p className="text-[11px] text-slate-300/90 truncate mt-0.5">
              {getStepInstruction(activeStep)}
            </p>
          </div>

          {/* Primary CTA */}
          {renderPrimaryCta(activeStep)}

          {/* Expand / Collapse Roadmap Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsExpanded((prev) => !prev);
            }}
            aria-expanded={isExpanded}
            aria-label={
              isEn ? 'Toggle level guidance roadmap' : 'باز و بسته کردن مسیر پیشرفت سطحی'
            }
            className="shrink-0 min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700/70 text-amber-300 transition cursor-pointer"
          >
            <svg
              className={`w-4 h-4 transition-transform duration-200 ${
                isExpanded ? 'rotate-180' : ''
              }`}
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                clipRule="evenodd"
              />
            </svg>
          </button>

          {onCollapseCard && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsExpanded(false);
                onCollapseCard();
              }}
              aria-label={isEn ? 'Collapse guidance card' : 'جمع کردن کارت جهش تکاملی'}
              title={isEn ? 'Collapse' : 'جمع کردن کارت'}
              className="shrink-0 min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700/70 text-slate-300 hover:text-white transition cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Slim Progress Bar & Reward Preview */}
        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isClaimable
                  ? 'bg-gradient-to-r from-emerald-400 to-amber-400'
                  : 'bg-amber-400'
              }`}
              style={{ width: `${progressRatio}%` }}
            />
          </div>
          <span className="text-[10px] font-medium text-slate-300 tabular-nums shrink-0">
            {formatLocalizedNumber(activeStep.progressCurrent, language)} /{' '}
            {formatLocalizedNumber(activeStep.progressTarget, language)}
          </span>
          <span className="text-[10px] text-amber-300/90 shrink-0">
            +{formatLocalizedNumber(activeStep.rewardGold, language)}{' '}
            {isEn ? 'G' : 'طلا'} · +{formatLocalizedNumber(activeStep.rewardDiamonds, language)}{' '}
            {isEn ? 'D' : 'الماس'}
          </span>
        </div>
      </div>

      {/* Collapsible Full 10-Step Level Progression Checklist */}
      {isExpanded && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="border-t border-amber-500/20 bg-slate-950/95 px-3 py-2 max-h-56 overflow-y-auto overscroll-contain hud-scroll-isolated space-y-1.5"
        >
          <div className="flex items-center justify-between text-[11px] text-amber-200/80 pb-1">
            <span className="font-semibold">
              {isEn ? 'Level Progression Roadmap' : 'مسیر راهنمای پیشرفت سطحی'}
            </span>
            <span>
              {isEn
                ? `Your Level: ${formatLocalizedNumber(evaluation.rulerLevel, language)}`
                : `سطح فعلی: ${formatLocalizedNumber(evaluation.rulerLevel, language)}`}
            </span>
          </div>

          {evaluation.allSteps.map((step) => {
            const isActive = step.id === activeStep.id;
            return (
              <div
                key={step.id}
                className={`rounded-xl px-2.5 py-2 border flex items-center gap-2.5 transition ${
                  step.isClaimed
                    ? 'bg-slate-900/40 border-emerald-500/20 opacity-75'
                    : isActive
                      ? 'bg-amber-500/10 border-amber-400/50'
                      : 'bg-slate-900/70 border-slate-800/90'
                }`}
              >
                <div className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700/70">
                  {isEn
                    ? `Lv.${formatLocalizedNumber(step.minLevel, language)}`
                    : `س${formatLocalizedNumber(step.minLevel, language)}`}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-slate-100 truncate">
                    {getStepTitle(step)}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {getStepInstruction(step)}
                  </div>
                  <div className="text-[10px] text-amber-300/80 mt-0.5">
                    {formatLocalizedNumber(step.progressCurrent, language)}/
                    {formatLocalizedNumber(step.progressTarget, language)} · +
                    {formatLocalizedNumber(step.rewardGold, language)}{' '}
                    {isEn ? 'Gold' : 'طلا'} · +
                    {formatLocalizedNumber(step.rewardDiamonds, language)}{' '}
                    {isEn ? 'Gems' : 'الماس'}
                  </div>
                </div>

                {renderPrimaryCta(step, true)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default LevelGuidanceBanner;
