import * as THREE from 'three';
import type { RaceArchetype } from '../components/RaceAvatar3D';

export interface CollisionCircle {
  id?: string;
  x: number;
  z: number;
  radius: number;
}

export interface SlopedFoundationSample {
  /** Local Y coordinate where the structure ground floor rests */
  floorLocalY: number;
  /** Lowest terrain local Y sampled around the building perimeter */
  minLocalY: number;
  /** Highest terrain local Y sampled around the building perimeter */
  maxLocalY: number;
  /** Total vertical height of the stone foundation plinth needed below floorLocalY */
  foundationHeight: number;
  /** Terrain slope delta in local units */
  slopeDelta: number;
}

/**
 * Samples terrain height at the structure center + 8 perimeter points around `worldFootprintRadius`
 * so buildings sit flush on sloped terrain with a deep stone foundation reaching below the lowest edge.
 */
export function sampleSlopedFoundation(
  getTerrainHeight: ((x: number, z: number) => number) | undefined,
  worldX: number,
  worldZ: number,
  worldFootprintRadius: number,
  referenceWorldY: number,
  localScale = 10,
  minPlinthLocal = 0.24,
): SlopedFoundationSample {
  if (!getTerrainHeight) {
    return {
      floorLocalY: 0,
      minLocalY: 0,
      maxLocalY: 0,
      foundationHeight: minPlinthLocal,
      slopeDelta: 0,
    };
  }

  const centerY = getTerrainHeight(worldX, worldZ);
  let minWorldY = centerY;
  let maxWorldY = centerY;

  if (worldFootprintRadius > 0.01) {
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2;
      const sx = worldX + Math.cos(ang) * worldFootprintRadius;
      const sz = worldZ + Math.sin(ang) * worldFootprintRadius;
      const sy = getTerrainHeight(sx, sz);
      if (sy < minWorldY) minWorldY = sy;
      if (sy > maxWorldY) maxWorldY = sy;
    }
  }

  const centerLocalY = (centerY - referenceWorldY) / localScale;
  const minLocalY = (minWorldY - referenceWorldY) / localScale;
  const maxLocalY = (maxWorldY - referenceWorldY) / localScale;
  const slopeDelta = Math.max(0, maxLocalY - minLocalY);

  // Lock the floor slightly above the midpoint-to-high-side so walls never bury on the uphill side,
  // while the foundation plinth drops all the way beneath minLocalY so downhill corners never float.
  const floorLocalY =
    slopeDelta < 0.04
      ? centerLocalY
      : Math.max(centerLocalY, maxLocalY - Math.min(0.12, slopeDelta * 0.28));

  const bottomLocalY = minLocalY - minPlinthLocal;
  const foundationHeight = Math.max(minPlinthLocal, floorLocalY - bottomLocalY);

  return {
    floorLocalY,
    minLocalY,
    maxLocalY,
    foundationHeight,
    slopeDelta,
  };
}

export interface BuildingTerraceFoundationOptions {
  /** Safe clearance added above highest sampled corner so walls/doors never bury (default: 0.08) */
  floorMargin?: number;
  /** Extra stone plinth depth below lowest sampled corner so downhill edges never float (default: 0.45) */
  plinthDepthMargin?: number;
  /** Number of perimeter sample points around footprintRadius (clamped 4..16, default: 8) */
  sampleCount?: number;
  /** Optional world reference Y to convert output into local units (default: 0) */
  referenceWorldY?: number;
  /** Optional divisor converting world units to local units (default: 1) */
  localScale?: number;
}

export interface BuildingTerraceFoundation {
  /** Elevated floor Y placed safely above the highest sampled perimeter point (+floorMargin) */
  floorY: number;
  /** Lowest sampled ground Y across center + perimeter */
  minY: number;
  /** Highest sampled ground Y across center + perimeter */
  maxY: number;
  /** Total elevation delta (maxY - minY >= 0) */
  slopeDelta: number;
  /** Stone plinth height guaranteed to span (maxY - minY + plinthDepthMargin) */
  plinthHeight: number;
  /** Recommended local center Y offset of a box/cylinder plinth relative to floorY */
  plinthCenterOffsetY: number;
  /** Number of valid finite samples collected */
  sampleCount: number;
}

function safeFiniteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Pure, deterministic terrace foundation solver for sloped terrain.
 * Samples center + 4..16 perimeter points around `footprintRadius`:
 * - Floor sits at `maxY + 0.08` (safe uphill margin so walls/doors/roofs never sink).
 * - Stone plinth extends downward by `maxY - minY + 0.45` so downhill corners stay grounded.
 */
