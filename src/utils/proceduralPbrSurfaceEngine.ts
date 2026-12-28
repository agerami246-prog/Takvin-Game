/**
 * @file proceduralPbrSurfaceEngine.ts
 * @description Pure, deterministic, SSR/Vitest-safe Procedural PBR Surface generator.
 *
 * Generates seamless tileable RGBA Uint8Array maps (Albedo Variation, Tangent-Space Normal,
 * and physically-ranged Roughness) for 8 Takvin architectural & terrain material profiles
 * with ZERO external network downloads, ZERO Three.js, and ZERO DOM/WebGL dependencies.
 */

export type ProceduralPbrMaterialKind =
  | 'terrain_earth_grass'
  | 'terrain_sand_desert'
  | 'terrain_rock_cliff'
  | 'road_cobblestone'
  | 'building_adobe_stone'
  | 'building_wood_roof'
  | 'dome_turquoise_tile'
  | 'metal_bronze_armor';

export type ProceduralPbrQualityTier = 'low' | 'medium' | 'high';

export type ProceduralPbrTextureSize = 128 | 256 | 512;

export interface ProceduralPbrMaterialProfile {
  readonly kind: ProceduralPbrMaterialKind;
  readonly seed: number;
  readonly roughnessMin: number;
  readonly roughnessMax: number;
  readonly normalStrength: number;
  readonly albedoMin: number;
  readonly albedoMax: number;
  readonly envMapIntensity: number;
  readonly defaultRepeat: readonly [number, number];
}

export interface ProceduralPbrBufferStats {
  readonly meanRoughness: number;
  readonly minRoughness: number;
  readonly maxRoughness: number;
  readonly meanAlbedo: number;
  readonly meanNormalZ: number;
}

export interface ProceduralPbrBufferSet {
  readonly kind: ProceduralPbrMaterialKind;
  readonly size: ProceduralPbrTextureSize;
  readonly seed: number;
  readonly albedo: Uint8Array;
  readonly normal: Uint8Array;
  readonly roughness: Uint8Array;
  readonly stats: ProceduralPbrBufferStats;
}

export interface GenerateProceduralPbrOptions {
  readonly seedOverride?: number;
  readonly normalStrengthOverride?: number;
  readonly isAutoLite?: boolean;
}

export const PROCEDURAL_PBR_MATERIAL_KINDS: readonly ProceduralPbrMaterialKind[] = Object.freeze([
  'terrain_earth_grass',
  'terrain_sand_desert',
  'terrain_rock_cliff',
  'road_cobblestone',
  'building_adobe_stone',
  'building_wood_roof',
  'dome_turquoise_tile',
  'metal_bronze_armor',
]);

export const PROCEDURAL_PBR_PROFILES: Readonly<
  Record<ProceduralPbrMaterialKind, ProceduralPbrMaterialProfile>
