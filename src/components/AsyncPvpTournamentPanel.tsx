import React, { useMemo } from 'react';
import {
  Award,
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  Gift,
  History,
  Medal,
  RefreshCw,
  Rocket,
  Shield,
  ShieldPlus,
  Swords,
  Ticket,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  ASYNC_PVP_CONFIG,
  evaluatePvpSeasonSummary,
  type AsyncPvpTournamentState,
  type PvpBattleMode,
  type PvpLeagueTier,
} from '../utils/asyncPvpTournamentEngine';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  normalizeLanguage,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';

export interface AsyncPvpTournamentPanelProps {
  pvpState: AsyncPvpTournamentState;
  playerForces: { attackPower: number; fleetPower: number };
  resources: { materials: number; energy: number; gold: number };
  language?: AppLanguage;
  onChallengeRival: (rivalId: string, mode: PvpBattleMode) => void;
  onFortifyDefense: () => void;
  onRefreshRivals: () => void;
  onClaimSeasonReward: () => void;
}

const TIER_BADGE_CLASS: Record<PvpLeagueTier, string> = {
  bronze: 'border-amber-600/40 bg-amber-950/50 text-amber-300',
  silver: 'border-slate-300/40 bg-slate-800/70 text-slate-200',
  gold: 'border-yellow-400/50 bg-yellow-950/45 text-yellow-300',
  astral_master: 'border-violet-400/55 bg-violet-950/55 text-violet-200',
};

