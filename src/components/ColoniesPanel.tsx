import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Boxes,
  ChevronDown,
  ChevronUp,
  Factory,
  Globe2,
  Home,
  Package,
  Shield,
  Truck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  COLONY_ENGINE_CONFIG,
  COLONY_RESOURCE_KEYS,
  calculateColonyTick,
  getColonyUpgradeCost,
  getEmpireColoniesSummary,
  type ColonyAlert,
  type ColonyAlertSeverity,
  type ColonyInfrastructureTarget,
  type ColonyResourceKey,
  type ColonyResources,
  type ColonyState,
  type EmpireColonyAlert,
} from '../utils/colonyEngine';

export interface ColoniesPanelProps {
  colonies: ColonyState[];
  homeResources: { food: number; materials: number; energy: number; gold: number };
  onTransferResources: (colonyId: string) => void;
  onUpgradeColony: (
    colonyId: string,
    target: 'housing' | 'production' | 'defense' | 'storage',
  ) => void;
}

const RESOURCE_LABELS_FA: Record<ColonyResourceKey, string> = {
  food: 'غذا',
  materials: 'مصالح',
  energy: 'انرژی',
  gold: 'طلا',
};

const RESOURCE_SHORT_FA: Record<ColonyResourceKey, string> = {
  food: 'غذا',
  materials: 'مصالح',
  energy: 'انرژی',
  gold: 'طلا',
};

const RESOURCE_ACCENT_CLASS: Record<ColonyResourceKey, string> = {
  food: 'text-emerald-300',
  materials: 'text-orange-300',
  energy: 'text-sky-300',
  gold: 'text-amber-300',
};

const BIOME_LABELS_FA: Record<string, string> = {
  temperate: 'معتدل',
  forest: 'جنگلی',
  ocean: 'اقیانوسی',
  oceanic: 'اقیانوسی',
  polar: 'قطبی',
  tundra: 'قطبی',
  icy: 'قطبی',
  volcanic: 'آتشفشانی',
  desert: 'بیابانی',
  mountain: 'کوهستانی',
  alpine: 'کوهستانی',
  exotic: 'ناشناخته',
  moon: 'قمری (ماه)',
  lunar: 'قمری (ماه)',
  mars: 'مریخی',
  martian: 'مریخی',
  venus: 'ونوس',
  venusian: 'ونوس',
};

interface UpgradeOptionMeta {
  target: ColonyInfrastructureTarget;
  labelFa: string;
  gainFa: string;
  Icon: LucideIcon;
}

const UPGRADE_OPTIONS: readonly UpgradeOptionMeta[] = [
  {
    target: 'housing',
    labelFa: 'مسکن',
    gainFa: `+${COLONY_ENGINE_CONFIG.housingUpgradeGain.toLocaleString('fa-IR')} ظرفیت`,
    Icon: Home,
  },
  {
    target: 'production',
    labelFa: 'تولید',
    gainFa: 'سطح +۱',
    Icon: Factory,
  },
  {
    target: 'defense',
    labelFa: 'دفاع',
    gainFa: `+${COLONY_ENGINE_CONFIG.defenseUpgradeGain.toLocaleString('fa-IR')} دفاع`,
    Icon: Shield,
  },
  {
    target: 'storage',
    labelFa: 'انبار',
    gainFa: `+${COLONY_ENGINE_CONFIG.storageUpgradeGain.toLocaleString('fa-IR')} سقف`,
    Icon: Boxes,
  },
] as const;

function formatNumberFa(value: number): string {
  if (!Number.isFinite(value)) return '۰';
  return Math.round(value).toLocaleString('fa-IR');
}

function formatSignedRateFa(value: number): string {
  if (!Number.isFinite(value)) return '۰';
  const rounded = Math.round(value);
  const absFormatted = Math.abs(rounded).toLocaleString('fa-IR');
  if (rounded > 0) return `+${absFormatted}`;
  if (rounded < 0) return `-${absFormatted}`;
  return '۰';
}

function getBiomeLabelFa(biomeId: string): string {
  const key = typeof biomeId === 'string' ? biomeId.trim().toLowerCase() : '';
  return BIOME_LABELS_FA[key] ?? (biomeId || 'معتدل');
}

function getStabilityMeta(stability: number): {
  labelFa: string;
  textClass: string;
  barClass: string;
} {
  if (stability < COLONY_ENGINE_CONFIG.criticalStabilityThreshold) {
    return {
      labelFa: 'بحرانی',
      textClass: 'text-rose-300',
      barClass: 'bg-rose-500',
    };
  }
  if (stability < COLONY_ENGINE_CONFIG.lowStabilityThreshold) {
    return {
      labelFa: 'ناپایدار',
      textClass: 'text-amber-300',
      barClass: 'bg-amber-400',
    };
  }
  return {
    labelFa: 'پایدار',
    textClass: 'text-emerald-300',
    barClass: 'bg-emerald-400',
  };
}

