import React, { useEffect, useMemo, useState } from 'react';
import {
  evaluateMobilePerformanceHealth,
  formatFieldTestSummaryReport,
  getApkBuildReadinessChecklist,
  getCapacitorApkBuildStepsFa,
  type FieldTestState,
  type FieldTesterEntry,
  type MobilePerfSnapshot,
} from '../utils/apkReleaseAndFieldTestEngine';

export interface ApkReleaseAndFieldTestModalProps {
  releaseLabelFa: string;
  saveIntegrityVerified: boolean;
  fieldTestState: FieldTestState;
  onAddFieldTester: (entry: Omit<FieldTesterEntry, 'id' | 'recordedAtIso'>) => void;
  onClose: () => void;
}

type ModalTab = 'perf_apk' | 'field_test';

interface PerformanceWithMemory extends Performance {
  memory?: {
    usedJSHeapSize?: number;
  };
}

export const ApkReleaseAndFieldTestModal: React.FC<ApkReleaseAndFieldTestModalProps> = ({
  releaseLabelFa,
  saveIntegrityVerified,
  fieldTestState,
  onAddFieldTester,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('perf_apk');
  const [showBuildSteps, setShowBuildSteps] = useState<boolean>(false);

  const [fpsSample, setFpsSample] = useState<{ fps: number; avgFrameMs: number; memoryMb: number | null }>({
    fps: 60,
    avgFrameMs: 16.7,
    memoryMb: null,
  });

  // Field tester form state
  const [testerName, setTesterName] = useState<string>('');
  const [deviceModel, setDeviceModel] = useState<string>('');
  const [ftueClear, setFtueClear] = useState<boolean>(true);
  const [smoothnessScore, setSmoothnessScore] = useState<number>(5);
  const [blockerNote, setBlockerNote] = useState<string>('');
  const [copiedReport, setCopiedReport] = useState<boolean>(false);

  useEffect(() => {
    let rafId = 0;
    let frameCount = 0;
    let windowStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let lastFrame = windowStart;
    let totalFrameDelta = 0;

    const tick = (now: number) => {
      const delta = now - lastFrame;
      lastFrame = now;
      frameCount += 1;
      totalFrameDelta += delta > 0 ? delta : 16.7;

      const elapsed = now - windowStart;
      if (elapsed >= 600) {
        const currentFps = Math.round((frameCount * 1000) / elapsed);
        const avgMs = frameCount > 0 ? Number((totalFrameDelta / frameCount).toFixed(1)) : 16.7;

        let memMb: number | null = null;
        if (typeof performance !== 'undefined') {
          const perfMem = (performance as PerformanceWithMemory).memory;
          if (perfMem && typeof perfMem.usedJSHeapSize === 'number') {
            memMb = Math.round(perfMem.usedJSHeapSize / (1024 * 1024));
          }
        }

        setFpsSample({
          fps: currentFps,
          avgFrameMs: avgMs,
          memoryMb: memMb,
        });

        frameCount = 0;
        totalFrameDelta = 0;
        windowStart = now;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  const perfSnapshot: MobilePerfSnapshot = useMemo(() => {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const vw = typeof window !== 'undefined' ? window.innerWidth || 390 : 390;
    const vh = typeof window !== 'undefined' ? window.innerHeight || 844 : 844;

    return evaluateMobilePerformanceHealth({
      fps: fpsSample.fps,
      avgFrameMs: fpsSample.avgFrameMs,
      memoryUsedMb: fpsSample.memoryMb,
      devicePixelRatio: dpr,
      viewportWidth: vw,
      viewportHeight: vh,
    });
  }, [fpsSample]);

  const checklist = useMemo(
    () =>
      getApkBuildReadinessChecklist({
        saveIntegrityVerified,
        v1ScopeLocked: true,
        hasPaymentGateway: true,
        hasRewardedAds: true,
      }),
    [saveIntegrityVerified],
  );

  const buildSteps = useMemo(() => getCapacitorApkBuildStepsFa(), []);

  const handleSubmitTester = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testerName.trim() || !deviceModel.trim()) return;
    onAddFieldTester({
      testerName: testerName.trim(),
      deviceModel: deviceModel.trim(),
      ftueClear,
      smoothnessScore,
      blockerNote: blockerNote.trim(),
    });
    setTesterName('');
    setDeviceModel('');
    setFtueClear(true);
    setSmoothnessScore(5);
    setBlockerNote('');
  };

  const handleCopyReport = async () => {
    const report = formatFieldTestSummaryReport(fieldTestState, perfSnapshot);
    try {
      await navigator.clipboard?.writeText(report);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2200);
    } catch {
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2200);
    }
  };

  const testedCount = fieldTestState.entries.length;
  const targetCount = fieldTestState.targetTestersCount || 5;
  const progressPct = Math.min(100, Math.round((testedCount / targetCount) * 100));

  const thermalBadgeClasses =
    perfSnapshot.thermalRisk === 'cool'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : perfSnapshot.thermalRisk === 'warm'
        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
        : 'bg-rose-500/20 text-rose-300 border-rose-500/40';

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="انتشار APK و تست میدانی"
    >
      <div className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-slate-900 border border-slate-700/80 text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-800/90 border-b border-slate-700/70">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm sm:text-base font-bold text-white">📱 انتشار APK و تست میدانی</h2>
            <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
              {releaseLabelFa}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-700/80 hover:bg-slate-600 text-xs font-semibold text-slate-200 transition-colors"
          >
            بستن
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-2 bg-slate-900 border-b border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('perf_apk')}
            className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-bold transition-colors ${
              activeTab === 'perf_apk'
                ? 'bg-cyan-600 text-white shadow'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800'
            }`}
          >
            ⚡ پایش گوشی و بیلد APK
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('field_test')}
            className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-bold transition-colors ${
              activeTab === 'field_test'
                ? 'bg-emerald-600 text-white shadow'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800'
            }`}
          >
            🧪 تست میدانی ({testedCount}/{targetCount})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeTab === 'perf_apk' ? (
            <>
              {/* Live Mobile Telemetry */}
              <div className="rounded-xl bg-slate-800/70 border border-slate-700/70 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-300">پایش زنده فریم‌ریت و فشار حرارتی</span>
                  <span className={`px-2 py-0.5 text-[11px] font-bold rounded-md border ${thermalBadgeClasses}`}>
                    {perfSnapshot.healthLabelFa}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-slate-900/80 p-2 border border-slate-700/50">
                    <div className="text-[11px] text-slate-400">نرخ فریم (FPS)</div>
                    <div className="text-base font-extrabold text-cyan-300">{perfSnapshot.fps}</div>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 p-2 border border-slate-700/50">
                    <div className="text-[11px] text-slate-400">زمان فریم (ms)</div>
                    <div className="text-base font-extrabold text-indigo-300">{perfSnapshot.avgFrameMs}</div>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 p-2 border border-slate-700/50">
                    <div className="text-[11px] text-slate-400">حافظه / نمایش</div>
                    <div className="text-xs font-bold text-slate-200 mt-0.5">
                      {perfSnapshot.memoryUsedMb !== null
                        ? `${perfSnapshot.memoryUsedMb} MB`
                        : `${perfSnapshot.viewportWidth}×${perfSnapshot.viewportHeight}`}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-300 leading-relaxed">{perfSnapshot.recommendationFa}</p>
              </div>

              {/* 6-Item APK Readiness Checklist */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-300">چک‌لیست آمادگی انتشار APK (۶ مورد)</h3>
                <div className="space-y-1.5">
                  {checklist.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-2.5 rounded-xl bg-slate-800/50 border border-slate-700/60 px-3 py-2"
                    >
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-slate-100">{item.titleFa}</div>
                        <div className="text-[11px] text-slate-400">{item.detailFa}</div>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded text-[11px] font-bold ${
                          item.passed
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {item.passed ? '✓ آماده' : 'نیاز به بررسی'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Collapsible Capacitor Build Steps */}
              <div className="rounded-xl bg-slate-800/60 border border-slate-700/70 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowBuildSteps((prev) => !prev)}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-bold text-cyan-300 hover:bg-slate-800 transition-colors"
                >
                  <span>📦 دستورالعمل خروجی APK (Capacitor)</span>
                  <span>{showBuildSteps ? '▲' : '▼'}</span>
                </button>
                {showBuildSteps && (
                  <div className="px-3 pb-3 pt-1 border-t border-slate-700/60 space-y-1.5">
                    {buildSteps.map((step, idx) => (
                      <div key={idx} className="text-[11px] text-slate-300 leading-relaxed">
                        {step}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {/* 5-User Field Test Progress */}
              <div className="rounded-xl bg-slate-800/70 border border-slate-700/70 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-200">
                    تست‌شده توسط {testedCount} از {targetCount} کاربر جدید
                  </span>
                  <span className="text-emerald-300">{progressPct}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-950 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Add Field Tester Form */}
              <form
                onSubmit={handleSubmitTester}
                className="rounded-xl bg-slate-800/50 border border-slate-700/60 p-3 space-y-3"
              >
                <div className="text-xs font-bold text-slate-200">ثبت نتیجه تست کاربر جدید</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={testerName}
                    onChange={(e) => setTesterName(e.target.value)}
                    placeholder="نام تستر (مثلاً علی)"
                    className="min-h-[38px] rounded-lg bg-slate-900 border border-slate-700 px-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                    required
                  />
                  <input
                    type="text"
                    value={deviceModel}
                    onChange={(e) => setDeviceModel(e.target.value)}
                    placeholder="مدل گوشی (Galaxy A54 / Redmi Note 13)"
                    className="min-h-[38px] rounded-lg bg-slate-900 border border-slate-700 px-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ftueClear}
                      onChange={(e) => setFtueClear(e.target.checked)}
                      className="rounded border-slate-600 text-emerald-500 focus:ring-0"
                    />
                    <span>آیا ۵ دقیقه اول (FTUE) شفاف بود؟</span>
                  </label>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">امتیاز روانی:</span>
                    {[1, 2, 3, 4, 5].map((score) => (
                      <button
                        key={score}
                        type="button"
                        onClick={() => setSmoothnessScore(score)}
                        className={`w-7 h-7 rounded-md text-xs font-bold transition-colors ${
                          smoothnessScore === score
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-900 text-slate-400 hover:bg-slate-700'
                        }`}
                      >
                        {score}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={blockerNote}
                    onChange={(e) => setBlockerNote(e.target.value)}
                    placeholder="گره یا پیشنهاد کوتاه (اختیاری)"
                    className="flex-1 min-h-[38px] rounded-lg bg-slate-900 border border-slate-700 px-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="submit"
                    className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition-colors shrink-0"
                  >
                    ثبت بازخورد
                  </button>
                </div>
              </form>

              {/* Logged Testers List & Copy Summary Button */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300">بازخوردهای ثبت‌شده ({testedCount})</span>
                  <button
                    type="button"
                    onClick={handleCopyReport}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-xs font-bold text-cyan-300 transition-colors"
                  >
                    {copiedReport ? '✓ کپی شد' : '📋 کپی گزارش نهایی تست'}
                  </button>
                </div>

                {testedCount === 0 ? (
                  <div className="rounded-xl bg-slate-800/40 border border-slate-800 p-4 text-center text-xs text-slate-400">
                    هنوز نتیجه‌ای ثبت نشده است. APK را روی ۵ گوشی میان‌رده تست و بازخوردها را اینجا وارد کنید.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {fieldTestState.entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl bg-slate-800/60 border border-slate-700/60 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="space-y-0.5">
                          <div className="text-xs font-bold text-white">
                            {entry.testerName}{' '}
                            <span className="text-slate-400 font-normal">({entry.deviceModel})</span>
                          </div>
                          {entry.blockerNote && (
                            <div className="text-[11px] text-amber-300">نکته: {entry.blockerNote}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              entry.ftueClear
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {entry.ftueClear ? 'FTUE شفاف' : 'FTUE مبهم'}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-cyan-300 text-[11px] font-bold">
                            {entry.smoothnessScore}/5
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ApkReleaseAndFieldTestModal;
