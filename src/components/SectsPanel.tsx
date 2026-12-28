import React from 'react';
import {
  calculateSectBonuses,
  getTempleUpgradeCost,
  MAX_TEMPLE_LEVEL,
  type CultivationSectState,
  type SectResourceBag,
} from '../utils/cultivationSectsEngine';

export interface SectsPanelProps {
  sects: CultivationSectState[];
  resources: SectResourceBag;
  onUpgradeTemple: (sectId: string) => void;
  onSetStateDoctrine: (sectId: string) => void;
}

const FOCUS_LABELS_FA: Record<CultivationSectState['focus'], string> = {
  martial: 'رزمی و دفاعی',
  harmony: 'حیات و کشاورزی',
  scholarly: 'پژوهش و خرد',
  mercantile: 'تجارت و ثروت',
};

export const SectsPanel: React.FC<SectsPanelProps> = ({
  sects,
  resources,
  onUpgradeTemple,
  onSetStateDoctrine,
}) => {
  const bonuses = calculateSectBonuses(sects);

  const tensionColorClass =
    bonuses.ideologicalTension >= 65
      ? 'text-red-400 border-red-500/40 bg-red-950/40'
      : bonuses.ideologicalTension >= 35
      ? 'text-amber-300 border-amber-500/40 bg-amber-950/40'
      : 'text-emerald-300 border-emerald-500/40 bg-emerald-950/40';

  return (
    <div dir="rtl" className="w-full space-y-4 text-right font-sans text-slate-100">
      {/* خلاصه مکاتب و تنش ایدئولوژیک */}
      <div className="rounded-xl border border-amber-500/30 bg-slate-900/80 p-3.5 shadow-lg">
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="text-sm font-bold text-amber-300">
            خلاصه مکاتب و تنش ایدئولوژیک
          </h3>
          <span
            className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${tensionColorClass}`}
          >
            تنش ایدئولوژیک: {bonuses.ideologicalTension}٪
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className="rounded-lg border border-slate-700/70 bg-slate-800/70 p-2">
            <div className="text-slate-400">+طلا/سال</div>
            <div className="mt-0.5 font-bold text-amber-300">+{bonuses.goldPerTick}</div>
          </div>
          <div className="rounded-lg border border-slate-700/70 bg-slate-800/70 p-2">
            <div className="text-slate-400">+غذا/سال</div>
            <div className="mt-0.5 font-bold text-emerald-300">+{bonuses.foodPerTick}</div>
          </div>
          <div className="rounded-lg border border-slate-700/70 bg-slate-800/70 p-2">
            <div className="text-slate-400">بونوس نبرد</div>
            <div className="mt-0.5 font-bold text-rose-300">
              +{bonuses.combatPowerBonusPercent}٪
            </div>
          </div>
          <div className="rounded-lg border border-slate-700/70 bg-slate-800/70 p-2">
            <div className="text-slate-400">بونوس پژوهش</div>
            <div className="mt-0.5 font-bold text-cyan-300">
              +{bonuses.researchBonusPercent}٪
            </div>
          </div>
        </div>
      </div>

      {/* کارت‌های مکاتب و فرقه‌های تزکیه */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {sects.map((sect) => {
          const cost = getTempleUpgradeCost(sect);
          const isMaxLevel = sect.templeLevel >= MAX_TEMPLE_LEVEL;
          const canAfford =
            !isMaxLevel &&
            resources.materials >= cost.materials &&
            resources.energy >= cost.energy &&
            resources.gold >= cost.gold;

          const canSelectDoctrine = sect.templeLevel >= 1 && !sect.isStateDoctrine;

          return (
            <div
              key={sect.id}
              className={`flex flex-col justify-between rounded-xl border p-3.5 transition-all ${
                sect.isStateDoctrine
                  ? 'border-amber-400/70 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/30 shadow-md'
                  : 'border-slate-700/70 bg-slate-900/70'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-100">{sect.nameFa}</h4>
                    <span className="text-[11px] text-slate-400">
                      گرایش: {FOCUS_LABELS_FA[sect.focus]}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {sect.isStateDoctrine && (
                      <span className="rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                        مکتب رسمی
                      </span>
                    )}
                    <span className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-200">
                      سطح معبد {sect.templeLevel}/{MAX_TEMPLE_LEVEL}
                    </span>
                  </div>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  {sect.doctrineFa}
                </p>

                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>پیروان: {sect.followers.toLocaleString('fa-IR')} نفر</span>
                    <span>نفوذ در تمدن: {sect.influencePercent}٪</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, sect.influencePercent))}%` }}
                    />
                  </div>
                </div>

                {!isMaxLevel ? (
                  <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/60 p-2 text-[11px] text-slate-300">
                    <span className="text-slate-400">هزینه سطح بعدی: </span>
                    <span className="mx-1">مصالح {cost.materials}</span>•
                    <span className="mx-1">انرژی {cost.energy}</span>•
                    <span className="mx-1">طلا {cost.gold}</span>
                  </div>
                ) : (
                  <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-2 text-center text-[11px] font-semibold text-emerald-300">
                    معبد در اوج شکوه کیهانی (حداکثر سطح)
                  </div>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isMaxLevel || !canAfford}
                  onClick={() => onUpgradeTemple(sect.id)}
                  className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    isMaxLevel
                      ? 'cursor-not-allowed bg-slate-800 text-slate-500'
                      : canAfford
                      ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                      : 'cursor-not-allowed bg-slate-800 text-slate-400'
                  }`}
                >
                  {isMaxLevel
                    ? 'حداکثر سطح معبد'
                    : sect.templeLevel === 0
                    ? 'ساخت معبد'
                    : 'ارتقای معبد'}
                </button>

                <button
                  type="button"
                  disabled={!canSelectDoctrine}
                  onClick={() => onSetStateDoctrine(sect.id)}
                  className={`flex-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    sect.isStateDoctrine
                      ? 'cursor-default border-amber-500/40 bg-amber-500/10 text-amber-300'
                      : canSelectDoctrine
                      ? 'border-cyan-500/50 bg-cyan-950/50 text-cyan-200 hover:bg-cyan-900/60'
                      : 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-500'
                  }`}
                >
                  {sect.isStateDoctrine ? 'مکتب رسمی فعال' : 'انتخاب به عنوان مکتب رسمی'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SectsPanel;
