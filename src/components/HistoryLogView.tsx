import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Crown,
  Flame,
  Orbit,
  ScrollText,
  ShieldAlert,
  Skull,
  Sparkles,
} from 'lucide-react';
import type { HistoryCategory, HistoryEntry } from '../types/game';

interface HistoryLogViewProps {
  planetName: string;
  planetYear: number;
  history: HistoryEntry[];
  onClose: () => void;
}

type HistoryFilter = 'all' | 'heroes' | 'colonies' | 'crises';

const CATEGORY_META: Record<
  HistoryCategory,
  { label: string; borderClass: string; badgeClass: string }
> = {
  hero_birth: {
    label: 'تولد قهرمان',
    borderClass: 'border-amber-400/70',
    badgeClass: 'bg-amber-950/75 text-amber-200 border-amber-400/60',
  },
  hero_death: {
    label: 'درگذشت قهرمان',
    borderClass: 'border-purple-400/50',
    badgeClass: 'bg-purple-950/75 text-purple-200 border-purple-400/50',
  },
  colonization: {
    label: 'استعمار فضایی',
    borderClass: 'border-sky-400/70',
    badgeClass: 'bg-sky-950/75 text-sky-200 border-sky-400/60',
  },
  crisis: {
    label: 'بحران بزرگ',
    borderClass: 'border-rose-500/80',
    badgeClass: 'bg-rose-950/80 text-rose-200 border-rose-500/70',
  },
  famine: {
    label: 'قحطی و کمبود منابع',
    borderClass: 'border-orange-500/70',
    badgeClass: 'bg-orange-950/75 text-orange-200 border-orange-500/60',
  },
};

function renderCategoryIcon(category: HistoryCategory, isMajor: boolean) {
  switch (category) {
    case 'hero_birth':
      return isMajor ? (
        <Crown className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
      ) : (
        <Sparkles className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
      );
    case 'hero_death':
      return <Skull className="w-4 h-4 text-purple-300 shrink-0" aria-hidden="true" />;
    case 'colonization':
      return <Orbit className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />;
    case 'crisis':
      return <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />;
    case 'famine':
      return <Flame className="w-4 h-4 text-orange-400 shrink-0" aria-hidden="true" />;
  }
}

export const HistoryLogView: React.FC<HistoryLogViewProps> = ({
  planetName,
  planetYear,
  history,
  onClose,
}) => {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [oldestFirst, setOldestFirst] = useState(true);

  const filteredEntries = useMemo(() => {
    const base = history.filter((entry) => {
      if (filter === 'all') return true;
      if (filter === 'heroes') {
        return entry.category === 'hero_birth' || entry.category === 'hero_death';
      }
      if (filter === 'colonies') {
        return entry.category === 'colonization';
      }
      return entry.category === 'crisis' || entry.category === 'famine';
    });

    const ordered = [...base].sort((a, b) => {
      if (a.year !== b.year) {
        return oldestFirst ? a.year - b.year : b.year - a.year;
      }
      return oldestFirst
        ? a.createdAt.localeCompare(b.createdAt)
        : b.createdAt.localeCompare(a.createdAt);
    });

    return ordered;
  }, [history, filter, oldestFirst]);

  return (
    <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 pb-28 space-y-5">
      <section
        aria-label="تاریخچه امپراتوری"
        className="rounded-2xl bg-[#0e061b] border-[3px] border-[#05030a] ring-2 ring-amber-400/55 shadow-[8px_8px_0px_#05030a] overflow-hidden"
        style={{
          backgroundImage:
            'radial-gradient(rgba(251, 191, 36, 0.08) 1px, transparent 1px), linear-gradient(165deg, #1b0a36 0%, #090312 100%)',
          backgroundSize: '10px 10px, 100% 100%',
        }}
      >
        <div className="px-4 sm:px-6 py-4 bg-[#1a0b33] border-b-2 border-amber-400/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#090312] border-2 border-amber-400/70 flex items-center justify-center shrink-0">
              <ScrollText className="w-5 h-5 text-amber-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-amber-300 tabular-nums">
                سالنامه رسمی امپراتوری {planetName} · سال {planetYear}
              </div>
              <h1 className="text-lg sm:text-xl font-extrabold text-white truncate">
                تاریخچه و وقایع مهم تمدن
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setOldestFirst((prev) => !prev)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-amber-200 bg-[#090312] hover:bg-[#1f0c3d] border-2 border-purple-500/60 rounded-lg transition-colors whitespace-nowrap"
            >
              <ArrowDownUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{oldestFirst ? 'ترتیب: سال ۱ تا اکنون' : 'ترتیب: جدیدترین'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3.5 py-2 text-xs font-extrabold text-[#05030a] bg-amber-400 hover:bg-amber-300 border-2 border-[#05030a] rounded-lg shadow-[3px_3px_0px_#05030a] transition-colors whitespace-nowrap"
            >
              بازگشت به سیاره
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `همه وقایع (${history.length})` },
                { id: 'heroes', label: 'تولد و مرگ قهرمانان' },
                { id: 'colonies', label: 'استعمار سیارات' },
                { id: 'crises', label: 'بحران‌ها و قحطی' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-extrabold rounded-lg border-2 transition-all whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-amber-400 text-[#05030a] border-[#05030a] shadow-[3px_3px_0px_#05030a]'
                    : 'bg-[#120724] text-purple-200 border-purple-500/40 hover:border-amber-400/60'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredEntries.length === 0 ? (
            <div className="p-8 text-center rounded-xl bg-[#090312]/80 border-2 border-purple-500/35 space-y-2">
              <p className="text-sm font-bold text-purple-100">
                هنوز رویداد مهمی در این بخش ثبت نشده است.
              </p>
              <p className="text-xs text-purple-300/75 leading-relaxed max-w-md mx-auto">
                تولد و مرگ قهرمانان افسانه‌ای، فتح مستعمرات جدید در منظومه، قحطی‌ها و بحران‌های بزرگ امپراتوری به‌ترتیب زمانی در این سالنامه جاودانه می‌شوند.
              </p>
            </div>
          ) : (
            <ol className="relative space-y-3 border-r-2 border-amber-400/35 pr-4 sm:pr-5">
              {filteredEntries.map((entry) => {
                const meta = CATEGORY_META[entry.category];
                return (
                  <li
                    key={entry.id}
                    className={`relative p-3.5 sm:p-4 rounded-xl bg-[#120724]/95 border-2 ${meta.borderClass} shadow-[4px_4px_0px_#05030a] space-y-1.5`}
                  >
                    <span
                      aria-hidden="true"
                      className="absolute -right-[23px] sm:-right-[27px] top-5 w-3 h-3 rounded-full bg-amber-400 border-2 border-[#05030a]"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {renderCategoryIcon(entry.category, entry.isMajor)}
                        <h2 className="text-sm font-extrabold text-white truncate">
                          {entry.title}
                        </h2>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold rounded border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="px-2 py-0.5 text-[11px] font-extrabold rounded bg-[#05030a] text-amber-300 border border-amber-400/50">
                          سال {entry.year}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-purple-100/90 leading-relaxed">
                      {entry.message}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>
    </main>
  );
};
