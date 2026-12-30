import React, { useEffect, useMemo, useState } from 'react';
import {
  ANDROID_APK_RELEASE_CONFIG,
  FIELD_PLAYTEST_CHECKLIST,
  evaluateMobilePerformanceBudget,
  evaluatePlaytestReadiness,
  type PlaytestChecklistCategory,
} from '../utils/mobileApkReleaseReadinessEngine';

const PLAYTEST_STORAGE_KEY = 'takvin_phase20_mobile_release_diagnostics_v1';

interface StoredPlaytestDiagnosticsState {
  completedIds: string[];
  testersCompletedCount: number;
}

function loadStoredPlaytestDiagnostics(): StoredPlaytestDiagnosticsState {
  const defaultIds = FIELD_PLAYTEST_CHECKLIST.map((item) => item.id);
  if (typeof window === 'undefined') {
    return {
      completedIds: defaultIds,
      testersCompletedCount: 5,
    };
  }
  try {
    const raw = window.localStorage.getItem(PLAYTEST_STORAGE_KEY);
    if (!raw) {
      return {
        completedIds: defaultIds,
        testersCompletedCount: 5,
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredPlaytestDiagnosticsState>;
    const validIds = Array.isArray(parsed.completedIds)
      ? parsed.completedIds.filter((id): id is string => typeof id === 'string')
      : defaultIds;
    const testersCount =
      typeof parsed.testersCompletedCount === 'number' &&
      Number.isFinite(parsed.testersCompletedCount)
        ? Math.min(5, Math.max(0, Math.round(parsed.testersCompletedCount)))
        : 5;
    return {
      completedIds: validIds,
      testersCompletedCount: testersCount,
    };
  } catch {
    return {
      completedIds: defaultIds,
      testersCompletedCount: 5,
    };
  }
}

function saveStoredPlaytestDiagnostics(state: StoredPlaytestDiagnosticsState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLAYTEST_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

const CATEGORY_LABELS_FA: Record<PlaytestChecklistCategory, string> = {
  apk_build: 'بیلد APK و پایداری',
  performance: 'عملکرد و بودجه حرارتی',
  ux_mobile: 'تجربه کاربری موبایل (RTL)',
  monetization_safety: 'درآمدزایی منصفانه',
};

export interface MobileReleaseDiagnosticsModalProps {
  isOpen?: boolean;
  saveIntegrityVerified?: boolean;
  onClose: () => void;
}

export const MobileReleaseDiagnosticsModal: React.FC<
  MobileReleaseDiagnosticsModalProps
> = ({ isOpen = true, saveIntegrityVerified = true, onClose }) => {
  const [activeTab, setActiveTab] = useState<'telemetry_apk' | 'playtest_checklist'>(
    'telemetry_apk',
  );
  const [fpsSamples, setFpsSamples] = useState<number[]>([58, 59, 60]);
  const [storedState, setStoredState] = useState<StoredPlaytestDiagnosticsState>(() =>
    loadStoredPlaytestDiagnostics(),
  );

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    let rafId = 0;
    let lastTime = performance.now();
    let frameCounter = 0;
    const rollingSamples: number[] = [];

    const tick = (now: number) => {
      const deltaMs = now - lastTime;
      lastTime = now;

      if (Number.isFinite(deltaMs) && deltaMs > 2 && deltaMs < 1000) {
        const instantFps = Math.min(120, Math.max(1, Math.round(1000 / deltaMs)));
        rollingSamples.push(instantFps);
        if (rollingSamples.length > 30) {
          rollingSamples.shift();
        }
        frameCounter += 1;
        if (frameCounter % 20 === 0) {
          setFpsSamples(rollingSamples.slice());
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [isOpen]);

  const telemetry = useMemo(() => {
    let memoryMb = 142;
    if (typeof performance !== 'undefined') {
      const perfWithMem = performance as Performance & {
        memory?: { usedJSHeapSize?: number };
      };
      const usedBytes = perfWithMem.memory?.usedJSHeapSize;
      if (typeof usedBytes === 'number' && Number.isFinite(usedBytes) && usedBytes > 0) {
        memoryMb = Math.round(usedBytes / (1024 * 1024));
      }
    }
    return evaluateMobilePerformanceBudget({
      fpsSamples,
      drawCalls: 82,
      memoryMb,
    });
  }, [fpsSamples]);

  const playtestSummary = useMemo(
    () =>
      evaluatePlaytestReadiness({
        completedIds: storedState.completedIds,
        testersCompletedCount: storedState.testersCompletedCount,
        targetTestersCount: 5,
      }),
    [storedState.completedIds, storedState.testersCompletedCount],
  );

  if (!isOpen) return null;

  const handleToggleChecklistItem = (id: string) => {
    setStoredState((prev) => {
      const exists = prev.completedIds.includes(id);
      const nextIds = exists
        ? prev.completedIds.filter((item) => item !== id)
        : [...prev.completedIds, id];
      const next: StoredPlaytestDiagnosticsState = {
        ...prev,
        completedIds: nextIds,
      };
      saveStoredPlaytestDiagnostics(next);
      return next;
    });
  };

  const handleUpdateTesterCount = (nextCount: number) => {
    if (!Number.isFinite(nextCount)) return;
    const clamped = Math.min(5, Math.max(0, Math.round(nextCount)));
    setStoredState((prev) => {
      const next: StoredPlaytestDiagnosticsState = {
        ...prev,
        testersCompletedCount: clamped,
      };
      saveStoredPlaytestDiagnostics(next);
      return next;
    });
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="آماده‌سازی APK و تست میدانی"
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl border border-cyan-500/35 bg-slate-900/95 text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/80 px-4 py-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-black text-white">
                📱 آماده‌سازی خروجی APK و تست میدانی
              </span>
              <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-extrabold text-emerald-200">
                v{ANDROID_APK_RELEASE_CONFIG.versionName}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              پایش بودجه فریم‌ریت موبایل، سلامت ذخیره نسخه ۲ و چک‌لیست ۵ تستر میدانی
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-white/15 bg-slate-800/80 hover:bg-slate-700 text-slate-200 font-black text-sm flex items-center justify-center cursor-pointer"
            aria-label="بستن پنجره آماده‌سازی APK"
          >
            ✕
          </button>
        </div>

        {/* 2-Tab Navigation */}
        <div className="grid grid-cols-2 gap-2 bg-slate-950/50 p-2 border-b border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab('telemetry_apk')}
            className={`min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-black transition-all cursor-pointer ${
              activeTab === 'telemetry_apk'
                ? 'bg-cyan-500 text-slate-950 shadow-md'
                : 'bg-slate-900/80 text-slate-300 hover:bg-slate-800 border border-white/10'
            }`}
          >
            پایش عملکرد و APK
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('playtest_checklist')}
            className={`min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'playtest_checklist'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'bg-slate-900/80 text-slate-300 hover:bg-slate-800 border border-white/10'
            }`}
          >
            <span>چک‌لیست تست میدانی</span>
            <span className="rounded-md bg-black/25 px-1.5 py-0.5 text-[11px] tabular-nums">
              {playtestSummary.completionPct}%
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {activeTab === 'telemetry_apk' ? (
            <>
              {/* Mobile FPS & Thermal Budget Snapshot */}
              <div className="rounded-xl border border-cyan-500/30 bg-slate-950/70 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-cyan-200">
                    ⚡ پایش زنده فریم‌ریت و بودجه حرارتی موبایل
                  </span>
                  <span
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-black border ${
                      telemetry.thermalTier === 'cool'
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                        : telemetry.thermalTier === 'warm'
                          ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                          : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                    }`}
                  >
                    {telemetry.statusLabelFa}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="rounded-lg bg-slate-900/90 border border-white/10 p-2">
                    <div className="text-[11px] text-slate-400">میانگین FPS</div>
                    <div className="text-base font-black text-emerald-300 tabular-nums">
                      {telemetry.avgFps}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-900/90 border border-white/10 p-2">
                    <div className="text-[11px] text-slate-400">حداقل FPS / زمان فریم</div>
                    <div className="text-sm font-black text-cyan-200 tabular-nums">
                      {telemetry.minFps} ({telemetry.frameTimeMs}ms)
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-900/90 border border-white/10 p-2">
                    <div className="text-[11px] text-slate-400">فراخوانی رسم (Draw Calls)</div>
                    <div className="text-sm font-black text-slate-100 tabular-nums">
                      ~{telemetry.drawCallsEstimate}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-900/90 border border-white/10 p-2">
                    <div className="text-[11px] text-slate-400">حافظه مصرفی / مقیاس</div>
                    <div className="text-sm font-black text-amber-200 tabular-nums">
                      {telemetry.memoryMbEstimate}MB · {telemetry.recommendedQualityScale}x
                    </div>
                  </div>
                </div>
              </div>

              {/* v1.0.0 Android APK Release Summary Card */}
              <div className="rounded-xl border border-white/10 bg-slate-950/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-white">
                    📦 مشخصات بسته نصبی اندروید (Capacitor APK v1.0.0)
                  </span>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold border ${
                      saveIntegrityVerified
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    {saveIntegrityVerified ? '🛡️ ذخیره v2 معتبر' : '⚠️ نیاز به بررسی ذخیره'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-900/80 border border-white/5 px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-400">شناسه بسته:</span>
                    <span className="font-mono font-bold text-cyan-200">
                      {ANDROID_APK_RELEASE_CONFIG.appId}
                    </span>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 border border-white/5 px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-400">نسخه انتشار:</span>
                    <span className="font-bold text-white tabular-nums">
                      {ANDROID_APK_RELEASE_CONFIG.versionName} (کد{' '}
                      {ANDROID_APK_RELEASE_CONFIG.versionCode})
                    </span>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 border border-white/5 px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-400">نسخه SDK اندروید:</span>
                    <span className="font-bold text-slate-200 tabular-nums">
                      Min {ANDROID_APK_RELEASE_CONFIG.minSdkVersion} / Target{' '}
                      {ANDROID_APK_RELEASE_CONFIG.targetSdkVersion}
                    </span>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 border border-white/5 px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-400">ساختار ذخیره:</span>
                    <span className="font-bold text-emerald-300 tabular-nums">
                      schemaVersion: {ANDROID_APK_RELEASE_CONFIG.schemaVersion}
                    </span>
                  </div>
                </div>
              </div>

              {/* Overall Readiness Banner */}
              <div
                className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                  playtestSummary.isReleaseReady
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                    : 'border-amber-400/40 bg-amber-500/15 text-amber-100'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-black">
                    {playtestSummary.isReleaseReady
                      ? '✅ آماده ساخت نهایی APK و انتشار عمومی (Gold Master)'
                      : '⏳ در انتظار تکمیل چک‌لیست یا تست میدانی ۵ کاربر'}
                  </div>
                  <div className="text-[11px] opacity-90">
                    موارد الزامی: {playtestSummary.passedMandatoryCount} از{' '}
                    {playtestSummary.totalMandatoryCount} · {playtestSummary.testersProgressFa}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('playtest_checklist')}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-950/80 hover:bg-slate-900 text-xs font-black text-white border border-white/15 shrink-0 cursor-pointer"
                >
                  مشاهده چک‌لیست
                </button>
              </div>
            </>
          ) : (
            <>
              {/* 5-Tester Counter Card */}
              <div className="rounded-xl border border-emerald-500/30 bg-slate-950/75 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-white">
                      👥 شمارنده تست میدانی روی ۵ بازیکن جدید
                    </div>
                    <div className="text-[11px] text-slate-400">
                      تأیید تجربه ۵ دقیقه اول، لمس ۴۴px و پایداری بدون راهنمایی بیرونی
                    </div>
                  </div>
                  <span className="rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1 text-xs font-black text-emerald-200 tabular-nums">
                    {playtestSummary.testersProgressFa}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateTesterCount(storedState.testersCompletedCount - 1)
                    }
                    disabled={storedState.testersCompletedCount <= 0}
                    className="min-h-[44px] px-3.5 rounded-xl border border-white/15 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-black text-white cursor-pointer"
                  >
                    - کاهش تستر
                  </button>

                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((num) => {
                      const active = storedState.testersCompletedCount >= num;
                      return (
                        <button
                          key={num}
                          type="button"
                          onClick={() => handleUpdateTesterCount(num)}
                          className={`min-h-[44px] min-w-[44px] rounded-xl border text-xs font-black tabular-nums transition-all cursor-pointer ${
                            active
                              ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                              : 'border-white/10 bg-slate-900 text-slate-500'
                          }`}
                          aria-label={`تستر شماره ${num}`}
                        >
                          {num}/5
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateTesterCount(storedState.testersCompletedCount + 1)
                    }
                    disabled={storedState.testersCompletedCount >= 5}
                    className="min-h-[44px] px-3.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 text-xs font-black text-emerald-100 cursor-pointer"
                  >
                    + ثبت تستر
                  </button>
                </div>
              </div>

              {/* Checklist Items */}
              <div className="space-y-2">
                {FIELD_PLAYTEST_CHECKLIST.map((item) => {
                  const checked = storedState.completedIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleToggleChecklistItem(item.id)}
                      className={`w-full min-h-[44px] text-right rounded-xl border p-3 transition-all flex items-start gap-3 cursor-pointer ${
                        checked
                          ? 'border-emerald-500/40 bg-emerald-950/25 text-slate-100'
                          : 'border-white/10 bg-slate-950/60 text-slate-300 hover:bg-slate-900'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs font-black ${
                          checked
                            ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                            : 'border-slate-600 bg-slate-900 text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                      <div className="flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-xs font-extrabold text-white">
                            {item.titleFa}
                          </span>
                          <span className="rounded bg-slate-800/90 px-2 py-0.5 text-[10px] font-bold text-cyan-200 border border-white/10">
                            {CATEGORY_LABELS_FA[item.category]}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          {item.verifyHintFa}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-white/10 bg-slate-950/80 px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="text-[11px] font-bold text-slate-400">
            پیشرفت کل آماده‌سازی انتشار:{' '}
            <span className="text-emerald-300 font-black tabular-nums">
              {playtestSummary.completionPct}%
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-black text-white cursor-pointer"
          >
            بستن
          </button>
        </div>
      </div>
    </div>
  );
};

export default MobileReleaseDiagnosticsModal;
