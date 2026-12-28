/**
 * Takvin: Architect of Planets — Visual Upgrade Level 3
 * Pure Shared Gerstner Wave, CPU Buoyancy Physics & Weather Surface Response Engine.
 *
 * Engineering guarantees:
 * - Zero Three.js, DOM, window, or WebGL dependencies (100% SSR & Vitest safe).
 * - Zero per-frame heap allocations inside `evaluateGerstnerWaveAtInPlace`,
 *   `computeBuoyancyPoseInPlace`, `computeSurfaceWeatherResponse`, and
 *   `updateSharedWeatherSurfaceUniforms`.
 * - Single source of truth: `GERSTNER_WAVE_PARAMS` drives BOTH the GLSL vertex
 *   shader in `stylizedWaterShader.ts` and CPU buoyancy sampling identically.
 * - Strict `Number.isFinite` clamping prevents NaN/Infinity/negative corruption.
 * - Calm wave amplitude stays bounded (< 0.27) so `UnderwaterDomeCitadel3D`
 *   clearance margin (0.35 below `waterLevel`) is never breached.
 */

export interface GerstnerWaveSpec {
  readonly dirX: number;
  readonly dirZ: number;
  readonly wavelength: number;
  readonly steepness: number;
  readonly amplitude: number;
  readonly speed: number;
  readonly waveNumber: number;
}

/**
 * Frozen 4-directional Gerstner wave table shared 1:1 between GPU shader & CPU buoyancy.
 * - `low` tier evaluates the first 2 waves.
 * - `medium` tier evaluates the first 3 waves.
 * - `high` tier evaluates all 4 waves.
 */
export const GERSTNER_WAVE_PARAMS: readonly GerstnerWaveSpec[] = Object.freeze([
  Object.freeze({
    dirX: 0.848528,
    dirZ: 0.52915,
    wavelength: 76,
    steepness: 0.42,
    amplitude: 0.2,
    speed: 1.18,
    waveNumber: (Math.PI * 2) / 76,
  }),
  Object.freeze({
    dirX: -0.461749,
    dirZ: 0.887011,
    wavelength: 46,
    steepness: 0.36,
    amplitude: 0.13,
    speed: 1.42,
    waveNumber: (Math.PI * 2) / 46,
  }),
  Object.freeze({
    dirX: 0.292372,
    dirZ: -0.956305,
    wavelength: 27,
    steepness: 0.3,
    amplitude: 0.08,
    speed: 1.82,
    waveNumber: (Math.PI * 2) / 27,
  }),
  Object.freeze({
    dirX: -0.920505,
    dirZ: -0.390731,
    wavelength: 16,
    steepness: 0.24,
    amplitude: 0.045,
    speed: 2.28,
    waveNumber: (Math.PI * 2) / 16,
  }),
]);

export const GERSTNER_CALM_AMP_SCALE = 0.58 as const;
export const GERSTNER_STORM_AMP_BOOST = 1.24 as const;
export const GERSTNER_MAX_BUOYANCY_ANGLE_RAD = 0.42 as const;

export const SURFACE_SNOW_NORMAL_MIN = 0.55 as const;
export const SURFACE_SNOW_NORMAL_FULL = 0.82 as const;
export const SURFACE_WET_MIN_ROUGHNESS = 0.12 as const;
export const SURFACE_RAIN_MAX_DARKEN = 0.32 as const;

export interface GerstnerWaveSampleOut {
  dx: number;
  y: number;
  dz: number;
  nx: number;
  ny: number;
  nz: number;
  foamFactor: number;
  jacobian: number;
}

export interface BuoyancyPoseOut {
  y: number;
  pitch: number;
  roll: number;
  foamFactor: number;
}

export interface BuoyancyOptions {
  readonly headingRad?: number;
  readonly waveCount?: number;
  readonly reducedMotion?: boolean;
}

export interface SurfaceWeatherResponseOut {
  albedoDarken: number;
  wetRoughness: number;
  snowCoverage: number;
  rippleFactor: number;
}

export interface ScalarUniformBox {
  value: number;
}

