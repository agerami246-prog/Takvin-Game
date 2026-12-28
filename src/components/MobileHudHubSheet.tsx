import React from 'react';
import {
  isMobileHubActionUnlocked,
  type ProgressiveUnlockEvaluation,
} from '../utils/progressiveUnlockEngine';
import type { CivilizationCyclesSnapshot } from '../utils/civilizationCyclesEngine';
import { CivilizationCyclesPulseWidget } from './CivilizationCyclesPulseWidget';

export type MobileHubSheetKind = 'city_services' | 'store_hub' | 'system_tools' | null;

export type MobileHubAction =
  | 'market'
  | 'hunter_guild'
  | 'hotel'
  | 'council_hall'
  | 'cemetery'
  | 'diplomacy'
  | 'cosmetics'
  | 'battle_pass'
  | 'rewarded_ads'
  | 'payment_packs'
  | 'referral'
  | 'save_security'
  | 'apk_release'
  | 'toggle_audio'
  | 'quick_help';

export interface MobileHudHubSheetProps {
  activeHub: MobileHubSheetKind;
  claimablePassCount: number;
  hasSecurityAlert: boolean;
  isAudioMuted: boolean;
  moralePct: number;
  securityPct: number;
  progressiveEvaluation?: ProgressiveUnlockEvaluation | null;
  civilizationCyclesSnapshot?: CivilizationCyclesSnapshot | null;
  onSelectAction: (action: MobileHubAction) => void;
  onClose: () => void;
}

