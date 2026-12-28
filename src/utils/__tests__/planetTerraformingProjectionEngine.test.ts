import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  applyPlanetSurfaceSculptAtUv,
  applyTerraformingMetricsToBiomeState,
  applyTerraformingToOrbitalSphereGeometryInPlace,
  applyTerraformingToVastTerrainGeometryInPlace,
  areLiveTerraformingClimateMetricsEqual,
  arenaUvToWorldXZInPlace,
  captureGeometryBaselineSnapshot,
  clampPlanetBrushRadius,
  computeArenaEdgeFadeMask,
  computeBrushWorldRadius,
  computeBuildingFoundationElevation,
  computeCitySafeZoneMask,
  computeLiveTerraformingClimateMetrics,
  createPlanetSurfaceTerraformingArenaConfig,
  createPlanetTerraformingRuntime,
  DEFAULT_ORBITAL_SPHERE_HEIGHT_SCALE,
  DEFAULT_PLANET_TERRAFORMING_BRUSH_RADIUS,
  DEFAULT_VAST_TERRAIN_HEIGHT_SCALE,
  disposePlanetTerraformingRuntime,
  gridCoordsToUvInPlace,
  gridUvToSphericalNormalInPlace,
  gridUvToWorldXZInPlace,
  MAX_PLANET_TERRAFORMING_BRUSH_RADIUS,
  MIN_PLANET_TERRAFORMING_BRUSH_RADIUS,
  PLANET_SURFACE_TERRAFORMING_HEIGHT_SCALE,
  PLANET_TERRAFORMING_BASELINE_HEIGHT,
  PLANET_TERRAFORMING_BRUSH_PRESETS,
  resolveBrushSizePresetId,
  samplePlanetTerrainHeightOffset,
  sampleTerraformingFieldAtUvInPlace,
  serializePlanetTerraformingRuntime,
  setPlanetTerraformingDayNightStageInPlace,
  setPlanetTerraformingSnowyNightInPlace,
  sphericalNormalToGridUvInPlace,
  stepPlanetBrushRadius,
  stepPlanetTerraformingRuntimeInPlace,
  syncPlanetTerraformingRuntimeFromSave,
  syncVisualGridToVastTerrainInPlace,
  uvToGridCoordsInPlace,
  uvToSimWorldXZInPlace,
  worldXZToArenaUvInPlace,
  worldXZToGridUvInPlace,
  type TerraformingFieldSample,
} from '../planetTerraformingProjectionEngine';
import { mergeTerraformingIntoGameSave } from '../terraformingGameBridgeEngine';
import type { GameSave } from '../../types/game';

