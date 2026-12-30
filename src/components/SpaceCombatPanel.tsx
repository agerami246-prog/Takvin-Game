import React, { useMemo, useState } from 'react';
import {
  Crosshair,
  Flame,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import { calculateFleetStats, type FleetState } from '../utils/fleetEngine';
import type { SpaceshipState } from '../utils/spaceshipEngine';
import type { AlienFaction } from '../utils/diplomacyEngine';
import {
  SPACE_COMBAT_CONFIG,
  estimateBattleWinChance,
  getDefenseUpgradeCost,
  type CombatTactic,
  type PlanetaryDefenseState,
  type SpaceBattleReport,
} from '../utils/spaceCombatEngine';

export interface SpaceCombatPanelProps {
  fleets: FleetState[];
  ships: SpaceshipState[];
  factions: AlienFaction[];
  defense: PlanetaryDefenseState;
  resources: { materials: number; energy: number; gold: number };
  battleLogs: SpaceBattleReport[];
  onLaunchBattle: (
    fleetId: string,
    factionId: string,
    tactic: CombatTactic,
  ) => void;
  onUpgradeDefense: () => void;
  onRechargeShield: () => void;
}

const TACTIC_OPTIONS: ReadonlyArray<{
  id: CombatTactic;
  labelFa: string;
  descFa: string;
}> = [
  {
    id: 'balanced',
    labelFa: 'متعادل',
    descFa: 'تعادل میان قدرت آتش و حفظ بدنه ناوگان',
  },
  {
    id: 'aggressive',
    labelFa: 'تهاجمی',
    descFa: '+۱۸٪ قدرت آتش و شانس پیروزی، آسیب‌پذیری بیشتر',
  },
  {
    id: 'defensive',
    labelFa: 'دفاعی',
    descFa: '۲۸٪ کاهش خسارت بدنه، تمرکز بر بقای سفینه‌ها',
  },
];

export const SpaceCombatPanel: React.FC<SpaceCombatPanelProps> = ({
  fleets,
  ships,
  factions,
  defense,
  resources,
  battleLogs,
  onLaunchBattle,
  onUpgradeDefense,
  onRechargeShield,
}) => {
  const readyFleets = useMemo(
    () =>
      (Array.isArray(fleets) ? fleets : []).filter(
        (fleet) =>
          fleet &&
          Array.isArray(fleet.shipIds) &&
          fleet.shipIds.length > 0 &&
          (fleet.status === 'docked' || fleet.status === 'on_mission'),
      ),
    [fleets],
  );

  const hostileFactions = useMemo(
    () =>
      (Array.isArray(factions) ? factions : []).filter(
        (faction) =>
          faction &&
          (faction.atWar ||
            faction.stance === 'war' ||
            faction.stance === 'hostile'),
      ),
    [factions],
  );

  const [selectedFleetId, setSelectedFleetId] = useState<string>(
    () => readyFleets[0]?.id ?? '',
  );
  const [selectedFactionId, setSelectedFactionId] = useState<string>(
    () => hostileFactions[0]?.id ?? '',
  );
  const [selectedTactic, setSelectedTactic] =
    useState<CombatTactic>('balanced');

  const activeFleet = useMemo(
    () =>
      readyFleets.find((f) => f.id === selectedFleetId) ??
      readyFleets[0] ??
      null,
    [readyFleets, selectedFleetId],
  );

  const activeFaction = useMemo(
    () =>
      hostileFactions.find((f) => f.id === selectedFactionId) ??
      hostileFactions[0] ??
      null,
    [hostileFactions, selectedFactionId],
  );

  const activeFleetStats = useMemo(
    () => (activeFleet ? calculateFleetStats(activeFleet, ships) : null),
    [activeFleet, ships],
  );

  const winChancePercent = useMemo(() => {
    if (!activeFleet || !activeFaction) return 0;
    const prob = estimateBattleWinChance(
      activeFleet,
      ships,
      activeFaction,
      selectedTactic,
    );
    return Math.round(prob * 100);
  }, [activeFleet, activeFaction, ships, selectedTactic]);

  const upgradeCost = useMemo(() => getDefenseUpgradeCost(defense), [defense]);
  const isMaxShieldLevel =
    defense.shieldLevel >= SPACE_COMBAT_CONFIG.maxShieldLevel;
  const canAffordUpgrade =
    !isMaxShieldLevel &&
    resources.materials >= upgradeCost.materials &&
    resources.energy >= upgradeCost.energy &&
    resources.gold >= upgradeCost.gold;

  const shieldMissingHp = Math.max(
    0,
    defense.maxShieldHp - defense.currentShieldHp,
  );
  const canRechargeShield = shieldMissingHp > 0 && resources.energy > 0;
  const shieldPercent =
    defense.maxShieldHp > 0
      ? Math.round(
          Math.min(
            100,
            Math.max(0, (defense.currentShieldHp / defense.maxShieldHp) * 100),
          ),
        )
      : 0;

  const canLaunchBattle = Boolean(activeFleet && activeFaction);

  const handleLaunch = () => {
    if (!activeFleet || !activeFaction) return;
    onLaunchBattle(activeFleet.id, activeFaction.id, selectedTactic);
  };

  return (
    <div
      dir="rtl"
      className="space-y-4 rounded-2xl border border-rose-500/30 bg-slate-950/90 p-4 text-slate-100 shadow-xl"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
            <Swords className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">
              فرماندهی نبرد فضایی و محاصره مداری
            </h3>
            <p className="text-xs text-slate-400">
              مدیریت سپر دفاعی سیاره، تاکتیک‌های ناوگان و عملیات تصرف پایگاه‌های بیگانه
            </p>
          </div>
        </div>
        <span className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-300">
          فاز ۸ · نبرد مداری
        </span>
      </div>

      {/* Section 1: Planetary Defense Card */}
      <div className="rounded-xl border border-cyan-500/25 bg-slate-900/80 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-cyan-400" />
            <h4 className="text-sm font-bold text-cyan-200">
              سپر دفاعی سیاره
            </h4>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 font-semibold text-cyan-300">
              Lv.{defense.shieldLevel}/{SPACE_COMBAT_CONFIG.maxShieldLevel}
            </span>
            <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-300">
              توپخانه مداری: {defense.orbitalTurrets.toLocaleString('fa-IR')}
            </span>
          </div>
        </div>

        {/* Shield HP Bar */}
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="text-slate-300">پایداری سپر انرژی</span>
            <span className="font-mono font-semibold text-cyan-300">
              {defense.currentShieldHp.toLocaleString('fa-IR')} /{' '}
              {defense.maxShieldHp.toLocaleString('fa-IR')} (%{shieldPercent})
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-l from-cyan-400 to-blue-500 transition-all duration-300"
              style={{ width: `${shieldPercent}%` }}
            />
          </div>
        </div>

        {/* Defense Actions */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {!isMaxShieldLevel ? (
            <div className="text-[11px] text-slate-400">
              هزینه ارتقا: {upgradeCost.materials.toLocaleString('fa-IR')} مصالح ·{' '}
              {upgradeCost.energy.toLocaleString('fa-IR')} انرژی ·{' '}
              {upgradeCost.gold.toLocaleString('fa-IR')} طلا
            </div>
          ) : (
            <div className="text-[11px] font-semibold text-emerald-400">
              سپر دفاعی در حداکثر سطح قرار دارد
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRechargeShield}
              disabled={!canRechargeShield}
              className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Zap className="h-3.5 w-3.5" />
              شارژ سپر
            </button>
            <button
              type="button"
              onClick={onUpgradeDefense}
              disabled={!canAffordUpgrade}
              className="flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/20 px-3 py-1.5 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/30 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              ارتقای سپر مداری
            </button>
          </div>
        </div>
      </div>

      {/* Section 2: Launch Orbital Battle / Siege */}
      <div className="rounded-xl border border-rose-500/25 bg-slate-900/80 p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crosshair className="h-4 w-4 text-rose-400" />
            <h4 className="text-sm font-bold text-rose-200">
              اعزام به نبرد مداری / محاصره
            </h4>
          </div>
          {canLaunchBattle && (
            <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-xs font-semibold text-rose-300">
              شانس پیروزی تخمینی: %{winChancePercent.toLocaleString('fa-IR')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Fleet Selector */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              انتخاب ناوگان عملیاتی
            </label>
            {readyFleets.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-xs text-amber-300">
                هیچ ناوگان آماده‌ای (دارای حداقل ۱ سفینه) در مدار حضور ندارد.
              </div>
            ) : (
              <select
                value={activeFleet?.id ?? ''}
                onChange={(e) => setSelectedFleetId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 focus:border-rose-500 focus:outline-none"
              >
                {readyFleets.map((fleet) => {
                  const st = calculateFleetStats(fleet, ships);
                  return (
                    <option key={fleet.id} value={fleet.id}>
                      {fleet.name} ({st.shipCount.toLocaleString('fa-IR')} سفینه · قدرت{' '}
                      {st.totalCombatPower.toLocaleString('fa-IR')})
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          {/* Hostile Faction Selector */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              انتخاب جناح هدف (متخاصم / در جنگ)
            </label>
            {hostileFactions.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-xs text-slate-400">
                در حال حاضر هیچ جناح بیگانه‌ای در وضعیت جنگ یا خصومت قرار ندارد. از پنل دیپلماسی وضعیت روابط را بررسی کنید.
              </div>
            ) : (
              <select
                value={activeFaction?.id ?? ''}
                onChange={(e) => setSelectedFactionId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 focus:border-rose-500 focus:outline-none"
              >
                {hostileFactions.map((fac) => (
                  <option key={fac.id} value={fac.id}>
                    {fac.nameFa} (قدرت نظامی:{' '}
                    {fac.militaryPower.toLocaleString('fa-IR')} · سطح فناوری{' '}
                    {fac.techTier.toLocaleString('fa-IR')})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Tactic Selector */}
        <div>
          <span className="mb-1.5 block text-xs font-medium text-slate-300">
            تاکتیک نبرد مداری
          </span>
          <div className="grid grid-cols-3 gap-2">
            {TACTIC_OPTIONS.map((opt) => {
              const isSelected = selectedTactic === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedTactic(opt.id)}
                  className={`flex flex-col items-start rounded-lg border p-2 text-right transition ${
                    isSelected
                      ? 'border-rose-500 bg-rose-500/20 text-white'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span className="text-xs font-bold">{opt.labelFa}</span>
                  <span className="mt-0.5 text-[10px] text-slate-400">
                    {opt.descFa}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Combat Telemetry & Launch Button */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="text-xs text-slate-300">
            {activeFleetStats && activeFaction ? (
              <span>
                قدرت ناوگان شما:{' '}
                <strong className="text-emerald-400">
                  {activeFleetStats.totalCombatPower.toLocaleString('fa-IR')}
                </strong>{' '}
                در برابر قدرت{' '}
                <strong className="text-rose-400">
                  {activeFaction.militaryPower.toLocaleString('fa-IR')}
                </strong>
              </span>
            ) : (
              <span className="text-slate-500">
                برای مشاهده شانس پیروزی، ناوگان و جناح هدف را انتخاب کنید.
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleLaunch}
            disabled={!canLaunchBattle}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-rose-600 to-amber-600 px-4 py-2 text-xs font-bold text-white shadow-lg transition hover:from-rose-500 hover:to-amber-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Flame className="h-4 w-4" />
            آغاز نبرد فضایی
          </button>
        </div>
      </div>

      {/* Section 3: Recent Battle Logs */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h4 className="text-sm font-bold text-slate-200">
              گزارش نبردهای اخیر
            </h4>
          </div>
          <span className="text-xs text-slate-400">
            {battleLogs.length.toLocaleString('fa-IR')} گزارش
          </span>
        </div>

        {battleLogs.length === 0 ? (
          <div className="rounded-lg border border-slate-800/80 bg-slate-950/50 p-3 text-center text-xs text-slate-400">
            هنوز هیچ درگیری مداری ثبت نشده است.
          </div>
        ) : (
          <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
            {battleLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-lg border border-slate-800 bg-slate-950/80 p-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                        log.victory
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {log.victory ? 'پیروزی' : 'شکست تاکتیکی'}
                    </span>
                    <span className="font-bold text-slate-200">
                      {log.enemyFactionNameFa}
                    </span>
                    {log.colonyCaptured && (
                      <span className="flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        <ShieldAlert className="h-3 w-3" />
                        تصرف کلونی
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    خسارت دشمن: -{log.enemyPowerLost.toLocaleString('fa-IR')} قدرت
                  </span>
                </div>

                <p className="mt-1.5 text-slate-300">{log.summaryFa}</p>

                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="rounded bg-amber-500/10 px-2 py-0.5 text-amber-300">
                    +{log.loot.gold.toLocaleString('fa-IR')} طلا
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                    +{log.loot.materials.toLocaleString('fa-IR')} مصالح
                  </span>
                  <span className="rounded bg-cyan-500/10 px-2 py-0.5 text-cyan-300">
                    +{log.loot.energy.toLocaleString('fa-IR')} انرژی
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SpaceCombatPanel;
