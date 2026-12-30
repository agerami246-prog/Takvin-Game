/**
 * Takvin: Architect of Planets — Living PBR Wind, Cloth, SSS, Foliage Bending & Fresnel Rim Shaders
 *
 * Injects lightweight, GPU-driven shader enhancements into `THREE.MeshStandardMaterial` via
 * `material.onBeforeCompile`:
 * - Level 1–3: Living PBR wind sway (`foliage`, `grass`, `flag`).
 * - Level 4:
 *   1. Interactive Foliage Bending (`uTramplePoints[6]`, Zero-Allocation in `useFrame`).
 *   2. Backlit Subsurface Scattering (SSS) on canopies, flags, sails & awnings.
 *   3. Pinned Vertex Cloth simulation (`patchClothAndSssIntoMaterial`) with optional
 *      sail/height mask so composite `InstancedMesh` boats animate strictly their sail (+0 Draw Calls).
 *   4. Combat Fresnel Rim Light (`patchFresnelRimIntoMaterial`) for clear silhouettes at night/fog.
 *
 * Engineering guarantees:
 * - Zero extra runtime dependencies and +0 Draw Calls across all meshes.
 * - Zero per-frame heap allocations inside `controller.update(...)` / cloth uniform updates.
 * - Full freeze of `uWindTime` / `uClothTime` when `prefersReducedMotion` is `true`.
 * - Strict `Number.isFinite` clamping against `NaN` / `Infinity` / negative inputs.
 * - Deterministic `customProgramCacheKey` for WebGL shader program reuse.
 */

import * as THREE from 'three';
import {
  DEFAULT_FRESNEL_RIM_POWER,
  MAX_FRESNEL_RIM_INTENSITY,
  MAX_TRAMPLE_POINTS,
} from './livingPhysicsAndIkEngine';

export type LivingWindMode = 'foliage' | 'grass' | 'flag';

export const DEFAULT_WIND_BASE_STRENGTH = 0.28 as const;
export const MIN_WIND_STRENGTH = 0 as const;
export const MAX_WIND_STRENGTH = 1.6 as const;
export const MAX_SENSORY_WIND_GAIN_REF = 0.065 as const;
export const WIND_SHADER_CACHE_VERSION = 'v1' as const;
export const CLOTH_SHADER_CACHE_VERSION = 'v1' as const;
export const FRESNEL_RIM_CACHE_VERSION = 'v1' as const;
export const DEFAULT_SSS_STRENGTH = 0.42 as const;
export const DEFAULT_SSS_COLOR_HEX = '#ffe4a3' as const;

export interface ScalarUniformRef {
  value: number;
}

export interface Vector3UniformRef {
  value: THREE.Vector3;
}

export interface Vector4ArrayUniformRef {
  value: THREE.Vector4[];
}

export interface ColorUniformRef {
  value: THREE.Color;
}

export interface LivingWindSharedUniforms {
  readonly uWindTime: ScalarUniformRef;
  readonly uWindStrength: ScalarUniformRef;
  readonly uWindDirX: ScalarUniformRef;
  readonly uWindDirZ: ScalarUniformRef;
  /** Pre-allocated 6-slot `(worldX, worldZ, radius, strength)` array for grass/bush bending. */
  readonly uTramplePoints: Vector4ArrayUniformRef;
  readonly uTrampleCount: ScalarUniformRef;
  /** Pre-allocated normalized sun direction (surface -> sun) for backlit SSS. */
  readonly uSunDir: Vector3UniformRef;
  readonly uSssStrength: ScalarUniformRef;
  readonly uSssColor: ColorUniformRef;
}

export interface LivingWindUpdateOptions {
  readonly prefersReducedMotion?: boolean;
  readonly windStrength?: number;
  readonly enabled?: boolean;
  readonly dirX?: number;
  readonly dirZ?: number;
  readonly sunDirX?: number;
  readonly sunDirY?: number;
  readonly sunDirZ?: number;
  readonly sssStrength?: number;
  readonly trampleCount?: number;
}

export interface LivingWindController {
  readonly uniforms: LivingWindSharedUniforms;
  getElapsedTime: () => number;
  getStrength: () => number;
  update: (dtSeconds: number, options?: LivingWindUpdateOptions) => void;
  /** Zero-allocation in-place mutation of one trample slot (`0..5`). */
  setTramplePointInPlace: (
    index: number,
    worldX: number,
    worldZ: number,
    radius: number,
    strength: number,
  ) => void;
  setTrampleCount: (count: number) => void;
  setSunDirection: (x: number, y: number, z: number) => void;
  setSssStrength: (strength: number) => void;
  reset: (initialStrength?: number) => void;
}

