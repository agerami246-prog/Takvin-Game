import * as THREE from 'three';
import { MEGACITY_MAX_BUILDINGS } from './worldScale10xConfig';
import {
  patchClothAndSssIntoMaterial,
  type ClothSssUniformRefs,
} from './livingWindShader';
import type {
  BuildingVisualTierProfile,
  CityHouseInstance,
  CityWallSegment,
  ScalableCityDistrictLayout,
} from './scalableCityArchitectureEngine';

export { MEGACITY_MAX_BUILDINGS };

// Pre-allocated scratch helpers (zero per-call / per-frame GC allocations)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/** Maximum outer residential ring radius when scaling a city up to MEGACITY_MAX_BUILDINGS (200). */
export const MEGACITY_OUTER_DISTRICT_MAX_RADIUS = 22.5;
/** Threshold above which outer residential rings expand beyond the default inner wall radius. */
export const STANDARD_CITY_BUILDING_CAPACITY = 44;

export type UrbanFootprintType =
  | 'town_hall'
  | 'academy'
  | 'market'
  | 'blacksmith'
  | 'barracks'
  | 'house'
  | 'wall_tower'
  | 'tree'
  | 'farm'
  | 'lantern';

export interface UrbanFootprintSpec {
  readonly radius: number;
  readonly clearanceMargin: number;
}

/**
 * Explicit 2D footprint radius + clearance margin for every urban building & prop class
 * in local settlement units (settlement radius ~ 9.5).
 */
export const URBAN_FOOTPRINT_SPECS: Readonly<Record<UrbanFootprintType, UrbanFootprintSpec>> = {
  town_hall: { radius: 2.25, clearanceMargin: 0.6 },
  academy: { radius: 1.02, clearanceMargin: 0.36 },
  market: { radius: 1.0, clearanceMargin: 0.36 },
  blacksmith: { radius: 0.96, clearanceMargin: 0.36 },
  barracks: { radius: 1.0, clearanceMargin: 0.36 },
  house: { radius: 0.72, clearanceMargin: 0.28 },
  wall_tower: { radius: 0.72, clearanceMargin: 0.32 },
  tree: { radius: 0.48, clearanceMargin: 0.22 },
  farm: { radius: 0.86, clearanceMargin: 0.26 },
  lantern: { radius: 0.18, clearanceMargin: 0.14 },
};

export function normalizeUrbanFootprintType(rawType: string): UrbanFootprintType {
  const key = (rawType || '').toLowerCase().trim();
  if (key.includes('town') || key.includes('citadel') || key.includes('hall')) return 'town_hall';
  if (key.includes('academ') || key.includes('library') || key.includes('observ')) return 'academy';
  if (key.includes('market') || key.includes('bazaar') || key.includes('trade')) return 'market';
  if (key.includes('smith') || key.includes('forge') || key.includes('craft') || key.includes('workshop')) {
    return 'blacksmith';
  }
  if (key.includes('barrack') || key.includes('garrison') || key.includes('fort')) return 'barracks';
  if (key.includes('tower')) return 'wall_tower';
  if (key.includes('tree') || key.includes('grove') || key.includes('pine') || key.includes('oak')) return 'tree';
  if (key.includes('farm') || key.includes('crop') || key.includes('field')) return 'farm';
  if (key.includes('lantern') || key.includes('lamp') || key.includes('post')) return 'lantern';
  return 'house';
}

export function getUrbanFootprintSpec(
  type: UrbanFootprintType | string,
  scale = 1,
): UrbanFootprintSpec {
  const normalized = normalizeUrbanFootprintType(type);
  const base = URBAN_FOOTPRINT_SPECS[normalized];
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return {
    radius: base.radius * safeScale,
    clearanceMargin: base.clearanceMargin,
  };
}

export interface OccupiedFootprint {
  readonly id: string;
  readonly type: UrbanFootprintType;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly clearanceMargin: number;
}

export interface WallSegmentObstacle {
  readonly x1: number;
  readonly z1: number;
  readonly x2: number;
  readonly z2: number;
  readonly halfThickness: number;
}

export interface UrbanLayoutConstraints {
  /** Half-width of each of the 4 main cardinal road corridors (N/S/E/W). */
  readonly roadCorridorHalfWidth: number;
  /** Edge buffer outside the road corridor that buildings must keep clear. */
  readonly roadEdgeBuffer: number;
  /** Central plaza radius around (0, 0) reserved for the Town Hall and open plaza. */
  readonly centralPlazaRadius: number;
  /** Perimeter wall ring radius (0 disables outer ring clamping). */
  readonly perimeterWallRadius: number;
  /** Minimum clearance from the perimeter curtain wall. */
  readonly perimeterWallClearance: number;
  /** Quantized plot cell size used to prevent duplicate houses on the same plot. */
  readonly plotDedupeCellSize: number;
}

export const DEFAULT_URBAN_LAYOUT_CONSTRAINTS: UrbanLayoutConstraints = {
  roadCorridorHalfWidth: 0.85,
  roadEdgeBuffer: 0.14,
  centralPlazaRadius: 2.55,
  perimeterWallRadius: 9.5,
  perimeterWallClearance: 0.55,
  plotDedupeCellSize: 0.85,
};

export interface PlacementCandidate {
  readonly id: string;
  readonly type: UrbanFootprintType;
  readonly x: number;
  readonly z: number;
  readonly radius?: number;
  readonly clearanceMargin?: number;
  readonly allowCentralPlaza?: boolean;
  readonly allowRoadCorridor?: boolean;
  readonly allowRoadside?: boolean;
  readonly ignorePerimeterWall?: boolean;
  readonly enforcePlotDedupe?: boolean;
  readonly lockQuadrant?: boolean;
  readonly maxShiftAttempts?: number;
  readonly shiftStep?: number;
}

export interface PlacementResult {
  readonly accepted: boolean;
  readonly shifted: boolean;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly clearanceMargin: number;
}

// Deterministic spiral search directions (unit vectors) for shifting blocked candidates
const DETERMINISTIC_SHIFT_ANGLES: readonly number[] = [
  0,
  Math.PI * 0.25,
  -Math.PI * 0.25,
  Math.PI * 0.5,
  -Math.PI * 0.5,
  Math.PI * 0.75,
  -Math.PI * 0.75,
  Math.PI,
];

function pointToSegmentDistSq(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): number {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 1e-8) {
    const dx = px - x1;
    const dz = pz - z1;
    return dx * dx + dz * dz;
  }
  let t = ((px - x1) * vx + (pz - z1) * vz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const projX = x1 + t * vx;
  const projZ = z1 + t * vz;
  const dx = px - projX;
  const dz = pz - projZ;
  return dx * dx + dz * dz;
}

function makePlotCellKey(x: number, z: number, cellSize: number): string {
  const safeCell = cellSize > 0.05 ? cellSize : 0.85;
  return `${Math.round(x / safeCell)}:${Math.round(z / safeCell)}`;
}

/**
 * Computes a clean building yaw (`rotation.y`) assuming the front door / portico faces `+Z`.
 * Buildings near one of the 4 cardinal road corridors face directly onto that road;
 * buildings deeper in a quadrant closer to the central plaza face the central plaza.
 */
