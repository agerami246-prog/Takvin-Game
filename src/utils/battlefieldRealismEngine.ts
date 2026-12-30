/**
 * Battlefield Realism Engine (Takvin)
 * Procedural cached PBR CanvasTextures, biome atmosphere presets,
 * contact-shadow decals, and merged warrior/fortification BufferGeometries
 * designed for < 15 draw calls and 0 extra GPU lights on WebView2/laptops.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type BattlefieldBiomeId =
  | 'grassland'
  | 'desert'
  | 'tundra'
  | 'hell_volcanic'
  | 'dungeon_stone';

export interface BattlefieldAtmospherePreset {
  biome: BattlefieldBiomeId;
  bgColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  groundTint: string;
  barricadeWood: string;
  rockColor: string;
}

export const BATTLEFIELD_ATMOSPHERES: Record<BattlefieldBiomeId, BattlefieldAtmospherePreset> = {
  grassland: {
    biome: 'grassland',
    bgColor: '#161b26',
    fogColor: '#242b38',
    fogNear: 24,
    fogFar: 62,
    hemiSky: '#cbd5e1',
    hemiGround: '#2c271d',
    hemiIntensity: 0.78,
    sunColor: '#ffeed2',
    sunIntensity: 2.35,
    groundTint: '#b8b29a',
    barricadeWood: '#6b492c',
    rockColor: '#5c6066',
  },
  desert: {
    biome: 'desert',
    bgColor: '#261b12',
    fogColor: '#4a3220',
    fogNear: 24,
    fogFar: 60,
    hemiSky: '#fde68a',
    hemiGround: '#452b18',
    hemiIntensity: 0.82,
    sunColor: '#fff1c1',
    sunIntensity: 2.5,
    groundTint: '#d8b482',
    barricadeWood: '#7a5230',
    rockColor: '#8c694a',
  },
  tundra: {
    biome: 'tundra',
    bgColor: '#141e2e',
    fogColor: '#28384d',
    fogNear: 22,
    fogFar: 58,
    hemiSky: '#e0f2fe',
    hemiGround: '#334155',
    hemiIntensity: 0.85,
    sunColor: '#f0f9ff',
    sunIntensity: 2.2,
    groundTint: '#cbd5e1',
    barricadeWood: '#524034',
    rockColor: '#64748b',
  },
  hell_volcanic: {
    biome: 'hell_volcanic',
    bgColor: '#1a0909',
    fogColor: '#3b1212',
    fogNear: 20,
    fogFar: 54,
    hemiSky: '#fca5a5',
    hemiGround: '#240a08',
    hemiIntensity: 0.72,
    sunColor: '#fdba74',
    sunIntensity: 2.4,
    groundTint: '#59342c',
    barricadeWood: '#3d251e',
    rockColor: '#3b2c2a',
  },
  dungeon_stone: {
    biome: 'dungeon_stone',
    bgColor: '#11141f',
    fogColor: '#1e2233',
    fogNear: 20,
    fogFar: 52,
    hemiSky: '#94a3b8',
    hemiGround: '#1c1917',
    hemiIntensity: 0.72,
    sunColor: '#e2e8f0',
    sunIntensity: 2.15,
    groundTint: '#8a8e99',
    barricadeWood: '#5c4028',
    rockColor: '#4b5563',
  },
};

export function resolveBattlefieldBiome(params: {
  isHellBattle?: boolean;
  biomeHint?: string | null;
}): BattlefieldBiomeId {
  if (params.isHellBattle) return 'hell_volcanic';
  const hint = (params.biomeHint || '').toLowerCase();
  if (hint.includes('hell') || hint.includes('volcan') || hint.includes('lava') || hint.includes('آتش')) {
    return 'hell_volcanic';
  }
  if (hint.includes('desert') || hint.includes('arid') || hint.includes('sand') || hint.includes('کویر') || hint.includes('بیابان')) {
    return 'desert';
  }
  if (hint.includes('ice') || hint.includes('snow') || hint.includes('tundra') || hint.includes('frozen') || hint.includes('یخ') || hint.includes('برف')) {
    return 'tundra';
  }
  if (hint.includes('dungeon') || hint.includes('crypt') || hint.includes('cave') || hint.includes('دخمه') || hint.includes('سیاه‌چال')) {
    return 'dungeon_stone';
  }
  return 'grassland';
}

export interface BattlefieldTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const textureCache = new Map<BattlefieldBiomeId, BattlefieldTextureSet>();
let cachedShadowTexture: THREE.CanvasTexture | null = null;

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates cached procedural 512x512 albedo + bump textures per biome.
 * Safe in headless/Vitest environments (returns null if HTMLCanvasElement unavailable).
 */
