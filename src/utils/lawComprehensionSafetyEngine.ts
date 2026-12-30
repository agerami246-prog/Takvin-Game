/**
 * Pure, deterministic, zero-allocation spatial safety engine for «درک قانون»
 * (Law Comprehension) effects and orbs in HallOfLaws3D & HeroTraining3DViewport.
 * Ensures floating orbs, rings, and pedestals never clip through the character body.
 */

export const DEFAULT_DAO_CHARACTER_RADIUS = 0.52;
export const DEFAULT_DAO_EFFECT_RADIUS = 0.14;
export const DEFAULT_DAO_SAFE_MARGIN = 0.28;
export const HALL_OF_LAWS_MIN_SAFE_ORB_RADIUS = 3.2;

export type DaoPlacementMode = 'orbit_ring' | 'offset_orb';

export interface SafeDaoEffectPlacementInput {
  mode: DaoPlacementMode;
  characterX: number;
  characterY: number;
  characterZ: number;
  characterRadius?: number;
  effectRadius?: number;
  minMargin?: number;
  requestedOrbitRadius?: number;
  requestedOffsetX?: number;
  requestedOffsetZ?: number;
  effectY?: number;
  angleRad?: number;
}

export interface SafeDaoEffectPlacement {
  x: number;
  y: number;
  z: number;
  orbitRadius: number;
  minClearanceDistance: number;
  effectRadius: number;
  wasAdjusted: boolean;
}