export function computeRoadOrPlazaFacingYaw(
  x: number,
  z: number,
  centralPlazaRadius = DEFAULT_URBAN_LAYOUT_CONSTRAINTS.centralPlazaRadius,
): number {
  const distFromCenter = Math.hypot(x, z);
  if (distFromCenter < 0.05) {
    // Central Town Hall faces +Z (toward the central plaza & south-central avenue)
    return 0;
  }

  const distNS = Math.abs(x);
  const distEW = Math.abs(z);
  const distPlaza = Math.max(0, distFromCenter - centralPlazaRadius);
  const nearestRoadDist = Math.min(distNS, distEW);

  // Prefer snapping cleanly to the nearest cardinal road when flanking an avenue
  if (nearestRoadDist <= distPlaza + 0.45) {
    if (distNS <= distEW) {
      // Face the N/S corridor (x = 0): +X faces West (-PI/2), -X faces East (+PI/2)
      return x >= 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    }
    // Face the E/W corridor (z = 0): +Z faces North (PI), -Z faces South (0)
    return z >= 0 ? Math.PI : 0;
  }

  // Otherwise face directly toward the central plaza (0, 0)
  return Math.atan2(-x, -z);
}

/**
 * Extracts perimeter curtain wall segment obstacles and minimum inner wall ring radius
 * from a layout's wallSegments array.
 */
export function extractWallGeometryInfo(
  wallSegments: ReadonlyArray<CityWallSegment> | undefined,
  eraTier = 1,
  fallbackRadius = DEFAULT_URBAN_LAYOUT_CONSTRAINTS.perimeterWallRadius,
): {
  perimeterWallRadius: number;
  curtainObstacles: WallSegmentObstacle[];
  towers: CityWallSegment[];
  curtainWalls: CityWallSegment[];
} {
  const curtainWalls: CityWallSegment[] = [];
  const towers: CityWallSegment[] = [];
  const curtainObstacles: WallSegmentObstacle[] = [];

  if (!Array.isArray(wallSegments) || wallSegments.length === 0) {
    return {
      perimeterWallRadius: fallbackRadius,
      curtainObstacles,
      towers,
      curtainWalls,
    };
  }

  const wallThickness = eraTier <= 2 ? 0.24 : 0.44;
  const halfThickness = wallThickness * 0.5;
  let minWallRadius = Number.POSITIVE_INFINITY;

  for (let i = 0; i < wallSegments.length; i += 1) {
    const seg = wallSegments[i];
    const sx = Number.isFinite(seg.x) ? seg.x : 0;
    const sz = Number.isFinite(seg.z) ? seg.z : 0;
    const radial = Math.hypot(sx, sz);

    if (seg.isTower) {
      towers.push(seg);
      if (radial > 1 && radial < minWallRadius) {
        minWallRadius = radial;
      }
      continue;
    }

    curtainWalls.push(seg);
    if (radial > 1 && radial < minWallRadius) {
      minWallRadius = radial;
    }

    const halfLen = (Number.isFinite(seg.length) && seg.length > 0 ? seg.length : 1) * 0.5;
    const rotY = Number.isFinite(seg.rotationY) ? seg.rotationY : 0;
    // Box local +X axis rotated by rotY around Y maps to (cos(rotY), -sin(rotY))
    const dirX = Math.cos(rotY);
    const dirZ = -Math.sin(rotY);
    curtainObstacles.push({
      x1: sx - dirX * halfLen,
      z1: sz - dirZ * halfLen,
      x2: sx + dirX * halfLen,
      z2: sz + dirZ * halfLen,
      halfThickness,
    });
  }

  return {
    perimeterWallRadius: Number.isFinite(minWallRadius) ? minWallRadius : fallbackRadius,
    curtainObstacles,
    towers,
    curtainWalls,
  };
}

/**
 * Deterministic 2D spatial occupancy registry that enforces:
 * - Strict non-overlapping footprints (`dist >= rA + rB + margin`)
 * - 4 main road corridor exclusion (N/S/E/W)
 * - Central plaza protection
 * - Perimeter wall & watchtower clearance
 * - Plot deduplication (prevents duplicate/overlapping houses on the same plot)
 */
export class UrbanSpatialOccupancyRegistry {
  private readonly occupied: OccupiedFootprint[] = [];
  private readonly wallObstacles: WallSegmentObstacle[] = [];
  private readonly occupiedPlotCells = new Set<string>();
  public readonly constraints: UrbanLayoutConstraints;

  constructor(
    constraints?: Partial<UrbanLayoutConstraints>,
    wallObstacles?: ReadonlyArray<WallSegmentObstacle>,
  ) {
    this.constraints = {
      ...DEFAULT_URBAN_LAYOUT_CONSTRAINTS,
      ...constraints,
    };
    if (wallObstacles && wallObstacles.length > 0) {
      for (let i = 0; i < wallObstacles.length; i += 1) {
        this.wallObstacles.push(wallObstacles[i]);
      }
    }
  }

  public addWallObstacles(obstacles: ReadonlyArray<WallSegmentObstacle>): void {
    for (let i = 0; i < obstacles.length; i += 1) {
      this.wallObstacles.push(obstacles[i]);
    }
  }

  public registerOccupied(entry: OccupiedFootprint, recordPlotCell = false): void {
    this.occupied.push(entry);
    if (recordPlotCell) {
      this.occupiedPlotCells.add(
        makePlotCellKey(entry.x, entry.z, this.constraints.plotDedupeCellSize),
      );
    }
  }

  public getOccupied(): ReadonlyArray<OccupiedFootprint> {
    return this.occupied;
  }

  public isPositionClear(
    x: number,
    z: number,
    radius: number,
    clearanceMargin: number,
    options?: {
      allowCentralPlaza?: boolean;
      allowRoadCorridor?: boolean;
      allowRoadside?: boolean;
      ignorePerimeterWall?: boolean;
      enforcePlotDedupe?: boolean;
    },
  ): boolean {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;

    const c = this.constraints;
    const distFromCenter = Math.hypot(x, z);

    // 1. Central plaza exclusion
    if (!options?.allowCentralPlaza) {
      const minCenterDist = c.centralPlazaRadius + radius + clearanceMargin * 0.35;
      if (distFromCenter < minCenterDist) {
        return false;
      }
    }

    // 2. 4 Main Road Corridors exclusion (N/S along x=0, E/W along z=0)
    if (!options?.allowRoadCorridor) {
      const corridorHalf = options?.allowRoadside
        ? c.roadCorridorHalfWidth * 0.85
        : c.roadCorridorHalfWidth + radius + c.roadEdgeBuffer;
      if (Math.abs(x) < corridorHalf || Math.abs(z) < corridorHalf) {
        return false;
      }
    }

    // 3. Perimeter wall boundary & curtain wall segment encroachment check
    if (!options?.ignorePerimeterWall) {
      if (c.perimeterWallRadius > 0) {
        const maxRadial = c.perimeterWallRadius - c.perimeterWallClearance - radius;
        if (maxRadial > 0 && distFromCenter > maxRadial) {
          return false;
        }
      }
      for (let i = 0; i < this.wallObstacles.length; i += 1) {
        const seg = this.wallObstacles[i];
        const minSegDist = radius + seg.halfThickness + c.perimeterWallClearance;
        if (
          pointToSegmentDistSq(x, z, seg.x1, seg.z1, seg.x2, seg.z2) <
          minSegDist * minSegDist
        ) {
          return false;
        }
      }
    }

    // 4. Duplicate plot prevention (for houses)
    if (options?.enforcePlotDedupe) {
      const cellKey = makePlotCellKey(x, z, c.plotDedupeCellSize);
      if (this.occupiedPlotCells.has(cellKey)) {
        return false;
      }
    }

    // 5. Pairwise building/prop overlap check: dist < rA + rB + margin
    for (let i = 0; i < this.occupied.length; i += 1) {
      const other = this.occupied[i];
      const requiredDist = radius + other.radius + Math.max(clearanceMargin, other.clearanceMargin);
      const dx = x - other.x;
      const dz = z - other.z;
      if (dx * dx + dz * dz < requiredDist * requiredDist) {
        return false;
      }
    }

    return true;
  }

