/**
 * قطب‌نمای سریع پرواز دوربین به مکان‌های زنده سیاره (فاز ۱۷ از نقشه‌راه ۶ — فاز ۲۱۷ کل)
 *
 * در حالت بسته تنها یک دکمه ۴۴ پیکسلی مینیمال روی لبه تصویر اشغال می‌کند (حفظ >۷۵٪ فضای آزاد سیاره).
 * با لمس، فهرست ۸ مکان سه‌بعدی سیاره باز می‌شود و هر لمس، دوربین را نرم روی همان بنا می‌برد.
 */

import React, { useMemo, useState } from 'react';
import { Compass, X } from 'lucide-react';
import type { AppLanguage } from '../utils/i18nEngine';
import {
  buildDiegeticCompassEntries,
  flyCameraToCompassLandmark,
  type CompassZoneFilter,
} from '../utils/diegeticWorld/diegeticWorldCompassEngine';

export interface DiegeticWorldCompassProps {
  language: AppLanguage;
  saveId?: string;
  playerLevel?: number;
}

export const DiegeticWorldCompass: React.FC<DiegeticWorldCompassProps> = ({
  language,
  saveId = 'default',
  playerLevel = 1,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [zoneFilter, setZoneFilter] = useState<CompassZoneFilter>('all');
  const isEn = language === 'en';

  const entries = useMemo(
    () => buildDiegeticCompassEntries(saveId, playerLevel, zoneFilter),
    [saveId, playerLevel, zoneFilter, isExpanded],
  );

  return (
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      className="pointer-events-auto fixed bottom-24 right-3 z-30 flex flex-col items-end gap-2"
    >
      {isExpanded && (
        <section
          aria-label={isEn ? '3D Planet Landmarks Compass' : 'قطب‌نمای مکان‌های زنده سیاره'}
          className="w-[min(86vw,290px)] rounded-2xl border border-cyan-400/50 bg-slate-950/95 p-2.5 text-slate-100 shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
            <span className="text-xs font-black text-cyan-200">
              {isEn ? 'Fly to 3D Landmarks' : 'پرواز به مکان‌های سیاره'}
            </span>
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              aria-label={isEn ? 'Close compass' : 'بستن قطب‌نما'}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mb-2 flex items-center gap-1">
            {(
              [
                ['all', isEn ? 'All' : 'همه'],
                ['surface', isEn ? 'Surface' : 'سطح'],
                ['sky', isEn ? 'Sky' : 'آسمان'],
                ['orbit', isEn ? 'Orbit' : 'مدار'],
              ] as const
            ).map(([zone, label]) => (
              <button
                key={zone}
                type="button"
                onClick={() => setZoneFilter(zone)}
                className={`min-h-[32px] flex-1 rounded-lg px-2 text-[11px] font-bold transition cursor-pointer ${
                  zoneFilter === zone
                    ? 'bg-cyan-400 text-slate-950'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="max-h-56 space-y-1 overflow-y-auto pr-0.5">
            {entries.map(({ spec }) => (
              <button
                key={spec.id}
                type="button"
                onClick={() => {
                  flyCameraToCompassLandmark(spec.id);
                  setIsExpanded(false);
                }}
                className="min-h-[44px] w-full flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/90 px-2.5 py-1.5 text-start text-xs font-bold text-slate-100 transition hover:border-cyan-400/60 hover:bg-cyan-950/60 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span aria-hidden="true">{spec.icon}</span>
                  <span className="truncate">{isEn ? spec.titleEn : spec.titleFa}</span>
                </span>
                <span className="shrink-0 text-[10px] font-extrabold text-cyan-300">
                  {isEn ? 'Fly' : 'پرواز'}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-expanded={isExpanded}
        aria-label={isEn ? '3D Planet Compass' : 'قطب‌نمای مکان‌های سه‌بعدی سیاره'}
        className="flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-full border border-cyan-400/65 bg-slate-950/95 px-3 text-xs font-black text-cyan-200 shadow-lg transition hover:border-cyan-300 hover:bg-slate-900 cursor-pointer"
      >
        <Compass className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
        <span className="hidden sm:inline">{isEn ? 'Landmarks' : 'مکان‌ها'}</span>
      </button>
    </div>
  );
};

export default DiegeticWorldCompass;
