/**
 * @file stylizedNatureEngine.ts
 * @description Level 6 — Stylized Nature Leap pure engine for Takvin: Architect of Planets.
 *
 * Pure, deterministic, SSR/Vitest-safe engine with ZERO Three.js, DOM, window, or WebGL imports.
 * Every numeric input is guarded with `Number.isFinite` and outputs are safely clamped.
 *
 * Core capabilities:
 * 1. `displaceMountainConeVerticesInPlace`: Multi-octave ridge/FBM vertex displacement on cone
 *    mountains with strict base-ring locking (`y <= 0` or bottom ring) and warm Iranian-miniature
 *    elevation/slope vertex colors (warm lapis-slate slopes, ochre ridges, irregular snow cap).
 * 2. `generateAlphaCutFoliageTextureData`: Procedural RGBA stylized leaf cluster texture data
 *    (`cypress` / `broadleaf`) with dense opaque foliage core (`alpha > 128`) and crisp zero-alpha
 *    gaps for `alphaTest: 0.45`.
 * 3. `resolveWildflowerCountForQuality`: Adaptive wildflower instance budgets (`260 / 140 / 60 / 0`).
 * 4. `generateStylizedWildflowerPlacements`: Deterministic warm saffron/poppy/violet/turquoise
 *    wildflower scatter outside water, roads, rivers, settlements, and Lv.1 serenity halo.
 */

export type StylizedFoliageStyle = 'cypress' | 'broadleaf';
export type StylizedMountainMode = 'alpine' | 'volcano' | 'rock';

export interface MountainDisplacementOptions {
  readonly mode?: StylizedMountainMode;
}

export interface MountainDisplacementSummary {
  readonly vertexCount: number;
  readonly lockedBaseCount: number;
  readonly snowVertexCount: number;
}

export interface StylizedWildflowerPlacement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly scaleZ: number;
  readonly rotationY: number;
  readonly colorHex: string;
}

export interface StylizedWildflowerExclusionCircle {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface StylizedWildflowerScatterOptions {
  readonly seedKey?: string | number | null;
  readonly graphicsQuality?: string | null;
  readonly isAutoLite?: boolean;
  readonly thermalTier?: string | null;
  readonly isHellMode?: boolean;
  readonly isTownHallLv1?: boolean;
  readonly worldSize?: number;
  readonly waterLevel?: number;
  readonly snowLineY?: number;
  readonly playerVillageX?: number;
  readonly playerVillageZ?: number;
  readonly villageClearRadius?: number;
  readonly exclusionCircles?: ReadonlyArray<StylizedWildflowerExclusionCircle>;
  readonly getGroundY: (x: number, z: number) => number;
  readonly isOnRoad?: (x: number, z: number) => boolean;
  readonly isInRiver?: (x: number, z: number) => boolean;
}

export const STYLIZED_FOLIAGE_ALPHA_TEST = 0.45 as const;

export const STYLIZED_WILDFLOWER_BUDGETS = Object.freeze({
  high: 260,
  medium: 140,
  low: 60,
  hell: 0,
} as const);

/**
 * Warm Iranian-miniature wildflower palette: saffron gold, poppy red, Persian violet, turquoise.
 * Deliberately free of dead/gray tones.
 */
export const STYLIZED_WILDFLOWER_PALETTE: readonly string[] = Object.freeze([
  '#f4b942', // زعفرانی طلایی
  '#e04f3e', // شقایقی گرم
  '#8b5cf6', // بنفش ایرانی
  '#2dd4bf', // فیروزه‌ای روشن
  '#fb923c', // کهربایی نارنجی
  '#facc15', // زرین بهاری
]);

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value <= min) return min;
  if (value >= max) return max;
  return value;
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  if (!Number.isFinite(x)) return 0;
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function deterministicRand(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Pure deterministic 3D lattice value noise in [0, 1].
 */
function hash3(ix: number, iy: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + iz * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);

  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;

  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = lerp(n000, n100, ux);
  const nx10 = lerp(n010, n110, ux);
  const nx01 = lerp(n001, n101, ux);
  const nx11 = lerp(n011, n111, ux);

  const nxy0 = lerp(nx00, nx10, uy);
  const nxy1 = lerp(nx01, nx11, uy);

  return lerp(nxy0, nxy1, uz);
}

