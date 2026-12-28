import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  Orbit,
  ScrollText,
  Shield,
  Skull,
  Snowflake,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  AppLanguage,
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
} from '../utils/i18nEngine';
import {
  EnvironmentalTrapType,
  TOWER_MAX_FLOORS,
  TrialTowerState,
  evaluateTowerSummary,
  getWeeklyBossConfig,
} from '../utils/trialTowerEngine';

export interface TrialTowerPanelProps {
  tower: TrialTowerState;
  heroPower: number;
  currentWeek: number;
  seed: number;
  language?: AppLanguage;
  onChallengeFloor: () => void;
  onChallengeWeeklyBoss: () => void;
}

function renderTrapIcon(trap: EnvironmentalTrapType) {
  switch (trap) {
    case 'lava_vents':
      return <Flame className="h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />;
    case 'void_gravity':
      return <Orbit className="h-4 w-4 shrink-0 text-violet-400" aria-hidden="true" />;
    case 'frost_spikes':
      return <Snowflake className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />;
    case 'arc_lightning':
      return <Zap className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />;
    default:
      return <Shield className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />;
  }
}

export const TrialTowerPanel: React.FC<TrialTowerPanelProps> = ({
  tower,
  heroPower,
  currentWeek,
  seed,
  language = 'fa',
  onChallengeFloor,
  onChallengeWeeklyBoss,
}) => {
  const dir = getLanguageDirection(language);
  const summary = evaluateTowerSummary(tower, currentWeek, seed);
  const weeklyBoss = getWeeklyBossConfig(currentWeek);

  const safeHeroPower =
    typeof heroPower === 'number' && Number.isFinite(heroPower) ? Math.max(0, Math.round(heroPower)) : 0;
  const clearedFloors = Math.max(
    0,
    Math.min(
      TOWER_MAX_FLOORS,
      Number.isFinite(tower.highestFloorCleared) ? Math.floor(tower.highestFloorCleared) : 0,
    ),
  );
  const allFloorsCleared = clearedFloors >= TOWER_MAX_FLOORS;
  const nextFloor = summary.nextFloor;

  const effectiveFloorPower = Math.round(
    safeHeroPower * (1 - nextFloor.trapPenaltyPercent / 100),
  );
  const floorReady = effectiveFloorPower >= nextFloor.recommendedPower;
  const bossReady = safeHeroPower >= weeklyBoss.requiredPower;

  const rankTitle = pickLocalizedText(summary.rankTitleFa, summary.rankTitleEn, language);
  const trapLabel = pickLocalizedText(nextFloor.trapNameFa, nextFloor.trapNameEn, language);
  const bossName = pickLocalizedText(weeklyBoss.nameFa, weeklyBoss.nameEn, language);

  return (
    <div
      dir={dir}
      className="space-y-4 text-start text-slate-100"
    >
      {/* Tower Progress Header */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/95 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300">
              <Crown className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs text-slate-400">
                {pickLocalizedText('برج آزمون ۱۰۰ طبقه', '100-Floor Tower of Trials', language)}
              </p>
              <h2 className="text-base font-bold text-slate-50">{rankTitle}</h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
            <div>
              <span className="text-slate-400">
                {pickLocalizedText('قدرت قهرمان: ', 'Hero Power: ', language)}
              </span>
              <span className="font-mono font-semibold text-amber-300 tabular-nums">
                {formatLocalizedNumber(safeHeroPower, language)}
              </span>
            </div>
            <span aria-hidden="true" className="text-slate-700">
              ·
            </span>
            <div>
              <span className="text-slate-400">
                {pickLocalizedText('باس‌های هفتگی: ', 'Weekly Bosses: ', language)}
              </span>
              <span className="font-mono font-semibold text-slate-100 tabular-nums">
                {formatLocalizedNumber(tower.weeklyBossesDefeated, language)}
              </span>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-slate-400">
              {pickLocalizedText('پیشرفت طبقات فتح‌شده', 'Tower Ascent Progress', language)}
            </span>
            <span className="font-mono font-semibold text-slate-200 tabular-nums">
              {formatLocalizedNumber(clearedFloors, language)} /{' '}
              {formatLocalizedNumber(TOWER_MAX_FLOORS, language)} ({formatLocalizedNumber(summary.progressPercent, language)}%)
            </span>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-slate-800"
            role="progressbar"
            aria-valuenow={summary.progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-amber-400 transition-all duration-200"
              style={{ width: `${summary.progressPercent}%` }}
            />
          </div>
        </div>
      </section>

      {/* Primary Action Arena Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Next Floor Challenge Card */}
        <section className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-slate-400">
                  {pickLocalizedText('چالش طبقه بعدی', 'Next Floor Challenge', language)}
                </p>
                <h3 className="mt-0.5 text-base font-bold text-slate-50 tabular-nums">
                  {pickLocalizedText(
                    `طبقه ${formatLocalizedNumber(nextFloor.floor, language)}`,
                    `Floor ${formatLocalizedNumber(nextFloor.floor, language)}`,
                    language,
                  )}
                </h3>
              </div>

              {nextFloor.isBossFloor && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400">
                  <Skull className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{pickLocalizedText('طبقه باس', 'Boss Floor', language)}</span>
                </span>
              )}
            </div>

            {/* Environmental Trap Info */}
            <div className="flex items-center justify-between gap-2 border-t border-slate-800 pt-3 text-xs">
              <div className="flex items-center gap-2 text-slate-200">
                {renderTrapIcon(nextFloor.trap)}
                <span>{trapLabel}</span>
              </div>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  nextFloor.trapPenaltyPercent > 0 ? 'text-orange-300' : 'text-emerald-400'
                }`}
              >
                {nextFloor.trapPenaltyPercent > 0
                  ? pickLocalizedText(
                      `-${formatLocalizedNumber(nextFloor.trapPenaltyPercent, language)}٪ قدرت`,
                      `-${formatLocalizedNumber(nextFloor.trapPenaltyPercent, language)}% Power`,
                      language,
                    )
                  : pickLocalizedText('بدون جریمه', 'No Penalty', language)}
              </span>
            </div>

            {/* Power Comparison */}
            <div className="grid grid-cols-2 gap-3 border-t border-slate-800 pt-3 text-xs">
              <div>
                <p className="text-slate-400">
                  {pickLocalizedText('قدرت پیشنهادی', 'Recommended Power', language)}
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-slate-100 tabular-nums">
                  {formatLocalizedNumber(nextFloor.recommendedPower, language)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">
                  {pickLocalizedText('قدرت مؤثر شما', 'Effective Power', language)}
                </p>
                <p
                  className={`mt-0.5 flex items-center gap-1 font-mono text-sm font-bold tabular-nums ${
                    floorReady ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {floorReady ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{formatLocalizedNumber(effectiveFloorPower, language)}</span>
                </p>
              </div>
            </div>

            {/* Rewards */}
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-800 pt-3 text-xs text-slate-300">
              <span className="text-slate-400">
                {pickLocalizedText('پاداش پیروزی:', 'Victory Rewards:', language)}
              </span>
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-300 tabular-nums">
                <Coins className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                +{formatLocalizedNumber(nextFloor.rewardGold, language)}{' '}
                {pickLocalizedText('طلا', 'Gold', language)}
              </span>
              <span aria-hidden="true" className="text-slate-700">
                ·
              </span>
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-sky-300 tabular-nums">
                <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                +{formatLocalizedNumber(nextFloor.rewardEnergy, language)}{' '}
                {pickLocalizedText('انرژی', 'Energy', language)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={allFloorsCleared}
            onClick={onChallengeFloor}
            className={`mt-4 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              allFloorsCleared
                ? 'cursor-not-allowed border border-slate-800 bg-slate-800/60 text-slate-500'
                : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
            }`}
          >
            <Swords className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {allFloorsCleared
                ? pickLocalizedText('تمام ۱۰۰ طبقه فتح شد', 'All 100 Floors Cleared', language)
                : pickLocalizedText('ورود به طبقه بعدی', 'Challenge Next Floor', language)}
            </span>
          </button>
        </section>

        {/* Weekly Boss Arena Card */}
        <section className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-slate-400">
                  {pickLocalizedText(
                    `عرصه باس هفتگی · هفته ${formatLocalizedNumber(weeklyBoss.weekIndex, language)}`,
                    `Weekly Boss Arena · Week ${formatLocalizedNumber(weeklyBoss.weekIndex, language)}`,
                    language,
                  )}
                </p>
                <h3 className="mt-0.5 text-base font-bold text-slate-50">{bossName}</h3>
              </div>

              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold ${
                  summary.weeklyBossAvailable ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {summary.weeklyBossAvailable ? (
                  <>
                    <Swords className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{pickLocalizedText('آماده نبرد', 'Available', language)}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{pickLocalizedText('شکست‌خورده', 'Defeated', language)}</span>
                  </>
                )}
              </span>
            </div>

            {/* Boss Power Comparison */}
            <div className="grid grid-cols-2 gap-3 border-t border-slate-800 pt-3 text-xs">
              <div>
                <p className="text-slate-400">
                  {pickLocalizedText('قدرت مورد نیاز', 'Required Power', language)}
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-slate-100 tabular-nums">
                  {formatLocalizedNumber(weeklyBoss.requiredPower, language)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">
                  {pickLocalizedText('وضعیت نبرد', 'Combat Readiness', language)}
                </p>
                <p
                  className={`mt-0.5 flex items-center gap-1 text-sm font-semibold ${
                    bossReady ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {bossReady ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{pickLocalizedText('مناسب', 'Ready', language)}</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{pickLocalizedText('پرخطر', 'High Risk', language)}</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* Boss Rewards */}
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-800 pt-3 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-300 tabular-nums">
                <Coins className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                +{formatLocalizedNumber(weeklyBoss.rewardGold, language)}{' '}
                {pickLocalizedText('طلا', 'Gold', language)}
              </span>
              <span aria-hidden="true" className="text-slate-700">
                ·
              </span>
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-sky-300 tabular-nums">
                <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                +{formatLocalizedNumber(weeklyBoss.rewardEnergy, language)}{' '}
                {pickLocalizedText('انرژی', 'Energy', language)}
              </span>
              <span aria-hidden="true" className="text-slate-700">
                ·
              </span>
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-300 tabular-nums">
                <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                +{formatLocalizedNumber(weeklyBoss.scoreBonus, language)}{' '}
                {pickLocalizedText('امتیاز', 'Score', language)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={!summary.weeklyBossAvailable}
            onClick={onChallengeWeeklyBoss}
            className={`mt-4 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 ${
              summary.weeklyBossAvailable
                ? 'bg-rose-600 text-white hover:bg-rose-500'
                : 'cursor-not-allowed border border-slate-800 bg-slate-800/60 text-slate-500'
            }`}
          >
            <Skull className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {summary.weeklyBossAvailable
                ? pickLocalizedText('نبرد با باس هفتگی', 'Challenge Weekly Boss', language)
                : pickLocalizedText('باس این هفته شکست خورد', 'Weekly Boss Defeated', language)}
            </span>
          </button>
        </section>
      </div>

      {/* Hero Leaderboard & Recent Runs */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Leaderboard */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>{pickLocalizedText('جدول رده‌بندی قهرمانان', 'Hero Leaderboard', language)}</span>
            </h3>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {formatLocalizedNumber(tower.leaderboard.length, language)}
            </span>
          </div>

          {tower.leaderboard.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">
              {pickLocalizedText(
                'هنوز رکوردی ثبت نشده است.',
                'No leaderboard entries recorded yet.',
                language,
              )}
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {tower.leaderboard.map((entry, idx) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`w-6 shrink-0 font-mono font-bold tabular-nums ${
                        idx === 0
                          ? 'text-amber-400'
                          : idx === 1
                            ? 'text-slate-200'
                            : idx === 2
                              ? 'text-orange-300'
                              : 'text-slate-500'
                      }`}
                    >
                      #{formatLocalizedNumber(idx + 1, language)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-100">
                        {pickLocalizedText(entry.heroNameFa, entry.heroNameEn, language)}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {pickLocalizedText(
                          `طبقه ${formatLocalizedNumber(entry.highestFloor, language)}`,
                          `Floor ${formatLocalizedNumber(entry.highestFloor, language)}`,
                          language,
                        )}
                        {' · '}
                        {pickLocalizedText(
                          `${formatLocalizedNumber(entry.weeklyBossesSlain, language)} باس`,
                          `${formatLocalizedNumber(entry.weeklyBossesSlain, language)} Bosses`,
                          language,
                        )}
                      </p>
                    </div>
                  </div>

                  <span className="shrink-0 font-mono font-bold text-amber-300 tabular-nums">
                    {formatLocalizedNumber(entry.totalScore, language)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Runs */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <ScrollText className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>{pickLocalizedText('گزارش نبردهای اخیر', 'Recent Runs', language)}</span>
            </h3>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {pickLocalizedText(
                `${formatLocalizedNumber(tower.totalAttempts, language)} تلاش`,
                `${formatLocalizedNumber(tower.totalAttempts, language)} Attempts`,
                language,
              )}
            </span>
          </div>

          {tower.recentRuns.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">
              {pickLocalizedText(
                'هنوز نبردی در برج آزمون ثبت نشده است.',
                'No Trial Tower runs recorded yet.',
                language,
              )}
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {tower.recentRuns.map((run) => (
                <div
                  key={run.id}
                  className="flex items-center justify-between gap-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-100">
                      {pickLocalizedText(run.floorOrBossFa, run.floorOrBossEn, language)}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {pickLocalizedText(
                        `سال ${formatLocalizedNumber(run.year, language)}`,
                        `Year ${formatLocalizedNumber(run.year, language)}`,
                        language,
                      )}
                      {run.victory && (
                        <>
                          {' · '}+{formatLocalizedNumber(run.rewardGold, language)}{' '}
                          {pickLocalizedText('طلا', 'Gold', language)}
                          {' · '}+{formatLocalizedNumber(run.rewardEnergy, language)}{' '}
                          {pickLocalizedText('انرژی', 'Energy', language)}
                        </>
                      )}
                    </p>
                  </div>

                  <span
                    className={`inline-flex shrink-0 items-center gap-1 font-semibold ${
                      run.victory ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {run.victory ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{pickLocalizedText('پیروزی', 'Victory', language)}</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{pickLocalizedText('شکست', 'Defeat', language)}</span>
                      </>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default TrialTowerPanel;
