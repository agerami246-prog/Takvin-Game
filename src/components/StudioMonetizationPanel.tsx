import React, { useMemo, useState } from 'react';
import {
  type AppLanguage,
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
} from '../utils/i18nEngine';
import {
  AD_NETWORKS,
  IAP_PACKAGES,
  MARKET_STORES,
  UA_CAMPAIGN_GOLD_COST,
  type AbPricingVariant,
  type AdNetworkId,
  type RewardedAdPlacement,
  type StorefrontId,
  type StudioMonetizationState,
  type UaChannelId,
  evaluateMonetizationKpis,
  getEffectivePackagePrice,
} from '../utils/studioMonetizationEngine';

export interface StudioMonetizationPanelProps {
  studioState: StudioMonetizationState;
  gold: number;
  language?: AppLanguage;
  onSelectStorefront: (storefrontId: StorefrontId) => void;
  onSelectAdNetwork: (networkId: AdNetworkId) => void;
  onPurchasePackage: (packageId: string) => void;
  onWatchRewardedAd: (placement: RewardedAdPlacement) => void;
  onSetAbVariant: (variant: AbPricingVariant) => void;
  onToggleSeasonalSale: () => void;
  onLaunchUaCampaign: (channel: UaChannelId) => void;
  onRedeemReferral: (friendCode: string) => void;
}

