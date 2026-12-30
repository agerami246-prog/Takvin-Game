/**
 * TakvinGenesisAI (v1.2) — Zero-Allocation Spatial Influence Map Engine (32×32 Float32Array)
 *
 * - Pure TypeScript, zero external dependencies, zero eval, zero DOM/WebGL requirements.
 * - Matches the repository's 32×32 spatial perception grid (`SPATIAL_GRID_SIZE = 32`,
 *   `1024` cells) and supports both planar city `(x, z)` coordinates (matching
 *   `portalRaidAndHunterPatrolEngine` / `tacticalCrowdNavigationEngine`) and spherical
 *   `Planet3D` `(x, y, z, planetRadius)` coordinates via `worldToSpatialGrid`.
 * - Strictly Zero-Allocation in hot loops: all stamping, 4-neighbor diffusion, sampling,
 *   directional summary, and target-selection routines operate in-place on pre-allocated
 *   `Float32Array(1024)` layers and caller-supplied scratch structs.
 * - Enforces `Number.isFinite` guards on every numeric input and respects the Lv.1 Calm Rule.
 */

import { clampFinite } from './prngAndSecurity';
import {
  createGridCellOut,
  worldToSpatialGrid,
  type GridCellOut,
} from './takvinWorldAdapter';
import { SPATIAL_GRID_SIZE } from './types';

export const SPATIAL_INFLUENCE_VERSION = '1.2' as const;
export const INFLUENCE_GRID_SIZE = SPATIAL_GRID_SIZE; // 32
export const INFLUENCE_CELL_COUNT = INFLUENCE_GRID_SIZE * INFLUENCE_GRID_SIZE; // 1024
export const DEFAULT_INFLUENCE_HALF_EXTENT = 960 as const;
export const DEFAULT_DIFFUSION_SPREAD = 0.28 as const;
export const DEFAULT_DIFFUSION_DECAY = 0.96 as const;
export const DEFAULT_VULNERABILITY_ADVISORY_THRESHOLD = 0.25 as const;

export type SpatialInfluenceLayerId = 'security' | 'danger' | 'prosperity';

export type SpatialInfluenceSourceKind =
  | 'main_house'
  | 'barracks'
  | 'defense_tower'
  | 'alamut_citadel'
  | 'hunter'
  | 'dungeon_gate'
  | 'raid_monster'
  | 'nesyan_tension'
  | 'workshop'
  | 'farm'
  | 'market'
  | 'resource_node';

export type TacticalCardinalDirection = 'north' | 'south' | 'east' | 'west' | 'center';

export interface SpatialInfluenceSource {
  readonly x: number;
  readonly z: number;
  readonly strength: number;
  readonly kind?: SpatialInfluenceSourceKind;
  readonly layer?: SpatialInfluenceLayerId;
  readonly radius?: number;
  /** Optional spherical Y coordinate for Planet3D surface stamping via `worldToSpatialGrid`. */
  readonly y?: number;
  /** Optional planet sphere radius paired with `y` for spherical coordinate stamping. */
  readonly planetRadius?: number;
}

export interface SpatialInfluenceMapConfig {
  readonly halfWorldExtent?: number;
  readonly originX?: number;
  readonly originZ?: number;
}

export interface SpatialInfluenceMapBuffer {
  readonly size: number;
  readonly cellCount: number;
  readonly securityLayer: Float32Array;
  readonly dangerLayer: Float32Array;
  readonly prosperityLayer: Float32Array;
  readonly scratchLayer: Float32Array;
  originX: number;
  originZ: number;
  halfWorldExtent: number;
  invWorldSpan: number;
  stampCount: number;
  diffused: boolean;
}

export interface SpatialInfluenceSampleOut {
  gx: number;
  gz: number;
  security: number;
  danger: number;
  prosperity: number;
  vulnerability: number;
}

export interface TacticalSectorSummaryOut {
  hasThreatOrGap: boolean;
  vulnerableDirection: TacticalCardinalDirection;
  vulnerableDirectionFa: string;
  vulnerableGx: number;
  vulnerableGz: number;
  vulnerableWorldX: number;
  vulnerableWorldZ: number;
  maxVulnerability: number;
  vulnerableSecurity: number;
  vulnerableDanger: number;
  vulnerableProsperity: number;
  safeDirection: TacticalCardinalDirection;
  safeDirectionFa: string;
  safeGx: number;
  safeGz: number;
  safeWorldX: number;
  safeWorldZ: number;
  maxSafetyScore: number;
  avgSecurity: number;
  avgDanger: number;
  avgProsperity: number;
  totalPositiveVulnerability: number;
  northVulnerability: number;
  southVulnerability: number;
  eastVulnerability: number;
  westVulnerability: number;
  advisoryFa: string;
}

export interface InfluenceTargetPointOut {
  found: boolean;
  x: number;
  z: number;
  gx: number;
  gz: number;
  score: number;
}

export type InfluenceSteeringMode = 'hunter_patrol' | 'raid_monster';

// ---------------------------------------------------------------------------
// Pre-allocated Frozen Persian Text Lookups (Zero runtime string allocation)
// ---------------------------------------------------------------------------

