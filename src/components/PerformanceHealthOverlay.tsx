import React, { useEffect, useState } from 'react';
import { Activity, ChevronDown, ChevronUp, Cpu, HardDrive, X } from 'lucide-react';
import {
  getSaveStatusLabelFa,
  type SaveHealthStatus,
} from '../utils/localSaveResilienceEngine';
import {
  createFpsRollingWindow,
  evaluatePerformanceHealth,
  pushFpsSampleInPlace,
  type PerformanceHealthSummary,
} from '../utils/performanceDiagnosticsEngine';
import {
  getThermalProfile,
  type ThermalPresetId,
} from '../utils/thermalPerformanceEngine';
import { getThermalPresetOption } from '../utils/thermalPresetSwitcherHelper';
import type { ViewportTier } from '../utils/touchViewportGuardEngine';

export interface PerformanceHealthOverlayProps {
  isVisible: boolean;
  onClose: () => void;
  presetId: ThermalPresetId;
  saveStatus: SaveHealthStatus;
  viewportTier?: ViewportTier;
  drawCalls?: number;
  triangles?: number;
}

interface PerformanceMemoryInfo {
  readonly usedJSHeapSize?: number;
}

interface PerformanceWithMemory extends Performance {
  readonly memory?: PerformanceMemoryInfo;
}

interface OverlayTelemetrySnapshot {
  readonly fps: number;
  readonly frameTimeMs: number;
  readonly memoryUsedMb?: number;
}

const DISPLAY_UPDATE_INTERVAL_MS = 500;
const ROLLING_WINDOW_CAPACITY = 24;

function readMemoryUsedMb(): number | undefined {
  if (typeof performance === 'undefined') {
    return undefined;
  }
  const perfWithMemory = performance as PerformanceWithMemory;
  const usedBytes = perfWithMemory.memory?.usedJSHeapSize;
  if (typeof usedBytes !== 'number' || !Number.isFinite(usedBytes) || usedBytes <= 0) {
    return undefined;
  }
  return Math.round((usedBytes / (1024 * 1024)) * 10) / 10;
}

const TONE_BADGE_CLASSES: Record<PerformanceHealthSummary['tone'], string> = {
  success: 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200',
  info: 'border-sky-400/45 bg-sky-500/20 text-sky-200',
  warning: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
  error: 'border-rose-400/55 bg-rose-500/25 text-rose-200',
};

const TONE_DOT_CLASSES: Record<PerformanceHealthSummary['tone'], string> = {
  success: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]',
  info: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]',
  warning: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]',
  error: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.85)] animate-pulse',
};

const SAVE_TONE_TEXT_CLASSES: Record<'neutral' | 'success' | 'warning' | 'error', string> = {
  neutral: 'text-slate-300',
  success: 'text-emerald-300',
  warning: 'text-amber-300',
  error: 'text-rose-300',
};

