import React from 'react';
import {
  TARGET_ROADMAP_PHASES,
  evaluateGoldMasterSummary,
  type BalancePillarStatus,
  type DiagnosticSeverity,
  type DiagnosticSubsystem,
  type GoldMasterState,
  type ReleaseGateId,
} from '../utils/goldMasterEngine';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';

export interface GoldMasterPanelProps {
  goldMasterState: GoldMasterState;
  language?: AppLanguage;
  onRunBalanceAudit: () => void;
  onToggleGate: (gateId: ReleaseGateId) => void;
  onCertifyRelease: () => void;
  onRecordTestDiagnostic: (severity: DiagnosticSeverity) => void;
  onResolveDiagnostic: (diagnosticId: string) => void;
  onClearResolved: () => void;
}

const SUBSYSTEM_LABELS: Record<DiagnosticSubsystem, { fa: string; en: string }> =
  {
    core_sim: { fa: 'هسته شبیه‌ساز', en: 'Core Sim' },
    economy_macro: { fa: 'اقتصاد کلان', en: 'Macro Economy' },
    combat_pvp: { fa: 'نبرد و PvP', en: 'Combat & PvP' },
    online_sync: { fa: 'همگام‌سازی ابری', en: 'Online Sync' },
    rendering_ui: { fa: 'رندر و رابط کاربری', en: 'Rendering & UI' },
    localization: { fa: 'بومی‌سازی', en: 'Localization' },
  };

function getPillarColors(status: BalancePillarStatus): {
  bar: string;
  badge: string;
  labelFa: string;
  labelEn: string;
} {
  if (status === 'optimal') {
    return {
      bar: 'bg-emerald-400',
      badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
      labelFa: 'بهینه',
      labelEn: 'Optimal',
    };
  }
  if (status === 'watch') {
    return {
      bar: 'bg-amber-400',
      badge: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
      labelFa: 'نیاز به پایش',
      labelEn: 'Watch',
    };
  }
  return {
    bar: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
    labelFa: 'بحرانی',
    labelEn: 'Critical',
  };
}

function getSeverityStyles(severity: DiagnosticSeverity): {
  badge: string;
  labelFa: string;
  labelEn: string;
} {
  if (severity === 'critical') {
    return {
      badge: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
      labelFa: 'بحرانی',
      labelEn: 'Critical',
    };
  }
  if (severity === 'warning') {
    return {
      badge: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
      labelFa: 'هشدار',
      labelEn: 'Warning',
    };
  }
  return {
    badge: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    labelFa: 'اطلاعات',
    labelEn: 'Info',
  };
}

