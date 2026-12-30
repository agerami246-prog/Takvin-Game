/**
 * Phase 27 — Combat VFX & Animation Sync with Fixed Zero-Allocation Object Pool (Wave 6).
 *
 * Pure, deterministic, zero-allocation-friendly, SSR/test-safe combat VFX pool
 * and animation-cue sync engine. Zero side effects on import and zero mandatory
 * `window` / `document` / `WebGL` dependencies.
 */
import {
  isUnitAnimState,
  type UnitAnimState,
} from './raceAnimationControllerEngine';
import {
  isThermalPresetId,
  type ThermalPresetId,
} from './thermalPerformanceEngine';

export type CombatVfxKind =
  | 'melee_hit'
  | 'magic_cast'
  | 'crit_slash'
  | 'level_up'
  | 'shield_block'
  | 'heal_pulse';

export interface VfxThermalPoolPolicy {
  readonly maxActiveVfx: number;
  readonly maxParticlesPerBurst: number;
  readonly enableSecondarySparks: boolean;
  readonly durationScale: number;
}

export interface PooledCombatVfxSlot {
  active: boolean;
  id: number;
  kind: CombatVfxKind;
  x: number;
  y: number;
  z: number;
  elapsedMs: number;
  durationMs: number;
  scale: number;
  intensity: number;
  colorHex: string;
  progress: number;
}

export interface CombatVfxPoolState {
  readonly slots: ReadonlyArray<PooledCombatVfxSlot>;
  readonly capacity: number;
  activeCount: number;
  totalSpawned: number;
  totalRecycled: number;
  nextId: number;
}

export interface AnimVfxSyncCue {
  readonly triggerAtNormalizedTime: number;
  readonly vfxKind: CombatVfxKind;
  readonly defaultColorHex: string;
  readonly defaultDurationMs: number;
}

export interface SpawnCombatVfxOptions {
  readonly kind: CombatVfxKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly colorHex?: string;
  readonly durationMs?: number;
  readonly intensity?: number;
  readonly presetId?: ThermalPresetId;
}

export const COMBAT_VFX_KINDS: ReadonlyArray<CombatVfxKind> = Object.freeze([
  'melee_hit',
  'magic_cast',
  'crit_slash',
  'level_up',
  'shield_block',
  'heal_pulse',
]);

const DEFAULT_POOL_CAPACITY = 24;
const MIN_POOL_CAPACITY = 4;
const MAX_POOL_CAPACITY = 64;
const MIN_DURATION_MS = 16;
const MAX_DURATION_MS = 60000;
const MIN_INTENSITY = 0.1;
const MAX_INTENSITY = 5.0;

const VFX_THERMAL_POLICIES: Readonly<Record<ThermalPresetId, VfxThermalPoolPolicy>> =
  Object.freeze({
    ultra_cool: Object.freeze({
      maxActiveVfx: 12,
      maxParticlesPerBurst: 4,
      enableSecondarySparks: false,
      durationScale: 0.85,
    }),
    balanced: Object.freeze({
      maxActiveVfx: 24,
      maxParticlesPerBurst: 8,
      enableSecondarySparks: true,
      durationScale: 1.0,
    }),
    high_quality: Object.freeze({
      maxActiveVfx: 48,
      maxParticlesPerBurst: 14,
      enableSecondarySparks: true,
      durationScale: 1.0,
    }),
  });

const VFX_KIND_DEFAULTS: Readonly<
  Record<CombatVfxKind, { readonly colorHex: string; readonly durationMs: number }>
> = Object.freeze({
  melee_hit: Object.freeze({ colorHex: '#fbbf24', durationMs: 320 }),
  magic_cast: Object.freeze({ colorHex: '#c084fc', durationMs: 420 }),
  crit_slash: Object.freeze({ colorHex: '#f43f5e', durationMs: 380 }),
  level_up: Object.freeze({ colorHex: '#fde047', durationMs: 650 }),
  shield_block: Object.freeze({ colorHex: '#38bdf8', durationMs: 360 }),
  heal_pulse: Object.freeze({ colorHex: '#34d399', durationMs: 480 }),
});

