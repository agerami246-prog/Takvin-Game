/**
 * Pure, deterministic, zero-allocation SoA Boids Ecosystem Engine
 * for «تکوین: معمار سیارات» (Sky Birds + Shallow-Water Fish).
 *
 * Inspired by classic Reynolds / Shos.Boids schooling:
 * - Separation, Alignment, Cohesion + gentle territory steering
 * - Structure-of-Arrays (SoA) using flat `Float32Array` buffers
 * - ZERO heap allocations inside `stepSkyBirdsBoidsInPlace` / `stepShallowFishBoidsInPlace`
 * - ZERO runtime dependency on `window`, `document`, `WebGL`, or `Three.js`
 * - Full `Number.isFinite` clamping against `NaN`, `Infinity`, and negative `dt`
 */

export type BoidsQualityTier = 'low' | 'medium' | 'high';

export interface BoidsAdaptiveCaps {
  readonly birds: number;
  readonly fish: number;
  readonly stepEveryNFrames: number;
}

export const SKY_BIRDS_MAX_CAPACITY = 36;
export const SHALLOW_FISH_MAX_CAPACITY = 40;

export const DEFAULT_WORLD_LIMIT = 820;
export const DEFAULT_WATER_LEVEL = -8.5;

export const BIRD_MIN_ALTITUDE_CLEARANCE = 18;
export const BIRD_CRUISE_ALTITUDE_MIN = 38;
export const BIRD_CRUISE_ALTITUDE_MAX = 96;

export const FISH_MIN_DEPTH_BELOW_SURFACE = 0.14;
export const FISH_MAX_DEPTH_BELOW_SURFACE = 0.55;
export const FISH_SHORE_WATER_THRESHOLD = 0.35; // getGroundY < waterLevel - 0.35
export const FISH_LAND_GUARD_MARGIN = 0.25; // steer away when getGroundY >= waterLevel - 0.25

/**
 * Deterministic height sampler signature matching `Planet3D.tsx` (`getGroundY(x, z)`).
 */
export type BoidsGroundSampler = (x: number, z: number) => number;

export interface SkyBirdsBoidsPool {
  readonly kind: 'sky_birds';
  readonly capacity: number;
  activeCount: number;
  readonly posX: Float32Array;
  readonly posY: Float32Array;
  readonly posZ: Float32Array;
  readonly velX: Float32Array;
  readonly velY: Float32Array;
  readonly velZ: Float32Array;
  readonly yaw: Float32Array;
  readonly pitch: Float32Array;
  readonly roll: Float32Array;
  readonly scale: Float32Array;
  readonly phase: Float32Array;
  readonly speedBias: Float32Array;
  readonly flockId: Uint8Array;
  readonly anchorX: Float32Array;
  readonly anchorZ: Float32Array;
  readonly anchorRadius: Float32Array;
  readonly anchorAlt: Float32Array;
  simTime: number;
  worldLimit: number;
  minAltitudeClearance: number;
  waterLevel: number;
}

export interface ShallowFishBoidsPool {
  readonly kind: 'shallow_fish';
  readonly capacity: number;
  activeCount: number;
  readonly posX: Float32Array;
  readonly posY: Float32Array;
  readonly posZ: Float32Array;
  readonly velX: Float32Array;
  readonly velY: Float32Array;
  readonly velZ: Float32Array;
  readonly yaw: Float32Array;
  readonly pitch: Float32Array;
  readonly roll: Float32Array;
  readonly scale: Float32Array;
  readonly phase: Float32Array;
  readonly speedBias: Float32Array;
  readonly schoolId: Uint8Array;
  readonly anchorX: Float32Array;
  readonly anchorZ: Float32Array;
  readonly anchorRadius: Float32Array;
  readonly depthOffset: Float32Array;
  readonly colorVariant: Uint8Array;
  simTime: number;
  worldLimit: number;
  waterLevel: number;
}

export interface BoidsInitOptions {
  readonly seed?: number | string;
  readonly quality?: BoidsQualityTier | string | null;
  readonly isAutoLite?: boolean;
  readonly waterLevel?: number;
  readonly worldLimit?: number;
  readonly minAltitudeClearance?: number;
  readonly focusX?: number;
  readonly focusZ?: number;
  readonly getGroundY?: BoidsGroundSampler;
}

export interface BoidsStepOptions {
  readonly activeCount?: number;
  readonly prefersReducedMotion?: boolean;
  readonly isHellModeActive?: boolean;
  readonly isModalOverlayOpen?: boolean;
  readonly timeOfDayHours?: number;
  readonly waterLevel?: number;
  readonly worldLimit?: number;
  readonly minAltitudeClearance?: number;
  readonly separationWeight?: number;
  readonly alignmentWeight?: number;
  readonly cohesionWeight?: number;
  readonly separationRadius?: number;
  readonly neighborRadius?: number;
  readonly maxSpeed?: number;
  readonly minSpeed?: number;
  readonly getGroundY?: BoidsGroundSampler;
  readonly forceDisableSeparation?: boolean;
}

export interface SkyBirdsVisibilityState {
  readonly visible: boolean;
  readonly altitudeFactor: number;
  readonly nightIntensity: number;
}

export interface BoidsColorRgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

// -----------------------------------------------------------------------------
// Finite & Deterministic Math Helpers (Zero Allocation)
// -----------------------------------------------------------------------------

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function safeGroundY(
  sampler: BoidsGroundSampler | undefined,
  x: number,
  z: number,
  fallback: number,
): number {
  if (typeof sampler !== 'function') return fallback;
  const v = sampler(x, z);
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function hashSeed(seed: number | string | undefined): number {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (Math.floor(Math.abs(seed)) ^ 0x9e3779b9) >>> 0;
  }
  const str = typeof seed === 'string' && seed.length > 0 ? seed : 'takvin-boids-default';
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 0x13579bdf;
}

/** Deterministic Mulberry32 generator returning [0, 1). Used only during pool initialization. */
function makeSeededPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrapAngleDelta(target: number, current: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function smoothstepScalar(edge0: number, edge1: number, x: number): number {
  const span = edge1 - edge0;
  if (span <= 1e-6) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / span));
  return t * t * (3 - 2 * t);
}

// -----------------------------------------------------------------------------
// Adaptive Caps & Time-of-Day Visibility
// -----------------------------------------------------------------------------

export function normalizeBoidsQualityTier(
  quality?: BoidsQualityTier | string | null,
  isAutoLite?: boolean,
): BoidsQualityTier {
  if (isAutoLite === true) return 'low';
  if (quality === 'high') return 'high';
  if (quality === 'medium') return 'medium';
  if (quality === 'low') return 'low';
  return 'medium';
}

