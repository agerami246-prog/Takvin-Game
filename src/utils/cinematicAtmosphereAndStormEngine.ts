/**
 * Takvin: Architect of Planets — Visual Upgrade Level 5
 * Pure, deterministic Cinematic Atmosphere, Fractal Lightning, Height-Based Fog,
 * Volumetric-Style Cloud Canopy & AgX/ACES Final Calibration Engine.
 *
 * Engineering guarantees:
 * - Zero Three.js, DOM, window, or WebGL dependencies (100% SSR & Vitest safe).
 * - Zero side effects on import.
 * - Zero per-frame heap allocations inside all `*InPlace` / `update*` functions.
 * - Strict `Number.isFinite` guards & clamping so NaN / Infinity / negative values
 *   never corrupt game state or GPU buffers.
 */

export type AtmosphereQualityTier = 'low' | 'medium' | 'high';
export type ToneMappingModeKey = 'none' | 'aces_filmic' | 'agx';

export const HEIGHT_FOG_CACHE_VERSION = 'hf1' as const;
export const DEFAULT_LIGHTNING_MAX_SEGMENTS = 128 as const;

export interface VolumetricCloudParamsOut {
  coverage: number;
  density: number;
  erosion: number;
  darkening: number;
  silverLiningIntensity: number;
  windSpeedScale: number;
  octaveCount: 1 | 2 | 3;
}

export interface FinalToneMappingCalibrationOut {
  rendererMode: ToneMappingModeKey;
  postProcessingMode: ToneMappingModeKey;
  exposure: number;
  bloomIntensity: number;
  bloomThreshold: number;
  climateTintStrength: number;
}

export interface AtmosphereRuntimeCalibrationRef {
  bloomIntensity: number;
  bloomThreshold: number;
  toneMappingMode: 'agx' | 'aces_filmic';
  exposure: number;
  climateTintStrength: number;
}

export interface ScalarUniformBox {
  value: number;
}

export interface HeightFogUniformRefs {
  readonly uHeightFogBase: ScalarUniformBox;
  readonly uHeightFogFalloff: ScalarUniformBox;
  readonly uHeightFogMaxDensity: ScalarUniformBox;
  readonly uHeightFogColorR: ScalarUniformBox;
  readonly uHeightFogColorG: ScalarUniformBox;
  readonly uHeightFogColorB: ScalarUniformBox;
  readonly uHeightFogNear: ScalarUniformBox;
  readonly uHeightFogFar: ScalarUniformBox;
}

export interface HeightFogUpdateInput {
  readonly baseHeight?: number;
  readonly falloffHeight?: number;
  readonly maxDensity?: number;
  readonly colorR?: number;
  readonly colorG?: number;
  readonly colorB?: number;
  readonly fogNear?: number;
  readonly fogFar?: number;
  readonly isHellMode?: boolean;
  readonly isUnderwater?: boolean;
  readonly isOrbitalSpace?: boolean;
  readonly stormWeight?: number;
  readonly rainWeight?: number;
  readonly nightIntensity?: number;
  readonly twilightPeak?: number;
}

export interface LightningSafetyGateInput {
  readonly targetMode?: string | null;
  readonly stormWeight?: number;
  readonly lightningFlashIntensity?: number;
  readonly prefersReducedMotion?: boolean;
  readonly mainHouseLevel?: number;
  readonly graphicsQuality?: string | null;
  readonly isAutoLite?: boolean;
  readonly thermalTier?: string | null;
  readonly isModalOverlayOpen?: boolean;
  readonly isHellModeActive?: boolean;
  readonly isUnderwater?: boolean;
  readonly isOrbitalSpace?: boolean;
}

// ---------------------------------------------------------------------------
// Numeric helpers (strict NaN / Infinity safety)
// ---------------------------------------------------------------------------

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function normalizeTier(quality?: string | null): AtmosphereQualityTier {
  if (quality === 'low' || quality === 'medium' || quality === 'high') {
    return quality;
  }
  return 'medium';
}