export const AsyncPvpTournamentPanel: React.FC<AsyncPvpTournamentPanelProps> = ({
  pvpState,
  playerForces,
  resources,
  language = 'fa',
  onChallengeRival,
  onFortifyDefense,
  onRefreshRivals,
  onClaimSeasonReward,
}) => {
  const activeLanguage = normalizeLanguage(language);
  const direction = getLanguageDirection(activeLanguage);

  const summary = useMemo(
    () => evaluatePvpSeasonSummary(pvpState),
    [pvpState],
  );

  const safeMaterials = Number.isFinite(resources?.materials)
    ? Math.max(0, resources.materials)
    : 0;
  const safeEnergy = Number.isFinite(resources?.energy)
    ? Math.max(0, resources.energy)
    : 0;
  const safeGold = Number.isFinite(resources?.gold)
    ? Math.max(0, resources.gold)
    : 0;
  const safeAttack = Number.isFinite(playerForces?.attackPower)
    ? Math.max(0, playerForces.attackPower)
    : 0;
  const safeFleet = Number.isFinite(playerForces?.fleetPower)
    ? Math.max(0, playerForces.fleetPower)
    : 0;

  const canFortify =
    pvpState.defenseFormationBonusPercent <
      ASYNC_PVP_CONFIG.maxDefenseBonusPercent &&
    safeMaterials >= ASYNC_PVP_CONFIG.fortifyCostMaterials &&
    safeEnergy >= ASYNC_PVP_CONFIG.fortifyCostEnergy;

  const canRefresh = safeGold >= ASYNC_PVP_CONFIG.refreshRivalsCostGold;
  const hasTickets = pvpState.dailyTickets > 0;

  const fmt = (value: number) => formatLocalizedNumber(value, activeLanguage);
  const txt = (fa: string, en: string) =>
    pickLocalizedText(fa, en, activeLanguage);

  return (
    <div
      dir={direction}
      className="space-y-4 text-slate-100 select-none"
    >
      {/* Season & League Header */}
      <section className="rounded-2xl border border-amber-400/25 bg-gradient-to-br from-slate-900/95 via-[#0d1428]/95 to-indigo-950/75 p-4 shadow-lg">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-white">
                  {txt(
                    `تورنمنت ناهمزمان · فصل ${fmt(pvpState.seasonNumber)}`,
                    `Async PvP Tournament · Season ${fmt(pvpState.seasonNumber)}`,
                  )}
                </h3>
                <span
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${TIER_BADGE_CLASS[summary.tier]}`}
                >
                  <Crown className="h-3 w-3" />
                  {txt(summary.tierNameFa, summary.tierNameEn)}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                {txt(
                  `پاداش فصل فعلی: ${fmt(summary.seasonRewardGold)} طلا و ${fmt(summary.seasonRewardEnergy)} انرژی`,
                  `Current Season Reward: ${fmt(summary.seasonRewardGold)} Gold & ${fmt(summary.seasonRewardEnergy)} Energy`,
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClaimSeasonReward}
            disabled={!summary.canClaimSeasonReward}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
              summary.canClaimSeasonReward
                ? 'cursor-pointer bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow-md hover:brightness-110'
                : 'cursor-not-allowed border border-slate-700/70 bg-slate-800/60 text-slate-400'
            }`}
          >
            <Gift className="h-4 w-4" />
            {pvpState.seasonRewardClaimedFor >= pvpState.seasonNumber
              ? txt('پاداش فصل دریافت شد', 'Season Reward Claimed')
              : txt('دریافت پاداش فصل', 'Claim Season Reward')}
          </button>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div className="rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Award className="h-3.5 w-3.5 text-amber-300" />
              <span>{txt('امتیاز', 'Rating')}</span>
            </div>
            <div className="mt-0.5 text-sm font-extrabold text-amber-300">
              {fmt(pvpState.playerRating)}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Medal className="h-3.5 w-3.5 text-cyan-300" />
              <span>{txt('رتبه جهانی', 'Global Rank')}</span>
            </div>
            <div className="mt-0.5 text-sm font-extrabold text-cyan-200">
              #{fmt(summary.playerGlobalRank)}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Swords className="h-3.5 w-3.5 text-emerald-300" />
              <span>{txt('برد / باخت', 'W / L')}</span>
            </div>
            <div className="mt-0.5 text-sm font-extrabold text-emerald-300">
              {fmt(pvpState.seasonWins)} / {fmt(pvpState.seasonLosses)}{' '}
              <span className="text-[11px] font-normal text-slate-400">
                ({fmt(summary.winRatePercent)}%)
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Flame className="h-3.5 w-3.5 text-orange-300" />
              <span>{txt('نوار پیروزی', 'Win Streak')}</span>
            </div>
            <div className="mt-0.5 text-sm font-extrabold text-orange-300">
              {fmt(pvpState.winStreak)}
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Ticket className="h-3.5 w-3.5 text-violet-300" />
              <span>{txt('بلیط نبرد', 'Tickets')}</span>
            </div>
            <div className="mt-0.5 text-sm font-extrabold text-violet-200">
              {fmt(pvpState.dailyTickets)} / {fmt(pvpState.maxDailyTickets)}
            </div>
          </div>
        </div>
      </section>

      {/* Defense Snapshot & Matchmaking Bar */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-700/70 bg-slate-900/85 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-sky-400/25 bg-sky-950/40 px-3 py-2">
            <Shield className="h-4 w-4 text-sky-300" />
            <div className="text-xs">
              <span className="text-slate-300">
                {txt('آرایش دفاعی ناهمزمان:', 'Async Defense Bonus:')}
              </span>{' '}
              <span className="font-bold text-sky-200">
                +{fmt(pvpState.defenseFormationBonusPercent)}%
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1">
              <Swords className="h-3.5 w-3.5 text-rose-300" />
              {txt('قدرت تهاجم:', 'Attack:')} <strong className="text-white">{fmt(safeAttack)}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <Rocket className="h-3.5 w-3.5 text-cyan-300" />
              {txt('قدرت ناوگان:', 'Fleet:')} <strong className="text-white">{fmt(safeFleet)}</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onFortifyDefense}
            disabled={!canFortify}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
              canFortify
                ? 'cursor-pointer border-sky-400/45 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30'
                : 'cursor-not-allowed border-slate-700/70 bg-slate-800/50 text-slate-500'
            }`}
          >
            <ShieldPlus className="h-3.5 w-3.5" />
            {txt(
              'تقویت دفاع (۵۰ مصالح، ۴۰ انرژی)',
              'Fortify Defense (50 Mat, 40 Energy)',
            )}
          </button>

          <button
            type="button"
            onClick={onRefreshRivals}
            disabled={!canRefresh}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
              canRefresh
                ? 'cursor-pointer border-amber-400/45 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25'
                : 'cursor-not-allowed border-slate-700/70 bg-slate-800/50 text-slate-500'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {txt('حریفان جدید (۲۰ طلا)', 'Refresh Rivals (20 Gold)')}
          </button>
        </div>
      </section>

      {/* Async PvP Rivals Grid */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-amber-200">
            <Swords className="h-4 w-4 text-amber-300" />
            {txt('حریفان ناهمزمان این فصل', 'Active Season Rivals')}
          </h4>
          {!hasTickets && (
            <span className="text-[11px] font-medium text-rose-300">
              {txt('بلیط نبرد تمام شده است', 'Out of daily battle tickets')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {pvpState.rivals.map((rival) => {
            const disabled = rival.defeatedThisSeason || !hasTickets;
            return (
              <article
                key={rival.id}
                className={`rounded-2xl border p-3.5 transition-all ${
                  rival.defeatedThisSeason
                    ? 'border-emerald-500/30 bg-emerald-950/20 opacity-80'
                    : 'border-slate-700/70 bg-slate-900/90 hover:border-amber-400/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                        [{rival.architectTag}]
                      </span>
                      <h5 className="text-sm font-bold text-white">
                        {txt(rival.architectNameFa, rival.architectNameEn)}
                      </h5>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {txt(
                        `سیاره: ${rival.planetNameFa}`,
                        `Planet: ${rival.planetNameEn}`,
                      )}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                      {fmt(rival.rating)}
                    </span>
                    {rival.defeatedThisSeason && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        {txt('شکست‌خورده', 'Defeated')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center justify-between rounded-lg border border-white/5 bg-slate-950/60 px-2.5 py-1.5">
                    <span className="flex items-center gap-1 text-slate-400">
                      <Shield className="h-3.5 w-3.5 text-sky-300" />
                      {txt('دفاع سیاره', 'Planet Def')}
                    </span>
                    <strong className="text-sky-200">
                      {fmt(rival.planetDefensePower)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-white/5 bg-slate-950/60 px-2.5 py-1.5">
                    <span className="flex items-center gap-1 text-slate-400">
                      <Rocket className="h-3.5 w-3.5 text-violet-300" />
                      {txt('قدرت ناوگان', 'Fleet Power')}
                    </span>
                    <strong className="text-violet-200">
                      {fmt(rival.fleetPower)}
                    </strong>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChallengeRival(rival.id, 'planet_siege')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition-all ${
                      disabled
                        ? 'cursor-not-allowed bg-slate-800/70 text-slate-500'
                        : 'cursor-pointer bg-rose-600/85 text-white hover:bg-rose-500'
                    }`}
                  >
                    <Swords className="h-3.5 w-3.5" />
                    {txt('محاصره سیاره', 'Planet Siege')}
                  </button>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChallengeRival(rival.id, 'fleet_clash')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition-all ${
                      disabled
                        ? 'cursor-not-allowed bg-slate-800/70 text-slate-500'
                        : 'cursor-pointer bg-indigo-600/85 text-white hover:bg-indigo-500'
                    }`}
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    {txt('نبرد ناوگان', 'Fleet Clash')}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Global Leaderboard & Recent Matches */}
      <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {/* Global Leaderboard */}
        <div className="rounded-2xl border border-slate-700/70 bg-slate-900/85 p-3.5">
          <h4 className="mb-2.5 flex items-center gap-1.5 text-xs sm:text-sm font-bold text-cyan-200">
            <Crown className="h-4 w-4 text-amber-300" />
            {txt('جدول رده‌بندی جهانی', 'Global Leaderboard')}
          </h4>

          <div className="space-y-1.5">
            {pvpState.leaderboard.map((entry, idx) => (
              <div
                key={entry.id}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                  entry.isPlayer
                    ? 'border-amber-400/55 bg-amber-500/15 text-amber-100'
                    : 'border-white/5 bg-slate-950/55 text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 text-center font-mono font-bold text-slate-400">
                    #{fmt(idx + 1)}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                    {entry.architectTag}
                  </span>
                  <span className="truncate font-semibold">
                    {txt(entry.displayNameFa, entry.displayNameEn)}
                  </span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[11px] text-slate-400">
                    {fmt(entry.wins)}/{fmt(entry.losses)}
                  </span>
                  <span className="font-extrabold text-amber-300">
                    {fmt(entry.rating)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Matches */}
        <div className="rounded-2xl border border-slate-700/70 bg-slate-900/85 p-3.5">
          <h4 className="mb-2.5 flex items-center gap-1.5 text-xs sm:text-sm font-bold text-violet-200">
            <History className="h-4 w-4 text-violet-300" />
            {txt('تاریخچه نبردهای اخیر', 'Recent Matches')}
          </h4>

          {pvpState.recentMatches.length === 0 ? (
            <div className="flex h-32 items-center justify-center rounded-xl border border-dashed border-slate-700/70 bg-slate-950/40 text-xs text-slate-400">
              {txt(
                'هنوز نبردی در این فصل ثبت نشده است.',
                'No tournament matches recorded yet.',
              )}
            </div>
          ) : (
            <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
              {pvpState.recentMatches.map((match) => (
                <div
                  key={match.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/5 bg-slate-950/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          match.victory
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {match.victory
                          ? txt('پیروزی', 'Win')
                          : txt('شکست', 'Loss')}
                      </span>
                      <span className="truncate font-semibold text-white">
                        {txt(match.opponentNameFa, match.opponentNameEn)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {match.mode === 'planet_siege'
                        ? txt('محاصره سیاره', 'Planet Siege')
                        : txt('نبرد ناوگان', 'Fleet Clash')}{' '}
                      ·{' '}
                      {txt(
                        `فصل ${fmt(match.seasonNumber)} · سال ${fmt(match.year)}`,
                        `S${fmt(match.seasonNumber)} · Y${fmt(match.year)}`,
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-end shrink-0 text-[11px]">
                    <span
                      className={`font-bold ${
                        match.ratingDelta >= 0
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }`}
                    >
                      {match.ratingDelta >= 0 ? '+' : ''}
                      {fmt(match.ratingDelta)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Coins className="h-3 w-3" />+{fmt(match.rewardGold)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Footer Info */}
      <div className="flex items-center justify-between rounded-xl border border-white/5 bg-slate-950/40 px-3 py-2 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1">
          <Zap className="h-3.5 w-3.5 text-amber-300" />
          {txt(
            'فصل‌های تورنمنت هر ۶ سال کیهانی به‌صورت خودکار تازه‌سازی می‌شوند.',
            'Tournament seasons roll over automatically every 6 cosmic years.',
          )}
        </span>
      </div>
    </div>
  );
};
