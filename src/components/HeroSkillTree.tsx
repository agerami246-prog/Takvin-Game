import React from 'react';
import type { HeroTrainingMode } from './HeroTraining3DViewport';

export interface HeroSkill {
  id: string;
  title: string;
  description: string;
  cost: number;
  costType: 'xp' | 'wisdom';
  icon: string;
  trainingMode: HeroTrainingMode;
}

interface HeroSkillTreeProps {
  hero: {
    id: string;
    name: string;
    xp?: number;
    unlockedSkills?: string[];
    [key: string]: any;
  };
  availableWisdom: number;
  onUnlockSkill: (skillId: string, cost: number, costType: 'xp' | 'wisdom') => void;
  onTrainingModeChange?: (mode: HeroTrainingMode) => void;
}

const SKILL_NODES: HeroSkill[] = [
  {
    id: 'crit_boost',
    title: 'ضربه بحرانی +۲۰٪',
    description: 'افزایش شانس و قدرت ضربات مرگبار قهرمان در میدان نبرد',
    cost: 100,
    costType: 'xp',
    icon: '⚔️',
    trainingMode: 'combat',
  },
  {
    id: 'gold_mine',
    title: 'فرماندهی معدن +۱۵٪ طلا',
    description: 'افزایش بهرهوری معادن و تولید سکه طلای سیاره در هر سال',
    cost: 150,
    costType: 'wisdom',
    icon: '🪙',
    trainingMode: 'workout',
  },
  {
    id: 'ancient_lore',
    title: 'دانش باستانی +۱۵٪ خرد',
    description: 'تسریع سرعت کشف فناوریها و افزایش تولید خرد تمدن',
    cost: 200,
    costType: 'wisdom',
    icon: '📜',
    trainingMode: 'study',
  },
  {
    id: 'army_shield',
    title: 'سپر دفاعی ارتش +۲۰٪',
    description: 'کاهش آسیب دریافتی قهرمان و سربازان همراه در نبردها',
    cost: 200,
    costType: 'xp',
    icon: '🛡️',
    trainingMode: 'dao',
  },
];

export const HeroSkillTree: React.FC<HeroSkillTreeProps> = ({
  hero,
  availableWisdom,
  onUnlockSkill,
  onTrainingModeChange,
}) => {
  const unlockedSkills = hero?.unlockedSkills || [];
  const currentXp = hero?.xp || 0;

  return (
    <div dir="rtl" className="w-full space-y-4 text-right font-sans">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-3 backdrop-blur-md">
        <div className="text-sm font-bold text-amber-300">
          🌳 درخت مهارت: {hero?.name || 'قهرمان'}
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="rounded-lg border border-purple-500/30 bg-purple-950/60 px-2.5 py-1 text-purple-200">
            تجربه (XP): <strong>{currentXp.toLocaleString('fa-IR')}</strong>
          </span>
          <span className="rounded-lg border border-cyan-500/30 bg-cyan-950/60 px-2.5 py-1 text-cyan-200">
            خرد سیاره: <strong>{availableWisdom.toLocaleString('fa-IR')}</strong>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {SKILL_NODES.map((skill) => {
          const isUnlocked = unlockedSkills.includes(skill.id);
          const hasEnoughResource =
            skill.costType === 'xp'
              ? currentXp >= skill.cost
              : availableWisdom >= skill.cost;

          return (
            <div
              key={skill.id}
              data-training-mode={skill.trainingMode}
              onMouseEnter={() => onTrainingModeChange?.(skill.trainingMode)}
              onFocusCapture={() => onTrainingModeChange?.(skill.trainingMode)}
              onClick={() => onTrainingModeChange?.(skill.trainingMode)}
              className={`relative flex flex-col justify-between rounded-2xl border p-4 backdrop-blur-md transition-all ${
                isUnlocked
                  ? 'border-emerald-500/50 bg-emerald-950/30 shadow-lg shadow-emerald-900/20'
                  : 'border-white/15 bg-slate-900/60 hover:border-amber-400/40'
              }`}
            >
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-lg">
                      {skill.icon}
                    </span>
                    <h4 className="text-sm font-bold text-white">{skill.title}</h4>
                  </div>

                  {isUnlocked && (
                    <span className="shrink-0 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      آزاد شده ✅
                    </span>
                  )}
                </div>

                <p className="mb-4 text-xs leading-relaxed text-slate-300">
                  {skill.description}
                </p>
              </div>

              <div className="mt-auto flex items-center justify-between border-t border-white/10 pt-3">
                <span className="text-xs text-slate-300">
                  هزینه:{' '}
                  <strong
                    className={
                      skill.costType === 'xp' ? 'text-purple-300' : 'text-cyan-300'
                    }
                  >
                    {skill.cost.toLocaleString('fa-IR')}{' '}
                    {skill.costType === 'xp' ? 'XP' : 'خرد'}
                  </strong>
                </span>

                {isUnlocked ? (
                  <span className="text-xs font-medium text-emerald-400">فعال در نبرد</span>
                ) : (
                  <button
                    type="button"
                    disabled={!hasEnoughResource}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUnlockSkill(skill.id, skill.cost, skill.costType);
                    }}
                    className={`min-h-[44px] rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                      hasEnoughResource
                        ? 'bg-gradient-to-l from-amber-500 to-orange-600 text-white shadow-md shadow-orange-600/30 hover:brightness-110 active:scale-95 cursor-pointer'
                        : 'cursor-not-allowed border border-white/10 bg-white/5 text-slate-500'
                    }`}
                  >
                    {hasEnoughResource ? 'آزادسازی مهارت' : 'منابع ناکافی 🔒'}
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

export default HeroSkillTree;