export const TACTICAL_DIRECTION_LABELS_FA: Readonly<Record<TacticalCardinalDirection, string>> =
  Object.freeze({
    north: 'شمالی',
    south: 'جنوبی',
    east: 'شرقی',
    west: 'غربی',
    center: 'مرکزی',
  });

const PROSPEROUS_GAP_ADVISORY_FA: Readonly<Record<TacticalCardinalDirection, string>> =
  Object.freeze({
    north: 'بخش شمالی شهر با رونق بالا پوشش دفاعی کمتری دارد؛ تقویت برج یا سربازخانه پیشنهاد می‌شود.',
    south: 'بخش جنوبی شهر با رونق بالا پوشش دفاعی کمتری دارد؛ تقویت برج یا سربازخانه پیشنهاد می‌شود.',
    east: 'بخش شرقی شهر با رونق بالا پوشش دفاعی کمتری دارد؛ تقویت برج یا سربازخانه پیشنهاد می‌شود.',
    west: 'بخش غربی شهر با رونق بالا پوشش دفاعی کمتری دارد؛ تقویت برج یا سربازخانه پیشنهاد می‌شود.',
    center: 'بخش مرکزی شهر با رونق بالا پوشش دفاعی کمتری دارد؛ تقویت برج یا سربازخانه پیشنهاد می‌شود.',
  });

const THREAT_PRESSURE_ADVISORY_FA: Readonly<Record<TacticalCardinalDirection, string>> =
  Object.freeze({
    north: 'بخش شمالی شهر در معرض فشار دفاعی قرار دارد؛ تقویت برج یا سربازخانه پیشنهاد می‌شود.',
    south: 'بخش جنوبی شهر در معرض فشار دفاعی قرار دارد؛ تقویت برج یا سربازخانه پیشنهاد می‌شود.',
    east: 'بخش شرقی شهر در معرض فشار دفاعی قرار دارد؛ تقویت برج یا سربازخانه پیشنهاد می‌شود.',
    west: 'بخش غربی شهر در معرض فشار دفاعی قرار دارد؛ تقویت برج یا سربازخانه پیشنهاد می‌شود.',
    center: 'بخش مرکزی شهر در معرض فشار دفاعی قرار دارد؛ تقویت برج یا سربازخانه پیشنهاد می‌شود.',
  });

const SOURCE_KIND_DEFAULT_LAYER: Readonly<Record<SpatialInfluenceSourceKind, SpatialInfluenceLayerId>> =
  Object.freeze({
    main_house: 'security',
    barracks: 'security',
    defense_tower: 'security',
    alamut_citadel: 'security',
    hunter: 'security',
    dungeon_gate: 'danger',
    raid_monster: 'danger',
    nesyan_tension: 'danger',
    workshop: 'prosperity',
    farm: 'prosperity',
    market: 'prosperity',
    resource_node: 'prosperity',
  });

const MAX_IDX = INFLUENCE_GRID_SIZE - 1;
const HALF_GRID = INFLUENCE_GRID_SIZE * 0.5;
const MAX_STAMP_CELL_RADIUS = 4;
const MAX_LAYER_CELL_VALUE = 100;
const EPS = 1e-6;

// Reusable module scratch cell for spherical conversions (`worldToSpatialGrid`)
const _sphericalCellScratch: GridCellOut = createGridCellOut();

// Precomputed 8-direction unit offsets for zero-allocation approach sampling
const RING_COS = new Float32Array(8);
const RING_SIN = new Float32Array(8);
for (let i = 0; i < 8; i += 1) {
  const angle = (i / 8) * Math.PI * 2;
  RING_COS[i] = Math.cos(angle);
  RING_SIN[i] = Math.sin(angle);
}

// ---------------------------------------------------------------------------
// Factory & Scratch Constructors
// ---------------------------------------------------------------------------

export function createSpatialInfluenceMapBuffer(
  config?: SpatialInfluenceMapConfig,
): SpatialInfluenceMapBuffer {
  const halfExtent = clampFinite(
    config?.halfWorldExtent,
    20,
    50_000,
    DEFAULT_INFLUENCE_HALF_EXTENT,
  );
  const originX = clampFinite(config?.originX, -100_000, 100_000, 0);
  const originZ = clampFinite(config?.originZ, -100_000, 100_000, 0);

  return {
    size: INFLUENCE_GRID_SIZE,
    cellCount: INFLUENCE_CELL_COUNT,
    securityLayer: new Float32Array(INFLUENCE_CELL_COUNT),
    dangerLayer: new Float32Array(INFLUENCE_CELL_COUNT),
    prosperityLayer: new Float32Array(INFLUENCE_CELL_COUNT),
    scratchLayer: new Float32Array(INFLUENCE_CELL_COUNT),
    originX,
    originZ,
    halfWorldExtent: halfExtent,
    invWorldSpan: 1 / (halfExtent * 2),
    stampCount: 0,
    diffused: false,
  };
}

export function createSpatialInfluenceSampleOut(): SpatialInfluenceSampleOut {
  return {
    gx: 16,
    gz: 16,
    security: 0,
    danger: 0,
    prosperity: 0,
    vulnerability: 0,
  };
}