export function getCachedBattlefieldTextures(biome: BattlefieldBiomeId): BattlefieldTextureSet | null {
  if (typeof document === 'undefined') return null;
  const existing = textureCache.get(biome);
  if (existing) return existing;

  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (!ctx || !bCtx) return null;

  const palette: Record<BattlefieldBiomeId, { base: string; patch1: string; patch2: string; accent: string }> = {
    grassland: { base: '#4a553c', patch1: '#5c4d38', patch2: '#3b4a32', accent: '#6d5d44' },
    desert: { base: '#b48b58', patch1: '#c79e69', patch2: '#946e42', accent: '#7a5832' },
    tundra: { base: '#8fa3b5', patch1: '#b8c8d6', patch2: '#647687', accent: '#4b5a69' },
    hell_volcanic: { base: '#2b1e1c', patch1: '#3f2420', patch2: '#1a1110', accent: '#b8421b' },
    dungeon_stone: { base: '#3d424d', patch1: '#4d5361', patch2: '#2d313a', accent: '#646b7a' },
  };

  const p = palette[biome];
  const rng = createSeededRng(biome.length * 9187 + 1337);

  // Base fill
  ctx.fillStyle = p.base;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Organic soil / turf / rock blotches
  for (let i = 0; i < 240; i += 1) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 10 + rng() * 44;
    ctx.fillStyle = i % 3 === 0 ? p.patch1 : i % 3 === 1 ? p.patch2 : p.accent;
    ctx.globalAlpha = biome === 'hell_volcanic' && i % 3 === 2 ? 0.14 : 0.22;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bumpLum = Math.floor(105 + rng() * 55);
    bCtx.fillStyle = `rgb(${bumpLum},${bumpLum},${bumpLum})`;
    bCtx.globalAlpha = 0.25;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Flagstone mortar grid for dungeon_stone or trampled battle tracks for outdoor biomes
  ctx.globalAlpha = 0.3;
  bCtx.globalAlpha = 0.45;
  if (biome === 'dungeon_stone') {
    ctx.strokeStyle = '#1d2028';
    ctx.lineWidth = 3;
    bCtx.strokeStyle = '#383838';
    bCtx.lineWidth = 4;
    const step = 64;
    for (let y = 0; y < size; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(size, y);
      bCtx.stroke();
      const offset = (y / step) % 2 === 0 ? 0 : step * 0.5;
      for (let x = offset; x < size; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + step);
        ctx.stroke();
        bCtx.beginPath();
        bCtx.moveTo(x, y);
        bCtx.lineTo(x, y + step);
        bCtx.stroke();
      }
    }
  } else {
    // Trampled wheel / marching tracks & subtle battle scorch craters
    for (let i = 0; i < 18; i += 1) {
      const y = 30 + rng() * (size - 60);
      ctx.strokeStyle = p.patch2;
      ctx.lineWidth = 4 + rng() * 8;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.33, y + (rng() - 0.5) * 26, size * 0.66, y + (rng() - 0.5) * 26, size, y);
      ctx.stroke();

      bCtx.strokeStyle = '#505050';
      bCtx.lineWidth = 5;
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(size, y + (rng() - 0.5) * 14);
      bCtx.stroke();
    }
  }

  // Fine pebble / sand grit micro-detail
  ctx.globalAlpha = 0.38;
  bCtx.globalAlpha = 0.55;
  for (let i = 0; i < 1200; i += 1) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 1 + rng() * 2.5;
    ctx.fillStyle = i % 2 === 0 ? p.patch1 : p.patch2;
    ctx.fillRect(x, y, w, w);
    bCtx.fillStyle = i % 2 === 0 ? '#bcbcbc' : '#565656';
    bCtx.fillRect(x, y, w, w);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 4);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 4);
  bumpMap.needsUpdate = true;

  const set = { map, bumpMap };
  textureCache.set(biome, set);
  return set;
}

export function getCachedContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedShadowTexture) return cachedShadowTexture;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(5, 8, 16, 0.72)');
  grad.addColorStop(0.55, 'rgba(5, 8, 16, 0.32)');
  grad.addColorStop(1, 'rgba(5, 8, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  cachedShadowTexture = tex;
  return tex;
}

function normalizeForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIndexed.attributes.normal) {
    nonIndexed.computeVertexNormals();
  }
  if (nonIndexed.attributes.uv) {
    nonIndexed.deleteAttribute('uv');
  }
  return nonIndexed;
}

/**
 * Single-draw-call armored warrior silhouette (tapered torso + helmet dome + kite shield + lance)
 * replacing bare 6-sided cylinders in TacticalSiege3D.
 */