function formatColonyAlertFa(alert: ColonyAlert | EmpireColonyAlert): string {
  const prefix = 'colonyName' in alert ? `${alert.colonyName}: ` : '';
  const resourceName = alert.resource ? RESOURCE_LABELS_FA[alert.resource] : '';

  switch (alert.type) {
    case 'famine':
      return `${prefix}قحطی و کمبود شدید غذا`;
    case 'energy_shortage':
      return `${prefix}کمبود ذخیره انرژی`;
    case 'storage_full':
      return `${prefix}ظرفیت انبار${resourceName ? ` (${resourceName})` : ''} تکمیل است`;
    case 'low_defense':
      return `${prefix}سطح دفاع کمتر از حد ایمن است`;
    case 'low_stability':
      return `${prefix}پایداری مستعمره در وضعیت نامطلوب است`;
    case 'housing_full':
      return `${prefix}ظرفیت مسکن تکمیل شده است`;
  }
}

function getAlertSeverityLabelFa(severity: ColonyAlertSeverity): string {
  switch (severity) {
    case 'critical':
      return 'بحرانی';
    case 'warning':
      return 'هشدار';
    case 'info':
      return 'اطلاع';
  }
}

function getAlertTextClass(severity: ColonyAlertSeverity): string {
  switch (severity) {
    case 'critical':
      return 'text-rose-300';
    case 'warning':
      return 'text-amber-300';
    case 'info':
      return 'text-sky-300';
  }
}

function canAffordCost(
  available: ColonyResources,
  cost: ColonyResources,
): boolean {
  return COLONY_RESOURCE_KEYS.every((key) => (available[key] ?? 0) >= cost[key]);
}

function formatUpgradeCostSummaryFa(cost: ColonyResources): string {
  const parts: string[] = [];
  for (const key of COLONY_RESOURCE_KEYS) {
    if (cost[key] > 0) {
      parts.push(`${formatNumberFa(cost[key])} ${RESOURCE_SHORT_FA[key]}`);
    }
  }
  return parts.join(' · ');
}

