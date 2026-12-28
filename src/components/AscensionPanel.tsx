import React from 'react';
import { Crown, Sparkles, CheckCircle2, Rocket, ShieldAlert } from 'lucide-react';
import {
  AscensionPathId,
  AscensionState,
  EmpireMetricsSnapshot,
  calculateEmpireGloryScore,
  evaluateAscensionPaths,
} from '../utils/ascensionEngine';

export interface AscensionPanelProps {
  metrics: EmpireMetricsSnapshot;
  ascensionState: AscensionState;
  onTriggerAscension: (pathId: AscensionPathId) => void;
}

export const AscensionPanel: React.FC<AscensionPanelProps> = ({
  metrics,
  ascensionState,
  onTriggerAscension,
}) => {
  const paths = evaluateAscensionPaths(metrics);
  const { score, rankTitleFa } = calculateEmpireGloryScore(metrics);
  const chosenPath = paths.find((p) => p.id === ascensionState.chosenPathId);

  return (
    <div dir="rtl" className="space-y-3 text-right text-slate-100">
      {/* کارت شکوه امپراتوری (Empire Glory Card) */}
      <div className="rounded-xl border border-amber-500/30 bg-gradient-to-br from-slate-900/90 via-amber-950/25 to-slate-900/90 p-3.5 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-amber-300/80">کارت شکوه امپراتوری</div>
              <div className="text-base font-bold text-amber-200">{rankTitleFa}</div>
            </div>
          </div>

          <div className="rounded-lg border border-amber-400/30 bg-slate-950/60 px-3 py-1.5 text-left">
            <div className="text-[11px] text-slate-400">امتیاز شکوه کل</div>
            <div className="font-mono text-lg font-extrabold text-amber-300">
              {score.toLocaleString('fa-IR')}
            </div>
          </div>
        </div>

        {ascensionState.ascended && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-400/40 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>
                تمدن شما از مسیر{' '}
                <strong className="text-emerald-100">
                  {chosenPath?.nameFa ?? ascensionState.chosenPathId}
                </strong>{' '}
                به عصر جاودانگی صعود کرده است!
              </span>
            </div>
            {ascensionState.ascendedYear !== null && (
              <span className="shrink-0 rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[11px] text-emerald-200">
                سال {ascensionState.ascendedYear}
              </span>
            )}
          </div>
        )}
      </div>

      {/* کارت‌های مسیرهای صعود (4 Ascension Paths) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {paths.map((path) => {
          const isChosen = ascensionState.ascended && ascensionState.chosenPathId === path.id;

          return (
            <div
              key={path.id}
              className={`flex flex-col justify-between rounded-xl border p-3 transition-all ${
                isChosen
                  ? 'border-emerald-400/60 bg-emerald-950/25'
                  : path.ready
                  ? 'border-amber-400/50 bg-slate-900/90'
                  : 'border-slate-700/60 bg-slate-900/70'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h4 className="flex items-center gap-1.5 text-sm font-bold text-slate-100">
                    {path.ready ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-slate-400" />
                    )}
                    <span>{path.nameFa}</span>
                  </h4>
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-xs font-bold ${
                      path.ready
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {path.progressPercent}%
                  </span>
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  {path.descriptionFa}
                </p>

                <div className="mt-2 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-[11px] text-slate-300">
                  {path.requirementSummaryFa}
                </div>
              </div>

              <div className="mt-3">
                {/* Progress Bar */}
                <div className="mb-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all duration-300 ${
                      path.ready
                        ? 'bg-gradient-to-r from-amber-400 to-emerald-400'
                        : 'bg-gradient-to-r from-cyan-600 to-indigo-500'
                    }`}
                    style={{ width: `${path.progressPercent}%` }}
                  />
                </div>

                <button
                  type="button"
                  disabled={!path.ready}
                  onClick={() => onTriggerAscension(path.id)}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all ${
                    path.ready
                      ? 'bg-gradient-to-r from-amber-500 to-emerald-500 text-slate-950 hover:from-amber-400 hover:to-emerald-400 shadow-sm'
                      : 'cursor-not-allowed border border-slate-800 bg-slate-800/60 text-slate-500'
                  }`}
                >
                  <Rocket className="h-3.5 w-3.5" />
                  <span>{isChosen ? 'صعود مجدد در این مسیر' : 'آغاز صعود کیهانی'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default AscensionPanel;
