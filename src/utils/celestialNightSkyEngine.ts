/**
 * Pure, Deterministic & Zero-Allocation Celestial Night Sky Engine
 * for «تکوین: معمار سیارات» (Wave 7A).
 *
 * Inspired by procedural WebGL/GLSL starfields (CK42BB/procedural-stars-threejs):
 * - Spectral star classes (O/B blue-white, A/F white, G warm yellow, K/M soft orange)
 *   with spherical distribution concentrated along a tilted Milky Way galactic band.
 * - Adaptive quality caps: high (1100), medium (600), low / Auto-Lite (240).
 * - Zero-allocation 2-slot Shooting Stars pool (`stepShootingStarsInPlace`) spawning
 *   every 8-22s when nightIntensity > 0.45 (disabled on low/Auto-Lite/reducedMotion).
 * - Zero-allocation Moon & Night atmosphere state (`computeCelestialNightStateInto`),
 *   fading cleanly to 0 during daytime, Hell mode, and Underwater camera, with
 *   Blood Moon crimson shift under high crisis tension or `nesyanPresence > 0.65`.
 *
 * Engineering guarantees:
 * - Zero side effects on import; safe in Node/Vitest/SSR without window/document/WebGL.
 * - Strict `Number.isFinite` clamping against NaN/Infinity/negative deltas.
 */

import type { GraphicsQuality } from './graphicsProfile';

export type CelestialQualityTier = 'low' | 'medium' | 'high';

export const CELESTIAL_STAR_COUNT_BY_TIER: Readonly<Record<CelestialQualityTier, number>> =
  Object.freeze({
    low: 240,
    medium: 600,
    high: 1100,
  });

export const SHOOTING_STAR_POOL_SIZE = 2 as const;
export const SHOOTING_STAR_MIN_INTERVAL_SEC = 8 as const;
export const SHOOTING_STAR_MAX_INTERVAL_SEC = 22 as const;
export const SHOOTING_STAR_MIN_NIGHT_INTENSITY = 0.45 as const;
export const BLOOD_MOON_STRESS_THRESHOLD = 0.65 as const;

export const DEFAULT_SKY_DOME_RADIUS = 2600 as const;
export const DEFAULT_STAR_MIN_RADIUS = 2650 as const;
export const DEFAULT_STAR_MAX_RADIUS = 3180 as const;
export const DEFAULT_SHOOTING_STAR_RADIUS = 2480 as const;
export const DEFAULT_SKY_CENTER_Y = 80 as const;

// Tilted galactic plane basis vectors (orthonormal, unit-length)
// Plane normal tilted ~52 deg across sky dome so the Milky Way forms a sweeping diagonal arch
const _MW_NX = 0.34015;
const _MW_NY = 0.56025;
const _MW_NZ = -0.75529; // normalized(0.34, 0.56, -0.755)
const _MW_LEN = Math.hypot(_MW_NX, _MW_NY, _MW_NZ);
export const MILKY_WAY_NORMAL: readonly [number, number, number] = Object.freeze([
  _MW_NX / _MW_LEN,
  _MW_NY / _MW_LEN,
  _MW_NZ / _MW_LEN,
]);

// Tangent U = normalize(cross((0, 1, 0), N))
const _MW_UX_RAW = MILKY_WAY_NORMAL[2];
const _MW_UY_RAW = 0;
const _MW_UZ_RAW = -MILKY_WAY_NORMAL[0];
const _MW_ULEN = Math.hypot(_MW_UX_RAW, _MW_UY_RAW, _MW_UZ_RAW) || 1;
export const MILKY_WAY_TANGENT_U: readonly [number, number, number] = Object.freeze([
  _MW_UX_RAW / _MW_ULEN,
  0,
  _MW_UZ_RAW / _MW_ULEN,
]);

// Tangent V = cross(N, U)
export const MILKY_WAY_TANGENT_V: readonly [number, number, number] = Object.freeze([
  MILKY_WAY_NORMAL[1] * MILKY_WAY_TANGENT_U[2] - MILKY_WAY_NORMAL[2] * MILKY_WAY_TANGENT_U[1],
  MILKY_WAY_NORMAL[2] * MILKY_WAY_TANGENT_U[0] - MILKY_WAY_NORMAL[0] * MILKY_WAY_TANGENT_U[2],
  MILKY_WAY_NORMAL[0] * MILKY_WAY_TANGENT_U[1] - MILKY_WAY_NORMAL[1] * MILKY_WAY_TANGENT_U[0],
]);