> = Object.freeze({
  terrain_earth_grass: Object.freeze({
    kind: 'terrain_earth_grass',
    seed: 10139,
    roughnessMin: 0.78,
    roughnessMax: 0.94,
    normalStrength: 2.15,
    albedoMin: 0.76,
    albedoMax: 1.0,
    envMapIntensity: 0.48,
    defaultRepeat: Object.freeze([76, 76] as const),
  }),
  terrain_sand_desert: Object.freeze({
    kind: 'terrain_sand_desert',
    seed: 20249,
    roughnessMin: 0.8,
    roughnessMax: 0.95,
    normalStrength: 1.9,
    albedoMin: 0.78,
    albedoMax: 1.0,
    envMapIntensity: 0.46,
    defaultRepeat: Object.freeze([68, 68] as const),
  }),
  terrain_rock_cliff: Object.freeze({
    kind: 'terrain_rock_cliff',
    seed: 30341,
    roughnessMin: 0.65,
    roughnessMax: 0.9,
    normalStrength: 2.85,
    albedoMin: 0.72,
    albedoMax: 1.0,
    envMapIntensity: 0.62,
    defaultRepeat: Object.freeze([14, 14] as const),
  }),
  road_cobblestone: Object.freeze({
    kind: 'road_cobblestone',
    seed: 40459,
    roughnessMin: 0.68,
    roughnessMax: 0.88,
    normalStrength: 1.95,
    albedoMin: 0.8,
    albedoMax: 1.0,
    envMapIntensity: 0.52,
    defaultRepeat: Object.freeze([2, 2] as const),
  }),
  building_adobe_stone: Object.freeze({
    kind: 'building_adobe_stone',
    seed: 50581,
    roughnessMin: 0.8,
    roughnessMax: 0.95,
    normalStrength: 1.65,
    albedoMin: 0.86,
    albedoMax: 1.0,
    envMapIntensity: 0.46,
    defaultRepeat: Object.freeze([2, 2] as const),
  }),
  building_wood_roof: Object.freeze({
    kind: 'building_wood_roof',
    seed: 60679,
    roughnessMin: 0.72,
    roughnessMax: 0.88,
    normalStrength: 1.75,
    albedoMin: 0.84,
    albedoMax: 1.0,
    envMapIntensity: 0.5,
    defaultRepeat: Object.freeze([2, 2] as const),
  }),
  dome_turquoise_tile: Object.freeze({
    kind: 'dome_turquoise_tile',
    seed: 70793,
    roughnessMin: 0.18,
    roughnessMax: 0.34,
    normalStrength: 1.85,
    albedoMin: 0.84,
    albedoMax: 1.0,
    envMapIntensity: 1.25,
    defaultRepeat: Object.freeze([4, 3] as const),
  }),
  metal_bronze_armor: Object.freeze({
    kind: 'metal_bronze_armor',
    seed: 80897,
    roughnessMin: 0.22,
    roughnessMax: 0.4,
    normalStrength: 1.25,
    albedoMin: 0.88,
    albedoMax: 1.0,
    envMapIntensity: 1.35,
    defaultRepeat: Object.freeze([2, 2] as const),
  }),
});

export function isProceduralPbrMaterialKind(
  value: unknown,
): value is ProceduralPbrMaterialKind {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(PROCEDURAL_PBR_PROFILES, value)
  );
}

