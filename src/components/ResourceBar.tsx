import React, { useEffect, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import {
  ECONOMY_RESOURCE_LABELS_FA,
  type EconomyHealthStatus,
  type EconomyHealthSummary,
  type EconomyResourceRates,
} from '../utils/economyEngine';
import { BATTLE_ENERGY_CONFIG, getBattleEnergyCost } from '../utils/rpgProgression';
import { ContextTooltip } from './ContextTooltip';

interface ResourceBarProps {
  battleEnergy: number;
  maxBattleEnergy?: number;
  gold: number;
  diamonds: number;
  economyHealth?: EconomyHealthSummary;
  economyRates?: EconomyResourceRates;
  className?: string;
}

const TOOLTIP_SEEN_KEY = 'takvin_economy_tooltip_seen';

const HEALTH_BADGE_STYLES: Record<
  EconomyHealthStatus,
  { container: string; dot: string; text: string }
> = {
  booming: {
    container: 'bg-emerald-950/90 border-emerald-400/75 text-emerald-100 hover:border-emerald-300',
    dot: 'bg-emerald-400',
    text: 'text-emerald-300',
  },
  stable: {
    container: 'bg-sky-950/90 border-sky-400/70 text-sky-100 hover:border-sky-300',
    dot: 'bg-sky-400',
    text: 'text-sky-300',
  },
  strained: {
    container: 'bg-amber-950/90 border-amber-400/80 text-amber-100 hover:border-amber-300',
    dot: 'bg-amber-400',
    text: 'text-amber-300',
  },
  crisis: {
    container: 'bg-rose-950/90 border-rose-500/85 text-rose-100 hover:border-rose-300',
    dot: 'bg-rose-400 animate-pulse',
    text: 'text-rose-300',
  },
};

function formatSignedRateFa(value: number): string {
  const rounded = Math.round(value);
  const formatted = Math.abs(rounded).toLocaleString('fa-IR');
  if (rounded > 0) return `+${formatted}`;
  if (rounded < 0) return `-${formatted}`;
  return '۰';
}

const ResourceBarComponent: React.FC<ResourceBarProps> = ({
  battleEnergy,
  maxBattleEnergy = BATTLE_ENERGY_CONFIG.maxEnergy,
  gold,
  diamonds,
  economyHealth,
  economyRates,
  className = '',
}) => {
  const [isTooltipOpen, setIsTooltipOpen] = useState(false);
  const [hasSeenTooltip, setHasSeenTooltip] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(TOOLTIP_SEEN_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!isTooltipOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsTooltipOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTooltipOpen]);

  const handleToggleTooltip = () => {
    setIsTooltipOpen((prev) => !prev);
    if (!hasSeenTooltip) {
      setHasSeenTooltip(true);
      try {
        window.localStorage.setItem(TOOLTIP_SEEN_KEY, '1');
      } catch {
        // Ignore storage restrictions
      }
    }
  };

  const isLowEnergy = battleEnergy <= BATTLE_ENERGY_CONFIG.lowEnergyThreshold;
  const isLowGold = gold < 500;
  const isLowDiamonds = diamonds < 5;
  const battleEntryCost = getBattleEnergyCost('arena');

  return (
    <div
      role="region"
      aria-label="نوار منابع بازی"
      className={`sticky top-0 z-40 w-full border-b-2 border-amber-400/35 bg-[#070b18]/95 backdrop-blur-xl shadow-[0_6px_24px_rgba(0,0,0,0.6)] ${className}`}
    >
      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2 relative">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* ⚡ انرژی */}
            <ContextTooltip
              title="انرژی نبرد (Battle Energy)"
              costText={`${battleEnergy.toLocaleString('fa-IR')} / ${maxBattleEnergy.toLocaleString('fa-IR')}`}
              benefitText={`برای شروع نبرد در آرنا و حمله به سیارات رقبا مصرف می‌شود (${battleEntryCost.toLocaleString('fa-IR')} انرژی در هر نبرد).`}
              detailText={`شارژ خودکار: هر ${BATTLE_ENERGY_CONFIG.regenIntervalMinutes.toLocaleString('fa-IR')} دقیقه +${BATTLE_ENERGY_CONFIG.regenAmountPerInterval.toLocaleString('fa-IR')} واحد یا شارژ کامل با ${BATTLE_ENERGY_CONFIG.refillDiamondCost.toLocaleString('fa-IR')} الماس`}
              placement="bottom"
              align="start"
            >
              <button
                type="button"
                onClick={handleToggleTooltip}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border-2 text-xs font-black tabular-nums transition-colors cursor-pointer shadow-[2px_2px_0px_#040207] ${
                  isLowEnergy
                    ? 'bg-rose-950/90 border-rose-500/80 text-rose-100'
                    : 'bg-[#161006] border-amber-400/65 text-amber-100 hover:border-amber-300'
                }`}
              >
                <span aria-hidden="true">⚡</span>
                <span className="text-[11px] opacity-85">انرژی:</span>
                <span
                  dir="ltr"
                  className={`font-black ${isLowEnergy ? 'text-rose-400' : 'text-amber-300'}`}
                >
                  {battleEnergy.toLocaleString('fa-IR')}/{maxBattleEnergy.toLocaleString('fa-IR')}
                </span>
              </button>
            </ContextTooltip>

            {/* 🪙 سکه طلا */}
            <ContextTooltip
              title="سکه طلا (Gold Coins)"
              costText={`موجودی: 🪙 ${gold.toLocaleString('fa-IR')}`}
              benefitText="برای ساخت خانه (+۵۰ سقف جمعیت)، نانوایی و مزرعه (غذا و انرژی سیاره)، سربازخانه و آزمایشگاه استفاده می‌شود."
              detailText="منبع دریافت: مالیات جمعیت، پیروزی در نبرد و لول‌آپ بازیکن"
              placement="bottom"
              align="center"
            >
              <button
                type="button"
                onClick={handleToggleTooltip}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border-2 text-xs font-black tabular-nums transition-colors cursor-pointer shadow-[2px_2px_0px_#040207] ${
                  isLowGold
                    ? 'bg-rose-950/90 border-rose-500/80 text-rose-100'
                    : 'bg-[#1b1405] border-yellow-400/70 text-yellow-100 hover:border-yellow-300'
                }`}
              >
                <span aria-hidden="true">🪙</span>
                <span className="text-[11px] opacity-85">سکه طلا:</span>
                <span className={`font-black ${isLowGold ? 'text-rose-400' : 'text-yellow-300'}`}>
                  {gold.toLocaleString('fa-IR')}
                </span>
              </button>
            </ContextTooltip>

            {/* 💎 الماس */}
            <ContextTooltip
              title="الماس کهکشانی (Diamonds)"
              costText={`موجودی: 💎 ${diamonds.toLocaleString('fa-IR')}`}
              benefitText="برای ساخت آزمایشگاه، ارتقای فوری قهرمانان، ساخت سفینه کهکشانی و شارژ انرژی نبرد کاربرد دارد."
              detailText="منبع دریافت: ماموریت‌های روزانه، لول‌آپ بازیکن و غارت PvP"
              placement="bottom"
              align="end"
            >
              <button
                type="button"
                onClick={handleToggleTooltip}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border-2 text-xs font-black tabular-nums transition-colors cursor-pointer shadow-[2px_2px_0px_#040207] ${
                  isLowDiamonds
                    ? 'bg-rose-950/90 border-rose-500/80 text-rose-100'
                    : 'bg-[#081a2e] border-cyan-400/70 text-cyan-100 hover:border-cyan-300'
                }`}
              >
                <span aria-hidden="true">💎</span>
                <span className="text-[11px] opacity-85">الماس:</span>
                <span className={`font-black ${isLowDiamonds ? 'text-rose-400' : 'text-cyan-300'}`}>
                  {diamonds.toLocaleString('fa-IR')}
                </span>
              </button>
            </ContextTooltip>

            {/* شاخص فشرده سلامت اقتصاد چرخه‌ای */}
            {economyHealth && (
              <ContextTooltip
                title={economyHealth.labelFa}
                costText={`بهره‌وری زنجیره: ${economyHealth.overallEfficiencyPercent.toLocaleString('fa-IR')}٪`}
                benefitText={economyHealth.descriptionFa}
                detailText={
                  economyRates
                    ? `تراز سالانه · ${ECONOMY_RESOURCE_LABELS_FA.energy}: ${formatSignedRateFa(economyRates.netRate.energy)} | ${ECONOMY_RESOURCE_LABELS_FA.population}: ${formatSignedRateFa(economyRates.netRate.population)} | ${ECONOMY_RESOURCE_LABELS_FA.gold}: ${formatSignedRateFa(economyRates.netRate.gold)}`
                    : undefined
                }
                placement="bottom"
                align="end"
              >
                <button
                  type="button"
                  onClick={handleToggleTooltip}
                  aria-label={`وضعیت اقتصاد: ${economyHealth.labelFa}`}
                  className={`min-h-[40px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border-2 text-xs font-black tabular-nums transition-colors cursor-pointer shadow-[2px_2px_0px_#040207] ${HEALTH_BADGE_STYLES[economyHealth.status].container}`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full shrink-0 ${HEALTH_BADGE_STYLES[economyHealth.status].dot}`}
                  />
                  <span className={HEALTH_BADGE_STYLES[economyHealth.status].text}>
                    {economyHealth.shortLabelFa}
                  </span>
                </button>
              </ContextTooltip>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleTooltip}
            aria-expanded={isTooltipOpen}
            aria-label="راهنمای اقتصاد بازی"
            className={`min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              !hasSeenTooltip
                ? 'bg-amber-400/20 border-amber-400 text-amber-200 animate-pulse'
                : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-300'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>راهنمای منابع</span>
          </button>
        </div>

        {isTooltipOpen && (
          <div
            role="tooltip"
            className="mt-2 p-3 sm:p-3.5 rounded-xl bg-[#140a29] border-2 border-amber-400/85 text-xs sm:text-sm text-amber-50 shadow-[4px_4px_0px_#040207] flex items-start justify-between gap-3"
          >
            <p className="leading-relaxed font-bold">
              سکه طلا از جمعیت و نبرد به دست می‌آید و برای ارتقا استفاده می‌شود. الماس را می‌توانید با تکمیل ماموریت‌ها یا از فروشگاه پاپکو تحریر بخرید.
            </p>
            <button
              type="button"
              onClick={() => setIsTooltipOpen(false)}
              aria-label="بستن راهنمای منابع"
              className="relative z-50 w-9 h-9 min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg bg-[#05030a] hover:bg-amber-400 text-amber-300 hover:text-[#05030a] border border-amber-400/50 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export const ResourceBar = React.memo(ResourceBarComponent);
ResourceBar.displayName = 'ResourceBar';
