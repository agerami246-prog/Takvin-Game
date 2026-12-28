import React, { useState } from 'react';
import type { AlienFaction } from '../utils/diplomacyEngine';
import {
  calculateTradeQuote,
  computeFactionTariffRate,
  GALACTIC_TRADE_CONFIG,
  type GalacticMarketPrices,
  type TradeResourcesBag,
  type TradeResourceType,
  type TradeRouteState,
} from '../utils/galacticTradeEngine';

export interface GalacticTradePanelProps {
  resources: TradeResourcesBag;
  prices: GalacticMarketPrices;
  routes: TradeRouteState[];
  factions: AlienFaction[];
  onExecuteTrade: (
    resource: TradeResourceType,
    quantity: number,
    side: 'buy' | 'sell',
  ) => void;
  onCreateRoute: (
    factionId: string,
    exportResource: TradeResourceType,
    volumePerTick: number,
  ) => void;
  onToggleRoute: (routeId: string) => void;
}

const RESOURCE_META: ReadonlyArray<{
  key: TradeResourceType;
  labelFa: string;
  icon: string;
  accentClass: string;
}> = [
  {
    key: 'food',
    labelFa: 'غذا',
    icon: '🌾',
    accentClass: 'border-emerald-500/30 bg-emerald-950/30 text-emerald-300',
  },
  {
    key: 'materials',
    labelFa: 'مصالح',
    icon: '⚙️',
    accentClass: 'border-amber-500/30 bg-amber-950/30 text-amber-300',
  },
  {
    key: 'energy',
    labelFa: 'انرژی',
    icon: '⚡',
    accentClass: 'border-cyan-500/30 bg-cyan-950/30 text-cyan-300',
  },
];

const TRADE_BATCH_QUANTITY = 50;

