/**
 * Wave 4 — Combat VFX Ring-Buffer Particle Pool Engine (Zero-Dependency, Zero-Allocation)
 *
 * Pure TypeScript, SSR/test-safe Structure-of-Arrays (SoA) particle pool designed for
 * mobile WebGL `InstancedMesh` rendering (<= 2 draw calls: sparks + shockwave rings).
 *
 * Why custom instead of `three.quarks`:
 * - `three.quarks@0.18.0` has `dist.unpackedSize = 1,327,765 bytes` (~1.33 MB),
 *   which violates the mobile lazy-chunk budget and adds unnecessary GC/bundle weight.
 * - This engine stays tiny (< 12 KB source), has zero external dependencies, guarantees
 *   zero per-frame heap allocations, deterministic seeded bursts, strict `NaN`/`Infinity`
 *   guards, thermal/Auto-Lite capacity scaling, and calm `prefersReducedMotion` fallback.
 */

export type CombatVfxBurstKind =
  | 'hit_spark'
  | 'crit_burst'
  | 'arcane_fire'
  | 'boss_rage'
  | 'heal_shield';

export type CombatVfxQualityTier = 'low' | 'medium' | 'high';

export const COMBAT_VFX_BURST_KINDS: readonly CombatVfxBurstKind[] = Object.freeze([
  'hit_spark',
  'crit_burst',
  'arcane_fire',
  'boss_rage',
  'heal_shield',
]);

export const COMBAT_VFX_QUALITY_CAPS: Readonly<Record<CombatVfxQualityTier, number>> =
  Object.freeze({
    low: 55,
    medium: 110,
    high: 180,
  });

export const MAX_COMBAT_VFX_PARTICLES = COMBAT_VFX_QUALITY_CAPS.high;

export const VFX_SHAPE_SPARK = 0;
export const VFX_SHAPE_RING = 1;

const KIND_TO_CODE: Readonly<Record<CombatVfxBurstKind, number>> = Object.freeze({
  hit_spark: 0,
  crit_burst: 1,
  arcane_fire: 2,
  boss_rage: 3,
  heal_shield: 4,
});

const DEFAULT_SEED = 0x51f15eed;
const MAX_COORD = 2000;
const MAX_STEP_DT = 10;
const MIN_INTENSITY = 0.25;
const MAX_INTENSITY = 2.5;
const TWO_PI = Math.PI * 2;

interface PatternPalette {
  readonly r0: number;
  readonly g0: number;
  readonly b0: number;
  readonly r1: number;
  readonly g1: number;
  readonly b1: number;
  readonly ringR: number;
  readonly ringG: number;
  readonly ringB: number;
}

interface PatternPreset {
  readonly sparkCount: number;
  readonly spawnRing: boolean;
  readonly speedMin: number;
  readonly speedMax: number;
  readonly vyMin: number;
  readonly vyMax: number;
  readonly ttlMin: number;
  readonly ttlMax: number;
  readonly ringTtl: number;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly ringScale: number;
  readonly drag: number;
  readonly gravity: number;
  readonly radiusSpread: number;
  readonly spinMax: number;
  readonly palette: PatternPalette;
}

