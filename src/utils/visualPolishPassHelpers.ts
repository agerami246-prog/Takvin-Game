/**
 * @file visualPolishPassHelpers.ts
 * @description Pure, deterministic, zero-dependency helpers for the Mobile Visual Polish Pass.
 *
 * Strictly independent of Three.js, DOM, window, document, and WebGL (SSR/Vitest-safe).
 * Every numeric input is guarded with `Number.isFinite` and outputs are clamped safely.
 */

export type VisualPolishQualityTier = 'low' | 'medium' | 'high';
export type VisualPolishThermalTier = 'cool' | 'warm' | 'hot';

export interface MobileCrispRenderConfig {
  readonly dprRange: readonly [number, number];
  readonly minDpr: number;
  readonly maxDpr: number;
  readonly antialias: boolean;
}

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

/**
 * Resolves crisp mobile-safe DPR range and antialiasing policy:
 * - `thermalTier === 'hot'`: `dpr: [0.9, 1.0]`, `antialias: false`
 * - `low` / `Auto-Lite`: `dpr: [1.0, 1.25]`, `antialias: true`
 * - `medium`: `dpr: [1.1, 1.5]`, `antialias: true`
 * - `high`: `dpr: [1.25, 1.75]`, `antialias: true`
 */
export function resolveMobileCrispRenderConfig(
  quality?: VisualPolishQualityTier | string | null,
  isAutoLite = false,
  thermalTier?: VisualPolishThermalTier | string | null,
): MobileCrispRenderConfig {
  if (thermalTier === 'hot') {
    return Object.freeze({
      dprRange: Object.freeze([0.9, 1.0] as const),
      minDpr: 0.9,
      maxDpr: 1.0,
      antialias: false,
    });
  }

  if (isAutoLite || quality === 'low') {
    return Object.freeze({
      dprRange: Object.freeze([1.0, 1.25] as const),
      minDpr: 1.0,
      maxDpr: 1.25,
      antialias: true,
    });
  }

  if (quality === 'medium') {
    return Object.freeze({
      dprRange: Object.freeze([1.1, 1.5] as const),
      minDpr: 1.1,
      maxDpr: 1.5,
      antialias: true,
    });
  }

  return Object.freeze({
    dprRange: Object.freeze([1.25, 1.75] as const),
    minDpr: 1.25,
    maxDpr: 1.75,
    antialias: true,
  });
}

/**
 * Computes soft HUD safe-zone opacity [0..1] for floating `WorldHtml` labels in NDC space.
 * - Top HUD / Sage assistant zone (`ndcY > 0.62`): returns `0`.
 * - Bottom dock / Battle button zone (`ndcY < -0.72`): returns `0`.
 * - Center safe area (`-0.54 <= ndcY <= 0.44` and `|ndcX| <= 0.84`): returns `1`.
 * - Smooth fade transition along all HUD margins; non-finite coordinates return `0`.
 */
export function computeWorldLabelSafeZoneOpacity(ndcX: number, ndcY: number): number {
  if (!Number.isFinite(ndcX) || !Number.isFinite(ndcY)) {
    return 0;
  }
  if (ndcY > 0.62 || ndcY < -0.72) {
    return 0;
  }
  const topFade = 1 - smoothstep01(0.44, 0.62, ndcY);
  const bottomFade = smoothstep01(-0.72, -0.54, ndcY);
  const sideFade = 1 - smoothstep01(0.84, 1.02, Math.abs(ndcX));
  return clamp01(topFade * bottomFade * sideFade);
}

/**
 * Evaluates molten volcano crater thermal gradient [0..1]:
 * - Hotter bright orange-gold magma core near `radialDist -> 0`
 * - Cooled dark crimson-basalt crust near `radialDist -> 1`
 * - Modulated by procedural `noiseVal` [0..1] to create living fissure veins
 */
export function evaluateVolcanoLavaThermalFactor(radialDist: number, noiseVal: number): number {
  const safeR = Number.isFinite(radialDist) ? clamp01(radialDist) : 1;
  const safeNoise = Number.isFinite(noiseVal) ? clamp01(noiseVal) : 0.5;

  const coreHeat = 1 - smoothstep01(0.12, 0.96, safeR);
  const veinBoost = smoothstep01(0.32, 0.86, safeNoise) * (1 - smoothstep01(0.68, 1.0, safeR));
  const rimCrust = smoothstep01(0.76, 1.0, safeR) * (1 - safeNoise * 0.45);

  return clamp01(coreHeat * 0.72 + veinBoost * 0.48 - rimCrust * 0.35);
}

/**
 * Generates a deterministic RGBA Uint8Array soft Gaussian radial mist texture
 * with zero hard circular edge (alpha smoothly reaches 0 well before the texture border).
 */
export function generateSoftRadialMistTextureData(size = 64): Uint8Array {
  const safeSize =
    Number.isFinite(size) && size >= 8 ? Math.min(256, Math.max(8, Math.round(size))) : 64;
  const data = new Uint8Array(safeSize * safeSize * 4);
  const invSpan = safeSize > 1 ? 1 / (safeSize - 1) : 1;

  for (let y = 0; y < safeSize; y += 1) {
    const ny = y * invSpan * 2 - 1;
    for (let x = 0; x < safeSize; x += 1) {
      const nx = x * invSpan * 2 - 1;
      const dist = Math.hypot(nx, ny);
      // Soft radial Gaussian core + clean outer zero-alpha cutoff before border
      const gauss = Math.exp(-dist * dist * 4.4);
      const edgeMask = 1 - smoothstep01(0.62, 0.98, dist);
      const alpha01 = clamp01(gauss * edgeMask);
      const idx = (y * safeSize + x) * 4;
      // Soft sky-mist tint (#e8f6ff)
      data[idx] = 232;
      data[idx + 1] = 246;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(alpha01 * 255);
    }
  }

  return data;
}
