import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Compass,
  Eye,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import {
  buildAutoGuideCatalog,
  getCivilizationRoadmapStages,
  searchOracleGuideCatalog,
  type OracleActionTarget,
  type OracleGuideCategoryId,
  type SmartOracleRecommendationsResult,
} from '../utils/aiOracleGuideEngine';
import { toPersianDigits } from '../utils/mainHouseProgressionEngine';

export type AiOracleModalTabId = 'now' | 'forecast' | 'encyclopedia' | 'roadmap';

const TAB_ORDER: readonly AiOracleModalTabId[] = ['now', 'forecast', 'encyclopedia', 'roadmap'];

export interface AiOracleGuideModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly mainHouseLevel: number;
  readonly recommendations: SmartOracleRecommendationsResult;
  readonly onExecuteAction: (target: OracleActionTarget) => void;
  readonly isCapsuleCollapsed?: boolean;
  readonly onRestoreCapsule?: () => void;
  readonly initialTab?: AiOracleModalTabId;
  readonly prefersReducedMotion?: boolean;
}

const STOP_EVENT = (e: React.SyntheticEvent) => {
  e.stopPropagation();
};

export const AiOracleGuideModal: React.FC<AiOracleGuideModalProps> = React.memo(
  ({
    isOpen,
    onClose,
    mainHouseLevel,
    recommendations,
    onExecuteAction,
    isCapsuleCollapsed = false,
    onRestoreCapsule,
    initialTab = 'now',
    prefersReducedMotion = false,
  }) => {
    const [activeTab, setActiveTab] = useState<AiOracleModalTabId>(initialTab);
    const [tabDirection, setTabDirection] = useState<'forward' | 'backward'>('forward');
    const [hasSwitchedTab, setHasSwitchedTab] = useState(false);
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [categoryFilter, setCategoryFilter] = useState<OracleGuideCategoryId>('all');
    const [isClosing, setIsClosing] = useState(false);
    const closeTimerRef = useRef<number | null>(null);
    const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(() =>
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : false,
    );

    useEffect(() => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return;
      }
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onChange = () => setSystemReducedMotion(mq.matches);
      onChange();
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
      }
      return undefined;
    }, []);

    const effectiveReducedMotion = Boolean(prefersReducedMotion || systemReducedMotion);

    useEffect(() => {
      if (isOpen) {
        setIsClosing(false);
        setHasSwitchedTab(false);
      }
      return () => {
        if (closeTimerRef.current !== null && typeof window !== 'undefined') {
          window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = null;
        }
      };
    }, [isOpen]);

    const requestClose = useCallback(() => {
      if (effectiveReducedMotion || typeof window === 'undefined') {
        onClose();
        return;
      }
      if (isClosing) return;
      setIsClosing(true);
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        onClose();
      }, 160);
    }, [effectiveReducedMotion, isClosing, onClose]);

    const handleSelectTab = useCallback(
      (nextTab: AiOracleModalTabId) => {
        if (nextTab === activeTab) return;
        const prevIdx = TAB_ORDER.indexOf(activeTab);
        const nextIdx = TAB_ORDER.indexOf(nextTab);
        setTabDirection(nextIdx >= prevIdx ? 'forward' : 'backward');
        setHasSwitchedTab(true);
        setActiveTab(nextTab);
      },
      [activeTab],
    );

    useHardwareBackDismiss(isOpen, requestClose, {
      id: 'takvin-ai-oracle-guide-modal',
      priority: 45,
      labelFa: 'دستیار هوشمند معمار',
    });

    const catalog = useMemo(() => buildAutoGuideCatalog(), []);

    const filteredEntries = useMemo(
      () => searchOracleGuideCatalog(catalog, searchQuery, categoryFilter),
      [catalog, searchQuery, categoryFilter],
    );

    const roadmapStages = useMemo(
      () => getCivilizationRoadmapStages(mainHouseLevel),
      [mainHouseLevel],
    );

    const handleTriggerTarget = useCallback(
      (target: OracleActionTarget) => {
        onClose();
        onExecuteAction(target);
      },
      [onClose, onExecuteAction],
    );

    if (!isOpen) return null;

    const {
      primaryUrgent,
      nextSuggestions,
      criticalCyclesCount,
      warningCyclesCount,
      nextLevelUnlockSummaryFa,
      strategyForecast,
    } = recommendations;

    const activeTabIndex = Math.max(0, TAB_ORDER.indexOf(activeTab));
    const highRiskCount = strategyForecast.predictedCrises.filter(
      (c) => c.riskLevel === 'high',
    ).length;

    const backdropMotionClass = effectiveReducedMotion
      ? 'opacity-100'
      : isClosing
        ? 'opacity-0 transition-opacity duration-150 ease-out'
        : 'animate-oracle-modal-backdrop';

    const panelMotionClass = effectiveReducedMotion
      ? 'opacity-100 translate-y-0 scale-100'
      : isClosing
        ? 'opacity-0 translate-y-2 scale-[0.97] transition-[transform,opacity] duration-150 ease-out'
        : 'animate-oracle-modal-panel';

    const tabPanelMotionClass =
      effectiveReducedMotion || !hasSwitchedTab
        ? ''
        : tabDirection === 'forward'
          ? 'animate-oracle-tab-forward'
          : 'animate-oracle-tab-backward';

    const tactilePressClass = effectiveReducedMotion
      ? 'transition-colors'
      : 'active:scale-[0.98] transition-[transform,background-color,border-color,color] duration-150 ease-out';

    return (
      <div
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label="دستیار هوشمند و خودکشف‌گر معمار"
        data-testid="ai-oracle-guide-modal"
        onPointerDown={STOP_EVENT}
        onTouchStart={STOP_EVENT}
        onWheel={STOP_EVENT}
        onClick={requestClose}
        className={`fixed inset-0 z-[85] bg-slate-950/85 flex items-center justify-center p-2.5 sm:p-4 safe-area-top safe-area-bottom safe-area-x overflow-hidden ${backdropMotionClass}`}
      >
        <div
          onClick={STOP_EVENT}
          className={`w-full max-w-[min(96vw,700px)] max-h-[90dvh] flex flex-col rounded-2xl border-2 border-teal-400/60 bg-gradient-to-b from-[#07132b] via-[#081734] to-[#050e21] text-slate-100 shadow-[0_24px_60px_rgba(2,6,23,0.95)] overflow-hidden ${panelMotionClass}`}
        >
          {/* Header */}
          <header className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-teal-400/25 bg-[#0a1b3d] shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-400/30 to-amber-400/30 border border-amber-300/60 text-amber-200 flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(45,212,191,0.25)]">
                <Sparkles className="w-5 h-5 text-teal-200" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-sm sm:text-base font-black text-amber-100 truncate">
                    دستیار هوشمند معمار
                  </h2>
                  <span className="rounded-md bg-teal-500/20 border border-teal-400/45 px-1.5 py-0.5 text-[10px] font-black text-teal-200 whitespace-nowrap">
                    سطح {toPersianDigits(mainHouseLevel)}
                  </span>
                </div>
                <p className="text-[11px] text-teal-100/80 truncate">
                  راهنمای زنده، تحلیل استراتژیک و پیش‌بینی بحران
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isCapsuleCollapsed && onRestoreCapsule && (
                <button
                  type="button"
                  onClick={onRestoreCapsule}
                  className={`min-h-[44px] px-2.5 rounded-xl border border-teal-400/45 bg-teal-500/15 hover:bg-teal-500/25 text-teal-100 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${tactilePressClass}`}
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">نمایش نوار بالا</span>
                </button>
              )}
              <button
                type="button"
                onClick={requestClose}
                aria-label="بستن دستیار هوشمند"
                data-testid="ai-oracle-close-btn"
                className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 text-slate-200 inline-flex items-center justify-center cursor-pointer shrink-0 ${tactilePressClass}`}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* 4 Primary Touch Tabs with GPU-Composited RTL Sliding Indicator */}
          <nav
            role="tablist"
            aria-label="بخش‌های دستیار هوشمند"
            className="px-2.5 sm:px-3 py-2 bg-[#061024] border-b border-white/10 shrink-0"
          >
            <div className="rounded-xl bg-[#040b1a] p-1 border border-white/10">
              <div className="relative grid grid-cols-4">
                <div
                  aria-hidden="true"
                  data-testid="oracle-tab-sliding-indicator"
                  style={{
                    transform: `translate3d(${-activeTabIndex * 100}%, 0, 0)`,
                  }}
                  className={`pointer-events-none absolute inset-y-0 start-0 w-1/4 rounded-lg bg-gradient-to-l from-teal-500/35 to-amber-500/30 border border-amber-300/70 shadow-sm ${
                    effectiveReducedMotion
                      ? 'transition-none'
                      : 'transition-transform duration-200 ease-out will-change-transform'
                  }`}
                />

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'now'}
                  data-testid="oracle-tab-now"
                  onClick={() => handleSelectTab('now')}
                  className={`relative z-10 min-w-[44px] min-h-[48px] sm:min-h-[44px] px-1 sm:px-2 py-1.5 rounded-lg text-[10px] sm:text-xs font-extrabold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-center leading-tight cursor-pointer ${tactilePressClass} ${
                    activeTab === 'now' ? 'text-amber-100' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Target className="w-4 h-4 shrink-0 text-teal-300" aria-hidden="true" />
                  <span className="line-clamp-2 sm:truncate">الان چه کار کنم؟</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'forecast'}
                  data-testid="oracle-tab-forecast"
                  onClick={() => handleSelectTab('forecast')}
                  className={`relative z-10 min-w-[44px] min-h-[48px] sm:min-h-[44px] px-1 sm:px-2 py-1.5 rounded-lg text-[10px] sm:text-xs font-extrabold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-center leading-tight cursor-pointer ${tactilePressClass} ${
                    activeTab === 'forecast' ? 'text-amber-100' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Activity
                    className={`w-4 h-4 shrink-0 ${
                      highRiskCount > 0 ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="line-clamp-2 sm:truncate">پیش‌بینی و راهبرد</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'encyclopedia'}
                  data-testid="oracle-tab-encyclopedia"
                  onClick={() => handleSelectTab('encyclopedia')}
                  className={`relative z-10 min-w-[44px] min-h-[48px] sm:min-h-[44px] px-1 sm:px-2 py-1.5 rounded-lg text-[10px] sm:text-xs font-extrabold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-center leading-tight cursor-pointer ${tactilePressClass} ${
                    activeTab === 'encyclopedia'
                      ? 'text-amber-100'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <BookOpen className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
                  <span className="line-clamp-2 sm:truncate">دانشنامه زنده</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'roadmap'}
                  data-testid="oracle-tab-roadmap"
                  onClick={() => handleSelectTab('roadmap')}
                  className={`relative z-10 min-w-[44px] min-h-[48px] sm:min-h-[44px] px-1 sm:px-2 py-1.5 rounded-lg text-[10px] sm:text-xs font-extrabold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-center leading-tight cursor-pointer ${tactilePressClass} ${
                    activeTab === 'roadmap' ? 'text-amber-100' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Compass className="w-4 h-4 shrink-0 text-cyan-300" aria-hidden="true" />
                  <span className="line-clamp-2 sm:truncate">مسیر تمدن</span>
                </button>
              </div>
            </div>
          </nav>

          {/* Scrollable Tab Body */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain hud-scroll-isolated p-3 sm:p-4">
            <div key={activeTab} className={`space-y-3.5 ${tabPanelMotionClass}`}>
            {activeTab === 'now' && (
              <>
                {(criticalCyclesCount > 0 || warningCyclesCount > 0) && (
                  <div className="rounded-xl border border-amber-400/50 bg-amber-950/35 px-3 py-2 flex items-center gap-2 text-xs text-amber-100">
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                    <span className="leading-snug font-bold">
                      {criticalCyclesCount > 0
                        ? `${toPersianDigits(criticalCyclesCount)} چرخه بحرانی و ${toPersianDigits(warningCyclesCount)} چرخه نیازمند توجه در شهر دیده می‌شود.`
                        : `${toPersianDigits(warningCyclesCount)} چرخه در وضعیت زرد است؛ تقویت زودهنگام از بحران جلوگیری می‌کند.`}
                    </span>
                  </div>
                )}

                {/* Primary Urgent Action Card */}
                <section
                  aria-label="اولویت هوشمند معمار"
                  className="rounded-2xl border-2 border-amber-300/60 bg-gradient-to-br from-[#0e244d] via-[#0c1f40] to-[#08152e] p-3.5 sm:p-4 space-y-2.5 shadow-lg"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 border border-amber-300/50 px-2 py-0.5 text-[11px] font-black text-amber-200">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>اولویت نخست الان</span>
                    </span>
                    <span className="rounded-lg bg-teal-500/20 border border-teal-400/45 px-2 py-0.5 text-[10.5px] font-extrabold text-teal-200">
                      {primaryUrgent.badgeFa}
                    </span>
                  </div>

                  <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                    {primaryUrgent.titleFa}
                  </h3>

                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    <span className="font-extrabold text-teal-300">چرا الان مهم است: </span>
                    {primaryUrgent.whyNowFa}
                  </p>

                  <div className="rounded-xl bg-[#061229]/90 border border-teal-400/30 px-3 py-2 text-xs text-emerald-200 font-bold">
                    فایده: {primaryUrgent.benefitFa}
                  </div>

                  <button
                    type="button"
                    data-testid="oracle-primary-execute-btn"
                    onClick={() => handleTriggerTarget(primaryUrgent.actionTarget)}
                    className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-l from-amber-400 to-teal-300 hover:from-amber-300 hover:to-teal-200 text-slate-950 text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer shadow-md ${tactilePressClass}`}
                  >
                    <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>اجرا و رفتن به {primaryUrgent.ctaLabelFa}</span>
                  </button>
                </section>

                {/* Up to 3 Next Smart Suggestions */}
                {nextSuggestions.length > 0 && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between px-0.5">
                      <h4 className="text-xs font-black text-teal-200">
                        پیشنهادهای هوشمند بعدی ({toPersianDigits(nextSuggestions.length)})
                      </h4>
                      <span className="text-[11px] text-slate-400">مرتب‌شده بر اساس وضعیت شهر</span>
                    </div>

                    <div className="space-y-2">
                      {nextSuggestions.map((rec) => (
                        <div
                          key={rec.id}
                          className="rounded-xl border border-teal-400/30 bg-[#0b1b3a] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="rounded-md bg-teal-500/15 border border-teal-400/35 px-1.5 py-0.5 text-[10px] font-extrabold text-teal-200">
                                {rec.badgeFa}
                              </span>
                              <span className="text-xs sm:text-sm font-black text-white">
                                {rec.titleFa}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-300 leading-relaxed">
                              {rec.whyNowFa}
                            </p>
                            <div className="text-[11px] font-bold text-amber-200/90">
                              فایده: {rec.benefitFa}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleTriggerTarget(rec.actionTarget)}
                            className={`min-h-[44px] min-w-[116px] px-3 py-2 rounded-xl border border-amber-400/55 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${tactilePressClass}`}
                          >
                            <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>رفتن · {rec.ctaLabelFa}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Next Level Preview */}
                <div className="rounded-xl border border-white/10 bg-[#061126] px-3.5 py-2.5 text-xs text-slate-200 leading-relaxed">
                  <span className="font-black text-amber-300">چشم‌انداز سطح بعد: </span>
                  {nextLevelUnlockSummaryFa}
                </div>
              </>
            )}

            {activeTab === 'forecast' && (
              <div className="space-y-3.5" data-testid="oracle-forecast-panel">
                {/* Resilience Score + Dominant Pattern + Macro Strategy */}
                <section className="rounded-2xl border-2 border-teal-400/50 bg-gradient-to-br from-[#0d234a] via-[#091a38] to-[#061126] p-3.5 sm:p-4 space-y-3 shadow-lg">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="space-y-1 min-w-0">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-teal-500/20 border border-teal-400/45 px-2 py-0.5 text-[10.5px] font-black text-teal-200">
                        <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>شاخص تاب‌آوری سیاره</span>
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span
                          data-testid="oracle-resilience-score"
                          className={`text-2xl sm:text-3xl font-black tabular-nums ${
                            strategyForecast.resilienceScore >= 72
                              ? 'text-emerald-300'
                              : strategyForecast.resilienceScore >= 45
                                ? 'text-amber-300'
                                : 'text-rose-300'
                          }`}
                        >
                          {toPersianDigits(strategyForecast.resilienceScore)}
                        </span>
                        <span className="text-xs font-bold text-slate-400">از ۱۰۰</span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10.5px] font-black border ${
                            strategyForecast.resilienceScore >= 72
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : strategyForecast.resilienceScore >= 45
                                ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                                : 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                          }`}
                        >
                          {strategyForecast.resilienceStatusFa}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#061229] border border-amber-400/35 px-2.5 py-1.5 text-start">
                      <div className="text-[10px] text-slate-400 font-bold">الگوی غالب معمار</div>
                      <div className="text-xs font-black text-amber-200">
                        {strategyForecast.dominantPatternLabelFa}
                      </div>
                    </div>
                  </div>

                  {/* GPU-Composited scaleX Resilience Bar */}
                  <div className="h-2.5 w-full rounded-full bg-[#040b18] border border-white/10 overflow-hidden">
                    <div
                      style={{
                        transform: `scaleX(${Math.max(0.02, Math.min(1, strategyForecast.resilienceScore / 100))})`,
                      }}
                      className={`h-full w-full origin-right rounded-full ${
                        effectiveReducedMotion
                          ? 'transition-none'
                          : 'transition-transform duration-300 ease-out'
                      } ${
                        strategyForecast.resilienceScore >= 72
                          ? 'bg-gradient-to-l from-emerald-400 to-teal-300'
                          : strategyForecast.resilienceScore >= 45
                            ? 'bg-gradient-to-l from-amber-400 to-yellow-300'
                            : 'bg-gradient-to-l from-rose-500 to-orange-400'
                      }`}
                    />
                  </div>

                  {/* Architect Macro Strategy */}
                  <div className="rounded-xl bg-[#061229]/90 border border-teal-400/30 px-3 py-2.5 space-y-1">
                    <div className="text-[11px] font-black text-teal-300">راهبرد کلان معمار</div>
                    <p
                      data-testid="oracle-macro-strategy"
                      className="text-xs sm:text-sm text-slate-100 leading-relaxed font-semibold"
                    >
                      {strategyForecast.macroStrategyFa}
                    </p>
                  </div>

                  {/* 5 Strategic Axes */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                    {strategyForecast.axes.map((axis) => {
                      const barColor =
                        axis.status === 'healthy'
                          ? 'bg-emerald-400'
                          : axis.status === 'warning'
                            ? 'bg-amber-400'
                            : 'bg-rose-400';
                      const scoreColor =
                        axis.status === 'healthy'
                          ? 'text-emerald-300'
                          : axis.status === 'warning'
                            ? 'text-amber-300'
                            : 'text-rose-300';
                      return (
                        <div
                          key={axis.id}
                          className="rounded-xl bg-[#061126] border border-white/10 p-2.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11.5px] font-black text-slate-100">
                              {axis.labelFa}
                            </span>
                            <span className={`text-xs font-black tabular-nums ${scoreColor}`}>
                              {toPersianDigits(axis.score)}٪
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                            <div
                              style={{
                                transform: `scaleX(${Math.max(0.03, Math.min(1, axis.score / 100))})`,
                              }}
                              className={`h-full w-full origin-right rounded-full ${barColor} ${
                                effectiveReducedMotion
                                  ? 'transition-none'
                                  : 'transition-transform duration-300 ease-out'
                              }`}
                            />
                          </div>
                          <p className="text-[10.5px] text-slate-300 leading-snug">{axis.noteFa}</p>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Predicted Cosmic Crises */}
                <section className="space-y-2.5" aria-label="پیش‌بینی بحران‌های پیش‌رو">
                  <div className="flex items-center justify-between gap-2 px-0.5 flex-wrap">
                    <h4 className="text-xs sm:text-sm font-black text-amber-200 inline-flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-amber-300" aria-hidden="true" />
                      <span>
                        {strategyForecast.calmEarlyGameActive
                          ? 'پایش آرام منابع پایه پیش‌رو'
                          : 'پیش‌بینی بحران‌های کیهانی پیش‌رو'}
                      </span>
                    </h4>
                    <span className="text-[10.5px] text-slate-400 font-bold">
                      {strategyForecast.predictedCrises.length > 0
                        ? `${toPersianDigits(strategyForecast.predictedCrises.length)} مورد اولویت‌دار`
                        : 'وضعیت پایدار'}
                    </span>
                  </div>

                  {strategyForecast.predictedCrises.length === 0 ? (
                    <div className="rounded-2xl border border-emerald-400/40 bg-[#082229]/75 p-4 flex items-center gap-3">
                      <ShieldCheck
                        className="w-7 h-7 text-emerald-300 shrink-0"
                        aria-hidden="true"
                      />
                      <div className="space-y-0.5">
                        <div className="text-xs sm:text-sm font-black text-emerald-200">
                          افق پیش‌رو آرام و بدون نشانه بحران است
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          ذخایر حیاتی، اقلیم و توازن شهر در وضعیت اطمینان‌بخش قرار دارند.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {strategyForecast.predictedCrises.map((crisis) => {
                        const isHigh = crisis.riskLevel === 'high';
                        const isMed = crisis.riskLevel === 'medium';
                        const cardBorder = isHigh
                          ? 'border-rose-400/55 bg-[#1b1024]/85'
                          : isMed
                            ? 'border-amber-400/50 bg-[#17182d]/90'
                            : 'border-teal-400/35 bg-[#0b1b3a]';
                        const badgeClass = isHigh
                          ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                          : isMed
                            ? 'bg-amber-500/20 border-amber-400/55 text-amber-200'
                            : 'bg-teal-500/20 border-teal-400/45 text-teal-200';
                        const riskLabelFa = isHigh
                          ? 'ریسک بالا'
                          : isMed
                            ? 'ریسک متوسط'
                            : 'ریسک کم';
                        const probBarClass = isHigh
                          ? 'bg-rose-400'
                          : isMed
                            ? 'bg-amber-400'
                            : 'bg-teal-400';

                        return (
                          <article
                            key={crisis.id}
                            data-testid={`predicted-crisis-${crisis.id}`}
                            className={`rounded-2xl border p-3.5 space-y-2.5 ${cardBorder}`}
                          >
                            <div className="flex items-start justify-between gap-2 flex-wrap">
                              <div className="space-y-0.5 min-w-0">
                                <h5 className="text-xs sm:text-sm font-black text-white leading-snug">
                                  {crisis.titleFa}
                                </h5>
                                <div className="text-[10.5px] font-bold text-slate-300">
                                  افق زمانی: <span className="text-teal-200">{crisis.horizonLabelFa}</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className={`rounded-lg border px-2 py-0.5 text-[10px] font-black whitespace-nowrap ${badgeClass}`}
                                >
                                  {riskLabelFa}
                                </span>
                                <span className="rounded-lg border border-white/15 bg-black/25 px-2 py-0.5 text-[10.5px] font-black text-slate-100 tabular-nums whitespace-nowrap">
                                  {toPersianDigits(crisis.probabilityPct)}٪ احتمال
                                </span>
                              </div>
                            </div>

                            <div className="h-1.5 w-full rounded-full bg-slate-950/70 overflow-hidden">
                              <div
                                style={{
                                  transform: `scaleX(${Math.max(0.04, Math.min(1, crisis.probabilityPct / 100))})`,
                                }}
                                className={`h-full w-full origin-right rounded-full ${probBarClass} ${
                                  effectiveReducedMotion
                                    ? 'transition-none'
                                    : 'transition-transform duration-300 ease-out'
                                }`}
                              />
                            </div>

                            <p className="text-[11px] sm:text-xs text-slate-200 leading-relaxed">
                              {crisis.causeFa}
                            </p>

                            <button
                              type="button"
                              data-testid={`crisis-preventive-btn-${crisis.id}`}
                              onClick={() => handleTriggerTarget(crisis.preventiveActionTarget)}
                              className={`w-full sm:w-auto min-h-[44px] px-3.5 py-2 rounded-xl border border-teal-300/60 bg-teal-500/20 hover:bg-teal-500/30 text-teal-100 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer ${tactilePressClass}`}
                            >
                              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>اقدام پیشگیرانه: {crisis.preventiveActionLabelFa}</span>
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'encyclopedia' && (
              <>
                {/* Instant Persian Search Bar */}
                <div className="space-y-2.5">
                  <div className="relative flex items-center">
                    <Search
                      className="w-4 h-4 text-teal-300 absolute start-3 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      data-testid="oracle-search-input"
                      placeholder="جست‌وجوی سریع: نانوایی، آب، سنگ مانا، آتشفشان، آرامستان…"
                      aria-label="جست‌وجو در دانشنامه زنده معمار"
                      className="w-full min-h-[44px] rounded-xl border border-teal-400/45 bg-[#061127] ps-9 pe-11 py-2 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-300"
                    />
                    {searchQuery.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="پاک کردن جست‌وجو"
                        className="absolute end-1 min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {/* Auto-Generated Category Filters */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 hud-scroll-isolated">
                    {catalog.categories.map((cat) => {
                      const isActive = categoryFilter === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategoryFilter(cat.id)}
                          className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                            isActive
                              ? 'bg-teal-400 text-slate-950 border-teal-200'
                              : 'bg-[#0b1b3a] border-white/15 text-slate-200 hover:bg-white/10'
                          }`}
                        >
                          <span>{cat.labelFa}</span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] tabular-nums ${
                              isActive
                                ? 'bg-slate-950/15 text-slate-950'
                                : 'bg-white/10 text-teal-200'
                            }`}
                          >
                            {toPersianDigits(cat.count)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Auto-Discovered Encyclopedia Cards */}
                {filteredEntries.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-[#0b1936] p-5 text-center space-y-2">
                    <p className="text-sm font-bold text-amber-200">
                      موردی با این عبارت پیدا نشد.
                    </p>
                    <p className="text-xs text-slate-300">
                      واژه‌هایی مثل «نانوایی»، «آب»، «سنگ مانا»، «آتشفشان» یا «آرامستان» را امتحان کنید.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {filteredEntries.map((entry) => {
                      const isUnlocked = mainHouseLevel >= entry.unlockLevel;
                      return (
                        <article
                          key={entry.id}
                          className="rounded-xl border border-teal-400/25 bg-[#0b1b3a] p-3 flex flex-col justify-between gap-2.5"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="text-xs sm:text-sm font-black text-white leading-snug">
                                {entry.titleFa}
                              </h4>
                              <span
                                className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold border whitespace-nowrap ${
                                  entry.isDynamic
                                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                                    : isUnlocked
                                      ? 'bg-teal-500/20 border-teal-400/45 text-teal-200'
                                      : 'bg-slate-800 border-slate-600 text-slate-300'
                                }`}
                              >
                                {entry.badgeFa ?? entry.categoryLabelFa}
                              </span>
                            </div>

                            <div className="text-[11px] font-bold text-amber-200/90">
                              {entry.subtitleFa}
                            </div>

                            <p className="text-[11px] text-slate-200 leading-relaxed">
                              {entry.summaryFa}
                            </p>

                            <div className="rounded-lg bg-[#061229] border border-white/10 px-2.5 py-1.5 text-[11px] text-emerald-200 font-semibold">
                              بازده: {entry.benefitFa}
                            </div>

                            {entry.costSummaryFa && (
                              <div className="text-[10.5px] text-slate-300 font-medium">
                                شرایط / هزینه: {entry.costSummaryFa}
                              </div>
                            )}
                          </div>

                          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                            <span className="text-[10.5px] text-slate-300 inline-flex items-center gap-1">
                              {!isUnlocked && (
                                <Lock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                              )}
                              <span>
                                {isUnlocked
                                  ? entry.categoryLabelFa
                                  : `گشایش در سطح ${toPersianDigits(entry.unlockLevel)}`}
                              </span>
                            </span>

                            <button
                              type="button"
                              onClick={() => handleTriggerTarget(entry.actionTarget)}
                              className={`min-h-[44px] px-3 py-1.5 rounded-xl bg-teal-500/20 hover:bg-teal-500/35 border border-teal-400/50 text-teal-100 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0 ${tactilePressClass}`}
                            >
                              <span>{entry.actionLabelFa}</span>
                              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {activeTab === 'roadmap' && (
              <div className="space-y-2.5">
                {roadmapStages.map((stage) => {
                  const isCurrent = stage.status === 'current';
                  const isCompleted = stage.status === 'completed';

                  return (
                    <section
                      key={`roadmap_lv_${stage.level}`}
                      className={`rounded-2xl border p-3.5 space-y-2 ${
                        isCurrent
                          ? 'border-amber-300/75 bg-gradient-to-br from-[#0e2650] to-[#091833] shadow-md'
                          : isCompleted
                            ? 'border-emerald-400/40 bg-[#09212c]/80'
                            : 'border-white/10 bg-[#08152d]/90'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            {isCompleted && (
                              <CheckCircle2
                                className="w-4 h-4 text-emerald-300 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <h3 className="text-sm font-black text-white">{stage.titleFa}</h3>
                          </div>
                          <p className="text-[11px] font-semibold text-teal-200">
                            {stage.eraSubtitleFa}
                          </p>
                        </div>

                        <span
                          className={`rounded-lg px-2 py-0.5 text-[10.5px] font-black border whitespace-nowrap ${
                            isCurrent
                              ? 'bg-amber-400 text-slate-950 border-amber-200'
                              : isCompleted
                                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45'
                                : 'bg-slate-800 text-slate-300 border-slate-600'
                          }`}
                        >
                          {isCurrent
                            ? 'مرحله کنونی'
                            : isCompleted
                              ? 'تکمیل‌شده'
                              : 'در پیش رو'}
                        </span>
                      </div>

                      <div className="text-xs text-slate-200 leading-relaxed">
                        <span className="font-bold text-amber-200">تمرکز چرخه: </span>
                        {stage.cycleFocusFa}
                      </div>

                      <div className="text-xs text-slate-100 leading-relaxed">
                        <span className="font-bold text-teal-300">هدف کلیدی: </span>
                        {stage.keyGoalFa}
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {stage.unlocksFa.map((u) => (
                          <span
                            key={u}
                            className="rounded-lg bg-[#061126] border border-teal-400/25 px-2 py-1 text-[10.5px] font-bold text-slate-200"
                          >
                            {u}
                          </span>
                        ))}
                      </div>

                      {isCurrent && (
                        <button
                          type="button"
                          onClick={() => handleTriggerTarget('open_town_hall')}
                          className={`w-full min-h-[44px] mt-1 px-3 py-2 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/60 text-amber-100 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer ${tactilePressClass}`}
                        >
                          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>بررسی شرایط ارتقا در خانه اصلی</span>
                        </button>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
            </div>
          </div>
        </div>
      </div>
    );
  },
);

AiOracleGuideModal.displayName = 'AiOracleGuideModal';

export default AiOracleGuideModal;