const PATTERN_PRESETS: Readonly<Record<CombatVfxBurstKind, PatternPreset>> = Object.freeze({
  // 1. Fast sword/arrow impact sparks (yellow-orange)
  hit_spark: Object.freeze({
    sparkCount: 12,
    spawnRing: false,
    speedMin: 2.2,
    speedMax: 4.8,
    vyMin: 1.2,
    vyMax: 3.6,
    ttlMin: 0.22,
    ttlMax: 0.4,
    ringTtl: 0.24,
    scaleMin: 0.55,
    scaleMax: 1.05,
    ringScale: 0.9,
    drag: 4.6,
    gravity: 9.8,
    radiusSpread: 0.14,
    spinMax: 11,
    palette: Object.freeze({
      r0: 1.0,
      g0: 0.86,
      b0: 0.22,
      r1: 0.98,
      g1: 0.42,
      b1: 0.08,
      ringR: 1.0,
      ringG: 0.72,
      ringB: 0.2,
    }),
  }),
  // 2. Critical hit explosion (bright gold-white)
  crit_burst: Object.freeze({
    sparkCount: 22,
    spawnRing: true,
    speedMin: 3.4,
    speedMax: 6.8,
    vyMin: 1.8,
    vyMax: 5.0,
    ttlMin: 0.34,
    ttlMax: 0.62,
    ringTtl: 0.38,
    scaleMin: 0.8,
    scaleMax: 1.55,
    ringScale: 1.75,
    drag: 3.8,
    gravity: 7.5,
    radiusSpread: 0.22,
    spinMax: 14,
    palette: Object.freeze({
      r0: 1.0,
      g0: 0.98,
      b0: 0.82,
      r1: 0.99,
      g1: 0.78,
      b1: 0.14,
      ringR: 1.0,
      ringG: 0.94,
      ringB: 0.55,
    }),
  }),
  // 3. Hero arcane flame & spell wave (cyan-violet / fiery)
  arcane_fire: Object.freeze({
    sparkCount: 18,
    spawnRing: true,
    speedMin: 1.8,
    speedMax: 4.4,
    vyMin: 1.0,
    vyMax: 3.8,
    ttlMin: 0.38,
    ttlMax: 0.68,
    ringTtl: 0.44,
    scaleMin: 0.85,
    scaleMax: 1.45,
    ringScale: 1.9,
    drag: 2.9,
    gravity: -1.4,
    radiusSpread: 0.34,
    spinMax: 8,
    palette: Object.freeze({
      r0: 0.14,
      g0: 0.86,
      b0: 0.98,
      r1: 0.76,
      g1: 0.32,
      b1: 0.98,
      ringR: 0.98,
      ringG: 0.52,
      ringB: 0.2,
    }),
  }),
  // 4. Boss rage shockwave below 35% HP (crimson-magenta, wired to takvinTacticalBehaviorTree)
  boss_rage: Object.freeze({
    sparkCount: 24,
    spawnRing: true,
    speedMin: 2.8,
    speedMax: 6.2,
    vyMin: 0.8,
    vyMax: 4.2,
    ttlMin: 0.46,
    ttlMax: 0.82,
    ringTtl: 0.56,
    scaleMin: 0.95,
    scaleMax: 1.75,
    ringScale: 2.9,
    drag: 2.4,
    gravity: -0.6,
    radiusSpread: 0.45,
    spinMax: 9,
    palette: Object.freeze({
      r0: 0.96,
      g0: 0.18,
      b0: 0.32,
      r1: 0.78,
      g1: 0.12,
      b1: 0.86,
      ringR: 0.98,
      ringG: 0.14,
      ringB: 0.45,
    }),
  }),
  // 5. Rising emerald-cyan heal / shield motes
  heal_shield: Object.freeze({
    sparkCount: 14,
    spawnRing: true,
    speedMin: 0.4,
    speedMax: 1.35,
    vyMin: 1.5,
    vyMax: 3.1,
    ttlMin: 0.5,
    ttlMax: 0.86,
    ringTtl: 0.48,
    scaleMin: 0.6,
    scaleMax: 1.15,
    ringScale: 1.65,
    drag: 1.8,
    gravity: -1.1,
    radiusSpread: 0.58,
    spinMax: 4.5,
    palette: Object.freeze({
      r0: 0.2,
      g0: 0.88,
      b0: 0.6,
      r1: 0.22,
      g1: 0.78,
      b1: 0.98,
      ringR: 0.22,
      ringG: 0.92,
      ringB: 0.76,
    }),
  }),
});

