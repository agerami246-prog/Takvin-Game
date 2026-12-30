import React from 'react';
import { Sparkles, Globe, Swords, Scale, CheckCircle2, Lock, Zap, Coins } from 'lucide-react';
import {
  MultiverseState,
  calculateMultiverseBonuses,
} from '../utils/multiverseEngine';

export interface MultiversePanelProps {
  multiverse: MultiverseState;
  resources: { energy: number; gold: number };
  playerPower: number;
  onOpenRealm: (realmId: string) => void;
  onChallengeRival: (rivalId: string) => void;
  onEnactLaw: (lawId: string) => void;
}

export const MultiversePanel: React.FC<MultiversePanelProps> = ({
  multiverse,
  resources,
  playerPower,
  onOpenRealm,
  onChallengeRival,
  onEnactLaw,
}) => {
  const bonuses = calculateMultiverseBonuses(multiverse);
  const effectivePlayerPower = Math.floor(
    Math.max(0, playerPower) * (1 + bonuses.combatBonusPercent / 100)
  );

  return (
    <div dir="rtl" className="space-y-4 text-slate-100">
      {/* خلاصه چندجهانی و جوهر بُعدی (Summary Bar) */}
      <div className="rounded-xl border border-fuchsia-500/30 bg-slate-900/80 p-3.5 shadow-lg">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-fuchsia-400" />
            <h3 className="text-sm font-bold text-fuchsia-200">
              خلاصه چندجهانی و جوهر بُعدی
            </h3>
          </div>
          <span className="rounded-md bg-fuchsia-950/80 px-2.5 py-1 text-xs font-semibold text-fuchsia-300 border border-fuchsia-500/30">
            قدرت رزمی مؤثر: {effectivePlayerPower}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div className="rounded-lg bg-slate-800/70 p-2 text-center border border-slate-700/60">
            <div className="text-[11px] text-slate-400">جوهر بُعدی</div>
            <div className="mt-0.5 text-sm font-bold text-fuchsia-300">
              {multiverse.dimensionalEssence}
            </div>
          </div>
          <div className="rounded-lg bg-slate-800/70 p-2 text-center border border-slate-700/60">
            <div className="text-[11px] text-slate-400">+جوهر/سال</div>
            <div className="mt-0.5 text-sm font-bold text-purple-300">
              +{bonuses.essencePerTick}
            </div>
          </div>
          <div className="rounded-lg bg-slate-800/70 p-2 text-center border border-slate-700/60">
            <div className="text-[11px] text-slate-400">+انرژی/سال</div>
            <div className="mt-0.5 text-sm font-bold text-cyan-300">
              +{bonuses.energyBonusPerTick}
            </div>
          </div>
          <div className="rounded-lg bg-slate-800/70 p-2 text-center border border-slate-700/60">
            <div className="text-[11px] text-slate-400">بونوس اقتصاد</div>
            <div className="mt-0.5 text-sm font-bold text-amber-300">
              +{bonuses.economyBonusPercent}٪
            </div>
          </div>
          <div className="rounded-lg bg-slate-800/70 p-2 text-center border border-slate-700/60 col-span-2 sm:col-span-1">
            <div className="text-[11px] text-slate-400">بونوس نبرد</div>
            <div className="mt-0.5 text-sm font-bold text-rose-300">
              +{bonuses.combatBonusPercent}٪
            </div>
          </div>
        </div>
      </div>

      {/* دروازه‌های جهان‌های موازی (Parallel Realms) */}
      <div className="rounded-xl border border-cyan-500/25 bg-slate-900/75 p-3.5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-cyan-400" />
            <h4 className="text-sm font-bold text-cyan-200">
              دروازه‌های جهان‌های موازی
            </h4>
          </div>
          <span className="text-xs text-slate-400">
            {bonuses.openedRealmsCount} از {multiverse.realms.length} گشوده‌شده
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {multiverse.realms.map((realm) => {
            const canAfford =
              resources.energy >= realm.openCost.energy &&
              resources.gold >= realm.openCost.gold;

            return (
              <div
                key={realm.id}
                className={`flex flex-col justify-between rounded-lg border p-3 transition ${
                  realm.opened
                    ? 'border-emerald-500/40 bg-emerald-950/20'
                    : 'border-slate-700/70 bg-slate-800/50'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-100">
                      {realm.nameFa}
                    </span>
                    {realm.opened ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        گشوده‌شده
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-slate-700/70 px-1.5 py-0.5 text-[10px] text-slate-300">
                        <Lock className="h-3 w-3" />
                        بسته
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                    {realm.descriptionFa}
                  </p>
                </div>

                <div className="mt-3 space-y-2 pt-2 border-t border-slate-700/50">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">بازدهی سالانه:</span>
                    <span className="font-semibold text-fuchsia-300">
                      +{realm.essencePerTick} جوهر | +{realm.energyBonusPerTick} انرژی
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">هزینه گشایش:</span>
                    <span className="flex items-center gap-2 font-medium text-amber-300">
                      <span className="inline-flex items-center gap-0.5">
                        <Zap className="h-3 w-3 text-cyan-400" />
                        {realm.openCost.energy}
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Coins className="h-3 w-3 text-amber-400" />
                        {realm.openCost.gold}
                      </span>
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={realm.opened || !canAfford}
                    onClick={() => onOpenRealm(realm.id)}
                    className={`w-full rounded-md py-1.5 text-xs font-bold transition ${
                      realm.opened
                        ? 'cursor-default bg-emerald-900/40 text-emerald-300'
                        : canAfford
                        ? 'bg-cyan-600 text-white hover:bg-cyan-500'
                        : 'cursor-not-allowed bg-slate-700/60 text-slate-400'
                    }`}
                  >
                    {realm.opened ? 'دروازه فعال است' : 'گشودن دروازه'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* معماران رقیب (Rival Architects) */}
      <div className="rounded-xl border border-rose-500/25 bg-slate-900/75 p-3.5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Swords className="h-4 w-4 text-rose-400" />
            <h4 className="text-sm font-bold text-rose-200">معماران رقیب</h4>
          </div>
          <span className="text-xs text-slate-400">
            {bonuses.defeatedRivalsCount} از {multiverse.rivals.length} شکست‌خورده
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {multiverse.rivals.map((rival) => (
            <div
              key={rival.id}
              className={`flex flex-col justify-between rounded-lg border p-3 transition ${
                rival.defeated
                  ? 'border-emerald-500/40 bg-emerald-950/20'
                  : 'border-slate-700/70 bg-slate-800/50'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-100">
                      {rival.nameFa}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {rival.titleFa}
                    </div>
                  </div>
                  {rival.defeated && (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      شکست‌خورده
                    </span>
                  )}
                </div>

                <div className="mt-2.5 space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-400">توان رزمی رقیب:</span>
                    <span className="font-bold text-rose-300">
                      {rival.powerRating}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">پاداش پیروزی:</span>
                    <span className="font-semibold text-amber-300">
                      +{rival.essenceReward} جوهر | +{rival.goldReward} طلا
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={rival.defeated}
                onClick={() => onChallengeRival(rival.id)}
                className={`mt-3 w-full rounded-md py-1.5 text-xs font-bold transition ${
                  rival.defeated
                    ? 'cursor-default bg-emerald-900/40 text-emerald-300'
                    : 'bg-rose-600 text-white hover:bg-rose-500'
                }`}
              >
                {rival.defeated ? 'چیره شدید' : 'چالش کیهانی'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* قانون‌گذاری کیهانی (Cosmic Laws) */}
      <div className="rounded-xl border border-amber-500/25 bg-slate-900/75 p-3.5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-amber-400" />
            <h4 className="text-sm font-bold text-amber-200">
              قانون‌گذاری کیهانی
            </h4>
          </div>
          <span className="text-xs text-slate-400">
            {bonuses.enactedLawsCount} از {multiverse.laws.length} تصویب‌شده
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {multiverse.laws.map((law) => {
            const canAffordLaw = multiverse.dimensionalEssence >= law.essenceCost;

            return (
              <div
                key={law.id}
                className={`flex flex-col justify-between rounded-lg border p-3 transition ${
                  law.enacted
                    ? 'border-amber-500/40 bg-amber-950/20'
                    : 'border-slate-700/70 bg-slate-800/50'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-100">
                      {law.nameFa}
                    </span>
                    {law.enacted ? (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                        <CheckCircle2 className="h-3 w-3" />
                        تصویب‌شده
                      </span>
                    ) : (
                      <span className="rounded bg-fuchsia-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-fuchsia-300 border border-fuchsia-500/30">
                        {law.essenceCost} جوهر بُعدی
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                    {law.effectFa}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={law.enacted || !canAffordLaw}
                  onClick={() => onEnactLaw(law.id)}
                  className={`mt-3 w-full rounded-md py-1.5 text-xs font-bold transition ${
                    law.enacted
                      ? 'cursor-default bg-amber-900/40 text-amber-300'
                      : canAffordLaw
                      ? 'bg-amber-600 text-white hover:bg-amber-500'
                      : 'cursor-not-allowed bg-slate-700/60 text-slate-400'
                  }`}
                >
                  {law.enacted ? 'قانون جاری است' : 'تصویب قانون'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default MultiversePanel;
