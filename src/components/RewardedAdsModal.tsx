import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_REWARDED_AD_ADAPTER,
  evaluateRewardedPlacementAvailability,
  getRewardedAdDateKey,
  REWARDED_AD_PLACEMENTS,
  type AdNetworkProvider,
  type RewardedAdAdapter,
  type RewardedAdUsageState,
  type RewardedPlacementId,
} from '../utils/rewardedAdsEngine';

export interface RewardedAdsModalProps {
  isOpen: boolean;
  onClose: () => void;
  usage: RewardedAdUsageState;
  cosmeticCrystals: number;
  hasMasterSubscription?: boolean;
  adapter?: RewardedAdAdapter;
  feedbackMessageFa?: string | null;
  onClaimPlacement: (placementId: RewardedPlacementId, provider: AdNetworkProvider) => void;
  onPlaySfx?: (kind: 'click' | 'claim') => void;
}

interface WebPreviewPlayback {
  placementId: RewardedPlacementId;
  provider: AdNetworkProvider;
  progress01: number;
}

const WEB_PREVIEW_DURATION_MS = 1800;
const WEB_PREVIEW_TICK_MS = 60;

const PROVIDER_LABEL_FA: Record<AdNetworkProvider, string> = {
  tapsell: 'تپسل (Tapsell)',
  adivery: 'ادیوری (Adivery)',
  admob: 'ادموب (AdMob)',
  web_preview: 'پیش‌نمایش وب',
};

