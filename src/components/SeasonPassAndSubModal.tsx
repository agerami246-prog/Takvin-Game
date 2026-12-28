import React, { useMemo, useState } from 'react';
import {
  Ban,
  ChevronDown,
  ChevronUp,
  Gauge,
  ListChecks,
  Lock,
  Palette,
  ShieldCheck,
} from 'lucide-react';
import {
  getBattlePassLevelSummary,
  getBattlePassMissions,
  getBattlePassTiers,
  type SubscriptionAndPassState,
} from '../utils/subscriptionAndBattlePassEngine';

export interface SeasonPassAndSubModalProps {
  state: SubscriptionAndPassState;
  onClaimReward: (tier: number, track: 'free' | 'premium') => void;
  onUnlockPremiumPass: () => void;
  onActivateSubscription: () => void;
  onClose: () => void;
}

type ModalTabId = 'battle_pass' | 'subscription';

interface SubscriptionPerkSpec {
  id: string;
  titleFa: string;
  summaryFa: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

const SUBSCRIPTION_PERKS: readonly SubscriptionPerkSpec[] = [
  {
    id: 'no_ads',
    titleFa: 'حذف کامل تبلیغات',
    summaryFa: 'تجربه‌ای یکپارچه و بدون وقفه در تمام بخش‌های سیاره و سیاهچاله‌ها.',
    Icon: Ban,
  },
  {
    id: 'auto_build_queue',
    titleFa: 'صف ساخت خودکار',
    summaryFa: 'ادامه خودکار ساخت‌وساز و ارتقای بناهای پایتخت بدون نیاز به حضور مداوم.',
    Icon: ListChecks,
  },
  {
    id: 'mild_build_speed',
    titleFa: 'تسریع ملایم ۱۵٪ زمان ساخت',
    summaryFa: 'صرفه‌جویی متعادل در زمان ساخت بناها بدون ایجاد برتری رزمی در نبرد.',
    Icon: Gauge,
  },
  {
    id: 'monthly_exclusive_skin',
    titleFa: 'اسکین اختصاصی ماهانه',
    summaryFa: 'دریافت ماهانه یک ظاهر تزئینی ویژه برای پایتخت یا قهرمان شما.',
    Icon: Palette,
  },
];

function formatFaNumber(value: number): string {
  const safe = typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return safe.toLocaleString('fa-IR');
}

function formatExpiryDateFa(expiresAtMs: number | null): string | null {
  if (typeof expiresAtMs !== 'number' || !Number.isFinite(expiresAtMs) || expiresAtMs <= 0) {
    return null;
  }
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(expiresAtMs));
  } catch {
    return null;
  }
}

