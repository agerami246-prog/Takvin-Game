import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  createLivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
  setTerrainHeight,
} from '../livingTerrainGridEngine';
import { createDynamicTerrainGeometry } from '../livingTerrainMeshEngine';
import { syncTerrainNormalsAndColors } from '../livingTerrainShadingEngine';
import {
  compressLivingTerrainGrid,
  decompressLivingTerrainGrid,
} from '../livingTerrainStorageEngine';
import {
  createLivingWaterFlowState,
  setLivingWaterDepth,
  setLivingWaterSource,
} from '../livingWaterFlowEngine';
import { createLivingSoilMoistureState } from '../livingSoilMoistureEngine';
import { createLivingAtmosphereState } from '../livingAtmosphereLightingEngine';
import {
  applySnowfallBurst,
  createLivingSnowAccumulationState,
} from '../livingSnowAccumulationEngine';
import { createLivingHydraulicErosionState } from '../livingHydraulicErosionEngine';
import {
  applyGeothermalToTerrainColors,
  createLivingGeothermalVentsSnapshot,
  createLivingGeothermalVentsState,
  disposeLivingGeothermalResources,
  disposeLivingGeothermalVentsState,
  LIVING_GEOTHERMAL_VENTS_SCHEMA_VERSION,
  MAX_LIVING_GEOTHERMAL_VENTS,
  MAX_LIVING_MINERAL_CHIMNEYS,
  MAX_LIVING_STEAM_PLUMES,
  plantLivingGeothermalVent,
  resetLivingGeothermalVentsState,
  resetLivingGeothermalVentsToSeed,
  restoreLivingGeothermalVentsSnapshot,
  sampleLivingGeothermalSummary,
  setLivingGeothermalEnabled,
  stepLivingGeothermalVents,
  triggerGeothermalGeyserPulse,
  writeLivingGeothermalVentMatrices,
  writeLivingMineralChimneyMatrices,
  writeLivingThermalSteamMatrices,
} from '../livingGeothermalVentsEngine';
import {
  createGeothermalVentRimGeometry,
  createMineralChimneyGeometry,
  createThermalSteamPuffGeometry,
} from '../../components/LivingGeothermalVents3D';

function buildTerracedThermalWorld() {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 1.5,
  });

  for (let z = 0; z < grid.height; z += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const dist = Math.hypot(x - 7.5, z - 7.5);
      const terrace = Math.max(0.5, 8.2 - dist * 0.72);
      setTerrainHeight(grid, x, z, terrace);
    }
  }
  recomputeTerrainSlopesAndSoil(grid);

  const flow = createLivingWaterFlowState(grid);
  setLivingWaterSource(flow, 4, 8, 0.9);
  setLivingWaterDepth(flow, 4, 8, 0.25);

  const moisture = createLivingSoilMoistureState(grid);
  const atmosphere = createLivingAtmosphereState(grid, 'snowy_night');
  const snow = createLivingSnowAccumulationState(grid, { seedAlpineCaps: true });
  applySnowfallBurst(grid, snow, 0.85, flow);
  const erosion = createLivingHydraulicErosionState(grid);

  return { grid, flow, moisture, atmosphere, snow, erosion };
}