export interface CelestialQualityConfig {
  readonly tier: CelestialQualityTier;
  readonly starCount: number;
  readonly enableMilkyWay: boolean;
  readonly enableShootingStars: boolean;
}

export interface StarFieldGeneratorOptions {
  readonly seed?: string | number;
  readonly quality?: GraphicsQuality | CelestialQualityTier | string | null;
  readonly isAutoLite?: boolean;
  readonly radiusMin?: number;
  readonly radiusMax?: number;
  readonly centerOffsetY?: number;
}

export interface StarFieldBuffers {
  readonly tier: CelestialQualityTier;
  readonly count: number;
  readonly positions: Float32Array;
  readonly colors: Float32Array;
  readonly sizes: Float32Array;
  readonly phases: Float32Array;
}

export interface ShootingStarSlot {
  active: boolean;
  ageSec: number;
  durationSec: number;
  cooldownSec: number;
  startX: number;
  startY: number;
  startZ: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  speed: number;
  length: number;
  headX: number;
  headY: number;
  headZ: number;
  tailX: number;
  tailY: number;
  tailZ: number;
  alpha: number;
}

export interface ShootingStarPool {
  readonly slots: [ShootingStarSlot, ShootingStarSlot];
  rngState: number;
  radius: number;
  centerOffsetY: number;
}

export interface ShootingStarStepInput {
  readonly dtSeconds: number;
  readonly nightIntensity: number;
  readonly quality?: GraphicsQuality | CelestialQualityTier | string | null;
  readonly isAutoLite?: boolean;
  readonly prefersReducedMotion?: boolean;
  readonly isHellMode?: boolean;
  readonly isUnderwater?: boolean;
  readonly isModalOverlayOpen?: boolean;
}

export interface CelestialNightStateInput {
  readonly nightIntensity: number;
  readonly moonElevationSin?: number;
  readonly quality?: GraphicsQuality | CelestialQualityTier | string | null;
  readonly isAutoLite?: boolean;
  readonly prefersReducedMotion?: boolean;
  readonly isHellMode?: boolean;
  readonly isUnderwater?: boolean;
  readonly isOrbitalSpace?: boolean;
  readonly isModalOverlayOpen?: boolean;
  readonly isIranShahrActive?: boolean;
  readonly nesyanPresence?: number;
  readonly crisisTension?: number;
  readonly lunarPhase?: number;
}

export interface CelestialNightState {
  starOpacity: number;
  milkyWayOpacity: number;
  moonOpacity: number;
  shootingStarsAllowed: boolean;
  bloodMoonMix: number;
  moonColorR: number;
  moonColorG: number;
  moonColorB: number;
  moonHaloColorR: number;
  moonHaloColorG: number;
  moonHaloColorB: number;
  moonPhase: number;
  twinkleSpeed: number;
  iranShahrBoost: number;
}

export function clampFinite(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const span = edge1 - edge0;
  if (!Number.isFinite(span) || Math.abs(span) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / span));
  return t * t * (3 - 2 * t);
}

function hashSeed(seed?: string | number): number {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (Math.imul(Math.floor(seed) ^ 0x9e3779b9, 0x85ebca6b) >>> 0) || 0x1a2b3c4d;
  }
  const str = typeof seed === 'string' && seed.length > 0 ? seed : 'takvin-celestial-sky';
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 0x6d2b79f5;
}

