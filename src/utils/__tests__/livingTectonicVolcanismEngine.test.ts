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
} from '../livingWaterFlowEngine';
import { createLivingSoilMoistureState } from '../livingSoilMoistureEngine';
import { createLivingAtmosphereState } from '../livingAtmosphereLightingEngine';
import { createLivingSnowAccumulationState } from '../livingSnowAccumulationEngine';
import { createLivingGeothermalVentsState } from '../livingGeothermalVentsEngine';
import { createLivingStormAuroraState } from '../livingStormAuroraEngine';
import {
  applyVolcanismToTerrainColors,
  createLivingTectonicVolcanismState,
  createLivingVolcanicSnapshot,
  disposeLivingVolcanismResources,
  disposeLivingVolcanismState,
  LIVING_VOLCANISM_SCHEMA_VERSION,
  MAX_LIVING_LAVA_TONGUES,
  MAX_LIVING_VOLCANIC_EMBERS,
  MAX_LIVING_VOLCANIC_VENTS,
  quenchVolcanicLavaToBasalt,
  resetLivingTectonicVolcanism,
  resetLivingVolcanismState,
  restoreLivingVolcanicSnapshot,
  sampleLivingTectonicVolcanismSummary,
  setLivingTectonicVolcanismEnabled,
  stepLivingTectonicVolcanism,
  triggerVolcanicEruptionBurst,
  writeLivingLavaFlowMatrices,
  writeLivingVolcanicConeMatrices,
  writeLivingVolcanicEmberMatrices,
} from '../livingTectonicVolcanismEngine';
import {
  createMoltenLavaTongueGeometry,
  createVolcanicConeCalderaGeometry,
  createVolcanicEmberPlumeGeometry,
} from '../../components/LivingTectonicVolcanism3D';

function buildVolcanismWorld() {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 1.2,
  });

  // Sloped volcanic massif draining toward a wet eastern basin
  for (let z = 0; z < grid.height; z += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const dist = Math.hypot(x - 6, z - 7);
      const ridge = Math.max(0.6, 8.8 - dist * 0.92);
      setTerrainHeight(grid, x, z, ridge);
    }
  }
  recomputeTerrainSlopesAndSoil(grid);

  const flow = createLivingWaterFlowState(grid);
  for (let z = 4; z <= 11; z += 1) {
    for (let x = 10; x <= 14; x += 1) {
      setLivingWaterDepth(flow, x, z, 0.42);
    }
  }

  const moisture = createLivingSoilMoistureState(grid);
  const atmosphere = createLivingAtmosphereState(grid, 'amber_sunset');
  const snow = createLivingSnowAccumulationState(grid, { seedAlpineCaps: true });
  const geothermal = createLivingGeothermalVentsState(grid, {
    enabled: true,
    seedVents: true,
    flow,
    targetVentCount: 2,
  });
  const stormAurora = createLivingStormAuroraState(grid, {
    enabled: true,
    seedEffects: false,
    atmosphere,
  });

  return { grid, flow, moisture, atmosphere, snow, geothermal, stormAurora };
}

