/**
 * Takvin: Architect of Planets — Visual & Physics Upgrade Level 4
 * Pure, Deterministic Living Physics, Foliage Bending, SSS, Fresnel & Analytical Two-Bone IK Engine.
 *
 * Strictly zero Three.js and zero DOM dependencies (100% SSR & Vitest safe).
 * All hot-loop functions operate in-place with ZERO heap allocations and strict
 * `Number.isFinite` clamping against `NaN`, `Infinity`, and degenerate vectors.
 */

export const MAX_TRAMPLE_POINTS = 6 as const;
export const TRAMPLE_POINT_STRIDE = 4 as const;
export const MIN_IK_EPSILON = 0.0001 as const;
export const DEFAULT_FRESNEL_RIM_POWER = 2.6 as const;
export const MAX_FRESNEL_RIM_INTENSITY = 1.2 as const;

export type LivingPhysicsQualityInput = 'low' | 'medium' | 'high' | (string & {});
export type LivingPhysicsThermalTier = 'cool' | 'warm' | 'hot' | (string & {});

/** Pre-allocated output container for `solveTwoBoneIkInPlace`. */
export interface TwoBoneIkOut {
  jointX: number;
  jointY: number;
  jointZ: number;
  endX: number;
  endY: number;
  endZ: number;
  /** Angle (radians) between the root→target axis and root→joint upper segment. */
  upperAngle: number;
  /** Interior elbow/knee bend angle (radians) between upper and lower segments. */
  lowerAngle: number;
  /** Clamped reach distance achieved between root and end effector. */
  clampedDistance: number;
}

/** Pre-allocated flat SoA buffer storing up to `MAX_TRAMPLE_POINTS` `(x, z, radius, strength)`. */
export interface TramplePointBuffer {
  count: number;
  /** Packed Float32Array of length `MAX_TRAMPLE_POINTS * 4`: `[x0, z0, r0, s0, ...]`. */
  readonly data: Float32Array;
}

/** Pre-allocated output container for `computeFoliageBendOffsetInPlace`. */
export interface FoliageBendOffsetOut {
  x: number;
  y: number;
  z: number;
  /** Normalized bend intensity in `[0..1]`. */
  magnitude: number;
}

/** Resolved runtime feature flags for all Level 4 visual/physics systems. */
export interface LivingPhysicsQualityConfig {
  readonly enableCloth: boolean;
  readonly clothTwoFrequency: boolean;
  readonly enableSss: boolean;
  readonly sssFullSunDir: boolean;
  readonly enableFoliageBend: boolean;
  readonly maxTramplePoints: number;
  readonly enableFresnelRim: boolean;
  readonly fresnelIntensityScale: number;
  readonly enableAnalyticalIk: boolean;
}

export function createTwoBoneIkOut(): TwoBoneIkOut {
  return {
    jointX: 0,
    jointY: 0,
    jointZ: 0,
    endX: 0,
    endY: 0,
    endZ: 0,
    upperAngle: 0,
    lowerAngle: 0,
    clampedDistance: 0,
  };
}

export function createTramplePointBuffer(): TramplePointBuffer {
  return {
    count: 0,
    data: new Float32Array(MAX_TRAMPLE_POINTS * TRAMPLE_POINT_STRIDE),
  };
}

export function createFoliageBendOffsetOut(): FoliageBendOffsetOut {
  return { x: 0, y: 0, z: 0, magnitude: 0 };
}

function safeFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Analytical Two-Bone Inverse Kinematics solver via the Law of Cosines.
 * Guarantees ZERO allocations, finite outputs on arbitrary/corrupt inputs,
 * exact segment lengths `dist(root, joint) ≈ lenUpper` and `dist(joint, end) ≈ lenLower`,
 * and smooth clamping at full extension or minimum fold.
 */
