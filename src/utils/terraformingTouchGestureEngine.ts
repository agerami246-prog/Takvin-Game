export const TERRAFORMING_TOUCH_GESTURE_SCHEMA_VERSION = 2 as const;

export type TouchGestureMode = 'idle' | 'terraform_sculpt' | 'camera_orbit_zoom';

export const DEFAULT_POST_PINCH_COOLDOWN_MS = 180;

export interface TouchPointerSample {
  id: number;
  x: number;
  y: number;
}

export interface TouchGestureOptions {
  isTerraformingToolActive?: boolean;
  postPinchCooldownMs?: number;
}

export interface TouchGestureState {
  mode: TouchGestureMode;
  pointers: readonly TouchPointerSample[];
  orbitControlsEnabled: boolean;
  shouldSuppressTerraform: boolean;
  abortedActiveStroke: boolean;
  strokeSessionId: number;
  lastPinchDistance: number | null;
  lastMidpointX: number | null;
  lastMidpointY: number | null;
  cameraCooldownUntilMs: number;
}

export interface TouchGestureMoveResult {
  state: TouchGestureState;
  canApplyBrush: boolean;
  pointerDx: number;
  pointerDy: number;
  pinchScaleRatio: number;
  panMidpointDx: number;
  panMidpointDy: number;
}

export interface TouchInteractionPolicy {
  mode: TouchGestureMode;
  canTerraform: boolean;
  canOrbitCamera: boolean;
  canZoomCamera: boolean;
  activePointerCount: number;
}

const MIN_PINCH_DISTANCE_EPSILON = 1e-6;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function sanitizeNowMs(nowMs?: number): number {
  return isFiniteNumber(nowMs) && nowMs >= 0 ? nowMs : 0;
}

function sanitizeCooldownMs(options?: TouchGestureOptions): number {
  const raw = options?.postPinchCooldownMs;
  return isFiniteNumber(raw) && raw >= 0 ? raw : DEFAULT_POST_PINCH_COOLDOWN_MS;
}

function sanitizeStrokeSessionId(value: unknown): number {
  return isFiniteNumber(value) && value >= 0 ? Math.floor(value) : 0;
}

function sanitizeCooldownUntilMs(value: unknown): number {
  return isFiniteNumber(value) && value >= 0 ? value : 0;
}

function isValidPointerSample(
  pointer: TouchPointerSample | null | undefined,
): pointer is TouchPointerSample {
  return Boolean(
    pointer &&
      typeof pointer === 'object' &&
      isFiniteNumber(pointer.id) &&
      isFiniteNumber(pointer.x) &&
      isFiniteNumber(pointer.y),
  );
}

function upsertPointer(
  pointers: readonly TouchPointerSample[],
  sample: TouchPointerSample,
): TouchPointerSample[] {
  const next: TouchPointerSample[] = [];
  let replaced = false;

  for (let i = 0; i < pointers.length; i += 1) {
    const item = pointers[i];
    if (!isValidPointerSample(item)) {
      continue;
    }
    if (item.id === sample.id) {
      if (!replaced) {
        next.push({ id: sample.id, x: sample.x, y: sample.y });
        replaced = true;
      }
    } else {
      next.push({ id: item.id, x: item.x, y: item.y });
    }
  }

  if (!replaced) {
    next.push({ id: sample.id, x: sample.x, y: sample.y });
  }

  return next;
}

function computePinchMetrics(
  p0: TouchPointerSample,
  p1: TouchPointerSample,
): { distance: number; midpointX: number; midpointY: number } {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const rawDist = Math.hypot(dx, dy);
  const rawMidX = (p0.x + p1.x) * 0.5;
  const rawMidY = (p0.y + p1.y) * 0.5;

  return {
    distance: isFiniteNumber(rawDist) ? rawDist : 0,
    midpointX: isFiniteNumber(rawMidX) ? rawMidX : 0,
    midpointY: isFiniteNumber(rawMidY) ? rawMidY : 0,
  };
}

