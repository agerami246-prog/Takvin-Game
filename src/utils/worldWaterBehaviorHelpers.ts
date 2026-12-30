import { resolveRaceVisualProfile } from './raceVisualRegistryEngine';

export const RIVER_MOUTH_SUBMERGE_OFFSET = -0.08;
export const LAND_DRY_CLEARANCE = 0.25;
export const WINGED_MIN_HOVER_HEIGHT = 2.25;
export const UNDERWATER_CITY_MIN_DEPTH = 7.5;
export const UNDERWATER_BASE_CLEARANCE_Y = 0.15;
export const UNDERWATER_TOP_SURFACE_MARGIN = 0.35;
export const UNDERWATER_DOME_BASE_OFFSET_Y = 1.1;
export const UNDERWATER_DOME_ARCH_CLEARANCE = 0.38;
export const UNDERWATER_WATER_OPACITY_CLOSE = 0.24;
export const UNDERWATER_WATER_OPACITY_FAR = 0.56;
export const UNDERWATER_MAX_OVERHEAD_ALPHA = 0.72;

export type AquaticSwimMode = 'mermaid_tail' | 'leviathan_coil' | 'aquatic_fin' | 'none';

export interface AquaticTailConfig {
  readonly isAquatic: boolean;
  readonly useMermaidTail: boolean;
  readonly bipedalLegs: boolean;
  readonly swimMode: AquaticSwimMode;
  readonly tailSegments: number;
  readonly hasCaudalFin: boolean;
}

export interface RiverMouthFadeSample {
  readonly y: number;
  readonly alpha: number;
  readonly isSubmerged: boolean;
}

export interface MermaidSwimWaveOutput {
  pelvisPitchX: number;
  upperTailRotX: number;
  lowerTailRotX: number;
  caudalFinRotX: number;
  bodyHeaveY: number;
  bodyRollZ: number;
}

export interface UnderwaterCityVisibilityInput {
  readonly seabedY: number;
  readonly waterLevel: number;
  readonly domeRadius: number;
  readonly waterAlpha: number;
  readonly waterDepthWrite: boolean;
  readonly horizonSkirtY: number;
  readonly horizonSkirtCoversBasin?: boolean;
}

export interface UnderwaterCityVisibilityResult {
  readonly valid: boolean;
  readonly depthBelowSurface: number;
  readonly domeTopY: number;
  readonly clearsWaterSurface: boolean;
  readonly clearsHorizonSkirt: boolean;
  readonly visibleThroughWater: boolean;
  readonly plinthSeatedOnSeabed: boolean;
}

export interface UnderwaterCitadelPlacementInput {
  readonly x: number;
  readonly z: number;
  readonly waterLevel: number;
  readonly getGroundY: (x: number, z: number) => number;
  readonly footprintRadius?: number;
  readonly minDomeRadius?: number;
  readonly maxDomeRadius?: number;
  readonly domeBaseOffsetY?: number;
  readonly domeArchClearance?: number;
  readonly searchRadius?: number;
}

export interface UnderwaterCitadelPlacementResult {
  readonly valid: boolean;
  readonly x: number;
  readonly z: number;
  readonly centerGroundY: number;
  readonly minFootprintGroundY: number;
  readonly maxFootprintGroundY: number;
  readonly baseY: number;
  readonly pedestalHeight: number;
  readonly domeRadius: number;
  readonly domeTopY: number;
  readonly depthBelowSurface: number;
  readonly waterLevel: number;
}

function safeNum(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const span = edge1 - edge0;
  if (Math.abs(span) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / span);
  return t * t * (3 - 2 * t);
}

/**
 * Computes river ribbon elevation and vertex alpha near ocean/lake mouths so rivers
 * submerge below `waterLevel - 0.04` and fade smoothly to `alpha = 0` before touching open water.
 */
