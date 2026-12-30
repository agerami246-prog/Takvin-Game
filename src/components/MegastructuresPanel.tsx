import React from 'react';
import {
  calculateMegastructureBonuses,
  getMegastructureStageCost,
  type MegastructureResourceBag,
  type MegastructureState,
} from '../utils/megastructureEngine';

export interface MegastructuresPanelProps {
  structures: MegastructureState[];
  resources: MegastructureResourceBag;
  onAdvanceStage: (structureId: string) => void;
  onToggleActive: (structureId: string) => void;
}

export const MegastructuresPanel: React.FC<MegastructuresPanelProps> = ({
  structures,
  resources,
  onAdvanceStage,
  onToggleActive,
}) => {
  const bonuses = calculateMegastructureBonuses(structures);

  return (
    <div
      dir="rtl"
      className="w-full rounded-2xl border border-cyan-500/30 bg-slate-950/90 p-4 text-slate-100 shadow-xl backdrop-blur-md"
    >
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h2 className="text-base font-bold text-cyan-300 sm:text-lg">
            ابرسازه‌های کیهانی (Cosmic Megastructures)
          </h2>
          <p className="text-xs text-slate-400">
            ساخت و ارتقای ابرسازه‌های مداری و میان‌ستاره‌ای در ۴ مرحله مهندسی
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-slate-900/90 px-3 py-1.5 text-xs border border-slate-800">
          <span className="text-amber-300">مصالح: {Math.floor(resources.materials)}</span>
          <span className="text-cyan-300">انرژی: {Math.floor(resources.energy)}</span>
          <span className="text-yellow-400">طلا: {Math.floor(resources.gold)}</span>
        </div>
      </div>

      {/* Aggregate Bonus Bar (خلاصه پاداش‌های ابرسازه‌ها) */}
      <div className="mb-4 rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-3">
        <div className="mb-2 text-xs font-semibold text-indigo-300">
          خلاصه پاداش‌های ابرسازه‌ها
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 text-xs">
          <div className="rounded-lg bg-slate-900/80 p-2 text-center border border-slate-800">
            <div className="text-slate-400">+انرژی/سال</div>
            <div className="mt-0.5 font-bold text-cyan-300">+{bonuses.energyPerTick}</div>
          </div>
          <div className="rounded-lg bg-slate-900/80 p-2 text-center border border-slate-800">
            <div className="text-slate-400">+مصالح/سال</div>
            <div className="mt-0.5 font-bold text-amber-300">+{bonuses.materialsPerTick}</div>
          </div>
          <div className="rounded-lg bg-slate-900/80 p-2 text-center border border-slate-800">
            <div className="text-slate-400">+طلا/سال</div>
            <div className="mt-0.5 font-bold text-yellow-300">+{bonuses.goldPerTick}</div>
          </div>
          <div className="rounded-lg bg-slate-900/80 p-2 text-center border border-slate-800">
            <div className="text-slate-400">ضریب سرعت ناوگان</div>
            <div className="mt-0.5 font-bold text-emerald-300">
              {bonuses.fleetSpeedMultiplier.toFixed(2)}x
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-lg bg-slate-900/80 p-2 text-center border border-slate-800">
            <div className="text-slate-400">+سقف انرژی مبدأ</div>
            <div className="mt-0.5 font-bold text-purple-300">
              +{bonuses.originEnergyCapBonus}
            </div>
          </div>
        </div>
      </div>

      {/* Megastructure Cards (کارت‌های ابرسازه‌ها) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {structures.map((structure) => {
          const isCompleted = structure.stage >= structure.maxStage;
          const isStarted = structure.stage >= 1;
          const nextCost = getMegastructureStageCost(structure);
          const canAfford =
            !isCompleted &&
            resources.materials >= nextCost.materials &&
            resources.energy >= nextCost.energy &&
            resources.gold >= nextCost.gold;

          const statusLabel = isCompleted
            ? 'تکمیل‌شده'
            : isStarted
              ? 'در حال ساخت'
              : 'شروع‌نشده';

          const statusBadgeClass = isCompleted
            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            : isStarted
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
              : 'bg-slate-800 text-slate-400 border-slate-700';

          return (
            <div
              key={structure.id}
              className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 transition hover:border-cyan-500/40"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-100">{structure.nameFa}</h3>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass}`}
                  >
                    {statusLabel}
                  </span>
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {structure.descriptionFa}
                </p>

                {/* 4-segment stage progress bar */}
                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between text-[11px] text-slate-300">
                    <span>پیشرفت مهندسی</span>
                    <span className="font-semibold text-cyan-300">
                      مرحله {structure.stage} از {structure.maxStage}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((seg) => (
                      <div
                        key={seg}
                        className={`h-2 rounded-sm transition-all ${
                          structure.stage >= seg
                            ? isCompleted
                              ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]'
                              : 'bg-cyan-400'
                            : 'bg-slate-800'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Next stage cost */}
                {!isCompleted ? (
                  <div className="mt-3 rounded-lg bg-slate-950/70 p-2 text-[11px] border border-slate-800/80">
                    <div className="mb-1 text-slate-400">
                      هزینه مرحله {structure.stage + 1}:
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span
                        className={
                          resources.materials >= nextCost.materials
                            ? 'text-amber-300'
                            : 'text-rose-400'
                        }
                      >
                        مصالح: {nextCost.materials}
                      </span>
                      <span
                        className={
                          resources.energy >= nextCost.energy
                            ? 'text-cyan-300'
                            : 'text-rose-400'
                        }
                      >
                        انرژی: {nextCost.energy}
                      </span>
                      <span
                        className={
                          resources.gold >= nextCost.gold
                            ? 'text-yellow-300'
                            : 'text-rose-400'
                        }
                      >
                        طلا: {nextCost.gold}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 rounded-lg bg-emerald-950/30 p-2 text-center text-xs font-medium text-emerald-300 border border-emerald-500/30">
                    ابرسازه به ظرفیت کامل مرحله ۴ رسیده است
                  </div>
                )}
              </div>

              {/* Action buttons */}
              <div className="mt-3 flex items-center gap-2 pt-2 border-t border-slate-800/80">
                {!isCompleted && (
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onAdvanceStage(structure.id)}
                    className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      canAfford
                        ? 'bg-cyan-600 text-white hover:bg-cyan-500 active:scale-[0.99]'
                        : 'cursor-not-allowed bg-slate-800 text-slate-500'
                    }`}
                  >
                    {structure.stage === 0 ? 'شروع ساخت' : 'ارتقای مرحله'}
                  </button>
                )}

                {isStarted && (
                  <button
                    type="button"
                    onClick={() => onToggleActive(structure.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      structure.active
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                        : 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                    }`}
                  >
                    {structure.active ? 'فعال (توقف)' : 'متوقف (فعال‌سازی)'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default MegastructuresPanel;