function normalizeState(state?: TouchGestureState | null): TouchGestureState {
  if (!state || typeof state !== 'object') {
    return createTouchGestureState();
  }
  const safePointers: TouchPointerSample[] = [];
  if (Array.isArray(state.pointers)) {
    const seen = new Set<number>();
    for (let i = 0; i < state.pointers.length; i += 1) {
      const p = state.pointers[i];
      if (isValidPointerSample(p) && !seen.has(p.id)) {
        seen.add(p.id);
        safePointers.push({ id: p.id, x: p.x, y: p.y });
      }
    }
  }

  const mode: TouchGestureMode =
    state.mode === 'terraform_sculpt' || state.mode === 'camera_orbit_zoom'
      ? state.mode
      : 'idle';

  return {
    mode,
    pointers: safePointers,
    orbitControlsEnabled: Boolean(state.orbitControlsEnabled),
    shouldSuppressTerraform: Boolean(state.shouldSuppressTerraform),
    abortedActiveStroke: Boolean(state.abortedActiveStroke),
    strokeSessionId: sanitizeStrokeSessionId(state.strokeSessionId),
    lastPinchDistance: isFiniteNumber(state.lastPinchDistance)
      ? state.lastPinchDistance
      : null,
    lastMidpointX: isFiniteNumber(state.lastMidpointX) ? state.lastMidpointX : null,
    lastMidpointY: isFiniteNumber(state.lastMidpointY) ? state.lastMidpointY : null,
    cameraCooldownUntilMs: sanitizeCooldownUntilMs(state.cameraCooldownUntilMs),
  };
}

export function createTouchGestureState(): TouchGestureState {
  return {
    mode: 'idle',
    pointers: [],
    orbitControlsEnabled: true,
    shouldSuppressTerraform: false,
    abortedActiveStroke: false,
    strokeSessionId: 0,
    lastPinchDistance: null,
    lastMidpointX: null,
    lastMidpointY: null,
    cameraCooldownUntilMs: 0,
  };
}

export function handleTouchPointerDown(
  state: TouchGestureState,
  pointer: TouchPointerSample,
  nowMs?: number,
  options?: TouchGestureOptions,
): TouchGestureState {
  const safeState = normalizeState(state);
  if (!isValidPointerSample(pointer)) {
    return safeState;
  }

  const safeNowMs = sanitizeNowMs(nowMs);
  const alreadyTracked = safeState.pointers.some((p) => p.id === pointer.id);
  const nextPointers = upsertPointer(safeState.pointers, pointer);
  const toolActive = options?.isTerraformingToolActive !== false;
  const inCooldown =
    safeState.cameraCooldownUntilMs > 0 && safeNowMs < safeState.cameraCooldownUntilMs;

  if (nextPointers.length >= 2) {
    const metrics = computePinchMetrics(nextPointers[0], nextPointers[1]);
    return {
      mode: 'camera_orbit_zoom',
      pointers: nextPointers,
      orbitControlsEnabled: true,
      shouldSuppressTerraform: true,
      abortedActiveStroke:
        safeState.mode === 'terraform_sculpt' || safeState.abortedActiveStroke,
      strokeSessionId: safeState.strokeSessionId,
      lastPinchDistance: metrics.distance,
      lastMidpointX: metrics.midpointX,
      lastMidpointY: metrics.midpointY,
      cameraCooldownUntilMs: safeState.cameraCooldownUntilMs,
    };
  }

  // Single pointer active
  if (toolActive && !inCooldown) {
    const isSameActiveSculptPointer =
      alreadyTracked && safeState.mode === 'terraform_sculpt';
    return {
      mode: 'terraform_sculpt',
      pointers: nextPointers,
      orbitControlsEnabled: false,
      shouldSuppressTerraform: false,
      abortedActiveStroke: false,
      strokeSessionId: isSameActiveSculptPointer
        ? safeState.strokeSessionId
        : safeState.strokeSessionId + 1,
      lastPinchDistance: null,
      lastMidpointX: null,
      lastMidpointY: null,
      cameraCooldownUntilMs: safeState.cameraCooldownUntilMs,
    };
  }

  return {
    mode: 'camera_orbit_zoom',
    pointers: nextPointers,
    orbitControlsEnabled: true,
    shouldSuppressTerraform: true,
    abortedActiveStroke: false,
    strokeSessionId: safeState.strokeSessionId,
    lastPinchDistance: null,
    lastMidpointX: null,
    lastMidpointY: null,
    cameraCooldownUntilMs: safeState.cameraCooldownUntilMs,
  };
}