export function resolveBoidsActiveCaps(
  quality?: BoidsQualityTier | string | null,
  isAutoLite?: boolean,
): BoidsAdaptiveCaps {
  const tier = normalizeBoidsQualityTier(quality, isAutoLite);
  if (tier === 'high') {
    return {
      birds: 36,
      fish: 40,
      stepEveryNFrames: 1,
    };
  }
  if (tier === 'low') {
    return {
      birds: 10,
      fish: 10,
      stepEveryNFrames: 2,
    };
  }
  return {
    birds: 20,
    fish: 22,
    stepEveryNFrames: 1,
  };
}

/**
 * Computes normalized night intensity [0..1] from `Planet3D.tsx` `timeOfDayRef` hours (0..24).
 */
export function computeNightIntensityFromHours(timeOfDayHours?: number): number {
  if (typeof timeOfDayHours !== 'number' || !Number.isFinite(timeOfDayHours)) {
    return 0;
  }
  const h = ((timeOfDayHours % 24) + 24) % 24;
  if (h >= 16.8 && h < 19.2) {
    return smoothstepScalar(16.8, 19.2, h);
  }
  if (h >= 19.2 || h < 4.8) {
    return 1;
  }
  if (h >= 4.8 && h < 7.2) {
    return 1 - smoothstepScalar(4.8, 7.2, h);
  }
  return 0;
}

/**
 * Sky birds hide in Hell Mode and very dark night, and descend calmly during dusk/sunset.
 */
export function resolveSkyBirdsVisibilityAndAltitudeScale(
  isHellModeActive: boolean,
  timeOfDayHours?: number,
): SkyBirdsVisibilityState {
  if (isHellModeActive) {
    return { visible: false, altitudeFactor: 0.65, nightIntensity: 1 };
  }
  const nightIntensity = computeNightIntensityFromHours(timeOfDayHours);
  if (nightIntensity >= 0.85) {
    return { visible: false, altitudeFactor: 0.68, nightIntensity };
  }
  // Gentle lowering during sunset/twilight (0.15..0.85)
  const duskBlend = smoothstepScalar(0.15, 0.85, nightIntensity);
  const altitudeFactor = 1 - duskBlend * 0.32;
  return {
    visible: true,
    altitudeFactor,
    nightIntensity,
  };
}

export function resolveShallowFishVisibility(isHellModeActive: boolean, activeCount: number): boolean {
  return !isHellModeActive && activeCount > 0;
}

// -----------------------------------------------------------------------------
// Color Palettes (Iran-Shahr Aware, Zero External Assets)
// -----------------------------------------------------------------------------

const BIRD_PALETTE_DEFAULT: ReadonlyArray<BoidsColorRgb> = [
  { r: 0.96, g: 0.97, b: 0.99 }, // white gull
  { r: 0.86, g: 0.9, b: 0.95 }, // pale silver wing
  { r: 0.72, g: 0.8, b: 0.89 }, // sky slate
  { r: 0.94, g: 0.89, b: 0.78 }, // warm sand dove
];

const BIRD_PALETTE_IRAN_SHAHR: ReadonlyArray<BoidsColorRgb> = [
  { r: 0.98, g: 0.97, b: 0.93 }, // simorgh ivory
  { r: 0.94, g: 0.82, b: 0.56 }, // warm gold swallow
  { r: 0.36, g: 0.84, b: 0.86 }, // persian turquoise crest
  { r: 0.88, g: 0.92, b: 0.98 }, // dove silver
];

const FISH_PALETTE_DEFAULT: ReadonlyArray<BoidsColorRgb> = [
  { r: 0.88, g: 0.95, b: 1.0 }, // shimmering silver
  { r: 0.98, g: 0.8, b: 0.28 }, // sunlit gold
  { r: 0.18, g: 0.86, b: 0.8 }, // bright turquoise
  { r: 0.99, g: 0.67, b: 0.26 }, // amber koi
];

const FISH_PALETTE_IRAN_SHAHR: ReadonlyArray<BoidsColorRgb> = [
  { r: 0.99, g: 0.84, b: 0.34 }, // royal gold carp
  { r: 0.16, g: 0.9, b: 0.86 }, // turquoise jewel fish
  { r: 0.92, g: 0.97, b: 1.0 }, // pearl silver
  { r: 0.98, g: 0.62, b: 0.26 }, // saffron fin
];

export function resolveBirdColorRgb(index: number, isIranShahr: boolean): BoidsColorRgb {
  const palette = isIranShahr ? BIRD_PALETTE_IRAN_SHAHR : BIRD_PALETTE_DEFAULT;
  const safeIdx = Math.abs(Math.floor(Number.isFinite(index) ? index : 0)) % palette.length;
  return palette[safeIdx];
}

export function resolveFishColorRgb(
  colorVariant: number,
  isIranShahr: boolean,
): BoidsColorRgb {
  const palette = isIranShahr ? FISH_PALETTE_IRAN_SHAHR : FISH_PALETTE_DEFAULT;
  const safeIdx = Math.abs(Math.floor(Number.isFinite(colorVariant) ? colorVariant : 0)) % palette.length;
  return palette[safeIdx];
}

// -----------------------------------------------------------------------------
// Sky Birds SoA Pool Creation & Zero-Allocation Step
// -----------------------------------------------------------------------------