function finiteOr(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function createSafeDaoEffectPlacementScratch(): SafeDaoEffectPlacement {
  return {
    x: 0,
    y: 1.5,
    z: 0,
    orbitRadius: DEFAULT_DAO_CHARACTER_RADIUS + DEFAULT_DAO_EFFECT_RADIUS + DEFAULT_DAO_SAFE_MARGIN,
    minClearanceDistance:
      DEFAULT_DAO_CHARACTER_RADIUS + DEFAULT_DAO_EFFECT_RADIUS + DEFAULT_DAO_SAFE_MARGIN,
    effectRadius: DEFAULT_DAO_EFFECT_RADIUS,
    wasAdjusted: false,
  };
}

/**
 * In-place zero-allocation placement solver safe for useFrame / requestAnimationFrame loops.
 * Guarantees:
 * - For `orbit_ring`: `orbitRadius >= characterRadius + effectRadius + minMargin`
 *   centered around `(characterX, effectY, characterZ)` so the inner edge clears the character.
 * - For `offset_orb`: `hypot(x - characterX, z - characterZ) >= characterRadius + effectRadius + minMargin`
 *   so the orb/pedestal body never clips through the character silhouette.
 */
export function computeSafeDaoEffectPlacementInPlace(
  input: SafeDaoEffectPlacementInput,
  out: SafeDaoEffectPlacement,
): SafeDaoEffectPlacement {
  const charX = clamp(finiteOr(input.characterX, 0), -500, 500);
  const charY = clamp(finiteOr(input.characterY, 0), -50, 500);
  const charZ = clamp(finiteOr(input.characterZ, 0), -500, 500);
  const charRadius = clamp(
    finiteOr(input.characterRadius, DEFAULT_DAO_CHARACTER_RADIUS),
    0.1,
    10,
  );
  const effectRadius = clamp(
    finiteOr(input.effectRadius, DEFAULT_DAO_EFFECT_RADIUS),
    0.01,
    10,
  );
  const minMargin = clamp(
    finiteOr(input.minMargin, DEFAULT_DAO_SAFE_MARGIN),
    0.05,
    5,
  );
  const minClearance = charRadius + effectRadius + minMargin;
  const effectY = clamp(finiteOr(input.effectY, charY + 1.45), -10, 500);

  out.minClearanceDistance = minClearance;
  out.effectRadius = effectRadius;
  out.y = effectY;

  if (input.mode === 'orbit_ring') {
    const requestedR = Math.max(0, finiteOr(input.requestedOrbitRadius, minClearance));
    const safeR = requestedR >= minClearance ? requestedR : minClearance;
    out.x = charX;
    out.z = charZ;
    out.orbitRadius = safeR;
    out.wasAdjusted = safeR > requestedR + 1e-6;
    return out;
  }

  // offset_orb mode
  const angle = finiteOr(input.angleRad, 0);
  const hasExplicitOffset =
    typeof input.requestedOffsetX === 'number' || typeof input.requestedOffsetZ === 'number';
  const reqDx = hasExplicitOffset
    ? finiteOr(input.requestedOffsetX, 0)
    : Math.cos(angle) * Math.max(minClearance, finiteOr(input.requestedOrbitRadius, minClearance));
  const reqDz = hasExplicitOffset
    ? finiteOr(input.requestedOffsetZ, 0)
    : Math.sin(angle) * Math.max(minClearance, finiteOr(input.requestedOrbitRadius, minClearance));

  const dist = Math.hypot(reqDx, reqDz);
  if (dist >= minClearance) {
    out.x = charX + reqDx;
    out.z = charZ + reqDz;
    out.orbitRadius = dist;
    out.wasAdjusted = false;
    return out;
  }

  const dirX = dist > 1e-4 ? reqDx / dist : Math.cos(angle);
  const dirZ = dist > 1e-4 ? reqDz / dist : Math.sin(angle);
  const dirLen = Math.hypot(dirX, dirZ) || 1;
  out.x = charX + (dirX / dirLen) * minClearance;
  out.z = charZ + (dirZ / dirLen) * minClearance;
  out.orbitRadius = minClearance;
  out.wasAdjusted = true;
  return out;
}

export function computeSafeDaoEffectPlacement(
  input: SafeDaoEffectPlacementInput,
): SafeDaoEffectPlacement {
  const out = createSafeDaoEffectPlacementScratch();
  return computeSafeDaoEffectPlacementInPlace(input, out);
}

/**
 * Returns true if a placed orb/pedestal center clips inside the character's safe clearance zone.
 */
export function hasCharacterEffectClipping(params: {
  characterX: number;
  characterZ: number;
  effectX: number;
  effectZ: number;
  characterRadius?: number;
  effectRadius?: number;
  minMargin?: number;
  isOrbitRingCentered?: boolean;
  orbitRingRadius?: number;
}): boolean {
  const charRadius = clamp(
    finiteOr(params.characterRadius, DEFAULT_DAO_CHARACTER_RADIUS),
    0.1,
    10,
  );
  const effectRadius = clamp(
    finiteOr(params.effectRadius, DEFAULT_DAO_EFFECT_RADIUS),
    0.01,
    10,
  );
  const minMargin = clamp(
    finiteOr(params.minMargin, DEFAULT_DAO_SAFE_MARGIN),
    0.05,
    5,
  );
  const required = charRadius + effectRadius + minMargin;

  if (params.isOrbitRingCentered) {
    const r = Math.max(0, finiteOr(params.orbitRingRadius, 0));
    const offset = Math.hypot(
      finiteOr(params.effectX, 0) - finiteOr(params.characterX, 0),
      finiteOr(params.effectZ, 0) - finiteOr(params.characterZ, 0),
    );
    return r - offset < required - 1e-4;
  }

  const dist = Math.hypot(
    finiteOr(params.effectX, 0) - finiteOr(params.characterX, 0),
    finiteOr(params.effectZ, 0) - finiteOr(params.characterZ, 0),
  );
  return dist < required - 1e-4;
}

/**
 * Ensures HallOfLaws3D orb ring radii stay outside the central dais/character safe zone.
 */
export function resolveSafeHallOfLawsOrbRadius(requestedRadius: number): number {
  const safeReq = Math.max(0, finiteOr(requestedRadius, HALL_OF_LAWS_MIN_SAFE_ORB_RADIUS));
  return Math.max(HALL_OF_LAWS_MIN_SAFE_ORB_RADIUS, safeReq);
}
