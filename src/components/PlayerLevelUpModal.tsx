import React, { useEffect } from 'react';
import { Award, Sparkles, X } from 'lucide-react';
import type { PlayerLevelReward } from '../data/playerLevel';

interface PlayerLevelUpModalProps {
  currentLevel: number;
  nextLevel: number;
  rewards: PlayerLevelReward;
  excessXp: number;
  nextLevelRequiredXp: number;
  onCloseAndApply: () => void;
}

export const PlayerLevelUpModal: React.FC<PlayerLevelUpModalProps> = ({
  currentLevel,
  nextLevel,
  rewards,
  excessXp,
  nextLevelRequiredXp,
  onCloseAndApply,
}) => {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseAndApply();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCloseAndApply]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start sm:items-center justify-center p-3 sm:p-5 pb-20 landscape:pb-16 bg-[#04020a]/88 backdrop-blur-md overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-level-up-title"
      onClick={onCloseAndApply}
    >
      <div
        className="relative w-full max-w-md max-h-[86dvh] my-auto overflow-y-auto overscroll-contain rounded-2xl bg-[#0e061b] border-[3px] border-[#05030a] ring-2 ring-amber-400 shadow-[8px_8px_0px_#05030a,0_24px_70px_rgba(251,191,36,0.45)]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 0%, rgba(251,191,36,0.22) 0%, transparent 58%), linear-gradient(170deg, #1b0b38 0%, #090312 100%)',
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onCloseAndApply}
          aria-label="بستن مودال ارتقای سطح"
          className="absolute top-3 left-3 z-50 w-10 h-10 min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg bg-[#05030a]/90 hover:bg-amber-400 text-amber-300 hover:text-[#05030a] border border-amber-400/60 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="p-5 sm:p-6 text-center space-y-4">
          <div className="mx-auto relative w-20 h-20 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 border-2 border-[#05030a] shadow-[0_0_32px_rgba(251,191,36,0.65)] flex items-center justify-center">
            <Award className="w-10 h-10 text-[#05030a]" aria-hidden="true" />
            <Sparkles
              className="w-5 h-5 text-white absolute -top-2 -right-2 motion-safe:animate-pulse"
              aria-hidden="true"
            />
          </div>

          <div className="space-y-1.5">
            <div
              dir="ltr"
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/60 text-xs font-black text-amber-300 tabular-nums"
            >
              <span>Lv. {currentLevel}</span>
              <span aria-hidden="true">➔</span>
              <span className="text-emerald-300">Lv. {nextLevel}</span>
            </div>

            <h2
              id="player-level-up-title"
              className="text-xl sm:text-2xl font-black text-white leading-snug"
            >
              تبریک! به لول {nextLevel.toLocaleString('fa-IR')} رسیدید
            </h2>

            <p className="text-xs sm:text-sm text-purple-200/85">
              امپراتوری شما قدرتمندتر شد! پاداش ویژه ارتقای سطح برای شما آماده است:
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-[#1a1106] border-2 border-amber-400/60 shadow-[3px_3px_0px_#05030a] flex flex-col items-center gap-1">
              <span className="text-2xl leading-none" aria-hidden="true">
                🪙
              </span>
              <div className="text-base font-black text-amber-300 tabular-nums">
                +{rewards.gold.toLocaleString('fa-IR')}
              </div>
              <div className="text-[11px] font-bold text-amber-100/80">سکه طلا</div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#071829] border-2 border-cyan-400/60 shadow-[3px_3px_0px_#05030a] flex flex-col items-center gap-1">
              <span className="text-2xl leading-none" aria-hidden="true">
                💎
              </span>
              <div className="text-base font-black text-cyan-300 tabular-nums">
                +{rewards.diamonds.toLocaleString('fa-IR')}
              </div>
              <div className="text-[11px] font-bold text-cyan-100/80">الماس</div>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-[#090414]/90 border border-purple-500/35 text-[11px] font-bold text-purple-200/90 tabular-nums">
            {excessXp > 0
              ? `✨ ${excessXp.toLocaleString('fa-IR')} XP مازاد به سطح ${nextLevel.toLocaleString('fa-IR')} منتقل می‌شود (سقف سطح بعدی: ${nextLevelRequiredXp.toLocaleString('fa-IR')} XP)`
              : `سقف تجربه سطح ${nextLevel.toLocaleString('fa-IR')}: ${nextLevelRequiredXp.toLocaleString('fa-IR')} XP`}
          </div>

          <button
            type="button"
            onClick={onCloseAndApply}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-[#05030a] border-2 border-[#05030a] font-black text-sm shadow-[4px_4px_0px_#05030a] transition-transform active:translate-y-0.5 cursor-pointer"
          >
            🎁 دریافت جایزه و ادامه
          </button>
        </div>
      </div>
    </div>
  );
};
