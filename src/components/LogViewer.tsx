import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  Flame,
  Hammer,
  Orbit,
  ScrollText,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
} from 'lucide-react';
import type {
  ActivityLogEntry,
  ActivityLogKind,
  HistoryCategory,
  HistoryEntry,
  PlanetResources,
  ResourceKey,
  SeedSkin,
} from '../types/game';

interface LogViewerProps {
  logs: ActivityLogEntry[];
  history?: HistoryEntry[];
  seedSkin: SeedSkin;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  className?: string;
}

type UnifiedLogKind = ActivityLogKind | HistoryCategory;

interface UnifiedLogItem {
  id: string;
  kind: UnifiedLogKind;
  title: string;
  detail?: string;
  year: number;
  createdAt: string;
  xpDelta?: number;
  goldDelta?: number;
  diamondDelta?: number;
  resourceDeltas?: Partial<PlanetResources>;
}

const RESOURCE_KEYS: readonly ResourceKey[] = ['energy', 'population', 'power', 'wisdom'];

const LOG_KIND_META: Record<
  UnifiedLogKind,
  { label: string; borderClass: string; textClass: string }
> = {
  card: {
    label: 'کارت رویداد',
    borderClass: 'border-violet-500/40',
    textClass: 'text-violet-300',
  },
  resource: {
    label: 'تغییر منابع',
    borderClass: 'border-sky-500/35',
    textClass: 'text-sky-300',
  },
  build: {
    label: 'ساخت‌وساز',
    borderClass: 'border-emerald-500/40',
    textClass: 'text-emerald-300',
  },
  battle: {
    label: 'نبرد',
    borderClass: 'border-rose-500/40',
    textClass: 'text-rose-300',
  },
  quest: {
    label: 'کوئست روزانه',
    borderClass: 'border-amber-400/45',
    textClass: 'text-amber-300',
  },
  level_up: {
    label: 'ارتقای سطح',
    borderClass: 'border-yellow-400/50',
    textClass: 'text-yellow-300',
  },
  hero_birth: {
    label: 'تولد قهرمان',
    borderClass: 'border-amber-400/55',
    textClass: 'text-amber-200',
  },
  hero_death: {
    label: 'مرگ قهرمان',
    borderClass: 'border-purple-400/45',
    textClass: 'text-purple-300',
  },
  colonization: {
    label: 'استعمار',
    borderClass: 'border-cyan-400/45',
    textClass: 'text-cyan-300',
  },
  crisis: {
    label: 'بحران',
    borderClass: 'border-rose-500/55',
    textClass: 'text-rose-300',
  },
  famine: {
    label: 'قحطی',
    borderClass: 'border-orange-500/50',
    textClass: 'text-orange-300',
  },
};

function renderKindIcon(kind: UnifiedLogKind) {
  switch (kind) {
    case 'card':
      return <Sparkles className="w-3.5 h-3.5 text-violet-300 shrink-0" aria-hidden="true" />;
    case 'resource':
      return <Activity className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />;
    case 'build':
      return <Hammer className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />;
    case 'battle':
      return <Swords className="w-3.5 h-3.5 text-rose-300 shrink-0" aria-hidden="true" />;
    case 'quest':
      return <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />;
    case 'level_up':
      return <Award className="w-3.5 h-3.5 text-yellow-300 shrink-0" aria-hidden="true" />;
    case 'hero_birth':
      return <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />;
    case 'hero_death':
      return <Skull className="w-3.5 h-3.5 text-purple-300 shrink-0" aria-hidden="true" />;
    case 'colonization':
      return <Orbit className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />;
    case 'crisis':
      return <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />;
    case 'famine':
      return <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" aria-hidden="true" />;
  }
}

function formatSignedNumber(value: number): string {
  const rounded = Math.round(value);
  return `${rounded > 0 ? '+' : ''}${rounded.toLocaleString('fa-IR')}`;
}