export interface WeatherSurfaceUniformRefs {
  readonly uRainWetness: ScalarUniformBox;
  readonly uSnowCover: ScalarUniformBox;
  readonly uWeatherTime: ScalarUniformBox;
  readonly uRainRippleStrength: ScalarUniformBox;
}

export interface SharedWeatherSurfaceUpdateInput {
  readonly rainWeight?: number;
  readonly stormWeight?: number;
  readonly snowWeight?: number;
  readonly elapsedSeconds?: number;
  readonly prefersReducedMotion?: boolean;
  readonly isHellMode?: boolean;
  readonly isUnderwater?: boolean;
  readonly isOrbitalSpace?: boolean;
  readonly graphicsQuality?: string | null;
  readonly isLowSafeMode?: boolean;
  readonly thermalTier?: string | null;
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const span = edge1 - edge0;
  if (Math.abs(span) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clampFinite((x - edge0) / span, 0, 1, 0);
  return t * t * (3 - 2 * t);
}

/**
 * Resolves wave count for quality tier (`low` -> 2, `medium` -> 3, `high` -> 4).
 */
export function resolveGerstnerWaveCount(
  quality?: string | null,
  isLowSafeMode?: boolean,
  thermalTier?: string | null,
): number {
  if (isLowSafeMode === true || quality === 'low' || thermalTier === 'hot') {
    return 2;
  }
  if (quality === 'high') {
    return 4;
  }
  return 3;
}

export function createGerstnerWaveSampleOut(): GerstnerWaveSampleOut {
  return { dx: 0, y: 0, dz: 0, nx: 0, ny: 1, nz: 0, foamFactor: 0, jacobian: 1 };
}

export function createBuoyancyPoseOut(): BuoyancyPoseOut {
  return { y: 0, pitch: 0, roll: 0, foamFactor: 0 };
}

export function createSurfaceWeatherResponseOut(): SurfaceWeatherResponseOut {
  return { albedoDarken: 1, wetRoughness: 0.85, snowCoverage: 0, rippleFactor: 0 };
}

/**
 * Evaluates multi-directional Gerstner waves at world `(x, z)` and time `timeSec`
 * using the exact same formula injected into `stylizedWaterShader.ts`.
 * Strictly zero-allocation (mutates `out` in-place).
 */
export function evaluateGerstnerWaveAtInPlace(
  x: number,
  z: number,
  timeSec: number,
  stormIntensity: number,
  waveCount: number,
  out: GerstnerWaveSampleOut,
): GerstnerWaveSampleOut {
  const sx = Number.isFinite(x) ? x : 0;
  const sz = Number.isFinite(z) ? z : 0;
  const st = Number.isFinite(timeSec) ? timeSec : 0;
  const storm = clampFinite(stormIntensity, 0, 1, 0);
  const count = Math.max(
    1,
    Math.min(GERSTNER_WAVE_PARAMS.length, Math.floor(Number.isFinite(waveCount) ? waveCount : 4)),
  );

  const ampScale = GERSTNER_CALM_AMP_SCALE + storm * GERSTNER_STORM_AMP_BOOST;
  const steepScale = 0.72 + storm * 0.95;

  let dx = 0;
  let dy = 0;
  let dz = 0;
  let txX = 1;
  let txY = 0;
  let txZ = 0;
  let tzX = 0;
  let tzY = 0;
  let tzZ = 1;
  let crestAccum = 0;

  for (let i = 0; i < count; i += 1) {
    const w = GERSTNER_WAVE_PARAMS[i];
    const k = w.waveNumber;
    const amp = w.amplitude * ampScale;
    const steep = Math.min(0.95, w.steepness * steepScale);
    const phase = k * (w.dirX * sx + w.dirZ * sz) - w.speed * st;
    const s = Math.sin(phase);
    const c = Math.cos(phase);

    // Horizontal Gerstner trochoid push (safe clamped so wave never self-intersects)
    const qa = steep * amp;
    const qka = Math.min(0.23, steep * k * amp);
    const ka = k * amp;

    dx += w.dirX * qa * c;
    dy += amp * s;
    dz += w.dirZ * qa * c;

    txX -= w.dirX * w.dirX * qka * s;
    txY += w.dirX * ka * c;
    txZ -= w.dirX * w.dirZ * qka * s;

    tzX -= w.dirX * w.dirZ * qka * s;
    tzY += w.dirZ * ka * c;
    tzZ -= w.dirZ * w.dirZ * qka * s;

    if (s > 0.25) {
      crestAccum += (s - 0.25) * steep * (0.42 + storm * 0.78);
    }
  }

  // Right-handed analytical normal: cross(dP/dz, dP/dx) points strictly +Y at rest
  let nx = tzY * txZ - tzZ * txY;
  let ny = tzZ * txX - tzX * txZ;
  let nz = tzX * txY - tzY * txX;

  if (!Number.isFinite(ny) || ny <= 0.001) {
    nx = 0;
    ny = 1;
    nz = 0;
  } else {
    const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
    nx *= invLen;
    ny *= invLen;
    nz *= invLen;
  }

  // Jacobian determinant: compression near crests yields J < 1
  const jacobian = txX * tzZ - txZ * tzX;
  const compression = clampFinite(1 - jacobian, 0, 1, 0);
  const rawFoam = compression * (4.2 + storm * 3.8) + crestAccum * 0.52;
  const foamFactor = smoothstep01(0.22, 0.92, rawFoam);

  out.dx = Number.isFinite(dx) ? dx : 0;
  out.y = Number.isFinite(dy) ? dy : 0;
  out.dz = Number.isFinite(dz) ? dz : 0;
  out.nx = nx;
  out.ny = ny;
  out.nz = nz;
  out.foamFactor = foamFactor;
  out.jacobian = Number.isFinite(jacobian) ? jacobian : 1;
  return out;
}

// Pre-allocated scratch sample strictly for zero-allocation buoyancy sampling
const _buoyancySampleScratch: GerstnerWaveSampleOut = createGerstnerWaveSampleOut();

/**
 * Computes realistic 4-point hull buoyancy pose (`y`, `pitch`, `roll`, `foamFactor`)
 * synchronized 1:1 with the GPU Gerstner water vertex shader.
 * Locks pose flat on `waterLevel` (`pitch = 0, roll = 0`) when `reducedMotion` is true.
 */
export function computeBuoyancyPoseInPlace(
  x: number,
  z: number,
  waterLevel: number,
  timeSec: number,
  stormIntensity: number,
  hullHalfLength: number,
  hullHalfWidth: number,
  out: BuoyancyPoseOut,
  options?: BuoyancyOptions,
): BuoyancyPoseOut {
  const safeWater = Number.isFinite(waterLevel) ? waterLevel : 0;
  if (options?.reducedMotion === true) {
    out.y = safeWater;
    out.pitch = 0;
    out.roll = 0;
    out.foamFactor = 0;
    return out;
  }

  const sx = Number.isFinite(x) ? x : 0;
  const sz = Number.isFinite(z) ? z : 0;
  const safeLen = clampFinite(hullHalfLength, 0.2, 60, 1.5);
  const safeWid = clampFinite(hullHalfWidth, 0.2, 40, 0.8);
  const heading = clampFinite(options?.headingRad, -Math.PI * 4, Math.PI * 4, 0);
  const waveCount = options?.waveCount ?? 4;

  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);
  // Local +Z is bow (forward), local +X is starboard (right)
  const bowOffX = sinH * safeLen;
  const bowOffZ = cosH * safeLen;
  const rightOffX = cosH * safeWid;
  const rightOffZ = -sinH * safeWid;