export function createTacticalSectorSummaryOut(): TacticalSectorSummaryOut {
  return {
    hasThreatOrGap: false,
    vulnerableDirection: 'center',
    vulnerableDirectionFa: TACTICAL_DIRECTION_LABELS_FA.center,
    vulnerableGx: 16,
    vulnerableGz: 16,
    vulnerableWorldX: 0,
    vulnerableWorldZ: 0,
    maxVulnerability: 0,
    vulnerableSecurity: 0,
    vulnerableDanger: 0,
    vulnerableProsperity: 0,
    safeDirection: 'center',
    safeDirectionFa: TACTICAL_DIRECTION_LABELS_FA.center,
    safeGx: 16,
    safeGz: 16,
    safeWorldX: 0,
    safeWorldZ: 0,
    maxSafetyScore: 0,
    avgSecurity: 0,
    avgDanger: 0,
    avgProsperity: 0,
    totalPositiveVulnerability: 0,
    northVulnerability: 0,
    southVulnerability: 0,
    eastVulnerability: 0,
    westVulnerability: 0,
    advisoryFa: '',
  };
}

export function createInfluenceTargetPointOut(): InfluenceTargetPointOut {
  return {
    found: false,
    x: 0,
    z: 0,
    gx: 16,
    gz: 16,
    score: 0,
  };
}

// ---------------------------------------------------------------------------
// Coordinate Mapping Helpers (Zero-Allocation)
// ---------------------------------------------------------------------------

export function configureSpatialInfluenceWorldBoundsInPlace(
  buffer: SpatialInfluenceMapBuffer,
  halfWorldExtent: number,
  originX = 0,
  originZ = 0,
): SpatialInfluenceMapBuffer {
  const safeHalf = clampFinite(halfWorldExtent, 20, 50_000, DEFAULT_INFLUENCE_HALF_EXTENT);
  buffer.halfWorldExtent = safeHalf;
  buffer.invWorldSpan = 1 / (safeHalf * 2);
  buffer.originX = clampFinite(originX, -100_000, 100_000, 0);
  buffer.originZ = clampFinite(originZ, -100_000, 100_000, 0);
  return buffer;
}

function worldAxisToGrid(value: number, origin: number, halfExtent: number, invSpan: number): number {
  const safeVal = Number.isFinite(value) ? value : origin;
  const raw = Math.floor((safeVal - origin + halfExtent) * invSpan * INFLUENCE_GRID_SIZE);
  if (raw < 0) return 0;
  if (raw > MAX_IDX) return MAX_IDX;
  return raw;
}

function gridAxisToWorld(idx: number, origin: number, halfExtent: number): number {
  const safeIdx = idx < 0 ? 0 : idx > MAX_IDX ? MAX_IDX : idx;
  const norm = (safeIdx + 0.5) / INFLUENCE_GRID_SIZE;
  return origin - halfExtent + norm * (halfExtent * 2);
}

export function mapWorldXZToInfluenceCellInPlace(
  buffer: SpatialInfluenceMapBuffer,
  x: number,
  z: number,
  out: GridCellOut,
): GridCellOut {
  out.gx = worldAxisToGrid(x, buffer.originX, buffer.halfWorldExtent, buffer.invWorldSpan);
  out.gy = worldAxisToGrid(z, buffer.originZ, buffer.halfWorldExtent, buffer.invWorldSpan);
  return out;
}

/**
 * Resolves a cardinal Persian-friendly direction from a grid coordinate.
 * In Three.js right-handed coordinates: `-z` (`gz < 16`) = North, `+z` (`gz >= 16`) = South,
 * `+x` (`gx >= 16`) = East, `-x` (`gx < 16`) = West.
 */
export function resolveTacticalDirectionFromCell(gx: number, gz: number): TacticalCardinalDirection {
  const safeGx = clampFinite(gx, 0, MAX_IDX, HALF_GRID - 0.5);
  const safeGz = clampFinite(gz, 0, MAX_IDX, HALF_GRID - 0.5);
  const dx = safeGx + 0.5 - HALF_GRID;
  const dz = safeGz + 0.5 - HALF_GRID;
  const absX = Math.abs(dx);
  const absZ = Math.abs(dz);
  if (absX < 1.5 && absZ < 1.5) return 'center';
  if (absX >= absZ) {
    return dx >= 0 ? 'east' : 'west';
  }
  return dz < 0 ? 'north' : 'south';
}

function resolveLayerArray(
  buffer: SpatialInfluenceMapBuffer,
  layer: SpatialInfluenceLayerId,
): Float32Array {
  if (layer === 'security') return buffer.securityLayer;
  if (layer === 'danger') return buffer.dangerLayer;
  return buffer.prosperityLayer;
}

function resolveSourceLayer(source: SpatialInfluenceSource): SpatialInfluenceLayerId | null {
  if (
    source.layer === 'security' ||
    source.layer === 'danger' ||
    source.layer === 'prosperity'
  ) {
    return source.layer;
  }
  if (source.kind && source.kind in SOURCE_KIND_DEFAULT_LAYER) {
    return SOURCE_KIND_DEFAULT_LAYER[source.kind];
  }
  return null;
}