export function sanitizeFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function clampRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value <= min) return min;
  if (value >= max) return max;
  return value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (!Number.isFinite(x)) return 0;
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function fadeCurve(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function wrapInt(value: number, period: number): number {
  const safePeriod = period > 0 ? period : 1;
  const m = value % safePeriod;
  return m < 0 ? m + safePeriod : m;
}

/**
 * Resolves texture resolution strictly aligned with Takvin graphics tiers.
 * low / Auto-Lite -> 128, medium -> 256, high -> 512.
 */
export function resolveProceduralPbrTextureSize(
  tier?: ProceduralPbrQualityTier | null,
  isAutoLite = false,
): ProceduralPbrTextureSize {
  if (isAutoLite || tier === 'low') return 128;
  if (tier === 'medium') return 256;
  return 512;
}

/**
 * Low / Auto-Lite tiers skip normalMap binding to reduce mobile fragment ALU & bandwidth.
 */
export function resolveProceduralPbrNormalEnabled(
  tier?: ProceduralPbrQualityTier | null,
  isAutoLite = false,
): boolean {
  if (isAutoLite || tier === 'low') return false;
  return true;
}

/**
 * Pure, NaN-safe terrain slope weight for rock splatting.
 * Flat ground (normalY >= 0.78) -> 0.
 * Transition passes cleanly through normalY < 0.72.
 * Steep cliff wall (normalY <= 0.56) -> 1.
 */
export function computeTerrainSlopeRockWeight(normalY: number): number {
  if (!Number.isFinite(normalY)) return 0;
  const absNy = clamp01(Math.abs(normalY));
  return clamp01(1 - smoothstep(0.56, 0.78, absNy));
}

/**
 * Pure integer hash mapping periodic 2D lattice coordinates + seed to [0, 1].
 */
function hashPeriodic2D(ix: number, iy: number, periodX: number, periodY: number, seed: number): number {
  const wx = wrapInt(ix, periodX) | 0;
  const wy = wrapInt(iy, periodY) | 0;
  let h = (wx * 374761393 + wy * 668265263 + (seed | 0) * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

/**
 * Seamless tileable 2D value noise over normalized UV coordinates [0, 1).
 * Guaranteed zero seam discontinuity across u=0/1 and v=0/1 boundaries.
 */
export function sampleTileableValueNoise(
  u: number,
  v: number,
  periodX: number,
  periodY: number,
  seed: number,
): number {
  const px = Math.max(1, Math.round(sanitizeFiniteNumber(periodX, 4)));
  const py = Math.max(1, Math.round(sanitizeFiniteNumber(periodY, 4)));
  const safeU = ((sanitizeFiniteNumber(u, 0) % 1) + 1) % 1;
  const safeV = ((sanitizeFiniteNumber(v, 0) % 1) + 1) % 1;

  const gx = safeU * px;
  const gy = safeV * py;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = fadeCurve(gx - x0);
  const fy = fadeCurve(gy - y0);

  const v00 = hashPeriodic2D(x0, y0, px, py, seed);
  const v10 = hashPeriodic2D(x0 + 1, y0, px, py, seed);
  const v01 = hashPeriodic2D(x0, y0 + 1, px, py, seed);
  const v11 = hashPeriodic2D(x0 + 1, y0 + 1, px, py, seed);

  const top = lerp(v00, v10, fx);
  const bottom = lerp(v01, v11, fx);
  return lerp(top, bottom, fy);
}

/**
 * Seamless tileable Fractal Brownian Motion (FBM) noise in [0, 1].
 */
export function sampleTileableFbm(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number,
): number {
  const safePeriod = Math.max(1, Math.round(sanitizeFiniteNumber(basePeriod, 4)));
  const safeOctaves = Math.max(1, Math.min(6, Math.round(sanitizeFiniteNumber(octaves, 4))));
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = safePeriod;

  for (let o = 0; o < safeOctaves; o += 1) {
    sum += sampleTileableValueNoise(u, v, period, period, seed + o * 1031) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }

  return norm > 0 ? clamp01(sum / norm) : 0.5;
}

/**
 * Seamless anisotropic tileable FBM (different horizontal/vertical periods for wood grain or rock strata).
 */
function sampleAnisoFbm(
  u: number,
  v: number,
  periodX: number,
  periodY: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = Math.max(1, Math.round(periodX));
  let py = Math.max(1, Math.round(periodY));

  for (let o = 0; o < octaves; o += 1) {
    sum += sampleTileableValueNoise(u, v, px, py, seed + o * 1747) * amp;
    norm += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }

  return norm > 0 ? clamp01(sum / norm) : 0.5;
}

/**
 * Evaluates a seamless tileable cellular/ridged heightfield in [0, 1] and crevice mask in [0, 1].
 */
function sampleMaterialFields(
  kind: ProceduralPbrMaterialKind,
  u: number,
  v: number,
  seed: number,
): { height: number; crevice: number; roughnessT: number } {
  switch (kind) {
    case 'terrain_earth_grass': {
      const macro = sampleTileableFbm(u, v, 4, 4, seed);
      const blades = sampleTileableValueNoise(u, v, 32, 32, seed + 401);
      const turf = sampleTileableValueNoise(u, v, 16, 16, seed + 809);
      const height = clamp01(macro * 0.58 + turf * 0.25 + blades * 0.17);
      const crevice = clamp01(1 - height);
      const roughnessT = clamp01(0.25 + (1 - blades) * 0.45 + macro * 0.3);
      return { height, crevice, roughnessT };
    }
    case 'terrain_sand_desert': {
      const drift = sampleTileableFbm(u, v, 4, 3, seed);
      const ripplePhase = (v * 8 + Math.sin(u * Math.PI * 2 * 2) * 0.35 + (drift - 0.5) * 1.1) * Math.PI * 2;
      const ripple = 0.5 + 0.5 * Math.sin(ripplePhase);
      const grain = sampleTileableValueNoise(u, v, 32, 32, seed + 613);
      const height = clamp01(ripple * 0.56 + drift * 0.28 + grain * 0.16);
      const crevice = clamp01(1 - ripple) * 0.55;
      const roughnessT = clamp01(0.35 + (1 - ripple) * 0.35 + grain * 0.3);
      return { height, crevice, roughnessT };
    }
    case 'terrain_rock_cliff': {
      const fbm = sampleTileableFbm(u, v, 4, 4, seed);
      const ridge1 = 1 - Math.abs(sampleTileableFbm(u, v, 6, 4, seed + 307) * 2 - 1);
      const strataPhase = (v * 6 + (fbm - 0.5) * 0.85) * Math.PI * 2;
      const strata = 0.5 + 0.5 * Math.sin(strataPhase);
      const crackRaw = 1 - Math.abs(sampleTileableValueNoise(u, v, 8, 8, seed + 911) * 2 - 1);
      const crack = smoothstep(0.76, 0.96, crackRaw);
      const height = clamp01(strata * 0.34 + ridge1 * 0.42 + fbm * 0.24 - crack * 0.38);
      const crevice = clamp01(crack * 0.85 + (1 - ridge1) * 0.3);
      // Exposed fracture edges are slightly crisper/lower roughness while dusty faces stay matte
      const roughnessT = clamp01(0.68 - ridge1 * 0.32 + crack * 0.38 + (fbm - 0.5) * 0.24);
      return { height, crevice, roughnessT };
    }
    case 'road_cobblestone': {
      const rows = 4;
      const cols = 4;
      const fy = v * rows;
      const rowIdx = Math.floor(fy);
      const rowFrac = fy - rowIdx;
      const rowShift = (rowIdx % 2) * 0.5;
      const fx = (u * cols + rowShift) % cols;
      const colIdx = Math.floor(fx);
      const colFrac = fx - colIdx;

      const jitter = (hashPeriodic2D(colIdx, rowIdx, cols, rows, seed + 55) - 0.5) * 0.14;
      const dx = Math.abs(colFrac - 0.5) * 2;
      const dy = Math.abs(rowFrac - 0.5) * 2;
      // Rounded paver distance
      const cornerDist = Math.hypot(Math.max(0, dx - 0.62), Math.max(0, dy - 0.62));
      const edgeMask = Math.max(
        smoothstep(0.82, 0.96, dx),
        smoothstep(0.82, 0.96, dy),
        smoothstep(0.18, 0.34, cornerDist),
      );
      const stoneFactor = 1 - edgeMask;
      const grit = sampleTileableFbm(u, v, 8, 3, seed + 223);
      const stoneTone = clamp01(0.55 + jitter + (grit - 0.5) * 0.28);
      const height = clamp01(stoneFactor * (0.68 + grit * 0.26) + edgeMask * 0.12);
      const crevice = clamp01(edgeMask * 0.92 + (1 - stoneTone) * 0.12);
      // Mortar seams are rougher than worn paver tops
      const roughnessT = clamp01(edgeMask * 0.95 + stoneFactor * (0.28 + grit * 0.4));
      return { height, crevice, roughnessT };
    }
    case 'building_adobe_stone': {
      const courses = 6;
      const cols = 3;
      const fy = v * courses;
      const rowIdx = Math.floor(fy);
      const rowFrac = fy - rowIdx;
      const fx = (u * cols + (rowIdx % 2) * 0.5) % cols;
      const colIdx = Math.floor(fx);
      const colFrac = fx - colIdx;

      const brickMortarX = smoothstep(0.42, 0.49, Math.abs(colFrac - 0.5));
      const brickMortarY = smoothstep(0.39, 0.48, Math.abs(rowFrac - 0.5));
      const mortar = Math.max(brickMortarX, brickMortarY);
      const plaster = sampleTileableFbm(u, v, 6, 4, seed + 419);
      const trowel = sampleAnisoFbm(u, v, 12, 4, 2, seed + 733);
      const blockVar = (hashPeriodic2D(colIdx, rowIdx, cols, courses, seed + 97) - 0.5) * 0.16;
      const height = clamp01((1 - mortar) * (0.64 + plaster * 0.22 + trowel * 0.14 + blockVar * 0.3) + mortar * 0.18);
      const crevice = clamp01(mortar * 0.72 + (1 - plaster) * 0.18);
      const roughnessT = clamp01(0.45 + mortar * 0.48 + (1 - trowel) * 0.22);
      return { height, crevice, roughnessT };
    }
    case 'building_wood_roof': {
      const planks = 6;
      const fy = v * planks;
      const rowIdx = Math.floor(fy);
      const rowFrac = fy - rowIdx;
      const seam = smoothstep(0.41, 0.49, Math.abs(rowFrac - 0.5));
      const warp = sampleTileableValueNoise(u, v, 4, 6, seed + 331) * 0.08;
      const grain = sampleAnisoFbm(u, v + warp, 4, 24, 3, seed + 619);
      const plankShift = (hashPeriodic2D(0, rowIdx, 1, planks, seed + 19) - 0.5) * 0.15;
      const height = clamp01((1 - seam) * (0.58 + grain * 0.34 + plankShift * 0.25) + seam * 0.12);
      const crevice = clamp01(seam * 0.8 + (1 - grain) * 0.24);
      const roughnessT = clamp01(0.28 + seam * 0.62 + (1 - grain) * 0.34);
      return { height, crevice, roughnessT };
    }
    case 'dome_turquoise_tile': {
      // Glazed Persian geometric tile courses with thin recessed grout seams
      const tilesU = 8;
      const tilesV = 8;
      const fx = u * tilesU;
      const fy = v * tilesV;
      const tx = Math.floor(fx);
      const ty = Math.floor(fy);
      const fu = fx - tx;
      const fv = fy - ty;

      // Subtle diamond/chevron glaze bevel inspired by Soltaniyeh & Isfahan tilework
      const groutU = smoothstep(0.43, 0.495, Math.abs(fu - 0.5));
      const groutV = smoothstep(0.43, 0.495, Math.abs(fv - 0.5));
      const grout = Math.max(groutU, groutV);

      const tileCrown = clamp01(1 - Math.hypot(fu - 0.5, fv - 0.5) * 1.15);
      const glazeWave = sampleTileableValueNoise(u, v, 16, 16, seed + 199);
      const tileVar = hashPeriodic2D(tx, ty, tilesU, tilesV, seed + 71) * 0.14;
      const diamondAccent = Math.abs(fu - 0.5) + Math.abs(fv - 0.5);
      const motif = 1 - smoothstep(0.28, 0.36, Math.abs(diamondAccent - 0.35));

      const height = clamp01(
        (1 - grout) * (0.72 + tileCrown * 0.14 + glazeWave * 0.08 + motif * 0.06) + grout * 0.15,
      );
      const crevice = clamp01(grout * 0.88 + tileVar * 0.35);
      // Glazed tile centers stay ultra-glossy (low roughnessT); grout lines are rougher
      const roughnessT = clamp01((1 - grout) * (0.08 + glazeWave * 0.24) + grout * 0.95);
      return { height, crevice, roughnessT };
    }
    case 'metal_bronze_armor': {
      // Fine anisotropic brushed metal + subtle hammered patina dimples
      const brush = sampleAnisoFbm(u, v, 6, 36, 3, seed + 443);
      const hammer = sampleTileableValueNoise(u, v, 10, 10, seed + 887);
      const patina = sampleTileableFbm(u, v, 4, 3, seed + 1277);
      const height = clamp01(0.5 + (brush - 0.5) * 0.32 + (hammer - 0.5) * 0.42 + (patina - 0.5) * 0.18);
      const crevice = clamp01((1 - patina) * 0.42 + (1 - brush) * 0.22);
      const roughnessT = clamp01(0.18 + patina * 0.48 + (1 - brush) * 0.28);
      return { height, crevice, roughnessT };
    }
  }
}

function toByte(value01: number): number {
  const c = clamp01(value01);
  return Math.max(0, Math.min(255, Math.round(c * 255)));
}

/**
 * Generates deterministic, seamless tileable RGBA Uint8Array maps (Albedo Variation,
 * Tangent-Space Normal, and Roughness) for a given material profile and quality tier or size.
 */
export function generateProceduralPbrBuffers(
  kind: ProceduralPbrMaterialKind,
  qualityOrSize: ProceduralPbrQualityTier | ProceduralPbrTextureSize,
  options?: GenerateProceduralPbrOptions,
): ProceduralPbrBufferSet {
  const profile = PROCEDURAL_PBR_PROFILES[kind] ?? PROCEDURAL_PBR_PROFILES.building_adobe_stone;
  const size: ProceduralPbrTextureSize =
    qualityOrSize === 128 || qualityOrSize === 256 || qualityOrSize === 512
      ? qualityOrSize
      : resolveProceduralPbrTextureSize(qualityOrSize, options?.isAutoLite === true);

  const seed = Math.round(sanitizeFiniteNumber(options?.seedOverride, profile.seed));
  const normalStrength = clampRange(
    sanitizeFiniteNumber(options?.normalStrengthOverride, profile.normalStrength),
    0.1,
    6.0,
  );

  const pixelCount = size * size;
  const heights = new Float32Array(pixelCount);
  const albedo = new Uint8Array(pixelCount * 4);
  const normal = new Uint8Array(pixelCount * 4);
  const roughness = new Uint8Array(pixelCount * 4);

  let roughSum = 0;
  let roughMin = 1;
  let roughMax = 0;
  let albedoSum = 0;

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const pIdx = y * size + x;
      const out = pIdx * 4;

      const sample = sampleMaterialFields(profile.kind, u, v, seed);
      heights[pIdx] = sample.height;

      // High-key albedo variation so vertexColors & base colors never darken or muddle
      const albedoValue = clampRange(
        lerp(profile.albedoMax, profile.albedoMin, sample.crevice),
        0.5,
        1.0,
      );
      const aByte = toByte(albedoValue);
      albedo[out] = aByte;
      albedo[out + 1] = aByte;
      albedo[out + 2] = aByte;
      albedo[out + 3] = 255;
      albedoSum += albedoValue;

      const roughValue = clampRange(
        lerp(profile.roughnessMin, profile.roughnessMax, sample.roughnessT),
        0.04,
        1.0,
      );
      const rByte = toByte(roughValue);
      roughness[out] = rByte;
      roughness[out + 1] = rByte;
      roughness[out + 2] = rByte;
      roughness[out + 3] = 255;

      roughSum += roughValue;
      if (roughValue < roughMin) roughMin = roughValue;
      if (roughValue > roughMax) roughMax = roughValue;
    }
  }

  // Periodic Sobel gradient for exact seamless tangent-space normal map (Z always positive)
  let normalZSum = 0;
  const invSize = 1 / size;
  const scaleFactor = normalStrength * (size / 256) * (invSize * 128);

  for (let y = 0; y < size; y += 1) {
    const ym = y === 0 ? size - 1 : y - 1;
    const yp = y === size - 1 ? 0 : y + 1;
    const rowM = ym * size;
    const row0 = y * size;
    const rowP = yp * size;

    for (let x = 0; x < size; x += 1) {
      const xm = x === 0 ? size - 1 : x - 1;
      const xp = x === size - 1 ? 0 : x + 1;

      const hTL = heights[rowM + xm];
      const hTC = heights[rowM + x];
      const hTR = heights[rowM + xp];
      const hML = heights[row0 + xm];
      const hMR = heights[row0 + xp];
      const hBL = heights[rowP + xm];
      const hBC = heights[rowP + x];
      const hBR = heights[rowP + xp];

      // Sobel X and Y derivatives with periodic wrap
      const dx = (hTR + 2 * hMR + hBR - (hTL + 2 * hML + hBL)) * scaleFactor;
      const dy = (hBL + 2 * hBC + hBR - (hTL + 2 * hTC + hTR)) * scaleFactor;

      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      if (len > 1e-6 && Number.isFinite(len)) {
        nx /= len;
        ny /= len;
        nz /= len;
      } else {
        nx = 0;
        ny = 0;
        nz = 1;
      }

      const out = (row0 + x) * 4;
      normal[out] = toByte(nx * 0.5 + 0.5);
      normal[out + 1] = toByte(ny * 0.5 + 0.5);
      normal[out + 2] = toByte(Math.max(0.502, nz * 0.5 + 0.5));
      normal[out + 3] = 255;
      normalZSum += nz;
    }
  }

  return {
    kind: profile.kind,
    size,
    seed,
    albedo,
    normal,
    roughness,
    stats: {
      meanRoughness: roughSum / pixelCount,
      minRoughness: roughMin,
      maxRoughness: roughMax,
      meanAlbedo: albedoSum / pixelCount,
      meanNormalZ: normalZSum / pixelCount,
    },
  };
}
