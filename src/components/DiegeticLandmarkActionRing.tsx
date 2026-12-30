/**
 * رابط لمسی حلقه اکشن بافتی لندمارک‌های سیاره (فاز ۸ از نقشه‌راه ۶ — فاز ۲۰۸ کل)
 *
 * هنگام کلیک روی هر بنای سه‌بعدی زنده روی سیاره، بدون باز کردن منوهای شلوغ و تودرتو،
 * یک کارت اکشن سبک و راست‌به‌چپ با دکمه‌های لمسی >= 44px و بدون backdrop-filter سنگین نمایش می‌دهد.
 */

import React, { useEffect, useState } from 'react';
import { Compass, X } from 'lucide-react';
import type { AppLanguage } from '../utils/i18nEngine';
import {
  clearDiegeticLandmarkSelection,
  getDiegeticInteractionRingSnapshot,
  subscribeDiegeticInteractionRing,
  triggerDiegeticLandmarkPrimaryAction,
  type DiegeticInteractionRingSnapshot,
} from '../utils/diegeticWorld/diegeticInteractionRingEngine';
import { dispatchDiegeticCameraFlyTo } from '../utils/diegeticWorld/diegeticCameraFlyToEngine';

export interface DiegeticLandmarkActionRingProps {
  language: AppLanguage;
  villageOriginX?: number;
  villageOriginZ?: number;
}

export const DiegeticLandmarkActionRing: React.FC<DiegeticLandmarkActionRingProps> = ({
  language,
  villageOriginX = 0,
  villageOriginZ = 0,
}) => {
  const [snapshot, setSnapshot] = useState<DiegeticInteractionRingSnapshot>(() =>
    getDiegeticInteractionRingSnapshot(),
  );

  useEffect(() => {
    return subscribeDiegeticInteractionRing(setSnapshot);
  }, []);

  if (!snapshot.isOpen || !snapshot.spec) {
    return null;
  }

  const { spec } = snapshot;
  const isEn = language === 'en';

  return (
    <aside
      dir={isEn ? 'ltr' : 'rtl'}
      aria-label={isEn ? spec.titleEn : spec.titleFa}
      className="pointer-events-auto fixed bottom-24 left-1/2 z-40 w-[min(92vw,390px)] -translate-x-1/2 rounded-2xl border border-amber-400/50 bg-slate-950/95 p-3 text-slate-100 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-lg"
          >
            {spec.icon}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-black text-amber-100">
              {isEn ? spec.titleEn : spec.titleFa}
            </h3>
            <p className="line-clamp-2 text-[11px] leading-snug text-slate-300">
              {isEn ? spec.subtitleEn : spec.subtitleFa}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => clearDiegeticLandmarkSelection()}
          aria-label={isEn ? 'Close' : 'بستن'}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-300 transition hover:border-amber-400/50 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => triggerDiegeticLandmarkPrimaryAction(spec.id)}
          className="min-h-[44px] flex-1 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-black text-slate-950 shadow-md transition hover:bg-amber-300 active:scale-[0.99] cursor-pointer"
        >
          {isEn ? spec.primaryCtaEn : spec.primaryCtaFa}
        </button>
        <button
          type="button"
          onClick={() =>
            dispatchDiegeticCameraFlyTo(spec.id, villageOriginX, villageOriginZ, {
              openActionRingOnArrive: true,
            })
          }
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/45 bg-slate-900 px-3 py-2 text-xs font-bold text-cyan-200 transition hover:border-cyan-300 hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{isEn ? 'Focus' : 'پرواز دوربین'}</span>
        </button>
      </div>
    </aside>
  );
};

export default DiegeticLandmarkActionRing;