// ---------------------------------------------------------------------------
// Stamping & Diffusion (Strictly Zero-Allocation)
// ---------------------------------------------------------------------------

/**
 * Clears all three Float32Array layers in-place.
 */
export function resetSpatialInfluenceMapInPlace(buffer: SpatialInfluenceMapBuffer): void {
  buffer.securityLayer.fill(0);
  buffer.dangerLayer.fill(0);
  buffer.prosperityLayer.fill(0);
  buffer.stampCount = 0;
  buffer.diffused = false;
}

/**
 * Stamps a scalar influence value into a single cell or bounded circular kernel in-place.
 */
export function stampInfluenceCellInPlace(
  buffer: SpatialInfluenceMapBuffer,
  gx: number,
  gz: number,
  layerId: SpatialInfluenceLayerId,
  strength: number,
  radiusCells = 0,
): void {
  if (!Number.isFinite(strength) || strength <= 0) return;
  const safeStrength = strength > MAX_LAYER_CELL_VALUE ? MAX_LAYER_CELL_VALUE : strength;
  const cx = Math.floor(clampFinite(gx, 0, MAX_IDX, 0));
  const cz = Math.floor(clampFinite(gz, 0, MAX_IDX, 0));
  const layer = resolveLayerArray(buffer, layerId);

  const safeRadius = Math.floor(clampFinite(radiusCells, 0, MAX_STAMP_CELL_RADIUS, 0));
  if (safeRadius === 0) {
    const idx = cz * INFLUENCE_GRID_SIZE + cx;
    const next = layer[idx] + safeStrength;
    layer[idx] = next > MAX_LAYER_CELL_VALUE ? MAX_LAYER_CELL_VALUE : next;
    buffer.stampCount += 1;
    return;
  }

  const rPlus = safeRadius + 0.5;
  const minX = cx - safeRadius < 0 ? 0 : cx - safeRadius;
  const maxX = cx + safeRadius > MAX_IDX ? MAX_IDX : cx + safeRadius;
  const minZ = cz - safeRadius < 0 ? 0 : cz - safeRadius;
  const maxZ = cz + safeRadius > MAX_IDX ? MAX_IDX : cz + safeRadius;

  for (let z = minZ; z <= maxZ; z += 1) {
    const dz = z - cz;
    const rowBase = z * INFLUENCE_GRID_SIZE;
    for (let x = minX; x <= maxX; x += 1) {
      const dx = x - cx;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > rPlus) continue;
      const falloff = 1 - dist / (rPlus + 0.25);
      if (falloff <= 0) continue;
      const idx = rowBase + x;
      const next = layer[idx] + safeStrength * falloff;
      layer[idx] = next > MAX_LAYER_CELL_VALUE ? MAX_LAYER_CELL_VALUE : next;
    }
  }
  buffer.stampCount += 1;
}

/**
 * Resets all 3 layers and stamps all valid influence sources in-place (Zero-Allocation).
 * Supports both planar `(x, z)` city coordinates and spherical `(x, y, z, planetRadius)`
 * Planet3D coordinates aligned with `worldToSpatialGrid`.
 */
export function resetAndStampInfluenceMapInPlace(
  buffer: SpatialInfluenceMapBuffer,
  sources: ReadonlyArray<SpatialInfluenceSource> | null | undefined,
): SpatialInfluenceMapBuffer {
  resetSpatialInfluenceMapInPlace(buffer);
  if (!sources || sources.length === 0) {
    return buffer;
  }

  const cellSizeWorld = (buffer.halfWorldExtent * 2) / INFLUENCE_GRID_SIZE;
  const invCellSize = cellSizeWorld > EPS ? 1 / cellSizeWorld : 0;

  for (let i = 0; i < sources.length; i += 1) {
    const src = sources[i];
    if (!src) continue;
    const layerId = resolveSourceLayer(src);
    if (!layerId) continue;
    const strength = src.strength;
    if (!Number.isFinite(strength) || strength <= 0) continue;

    let gx: number;
    let gz: number;
    if (
      typeof src.y === 'number' &&
      Number.isFinite(src.y) &&
      typeof src.planetRadius === 'number' &&
      Number.isFinite(src.planetRadius) &&
      src.planetRadius > 0
    ) {
      worldToSpatialGrid(src.x, src.y, src.z, src.planetRadius, _sphericalCellScratch);
      gx = _sphericalCellScratch.gx;
      gz = _sphericalCellScratch.gy;
    } else {
      if (!Number.isFinite(src.x) || !Number.isFinite(src.z)) continue;
      gx = worldAxisToGrid(src.x, buffer.originX, buffer.halfWorldExtent, buffer.invWorldSpan);
      gz = worldAxisToGrid(src.z, buffer.originZ, buffer.halfWorldExtent, buffer.invWorldSpan);
    }

    let radiusCells = 0;
    if (typeof src.radius === 'number' && Number.isFinite(src.radius) && src.radius > 0) {
      radiusCells = Math.min(MAX_STAMP_CELL_RADIUS, Math.round(src.radius * invCellSize));
    }

    stampInfluenceCellInPlace(buffer, gx, gz, layerId, strength, radiusCells);
  }

  return buffer;
}

