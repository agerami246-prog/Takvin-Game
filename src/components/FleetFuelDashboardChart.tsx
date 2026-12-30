import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Fuel,
  Maximize2,
  Rocket,
} from 'lucide-react';
import {
  LOW_FUEL_WARNING_THRESHOLD,
  type FleetEfficiencyPoint,
  type FleetStatus,
  type PlanetFuelStatusPoint,
} from '../utils/fleetEngine';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';
import { getHudText } from '../utils/hudLocalizationEngine';

export interface FleetFuelDashboardChartProps {
  fleetMetrics: FleetEfficiencyPoint[];
  planetaryFuel: PlanetFuelStatusPoint[];
  variant?: 'hud' | 'full';
  language?: AppLanguage;
  onOpenFleetPanel?: () => void;
  onExpandFullDashboard?: () => void;
}

const FLEET_STATUS_LABELS: Record<FleetStatus, { fa: string; en: string }> = {
  docked: { fa: 'در پایگاه', en: 'Docked' },
  in_transit: { fa: 'در مسیر', en: 'In Transit' },
  on_mission: { fa: 'در مأموریت', en: 'On Mission' },
  returning: { fa: 'در حال بازگشت', en: 'Returning' },
};

const PLANET_FUEL_STATUS_LABELS: Record<
  PlanetFuelStatusPoint['status'],
  { fa: string; en: string }
> = {
  optimal: { fa: 'پایدار', en: 'Optimal' },
  moderate: { fa: 'متوسط', en: 'Moderate' },
  critical: { fa: 'بحرانی (زیر ۳۰٪)', en: 'Critical (<30%)' },
};

const LOW_FUEL_THRESHOLD_PERCENT = Math.round(LOW_FUEL_WARNING_THRESHOLD * 100);

function formatNumberLoc(value: number, language: AppLanguage): string {
  if (!Number.isFinite(value)) return formatLocalizedNumber(0, language);
  return formatLocalizedNumber(Math.round(value), language);
}

function truncateLabel(text: string, maxLen = 10): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

interface FleetTooltipPayloadItem {
  payload?: FleetEfficiencyPoint;
}

const FleetEfficiencyTooltip: React.FC<{
  active?: boolean;
  payload?: FleetTooltipPayloadItem[];
  language?: AppLanguage;
}> = ({ active, payload, language = 'fa' }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const dir = getLanguageDirection(language);
  const statusEntry = FLEET_STATUS_LABELS[row.status];

  return (
    <div
      dir={dir}
      className="rounded-xl bg-[#090d1a]/96 border border-cyan-400/40 px-3 py-2 text-xs shadow-2xl space-y-1 text-start tabular-nums"
    >
      <div className="font-extrabold text-white border-b border-white/10 pb-1">
        {row.fleetName} · {pickLocalizedText(statusEntry.fa, statusEntry.en, language)}
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-300">
          {pickLocalizedText('بهره‌وری کل', 'Total Efficiency', language)}
        </span>
        <span className="font-black text-cyan-300">
          {formatNumberLoc(row.efficiencyScore, language)}%
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-300">
          {pickLocalizedText('سطح سوخت', 'Fuel Level', language)}
        </span>
        <span
          className={`font-black ${
            row.fuelPercent < LOW_FUEL_THRESHOLD_PERCENT
              ? 'text-rose-300'
              : 'text-amber-300'
          }`}
        >
          {formatNumberLoc(row.fuelPercent, language)}%
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-300">
          {pickLocalizedText('سلامت بدنه', 'Hull Integrity', language)}
        </span>
        <span className="font-bold text-emerald-300">
          {formatNumberLoc(row.hullIntegrityPercent, language)}%
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-[11px] text-slate-400 pt-0.5 border-t border-white/10">
        <span>
          {formatNumberLoc(row.shipCount, language)}{' '}
          {pickLocalizedText('سفینه', 'ships', language)}
        </span>
        <span>
          {pickLocalizedText('قدرت', 'Power', language)}{' '}
          {formatNumberLoc(row.combatPower, language)}
        </span>
      </div>
    </div>
  );
};

