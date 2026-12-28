/**
 * Live 3D Building Interior Modal — Unified for ALL 7 base city buildings + 11 profession workshops
 *
 * - Renders `BuildingInterior3D` directly inside the existing `React.lazy` chunk of this modal
 *   so the main entry bundle (`index-*.js`) does not grow.
 * - Consumes `buildBuildingInteriorProfile` (pure offline AI engine) so every building opens
 *   immediately offline — even without a worker snapshot — with dynamic resource-reactive props,
 *   5 unique Persian workflow stages, and a live advancing progress bar (never stuck at 0%).
 * - Strictly RTL (`dir="rtl"`), zero `overflow-x` at `360px–430px`, NO heavy `backdrop-filter`,
 *   `>= 44px × 44px` touch targets, `safe-area-inset-*`, `useHardwareBackDismiss`, and deterministic
 *   `client.exitWorkshop()` cleanup on close/unmount.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Anvil,
  ArrowUpCircle,
  BookOpen,
  CheckCircle2,
  Coins,
  Compass,
  DoorOpen,
  Flame,
  GraduationCap,
  Hammer,
  HeartPulse,
  Palette,
  Pickaxe,
  Shield,
  Sparkles,
  Waves,
  X,
} from 'lucide-react';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import { getProfessionWorkplaceCycleYieldAtLevel } from '../utils/mainHouseProgressionEngine';
import { getWorkplaceInteriorTheme, type WorkplaceInteriorTheme } from '../utils/workplaceInteriorThemes';
import {
  buildBuildingInteriorProfile,
  type BuildingInteriorGameContext,
} from '../utils/buildingInteriorAiEngine';
import { WORKSHOP_INTERIOR_UI_FA } from '../utils/takvinAi/takvinAiNarrativeDictionary';
import type { TakvinAiWorkerClient } from '../utils/takvinAi/takvinAiWorkerClient';
import type { WorkshopInteriorSnapshot } from '../utils/takvinAi/types';
import {
  BuildingInterior3D,
  type BuildingInteriorSimSnapshot,
} from './BuildingInterior3D';

function renderThemeIcon(
  canonicalKey: string,
  iconKey: WorkplaceInteriorTheme['iconKey'] | undefined,
): React.ReactNode {
  if (canonicalKey === 'barracks') return <Shield className="w-4 h-4" aria-hidden="true" />;
  if (canonicalKey === 'warehouse') return <Coins className="w-4 h-4" aria-hidden="true" />;
  if (canonicalKey === 'town_hall') return <Sparkles className="w-4 h-4" aria-hidden="true" />;
  switch (iconKey) {
    case 'flame':
      return <Flame className="w-4 h-4" aria-hidden="true" />;
    case 'anvil':
      return <Anvil className="w-4 h-4" aria-hidden="true" />;
    case 'coins':
      return <Coins className="w-4 h-4" aria-hidden="true" />;
    case 'waves':
      return <Waves className="w-4 h-4" aria-hidden="true" />;
    case 'pickaxe':
      return <Pickaxe className="w-4 h-4" aria-hidden="true" />;
    case 'book':
      return <BookOpen className="w-4 h-4" aria-hidden="true" />;
    case 'graduation':
      return <GraduationCap className="w-4 h-4" aria-hidden="true" />;
    case 'compass':
      return <Compass className="w-4 h-4" aria-hidden="true" />;
    case 'heart':
      return <HeartPulse className="w-4 h-4" aria-hidden="true" />;
    case 'palette':
      return <Palette className="w-4 h-4" aria-hidden="true" />;
    case 'hammer':
    default:
      return <Hammer className="w-4 h-4" aria-hidden="true" />;
  }
}

export interface WorkshopInteriorTarget {
  readonly workshopId: string;
  readonly buildingKind: string;
  readonly workshopLevel: number;
  readonly titleFa?: string;
}

export interface WorkshopInteriorModalProps {
  readonly isOpen: boolean;
  readonly target: WorkshopInteriorTarget | null;
  readonly saveId: string;
  readonly realmId: string;
  readonly clientRef: React.RefObject<TakvinAiWorkerClient | null>;
  readonly onClose: () => void;
  /** Optional live city state powering offline AI warehouse stock, barracks soldiers & advisor report */
  readonly interiorContext?: BuildingInteriorGameContext;
  /** Optional upgrade handler displayed inside the modal footer */
  readonly onUpgrade?: (buildingKind: string) => void;
  /** Optional direct snapshot prop for pure rendering tests / previews */
  readonly snapshotOverride?: WorkshopInteriorSnapshot | null;
}