/**
 * 3-octave ridged FBM noise in [0, 1] creating crisp mountain spines and sculpted ridges.
 */
function ridgedFbm3D(x: number, y: number, z: number): number {
  let sum = 0;
  let amp = 0.54;
  let freq = 1.0;
  let weightSum = 0;

  for (let oct = 0; oct < 3; oct += 1) {
    const n = valueNoise3D(x * freq, y * freq, z * freq);
    const ridge = 1 - Math.abs(n * 2 - 1);
    const sharpened = ridge * ridge;
    sum += sharpened * amp;
    weightSum += amp;
    freq *= 2.07;
    amp *= 0.48;
  }

  return weightSum > 0 ? clamp01(sum / weightSum) : 0;
}

/**
 * Deterministically carves smooth geometric mountain cones into jagged ridge/FBM alpine peaks
 * and populates warm elevation/slope-driven RGB vertex colors (NO dead flat grays).
 *
 * Base locking contract:
 * - Vertices on or below the cone base (`y <= 0` when base starts at `0`, or the minimum bottom
 *   ring when geometry is vertically centered like Three.js `ConeGeometry`) keep their EXACT
 *   original coordinates so mountains never open gaps against terrain.
 * - Mutates `positions` and optional `colors` strictly in-place with zero per-vertex allocations.
 */