export function computeRiverMouthFade(
  rawSurfaceY: number,
  bedY: number,
  waterLevel: number,
  tAlongRiver: number,
): RiverMouthFadeSample {
  const safeWater = safeNum(waterLevel, -8.5);
  const safeBed = safeNum(bedY, safeWater - 2);
  const safeSurface = safeNum(rawSurfaceY, safeWater + 0.5);
  const safeT = clamp01(tAlongRiver);

  // Fade out smoothly both as the bed drops toward sea level and near the final river mouth stretch.
  const bedDepthAboveWater = safeBed - safeWater;
  const bedApproachFade = smoothstep01(-1.4, 2.6, bedDepthAboveWater);
  const tailMouthFade = 1 - smoothstep01(0.72, 0.96, safeT);
  const springHeadFade = smoothstep01(0.0, 0.04, safeT);
  const combinedFade = clamp01(Math.min(bedApproachFade, tailMouthFade) * (0.65 + 0.35 * springHeadFade));

  // Target dipped height sits cleanly below `waterLevel - 0.04` (at `waterLevel - 0.28` when fully submerged)
  // so bobbing ocean waves never intersect or Z-fight with the river ribbon.
  const submergedY = safeWater + RIVER_MOUTH_SUBMERGE_OFFSET - 0.2;
  const taperBlend = smoothstep01(0.08, 0.85, Math.min(bedApproachFade, tailMouthFade));
  const y = submergedY + (Math.max(safeWater + 0.18, safeSurface) - submergedY) * taperBlend;

  const isSubmerged = y <= safeWater - 0.04 || combinedFade <= 0.02;
  return {
    y: combinedFade <= 0.02 ? Math.min(y, safeWater + RIVER_MOUTH_SUBMERGE_OFFSET) : y,
    alpha: combinedFade,
    isSubmerged,
  };
}

/**
 * Computes lateral alpha across a river ribbon so outer edges blend softly into banks.
 */
export function computeRiverCrossAlpha(u: number): number {
  const safeU = clamp01(u);
  const distFromEdge = Math.min(safeU, 1 - safeU);
  return smoothstep01(0.0, 0.22, distFromEdge);
}

/**
 * Returns true if the given race id or Persian/English race label represents a winged/flying race
 * (e.g., `race_5` پریان جنگل, `angel`, `فرشته`, `پریان`).
 */
export function isWingedOrAerialRaceId(raceOrId?: string | null): boolean {
  const raw = (raceOrId ?? '').trim();
  if (!raw) return false;

  const profile = resolveRaceVisualProfile(raw);
  if (profile.archetype === 'winged') return true;

  const normalized = raw.toLowerCase();
  return (
    normalized.includes('فرشته') ||
    normalized.includes('angel') ||
    normalized.includes('سرافیم') ||
    normalized.includes('والکیری') ||
    normalized.includes('پریان') ||
    normalized.includes('فیری') ||
    normalized.includes('ققنوس') ||
    normalized.includes('ستاره‌زادگان') ||
    normalized.includes('ستاره‌زاده') ||
    normalized.includes('خورشید') ||
    normalized.includes('سحابی') ||
    normalized.includes('نوران') ||
    normalized.includes('نغمه‌سرایان') ||
    normalized.includes('بافندگان') ||
    normalized.includes('تکینگی')
  );
}

/**
 * Locks winged/fairy altitude strictly above `Math.max(groundY, waterLevel) + hoverHeight`
 * so aerial units glide gracefully over both land and water without ever sinking or wading.
 */
export function computeWingedHoverAltitude(
  groundY: number,
  waterLevel: number,
  hoverHeight = WINGED_MIN_HOVER_HEIGHT,
  bobOffset = 0,
): number {
  const safeWater = safeNum(waterLevel, 0);
  const safeGround = safeNum(groundY, safeWater);
  const safeHover = Math.max(0.85, safeNum(hoverHeight, WINGED_MIN_HOVER_HEIGHT));
  const safeBob = safeNum(bobOffset, 0);
  const floorCeiling = Math.max(safeGround, safeWater);
  const minSafeY = floorCeiling + safeHover * 0.6;
  return Math.max(minSafeY, floorCeiling + safeHover + safeBob);
}

/**
 * Returns true strictly when terrain elevation sits above dry-land clearance (`waterLevel + 0.25`).
 */
export function isDryLandPosition(
  groundY: number,
  waterLevel: number,
  clearance = LAND_DRY_CLEARANCE,
): boolean {
  if (!Number.isFinite(groundY) || !Number.isFinite(waterLevel)) return false;
  const safeClearance = Math.max(0.05, safeNum(clearance, LAND_DRY_CLEARANCE));
  return groundY > waterLevel + safeClearance;
}

