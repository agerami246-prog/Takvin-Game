import React from 'react';
import {
  MacroEconomyState,
  MarketCommodityId,
  evaluateFinancialStability,
} from '../utils/macroEconomyEngine';

export interface MacroEconomyPanelProps {
  economy: MacroEconomyState;
  currentGold: number;
  onMintCoins: (amountGold: number) => void;
  onTakeLoan: (principalGold: number) => void;
  onRepayLoan: (paymentGold: number) => void;
  onTradeStock: (
    commodityId: MarketCommodityId,
    action: 'buy' | 'sell',
    quantity: number
  ) => void;
}

export const MacroEconomyPanel: React.FC<MacroEconomyPanelProps> = ({
  economy,
  currentGold,
  onMintCoins,
  onTakeLoan,
  onRepayLoan,
  onTradeStock,
}) => {
  const stability = evaluateFinancialStability(economy);

  const statusBadgeClass =
    stability.status === 'financial_crisis'
      ? 'bg-red-500/20 text-red-300 border-red-500/40'
      : stability.status === 'inflationary'
      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

  const canRepay = economy.activeLoanDebt > 0 && currentGold > 0;

  return (
    <div
      dir="rtl"
      className="w-full rounded-2xl border border-amber-500/30 bg-slate-950/90 p-3 text-slate-100 shadow-lg space-y-3"
    >
      {/* Macro Summary Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-amber-300">
            شاخص‌های اقتصاد کلان
          </h3>
          <span
            className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${statusBadgeClass}`}
          >
            {stability.statusFa}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
            <div className="text-slate-400">نرخ تورم</div>
            <div className="mt-0.5 font-bold text-amber-300">
              {economy.inflationRatePercent}٪
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
            <div className="text-slate-400">نرخ ارز بین‌سیاره‌ای</div>
            <div className="mt-0.5 font-bold text-cyan-300">
              {economy.exchangeRateIndex.toFixed(2)}x
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
            <div className="text-slate-400">بدهی کلان</div>
            <div className="mt-0.5 font-bold text-rose-300">
              {economy.activeLoanDebt} طلا
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
            <div className="text-slate-400">ارزش سبد بورس</div>
            <div className="mt-0.5 font-bold text-emerald-300">
              {stability.portfolioValueGold} طلا
            </div>
          </div>
        </div>
      </div>

      {/* Central Bank & Loans */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-200">بانک مرکزی و وام</span>
          <span className="text-slate-400">
            بهره سالانه: {economy.loanInterestRatePercent}٪ ({stability.yearlyDebtServiceGold} طلا)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onMintCoins(500)}
            className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition"
          >
            ضرب ۵۰۰ سکه
          </button>

          <button
            type="button"
            onClick={() => onTakeLoan(1000)}
            className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 transition"
          >
            دریافت وام ۱۰۰۰ طلا
          </button>

          <button
            type="button"
            disabled={!canRepay}
            onClick={() => onRepayLoan(500)}
            className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            بازپرداخت ۵۰۰ طلا
          </button>
        </div>
      </div>

      {/* Resource Stock Market */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-200">
            بورس منابع کهکشانی
          </h4>
          <span className="text-[11px] text-slate-400">
            موجودی: {currentGold} طلا
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {economy.commodities.map((item) => {
            const isPositive = item.changePercent >= 0;
            const canBuy = currentGold >= item.priceGold;
            const canSell = item.sharesOwned >= 1;

            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-100">{item.nameFa}</span>
                  <span
                    className={`font-semibold ${
                      isPositive ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {isPositive ? `+${item.changePercent}٪` : `${item.changePercent}٪`}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>قیمت: {item.priceGold} طلا</span>
                  <span>سهام: {item.sharesOwned}</span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={!canBuy}
                    onClick={() => onTradeStock(item.id, 'buy', 1)}
                    className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    خرید ۱ سهم
                  </button>
                  <button
                    type="button"
                    disabled={!canSell}
                    onClick={() => onTradeStock(item.id, 'sell', 1)}
                    className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    فروش ۱ سهم
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default MacroEconomyPanel;
