import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Gift,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  computeGrowthKpiSummary,
  evaluateExperimentOfferPrice,
  REFERRAL_REWARD_COSMETIC_CRYSTALS,
  sanitizeGrowthTelemetryState,
  STORE_ASO_METADATA,
  type GrowthTelemetryState,
} from '../utils/growthAnalyticsAsoEngine';
import type { GrowthAnalyticsState } from '../utils/monetizationAnalyticsAndReferralEngine';

export interface ReferralAndGrowthModalProps {
  isOpen?: boolean;
  telemetryState?: GrowthTelemetryState;
  state?: GrowthTelemetryState;
  /** Legacy compatibility prop */
  analyticsState?: GrowthAnalyticsState;
  cosmeticCrystals?: number;
  feedbackMessageFa?: string | null;
  onRedeemReferralCode?: (
    code: string,
  ) => { ok: boolean; reasonFa: string; crystalsAwarded?: number } | void;
  onRedeemCode?: (
    code: string,
  ) => { ok: boolean; reasonFa: string; crystalsAwarded?: number } | void;
  onShareReferralCode?: (code: string) => void;
  onPlaySfx?: (kind: 'click' | 'reward' | 'error') => void;
  onClose: () => void;
}

function formatFaInt(value: number): string {
  const safe =
    typeof value === 'number' && Number.isFinite(value)
      ? Math.max(0, Math.floor(value))
      : 0;
  return safe.toLocaleString('fa-IR');
}

function formatFaPercent(value: number): string {
  const safe =
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
  return `${safe.toLocaleString('fa-IR', { maximumFractionDigits: 1 })}٪`;
}

function resolveTelemetryState(
  telemetryState?: GrowthTelemetryState,
  state?: GrowthTelemetryState,
  analyticsState?: GrowthAnalyticsState,
): GrowthTelemetryState {
  if (telemetryState) {
    return sanitizeGrowthTelemetryState(telemetryState, telemetryState.anonymousPlayerId);
  }
  if (state) {
    return sanitizeGrowthTelemetryState(state, state.anonymousPlayerId);
  }
  if (analyticsState) {
    const activeDays = Array.isArray(analyticsState.activeDayKeys)
      ? analyticsState.activeDayKeys.length
      : 1;
    const lastDay =
      Array.isArray(analyticsState.activeDayKeys) &&
      analyticsState.activeDayKeys.length > 0
        ? analyticsState.activeDayKeys[analyticsState.activeDayKeys.length - 1]
        : analyticsState.firstSeenDayKey;
    let storeOpens = 0;
    let verifiedPurchases = 0;
    let totalRevenueToman = 0;
    let sessionCount = 0;
    if (Array.isArray(analyticsState.events)) {
      for (const ev of analyticsState.events) {
        if (ev.kind === 'session_start') sessionCount += 1;
        else if (ev.kind === 'store_open') storeOpens += 1;
        else if (ev.kind === 'purchase_verified') {
          verifiedPurchases += 1;
          if (typeof ev.amountToman === 'number' && Number.isFinite(ev.amountToman)) {
            totalRevenueToman += Math.max(0, Math.floor(ev.amountToman));
          }
        }
      }
    }
    return sanitizeGrowthTelemetryState({
      anonymousPlayerId: 'takvin_anon_architect',
      experimentVariant:
        analyticsState.cohort === 'value_bundle_b' ? 'value_bundle_B' : 'control_A',
      sessionCount: Math.max(1, sessionCount),
      firstSeenDayKey: analyticsState.firstSeenDayKey,
      lastSeenDayKey: lastDay,
      activeDaysCount: Math.max(1, activeDays),
      storeOpens,
      verifiedPurchases,
      totalRevenueToman,
      referralCode: analyticsState.referral?.myInviteCode ?? 'TKVN-4K9P',
      redeemedFriendCodes: analyticsState.referral?.redeemedFriendCode
        ? [analyticsState.referral.redeemedFriendCode]
        : [],
      invitedFriendsCount: analyticsState.referral?.invitedCount ?? 0,
    });
  }
  return sanitizeGrowthTelemetryState(null);
}