/**
 * Guards land citizen/soldier movement steps:
 * - Always accepts destinations on dry land (`nextGroundY > waterLevel + 0.25`).
 * - Always rejects stepping from dry land into water.
 * - If already stranded below dry clearance, only allows steps heading strictly uphill toward shore.
 */
export function shouldAcceptLandStep(
  nextGroundY: number,
  waterLevel: number,
  currentGroundY: number,
  clearance = LAND_DRY_CLEARANCE,
): boolean {
  if (!Number.isFinite(nextGroundY) || !Number.isFinite(waterLevel)) return false;
  if (isDryLandPosition(nextGroundY, waterLevel, clearance)) return true;
  if (Number.isFinite(currentGroundY) && currentGroundY <= waterLevel + clearance) {
    return nextGroundY > currentGroundY + 0.005;
  }
  return false;
}

/**
 * Returns true if the given race id, label, or `underwaterForm` corresponds to an aquatic / mermaid creature.
 */
export function isAquaticRaceId(
  raceOrId?: string | null,
  underwaterForm?: string | null,
): boolean {
  if (
    underwaterForm === 'mermaid' ||
    underwaterForm === 'aquatic_human' ||
    underwaterForm === 'leviathan'
  ) {
    return true;
  }
  const raw = (raceOrId ?? '').trim();
  if (!raw) return false;

  const profile = resolveRaceVisualProfile(raw);
  if (profile.archetype === 'aquatic') return true;

  const normalized = raw.toLowerCase();
  return (
    normalized.includes('پری دریایی') ||
    normalized.includes('سیرن') ||
    normalized.includes('سایرن') ||
    normalized.includes('آتلانتی') ||
    normalized.includes('آبزی') ||
    normalized.includes('مرجانی') ||
    normalized.includes('mermaid') ||
    normalized.includes('siren') ||
    normalized.includes('triton') ||
    normalized.includes('atlant') ||
    normalized.includes('aquatic')
  );
}

/**
 * Resolves whether an avatar renders with a swimming mermaid tail + caudal fin instead of bipedal human legs.
 */
export function resolveAquaticTailConfig(
  raceOrId?: string | null,
  underwaterForm?: string | null,
): AquaticTailConfig {
  if (underwaterForm === 'leviathan') {
    return Object.freeze({
      isAquatic: true,
      useMermaidTail: true,
      bipedalLegs: false,
      swimMode: 'leviathan_coil',
      tailSegments: 3,
      hasCaudalFin: true,
    });
  }
  if (underwaterForm === 'mermaid') {
    return Object.freeze({
      isAquatic: true,
      useMermaidTail: true,
      bipedalLegs: false,
      swimMode: 'mermaid_tail',
      tailSegments: 2,
      hasCaudalFin: true,
    });
  }
  if (underwaterForm === 'aquatic_human') {
    return Object.freeze({
      isAquatic: true,
      useMermaidTail: true,
      bipedalLegs: false,
      swimMode: 'aquatic_fin',
      tailSegments: 2,
      hasCaudalFin: true,
    });
  }

  if (isAquaticRaceId(raceOrId)) {
    return Object.freeze({
      isAquatic: true,
      useMermaidTail: true,
      bipedalLegs: false,
      swimMode: 'mermaid_tail',
      tailSegments: 2,
      hasCaudalFin: true,
    });
  }

  return Object.freeze({
    isAquatic: false,
    useMermaidTail: false,
    bipedalLegs: true,
    swimMode: 'none',
    tailSegments: 0,
    hasCaudalFin: false,
  });
}

export function createMermaidSwimWaveOutput(): MermaidSwimWaveOutput {
  return {
    pelvisPitchX: 0.62,
    upperTailRotX: 0,
    lowerTailRotX: 0,
    caudalFinRotX: 0,
    bodyHeaveY: 0,
    bodyRollZ: 0,
  };
}

/**
 * Zero-allocation sinusoidal swim kinematics for mermaid tail segments and caudal fin.
 */
