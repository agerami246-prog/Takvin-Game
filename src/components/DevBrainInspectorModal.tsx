import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Globe2,
  Pause,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Shield,
  ShieldAlert,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import { signDirective } from '../utils/takvinAi/prngAndSecurity';
import {
  saveAiBrainToStorage,
  type TakvinGenesisAI,
} from '../utils/takvinAi/takvinAiCoreEngine';
import type { TakvinAiWorkerClient } from '../utils/takvinAi/takvinAiWorkerClient';
import {
  DEV_META_DIM_LABELS_FA,
  translateAiActionFa,
  translateChronicleArcStageFa,
  translateChronicleArcTypeFa,
  translateChronicleEventFa,
  translateClimateFa,
  translateCraftingStageFa,
  translateCulturalTendencyFa,
  translateDevTraceCategoryFa,
  translateDevTraceEventFa,
  translateDevTraceMetaLabelFa,
  translateDevTraceReasonFa,
  translateDiplomacyStanceFa,
  translateDomesticResourceFa,
  translateFaunaBehaviorFa,
  translateFaunaSpeciesFa,
  translateMythicalCatalystFa,
  translateMythicalStateFa,
  translateSchoolFa,
  translateThermalTierFa,
  translateWeaponArchetypeFa,
  translateWeaponItemFa,
  translateWeaponMaterialFa,
  translateWeaponTierFa,
  translateWorkshopStationFa,
  translateWorkshopToolFa,
  translateWorkshopTypeFa,
  translateWorkshopWorkerStateFa,
} from '../utils/takvinAi/takvinAiNarrativeDictionary';
import type {
  AiDirective,
  AiDirectiveType,
  CulturalTendencyKey,
  DevInspectorSnapshot,
  DevTraceEvent,
} from '../utils/takvinAi/types';

export interface DevBrainInspectorModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly brain?: TakvinGenesisAI | null;
  readonly clientRef?: React.RefObject<TakvinAiWorkerClient | null>;
  readonly integrityRecovered?: boolean;
  readonly allowLocalGm?: boolean;
}

type InspectorTabId = 'timeline' | 'diplomacy' | 'world' | 'health';
type TraceFilterId = 'all' | 'core_crisis' | 'climate' | 'diplomacy_chronicle' | 'fauna_workshop';

const EVOLUTION_RATES: readonly number[] = Object.freeze([0.5, 1.0, 2.0, 3.0]);

const CULTURAL_KEYS: readonly CulturalTendencyKey[] = Object.freeze([
  'desert_engineering',
  'maritime_trade',
  'alpine_resilience',
  'volcanic_forging',
  'origin_mysticism',
]);

const TRACE_FILTERS: readonly { readonly id: TraceFilterId; readonly labelFa: string }[] =
  Object.freeze([
    { id: 'all', labelFa: 'همه' },
    { id: 'core_crisis', labelFa: 'بحران و هسته' },
    { id: 'climate', labelFa: 'اقلیم' },
    { id: 'diplomacy_chronicle', labelFa: 'دیپلماسی و روایت' },
    { id: 'fauna_workshop', labelFa: 'موجودات و کارگاه' },
  ]);

const CATEGORY_BADGE_CLASS: Readonly<Record<DevTraceEvent['category'], string>> = Object.freeze({
  core_crisis: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
  climate: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
  diplomacy: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  chronicle: 'border-fuchsia-400/40 bg-fuchsia-500/15 text-fuchsia-200',
  fauna_weapons: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
  workshop: 'border-orange-400/40 bg-orange-500/15 text-orange-200',
});

const stopPropagation = (event: React.SyntheticEvent<HTMLElement>): void => {
  event.stopPropagation();
};

function createLocalGmDirective(
  type: AiDirectiveType,
  payload: AiDirective['payload'],
  nowMs: number,
  seq: number,
): AiDirective {
  const unsigned: Omit<AiDirective, 'signature'> = {
    directiveId: `local_gm_${type}_${nowMs}_${seq}`,
    type,
    issuedAtMs: nowMs,
    expiresAtMs: nowMs + 60_000,
    payload,
    issuer: 'local_gm',
    source: 'local_gm',
  };
  return {
    ...unsigned,
    signature: signDirective(unsigned),
  };
}

function matchesTraceFilter(category: DevTraceEvent['category'], filter: TraceFilterId): boolean {
  if (filter === 'all') return true;
  if (filter === 'core_crisis') return category === 'core_crisis';
  if (filter === 'climate') return category === 'climate';
  if (filter === 'diplomacy_chronicle') return category === 'diplomacy' || category === 'chronicle';
  return category === 'fauna_weapons' || category === 'workshop';
}

function formatNumberFa(val: number, digits = 2): string {
  if (!Number.isFinite(val)) return '۰';
  return val.toLocaleString('fa-IR', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits === 0 ? 0 : undefined,
  });
}

function formatPercentFa(val: number): string {
  if (!Number.isFinite(val)) return '۰٪';
  return `${Math.round(Math.max(0, Math.min(1, val)) * 100).toLocaleString('fa-IR')}٪`;
}