  /**
   * Attempts to place a candidate at `(x, z)`. If blocked, deterministically shifts along
   * expanding rings (preserving quadrant if requested) before rejecting.
   */
  public tryPlaceCandidate(candidate: PlacementCandidate): PlacementResult {
    const spec = URBAN_FOOTPRINT_SPECS[candidate.type];
    const radius =
      candidate.radius !== undefined && Number.isFinite(candidate.radius) && candidate.radius > 0
        ? candidate.radius
        : spec.radius;
    const clearanceMargin =
      candidate.clearanceMargin !== undefined &&
      Number.isFinite(candidate.clearanceMargin) &&
      candidate.clearanceMargin >= 0
        ? candidate.clearanceMargin
        : spec.clearanceMargin;

    const checkOptions = {
      allowCentralPlaza: candidate.allowCentralPlaza,
      allowRoadCorridor: candidate.allowRoadCorridor,
      allowRoadside: candidate.allowRoadside,
      ignorePerimeterWall: candidate.ignorePerimeterWall,
      enforcePlotDedupe: candidate.enforcePlotDedupe,
    };

    if (this.isPositionClear(candidate.x, candidate.z, radius, clearanceMargin, checkOptions)) {
      this.registerOccupied(
        {
          id: candidate.id,
          type: candidate.type,
          x: candidate.x,
          z: candidate.z,
          radius,
          clearanceMargin,
        },
        Boolean(candidate.enforcePlotDedupe),
      );
      return {
        accepted: true,
        shifted: false,
        x: candidate.x,
        z: candidate.z,
        radius,
        clearanceMargin,
      };
    }

    const maxRings = candidate.maxShiftAttempts ?? 4;
    if (maxRings <= 0) {
      return {
        accepted: false,
        shifted: false,
        x: candidate.x,
        z: candidate.z,
        radius,
        clearanceMargin,
      };
    }

    const step = candidate.shiftStep ?? Math.max(0.42, (radius + clearanceMargin) * 0.55);
    const origSignX = candidate.x >= 0 ? 1 : -1;
    const origSignZ = candidate.z >= 0 ? 1 : -1;
    const lockQuadrant = candidate.lockQuadrant !== false;

    for (let ring = 1; ring <= maxRings; ring += 1) {
      const offsetDist = ring * step;
      for (let a = 0; a < DETERMINISTIC_SHIFT_ANGLES.length; a += 1) {
        const angle = DETERMINISTIC_SHIFT_ANGLES[a];
        const cx = candidate.x + Math.cos(angle) * offsetDist;
        const cz = candidate.z + Math.sin(angle) * offsetDist;

        if (lockQuadrant) {
          if ((cx >= 0 ? 1 : -1) !== origSignX || (cz >= 0 ? 1 : -1) !== origSignZ) {
            continue;
          }
        }

        if (this.isPositionClear(cx, cz, radius, clearanceMargin, checkOptions)) {
          this.registerOccupied(
            {
              id: candidate.id,
              type: candidate.type,
              x: cx,
              z: cz,
              radius,
              clearanceMargin,
            },
            Boolean(candidate.enforcePlotDedupe),
          );
          return {
            accepted: true,
            shifted: true,
            x: cx,
            z: cz,
            radius,
            clearanceMargin,
          };
        }
      }
    }

    return {
      accepted: false,
      shifted: false,
      x: candidate.x,
      z: candidate.z,
      radius,
      clearanceMargin,
    };
  }

  /**
   * Deterministically places a candidate into expanding concentric outer residential/district
   * rings when inner rings are saturated (supporting up to MEGACITY_MAX_BUILDINGS = 200 buildings),
   * while strictly avoiding all occupied footprints, perimeter walls/towers, central plaza,
   * and the 4 main cardinal road corridors (N/S/E/W).
   */
  public tryPlaceInExpandingOuterRings(
    candidate: PlacementCandidate,
    preferredQuadrantIndex = 0,
  ): PlacementResult {
    const spec = URBAN_FOOTPRINT_SPECS[candidate.type];
    const radius =
      candidate.radius !== undefined && Number.isFinite(candidate.radius) && candidate.radius > 0
        ? candidate.radius
        : spec.radius;
    const clearanceMargin =
      candidate.clearanceMargin !== undefined &&
      Number.isFinite(candidate.clearanceMargin) &&
      candidate.clearanceMargin >= 0
        ? candidate.clearanceMargin
        : spec.clearanceMargin;

    const c = this.constraints;
    const corridorKeepout = c.roadCorridorHalfWidth + radius + c.roadEdgeBuffer + 0.04;
    const minRadial = Math.max(
      c.centralPlazaRadius + radius + clearanceMargin * 0.4,
      Math.hypot(corridorKeepout, corridorKeepout) + 0.1,
      Math.hypot(candidate.x, candidate.z),
    );
    const maxRadial =
      c.perimeterWallRadius > 0
        ? Math.max(minRadial + 1.5, c.perimeterWallRadius - c.perimeterWallClearance - radius)
        : MEGACITY_OUTER_DISTRICT_MAX_RADIUS;

    const ringStep = Math.max(1.28, (radius * 2 + clearanceMargin) * 0.92);
    const baseSignX =
      Math.abs(candidate.x) > 0.05
        ? candidate.x >= 0
          ? 1
          : -1
        : (preferredQuadrantIndex & 1) === 0
          ? 1
          : -1;
    const baseSignZ =
      Math.abs(candidate.z) > 0.05
        ? candidate.z >= 0
          ? 1
          : -1
        : (preferredQuadrantIndex & 2) === 0
          ? 1
          : -1;

    const quadrantSigns: ReadonlyArray< readonly [number, number] > = candidate.lockQuadrant
      ? [[baseSignX, baseSignZ]]
      : [
          [baseSignX, baseSignZ],
          [-baseSignX, baseSignZ],
          [baseSignX, -baseSignZ],
          [-baseSignX, -baseSignZ],
        ];

    const checkOptions = {
      allowCentralPlaza: false,
      allowRoadCorridor: false,
      allowRoadside: candidate.allowRoadside,
      ignorePerimeterWall: candidate.ignorePerimeterWall,
      enforcePlotDedupe: candidate.enforcePlotDedupe,
    };

    for (let ringRadius = minRadial; ringRadius <= maxRadial + 1e-4; ringRadius += ringStep) {
      const sinMin = Math.min(0.92, corridorKeepout / Math.max(ringRadius, 0.1));
      const minAngle = Math.asin(sinMin);
      const maxAngle = Math.PI * 0.5 - minAngle;
      if (maxAngle <= minAngle) {
        continue;
      }

      const arcSpan = (maxAngle - minAngle) * ringRadius;
      const angularSteps = Math.max(3, Math.floor(arcSpan / Math.max(1.1, radius * 2 + clearanceMargin)));

      for (let q = 0; q < quadrantSigns.length; q += 1) {
        const [sx, sz] = quadrantSigns[q];
        for (let s = 0; s <= angularSteps; s += 1) {
          // Alternate from middle of the quadrant outward toward the road-corridor margins
          const t = angularSteps > 0 ? s / angularSteps : 0.5;
          const angle = minAngle + t * (maxAngle - minAngle);
          const cx = sx * Math.cos(angle) * ringRadius;
          const cz = sz * Math.sin(angle) * ringRadius;

          if (this.isPositionClear(cx, cz, radius, clearanceMargin, checkOptions)) {
            this.registerOccupied(
              {
                id: candidate.id,
                type: candidate.type,
                x: cx,
                z: cz,
                radius,
                clearanceMargin,
              },
              Boolean(candidate.enforcePlotDedupe),
            );
            return {
              accepted: true,
              shifted: true,
              x: cx,
              z: cz,
              radius,
              clearanceMargin,
            };
          }
        }
      }
    }

    return {
      accepted: false,
      shifted: false,
      x: candidate.x,
      z: candidate.z,
      radius,
      clearanceMargin,
    };
  }
}