export function computeBuildingTerraceFoundation(
  getGroundY: ((x: number, z: number) => number) | undefined,
  x: number,
  z: number,
  footprintRadius: number,
  options?: BuildingTerraceFoundationOptions,
): BuildingTerraceFoundation {
  const floorMargin = Math.max(0, safeFiniteOr(options?.floorMargin, 0.08));
  const plinthDepthMargin = Math.max(0.1, safeFiniteOr(options?.plinthDepthMargin, 0.45));
  const requestedSamples = Math.round(safeFiniteOr(options?.sampleCount, 8));
  const perimeterSamples = Math.min(16, Math.max(4, requestedSamples));
  const referenceWorldY = safeFiniteOr(options?.referenceWorldY, 0);
  const localScale = Math.max(0.0001, Math.abs(safeFiniteOr(options?.localScale, 1)));

  const safeX = safeFiniteOr(x, 0);
  const safeZ = safeFiniteOr(z, 0);
  const safeRadius = Math.max(0, safeFiniteOr(footprintRadius, 0));

  if (typeof getGroundY !== 'function') {
    const floorY = floorMargin;
    const plinthHeight = plinthDepthMargin;
    return {
      floorY,
      minY: 0,
      maxY: 0,
      slopeDelta: 0,
      plinthHeight,
      plinthCenterOffsetY: -plinthHeight * 0.5 + 0.02,
      sampleCount: 0,
    };
  }

  let hasValid = false;
  let minWorldY = 0;
  let maxWorldY = 0;
  let validCount = 0;

  const recordSample = (sx: number, sz: number) => {
    const raw = getGroundY(sx, sz);
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return;
    if (!hasValid) {
      minWorldY = raw;
      maxWorldY = raw;
      hasValid = true;
    } else {
      if (raw < minWorldY) minWorldY = raw;
      if (raw > maxWorldY) maxWorldY = raw;
    }
    validCount += 1;
  };

  recordSample(safeX, safeZ);

  if (safeRadius > 0.001) {
    for (let i = 0; i < perimeterSamples; i += 1) {
      const ang = (i / perimeterSamples) * Math.PI * 2;
      recordSample(safeX + Math.cos(ang) * safeRadius, safeZ + Math.sin(ang) * safeRadius);
    }
  }

  if (!hasValid) {
    const floorY = floorMargin;
    const plinthHeight = plinthDepthMargin;
    return {
      floorY,
      minY: 0,
      maxY: 0,
      slopeDelta: 0,
      plinthHeight,
      plinthCenterOffsetY: -plinthHeight * 0.5 + 0.02,
      sampleCount: 0,
    };
  }

  const minY = (minWorldY - referenceWorldY) / localScale;
  const maxY = (maxWorldY - referenceWorldY) / localScale;
  const slopeDelta = Math.max(0, maxY - minY);
  const floorY = maxY + floorMargin;
  const plinthHeight = Math.max(plinthDepthMargin, slopeDelta + plinthDepthMargin);

  return {
    floorY,
    minY,
    maxY,
    slopeDelta,
    plinthHeight,
    plinthCenterOffsetY: -plinthHeight * 0.5 + 0.02,
    sampleCount: validCount,
  };
}


/**
 * Computes tangential + radial obstacle-avoidance steering forces for walkers, citizens, workers, and wildlife.
 */
export function computeObstacleAvoidanceSteer(
  x: number,
  z: number,
  headingX: number,
  headingZ: number,
  actorRadius: number,
  obstacles: ReadonlyArray<CollisionCircle>,
  lookahead = 1.15,
  strength = 4.2,
  sideBias = 1,
): { steerX: number; steerZ: number } {
  let steerX = 0;
  let steerZ = 0;

  const hLen = Math.hypot(headingX, headingZ);
  const dirX = hLen > 0.001 ? headingX / hLen : 0;
  const dirZ = hLen > 0.001 ? headingZ / hLen : 1;

  for (let i = 0; i < obstacles.length; i += 1) {
    const obs = obstacles[i];
    const safeR = obs.radius + actorRadius;
    const detectR = safeR + lookahead;

    const dx = x - obs.x;
    const dz = z - obs.z;
    const distSq = dx * dx + dz * dz;
    if (distSq >= detectR * detectR) continue;

    const dist = Math.sqrt(distSq);
    const nx = dist > 0.0001 ? dx / dist : sideBias;
    const nz = dist > 0.0001 ? dz / dist : 0;

    const proximity = Math.max(0, (detectR - dist) / Math.max(0.05, lookahead + obs.radius * 0.25));
    const urgency = proximity * (dist < safeR ? 2.1 : 1.0);

    // Radial push away from obstacle center
    steerX += nx * strength * urgency;
    steerZ += nz * strength * urgency;

    // Tangential detour around the perimeter so actors curve smoothly instead of stalling
    const cross = dirX * nz - dirZ * nx;
    const turnSign = Math.abs(cross) > 0.06 ? (cross >= 0 ? 1 : -1) : sideBias;
    const tanX = -nz * turnSign;
    const tanZ = nx * turnSign;
    steerX += tanX * strength * 1.15 * urgency;
    steerZ += tanZ * strength * 1.15 * urgency;
  }

  return { steerX, steerZ };
}

