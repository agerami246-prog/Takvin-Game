import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Check, Hammer, Briefcase, X } from 'lucide-react';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import { translateProposalForPlayerFa } from '../utils/takvinAi/takvinAiNarrativeDictionary';
import {
  isHitlProposalAction,
  resolveArchitectProposalEconomyEffect,
  type ArchitectProposalDecision,
} from '../utils/takvinAi/takvinWorldAdapter';
import type { AiActionProposal } from '../utils/takvinAi/types';

export interface ArchitectProposalToastProps {
  readonly proposal: AiActionProposal | null;
  readonly unlockLayer: number;
  readonly saveId: string;
  readonly realmId: string;
  readonly queuedCount?: number;
  readonly playerGold?: number;
  readonly playerEnergy?: number;
  readonly prefersReducedMotion?: boolean;
  readonly onDecision: (
    proposal: AiActionProposal,
    decision: ArchitectProposalDecision,
  ) => void;
  readonly onDismiss: () => void;
}

const stopEvent = (event: React.SyntheticEvent<HTMLElement>): void => {
  event.stopPropagation();
};

/**
 * کارت پیشنهاد معمار (گیت تأیید انسانی / HITL) برای اکشن‌های
 * `PROPOSE_EMERGENT_BUILDING` و `PROPOSE_REACTIVE_JOB`.
 * - تنها از سطح `unlockLayer >= 2` به بالا و حداکثر ۱ پیشنهاد فعال در صف نمایش داده می‌شود.
 * - کاملاً راست‌به‌چپ (`dir="rtl"`)، موبایل‌محور (`360px–430px` بدون اسکرول افقی)،
 *   با اهداف لمسی حداقل `44px × 44px` و بدون هیچ عبارت انگلیسی یا فنی.
 * - اثر مکانیکی و هزینه نگهداری واقعی را از `resolveArchitectProposalEconomyEffect` نمایش می‌دهد.
 */