export function solveTwoBoneIkInPlace(
  rootX: number,
  rootY: number,
  rootZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  lenUpper: number,
  lenLower: number,
  poleX: number,
  poleY: number,
  poleZ: number,
  out: TwoBoneIkOut,
): TwoBoneIkOut {
  const rx = safeFinite(rootX, 0);
  const ry = safeFinite(rootY, 0);
  const rz = safeFinite(rootZ, 0);
  const tx = safeFinite(targetX, rx);
  const ty = safeFinite(targetY, ry - 1);
  const tz = safeFinite(targetZ, rz);
  const px = safeFinite(poleX, rx);
  const py = safeFinite(poleY, ry);
  const pz = safeFinite(poleZ, rz + 1);

  const l1 = Math.max(MIN_IK_EPSILON * 10, Math.abs(safeFinite(lenUpper, 0.5)));
  const l2 = Math.max(MIN_IK_EPSILON * 10, Math.abs(safeFinite(lenLower, 0.5)));

  const dxRaw = tx - rx;
  const dyRaw = ty - ry;
  const dzRaw = tz - rz;
  const rawDist = Math.hypot(dxRaw, dyRaw, dzRaw);

  // Unit direction from root to target (fallback straight down on degenerate overlap)
  let dirX = 0;
  let dirY = -1;
  let dirZ = 0;
  if (rawDist > MIN_IK_EPSILON && Number.isFinite(rawDist)) {
    const invD = 1 / rawDist;
    dirX = dxRaw * invD;
    dirY = dyRaw * invD;
    dirZ = dzRaw * invD;
  }

  // Safe reach clamp prevents `Math.acos` domain violations / NaN
  const minReach = Math.abs(l1 - l2) + MIN_IK_EPSILON;
  const maxReach = Math.max(minReach, l1 + l2 - MIN_IK_EPSILON);
  const d = clamp(rawDist, minReach, maxReach);

  // Law of Cosines for shoulder/hip angle offset (upperAngle) and elbow/knee bend (lowerAngle)
  const cosUpper = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const upperAngle = Math.acos(cosUpper);
  const sinUpper = Math.sqrt(Math.max(0, 1 - cosUpper * cosUpper));

  const cosLower = clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1);
  const lowerAngle = Math.acos(cosLower);

  // Project pole vector onto the plane perpendicular to target direction `dir`
  const vpx = px - rx;
  const vpy = py - ry;
  const vpz = pz - rz;
  const poleProj = vpx * dirX + vpy * dirY + vpz * dirZ;
  let bendX = vpx - dirX * poleProj;
  let bendY = vpy - dirY * poleProj;
  let bendZ = vpz - dirZ * poleProj;
  let bendLen = Math.hypot(bendX, bendY, bendZ);

  // Fallback perpendicular axis when pole lies collinearly on root→target line
  if (bendLen <= MIN_IK_EPSILON || !Number.isFinite(bendLen)) {
    const refX = Math.abs(dirY) < 0.9 ? 0 : 1;
    const refY = Math.abs(dirY) < 0.9 ? 1 : 0;
    const refZ = 0;
    bendX = refY * dirZ - refZ * dirY;
    bendY = refZ * dirX - refX * dirZ;
    bendZ = refX * dirY - refY * dirX;
    bendLen = Math.hypot(bendX, bendY, bendZ);
  }

  if (bendLen > MIN_IK_EPSILON && Number.isFinite(bendLen)) {
    const invB = 1 / bendLen;
    bendX *= invB;
    bendY *= invB;
    bendZ *= invB;
  } else {
    bendX = 0;
    bendY = 0;
    bendZ = 1;
  }

  const alongDist = l1 * cosUpper;
  const perpDist = l1 * sinUpper;

  out.jointX = rx + dirX * alongDist + bendX * perpDist;
  out.jointY = ry + dirY * alongDist + bendY * perpDist;
  out.jointZ = rz + dirZ * alongDist + bendZ * perpDist;

  out.endX = rx + dirX * d;
  out.endY = ry + dirY * d;
  out.endZ = rz + dirZ * d;

  out.upperAngle = upperAngle;
  out.lowerAngle = lowerAngle;
  out.clampedDistance = d;

  return out;
}