/**
 * Hard circle-circle collision resolution guaranteeing actors never penetrate buildings, walls, or trees.
 */
export function resolveCircleCollisions(
  x: number,
  z: number,
  actorRadius: number,
  obstacles: ReadonlyArray<CollisionCircle>,
  passes = 2,
): { x: number; z: number; collided: boolean } {
  let px = x;
  let pz = z;
  let collided = false;

  for (let pass = 0; pass < passes; pass += 1) {
    let anyPush = false;
    for (let i = 0; i < obstacles.length; i += 1) {
      const obs = obstacles[i];
      const minDist = obs.radius + actorRadius;
      const dx = px - obs.x;
      const dz = pz - obs.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        collided = true;
        anyPush = true;
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = (minDist - dist) + 0.015;
          px += (dx / dist) * push;
          pz += (dz / dist) * push;
        } else {
          px += minDist + 0.02;
        }
      }
    }
    if (!anyPush) break;
  }

  return { x: px, z: pz, collided };
}

/**
 * Builds polygonal perimeter wall segments with explicit gate openings so units can pass through gates cleanly.
 */
export interface PolygonalWallSegmentSpec {
  id: string;
  x: number;
  z: number;
  length: number;
  thickness: number;
  height: number;
  rotationY: number;
  collisionCircles: CollisionCircle[];
}

export function buildPolygonalWallSegments(
  sides: number,
  radius: number,
  thickness: number,
  height: number,
  gateAngles: ReadonlyArray<number>,
  gateHalfAngle: number,
  idPrefix = 'wall',
): PolygonalWallSegmentSpec[] {
  const segments: PolygonalWallSegmentSpec[] = [];
  const fullChord = 2 * radius * Math.sin(Math.PI / sides);

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const midAngle = (a0 + a1) * 0.5;

    // Check if this wall edge sits inside one of the open gate corridors
    const isGateGap = gateAngles.some((ga) => {
      const diff = Math.atan2(Math.sin(midAngle - ga), Math.cos(midAngle - ga));
      return Math.abs(diff) < gateHalfAngle;
    });
    if (isGateGap) continue;

    const x0 = Math.cos(a0) * radius;
    const z0 = Math.sin(a0) * radius;
    const x1 = Math.cos(a1) * radius;
    const z1 = Math.sin(a1) * radius;

    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const segLen = Math.max(fullChord * 0.98, Math.hypot(dx, dz)) + thickness * 0.25;
    // Rotate box along segment direction (length along local X axis)
    const rotationY = -Math.atan2(dz, dx);

    const subCount = Math.max(2, Math.ceil(segLen / Math.max(0.65, thickness * 1.8)));
    const collisionCircles: CollisionCircle[] = [];
    for (let s = 0; s < subCount; s += 1) {
      const t = subCount === 1 ? 0.5 : (s + 0.5) / subCount;
      collisionCircles.push({
        id: `${idPrefix}_${i}_c${s}`,
        x: x0 + dx * t,
        z: z0 + dz * t,
        radius: thickness * 0.72,
      });
    }

    segments.push({
      id: `${idPrefix}_${i}`,
      x: mx,
      z: mz,
      length: segLen,
      thickness,
      height,
      rotationY,
      collisionCircles,
    });
  }

  return segments;
}

/**
 * Computes player settlement local collision obstacles for a given tier (1 | 2 | 3).
 * Matches the compact central citadel (radius ~1.9–2.5 local) plus the outer ring of
 * cottages, granaries, and lanterns so citizens and workers steer cleanly around them.
 */
