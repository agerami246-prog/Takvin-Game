import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Flame,
  History,
  Orbit,
  ShieldAlert,
  Sparkles,
  Swords,
  Wrench,
} from 'lucide-react';
import {
  getCrisisResponseCost,
  type ActiveCrisisState,
  type CrisisHistoryEntry,
  type CrisisResourceBag,
  type CrisisResponseStrategy,
  type CrisisSeverity,
  type CrisisType,
} from '../utils/apocalypseCrisisEngine';

export interface ApocalypseCrisisPanelProps {
  activeCrisis: ActiveCrisisState | null;
  crisisHistory: CrisisHistoryEntry[];
  resources: CrisisResourceBag;
  fleetPower: number;
  onTriggerCrisis: (type: CrisisType) => void;
  onRespondToCrisis: (strategy: CrisisResponseStrategy) => void;
}

const SEVERITY_META: Record<CrisisSeverity, { labelFa: string; badgeClass: string }> = {
  warning: {
    labelFa: 'هشدار',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  critical: {
    labelFa: 'بحرانی',
    badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  },
  cataclysmic: {
    labelFa: 'فاجعه‌بار',
    badgeClass: 'bg-rose-500/25 text-rose-200 border-rose-500/50 animate-pulse',
  },
};

const STRATEGY_ITEMS: Array<{
  strategy: CrisisResponseStrategy;
  titleFa: string;
  descFa: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    strategy: 'military_strike',
    titleFa: 'حمله نظامی ناوگان',
    descFa: 'کاهش تهدید متناسب با قدرت ناوگان فضایی',
    icon: Swords,
  },
  {
    strategy: 'containment_protocol',
    titleFa: 'پروتکل مهار فنی',
    descFa: 'کاهش پایدار و بالای سطح تهدید با سپرهای مهار',
    icon: Wrench,
  },
  {
    strategy: 'emergency_evacuation',
    titleFa: 'تخلیه و پدافند اضطراری',
    descFa: 'کاهش متوسط تهدید و افزایش مهلت بقا (+۱ سال)',
    icon: ShieldAlert,
  },
];

const TRIGGER_OPTIONS: Array<{
  type: CrisisType;
  labelFa: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { type: 'void_invasion', labelFa: 'تهاجم موجودات خلأ', icon: Orbit },
  { type: 'ai_uprising', labelFa: 'طغیان هوش مصنوعی', icon: Cpu },
  { type: 'stellar_collapse', labelFa: 'فروپاشی ستاره‌ای', icon: Flame },
];