export function displaceMountainConeVerticesInPlace(
  positions: Float32Array | number[],
  colors: Float32Array | number[] | null | undefined,
  baseRadius: number,
  height: number,
  seed = 1,
  ridgeStrength = 0.28,
  options?: MountainDisplacementOptions,
): MountainDisplacementSummary {
  const vertexCount = positions ? Math.floor(positions.length / 3) : 0;
  if (vertexCount <= 0) {
    return { vertexCount: 0, lockedBaseCount: 0, snowVertexCount: 0 };
  }

  const safeRadius = Math.max(0.05, Math.abs(finiteOr(baseRadius, 1)));
  const safeHeight = Math.max(0.05, Math.abs(finiteOr(height, 1)));
  const safeSeed = finiteOr(seed, 1);
  const safeRidge = clamp(finiteOr(ridgeStrength, 0.28), 0, 0.85);
  const mode: StylizedMountainMode = options?.mode ?? 'alpine';

  const seedOffX = Math.sin(safeSeed * 1.73 + 0.4) * 31.7;
  const seedOffY = Math.cos(safeSeed * 2.11 + 1.1) * 19.3;
  const seedOffZ = Math.sin(safeSeed * 0.97 + 2.6) * 27.9;

  // Detect base Y so both [0, height] cones and centered [-height/2, +height/2] ConeGeometries lock cleanly.
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < vertexCount; i += 1) {
    const py = positions[i * 3 + 1];
    if (!Number.isFinite(py)) continue;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
    return { vertexCount, lockedBaseCount: 0, snowVertexCount: 0 };
  }

  const isCenteredCone = minY < -safeHeight * 0.01;
  const baseY = isCenteredCone ? minY : 0;
  const spanY = Math.max(0.001, maxY - baseY);
  const lockThreshold = isCenteredCone ? minY + spanY * 0.015 : 0;
  const hasColors = Boolean(colors && colors.length >= vertexCount * 3);

  let lockedBaseCount = 0;
  let snowVertexCount = 0;

  // Warm Iranian-miniature mountain palette (linear-friendly values avoiding dull gray)
  // Base warm terracotta/sandstone shadow -> mid lapis-slate rock -> sunlit ridge ochre -> warm ivory snow
  const invRad = 1 / safeRadius;
  const invH = 1 / safeHeight;

  for (let i = 0; i < vertexCount; i += 1) {
    const idx = i * 3;
    const ox = finiteOr(positions[idx], 0);
    const oy = finiteOr(positions[idx + 1], baseY);
    const oz = finiteOr(positions[idx + 2], 0);

    const hNorm = clamp01((oy - baseY) / spanY);
    const isBaseLocked = oy <= lockThreshold;

    const rHoriz = Math.hypot(ox, oz);
    const nx = rHoriz > 1e-5 ? ox / rHoriz : 0;
    const nz = rHoriz > 1e-5 ? oz / rHoriz : 0;

    // Sample multi-octave ridged noise in normalized cone space for consistent sculpting across scales
    const sx = ox * invRad * 1.45 + seedOffX;
    const sy = (oy - baseY) * invH * 2.15 + seedOffY;
    const sz = oz * invRad * 1.45 + seedOffZ;

    const ridge = ridgedFbm3D(sx, sy, sz);
    const detail = valueNoise3D(sx * 2.3 + 5.1, sy * 2.1 - 3.4, sz * 2.3 + 1.9);
    const angularSpine = 0.5 + 0.5 * Math.cos(Math.atan2(oz, ox) * 5 + safeSeed * 0.7 + hNorm * 1.4);

    if (isBaseLocked) {
      lockedBaseCount += 1;
      positions[idx] = ox;
      positions[idx + 1] = oy;
      positions[idx + 2] = oz;
    } else {
      // Smooth envelope: zero at base, peak sculpture on mid-slopes, controlled crag near apex
      const envelope = smoothstep01(0.0, 0.24, hNorm) * (1 - 0.58 * smoothstep01(0.76, 1.0, hNorm));
      const radialDispFactor = ((ridge - 0.36) * 0.82 + (angularSpine - 0.5) * 0.44 + (detail - 0.5) * 0.28)
        * safeRidge * envelope;
      const newRadius = Math.max(0.02 * safeRadius, rHoriz * (1 + radialDispFactor));

      const yLift = (ridge - 0.42) * safeHeight * safeRidge * 0.28 * envelope;
      const newX = rHoriz > 1e-5 ? nx * newRadius : ox;
      const newZ = rHoriz > 1e-5 ? nz * newRadius : oz;
      const newY = Math.max(baseY + 0.001, oy + yLift);

      positions[idx] = Number.isFinite(newX) ? newX : ox;
      positions[idx + 1] = Number.isFinite(newY) ? newY : oy;
      positions[idx + 2] = Number.isFinite(newZ) ? newZ : oz;
    }

    if (hasColors && colors) {
      // Approximate local slope factor using ridge sharpness + height (steep ridges expose rock)
      const rockRidgeBias = clamp01(ridge * 0.68 + detail * 0.32);

      if (mode === 'volcano') {
        // Warm obsidian-basalt slope blended with amber-ember crest veins
        const baseR = 0.21;
        const baseG = 0.14;
        const baseB = 0.17;
        const rimR = 0.46;
        const rimG = 0.24;
        const rimB = 0.18;
        const lavaR = 0.94;
        const lavaG = 0.42;
        const lavaB = 0.14;
        const midMix = smoothstep01(0.2, 0.72, hNorm * 0.8 + rockRidgeBias * 0.25);
        const capMask = smoothstep01(0.68, 0.94, hNorm + (detail - 0.5) * 0.18);
        if (capMask > 0.5) snowVertexCount += 1;
        colors[idx] = clamp01(lerp(lerp(baseR, rimR, midMix), lavaR, capMask));
        colors[idx + 1] = clamp01(lerp(lerp(baseG, rimG, midMix), lavaG, capMask));
        colors[idx + 2] = clamp01(lerp(lerp(baseB, rimB, midMix), lavaB, capMask));
      } else if (mode === 'rock') {
        // Warm ochre-sandstone & lapis-slate boulders (no dead gray)
        const lowR = 0.38;
        const lowG = 0.31;
        const lowB = 0.28;
        const hiR = 0.64;
        const hiG = 0.55;
        const hiB = 0.47;
        const tint = clamp01(hNorm * 0.58 + rockRidgeBias * 0.42);
        colors[idx] = clamp01(lerp(lowR, hiR, tint));
        colors[idx + 1] = clamp01(lerp(lowG, hiG, tint));
        colors[idx + 2] = clamp01(lerp(lowB, hiB, tint));
      } else {
        // Alpine Iranian-miniature palette:
        // Warm sandstone-umber base -> lapis-slate stone body -> sunlit warm ochre ridges -> irregular ivory snow cap
        const footR = 0.34;
        const footG = 0.29;
        const footB = 0.27;
        const slateR = 0.23;
        const slateG = 0.31;
        const slateB = 0.44;
        const ochreR = 0.54;
        const ochreG = 0.46;
        const ochreB = 0.42;
        const snowR = 0.98;
        const snowG = 0.96;
        const snowB = 0.92;
        const skyShadeR = 0.80;
        const skyShadeG = 0.89;
        const skyShadeB = 0.95;

        const baseToSlate = smoothstep01(0.0, 0.32, hNorm);
        let cr = lerp(footR, slateR, baseToSlate);
        let cg = lerp(footG, slateG, baseToSlate);
        let cb = lerp(footB, slateB, baseToSlate);

        const ridgeHighlight = smoothstep01(0.45, 0.86, ridge) * (0.4 + 0.6 * hNorm);
        cr = lerp(cr, ochreR, ridgeHighlight * 0.52);
        cg = lerp(cg, ochreG, ridgeHighlight * 0.52);
        cb = lerp(cb, ochreB, ridgeHighlight * 0.45);

        // Irregular organic snowline: gullies hold snow lower, steep sharp ridges shed snow higher
        const snowCutoff = 0.58 + (ridge - 0.48) * 0.26 - (detail - 0.5) * 0.14;
        const snowMask = smoothstep01(snowCutoff - 0.08, snowCutoff + 0.11, hNorm);
        if (snowMask > 0.5) {
          snowVertexCount += 1;
        }
        const snowShadeMix = clamp01(detail * 0.65 + (1 - ridge) * 0.35);
        const sr = lerp(skyShadeR, snowR, snowShadeMix);
        const sg = lerp(skyShadeG, snowG, snowShadeMix);
        const sb = lerp(skyShadeB, snowB, snowShadeMix);

        colors[idx] = clamp01(lerp(cr, sr, snowMask));
        colors[idx + 1] = clamp01(lerp(cg, sg, snowMask));
        colors[idx + 2] = clamp01(lerp(cb, sb, snowMask));
      }
    }
  }

  return { vertexCount, lockedBaseCount, snowVertexCount };
}