export const SeasonPassAndSubModal: React.FC<SeasonPassAndSubModalProps> = ({
  state,
  onClaimReward,
  onUnlockPremiumPass,
  onActivateSubscription,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTabId>('battle_pass');
  const [missionsExpanded, setMissionsExpanded] = useState<boolean>(true);

  const missions = useMemo(() => getBattlePassMissions(), []);
  const tiers = useMemo(() => getBattlePassTiers(), []);
  const levelSummary = useMemo(() => getBattlePassLevelSummary(state), [state]);

  const claimedFreeSet = useMemo(
    () => new Set<number>(state.claimedFreeTiers ?? []),
    [state.claimedFreeTiers],
  );
  const claimedPremiumSet = useMemo(
    () => new Set<number>(state.claimedPremiumTiers ?? []),
    [state.claimedPremiumTiers],
  );

  const completedMissionCount = useMemo(() => {
    const progressMap = state.missionProgressById ?? {};
    let count = 0;
    for (const mission of missions) {
      const progress = Math.max(0, Math.floor(progressMap[mission.id] ?? 0));
      if (progress >= mission.target) {
        count += 1;
      }
    }
    return count;
  }, [missions, state.missionProgressById]);

  const formattedExpiryFa = useMemo(
    () => formatExpiryDateFa(state.subscriptionExpiresAtMs),
    [state.subscriptionExpiresAtMs],
  );

  const progressBarPercent = Math.max(0, Math.min(100, levelSummary.progressPercent));

  return (
    <div
      dir="rtl"
      lang="fa"
      role="dialog"
      aria-modal="true"
      aria-labelledby="season-pass-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm md:items-center md:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-slate-800 bg-slate-950 text-slate-100 shadow-2xl shadow-black/65 md:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Sheet Drag Handle */}
        <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
          <div className="h-1.5 w-10 rounded-full bg-slate-700" />
        </div>

        {/* Modal Header */}
        <header className="shrink-0 border-b border-slate-800/90 bg-slate-900/75 px-4 py-3 md:px-6 md:py-4">
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex flex-wrap items-center gap-2">
              <h2
                id="season-pass-modal-title"
                className="truncate text-base font-bold tracking-tight text-amber-100 md:text-lg"
              >
                🏆 بتل‌پس و اشتراک معمار
              </h2>
              {state.seasonNameFa && (
                <span className="inline-flex max-w-full items-center truncate rounded-full border border-amber-400/35 bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                  {state.seasonNameFa}
                </span>
              )}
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

        {/* Top 2-Tab Segmented Switch */}
        <nav
          aria-label="بخش‌های بتل‌پس و اشتراک"
          className="shrink-0 border-b border-slate-800/80 bg-slate-900/45 px-4 py-2.5 md:px-6"
        >
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-900/90 p-1 border border-slate-800">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'battle_pass'}
              onClick={() => setActiveTab('battle_pass')}
              className={`min-h-[44px] whitespace-nowrap rounded-lg px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 md:text-sm ${
                activeTab === 'battle_pass'
                  ? 'bg-amber-400/20 text-amber-100 border border-amber-400/55 shadow-sm'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              🏆 بتل‌پس فصلی
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'subscription'}
              onClick={() => setActiveTab('subscription')}
              className={`min-h-[44px] whitespace-nowrap rounded-lg px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 md:text-sm ${
                activeTab === 'subscription'
                  ? 'bg-amber-400/20 text-amber-100 border border-amber-400/55 shadow-sm'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              👑 اشتراک معمار ارشد
            </button>
          </div>
        </nav>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 md:p-6">
          {activeTab === 'battle_pass' ? (
            <div className="space-y-4">
              {/* Compact XP Progress Header */}
              <section
                aria-label="پیشرفت سطح بتل‌پس"
                className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="text-base font-extrabold text-white tabular-nums">
                        {`سطح ${formatFaNumber(levelSummary.currentTier)} از ۱۰`}
                      </span>
                      <span className="text-xs text-slate-400 tabular-nums">
                        {levelSummary.isMaxTier
                          ? 'حداکثر سطح فصل'
                          : `${formatFaNumber(levelSummary.xpIntoCurrentTier)} / ${formatFaNumber(levelSummary.xpPerTier)} XP`}
                      </span>
                    </div>
                  </div>

                  {state.isPremiumPassUnlocked ? (
                    <span className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200">
                      ✓ مسیر ویژه فعال
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={onUnlockPremiumPass}
                      className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border border-amber-400/65 bg-amber-500/20 px-4 py-2 text-xs font-extrabold text-amber-100 transition-colors hover:bg-amber-500/30 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
                    >
                      ارتقا به مسیر ویژه
                    </button>
                  )}
                </div>

                {/* Glowing XP Progress Bar */}
                <div
                  role="progressbar"
                  aria-valuenow={progressBarPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="نوار پیشرفت امتیاز بتل‌پس"
                  className="h-2.5 w-full overflow-hidden rounded-full border border-slate-800 bg-slate-950"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-amber-400 via-yellow-300 to-emerald-400 shadow-[0_0_12px_rgba(251,191,36,0.55)] transition-transform duration-300 origin-right"
                    style={{ width: `${progressBarPercent}%` }}
                  />
                </div>
              </section>

              {/* Compact Collapsible & Scrollable Daily/Weekly Missions Strip */}
              <section
                aria-label="مأموریت‌های روزانه و هفتگی"
                className="rounded-2xl border border-slate-800 bg-slate-900/60"
              >
                <button
                  type="button"
                  onClick={() => setMissionsExpanded((prev) => !prev)}
                  aria-expanded={missionsExpanded}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-2.5 text-right transition-colors hover:bg-slate-900/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 rounded-2xl"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-xs font-bold text-slate-100 md:text-sm">
                      مأموریت‌های روزانه و هفتگی
                    </span>
                    <span className="shrink-0 text-[11px] font-medium text-slate-400 tabular-nums">
                      {`${formatFaNumber(completedMissionCount)}/${formatFaNumber(missions.length)}`}
                    </span>
                  </div>
                  {missionsExpanded ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  )}
                </button>

                {missionsExpanded && (
                  <div className="border-t border-slate-800/80 px-3 py-3">
                    <div className="flex gap-2.5 overflow-x-auto pb-1">
                      {missions.map((mission) => {
                        const rawProgress = state.missionProgressById?.[mission.id] ?? 0;
                        const progress = Math.max(
                          0,
                          Math.min(mission.target, Math.floor(rawProgress)),
                        );
                        const isComplete = progress >= mission.target;
                        const missionPct =
                          mission.target > 0
                            ? Math.round((progress / mission.target) * 100)
                            : 0;

                        return (
                          <div
                            key={mission.id}
                            className={`flex w-52 shrink-0 flex-col justify-between gap-2 rounded-xl border p-3 ${
                              isComplete
                                ? 'border-emerald-500/40 bg-emerald-950/25'
                                : 'border-slate-800 bg-slate-950/75'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-slate-400">
                                {mission.cadence === 'daily' ? 'روزانه' : 'هفتگی'}
                              </span>
                              <span
                                className={`shrink-0 whitespace-nowrap rounded-lg px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                                  isComplete
                                    ? 'bg-emerald-500/20 text-emerald-200'
                                    : 'bg-amber-500/15 text-amber-200'
                                }`}
                              >
                                {isComplete
                                  ? '✓ تکمیل'
                                  : `+${formatFaNumber(mission.xpReward)} XP`}
                              </span>
                            </div>

                            <p className="line-clamp-2 text-xs font-semibold leading-snug text-slate-100">
                              {mission.titleFa}
                            </p>

                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                                <span>پیشرفت</span>
                                <span>
                                  {`${formatFaNumber(progress)}/${formatFaNumber(mission.target)}`}
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                                <div
                                  className={`h-full rounded-full ${
                                    isComplete ? 'bg-emerald-400' : 'bg-amber-400'
                                  }`}
                                  style={{ width: `${missionPct}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* 10-Tier Free vs Premium Side-by-Side Reward List */}
              <section aria-label="جوایز ۱۰ سطح بتل‌پس" className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5 px-1 text-xs font-bold">
                  <div className="text-emerald-300">مسیر رایگان</div>
                  <div className="text-amber-300">مسیر ویژه</div>
                </div>

                <div className="space-y-2.5">
                  {tiers.map((tierSpec) => {
                    const isTierUnlocked = levelSummary.currentTier >= tierSpec.tier;
                    const isFreeClaimed = claimedFreeSet.has(tierSpec.tier);
                    const isPremiumClaimed = claimedPremiumSet.has(tierSpec.tier);
                    const canClaimFree = isTierUnlocked && !isFreeClaimed;
                    const canClaimPremium =
                      isTierUnlocked && state.isPremiumPassUnlocked && !isPremiumClaimed;

                    return (
                      <article
                        key={tierSpec.tier}
                        className={`rounded-2xl border p-3 transition-colors ${
                          isTierUnlocked
                            ? 'border-slate-700/90 bg-slate-900/80'
                            : 'border-slate-800/80 bg-slate-950/60'
                        }`}
                      >
                        <div className="mb-2.5 flex items-center justify-between gap-2 text-xs">
                          <span
                            className={`font-extrabold tabular-nums ${
                              isTierUnlocked ? 'text-amber-200' : 'text-slate-400'
                            }`}
                          >
                            {`سطح ${formatFaNumber(tierSpec.tier)}`}
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {`${formatFaNumber(tierSpec.requiredXp)} XP`}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          {/* Free Track Cell */}
                          <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold text-emerald-400/90">
                                مسیر رایگان
                              </div>
                              <div className="mt-0.5 line-clamp-2 text-xs font-semibold text-slate-100">
                                {tierSpec.freeReward.titleFa}
                              </div>
                            </div>

                            {isFreeClaimed ? (
                              <div className="flex min-h-[40px] items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 whitespace-nowrap">
                                ✓ دریافت شد
                              </div>
                            ) : canClaimFree ? (
                              <button
                                type="button"
                                onClick={() => onClaimReward(tierSpec.tier, 'free')}
                                className="min-h-[40px] w-full whitespace-nowrap rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition-colors hover:bg-emerald-400 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
                              >
                                دریافت
                              </button>
                            ) : (
                              <div className="flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>قفل</span>
                              </div>
                            )}
                          </div>

                          {/* Premium Track Cell */}
                          <div
                            className={`flex flex-col justify-between gap-2.5 rounded-xl border p-2.5 ${
                              state.isPremiumPassUnlocked
                                ? 'border-amber-500/30 bg-amber-950/15'
                                : 'border-slate-800/90 bg-slate-950/60'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold text-amber-300/90">
                                مسیر ویژه
                              </div>
                              <div className="mt-0.5 line-clamp-2 text-xs font-semibold text-slate-100">
                                {tierSpec.premiumReward.titleFa}
                              </div>
                            </div>

                            {isPremiumClaimed ? (
                              <div className="flex min-h-[40px] items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 whitespace-nowrap">
                                ✓ دریافت شد
                              </div>
                            ) : canClaimPremium ? (
                              <button
                                type="button"
                                onClick={() => onClaimReward(tierSpec.tier, 'premium')}
                                className="min-h-[40px] w-full whitespace-nowrap rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition-colors hover:bg-amber-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                              >
                                دریافت
                              </button>
                            ) : (
                              <div className="flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {isTierUnlocked && !state.isPremiumPassUnlocked
                                    ? 'مسیر ویژه'
                                    : 'قفل'}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Subscription Status Banner / CTA */}
              <section
                aria-label="وضعیت اشتراک معمار ارشد"
                className={`rounded-2xl border p-4 md:p-5 ${
                  state.isMasterArchitectSubscribed
                    ? 'border-emerald-500/45 bg-emerald-950/25'
                    : 'border-amber-400/40 bg-slate-900/80'
                }`}
              >
                {state.isMasterArchitectSubscribed ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-extrabold text-emerald-200 md:text-base">
                        ✓ اشتراک معمار ارشد فعال است
                      </div>
                      <p className="text-xs text-slate-300">
                        {formattedExpiryFa
                          ? `اعتبار اشتراک تا ${formattedExpiryFa}`
                          : 'تمام مزایای رفاهی ماهانه برای سیاره شما فعال هستند.'}
                      </p>
                    </div>
                    <span className="inline-flex min-h-[36px] shrink-0 items-center whitespace-nowrap rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-bold text-emerald-200">
                      عضویت فعال
                    </span>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    <div className="space-y-1">
                      <h3 className="text-sm font-extrabold text-amber-100 md:text-base">
                        👑 اشتراک ماهانه معمار ارشد
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-300">
                        مجموعه‌ای از امکانات رفاهی و تزئینی برای مدیریت روان‌تر سیاره، بدون هیچ‌گونه برتری رزمی یا Pay-to-Win.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onActivateSubscription}
                      className="min-h-[48px] w-full whitespace-nowrap rounded-xl bg-amber-400 px-5 py-3 text-xs font-black text-slate-950 shadow-lg shadow-amber-500/15 transition-colors hover:bg-amber-300 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 md:text-sm"
                    >
                      فعال‌سازی اشتراک معمار ارشد (ماهانه)
                    </button>
                  </div>
                )}
              </section>

              {/* Fair-Play Convenience Perks Card */}
              <section
                aria-label="مزایای اشتراک معمار ارشد"
                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 md:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <h3 className="text-sm font-bold text-slate-100">
                    ۴ مزیت ماهانه رفاهی و تزئینی
                  </h3>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                    <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>۱۰۰٪ منصفانه · بدون Pay-to-Win</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {SUBSCRIPTION_PERKS.map((perk) => {
                    const PerkIcon = perk.Icon;
                    return (
                      <div
                        key={perk.id}
                        className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/75 p-3.5"
                      >
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-500/10 text-amber-200"
                          aria-hidden="true"
                        >
                          <PerkIcon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <h4 className="text-xs font-bold text-slate-100 md:text-sm">
                            {perk.titleFa}
                          </h4>
                          <p className="text-xs leading-relaxed text-slate-400">
                            {perk.summaryFa}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p className="border-t border-slate-800/80 pt-3 text-[11px] leading-relaxed text-slate-400">
                  تعهد بازی منصفانه: این اشتراک صرفاً برای راحتی مدیریت و زیبایی بصری طراحی شده و هیچ‌گونه افزایش قدرت حمله، دفاع یا برتری رقابتی در نبردها ایجاد نمی‌کند.
                </p>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SeasonPassAndSubModal;
