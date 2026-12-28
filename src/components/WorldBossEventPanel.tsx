import React from 'react';
import {
  Award,
  Clock,
  Coins,
  Flame,
  ScrollText,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import {
  AppLanguage,
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
} from '../utils/i18nEngine';
import {
  OVERDRIVE_NOVA_CHARGE_COST,
  OVERDRIVE_NOVA_ENERGY_COST,
  OVERDRIVE_NOVA_GOLD_COST,
  SERVER_RALLY_ENERGY_COST,
  SERVER_RALLY_GOLD_COST,
  STANDARD_BARRAGE_CHARGE_COST,
  STANDARD_BARRAGE_ENERGY_COST,
  WORLD_BOSS_MAX_RALLY_PERCENT,
  WorldBossEventState,
  WorldBossStrikeMode,
  evaluateWorldBossSummary,
} from '../utils/worldBossEventEngine';

export interface WorldBossEventPanelProps {
  bossState: WorldBossEventState;
  playerForces: { attackPower: number; fleetPower: number };
  resources: { energy: number; gold: number };
  language?: AppLanguage;
  onStrikeBoss: (mode: WorldBossStrikeMode) => void;
  onActivateRally: () => void;
  onClaimBounty: () => void;
}

export const WorldBossEventPanel: React.FC<WorldBossEventPanelProps> = ({
  bossState,
  playerForces,
  resources,
  language = 'fa',
  onStrikeBoss,
  onActivateRally,
  onClaimBounty,
}) => {
  const dir = getLanguageDirection(language);
  const summary = evaluateWorldBossSummary(bossState);

  const safeEnergy =
    typeof resources?.energy === 'number' && Number.isFinite(resources.energy)
      ? Math.max(0, Math.floor(resources.energy))
      : 0;
  const safeGold =
    typeof resources?.gold === 'number' && Number.isFinite(resources.gold)
      ? Math.max(0, Math.floor(resources.gold))
      : 0;
  const safeAttackPower =
    typeof playerForces?.attackPower === 'number' && Number.isFinite(playerForces.attackPower)
      ? Math.max(0, Math.round(playerForces.attackPower))
      : 0;
  const safeFleetPower =
    typeof playerForces?.fleetPower === 'number' && Number.isFinite(playerForces.fleetPower)
      ? Math.max(0, Math.round(playerForces.fleetPower))
      : 0;

  const bossActive = !bossState.bossDefeated && bossState.currentHp > 0 && bossState.turnsRemaining > 0;
  const canStandardBarrage =
    bossActive &&
    bossState.attackCharges >= STANDARD_BARRAGE_CHARGE_COST &&
    safeEnergy >= STANDARD_BARRAGE_ENERGY_COST;
  const canOverdriveNova =
    bossActive &&
    bossState.attackCharges >= OVERDRIVE_NOVA_CHARGE_COST &&
    safeEnergy >= OVERDRIVE_NOVA_ENERGY_COST &&
    safeGold >= OVERDRIVE_NOVA_GOLD_COST;
  const canActivateRally =
    !bossState.bossDefeated &&
    bossState.currentHp > 0 &&
    bossState.rallyBonusPercent < WORLD_BOSS_MAX_RALLY_PERCENT &&
    safeEnergy >= SERVER_RALLY_ENERGY_COST &&
    safeGold >= SERVER_RALLY_GOLD_COST;

  const bossName = pickLocalizedText(bossState.bossNameFa, bossState.bossNameEn, language);
  const bossTitle = pickLocalizedText(bossState.bossTitleFa, bossState.bossTitleEn, language);
  const tierName = pickLocalizedText(summary.tierNameFa, summary.tierNameEn, language);

  return (
    <div dir={dir} className="space-y-4 text-start text-slate-100">
      {/* Active World Boss Banner */}
      <section className="rounded-xl border border-rose-500/30 bg-slate-900/95 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/15 text-rose-300">
              <Skull className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-rose-300">
                <span className="font-mono font-semibold tabular-nums">
                  {pickLocalizedText(
                    `رویداد جهانی #${formatLocalizedNumber(bossState.eventNumber, language)}`,
                    `Global Event #${formatLocalizedNumber(bossState.eventNumber, language)}`,
                    language,
                  )}
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-slate-300">{bossTitle}</span>
              </div>
              <h2 className="mt-0.5 text-base font-bold text-slate-50">{bossName}</h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-semibold text-amber-300">
              <Award className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tierName}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 font-mono text-slate-300 tabular-nums">
              <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
              <span>
                {pickLocalizedText(
                  `باس‌های سرنگون‌شده: ${formatLocalizedNumber(bossState.bossesDefeatedTotal, language)}`,
                  `Bosses Slain: ${formatLocalizedNumber(bossState.bossesDefeatedTotal, language)}`,
                  language,
                )}
              </span>
            </span>
          </div>
        </div>

        {/* Shared Server HP Bar */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-300">
              {pickLocalizedText('جان مشترک باس سرور', 'Shared Server Boss HP', language)}
            </span>
            <span className="font-mono font-bold text-rose-300 tabular-nums">
              {formatLocalizedNumber(bossState.currentHp, language)} /{' '}
              {formatLocalizedNumber(bossState.maxHp, language)} (
              {formatLocalizedNumber(summary.hpRemainingPercent, language)}%)
            </span>
          </div>
          <div
            className="h-3 w-full overflow-hidden rounded-full border border-slate-800 bg-slate-950"
            role="progressbar"
            aria-valuenow={summary.hpRemainingPercent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                bossState.bossDefeated ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
              style={{ width: `${summary.hpRemainingPercent}%` }}
            />
          </div>
        </div>

        {/* Key Battle Telemetry */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
            <p className="flex items-center gap-1 text-[11px] text-slate-400">
              <Clock className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />
              <span>{pickLocalizedText('نوبت باقی‌مانده', 'Turns Remaining', language)}</span>
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-slate-100 tabular-nums">
              {formatLocalizedNumber(bossState.turnsRemaining, language)}
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
            <p className="flex items-center gap-1 text-[11px] text-slate-400">
              <Flame className="h-3.5 w-3.5 shrink-0 text-orange-400" aria-hidden="true" />
              <span>{pickLocalizedText('بسیج سرور', 'Server Rally', language)}</span>
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-orange-300 tabular-nums">
              +{formatLocalizedNumber(bossState.rallyBonusPercent, language)}%
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
            <p className="flex items-center gap-1 text-[11px] text-slate-400">
              <Zap className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
              <span>{pickLocalizedText('شارژ حمله', 'Attack Charges', language)}</span>
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-amber-300 tabular-nums">
              {formatLocalizedNumber(bossState.attackCharges, language)} /{' '}
              {formatLocalizedNumber(bossState.maxAttackCharges, language)}
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
            <p className="flex items-center gap-1 text-[11px] text-slate-400">
              <Shield className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
              <span>{pickLocalizedText('سهم مشارکت شما', 'Your Contribution', language)}</span>
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-emerald-300 tabular-nums">
              {formatLocalizedNumber(summary.playerContributionPercent, language)}%
              {summary.playerRank > 0 && (
                <span className="ms-1.5 text-xs text-slate-400">
                  (#{formatLocalizedNumber(summary.playerRank, language)})
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Bounty Row */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <span className="text-slate-400">
              {pickLocalizedText('غنیمت تخمینی:', 'Estimated Bounty:', language)}
            </span>
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-300 tabular-nums">
              <Coins className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              +{formatLocalizedNumber(summary.estimatedBountyGold, language)}{' '}
              {pickLocalizedText('طلا', 'Gold', language)}
            </span>
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-sky-300 tabular-nums">
              <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              +{formatLocalizedNumber(summary.estimatedBountyEnergy, language)}{' '}
              {pickLocalizedText('انرژی', 'Energy', language)}
            </span>
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-300 tabular-nums">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              +{formatLocalizedNumber(summary.estimatedBountyMaterials, language)}{' '}
              {pickLocalizedText('مصالح', 'Materials', language)}
            </span>
          </div>

          <button
            type="button"
            disabled={!summary.canClaimBounty}
            onClick={onClaimBounty}
            className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              summary.canClaimBounty
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'cursor-not-allowed border border-slate-800 bg-slate-800/60 text-slate-500'
            }`}
          >
            <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {bossState.bountyClaimed
                ? pickLocalizedText('غنیمت دریافت شد', 'Bounty Claimed', language)
                : pickLocalizedText('دریافت غنیمت جهانی', 'Claim Global Bounty', language)}
            </span>
          </button>
        </div>
      </section>

      {/* Cooperative Strike Controls */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <Swords className="h-4 w-4 text-rose-400" aria-hidden="true" />
            <span>{pickLocalizedText('فرماندهی حملات هماهنگ', 'Cooperative Strike Controls', language)}</span>
          </h3>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <span className="font-mono tabular-nums">
              {pickLocalizedText('قدرت حمله:', 'ATK:', language)}{' '}
              <strong className="text-slate-200">{formatLocalizedNumber(safeAttackPower, language)}</strong>
            </span>
            <span className="font-mono tabular-nums">
              {pickLocalizedText('قدرت ناوگان:', 'FLT:', language)}{' '}
              <strong className="text-slate-200">{formatLocalizedNumber(safeFleetPower, language)}</strong>
            </span>
            <span className="font-mono text-sky-300 tabular-nums">
              {formatLocalizedNumber(safeEnergy, language)} {pickLocalizedText('انرژی', 'Energy', language)}
            </span>
            <span className="font-mono text-amber-300 tabular-nums">
              {formatLocalizedNumber(safeGold, language)} {pickLocalizedText('طلا', 'Gold', language)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <button
            type="button"
            disabled={!canStandardBarrage}
            onClick={() => onStrikeBoss('standard_barrage')}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              canStandardBarrage
                ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                : 'cursor-not-allowed border border-slate-800 bg-slate-800/60 text-slate-500'
            }`}
          >
            <Swords className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {pickLocalizedText(
                'حمله هماهنگ (۱ شارژ، ۳۰ انرژی)',
                'Standard Barrage (1 Charge, 30 Energy)',
                language,
              )}
            </span>
          </button>

          <button
            type="button"
            disabled={!canOverdriveNova}
            onClick={() => onStrikeBoss('overdrive_nova')}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 ${
              canOverdriveNova
                ? 'bg-rose-600 text-white hover:bg-rose-500'
                : 'cursor-not-allowed border border-slate-800 bg-slate-800/60 text-slate-500'
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {pickLocalizedText(
                'ضربه ابرنواختر (۲ شارژ، ۷۵ انرژی، ۴۰ طلا)',
                'Overdrive Nova (2 Charges, 75 Energy, 40 Gold)',
                language,
              )}
            </span>
          </button>

          <button
            type="button"
            disabled={!canActivateRally}
            onClick={onActivateRally}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              canActivateRally
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'cursor-not-allowed border border-slate-800 bg-slate-800/60 text-slate-500'
            }`}
          >
            <Flame className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {pickLocalizedText(
                'بسیج سرور (+۱۰٪ / ۳۰ انرژی، ۵۰ طلا)',
                'Server Rally (+10% / 30 Energy, 50 Gold)',
                language,
              )}
            </span>
          </button>
        </div>
      </section>

      {/* Server Contribution Leaderboard & Recent Raid Log */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Leaderboard */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <Users className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>
                {pickLocalizedText('جدول مشارکت معماران سرور', 'Server Contribution Leaderboard', language)}
              </span>
            </h3>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {formatLocalizedNumber(bossState.contributors.length, language)}
            </span>
          </div>

          {bossState.contributors.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">
              {pickLocalizedText(
                'هنوز آسیبی در این رویداد ثبت نشده است.',
                'No damage recorded in this event yet.',
                language,
              )}
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {bossState.contributors.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between gap-3 rounded-md px-2 py-2 text-xs ${
                    entry.isPlayer ? 'bg-emerald-500/10 ring-1 ring-emerald-500/30' : ''
                  }`}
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
                        {pickLocalizedText(entry.displayNameFa, entry.displayNameEn, language)}
                        {entry.isPlayer && (
                          <span className="ms-1.5 text-[11px] font-medium text-emerald-400">
                            ({pickLocalizedText('شما', 'You', language)})
                          </span>
                        )}
                      </p>
                      <p className="font-mono text-[11px] text-slate-400">{entry.architectTag}</p>
                    </div>
                  </div>

                  <span className="shrink-0 font-mono font-bold text-rose-300 tabular-nums">
                    {formatLocalizedNumber(entry.damageDealt, language)}{' '}
                    <span className="text-[11px] font-normal text-slate-400">
                      {pickLocalizedText('آسیب', 'DMG', language)}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Raid Log */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <ScrollText className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>{pickLocalizedText('گزارش حملات اخیر', 'Recent Raid Log', language)}</span>
            </h3>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {formatLocalizedNumber(bossState.recentLogs.length, language)}
            </span>
          </div>

          {bossState.recentLogs.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">
              {pickLocalizedText(
                'هنوز گزارشی در این رویداد ثبت نشده است.',
                'No raid activity logged yet.',
                language,
              )}
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {bossState.recentLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-100">
                      {pickLocalizedText(log.titleFa, log.titleEn, language)}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {pickLocalizedText(
                        `سال ${formatLocalizedNumber(log.year, language)}`,
                        `Year ${formatLocalizedNumber(log.year, language)}`,
                        language,
                      )}
                    </p>
                  </div>

                  {log.damage > 0 && (
                    <span className="shrink-0 font-mono font-bold text-rose-300 tabular-nums">
                      -{formatLocalizedNumber(log.damage, language)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default WorldBossEventPanel;
