/**
 * Pure, SSR/test-safe Stylized WebGL/GLSL Water Shader & Cinematic Atmosphere Helper
 * for «تکوین: معمار سیارات».
 *
 * - Zero WebGPU dependency (pure WebGL1/WebGL2 compatible GLSL ES 1.00).
 * - Zero side effects on import; safe in Node/Vitest/SSR.
 * - Replaces the ocean plane's MeshStandardMaterial in-place (0 extra Draw Calls).
 * - Zero per-frame allocations via in-place uniform mutation (`updateStylizedWaterUniforms`).
 * - Respects `reducedMotion` (freezes `uTime`), `graphicsQuality` ('low'|'medium'|'high'),
 *   `Auto-Lite`, `isModalOverlayOpen`, and Iran-Shahr turquoise-cosmic palette.
 * - Does not touch or alter `fluidHazardHeightfieldEngine.ts`.
 */
import * as THREE from 'three';
import type { GraphicsQuality } from './graphicsProfile';
import {
  buildGerstnerWavesVertexGlsl,
  resolveGerstnerWaveCount,
} from './waterBuoyancyAndWetnessEngine';

export type WaterQualityTier = 'low' | 'medium' | 'high';

/** Hard open-water alpha cap preserving crystal-clear `UnderwaterDomeCitadel3D` visibility. */
export const WATER_MAX_OPEN_ALPHA = 0.54 as const;
/** Hard peak alpha cap on crest/shoreline foam so underwater structures stay readable. */
export const WATER_MAX_FOAM_ALPHA = 0.78 as const;

export interface StylizedWaterPalette {
  readonly deepColorHex: string;
  readonly shallowColorHex: string;
  readonly foamColorHex: string;
  readonly skyReflectHex: string;
  readonly glintColorHex: string;
  readonly sheenIntensity: number;
}

export interface StylizedWaterPaletteOptions {
  readonly oceanColor?: string | null;
  readonly biomeTheme?: string | null;
  readonly isIranShahr?: boolean;
  readonly nightIntensity?: number;
}

export interface StylizedWaterShaderOptions {
  readonly quality?: WaterQualityTier | GraphicsQuality | string | null;
  readonly oceanColor?: string | null;
  readonly biomeTheme?: string | null;
  readonly isIranShahr?: boolean;
  readonly nightIntensity?: number;
  readonly worldSize?: number;
  readonly shoreMap?: THREE.Texture | null;
  readonly fogColor?: string | null;
  readonly fogNear?: number;
  readonly fogFar?: number;
  readonly opacity?: number;
}

export interface StylizedWaterUpdateInput {
  readonly elapsedSeconds?: number;
  readonly reducedMotion?: boolean;
  readonly nightIntensity?: number;
  readonly twilightPeak?: number;
  readonly opacity?: number;
  readonly sunDirX?: number;
  readonly sunDirY?: number;
  readonly sunDirZ?: number;
  readonly sunColor?: THREE.Color | null;
  readonly deepColor?: THREE.Color | null;
  readonly shallowColor?: THREE.Color | null;
  readonly skyReflectColor?: THREE.Color | null;
  readonly fogColor?: THREE.Color | null;
  readonly fogNear?: number;
  readonly fogFar?: number;
  readonly timeScale?: number;
  readonly isIranShahr?: boolean;
  readonly stormIntensity?: number;
  readonly cloudShadowTime?: number;
  readonly cloudShadowOpacity?: number;
  readonly cloudShadowScale?: number;
  readonly cloudShadowDirX?: number;
  readonly cloudShadowDirZ?: number;
}

export interface PostProcessingGateOptions {
  readonly graphicsQuality?: GraphicsQuality | string | null;
  readonly isAutoLite?: boolean;
  readonly isLowSafeMode?: boolean;
  readonly thermalPresetId?: string | null;
  readonly reducedMotion?: boolean;
  readonly isModalOverlayOpen?: boolean;
  readonly isSoftwareWebGL?: boolean;
  readonly isContextLost?: boolean;
}

export interface CinematicExposureInput {
  readonly rawNight?: number;
  readonly twilightPeak?: number;
  readonly isHellMode?: boolean;
  readonly isUnderwater?: boolean;
  readonly preferAgx?: boolean;
  readonly climateWarmth?: number;
}

export interface AtmosphericFogInput {
  readonly isCameraUnderwater?: boolean;
  readonly isOrbitalSpace?: boolean;
  readonly isHellMode?: boolean;
  readonly zoomFogFactor?: number;
  readonly rawNight?: number;
  readonly twilightPeak?: number;
  readonly fogNearMultiplier?: number;
  readonly fogFarMultiplier?: number;
}

export interface AtmosphericFogBounds {
  near: number;
  far: number;
}

