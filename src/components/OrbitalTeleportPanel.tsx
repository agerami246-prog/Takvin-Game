import React, { useMemo } from 'react';
import {
  ArrowUpCircle,
  CheckCircle2,
  Crosshair,
  Orbit,
  Rocket,
  Shield,
  Sparkles,
  Swords,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  type AppLanguage,
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
} from '../utils/i18nEngine';
import {
  ORBITAL_TELEPORT_CONFIG,
  type OrbitalTeleportState,
  type WarTheaterId,
  evaluateOrbitalCommandSummary,
  getDimensionalGateUpgradeCost,
} from '../utils/orbitalTeleportEngine';

export interface OrbitalTeleportPanelProps {
  orbitalState: OrbitalTeleportState;
  forces: { orbitalPower: number; groundPower: number };
  resources: { materials: number; energy: number; gold: number };
  language?: AppLanguage;
  onUpgradeGate: () => void;
  onChargeGate: () => void;
  onTeleportTroops: (batch: number) => void;
  onLaunchAssault: (theaterId: WarTheaterId) => void;
}

const DEFAULT_TELEPORT_BATCH = 50;

export const OrbitalTeleportPanel: React.FC<OrbitalTeleportPanelProps> = ({
  orbitalState,
  forces,
  resources,
  language = 'fa',
  onUpgradeGate,
  onChargeGate,
  onTeleportTroops,
  onLaunchAssault,
}) => {
  const dir = getLanguageDirection(language);
  const safeMaterials = Number.isFinite(resources?.materials)
    ? Math.max(0, Math.floor(resources.materials))
    : 0;
  const safeEnergy = Number.isFinite(resources?.energy)
    ? Math.max(0, Math.floor(resources.energy))
    : 0;
  const safeGold = Number.isFinite(resources?.gold)
    ? Math.max(0, Math.floor(resources.gold))
    : 0;
  const safeOrbitalPower = Number.isFinite(forces?.orbitalPower)
    ? Math.max(0, Math.round(forces.orbitalPower))
    : 0;
  const safeGroundPower = Number.isFinite(forces?.groundPower)
    ? Math.max(0, Math.round(forces.groundPower))
    : 0;

  const summary = useMemo(
    () => evaluateOrbitalCommandSummary(orbitalState),
    [orbitalState],
  );
  const upgradeCost = useMemo(
    () => getDimensionalGateUpgradeCost(orbitalState.gateLevel),
    [orbitalState.gateLevel],
  );

  const isMaxGateLevel =
    orbitalState.gateLevel >= ORBITAL_TELEPORT_CONFIG.maxGateLevel;
  const canAffordUpgrade =
    !isMaxGateLevel &&
    safeMaterials >= upgradeCost.materials &&
    safeEnergy >= upgradeCost.energy &&
    safeGold >= upgradeCost.gold;

  const warpPercent = Math.min(
    100,
    Math.max(0, Math.round(orbitalState.warpChargePercent || 0)),
  );
  const canChargeGate =
    warpPercent < 100 && safeEnergy >= ORBITAL_TELEPORT_CONFIG.chargeEnergyCost;
  const canTeleportTroops =
    warpPercent >= ORBITAL_TELEPORT_CONFIG.teleportWarpCostPercent &&
    safeEnergy >= ORBITAL_TELEPORT_CONFIG.teleportEnergyCost;

  const rankLabel = pickLocalizedText(summary.rankFa, summary.rankEn, language);

  return (
    <div
      dir={dir}
      className="space-y-4 rounded-2xl border border-indigo-500/30 bg-slate-950/90 p-4 text-slate-100 shadow-xl"
    >
      {/* Dimensional Gate Command Header */}
      <div className="rounded-xl border border-indigo-500/25 bg-slate-900/85 p-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
              <Orbit className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white sm:text-base">
                {pickLocalizedText(
                  'دروازه بُعدی و نبرد ترکیبی مداری-زمینی',
                  'Dimensional Gate & Combined Orbital-Ground Warfare',
                  language,
                )}
              </h3>
              <p className="text-xs text-slate-400">
                {pickLocalizedText('رتبه فرماندهی:', 'Command Rank:', language)}{' '}
                <span className="font-semibold text-indigo-300">{rankLabel}</span>
                {' · '}
                {pickLocalizedText('هم‌افزایی:', 'Synergy:', language)}{' '}
                <span className="font-semibold text-cyan-300">
                  +{formatLocalizedNumber(summary.synergyBonusPercent, language)}%
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-1 font-semibold text-indigo-200">
              {pickLocalizedText('سطح دروازه', 'Gate Lv.', language)}{' '}
              {formatLocalizedNumber(orbitalState.gateLevel, language)}/
              {formatLocalizedNumber(ORBITAL_TELEPORT_CONFIG.maxGateLevel, language)}
            </span>
            <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-200">
              {pickLocalizedText('جبهه‌های تصرف‌شده:', 'Controlled:', language)}{' '}
              {formatLocalizedNumber(summary.controlledTheaters, language)} /{' '}
              {formatLocalizedNumber(summary.totalTheaters, language)}
            </span>
          </div>
        </div>

        {/* Warp Charge Bar */}
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="text-slate-300">
              {pickLocalizedText('شارژ پرش فضایی (Warp)', 'Dimensional Warp Charge', language)}
            </span>
            <span className="font-mono font-semibold text-cyan-300">
              {formatLocalizedNumber(warpPercent, language)}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${warpPercent}%` }}
            />
          </div>
        </div>

        {/* Metrics Row */}
        <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Users className="h-3.5 w-3.5 text-amber-400" />
              <span>{pickLocalizedText('ذخیره تلپورت', 'Teleport Reserve', language)}</span>
            </div>
            <div className="mt-0.5 font-bold text-amber-200">
              {formatLocalizedNumber(orbitalState.teleportedTroopsCount, language)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Rocket className="h-3.5 w-3.5 text-cyan-400" />
              <span>{pickLocalizedText('قدرت مداری', 'Orbital Power', language)}</span>
            </div>
            <div className="mt-0.5 font-bold text-cyan-200">
              {formatLocalizedNumber(safeOrbitalPower, language)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Swords className="h-3.5 w-3.5 text-rose-400" />
              <span>{pickLocalizedText('قدرت زمینی', 'Ground Power', language)}</span>
            </div>
            <div className="mt-0.5 font-bold text-rose-200">
              {formatLocalizedNumber(safeGroundPower, language)}
            </div>
          </div>
        </div>

        {/* Upgrade Gate Action */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
          {!isMaxGateLevel ? (
            <div className="text-[11px] text-slate-400">
              {pickLocalizedText('هزینه ارتقا:', 'Upgrade Cost:', language)}{' '}
              {formatLocalizedNumber(upgradeCost.materials, language)}{' '}
              {pickLocalizedText('مصالح', 'Mat', language)} ·{' '}
              {formatLocalizedNumber(upgradeCost.energy, language)}{' '}
              {pickLocalizedText('انرژی', 'Eng', language)} ·{' '}
              {formatLocalizedNumber(upgradeCost.gold, language)}{' '}
              {pickLocalizedText('طلا', 'Gold', language)}
            </div>
          ) : (
            <div className="text-[11px] font-semibold text-emerald-400">
              {pickLocalizedText(
                'دروازه بُعدی در حداکثر سطح قرار دارد',
                'Dimensional Gate is at maximum level',
                language,
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onUpgradeGate}
            disabled={!canAffordUpgrade}
            className="flex items-center gap-1.5 rounded-lg border border-indigo-400/40 bg-indigo-500/20 px-3 py-1.5 text-xs font-semibold text-indigo-100 transition hover:bg-indigo-500/35 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowUpCircle className="h-3.5 w-3.5" />
            <span>{pickLocalizedText('ارتقای دروازه', 'Upgrade Gate', language)}</span>
          </button>
        </div>
      </div>

      {/* Instant Warp & Reinforcement Controls */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={onChargeGate}
          disabled={!canChargeGate}
          className="flex items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-2.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Zap className="h-4 w-4 text-cyan-300" />
          <span>
            {pickLocalizedText(
              'شارژ دروازه (+۳۵٪ / ۴۰ انرژی)',
              'Charge Gate (+35% / 40 Energy)',
              language,
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onTeleportTroops(DEFAULT_TELEPORT_BATCH)}
          disabled={!canTeleportTroops}
          className="flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Sparkles className="h-4 w-4 text-amber-300" />
          <span>
            {pickLocalizedText(
              'تلهپورت آنی +۵۰ نیرو (۳۰ انرژی)',
              'Instant Teleport +50 Troops (30 Energy)',
              language,
            )}
          </span>
        </button>
      </div>

      {/* Combined Space & Ground War Theaters */}
      <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crosshair className="h-4 w-4 text-rose-400" />
            <h4 className="text-sm font-bold text-slate-100">
              {pickLocalizedText(
                'جبهه‌های نبرد ترکیبی فضا و زمین',
                'Combined Space & Ground War Theaters',
                language,
              )}
            </h4>
          </div>
          <span className="text-[11px] text-slate-400">
            {pickLocalizedText(
              'پیروزی مداری = +۱۵٪ پشتیبانی بمباران',
              'Orbital Win = +15% Bombardment Support',
              language,
            )}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {orbitalState.theaters.map((theater) => {
            const hasWarp = warpPercent >= theater.warpChargeCost;
            const canLaunch = !theater.controlled && hasWarp;
            const theaterName = pickLocalizedText(
              theater.nameFa,
              theater.nameEn,
              language,
            );

            return (
              <div
                key={theater.id}
                className={`flex flex-col justify-between rounded-xl border p-3 ${
                  theater.controlled
                    ? 'border-emerald-500/35 bg-emerald-950/20'
                    : 'border-slate-800 bg-slate-950/80'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      {theaterName}
                    </span>
                    {theater.controlled ? (
                      <span className="flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        {pickLocalizedText('تحت کنترل', 'Controlled', language)}
                      </span>
                    ) : (
                      <span className="rounded bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                        {pickLocalizedText('هزینه پرش:', 'Warp:', language)}{' '}
                        {formatLocalizedNumber(theater.warpChargeCost, language)}%
                      </span>
                    )}
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                    <div className="flex items-center gap-1 rounded bg-slate-900 px-2 py-1 text-cyan-300">
                      <Shield className="h-3 w-3 shrink-0" />
                      <span>
                        {pickLocalizedText('دفاع فضا:', 'Space Def:', language)}{' '}
                        {formatLocalizedNumber(theater.orbitalDefense, language)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 rounded bg-slate-900 px-2 py-1 text-rose-300">
                      <Swords className="h-3 w-3 shrink-0" />
                      <span>
                        {pickLocalizedText('دفاع زمین:', 'Ground Def:', language)}{' '}
                        {formatLocalizedNumber(theater.groundDefense, language)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                    <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-300">
                      +{formatLocalizedNumber(theater.rewardGold, language)}{' '}
                      {pickLocalizedText('طلا', 'Gold', language)}
                    </span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
                      +{formatLocalizedNumber(theater.rewardMaterials, language)}{' '}
                      {pickLocalizedText('مصالح', 'Mat', language)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onLaunchAssault(theater.id)}
                  disabled={!canLaunch}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-l from-rose-600 to-indigo-600 px-3 py-1.5 text-xs font-bold text-white transition hover:from-rose-500 hover:to-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  <span>
                    {pickLocalizedText(
                      'آغاز نبرد ترکیبی',
                      'Launch Combined Assault',
                      language,
                    )}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Combined Operations Log */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-200 sm:text-sm">
            {pickLocalizedText(
              'گزارش عملیات‌های ترکیبی اخیر',
              'Recent Combined Operations Log',
              language,
            )}
          </h4>
          <span className="text-[11px] text-slate-400">
            {formatLocalizedNumber(orbitalState.recentOps.length, language)}
          </span>
        </div>

        {orbitalState.recentOps.length === 0 ? (
          <div className="rounded-lg border border-slate-800/80 bg-slate-950/50 p-3 text-center text-xs text-slate-400">
            {pickLocalizedText(
              'هنوز عملیات ترکیبی ثبت نشده است.',
              'No combined operations recorded yet.',
              language,
            )}
          </div>
        ) : (
          <div className="max-h-48 space-y-1.5 overflow-y-auto">
            {orbitalState.recentOps.map((op) => {
              const name = pickLocalizedText(
                op.theaterNameFa,
                op.theaterNameEn,
                language,
              );
              return (
                <div
                  key={op.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-slate-100">{name}</span>
                    <span className="text-[10px] text-slate-400">
                      ({pickLocalizedText('سال', 'Yr', language)}{' '}
                      {formatLocalizedNumber(op.year, language)})
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        op.orbitalVictory
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {pickLocalizedText('فضا', 'Space', language)}{' '}
                      {op.orbitalVictory ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <XCircle className="h-3 w-3" />
                      )}
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        op.groundVictory
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {pickLocalizedText('زمین', 'Ground', language)}{' '}
                      {op.groundVictory ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <XCircle className="h-3 w-3" />
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-300">
                      +{formatLocalizedNumber(op.rewardGold, language)}{' '}
                      {pickLocalizedText('طلا', 'Gold', language)}
                    </span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
                      +{formatLocalizedNumber(op.rewardMaterials, language)}{' '}
                      {pickLocalizedText('مصالح', 'Mat', language)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default OrbitalTeleportPanel;