  evaluateGerstnerWaveAtInPlace(
    sx + bowOffX,
    sz + bowOffZ,
    timeSec,
    stormIntensity,
    waveCount,
    _buoyancySampleScratch,
  );
  const yBow = _buoyancySampleScratch.y;
  const fBow = _buoyancySampleScratch.foamFactor;

  evaluateGerstnerWaveAtInPlace(
    sx - bowOffX,
    sz - bowOffZ,
    timeSec,
    stormIntensity,
    waveCount,
    _buoyancySampleScratch,
  );
  const yStern = _buoyancySampleScratch.y;
  const fStern = _buoyancySampleScratch.foamFactor;

  evaluateGerstnerWaveAtInPlace(
    sx + rightOffX,
    sz + rightOffZ,
    timeSec,
    stormIntensity,
    waveCount,
    _buoyancySampleScratch,
  );
  const yStarboard = _buoyancySampleScratch.y;
  const fStarboard = _buoyancySampleScratch.foamFactor;

  evaluateGerstnerWaveAtInPlace(
    sx - rightOffX,
    sz - rightOffZ,
    timeSec,
    stormIntensity,
    waveCount,
    _buoyancySampleScratch,
  );
  const yPort = _buoyancySampleScratch.y;
  const fPort = _buoyancySampleScratch.foamFactor;