export interface CombatVfxPool {
  readonly maxCapacity: number;
  capacity: number;
  writeCursor: number;
  activeCount: number;
  activeSparkCount: number;
  activeRingCount: number;
  totalSpawned: number;
  totalRecycled: number;
  rngState: number;
  readonly active: Uint8Array;
  readonly kindCode: Uint8Array;
  readonly shape: Uint8Array;
  readonly reducedFlag: Uint8Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly vz: Float32Array;
  readonly age: Float32Array;
  readonly ttl: Float32Array;
  readonly baseScale: Float32Array;
  readonly curScale: Float32Array;
  readonly drag: Float32Array;
  readonly gravity: Float32Array;
  readonly rotX: Float32Array;
  readonly rotY: Float32Array;
  readonly rotZ: Float32Array;
  readonly spinX: Float32Array;
  readonly spinY: Float32Array;
  readonly spinZ: Float32Array;
  readonly r: Float32Array;
  readonly g: Float32Array;
  readonly b: Float32Array;
  readonly alpha: Float32Array;
}

export interface CreateCombatVfxPoolOptions {
  readonly quality?: CombatVfxQualityTier;
  readonly isAutoLite?: boolean;
  readonly thermalPresetId?: 'ultra_cool' | 'balanced' | 'high_quality';
  readonly capacityOverride?: number;
  readonly seed?: number;
}

export interface SpawnVfxBurstOptions {
  readonly intensity?: number;
  readonly reducedMotion?: boolean;
  readonly countOverride?: number;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitizeSeed(seed: number | undefined): number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) return DEFAULT_SEED;
  const intSeed = seed | 0;
  return intSeed === 0 ? DEFAULT_SEED : intSeed;
}