function nextMulberry32(stateRef: { rngState: number }): number {
  let t = (stateRef.rngState = (stateRef.rngState + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Resolves adaptive celestial night sky quality budgets.
 * Low / Auto-Lite strictly caps stars at 240 and disables Milky Way band & shooting stars.
 */
export function resolveCelestialQualityConfig(
  quality?: GraphicsQuality | CelestialQualityTier | string | null,
  isAutoLite?: boolean,
): CelestialQualityConfig {
  if (isAutoLite === true || quality === 'low') {
    return {
      tier: 'low',
      starCount: CELESTIAL_STAR_COUNT_BY_TIER.low,
      enableMilkyWay: false,
      enableShootingStars: false,
    };
  }
  if (quality === 'high') {
    return {
      tier: 'high',
      starCount: CELESTIAL_STAR_COUNT_BY_TIER.high,
      enableMilkyWay: true,
      enableShootingStars: true,
    };
  }
  return {
    tier: 'medium',
    starCount: CELESTIAL_STAR_COUNT_BY_TIER.medium,
    enableMilkyWay: true,
    enableShootingStars: true,
  };
}

// Realistic Morgan-Keenan spectral palette in normalized RGB [0..1]
// O/B blue-white, A/F pure white, G warm solar yellow, K/M soft orange
const SPECTRAL_STOPS: ReadonlyArray<{
  readonly maxRoll: number;
  readonly rA: number;
  readonly gA: number;
  readonly bA: number;
  readonly rB: number;
  readonly gB: number;
  readonly bB: number;
}> = [
  // O/B class (hot blue-white, ~14%)
  { maxRoll: 0.14, rA: 0.62, gA: 0.74, bA: 1.0, rB: 0.78, gB: 0.86, bB: 1.0 },
  // A/F class (crisp luminous white, ~34%)
  { maxRoll: 0.48, rA: 0.92, gA: 0.95, bA: 1.0, rB: 1.0, gB: 0.99, bB: 0.96 },
  // G class (warm yellow-gold, ~28%)
  { maxRoll: 0.76, rA: 1.0, gA: 0.95, bA: 0.82, rB: 1.0, gB: 0.88, bB: 0.62 },
  // K/M class (soft amber-orange, ~24%)
  { maxRoll: 1.0, rA: 1.0, gA: 0.81, bA: 0.56, rB: 1.0, gB: 0.67, bB: 0.42 },
];

/**
 * Generates deterministic multi-layered spectral starfield attributes (`position`, `aColor`, `aSize`, `aPhase`).
 * ~56% of stars cluster near the tilted Milky Way galactic band; ~44% populate the full sky dome.
 */
export function generateStarFieldData(
  options?: StarFieldGeneratorOptions,
): StarFieldBuffers {
  const cfg = resolveCelestialQualityConfig(options?.quality, options?.isAutoLite);
  const count = cfg.starCount;
  const rMin = clampFinite(options?.radiusMin, 200, 8000, DEFAULT_STAR_MIN_RADIUS);
  const rMax = Math.max(rMin + 20, clampFinite(options?.radiusMax, 250, 9000, DEFAULT_STAR_MAX_RADIUS));
  const offsetY = clampFinite(options?.centerOffsetY, -1000, 1000, DEFAULT_SKY_CENTER_Y);

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  const prng = { rngState: hashSeed(options?.seed) };
  const [nx, ny, nz] = MILKY_WAY_NORMAL;
  const [ux, uy, uz] = MILKY_WAY_TANGENT_U;
  const [vx, vy, vz] = MILKY_WAY_TANGENT_V;

  for (let i = 0; i < count; i += 1) {
    const inBand = nextMulberry32(prng) < 0.56;
    const radius = rMin + nextMulberry32(prng) * (rMax - rMin);

    let dx = 0;
    let dy = 1;
    let dz = 0;

    if (inBand) {
      // Cluster along galactic equator using triangular/bell latitude distribution
      const lon = nextMulberry32(prng) * Math.PI * 2;
      const bell =
        (nextMulberry32(prng) + nextMulberry32(prng) + nextMulberry32(prng)) / 3 - 0.5;
      const lat = bell * 0.62;
      const cosLat = Math.cos(lat);
      const sinLat = Math.sin(lat);
      const cosLon = Math.cos(lon);
      const sinLon = Math.sin(lon);

      dx = (ux * cosLon + vx * sinLon) * cosLat + nx * sinLat;
      dy = (uy * cosLon + vy * sinLon) * cosLat + ny * sinLat;
      dz = (uz * cosLon + vz * sinLon) * cosLat + nz * sinLat;
    } else {
      // Full-dome spherical distribution biased toward upper sky while retaining orbital wrap
      const theta = nextMulberry32(prng) * Math.PI * 2;
      const u = nextMulberry32(prng);
      const sinPhi = u < 0.84 ? -0.05 + (u / 0.84) * 1.05 : -1.0 + ((u - 0.84) / 0.16) * 0.95;
      const clampedSinPhi = Math.max(-0.999, Math.min(0.999, sinPhi));
      const cosPhi = Math.sqrt(Math.max(0, 1 - clampedSinPhi * clampedSinPhi));
      dx = Math.cos(theta) * cosPhi;
      dy = clampedSinPhi;
      dz = Math.sin(theta) * cosPhi;
    }

    const dirLen = Math.hypot(dx, dy, dz) || 1;
    positions[i * 3] = (dx / dirLen) * radius;
    positions[i * 3 + 1] = (dy / dirLen) * radius + offsetY;
    positions[i * 3 + 2] = (dz / dirLen) * radius;

    // Spectral class color selection
    const specRoll = nextMulberry32(prng);
    const specMix = nextMulberry32(prng);
    let stop = SPECTRAL_STOPS[SPECTRAL_STOPS.length - 1];
    for (let s = 0; s < SPECTRAL_STOPS.length; s += 1) {
      if (specRoll <= SPECTRAL_STOPS[s].maxRoll) {
        stop = SPECTRAL_STOPS[s];
        break;
      }
    }
    const brightnessJitter = 0.78 + nextMulberry32(prng) * 0.28;
    colors[i * 3] = Math.min(1.05, (stop.rA + (stop.rB - stop.rA) * specMix) * brightnessJitter);
    colors[i * 3 + 1] = Math.min(1.05, (stop.gA + (stop.gB - stop.gA) * specMix) * brightnessJitter);
    colors[i * 3 + 2] = Math.min(1.05, (stop.bA + (stop.bB - stop.bA) * specMix) * brightnessJitter);

    // Power-law star magnitude distribution (many subtle stars, few bright landmark stars)
    const mag = Math.pow(nextMulberry32(prng), 2.35);
    sizes[i] = inBand ? 5.2 + mag * 14.5 : 6.0 + mag * 18.0;
    phases[i] = nextMulberry32(prng) * Math.PI * 2;
  }

  return {
    tier: cfg.tier,
    count,
    positions,
    colors,
    sizes,
    phases,
  };
}

function createEmptyShootingStarSlot(cooldownSec: number): ShootingStarSlot {
  return {
    active: false,
    ageSec: 0,
    durationSec: 0.75,
    cooldownSec,
    startX: 0,
    startY: 0,
    startZ: 0,
    dirX: 1,
    dirY: -0.35,
    dirZ: 0,
    speed: 540,
    length: 135,
    headX: 0,
    headY: 0,
    headZ: 0,
    tailX: 0,
    tailY: 0,
    tailZ: 0,
    alpha: 0,
  };
}

/**
 * Creates a deterministic 2-slot ShootingStarPool for zero-allocation stepping.
 */
export function createShootingStarPool(
  seed?: string | number,
  radius: number = DEFAULT_SHOOTING_STAR_RADIUS,
  centerOffsetY: number = DEFAULT_SKY_CENTER_Y,
): ShootingStarPool {
  const safeRadius = clampFinite(radius, 200, 8000, DEFAULT_SHOOTING_STAR_RADIUS);
  const safeOffsetY = clampFinite(centerOffsetY, -1000, 1000, DEFAULT_SKY_CENTER_Y);
  const stateRef = { rngState: hashSeed(seed) ^ 0x517cc1b7 };
  const intervalSpan = SHOOTING_STAR_MAX_INTERVAL_SEC - SHOOTING_STAR_MIN_INTERVAL_SEC;
  const cd0 = SHOOTING_STAR_MIN_INTERVAL_SEC + nextMulberry32(stateRef) * (intervalSpan * 0.7);
  const cd1 =
    SHOOTING_STAR_MIN_INTERVAL_SEC + 3.5 + nextMulberry32(stateRef) * (intervalSpan * 0.75);

  return {
    slots: [createEmptyShootingStarSlot(cd0), createEmptyShootingStarSlot(cd1)],
    rngState: stateRef.rngState,
    radius: safeRadius,
    centerOffsetY: safeOffsetY,
  };
}

function spawnShootingStarInSlot(slot: ShootingStarSlot, pool: ShootingStarPool): void {
  const azimuth = nextMulberry32(pool) * Math.PI * 2;
  // Spawn high in the upper sky dome (elevation 26..68 degrees)
  const elev = 0.45 + nextMulberry32(pool) * 0.72;
  const cosEl = Math.cos(elev);
  const sinEl = Math.sin(elev);
  const rx = Math.cos(azimuth) * cosEl;
  const ry = sinEl;
  const rz = Math.sin(azimuth) * cosEl;

  slot.startX = rx * pool.radius;
  slot.startY = ry * pool.radius + pool.centerOffsetY;
  slot.startZ = rz * pool.radius;

  // Build tangential direction sweeping across and downward along the sky dome
  const tangAzX = -Math.sin(azimuth);
  const tangAzZ = Math.cos(azimuth);
  const sideSign = nextMulberry32(pool) < 0.5 ? -1 : 1;
  const downBias = -(0.35 + nextMulberry32(pool) * 0.45);
  const horizBias = sideSign * (0.65 + nextMulberry32(pool) * 0.35);

  // Tangent perpendicular to radial vector (rx, ry, rz)
  let dx = tangAzX * horizBias + (-rx * sinEl) * downBias;
  let dy = cosEl * downBias;
  let dz = tangAzZ * horizBias + (-rz * sinEl) * downBias;
  const dLen = Math.hypot(dx, dy, dz) || 1;
  dx /= dLen;
  dy /= dLen;
  dz /= dLen;

  const radiusScale = Math.max(0.5, pool.radius / 1480);
  slot.dirX = dx;
  slot.dirY = dy;
  slot.dirZ = dz;
  slot.durationSec = 0.55 + nextMulberry32(pool) * 0.38;
  slot.speed = (460 + nextMulberry32(pool) * 240) * radiusScale;
  slot.length = (105 + nextMulberry32(pool) * 65) * radiusScale;
  slot.ageSec = 0;
  slot.active = true;
  slot.alpha = 0.08;
  slot.headX = slot.startX;
  slot.headY = slot.startY;
  slot.headZ = slot.startZ;
  slot.tailX = slot.startX - dx * 18 * radiusScale;
  slot.tailY = slot.startY - dy * 18 * radiusScale;
  slot.tailZ = slot.startZ - dz * 18 * radiusScale;
}

/**
 * Advances the 2-slot ShootingStarPool strictly in-place with ZERO heap allocations.
 * Returns the number of currently active shooting stars (0..2).
 */
export function stepShootingStarsInPlace(
  pool: ShootingStarPool,
  input: ShootingStarStepInput,
): number {
  const rawDt = input.dtSeconds;
  const safeDt =
    typeof rawDt === 'number' && Number.isFinite(rawDt) && rawDt > 0
      ? Math.min(0.25, rawDt)
      : 0;
  const night = clampFinite(input.nightIntensity, 0, 1, 0);
  const cfg = resolveCelestialQualityConfig(input.quality, input.isAutoLite);

  const allowed =
    cfg.enableShootingStars &&
    !input.prefersReducedMotion &&
    !input.isHellMode &&
    !input.isUnderwater &&
    !input.isModalOverlayOpen &&
    night > SHOOTING_STAR_MIN_NIGHT_INTENSITY;

  if (!allowed) {
    for (let i = 0; i < SHOOTING_STAR_POOL_SIZE; i += 1) {
      const slot = pool.slots[i];
      slot.active = false;
      slot.alpha = 0;
      slot.ageSec = 0;
    }
    return 0;
  }

  let activeCount = 0;
  const intervalSpan = SHOOTING_STAR_MAX_INTERVAL_SEC - SHOOTING_STAR_MIN_INTERVAL_SEC;

  for (let i = 0; i < SHOOTING_STAR_POOL_SIZE; i += 1) {
    const slot = pool.slots[i];
    if (slot.active) {
      slot.ageSec += safeDt;
      if (slot.ageSec >= slot.durationSec) {
        slot.active = false;
        slot.alpha = 0;
        slot.ageSec = 0;
        slot.cooldownSec = SHOOTING_STAR_MIN_INTERVAL_SEC + nextMulberry32(pool) * intervalSpan;
        continue;
      }

      const travel = slot.speed * slot.ageSec;
      const hx = slot.startX + slot.dirX * travel;
      const hy = slot.startY + slot.dirY * travel;
      const hz = slot.startZ + slot.dirZ * travel;
      const visibleLen = Math.min(slot.length, travel + 12);

      slot.headX = hx;
      slot.headY = hy;
      slot.headZ = hz;
      slot.tailX = hx - slot.dirX * visibleLen;
      slot.tailY = hy - slot.dirY * visibleLen;
      slot.tailZ = hz - slot.dirZ * visibleLen;

      const u = slot.ageSec / Math.max(0.05, slot.durationSec);
      const fadeIn = smoothstep(0.0, 0.16, u);
      const fadeOut = 1 - smoothstep(0.28, 1.0, u);
      slot.alpha = Math.max(0, Math.min(1, fadeIn * fadeOut));
      activeCount += 1;
    } else if (safeDt > 0) {
      slot.cooldownSec -= safeDt;
      if (slot.cooldownSec <= 0) {
        spawnShootingStarInSlot(slot, pool);
        activeCount += 1;
      }
    }
  }

  return activeCount;
}

/**
 * Writes billboarded quad vertices for the 2-slot ShootingStarPool directly into
 * pre-allocated typed arrays (8 vertices total, 24 floats for position, 8 for alpha, 8 for progress).
 * Zero allocations.
 */
export function writeShootingStarsVerticesInPlace(
  pool: ShootingStarPool,
  camLocalX: number,
  camLocalY: number,
  camLocalZ: number,
  positionsOut: Float32Array,
  alphasOut: Float32Array,
): void {
  const cx = Number.isFinite(camLocalX) ? camLocalX : 0;
  const cy = Number.isFinite(camLocalY) ? camLocalY : 120;
  const cz = Number.isFinite(camLocalZ) ? camLocalZ : 320;

  for (let i = 0; i < SHOOTING_STAR_POOL_SIZE; i += 1) {
    const slot = pool.slots[i];
    const vBase = i * 4;
    const pBase = vBase * 3;

    if (!slot.active || slot.alpha <= 0.002) {
      for (let k = 0; k < 12; k += 1) positionsOut[pBase + k] = 0;
      for (let k = 0; k < 4; k += 1) alphasOut[vBase + k] = 0;
      continue;
    }

    const dx = slot.headX - slot.tailX;
    const dy = slot.headY - slot.tailY;
    const dz = slot.headZ - slot.tailZ;
    const dLen = Math.hypot(dx, dy, dz) || 1;
    const ndx = dx / dLen;
    const ndy = dy / dLen;
    const ndz = dz / dLen;

    const midX = (slot.headX + slot.tailX) * 0.5;
    const midY = (slot.headY + slot.tailY) * 0.5;
    const midZ = (slot.headZ + slot.tailZ) * 0.5;

    const vx = cx - midX;
    const vy = cy - midY;
    const vz = cz - midZ;

    // Cross(dir, view) for billboard ribbon perpendicular vector
    let sx = ndy * vz - ndz * vy;
    let sy = ndz * vx - ndx * vz;
    let sz = ndx * vy - ndy * vx;
    const sLen = Math.hypot(sx, sy, sz);
    if (sLen < 1e-4) {
      sx = 1;
      sy = 0;
      sz = 0;
    } else {
      sx /= sLen;
      sy /= sLen;
      sz /= sLen;
    }

    const radiusScale = Math.max(0.5, pool.radius / 1480);
    const wTail = 0.7 * radiusScale;
    const wHead = 3.4 * radiusScale;

    // Vertex 0: tail - side
    positionsOut[pBase] = slot.tailX - sx * wTail;
    positionsOut[pBase + 1] = slot.tailY - sy * wTail;
    positionsOut[pBase + 2] = slot.tailZ - sz * wTail;
    // Vertex 1: tail + side
    positionsOut[pBase + 3] = slot.tailX + sx * wTail;
    positionsOut[pBase + 4] = slot.tailY + sy * wTail;
    positionsOut[pBase + 5] = slot.tailZ + sz * wTail;
    // Vertex 2: head + side
    positionsOut[pBase + 6] = slot.headX + sx * wHead;
    positionsOut[pBase + 7] = slot.headY + sy * wHead;
    positionsOut[pBase + 8] = slot.headZ + sz * wHead;
    // Vertex 3: head - side
    positionsOut[pBase + 9] = slot.headX - sx * wHead;
    positionsOut[pBase + 10] = slot.headY - sy * wHead;
    positionsOut[pBase + 11] = slot.headZ - sz * wHead;

    alphasOut[vBase] = slot.alpha;
    alphasOut[vBase + 1] = slot.alpha;
    alphasOut[vBase + 2] = slot.alpha;
    alphasOut[vBase + 3] = slot.alpha;
  }
}

export function createCelestialNightState(): CelestialNightState {
  return {
    starOpacity: 0,
    milkyWayOpacity: 0,
    moonOpacity: 0,
    shootingStarsAllowed: false,
    bloodMoonMix: 0,
    moonColorR: 0.91,
    moonColorG: 0.94,
    moonColorB: 1.0,
    moonHaloColorR: 0.58,
    moonHaloColorG: 0.77,
    moonHaloColorB: 0.99,
    moonPhase: 0.76,
    twinkleSpeed: 1,
    iranShahrBoost: 0,
  };
}

/**
 * Computes Moon, Starfield, Milky Way, and Blood Moon night parameters strictly in-place
 * with ZERO heap allocations.
 */
export function computeCelestialNightStateInto(
  input: CelestialNightStateInput,
  out: CelestialNightState,
): CelestialNightState {
  const cfg = resolveCelestialQualityConfig(input.quality, input.isAutoLite);
  const night = clampFinite(input.nightIntensity, 0, 1, 0);
  const moonSin = clampFinite(input.moonElevationSin, -1, 1, 0.5);
  const nesyan = clampFinite(input.nesyanPresence, 0, 1, 0);
  const tension = clampFinite(input.crisisTension, 0, 1, 0);
  const phase = clampFinite(input.lunarPhase, 0, 1, 0.76);
  const iranBoost = input.isIranShahrActive ? 1 : 0;

  // Normal silvery moon vs. Blood Moon crimson tint under high Nesyan / crisis stress (> 0.65)
  const peakStress = Math.max(nesyan, tension);
  const rawBloodMix =
    peakStress > BLOOD_MOON_STRESS_THRESHOLD
      ? smoothstep(BLOOD_MOON_STRESS_THRESHOLD, 0.92, peakStress)
      : 0;

  if (input.isHellMode || input.isUnderwater) {
    out.starOpacity = 0;
    out.milkyWayOpacity = 0;
    out.moonOpacity = 0;
    out.shootingStarsAllowed = false;
    out.bloodMoonMix = 0;
    out.moonColorR = 0.91;
    out.moonColorG = 0.94;
    out.moonColorB = 1.0;
    out.moonHaloColorR = 0.58;
    out.moonHaloColorG = 0.77;
    out.moonHaloColorB = 0.99;
    out.moonPhase = phase;
    out.twinkleSpeed = 0;
    out.iranShahrBoost = iranBoost;
    return out;
  }

  const baseStarOpacity = smoothstep(0.18, 0.82, night) * 0.96;
  const starOpacity = input.isOrbitalSpace
    ? Math.max(0.88, baseStarOpacity)
    : baseStarOpacity;

  const baseMilkyOpacity = cfg.enableMilkyWay ? smoothstep(0.26, 0.86, night) * 0.86 : 0;
  const milkyWayOpacity =
    cfg.enableMilkyWay && input.isOrbitalSpace
      ? Math.max(0.64, baseMilkyOpacity)
      : baseMilkyOpacity;

  const moonNightFade = smoothstep(0.05, 0.45, night);
  const moonHorizonFade = smoothstep(-0.04, 0.22, moonSin);
  const moonOpacity = moonNightFade * moonHorizonFade * 0.96;

  out.starOpacity = starOpacity;
  out.milkyWayOpacity = milkyWayOpacity;
  out.moonOpacity = moonOpacity;
  out.shootingStarsAllowed =
    cfg.enableShootingStars &&
    !input.prefersReducedMotion &&
    !input.isModalOverlayOpen &&
    night > SHOOTING_STAR_MIN_NIGHT_INTENSITY;
  out.bloodMoonMix = rawBloodMix;

  // Silvery moonlight -> Blood Moon crimson (#f2443e)
  out.moonColorR = 0.91 + (0.95 - 0.91) * rawBloodMix;
  out.moonColorG = 0.94 + (0.26 - 0.94) * rawBloodMix;
  out.moonColorB = 1.0 + (0.24 - 1.0) * rawBloodMix;

  // Cool astral halo (more turquoise-lapis in Iran-Shahr) -> Crimson halo (#e02e2e)
  const baseHaloR = iranBoost ? 0.46 : 0.58;
  const baseHaloG = iranBoost ? 0.84 : 0.77;
  const baseHaloB = iranBoost ? 0.98 : 0.99;
  out.moonHaloColorR = baseHaloR + (0.88 - baseHaloR) * rawBloodMix;
  out.moonHaloColorG = baseHaloG + (0.18 - baseHaloG) * rawBloodMix;
  out.moonHaloColorB = baseHaloB + (0.18 - baseHaloB) * rawBloodMix;

  out.moonPhase = phase;
  out.twinkleSpeed = input.prefersReducedMotion ? 0 : 1;
  out.iranShahrBoost = iranBoost;

  return out;
}
