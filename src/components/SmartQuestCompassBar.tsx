import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Minimize2, Sparkles } from 'lucide-react';
import {
  buildQuestCameraFocusRequest,
  computeCompassBearing,
  type GuidedQuestNode,
  type QuestCameraFocusRequest,
} from '../utils/guidedQuestCompassEngine';
import { playTactileSfxSafe } from '../utils/dynamicAudioFeelEngine';

export interface SmartQuestCompassBarProps {
  quests: readonly GuidedQuestNode[];
  activeQuest: GuidedQuestNode | null;
  completedCount: number;
  totalCount: number;
  progressPct: number;
  fromPos?: readonly [number, number, number];
  isMuted?: boolean;
  hasTopAdvisorOffset?: boolean;
  topOffsetPx?: number;
  maxWidthPx?: number;
  onCollapseWidget?: () => void;
  onMeasuredHeightChange?: (heightPx: number) => void;
  onFocusQuest: (request: QuestCameraFocusRequest) => void;
}

const DEFAULT_FROM_POS: readonly [number, number, number] = [0, 6, 600];

function toPersianInt(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  try {
    return safe.toLocaleString('fa-IR');
  } catch {
    return String(safe);
  }
}

function triggerOptionalCompassSfx(muted: boolean): void {
  try {
    playTactileSfxSafe('ui_tap', { muted });
  } catch {
    // Safe no-op in SSR or headless test environments
  }
}

const CompassNeedleBadge: React.FC<{ angleDeg: number; isComplete: boolean }> = ({
  angleDeg,
  isComplete,
}) => {
  const safeAngle = Number.isFinite(angleDeg) ? angleDeg : 0;
  const accentColor = isComplete ? '#34D399' : '#FBBF24';

  return (
    <span
      aria-hidden="true"
      className="relative inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-full border border-white/15 bg-slate-900 shadow-[0_4px_14px_rgba(2,6,23,0.7)]"
      style={{ borderColor: `${accentColor}66` }}
    >
      <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
        <circle
          cx="18"
          cy="18"
          r="15"
          stroke={accentColor}
          strokeOpacity="0.35"
          strokeWidth="1.25"
        />
        <path
          d="M18 4.5V7M18 29V31.5M4.5 18H7M29 18H31.5"
          stroke="#94A3B8"
          strokeOpacity="0.65"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <g transform={`rotate(${safeAngle} 18 18)`}>
          <path d="M18 7L21 18H15L18 7Z" fill={accentColor} />
          <path d="M18 29L15 18H21L18 29Z" fill="#475569" />
          <circle cx="18" cy="18" r="2.2" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1" />
        </g>
      </svg>
    </span>
  );
};

