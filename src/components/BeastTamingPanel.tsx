import React from 'react';
import {
  ArrowUpCircle,
  Coins,
  Crown,
  Egg,
  Flame,
  Hammer,
  Heart,
  Home,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Wheat,
  Zap,
} from 'lucide-react';
import {
  BEAST_SPECIES,
  MAX_BEAST_LEVEL,
  MAX_SANCTUARY_LEVEL,
  NURTURE_ENERGY_COST,
  NURTURE_FOOD_COST,
  evaluateBeastTamingSummary,
  getSanctuaryUpgradeCost,
  type BeastDeploymentRole,
  type BeastGrowthStage,
  type BeastSpeciesId,
  type BeastTamingState,
} from '../utils/beastTamingEngine';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';

export interface BeastTamingPanelProps {
  taming: BeastTamingState;
  resources: { food: number; materials: number; energy: number; gold: number };
  language?: AppLanguage;
  onUpgradeSanctuary: () => void;
  onHuntEgg: (speciesId: BeastSpeciesId) => void;
  onNurtureBeast: (beastId: string) => void;
  onAssignRole: (beastId: string, role: BeastDeploymentRole) => void;
}

function getStageLabel(stage: BeastGrowthStage, language: AppLanguage): string {
  switch (stage) {
    case 'egg':
      return pickLocalizedText('تخم', 'Egg', language);
    case 'hatchling':
      return pickLocalizedText('جوجه', 'Hatchling', language);
    case 'juvenile':
      return pickLocalizedText('نوجوان', 'Juvenile', language);
    case 'colossal':
      return pickLocalizedText('غولپیکر', 'Colossal', language);
  }
}

function getStageBadgeClass(stage: BeastGrowthStage): string {
  switch (stage) {
    case 'egg':
      return 'border-slate-600/60 bg-slate-800/80 text-slate-200';
    case 'hatchling':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
    case 'juvenile':
      return 'border-sky-500/40 bg-sky-500/15 text-sky-200';
    case 'colossal':
      return 'border-amber-400/50 bg-amber-500/20 text-amber-200';
  }
}