/**
 * Computes an adaptive outer residential perimeter radius that preserves the default
 * inner settlement radius (~9.5) for standard cities (<= 44 buildings) and smoothly
 * expands outer district rings up to `MEGACITY_OUTER_DISTRICT_MAX_RADIUS` (22.5)
 * for megacities scaling up to `MEGACITY_MAX_BUILDINGS` (200).
 */
export function computeAdaptiveDistrictPerimeterRadius(
  buildingCount: number,
  basePerimeterRadius = DEFAULT_URBAN_LAYOUT_CONSTRAINTS.perimeterWallRadius,
): number {
  const safeBase =
    Number.isFinite(basePerimeterRadius) && basePerimeterRadius > 0
      ? basePerimeterRadius
      : DEFAULT_URBAN_LAYOUT_CONSTRAINTS.perimeterWallRadius;
  const safeCount = Number.isFinite(buildingCount)
    ? Math.max(0, Math.min(buildingCount, MEGACITY_MAX_BUILDINGS))
    : 0;

  if (safeCount <= STANDARD_CITY_BUILDING_CAPACITY) {
    return safeBase;
  }

  const ratio =
    (safeCount - STANDARD_CITY_BUILDING_CAPACITY) /
    Math.max(1, MEGACITY_MAX_BUILDINGS - STANDARD_CITY_BUILDING_CAPACITY);
  const targetOuter =
    safeBase + Math.sqrt(Math.max(0, Math.min(1, ratio))) * (MEGACITY_OUTER_DISTRICT_MAX_RADIUS - safeBase);
  return Math.min(MEGACITY_OUTER_DISTRICT_MAX_RADIUS, Math.max(safeBase, targetOuter));
}

/**
 * Deterministically expands a list of city houses up to `targetCount` (capped at
 * `MEGACITY_MAX_BUILDINGS = 200`) by arranging additional cottages/townhouses along
 * concentric outer residential rings outside the 4 cardinal road corridors.
 */
export function expandCityHousesToMegacityCapacity(
  existingHouses: ReadonlyArray<CityHouseInstance>,
  targetCount: number = MEGACITY_MAX_BUILDINGS,
  eraTier = 3,
): CityHouseInstance[] {
  const clampedTarget = Math.max(
    0,
    Math.min(
      Number.isFinite(targetCount) ? Math.floor(targetCount) : MEGACITY_MAX_BUILDINGS,
      MEGACITY_MAX_BUILDINGS,
    ),
  );
  const result: CityHouseInstance[] = existingHouses.slice(0, clampedTarget);
  if (result.length >= clampedTarget) {
    return result;
  }

  const corridorBuffer =
    DEFAULT_URBAN_LAYOUT_CONSTRAINTS.roadCorridorHalfWidth +
    URBAN_FOOTPRINT_SPECS.house.radius +
    DEFAULT_URBAN_LAYOUT_CONSTRAINTS.roadEdgeBuffer +
    0.25;
  const baseOuterRingStart = DEFAULT_URBAN_LAYOUT_CONSTRAINTS.perimeterWallRadius + 1.15;
  const ringStep = 1.48;

  const wallPalette = ['#d9d1c3', '#e2d9c8', '#cfc5b4', '#dfd3be'];
  const roofPalette = ['#9e4f38', '#8c4430', '#a85a3a', '#7a4b3a'];

  for (let idx = result.length; idx < clampedTarget; idx += 1) {
    const overflowIdx = idx - existingHouses.length;
    const ringIndex = Math.floor(overflowIdx / 16);
    const slotInRing = overflowIdx % 16;
    const quadrant = slotInRing % 4;
    const slotInQuadrant = Math.floor(slotInRing / 4);

    const ringRadius = Math.min(
      MEGACITY_OUTER_DISTRICT_MAX_RADIUS - 0.8,
      baseOuterRingStart + ringIndex * ringStep,
    );
    const minAngle = Math.asin(Math.min(0.85, corridorBuffer / ringRadius));
    const maxAngle = Math.PI * 0.5 - minAngle;
    const t = (slotInQuadrant + 0.5 + ((ringIndex % 2) * 0.25 - 0.125)) / 4;
    const clampedT = Math.max(0.08, Math.min(0.92, t));
    const angle = minAngle + clampedT * (maxAngle - minAngle);

    const signX = (quadrant & 1) === 0 ? 1 : -1;
    const signZ = (quadrant & 2) === 0 ? 1 : -1;
    const x = Number((signX * Math.cos(angle) * ringRadius).toFixed(3));
    const z = Number((signZ * Math.sin(angle) * ringRadius).toFixed(3));

    const template = existingHouses.length > 0 ? existingHouses[idx % existingHouses.length] : null;
    const width = template && Number.isFinite(template.width) && template.width > 0 ? template.width : 0.62;
    const depth = template && Number.isFinite(template.depth) && template.depth > 0 ? template.depth : 0.62;
    const height =
      template && Number.isFinite(template.height) && template.height > 0
        ? template.height
        : eraTier >= 3
          ? 0.58
          : 0.48;

    result.push({
      ...(template ?? ({} as CityHouseInstance)),
      x,
      y: template && Number.isFinite(template.y) ? template.y : 0,
      z,
      width,
      height,
      depth,
      rotationY: computeRoadOrPlazaFacingYaw(x, z),
      hasUpperTier: eraTier >= 3 && idx % 3 === 0,
      roofStyle:
        eraTier >= 4 && idx % 7 === 0
          ? 'dome'
          : template?.roofStyle ?? 'thatch',
      wallTintHex: template?.wallTintHex || wallPalette[idx % wallPalette.length],
      roofTintHex: template?.roofTintHex || roofPalette[idx % roofPalette.length],
    });
  }

  return result;
}

export interface CityDistrictPlacementOptions {
  /** Pre-occupied buildings, cottages, farms, lanterns, or trees that instanced houses must avoid. */
  readonly preOccupied?: ReadonlyArray<OccupiedFootprint>;
  /** Urban layout exclusion constraints (road corridors, plaza radius, wall clearance). */
  readonly constraints?: Partial<UrbanLayoutConstraints>;
  /** When true (default), orients every placed house cleanly toward the nearest road or central plaza. */
  readonly orientHousesToRoadOrPlaza?: boolean;
  /** Maximum instanced house count supported for this city (defaults to MEGACITY_MAX_BUILDINGS = 200). */
  readonly maxBuildings?: number;
}

function createBottomAnchoredBoxGeometry(): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  return geo;
}

function createBottomAnchoredPyramidRoofGeometry(): THREE.ConeGeometry {
  const geo = new THREE.ConeGeometry(0.76, 1, 4);
  geo.rotateY(Math.PI / 4);
  geo.translate(0, 0.5, 0);
  return geo;
}

function createBottomAnchoredDomeGeometry(): THREE.SphereGeometry {
  const geo = new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
  return geo;
}

function createBottomAnchoredCylinderGeometry(radialSegments = 8): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(0.5, 0.54, 1, radialSegments);
  geo.translate(0, 0.5, 0);
  return geo;
}

function finalizeInstancedMesh(mesh: THREE.InstancedMesh): void {
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }
  mesh.computeBoundingSphere();
}

/**
 * Batches procedural city houses, roofs, upper setbacks, domes, perimeter walls,
 * and watchtowers into <= 6 THREE.InstancedMesh objects while enforcing strict
 * non-overlapping placement, road-corridor exclusion, wall clearance, plot
 * deduplication, and road/plaza door orientation. Supports up to
 * `MEGACITY_MAX_BUILDINGS` (200) buildings by expanding outer residential/district
 * rings outward cleanly.
 */