export function createSkyBirdsBoidsPool(options: BoidsInitOptions = {}): SkyBirdsBoidsPool {
  const capacity = SKY_BIRDS_MAX_CAPACITY;
  const caps = resolveBoidsActiveCaps(options.quality, options.isAutoLite);
  const waterLevel = clampFinite(options.waterLevel, -200, 200, DEFAULT_WATER_LEVEL);
  const worldLimit = clampFinite(options.worldLimit, 80, 1400, DEFAULT_WORLD_LIMIT);
  const minAltitudeClearance = clampFinite(
    options.minAltitudeClearance,
    6,
    120,
    BIRD_MIN_ALTITUDE_CLEARANCE,
  );
  const focusX = clampFinite(options.focusX, -worldLimit, worldLimit, 0);
  const focusZ = clampFinite(options.focusZ, -worldLimit, worldLimit, 420);
  const rand = makeSeededPrng(hashSeed(options.seed) ^ 0x51a7b12d);

  const pool: SkyBirdsBoidsPool = {
    kind: 'sky_birds',
    capacity,
    activeCount: Math.min(capacity, caps.birds),
    posX: new Float32Array(capacity),
    posY: new Float32Array(capacity),
    posZ: new Float32Array(capacity),
    velX: new Float32Array(capacity),
    velY: new Float32Array(capacity),
    velZ: new Float32Array(capacity),
    yaw: new Float32Array(capacity),
    pitch: new Float32Array(capacity),
    roll: new Float32Array(capacity),
    scale: new Float32Array(capacity),
    phase: new Float32Array(capacity),
    speedBias: new Float32Array(capacity),
    flockId: new Uint8Array(capacity),
    anchorX: new Float32Array(capacity),
    anchorZ: new Float32Array(capacity),
    anchorRadius: new Float32Array(capacity),
    anchorAlt: new Float32Array(capacity),
    simTime: 0,
    worldLimit,
    minAltitudeClearance,
    waterLevel,
  };

  // 3 scenic sky flocks distributed near player focus + surrounding vistas
  const flockCount = 3;
  const fAnchorX = new Float32Array(flockCount);
  const fAnchorZ = new Float32Array(flockCount);
  const fAnchorAlt = new Float32Array(flockCount);
  const fAnchorRad = new Float32Array(flockCount);

  for (let f = 0; f < flockCount; f += 1) {
    if (f === 0) {
      fAnchorX[f] = clampFinite(focusX + (rand() - 0.5) * 140, -worldLimit * 0.72, worldLimit * 0.72, 0);
      fAnchorZ[f] = clampFinite(focusZ - 140 + (rand() - 0.5) * 120, -worldLimit * 0.72, worldLimit * 0.72, 320);
      fAnchorAlt[f] = 44 + rand() * 18;
      fAnchorRad[f] = 175;
    } else if (f === 1) {
      fAnchorX[f] = clampFinite(focusX - 240 + rand() * 90, -worldLimit * 0.78, worldLimit * 0.78, -220);
      fAnchorZ[f] = clampFinite(focusZ - 320 + rand() * 140, -worldLimit * 0.78, worldLimit * 0.78, 120);
      fAnchorAlt[f] = 56 + rand() * 20;
      fAnchorRad[f] = 210;
    } else {
      fAnchorX[f] = clampFinite(focusX + 250 - rand() * 90, -worldLimit * 0.78, worldLimit * 0.78, 220);
      fAnchorZ[f] = clampFinite(focusZ - 260 + rand() * 160, -worldLimit * 0.78, worldLimit * 0.78, 180);
      fAnchorAlt[f] = 66 + rand() * 22;
      fAnchorRad[f] = 230;
    }
  }

  for (let i = 0; i < capacity; i += 1) {
    const f = i % flockCount;
    const angle = rand() * Math.PI * 2;
    const dist = 10 + rand() * 38;
    const x = clampFinite(fAnchorX[f] + Math.cos(angle) * dist, -worldLimit + 40, worldLimit - 40, 0);
    const z = clampFinite(fAnchorZ[f] + Math.sin(angle) * dist, -worldLimit + 40, worldLimit - 40, 0);
    const groundY = safeGroundY(options.getGroundY, x, z, waterLevel);
    const minSafeY = Math.max(groundY, waterLevel) + minAltitudeClearance;
    const desiredAlt = fAnchorAlt[f] + (rand() - 0.5) * 10;
    const y = Math.max(minSafeY, desiredAlt);

    const heading = angle + Math.PI * 0.5 + (rand() - 0.5) * 0.35;
    const speed = 15 + rand() * 5;

    pool.posX[i] = x;
    pool.posY[i] = y;
    pool.posZ[i] = z;
    pool.velX[i] = Math.cos(heading) * speed;
    pool.velY[i] = (rand() - 0.5) * 1.2;
    pool.velZ[i] = Math.sin(heading) * speed;
    pool.yaw[i] = Math.atan2(pool.velX[i], pool.velZ[i]);
    pool.pitch[i] = 0;
    pool.roll[i] = 0;
    pool.scale[i] = 0.85 + rand() * 0.42;
    pool.phase[i] = rand() * Math.PI * 2;
    pool.speedBias[i] = 0.9 + rand() * 0.24;
    pool.flockId[i] = f;
    pool.anchorX[i] = fAnchorX[f];
    pool.anchorZ[i] = fAnchorZ[f];
    pool.anchorRadius[i] = fAnchorRad[f];
    pool.anchorAlt[i] = fAnchorAlt[f];
  }

  return pool;
}

/**
 * Steps the sky bird flock in-place with strict ZERO heap allocations.
 * Enforces:
 * - Separation, Alignment, Cohesion per flock
 * - Smooth world-boundary & orbit-anchor turnback
 * - Hard altitude clearance above `getGroundY(x, z) + minAltitudeClearance`
 * - Complete freeze on `prefersReducedMotion`, `isHellModeActive`, or `isModalOverlayOpen`
 */