export interface StylizedWaterUniforms {
  uTime: { value: number };
  uDeepColor: { value: THREE.Color };
  uShallowColor: { value: THREE.Color };
  uFoamColor: { value: THREE.Color };
  uSkyReflectColor: { value: THREE.Color };
  uGlintColor: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uNight: { value: number };
  uTwilight: { value: number };
  uOpacity: { value: number };
  uSheen: { value: number };
  uWorldSize: { value: number };
  uHasShoreMap: { value: number };
  uShoreMap: { value: THREE.Texture | null };
  uFogColor: { value: THREE.Color };
  uFogNear: { value: number };
  uFogFar: { value: number };
  uStormIntensity: { value: number };
  uCloudShadowTime: { value: number };
  uCloudShadowOpacity: { value: number };
  uCloudShadowScale: { value: number };
  uCloudShadowDirX: { value: number };
  uCloudShadowDirZ: { value: number };
  [uniform: string]: THREE.IUniform<unknown>;
}

export type StylizedWaterShaderMaterial = THREE.ShaderMaterial & {
  uniforms: StylizedWaterUniforms;
  userData: {
    stylizedWater?: boolean;
    waterQualityTier?: WaterQualityTier;
    sharedResource?: boolean;
    [key: string]: unknown;
  };
};

// Scratch colors used strictly outside render loops or during material creation
const _scratchBase = new THREE.Color();
const _scratchMixA = new THREE.Color();
const _scratchMixB = new THREE.Color();
const _scratchDeep = new THREE.Color();
const _scratchShallow = new THREE.Color();
const _scratchFoam = new THREE.Color();
const _scratchSky = new THREE.Color();
const _scratchGlint = new THREE.Color();

// Cached 1x1 neutral shore map (deep water, no foam) for SSR/test safety
let _fallbackShoreMap: THREE.DataTexture | null = null;

