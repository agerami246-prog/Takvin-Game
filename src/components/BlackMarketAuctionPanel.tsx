import React, { useMemo, useState } from 'react';
import {
  Award,
  Clock,
  Coins,
  Cpu,
  Flame,
  Gavel,
  History,
  PackagePlus,
  RefreshCw,
  Rocket,
  Shield,
  Sparkles,
  Tag,
} from 'lucide-react';
import {
  BLACK_MARKET_CONFIG,
  evaluateBlackMarketSummary,
  type AuctionItemCategory,
  type AuctionItemRarity,
  type AuctionListing,
  type BlackMarketAuctionState,
} from '../utils/blackMarketAuctionEngine';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  normalizeLanguage,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';

export interface BlackMarketAuctionPanelProps {
  marketState: BlackMarketAuctionState;
  playerTag: string;
  gold: number;
  language?: AppLanguage;
  onPlaceBid: (listingId: string, bidAmount: number) => void;
  onBuyout: (listingId: string) => void;
  onListQuickItem: (category: AuctionItemCategory) => void;
  onRefreshMarket: () => void;
}

type CategoryFilter = 'all' | AuctionItemCategory;

const RARITY_STYLES: Record<
  AuctionItemRarity,
  { badgeClass: string; borderClass: string; labelFa: string; labelEn: string }
> = {
  rare: {
    badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
    borderClass: 'border-sky-500/25',
    labelFa: 'کمیاب',
    labelEn: 'Rare',
  },
  epic: {
    badgeClass: 'border-purple-400/40 bg-purple-500/15 text-purple-200',
    borderClass: 'border-purple-500/30',
    labelFa: 'حماسی',
    labelEn: 'Epic',
  },
  legendary: {
    badgeClass: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
    borderClass: 'border-amber-500/35',
    labelFa: 'افسانه‌ای',
    labelEn: 'Legendary',
  },
};

function getCategoryLabel(
  category: AuctionItemCategory,
  lang: AppLanguage,
): string {
  switch (category) {
    case 'rare_resource':
      return pickLocalizedText('منابع کمیاب', 'Rare Resources', lang);
    case 'ship_blueprint':
      return pickLocalizedText('نقشه سفینه', 'Ship Blueprints', lang);
    case 'ancient_relic':
    default:
      return pickLocalizedText('عتیقه‌ها', 'Relics', lang);
  }
}