export interface LivingWindMaterialOptions {
  readonly mode: LivingWindMode;
  readonly enabled?: boolean;
  /** For `foliage`/`grass`: local min Y anchored rigidly. For `flag`: local pinned X edge. */
  readonly baseOffset?: number;
  /** For `foliage`/`grass`: local max Y receiving full sway. For `flag`: local free tip X edge. */
  readonly topOffset?: number;
  /** Maximum displacement amplitude in local mesh units before multiplying by `uWindStrength`. */
  readonly amplitude?: number;
  /** Enables lightweight backlit Subsurface Scattering (defaults true on `foliage` and `flag`). */
  readonly enableSss?: boolean;
  /** Enables `uTramplePoints[6]` grass/bush bending (defaults true on `grass`). */
  readonly enableFoliageBend?: boolean;
  /** Maximum bend distance in world units for foliage bending. */
  readonly maxBend?: number;
}

export interface ClothSssUniformRefs {
  readonly uClothTime: ScalarUniformRef;
  readonly uClothStrength: ScalarUniformRef;
  readonly uSunDir: Vector3UniformRef;
  readonly uSssStrength: ScalarUniformRef;
}

export interface ClothSssMaterialOptions {
  readonly enabled?: boolean;
  readonly pinAxis?: 'x' | 'y' | 'z';
  readonly pinStart?: number;
  readonly pinEnd?: number;
  readonly amplitude?: number;
  readonly twoFrequency?: boolean;
  readonly enableSss?: boolean;
  readonly sssColorHex?: string;
  readonly sssStrength?: number;
  /** Optional local Y floor below which vertices stay rigid (e.g., boat hull vs sail). */
  readonly minLocalY?: number;
  /** Optional vertex-color luminance floor `[0..1]` isolating bright sail/cloth vertices. */
  readonly minColorLuminance?: number;
  /** Optional external shared uniform refs (e.g., from `LivingWindController`). */
  readonly timeRef?: ScalarUniformRef;
  readonly strengthRef?: ScalarUniformRef;
  readonly sunDirRef?: Vector3UniformRef;
}