interface PlanetTooltipPayloadItem {
  payload?: PlanetFuelStatusPoint;
}

const PlanetaryFuelTooltip: React.FC<{
  active?: boolean;
  payload?: PlanetTooltipPayloadItem[];
  language?: AppLanguage;
}> = ({ active, payload, language = 'fa' }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const ratePrefix = row.netRate > 0 ? '+' : '';
  const dir = getLanguageDirection(language);
  const statusEntry = PLANET_FUEL_STATUS_LABELS[row.status];

  return (
    <div
      dir={dir}
      className="rounded-xl bg-[#090d1a]/96 border border-amber-400/40 px-3 py-2 text-xs shadow-2xl space-y-1 text-start tabular-nums"
    >
      <div className="font-extrabold text-white border-b border-white/10 pb-1">
        {row.planetName}{' '}
        {row.isHome ? pickLocalizedText('(سیاره مادر)', '(Home)', language) : ''}
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-300">
          {pickLocalizedText('ذخیره سوخت', 'Fuel Reserve', language)}
        </span>
        <span
          className={`font-black ${
            row.status === 'critical'
              ? 'text-rose-300'
              : row.status === 'moderate'
                ? 'text-amber-300'
                : 'text-emerald-300'
          }`}
        >
          {formatNumberLoc(row.fuelPercent, language)}%
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-300">
          {pickLocalizedText('مقدار فعلی', 'Current', language)}
        </span>
        <span className="font-bold text-slate-100" dir="ltr">
          {formatNumberLoc(row.currentFuel, language)} /{' '}
          {formatNumberLoc(row.maxFuel, language)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-[11px] text-slate-400 pt-0.5 border-t border-white/10">
        <span>
          {pickLocalizedText('وضعیت:', 'Status:', language)}{' '}
          {pickLocalizedText(statusEntry.fa, statusEntry.en, language)}
        </span>
        <span dir="ltr">
          {ratePrefix}
          {formatNumberLoc(row.netRate, language)}/
          {pickLocalizedText('سال', 'yr', language)}
        </span>
      </div>
    </div>
  );
};

function getPlanetBarColor(status: PlanetFuelStatusPoint['status']): string {
  if (status === 'critical') return '#f43f5e';
  if (status === 'moderate') return '#f59e0b';
  return '#10b981';
}

const FleetFuelDashboardChartComponent: React.FC<FleetFuelDashboardChartProps> = ({
  fleetMetrics,
  planetaryFuel,
  variant = 'hud',
  language = 'fa',
  onOpenFleetPanel,
  onExpandFullDashboard,
}) => {
  const activeLang: AppLanguage = language === 'en' ? 'en' : 'fa';
  const dir = getLanguageDirection(activeLang);
  const [activeTab, setActiveTab] = useState<'fleets' | 'planets'>(() =>
    fleetMetrics.length > 0 ? 'fleets' : 'planets',
  );
  const [isHudExpanded, setIsHudExpanded] = useState<boolean>(true);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);

  const summary = useMemo(() => {
    const avgFleetEfficiency =
      fleetMetrics.length > 0
        ? Math.round(
            fleetMetrics.reduce((acc, item) => acc + item.efficiencyScore, 0) /
              fleetMetrics.length,
          )
        : 0;
    const avgPlanetFuel =
      planetaryFuel.length > 0
        ? Math.round(
            planetaryFuel.reduce((acc, item) => acc + item.fuelPercent, 0) /
              planetaryFuel.length,
          )
        : 0;
    const lowFuelReturningCount = fleetMetrics.filter(
      (item) => item.isLowFuelReturning,
    ).length;
    const criticalPlanetsCount = planetaryFuel.filter(
      (item) => item.status === 'critical',
    ).length;

    return {
      avgFleetEfficiency,
      avgPlanetFuel,
      lowFuelReturningCount,
      criticalPlanetsCount,
      hasWarning: lowFuelReturningCount > 0 || criticalPlanetsCount > 0,
    };
  }, [fleetMetrics, planetaryFuel]);

  const fleetChartRows = useMemo(
    () =>
      fleetMetrics.map((item) => ({
        ...item,
        shortName: truncateLabel(item.fleetName, variant === 'full' ? 14 : 9),
      })),
    [fleetMetrics, variant],
  );

  const planetChartRows = useMemo(
    () =>
      planetaryFuel.map((item) => ({
        ...item,
        shortName: truncateLabel(item.planetName, variant === 'full' ? 14 : 9),
      })),
    [planetaryFuel, variant],
  );

  const renderFleetChart = (heightClass: string) => {
    if (fleetChartRows.length === 0) {
      return (
        <div
          className={`${heightClass} flex flex-col items-center justify-center text-center px-3 gap-2`}
        >
          <Rocket className="w-6 h-6 text-slate-500" aria-hidden="true" />
          <p className="text-[11px] text-slate-400 leading-relaxed">
            هنوز ناوگانی برای نمایش بهره‌وری تشکیل نشده است.
          </p>
          {onOpenFleetPanel && (
            <button
              type="button"
              onClick={onOpenFleetPanel}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/40 text-cyan-200 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              مدیریت ناوگان
            </button>
          )}
        </div>
      );
    }

    return (
      <div
        className={`${heightClass} w-full`}
        dir="ltr"
        role="img"
        aria-label="نمودار میله‌ای بهره‌وری و درصد سوخت ناوگان‌ها"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={fleetChartRows}
            margin={{ top: 8, right: 8, left: -18, bottom: 2 }}
            barGap={3}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="rgba(148, 163, 184, 0.14)"
              vertical={false}
            />
            <XAxis
              dataKey="shortName"
              stroke="#94a3b8"
              tick={{ fill: '#cbd5e1', fontSize: 10 }}
              interval={0}
            />
            <YAxis
              domain={[0, 100]}
              stroke="#94a3b8"
              tick={{ fill: '#94a3b8', fontSize: 10 }}
              ticks={[0, 30, 60, 100]}
              unit="%"
            />
            <Tooltip
              content={<FleetEfficiencyTooltip language={activeLang} />}
              cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
            />
            {variant === 'full' && (
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
            )}
            <ReferenceLine
              y={LOW_FUEL_THRESHOLD_PERCENT}
              stroke="#fb7185"
              strokeDasharray="4 4"
              strokeWidth={1.25}
            />
            <Bar
              dataKey="efficiencyScore"
              name={pickLocalizedText('بهره‌وری (٪)', 'Efficiency (%)', activeLang)}
              fill="#06b6d4"
              radius={[4, 4, 0, 0]}
              maxBarSize={variant === 'full' ? 28 : 18}
              isAnimationActive={false}
            />
            <Bar
              dataKey="fuelPercent"
              name={pickLocalizedText('سوخت ناوگان (٪)', 'Fleet Fuel (%)', activeLang)}
              fill="#f59e0b"
              radius={[4, 4, 0, 0]}
              maxBarSize={variant === 'full' ? 28 : 18}
              isAnimationActive={false}
            >
              {fleetChartRows.map((entry) => (
                <Cell
                  key={`fleet-fuel-cell-${entry.fleetId}`}
                  fill={
                    entry.fuelPercent < LOW_FUEL_THRESHOLD_PERCENT
                      ? '#f43f5e'
                      : '#f59e0b'
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  };

  const renderPlanetFuelChart = (heightClass: string) => {
    if (planetChartRows.length === 0) {
      return (
        <div
          className={`${heightClass} flex items-center justify-center text-center px-3`}
        >
          <p className="text-[11px] text-slate-400">
            {pickLocalizedText(
              'داده‌ای برای وضعیت سوخت سیارات ثبت نشده است.',
              'No planetary fuel data recorded yet.',
              activeLang,
            )}
          </p>
        </div>
      );
    }

    return (
      <div
        className={`${heightClass} w-full`}
        dir="ltr"
        role="img"
        aria-label={pickLocalizedText(
          'نمودار میله‌ای وضعیت سوخت و ذخیره انرژی سیارات',
          'Bar chart of planetary fuel and energy reserves',
          activeLang,
        )}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={planetChartRows}
            margin={{ top: 8, right: 8, left: -18, bottom: 2 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="rgba(148, 163, 184, 0.14)"
              vertical={false}
            />
            <XAxis
              dataKey="shortName"
              stroke="#94a3b8"
              tick={{ fill: '#cbd5e1', fontSize: 10 }}
              interval={0}
            />
            <YAxis
              domain={[0, 100]}
              stroke="#94a3b8"
              tick={{ fill: '#94a3b8', fontSize: 10 }}
              ticks={[0, 30, 60, 100]}
              unit="%"
            />
            <Tooltip
              content={<PlanetaryFuelTooltip language={activeLang} />}
              cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
            />
            {variant === 'full' && (
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
            )}
            <ReferenceLine
              y={LOW_FUEL_THRESHOLD_PERCENT}
              stroke="#fb7185"
              strokeDasharray="4 4"
              strokeWidth={1.25}
            />
            <Bar
              dataKey="fuelPercent"
              name={pickLocalizedText('ذخیره سوخت سیاره (٪)', 'Planet Fuel (%)', activeLang)}
              fill="#10b981"
              radius={[4, 4, 0, 0]}
              maxBarSize={variant === 'full' ? 36 : 24}
              isAnimationActive={false}
            >
              {planetChartRows.map((entry) => (
                <Cell
                  key={`planet-fuel-cell-${entry.planetId}`}
                  fill={getPlanetBarColor(entry.status)}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  };

  // Full analytics modal view (dual side-by-side charts)
  if (variant === 'full') {
    return (
      <section
        dir={dir}
        aria-label={pickLocalizedText(
          'تحلیل جامع بهره‌وری ناوگان و وضعیت سوخت سیارات',
          'Fleet Efficiency & Planetary Fuel Analytics',
          activeLang,
        )}
        className="p-4 sm:p-5 space-y-5 text-start"
      >
        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-white/10 pb-4 tabular-nums">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-400">
              {pickLocalizedText('میانگین بهره‌وری ناوگان', 'Avg Fleet Efficiency', activeLang)}
            </div>
            <div className="text-lg font-black text-cyan-300">
              {fleetMetrics.length > 0
                ? `${formatNumberLoc(summary.avgFleetEfficiency, activeLang)}%`
                : '—'}
            </div>
            <div className="text-[11px] text-slate-400">
              {formatNumberLoc(fleetMetrics.length, activeLang)}{' '}
              {pickLocalizedText('ناوگان فعال', 'active fleets', activeLang)}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-400">
              {pickLocalizedText('میانگین سوخت سیارات', 'Avg Planet Fuel', activeLang)}
            </div>
            <div
              className={`text-lg font-black ${
                summary.avgPlanetFuel < LOW_FUEL_THRESHOLD_PERCENT
                  ? 'text-rose-300'
                  : 'text-emerald-300'
              }`}
            >
              {formatNumberLoc(summary.avgPlanetFuel, activeLang)}%
            </div>
            <div className="text-[11px] text-slate-400">
              {formatNumberLoc(planetaryFuel.length, activeLang)}{' '}
              {pickLocalizedText('سیاره و مستعمره', 'planets & colonies', activeLang)}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-400">
              {pickLocalizedText('ناوگان کم‌سوخت در بازگشت', 'Low-Fuel Returning Fleets', activeLang)}
            </div>
            <div
              className={`text-lg font-black ${
                summary.lowFuelReturningCount > 0
                  ? 'text-rose-300'
                  : 'text-slate-200'
              }`}
            >
              {formatNumberLoc(summary.lowFuelReturningCount, activeLang)}
            </div>
            <div className="text-[11px] text-slate-400">
              {summary.lowFuelReturningCount > 0
                ? pickLocalizedText('نیاز به تصمیم سوخت‌گیری', 'Needs refueling decision', activeLang)
                : pickLocalizedText('وضعیت پایدار (بالای ۳۰٪)', 'Stable (>30%)', activeLang)}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-400">
              {pickLocalizedText('سیارات در وضعیت بحرانی', 'Critical Fuel Planets', activeLang)}
            </div>
            <div
              className={`text-lg font-black ${
                summary.criticalPlanetsCount > 0
                  ? 'text-rose-300'
                  : 'text-emerald-300'
              }`}
            >
              {formatNumberLoc(summary.criticalPlanetsCount, activeLang)}
            </div>
            <div className="text-[11px] text-slate-400">
              {pickLocalizedText('آستانه هشدار: زیر ۳۰٪', 'Warning threshold: <30%', activeLang)}
            </div>
          </div>
        </div>

        {/* Dual Side-by-Side Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl bg-[#070b16] border border-white/10 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-100">
                <Activity className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                <span>
                  {pickLocalizedText('بهره‌وری و سطح سوخت ناوگان‌ها', 'Fleet Efficiency & Fuel', activeLang)}
                </span>
              </div>
              {onOpenFleetPanel && (
                <button
                  type="button"
                  onClick={onOpenFleetPanel}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  {pickLocalizedText('پنل ناوگان', 'Fleet Panel', activeLang)}
                </button>
              )}
            </div>
            {renderFleetChart('h-60')}
            <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2 pt-1 border-t border-white/10">
              <span>
                {pickLocalizedText('خط چین قرمز: آستانه هشدار سوخت ۳۰٪', 'Dashed red line: 30% fuel alert', activeLang)}
              </span>
              <span className="tabular-nums">
                {pickLocalizedText('شاخص ترکیبی سوخت، بدنه، سرعت و مأموریت', 'Fuel, hull, speed & mission score', activeLang)}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[#070b16] border border-white/10 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-100">
                <Fuel className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                <span>
                  {pickLocalizedText('وضعیت ذخایر سوخت سیارات', 'Planetary Fuel Reserves', activeLang)}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {pickLocalizedText('مبنای انرژی سیاره‌ای', 'Planetary energy basis', activeLang)}
              </span>
            </div>
            {renderPlanetFuelChart('h-60')}
            <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2 pt-1 border-t border-white/10">
              <span>
                {pickLocalizedText('سبز: پایدار · زرد: متوسط · قرمز: بحرانی', 'Green: Optimal · Amber: Moderate · Red: Critical', activeLang)}
              </span>
              <span className="tabular-nums">
                {pickLocalizedText('آستانه بحرانی: ۳۰٪', 'Critical: 30%', activeLang)}
              </span>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Compact Game Dashboard HUD widget (non-blocking, desktop expanded, mobile toggleable)
  return (
    <aside
      dir={dir}
      aria-label={getHudText('efficiencyAndFuel', activeLang)}
      className="pointer-events-auto text-start"
    >
      {/* Mobile compact toggle button (keeps mobile HUD clean & under 15% height cap) */}
      <div className="md:hidden">
        <button
          type="button"
          onClick={() => setIsMobileDrawerOpen((prev) => !prev)}
          aria-expanded={isMobileDrawerOpen}
          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#070d1c]/92 border border-white/15 text-slate-100 text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          <BarChart3 className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
          <span>{getHudText('efficiencyAndFuel', activeLang)}</span>
          <span className="text-slate-400" aria-hidden="true">
            ·
          </span>
          <span
            className={
              summary.hasWarning ? 'text-rose-300' : 'text-emerald-300'
            }
          >
            {formatNumberLoc(summary.avgPlanetFuel, activeLang)}%
          </span>
          {isMobileDrawerOpen ? (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Main Telemetry Card (always mounted on md+, toggleable on mobile) */}
      <div
        className={`${
          isMobileDrawerOpen ? 'block mt-1.5' : 'hidden md:block'
        } w-[276px] sm:w-[304px] rounded-2xl bg-[#070d1c]/92 border border-white/15 shadow-2xl overflow-hidden`}
      >
        {/* Header Row */}
        <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsHudExpanded((prev) => !prev)}
            aria-expanded={isHudExpanded}
            className="flex items-center gap-1.5 min-w-0 text-start cursor-pointer hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 rounded"
          >
            <BarChart3 className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
            <span className="text-[11px] font-extrabold text-slate-100 truncate">
              {getHudText('efficiencyAndFuel', activeLang)}
            </span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {onExpandFullDashboard && (
              <button
                type="button"
                onClick={onExpandFullDashboard}
                aria-label={pickLocalizedText(
                  'باز کردن نمای کامل نمودار ناوگان و سوخت',
                  'Open full fleet & fuel dashboard',
                  activeLang,
                )}
                title={pickLocalizedText('نمای کامل نمودارها', 'Full Charts', activeLang)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-cyan-200 hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsHudExpanded((prev) => !prev)}
              aria-label={
                isHudExpanded
                  ? pickLocalizedText('جمع کردن نمودار', 'Collapse chart', activeLang)
                  : pickLocalizedText('باز کردن نمودار', 'Expand chart', activeLang)
              }
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              {isHudExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Unboxed Tabular Summary Metrics */}
        <div className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] border-b border-white/10 tabular-nums">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-slate-400">
              {pickLocalizedText('ناوگان:', 'Fleets:', activeLang)}
            </span>
            <strong className="text-cyan-300">
              {fleetMetrics.length > 0
                ? `${formatNumberLoc(summary.avgFleetEfficiency, activeLang)}%`
                : formatNumberLoc(0, activeLang)}
            </strong>
            <span className="text-white/20" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-400">
              {pickLocalizedText('سوخت:', 'Fuel:', activeLang)}
            </span>
            <strong
              className={
                summary.avgPlanetFuel < LOW_FUEL_THRESHOLD_PERCENT
                  ? 'text-rose-300'
                  : 'text-emerald-300'
              }
            >
              {formatNumberLoc(summary.avgPlanetFuel, activeLang)}%
            </strong>
          </div>

          {summary.hasWarning && (
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-rose-300 whitespace-nowrap shrink-0">
              <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{pickLocalizedText('هشدار', 'Alert', activeLang)}</span>
            </span>
          )}
        </div>

        {isHudExpanded && (
          <div className="p-2.5 space-y-2">
            {/* Interactive Segmented Control */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900/90 border border-white/10">
              <button
                type="button"
                onClick={() => setActiveTab('fleets')}
                className={`min-h-[32px] px-2 py-1 rounded-lg text-[11px] font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'fleets'
                    ? 'bg-cyan-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {pickLocalizedText('بهره‌وری ناوگان', 'Fleet Eff.', activeLang)} (
                {formatNumberLoc(fleetMetrics.length, activeLang)})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('planets')}
                className={`min-h-[32px] px-2 py-1 rounded-lg text-[11px] font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'planets'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {pickLocalizedText('سوخت سیارات', 'Planet Fuel', activeLang)} (
                {formatNumberLoc(planetaryFuel.length, activeLang)})
              </button>
            </div>

            {/* Live Recharts Visualization */}
            {activeTab === 'fleets'
              ? renderFleetChart('h-36')
              : renderPlanetFuelChart('h-36')}

            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 px-0.5 tabular-nums">
              <span>
                {activeTab === 'fleets'
                  ? pickLocalizedText(
                      'آبی: بهره‌وری · زرد/قرمز: سوخت',
                      'Blue: Efficiency · Amber/Red: Fuel',
                      activeLang,
                    )
                  : pickLocalizedText(
                      'آستانه بحرانی خط‌چین: ۳۰٪',
                      'Dashed critical threshold: 30%',
                      activeLang,
                    )}
              </span>
              {onOpenFleetPanel && (
                <button
                  type="button"
                  onClick={onOpenFleetPanel}
                  className="text-cyan-300 hover:text-cyan-200 font-bold cursor-pointer whitespace-nowrap"
                >
                  {pickLocalizedText('پنل ناوگان', 'Fleet Panel', activeLang)}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};

export const FleetFuelDashboardChart = React.memo(FleetFuelDashboardChartComponent);
FleetFuelDashboardChart.displayName = 'FleetFuelDashboardChart';

export default FleetFuelDashboardChart;
