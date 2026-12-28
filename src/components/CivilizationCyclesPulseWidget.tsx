import React from 'react';
import {
  Activity,
  BookOpen,
  Coins,
  Flame,
  Shield,
  Sparkles,
  Wheat,
} from 'lucide-react';
import {
  type CivilizationCycleHealth,
  type CivilizationCycleId,
  type CivilizationCyclesSnapshot,
} from '../utils/civilizationCyclesEngine';
import { toPersianDigits } from '../utils/mainHouseProgressionEngine';

export interface CivilizationCyclesPulseWidgetProps {
  readonly snapshot: CivilizationCyclesSnapshot;
  readonly compact?: boolean;
}

const HEALTH_STYLE_MAP: Readonly<
  Record<
    CivilizationCycleHealth,
    { barClass: string; badgeClass: string; labelFa: string; rowClass: string }
  >
> = Object.freeze({
  healthy: {
    barClass: 'bg-emerald-400',
    badgeClass: 'text-emerald-200 border-emerald-400/40 bg-emerald-500/15',
    labelFa: 'پایدار',
    rowClass: 'border-emerald-500/25 bg-emerald-950/15',
  },
  warning: {
    barClass: 'bg-amber-400',
    badgeClass: 'text-amber-200 border-amber-400/40 bg-amber-500/15',
    labelFa: 'نیازمند توجه',
    rowClass: 'border-amber-500/25 bg-amber-950/15',
  },
  critical: {
    barClass: 'bg-rose-500',
    badgeClass: 'text-rose-200 border-rose-400/45 bg-rose-500/15',
    labelFa: 'بحرانی',
    rowClass: 'border-rose-500/35 bg-rose-950/20',
  },
  locked: {
    barClass: 'bg-slate-700',
    badgeClass: 'text-slate-400 border-slate-700 bg-slate-900/70',
    labelFa: 'قفل',
    rowClass: 'border-slate-800/80 bg-slate-950/40 opacity-75',
  },
});

function renderCycleIcon(id: CivilizationCycleId): React.ReactNode {
  switch (id) {
    case 'food':
      return <Wheat className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />;
    case 'economy':
      return <Coins className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />;
    case 'weapons':
      return <Shield className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />;
    case 'knowledge':
      return <BookOpen className="w-3.5 h-3.5 text-violet-300 shrink-0" aria-hidden="true" />;
    case 'faith':
      return <Sparkles className="w-3.5 h-3.5 text-fuchsia-300 shrink-0" aria-hidden="true" />;
    case 'crisis':
      return <Flame className="w-3.5 h-3.5 text-rose-300 shrink-0" aria-hidden="true" />;
  }
}

export const CivilizationCyclesPulseWidget: React.FC<CivilizationCyclesPulseWidgetProps> =
  React.memo(({ snapshot, compact = false }) => {
    const safeUnlocked = Number.isFinite(snapshot?.unlockedCount) ? snapshot.unlockedCount : 1;

    return (
      <section
        dir="rtl"
        aria-label="نبض ۶ چرخه تمدن"
        data-testid="civilization-cycles-pulse-widget"
        className={`rounded-2xl border border-slate-700/80 bg-slate-950/85 ${
          compact ? 'p-2.5 space-y-2' : 'p-3 sm:p-3.5 space-y-2.5'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Activity className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            <h3 className="text-xs font-extrabold text-slate-100 truncate">
              نبض ۶ چرخه تمدن
            </h3>
          </div>
          <span className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-300 tabular-nums shrink-0">
            {toPersianDigits(safeUnlocked)} از ۶ فعال
          </span>
        </div>

        <ul className={compact ? 'space-y-1.5' : 'space-y-2'}>
          {snapshot.cycles.map((cycle) => {
            const style = HEALTH_STYLE_MAP[cycle.health] ?? HEALTH_STYLE_MAP.locked;
            const widthPct = cycle.unlocked
              ? Math.max(4, Math.min(100, Math.round(cycle.scorePct)))
              : 0;
            const statusText = cycle.unlocked
              ? `${toPersianDigits(Math.round(cycle.scorePct))}٪`
              : `سطح ${toPersianDigits(cycle.unlockLevel)}`;

            return (
              <li
                key={cycle.id}
                className={`rounded-xl border px-2.5 py-2 space-y-1 ${style.rowClass}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {renderCycleIcon(cycle.id)}
                    <span className="text-[11px] font-extrabold text-slate-100 truncate">
                      {cycle.labelFa}
                    </span>
                  </div>
                  <span
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold tabular-nums shrink-0 ${style.badgeClass}`}
                  >
                    {cycle.unlocked ? `${style.labelFa} · ${statusText}` : statusText}
                  </span>
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${style.barClass}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>

                <p className="text-[10px] leading-snug text-slate-300 truncate">
                  {cycle.noteFa}
                </p>
                {cycle.unlocked &&
                  (cycle.health === 'warning' || cycle.health === 'critical') &&
                  cycle.remedyFa && (
                    <p
                      data-testid={`cycle-remedy-${cycle.id}`}
                      className={`text-[10px] font-bold leading-snug ${
                        cycle.health === 'critical' ? 'text-rose-200' : 'text-amber-200'
                      }`}
                    >
                      راه‌حل: {cycle.remedyFa}
                    </p>
                  )}
              </li>
            );
          })}
        </ul>
      </section>
    );
  });

CivilizationCyclesPulseWidget.displayName = 'CivilizationCyclesPulseWidget';

export default CivilizationCyclesPulseWidget;