export interface FresnelRimMaterialOptions {
  readonly enabled?: boolean;
  readonly rimColorHex?: string;
  readonly rimPower?: number;
  readonly rimIntensity?: number;
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Sanitizes wind strength into `[0, MAX_WIND_STRENGTH]`, protecting against `NaN`, `Infinity`,
 * and negative numbers.
 */
export function sanitizeWindStrength(
  raw: unknown,
  fallback: number = DEFAULT_WIND_BASE_STRENGTH,
): number {
  const safeFallback = clampFinite(
    fallback,
    MIN_WIND_STRENGTH,
    MAX_WIND_STRENGTH,
    DEFAULT_WIND_BASE_STRENGTH,
  );
  return clampFinite(raw, MIN_WIND_STRENGTH, MAX_WIND_STRENGTH, safeFallback);
}

/**
 * Maps `takvinAiSensoryBridge`'s `windGain` (`0..0.065`) into a visually calm, bounded
 * vertex-shader wind strength (`~0.28..1.18`).
 */
export function resolveWindStrengthFromSensory(
  windGain: unknown,
  baseStrength: number = DEFAULT_WIND_BASE_STRENGTH,
): number {
  const safeBase = sanitizeWindStrength(baseStrength, DEFAULT_WIND_BASE_STRENGTH);
  const safeGain = clampFinite(windGain, 0, MAX_SENSORY_WIND_GAIN_REF * 2, 0);
  const normalized = Math.min(1, safeGain / MAX_SENSORY_WIND_GAIN_REF);
  return sanitizeWindStrength(safeBase + normalized * 0.85, safeBase);
}

/**
 * Determines whether the vertex wind shader should be active for the current thermal/a11y state.
 */
export function shouldEnableLivingWindShader(
  graphicsQuality: string | null | undefined,
  isLowSafeMode?: boolean,
  prefersReducedMotion?: boolean,
): boolean {
  if (prefersReducedMotion === true) return false;
  if (isLowSafeMode === true) return false;
  if (graphicsQuality === 'low') return false;
  return true;
}

/**
 * Builds a reusable, zero-allocation wind + foliage-bending + SSS uniform controller.
 * All bound PBR materials reference the exact same uniform `{ value }` objects, so updating
 * `controller.update(dt, ...)` updates the entire forest, meadow, and flag set in O(1).
 */
export function createLivingWindController(
  initialStrength: number = DEFAULT_WIND_BASE_STRENGTH,
): LivingWindController {
  const safeInitial = sanitizeWindStrength(initialStrength, DEFAULT_WIND_BASE_STRENGTH);
  const uWindTime: ScalarUniformRef = { value: 0 };
  const uWindStrength: ScalarUniformRef = { value: safeInitial };
  const uWindDirX: ScalarUniformRef = { value: 0.84 };
  const uWindDirZ: ScalarUniformRef = { value: 0.54 };

  const trampleArray: THREE.Vector4[] = [];
  for (let i = 0; i < MAX_TRAMPLE_POINTS; i += 1) {
    trampleArray.push(new THREE.Vector4(0, 0, 1, 0));
  }
  const uTramplePoints: Vector4ArrayUniformRef = { value: trampleArray };
  const uTrampleCount: ScalarUniformRef = { value: 0 };
  const uSunDir: Vector3UniformRef = { value: new THREE.Vector3(0.55, 0.65, 0.52).normalize() };
  const uSssStrength: ScalarUniformRef = { value: DEFAULT_SSS_STRENGTH };
  const uSssColor: ColorUniformRef = { value: new THREE.Color(DEFAULT_SSS_COLOR_HEX) };

  const uniforms: LivingWindSharedUniforms = {
    uWindTime,
    uWindStrength,
    uWindDirX,
    uWindDirZ,
    uTramplePoints,
    uTrampleCount,
    uSunDir,
    uSssStrength,
    uSssColor,
  };

  const setSunDirection = (x: number, y: number, z: number): void => {
    const sx = typeof x === 'number' && Number.isFinite(x) ? x : 0.55;
    const sy = typeof y === 'number' && Number.isFinite(y) ? y : 0.65;
    const sz = typeof z === 'number' && Number.isFinite(z) ? z : 0.52;
    const len = Math.hypot(sx, sy, sz);
    if (len > 0.0001 && Number.isFinite(len)) {
      uSunDir.value.set(sx / len, sy / len, sz / len);
    }
  };

  const setTramplePointInPlace = (
    index: number,
    worldX: number,
    worldZ: number,
    radius: number,
    strength: number,
  ): void => {
    if (!Number.isInteger(index) || index < 0 || index >= MAX_TRAMPLE_POINTS) return;
    const slot = trampleArray[index];
    slot.set(
      typeof worldX === 'number' && Number.isFinite(worldX) ? worldX : 0,
      typeof worldZ === 'number' && Number.isFinite(worldZ) ? worldZ : 0,
      clampFinite(radius, 0, 200, 0),
      clampFinite(strength, 0, 2, 0),
    );
  };

  const setTrampleCount = (count: number): void => {
    uTrampleCount.value = Math.min(
      MAX_TRAMPLE_POINTS,
      Math.max(0, Math.floor(clampFinite(count, 0, MAX_TRAMPLE_POINTS, 0))),
    );
  };

  const setSssStrength = (strength: number): void => {
    uSssStrength.value = clampFinite(strength, 0, 1.0, DEFAULT_SSS_STRENGTH);
  };

  return {
    uniforms,
    getElapsedTime: () => uWindTime.value,
    getStrength: () => uWindStrength.value,
    setTramplePointInPlace,
    setTrampleCount,
    setSunDirection,
    setSssStrength,
    update: (dtSeconds: number, options?: LivingWindUpdateOptions) => {
      const reducedMotion = Boolean(options?.prefersReducedMotion);
      const enabled = options?.enabled !== false;

      if (options && options.dirX !== undefined && options.dirZ !== undefined) {
        const dx = typeof options.dirX === 'number' && Number.isFinite(options.dirX) ? options.dirX : 0.84;
        const dz = typeof options.dirZ === 'number' && Number.isFinite(options.dirZ) ? options.dirZ : 0.54;
        const len = Math.hypot(dx, dz);
        if (len > 0.0001 && Number.isFinite(len)) {
          uWindDirX.value = dx / len;
          uWindDirZ.value = dz / len;
        }
      }

      if (
        options &&
        options.sunDirX !== undefined &&
        options.sunDirY !== undefined &&
        options.sunDirZ !== undefined
      ) {
        setSunDirection(options.sunDirX, options.sunDirY, options.sunDirZ);
      }

      if (options && options.sssStrength !== undefined) {
        setSssStrength(options.sssStrength);
      }

      // Hard stop on reduced motion or disabled low-quality shader mode
      if (reducedMotion || !enabled) {
        uWindStrength.value = 0;
        uTrampleCount.value = 0;
        return;
      }

      if (options && options.trampleCount !== undefined) {
        setTrampleCount(options.trampleCount);
      }

      const safeDt = clampFinite(dtSeconds, 0, 0.1, 0);
      uWindTime.value += safeDt;

      if (options && options.windStrength !== undefined) {
        uWindStrength.value = sanitizeWindStrength(options.windStrength, uWindStrength.value);
      }
    },
    reset: (nextStrength?: number) => {
      uWindTime.value = 0;
      uWindStrength.value = sanitizeWindStrength(
        nextStrength ?? safeInitial,
        DEFAULT_WIND_BASE_STRENGTH,
      );
      uWindDirX.value = 0.84;
      uWindDirZ.value = 0.54;
      uTrampleCount.value = 0;
      for (let i = 0; i < MAX_TRAMPLE_POINTS; i += 1) {
        trampleArray[i].set(0, 0, 1, 0);
      }
      uSunDir.value.set(0.55, 0.65, 0.52).normalize();
      uSssStrength.value = DEFAULT_SSS_STRENGTH;
    },
  };
}

/**
 * Generates deterministic GLSL vertex displacement snippet injected after `#include <begin_vertex>`.
 * Kept as a pure exported helper so tests can verify GLSL anchors and uniform wiring without WebGL.
 */
export function buildLivingWindVertexChunk(
  mode: LivingWindMode,
  options?: { enableFoliageBend?: boolean; enableSss?: boolean },
): string {
  const enableFoliageBend = options?.enableFoliageBend !== false && mode === 'grass';
  const enableSss = options?.enableSss !== false && (mode === 'foliage' || mode === 'flag');

  const originBlock = `
#ifdef USE_INSTANCING
  vec3 takvinWindOrigin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float takvinInstScaleXZ = max(0.25, length(vec3(instanceMatrix[0].x, instanceMatrix[0].y, instanceMatrix[0].z)));
#else
  vec3 takvinWindOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float takvinInstScaleXZ = 1.0;
#endif
float takvinWindPhase = takvinWindOrigin.x * 0.045 + takvinWindOrigin.z * 0.037;`;

  const sssVaryingAssign = enableSss
    ? `\nvTakvinSunView = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);`
    : '';

  if (mode === 'flag') {
    return `${originBlock}
float takvinFlagPin = clamp((position.x - uWindBase) / max(0.001, (uWindTop - uWindBase)), 0.0, 1.0);
float takvinFlagMask = smoothstep(0.0, 0.92, takvinFlagPin);
float takvinFlagWave = sin(uWindTime * 4.4 - position.x * 2.5 + takvinWindPhase * 1.4)
  + 0.32 * sin(uWindTime * 7.8 - position.x * 4.2 + position.y * 1.9);
float takvinFlagAmp = uWindStrength * takvinFlagMask * uWindAmplitude;
transformed.z += takvinFlagWave * takvinFlagAmp;
transformed.y += cos(uWindTime * 3.1 - position.x * 2.1 + takvinWindPhase) * takvinFlagAmp * 0.22;${sssVaryingAssign}`;
  }

  if (mode === 'grass') {
    const trampleBlock = enableFoliageBend
      ? `
if (uTrampleCount > 0.5) {
  vec2 takvinBendAcc = vec2(0.0);
  float takvinBendWeight = 0.0;
  for (int ti = 0; ti < ${MAX_TRAMPLE_POINTS}; ti++) {
    if (float(ti) < uTrampleCount) {
      vec4 tp = uTramplePoints[ti];
      vec2 tDelta = takvinWindOrigin.xz - tp.xy;
      float tDistSq = dot(tDelta, tDelta);
      float tRad = max(0.001, tp.z);
      if (tDistSq < tRad * tRad && tp.w > 0.001) {
        float tDist = sqrt(tDistSq);
        float tFall = 1.0 - tDist / tRad;
        float tW = tFall * tFall * clamp(tp.w, 0.0, 2.0);
        vec2 tDir = tDist > 0.001 ? (tDelta / tDist) : vec2(1.0, 0.0);
        takvinBendAcc += tDir * tW;
        takvinBendWeight += tW;
      }
    }
  }
  vec2 takvinBendXZ = takvinBendAcc * uMaxFoliageBend;
  float takvinBendMag = length(takvinBendXZ);
  if (takvinBendMag > uMaxFoliageBend && takvinBendMag > 0.0001) {
    takvinBendXZ *= (uMaxFoliageBend / takvinBendMag);
  }
  float takvinLocalBendFactor = takvinGrassMask / takvinInstScaleXZ;
  transformed.x += takvinBendXZ.x * takvinLocalBendFactor;
  transformed.z += takvinBendXZ.y * takvinLocalBendFactor;
  transformed.y -= min(0.55, takvinBendWeight) * uMaxFoliageBend * 0.42 * takvinLocalBendFactor;
}`
      : '';

    return `${originBlock}
float takvinGrassMask = smoothstep(uWindBase, uWindTop, position.y);
float takvinGrassWave = sin(uWindTime * 2.1 + takvinWindOrigin.x * 0.08 + takvinWindOrigin.z * 0.06)
  + 0.28 * cos(uWindTime * 3.4 + takvinWindPhase * 2.1 + position.x * 1.5);
float takvinGrassAmp = uWindStrength * takvinGrassMask * uWindAmplitude;
transformed.x += uWindDirX * takvinGrassWave * takvinGrassAmp;
transformed.z += uWindDirZ * takvinGrassWave * takvinGrassAmp;${trampleBlock}${sssVaryingAssign}`;
  }

  // Default: 'foliage' (tree canopies; roots & trunks stay anchored below uWindBase)
  return `${originBlock}
float takvinLeafMask = smoothstep(uWindBase, uWindTop, position.y);
takvinLeafMask *= takvinLeafMask;
float takvinGust = sin(uWindTime * 1.45 + takvinWindPhase + position.y * 0.55)
  + 0.35 * cos(uWindTime * 2.65 + takvinWindPhase * 1.7 + position.x * 1.4);
float takvinFlutter = sin(uWindTime * 4.1 + takvinWindPhase * 2.3 + position.z * 2.2) * 0.18;
float takvinLeafAmp = uWindStrength * takvinLeafMask * uWindAmplitude;
transformed.x += (uWindDirX * takvinGust + takvinFlutter) * takvinLeafAmp;
transformed.z += (uWindDirZ * takvinGust - takvinFlutter * 0.6) * takvinLeafAmp;${sssVaryingAssign}`;
}

/**
 * Generates lightweight backlit Subsurface Scattering (SSS) fragment snippet.
 * Multiplies by `diffuseColor.rgb` so `instanceColor`, vertex colors, and shadows stay intact.
 */
export function buildSubsurfaceScatterFragmentChunk(): string {
  return `
{
  vec3 takvinSssV = normalize(vViewPosition);
  float takvinSssViewDot = dot(takvinSssV, vTakvinSunView);
  float takvinSssNormalDot = dot(normalize(normal), vTakvinSunView);
  float takvinSssBack = pow(clamp(-takvinSssViewDot, 0.0, 1.0), 2.5);
  float takvinSssWrap = clamp((-takvinSssNormalDot + 0.35) / 1.35, 0.0, 1.0);
  float takvinSssTerm = clamp((takvinSssBack * 0.72 + takvinSssWrap * 0.28) * uSssStrength, 0.0, 0.85);
  totalEmissiveRadiance += diffuseColor.rgb * uSssColor * takvinSssTerm;
}`;
}

/**
 * Returns a stable program cache key for Three.js shader program deduplication.
 */
export function getLivingWindProgramCacheKey(mode: LivingWindMode, enabled: boolean): string {
  return enabled
    ? `takvin-living-wind-${mode}-${WIND_SHADER_CACHE_VERSION}`
    : `takvin-living-wind-off-${mode}-${WIND_SHADER_CACHE_VERSION}`;
}

/**
 * Attaches the living PBR wind vertex shader (+ Interactive Foliage Bending on `grass`,
 * + backlit SSS on `foliage` & `flag`) to a `MeshStandardMaterial` via `onBeforeCompile`.
 * Safely preserves PBR lighting, shadows, `ACESFilmicToneMapping`, `fog`, and `InstancedMesh`.
 */
export function applyLivingWindShaderToMaterial(
  material: THREE.MeshStandardMaterial,
  controller: LivingWindController,
  options: LivingWindMaterialOptions,
): THREE.MeshStandardMaterial {
  const mode: LivingWindMode = options.mode;
  const enabled = options.enabled !== false;
  const enableSss = options.enableSss !== false && (mode === 'foliage' || mode === 'flag');
  const enableFoliageBend = options.enableFoliageBend !== false && mode === 'grass';
  const baseOffset = clampFinite(
    options.baseOffset,
    -50,
    50,
    mode === 'flag' ? -1.4 : mode === 'grass' ? -0.4 : 0.6,
  );
  const rawTop = clampFinite(
    options.topOffset,
    -50,
    50,
    mode === 'flag' ? 1.4 : mode === 'grass' ? 0.55 : 2.5,
  );
  const topOffset = rawTop > baseOffset + 0.01 ? rawTop : baseOffset + 1.0;
  const amplitude = clampFinite(
    options.amplitude,
    0,
    1.5,
    mode === 'flag' ? 0.28 : mode === 'grass' ? 0.08 : 0.12,
  );
  const maxBend = clampFinite(options.maxBend, 0, 6, 1.45);

  material.userData.livingWindMode = mode;
  material.userData.livingWindEnabled = enabled;
  material.userData.livingWindSssEnabled = enabled && enableSss;
  material.userData.livingWindFoliageBendEnabled = enabled && enableFoliageBend;
  material.customProgramCacheKey = () => getLivingWindProgramCacheKey(mode, enabled);

  if (!enabled) {
    material.onBeforeCompile = () => {};
    material.needsUpdate = true;
    return material;
  }

  const uniformBlock = `
uniform float uWindTime;
uniform float uWindStrength;
uniform float uWindDirX;
uniform float uWindDirZ;
uniform float uWindBase;
uniform float uWindTop;
uniform float uWindAmplitude;${
    enableFoliageBend
      ? `\nuniform vec4 uTramplePoints[${MAX_TRAMPLE_POINTS}];\nuniform float uTrampleCount;\nuniform float uMaxFoliageBend;`
      : ''
  }${
    enableSss
      ? `\nuniform vec3 uSunDir;\nvarying vec3 vTakvinSunView;`
      : ''
  }`;

  const vertexChunk = buildLivingWindVertexChunk(mode, { enableFoliageBend, enableSss });
  const sssFragUniformBlock = `
uniform float uSssStrength;
uniform vec3 uSssColor;
varying vec3 vTakvinSunView;`;
  const sssFragChunk = enableSss ? buildSubsurfaceScatterFragmentChunk() : '';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = controller.uniforms.uWindTime;
    shader.uniforms.uWindStrength = controller.uniforms.uWindStrength;
    shader.uniforms.uWindDirX = controller.uniforms.uWindDirX;
    shader.uniforms.uWindDirZ = controller.uniforms.uWindDirZ;
    shader.uniforms.uWindBase = { value: baseOffset };
    shader.uniforms.uWindTop = { value: topOffset };
    shader.uniforms.uWindAmplitude = { value: amplitude };

    if (enableFoliageBend) {
      shader.uniforms.uTramplePoints = controller.uniforms.uTramplePoints;
      shader.uniforms.uTrampleCount = controller.uniforms.uTrampleCount;
      shader.uniforms.uMaxFoliageBend = { value: maxBend };
    }

    if (enableSss) {
      shader.uniforms.uSunDir = controller.uniforms.uSunDir;
      shader.uniforms.uSssStrength = controller.uniforms.uSssStrength;
      shader.uniforms.uSssColor = controller.uniforms.uSssColor;
    }

    if (!shader.vertexShader.includes('uniform float uWindTime;')) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>\n${uniformBlock}`,
      );
    }

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n${vertexChunk}`,
    );