const ATTACK_IMPACT_NORMALIZED_TIME = 0.42;
const CELEBRATE_BURST_NORMALIZED_TIME = 0.15;
const DEFAULT_OVERRIDE_NORMALIZED_TIME = 0.25;

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export function isCombatVfxKind(value: unknown): value is CombatVfxKind {
  return (
    value === 'melee_hit' ||
    value === 'magic_cast' ||
    value === 'crit_slash' ||
    value === 'level_up' ||
    value === 'shield_block' ||
    value === 'heal_pulse'
  );
}

function sanitizeFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function sanitizePositiveFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

function clampFinite(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitizeColorHex(colorHex: unknown, fallback: string): string {
  if (typeof colorHex === 'string') {
    const trimmed = colorHex.trim();
    if (HEX_COLOR_PATTERN.test(trimmed)) {
      return trimmed;
    }
  }
  return fallback;
}

/**
 * Resolves the thermal VFX pool budget & particle policy for the active preset.
 * Falls back cleanly to `'balanced'` when `presetId` is omitted or invalid.
 */
export function resolveVfxThermalPoolPolicy(
  presetId?: ThermalPresetId,
): VfxThermalPoolPolicy {
  if (isThermalPresetId(presetId)) {
    return VFX_THERMAL_POLICIES[presetId];
  }
  return VFX_THERMAL_POLICIES.balanced;
}

/**
 * Resolves the deterministic animation-timeline VFX sync cue for a unit animation state.
 * - `'attack'` -> impact trigger at `0.42` normalized time (`kindOverride ?? 'melee_hit'`).
 * - `'celebrate'` -> `'level_up'` trigger at `0.15` normalized time.
 * - `'idle'` / `'walk'` -> `null` unless a valid `kindOverride` is explicitly supplied.
 */
export function resolveAnimVfxSyncCue(
  animState: UnitAnimState,
  kindOverride?: CombatVfxKind,
): AnimVfxSyncCue | null {
  const safeState: UnitAnimState = isUnitAnimState(animState) ? animState : 'idle';
  const hasValidOverride = isCombatVfxKind(kindOverride);

  if (safeState === 'attack') {
    const vfxKind: CombatVfxKind = hasValidOverride ? kindOverride : 'melee_hit';
    const defaults = VFX_KIND_DEFAULTS[vfxKind];
    return Object.freeze({
      triggerAtNormalizedTime: ATTACK_IMPACT_NORMALIZED_TIME,
      vfxKind,
      defaultColorHex: defaults.colorHex,
      defaultDurationMs: defaults.durationMs,
    });
  }

  if (safeState === 'celebrate') {
    const vfxKind: CombatVfxKind = hasValidOverride ? kindOverride : 'level_up';
    const defaults = VFX_KIND_DEFAULTS[vfxKind];
    return Object.freeze({
      triggerAtNormalizedTime: CELEBRATE_BURST_NORMALIZED_TIME,
      vfxKind,
      defaultColorHex: defaults.colorHex,
      defaultDurationMs: defaults.durationMs,
    });
  }

  if (hasValidOverride) {
    const defaults = VFX_KIND_DEFAULTS[kindOverride];
    return Object.freeze({
      triggerAtNormalizedTime: DEFAULT_OVERRIDE_NORMALIZED_TIME,
      vfxKind: kindOverride,
      defaultColorHex: defaults.colorHex,
      defaultDurationMs: defaults.durationMs,
    });
  }

  return null;
}

/**
 * Deterministically returns `true` only when the animation timeline crosses
 * `cue.triggerAtNormalizedTime` during the step `[prevNormalizedTime -> nextNormalizedTime]`,
 * supporting loop wrap-around cleanly and rejecting non-finite or negative inputs.
 */
export function shouldFireSyncedVfxCue(
  prevNormalizedTime: number,
  nextNormalizedTime: number,
  cue: AnimVfxSyncCue | null,
): boolean {
  if (!cue || typeof cue !== 'object') {
    return false;
  }
  if (
    typeof prevNormalizedTime !== 'number' ||
    !Number.isFinite(prevNormalizedTime) ||
    prevNormalizedTime < 0 ||
    typeof nextNormalizedTime !== 'number' ||
    !Number.isFinite(nextNormalizedTime) ||
    nextNormalizedTime < 0
  ) {
    return false;
  }

  const trigger = cue.triggerAtNormalizedTime;
  if (
    typeof trigger !== 'number' ||
    !Number.isFinite(trigger) ||
    trigger < 0 ||
    trigger > 1
  ) {
    return false;
  }

  const delta = nextNormalizedTime - prevNormalizedTime;
  if (delta === 0) {
    return false;
  }

  // If an unwrapped forward step spans at least one full [0, 1] cycle,
  // every trigger point in [0, 1] is guaranteed to have been crossed.
  if (delta >= 1) {
    return true;
  }

  const prevWrapped = prevNormalizedTime >= 1 ? prevNormalizedTime % 1 : prevNormalizedTime;
  const nextWrapped = nextNormalizedTime >= 1 ? nextNormalizedTime % 1 : nextNormalizedTime;

  if (nextWrapped > prevWrapped) {
    return prevWrapped < trigger && nextWrapped >= trigger;
  }

  if (nextWrapped < prevWrapped) {
    // Wrap-around across cycle boundary (e.g. 0.92 -> 0.18).
    return prevWrapped < trigger || nextWrapped >= trigger;
  }

  return false;
}

/**
 * Pre-allocates a fixed pool of `PooledCombatVfxSlot` structs for zero per-frame allocations.
 * Clamps `capacity` safely into `[4, 64]` (default `24`).
 */
export function createCombatVfxPool(capacity = DEFAULT_POOL_CAPACITY): CombatVfxPoolState {
  const safeCapacity =
    typeof capacity === 'number' && Number.isFinite(capacity)
      ? Math.max(MIN_POOL_CAPACITY, Math.min(MAX_POOL_CAPACITY, Math.floor(capacity)))
      : DEFAULT_POOL_CAPACITY;

  const slots: PooledCombatVfxSlot[] = [];
  for (let i = 0; i < safeCapacity; i += 1) {
    slots.push({
      active: false,
      id: 0,
      kind: 'melee_hit',
      x: 0,
      y: 0,
      z: 0,
      elapsedMs: 0,
      durationMs: VFX_KIND_DEFAULTS.melee_hit.durationMs,
      scale: 1,
      intensity: 1,
      colorHex: VFX_KIND_DEFAULTS.melee_hit.colorHex,
      progress: 0,
    });
  }

  return {
    slots,
    capacity: safeCapacity,
    activeCount: 0,
    totalSpawned: 0,
    totalRecycled: 0,
    nextId: 1,
  };
}

/**
 * Activates a VFX burst inside `pool` strictly in-place (zero object allocation).
 * Respects `Math.min(pool.capacity, policy.maxActiveVfx)` and recycles the oldest
 * active slot when full so active VFX count and memory remain strictly bounded.
 */
export function spawnCombatVfxInPlace(
  pool: CombatVfxPoolState,
  options: SpawnCombatVfxOptions,
): PooledCombatVfxSlot | null {
  if (!pool || !Array.isArray(pool.slots) || pool.slots.length === 0 || !options) {
    return null;
  }

  const policy = resolveVfxThermalPoolPolicy(options.presetId);
  const effectiveCap = Math.max(
    1,
    Math.min(pool.capacity, pool.slots.length, policy.maxActiveVfx),
  );

  let currentActiveCount = 0;
  let firstInactiveWithinCap: PooledCombatVfxSlot | null = null;
  let oldestActiveSlot: PooledCombatVfxSlot | null = null;

  for (let i = 0; i < pool.slots.length; i += 1) {
    const slot = pool.slots[i];
    if (slot.active) {
      currentActiveCount += 1;
      if (
        !oldestActiveSlot ||
        slot.elapsedMs > oldestActiveSlot.elapsedMs ||
        (slot.elapsedMs === oldestActiveSlot.elapsedMs && slot.id < oldestActiveSlot.id)
      ) {
        oldestActiveSlot = slot;
      }
    } else if (i < effectiveCap && !firstInactiveWithinCap) {
      firstInactiveWithinCap = slot;
    }
  }

  let targetSlot: PooledCombatVfxSlot | null = null;
  let recycled = false;

  if (currentActiveCount < effectiveCap && firstInactiveWithinCap) {
    targetSlot = firstInactiveWithinCap;
  } else if (oldestActiveSlot) {
    targetSlot = oldestActiveSlot;
    recycled = true;
  } else if (firstInactiveWithinCap) {
    targetSlot = firstInactiveWithinCap;
  }

  if (!targetSlot) {
    return null;
  }

  const safeKind: CombatVfxKind = isCombatVfxKind(options.kind) ? options.kind : 'melee_hit';
  const defaults = VFX_KIND_DEFAULTS[safeKind];

  const baseDurationMs = sanitizePositiveFinite(options.durationMs, defaults.durationMs);
  const scaledDurationMs = clampFinite(
    Math.round(baseDurationMs * policy.durationScale),
    MIN_DURATION_MS,
    MAX_DURATION_MS,
    defaults.durationMs,
  );

  const rawIntensity =
    typeof options.intensity === 'number' &&
    Number.isFinite(options.intensity) &&
    options.intensity > 0
      ? options.intensity
      : 1;
  const safeIntensity = clampFinite(rawIntensity, MIN_INTENSITY, MAX_INTENSITY, 1);

  targetSlot.active = true;
  targetSlot.id = pool.nextId;
  targetSlot.kind = safeKind;
  targetSlot.x = sanitizeFinite(options.x, 0);
  targetSlot.y = sanitizeFinite(options.y, 0);
  targetSlot.z = sanitizeFinite(options.z, 0);
  targetSlot.elapsedMs = 0;
  targetSlot.durationMs = scaledDurationMs;
  targetSlot.intensity = safeIntensity;
  targetSlot.scale = safeIntensity;
  targetSlot.colorHex = sanitizeColorHex(options.colorHex, defaults.colorHex);
  targetSlot.progress = 0;

  pool.nextId += 1;
  pool.totalSpawned += 1;
  if (recycled) {
    pool.totalRecycled += 1;
    pool.activeCount = currentActiveCount;
  } else {
    pool.activeCount = currentActiveCount + 1;
  }

  return targetSlot;
}

/**
 * Advances all active VFX slots in-place by `deltaMs`, computes normalized `progress`,
 * deactivates expired slots, and returns the updated `pool.activeCount`.
 * Non-finite or non-positive `deltaMs` inputs are safely ignored.
 */
export function stepCombatVfxPoolInPlace(
  pool: CombatVfxPoolState,
  deltaMs: number,
): number {
  if (!pool || !Array.isArray(pool.slots)) {
    return 0;
  }

  if (typeof deltaMs !== 'number' || !Number.isFinite(deltaMs) || deltaMs <= 0) {
    let existingActive = 0;
    for (let i = 0; i < pool.slots.length; i += 1) {
      if (pool.slots[i].active) {
        existingActive += 1;
      }
    }
    pool.activeCount = existingActive;
    return existingActive;
  }

  let activeCount = 0;
  for (let i = 0; i < pool.slots.length; i += 1) {
    const slot = pool.slots[i];
    if (!slot.active) {
      continue;
    }

    slot.elapsedMs += deltaMs;
    const safeDuration =
      typeof slot.durationMs === 'number' &&
      Number.isFinite(slot.durationMs) &&
      slot.durationMs > 0
        ? slot.durationMs
        : VFX_KIND_DEFAULTS.melee_hit.durationMs;

    if (slot.elapsedMs >= safeDuration) {
      slot.progress = 1;
      slot.active = false;
    } else {
      const ratio = slot.elapsedMs / safeDuration;
      slot.progress = ratio < 0 ? 0 : ratio > 1 ? 1 : ratio;
      activeCount += 1;
    }
  }

  pool.activeCount = activeCount;
  return activeCount;
}

/**
 * Cleanly deactivates all pooled slots and resets progress/elapsed timers for teardown/reset.
 */
export function resetCombatVfxPoolInPlace(pool: CombatVfxPoolState): void {
  if (!pool || !Array.isArray(pool.slots)) {
    return;
  }

  for (let i = 0; i < pool.slots.length; i += 1) {
    const slot = pool.slots[i];
    slot.active = false;
    slot.elapsedMs = 0;
    slot.progress = 0;
  }
  pool.activeCount = 0;
}
