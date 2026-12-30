import React, { useState } from 'react';
import {
  X,
  Sparkles,
  Swords,
  Users,
  Globe2,
  Waves,
  Trees,
  Sun,
  Mountain,
  Sprout,
  ArrowUpCircle,
  Building2,
} from 'lucide-react';
import {
  UNIFIED_SKILL_CATALOG,
  MAX_SKILL_UPGRADE_LEVEL,
  computeSkillUpgradeCost,
  type SkillCategoryId,
  type UnifiedSkillDefinition,
} from '../utils/unifiedUpgradeEngine';
import type { PlanetaryBiomeAiState } from '../utils/biomeEcosystemAiEngine';

export interface UnifiedSkillsAndEcosystemModalProps {
  isOpen: boolean;
  onClose: () => void;
  gold: number;
  energy: number;
  skillLevels: Record<string, number>;
  onUpgradeSkill: (skill: UnifiedSkillDefinition) => void;
  onOpenBuildingsUpgrade: () => void;
  biomeAiState: PlanetaryBiomeAiState;
  initialTab?: SkillCategoryId | 'ecosystem';
}

const TAB_CONFIG: Array<{
  id: SkillCategoryId | 'ecosystem';
  labelFa: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'hero', labelFa: 'قهرمانان', Icon: Swords },
  { id: 'citizen', labelFa: 'شهروندان', Icon: Users },
  { id: 'empire', labelFa: 'تمدن و طبیعت', Icon: Globe2 },
  { id: 'ecosystem', labelFa: 'اکوسیستم زنده', Icon: Waves },
];

