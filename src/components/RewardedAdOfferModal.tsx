import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Coins,
  Hammer,
  Play,
  ShieldCheck,
  Sparkles,
  Tv,
  Zap,
} from 'lucide-react';
import {
  getPlacementAvailability,
  getRewardedAdPlacements,
  type AdNetworkProviderId,
  type RewardedAdPlacementId,
  type RewardedAdPlacementSpec,
  type RewardedAdsState,
} from '../utils/rewardedAdsEngine';

export interface RewardedAdOfferModalProps {
  adsState: RewardedAdsState;
  isAdFreeSubscriber: boolean;
  onCompleteRewardedPlacement: (
    placementId: RewardedAdPlacementId,
    bypassedViaSub: boolean,
  ) => void;
  onClose: () => void;
}

interface ActiveAdPreview {
  spec: RewardedAdPlacementSpec;
  startedAtMs: number;
  durationMs: number;
  elapsedMs: number;
}

const SIMULATED_AD_DURATION_MS = 3000;
const SIMULATED_AD_TICK_MS = 50;

function formatFaNumber(value: number): string {
  const safe =
    typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return safe.toLocaleString('fa-IR');
}

function formatCooldownFa(seconds: number): string {
  const safe =
    typeof seconds === 'number' && Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds)) : 0;
  if (safe < 60) {
    return `${formatFaNumber(safe)} ثانیه تا دریافت بعدی`;
  }
  const minutes = Math.floor(safe / 60);
  const remSeconds = safe % 60;
  if (remSeconds === 0) {
    return `${formatFaNumber(minutes)} دقیقه تا دریافت بعدی`;
  }
  return `${formatFaNumber(minutes)} دقیقه و ${formatFaNumber(remSeconds)} ثانیه تا دریافت بعدی`;
}

function getProviderBadgeLabelFa(provider: AdNetworkProviderId): string {
  switch (provider) {
    case 'tapsell':
      return 'شبکه تپسل (Tapsell)';
    case 'adivery':
      return 'شبکه ادوری (Adivery)';
    case 'admob':
      return 'شبکه AdMob';
    case 'web_preview':
    default:
      return 'پیش‌نمایش وب · تپسل / ادوری / AdMob';
  }
}

function renderPlacementIcon(kind: RewardedAdPlacementSpec['rewardKind']): React.ReactNode {
  switch (kind) {
    case 'energy':
      return <Zap className="h-5 w-5 text-amber-300" aria-hidden="true" />;
    case 'gold':
      return <Coins className="h-5 w-5 text-yellow-300" aria-hidden="true" />;
    case 'build_boost':
      return <Hammer className="h-5 w-5 text-emerald-300" aria-hidden="true" />;
    case 'cosmic_shards':
      return <Sparkles className="h-5 w-5 text-cyan-300" aria-hidden="true" />;
  }
}

