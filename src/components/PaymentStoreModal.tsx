import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crown,
  Gem,
  Gift,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Ticket,
} from 'lucide-react';
import {
  getContextualStarterOffers,
  getStoreProductCatalog,
  type PaymentStoreId,
  type PaymentStoreState,
  type StoreProductId,
  type StoreProductSpec,
} from '../utils/paymentGatewayAndStarterPacksEngine';

export interface PaymentStoreModalProps {
  storeState: PaymentStoreState;
  clearedBossesCount?: number;
  cityLevel?: number;
  onPurchaseProduct: (productId: StoreProductId, store: PaymentStoreId) => void;
  onClose: () => void;
}

type SelectableGatewayId = 'cafebazaar' | 'myket' | 'google_play';

interface GatewayOption {
  id: SelectableGatewayId;
  labelFa: string;
  currencyHintFa: string;
}

const GATEWAY_OPTIONS: readonly GatewayOption[] = [
  { id: 'cafebazaar', labelFa: 'کافه‌بازار', currencyHintFa: 'تومان' },
  { id: 'myket', labelFa: 'مایکت', currencyHintFa: 'تومان' },
  { id: 'google_play', labelFa: 'گوگل‌پلی', currencyHintFa: 'USD' },
];

function formatFaInt(value: number): string {
  const safe =
    typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return safe.toLocaleString('fa-IR');
}

function formatPriceLabel(product: StoreProductSpec, store: PaymentStoreId): string {
  if (store === 'google_play') {
    const usd =
      typeof product.priceUsd === 'number' && Number.isFinite(product.priceUsd) && product.priceUsd >= 0
        ? product.priceUsd
        : 0;
    return `$${usd.toFixed(2)}`;
  }
  return `${formatFaInt(product.priceToman)} تومان`;
}

function getGatewayLabelFa(store: PaymentStoreId): string {
  switch (store) {
    case 'cafebazaar':
      return 'کافه‌بازار';
    case 'myket':
      return 'مایکت';
    case 'google_play':
      return 'گوگل‌پلی';
    case 'web_sandbox':
    default:
      return 'حالت تست وب';
  }
}

function getRewardsBreakdownItems(product: StoreProductSpec): string[] {
  const items: string[] = [];
  if (Number.isFinite(product.cosmicShards) && product.cosmicShards > 0) {
    items.push(`${formatFaInt(product.cosmicShards)} کریستال کیهانی`);
  }
  if (Number.isFinite(product.bonusManaStones) && product.bonusManaStones > 0) {
    items.push(`${formatFaInt(product.bonusManaStones)} سنگ مانا`);
  }
  if (Number.isFinite(product.bonusGold) && product.bonusGold > 0) {
    items.push(`${formatFaInt(product.bonusGold)} طلا`);
  }
  if (product.grantsPremiumPass) {
    items.push('مسیر ویژه بتل‌پس');
  }
  if (product.grantsMasterSub) {
    items.push('اشتراک معمار ارشد');
  }
  return items;
}

function renderProductIcon(product: StoreProductSpec): React.ReactNode {
  if (product.contextualTrigger === 'welcome') {
    return <Gift className="h-5 w-5 text-amber-300" aria-hidden="true" />;
  }
  if (product.contextualTrigger === 'first_boss_clear' || product.grantsMasterSub) {
    return <Crown className="h-5 w-5 text-amber-300" aria-hidden="true" />;
  }
  if (product.grantsPremiumPass) {
    return <Ticket className="h-5 w-5 text-emerald-300" aria-hidden="true" />;
  }
  if (product.cosmicShards >= 500) {
    return <Gem className="h-5 w-5 text-cyan-300" aria-hidden="true" />;
  }
  return <Sparkles className="h-5 w-5 text-sky-300" aria-hidden="true" />;
}