describe('planetTerraformingProjectionEngine — Phase 50B Direct Planet3D Integration', () => {
  it('round-trips spherical unit normals <-> [0,1] UV deterministically and guards poles/NaN', () => {
    const uv = { u: 0, v: 0 };
    const normal = { x: 0, y: 0, z: 0 };

    const testDirections: Array<[number, number, number]> = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
      [0.5, 0.5, 0.7071],
      [-0.6, -0.4, 0.6928],
    ];

    for (const [dx, dy, dz] of testDirections) {
      const len = Math.hypot(dx, dy, dz);
      const nx = dx / len;
      const ny = dy / len;
      const nz = dz / len;

      sphericalNormalToGridUvInPlace(nx, ny, nz, uv);
      expect(uv.u).toBeGreaterThanOrEqual(0);
      expect(uv.u).toBeLessThanOrEqual(1);
      expect(uv.v).toBeGreaterThanOrEqual(0);
      expect(uv.v).toBeLessThanOrEqual(1);

      gridUvToSphericalNormalInPlace(uv.u, uv.v, normal);
      expect(normal.x).toBeCloseTo(nx, 4);
      expect(normal.y).toBeCloseTo(ny, 4);
      expect(normal.z).toBeCloseTo(nz, 4);
    }

    // North pole (+Y) maps to v=1, South pole (-Y) maps to v=0
    sphericalNormalToGridUvInPlace(0, 1, 0, uv);
    expect(uv.v).toBeCloseTo(1, 5);
    sphericalNormalToGridUvInPlace(0, -1, 0, uv);
    expect(uv.v).toBeCloseTo(0, 5);

    // Non-finite and degenerate zero-length vectors never produce NaN
    sphericalNormalToGridUvInPlace(NaN, Infinity, -Infinity, uv);
    expect(Number.isFinite(uv.u)).toBe(true);
    expect(Number.isFinite(uv.v)).toBe(true);
    sphericalNormalToGridUvInPlace(0, 0, 0, uv);
    expect(uv.u).toBe(0.5);
    expect(uv.v).toBe(0.5);
  });

  it('round-trips planar VastTerrain world (x, z) <-> UV <-> grid coordinates safely', () => {
    const uv = { u: 0, v: 0 };
    const xz = { worldX: 0, worldZ: 0 };
    const gc = { gx: 0, gz: 0 };
    const worldSize = 2400;

    worldXZToGridUvInPlace(0, 600, worldSize, uv);
    expect(uv.u).toBeCloseTo(0.5, 5);
    expect(uv.v).toBeCloseTo(0.75, 5);

    gridUvToWorldXZInPlace(uv.u, uv.v, worldSize, xz);
    expect(xz.worldX).toBeCloseTo(0, 4);
    expect(xz.worldZ).toBeCloseTo(600, 4);

    uvToGridCoordsInPlace(uv.u, uv.v, 24, 24, gc);
    expect(gc.gx).toBeCloseTo(11.5, 5);
    expect(gc.gz).toBeCloseTo(17.25, 5);

    gridCoordsToUvInPlace(gc.gx, gc.gz, 24, 24, uv);
    expect(uv.u).toBeCloseTo(0.5, 5);
    expect(uv.v).toBeCloseTo(0.75, 5);

    // Out-of-bounds and non-finite inputs clamp safely
    worldXZToGridUvInPlace(99999, -99999, worldSize, uv);
    expect(uv.u).toBe(1);
    expect(uv.v).toBe(0);
    worldXZToGridUvInPlace(NaN, Infinity, -5, uv);
    expect(Number.isFinite(uv.u)).toBe(true);
    expect(Number.isFinite(uv.v)).toBe(true);
  });

  it('applies live vertex displacement and biome coloring directly onto Orbital Sphere and VastTerrain geometries', () => {
    const runtime = createPlanetTerraformingRuntime();

    // Build an orbital sphere matching Planet3D's landGeo
    const baseRadius = 413.7;
    const sphereGeo = new THREE.SphereGeometry(baseRadius, 24, 16);
    const sphereColors = new Float32Array(sphereGeo.attributes.position.count * 3).fill(0.45);
    sphereGeo.setAttribute('color', new THREE.BufferAttribute(sphereColors, 3));
    const sphereBaseline = captureGeometryBaselineSnapshot(sphereGeo);

    // Build a planar terrain matching VastTerrain (2400x2400)
    const planeGeo = new THREE.PlaneGeometry(2400, 2400, 24, 24);
    planeGeo.rotateX(-Math.PI / 2);
    const planeColors = new Float32Array(planeGeo.attributes.position.count * 3).fill(0.45);
    planeGeo.setAttribute('color', new THREE.BufferAttribute(planeColors, 3));
    const planeBaseline = captureGeometryBaselineSnapshot(planeGeo);

    // Sculpt a mountain at (u=0.5, v=0.5), dig a valley at (u=0.25, v=0.25), and plant a spring at (u=0.65, v=0.5)
    for (let i = 0; i < 6; i += 1) {
      applyPlanetSurfaceSculptAtUv(runtime, 'raise', 0.5, 0.5, 3.2, 2.2, 0.1);
      applyPlanetSurfaceSculptAtUv(runtime, 'dig', 0.25, 0.25, 3.0, 2.0, 0.1);
    }
    const springRes = applyPlanetSurfaceSculptAtUv(runtime, 'spring', 0.65, 0.5, 2.5, 1.5, 0.08);
    expect(springRes.springPlanted).toBe(true);

    // Step hydrology + moisture + snowy night to trigger biome color transitions
    setPlanetTerraformingSnowyNightInPlace(runtime, true);
    for (let step = 0; step < 10; step += 1) {
      stepPlanetTerraformingRuntimeInPlace(runtime, 0.09, {
        isTerraformingActive: true,
        simStepIntervalSec: 0.05,
      });
    }

    const updatedSphereVerts = applyTerraformingToOrbitalSphereGeometryInPlace(
      sphereGeo,
      sphereBaseline,
      runtime.grid,
      runtime.flow,
      runtime.moisture,
      runtime.snow,
      {
        baselineHeight: PLANET_TERRAFORMING_BASELINE_HEIGHT,
        heightScale: DEFAULT_ORBITAL_SPHERE_HEIGHT_SCALE,
        snowBoost01: 0.4,
      },
    );
    expect(updatedSphereVerts).toBe(sphereGeo.attributes.position.count);

    const updatedPlaneVerts = applyTerraformingToVastTerrainGeometryInPlace(
      planeGeo,
      planeBaseline,
      2400,
      runtime.grid,
      runtime.flow,
      runtime.moisture,
      runtime.snow,
      {
        baselineHeight: PLANET_TERRAFORMING_BASELINE_HEIGHT,
        heightScale: DEFAULT_VAST_TERRAIN_HEIGHT_SCALE,
        snowBoost01: 0.4,
      },
    );
    expect(updatedPlaneVerts).toBe(planeGeo.attributes.position.count);

    // Verify finite positions & colors and actual radial/vertical displacement
    const spherePos = sphereGeo.attributes.position as THREE.BufferAttribute;
    const sphereCol = sphereGeo.attributes.color as THREE.BufferAttribute;
    let maxRadiusGain = 0;
    let maxRadiusDrop = 0;
    for (let i = 0; i < spherePos.count; i += 1) {
      const r = Math.hypot(spherePos.getX(i), spherePos.getY(i), spherePos.getZ(i));
      expect(Number.isFinite(r)).toBe(true);
      expect(Number.isFinite(sphereCol.getX(i))).toBe(true);
      expect(Number.isFinite(sphereCol.getY(i))).toBe(true);
      expect(Number.isFinite(sphereCol.getZ(i))).toBe(true);
      maxRadiusGain = Math.max(maxRadiusGain, r - baseRadius);
      maxRadiusDrop = Math.min(maxRadiusDrop, r - baseRadius);
    }
    expect(maxRadiusGain).toBeGreaterThan(2.0);
    expect(maxRadiusDrop).toBeLessThan(-0.5);

    const planePos = planeGeo.attributes.position as THREE.BufferAttribute;
    let centerY = 0;
    let dugY = 0;
    for (let i = 0; i < planePos.count; i += 1) {
      const x = planePos.getX(i);
      const y = planePos.getY(i);
      const z = planePos.getZ(i);
      expect(Number.isFinite(y)).toBe(true);
      if (Math.abs(x) < 1 && Math.abs(z) < 1) centerY = y;
      if (Math.abs(x + 600) < 1 && Math.abs(z + 600) < 1) dugY = y;
    }
    expect(centerY).toBeGreaterThan(2.5);
    expect(dugY).toBeLessThan(-0.5);

    // Hell mode restores base terrain cleanly without leaking terraforming offsets
    applyTerraformingToVastTerrainGeometryInPlace(
      planeGeo,
      planeBaseline,
      2400,
      runtime.grid,
      runtime.flow,
      runtime.moisture,
      runtime.snow,
      { isHellMode: true },
    );
    for (let i = 0; i < planePos.count; i += 1) {
      expect(planePos.getY(i)).toBeCloseTo(planeBaseline.basePositions[i * 3 + 1], 5);
    }

    sphereGeo.dispose();
    planeGeo.dispose();
    disposePlanetTerraformingRuntime(runtime);
  });

  it('keeps building foundation elevation strictly aligned with sculpted VastTerrain surface', () => {
    const runtime = createPlanetTerraformingRuntime();

    // Sculpt directly beneath the player's capital at (x=0, z=600) => (u=0.5, v=0.75)
    for (let i = 0; i < 5; i += 1) {
      applyPlanetSurfaceSculptAtUv(runtime, 'raise', 0.5, 0.75, 3.0, 2.0, 0.1);
    }

    const planeGeo = new THREE.PlaneGeometry(2400, 2400, 24, 24);
    planeGeo.rotateX(-Math.PI / 2);
    const baseTerrainY = 14.2;
    const pos = planeGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 1) {
      pos.setY(i, baseTerrainY);
    }
    const colors = new Float32Array(pos.count * 3).fill(0.5);
    planeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const baseline = captureGeometryBaselineSnapshot(planeGeo);

    applyTerraformingToVastTerrainGeometryInPlace(
      planeGeo,
      baseline,
      2400,
      runtime.grid,
      runtime.flow,
      runtime.moisture,
      runtime.snow,
    );

    // Find vertex at (0, 600)
    let vertexY = baseTerrainY;
    for (let i = 0; i < pos.count; i += 1) {
      if (Math.abs(pos.getX(i) - 0) < 1 && Math.abs(pos.getZ(i) - 600) < 1) {
        vertexY = pos.getY(i);
        break;
      }
    }

    const offsetAtBuilding = samplePlanetTerrainHeightOffset(runtime.grid, 0, 600, 2400);
    const buildingY = computeBuildingFoundationElevation(baseTerrainY, offsetAtBuilding);

    expect(offsetAtBuilding).toBeGreaterThan(1.5);
    expect(buildingY).toBeCloseTo(vertexY, 4);
    expect(computeBuildingFoundationElevation(NaN, Infinity, -5)).toBe(0);
    expect(computeBuildingFoundationElevation(-12, -2, -8.5)).toBe(-8.5);

    planeGeo.dispose();
    disposePlanetTerraformingRuntime(runtime);
  });

  it('reflects live climate metrics in Planet3DBiomeState and persists schemaVersion 2 round-trip', () => {
    const runtime = createPlanetTerraformingRuntime();

    // Sculpt mountain, plant spring, enable deep night, and run water/moisture/snow simulation
    for (let i = 0; i < 8; i += 1) {
      applyPlanetSurfaceSculptAtUv(runtime, 'raise', 0.45, 0.45, 3.0, 2.2, 0.1);
    }
    applyPlanetSurfaceSculptAtUv(runtime, 'spring', 0.5, 0.5, 2.5, 1.5, 0.08);
    setPlanetTerraformingDayNightStageInPlace(runtime, 'deep_night');
    for (let i = 0; i < 14; i += 1) {
      stepPlanetTerraformingRuntimeInPlace(runtime, 0.1, {
        isTerraformingActive: true,
        simStepIntervalSec: 0.05,
      });
    }

    const metrics = computeLiveTerraformingClimateMetrics(
      runtime.grid,
      runtime.flow,
      runtime.moisture,
      runtime.snow,
      runtime.placementState.springs.length,
      runtime.baselineHeight,
    );
    expect(metrics.hasUserEdits).toBe(true);
    expect(metrics.springCount).toBe(1);
    expect(metrics.waterCoveragePercent).toBeGreaterThan(0);
    expect(metrics.snowCoveragePercent).toBeGreaterThan(0);
    expect(metrics.peakDelta).toBeGreaterThan(1);

    const baseBiome: {
      forestCoveragePercent: number;
      oceanCoveragePercent: number;
      isHellModeActive: boolean;
      terraformingClimate?: typeof metrics;
    } = {
      forestCoveragePercent: 30,
      oceanCoveragePercent: 25,
      isHellModeActive: false,
    };
    const mergedBiome = applyTerraformingMetricsToBiomeState(baseBiome, metrics);
    expect(mergedBiome.oceanCoveragePercent).toBeGreaterThan(25);
    expect(mergedBiome.terraformingClimate?.springCount).toBe(1);

    // Serialize into schemaVersion: 2 save data and merge non-destructively into GameSave
    const serialized = serializePlanetTerraformingRuntime(runtime, 'planet_home_50b');
    expect(serialized.schemaVersion).toBe(2);
    expect(serialized.planetId).toBe('planet_home_50b');
    expect(serialized.springs.length).toBe(1);
    expect(serialized.dayNight?.stageId).toBe('deep_night');

    const mockSave = {
      schemaVersion: 2,
      displayName: 'معمار',
    } as unknown as GameSave;
    const updatedSave = mergeTerraformingIntoGameSave(mockSave, serialized);
    expect(updatedSave.schemaVersion).toBe(2);
    expect(updatedSave.terraforming?.planetId).toBe('planet_home_50b');

    // Reload into a brand-new runtime and confirm live persistence on Planet3D
    const reloaded = createPlanetTerraformingRuntime(updatedSave.terraforming);
    const sampleBefore: TerraformingFieldSample = {
      rawHeight: 0,
      heightDelta: 0,
      waterDepth: 0,
      moisture01: 0,
      snowDepth01: 0,
      slope: 0,
    };
    const sampleAfter: TerraformingFieldSample = { ...sampleBefore };
    sampleTerraformingFieldAtUvInPlace(
      runtime.grid,
      runtime.flow,
      runtime.moisture,
      runtime.snow,
      0.45,
      0.45,
      sampleBefore,
    );
    sampleTerraformingFieldAtUvInPlace(
      reloaded.grid,
      reloaded.flow,
      reloaded.moisture,
      reloaded.snow,
      0.45,
      0.45,
      sampleAfter,
    );

    expect(sampleAfter.rawHeight).toBeCloseTo(sampleBefore.rawHeight, 2);
    expect(reloaded.placementState.springs.length).toBe(1);
    expect(reloaded.dayNight.palette.stageId).toBe('deep_night');
    expect(reloaded.hasUserEdits).toBe(true);

    // Syncing null cleanly resets baseline without leaking state
    expect(syncPlanetTerraformingRuntimeFromSave(reloaded, null)).toBe(true);
    expect(reloaded.hasUserEdits).toBe(false);
    expect(reloaded.placementState.springs.length).toBe(0);

    // Deterministic uvToSimWorldXZInPlace sanity check
    const simXZ = { worldX: 0, worldZ: 0 };
    uvToSimWorldXZInPlace(0.5, 0.5, reloaded.grid, simXZ);
    expect(simXZ.worldX).toBeCloseTo(0, 5);
    expect(simXZ.worldZ).toBeCloseTo(0, 5);

    disposePlanetTerraformingRuntime(runtime);
    disposePlanetTerraformingRuntime(reloaded);
    expect(runtime.disposed).toBe(true);
    expect(reloaded.disposed).toBe(true);
  });

  it('creates dramatic Low-Poly relief in surface arena while protecting central city safe zone and aligning outer buildings', () => {
    const runtime = createPlanetTerraformingRuntime();
    const arena = createPlanetSurfaceTerraformingArenaConfig(0, 600);

    // Safe-zone mask protects central core (0 displacement) and ramps smoothly to 1 outside outer radius
    expect(computeCitySafeZoneMask(0, 600, arena)).toBe(0);
    expect(computeCitySafeZoneMask(12, 605, arena)).toBe(0);
    expect(computeCitySafeZoneMask(50, 600, arena)).toBeGreaterThan(0);
    expect(computeCitySafeZoneMask(50, 600, arena)).toBeLessThan(1);
    expect(computeCitySafeZoneMask(110, 600, arena)).toBe(1);
    expect(computeCitySafeZoneMask(NaN, Infinity, arena)).toBe(1);

    // Arena edge fade mask feathers outer boundary cleanly to 0
    expect(computeArenaEdgeFadeMask(0, 600, arena)).toBe(1);
    expect(computeArenaEdgeFadeMask(0, 600 + arena.arenaSpan * 0.5, arena)).toBe(0);

    // Round-trip arena UV <-> world XZ
    const uv = { u: 0, v: 0 };
    const xz = { worldX: 0, worldZ: 0 };
    expect(worldXZToArenaUvInPlace(100, 600, arena, uv)).toBe(true);
    arenaUvToWorldXZInPlace(uv.u, uv.v, arena, xz);
    expect(xz.worldX).toBeCloseTo(100, 3);
    expect(xz.worldZ).toBeCloseTo(600, 3);
    expect(worldXZToArenaUvInPlace(1000, 600, arena, uv)).toBe(false);

    // Sculpt a mountain directly over the central city AND another at outer flank (100, 600)
    const centerUv = { u: 0.5, v: 0.5 };
    const flankUv = { u: 0.5, v: 0.5 };
    worldXZToArenaUvInPlace(0, 600, arena, centerUv);
    worldXZToArenaUvInPlace(100, 600, arena, flankUv);
    for (let i = 0; i < 6; i += 1) {
      applyPlanetSurfaceSculptAtUv(runtime, 'raise', centerUv.u, centerUv.v, 2.0, 2.0, 0.14);
      applyPlanetSurfaceSculptAtUv(runtime, 'raise', flankUv.u, flankUv.v, 2.0, 2.0, 0.14);
    }

    // Central citadel stays safe (0 offset), while outer flank builds a dramatic mountain peak
    const centerOffset = samplePlanetTerrainHeightOffset(
      runtime.grid,
      0,
      600,
      2400,
      undefined,
      undefined,
      arena,
    );
    const flankOffset = samplePlanetTerrainHeightOffset(
      runtime.grid,
      100,
      600,
      2400,
      undefined,
      undefined,
      arena,
    );
    expect(centerOffset).toBe(0);
    expect(flankOffset).toBeGreaterThan(PLANET_SURFACE_TERRAFORMING_HEIGHT_SCALE * 1.5);

    // Visual grid syncs flush to underlying VastTerrain contours + sculpted relief without NaN
    const originY = syncVisualGridToVastTerrainInPlace(runtime, arena, (wx, wz) =>
      Number.isFinite(wx) && Number.isFinite(wz) ? 10 + Math.sin(wx * 0.01) * 3 : NaN,
    );
    expect(originY).toBeCloseTo(10, 4);
    for (let i = 0; i < runtime.visualGrid.heights.length; i += 1) {
      expect(Number.isFinite(runtime.visualGrid.heights[i])).toBe(true);
    }

    // Plant spring & step full 50-phase sub-engines (waterSurface, forest, fauna, valleyMistGlow, atmosphere)
    const springRes = applyPlanetSurfaceSculptAtUv(runtime, 'spring', flankUv.u, flankUv.v, 1.8, 1.8, 0.12);
    expect(springRes.springPlanted).toBe(true);
    for (let s = 0; s < 12; s += 1) {
      stepPlanetTerraformingRuntimeInPlace(runtime, 0.08, {
        isTerraformingActive: true,
        simStepIntervalSec: 0.05,
        prefersReducedMotion: false,
        useVisualGridForVisualEngines: true,
      });
    }
    expect(runtime.waterSurface.shimmerOffsets.length).toBeGreaterThan(0);
    expect(runtime.forest.canopyMaturity.length).toBe(runtime.grid.width * runtime.grid.height);
    expect(runtime.valleyMistGlow.width).toBe(runtime.grid.width);

    disposePlanetTerraformingRuntime(runtime);
    expect(runtime.disposed).toBe(true);
    expect(runtime.adaptiveQuality.disposed).toBe(true);
  });

  it('clamps, steps, and resolves city-proportioned brush presets and WYSIWYG world radius safely', () => {
    const runtime = createPlanetTerraformingRuntime();
    const arena = createPlanetSurfaceTerraformingArenaConfig(0, 600);

    expect(PLANET_TERRAFORMING_BRUSH_PRESETS.map((p) => p.labelFa)).toEqual([
      'کوچک',
      'متوسط',
      'بزرگ',
    ]);
    expect(clampPlanetBrushRadius(NaN)).toBe(DEFAULT_PLANET_TERRAFORMING_BRUSH_RADIUS);
    expect(clampPlanetBrushRadius(-10)).toBe(MIN_PLANET_TERRAFORMING_BRUSH_RADIUS);
    expect(clampPlanetBrushRadius(999)).toBe(MAX_PLANET_TERRAFORMING_BRUSH_RADIUS);

    const larger = stepPlanetBrushRadius(DEFAULT_PLANET_TERRAFORMING_BRUSH_RADIUS, 1);
    const smaller = stepPlanetBrushRadius(DEFAULT_PLANET_TERRAFORMING_BRUSH_RADIUS, -1);
    expect(larger).toBeGreaterThan(DEFAULT_PLANET_TERRAFORMING_BRUSH_RADIUS);
    expect(smaller).toBeLessThan(DEFAULT_PLANET_TERRAFORMING_BRUSH_RADIUS);

    expect(resolveBrushSizePresetId(1.2)).toBe('small');
    expect(resolveBrushSizePresetId(1.8)).toBe('medium');
    expect(resolveBrushSizePresetId(3.0)).toBe('large');

    // City-proportioned WYSIWYG brush radius is compact (~32.6 world units at default 1.8) instead of 84+
    const cityDefaultWorldRadius = computeBrushWorldRadius(
      DEFAULT_PLANET_TERRAFORMING_BRUSH_RADIUS,
      runtime.grid,
      'city',
      arena,
    );
    expect(cityDefaultWorldRadius).toBeGreaterThan(20);
    expect(cityDefaultWorldRadius).toBeLessThan(45);

    disposePlanetTerraformingRuntime(runtime);
  });

  it('deduplicates identical LiveTerraformingClimateMetrics snapshots deterministically', () => {
    const a = {
      greeneryPercent: 18,
      waterCoveragePercent: 12,
      snowCoveragePercent: 6,
      springCount: 1,
      peakDelta: 4.5,
      valleyDelta: -1.2,
      sculptedCellRatio: 0.25,
      hasUserEdits: true,
    };
    const b = { ...a };
    const c = { ...a, greeneryPercent: 19 };

    expect(areLiveTerraformingClimateMetricsEqual(a, b)).toBe(true);
    expect(areLiveTerraformingClimateMetricsEqual(a, c)).toBe(false);
    expect(areLiveTerraformingClimateMetricsEqual(null, null)).toBe(true);
    expect(areLiveTerraformingClimateMetricsEqual(a, null)).toBe(false);
  });
});