    if (enableSss && typeof shader.fragmentShader === 'string') {
      if (
        shader.fragmentShader.includes('#include <common>') &&
        !shader.fragmentShader.includes('varying vec3 vTakvinSunView;')
      ) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <common>',
          `#include <common>\n${sssFragUniformBlock}`,
        );
      }
      if (shader.fragmentShader.includes('#include <emissivemap_fragment>')) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>\n${sssFragChunk}`,
        );
      }
    }

    material.userData.livingWindShader = shader;
  };

  material.needsUpdate = true;
  return material;
}

/**
 * Patches pinned Vertex Cloth wave simulation + optional backlit Subsurface Scattering (SSS)
 * into a `MeshStandardMaterial` (+0 Draw Calls).
 * Supports optional `minLocalY` and `minColorLuminance` masks so merged multi-part meshes
 * (e.g., `CoastalBuoyantBoats3D`) animate strictly their sail fabric while hull/mast stay rigid.
 */
export function patchClothAndSssIntoMaterial(
  material: THREE.MeshStandardMaterial,
  options: ClothSssMaterialOptions = {},
): ClothSssUniformRefs {
  const enabled = options.enabled !== false;
  const pinAxis = options.pinAxis ?? 'x';
  const pinStart = clampFinite(options.pinStart, -50, 50, -0.5);
  const rawPinEnd = clampFinite(options.pinEnd, -50, 50, 0.5);
  const pinEnd = Math.abs(rawPinEnd - pinStart) > 0.01 ? rawPinEnd : pinStart + 1.0;
  const amplitude = clampFinite(options.amplitude, 0, 1.2, 0.14);
  const twoFrequency = options.twoFrequency !== false;
  const enableSss = options.enableSss !== false;
  const sssStrengthVal = clampFinite(options.sssStrength, 0, 1.0, enableSss ? 0.36 : 0);
  const minLocalY = clampFinite(options.minLocalY, -100, 100, -100);
  const hasMinYMask = options.minLocalY !== undefined && Number.isFinite(options.minLocalY);
  const minColorLum = clampFinite(options.minColorLuminance, 0, 1, 0);
  const hasColorMask =
    options.minColorLuminance !== undefined && Number.isFinite(options.minColorLuminance);

  const uClothTime: ScalarUniformRef = options.timeRef ?? { value: 0 };
  const uClothStrength: ScalarUniformRef = options.strengthRef ?? { value: enabled ? 1.0 : 0.0 };
  const uSunDir: Vector3UniformRef = options.sunDirRef ?? {
    value: new THREE.Vector3(0.55, 0.65, 0.52).normalize(),
  };
  const uSssStrength: ScalarUniformRef = { value: enableSss ? sssStrengthVal : 0 };
  const uSssColor: ColorUniformRef = {
    value: new THREE.Color(options.sssColorHex ?? DEFAULT_SSS_COLOR_HEX),
  };

  const refs: ClothSssUniformRefs = {
    uClothTime,
    uClothStrength,
    uSunDir,
    uSssStrength,
  };

  material.userData.takvinClothRefs = refs;
  material.userData.takvinClothEnabled = enabled;
  const cacheKey = `takvin-cloth-${enabled ? 'on' : 'off'}-${pinAxis}-${twoFrequency ? '2f' : '1f'}-${enableSss ? 'sss' : 'noss'}-${hasMinYMask ? 'my' : 'ay'}-${hasColorMask ? 'cm' : 'ac'}-${CLOTH_SHADER_CACHE_VERSION}`;
  material.customProgramCacheKey = () => cacheKey;

  if (!enabled && !enableSss) {
    material.onBeforeCompile = () => {};
    material.needsUpdate = true;
    return refs;
  }

  const secondaryWaveExpr = twoFrequency
    ? `+ 0.34 * sin(uClothTime * 6.9 - takvinPinCoord * 5.2 + position.y * 2.1)`
    : '';
  const heightMaskExpr = hasMinYMask
    ? `float takvinClothYMask = smoothstep(${minLocalY.toFixed(3)} - 0.12, ${minLocalY.toFixed(3)} + 0.18, position.y);`
    : `float takvinClothYMask = 1.0;`;
  const colorMaskExpr = hasColorMask
    ? `#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
  float takvinClothLum = dot(color.rgb, vec3(0.299, 0.587, 0.114));
  float takvinClothColMask = smoothstep(${(minColorLum - 0.08).toFixed(3)}, ${(minColorLum + 0.08).toFixed(3)}, takvinClothLum);