  const avgY = (yBow + yStern + yStarboard + yPort) * 0.25;
  const rawPitch = Math.atan2(yBow - yStern, Math.max(0.4, safeLen * 2));
  const rawRoll = Math.atan2(yPort - yStarboard, Math.max(0.4, safeWid * 2));

  out.y = safeWater + (Number.isFinite(avgY) ? avgY : 0);
  // In Three.js right-handed space (+Z forward, +X right), negative rotX lifts +Z bow
  out.pitch = clampFinite(-rawPitch, -GERSTNER_MAX_BUOYANCY_ANGLE_RAD, GERSTNER_MAX_BUOYANCY_ANGLE_RAD, 0);
  out.roll = clampFinite(rawRoll, -GERSTNER_MAX_BUOYANCY_ANGLE_RAD, GERSTNER_MAX_BUOYANCY_ANGLE_RAD, 0);
  out.foamFactor = clampFinite((fBow + fStern + fStarboard + fPort) * 0.25, 0, 1, 0);
  return out;
}

/**
 * Pure weather-to-surface PBR response shared by terrain (`VastTerrain`) and
 * buildings (`StaticMergedGroup`).
 * - Rain (`rainWeight > 0`): darkens albedo up to ~32%, drops roughness toward `0.12`.
 * - Snow (`snowWeight > 0`): accumulates only on upward-facing surfaces (`normalY > 0.55`).
 */
export function computeSurfaceWeatherResponse(
  rainWeight: number,
  snowWeight: number,
  normalY: number,
  baseRoughness: number,
  out?: SurfaceWeatherResponseOut,
): SurfaceWeatherResponseOut {
  const target = out ?? createSurfaceWeatherResponseOut();
  const rain = clampFinite(rainWeight, 0, 1, 0);
  const snow = clampFinite(snowWeight, 0, 1, 0);
  const ny = clampFinite(normalY, -1, 1, 1);
  const baseRough = clampFinite(baseRoughness, 0.04, 1, 0.85);

  const upwardMask = smoothstep01(SURFACE_SNOW_NORMAL_MIN, SURFACE_SNOW_NORMAL_FULL, ny);
  const rainExposure = 0.48 + 0.52 * smoothstep01(0.1, 0.85, ny);

  const albedoDarken = clampFinite(
    1 - rain * SURFACE_RAIN_MAX_DARKEN * rainExposure,
    1 - SURFACE_RAIN_MAX_DARKEN,
    1,
    1,
  );
  const wetTargetRough = SURFACE_WET_MIN_ROUGHNESS + (1 - upwardMask) * 0.14;
  const wetBlend = clampFinite(rain * (0.68 + 0.24 * upwardMask), 0, 0.94, 0);
  let wetRoughness = baseRough + (wetTargetRough - baseRough) * wetBlend;

  const snowCoverage = clampFinite(snow * upwardMask, 0, 1, 0);
  if (snowCoverage > 0.001) {
    // Fresh snow softens roughness toward matte crystalline scatter (~0.84)
    wetRoughness = wetRoughness + (0.84 - wetRoughness) * snowCoverage * 0.72;
  }

  target.albedoDarken = albedoDarken;
  target.wetRoughness = clampFinite(wetRoughness, SURFACE_WET_MIN_ROUGHNESS * 0.8, 1, baseRough);
  target.snowCoverage = snowCoverage;
  target.rippleFactor = clampFinite(rain * upwardMask * (1 - snowCoverage), 0, 1, 0);
  return target;
}