export function stepSkyBirdsBoidsInPlace(
  pool: SkyBirdsBoidsPool,
  rawDtSeconds: number,
  options: BoidsStepOptions = {},
): void {
  if (!pool || pool.capacity <= 0) return;
  if (
    options.prefersReducedMotion === true ||
    options.isHellModeActive === true ||
    options.isModalOverlayOpen === true
  ) {
    return;
  }

  const dt = clampFinite(rawDtSeconds, 0, 0.08, 0);
  if (dt <= 0) return;

  const activeCount = Math.max(
    0,
    Math.min(
      pool.capacity,
      Math.floor(clampFinite(options.activeCount, 0, pool.capacity, pool.activeCount)),
    ),
  );
  pool.activeCount = activeCount;
  if (activeCount === 0) return;

  const visibility = resolveSkyBirdsVisibilityAndAltitudeScale(
    false,
    options.timeOfDayHours,
  );
  const altScale = visibility.altitudeFactor;
  pool.simTime += dt;

  const worldLimit = clampFinite(options.worldLimit, 80, 1400, pool.worldLimit);
  const waterLevel = clampFinite(options.waterLevel, -200, 200, pool.waterLevel);
  const minClearance = clampFinite(
    options.minAltitudeClearance,
    6,
    120,
    pool.minAltitudeClearance,
  );
  const getGroundY = options.getGroundY;

  const sepRadius = clampFinite(options.separationRadius, 2, 80, 18);
  const sepRadiusSq = sepRadius * sepRadius;
  const nbrRadius = Math.max(sepRadius + 1, clampFinite(options.neighborRadius, 10, 200, 68));
  const nbrRadiusSq = nbrRadius * nbrRadius;

  const wSep = clampFinite(options.separationWeight, 0, 200, 48);
  const wAli = clampFinite(options.alignmentWeight, 0, 20, 2.2);
  const wCoh = clampFinite(options.cohesionWeight, 0, 20, 0.85);
  const maxSpeedBase = clampFinite(options.maxSpeed, 4, 80, 24);
  const minSpeedBase = Math.min(maxSpeedBase - 0.5, clampFinite(options.minSpeed, 1, 40, 11));

  const posX = pool.posX;
  const posY = pool.posY;
  const posZ = pool.posZ;
  const velX = pool.velX;
  const velY = pool.velY;
  const velZ = pool.velZ;
  const yaw = pool.yaw;
  const pitch = pool.pitch;
  const roll = pool.roll;
  const speedBias = pool.speedBias;
  const flockId = pool.flockId;
  const anchorX = pool.anchorX;
  const anchorZ = pool.anchorZ;
  const anchorRadius = pool.anchorRadius;
  const anchorAlt = pool.anchorAlt;

  const boundMargin = Math.max(40, worldLimit - 55);
  const simTime = pool.simTime;

  for (let i = 0; i < activeCount; i += 1) {
    let px = Number.isFinite(posX[i]) ? posX[i] : 0;
    let py = Number.isFinite(posY[i]) ? posY[i] : 50;
    let pz = Number.isFinite(posZ[i]) ? posZ[i] : 0;
    let vx = Number.isFinite(velX[i]) ? velX[i] : 12;
    let vy = Number.isFinite(velY[i]) ? velY[i] : 0;
    let vz = Number.isFinite(velZ[i]) ? velZ[i] : 0;
    const myFlock = flockId[i];

    let sepX = 0;
    let sepY = 0;
    let sepZ = 0;
    let aliX = 0;
    let aliY = 0;
    let aliZ = 0;
    let cohX = 0;
    let cohY = 0;
    let cohZ = 0;
    let nbrCount = 0;

    for (let j = 0; j < activeCount; j += 1) {
      if (i === j || flockId[j] !== myFlock) continue;
      const ox = posX[j];
      const oy = posY[j];
      const oz = posZ[j];
      if (!Number.isFinite(ox) || !Number.isFinite(oy) || !Number.isFinite(oz)) continue;

      const dx = px - ox;
      const dy = py - oy;
      const dz = pz - oz;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq > nbrRadiusSq) continue;

      // Separation force (stronger at close range)
      if (dSq < sepRadiusSq) {
        if (dSq > 1e-4) {
          const d = Math.sqrt(dSq);
          const falloff = (sepRadius - d) / sepRadius;
          const invD = 1 / d;
          sepX += dx * invD * falloff;
          sepY += dy * invD * falloff;
          sepZ += dz * invD * falloff;
        } else {
          // Deterministic tie-breaker when overlapping exactly
          const s = ((i * 37 + j * 17) & 1) === 0 ? 1 : -1;
          sepX += s * 0.85;
          sepZ += ((i + j) & 1) === 0 ? 0.5 : -0.5;
        }
      }

      const ovx = velX[j];
      const ovy = velY[j];
      const ovz = velZ[j];
      if (Number.isFinite(ovx) && Number.isFinite(ovy) && Number.isFinite(ovz)) {
        aliX += ovx;
        aliY += ovy;
        aliZ += ovz;
        cohX += ox;
        cohY += oy;
        cohZ += oz;
        nbrCount += 1;
      }
    }

    let accX = sepX * wSep;
    let accY = sepY * (wSep * 0.45);
    let accZ = sepZ * wSep;

    if (nbrCount > 0) {
      const invN = 1 / nbrCount;
      accX += (aliX * invN - vx) * wAli;
      accY += (aliY * invN - vy) * (wAli * 0.65);
      accZ += (aliZ * invN - vz) * wAli;

      accX += (cohX * invN - px) * wCoh;
      accY += (cohY * invN - py) * (wCoh * 0.35);
      accZ += (cohZ * invN - pz) * wCoh;
    }

    // Gentle orbital attraction around scenic flock anchor (with slow drift)
    const driftAngle = simTime * 0.045 + myFlock * 2.094;
    const ax = anchorX[i] + Math.cos(driftAngle) * 28;
    const az = anchorZ[i] + Math.sin(driftAngle) * 28;
    const toAx = ax - px;
    const toAz = az - pz;
    const distA = Math.hypot(toAx, toAz);
    const maxR = Math.max(40, anchorRadius[i]);
    if (distA > maxR) {
      const pull = Math.min(24, (distA - maxR) * 0.35);
      const invDistA = 1 / distA;
      accX += toAx * invDistA * pull;
      accZ += toAz * invDistA * pull;
    } else if (distA > 8) {
      // Subtle tangential soaring curve so flocks circle smoothly across sky
      const invDistA = 1 / distA;
      accX += -toAz * invDistA * 2.8;
      accZ += toAx * invDistA * 2.8;
    }

    // Soft world-boundary turnback
    if (px > boundMargin) accX -= (px - boundMargin) * 0.75;
    else if (px < -boundMargin) accX += (-boundMargin - px) * 0.75;
    if (pz > boundMargin) accZ -= (pz - boundMargin) * 0.75;
    else if (pz < -boundMargin) accZ += (-boundMargin - pz) * 0.75;

    // Gentle target cruising altitude modulated by dusk descent
    const targetAlt = Math.max(
      BIRD_CRUISE_ALTITUDE_MIN * 0.72,
      Math.min(BIRD_CRUISE_ALTITUDE_MAX, anchorAlt[i] * altScale),
    );
    const bob = Math.sin(simTime * 0.85 + pool.phase[i]) * 2.8;
    accY += (targetAlt + bob - py) * 0.9;

    // Soft climb ahead when terrain rises in flight path
    const lookDist = 28;
    const curSpd = Math.hypot(vx, vz);
    const lvx = curSpd > 0.1 ? (vx / curSpd) * lookDist : 0;
    const lvz = curSpd > 0.1 ? (vz / curSpd) * lookDist : 0;
    const aheadGroundY = safeGroundY(getGroundY, px + lvx, pz + lvz, waterLevel);
    const aheadMinY = Math.max(aheadGroundY, waterLevel) + minClearance + 2;
    if (py < aheadMinY) {
      accY += (aheadMinY - py) * 3.8;
    }

    // Integrate velocity
    vx += accX * dt;
    vy += accY * dt;
    vz += accZ * dt;

    // Clamp vertical climb rate & total speed
    vy = Math.max(-11, Math.min(11, vy));
    const bias = Number.isFinite(speedBias[i]) ? speedBias[i] : 1;
    const maxSpd = maxSpeedBase * bias;
    const minSpd = minSpeedBase * bias;
    let speed = Math.hypot(vx, vy, vz);
    if (!Number.isFinite(speed) || speed < 1e-4) {
      vx = minSpd;
      vy = 0;
      vz = 0;
      speed = minSpd;
    } else if (speed > maxSpd) {
      const s = maxSpd / speed;
      vx *= s;
      vy *= s;
      vz *= s;
    } else if (speed < minSpd) {
      const s = minSpd / speed;
      vx *= s;
      vy *= s;
      vz *= s;
    }

    // Advance position and clamp strictly inside world boundary
    px = Math.max(-worldLimit, Math.min(worldLimit, px + vx * dt));
    pz = Math.max(-worldLimit, Math.min(worldLimit, pz + vz * dt));
    py += vy * dt;

    // Hard altitude clearance above terrain & water so birds NEVER clip into ground/mountains/roofs
    const groundY = safeGroundY(getGroundY, px, pz, waterLevel);
    const hardMinY = Math.max(groundY, waterLevel) + minClearance;
    if (py < hardMinY) {
      py = hardMinY;
      if (vy < 0) vy = Math.max(0.5, -vy * 0.25);
    }
    const hardMaxY = Math.max(hardMinY + 12, BIRD_CRUISE_ALTITUDE_MAX + 24);
    if (py > hardMaxY) {
      py = hardMaxY;
      if (vy > 0) vy = -vy * 0.25;
    }

    // Compute smooth yaw, pitch, and banking roll from velocity change
    const prevYaw = Number.isFinite(yaw[i]) ? yaw[i] : 0;
    const horizSpd = Math.hypot(vx, vz);
    const nextYaw = horizSpd > 1e-3 ? Math.atan2(vx, vz) : prevYaw;
    const yawRate = wrapAngleDelta(nextYaw, prevYaw) / dt;
    const targetRoll = Math.max(-0.52, Math.min(0.52, -yawRate * 0.28));
    const targetPitch = Math.max(-0.42, Math.min(0.42, -Math.atan2(vy, Math.max(0.5, horizSpd))));

    const damp = Math.min(1, dt * 6.5);
    const prevRoll = Number.isFinite(roll[i]) ? roll[i] : 0;
    const prevPitch = Number.isFinite(pitch[i]) ? pitch[i] : 0;

    posX[i] = px;
    posY[i] = py;
    posZ[i] = pz;
    velX[i] = vx;
    velY[i] = vy;
    velZ[i] = vz;
    yaw[i] = nextYaw;
    pitch[i] = prevPitch + (targetPitch - prevPitch) * damp;
    roll[i] = prevRoll + (targetRoll - prevRoll) * damp;
  }
}

