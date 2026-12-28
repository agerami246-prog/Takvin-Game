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
import { createLivingHydraulicErosionState } from '../livingHydraulicErosionEngine';
import { createLivingGeothermalVentsState } from '../livingGeothermalVentsEngine';
import { createLivingStormAuroraState } from '../livingStormAuroraEngine';
import { createLivingTectonicVolcanismState } from '../livingTectonicVolcanismEngine';
import {
  applyCrystalGeodesToTerrainColors,
  createLivingCrystalGeodeSnapshot,
  createLivingCrystalGeodeState,
  disposeLivingCrystalGeodeResources,
  disposeLivingCrystalGeodeState,
  LIVING_CRYSTAL_GEODE_SCHEMA_VERSION,
  MAX_LIVING_CRYSTAL_CLUSTERS,
  MAX_LIVING_CRYSTAL_MOTES,
  MAX_LIVING_GEODE_BOWLS,
  pruneCrystalGrowth,
  resetLivingCrystalGeodes,
  resetLivingCrystalGeodeState,
  restoreLivingCrystalGeodeSnapshot,
  sampleLivingCrystalGeodeSummary,
  setLivingCrystalGeodesEnabled,
  stepLivingCrystalGeodes,
  triggerCrystalResonanceSurge,
  writeLivingCrystalClusterMatrices,
  writeLivingCrystalMoteMatrices,
  writeLivingGeodeBowlMatrices,
} from '../livingCrystalGeodeEngine';
import {
  createCrystalResonanceMoteGeometry,
  createCrystalSpireClusterGeometry,
  createGeodeBowlGeometry,
} from '../../components/LivingCrystalGeode3D';

function buildCrystalGeodeWorld() {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 1.4,
  });

  // High central ridge descending to rocky cliffs and mineral basin
  for (let z = 0; z < grid.height; z += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const dist = Math.hypot(x - 7, z - 7);
      const ridge = Math.max(0.8, 8.6 - dist * 0.85);
      setTerrainHeight(grid, x, z, ridge);
    }
  }
  recomputeTerrainSlopesAndSoil(grid);

  const flow = createLivingWaterFlowState(grid);
  for (let z = 5; z <= 10; z += 1) {
    for (let x = 11; x <= 14; x += 1) {
      setLivingWaterDepth(flow, x, z, 0.35);
    }
  }

  const moisture = createLivingSoilMoistureState(grid);
  const atmosphere = createLivingAtmosphereState(grid, 'snowy_night');
  const erosion = createLivingHydraulicErosionState(grid, { enabled: true });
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
  const volcanism = createLivingTectonicVolcanismState(grid, {
    enabled: true,
    seedVents: true,
    flow,
    geothermal,
    targetVentCount: 2,
  });

  return {
    grid,
    flow,
    moisture,
    atmosphere,
    erosion,
    geothermal,
    stormAurora,
    volcanism,
  };
}

