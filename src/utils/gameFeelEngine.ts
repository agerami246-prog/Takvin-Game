/**
 * Phase 39 / Universal Game Feel & Tactile Juice Engine.
 *
 * Pure, deterministic, SSR/test-safe game feel and micro-interaction coordinator
 * featuring zero-allocation touch ripples/sparkles pools, spring pop-in curves,
 * and concurrency-guarded procedural Web Audio triggers.
 */
import type { HapticPatternId } from './mobileFeedbackTooltipEngine';
import {
  playProceduralSfxCue,
  type SfxCueType,
} from './audioVfxEngine';
import { getSharedAudioHapticController } from './audioHapticConcurrencyEngine';

export const GAME_FEEL_SCHEMA_VERSION = 2 as const;

export const MAX_TOUCH_RIPPLE_SLOTS = 8;
export const SPARKLES_PER_TOUCH = 6;
export const DEFAULT_TOUCH_RIPPLE_DURATION_SEC = 0.42;
export const DEFAULT_SPRING_POPIN_DURATION_SEC = 0.35;

export type TouchImpactKind = 'soil' | 'water' | 'spring' | 'burst';

export interface TouchFeedbackSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  kind: TouchImpactKind;
  startSec: number;
  durationSec: number;
}

export interface TouchFeedbackPool {
  readonly slots: TouchFeedbackSlot[];
  nextSlotIndex: number;
}

export interface TriggerTouchGameFeelOptions {
  volume?: number;
  hapticPattern?: HapticPatternId;
  prefersReducedMotion?: boolean;
  muted?: boolean;
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
}

/**
 * Evaluates a smooth damped overshoot spring curve for physical Pop-in entrances.
 * Returns a scale multiplier starting at 0, overshooting gracefully, and settling smoothly at 1.0.
 */
export function evaluateSpringPopInScale(
  elapsedSec: number,
  durationSec = DEFAULT_SPRING_POPIN_DURATION_SEC,
  prefersReducedMotion = false,
): number {
  if (prefersReducedMotion) {
    return 1.0;
  }
  if (typeof elapsedSec !== 'number' || !Number.isFinite(elapsedSec)) {
    return 1.0;
  }
  if (elapsedSec <= 0) {
    return 0.0;
  }
  const safeDuration = clampFinite(durationSec, 0.05, 5.0, DEFAULT_SPRING_POPIN_DURATION_SEC);
  if (elapsedSec >= safeDuration) {
    return 1.0;
  }
  const t = elapsedSec / safeDuration;
  // Standard easeOutBack spring curve: natural pop-in overshoot and smooth settling
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const p = t - 1;
  const scale = 1 + c3 * (p * p * p) + c1 * (p * p);

  return clampFinite(scale, 0, 1.35, 1.0);
}

/**
 * Creates a pre-allocated, zero-allocation touch feedback pool.
 */
export function createTouchFeedbackPool(capacity = MAX_TOUCH_RIPPLE_SLOTS): TouchFeedbackPool {
  const safeCapacity = Math.max(1, Math.min(32, Math.floor(capacity)));
  const slots: TouchFeedbackSlot[] = new Array<TouchFeedbackSlot>(safeCapacity);

  for (let i = 0; i < safeCapacity; i += 1) {
    slots[i] = {
      active: false,
      x: 0,
      y: 0,
      z: 0,
      kind: 'soil',
      startSec: 0,
      durationSec: DEFAULT_TOUCH_RIPPLE_DURATION_SEC,
    };
  }

  return {
    slots,
    nextSlotIndex: 0,
  };
}

/**
 * Spawns a tactile impact in the pre-allocated pool with zero per-call allocations.
 */
export function spawnTouchFeedback(
  pool: TouchFeedbackPool,
  x: number,
  y: number,
  z: number,
  kind: TouchImpactKind = 'soil',
  currentTimeSec = 0,
  durationSec = DEFAULT_TOUCH_RIPPLE_DURATION_SEC,
): boolean {
  if (!pool || !Array.isArray(pool.slots) || pool.slots.length === 0) {
    return false;
  }
  const safeX = clampFinite(x, -500, 500, 0);
  const safeY = clampFinite(y, -200, 200, 0);
  const safeZ = clampFinite(z, -500, 500, 0);
  const safeTime = clampFinite(currentTimeSec, 0, Number.MAX_SAFE_INTEGER, 0);
  const safeDuration = clampFinite(durationSec, 0.1, 2.0, DEFAULT_TOUCH_RIPPLE_DURATION_SEC);

  const slotIndex = pool.nextSlotIndex % pool.slots.length;
  pool.nextSlotIndex = (pool.nextSlotIndex + 1) % pool.slots.length;

  const slot = pool.slots[slotIndex];
  slot.active = true;
  slot.x = safeX;
  slot.y = safeY;
  slot.z = safeZ;
  slot.kind = kind;
  slot.startSec = safeTime;
  slot.durationSec = safeDuration;

  return true;
}

// Module-level static pre-allocated typed scratch buffer for 4x4 matrix updates (16 floats)
const _mat4Scratch = new Float32Array(16);

function setIdentityMatrixScratch(): void {
  _mat4Scratch[0] = 1;
  _mat4Scratch[1] = 0;
  _mat4Scratch[2] = 0;
  _mat4Scratch[3] = 0;
  _mat4Scratch[4] = 0;
  _mat4Scratch[5] = 1;
  _mat4Scratch[6] = 0;
  _mat4Scratch[7] = 0;
  _mat4Scratch[8] = 0;
  _mat4Scratch[9] = 0;
  _mat4Scratch[10] = 1;
  _mat4Scratch[11] = 0;
  _mat4Scratch[12] = 0;
  _mat4Scratch[13] = 0;
  _mat4Scratch[14] = 0;
  _mat4Scratch[15] = 1;
}

