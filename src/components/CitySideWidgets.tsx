import React, { useCallback, useEffect, useRef } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Map as MapIcon,
  Minimize2,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import type {
  CosmicAdvisorCue,
  CosmicAdvisorTargetKey,
} from '../utils/cosmicAdvisorEngine';
import type {
  GuidedQuestNode,
  QuestCameraFocusRequest,
} from '../utils/guidedQuestCompassEngine';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';
import type {
  GuidanceActionTarget,
  LevelGuidanceEvaluation,
} from '../utils/levelGuidanceEngine';
import { CosmicAdvisorOverlay } from './CosmicAdvisorOverlay';
import { LevelGuidanceBanner } from './LevelGuidanceBanner';
import { SmartQuestCompassBar } from './SmartQuestCompassBar';

function toPersianCount(value: number, language: AppLanguage): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return formatLocalizedNumber(safe, language);
}

export interface CityCollapsibleWorldMapChipProps {
  readonly label: string;
  readonly isExpanded: boolean;
  readonly activeCitiesCount?: number;
  readonly onToggleCollapse: () => void;
  readonly onOpenFullMap: () => void;
  readonly language?: AppLanguage;
}

/**
 * Compact frosted-glass chip rendered for «نقشه جهان» when collapsed (default on mobile < 768px).
 * One tap expands the live topographic minimap; secondary tap opens the full world map directly.
 */
export const CityCollapsibleWorldMapChip: React.FC<CityCollapsibleWorldMapChipProps> = ({
  label,
  activeCitiesCount = 0,
  onToggleCollapse,
  onOpenFullMap,
  language = 'fa',
}) => {
  const dir = getLanguageDirection(language);
  const stopEvent = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  return (
    <div
      dir={dir}
      onPointerDown={stopEvent}
      onTouchStart={stopEvent}
      onWheel={stopEvent}
      onClick={stopEvent}
      className="pointer-events-auto inline-flex items-center gap-1 rounded-2xl border border-amber-400/45 bg-[#070d1c]/86 backdrop-blur-xl shadow-[0_8px_24px_rgba(2,6,23,0.7)] p-0.5"
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleCollapse();
        }}
        aria-expanded={false}
        aria-label={pickLocalizedText(
          `باز کردن رادار ${label}`,
          `Expand ${label} radar`,
          language,
        )}
        className="min-w-[44px] min-h-[42px] px-2.5 py-1 rounded-xl hover:bg-white/10 text-amber-200 inline-flex items-center gap-1.5 text-[11px] font-extrabold transition-colors active:scale-95 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
      >
        <MapIcon className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
        <span>{label}</span>
        {activeCitiesCount > 0 && (
          <span className="text-[10px] font-bold text-sky-200 tabular-nums">
            · {toPersianCount(activeCitiesCount, language)}
          </span>
        )}
        <ChevronDown className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenFullMap();
        }}
        aria-label={pickLocalizedText('نقشه کامل جهان', 'Open full world map', language)}
        title={pickLocalizedText('نقشه کامل جهان', 'Open full world map', language)}
        className="min-w-[38px] min-h-[42px] px-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/30 border border-amber-400/30 text-amber-200 inline-flex items-center justify-center transition-colors active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
      >
        <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      </button>
    </div>
  );
};

export interface CityCollapsibleQuestCompassWidgetProps {
  readonly quests: readonly GuidedQuestNode[];
  readonly activeQuest: GuidedQuestNode | null;
  readonly completedCount: number;
  readonly totalCount: number;
  readonly progressPct: number;
  readonly fromPos?: readonly [number, number, number];
  readonly isMuted?: boolean;
  readonly isMobile: boolean;
  readonly isCollapsed: boolean;
  readonly topOffsetPx: number;
  readonly maxWidthPx: number;
  readonly chipMaxWidthPx?: number;
  readonly language?: AppLanguage;
  readonly onToggleCollapse: () => void;
  readonly onCollapse: () => void;
  readonly onMeasuredHeightChange?: (heightPx: number) => void;
  readonly onFocusQuest: (request: QuestCameraFocusRequest) => void;
}

