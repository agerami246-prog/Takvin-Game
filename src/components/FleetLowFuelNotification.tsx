import React from 'react';
import { AlertTriangle, Compass, Fuel, X } from 'lucide-react';
import {
  formatEtaDurationFa,
  type ReturningLowFuelAlert,
} from '../utils/fleetEngine';

export interface FleetLowFuelNotificationProps {
  alerts: ReturningLowFuelAlert[];
  availableEnergy: number;
  onRefuelFleet: (fleetId: string, targetFillRatio?: number) => void;
  onOpenFleetPanel: () => void;
  onDismissAlert: (fleetId: string) => void;
}

function formatNumberFa(value: number): string {
  if (!Number.isFinite(value)) return '۰';
  return Math.round(value).toLocaleString('fa-IR');
}

export const FleetLowFuelNotification: React.FC<FleetLowFuelNotificationProps> = ({
  alerts,
  availableEnergy,
  onRefuelFleet,
  onOpenFleetPanel,
  onDismissAlert,
}) => {
  if (alerts.length === 0) return null;

  const safeEnergy = Math.max(0, Math.floor(availableEnergy));

  return (
    <div
      dir="rtl"
      aria-label="اعلان‌های هشدار سوخت ناوگان در حال بازگشت"
      className="space-y-2 pointer-events-none"
    >
      {alerts.map((alert) => {
        const canFullRefuel =
          safeEnergy >= alert.requiredEnergyForFullRefuel &&
          alert.requiredEnergyForFullRefuel > 0;
        const canSafeRefuel =
          safeEnergy >= alert.requiredEnergyForSafeRefuel &&
          alert.requiredEnergyForSafeRefuel > 0;
        const canAnyRefuel = safeEnergy > 0 && alert.missingFuel > 0;

        return (
          <div
            key={alert.fleetId}
            role="alert"
            aria-live="assertive"
            className="pointer-events-auto rounded-xl bg-[#1a0b12]/96 border border-rose-400/65 p-3 shadow-2xl text-right space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <AlertTriangle
                  className="w-4 h-4 text-rose-300 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-extrabold text-rose-100 leading-snug">
                    هشدار سوخت بحرانی در بازگشت: {alert.fleetName}
                  </div>
                  <p className="text-[11px] text-rose-200/90 tabular-nums leading-relaxed">
                    سوخت ناوگان به{' '}
                    <strong className="text-amber-200">
                      {formatNumberFa(alert.fuelPercent)}٪
                    </strong>{' '}
                    (زیر آستانه ۳۰٪) رسیده است
                    <span aria-hidden="true"> · </span>
                    مخزن{' '}
                    <span dir="ltr">
                      {formatNumberFa(alert.currentFuel)}/{formatNumberFa(alert.maxFuel)}
                    </span>
                    <span aria-hidden="true"> · </span>
                    زمان بازگشت: {formatNumberFa(alert.etaTicks)} نوبت (
                    {formatEtaDurationFa(alert.etaSeconds)})
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label={`بستن اعلان سوخت ناوگان ${alert.fleetName}`}
                onClick={() => onDismissAlert(alert.fleetId)}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-rose-300 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-rose-400/20">
              <button
                type="button"
                disabled={!canAnyRefuel}
                onClick={() => onRefuelFleet(alert.fleetId, 1)}
                title={
                  canFullRefuel
                    ? `سوخت‌گیری کامل با هزینه ${formatNumberFa(alert.requiredEnergyForFullRefuel)} انرژی`
                    : canAnyRefuel
                      ? `تزریق حداکثر سوخت ممکن با ${formatNumberFa(safeEnergy)} انرژی موجود`
                      : 'انرژی کافی در سیاره مادر موجود نیست'
                }
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <Fuel className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {canFullRefuel
                    ? `سوخت‌گیری کامل (${formatNumberFa(alert.requiredEnergyForFullRefuel)} انرژی)`
                    : canAnyRefuel
                      ? `سوخت‌گیری با موجودی (${formatNumberFa(safeEnergy)})`
                      : 'انرژی ناکافی'}
                </span>
              </button>

              {alert.requiredEnergyForSafeRefuel > 0 &&
                alert.requiredEnergyForSafeRefuel < alert.requiredEnergyForFullRefuel && (
                  <button
                    type="button"
                    disabled={!canSafeRefuel}
                    onClick={() => onRefuelFleet(alert.fleetId, 0.5)}
                    title={`سوخت‌گیری اضطراری تا ۵۰٪ ظرفیت با ${formatNumberFa(alert.requiredEnergyForSafeRefuel)} انرژی`}
                    className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-sky-400/45 bg-sky-500/20 hover:bg-sky-500/30 text-sky-100 text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors disabled:border-white/10 disabled:bg-slate-900/60 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                  >
                    <span>اضطراری ۵۰٪ ({formatNumberFa(alert.requiredEnergyForSafeRefuel)})</span>
                  </button>
                )}

              <button
                type="button"
                onClick={onOpenFleetPanel}
                className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-white/15 bg-slate-900/85 hover:bg-slate-800 text-slate-200 text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              >
                <Compass className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
                <span>پنل ناوگان</span>
              </button>

              <button
                type="button"
                onClick={() => onDismissAlert(alert.fleetId)}
                className="min-h-[40px] px-2.5 py-1.5 rounded-lg text-rose-200/85 hover:text-white hover:bg-white/10 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
              >
                ادامه بدون سوخت‌گیری
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default FleetLowFuelNotification;
