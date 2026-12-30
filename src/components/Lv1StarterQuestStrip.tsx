import React from 'react';
import { ArrowLeft, CheckCircle2, Sparkles, X } from 'lucide-react';
import type { PlayerGuidanceState } from '../utils/playerGuidanceEngine';
import type { OracleActionTarget, OracleRecommendation } from '../utils/aiOracleGuideEngine';
import { toPersianDigits } from '../utils/mainHouseProgressionEngine';

export interface Lv1StarterQuestStripProps {
  readonly questState: PlayerGuidanceState;
  readonly onAction: (action: PlayerGuidanceState['targetAction']) => void;
  readonly onDismiss: () => void;
  readonly oraclePrimary?: OracleRecommendation | null;
  readonly criticalCyclesCount?: number;
  readonly onOpenOracleModal?: () => void;
  readonly onExecuteOracleAction?: (target: OracleActionTarget) => void;
  readonly onReopenStrip?: () => void;
}

/**
 * Compact, single-row turquoise-gold capsule bar for player guidance + AI Oracle quick launch.
 * Designed for 360px-430px RTL viewports with >=44px touch targets, zero heavy blur,
 * and zero English text.
 */
export const Lv1StarterQuestStrip: React.FC<Lv1StarterQuestStripProps> = React.memo(
  ({
    questState,
    onAction,
    onDismiss,
    oraclePrimary = null,
    criticalCyclesCount = 0,
    onOpenOracleModal,
    onExecuteOracleAction,
    onReopenStrip,
  }) => {
    // Collapsed / completed compact corner chip so the player can always reopen Oracle or restore strip
    if (!questState.visible) {
      if (!onOpenOracleModal && !onReopenStrip) return null;
      return (
        <div
          dir="rtl"
          className="pointer-events-auto w-fit mt-1 ms-1 flex items-center gap-1"
        >
          <button
            type="button"
            data-testid="oracle-capsule-reopen-chip"
            onClick={() => {
              if (onOpenOracleModal) {
                onOpenOracleModal();
              } else {
                onReopenStrip?.();
              }
            }}
            aria-label="گشودن دستیار هوشمند معمار"
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-full border border-teal-400/60 bg-[#061329]/95 hover:bg-[#0b1f3f] text-teal-100 shadow-[0_6px_16px_rgba(2,6,23,0.7)] inline-flex items-center gap-1.5 text-[11px] font-extrabold cursor-pointer active:scale-95 transition"
          >
            <span className="relative inline-flex w-6 h-6 items-center justify-center rounded-full bg-gradient-to-br from-teal-400/30 to-amber-400/30 border border-amber-300/60 text-amber-200 shrink-0">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {criticalCyclesCount > 0 && (
                <span className="absolute -top-0.5 -end-0.5 w-2 h-2 rounded-full bg-rose-500 border border-[#061329]" />
              )}
            </span>
            <span className="whitespace-nowrap">دستیار حکیم</span>
          </button>
        </div>
      );
    }

    const useOracleOverride =
      Boolean(oraclePrimary) &&
      (oraclePrimary?.id === 'urgent_active_crisis' || criticalCyclesCount > 0);

    const displayTitleFa = useOracleOverride && oraclePrimary
      ? oraclePrimary.titleFa
      : questState.titleFa;
    const displayCtaLabelFa = useOracleOverride && oraclePrimary
      ? oraclePrimary.ctaLabelFa
      : questState.ctaLabelFa;

    const isUpgradeStep =
      !useOracleOverride &&
      (questState.targetAction === 'open_town_hall' ||
        questState.stepId === 'lv1_upgrade_lv2');

    const handleTriggerCta = () => {
      if (useOracleOverride && oraclePrimary && onExecuteOracleAction) {
        onExecuteOracleAction(oraclePrimary.actionTarget);
        return;
      }
      onAction(questState.targetAction);
    };

    return (
      <div
        dir="rtl"
        role="region"
        aria-label="دستیار هوشمند و راهنمای مرحله‌ای معمار"
        data-testid="lv1-starter-quest-strip"
        className="pointer-events-auto w-full max-w-[min(96vw,480px)] mx-auto mt-1 rounded-full border border-teal-400/60 bg-gradient-to-l from-[#07152c] via-[#0a1c3a] to-[#08172e] px-1.5 sm:px-2 py-0.5 shadow-[0_8px_20px_rgba(2,6,23,0.75)] flex items-center justify-between gap-1.5"
      >
        {/* Glowing Oracle Sage Trigger + Non-truncated Step Title */}
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            data-testid="oracle-capsule-open-btn"
            onClick={() => onOpenOracleModal?.()}
            aria-label="گشودن دستیار هوشمند معمار"
            title="دستیار هوشمند معمار"
            className="relative min-w-[44px] min-h-[44px] w-11 h-11 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
          >
            <span className="w-8 h-8 rounded-full bg-gradient-to-br from-teal-400/30 via-cyan-400/20 to-amber-400/35 border border-amber-300/70 text-amber-200 inline-flex items-center justify-center shadow-[0_0_12px_rgba(45,212,191,0.35)]">
              <Sparkles className="w-4 h-4 text-teal-200" aria-hidden="true" />
            </span>
            {criticalCyclesCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 end-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 border border-[#07152c]"
              />
            )}
          </button>

          <span className="inline-flex items-center justify-center min-w-[28px] h-6 px-1.5 rounded-full bg-teal-500/20 border border-amber-400/45 text-[10px] font-black text-amber-200 tabular-nums shrink-0 whitespace-nowrap">
            {toPersianDigits(questState.currentStepNumber)}/{toPersianDigits(questState.totalSteps)}
          </span>

          <button
            type="button"
            onClick={() => onOpenOracleModal?.()}
            className="min-w-0 text-right cursor-pointer"
          >
            <span className="block text-[11px] sm:text-xs font-extrabold text-teal-50 leading-tight whitespace-nowrap">
              {displayTitleFa}
            </span>
          </button>
        </div>

        {/* Direct Action CTA + Compact Collapse */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="oracle-capsule-cta-btn"
            onClick={handleTriggerCta}
            className="min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-full bg-gradient-to-l from-amber-400 to-teal-300 hover:from-amber-300 hover:to-teal-200 text-slate-950 text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition whitespace-nowrap shadow-sm"
          >
            {isUpgradeStep ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{displayCtaLabelFa}</span>
          </button>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="جمع‌کردن نوار دستیار معمار"
            className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-full border border-teal-400/30 bg-[#0b1a33] hover:bg-slate-800 text-slate-300 inline-flex items-center justify-center cursor-pointer active:scale-95 transition shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  },
);

Lv1StarterQuestStrip.displayName = 'Lv1StarterQuestStrip';

export default Lv1StarterQuestStrip;
