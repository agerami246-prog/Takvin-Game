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
  stepLivingWaterFlow,
} from '../livingWaterFlowEngine';
import { createLivingSoilMoistureState } from '../livingSoilMoistureEngine';
import {
  createLivingAtmosphereState,
  setLivingAtmospherePreset,
  stepLivingAtmosphere,
} from '../livingAtmosphereLightingEngine';
import {
  applySnowfallBurst,
  applySnowpackToTerrainColors,
  createLivingSnowAccumulationSnapshot,
  createLivingSnowAccumulationState,
  disposeLivingSnowAccumulationResources,
  disposeLivingSnowAccumulationState,
  LIVING_SNOW_ACCUMULATION_SCHEMA_VERSION,
  MAX_LIVING_FROST_CRYSTALS,
  MAX_LIVING_SNOWDRIFTS,
  resetLivingSnowAccumulationState,
  restoreLivingSnowAccumulationSnapshot,
  sampleLivingSnowAccumulationSummary,
  stepLivingSnowAccumulation,
  triggerWarmThawBurst,
  writeLivingFrostCrystalMatrices,
  writeLivingSnowdriftMatrices,
} from '../livingSnowAccumulationEngine';
import {
  createFrostCrystalGeometry,
  createSnowdriftMoundGeometry,
} from '../../components/LivingSnowAccumulation3D';

function buildAlpineValleyWorld() {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 2.0,
  });

  // High alpine flat terrace (x: 2..6, z: 2..6) at elevation 10.2
  for (let z = 2; z <= 6; z += 1) {
    for (let x = 2; x <= 6; x += 1) {
      setTerrainHeight(grid, x, z, 10.2);
    }
  }
  // Mid plateau (x: 8..13, z: 2..7) at elevation 5.0
  for (let z = 2; z <= 7; z += 1) {
    for (let x = 8; x <= 13; x += 1) {
      setTerrainHeight(grid, x, z, 5.0);
    }
  }
  recomputeTerrainSlopesAndSoil(grid);

  const flow = createLivingWaterFlowState(grid);
  setLivingWaterSource(flow, 11, 11, 0.5);
  setLivingWaterDepth(flow, 11, 11, 0.35);
  setLivingWaterDepth(flow, 12, 11, 0.06);
  for (let i = 0; i < 6; i += 1) {
    stepLivingWaterFlow(grid, flow, 0.08);
  }

  const moisture = createLivingSoilMoistureState(grid);
  const atmosphere = createLivingAtmosphereState(grid, 'snowy_night');
  return { grid, flow, moisture, atmosphere };
}