/**
 * Creates a fresh set of weather surface scalar uniform references.
 */
export function createSharedWeatherSurfaceUniforms(): WeatherSurfaceUniformRefs {
  return {
    uRainWetness: { value: 0 },
    uSnowCover: { value: 0 },
    uWeatherTime: { value: 0 },
    uRainRippleStrength: { value: 0 },
  };
}

let _singletonWeatherSurfaceUniforms: WeatherSurfaceUniformRefs | null = null;

/**
 * Shared singleton uniform boxes bound by `VastTerrain` and `StaticMergedGroup`.
 * Updating once per frame in `VillageScene` updates all terrain & building buckets
 * with ZERO draw calls, ZERO mesh traversal, and ZERO allocations.
 */
export function getSharedWeatherSurfaceUniforms(): WeatherSurfaceUniformRefs {
  if (!_singletonWeatherSurfaceUniforms) {
    _singletonWeatherSurfaceUniforms = createSharedWeatherSurfaceUniforms();
  }
  return _singletonWeatherSurfaceUniforms;
}

/**
 * Zero-allocation update for the shared terrain/building weather uniforms.
 */
export function updateSharedWeatherSurfaceUniforms(
  input: SharedWeatherSurfaceUpdateInput,
  target: WeatherSurfaceUniformRefs = getSharedWeatherSurfaceUniforms(),
): WeatherSurfaceUniformRefs {
  if (
    input.isHellMode === true ||
    input.isUnderwater === true ||
    input.isOrbitalSpace === true
  ) {
    target.uRainWetness.value = 0;
    target.uSnowCover.value = 0;
    target.uRainRippleStrength.value = 0;
    return target;
  }

  const rain = clampFinite(input.rainWeight, 0, 1, 0);
  const storm = clampFinite(input.stormWeight, 0, 1, 0);
  const snow = clampFinite(input.snowWeight, 0, 1, 0);

  target.uRainWetness.value = clampFinite(Math.max(rain, storm * 0.85), 0, 1, 0);
  target.uSnowCover.value = snow;

  const isHighRipples =
    input.graphicsQuality === 'high' &&
    input.isLowSafeMode !== true &&
    input.thermalTier !== 'hot' &&
    input.prefersReducedMotion !== true;

  if (input.prefersReducedMotion === true) {
    target.uRainRippleStrength.value = 0;
  } else {
    if (typeof input.elapsedSeconds === 'number' && Number.isFinite(input.elapsedSeconds)) {
      target.uWeatherTime.value = Math.max(0, input.elapsedSeconds);
    }
    target.uRainRippleStrength.value = isHighRipples
      ? clampFinite(target.uRainWetness.value * (1 - snow), 0, 1, 0)
      : 0;
  }

  return target;
}

function fmtGlsl(n: number): string {
  return n.toFixed(6);
}

/**
 * Emits exact GLSL ES 1.00 Gerstner wave evaluation function synchronized with
 * `GERSTNER_WAVE_PARAMS` and `evaluateGerstnerWaveAtInPlace`.
 */