describe('livingCrystalGeodeEngine (Phase 32)', () => {
  it('nucleates mineral veins from basalt, geothermal crust, fulgurite & rock, melts in lava, and boosts moisture during resonance surge', () => {
    const {
      grid,
      moisture,
      atmosphere,
      erosion,
      geothermal,
      stormAurora,
      volcanism,
    } = buildCrystalGeodeWorld();

    const crystalGeode = createLivingCrystalGeodeState(grid, {
      enabled: true,
      seedGeodes: true,
      erosion,
      geothermal,
      stormAurora,
      volcanism,
      targetGeodeCount: 3,
    });

    expect(crystalGeode.activeGeodeCount).toBeGreaterThan(0);

    // Seed mineral precursors at a cool cell (basalt + fulgurite + geothermal + exposed rock)
    const mineralIdx = 4 * grid.width + 4;
    volcanism.basaltCrust01[mineralIdx] = 0.85;
    volcanism.lavaDepth01[mineralIdx] = 0;
    geothermal.mineralCrust01[mineralIdx] = 0.78;
    geothermal.heatField01[mineralIdx] = 0.6;
    stormAurora.fulguriteCrust01[mineralIdx] = 0.82;
    stormAurora.auroraGlow01[mineralIdx] = 0.9;
    erosion.carvedDepth[mineralIdx] = 0.7;
    moisture.moisture[mineralIdx] = 0.1;

    // Seed crystal growth on an active molten lava cell to verify melting
    const lavaIdx = 6 * grid.width + 6;
    volcanism.lavaDepth01[lavaIdx] = 0.92;
    crystalGeode.crystalGrowth01[lavaIdx] = 0.84;
    crystalGeode.resonanceCharge01[lavaIdx] = 0.75;

    triggerCrystalResonanceSurge(grid, crystalGeode, 0.92, {
      moisture,
      atmosphere,
      erosion,
      geothermal,
      stormAurora,
      volcanism,
    });

    for (let step = 0; step < 28; step += 1) {
      stepLivingCrystalGeodes(grid, crystalGeode, 0.1, {
        moisture,
        atmosphere,
        erosion,
        geothermal,
        stormAurora,
        volcanism,
      });
    }

    expect(crystalGeode.mineralRichness01[mineralIdx]).toBeGreaterThan(0.2);
    expect(crystalGeode.crystalGrowth01[mineralIdx]).toBeGreaterThan(0.15);
    expect(moisture.moisture[mineralIdx]).toBeGreaterThan(0.1);
    expect(crystalGeode.crystalGrowth01[lavaIdx]).toBeLessThan(0.84);

    const summary = sampleLivingCrystalGeodeSummary(crystalGeode);
    expect(summary.enabled).toBe(true);
    expect(summary.totalResonanceSurges).toBe(1);
    expect(summary.activeGeodeCount).toBeGreaterThan(0);
    expect(summary.activeClusterCount).toBeGreaterThan(0);
    expect(summary.activeMoteCount).toBeGreaterThan(0);
    expect(summary.mineralCellCount).toBeGreaterThan(0);
    expect(summary.crystalCellCount).toBeGreaterThan(0);
    expect(summary.statusFa.length).toBeGreaterThan(0);

    for (let i = 0; i < crystalGeode.cellCount; i += 1) {
      expect(Number.isFinite(crystalGeode.mineralRichness01[i])).toBe(true);
      expect(crystalGeode.mineralRichness01[i]).toBeGreaterThanOrEqual(0);
      expect(crystalGeode.mineralRichness01[i]).toBeLessThanOrEqual(1);
      expect(Number.isFinite(crystalGeode.crystalGrowth01[i])).toBe(true);
      expect(crystalGeode.crystalGrowth01[i]).toBeGreaterThanOrEqual(0);
      expect(crystalGeode.crystalGrowth01[i]).toBeLessThanOrEqual(1);
      expect(Number.isFinite(crystalGeode.resonanceCharge01[i])).toBe(true);
      expect(crystalGeode.resonanceCharge01[i]).toBeGreaterThanOrEqual(0);
      expect(crystalGeode.resonanceCharge01[i]).toBeLessThanOrEqual(1);
    }
  });

  it('preserves disabled flag on resonance surge, harvests spires on prune without wiping minerals, and resets cleanly', () => {
    const {
      grid,
      moisture,
      atmosphere,
      erosion,
      geothermal,
      stormAurora,
      volcanism,
    } = buildCrystalGeodeWorld();

    const crystalGeode = createLivingCrystalGeodeState(grid, {
      enabled: false,
      seedGeodes: true,
      erosion,
      geothermal,
      stormAurora,
      volcanism,
      targetGeodeCount: 3,
    });

    stepLivingCrystalGeodes(grid, crystalGeode, 0.1, {
      moisture,
      atmosphere,
      erosion,
      geothermal,
      stormAurora,
      volcanism,
    });
    expect(crystalGeode.activeClusterCount).toBe(0);
    expect(crystalGeode.activeMoteCount).toBe(0);
    expect(sampleLivingCrystalGeodeSummary(crystalGeode).statusFa).toBe('رشد بلور متوقف');

    // Surge preserves caller's paused `enabled` flag
    expect(
      triggerCrystalResonanceSurge(grid, crystalGeode, 0.9, {
        moisture,
        atmosphere,
        erosion,
        geothermal,
        stormAurora,
        volcanism,
      }),
    ).toBe(true);
    expect(crystalGeode.enabled).toBe(false);
    expect(crystalGeode.totalResonanceSurges).toBe(1);
    expect(crystalGeode.activeClusterCount).toBe(0);

    // Enable, verify clusters appear, then prune growth without erasing mineral veins
    expect(setLivingCrystalGeodesEnabled(crystalGeode, true)).toBe(true);
    stepLivingCrystalGeodes(grid, crystalGeode, 0.1, {
      moisture,
      atmosphere,
      erosion,
      geothermal,
      stormAurora,
      volcanism,
    });
    expect(crystalGeode.activeClusterCount).toBeGreaterThan(0);

    const pruned = pruneCrystalGrowth(grid, crystalGeode);
    expect(pruned).toBeGreaterThan(0);
    expect(crystalGeode.crystalCellCount).toBe(0);
    expect(crystalGeode.activeClusterCount).toBe(0);
    expect(crystalGeode.mineralCellCount).toBeGreaterThan(0);

    // Reset clears counters and geodes when seedGeodes is false
    expect(
      resetLivingCrystalGeodes(grid, crystalGeode, {
        seedGeodes: false,
        erosion,
        geothermal,
        stormAurora,
        volcanism,
      }),
    ).toBe(true);
    expect(crystalGeode.totalResonanceSurges).toBe(0);
    expect(crystalGeode.totalCrystalsFormed).toBe(0);
    expect(crystalGeode.activeGeodeCount).toBe(0);
    expect(crystalGeode.activeClusterCount).toBe(0);
  });

  it('produces bit-identical deterministic mineral/crystal/resonance fields and instanced matrices across runs', () => {
    const worldA = buildCrystalGeodeWorld();
    const worldB = buildCrystalGeodeWorld();

    const stateA = createLivingCrystalGeodeState(worldA.grid, {
      erosion: worldA.erosion,
      geothermal: worldA.geothermal,
      stormAurora: worldA.stormAurora,
      volcanism: worldA.volcanism,
      targetGeodeCount: 3,
    });
    const stateB = createLivingCrystalGeodeState(worldB.grid, {
      erosion: worldB.erosion,
      geothermal: worldB.geothermal,
      stormAurora: worldB.stormAurora,
      volcanism: worldB.volcanism,
      targetGeodeCount: 3,
    });

    triggerCrystalResonanceSurge(worldA.grid, stateA, 0.88, {
      moisture: worldA.moisture,
      atmosphere: worldA.atmosphere,
      erosion: worldA.erosion,
      geothermal: worldA.geothermal,
      stormAurora: worldA.stormAurora,
      volcanism: worldA.volcanism,
    });
    triggerCrystalResonanceSurge(worldB.grid, stateB, 0.88, {
      moisture: worldB.moisture,
      atmosphere: worldB.atmosphere,
      erosion: worldB.erosion,
      geothermal: worldB.geothermal,
      stormAurora: worldB.stormAurora,
      volcanism: worldB.volcanism,
    });

    for (let i = 0; i < 20; i += 1) {
      stepLivingCrystalGeodes(worldA.grid, stateA, 0.08, {
        moisture: worldA.moisture,
        atmosphere: worldA.atmosphere,
        erosion: worldA.erosion,
        geothermal: worldA.geothermal,
        stormAurora: worldA.stormAurora,
        volcanism: worldA.volcanism,
      });
      stepLivingCrystalGeodes(worldB.grid, stateB, 0.08, {
        moisture: worldB.moisture,
        atmosphere: worldB.atmosphere,
        erosion: worldB.erosion,
        geothermal: worldB.geothermal,
        stormAurora: worldB.stormAurora,
        volcanism: worldB.volcanism,
      });
    }

    expect(Array.from(stateA.mineralRichness01)).toEqual(Array.from(stateB.mineralRichness01));
    expect(Array.from(stateA.crystalGrowth01)).toEqual(Array.from(stateB.crystalGrowth01));
    expect(Array.from(stateA.resonanceCharge01)).toEqual(Array.from(stateB.resonanceCharge01));

    const clusterMatA = new Float32Array(MAX_LIVING_CRYSTAL_CLUSTERS * 16);
    const clusterMatB = new Float32Array(MAX_LIVING_CRYSTAL_CLUSTERS * 16);
    const cA = writeLivingCrystalClusterMatrices(worldA.grid, stateA, clusterMatA);
    const cB = writeLivingCrystalClusterMatrices(worldB.grid, stateB, clusterMatB);
    expect(cA).toBe(cB);
    expect(cA).toBeGreaterThan(0);
    expect(Array.from(clusterMatA)).toEqual(Array.from(clusterMatB));

    const geodeMatA = new Float32Array(MAX_LIVING_GEODE_BOWLS * 16);
    const geodeMatB = new Float32Array(MAX_LIVING_GEODE_BOWLS * 16);
    const gA = writeLivingGeodeBowlMatrices(worldA.grid, stateA, geodeMatA);
    const gB = writeLivingGeodeBowlMatrices(worldB.grid, stateB, geodeMatB);
    expect(gA).toBe(gB);
    expect(gA).toBeGreaterThan(0);
    expect(Array.from(geodeMatA)).toEqual(Array.from(geodeMatB));

    const moteMatA = new Float32Array(MAX_LIVING_CRYSTAL_MOTES * 16);
    const moteMatB = new Float32Array(MAX_LIVING_CRYSTAL_MOTES * 16);
    const mA = writeLivingCrystalMoteMatrices(stateA, moteMatA);
    const mB = writeLivingCrystalMoteMatrices(stateB, moteMatB);
    expect(mA).toBe(mB);
    expect(mA).toBeGreaterThan(0);
    expect(Array.from(moteMatA)).toEqual(Array.from(moteMatB));
  });

  it('honors prefersReducedMotion with zero spring velocity, frozen sim time, and static transforms', () => {
    const {
      grid,
      moisture,
      atmosphere,
      erosion,
      geothermal,
      stormAurora,
      volcanism,
    } = buildCrystalGeodeWorld();

    const crystalGeode = createLivingCrystalGeodeState(grid, {
      erosion,
      geothermal,
      stormAurora,
      volcanism,
      targetGeodeCount: 3,
    });

    triggerCrystalResonanceSurge(grid, crystalGeode, 0.9, {
      moisture,
      atmosphere,
      erosion,
      geothermal,
      stormAurora,
      volcanism,
      prefersReducedMotion: true,
    });

    for (let i = 0; i < 16; i += 1) {
      stepLivingCrystalGeodes(grid, crystalGeode, 0.08, {
        moisture,
        atmosphere,
        erosion,
        geothermal,
        stormAurora,
        volcanism,
        prefersReducedMotion: true,
      });
    }

    expect(crystalGeode.crystalVelocity.every((v) => v === 0)).toBe(true);
    expect(crystalGeode.elapsedSimTime).toBe(0);

    const clusterMat1 = new Float32Array(MAX_LIVING_CRYSTAL_CLUSTERS * 16);
    const clusterMat2 = new Float32Array(MAX_LIVING_CRYSTAL_CLUSTERS * 16);
    const geodeMat1 = new Float32Array(MAX_LIVING_GEODE_BOWLS * 16);
    const geodeMat2 = new Float32Array(MAX_LIVING_GEODE_BOWLS * 16);
    const moteMat1 = new Float32Array(MAX_LIVING_CRYSTAL_MOTES * 16);
    const moteMat2 = new Float32Array(MAX_LIVING_CRYSTAL_MOTES * 16);

    const c1 = writeLivingCrystalClusterMatrices(grid, crystalGeode, clusterMat1, {
      prefersReducedMotion: true,
    });
    const g1 = writeLivingGeodeBowlMatrices(grid, crystalGeode, geodeMat1, {
      prefersReducedMotion: true,
    });
    const m1 = writeLivingCrystalMoteMatrices(crystalGeode, moteMat1, {
      prefersReducedMotion: true,
    });

    crystalGeode.elapsedSimTime += 9.5;

    const c2 = writeLivingCrystalClusterMatrices(grid, crystalGeode, clusterMat2, {
      prefersReducedMotion: true,
    });
    const g2 = writeLivingGeodeBowlMatrices(grid, crystalGeode, geodeMat2, {
      prefersReducedMotion: true,
    });
    const m2 = writeLivingCrystalMoteMatrices(crystalGeode, moteMat2, {
      prefersReducedMotion: true,
    });

    expect(c1).toBe(c2);
    expect(g1).toBe(g2);
    expect(m1).toBe(m2);
    expect(c1).toBeGreaterThan(0);
    expect(g1).toBeGreaterThan(0);
    expect(m1).toBeGreaterThan(0);
    expect(Array.from(clusterMat1)).toEqual(Array.from(clusterMat2));
    expect(Array.from(geodeMat1)).toEqual(Array.from(geodeMat2));
    expect(Array.from(moteMat1)).toEqual(Array.from(moteMat2));
  });

  it('tints terrain vertex colors in-place for mineral veins & bioluminescent resonance without NaN', () => {
    const { grid, moisture, erosion, geothermal, stormAurora, volcanism } =
      buildCrystalGeodeWorld();
    const crystalGeode = createLivingCrystalGeodeState(grid, {
      erosion,
      geothermal,
      stormAurora,
      volcanism,
      targetGeodeCount: 3,
    });
    triggerCrystalResonanceSurge(grid, crystalGeode, 0.94, {
      moisture,
      erosion,
      geothermal,
      stormAurora,
      volcanism,
    });

    const geometry = createDynamicTerrainGeometry(grid);
    syncTerrainNormalsAndColors({ geometry, grid, moistureGrid: moisture.moisture });

    const tinted = applyCrystalGeodesToTerrainColors({ geometry, grid, crystalGeode });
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
    const { grid, erosion, geothermal, stormAurora, volcanism } = buildCrystalGeodeWorld();
    const crystalGeode = createLivingCrystalGeodeState(grid, {
      erosion,
      geothermal,
      stormAurora,
      volcanism,
      targetGeodeCount: 3,
    });
    triggerCrystalResonanceSurge(grid, crystalGeode, 0.9, {
      erosion,
      geothermal,
      stormAurora,
      volcanism,
    });
    stepLivingCrystalGeodes(grid, crystalGeode, 0.1, {
      erosion,
      geothermal,
      stormAurora,
      volcanism,
    });

    const snapshot = createLivingCrystalGeodeSnapshot(crystalGeode);
    expect(snapshot.schemaVersion).toBe(LIVING_CRYSTAL_GEODE_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.totalResonanceSurges).toBe(1);

    const restored = createLivingCrystalGeodeState(grid, { seedGeodes: false });
    expect(restoreLivingCrystalGeodeSnapshot(grid, restored, snapshot)).toBe(true);
    expect(restored.totalResonanceSurges).toBe(1);
    expect(restored.mineralCellCount).toBeGreaterThan(0);
    expect(restored.crystalCellCount).toBeGreaterThan(0);

    expect(
      restoreLivingCrystalGeodeSnapshot(grid, restored, { ...snapshot, schemaVersion: 1 }),
    ).toBe(false);
    expect(restoreLivingCrystalGeodeSnapshot(grid, restored, { ...snapshot, width: 99 })).toBe(
      false,
    );
    expect(
      restoreLivingCrystalGeodeSnapshot(grid, restored, {
        ...snapshot,
        crystalGrowthB64: '!!!invalid',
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
    const { grid, erosion, geothermal, stormAurora, volcanism } = buildCrystalGeodeWorld();
    const crystalGeode = createLivingCrystalGeodeState(grid, {
      erosion,
      geothermal,
      stormAurora,
      volcanism,
      targetGeodeCount: 3,
    });

    expect(stepLivingCrystalGeodes(grid, crystalGeode, Number.NaN)).toBe(false);
    expect(stepLivingCrystalGeodes(grid, crystalGeode, -0.4)).toBe(false);
    expect(stepLivingCrystalGeodes(grid, crystalGeode, Number.POSITIVE_INFINITY)).toBe(false);
    expect(writeLivingCrystalClusterMatrices(grid, crystalGeode, new Float32Array(4))).toBe(0);
    expect(writeLivingGeodeBowlMatrices(grid, crystalGeode, new Float32Array(4))).toBe(0);
    expect(writeLivingCrystalMoteMatrices(crystalGeode, new Float32Array(4))).toBe(0);

    const clusterGeo = createCrystalSpireClusterGeometry();
    const geodeGeo = createGeodeBowlGeometry();
    const moteGeo = createCrystalResonanceMoteGeometry();

    for (const geo of [clusterGeo, geodeGeo, moteGeo]) {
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

    const clusterSpy = vi.spyOn(clusterGeo, 'dispose');
    const geodeSpy = vi.spyOn(geodeGeo, 'dispose');
    const moteSpy = vi.spyOn(moteGeo, 'dispose');
    disposeLivingCrystalGeodeResources(clusterGeo, geodeGeo, moteGeo, null, undefined);
    expect(clusterSpy).toHaveBeenCalledTimes(1);
    expect(geodeSpy).toHaveBeenCalledTimes(1);
    expect(moteSpy).toHaveBeenCalledTimes(1);

    resetLivingCrystalGeodeState(crystalGeode);
    expect(crystalGeode.activeGeodeCount).toBe(0);
    expect(crystalGeode.activeClusterCount).toBe(0);
    expect(crystalGeode.activeMoteCount).toBe(0);

    disposeLivingCrystalGeodeState(crystalGeode);
    expect(sampleLivingCrystalGeodeSummary(crystalGeode).activeGeodeCount).toBe(0);
    expect(sampleLivingCrystalGeodeSummary(null).activeGeodeCount).toBe(0);
  });
});