export const ArchitectProposalToast: React.FC<ArchitectProposalToastProps> = ({
  proposal,
  unlockLayer,
  saveId,
  realmId,
  queuedCount = 0,
  playerGold,
  playerEnergy,
  prefersReducedMotion = false,
  onDecision,
  onDismiss,
}) => {
  const isEligible =
    Number.isFinite(unlockLayer) &&
    unlockLayer >= 2 &&
    isHitlProposalAction(proposal);

  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const onDecisionRef = useRef(onDecision);
  onDecisionRef.current = onDecision;

  const activeProposalKey = proposal
    ? `${proposal.action}_${proposal.cityProposalId ?? proposal.timestampMs}`
    : '';
  const decisionLockedKeyRef = useRef<string>('');
  useEffect(() => {
    if (decisionLockedKeyRef.current !== activeProposalKey) {
      decisionLockedKeyRef.current = '';
    }
  }, [activeProposalKey]);

  useHardwareBackDismiss(isEligible, () => onDismissRef.current(), {
    id: 'architect-proposal-toast',
    priority: 92,
    labelFa: 'کارت پیشنهاد معمار شهر',
  });

  useEffect(() => {
    if (!isEligible || typeof window === 'undefined') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onDismissRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEligible]);

  const cardText = useMemo(
    () => (proposal && isEligible ? translateProposalForPlayerFa(proposal) : null),
    [proposal, isEligible],
  );

  const econEffect = useMemo(
    () => (proposal && isEligible ? resolveArchitectProposalEconomyEffect(proposal) : null),
    [proposal, isEligible],
  );

  const handleApprove = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      if (!proposal || !isEligible) return;
      if (decisionLockedKeyRef.current === activeProposalKey && activeProposalKey) return;
      decisionLockedKeyRef.current = activeProposalKey;
      onDecisionRef.current(proposal, 'approved');
    },
    [proposal, isEligible, activeProposalKey],
  );

  const handleReject = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      if (!proposal || !isEligible) return;
      if (decisionLockedKeyRef.current === activeProposalKey && activeProposalKey) return;
      decisionLockedKeyRef.current = activeProposalKey;
      onDecisionRef.current(proposal, 'rejected');
    },
    [proposal, isEligible, activeProposalKey],
  );

  const handleDismiss = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onDismissRef.current();
  }, []);

  if (!isEligible || !proposal || !cardText || !econEffect) {
    return null;
  }

  const canAffordGold =
    typeof playerGold !== 'number' || !Number.isFinite(playerGold)
      ? true
      : playerGold >= econEffect.goldCost;
  const canAffordEnergy =
    typeof playerEnergy !== 'number' || !Number.isFinite(playerEnergy)
      ? true
      : playerEnergy >= econEffect.energyCost;
  const canAfford = canAffordGold && canAffordEnergy;

  const isBuilding = proposal.action === 'PROPOSE_EMERGENT_BUILDING';
  const remainingCount = Math.max(0, Math.floor(queuedCount) - 1);
  const motionClass = prefersReducedMotion
    ? ''
    : 'transition-transform duration-200 ease-out';

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-live="polite"
      aria-label={cardText.titleFa}
      data-save-scope={`${saveId}:${realmId}`}
      data-proposal-action={proposal.action}
      onClick={stopEvent}
      onPointerDown={stopEvent}
      onTouchStart={stopEvent}
      onWheel={stopEvent}
      className="pointer-events-none fixed inset-x-0 bottom-[max(5.5rem,calc(env(safe-area-inset-bottom,0px)+5rem))] z-[75] flex justify-center px-3 overflow-x-hidden"
    >
      <section
        className={`pointer-events-auto w-full max-w-[min(calc(100vw-1.5rem),406px)] rounded-2xl border border-amber-300/45 bg-slate-950/95 p-3.5 text-slate-100 shadow-2xl ${motionClass}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/35 bg-amber-500/15 text-amber-200">
              {isBuilding ? (
                <Hammer className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Briefcase className="h-4 w-4" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-amber-300">
                  {cardText.kindLabelFa}
                </span>
                {remainingCount > 0 && (
                  <span className="rounded-md bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-bold text-teal-200">
                    {remainingCount.toLocaleString('fa-IR')} مورد در صف
                  </span>
                )}
              </div>
              <h3 className="truncate text-sm font-extrabold text-amber-50">
                {cardText.titleFa}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="بستن کارت پیشنهاد"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-amber-300"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 line-clamp-3 text-xs leading-6 text-slate-200">
          {cardText.bodyFa}
        </p>

        {Array.isArray(proposal.goapStepLabelsFa) && proposal.goapStepLabelsFa.length > 0 && (
          <p className="mt-1.5 rounded-lg border border-teal-400/25 bg-teal-500/10 px-2.5 py-1 text-[11px] leading-5 text-teal-100">
            {proposal.goapStepLabelsFa.join(' ← ')}
          </p>
        )}

        <div className="mt-2.5 grid grid-cols-1 gap-1.5 rounded-xl border border-white/10 bg-slate-900/75 p-2.5 text-[11px]">
          <div className="flex items-start justify-between gap-2">
            <span className="shrink-0 font-bold text-emerald-300">مزیت:</span>
            <span className="text-left leading-5 text-emerald-100">
              {econEffect.summaryBenefitFa}
            </span>
          </div>
          <div className="flex items-start justify-between gap-2">
            <span className="shrink-0 font-bold text-amber-300">هزینه:</span>
            <span className="text-left leading-5 text-amber-100">
              {econEffect.summaryCostFa}
            </span>
          </div>
          {!canAfford && (
            <p className="pt-0.5 text-[11px] font-bold text-rose-300">
              {!canAffordGold
                ? 'سکه طلای خزانه برای اجرای این طرح کافی نیست.'
                : 'انرژی کنونی سیاره برای راه‌اندازی این طرح کافی نیست.'}
            </p>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!canAfford}
            onClick={handleApprove}
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold focus:outline-none focus:ring-2 focus:ring-emerald-300 ${
              canAfford
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'cursor-not-allowed bg-slate-700/70 text-slate-400'
            }`}
          >
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>تأیید و اجرا</span>
          </button>

          <button
            type="button"
            onClick={handleReject}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 text-xs font-extrabold text-rose-100 hover:bg-rose-500/25 focus:outline-none focus:ring-2 focus:ring-rose-300"
          >
            <X className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>رد طرح</span>
          </button>
        </div>
      </section>
    </div>
  );
};

export default ArchitectProposalToast;