export function buildPlayerSettlementLocalObstacles(tier: 1 | 2 | 3): CollisionCircle[] {
  const obstacles: CollisionCircle[] = [];

  // Central citadel keep footprint (grows gently with settlement tier)
  const citadelRadius = tier === 3 ? 2.55 : tier === 2 ? 2.25 : 1.98;
  obstacles.push({ id: 'citadel_keep_core', x: 0, z: 0, radius: citadelRadius });

  // Inner courtyard lantern posts (radius 3.35)
  const innerLanterns: Array<[number, number]> = [
    [-1.12, -3.16],
    [1.12, -3.16],
    [-1.12, 3.16],
    [1.12, 3.16],
    [3.16, -1.12],
    [3.16, 1.12],
    [-3.16, -1.12],
    [-3.16, 1.12],
  ];
  innerLanterns.forEach(([x, z], idx) =>
    obstacles.push({ id: `lantern_in_${idx}`, x, z, radius: 0.2 }),
  );

  // Outer ring rural cottages
  const cottages: Array<[number, number, number, number]> = [
    [6.87, -3.58, 0.56, 1],
    [6.87, 3.58, 0.56, 1],
    [-6.83, 3.66, 0.56, 1],
    [-6.83, -3.66, 0.56, 1],
    [3.86, 6.72, 0.56, 1],
    [-4.04, -6.61, 0.56, 1],
    [3.32, -7.22, 0.58, 2],
    [-3.76, 7.23, 0.58, 2],
  ];
  cottages.forEach(([x, z, r, minTier], idx) => {
    if (tier >= minTier) {
      obstacles.push({ id: `cottage_${idx}`, x, z, radius: r });
    }
  });

  // Outer ring village granaries / warehouses
  const granaries: Array<[number, number, number, number]> = [
    [7.85, 1.35, 0.72, 1],
    [-7.85, -1.35, 0.72, 1],
    [1.55, 7.85, 0.72, 2],
    [-1.55, -7.85, 0.72, 3],
  ];
  granaries.forEach(([x, z, r, minTier], idx) => {
    if (tier >= minTier) {
      obstacles.push({ id: `granary_${idx}`, x, z, radius: r });
    }
  });

  return obstacles;
}

/**
 * Computes native city local collision obstacles (central citadel, outer towers, gate piers, 12-sided wall).
 */
export function buildNativeCityLocalObstacles(): CollisionCircle[] {
  const obstacles: CollisionCircle[] = [];

  // Central citadel core
  obstacles.push({ id: 'nc_citadel', x: 0, z: -0.15, radius: 1.28 });

  // Outer bastion / pavilion buildings (4 diagonal/flanking positions)
  const satellites: Array<[number, number, number]> = [
    [-1.78, 0.72, 0.62],
    [1.78, 0.72, 0.62],
    [-1.55, -1.52, 0.62],
    [1.55, -1.52, 0.62],
    [2.65, 1.95, 0.34], // Flagpole
  ];
  satellites.forEach(([x, z, r], idx) =>
    obstacles.push({ id: `nc_sat_${idx}`, x, z, radius: r }),
  );

  // 12-sided defensive city wall at radius 3.48 with open South gate (PI/2) & North postern (-PI/2)
  const cityWalls = buildPolygonalWallSegments(
    12,
    3.48,
    0.3,
    0.85,
    [Math.PI / 2],
    0.34,
    'nc_wall',
  );
  cityWalls.forEach((seg) => obstacles.push(...seg.collisionCircles));

  // Gatehouse piers
  obstacles.push({ id: 'nc_gate_l', x: -0.88, z: 3.46, radius: 0.36 });
  obstacles.push({ id: 'nc_gate_r', x: 0.88, z: 3.46, radius: 0.36 });

  // 4 corner bastion watchtowers
  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    obstacles.push({
      id: `nc_corner_${i}`,
      x: Math.cos(ang) * 3.48,
      z: Math.sin(ang) * 3.48,
      radius: 0.44,
    });
  }

  return obstacles;
}

/**
 * Shared cached procedural geometries so instanced & repeated city architectural parts stay fast on mobile WebGL.
 */
const geometryCache: {
  gabledRoof?: THREE.BufferGeometry;
  steepGabledRoof?: THREE.BufferGeometry;
  gateArch?: THREE.BufferGeometry;
  grandDome?: THREE.BufferGeometry;
  crystalDome?: THREE.BufferGeometry;
  merlon?: THREE.BufferGeometry;
  flutedPillar?: THREE.BufferGeometry;
} = {};

/**
 * Pitched gabled roof (سقف شیروانی) extruded along Z with overhanging eaves.
 * Unit bounding size: width = 1 (X), height = 0.5 (Y, from 0 to 0.5), depth = 1 (Z, centered at 0).
 */
