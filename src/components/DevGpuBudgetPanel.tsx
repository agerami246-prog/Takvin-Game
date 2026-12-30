import { useEffect, useRef } from 'react';
import {
  DEV_GPU_BUDGET_STATE,
  DEV_GPU_WARNING_COOLDOWN_MS,
  MOBILE_DRAW_CALL_BUDGET,
  evaluateGpuBudgetStatus,
} from '../utils/devGpuBudgetMonitor';

const POLL_INTERVAL_MS = 500;

/**
 * Strictly Dev-Only floating GPU budget monitor.
 * - Compiles to `null` in production builds.
 * - Reads the pre-allocated mutable telemetry struct on a slow 500ms interval (NOT in `useFrame`
 *   or `requestAnimationFrame`) and writes directly to DOM refs (zero React `setState`).
 * - Positioned safely inside RTL mobile viewports (360px–430px) without overlapping core HUD.
 */
export function DevGpuBudgetPanel() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const drawCallsRef = useRef<HTMLSpanElement | null>(null);
  const trianglesRef = useRef<HTMLSpanElement | null>(null);
  const frameTimeRef = useRef<HTMLSpanElement | null>(null);
  const canvasCountRef = useRef<HTMLSpanElement | null>(null);
  const sceneRef = useRef<HTMLSpanElement | null>(null);
  const lastWarnAtRef = useRef<number>(0);

  useEffect(() => {
    if (!import.meta.env.DEV) return;

    const updateDom = () => {
      const snap = DEV_GPU_BUDGET_STATE;
      const status = evaluateGpuBudgetStatus(snap);

      if (drawCallsRef.current) {
        drawCallsRef.current.textContent = `${snap.drawCalls}/${MOBILE_DRAW_CALL_BUDGET}`;
        drawCallsRef.current.style.color =
          status === 'over_budget'
            ? '#fb7185'
            : status === 'warning'
              ? '#fbbf24'
              : '#34d399';
      }

      if (trianglesRef.current) {
        trianglesRef.current.textContent =
          snap.triangles >= 1000
            ? `${(snap.triangles / 1000).toFixed(1)}k`
            : `${snap.triangles}`;
      }

      if (frameTimeRef.current) {
        frameTimeRef.current.textContent = `${snap.avgFrameTimeMs.toFixed(1)}ms`;
      }

      if (canvasCountRef.current) {
        canvasCountRef.current.textContent = `${snap.activeCanvasCount}`;
        canvasCountRef.current.style.color = snap.isMultiCanvasViolation ? '#fb7185' : '#38bdf8';
      }

      if (sceneRef.current) {
        sceneRef.current.textContent = snap.activeSceneLabel;
      }

      if (rootRef.current) {
        rootRef.current.dataset.gpuStatus = status;
      }

      const now = Date.now();
      if (
        (snap.isDrawCallOverBudget || snap.isMultiCanvasViolation) &&
        now - lastWarnAtRef.current >= DEV_GPU_WARNING_COOLDOWN_MS
      ) {
        lastWarnAtRef.current = now;
        console.warn(
          `[DevGpuBudget] scene=${snap.activeSceneLabel} calls=${snap.drawCalls}/${MOBILE_DRAW_CALL_BUDGET} tris=${snap.triangles} frame=${snap.avgFrameTimeMs.toFixed(1)}ms canvases=${snap.activeCanvasCount}`,
        );
      }
    };

    updateDom();
    const timerId = window.setInterval(updateDom, POLL_INTERVAL_MS);
    return () => window.clearInterval(timerId);
  }, []);

  if (!import.meta.env.DEV) {
    return null;
  }

  return (
    <div
      ref={rootRef}
      dir="ltr"
      aria-hidden="true"
      data-testid="dev-gpu-budget-panel"
      className="pointer-events-none fixed left-[max(0.5rem,env(safe-area-inset-left,0px))] top-[max(4.75rem,calc(env(safe-area-inset-top,0px)+4.5rem))] z-[70] flex flex-wrap items-center gap-x-2 gap-y-0.5 max-w-[min(calc(100vw-1rem),280px)] rounded-lg border border-white/15 bg-[#070d1c]/90 px-2 py-1 text-[10px] font-mono leading-tight text-slate-200 shadow-lg"
    >
      <span className="font-bold text-slate-400">GPU</span>
      <span>
        DC:<span ref={drawCallsRef} className="ml-0.5 font-bold tabular-nums text-emerald-400">0/100</span>
      </span>
      <span>
        TRI:<span ref={trianglesRef} className="ml-0.5 font-bold tabular-nums text-amber-200">0</span>
      </span>
      <span>
        FT:<span ref={frameTimeRef} className="ml-0.5 font-bold tabular-nums text-sky-200">0.0ms</span>
      </span>
      <span>
        CV:<span ref={canvasCountRef} className="ml-0.5 font-bold tabular-nums text-sky-400">0</span>
      </span>
      <span ref={sceneRef} className="max-w-[90px] truncate text-slate-400">
        none
      </span>
    </div>
  );
}

export default DevGpuBudgetPanel;
