import React, { useEffect, useState } from 'react';
import {
  type AppLanguage,
  formatLocalizedNumber,
  getLanguageDirection,
  normalizeLanguage,
  pickLocalizedText,
} from '../utils/i18nEngine';
import {
  formatShopPriceLabel,
  getRewardedAdAvailability,
  isCosmicPassActive,
  SHOP_CATALOG,
  type ShopCatalogItem,
  type ShopCategoryId,
  type ShopEntitlementState,
} from '../utils/monetizationShopEngine';

import {
  getGatewayStatusLabel,
  type GatewayConfig,
} from '../utils/monetizationGateway';

export interface CosmicShopModalProps {
  isOpen: boolean;
  language: AppLanguage;
  currentGold: number;
  currentDiamonds: number;
  entitlementState: ShopEntitlementState;
  nowMs: number;
  dayStamp: string;
  initialCategory?: ShopCategoryId;
  sandboxMode?: boolean;
  gatewayConfig?: GatewayConfig;
  pendingItemId?: string | null;
  onClose: () => void;
  onPurchaseItem: (item: ShopCatalogItem) => void | Promise<void>;
  onEquipCosmetic: (itemId: string) => void;
}

interface ShopTabDefinition {
  id: ShopCategoryId;
  labelFa: string;
  labelEn: string;
}

const SHOP_TABS: readonly ShopTabDefinition[] = [
  { id: 'rewarded_ads', labelFa: 'ویدیو جایزه‌دار', labelEn: 'Free Ads' },
  { id: 'passes_unlock', labelFa: 'گذرنامه و نسخه کامل', labelEn: 'Pass & Full' },
  { id: 'cosmetics_3d', labelFa: 'ظاهر سه‌بعدی', labelEn: '3D Skins' },
  { id: 'diamond_packs', labelFa: 'بسته الماس', labelEn: 'Diamonds' },
];

function formatCooldownTimer(seconds: number, language: AppLanguage): string {
  const safeSeconds =
    typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
      ? Math.ceil(seconds)
      : 0;
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  const pad = (n: number): string => {
    const formatted = formatLocalizedNumber(n, language);
    if (n >= 10) return formatted;
    return language === 'en' ? `0${formatted}` : `۰${formatted}`;
  };
  return `${pad(mins)}:${pad(secs)}`;
}