export function handleTouchPointerMove(
  state: TouchGestureState,
  pointer: TouchPointerSample,
  nowMs?: number,
): TouchGestureMoveResult {
  const safeState = normalizeState(state);
  // Touch move keeps current gesture lock deterministic even if nowMs crosses cooldown
  void sanitizeNowMs(nowMs);

  const zeroResult: TouchGestureMoveResult = {
    state: safeState,
    canApplyBrush: false,
    pointerDx: 0,
    pointerDy: 0,
    pinchScaleRatio: 1,
    panMidpointDx: 0,
    panMidpointDy: 0,
  };

  if (!isValidPointerSample(pointer)) {
    return zeroResult;
  }

  const prevIndex = safeState.pointers.findIndex((p) => p.id === pointer.id);
  if (prevIndex < 0) {
    return zeroResult;
  }

  const prevPointer = safeState.pointers[prevIndex];
  const rawDx = pointer.x - prevPointer.x;
  const rawDy = pointer.y - prevPointer.y;
  const pointerDx = isFiniteNumber(rawDx) ? rawDx : 0;
  const pointerDy = isFiniteNumber(rawDy) ? rawDy : 0;

  const nextPointers = safeState.pointers.map((p, idx) =>
    idx === prevIndex
      ? { id: pointer.id, x: pointer.x, y: pointer.y }
      : { id: p.id, x: p.x, y: p.y },
  );

  if (safeState.mode === 'terraform_sculpt') {
    const canApplyBrush =
      nextPointers.length === 1 && !safeState.shouldSuppressTerraform;
    return {
      state: {
        ...safeState,
        pointers: nextPointers,
      },
      canApplyBrush,
      pointerDx,
      pointerDy,
      pinchScaleRatio: 1,
      panMidpointDx: 0,
      panMidpointDy: 0,
    };
  }

  if (safeState.mode === 'camera_orbit_zoom' && nextPointers.length >= 2) {
    const metrics = computePinchMetrics(nextPointers[0], nextPointers[1]);

    let pinchScaleRatio = 1;
    if (
      safeState.lastPinchDistance !== null &&
      safeState.lastPinchDistance > MIN_PINCH_DISTANCE_EPSILON
    ) {
      const ratio = metrics.distance / safeState.lastPinchDistance;
      if (isFiniteNumber(ratio) && ratio > 0) {
        pinchScaleRatio = ratio;
      }
    }

    let panMidpointDx = 0;
    if (safeState.lastMidpointX !== null) {
      const dx = metrics.midpointX - safeState.lastMidpointX;
      if (isFiniteNumber(dx)) {
        panMidpointDx = dx;
      }
    }

    let panMidpointDy = 0;
    if (safeState.lastMidpointY !== null) {
      const dy = metrics.midpointY - safeState.lastMidpointY;
      if (isFiniteNumber(dy)) {
        panMidpointDy = dy;
      }
    }

    return {
      state: {
        ...safeState,
        pointers: nextPointers,
        lastPinchDistance: metrics.distance,
        lastMidpointX: metrics.midpointX,
        lastMidpointY: metrics.midpointY,
      },
      canApplyBrush: false,
      pointerDx,
      pointerDy,
      pinchScaleRatio,
      panMidpointDx,
      panMidpointDy,
    };
  }

  return {
    state: {
      ...safeState,
      pointers: nextPointers,
      lastPinchDistance: null,
      lastMidpointX: null,
      lastMidpointY: null,
    },
    canApplyBrush: false,
    pointerDx,
    pointerDy,
    pinchScaleRatio: 1,
    panMidpointDx: 0,
    panMidpointDy: 0,
  };
}

