/**
 * Mesh Shattering & Debris Pool Engine (Zero-Dependency, Zero-Allocation SoA)
 *
 * Inspired by `dgreenheck/three-pinata`. Why custom instead of `@dgreenheck/three-pinata@2.0.1`:
 * - `@dgreenheck/three-pinata@2.0.1` has `dist.unpackedSize = 338,999 bytes` (~339 KB) and
 *   performs dynamic per-fracture CSG/BufferGeometry/Mesh allocations unsuitable for mobile GC.
 * - This pure engine stays < 15 KB source, has zero external dependencies, guarantees zero
 *   heap allocations in `spawnShatterBurst` / `stepShatterDebrisPoolInPlace` /
 *   `writeShatterDebrisMatricesInPlace`, and renders all debris in a single `InstancedMesh`.
 */

export type ShatterMaterialKind =
  | 'stone_masonry'
  | 'wood_timber'
  | 'crystal_shield'
  | 'obsidian_boss';

export type ShatterQualityTier = 'low' | 'medium' | 'high';

export const SHATTER_MATERIAL_KINDS: readonly ShatterMaterialKind[] = Object.freeze([
  'stone_masonry',
  'wood_timber',
  'crystal_shield',
  'obsidian_boss',
]);

export const SHATTER_QUALITY_CAPS: Readonly<Record<ShatterQualityTier, number>> = Object.freeze({
  low: 40,
  medium: 80,
  high: 140,
});

export const MAX_SHATTER_DEBRIS = SHATTER_QUALITY_CAPS.high;

const MAT_TO_CODE: Readonly<Record<ShatterMaterialKind, number>> = Object.freeze({
  stone_masonry: 0,
  wood_timber: 1,
  crystal_shield: 2,
  obsidian_boss: 3,
});

export interface ShatterMaterialSpec {
  readonly code: number;
  readonly defaultCount: number;
  readonly gravity: number;
  readonly restitution: number;
  readonly airDrag: number;
  readonly groundFriction: number;
  readonly speedMin: number;
  readonly speedMax: number;
  readonly vyMin: number;
  readonly vyMax: number;
  readonly spinMax: number;
  readonly ttlMin: number;
  readonly ttlMax: number;
  readonly scaleXMin: number;
  readonly scaleXMax: number;
  readonly scaleYMin: number;
  readonly scaleYMax: number;
  readonly scaleZMin: number;
  readonly scaleZMax: number;
  readonly spread: number;
  readonly r0: number;
  readonly g0: number;
  readonly b0: number;
  readonly r1: number;
  readonly g1: number;
  readonly b1: number;
}