export const SmartQuestCompassBar: React.FC<SmartQuestCompassBarProps> = ({
  quests,
  activeQuest,
  completedCount,
  totalCount,
  progressPct,
  fromPos = DEFAULT_FROM_POS,
  isMuted = false,
  hasTopAdvisorOffset = false,
  topOffsetPx,
  maxWidthPx,
  onCollapseWidget,
  onMeasuredHeightChange,
  onFocusQuest,
}) => {
  const [isChecklistOpen, setIsChecklistOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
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
    const cardEl = cardRef.current;
    if (!cardEl || typeof window === 'undefined') {
      return;
    }

    const reportHeight = () => {
      const measured = Math.ceil(cardEl.getBoundingClientRect().height);
      if (Number.isFinite(measured) && measured > 0) {
        emitHeight(measured);
      }
    };

    reportHeight();

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => reportHeight());
      observer.observe(cardEl);
      return () => {
        observer.disconnect();
      };
    }

    window.addEventListener('resize', reportHeight, { passive: true });
    return () => {
      window.removeEventListener('resize', reportHeight);
    };
  }, [quests.length, isChecklistOpen]);

  const safeCompleted = Number.isFinite(completedCount) ? Math.max(0, Math.floor(completedCount)) : 0;
  const safeTotal = Number.isFinite(totalCount) ? Math.max(0, Math.floor(totalCount)) : quests.length;
  const safeProgressPct = Number.isFinite(progressPct)
    ? Math.min(100, Math.max(0, Math.round(progressPct)))
    : 0;

  const fallbackQuest = activeQuest ?? quests[quests.length - 1] ?? null;

  const bearing = useMemo(() => {
    if (!fallbackQuest) {
      return { angleDeg: 0, distance: 0, directionLabelFa: 'در همین نقطه' };
    }
    return computeCompassBearing(fromPos, fallbackQuest.targetPos);
  }, [fromPos, fallbackQuest]);

  const handleFocusNode = (node: GuidedQuestNode) => {
    triggerOptionalCompassSfx(isMuted);
    const request = buildQuestCameraFocusRequest(node);
    onFocusQuest(request);
  };

  const handlePrimaryBarTap = () => {
    if (!fallbackQuest) return;
    handleFocusNode(fallbackQuest);
  };

  const handleToggleChecklist = () => {
    triggerOptionalCompassSfx(isMuted);
    setIsChecklistOpen((prev) => !prev);
  };

  if (quests.length === 0) {
    return null;
  }

  const allCompleted = activeQuest === null && safeTotal > 0 && safeCompleted >= safeTotal;
  const hasExplicitTopOffset =
    typeof topOffsetPx === 'number' && Number.isFinite(topOffsetPx) && topOffsetPx >= 0;
  const hasExplicitMaxWidth =
    typeof maxWidthPx === 'number' && Number.isFinite(maxWidthPx) && maxWidthPx > 160;

  // On desktop (md+), CosmicAdvisorOverlay sits on `start-4` (right in RTL) while this bar sits on `end-4` (left in RTL).
  // On mobile (<768px), if CosmicAdvisorOverlay is currently visible, shift cleanly beneath it so they never collide.
  const topPositionClass = hasExplicitTopOffset
    ? ''
    : hasTopAdvisorOffset
      ? 'top-[calc(var(--safe-top,0px)+12.75rem)] md:top-[calc(var(--safe-top,0px)+4.25rem)]'
      : 'top-[calc(var(--safe-top,0px)+4.5rem)] md:top-[calc(var(--safe-top,0px)+4.25rem)]';

  const asideStyle: React.CSSProperties | undefined =
    hasExplicitTopOffset || hasExplicitMaxWidth
      ? {
          ...(hasExplicitTopOffset ? { top: `${Math.ceil(topOffsetPx)}px` } : {}),
          ...(hasExplicitMaxWidth ? { width: `min(92vw, ${Math.floor(maxWidthPx)}px)` } : {}),
        }
      : undefined;

  return (
    <aside
      dir="rtl"
      aria-label="مسیر مأموریت و قطب‌نمای هوشمند سه‌بعدی"
      style={asideStyle}
      className={`fixed ${topPositionClass} end-2.5 md:end-4 ${
        isChecklistOpen ? 'z-[34]' : 'z-30'
      } pointer-events-none ${hasExplicitMaxWidth ? '' : 'w-[min(92vw,336px)]'}`}
    >
      <div ref={cardRef} className="pointer-events-auto flex flex-col gap-1.5">
        {/* Compact Non-Blocking Quest Compass HUD Pill */}
        <div
          className={`flex items-center gap-1.5 rounded-2xl border px-2 py-1.5 shadow-[0_12px_28px_rgba(2,6,23,0.76)] bg-slate-950/94 text-slate-100 ${
            allCompleted ? 'border-emerald-400/50' : 'border-amber-400/45'
          }`}
        >
          <button
            type="button"
            onClick={handlePrimaryBarTap}
            aria-label={
              activeQuest
                ? `تمرکز دوربین روی ${activeQuest.titleFa}: ${activeQuest.objectiveFa}`
                : 'نمایش مقصد پایانی مسیر مأموریت‌ها'
            }
            className="flex-1 min-w-0 min-h-[44px] flex items-center gap-2 rounded-xl px-1.5 py-1 text-right hover:bg-slate-900/90 active:scale-[0.99] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <CompassNeedleBadge angleDeg={bearing.angleDeg} isComplete={allCompleted} />

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className={`text-xs font-extrabold truncate leading-snug ${
                    allCompleted ? 'text-emerald-200' : 'text-amber-200'
                  }`}
                >
                  {activeQuest ? activeQuest.titleFa : 'مسیر راهنما تکمیل شد'}
                </span>

                <span
                  className={`shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums border ${
                    allCompleted
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                      : 'border-amber-400/35 bg-amber-500/12 text-amber-200'
                  }`}
                >
                  {toPersianInt(safeCompleted)}/{toPersianInt(safeTotal)}
                </span>
              </div>

              <div className="mt-0.5 flex items-center justify-between gap-1.5">
                <p
                  title={activeQuest?.objectiveFa ?? 'تمامی گام‌های کلیدی تمدن انجام شد'}
                  className="text-[11px] font-medium text-slate-200 truncate leading-snug"
                >
                  {activeQuest
                    ? activeQuest.objectiveFa
                    : 'تمامی گام‌های کلیدی تمدن با موفقیت انجام شد'}
                </p>

                <span className="shrink-0 text-[10px] font-bold text-sky-300 whitespace-nowrap">
                  {bearing.directionLabelFa}
                </span>
              </div>
            </div>
          </button>

          {/* Compact Toggle Button for Full Guided Quest Checklist */}
          <button
            type="button"
            onClick={handleToggleChecklist}
            aria-expanded={isChecklistOpen}
            aria-label={
              isChecklistOpen ? 'بستن فهرست مراحل مأموریت' : 'باز کردن فهرست مراحل مأموریت'
            }
            title={isChecklistOpen ? 'بستن فهرست' : 'فهرست مراحل'}
            className="shrink-0 inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl border border-white/10 bg-slate-900/90 hover:bg-slate-800 text-slate-200 active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
          >
            {isChecklistOpen ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          {onCollapseWidget && (
            <button
              type="button"
              onClick={() => {
                triggerOptionalCompassSfx(isMuted);
                setIsChecklistOpen(false);
                onCollapseWidget();
              }}
              aria-label="جمع کردن کارت مسیر پیشرفت تمدن"
              title="جمع کردن کارت"
              className="shrink-0 inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl border border-white/10 bg-slate-900/90 hover:bg-slate-800 text-slate-300 hover:text-white active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Expandable Compact Guided Quest Checklist */}
        {isChecklistOpen && (
          <div className="rounded-2xl border border-slate-700/80 bg-slate-950/96 text-slate-100 shadow-[0_16px_38px_rgba(2,6,23,0.85)] p-2.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/90">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="text-xs font-extrabold text-slate-100 truncate">
                  مسیر پیشرفت تمدن
                </span>
              </div>
              <span className="text-[11px] font-extrabold text-amber-300 tabular-nums shrink-0">
                {toPersianInt(safeProgressPct)}٪
              </span>
            </div>

            <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden" aria-hidden="true">
              <div
                className="h-full rounded-full bg-amber-400 transition-[width] duration-200"
                style={{ width: `${safeProgressPct}%` }}
              />
            </div>

            <ul className="mt-2 space-y-1 max-h-[min(42vh,240px)] overflow-y-auto overscroll-contain hud-scroll-isolated pr-0.5">
              {quests.map((node) => {
                const isCurrent = activeQuest?.id === node.id;
                return (
                  <li key={node.id}>
                    <button
                      type="button"
                      onClick={() => {
                        handleFocusNode(node);
                        setIsChecklistOpen(false);
                      }}
                      className={`w-full min-h-[44px] flex items-start gap-2 rounded-xl border px-2.5 py-2 text-right transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                        node.isCompleted
                          ? 'border-emerald-500/30 bg-emerald-950/25 text-emerald-100/85 hover:bg-emerald-950/40'
                          : isCurrent
                            ? 'border-amber-400/55 bg-amber-500/12 text-slate-50 hover:bg-amber-500/20'
                            : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:bg-slate-800/85'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 inline-flex items-center justify-center w-5 h-5 shrink-0 rounded-full text-[10px] font-extrabold border ${
                          node.isCompleted
                            ? 'border-emerald-400/60 bg-emerald-500/25 text-emerald-200'
                            : isCurrent
                              ? 'border-amber-400 bg-amber-400 text-slate-950'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        {node.isCompleted ? (
                          <Check className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          toPersianInt(node.order)
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`text-xs font-bold truncate ${
                              node.isCompleted ? 'line-through opacity-80' : ''
                            }`}
                          >
                            {node.titleFa}
                          </span>
                          {isCurrent && (
                            <span className="shrink-0 text-[10px] font-extrabold text-amber-300 whitespace-nowrap">
                              هدف فعلی
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-300/90 leading-snug truncate">
                          {node.objectiveFa}
                        </p>
                        <p className="mt-0.5 text-[10px] text-sky-300/85 truncate">
                          پاداش: {node.rewardHintFa}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </aside>
  );
};

export default SmartQuestCompassBar;