export function getGabledRoofGeometry(steep = false): THREE.BufferGeometry {
  const key = steep ? 'steepGabledRoof' : 'gabledRoof';
  const existing = geometryCache[key];
  if (existing) return existing;

  const peakH = steep ? 0.68 : 0.48;
  const shape = new THREE.Shape();
  shape.moveTo(-0.56, 0);
  shape.lineTo(0, peakH);
  shape.lineTo(0.56, 0);
  shape.lineTo(0.49, -0.05);
  shape.lineTo(0, peakH - 0.08);
  shape.lineTo(-0.49, -0.05);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.08,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
    steps: 1,
  });
  geo.translate(0, 0, -0.54);
  geo.computeVertexNormals();
  geometryCache[key] = geo;
  return geo;
}

/**
 * Sculpted stone archway portal lintel (`ExtrudeGeometry`) centered on X=0, bottom at Y=0.
 * Width ~ 2.4, height ~ 1.45, depth ~ 0.65.
 */
export function getGateArchGeometry(): THREE.BufferGeometry {
  if (geometryCache.gateArch) return geometryCache.gateArch;

  const outerW = 1.18;
  const outerH = 1.25;
  const archR = 0.68;

  const shape = new THREE.Shape();
  shape.moveTo(-outerW, 0);
  shape.lineTo(-outerW, outerH);
  shape.lineTo(outerW, outerH);
  shape.lineTo(outerW, 0);
  shape.lineTo(archR, 0);
  shape.absarc(0, 0.25, archR, 0, Math.PI, false);
  shape.lineTo(-archR, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.58,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -0.29);
  geo.computeVertexNormals();
  geometryCache.gateArch = geo;
  return geo;
}

/**
 * Sculpted multi-ribbed golden/imperial dome (`LatheGeometry`) with finial collar.
 * Base radius ~ 1.0, height ~ 1.25 (from Y=0 to Y=1.25).
 */
export function getGrandDomeGeometry(crystal = false): THREE.BufferGeometry {
  const key = crystal ? 'crystalDome' : 'grandDome';
  const existing = geometryCache[key];
  if (existing) return existing;

  const pts: THREE.Vector2[] = crystal
    ? [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(1.0, 0.0),
        new THREE.Vector2(1.04, 0.16),
        new THREE.Vector2(0.92, 0.44),
        new THREE.Vector2(0.62, 0.78),
        new THREE.Vector2(0.24, 1.12),
        new THREE.Vector2(0.0, 1.38),
      ]
    : [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(1.0, 0.0),
        new THREE.Vector2(1.08, 0.14),
        new THREE.Vector2(1.06, 0.34),
        new THREE.Vector2(0.92, 0.62),
        new THREE.Vector2(0.64, 0.88),
        new THREE.Vector2(0.28, 1.08),
        new THREE.Vector2(0.1, 1.18),
        new THREE.Vector2(0.0, 1.3),
      ];

  const radialSegs = crystal ? 8 : 18;
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.computeVertexNormals();
  geometryCache[key] = geo;
  return geo;
}

/**
 * Tapered stone merlon (کنگره سنگی دیوار) for InstancedMesh battlements.
 */
export function getMerlonGeometry(): THREE.BufferGeometry {
  if (geometryCache.merlon) return geometryCache.merlon;
  const geo = new THREE.CylinderGeometry(0.48, 0.56, 1.0, 4);
  geo.rotateY(Math.PI / 4);
  geo.computeVertexNormals();
  geometryCache.merlon = geo;
  return geo;
}

/**
 * Fluted architectural column with base plinth and capital for InstancedMesh colonnades.
 */
export function getFlutedPillarGeometry(): THREE.BufferGeometry {
  if (geometryCache.flutedPillar) return geometryCache.flutedPillar;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.62, 0.0),
    new THREE.Vector2(0.62, 0.09),
    new THREE.Vector2(0.46, 0.14),
    new THREE.Vector2(0.4, 0.5),
    new THREE.Vector2(0.36, 0.86),
    new THREE.Vector2(0.56, 0.93),
    new THREE.Vector2(0.58, 1.0),
    new THREE.Vector2(0.0, 1.0),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  geometryCache.flutedPillar = geo;
  return geo;
}

export function isGabledRoofArchetype(archetype: RaceArchetype): boolean {
  return archetype === 'human' || archetype === 'elf' || archetype === 'orc';
}

export function isCrystalDomeArchetype(archetype: RaceArchetype): boolean {
  return archetype === 'angel' || archetype === 'cyborg' || archetype === 'alien';
}
