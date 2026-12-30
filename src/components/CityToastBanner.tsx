import React, { useCallback, useEffect, useRef } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';
import {
  formatToastPersianCount,
  resolveCityToastBannerLayout,
  resolveCompactCrisisActionLabel,
  type CityInfoToastItem,
  type CityInfoToastTone,
} from '../utils/cityToastBannerEngine';
import type { DeadlockActionKey, DeadlockAlert } from '../utils/deadlockPreventionEngine';
import { playTactileSfxSafe, type TactileSfxKind } from '../utils/dynamicAudioFeelEngine';

export interface CityToastBannerProps {
  readonly isMobile: boolean;
  readonly topOffsetPx: number;
  readonly infoTopOffsetPx?: number;
  readonly crisisAlert: DeadlockAlert | null;
  readonly totalDetectedCrises?: number;
  readonly infoToast?: CityInfoToastItem | null;
  readonly isMuted?: boolean;
  readonly onResolveCrisisAction?: (actionKey: DeadlockActionKey, alertId?: string) => void;
  readonly onDismissCrisis?: (alertId: string) => void;
  readonly onMeasuredCrisisHeightChange?: (heightPx: number) => void;
}

function resolveActionSfx(actionKey: DeadlockActionKey): TactileSfxKind {
  switch (actionKey) {
    case 'build':
      return 'build_place';
    case 'market':
      return 'coin_gain';
    case 'council':
    case 'evolution':
      return 'upgrade_chime';
    case 'hunter_guild':
      return 'combat_hit';
    case 'hall_of_laws':
      return 'dao_unlock';
    default:
      return 'alert_warn';
  }
}

function triggerOptionalSfx(kind: TactileSfxKind, muted: boolean): void {
  try {
    playTactileSfxSafe(kind, { muted });
  } catch {
    // Safe no-op in SSR / headless test environments
  }
}

function renderInfoToneIcon(tone: CityInfoToastTone): React.ReactNode {
  switch (tone) {
    case 'success':
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />;
    case 'warning':
      return <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />;
    case 'error':
      return <AlertCircle className="w-3.5 h-3.5 text-rose-300 shrink-0" aria-hidden="true" />;
    case 'info':
    default:
      return <Info className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />;
  }
}

const INFO_TONE_CLASSES: Readonly<Record<CityInfoToastTone, string>> = {
  info: 'bg-[#070d1c]/95 border-sky-400/55 text-sky-50 ring-1 ring-white/10',
  success: 'bg-[#071612]/95 border-emerald-400/60 text-emerald-50 ring-1 ring-white/10',
  warning: 'bg-[#171105]/95 border-amber-400/60 text-amber-50 ring-1 ring-white/10',
  error: 'bg-[#1a080d]/95 border-rose-400/65 text-rose-50 ring-1 ring-white/10',
};

/**
 * Phase 42 — Compact Frosted-Glass Crisis & Notification Toast Banner.
 *
 * - Actionable crises (such as «بحران کم‌آبی مستعمره») render as a slim, top-anchored
 *   frosted-glass bar with compact primary CTA + snooze/dismiss button at z-48 so no
 *   side chip or button ever overlaps the banner text and the 3D scene center stays clear.
 * - Normal informational toasts render at z-47 with semi-opaque frosted contrast and
 *   strictly `pointer-events-none` so they never interrupt 3D camera drag, tap, or pinch-zoom.
 */