function getFallbackShoreMap(): THREE.DataTexture {
  if (_fallbackShoreMap) return _fallbackShoreMap;
  const data = new Uint8Array([255, 0, 0, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  tex.userData.sharedResource = true;
  _fallbackShoreMap = tex;
  return tex;
}

export function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function normalizeWaterQualityTier(
  quality?: WaterQualityTier | GraphicsQuality | string | null,
): WaterQualityTier {
  if (quality === 'low' || quality === 'medium' || quality === 'high') {
    return quality;
  }
  return 'medium';
}

function safeColorInto(target: THREE.Color, hex: string | null | undefined, fallbackHex: string): THREE.Color {
  try {
    if (typeof hex === 'string' && hex.trim().length > 0) {
      target.set(hex.trim());
      return target;
    }
  } catch {
    // Fall through to safe fallback color
  }
  target.set(fallbackHex);
  return target;
}

/**
 * Resolves turquoise-cosmic day/night water palette tuned for each biome and Iran-Shahr.
 */
export function resolveStylizedWaterPalette(
  options?: StylizedWaterPaletteOptions | null,
): StylizedWaterPalette {
  const isIranShahr = Boolean(options?.isIranShahr);
  const biomeTheme = typeof options?.biomeTheme === 'string' ? options.biomeTheme : 'balanced';
  const night = clampFinite(options?.nightIntensity, 0, 1, 0);

  const fallbackOcean = isIranShahr ? '#1298a8' : '#2d6e8e';
  safeColorInto(_scratchBase, options?.oceanColor, fallbackOcean);

  if (isIranShahr) {
    // Persian turquoise-lapis (فیروزه و لاجورد ایران‌شهر)
    _scratchMixA.set('#0b3556');
    _scratchMixB.set('#081e38');
    _scratchDeep.copy(_scratchBase).lerp(_scratchMixA, 0.52).lerp(_scratchMixB, night * 0.52);

    _scratchMixA.set('#28d4d2');
    _scratchMixB.set('#146a88');
    _scratchShallow.copy(_scratchBase).lerp(_scratchMixA, 0.62).lerp(_scratchMixB, night * 0.48);

    _scratchFoam.set('#e6faf8').lerp(_scratchMixB.set('#7dd3fc'), night * 0.42);
    _scratchSky.set('#7ce8f5').lerp(_scratchMixB.set('#1e3a5f'), night * 0.72);
    _scratchGlint.set('#fff3c4').lerp(_scratchMixB.set('#bae6fd'), night * 0.8);
  } else if (biomeTheme === 'arctic') {
    _scratchDeep.copy(_scratchBase).lerp(_scratchMixA.set('#0f2d4c'), 0.55).lerp(_scratchMixB.set('#09182c'), night * 0.5);
    _scratchShallow.copy(_scratchBase).lerp(_scratchMixA.set('#56c8e8'), 0.5).lerp(_scratchMixB.set('#1d5273'), night * 0.48);
    _scratchFoam.set('#f0f9ff').lerp(_scratchMixB.set('#93c5fd'), night * 0.4);
    _scratchSky.set('#9ad8ff').lerp(_scratchMixB.set('#1f355c'), night * 0.72);
    _scratchGlint.set('#fef9c3').lerp(_scratchMixB.set('#e0f2fe'), night * 0.82);
  } else if (biomeTheme === 'volcanic') {
    _scratchDeep.copy(_scratchBase).lerp(_scratchMixA.set('#122436'), 0.62).lerp(_scratchMixB.set('#0a101d'), night * 0.5);
    _scratchShallow.copy(_scratchBase).lerp(_scratchMixA.set('#237a8c'), 0.45).lerp(_scratchMixB.set('#1e3a4c'), night * 0.48);
    _scratchFoam.set('#cbd5e1').lerp(_scratchMixB.set('#94a3b8'), night * 0.35);
    _scratchSky.set('#7faec9').lerp(_scratchMixB.set('#2d2240'), night * 0.7);
    _scratchGlint.set('#fed7aa').lerp(_scratchMixB.set('#cbd5e1'), night * 0.78);
  } else if (biomeTheme === 'desert') {
    _scratchDeep.copy(_scratchBase).lerp(_scratchMixA.set('#0d4460'), 0.52).lerp(_scratchMixB.set('#0a2238'), night * 0.52);
    _scratchShallow.copy(_scratchBase).lerp(_scratchMixA.set('#2ec7be'), 0.58).lerp(_scratchMixB.set('#166075'), night * 0.48);
    _scratchFoam.set('#f5fbfa').lerp(_scratchMixB.set('#93c5fd'), night * 0.4);
    _scratchSky.set('#8fe2ed').lerp(_scratchMixB.set('#24385c'), night * 0.72);
    _scratchGlint.set('#fef08a').lerp(_scratchMixB.set('#bae6fd'), night * 0.8);
  } else {
    // Cosmic turquoise default (حس فیروزه‌ای-کیهانی)
    _scratchDeep.copy(_scratchBase).lerp(_scratchMixA.set('#0c3354'), 0.56).lerp(_scratchMixB.set('#091930'), night * 0.52);
    _scratchShallow.copy(_scratchBase).lerp(_scratchMixA.set('#22cbd4'), 0.52).lerp(_scratchMixB.set('#155e75'), night * 0.48);
    _scratchFoam.set('#e8fbff').lerp(_scratchMixB.set('#7dd3fc'), night * 0.42);
    _scratchSky.set('#86d6f7').lerp(_scratchMixB.set('#1e325c'), night * 0.72);
    _scratchGlint.set('#fef3c7').lerp(_scratchMixB.set('#bae6fd'), night * 0.82);
  }

  return {
    deepColorHex: `#${_scratchDeep.getHexString()}`,
    shallowColorHex: `#${_scratchShallow.getHexString()}`,
    foamColorHex: `#${_scratchFoam.getHexString()}`,
    skyReflectHex: `#${_scratchSky.getHexString()}`,
    glintColorHex: `#${_scratchGlint.getHexString()}`,
    sheenIntensity: isIranShahr ? 1.16 : biomeTheme === 'oceanic' ? 1.12 : 1.0,
  };
}

/**
 * Determines whether the stylized water shader should replace the base ocean material.
 * Hell mode keeps its animated lava texture material.
 */
export function shouldUseStylizedWaterShader(options: {
  isHellMode?: boolean;
  isAutoLite?: boolean;
  graphicsQuality?: GraphicsQuality | string | null;
}): boolean {
  if (options.isHellMode) return false;
  return true;
}

/**
 * Strict gate for mounting the lazy `PlanetPostProcessing` chunk.
 * Returns `true` ONLY when:
 * - graphicsQuality === 'high'
 * - NOT Auto-Lite / low safe mode / ultra_cool
 * - NOT reducedMotion
 * - NOT isModalOverlayOpen
 * - NOT software WebGL (SwiftShader/llvmpipe)
 * - NOT context lost
 */
export function shouldEnablePostProcessing(options: PostProcessingGateOptions): boolean {
  if (options.graphicsQuality !== 'high') return false;
  if (options.isAutoLite) return false;
  if (options.isLowSafeMode) return false;
  if (options.thermalPresetId === 'ultra_cool') return false;
  if (options.reducedMotion) return false;
  if (options.isModalOverlayOpen) return false;
  if (options.isSoftwareWebGL) return false;
  if (options.isContextLost) return false;
  return true;
}

/**
 * Detects whether the installed Three.js build provides `THREE.AgXToneMapping`.
 */
export function supportsAgxToneMapping(): boolean {
  return typeof (THREE as { AgXToneMapping?: number }).AgXToneMapping === 'number';
}

/**
 * Balanced AgX / ACESFilmic tone mapping exposure across day, golden hour, night, hell, and underwater.
 * Prevents blown-out daylight whites and overly dark nights without adding lights.
 */
export function computeCinematicExposure(input: CinematicExposureInput): number {
  if (input.isHellMode) return 1.08;
  if (input.isUnderwater) return 0.98;
  const night = clampFinite(input.rawNight, 0, 1, 0);
  const twilight = clampFinite(input.twilightPeak, 0, 1, 0);
  const agxLift = input.preferAgx === true && supportsAgxToneMapping() ? 0.05 : 0;
  const climateTint = clampFinite(input.climateWarmth, -0.03, 0.03, 0);
  // Day ~1.02, Golden Hour ~1.12, Night ~1.22 (+ subtle AgX highlight compensation)
  const exposure = 1.02 + twilight * 0.1 + night * 0.2 + agxLift + climateTint;
  return clampFinite(exposure, 0.9, 1.32, 1.05);
}

/**
 * Resolves the Three.js WebGLRenderer `toneMapping` mode according to the
 * `pmndrs/postprocessing` contract so frames are never double tone-mapped.
 * - When `PlanetPostProcessing` (`ToneMappingEffect`) is active: `THREE.NoToneMapping`.
 * - When inactive: defaults to `THREE.ACESFilmicToneMapping` (or `THREE.AgXToneMapping`
 *   when `options?.preferAgx === true` and supported by Three.js).
 */
export function resolveRendererToneMappingMode(
  isPostProcessingActive: boolean,
  options?: { preferAgx?: boolean },
): THREE.ToneMapping {
  if (isPostProcessingActive === true) {
    return THREE.NoToneMapping;
  }
  if (options?.preferAgx === true && supportsAgxToneMapping()) {
    return (THREE as { AgXToneMapping: THREE.ToneMapping }).AgXToneMapping;
  }
  return THREE.ACESFilmicToneMapping;
}

/**
 * Computes atmospheric fog bounds smoothly tuned for orbital, underwater, day, twilight, and night.
 * Mutates `out` in-place to stay strictly zero-allocation in `useFrame`.
 */
export function computeAtmosphericFogBoundsInPlace(
  input: AtmosphericFogInput,
  out: AtmosphericFogBounds,
): AtmosphericFogBounds {
  if (input.isHellMode) {
    out.near = 390;
    out.far = 1520;
    return out;
  }
  if (input.isCameraUnderwater) {
    out.near = 26;
    out.far = 360;
    return out;
  }
  if (input.isOrbitalSpace) {
    out.near = 4200;
    out.far = 9600;
    return out;
  }

  const zoom = clampFinite(input.zoomFogFactor, 0, 1, 0);
  const night = clampFinite(input.rawNight, 0, 1, 0);
  const twilight = clampFinite(input.twilightPeak, 0, 1, 0);
  const nearMult = clampFinite(input.fogNearMultiplier, 0.4, 2.5, 1);
  const farMult = clampFinite(input.fogFarMultiplier, 0.4, 2.5, 1);

  // Subtle atmospheric pull at twilight and night for cinematic horizon depth
  const nearBase = 420 + (760 - 420) * zoom;
  const farBase = 1680 + (2850 - 1680) * zoom;
  const nightDepthScale = 1 - night * 0.08 - twilight * 0.04;

  out.near = Math.max(120, nearBase * nightDepthScale * nearMult);
  out.far = Math.max(out.near + 240, farBase * (1 - night * 0.05) * farMult);
  return out;
}

/**
 * Generates a compact 128x128 RGBA coastline depth & foam DataTexture from terrain heights.
 * - R channel: normalized water depth (0 = shore/land, 1 = deep water)
 * - G channel: shoreline foam band mask (peaks right at the land-water interface)
 * Returns `null` when terrain sampler is missing; caller should dispose returned texture on unmount.
 */
export function buildWaterShoreDepthTexture(
  sampleTerrainHeight: (x: number, z: number) => number,
  options?: {
    worldSize?: number;
    waterLevel?: number;
    resolution?: number;
  },
): THREE.DataTexture | null {
  if (typeof sampleTerrainHeight !== 'function') return null;
  const worldSize = clampFinite(options?.worldSize, 64, 8192, 2400);
  const waterLevel = clampFinite(options?.waterLevel, -200, 200, -8.5);
  const res = Math.max(32, Math.min(256, Math.floor(clampFinite(options?.resolution, 32, 256, 128))));
  const half = worldSize * 0.5;
  const data = new Uint8Array(res * res * 4);

  for (let iy = 0; iy < res; iy += 1) {
    const vz = ((iy + 0.5) / res) * worldSize - half;
    for (let ix = 0; ix < res; ix += 1) {
      const vx = ((ix + 0.5) / res) * worldSize - half;
      const rawH = sampleTerrainHeight(vx, vz);
      const h = Number.isFinite(rawH) ? rawH : waterLevel - 16;
      const depth = waterLevel - h; // > 0 underwater, <= 0 on land

      // Shallow-to-deep ramp across 0..22 world units
      const depthNorm = Math.max(0, Math.min(1, depth / 22));
      // Soft shoreline mask peaking near depth ~0..5.5 units
      let shoreBand = 0;
      if (depth >= -2.5 && depth <= 7.5) {
        const distFromEdge = Math.abs(depth - 0.8);
        shoreBand = Math.max(0, Math.min(1, 1 - distFromEdge / 6.7));
      }

      const idx = (iy * res + ix) * 4;
      data[idx] = Math.round(depthNorm * 255);
      data[idx + 1] = Math.round(shoreBand * 255);
      data[idx + 2] = 0;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, res, res, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a single adaptive water plane BufferGeometry (0 extra draw calls) with
 * dense interior vertices inside `[-innerSize/2, +innerSize/2]` for crisp Gerstner
 * waves, seamlessly stretched outward to `±outerSize/2` for horizon continuity.
 */
export function createAdaptiveWaterPlaneGeometry(
  innerSize: number,
  outerSize: number,
  segments: number,
): THREE.BufferGeometry {
  const safeInner = Math.max(128, clampFinite(innerSize, 128, 8192, 2400));
  const safeOuter = Math.max(safeInner, clampFinite(outerSize, safeInner, 32000, safeInner * 5.5));
  const segs = Math.max(8, Math.min(128, Math.floor(clampFinite(segments, 8, 128, 48))));
  const halfInner = safeInner * 0.5;
  const halfOuter = safeOuter * 0.5;

  // Map normalized u in [-1, 1] -> dense inner 78% of grid spanning playable ocean, outer 22% stretched to horizon
  const mapCoord = (u: number): number => {
    const s = u < 0 ? -1 : 1;
    const a = Math.abs(u);
    const knee = 0.78;
    if (a <= knee) {
      return s * (a / knee) * halfInner;
    }
    const t = (a - knee) / (1 - knee);
    return s * (halfInner + (halfOuter - halfInner) * (t * t));
  };

  const geo = new THREE.PlaneGeometry(2, 2, segs, segs);
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i += 1) {
    const nx = posAttr.getX(i); // [-1, 1]
    const ny = posAttr.getY(i); // [-1, 1]
    posAttr.setXY(i, mapCoord(nx), mapCoord(ny));
  }
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function buildWaterVertexShader(tier: WaterQualityTier): string {
  const waveCount = resolveGerstnerWaveCount(tier, false, null);
  return /* glsl */ `
uniform float uTime;
uniform float uStormIntensity;
uniform float uWorldSize;

varying vec3 vWorldPos;
varying float vViewDepth;
varying vec3 vWaveNormal;
varying float vCrestFoam;

${buildGerstnerWavesVertexGlsl(waveCount)}

void main() {
  vec4 baseWorld = modelMatrix * vec4(position, 1.0);
  float halfWorld = max(1.0, uWorldSize * 0.5);
  float horizonDist = max(abs(baseWorld.x), abs(baseWorld.z));
  float waveFade = 1.0 - smoothstep(halfWorld * 0.92, halfWorld * 1.45, horizonDist);

  vec3 gDisp;
  vec3 gNormal;
  float gFoam;
  evaluateGerstnerWaves(baseWorld.xz, uTime, clamp(uStormIntensity, 0.0, 1.0), gDisp, gNormal, gFoam);

  baseWorld.xyz += gDisp * waveFade;
  vWorldPos = baseWorld.xyz;
  vWaveNormal = normalize(mix(vec3(0.0, 1.0, 0.0), gNormal, waveFade));
  vCrestFoam = gFoam * waveFade;

  vec4 mvPos = viewMatrix * baseWorld;
  vViewDepth = -mvPos.z;
  gl_Position = projectionMatrix * mvPos;
}
`;
}

function buildWaterFragmentShader(tier: WaterQualityTier): string {
  const defineHeader =
    tier === 'low'
      ? '#define WATER_TIER_LOW 1'
      : tier === 'medium'
        ? '#define WATER_TIER_MEDIUM 1'
        : '#define WATER_TIER_HIGH 1';

  return /* glsl */ `
${defineHeader}

uniform float uTime;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uFoamColor;
uniform vec3 uSkyReflectColor;
uniform vec3 uGlintColor;
uniform vec3 uSunDir;
uniform float uNight;
uniform float uTwilight;
uniform float uOpacity;
uniform float uSheen;
uniform float uWorldSize;
uniform float uHasShoreMap;
uniform sampler2D uShoreMap;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uStormIntensity;
uniform float uCloudShadowTime;
uniform float uCloudShadowOpacity;
uniform float uCloudShadowScale;
uniform float uCloudShadowDirX;
uniform float uCloudShadowDirZ;

varying vec3 vWorldPos;
varying float vViewDepth;
varying vec3 vWaveNormal;
varying float vCrestFoam;

float shallowCausticLayer(vec2 p, float t) {
  float a = sin(p.x * 0.088 + p.y * 0.044 + t * 0.88);
  float b = cos(p.x * 0.062 - p.y * 0.098 - t * 0.74);
  float ridge = 1.0 - abs(a * b);
  return smoothstep(0.68, 0.99, ridge);
}

#ifdef WATER_TIER_HIGH
float secondaryCausticLayer(vec2 p, float t) {
  float c = sin(p.x * 0.145 - p.y * 0.112 + t * 1.12 + 1.7);
  float d = cos(p.x * 0.104 + p.y * 0.162 - t * 0.94 + 0.6);
  float ridge = 1.0 - abs(c * d);
  return smoothstep(0.72, 0.99, ridge);
}
#endif

void main() {
  vec2 xz = vWorldPos.xz;
  float halfWorld = max(1.0, uWorldSize * 0.5);
  vec2 shoreUv = clamp((xz + halfWorld) / max(1.0, uWorldSize), 0.0, 1.0);
  float insideWorld =
    step(-halfWorld, xz.x) *
    step(xz.x, halfWorld) *
    step(-halfWorld, xz.y) *
    step(xz.y, halfWorld);

  float depth01 = 0.88;
  float shoreBand = 0.0;

#ifndef WATER_TIER_LOW
  if (uHasShoreMap > 0.5 && insideWorld > 0.5) {
    vec2 shoreSample = texture2D(uShoreMap, shoreUv).rg;
    depth01 = shoreSample.r;
    shoreBand = shoreSample.g;
  }
#else
  // Cheap radial depth fallback for low/Auto-Lite tier (avoids extra texture fetch)
  float radialDist = length(xz) / halfWorld;
  depth01 = smoothstep(0.18, 0.92, radialDist) * 0.55 + 0.35;
#endif

  float storm = clamp(uStormIntensity, 0.0, 1.0);
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(uSunDir);

#ifdef WATER_TIER_LOW
  vec3 normal = normalize(vWaveNormal);
  float shallowFactor = smoothstep(0.0, 0.78, depth01);
  vec3 waterColor = mix(uShallowColor, uDeepColor, shallowFactor);
  // Simplified single-layer caustic tint in shallow water
  float lowCaustic = shallowCausticLayer(xz * 0.75, uTime) * (1.0 - smoothstep(0.12, 0.65, depth01));
  waterColor += uSkyReflectColor * lowCaustic * (0.10 * (1.0 - uNight * 0.6));
  float ndotv = clamp(dot(normal, viewDir), 0.0, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - ndotv, 3.6);
  waterColor = mix(waterColor, uSkyReflectColor, clamp(fresnel * (0.34 + uTwilight * 0.14), 0.0, 0.52));
  float crestMask = clamp(vCrestFoam * (0.35 + storm * 0.45), 0.0, 0.55);
  waterColor = mix(waterColor, uFoamColor, crestMask);
  float clearOpenAlpha = clamp(uOpacity * (0.62 + 0.16 * shallowFactor), 0.16, ${WATER_MAX_OPEN_ALPHA.toFixed(2)});
  float alpha = clamp(mix(clearOpenAlpha, min(0.62, clearOpenAlpha + 0.16), crestMask * 0.7 + fresnel * 0.25), 0.16, 0.62);
#else
  // Combine analytical Gerstner normal with fine capillary wave ripple detail
  float detailNx = cos(xz.x * 0.14 + xz.y * 0.08 + uTime * 1.45) * (0.045 + storm * 0.055);
  float detailNz = sin(xz.x * 0.09 - xz.y * 0.16 - uTime * 1.28) * (0.045 + storm * 0.055);
#ifdef WATER_TIER_HIGH
  detailNx += cos(xz.x * 0.26 - xz.y * 0.21 + uTime * 2.15) * (0.032 + storm * 0.04);
  detailNz += sin(xz.x * 0.22 + xz.y * 0.29 - uTime * 1.92) * (0.032 + storm * 0.04);
#endif
  vec3 normal = normalize(vec3(vWaveNormal.x + detailNx, max(0.25, vWaveNormal.y), vWaveNormal.z + detailNz));

  // Depth absorption: luminous turquoise shallows -> deep cosmic sapphire ocean
  float shallowFactor = smoothstep(0.0, 0.72, depth01);
  vec3 absorptionDeep = mix(uDeepColor, uDeepColor * vec3(0.72, 0.84, 0.96), smoothstep(0.45, 1.0, depth01));
  vec3 waterColor = mix(uShallowColor, absorptionDeep, shallowFactor);

  // Subsurface scattering tint when wave crests catch the sunlight
  float crestLight = smoothstep(0.08, 0.85, vCrestFoam) * (0.45 + 0.55 * max(0.0, dot(sunDir, -viewDir)));
  vec3 sssTint = mix(uShallowColor, vec3(0.22, 0.92, 0.88), 0.55);
  waterColor = mix(waterColor, sssTint, clamp(crestLight * 0.28 * (1.0 - uNight * 0.65), 0.0, 0.28));

  // Animated water caustics concentrated strictly in shallow basins
  float causticMask = (1.0 - smoothstep(0.12, 0.76, depth01)) * (1.0 - uNight * 0.55);
  float caustic = shallowCausticLayer(xz, uTime);
#ifdef WATER_TIER_HIGH
  caustic = clamp(caustic * 0.65 + secondaryCausticLayer(xz, uTime) * 0.62, 0.0, 1.0);
  waterColor += mix(uSkyReflectColor, vec3(0.72, 0.98, 1.0), 0.35) * caustic * causticMask * (0.24 * uSheen);
#else
  waterColor += uSkyReflectColor * caustic * causticMask * (0.15 * uSheen);
#endif

  // Smart Schlick Fresnel sky & golden-hour/sunset environment reflection (zero double-render pass)
  float ndotv = clamp(dot(normal, viewDir), 0.0, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - ndotv, ${tier === 'high' ? '3.8' : '3.4'});
  vec3 reflDir = reflect(-viewDir, normal);
  float horizonGlow = pow(1.0 - clamp(reflDir.y, 0.0, 1.0), 2.4);
  vec3 sunsetTint = mix(uSkyReflectColor, uGlintColor, uTwilight * 0.62);
  vec3 skyEnvColor = mix(uSkyReflectColor, sunsetTint, horizonGlow * (0.45 + uTwilight * 0.45));
  float reflStrength = ${tier === 'high' ? '0.62' : '0.48'} + uTwilight * 0.16;
  waterColor = mix(waterColor, skyEnvColor, clamp(fresnel * reflStrength, 0.0, 0.74));

  // Crisp stylized specular sun/moon glint along analytical Gerstner slopes
  vec3 halfVec = normalize(sunDir + viewDir);
  float specPower = ${tier === 'high' ? '112.0' : '56.0'};
  float rawSpec = pow(max(dot(normal, halfVec), 0.0), specPower);
  float sparkle = smoothstep(0.42, 0.92, rawSpec);
  float glintBoost = mix(1.08, 0.74, uNight) * uSheen;
  waterColor += uGlintColor * (rawSpec * 0.68 + sparkle * 0.56) * glintBoost;

  // Jacobian crest foam + animated shoreline foam hugging coastlines
  float foamNoise = 0.5 + 0.5 * sin(xz.x * 0.16 + uTime * 1.35 + sin(xz.y * 0.14 - uTime * 0.95));
  float shoreFoamMask = smoothstep(0.28, 0.88, shoreBand * (0.68 + 0.52 * foamNoise));
  float innerRimFoam = smoothstep(0.72, 0.96, shoreBand);
  float crestFoamBreakup = 0.55 + 0.45 * foamNoise;
  float crestWhitecap = smoothstep(0.20, 0.88, vCrestFoam * crestFoamBreakup * (0.68 + storm * 0.65));
  float totalFoam = clamp(max(max(shoreFoamMask * 0.82, innerRimFoam * 0.92), crestWhitecap * 0.78), 0.0, 0.92);
  waterColor = mix(waterColor, uFoamColor, totalFoam);

  // Strict alpha cap preserves UnderwaterDomeCitadel3D visibility from both above & below
  float clearOpenAlpha = clamp(uOpacity * (0.64 + 0.18 * shallowFactor), 0.16, ${WATER_MAX_OPEN_ALPHA.toFixed(2)});
  float foamLift = clamp(totalFoam + fresnel * 0.20, 0.0, 1.0);
  float alpha = clamp(mix(clearOpenAlpha, min(${WATER_MAX_FOAM_ALPHA.toFixed(2)}, clearOpenAlpha + 0.24), foamLift), 0.16, ${WATER_MAX_FOAM_ALPHA.toFixed(2)});
#endif

  // Soft drifting cloud shadows synced with wind & terrain (0 extra Draw Calls)
  if (uCloudShadowOpacity > 0.002) {
    vec2 csDrift = vec2(uCloudShadowDirX, uCloudShadowDirZ) * (uCloudShadowTime * 11.5);
    vec2 csUv = (xz - csDrift) * uCloudShadowScale;
    float csA = sin(csUv.x * 2.1 + sin(csUv.y * 1.4)) * cos(csUv.y * 1.9 - csUv.x * 0.65);
    float csB = sin(csUv.x * 4.3 - csUv.y * 3.1 + 1.2) * 0.42;
    float csMask = smoothstep(0.24, 0.78, csA * 0.72 + csB * 0.48 + 0.16);
    waterColor *= (1.0 - csMask * uCloudShadowOpacity * 0.85);
  }

  // Distance fog synchronized with scene horizon
  float fogSpan = max(1.0, uFogFar - uFogNear);
  float fogFactor = clamp((vViewDepth - uFogNear) / fogSpan, 0.0, 1.0);
  waterColor = mix(waterColor, uFogColor, fogFactor * fogFactor);

  gl_FragColor = vec4(waterColor, alpha);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
}

/**
 * Creates a WebGL-compatible stylized water THREE.ShaderMaterial for the given quality tier.
 */
export function createStylizedWaterShaderMaterial(
  options?: StylizedWaterShaderOptions,
): StylizedWaterShaderMaterial {
  const tier = normalizeWaterQualityTier(options?.quality);
  const palette = resolveStylizedWaterPalette({
    oceanColor: options?.oceanColor,
    biomeTheme: options?.biomeTheme,
    isIranShahr: options?.isIranShahr,
    nightIntensity: options?.nightIntensity,
  });

  const shoreMap = options?.shoreMap ?? null;
  const effectiveShoreMap = shoreMap ?? getFallbackShoreMap();
  const fogNear = clampFinite(options?.fogNear, 10, 12000, 420);
  const fogFar = Math.max(fogNear + 60, clampFinite(options?.fogFar, 60, 16000, 1680));

  const uniforms: StylizedWaterUniforms = {
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color(palette.deepColorHex) },
    uShallowColor: { value: new THREE.Color(palette.shallowColorHex) },
    uFoamColor: { value: new THREE.Color(palette.foamColorHex) },
    uSkyReflectColor: { value: new THREE.Color(palette.skyReflectHex) },
    uGlintColor: { value: new THREE.Color(palette.glintColorHex) },
    uSunDir: { value: new THREE.Vector3(0.55, 0.65, 0.52).normalize() },
    uNight: { value: clampFinite(options?.nightIntensity, 0, 1, 0) },
    uTwilight: { value: 0 },
    uOpacity: { value: clampFinite(options?.opacity, 0.15, 0.98, 0.72) },
    uSheen: { value: palette.sheenIntensity },
    uWorldSize: { value: clampFinite(options?.worldSize, 64, 8192, 2400) },
    uHasShoreMap: { value: shoreMap ? 1 : 0 },
    uShoreMap: { value: effectiveShoreMap },
    uFogColor: { value: safeColorInto(new THREE.Color(), options?.fogColor, '#9cc9e8') },
    uFogNear: { value: fogNear },
    uFogFar: { value: fogFar },
    uStormIntensity: { value: 0 },
    uCloudShadowTime: { value: 0 },
    uCloudShadowOpacity: { value: 0 },
    uCloudShadowScale: { value: 0.0046 },
    uCloudShadowDirX: { value: 0.84 },
    uCloudShadowDirZ: { value: 0.54 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: buildWaterVertexShader(tier),
    fragmentShader: buildWaterFragmentShader(tier),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false, // Handled cleanly inside shader with exact horizon fog uniforms
    toneMapped: true,
  }) as StylizedWaterShaderMaterial;

  material.userData.stylizedWater = true;
  material.userData.waterQualityTier = tier;

  return material;
}

/**
 * Updates stylized water uniforms in-place with ZERO object allocations.
 * Freezes `uTime` when `reducedMotion` is true.
 */
export function updateStylizedWaterUniforms(
  material: StylizedWaterShaderMaterial | null | undefined,
  input: StylizedWaterUpdateInput,
): void {
  if (!material || !material.uniforms) return;
  const u = material.uniforms;

  if (!input.reducedMotion && typeof input.elapsedSeconds === 'number' && Number.isFinite(input.elapsedSeconds)) {
    const scale = clampFinite(input.timeScale, 0, 4, 1);
    u.uTime.value = Math.max(0, input.elapsedSeconds * scale);
  }

  if (input.nightIntensity !== undefined) {
    u.uNight.value = clampFinite(input.nightIntensity, 0, 1, u.uNight.value);
  }

  if (input.twilightPeak !== undefined) {
    u.uTwilight.value = clampFinite(input.twilightPeak, 0, 1, u.uTwilight.value);
  }

  if (input.opacity !== undefined) {
    u.uOpacity.value = clampFinite(input.opacity, 0.15, 0.98, u.uOpacity.value);
  }

  if (input.isIranShahr !== undefined) {
    u.uSheen.value = input.isIranShahr ? 1.16 : 1.0;
  }

  if (
    input.sunDirX !== undefined &&
    input.sunDirY !== undefined &&
    input.sunDirZ !== undefined
  ) {
    const sx = Number.isFinite(input.sunDirX) ? input.sunDirX : 0.55;
    const sy = Number.isFinite(input.sunDirY) ? input.sunDirY : 0.65;
    const sz = Number.isFinite(input.sunDirZ) ? input.sunDirZ : 0.52;
    const lenSq = sx * sx + sy * sy + sz * sz;
    if (lenSq > 0.0001) {
      const invLen = 1 / Math.sqrt(lenSq);
      u.uSunDir.value.set(sx * invLen, Math.max(0.12, Math.abs(sy * invLen)), sz * invLen);
    }
  }

  if (input.sunColor) {
    u.uGlintColor.value.copy(input.sunColor);
  }
  if (input.deepColor) {
    u.uDeepColor.value.copy(input.deepColor);
  }
  if (input.shallowColor) {
    u.uShallowColor.value.copy(input.shallowColor);
  }
  if (input.skyReflectColor) {
    u.uSkyReflectColor.value.copy(input.skyReflectColor);
  }
  if (input.fogColor) {
    u.uFogColor.value.copy(input.fogColor);
  }
  if (input.fogNear !== undefined) {
    u.uFogNear.value = clampFinite(input.fogNear, 10, 12000, u.uFogNear.value);
  }
  if (input.fogFar !== undefined) {
    u.uFogFar.value = Math.max(u.uFogNear.value + 60, clampFinite(input.fogFar, 60, 16000, u.uFogFar.value));
  }
  if (input.stormIntensity !== undefined) {
    u.uStormIntensity.value = clampFinite(input.stormIntensity, 0, 1, u.uStormIntensity.value);
  }
  if (!input.reducedMotion && input.cloudShadowTime !== undefined) {
    u.uCloudShadowTime.value = clampFinite(input.cloudShadowTime, 0, 1e6, u.uCloudShadowTime.value);
  }
  if (input.cloudShadowOpacity !== undefined) {
    u.uCloudShadowOpacity.value = clampFinite(input.cloudShadowOpacity, 0, 0.45, u.uCloudShadowOpacity.value);
  }
  if (input.cloudShadowScale !== undefined) {
    u.uCloudShadowScale.value = clampFinite(input.cloudShadowScale, 0.0005, 0.05, u.uCloudShadowScale.value);
  }
  if (input.cloudShadowDirX !== undefined) {
    u.uCloudShadowDirX.value = clampFinite(input.cloudShadowDirX, -1, 1, u.uCloudShadowDirX.value);
  }
  if (input.cloudShadowDirZ !== undefined) {
    u.uCloudShadowDirZ.value = clampFinite(input.cloudShadowDirZ, -1, 1, u.uCloudShadowDirZ.value);
  }
}

/**
 * Safely disposes a stylized water material without ever disposing the shared 1x1 fallback map.
 */
export function disposeStylizedWaterMaterial(
  material: StylizedWaterShaderMaterial | null | undefined,
  ownedShoreMap?: THREE.Texture | null,
): void {
  if (ownedShoreMap && !ownedShoreMap.userData?.sharedResource) {
    ownedShoreMap.dispose();
  }
  if (material) {
    material.dispose();
  }
}