export const BeastTamingPanel: React.FC<BeastTamingPanelProps> = ({
  taming,
  resources,
  language = 'fa',
  onUpgradeSanctuary,
  onHuntEgg,
  onNurtureBeast,
  onAssignRole,
}) => {
  const dir = getLanguageDirection(language);
  const summary = evaluateBeastTamingSummary(taming);
  const isMaxSanctuary = taming.sanctuaryLevel >= MAX_SANCTUARY_LEVEL;
  const upgradeCost = getSanctuaryUpgradeCost(taming.sanctuaryLevel);
  const canUpgradeSanctuary =
    !isMaxSanctuary &&
    resources.materials >= upgradeCost.materials &&
    resources.gold >= upgradeCost.gold;
  const isSanctuaryFull = summary.totalBeasts >= summary.maxCapacity;

  return (
    <div dir={dir} className="space-y-4 text-slate-100">
      {/* Beast Sanctuary Overview Bar */}
      <section className="rounded-2xl border border-amber-500/25 bg-slate-900/85 p-3.5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {pickLocalizedText(
                  'پرورشگاه هیولاهای غول‌پیکر و اژدهایان',
                  'Colossal Beast Sanctuary & Taming',
                  language,
                )}
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-200">
                  {pickLocalizedText(summary.rankFa, summary.rankEn, language)}
                </span>
                <span className="text-slate-400">
                  {pickLocalizedText('سطح پرورشگاه', 'Sanctuary Lv.', language)}{' '}
                  <strong className="text-amber-300">
                    {formatLocalizedNumber(taming.sanctuaryLevel, language)} /{' '}
                    {formatLocalizedNumber(MAX_SANCTUARY_LEVEL, language)}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onUpgradeSanctuary}
            disabled={!canUpgradeSanctuary}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              canUpgradeSanctuary
                ? 'cursor-pointer border-amber-400/50 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                : 'cursor-not-allowed border-slate-700 bg-slate-800/70 text-slate-500'
            }`}
          >
            <ArrowUpCircle className="h-4 w-4" />
            {isMaxSanctuary ? (
              <span>{pickLocalizedText('حداکثر سطح', 'Max Level', language)}</span>
            ) : (
              <span className="flex items-center gap-2">
                <span>{pickLocalizedText('ارتقا پرورشگاه', 'Upgrade Sanctuary', language)}</span>
                <span className="inline-flex items-center gap-0.5 text-[11px] opacity-90">
                  <Hammer className="h-3 w-3" />
                  {formatLocalizedNumber(upgradeCost.materials, language)}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[11px] opacity-90">
                  <Coins className="h-3 w-3" />
                  {formatLocalizedNumber(upgradeCost.gold, language)}
                </span>
              </span>
            )}
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-950/65 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Home className="h-3.5 w-3.5 text-amber-400" />
              <span>{pickLocalizedText('ظرفیت پرورشگاه', 'Capacity', language)}</span>
            </div>
            <div className="mt-0.5 text-sm font-bold text-amber-200">
              {formatLocalizedNumber(summary.totalBeasts, language)} /{' '}
              {formatLocalizedNumber(summary.maxCapacity, language)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/65 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Shield className="h-3.5 w-3.5 text-sky-400" />
              <span>{pickLocalizedText('دفاع شهر', 'City Defense', language)}</span>
            </div>
            <div className="mt-0.5 text-sm font-bold text-sky-300">
              +{formatLocalizedNumber(summary.cityDefensePower, language)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/65 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Swords className="h-3.5 w-3.5 text-rose-400" />
              <span>{pickLocalizedText('قدرت پیشتاز ارتش', 'Army Vanguard', language)}</span>
            </div>
            <div className="mt-0.5 text-sm font-bold text-rose-300">
              +{formatLocalizedNumber(summary.armyVanguardPower, language)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/65 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Wheat className="h-3.5 w-3.5 text-emerald-400" />
              <span>{pickLocalizedText('نگهداری سالانه', 'Yearly Upkeep', language)}</span>
            </div>
            <div className="mt-0.5 text-sm font-bold text-emerald-300">
              {formatLocalizedNumber(summary.yearlyFoodUpkeep, language)}{' '}
              <span className="text-[11px] font-normal text-slate-400">
                {pickLocalizedText('غذا/سال', 'food/yr', language)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Boss Egg Hunting Grounds */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Egg className="h-4 w-4 text-amber-400" />
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-200">
              {pickLocalizedText('شکارگاه تخم باس‌های غول‌پیکر', 'Boss Egg Hunting Grounds', language)}
            </h4>
          </div>
          <span className="text-xs text-slate-400">
            {pickLocalizedText('تخم‌های شکارشده:', 'Eggs Hunted:', language)}{' '}
            <strong className="text-amber-300">
              {formatLocalizedNumber(taming.eggsHunted, language)}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {BEAST_SPECIES.map((spec) => {
            const enoughEnergy = resources.energy >= spec.huntEnergyCost;
            const enoughGold = resources.gold >= spec.huntGoldCost;
            const canHunt = !isSanctuaryFull && enoughEnergy && enoughGold;

            return (
              <div
                key={spec.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/65 p-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <Flame className="h-3.5 w-3.5 text-amber-400" />
                      <span>{pickLocalizedText(spec.nameFa, spec.nameEn, language)}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded bg-slate-800/90 px-1.5 py-0.5 text-[11px] text-emerald-300">
                      <Wheat className="h-3 w-3" />
                      {formatLocalizedNumber(spec.foodUpkeepPerYear, language)}/
                      {pickLocalizedText('سال', 'yr', language)}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-300">
                      <Swords className="h-3 w-3" />
                      {pickLocalizedText('نبرد پایه', 'Base Atk', language)}:{' '}
                      <strong>{formatLocalizedNumber(spec.baseCombatPower, language)}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-300">
                      <Shield className="h-3 w-3" />
                      {pickLocalizedText('دفاع پایه', 'Base Def', language)}:{' '}
                      <strong>{formatLocalizedNumber(spec.baseDefensePower, language)}</strong>
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 ${
                        enoughEnergy ? 'text-sky-300' : 'text-rose-400'
                      }`}
                    >
                      <Zap className="h-3 w-3" />
                      {pickLocalizedText('انرژی', 'Energy', language)}:{' '}
                      {formatLocalizedNumber(spec.huntEnergyCost, language)}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        enoughGold ? 'text-amber-300' : 'text-rose-400'
                      }`}
                    >
                      <Coins className="h-3 w-3" />
                      {pickLocalizedText('طلا', 'Gold', language)}:{' '}
                      {formatLocalizedNumber(spec.huntGoldCost, language)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onHuntEgg(spec.id)}
                  disabled={!canHunt}
                  className={`mt-3 w-full rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    canHunt
                      ? 'cursor-pointer border-amber-400/50 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                      : 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-500'
                  }`}
                >
                  {isSanctuaryFull
                    ? pickLocalizedText('ظرفیت پرورشگاه تکمیل', 'Sanctuary Full', language)
                    : pickLocalizedText('شکار تخم', 'Hunt Egg', language)}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Rearing & Deployment Roster */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-sky-400" />
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-200">
              {pickLocalizedText('فهرست پرورش و استقرار هیولاها', 'Rearing & Deployment Roster', language)}
            </h4>
          </div>
          <span className="text-xs text-slate-400">
            {formatLocalizedNumber(taming.beasts.length, language)} /{' '}
            {formatLocalizedNumber(summary.maxCapacity, language)}
          </span>
        </div>

        {taming.beasts.length === 0 ? (
          <p className="rounded-xl border border-slate-800/70 bg-slate-950/50 px-3 py-3 text-xs text-slate-500">
            {pickLocalizedText(
              'هنوز هیچ تخم باس یا هیولای غول‌پیکری در پرورشگاه ندارید. از بخش شکارگاه تخم یک اژدها یا لویاتان شکار کنید.',
              'No colossal beasts or eggs in your sanctuary yet. Hunt a boss egg above to begin rearing.',
              language,
            )}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {taming.beasts.map((beast) => {
              const isEgg = beast.stage === 'egg';
              const isMaxed =
                beast.stage === 'colossal' && beast.level >= MAX_BEAST_LEVEL;
              const canNurture =
                !isMaxed &&
                resources.food >= NURTURE_FOOD_COST &&
                resources.energy >= NURTURE_ENERGY_COST;

              const roles: {
                id: BeastDeploymentRole;
                labelFa: string;
                labelEn: string;
                disabled: boolean;
              }[] = [
                {
                  id: 'sanctuary',
                  labelFa: 'پرورشگاه',
                  labelEn: 'Sanctuary',
                  disabled: false,
                },
                {
                  id: 'city_guardian',
                  labelFa: 'نگهبان شهر',
                  labelEn: 'City Guardian',
                  disabled: isEgg,
                },
                {
                  id: 'army_vanguard',
                  labelFa: 'نیروی ارتش',
                  labelEn: 'Army Vanguard',
                  disabled: isEgg,
                },
              ];

              return (
                <div
                  key={beast.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-white">
                          {pickLocalizedText(beast.nameFa, beast.nameEn, language)}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span
                            className={`rounded-md border px-1.5 py-0.5 font-semibold ${getStageBadgeClass(
                              beast.stage,
                            )}`}
                          >
                            {getStageLabel(beast.stage, language)}
                          </span>
                          <span className="text-slate-400">
                            {pickLocalizedText('سطح', 'Lv.', language)}{' '}
                            <strong className="text-slate-200">
                              {formatLocalizedNumber(beast.level, language)}
                            </strong>
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-pink-300">
                            <Heart className="h-3 w-3" />
                            {formatLocalizedNumber(beast.bondPercent, language)}%
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-0.5 text-[11px]">
                        <span className="inline-flex items-center gap-1 text-rose-300">
                          <Swords className="h-3 w-3" />
                          {formatLocalizedNumber(beast.combatPower, language)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-sky-300">
                          <Shield className="h-3 w-3" />
                          {formatLocalizedNumber(beast.defensePower, language)}
                        </span>
                      </div>
                    </div>

                    {/* Growth Progress Bar */}
                    <div className="mt-2.5">
                      <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                        <span>{pickLocalizedText('پیشرفت رشد', 'Growth Progress', language)}</span>
                        <span className="text-slate-200">
                          {formatLocalizedNumber(beast.growthProgress, language)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all"
                          style={{ width: `${Math.max(0, Math.min(100, beast.growthProgress))}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 space-y-2">
                    <button
                      type="button"
                      onClick={() => onNurtureBeast(beast.id)}
                      disabled={!canNurture}
                      className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                        canNurture
                          ? 'cursor-pointer border-emerald-400/50 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                          : 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-500'
                      }`}
                    >
                      {isMaxed
                        ? pickLocalizedText('حداکثر تکامل (سطح ۱۰)', 'Max Colossal (Lv. 10)', language)
                        : pickLocalizedText(
                            'تغذیه و پرورش (۵۰ غذا، ۳۰ انرژی)',
                            'Nurture (50 Food, 30 Energy)',
                            language,
                          )}
                    </button>

                    <div className="grid grid-cols-3 gap-1.5">
                      {roles.map((roleOption) => {
                        const isActive = beast.role === roleOption.id;
                        return (
                          <button
                            key={roleOption.id}
                            type="button"
                            onClick={() => onAssignRole(beast.id, roleOption.id)}
                            disabled={roleOption.disabled}
                            className={`rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold transition ${
                              isActive
                                ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                                : roleOption.disabled
                                  ? 'cursor-not-allowed border-slate-800/80 bg-slate-900/60 text-slate-600'
                                  : 'cursor-pointer border-slate-700/80 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white'
                            }`}
                          >
                            {pickLocalizedText(roleOption.labelFa, roleOption.labelEn, language)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Taming Log */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-slate-400" />
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-200">
              {pickLocalizedText('گزارش اخیر رام‌کردن هیولاها', 'Recent Taming Log', language)}
            </h4>
          </div>
          <span className="text-[11px] text-slate-400">
            {formatLocalizedNumber(taming.recentLogs.length, language)}
          </span>
        </div>

        {taming.recentLogs.length === 0 ? (
          <p className="rounded-xl border border-slate-800/70 bg-slate-950/50 px-3 py-2.5 text-xs text-slate-500">
            {pickLocalizedText(
              'هنوز رویدادی در پرورشگاه هیولاها ثبت نشده است.',
              'No beast taming events recorded yet.',
              language,
            )}
          </p>
        ) : (
          <ul className="space-y-1.5">
            {taming.recentLogs.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/70 bg-slate-950/55 px-3 py-1.5 text-xs"
              >
                <span className="text-slate-200">
                  {pickLocalizedText(entry.titleFa, entry.titleEn, language)}
                </span>
                <span className="shrink-0 text-[11px] text-slate-400">
                  {pickLocalizedText('سال', 'Year', language)}{' '}
                  {formatLocalizedNumber(entry.year, language)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default BeastTamingPanel;
