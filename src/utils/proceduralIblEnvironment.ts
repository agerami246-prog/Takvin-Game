/**
 * @file proceduralIblEnvironment.ts
 * @description Lightweight Procedural Sky IBL environment generator using THREE.PMREMGenerator.
 *
 * Generates a compact equirectangular gradient sky (zenith, horizon, warm ground bounce,
 * solar/lunar specular lobe) for 3 atmospheric phases: 'day' | 'sunset' | 'night'.
 * ZERO external HDRI downloads, ZERO per-frame allocations, deterministic .dispose().
 */

import * as THREE from 'three';
import type {
  ProceduralPbrMaterialKind,
  ProceduralPbrQualityTier,
} from './proceduralPbrSurfaceEngine';
import { PROCEDURAL_PBR_PROFILES } from './proceduralPbrSurfaceEngine';

export type ProceduralIblPhase = 'day' | 'sunset' | 'night';

export interface ProceduralIblPalette {
  readonly zenith: readonly [number, number, number];
  readonly horizon: readonly [number, number, number];
  readonly ground: readonly [number, number, number];
  readonly sunColor: readonly [number, number, number];
  readonly sunDir: readonly [number, number, number];
  readonly baseEnvIntensity: number;
}

export const PROCEDURAL_IBL_PALETTES: Readonly<
  Record<ProceduralIblPhase, ProceduralIblPalette>
> = Object.freeze({
  day: Object.freeze({
    zenith: Object.freeze([0.32, 0.58, 0.92] as const),
    horizon: Object.freeze([0.84, 0.9, 0.98] as const),
    ground: Object.freeze([0.38, 0.34, 0.25] as const),
    sunColor: Object.freeze([1.0, 0.96, 0.84] as const),
    sunDir: Object.freeze([0.55, 0.62, 0.56] as const),
    baseEnvIntensity: 0.92,
  }),
  sunset: Object.freeze({
    zenith: Object.freeze([0.24, 0.28, 0.56] as const),
    horizon: Object.freeze([0.98, 0.62, 0.36] as const),
    ground: Object.freeze([0.34, 0.23, 0.16] as const),
    sunColor: Object.freeze([1.0, 0.72, 0.38] as const),
    sunDir: Object.freeze([0.78, 0.24, 0.58] as const),
    baseEnvIntensity: 0.96,
  }),
  night: Object.freeze({
    zenith: Object.freeze([0.08, 0.12, 0.26] as const),
    horizon: Object.freeze([0.18, 0.26, 0.44] as const),
    ground: Object.freeze([0.09, 0.11, 0.16] as const),
    sunColor: Object.freeze([0.66, 0.78, 0.98] as const),
    sunDir: Object.freeze([-0.5, 0.56, -0.66] as const),
    baseEnvIntensity: 0.62,
  }),
});

export interface ProceduralIblEntry {
  readonly key: string;
  readonly phase: ProceduralIblPhase;
  readonly tier: ProceduralPbrQualityTier;
  readonly isAutoLite: boolean;
  readonly resolution: number;
  readonly renderTarget: THREE.WebGLRenderTarget;
  readonly texture: THREE.Texture;
  readonly baseEnvIntensity: number;
}

const rendererIblCache = new WeakMap<THREE.WebGLRenderer, Map<string, ProceduralIblEntry>>();
const activeRenderTargets = new Set<THREE.WebGLRenderTarget>();

/**
 * Resolves discrete IBL lighting phase from continuous nightIntensity & twilightPeak.
 * Keeps envMap switching infrequent (only when phase visibly transitions).
 */
export function resolveIblPhaseFromAtmosphere(
  nightIntensity: number,
  twilightPeak: number,
): ProceduralIblPhase {
  const safeNight = Number.isFinite(nightIntensity) ? Math.max(0, Math.min(1, nightIntensity)) : 0;
  const safeTwilight = Number.isFinite(twilightPeak) ? Math.max(0, Math.min(1, twilightPeak)) : 0;

  if (safeTwilight >= 0.38 && safeNight < 0.72) return 'sunset';
  if (safeNight >= 0.58) return 'night';
  return 'day';
}

