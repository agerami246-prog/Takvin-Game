import React, { useEffect, useMemo, useState } from 'react';
import {
  evaluateSeasonPassProgress,
  MASTER_ARCHITECT_PERKS,
  SEASON_1_BATTLE_PASS_TIERS,
  SEASON_1_TITLE_FA,
  type BattlePassRewardTrack,
  type SeasonPassState,
} from '../utils/seasonPassSubscriptionEngine';

export interface SeasonPassSubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: SeasonPassState;
  cosmeticCrystals: number;
  onClaimTier: (tier: number, track: BattlePassRewardTrack) => void;
  onToggleSubscriptionOrPass: (
    target: 'subscription' | 'premium_pass',
    active: boolean,
  ) => void;
  feedbackMessageFa?: string | null;
  onOpenIapStore?: () => void;
  onPlaySfx?: (kind: 'click' | 'claim' | 'toggle') => void;
}

type ModalTabId = 'battle_pass' | 'master_architect';

function toSafeInt(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

export const SeasonPassSubscriptionModal: React.FC<SeasonPassSubscriptionModalProps> = ({
  isOpen,
  onClose,
  state,
  cosmeticCrystals,
  onClaimTier,
  onToggleSubscriptionOrPass,
  feedbackMessageFa,
  onOpenIapStore,
  onPlaySfx,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTabId>('battle_pass');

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

  const progress = useMemo(() => evaluateSeasonPassProgress(state), [state]);
  const claimedFreeSet = useMemo(
    () => new Set<number>(state.claimedFreeTiers ?? []),
    [state.claimedFreeTiers],
  );
  const claimedPremiumSet = useMemo(
    () => new Set<number>(state.claimedPremiumTiers ?? []),
    [state.claimedPremiumTiers],
  );

  if (!isOpen) {
    return null;
  }

  const safeXp = toSafeInt(state.seasonXp);
  const safeCrystals = toSafeInt(cosmeticCrystals);
  const progressPercent = Math.round(progress.tierProgress01 * 100);
  const totalClaimable = progress.claimableFreeCount + progress.claimablePremiumCount;

  return (
    <div
      dir="rtl"
      lang="fa"
      role="dialog"
      aria-modal="true"
      aria-label="بتل‌پس فصلی و اشتراک معمار ارشد"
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
        <header className="flex flex-col gap-3 border-b border-slate-800/90 bg-slate-900/80 px-4 py-3.5 md:px-6 md:py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-base font-extrabold tracking-tight text-amber-100 md:text-lg">
                بتل‌پس فصلی و اشتراک معمار ارشد
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {SEASON_1_TITLE_FA} · مسیر رایگان و ویژه + امکانات راحتی بدون برتری نبردی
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

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Fair-play guarantee badge */}
            <div
              role="note"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200"
            >
              <span>بدون Pay-to-Win — کاملاً منصفانه</span>
            </div>

            {/* Crystal balance */}
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-200 tabular-nums">
              <span className="text-slate-400">کریستال تزئینی:</span>
              <span className="text-sm font-black text-cyan-100">
                {safeCrystals.toLocaleString('fa-IR')}
              </span>
            </div>
          </div>

          {/* 2-Tab RTL Navigation */}
          <div
            role="tablist"
            aria-label="بخش‌های بتل‌پس و اشتراک"
            className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-950/80 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'battle_pass'}
              onClick={() => {
                onPlaySfx?.('click');
                setActiveTab('battle_pass');
              }}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-extrabold whitespace-nowrap transition-colors active:scale-[0.98] ${
                activeTab === 'battle_pass'
                  ? 'bg-amber-500/20 text-amber-100 ring-1 ring-amber-400/50'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <span>بتل‌پس فصلی</span>
              {totalClaimable > 0 && (
                <span className="inline-flex min-w-[20px] h-[20px] items-center justify-center rounded-md bg-amber-400 px-1.5 text-[10px] font-black text-slate-950 tabular-nums">
                  {totalClaimable.toLocaleString('fa-IR')}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'master_architect'}
              onClick={() => {
                onPlaySfx?.('click');
                setActiveTab('master_architect');
              }}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-extrabold whitespace-nowrap transition-colors active:scale-[0.98] ${
                activeTab === 'master_architect'
                  ? 'bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/50'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <span>اشتراک معمار ارشد</span>
              {state.hasMasterSubscription && (
                <span className="text-[10px] font-bold text-emerald-300">فعال</span>
              )}
            </button>
          </div>

          {feedbackMessageFa && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-100"
            >
              {feedbackMessageFa}
            </div>
          )}
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          {activeTab === 'battle_pass' ? (
            <div className="flex flex-col gap-4">
              {/* Season Summary & XP Progress */}
              <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-amber-100">
                      {SEASON_1_TITLE_FA}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                      <span>
                        سطح فعلی:{' '}
                        <strong className="text-slate-100">
                          {progress.currentTier.toLocaleString('fa-IR')}
                        </strong>{' '}
                        از {progress.maxTier.toLocaleString('fa-IR')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        امتیاز فصل: {safeXp.toLocaleString('fa-IR')} /{' '}
                        {progress.nextTierXp.toLocaleString('fa-IR')}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenIapStore && !state.hasPremiumPass && (
                      <button
                        type="button"
                        onClick={() => {
                          onPlaySfx?.('click');
                          onOpenIapStore();
                        }}
                        className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border border-violet-400/65 bg-violet-500/20 px-3.5 py-2 text-xs font-extrabold text-violet-100 transition-colors hover:bg-violet-500/30 active:scale-[0.98]"
                      >
                        خرید مسیر ویژه (فروشگاه امن)
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onPlaySfx?.('toggle');
                        onToggleSubscriptionOrPass('premium_pass', !state.hasPremiumPass);
                      }}
                      className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-colors active:scale-[0.98] ${
                        state.hasPremiumPass
                          ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                          : 'border-amber-400/60 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                      }`}
                    >
                      {state.hasPremiumPass
                        ? 'مسیر ویژه فعال است (تغییر پیش‌نمایش)'
                        : 'پیش‌نمایش فعال‌سازی مسیر ویژه'}
                    </button>
                  </div>
                </div>

                {/* Smooth XP Progress Bar */}
                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                    <span>پیشرفت به سطح بعدی</span>
                    <span>{progressPercent.toLocaleString('fa-IR')}٪</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progressPercent}
                    aria-label="پیشرفت سطح بتل‌پس"
                    className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800"
                  >
                    <div
                      className="h-full w-full origin-right rounded-full bg-gradient-to-l from-amber-400 via-amber-300 to-cyan-300 transition-transform duration-300 ease-out"
                      style={{ transform: `scaleX(${progress.tierProgress01})` }}
                    />
                  </div>
                </div>
              </section>

              {/* Column Headers (Desktop / Tablet) */}
              <div className="hidden grid-cols-[64px_1fr_1fr] gap-3 px-2 text-xs font-bold text-slate-400 sm:grid">
                <div className="text-center">سطح</div>
                <div className="text-emerald-300">مسیر رایگان</div>
                <div className="text-amber-300">مسیر ویژه (تزئینی و کریستال)</div>
              </div>

              {/* 10-Tier Vertical List */}
              <div className="flex flex-col gap-3">
                {SEASON_1_BATTLE_PASS_TIERS.map((spec) => {
                  const isUnlocked = safeXp >= spec.xpRequired;
                  const isFreeClaimed = claimedFreeSet.has(spec.tier);
                  const isPremiumClaimed = claimedPremiumSet.has(spec.tier);
                  const canClaimFree = isUnlocked && !isFreeClaimed;
                  const canClaimPremium =
                    isUnlocked && state.hasPremiumPass && !isPremiumClaimed;

                  return (
                    <article
                      key={spec.tier}
                      className={`grid grid-cols-1 gap-3 rounded-2xl border p-3.5 sm:grid-cols-[64px_1fr_1fr] sm:items-stretch ${
                        isUnlocked
                          ? 'border-slate-700/90 bg-slate-900/75'
                          : 'border-slate-800/80 bg-slate-900/40'
                      }`}
                    >
                      {/* Tier Number & XP Threshold */}
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2 sm:flex-col sm:justify-center sm:border-b-0 sm:border-e sm:pb-0 sm:pe-3">
                        <span
                          className={`text-sm font-black tabular-nums ${
                            isUnlocked ? 'text-amber-200' : 'text-slate-400'
                          }`}
                        >
                          سطح {spec.tier.toLocaleString('fa-IR')}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                          {spec.xpRequired.toLocaleString('fa-IR')} XP
                        </span>
                      </div>

                      {/* Free Track Column */}
                      <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-800 bg-slate-950/65 p-3">
                        <div>
                          <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                            <span className="text-emerald-300">مسیر رایگان</span>
                            <span className="text-cyan-200 tabular-nums">
                              +{spec.freeCrystals.toLocaleString('fa-IR')} کریستال
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-semibold leading-relaxed text-slate-100">
                            {spec.freeRewardFa}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={!canClaimFree}
                          onClick={() => {
                            onPlaySfx?.('claim');
                            onClaimTier(spec.tier, 'free');
                          }}
                          className={`min-h-[44px] w-full rounded-xl border px-3 py-2 text-xs font-extrabold transition-colors ${
                            isFreeClaimed
                              ? 'cursor-default border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                              : canClaimFree
                                ? 'border-emerald-400/65 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30 active:scale-[0.98]'
                                : 'cursor-not-allowed border-slate-800 bg-slate-900/90 text-slate-500'
                          }`}
                        >
                          {isFreeClaimed
                            ? 'دریافت شد'
                            : canClaimFree
                              ? 'دریافت جایزه رایگان'
                              : 'قفل'}
                        </button>
                      </div>

                      {/* Premium Track Column */}
                      <div
                        className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 ${
                          spec.highlightCosmeticId
                            ? 'border-amber-400/35 bg-amber-950/20'
                            : 'border-slate-800 bg-slate-950/65'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                            <span className="text-amber-300">مسیر ویژه</span>
                            <span className="text-amber-200 tabular-nums">
                              +{spec.premiumCrystals.toLocaleString('fa-IR')} کریستال
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-semibold leading-relaxed text-slate-100">
                            {spec.premiumRewardFa}
                          </p>
                          {spec.highlightCosmeticId && (
                            <p className="mt-1 text-[10.5px] font-semibold text-amber-300/90">
                              نقطه عطف تزئینی ویژه فصل
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={!canClaimPremium}
                          onClick={() => {
                            onPlaySfx?.('claim');
                            onClaimTier(spec.tier, 'premium');
                          }}
                          className={`min-h-[44px] w-full rounded-xl border px-3 py-2 text-xs font-extrabold transition-colors ${
                            isPremiumClaimed
                              ? 'cursor-default border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                              : canClaimPremium
                                ? 'border-amber-400/70 bg-amber-500/25 text-amber-100 hover:bg-amber-500/35 active:scale-[0.98]'
                                : 'cursor-not-allowed border-slate-800 bg-slate-900/90 text-slate-500'
                          }`}
                        >
                          {isPremiumClaimed
                            ? 'دریافت شد'
                            : !isUnlocked
                              ? 'قفل'
                              : !state.hasPremiumPass
                                ? 'نیازمند مسیر ویژه'
                                : 'دریافت جایزه ویژه'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Master Architect Subscription Tab */
            <div className="flex flex-col gap-4">
              {/* Status & Preview Hook Card */}
              <section className="rounded-2xl border border-cyan-500/35 bg-slate-900/80 p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="max-w-lg">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-cyan-100">
                        اشتراک معمار ارشد
                      </h3>
                      <span
                        className={`rounded-lg border px-2.5 py-0.5 text-[11px] font-extrabold ${
                          state.hasMasterSubscription
                            ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                            : 'border-slate-700 bg-slate-800/80 text-slate-300'
                        }`}
                      >
                        {state.hasMasterSubscription ? 'وضعیت: فعال' : 'وضعیت: غیرفعال'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                      مجموعه‌ای از امکانات رفاهی و تزئینی برای مدیریت راحت‌تر پایتخت بدون هیچ‌گونه افزایش قدرت نظامی، نرخ غنیمت یا برتری رقابتی.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenIapStore && !state.hasMasterSubscription && (
                      <button
                        type="button"
                        onClick={() => {
                          onPlaySfx?.('click');
                          onOpenIapStore();
                        }}
                        className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border border-amber-400/65 bg-amber-500/20 px-4 py-2 text-xs font-extrabold text-amber-100 transition-colors hover:bg-amber-500/30 active:scale-[0.98]"
                      >
                        خرید اشتراک (درگاه امن)
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onPlaySfx?.('toggle');
                        onToggleSubscriptionOrPass(
                          'subscription',
                          !state.hasMasterSubscription,
                        );
                      }}
                      className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border px-4 py-2 text-xs font-extrabold transition-colors active:scale-[0.98] ${
                        state.hasMasterSubscription
                          ? 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700'
                          : 'border-cyan-400/65 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30'
                      }`}
                    >
                      {state.hasMasterSubscription
                        ? 'غیرفعال‌سازی حالت پیش‌نمایش'
                        : 'فعال‌سازی پیش‌نمایش (آماده اتصال درگاه)'}
                    </button>
                  </div>
                </div>

                <p className="mt-3 border-t border-slate-800 pt-2.5 text-[11px] text-slate-400">
                  این اشتراک آماده اتصال به رسید پرداخت رسمی در فاز ۳۴ است و می‌توانید هم‌اکنون وضعیت مزایای رفاهی را بررسی کنید.
                </p>
              </section>

              {/* Convenience Perks Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {MASTER_ARCHITECT_PERKS.map((perk) => (
                  <article
                    key={perk.id}
                    className={`flex flex-col justify-between gap-2.5 rounded-2xl border p-4 transition-colors ${
                      state.hasMasterSubscription
                        ? 'border-cyan-400/45 bg-cyan-950/20'
                        : 'border-slate-800 bg-slate-900/70'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-extrabold text-slate-100">
                          {perk.titleFa}
                        </h4>
                        <span
                          className={`shrink-0 text-[11px] font-bold ${
                            state.hasMasterSubscription
                              ? 'text-emerald-300'
                              : 'text-slate-500'
                          }`}
                        >
                          {state.hasMasterSubscription ? 'فعال' : 'آماده'}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                        {perk.detailFa}
                      </p>
                    </div>

                    <div className="border-t border-slate-800/80 pt-2 text-[11px] font-semibold text-emerald-300/90">
                      صرفاً راحتی و تزئینی · بدون اثر بر آمار نبرد
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SeasonPassSubscriptionModal;
