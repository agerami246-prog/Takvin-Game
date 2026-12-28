import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_WEB_SANDBOX_BILLING_ADAPTER,
  formatIapPriceFa,
  IAP_STORE_CATALOG,
  type BillingGatewayAdapter,
  type IapLedgerState,
  type IapProductKind,
  type IapSkuSpec,
  type PurchaseReceiptPayload,
  type StoreBillingProvider,
} from '../utils/iapGatewayReceiptEngine';

export interface IapStoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  ledger: IapLedgerState;
  cosmeticCrystals: number;
  hasMasterSubscription?: boolean;
  hasPremiumPass?: boolean;
  adapter?: BillingGatewayAdapter;
  feedbackMessageFa?: string | null;
  onSelectProvider?: (provider: StoreBillingProvider) => void;
  onApplyReceipt: (
    receipt: PurchaseReceiptPayload,
  ) => { ok: boolean; reasonFa: string } | void;
  onPlaySfx?: (kind: 'click' | 'purchase' | 'error') => void;
}

type SelectableStoreProvider = Exclude<StoreBillingProvider, 'web_sandbox'>;

const PROVIDER_OPTIONS: readonly {
  id: SelectableStoreProvider;
  labelFa: string;
  bridgeHintFa: string;
}[] = Object.freeze([
  {
    id: 'cafebazaar',
    labelFa: 'کافه‌بازار',
    bridgeHintFa: 'تومان · آماده پل Poolakey',
  },
  {
    id: 'myket',
    labelFa: 'مایکت',
    bridgeHintFa: 'تومان · آماده پل Myket IAB',
  },
  {
    id: 'google_play',
    labelFa: 'گوگل‌پلی',
    bridgeHintFa: 'دلار (USD) · Google Play Billing',
  },
]);

const SECTION_META: readonly {
  kind: IapProductKind;
  titleFa: string;
  subtitleFa: string;
  accentClass: string;
}[] = Object.freeze([
  {
    kind: 'starter_pack',
    titleFa: 'بسته‌های شروعی منصفانه',
    subtitleFa: 'یک‌بار خرید · کریستال تزئینی و هدیه تم بدون هیچ مزیت نبردی',
    accentClass: 'text-amber-200',
  },
  {
    kind: 'crystal_bundle',
    titleFa: 'بسته‌های کریستال تزئینی',
    subtitleFa: 'قیمت شفاف برای آزادسازی اسکین‌ها و جلوه‌های بصری',
    accentClass: 'text-cyan-200',
  },
  {
    kind: 'master_subscription',
    titleFa: 'اشتراک معمار ارشد',
    subtitleFa: 'امکانات رفاهی، حذف تبلیغات اختیاری و صف ساخت ۳تایی',
    accentClass: 'text-emerald-200',
  },
  {
    kind: 'premium_battle_pass',
    titleFa: 'بتل‌پس ویژه فصل ۱',
    subtitleFa: 'دسترسی کامل به مسیر ویژه ۱۰ سطحی سپیده‌دم تکوین',
    accentClass: 'text-violet-200',
  },
]);

