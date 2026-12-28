/**
 * Pure, deterministic city road, cobblestone alley, and curb layout engine
 * for «تکوین: معمار سیارات».
 *
 * ZERO side effects on import, ZERO DOM/WebGL dependencies.
 * Designed so all slabs and curbs can be rendered via 1–2 InstancedMesh batches
 * with polygonOffset anti-Z-fighting on sloped terrain.
 */

export type SettlementRoadSegmentKind =
  | 'plaza_ring'
  | 'cardinal_avenue'
  | 'ring_alley'
  | 'workshop_alley';

export interface SettlementRoadSegment {
  id: string;
  kind: SettlementRoadSegmentKind;
  x: number;
  z: number;
  length: number;
  width: number;
  rotationY: number;
}

export interface SettlementCurbSegment {
  id: string;
  x: number;
  z: number;
  length: number;
  width: number;
  height: number;
  rotationY: number;
}

export interface SettlementRoadAnchor {
  id: string;
  x: number;
  z: number;
}

export interface SettlementRoadNetworkOptions {
  /** Radius of the central house cobblestone apron (default scales with townHallLevel) */
  plazaRadius?: number;
  /** Built outer profession workplace keys (connects side alleys to built workshops) */
  builtWorkplaceKeys?: ReadonlyArray<string>;
  /** Extra custom anchors (e.g. built player plots) to link with short cobblestone alleys */
  extraAnchors?: ReadonlyArray<SettlementRoadAnchor>;
  /** Maximum length of each slope-following slab piece (default: 1.15) */
  maxSegmentLength?: number;
  /** Surface offset above terrain height (default: 0.06) */
  surfaceOffset?: number;
}

export interface SettlementRoadNetworkLayout {
  townHallLevel: number;
  plazaRadius: number;
  ringRadius: number;
  avenueOuterRadius: number;
  surfaceOffset: number;
  roadSegments: SettlementRoadSegment[];
  curbSegments: SettlementCurbSegment[];
  /** Simplified polylines used by optional instanced road-following walkers */
  totalInstances: number;
}

/** Coordinates matched with Planet3D.tsx VILLAGE_BUILDINGS inner ring */
const INNER_WORKSHOP_ANCHORS: ReadonlyArray<SettlementRoadAnchor & { minLevel: number }> = [
  { id: 'barracks_main', x: 4.85, z: 3.85, minLevel: 2 },
  { id: 'blacksmith_forge', x: -4.75, z: 3.65, minLevel: 2 },
  { id: 'bakery_shop', x: 4.65, z: -3.65, minLevel: 2 },
  { id: 'village_school', x: -1.95, z: -5.65, minLevel: 2 },
  { id: 'village_university', x: -4.85, z: -3.85, minLevel: 3 },
  { id: 'temple_ne', x: 4.25, z: -5.65, minLevel: 3 },
];

/** Coordinates matched with mainHouseProgressionEngine.ts PROFESSION_WORKPLACE_SPECS */
const OUTER_WORKPLACE_ANCHORS: ReadonlyArray<
  SettlementRoadAnchor & { key: string; minLevel: number }
> = [
  { id: 'wp_market', key: 'market', x: 0.0, z: 8.65, minLevel: 2 },
  { id: 'wp_fishing_dock', key: 'fishing_dock', x: 7.45, z: 5.85, minLevel: 2 },
  { id: 'wp_mine_shaft', key: 'mine_shaft', x: -7.95, z: -4.65, minLevel: 2 },
  { id: 'wp_craftsman_workshop', key: 'craftsman_workshop', x: -7.65, z: 5.35, minLevel: 3 },
  { id: 'wp_hunter_guild', key: 'hunter_guild', x: 1.65, z: -8.95, minLevel: 4 },
  { id: 'wp_healing_house', key: 'healing_house', x: 8.65, z: -2.35, minLevel: 4 },
  { id: 'wp_arts_pavilion', key: 'arts_pavilion', x: -3.85, z: -8.75, minLevel: 5 },
];

