import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  BarChart3,
  Maximize2,
  ScrollText,
  TrendingDown,
  TrendingUp,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { SeedSkin } from '../types/game';

export interface EvolutionSnapshot {
  turn: number;
  year: number;
  label: string;
  population: number;
  energy: number;
  power: number;
  wisdom: number;
}

interface PopulationMiniChartProps {
  snapshots: EvolutionSnapshot[];
  currentPopulation: number;
  populationLabel: string;
  onOpenEvolutionModal: () => void;
}

interface MiniTooltipPayloadItem {
  value?: number;
  payload?: EvolutionSnapshot;
}

const MiniPopulationTooltip: React.FC<{
  active?: boolean;
  payload?: MiniTooltipPayloadItem[];
  populationLabel: string;
}> = ({ active, payload, populationLabel }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  const value = payload[0]?.value ?? item?.population ?? 0;

  return (
    <div
      dir="rtl"
      className="rounded-lg bg-[#0b1120]/95 border border-emerald-400/50 px-2.5 py-1.5 text-[11px] shadow-xl text-right"
    >
      <div className="font-bold text-slate-300 tabular-nums">
        سال {(item?.year ?? 1).toLocaleString('fa-IR')} · نوبت{' '}
        {(item?.turn ?? 1).toLocaleString('fa-IR')}
      </div>
      <div className="font-extrabold text-emerald-300 tabular-nums">
        {populationLabel}: {Math.round(value).toLocaleString('fa-IR')}
      </div>
    </div>
  );
};

