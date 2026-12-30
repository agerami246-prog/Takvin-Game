import React, { useCallback, useEffect, useState } from 'react';
import { Keyboard, Maximize2, Minimize2, Gauge, ChevronDown, ChevronUp } from 'lucide-react';
import type { GraphicsQuality } from '../utils/graphicsProfile';
import {
  DESKTOP_SHORTCUT_HINTS_FA,
  dispatchDesktopCameraNudge,
  isEditableEventTarget,
  resolveDesktopShortcutAction,
  TAKVIN_RUNTIME_FPS_SNAPSHOT_EVENT,
  type RuntimeFpsSnapshotDetail,
} from '../utils/platformRuntime';
import { DIEGETIC_LANDMARK_REGISTRY } from '../utils/diegeticWorld/diegeticLandmarkRegistry';
import { dispatchDiegeticCameraFlyTo } from '../utils/diegeticWorld/diegeticCameraFlyToEngine';

export interface DesktopControlsHudProps {
  graphicsQuality: GraphicsQuality;
  onChangeGraphicsQuality: (next: GraphicsQuality) => void;
  onTogglePause?: () => void;
  onCloseTopModal?: () => void;
  isModalOpen?: boolean;
}

const QUALITY_LABELS_FA: Record<GraphicsQuality, string> = {
  low: 'سبک',
  medium: 'متعادل',
  high: 'بالا',
};

const QUALITY_ORDER: readonly GraphicsQuality[] = ['low', 'medium', 'high'];

const DesktopControlsHud: React.FC<DesktopControlsHudProps> = ({
  graphicsQuality,
  onChangeGraphicsQuality,
  onTogglePause,
  onCloseTopModal,
  isModalOpen = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  );
  const [fpsSnapshot, setFpsSnapshot] = useState<RuntimeFpsSnapshotDetail>({
    fps: 60,
    scaleLevel: 0,
    dpr: 1,
  });

  const handleToggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => undefined);
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onFpsSnapshot = (ev: Event) => {
      const detail = (ev as CustomEvent<RuntimeFpsSnapshotDetail>).detail;
      if (detail && Number.isFinite(detail.fps)) {
        setFpsSnapshot(detail);
      }
    };
    window.addEventListener(TAKVIN_RUNTIME_FPS_SNAPSHOT_EVENT, onFpsSnapshot);
    return () => window.removeEventListener(TAKVIN_RUNTIME_FPS_SNAPSHOT_EVENT, onFpsSnapshot);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableEventTarget(event.target)) return;
      const action = resolveDesktopShortcutAction({
        code: event.code,
        key: event.key,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
      });
      if (!action) return;

      if (action.type === 'close_modal') {
        if (isModalOpen && onCloseTopModal) {
          event.preventDefault();
          onCloseTopModal();
        }
        return;
      }

      if (isModalOpen && action.type !== 'toggle_fullscreen') {
        return;
      }

      if (action.type === 'camera_nudge') {
        event.preventDefault();
        dispatchDesktopCameraNudge(action.detail);
      } else if (action.type === 'toggle_pause' && onTogglePause) {
        event.preventDefault();
        onTogglePause();
      } else if (action.type === 'toggle_fullscreen') {
        event.preventDefault();
        handleToggleFullscreen();
      } else if (action.type === 'fly_to_landmark') {
        const spec = DIEGETIC_LANDMARK_REGISTRY[action.index];
        if (spec) {
          event.preventDefault();
          dispatchDiegeticCameraFlyTo(spec.id);
        }
      } else if (action.type === 'cycle_quality') {
        event.preventDefault();
        const curIdx = QUALITY_ORDER.indexOf(graphicsQuality);
        const nextQuality = QUALITY_ORDER[(curIdx + 1) % QUALITY_ORDER.length];
        onChangeGraphicsQuality(nextQuality);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    graphicsQuality,
    handleToggleFullscreen,
    isModalOpen,
    onChangeGraphicsQuality,
    onCloseTopModal,
    onTogglePause,
  ]);

  const fpsColorClass =
    fpsSnapshot.fps >= 42
      ? 'text-emerald-300'
      : fpsSnapshot.fps >= 28
        ? 'text-amber-300'
        : 'text-rose-300';

  return (
    <div
      dir="rtl"
      className="fixed bottom-3 left-3 z-30 hidden lg:flex flex-col items-start gap-1.5 pointer-events-none select-none"
    >
      {expanded && (
        <div className="pointer-events-auto rounded-xl border border-indigo-400/30 bg-slate-950/90 backdrop-blur-md px-3 py-2 shadow-xl text-[11px] text-slate-200 space-y-1.5 min-w-[230px]">
          <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-800">
            <span className="font-bold text-indigo-200 flex items-center gap-1">
              <Keyboard className="w-3.5 h-3.5" />
              کنترل دسکتاپ ویندوز
            </span>
            <span className="text-[10px] text-slate-400">
              DPR {fpsSnapshot.dpr.toFixed(2)}
              {fpsSnapshot.scaleLevel > 0 ? ' · خودکار' : ''}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
            {DESKTOP_SHORTCUT_HINTS_FA.map((item) => (
              <div key={item.keys} className="flex items-center justify-between gap-1.5">
                <span className="text-slate-300">{item.labelFa}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800/90 border border-slate-700 text-[10px] font-mono text-amber-200">
                  {item.keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-slate-700/70 bg-slate-950/85 backdrop-blur-md px-2.5 py-1 shadow-lg text-[11px] text-slate-200">
        <span
          className={`flex items-center gap-1 font-mono font-bold ${fpsColorClass}`}
          title="فریم‌ریت زنده"
        >
          <Gauge className="w-3.5 h-3.5" />
          {fpsSnapshot.fps} FPS
        </span>

        <span className="text-slate-600">|</span>

        <div className="flex items-center gap-0.5" role="group" aria-label="کیفیت گرافیکی دسکتاپ">
          {QUALITY_ORDER.map((q) => {
            const active = graphicsQuality === q;
            return (
              <button
                key={q}
                type="button"
                onClick={() => onChangeGraphicsQuality(q)}
                className={`px-1.5 py-0.5 rounded-full transition-colors cursor-pointer ${
                  active
                    ? 'bg-indigo-500/80 text-white font-bold'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
                }`}
              >
                {QUALITY_LABELS_FA[q]}
              </button>
            );
          })}
        </div>

        <span className="text-slate-600">|</span>

        <button
          type="button"
          onClick={handleToggleFullscreen}
          title="تمام‌صفحه (F11)"
          className="p-1 rounded-full text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          title="میانبرهای کیبورد"
          className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
        >
          <Keyboard className="w-3.5 h-3.5" />
          {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
        </button>
      </div>
    </div>
  );
};

export default DesktopControlsHud;