function toSafeInt(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

function formatTimerFa(totalSeconds: number): string {
  const safe = toSafeInt(totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const minStr = mins.toLocaleString('fa-IR');
  const secStr = String(secs).padStart(2, '0').replace(/\d/g, (d) =>
    Number(d).toLocaleString('fa-IR'),
  );
  return `${minStr}:${secStr}`;
}

export const RewardedAdsModal: React.FC<RewardedAdsModalProps> = ({
  isOpen,
  onClose,
  usage,
  cosmeticCrystals,
  hasMasterSubscription = false,
  adapter,
  feedbackMessageFa,
  onClaimPlacement,
  onPlaySfx,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [previewPlayback, setPreviewPlayback] = useState<WebPreviewPlayback | null>(null);
  const [busyPlacementId, setBusyPlacementId] = useState<RewardedPlacementId | null>(null);
  const [localNoticeFa, setLocalNoticeFa] = useState<string | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  const activeAdapter = adapter ?? DEFAULT_REWARDED_AD_ADAPTER;

  const clearPreviewTimer = useCallback(() => {
    if (previewTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearInterval(previewTimerRef.current);
      previewTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearPreviewTimer();
    };
  }, [clearPreviewTimer]);

  useEffect(() => {
    if (!isOpen) {
      clearPreviewTimer();
      setPreviewPlayback(null);
      setBusyPlacementId(null);
      setLocalNoticeFa(null);
      return;
    }

    setNowMs(Date.now());
    if (typeof window === 'undefined') {
      return;
    }

    const tickId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        clearPreviewTimer();
        setPreviewPlayback(null);
        setBusyPlacementId(null);
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearInterval(tickId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, clearPreviewTimer]);

  const dateKey = useMemo(() => getRewardedAdDateKey(nowMs), [nowMs]);

  const handleCancelPreview = useCallback(() => {
    onPlaySfx?.('click');
    clearPreviewTimer();
    setPreviewPlayback(null);
    setBusyPlacementId(null);
    setLocalNoticeFa('نمایش اختیاری لغو شد — هر زمان مایل بودید می‌توانید دوباره اقدام کنید.');
  }, [clearPreviewTimer, onPlaySfx]);

  const handleStartPlacement = useCallback(
    async (placementId: RewardedPlacementId) => {
      if (busyPlacementId !== null || previewPlayback !== null) {
        return;
      }

      const currentNow = Date.now();
      const currentDateKey = getRewardedAdDateKey(currentNow);
      const availability = evaluateRewardedPlacementAvailability({
        placementId,
        usage,
        nowMs: currentNow,
        dateKey: currentDateKey,
        hasMasterSubscription,
      });

      if (!availability.canClaim) {
        setLocalNoticeFa(availability.reasonFa);
        return;
      }

      setLocalNoticeFa(null);

      // Phase 32 Master Architect subscribers claim instantly without any ad view
      if (availability.instantSkipBySubscription) {
        onPlaySfx?.('claim');
        onClaimPlacement(placementId, usage.preferredProvider);
        setNowMs(Date.now());
        return;
      }

      onPlaySfx?.('click');
      setBusyPlacementId(placementId);

      const resolvedProvider: AdNetworkProvider =
        activeAdapter.provider ?? usage.preferredProvider ?? 'web_preview';

      if (resolvedProvider === 'web_preview' && typeof window !== 'undefined') {
        const startedAt = Date.now();
        setPreviewPlayback({
          placementId,
          provider: 'web_preview',
          progress01: 0,
        });

        clearPreviewTimer();
        previewTimerRef.current = window.setInterval(() => {
          const elapsed = Date.now() - startedAt;
          const progress01 = Math.min(1, Math.max(0, elapsed / WEB_PREVIEW_DURATION_MS));
          if (!isMountedRef.current) {
            clearPreviewTimer();
            return;
          }
          if (progress01 >= 1) {
            clearPreviewTimer();
            setPreviewPlayback(null);
            setBusyPlacementId(null);
            void activeAdapter.showRewardedAd(placementId).then((res) => {
              if (!isMountedRef.current) return;
              if (res.completed) {
                onPlaySfx?.('claim');
                onClaimPlacement(placementId, res.provider);
                setNowMs(Date.now());
              } else {
                setLocalNoticeFa('پاداش ثبت نشد؛ نمایش اختیاری تکمیل نشده است.');
              }
            });
            return;
          }
          setPreviewPlayback({
            placementId,
            provider: 'web_preview',
            progress01,
          });
        }, WEB_PREVIEW_TICK_MS);
        return;
      }

      try {
        const result = await activeAdapter.showRewardedAd(placementId);
        if (!isMountedRef.current) {
          return;
        }
        setBusyPlacementId(null);
        if (result.completed) {
          onPlaySfx?.('claim');
          onClaimPlacement(placementId, result.provider);
          setNowMs(Date.now());
        } else {
          setLocalNoticeFa('نمایش تبلیغ اختیاری پیش از پایان بسته شد و پاداشی ثبت نشد.');
        }
      } catch {
        if (!isMountedRef.current) {
          return;
        }
        setBusyPlacementId(null);
        setLocalNoticeFa('شبکه تبلیغاتی در دسترس نبود؛ لطفاً چند لحظه بعد دوباره تلاش کنید.');
      }
    },
    [
      activeAdapter,
      busyPlacementId,
      clearPreviewTimer,
      hasMasterSubscription,
      onClaimPlacement,
      onPlaySfx,
      previewPlayback,
      usage,
    ],
  );

  if (!isOpen) {
    return null;
  }

  const safeCrystals = toSafeInt(cosmeticCrystals);
  const activeBannerFa = localNoticeFa ?? feedbackMessageFa ?? null;
  const providerLabel = PROVIDER_LABEL_FA[usage.preferredProvider] ?? PROVIDER_LABEL_FA.web_preview;

  return (
    <div
      dir="rtl"
      lang="fa"
      role="dialog"
      aria-modal="true"
      aria-label="پاداش‌های اختیاری"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm md:items-center md:p-6"
      onClick={() => {
        clearPreviewTimer();
        setPreviewPlayback(null);
        setBusyPlacementId(null);
        onClose();
      }}
    >
      <div
        className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-700/90 bg-slate-950 text-slate-100 shadow-2xl shadow-black/75 md:rounded-2xl"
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
                پاداش‌های اختیاری
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                انتخاب کاملاً آزاد شما برای دریافت کریستال تزئینی · شبکه فعال: {providerLabel}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                onPlaySfx?.('click');
                clearPreviewTimer();
                setPreviewPlayback(null);
                setBusyPlacementId(null);
                onClose();
              }}
              className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-2 text-xs font-bold text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-white active:scale-[0.98]"
            >
              بستن
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {/* Player-first zero-forced-ads trust badge */}
              <div
                role="note"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200"
              >
                <span>کاملاً اختیاری — بدون تبلیغ اجباری</span>
              </div>

              {/* Golden Master Architect ad-free pill */}
              {hasMasterSubscription && (
                <div
                  role="status"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/65 bg-amber-400/20 px-3 py-1.5 text-xs font-extrabold text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.2)]"
                >
                  <span>بدون تبلیغ (معمار ارشد)</span>
                </div>
              )}
            </div>

            {/* Crystal balance */}
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-200 tabular-nums">
              <span className="text-slate-400">کریستال تزئینی:</span>
              <span className="text-sm font-black text-cyan-100">
                {safeCrystals.toLocaleString('fa-IR')}
              </span>
            </div>
          </div>

          {activeBannerFa && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-100"
            >
              {activeBannerFa}
            </div>
          )}
        </header>

        {/* Scrollable Placements Grid */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {REWARDED_AD_PLACEMENTS.map((spec) => {
              const availability = evaluateRewardedPlacementAvailability({
                placementId: spec.id,
                usage,
                nowMs,
                dateKey,
                hasMasterSubscription,
              });

              const isPreviewingThis = previewPlayback?.placementId === spec.id;
              const isBusyThis = busyPlacementId === spec.id;
              const isAnyBusy = busyPlacementId !== null || previewPlayback !== null;
              const previewPercent = isPreviewingThis
                ? Math.round(previewPlayback.progress01 * 100)
                : 0;

              let ctaLabel = hasMasterSubscription
                ? 'دریافت فوری بدون تبلیغ'
                : 'تماشا و دریافت پاداش';

              if (isPreviewingThis) {
                ctaLabel = `در حال تکمیل پیش‌نمایش (${previewPercent.toLocaleString('fa-IR')}٪)`;
              } else if (isBusyThis) {
                ctaLabel = 'در حال اتصال...';
              } else if (!availability.canClaim) {
                ctaLabel =
                  availability.remainingToday <= 0
                    ? 'سقف روزانه تکمیل شد'
                    : `انتظار (${formatTimerFa(availability.cooldownRemainingSec)})`;
              }

              return (
                <article
                  key={spec.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                    isPreviewingThis
                      ? 'border-amber-400/65 bg-amber-950/20'
                      : availability.canClaim
                        ? 'border-slate-700/90 bg-slate-900/75'
                        : 'border-slate-800/80 bg-slate-900/45'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-slate-100">{spec.titleFa}</h3>
                      <span className="shrink-0 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-extrabold text-cyan-200 tabular-nums">
                        {spec.rewardLabelFa}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      {spec.descriptionFa}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/90 pt-2.5 text-[11px] font-semibold tabular-nums">
                      <span className="text-slate-300">
                        باقیمانده امروز:{' '}
                        <strong className="text-amber-200">
                          {availability.remainingToday.toLocaleString('fa-IR')}
                        </strong>{' '}
                        از {spec.dailyCap.toLocaleString('fa-IR')}
                      </span>

                      {availability.cooldownRemainingSec > 0 ? (
                        <span className="text-amber-300">
                          زمان انتظار: {formatTimerFa(availability.cooldownRemainingSec)}
                        </span>
                      ) : availability.remainingToday > 0 ? (
                        <span className="text-emerald-300">آماده دریافت</span>
                      ) : (
                        <span className="text-slate-500">بازنشانی فردا</span>
                      )}
                    </div>

                    {/* Non-blocking web preview simulated ad bar */}
                    {isPreviewingThis && (
                      <div className="mt-3 rounded-xl border border-amber-400/40 bg-slate-950/80 p-2.5">
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-amber-200">
                          <span>پیش‌نمایش تبلیغ اختیاری (وب)</span>
                          <button
                            type="button"
                            onClick={handleCancelPreview}
                            className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-slate-700"
                          >
                            انصراف
                          </button>
                        </div>
                        <div
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={previewPercent}
                          aria-label="پیشرفت پیش‌نمایش پاداش اختیاری"
                          className="h-2 w-full overflow-hidden rounded-full bg-slate-800"
                        >
                          <div
                            className="h-full w-full origin-right rounded-full bg-gradient-to-l from-amber-400 to-cyan-300 transition-transform duration-75"
                            style={{ transform: `scaleX(${previewPlayback.progress01})` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!availability.canClaim || isAnyBusy}
                    onClick={() => void handleStartPlacement(spec.id)}
                    className={`min-h-[44px] w-full rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-colors ${
                      availability.canClaim && !isAnyBusy
                        ? hasMasterSubscription
                          ? 'border-amber-300/75 bg-amber-500/25 text-amber-100 hover:bg-amber-500/35 active:scale-[0.98]'
                          : 'border-emerald-400/65 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30 active:scale-[0.98]'
                        : 'cursor-not-allowed border-slate-800 bg-slate-900/90 text-slate-500'
                    }`}
                  >
                    {ctaLabel}
                  </button>
                </article>
              );
            })}
          </div>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-400">
            هیچ تبلیغ تمام‌صفحه یا اجباری در بازی وجود ندارد. تمام پاداش‌ها کاملاً تزئینی و بدون اثر بر قدرت نبرد هستند.
          </p>
        </div>
      </div>
    </div>
  );
};

export default RewardedAdsModal;