describe('livingGeothermalVentsEngine (Phase 27)', () => {
  it('seeds natural vents avoiding spring plinths, diffuses heat, melts snowpack into runoff, grows travertine crust & spawns chimneys/steam', () => {
    const { grid, flow, moisture, atmosphere, snow, erosion } = buildTerracedThermalWorld();
    const geothermal = createLivingGeothermalVentsState(grid, {
      enabled: true,
      seedVents: true,
      flow,
      targetVentCount: 4,
    });

    expect(geothermal.activeVentCount).toBe(4);
    expect(geothermal.activeChimneyCount).toBe(12);

    // Ensure no seeded vent collides with the water spring source at (4, 8)
    for (let i = 0; i < geothermal.activeVentCount; i += 1) {
      const isSpringCell = geothermal.ventCellX[i] === 4 && geothermal.ventCellZ[i] === 8;
      expect(isSpringCell).toBe(false);
    }

    const firstVentIdx = geothermal.ventCellZ[0] * grid.width + geothermal.ventCellX[0];
    snow.snowDepth[firstVentIdx] = 0.85;
    const moistureBefore = moisture.moisture[firstVentIdx];
    const snowBefore = snow.snowDepth[firstVentIdx];

    for (let i = 0; i < 36; i += 1) {
      stepLivingGeothermalVents(grid, geothermal, 0.08, {
        flow,
        snow,
        moisture,
        atmosphere,
        erosion,
      });
    }

    const summary = sampleLivingGeothermalSummary(geothermal);
    expect(summary.enabled).toBe(true);
    expect(summary.activeVentCount).toBe(4);
    expect(summary.warmCoveragePercent).toBeGreaterThan(0);
    expect(summary.activeChimneyCount).toBe(12);
    expect(summary.activeSteamCount).toBeGreaterThan(0);
    expect(summary.meltedSnowVolume).toBeGreaterThan(0.05);

    // Geothermal halo actively melted local snowpack and moistened the soil
    expect(snow.snowDepth[firstVentIdx]).toBeLessThan(snowBefore);
    expect(moisture.moisture[firstVentIdx]).toBeGreaterThan(moistureBefore);
    expect(geothermal.mineralCrust01[firstVentIdx]).toBeGreaterThan(0.35);

    for (let i = 0; i < geothermal.cellCount; i += 1) {
      expect(Number.isFinite(geothermal.heatField01[i])).toBe(true);
      expect(geothermal.heatField01[i]).toBeGreaterThanOrEqual(0);
      expect(geothermal.heatField01[i]).toBeLessThanOrEqual(1);
      expect(Number.isFinite(geothermal.mineralCrust01[i])).toBe(true);
    }
  });

  it('supports geyser pulse bursts, pause toggle preserving flag, and clean seed reset', () => {
    const { grid, flow, moisture, atmosphere, snow } = buildTerracedThermalWorld();
    const geothermal = createLivingGeothermalVentsState(grid, {
      enabled: false,
      seedVents: true,
      flow,
      targetVentCount: 3,
    });

    // When paused, no steam plumes are emitted
    stepLivingGeothermalVents(grid, geothermal, 0.08, { flow, snow, moisture, atmosphere });
    expect(geothermal.activeSteamCount).toBe(0);

    // Geyser pulse surges heat/steam & melts snow while restoring paused state afterwards
    expect(
      triggerGeothermalGeyserPulse(grid, geothermal, 0.9, {
        flow,
        snow,
        moisture,
        atmosphere,
      }),
    ).toBe(true);
    expect(geothermal.enabled).toBe(false);
    expect(geothermal.totalGeyserPulses).toBe(1);
    expect(geothermal.activeSteamCount).toBeGreaterThan(0);

    // Toggle heating back on and plant an extra vent
    expect(setLivingGeothermalEnabled(geothermal, true)).toBe(true);
    expect(plantLivingGeothermalVent(grid, geothermal, 10, 10, 0.95)).toBe(true);
    expect(geothermal.activeVentCount).toBe(4);

    // Seed reset cleanly restores the original 3 seeded vents & zeroes pulse/melt accumulators
    expect(resetLivingGeothermalVentsToSeed(grid, geothermal)).toBe(true);
    expect(geothermal.activeVentCount).toBe(3);
    expect(geothermal.totalGeyserPulses).toBe(0);
    expect(geothermal.meltedSnowVolume).toBe(0);
  });

  it('produces bit-identical deterministic thermal fields and instanced matrices across independent runs', () => {
    const worldA = buildTerracedThermalWorld();
    const worldB = buildTerracedThermalWorld();
    const geoA = createLivingGeothermalVentsState(worldA.grid, { flow: worldA.flow, targetVentCount: 4 });
    const geoB = createLivingGeothermalVentsState(worldB.grid, { flow: worldB.flow, targetVentCount: 4 });

    for (let i = 0; i < 28; i += 1) {
      stepLivingGeothermalVents(worldA.grid, geoA, 0.07, {
        flow: worldA.flow,
        snow: worldA.snow,
        moisture: worldA.moisture,
        atmosphere: worldA.atmosphere,
      });
      stepLivingGeothermalVents(worldB.grid, geoB, 0.07, {
        flow: worldB.flow,
        snow: worldB.snow,
        moisture: worldB.moisture,
        atmosphere: worldB.atmosphere,
      });
    }

    expect(Array.from(geoA.heatField01)).toEqual(Array.from(geoB.heatField01));
    expect(Array.from(geoA.mineralCrust01)).toEqual(Array.from(geoB.mineralCrust01));

    const ventMatA = new Float32Array(MAX_LIVING_GEOTHERMAL_VENTS * 16);
    const ventMatB = new Float32Array(MAX_LIVING_GEOTHERMAL_VENTS * 16);
    const vCountA = writeLivingGeothermalVentMatrices(worldA.grid, geoA, ventMatA);
    const vCountB = writeLivingGeothermalVentMatrices(worldB.grid, geoB, ventMatB);
    expect(vCountA).toBe(vCountB);
    expect(vCountA).toBe(4);
    expect(Array.from(ventMatA)).toEqual(Array.from(ventMatB));

    const chimneyMatA = new Float32Array(MAX_LIVING_MINERAL_CHIMNEYS * 16);
    const chimneyMatB = new Float32Array(MAX_LIVING_MINERAL_CHIMNEYS * 16);
    const cCountA = writeLivingMineralChimneyMatrices(worldA.grid, geoA, chimneyMatA);
    const cCountB = writeLivingMineralChimneyMatrices(worldB.grid, geoB, chimneyMatB);
    expect(cCountA).toBe(cCountB);
    expect(cCountA).toBeGreaterThan(0);
    expect(Array.from(chimneyMatA)).toEqual(Array.from(chimneyMatB));

    const steamMatA = new Float32Array(MAX_LIVING_STEAM_PLUMES * 16);
    const steamMatB = new Float32Array(MAX_LIVING_STEAM_PLUMES * 16);
    const sCountA = writeLivingThermalSteamMatrices(geoA, steamMatA);
    const sCountB = writeLivingThermalSteamMatrices(geoB, steamMatB);
    expect(sCountA).toBe(sCountB);
    expect(sCountA).toBeGreaterThan(0);
    expect(Array.from(steamMatA)).toEqual(Array.from(steamMatB));
  });

  it('honors prefersReducedMotion with zero spring velocity overshoot and static vent/chimney/steam transforms', () => {
    const { grid, flow, atmosphere } = buildTerracedThermalWorld();
    const geothermal = createLivingGeothermalVentsState(grid, { flow, targetVentCount: 4 });

    for (let i = 0; i < 24; i += 1) {
      stepLivingGeothermalVents(grid, geothermal, 0.07, {
        flow,
        atmosphere,
        prefersReducedMotion: true,
      });
    }

    expect(geothermal.ventRimVelocity.every((v) => v === 0)).toBe(true);
    expect(geothermal.chimneyVelocity.every((v) => v === 0)).toBe(true);

    const steamMat1 = new Float32Array(MAX_LIVING_STEAM_PLUMES * 16);
    const steamMat2 = new Float32Array(MAX_LIVING_STEAM_PLUMES * 16);
    const s1 = writeLivingThermalSteamMatrices(geothermal, steamMat1, {
      prefersReducedMotion: true,
    });
    geothermal.elapsedSimTime += 6.5;
    const s2 = writeLivingThermalSteamMatrices(geothermal, steamMat2, {
      prefersReducedMotion: true,
    });

    expect(s1).toBe(s2);
    expect(s1).toBeGreaterThan(0);
    expect(Array.from(steamMat1)).toEqual(Array.from(steamMat2));

    const ventMat1 = new Float32Array(MAX_LIVING_GEOTHERMAL_VENTS * 16);
    const ventMat2 = new Float32Array(MAX_LIVING_GEOTHERMAL_VENTS * 16);
    const v1 = writeLivingGeothermalVentMatrices(grid, geothermal, ventMat1, {
      prefersReducedMotion: true,
    });
    geothermal.elapsedSimTime += 3.2;
    const v2 = writeLivingGeothermalVentMatrices(grid, geothermal, ventMat2, {
      prefersReducedMotion: true,
    });
    expect(v1).toBe(v2);
    expect(Array.from(ventMat1)).toEqual(Array.from(ventMat2));
  });

  it('tints terrain vertex colors in-place for travertine terraces without mutating soilTypes or breaking schemaVersion 2 saves', () => {
    const { grid, flow, atmosphere } = buildTerracedThermalWorld();
    const geothermal = createLivingGeothermalVentsState(grid, { flow, targetVentCount: 4 });
    triggerGeothermalGeyserPulse(grid, geothermal, 0.9, { flow, atmosphere });

    const soilSnapshot = Uint8Array.from(grid.soilTypes);
    const geometry = createDynamicTerrainGeometry(grid);
    syncTerrainNormalsAndColors({ geometry, grid });
    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    const beforeColors = Float32Array.from(colorAttr.array as Float32Array);

    const tintedCount = applyGeothermalToTerrainColors({ geometry, grid, geothermal });
    expect(tintedCount).toBeGreaterThan(0);
    expect(Array.from(colorAttr.array as Float32Array)).not.toEqual(Array.from(beforeColors));
    expect(Array.from(grid.soilTypes)).toEqual(Array.from(soilSnapshot));

    // Confirm terrain storage schemaVersion 2 remains 100% compatible
    const compressed = compressLivingTerrainGrid(grid);
    expect(compressed.schemaVersion).toBe(2);
    const restored = decompressLivingTerrainGrid(compressed);
    expect(restored.ok).toBe(true);
    expect(restored.grid?.width).toBe(grid.width);

    geometry.dispose();
  });

  it('guards non-finite deltas, out-of-bounds vents, mismatched grids, null states, and undersized matrix buffers', () => {
    const { grid, flow } = buildTerracedThermalWorld();
    const otherGrid = createLivingTerrainGrid({ width: 8, height: 8 });
    const geothermal = createLivingGeothermalVentsState(grid, { flow });

    expect(stepLivingGeothermalVents(grid, geothermal, Number.NaN)).toBe(false);
    expect(stepLivingGeothermalVents(grid, geothermal, -0.1)).toBe(false);
    expect(stepLivingGeothermalVents(grid, geothermal, 0)).toBe(false);
    expect(stepLivingGeothermalVents(grid, geothermal, Number.POSITIVE_INFINITY)).toBe(false);
    expect(stepLivingGeothermalVents(otherGrid, geothermal, 0.05)).toBe(false);

    expect(plantLivingGeothermalVent(grid, geothermal, Number.NaN, 5)).toBe(false);
    expect(plantLivingGeothermalVent(grid, geothermal, 0, 0)).toBe(false);
    expect(plantLivingGeothermalVent(grid, geothermal, grid.width - 1, 4)).toBe(false);
    expect(plantLivingGeothermalVent(otherGrid, geothermal, 3, 3)).toBe(false);

    expect(triggerGeothermalGeyserPulse(otherGrid, geothermal, 0.8)).toBe(false);
    expect(triggerGeothermalGeyserPulse(grid, geothermal, Number.NaN)).toBe(false);
    expect(resetLivingGeothermalVentsToSeed(otherGrid, geothermal)).toBe(false);
    expect(resetLivingGeothermalVentsToSeed(grid, null)).toBe(false);
    expect(setLivingGeothermalEnabled(null, true)).toBe(false);
    expect(sampleLivingGeothermalSummary(null).activeVentCount).toBe(0);

    expect(writeLivingGeothermalVentMatrices(grid, geothermal, new Float32Array(8))).toBe(0);
    expect(writeLivingMineralChimneyMatrices(grid, geothermal, new Float32Array(4))).toBe(0);
    expect(writeLivingThermalSteamMatrices(geothermal, new Float32Array(12))).toBe(0);
    expect(writeLivingGeothermalVentMatrices(otherGrid, geothermal, new Float32Array(64))).toBe(0);
  });

  it('round-trips schemaVersion 2 geothermal snapshots safely and rejects invalid/mismatched payloads', () => {
    const { grid, flow, snow, atmosphere } = buildTerracedThermalWorld();
    const geothermal = createLivingGeothermalVentsState(grid, { flow, targetVentCount: 4 });
    triggerGeothermalGeyserPulse(grid, geothermal, 0.9, { flow, snow, atmosphere });
    geothermal.meltedSnowVolume = 2.75;

    const snapshot = createLivingGeothermalVentsSnapshot(geothermal);
    expect(snapshot.schemaVersion).toBe(LIVING_GEOTHERMAL_VENTS_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.width).toBe(grid.width);
    expect(snapshot.height).toBe(grid.height);
    expect(snapshot.vents.length).toBe(4);
    expect(snapshot.heatFieldB64.length).toBeGreaterThan(0);
    expect(snapshot.mineralCrustB64.length).toBeGreaterThan(0);

    const restored = createLivingGeothermalVentsState(grid, { seedVents: false });
    expect(restored.activeVentCount).toBe(0);
    expect(restoreLivingGeothermalVentsSnapshot(grid, restored, snapshot)).toBe(true);
    expect(restored.activeVentCount).toBe(4);
    expect(restored.activeChimneyCount).toBe(12);
    expect(restored.meltedSnowVolume).toBeCloseTo(2.75, 4);
    expect(restored.totalGeyserPulses).toBe(1);
    expect(restored.warmCellCount).toBeGreaterThan(0);

    // Reject invalid schema versions, mismatched dimensions, or malformed base64
    expect(restoreLivingGeothermalVentsSnapshot(grid, restored, { schemaVersion: 1 })).toBe(false);
    expect(
      restoreLivingGeothermalVentsSnapshot(grid, restored, {
        schemaVersion: 2,
        width: 8,
        height: 8,
      }),
    ).toBe(false);
    expect(
      restoreLivingGeothermalVentsSnapshot(grid, restored, {
        schemaVersion: 2,
        width: grid.width,
        height: grid.height,
        heatFieldB64: '!!!invalid-base64!!!',
      }),
    ).toBe(false);
    expect(restoreLivingGeothermalVentsSnapshot(grid, restored, null)).toBe(false);
  });

  it('builds grounded composite 3D geometries and disposes all Three.js resources & state cleanly', () => {
    const { grid, flow, atmosphere } = buildTerracedThermalWorld();
    const ventGeo = createGeothermalVentRimGeometry();
    const chimneyGeo = createMineralChimneyGeometry();
    const steamGeo = createThermalSteamPuffGeometry();

    for (const geo of [ventGeo, chimneyGeo, steamGeo]) {
      const posAttr = geo.getAttribute('position');
      const colorAttr = geo.getAttribute('color');
      expect(posAttr).toBeDefined();
      expect(colorAttr).toBeDefined();
      expect(posAttr.count).toBeGreaterThan(24);
      expect(geo.boundingSphere).not.toBeNull();
      expect(Number.isFinite(geo.boundingSphere?.radius)).toBe(true);
      // Verify bottom-center grounding so nothing floats or dips below pivot
      geo.computeBoundingBox();
      expect(geo.boundingBox).not.toBeNull();
      expect(geo.boundingBox!.min.y).toBeGreaterThanOrEqual(-1e-5);
    }

    const matA = new THREE.MeshStandardMaterial({ color: '#f0dec0' });
    const matB = new THREE.MeshStandardMaterial({ color: '#e4be73' });
    const matC = new THREE.MeshStandardMaterial({ color: '#edf8fa' });

    const disposeSpies = [
      vi.spyOn(ventGeo, 'dispose'),
      vi.spyOn(chimneyGeo, 'dispose'),
      vi.spyOn(steamGeo, 'dispose'),
      vi.spyOn(matA, 'dispose'),
      vi.spyOn(matB, 'dispose'),
      vi.spyOn(matC, 'dispose'),
    ];

    disposeLivingGeothermalResources(
      ventGeo,
      chimneyGeo,
      steamGeo,
      matA,
      matB,
      matC,
      null,
      undefined,
    );
    for (const spy of disposeSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }

    const geothermal = createLivingGeothermalVentsState(grid, { flow });
    triggerGeothermalGeyserPulse(grid, geothermal, 0.85, { flow, atmosphere });
    expect(geothermal.activeSteamCount).toBeGreaterThan(0);

    resetLivingGeothermalVentsState(geothermal);
    expect(geothermal.activeVentCount).toBe(0);
    expect(geothermal.activeChimneyCount).toBe(0);
    expect(geothermal.tick).toBe(0);

    disposeLivingGeothermalVentsState(geothermal);
    expect(geothermal.activeSteamCount).toBe(0);
    expect(geothermal.heatField01.every((v) => v === 0)).toBe(true);
    expect(geothermal.mineralCrust01.every((v) => v === 0)).toBe(true);
  });
});
