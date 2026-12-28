import React, { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import {
  formatCompactResourceValue,
  formatResourceRateFa,
  type HudResourceCategory,
  type HudResourceSummaryItem,
} from '../utils/hudAntiOverlapLayoutEngine';

export interface AllResourcesDrawerProps {
  readonly resources: ReadonlyArray<HudResourceSummaryItem>;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  readonly onClose: () => void;
  readonly hiddenCount?: number;
  readonly columns?: 1 | 2 | 3;
  readonly mobileTopOffsetPx?: number;
  /** When true, omits the standalone trigger button and renders the drawer dialog in a portal when open. */
  readonly hideTrigger?: boolean;
}

const CATEGORY_BADGE_FA: Record<
  HudResourceCategory,
  { readonly label: string; readonly className: string }
> = {
  primary: {
    label: 'اصلی',
    className: 'bg-amber-500/15 border-amber-400/35 text-amber-200',
  },
  strategic: {
    label: 'راهبردی',
    className: 'bg-sky-500/15 border-sky-400/35 text-sky-200',
  },
  special: {
    label: 'ویژه',
    className: 'bg-violet-500/15 border-violet-400/35 text-violet-200',
  },
};

function resolveGridColumnsClass(columns: 1 | 2 | 3): string {
  if (columns === 3) {
    return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
  }
  if (columns === 2) {
    return 'grid-cols-1 sm:grid-cols-2';
  }
  return 'grid-cols-1';
}

function resolveDrawerWidthClass(columns: 1 | 2 | 3): string {
  if (columns === 3) {
    return 'sm:w-[min(92vw,44rem)]';
  }
  if (columns === 2) {
    return 'sm:w-[min(92vw,34rem)]';
  }
  return 'sm:w-[min(92vw,24rem)]';
}

function formatExactAmountFa(value: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '۰';
  }
  return Math.round(value).toLocaleString('fa-IR');
}

function resolveRateToneClass(ratePerCycle?: number): string {
  if (typeof ratePerCycle !== 'number' || !Number.isFinite(ratePerCycle)) {
    return 'text-slate-400 bg-white/5 border-white/10';
  }
  const rounded = Math.round(ratePerCycle);
  if (rounded > 0) {
    return 'text-emerald-300 bg-emerald-500/15 border-emerald-400/35';
  }
  if (rounded < 0) {
    return 'text-rose-300 bg-rose-500/15 border-rose-400/35';
  }
  return 'text-slate-300 bg-white/5 border-white/10';
}

