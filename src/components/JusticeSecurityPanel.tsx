import React from 'react';
import {
  CourtVerdictType,
  evaluateSecuritySummary,
  getFacilityUpgradeCost,
  JusticeSecurityState,
  SecurityFacilityType,
} from '../utils/justiceSecurityEngine';

export interface JusticeSecurityPanelProps {
  security: JusticeSecurityState;
  resources: { materials: number; gold: number };
  onUpgradeFacility: (facility: SecurityFacilityType) => void;
  onLaunchPursuit: (syndicateId: string) => void;
  onHoldTrial: (verdict: CourtVerdictType) => void;
}

export const JusticeSecurityPanel: React.FC<JusticeSecurityPanelProps> = ({
  security,
  resources,
  onUpgradeFacility,
  onLaunchPursuit,
  onHoldTrial,
}) => {
  const summary = evaluateSecuritySummary(security);

  const facilities: Array<{
    type: SecurityFacilityType;
    titleFa: string;
    level: number;
    effectFa: string;
  }> = [
    {
      type: 'guards',
      titleFa: 'نگهبانان شهر',
      level: security.guardLevel,
      effectFa: 'کاهش نرخ جرم و تقویت شانس تعقیب قاچاقچیان',
    },
    {
      type: 'court',
      titleFa: 'دادگاه عالی',
      level: security.courtLevel,
      effectFa: 'افزایش شاخص عدالت و درآمد جریمه‌های قضایی',
    },
    {
      type: 'prison',
      titleFa: 'زندان مرکزی',
      level: security.prisonLevel,
      effectFa: 'افزایش ظرفیت نگهداری مجرمان (+۱۵ ظرفیت در هر سطح)',
    },
  ];

  const isPrisonFull = security.inmatesCount >= security.prisonCapacity;
  const hasPendingCases = security.pendingCasesCount > 0;

  return (
    <div
      dir="rtl"
      className="w-full rounded-2xl border border-amber-500/30 bg-slate-950/90 p-4 text-slate-100 shadow-xl space-y-4"
    >
      {/* شاخص امنیت و عدالت شهری */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <div>
            <h3 className="text-base font-bold text-amber-300">شاخص امنیت و عدالت شهری</h3>
            <p className="text-xs text-slate-400">
              نظارت بر نگهبانان، پرونده‌های دادگاه، زندان مرکزی و باندهای قاچاق
            </p>
          </div>
          <span
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
              summary.statusFa === 'امن و باثبات'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : summary.statusFa === 'نیازمند گشت بیشتر'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
            }`}
          >
            {summary.statusFa}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg bg-slate-950/70 p-2.5 border border-slate-800/80">
            <div className="text-xs text-slate-400">نرخ جرم</div>
            <div className="mt-1 text-sm font-bold text-rose-300">
              {security.crimeRatePercent}%
            </div>
          </div>
          <div className="rounded-lg bg-slate-950/70 p-2.5 border border-slate-800/80">
            <div className="text-xs text-slate-400">شاخص عدالت</div>
            <div className="mt-1 text-sm font-bold text-emerald-300">
              {security.justiceScore}/100
            </div>
          </div>
          <div className="rounded-lg bg-slate-950/70 p-2.5 border border-slate-800/80">
            <div className="text-xs text-slate-400">ظرفیت زندان</div>
            <div className="mt-1 text-sm font-bold text-sky-300">
              {security.inmatesCount} / {security.prisonCapacity} ({summary.prisonOccupancyPercent}%)
            </div>
          </div>
          <div className="rounded-lg bg-slate-950/70 p-2.5 border border-slate-800/80">
            <div className="text-xs text-slate-400">خسارت سالانه قاچاق</div>
            <div className="mt-1 text-sm font-bold text-amber-300">
              {summary.totalYearlySmugglingLossGold} طلا
            </div>
          </div>
        </div>
      </div>

      {/* زیرساخت قضایی و نگهبانان */}
      <div className="space-y-2">
        <h4 className="text-sm font-bold text-slate-200">زیرساخت قضایی و نگهبانان</h4>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {facilities.map((item) => {
            const cost = getFacilityUpgradeCost(security, item.type);
            const isMaxed = item.level >= 10;
            const canAfford =
              resources.materials >= cost.materials && resources.gold >= cost.gold;

            return (
              <div
                key={item.type}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-3"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-amber-200">{item.titleFa}</span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                      سطح {item.level}/10
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{item.effectFa}</p>
                </div>

                <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <div className="text-xs text-slate-300">
                    {isMaxed ? (
                      <span className="text-emerald-400">حداکثر سطح</span>
                    ) : (
                      <span>
                        {cost.materials} مصالح • {cost.gold} طلا
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isMaxed || !canAfford}
                    onClick={() => onUpgradeFacility(item.type)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      isMaxed || !canAfford
                        ? 'cursor-not-allowed bg-slate-800 text-slate-500'
                        : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    }`}
                  >
                    ارتقا
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* دادگاه و پرونده‌های باز */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-slate-200">دادگاه و پرونده‌های باز</h4>
            <p className="text-xs text-slate-400">
              صدور حکم برای متهمان دستگیرشده جهت کاهش جرم یا تأمین بودجه
            </p>
          </div>
          <span className="rounded-lg bg-indigo-500/20 border border-indigo-500/30 px-2.5 py-1 text-xs font-bold text-indigo-300">
            پرونده‌های در نوبت: {security.pendingCasesCount}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            disabled={!hasPendingCases}
            onClick={() => onHoldTrial('fine')}
            className={`rounded-lg border px-3 py-2 text-xs font-bold transition ${
              !hasPendingCases
                ? 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-500'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
            }`}
          >
            جریمه نقدی (+{40 + security.courtLevel * 15} طلا)
          </button>

          <button
            type="button"
            disabled={!hasPendingCases || isPrisonFull}
            onClick={() => onHoldTrial('imprison')}
            className={`rounded-lg border px-3 py-2 text-xs font-bold transition ${
              !hasPendingCases || isPrisonFull
                ? 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-500'
                : 'border-sky-500/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
            }`}
          >
            حبس در زندان {isPrisonFull ? '(تکمیل ظرفیت)' : '(-۴٪ جرم)'}
          </button>

          <button
            type="button"
            disabled={!hasPendingCases}
            onClick={() => onHoldTrial('rehabilitate')}
            className={`rounded-lg border px-3 py-2 text-xs font-bold transition ${
              !hasPendingCases
                ? 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-500'
                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
            }`}
          >
            بازپروری (+۶ شاخص عدالت)
          </button>
        </div>
      </div>

      {/* باندهای زیرزمینی قاچاق و تعقیب */}
      <div className="space-y-2">
        <h4 className="text-sm font-bold text-slate-200">باندهای زیرزمینی قاچاق و تعقیب</h4>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {security.syndicates.map((syndicate) => (
            <div
              key={syndicate.id}
              className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-100">{syndicate.nameFa}</span>
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                      syndicate.active
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    }`}
                  >
                    {syndicate.active ? 'فعال' : 'متلاشی‌شده'}
                  </span>
                </div>

                <div className="text-xs text-slate-400 space-y-0.5">
                  <div>سطح تهدید: {syndicate.threatLevel}</div>
                  <div>خسارت قاچاق: {syndicate.yearlySmugglingLossGold} طلا در سال</div>
                  <div className="text-amber-300">جایزه مصادره: {syndicate.bountyGold} طلا</div>
                </div>
              </div>

              <button
                type="button"
                disabled={!syndicate.active}
                onClick={() => onLaunchPursuit(syndicate.id)}
                className={`mt-3 w-full rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  !syndicate.active
                    ? 'cursor-not-allowed bg-slate-800 text-slate-500'
                    : 'bg-rose-600 text-white hover:bg-rose-500'
                }`}
              >
                آغاز مأموریت تعقیب
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default JusticeSecurityPanel;