/**
 * Strictly Dev-Only Live Observability Dashboard for all 6 phases of TakvinGenesisAI.
 * Hard-locked behind `import.meta.env.DEV` and loaded lazily in `GamePage.tsx` so
 * Vite completely strips this module from production `dist/` bundles.
 */
export const DevBrainInspectorModal: React.FC<DevBrainInspectorModalProps> = ({
  isOpen,
  onClose,
  brain = null,
  clientRef,
  integrityRecovered = false,
  allowLocalGm = false,
}) => {
  const isDevAuthorized = Boolean(import.meta.env.DEV);
  const canExecuteLocalGm = isDevAuthorized && Boolean(allowLocalGm);
  const active = isDevAuthorized && isOpen;

  const [activeTab, setActiveTab] = useState<InspectorTabId>('timeline');
  const [traceFilter, setTraceFilter] = useState<TraceFilterId>('all');
  const [snapshot, setSnapshot] = useState<DevInspectorSnapshot | null>(null);
  const [commandStatusFa, setCommandStatusFa] = useState<string>('');
  const [copyStatusFa, setCopyStatusFa] = useState<string>('');
  const [fallbackJsonText, setFallbackJsonText] = useState<string | null>(null);
  const [seqCounter, setSeqCounter] = useState<number>(1);

  useHardwareBackDismiss(active, onClose, {
    id: 'dev-brain-inspector-modal',
    priority: 98,
    labelFa: 'داشبورد زنده هوش مصنوعی',
  });

  const refreshDirect = useCallback(async () => {
    if (!isDevAuthorized) return;
    const client = clientRef?.current ?? null;
    if (client && !client.isDisposed()) {
      try {
        const snap = await client.inspect();
        setSnapshot(snap);
      } catch {
        // Keep last valid snapshot if worker is transitioning
      }
      return;
    }
    if (brain) {
      setSnapshot(brain.getDevInspectorSnapshot());
    } else {
      setSnapshot(null);
    }
  }, [isDevAuthorized, clientRef, brain]);

  // Enable Dev Trace ONLY while modal is open; disable immediately on close/unmount.
  useEffect(() => {
    if (!active) {
      setSnapshot(null);
      setFallbackJsonText(null);
      return;
    }

    const client = clientRef?.current ?? null;
    let unsubscribe: (() => void) | null = null;
    let cancelled = false;

    if (client && !client.isDisposed()) {
      unsubscribe = client.subscribeDevTrace((nextSnap) => {
        if (!cancelled && nextSnap) {
          setSnapshot(nextSnap);
        }
      });
      void client
        .setDevTraceEnabled(true)
        .then(() => {
          if (!cancelled) void refreshDirect();
        })
        .catch(() => {
          // Non-fatal in dev mode
        });
    } else if (brain) {
      brain.setDevTraceEnabled(true);
      setSnapshot(brain.getDevInspectorSnapshot());
    }

    const timer = window.setInterval(() => {
      if (!cancelled) void refreshDirect();
    }, 800);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (unsubscribe) unsubscribe();
      if (client && !client.isDisposed()) {
        void client.setDevTraceEnabled(false);
      } else if (brain) {
        brain.setDevTraceEnabled(false);
      }
    };
  }, [active, clientRef, brain, refreshDirect]);

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [active, onClose]);

  const handleClearTrace = useCallback(async () => {
    const client = clientRef?.current ?? null;
    if (client && !client.isDisposed()) {
      await client.clearDevTrace();
      await refreshDirect();
      return;
    }
    if (brain) {
      brain.clearDevTrace();
      setSnapshot(brain.getDevInspectorSnapshot());
    }
  }, [clientRef, brain, refreshDirect]);

  const dispatchLocalGm = useCallback(
    async (type: AiDirectiveType, payload: AiDirective['payload'], labelFa: string) => {
      if (!canExecuteLocalGm) {
        setCommandStatusFa('دسترسی فرمان آزمایشی غیرفعال است.');
        return;
      }
      const nowMs = Date.now();
      const nextSeq = seqCounter + 1;
      setSeqCounter(nextSeq);
      const directive = createLocalGmDirective(type, payload, nowMs, nextSeq);

      const client = clientRef?.current ?? null;
      if (client && !client.isDisposed()) {
        try {
          const res = await client.applyRemoteDirective(directive, nowMs);
          setCommandStatusFa(
            res.ok
              ? `انجام شد: ${labelFa}`
              : `رد شد: ${labelFa}`,
          );
          await refreshDirect();
        } catch {
          setCommandStatusFa(`خطا در اجرای ${labelFa}`);
        }
        return;
      }

      if (!brain) {
        setCommandStatusFa('هسته هوش مصنوعی در دسترس نیست.');
        return;
      }
      const res = brain.applyDirective(directive, nowMs);
      if (res.ok) {
        saveAiBrainToStorage(brain);
        setCommandStatusFa(`انجام شد: ${labelFa}`);
      } else {
        setCommandStatusFa(`رد شد: ${labelFa}`);
      }
      await refreshDirect();
    },
    [canExecuteLocalGm, clientRef, brain, seqCounter, refreshDirect],
  );

  const handleRollback = useCallback(async () => {
    if (!canExecuteLocalGm) return;
    const client = clientRef?.current ?? null;
    if (client && !client.isDisposed()) {
      const ok = await client.rollbackLastDirective();
      setCommandStatusFa(
        ok ? 'وضعیت به پیش از آخرین فرمان بازگردانده شد.' : 'نقطه بازگشتی موجود نیست.',
      );
      await refreshDirect();
      return;
    }
    if (!brain) return;
    const ok = brain.rollbackLastDirective();
    if (ok) {
      saveAiBrainToStorage(brain);
      setCommandStatusFa('وضعیت به پیش از آخرین فرمان بازگردانده شد.');
    } else {
      setCommandStatusFa('نقطه بازگشتی موجود نیست.');
    }
    await refreshDirect();
  }, [canExecuteLocalGm, clientRef, brain, refreshDirect]);

  const handleCopyJsonReport = useCallback(async () => {
    if (!snapshot) return;
    const client = clientRef?.current ?? null;
    const stats = client && !client.isDisposed() ? client.getStats() : null;
    const payload = {
      capturedAtIso: new Date().toISOString(),
      integrityRecovered,
      workerStats: stats,
      snapshot,
    };
    const jsonText = JSON.stringify(payload, null, 2);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(jsonText);
        setFallbackJsonText(null);
        setCopyStatusFa('گزارش جامع با موفقیت در حافظه کپی شد.');
      } else {
        setFallbackJsonText(jsonText);
        setCopyStatusFa('کپی خودکار در دسترس نیست؛ متن گزارش در کادر زیر آماده است.');
      }
    } catch {
      setFallbackJsonText(jsonText);
      setCopyStatusFa('کپی خودکار انجام نشد؛ متن گزارش را به‌صورت دستی کپی کنید.');
    }
    window.setTimeout(() => setCopyStatusFa(''), 4000);
  }, [snapshot, clientRef, integrityRecovered]);

  const filteredEvents = useMemo(() => {
    const events = snapshot?.devTraceEvents ?? [];
    if (traceFilter === 'all') return events;
    return events.filter((ev) => matchesTraceFilter(ev.category, traceFilter));
  }, [snapshot?.devTraceEvents, traceFilter]);

  if (!isDevAuthorized || !isOpen) {
    return null;
  }

  const clientStats =
    clientRef?.current && !clientRef.current.isDisposed()
      ? clientRef.current.getStats()
      : null;

  const dominantClimate = translateClimateFa(snapshot?.dominantClimateId ?? 7);
  const culturalMemory = snapshot?.culturalMemory;
  const factions = snapshot?.factions ?? [];
  const activeArcs = snapshot?.activeArcs ?? [];
  const chronicleEntries = snapshot?.chronicleEntries ?? [];
  const faunaSummary = snapshot?.faunaSummary;
  const weaponSummary = snapshot?.weaponDoctrineSummary;
  const weaponDoctrines = snapshot?.weaponDoctrines ?? [];
  const workshopSnap = snapshot?.workshopInteriorSnapshot;

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="داشبورد رصد زنده هوش مصنوعی تکوین"
      onClick={onClose}
      onPointerDown={stopPropagation}
      onWheel={stopPropagation}
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/80 p-2 backdrop-blur-sm sm:p-4"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
      }}
    >
      <div
        onClick={stopPropagation}
        className="flex max-h-[90vh] w-full max-w-[780px] flex-col overflow-hidden rounded-2xl border border-cyan-400/40 bg-[#060d1b] text-xs text-slate-100 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-900/95 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <Activity className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-cyan-100">
                داشبورد زنده هوش مصنوعی «تکوین»
              </div>
              <div className="text-[10px] text-amber-200/90">
                ابزار ویژه محیط توسعه — کاملاً حذف‌شده از نسخه نهایی
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2 py-1 text-[10px] font-bold text-emerald-200 sm:inline-flex">
              {snapshot?.killSwitchActive
                ? 'کلید اضطراری فعال'
                : snapshot?.evolutionPaused
                  ? 'تکامل متوقف'
                  : 'پایش زنده فعال'}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن داشبورد سازنده"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 4 Tabs */}
        <div
          role="tablist"
          aria-label="بخش‌های داشبورد هوش مصنوعی"
          className="grid grid-cols-2 gap-1.5 border-b border-white/10 bg-slate-900/75 p-2 sm:grid-cols-4"
        >
          {(
            [
              { id: 'timeline', label: 'خط زمان زنده', Icon: Activity },
              { id: 'diplomacy', label: 'دیپلماسی و وقایع‌نامه', Icon: ScrollText },
              { id: 'world', label: 'اقلیم، موجودات و سلاح‌ها', Icon: Globe2 },
              { id: 'health', label: 'سلامت هسته و گزارش', Icon: Shield },
            ] as const
          ).map(({ id, label, Icon }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(id)}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-[11px] font-bold transition-colors ${
                  selected
                    ? 'border-cyan-300/70 bg-cyan-500/20 text-cyan-100'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div
          style={{ overscrollBehavior: 'contain' }}
          className="flex-1 space-y-3 overflow-y-auto p-3.5"
        >
          {!snapshot ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-center text-amber-100">
              در حال دریافت نخستین گزارش از هسته هوش مصنوعی…
            </div>
          ) : (
            <>
              {/* TAB 1: LIVE TIMELINE */}
              {activeTab === 'timeline' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-2">
                    <div className="flex flex-wrap gap-1.5">
                      {TRACE_FILTERS.map((f) => {
                        const selected = traceFilter === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setTraceFilter(f.id)}
                            className={`min-h-[44px] rounded-xl border px-2.5 text-[11px] font-bold ${
                              selected
                                ? 'border-cyan-300/70 bg-cyan-500/25 text-cyan-100'
                                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            {f.labelFa}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleClearTrace()}
                      className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 text-[11px] font-bold text-rose-100 hover:bg-rose-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>پاک‌سازی فید</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between px-1 text-[11px] text-slate-400">
                    <span>
                      رویدادهای ثبت‌شده: {formatNumberFa(filteredEvents.length, 0)} از{' '}
                      {formatNumberFa(snapshot.devTraceEvents?.length ?? 0, 0)} (سقف ۴۰ رویداد اخیر)
                    </span>
                    <span>تیک فعلی: {formatNumberFa(snapshot.totalTicks, 0)}</span>
                  </div>

                  {filteredEvents.length === 0 ? (
                    <div className="rounded-xl border border-white/10 bg-slate-900/50 p-6 text-center text-slate-300">
                      هنوز تصمیمی در این دسته ثبت نشده است. با ادامه تیک‌های بازی، رویدادهای زنده اینجا ظاهر می‌شوند.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredEvents.map((ev) => (
                        <div
                          key={`${ev.seq}_${ev.tickIndex}`}
                          className="rounded-xl border border-white/10 bg-slate-900/75 p-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${
                                  CATEGORY_BADGE_CLASS[ev.category] ??
                                  CATEGORY_BADGE_CLASS.core_crisis
                                }`}
                              >
                                {translateDevTraceCategoryFa(ev.category)}
                              </span>
                              <span className="font-bold text-slate-100">
                                {translateDevTraceEventFa(ev.eventKey)}
                              </span>
                            </div>
                            <span className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] text-cyan-200 tabular-nums">
                              تیک {formatNumberFa(ev.tickIndex, 0)}
                            </span>
                          </div>
                          <div className="mt-1.5 text-[11px] text-slate-300">
                            <span className="text-slate-400">دلیل تصمیم: </span>
                            <span className="font-medium text-amber-200">
                              {translateDevTraceReasonFa(ev.reasonKey)}
                            </span>
                          </div>
                          {ev.numericMeta && Object.keys(ev.numericMeta).length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {Object.entries(ev.numericMeta).map(([metaKey, metaVal]) => (
                                <span
                                  key={metaKey}
                                  className="rounded-md border border-white/10 bg-slate-950/80 px-2 py-0.5 text-[10px] text-slate-300 tabular-nums"
                                >
                                  {translateDevTraceMetaLabelFa(metaKey)}:{' '}
                                  <strong className="text-cyan-200">
                                    {formatNumberFa(metaVal, 2)}
                                  </strong>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: DIPLOMACY & CHRONICLE */}
              {activeTab === 'diplomacy' && (
                <div className="space-y-3">
                  {/* Story Yield Banner */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 ${
                      snapshot.storyYieldActive
                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-100'
                        : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-100'
                    }`}
                  >
                    <div className="font-bold">
                      وضعیت احترام به داستان اصلی:{' '}
                      {snapshot.storyYieldActive
                        ? 'توقف موقت رویدادهای جانبی فعال است'
                        : 'آزاد و آماده ارزیابی رویدادها'}
                    </div>
                    <div className="text-[11px] tabular-nums">
                      نسبت جنگ: {formatPercentFa(snapshot.warRelationRatio ?? 0)} | جناح‌های فعال:{' '}
                      {formatNumberFa(snapshot.activeFactionCount ?? factions.length, 0)}
                    </div>
                  </div>

                  {/* 6 Active Factions */}
                  <div className="rounded-xl border border-white/10 bg-slate-900/70 p-2.5">
                    <div className="mb-2 text-xs font-bold text-cyan-200">
                      وضعیت جناح‌های فعال ({formatNumberFa(factions.length, 0)})
                    </div>
                    {factions.length === 0 ? (
                      <div className="text-slate-400">داده‌ای برای جناح‌ها دریافت نشد.</div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {factions.map((fac, idx) => {
                          const stance = translateDiplomacyStanceFa(fac.playerStance);
                          const culture = translateCulturalTendencyFa(fac.culturalAffinity);
                          return (
                            <div
                              key={fac.factionId}
                              className="rounded-xl border border-white/10 bg-slate-950/70 p-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <span className="font-bold text-slate-100">
                                  جناح شماره {formatNumberFa(idx + 1, 0)} — مکتب{' '}
                                  {translateSchoolFa(fac.preferredSchool)}
                                </span>
                                {fac.storyProtected && (
                                  <span className="rounded-md border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                                    محافظت‌شده در داستان
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 text-[11px] text-cyan-200">
                                وضعیت روابط: {stance.titleFa}
                              </div>
                              <div className="mt-1 text-[10px] text-slate-400">
                                گرایش فرهنگی: {culture.titleFa}
                              </div>
                              <div className="mt-1.5 grid grid-cols-3 gap-1 text-[10px] text-slate-300 tabular-nums">
                                <div>قدرت: {formatPercentFa(fac.power)}</div>
                                <div>ثبات: {formatPercentFa(fac.stability)}</div>
                                <div>فرسایش: {formatPercentFa(fac.warExhaustion)}</div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Active Side Arcs */}
                  <div className="rounded-xl border border-white/10 bg-slate-900/70 p-2.5">
                    <div className="mb-2 text-xs font-bold text-fuchsia-200">
                      زنجیره‌های رویداد جانبی فعال ({formatNumberFa(activeArcs.length, 0)})
                    </div>
                    {activeArcs.length === 0 ? (
                      <div className="text-slate-400">
                        اکنون هیچ زنجیره رویداد جانبی فعالی در جریان نیست.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {activeArcs.map((arc) => {
                          const arcInfo = translateChronicleArcTypeFa(arc.arcType);
                          const currentStage = arc.stages[arc.currentStageIndex];
                          return (
                            <div
                              key={arc.arcId}
                              className="rounded-xl border border-fuchsia-400/25 bg-slate-950/75 p-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-fuchsia-100">{arcInfo.titleFa}</span>
                                <span className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] text-slate-300">
                                  {arc.status === 'waiting_story_yield'
                                    ? 'منتظر پایان داستان اصلی'
                                    : arc.status === 'completed'
                                      ? 'تکمیل‌شده'
                                      : 'در حال پیشروی'}
                                </span>
                              </div>
                              {currentStage && (
                                <div className="mt-1 text-[11px] text-slate-300">
                                  مرحله {formatNumberFa(arc.currentStageIndex + 1, 0)} از{' '}
                                  {formatNumberFa(arc.stages.length, 0)}:{' '}
                                  {translateChronicleArcStageFa(currentStage.roleKey)} (
                                  {formatPercentFa(
                                    currentStage.targetProgress > 0
                                      ? currentStage.progress / currentStage.targetProgress
                                      : 0,
                                  )}
                                  )
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Chronicle Ring Buffer (up to 24 entries) */}
                  <div className="rounded-xl border border-white/10 bg-slate-900/70 p-2.5">
                    <div className="mb-2 text-xs font-bold text-amber-200">
                      وقایع‌نامه زنده سیاره ({formatNumberFa(chronicleEntries.length, 0)} از ۲۴)
                    </div>
                    {chronicleEntries.length === 0 ? (
                      <div className="text-slate-400">هنوز واقعه‌ای در وقایع‌نامه ثبت نشده است.</div>
                    ) : (
                      <div className="space-y-1.5">
                        {[...chronicleEntries].reverse().map((entry) => {
                          const info = translateChronicleEventFa(entry.eventKey);
                          return (
                            <div
                              key={entry.entryId}
                              className="flex items-start justify-between gap-2 rounded-lg border border-white/5 bg-slate-950/60 p-2"
                            >
                              <div>
                                <div className="font-bold text-slate-100">{info.titleFa}</div>
                                <div className="text-[10px] text-slate-400">
                                  {info.descriptionFa}
                                </div>
                              </div>
                              <span className="shrink-0 rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-cyan-200 tabular-nums">
                                تیک {formatNumberFa(entry.tick, 0)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: CLIMATE, FAUNA & WEAPONS */}
              {activeTab === 'world' && (
                <div className="space-y-3">
                  {/* Dominant Climate */}
                  <div className="rounded-xl border border-emerald-400/30 bg-slate-900/75 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-emerald-200">
                        اقلیم غالب سیاره (از ۳۳ اقلیم): {dominantClimate.titleFa}
                      </span>
                      <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200 tabular-nums">
                        شناسه {formatNumberFa(snapshot.dominantClimateId ?? 0, 0)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-300">
                      {dominantClimate.descriptionFa}
                    </p>
                  </div>

                  {/* 5 Cultural Memory Tendencies */}
                  <div className="rounded-xl border border-white/10 bg-slate-900/70 p-2.5">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-cyan-200">
                        پنج گرایش حافظه فرهنگی نسل‌ها
                      </span>
                      {culturalMemory && (
                        <span className="text-[10px] text-slate-400">
                          نسل فرهنگی: {formatNumberFa(culturalMemory.generationCount, 0)} | بحران
                          پشت‌سرگذاشته: {formatNumberFa(culturalMemory.survivedCrisesCount, 0)}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {CULTURAL_KEYS.map((key) => {
                        const info = translateCulturalTendencyFa(key);
                        const val = culturalMemory ? culturalMemory[key] : 0;
                        const isDominant = culturalMemory?.dominantTendency === key;
                        return (
                          <div key={key} className="space-y-0.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span
                                className={
                                  isDominant ? 'font-bold text-amber-200' : 'text-slate-300'
                                }
                              >
                                {info.titleFa} {isDominant ? '(غالب)' : ''}
                              </span>
                              <span className="tabular-nums text-cyan-200">
                                {formatPercentFa(val)}
                              </span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                              <div
                                className={`h-full rounded-full ${
                                  isDominant ? 'bg-amber-400' : 'bg-cyan-400'
                                }`}
                                style={{ width: `${Math.round(Math.max(0, Math.min(1, val)) * 100)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3-Layer Living Fauna */}
                  <div className="rounded-xl border border-sky-400/30 bg-slate-900/70 p-2.5">
                    <div className="mb-2 text-xs font-bold text-sky-200">
                      بوم‌سازگان سه‌لایه موجودات زنده
                    </div>
                    {!faunaSummary ? (
                      <div className="text-slate-400">آمار موجودات هنوز بارگذاری نشده است.</div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <div className="rounded-xl border border-white/10 bg-slate-950/70 p-2.5">
                          <div className="text-[11px] font-bold text-emerald-200">
                            لایه اهلی و همزیست
                          </div>
                          <div className="mt-1 text-slate-100">
                            {translateFaunaSpeciesFa(faunaSummary.domesticSpeciesKey).titleFa}
                          </div>
                          <div className="mt-1 text-[10px] text-slate-400 tabular-nums">
                            جمعیت: {formatNumberFa(faunaSummary.domesticPop, 0)}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            رفتار: {translateFaunaBehaviorFa(faunaSummary.domesticBehavior).titleFa}
                          </div>
                          <div className="text-[10px] text-emerald-300">
                            بهره: {translateDomesticResourceFa(faunaSummary.domesticResourceKey)}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-slate-950/70 p-2.5">
                          <div className="text-[11px] font-bold text-amber-200">
                            لایه وحشی و بومی
                          </div>
                          <div className="mt-1 text-slate-100">
                            شکار: {translateFaunaSpeciesFa(faunaSummary.wildPreySpeciesKey).titleFa} (
                            {formatNumberFa(faunaSummary.wildPreyPop, 0)})
                          </div>
                          <div className="text-slate-100">
                            شکارچی:{' '}
                            {translateFaunaSpeciesFa(faunaSummary.wildPredatorSpeciesKey).titleFa} (
                            {formatNumberFa(faunaSummary.wildPredatorPop, 0)})
                          </div>
                          <div className="mt-1 text-[10px] text-slate-400">
                            رفتار: {translateFaunaBehaviorFa(faunaSummary.wildBehavior).titleFa}
                          </div>
                          <div className="text-[10px] text-amber-300 tabular-nums">
                            حملات مهارشده: {formatNumberFa(faunaSummary.blockedAttacksByGuard, 0)}
                          </div>
                        </div>

                        <div className="rounded-xl border border-fuchsia-400/30 bg-slate-950/70 p-2.5">
                          <div className="text-[11px] font-bold text-fuchsia-200">
                            لایه اسطوره‌ای
                          </div>
                          <div className="mt-1 text-slate-100">
                            {translateFaunaSpeciesFa(faunaSummary.mythicalPrimarySpeciesKey).titleFa}
                          </div>
                          <div className="mt-1 text-[10px] text-fuchsia-200">
                            وضعیت: {translateMythicalStateFa(faunaSummary.mythicalState)} (
                            {formatPercentFa(faunaSummary.mythicalAwakeningProgress)})
                          </div>
                          <div className="text-[10px] text-slate-400 tabular-nums">
                            تعداد بیدار: {formatNumberFa(faunaSummary.awakenedMythicalCount, 0)} از{' '}
                            {formatNumberFa(faunaSummary.mythicalCount, 0)}
                          </div>
                          <div className="text-[10px] text-amber-200">
                            کاتالیزور:{' '}
                            {faunaSummary.activeCatalystKey
                              ? translateMythicalCatalystFa(faunaSummary.activeCatalystKey).titleFa
                              : 'هنوز آزاد نشده'}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Race Weapon Doctrine */}
                  <div className="rounded-xl border border-white/10 bg-slate-900/70 p-2.5">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-orange-200">
                        دکترین تسلیحات نژادها
                      </span>
                      {weaponSummary && (
                        <span className="text-[10px] text-slate-300">
                          الگوی غالب: {translateWeaponArchetypeFa(weaponSummary.dominantArchetype).titleFa}{' '}
                          | اسطوره‌ساخت: {formatNumberFa(weaponSummary.mythicForgedCount, 0)}
                        </span>
                      )}
                    </div>
                    {weaponDoctrines.length === 0 ? (
                      <div className="text-slate-400">طرح تسلیحاتی فعالی ثبت نشده است.</div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {weaponDoctrines.map((doc) => (
                          <div
                            key={doc.doctrineId}
                            className="rounded-lg border border-white/10 bg-slate-950/70 p-2 text-[10px]"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-slate-100">
                                {translateWeaponItemFa(doc.weaponKey).titleFa}
                              </span>
                              <span className="rounded bg-white/5 px-1.5 py-0.5 text-amber-200">
                                {translateWeaponTierFa(doc.tier)}
                              </span>
                            </div>
                            <div className="mt-0.5 text-slate-400">
                              ماده: {translateWeaponMaterialFa(doc.materialKey)} | کارگاه:{' '}
                              {translateWorkshopTypeFa(doc.workshopType).titleFa}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Active Workshop Interior */}
                  <div className="rounded-xl border border-orange-400/30 bg-slate-900/70 p-2.5">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-orange-200">
                      <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>وضعیت لحظه‌ای کارگاه فعال</span>
                    </div>
                    {!workshopSnap ? (
                      <div className="text-[11px] text-slate-400">
                        اکنون هیچ کارگاهی در نمای داخلی باز نیست (حالت کلان کم‌مصرف فعال است).
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-3">
                        <div>
                          <span className="text-slate-400">نوع کارگاه: </span>
                          <strong>{translateWorkshopTypeFa(workshopSnap.workshopType).titleFa}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400">حالت کارگر: </span>
                          <strong>{translateWorkshopWorkerStateFa(workshopSnap.workerStateKey)}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400">ابزار: </span>
                          <strong>{translateWorkshopToolFa(workshopSnap.toolInHandKey)}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400">ایستگاه: </span>
                          <strong>
                            {translateWorkshopStationFa(
                              workshopSnap.currentStation,
                              workshopSnap.workshopType,
                            )}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">مرحله: </span>
                          <strong>{translateCraftingStageFa(workshopSnap.currentStageKey)}</strong>
                        </div>
                        <div className="tabular-nums">
                          <span className="text-slate-400">پیشرفت کل: </span>
                          <strong className="text-emerald-300">
                            {formatPercentFa(workshopSnap.overallProgress)}
                          </strong>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: CORE HEALTH & JSON REPORT */}
              {activeTab === 'health' && (
                <div className="space-y-3">
                  {/* Core Telemetry Grid */}
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-slate-900/75 p-3 text-[11px] sm:grid-cols-3">
                    <div>
                      <span className="text-slate-400">نسل تکامل: </span>
                      <strong className="text-emerald-300 tabular-nums">
                        {formatNumberFa(snapshot.generation, 0)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">تنوع ژنوم: </span>
                      <strong className="text-sky-300 tabular-nums">
                        {formatNumberFa(snapshot.diversityScore, 3)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">بهترین برازندگی: </span>
                      <strong className="text-emerald-200 tabular-nums">
                        {formatNumberFa(snapshot.bestFitness, 3)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">زمان تیک اخیر: </span>
                      <strong className="text-cyan-200 tabular-nums">
                        {formatNumberFa(snapshot.lastTickDurationMs ?? 0, 3)} میلی‌ثانیه
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">مکتب نسیان: </span>
                      <strong className="text-fuchsia-200">
                        {snapshot.nesyanSchoolLabelFa} ({formatPercentFa(snapshot.nesyanAdaptationScore)})
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">آستانه حرارتی: </span>
                      <strong className="text-amber-200">
                        {translateThermalTierFa(snapshot.thermalTier)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">حالت پردازشگر: </span>
                      <strong className="text-cyan-100">
                        {clientStats
                          ? clientStats.mode === 'worker'
                            ? 'پردازشگر پس‌زمینه فعال'
                            : 'حالت جایگزین داخلی'
                          : 'اتصال مستقیم هسته'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">دوره نشست: </span>
                      <strong className="tabular-nums text-slate-100">
                        {formatNumberFa(clientStats?.sessionEpoch ?? 0, 0)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">آخرین اقدام: </span>
                      <strong className="text-slate-100">
                        {translateAiActionFa(snapshot.lastAction)}
                      </strong>
                    </div>
                    <div className="col-span-2 flex items-center gap-1.5 sm:col-span-3">
                      <ShieldAlert className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span className="text-slate-400">بازیابی خودکار از خرابی ذخیره: </span>
                      <strong className={integrityRecovered ? 'text-amber-300' : 'text-emerald-300'}>
                        {integrityRecovered ? 'بله (بازسازی ایمن انجام شد)' : 'خیر (ذخیره سالم)'}
                      </strong>
                      <span className="mr-auto text-slate-400 tabular-nums">
                        بحران ۲۴ ساعت اخیر: {formatNumberFa(snapshot.crisesInLast24h, 0)} | فرمان‌های
                        اعمال‌شده: {formatNumberFa(snapshot.processedDirectivesCount, 0)}
                      </span>
                    </div>
                  </div>

                  {/* Signed Directives Console (DEV only) */}
                  <div className="rounded-xl border border-cyan-500/30 bg-slate-900/80 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-bold text-cyan-200">
                        وضعیت و کنترل فرمان‌های امضاشده (فقط محیط توسعه)
                      </span>
                      <span className="text-[10px] text-slate-300 tabular-nums">
                        سوگیری فعلی: [{snapshot.biasVector.map((v) => formatNumberFa(v, 2)).join(' ، ')}]
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <button
                        type="button"
                        disabled={!canExecuteLocalGm}
                        onClick={() =>
                          void dispatchLocalGm(
                            'PAUSE_EVOLUTION',
                            { paused: !snapshot.evolutionPaused },
                            snapshot.evolutionPaused ? 'ادامه تکامل' : 'توقف تکامل',
                          )
                        }
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-2 font-bold text-amber-100 hover:bg-amber-500/25 disabled:opacity-40"
                      >
                        {snapshot.evolutionPaused ? (
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{snapshot.evolutionPaused ? 'ادامه تکامل' : 'توقف تکامل'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canExecuteLocalGm}
                        onClick={() =>
                          void dispatchLocalGm(
                            'KILL_SWITCH',
                            { active: !snapshot.killSwitchActive },
                            snapshot.killSwitchActive ? 'فعال‌سازی مجدد' : 'کلید اضطراری',
                          )
                        }
                        className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 font-bold disabled:opacity-40 ${
                          snapshot.killSwitchActive
                            ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                            : 'border-rose-400/50 bg-rose-500/20 text-rose-100'
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{snapshot.killSwitchActive ? 'فعال‌سازی مجدد' : 'کلید اضطراری'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canExecuteLocalGm}
                        onClick={() => void dispatchLocalGm('RESET_GENOME', {}, 'بازنشانی ژنوم')}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-purple-400/40 bg-purple-500/15 px-2 font-bold text-purple-100 hover:bg-purple-500/25 disabled:opacity-40"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>بازنشانی ژنوم</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canExecuteLocalGm || !snapshot.hasRollbackSnapshot}
                        onClick={() => void handleRollback()}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-2 font-bold text-sky-100 hover:bg-sky-500/25 disabled:opacity-40"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>بازگشت به قبل</span>
                      </button>
                    </div>

                    <div className="mt-2.5">
                      <div className="mb-1 text-[10px] text-slate-400">نرخ تکامل:</div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {EVOLUTION_RATES.map((rate) => {
                          const selected = Math.abs(snapshot.evolutionRate - rate) < 0.05;
                          return (
                            <button
                              key={rate}
                              type="button"
                              disabled={!canExecuteLocalGm}
                              onClick={() =>
                                void dispatchLocalGm(
                                  'SHIFT_EVOLUTION_RATE',
                                  { evolutionRate: rate },
                                  `تنظیم نرخ تکامل روی ${formatNumberFa(rate, 1)} برابر`,
                                )
                              }
                              className={`min-h-[44px] rounded-xl border font-bold tabular-nums disabled:opacity-40 ${
                                selected
                                  ? 'border-cyan-300 bg-cyan-500/30 text-cyan-100'
                                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                              }`}
                            >
                              {formatNumberFa(rate, 1)}×
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {commandStatusFa && (
                      <div className="mt-2 rounded-lg bg-slate-950/90 px-2.5 py-1.5 text-[11px] text-cyan-200">
                        {commandStatusFa}
                      </div>
                    )}
                  </div>

                  {/* Copy JSON Report */}
                  <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-100">گزارش جامع وضعیت هسته</div>
                        <div className="text-[10px] text-slate-400">
                          مناسب برای ثبت خطا و بررسی دقیق تصمیم‌های هوش مصنوعی
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyJsonReport()}
                        className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3.5 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/30"
                      >
                        {copyStatusFa ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>کپی گزارش JSON کامل</span>
                      </button>
                    </div>
                    {copyStatusFa && (
                      <div className="mt-2 rounded-lg border border-emerald-400/30 bg-emerald-950/40 px-2.5 py-1.5 text-[11px] text-emerald-200">
                        {copyStatusFa}
                      </div>
                    )}
                    {fallbackJsonText && (
                      <textarea
                        readOnly
                        dir="ltr"
                        value={fallbackJsonText}
                        onFocus={(e) => e.currentTarget.select()}
                        className="mt-2 h-36 w-full rounded-xl border border-white/15 bg-slate-950 p-2 font-mono text-[10px] text-slate-200"
                      />
                    )}
                  </div>

                  {/* 16D Style Profile */}
                  <div className="rounded-xl border border-white/10 bg-slate-900/70 p-2.5">
                    <div className="mb-2 font-bold text-slate-200">
                      نمایه شانزده‌بعدی سبک بازی بازیکن
                    </div>
                    <div className="space-y-1.5">
                      {snapshot.metaProfile.map((val, idx) => {
                        const pct = Math.max(0, Math.min(100, Math.round(val * 100)));
                        return (
                          <div key={idx} className="flex items-center gap-2 text-[10px]">
                            <span className="w-32 shrink-0 truncate text-slate-300">
                              {DEV_META_DIM_LABELS_FA[idx] ?? `شاخص ${formatNumberFa(idx + 1, 0)}`}
                            </span>
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                              <div
                                className="h-full rounded-full bg-cyan-400"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="w-10 shrink-0 text-left tabular-nums text-cyan-100">
                              {formatPercentFa(val)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default DevBrainInspectorModal;