/**
 * Generates a deterministic RGBA `Uint8Array` stylized alpha-cut foliage cluster texture.
 * - `cypress`: slender upward-pointing overlapping Persian cypress/pine leaf sprigs.
 * - `broadleaf`: lush warm layered cluster of rounded pointed leaves.
 *
 * Guarantees:
 * - Dense opaque center (`alpha > 128`, reaching `255`) so trees never look hollow or sparse.
 * - Clean transparent outer gaps (`alpha === 0`) so silhouettes read feathery with `alphaTest: 0.45`.
 */
export function generateAlphaCutFoliageTextureData(
  size = 128,
  style: StylizedFoliageStyle = 'cypress',
): Uint8Array {
  const safeSize =
    typeof size === 'number' && Number.isFinite(size)
      ? Math.min(512, Math.max(16, Math.round(size)))
      : 128;
  const safeStyle: StylizedFoliageStyle = style === 'broadleaf' ? 'broadleaf' : 'cypress';
  const data = new Uint8Array(safeSize * safeSize * 4);
  const invSpan = safeSize > 1 ? 1 / (safeSize - 1) : 1;

  // Precomputed leaf lobes (deterministic, zero allocation per pixel)
  const leafCount = safeStyle === 'cypress' ? 15 : 13;
  const cxArr = new Float32Array(leafCount);
  const cyArr = new Float32Array(leafCount);
  const rxArr = new Float32Array(leafCount);
  const ryArr = new Float32Array(leafCount);
  const cosArr = new Float32Array(leafCount);
  const sinArr = new Float32Array(leafCount);

  for (let l = 0; l < leafCount; l += 1) {
    const t = l / Math.max(1, leafCount - 1);
    if (safeStyle === 'cypress') {
      const ang = l * 2.39996 + 0.35; // golden angle phyllotaxis
      const dist = 0.08 + Math.sqrt(t) * 0.46;
      const swayX = Math.cos(ang) * dist * 0.72;
      const swayY = Math.sin(ang) * dist * 0.88 - 0.02;
      cxArr[l] = swayX;
      cyArr[l] = swayY;
      rxArr[l] = 0.14 + (1 - t) * 0.11;
      ryArr[l] = 0.28 + (1 - t) * 0.12;
      const tilt = swayX * 0.55 + (deterministicRand(l * 7.3 + 2.1) - 0.5) * 0.35;
      cosArr[l] = Math.cos(tilt);
      sinArr[l] = Math.sin(tilt);
    } else {
      const ang = l * 2.39996 + 0.18;
      const dist = l === 0 ? 0 : 0.14 + Math.sqrt(t) * 0.44;
      cxArr[l] = Math.cos(ang) * dist * 0.88;
      cyArr[l] = Math.sin(ang) * dist * 0.88;
      rxArr[l] = 0.22 + (1 - t) * 0.1;
      ryArr[l] = 0.27 + (1 - t) * 0.11;
      const tilt = ang + 0.45;
      cosArr[l] = Math.cos(tilt);
      sinArr[l] = Math.sin(tilt);
    }
  }

  for (let py = 0; py < safeSize; py += 1) {
    const ny = py * invSpan * 2 - 1;
    for (let px = 0; px < safeSize; px += 1) {
      const nx = px * invSpan * 2 - 1;
      const rCenter = Math.hypot(nx, ny);

      let maxLeafCoverage = 0;
      let leafShadeAcc = 0;

      // Dense inner botanical core ensures lush solid silhouette inside UV [0.22..0.78]
      const coreR = safeStyle === 'cypress' ? Math.hypot(nx * 1.18, ny * 0.96) : rCenter;
      const coreMask = 1 - smoothstep01(0.42, 0.58, coreR);
      if (coreMask > maxLeafCoverage) {
        maxLeafCoverage = coreMask;
        leafShadeAcc = 0.82;
      }

      // Check overlapping stylized pointed leaf droplets around the core
      for (let l = 0; l < leafCount; l += 1) {
        const dx = nx - cxArr[l];
        const dy = ny - cyArr[l];
        const rx = dx * cosArr[l] - dy * sinArr[l];
        const ry = dx * sinArr[l] + dy * cosArr[l];
        // Slight teardrop pinch toward tip
        const tipTaper = clamp(1 - ry * 0.65, 0.55, 1.35);
        const ex = (rx * tipTaper) / rxArr[l];
        const ey = ry / ryArr[l];
        const d = Math.hypot(ex, ey);
        if (d < 1.08) {
          const cov = 1 - smoothstep01(0.72, 1.02, d);
          if (cov > maxLeafCoverage) {
            maxLeafCoverage = cov;
            // Warm sunlit lift along upper leaf tips
            leafShadeAcc = clamp01(0.78 + (-ry * 0.35 + 0.14));
          }
        }
      }

      // Hard outer border fade guarantees clean zero-alpha edges around the full tile
      const edgeSafe = 1 - smoothstep01(0.84, 0.96, Math.max(Math.abs(nx), Math.abs(ny)));
      const serration = valueNoise3D(nx * 7.5 + 3.1, ny * 7.5 - 1.7, safeStyle === 'cypress' ? 2.0 : 5.0);
      const rawAlpha = maxLeafCoverage * edgeSafe * (0.9 + serration * 0.18);

      // Clean alpha-cut shaping: crisp 0 in open gaps, solidly >128 on foliage body
      let outAlpha = 0;
      if (rawAlpha > 0.42) {
        outAlpha = Math.round(clamp(lerp(156, 255, smoothstep01(0.42, 0.84, rawAlpha)), 150, 255));
      } else if (rawAlpha > 0.32) {
        outAlpha = Math.round(lerp(0, 120, (rawAlpha - 0.32) / 0.1));
      }

      const idx = (py * safeSize + px) * 4;
      if (outAlpha === 0) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      } else {
        // Warm sunlit sage/emerald ivory tint so multiplying by instance/vertex color stays vivid
        const lit = 0.78 + leafShadeAcc * 0.22;
        data[idx] = Math.round(clamp(228 * lit, 0, 255));
        data[idx + 1] = Math.round(clamp(248 * lit, 0, 255));
        data[idx + 2] = Math.round(clamp(214 * lit, 0, 255));
        data[idx + 3] = outAlpha;
      }
    }
  }

  return data;
}