describe('livingSnowAccumulationEngine (Phase 25)', () => {
  it('accumulates snowpack during snowy_night, sheds steep cliffs, and forms snowdrifts & frost crystals', () => {
    const { grid, flow, moisture, atmosphere } = buildAlpineValleyWorld();
    const snow = createLivingSnowAccumulationState(grid);

    for (let i = 0; i < 45; i += 1) {
      stepLivingAtmosphere(grid, atmosphere, 0.08, { moisture });
      stepLivingSnowAccumulation(grid, atmosphere, snow, 0.08, { flow, moisture });
    }

    const summary = sampleLivingSnowAccumulationSummary(snow);
    expect(summary.snowCoveragePercent).toBeGreaterThan(25);
    expect(summary.averageSnowDepth01).toBeGreaterThan(0.15);
    expect(summary.activeDriftCount).toBeGreaterThan(0);
    expect(summary.activeCrystalCount).toBeGreaterThan(0);

    // High flat alpine plateau holds deeper snow than lower flat valley floor
    const highFlatIdx = 4 * grid.width + 4;
    const lowFlatIdx = 12 * grid.width + 2;
    expect(snow.snowDepth[highFlatIdx]).toBeGreaterThan(snow.snowDepth[lowFlatIdx]);

    // Steep cliff edge next to the alpine terrace sheds snow compared to the flat terrace center
    const cliffIdx = 4 * grid.width + 7;
    expect(grid.slopes[cliffIdx]).toBeGreaterThan(0.8);
    expect(snow.snowDepth[cliffIdx]).toBeLessThan(snow.snowDepth[highFlatIdx] * 0.25);
  });

  it('couples spring snowmelt under golden_day directly into soil moisture and meltwater runoff', () => {
    const { grid, flow, moisture, atmosphere } = buildAlpineValleyWorld();
    const snow = createLivingSnowAccumulationState(grid);

    expect(applySnowfallBurst(grid, snow, 0.9, flow)).toBe(true);
    const beforeSnowAvg =
      snow.snowDepth.reduce((acc, v) => acc + v, 0) / snow.cellCount;
    const beforeMoistureSum = moisture.moisture.reduce((acc, v) => acc + v, 0);
    const beforeWaterSum = flow.waterDepth.reduce((acc, v) => acc + v, 0);

    // Switch immediately to warm golden day
    setLivingAtmospherePreset(atmosphere, 'golden_day', { immediate: true });

    for (let i = 0; i < 40; i += 1) {
      stepLivingAtmosphere(grid, atmosphere, 0.08, { moisture });
      stepLivingSnowAccumulation(grid, atmosphere, snow, 0.08, { flow, moisture });
    }

    const afterSnowAvg =
      snow.snowDepth.reduce((acc, v) => acc + v, 0) / snow.cellCount;
    const afterMoistureSum = moisture.moisture.reduce((acc, v) => acc + v, 0);
    const afterWaterSum = flow.waterDepth.reduce((acc, v) => acc + v, 0);
    const summary = sampleLivingSnowAccumulationSummary(snow);

    expect(afterSnowAvg).toBeLessThan(beforeSnowAvg);
    expect(afterMoistureSum).toBeGreaterThan(beforeMoistureSum);
    expect(afterWaterSum).toBeGreaterThan(beforeWaterSum);
    expect(summary.totalMeltRunoffVolume).toBeGreaterThan(1);

    // Triggering warm thaw burst melts remaining snow and releases immediate runoff
    const burstRunoff = triggerWarmThawBurst(snow, 0.65, { moisture, flow });
    expect(burstRunoff).toBeGreaterThan(0);
    expect(sampleLivingSnowAccumulationSummary(snow).isMelting).toBe(true);
  });

  it('produces bit-identical deterministic snowpack and instanced matrices across independent runs', () => {
    const worldA = buildAlpineValleyWorld();
    const worldB = buildAlpineValleyWorld();
    const snowA = createLivingSnowAccumulationState(worldA.grid, { seedAlpineCaps: true });
    const snowB = createLivingSnowAccumulationState(worldB.grid, { seedAlpineCaps: true });

    for (let i = 0; i < 30; i += 1) {
      stepLivingSnowAccumulation(worldA.grid, worldA.atmosphere, snowA, 0.06, {
        flow: worldA.flow,
        moisture: worldA.moisture,
      });
      stepLivingSnowAccumulation(worldB.grid, worldB.atmosphere, snowB, 0.06, {
        flow: worldB.flow,
        moisture: worldB.moisture,
      });
    }

    const driftMatA = new Float32Array(MAX_LIVING_SNOWDRIFTS * 16);
    const driftMatB = new Float32Array(MAX_LIVING_SNOWDRIFTS * 16);
    const driftCountA = writeLivingSnowdriftMatrices(worldA.grid, snowA, driftMatA);
    const driftCountB = writeLivingSnowdriftMatrices(worldB.grid, snowB, driftMatB);

    expect(driftCountA).toBe(driftCountB);
    expect(driftCountA).toBeGreaterThan(0);
    expect(Array.from(driftMatA)).toEqual(Array.from(driftMatB));

    const crystalMatA = new Float32Array(MAX_LIVING_FROST_CRYSTALS * 16);
    const crystalMatB = new Float32Array(MAX_LIVING_FROST_CRYSTALS * 16);
    const crystalCountA = writeLivingFrostCrystalMatrices(worldA.grid, snowA, crystalMatA);
    const crystalCountB = writeLivingFrostCrystalMatrices(worldB.grid, snowB, crystalMatB);

    expect(crystalCountA).toBe(crystalCountB);
    expect(crystalCountA).toBeGreaterThan(0);
    expect(Array.from(crystalMatA)).toEqual(Array.from(crystalMatB));
  });

  it('honors prefersReducedMotion with zero spring velocity overshoot and static crystal shimmer', () => {
    const { grid, flow, moisture, atmosphere } = buildAlpineValleyWorld();
    const snow = createLivingSnowAccumulationState(grid);
    applySnowfallBurst(grid, snow, 0.85, flow);

    for (let i = 0; i < 15; i += 1) {
      stepLivingSnowAccumulation(grid, atmosphere, snow, 0.06, {
        flow,
        moisture,
        prefersReducedMotion: true,
      });
    }

    // Spring velocities stay cleanly zeroed under prefersReducedMotion
    expect(snow.driftVelocity.every((v) => v === 0)).toBe(true);

    const crystalMat1 = new Float32Array(MAX_LIVING_FROST_CRYSTALS * 16);
    const crystalMat2 = new Float32Array(MAX_LIVING_FROST_CRYSTALS * 16);
    const count1 = writeLivingFrostCrystalMatrices(grid, snow, crystalMat1, {
      prefersReducedMotion: true,
    });
    snow.elapsedSimTime += 3.7;
    const count2 = writeLivingFrostCrystalMatrices(grid, snow, crystalMat2, {
      prefersReducedMotion: true,
    });

    expect(count1).toBe(count2);
    expect(count1).toBeGreaterThan(0);
    expect(Array.from(crystalMat1)).toEqual(Array.from(crystalMat2));
  });

  it('tints terrain vertex colors in-place without mutating soilTypes or breaking schemaVersion 2 terrain saves', () => {
    const { grid, flow } = buildAlpineValleyWorld();
    const originalSoilTypes = Uint8Array.from(grid.soilTypes);
    const snow = createLivingSnowAccumulationState(grid);
    applySnowfallBurst(grid, snow, 0.9, flow);

    const geometry = createDynamicTerrainGeometry(grid);
    syncTerrainNormalsAndColors({ geometry, grid });
    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    const highFlatIdx = 4 * grid.width + 4;
    const beforeB = colorAttr.array[highFlatIdx * 3 + 2];

    const tintedCount = applySnowpackToTerrainColors({ geometry, grid, snow });
    const afterB = colorAttr.array[highFlatIdx * 3 + 2];

    expect(tintedCount).toBeGreaterThan(0);
    expect(afterB).toBeGreaterThan(beforeB);
    expect(Array.from(grid.soilTypes)).toEqual(Array.from(originalSoilTypes));

    // Verify terrain storage schemaVersion 2 remains 100% intact
    const compressed = compressLivingTerrainGrid(grid);
    expect(compressed.schemaVersion).toBe(2);
    const restored = decompressLivingTerrainGrid(compressed);
    expect(restored.ok).toBe(true);
    expect(restored.grid?.width).toBe(grid.width);

    geometry.dispose();
  });

  it('guards non-finite deltas, mismatched grids, null states, and undersized buffers', () => {
    const { grid, atmosphere } = buildAlpineValleyWorld();
    const otherGrid = createLivingTerrainGrid({ width: 8, height: 8 });
    const snow = createLivingSnowAccumulationState(grid);

    expect(stepLivingSnowAccumulation(grid, atmosphere, snow, Number.NaN)).toBe(false);
    expect(stepLivingSnowAccumulation(grid, atmosphere, snow, -0.05)).toBe(false);
    expect(stepLivingSnowAccumulation(grid, atmosphere, snow, 0)).toBe(false);
    expect(stepLivingSnowAccumulation(grid, atmosphere, snow, Number.POSITIVE_INFINITY)).toBe(false);
    expect(stepLivingSnowAccumulation(otherGrid, atmosphere, snow, 0.05)).toBe(false);

    expect(applySnowfallBurst(otherGrid, snow, 0.8)).toBe(false);
    expect(applySnowfallBurst(grid, snow, Number.NaN)).toBe(false);
    expect(triggerWarmThawBurst(null, 0.5)).toBe(0);
    expect(sampleLivingSnowAccumulationSummary(null).snowCoveragePercent).toBe(0);

    expect(writeLivingSnowdriftMatrices(grid, snow, new Float32Array(8))).toBe(0);
    expect(writeLivingFrostCrystalMatrices(grid, snow, new Float32Array(4))).toBe(0);
    expect(writeLivingSnowdriftMatrices(otherGrid, snow, new Float32Array(64))).toBe(0);
  });

  it('round-trips schemaVersion 2 snapshots safely and rejects invalid/mismatched payloads', () => {
    const { grid, flow, atmosphere, moisture } = buildAlpineValleyWorld();
    const snow = createLivingSnowAccumulationState(grid);
    applySnowfallBurst(grid, snow, 0.85, flow);
    stepLivingSnowAccumulation(grid, atmosphere, snow, 0.08, { flow, moisture });
    snow.totalMeltRunoffVolume = 4.25;

    const snapshot = createLivingSnowAccumulationSnapshot(snow);
    expect(snapshot.schemaVersion).toBe(LIVING_SNOW_ACCUMULATION_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.width).toBe(grid.width);
    expect(snapshot.height).toBe(grid.height);
    expect(snapshot.snowDepthB64.length).toBeGreaterThan(0);

    const restored = createLivingSnowAccumulationState(grid);
    expect(restoreLivingSnowAccumulationSnapshot(restored, snapshot)).toBe(true);
    expect(restored.totalMeltRunoffVolume).toBeCloseTo(4.25, 4);
    expect(restored.snowDepth[4 * grid.width + 4]).toBeCloseTo(
      snow.snowDepth[4 * grid.width + 4],
      2,
    );

    // Rejects mismatched schema version, mismatched dimensions, or corrupted base64
    expect(restoreLivingSnowAccumulationSnapshot(restored, { schemaVersion: 1 })).toBe(false);
    expect(
      restoreLivingSnowAccumulationSnapshot(restored, {
        schemaVersion: 2,
        width: 8,
        height: 8,
      }),
    ).toBe(false);
    expect(
      restoreLivingSnowAccumulationSnapshot(restored, {
        schemaVersion: 2,
        width: grid.width,
        height: grid.height,
        snowDepthB64: '!!!not-valid-base64!!!',
      }),
    ).toBe(false);
    expect(restoreLivingSnowAccumulationSnapshot(restored, null)).toBe(false);
  });

  it('builds grounded composite 3D geometries and disposes all Three.js resources & state cleanly', () => {
    const { grid, flow, atmosphere, moisture } = buildAlpineValleyWorld();
    const driftGeo = createSnowdriftMoundGeometry();
    const crystalGeo = createFrostCrystalGeometry();

    for (const geo of [driftGeo, crystalGeo]) {
      const posAttr = geo.getAttribute('position');
      const colorAttr = geo.getAttribute('color');
      expect(posAttr).toBeDefined();
      expect(colorAttr).toBeDefined();
      expect(posAttr.count).toBeGreaterThan(12);
      expect(geo.boundingSphere).not.toBeNull();
      expect(Number.isFinite(geo.boundingSphere?.radius)).toBe(true);
      // Verify bottom-center grounding: minimum Y >= 0 so nothing hangs below ground pivot
      geo.computeBoundingBox();
      expect(geo.boundingBox).not.toBeNull();
      expect(geo.boundingBox!.min.y).toBeGreaterThanOrEqual(-1e-5);
    }

    const matA = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    const matB = new THREE.MeshStandardMaterial({ color: '#bae6fd' });

    const disposeSpies = [
      vi.spyOn(driftGeo, 'dispose'),
      vi.spyOn(crystalGeo, 'dispose'),
      vi.spyOn(matA, 'dispose'),
      vi.spyOn(matB, 'dispose'),
    ];

    disposeLivingSnowAccumulationResources(driftGeo, crystalGeo, matA, matB, null, undefined);
    for (const spy of disposeSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }

    const snow = createLivingSnowAccumulationState(grid);
    applySnowfallBurst(grid, snow, 0.85, flow);
    stepLivingSnowAccumulation(grid, atmosphere, snow, 0.08, { flow, moisture });
    expect(snow.activeDriftCount).toBeGreaterThan(0);

    resetLivingSnowAccumulationState(snow);
    expect(snow.activeDriftCount).toBe(0);
    expect(snow.tick).toBe(0);

    disposeLivingSnowAccumulationState(snow);
    expect(snow.activeCrystalCount).toBe(0);
    expect(snow.snowDepth.every((v) => v === 0)).toBe(true);
  });
});