function diffuseSingleLayerInPlace(
  layer: Float32Array,
  scratch: Float32Array,
  spread: number,
  decay: number,
): void {
  const keep = 1 - spread;
  for (let gz = 0; gz < INFLUENCE_GRID_SIZE; gz += 1) {
    const rowBase = gz * INFLUENCE_GRID_SIZE;
    const hasUp = gz > 0;
    const hasDown = gz < MAX_IDX;
    for (let gx = 0; gx < INFLUENCE_GRID_SIZE; gx += 1) {
      const idx = rowBase + gx;
      const centerRaw = layer[idx];
      const center = Number.isFinite(centerRaw) && centerRaw > 0 ? centerRaw : 0;

      let neighborSum = 0;
      let neighborCount = 0;

      if (gx > 0) {
        const v = layer[idx - 1];
        neighborSum += Number.isFinite(v) && v > 0 ? v : 0;
        neighborCount += 1;
      }
      if (gx < MAX_IDX) {
        const v = layer[idx + 1];
        neighborSum += Number.isFinite(v) && v > 0 ? v : 0;
        neighborCount += 1;
      }
      if (hasUp) {
        const v = layer[idx - INFLUENCE_GRID_SIZE];
        neighborSum += Number.isFinite(v) && v > 0 ? v : 0;
        neighborCount += 1;
      }
      if (hasDown) {
        const v = layer[idx + INFLUENCE_GRID_SIZE];
        neighborSum += Number.isFinite(v) && v > 0 ? v : 0;
        neighborCount += 1;
      }

      const neighborAvg = neighborCount > 0 ? neighborSum / neighborCount : center;
      const next = (center * keep + neighborAvg * spread) * decay;
      scratch[idx] = next > MAX_LAYER_CELL_VALUE ? MAX_LAYER_CELL_VALUE : next < 1e-6 ? 0 : next;
    }
  }
  layer.set(scratch);
}

/**
 * Performs a single fast 4-neighbor diffusion + decay pass across all 3 layers in-place
 * using the pre-allocated `buffer.scratchLayer` (Zero-Allocation).
 */
export function diffuseInfluenceMapInPlace(
  buffer: SpatialInfluenceMapBuffer,
  spreadWeight: number = DEFAULT_DIFFUSION_SPREAD,
  decayFactor: number = DEFAULT_DIFFUSION_DECAY,
): SpatialInfluenceMapBuffer {
  const spread = clampFinite(spreadWeight, 0, 0.85, DEFAULT_DIFFUSION_SPREAD);
  const decay = clampFinite(decayFactor, 0.1, 1.0, DEFAULT_DIFFUSION_DECAY);
  const scratch = buffer.scratchLayer;

  diffuseSingleLayerInPlace(buffer.securityLayer, scratch, spread, decay);
  diffuseSingleLayerInPlace(buffer.dangerLayer, scratch, spread, decay);
  diffuseSingleLayerInPlace(buffer.prosperityLayer, scratch, spread, decay);
  buffer.diffused = true;
  return buffer;
}

// ---------------------------------------------------------------------------
// Fast Sampling & Vulnerability Evaluation (Strictly Zero-Allocation)
// ---------------------------------------------------------------------------

/**
 * Computes `vulnerability = danger + prosperity * 0.5 - security` with finite guards.
 */
export function computeVulnerabilityScore(
  security: number,
  danger: number,
  prosperity: number,
): number {
  const s = Number.isFinite(security) ? security : 0;
  const d = Number.isFinite(danger) ? danger : 0;
  const p = Number.isFinite(prosperity) ? prosperity : 0;
  const v = d + p * 0.5 - s;
  return Number.isFinite(v) ? v : 0;
}

export function sampleInfluenceAtCellInto(
  buffer: SpatialInfluenceMapBuffer,
  gx: number,
  gz: number,
  out: SpatialInfluenceSampleOut,
): SpatialInfluenceSampleOut {
  const safeGx = Math.floor(clampFinite(gx, 0, MAX_IDX, 0));
  const safeGz = Math.floor(clampFinite(gz, 0, MAX_IDX, 0));
  const idx = safeGz * INFLUENCE_GRID_SIZE + safeGx;

  const secRaw = buffer.securityLayer[idx];
  const dngRaw = buffer.dangerLayer[idx];
  const prpRaw = buffer.prosperityLayer[idx];
  const security = Number.isFinite(secRaw) ? secRaw : 0;
  const danger = Number.isFinite(dngRaw) ? dngRaw : 0;
  const prosperity = Number.isFinite(prpRaw) ? prpRaw : 0;

  out.gx = safeGx;
  out.gz = safeGz;
  out.security = security;
  out.danger = danger;
  out.prosperity = prosperity;
  out.vulnerability = computeVulnerabilityScore(security, danger, prosperity);
  return out;
}

/**
 * Zero-Allocation read of security, danger, prosperity, and vulnerability at planar `(x, z)`.
 */
