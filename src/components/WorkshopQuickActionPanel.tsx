import React from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpCircle, Coins, DoorOpen, Sparkles, X, Zap } from 'lucide-react';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import {
  WORKSHOP_MAX_LEVEL,
  getProfessionWorkplaceCycleYieldAtLevel,
  getProfessionWorkplaceMetaFa,
  getProfessionWorkplaceUpgradeCost,
  sanitizeWorkshopLevel,
} from '../utils/mainHouseProgressionEngine';

export interface WorkshopQuickActionPanelProps {
  readonly buildingKey: string | null;
  readonly currentLevel: number;
  readonly gold: number;
  readonly energy: number;
  readonly errorMessage?: string | null;
  readonly onUpgrade: (buildingKey: string) => void;
  readonly onEnterInterior: (buildingKey: string, level: number, titleFa: string) => void;
  readonly onClose: () => void;
}

function formatYieldBadges(yieldObj: ReturnType<typeof getProfessionWorkplaceCycleYieldAtLevel>): string[] {
  const parts: string[] = [];
  if (yieldObj.goldPerCycle > 0) parts.push(`+${yieldObj.goldPerCycle.toLocaleString('fa-IR')} طلا`);
  if (yieldObj.energyRate > 0) parts.push(`+${yieldObj.energyRate.toLocaleString('fa-IR')} انرژی`);
  if (yieldObj.powerRate > 0) parts.push(`+${yieldObj.powerRate.toLocaleString('fa-IR')} توان`);
  if (yieldObj.wisdomRate > 0) parts.push(`+${yieldObj.wisdomRate.toLocaleString('fa-IR')} دانش`);
  if (yieldObj.populationRate > 0) parts.push(`+${yieldObj.populationRate.toLocaleString('fa-IR')} جمعیت`);
  if (yieldObj.waterCoveragePerCycle > 0) parts.push(`+${yieldObj.waterCoveragePerCycle.toLocaleString('fa-IR')}٪ آب`);
  return parts;
}

/**
 * Compact mobile-first RTL quick-action panel shown when tapping any built profession workshop in 3D.
 * Strictly renders:
 * 1) Current level (Lv.1..Lv.5) & per-cycle yield
 * 2) «⬆️ ارتقای کارگاه» button with balanced gold/energy cost
 * 3) «🚪 ورود به داخل کارگاه» button opening WorkshopInteriorModal
 */
export const WorkshopQuickActionPanel: React.FC<WorkshopQuickActionPanelProps> = ({
  buildingKey,
  currentLevel,
  gold,
  energy,
  errorMessage,
  onUpgrade,
  onEnterInterior,
  onClose,
}) => {
  const isOpen = Boolean(buildingKey);
  useHardwareBackDismiss(isOpen, onClose, { priority: 60 });

  if (!buildingKey || typeof document === 'undefined') {
    return null;
  }

  const safeLevel = sanitizeWorkshopLevel(currentLevel);
  const meta = getProfessionWorkplaceMetaFa(buildingKey);
  const currentYield = getProfessionWorkplaceCycleYieldAtLevel(buildingKey, safeLevel);
  const nextYield =
    safeLevel < WORKSHOP_MAX_LEVEL
      ? getProfessionWorkplaceCycleYieldAtLevel(buildingKey, safeLevel + 1)
      : null;
  const cost = getProfessionWorkplaceUpgradeCost(buildingKey, safeLevel);
  const canAfford = !cost.isMaxLevel && gold >= cost.gold && energy >= cost.energy;
  const currentBadges = formatYieldBadges(currentYield);
  const nextBadges = nextYield ? formatYieldBadges(nextYield) : [];

  return createPortal(
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`مدیریت ${meta.titleFa}`}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onClick={onClose}
      className="pointer-events-auto fixed inset-0 z-[80] bg-black/65 flex items-end sm:items-center justify-center px-3 pt-[max(env(safe-area-inset-top),16px)] pb-[max(env(safe-area-inset-bottom),16px)]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-[#0b1327] border-2 border-amber-400/60 shadow-[0_20px_50px_rgba(0,0,0,0.85)] overflow-hidden text-slate-100"
      >
        <div className="px-4 py-3 bg-[#101c38] border-b border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-black text-amber-200 truncate">
              {meta.titleFa}
            </h3>
            <p className="text-[11px] text-slate-300 truncate">
              سطح {safeLevel.toLocaleString('fa-IR')} از {WORKSHOP_MAX_LEVEL.toLocaleString('fa-IR')} · {meta.jobTitleFa}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنل کارگاه"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* 1) سطح فعلی و تولید هر چرخه */}
          <div className="rounded-xl bg-[#070f21] border border-cyan-400/30 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="text-cyan-200">تولید فعلی هر چرخه</span>
              <span className="inline-flex items-center gap-1 text-amber-300 tabular-nums">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                سطح {safeLevel.toLocaleString('fa-IR')}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {currentBadges.length > 0 ? (
                currentBadges.map((badge) => (
                  <span
                    key={badge}
                    className="rounded-lg bg-slate-800/90 border border-white/10 px-2 py-0.5 text-[11px] font-bold text-emerald-200"
                  >
                    {badge}
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-slate-400">تولید فعال در چرخه تمدن</span>
              )}
            </div>
            {nextBadges.length > 0 && (
              <p className="text-[10px] text-amber-200/85 pt-0.5">
                در سطح {(safeLevel + 1).toLocaleString('fa-IR')}: {nextBadges.join('، ')}
              </p>
            )}
          </div>

          {errorMessage && (
            <div className="rounded-xl bg-rose-950/70 border border-rose-400/50 px-3 py-2 text-[11px] font-bold text-rose-200">
              {errorMessage}
            </div>
          )}

          {/* 2) دکمه ارتقای کارگاه */}
          <button
            type="button"
            disabled={cost.isMaxLevel}
            onClick={() => onUpgrade(buildingKey)}
            className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-black flex items-center justify-between gap-2 transition-colors ${
              cost.isMaxLevel
                ? 'bg-slate-800/80 border-slate-600/60 text-amber-200/80 cursor-not-allowed'
                : canAfford
                  ? 'bg-gradient-to-l from-emerald-500 to-teal-400 hover:brightness-110 border-emerald-200/60 text-slate-950 cursor-pointer'
                  : 'bg-rose-950/60 hover:bg-rose-950/80 border-rose-400/50 text-rose-100 cursor-pointer'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <ArrowUpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {cost.isMaxLevel ? 'حداکثر سطح کارگاه (۵/۵)' : '⬆️ ارتقای کارگاه'}
              </span>
            </span>
            {!cost.isMaxLevel && (
              <span className="inline-flex items-center gap-2 text-[11px] tabular-nums shrink-0">
                <span className="inline-flex items-center gap-0.5">
                  <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                  {cost.gold.toLocaleString('fa-IR')}
                </span>
                <span className="inline-flex items-center gap-0.5">
                  <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                  {cost.energy.toLocaleString('fa-IR')}
                </span>
              </span>
            )}
          </button>

          {/* 3) دکمه ورود به داخل کارگاه */}
          <button
            type="button"
            onClick={() => onEnterInterior(buildingKey, safeLevel, meta.titleFa)}
            className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/65 text-amber-100 text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <DoorOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>🚪 ورود به داخل کارگاه</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default WorkshopQuickActionPanel;