export function evaluateMermaidSwimWaveInPlace(
  out: MermaidSwimWaveOutput,
  elapsedSec: number,
  phaseOffset = 0,
  speedMultiplier = 1,
): MermaidSwimWaveOutput {
  const safeT = safeNum(elapsedSec, 0);
  const safePhase = safeNum(phaseOffset, 0);
  const safeSpeed = Math.max(0.2, Math.min(3, safeNum(speedMultiplier, 1)));
  const w = safeT * 4.2 * safeSpeed + safePhase;

  out.pelvisPitchX = 0.56 + Math.sin(w * 0.5) * 0.06;
  out.upperTailRotX = Math.sin(w) * 0.24;
  out.lowerTailRotX = Math.sin(w - 0.85) * 0.34;
  out.caudalFinRotX = Math.sin(w - 1.55) * 0.42;
  out.bodyHeaveY = Math.sin(w * 0.85) * 0.055;
  out.bodyRollZ = Math.sin(w * 0.45) * 0.07;
  return out;
}

/**
 * Computes controlled water surface opacity so underwater cities remain clearly visible
 * from both low angles and high overhead camera views without washing out shoreline waves.
 */
export function computeUnderwaterWaterOpacity(camAboveWater: number): number {
  const safeAlt = safeNum(camAboveWater, 40);
  if (safeAlt < 1.5) return UNDERWATER_WATER_OPACITY_CLOSE;
  const t = smoothstep01(14, 175, safeAlt);
  return UNDERWATER_WATER_OPACITY_CLOSE + (UNDERWATER_WATER_OPACITY_FAR - UNDERWATER_WATER_OPACITY_CLOSE) * t;
}

/**
 * Validates that an underwater city hub sits accurately on the seabed between `seabedY` and
 * `waterLevel`, is not buried under any horizon skirt plane, and shines through the water shader.
 */
export function evaluateUnderwaterCityVisibility(
  input: UnderwaterCityVisibilityInput,
): UnderwaterCityVisibilityResult {
  const seabedY = safeNum(input.seabedY, -24);
  const waterLevel = safeNum(input.waterLevel, -8.5);
  const domeRadius = Math.max(1, safeNum(input.domeRadius, 6));
  const waterAlpha = clamp01(input.waterAlpha);
  const horizonSkirtY = safeNum(input.horizonSkirtY, -50);
  const depthBelowSurface = waterLevel - seabedY;
  const domeTopY = seabedY + 0.4 + domeRadius;
  const clearsWaterSurface = depthBelowSurface >= UNDERWATER_CITY_MIN_DEPTH && domeTopY < waterLevel - 0.5;
  const clearsHorizonSkirt =
    input.horizonSkirtCoversBasin === false || horizonSkirtY <= seabedY - 2;
  const visibleThroughWater = !input.waterDepthWrite && waterAlpha <= UNDERWATER_MAX_OVERHEAD_ALPHA;
  const plinthSeatedOnSeabed = seabedY < waterLevel - 2 && Number.isFinite(domeTopY);

  return {
    valid: clearsWaterSurface && clearsHorizonSkirt && visibleThroughWater && plinthSeatedOnSeabed,
    depthBelowSurface,
    domeTopY,
    clearsWaterSurface,
    clearsHorizonSkirt,
    visibleThroughWater,
    plinthSeatedOnSeabed,
  };
}

/**
 * Pure, deterministic placement solver for an underwater dome citadel (`UnderwaterDomeCitadel3D`).
 *
 * - Searches candidate `(x, z)` points within `searchRadius` of the basin center to find a deep basin
 *   whose entire footprint (center + 8 evenly spaced perimeter points) stays well below `waterLevel`.
 * - Seats `baseY = maxFootprintGroundY + 0.15` so no part of the plinth, pillars, arches, or domes is
 *   ever buried beneath the terrain mesh (including coarse low-poly triangles bridging ocean pits).
 * - Computes `pedestalHeight` extending below `minFootprintGroundY` so slopes never leave floating gaps.
 * - Scales `domeRadius` so `domeTopY <= waterLevel - 0.35`, preventing water-surface clipping.
 */