export const GoldMasterPanel: React.FC<GoldMasterPanelProps> = ({
  goldMasterState,
  language = 'fa',
  onRunBalanceAudit,
  onToggleGate,
  onCertifyRelease,
  onRecordTestDiagnostic,
  onResolveDiagnostic,
  onClearResolved,
}) => {
  const direction = getLanguageDirection(language);
  const summary = evaluateGoldMasterSummary(goldMasterState);
  const resolvedCount = goldMasterState.diagnostics.filter(
    (entry) => entry.resolved,
  ).length;
  const canCertifyNow = summary.canCertify && !goldMasterState.certified;

  const bannerTone = goldMasterState.certified
    ? 'border-amber-400/60 bg-gradient-to-br from-amber-950/60 via-slate-900/95 to-emerald-950/50'
    : summary.canCertify
      ? 'border-emerald-400/50 bg-gradient-to-br from-emerald-950/40 via-slate-900/95 to-slate-950'
      : 'border-slate-700/80 bg-gradient-to-br from-slate-900/95 via-slate-900 to-slate-950';

  const statusBadgeClass = goldMasterState.certified
    ? 'bg-amber-400/20 text-amber-200 border-amber-300/50'
    : summary.canCertify
      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
      : 'bg-amber-500/15 text-amber-300 border-amber-400/30';

  return (
    <div
      dir={direction}
      className="w-full space-y-4 text-slate-100 select-none"
    >
      {/* 1. Gold Master 2.0 Certification Banner */}
      <section
        className={`rounded-2xl border p-4 shadow-lg transition-colors ${bannerTone}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold tracking-tight text-amber-200 sm:text-lg">
                {pickLocalizedText(
                  'گواهی نسخه طلایی ۲.۰ (Gold Master)',
                  'Gold Master 2.0 Certification',
                  language,
                )}
              </h2>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${statusBadgeClass}`}
              >
                {pickLocalizedText(summary.statusFa, summary.statusEn, language)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span className="rounded bg-slate-800/90 px-2 py-0.5 font-mono text-amber-300 border border-slate-700">
                {goldMasterState.certified && goldMasterState.buildSignature
                  ? goldMasterState.buildSignature
                  : `v${goldMasterState.targetVersion}`}
              </span>
              <span className="rounded bg-slate-800/80 px-2 py-0.5 border border-slate-700/80 text-emerald-300">
                {pickLocalizedText(
                  `فازها: ${formatLocalizedNumber(goldMasterState.completedPhasesCount, language)} / ${formatLocalizedNumber(TARGET_ROADMAP_PHASES, language)}`,
                  `Phases: ${formatLocalizedNumber(goldMasterState.completedPhasesCount, language)} / ${formatLocalizedNumber(TARGET_ROADMAP_PHASES, language)}`,
                  language,
                )}
              </span>
              {goldMasterState.lastAuditYear > 0 && (
                <span className="text-slate-400">
                  {pickLocalizedText(
                    `آخرین ممیزی: سال ${formatLocalizedNumber(goldMasterState.lastAuditYear, language)}`,
                    `Last Audit: Year ${formatLocalizedNumber(goldMasterState.lastAuditYear, language)}`,
                    language,
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRunBalanceAudit}
              className="rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-100 transition hover:bg-sky-500/30 active:scale-95"
            >
              {pickLocalizedText(
                'ممیزی تعادل ۴۰ فاز',
                'Run 40-Phase Audit',
                language,
              )}
            </button>
            <button
              type="button"
              onClick={onCertifyRelease}
              disabled={!canCertifyNow}
              className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                canCertifyNow
                  ? 'border-amber-300/60 bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-md shadow-amber-500/20 hover:brightness-110 active:scale-95'
                  : 'cursor-not-allowed border-slate-700 bg-slate-800/70 text-slate-500'
              }`}
            >
              {goldMasterState.certified
                ? pickLocalizedText(
                    'نسخه طلایی ۲.۰ تأیید شده',
                    'Gold Master 2.0 Certified',
                    language,
                  )
                : pickLocalizedText(
                    'صدور گواهی نسخه طلایی ۲.۰',
                    'Certify Gold Master 2.0',
                    language,
                  )}
            </button>
          </div>
        </div>

        {/* Core KPI Strip */}
        <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
            <div className="text-[11px] text-slate-400">
              {pickLocalizedText('آمادگی انتشار', 'Readiness', language)}
            </div>
            <div className="mt-0.5 text-lg font-bold text-amber-300">
              {formatLocalizedNumber(summary.readinessPercent, language)}%
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
            <div className="text-[11px] text-slate-400">
              {pickLocalizedText('هماهنگی تعادل', 'Harmony Score', language)}
            </div>
            <div className="mt-0.5 text-lg font-bold text-emerald-300">
              {formatLocalizedNumber(summary.harmonyScore, language)}
              <span className="text-xs font-normal text-slate-400">
                /{formatLocalizedNumber(100, language)}
              </span>
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
            <div className="text-[11px] text-slate-400">
              {pickLocalizedText('پایداری بدون کرش', 'Crash-Free Rate', language)}
            </div>
            <div className="mt-0.5 text-lg font-bold text-sky-300">
              {formatLocalizedNumber(summary.crashFreeRatePercent, language)}%
            </div>
          </div>
        </div>
      </section>

      {/* 2. 6-Pillar Global Balance Matrix */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-100">
            {pickLocalizedText(
              'ماتریس تعادل جهانی ۶ ستونه',
              '6-Pillar Global Balance Matrix',
              language,
            )}
          </h3>
          <span className="text-xs text-slate-400">
            {pickLocalizedText(
              `سال‌های پایش‌شده: ${formatLocalizedNumber(goldMasterState.monitoredYears, language)}`,
              `Monitored Years: ${formatLocalizedNumber(goldMasterState.monitoredYears, language)}`,
              language,
            )}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {goldMasterState.lastBalancePillars.map((pillar) => {
            const colors = getPillarColors(pillar.status);
            return (
              <div
                key={pillar.id}
                className="rounded-xl border border-slate-800/90 bg-slate-950/70 p-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-200">
                    {pickLocalizedText(pillar.labelFa, pillar.labelEn, language)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${colors.badge}`}
                    >
                      {pickLocalizedText(colors.labelFa, colors.labelEn, language)}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-100">
                      {formatLocalizedNumber(pillar.score, language)}
                    </span>
                  </div>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${colors.bar}`}
                    style={{ width: `${Math.max(0, Math.min(100, pillar.score))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Release 2.0 Quality Gates Checklist */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-100">
            {pickLocalizedText(
              'دروازه‌های کیفی انتشار نسخه ۲.۰',
              'Release 2.0 Quality Gates Checklist',
              language,
            )}
          </h3>
          <span className="rounded-md border border-slate-700 bg-slate-950/80 px-2 py-0.5 text-xs font-semibold text-amber-300">
            {formatLocalizedNumber(summary.passedGatesCount, language)} /{' '}
            {formatLocalizedNumber(summary.totalGatesCount, language)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {goldMasterState.gates.map((gate) => (
            <button
              key={gate.id}
              type="button"
              onClick={() => onToggleGate(gate.id)}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-start text-xs transition active:scale-[0.99] ${
                gate.passed
                  ? 'border-emerald-500/35 bg-emerald-950/25 hover:bg-emerald-950/40'
                  : 'border-slate-700/80 bg-slate-950/70 hover:border-amber-400/40 hover:bg-slate-900'
              }`}
            >
              <span className="font-medium text-slate-100">
                {pickLocalizedText(gate.titleFa, gate.titleEn, language)}
              </span>
              <span
                className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                  gate.passed
                    ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                    : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                }`}
              >
                {gate.passed
                  ? pickLocalizedText('تأیید شده', 'Passed', language)
                  : pickLocalizedText('در انتظار', 'Pending', language)}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 4. Error Monitoring & Diagnostics Console */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-100">
              {pickLocalizedText(
                'کنسول پایش خطا و تشخیص زمان اجرا',
                'Error Monitoring & Diagnostics Console',
                language,
              )}
            </h3>
            <p className="text-[11px] text-slate-400">
              {pickLocalizedText(
                `خطای بحرانی باز: ${formatLocalizedNumber(summary.openCriticalCount, language)} | هشدار باز: ${formatLocalizedNumber(summary.openWarningCount, language)}`,
                `Open Critical: ${formatLocalizedNumber(summary.openCriticalCount, language)} | Open Warnings: ${formatLocalizedNumber(summary.openWarningCount, language)}`,
                language,
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onRecordTestDiagnostic('info')}
              className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-200 transition hover:bg-sky-500/25"
            >
              {pickLocalizedText('+ تست اطلاعات', '+ Test Info', language)}
            </button>
            <button
              type="button"
              onClick={() => onRecordTestDiagnostic('warning')}
              className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/25"
            >
              {pickLocalizedText('+ تست هشدار', '+ Test Warning', language)}
            </button>
            <button
              type="button"
              onClick={() => onRecordTestDiagnostic('critical')}
              className="rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-medium text-rose-200 transition hover:bg-rose-500/25"
            >
              {pickLocalizedText('+ تست بحرانی', '+ Test Critical', language)}
            </button>
            <button
              type="button"
              onClick={onClearResolved}
              disabled={resolvedCount === 0}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                resolvedCount > 0
                  ? 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-600'
              }`}
            >
              {pickLocalizedText('پاکسازی رفعشدهها', 'Clear Resolved', language)}
            </button>
          </div>
        </div>

        {goldMasterState.diagnostics.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 px-4 py-6 text-center text-xs text-slate-400">
            {pickLocalizedText(
              'هیچ رویداد یا خطایی ثبت نشده است. تمامی زیرسیستم‌ها پایدار هستند.',
              'No diagnostics recorded. All runtime subsystems are operating cleanly.',
              language,
            )}
          </div>
        ) : (
          <div className="max-h-64 space-y-2 overflow-y-auto pr-0.5">
            {goldMasterState.diagnostics.map((entry) => {
              const sev = getSeverityStyles(entry.severity);
              const sub = SUBSYSTEM_LABELS[entry.subsystem];
              return (
                <div
                  key={entry.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                    entry.resolved
                      ? 'border-slate-800/70 bg-slate-950/40 opacity-65'
                      : 'border-slate-700/80 bg-slate-950/85'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${sev.badge}`}
                      >
                        {pickLocalizedText(sev.labelFa, sev.labelEn, language)}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {pickLocalizedText(sub.fa, sub.en, language)}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {pickLocalizedText(
                          `سال ${formatLocalizedNumber(entry.year, language)}`,
                          `Year ${formatLocalizedNumber(entry.year, language)}`,
                          language,
                        )}
                      </span>
                    </div>
                    <p className="text-xs text-slate-200">
                      {pickLocalizedText(
                        entry.messageFa,
                        entry.messageEn,
                        language,
                      )}
                    </p>
                  </div>

                  {entry.resolved ? (
                    <span className="shrink-0 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] font-medium text-emerald-300">
                      {pickLocalizedText('برطرف شد', 'Resolved', language)}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onResolveDiagnostic(entry.id)}
                      className="shrink-0 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/30 active:scale-95"
                    >
                      {pickLocalizedText('رفع شد', 'Resolve', language)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default GoldMasterPanel;