export const BlackMarketAuctionPanel: React.FC<BlackMarketAuctionPanelProps> = ({
  marketState,
  playerTag,
  gold,
  language = 'fa',
  onPlaceBid,
  onBuyout,
  onListQuickItem,
  onRefreshMarket,
}) => {
  const activeLanguage = normalizeLanguage(language);
  const direction = getLanguageDirection(activeLanguage);
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>('all');

  const safeGold =
    typeof gold === 'number' && Number.isFinite(gold) ? Math.max(0, gold) : 0;
  const sanitizedTag =
    typeof playerTag === 'string' && playerTag.trim().length > 0
      ? playerTag.trim()
      : '#ARC-0000';

  const summary = useMemo(
    () => evaluateBlackMarketSummary(marketState, sanitizedTag),
    [marketState, sanitizedTag],
  );

  const activeListings = useMemo(() => {
    const list = Array.isArray(marketState?.listings)
      ? marketState.listings.filter((l) => !l.resolved)
      : [];
    if (selectedCategory === 'all') {
      return list;
    }
    return list.filter((l) => l.category === selectedCategory);
  }, [marketState?.listings, selectedCategory]);

  const canRefresh = safeGold >= BLACK_MARKET_CONFIG.refreshMarketCost;
  const canPostNewItem =
    summary.playerActiveListings < BLACK_MARKET_CONFIG.maxPlayerActiveListings;

  const filterOptions: ReadonlyArray<{
    key: CategoryFilter;
    labelFa: string;
    labelEn: string;
  }> = [
    { key: 'all', labelFa: 'همه', labelEn: 'All' },
    { key: 'rare_resource', labelFa: 'منابع کمیاب', labelEn: 'Rare Resources' },
    {
      key: 'ship_blueprint',
      labelFa: 'نقشه سفینه',
      labelEn: 'Ship Blueprints',
    },
    { key: 'ancient_relic', labelFa: 'عتیقه‌ها', labelEn: 'Relics' },
  ];

  const recentLogs = Array.isArray(marketState?.recentLogs)
    ? marketState.recentLogs.slice(0, BLACK_MARKET_CONFIG.maxRecentLogs)
    : [];

  return (
    <section
      dir={direction}
      aria-label={pickLocalizedText(
        'بازار سیاه و حراجی آنلاین کهکشانی',
        'Black Market & Galactic Auction House',
        activeLanguage,
      )}
      className="w-full rounded-2xl border border-amber-500/30 bg-[#080b18]/95 p-3.5 sm:p-4 text-slate-100 shadow-2xl space-y-3.5"
    >
      {/* 1. Black Market Header & Reputation Bar */}
      <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
              <Gavel className="w-4 h-4 text-amber-300" aria-hidden={true} />
            </div>
            <div>
              <h2 className="text-sm font-black text-white leading-tight">
                {pickLocalizedText(
                  'بازار سیاه و حراجی کهکشانی',
                  'Black Market & Auction House',
                  activeLanguage,
                )}
              </h2>
              <p className="text-[11px] text-slate-400">
                {pickLocalizedText(
                  `رتبه: ${summary.rankFa} • شناسه: ${sanitizedTag}`,
                  `Rank: ${summary.rankEn} • Tag: ${sanitizedTag}`,
                  activeLanguage,
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!canRefresh}
            onClick={onRefreshMarket}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
            <span>
              {pickLocalizedText(
                'نوسازی بازار (۲۵ طلا)',
                'Refresh Market (25 Gold)',
                activeLanguage,
              )}
            </span>
          </button>
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1.5 border-t border-white/10 text-[11px]">
          <div className="rounded-lg border border-white/5 bg-slate-950/60 px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-slate-400 flex items-center gap-1">
              <Award className="w-3 h-3 text-amber-300" aria-hidden={true} />
              <span>{pickLocalizedText('اعتبار', 'Reputation', activeLanguage)}</span>
            </span>
            <span className="font-bold text-amber-300">
              {formatLocalizedNumber(marketState.reputationLevel, activeLanguage)}
            </span>
          </div>

          <div className="rounded-lg border border-white/5 bg-slate-950/60 px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-slate-400 flex items-center gap-1">
              <Tag className="w-3 h-3 text-rose-300" aria-hidden={true} />
              <span>{pickLocalizedText('کارمزد', 'Broker Fee', activeLanguage)}</span>
            </span>
            <span className="font-bold text-rose-200">
              {formatLocalizedNumber(summary.brokerFeePercent, activeLanguage)}%
            </span>
          </div>

          <div className="rounded-lg border border-white/5 bg-slate-950/60 px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-slate-400 flex items-center gap-1">
              <Flame className="w-3 h-3 text-emerald-300" aria-hidden={true} />
              <span>{pickLocalizedText('حراج فعال', 'Active Lots', activeLanguage)}</span>
            </span>
            <span className="font-bold text-emerald-200">
              {formatLocalizedNumber(summary.activeListingsCount, activeLanguage)}
            </span>
          </div>

          <div className="rounded-lg border border-white/5 bg-slate-950/60 px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-slate-400 flex items-center gap-1">
              <Coins className="w-3 h-3 text-yellow-300" aria-hidden={true} />
              <span>{pickLocalizedText('طلای شما', 'Your Gold', activeLanguage)}</span>
            </span>
            <span className="font-bold text-yellow-300">
              {formatLocalizedNumber(safeGold, activeLanguage)}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5" role="tablist">
        {filterOptions.map((option) => {
          const isSelected = selectedCategory === option.key;
          return (
            <button
              key={option.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedCategory(option.key)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                isSelected
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              {pickLocalizedText(option.labelFa, option.labelEn, activeLanguage)}
            </button>
          );
        })}
      </div>

      {/* 3. Live Auction Lots */}
      <div className="space-y-2">
        {activeListings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-4 text-center text-xs text-slate-400">
            {pickLocalizedText(
              'در این دسته‌بندی هیچ حراجی فعالی وجود ندارد.',
              'No active auction lots in this category.',
              activeLanguage,
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {activeListings.map((listing: AuctionListing) => {
              const rarityStyle = RARITY_STYLES[listing.rarity];
              const isLeading =
                !listing.isPlayerListing &&
                listing.highestBidderTag === sanitizedTag;
              const nextBidAmount = listing.currentBid + 20;
              const canBid =
                !listing.isPlayerListing &&
                !listing.resolved &&
                listing.turnsRemaining > 0 &&
                safeGold >= nextBidAmount;
              const canBuyout =
                !listing.isPlayerListing &&
                !listing.resolved &&
                safeGold >= listing.buyoutPrice;

              return (
                <article
                  key={listing.id}
                  className={`rounded-xl border bg-slate-900/80 p-3 flex flex-col justify-between gap-2.5 ${rarityStyle.borderClass}`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-extrabold text-white leading-snug">
                          {pickLocalizedText(
                            listing.titleFa,
                            listing.titleEn,
                            activeLanguage,
                          )}
                        </h3>
                        <p className="text-[10px] text-slate-400">
                          {getCategoryLabel(listing.category, activeLanguage)} •{' '}
                          {pickLocalizedText('فروشنده:', 'Seller:', activeLanguage)}{' '}
                          <span className="font-mono text-slate-300">
                            {listing.sellerTag}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${rarityStyle.badgeClass}`}
                        >
                          {pickLocalizedText(
                            rarityStyle.labelFa,
                            rarityStyle.labelEn,
                            activeLanguage,
                          )}
                        </span>
                        {listing.isPlayerListing && (
                          <span className="rounded-md border border-indigo-400/40 bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-200">
                            {pickLocalizedText(
                              'آگهی شما',
                              'Your Listing',
                              activeLanguage,
                            )}
                          </span>
                        )}
                        {isLeading && (
                          <span className="rounded-md border border-emerald-400/40 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                            {pickLocalizedText(
                              'بالاترین پیشنهاد',
                              'Leading Bid',
                              activeLanguage,
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Rewards preview */}
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-300 bg-slate-950/60 rounded-lg px-2 py-1 border border-white/5">
                      <span>
                        ⚡ +{formatLocalizedNumber(listing.rewardEnergy, activeLanguage)}{' '}
                        {pickLocalizedText('انرژی', 'Energy', activeLanguage)}
                      </span>
                      <span>
                        ⚙️ +{formatLocalizedNumber(listing.rewardMaterials, activeLanguage)}{' '}
                        {pickLocalizedText('مصالح', 'Mat', activeLanguage)}
                      </span>
                      <span>
                        🛡️ +{formatLocalizedNumber(listing.bonusPower, activeLanguage)}{' '}
                        {pickLocalizedText('قدرت', 'Power', activeLanguage)}
                      </span>
                    </div>

                    {/* Prices & Remaining turns */}
                    <div className="grid grid-cols-3 gap-1.5 text-[11px] pt-0.5">
                      <div>
                        <span className="block text-[10px] text-slate-400">
                          {pickLocalizedText('پیشنهاد فعلی', 'Current Bid', activeLanguage)}
                        </span>
                        <span className="font-bold text-amber-300">
                          {formatLocalizedNumber(listing.currentBid, activeLanguage)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400">
                          {pickLocalizedText('خرید فوری', 'Buyout', activeLanguage)}
                        </span>
                        <span className="font-bold text-emerald-300">
                          {formatLocalizedNumber(listing.buyoutPrice, activeLanguage)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400">
                          {pickLocalizedText('زمان باقی‌مانده', 'Turns Left', activeLanguage)}
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold text-sky-200">
                          <Clock className="w-3 h-3" aria-hidden={true} />
                          {formatLocalizedNumber(listing.turnsRemaining, activeLanguage)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/5">
                    <button
                      type="button"
                      disabled={!canBid}
                      onClick={() => onPlaceBid(listing.id, nextBidAmount)}
                      className="rounded-lg border border-amber-400/40 bg-amber-500/20 px-2 py-1.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {pickLocalizedText('پیشنهاد (+۲۰)', 'Bid (+20)', activeLanguage)}
                    </button>
                    <button
                      type="button"
                      disabled={!canBuyout}
                      onClick={() => onBuyout(listing.id)}
                      className="rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2 py-1.5 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {pickLocalizedText('خرید فوری', 'Buyout', activeLanguage)}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Quick Sell / Post to Auction */}
      <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
            <PackagePlus className="w-3.5 h-3.5 text-indigo-300" aria-hidden={true} />
            <span>
              {pickLocalizedText(
                'فروش سریع و ثبت در حراجی',
                'Quick Sell / Post to Auction',
                activeLanguage,
              )}
            </span>
          </h3>
          <span className="text-[10px] text-slate-400">
            {pickLocalizedText(
              `آگهی‌های فعال شما: ${formatLocalizedNumber(summary.playerActiveListings, activeLanguage)} از ${formatLocalizedNumber(BLACK_MARKET_CONFIG.maxPlayerActiveListings, activeLanguage)}`,
              `Your active listings: ${formatLocalizedNumber(summary.playerActiveListings, activeLanguage)} / ${formatLocalizedNumber(BLACK_MARKET_CONFIG.maxPlayerActiveListings, activeLanguage)}`,
              activeLanguage,
            )}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!canPostNewItem}
            onClick={() => onListQuickItem('rare_resource')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-2 text-[11px] font-bold text-sky-200 transition hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Cpu className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
            <span>
              {pickLocalizedText(
                'حراج بسته منابع کمیاب',
                'Post Rare Resource Pack',
                activeLanguage,
              )}
            </span>
          </button>

          <button
            type="button"
            disabled={!canPostNewItem}
            onClick={() => onListQuickItem('ship_blueprint')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-purple-400/35 bg-purple-500/15 px-2.5 py-2 text-[11px] font-bold text-purple-200 transition hover:bg-purple-500/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Rocket className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
            <span>
              {pickLocalizedText(
                'حراج نقشه سفینه',
                'Post Ship Blueprint',
                activeLanguage,
              )}
            </span>
          </button>

          <button
            type="button"
            disabled={!canPostNewItem}
            onClick={() => onListQuickItem('ancient_relic')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-2 text-[11px] font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
            <span>
              {pickLocalizedText(
                'حراج عتیقه باستانی',
                'Post Ancient Relic',
                activeLanguage,
              )}
            </span>
          </button>
        </div>
      </div>

      {/* 5. Recent Trade Ledger */}
      <div className="rounded-xl border border-white/10 bg-slate-900/65 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-slate-300" aria-hidden={true} />
            <span>
              {pickLocalizedText(
                'دفتر کل معاملات اخیر',
                'Recent Trade Ledger',
                activeLanguage,
              )}
            </span>
          </h3>
          <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
            <Shield className="w-3 h-3" aria-hidden={true} />
            <span>
              {pickLocalizedText(
                `کل معاملات: ${formatLocalizedNumber(summary.totalDeals, activeLanguage)}`,
                `Total deals: ${formatLocalizedNumber(summary.totalDeals, activeLanguage)}`,
                activeLanguage,
              )}
            </span>
          </span>
        </div>

        {recentLogs.length === 0 ? (
          <p className="text-[11px] text-slate-400">
            {pickLocalizedText(
              'هنوز هیچ معامله‌ای در بازار سیاه ثبت نشده است.',
              'No black market transactions recorded yet.',
              activeLanguage,
            )}
          </p>
        ) : (
          <ul className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
            {recentLogs.map((log) => {
              const deltaPositive = log.goldDelta > 0;
              const deltaNegative = log.goldDelta < 0;
              return (
                <li
                  key={log.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-slate-950/60 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="truncate text-slate-200">
                    {pickLocalizedText(log.titleFa, log.titleEn, activeLanguage)}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {log.goldDelta !== 0 && (
                      <span
                        className={`font-bold ${
                          deltaPositive
                            ? 'text-emerald-300'
                            : deltaNegative
                              ? 'text-rose-300'
                              : 'text-slate-300'
                        }`}
                      >
                        {deltaPositive ? '+' : ''}
                        {formatLocalizedNumber(log.goldDelta, activeLanguage)}
                      </span>
                    )}
                    <span className="text-[10px] text-slate-400">
                      {pickLocalizedText(
                        `سال ${formatLocalizedNumber(log.year, activeLanguage)}`,
                        `Y${formatLocalizedNumber(log.year, activeLanguage)}`,
                        activeLanguage,
                      )}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};

export default BlackMarketAuctionPanel;