function toSafeInt(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

function normalizeDisplayProvider(
  provider: StoreBillingProvider | undefined,
): SelectableStoreProvider {
  if (provider === 'myket' || provider === 'google_play' || provider === 'cafebazaar') {
    return provider;
  }
  return 'cafebazaar';
}

export const IapStoreModal: React.FC<IapStoreModalProps> = ({
  isOpen,
  onClose,
  ledger,
  cosmeticCrystals,
  hasMasterSubscription = false,
  hasPremiumPass = false,
  adapter,
  feedbackMessageFa,
  onSelectProvider,
  onApplyReceipt,
  onPlaySfx,
}) => {
  const [selectedProvider, setSelectedProvider] = useState<SelectableStoreProvider>(() =>
    normalizeDisplayProvider(ledger?.preferredProvider),
  );
  const [busySku, setBusySku] = useState<string | null>(null);
  const [localNoticeFa, setLocalNoticeFa] = useState<string | null>(null);
  const [localNoticeTone, setLocalNoticeTone] = useState<'info' | 'success' | 'error'>(
    'info',
  );
  const isMountedRef = useRef(true);

  const activeAdapter = adapter ?? DEFAULT_WEB_SANDBOX_BILLING_ADAPTER;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setSelectedProvider(normalizeDisplayProvider(ledger?.preferredProvider));
  }, [ledger?.preferredProvider]);

  useEffect(() => {
    if (!isOpen) {
      setBusySku(null);
      setLocalNoticeFa(null);
      setLocalNoticeTone('info');
      return;
    }

    if (typeof window === 'undefined') {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const purchasedOneTimeSet = useMemo(
    () => new Set<string>(ledger?.purchasedOneTimeSkus ?? []),
    [ledger?.purchasedOneTimeSkus],
  );

  const groupedCatalog = useMemo(() => {
    const map = new Map<IapProductKind, IapSkuSpec[]>();
    for (const spec of IAP_STORE_CATALOG) {
      const existing = map.get(spec.kind);
      if (existing) {
        existing.push(spec);
      } else {
        map.set(spec.kind, [spec]);
      }
    }
    return map;
  }, []);

  const handleChooseProvider = useCallback(
    (provider: SelectableStoreProvider) => {
      onPlaySfx?.('click');
      setSelectedProvider(provider);
      setLocalNoticeFa(null);
      onSelectProvider?.(provider);
    },
    [onPlaySfx, onSelectProvider],
  );

  const handleBuySku = useCallback(
    async (spec: IapSkuSpec) => {
      if (busySku !== null) {
        return;
      }

      if (spec.oneTimeOnly && purchasedOneTimeSet.has(spec.sku)) {
        onPlaySfx?.('error');
        setLocalNoticeTone('info');
        setLocalNoticeFa(`«${spec.titleFa}» پیش‌تر خریداری و فعال شده است.`);
        return;
      }

      onPlaySfx?.('click');
      setBusySku(spec.sku);
      setLocalNoticeFa(null);

      try {
        const response = await activeAdapter.purchaseSku(spec.sku, selectedProvider);
        if (!isMountedRef.current) {
          return;
        }
        setBusySku(null);

        if (response?.cancelled || !response?.receipt) {
          setLocalNoticeTone('info');
          setLocalNoticeFa('فرآیند خرید لغو شد و مبلغی کسر نگردید.');
          return;
        }

        const applyResult = onApplyReceipt(response.receipt);
        if (applyResult && typeof applyResult.ok === 'boolean') {
          setLocalNoticeTone(applyResult.ok ? 'success' : 'error');
          setLocalNoticeFa(applyResult.reasonFa);
          onPlaySfx?.(applyResult.ok ? 'purchase' : 'error');
        } else {
          setLocalNoticeTone('success');
          onPlaySfx?.('purchase');
        }
      } catch {
        if (!isMountedRef.current) {
          return;
        }
        setBusySku(null);
        setLocalNoticeTone('error');
        setLocalNoticeFa(
          'اتصال به درگاه پرداخت ناموفق بود؛ لطفاً کمی بعد دوباره تلاش کنید.',
        );
        onPlaySfx?.('error');
      }
    },
    [activeAdapter, busySku, onApplyReceipt, onPlaySfx, purchasedOneTimeSet, selectedProvider],
  );

  if (!isOpen) {
    return null;
  }

  const safeCrystals = toSafeInt(cosmeticCrystals);
  const activeProviderMeta =
    PROVIDER_OPTIONS.find((item) => item.id === selectedProvider) ?? PROVIDER_OPTIONS[0];
  const bannerMessage = localNoticeFa ?? feedbackMessageFa ?? null;
  const processedCount = ledger?.processedReceiptIds?.length ?? 0;

  return (
    <div
      dir="rtl"
      lang="fa"
      role="dialog"
      aria-modal="true"
      aria-label="فروشگاه بسته‌ها و خرید درون‌برنامه‌ای"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm md:items-center md:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-slate-700/90 bg-slate-950 text-slate-100 shadow-2xl shadow-black/75 md:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Mobile grabber */}
        <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
          <div className="h-1.5 w-10 rounded-full bg-slate-700" />
        </div>

        {/* Header */}
        <header className="flex flex-col gap-3 border-b border-slate-800/90 bg-slate-900/85 px-4 py-3.5 md:px-6 md:py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-base font-extrabold tracking-tight text-amber-100 md:text-lg">
                بسته‌ها و خرید درون‌برنامه‌ای
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                درگاه انتخابی: {activeProviderMeta.labelFa} ({activeProviderMeta.bridgeHintFa})
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                onPlaySfx?.('click');
                onClose();
              }}
              className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-2 text-xs font-bold text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-white active:scale-[0.98]"
            >
              بستن
            </button>
          </div>

          {/* Trust Badge + Balance */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="note"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200"
            >
              <span>تأیید امن رسید خرید — بدون Pay-to-Win</span>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-200 tabular-nums">
              <span className="text-slate-400">کریستال تزئینی:</span>
              <span className="text-sm font-black text-cyan-100">
                {safeCrystals.toLocaleString('fa-IR')}
              </span>
            </div>
          </div>

          {/* Store Billing Provider Selector Pill */}
          <div
            role="radiogroup"
            aria-label="انتخاب فروشگاه و درگاه پرداخت"
            className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-slate-950/85 p-1"
          >
            {PROVIDER_OPTIONS.map((option) => {
              const isSelected = selectedProvider === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => handleChooseProvider(option.id)}
                  className={`min-h-[44px] rounded-lg px-2.5 py-2 text-xs font-extrabold whitespace-nowrap transition-colors active:scale-[0.98] ${
                    isSelected
                      ? option.id === 'google_play'
                        ? 'bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/55'
                        : 'bg-amber-500/20 text-amber-100 ring-1 ring-amber-400/55'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                  }`}
                >
                  {option.labelFa}
                </button>
              );
            })}
          </div>

          {bannerMessage && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                localNoticeTone === 'error'
                  ? 'border-rose-400/45 bg-rose-500/15 text-rose-100'
                  : localNoticeTone === 'success'
                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-100'
                    : 'border-amber-400/35 bg-amber-500/10 text-amber-100'
              }`}
            >
              {bannerMessage}
            </div>
          )}
        </header>

        {/* Scrollable Store Sections */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="flex flex-col gap-5">
            {SECTION_META.map((section) => {
              const items = groupedCatalog.get(section.kind) ?? [];
              if (items.length === 0) {
                return null;
              }

              return (
                <section key={section.kind} className="flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
                    <h3 className={`text-sm font-extrabold ${section.accentClass}`}>
                      {section.titleFa}
                    </h3>
                    <span className="text-[11px] text-slate-400">{section.subtitleFa}</span>
                  </div>

                  <div
                    className={`grid grid-cols-1 gap-3 ${
                      items.length > 1 ? 'sm:grid-cols-2' : ''
                    }`}
                  >
                    {items.map((spec) => {
                      const isOneTimeOwned =
                        Boolean(spec.oneTimeOnly) && purchasedOneTimeSet.has(spec.sku);
                      const isActiveSub =
                        Boolean(spec.grantsMasterSub) && hasMasterSubscription;
                      const isActivePass =
                        Boolean(spec.grantsPremiumPass) &&
                        (hasPremiumPass || isOneTimeOwned);
                      const isPurchasedLock = isOneTimeOwned || isActivePass;
                      const isBusyThis = busySku === spec.sku;
                      const isDisabled = isPurchasedLock || busySku !== null;
                      const formattedPrice = formatIapPriceFa(spec, selectedProvider);

                      let ctaLabel = `خرید · ${formattedPrice}`;
                      if (isBusyThis) {
                        ctaLabel = 'در حال تأیید رسید امن...';
                      } else if (isActivePass) {
                        ctaLabel = 'خریداری‌شده · مسیر ویژه فعال';
                      } else if (isOneTimeOwned) {
                        ctaLabel = 'خریداری‌شده (یک‌بار خرید)';
                      } else if (isActiveSub) {
                        ctaLabel = `تمدید ماهانه · ${formattedPrice}`;
                      }

                      return (
                        <article
                          key={spec.sku}
                          className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                            isPurchasedLock
                              ? 'border-emerald-500/35 bg-emerald-950/15'
                              : spec.kind === 'starter_pack'
                                ? 'border-amber-400/35 bg-slate-900/80'
                                : spec.kind === 'master_subscription'
                                  ? 'border-cyan-400/35 bg-slate-900/80'
                                  : spec.kind === 'premium_battle_pass'
                                    ? 'border-violet-400/35 bg-slate-900/80'
                                    : 'border-slate-700/90 bg-slate-900/75'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="text-sm font-extrabold text-slate-100">
                                {spec.titleFa}
                              </h4>

                              {isPurchasedLock ? (
                                <span className="shrink-0 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-200">
                                  خریداری‌شده
                                </span>
                              ) : isActiveSub ? (
                                <span className="shrink-0 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-200">
                                  اشتراک فعال
                                </span>
                              ) : spec.badgeFa ? (
                                <span className="shrink-0 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-200">
                                  {spec.badgeFa}
                                </span>
                              ) : null}
                            </div>

                            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                              {spec.subtitleFa}
                            </p>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/90 pt-2.5 text-[11px] font-bold tabular-nums">
                              <span className="text-cyan-200">
                                {spec.crystalsGrant > 0
                                  ? `+${spec.crystalsGrant.toLocaleString('fa-IR')} کریستال تزئینی`
                                  : 'دسترسی کامل رفاهی و تزئینی'}
                              </span>
                              <span className="text-amber-200">{formattedPrice}</span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isDisabled}
                            onClick={() => void handleBuySku(spec)}
                            className={`min-h-[44px] w-full rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-colors tabular-nums ${
                              isPurchasedLock
                                ? 'cursor-default border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                                : isDisabled
                                  ? 'cursor-not-allowed border-slate-800 bg-slate-900/90 text-slate-500'
                                  : spec.kind === 'starter_pack'
                                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30 active:scale-[0.98]'
                                    : spec.kind === 'master_subscription'
                                      ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30 active:scale-[0.98]'
                                      : spec.kind === 'premium_battle_pass'
                                        ? 'border-violet-400/70 bg-violet-500/20 text-violet-100 hover:bg-violet-500/30 active:scale-[0.98]'
                                        : 'border-emerald-400/65 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30 active:scale-[0.98]'
                            }`}
                          >
                            {ctaLabel}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3 text-[11px] text-slate-400">
            <span>
              تمام رسیدها پیش از اعمال از نظر امضا و جلوگیری از ثبت تکراری بررسی می‌شوند (حالت پیش‌نمایش وب آماده اتصال درگاه رسمی).
            </span>
            {processedCount > 0 && (
              <span className="shrink-0 font-semibold text-slate-300 tabular-nums">
                رسیدهای تأییدشده: {processedCount.toLocaleString('fa-IR')}
              </span>
            )}
          </footer>
        </div>
      </div>
    </div>
  );
};

export default IapStoreModal;