const PerformanceHealthOverlayComponent: React.FC<PerformanceHealthOverlayProps> = ({
  isVisible,
  onClose,
  presetId,
  saveStatus,
  viewportTier = 'desktop',
  drawCalls,
  triangles,
}) => {
  const thermalProfile = getThermalProfile(presetId);
  const presetOption = getThermalPresetOption(presetId);

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [telemetry, setTelemetry] = useState<OverlayTelemetrySnapshot>(() => ({
    fps: thermalProfile.targetFps,
    frameTimeMs: thermalProfile.targetFps > 0 ? Math.round((1000 / thermalProfile.targetFps) * 10) / 10 : 33.3,
    memoryUsedMb: undefined,
  }));

  useEffect(() => {
    if (!isVisible) {
      return;
    }
    if (
      typeof window === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function' ||
      typeof window.cancelAnimationFrame !== 'function'
    ) {
      return;
    }

    const rollingWindow = createFpsRollingWindow(ROLLING_WINDOW_CAPACITY);
    let rafId = 0;
    let isDisposed = false;
    let lastFrameTime = 0;
    let lastDisplayCommitTime = 0;
    let latestAverageFps = 0;
    let latestFrameTimeMs = 0;

    const tick = (now: number) => {
      if (isDisposed) {
        return;
      }

      if (lastFrameTime > 0) {
        const deltaMs = now - lastFrameTime;
        if (Number.isFinite(deltaMs) && deltaMs > 0.5 && deltaMs < 2000) {
          const instantFps = 1000 / deltaMs;
          latestAverageFps = pushFpsSampleInPlace(rollingWindow, instantFps);
          latestFrameTimeMs = Math.round(deltaMs * 10) / 10;
        }
      } else {
        lastDisplayCommitTime = now;
      }

      lastFrameTime = now;

      if (now - lastDisplayCommitTime >= DISPLAY_UPDATE_INTERVAL_MS) {
        lastDisplayCommitTime = now;
        const memoryUsedMb = readMemoryUsedMb();
        setTelemetry({
          fps: latestAverageFps,
          frameTimeMs: latestFrameTimeMs,
          memoryUsedMb,
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [isVisible]);

  if (!isVisible) {
    return null;
  }

  const safeDrawCalls =
    typeof drawCalls === 'number' && Number.isFinite(drawCalls) && drawCalls >= 0
      ? Math.round(drawCalls)
      : undefined;
  const safeTriangles =
    typeof triangles === 'number' && Number.isFinite(triangles) && triangles >= 0
      ? Math.round(triangles)
      : undefined;

  const summary = evaluatePerformanceHealth({
    fps: telemetry.fps,
    targetFps: thermalProfile.targetFps,
    frameTimeMs: telemetry.frameTimeMs,
    drawCalls: safeDrawCalls,
    triangles: safeTriangles,
    memoryUsedMb: telemetry.memoryUsedMb,
    presetId,
    saveStatus,
  });

  const saveStatusInfo = getSaveStatusLabelFa(saveStatus);
  const positionClass =
    viewportTier === 'compact_mobile'
      ? 'bottom-[max(5.25rem,calc(env(safe-area-inset-bottom,0px)+4.75rem))] start-2.5 max-w-[min(92vw,260px)]'
      : 'bottom-[max(1rem,env(safe-area-inset-bottom,0px))] start-3.5 max-w-[290px]';

  return (
    <aside
      dir="rtl"
      aria-label="نمایشگر سلامت عملکرد"
      data-testid="performance-health-overlay"
      data-health-grade={summary.grade}
      className={`pointer-events-none fixed ${positionClass} z-[48] select-none`}
    >
      <div className="pointer-events-none rounded-2xl border border-white/15 bg-[#060c1a]/88 px-3 py-2 text-[11px] text-slate-100 shadow-2xl backdrop-blur-md">
        {/* ردیف سرصفحه: FPS / نرخ هدف، نشان وضعیت سلامت و دکمه‌های جمع‌کردن/بستن */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${TONE_DOT_CLASSES[summary.tone]}`}
            />
            <Activity className="h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
            <span className="font-extrabold tabular-nums text-white whitespace-nowrap">
              {telemetry.fps.toFixed(1)}
              <span className="text-slate-400 font-semibold"> / {thermalProfile.targetFps}</span>
              <span className="ms-1 text-[9.5px] font-bold text-slate-400">FPS</span>
            </span>
            <span
              className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${TONE_BADGE_CLASSES[summary.tone]}`}
            >
              {summary.gradeLabelFa}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsCollapsed((prev) => !prev)}
              aria-label={isCollapsed ? 'باز کردن جزئیات عملکرد' : 'جمع کردن جزئیات عملکرد'}
              aria-expanded={!isCollapsed}
              className="pointer-events-auto flex h-6 w-6 items-center justify-center rounded-lg border border-white/15 bg-slate-900/80 text-slate-300 transition hover:border-cyan-400/50 hover:text-white cursor-pointer"
            >
              {isCollapsed ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن نمایشگر سلامت عملکرد"
              title="بستن نمایشگر سلامت عملکرد"
              className="pointer-events-auto flex h-6 w-6 items-center justify-center rounded-lg border border-white/15 bg-slate-900/80 text-slate-300 transition hover:border-rose-400/60 hover:bg-rose-500/20 hover:text-rose-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* جزئیات قابل جمع‌شدن */}
        {!isCollapsed && (
          <div className="mt-2 space-y-1.5 border-t border-white/10 pt-1.5 text-[10.5px]">
            <div className="flex items-center justify-between gap-2 text-slate-300">
              <span className="flex items-center gap-1 text-slate-400">
                <Cpu className="h-3 w-3 text-cyan-300/80" aria-hidden="true" />
                <span>حالت گرافیک:</span>
              </span>
              <span className="font-bold text-slate-100">{presetOption.shortLabelFa}</span>
            </div>

            {(telemetry.memoryUsedMb !== undefined ||
              safeDrawCalls !== undefined ||
              safeTriangles !== undefined) && (
              <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 text-[10px] text-slate-300 tabular-nums">
                {telemetry.memoryUsedMb !== undefined && (
                  <span>
                    حافظه:{' '}
                    <strong className="font-bold text-cyan-200">
                      {telemetry.memoryUsedMb} MB
                    </strong>
                  </span>
                )}
                {safeDrawCalls !== undefined && (
                  <span>
                    Draw: <strong className="font-bold text-amber-200">{safeDrawCalls}</strong>
                  </span>
                )}
                {safeTriangles !== undefined && (
                  <span>
                    Tris:{' '}
                    <strong className="font-bold text-slate-200">
                      {safeTriangles.toLocaleString('en-US')}
                    </strong>
                  </span>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-slate-300">
              <span className="flex items-center gap-1 text-slate-400">
                <HardDrive className="h-3 w-3 text-emerald-300/80" aria-hidden="true" />
                <span>ذخیره:</span>
              </span>
              <span className={`font-bold truncate ${SAVE_TONE_TEXT_CLASSES[saveStatusInfo.tone]}`}>
                {saveStatusInfo.labelFa}
              </span>
            </div>

            {summary.grade === 'strained' && (
              <p className="mt-1 rounded-lg border border-rose-400/35 bg-rose-950/55 px-2 py-1 text-[10px] leading-relaxed text-rose-100">
                {summary.recommendationFa}
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

export const PerformanceHealthOverlay = React.memo(PerformanceHealthOverlayComponent);
PerformanceHealthOverlay.displayName = 'PerformanceHealthOverlay';

export default PerformanceHealthOverlay;