const AllResourcesDrawerComponent: React.FC<AllResourcesDrawerProps> = ({
  resources,
  isOpen,
  onToggle,
  onClose,
  hiddenCount = 0,
  columns = 2,
  mobileTopOffsetPx,
  hideTrigger = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const safeHiddenCount =
    typeof hiddenCount === 'number' && Number.isFinite(hiddenCount) && hiddenCount > 0
      ? Math.floor(hiddenCount)
      : 0;

  useHardwareBackDismiss(isOpen, onClose, {
    id: 'all-resources-drawer',
    priority: 30,
    labelFa: 'کشوی همه منابع',
  });

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') {
      return;
    }

    const handlePointerDownOutside = (event: PointerEvent | MouseEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        onClose();
      }
    };

    document.addEventListener('pointerdown', handlePointerDownOutside);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside);
    };
  }, [isOpen, onClose]);

  const stopCanvasPropagation = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  const gridColsClass = resolveGridColumnsClass(columns);
  const drawerWidthClass = resolveDrawerWidthClass(columns);

  const dialogContent = isOpen ? (
    <>
      {/* Backdrop for crisp separation & tap-outside dismissal */}
      <div
        aria-hidden="true"
        onClick={onClose}
        onPointerDown={stopCanvasPropagation}
        onTouchStart={stopCanvasPropagation}
        onWheel={stopCanvasPropagation}
        className={`pointer-events-auto fixed inset-0 z-[105] bg-slate-950/60 ${
          hideTrigger ? '' : 'sm:hidden'
        }`}
      />

      <div
        role="dialog"
        aria-label="فهرست کامل منابع و نرخ تولید"
        dir="rtl"
        onPointerDown={stopCanvasPropagation}
        onPointerMove={stopCanvasPropagation}
        onTouchStart={stopCanvasPropagation}
        onTouchMove={stopCanvasPropagation}
        onWheel={stopCanvasPropagation}
        style={
          typeof mobileTopOffsetPx === 'number' &&
          Number.isFinite(mobileTopOffsetPx) &&
          mobileTopOffsetPx > 0
            ? ({ '--all-res-mobile-top': `${Math.ceil(mobileTopOffsetPx)}px` } as React.CSSProperties)
            : undefined
        }
        className={
          hideTrigger
            ? `pointer-events-auto fixed inset-x-3 top-[max(4rem,calc(env(safe-area-inset-top,0px)+3.75rem))] sm:inset-x-auto sm:start-1/2 sm:-translate-x-1/2 sm:rtl:translate-x-1/2 z-[110] ${drawerWidthClass} max-w-[calc(100vw-1.5rem)] rounded-2xl bg-[#070d1c]/98 border border-white/15 shadow-[0_20px_50px_rgba(2,6,23,0.9)] sm:backdrop-blur-md text-slate-100 overflow-hidden`
            : `pointer-events-auto fixed inset-x-3 ${
                typeof mobileTopOffsetPx === 'number' &&
                Number.isFinite(mobileTopOffsetPx) &&
                mobileTopOffsetPx > 0
                  ? 'top-[var(--all-res-mobile-top)]'
                  : 'top-[max(4.5rem,calc(env(safe-area-inset-top,0px)+4.25rem))]'
              } sm:inset-x-auto sm:absolute sm:top-full sm:start-0 sm:mt-2 z-[60] ${drawerWidthClass} max-w-[calc(100vw-1.5rem)] rounded-2xl bg-[#070d1c]/95 border border-white/15 shadow-[0_20px_50px_rgba(2,6,23,0.85)] sm:backdrop-blur-md text-slate-100 overflow-hidden`
        }
      >
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10 bg-white/[0.03]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs sm:text-sm font-black text-amber-200 truncate">
              خلاصه کامل منابع و تولید سالانه
            </span>
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-white/10 text-[10px] font-extrabold text-slate-200 tabular-nums shrink-0">
              {resources.length.toLocaleString('fa-IR')} مورد
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن کشوی همه منابع"
            className="min-w-[44px] min-h-[44px] w-11 h-11 inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

            <div className="max-h-[60dvh] overflow-y-auto overscroll-contain hud-scroll-isolated p-3">
              {resources.length === 0 ? (
                <div className="py-6 text-center text-xs font-bold text-slate-400">
                  منبعی برای نمایش ثبت نشده است.
                </div>
              ) : (
                <div className={`grid ${gridColsClass} gap-2`}>
                  {resources.map((item) => {
                    const safeAmount =
                      typeof item.amount === 'number' && Number.isFinite(item.amount)
                        ? item.amount
                        : 0;
                    const hasCapacity =
                      typeof item.capacity === 'number' &&
                      Number.isFinite(item.capacity) &&
                      item.capacity > 0;
                    const capacityRatio = hasCapacity
                      ? Math.max(0, Math.min(100, Math.round((safeAmount / item.capacity!) * 100)))
                      : null;
                    const categoryBadge = CATEGORY_BADGE_FA[item.category] ?? CATEGORY_BADGE_FA.primary;
                    const rateText = formatResourceRateFa(item.ratePerCycle);
                    const compactValue = formatCompactResourceValue(safeAmount);

                    return (
                      <div
                        key={item.id}
                        className="rounded-xl bg-slate-900/80 border border-white/10 hover:border-white/20 px-3 py-2.5 flex flex-col gap-1.5 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {item.icon && (
                              <span aria-hidden="true" className="text-sm shrink-0 leading-none">
                                {item.icon}
                              </span>
                            )}
                            <span className="text-xs font-extrabold text-slate-100 truncate">
                              {item.labelFa}
                            </span>
                          </div>
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold shrink-0 ${categoryBadge.className}`}
                          >
                            {categoryBadge.label}
                          </span>
                        </div>

                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-1 min-w-0 tabular-nums">
                            <span
                              title={compactValue}
                              className="text-sm font-black text-white truncate"
                            >
                              {formatExactAmountFa(safeAmount)}
                            </span>
                            {hasCapacity && (
                              <span className="text-[10.5px] font-bold text-slate-400 whitespace-nowrap">
                                / {formatExactAmountFa(item.capacity!)}
                              </span>
                            )}
                          </div>

                          <span
                            dir="ltr"
                            className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-extrabold tabular-nums whitespace-nowrap shrink-0 ${resolveRateToneClass(item.ratePerCycle)}`}
                          >
                            {rateText}
                          </span>
                        </div>

                        {capacityRatio !== null && (
                          <div className="h-1.5 w-full rounded-full bg-slate-950/90 border border-white/10 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-[width] duration-300 ${
                                capacityRatio >= 95
                                  ? 'bg-amber-400'
                                  : capacityRatio <= 15
                                    ? 'bg-rose-400'
                                    : 'bg-sky-400'
                              }`}
                              style={{ width: `${capacityRatio}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
  ) : null;

  if (hideTrigger) {
    if (!dialogContent) return null;
    if (typeof document === 'undefined') return dialogContent;
    return createPortal(dialogContent, document.body);
  }

  return (
    <div
      ref={containerRef}
      dir="rtl"
      className="pointer-events-none relative inline-flex items-center shrink-0 z-50"
      onPointerDown={stopCanvasPropagation}
      onTouchStart={stopCanvasPropagation}
      onWheel={stopCanvasPropagation}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={
          safeHiddenCount > 0
            ? `نمایش همه منابع (${safeHiddenCount.toLocaleString('fa-IR')} مورد بیشتر)`
            : 'نمایش همه منابع'
        }
        className={`pointer-events-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-2xl border text-[11px] sm:text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer shadow-lg sm:backdrop-blur-md transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
          isOpen
            ? 'bg-amber-400/20 border-amber-300/75 text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.28)]'
            : 'bg-[#070d1c]/92 hover:bg-[#0e1a36] border-white/15 hover:border-amber-400/45 text-slate-100'
        }`}
      >
        <span>همه منابع</span>
        <span
          aria-hidden="true"
          className={`inline-block text-[11px] leading-none transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-amber-200' : 'text-amber-300/90'
          }`}
        >
          ▾
        </span>
        {safeHiddenCount > 0 && (
          <span
            aria-hidden="true"
            className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-amber-400/20 border border-amber-400/45 text-[10px] font-black text-amber-200 tabular-nums leading-none"
          >
            +{safeHiddenCount.toLocaleString('fa-IR')}
          </span>
        )}
      </button>

      {dialogContent}
    </div>
  );
};

export const AllResourcesDrawer = React.memo(AllResourcesDrawerComponent);
AllResourcesDrawer.displayName = 'AllResourcesDrawer';

export default AllResourcesDrawer;
