import React from 'react';
import {
  CitizenMood,
  DynamicResourceBag,
  DynamicWorldState,
  TimeOfDay,
  WeatherCondition,
} from '../utils/dynamicWorldEngine';

export interface DynamicWorldPanelProps {
  worldState: DynamicWorldState;
  resources: DynamicResourceBag;
  onAdvanceCycle: () => void;
  onHostFestival: () => void;
  onTriggerEvent: () => void;
  onResolveChoice: (choiceId: string) => void;
}

const TIME_LABELS_FA: Record<TimeOfDay, string> = {
  dawn: 'سپیده‌دم',
  day: 'روز',
  dusk: 'غروب',
  night: 'شب',
};

const WEATHER_LABELS_FA: Record<WeatherCondition, string> = {
  clear: 'آفتابی',
  rain: 'بارانی',
  storm: 'طوفانی',
  aurora: 'شفق کیهانی',
};

const MOOD_LABELS_FA: Record<CitizenMood, string> = {
  celebrating: 'در حال جشن',
  content: 'راضی',
  anxious: 'نگران',
  panicked: 'وحشت‌زده',
};

const MOOD_BADGE_CLASSES: Record<CitizenMood, string> = {
  celebrating: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  content: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  anxious: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  panicked: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
};

export const DynamicWorldPanel: React.FC<DynamicWorldPanelProps> = ({
  worldState,
  resources,
  onAdvanceCycle,
  onHostFestival,
  onTriggerEvent,
  onResolveChoice,
}) => {
  const canAffordFestival = resources.food >= 40 && resources.gold >= 60;
  const clampedMorale = Math.max(0, Math.min(100, Math.round(worldState.moraleScore || 0)));

  return (
    <div
      dir="rtl"
      className="w-full max-w-xl mx-auto rounded-2xl bg-slate-900/90 border border-slate-700/80 p-4 text-slate-100 shadow-xl space-y-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div>
          <h2 className="text-base font-bold text-amber-300">هوش مصنوعی دنیای پویا و رویدادها</h2>
          <p className="text-xs text-slate-400">
            چرخه شبانه‌روز، واکنش زنده شهروندان و زنجیره تصمیمات استراتژیک
          </p>
        </div>
        <span className="text-xs px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">
          فاز ۱۵
        </span>
      </div>

      {/* 1. Environment Card: چرخه شبانه‌روز و آب‌وهوا */}
      <section className="rounded-xl bg-slate-800/70 border border-slate-700/60 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-sky-300">چرخه شبانه‌روز و آب‌وهوا</h3>
          <button
            type="button"
            onClick={onAdvanceCycle}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white transition-colors cursor-pointer"
          >
            پیشروی چرخه
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg bg-slate-900/70 border border-slate-700/50 p-2 flex items-center justify-between">
            <span className="text-slate-400">زمان:</span>
            <span className="font-bold text-amber-200">{TIME_LABELS_FA[worldState.timeOfDay]}</span>
          </div>
          <div className="rounded-lg bg-slate-900/70 border border-slate-700/50 p-2 flex items-center justify-between">
            <span className="text-slate-400">آب‌وهوا:</span>
            <span className="font-bold text-cyan-200">{WEATHER_LABELS_FA[worldState.weather]}</span>
          </div>
        </div>
      </section>

      {/* 2. Citizen Mood Card: نبض و واکنش زنده مردم */}
      <section className="rounded-xl bg-slate-800/70 border border-slate-700/60 p-3 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-semibold text-emerald-300">نبض و واکنش زنده مردم</h3>
          <div className="flex items-center gap-2">
            {worldState.festivalTicksRemaining > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-md bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40">
                جشن فعال ({worldState.festivalTicksRemaining} نوبت)
              </span>
            )}
            <span
              className={`text-xs px-2.5 py-0.5 rounded-md border font-medium ${
                MOOD_BADGE_CLASSES[worldState.citizenMood]
              }`}
            >
              {MOOD_LABELS_FA[worldState.citizenMood]}
            </span>
          </div>
        </div>

        {/* Morale Progress Bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-slate-300">
            <span>روحیه شهروندان</span>
            <span className="font-mono font-bold">{clampedMorale}/100</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-950 overflow-hidden border border-slate-700/70">
            <div
              className="h-full bg-gradient-to-l from-emerald-400 to-teal-500 transition-all duration-300"
              style={{ width: `${clampedMorale}%` }}
            />
          </div>
        </div>

        <p className="text-xs text-slate-200 bg-slate-900/70 border border-slate-700/50 rounded-lg p-2.5 leading-relaxed">
          {worldState.reactionSummaryFa}
        </p>

        <button
          type="button"
          onClick={onHostFestival}
          disabled={!canAffordFestival}
          className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
            canAffordFestival
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
              : 'bg-slate-700/60 text-slate-400 cursor-not-allowed'
          }`}
        >
          برگزاری جشن شهری (۴۰ غذا، ۶۰ طلا)
        </button>
      </section>

      {/* 3. Active Chained Event: رویداد زنجیره‌ای هوشمند */}
      <section className="rounded-xl bg-slate-800/70 border border-slate-700/60 p-3 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-amber-300">رویداد زنجیره‌ای هوشمند</h3>
          {worldState.activeEvent ? (
            <span className="text-xs px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/40">
              مرحله {worldState.activeEvent.stage} از 3
            </span>
          ) : (
            <button
              type="button"
              onClick={onTriggerEvent}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white transition-colors cursor-pointer"
            >
              بررسی رویداد جدید
            </button>
          )}
        </div>

        {worldState.activeEvent ? (
          <div className="space-y-2.5">
            <div className="rounded-lg bg-slate-900/80 border border-amber-500/30 p-3 space-y-1">
              <div className="text-sm font-bold text-amber-200">
                {worldState.activeEvent.titleFa}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {worldState.activeEvent.descriptionFa}
              </p>
            </div>

            <div className="space-y-2">
              {worldState.activeEvent.choices.map((choice) => {
                const affordable =
                  resources.gold >= choice.costGold && resources.food >= choice.costFood;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    disabled={!affordable}
                    onClick={() => onResolveChoice(choice.id)}
                    className={`w-full text-right rounded-lg p-2.5 border transition-colors flex flex-col gap-1.5 ${
                      affordable
                        ? 'bg-slate-900/90 hover:bg-slate-800 border-slate-600 text-slate-100 cursor-pointer'
                        : 'bg-slate-900/40 border-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{choice.labelFa}</span>
                      {choice.continuesChain && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                          ادامه‌دار
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {choice.costGold > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300">
                          هزینه طلا: {choice.costGold}
                        </span>
                      )}
                      {choice.costFood > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300">
                          هزینه غذا: {choice.costFood}
                        </span>
                      )}
                      {choice.goldReward > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                          پاداش طلا: +{choice.goldReward}
                        </span>
                      )}
                      {choice.energyReward > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300">
                          انرژی: +{choice.energyReward}
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded ${
                          choice.moraleDelta >= 0
                            ? 'bg-teal-500/15 text-teal-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        روحیه: {choice.moraleDelta >= 0 ? `+${choice.moraleDelta}` : choice.moraleDelta}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            در حال حاضر رویداد زنجیره‌ای فعالی در جریان نیست.
          </p>
        )}
      </section>

      {/* 4. Recent Feed: گزارش زنده دنیای پویا */}
      <section className="rounded-xl bg-slate-800/70 border border-slate-700/60 p-3 space-y-2">
        <h3 className="text-sm font-semibold text-slate-200">گزارش زنده دنیای پویا</h3>
        <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
          {worldState.recentFeedFa.map((item, idx) => (
            <li
              key={`${idx}-${item.slice(0, 12)}`}
              className="text-xs text-slate-300 bg-slate-900/60 border border-slate-800 rounded-lg px-2.5 py-1.5"
            >
              {item}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};

export default DynamicWorldPanel;
