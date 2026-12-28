export type TreeSpecies = 'oak' | 'pine' | 'cypress';

export interface TerrainNatureConfig {
  settlementRadius: number;
  worldRadius: number;
  seed: number;
  treeCount: number;
  boulderCount: number;
  grassTuftCount: number;
}

export interface NaturalTreePlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotationY: number;
  species: TreeSpecies;
  foliageTintHex: string;
  swayPhase: number;
}

export interface NaturalBoulderPlacement {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotationY: number;
  rockTintHex: string;
}

export interface NaturalGrassTuftPlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotationY: number;
  tintHex: string;
}

export interface RealisticNatureLayout {
  config: TerrainNatureConfig;
  trees: NaturalTreePlacement[];
  boulders: NaturalBoulderPlacement[];
  grassTufts: NaturalGrassTuftPlacement[];
}

const OAK_TINTS: ReadonlyArray<string> = ['#3d6b35', '#4a7c3f', '#5a8a3e', '#688b45', '#447037'];
const PINE_TINTS: ReadonlyArray<string> = ['#264d36', '#2f5e41', '#1f422d', '#356947', '#29543a'];
const CYPRESS_TINTS: ReadonlyArray<string> = ['#2d5738', '#3b6642', '#446e3c', '#2a4f34', '#34603d'];

const ROCK_TINTS: ReadonlyArray<string> = ['#6b7068', '#7c7a72', '#5e645e', '#8a7e6e', '#636d5d', '#787166'];
const GRASS_TINTS: ReadonlyArray<string> = ['#4f7f3a', '#5c8e42', '#6b9948', '#477234', '#769d4f', '#56853d'];

const SPECIES_CYCLE: ReadonlyArray<TreeSpecies> = ['oak', 'pine', 'cypress'];

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitizeCount(value: number, min: number, max: number, fallback: number): number {
  return Math.round(clampFinite(value, min, max, fallback));
}

function normalizeSettlementRadius(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 12;
  }
  return clampFinite(value, 6, 60, 12);
}

function normalizeSeed(seed: number): number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return 42;
  }
  return Math.trunc(seed);
}