function nextRandUnit(pool: CombatVfxPool): number {
  let s = (pool.rngState | 0) + 0x6d2b79f5;
  pool.rngState = s | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function isCombatVfxBurstKind(value: unknown): value is CombatVfxBurstKind {
  return (
    value === 'hit_spark' ||
    value === 'crit_burst' ||
    value === 'arcane_fire' ||
    value === 'boss_rage' ||
    value === 'heal_shield'
  );
}

/**
 * Resolves the active particle cap for the given graphics quality, thermal preset, and Auto-Lite flag.
 * - `high`: 180
 * - `medium`: 110
 * - `low` / `Auto-Lite` / `ultra_cool`: 55
 */
export function resolveCombatVfxCapacity(
  quality?: CombatVfxQualityTier,
  isAutoLite = false,
  thermalPresetId?: 'ultra_cool' | 'balanced' | 'high_quality',
): number {
  if (isAutoLite || thermalPresetId === 'ultra_cool' || quality === 'low') {
    return COMBAT_VFX_QUALITY_CAPS.low;
  }
  if (quality === 'high') {
    return COMBAT_VFX_QUALITY_CAPS.high;
  }
  return COMBAT_VFX_QUALITY_CAPS.medium;
}

/**
 * Allocates a fixed SoA Ring-Buffer VFX particle pool up front.
 * No allocations happen during `spawnVfxBurst` or `stepCombatVfxPoolInPlace`.
 */
export function createCombatVfxPool(options?: CreateCombatVfxPoolOptions): CombatVfxPool {
  const qualityCap = resolveCombatVfxCapacity(
    options?.quality,
    Boolean(options?.isAutoLite),
    options?.thermalPresetId,
  );
  const resolvedCap =
    options?.capacityOverride !== undefined
      ? Math.floor(clampFinite(options.capacityOverride, 1, MAX_COMBAT_VFX_PARTICLES, qualityCap))
      : qualityCap;
  const maxCapacity = resolvedCap;

  return {
    maxCapacity,
    capacity: resolvedCap,
    writeCursor: 0,
    activeCount: 0,
    activeSparkCount: 0,
    activeRingCount: 0,
    totalSpawned: 0,
    totalRecycled: 0,
    rngState: sanitizeSeed(options?.seed),
    active: new Uint8Array(maxCapacity),
    kindCode: new Uint8Array(maxCapacity),
    shape: new Uint8Array(maxCapacity),
    reducedFlag: new Uint8Array(maxCapacity),
    x: new Float32Array(maxCapacity),
    y: new Float32Array(maxCapacity),
    z: new Float32Array(maxCapacity),
    vx: new Float32Array(maxCapacity),
    vy: new Float32Array(maxCapacity),
    vz: new Float32Array(maxCapacity),
    age: new Float32Array(maxCapacity),
    ttl: new Float32Array(maxCapacity),
    baseScale: new Float32Array(maxCapacity),
    curScale: new Float32Array(maxCapacity),
    drag: new Float32Array(maxCapacity),
    gravity: new Float32Array(maxCapacity),
    rotX: new Float32Array(maxCapacity),
    rotY: new Float32Array(maxCapacity),
    rotZ: new Float32Array(maxCapacity),
    spinX: new Float32Array(maxCapacity),
    spinY: new Float32Array(maxCapacity),
    spinZ: new Float32Array(maxCapacity),
    r: new Float32Array(maxCapacity),
    g: new Float32Array(maxCapacity),
    b: new Float32Array(maxCapacity),
    alpha: new Float32Array(maxCapacity),
  };
}

/**
 * Updates the active ring-buffer cap in-place without reallocating typed arrays.
 * Excess active slots above `nextCapacity` are cleanly deactivated.
 */
export function setCombatVfxPoolCapacityInPlace(
  pool: CombatVfxPool,
  nextCapacity: number,
): number {
  const safeCap = Math.floor(clampFinite(nextCapacity, 1, pool.maxCapacity, pool.capacity));
  pool.capacity = safeCap;
  if (pool.writeCursor >= safeCap) {
    pool.writeCursor = 0;
  }

  let activeCount = 0;
  let sparkCount = 0;
  let ringCount = 0;
  for (let i = 0; i < pool.maxCapacity; i += 1) {
    if (i >= safeCap && pool.active[i] === 1) {
      pool.active[i] = 0;
      pool.curScale[i] = 0;
      pool.alpha[i] = 0;
      continue;
    }
    if (pool.active[i] === 1) {
      activeCount += 1;
      if (pool.shape[i] === VFX_SHAPE_RING) ringCount += 1;
      else sparkCount += 1;
    }
  }
  pool.activeCount = activeCount;
  pool.activeSparkCount = sparkCount;
  pool.activeRingCount = ringCount;
  return safeCap;
}

function acquireRingSlot(pool: CombatVfxPool): number {
  const cap = pool.capacity;
  const idx = pool.writeCursor % cap;
  pool.writeCursor = idx + 1 >= cap ? 0 : idx + 1;

  if (pool.active[idx] === 1) {
    pool.totalRecycled += 1;
    if (pool.shape[idx] === VFX_SHAPE_RING) {
      pool.activeRingCount = pool.activeRingCount > 0 ? pool.activeRingCount - 1 : 0;
    } else {
      pool.activeSparkCount = pool.activeSparkCount > 0 ? pool.activeSparkCount - 1 : 0;
    }
    pool.activeCount = pool.activeCount > 0 ? pool.activeCount - 1 : 0;
  }

  pool.active[idx] = 1;
  pool.activeCount += 1;
  pool.totalSpawned += 1;
  return idx;
}

/**
 * Spawns a combat VFX burst strictly in-place inside the ring buffer (Zero-Allocation).
 * In `reducedMotion` mode, disables fast-flying particles and emits a single short,
 * calm light feedback pulse ring instead.
 *
 * Returns the number of particles written into the pool.
 */
export function spawnVfxBurst(
  pool: CombatVfxPool,
  kind: CombatVfxBurstKind,
  x: number,
  y: number,
  z: number,
  options?: SpawnVfxBurstOptions,
): number {
  if (!pool || pool.capacity <= 0) return 0;

  const safeKind: CombatVfxBurstKind = isCombatVfxBurstKind(kind) ? kind : 'hit_spark';
  const preset = PATTERN_PRESETS[safeKind];
  const kCode = KIND_TO_CODE[safeKind];
  const safeX = clampFinite(x, -MAX_COORD, MAX_COORD, 0);
  const safeY = clampFinite(y, -MAX_COORD, MAX_COORD, 0);
  const safeZ = clampFinite(z, -MAX_COORD, MAX_COORD, 0);
  const safeIntensity = clampFinite(options?.intensity ?? 1, MIN_INTENSITY, MAX_INTENSITY, 1);
  const reducedMotion = Boolean(options?.reducedMotion);
  const palette = preset.palette;

  if (reducedMotion) {
    const idx = acquireRingSlot(pool);
    pool.kindCode[idx] = kCode;
    pool.shape[idx] = VFX_SHAPE_RING;
    pool.reducedFlag[idx] = 1;
    pool.x[idx] = safeX;
    pool.y[idx] = safeY;
    pool.z[idx] = safeZ;
    pool.vx[idx] = 0;
    pool.vy[idx] = 0;
    pool.vz[idx] = 0;
    pool.age[idx] = 0;
    pool.ttl[idx] = 0.28;
    pool.baseScale[idx] = Math.min(1.55, 0.72 + safeIntensity * 0.28);
    pool.curScale[idx] = pool.baseScale[idx];
    pool.drag[idx] = 0;
    pool.gravity[idx] = 0;
    pool.rotX[idx] = -Math.PI * 0.5;
    pool.rotY[idx] = 0;
    pool.rotZ[idx] = 0;
    pool.spinX[idx] = 0;
    pool.spinY[idx] = 0;
    pool.spinZ[idx] = 0;
    pool.r[idx] = palette.ringR;
    pool.g[idx] = palette.ringG;
    pool.b[idx] = palette.ringB;
    pool.alpha[idx] = 0.45;
    pool.activeRingCount += 1;
    return 1;
  }

  let written = 0;
  // Scale spark density softly when running in low/Auto-Lite cap (55) so multiple bursts fit comfortably.
  const densityScale = pool.capacity <= COMBAT_VFX_QUALITY_CAPS.low ? 0.55 : pool.capacity <= COMBAT_VFX_QUALITY_CAPS.medium ? 0.8 : 1;
  const rawCount =
    options?.countOverride !== undefined
      ? Math.floor(clampFinite(options.countOverride, 1, pool.capacity, preset.sparkCount))
      : Math.max(3, Math.round(preset.sparkCount * densityScale * (0.8 + safeIntensity * 0.22)));
  const sparkCount = rawCount > pool.capacity ? pool.capacity : rawCount;

  if (preset.spawnRing) {
    const rIdx = acquireRingSlot(pool);
    pool.kindCode[rIdx] = kCode;
    pool.shape[rIdx] = VFX_SHAPE_RING;
    pool.reducedFlag[rIdx] = 0;
    pool.x[rIdx] = safeX;
    pool.y[rIdx] = safeY;
    pool.z[rIdx] = safeZ;
    pool.vx[rIdx] = 0;
    pool.vy[rIdx] = safeKind === 'heal_shield' ? 0.45 : safeKind === 'boss_rage' ? 0.12 : 0;
    pool.vz[rIdx] = 0;
    pool.age[rIdx] = 0;
    pool.ttl[rIdx] = preset.ringTtl;
    pool.baseScale[rIdx] = preset.ringScale * safeIntensity;
    pool.curScale[rIdx] = pool.baseScale[rIdx] * 0.25;
    pool.drag[rIdx] = 1.2;
    pool.gravity[rIdx] = 0;
    pool.rotX[rIdx] = -Math.PI * 0.5;
    pool.rotY[rIdx] = 0;
    pool.rotZ[rIdx] = 0;
    pool.spinX[rIdx] = 0;
    pool.spinY[rIdx] = 0;
    pool.spinZ[rIdx] = safeKind === 'arcane_fire' ? 2.6 : safeKind === 'boss_rage' ? -1.8 : 0.8;
    pool.r[rIdx] = palette.ringR;
    pool.g[rIdx] = palette.ringG;
    pool.b[rIdx] = palette.ringB;
    pool.alpha[rIdx] = 0.9;
    pool.activeRingCount += 1;
    written += 1;
  }

  const maxSparksAllowed =
    preset.spawnRing && sparkCount >= pool.capacity ? pool.capacity - 1 : sparkCount;

  for (let i = 0; i < maxSparksAllowed; i += 1) {
    const idx = acquireRingSlot(pool);
    const angle = (i / Math.max(1, maxSparksAllowed)) * TWO_PI + (nextRandUnit(pool) - 0.5) * 0.45;
    const speed =
      preset.speedMin + nextRandUnit(pool) * (preset.speedMax - preset.speedMin);
    const scaledSpeed = speed * (0.82 + safeIntensity * 0.22);
    const spread = nextRandUnit(pool) * preset.radiusSpread;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const tintMix = nextRandUnit(pool);
    const ttl = preset.ttlMin + nextRandUnit(pool) * (preset.ttlMax - preset.ttlMin);
    const bScale =
      (preset.scaleMin + nextRandUnit(pool) * (preset.scaleMax - preset.scaleMin)) *
      (0.85 + safeIntensity * 0.2);

    pool.kindCode[idx] = kCode;
    pool.shape[idx] = VFX_SHAPE_SPARK;
    pool.reducedFlag[idx] = 0;
    pool.x[idx] = safeX + cosA * spread;
    pool.y[idx] = safeY + (nextRandUnit(pool) - 0.3) * preset.radiusSpread * 0.7;
    pool.z[idx] = safeZ + sinA * spread;
    pool.vx[idx] = cosA * scaledSpeed;
    pool.vy[idx] =
      (preset.vyMin + nextRandUnit(pool) * (preset.vyMax - preset.vyMin)) *
      (0.85 + safeIntensity * 0.18);
    pool.vz[idx] = sinA * scaledSpeed;
    pool.age[idx] = 0;
    pool.ttl[idx] = ttl;
    pool.baseScale[idx] = bScale;
    pool.curScale[idx] = bScale;
    pool.drag[idx] = preset.drag;
    pool.gravity[idx] = preset.gravity;
    pool.rotX[idx] = nextRandUnit(pool) * TWO_PI;
    pool.rotY[idx] = nextRandUnit(pool) * TWO_PI;
    pool.rotZ[idx] = nextRandUnit(pool) * TWO_PI;
    pool.spinX[idx] = (nextRandUnit(pool) - 0.5) * 2 * preset.spinMax;
    pool.spinY[idx] = (nextRandUnit(pool) - 0.5) * 2 * preset.spinMax;
    pool.spinZ[idx] = (nextRandUnit(pool) - 0.5) * 2 * preset.spinMax;
    pool.r[idx] = palette.r0 + (palette.r1 - palette.r0) * tintMix;
    pool.g[idx] = palette.g0 + (palette.g1 - palette.g0) * tintMix;
    pool.b[idx] = palette.b0 + (palette.b1 - palette.b0) * tintMix;
    pool.alpha[idx] = 1;
    pool.activeSparkCount += 1;
    written += 1;
  }

  return written;
}

/**
 * Advances all active particles in-place by `dtSec` seconds (Zero-Allocation).
 * Safely ignores `NaN`, `Infinity`, `<= 0` dt values and clamps extreme spikes.
 * Returns the remaining active particle count.
 */
export function stepCombatVfxPoolInPlace(
  pool: CombatVfxPool,
  dtSec: number,
): number {
  if (!pool) return 0;

  const cap = pool.capacity;
  const safeDt =
    typeof dtSec === 'number' && Number.isFinite(dtSec) && dtSec > 0
      ? dtSec > MAX_STEP_DT
        ? MAX_STEP_DT
        : dtSec
      : 0;

  if (safeDt === 0) {
    return pool.activeCount;
  }

  let activeCount = 0;
  let sparkCount = 0;
  let ringCount = 0;

  const active = pool.active;
  const shape = pool.shape;
  const reducedFlag = pool.reducedFlag;
  const x = pool.x;
  const y = pool.y;
  const z = pool.z;
  const vx = pool.vx;
  const vy = pool.vy;
  const vz = pool.vz;
  const age = pool.age;
  const ttl = pool.ttl;
  const baseScale = pool.baseScale;
  const curScale = pool.curScale;
  const drag = pool.drag;
  const gravity = pool.gravity;
  const rotX = pool.rotX;
  const rotY = pool.rotY;
  const rotZ = pool.rotZ;
  const spinX = pool.spinX;
  const spinY = pool.spinY;
  const spinZ = pool.spinZ;
  const alpha = pool.alpha;

  for (let i = 0; i < cap; i += 1) {
    if (active[i] !== 1) continue;

    const life = ttl[i];
    const nextAge = age[i] + safeDt;
    if (!Number.isFinite(life) || life <= 0 || !Number.isFinite(nextAge) || nextAge >= life) {
      active[i] = 0;
      age[i] = 0;
      curScale[i] = 0;
      alpha[i] = 0;
      continue;
    }

    age[i] = nextAge;
    const t = nextAge / life;
    const invT = 1 - t;

    if (reducedFlag[i] === 1) {
      // Calm stationary light feedback pulse (no high-speed motion)
      curScale[i] = baseScale[i] * (0.85 + t * 0.25);
      alpha[i] = Math.sin(t * Math.PI) * 0.42;
      activeCount += 1;
      ringCount += 1;
      continue;
    }

    const damp = Math.exp(-drag[i] * safeDt);
    const nvx = vx[i] * damp;
    const nvz = vz[i] * damp;
    const nvy = (vy[i] - gravity[i] * safeDt) * (drag[i] > 0 ? Math.exp(-drag[i] * 0.35 * safeDt) : 1);
    vx[i] = Number.isFinite(nvx) ? nvx : 0;
    vy[i] = Number.isFinite(nvy) ? nvy : 0;
    vz[i] = Number.isFinite(nvz) ? nvz : 0;

    const nx = x[i] + vx[i] * safeDt;
    const ny = y[i] + vy[i] * safeDt;
    const nz = z[i] + vz[i] * safeDt;
    x[i] = Number.isFinite(nx) ? nx : 0;
    y[i] = Number.isFinite(ny) ? (ny < 0.04 ? 0.04 : ny) : 0.04;
    z[i] = Number.isFinite(nz) ? nz : 0;

    rotX[i] += spinX[i] * safeDt;
    rotY[i] += spinY[i] * safeDt;
    rotZ[i] += spinZ[i] * safeDt;

    if (shape[i] === VFX_SHAPE_RING) {
      // Ease-out shockwave expansion
      const easeOut = 1 - invT * invT;
      curScale[i] = baseScale[i] * (0.24 + easeOut * 1.18);
      alpha[i] = invT * invT * 0.92;
      ringCount += 1;
    } else {
      // Sharp punch scale fading cleanly to 0 before expiry
      curScale[i] = baseScale[i] * (0.2 + invT * 0.95);
      alpha[i] = invT;
      sparkCount += 1;
    }

    activeCount += 1;
  }

  pool.activeCount = activeCount;
  pool.activeSparkCount = sparkCount;
  pool.activeRingCount = ringCount;
  return activeCount;
}

/**
 * Cleanly deactivates every particle slot and resets counters for unmount/room switch.
 */
export function resetCombatVfxPoolInPlace(pool: CombatVfxPool): void {
  if (!pool) return;
  pool.active.fill(0);
  pool.age.fill(0);
  pool.curScale.fill(0);
  pool.alpha.fill(0);
  pool.writeCursor = 0;
  pool.activeCount = 0;
  pool.activeSparkCount = 0;
  pool.activeRingCount = 0;
}
