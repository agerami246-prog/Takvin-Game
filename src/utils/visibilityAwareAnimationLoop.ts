export interface VisibilityAwareAnimationHost {
  document: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'>;
  requestAnimationFrame: (callback: FrameRequestCallback) => number;
  cancelAnimationFrame: (handle: number) => void;
  setTimeout: (callback: () => void, delayMs: number) => number;
  clearTimeout: (handle: number) => void;
  now: () => number;
}

function getBrowserHost(): VisibilityAwareAnimationHost | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  return {
    document,
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
    setTimeout: window.setTimeout.bind(window),
    clearTimeout: window.clearTimeout.bind(window),
    now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  };
}

export function startVisibilityAwareAnimationLoop(
  onFrame: FrameRequestCallback,
  getTargetFps?: () => number,
  host: VisibilityAwareAnimationHost | null = getBrowserHost(),
): () => void {
  if (!host) return () => undefined;

  let frameId: number | null = null;
  let timeoutId: number | null = null;
  let isDisposed = false;
  let lastFrameTime = Number.NEGATIVE_INFINITY;

  const requestFrame = () => {
    if (isDisposed || host.document.hidden || frameId !== null || timeoutId !== null) return;
    frameId = host.requestAnimationFrame((timestamp) => {
      frameId = null;
      if (isDisposed || host.document.hidden) return;
      lastFrameTime = timestamp;
      onFrame(timestamp);
      scheduleNextFrame();
    });
  };

  const scheduleNextFrame = () => {
    if (isDisposed || host.document.hidden || frameId !== null || timeoutId !== null) return;
    const rawTargetFps = getTargetFps?.();
    if (typeof rawTargetFps === 'number' && Number.isFinite(rawTargetFps) && rawTargetFps > 0) {
      const targetFps = Math.min(120, Math.max(1, rawTargetFps));
      const elapsedMs = host.now() - lastFrameTime;
      const delayMs = 1000 / targetFps - elapsedMs;
      if (Number.isFinite(delayMs) && delayMs > 1) {
        timeoutId = host.setTimeout(() => {
          timeoutId = null;
          requestFrame();
        }, delayMs);
        return;
      }
    }
    requestFrame();
  };

  const cancelPendingWork = () => {
    if (frameId !== null) {
      host.cancelAnimationFrame(frameId);
      frameId = null;
    }
    if (timeoutId !== null) {
      host.clearTimeout(timeoutId);
      timeoutId = null;
    }
  };

  const handleVisibilityChange = () => {
    if (host.document.hidden) {
      cancelPendingWork();
      lastFrameTime = Number.NEGATIVE_INFINITY;
      return;
    }
    requestFrame();
  };

  host.document.addEventListener('visibilitychange', handleVisibilityChange);
  requestFrame();

  return () => {
    isDisposed = true;
    cancelPendingWork();
    host.document.removeEventListener('visibilitychange', handleVisibilityChange);
  };
}