function setScaleTranslationMatrixScratch(
  sx: number,
  sy: number,
  sz: number,
  tx: number,
  ty: number,
  tz: number,
): void {
  _mat4Scratch[0] = sx;
  _mat4Scratch[1] = 0;
  _mat4Scratch[2] = 0;
  _mat4Scratch[3] = 0;
  _mat4Scratch[4] = 0;
  _mat4Scratch[5] = sy;
  _mat4Scratch[6] = 0;
  _mat4Scratch[7] = 0;
  _mat4Scratch[8] = 0;
  _mat4Scratch[9] = 0;
  _mat4Scratch[10] = sz;
  _mat4Scratch[11] = 0;
  _mat4Scratch[12] = tx;
  _mat4Scratch[13] = ty;
  _mat4Scratch[14] = tz;
  _mat4Scratch[15] = 1;
}

/**
 * Writes expanding ripple ring transforms into an InstancedMesh matrix array.
 * Zero per-frame memory allocation.
 * Returns the count of active ripple instances.
 */
export function writeTouchRippleMatrices(
  pool: TouchFeedbackPool,
  targetArray: Float32Array,
  currentTimeSec: number,
  prefersReducedMotion = false,
): number {
  if (!pool || !targetArray) return 0;
  const safeTime = clampFinite(currentTimeSec, 0, Number.MAX_SAFE_INTEGER, 0);

  let activeCount = 0;
  const maxSlots = Math.min(pool.slots.length, Math.floor(targetArray.length / 16));

  for (let i = 0; i < maxSlots; i += 1) {
    const slot = pool.slots[i];
    if (!slot.active) continue;

    const elapsed = safeTime - slot.startSec;
    if (elapsed < 0 || elapsed > slot.durationSec) {
      slot.active = false;
      continue;
    }

    const t = prefersReducedMotion ? 1.0 : elapsed / slot.durationSec;
    // Ring expands from 0.15 to ~1.4 world units
    const radius = prefersReducedMotion ? 0.6 : 0.18 + t * 1.25;
    // Thickness scale softens as it expands
    const scaleY = prefersReducedMotion ? 0.6 : Math.max(0.05, (1.0 - t) * 0.85);

    setScaleTranslationMatrixScratch(
      radius,
      scaleY,
      radius,
      slot.x,
      slot.y + 0.04, // slight hover above terrain to avoid z-fighting
      slot.z,
    );

    const offset = activeCount * 16;
    for (let m = 0; m < 16; m += 1) {
      targetArray[offset + m] = _mat4Scratch[m];
    }
    activeCount += 1;
  }

  return activeCount;
}

/**
 * Writes radiating sparkles/dust particles into an InstancedMesh matrix array.
 * Zero per-frame memory allocation.
 * Returns the count of active sparkle instances.
 */
export function writeTouchSparkleMatrices(
  pool: TouchFeedbackPool,
  targetArray: Float32Array,
  currentTimeSec: number,
  prefersReducedMotion = false,
): number {
  if (!pool || !targetArray) return 0;
  if (prefersReducedMotion) return 0;

  const safeTime = clampFinite(currentTimeSec, 0, Number.MAX_SAFE_INTEGER, 0);
  let activeCount = 0;
  const maxCapacity = Math.floor(targetArray.length / 16);

  for (let i = 0; i < pool.slots.length; i += 1) {
    const slot = pool.slots[i];
    if (!slot.active) continue;

    const elapsed = safeTime - slot.startSec;
    if (elapsed < 0 || elapsed > slot.durationSec) {
      continue;
    }

    const t = elapsed / slot.durationSec;
    // Sparkles burst outward and arc slightly downward
    for (let p = 0; p < SPARKLES_PER_TOUCH; p += 1) {
      if (activeCount >= maxCapacity) break;

      const angle = (p / SPARKLES_PER_TOUCH) * Math.PI * 2 + (i * 0.73);
      const speed = 0.55 + (p % 3) * 0.22;
      const dist = t * speed;
      const height = Math.sin(t * Math.PI) * 0.38 - t * 0.12;
      const scale = Math.max(0.001, (1.0 - t) * (0.07 + (p % 2) * 0.03));

      const px = slot.x + Math.cos(angle) * dist;
      const py = slot.y + Math.max(0.02, height);
      const pz = slot.z + Math.sin(angle) * dist;

      setScaleTranslationMatrixScratch(scale, scale, scale, px, py, pz);

      const offset = activeCount * 16;
      for (let m = 0; m < 16; m += 1) {
        targetArray[offset + m] = _mat4Scratch[m];
      }
      activeCount += 1;
    }
  }

  return activeCount;
}

/**
 * Safely triggers procedural audio cue and mobile haptics for instant game feel.
 */
export function triggerTouchGameFeel(
  cue: SfxCueType = 'terra_touch',
  options?: TriggerTouchGameFeelOptions,
): boolean {
  if (options?.muted) {
    return false;
  }
  const safeVolume = clampFinite(options?.volume, 0.01, 1.0, 0.7);
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

  try {
    const controller = getSharedAudioHapticController();
    const decision = controller.requestPlayback({
      soundId: cue,
      channel: 'sfx',
      durationMs: 120,
      nowMs,
      priority: 2,
      hapticPattern: options?.hapticPattern ?? 'tap',
      reducedMotion: options?.prefersReducedMotion,
    });

    if (decision.allowed) {
      return playProceduralSfxCue(cue, decision.effectiveGain > 0 ? decision.effectiveGain : safeVolume);
    }
    return false;
  } catch {
    return false;
  }
}