export function resolveIblResolution(
  tier: ProceduralPbrQualityTier = 'medium',
  isAutoLite = false,
): 64 | 128 {
  if (isAutoLite || tier === 'low') return 64;
  return 128;
}

export function resolveRecommendedEnvMapIntensity(
  kind: ProceduralPbrMaterialKind,
  phase: ProceduralIblPhase = 'day',
  tier: ProceduralPbrQualityTier = 'medium',
  isAutoLite = false,
): number {
  const profile = PROCEDURAL_PBR_PROFILES[kind] ?? PROCEDURAL_PBR_PROFILES.building_adobe_stone;
  const palette = PROCEDURAL_IBL_PALETTES[phase] ?? PROCEDURAL_IBL_PALETTES.day;
  const tierMul = isAutoLite || tier === 'low' ? 0.72 : tier === 'medium' ? 0.92 : 1.05;
  return Number((profile.envMapIntensity * palette.baseEnvIntensity * tierMul).toFixed(3));
}

function clampByte(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  if (v >= 1) return 255;
  return Math.round(v * 255);
}

/**
 * Builds a pure RGBA equirectangular gradient sky buffer (sky zenith, horizon glow,
 * directional sun/moon soft lobe, warm ground bounce) with zero external downloads.
 */
export function buildProceduralIblEquirectBuffer(
  phase: ProceduralIblPhase,
  width: number,
  height: number,
): Uint8Array {
  const palette = PROCEDURAL_IBL_PALETTES[phase] ?? PROCEDURAL_IBL_PALETTES.day;
  const w = Math.max(16, Math.round(width));
  const h = Math.max(16, Math.round(height));
  const data = new Uint8Array(w * h * 4);

  const sLen = Math.hypot(palette.sunDir[0], palette.sunDir[1], palette.sunDir[2]) || 1;
  const sx = palette.sunDir[0] / sLen;
  const sy = palette.sunDir[1] / sLen;
  const sz = palette.sunDir[2] / sLen;

  for (let y = 0; y < h; y += 1) {
    const v = (y + 0.5) / h;
    // Equirectangular elevation angle: top (+PI/2) -> bottom (-PI/2)
    const theta = (0.5 - v) * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);

    for (let x = 0; x < w; x += 1) {
      const u = (x + 0.5) / w;
      const phi = u * Math.PI * 2;
      const dx = cosT * Math.cos(phi);
      const dy = sinT;
      const dz = cosT * Math.sin(phi);

      let r: number;
      let g: number;
      let b: number;

      if (dy >= 0) {
        const t = Math.pow(dy, 0.58);
        r = palette.horizon[0] + (palette.zenith[0] - palette.horizon[0]) * t;
        g = palette.horizon[1] + (palette.zenith[1] - palette.horizon[1]) * t;
        b = palette.horizon[2] + (palette.zenith[2] - palette.horizon[2]) * t;
      } else {
        const t = Math.min(1, Math.pow(-dy, 0.5));
        r = palette.horizon[0] + (palette.ground[0] - palette.horizon[0]) * t;
        g = palette.horizon[1] + (palette.ground[1] - palette.horizon[1]) * t;
        b = palette.horizon[2] + (palette.ground[2] - palette.horizon[2]) * t;
      }

      // Soft horizon atmospheric wrap & directional sun/moon reflection lobe
      const sunDot = Math.max(0, dx * sx + dy * sy + dz * sz);
      const lobe = Math.pow(sunDot, 16) * 0.72 + Math.pow(sunDot, 4) * 0.18;
      const horizonBoost = Math.exp(-Math.pow(dy * 5.2, 2)) * (phase === 'sunset' ? 0.28 : 0.12);

      r += palette.sunColor[0] * (lobe + horizonBoost);
      g += palette.sunColor[1] * (lobe + horizonBoost * 0.78);
      b += palette.sunColor[2] * (lobe + horizonBoost * 0.52);

      const out = (y * w + x) * 4;
      data[out] = clampByte(r);
      data[out + 1] = clampByte(g);
      data[out + 2] = clampByte(b);
      data[out + 3] = 255;
    }
  }

  return data;
}