export const LogViewer: React.FC<LogViewerProps> = ({
  logs,
  history = [],
  seedSkin,
  collapsible = false,
  defaultExpanded = true,
  className = '',
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(collapsible ? defaultExpanded : true);

  const recentLogs = useMemo<UnifiedLogItem[]>(() => {
    const merged: UnifiedLogItem[] = [];
    const seenIds = new Set<string>();

    for (const entry of logs) {
      if (!entry?.id || seenIds.has(entry.id)) continue;
      seenIds.add(entry.id);
      merged.push({
        id: entry.id,
        kind: entry.kind,
        title: entry.title,
        detail: entry.detail,
        year: entry.year,
        createdAt: entry.createdAt,
        xpDelta: entry.xpDelta,
        goldDelta: entry.goldDelta,
        diamondDelta: entry.diamondDelta,
        resourceDeltas: entry.resourceDeltas,
      });
    }

    for (const h of history) {
      if (!h?.id || seenIds.has(h.id)) continue;
      if (h.category === 'hero_birth' || h.category === 'hero_death' || h.category === 'famine') {
        seenIds.add(h.id);
        merged.push({
          id: h.id,
          kind: h.category,
          title: h.title,
          detail: h.message,
          year: h.year,
          createdAt: h.createdAt,
        });
      }
    }

    merged.sort((a, b) => {
      const timeDiff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      if (Number.isFinite(timeDiff) && timeDiff !== 0) return timeDiff;
      return b.year - a.year;
    });

    return merged.slice(0, 20);
  }, [logs, history]);

  const latestEntry = recentLogs[0] ?? null;
  const open = collapsible ? isExpanded : true;

  return (
    <section
      dir="rtl"
      aria-label="گزارش رویدادها و تغییرات منابع"
      className={`rounded-xl backdrop-blur-md bg-[#0b1120]/90 border border-white/15 shadow-2xl overflow-hidden text-right ${className}`}
    >
      {collapsible ? (
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={open}
          className="w-full min-h-[42px] px-3 py-2 bg-[#111a30]/95 hover:bg-[#16223d] flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          <div className="flex items-center gap-2 min-w-0">
            <ScrollText className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0 text-right">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-200 whitespace-nowrap">
                <span>گزارش رویدادها</span>
                <span className="text-[10.5px] font-semibold text-slate-400 tabular-nums">
                  ({recentLogs.length.toLocaleString('fa-IR')} / ۲۰)
                </span>
              </div>
              {!open && latestEntry && (
                <div className="text-[10.5px] text-slate-300/90 truncate max-w-[13rem] sm:max-w-[14.5rem]">
                  {latestEntry.title}
                </div>
              )}
            </div>
          </div>

          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-300 shrink-0">
            <span>{open ? 'بستن' : 'مشاهده'}</span>
            {open ? (
              <ChevronDown className="w-4 h-4 text-amber-300" aria-hidden="true" />
            ) : (
              <ChevronUp className="w-4 h-4 text-amber-300" aria-hidden="true" />
            )}
          </span>
        </button>
      ) : (
        <div className="px-4 py-3 bg-[#121a35]/90 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ScrollText className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <h2 className="text-xs sm:text-sm font-extrabold text-amber-200 truncate">
              گزارش آخرین رویدادها (۲۰ مورد اخیر)
            </h2>
          </div>

          <span className="text-[11px] font-bold text-slate-400 tabular-nums shrink-0">
            {recentLogs.length.toLocaleString('fa-IR')} / ۲۰
          </span>
        </div>
      )}

      {open && (
        <div className="p-2.5 sm:p-3 border-t border-white/10">
          {recentLogs.length === 0 ? (
            <div className="p-3.5 rounded-lg bg-[#070b16]/85 border border-white/10 text-center text-xs text-slate-300/80 leading-relaxed">
              هنوز رویدادی ثبت نشده است؛ تغییرات منابع، نتایج کارت‌ها و تولد یا درگذشت قهرمانان به‌صورت زنده اینجا ثبت می‌شوند.
            </div>
          ) : (
            <ul className="space-y-1.5 max-h-56 sm:max-h-60 overflow-y-auto pr-0.5">
              {recentLogs.map((entry) => {
                const meta = LOG_KIND_META[entry.kind] ?? LOG_KIND_META.resource;
                const resDeltas = entry.resourceDeltas ?? {};
                const hasResourceDelta = RESOURCE_KEYS.some(
                  (key) => typeof resDeltas[key] === 'number' && resDeltas[key] !== 0,
                );

                return (
                  <li
                    key={entry.id}
                    className={`animate-log-fade-in p-2.5 rounded-lg bg-[#080d1a]/95 border ${meta.borderClass} flex flex-col gap-1`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {renderKindIcon(entry.kind)}
                        <span className="text-xs font-extrabold text-white truncate">
                          {entry.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 text-[10px] tabular-nums">
                        <span className={`font-bold ${meta.textClass}`}>{meta.label}</span>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="font-semibold text-slate-400">
                          سال {entry.year.toLocaleString('fa-IR')}
                        </span>
                      </div>
                    </div>

                    {entry.detail && (
                      <p className="text-[11px] text-slate-300/85 leading-relaxed line-clamp-2">
                        {entry.detail}
                      </p>
                    )}

                    {(hasResourceDelta ||
                      (entry.xpDelta ?? 0) !== 0 ||
                      (entry.goldDelta ?? 0) !== 0 ||
                      (entry.diamondDelta ?? 0) !== 0) && (
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pt-0.5 text-[10.5px] font-bold tabular-nums">
                        {(entry.xpDelta ?? 0) !== 0 && (
                          <span className="text-violet-300">
                            {formatSignedNumber(entry.xpDelta ?? 0)} XP
                          </span>
                        )}
                        {(entry.goldDelta ?? 0) !== 0 && (
                          <span
                            className={
                              (entry.goldDelta ?? 0) > 0 ? 'text-amber-300' : 'text-rose-300'
                            }
                          >
                            {formatSignedNumber(entry.goldDelta ?? 0)} طلا
                          </span>
                        )}
                        {(entry.diamondDelta ?? 0) !== 0 && (
                          <span
                            className={
                              (entry.diamondDelta ?? 0) > 0 ? 'text-cyan-300' : 'text-rose-300'
                            }
                          >
                            {formatSignedNumber(entry.diamondDelta ?? 0)} الماس
                          </span>
                        )}

                        {RESOURCE_KEYS.map((key) => {
                          const delta = resDeltas[key];
                          if (typeof delta !== 'number' || delta === 0) return null;
                          const isPositive = delta > 0;
                          return (
                            <span
                              key={key}
                              className={isPositive ? 'text-emerald-300' : 'text-rose-300'}
                            >
                              {formatSignedNumber(delta)} {seedSkin.variables[key].name}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};