function safeNum(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function appendLineSegments(
  out: SettlementRoadSegment[],
  curbsOut: SettlementCurbSegment[] | null,
  idPrefix: string,
  kind: SettlementRoadSegmentKind,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  width: number,
  maxSegmentLength: number,
  curbOffset = 0,
): void {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  if (!Number.isFinite(dist) || dist < 0.2) return;

  const steps = Math.max(1, Math.ceil(dist / Math.max(0.45, maxSegmentLength)));
  const segLen = dist / steps;
  // Local box extends along +X when rotationY = 0; yaw rotates +X to (cos, -sin) in Three.js Y-up
  const rotationY = -Math.atan2(dz, dx);
  const nx = -dz / dist;
  const nz = dx / dist;

  for (let i = 0; i < steps; i += 1) {
    const t = (i + 0.5) / steps;
    const cx = x0 + dx * t;
    const cz = z0 + dz * t;
    out.push({
      id: `${idPrefix}_${i}`,
      kind,
      x: cx,
      z: cz,
      length: segLen + 0.14,
      width,
      rotationY,
    });

    if (curbsOut && curbOffset > 0) {
      for (let side = -1; side <= 1; side += 2) {
        const offsetDist = width * 0.5 + curbOffset;
        curbsOut.push({
          id: `${idPrefix}_curb_${i}_${side > 0 ? 'r' : 'l'}`,
          x: cx + nx * offsetDist * side,
          z: cz + nz * offsetDist * side,
          length: segLen + 0.08,
          width: 0.16,
          height: 0.1,
          rotationY,
        });
      }
    }
  }
}

function appendRingSegments(
  out: SettlementRoadSegment[],
  curbsOut: SettlementCurbSegment[] | null,
  idPrefix: string,
  kind: SettlementRoadSegmentKind,
  radius: number,
  width: number,
  segmentCount: number,
  withCurbs: boolean,
): void {
  const safeR = Math.max(0.5, safeNum(radius, 5.8));
  const safeCount = Math.max(8, Math.floor(safeNum(segmentCount, 24)));
  const stepAngle = (Math.PI * 2) / safeCount;
  const chordLen = 2 * safeR * Math.sin(stepAngle * 0.5);

  for (let i = 0; i < safeCount; i += 1) {
    const midAngle = (i + 0.5) * stepAngle;
    const cx = Math.cos(midAngle) * safeR;
    const cz = Math.sin(midAngle) * safeR;
    // Tangent vector at midAngle is (-sin(a), cos(a)) -> yaw = -atan2(cos(a), -sin(a))
    const tx = -Math.sin(midAngle);
    const tz = Math.cos(midAngle);
    const rotationY = -Math.atan2(tz, tx);

    out.push({
      id: `${idPrefix}_${i}`,
      kind,
      x: cx,
      z: cz,
      length: chordLen + 0.18,
      width,
      rotationY,
    });

    if (curbsOut && withCurbs) {
      const innerR = Math.max(0.3, safeR - width * 0.5 - 0.07);
      const outerR = safeR + width * 0.5 + 0.07;
      const innerLen = 2 * innerR * Math.sin(stepAngle * 0.5) + 0.08;
      const outerLen = 2 * outerR * Math.sin(stepAngle * 0.5) + 0.08;
      curbsOut.push({
        id: `${idPrefix}_curb_in_${i}`,
        x: Math.cos(midAngle) * innerR,
        z: Math.sin(midAngle) * innerR,
        length: innerLen,
        width: 0.14,
        height: 0.095,
        rotationY,
      });
      curbsOut.push({
        id: `${idPrefix}_curb_out_${i}`,
        x: Math.cos(midAngle) * outerR,
        z: Math.sin(midAngle) * outerR,
        length: outerLen,
        width: 0.15,
        height: 0.1,
        rotationY,
      });
    }
  }
}

/**
 * Generates a complete, slope-subdivided road & cobblestone alley network.
 * - Lv.1: Small dirt/cobblestone apron loop around the central house only.
 * - Lv.2+: 4 cardinal radial avenues + peripheral cobblestone ring alley with low stone curbs
 *          + side alleys linking built inner & outer workshops.
 */
export function computeSettlementRoadNetworkLayout(
  townHallLevel: number,
  options?: SettlementRoadNetworkOptions,
): SettlementRoadNetworkLayout {
  const safeLevel = Math.min(5, Math.max(1, Math.floor(safeNum(townHallLevel, 1))));
  const defaultPlazaR = safeLevel === 1 ? 2.15 : Math.min(3.05, 2.25 + (safeLevel - 1) * 0.16);
  const plazaRadius = Math.max(1.2, safeNum(options?.plazaRadius, defaultPlazaR));
  const maxSegmentLength = Math.max(0.6, safeNum(options?.maxSegmentLength, 1.15));
  const surfaceOffset = Math.max(0.02, safeNum(options?.surfaceOffset, 0.06));
  const ringRadius = safeLevel === 1 ? 0 : 6.15;
  const avenueOuterRadius =
    safeLevel === 1 ? plazaRadius : safeLevel <= 3 ? 9.65 : 11.45;

  const roadSegments: SettlementRoadSegment[] = [];
  const curbSegments: SettlementCurbSegment[] = [];

  // Lv.1: compact dirt-cobblestone collar around the central house only
  if (safeLevel === 1) {
    appendRingSegments(
      roadSegments,
      null,
      'plaza_collar',
      'plaza_ring',
      plazaRadius * 0.92,
      0.72,
      14,
      false,
    );
    return {
      townHallLevel: safeLevel,
      plazaRadius,
      ringRadius,
      avenueOuterRadius,
      surfaceOffset,
      roadSegments,
      curbSegments,
      totalInstances: roadSegments.length,
    };
  }

  // Lv.2+: cobblestone central plaza ring curb
  appendRingSegments(
    roadSegments,
    curbSegments,
    'central_plaza_ring',
    'plaza_ring',
    plazaRadius * 0.96,
    0.85,
    18,
    false,
  );

  // 4 cardinal radial avenues (+X, -X, +Z, -Z) with low stone curbs
  const cardinalDirs: ReadonlyArray<{ id: string; dx: number; dz: number }> = [
    { id: 'east', dx: 1, dz: 0 },
    { id: 'west', dx: -1, dz: 0 },
    { id: 'south', dx: 0, dz: 1 },
    { id: 'north', dx: 0, dz: -1 },
  ];
  const avenueWidth = safeLevel >= 4 ? 1.16 : 1.02;
  for (let i = 0; i < cardinalDirs.length; i += 1) {
    const dir = cardinalDirs[i];
    const startR = Math.max(1.2, plazaRadius * 0.88);
    appendLineSegments(
      roadSegments,
      curbSegments,
      `avenue_${dir.id}`,
      'cardinal_avenue',
      dir.dx * startR,
      dir.dz * startR,
      dir.dx * avenueOuterRadius,
      dir.dz * avenueOuterRadius,
      avenueWidth,
      maxSegmentLength,
      0.06,
    );
  }

  // Peripheral cobblestone alley ring with low stone curbs
  appendRingSegments(
    roadSegments,
    curbSegments,
    'outer_ring_alley',
    'ring_alley',
    ringRadius,
    0.94,
    30,
    true,
  );

  // Side alleys connecting inner ring workshops to the ring alley
  const connectedIds = new Set<string>();
  const addConnectorFromRing = (id: string, tx: number, tz: number, width: number) => {
    const dist = Math.hypot(tx, tz);
    if (!Number.isFinite(dist) || dist < 1.5 || connectedIds.has(id)) return;
    connectedIds.add(id);
    // Connect radially from the ring alley outward/inward to the building entrance edge
    const startR = ringRadius;
    const stopDist = dist > ringRadius ? Math.max(ringRadius + 0.35, dist - 0.85) : Math.min(ringRadius - 0.35, dist + 0.72);
    if (Math.abs(stopDist - startR) < 0.25) return;
    const ux = tx / dist;
    const uz = tz / dist;
    appendLineSegments(
      roadSegments,
      curbSegments,
      `alley_${id}`,
      'workshop_alley',
      ux * startR,
      uz * startR,
      ux * stopDist,
      uz * stopDist,
      width,
      maxSegmentLength,
      0.05,
    );
  };

  for (let i = 0; i < INNER_WORKSHOP_ANCHORS.length; i += 1) {
    const anchor = INNER_WORKSHOP_ANCHORS[i];
    if (safeLevel >= anchor.minLevel) {
      addConnectorFromRing(anchor.id, anchor.x, anchor.z, 0.76);
    }
  }

  const builtSet = options?.builtWorkplaceKeys
    ? new Set(options.builtWorkplaceKeys)
    : null;

  for (let i = 0; i < OUTER_WORKPLACE_ANCHORS.length; i += 1) {
    const wp = OUTER_WORKPLACE_ANCHORS[i];
    const shouldConnect = builtSet
      ? builtSet.has(wp.key)
      : safeLevel >= wp.minLevel;
    if (shouldConnect) {
      addConnectorFromRing(wp.id, wp.x, wp.z, 0.82);
    }
  }

  if (Array.isArray(options?.extraAnchors)) {
    const cap = Math.min(options.extraAnchors.length, 16);
    for (let i = 0; i < cap; i += 1) {
      const a = options.extraAnchors[i];
      if (!a || !Number.isFinite(a.x) || !Number.isFinite(a.z)) continue;
      const dist = Math.hypot(a.x, a.z);
      if (dist > plazaRadius + 1.0 && dist < 13.5) {
        addConnectorFromRing(`extra_${a.id}`, a.x, a.z, 0.7);
      }
    }
  }

  return {
    townHallLevel: safeLevel,
    plazaRadius,
    ringRadius,
    avenueOuterRadius,
    surfaceOffset,
    roadSegments,
    curbSegments,
    totalInstances: roadSegments.length + curbSegments.length,
  };
}

/**
 * Evaluates a road/curb slab's local Y coordinate strictly above terrain slope (`+0.06` default)
 * with finite guards so roads never sink beneath hills or emit NaN transforms.
 */
export function sampleRoadTileSurfaceY(
  getGroundY: ((x: number, z: number) => number) | undefined,
  worldOriginX: number,
  worldOriginZ: number,
  worldGroundY: number,
  worldScale: number,
  lx: number,
  lz: number,
  surfaceOffset = 0.06,
): number {
  const safeOffset = Math.max(0.01, safeNum(surfaceOffset, 0.06));
  if (typeof getGroundY !== 'function') return safeOffset;
  const safeScale = Math.max(0.0001, Math.abs(safeNum(worldScale, 1)));
  const safeRefY = safeNum(worldGroundY, 0);
  const wx = safeNum(worldOriginX, 0) + safeNum(lx, 0) * safeScale;
  const wz = safeNum(worldOriginZ, 0) + safeNum(lz, 0) * safeScale;
  const rawY = getGroundY(wx, wz);
  if (typeof rawY !== 'number' || !Number.isFinite(rawY)) return safeOffset;
  const localY = (rawY - safeRefY) / safeScale;
  return localY + safeOffset;
}