export const PopulationMiniChart: React.FC<PopulationMiniChartProps> = ({
  snapshots,
  currentPopulation,
  populationLabel,
  onOpenEvolutionModal,
}) => {
  const recentTen = useMemo(() => {
    const sliced = snapshots.slice(-10);
    if (sliced.length === 0) {
      return [
        {
          turn: 1,
          year: 1,
          label: 'سال ۱',
          population: currentPopulation,
          energy: 0,
          power: 0,
          wisdom: 0,
        },
      ];
    }
    return sliced;
  }, [snapshots, currentPopulation]);

  const firstVal = recentTen[0]?.population ?? currentPopulation;
  const lastVal = recentTen[recentTen.length - 1]?.population ?? currentPopulation;
  const delta = lastVal - firstVal;
  const isPositive = delta >= 0;

  return (
    <div
      dir="rtl"
      className="w-44 sm:w-52 rounded-xl backdrop-blur-md bg-slate-900/80 border border-white/15 shadow-lg overflow-hidden text-right"
    >
      <button
        type="button"
        onClick={onOpenEvolutionModal}
        aria-label="باز کردن پنجره تاریخچه تکامل"
        title="مشاهده نمودار کامل تاریخچه تکامل"
        className="w-full px-2.5 pt-2 pb-1 flex items-center justify-between gap-1.5 hover:bg-white/5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Users className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
          <span className="text-[10.5px] font-extrabold text-slate-200 truncate">
            رشد جمعیت (۱۰ نوبت)
          </span>
        </div>
        <Maximize2 className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
      </button>

      <div className="px-2.5 pb-1 flex items-baseline justify-between gap-2 tabular-nums">
        <span className="text-xs sm:text-sm font-black text-white">
          {Math.round(currentPopulation).toLocaleString('fa-IR')}
        </span>
        <span
          className={`inline-flex items-center gap-0.5 text-[10px] font-extrabold ${
            isPositive ? 'text-emerald-300' : 'text-rose-300'
          }`}
        >
          {isPositive ? (
            <TrendingUp className="w-3 h-3 shrink-0" aria-hidden="true" />
          ) : (
            <TrendingDown className="w-3 h-3 shrink-0" aria-hidden="true" />
          )}
          <span dir="ltr">
            {delta > 0 ? `+${delta.toLocaleString('fa-IR')}` : delta.toLocaleString('fa-IR')}
          </span>
        </span>
      </div>

      <div
        className="h-14 w-full px-1.5 pb-1.5 cursor-pointer"
        onClick={onOpenEvolutionModal}
        role="img"
        aria-label={`نمودار خطی رشد ${populationLabel} در ۱۰ نوبت اخیر`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={recentTen} margin={{ top: 4, right: 6, left: 6, bottom: 2 }}>
            <Tooltip
              content={<MiniPopulationTooltip populationLabel={populationLabel} />}
              cursor={{ stroke: 'rgba(52, 211, 153, 0.35)', strokeWidth: 1 }}
            />
            <Line
              type="monotone"
              dataKey="population"
              stroke="#34d399"
              strokeWidth={2}
              dot={{ r: 2, fill: '#34d399', strokeWidth: 0 }}
              activeDot={{ r: 4, fill: '#fef08a', stroke: '#05030a', strokeWidth: 1.5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

interface EvolutionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  planetName: string;
  planetYear: number;
  seedSkin: SeedSkin;
  snapshots: EvolutionSnapshot[];
  currentPopulation: number;
  currentEnergy: number;
  onOpenChronicle?: () => void;
}

interface FullTooltipPayloadItem {
  dataKey?: string;
  name?: string;
  value?: number;
  color?: string;
  payload?: EvolutionSnapshot;
}

const EvolutionChartTooltip: React.FC<{
  active?: boolean;
  payload?: FullTooltipPayloadItem[];
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;

  return (
    <div
      dir="rtl"
      className="rounded-xl bg-[#090d1a]/95 border border-white/15 px-3 py-2 text-xs shadow-2xl space-y-1 text-right"
    >
      <div className="font-extrabold text-amber-200 border-b border-white/10 pb-1 tabular-nums">
        سال {(row?.year ?? 1).toLocaleString('fa-IR')} · نوبت{' '}
        {(row?.turn ?? 1).toLocaleString('fa-IR')}
      </div>
      {payload.map((entry) => (
        <div
          key={String(entry.dataKey)}
          className="flex items-center justify-between gap-4 tabular-nums"
        >
          <span className="text-slate-300 font-semibold">{entry.name}</span>
          <span className="font-black" style={{ color: entry.color || '#ffffff' }}>
            {Math.round(entry.value ?? 0).toLocaleString('fa-IR')}
          </span>
        </div>
      ))}
    </div>
  );
};

export const EvolutionHistoryModal: React.FC<EvolutionHistoryModalProps> = ({
  isOpen,
  onClose,
  planetName,
  planetYear,
  seedSkin,
  snapshots,
  currentPopulation,
  currentEnergy,
  onOpenChronicle,
}) => {
  const [chartType, setChartType] = useState<'area' | 'line'>('area');
  const [seriesFilter, setSeriesFilter] = useState<'both' | 'population' | 'energy'>('both');

  const chartData = useMemo(() => {
    if (snapshots.length > 0) return snapshots;
    return [
      {
        turn: 1,
        year: planetYear,
        label: `سال ${planetYear.toLocaleString('fa-IR')}`,
        population: currentPopulation,
        energy: currentEnergy,
        power: 0,
        wisdom: 0,
      },
    ];
  }, [snapshots, planetYear, currentPopulation, currentEnergy]);

  const stats = useMemo(() => {
    const first = chartData[0];
    const last = chartData[chartData.length - 1];
    const maxPop = chartData.reduce((acc, item) => Math.max(acc, item.population), 0);
    const maxEnergy = chartData.reduce((acc, item) => Math.max(acc, item.energy), 0);
    return {
      popDelta: (last?.population ?? currentPopulation) - (first?.population ?? currentPopulation),
      energyDelta: (last?.energy ?? currentEnergy) - (first?.energy ?? currentEnergy),
      maxPop,
      maxEnergy,
      totalPoints: chartData.length,
    };
  }, [chartData, currentPopulation, currentEnergy]);

  const energyName = seedSkin.variables.energy.name;
  const populationName = seedSkin.variables.population.name;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="evolution-history-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="evolution-history-title"
          onClick={onClose}
        >
          <motion.div
            key="evolution-history-panel"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            dir="rtl"
            className="w-[94%] max-w-3xl max-h-[85dvh] overflow-y-auto overscroll-contain rounded-2xl bg-[#0b1120] border border-cyan-400/35 shadow-2xl text-right"
            onClick={(e) => e.stopPropagation()}
          >
        <div className="sticky top-0 z-30 px-3.5 sm:px-5 py-3 sm:py-3.5 bg-[#10182d]/95 backdrop-blur-md border-b border-white/10 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-cyan-950/80 border border-cyan-400/45 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5 text-cyan-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold text-cyan-300 tabular-nums truncate">
                {planetName} · سال {planetYear.toLocaleString('fa-IR')} ·{' '}
                {stats.totalPoints.toLocaleString('fa-IR')} نقطه ثبت‌شده
              </div>
              <h2
                id="evolution-history-title"
                className="text-sm sm:text-lg font-extrabold text-white truncate"
              >
                تاریخچه تکامل 📊
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenChronicle && (
              <button
                type="button"
                onClick={onOpenChronicle}
                className="min-h-[38px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-amber-200 border border-amber-400/35 text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
              >
                <ScrollText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>سالنامه وقایع</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن تاریخچه تکامل"
              className="relative z-50 w-10 h-10 min-h-9 min-w-9 inline-flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 text-slate-200 border border-white/15 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-5">
          {/* خلاصه شاخص‌های کلیدی رشد تمدن */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-white/10 pb-4 tabular-nums">
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                <Users className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>{populationName} فعلی</span>
              </div>
              <div className="text-base sm:text-lg font-black text-emerald-300">
                {Math.round(currentPopulation).toLocaleString('fa-IR')}
              </div>
              <div
                className={`text-[11px] font-bold ${
                  stats.popDelta >= 0 ? 'text-emerald-400/90' : 'text-rose-400/90'
                }`}
              >
                تغییر کل:{' '}
                <span dir="ltr">
                  {stats.popDelta > 0
                    ? `+${stats.popDelta.toLocaleString('fa-IR')}`
                    : stats.popDelta.toLocaleString('fa-IR')}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                <Zap className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>{energyName} فعلی</span>
              </div>
              <div className="text-base sm:text-lg font-black text-amber-300">
                {Math.round(currentEnergy).toLocaleString('fa-IR')}
              </div>
              <div
                className={`text-[11px] font-bold ${
                  stats.energyDelta >= 0 ? 'text-amber-300/90' : 'text-rose-400/90'
                }`}
              >
                تغییر کل:{' '}
                <span dir="ltr">
                  {stats.energyDelta > 0
                    ? `+${stats.energyDelta.toLocaleString('fa-IR')}`
                    : stats.energyDelta.toLocaleString('fa-IR')}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-slate-400">
                اوج {populationName}
              </div>
              <div className="text-base sm:text-lg font-black text-white">
                {Math.round(stats.maxPop).toLocaleString('fa-IR')}
              </div>
              <div className="text-[11px] text-slate-400">بالاترین رکورد ثبت‌شده</div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-slate-400">
                اوج {energyName}
              </div>
              <div className="text-base sm:text-lg font-black text-white">
                {Math.round(stats.maxEnergy).toLocaleString('fa-IR')}
              </div>
              <div className="text-[11px] text-slate-400">بالاترین ذخیره انرژی</div>
            </div>
          </div>

          {/* کنترل‌های انتخاب منبع و نوع نمودار */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-white/10">
              {(
                [
                  { id: 'both', label: 'انرژی و جمعیت' },
                  { id: 'population', label: `فقط ${populationName}` },
                  { id: 'energy', label: `فقط ${energyName}` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSeriesFilter(opt.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    seriesFilter === opt.id
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-white/10">
              <button
                type="button"
                onClick={() => setChartType('area')}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  chartType === 'area'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                نمودار سطحی
              </button>
              <button
                type="button"
                onClick={() => setChartType('line')}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  chartType === 'line'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                نمودار خطی
              </button>
            </div>
          </div>

          {/* نمودار اصلی تغییرات منابع سیاره در طول سال‌های بازی */}
          <div className="rounded-xl bg-[#070b16] border border-white/10 p-3 sm:p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-extrabold text-slate-100">
                <Activity className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                <span>روند تغییرات {energyName} و {populationName} در طول سال‌های سپری‌شده</span>
              </div>
              {chartData.length < 2 && (
                <span className="text-[11px] text-amber-300/90">
                  با گذر سال‌ها یا کشیدن کارت‌ها، منحنی به‌صورت زنده کامل می‌شود.
                </span>
              )}
            </div>

            <div className="h-64 sm:h-72 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                {chartType === 'area' ? (
                  <AreaChart data={chartData} margin={{ top: 10, right: 14, left: 0, bottom: 4 }}>
                    <defs>
                      <linearGradient id="evolutionEnergyFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="evolutionPopFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#34d399" stopOpacity={0.48} />
                        <stop offset="95%" stopColor="#34d399" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.14)" />
                    <XAxis
                      dataKey="label"
                      stroke="#94a3b8"
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      minTickGap={18}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      width={46}
                    />
                    <Tooltip content={<EvolutionChartTooltip />} />
                    <Legend
                      wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                    />
                    {(seriesFilter === 'both' || seriesFilter === 'energy') && (
                      <Area
                        type="monotone"
                        dataKey="energy"
                        name={energyName}
                        stroke="#f59e0b"
                        strokeWidth={2.2}
                        fill="url(#evolutionEnergyFill)"
                        dot={{ r: 2.5, fill: '#fbbf24' }}
                        activeDot={{ r: 5 }}
                      />
                    )}
                    {(seriesFilter === 'both' || seriesFilter === 'population') && (
                      <Area
                        type="monotone"
                        dataKey="population"
                        name={populationName}
                        stroke="#34d399"
                        strokeWidth={2.2}
                        fill="url(#evolutionPopFill)"
                        dot={{ r: 2.5, fill: '#34d399' }}
                        activeDot={{ r: 5 }}
                      />
                    )}
                  </AreaChart>
                ) : (
                  <LineChart data={chartData} margin={{ top: 10, right: 14, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.14)" />
                    <XAxis
                      dataKey="label"
                      stroke="#94a3b8"
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      minTickGap={18}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      width={46}
                    />
                    <Tooltip content={<EvolutionChartTooltip />} />
                    <Legend
                      wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                    />
                    {(seriesFilter === 'both' || seriesFilter === 'energy') && (
                      <Line
                        type="monotone"
                        dataKey="energy"
                        name={energyName}
                        stroke="#f59e0b"
                        strokeWidth={2.4}
                        dot={{ r: 3, fill: '#fbbf24' }}
                        activeDot={{ r: 5 }}
                      />
                    )}
                    {(seriesFilter === 'both' || seriesFilter === 'population') && (
                      <Line
                        type="monotone"
                        dataKey="population"
                        name={populationName}
                        stroke="#34d399"
                        strokeWidth={2.4}
                        dot={{ r: 3, fill: '#34d399' }}
                        activeDot={{ r: 5 }}
                      />
                    )}
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
