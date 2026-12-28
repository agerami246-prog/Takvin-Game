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
import { createLivingForestGroveState } from '../livingForestGroveEngine';
import { createLivingAtmosphereState } from '../livingAtmosphereLightingEngine';
import { createLivingSnowAccumulationState } from '../livingSnowAccumulationEngine';
import { createLivingGeothermalVentsState } from '../livingGeothermalVentsEngine';
import {
  applyAeolianToTerrainColors,
  createLivingAeolianWindSnapshot,
  createLivingAeolianWindState,
  disposeLivingAeolianResources,
  disposeLivingAeolianWindState,
  getLivingWindCompassLabelFa,
  LIVING_AEOLIAN_WIND_SCHEMA_VERSION,
  MAX_LIVING_AEOLIAN_DUNES,
  MAX_LIVING_WIND_RIBBONS,
  MAX_LIVING_YARDANG_SPIRES,
  resetLivingAeolianWind,
  resetLivingAeolianWindState,
  restoreLivingAeolianWindSnapshot,
  rotateLivingWindHeading,
  sampleLivingAeolianSummary,
  setLivingAeolianEnabled,
  setLivingWindHeading,
  stepLivingAeolianWind,
  triggerAeolianGustBurst,
  writeLivingAeolianDuneMatrices,
  writeLivingWindRibbonMatrices,
  writeLivingYardangSpireMatrices,
} from '../livingAeolianWindEngine';
import {
  createAeolianSandDuneGeometry,
  createWindCarvedYardangGeometry,
  createWindRibbonStreamGeometry,
} from '../../components/LivingAeolianWind3D';

function buildDryPlateauWindWorld() {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 1.4,
  });

  // Raised central mesa with lee-side lowland flats & dry sandy basin
  for (let z = 0; z < grid.height; z += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const dist = Math.hypot(x - 6.5, z - 6.5);
      const ridge = Math.max(0.8, 7.6 - dist * 0.78);
      setTerrainHeight(grid, x, z, ridge);
    }
  }
  recomputeTerrainSlopesAndSoil(grid);

  const flow = createLivingWaterFlowState(grid);
  setLivingWaterSource(flow, 3, 7, 0.85);
  setLivingWaterDepth(flow, 3, 7, 0.28);

  const moisture = createLivingSoilMoistureState(grid);
  const forest = createLivingForestGroveState(grid);
  // Seed a localized dense canopy patch to test windbreak attenuation
  const forestCellIdx = 10 * grid.width + 10;
  forest.canopyMaturity[forestCellIdx] = 0.95;

  const atmosphere = createLivingAtmosphereState(grid, 'amber_sunset');
  const snow = createLivingSnowAccumulationState(grid, { seedAlpineCaps: false });
  const geothermal = createLivingGeothermalVentsState(grid, {
    enabled: true,
    seedVents: true,
    flow,
    targetVentCount: 3,
  });
  geothermal.heatField01[6 * grid.width + 6] = 0.9;

  return { grid, flow, moisture, forest, atmosphere, snow, geothermal };
}