export const ApocalypseCrisisPanel: React.FC<ApocalypseCrisisPanelProps> = ({
  activeCrisis,
  crisisHistory,
  resources,
  fleetPower,
  onTriggerCrisis,
  onRespondToCrisis,
}) => {
  const isCrisisActive = Boolean(activeCrisis && activeCrisis.active);

  return (
    <div
      dir="rtl"
      className="w-full rounded-2xl border border-rose-500/30 bg-slate-950/90 p-3.5 text-slate-100 shadow-xl backdrop-blur-md space-y-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0" />
          <div>
            <h3 className="text-sm font-bold text-rose-100">
              فرماندهی بحران‌های آخرالزمانی و بقای کهکشانی
            </h3>
            <p className="text-[11px] text-slate-400">
              پایش تهدیدهای کیهانی، مدیریت عملیات مهار و آرشیو بقا
            </p>
          </div>
        </div>
        <div className="rounded-lg bg-slate-900/90 px-2.5 py-1 text-[11px] text-slate-300 border border-slate-800">
          قدرت ناوگان: <span className="font-bold text-cyan-300">{Math.max(0, Math.floor(fleetPower))}</span>
        </div>
      </div>

      {/* Section 1: Active Crisis Alert OR Section 2: Calm State */}
      {isCrisisActive && activeCrisis ? (
        <div className="rounded-xl border border-rose-500/40 bg-gradient-to-br from-rose-950/50 via-slate-900/90 to-slate-950 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                کارت بحران فعال
              </span>
              <h4 className="text-base font-extrabold text-white">{activeCrisis.nameFa}</h4>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-md border px-2 py-0.5 text-xs font-bold ${
                  SEVERITY_META[activeCrisis.severity].badgeClass
                }`}
              >
                {SEVERITY_META[activeCrisis.severity].labelFa}
              </span>
              <span className="rounded-md bg-slate-900/80 border border-slate-700 px-2 py-0.5 text-xs text-amber-300">
                مهلت: {activeCrisis.remainingYears} سال
              </span>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-slate-300">{activeCrisis.descriptionFa}</p>

          {/* Threat Progress Bar */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">سطح تهدید کیهانی</span>
              <span className="font-bold text-rose-300">{activeCrisis.threatLevel}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, activeCrisis.threatLevel))}%` }}
              />
            </div>
          </div>

          {/* 3 Strategy Action Buttons */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 pt-1">
            {STRATEGY_ITEMS.map(({ strategy, titleFa, descFa, icon: Icon }) => {
              const cost = getCrisisResponseCost(activeCrisis, strategy);
              const canAfford =
                (resources?.materials ?? 0) >= cost.materials &&
                (resources?.energy ?? 0) >= cost.energy &&
                (resources?.gold ?? 0) >= cost.gold;

              return (
                <button
                  key={strategy}
                  type="button"
                  disabled={!canAfford}
                  onClick={() => onRespondToCrisis(strategy)}
                  className={`flex flex-col justify-between rounded-xl border p-2.5 text-right transition-all ${
                    canAfford
                      ? 'border-rose-400/40 bg-slate-900/90 hover:border-rose-400 hover:bg-rose-950/40 text-slate-100'
                      : 'border-slate-800 bg-slate-900/40 text-slate-500 cursor-not-allowed opacity-65'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-xs text-rose-200">
                      <Icon className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                      <span>{titleFa}</span>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-snug">{descFa}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-1.5 text-[10px]">
                    <span className="text-slate-300">مواد: {cost.materials}</span>
                    <span className="text-cyan-300">انرژی: {cost.energy}</span>
                    <span className="text-amber-300">طلا: {cost.gold}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-400 shrink-0" />
              <div>
                <h4 className="text-xs font-bold text-emerald-200">
                  وضعیت آرامش و شبیه‌ساز بحران
                </h4>
                <p className="text-[11px] text-slate-400">
                  آسمان کهکشان در آرامش است. برای سنجش تاب‌آوری تمدن، یک چالش آخرالزمانی آغاز کنید:
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {TRIGGER_OPTIONS.map(({ type, labelFa, icon: Icon }) => (
              <button
                key={type}
                type="button"
                onClick={() => onTriggerCrisis(type)}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-rose-500/50 hover:bg-rose-950/30 hover:text-rose-200"
              >
                <Icon className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                <span>{labelFa}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Section 3: Crisis History */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
            <History className="h-3.5 w-3.5 text-slate-400" />
            <span>آرشیو بحران‌های ثبت‌شده</span>
          </div>
          <span className="text-[11px] text-slate-400">{crisisHistory.length} مورد</span>
        </div>

        {crisisHistory.length === 0 ? (
          <p className="py-2 text-center text-[11px] text-slate-500">
            هنوز هیچ بحران آخرالزمانی در تاریخ این تمدن ثبت نشده است.
          </p>
        ) : (
          <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
            {crisisHistory.map((item) => {
              const isDefeated = item.outcome === 'defeated';
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-1 rounded-lg border border-slate-800/90 bg-slate-950/70 p-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-slate-200">
                      <CheckCircle2
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isDefeated ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      />
                      <span>{item.nameFa}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          isDefeated
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {isDefeated ? 'مهار شد' : 'بقا با خسارت'}
                      </span>
                      <span className="text-[10px] text-slate-400">سال {item.resolvedYear}</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{item.summaryFa}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default ApocalypseCrisisPanel;