export function buildGerstnerWavesVertexGlsl(waveCount: number): string {
  const count = Math.max(1, Math.min(GERSTNER_WAVE_PARAMS.length, Math.floor(waveCount)));
  const lines: string[] = [
    'void evaluateGerstnerWaves(vec2 xz, float t, float storm, out vec3 disp, out vec3 outNormal, out float outFoam) {',
    `  float ampScale = ${fmtGlsl(GERSTNER_CALM_AMP_SCALE)} + storm * ${fmtGlsl(GERSTNER_STORM_AMP_BOOST)};`,
    '  float steepScale = 0.72 + storm * 0.95;',
    '  disp = vec3(0.0);',
    '  vec3 tx = vec3(1.0, 0.0, 0.0);',
    '  vec3 tz = vec3(0.0, 0.0, 1.0);',
    '  float crestAccum = 0.0;',
  ];

  for (let i = 0; i < count; i += 1) {
    const w = GERSTNER_WAVE_PARAMS[i];
    lines.push(
      `  {`,
      `    vec2 d = vec2(${fmtGlsl(w.dirX)}, ${fmtGlsl(w.dirZ)});`,
      `    float k = ${fmtGlsl(w.waveNumber)};`,
      `    float amp = ${fmtGlsl(w.amplitude)} * ampScale;`,
      `    float steep = min(0.95, ${fmtGlsl(w.steepness)} * steepScale);`,
      `    float phase = k * dot(d, xz) - ${fmtGlsl(w.speed)} * t;`,
      `    float s = sin(phase);`,
      `    float c = cos(phase);`,
      `    float qa = steep * amp;`,
      `    float qka = min(0.23, steep * k * amp);`,
      `    float ka = k * amp;`,
      `    disp.x += d.x * qa * c;`,
      `    disp.y += amp * s;`,
      `    disp.z += d.y * qa * c;`,
      `    tx.x -= d.x * d.x * qka * s;`,
      `    tx.y += d.x * ka * c;`,
      `    tx.z -= d.x * d.y * qka * s;`,
      `    tz.x -= d.x * d.y * qka * s;`,
      `    tz.y += d.y * ka * c;`,
      `    tz.z -= d.y * d.y * qka * s;`,
      `    crestAccum += max(0.0, s - 0.25) * steep * (0.42 + storm * 0.78);`,
      `  }`,
    );
  }

  lines.push(
    '  vec3 n = cross(tz, tx);',
    '  float nLen = length(n);',
    '  outNormal = (nLen > 0.001 && n.y > 0.0) ? (n / nLen) : vec3(0.0, 1.0, 0.0);',
    '  float jacobian = tx.x * tz.z - tx.z * tz.x;',
    '  float compression = clamp(1.0 - jacobian, 0.0, 1.0);',
    '  float rawFoam = compression * (4.2 + storm * 3.8) + crestAccum * 0.52;',
    '  outFoam = smoothstep(0.22, 0.92, rawFoam);',
    '}',
  );
  return lines.join('\n');
}

export const WEATHER_SURFACE_GLSL_UNIFORMS = /* glsl */ `
uniform float uRainWetness;
uniform float uSnowCover;
uniform float uWeatherTime;
uniform float uRainRippleStrength;
`;

/**
 * Generates fragment shader GLSL snippet for rain darkening + upward-facing snow accumulation.
 */
export function buildWeatherSurfaceColorGlsl(
  worldNormalYExpr: string,
  worldPosXzExpr: string,
  colorRgbExpr: string,
  includeRipples: boolean,
): string {
  const rippleGlsl = includeRipples
    ? `
  if (uRainRippleStrength > 0.01 && wxUpMask > 0.15) {
    vec2 rpCell = fract(${worldPosXzExpr} * 0.34) - 0.5;
    vec2 rpId = floor(${worldPosXzExpr} * 0.34);
    float rpHash = fract(sin(dot(rpId, vec2(127.1, 311.7))) * 43758.5453);
    float rpPhase = fract(uWeatherTime * 1.15 + rpHash);
    float rpDist = length(rpCell);
    float rpRing = (1.0 - smoothstep(0.015, 0.065, abs(rpDist - rpPhase * 0.42))) * (1.0 - rpPhase);
    ${colorRgbExpr} += vec3(0.06, 0.08, 0.10) * rpRing * uRainRippleStrength * wxUpMask * (1.0 - wxSnowCov);
  }`
    : '';

  return /* glsl */ `
float wxUpMask = smoothstep(${SURFACE_SNOW_NORMAL_MIN.toFixed(2)}, ${SURFACE_SNOW_NORMAL_FULL.toFixed(2)}, clamp(${worldNormalYExpr}, -1.0, 1.0));
float wxSnowCov = 0.0;
if (uRainWetness > 0.005 || uSnowCover > 0.005) {
  float wxRainExp = 0.48 + 0.52 * smoothstep(0.10, 0.85, clamp(${worldNormalYExpr}, 0.0, 1.0));
  float wxDarken = 1.0 - clamp(uRainWetness, 0.0, 1.0) * ${SURFACE_RAIN_MAX_DARKEN.toFixed(2)} * wxRainExp;
  ${colorRgbExpr} *= wxDarken;
  ${rippleGlsl}
  wxSnowCov = clamp(uSnowCover, 0.0, 1.0) * wxUpMask;
  if (wxSnowCov > 0.005) {
    vec3 wxSnowColor = vec3(0.87, 0.93, 0.99);
    ${colorRgbExpr} = mix(${colorRgbExpr}, wxSnowColor, wxSnowCov * 0.88);
  }
}
`;
}

