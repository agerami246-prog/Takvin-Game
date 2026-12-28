/**
 * Takvin: Architect of Planets — Level 2 Visual Grounding Engine
 * Pure, deterministic, zero-dependency module for:
 *   1. Soft Directional Shadow quality calibration (`PCFSoftShadowMap` tier budgets)
 *   2. Zero-allocation Texel-Snapped shadow center computation (eliminates Shadow Swimming)
 *   3. Procedural RGBA buffers for Contact Ambient Occlusion & 2x2 Surface Decal Atlas
 *   4. Fixed-capacity zero-allocation `SurfaceDecalRingBuffer` with decay & Lv.1 peace guard
 *
 * Strictly independent of Three.js, DOM, window, document, and WebGL (Vitest/SSR-safe).
 */

export type ShadowGraphicsQuality = 'low' | 'medium' | 'high';
export type ShadowThermalTier = 'cool' | 'warm' | 'hot';
export type SurfaceDecalKind = 'scorch' | 'wear' | 'arcane_ring' | 'trail_dust';

export interface ShadowQualityConfig {
  readonly tier: ShadowGraphicsQuality;
  readonly shadowsEnabled: boolean;
  readonly mapSize: 0 | 1024 | 2048;
  readonly frustumHalfSize: number;
  readonly bias: number;
  readonly normalBias: number;
  readonly shadowRadius: number;
  readonly useTexelSnapping: boolean;
  readonly contactAoEnabled: boolean;
  readonly contactAoOpacity: number;
  readonly maxDecals: 16 | 32 | 64;
}

export interface TexelSnappedCenterOut {
  x: number;
  z: number;
  texelSize: number;
}