export const ReferralAndGrowthModal: React.FC<ReferralAndGrowthModalProps> = ({
  isOpen = true,
  telemetryState,
  state,
  analyticsState,
  cosmeticCrystals,
  feedbackMessageFa,
  onRedeemReferralCode,
  onRedeemCode,
  onShareReferralCode,
  onPlaySfx,
  onClose,
}) => {
  const [inputCode, setInputCode] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [copyFeedbackFa, setCopyFeedbackFa] = useState<string | null>(null);
  const [localNoticeFa, setLocalNoticeFa] = useState<string | null>(null);
  const [localNoticeTone, setLocalNoticeTone] = useState<'info' | 'success' | 'error'>(
    'info',
  );
  const [asoExpanded, setAsoExpanded] = useState<boolean>(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') {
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

  const resolvedState = useMemo(
    () => resolveTelemetryState(telemetryState, state, analyticsState),
    [analyticsState, state, telemetryState],
  );

  const kpiSummary = useMemo(
    () => computeGrowthKpiSummary(resolvedState),
    [resolvedState],
  );

  const activeOfferEvaluation = useMemo(
    () =>
      evaluateExperimentOfferPrice({
        baseToman: 49_000,
        baseUsd: 0.99,
        variant: resolvedState.experimentVariant,
      }),
    [resolvedState.experimentVariant],
  );

  const handleCopyReferralCode = useCallback(() => {
    onPlaySfx?.('click');
    const codeToCopy = resolvedState.referralCode;
    let clipboardSucceeded = false;

    try {
      const clipboard =
        typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
      if (clipboard && typeof clipboard.writeText === 'function') {
        clipboardSucceeded = true;
        void clipboard.writeText(codeToCopy).catch(() => {});
      }
    } catch {
      clipboardSucceeded = false;
    }

    onShareReferralCode?.(codeToCopy);
    setCopiedCode(true);
    setCopyFeedbackFa(
      clipboardSucceeded
        ? `کد دعوت «${codeToCopy}» در کلیپ‌بورد کپی شد.`
        : `کد دعوت «${codeToCopy}» آماده اشتراک‌گذاری است.`,
    );

    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopiedCode(false);
      copyTimerRef.current = null;
    }, 2000);
  }, [onPlaySfx, onShareReferralCode, resolvedState.referralCode]);

  const handleRedeemSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = inputCode.trim().toUpperCase();
      if (!trimmed) {
        onPlaySfx?.('error');
        setLocalNoticeTone('error');
        setLocalNoticeFa('لطفاً کد دعوت دوست خود را وارد کنید.');
        return;
      }

      const handler = onRedeemCode ?? onRedeemReferralCode;
      if (!handler) {
        return;
      }

      const outcome = handler(trimmed);
      if (outcome && typeof outcome === 'object' && 'ok' in outcome) {
        setLocalNoticeTone(outcome.ok ? 'success' : 'error');
        setLocalNoticeFa(outcome.reasonFa);
        onPlaySfx?.(outcome.ok ? 'reward' : 'error');
        if (outcome.ok) {
          setInputCode('');
        }
      } else {
        onPlaySfx?.('click');
        setInputCode('');
      }
    },
    [inputCode, onPlaySfx, onRedeemCode, onRedeemReferralCode],
  );

  if (!isOpen) {
    return null;
  }

  const trimmedInput = inputCode.trim();
  const statusBannerFa = localNoticeFa ?? feedbackMessageFa ?? copyFeedbackFa ?? null;
  const storeChannels = [
    STORE_ASO_METADATA.stores.cafebazaar,
    STORE_ASO_METADATA.stores.myket,
    STORE_ASO_METADATA.stores.google_play,
  ];

  return (
    <div
      dir="rtl"
      lang="fa"
      role="dialog"
      aria-modal="true"
      aria-labelledby="referral-growth-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm md:items-center md:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-slate-800 bg-slate-950 text-slate-100 shadow-2xl shadow-black/75 md:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Sheet Handle */}
        <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
          <div className="h-1.5 w-10 rounded-full bg-slate-700" />
        </div>

        {/* Header */}
        <header className="shrink-0 border-b border-slate-800/90 bg-slate-900/80 px-4 py-3.5 md:px-6 md:py-4">
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h2
                id="referral-growth-modal-title"
                className="truncate text-base font-extrabold tracking-tight text-amber-100 md:text-lg"
              >
                دعوت دوستان و آمار رشد
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                پاداش کریستال تزئینی با دعوت دوستان — ۱۰۰٪ منصفانه و بدون Pay-to-Win
              </p>
            </div>

            <div className="flex items-center gap-2">
              {typeof cosmeticCrystals === 'number' && Number.isFinite(cosmeticCrystals) && (
                <div className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-cyan-400/35 bg-cyan-950/50 px-2.5 py-1 text-xs font-bold text-cyan-200 tabular-nums">
                  <span>💎</span>
                  <span>{formatFaInt(cosmeticCrystals)}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onPlaySfx?.('click');
                  onClose();
                }}
                className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-2 text-xs font-bold text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
              >
                بستن
              </button>
            </div>
          </div>

          {statusBannerFa && (
            <div
              role="status"
              aria-live="polite"
              className={`mt-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
                localNoticeTone === 'error'
                  ? 'border-rose-400/45 bg-rose-500/15 text-rose-100'
                  : localNoticeTone === 'success'
                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-100'
                    : 'border-amber-400/35 bg-amber-500/10 text-amber-100'
              }`}
            >
              {statusBannerFa}
            </div>
          )}
        </header>

        {/* Scrollable 2-Section RTL Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 md:p-6 space-y-5">
          {/* Section 1: دعوت دوستان */}
          <section
            aria-labelledby="referral-section-heading"
            className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-400/15">
                  <Gift className="h-4 w-4 text-amber-300" aria-hidden="true" />
                </span>
                <h3
                  id="referral-section-heading"
                  className="text-sm font-extrabold text-amber-100"
                >
                  دعوت دوستان
                </h3>
              </div>

              <span className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-extrabold text-emerald-200 tabular-nums">
                +{formatFaInt(REFERRAL_REWARD_COSMETIC_CRYSTALS)} کریستال تزئینی هدیه
              </span>
            </div>

            {/* Own Referral Code + One-Tap Copy Button */}
            <div className="rounded-xl border border-slate-800/90 bg-slate-950/75 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-300">کد دعوت اختصاصی شما</span>
                <span className="font-bold text-amber-200 tabular-nums">
                  دوستان دعوت‌شده: {formatFaInt(resolvedState.invitedFriendsCount)} نفر
                </span>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div
                  dir="ltr"
                  data-testid="player-referral-code"
                  className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-slate-700/90 bg-slate-900/95 px-4 font-mono text-base font-black tracking-[0.18em] text-amber-200 select-all"
                >
                  {resolvedState.referralCode}
                </div>

                <button
                  type="button"
                  onClick={handleCopyReferralCode}
                  className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-extrabold transition-colors active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                    copiedCode
                      ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                      : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  }`}
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>کپی شد</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>کپی کد دعوت</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Redeem Friend Referral Code Input + Submit */}
            <form onSubmit={handleRedeemSubmit} className="space-y-2.5">
              <label
                htmlFor="friend-referral-code-input"
                className="block text-xs font-bold text-slate-200"
              >
                ثبت کد دعوت دوست (دریافت +{formatFaInt(REFERRAL_REWARD_COSMETIC_CRYSTALS)}{' '}
                کریستال تزئینی)
              </label>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="friend-referral-code-input"
                  type="text"
                  dir="ltr"
                  value={inputCode}
                  onChange={(e) => setInputCode(e.target.value)}
                  placeholder="TKVN-XXXX"
                  maxLength={16}
                  aria-label="کد دعوت دوست"
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-700 bg-slate-950/90 px-3.5 text-center font-mono text-sm font-bold tracking-widest text-slate-100 uppercase placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={trimmedInput.length === 0}
                  className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 transition-colors hover:bg-emerald-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
                >
                  ثبت کد و دریافت هدیه
                </button>
              </div>

              {resolvedState.redeemedFriendCodes.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-emerald-300">
                  <span className="font-bold">کدهای ثبت‌شده:</span>
                  {resolvedState.redeemedFriendCodes.map((code) => (
                    <span
                      key={code}
                      dir="ltr"
                      className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono font-bold text-emerald-200"
                    >
                      {code}
                    </span>
                  ))}
                </div>
              )}
            </form>
          </section>

          {/* Section 2: آمار و پیشنهاد ویژه */}
          <section
            aria-labelledby="growth-stats-section-heading"
            className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-400/15">
                  <TrendingUp className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                </span>
                <h3
                  id="growth-stats-section-heading"
                  className="text-sm font-extrabold text-cyan-100"
                >
                  آمار و پیشنهاد ویژه
                </h3>
              </div>

              {resolvedState.experimentVariant === 'value_bundle_B' &&
                activeOfferEvaluation.badgeFa && (
                  <span
                    data-testid="active-fair-pricing-offer-badge"
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-200"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                    <span>{activeOfferEvaluation.badgeFa}</span>
                  </span>
                )}
            </div>

            {/* Player Journey Stats Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <article className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                  <Users className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                  <span>روزهای فعالیت</span>
                </div>
                <div
                  data-testid="stat-active-days-count"
                  className="text-base font-black text-emerald-200 tabular-nums"
                >
                  {formatFaInt(resolvedState.activeDaysCount)} روز
                </div>
                <div className="text-[10.5px] text-slate-400 tabular-nums">
                  {formatFaInt(resolvedState.sessionCount)} نشست ثبت‌شده
                </div>
              </article>

              <article className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                  <Gift className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                  <span>دوستان همراه</span>
                </div>
                <div
                  data-testid="stat-invited-friends-count"
                  className="text-base font-black text-amber-200 tabular-nums"
                >
                  {formatFaInt(resolvedState.invitedFriendsCount)} نفر
                </div>
                <div className="text-[10.5px] text-slate-400 tabular-nums">
                  پاداش منصفانه تزئینی
                </div>
              </article>

              <article className="col-span-2 sm:col-span-1 rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                  <TrendingUp className="h-3.5 w-3.5 shrink-0 text-cyan-400" aria-hidden="true" />
                  <span>نرخ تبدیل فروشگاه</span>
                </div>
                <div className="text-base font-black text-cyan-200 tabular-nums">
                  {formatFaPercent(kpiSummary.conversionRatePct)}
                </div>
                <div className="text-[10.5px] text-slate-400 tabular-nums">
                  {formatFaInt(resolvedState.verifiedPurchases)} خرید از{' '}
                  {formatFaInt(resolvedState.storeOpens)} بازدید
                </div>
              </article>
            </div>

            {/* Active Fair Pricing Variant Details */}
            <div className="rounded-xl border border-slate-800/90 bg-slate-950/75 p-3.5">
              {resolvedState.experimentVariant === 'value_bundle_B' ? (
                <div className="space-y-1">
                  <div className="text-xs font-extrabold text-amber-200">
                    {activeOfferEvaluation.badgeFa}
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-slate-300">
                    حساب شما در سبد پیشنهاد ویژه قرار دارد: بسته‌های کریستال تزئینی با همان قیمت شفاف پایه ({formatFaInt(activeOfferEvaluation.displayToman)} تومان) شامل +{formatFaInt(activeOfferEvaluation.bonusCrystalsPct)}٪ کریستال تزئینی هدیه هستند.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="text-xs font-extrabold text-slate-200">
                    سبد قیمت‌گذاری شفاف استاندارد (Control A)
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-slate-400">
                    تمامی بسته‌های فروشگاه با قیمت شفاف پایه ({formatFaInt(activeOfferEvaluation.displayToman)} تومان) و بدون هیچ‌گونه مزیت نبردی ارائه می‌شوند.
                  </p>
                </div>
              )}
            </div>

            {/* Collapsible Store ASO Metadata Preview */}
            <div className="rounded-xl border border-slate-800/90 bg-slate-950/60">
              <button
                type="button"
                onClick={() => {
                  onPlaySfx?.('click');
                  setAsoExpanded((prev) => !prev);
                }}
                aria-expanded={asoExpanded}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-right text-xs font-bold text-slate-300 transition-colors hover:bg-slate-900"
              >
                <span className="flex items-center gap-2 truncate">
                  <ShoppingBag className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                  <span className="truncate">
                    شناسنامه فروشگاه‌های کافه‌بازار، مایکت و گوگل‌پلی (ASO)
                  </span>
                </span>
                {asoExpanded ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                )}
              </button>

              {asoExpanded && (
                <div className="divide-y divide-slate-800/80 border-t border-slate-800/80 px-3.5 py-3 space-y-3">
                  {storeChannels.map((channel) => (
                    <article
                      key={channel.storeId}
                      className="pt-2.5 first:pt-0 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[11px] font-extrabold text-amber-300">
                        <span>{channel.storeNameFa}</span>
                        <span dir="ltr" className="text-slate-400">
                          {channel.storeNameEn}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-100">
                        {channel.titleFa}
                      </div>
                      <p className="text-[11px] leading-relaxed text-slate-400">
                        {channel.shortDescriptionFa}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default ReferralAndGrowthModal;