/**
 * Collapsible container for «بیداری نخستین قانون دائو» & «مسیر پیشرفت تمدن».
 * Defaults to a slim 44px chip on mobile (< 768px) and expands cleanly on one tap.
 */
export const CityCollapsibleQuestCompassWidget: React.FC<
  CityCollapsibleQuestCompassWidgetProps
> = ({
  quests,
  activeQuest,
  completedCount,
  totalCount,
  progressPct,
  fromPos,
  isMuted = false,
  isMobile,
  isCollapsed,
  topOffsetPx,
  maxWidthPx,
  chipMaxWidthPx,
  language = 'fa',
  onToggleCollapse,
  onCollapse,
  onMeasuredHeightChange,
  onFocusQuest,
}) => {
  const safeTopPx = Number.isFinite(topOffsetPx) && topOffsetPx >= 0 ? Math.ceil(topOffsetPx) : 72;
  const safeMaxWidthPx =
    Number.isFinite(maxWidthPx) && maxWidthPx > 160 ? Math.floor(maxWidthPx) : 336;
  const safeChipMaxWidthPx =
    typeof chipMaxWidthPx === 'number' && Number.isFinite(chipMaxWidthPx) && chipMaxWidthPx >= 120
      ? Math.floor(chipMaxWidthPx)
      : isMobile
        ? 172
        : 220;

  useHardwareBackDismiss(isMobile && !isCollapsed && quests.length > 0, onCollapse, {
    id: 'city-side-widget-quest-compass',
    priority: 26,
    labelFa: 'مسیر پیشرفت تمدن',
  });

  const onMeasuredHeightChangeRef = useRef(onMeasuredHeightChange);
  onMeasuredHeightChangeRef.current = onMeasuredHeightChange;
  const lastReportedHeightRef = useRef<number | null>(null);

  useEffect(() => {
    const emitHeight = (height: number) => {
      if (lastReportedHeightRef.current === height) return;
      lastReportedHeightRef.current = height;
      onMeasuredHeightChangeRef.current?.(height);
    };

    if (quests.length === 0) {
      emitHeight(0);
      return;
    }
    if (isCollapsed) {
      emitHeight(44);
    }
  }, [isCollapsed, quests.length]);

  const stopEvent = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  if (quests.length === 0) {
    return null;
  }

  const allCompleted = activeQuest === null && totalCount > 0 && completedCount >= totalCount;

  if (isCollapsed) {
    return (
      <aside
        dir="rtl"
        aria-label="مسیر پیشرفت تمدن و بیداری نخستین قانون دائو"
        style={{ top: `${safeTopPx}px` }}
        onPointerDown={stopEvent}
        onTouchStart={stopEvent}
        onWheel={stopEvent}
        className="fixed end-2.5 md:end-4 z-30 pointer-events-none"
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse();
          }}
          aria-expanded={false}
          aria-label={
            activeQuest
              ? `باز کردن کارت ${activeQuest.titleFa} و مسیر پیشرفت تمدن`
              : 'باز کردن مسیر پیشرفت تمدن'
          }
          style={{ maxWidth: `${safeChipMaxWidthPx}px` }}
          className={`pointer-events-auto min-w-[44px] min-h-[44px] px-2.5 py-1.5 rounded-2xl border backdrop-blur-xl shadow-[0_8px_24px_rgba(2,6,23,0.72)] inline-flex items-center gap-1.5 text-[11px] font-extrabold transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
            allCompleted
              ? 'bg-[#070d1c]/88 border-emerald-400/50 text-emerald-200'
              : 'bg-[#070d1c]/88 border-amber-400/45 text-amber-200 hover:bg-slate-900/95'
          }`}
        >
          <Compass
            className={`w-4 h-4 shrink-0 ${allCompleted ? 'text-emerald-300' : 'text-amber-300'}`}
            aria-hidden="true"
          />
          <span className="truncate">
            {activeQuest ? activeQuest.titleFa : 'مسیر پیشرفت'}
          </span>
          <span className="text-[10px] font-black text-slate-300 tabular-nums whitespace-nowrap shrink-0">
            {toPersianCount(completedCount, language)}/{toPersianCount(totalCount, language)}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />
        </button>
      </aside>
    );
  }

  return (
    <div onPointerDown={stopEvent} onTouchStart={stopEvent} onWheel={stopEvent}>
      <SmartQuestCompassBar
        quests={quests}
        activeQuest={activeQuest}
        completedCount={completedCount}
        totalCount={totalCount}
        progressPct={progressPct}
        fromPos={fromPos}
        isMuted={isMuted}
        topOffsetPx={safeTopPx}
        maxWidthPx={safeMaxWidthPx}
        onCollapseWidget={onToggleCollapse}
        onMeasuredHeightChange={onMeasuredHeightChange}
        onFocusQuest={onFocusQuest}
      />
    </div>
  );
};

