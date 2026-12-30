/**
 * Pure, deterministic, SSR/test-safe tactile haptic feedback & non-blocking
 * action hint engine for mobile polish (Stability & UX Overhaul — Phase 9).
 *
 * Zero side effects on import: safe to evaluate in Node, Vitest, and SSR environments.
 */

export type HapticPatternId = 'tap' | 'confirm' | 'warning' | 'error';

export type ActionHintTone = 'info' | 'success' | 'warning' | 'error';

export type ActionHintItem = {
  readonly id: string;
  readonly messageFa: string;
  readonly tone: ActionHintTone;
  readonly durationMs: number;
  readonly createdAtMs: number;
};

export type HapticCooldownState = {
  lastTriggeredAtMs: number;
  triggeredCount: number;
  suppressedCount: number;
};

export interface TriggerSafeHapticOptions {
  readonly enabled?: boolean;
  readonly reducedMotion?: boolean;
}

export const DEFAULT_HAPTIC_MIN_GAP_MS = 65;
export const MAX_ACTION_HINT_LENGTH = 120;
export const MIN_ACTION_HINT_DURATION_MS = 1200;
export const MAX_ACTION_HINT_DURATION_MS = 5000;
export const DEFAULT_INFO_HINT_DURATION_MS = 2200;
export const DEFAULT_ALERT_HINT_DURATION_MS = 3200;

const HAPTIC_PATTERNS: Readonly<Record<HapticPatternId, ReadonlyArray<number>>> = Object.freeze({
  tap: Object.freeze([10]),
  confirm: Object.freeze([14, 24, 18]),
  warning: Object.freeze([25, 35, 25]),
  error: Object.freeze([35, 30, 35, 30, 45]),
});

function isActionHintTone(value: unknown): value is ActionHintTone {
  return value === 'info' || value === 'success' || value === 'warning' || value === 'error';
}

function isHapticPatternId(value: unknown): value is HapticPatternId {
  return value === 'tap' || value === 'confirm' || value === 'warning' || value === 'error';
}

function resolveDefaultDurationForTone(tone: ActionHintTone): number {
  return tone === 'warning' || tone === 'error'
    ? DEFAULT_ALERT_HINT_DURATION_MS
    : DEFAULT_INFO_HINT_DURATION_MS;
}

function computeDeterministicHintHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Returns subtle, battery-friendly vibration durations in milliseconds
 * for the requested tactile pattern.
 */
export function resolveHapticVibrationPattern(pattern: HapticPatternId): ReadonlyArray<number> {
  if (isHapticPatternId(pattern)) {
    return HAPTIC_PATTERNS[pattern];
  }
  return HAPTIC_PATTERNS.tap;
}

/**
 * Creates a fresh, finite-safe haptic cooldown tracker state.
 */
export function createHapticCooldownState(): HapticCooldownState {
  return {
    lastTriggeredAtMs: 0,
    triggeredCount: 0,
    suppressedCount: 0,
  };
}

/**
 * Evaluates and mutates a `HapticCooldownState` in place to prevent vibration spam
 * on rapid taps.
 *
 * Returns `false` when disabled, when `nowMs` is non-finite, or when invoked within
 * `minGapMs` (default `65` ms) of the previous trigger. Otherwise updates `state` and
 * returns `true`.
 */
export function shouldTriggerHapticInPlace(
  state: HapticCooldownState,
  nowMs: number,
  minGapMs: number = DEFAULT_HAPTIC_MIN_GAP_MS,
  enabled: boolean = true,
): boolean {
  if (!state) {
    return false;
  }

  const prevTriggered =
    typeof state.triggeredCount === 'number' &&
    Number.isFinite(state.triggeredCount) &&
    state.triggeredCount >= 0
      ? Math.floor(state.triggeredCount)
      : 0;
  const prevSuppressed =
    typeof state.suppressedCount === 'number' &&
    Number.isFinite(state.suppressedCount) &&
    state.suppressedCount >= 0
      ? Math.floor(state.suppressedCount)
      : 0;

  if (enabled === false || typeof nowMs !== 'number' || !Number.isFinite(nowMs)) {
    state.triggeredCount = prevTriggered;
    state.suppressedCount = prevSuppressed + 1;
    return false;
  }

  const safeNowMs = Object.is(nowMs, -0) ? 0 : nowMs;
  const safeMinGapMs =
    typeof minGapMs === 'number' && Number.isFinite(minGapMs)
      ? Math.max(0, minGapMs)
      : DEFAULT_HAPTIC_MIN_GAP_MS;

  const hasPreviousTrigger =
    prevTriggered > 0 &&
    typeof state.lastTriggeredAtMs === 'number' &&
    Number.isFinite(state.lastTriggeredAtMs);

  if (hasPreviousTrigger && safeNowMs - state.lastTriggeredAtMs < safeMinGapMs) {
    state.triggeredCount = prevTriggered;
    state.suppressedCount = prevSuppressed + 1;
    return false;
  }

  state.lastTriggeredAtMs = safeNowMs;
  state.triggeredCount = prevTriggered + 1;
  state.suppressedCount = prevSuppressed;
  return true;
}

/**
 * Safely invokes `navigator.vibrate(...)` only when enabled, reduced-motion is not active,
 * and the Vibration API is available. Catches browser restrictions and degrades cleanly
 * in SSR, headless, and desktop environments.
 */
export function triggerSafeHaptic(
  pattern: HapticPatternId,
  options?: TriggerSafeHapticOptions,
): boolean {
  if (options?.enabled === false || options?.reducedMotion === true) {
    return false;
  }
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return false;
  }

  try {
    const durations = resolveHapticVibrationPattern(pattern);
    const result = navigator.vibrate([...durations]);
    return result !== false;
  } catch {
    return false;
  }
}

/**
 * Trims, bounds, and normalizes a Persian action hint for non-blocking mobile display.
 * Returns `null` when the message is empty or whitespace-only.
 */
export function normalizeActionHint(
  messageFa: string,
  tone: ActionHintTone = 'info',
  nowMs?: number,
  durationMs?: number,
): ActionHintItem | null {
  if (typeof messageFa !== 'string') {
    return null;
  }

  const trimmed = messageFa.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const normalizedMessage =
    trimmed.length > MAX_ACTION_HINT_LENGTH
      ? `${trimmed.slice(0, MAX_ACTION_HINT_LENGTH - 1).trimEnd()}…`
      : trimmed;

  const safeTone: ActionHintTone = isActionHintTone(tone) ? tone : 'info';

  const safeCreatedAtMs =
    typeof nowMs === 'number' && Number.isFinite(nowMs)
      ? Math.max(0, Math.round(nowMs))
      : 0;

  const rawDurationMs =
    typeof durationMs === 'number' && Number.isFinite(durationMs)
      ? Math.round(durationMs)
      : resolveDefaultDurationForTone(safeTone);

  const safeDurationMs = Math.min(
    MAX_ACTION_HINT_DURATION_MS,
    Math.max(MIN_ACTION_HINT_DURATION_MS, rawDurationMs),
  );

  const id = `hint_${safeTone}_${safeCreatedAtMs}_${computeDeterministicHintHash(normalizedMessage)}`;

  return {
    id,
    messageFa: normalizedMessage,
    tone: safeTone,
    durationMs: safeDurationMs,
    createdAtMs: safeCreatedAtMs,
  };
}