#else
  float takvinClothColMask = 1.0;
#endif`
    : `float takvinClothColMask = 1.0;`;
  const displaceAxis = pinAxis === 'z' ? 'x' : pinAxis === 'y' ? 'z' : 'z';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uClothTime = uClothTime;
    shader.uniforms.uClothStrength = uClothStrength;
    shader.uniforms.uClothPinStart = { value: pinStart };
    shader.uniforms.uClothPinEnd = { value: pinEnd };
    shader.uniforms.uClothAmp = { value: amplitude };
    shader.uniforms.uSunDir = uSunDir;
    shader.uniforms.uSssStrength = uSssStrength;
    shader.uniforms.uSssColor = uSssColor;

    if (!shader.vertexShader.includes('uniform float uClothTime;')) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
uniform float uClothTime;
uniform float uClothStrength;
uniform float uClothPinStart;
uniform float uClothPinEnd;
uniform float uClothAmp;
uniform vec3 uSunDir;
varying vec3 vTakvinClothSunView;
varying float vTakvinClothMask;`,
      );
    }

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
float takvinPinCoord = position.${pinAxis};
float takvinPinT = clamp((takvinPinCoord - uClothPinStart) / max(0.001, (uClothPinEnd - uClothPinStart)), 0.0, 1.0);
${heightMaskExpr}
${colorMaskExpr}
float takvinClothMask = smoothstep(0.0, 0.9, takvinPinT) * takvinClothYMask * takvinClothColMask;
vTakvinClothMask = takvinClothYMask * takvinClothColMask;
vTakvinClothSunView = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
#ifdef USE_INSTANCING
  float takvinClothPhase = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).x * 0.13;
#else
  float takvinClothPhase = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).x * 0.13;
#endif
float takvinClothWave = sin(uClothTime * 3.8 - takvinPinCoord * 2.8 + takvinClothPhase) ${secondaryWaveExpr};
transformed.${displaceAxis} += takvinClothWave * takvinClothMask * uClothAmp * uClothStrength;`,
    );

    if (
      enableSss &&
      typeof shader.fragmentShader === 'string' &&
      shader.fragmentShader.includes('#include <common>') &&
      shader.fragmentShader.includes('#include <emissivemap_fragment>')
    ) {
      if (!shader.fragmentShader.includes('varying float vTakvinClothMask;')) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <common>',
          `#include <common>
uniform float uSssStrength;
uniform vec3 uSssColor;
varying vec3 vTakvinClothSunView;
varying float vTakvinClothMask;`,
        );
      }
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec3 takvinCSssV = normalize(vViewPosition);
  float takvinCSssBack = pow(clamp(-dot(takvinCSssV, vTakvinClothSunView), 0.0, 1.0), 2.3);
  float takvinCSssWrap = clamp((-dot(normalize(normal), vTakvinClothSunView) + 0.35) / 1.35, 0.0, 1.0);
  float takvinCSssTerm = clamp((takvinCSssBack * 0.7 + takvinCSssWrap * 0.3) * uSssStrength * vTakvinClothMask, 0.0, 0.75);
  totalEmissiveRadiance += diffuseColor.rgb * uSssColor * takvinCSssTerm;
}`,
      );
    }

    material.userData.takvinClothShader = shader;
  };

  material.needsUpdate = true;
  return refs;
}

/**
 * Patches subtle, ACES-safe Fresnel Rim Light into a `MeshStandardMaterial` (+0 Draw Calls)
 * so heroes, soldiers, monsters, and bosses pop clearly out of fog, night, and battle clutter.
 * Safe & idempotent when called on shared cached materials.
 */
export function patchFresnelRimIntoMaterial(
  material: THREE.MeshStandardMaterial,
  options: FresnelRimMaterialOptions = {},
): THREE.MeshStandardMaterial {
  if (!material || material.userData?.takvinFresnelPatched) {
    return material;
  }
  const enabled = options.enabled !== false;
  if (!enabled) {
    return material;
  }
  const rimPower = clampFinite(options.rimPower, 0.8, 6.0, DEFAULT_FRESNEL_RIM_POWER);
  const rimIntensity = clampFinite(options.rimIntensity, 0, MAX_FRESNEL_RIM_INTENSITY, 0.48);
  if (rimIntensity <= 0.001) {
    return material;
  }
  const rimColorHex = options.rimColorHex ?? '#38bdf8';
  const rimColor = new THREE.Color(rimColorHex);

  const prevOnBeforeCompile = material.onBeforeCompile;
  const prevCacheKey = material.customProgramCacheKey;

  material.userData.takvinFresnelPatched = true;
  material.userData.takvinFresnelColor = rimColorHex;
  material.userData.takvinFresnelIntensity = rimIntensity;

  material.customProgramCacheKey = () => {
    const baseKey = prevCacheKey ? prevCacheKey.call(material) : 'std';
    return `${baseKey}|takvin-fresnel-${FRESNEL_RIM_CACHE_VERSION}`;
  };

  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prevOnBeforeCompile === 'function') {
      prevOnBeforeCompile.call(material, shader, renderer);
    }
    shader.uniforms.uTakvinRimColor = { value: rimColor };
    shader.uniforms.uTakvinRimPower = { value: rimPower };
    shader.uniforms.uTakvinRimIntensity = { value: rimIntensity };

    if (
      typeof shader.fragmentShader === 'string' &&
      shader.fragmentShader.includes('#include <common>') &&
      !shader.fragmentShader.includes('uniform vec3 uTakvinRimColor;')
    ) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
uniform vec3 uTakvinRimColor;
uniform float uTakvinRimPower;
uniform float uTakvinRimIntensity;`,
      );
    }

    if (
      typeof shader.fragmentShader === 'string' &&
      shader.fragmentShader.includes('#include <emissivemap_fragment>')
    ) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec3 takvinRimN = normalize(normal);
  vec3 takvinRimV = normalize(vViewPosition);
  float takvinRim = pow(1.0 - max(dot(takvinRimN, takvinRimV), 0.0), uTakvinRimPower);
  totalEmissiveRadiance += uTakvinRimColor * (takvinRim * uTakvinRimIntensity);
}`,
      );
    }

    material.userData.takvinFresnelShader = shader;
  };

  material.needsUpdate = true;
  return material;
}

/**
 * Deterministically disposes a material created for the living wind / cloth / Fresnel shader system.
 */
export function disposeLivingWindMaterial(material: THREE.Material | null | undefined): void {
  if (!material) return;
  if (material.userData) {
    material.userData.livingWindShader = undefined;
    material.userData.livingWindEnabled = false;
    material.userData.takvinClothShader = undefined;
    material.userData.takvinClothRefs = undefined;
    material.userData.takvinFresnelShader = undefined;
    material.userData.takvinFresnelPatched = false;
  }
  material.dispose();
}
