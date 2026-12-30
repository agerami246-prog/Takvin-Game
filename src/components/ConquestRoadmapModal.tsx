import React, { useMemo } from 'react';
import { Check, Compass, Flame, Globe, Lock, Sparkles, Swords, Trophy } from 'lucide-react';
import { ResponsiveModalShell } from './ResponsiveModalShell';
import {
  computeWorldScopeCounter,
  evaluateConquestRoadmap,
  type ConquestMilestoneItem,
  type MilestoneStatus,
  type ProgressionSnapshotInput,
} from '../utils/progressionRoadmapEngine';

export interface ConquestRoadmapModalProps {
  isOpen: boolean;
  onClose: () => void;
  input: ProgressionSnapshotInput;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

function formatFaNumber(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return String(safe).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

function getStatusBadgeMeta(status: MilestoneStatus): {
  labelFa: string;
  badgeClass: string;
  cardClass: string;
  barClass: string;
  nodeClass: string;
} {
  switch (status) {
    case 'completed':
      return {
        labelFa: 'تکمیل‌شده ✓',
        badgeClass:
          'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45',
        cardClass:
          'border-emerald-400/35 bg-emerald-950/25',
        barClass: 'bg-gradient-to-l from-emerald-400 to-teal-300',
        nodeClass:
          'bg-emerald-500 text-slate-950 border-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.45)]',
      };
    case 'in_progress':
      return {
        labelFa: 'در حال انجام',
        badgeClass:
          'bg-amber-500/20 text-amber-200 border border-amber-400/50',
        cardClass:
          'border-amber-400/45 bg-amber-950/20 shadow-[0_0_18px_rgba(245,158,11,0.12)]',
        barClass: 'bg-gradient-to-l from-amber-400 to-yellow-300',
        nodeClass:
          'bg-amber-400 text-slate-950 border-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.5)]',
      };
    case 'locked':
    default:
      return {
        labelFa: 'قفل‌شده 🔒',
        badgeClass:
          'bg-slate-800/90 text-slate-400 border border-slate-700/80',
        cardClass:
          'border-white/10 bg-slate-900/65 opacity-85',
        barClass: 'bg-slate-600',
        nodeClass:
          'bg-slate-800 text-slate-400 border-slate-600',
      };
  }
}

interface ScopeMetricBarProps {
  icon: React.ReactNode;
  labelFa: string;
  current: number;
  target: number;
  accentBarClass: string;
}

const ScopeMetricBar: React.FC<ScopeMetricBarProps> = ({
  icon,
  labelFa,
  current,
  target,
  accentBarClass,
}) => {
  const safeTarget = target > 0 ? target : 1;
  const pct = Math.min(100, Math.max(0, Math.round((current / safeTarget) * 100)));

  return (
    <div className="rounded-xl border border-white/10 bg-slate-950/75 px-3 py-2.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-bold text-slate-200 min-w-0 truncate">
          {icon}
          <span className="truncate">{labelFa}</span>
        </span>
        <span className="font-extrabold text-amber-200 tabular-nums shrink-0">
          {formatFaNumber(current)} / {formatFaNumber(target)}
        </span>
      </div>
      <div
        className="h-2 w-full rounded-full bg-slate-800/90 overflow-hidden"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={labelFa}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${accentBarClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

interface MilestoneRowProps {
  milestone: ConquestMilestoneItem;
  isNextUnlock: boolean;
  isLast: boolean;
}

const MilestoneRow: React.FC<MilestoneRowProps> = ({
  milestone,
  isNextUnlock,
  isLast,
}) => {
  const meta = getStatusBadgeMeta(milestone.status);

  return (
    <li className="relative flex items-stretch gap-3">
      {/* Vertical RTL timeline rail */}
      <div className="flex flex-col items-center shrink-0 pt-1">
        <div
          className={`w-8 h-8 rounded-xl border flex items-center justify-center text-xs font-black shrink-0 ${meta.nodeClass}`}
          aria-hidden="true"
        >
          {milestone.status === 'completed' ? (
            <Check className="w-4 h-4 stroke-[2.75]" />
          ) : milestone.status === 'locked' ? (
            <Lock className="w-3.5 h-3.5" />
          ) : (
            formatFaNumber(milestone.order)
          )}
        </div>
        {!isLast && (
          <div
            aria-hidden="true"
            className={`w-0.5 flex-1 my-1.5 rounded-full min-h-[24px] ${
              milestone.status === 'completed'
                ? 'bg-emerald-400/55'
                : 'bg-white/12'
            }`}
          />
        )}
      </div>

      {/* Milestone detail card */}
      <div
        className={`flex-1 min-w-0 mb-3 rounded-2xl border p-3.5 transition-colors ${meta.cardClass} ${
          isNextUnlock ? 'ring-1 ring-amber-400/70' : ''
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-extrabold text-slate-50 leading-snug">
                {milestone.titleFa}
              </h4>
              {isNextUnlock && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/20 border border-amber-300/50 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200">
                  <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                  هدف فعلی
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300/90 mt-1 leading-relaxed">
              {milestone.subtitleFa}
            </p>
          </div>

          <span
            className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-extrabold whitespace-nowrap ${meta.badgeClass}`}
          >
            {meta.labelFa}
          </span>
        </div>

        {/* Progress Bar */}
        <div className="mt-3 flex items-center gap-2.5">
          <div
            className="flex-1 h-2 rounded-full bg-slate-800/95 overflow-hidden"
            role="progressbar"
            aria-valuenow={milestone.progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={milestone.titleFa}
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${meta.barClass}`}
              style={{ width: `${milestone.progressPercent}%` }}
            />
          </div>
          <span className="text-[11px] font-extrabold text-slate-200 tabular-nums shrink-0 min-w-[36px] text-left">
            {formatFaNumber(milestone.progressPercent)}٪
          </span>
        </div>

        {/* Persian Unlock Requirement */}
        <p className="mt-2 text-[11px] text-slate-300 leading-relaxed">
          <span className="font-bold text-slate-400">شرط مرحله: </span>
          {milestone.requirementFa}
        </p>
      </div>
    </li>
  );
};

export const ConquestRoadmapModal: React.FC<ConquestRoadmapModalProps> = ({
  isOpen,
  onClose,
  input,
}) => {
  const roadmap = useMemo(() => evaluateConquestRoadmap(input), [input]);
  const worldScope = useMemo(() => computeWorldScopeCounter(input), [input]);

  return (
    <ResponsiveModalShell
      isOpen={isOpen}
      onClose={onClose}
      dir="rtl"
      size="lg"
      zIndex={65}
      backStackId="conquest-roadmap-modal"
      titleFa="مسیر فتح و پیشرفت جهان"
      subtitleFa={`${formatFaNumber(roadmap.completedCount)} از ${formatFaNumber(roadmap.totalCount)} مرحله تکمیل‌شده · ${formatFaNumber(roadmap.overallPercent)}٪ پیشرفت کل`}
      closeLabelFa="بستن مسیر فتح"
      headerIcon={
        <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/45 flex items-center justify-center text-amber-300">
          <Compass className="w-5 h-5" aria-hidden="true" />
        </div>
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-slate-300 truncate">
            {worldScope.summaryFa}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[96px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
          >
            ادامه فرمانروایی
          </button>
        </div>
      }
    >
      <div className="p-3.5 sm:p-5 space-y-4">
        {/* 1. شمارشگر وسعت جهان (10x World Scope Counter) */}
        <section
          aria-label="شمارشگر وسعت جهان"
          className="rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-cyan-950/40 p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-extrabold text-cyan-100">
                شمارشگر وسعت جهان
              </h3>
            </div>
            <span className="rounded-lg bg-cyan-500/20 border border-cyan-400/45 px-2.5 py-1 text-xs font-extrabold text-cyan-100 tabular-nums">
              {worldScope.summaryFa}
            </span>
          </div>

          <div
            className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden"
            role="progressbar"
            aria-valuenow={worldScope.overallScopePercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="درصد کل وسعت فتح‌شده جهان"
          >
            <div
              className="h-full rounded-full bg-gradient-to-l from-cyan-400 via-sky-400 to-amber-300 transition-all duration-300"
              style={{ width: `${worldScope.overallScopePercent}%` }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <ScopeMetricBar
              icon={<Flame className="w-3.5 h-3.5 text-rose-300 shrink-0" aria-hidden="true" />}
              labelFa="سیاه‌چال‌های پاکسازی‌شده"
              current={worldScope.dungeonsCleared}
              target={worldScope.dungeonTargetScale}
              accentBarClass="bg-gradient-to-l from-rose-400 to-orange-300"
            />
            <ScopeMetricBar
              icon={<Swords className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />}
              labelFa="شهرهای فتح‌شده"
              current={worldScope.citiesConquered}
              target={worldScope.cityTargetScale}
              accentBarClass="bg-gradient-to-l from-amber-400 to-yellow-300"
            />
            <ScopeMetricBar
              icon={<Globe className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />}
              labelFa="سیارات گشوده‌شده"
              current={worldScope.planetsUnlocked}
              target={worldScope.planetTargetScale}
              accentBarClass="bg-gradient-to-l from-sky-400 to-cyan-300"
            />
          </div>
        </section>

        {/* 2. قدم بعدی در مسیر فتح (Highlighted Next-Unlock Banner) */}
        <section
          aria-label="قدم بعدی در مسیر فتح"
          className={`rounded-2xl border p-3.5 sm:p-4 ${
            roadmap.nextUnlock
              ? 'border-amber-400/50 bg-gradient-to-l from-amber-500/18 via-amber-950/35 to-slate-900/95'
              : 'border-emerald-400/50 bg-gradient-to-l from-emerald-500/20 via-emerald-950/35 to-slate-900/95'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                roadmap.nextUnlock
                  ? 'bg-amber-400/20 border-amber-300/50 text-amber-200'
                  : 'bg-emerald-400/20 border-emerald-300/50 text-emerald-200'
              }`}
            >
              {roadmap.nextUnlock ? (
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Trophy className="w-5 h-5" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-amber-300">
                  قدم بعدی در مسیر فتح
                </span>
                {roadmap.nextUnlock && (
                  <span className="text-[11px] font-extrabold text-amber-100 tabular-nums">
                    مرحله {formatFaNumber(roadmap.nextUnlock.order)} از{' '}
                    {formatFaNumber(roadmap.totalCount)} ·{' '}
                    {formatFaNumber(roadmap.nextUnlock.progressPercent)}٪
                  </span>
                )}
              </div>

              {roadmap.nextUnlock ? (
                <>
                  <h3 className="text-sm sm:text-base font-black text-white leading-snug">
                    {roadmap.nextUnlock.titleFa}
                  </h3>
                  <p className="text-xs text-amber-100/90 leading-relaxed">
                    {roadmap.nextUnlock.requirementFa}
                  </p>
                </>
              ) : (
                <>
                  <h3 className="text-sm sm:text-base font-black text-emerald-100 leading-snug">
                    تمامی مراحل مسیر فتح تکمیل شد!
                  </h3>
                  <p className="text-xs text-emerald-200/90 leading-relaxed">
                    فرمانروایی شما به اوج اسطوره‌ای کهکشان رسیده است.
                  </p>
                </>
              )}
            </div>
          </div>
        </section>

        {/* 3. مسیر عمودی فتح (Vertical RTL Conquest Path — all 7 milestones) */}
        <section aria-label="فهرست مراحل مسیر فتح" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-200">
              مراحل هفت‌گانه مسیر فتح
            </h3>
            <span className="text-[11px] font-bold text-slate-400 tabular-nums">
              {formatFaNumber(roadmap.completedCount)} / {formatFaNumber(roadmap.totalCount)} تکمیل‌شده
            </span>
          </div>

          <ol className="list-none m-0 p-0">
            {roadmap.milestones.map((milestone, index) => (
              <MilestoneRow
                key={milestone.id}
                milestone={milestone}
                isNextUnlock={roadmap.nextUnlock?.id === milestone.id}
                isLast={index === roadmap.milestones.length - 1}
              />
            ))}
          </ol>
        </section>
      </div>
    </ResponsiveModalShell>
  );
};

export default ConquestRoadmapModal;