// Fast deterministic integer hash PRNG (Mulberry32-style step, zero allocations)
function nextSeededUnit(state: { s: number }): number {
  state.s = (state.s + 0x6d2b79f5) | 0;
  let t = Math.imul(state.s ^ (state.s >>> 15), 1 | state.s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---------------------------------------------------------------------------
// 1. Pre-allocated scratch buffers for zero-allocation Fractal Lightning
// ---------------------------------------------------------------------------

const MAX_SCRATCH_MAIN_POINTS = 65; // up to 64 main segments (2^6)
const _mainX = new Float32Array(MAX_SCRATCH_MAIN_POINTS);
const _mainY = new Float32Array(MAX_SCRATCH_MAIN_POINTS);
const _mainZ = new Float32Array(MAX_SCRATCH_MAIN_POINTS);
const _subX = new Float32Array(MAX_SCRATCH_MAIN_POINTS);
const _subY = new Float32Array(MAX_SCRATCH_MAIN_POINTS);
const _subZ = new Float32Array(MAX_SCRATCH_MAIN_POINTS);
const _rngState = { s: 1 };

/**
 * Deterministic Midpoint-Displacement 3D fractal lightning bolt generator.
 * Writes line-segment vertex pairs `[ax, ay, az, bx, by, bz]` directly into
 * `outPositions` (ZERO heap allocations) and returns the number of valid segments.
 *
 * Guarantees:
 * - Same inputs + `seed` always produce identical bolt geometry.
 * - First vertex strictly equals sanitized `(startX, startY, startZ)`.
 * - Main trunk ends strictly at sanitized `(endX, endY, endZ)`.
 * - Output segment count never exceeds `maxSegments` or buffer capacity.
 * - Never emits `NaN` or `Infinity`.
 */
export function generateFractalLightningBoltInPlace(
  startX: number,
  startY: number,
  startZ: number,
  endX: number,
  endY: number,
  endZ: number,
  seed: number,
  maxSegments: number,
  outPositions: Float32Array,
): number {
  if (!(outPositions instanceof Float32Array)) return 0;
  const requestedMax =
    typeof maxSegments === 'number' && Number.isFinite(maxSegments)
      ? Math.floor(maxSegments)
      : 0;
  const bufferCap = Math.floor(outPositions.length / 6);
  const hardCap = Math.min(requestedMax, bufferCap);
  if (hardCap <= 0) return 0;

  const sx = Number.isFinite(startX) ? startX : 0;
  const sy = Number.isFinite(startY) ? startY : 160;
  const sz = Number.isFinite(startZ) ? startZ : 0;
  const ex = Number.isFinite(endX) ? endX : sx;
  const ey = Number.isFinite(endY) ? endY : 0;
  const ez = Number.isFinite(endZ) ? endZ : sz;

  const safeSeed =
    typeof seed === 'number' && Number.isFinite(seed) ? Math.floor(seed * 2654435761) | 0 : 1337;
  _rngState.s = safeSeed === 0 ? 1 : safeSeed;

  const dx = ex - sx;
  const dy = ey - sy;
  const dz = ez - sz;
  const span = Math.sqrt(dx * dx + dy * dy + dz * dz);

  // Degenerate single-segment fallback
  if (hardCap === 1 || span < 1e-3) {
    outPositions[0] = sx;
    outPositions[1] = sy;
    outPositions[2] = sz;
    outPositions[3] = ex;
    outPositions[4] = ey;
    outPositions[5] = ez;
    return 1;
  }

  // Reserve ~35% of segment budget for secondary branches when capacity allows
  const branchBudget = hardCap >= 16 ? Math.min(hardCap >> 1, Math.floor(hardCap * 0.42)) : 0;
  const trunkTarget = Math.max(2, hardCap - branchBudget);

  // Choose highest power-of-two subdivision count <= trunkTarget (capped by scratch buffer)
  let mainSegCount = 1;
  while (mainSegCount * 2 <= trunkTarget && mainSegCount * 2 < MAX_SCRATCH_MAIN_POINTS) {
    mainSegCount *= 2;
  }

  // Orthogonal basis roughly perpendicular to the main bolt direction
  let invSpan = 1 / span;
  const dirX = dx * invSpan;
  const dirY = dy * invSpan;
  const dirZ = dz * invSpan;

  // Pick a stable up vector non-parallel to dir
  const upX = Math.abs(dirY) > 0.9 ? 1 : 0;
  const upY = Math.abs(dirY) > 0.9 ? 0 : 1;
  const upZ = 0;

  let sideAX = dirY * upZ - dirZ * upY;
  let sideAY = dirZ * upX - dirX * upZ;
  let sideAZ = dirX * upY - dirY * upX;
  const sideALen = Math.sqrt(sideAX * sideAX + sideAY * sideAY + sideAZ * sideAZ);
  if (sideALen > 1e-5) {
    invSpan = 1 / sideALen;
    sideAX *= invSpan;
    sideAY *= invSpan;
    sideAZ *= invSpan;
  } else {
    sideAX = 1;
    sideAY = 0;
    sideAZ = 0;
  }

  const sideBX = dirY * sideAZ - dirZ * sideAY;
  const sideBY = dirZ * sideAX - dirX * sideAZ;
  const sideBZ = dirX * sideAY - dirY * sideAX;

  // Seed main trunk endpoints in scratch arrays
  _mainX[0] = sx;
  _mainY[0] = sy;
  _mainZ[0] = sz;
  _mainX[mainSegCount] = ex;
  _mainY[mainSegCount] = ey;
  _mainZ[mainSegCount] = ez;

  // Iterative midpoint displacement (guaranteed zero allocations)
  let step = mainSegCount;
  let dispAmp = Math.min(span * 0.22, 68);
  while (step > 1) {
    const half = step >> 1;
    for (let i = 0; i < mainSegCount; i += step) {
      const iMid = i + half;
      const iEnd = i + step;
      const jA = (nextSeededUnit(_rngState) * 2 - 1) * dispAmp;
      const jB = (nextSeededUnit(_rngState) * 2 - 1) * dispAmp * 0.85;
      _mainX[iMid] = (_mainX[i] + _mainX[iEnd]) * 0.5 + sideAX * jA + sideBX * jB;
      _mainY[iMid] = (_mainY[i] + _mainY[iEnd]) * 0.5 + sideAY * jA + sideBY * jB;
      _mainZ[iMid] = (_mainZ[i] + _mainZ[iEnd]) * 0.5 + sideAZ * jA + sideBZ * jB;
    }
    step = half;
    dispAmp *= 0.54;
  }

  // Emit main trunk segments first so index 0 is strictly start and end connects strictly to end
  let outSegs = 0;
  for (let i = 0; i < mainSegCount && outSegs < hardCap; i += 1) {
    const base = outSegs * 6;
    outPositions[base] = _mainX[i];
    outPositions[base + 1] = _mainY[i];
    outPositions[base + 2] = _mainZ[i];
    outPositions[base + 3] = _mainX[i + 1];
    outPositions[base + 4] = _mainY[i + 1];
    outPositions[base + 5] = _mainZ[i + 1];
    outSegs += 1;
  }

  // Spawn deterministic secondary branches using remaining segment budget
  let remaining = hardCap - outSegs;
  const maxBranches = remaining >= 12 ? 3 : remaining >= 6 ? 2 : remaining >= 3 ? 1 : 0;
  for (let b = 0; b < maxBranches && remaining >= 2; b += 1) {
    const minIdx = Math.max(1, Math.floor(mainSegCount * 0.16));
    const maxIdx = Math.max(minIdx + 1, Math.floor(mainSegCount * 0.78));
    const spanIdx = Math.max(1, maxIdx - minIdx);
    const branchStartIdx =
      minIdx + Math.floor(nextSeededUnit(_rngState) * spanIdx);
    const bStartX = _mainX[branchStartIdx];
    const bStartY = _mainY[branchStartIdx];
    const bStartZ = _mainZ[branchStartIdx];

    // Branch length scales down with branch order & remaining budget
    let bSegCount = 2;
    const maxBranchSegs = Math.min(8, remaining);
    while (bSegCount * 2 <= maxBranchSegs) {
      bSegCount *= 2;
    }

    const branchLen = span * (0.24 + nextSeededUnit(_rngState) * 0.2);
    const lateralSign = b % 2 === 0 ? 1 : -1;
    const lateralA = lateralSign * (0.55 + nextSeededUnit(_rngState) * 0.65);
    const lateralB = (nextSeededUnit(_rngState) * 2 - 1) * 0.6;
    const bEndX = bStartX + (dirX * 0.65 + sideAX * lateralA + sideBX * lateralB) * branchLen;
    const bEndY = bStartY + (dirY * 0.65 + sideAY * lateralA + sideBY * lateralB) * branchLen;
    const bEndZ = bStartZ + (dirZ * 0.65 + sideAZ * lateralA + sideBZ * lateralB) * branchLen;

    _subX[0] = bStartX;
    _subY[0] = bStartY;
    _subZ[0] = bStartZ;
    _subX[bSegCount] = bEndX;
    _subY[bSegCount] = bEndY;
    _subZ[bSegCount] = bEndZ;

    let bStep = bSegCount;
    let bAmp = branchLen * 0.26;
    while (bStep > 1) {
      const bHalf = bStep >> 1;
      for (let i = 0; i < bSegCount; i += bStep) {
        const iMid = i + bHalf;
        const iEnd = i + bStep;
        const jA = (nextSeededUnit(_rngState) * 2 - 1) * bAmp;
        const jB = (nextSeededUnit(_rngState) * 2 - 1) * bAmp * 0.8;
        _subX[iMid] = (_subX[i] + _subX[iEnd]) * 0.5 + sideAX * jA + sideBX * jB;
        _subY[iMid] = (_subY[i] + _subY[iEnd]) * 0.5 + sideAY * jA + sideBY * jB;
        _subZ[iMid] = (_subZ[i] + _subZ[iEnd]) * 0.5 + sideAZ * jA + sideBZ * jB;
      }
      bStep = bHalf;
      bAmp *= 0.55;
    }

    for (let i = 0; i < bSegCount && outSegs < hardCap; i += 1) {
      const base = outSegs * 6;
      outPositions[base] = _subX[i];
      outPositions[base + 1] = _subY[i];
      outPositions[base + 2] = _subZ[i];
      outPositions[base + 3] = _subX[i + 1];
      outPositions[base + 4] = _subY[i + 1];
      outPositions[base + 5] = _subZ[i + 1];
      outSegs += 1;
      remaining -= 1;
    }
  }

  return outSegs;
}

/**
 * Hard safety gate for 3D Fractal Lightning rendering.
 * Guaranteed `false` in `prefersReducedMotion`, `Lv.1`, `low`/`Auto-Lite`,
 * `thermalTier === 'hot'`, `isModalOverlayOpen`, `isHellModeActive`, `isUnderwater`,
 * `isOrbitalSpace`, or outside `storm_lightning`.
 */
export function shouldRenderFractalLightning(input: LightningSafetyGateInput | null | undefined): boolean {
  if (!input || typeof input !== 'object') return false;
  if (input.prefersReducedMotion === true) return false;
  if (input.isModalOverlayOpen === true) return false;
  if (input.isHellModeActive === true) return false;
  if (input.isUnderwater === true) return false;
  if (input.isOrbitalSpace === true) return false;
  if (input.isAutoLite === true) return false;
  if (input.graphicsQuality === 'low') return false;
  if (input.thermalTier === 'hot') return false;
  const level =
    typeof input.mainHouseLevel === 'number' && Number.isFinite(input.mainHouseLevel)
      ? Math.floor(input.mainHouseLevel)
      : 1;
  if (level < 2) return false;
  if (input.targetMode !== 'storm_lightning') return false;
  const stormWeight = clampFinite(input.stormWeight, 0, 1, 0);
  if (stormWeight <= 0.25) return false;
  const flash = clampFinite(input.lightningFlashIntensity, 0, 2, 0);
  return flash > 0.03;
}

// ---------------------------------------------------------------------------
// 2. Height-Based Atmospheric Fog (0 extra Draw Calls)
// ---------------------------------------------------------------------------

/**
 * Computes soft valley/ocean-edge atmospheric fog weight in `[0..maxDensity]`.
 * - At or below `baseHeight`: returns `maxDensity`.
 * - Above `baseHeight + falloffHeight`: fades smoothly to `0` so mountain peaks
 *   and night sky remain crisp and clear.
 */
export function computeHeightFogFactor(
  worldY: number,
  baseHeight: number,
  falloffHeight: number,
  maxDensity: number,
): number {
  const safeMax = clampFinite(maxDensity, 0, 1, 0);
  if (safeMax <= 0) return 0;
  const safeY = Number.isFinite(worldY) ? worldY : 0;
  const safeBase = Number.isFinite(baseHeight) ? baseHeight : 0;
  const safeFalloff = clampFinite(falloffHeight, 0.001, 5000, 36);

  if (safeY <= safeBase) return safeMax;
  const normalized = (safeY - safeBase) / safeFalloff;
  if (normalized >= 1) return 0;

  // Smooth cubic-quadratic tail matching horizon atmosphere cleanly
  const inv = 1 - normalized;
  const factor = safeMax * inv * inv * (3 - 2 * inv) * Math.exp(-normalized * 1.15);
  return clampFinite(factor, 0, safeMax, 0);
}

export function createSharedHeightFogUniforms(): HeightFogUniformRefs {
  return {
    uHeightFogBase: { value: -6 },
    uHeightFogFalloff: { value: 42 },
    uHeightFogMaxDensity: { value: 0 },
    uHeightFogColorR: { value: 0.61 },
    uHeightFogColorG: { value: 0.79 },
    uHeightFogColorB: { value: 0.91 },
    uHeightFogNear: { value: 420 },
    uHeightFogFar: { value: 1680 },
  };
}

let _singletonHeightFogUniforms: HeightFogUniformRefs | null = null;

export function getSharedHeightFogUniforms(): HeightFogUniformRefs {
  if (!_singletonHeightFogUniforms) {
    _singletonHeightFogUniforms = createSharedHeightFogUniforms();
  }
  return _singletonHeightFogUniforms;
}

/**
 * Zero-allocation update for shared height-based fog uniforms used by
 * `VastTerrain` and `StaticMergedGroup` (`onBeforeCompile`).
 */
export function updateSharedHeightFogUniforms(
  input: HeightFogUpdateInput,
  target: HeightFogUniformRefs = getSharedHeightFogUniforms(),
): HeightFogUniformRefs {
  if (
    input.isHellMode === true ||
    input.isUnderwater === true ||
    input.isOrbitalSpace === true
  ) {
    target.uHeightFogMaxDensity.value = 0;
    return target;
  }

  const baseH = Number.isFinite(input.baseHeight) ? (input.baseHeight as number) : -6;
  const falloffH = clampFinite(input.falloffHeight, 4, 240, 42);
  const rain = clampFinite(input.rainWeight, 0, 1, 0);
  const storm = clampFinite(input.stormWeight, 0, 1, 0);
  const night = clampFinite(input.nightIntensity, 0, 1, 0);
  const twilight = clampFinite(input.twilightPeak, 0, 1, 0);

  // Subtle valley mist stronger during dawn/dusk/rain, very clean on clear bright nights
  const defaultDensity = clampFinite(
    0.22 + twilight * 0.12 + rain * 0.16 + storm * 0.12 - night * 0.06,
    0.08,
    0.52,
    0.22,
  );
  const maxD =
    input.maxDensity !== undefined
      ? clampFinite(input.maxDensity, 0, 0.72, defaultDensity)
      : defaultDensity;

  target.uHeightFogBase.value = baseH;
  target.uHeightFogFalloff.value = falloffH;
  target.uHeightFogMaxDensity.value = maxD;
  if (input.colorR !== undefined) {
    target.uHeightFogColorR.value = clampFinite(input.colorR, 0, 2, target.uHeightFogColorR.value);
  }
  if (input.colorG !== undefined) {
    target.uHeightFogColorG.value = clampFinite(input.colorG, 0, 2, target.uHeightFogColorG.value);
  }
  if (input.colorB !== undefined) {
    target.uHeightFogColorB.value = clampFinite(input.colorB, 0, 2, target.uHeightFogColorB.value);
  }
  const nearVal =
    input.fogNear !== undefined
      ? clampFinite(input.fogNear, 10, 12000, target.uHeightFogNear.value)
      : target.uHeightFogNear.value;
  target.uHeightFogNear.value = nearVal;
  if (input.fogFar !== undefined) {
    target.uHeightFogFar.value = Math.max(
      nearVal + 60,
      clampFinite(input.fogFar, 60, 16000, target.uHeightFogFar.value),
    );
  }
  return target;
}

export const HEIGHT_FOG_GLSL_UNIFORMS = /* glsl */ `
uniform float uHeightFogBase;
uniform float uHeightFogFalloff;
uniform float uHeightFogMaxDensity;
uniform float uHeightFogColorR;
uniform float uHeightFogColorG;
uniform float uHeightFogColorB;
uniform float uHeightFogNear;
uniform float uHeightFogFar;`;

/**
 * Pure GLSL ES 1.00 height-based atmospheric mist snippet injected before
 * linear output/tone mapping. Keeps mountain peaks and night sky crisp.
 */
export function buildHeightFogFragmentGlsl(
  worldPosYExpr: string,
  viewDepthExpr: string,
  colorTargetExpr: string,
): string {
  return /* glsl */ `
if (uHeightFogMaxDensity > 0.002) {
  float hfNorm = clamp((${worldPosYExpr} - uHeightFogBase) / max(1.0, uHeightFogFalloff), 0.0, 1.0);
  float hfInv = 1.0 - hfNorm;
  float hfElev = hfInv * hfInv * (3.0 - 2.0 * hfInv) * exp(-hfNorm * 1.15);
  float hfDistStart = uHeightFogNear * 0.16;
  float hfDistEnd = max(hfDistStart + 120.0, uHeightFogFar * 0.72);
  float hfDist = smoothstep(hfDistStart, hfDistEnd, max(0.0, ${viewDepthExpr}));
  float hfFactor = clamp(hfElev * hfDist * uHeightFogMaxDensity, 0.0, uHeightFogMaxDensity);
  vec3 hfColor = vec3(uHeightFogColorR, uHeightFogColorG, uHeightFogColorB);
  ${colorTargetExpr} = mix(${colorTargetExpr}, hfColor, hfFactor);
}`;
}

/**
 * Idempotently patches height-based atmospheric fog into a Three.js `onBeforeCompile`
 * shader object (0 extra Draw Calls).
 */
export function patchHeightFogIntoShader(
  shader: {
    uniforms: Record<string, { value: unknown }>;
    vertexShader: string;
    fragmentShader: string;
  },
  uniforms: HeightFogUniformRefs = getSharedHeightFogUniforms(),
): void {
  shader.uniforms.uHeightFogBase = uniforms.uHeightFogBase;
  shader.uniforms.uHeightFogFalloff = uniforms.uHeightFogFalloff;
  shader.uniforms.uHeightFogMaxDensity = uniforms.uHeightFogMaxDensity;
  shader.uniforms.uHeightFogColorR = uniforms.uHeightFogColorR;
  shader.uniforms.uHeightFogColorG = uniforms.uHeightFogColorG;
  shader.uniforms.uHeightFogColorB = uniforms.uHeightFogColorB;
  shader.uniforms.uHeightFogNear = uniforms.uHeightFogNear;
  shader.uniforms.uHeightFogFar = uniforms.uHeightFogFar;

  if (!shader.vertexShader.includes('vHfWorldY')) {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vHfWorldY;
varying float vHfViewDepth;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vHfWorldY = (modelMatrix * vec4(transformed, 1.0)).y;
vHfViewDepth = -mvPosition.z;`,
      );
  }

  if (!shader.fragmentShader.includes('uHeightFogMaxDensity')) {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${HEIGHT_FOG_GLSL_UNIFORMS}
varying float vHfWorldY;
varying float vHfViewDepth;`,
      )
      .replace(
        '#include <fog_fragment>',
        `${buildHeightFogFragmentGlsl('vHfWorldY', 'vHfViewDepth', 'gl_FragColor.rgb')}
#include <fog_fragment>`,
      );
  }
}

// ---------------------------------------------------------------------------
// 3. Volumetric-Style Cloud Canopy Parameter Resolver
// ---------------------------------------------------------------------------

export function createVolumetricCloudParamsOut(): VolumetricCloudParamsOut {
  return {
    coverage: 0.42,
    density: 0.45,
    erosion: 0.28,
    darkening: 0.05,
    silverLiningIntensity: 0.65,
    windSpeedScale: 1,
    octaveCount: 2,
  };
}

/**
 * Maps `dynamicWeatherStateEngine` coverage/storm + time-of-day + graphics quality
 * into bounded, zero-allocation shader parameters for `VolumetricCloudsAndLightning3D`.
 * - `low` -> 1 FBM noise octave (lightweight mobile budget)
 * - `medium` -> 2 FBM noise octaves
 * - `high` -> 3 FBM noise octaves
 */
export function resolveVolumetricCloudParamsInPlace(
  cloudCoverage: number,
  stormWeight: number,
  nightIntensity: number,
  quality: AtmosphereQualityTier | string | null | undefined,
  out: VolumetricCloudParamsOut,
): VolumetricCloudParamsOut {
  const tier = normalizeTier(quality);
  const rawCov = clampFinite(cloudCoverage, 0, 1, 0.35);
  const storm = clampFinite(stormWeight, 0, 1, 0);
  const night = clampFinite(nightIntensity, 0, 1, 0);

  const coverage = clampFinite(rawCov + storm * 0.38, 0.14, 0.94, 0.38);
  const density = clampFinite(0.28 + coverage * 0.46 + storm * 0.24, 0.18, 0.95, 0.45);
  const erosion = clampFinite(0.34 - storm * 0.12 - rawCov * 0.06, 0.12, 0.45, 0.28);
  const darkening = clampFinite(storm * 0.62 + Math.max(0, rawCov - 0.5) * 0.35 + night * 0.22, 0, 0.88, 0.08);
  const silverLiningIntensity = clampFinite(
    (1 - night * 0.68) * (0.48 + (1 - storm * 0.45) * 0.42),
    0.16,
    1.0,
    0.65,
  );
  const windSpeedScale = clampFinite(0.85 + storm * 1.15 + rawCov * 0.25, 0.5, 2.5, 1);

  out.coverage = coverage;
  out.density = density;
  out.erosion = erosion;
  out.darkening = darkening;
  out.silverLiningIntensity = silverLiningIntensity;
  out.windSpeedScale = windSpeedScale;
  out.octaveCount = tier === 'low' ? 1 : tier === 'medium' ? 2 : 3;
  return out;
}

// ---------------------------------------------------------------------------
// 4. Final AgX / ACES Filmic Single-Pass Calibration
// ---------------------------------------------------------------------------

export function createFinalToneMappingCalibrationOut(): FinalToneMappingCalibrationOut {
  return {
    rendererMode: 'aces_filmic',
    postProcessingMode: 'none',
    exposure: 1.02,
    bloomIntensity: 0.32,
    bloomThreshold: 0.96,
    climateTintStrength: 0.02,
  };
}

/**
 * Resolves single-pass AgX / ACES Filmic tone mapping calibration.
 * Enforces an inviolable invariant: tone mapping is NEVER active on both
 * renderer and PostProcessing simultaneously (`rendererMode === 'none'` OR
 * `postProcessingMode === 'none'`).
 */
export function resolveFinalToneMappingCalibration(
  quality: AtmosphereQualityTier | string | null | undefined,
  isPostProcessingActive: boolean,
  supportsAgx: boolean,
  nightIntensity: number,
  sunsetIntensity: number,
  out: FinalToneMappingCalibrationOut,
): FinalToneMappingCalibrationOut {
  const tier = normalizeTier(quality);
  const night = clampFinite(nightIntensity, 0, 1, 0);
  const sunset = clampFinite(sunsetIntensity, 0, 1, 0);
  const canUseAgx = supportsAgx === true && tier === 'high';
  const activeMode: ToneMappingModeKey = canUseAgx ? 'agx' : 'aces_filmic';

  if (isPostProcessingActive === true) {
    out.rendererMode = 'none';
    out.postProcessingMode = activeMode;
  } else {
    out.rendererMode = activeMode;
    out.postProcessingMode = 'none';
  }

  // AgX rolls off bright highlights more gently, so a tiny +0.05 lift keeps daylight crisp
  const agxLift = canUseAgx ? 0.05 : 0;
  const exposure = clampFinite(1.02 + sunset * 0.08 + night * 0.18 + agxLift, 0.9, 1.32, 1.05);

  // Expanded selective emissive bloom: calm in bright noon, warm & clean in sunset/night
  const bloomIntensity = clampFinite(0.28 + sunset * 0.1 + night * 0.16, 0.2, 0.55, 0.36);
  // Higher threshold in bright day prevents daylight whites/clouds from blooming
  const bloomThreshold = clampFinite(1.04 - sunset * 0.08 - night * 0.14, 0.88, 1.15, 0.96);
  // Ultra-subtle climate tinting strength (golden hour + crisp night)
  const climateTintStrength = clampFinite(0.015 + sunset * 0.045 + night * 0.025, 0, 0.08, 0.02);

  out.exposure = exposure;
  out.bloomIntensity = bloomIntensity;
  out.bloomThreshold = bloomThreshold;
  out.climateTintStrength = climateTintStrength;
  return out;
}