/**
 * Pure CPU mirror of the GLSL Interactive Foliage Bending formula used in `livingWindShader.ts`.
 * `tramplePoints` holds packed `[x0, z0, radius0, strength0, ...]` (stride 4).
 */
export function computeFoliageBendOffsetInPlace(
  foliageX: number,
  foliageZ: number,
  tramplePoints: ArrayLike<number>,
  activeCount: number,
  maxBend: number,
  out: FoliageBendOffsetOut,
): FoliageBendOffsetOut {
  const fx = safeFinite(foliageX, 0);
  const fz = safeFinite(foliageZ, 0);
  const safeMaxBend = clamp(safeFinite(maxBend, 0), 0, 10);
  const maxAvailable = Math.floor((tramplePoints?.length ?? 0) / TRAMPLE_POINT_STRIDE);
  const count = Math.min(
    MAX_TRAMPLE_POINTS,
    maxAvailable,
    Math.max(0, Math.floor(safeFinite(activeCount, 0))),
  );

  let accX = 0;
  let accZ = 0;
  let accWeight = 0;

  for (let i = 0; i < count; i += 1) {
    const base = i * TRAMPLE_POINT_STRIDE;
    const px = safeFinite(tramplePoints[base], Number.NaN);
    const pz = safeFinite(tramplePoints[base + 1], Number.NaN);
    const radius = clamp(safeFinite(tramplePoints[base + 2], 0), 0, 200);
    const strength = clamp(safeFinite(tramplePoints[base + 3], 0), 0, 2);

    if (!Number.isFinite(px) || !Number.isFinite(pz) || radius <= MIN_IK_EPSILON || strength <= 0) {
      continue;
    }

    const dx = fx - px;
    const dz = fz - pz;
    const distSq = dx * dx + dz * dz;
    const radiusSq = radius * radius;
    if (distSq >= radiusSq) continue;

    const dist = Math.sqrt(distSq);
    const falloff = 1 - dist / radius;
    const weight = falloff * falloff * strength;

    let nx = 1;
    let nz = 0;
    if (dist > MIN_IK_EPSILON) {
      const inv = 1 / dist;
      nx = dx * inv;
      nz = dz * inv;
    }

    accX += nx * weight;
    accZ += nz * weight;
    accWeight += weight;
  }

  let bendX = accX * safeMaxBend;
  let bendZ = accZ * safeMaxBend;
  const horizMag = Math.hypot(bendX, bendZ);
  if (horizMag > safeMaxBend && horizMag > MIN_IK_EPSILON) {
    const scale = safeMaxBend / horizMag;
    bendX *= scale;
    bendZ *= scale;
  }

  const clampedWeight = clamp(accWeight, 0, 1);
  out.x = bendX;
  out.z = bendZ;
  out.y = clampedWeight > 0 ? -safeMaxBend * 0.52 * clampedWeight : 0;
  out.magnitude = safeMaxBend > MIN_IK_EPSILON ? clamp(Math.hypot(bendX, bendZ) / safeMaxBend, 0, 1) : 0;

  return out;
}

/**
 * Lightweight view-dependent Subsurface Scattering (SSS) backlight intensity `[0..1]`.
 *
 * Sign convention:
 * - `viewDotLight`: `dot(V, L)` where `V` points from surface toward camera and `L` toward sun.
 *   When the sun is directly behind a leaf/sail/banner (backlighting), `viewDotLight ≈ -1` -> peak SSS.
 * - `normalDotSun`: `dot(N, L)` where `N` is surface normal. Back-lit thin faces have `normalDotSun < 0`.
 * - `thickness`: translucency factor in `[0..1]` (`0` opaque, `1` paper-thin leaf/silk).
 */
