/**
 * Pure, deterministic, SSR/test-safe HUD React re-render throttling
 * and telemetry coalescing engine. Zero side effects on import.
 */
import type { ThermalPresetId, ThermalProfileConfig } from './thermalPerformanceEngine';

export interface HudThrottleState {
  lastCommitTimestampMs: number;
  committedCount: number;
  suppressedCount: number;
  lastSignature: string;
}

export interface HudThrottleOptions {
  readonly isCanvasInteracting?: boolean;
  readonly isModalOpen?: boolean;
}

const BASE_HUD_INTERVAL_MS_BY_PRESET: Readonly<Record<ThermalPresetId, number>> = Object.freeze({
  ultra_cool: 350,
  balanced: 200,
  high_quality: 120,
});

const DEFAULT_BASE_HUD_INTERVAL_MS = 200;
const CANVAS_INTERACTION_MULTIPLIER = 1.5;
const CANVAS_INTERACTION_MAX_INTERVAL_MS = 600;
const MODAL_OPEN_MIN_INTERVAL_MS = 500;
const MAX_SIGNATURE_DECIMAL_PLACES = 6;
const SIGNATURE_SEPARATOR = '|';

function sanitizeNonNegativeFinite(value: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function sanitizeDecimalPlaces(decimalPlaces?: number): number {
  if (typeof decimalPlaces !== 'number' || !Number.isFinite(decimalPlaces)) {
    return 0;
  }
  const floored = Math.floor(decimalPlaces);
  if (floored <= 0) return 0;
  return floored > MAX_SIGNATURE_DECIMAL_PLACES ? MAX_SIGNATURE_DECIMAL_PLACES : floored;
}

/**
 * Creates a fresh mutable throttle state object.
 * Defaults `lastCommitTimestampMs` to `-Infinity` so the first valid snapshot always commits.
 */
export function createHudThrottleState(initialTimestampMs?: number): HudThrottleState {
  const safeInitialTimestampMs =
    typeof initialTimestampMs === 'number' && Number.isFinite(initialTimestampMs)
      ? initialTimestampMs
      : Number.NEGATIVE_INFINITY;

  return {
    lastCommitTimestampMs: safeInitialTimestampMs,
    committedCount: 0,
    suppressedCount: 0,
    lastSignature: '',
  };
}

/**
 * Resolves the HUD React commit throttle interval (ms) from the active thermal profile
 * and interaction/modal context so HUD diffing never competes with WebGL interaction.
 */
export function resolveHudThrottleIntervalMs(
  profile: ThermalProfileConfig,
  options?: HudThrottleOptions,
): number {
  const presetId = profile?.presetId;
  let intervalMs =
    presetId && Object.prototype.hasOwnProperty.call(BASE_HUD_INTERVAL_MS_BY_PRESET, presetId)
      ? BASE_HUD_INTERVAL_MS_BY_PRESET[presetId]
      : DEFAULT_BASE_HUD_INTERVAL_MS;

  if (options?.isCanvasInteracting === true) {
    intervalMs = Math.min(
      CANVAS_INTERACTION_MAX_INTERVAL_MS,
      Math.round(intervalMs * CANVAS_INTERACTION_MULTIPLIER),
    );
  }

  if (options?.isModalOpen === true) {
    intervalMs = Math.max(intervalMs, MODAL_OPEN_MIN_INTERVAL_MS);
  }

  return intervalMs;
}

/**
 * Quantizes numeric HUD telemetry values and joins heterogeneous primitives into
 * a compact, deterministic signature string so sub-integer simulation jitter
 * never triggers redundant React re-renders.
 */
export function buildHudSnapshotSignature(
  values: ReadonlyArray<number | string | boolean | null | undefined>,
  decimalPlaces = 0,
): string {
  if (!Array.isArray(values) || values.length === 0) {
    return '';
  }

  const safeDecimals = sanitizeDecimalPlaces(decimalPlaces);
  const scaleFactor = safeDecimals > 0 ? 10 ** safeDecimals : 1;
  const parts: string[] = new Array(values.length);

  for (let i = 0; i < values.length; i += 1) {
    const raw = values[i];

    if (typeof raw === 'number') {
      if (!Number.isFinite(raw)) {
        parts[i] = '0';
      } else if (safeDecimals === 0) {
        const rounded = Math.round(raw);
        parts[i] = String(rounded === 0 ? 0 : rounded);
      } else {
        const quantized = Math.round(raw * scaleFactor) / scaleFactor;
        const normalized = quantized === 0 ? 0 : quantized;
        parts[i] = normalized.toFixed(safeDecimals);
      }
    } else if (typeof raw === 'boolean') {
      parts[i] = raw ? '1' : '0';
    } else if (typeof raw === 'string') {
      parts[i] = raw;
    } else {
      parts[i] = '';
    }
  }

  return parts.join(SIGNATURE_SEPARATOR);
}

/**
 * Evaluates in-place whether a HUD snapshot should commit at `nowMs`.
 * Mutates `state` directly with zero allocations on the hot path.
 */
export function shouldCommitHudSnapshotInPlace(
  state: HudThrottleState,
  nowMs: number,
  signature: string,
  minIntervalMs: number,
  force?: boolean,
): boolean {
  if (typeof nowMs !== 'number' || !Number.isFinite(nowMs)) {
    state.suppressedCount += 1;
    return false;
  }

  const isForced = force === true;

  if (!isForced && state.committedCount > 0 && signature === state.lastSignature) {
    state.suppressedCount += 1;
    return false;
  }

  const safeMinIntervalMs = sanitizeNonNegativeFinite(minIntervalMs, 0);
  const hasRolledBack =
    Number.isFinite(state.lastCommitTimestampMs) && nowMs < state.lastCommitTimestampMs;
  const elapsedMs = nowMs - state.lastCommitTimestampMs;
  const intervalSatisfied = !Number.isFinite(elapsedMs) || elapsedMs >= safeMinIntervalMs;

  if (isForced || state.committedCount === 0 || hasRolledBack || intervalSatisfied) {
    state.lastCommitTimestampMs = nowMs;
    state.lastSignature = signature;
    state.committedCount += 1;
    return true;
  }

  state.suppressedCount += 1;
  return false;
}