export interface DecalAtlasUvRegion {
  readonly kind: SurfaceDecalKind;
  readonly code: number;
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

export interface ContactAoAndDecalAtlas {
  readonly size: number;
  readonly contactAoData: Uint8Array;
  readonly decalAtlasData: Uint8Array;
  readonly uvRegions: Readonly<Record<SurfaceDecalKind, DecalAtlasUvRegion>>;
}

export interface SurfaceDecalPushInput {
  readonly kind: SurfaceDecalKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scaleX: number;
  readonly scaleZ?: number;
  readonly rotY?: number;
  /** Lifetime in seconds. Values <= 0 produce a persistent non-decaying decal. */
  readonly lifetime?: number;
  /** Peak opacity [0..1]. */
  readonly alpha?: number;
  /** Optional linear RGB tint [0..1]. */
  readonly r?: number;
  readonly g?: number;
  readonly b?: number;
  /** Optional active Town Hall level used to block combat scorch decals on calm Lv.1 worlds. */
  readonly townHallLevel?: number;
}

export interface SurfaceDecalSlotSnapshot {
  active: boolean;
  kind: SurfaceDecalKind;
  kindCode: number;
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleZ: number;
  rotY: number;
  age: number;
  lifetime: number;
  alpha: number;
  r: number;
  g: number;
  b: number;
}

export const DECAL_KIND_TO_CODE: Readonly<Record<SurfaceDecalKind, number>> = Object.freeze({
  scorch: 0,
  wear: 1,
  arcane_ring: 2,
  trail_dust: 3,
});

export const DECAL_CODE_TO_KIND: readonly SurfaceDecalKind[] = Object.freeze([
  'scorch',
  'wear',
  'arcane_ring',
  'trail_dust',
]);

export const DECAL_ATLAS_UV_REGIONS: Readonly<Record<SurfaceDecalKind, DecalAtlasUvRegion>> =
  Object.freeze({
    scorch: Object.freeze({ kind: 'scorch', code: 0, u0: 0.0, v0: 0.0, u1: 0.5, v1: 0.5 }),
    wear: Object.freeze({ kind: 'wear', code: 1, u0: 0.5, v0: 0.0, u1: 1.0, v1: 0.5 }),
    arcane_ring: Object.freeze({
      kind: 'arcane_ring',
      code: 2,
      u0: 0.0,
      v0: 0.5,
      u1: 0.5,
      v1: 1.0,
    }),
    trail_dust: Object.freeze({
      kind: 'trail_dust',
      code: 3,
      u0: 0.5,
      v0: 0.5,
      u1: 1.0,
      v1: 1.0,
    }),
  });

const DEFAULT_DECAL_TINTS: Readonly<Record<SurfaceDecalKind, readonly [number, number, number]>> =
  Object.freeze({
    scorch: Object.freeze([0.22, 0.17, 0.14] as const),
    wear: Object.freeze([0.56, 0.46, 0.34] as const),
    arcane_ring: Object.freeze([0.46, 0.85, 0.96] as const),
    trail_dust: Object.freeze([0.62, 0.54, 0.42] as const),
  });

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function clampByte(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return Math.round(value);
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic 2D hash returning [0..1] with zero Math.random usage. */
function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Resolves soft directional shadow, Contact AO, and Surface Decal budgets
 * across quality tiers, Auto-Lite mode, and thermal throttling.
 */
export function resolveShadowQualityConfig(
  quality?: ShadowGraphicsQuality | string | null,
  isAutoLite = false,
  thermalTier?: ShadowThermalTier | string | null,
): ShadowQualityConfig {
  const safeQuality: ShadowGraphicsQuality =
    quality === 'low' || quality === 'medium' || quality === 'high' ? quality : 'medium';
  const safeThermal: ShadowThermalTier =
    thermalTier === 'cool' || thermalTier === 'warm' || thermalTier === 'hot'
      ? thermalTier
      : 'warm';

  if (safeQuality === 'low' || Boolean(isAutoLite) || safeThermal === 'hot') {
    return Object.freeze({
      tier: 'low',
      shadowsEnabled: false,
      mapSize: 0,
      frustumHalfSize: 0,
      bias: 0,
      normalBias: 0,
      shadowRadius: 0,
      useTexelSnapping: false,
      contactAoEnabled: true,
      contactAoOpacity: 0.42,
      maxDecals: 16,
    });
  }

  if (safeQuality === 'medium') {
    return Object.freeze({
      tier: 'medium',
      shadowsEnabled: true,
      mapSize: 1024,
      frustumHalfSize: 420,
      bias: -0.0005,
      normalBias: 0.04,
      shadowRadius: 2.0,
      useTexelSnapping: true,
      contactAoEnabled: true,
      contactAoOpacity: 0.36,
      maxDecals: 32,
    });
  }

  return Object.freeze({
    tier: 'high',
    shadowsEnabled: true,
    mapSize: 2048,
    frustumHalfSize: 320,
    bias: -0.0004,
    normalBias: 0.035,
    shadowRadius: 2.5,
    useTexelSnapping: true,
    contactAoEnabled: true,
    contactAoOpacity: 0.34,
    maxDecals: 64,
  });
}

/**
 * Snaps a horizontal world-space shadow anchor (X, Z) rigidly to the directional
 * shadow map texel grid (`texelSize = (frustumHalfSize * 2) / mapSize`) in-place
 * to completely eliminate Shadow Swimming during camera panning.
 *
 * Strictly zero heap allocations. Safe against NaN / Infinity / non-positive inputs.
 */
export function computeTexelSnappedShadowCenter(
  targetX: number,
  targetZ: number,
  frustumHalfSize: number,
  mapSize: number,
  out: TexelSnappedCenterOut,
): TexelSnappedCenterOut {
  const safeX = Number.isFinite(targetX) ? targetX : 0;
  const safeZ = Number.isFinite(targetZ) ? targetZ : 0;

  if (
    !Number.isFinite(frustumHalfSize) ||
    frustumHalfSize <= 0 ||
    !Number.isFinite(mapSize) ||
    mapSize <= 0
  ) {
    out.x = safeX === 0 ? 0 : safeX;
    out.z = safeZ === 0 ? 0 : safeZ;
    out.texelSize = 0;
    return out;
  }

  const texelSize = (frustumHalfSize * 2) / mapSize;
  if (!Number.isFinite(texelSize) || texelSize <= 0) {
    out.x = safeX === 0 ? 0 : safeX;
    out.z = safeZ === 0 ? 0 : safeZ;
    out.texelSize = 0;
    return out;
  }

  const snappedX = Math.floor(safeX / texelSize + 0.5) * texelSize;
  const snappedZ = Math.floor(safeZ / texelSize + 0.5) * texelSize;

  out.x = snappedX === 0 ? 0 : snappedX;
  out.z = snappedZ === 0 ? 0 : snappedZ;
  out.texelSize = texelSize;
  return out;
}

/**
 * Generates two procedural RGBA Uint8Array texture buffers:
 *   1. `contactAoData`: soft radial-squircle shadow disc whose outer edges fade strictly to alpha 0.
 *   2. `decalAtlasData`: 2x2 atlas containing `scorch`, `wear`, `arcane_ring`, and `trail_dust`.
 */
export function generateContactAoAndDecalAtlas(requestedSize = 128): ContactAoAndDecalAtlas {
  const raw = Math.floor(finiteOr(requestedSize, 128));
  // Clamp to even dimensions in [16..512] so the 2x2 atlas splits cleanly into equal quadrants.
  const clamped = Math.max(16, Math.min(512, raw));
  const size = clamped % 2 === 0 ? clamped : clamped - 1;
  const half = size >> 1;
  const byteCount = size * size * 4;

  const contactAoData = new Uint8Array(byteCount);
  const decalAtlasData = new Uint8Array(byteCount);

  // 1) Contact Ambient Occlusion buffer (soft radial-rounded-square falloff)
  const invSize = 1 / (size - 1);
  for (let y = 0; y < size; y += 1) {
    const ny = y * invSize * 2 - 1;
    const ay = Math.abs(ny);
    for (let x = 0; x < size; x += 1) {
      const nx = x * invSize * 2 - 1;
      const ax = Math.abs(nx);

      // Blend radial circle with superellipse so rectangular buildings and round trees both seat cleanly
      const radial = Math.sqrt(nx * nx + ny * ny);
      const squircle = Math.pow(Math.pow(ax, 3.0) + Math.pow(ay, 3.0), 1 / 3.0);
      const dist = radial * 0.62 + squircle * 0.38;

      // Hard outer border fade ensures zero visible quad box edges under mipmapping or grazing angles
      const borderFade = 1 - smoothstep01(0.76, 0.96, Math.max(ax, ay));
      const coreFalloff = Math.pow(1 - smoothstep01(0.0, 0.94, dist), 1.65);
      const alpha01 = clamp(coreFalloff * borderFade, 0, 1);

      const offset = (y * size + x) * 4;
      // Subtle cool-slate darkness reads naturally on both warm desert sand and lush meadows
      contactAoData[offset] = 10;
      contactAoData[offset + 1] = 14;
      contactAoData[offset + 2] = 20;
      contactAoData[offset + 3] = clampByte(alpha01 * 240);
    }
  }

  // 2) 2x2 Surface Decal Atlas
  const invCell = half > 1 ? 1 / (half - 1) : 1;
  for (let y = 0; y < size; y += 1) {
    const cellY = y < half ? 0 : 1;
    const ly = (y - cellY * half) * invCell * 2 - 1;
    const aly = Math.abs(ly);

    for (let x = 0; x < size; x += 1) {
      const cellX = x < half ? 0 : 1;
      const lx = (x - cellX * half) * invCell * 2 - 1;
      const alx = Math.abs(lx);

      const r = Math.sqrt(lx * lx + ly * ly);
      const angle = Math.atan2(ly, lx);
      const edgePadFade = 1 - smoothstep01(0.76, 0.96, Math.max(alx, aly));
      const grain = hash2D(x, y, 17);

      let rr = 0;
      let gg = 0;
      let bb = 0;
      let aa = 0;

      if (cellX === 0 && cellY === 0) {
        // Quadrant (0,0): Scorch / battle blast mark
        const lobes =
          0.11 * Math.sin(angle * 5 + 0.6) +
          0.07 * Math.cos(angle * 9 - 1.1) +
          (grain - 0.5) * 0.08;
        const warpedR = r + lobes;
        const core = 1 - smoothstep01(0.08, 0.78, warpedR);
        const rimGlow = Math.exp(-Math.pow((warpedR - 0.44) / 0.14, 2)) * 0.28;
        rr = 28 + rimGlow * 125 + grain * 14;
        gg = 22 + rimGlow * 55 + grain * 10;
        bb = 18 + rimGlow * 22 + grain * 8;
        aa = clamp(core * 0.94 + rimGlow * 0.2, 0, 1) * edgePadFade * 235;
      } else if (cellX === 1 && cellY === 0) {
        // Quadrant (1,0): Worn soil / cobblestone entrance traffic patch
        const wobble = 0.08 * Math.sin(angle * 3 + 0.8) + 0.05 * Math.cos(angle * 7 + 0.3);
        const patch = 1 - smoothstep01(0.18, 0.86, r + wobble);
        const speckle = 0.72 + grain * 0.34;
        rr = 148 * speckle;
        gg = 126 * speckle;
        bb = 94 * speckle;
        aa = patch * (0.68 + grain * 0.24) * edgePadFade * 205;
      } else if (cellX === 0 && cellY === 1) {
        // Quadrant (0,1): Subtle ceremonial / arcane ring
        const outerRing = Math.exp(-Math.pow((r - 0.66) / 0.075, 2));
        const innerRing = Math.exp(-Math.pow((r - 0.42) / 0.045, 2)) * 0.68;
        const ticks =
          (0.5 + 0.5 * Math.cos(angle * 8)) * Math.exp(-Math.pow((r - 0.54) / 0.09, 2)) * 0.55;
        const glow = clamp(outerRing + innerRing + ticks, 0, 1);
        rr = 128 + glow * 115;
        gg = 212 + glow * 40;
        bb = 248;
        aa = glow * edgePadFade * 225;
      } else {
        // Quadrant (1,1): Caravan / foot-traffic trail dust (dual wheel/foot ruts)
        const lengthFade = 1 - smoothstep01(0.28, 0.9, alx);
        const rutA = Math.exp(-Math.pow((ly - 0.24) / 0.17, 2));
        const rutB = Math.exp(-Math.pow((ly + 0.24) / 0.17, 2));
        const centerSoft = Math.exp(-Math.pow(ly / 0.42, 2)) * 0.28;
        const streak = 0.78 + 0.22 * Math.sin(lx * 7.5 + grain * 2.2);
        const intensity = clamp((rutA + rutB) * 0.78 + centerSoft, 0, 1) * lengthFade * streak;
        rr = 166 + grain * 22;
        gg = 144 + grain * 18;
        bb = 112 + grain * 14;
        aa = intensity * edgePadFade * 188;
      }

      const offset = (y * size + x) * 4;
      decalAtlasData[offset] = clampByte(rr);
      decalAtlasData[offset + 1] = clampByte(gg);
      decalAtlasData[offset + 2] = clampByte(bb);
      decalAtlasData[offset + 3] = clampByte(aa);
    }
  }

  return {
    size,
    contactAoData,
    decalAtlasData,
    uvRegions: DECAL_ATLAS_UV_REGIONS,
  };
}

/**
 * Fixed-capacity, strictly zero-allocation Ring Buffer for Lightweight Surface Decals.
 * Backed entirely by pre-allocated SoA TypedArrays (`Float32Array` / `Uint8Array`).
 * Enforces the calm Lv.1 peace guard (blocks `scorch` decals when `townHallLevel <= 1`).
 */
export class SurfaceDecalRingBuffer {
  readonly capacity: number;
  readonly active: Uint8Array;
  readonly kindCodes: Uint8Array;
  readonly posX: Float32Array;
  readonly posY: Float32Array;
  readonly posZ: Float32Array;
  readonly scaleX: Float32Array;
  readonly scaleZ: Float32Array;
  readonly rotY: Float32Array;
  readonly age: Float32Array;
  readonly lifetime: Float32Array;
  readonly baseAlpha: Float32Array;
  readonly alpha: Float32Array;
  readonly colorR: Float32Array;
  readonly colorG: Float32Array;
  readonly colorB: Float32Array;

  private _writeCursor = 0;
  private _activeCount = 0;
  private _dirty = false;

  constructor(capacity = 32) {
    const safeCap = Math.max(1, Math.min(256, Math.floor(finiteOr(capacity, 32))));
    this.capacity = safeCap;
    this.active = new Uint8Array(safeCap);
    this.kindCodes = new Uint8Array(safeCap);
    this.posX = new Float32Array(safeCap);
    this.posY = new Float32Array(safeCap);
    this.posZ = new Float32Array(safeCap);
    this.scaleX = new Float32Array(safeCap);
    this.scaleZ = new Float32Array(safeCap);
    this.rotY = new Float32Array(safeCap);
    this.age = new Float32Array(safeCap);
    this.lifetime = new Float32Array(safeCap);
    this.baseAlpha = new Float32Array(safeCap);
    this.alpha = new Float32Array(safeCap);
    this.colorR = new Float32Array(safeCap);
    this.colorG = new Float32Array(safeCap);
    this.colorB = new Float32Array(safeCap);
  }

  get count(): number {
    return this._activeCount;
  }

  get writeIndex(): number {
    return this._writeCursor;
  }

  get dirty(): boolean {
    return this._dirty;
  }

  consumeDirty(): boolean {
    const was = this._dirty;
    this._dirty = false;
    return was;
  }

  /**
   * Inserts a decal at the ring write cursor, overwriting the oldest slot when full.
   * Returns `false` if rejected (e.g. non-finite coordinates or `scorch` blocked at Lv.1).
   */
  pushDecal(input: SurfaceDecalPushInput): boolean {
    if (!input) return false;
    if (!Number.isFinite(input.x) || !Number.isFinite(input.z)) {
      return false;
    }

    const kind: SurfaceDecalKind =
      input.kind === 'scorch' ||
      input.kind === 'wear' ||
      input.kind === 'arcane_ring' ||
      input.kind === 'trail_dust'
        ? input.kind
        : 'wear';

    // Lv.1 peace guard: never place battle/fire scorch marks on a pristine Lv.1 settlement.
    if (
      kind === 'scorch' &&
      typeof input.townHallLevel === 'number' &&
      Number.isFinite(input.townHallLevel) &&
      input.townHallLevel <= 1
    ) {
      return false;
    }

    const idx = this._writeCursor;
    const wasActive = this.active[idx] === 1;
    const tint = DEFAULT_DECAL_TINTS[kind];
    const safeSx = clamp(finiteOr(input.scaleX, 1), 0.1, 250);
    const safeSz = clamp(finiteOr(input.scaleZ, safeSx), 0.1, 250);
    const safeAlpha = clamp(finiteOr(input.alpha, 0.72), 0, 1);
    const safeLife = finiteOr(input.lifetime, 0);

    this.active[idx] = 1;
    this.kindCodes[idx] = DECAL_KIND_TO_CODE[kind];
    this.posX[idx] = input.x;
    this.posY[idx] = Number.isFinite(input.y) ? input.y : 0;
    this.posZ[idx] = input.z;
    this.scaleX[idx] = safeSx;
    this.scaleZ[idx] = safeSz;
    this.rotY[idx] = Number.isFinite(input.rotY) ? (input.rotY as number) : 0;
    this.age[idx] = 0;
    this.lifetime[idx] = safeLife > 0 ? safeLife : 0;
    this.baseAlpha[idx] = safeAlpha;
    this.alpha[idx] = safeAlpha;
    this.colorR[idx] = clamp(finiteOr(input.r, tint[0]), 0, 1);
    this.colorG[idx] = clamp(finiteOr(input.g, tint[1]), 0, 1);
    this.colorB[idx] = clamp(finiteOr(input.b, tint[2]), 0, 1);

    this._writeCursor = (idx + 1) % this.capacity;
    if (!wasActive) {
      this._activeCount += 1;
    }
    this._dirty = true;
    return true;
  }

  /**
   * Advances decal decay in-place with zero heap allocations.
   * Persistent decals (`lifetime <= 0`) keep their full opacity.
   */
  stepDecay(dtSeconds: number): number {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0 || this._activeCount === 0) {
      return 0;
    }
    const dt = dtSeconds > 1 ? 1 : dtSeconds;
    let changed = 0;

    for (let i = 0; i < this.capacity; i += 1) {
      if (this.active[i] !== 1) continue;
      const life = this.lifetime[i];
      if (life <= 0) continue;

      const nextAge = this.age[i] + dt;
      this.age[i] = nextAge;
      if (nextAge >= life) {
        this.active[i] = 0;
        this.alpha[i] = 0;
        this._activeCount = Math.max(0, this._activeCount - 1);
        changed += 1;
        continue;
      }

      const progress = nextAge / life;
      // Hold full visibility through first 55% of life, then fade smoothly to 0
      const fade = progress <= 0.55 ? 1 : 1 - smoothstep01(0.55, 1.0, progress);
      const nextAlpha = this.baseAlpha[i] * fade;
      if (Math.abs(nextAlpha - this.alpha[i]) > 0.002) {
        this.alpha[i] = nextAlpha;
        changed += 1;
      }
    }

    if (changed > 0) {
      this._dirty = true;
    }
    return changed;
  }

  /** Clears all decal slots deterministically without reallocating backing buffers. */
  clear(): void {
    this.active.fill(0);
    this.kindCodes.fill(0);
    this.age.fill(0);
    this.lifetime.fill(0);
    this.baseAlpha.fill(0);
    this.alpha.fill(0);
    this._writeCursor = 0;
    this._activeCount = 0;
    this._dirty = true;
  }

  /** Copies a slot's state into a caller-supplied snapshot struct (zero allocation). */
  readSlotInto(index: number, out: SurfaceDecalSlotSnapshot): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= this.capacity) {
      return false;
    }
    const code = this.kindCodes[index];
    out.active = this.active[index] === 1;
    out.kind = DECAL_CODE_TO_KIND[code] ?? 'wear';
    out.kindCode = code;
    out.x = this.posX[index];
    out.y = this.posY[index];
    out.z = this.posZ[index];
    out.scaleX = this.scaleX[index];
    out.scaleZ = this.scaleZ[index];
    out.rotY = this.rotY[index];
    out.age = this.age[index];
    out.lifetime = this.lifetime[index];
    out.alpha = this.alpha[index];
    out.r = this.colorR[index];
    out.g = this.colorG[index];
    out.b = this.colorB[index];
    return true;
  }
}