const CityToastBannerComponent: React.FC<CityToastBannerProps> = ({
  isMobile,
  topOffsetPx,
  infoTopOffsetPx,
  crisisAlert,
  totalDetectedCrises = 0,
  infoToast = null,
  isMuted = false,
  onResolveCrisisAction,
  onDismissCrisis,
  onMeasuredCrisisHeightChange,
}) => {
  const crisisCardRef = useRef<HTMLDivElement | null>(null);
  const measuredHeightCallbackRef = useRef(onMeasuredCrisisHeightChange);
  measuredHeightCallbackRef.current = onMeasuredCrisisHeightChange;
  const lastReportedHeightRef = useRef<number | null>(null);

  const hasCrisis = crisisAlert !== null;
  const hasInfo = Boolean(infoToast && infoToast.message.trim().length > 0);

  useEffect(() => {
    const emitHeight = (height: number) => {
      if (lastReportedHeightRef.current === height) return;
      lastReportedHeightRef.current = height;
      measuredHeightCallbackRef.current?.(height);
    };

    if (!hasCrisis) {
      emitHeight(0);
      return;
    }

    const cardEl = crisisCardRef.current;
    if (!cardEl || typeof window === 'undefined') {
      emitHeight(isMobile ? 48 : 54);
      return;
    }

    const report = () => {
      const h = Math.ceil(cardEl.getBoundingClientRect().height);
      if (Number.isFinite(h) && h > 0) {
        emitHeight(h);
      }
    };

    report();

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => report());
      observer.observe(cardEl);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', report, { passive: true });
    return () => window.removeEventListener('resize', report);
  }, [hasCrisis, crisisAlert?.id, isMobile]);

  const stopCanvasPropagation = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  if (!hasCrisis && !hasInfo) {
    return null;
  }

  const layout = resolveCityToastBannerLayout({
    isMobile,
    topOffsetPx,
    infoTopOffsetPx,
    hasCrisisAlert: hasCrisis,
    totalDetectedCrises,
  });

  const isCritical = crisisAlert?.severity === 'critical';
  const compactActionLabel = crisisAlert
    ? resolveCompactCrisisActionLabel(crisisAlert, isMobile)
    : '';

  return (
    <>
      {/* Lane 1: Compact Top Frosted-Glass Crisis Banner (Interactive CTA + Dismiss · Strictly Above All Side Chips) */}
      {crisisAlert && (
        <aside
          dir="rtl"
          role="alert"
          aria-live={isCritical ? 'assertive' : 'polite'}
          aria-label={`اعلان بحران: ${crisisAlert.titleFa}`}
          style={{ top: `${layout.crisisTopPx}px`, zIndex: layout.crisisZIndex }}
          className="fixed inset-x-0 z-[48] flex justify-center px-2.5 sm:px-4 pointer-events-none"
        >
          <div
            ref={crisisCardRef}
            onPointerDown={stopCanvasPropagation}
            onTouchStart={stopCanvasPropagation}
            onWheel={stopCanvasPropagation}
            className={`pointer-events-auto w-full max-w-[min(95vw,440px)] rounded-2xl border backdrop-blur-xl ring-1 ring-white/12 shadow-[0_14px_36px_rgba(2,6,23,0.88)] px-2.5 py-1.5 flex items-center gap-2 transition-opacity duration-200 ${
              isCritical
                ? 'bg-[#1a0710]/95 border-rose-400/65 text-rose-50'
                : 'bg-[#171106]/95 border-amber-400/60 text-amber-50'
            }`}
          >
            {/* Compact semantic icon */}
            <span
              aria-hidden="true"
              className={`inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 shrink-0 rounded-xl border ${
                isCritical
                  ? 'border-rose-400/45 bg-rose-500/20 text-rose-300'
                  : 'border-amber-300/45 bg-amber-400/20 text-amber-300'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
            </span>

            {/* Concise title (full diagnosis in tooltip & sm+ subtitle) */}
            <div className="min-w-0 flex-1 text-right" title={crisisAlert.diagnosisFa}>
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`text-[11.5px] sm:text-xs font-extrabold truncate leading-tight ${
                    isCritical ? 'text-rose-100' : 'text-amber-100'
                  }`}
                >
                  {crisisAlert.titleFa}
                </span>
                {layout.extraCrisisCount > 0 && (
                  <span
                    className={`shrink-0 text-[10px] font-black tabular-nums ${
                      isCritical ? 'text-rose-300' : 'text-amber-300'
                    }`}
                  >
                    +{formatToastPersianCount(layout.extraCrisisCount)}
                  </span>
                )}
              </div>
              <p
                className={`${
                  crisisAlert.id.startsWith('deadlock_food_') ? 'block' : 'hidden sm:block'
                } mt-0.5 text-[10.5px] truncate leading-tight ${
                  isCritical ? 'text-rose-200/90' : 'text-amber-200/90'
                }`}
              >
                {crisisAlert.diagnosisFa}
              </p>
            </div>

            {/* Compact primary action CTA */}
            {onResolveCrisisAction && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerOptionalSfx(resolveActionSfx(crisisAlert.actionKey), isMuted);
                  onResolveCrisisAction(crisisAlert.actionKey, crisisAlert.id);
                }}
                className={`shrink-0 min-h-[40px] sm:min-h-[36px] max-w-[132px] sm:max-w-[176px] px-2.5 py-1 rounded-xl inline-flex items-center justify-center gap-1 text-[11px] font-black whitespace-nowrap active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                  isCritical
                    ? 'bg-rose-500 hover:bg-rose-400 text-white focus-visible:ring-rose-200'
                    : 'bg-amber-400 hover:bg-amber-300 text-slate-950 focus-visible:ring-amber-100'
                }`}
              >
                <span className="truncate">{compactActionLabel}</span>
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
            )}

            {/* Compact Snooze / Dismiss button (>= 44px hit target on mobile) */}
            {onDismissCrisis && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerOptionalSfx('ui_tap', isMuted);
                  onDismissCrisis(crisisAlert.id);
                }}
                aria-label={`بستن یا یادآوری بعدی برای ${crisisAlert.titleFa}`}
                title="بعداً"
                className={`shrink-0 min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] px-1.5 sm:px-2 rounded-xl border inline-flex items-center justify-center gap-1 text-[11px] font-bold active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                  isCritical
                    ? 'border-rose-400/35 bg-rose-900/55 hover:bg-rose-900/85 text-rose-100 focus-visible:ring-rose-200'
                    : 'border-amber-300/35 bg-amber-900/50 hover:bg-amber-900/80 text-amber-100 focus-visible:ring-amber-200'
                }`}
              >
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline whitespace-nowrap">بعداً</span>
              </button>
            )}
          </div>
        </aside>
      )}

      {/* Lane 2: Strictly Non-Blocking Informational Toast (`pointer-events: none` · Above Side Chips) */}
      {hasInfo && infoToast && (
        <div
          dir="rtl"
          role={infoToast.tone === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          aria-atomic="true"
          data-toast-non-blocking="true"
          style={{
            top: `${layout.infoTopPx}px`,
            zIndex: layout.infoZIndex,
            pointerEvents: 'none',
          }}
          className="fixed inset-x-0 z-[47] flex justify-center px-3 pointer-events-none select-none"
        >
          <div
            style={{ pointerEvents: 'none' }}
            className={`pointer-events-none max-w-[min(92vw,376px)] px-3 py-1.5 rounded-2xl border backdrop-blur-xl shadow-[0_14px_32px_rgba(2,6,23,0.88)] inline-flex items-center gap-2 text-[11px] font-extrabold leading-snug ${
              INFO_TONE_CLASSES[infoToast.tone] ?? INFO_TONE_CLASSES.info
            }`}
          >
            {renderInfoToneIcon(infoToast.tone)}
            <span className="truncate whitespace-nowrap">{infoToast.message}</span>
          </div>
        </div>
      )}
    </>
  );
};

export const CityToastBanner = React.memo(CityToastBannerComponent);
CityToastBanner.displayName = 'CityToastBanner';

export default CityToastBanner;