export function sampleInfluenceAtWorldInto(
  buffer: SpatialInfluenceMapBuffer,
  x: number,
  z: number,
  out: SpatialInfluenceSampleOut,
): SpatialInfluenceSampleOut {
  const gx = worldAxisToGrid(x, buffer.originX, buffer.halfWorldExtent, buffer.invWorldSpan);
  const gz = worldAxisToGrid(z, buffer.originZ, buffer.halfWorldExtent, buffer.invWorldSpan);
  return sampleInfluenceAtCellInto(buffer, gx, gz, out);
}

/**
 * Zero-Allocation read aligned directly with Planet3D's spherical `worldToSpatialGrid`.
 */
export function sampleInfluenceAtSphericalInto(
  buffer: SpatialInfluenceMapBuffer,
  x: number,
  y: number,
  z: number,
  planetRadius: number,
  out: SpatialInfluenceSampleOut,
): SpatialInfluenceSampleOut {
  worldToSpatialGrid(x, y, z, planetRadius, _sphericalCellScratch);
  return sampleInfluenceAtCellInto(buffer, _sphericalCellScratch.gx, _sphericalCellScratch.gy, out);
}

// ---------------------------------------------------------------------------
// Tactical Sector Summary & Guidance Helpers (Strictly Zero-Allocation)
// ---------------------------------------------------------------------------

/**
 * Scans the entire 32×32 buffer once with ZERO allocations to locate:
 *  - The most vulnerable defense sector (`max(danger + prosperity * 0.5 - security)`)
 *  - The safest retreat cell (`max(security - danger * 1.25)`)
 *  - Cardinal sector vulnerability averages (north/south/east/west)
 *  - Frozen Persian advisory string (zero heap allocation)
 */
export function findTacticalSectorSummaryInto(
  buffer: SpatialInfluenceMapBuffer,
  out: TacticalSectorSummaryOut,
): TacticalSectorSummaryOut {
  const secLayer = buffer.securityLayer;
  const dngLayer = buffer.dangerLayer;
  const prpLayer = buffer.prosperityLayer;

  let sumSec = 0;
  let sumDng = 0;
  let sumPrp = 0;
  let sumPosVuln = 0;

  let northVuln = 0;
  let southVuln = 0;
  let eastVuln = 0;
  let westVuln = 0;

  let bestVuln = Number.NEGATIVE_INFINITY;
  let bestVulnGx = 16;
  let bestVulnGz = 16;
  let bestVulnSec = 0;
  let bestVulnDng = 0;
  let bestVulnPrp = 0;

  let bestSafety = Number.NEGATIVE_INFINITY;
  let bestSafeGx = 16;
  let bestSafeGz = 16;

  let hasAnyActivity = false;

  for (let gz = 0; gz < INFLUENCE_GRID_SIZE; gz += 1) {
    const rowBase = gz * INFLUENCE_GRID_SIZE;
    const isNorth = gz < 16;
    for (let gx = 0; gx < INFLUENCE_GRID_SIZE; gx += 1) {
      const idx = rowBase + gx;
      const sRaw = secLayer[idx];
      const dRaw = dngLayer[idx];
      const pRaw = prpLayer[idx];

      const s = Number.isFinite(sRaw) ? sRaw : 0;
      const d = Number.isFinite(dRaw) ? dRaw : 0;
      const p = Number.isFinite(pRaw) ? pRaw : 0;

      if (s > 0 || d > 0 || p > 0) hasAnyActivity = true;

      sumSec += s;
      sumDng += d;
      sumPrp += p;

      const vuln = d + p * 0.5 - s;
      if (vuln > 0) {
        sumPosVuln += vuln;
        if (isNorth) northVuln += vuln;
        else southVuln += vuln;
        if (gx >= 16) eastVuln += vuln;
        else westVuln += vuln;
      }

      if (vuln > bestVuln) {
        bestVuln = vuln;
        bestVulnGx = gx;
        bestVulnGz = gz;
        bestVulnSec = s;
        bestVulnDng = d;
        bestVulnPrp = p;
      }

      const safety = s - d * 1.25;
      if (safety > bestSafety) {
        bestSafety = safety;
        bestSafeGx = gx;
        bestSafeGz = gz;
      }
    }
  }

  const invCells = 1 / INFLUENCE_CELL_COUNT;
  out.avgSecurity = sumSec * invCells;
  out.avgDanger = sumDng * invCells;
  out.avgProsperity = sumPrp * invCells;
  out.totalPositiveVulnerability = sumPosVuln;

  const invHalf = 1 / (INFLUENCE_CELL_COUNT * 0.5);
  out.northVulnerability = northVuln * invHalf;
  out.southVulnerability = southVuln * invHalf;
  out.eastVulnerability = eastVuln * invHalf;
  out.westVulnerability = westVuln * invHalf;

  if (!hasAnyActivity) {
    out.hasThreatOrGap = false;
    out.vulnerableDirection = 'center';
    out.vulnerableDirectionFa = TACTICAL_DIRECTION_LABELS_FA.center;
    out.vulnerableGx = 16;
    out.vulnerableGz = 16;
    out.vulnerableWorldX = buffer.originX;
    out.vulnerableWorldZ = buffer.originZ;
    out.maxVulnerability = 0;
    out.vulnerableSecurity = 0;
    out.vulnerableDanger = 0;
    out.vulnerableProsperity = 0;

    out.safeDirection = 'center';
    out.safeDirectionFa = TACTICAL_DIRECTION_LABELS_FA.center;
    out.safeGx = 16;
    out.safeGz = 16;
    out.safeWorldX = buffer.originX;
    out.safeWorldZ = buffer.originZ;
    out.maxSafetyScore = 0;
    out.advisoryFa = '';
    return out;
  }

  const vDir = resolveTacticalDirectionFromCell(bestVulnGx, bestVulnGz);
  const sDir = resolveTacticalDirectionFromCell(bestSafeGx, bestSafeGz);
  const safeMaxVuln = Number.isFinite(bestVuln) ? bestVuln : 0;
  const safeMaxSafety = Number.isFinite(bestSafety) ? bestSafety : 0;
  const hasThreatOrGap = safeMaxVuln > DEFAULT_VULNERABILITY_ADVISORY_THRESHOLD;

  out.hasThreatOrGap = hasThreatOrGap;
  out.vulnerableDirection = vDir;
  out.vulnerableDirectionFa = TACTICAL_DIRECTION_LABELS_FA[vDir];
  out.vulnerableGx = bestVulnGx;
  out.vulnerableGz = bestVulnGz;
  out.vulnerableWorldX = gridAxisToWorld(bestVulnGx, buffer.originX, buffer.halfWorldExtent);
  out.vulnerableWorldZ = gridAxisToWorld(bestVulnGz, buffer.originZ, buffer.halfWorldExtent);
  out.maxVulnerability = safeMaxVuln;
  out.vulnerableSecurity = bestVulnSec;
  out.vulnerableDanger = bestVulnDng;
  out.vulnerableProsperity = bestVulnPrp;

  out.safeDirection = sDir;
  out.safeDirectionFa = TACTICAL_DIRECTION_LABELS_FA[sDir];
  out.safeGx = bestSafeGx;
  out.safeGz = bestSafeGz;
  out.safeWorldX = gridAxisToWorld(bestSafeGx, buffer.originX, buffer.halfWorldExtent);
  out.safeWorldZ = gridAxisToWorld(bestSafeGz, buffer.originZ, buffer.halfWorldExtent);
  out.maxSafetyScore = safeMaxSafety;

  if (!hasThreatOrGap) {
    out.advisoryFa = '';
  } else if (bestVulnPrp >= 0.2) {
    out.advisoryFa = PROSPEROUS_GAP_ADVISORY_FA[vDir];
  } else {
    out.advisoryFa = THREAT_PRESSURE_ADVISORY_FA[vDir];
  }

  return out;
}