export interface CityCollapsibleLevelGuidanceWidgetProps {
  readonly evaluation: LevelGuidanceEvaluation;
  readonly language: AppLanguage;
  readonly isMobile: boolean;
  readonly isCollapsed: boolean;
  readonly onToggleCollapse: () => void;
  readonly onCollapse: () => void;
  readonly onMeasuredHeightChange?: (heightPx: number) => void;
  readonly onRoadmapExpandedChange?: (expanded: boolean) => void;
  readonly onBannerFocusTap?: (event: React.MouseEvent<HTMLDivElement>) => void;
  readonly onTriggerAction: (target: GuidanceActionTarget) => void;
  readonly onClaimReward: (stepId: string) => void;
}

/**
 * Collapsible container for «جهش تکاملی سیاره» (LevelGuidanceBanner).
 * Defaults to a slim single-line chip on mobile (< 768px) and measures its live height
 * so Planet3D bottom village buttons («زمین/میدان») never overlap it.
 */
export const CityCollapsibleLevelGuidanceWidget: React.FC<
  CityCollapsibleLevelGuidanceWidgetProps
> = ({
  evaluation,
  language,
  isMobile,
  isCollapsed,
  onToggleCollapse,
  onCollapse,
  onMeasuredHeightChange,
  onRoadmapExpandedChange,
  onBannerFocusTap,
  onTriggerAction,
  onClaimReward,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const onMeasuredHeightChangeRef = useRef(onMeasuredHeightChange);
  onMeasuredHeightChangeRef.current = onMeasuredHeightChange;
  const lastReportedHeightRef = useRef<number | null>(null);

  const activeStep = evaluation.activeStep;
  const activeStepId = activeStep?.id ?? null;

  useHardwareBackDismiss(isMobile && !isCollapsed && activeStep !== null, onCollapse, {
    id: 'city-side-widget-level-guidance',
    priority: 25,
    labelFa: 'جهش تکاملی سیاره',
  });

  useEffect(() => {
    const emitHeight = (height: number) => {
      if (lastReportedHeightRef.current === height) return;
      lastReportedHeightRef.current = height;
      onMeasuredHeightChangeRef.current?.(height);
    };

    if (!activeStepId) {
      emitHeight(0);
      return;
    }
    const el = wrapperRef.current;
    if (!el || typeof window === 'undefined') {
      emitHeight(isCollapsed ? 44 : 96);
      return;
    }

    const report = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (Number.isFinite(h) && h > 0) {
        emitHeight(h);
      }
    };

    report();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => report());
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', report, { passive: true });
    return () => window.removeEventListener('resize', report);
  }, [activeStepId, isCollapsed]);

  const stopEvent = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  if (!activeStep) {
    return null;
  }

  const isEn = language === 'en';
  const dir = getLanguageDirection(language);
  const stepTitle = isEn ? activeStep.titleEn : activeStep.titleFa;
  const isClaimable =
    activeStep.isUnlocked && activeStep.isCompleted && !activeStep.isClaimed;

  if (isCollapsed) {
    return (
      <div
        ref={wrapperRef}
        dir={dir}
        onPointerDown={stopEvent}
        onTouchStart={stopEvent}
        onWheel={stopEvent}
        className="pointer-events-none w-full flex justify-center px-2"
      >
        <div
          className={`pointer-events-auto inline-flex items-center gap-1 max-w-[min(94vw,340px)] rounded-2xl border backdrop-blur-xl shadow-[0_8px_24px_rgba(2,6,23,0.72)] p-0.5 ${
            isClaimable
              ? 'bg-emerald-950/88 border-emerald-400/65 text-emerald-100'
              : 'bg-[#070d1c]/88 border-amber-400/40 text-amber-100'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse();
            }}
            aria-expanded={false}
            aria-label={
              isEn
                ? `Expand ${stepTitle} progression card`
                : `باز کردن کارت ${stepTitle}`
            }
            className="min-w-[44px] min-h-[42px] px-2.5 py-1 rounded-xl hover:bg-white/10 inline-flex items-center gap-1.5 text-[11px] font-extrabold transition-colors active:scale-95 cursor-pointer min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <Trophy
              className={`w-4 h-4 shrink-0 ${
                isClaimable ? 'text-emerald-300' : 'text-amber-300'
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{stepTitle}</span>
            <span className="text-[10px] font-bold text-slate-300 tabular-nums whitespace-nowrap shrink-0">
              {toPersianCount(activeStep.progressCurrent, language)}/
              {toPersianCount(activeStep.progressTarget, language)}
            </span>
            <ChevronUp className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />
          </button>

          {isClaimable && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClaimReward(activeStep.id);
              }}
              className="min-h-[40px] px-2.5 py-1 rounded-xl bg-gradient-to-r from-emerald-500 to-amber-400 text-slate-950 text-[11px] font-black whitespace-nowrap shrink-0 cursor-pointer active:scale-95 transition"
            >
              {isEn ? 'Claim' : 'جایزه'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      dir={dir}
      onPointerDown={stopEvent}
      onTouchStart={stopEvent}
      onWheel={stopEvent}
      onClick={onBannerFocusTap}
      className="pointer-events-none w-full flex justify-center px-2 text-xs"
    >
      <div className="pointer-events-auto relative w-full max-w-md">
        <LevelGuidanceBanner
          evaluation={evaluation}
          language={language}
          onTriggerAction={onTriggerAction}
          onClaimReward={onClaimReward}
          onCollapseCard={onToggleCollapse}
          onExpandedChange={onRoadmapExpandedChange}
        />
      </div>
    </div>
  );
};

export interface CityCollapsibleAdvisorWidgetProps {
  readonly cue: CosmicAdvisorCue | null;
  readonly isAdvisorMuted: boolean;
  readonly isMobile: boolean;
  readonly isCollapsed: boolean;
  readonly topOffsetPx: number;
  readonly maxWidthPx: number;
  readonly chipMaxWidthPx?: number;
  readonly onToggleCollapse: () => void;
  readonly onCollapse: () => void;
  readonly onMeasuredHeightChange?: (heightPx: number) => void;
  readonly onSelectTarget: (targetKey: CosmicAdvisorTargetKey, cue: CosmicAdvisorCue) => void;
  readonly onDismissCue: (cueId: string) => void;
  readonly onToggleMute: () => void;
}

/**
 * Collapsible container for CosmicAdvisorOverlay so on mobile (< 768px) it starts as a
 * compact frosted-glass chip instead of covering the top half of the 3D scene.
 */
export const CityCollapsibleAdvisorWidget: React.FC<CityCollapsibleAdvisorWidgetProps> = ({
  cue,
  isAdvisorMuted,
  isMobile,
  isCollapsed,
  topOffsetPx,
  maxWidthPx,
  chipMaxWidthPx,
  onToggleCollapse,
  onCollapse,
  onMeasuredHeightChange,
  onSelectTarget,
  onDismissCue,
  onToggleMute,
}) => {
  const safeTopPx = Number.isFinite(topOffsetPx) && topOffsetPx >= 0 ? Math.ceil(topOffsetPx) : 72;
  const safeMaxWidthPx =
    Number.isFinite(maxWidthPx) && maxWidthPx > 160 ? Math.floor(maxWidthPx) : 340;
  const safeChipMaxWidthPx =
    typeof chipMaxWidthPx === 'number' && Number.isFinite(chipMaxWidthPx) && chipMaxWidthPx >= 120
      ? Math.floor(chipMaxWidthPx)
      : isMobile
        ? 164
        : 210;

  useHardwareBackDismiss(isMobile && !isCollapsed && cue !== null && !isAdvisorMuted, onCollapse, {
    id: 'city-side-widget-advisor',
    priority: 27,
    labelFa: 'مشاور کیهانی',
  });

  const onMeasuredHeightChangeRef = useRef(onMeasuredHeightChange);
  onMeasuredHeightChangeRef.current = onMeasuredHeightChange;
  const lastReportedHeightRef = useRef<number | null>(null);
  const cueId = cue?.id ?? null;

  useEffect(() => {
    const emitHeight = (height: number) => {
      if (lastReportedHeightRef.current === height) return;
      lastReportedHeightRef.current = height;
      onMeasuredHeightChangeRef.current?.(height);
    };

    if (!cueId || isAdvisorMuted) {
      emitHeight(0);
      return;
    }
    if (isCollapsed) {
      emitHeight(44);
    }
  }, [cueId, isAdvisorMuted, isCollapsed]);

  const stopEvent = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  if (!cue || isAdvisorMuted) {
    return null;
  }

  if (isCollapsed) {
    return (
      <aside
        dir="rtl"
        aria-label="راهنمای مشاور کیهانی"
        style={{ top: `${safeTopPx}px` }}
        onPointerDown={stopEvent}
        onTouchStart={stopEvent}
        onWheel={stopEvent}
        className="fixed start-2.5 md:start-4 z-30 pointer-events-none"
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse();
          }}
          aria-expanded={false}
          aria-label={`باز کردن پیشنهاد مشاور کیهانی: ${cue.titleFa}`}
          style={{ maxWidth: `${safeChipMaxWidthPx}px` }}
          className="pointer-events-auto min-w-[44px] min-h-[44px] px-2.5 py-1.5 rounded-2xl border border-sky-400/45 bg-[#070d1c]/88 hover:bg-slate-900/95 backdrop-blur-xl shadow-[0_8px_24px_rgba(2,6,23,0.72)] inline-flex items-center gap-1.5 text-[11px] font-extrabold text-sky-200 transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
        >
          <Sparkles className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
          <span className="truncate">{cue.titleFa}</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />
        </button>
      </aside>
    );
  }

  return (
    <div onPointerDown={stopEvent} onTouchStart={stopEvent} onWheel={stopEvent}>
      <CosmicAdvisorOverlay
        cue={cue}
        isAdvisorMuted={isAdvisorMuted}
        topOffsetPx={safeTopPx}
        maxWidthPx={safeMaxWidthPx}
        onCollapseWidget={onToggleCollapse}
        onMeasuredHeightChange={onMeasuredHeightChange}
        onSelectTarget={onSelectTarget}
        onDismissCue={onDismissCue}
        onToggleMute={onToggleMute}
      />
    </div>
  );
};