/**
 * Resolves procedural alpha-cut foliage texture resolution:
 * - `256` on `high` quality (non-Auto-Lite)
 * - `128` on `medium`, `low`, or Auto-Lite
 */
export function resolveFoliageTextureSize(
  quality?: string | null,
  isAutoLite = false,
): 128 | 256 {
  if (isAutoLite || quality === 'low' || quality === 'medium') {
    return 128;
  }
  return 256;
}

/**
 * Adaptive wildflower instance budget for Level 6:
 * - `isHellMode === true`: `0`
 * - `low` / `isAutoLite` / `thermalTier === 'hot'`: `60`
 * - `medium` / (`high` under `warm` thermal preset): `140`
 * - `high` (cool / default): `260`
 */
export function resolveWildflowerCountForQuality(
  quality?: string | null,
  isAutoLite = false,
  thermalTier?: string | null,
  isHellMode = false,
): number {
  if (isHellMode === true) {
    return STYLIZED_WILDFLOWER_BUDGETS.hell;
  }
  if (isAutoLite === true || quality === 'low' || thermalTier === 'hot') {
    return STYLIZED_WILDFLOWER_BUDGETS.low;
  }
  if (quality === 'medium' || thermalTier === 'warm') {
    return STYLIZED_WILDFLOWER_BUDGETS.medium;
  }
  return STYLIZED_WILDFLOWER_BUDGETS.high;
}