export const PaymentStoreModal: React.FC<PaymentStoreModalProps> = ({
  storeState,
  clearedBossesCount = 0,
  cityLevel = 1,
  onPurchaseProduct,
  onClose,
}) => {
  const [selectedStore, setSelectedStore] = useState<PaymentStoreId>(storeState.activeStore);
  const [receiptsExpanded, setReceiptsExpanded] = useState<boolean>(false);

  const catalog = useMemo(() => getStoreProductCatalog(), []);

  const productTitleById = useMemo(() => {
    const map = new Map<StoreProductId, string>();
    for (const item of catalog) {
      map.set(item.id, item.titleFa);
    }
    return map;
  }, [catalog]);

  const safeClearedBosses =
    typeof clearedBossesCount === 'number' && Number.isFinite(clearedBossesCount)
      ? Math.max(0, Math.floor(clearedBossesCount))
      : 0;
  const safeCityLevel =
    typeof cityLevel === 'number' && Number.isFinite(cityLevel)
      ? Math.max(0, Math.floor(cityLevel))
      : 1;

  const contextualOffers = useMemo(
    () =>
      getContextualStarterOffers(storeState, {
        clearedBossesCount: safeClearedBosses,
        cityLevel: safeCityLevel,
      }),
    [safeCityLevel, safeClearedBosses, storeState],
  );

  const highlightedOffer: StoreProductSpec | null = useMemo(() => {
    if (contextualOffers.length === 0) {
      return null;
    }
    const bossOffer = contextualOffers.find(
      (item) => item.contextualTrigger === 'first_boss_clear',
    );
    return bossOffer ?? contextualOffers[0];
  }, [contextualOffers]);

  const purchasedOneTimeSet = useMemo(() => {
    const purchased = new Set<string>(storeState.purchasedOneTimeIds ?? []);
    for (const receipt of storeState.receipts ?? []) {
      if (receipt.verified) {
        purchased.add(receipt.productId);
      }
    }
    return purchased;
  }, [storeState.purchasedOneTimeIds, storeState.receipts]);

  const orderedReceipts = useMemo(
    () => [...(storeState.receipts ?? [])].reverse(),
    [storeState.receipts],
  );

  const isGlobalUsd = selectedStore === 'google_play';

  return (
    <div
      dir="rtl"
      lang="fa"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-store-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm md:items-center md:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-800 bg-slate-950 text-slate-100 shadow-2xl shadow-black/75 md:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Sheet Handle */}
        <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
          <div className="h-1.5 w-10 rounded-full bg-slate-700" />
        </div>

        {/* Header */}
        <header className="shrink-0 border-b border-slate-800/90 bg-slate-900/75 px-4 py-3 md:px-6 md:py-4">
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex flex-wrap items-center gap-2">
              <h2
                id="payment-store-modal-title"
                className="truncate text-base font-extrabold tracking-tight text-amber-100 md:text-lg"
              >
                💎 فروشگاه بسته‌ها و پرداخت
              </h2>
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{getGatewayLabelFa(selectedStore)}</span>
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              بستن
            </button>
          </div>
        </header>

        {/* Compact Gateway Selector Strip */}
        <div className="shrink-0 border-b border-slate-800/80 bg-slate-900/45 px-4 py-2.5 md:px-6">
          <div
            role="group"
            aria-label="انتخاب درگاه پرداخت"
            className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 p-1"
          >
            {GATEWAY_OPTIONS.map((gateway) => {
              const isSelected = selectedStore === gateway.id;
              return (
                <button
                  key={gateway.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedStore(gateway.id)}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                    isSelected
                      ? 'border border-amber-400/55 bg-amber-400/20 text-amber-100 shadow-sm'
                      : 'border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>{gateway.labelFa}</span>
                  <span className="text-[10px] font-medium opacity-75">
                    {gateway.currencyHintFa}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 md:p-6 space-y-4">
          {/* Highlighted Contextual Milestone Offer Card */}
          {highlightedOffer && (
            <section
              aria-label="پیشنهاد ویژه مرحله‌ای"
              className="rounded-2xl border border-amber-400/50 bg-gradient-to-l from-amber-500/20 via-amber-400/10 to-slate-900/90 p-4 shadow-lg shadow-amber-500/10 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-extrabold text-amber-200">
                    {highlightedOffer.contextualTrigger === 'first_boss_clear'
                      ? '👑 افتخار فتح اولین باس'
                      : '🎁 بسته خوش‌آمدگویی'}
                  </div>
                  <h3 className="truncate text-sm font-extrabold text-white md:text-base">
                    {highlightedOffer.titleFa}
                  </h3>
                  <p className="truncate text-xs text-slate-300">{highlightedOffer.subtitleFa}</p>
                </div>

                <div
                  dir={isGlobalUsd ? 'ltr' : 'rtl'}
                  className="shrink-0 whitespace-nowrap text-sm font-black text-amber-200 tabular-nums md:text-base"
                >
                  {formatPriceLabel(highlightedOffer, selectedStore)}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-amber-400/25 pt-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-amber-100/95 tabular-nums">
                  {getRewardsBreakdownItems(highlightedOffer).map((reward, index) => (
                    <React.Fragment key={reward}>
                      {index > 0 && (
                        <span aria-hidden="true" className="text-amber-300/60">
                          ·
                        </span>
                      )}
                      <span>{reward}</span>
                    </React.Fragment>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => onPurchaseProduct(highlightedOffer.id, selectedStore)}
                  className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl bg-amber-400 px-5 py-2 text-xs font-black text-slate-950 transition-colors hover:bg-amber-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                >
                  خرید امن
                </button>
              </div>
            </section>
          )}

          {/* Full Catalog Grid */}
          <section aria-label="فهرست بسته‌های فروشگاه" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5 text-xs text-slate-400">
              <span className="font-bold text-slate-200">بسته‌ها و اشتراک‌ها</span>
              <span>پرداخت امن با رسید تأییدشده</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {catalog.map((product) => {
                const isClaimedOneTime =
                  product.oneTimeOnly && purchasedOneTimeSet.has(product.id);
                const rewards = getRewardsBreakdownItems(product);

                return (
                  <article
                    key={product.id}
                    className={`flex flex-col justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${
                      isClaimedOneTime
                        ? 'border-slate-800/70 bg-slate-950/70 opacity-80'
                        : 'border-slate-800 bg-slate-900/80 hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-950/90">
                          {renderProductIcon(product)}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="truncate text-sm font-extrabold text-slate-100">
                              {product.titleFa}
                            </h3>
                            {product.badgeFa && (
                              <span className="shrink-0 whitespace-nowrap text-[11px] font-bold text-amber-300">
                                {product.badgeFa}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-slate-400">{product.subtitleFa}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] font-semibold text-slate-300 tabular-nums">
                        {rewards.map((reward, index) => (
                          <React.Fragment key={reward}>
                            {index > 0 && (
                              <span aria-hidden="true" className="text-slate-600">
                                ·
                              </span>
                            )}
                            <span>{reward}</span>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
                      <div
                        dir={isGlobalUsd ? 'ltr' : 'rtl'}
                        className="text-xs font-extrabold text-amber-200 tabular-nums md:text-sm"
                      >
                        {formatPriceLabel(product, selectedStore)}
                      </div>

                      {isClaimedOneTime ? (
                        <button
                          type="button"
                          disabled
                          className="inline-flex min-h-[44px] cursor-not-allowed items-center justify-center whitespace-nowrap rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200"
                        >
                          ✓ خریداری شده
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onPurchaseProduct(product.id, selectedStore)}
                          className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 transition-colors hover:bg-emerald-400 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
                        >
                          خرید امن
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Compact Collapsible Verified Receipts Section */}
          <section
            aria-label="رسیدهای تأییدشده"
            className="rounded-2xl border border-slate-800 bg-slate-900/60"
          >
            <button
              type="button"
              onClick={() => setReceiptsExpanded((prev) => !prev)}
              aria-expanded={receiptsExpanded}
              className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-right transition-colors hover:bg-slate-900/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              <span className="flex min-w-0 items-center gap-2 text-xs font-bold text-slate-200 tabular-nums md:text-sm">
                <ReceiptText className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                <span className="truncate">
                  {`🧾 رسیدهای تأییدشده (${formatFaInt(orderedReceipts.length)})`}
                </span>
              </span>
              {receiptsExpanded ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              )}
            </button>

            {receiptsExpanded && (
              <div className="border-t border-slate-800/80 px-4 py-3">
                {orderedReceipts.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    هنوز رسیدی ثبت نشده است. پس از اولین خرید، رسید تأییدشده در این بخش نمایش داده می‌شود.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-800/70">
                    {orderedReceipts.map((receipt) => (
                      <li
                        key={receipt.receiptId}
                        className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="truncate text-xs font-bold text-slate-100">
                            {productTitleById.get(receipt.productId) ?? receipt.productId}
                          </div>
                          <div
                            dir="ltr"
                            className="truncate text-right font-mono text-[11px] text-slate-400 tabular-nums"
                          >
                            {receipt.receiptId}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2 text-[11px] font-semibold">
                          <span className="text-slate-300">{getGatewayLabelFa(receipt.store)}</span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span
                            className={receipt.verified ? 'text-emerald-300' : 'text-amber-300'}
                          >
                            {receipt.verified ? 'تأییدشده' : 'در انتظار'}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

export default PaymentStoreModal;