export interface CitySideWidgetsProps {
  readonly isMobile: boolean;
  readonly language: AppLanguage;
  readonly showAdvisor: boolean;
  readonly advisorCue: CosmicAdvisorCue | null;
  readonly isAdvisorMuted: boolean;
  readonly isAdvisorCollapsed: boolean;
  readonly advisorTopPx: number;
  readonly sideCardMaxWidthPx: number;
  readonly sideChipMaxWidthPx?: number;
  readonly onToggleAdvisorCollapse: () => void;
  readonly onCollapseAdvisor: () => void;
  readonly onMeasuredAdvisorHeightChange: (heightPx: number) => void;
  readonly onSelectAdvisorTarget: (
    targetKey: CosmicAdvisorTargetKey,
    cue: CosmicAdvisorCue,
  ) => void;
  readonly onDismissAdvisorCue: (cueId: string) => void;
  readonly onToggleAdvisorMute: () => void;
  readonly showQuestCompass: boolean;
  readonly quests: readonly GuidedQuestNode[];
  readonly activeQuest: GuidedQuestNode | null;
  readonly completedQuestsCount: number;
  readonly totalQuestsCount: number;
  readonly questProgressPct: number;
  readonly questOriginPos?: readonly [number, number, number];
  readonly isQuestAudioMuted: boolean;
  readonly isQuestCollapsed: boolean;
  readonly questTopPx: number;
  readonly onToggleQuestCollapse: () => void;
  readonly onCollapseQuest: () => void;
  readonly onMeasuredQuestHeightChange: (heightPx: number) => void;
  readonly onFocusQuest: (request: QuestCameraFocusRequest) => void;
}