describe('livingTectonicVolcanismEngine (Phase 31)', () => {
  it('spreads molten lava downslope, quenches into basalt on water contact, melts snow, and warms geothermal & storm fields', () => {
    const { grid, flow, moisture, snow, geothermal, stormAurora } = buildVolcanismWorld();
    const volcanism = createLivingTectonicVolcanismState(grid, {
      enabled: true,
      seedVents: true,
      flow,
      geothermal,
      targetVentCount: 2,
    });

    expect(volcanism.activeVentCount).toBeGreaterThan(0);

    // Seed lava adjacent to water so cellular flow + water quenching triggers deterministically
    const shoreIdx = 7 * grid.width + 9;
    const wetIdx = 7 * grid.width + 10;
    volcanism.lavaDepth01[shoreIdx] = 0.88;
    volcanism.lavaDepth01[wetIdx] = 0.45;
    snow.snowDepth[shoreIdx] = 0.65;

    triggerVolcanicEruptionBurst(grid, volcanism, 0.94, {
      flow,
      moisture,
      snow,
      geothermal,
      stormAurora,
    });

    for (let step = 0; step < 32; step += 1) {
      stepLivingTectonicVolcanism(grid, volcanism, 0.1, {
        flow,
        moisture,
        snow,
        geothermal,
        stormAurora,
      });
    }

    const summary = sampleLivingTectonicVolcanismSummary(volcanism);
    expect(summary.enabled).toBe(true);
    expect(summary.totalEruptions).toBe(1);
    expect(summary.totalQuenchedCells).toBeGreaterThan(0);
    expect(summary.basaltCellCount).toBeGreaterThan(0);
    expect(summary.activeEmberCount).toBeGreaterThan(0);
    expect(summary.statusFa.length).toBeGreaterThan(0);
    expect(snow.snowDepth[shoreIdx]).toBeLessThan(0.65);
    expect(stormAurora.stormBoost01).toBeGreaterThan(0);

    for (let i = 0; i < volcanism.cellCount; i += 1) {
      expect(Number.isFinite(volcanism.magmaPressure01[i])).toBe(true);
      expect(volcanism.magmaPressure01[i]).toBeGreaterThanOrEqual(0);
      expect(volcanism.magmaPressure01[i]).toBeLessThanOrEqual(1);
      expect(Number.isFinite(volcanism.lavaDepth01[i])).toBe(true);
      expect(volcanism.lavaDepth01[i]).toBeGreaterThanOrEqual(0);
      expect(volcanism.lavaDepth01[i]).toBeLessThanOrEqual(1);
      expect(Number.isFinite(volcanism.basaltCrust01[i])).toBe(true);
      expect(volcanism.basaltCrust01[i]).toBeGreaterThanOrEqual(0);
      expect(volcanism.basaltCrust01[i]).toBeLessThanOrEqual(1);
    }
  });

  it('triggers eruptions preserving disabled flag, quenches lava to basalt, and resets terrain relief cleanly', () => {
    const { grid, flow, moisture, snow, geothermal, stormAurora } = buildVolcanismWorld();
    const originalHeights = Float32Array.from(grid.heights);

    const volcanism = createLivingTectonicVolcanismState(grid, {
      enabled: false,
      seedVents: true,
      flow,
      geothermal,
      targetVentCount: 2,
    });

    stepLivingTectonicVolcanism(grid, volcanism, 0.1, { flow, moisture, snow, geothermal });
    expect(volcanism.activeLavaCount).toBe(0);
    expect(volcanism.activeEmberCount).toBe(0);
    expect(sampleLivingTectonicVolcanismSummary(volcanism).statusFa).toBe('آتشفشان خفته');

    // Eruption burst preserves caller's paused `enabled` flag
    expect(
      triggerVolcanicEruptionBurst(grid, volcanism, 0.92, {
        flow,
        moisture,
        snow,
        geothermal,
        stormAurora,
      }),
    ).toBe(true);
    expect(volcanism.enabled).toBe(false);
    expect(volcanism.totalEruptions).toBe(1);
    expect(volcanism.heightRevision).toBeGreaterThan(0);

    // Enable, quench lava to basalt, verify zero active molten lava
    expect(setLivingTectonicVolcanismEnabled(volcanism, true)).toBe(true);
    const quenched = quenchVolcanicLavaToBasalt(grid, volcanism);
    expect(quenched).toBeGreaterThan(0);
    expect(volcanism.activeLavaCellCount).toBe(0);
    expect(volcanism.basaltCellCount).toBeGreaterThan(0);

    // Reset restores baseline relief & clears eruption counters
    expect(
      resetLivingTectonicVolcanism(grid, volcanism, {
        seedVents: false,
        flow,
        geothermal,
      }),
    ).toBe(true);
    expect(volcanism.totalEruptions).toBe(0);
    expect(volcanism.totalQuenchedCells).toBe(0);
    expect(volcanism.activeVentCount).toBe(0);
    expect(Array.from(grid.heights)).toEqual(Array.from(originalHeights));
  });

  it('produces bit-identical deterministic magma/lava/basalt fields and instanced matrices across runs', () => {
    const worldA = buildVolcanismWorld();
    const worldB = buildVolcanismWorld();

    const stateA = createLivingTectonicVolcanismState(worldA.grid, {
      flow: worldA.flow,
      geothermal: worldA.geothermal,
      targetVentCount: 2,
    });
    const stateB = createLivingTectonicVolcanismState(worldB.grid, {
      flow: worldB.flow,
      geothermal: worldB.geothermal,
      targetVentCount: 2,
    });

    triggerVolcanicEruptionBurst(worldA.grid, stateA, 0.9, {
      flow: worldA.flow,
      snow: worldA.snow,
      geothermal: worldA.geothermal,
    });
    triggerVolcanicEruptionBurst(worldB.grid, stateB, 0.9, {
      flow: worldB.flow,
      snow: worldB.snow,
      geothermal: worldB.geothermal,
    });

    for (let i = 0; i < 20; i += 1) {
      stepLivingTectonicVolcanism(worldA.grid, stateA, 0.08, {
        flow: worldA.flow,
        moisture: worldA.moisture,
        snow: worldA.snow,
        geothermal: worldA.geothermal,
      });
      stepLivingTectonicVolcanism(worldB.grid, stateB, 0.08, {
        flow: worldB.flow,
        moisture: worldB.moisture,
        snow: worldB.snow,
        geothermal: worldB.geothermal,
      });
    }

    expect(Array.from(stateA.magmaPressure01)).toEqual(Array.from(stateB.magmaPressure01));
    expect(Array.from(stateA.lavaDepth01)).toEqual(Array.from(stateB.lavaDepth01));
    expect(Array.from(stateA.basaltCrust01)).toEqual(Array.from(stateB.basaltCrust01));

    const coneMatA = new Float32Array(MAX_LIVING_VOLCANIC_VENTS * 16);
    const coneMatB = new Float32Array(MAX_LIVING_VOLCANIC_VENTS * 16);
    const cA = writeLivingVolcanicConeMatrices(worldA.grid, stateA, coneMatA);
    const cB = writeLivingVolcanicConeMatrices(worldB.grid, stateB, coneMatB);
    expect(cA).toBe(cB);
    expect(cA).toBeGreaterThan(0);
    expect(Array.from(coneMatA)).toEqual(Array.from(coneMatB));

    const lavaMatA = new Float32Array(MAX_LIVING_LAVA_TONGUES * 16);
    const lavaMatB = new Float32Array(MAX_LIVING_LAVA_TONGUES * 16);
    const lA = writeLivingLavaFlowMatrices(worldA.grid, stateA, lavaMatA);
    const lB = writeLivingLavaFlowMatrices(worldB.grid, stateB, lavaMatB);
    expect(lA).toBe(lB);
    expect(lA).toBeGreaterThan(0);
    expect(Array.from(lavaMatA)).toEqual(Array.from(lavaMatB));

    const emberMatA = new Float32Array(MAX_LIVING_VOLCANIC_EMBERS * 16);
    const emberMatB = new Float32Array(MAX_LIVING_VOLCANIC_EMBERS * 16);
    const eA = writeLivingVolcanicEmberMatrices(stateA, emberMatA);
    const eB = writeLivingVolcanicEmberMatrices(stateB, emberMatB);
    expect(eA).toBe(eB);
    expect(eA).toBeGreaterThan(0);
    expect(Array.from(emberMatA)).toEqual(Array.from(emberMatB));
  });

  it('honors prefersReducedMotion with zero spring velocity, frozen sim time, and static transforms', () => {
    const { grid, flow, moisture, snow, geothermal } = buildVolcanismWorld();
    const volcanism = createLivingTectonicVolcanismState(grid, {
      flow,
      geothermal,
      targetVentCount: 2,
    });

    triggerVolcanicEruptionBurst(grid, volcanism, 0.9, {
      flow,
      snow,
      geothermal,
      prefersReducedMotion: true,
    });

    for (let i = 0; i < 16; i += 1) {
      stepLivingTectonicVolcanism(grid, volcanism, 0.08, {
        flow,
        moisture,
        snow,
        geothermal,
        prefersReducedMotion: true,
      });
    }

    expect(volcanism.lavaVelocity.every((v) => v === 0)).toBe(true);
    expect(volcanism.elapsedSimTime).toBe(0);

    const coneMat1 = new Float32Array(MAX_LIVING_VOLCANIC_VENTS * 16);
    const coneMat2 = new Float32Array(MAX_LIVING_VOLCANIC_VENTS * 16);
    const lavaMat1 = new Float32Array(MAX_LIVING_LAVA_TONGUES * 16);
    const lavaMat2 = new Float32Array(MAX_LIVING_LAVA_TONGUES * 16);
    const emberMat1 = new Float32Array(MAX_LIVING_VOLCANIC_EMBERS * 16);
    const emberMat2 = new Float32Array(MAX_LIVING_VOLCANIC_EMBERS * 16);

    const c1 = writeLivingVolcanicConeMatrices(grid, volcanism, coneMat1, {
      prefersReducedMotion: true,
    });
    const l1 = writeLivingLavaFlowMatrices(grid, volcanism, lavaMat1, {
      prefersReducedMotion: true,
    });
    const e1 = writeLivingVolcanicEmberMatrices(volcanism, emberMat1, {
      prefersReducedMotion: true,
    });

    volcanism.elapsedSimTime += 9.5;

    const c2 = writeLivingVolcanicConeMatrices(grid, volcanism, coneMat2, {
      prefersReducedMotion: true,
    });
    const l2 = writeLivingLavaFlowMatrices(grid, volcanism, lavaMat2, {
      prefersReducedMotion: true,
    });
    const e2 = writeLivingVolcanicEmberMatrices(volcanism, emberMat2, {
      prefersReducedMotion: true,
    });

    expect(c1).toBe(c2);
    expect(l1).toBe(l2);
    expect(e1).toBe(e2);
    expect(c1).toBeGreaterThan(0);
    expect(l1).toBeGreaterThan(0);
    expect(e1).toBeGreaterThan(0);
    expect(Array.from(coneMat1)).toEqual(Array.from(coneMat2));
    expect(Array.from(lavaMat1)).toEqual(Array.from(lavaMat2));
    expect(Array.from(emberMat1)).toEqual(Array.from(emberMat2));
  });

  it('tints terrain vertex colors in-place for cooled basalt crust & magma veins without NaN', () => {
    const { grid, flow, moisture, geothermal } = buildVolcanismWorld();
    const volcanism = createLivingTectonicVolcanismState(grid, {
      flow,
      geothermal,
      targetVentCount: 2,
    });
    triggerVolcanicEruptionBurst(grid, volcanism, 0.94, { flow, geothermal });

    const geometry = createDynamicTerrainGeometry(grid);
    syncTerrainNormalsAndColors({ geometry, grid, moistureGrid: moisture.moisture });

    const tinted = applyVolcanismToTerrainColors({ geometry, grid, volcanism });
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

  it('preserves schemaVersion 2 snapshot round-trip, terrain storage compatibility & rejects corrupt payloads', () => {
    const { grid, flow, geothermal } = buildVolcanismWorld();
    const volcanism = createLivingTectonicVolcanismState(grid, {
      flow,
      geothermal,
      targetVentCount: 2,
    });
    triggerVolcanicEruptionBurst(grid, volcanism, 0.9, { flow, geothermal });
    stepLivingTectonicVolcanism(grid, volcanism, 0.1, { flow, geothermal });

    const snapshot = createLivingVolcanicSnapshot(volcanism);
    expect(snapshot.schemaVersion).toBe(LIVING_VOLCANISM_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.totalEruptions).toBe(1);

    const restored = createLivingTectonicVolcanismState(grid, { seedVents: false });
    expect(restoreLivingVolcanicSnapshot(grid, restored, snapshot)).toBe(true);
    expect(restored.totalEruptions).toBe(1);
    expect(restored.activeLavaCellCount).toBeGreaterThan(0);
    expect(restored.basaltCellCount).toBeGreaterThan(0);

    expect(
      restoreLivingVolcanicSnapshot(grid, restored, { ...snapshot, schemaVersion: 1 }),
    ).toBe(false);
    expect(restoreLivingVolcanicSnapshot(grid, restored, { ...snapshot, width: 99 })).toBe(false);
    expect(
      restoreLivingVolcanicSnapshot(grid, restored, {
        ...snapshot,
        lavaDepthB64: '!!!invalid',
      }),
    ).toBe(false);

    // Terrain storage schemaVersion 2 remains fully compatible
    const compressed = compressLivingTerrainGrid(grid);
    expect(compressed.schemaVersion).toBe(2);
    const decompressed = decompressLivingTerrainGrid(compressed);
    expect(decompressed.ok).toBe(true);
    expect(decompressed.grid?.width).toBe(grid.width);
  });

  it('guards non-finite inputs, builds grounded composite geometries & disposes all Three.js resources cleanly', () => {
    const { grid, flow, geothermal } = buildVolcanismWorld();
    const volcanism = createLivingTectonicVolcanismState(grid, {
      flow,
      geothermal,
      targetVentCount: 2,
    });

    expect(stepLivingTectonicVolcanism(grid, volcanism, Number.NaN)).toBe(false);
    expect(stepLivingTectonicVolcanism(grid, volcanism, -0.4)).toBe(false);
    expect(stepLivingTectonicVolcanism(grid, volcanism, Number.POSITIVE_INFINITY)).toBe(false);
    expect(writeLivingVolcanicConeMatrices(grid, volcanism, new Float32Array(4))).toBe(0);
    expect(writeLivingLavaFlowMatrices(grid, volcanism, new Float32Array(4))).toBe(0);
    expect(writeLivingVolcanicEmberMatrices(volcanism, new Float32Array(4))).toBe(0);

    const coneGeo = createVolcanicConeCalderaGeometry();
    const lavaGeo = createMoltenLavaTongueGeometry();
    const emberGeo = createVolcanicEmberPlumeGeometry();

    for (const geo of [coneGeo, lavaGeo, emberGeo]) {
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const col = geo.getAttribute('color') as THREE.BufferAttribute;
      const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
      expect(pos.count).toBeGreaterThan(24);
      expect(col.count).toBe(pos.count);
      expect(norm.count).toBe(pos.count);
      for (let i = 0; i < pos.array.length; i += 1) {
        expect(Number.isFinite(pos.array[i])).toBe(true);
      }
      // Every vertex sits grounded at y >= 0
      for (let i = 1; i < pos.array.length; i += 3) {
        expect(pos.array[i]).toBeGreaterThanOrEqual(-1e-6);
      }
    }

    const coneSpy = vi.spyOn(coneGeo, 'dispose');
    const lavaSpy = vi.spyOn(lavaGeo, 'dispose');
    const emberSpy = vi.spyOn(emberGeo, 'dispose');
    disposeLivingVolcanismResources(coneGeo, lavaGeo, emberGeo, null, undefined);
    expect(coneSpy).toHaveBeenCalledTimes(1);
    expect(lavaSpy).toHaveBeenCalledTimes(1);
    expect(emberSpy).toHaveBeenCalledTimes(1);

    resetLivingVolcanismState(volcanism);
    expect(volcanism.activeVentCount).toBe(0);
    expect(volcanism.activeLavaCount).toBe(0);
    expect(volcanism.activeEmberCount).toBe(0);

    disposeLivingVolcanismState(volcanism);
    expect(sampleLivingTectonicVolcanismSummary(volcanism).activeVentCount).toBe(0);
    expect(sampleLivingTectonicVolcanismSummary(null).activeVentCount).toBe(0);
  });
});
