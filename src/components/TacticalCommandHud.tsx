/**
 * @file TacticalCommandHud.tsx
 * @description Roadmap 5 — Wave 3, Phase 14 (Global Phase 194/200):
 * Mobile-first RTL tactical command HUD with >= 44px touch targets,
 * dual army morale bars, gate HP bar, 4 military formations, live commander orders,
 * F–S hero abilities, siege weapon/beast strikes, camera presets, and tactical pause.
 */

import React from 'react';
import {
  TACTICAL_FORMATION_LIST,
  type TacticalFormationId,
} from '../utils/tacticalSiege/armyFormationEngine';
import type { CommanderOrderType } from '../utils/tacticalSiege/commanderOrderEngine';
import type { TacticalCameraPresetId } from '../utils/tacticalSiege/tacticalCameraRigEngine';
import type { TacticalHeroAbilityId } from '../utils/tacticalSiege/tacticalHeroAbilityEngine';
import type { SiegeAssetId } from '../utils/tacticalSiege/siegeWeaponBeastEngine';

export interface TacticalCommandHudProps {
  readonly attackerUnitsAlive: number;
  readonly defenderUnitsAlive: number;
  readonly attackerMorale: number;
  readonly defenderMorale: number;
  readonly mainGateHpPct: number;
  readonly activeFormation: TacticalFormationId;
  readonly activeOrder: CommanderOrderType;
  readonly activeCameraPreset: TacticalCameraPresetId;
  readonly isPaused: boolean;
  readonly latestBarkFa: string;
  readonly onSelectFormation: (formationId: TacticalFormationId) => void;
  readonly onIssueOrder: (orderType: CommanderOrderType) => void;
  readonly onTriggerHeroAbility: (abilityId: TacticalHeroAbilityId) => void;
  readonly onTriggerSiegeAsset: (assetId: SiegeAssetId) => void;
  readonly onChangeCameraPreset: (preset: TacticalCameraPresetId) => void;
  readonly onTogglePause: () => void;
  readonly onFinishSiege: () => void;
}