export const RewardedAdOfferModal: React.FC<RewardedAdOfferModalProps> = ({
  adsState,
  isAdFreeSubscriber,
  onCompleteRewardedPlacement,
  onClose,
}) => {
  const placements = useMemo(() => getRewardedAdPlacements(), []);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [activePreview, setActivePreview] = useState<ActiveAdPreview | null>(null);

  const completionCallbackRef = useRef(onCompleteRewardedPlacement);
  completionCallbackRef.current = onCompleteRewardedPlacement;

  const previewTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const previewCompletedRef = useRef<boolean>(false);

  const clearPreviewTimer = useCallback(() => {
    if (previewTimerRef.current !== null) {
      clearInterval(previewTimerRef.current);
      previewTimerRef.current = null;
    }
  }, []);

  const availabilityById = useMemo(() => {
    return placements.map((spec) => ({
      spec,
      availability: getPlacementAvailability(adsState, spec.id, nowMs),
    }));
  }, [adsState, nowMs, placements]);

  const hasActiveCooldown = useMemo(
    () => availabilityById.some((entry) => entry.availability.cooldownSecondsLeft > 0),
    [availabilityById],
  );

  // Refresh cooldown countdowns once per second only when a cooldown is active.
  useEffect(() => {
    if (!hasActiveCooldown) {
      return;
    }
    const intervalId = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      clearInterval(intervalId);
    };
  }, [hasActiveCooldown]);

  // Clean up simulated ad timer on unmount.
  useEffect(() => {
    return () => {
      clearPreviewTimer();
    };
  }, [clearPreviewTimer]);

  const cancelSimulatedPreview = useCallback(() => {
    clearPreviewTimer();
    previewCompletedRef.current = false;
    setActivePreview(null);
  }, [clearPreviewTimer]);

  const startSimulatedPreview = useCallback(
    (spec: RewardedAdPlacementSpec) => {
      clearPreviewTimer();
      previewCompletedRef.current = false;
      const startedAtMs = Date.now();

      setActivePreview({
        spec,
        startedAtMs,
        durationMs: SIMULATED_AD_DURATION_MS,
        elapsedMs: 0,
      });

      previewTimerRef.current = setInterval(() => {
        const elapsed = Date.now() - startedAtMs;
        if (elapsed >= SIMULATED_AD_DURATION_MS) {
          clearPreviewTimer();
          if (!previewCompletedRef.current) {
            previewCompletedRef.current = true;
            setActivePreview(null);
            setNowMs(Date.now());
            completionCallbackRef.current(spec.id, false);
          }
          return;
        }
        setActivePreview((prev) =>
          prev && prev.spec.id === spec.id ? { ...prev, elapsedMs: elapsed } : prev,
        );
      }, SIMULATED_AD_TICK_MS);
    },
    [clearPreviewTimer],
  );

  const handleSelectPlacement = useCallback(
    (spec: RewardedAdPlacementSpec, canClaim: boolean) => {
      if (!canClaim || activePreview !== null) {
        return;
      }
      if (isAdFreeSubscriber) {
        setNowMs(Date.now());
        onCompleteRewardedPlacement(spec.id, true);
        return;
      }
      startSimulatedPreview(spec);
    },
    [activePreview, isAdFreeSubscriber, onCompleteRewardedPlacement, startSimulatedPreview],
  );

  const handleBackdropClose = useCallback(() => {
    if (activePreview !== null) {
      return;
    }
    onClose();
  }, [activePreview, onClose]);

  const previewProgressPercent = activePreview
    ? Math.min(100, Math.max(0, Math.round((activePreview.elapsedMs / activePreview.durationMs) * 100)))
    : 0;
  const previewSecondsLeft = activePreview
    ? Math.max(1, Math.ceil((activePreview.durationMs - activePreview.elapsedMs) / 1000))
    : 0;

  return (
    <div
      dir="rtl"
      lang="fa"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rewarded-ads-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm md:items-center md:p-6"
      onClick={handleBackdropClose}
    >
      <div
        className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-800 bg-slate-950 text-slate-100 shadow-2xl shadow-black/70 md:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Sheet Handle */}
        <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
          <div className="h-1.5 w-10 rounded-full bg-slate-700" />
        </div>

        {/* Header */}
        <header className="shrink-0 border-b border-slate-800/90 bg-slate-900/75 px-4 py-3 md:px-6 md:py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="rewarded-ads-modal-title"
                  className="text-base font-extrabold tracking-tight text-amber-100 md:text-lg"
                >
                  🎬 جوایز اختیاری
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>۱۰۰٪ اختیاری — بدون تبلیغ اجباری</span>
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <Tv className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                <span>تپسل / ادوری / AdMob</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={activePreview !== null}
              className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              بستن
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 md:p-6 space-y-3.5">
          {/* Ad-Free Subscriber Golden Banner */}
          {isAdFreeSubscriber && (
            <div className="rounded-2xl border border-amber-400/50 bg-gradient-to-l from-amber-500/20 via-amber-400/12 to-yellow-500/15 px-4 py-3 text-xs font-bold leading-relaxed text-amber-100 shadow-sm shadow-amber-500/10 md:text-sm">
              👑 اشتراک معمار ارشد فعال است — جوایز را بدون دیدن تبلیغ و فوری دریافت کنید
            </div>
          )}

          {/* 4 Placement Cards */}
          <div className="space-y-3">
            {availabilityById.map(({ spec, availability }) => {
              const isAvailable = availability.canClaim;
              const disabledLabel =
                availability.remainingToday <= 0
                  ? 'سقف امروز تکمیل شد'
                  : availability.cooldownSecondsLeft > 0
                    ? formatCooldownFa(availability.cooldownSecondsLeft)
                    : availability.reasonFa;

              return (
                <article
                  key={spec.id}
                  className={`rounded-2xl border p-3.5 transition-colors md:p-4 ${
                    isAvailable
                      ? 'border-slate-800 bg-slate-900/80 hover:border-slate-700'
                      : 'border-slate-800/70 bg-slate-950/70 opacity-85'
                  }`}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-950/90">
                          {renderPlacementIcon(spec.rewardKind)}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <h3 className="truncate text-sm font-extrabold text-slate-100">
                            {spec.titleFa}
                          </h3>
                          <p className="truncate text-xs text-slate-400">{spec.descriptionFa}</p>
                        </div>
                      </div>

                      <span className="shrink-0 whitespace-nowrap rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-extrabold text-amber-200">
                        {spec.rewardLabelFa}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-slate-800/70">
                      <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                        {`باقی‌مانده امروز: ${formatFaNumber(availability.remainingToday)} از ${formatFaNumber(spec.dailyLimit)}`}
                      </span>

                      {isAvailable ? (
                        <button
                          type="button"
                          onClick={() => handleSelectPlacement(spec, isAvailable)}
                          disabled={activePreview !== null}
                          className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-extrabold transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 ${
                            isAdFreeSubscriber
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 focus-visible:outline-amber-300'
                              : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 focus-visible:outline-emerald-300'
                          }`}
                        >
                          {isAdFreeSubscriber ? (
                            <span>⚡ دریافت فوری (بدون تبلیغ)</span>
                          ) : (
                            <span>▶ تماشای ویدیو و دریافت جایزه</span>
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="inline-flex min-h-[44px] cursor-not-allowed items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2 text-[11px] font-semibold text-slate-400"
                        >
                          {availability.remainingToday <= 0 ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                          ) : (
                            <Clock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                          )}
                          <span>{disabledLabel}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Lightweight 3-Second Simulated Rewarded Ad Overlay */}
        {activePreview && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/95 p-6 backdrop-blur-md"
          >
            <div className="w-full max-w-sm space-y-5 rounded-2xl border border-slate-800 bg-slate-900/95 p-5 text-center shadow-2xl">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-400">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-950/90 px-2.5 py-1 text-slate-300">
                  <Tv className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>{getProviderBadgeLabelFa(adsState.activeProvider)}</span>
                </span>
                <span className="tabular-nums text-amber-200">
                  {`${formatFaNumber(previewSecondsLeft)} ثانیه`}
                </span>
              </div>

              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
                <Play className="h-7 w-7" aria-hidden="true" />
              </div>

              <div className="space-y-1">
                <h3 className="text-sm font-extrabold text-white">
                  {`در حال پخش ویدیوی جایزه‌دار · ${activePreview.spec.titleFa}`}
                </h3>
                <p className="text-xs text-slate-400">
                  {`پاداش پس از اتمام: ${activePreview.spec.rewardLabelFa}`}
                </p>
              </div>

              <div
                role="progressbar"
                aria-valuenow={previewProgressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="پیشرفت پخش تبلیغ پاداش‌دار"
                className="w-full overflow-hidden rounded-full border border-slate-800 bg-slate-950 p-0.5"
              >
                <svg
                  viewBox="0 0 100 6"
                  preserveAspectRatio="none"
                  className="block h-2 w-full rounded-full"
                  aria-hidden="true"
                >
                  <rect x="0" y="0" width="100" height="6" rx="3" className="fill-slate-900" />
                  <rect
                    x={100 - previewProgressPercent}
                    y="0"
                    width={previewProgressPercent}
                    height="6"
                    rx="3"
                    className="fill-emerald-400"
                  />
                </svg>
              </div>

              <button
                type="button"
                onClick={cancelSimulatedPreview}
                className="min-h-[44px] w-full rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-2 text-xs font-bold text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
              >
                لغو
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default RewardedAdOfferModal;