export const GalacticTradePanel: React.FC<GalacticTradePanelProps> = ({
  resources,
  prices,
  routes,
  factions,
  onExecuteTrade,
  onCreateRoute,
  onToggleRoute,
}) => {
  const eligibleFactions = (Array.isArray(factions) ? factions : []).filter(
    (f) => !f.atWar && f.stance !== 'war' && f.stance !== 'hostile' && f.relation > -40,
  );

  const [selectedFactionId, setSelectedFactionId] = useState<string>(
    eligibleFactions[0]?.id ?? '',
  );
  const [selectedResource, setSelectedResource] = useState<TradeResourceType>('materials');
  const [volumePerTick, setVolumePerTick] = useState<number>(25);

  const effectiveFactionId =
    eligibleFactions.some((f) => f.id === selectedFactionId)
      ? selectedFactionId
      : (eligibleFactions[0]?.id ?? '');

  const selectedFaction = eligibleFactions.find((f) => f.id === effectiveFactionId);
  const previewTariffPercent = selectedFaction
    ? Math.round(computeFactionTariffRate(selectedFaction) * 100)
    : Math.round(GALACTIC_TRADE_CONFIG.baseRouteTariffRate * 100);

  const handleCreateRouteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveFactionId || volumePerTick <= 0) return;
    onCreateRoute(effectiveFactionId, selectedResource, volumePerTick);
  };

  return (
    <div
      dir="rtl"
      className="w-full rounded-2xl border border-indigo-500/30 bg-slate-950/90 p-3.5 text-slate-100 shadow-xl backdrop-blur-md space-y-4"
    >
      {/* Header & Gold Balance */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div>
          <h3 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
            <span>🛸</span>
            <span>شبکه تجارت و بازار آزاد کهکشانی</span>
          </h3>
          <p className="text-[11px] text-slate-400">
            معامله آنی منابع با تعرفه بازار آزاد و مدیریت کاروان‌های صادراتی بین‌سیاره‌ای
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-950/40 px-3 py-1 text-xs">
          <span className="text-slate-300">خزانه طلا:</span>
          <span className="font-bold text-amber-300">{resources.gold} 🪙</span>
        </div>
      </div>

      {/* Section 1: Spot Market (بازار آزاد کهکشانی) */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-200">
            بازار آزاد کهکشانی (Spot Market)
          </h4>
          <span className="text-[11px] text-slate-400">
            تعرفه بازار آزاد: {Math.round(GALACTIC_TRADE_CONFIG.defaultSpotTariffRate * 100)}٪
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {RESOURCE_META.map((item) => {
            const unitPrice = prices[item.key];
            const currentStock = resources[item.key];
            const buyQuote = calculateTradeQuote(
              item.key,
              TRADE_BATCH_QUANTITY,
              'buy',
              prices,
            );
            const sellQuote = calculateTradeQuote(
              item.key,
              TRADE_BATCH_QUANTITY,
              'sell',
              prices,
            );
            const canBuy = resources.gold >= buyQuote.netGold;
            const canSell = currentStock >= TRADE_BATCH_QUANTITY;

            return (
              <div
                key={item.key}
                className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 ${item.accentClass}`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="text-base">{item.icon}</span>
                    <span className="text-xs font-bold">{item.labelFa}</span>
                  </div>
                  <span className="rounded-md bg-slate-900/80 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                    هر واحد: {unitPrice} طلا
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span>موجودی انبار:</span>
                  <span className="font-mono font-semibold">{currentStock}</span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={!canBuy}
                    onClick={() =>
                      onExecuteTrade(item.key, TRADE_BATCH_QUANTITY, 'buy')
                    }
                    className="rounded-lg border border-emerald-500/40 bg-emerald-600/25 px-2 py-1.5 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-600/40 disabled:cursor-not-allowed disabled:opacity-40"
                    title={`هزینه خرید با تعرفه: ${buyQuote.netGold} طلا`}
                  >
                    خرید +{TRADE_BATCH_QUANTITY} ({buyQuote.netGold}🪙)
                  </button>
                  <button
                    type="button"
                    disabled={!canSell}
                    onClick={() =>
                      onExecuteTrade(item.key, TRADE_BATCH_QUANTITY, 'sell')
                    }
                    className="rounded-lg border border-amber-500/40 bg-amber-600/25 px-2 py-1.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-600/40 disabled:cursor-not-allowed disabled:opacity-40"
                    title={`درآمد فروش پس از تعرفه: ${sellQuote.netGold} طلا`}
                  >
                    فروش -{TRADE_BATCH_QUANTITY} (+{sellQuote.netGold}🪙)
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: New Trade Route (ایجاد مسیر کاروان فضایی) */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-indigo-300">
            ایجاد مسیر کاروان فضایی
          </h4>
          {selectedFaction && (
            <span className="text-[11px] text-emerald-300">
              تعرفه گمرکی مقصد: {previewTariffPercent}٪
            </span>
          )}
        </div>

        {eligibleFactions.length === 0 ? (
          <p className="text-xs text-slate-400">
            در حال حاضر جناح غیرخصمانه‌ای برای گشایش مسیر تجاری در دسترس نیست.
          </p>
        ) : (
          <form
            onSubmit={handleCreateRouteSubmit}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end"
          >
            <div className="flex flex-col gap-1">
              <label className="text-[11px] text-slate-400">جناح مقصد</label>
              <select
                value={effectiveFactionId}
                onChange={(e) => setSelectedFactionId(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {eligibleFactions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nameFa} (رابطه: {f.relation})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[11px] text-slate-400">منبع صادراتی</label>
              <select
                value={selectedResource}
                onChange={(e) =>
                  setSelectedResource(e.target.value as TradeResourceType)
                }
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {RESOURCE_META.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.icon} {r.labelFa}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[11px] text-slate-400">
                حجم هر چرخه: {volumePerTick} واحد
              </label>
              <select
                value={volumePerTick}
                onChange={(e) => setVolumePerTick(Number(e.target.value))}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                <option value={15}>۱۵ واحد در سال</option>
                <option value={25}>۲۵ واحد در سال</option>
                <option value={50}>۵۰ واحد در سال</option>
                <option value={100}>۱۰۰ واحد در سال</option>
              </select>
            </div>

            <button
              type="submit"
              className="rounded-lg border border-indigo-500/50 bg-indigo-600/80 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-indigo-500"
            >
              ایجاد مسیر تجاری
            </button>
          </form>
        )}
      </section>

      {/* Section 3: Active Routes (مسیرهای فعال) */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-200">مسیرهای فعال</h4>
          <span className="text-[11px] text-slate-400">
            تعداد کل مسیرها: {routes.length}
          </span>
        </div>

        {routes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-3 text-center text-xs text-slate-400">
            هنوز هیچ کاروان تجاری فضایی ثبت نشده است.
          </div>
        ) : (
          <div className="space-y-1.5">
            {routes.map((route) => {
              const resMeta =
                RESOURCE_META.find((r) => r.key === route.exportResource) ??
                RESOURCE_META[0];
              const quote = calculateTradeQuote(
                route.exportResource,
                route.volumePerTick,
                'sell',
                prices,
                route.tariffRate,
              );

              return (
                <div
                  key={route.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm">{resMeta.icon}</span>
                    <div>
                      <div className="font-bold text-slate-100">
                        {route.factionNameFa}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        صادرات {route.volumePerTick} واحد {resMeta.labelFa} · تعرفه{' '}
                        {Math.round(route.tariffRate * 100)}٪ · عواید هر سال:{' '}
                        <span className="text-amber-300 font-semibold">
                          +{quote.netGold} طلا
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        route.active
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      }`}
                    >
                      {route.active ? 'فعال' : 'متوقف'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleRoute(route.id)}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700"
                    >
                      {route.active ? 'توقف موقت' : 'ازسرگیری'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default GalacticTradePanel;