export function computeSubsurfaceScatterIntensity(
  viewDotLight: number,
  normalDotSun: number,
  thickness: number,
): number {
  const safeViewDot = clamp(safeFinite(viewDotLight, 0), -1, 1);
  const safeNormalDot = clamp(safeFinite(normalDotSun, 0), -1, 1);
  const safeThickness = clamp(safeFinite(thickness, 0), 0, 1);
  if (safeThickness <= 0) return 0;

  const backLit = Math.pow(clamp(-safeViewDot, 0, 1), 2.5);
  const wrap = clamp((-safeNormalDot + 0.35) / 1.35, 0, 1);
  return clamp((backLit * 0.72 + wrap * 0.28) * safeThickness, 0, 1);
}

/**
 * Pure Fresnel rim silhouette factor `[0..1]`, safe under `NaN` / negative dot products.
 */
export function computeFresnelRimFactor(
  normalDotView: number,
  rimPower: number = DEFAULT_FRESNEL_RIM_POWER,
): number {
  const ndv = clamp(safeFinite(normalDotView, 0), 0, 1);
  const p = clamp(safeFinite(rimPower, DEFAULT_FRESNEL_RIM_POWER), 0.5, 8);
  return clamp(Math.pow(1 - ndv, p), 0, 1);
}

/**
 * Writes a single trample point into a pre-allocated `TramplePointBuffer` in-place.
 */
export function writeTramplePointInPlace(
  buffer: TramplePointBuffer,
  index: number,
  x: number,
  z: number,
  radius: number,
  strength: number,
): void {
  if (!Number.isInteger(index) || index < 0 || index >= MAX_TRAMPLE_POINTS) return;
  const base = index * TRAMPLE_POINT_STRIDE;
  buffer.data[base] = safeFinite(x, 0);
  buffer.data[base + 1] = safeFinite(z, 0);
  buffer.data[base + 2] = clamp(safeFinite(radius, 0), 0, 200);
  buffer.data[base + 3] = clamp(safeFinite(strength, 0), 0, 2);
}

/**
 * Resolves exact Level 4 feature gates for graphics quality, Auto-Lite, thermal tier,
 * and `prefers-reduced-motion`.
 */
export function resolveLivingPhysicsQualityConfig(
  quality: LivingPhysicsQualityInput | null | undefined,
  isAutoLite: boolean = false,
  thermalTier: LivingPhysicsThermalTier | null | undefined = null,
  prefersReducedMotion: boolean = false,
): LivingPhysicsQualityConfig {
  const reduced = prefersReducedMotion === true;
  const isLowOrHot =
    quality === 'low' || isAutoLite === true || thermalTier === 'hot';

  if (isLowOrHot) {
    return {
      enableCloth: !reduced,
      clothTwoFrequency: false,
      enableSss: false,
      sssFullSunDir: false,
      enableFoliageBend: false,
      maxTramplePoints: 0,
      // Keep lightweight Fresnel rim even on low/hot so combat silhouettes remain crisp.
      enableFresnelRim: true,
      fresnelIntensityScale: 0.72,
      enableAnalyticalIk: false,
    };
  }

  if (quality === 'medium' || thermalTier === 'warm') {
    return {
      enableCloth: !reduced,
      clothTwoFrequency: false,
      enableSss: true,
      sssFullSunDir: false,
      enableFoliageBend: !reduced,
      maxTramplePoints: reduced ? 0 : 4,
      enableFresnelRim: true,
      fresnelIntensityScale: 0.9,
      enableAnalyticalIk: !reduced,
    };
  }

  // 'high'
  return {
    enableCloth: !reduced,
    clothTwoFrequency: !reduced,
    enableSss: true,
    sssFullSunDir: true,
    enableFoliageBend: !reduced,
    maxTramplePoints: reduced ? 0 : MAX_TRAMPLE_POINTS,
    enableFresnelRim: true,
    fresnelIntensityScale: 1.0,
    enableAnalyticalIk: !reduced,
  };
}