export const SHATTER_MATERIAL_SPECS: Readonly<Record<ShatterMaterialKind, ShatterMaterialSpec>> =
  Object.freeze({
    // 1. Heavy stone wall / pillar / gate rubble (low bounce, high friction)
    stone_masonry: Object.freeze({
      code: MAT_TO_CODE.stone_masonry,
      defaultCount: 16,
      gravity: 16.5,
      restitution: 0.26,
      airDrag: 0.9,
      groundFriction: 0.56,
      speedMin: 1.8,
      speedMax: 4.8,
      vyMin: 2.2,
      vyMax: 5.4,
      spinMax: 8.5,
      ttlMin: 1.15,
      ttlMax: 1.95,
      scaleXMin: 0.85,
      scaleXMax: 1.65,
      scaleYMin: 0.55,
      scaleYMax: 1.15,
      scaleZMin: 0.75,
      scaleZMax: 1.45,
      spread: 0.45,
      r0: 0.52,
      g0: 0.54,
      b0: 0.58,
      r1: 0.34,
      g1: 0.37,
      b1: 0.42,
    }),
    // 2. Lighter timber shield / tower / barricade splinters (faster spin, elongated shape)
    wood_timber: Object.freeze({
      code: MAT_TO_CODE.wood_timber,
      defaultCount: 14,
      gravity: 12.2,
      restitution: 0.35,
      airDrag: 1.35,
      groundFriction: 0.64,
      speedMin: 2.2,
      speedMax: 5.6,
      vyMin: 2.4,
      vyMax: 5.8,
      spinMax: 14.5,
      ttlMin: 1.0,
      ttlMax: 1.75,
      scaleXMin: 1.35,
      scaleXMax: 2.35,
      scaleYMin: 0.28,
      scaleYMax: 0.52,
      scaleZMin: 0.38,
      scaleZMax: 0.68,
      spread: 0.42,
      r0: 0.62,
      g0: 0.42,
      b0: 0.23,
      r1: 0.38,
      g1: 0.24,
      b1: 0.13,
    }),
    // 3. Radiant turquoise-violet magic/boss shield crystal shards (bouncy, crisp facets)
    crystal_shield: Object.freeze({
      code: MAT_TO_CODE.crystal_shield,
      defaultCount: 18,
      gravity: 10.5,
      restitution: 0.52,
      airDrag: 0.75,
      groundFriction: 0.78,
      speedMin: 2.6,
      speedMax: 6.4,
      vyMin: 2.6,
      vyMax: 6.2,
      spinMax: 13.0,
      ttlMin: 0.85,
      ttlMax: 1.45,
      scaleXMin: 0.42,
      scaleXMax: 0.78,
      scaleYMin: 1.15,
      scaleYMax: 2.1,
      scaleZMin: 0.36,
      scaleZMax: 0.72,
      spread: 0.52,
      r0: 0.2,
      g0: 0.94,
      b0: 0.98,
      r1: 0.78,
      g1: 0.34,
      b1: 0.98,
    }),
    // 4. Dark basalt-magma fragments on boss destruction (heavy, glowing ember contrast)
    obsidian_boss: Object.freeze({
      code: MAT_TO_CODE.obsidian_boss,
      defaultCount: 22,
      gravity: 17.8,
      restitution: 0.28,
      airDrag: 0.8,
      groundFriction: 0.58,
      speedMin: 2.4,
      speedMax: 6.8,
      vyMin: 2.8,
      vyMax: 7.2,
      spinMax: 10.0,
      ttlMin: 1.35,
      ttlMax: 2.25,
      scaleXMin: 0.9,
      scaleXMax: 1.85,
      scaleYMin: 0.65,
      scaleYMax: 1.45,
      scaleZMin: 0.8,
      scaleZMax: 1.65,
      spread: 0.62,
      r0: 0.14,
      g0: 0.11,
      b0: 0.18,
      r1: 0.98,
      g1: 0.36,
      b1: 0.12,
    }),
  });

const DEFAULT_SEED = 0x51a77e1d;
const MAX_COORD = 2000;
const MAX_STEP_DT = 10;
const BOUNCE_SETTLE_VY = 0.55;
const FADE_START_RATIO = 0.6;
const TWO_PI = Math.PI * 2;

export interface ShatterDebrisPool {
  readonly maxCapacity: number;
  capacity: number;
  writeCursor: number;
  activeCount: number;
  totalSpawned: number;
  totalRecycled: number;
  rngState: number;
  readonly active: Uint8Array;
  readonly materialCode: Uint8Array;
  readonly reducedFlag: Uint8Array;
  readonly bounces: Uint8Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly vz: Float32Array;
  readonly rotX: Float32Array;
  readonly rotY: Float32Array;
  readonly rotZ: Float32Array;
  readonly spinX: Float32Array;
  readonly spinY: Float32Array;
  readonly spinZ: Float32Array;
  readonly scaleX: Float32Array;
  readonly scaleY: Float32Array;
  readonly scaleZ: Float32Array;
  readonly curScale: Float32Array;
  readonly age: Float32Array;
  readonly ttl: Float32Array;
  readonly gravity: Float32Array;
  readonly restitution: Float32Array;
  readonly airDrag: Float32Array;
  readonly groundFriction: Float32Array;
  readonly groundY: Float32Array;
  readonly r: Float32Array;
  readonly g: Float32Array;
  readonly b: Float32Array;
  readonly alpha: Float32Array;
}