function safePositiveInt(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

export const CosmicShopModal: React.FC<CosmicShopModalProps> = ({
  isOpen,
  language,
  currentGold,
  currentDiamonds,
  entitlementState,
  nowMs,
  dayStamp,
  initialCategory = 'rewarded_ads',
  sandboxMode = false,
  gatewayConfig,
  pendingItemId = null,
  onClose,
  onPurchaseItem,
  onEquipCosmetic,
}) => {
  const safeLang = normalizeLanguage(language);
  const direction = getLanguageDirection(safeLang);
  const [activeCategory, setActiveCategory] =
    useState<ShopCategoryId>(initialCategory);

  useEffect(() => {
    if (isOpen) {
      setActiveCategory(initialCategory);
    }
  }, [isOpen, initialCategory]);

  if (!isOpen) {
    return null;
  }

  const safeGold = safePositiveInt(currentGold);
  const safeDiamonds = safePositiveInt(currentDiamonds);
  const passActive = isCosmicPassActive(entitlementState, nowMs);
  const filteredItems = SHOP_CATALOG.filter(
    (item) => item.category === activeCategory,
  );
  const isLiveGateway =
    Boolean(gatewayConfig) &&
    (gatewayConfig?.paymentProvider !== 'sandbox' ||
      gatewayConfig?.adProvider !== 'sandbox');
  const gatewayStatusText = gatewayConfig
    ? getGatewayStatusLabel(gatewayConfig, safeLang)
    : sandboxMode
      ? pickLocalizedText(
          'حالت آزمایشی فروشگاه',
          'Shop Sandbox Preview',
          safeLang,
        )
      : null;

  return (
    <div
      dir={direction}
      role="dialog"
      aria-modal="true"
      aria-label={pickLocalizedText('فروشگاه کیهانی', 'Cosmic Shop', safeLang)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-500/35 bg-gradient-to-b from-slate-900 via-slate-950 to-black text-slate-100 shadow-2xl shadow-amber-950/40"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Glow */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />

        {/* Header */}
        <header className="flex flex-col gap-3 border-b border-amber-500/20 bg-slate-900/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 3l2.4 5.2L20 9.1l-4 4 1 5.6L12 16l-5 2.7 1-5.6-4-4 5.6-.9L12 3z"
                />
              </svg>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight text-amber-200 sm:text-xl">
                  {pickLocalizedText('فروشگاه کیهانی', 'Cosmic Shop', safeLang)}
                </h2>
                {passActive && (
                  <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                    {pickLocalizedText(
                      'گذرنامه کیهانی فعال',
                      'Cosmic Pass Active',
                      safeLang,
                    )}
                  </span>
                )}
                {entitlementState.hasFullEdition && (
                  <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-200">
                    {pickLocalizedText('نسخه کامل', 'Full Edition', safeLang)}
                  </span>
                )}
                {gatewayStatusText && (
                  <span
                    className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                      isLiveGateway
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-sky-400/35 bg-sky-500/10 text-sky-300'
                    }`}
                  >
                    {gatewayStatusText}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {pickLocalizedText(
                  'تجهیزات سه‌بعدی، گذرنامه کیهانی و بسته الماس',
                  '3D Skins, Cosmic Pass, Rewarded Ads & Diamond Packs',
                  safeLang,
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-end">
            {/* Live Balances */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-slate-950/80 px-3 py-1.5">
                <span className="text-xs font-medium text-amber-400">
                  {pickLocalizedText('طلا', 'Gold', safeLang)}:
                </span>
                <span className="text-sm font-bold text-amber-200">
                  {formatLocalizedNumber(safeGold, safeLang)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-slate-950/80 px-3 py-1.5">
                <span className="text-xs font-medium text-cyan-300">
                  {pickLocalizedText('الماس', 'Diamonds', safeLang)}:
                </span>
                <span className="text-sm font-bold text-cyan-100">
                  {formatLocalizedNumber(safeDiamonds, safeLang)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={pickLocalizedText('بستن', 'Close', safeLang)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-800/80 text-lg font-bold text-slate-300 transition hover:border-amber-400/50 hover:bg-slate-800 hover:text-amber-200"
            >
              ×
            </button>
          </div>
        </header>

        {/* Category Tabs */}
        <nav
          aria-label={pickLocalizedText(
            'دسته‌بندی فروشگاه',
            'Shop Categories',
            safeLang,
          )}
          className="flex gap-2 overflow-x-auto border-b border-amber-500/15 bg-slate-900/40 px-4 py-3 sm:px-6"
        >
          {SHOP_TABS.map((tab) => {
            const isSelected = tab.id === activeCategory;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                aria-pressed={isSelected}
                className={`shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  isSelected
                    ? 'border-amber-400/70 bg-gradient-to-r from-amber-500/25 to-yellow-500/15 text-amber-200 shadow-sm shadow-amber-500/20'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-amber-500/30 hover:text-slate-200'
                }`}
              >
                {pickLocalizedText(tab.labelFa, tab.labelEn, safeLang)}
              </button>
            );
          })}
        </nav>

        {/* Item Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredItems.map((item) => {
              const title = pickLocalizedText(
                item.titleFa,
                item.titleEn,
                safeLang,
              );
              const description = pickLocalizedText(
                item.descriptionFa,
                item.descriptionEn,
                safeLang,
              );
              const badge =
                item.badgeFa && item.badgeEn
                  ? pickLocalizedText(item.badgeFa, item.badgeEn, safeLang)
                  : null;

              const isCosmetic = Boolean(item.cosmeticSlot);
              const isOwnedCosmetic =
                isCosmetic &&
                entitlementState.ownedCosmeticIds.includes(item.id);
              const isEquippedCosmetic =
                isCosmetic &&
                item.cosmeticSlot !== undefined &&
                entitlementState.equippedCosmetics[item.cosmeticSlot] === item.id;
              const isUnlockedFullEdition =
                Boolean(item.unlocksFullEdition) &&
                entitlementState.hasFullEdition;

              const adAvail =
                item.currencyMode === 'free_ad'
                  ? getRewardedAdAvailability(
                      entitlementState,
                      item.id,
                      nowMs,
                      dayStamp,
                    )
                  : null;

              const lacksDiamonds =
                item.currencyMode === 'diamonds' &&
                !isOwnedCosmetic &&
                safeDiamonds < item.priceDiamonds;

              return (
                <article
                  key={item.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    isEquippedCosmetic || isUnlockedFullEdition
                      ? 'border-emerald-500/45 bg-gradient-to-br from-slate-900 to-emerald-950/20'
                      : 'border-amber-500/20 bg-gradient-to-br from-slate-900/90 to-slate-950 hover:border-amber-400/45'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-bold text-amber-100">
                        {title}
                      </h3>
                      {badge && (
                        <span className="shrink-0 rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                          {badge}
                        </span>
                      )}
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
                      {description}
                    </p>

                    {/* Rewards / Benefits Pills */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {item.grantDiamonds > 0 && (
                        <span className="rounded-md border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-xs font-medium text-cyan-200">
                          +{formatLocalizedNumber(item.grantDiamonds, safeLang)}{' '}
                          {pickLocalizedText('الماس', 'Diamonds', safeLang)}
                        </span>
                      )}
                      {item.grantGold > 0 && (
                        <span className="rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-200">
                          +{formatLocalizedNumber(item.grantGold, safeLang)}{' '}
                          {pickLocalizedText('طلا', 'Gold', safeLang)}
                        </span>
                      )}
                      {item.grantEnergy > 0 && (
                        <span className="rounded-md border border-violet-400/30 bg-violet-500/10 px-2 py-0.5 text-xs font-medium text-violet-200">
                          +{formatLocalizedNumber(item.grantEnergy, safeLang)}{' '}
                          {pickLocalizedText('انرژی', 'Energy', safeLang)}
                        </span>
                      )}
                      {item.passDurationDays && item.passDurationDays > 0 && (
                        <span className="rounded-md border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-200">
                          {formatLocalizedNumber(
                            item.passDurationDays,
                            safeLang,
                          )}{' '}
                          {pickLocalizedText('روز', 'Days', safeLang)}
                        </span>
                      )}
                      {adAvail !== null && (
                        <span className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-xs text-slate-300">
                          {pickLocalizedText(
                            'سهمیه امروز:',
                            'Left today:',
                            safeLang,
                          )}{' '}
                          {formatLocalizedNumber(
                            adAvail.remainingToday,
                            safeLang,
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card Footer Action */}
                  <div className="mt-4 pt-3 border-t border-slate-800/80">
                    {isEquippedCosmetic ? (
                      <button
                        type="button"
                        disabled
                        className="w-full cursor-default rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-4 py-2.5 text-sm font-bold text-emerald-200"
                      >
                        {pickLocalizedText('تجهیز شده', 'Equipped', safeLang)}
                      </button>
                    ) : isOwnedCosmetic ? (
                      <button
                        type="button"
                        onClick={() => onEquipCosmetic(item.id)}
                        className="w-full rounded-xl border border-amber-400/60 bg-amber-500/20 px-4 py-2.5 text-sm font-bold text-amber-100 transition hover:bg-amber-500/30"
                      >
                        {pickLocalizedText('تجهیز', 'Equip', safeLang)}
                      </button>
                    ) : isUnlockedFullEdition ? (
                      <button
                        type="button"
                        disabled
                        className="w-full cursor-default rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-4 py-2.5 text-sm font-bold text-emerald-200"
                      >
                        {pickLocalizedText('باز شده', 'Unlocked', safeLang)}
                      </button>
                    ) : adAvail !== null && !adAvail.available ? (
                      <button
                        type="button"
                        disabled
                        className="w-full cursor-not-allowed rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-2.5 text-sm font-semibold text-slate-400"
                      >
                        {adAvail.remainingToday <= 0
                          ? pickLocalizedText(
                              'تکمیل سهمیه امروز',
                              'Daily Limit Reached',
                              safeLang,
                            )
                          : `${pickLocalizedText('زمان انتظار:', 'Cooldown:', safeLang)} ${formatCooldownTimer(adAvail.remainingCooldownSeconds, safeLang)}`}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={lacksDiamonds || Boolean(pendingItemId)}
                        onClick={() => void onPurchaseItem(item)}
                        className={`w-full rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                          lacksDiamonds || Boolean(pendingItemId)
                            ? 'cursor-not-allowed border border-slate-700 bg-slate-800/70 text-slate-400'
                            : item.currencyMode === 'free_ad'
                              ? 'border border-emerald-400/60 bg-gradient-to-r from-emerald-600/80 to-teal-600/80 text-white hover:from-emerald-500 hover:to-teal-500'
                              : item.currencyMode === 'diamonds'
                                ? 'border border-cyan-400/60 bg-gradient-to-r from-cyan-600/80 to-sky-600/80 text-white hover:from-cyan-500 hover:to-sky-500'
                                : 'border border-amber-400/70 bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-md shadow-amber-500/20 hover:from-amber-400 hover:to-yellow-400'
                        }`}
                      >
                        {pendingItemId === item.id
                          ? pickLocalizedText(
                              'در حال پردازش...',
                              'Processing...',
                              safeLang,
                            )
                          : formatShopPriceLabel(item, safeLang)}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CosmicShopModal;