function toFaDigits(value: number): string {
  if (!Number.isFinite(value)) return '۰';
  return Math.max(0, Math.round(value)).toLocaleString('fa-IR');
}

function toFaPercent(value: number): string {
  const pct = Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value * 100))) : 0;
  return `${pct.toLocaleString('fa-IR')}٪`;
}

const stopPropagation = (event: React.SyntheticEvent<HTMLElement>): void => {
  event.stopPropagation();
};

export const WorkshopInteriorModal: React.FC<WorkshopInteriorModalProps> = ({
  isOpen,
  target,
  saveId,
  realmId,
  clientRef,
  onClose,
  interiorContext,
  onUpgrade,
  snapshotOverride = null,
}) => {
  const [workerSnapshot, setWorkerSnapshot] = useState<WorkshopInteriorSnapshot | null>(
    snapshotOverride ?? null,
  );
  const [simSnapshot, setSimSnapshot] = useState<BuildingInteriorSimSnapshot | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);

  const active = Boolean(isOpen && target);

  // Detect reduced motion preference safely
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setPrefersReducedMotion(event.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  const handleClose = useCallback(() => {
    const client = clientRef.current;
    if (client && !client.isDisposed()) {
      void client.exitWorkshop();
    }
    setWorkerSnapshot(null);
    setSimSnapshot(null);
    onClose();
  }, [clientRef, onClose]);

  useHardwareBackDismiss(active, handleClose, {
    id: 'workshop-interior-modal',
    priority: 25,
    labelFa: WORKSHOP_INTERIOR_UI_FA.exitButton,
  });

  // Escape key dismissal
  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [active, handleClose]);

  // Worker subscription for workshops (non-blocking: offline 3D interior always renders immediately)
  useEffect(() => {
    if (snapshotOverride) {
      setWorkerSnapshot(snapshotOverride);
      return;
    }
    if (!active || !target) {
      setWorkerSnapshot(null);
      return;
    }

    let cancelled = false;
    const client = clientRef.current;
    if (!client || client.isDisposed()) {
      return;
    }

    const unsubscribe = client.subscribeWorkshopSnapshot((nextSnap) => {
      if (cancelled) return;
      setWorkerSnapshot(nextSnap ?? null);
    });

    void client
      .enterWorkshop(target.workshopId, target.buildingKind, target.workshopLevel)
      .then((initialSnap) => {
        if (!cancelled) {
          setWorkerSnapshot(initialSnap);
        }
      })
      .catch(() => {
        // Offline-first: 3D interior continues running smoothly from local AI profile
      });

    return () => {
      cancelled = true;
      unsubscribe();
      if (!client.isDisposed()) {
        void client.exitWorkshop();
      }
    };
  }, [
    active,
    target?.workshopId,
    target?.buildingKind,
    target?.workshopLevel,
    saveId,
    realmId,
    clientRef,
    snapshotOverride,
  ]);

  const resolvedLevel = Math.max(1, workerSnapshot?.workshopLevel ?? target?.workshopLevel ?? 1);
  const gold = interiorContext?.gold;
  const energy = interiorContext?.energy;
  const wisdom = interiorContext?.wisdom;
  const population = interiorContext?.population;
  const soldiers = interiorContext?.soldiers;
  const moralePctCtx = interiorContext?.moralePct;
  const crisisActive = interiorContext?.crisisActive;
  const crisisTitleFa = interiorContext?.crisisTitleFa;

  const profile = useMemo(() => {
    if (!target) return null;
    return buildBuildingInteriorProfile(target.buildingKind, resolvedLevel, {
      gold,
      energy,
      wisdom,
      population,
      soldiers,
      moralePct: moralePctCtx,
      crisisActive,
      crisisTitleFa,
      workshopLevel: resolvedLevel,
    });
  }, [
    target?.buildingKind,
    resolvedLevel,
    gold,
    energy,
    wisdom,
    population,
    soldiers,
    moralePctCtx,
    crisisActive,
    crisisTitleFa,
  ]);

  const handleSimSnapshot = useCallback((next: BuildingInteriorSimSnapshot) => {
    setSimSnapshot(next);
  }, []);

  if (!active || !target || !profile) {
    return null;
  }

  const workplaceTheme = getWorkplaceInteriorTheme(target.buildingKind);
  const levelYield = workplaceTheme
    ? getProfessionWorkplaceCycleYieldAtLevel(workplaceTheme.buildingKey, resolvedLevel)
    : null;
  const yieldBadges: string[] = [];
  if (levelYield) {
    if (levelYield.goldPerCycle > 0) yieldBadges.push(`+${toFaDigits(levelYield.goldPerCycle)} طلا`);
    if (levelYield.energyRate > 0) yieldBadges.push(`+${toFaDigits(levelYield.energyRate)} انرژی`);
    if (levelYield.powerRate > 0) yieldBadges.push(`+${toFaDigits(levelYield.powerRate)} توان`);
    if (levelYield.wisdomRate > 0) yieldBadges.push(`+${toFaDigits(levelYield.wisdomRate)} دانش`);
    if (levelYield.populationRate > 0) yieldBadges.push(`+${toFaDigits(levelYield.populationRate)} جمعیت`);
    if (levelYield.waterCoveragePerCycle > 0) {
      yieldBadges.push(`+${levelYield.waterCoveragePerCycle.toLocaleString('fa-IR')}٪ آب`);
    }
  }

  const headerTitle =
    target.titleFa && target.titleFa.trim().length > 0
      ? target.titleFa.trim()
      : profile.titleFa;

  // Live progress always comes from the advancing 3D sim (falls back to worker if ahead; never stuck at 0%)
  const liveStageIndex = simSnapshot?.stageIndex ?? 0;
  const liveStageProgress = simSnapshot?.stageProgress ?? 0.14;
  const liveOverallProgress = Math.max(
    simSnapshot?.overallProgress ?? 0.05,
    workerSnapshot?.overallProgress ?? 0,
  );
  const liveStageLabelFa =
    simSnapshot?.activeStageLabelFa ?? profile.stages[liveStageIndex]?.labelFa ?? profile.stages[0].labelFa;
  const liveToolFa =
    simSnapshot?.activeToolFa ?? profile.stations[liveStageIndex]?.toolFa ?? profile.stations[0].toolFa;
  const completedCount =
    (simSnapshot?.completedItemsCount ?? 0) + (workerSnapshot?.completedItemsCount ?? 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={headerTitle}
      dir="rtl"
      className="fixed inset-0 z-[92] flex items-center justify-center bg-black/88 p-2 sm:p-3 overflow-y-auto overflow-x-hidden overscroll-contain pt-[max(env(safe-area-inset-top),10px)] pb-[max(env(safe-area-inset-bottom),10px)]"
      onPointerDown={stopPropagation}
      onTouchStart={stopPropagation}
      onWheel={stopPropagation}
      onClick={handleClose}
    >
      <div
        className={`w-full max-w-[440px] max-h-[94dvh] my-auto flex flex-col overflow-hidden rounded-2xl border-2 bg-[#0d1122] text-slate-100 shadow-[0_24px_64px_rgba(0,0,0,0.92)] ${
          workplaceTheme?.borderAccentCls ?? 'border-amber-400/60'
        }`}
        onClick={stopPropagation}
      >
        {/* سرصفحه فشرده بدون بریدگی متن */}
        <div
          className={`flex items-center justify-between gap-2 px-3 py-2.5 border-b border-white/10 shrink-0 ${
            workplaceTheme?.headerBgCls ?? 'bg-[#151a33]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                workplaceTheme?.badgeCls ?? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
              }`}
            >
              {renderThemeIcon(profile.canonicalKey, workplaceTheme?.iconKey)}
            </div>
            <div className="min-w-0">
              <h2 className="text-[13.5px] sm:text-sm font-extrabold text-white leading-tight break-words">
                {headerTitle}
              </h2>
              <p className="text-[10.5px] text-amber-200/95 leading-snug">
                {profile.workerRoleFa} · سطح{' '}
                <span className="tabular-nums font-bold">{toFaDigits(resolvedLevel)}</span>
                {profile.canonicalKey === 'barracks' && profile.activeSoldiersInside > 0
                  ? ` · ${toFaDigits(profile.activeSoldiersInside)} سرباز`
                  : ''}
                {profile.canonicalKey === 'warehouse'
                  ? ` · ${toFaDigits(profile.dynamicStockCount)} محموله`
                  : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleClose();
            }}
            aria-label={WORKSHOP_INTERIOR_UI_FA.exitButton}
            className="min-w-[44px] min-h-[44px] w-11 h-11 inline-flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* صحنه سه‌بعدی داخلی (بیش از ۵۵٪ ارتفاع نمای مودال) */}
        <div className="relative flex-1 min-h-[275px] h-[48dvh] max-h-[430px] w-full p-2 pb-1.5 bg-[#0a0e1a]">
          <BuildingInterior3D
            profile={profile}
            prefersReducedMotion={prefersReducedMotion}
            onSimSnapshot={handleSimSnapshot}
            className="w-full h-full"
          />

          {/* نشانگر کوچک وضعیت هوش آفلاین در گوشه بالا */}
          <div className="pointer-events-none absolute top-3.5 right-3.5 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-[#0f1629]/92 px-2 py-1 text-[10px] font-bold text-amber-200">
            <Sparkles className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
            <span>{profile.aiMoodBadgeFa}</span>
            <span className="text-emerald-300 tabular-nums">
              {toFaDigits(profile.aiEfficiencyPct)}٪
            </span>
          </div>

          {/* نشانگر کوچک چرخش دوربین */}
          <div className="pointer-events-none absolute bottom-3 left-3.5 rounded-lg border border-white/15 bg-[#0f1629]/88 px-2 py-0.5 text-[9.5px] font-semibold text-slate-300">
            برای چرخش اتاق بکشید
          </div>
        </div>

        {/* پنل فشرده HUD پایین (بدون backdrop-filter سنگین) */}
        <div className="shrink-0 overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-3 pt-2 space-y-2 border-t border-white/10 bg-[#10152a]">
          {/* گزارش کوتاه هوش مصنوعی آفلاین */}
          <p className="rounded-xl border border-cyan-500/30 bg-[#142038] px-2.5 py-2 text-[11px] font-semibold text-cyan-100 leading-relaxed">
            {profile.aiReportFa}
          </p>

          {/* نوار پیشرفت زنده ۵ مرحله‌ای */}
          <div className="rounded-xl border border-slate-700/80 bg-[#151b32] p-2.5 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-100 leading-snug min-w-0">
                مرحله {toFaDigits(liveStageIndex + 1)}/{toFaDigits(profile.stages.length)}:{' '}
                {liveStageLabelFa}
              </span>
              <span className="font-extrabold text-amber-300 tabular-nums shrink-0">
                {toFaPercent(liveStageProgress)}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${Math.max(4, Math.min(100, Math.round(liveStageProgress * 100)))}%` }}
                className={`h-full rounded-full bg-gradient-to-l from-amber-300 to-orange-500 ${
                  prefersReducedMotion ? '' : 'transition-[width] duration-300 ease-out'
                }`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-0.5 text-[10.5px] text-slate-300">
              <span>
                ابزار: <strong className="text-amber-200">{liveToolFa}</strong>
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-300 font-bold tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>کل چرخه: {toFaPercent(liveOverallProgress)}</span>
              </span>
              {completedCount > 0 && (
                <span className="text-cyan-200 font-bold tabular-nums">
                  تکمیل: {toFaDigits(completedCount)}
                </span>
              )}
            </div>

            {yieldBadges.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {yieldBadges.map((b) => (
                  <span
                    key={b}
                    className="rounded-md bg-slate-900 border border-white/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200"
                  >
                    {b}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* دکمه‌های اقدام (حداقل 44px لمسی) */}
          <div className={`grid gap-2 ${onUpgrade ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {onUpgrade && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpgrade(profile.canonicalKey);
                }}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/55 bg-emerald-600/25 hover:bg-emerald-600/35 text-emerald-100 font-extrabold text-xs px-3 py-2 transition-colors cursor-pointer"
              >
                <ArrowUpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>ارتقای بنا</span>
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleClose();
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs px-3 py-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
            >
              <DoorOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>خروج به شهر</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WorkshopInteriorModal;