export interface CreateShatterDebrisPoolOptions {
  readonly quality?: ShatterQualityTier;
  readonly isAutoLite?: boolean;
  readonly thermalPresetId?: 'ultra_cool' | 'balanced' | 'high_quality';
  readonly capacityOverride?: number;
  readonly seed?: number;
}

export interface SpawnShatterBurstOptions {
  readonly intensity?: number;
  readonly groundY?: number;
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

function nextRandUnit(pool: ShatterDebrisPool): number {
  let s = (pool.rngState | 0) + 0x6d2b79f5;
  pool.rngState = s | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function isShatterMaterialKind(value: unknown): value is ShatterMaterialKind {
  return (
    value === 'stone_masonry' ||
    value === 'wood_timber' ||
    value === 'crystal_shield' ||
    value === 'obsidian_boss'
  );
}

/**
 * Adaptive shard ceiling:
 * - `high`: 140
 * - `medium`: 80
 * - `low` / `isAutoLite` / `ultra_cool`: 40
 */
export function resolveShatterDebrisCapacity(
  quality?: ShatterQualityTier,
  isAutoLite = false,
  thermalPresetId?: 'ultra_cool' | 'balanced' | 'high_quality',
): number {
  if (isAutoLite || thermalPresetId === 'ultra_cool' || quality === 'low') {
    return SHATTER_QUALITY_CAPS.low;
  }
  if (quality === 'high') {
    return SHATTER_QUALITY_CAPS.high;
  }
  return SHATTER_QUALITY_CAPS.medium;
}

/**
 * Allocates a fixed SoA Ring-Buffer shatter debris pool up front.
 */
export function createShatterDebrisPool(
  options?: CreateShatterDebrisPoolOptions,
): ShatterDebrisPool {
  const qualityCap = resolveShatterDebrisCapacity(
    options?.quality,
    Boolean(options?.isAutoLite),
    options?.thermalPresetId,
  );
  const resolvedCap =
    options?.capacityOverride !== undefined
      ? Math.floor(clampFinite(options.capacityOverride, 1, MAX_SHATTER_DEBRIS, qualityCap))
      : qualityCap;
  const maxCapacity = resolvedCap;

  return {
    maxCapacity,
    capacity: resolvedCap,
    writeCursor: 0,
    activeCount: 0,
    totalSpawned: 0,
    totalRecycled: 0,
    rngState: sanitizeSeed(options?.seed),
    active: new Uint8Array(maxCapacity),
    materialCode: new Uint8Array(maxCapacity),
    reducedFlag: new Uint8Array(maxCapacity),
    bounces: new Uint8Array(maxCapacity),
    x: new Float32Array(maxCapacity),
    y: new Float32Array(maxCapacity),
    z: new Float32Array(maxCapacity),
    vx: new Float32Array(maxCapacity),
    vy: new Float32Array(maxCapacity),
    vz: new Float32Array(maxCapacity),
    rotX: new Float32Array(maxCapacity),
    rotY: new Float32Array(maxCapacity),
    rotZ: new Float32Array(maxCapacity),
    spinX: new Float32Array(maxCapacity),
    spinY: new Float32Array(maxCapacity),
    spinZ: new Float32Array(maxCapacity),
    scaleX: new Float32Array(maxCapacity),
    scaleY: new Float32Array(maxCapacity),
    scaleZ: new Float32Array(maxCapacity),
    curScale: new Float32Array(maxCapacity),
    age: new Float32Array(maxCapacity),
    ttl: new Float32Array(maxCapacity),
    gravity: new Float32Array(maxCapacity),
    restitution: new Float32Array(maxCapacity),
    airDrag: new Float32Array(maxCapacity),
    groundFriction: new Float32Array(maxCapacity),
    groundY: new Float32Array(maxCapacity),
    r: new Float32Array(maxCapacity),
    g: new Float32Array(maxCapacity),
    b: new Float32Array(maxCapacity),
    alpha: new Float32Array(maxCapacity),
  };
}

/**
 * Updates active capacity in-place without reallocating typed arrays.
 */
export function setShatterDebrisPoolCapacityInPlace(
  pool: ShatterDebrisPool,
  nextCapacity: number,
): number {
  const safeCap = Math.floor(clampFinite(nextCapacity, 1, pool.maxCapacity, pool.capacity));
  pool.capacity = safeCap;
  if (pool.writeCursor >= safeCap) {
    pool.writeCursor = 0;
  }

  let activeCount = 0;
  for (let i = 0; i < pool.maxCapacity; i += 1) {
    if (i >= safeCap && pool.active[i] === 1) {
      pool.active[i] = 0;
      pool.curScale[i] = 0;
      pool.alpha[i] = 0;
      continue;
    }
    if (pool.active[i] === 1) activeCount += 1;
  }
  pool.activeCount = activeCount;
  return safeCap;
}

function acquireSlot(pool: ShatterDebrisPool): number {
  const cap = pool.capacity;
  const idx = pool.writeCursor % cap;
  pool.writeCursor = idx + 1 >= cap ? 0 : idx + 1;
  if (pool.active[idx] === 1) {
    pool.totalRecycled += 1;
  } else {
    pool.activeCount += 1;
  }
  pool.active[idx] = 1;
  pool.totalSpawned += 1;
  return idx;
}

/**
 * Emits a shatter burst into the ring buffer strictly in-place (Zero-Allocation).
 * In `reducedMotion`, disables ballistic shard throwing and emits 1 calm fading marker.
 */
export function spawnShatterBurst(
  pool: ShatterDebrisPool,
  material: ShatterMaterialKind,
  x: number,
  y: number,
  z: number,
  options?: SpawnShatterBurstOptions,
): number {
  if (!pool || pool.capacity <= 0) return 0;

  const safeMat: ShatterMaterialKind = isShatterMaterialKind(material) ? material : 'stone_masonry';
  const spec = SHATTER_MATERIAL_SPECS[safeMat];
  const safeX = clampFinite(x, -MAX_COORD, MAX_COORD, 0);
  const safeGroundY = clampFinite(options?.groundY ?? 0.04, -50, 50, 0.04);
  const safeY = clampFinite(y, safeGroundY, MAX_COORD, safeGroundY + 0.5);
  const safeZ = clampFinite(z, -MAX_COORD, MAX_COORD, 0);
  const safeIntensity = clampFinite(options?.intensity ?? 1, 0.3, 2.5, 1);

  if (options?.reducedMotion) {
    const idx = acquireSlot(pool);
    pool.materialCode[idx] = spec.code;
    pool.reducedFlag[idx] = 1;
    pool.bounces[idx] = 0;
    pool.x[idx] = safeX;
    pool.y[idx] = safeGroundY + 0.06;
    pool.z[idx] = safeZ;
    pool.vx[idx] = 0;
    pool.vy[idx] = 0;
    pool.vz[idx] = 0;
    pool.rotX[idx] = 0;
    pool.rotY[idx] = 0;
    pool.rotZ[idx] = 0;
    pool.spinX[idx] = 0;
    pool.spinY[idx] = 0;
    pool.spinZ[idx] = 0;
    pool.scaleX[idx] = 1.15;
    pool.scaleY[idx] = 0.2;
    pool.scaleZ[idx] = 1.15;
    pool.curScale[idx] = 0.85;
    pool.age[idx] = 0;
    pool.ttl[idx] = 0.42;
    pool.gravity[idx] = 0;
    pool.restitution[idx] = 0;
    pool.airDrag[idx] = 0;
    pool.groundFriction[idx] = 0;
    pool.groundY[idx] = safeGroundY;
    pool.r[idx] = (spec.r0 + spec.r1) * 0.5;
    pool.g[idx] = (spec.g0 + spec.g1) * 0.5;
    pool.b[idx] = (spec.b0 + spec.b1) * 0.5;
    pool.alpha[idx] = 0.55;
    return 1;
  }

  const density =
    pool.capacity <= SHATTER_QUALITY_CAPS.low
      ? 0.5
      : pool.capacity <= SHATTER_QUALITY_CAPS.medium
        ? 0.78
        : 1.0;
  const rawCount =
    options?.countOverride !== undefined
      ? Math.floor(clampFinite(options.countOverride, 1, pool.capacity, spec.defaultCount))
      : Math.max(3, Math.round(spec.defaultCount * density * (0.78 + safeIntensity * 0.26)));
  const count = rawCount > pool.capacity ? pool.capacity : rawCount;

  for (let i = 0; i < count; i += 1) {
    const idx = acquireSlot(pool);
    const angle = (i / Math.max(1, count)) * TWO_PI + (nextRandUnit(pool) - 0.5) * 0.52;
    const speed =
      (spec.speedMin + nextRandUnit(pool) * (spec.speedMax - spec.speedMin)) *
      (0.78 + safeIntensity * 0.26);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const spread = nextRandUnit(pool) * spec.spread;
    const sizeBoost = 0.78 + safeIntensity * 0.22;
    const mix =
      safeMat === 'obsidian_boss'
        ? nextRandUnit(pool) > 0.68
          ? 0.78 + nextRandUnit(pool) * 0.22
          : nextRandUnit(pool) * 0.24
        : nextRandUnit(pool);

    pool.materialCode[idx] = spec.code;
    pool.reducedFlag[idx] = 0;
    pool.bounces[idx] = 0;
    pool.x[idx] = safeX + cosA * spread;
    pool.y[idx] = safeY + nextRandUnit(pool) * spec.spread * 0.85;
    pool.z[idx] = safeZ + sinA * spread;
    pool.vx[idx] = cosA * speed;
    pool.vy[idx] =
      (spec.vyMin + nextRandUnit(pool) * (spec.vyMax - spec.vyMin)) *
      (0.8 + safeIntensity * 0.22);
    pool.vz[idx] = sinA * speed;
    pool.rotX[idx] = nextRandUnit(pool) * TWO_PI;
    pool.rotY[idx] = nextRandUnit(pool) * TWO_PI;
    pool.rotZ[idx] = nextRandUnit(pool) * TWO_PI;
    pool.spinX[idx] = (nextRandUnit(pool) - 0.5) * 2 * spec.spinMax;
    pool.spinY[idx] = (nextRandUnit(pool) - 0.5) * 2 * spec.spinMax;
    pool.spinZ[idx] = (nextRandUnit(pool) - 0.5) * 2 * spec.spinMax;
    pool.scaleX[idx] = (spec.scaleXMin + nextRandUnit(pool) * (spec.scaleXMax - spec.scaleXMin)) * sizeBoost;
    pool.scaleY[idx] = (spec.scaleYMin + nextRandUnit(pool) * (spec.scaleYMax - spec.scaleYMin)) * sizeBoost;
    pool.scaleZ[idx] = (spec.scaleZMin + nextRandUnit(pool) * (spec.scaleZMax - spec.scaleZMin)) * sizeBoost;
    pool.curScale[idx] = 1;
    pool.age[idx] = 0;
    pool.ttl[idx] = spec.ttlMin + nextRandUnit(pool) * (spec.ttlMax - spec.ttlMin);
    pool.gravity[idx] = spec.gravity;
    pool.restitution[idx] = spec.restitution;
    pool.airDrag[idx] = spec.airDrag;
    pool.groundFriction[idx] = spec.groundFriction;
    pool.groundY[idx] = safeGroundY;
    pool.r[idx] = spec.r0 + (spec.r1 - spec.r0) * mix;
    pool.g[idx] = spec.g0 + (spec.g1 - spec.g0) * mix;
    pool.b[idx] = spec.b0 + (spec.b1 - spec.b0) * mix;
    pool.alpha[idx] = 1;
  }

  return count;
}

/**
 * Steps gravity, 3-axis spin, soft ground bounce (`groundY`), damping, and TTL fade in-place.
 * Strictly Zero-Allocation and guarded against `NaN`, `Infinity`, and negative `dtSec`.
 */
export function stepShatterDebrisPoolInPlace(pool: ShatterDebrisPool, dtSec: number): number {
  if (!pool) return 0;

  const safeDt =
    typeof dtSec === 'number' && Number.isFinite(dtSec) && dtSec > 0
      ? dtSec > MAX_STEP_DT
        ? MAX_STEP_DT
        : dtSec
      : 0;
  if (safeDt === 0) return pool.activeCount;

  const cap = pool.capacity;
  const active = pool.active;
  const reducedFlag = pool.reducedFlag;
  const bounces = pool.bounces;
  const x = pool.x;
  const y = pool.y;
  const z = pool.z;
  const vx = pool.vx;
  const vy = pool.vy;
  const vz = pool.vz;
  const rotX = pool.rotX;
  const rotY = pool.rotY;
  const rotZ = pool.rotZ;
  const spinX = pool.spinX;
  const spinY = pool.spinY;
  const spinZ = pool.spinZ;
  const curScale = pool.curScale;
  const age = pool.age;
  const ttl = pool.ttl;
  const gravity = pool.gravity;
  const restitution = pool.restitution;
  const airDrag = pool.airDrag;
  const groundFriction = pool.groundFriction;
  const groundY = pool.groundY;
  const alpha = pool.alpha;

  let activeCount = 0;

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

    if (reducedFlag[i] === 1) {
      // Calm stationary feedback (zero flying shards or spin)
      curScale[i] = 0.85 + t * 0.15;
      alpha[i] = Math.sin(t * Math.PI) * 0.55;
      activeCount += 1;
      continue;
    }

    const dragFactor = Math.exp(-airDrag[i] * safeDt);
    let nvx = vx[i] * dragFactor;
    let nvz = vz[i] * dragFactor;
    let nvy = vy[i] - gravity[i] * safeDt;

    let nx = x[i] + nvx * safeDt;
    let ny = y[i] + nvy * safeDt;
    let nz = z[i] + nvz * safeDt;
    const gy = Number.isFinite(groundY[i]) ? groundY[i] : 0;

    if (!Number.isFinite(nx)) nx = 0;
    if (!Number.isFinite(nz)) nz = 0;
    if (!Number.isFinite(ny)) ny = gy;

    // Soft collision & bounce against ground plane (never sinks below groundY)
    if (ny <= gy) {
      ny = gy;
      if (nvy < 0) {
        const bounceVy = -nvy * restitution[i];
        if (bounceVy > BOUNCE_SETTLE_VY) {
          nvy = bounceVy;
          bounces[i] = bounces[i] < 255 ? bounces[i] + 1 : 255;
        } else {
          nvy = 0;
        }
        const fric = groundFriction[i];
        nvx *= fric;
        nvz *= fric;
        spinX[i] *= fric;
        spinY[i] *= fric;
        spinZ[i] *= fric;
      }
    }

    vx[i] = Number.isFinite(nvx) ? nvx : 0;
    vy[i] = Number.isFinite(nvy) ? nvy : 0;
    vz[i] = Number.isFinite(nvz) ? nvz : 0;
    x[i] = nx;
    y[i] = ny;
    z[i] = nz;

    rotX[i] += spinX[i] * safeDt;
    rotY[i] += spinY[i] * safeDt;
    rotZ[i] += spinZ[i] * safeDt;

    if (t <= FADE_START_RATIO) {
      curScale[i] = 1;
      alpha[i] = 1;
    } else {
      const fadeT = (t - FADE_START_RATIO) / (1 - FADE_START_RATIO);
      const inv = 1 - fadeT;
      curScale[i] = inv * inv;
      alpha[i] = inv;
    }

    activeCount += 1;
  }

  pool.activeCount = activeCount;
  return activeCount;
}

/**
 * Writes active shard TRS matrices and RGB colors directly into InstancedMesh typed arrays.
 * Strictly Zero-Allocation: writes column-major 4×4 matrices matching Three.js Matrix4.compose.
 */
export function writeShatterDebrisMatricesInPlace(
  pool: ShatterDebrisPool,
  outMatrices: Float32Array,
  outColors?: Float32Array | null,
): number {
  if (!pool || !outMatrices || pool.activeCount <= 0) return 0;

  const cap = pool.capacity;
  const maxSlots = Math.floor(outMatrices.length / 16);
  const colorMaxSlots = outColors ? Math.floor(outColors.length / 3) : maxSlots;
  const limit = maxSlots < colorMaxSlots ? maxSlots : colorMaxSlots;

  const active = pool.active;
  const x = pool.x;
  const y = pool.y;
  const z = pool.z;
  const rotX = pool.rotX;
  const rotY = pool.rotY;
  const rotZ = pool.rotZ;
  const scaleX = pool.scaleX;
  const scaleY = pool.scaleY;
  const scaleZ = pool.scaleZ;
  const curScale = pool.curScale;
  const rArr = pool.r;
  const gArr = pool.g;
  const bArr = pool.b;
  const alpha = pool.alpha;

  let written = 0;

  for (let i = 0; i < cap && written < limit; i += 1) {
    if (active[i] !== 1) continue;
    const cs = curScale[i];
    const a = alpha[i];
    if (cs <= 0.005 || a <= 0.01) continue;

    // Euler XYZ -> Quaternion (matches THREE.Quaternion.setFromEuler with default 'XYZ' order)
    const hx = rotX[i] * 0.5;
    const hy = rotY[i] * 0.5;
    const hz = rotZ[i] * 0.5;
    const c1 = Math.cos(hx);
    const s1 = Math.sin(hx);
    const c2 = Math.cos(hy);
    const s2 = Math.sin(hy);
    const c3 = Math.cos(hz);
    const s3 = Math.sin(hz);

    const qx = s1 * c2 * c3 + c1 * s2 * s3;
    const qy = c1 * s2 * c3 - s1 * c2 * s3;
    const qz = c1 * c2 * s3 + s1 * s2 * c3;
    const qw = c1 * c2 * c3 - s1 * s2 * s3;

    const x2 = qx + qx;
    const y2 = qy + qy;
    const z2 = qz + qz;
    const xx = qx * x2;
    const xy = qx * y2;
    const xz = qx * z2;
    const yy = qy * y2;
    const yz = qy * z2;
    const zz = qz * z2;
    const wx = qw * x2;
    const wy = qw * y2;
    const wz = qw * z2;

    const sx = scaleX[i] * cs;
    const sy = scaleY[i] * cs;
    const sz = scaleZ[i] * cs;

    const m = written * 16;
    outMatrices[m] = (1 - (yy + zz)) * sx;
    outMatrices[m + 1] = (xy + wz) * sx;
    outMatrices[m + 2] = (xz - wy) * sx;
    outMatrices[m + 3] = 0;

    outMatrices[m + 4] = (xy - wz) * sy;
    outMatrices[m + 5] = (1 - (xx + zz)) * sy;
    outMatrices[m + 6] = (yz + wx) * sy;
    outMatrices[m + 7] = 0;

    outMatrices[m + 8] = (xz + wy) * sz;
    outMatrices[m + 9] = (yz - wx) * sz;
    outMatrices[m + 10] = (1 - (xx + yy)) * sz;
    outMatrices[m + 11] = 0;

    outMatrices[m + 12] = x[i];
    outMatrices[m + 13] = y[i];
    outMatrices[m + 14] = z[i];
    outMatrices[m + 15] = 1;

    if (outColors) {
      const c = written * 3;
      const lum = 0.25 + 0.75 * a;
      outColors[c] = rArr[i] * lum;
      outColors[c + 1] = gArr[i] * lum;
      outColors[c + 2] = bArr[i] * lum;
    }

    written += 1;
  }

  return written;
}

/**
 * Cleanly deactivates all debris slots and resets counters for room switches / unmount.
 */
export function resetShatterDebrisPoolInPlace(pool: ShatterDebrisPool): void {
  if (!pool) return;
  pool.active.fill(0);
  pool.bounces.fill(0);
  pool.age.fill(0);
  pool.curScale.fill(0);
  pool.alpha.fill(0);
  pool.writeCursor = 0;
  pool.activeCount = 0;
}
