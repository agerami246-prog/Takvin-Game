import React, { useState } from 'react';
import {
  Dna,
  FlaskConical,
  ArrowUpCircle,
  Sparkles,
  Check,
  AlertTriangle,
  Zap,
  Coins,
} from 'lucide-react';
import {
  BASE_RACES,
  MAX_HYBRIDS,
  MAX_LAB_LEVEL,
  MUTATION_CATALOG,
  MUTATION_COST,
  SPLICE_COST,
  BaseRaceId,
  GeneticEngineeringState,
  MutationType,
  calculateGeneticBonuses,
  getLabUpgradeCost,
} from '../utils/geneticEngineeringEngine';

export interface GeneticEngineeringPanelProps {
  genetics: GeneticEngineeringState;
  resources: { energy: number; gold: number };
  onUpgradeLab: () => void;
  onSpliceRaces: (parentA: BaseRaceId, parentB: BaseRaceId) => void;
  onApplyMutation: (hybridId: string, mutation: MutationType) => void;
}

const RACE_NAME_MAP: Record<BaseRaceId, string> = BASE_RACES.reduce(
  (acc, race) => {
    acc[race.id] = race.nameFa;
    return acc;
  },
  {} as Record<BaseRaceId, string>
);

const MUTATION_NAME_MAP: Record<MutationType, string> = MUTATION_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item.nameFa;
    return acc;
  },
  {} as Record<MutationType, string>
);

function getStabilityLabel(stabilityPercent: number): {
  labelFa: string;
  barClass: string;
  textClass: string;
} {
  if (stabilityPercent >= 70) {
    return {
      labelFa: 'پایدار',
      barClass: 'bg-emerald-500',
      textClass: 'text-emerald-300',
    };
  }
  if (stabilityPercent >= 40) {
    return {
      labelFa: 'متعادل',
      barClass: 'bg-amber-500',
      textClass: 'text-amber-300',
    };
  }
  return {
    labelFa: 'ناپایدار',
    barClass: 'bg-rose-500',
    textClass: 'text-rose-300',
  };
}

