import React from 'react';
import {
  AndroidReleaseState,
  ReleaseChecklistItemId,
  evaluateApkSizeBudget,
  evaluateReleaseReadiness,
} from '../utils/androidReleaseEngine';

export interface ReleaseReadinessPanelProps {
  releaseState: AndroidReleaseState;
  onToggleChecklistItem: (itemId: ReleaseChecklistItemId) => void;
  onBumpVersionCode: () => void;
}

export const ReleaseReadinessPanel: React.FC<ReleaseReadinessPanelProps> = ({
  releaseState,
  onToggleChecklistItem,
  onBumpVersionCode,
}) => {
  const readiness = evaluateReleaseReadiness(releaseState);
  const sizeReport = evaluateApkSizeBudget(releaseState.sizeBreakdown);
  const { metadata, sizeBreakdown, checklist } = releaseState;

  return (
    <div
      dir="rtl"
      className="w-full max-w-2xl mx-auto bg-slate-900/95 border border-slate-700/80 rounded-2xl p-4 text-slate-100 shadow-xl space-y-4 text-right font-sans"
    >
      {/* 1. v1.0 Launch Gate Card */}
      <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-amber-400">
              گیت انتشار نسخه ۱.۰ ({metadata.appNameFa})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 font-mono">
              {metadata.packageId} • v{metadata.versionName} (Build #{metadata.versionCode})
            </p>
          </div>

          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
              readiness.readyForV1Launch
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
            }`}
          >
            {readiness.statusFa}
          </span>
        </div>

        {/* Readiness Progress Bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-slate-300">
            <span>آمادگی کل انتشار</span>
            <span className="font-bold">
              {readiness.readinessPercent}% ({readiness.completedRequired}/{readiness.totalRequired})
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden border border-slate-700/60">
            <div
              className={`h-full transition-all duration-300 ${
                readiness.readyForV1Launch ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              style={{ width: `${readiness.readinessPercent}%` }}
            />
          </div>
        </div>

        {/* Metadata & Bump Version Code */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-700/60 text-xs text-slate-300">
          <div className="flex flex-wrap items-center gap-3">
            <span>minSdk: {metadata.minSdk}</span>
            <span>targetSdk: {metadata.targetSdk}</span>
            <span
              className={
                metadata.signedRelease ? 'text-emerald-400 font-semibold' : 'text-rose-400'
              }
            >
              {metadata.signedRelease ? 'امضا شده (Signed)' : 'امضا نشده (Unsigned)'}
            </span>
          </div>

          <button
            type="button"
            onClick={onBumpVersionCode}
            className="px-2.5 py-1 rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-white text-xs font-medium transition cursor-pointer"
          >
            افزایش شماره بیلد (+1)
          </button>
        </div>

        {/* Blockers List */}
        {readiness.blockersFa.length > 0 && (
          <div className="bg-rose-950/40 border border-rose-800/50 rounded-lg p-2.5 text-xs space-y-1">
            <div className="font-semibold text-rose-300">موانع باقی‌مانده برای انتشار:</div>
            <ul className="list-disc list-inside text-rose-200/90 space-y-0.5">
              {readiness.blockersFa.map((blocker, idx) => (
                <li key={idx}>{blocker}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* 2. APK Size Budget Section */}
      <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-sky-400">بودجه حجم APK</h3>
          <span
            className={`text-xs font-semibold ${
              sizeReport.withinBudget ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {sizeReport.totalMb} / {sizeReport.maxBudgetMb} مگابایت ({sizeReport.usagePercent}%)
          </span>
        </div>

        <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-700/60">
          <div
            className={`h-full transition-all duration-300 ${
              sizeReport.withinBudget ? 'bg-sky-500' : 'bg-rose-500'
            }`}
            style={{ width: `${sizeReport.usagePercent}%` }}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs text-slate-300 pt-1">
          <div className="bg-slate-900/70 rounded-lg p-2 border border-slate-700/50">
            <div className="text-slate-400">باندل وب</div>
            <div className="font-bold text-slate-100 mt-0.5">{sizeBreakdown.webBundleMb} MB</div>
          </div>
          <div className="bg-slate-900/70 rounded-lg p-2 border border-slate-700/50">
            <div className="text-slate-400">مدل‌ها و دارایی‌ها</div>
            <div className="font-bold text-slate-100 mt-0.5">{sizeBreakdown.assetsMb} MB</div>
          </div>
          <div className="bg-slate-900/70 rounded-lg p-2 border border-slate-700/50">
            <div className="text-slate-400">هسته Capacitor</div>
            <div className="font-bold text-slate-100 mt-0.5">
              {sizeBreakdown.capacitorNativeMb} MB
            </div>
          </div>
        </div>
      </div>

      {/* 3. Android Release Checklist Section */}
      <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 space-y-2.5">
        <h3 className="text-sm font-bold text-emerald-400">چکلیست بیلد اندروید و انتشار</h3>

        <div className="space-y-1.5">
          {checklist.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onToggleChecklistItem(item.id)}
              className={`w-full flex items-center justify-between p-2.5 rounded-lg border text-xs transition cursor-pointer ${
                item.completed
                  ? 'bg-emerald-950/30 border-emerald-700/50 text-emerald-200'
                  : 'bg-slate-900/70 border-slate-700/60 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center border text-[10px] font-bold ${
                    item.completed
                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                      : 'border-slate-500 text-transparent'
                  }`}
                >
                  ✓
                </span>
                <span className="font-medium">{item.titleFa}</span>
              </div>

              <span
                className={`px-2 py-0.5 rounded text-[11px] ${
                  item.completed
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-700/70 text-slate-400'
                }`}
              >
                {item.completed ? 'تکمیل شده' : 'در انتظار'}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ReleaseReadinessPanel;