/**
 * Returns a concise Persian spatial defense insight strictly respecting the Lv.1 Calm Rule.
 * Returns `null` at Lv.1 or when no significant vulnerability hotspot exists.
 */
export function resolveSpatialDefenseInsightFa(
  summary: TacticalSectorSummaryOut | null | undefined,
  mainHouseLevel: number | null | undefined,
): string | null {
  if (!summary || !summary.hasThreatOrGap) return null;
  if (typeof mainHouseLevel !== 'number' || !Number.isFinite(mainHouseLevel)) return null;
  if (Math.floor(mainHouseLevel) < 2) return null;
  if (!Number.isFinite(summary.maxVulnerability) || summary.maxVulnerability <= DEFAULT_VULNERABILITY_ADVISORY_THRESHOLD) {
    return null;
  }
  if (summary.advisoryFa && summary.advisoryFa.length > 0) {
    return summary.advisoryFa;
  }
  const dir = summary.vulnerableDirection;
  return summary.vulnerableProsperity >= 0.2
    ? PROSPEROUS_GAP_ADVISORY_FA[dir]
    : THREAT_PRESSURE_ADVISORY_FA[dir];
}

// ---------------------------------------------------------------------------
// Patrol & Raid Steering Helpers (Strictly Zero-Allocation)
// ---------------------------------------------------------------------------

/**
 * Finds the highest-priority vulnerable cell for patrolling hunters (Zero-Allocation).
 * Mildly favors closer hotspots when `distancePenalty > 0` so hunters cover nearby
 * undefended districts promptly without losing awareness of critical threats.
 */