export const ColoniesPanel: React.FC<ColoniesPanelProps> = ({
  colonies,
  homeResources,
  onTransferResources,
  onUpgradeColony,
}) => {
  const [showAllAlerts, setShowAllAlerts] = useState(false);

  const summary = useMemo(
    () => getEmpireColoniesSummary(colonies),
    [colonies],
  );

  const colonySnapshots = useMemo(
    () =>
      colonies.map((colony) => ({
        colony,
        tickPreview: calculateColonyTick(colony, 0),
      })),
    [colonies],
  );

  const criticalAlertCount = useMemo(
    () => summary.alerts.filter((a) => a.severity === 'critical').length,
    [summary.alerts],
  );

  const visibleEmpireAlerts = showAllAlerts
    ? summary.alerts
    : summary.alerts.slice(0, 3);

  return (
    <section
      dir="rtl"
      aria-label="مدیریت مستعمرات امپراتوری"
      className="w-full max-w-6xl mx-auto space-y-4 text-slate-100"
    >
      {/* Top Empire Summary Bar */}
      <header className="rounded-2xl border border-amber-400/30 bg-slate-950/85 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-amber-100 tracking-wide">
              مستعمرات امپراتوری
            </h2>
            <p className="text-xs text-slate-400 tabular-nums mt-0.5">
              <span>{formatNumberFa(summary.colonyCount)} مستعمره فعال</span>
              {summary.colonyCount > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>میانگین پایداری {formatNumberFa(summary.averageStability)}٪</span>
                  <span aria-hidden="true"> · </span>
                  <span>میانگین دفاع {formatNumberFa(summary.averageDefenseRating)}</span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs sm:text-sm tabular-nums">
            <div className="flex items-center gap-1.5 text-slate-200">
              <Users className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span className="text-slate-400 text-xs">جمعیت کل:</span>
              <span className="font-bold text-white" dir="ltr">
                {formatNumberFa(summary.totalPopulation)} / {formatNumberFa(summary.totalHousingCapacity)}
              </span>
            </div>
          </div>
        </div>

        {/* Net Empire Resource Rates */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-white/10">
          {COLONY_RESOURCE_KEYS.map((key) => {
            const rate = summary.totalNetOutput[key];
            const rateColor =
              rate > 0
                ? 'text-emerald-300'
                : rate < 0
                  ? 'text-rose-300'
                  : 'text-slate-400';

            return (
              <div
                key={key}
                className="flex items-center justify-between gap-2 text-xs tabular-nums"
              >
                <span className="text-slate-400">
                  تراز {RESOURCE_LABELS_FA[key]}
                </span>
                <span className={`font-bold ${rateColor}`} dir="ltr">
                  {formatSignedRateFa(rate)}
                </span>
              </div>
            );
          })}
        </div>

        {/* Empire Alerts */}
        {summary.alerts.length > 0 && (
          <div
            role="status"
            aria-label="هشدارهای مستعمرات"
            className="pt-3 border-t border-white/10 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200 tabular-nums">
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 ${
                    criticalAlertCount > 0 ? 'text-rose-400' : 'text-amber-300'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  هشدارها ({formatNumberFa(summary.alerts.length)})
                  {summary.defenseAlerts.length > 0 && (
                    <span className="text-slate-400 font-normal">
                      {' '}
                      · {formatNumberFa(summary.defenseAlerts.length)} هشدار دفاعی
                    </span>
                  )}
                </span>
              </div>

              {summary.alerts.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllAlerts((prev) => !prev)}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2 text-xs font-medium text-amber-200 hover:text-amber-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 rounded-lg"
                >
                  <span>
                    {showAllAlerts
                      ? 'نمایش کمتر'
                      : `مشاهده همه (${formatNumberFa(summary.alerts.length)})`}
                  </span>
                  {showAllAlerts ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>

            <ul className="space-y-1 text-xs">
              {visibleEmpireAlerts.map((alert, index) => (
                <li
                  key={`${alert.colonyId}-${alert.type}-${alert.resource ?? 'none'}-${index}`}
                  className="flex items-baseline gap-2 leading-relaxed"
                >
                  <span className={`font-bold shrink-0 ${getAlertTextClass(alert.severity)}`}>
                    {getAlertSeverityLabelFa(alert.severity)}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-slate-200">{formatColonyAlertFa(alert)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </header>

      {/* Empty State or Compact Colony Cards */}
      {colonies.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-slate-950/75 px-5 py-10 text-center space-y-2.5">
          <Globe2
            className="w-9 h-9 text-slate-500 mx-auto"
            aria-hidden="true"
          />
          <h3 className="text-sm sm:text-base font-bold text-slate-200">
            هنوز هیچ مستعمره‌ای بنیان‌گذاری نشده است
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
            پس از استعمار سیارات و قمرهای منظومه، مدیریت جمعیت، پایداری، دفاع، انتقال منابع و ارتقای زیرساخت هر مستعمره در این بخش در دسترس خواهد بود.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {colonySnapshots.map(({ colony, tickPreview }) => {
            const stabilityMeta = getStabilityMeta(colony.stability);
            const popPercent =
              colony.housingCapacity > 0
                ? Math.min(100, Math.round((colony.population / colony.housingCapacity) * 100))
                : 0;
            const totalStored = COLONY_RESOURCE_KEYS.reduce(
              (acc, key) => acc + (colony.storedResources[key] ?? 0),
              0,
            );
            const hasTransferableResources = totalStored > 0;

            return (
              <article
                key={colony.id}
                aria-label={`مستعمره ${colony.name}`}
                className="rounded-2xl border border-white/15 bg-slate-950/85 p-4 flex flex-col justify-between gap-4"
              >
                {/* Card Header */}
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-white truncate">
                        {colony.name}
                      </h3>
                      <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                        <span>اقلیم {getBiomeLabelFa(colony.biomeId)}</span>
                        <span aria-hidden="true"> · </span>
                        <span>سطح سازه {formatNumberFa(colony.buildingsLevel)}</span>
                        <span aria-hidden="true"> · </span>
                        <span>خودگردانی {formatNumberFa(colony.autonomyLevel)}</span>
                      </p>
                    </div>

                    <div className="text-left shrink-0 tabular-nums text-xs">
                      <div className={`font-bold ${stabilityMeta.textClass}`}>
                        پایداری {formatNumberFa(colony.stability)}٪ · {stabilityMeta.labelFa}
                      </div>
                      <div className="text-slate-300 mt-0.5">
                        دفاع {formatNumberFa(colony.defenseRating)}
                      </div>
                    </div>
                  </div>

                  {/* Population / Housing Bar */}
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-slate-400">جمعیت و ظرفیت مسکن</span>
                      <span className="font-bold text-slate-100" dir="ltr">
                        {formatNumberFa(colony.population)} / {formatNumberFa(colony.housingCapacity)}
                      </span>
                    </div>
                    <div
                      className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden"
                      role="progressbar"
                      aria-label="ظرفیت جمعیت"
                      aria-valuenow={colony.population}
                      aria-valuemin={0}
                      aria-valuemax={colony.housingCapacity}
                    >
                      <div
                        className={`h-full rounded-full transition-transform duration-200 ${
                          popPercent >= 100 ? 'bg-amber-400' : 'bg-sky-400'
                        }`}
                        style={{ width: `${popPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Stored Resources & Per-Colony Net Rates */}
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-slate-400 flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        <span>منابع ذخیره‌شده</span>
                      </span>
                      <span className="text-slate-400">
                        سقف انبار: {formatNumberFa(colony.storageCap)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs tabular-nums">
                      {COLONY_RESOURCE_KEYS.map((key) => {
                        const stored = colony.storedResources[key];
                        const net = tickPreview.netRates[key];
                        const isFull = colony.storageCap > 0 && stored >= colony.storageCap;
                        const netColor =
                          net > 0
                            ? 'text-emerald-300'
                            : net < 0
                              ? 'text-rose-300'
                              : 'text-slate-500';

                        return (
                          <div
                            key={key}
                            className="flex items-center justify-between gap-2 py-0.5"
                          >
                            <span className="text-slate-300">{RESOURCE_LABELS_FA[key]}</span>
                            <div className="flex items-center gap-1.5" dir="ltr">
                              <span
                                className={`font-bold ${
                                  isFull ? 'text-amber-300' : RESOURCE_ACCENT_CLASS[key]
                                }`}
                              >
                                {formatNumberFa(stored)}
                              </span>
                              <span className={`text-[11px] ${netColor}`}>
                                ({formatSignedRateFa(net)})
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Per-Colony Alerts (if any) */}
                  {tickPreview.alerts.length > 0 && (
                    <div className="pt-2 border-t border-white/10 space-y-1 text-xs">
                      {tickPreview.alerts.slice(0, 2).map((alert, idx) => (
                        <div
                          key={`${alert.type}-${alert.resource ?? 'none'}-${idx}`}
                          className="flex items-baseline gap-1.5"
                        >
                          <span className={`font-bold shrink-0 ${getAlertTextClass(alert.severity)}`}>
                            {getAlertSeverityLabelFa(alert.severity)}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="text-slate-300">{formatColonyAlertFa(alert)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Actions: Transfer Resources + 4 Compact Upgrade Buttons */}
                <div className="space-y-2.5 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => onTransferResources(colony.id)}
                    disabled={!hasTransferableResources}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                  >
                    <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>انتقال منابع</span>
                    {hasTransferableResources && (
                      <span className="text-xs font-semibold opacity-80 tabular-nums">
                        ({formatNumberFa(totalStored)} واحد)
                      </span>
                    )}
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    {UPGRADE_OPTIONS.map(({ target, labelFa, gainFa, Icon }) => {
                      const cost = getColonyUpgradeCost(colony, target);
                      const affordable = canAffordCost(homeResources, cost);
                      const costText = formatUpgradeCostSummaryFa(cost);

                      return (
                        <button
                          key={target}
                          type="button"
                          onClick={() => onUpgradeColony(colony.id, target)}
                          disabled={!affordable}
                          title={`ارتقای ${labelFa} (${gainFa}) — هزینه: ${costText}`}
                          aria-label={`ارتقای ${labelFa} مستعمره ${colony.name}، ${gainFa}، هزینه ${costText}`}
                          className={`min-h-[48px] px-3 py-2 rounded-xl border text-right transition-colors flex flex-col justify-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 ${
                            affordable
                              ? 'border-white/15 bg-slate-900/90 hover:bg-slate-800 hover:border-amber-400/60 text-slate-100 cursor-pointer'
                              : 'border-white/10 bg-slate-900/40 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5 w-full">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap">
                              <Icon
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  affordable ? 'text-amber-300' : 'text-slate-600'
                                }`}
                                aria-hidden="true"
                              />
                              <span>{labelFa}</span>
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                              <ArrowUpCircle
                                className={`w-3 h-3 shrink-0 ${
                                  affordable ? 'text-emerald-300' : 'text-slate-600'
                                }`}
                                aria-hidden="true"
                              />
                              <span>{gainFa}</span>
                            </span>
                          </div>
                          <span
                            className={`text-[11px] tabular-nums truncate w-full ${
                              affordable ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {costText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default ColoniesPanel;