export const GeneticEngineeringPanel: React.FC<GeneticEngineeringPanelProps> = ({
  genetics,
  resources,
  onUpgradeLab,
  onSpliceRaces,
  onApplyMutation,
}) => {
  const [parentA, setParentA] = useState<BaseRaceId>('human');
  const [parentB, setParentB] = useState<BaseRaceId>('mantis');

  const safeEnergy = Number.isFinite(resources.energy) ? Math.max(0, resources.energy) : 0;
  const safeGold = Number.isFinite(resources.gold) ? Math.max(0, resources.gold) : 0;

  const bonuses = calculateGeneticBonuses(genetics);
  const upgradeCost = getLabUpgradeCost(genetics.labLevel);
  const isLabMaxed = genetics.labLevel >= MAX_LAB_LEVEL;
  const canAffordUpgrade =
    !isLabMaxed && safeEnergy >= upgradeCost.energy && safeGold >= upgradeCost.gold;

  const isSameRace = parentA === parentB;
  const isHybridCapReached = genetics.hybrids.length >= MAX_HYBRIDS;
  const canAffordSplice = safeEnergy >= SPLICE_COST.energy && safeGold >= SPLICE_COST.gold;
  const canSplice = !isSameRace && !isHybridCapReached && canAffordSplice;

  const canAffordMutation =
    safeEnergy >= MUTATION_COST.energy && safeGold >= MUTATION_COST.gold;

  const raceATemplate = BASE_RACES.find((r) => r.id === parentA) ?? BASE_RACES[0];
  const raceBTemplate = BASE_RACES.find((r) => r.id === parentB) ?? BASE_RACES[1];

  return (
    <div dir="rtl" className="space-y-4 text-right text-slate-100">
      {/* خلاصه آزمایشگاه ژنتیک (Lab & Bonuses Bar) */}
      <section className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-950/50 text-cyan-300">
              <FlaskConical className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">خلاصه آزمایشگاه ژنتیک</h3>
              <p className="text-xs text-slate-400">
                سطح آزمایشگاه{' '}
                <span className="font-mono font-semibold text-cyan-300 tabular-nums">
                  {genetics.labLevel}/{MAX_LAB_LEVEL}
                </span>
                <span className="mx-1.5 text-slate-600" aria-hidden="true">
                  ·
                </span>
                آزمایش‌های انجام‌شده:{' '}
                <span className="font-mono text-slate-200 tabular-nums">
                  {genetics.totalExperiments}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!canAffordUpgrade}
            onClick={onUpgradeLab}
            className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
              isLabMaxed
                ? 'cursor-default border border-emerald-500/30 bg-emerald-950/40 text-emerald-300'
                : canAffordUpgrade
                ? 'bg-cyan-600 text-slate-950 hover:bg-cyan-500'
                : 'cursor-not-allowed border border-slate-700/70 bg-slate-800/70 text-slate-400'
            }`}
          >
            <ArrowUpCircle className="h-4 w-4 shrink-0" />
            {isLabMaxed ? (
              <span>حداکثر سطح آزمایشگاه</span>
            ) : (
              <span>
                ارتقای آزمایشگاه ({upgradeCost.energy} انرژی، {upgradeCost.gold} طلا)
              </span>
            )}
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="border-slate-800 sm:border-l sm:pl-3">
            <div className="text-xs text-slate-400">نژادهای هیبریدی</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-100 tabular-nums">
              {bonuses.hybridCount}
              <span className="text-xs font-normal text-slate-500">/{MAX_HYBRIDS}</span>
            </div>
          </div>

          <div className="border-slate-800 sm:border-l sm:pl-3">
            <div className="text-xs text-slate-400">بونوس نبرد</div>
            <div className="mt-0.5 font-mono text-base font-bold text-rose-300 tabular-nums">
              +{bonuses.combatBonusPercent}٪
            </div>
          </div>

          <div className="border-slate-800 sm:border-l sm:pl-3">
            <div className="text-xs text-slate-400">بونوس پژوهش</div>
            <div className="mt-0.5 font-mono text-base font-bold text-cyan-300 tabular-nums">
              +{bonuses.researchBonusPercent}٪
            </div>
          </div>

          <div className="border-slate-800 sm:border-l sm:pl-3">
            <div className="text-xs text-slate-400">بونوس اقتصاد</div>
            <div className="mt-0.5 font-mono text-base font-bold text-amber-300 tabular-nums">
              +{bonuses.economyBonusPercent}٪
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1">
            <div className="text-xs text-slate-400">میانگین پایداری</div>
            <div className="mt-0.5 font-mono text-base font-bold text-emerald-300 tabular-nums">
              {bonuses.avgStabilityPercent}٪
            </div>
          </div>
        </div>
      </section>

      {/* پیوند نژادها (Race Splicing Studio) */}
      <section className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Dna className="h-4 w-4 text-cyan-400" />
            <h4 className="text-sm font-bold text-slate-100">پیوند نژادها</h4>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-400 font-mono tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Zap className="h-3.5 w-3.5 text-cyan-400" />
              {Math.floor(safeEnergy)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Coins className="h-3.5 w-3.5 text-amber-400" />
              {Math.floor(safeGold)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="genetics-parent-a"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              نژاد اول
            </label>
            <select
              id="genetics-parent-a"
              value={parentA}
              onChange={(e) => setParentA(e.target.value as BaseRaceId)}
              className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              {BASE_RACES.map((race) => (
                <option key={race.id} value={race.id}>
                  {race.nameFa}
                </option>
              ))}
            </select>
            <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-400 font-mono tabular-nums">
              <span>قدرت {raceATemplate.strength}</span>
              <span aria-hidden="true">·</span>
              <span>هوش {raceATemplate.intellect}</span>
              <span aria-hidden="true">·</span>
              <span>سازگاری {raceATemplate.adaptability}</span>
            </div>
          </div>

          <div>
            <label
              htmlFor="genetics-parent-b"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              نژاد دوم
            </label>
            <select
              id="genetics-parent-b"
              value={parentB}
              onChange={(e) => setParentB(e.target.value as BaseRaceId)}
              className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              {BASE_RACES.map((race) => (
                <option key={race.id} value={race.id}>
                  {race.nameFa}
                </option>
              ))}
            </select>
            <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-400 font-mono tabular-nums">
              <span>قدرت {raceBTemplate.strength}</span>
              <span aria-hidden="true">·</span>
              <span>هوش {raceBTemplate.intellect}</span>
              <span aria-hidden="true">·</span>
              <span>سازگاری {raceBTemplate.adaptability}</span>
            </div>
          </div>
        </div>

        {(isSameRace || isHybridCapReached) && (
          <div className="mt-3 flex items-center gap-2 text-xs text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              {isSameRace
                ? 'نژاد اول و نژاد دوم باید متفاوت باشند.'
                : `ظرفیت نگهداری نژادهای هیبریدی (${MAX_HYBRIDS} نژاد) تکمیل شده است.`}
            </span>
          </div>
        )}

        <div className="mt-3">
          <button
            type="button"
            disabled={!canSplice}
            onClick={() => onSpliceRaces(parentA, parentB)}
            className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
              canSplice
                ? 'bg-cyan-600 text-slate-950 hover:bg-cyan-500'
                : 'cursor-not-allowed border border-slate-700/70 bg-slate-800/70 text-slate-400'
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>خلق نژاد هیبریدی (۶۰ انرژی، ۹۰ طلا)</span>
          </button>
        </div>
      </section>

      {/* نژادهای هیبریدی و جهش‌های آزمایشگاهی (Created Hybrids) */}
      <section className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-slate-100">
            نژادهای هیبریدی و جهش‌های آزمایشگاهی
          </h4>
          <span className="text-xs text-slate-400">
            هزینه هر جهش: ۴۵ انرژی · ۶۵ طلا
          </span>
        </div>

        {genetics.hybrids.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            هنوز هیچ نژاد هیبریدی خلق نشده است. دو نژاد متفاوت را در بخش بالا انتخاب و پیوند بزنید.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {genetics.hybrids.map((hybrid) => {
              const stability = getStabilityLabel(hybrid.stabilityPercent);

              return (
                <article
                  key={hybrid.id}
                  className="flex flex-col justify-between rounded-lg border border-slate-800 bg-slate-950/70 p-3.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h5 className="text-sm font-bold text-slate-100">{hybrid.nameFa}</h5>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {RACE_NAME_MAP[hybrid.parentA]}
                          <span className="mx-1 text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          {RACE_NAME_MAP[hybrid.parentB]}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-mono font-semibold tabular-nums ${stability.textClass}`}
                      >
                        {stability.labelFa} · {hybrid.stabilityPercent}٪
                      </span>
                    </div>

                    {/* Stability Bar */}
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all duration-200 ${stability.barClass}`}
                        style={{ width: `${Math.min(100, Math.max(0, hybrid.stabilityPercent))}%` }}
                      />
                    </div>

                    {/* Stats Row */}
                    <div className="mt-3 grid grid-cols-3 gap-2 border-y border-slate-800/80 py-2 text-center">
                      <div>
                        <div className="text-[11px] text-slate-400">قدرت</div>
                        <div className="font-mono text-sm font-bold text-rose-300 tabular-nums">
                          {hybrid.strength}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">هوش</div>
                        <div className="font-mono text-sm font-bold text-cyan-300 tabular-nums">
                          {hybrid.intellect}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">سازگاری</div>
                        <div className="font-mono text-sm font-bold text-emerald-300 tabular-nums">
                          {hybrid.adaptability}
                        </div>
                      </div>
                    </div>

                    {/* Applied Mutations Metadata */}
                    <div className="mt-2 text-[11px] text-slate-400">
                      <span>جهش‌های فعال: </span>
                      {hybrid.mutations.length === 0 ? (
                        <span className="text-slate-500">بدون جهش</span>
                      ) : (
                        <span className="text-cyan-200">
                          {hybrid.mutations.map((m) => MUTATION_NAME_MAP[m]).join(' · ')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 3 Compact Mutation Buttons */}
                  <div className="mt-3 grid grid-cols-3 gap-1.5">
                    {MUTATION_CATALOG.map((mut) => {
                      const alreadyApplied = hybrid.mutations.includes(mut.id);
                      const disabled = alreadyApplied || !canAffordMutation;

                      return (
                        <button
                          key={mut.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => onApplyMutation(hybrid.id, mut.id)}
                          title={`${mut.nameFa} (${mut.statLabelFa})`}
                          className={`flex min-h-[40px] flex-col items-center justify-center rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                            alreadyApplied
                              ? 'cursor-default border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                              : canAffordMutation
                              ? 'border-slate-700 bg-slate-800/80 text-slate-100 hover:border-cyan-500/60 hover:bg-slate-800'
                              : 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-500'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            {alreadyApplied && <Check className="h-3 w-3 shrink-0" />}
                            <span>{mut.nameFa}</span>
                          </span>
                          <span className="mt-0.5 text-[10px] text-slate-400 whitespace-nowrap">
                            {mut.statLabelFa}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default GeneticEngineeringPanel;
