import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Coins,
  Crown,
  Hammer,
  Landmark,
  Package,
  ScrollText,
  Sparkles,
  Swords,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ChronicleCategory,
  ChronicleEntry,
  HeroLineageRecord,
  MonumentState,
  calculateLineageBonuses,
} from '../utils/chronicleLineageEngine';

export interface ChronicleLineagePanelProps {
  chronicle: ChronicleEntry[];
  lineage: HeroLineageRecord[];
  monuments: MonumentState[];
  resources: { materials: number; gold: number };
  onInheritHeir: (parentId: string, heirNameFa: string) => void;
  onBuildMonument: (monumentId: string) => void;
}

const CATEGORY_META: Record<ChronicleCategory, { labelFa: string; badgeClass: string }> = {
  founding: {
    labelFa: 'بنیان‌گذاری',
    badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  },
  war: {
    labelFa: 'نبرد',
    badgeClass: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
  },
  discovery: {
    labelFa: 'کشف',
    badgeClass: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-300',
  },
  lineage: {
    labelFa: 'شجره‌نامه',
    badgeClass: 'border-violet-400/40 bg-violet-500/15 text-violet-300',
  },
  monument: {
    labelFa: 'بنای یادبود',
    badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  },
};

export const ChronicleLineagePanel: React.FC<ChronicleLineagePanelProps> = ({
  chronicle,
  lineage,
  monuments,
  resources,
  onInheritHeir,
  onBuildMonument,
}) => {
  const [heirNameInput, setHeirNameInput] = useState('');

  const bonuses = calculateLineageBonuses(lineage, monuments);
  const safeMaterials = Number.isFinite(resources?.materials) ? Math.max(0, resources.materials) : 0;
  const safeGold = Number.isFinite(resources?.gold) ? Math.max(0, resources.gold) : 0;

  const handleInheritSubmit = (parentId: string) => {
    const trimmed = heirNameInput.trim();
    if (!trimmed) return;
    onInheritHeir(parentId, trimmed);
    setHeirNameInput('');
  };

  return (
    <div dir="rtl" className="space-y-4 text-right text-slate-100">
      {/* 1. خلاصه میراث و شکوه (Legacy Summary Bar) */}
      <section className="rounded-xl border border-amber-500/30 bg-gradient-to-br from-slate-900/95 via-amber-950/20 to-slate-900/95 p-3.5 shadow-md">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <Crown className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-amber-200">خلاصه میراث و شکوه</h3>
              <p className="text-[11px] text-slate-400">
                تداوم نسل قهرمانان، یادمان‌های تمدن و تاریخ زنده
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/70 bg-slate-950/70 px-2 py-1 text-slate-200">
              <Package className="h-3.5 w-3.5 text-cyan-400" />
              <span className="font-mono font-semibold">{Math.floor(safeMaterials).toLocaleString('fa-IR')}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/70 bg-slate-950/70 px-2 py-1 text-amber-200">
              <Coins className="h-3.5 w-3.5 text-amber-400" />
              <span className="font-mono font-semibold">{Math.floor(safeGold).toLocaleString('fa-IR')}</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border border-amber-400/25 bg-slate-950/60 p-2.5">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Award className="h-3.5 w-3.5 text-amber-400" />
              <span>پرستیژ کل</span>
            </div>
            <div className="mt-1 font-mono text-base font-extrabold text-amber-300">
              {bonuses.totalPrestige.toLocaleString('fa-IR')}
            </div>
          </div>

          <div className="rounded-lg border border-violet-400/25 bg-slate-950/60 p-2.5">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-violet-400" />
              <span>ضریب قدرت میراث</span>
            </div>
            <div className="mt-1 font-mono text-base font-extrabold text-violet-300">
              ×{bonuses.legacyPowerMultiplier.toFixed(2)}
            </div>
          </div>

          <div className="rounded-lg border border-cyan-400/25 bg-slate-950/60 p-2.5">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Users className="h-3.5 w-3.5 text-cyan-400" />
              <span>نسل‌های ثبت‌شده</span>
            </div>
            <div className="mt-1 font-mono text-base font-extrabold text-cyan-300">
              {bonuses.activeGenerations.toLocaleString('fa-IR')}
            </div>
          </div>

          <div className="rounded-lg border border-emerald-400/25 bg-slate-950/60 p-2.5">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Landmark className="h-3.5 w-3.5 text-emerald-400" />
              <span>بناهای یادبود</span>
            </div>
            <div className="mt-1 font-mono text-base font-extrabold text-emerald-300">
              {bonuses.builtMonumentsCount.toLocaleString('fa-IR')} /{' '}
              {monuments.length.toLocaleString('fa-IR')}
            </div>
          </div>
        </div>
      </section>

      {/* 2. شجره‌نامه قهرمانان و انتقال مهارت (Hero Lineage TK-19) */}
      <section className="rounded-xl border border-slate-700/70 bg-slate-900/80 p-3.5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h4 className="flex items-center gap-1.5 text-sm font-bold text-slate-100">
            <Swords className="h-4 w-4 text-violet-400" />
            <span>شجره‌نامه قهرمانان و انتقال مهارت</span>
          </h4>
          <span className="rounded bg-violet-500/15 px-2 py-0.5 text-[11px] font-medium text-violet-300">
            رشد قدرت ارثی +۲۵٪ در هر نسل
          </span>
        </div>

        {lineage.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 text-center text-xs text-slate-400">
            هنوز قهرمانی در شجره‌نامه ثبت نشده است.
          </div>
        ) : (
          <div className="space-y-2.5">
            {lineage.map((hero) => (
              <div
                key={hero.id}
                className={`rounded-xl border p-3 transition-colors ${
                  hero.active
                    ? 'border-violet-400/50 bg-gradient-to-br from-violet-950/35 to-slate-950/80'
                    : 'border-slate-800 bg-slate-950/55 opacity-85'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-violet-400/35 bg-violet-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-violet-200">
                      نسل {hero.generation.toLocaleString('fa-IR')}
                    </span>
                    <span className="text-sm font-bold text-slate-100">{hero.nameFa}</span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        hero.active
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {hero.active ? 'فعال' : 'در تاریخ'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="rounded bg-slate-900 px-2 py-0.5 text-slate-300">
                      تولد: سال {hero.bornYear.toLocaleString('fa-IR')}
                    </span>
                    <span className="rounded border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 font-mono font-bold text-amber-300">
                      قدرت میراث: {hero.legacyPower.toLocaleString('fa-IR')}
                    </span>
                  </div>
                </div>

                <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-300">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>مهارت موروثی:</span>
                  <strong className="text-slate-100">{hero.inheritedSkillFa}</strong>
                </div>

                {hero.active && (
                  <div className="mt-3 flex flex-col gap-2 border-t border-violet-500/20 pt-2.5 sm:flex-row">
                    <input
                      type="text"
                      value={heirNameInput}
                      onChange={(e) => setHeirNameInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleInheritSubmit(hero.id);
                        }
                      }}
                      placeholder="نام وارث نسل بعد را وارد کنید..."
                      aria-label="نام وارث نسل بعد"
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-950/90 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-violet-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!heirNameInput.trim()}
                      onClick={() => handleInheritSubmit(hero.id)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                        heirNameInput.trim()
                          ? 'bg-gradient-to-r from-violet-500 to-indigo-500 text-white hover:from-violet-400 hover:to-indigo-400 shadow-sm'
                          : 'cursor-not-allowed border border-slate-800 bg-slate-800/60 text-slate-500'
                      }`}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>تربیت وارث نسل بعد</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. بناهای یادبود (Memorial Monuments) */}
      <section className="rounded-xl border border-slate-700/70 bg-slate-900/80 p-3.5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h4 className="flex items-center gap-1.5 text-sm font-bold text-slate-100">
            <Landmark className="h-4 w-4 text-emerald-400" />
            <span>بناهای یادبود</span>
          </h4>
          <span className="text-[11px] text-slate-400">
            افزایش دائمی پرستیژ و ضریب قدرت میراث
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {monuments.map((monument) => {
            const hasMaterials = safeMaterials >= monument.cost.materials;
            const hasGold = safeGold >= monument.cost.gold;
            const canAfford = hasMaterials && hasGold;

            return (
              <div
                key={monument.id}
                className={`flex flex-col justify-between rounded-xl border p-3 transition-colors ${
                  monument.built
                    ? 'border-emerald-400/50 bg-emerald-950/25'
                    : canAfford
                    ? 'border-amber-400/40 bg-slate-950/75'
                    : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h5 className="text-xs font-bold text-slate-100">{monument.nameFa}</h5>
                    {monument.built ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>
                          سال {(monument.builtYear ?? 1).toLocaleString('fa-IR')}
                        </span>
                      </span>
                    ) : (
                      <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                        ساخته‌نشده
                      </span>
                    )}
                  </div>

                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                    {monument.descriptionFa}
                  </p>

                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px]">
                    <span className="rounded border border-amber-400/25 bg-amber-500/10 px-1.5 py-0.5 text-amber-300">
                      +{monument.prestigeBonus.toLocaleString('fa-IR')} پرستیژ
                    </span>
                    <span className="rounded border border-violet-400/25 bg-violet-500/10 px-1.5 py-0.5 text-violet-300">
                      +{monument.legacyPowerBonusPercent.toLocaleString('fa-IR')}٪ قدرت میراث
                    </span>
                  </div>
                </div>

                <div className="mt-3 border-t border-slate-800/80 pt-2.5">
                  {!monument.built && (
                    <div className="mb-2 flex items-center justify-between text-[11px]">
                      <span className={hasMaterials ? 'text-cyan-300' : 'text-rose-400'}>
                        مصالح: {monument.cost.materials.toLocaleString('fa-IR')}
                      </span>
                      <span className={hasGold ? 'text-amber-300' : 'text-rose-400'}>
                        طلا: {monument.cost.gold.toLocaleString('fa-IR')}
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={monument.built || !canAfford}
                    onClick={() => onBuildMonument(monument.id)}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all ${
                      monument.built
                        ? 'cursor-default border border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                        : canAfford
                        ? 'bg-gradient-to-r from-amber-500 to-emerald-500 text-slate-950 hover:from-amber-400 hover:to-emerald-400 shadow-sm'
                        : 'cursor-not-allowed border border-slate-800 bg-slate-800/60 text-slate-500'
                    }`}
                  >
                    {monument.built ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>تکمیل شده</span>
                      </>
                    ) : (
                      <>
                        <Hammer className="h-3.5 w-3.5" />
                        <span>ساخت بنای یادبود</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. وقایع‌نگار تمدن (Live Chronicle) */}
      <section className="rounded-xl border border-slate-700/70 bg-slate-900/80 p-3.5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h4 className="flex items-center gap-1.5 text-sm font-bold text-slate-100">
            <ScrollText className="h-4 w-4 text-amber-400" />
            <span>وقایع‌نگار تمدن</span>
          </h4>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
            <BookOpen className="h-3.5 w-3.5" />
            <span>{chronicle.length.toLocaleString('fa-IR')} رویداد ثبت‌شده</span>
          </span>
        </div>

        {chronicle.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 text-center text-xs text-slate-400">
            هنوز رویدادی در وقایع‌نگار تمدن ثبت نشده است.
          </div>
        ) : (
          <div className="max-h-64 space-y-2 overflow-y-auto pl-1">
            {chronicle.map((entry) => {
              const meta = CATEGORY_META[entry.category] ?? CATEGORY_META.founding;
              return (
                <article
                  key={entry.id}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 transition-colors hover:border-slate-700"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                        سال {entry.year.toLocaleString('fa-IR')}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.labelFa}
                      </span>
                    </div>
                  </div>
                  <h5 className="mt-1.5 text-xs font-bold text-slate-100">{entry.titleFa}</h5>
                  {entry.summaryFa && (
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                      {entry.summaryFa}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default ChronicleLineagePanel;
