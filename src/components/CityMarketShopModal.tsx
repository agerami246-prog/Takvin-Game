import React, { useMemo, useState } from 'react';
import {
  getCityMarketCatalog,
  type ManaStoneSafeExchangeEvaluation,
  type MarketShopItem,
  type PlayerShopInventory,
  type ShopItemCategory,
  type ShopItemRarity,
} from '../utils/cityMarketAndShopEngine';

export interface CityMarketShopModalProps {
  cityId: string;
  cityName: string;
  cityLevel: number;
  totalMarketCitiesCount: number;
  gold: number;
  inventory: PlayerShopInventory;
  onBuyItem: (item: MarketShopItem) => void;
  onUseOrEquipItem: (item: MarketShopItem) => void;
  safeManaExchange?: ManaStoneSafeExchangeEvaluation;
  onSafeExchangeManaStone?: () => void;
  onClose: () => void;
}

const CATEGORY_TABS: ReadonlyArray<{ id: ShopItemCategory; labelFa: string }> = [
  { id: 'elixir', labelFa: 'اکسیرها' },
  { id: 'weapon', labelFa: 'سلاح‌ها' },
  { id: 'mana_stone', labelFa: 'سنگ مانا' },
];

const RARITY_STYLES: Record<
  ShopItemRarity,
  { border: string; badgeBg: string; badgeText: string; labelFa: string }
> = {
  common: {
    border: 'border-slate-600/80',
    badgeBg: 'bg-slate-800',
    badgeText: 'text-slate-300',
    labelFa: 'معمولی',
  },
  rare: {
    border: 'border-sky-500/80',
    badgeBg: 'bg-sky-950/90',
    badgeText: 'text-sky-300',
    labelFa: 'کمیاب',
  },
  epic: {
    border: 'border-purple-500/80',
    badgeBg: 'bg-purple-950/90',
    badgeText: 'text-purple-300',
    labelFa: 'حماسی',
  },
  legendary: {
    border: 'border-amber-400/90',
    badgeBg: 'bg-amber-950/90',
    badgeText: 'text-amber-300',
    labelFa: 'افسانه‌ای',
  },
};