// -----------------------------------------------------------------------------
// Shallow-Water Spot Discovery & Fish SoA Pool
// -----------------------------------------------------------------------------

interface ShallowSpot {
  x: number;
  z: number;
  depth: number;
  score: number;
}

/**
 * Deterministically samples visible shallow coastline / oasis water spots near the camera focus
 * and around the map where `getGroundY(x, z) < waterLevel - 0.35`.
 */
export function findShallowWaterAnchors(
  getGroundY: BoidsGroundSampler | undefined,
  waterLevel: number,
  worldLimit: number,
  focusX: number,
  focusZ: number,
  maxAnchors = 4,
): ReadonlyArray<{ x: number; z: number; depth: number }> {
  if (typeof getGroundY !== 'function') {
    return [
      { x: 0, z: 220, depth: 3.5 },
      { x: -160, z: 320, depth: 3.5 },
      { x: 160, z: 320, depth: 3.5 },
    ].slice(0, maxAnchors);
  }

  const safeWater = clampFinite(waterLevel, -200, 200, DEFAULT_WATER_LEVEL);
  const safeLimit = clampFinite(worldLimit, 80, 1400, DEFAULT_WORLD_LIMIT) - 45;
  const maxDepth = safeWater - FISH_SHORE_WATER_THRESHOLD;
  const candidates: ShallowSpot[] = [];

  const gridSteps = 22;
  const span = safeLimit * 2;
  const step = span / gridSteps;

  for (let iz = 0; iz <= gridSteps; iz += 1) {
    const z = -safeLimit + iz * step;
    for (let ix = 0; ix <= gridSteps; ix += 1) {
      const x = -safeLimit + ix * step;
      const g = safeGroundY(getGroundY, x, z, safeWater + 10);
      if (g >= maxDepth) continue;

      const depth = safeWater - g;
      // Check if reasonably near a shoreline / oasis bank (visible from RTS camera!)
      const probeR = 38;
      let nearLand = false;
      if (safeGroundY(getGroundY, x + probeR, z, safeWater - 10) >= safeWater - 0.1) nearLand = true;
      else if (safeGroundY(getGroundY, x - probeR, z, safeWater - 10) >= safeWater - 0.1) nearLand = true;
      else if (safeGroundY(getGroundY, x, z + probeR, safeWater - 10) >= safeWater - 0.1) nearLand = true;
      else if (safeGroundY(getGroundY, x, z - probeR, safeWater - 10) >= safeWater - 0.1) nearLand = true;

      // Also check that water isn't a 1-pixel puddle
      let openNeighbors = 0;
      const innerR = 16;
      if (safeGroundY(getGroundY, x + innerR, z, safeWater + 10) < maxDepth) openNeighbors += 1;
      if (safeGroundY(getGroundY, x - innerR, z, safeWater + 10) < maxDepth) openNeighbors += 1;
      if (safeGroundY(getGroundY, x, z + innerR, safeWater + 10) < maxDepth) openNeighbors += 1;
      if (safeGroundY(getGroundY, x, z - innerR, safeWater + 10) < maxDepth) openNeighbors += 1;
      if (openNeighbors < 2) continue;

      const distFocus = Math.hypot(x - focusX, z - focusZ);
      const shallowPreference = depth >= 0.7 && depth <= 9.5 ? 2.4 : depth < 0.7 ? 1.2 : 0.75;
      const shoreBonus = nearLand ? 2.2 : 0.6;
      const focusBonus = 1 / (1 + distFocus * 0.0022);
      const openBonus = 0.6 + openNeighbors * 0.15;

      candidates.push({
        x,
        z,
        depth,
        score: shallowPreference * shoreBonus * focusBonus * openBonus,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  const selected: Array<{ x: number; z: number; depth: number }> = [];
  const minSpacingSq = 120 * 120;
  for (let i = 0; i < candidates.length && selected.length < maxAnchors; i += 1) {
    const c = candidates[i];
    let tooClose = false;
    for (let j = 0; j < selected.length; j += 1) {
      const s = selected[j];
      const dx = c.x - s.x;
      const dz = c.z - s.z;
      if (dx * dx + dz * dz < minSpacingSq) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) {
      selected.push({ x: c.x, z: c.z, depth: c.depth });
    }
  }

  // Fallback pass with smaller spacing if fewer than 2 distinct spots found
  if (selected.length < maxAnchors) {
    const relaxedSq = 45 * 45;
    for (let i = 0; i < candidates.length && selected.length < maxAnchors; i += 1) {
      const c = candidates[i];
      let tooClose = false;
      for (let j = 0; j < selected.length; j += 1) {
        const s = selected[j];
        const dx = c.x - s.x;
        const dz = c.z - s.z;
        if (dx * dx + dz * dz < relaxedSq) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        selected.push({ x: c.x, z: c.z, depth: c.depth });
      }
    }
  }

  return selected;
}

export function createShallowFishBoidsPool(options: BoidsInitOptions = {}): ShallowFishBoidsPool {
  const capacity = SHALLOW_FISH_MAX_CAPACITY;
  const caps = resolveBoidsActiveCaps(options.quality, options.isAutoLite);
  const waterLevel = clampFinite(options.waterLevel, -200, 200, DEFAULT_WATER_LEVEL);
  const worldLimit = clampFinite(options.worldLimit, 80, 1400, DEFAULT_WORLD_LIMIT);
  const focusX = clampFinite(options.focusX, -worldLimit, worldLimit, 0);
  const focusZ = clampFinite(options.focusZ, -worldLimit, worldLimit, 420);
  const rand = makeSeededPrng(hashSeed(options.seed) ^ 0x3b8f42e1);

  const anchors = findShallowWaterAnchors(
    options.getGroundY,
    waterLevel,
    worldLimit,
    focusX,
    focusZ,
    4,
  );

  const pool: ShallowFishBoidsPool = {
    kind: 'shallow_fish',
    capacity,
    activeCount: anchors.length > 0 ? Math.min(capacity, caps.fish) : 0,
    posX: new Float32Array(capacity),
    posY: new Float32Array(capacity),
    posZ: new Float32Array(capacity),
    velX: new Float32Array(capacity),
    velY: new Float32Array(capacity),
    velZ: new Float32Array(capacity),
    yaw: new Float32Array(capacity),
    pitch: new Float32Array(capacity),
    roll: new Float32Array(capacity),
    scale: new Float32Array(capacity),
    phase: new Float32Array(capacity),
    speedBias: new Float32Array(capacity),
    schoolId: new Uint8Array(capacity),
    anchorX: new Float32Array(capacity),
    anchorZ: new Float32Array(capacity),
    anchorRadius: new Float32Array(capacity),
    depthOffset: new Float32Array(capacity),
    colorVariant: new Uint8Array(capacity),
    simTime: 0,
    worldLimit,
    waterLevel,
  };

  if (anchors.length === 0) {
    return pool;
  }

  for (let i = 0; i < capacity; i += 1) {
    const sIdx = i % anchors.length;
    const anchor = anchors[sIdx];

    // Pick a guaranteed wet spawn coordinate around the school anchor
    let sx = anchor.x;
    let sz = anchor.z;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const a = rand() * Math.PI * 2;
      const r = 4 + rand() * 20;
      const tx = Math.max(-worldLimit + 20, Math.min(worldLimit - 20, anchor.x + Math.cos(a) * r));
      const tz = Math.max(-worldLimit + 20, Math.min(worldLimit - 20, anchor.z + Math.sin(a) * r));
      const gy = safeGroundY(options.getGroundY, tx, tz, waterLevel - 2);
      if (gy < waterLevel - FISH_SHORE_WATER_THRESHOLD) {
        sx = tx;
        sz = tz;
        break;
      }
    }

    const depthOff =
      FISH_MIN_DEPTH_BELOW_SURFACE +
      rand() * (FISH_MAX_DEPTH_BELOW_SURFACE - FISH_MIN_DEPTH_BELOW_SURFACE);
    const groundAtSpawn = safeGroundY(options.getGroundY, sx, sz, waterLevel - 2);
    const minY = Math.max(waterLevel - FISH_MAX_DEPTH_BELOW_SURFACE, groundAtSpawn + 0.06);
    const maxY = waterLevel - FISH_MIN_DEPTH_BELOW_SURFACE;
    const sy = Math.max(Math.min(minY, maxY), Math.min(maxY, waterLevel - depthOff));

    const heading = rand() * Math.PI * 2;
    const speed = 5.5 + rand() * 2.5;

    pool.posX[i] = sx;
    pool.posY[i] = sy;
    pool.posZ[i] = sz;
    pool.velX[i] = Math.cos(heading) * speed;
    pool.velY[i] = 0;
    pool.velZ[i] = Math.sin(heading) * speed;
    pool.yaw[i] = Math.atan2(pool.velX[i], pool.velZ[i]);
    pool.pitch[i] = 0;
    pool.roll[i] = 0;
    pool.scale[i] = 0.8 + rand() * 0.5;
    pool.phase[i] = rand() * Math.PI * 2;
    pool.speedBias[i] = 0.88 + rand() * 0.28;
    pool.schoolId[i] = sIdx;
    pool.anchorX[i] = anchor.x;
    pool.anchorZ[i] = anchor.z;
    pool.anchorRadius[i] = 68;
    pool.depthOffset[i] = depthOff;
    pool.colorVariant[i] = (sIdx + Math.floor(rand() * 4)) % 4;
  }

  return pool;
}

/**
 * Steps shallow-water fish schools in-place with strict ZERO heap allocations.
 * Enforces:
 * - Separation, Alignment, Cohesion per school
 * - Smooth shoreline repulsion using `getGroundY` probes so fish NEVER swim onto dry land
 * - Hard vertical bounds `waterLevel - 0.55 <= y <= waterLevel - 0.14`
 * - Complete freeze on `prefersReducedMotion`, `isHellModeActive`, or `isModalOverlayOpen`
 */
export function stepShallowFishBoidsInPlace(
  pool: ShallowFishBoidsPool,
  rawDtSeconds: number,
  options: BoidsStepOptions = {},
): void {
  if (!pool || pool.capacity <= 0) return;
  if (
    options.prefersReducedMotion === true ||
    options.isHellModeActive === true ||
    options.isModalOverlayOpen === true
  ) {
    return;
  }

  const dt = clampFinite(rawDtSeconds, 0, 0.08, 0);
  if (dt <= 0) return;

  const activeCount = Math.max(
    0,
    Math.min(
      pool.capacity,
      Math.floor(clampFinite(options.activeCount, 0, pool.capacity, pool.activeCount)),
    ),
  );
  pool.activeCount = activeCount;
  if (activeCount === 0) return;

  pool.simTime += dt;

  const worldLimit = clampFinite(options.worldLimit, 80, 1400, pool.worldLimit);
  const waterLevel = clampFinite(options.waterLevel, -200, 200, pool.waterLevel);
  const getGroundY = options.getGroundY;

  const minBandY = waterLevel - FISH_MAX_DEPTH_BELOW_SURFACE;
  const maxBandY = waterLevel - FISH_MIN_DEPTH_BELOW_SURFACE;
  const shoreGuardY = waterLevel - FISH_LAND_GUARD_MARGIN;

  const sepRadius = clampFinite(options.separationRadius, 1.5, 30, 6.2);
  const sepRadiusSq = sepRadius * sepRadius;
  const nbrRadius = Math.max(sepRadius + 1, clampFinite(options.neighborRadius, 6, 80, 26));
  const nbrRadiusSq = nbrRadius * nbrRadius;

  const wSep = clampFinite(options.separationWeight, 0, 120, 26);
  const wAli = clampFinite(options.alignmentWeight, 0, 20, 2.5);
  const wCoh = clampFinite(options.cohesionWeight, 0, 20, 1.15);
  const maxSpeedBase = clampFinite(options.maxSpeed, 2, 30, 9.8);
  const minSpeedBase = Math.min(maxSpeedBase - 0.5, clampFinite(options.minSpeed, 0.5, 16, 4.2));

  const posX = pool.posX;
  const posY = pool.posY;
  const posZ = pool.posZ;
  const velX = pool.velX;
  const velY = pool.velY;
  const velZ = pool.velZ;
  const yaw = pool.yaw;
  const pitch = pool.pitch;
  const roll = pool.roll;
  const speedBias = pool.speedBias;
  const schoolId = pool.schoolId;
  const anchorX = pool.anchorX;
  const anchorZ = pool.anchorZ;
  const anchorRadius = pool.anchorRadius;
  const depthOffset = pool.depthOffset;
  const boundMargin = Math.max(30, worldLimit - 35);
  const simTime = pool.simTime;

  for (let i = 0; i < activeCount; i += 1) {
    let px = Number.isFinite(posX[i]) ? posX[i] : anchorX[i];
    let py = Number.isFinite(posY[i]) ? posY[i] : waterLevel - 0.35;
    let pz = Number.isFinite(posZ[i]) ? posZ[i] : anchorZ[i];
    let vx = Number.isFinite(velX[i]) ? velX[i] : 5;
    let vy = Number.isFinite(velY[i]) ? velY[i] : 0;
    let vz = Number.isFinite(velZ[i]) ? velZ[i] : 0;
    const mySchool = schoolId[i];

    let sepX = 0;
    let sepZ = 0;
    let aliX = 0;
    let aliZ = 0;
    let cohX = 0;
    let cohZ = 0;
    let nbrCount = 0;

    for (let j = 0; j < activeCount; j += 1) {
      if (i === j || schoolId[j] !== mySchool) continue;
      const ox = posX[j];
      const oz = posZ[j];
      if (!Number.isFinite(ox) || !Number.isFinite(oz)) continue;

      const dx = px - ox;
      const dz = pz - oz;
      const dSq = dx * dx + dz * dz;
      if (dSq > nbrRadiusSq) continue;

      if (dSq < sepRadiusSq) {
        if (dSq > 1e-4) {
          const d = Math.sqrt(dSq);
          const falloff = (sepRadius - d) / sepRadius;
          const invD = 1 / d;
          sepX += dx * invD * falloff;
          sepZ += dz * invD * falloff;
        } else {
          const s = ((i * 29 + j * 13) & 1) === 0 ? 1 : -1;
          sepX += s * 0.85;
          sepZ += ((i + j) & 1) === 0 ? 0.5 : -0.5;
        }
      }

      const ovx = velX[j];
      const ovz = velZ[j];
      if (Number.isFinite(ovx) && Number.isFinite(ovz)) {
        aliX += ovx;
        aliZ += ovz;
        cohX += ox;
        cohZ += oz;
        nbrCount += 1;
      }
    }

    let accX = sepX * wSep;
    let accZ = sepZ * wSep;

    if (nbrCount > 0) {
      const invN = 1 / nbrCount;
      accX += (aliX * invN - vx) * wAli;
      accZ += (aliZ * invN - vz) * wAli;

      accX += (cohX * invN - px) * wCoh;
      accZ += (cohZ * invN - pz) * wCoh;
    }

    // Gentle attraction to shallow school anchor so fish stay in scenic coastal zones
    const toAx = anchorX[i] - px;
    const toAz = anchorZ[i] - pz;
    const distA = Math.hypot(toAx, toAz);
    const maxR = Math.max(20, anchorRadius[i]);
    if (distA > maxR) {
      const pull = Math.min(18, (distA - maxR) * 0.45);
      const invDistA = 1 / distA;
      accX += toAx * invDistA * pull;
      accZ += toAz * invDistA * pull;
    } else if (distA > 6) {
      // Soft swirling loop under the turquoise surface
      const invDistA = 1 / distA;
      accX += -toAz * invDistA * 1.4;
      accZ += toAx * invDistA * 1.4;
    }

    // World boundary turnback
    if (px > boundMargin) accX -= (px - boundMargin) * 0.8;
    else if (px < -boundMargin) accX += (-boundMargin - px) * 0.8;
    if (pz > boundMargin) accZ -= (pz - boundMargin) * 0.8;
    else if (pz < -boundMargin) accZ += (-boundMargin - pz) * 0.8;

    // Shoreline repulsion: probe forward, left, and right along heading
    const horizSpd = Math.hypot(vx, vz);
    const dirX = horizSpd > 0.05 ? vx / horizSpd : 1;
    const dirZ = horizSpd > 0.05 ? vz / horizSpd : 0;
    const probeDist = 11.5;

    const aheadG = safeGroundY(getGroundY, px + dirX * probeDist, pz + dirZ * probeDist, waterLevel - 4);
    if (aheadG >= shoreGuardY) {
      // Steer strongly away from shoreline and bias toward deeper side
      const leftX = -dirZ;
      const leftZ = dirX;
      const leftG = safeGroundY(getGroundY, px + leftX * 10, pz + leftZ * 10, waterLevel - 4);
      const rightG = safeGroundY(getGroundY, px - leftX * 10, pz - leftZ * 10, waterLevel - 4);
      const turnSign = leftG <= rightG ? 1 : -1;
      accX += (-dirX * 26 + leftX * turnSign * 22);
      accZ += (-dirZ * 26 + leftZ * turnSign * 22);
    }

    // Slight gentle vertical bobbing strictly inside [minBandY, maxBandY]
    const targetY = Math.max(
      minBandY,
      Math.min(
        maxBandY,
        waterLevel - depthOffset[i] + Math.sin(simTime * 1.4 + pool.phase[i]) * 0.06,
      ),
    );
    const accY = (targetY - py) * 3.5;

    // Integrate velocity
    vx += accX * dt;
    vy = (vy + accY * dt) * 0.9;
    vz += accZ * dt;

    const bias = Number.isFinite(speedBias[i]) ? speedBias[i] : 1;
    const maxSpd = maxSpeedBase * bias;
    const minSpd = minSpeedBase * bias;
    let hSpd = Math.hypot(vx, vz);
    if (!Number.isFinite(hSpd) || hSpd < 1e-4) {
      vx = minSpd;
      vz = 0;
      hSpd = minSpd;
    } else if (hSpd > maxSpd) {
      const s = maxSpd / hSpd;
      vx *= s;
      vz *= s;
    } else if (hSpd < minSpd) {
      const s = minSpd / hSpd;
      vx *= s;
      vz *= s;
    }

    // Candidate next position with hard dry-land rejection
    let nextX = Math.max(-worldLimit, Math.min(worldLimit, px + vx * dt));
    let nextZ = Math.max(-worldLimit, Math.min(worldLimit, pz + vz * dt));
    const nextG = safeGroundY(getGroundY, nextX, nextZ, waterLevel - 4);

    if (nextG >= shoreGuardY) {
      // Reject crossing onto dry land; reflect toward anchor / deeper water
      const backLen = Math.hypot(toAx, toAz);
      if (backLen > 1e-3) {
        const backSpeed = Math.max(minSpd, Math.min(maxSpd, hSpd));
        vx = (toAx / backLen) * backSpeed;
        vz = (toAz / backLen) * backSpeed;
      } else {
        vx = -vx;
        vz = -vz;
      }
      const retryX = Math.max(-worldLimit, Math.min(worldLimit, px + vx * dt));
      const retryZ = Math.max(-worldLimit, Math.min(worldLimit, pz + vz * dt));
      const retryG = safeGroundY(getGroundY, retryX, retryZ, waterLevel - 4);
      if (retryG < shoreGuardY) {
        nextX = retryX;
        nextZ = retryZ;
      } else {
        // Stay safely at last wet position
        nextX = px;
        nextZ = pz;
      }
    }

    // Hard vertical clamp strictly under the water surface: [waterLevel - 0.55, waterLevel - 0.14]
    let nextY = py + vy * dt;
    if (nextY < minBandY) {
      nextY = minBandY;
      vy = 0;
    } else if (nextY > maxBandY) {
      nextY = maxBandY;
      vy = 0;
    }

    const prevYaw = Number.isFinite(yaw[i]) ? yaw[i] : 0;
    const nextYaw = Math.hypot(vx, vz) > 1e-3 ? Math.atan2(vx, vz) : prevYaw;
    const yawRate = wrapAngleDelta(nextYaw, prevYaw) / dt;
    const targetRoll = Math.max(-0.28, Math.min(0.28, -yawRate * 0.12));
    const damp = Math.min(1, dt * 7.5);
    const prevRoll = Number.isFinite(roll[i]) ? roll[i] : 0;

    posX[i] = nextX;
    posY[i] = nextY;
    posZ[i] = nextZ;
    velX[i] = vx;
    velY[i] = vy;
    velZ[i] = vz;
    yaw[i] = nextYaw;
    pitch[i] = 0;
    roll[i] = prevRoll + (targetRoll - prevRoll) * damp;
  }
}

// -----------------------------------------------------------------------------
// Zero-Allocation 4x4 Instance Matrix Writer (Column-Major for Three.js)
// -----------------------------------------------------------------------------

/**
 * Writes a column-major 4x4 transform matrix (T * Ry(yaw) * Rx(pitch) * Rz(roll) * S(scale))
 * directly into a `Float32Array` buffer at `offset = index * 16`.
 * Zero allocations; matches Three.js `Euler(..., 'YXZ')` heading convention where model forward is `+Z`.
 */
export function writeBoidInstanceMatrixInPlace(
  out: Float32Array,
  index: number,
  px: number,
  py: number,
  pz: number,
  yaw: number,
  pitch: number,
  roll: number,
  scale: number,
): void {
  const o = index * 16;
  if (o < 0 || o + 15 >= out.length) return;

  const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const x = Number.isFinite(px) ? px : 0;
  const y = Number.isFinite(py) ? py : 0;
  const z = Number.isFinite(pz) ? pz : 0;
  const ry = Number.isFinite(yaw) ? yaw : 0;
  const rx = Number.isFinite(pitch) ? pitch : 0;
  const rz = Number.isFinite(roll) ? roll : 0;

  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  // R = Ry * Rx * Rz (YXZ intrinsic Euler)
  const m00 = cy * cz + sy * sx * sz;
  const m01 = -cy * sz + sy * sx * cz;
  const m02 = sy * cx;

  const m10 = cx * sz;
  const m11 = cx * cz;
  const m12 = -sx;

  const m20 = -sy * cz + cy * sx * sz;
  const m21 = sy * sz + cy * sx * cz;
  const m22 = cy * cx;

  // Column 0
  out[o] = m00 * s;
  out[o + 1] = m10 * s;
  out[o + 2] = m20 * s;
  out[o + 3] = 0;

  // Column 1
  out[o + 4] = m01 * s;
  out[o + 5] = m11 * s;
  out[o + 6] = m21 * s;
  out[o + 7] = 0;

  // Column 2
  out[o + 8] = m02 * s;
  out[o + 9] = m12 * s;
  out[o + 10] = m22 * s;
  out[o + 11] = 0;

  // Column 3 (translation)
  out[o + 12] = x;
  out[o + 13] = y;
  out[o + 14] = z;
  out[o + 15] = 1;
}
