import React, { useEffect, useMemo } from 'react';
import {
  AlertCircle,
  BookOpen,
  Building2,
  Check,
  Coins,
  Crown,
  DoorOpen,
  Droplets,
  Flame,
  Gem,
  Home,
  Landmark,
  PawPrint,
  Scale,
  Shield,
  Sparkles,
  Sprout,
  Swords,
  Users,
  Zap,
} from 'lucide-react';
import {
  TOWN_HALL_MAX_LEVEL,
  evaluateTownHallUpgrade,
  type TownHallRequirementItem,
  type TownHallSupportingBuildingKey,
  type TownHallUpgradeEvaluationInput,
} from '../utils/townHallUpgradeRequirementsEngine';
import { getNewlyUnlockedContentAtLevel } from '../utils/mainHouseProgressionEngine';
import { GAME_MACRO_GOAL_FA } from '../utils/playerGuidanceEngine';
import type { CivilizationCyclesSnapshot } from '../utils/civilizationCyclesEngine';
import { CivilizationCyclesPulseWidget } from './CivilizationCyclesPulseWidget';
import { ModalQuickHelpButton } from './GuidanceUiHelpers';
import { ResponsiveModalShell } from './ResponsiveModalShell';

export interface TownHallUpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpgrade: () => void;
  currentLevel: number;
  maxLevel?: number;
  resources: TownHallUpgradeEvaluationInput['resources'];
  buildingCounts: Partial<Record<TownHallSupportingBuildingKey, number>>;
  population?: number;
  domesticLivestockCount?: number;
  manaStones?: number;
  cityName?: string;
  feedbackMessageFa?: string | null;
  onEnterCouncilHall?: () => void;
  onEnterLawsHall?: () => void;
  onEnterHotel?: () => void;
  onEnterHunterGuild?: () => void;
  onEnterTownHallInterior?: () => void;
  civilizationCyclesSnapshot?: CivilizationCyclesSnapshot | null;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

function formatFaNumber(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return safe
    .toLocaleString('en-US')
    .replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit)
    .replace(/,/g, '٬');
}

