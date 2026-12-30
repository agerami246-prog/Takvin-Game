import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SAFE_MAP_RADIUS,
  computeCrowdSeparationInPlace,
  computeObstacleAvoidanceSteeringInPlace,
  createCrowdNavUnitStepOut,
  createCrowdPositionOut,
  createCrowdSeparationOut,
  createCrowdSpatialGrid,
  createCrowdSteerOut,
  insertCrowdAgentInPlace,
  resetCrowdSpatialGrid,
  resolveObstaclePenetrationInPlace,
  resolveRaidMonsterNavStep,
  stepTacticalCrowdUnitInPlace,
  type NavObstacleCircle,
} from '../tacticalCrowdNavigationEngine';
import {
  createHunterPatrolPool,
  stepPatrollingHuntersInPlace,
} from '../portalRaidAndHunterPatrolEngine';
import {
  attachAcceleratedRaycastToMesh,
  attachTerrainBvhToMesh,
  buildTerrainBoundsTree,
  disposeTerrainBoundsTree,
  ensureTerrainBvhRaycaster,
  getTerrainBvhStats,
  hasTerrainBoundsTree,
  refitTerrainBoundsTree,
} from '../terrainBvhAccelerator';

describe('tacticalCrowdNavigationEngine', () => {
  it('steers a unit around the dead-center of a circular obstacle and reaches the goal without penetration', () => {
    const obstacle: NavObstacleCircle = { id: 'main_house', x: 0, z: 30, radius: 10 };
    const obstacles: NavObstacleCircle[] = [obstacle];
    const unitRadius = 2;
    const targetX = 0;
    const targetZ = 65;

    let x = 0;
    let z = 0;
    let yaw = 0;
    let minCenterDist = Number.POSITIVE_INFINITY;
    let maxAbsX = 0;
    const out = createCrowdNavUnitStepOut();

    for (let step = 0; step < 240; step += 1) {
      stepTacticalCrowdUnitInPlace(
        {
          x,
          z,
          targetX,
          targetZ,
          yaw,
          speed: 32,
          dtSec: 0.03,
          unitIndex: 0,
          unitRadius,
          separationRadius: 8,
          obstacles,
          mapRadius: 500,
        },
        out,
      );

      expect(Number.isFinite(out.x)).toBe(true);
      expect(Number.isFinite(out.z)).toBe(true);
      expect(Number.isFinite(out.yaw)).toBe(true);

      x = out.x;
      z = out.z;
      yaw = out.yaw;

      const dObs = Math.hypot(x - obstacle.x, z - obstacle.z);
      minCenterDist = Math.min(minCenterDist, dObs);
      maxAbsX = Math.max(maxAbsX, Math.abs(x));

      if (Math.hypot(targetX - x, targetZ - z) < 1.2) {
        break;
      }
    }

    // Must never sink inside obstacle radius + unit radius
    expect(minCenterDist).toBeGreaterThanOrEqual(obstacle.radius + unitRadius - 0.01);
    // Must visibly curve around the obstacle
    expect(maxAbsX).toBeGreaterThan(obstacle.radius * 0.8);
    // Must actually reach the destination behind the obstacle
    expect(Math.hypot(targetX - x, targetZ - z)).toBeLessThan(1.5);
  });

  it('deterministically separates two units occupying the exact same coordinate with zero NaN', () => {
    const grid = createCrowdSpatialGrid(16, 20, 64);
    resetCrowdSpatialGrid(grid);
    insertCrowdAgentInPlace(grid, 0, 12, 12);
    insertCrowdAgentInPlace(grid, 1, 12, 12);

    const sep0 = createCrowdSeparationOut();
    const sep1 = createCrowdSeparationOut();
    computeCrowdSeparationInPlace(grid, 0, 12, 12, 10, sep0);
    computeCrowdSeparationInPlace(grid, 1, 12, 12, 10, sep1);

    expect(sep0.neighborCount).toBe(1);
    expect(sep1.neighborCount).toBe(1);
    expect(Number.isFinite(sep0.sepX)).toBe(true);
    expect(Number.isFinite(sep0.sepZ)).toBe(true);
    expect(Number.isFinite(sep1.sepX)).toBe(true);
    expect(Number.isFinite(sep1.sepZ)).toBe(true);

    // Opposite separation directions with non-trivial magnitude
    expect(Math.hypot(sep0.sepX, sep0.sepZ)).toBeGreaterThan(0.5);
    expect(Math.hypot(sep1.sepX, sep1.sepZ)).toBeGreaterThan(0.5);
    expect(sep0.sepX * sep1.sepX + sep0.sepZ * sep1.sepZ).toBeLessThan(-0.9);

    // Determinism check
    const sep0Again = createCrowdSeparationOut();
    computeCrowdSeparationInPlace(grid, 0, 12, 12, 10, sep0Again);
    expect(sep0Again.sepX).toBe(sep0.sepX);
    expect(sep0Again.sepZ).toBe(sep0.sepZ);
  });

  it('is strictly in-place (zero-allocation scratch reuse) and guards NaN/Infinity & map bounds', () => {
    const grid = createCrowdSpatialGrid(8, 24, 32);
    const out = createCrowdNavUnitStepOut();
    const steerOut = createCrowdSteerOut();
    const posOut = createCrowdPositionOut();

    const obstacles: NavObstacleCircle[] = [
      { id: 'bad_nan', x: Number.NaN, z: 10, radius: 5 },
      { id: 'bad_inf', x: 10, z: Number.POSITIVE_INFINITY, radius: 5 },
      { id: 'bad_neg', x: 0, z: 0, radius: -3 },
      { id: 'real', x: 0, z: 0, radius: 6 },
    ];

    const steerRef = computeObstacleAvoidanceSteeringInPlace(
      Number.NaN,
      Number.NEGATIVE_INFINITY,
      Number.NaN,
      0,
      Number.NaN,
      obstacles,
      steerOut,
    );
    expect(steerRef).toBe(steerOut);
    expect(Number.isFinite(steerOut.steerX)).toBe(true);
    expect(Number.isFinite(steerOut.steerZ)).toBe(true);

    const posRef = resolveObstaclePenetrationInPlace(5000, -5000, 2, obstacles, posOut, 3, 250, 1);
    expect(posRef).toBe(posOut);
    expect(posOut.clampedToMap).toBe(true);
    expect(Math.hypot(posOut.x, posOut.z)).toBeLessThanOrEqual(250 + 1e-4);

    // Repeated in-place step calls return the exact same object reference
    resetCrowdSpatialGrid(grid);
    insertCrowdAgentInPlace(grid, 0, 5, 5);
    insertCrowdAgentInPlace(grid, 1, 5, 5);
    const stepRef = stepTacticalCrowdUnitInPlace(
      {
        x: Number.NaN,
        z: 5,
        targetX: Number.POSITIVE_INFINITY,
        targetZ: 20,
        yaw: Number.NaN,
        speed: Number.POSITIVE_INFINITY,
        dtSec: Number.NaN,
        unitIndex: 0,
        unitRadius: 2,
        separationRadius: 10,
        obstacles,
        grid,
        mapRadius: DEFAULT_SAFE_MAP_RADIUS,
      },
      out,
    );
    expect(stepRef).toBe(out);
    expect(Number.isFinite(out.x)).toBe(true);
    expect(Number.isFinite(out.z)).toBe(true);
    expect(Number.isFinite(out.yaw)).toBe(true);
    expect(Math.hypot(out.x, out.z)).toBeLessThanOrEqual(DEFAULT_SAFE_MAP_RADIUS + 1e-4);
  });

  it('integrates with stepPatrollingHuntersInPlace to avoid buildings and separate overlapping hunters', () => {
    const pool = createHunterPatrolPool(2, 0, 120, 0, -120);
    // Place both hunters at the exact same spot chasing a monster directly behind an obstacle
    pool[0].x = 0;
    pool[0].z = 10;
    pool[0].hpRatio = 1;
    pool[1].x = 0;
    pool[1].z = 10;
    pool[1].hpRatio = 1;

    const obstacles: NavObstacleCircle[] = [{ id: 'guild_wall', x: 0, z: -20, radius: 12 }];
    const monsters = [{ x: 0, z: -60 }];

    for (let i = 0; i < 60; i += 1) {
      stepPatrollingHuntersInPlace(pool, 0.04, i * 0.04, monsters, 210, {
        obstacles,
        unitRadius: 2.2,
        separationRadius: 12,
        mapRadius: 500,
      });

      for (const h of pool) {
        expect(Number.isFinite(h.x)).toBe(true);
        expect(Number.isFinite(h.z)).toBe(true);
        expect(Number.isFinite(h.yaw)).toBe(true);
        expect(Math.hypot(h.x - 0, h.z - -20)).toBeGreaterThanOrEqual(12 + 2.2 - 0.05);
      }
    }

    // Two overlapping hunters must separate during engagement
    const sepDist = Math.hypot(pool[0].x - pool[1].x, pool[0].z - pool[1].z);
    expect(sepDist).toBeGreaterThan(2.5);
    expect(pool[0].btState).toBe('intercept_and_engage');
  });

  it('guides raid monsters around village obstacles without stacking', () => {
    const obstacles: NavObstacleCircle[] = [{ id: 'town_hall', x: 0, z: 40, radius: 16 }];
    const peers = [
      { x: 0, z: 10 },
      { x: 0, z: 10 },
    ];
    const m0 = resolveRaidMonsterNavStep({
      x: 0,
      z: 10,
      targetX: 0,
      targetZ: 90,
      stepSize: 14.5,
      monsterIndex: 0,
      monsterRadius: 5.2,
      peers,
      obstacles,
      mapRadius: 760,
    });
    const m1 = resolveRaidMonsterNavStep({
      x: 0,
      z: 10,
      targetX: 0,
      targetZ: 90,
      stepSize: 14.5,
      monsterIndex: 1,
      monsterRadius: 5.2,
      peers,
      obstacles,
      mapRadius: 760,
    });

    expect(m0.avoided).toBe(true);
    expect(m1.avoided).toBe(true);
    expect(Math.hypot(m0.x, m0.z - 40)).toBeGreaterThanOrEqual(16 + 5.2 - 0.05);
    expect(Math.hypot(m1.x, m1.z - 40)).toBeGreaterThanOrEqual(16 + 5.2 - 0.05);
    expect(Math.hypot(m0.x - m1.x, m0.z - m1.z)).toBeGreaterThan(1);
  });
});