describe('livingAeolianWindEngine (Phase 28)', () => {
  it('computes terrain-deflected wind with canopy windbreak drag, migrates dry sand into lee-side dunes & spawns yardangs/ribbons', () => {
    const { grid, flow, moisture, forest, atmosphere, snow, geothermal } = buildDryPlateauWindWorld();
    const aeolian = createLivingAeolianWindState(grid, {
      enabled: true,
      seedDunes: true,
      flow,
      targetSeedDuneCount: 8,
    });

    expect(aeolian.seedDuneCount).toBeGreaterThan(0);

    // Ensure no seeded dune collides with the water spring source at (3, 7)
    const springIdx = 7 * grid.width + 3;
    expect(aeolian.duneDepth[springIdx]).toBe(0);

    // Measure wind speed at forest canopy cell vs without forest drag
    const forestIdx = 10 * grid.width + 10;
    const speedWithoutCanopy = aeolian.windSpeed01[forestIdx];

    for (let i = 0; i < 34; i += 1) {
      stepLivingAeolianWind(grid, aeolian, 0.08, {
        flow,
        moisture,
        forest,
        atmosphere,
        snow,
        geothermal,
      });
    }

    // Forest canopy acts as a living windbreak
    expect(aeolian.windSpeed01[forestIdx]).toBeLessThan(speedWithoutCanopy);

    const summary = sampleLivingAeolianSummary(aeolian);
    expect(summary.enabled).toBe(true);
    expect(summary.activeDuneCount).toBeGreaterThan(0);
    expect(summary.activeYardangCount).toBeGreaterThan(0);
    expect(summary.activeRibbonCount).toBeGreaterThan(0);
    expect(summary.duneCoveragePercent).toBeGreaterThan(0);
    expect(summary.migratedSandVolume).toBeGreaterThan(0.01);
    expect(summary.compassLabelFa.length).toBeGreaterThan(0);

    // Every wind vector, speed, dune & scour cell must stay finite and bounded
    for (let i = 0; i < aeolian.cellCount; i += 1) {
      expect(Number.isFinite(aeolian.windVx[i])).toBe(true);
      expect(Number.isFinite(aeolian.windVz[i])).toBe(true);
      expect(Number.isFinite(aeolian.windSpeed01[i])).toBe(true);
      expect(aeolian.windSpeed01[i]).toBeGreaterThanOrEqual(0);
      expect(aeolian.windSpeed01[i]).toBeLessThanOrEqual(1);
      expect(Number.isFinite(aeolian.duneDepth[i])).toBe(true);
      expect(aeolian.duneDepth[i]).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(aeolian.scourDepth[i])).toBe(true);
      expect(aeolian.scourDepth[i]).toBeGreaterThanOrEqual(0);
    }
  });

  it('supports wind heading rotation, gust bursts preserving paused flag & clean relief reset', () => {
    const { grid, flow, moisture, forest, atmosphere, snow, geothermal } = buildDryPlateauWindWorld();
    const aeolian = createLivingAeolianWindState(grid, {
      enabled: false,
      seedDunes: true,
      flow,
      windHeadingDeg: 0,
      targetSeedDuneCount: 6,
    });

    expect(getLivingWindCompassLabelFa(0)).toBe('شرق');
    expect(rotateLivingWindHeading(aeolian, 90)).toBe(90);
    expect(getLivingWindCompassLabelFa(aeolian.windHeadingDeg)).toBe('جنوب');
    expect(setLivingWindHeading(aeolian, -45)).toBe(315);
    expect(getLivingWindCompassLabelFa(aeolian.windHeadingDeg)).toBe('شمال‌شرق');

    // When paused, no wind ribbons are active
    stepLivingAeolianWind(grid, aeolian, 0.08, { flow, moisture, forest, atmosphere, snow, geothermal });
    expect(aeolian.activeRibbonCount).toBe(0);

    // Gust burst runs migration and ribbons while restoring paused flag afterwards
    expect(
      triggerAeolianGustBurst(grid, aeolian, 0.92, {
        flow,
        moisture,
        forest,
        atmosphere,
        snow,
        geothermal,
      }),
    ).toBe(true);
    expect(aeolian.enabled).toBe(false);
    expect(aeolian.totalGustBursts).toBe(1);
    expect(aeolian.migratedSandVolume).toBeGreaterThan(0);

    // Enable wind again and verify clean reset restores seeded count & clears accumulators
    expect(setLivingAeolianEnabled(aeolian, true)).toBe(true);
    const heightsBeforeReset = Float32Array.from(grid.heights);
    expect(resetLivingAeolianWind(grid, aeolian)).toBe(true);
    expect(aeolian.totalGustBursts).toBe(0);
    expect(aeolian.migratedSandVolume).toBe(0);
    expect(aeolian.scourDepth.every((v) => v === 0)).toBe(true);
    expect(grid.heights.every((h) => Number.isFinite(h) && h >= grid.minHeight && h <= grid.maxHeight)).toBe(true);
    expect(heightsBeforeReset.length).toBe(grid.heights.length);
  });

  it('produces bit-identical deterministic wind fields, dunes & instanced matrices across independent runs', () => {
    const worldA = buildDryPlateauWindWorld();
    const worldB = buildDryPlateauWindWorld();
    const aeoA = createLivingAeolianWindState(worldA.grid, { flow: worldA.flow, targetSeedDuneCount: 8 });
    const aeoB = createLivingAeolianWindState(worldB.grid, { flow: worldB.flow, targetSeedDuneCount: 8 });

    for (let i = 0; i < 24; i += 1) {
      stepLivingAeolianWind(worldA.grid, aeoA, 0.07, {
        flow: worldA.flow,
        moisture: worldA.moisture,
        forest: worldA.forest,
        atmosphere: worldA.atmosphere,
        snow: worldA.snow,
        geothermal: worldA.geothermal,
      });
      stepLivingAeolianWind(worldB.grid, aeoB, 0.07, {
        flow: worldB.flow,
        moisture: worldB.moisture,
        forest: worldB.forest,
        atmosphere: worldB.atmosphere,
        snow: worldB.snow,
        geothermal: worldB.geothermal,
      });
    }

    expect(Array.from(aeoA.windVx)).toEqual(Array.from(aeoB.windVx));
    expect(Array.from(aeoA.windVz)).toEqual(Array.from(aeoB.windVz));
    expect(Array.from(aeoA.duneDepth)).toEqual(Array.from(aeoB.duneDepth));
    expect(Array.from(aeoA.scourDepth)).toEqual(Array.from(aeoB.scourDepth));

    const duneMatA = new Float32Array(MAX_LIVING_AEOLIAN_DUNES * 16);
    const duneMatB = new Float32Array(MAX_LIVING_AEOLIAN_DUNES * 16);
    const dA = writeLivingAeolianDuneMatrices(worldA.grid, aeoA, duneMatA);
    const dB = writeLivingAeolianDuneMatrices(worldB.grid, aeoB, duneMatB);
    expect(dA).toBe(dB);
    expect(dA).toBeGreaterThan(0);
    expect(Array.from(duneMatA)).toEqual(Array.from(duneMatB));

    const yardangMatA = new Float32Array(MAX_LIVING_YARDANG_SPIRES * 16);
    const yardangMatB = new Float32Array(MAX_LIVING_YARDANG_SPIRES * 16);
    const yA = writeLivingYardangSpireMatrices(worldA.grid, aeoA, yardangMatA);
    const yB = writeLivingYardangSpireMatrices(worldB.grid, aeoB, yardangMatB);
    expect(yA).toBe(yB);
    expect(yA).toBeGreaterThan(0);
    expect(Array.from(yardangMatA)).toEqual(Array.from(yardangMatB));

    const ribbonMatA = new Float32Array(MAX_LIVING_WIND_RIBBONS * 16);
    const ribbonMatB = new Float32Array(MAX_LIVING_WIND_RIBBONS * 16);
    const rA = writeLivingWindRibbonMatrices(aeoA, ribbonMatA);
    const rB = writeLivingWindRibbonMatrices(aeoB, ribbonMatB);
    expect(rA).toBe(rB);
    expect(rA).toBeGreaterThan(0);
    expect(Array.from(ribbonMatA)).toEqual(Array.from(ribbonMatB));
  });

  it('honors prefersReducedMotion with zero spring velocity overshoot and static transforms', () => {
    const { grid, flow, moisture, forest, atmosphere, snow, geothermal } = buildDryPlateauWindWorld();
    const aeolian = createLivingAeolianWindState(grid, { flow, targetSeedDuneCount: 8 });

    for (let i = 0; i < 20; i += 1) {
      stepLivingAeolianWind(grid, aeolian, 0.07, {
        flow,
        moisture,
        forest,
        atmosphere,
        snow,
        geothermal,
        prefersReducedMotion: true,
      });
    }

    expect(aeolian.duneVelocity.every((v) => v === 0)).toBe(true);
    expect(aeolian.yardangVelocity.every((v) => v === 0)).toBe(true);
    expect(aeolian.elapsedSimTime).toBe(0);

    const ribbonMat1 = new Float32Array(MAX_LIVING_WIND_RIBBONS * 16);
    const ribbonMat2 = new Float32Array(MAX_LIVING_WIND_RIBBONS * 16);
    const r1 = writeLivingWindRibbonMatrices(aeolian, ribbonMat1, { prefersReducedMotion: true });
    aeolian.elapsedSimTime += 7.5;
    const r2 = writeLivingWindRibbonMatrices(aeolian, ribbonMat2, { prefersReducedMotion: true });
    expect(r1).toBe(r2);
    expect(r1).toBeGreaterThan(0);
    expect(Array.from(ribbonMat1)).toEqual(Array.from(ribbonMat2));
  });

  it('tints terrain vertex colors in-place for golden dunes & wind-scoured scree without NaN', () => {
    const { grid, flow, moisture, forest, atmosphere } = buildDryPlateauWindWorld();
    const aeolian = createLivingAeolianWindState(grid, { flow, targetSeedDuneCount: 8 });
    triggerAeolianGustBurst(grid, aeolian, 0.9, { flow, moisture, forest, atmosphere });

    const geometry = createDynamicTerrainGeometry(grid);
    syncTerrainNormalsAndColors({ geometry, grid, moistureGrid: moisture.moisture });

    const tinted = applyAeolianToTerrainColors({ geometry, grid, aeolian });
    expect(tinted).toBeGreaterThan(0);

    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    const arr = colorAttr.array as Float32Array;
    for (let i = 0; i < arr.length; i += 1) {
      expect(Number.isFinite(arr[i])).toBe(true);
      expect(arr[i]).toBeGreaterThanOrEqual(0);
      expect(arr[i]).toBeLessThanOrEqual(1);
    }

    geometry.dispose();
  });

  it('preserves schemaVersion 2 snapshot round-trip, terrain storage compatibility & rejects corrupt inputs', () => {
    const { grid, flow, moisture, forest, atmosphere } = buildDryPlateauWindWorld();
    const aeolian = createLivingAeolianWindState(grid, { flow, windHeadingDeg: 135, targetSeedDuneCount: 8 });
    triggerAeolianGustBurst(grid, aeolian, 0.85, { flow, moisture, forest, atmosphere });

    const snapshot = createLivingAeolianWindSnapshot(aeolian);
    expect(snapshot.schemaVersion).toBe(LIVING_AEOLIAN_WIND_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.windHeadingDeg).toBe(135);
    expect(snapshot.totalGustBursts).toBe(1);

    const restored = createLivingAeolianWindState(grid, { seedDunes: false });
    expect(restoreLivingAeolianWindSnapshot(grid, restored, snapshot)).toBe(true);
    expect(restored.windHeadingDeg).toBe(135);
    expect(restored.totalGustBursts).toBe(1);
    expect(restored.activeDuneCount).toBeGreaterThan(0);

    // Reject invalid schema versions, wrong dimensions & malformed base64
    expect(restoreLivingAeolianWindSnapshot(grid, restored, { ...snapshot, schemaVersion: 1 })).toBe(false);
    expect(restoreLivingAeolianWindSnapshot(grid, restored, { ...snapshot, width: 99 })).toBe(false);
    expect(restoreLivingAeolianWindSnapshot(grid, restored, { ...snapshot, duneDepthB64: '!!!' })).toBe(false);

    // Verify terrain storage schemaVersion 2 round-trip stays intact
    const compressed = compressLivingTerrainGrid(grid);
    expect(compressed.schemaVersion).toBe(2);
    const decompressed = decompressLivingTerrainGrid(compressed);
    expect(decompressed.ok).toBe(true);
    expect(decompressed.grid?.width).toBe(grid.width);
  });

  it('guards non-finite inputs, builds grounded composite geometries & disposes all Three.js resources cleanly', () => {
    const { grid, flow } = buildDryPlateauWindWorld();
    const aeolian = createLivingAeolianWindState(grid, { flow, targetSeedDuneCount: 6 });

    expect(stepLivingAeolianWind(grid, aeolian, Number.NaN)).toBe(false);
    expect(stepLivingAeolianWind(grid, aeolian, -1)).toBe(false);
    expect(stepLivingAeolianWind(grid, aeolian, Number.POSITIVE_INFINITY)).toBe(false);
    expect(setLivingWindHeading(aeolian, Number.NaN)).toBe(aeolian.windHeadingDeg);
    expect(writeLivingAeolianDuneMatrices(grid, aeolian, new Float32Array(4))).toBe(0);
    expect(writeLivingYardangSpireMatrices(grid, aeolian, new Float32Array(4))).toBe(0);
    expect(writeLivingWindRibbonMatrices(aeolian, new Float32Array(4))).toBe(0);

    // Verify composite 3D geometries are valid, finite & grounded
    const duneGeo = createAeolianSandDuneGeometry();
    const yardangGeo = createWindCarvedYardangGeometry();
    const ribbonGeo = createWindRibbonStreamGeometry();

    for (const geo of [duneGeo, yardangGeo, ribbonGeo]) {
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const col = geo.getAttribute('color') as THREE.BufferAttribute;
      const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
      expect(pos.count).toBeGreaterThan(24);
      expect(col.count).toBe(pos.count);
      expect(norm.count).toBe(pos.count);
      for (let i = 0; i < pos.array.length; i += 1) {
        expect(Number.isFinite(pos.array[i])).toBe(true);
      }
      // Dunes and yardangs sit flush at y >= 0
      if (geo !== ribbonGeo) {
        for (let i = 1; i < pos.array.length; i += 3) {
          expect(pos.array[i]).toBeGreaterThanOrEqual(-1e-6);
        }
      }
    }

    const duneSpy = vi.spyOn(duneGeo, 'dispose');
    const yardangSpy = vi.spyOn(yardangGeo, 'dispose');
    const ribbonSpy = vi.spyOn(ribbonGeo, 'dispose');
    disposeLivingAeolianResources(duneGeo, yardangGeo, ribbonGeo, null, undefined);
    expect(duneSpy).toHaveBeenCalledTimes(1);
    expect(yardangSpy).toHaveBeenCalledTimes(1);
    expect(ribbonSpy).toHaveBeenCalledTimes(1);

    resetLivingAeolianWindState(aeolian);
    expect(aeolian.activeDuneCount).toBe(0);
    expect(aeolian.activeYardangCount).toBe(0);
    expect(aeolian.activeRibbonCount).toBe(0);

    disposeLivingAeolianWindState(aeolian);
    expect(sampleLivingAeolianSummary(aeolian).activeDuneCount).toBe(0);
    expect(sampleLivingAeolianSummary(null).activeDuneCount).toBe(0);
  });
});