function renderRequirementIcon(item: TownHallRequirementItem): React.ReactNode {
  if (item.kind === 'population') {
    return <Users className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
  if (item.kind === 'wildlife') {
    return <PawPrint className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
  if (item.kind === 'dungeon') {
    return <Gem className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
  if (item.kind === 'resource') {
    switch (item.key) {
      case 'gold':
        return <Coins className="w-4 h-4 shrink-0" aria-hidden="true" />;
      case 'energy':
        return <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />;
      case 'knowledge':
        return <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />;
      case 'water':
        return <Droplets className="w-4 h-4 shrink-0" aria-hidden="true" />;
      default:
        return <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />;
    }
  }
  switch (item.key) {
    case 'house':
      return <Home className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'water_mill':
      return <Droplets className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'farm':
      return <Sprout className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'barracks':
      return <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'lab':
      return <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />;
    default:
      return <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

function getRequirementCategoryFa(kind: TownHallRequirementItem['kind']): string {
  if (kind === 'resource') return 'منابع';
  if (kind === 'building') return 'ساختمان';
  if (kind === 'wildlife') return 'حیات‌وحش و دامداری';
  if (kind === 'dungeon') return 'غنایم دانجن';
  return 'جمعیت';
}

export const TownHallUpgradeModal: React.FC<TownHallUpgradeModalProps> = ({
  isOpen,
  onClose,
  onUpgrade,
  currentLevel,
  maxLevel = TOWN_HALL_MAX_LEVEL,
  resources,
  buildingCounts,
  population = 0,
  domesticLivestockCount,
  manaStones,
  cityName,
  feedbackMessageFa = null,
  onEnterCouncilHall,
  onEnterLawsHall,
  onEnterHotel,
  onEnterHunterGuild,
  onEnterTownHallInterior,
  civilizationCyclesSnapshot = null,
}) => {
  const evaluation = useMemo(
    () =>
      evaluateTownHallUpgrade({
        currentLevel,
        maxLevel,
        resources,
        buildingCounts,
        population,
        ...(domesticLivestockCount !== undefined ? { domesticLivestockCount } : {}),
        ...(manaStones !== undefined ? { manaStones } : {}),
      }),
    [currentLevel, maxLevel, resources, buildingCounts, population, domesticLivestockCount, manaStones],
  );

  const nextLevelUnlocks = useMemo(
    () =>
      evaluation.isMaxLevel
        ? null
        : getNewlyUnlockedContentAtLevel(evaluation.currentLevel, evaluation.nextLevel),
    [evaluation.isMaxLevel, evaluation.currentLevel, evaluation.nextLevel],
  );

  // Redundant Escape key dismiss guard (complements ResponsiveModalShell hardware back stack)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const titleFa = evaluation.isMaxLevel
    ? 'خانه اصلی در حداکثر سطح'
    : `ارتقای خانه اصلی — سطح ${formatFaNumber(evaluation.currentLevel)} ← ${formatFaNumber(evaluation.nextLevel)}`;

  const subtitleFa = cityName
    ? `${cityName} · سطح ${formatFaNumber(evaluation.currentLevel)} از ${formatFaNumber(evaluation.maxLevel)}`
    : `تالار مرکزی شهر · سطح ${formatFaNumber(evaluation.currentLevel)} از ${formatFaNumber(evaluation.maxLevel)}`;

  const footer = (
    <div className="space-y-2.5">
      {!evaluation.canUpgrade && evaluation.blockingHintFa ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-950/55 px-3 py-2 text-xs font-bold text-amber-200 leading-relaxed"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-300 mt-0.5" aria-hidden="true" />
          <span>{evaluation.blockingHintFa}</span>
        </div>
      ) : null}

      <button
        type="button"
        disabled={!evaluation.canUpgrade}
        onClick={() => {
          if (!evaluation.canUpgrade) return;
          onUpgrade();
        }}
        className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold transition-all ${
          evaluation.canUpgrade
            ? 'bg-gradient-to-l from-amber-400 via-yellow-400 to-amber-500 text-slate-950 shadow-[0_8px_24px_rgba(251,191,36,0.35)] hover:brightness-105 active:scale-[0.98] cursor-pointer'
            : evaluation.isMaxLevel
              ? 'border border-emerald-500/45 bg-emerald-950/60 text-emerald-300 cursor-not-allowed'
              : 'border border-white/10 bg-slate-800/90 text-slate-400 cursor-not-allowed'
        }`}
      >
        {evaluation.isMaxLevel ? (
          <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>
          {evaluation.isMaxLevel ? 'خانه اصلی در حداکثر سطح' : 'ارتقا به سطح بعدی'}
        </span>
      </button>
    </div>
  );

  return (
    <ResponsiveModalShell
      isOpen={isOpen}
      onClose={onClose}
      titleFa={titleFa}
      subtitleFa={subtitleFa}
      size="md"
      dir="rtl"
      zIndex={70}
      backStackId="town-hall-upgrade-modal"
      closeLabelFa="بستن پنجره ارتقای خانه اصلی"
      closeOnBackdropClick={true}
      headerIcon={
        <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/55 text-amber-300 flex items-center justify-center shadow-inner">
          <Crown className="w-5 h-5" aria-hidden="true" />
        </div>
      }
      headerExtra={<ModalQuickHelpButton helpKey="town_hall" />}
      footer={footer}
      bodyClassName="p-3.5 sm:p-5 space-y-4"
    >
      <div
        data-testid="town-hall-macro-goal"
        className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] sm:text-xs font-bold text-amber-100 leading-relaxed"
      >
        {GAME_MACRO_GOAL_FA}
      </div>

      {feedbackMessageFa ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-950/70 px-3.5 py-2.5 text-xs font-extrabold text-emerald-200"
        >
          <Check className="w-4 h-4 shrink-0 text-emerald-300" aria-hidden="true" />
          <span>{feedbackMessageFa}</span>
        </div>
      ) : null}

      {(onEnterTownHallInterior || onEnterCouncilHall || onEnterLawsHall || onEnterHotel || onEnterHunterGuild) ? (
        <section
          aria-label="ورود به تالارهای داخلی"
          className="rounded-2xl border border-sky-400/30 bg-slate-900/75 p-3 sm:p-3.5 space-y-2.5"
        >
          <div className="flex items-center gap-2">
            <DoorOpen className="w-4 h-4 shrink-0 text-sky-300" aria-hidden="true" />
            <h3 className="text-xs sm:text-sm font-extrabold text-sky-200">
              ورود به تالارهای داخلی
            </h3>
          </div>
          {onEnterTownHallInterior ? (
            <button
              type="button"
              onClick={onEnterTownHallInterior}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/20 hover:bg-amber-500/30 px-3 py-2 text-xs sm:text-sm font-extrabold text-amber-100 transition-colors cursor-pointer"
            >
              <DoorOpen className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span>🚪 ورود به داخل بنا (سه‌بعدی)</span>
            </button>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            {onEnterCouncilHall ? (
              <button
                type="button"
                onClick={onEnterCouncilHall}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-2 text-xs font-extrabold text-amber-100 transition-colors cursor-pointer"
              >
                <Landmark className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span>تالار شورا</span>
              </button>
            ) : null}
            {onEnterLawsHall ? (
              <button
                type="button"
                onClick={onEnterLawsHall}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-400/40 bg-purple-500/15 hover:bg-purple-500/25 px-3 py-2 text-xs font-extrabold text-purple-100 transition-colors cursor-pointer"
              >
                <Scale className="w-4 h-4 shrink-0 text-purple-300" aria-hidden="true" />
                <span>تالار قوانین</span>
              </button>
            ) : null}
            {onEnterHotel ? (
              <button
                type="button"
                onClick={onEnterHotel}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-orange-400/40 bg-orange-500/15 hover:bg-orange-500/25 px-3 py-2 text-xs font-extrabold text-orange-100 transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4 shrink-0 text-orange-300" aria-hidden="true" />
                <span>هتل و تالار شاهانه</span>
              </button>
            ) : null}
            {onEnterHunterGuild ? (
              <button
                type="button"
                onClick={onEnterHunterGuild}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-2 text-xs font-extrabold text-emerald-100 transition-colors cursor-pointer"
              >
                <Swords className="w-4 h-4 shrink-0 text-emerald-300" aria-hidden="true" />
                <span>انجمن شکارچیان</span>
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      {evaluation.isMaxLevel ? (
        <section className="rounded-2xl border border-emerald-400/40 bg-emerald-950/35 p-4 space-y-2 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 flex items-center justify-center">
            <Crown className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-emerald-200">
            شکوه کامل خانه اصلی
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            خانه اصلی شهر به حداکثر سطح ({formatFaNumber(evaluation.maxLevel)}) رسیده است و تمام
            مزایای فرماندهی، ظرفیت ساخت‌وساز و ضریب تولید شهر فعال هستند.
          </p>
        </section>
      ) : (
        <>
          {/* Next-Level Bonuses */}
          {evaluation.nextLevelBonusesFa.length > 0 ? (
            <section
              aria-label="مزایای سطح بعدی"
              className="rounded-2xl border border-amber-400/35 bg-gradient-to-b from-amber-500/12 to-slate-900/70 p-3.5 sm:p-4 space-y-2.5"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
                <h3 className="text-xs sm:text-sm font-extrabold text-amber-200">
                  مزایای سطح {formatFaNumber(evaluation.nextLevel)}
                </h3>
              </div>
              <ul className="space-y-1.5">
                {evaluation.nextLevelBonusesFa.map((bonusFa, idx) => (
                  <li
                    key={`bonus_${idx}`}
                    className="flex items-start gap-2 text-xs text-slate-100 leading-relaxed"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300"
                    />
                    <span>{bonusFa}</span>
                  </li>
                ))}
              </ul>
              {nextLevelUnlocks && nextLevelUnlocks.unlockedProfessions.length > 0 ? (
                <div className="pt-2 border-t border-amber-400/20 space-y-1.5">
                  <p className="text-[11px] font-extrabold text-sky-200">
                    شغل‌ها و ساختمان‌های جدید در سطح {formatFaNumber(evaluation.nextLevel)}:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {nextLevelUnlocks.unlockedProfessions.map((entry) => (
                      <span
                        key={entry.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/12 px-2 py-1 text-[11px] font-bold text-sky-100"
                      >
                        {entry.titleFa} · {entry.buildingTitleFa}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Requirements Checklist */}
          <section aria-label="پیش‌نیازهای ارتقا" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-100">
                پیش‌نیازهای ارتقا
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-extrabold tabular-nums ${
                  evaluation.canUpgrade
                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-700 bg-slate-900/90 text-slate-300'
                }`}
              >
                {formatFaNumber(evaluation.metCount)} از {formatFaNumber(evaluation.totalCount)}{' '}
                تکمیل
              </span>
            </div>

            <ul className="space-y-2">
              {evaluation.requirements.map((item) => {
                const isPartial = !item.met && item.current > 0;
                const badgeClass = item.met
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                  : isPartial
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    : 'border-rose-400/50 bg-rose-500/15 text-rose-200';
                const rowClass = item.met
                  ? 'border-emerald-500/30 bg-emerald-950/20'
                  : isPartial
                    ? 'border-amber-500/30 bg-amber-950/20'
                    : 'border-rose-500/30 bg-rose-950/20';

                return (
                  <li
                    key={item.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors ${rowClass}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                          item.met
                            ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                            : isPartial
                              ? 'border-amber-400/45 bg-amber-500/15 text-amber-300'
                              : 'border-rose-400/45 bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {renderRequirementIcon(item)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-extrabold text-slate-100 leading-snug">
                          {item.labelFa}
                        </p>
                        <p className="text-[10.5px] font-semibold text-slate-400">
                          {getRequirementCategoryFa(item.kind)}
                        </p>
                        {item.hintFa ? (
                          <p className="text-[10.5px] font-medium text-sky-300/90 mt-0.5 leading-snug">
                            {item.hintFa}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      {item.met ? (
                        <span
                          aria-label={`${item.labelFa} تکمیل شده`}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-extrabold ${badgeClass}`}
                        >
                          <span aria-hidden="true">✓</span>
                          <span dir="ltr">
                            {formatFaNumber(item.current)} / {formatFaNumber(item.required)}
                          </span>
                        </span>
                      ) : (
                        <span
                          dir="ltr"
                          aria-label={`${item.labelFa}: ${item.current} از ${item.required}`}
                          className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-extrabold ${badgeClass}`}
                        >
                          {formatFaNumber(item.current)} / {formatFaNumber(item.required)}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}

      {civilizationCyclesSnapshot && (
        <div className="pt-1">
          <CivilizationCyclesPulseWidget snapshot={civilizationCyclesSnapshot} compact />
        </div>
      )}
    </ResponsiveModalShell>
  );
};

export default TownHallUpgradeModal;