describe('terrainBvhAccelerator (three-mesh-bvh)', () => {
  it('builds MeshBVH, accelerates raycasts with firstHitOnly, refits after sculpting, and disposes cleanly', () => {
    const geo = new THREE.PlaneGeometry(100, 100, 16, 16);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(geo, mat);
    const origRaycast = mesh.raycast;
    mesh.updateMatrixWorld(true);

    const buildRes = attachTerrainBvhToMesh(mesh, geo, { maxLeafTris: 12 });
    expect(buildRes.ok).toBe(true);
    expect(buildRes.reason).toBe('ok');
    expect(hasTerrainBoundsTree(geo)).toBe(true);
    expect(mesh.raycast).not.toBe(origRaycast);

    const raycaster = new THREE.Raycaster();
    expect(ensureTerrainBvhRaycaster(raycaster)).toBe(true);
    expect(raycaster.firstHitOnly).toBe(true);

    // Initial flat hit at center Y = 0
    raycaster.set(new THREE.Vector3(0, 60, 0), new THREE.Vector3(0, -1, 0));
    const hitsBefore = raycaster.intersectObject(mesh);
    expect(hitsBefore.length).toBe(1);
    expect(hitsBefore[0].point.y).toBeCloseTo(0, 4);

    // Simulate terraforming vertex lift right at center vertex (8,8 in 17x17 grid = index 144)
    const pos = geo.attributes.position as THREE.BufferAttribute;
    pos.setY(8 * 17 + 8, 12.5);
    pos.needsUpdate = true;

    const refitRes = refitTerrainBoundsTree(geo);
    expect(refitRes.ok).toBe(true);
    expect(refitRes.mode).toBe('refit');
    expect(refitRes.refitCount).toBe(1);

    raycaster.set(new THREE.Vector3(0, 60, 0), new THREE.Vector3(0, -1, 0));
    const hitsAfter = raycaster.intersectObject(mesh);
    expect(hitsAfter.length).toBe(1);
    expect(hitsAfter[0].point.y).toBeCloseTo(12.5, 3);

    const stats = getTerrainBvhStats(geo);
    expect(stats.hasBvh).toBe(true);
    expect(stats.refitCount).toBe(1);
    expect(stats.rebuildCount).toBe(1);

    // Deterministic disposal restores original Three.js raycast fallback
    disposeTerrainBoundsTree(geo, mesh);
    expect(hasTerrainBoundsTree(geo)).toBe(false);
    expect(mesh.raycast).toBe(origRaycast);
    expect(getTerrainBvhStats(geo).hasBvh).toBe(false);

    // Fallback raycast still works without BVH (standard Three.js ignores firstHitOnly, returning all shared triangles at vertex)
    raycaster.set(new THREE.Vector3(0, 60, 0), new THREE.Vector3(0, -1, 0));
    const fallbackHits = raycaster.intersectObject(mesh);
    expect(fallbackHits.length).toBeGreaterThanOrEqual(1);
    expect(fallbackHits.length).toBeGreaterThan(hitsAfter.length);
    expect(fallbackHits[0].point.y).toBeCloseTo(12.5, 3);

    geo.dispose();
    mat.dispose();
  });

  it('safely handles null, empty, invalid-index, and non-finite geometries without throwing', () => {
    expect(buildTerrainBoundsTree(null).ok).toBe(false);
    expect(buildTerrainBoundsTree(undefined).ok).toBe(false);
    expect(refitTerrainBoundsTree(null)).toEqual({ ok: false, mode: 'skipped', refitCount: 0 });
    expect(ensureTerrainBvhRaycaster(null)).toBe(false);

    // Empty geometry
    const emptyGeo = new THREE.BufferGeometry();
    const mat = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(emptyGeo, mat);
    const origRaycast = mesh.raycast;
    attachAcceleratedRaycastToMesh(mesh);
    const emptyRes = attachTerrainBvhToMesh(mesh, emptyGeo);
    expect(emptyRes.ok).toBe(false);
    expect(emptyRes.reason).toBe('empty_geometry');
    // Fallback restored when build fails
    expect(mesh.raycast).toBe(origRaycast);
    expect(hasTerrainBoundsTree(emptyGeo)).toBe(false);

    // Non-finite positions geometry
    const nanGeo = new THREE.BufferGeometry();
    nanGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([0, 0, 0, Number.NaN, 0, 0, 0, 0, 1]), 3),
    );
    const nanRes = buildTerrainBoundsTree(nanGeo);
    expect(nanRes.ok).toBe(false);
    expect(nanRes.reason).toBe('non_finite_positions');

    // Invalid index range geometry
    const badIdxGeo = new THREE.BufferGeometry();
    badIdxGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]), 3),
    );
    badIdxGeo.setIndex([0, 1, 99]);
    const badIdxRes = buildTerrainBoundsTree(badIdxGeo);
    expect(badIdxRes.ok).toBe(false);
    expect(badIdxRes.reason).toBe('invalid_geometry');

    // Calling dispose multiple times is safe and idempotent
    disposeTerrainBoundsTree(emptyGeo, mesh);
    disposeTerrainBoundsTree(nanGeo);
    disposeTerrainBoundsTree(badIdxGeo);
    disposeTerrainBoundsTree(null);

    emptyGeo.dispose();
    nanGeo.dispose();
    badIdxGeo.dispose();
    mat.dispose();
  });
});