export function findBestVulnerablePatrolTargetInto(
  buffer: SpatialInfluenceMapBuffer,
  fromX: number,
  fromZ: number,
  out: InfluenceTargetPointOut,
  minVulnerability = 0.08,
  distancePenalty = 0.0000012,
): InfluenceTargetPointOut {
  const secLayer = buffer.securityLayer;
  const dngLayer = buffer.dangerLayer;
  const prpLayer = buffer.prosperityLayer;

  const fx = Number.isFinite(fromX) ? fromX : buffer.originX;
  const fz = Number.isFinite(fromZ) ? fromZ : buffer.originZ;
  const minVuln = clampFinite(minVulnerability, 0.001, 50, 0.08);
  const distK = clampFinite(distancePenalty, 0, 0.01, 0.0000012);

  let bestScore = Number.NEGATIVE_INFINITY;
  let bestVuln = 0;
  let bestGx = 16;
  let bestGz = 16;
  let bestX = buffer.originX;
  let bestZ = buffer.originZ;
  let found = false;

  for (let gz = 0; gz < INFLUENCE_GRID_SIZE; gz += 1) {
    const rowBase = gz * INFLUENCE_GRID_SIZE;
    const wz = gridAxisToWorld(gz, buffer.originZ, buffer.halfWorldExtent);
    const dz = wz - fz;
    const dz2 = dz * dz;
    for (let gx = 0; gx < INFLUENCE_GRID_SIZE; gx += 1) {
      const idx = rowBase + gx;
      const s = Number.isFinite(secLayer[idx]) ? secLayer[idx] : 0;
      const d = Number.isFinite(dngLayer[idx]) ? dngLayer[idx] : 0;
      const p = Number.isFinite(prpLayer[idx]) ? prpLayer[idx] : 0;
      const vuln = d + p * 0.5 - s;
      if (vuln < minVuln) continue;

      const wx = gridAxisToWorld(gx, buffer.originX, buffer.halfWorldExtent);
      const dx = wx - fx;
      const distSq = dx * dx + dz2;
      const score = vuln / (1 + distSq * distK);

      if (score > bestScore) {
        bestScore = score;
        bestVuln = vuln;
        bestGx = gx;
        bestGz = gz;
        bestX = wx;
        bestZ = wz;
        found = true;
      }
    }
  }

  out.found = found;
  out.x = bestX;
  out.z = bestZ;
  out.gx = bestGx;
  out.gz = bestGz;
  out.score = found ? bestVuln : 0;
  return out;
}

/**
 * Samples an 8-point tactical ring around `(x, z)` to bias movement gently toward
 * either vulnerable sectors (`hunter_patrol`) or prosperous low-security lanes
 * away from strong defense towers (`raid_monster`). Strictly Zero-Allocation.
 */
export function computeInfluenceSteerBiasInto(
  buffer: SpatialInfluenceMapBuffer,
  x: number,
  z: number,
  probeRadius: number,
  mode: InfluenceSteeringMode,
  out: InfluenceTargetPointOut,
): InfluenceTargetPointOut {
  const sx = Number.isFinite(x) ? x : buffer.originX;
  const sz = Number.isFinite(z) ? z : buffer.originZ;
  const r = clampFinite(probeRadius, 24, buffer.halfWorldExtent * 0.8, 120);

  let bestScore = 0;
  let bestDirX = 0;
  let bestDirZ = 0;
  let bestGx = worldAxisToGrid(sx, buffer.originX, buffer.halfWorldExtent, buffer.invWorldSpan);
  let bestGz = worldAxisToGrid(sz, buffer.originZ, buffer.halfWorldExtent, buffer.invWorldSpan);
  let found = false;

  const baseIdx = bestGz * INFLUENCE_GRID_SIZE + bestGx;
  const baseSec = Number.isFinite(buffer.securityLayer[baseIdx]) ? buffer.securityLayer[baseIdx] : 0;
  const baseDng = Number.isFinite(buffer.dangerLayer[baseIdx]) ? buffer.dangerLayer[baseIdx] : 0;
  const basePrp = Number.isFinite(buffer.prosperityLayer[baseIdx]) ? buffer.prosperityLayer[baseIdx] : 0;
  const baseScore =
    mode === 'raid_monster'
      ? basePrp * 0.7 - baseSec * 0.9
      : baseDng + basePrp * 0.5 - baseSec;

  for (let i = 0; i < 8; i += 1) {
    const px = sx + RING_COS[i] * r;
    const pz = sz + RING_SIN[i] * r;
    const gx = worldAxisToGrid(px, buffer.originX, buffer.halfWorldExtent, buffer.invWorldSpan);
    const gz = worldAxisToGrid(pz, buffer.originZ, buffer.halfWorldExtent, buffer.invWorldSpan);
    const idx = gz * INFLUENCE_GRID_SIZE + gx;

    const sec = Number.isFinite(buffer.securityLayer[idx]) ? buffer.securityLayer[idx] : 0;
    const dng = Number.isFinite(buffer.dangerLayer[idx]) ? buffer.dangerLayer[idx] : 0;
    const prp = Number.isFinite(buffer.prosperityLayer[idx]) ? buffer.prosperityLayer[idx] : 0;

    const score =
      mode === 'raid_monster'
        ? prp * 0.7 - sec * 0.9
        : dng + prp * 0.5 - sec;
    const gain = score - baseScore;

    if (gain > 0.02 && gain > bestScore) {
      bestScore = gain;
      bestDirX = RING_COS[i];
      bestDirZ = RING_SIN[i];
      bestGx = gx;
      bestGz = gz;
      found = true;
    }
  }

  out.found = found;
  out.x = bestDirX;
  out.z = bestDirZ;
  out.gx = bestGx;
  out.gz = bestGz;
  out.score = found ? bestScore : 0;
  return out;
}
