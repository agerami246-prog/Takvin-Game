import React, { useEffect } from 'react';
import { Crown, Handshake, Shield, Swords, X } from 'lucide-react';
import { getNativeCityIncome, type NativeCitySpec } from '../data/planetLore';
import type { NativeCityRelationStatus } from '../types/game';

export interface CityInteractionModalProps {
  city: NativeCitySpec;
  status: 'neutral' | NativeCityRelationStatus;
  playerGold: number;
  playerWisdom: number;
  playerArmyPower: number;
  justSignedTreaty?: boolean;
  onSignTreaty: (city: NativeCitySpec) => boolean;
  onAttackCity: (city: NativeCitySpec) => void;
  onClose: () => void;
}

export const CityInteractionModal: React.FC<CityInteractionModalProps> = ({
  city,
  status,
  playerGold,
  playerWisdom,
  playerArmyPower,
  justSignedTreaty = false,
  onSignTreaty,
  onAttackCity,
  onClose,
}) => {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const isControlled = status === 'allied' || status === 'conquered';
  const income = getNativeCityIncome(city, isControlled ? status : 'allied');
  const hasEnoughGold = playerGold >= city.treatyCost.gold;
  const hasEnoughWisdom = playerWisdom >= city.treatyCost.wisdom;
  const canSignTreaty = hasEnoughGold && hasEnoughWisdom;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={`تعامل با ${city.name}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] my-auto overflow-y-auto overscroll-contain rounded-2xl border border-slate-700/80 bg-[#0b1120] text-slate-100 shadow-[0_24px_70px_rgba(0,0,0,0.85)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* سرصفحه پنجره */}
        <div className="sticky top-0 z-20 flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-800 bg-[#10182d]">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xl shrink-0" aria-hidden="true">
                {city.icon}
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                {city.name}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300">
              <span>نژاد بومی: {city.raceName}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-amber-300 font-semibold">تخصص: {city.specialty}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره تعامل شهر"
            className="relative z-50 w-10 h-10 min-w-9 min-h-9 inline-flex items-center justify-center rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* بدنه اطلاعات نژاد، قدرت نظامی و گزینه‌های تعامل */}
        <div className="p-4 sm:p-5 space-y-4 sm:space-y-5">
          {/* توضیحات توانایی ویژه و قدرت نظامی */}
          <div className="space-y-3">
            <p className="text-xs sm:text-sm leading-relaxed text-slate-300">
              {city.description}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 px-3.5 rounded-xl bg-[#131c33] border border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Shield className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                <span>قدرت نظامی بومی:</span>
                <span className="font-extrabold text-rose-300 tabular-nums">
                  {city.militaryPower.toLocaleString('fa-IR')}
                </span>
              </div>
              <div className="text-xs text-slate-400 tabular-nums">
                قدرت ارتش شما:{' '}
                <span
                  className={`font-bold ${
                    playerArmyPower >= city.militaryPower ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {playerArmyPower.toLocaleString('fa-IR')}
                </span>
              </div>
            </div>
          </div>

          {/* پیام تبریک بلافاصله پس از امضای تفاهمنامه */}
          {justSignedTreaty && (
            <div className="rounded-xl bg-emerald-950/75 border border-emerald-400/50 px-4 py-3 text-xs sm:text-sm font-bold text-emerald-200 leading-relaxed">
              🎉 تبریک! تفاهمنامه همکاری با {city.name} با موفقیت امضا شد و نژاد {city.raceName} اکنون متحد امپراتوری شماست.
            </div>
          )}

          {/* وضعیت شهر اگر قبلاً متحد یا فتح شده باشد */}
          {isControlled ? (
            <div className="rounded-2xl border border-amber-400/50 bg-[#151d34] p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Crown className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
                  <span className="text-sm sm:text-base font-extrabold text-amber-200">
                    تحت فرمان امپراتوری شما 👑
                  </span>
                </div>
                <span className="text-xs font-bold text-slate-300 whitespace-nowrap">
                  {status === 'allied' ? 'متحد صلح 🤝' : 'فتح‌شده ⚔️'}
                </span>
              </div>

              <div className="border-t border-slate-700/70 pt-3 space-y-2.5">
                <div className="text-xs font-semibold text-slate-400">
                  میزان درآمد تولیدی سالانه این شهر برای امپراتوری:
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="rounded-xl bg-[#0b1120] border border-slate-800 px-2.5 py-2">
                    <div className="text-[11px] text-slate-400">طلای تولیدی</div>
                    <div className="text-sm font-extrabold text-amber-300 tabular-nums mt-0.5">
                      +{income.goldPerYear.toLocaleString('fa-IR')} 🪙
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0b1120] border border-slate-800 px-2.5 py-2">
                    <div className="text-[11px] text-slate-400">جمعیت تولیدی</div>
                    <div className="text-sm font-extrabold text-emerald-300 tabular-nums mt-0.5">
                      +{income.populationPerYear.toLocaleString('fa-IR')} 👥
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0b1120] border border-slate-800 px-2.5 py-2">
                    <div className="text-[11px] text-slate-400">دانش تولیدی</div>
                    <div className="text-sm font-extrabold text-violet-300 tabular-nums mt-0.5">
                      +{income.wisdomPerYear.toLocaleString('fa-IR')} 📚
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0b1120] border border-slate-800 px-2.5 py-2">
                    <div className="text-[11px] text-slate-400">انرژی تولیدی</div>
                    <div className="text-sm font-extrabold text-sky-300 tabular-nums mt-0.5">
                      +{income.energyPerYear.toLocaleString('fa-IR')} ⚡
                    </div>
                  </div>
                </div>
                <div className="rounded-xl bg-[#0c1a1c] border border-emerald-500/35 px-3 py-2 text-[11px] text-emerald-200 leading-relaxed">
                  ⚔️ استخدام سربازان و قهرمانان نژاد «{city.raceName}» در سربازخانه و تالار قهرمانان باز شده است.
                </div>
              </div>
            </div>
          ) : (
            /* دو گزینه دیپلماسی و حمله برای شهرهای بی‌طرف */
            <div className="space-y-3">
              {/* گزینه اول: امضای تفاهمنامه همکاری */}
              <div className="rounded-2xl border border-emerald-500/35 bg-[#101c2d] p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-emerald-200 flex items-center gap-1.5">
                      <Handshake className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                      <span>امضای تفاهمنامه همکاری 🤝 (مسالمت‌آمیز)</span>
                    </h3>
                    <p className="text-xs text-slate-300 mt-1">
                      عقد پیمان صلح و دریافت درآمد سالانه (+{income.goldPerYear.toLocaleString('fa-IR')} طلا، +{income.energyPerYear.toLocaleString('fa-IR')} انرژی و +{income.wisdomPerYear.toLocaleString('fa-IR')} دانش)
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                  <span className={hasEnoughGold ? 'text-amber-300 font-bold' : 'text-rose-300 font-bold'}>
                    هزینه طلا: {city.treatyCost.gold.toLocaleString('fa-IR')} 🪙 (موجودی: {playerGold.toLocaleString('fa-IR')})
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className={hasEnoughWisdom ? 'text-violet-300 font-bold' : 'text-rose-300 font-bold'}>
                    هزینه دانش: {city.treatyCost.wisdom.toLocaleString('fa-IR')} 📚 (موجودی: {playerWisdom.toLocaleString('fa-IR')})
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!canSignTreaty}
                  onClick={() => onSignTreaty(city)}
                  className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-colors whitespace-nowrap flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 ${
                    canSignTreaty
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                      : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <Handshake className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {canSignTreaty
                      ? 'امضای تفاهمنامه'
                      : !hasEnoughGold && !hasEnoughWisdom
                        ? 'طلا و دانش کافی نیست'
                        : !hasEnoughGold
                          ? 'طلای کافی برای تفاهمنامه نیست'
                          : 'دانش کافی برای تفاهمنامه نیست'}
                  </span>
                </button>
              </div>

              {/* گزینه دوم: حمله نظامی (تسخیر) */}
              <div className="rounded-2xl border border-rose-500/35 bg-[#1b1224] p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-extrabold text-rose-200 flex items-center gap-1.5">
                    <Swords className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                    <span>حمله نظامی ⚔️ (تسخیر)</span>
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">
                    ورود ارتش و قهرمانان شما به میدان نبرد سه‌بعدی در برابر سپاه {city.raceName}. در صورت پیروزی، شهر فتح شده و تحت فرمان امپراتوری درمی‌آید.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAttackCity(city);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-extrabold transition-colors whitespace-nowrap flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                >
                  <Swords className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>حمله و تسخیر</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