/**
 * Generates or retrieves a cached PMREM environment map for a given renderer, phase, and tier.
 * Marks texture as `userData.sharedResource = true` so scene lifecycle guards never double-dispose it.
 */
export function getProceduralIblEnvironment(
  renderer: THREE.WebGLRenderer,
  phase: ProceduralIblPhase = 'day',
  tier: ProceduralPbrQualityTier = 'medium',
  isAutoLite = false,
): ProceduralIblEntry | null {
  if (!renderer) return null;
  const safeTier: ProceduralPbrQualityTier =
    tier === 'low' || tier === 'medium' || tier === 'high' ? tier : 'medium';
  const resolution = resolveIblResolution(safeTier, isAutoLite);
  const key = `${phase}:${resolution}`;

  let map = rendererIblCache.get(renderer);
  if (!map) {
    map = new Map<string, ProceduralIblEntry>();
    rendererIblCache.set(renderer, map);
  }

  const existing = map.get(key);
  if (existing) {
    return existing;
  }

  const eqBuffer = buildProceduralIblEquirectBuffer(phase, resolution, resolution);
  const sourceTex = new THREE.DataTexture(eqBuffer, resolution, resolution, THREE.RGBAFormat);
  sourceTex.mapping = THREE.EquirectangularReflectionMapping;
  sourceTex.colorSpace = THREE.SRGBColorSpace;
  sourceTex.minFilter = THREE.LinearFilter;
  sourceTex.magFilter = THREE.LinearFilter;
  sourceTex.needsUpdate = true;

  let pmrem: THREE.PMREMGenerator | null = null;
  let renderTarget: THREE.WebGLRenderTarget | null = null;
  try {
    pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    renderTarget = pmrem.fromEquirectangular(sourceTex);
  } finally {
    sourceTex.dispose();
    pmrem?.dispose();
  }

  if (!renderTarget) return null;

  renderTarget.texture.userData = {
    ...(renderTarget.texture.userData || {}),
    sharedResource: true,
    proceduralIblKey: key,
  };

  const entry: ProceduralIblEntry = Object.freeze({
    key,
    phase,
    tier: safeTier,
    isAutoLite,
    resolution,
    renderTarget,
    texture: renderTarget.texture,
    baseEnvIntensity: PROCEDURAL_IBL_PALETTES[phase].baseEnvIntensity,
  });

  map.set(key, entry);
  activeRenderTargets.add(renderTarget);
  return entry;
}

/**
 * Deterministically disposes every cached PMREM RenderTarget belonging to a renderer.
 */
export function disposeProceduralIblForRenderer(renderer: THREE.WebGLRenderer | null | undefined): number {
  if (!renderer) return 0;
  const map = rendererIblCache.get(renderer);
  if (!map) return 0;
  let count = 0;
  map.forEach((entry) => {
    try {
      entry.renderTarget.dispose();
      count += 1;
    } catch {
      // Safe teardown
    }
    activeRenderTargets.delete(entry.renderTarget);
  });
  map.clear();
  rendererIblCache.delete(renderer);
  return count;
}

/**
 * Disposes all tracked PMREM RenderTargets globally.
 */
export function disposeAllProceduralIblEnvironments(): number {
  let count = 0;
  activeRenderTargets.forEach((rt) => {
    try {
      rt.dispose();
      count += 1;
    } catch {
      // Safe teardown
    }
  });
  activeRenderTargets.clear();
  return count;
}