export function buildScalableCityDistrictsGroup(
  layout?: ScalableCityDistrictLayout | null,
  options?: CityDistrictPlacementOptions,
): THREE.Group {
  const root = new THREE.Group();
  root.name = 'scalable_city_districts_root';

  if (!layout || !Array.isArray(layout.houses)) {
    return root;
  }

  const maxAllowedBuildings =
    options?.maxBuildings !== undefined &&
    Number.isFinite(options.maxBuildings) &&
    options.maxBuildings > 0
      ? Math.min(Math.floor(options.maxBuildings), MEGACITY_MAX_BUILDINGS)
      : MEGACITY_MAX_BUILDINGS;

  const rawHouses =
    layout.houses.length > maxAllowedBuildings
      ? layout.houses.slice(0, maxAllowedBuildings)
      : layout.houses;
  const isMegacityExpansion = rawHouses.length > STANDARD_CITY_BUILDING_CAPACITY;

  const wallSegments = Array.isArray(layout.wallSegments) ? layout.wallSegments : [];
  const wallInfo = extractWallGeometryInfo(
    wallSegments,
    layout.eraTier,
    options?.constraints?.perimeterWallRadius ?? DEFAULT_URBAN_LAYOUT_CONSTRAINTS.perimeterWallRadius,
  );

  const basePerimeterRadius =
    options?.constraints?.perimeterWallRadius !== undefined
      ? Math.min(options.constraints.perimeterWallRadius, wallInfo.perimeterWallRadius)
      : wallInfo.perimeterWallRadius;

  const effectivePerimeterRadius = computeAdaptiveDistrictPerimeterRadius(
    rawHouses.length,
    basePerimeterRadius,
  );

  // Build deterministic spatial occupancy registry for collision-free house placement
  const registry = new UrbanSpatialOccupancyRegistry(
    {
      ...options?.constraints,
      perimeterWallRadius: effectivePerimeterRadius,
    },
    wallInfo.curtainObstacles,
  );

  // Seed registry with central Town Hall if not already in preOccupied
  let hasTownHall = false;
  if (options?.preOccupied && options.preOccupied.length > 0) {
    for (let i = 0; i < options.preOccupied.length; i += 1) {
      const occ = options.preOccupied[i];
      if (occ.type === 'town_hall') hasTownHall = true;
      registry.registerOccupied(occ, occ.type === 'house');
    }
  }
  if (!hasTownHall) {
    const thSpec = URBAN_FOOTPRINT_SPECS.town_hall;
    registry.registerOccupied({
      id: 'town_hall_core',
      type: 'town_hall',
      x: 0,
      z: 0,
      radius: thSpec.radius,
      clearanceMargin: thSpec.clearanceMargin,
    });
  }

  // Register perimeter watchtowers as spatial obstacles (deduplicating any overlapping towers)
  const placedTowers: CityWallSegment[] = [];
  const towerSpec = URBAN_FOOTPRINT_SPECS.wall_tower;
  for (let i = 0; i < wallInfo.towers.length; i += 1) {
    const t = wallInfo.towers[i];
    const tx = Number.isFinite(t.x) ? t.x : 0;
    const tz = Number.isFinite(t.z) ? t.z : 0;
    const radiusScale = Number.isFinite(t.length) && t.length > 0 ? t.length : 0.8;
    const towerRadius = Math.max(towerSpec.radius * 0.72, radiusScale * 0.56);

    let overlapsExistingTower = false;
    for (let j = 0; j < placedTowers.length; j += 1) {
      const prev = placedTowers[j];
      const dx = tx - (Number.isFinite(prev.x) ? prev.x : 0);
      const dz = tz - (Number.isFinite(prev.z) ? prev.z : 0);
      const minD = towerRadius * 1.4;
      if (dx * dx + dz * dz < minD * minD) {
        overlapsExistingTower = true;
        break;
      }
    }
    if (overlapsExistingTower) continue;

    placedTowers.push(t);
    registry.registerOccupied({
      id: `wall_tower_${i}`,
      type: 'wall_tower',
      x: tx,
      z: tz,
      radius: towerRadius,
      clearanceMargin: towerSpec.clearanceMargin,
    });
  }

  // Filter / deterministically shift instanced district houses against occupancy & road corridors
  const orientToRoadOrPlaza = options?.orientHousesToRoadOrPlaza !== false;
  const placedHouses: CityHouseInstance[] = [];
  const houseSpec = URBAN_FOOTPRINT_SPECS.house;

  for (let i = 0; i < rawHouses.length; i += 1) {
    const h = rawHouses[i];
    const safeW = Number.isFinite(h.width) && h.width > 0 ? h.width : 0.6;
    const safeD = Number.isFinite(h.depth) && h.depth > 0 ? h.depth : 0.6;
    const safeX = Number.isFinite(h.x) ? h.x : 0;
    const safeZ = Number.isFinite(h.z) ? h.z : 0;

    // 2D circumradius of the house footprint (accounting for overhanging roof)
    const footprintRadius = Math.max(
      houseSpec.radius * 0.58,
      Math.hypot(safeW * 0.5, safeD * 0.5) * 1.08,
    );

    const candidateSpec: PlacementCandidate = {
      id: `district_house_${i}`,
      type: 'house',
      x: safeX,
      z: safeZ,
      radius: footprintRadius,
      clearanceMargin: houseSpec.clearanceMargin,
      enforcePlotDedupe: true,
      lockQuadrant: true,
      maxShiftAttempts: isMegacityExpansion ? 6 : 3,
      shiftStep: Math.max(0.45, footprintRadius + houseSpec.clearanceMargin * 0.5),
    };

    let placement = registry.tryPlaceCandidate(candidateSpec);

    if (!placement.accepted && isMegacityExpansion) {
      placement = registry.tryPlaceInExpandingOuterRings(
        {
          ...candidateSpec,
          lockQuadrant: false,
        },
        i % 4,
      );
    }

    if (!placement.accepted) {
      continue;
    }

    const finalRotY = orientToRoadOrPlaza
      ? computeRoadOrPlazaFacingYaw(
          placement.x,
          placement.z,
          registry.constraints.centralPlazaRadius,
        )
      : Number.isFinite(h.rotationY)
        ? h.rotationY
        : 0;

    placedHouses.push({
      ...h,
      x: placement.x,
      z: placement.z,
      rotationY: finalRotY,
    });
  }

  const houseCount = placedHouses.length;

  if (houseCount > 0) {
    // 1. Main house wall bodies
    const wallGeo = createBottomAnchoredBoxGeometry();
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.04,
    });
    const wallsMesh = new THREE.InstancedMesh(wallGeo, wallMat, houseCount);
    wallsMesh.name = 'city_houses_walls_instanced';
    wallsMesh.castShadow = true;
    wallsMesh.receiveShadow = true;

    // 2. Primary roofs atop every house
    const roofGeo = createBottomAnchoredPyramidRoofGeometry();
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.56,
      metalness: 0.12,
    });
    const roofsMesh = new THREE.InstancedMesh(roofGeo, roofMat, houseCount);
    roofsMesh.name = 'city_houses_roofs_instanced';
    roofsMesh.castShadow = true;
    roofsMesh.receiveShadow = true;

    const upperHouses: CityHouseInstance[] = [];
    const domeHouses: CityHouseInstance[] = [];

    for (let i = 0; i < houseCount; i += 1) {
      const h = placedHouses[i];
      const safeW = Number.isFinite(h.width) && h.width > 0 ? h.width : 0.6;
      const safeH = Number.isFinite(h.height) && h.height > 0 ? h.height : 0.5;
      const safeD = Number.isFinite(h.depth) && h.depth > 0 ? h.depth : 0.6;
      const safeX = Number.isFinite(h.x) ? h.x : 0;
      const safeY = Number.isFinite(h.y) ? h.y : 0;
      const safeZ = Number.isFinite(h.z) ? h.z : 0;
      const safeRot = Number.isFinite(h.rotationY) ? h.rotationY : 0;

      // Wall matrix
      _dummy.position.set(safeX, safeY, safeZ);
      _dummy.rotation.set(0, safeRot, 0);
      _dummy.scale.set(safeW, safeH, safeD);
      _dummy.updateMatrix();
      wallsMesh.setMatrixAt(i, _dummy.matrix);

      _color.set(h.wallTintHex || '#d9d1c3');
      wallsMesh.setColorAt(i, _color);

      // Roof matrix atop main body (or upper tier if multi-story)
      const roofBaseY = h.hasUpperTier ? safeY + safeH * 1.18 : safeY + safeH;
      const roofSpanScale = h.hasUpperTier ? 0.88 : 1.08;
      const roofHeight =
        h.roofStyle === 'thatch'
          ? safeH * 0.68
          : h.roofStyle === 'dome'
            ? safeH * 0.24
            : safeH * 0.48;

      _dummy.position.set(safeX, roofBaseY, safeZ);
      _dummy.rotation.set(0, safeRot, 0);
      _dummy.scale.set(safeW * roofSpanScale, roofHeight, safeD * roofSpanScale);
      _dummy.updateMatrix();
      roofsMesh.setMatrixAt(i, _dummy.matrix);

      _color.set(h.roofTintHex || '#9e4f38');
      roofsMesh.setColorAt(i, _color);

      if (h.hasUpperTier) {
        upperHouses.push(h);
      }
      if (h.roofStyle === 'dome') {
        domeHouses.push(h);
      }
    }

    finalizeInstancedMesh(wallsMesh);
    finalizeInstancedMesh(roofsMesh);
    root.add(wallsMesh, roofsMesh);

    // 3. Upper-story setbacks for multi-story townhouses & estates
    if (upperHouses.length > 0) {
      const upperGeo = createBottomAnchoredBoxGeometry();
      const upperMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.78,
        metalness: 0.08,
      });
      const upperMesh = new THREE.InstancedMesh(upperGeo, upperMat, upperHouses.length);
      upperMesh.name = 'city_houses_upper_instanced';
      upperMesh.castShadow = true;
      upperMesh.receiveShadow = true;

      for (let i = 0; i < upperHouses.length; i += 1) {
        const h = upperHouses[i];
        const safeW = Number.isFinite(h.width) && h.width > 0 ? h.width : 0.6;
        const safeH = Number.isFinite(h.height) && h.height > 0 ? h.height : 0.5;
        const safeD = Number.isFinite(h.depth) && h.depth > 0 ? h.depth : 0.6;
        const safeX = Number.isFinite(h.x) ? h.x : 0;
        const safeY = Number.isFinite(h.y) ? h.y : 0;
        const safeZ = Number.isFinite(h.z) ? h.z : 0;
        const safeRot = Number.isFinite(h.rotationY) ? h.rotationY : 0;

        _dummy.position.set(safeX, safeY + safeH * 0.72, safeZ);
        _dummy.rotation.set(0, safeRot, 0);
        _dummy.scale.set(safeW * 0.74, safeH * 0.48, safeD * 0.74);
        _dummy.updateMatrix();
        upperMesh.setMatrixAt(i, _dummy.matrix);

        _color.set(h.wallTintHex || '#e6e0d4').offsetHSL(0, 0, 0.04);
        upperMesh.setColorAt(i, _color);
      }

      finalizeInstancedMesh(upperMesh);
      root.add(upperMesh);
    }

    // 4. Optional domed cupolas for Tier 4-5 grand estates
    if (domeHouses.length > 0) {
      const domeGeo = createBottomAnchoredDomeGeometry();
      const domeMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.36,
        metalness: 0.32,
      });
      const domesMesh = new THREE.InstancedMesh(domeGeo, domeMat, domeHouses.length);
      domesMesh.name = 'city_houses_domes_instanced';
      domesMesh.castShadow = true;

      for (let i = 0; i < domeHouses.length; i += 1) {
        const h = domeHouses[i];
        const safeW = Number.isFinite(h.width) && h.width > 0 ? h.width : 0.6;
        const safeH = Number.isFinite(h.height) && h.height > 0 ? h.height : 0.5;
        const safeD = Number.isFinite(h.depth) && h.depth > 0 ? h.depth : 0.6;
        const safeX = Number.isFinite(h.x) ? h.x : 0;
        const safeY = Number.isFinite(h.y) ? h.y : 0;
        const safeZ = Number.isFinite(h.z) ? h.z : 0;
        const safeRot = Number.isFinite(h.rotationY) ? h.rotationY : 0;
        const domeSpan = Math.min(safeW, safeD) * 0.66;

        _dummy.position.set(safeX, safeY + safeH * 1.24, safeZ);
        _dummy.rotation.set(0, safeRot, 0);
        _dummy.scale.set(domeSpan, safeH * 0.42, domeSpan);
        _dummy.updateMatrix();
        domesMesh.setMatrixAt(i, _dummy.matrix);

        _color.set(h.roofTintHex || '#c99a3b');
        domesMesh.setColorAt(i, _color);
      }

      finalizeInstancedMesh(domesMesh);
      root.add(domesMesh);
    }
  }

  // 5 & 6. Perimeter curtain walls & deduplicated watchtowers
  if (wallInfo.curtainWalls.length > 0 || placedTowers.length > 0) {
    const wallColorHex =
      layout.eraTier <= 2
        ? '#8f7254'
        : layout.eraTier === 3
          ? '#b5ab99'
          : layout.eraTier === 4
            ? '#cec7b8'
            : '#e5dfd0';
    const wallThickness = layout.eraTier <= 2 ? 0.24 : 0.44;

    if (wallInfo.curtainWalls.length > 0) {
      const wallSegGeo = createBottomAnchoredBoxGeometry();
      const wallSegMat = new THREE.MeshStandardMaterial({
        color: wallColorHex,
        roughness: 0.85,
        metalness: 0.06,
      });
      const wallInstanced = new THREE.InstancedMesh(
        wallSegGeo,
        wallSegMat,
        wallInfo.curtainWalls.length,
      );
      wallInstanced.name = 'city_walls_instanced';
      wallInstanced.castShadow = true;
      wallInstanced.receiveShadow = true;

      for (let i = 0; i < wallInfo.curtainWalls.length; i += 1) {
        const w = wallInfo.curtainWalls[i];
        _dummy.position.set(
          Number.isFinite(w.x) ? w.x : 0,
          Number.isFinite(w.y) ? w.y : 0,
          Number.isFinite(w.z) ? w.z : 0,
        );
        _dummy.rotation.set(0, Number.isFinite(w.rotationY) ? w.rotationY : 0, 0);
        _dummy.scale.set(
          Number.isFinite(w.length) && w.length > 0 ? w.length : 1,
          Number.isFinite(w.height) && w.height > 0 ? w.height : 1,
          wallThickness,
        );
        _dummy.updateMatrix();
        wallInstanced.setMatrixAt(i, _dummy.matrix);
      }

      finalizeInstancedMesh(wallInstanced);
      root.add(wallInstanced);
    }

    if (placedTowers.length > 0) {
      const towerGeo = createBottomAnchoredCylinderGeometry(8);
      const towerMat = new THREE.MeshStandardMaterial({
        color: wallColorHex,
        roughness: 0.72,
        metalness: 0.14,
      });
      const towerInstanced = new THREE.InstancedMesh(towerGeo, towerMat, placedTowers.length);
      towerInstanced.name = 'city_towers_instanced';
      towerInstanced.castShadow = true;
      towerInstanced.receiveShadow = true;

      for (let i = 0; i < placedTowers.length; i += 1) {
        const t = placedTowers[i];
        const radiusScale = Number.isFinite(t.length) && t.length > 0 ? t.length : 0.8;
        _dummy.position.set(
          Number.isFinite(t.x) ? t.x : 0,
          Number.isFinite(t.y) ? t.y : 0,
          Number.isFinite(t.z) ? t.z : 0,
        );
        _dummy.rotation.set(0, Number.isFinite(t.rotationY) ? t.rotationY : 0, 0);
        _dummy.scale.set(
          radiusScale,
          Number.isFinite(t.height) && t.height > 0 ? t.height : 1.8,
          radiusScale,
        );
        _dummy.updateMatrix();
        towerInstanced.setMatrixAt(i, _dummy.matrix);
      }

      finalizeInstancedMesh(towerInstanced);
      root.add(towerInstanced);
    }
  }

  return root;
}