/**
 * Deterministically scatters warm saffron, poppy, violet, and turquoise wildflowers
 * around the plains surrounding the player village, strictly outside water, roads, rivers,
 * exclusion circles, snow line, and the Lv.1 serenity halo.
 */
export function generateStylizedWildflowerPlacements(
  options: StylizedWildflowerScatterOptions,
): StylizedWildflowerPlacement[] {
  const count = resolveWildflowerCountForQuality(
    options.graphicsQuality,
    options.isAutoLite,
    options.thermalTier,
    options.isHellMode,
  );
  if (count <= 0 || typeof options.getGroundY !== 'function') {
    return [];
  }

  const worldSize = clamp(finiteOr(options.worldSize, 2400), 200, 6000);
  const waterLevel = clamp(finiteOr(options.waterLevel, -8.5), -200, 200);
  const snowLineY = clamp(finiteOr(options.snowLineY, 56), waterLevel + 8, 400);
  const villageX = clamp(finiteOr(options.playerVillageX, 0), -worldSize, worldSize);
  const villageZ = clamp(finiteOr(options.playerVillageZ, 260), -worldSize, worldSize);
  const baseClear = clamp(finiteOr(options.villageClearRadius, 220), 60, 600);
  const clearRadius = options.isTownHallLv1 ? Math.max(baseClear, 310) : baseClear;
  const minGroundY = waterLevel + 1.9;
  const maxGroundY = snowLineY - 9.0;

  const seedBase =
    typeof options.seedKey === 'number' && Number.isFinite(options.seedKey)
      ? Math.abs(Math.floor(options.seedKey)) + 71
      : hashString(String(options.seedKey ?? 'takvin-wildflowers-l6'));

  const exclusions = options.exclusionCircles ?? [];
  const results: StylizedWildflowerPlacement[] = [];
  const innerRing = clearRadius + 16;
  const outerRing = clearRadius + 320;
  const maxAttempts = count * 10;

  for (let i = 0; i < maxAttempts && results.length < count; i += 1) {
    const rSeed = seedBase + i * 29;
    const angle = deterministicRand(rSeed + 1) * Math.PI * 2;
    const radialT = deterministicRand(rSeed + 3);
    const radius = innerRing + (outerRing - innerRing) * Math.sqrt(radialT);
    const x = villageX + Math.cos(angle) * radius;
    const z = villageZ + Math.sin(angle) * radius;

    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    if (Math.hypot(x - villageX, z - villageZ) < clearRadius) continue;

    let blocked = false;
    for (let e = 0; e < exclusions.length; e += 1) {
      const ex = exclusions[e];
      if (!ex || !Number.isFinite(ex.x) || !Number.isFinite(ex.z) || !Number.isFinite(ex.radius)) {
        continue;
      }
      if (Math.hypot(x - ex.x, z - ex.z) < ex.radius) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    if (options.isOnRoad && options.isOnRoad(x, z)) continue;
    if (options.isInRiver && options.isInRiver(x, z)) continue;

    const gy = options.getGroundY(x, z);
    if (!Number.isFinite(gy) || gy < minGroundY || gy > maxGroundY) continue;

    const sBase = 1.65 + deterministicRand(rSeed + 7) * 1.45;
    results.push({
      x,
      y: gy - 0.05,
      z,
      scaleX: sBase,
      scaleY: sBase * (0.9 + deterministicRand(rSeed + 11) * 0.45),
      scaleZ: sBase,
      rotationY: deterministicRand(rSeed + 13) * Math.PI * 2,
      colorHex: STYLIZED_WILDFLOWER_PALETTE[results.length % STYLIZED_WILDFLOWER_PALETTE.length],
    });
  }

  return results;
}