export const UnifiedSkillsAndEcosystemModal: React.FC<UnifiedSkillsAndEcosystemModalProps> = ({
  isOpen,
  onClose,
  gold,
  energy,
  skillLevels,
  onUpgradeSkill,
  onOpenBuildingsUpgrade,
  biomeAiState,
  initialTab = 'hero',
}) => {
  const [activeTab, setActiveTab] = useState<SkillCategoryId | 'ecosystem'>(initialTab);

  if (!isOpen) return null;

  const filteredSkills =
    activeTab === 'ecosystem'
      ? []
      : UNIFIED_SKILL_CATALOG.filter((s) => s.category === activeTab);

  const biomeList = [
    { data: biomeAiState.sea, Icon: Waves, accent: 'text-cyan-300 border-cyan-500/35 bg-cyan-950/35' },
    { data: biomeAiState.forest, Icon: Trees, accent: 'text-emerald-300 border-emerald-500/35 bg-emerald-950/35' },
    { data: biomeAiState.desert, Icon: Sun, accent: 'text-amber-300 border-amber-500/35 bg-amber-950/35' },
    { data: biomeAiState.alpine, Icon: Mountain, accent: 'text-sky-200 border-sky-400/35 bg-sky-950/35' },
    { data: biomeAiState.savanna_tundra, Icon: Sprout, accent: 'text-lime-300 border-lime-500/35 bg-lime-950/35' },
  ];

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/75 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-amber-400/35 bg-[#0c1629] text-slate-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-amber-400/20 bg-gradient-to-l from-[#122645] via-[#0e1e38] to-[#0c1629]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-amber-200">
                مرکز ارتقای مهارت‌ها و اکوسیستم آفلاین
              </h2>
              <p className="text-[11px] text-slate-300">
                طلا: <span className="text-amber-300 font-bold">{Math.floor(gold).toLocaleString('fa-IR')}</span>
                {' · '}
                انرژی: <span className="text-cyan-300 font-bold">{Math.floor(energy).toLocaleString('fa-IR')}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBuildingsUpgrade();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-teal-600/25 hover:bg-teal-600/40 border border-teal-400/40 text-teal-200 transition"
            >
              <Building2 className="w-4 h-4" />
              <span>ارتقای ساختمان‌ها</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-600/40"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="grid grid-cols-4 gap-1.5 px-4 pt-3 pb-2 bg-[#0a1324]">
          {TAB_CONFIG.map(({ id, labelFa, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border transition ${
                  active
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-200 shadow-inner'
                    : 'bg-slate-900/70 border-slate-700/50 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{labelFa}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {activeTab !== 'ecosystem' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredSkills.map((skill) => {
                const lvl = Math.max(0, Math.min(MAX_SKILL_UPGRADE_LEVEL, skillLevels[skill.id] ?? 0));
                const cost = computeSkillUpgradeCost(skill, lvl);
                const canAfford = !cost.isMaxLevel && gold >= cost.gold && energy >= cost.energy;
                const currentBonus = lvl * skill.bonusPerLevelPct;

                return (
                  <div
                    key={skill.id}
                    className="rounded-2xl border border-slate-700/70 bg-slate-900/75 p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <h3 className="text-sm font-extrabold text-amber-100">{skill.titleFa}</h3>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/25 border border-indigo-400/40 text-indigo-200">
                          سطح {lvl} / {MAX_SKILL_UPGRADE_LEVEL}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{skill.descriptionFa}</p>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-teal-300 font-semibold">
                        <span>اثر فعلی: +{currentBonus}% {skill.bonusMetricFa}</span>
                        {!cost.isMaxLevel && (
                          <span className="text-amber-300">
                            سطح بعد: +{(lvl + 1) * skill.bonusPerLevelPct}%
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={cost.isMaxLevel || !canAfford}
                      onClick={() => onUpgradeSkill(skill)}
                      className={`w-full py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition ${
                        cost.isMaxLevel
                          ? 'bg-emerald-900/40 border border-emerald-500/35 text-emerald-300 cursor-default'
                          : canAfford
                            ? 'bg-gradient-to-l from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-md'
                            : 'bg-slate-800/80 border border-slate-700 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <ArrowUpCircle className="w-4 h-4 shrink-0" />
                      {cost.isMaxLevel ? (
                        <span>حداکثر سطح تکمیل شد</span>
                      ) : (
                        <span>
                          ارتقا به سطح {cost.nextLevel} ({cost.gold.toLocaleString('fa-IR')} طلا · {cost.energy.toLocaleString('fa-IR')} انرژی)
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-2xl border border-teal-500/35 bg-teal-950/30 p-3 flex items-center justify-between">
                <div>
                  <div className="text-sm font-extrabold text-teal-200">
                    هوش مصنوعی آفلاین اکوسیستم سیاره فعال است
                  </div>
                  <div className="text-xs text-slate-300">
                    زنجیره غذایی دریا، جنگل، بیابان، کوهستان و دشت به‌صورت لحظه‌ای و بدون اینترنت شبیه‌سازی می‌شود.
                  </div>
                </div>
                <div className="text-center px-3 py-1.5 rounded-xl bg-teal-500/20 border border-teal-400/40">
                  <div className="text-[10px] text-teal-200">سلامت کل</div>
                  <div className="text-lg font-black text-teal-300">
                    {biomeAiState.overallBiodiversity}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {biomeList.map(({ data, Icon, accent }) => (
                  <div key={data.id} className={`rounded-2xl border p-3 ${accent}`}>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2 font-extrabold text-sm">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{data.nameFa}</span>
                      </div>
                      <span className="text-xs font-black">{data.biodiversityScore}%</span>
                    </div>
                    <div className="text-[11px] text-slate-200 mb-2">
                      وضعیت هوشمند فعلی: <span className="font-bold text-amber-200">{data.activityLabelFa}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[10px] text-slate-200">
                      <div className="rounded-lg bg-slate-950/45 px-2 py-1 text-center">
                        پوشش گیاهی: {Math.round(data.floraBiomass)}
                      </div>
                      <div className="rounded-lg bg-slate-950/45 px-2 py-1 text-center">
                        جمعیت طعمه: {Math.round(data.preyIndex)}
                      </div>
                      <div className="rounded-lg bg-slate-950/45 px-2 py-1 text-center">
                        شکارچیان: {Math.round(data.predatorIndex)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