/**
 * Builds a multi-part composite THREE.Group for an interactive city building whose
 * silhouette, footprint, story count, and ornamentation evolve unmistakably across
 * Levels 1 to 5. Its front entrance / portico always faces local `+Z`.
 */
export function buildTieredBuilding3DGroup(
  profile: BuildingVisualTierProfile,
): THREE.Group {
  const root = new THREE.Group();
  root.name = 'tiered_building_root';
  root.userData.buildingType = profile.buildingType;
  root.userData.level = profile.level;

  const fp = Number.isFinite(profile.footprintScale) && profile.footprintScale > 0
    ? profile.footprintScale
    : 0.72;
  const hs = Number.isFinite(profile.heightScale) && profile.heightScale > 0
    ? profile.heightScale
    : 0.62;
  const footprintKind = normalizeUrbanFootprintType(profile.buildingType);

  const wallMat = new THREE.MeshStandardMaterial({
    color: profile.wallHex || '#baa282',
    roughness: 0.84,
    metalness: 0.06,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: profile.roofHex || '#8f5a38',
    roughness: 0.54,
    metalness: 0.16,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: profile.accentHex || '#c99742',
    roughness: 0.28,
    metalness: 0.68,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    color: profile.level >= 4 ? '#c9c2b4' : '#7a7267',
    roughness: 0.9,
    metalness: 0.04,
  });

  const baseW = 1.6 * fp;
  const baseD = 1.45 * fp;
  const baseH = 1.15 * hs;

  // 1. Grounded Plinth
  const plinthH = 0.14 * hs;
  const plinthGeo = new THREE.BoxGeometry(baseW * 1.14, plinthH, baseD * 1.14);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.name = 'building_plinth';
  plinth.position.y = plinthH * 0.5;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  root.add(plinth);

  // 2. Main Hall Body
  const mainBodyH = baseH * 0.68;
  const mainBodyGeo = new THREE.BoxGeometry(baseW, mainBodyH, baseD);
  const mainBody = new THREE.Mesh(mainBodyGeo, wallMat);
  mainBody.name = 'building_main_hall';
  mainBody.position.y = plinthH + mainBodyH * 0.5;
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  root.add(mainBody);

  // 3. Entry Doorway & Trim on +Z facade (front orientation anchor)
  const doorH = Math.min(mainBodyH * 0.72, 0.55 * hs);
  const doorGeo = new THREE.BoxGeometry(baseW * 0.26, doorH, 0.12 * fp);
  const door = new THREE.Mesh(doorGeo, accentMat);
  door.name = 'building_entry_portico';
  door.position.set(0, plinthH + doorH * 0.5, baseD * 0.5 + 0.04 * fp);
  root.add(door);

  // District-specific functional silhouette cues (strictly inside footprint)
  if (footprintKind === 'market') {
    const awningMat = new THREE.MeshStandardMaterial({
      color: '#b45309',
      roughness: 0.72,
      metalness: 0.06,
    });
    const awningClothRefs = patchClothAndSssIntoMaterial(awningMat, {
      enabled: true,
      pinAxis: 'z',
      pinStart: -0.13 * fp,
      pinEnd: 0.13 * fp,
      amplitude: 0.045 * fp,
      twoFrequency: false,
      enableSss: true,
      sssColorHex: '#fde68a',
      sssStrength: 0.34,
    });
    const awningGeo = new THREE.BoxGeometry(baseW * 0.78, 0.06 * hs, 0.26 * fp, 4, 1, 2);
    const awning = new THREE.Mesh(awningGeo, awningMat);
    awning.name = 'building_market_awning';
    awning.userData.takvinClothRefs = awningClothRefs;
    awning.position.set(0, plinthH + doorH + 0.06 * hs, baseD * 0.5 + 0.12 * fp);
    awning.rotation.x = 0.24;
    awning.castShadow = true;
    root.add(awning);
  } else if (footprintKind === 'blacksmith') {
    const chimneyMat = new THREE.MeshStandardMaterial({
      color: '#57534e',
      roughness: 0.92,
      metalness: 0.08,
    });
    const chimneyH = baseH * 1.12;
    const chimneyGeo = new THREE.BoxGeometry(0.28 * fp, chimneyH, 0.28 * fp);
    const chimney = new THREE.Mesh(chimneyGeo, chimneyMat);
    chimney.name = 'building_forge_chimney';
    chimney.position.set(-baseW * 0.36, plinthH + chimneyH * 0.5, -baseD * 0.24);
    chimney.castShadow = true;
    root.add(chimney);

    const hearthMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ea580c',
      emissiveIntensity: 0.85,
      roughness: 0.35,
    });
    const hearthGeo = new THREE.BoxGeometry(0.22 * fp, 0.22 * hs, 0.1 * fp);
    const hearth = new THREE.Mesh(hearthGeo, hearthMat);
    hearth.name = 'building_forge_hearth';
    hearth.position.set(-baseW * 0.26, plinthH + 0.16 * hs, baseD * 0.5 + 0.03 * fp);
    root.add(hearth);
  } else if (footprintKind === 'academy') {
    const cupolaMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.34,
      metalness: 0.42,
    });
    const cupolaGeo = new THREE.SphereGeometry(
      Math.min(baseW, baseD) * 0.28,
      14,
      10,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.52,
    );
    const cupola = new THREE.Mesh(cupolaGeo, cupolaMat);
    cupola.name = 'building_academy_cupola';
    cupola.position.y = plinthH + mainBodyH + 0.38 * hs;
    cupola.castShadow = true;
    root.add(cupola);
  }

  let topY = plinthH + mainBodyH;

  // 4. Upper Stories Setback (Lv.2+)
  if (profile.stories >= 2) {
    const upperStories = profile.stories - 1;
    const upperH = baseH * 0.22 * upperStories;
    const upperW = baseW * 0.76;
    const upperD = baseD * 0.76;
    const upperGeo = new THREE.BoxGeometry(upperW, upperH, upperD);
    const upperBody = new THREE.Mesh(upperGeo, wallMat);
    upperBody.name = 'building_upper_tier';
    upperBody.position.y = topY + upperH * 0.5;
    upperBody.castShadow = true;
    upperBody.receiveShadow = true;
    root.add(upperBody);

    // Cornice separator band
    const corniceGeo = new THREE.BoxGeometry(baseW * 1.04, 0.07 * hs, baseD * 1.04);
    const cornice = new THREE.Mesh(corniceGeo, accentMat);
    cornice.name = 'building_cornice';
    cornice.position.y = topY + 0.03 * hs;
    root.add(cornice);

    topY += upperH;
  }

  // 5. Primary Pitched Roof (or Tiered Eaves)
  const roofH = 0.58 * hs;
  const roofGeo = new THREE.ConeGeometry(Math.max(baseW, baseD) * 0.74, roofH, 4);
  roofGeo.rotateY(Math.PI / 4);
  const primaryRoof = new THREE.Mesh(roofGeo, roofMat);
  primaryRoof.name = 'building_primary_roof';
  primaryRoof.position.y = topY + roofH * 0.5;
  primaryRoof.castShadow = true;
  root.add(primaryRoof);

  // 6. Flanking Side Wings (Lv.2+)
  if (profile.hasSideWings) {
    const wingW = baseW * 0.42;
    const wingH = mainBodyH * 0.76;
    const wingD = baseD * 0.78;
    const wingGeo = new THREE.BoxGeometry(wingW, wingH, wingD);
    const wingRoofGeo = new THREE.ConeGeometry(Math.max(wingW, wingD) * 0.74, 0.34 * hs, 4);
    wingRoofGeo.rotateY(Math.PI / 4);

    for (const side of [-1, 1] as const) {
      const wing = new THREE.Mesh(wingGeo, wallMat);
      wing.name = side < 0 ? 'building_wing_left' : 'building_wing_right';
      wing.position.set(side * (baseW * 0.5 + wingW * 0.42), plinthH + wingH * 0.5, 0);
      wing.castShadow = true;
      wing.receiveShadow = true;
      root.add(wing);

      const wingRoof = new THREE.Mesh(wingRoofGeo, roofMat);
      wingRoof.position.set(
        wing.position.x,
        plinthH + wingH + 0.17 * hs,
        0,
      );
      wingRoof.castShadow = true;
      root.add(wingRoof);
    }
  }

  // 7. Four Corner Watchtowers (Lv.3+)
  if (profile.hasCornerTowers) {
    const towerR = 0.2 * fp;
    const towerH = (topY - plinthH) * 1.08;
    const towerGeo = new THREE.CylinderGeometry(towerR * 0.9, towerR, towerH, 8);
    const towerCapGeo = new THREE.ConeGeometry(towerR * 1.25, 0.38 * hs, 8);
    const offsetX = baseW * 0.52;
    const offsetZ = baseD * 0.52;

    const corners: ReadonlyArray<[number, number]> = [
      [-offsetX, -offsetZ],
      [offsetX, -offsetZ],
      [-offsetX, offsetZ],
      [offsetX, offsetZ],
    ];

    for (let idx = 0; idx < corners.length; idx += 1) {
      const [cx, cz] = corners[idx];
      const tower = new THREE.Mesh(towerGeo, wallMat);
      tower.name = `building_corner_tower_${idx}`;
      tower.position.set(cx, plinthH + towerH * 0.5, cz);
      tower.castShadow = true;
      root.add(tower);

      const cap = new THREE.Mesh(towerCapGeo, roofMat);
      cap.position.set(cx, plinthH + towerH + 0.19 * hs, cz);
      cap.castShadow = true;
      root.add(cap);
    }
  }

  // 8. Grand Central Drum & Dome (Lv.4+)
  if (profile.hasGrandDome) {
    const drumR = Math.min(baseW, baseD) * 0.34;
    const drumH = 0.36 * hs;
    const drumGeo = new THREE.CylinderGeometry(drumR, drumR * 1.06, drumH, 14);
    const drum = new THREE.Mesh(drumGeo, wallMat);
    drum.name = 'building_dome_drum';
    drum.position.y = topY + drumH * 0.5;
    drum.castShadow = true;
    root.add(drum);

    const domeGeo = new THREE.SphereGeometry(drumR * 1.05, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const dome = new THREE.Mesh(domeGeo, roofMat);
    dome.name = 'building_grand_dome';
    dome.position.y = topY + drumH;
    dome.castShadow = true;
    root.add(dome);
  }

  // 9. Imperial Gilded Spire & Celestial Crest Aura (Lv.5)
  if (profile.hasGildedSpireAndAura) {
    const spireMat = new THREE.MeshStandardMaterial({
      color: '#f2cd63',
      roughness: 0.22,
      metalness: 0.86,
      emissive: '#805c14',
      emissiveIntensity: 0.25,
    });

    const spirePoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.14 * fp, 0.0),
      new THREE.Vector2(0.09 * fp, 0.25 * hs),
      new THREE.Vector2(0.04 * fp, 0.65 * hs),
      new THREE.Vector2(0.0, 0.95 * hs),
    ];
    const spireGeo = new THREE.LatheGeometry(spirePoints, 10);
    const spireBaseY = topY + (profile.hasGrandDome ? 0.55 * hs : roofH * 0.75);
    const spire = new THREE.Mesh(spireGeo, spireMat);
    spire.name = 'building_gilded_spire';
    spire.position.y = spireBaseY;
    spire.castShadow = true;
    root.add(spire);

    const crestMat = new THREE.MeshStandardMaterial({
      color: profile.accentHex || '#f2cd63',
      roughness: 0.24,
      metalness: 0.75,
      emissive: profile.accentHex || '#f2cd63',
      emissiveIntensity: 0.55,
    });
    const crestGeo = new THREE.TorusGeometry(0.28 * fp, 0.032 * fp, 8, 24);
    const crest = new THREE.Mesh(crestGeo, crestMat);
    crest.name = 'building_celestial_aura_crest';
    crest.position.y = spireBaseY + 0.55 * hs;
    crest.rotation.x = Math.PI * 0.35;
    root.add(crest);
    root.userData.celestialCrest = crest;
  }

  return root;
}