export const CityMarketShopModal: React.FC<CityMarketShopModalProps> = ({
  cityId,
  cityName,
  cityLevel,
  totalMarketCitiesCount,
  gold,
  inventory,
  onBuyItem,
  onUseOrEquipItem,
  safeManaExchange,
  onSafeExchangeManaStone,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ShopItemCategory>('elixir');

  const catalog = useMemo(
    () => getCityMarketCatalog(cityId, cityLevel),
    [cityId, cityLevel]
  );

  const filteredItems = useMemo(
    () => catalog.filter((item) => item.category === activeTab),
    [catalog, activeTab]
  );

  const safeGold = Number.isFinite(gold) ? Math.floor(gold) : 0;
  const safeManaStones = Number.isFinite(inventory?.manaStones)
    ? Math.floor(inventory.manaStones)
    : 0;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="بازار و فروشگاه تجهیزات"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Top Header */}
        <div className="border-b border-slate-800 bg-slate-950/90 px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-amber-300 sm:text-lg">
                بازار و فروشگاه تجهیزات
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
                <span className="font-semibold text-white">
                  {cityName || 'شهر'} (سطح {Math.max(1, cityLevel || 1)})
                </span>
                <span className="rounded-md border border-emerald-500/40 bg-emerald-950/70 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                  بازار فعال در {totalMarketCitiesCount} شهر
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 active:scale-95"
            >
              بستن
            </button>
          </div>

          {/* Currency Counters & Active Buff Summary */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-900/90 px-3 py-1.5 text-xs">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                <span className="text-amber-400">طلا:</span>
                <span className="font-bold text-amber-200">{safeGold}</span>
              </div>
              <span className="text-slate-700">|</span>
              <div className="flex items-center gap-1">
                <span className="text-cyan-400">سنگ مانا:</span>
                <span className="font-bold text-cyan-200">{safeManaStones}</span>
              </div>
            </div>

            {inventory?.activeElixirBuffs?.length > 0 && (
              <div className="text-[11px] font-medium text-emerald-300">
                اکسیر فعال: {inventory.activeElixirBuffs.length}
              </div>
            )}
          </div>
        </div>

        {/* Category Tabs */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-slate-800 bg-slate-900/95 p-2">
          {CATEGORY_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  isActive
                    ? 'border border-amber-400/60 bg-amber-500/20 text-amber-200 shadow-xs'
                    : 'border border-slate-800 bg-slate-950/60 text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                {tab.labelFa}
              </button>
            );
          })}
        </div>

        {/* Items List */}
        <div className="flex-1 space-y-2.5 overflow-y-auto p-3 overscroll-contain">
          {activeTab === 'mana_stone' && safeManaExchange && onSafeExchangeManaStone && (
            <div
              data-testid="safe-mana-exchange-card"
              className="rounded-xl border border-cyan-500/45 bg-cyan-950/35 p-3 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-xs font-extrabold text-cyan-200">
                    مبادله امن سنگ مانا (ضد بن‌بست)
                  </h3>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
                    {safeManaExchange.reasonFa}
                  </p>
                </div>
                <span className="shrink-0 rounded-md border border-amber-400/40 bg-amber-950/70 px-2 py-0.5 text-[10px] font-bold text-amber-200 tabular-nums">
                  {safeManaExchange.goldCost} طلا ← +{safeManaExchange.stonesGranted}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[10px] font-semibold text-cyan-300/90 tabular-nums">
                  سهمیه امروز: {safeManaExchange.remainingDailyCap} باقی‌مانده
                </span>
                <button
                  type="button"
                  disabled={!safeManaExchange.canExchange}
                  onClick={onSafeExchangeManaStone}
                  className={`min-h-[44px] px-3.5 rounded-lg text-xs font-extrabold transition ${
                    safeManaExchange.canExchange
                      ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300 active:scale-95 cursor-pointer'
                      : 'cursor-not-allowed border border-slate-700 bg-slate-900 text-slate-500'
                  }`}
                >
                  مبادله امن
                </button>
              </div>
            </div>
          )}

          {filteredItems.map((item) => {
            const style = RARITY_STYLES[item.rarity] ?? RARITY_STYLES.common;
            const ownedCount = Math.max(
              0,
              Math.floor(inventory?.ownedItemCounts?.[item.id] ?? 0)
            );
            const isEquipped =
              item.category === 'weapon' && inventory?.equippedWeaponId === item.id;
            const manaCost = Math.max(0, Math.floor(item.manaStoneCost ?? 0));
            const canAfford =
              safeGold >= item.goldCost && safeManaStones >= manaCost;

            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between gap-2 rounded-xl border-2 ${style.border} bg-slate-950/80 p-3 transition`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-bold text-white">{item.nameFa}</h3>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${style.badgeBg} ${style.badgeText}`}
                      >
                        {style.labelFa}
                      </span>
                      {ownedCount > 0 && (
                        <span className="rounded-md border border-emerald-500/40 bg-emerald-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          موجودی: {ownedCount}
                        </span>
                      )}
                    </div>

                    <p className="mt-1 truncate text-xs text-slate-300">
                      {item.shortEffectFa}
                    </p>
                  </div>

                  {/* Cost Badge */}
                  <div className="flex shrink-0 flex-col items-end text-xs font-bold">
                    <span className="text-amber-300">{item.goldCost} طلا</span>
                    {manaCost > 0 && (
                      <span className="text-[11px] text-cyan-300">
                        + {manaCost} سنگ مانا
                      </span>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-2 pt-1">
                  {ownedCount > 0 && item.category !== 'mana_stone' && (
                    <button
                      type="button"
                      onClick={() => onUseOrEquipItem(item)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                        item.category === 'weapon'
                          ? isEquipped
                            ? 'border border-emerald-400/70 bg-emerald-600/30 text-emerald-200'
                            : 'border border-sky-500/60 bg-sky-600/25 text-sky-200 hover:bg-sky-600/40'
                          : 'border border-purple-500/60 bg-purple-600/25 text-purple-200 hover:bg-purple-600/40'
                      }`}
                    >
                      {item.category === 'weapon'
                        ? isEquipped
                          ? 'تجهیز شده'
                          : 'تجهیز'
                        : 'مصرف'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuyItem(item)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                      canAfford
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 active:scale-95'
                        : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    خرید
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

export default CityMarketShopModal;
