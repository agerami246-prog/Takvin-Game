import React, { useState } from 'react';
import { BookOpen, Dumbbell, Orbit, Swords, X, type LucideIcon } from 'lucide-react';
import type { Hero } from '../types/game';
import { createHeroVisualProfile } from '../utils/heroVisualProfile';
import { HeroSkillTree } from './HeroSkillTree';
import {
  HERO_TRAINING_MODES,
  HeroTraining3DViewport,
  type HeroTrainingMode,
} from './HeroTraining3DViewport';

const trainingModeIcons: Record<HeroTrainingMode, LucideIcon> = {
  workout: Dumbbell,
  combat: Swords,
  study: BookOpen,
  dao: Orbit,
};

interface HeroTraining3DModalProps {
  hero: Hero;
  availableWisdom: number;
  isSaving: boolean;
  feedback: { ok: boolean; text: string } | null;
  onClose: () => void;
  onUnlockSkill: (skillId: string, cost: number, costType: 'xp' | 'wisdom') => void;
}

type ModalMouseDownEvent = Pick<React.MouseEvent<HTMLDivElement>, 'target' | 'currentTarget' | 'stopPropagation'>;
type ModalPropagationEvent = Pick<React.SyntheticEvent, 'stopPropagation'>;

export function handleHeroTrainingModalMouseDown(
  event: ModalMouseDownEvent,
  onClose: () => void,
): void {
  if (event.target === event.currentTarget) onClose();
  event.stopPropagation();
}

export function stopHeroTrainingModalPropagation(event: ModalPropagationEvent): void {
  event.stopPropagation();
}

export const HeroTraining3DModal: React.FC<HeroTraining3DModalProps> = ({
  hero,
  availableWisdom,
  isSaving,
  feedback,
  onClose,
  onUnlockSkill,
}) => {
  const [mode, setMode] = useState<HeroTrainingMode>('workout');
  const visualProfile = createHeroVisualProfile(hero);

  return (
  <div
    className="fixed inset-0 z-[120] flex items-center justify-center bg-[#020809]/85 p-3 backdrop-blur-sm sm:p-6"
    onPointerDown={stopHeroTrainingModalPropagation}
    onMouseDown={(event) => handleHeroTrainingModalMouseDown(event, onClose)}
    onClick={stopHeroTrainingModalPropagation}
  >
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby="hero-training-title"
      dir="rtl"
      className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-teal-300/30 bg-[#0b181a] text-right text-white shadow-2xl shadow-black/60"
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-teal-100/10 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-amber-300/30 bg-amber-300/10 text-amber-200">
            <Dumbbell size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="hero-training-title" className="truncate text-sm font-black text-teal-50 sm:text-base">
              تالار آموزش · {hero.name}
            </h2>
            <p className="mt-0.5 text-[11px] text-teal-100/60">تمرین مهارت‌های قهرمان</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن تالار آموزش"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-teal-100/70 transition-colors hover:border-amber-300/40 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="grid min-h-0 gap-4 overflow-y-auto p-3 sm:p-5 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="space-y-3">
          <div
            role="group"
            aria-label="حالت تمرین قهرمان"
            className="flex flex-wrap gap-2"
          >
            {HERO_TRAINING_MODES.map((trainingMode) => {
              const Icon = trainingModeIcons[trainingMode.id];
              const isActive = mode === trainingMode.id;
              return (
                <button
                  key={trainingMode.id}
                  type="button"
                  aria-label={trainingMode.ariaLabel}
                  aria-pressed={isActive}
                  onClick={() => setMode(trainingMode.id)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                    isActive
                      ? 'border-amber-300/70 bg-amber-300/15 text-amber-100'
                      : 'border-teal-100/15 bg-black/20 text-teal-100/65 hover:border-teal-100/35 hover:text-teal-50'
                  }`}
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{trainingMode.label}</span>
                </button>
              );
            })}
          </div>
          <HeroTraining3DViewport heroName={hero.name} mode={mode} visualProfile={visualProfile} />
          <div className="flex items-center justify-between gap-3 border-t border-teal-100/10 pt-3 text-xs">
            <span className="text-teal-100/60">تجربه قهرمان</span>
            <strong className="text-amber-200">{Math.max(0, hero.xp ?? 0).toLocaleString('fa-IR')} XP</strong>
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          {feedback && (
            <div
              role="status"
              className={`rounded-lg border px-3 py-2 text-xs font-bold ${
                feedback.ok
                  ? 'border-emerald-300/30 bg-emerald-950/40 text-emerald-100'
                  : 'border-rose-300/30 bg-rose-950/40 text-rose-100'
              }`}
            >
              {feedback.text}
            </div>
          )}
          {isSaving && (
            <div role="status" className="rounded-lg border border-amber-300/30 bg-amber-950/30 px-3 py-2 text-xs text-amber-100">
              در حال ذخیره مهارت...
            </div>
          )}
          <HeroSkillTree
            hero={hero}
            availableWisdom={availableWisdom}
            onUnlockSkill={onUnlockSkill}
            onTrainingModeChange={setMode}
          />
        </div>
      </div>
    </section>
  </div>
  );
};

export default HeroTraining3DModal;