/**
 * Generates fragment shader GLSL snippet for wet glossy puddles & snow scatter roughness.
 */
export function buildWeatherSurfaceRoughnessGlsl(
  worldNormalYExpr: string,
  worldPosXzExpr: string,
  roughnessExpr: string,
  includeRipples: boolean,
): string {
  const puddleGlsl = includeRipples
    ? `
  float wxPuddleNoise = sin(${worldPosXzExpr}.x * 0.075 + cos(${worldPosXzExpr}.y * 0.062) * 1.4) * cos(${worldPosXzExpr}.y * 0.085);
  float wxPuddle = smoothstep(0.25, 0.72, wxPuddleNoise) * wxRUp;
  float wxTargetR = mix(${SURFACE_WET_MIN_ROUGHNESS.toFixed(2)} + (1.0 - wxRUp) * 0.14, 0.06, wxPuddle * 0.65);`
    : `
  float wxTargetR = ${SURFACE_WET_MIN_ROUGHNESS.toFixed(2)} + (1.0 - wxRUp) * 0.14;`;

  return /* glsl */ `
if (uRainWetness > 0.005 || uSnowCover > 0.005) {
  float wxRUp = smoothstep(${SURFACE_SNOW_NORMAL_MIN.toFixed(2)}, ${SURFACE_SNOW_NORMAL_FULL.toFixed(2)}, clamp(${worldNormalYExpr}, -1.0, 1.0));
  ${puddleGlsl}
  float wxWetBlend = clamp(uRainWetness * (0.68 + 0.24 * wxRUp), 0.0, 0.94);
  ${roughnessExpr} = mix(${roughnessExpr}, wxTargetR, wxWetBlend);
  float wxRSnow = clamp(uSnowCover, 0.0, 1.0) * wxRUp;
  if (wxRSnow > 0.005) {
    ${roughnessExpr} = mix(${roughnessExpr}, 0.84, wxRSnow * 0.72);
  }
}
`;
}

export const STATIC_BATCH_WEATHER_CACHE_KEY = 'takvin-static-weather-v1' as const;

/**
 * Checks if a Three.js shader-like parameter object has required injection anchors,
 * and attaches the shared weather wetness & snow shader without allocating per frame.
 */
export function patchWeatherSurfaceIntoShader(
  shader: {
    uniforms: Record<string, { value: unknown }>;
    vertexShader: string;
    fragmentShader: string;
  },
  uniforms: WeatherSurfaceUniformRefs = getSharedWeatherSurfaceUniforms(),
  options?: { includeRipples?: boolean },
): void {
  const includeRipples = options?.includeRipples === true;
  shader.uniforms.uRainWetness = uniforms.uRainWetness;
  shader.uniforms.uSnowCover = uniforms.uSnowCover;
  shader.uniforms.uWeatherTime = uniforms.uWeatherTime;
  shader.uniforms.uRainRippleStrength = uniforms.uRainRippleStrength;

  if (!shader.vertexShader.includes('vWxWorldNormal')) {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWxWorldPos;
varying vec3 vWxWorldNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vWxWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWxWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      );
  }

  if (!shader.fragmentShader.includes('uRainWetness')) {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${WEATHER_SURFACE_GLSL_UNIFORMS}
varying vec3 vWxWorldPos;
varying vec3 vWxWorldNormal;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
${buildWeatherSurfaceColorGlsl('vWxWorldNormal.y', 'vWxWorldPos.xz', 'diffuseColor.rgb', includeRipples)}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
${buildWeatherSurfaceRoughnessGlsl('vWxWorldNormal.y', 'vWxWorldPos.xz', 'roughnessFactor', includeRipples)}`,
      );
  }
}