export const StudioMonetizationPanel: React.FC<StudioMonetizationPanelProps> = ({
  studioState,
  gold,
  language = 'fa',
  onSelectStorefront,
  onSelectAdNetwork,
  onPurchasePackage,
  onWatchRewardedAd,
  onSetAbVariant,
  onToggleSeasonalSale,
  onLaunchUaCampaign,
  onRedeemReferral,
}) => {
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const dir = getLanguageDirection(language);
  const t = (fa: string, en: string) => pickLocalizedText(fa, en, language);
  const fmt = (value: number) => formatLocalizedNumber(value, language);

  const kpis = useMemo(
    () => evaluateMonetizationKpis(studioState),
    [studioState],
  );

  const safeGold = Number.isFinite(gold) ? Math.max(0, gold) : 0;
  const canLaunchUa = safeGold >= UA_CAMPAIGN_GOLD_COST;
  const rewardedAdsRemaining = Math.max(
    0,
    studioState.maxDailyRewardedAds - studioState.dailyRewardedAdsWatched,
  );

  const handleRedeemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = friendCodeInput.trim();
    if (!trimmed) return;
    onRedeemReferral(trimmed);
    setFriendCodeInput('');
  };

  const formatPackageAmount = (amount: number, currencyCode: 'IRT' | 'USD', symbol: string) => {
    if (currencyCode === 'USD') {
      return `${symbol}${fmt(amount)}`;
    }
    return `${fmt(amount)} ${symbol}`;
  };

  const uaChannels: Array<{
    id: UaChannelId;
    titleFa: string;
    titleEn: string;
    descFa: string;
    descEn: string;
  }> = [
    {
      id: 'vertical_trailer_9_16',
      titleFa: 'تریلر عمودی ۹:۱۶',
      titleEn: '9:16 Vertical Trailer',
      descFa: 'جذب سریع + انتشار ویدیو',
      descEn: 'High reach + trailer count',
    },
    {
      id: 'store_aso_polish',
      titleFa: 'بهینه‌سازی ASO فروشگاه',
      titleEn: 'Store ASO Polish',
      descFa: 'ارتقای +۸ امتیاز صفحه مارکت',
      descEn: '+8 ASO listing score boost',
    },
    {
      id: 'creator_spotlight',
      titleFa: 'همکاری با استریمرها',
      titleEn: 'Creator Spotlight',
      descFa: 'موج بازیکنان و ماندگاری بالاتر',
      descEn: 'Creator wave + D7 lift',
    },
  ];

  const rewardedPlacements: Array<{
    id: RewardedAdPlacement;
    labelFa: string;
    labelEn: string;
    detailFa: string;
    detailEn: string;
  }> = [
    {
      id: 'battle_energy',
      labelFa: 'انرژی نبرد +۴۵',
      labelEn: 'Battle Energy +45',
      detailFa: '+۴۵ انرژی فوری',
      detailEn: '+45 Instant Energy',
    },
    {
      id: 'expedition_boost',
      labelFa: 'تسریع اکتشاف',
      labelEn: 'Expedition Boost',
      detailFa: '+۴۰ مصالح و +۲۵ انرژی',
      detailEn: '+40 Materials & +25 Energy',
    },
    {
      id: 'stardust_drop',
      labelFa: 'غبار ستاره‌ای +۳۵',
      labelEn: 'Stardust +35',
      detailFa: '+۳۵ غبار ستاره‌ای',
      detailEn: '+35 Stardust',
    },
  ];

  return (
    <div
      dir={dir}
      className="w-full space-y-4 rounded-2xl border border-slate-700/80 bg-slate-950/90 p-4 text-slate-100 shadow-xl"
    >
      {/* 41.3 Studio Growth & LiveOps KPI Header */}
      <section className="rounded-xl border border-indigo-500/30 bg-slate-900/90 p-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-amber-300">
              {t('مرکز درآمدزایی و رشد استودیو', 'Studio Monetization & LiveOps Hub')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {t(
                'فروشگاه‌های داخلی/جهانی، تبلیغات تماماً اختیاری و قیف رشد پایدار',
                'Domestic/Global Storefronts, 100% Opt-In Ads & Sustainable Growth Funnel',
              )}
            </p>
          </div>
          <span className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
            {t(kpis.growthStageFa, kpis.growthStageEn)}
          </span>
        </div>

        {/* Retention D1 / D7 / D30 & Core KPI Grid */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
            <div className="text-[11px] text-slate-400">
              {t('درآمد کل (دلار)', 'Total Revenue')}
            </div>
            <div className="mt-0.5 text-sm font-bold text-emerald-300">
              ${fmt(Number(studioState.totalRevenueUsd.toFixed(2)))}
            </div>
            <div className="text-[10px] text-slate-500">
              {t('نرخ ماهانه:', 'Est. MRR:')} ${fmt(kpis.estimatedMonthlyRunRateUsd)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
            <div className="text-[11px] text-slate-400">
              {t('نرخ تبدیل خریدار', 'Conversion Rate')}
            </div>
            <div className="mt-0.5 text-sm font-bold text-sky-300">
              {fmt(kpis.conversionRatePercent)}%
            </div>
            <div className="text-[10px] text-slate-500">
              {fmt(studioState.payingUsersCount)} / {fmt(studioState.activeUsersCount)}{' '}
              {t('کاربر', 'users')}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
            <div className="text-[11px] text-slate-400">ARPU / ARPPU</div>
            <div className="mt-0.5 text-sm font-bold text-violet-300">
              ${fmt(kpis.arpuUsd)} / ${fmt(kpis.arppuUsd)}
            </div>
            <div className="text-[10px] text-slate-500">
              {t('تبلیغ اجباری:', 'Forced Ads:')} {fmt(kpis.forcedAdsCount)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
            <div className="text-[11px] text-slate-400">
              {t('ماندگاری D1 / D7 / D30', 'Retention D1 / D7 / D30')}
            </div>
            <div className="mt-1 flex flex-wrap gap-1 text-[11px] font-semibold">
              <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-cyan-300">
                D1 {fmt(studioState.retentionD1Percent)}%
              </span>
              <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-indigo-300">
                D7 {fmt(studioState.retentionD7Percent)}%
              </span>
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                D30 {fmt(studioState.retentionD30Percent)}%
              </span>
            </div>
          </div>
        </div>

        {/* LiveOps Controls: A/B Pricing + Seasonal 25% Sale */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-400">
              {t('تست قیمت‌گذاری A/B:', 'A/B Pricing Variant:')}
            </span>
            {(['A', 'B'] as AbPricingVariant[]).map((variant) => {
              const active = studioState.abPricingVariant === variant;
              return (
                <button
                  key={variant}
                  type="button"
                  onClick={() => onSetAbVariant(variant)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {variant === 'A' ? t('نسخه A (استاندارد)', 'Variant A') : t('نسخه B (-۱۰٪)', 'Variant B (-10%)')}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleSeasonalSale}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              studioState.seasonalSaleActive
                ? 'border-rose-400 bg-rose-500/25 text-rose-200'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-rose-400/60'
            }`}
          >
            {studioState.seasonalSaleActive
              ? t('تخفیف فصلی ۲۵٪ (فعال)', '25% Seasonal Sale (Active)')
              : t('تخفیف فصلی ۲۵٪', '25% Seasonal Sale')}
          </button>
        </div>
      </section>

      {/* 41.1 Storefronts & Senior Architect Subscription */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/85 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-100">
            {t('مارکت‌ها و اشتراک معمار ارشد', 'Storefronts & Senior Architect Pass')}
          </h3>
          <span
            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
              studioState.seniorArchitectSubActive
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 bg-slate-800 text-slate-400'
            }`}
          >
            {studioState.seniorArchitectSubActive
              ? t(
                  `معمار ارشد فعال (${fmt(studioState.subMonthsActive)} ماه)`,
                  `Senior Architect Active (${fmt(studioState.subMonthsActive)} mo)`,
                )
              : t('اشتراک معمار ارشد غیرفعال', 'Senior Architect Inactive')}
          </span>
        </div>

        {/* Storefront Cards */}
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {MARKET_STORES.map((store) => {
            const selected = studioState.activeStorefront === store.id;
            return (
              <button
                key={store.id}
                type="button"
                onClick={() => onSelectStorefront(store.id)}
                className={`flex flex-col items-start rounded-lg border p-2.5 text-start transition ${
                  selected
                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-100'
                    : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-600'
                }`}
              >
                <span className="text-xs font-bold">
                  {t(store.nameFa, store.nameEn)}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-400">
                  {t(store.regionFa, store.regionEn)}
                </span>
              </button>
            );
          })}
        </div>

        {/* 2-Column Grid of IAP Packages */}
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {IAP_PACKAGES.map((pkg) => {
            const effectivePrice = getEffectivePackagePrice(pkg, studioState);
            return (
              <div
                key={pkg.id}
                className={`flex flex-col justify-between rounded-xl border p-3 ${
                  pkg.isSubscription
                    ? 'border-amber-500/40 bg-amber-500/5'
                    : 'border-slate-800 bg-slate-950/70'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-bold text-slate-100">
                      {t(pkg.nameFa, pkg.nameEn)}
                    </div>
                    {effectivePrice.discounted && (
                      <span className="shrink-0 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                        {t('تخفیف‌خورده', 'Discounted')}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    +{fmt(pkg.stardustGrant)} {t('غبار ستاره‌ای', 'Stardust')}
                    {pkg.isSubscription
                      ? ` • ${t('بدون تبلیغ + سرعت ساخت + اسکین اختصاصی', 'Ad-Free + Build Boost + Exclusive Skin')}`
                      : ''}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-emerald-300">
                    {formatPackageAmount(
                      effectivePrice.amount,
                      effectivePrice.currencyCode,
                      effectivePrice.currencySymbol,
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onPurchasePackage(pkg.id)}
                    className="rounded-lg border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/30"
                  >
                    {t('خرید / فعال‌سازی', 'Purchase / Activate')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 41.2 Smart Opt-In Rewarded Ads */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/85 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-100">
              {t('تبلیغات هوشمند جایزه‌دار (تماماً اختیاری)', 'Smart Opt-In Rewarded Ads')}
            </h3>
            <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
              {t('صفر تبلیغ اجباری', 'Zero Forced Ads')}
            </span>
          </div>
          <span className="text-xs text-slate-300">
            {t('سهمیه روزانه:', 'Daily Cap:')}{' '}
            <strong className="text-sky-300">
              {fmt(studioState.dailyRewardedAdsWatched)} / {fmt(studioState.maxDailyRewardedAds)}
            </strong>
          </span>
        </div>

        {/* Selectable Ad Network SDKs */}
        <div className="mt-2.5 flex flex-wrap gap-2">
          {AD_NETWORKS.map((network) => {
            const active = studioState.activeAdNetwork === network.id;
            return (
              <button
                key={network.id}
                type="button"
                onClick={() => onSelectAdNetwork(network.id)}
                className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-slate-500'
                }`}
              >
                {t(network.nameFa, network.nameEn)} (eCPM ${fmt(network.eCpmUsd)})
              </button>
            );
          })}
        </div>

        {/* 3 Opt-In Reward Buttons */}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {rewardedPlacements.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={rewardedAdsRemaining <= 0}
              onClick={() => onWatchRewardedAd(item.id)}
              className={`rounded-xl border p-2.5 text-start transition ${
                rewardedAdsRemaining > 0
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-100 hover:bg-cyan-500/20'
                  : 'cursor-not-allowed border-slate-800 bg-slate-950/50 text-slate-500'
              }`}
            >
              <div className="text-xs font-bold">{t(item.labelFa, item.labelEn)}</div>
              <div className="mt-0.5 text-[11px] opacity-80">
                {t(item.detailFa, item.detailEn)}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 41.4 ASO, 9:16 Trailers & Dual-Reward Referrals */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/85 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-100">
            {t('جذب کاربر (ASO)، تریلر ۹:۱۶ و دعوت دوستان', 'ASO, 9:16 Trailers & Dual-Reward Referrals')}
          </h3>
          <div className="flex items-center gap-3 text-xs text-slate-300">
            <span>
              {t('تریلرهای ۹:۱۶:', '9:16 Trailers:')}{' '}
              <strong className="text-amber-300">{fmt(studioState.verticalTrailersPublished)}</strong>
            </span>
            <span>
              {t('طلای فعلی:', 'Gold:')}{' '}
              <strong className="text-yellow-300">{fmt(safeGold)}</strong>
            </span>
          </div>
        </div>

        {/* ASO Score Bar */}
        <div className="mt-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">
              {t('امتیاز بهینه‌سازی فروشگاه (ASO)', 'Storefront ASO Score')}
            </span>
            <span className="font-bold text-emerald-300">
              {fmt(studioState.asoOptimizationScore)} / {fmt(100)}
            </span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all"
              style={{ width: `${Math.max(0, Math.min(100, studioState.asoOptimizationScore))}%` }}
            />
          </div>
        </div>

        {/* 3 UA Campaign Buttons */}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {uaChannels.map((ch) => (
            <button
              key={ch.id}
              type="button"
              disabled={!canLaunchUa}
              onClick={() => onLaunchUaCampaign(ch.id)}
              className={`rounded-xl border p-2.5 text-start transition ${
                canLaunchUa
                  ? 'border-violet-500/40 bg-violet-500/10 text-violet-100 hover:bg-violet-500/20'
                  : 'cursor-not-allowed border-slate-800 bg-slate-950/50 text-slate-500'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold">{t(ch.titleFa, ch.titleEn)}</span>
                <span className="rounded bg-yellow-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-yellow-200">
                  {fmt(UA_CAMPAIGN_GOLD_COST)} {t('طلا', 'Gold')}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] opacity-80">{t(ch.descFa, ch.descEn)}</div>
            </button>
          ))}
        </div>

        {/* Player Referral Code + Redeem Friend Code */}
        <div className="mt-3 flex flex-col gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-[11px] text-slate-400">
              {t('کد دعوت اختصاصی شما (پاداش دوطرفه):', 'Your Referral Code (Dual-Sided Reward):')}
            </div>
            <div className="mt-0.5 flex items-center gap-2">
              <code className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                {studioState.referralCode}
              </code>
              <span className="text-[11px] text-slate-400">
                {t('دعوت‌های موفق:', 'Redeemed:')} {fmt(studioState.referralsRedeemed)}
              </span>
            </div>
          </div>

          <form onSubmit={handleRedeemSubmit} className="flex items-center gap-1.5">
            <input
              type="text"
              value={friendCodeInput}
              onChange={(e) => setFriendCodeInput(e.target.value)}
              placeholder={t('کد دعوت دوست...', 'Friend code...')}
              aria-label={t('کد دعوت دوست', 'Friend referral code')}
              className="w-36 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={friendCodeInput.trim().length < 4}
              className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-800 disabled:text-slate-500"
            >
              {t('ثبت کد دعوت', 'Redeem Code')}
            </button>
          </form>
        </div>

        {/* Compact Recent Activity Log */}
        {studioState.recentLogs.length > 0 && (
          <div className="mt-3 border-t border-slate-800 pt-2.5">
            <div className="text-[11px] font-semibold text-slate-400">
              {t('آخرین رویدادهای استودیو', 'Recent Studio Activity')}
            </div>
            <ul className="mt-1.5 space-y-1">
              {studioState.recentLogs.slice(0, 3).map((log) => (
                <li
                  key={log.id}
                  className="flex items-center justify-between gap-2 rounded bg-slate-950/60 px-2 py-1 text-[11px] text-slate-300"
                >
                  <span className="truncate">{t(log.titleFa, log.titleEn)}</span>
                  <span className="shrink-0 text-[10px] text-slate-500">
                    {t(`سال ${fmt(log.year)}`, `Y${fmt(log.year)}`)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
};

export default StudioMonetizationPanel;