export const MobileHudHubSheet: React.FC<MobileHudHubSheetProps> = ({
  activeHub,
  claimablePassCount,
  hasSecurityAlert,
  isAudioMuted,
  moralePct,
  securityPct,
  progressiveEvaluation,
  civilizationCyclesSnapshot = null,
  onSelectAction,
  onClose,
}) => {
  if (!activeHub) return null;

  const isActionUnlocked = (action: MobileHubAction): boolean => {
    if (!progressiveEvaluation) return true;
    return isMobileHubActionUnlocked(action, progressiveEvaluation);
  };

  const handleTileClick = (action: MobileHubAction) => {
    onSelectAction(action);
    onClose();
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs overscroll-contain touch-none"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-lg max-h-[82dvh] overflow-y-auto hud-scroll-isolated rounded-t-2xl border-t border-amber-500/30 bg-slate-950/95 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        {/* Drag Handle */}
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-700" />

        {/* Header */}
        <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2.5">
          <h3 className="text-base font-bold text-amber-300">
            {activeHub === 'city_services' && '🏛️ امور شهر و کاروان‌سراها'}
            {activeHub === 'store_hub' && '🛒 فروشگاه، بتل‌پس و جوایز'}
            {activeHub === 'system_tools' && '⚙️ ابزارهای سیستم و انتشار'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] h-11 w-11 items-center justify-center rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 active:scale-95 transition-colors cursor-pointer"
            aria-label="بستن"
          >
            ✕
          </button>
        </div>

        {/* City Services Morale & Security Strip */}
        {activeHub === 'city_services' && (
          <div className="mb-3 space-y-2.5">
            <div className="flex items-center justify-around rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs font-medium">
              <div className="flex items-center gap-1.5 text-emerald-300">
                <span>😊 روحیه:</span>
                <span className="font-bold">{Math.round(moralePct)}%</span>
              </div>
              <div className="h-4 w-px bg-slate-700" />
              <div className="flex items-center gap-1.5 text-sky-300">
                <span>🛡️ امنیت:</span>
                <span className="font-bold">{Math.round(securityPct)}%</span>
              </div>
            </div>
            {civilizationCyclesSnapshot && (
              <CivilizationCyclesPulseWidget snapshot={civilizationCyclesSnapshot} compact />
            )}
          </div>
        )}

        {/* 2-Column Grid of Large Touch-Friendly Tiles */}
        <div className="grid grid-cols-2 gap-2.5">
          {activeHub === 'city_services' && (
            <>
              {isActionUnlocked('market') && (
                <button
                  type="button"
                  onClick={() => handleTileClick('market')}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-right text-sm font-semibold text-slate-100 transition active:scale-95 active:border-amber-500/50"
                >
                  <span className="text-lg">🏪</span>
                  <span>بازار و فروشگاه</span>
                </button>
              )}

              {isActionUnlocked('hunter_guild') && (
                <button
                  type="button"
                  onClick={() => handleTileClick('hunter_guild')}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-right text-sm font-semibold text-slate-100 transition active:scale-95 active:border-amber-500/50"
                >
                  <span className="text-lg">⚔️</span>
                  <span>انجمن شکارچیان</span>
                </button>
              )}

              {isActionUnlocked('hotel') && (
                <button
                  type="button"
                  onClick={() => handleTileClick('hotel')}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-right text-sm font-semibold text-slate-100 transition active:scale-95 active:border-amber-500/50"
                >
                  <span className="text-lg">🏨</span>
                  <span>هتل و مهمان‌خانه</span>
                </button>
              )}

              {isActionUnlocked('council_hall') && (
                <button
                  type="button"
                  onClick={() => handleTileClick('council_hall')}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-right text-sm font-semibold text-slate-100 transition active:scale-95 active:border-amber-500/50"
                >
                  <span className="text-lg">🏛️</span>
                  <span>تالار شورا</span>
                </button>
              )}

              {isActionUnlocked('diplomacy') && (
                <button
                  type="button"
                  onClick={() => handleTileClick('diplomacy')}
                  className="col-span-2 flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-sm font-semibold text-slate-100 transition active:scale-95 active:border-amber-500/50"
                >
                  <span className="text-lg">🕊️</span>
                  <span>دیپلماسی و مکاتب</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleTileClick('cemetery')}
                className="col-span-2 flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl border border-cyan-500/35 bg-cyan-950/35 p-3.5 text-sm font-semibold text-cyan-100 transition active:scale-95 active:border-amber-400/60"
              >
                <span className="text-lg">🕯️</span>
                <span>آرامستان و آیین تدفین</span>
              </button>
            </>
          )}

          {activeHub === 'store_hub' && (
            <>
              {isActionUnlocked('cosmetics') && (
                <button
                  type="button"
                  onClick={() => handleTileClick('cosmetics')}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-right text-sm font-semibold text-slate-100 transition active:scale-95 active:border-amber-500/50"
                >
                  <span className="text-lg">✨</span>
                  <span>تزئینات ظاهری</span>
                </button>
              )}

              {isActionUnlocked('battle_pass') && (
                <button
                  type="button"
                  onClick={() => handleTileClick('battle_pass')}
                  className="relative flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-950/30 p-3.5 text-right text-sm font-semibold text-amber-200 transition active:scale-95"
                >
                  <span className="text-lg">🏆</span>
                  <span>بتل‌پس و اشتراک</span>
                  {claimablePassCount > 0 && (
                    <span className="absolute -top-1.5 -left-1.5 flex h-5 min-w-5 animate-pulse items-center justify-center rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-slate-950 shadow-md shadow-amber-500/50">
                      {claimablePassCount}
                    </span>
                  )}
                </button>
              )}

              {isActionUnlocked('rewarded_ads') && (
                <button
                  type="button"
                  onClick={() => handleTileClick('rewarded_ads')}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-right text-sm font-semibold text-slate-100 transition active:scale-95 active:border-amber-500/50"
                >
                  <span className="text-lg">🎬</span>
                  <span>جوایز اختیاری</span>
                </button>
              )}

              {isActionUnlocked('payment_packs') && (
                <button
                  type="button"
                  onClick={() => handleTileClick('payment_packs')}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-right text-sm font-semibold text-slate-100 transition active:scale-95 active:border-amber-500/50"
                >
                  <span className="text-lg">💎</span>
                  <span>بسته‌ها و پرداخت</span>
                </button>
              )}

              {isActionUnlocked('referral') && (
                <button
                  type="button"
                  onClick={() => handleTileClick('referral')}
                  className="col-span-2 flex items-center justify-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-sm font-semibold text-slate-100 transition active:scale-95 active:border-amber-500/50"
                >
                  <span className="text-lg">🤝</span>
                  <span>دعوت از دوستان</span>
                </button>
              )}
            </>
          )}

          {activeHub === 'system_tools' && (
            <>
              <button
                type="button"
                onClick={() => handleTileClick('toggle_audio')}
                className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-right text-sm font-semibold text-slate-100 transition active:scale-95 active:border-amber-500/50"
              >
                <span className="text-lg">{isAudioMuted ? '🔇' : '🔊'}</span>
                <span>{isAudioMuted ? 'صداگذاری (خاموش)' : 'صداگذاری (روشن)'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleTileClick('quick_help')}
                className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-right text-sm font-semibold text-slate-100 transition active:scale-95 active:border-amber-500/50"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold text-amber-300">
                  ؟
                </span>
                <span>راهنمای سریع ۳ ثانیه‌ای</span>
              </button>

              <button
                type="button"
                onClick={() => handleTileClick('save_security')}
                className="relative flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-right text-sm font-semibold text-slate-100 transition active:scale-95 active:border-amber-500/50"
              >
                <span className="text-lg">🔒</span>
                <span>امنیت ذخیره</span>
                {hasSecurityAlert && (
                  <span className="absolute top-2.5 left-2.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-amber-400/30" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleTileClick('apk_release')}
                className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-right text-sm font-semibold text-slate-100 transition active:scale-95 active:border-amber-500/50"
              >
                <span className="text-lg">📱</span>
                <span>انتشار APK و تست میدانی</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default MobileHudHubSheet;