function hash2D(ix: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

function quintic(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;

  const ux = quintic(fx);
  const uz = quintic(fz);

  const n00 = hash2D(ix, iz, seed);
  const n10 = hash2D(ix + 1, iz, seed);
  const n01 = hash2D(ix, iz + 1, seed);
  const n11 = hash2D(ix + 1, iz + 1, seed);

  const nx0 = lerp(n00, n10, ux);
  const nx1 = lerp(n01, n11, ux);
  return lerp(nx0, nx1, uz);
}

function fbm2D(x: number, z: number, seed: number): number {
  const n1 = valueNoise2D(x, z, seed);
  const n2 = valueNoise2D(x * 2.07 + 17.3, z * 2.07 - 11.7, seed + 101);
  const n3 = valueNoise2D(x * 4.19 - 29.1, z * 4.19 + 23.9, seed + 307);
  return n1 * 0.58 + n2 * 0.29 + n3 * 0.13;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const span = edge1 - edge0;
  if (span <= 0) return x >= edge1 ? 1 : 0;
  const t = clampFinite((x - edge0) / span, 0, 1, 0);
  return t * t * (3 - 2 * t);
}

function createPrng(seed: number): () => number {
  let state = (normalizeSeed(seed) ^ 0x9e3779b9) >>> 0;
  if (state === 0) state = 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getCorridorHalfWidth(settlementRadius: number): number {
  return Math.max(1.4, settlementRadius * 0.14);
}

/**
 * Samples deterministic procedural terrain height at world coordinates (x, z).
 * Returns strictly 0 inside the buildable settlement basin (r <= settlementRadius * 1.04)
 * and smoothly rises into organic rolling valley hills beyond the perimeter.
 */
export function sampleTerrainElevation(
  x: number,
  z: number,
  settlementRadius: number,
  seed = 42,
): number {
  if (typeof x !== 'number' || !Number.isFinite(x) || typeof z !== 'number' || !Number.isFinite(z)) {
    return 0;
  }

  const safeRadius = normalizeSettlementRadius(settlementRadius);
  const safeSeed = normalizeSeed(seed);
  const r = Math.hypot(x, z);
  const flatRim = safeRadius * 1.04;

  if (r <= flatRim) {
    return 0;
  }

  const distOutside = r - flatRim;
  const rampScale = Math.max(2.5, safeRadius * 1.35);
  const t = distOutside / rampScale;
  const blend = smoothstep(0, 1, Math.min(1.25, t) / 1.25);

  const scaleFactor = safeRadius / 12;
  const noiseSample = fbm2D(x * (0.075 / Math.sqrt(scaleFactor)), z * (0.075 / Math.sqrt(scaleFactor)), safeSeed);
  const ridgeSample = Math.abs(
    valueNoise2D(x * (0.042 / Math.sqrt(scaleFactor)) + 5.1, z * (0.042 / Math.sqrt(scaleFactor)) - 3.7, safeSeed + 57) -
      0.5,
  ) * 2;

  const angle = Math.atan2(z, x);
  const seedPhase = (Math.abs(safeSeed) % 360) * (Math.PI / 180);
  const harmonicWave =
    Math.sin(angle * 3 + seedPhase) * 0.35 +
    Math.cos(angle * 5 - seedPhase * 0.7) * 0.22;

  // Gently soften hills along cardinal road corridors without flattening them to 0
  const halfW = getCorridorHalfWidth(safeRadius);
  const minAxisDist = Math.min(Math.abs(x), Math.abs(z));
  const roadAttenuation = 0.42 + 0.58 * smoothstep(halfW * 0.5, halfW * 2.2, minAxisDist);

  const bowlLift = Math.min(9.5, t * 1.65 + t * t * 1.9);
  const hillRelief = (noiseSample * 2.8 + ridgeSample * 1.45 + harmonicWave) * roadAttenuation;

  const elevation = blend * (bowlLift + hillRelief * Math.min(1.4, 0.45 + t * 0.65));
  if (!Number.isFinite(elevation) || elevation <= 0) {
    return 0;
  }
  return elevation;
}

/**
 * Returns true when (x, z) lies within any of the 4 primary cardinal road corridors
 * exiting the settlement center so trees and boulders never obstruct gates or roads.
 */
export function isOnSettlementRoadCorridor(x: number, z: number, settlementRadius: number): boolean {
  if (typeof x !== 'number' || !Number.isFinite(x) || typeof z !== 'number' || !Number.isFinite(z)) {
    return false;
  }
  const safeRadius = normalizeSettlementRadius(settlementRadius);
  const halfWidth = getCorridorHalfWidth(safeRadius);
  return Math.abs(x) <= halfWidth || Math.abs(z) <= halfWidth;
}

function findValidRadialPoint(
  rand: () => number,
  minR: number,
  maxR: number,
  settlementRadius: number,
  corridorPadding: number,
  fallbackIndex: number,
  totalFallback: number,
): { x: number; z: number } {
  const safeCorridorMargin = getCorridorHalfWidth(settlementRadius) + corridorPadding;

  for (let attempt = 0; attempt < 28; attempt += 1) {
    const r = lerp(minR, maxR, Math.sqrt(rand()));
    const angle = rand() * Math.PI * 2;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (
      Math.abs(x) > safeCorridorMargin &&
      Math.abs(z) > safeCorridorMargin &&
      !isOnSettlementRoadCorridor(x, z, settlementRadius)
    ) {
      return { x, z };
    }
  }

  // Deterministic quadrant-safe fallback angle (45 deg diagonals +/- jitter)
  const quadrant = fallbackIndex % 4;
  const quadrantCenter = (quadrant * Math.PI) / 2 + Math.PI / 4;
  const frac = ((fallbackIndex / Math.max(1, totalFallback)) - 0.5) * 0.42;
  const angle = quadrantCenter + frac;
  const r = lerp(minR, maxR, 0.35 + (fallbackIndex % 5) * 0.14);
  return {
    x: Math.cos(angle) * r,
    z: Math.sin(angle) * r,
  };
}

/**
 * Deterministically computes organic groves of natural trees, weathered boulders,
 * and meadow grass tufts across the valley perimeter outside the flat settlement basin.
 */
export function computeRealisticNatureLayout(
  input?: Partial<TerrainNatureConfig> | null,
): RealisticNatureLayout {
  const settlementRadius = normalizeSettlementRadius(input?.settlementRadius ?? 12);
  const defaultWorldRadius = settlementRadius * 2.6;
  const worldRadius = clampFinite(
    input?.worldRadius ?? defaultWorldRadius,
    settlementRadius * 1.5,
    settlementRadius * 4.5,
    defaultWorldRadius,
  );
  const seed = normalizeSeed(input?.seed ?? 42);
  const treeCount = sanitizeCount(input?.treeCount ?? 64, 36, 110, 64);
  const boulderCount = sanitizeCount(input?.boulderCount ?? 24, 14, 42, 24);
  const grassTuftCount = sanitizeCount(input?.grassTuftCount ?? 80, 40, 120, 80);

  const config: TerrainNatureConfig = {
    settlementRadius,
    worldRadius,
    seed,
    treeCount,
    boulderCount,
    grassTuftCount,
  };

  const rand = createPrng(seed);
  const safeCorridorMargin = getCorridorHalfWidth(settlementRadius) + 0.65;

  // Build 6 natural grove centers outside settlement perimeter
  const groveCount = 6;
  const groves: Array<{ x: number; z: number; spread: number; dominantSpecies: TreeSpecies }> = [];
  const minTreeRadius = settlementRadius * 1.12;
  const maxTreeRadius = worldRadius * 0.93;

  for (let g = 0; g < groveCount; g += 1) {
    const pt = findValidRadialPoint(
      rand,
      settlementRadius * 1.28,
      worldRadius * 0.82,
      settlementRadius,
      1.1,
      g,
      groveCount,
    );
    groves.push({
      x: pt.x,
      z: pt.z,
      spread: clampFinite(settlementRadius * (0.28 + rand() * 0.16), 2.4, 14, 4.2),
      dominantSpecies: SPECIES_CYCLE[g % SPECIES_CYCLE.length],
    });
  }

  const trees: NaturalTreePlacement[] = [];
  for (let i = 0; i < treeCount; i += 1) {
    let x = 0;
    let z = 0;
    let placed = false;
    const useGrove = i < Math.floor(treeCount * 0.76);
    const grove = groves[i % groves.length];

    if (useGrove) {
      for (let attempt = 0; attempt < 22; attempt += 1) {
        const offsetAngle = rand() * Math.PI * 2;
        const offsetDist = (rand() + rand()) * 0.5 * grove.spread;
        const cx = grove.x + Math.cos(offsetAngle) * offsetDist;
        const cz = grove.z + Math.sin(offsetAngle) * offsetDist;
        const cr = Math.hypot(cx, cz);
        if (
          cr >= minTreeRadius &&
          cr <= maxTreeRadius &&
          Math.abs(cx) > safeCorridorMargin &&
          Math.abs(cz) > safeCorridorMargin &&
          !isOnSettlementRoadCorridor(cx, cz, settlementRadius)
        ) {
          x = cx;
          z = cz;
          placed = true;
          break;
        }
      }
    }

    if (!placed) {
      const pt = findValidRadialPoint(
        rand,
        minTreeRadius,
        maxTreeRadius,
        settlementRadius,
        0.65,
        i,
        treeCount,
      );
      x = pt.x;
      z = pt.z;
    }

    // Guarantee all 3 species appear prominently, while preserving grove clustering
    let species: TreeSpecies;
    if (i < SPECIES_CYCLE.length) {
      species = SPECIES_CYCLE[i];
    } else if (useGrove && rand() < 0.7) {
      species = grove.dominantSpecies;
    } else {
      species = SPECIES_CYCLE[Math.floor(rand() * SPECIES_CYCLE.length)];
    }

    const palette =
      species === 'oak' ? OAK_TINTS : species === 'pine' ? PINE_TINTS : CYPRESS_TINTS;
    const foliageTintHex = palette[Math.floor(rand() * palette.length)];
    const scale = clampFinite(0.75 + rand() * 0.9, 0.75, 1.65, 1.0);
    const rotationY = rand() * Math.PI * 2;
    const swayPhase = rand() * Math.PI * 2;
    const y = sampleTerrainElevation(x, z, settlementRadius, seed);

    trees.push({
      x,
      y,
      z,
      scale,
      rotationY,
      species,
      foliageTintHex,
      swayPhase,
    });
  }

  // Weathered boulders outside settlementRadius * 1.08, clear of road corridors
  const boulders: NaturalBoulderPlacement[] = [];
  const minBoulderRadius = settlementRadius * 1.08;
  const maxBoulderRadius = worldRadius * 0.93;

  for (let i = 0; i < boulderCount; i += 1) {
    const pt = findValidRadialPoint(
      rand,
      minBoulderRadius,
      maxBoulderRadius,
      settlementRadius,
      0.45,
      i + 1,
      boulderCount,
    );
    const baseScale = 0.65 + rand() * 1.05;
    const scaleX = clampFinite(baseScale * (0.85 + rand() * 0.45), 0.55, 2.0, 1.0);
    const scaleY = clampFinite(baseScale * (0.55 + rand() * 0.45), 0.4, 1.45, 0.75);
    const scaleZ = clampFinite(baseScale * (0.85 + rand() * 0.45), 0.55, 2.0, 1.0);
    const rotationY = rand() * Math.PI * 2;
    const rockTintHex = ROCK_TINTS[Math.floor(rand() * ROCK_TINTS.length)];
    const y = sampleTerrainElevation(pt.x, pt.z, settlementRadius, seed);

    boulders.push({
      x: pt.x,
      y,
      z: pt.z,
      scaleX,
      scaleY,
      scaleZ,
      rotationY,
      rockTintHex,
    });
  }

  // Organic meadow grass tufts across the valley rim
  const grassTufts: NaturalGrassTuftPlacement[] = [];
  const minGrassRadius = settlementRadius * 1.05;
  const maxGrassRadius = worldRadius * 0.91;

  for (let i = 0; i < grassTuftCount; i += 1) {
    const pt = findValidRadialPoint(
      rand,
      minGrassRadius,
      maxGrassRadius,
      settlementRadius,
      0.25,
      i + 2,
      grassTuftCount,
    );
    const scale = clampFinite(0.68 + rand() * 0.67, 0.65, 1.4, 1.0);
    const rotationY = rand() * Math.PI * 2;
    const tintHex = GRASS_TINTS[Math.floor(rand() * GRASS_TINTS.length)];
    const y = sampleTerrainElevation(pt.x, pt.z, settlementRadius, seed);

    grassTufts.push({
      x: pt.x,
      y,
      z: pt.z,
      scale,
      rotationY,
      tintHex,
    });
  }

  return {
    config,
    trees,
    boulders,
    grassTufts,
  };
}