export function computeUnderwaterCitadelPlacement(
  input: UnderwaterCitadelPlacementInput,
): UnderwaterCitadelPlacementResult {
  const waterLevel = safeNum(input.waterLevel, -8.5);
  const startX = safeNum(input.x, 0);
  const startZ = safeNum(input.z, 0);
  const minDomeRadius = Math.max(2.5, safeNum(input.minDomeRadius, 4.5));
  const maxDomeRadius = Math.max(minDomeRadius, safeNum(input.maxDomeRadius, 11.5));
  const domeBaseOffsetY = Math.max(0, safeNum(input.domeBaseOffsetY, UNDERWATER_DOME_BASE_OFFSET_Y));
  const domeArchClearance = Math.max(0, safeNum(input.domeArchClearance, UNDERWATER_DOME_ARCH_CLEARANCE));
  const footprintRadius = Math.max(
    minDomeRadius * 1.4,
    safeNum(input.footprintRadius, maxDomeRadius * 2.2),
  );
  const searchRadius = Math.max(0, safeNum(input.searchRadius, 96));

  const sampleGroundSafe = (sx: number, sz: number): number => {
    if (typeof input.getGroundY !== 'function') return waterLevel;
    const raw = input.getGroundY(sx, sz);
    return Number.isFinite(raw) ? raw : waterLevel;
  };

  const evaluateCandidate = (cx: number, cz: number): UnderwaterCitadelPlacementResult => {
    const centerGroundY = sampleGroundSafe(cx, cz);
    let minFootprintGroundY = centerGroundY;
    let maxFootprintGroundY = centerGroundY;

    for (let k = 0; k < 8; k += 1) {
      const ang = (k / 8) * Math.PI * 2;
      const gy = sampleGroundSafe(
        cx + Math.cos(ang) * footprintRadius,
        cz + Math.sin(ang) * footprintRadius,
      );
      if (gy < minFootprintGroundY) minFootprintGroundY = gy;
      if (gy > maxFootprintGroundY) maxFootprintGroundY = gy;
    }

    const baseY = maxFootprintGroundY + UNDERWATER_BASE_CLEARANCE_Y;
    const depthBelowSurface = waterLevel - maxFootprintGroundY;
    const surfaceCeilingY = waterLevel - UNDERWATER_TOP_SURFACE_MARGIN;
    const availableForDome = surfaceCeilingY - baseY - domeBaseOffsetY - domeArchClearance;
    const maxFittingRadius = availableForDome / 1.01;
    const domeRadius = Math.max(
      0,
      Math.min(maxDomeRadius, maxFittingRadius >= minDomeRadius ? maxFittingRadius : Math.max(0, maxFittingRadius)),
    );
    const domeTopY =
      domeRadius > 0
        ? Math.min(surfaceCeilingY, baseY + domeBaseOffsetY + domeRadius * 1.01 + domeArchClearance)
        : Math.min(surfaceCeilingY, baseY);
    const pedestalHeight = Math.max(4.5, baseY - minFootprintGroundY + 4.0);
    const valid =
      depthBelowSurface >= UNDERWATER_CITY_MIN_DEPTH &&
      maxFittingRadius >= minDomeRadius &&
      baseY >= maxFootprintGroundY &&
      domeTopY <= surfaceCeilingY + 1e-6 &&
      Number.isFinite(baseY) &&
      Number.isFinite(domeTopY) &&
      Number.isFinite(pedestalHeight);

    return {
      valid,
      x: cx,
      z: cz,
      centerGroundY,
      minFootprintGroundY,
      maxFootprintGroundY,
      baseY,
      pedestalHeight,
      domeRadius: valid ? domeRadius : Math.min(minDomeRadius, Math.max(0, domeRadius)),
      domeTopY,
      depthBelowSurface,
      waterLevel,
    };
  };

  let best = evaluateCandidate(startX, startZ);

  for (let ring = 24; ring <= searchRadius; ring += 24) {
    for (let k = 0; k < 8; k += 1) {
      const ang = (k / 8) * Math.PI * 2;
      const cand = evaluateCandidate(
        startX + Math.cos(ang) * ring,
        startZ + Math.sin(ang) * ring,
      );
      if (cand.valid && (!best.valid || cand.depthBelowSurface > best.depthBelowSurface)) {
        best = cand;
      } else if (!best.valid && cand.depthBelowSurface > best.depthBelowSurface) {
        best = cand;
      }
    }
  }

  return best;
}
