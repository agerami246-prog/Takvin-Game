import React from 'react';
import { AlertTriangle, ArrowLeft, Clock } from 'lucide-react';
import {
  type DeadlockActionKey,
  type DeadlockAlert,
} from '../utils/deadlockPreventionEngine';
import { playTactileSfxSafe, type TactileSfxKind } from '../utils/dynamicAudioFeelEngine';

export interface DeadlockPreventionAlertBannerProps {
  alert: DeadlockAlert | null;
  totalDetected?: number;
  isMuted?: boolean;
  hasTopAdvisorOffset?: boolean;
  hasQuestCompassOffset?: boolean;
  topOffsetPx?: number;
  onResolveAction: (actionKey: DeadlockActionKey, alertId?: string) => void;
  onSnooze: (alertId: string) => void;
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

function triggerOptionalAlertSfx(kind: TactileSfxKind, muted: boolean): void {
  try {
    playTactileSfxSafe(kind, { muted });
  } catch {
    // Safe no-op in SSR or headless test environments
  }
}

function toPersianCount(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  try {
    return safe.toLocaleString('fa-IR');
  } catch {
    return String(safe);
  }
}

export const DeadlockPreventionAlertBanner: React.FC<DeadlockPreventionAlertBannerProps> = ({
  alert,
  totalDetected = 0,
  isMuted = false,
  hasTopAdvisorOffset = false,
  hasQuestCompassOffset = false,
  topOffsetPx,
  onResolveAction,
  onSnooze,
}) => {
  if (!alert) {
    return null;
  }

  const isCritical = alert.severity === 'critical';
  const extraCount = Number.isFinite(totalDetected) && totalDetected > 1 ? Math.floor(totalDetected - 1) : 0;
  const hasExplicitTopOffset =
    typeof topOffsetPx === 'number' && Number.isFinite(topOffsetPx) && topOffsetPx >= 0;

  // Position cleanly below CosmicAdvisorOverlay & SmartQuestCompassBar so HUD elements never overlap on mobile or desktop.
  const mobileTopClass = hasExplicitTopOffset
    ? ''
    : hasTopAdvisorOffset && hasQuestCompassOffset
      ? 'top-[calc(var(--safe-top,0px)+17.5rem)]'
      : hasTopAdvisorOffset
        ? 'top-[calc(var(--safe-top,0px)+12.75rem)]'
        : hasQuestCompassOffset
          ? 'top-[calc(var(--safe-top,0px)+9.25rem)]'
          : 'top-[calc(var(--safe-top,0px)+4.5rem)]';

  const desktopTopClass = hasExplicitTopOffset
    ? ''
    : hasQuestCompassOffset
      ? 'md:top-[calc(var(--safe-top,0px)+9.25rem)]'
      : 'md:top-[calc(var(--safe-top,0px)+4.25rem)]';

  return (
    <aside
      dir="rtl"
      role="alert"
      aria-live={isCritical ? 'assertive' : 'polite'}
      aria-label={`هشدار هوشمند پیشگیری از بن‌بست: ${alert.titleFa}`}
      style={hasExplicitTopOffset ? { top: `${Math.ceil(topOffsetPx)}px` } : undefined}
      className={`fixed ${mobileTopClass} ${desktopTopClass} end-2.5 md:end-4 z-[32] pointer-events-none w-[min(92vw,372px)]`}
    >
      <div
        className={`pointer-events-auto rounded-2xl border p-2.5 shadow-[0_14px_34px_rgba(2,6,23,0.78)] backdrop-blur-md transition-opacity duration-200 ${
          isCritical
            ? 'border-rose-500/65 bg-rose-950/94 text-rose-50 shadow-[0_14px_34px_rgba(136,19,55,0.42)]'
            : 'border-amber-400/55 bg-amber-950/92 text-amber-50 shadow-[0_14px_34px_rgba(120,53,15,0.38)]'
        }`}
      >
        <div className="flex items-start gap-2">
          {/* Crisp Inline Warning Icon */}
          <span
            aria-hidden="true"
            className={`mt-0.5 inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-xl border ${
              isCritical
                ? 'border-rose-400/45 bg-rose-500/20 text-rose-300'
                : 'border-amber-300/45 bg-amber-400/20 text-amber-300'
            }`}
          >
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
          </span>

          {/* Title + 1-line Diagnosis */}
          <div className="min-w-0 flex-1 text-right">
            <div className="flex items-center justify-between gap-1.5">
              <h3
                className={`text-xs font-extrabold truncate leading-snug ${
                  isCritical ? 'text-rose-200' : 'text-amber-200'
                }`}
              >
                {alert.titleFa}
              </h3>

              {extraCount > 0 && (
                <span
                  className={`shrink-0 inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums border ${
                    isCritical
                      ? 'border-rose-400/40 bg-rose-500/20 text-rose-200'
                      : 'border-amber-300/35 bg-amber-400/15 text-amber-200'
                  }`}
                >
                  +{toPersianCount(extraCount)}
                </span>
              )}
            </div>

            <p
              title={alert.diagnosisFa}
              className={`mt-0.5 text-[11px] font-medium truncate leading-snug ${
                isCritical ? 'text-rose-100/90' : 'text-amber-100/90'
              }`}
            >
              {alert.diagnosisFa}
            </p>
          </div>
        </div>

        {/* Mobile-friendly >=44px Action CTA + Subtle «بعداً» Snooze */}
        <div className="mt-2 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              triggerOptionalAlertSfx(resolveActionSfx(alert.actionKey), isMuted);
              onResolveAction(alert.actionKey, alert.id);
            }}
            className={`flex-1 min-w-0 inline-flex items-center justify-between gap-2 min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-extrabold active:scale-[0.98] transition cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 ${
              isCritical
                ? 'bg-rose-500 hover:bg-rose-400 text-white shadow-[0_6px_18px_rgba(244,63,94,0.35)] focus-visible:ring-rose-200'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-[0_6px_18px_rgba(245,158,11,0.3)] focus-visible:ring-amber-100'
            }`}
          >
            <span className="truncate">{alert.actionLabelFa}</span>
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerOptionalAlertSfx('ui_tap', isMuted);
              onSnooze(alert.id);
            }}
            aria-label={`یادآوری بعدی برای ${alert.titleFa}`}
            className={`shrink-0 inline-flex items-center justify-center gap-1 min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-bold active:scale-[0.98] transition cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 ${
              isCritical
                ? 'border-rose-400/35 bg-rose-900/60 hover:bg-rose-900/90 text-rose-100 focus-visible:ring-rose-200'
                : 'border-amber-300/30 bg-amber-900/55 hover:bg-amber-900/85 text-amber-100 focus-visible:ring-amber-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
            <span>بعداً</span>
          </button>
        </div>
      </div>
    </aside>
  );
};

export default DeadlockPreventionAlertBanner;