/**
 * Coordinates the collapsible top-side HUD widgets (Advisor + Quest Compass «بیداری نخستین قانون دائو» / «مسیر پیشرفت تمدن»)
 * with strict non-overlapping offsets and mobile-first default collapse.
 */
export const CitySideWidgets: React.FC<CitySideWidgetsProps> = ({
  isMobile,
  language,
  showAdvisor,
  advisorCue,
  isAdvisorMuted,
  isAdvisorCollapsed,
  advisorTopPx,
  sideCardMaxWidthPx,
  sideChipMaxWidthPx,
  onToggleAdvisorCollapse,
  onCollapseAdvisor,
  onMeasuredAdvisorHeightChange,
  onSelectAdvisorTarget,
  onDismissAdvisorCue,
  onToggleAdvisorMute,
  showQuestCompass,
  quests,
  activeQuest,
  completedQuestsCount,
  totalQuestsCount,
  questProgressPct,
  questOriginPos,
  isQuestAudioMuted,
  isQuestCollapsed,
  questTopPx,
  onToggleQuestCollapse,
  onCollapseQuest,
  onMeasuredQuestHeightChange,
  onFocusQuest,
}) => {
  return (
    <>
      {showAdvisor && (
        <CityCollapsibleAdvisorWidget
          cue={advisorCue}
          isAdvisorMuted={isAdvisorMuted}
          isMobile={isMobile}
          isCollapsed={isAdvisorCollapsed}
          topOffsetPx={advisorTopPx}
          maxWidthPx={sideCardMaxWidthPx}
          chipMaxWidthPx={sideChipMaxWidthPx}
          onToggleCollapse={onToggleAdvisorCollapse}
          onCollapse={onCollapseAdvisor}
          onMeasuredHeightChange={onMeasuredAdvisorHeightChange}
          onSelectTarget={onSelectAdvisorTarget}
          onDismissCue={onDismissAdvisorCue}
          onToggleMute={onToggleAdvisorMute}
        />
      )}

      {showQuestCompass && (
        <CityCollapsibleQuestCompassWidget
          quests={quests}
          activeQuest={activeQuest}
          completedCount={completedQuestsCount}
          totalCount={totalQuestsCount}
          progressPct={questProgressPct}
          fromPos={questOriginPos}
          isMuted={isQuestAudioMuted}
          isMobile={isMobile}
          isCollapsed={isQuestCollapsed}
          topOffsetPx={questTopPx}
          maxWidthPx={sideCardMaxWidthPx}
          chipMaxWidthPx={sideChipMaxWidthPx}
          language={language}
          onToggleCollapse={onToggleQuestCollapse}
          onCollapse={onCollapseQuest}
          onMeasuredHeightChange={onMeasuredQuestHeightChange}
          onFocusQuest={onFocusQuest}
        />
      )}
    </>
  );
};

export { Minimize2 as CityWidgetCollapseIcon };

export default CitySideWidgets;
