import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Hammer,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { CrisisChoice, CrisisEvent } from '../data/crisisDeck';
import type { Colony, PlanetResources, ResourceKey, SeedSkin } from '../types/game';
import {
  computeCrisisChoiceStrategyPreview,
  formatCrisisRemainingMmSs,
  type ActiveTangibleCrisis,
} from '../utils/realTimeCrisisLifecycleEngine';
import { IranShahrPortraitBadge } from './IranShahrPortraitBadge';

const HEALTH_CRISIS_PATTERN = /بیماری|طاعون|وبا|درمان|سلامت|پزشک|فراگیر|قحطی|plague|disease|famine|epidemic/i;

interface CrisisModalProps {
  crisis: CrisisEvent;
  activeCrisisState?: ActiveTangibleCrisis | null;
  nowMs?: number;
  gold?: number;
  resources: PlanetResources;
  colonies: Colony[];
  seedSkin: SeedSkin;
  prefersReducedMotion?: boolean;
  onResolve: (choice: CrisisChoice, side?: 'left' | 'right') => void;
  onEmergencyMitigate?: () => void;
  onClose?: () => void;
}

const RESOURCE_KEYS: ResourceKey[] = ['energy', 'population', 'power', 'wisdom'];

export const CrisisModal: React.FC<CrisisModalProps> = ({
  crisis,
  activeCrisisState = null,
  nowMs = Date.now(),
  gold = 0,
  resources,
  colonies,
  seedSkin,
  prefersReducedMotion = false,
  onResolve,
  onEmergencyMitigate,
  onClose,
}) => {
  const isForewarning = activeCrisisState?.phase === 'forewarning';
  const chosenSide = activeCrisisState?.chosenStrategyId;
  const mitigationProgress = Math.max(
    0,
    Math.min(100, Math.round(activeCrisisState?.mitigationProgress ?? 0)),
  );
  const remainingLabel = activeCrisisState
    ? formatCrisisRemainingMmSs(activeCrisisState.phaseEndsAtMs, nowMs)
    : '۱۵:۰۰';

  const energyLossPct = activeCrisisState
    ? Math.max(0, Math.round((1 - activeCrisisState.economyImpact.energyRateMultiplier) * 100))
    : 0;
  const popLossPct = activeCrisisState
    ? Math.max(
        0,
        Math.round((1 - activeCrisisState.economyImpact.populationGrowthMultiplier) * 100),
      )
    : 0;
  const moralePenalty = activeCrisisState
    ? Math.max(0, Math.round(activeCrisisState.economyImpact.moralePenalty))
    : 0;

  const emergencyEnergyCost = Math.min(25, Math.max(5, Math.floor(resources.energy * 0.15)));
  const emergencyGoldCost = Math.min(30, Math.max(0, Math.floor(gold * 0.1)));
  const isEmergencyAffordable =
    resources.energy >= emergencyEnergyCost && gold >= emergencyGoldCost;

  const renderChoiceEffects = (choice: CrisisChoice) => {
    const entries = RESOURCE_KEYS.filter(
      (key) => typeof choice.effects[key] === 'number' && choice.effects[key] !== 0,
    );

    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
        {entries.map((key) => {
          const delta = choice.effects[key] ?? 0;
          const variable = seedSkin.variables[key];
          return (
            <span key={key} className="inline-flex items-center gap-1">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: variable.color }}
                aria-hidden="true"
              />
              <span className="text-purple-100">{variable.name}</span>
              <span className={delta > 0 ? 'text-emerald-300 font-bold' : 'text-rose-400 font-bold'}>
                {delta > 0 ? `+${delta}` : delta}
              </span>
            </span>
          );
        })}
      </div>
    );
  };

  const renderChoiceCard = (
    choice: CrisisChoice,
    side: 'left' | 'right',
    sideLabel: string,
  ) => {
    const req = choice.requireResource;
    const preview = computeCrisisChoiceStrategyPreview(crisis, side, resources);
    const isChosen = chosenSide === side;
    const isAnotherChosen = Boolean(chosenSide && chosenSide !== side);
    const damageReductionPct = Math.max(0, Math.round((1 - preview.severityMultiplier) * 100));

    return (
      <button
        type="button"
        disabled={Boolean(chosenSide)}
        onClick={() => onResolve(choice, side)}
        className={`w-full min-h-[44px] text-right p-4 rounded-xl border-2 shadow-[4px_4px_0px_#05030a] flex flex-col justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
          prefersReducedMotion ? '' : 'transition-all'
        } ${
          isChosen
            ? 'bg-[#132924] border-emerald-400 ring-2 ring-emerald-400/70'
            : isAnotherChosen
              ? 'bg-[#0e071a] border-[#05030a] opacity-55 cursor-not-allowed'
              : 'bg-[#110622] hover:bg-[#1c0b38] border-[#05030a] ring-1 ring-rose-500/45 hover:ring-amber-400 cursor-pointer'
        }`}
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-amber-300">{sideLabel}</span>
            <span className="text-[11px] text-purple-200/80">{choice.strategyHint}</span>
          </div>
          <div className="text-sm sm:text-base font-extrabold text-white leading-snug">
            {choice.label}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-bold tabular-nums">
            <span className="text-emerald-300">
              +{preview.progressBoost.toLocaleString('fa-IR')}٪ پیشرفت مهار
            </span>
            <span aria-hidden="true" className="text-white/35">
              ·
            </span>
            <span className="text-sky-300">
              کاهش شدت خسارت تا {damageReductionPct.toLocaleString('fa-IR')}٪
            </span>
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-purple-500/25">
          {renderChoiceEffects(choice)}

          {req && (
            <div
              className={`text-[11px] font-bold px-2.5 py-1 rounded-md border tabular-nums ${
                preview.meetsRequirement
                  ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                  : 'bg-rose-950/80 border-rose-500/70 text-rose-200'
              }`}
            >
              شرط حداکثر اثر: {seedSkin.variables[req.key].name} حداقل {req.min} (فعلی:{' '}
              {resources[req.key]}) {preview.meetsRequirement ? '· آماده' : '· اثر جزئی'}
            </div>
          )}

          <div className="text-[11px] text-rose-200/90 leading-relaxed flex items-start gap-1.5">
            {isChosen ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>
              {isChosen
                ? 'این راهبرد هم‌اکنون در حال اجرا است؛ برای رسیدن به ۱۰۰٪ از اقدام اضطراری یا ساخت‌وساز در شهر استفاده کنید.'
                : choice.warningText}
            </span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-5 pb-20 landscape:pb-16 bg-[#05030a]/85 backdrop-blur-sm overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crisis-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[86dvh] my-auto overflow-y-auto overscroll-contain bg-[#120416] border-[3px] border-[#05030a] ring-2 ring-rose-500/85 rounded-2xl shadow-[8px_8px_0px_#05030a,0_24px_64px_rgba(225,29,72,0.5)]"
        style={{
          backgroundImage:
            'radial-gradient(rgba(244, 63, 94, 0.12) 1px, transparent 1px), linear-gradient(165deg, #27071a 0%, #090312 100%)',
          backgroundSize: '10px 10px, 100% 100%',
        }}
      >
        <div className="px-4 sm:px-6 py-3.5 bg-[#2c081c] border-b-2 border-rose-500/55 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {HEALTH_CRISIS_PATTERN.test(
              `${crisis.title} ${crisis.severityLabel} ${crisis.description}`,
            ) ? (
              <IranShahrPortraitBadge
                portraitId="gundishapur_sage"
                altFa="حکیم درمانگاه جندی‌شاپور"
                size="sm"
                shape="circle"
                fallbackEmblem={
                  <ShieldAlert className="w-5 h-5 text-emerald-200" aria-hidden="true" />
                }
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-rose-950 border-2 border-rose-400 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-rose-300" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold text-rose-300 tabular-nums">
                {isForewarning ? 'هشدار اولیه: زمان آماده‌سازی' : 'آشوب فعال در شهر'} ·{' '}
                {crisis.severityLabel} · سال {crisis.triggeredAtYear}
              </div>
              <h2
                id="crisis-modal-title"
                className="text-base sm:text-lg font-extrabold text-white truncate"
              >
                دفاع شهر
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-200 tabular-nums whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
              <span>{remainingLabel}</span>
            </span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن دفاع شهر و بازگشت به شهر"
                className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-100 inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          <div className="p-4 rounded-xl bg-[#0b0313]/90 border-2 border-rose-500/45 shadow-[4px_4px_0px_#05030a] space-y-2.5">
            <h3 className="text-base sm:text-lg font-extrabold text-amber-200 leading-snug">
              {crisis.title}
            </h3>
            <p className="text-xs sm:text-sm text-rose-100/95 leading-relaxed">
              {crisis.description}
            </p>

            {/* نوار پیشرفت مهار بحران (۰ تا ۱۰۰ درصد) */}
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                <span className="text-emerald-300 inline-flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>پیشرفت مهار بحران</span>
                </span>
                <span className="text-white">{mitigationProgress.toLocaleString('fa-IR')}٪</span>
              </div>
              <div
                className="w-full h-2.5 rounded-full bg-black/60 border border-white/15 overflow-hidden"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={mitigationProgress}
              >
                <div
                  className={`h-full rounded-full bg-gradient-to-l from-emerald-400 to-amber-300 ${
                    prefersReducedMotion ? '' : 'transition-[width] duration-300'
                  }`}
                  style={{ width: `${mitigationProgress}%` }}
                />
              </div>

              {isForewarning ? (
                <div className="text-[11px] text-amber-200/90">
                  در فاز پیش‌نگری هنوز افت تولیدی به شهر وارد نشده است. همین حالا راهبرد را انتخاب
                  یا در شهر ساخت‌وساز کنید.
                </div>
              ) : (
                <div className="text-[11px] text-rose-200/90 tabular-nums">
                  اثر زنده کنونی روی شهر: تولید انرژی -{energyLossPct.toLocaleString('fa-IR')}٪ ·
                  رشد جمعیت -{popLossPct.toLocaleString('fa-IR')}٪ · افت روحیه -
                  {moralePenalty.toLocaleString('fa-IR')}
                </div>
              )}
            </div>
          </div>

          {/* خلاصه وضعیت فعلی امپراتوری */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs tabular-nums">
            {RESOURCE_KEYS.map((key) => (
              <div
                key={key}
                className="p-2.5 rounded-lg bg-[#160a2b] border border-purple-500/35"
              >
                <div className="text-[10px] text-purple-300/80 truncate">
                  {seedSkin.variables[key].name}
                </div>
                <div className="text-sm font-extrabold text-white mt-0.5">
                  {resources[key]}
                </div>
              </div>
            ))}
            <div className="col-span-2 sm:col-span-1 p-2.5 rounded-lg bg-[#160a2b] border border-purple-500/35">
              <div className="text-[10px] text-purple-300/80">مستعمرات فعال</div>
              <div className="text-sm font-extrabold text-amber-300 mt-0.5">
                {colonies.length}
              </div>
            </div>
          </div>

          {/* انتخاب راهبرد مقابله */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {renderChoiceCard(crisis.rightChoice, 'right', 'راهبرد مقابله اول (حفاظتی)')}
            {renderChoiceCard(crisis.leftChoice, 'left', 'راهبرد مقابله دوم (ریسکی)')}
          </div>

          {/* اقدام اضطراری ستاد + راهنمای اقدامات درون شهر */}
          <div className="p-3.5 rounded-xl bg-[#160a2b]/90 border border-emerald-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-extrabold text-emerald-200 inline-flex items-center gap-1.5">
                <Hammer className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                <span>آرام‌سازی شهر با ساخت‌وساز و تدبیر</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                ساخت بنا (+۲۵٪)، فرمان بزرگان (+۲۲٪)، ساخت شوشتر/بنای تاریخی (+۳۵٪)
                یا یاری‌رسانی فوری (+۲۰٪) آرامش شهر را به ۱۰۰٪ می‌رساند.
              </p>
            </div>

            {onEmergencyMitigate && (
              <button
                type="button"
                onClick={onEmergencyMitigate}
                className={`min-w-[44px] min-h-[44px] px-4 py-2.5 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 ${
                  isEmergencyAffordable
                    ? 'bg-emerald-500 hover:bg-emerald-400 border-emerald-300 text-slate-950'
                    : 'bg-amber-500/90 hover:bg-amber-400 border-amber-300 text-slate-950'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {isEmergencyAffordable
                    ? `یاری‌رسانی فوری (+۲۰٪ · ${emergencyEnergyCost} انرژی)`
                    : 'گسیل نیرو و منابع (+۲۰٪)'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