export function handleTouchPointerUpOrCancel(
  state: TouchGestureState,
  pointerId: number,
  nowMs?: number,
  options?: TouchGestureOptions,
): TouchGestureState {
  const safeState = normalizeState(state);
  if (!isFiniteNumber(pointerId)) {
    return safeState;
  }

  const exists = safeState.pointers.some((p) => p.id === pointerId);
  if (!exists) {
    return safeState;
  }

  const remainingPointers = safeState.pointers
    .filter((p) => p.id !== pointerId)
    .map((p) => ({ id: p.id, x: p.x, y: p.y }));

  const safeNowMs = sanitizeNowMs(nowMs);
  const cooldownMs = sanitizeCooldownMs(options);

  if (remainingPointers.length === 0) {
    return {
      mode: 'idle',
      pointers: [],
      orbitControlsEnabled: true,
      shouldSuppressTerraform: false,
      abortedActiveStroke: false,
      strokeSessionId: safeState.strokeSessionId,
      lastPinchDistance: null,
      lastMidpointX: null,
      lastMidpointY: null,
      cameraCooldownUntilMs: safeState.cameraCooldownUntilMs,
    };
  }

  if (remainingPointers.length === 1 && safeState.pointers.length >= 2) {
    return {
      mode: 'camera_orbit_zoom',
      pointers: remainingPointers,
      orbitControlsEnabled: true,
      shouldSuppressTerraform: true,
      abortedActiveStroke: safeState.abortedActiveStroke,
      strokeSessionId: safeState.strokeSessionId,
      lastPinchDistance: null,
      lastMidpointX: null,
      lastMidpointY: null,
      cameraCooldownUntilMs: safeNowMs + cooldownMs,
    };
  }

  // 2+ pointers still remain
  if (remainingPointers.length >= 2) {
    const metrics = computePinchMetrics(remainingPointers[0], remainingPointers[1]);
    return {
      mode: 'camera_orbit_zoom',
      pointers: remainingPointers,
      orbitControlsEnabled: true,
      shouldSuppressTerraform: true,
      abortedActiveStroke: safeState.abortedActiveStroke,
      strokeSessionId: safeState.strokeSessionId,
      lastPinchDistance: metrics.distance,
      lastMidpointX: metrics.midpointX,
      lastMidpointY: metrics.midpointY,
      cameraCooldownUntilMs: safeState.cameraCooldownUntilMs,
    };
  }

  return {
    ...safeState,
    pointers: remainingPointers,
  };
}

export function resolveTouchInteractionPolicy(
  state: TouchGestureState,
  nowMs?: number,
): TouchInteractionPolicy {
  const safeState = normalizeState(state);
  const safeNowMs = sanitizeNowMs(nowMs);
  const activePointerCount = safeState.pointers.length;
  const inCooldown =
    safeState.cameraCooldownUntilMs > 0 && safeNowMs < safeState.cameraCooldownUntilMs;

  const canTerraform =
    safeState.mode === 'terraform_sculpt' &&
    !safeState.shouldSuppressTerraform &&
    !inCooldown &&
    activePointerCount === 1;

  const canOrbitCamera = !canTerraform && safeState.orbitControlsEnabled;
  const canZoomCamera = !canTerraform && safeState.orbitControlsEnabled;

  return {
    mode: safeState.mode,
    canTerraform,
    canOrbitCamera,
    canZoomCamera,
    activePointerCount,
  };
}