export const TacticalCommandHud: React.FC<TacticalCommandHudProps> = ({
  attackerUnitsAlive,
  defenderUnitsAlive,
  attackerMorale,
  defenderMorale,
  mainGateHpPct,
  activeFormation,
  activeOrder,
  activeCameraPreset,
  isPaused,
  latestBarkFa,
  onSelectFormation,
  onIssueOrder,
  onTriggerHeroAbility,
  onTriggerSiegeAsset,
  onChangeCameraPreset,
  onTogglePause,
  onFinishSiege,
}) => {
  return (
    <div dir="rtl" className="flex flex-col gap-2.5 text-slate-100">
      {/* Top Morale & Gate Status Bar */}
      <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-700/80 bg-slate-900/95 p-2.5 sm:grid-cols-3">
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-cyan-300">
              سپاه شما ({attackerUnitsAlive.toLocaleString('fa-IR')} یگان)
            </span>
            <span>روحیه {Math.round(attackerMorale).toLocaleString('fa-IR')}٪</span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-cyan-400 transition-all"
              style={{ width: `${Math.max(0, Math.min(100, attackerMorale))}%` }}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-amber-300">استحکام دروازه اصلی</span>
            <span>{Math.round(mainGateHpPct).toLocaleString('fa-IR')}٪</span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-amber-400 transition-all"
              style={{ width: `${Math.max(0, Math.min(100, mainGateHpPct))}%` }}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-rose-300">
              مدافعان شهر ({defenderUnitsAlive.toLocaleString('fa-IR')} یگان)
            </span>
            <span>روحیه {Math.round(defenderMorale).toLocaleString('fa-IR')}٪</span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-rose-400 transition-all"
              style={{ width: `${Math.max(0, Math.min(100, defenderMorale))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Concise Tactical Bark */}
      <div className="rounded-xl border border-amber-500/35 bg-slate-900/90 px-3 py-2 text-xs text-amber-100">
        {latestBarkFa}
      </div>

      {/* Formations Row */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TACTICAL_FORMATION_LIST.map((form) => {
          const isActive = activeFormation === form.id;
          return (
            <button
              key={form.id}
              type="button"
              onClick={() => onSelectFormation(form.id)}
              className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                isActive
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
              }`}
            >
              {form.labelFa}
            </button>
          );
        })}
      </div>

      {/* Live Orders + Hero Abilities + Siege Assets */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => onIssueOrder('advance')}
          className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-semibold cursor-pointer ${
            activeOrder === 'advance'
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
              : 'border-slate-700 bg-slate-900 text-slate-200'
          }`}
        >
          پیشروی هم‌زمان
        </button>
        <button
          type="button"
          onClick={() => onIssueOrder('hold')}
          className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-semibold cursor-pointer ${
            activeOrder === 'hold'
              ? 'border-amber-400 bg-amber-500/20 text-amber-100'
              : 'border-slate-700 bg-slate-900 text-slate-200'
          }`}
        >
          توقف و سپربند
        </button>
        <button
          type="button"
          onClick={() => onIssueOrder('focus_target')}
          className="min-h-[44px] rounded-xl border border-rose-500/60 bg-rose-500/15 px-2.5 py-2 text-xs font-semibold text-rose-100 cursor-pointer"
        >
          حمله متمرکز به دروازه
        </button>
        <button
          type="button"
          onClick={() => onIssueOrder('tactical_retreat')}
          className="min-h-[44px] rounded-xl border border-slate-600 bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
        >
          عقب‌نشینی تاکتیکی
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <button
          type="button"
          onClick={() => onTriggerHeroAbility('morale_aura')}
          className="min-h-[44px] rounded-xl border border-indigo-400/50 bg-indigo-500/15 px-2.5 py-2 text-xs font-semibold text-indigo-100 cursor-pointer"
        >
          هاله روحیه (S)
        </button>
        <button
          type="button"
          onClick={() => onTriggerHeroAbility('shockwave')}
          className="min-h-[44px] rounded-xl border border-fuchsia-400/50 bg-fuchsia-500/15 px-2.5 py-2 text-xs font-semibold text-fuchsia-100 cursor-pointer"
        >
          موج ضربه کیهانی
        </button>
        <button
          type="button"
          onClick={() => onTriggerSiegeAsset('battering_ram')}
          className="min-h-[44px] rounded-xl border border-amber-400/50 bg-amber-500/15 px-2.5 py-2 text-xs font-semibold text-amber-100 cursor-pointer"
        >
          کوبش دژکوب
        </button>
        <button
          type="button"
          onClick={() => onTriggerSiegeAsset('dragon')}
          className="min-h-[44px] rounded-xl border border-orange-400/50 bg-orange-500/15 px-2.5 py-2 text-xs font-semibold text-orange-100 cursor-pointer"
        >
          یورش هوایی اژدها
        </button>
        <button
          type="button"
          onClick={onTogglePause}
          className="min-h-[44px] rounded-xl border border-slate-500 bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-100 cursor-pointer"
        >
          {isPaused ? 'ادامه نبرد' : 'مکث تاکتیکی'}
        </button>
      </div>

      {/* Camera & Finish Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['battle_close', 'نمای نزدیک'],
              ['tactical_mid', 'نمای میانی'],
              ['strategic_top_down', 'نمای Top-Down'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeCameraPreset(id)}
              className={`min-h-[44px] rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                activeCameraPreset === id
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onFinishSiege}
          className="min-h-[44px] rounded-xl border border-emerald-400/70 bg-emerald-600/25 px-4 py-2 text-xs font-bold text-emerald-100 cursor-pointer"
        >
          ثبت نتیجه و گزارش پایان نبرد
        </button>
      </div>
    </div>
  );
};

export default TacticalCommandHud;