/**
 * Zero-allocation animation update for Lv.5 gilded crest rings (when present).
 */
export function updateScalableCityArchitectureGroup(
  group: THREE.Group | null | undefined,
  elapsedSeconds: number,
): void {
  if (!group || !Number.isFinite(elapsedSeconds)) return;
  let crest = group.userData.celestialCrest as THREE.Object3D | null | undefined;
  if (crest === undefined) {
    crest = group.getObjectByName('building_celestial_aura_crest') ?? null;
    group.userData.celestialCrest = crest;
  }
  if (crest) {
    crest.rotation.z = elapsedSeconds * 0.65;
  }
  let awningRefs = group.userData.marketAwningClothRefs as ClothSssUniformRefs | null | undefined;
  if (awningRefs === undefined) {
    const awningNode = group.getObjectByName('building_market_awning');
    awningRefs = (awningNode?.userData?.takvinClothRefs as ClothSssUniformRefs | undefined) ?? null;
    group.userData.marketAwningClothRefs = awningRefs;
  }
  if (awningRefs) {
    awningRefs.uClothTime.value = elapsedSeconds;
    awningRefs.uClothStrength.value = 1.0;
  }
}

function disposeMaterial(mat: THREE.Material): void {
  const rec = mat as unknown as Record<string, unknown>;
  const textureKeys = [
    'map',
    'normalMap',
    'roughnessMap',
    'metalnessMap',
    'emissiveMap',
    'aoMap',
    'alphaMap',
  ];
  for (const key of textureKeys) {
    const tex = rec[key];
    if (tex && typeof (tex as THREE.Texture).dispose === 'function') {
      (tex as THREE.Texture).dispose();
    }
  }
  if (mat.userData) {
    mat.userData.takvinClothShader = undefined;
    mat.userData.takvinClothRefs = undefined;
  }
  mat.dispose();
}

/**
 * Traverses a scalable city or tiered building group and disposes all geometries,
 * materials, and procedural textures to prevent WebGL memory leaks.
 */
export function disposeScalableCityArchitectureGroup(
  group?: THREE.Group | null,
): void {
  if (!group) return;

  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        for (let i = 0; i < mesh.material.length; i += 1) {
          disposeMaterial(mesh.material[i]);
        }
      } else {
        disposeMaterial(mesh.material);
      }
    }
  });
}