export function buildMergedSiegeWarriorGeometry(): THREE.BufferGeometry {
  const torso = new THREE.CylinderGeometry(0.24, 0.36, 0.82, 7);
  torso.translate(0, 0.42, 0);

  const shoulders = new THREE.BoxGeometry(0.62, 0.18, 0.3);
  shoulders.translate(0, 0.76, 0);

  const helmet = new THREE.SphereGeometry(0.22, 8, 6);
  helmet.translate(0, 1.02, 0);

  const shield = new THREE.BoxGeometry(0.1, 0.56, 0.38);
  shield.translate(-0.34, 0.58, 0.14);

  const spear = new THREE.CylinderGeometry(0.035, 0.04, 1.48, 5);
  spear.rotateX(0.18);
  spear.translate(0.32, 0.85, 0.12);

  const parts = [torso, shoulders, helmet, shield, spear].map(normalizeForMerge);
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) {
    return new THREE.CylinderGeometry(0.32, 0.42, 1.15, 6);
  }
  merged.computeVertexNormals();
  return merged;
}

/**
 * Crenellated wall + battlemented tower geometries for TacticalSiege3D (same 1 draw call each).
 */
export function buildMergedSiegeFortificationGeometries(cellSize: number): {
  wallGeo: THREE.BufferGeometry;
  towerGeo: THREE.BufferGeometry;
} {
  const w = cellSize * 0.96;
  const wallBase = new THREE.BoxGeometry(w, 2.85, w);
  const merlonA = new THREE.BoxGeometry(w * 0.32, 0.58, w * 0.32);
  merlonA.translate(-w * 0.3, 1.7, w * 0.3);
  const merlonB = new THREE.BoxGeometry(w * 0.32, 0.58, w * 0.32);
  merlonB.translate(w * 0.3, 1.7, w * 0.3);
  const merlonC = new THREE.BoxGeometry(w * 0.32, 0.58, w * 0.32);
  merlonC.translate(-w * 0.3, 1.7, -w * 0.3);
  const merlonD = new THREE.BoxGeometry(w * 0.32, 0.58, w * 0.32);
  merlonD.translate(w * 0.3, 1.7, -w * 0.3);
  const wallParts = [wallBase, merlonA, merlonB, merlonC, merlonD].map(normalizeForMerge);
  const wallGeo = mergeGeometries(wallParts, false) ?? new THREE.BoxGeometry(w, 3.2, w);
  for (const p of wallParts) p.dispose();

  const towerShaft = new THREE.CylinderGeometry(1.08, 1.38, 4.9, 8);
  const towerCrown = new THREE.CylinderGeometry(1.36, 1.18, 0.72, 8);
  towerCrown.translate(0, 2.55, 0);
  const towerRoof = new THREE.ConeGeometry(1.42, 1.45, 8);
  towerRoof.translate(0, 3.6, 0);
  const towerParts = [towerShaft, towerCrown, towerRoof].map(normalizeForMerge);
  const towerGeo = mergeGeometries(towerParts, false) ?? new THREE.CylinderGeometry(1.1, 1.35, 5.6, 8);
  for (const p of towerParts) p.dispose();

  return { wallGeo, towerGeo };
}

export interface BattlefieldCoverProp {
  x: number;
  z: number;
  rotY: number;
  scale: number;
}

/**
 * Deterministic flanking barricades & war banners positioned cleanly outside hero/enemy fighting lanes.
 */
export const BATTLEFIELD_BARRICADE_PROPS: readonly BattlefieldCoverProp[] = [
  { x: -5.4, z: -2.95, rotY: 0.24, scale: 1.05 },
  { x: -2.8, z: -3.2, rotY: 0.08, scale: 0.95 },
  { x: 2.6, z: -3.15, rotY: -0.12, scale: 1.0 },
  { x: 5.5, z: -2.9, rotY: -0.26, scale: 1.08 },
  { x: -5.2, z: 3.15, rotY: -0.22, scale: 0.96 },
  { x: 5.3, z: 3.1, rotY: 0.2, scale: 1.02 },
];

export const BATTLEFIELD_BANNER_PROPS: readonly (BattlefieldCoverProp & { side: 'player' | 'enemy' })[] = [
  { x: -5.8, z: -2.4, rotY: 0.2, scale: 1.0, side: 'player' },
  { x: -5.6, z: 2.55, rotY: -0.15, scale: 0.95, side: 'player' },
  { x: 5.8, z: -2.4, rotY: -0.2, scale: 1.0, side: 'enemy' },
  { x: 5.6, z: 2.55, rotY: 0.15, scale: 0.95, side: 'enemy' },
];
