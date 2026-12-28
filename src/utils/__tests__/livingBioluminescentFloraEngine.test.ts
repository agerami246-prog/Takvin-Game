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
import { createLivingForestGroveState } from '../livingForestGroveEngine';
import { createLivingAtmosphereState } from '../livingAtmosphereLightingEngine';
import { createLivingWeatherCloudsState } from '../livingWeatherCloudsEngine';
import { createLivingGeothermalVentsState } from '../livingGeothermalVentsEngine';
import { createLivingTectonicVolcanismState } from '../livingTectonicVolcanismEngine';
import { createLivingCrystalGeodeState } from '../livingCrystalGeodeEngine';
import {
  applyBioluminescentFloraToTerrainColors,
  createLivingBioluminescentFloraSnapshot,
  createLivingBioluminescentFloraState,
  disposeLivingBioluminescentFloraResources,
  disposeLivingBioluminescentFloraState,
  LIVING_BIOLUMINESCENT_FLORA_SCHEMA_VERSION,
  MAX_LIVING_MYCELIUM_CLUSTERS,
  MAX_LIVING_SPORE_LANTERNS,
  MAX_LIVING_SPORE_MOTES,
  pruneBioluminescentCaps,
  resetLivingBioluminescentFlora,
  resetLivingBioluminescentFloraState,
  restoreLivingBioluminescentFloraSnapshot,
  sampleLivingBioluminescentFloraSummary,
  setLivingBioluminescentFloraEnabled,
  stepLivingBioluminescentFlora,
  triggerBioluminescentSporeBloom,
  writeLivingMyceliumClusterMatrices,
  writeLivingSporeLanternMatrices,
  writeLivingSporeMoteMatrices,
} from '../livingBioluminescentFloraEngine';
import {
  createBioluminescentCapClusterGeometry,
  createBioluminescentSporeMoteGeometry,
  createLuminousSporePodGeometry,
} from '../../components/LivingBioluminescentFlora3D';

function buildBioluminescentWorld(
  atmospherePreset: 'golden_day' | 'amber_sunset' | 'snowy_night' = 'snowy_night',
) {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 1.6,
  });

  // Gentle terraced valley descending into a mossy humid hollow
  for (let z = 0; z < grid.height; z += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const dist = Math.hypot(x - 7, z - 7);
      const ridge = Math.max(0.9, 7.8 - dist * 0.72);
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
  const forest = createLivingForestGroveState(grid);
  const atmosphere = createLivingAtmosphereState(grid, atmospherePreset);
  const weather = createLivingWeatherCloudsState(grid, {
    enabled: true,
    seedClouds: false,
    flow,
  });
  const geothermal = createLivingGeothermalVentsState(grid, {
    enabled: true,
    seedVents: true,
    flow,
    targetVentCount: 2,
  });
  const volcanism = createLivingTectonicVolcanismState(grid, {
    enabled: true,
    seedVents: true,
    flow,
    geothermal,
    targetVentCount: 2,
  });
  const crystalGeode = createLivingCrystalGeodeState(grid, {
    enabled: true,
    seedGeodes: true,
    geothermal,
    volcanism,
    targetGeodeCount: 2,
  });

  return {
    grid,
    flow,
    moisture,
    forest,
    atmosphere,
    weather,
    geothermal,
    volcanism,
    crystalGeode,
  };
}

describe('livingBioluminescentFloraEngine (Phase 33)', () => {
  it('couples with moisture, canopy, rain, crystal resonance & molten lava, and enriches moisture during spore bloom', () => {
    const {
      grid,
      moisture,
      forest,
      atmosphere,
      weather,
      geothermal,
      volcanism,
      crystalGeode,
    } = buildBioluminescentWorld('snowy_night');

    const flora = createLivingBioluminescentFloraState(grid, {
      enabled: true,
      seedGroves: true,
      moisture,
      forest,
      crystalGeode,
      volcanism,
      targetLanternCount: 4,
    });

    expect(flora.activeLanternCount).toBeGreaterThan(0);

    // Rich cool habitat cell: damp soil, shaded forest canopy, falling rain & crystal resonance
    const groveIdx = 4 * grid.width + 4;
    moisture.moisture[groveIdx] = 0.72;
    forest.canopyMaturity[groveIdx] = 0.85;
    weather.rainRate01[groveIdx] = 0.78;
    crystalGeode.resonanceCharge01[groveIdx] = 0.8;
    geothermal.heatField01[groveIdx] = 0.35;
    volcanism.lavaDepth01[groveIdx] = 0;

    // Active molten lava cell: must scorch fruiting mushroom caps & recede mycelium
    const lavaIdx = 6 * grid.width + 6;
    volcanism.lavaDepth01[lavaIdx] = 0.94;
    flora.myceliumMat01[lavaIdx] = 0.86;
    flora.fruitingCap01[lavaIdx] = 0.88;
    flora.bioluminescence01[lavaIdx] = 0.82;

    triggerBioluminescentSporeBloom(grid, flora, 0.92, {
      moisture,
      forest,
      atmosphere,
      weather,
      geothermal,
      volcanism,
      crystalGeode,
    });

    const moistureBeforeStep = moisture.moisture[groveIdx];

    for (let step = 0; step < 30; step += 1) {
      stepLivingBioluminescentFlora(grid, flora, 0.1, {
        moisture,
        forest,
        atmosphere,
        weather,
        geothermal,
        volcanism,
        crystalGeode,
      });
    }

    expect(flora.myceliumMat01[groveIdx]).toBeGreaterThan(0.24);
    expect(flora.fruitingCap01[groveIdx]).toBeGreaterThan(0.2);
    expect(flora.bioluminescence01[groveIdx]).toBeGreaterThan(0.15);
    expect(moisture.moisture[groveIdx]).toBeGreaterThanOrEqual(moistureBeforeStep);

    expect(flora.fruitingCap01[lavaIdx]).toBeLessThan(0.35);
    expect(flora.myceliumMat01[lavaIdx]).toBeLessThan(0.86);

    const summary = sampleLivingBioluminescentFloraSummary(flora);
    expect(summary.enabled).toBe(true);
    expect(summary.totalSporeBlooms).toBe(1);
    expect(summary.activeLanternCount).toBeGreaterThan(0);
    expect(summary.activeClusterCount).toBeGreaterThan(0);
    expect(summary.activeMoteCount).toBeGreaterThan(0);
    expect(summary.myceliumCellCount).toBeGreaterThan(0);
    expect(summary.fruitingCellCount).toBeGreaterThan(0);
    expect(summary.statusFa.length).toBeGreaterThan(0);

    for (let i = 0; i < flora.cellCount; i += 1) {
      expect(Number.isFinite(flora.myceliumMat01[i])).toBe(true);
      expect(flora.myceliumMat01[i]).toBeGreaterThanOrEqual(0);
      expect(flora.myceliumMat01[i]).toBeLessThanOrEqual(1);
      expect(Number.isFinite(flora.fruitingCap01[i])).toBe(true);
      expect(flora.fruitingCap01[i]).toBeGreaterThanOrEqual(0);
      expect(flora.fruitingCap01[i]).toBeLessThanOrEqual(1);
      expect(Number.isFinite(flora.bioluminescence01[i])).toBe(true);
      expect(flora.bioluminescence01[i]).toBeGreaterThanOrEqual(0);
      expect(flora.bioluminescence01[i]).toBeLessThanOrEqual(1);
    }
  });

  it('amplifies bioluminescence strongly under snowy_night compared to golden_day', () => {
    const dayWorld = buildBioluminescentWorld('golden_day');
    const nightWorld = buildBioluminescentWorld('snowy_night');

    const dayFlora = createLivingBioluminescentFloraState(dayWorld.grid, {
      moisture: dayWorld.moisture,
      forest: dayWorld.forest,
      crystalGeode: dayWorld.crystalGeode,
      volcanism: dayWorld.volcanism,
      targetLanternCount: 4,
    });
    const nightFlora = createLivingBioluminescentFloraState(nightWorld.grid, {
      moisture: nightWorld.moisture,
      forest: nightWorld.forest,
      crystalGeode: nightWorld.crystalGeode,
      volcanism: nightWorld.volcanism,
      targetLanternCount: 4,
    });

    for (let step = 0; step < 24; step += 1) {
      stepLivingBioluminescentFlora(dayWorld.grid, dayFlora, 0.1, {
        moisture: dayWorld.moisture,
        forest: dayWorld.forest,
        atmosphere: dayWorld.atmosphere,
        weather: dayWorld.weather,
        geothermal: dayWorld.geothermal,
        volcanism: dayWorld.volcanism,
        crystalGeode: dayWorld.crystalGeode,
      });
      stepLivingBioluminescentFlora(nightWorld.grid, nightFlora, 0.1, {
        moisture: nightWorld.moisture,
        forest: nightWorld.forest,
        atmosphere: nightWorld.atmosphere,
        weather: nightWorld.weather,
        geothermal: nightWorld.geothermal,
        volcanism: nightWorld.volcanism,
        crystalGeode: nightWorld.crystalGeode,
      });
    }

    expect(nightFlora.glowIntensity01).toBeGreaterThan(dayFlora.glowIntensity01);
    expect(nightFlora.peakBioluminescence01).toBeGreaterThan(dayFlora.peakBioluminescence01);
  });

  it('preserves disabled flag on spore bloom, harvests caps on prune without wiping mycelium, and resets cleanly', () => {
    const {
      grid,
      moisture,
      forest,
      atmosphere,
      weather,
      geothermal,
      volcanism,
      crystalGeode,
    } = buildBioluminescentWorld('snowy_night');

    const flora = createLivingBioluminescentFloraState(grid, {
      enabled: false,
      seedGroves: true,
      moisture,
      forest,
      crystalGeode,
      volcanism,
      targetLanternCount: 4,
    });

    stepLivingBioluminescentFlora(grid, flora, 0.1, {
      moisture,
      forest,
      atmosphere,
      weather,
      geothermal,
      volcanism,
      crystalGeode,
    });
    expect(flora.activeClusterCount).toBe(0);
    expect(flora.activeMoteCount).toBe(0);
    expect(sampleLivingBioluminescentFloraSummary(flora).statusFa).toBe('زیست‌تابی متوقف');

    expect(
      triggerBioluminescentSporeBloom(grid, flora, 0.9, {
        moisture,
        forest,
        atmosphere,
        weather,
        geothermal,
        volcanism,
        crystalGeode,
      }),
    ).toBe(true);
    expect(flora.enabled).toBe(false);
    expect(flora.totalSporeBlooms).toBe(1);
    expect(flora.activeClusterCount).toBe(0);

    expect(setLivingBioluminescentFloraEnabled(flora, true)).toBe(true);
    stepLivingBioluminescentFlora(grid, flora, 0.1, {
      moisture,
      forest,
      atmosphere,
      weather,
      geothermal,
      volcanism,
      crystalGeode,
    });
    expect(flora.activeClusterCount).toBeGreaterThan(0);

    const pruned = pruneBioluminescentCaps(grid, flora);
    expect(pruned).toBeGreaterThan(0);
    expect(flora.fruitingCellCount).toBe(0);
    expect(flora.activeClusterCount).toBe(0);
    expect(flora.myceliumCellCount).toBeGreaterThan(0);

    expect(
      resetLivingBioluminescentFlora(grid, flora, {
        seedGroves: false,
        moisture,
        forest,
        crystalGeode,
        volcanism,
      }),
    ).toBe(true);
    expect(flora.totalSporeBlooms).toBe(0);
    expect(flora.totalCapsSprouted).toBe(0);
    expect(flora.activeLanternCount).toBe(0);
    expect(flora.activeClusterCount).toBe(0);
    expect(flora.activeMoteCount).toBe(0);
  });

  it('produces bit-identical deterministic mycelium/cap/bioluminescence fields and instanced matrices across runs', () => {
    const worldA = buildBioluminescentWorld('snowy_night');
    const worldB = buildBioluminescentWorld('snowy_night');

    const stateA = createLivingBioluminescentFloraState(worldA.grid, {
      moisture: worldA.moisture,
      forest: worldA.forest,
      crystalGeode: worldA.crystalGeode,
      volcanism: worldA.volcanism,
      targetLanternCount: 4,
    });
    const stateB = createLivingBioluminescentFloraState(worldB.grid, {
      moisture: worldB.moisture,
      forest: worldB.forest,
      crystalGeode: worldB.crystalGeode,
      volcanism: worldB.volcanism,
      targetLanternCount: 4,
    });

    triggerBioluminescentSporeBloom(worldA.grid, stateA, 0.88, {
      moisture: worldA.moisture,
      forest: worldA.forest,
      atmosphere: worldA.atmosphere,
      weather: worldA.weather,
      geothermal: worldA.geothermal,
      volcanism: worldA.volcanism,
      crystalGeode: worldA.crystalGeode,
    });
    triggerBioluminescentSporeBloom(worldB.grid, stateB, 0.88, {
      moisture: worldB.moisture,
      forest: worldB.forest,
      atmosphere: worldB.atmosphere,
      weather: worldB.weather,
      geothermal: worldB.geothermal,
      volcanism: worldB.volcanism,
      crystalGeode: worldB.crystalGeode,
    });

    for (let i = 0; i < 20; i += 1) {
      stepLivingBioluminescentFlora(worldA.grid, stateA, 0.08, {
        moisture: worldA.moisture,
        forest: worldA.forest,
        atmosphere: worldA.atmosphere,
        weather: worldA.weather,
        geothermal: worldA.geothermal,
        volcanism: worldA.volcanism,
        crystalGeode: worldA.crystalGeode,
      });
      stepLivingBioluminescentFlora(worldB.grid, stateB, 0.08, {
        moisture: worldB.moisture,
        forest: worldB.forest,
        atmosphere: worldB.atmosphere,
        weather: worldB.weather,
        geothermal: worldB.geothermal,
        volcanism: worldB.volcanism,
        crystalGeode: worldB.crystalGeode,
      });
    }

    expect(Array.from(stateA.myceliumMat01)).toEqual(Array.from(stateB.myceliumMat01));
    expect(Array.from(stateA.fruitingCap01)).toEqual(Array.from(stateB.fruitingCap01));
    expect(Array.from(stateA.bioluminescence01)).toEqual(
      Array.from(stateB.bioluminescence01),
    );

    const clusterMatA = new Float32Array(MAX_LIVING_MYCELIUM_CLUSTERS * 16);
    const clusterMatB = new Float32Array(MAX_LIVING_MYCELIUM_CLUSTERS * 16);
    const cA = writeLivingMyceliumClusterMatrices(worldA.grid, stateA, clusterMatA);
    const cB = writeLivingMyceliumClusterMatrices(worldB.grid, stateB, clusterMatB);
    expect(cA).toBe(cB);
    expect(cA).toBeGreaterThan(0);
    expect(Array.from(clusterMatA)).toEqual(Array.from(clusterMatB));

    const lanternMatA = new Float32Array(MAX_LIVING_SPORE_LANTERNS * 16);
    const lanternMatB = new Float32Array(MAX_LIVING_SPORE_LANTERNS * 16);
    const lA = writeLivingSporeLanternMatrices(worldA.grid, stateA, lanternMatA);
    const lB = writeLivingSporeLanternMatrices(worldB.grid, stateB, lanternMatB);
    expect(lA).toBe(lB);
    expect(lA).toBeGreaterThan(0);
    expect(Array.from(lanternMatA)).toEqual(Array.from(lanternMatB));

    const moteMatA = new Float32Array(MAX_LIVING_SPORE_MOTES * 16);
    const moteMatB = new Float32Array(MAX_LIVING_SPORE_MOTES * 16);
    const mA = writeLivingSporeMoteMatrices(stateA, moteMatA);
    const mB = writeLivingSporeMoteMatrices(stateB, moteMatB);
    expect(mA).toBe(mB);
    expect(mA).toBeGreaterThan(0);
    expect(Array.from(moteMatA)).toEqual(Array.from(moteMatB));
  });

  it('honors prefersReducedMotion with zero cap velocity, frozen sim time, and static transforms', () => {
    const {
      grid,
      moisture,
      forest,
      atmosphere,
      weather,
      geothermal,
      volcanism,
      crystalGeode,
    } = buildBioluminescentWorld('snowy_night');

    const flora = createLivingBioluminescentFloraState(grid, {
      moisture,
      forest,
      crystalGeode,
      volcanism,
      targetLanternCount: 4,
    });

    triggerBioluminescentSporeBloom(grid, flora, 0.9, {
      moisture,
      forest,
      atmosphere,
      weather,
      geothermal,
      volcanism,
      crystalGeode,
      prefersReducedMotion: true,
    });

    for (let i = 0; i < 16; i += 1) {
      stepLivingBioluminescentFlora(grid, flora, 0.08, {
        moisture,
        forest,
        atmosphere,
        weather,
        geothermal,
        volcanism,
        crystalGeode,
        prefersReducedMotion: true,
      });
    }

    expect(flora.capVelocity.every((v) => v === 0)).toBe(true);
    expect(flora.elapsedSimTime).toBe(0);

    const clusterMat1 = new Float32Array(MAX_LIVING_MYCELIUM_CLUSTERS * 16);
    const clusterMat2 = new Float32Array(MAX_LIVING_MYCELIUM_CLUSTERS * 16);
    const lanternMat1 = new Float32Array(MAX_LIVING_SPORE_LANTERNS * 16);
    const lanternMat2 = new Float32Array(MAX_LIVING_SPORE_LANTERNS * 16);
    const moteMat1 = new Float32Array(MAX_LIVING_SPORE_MOTES * 16);
    const moteMat2 = new Float32Array(MAX_LIVING_SPORE_MOTES * 16);

    const c1 = writeLivingMyceliumClusterMatrices(grid, flora, clusterMat1, {
      prefersReducedMotion: true,
    });
    const l1 = writeLivingSporeLanternMatrices(grid, flora, lanternMat1, {
      prefersReducedMotion: true,
    });
    const m1 = writeLivingSporeMoteMatrices(flora, moteMat1, {
      prefersReducedMotion: true,
    });

    flora.elapsedSimTime += 9.5;

    const c2 = writeLivingMyceliumClusterMatrices(grid, flora, clusterMat2, {
      prefersReducedMotion: true,
    });
    const l2 = writeLivingSporeLanternMatrices(grid, flora, lanternMat2, {
      prefersReducedMotion: true,
    });
    const m2 = writeLivingSporeMoteMatrices(flora, moteMat2, {
      prefersReducedMotion: true,
    });

    expect(c1).toBe(c2);
    expect(l1).toBe(l2);
    expect(m1).toBe(m2);
    expect(c1).toBeGreaterThan(0);
    expect(l1).toBeGreaterThan(0);
    expect(m1).toBeGreaterThan(0);
    expect(Array.from(clusterMat1)).toEqual(Array.from(clusterMat2));
    expect(Array.from(lanternMat1)).toEqual(Array.from(lanternMat2));
    expect(Array.from(moteMat1)).toEqual(Array.from(moteMat2));
  });

  it('tints terrain vertex colors in-place for mycelium mats & bioluminescent moss without NaN', () => {
    const {
      grid,
      moisture,
      forest,
      atmosphere,
      weather,
      geothermal,
      volcanism,
      crystalGeode,
    } = buildBioluminescentWorld('snowy_night');

    const flora = createLivingBioluminescentFloraState(grid, {
      moisture,
      forest,
      crystalGeode,
      volcanism,
      targetLanternCount: 4,
    });

    triggerBioluminescentSporeBloom(grid, flora, 0.94, {
      moisture,
      forest,
      atmosphere,
      weather,
      geothermal,
      volcanism,
      crystalGeode,
    });

    const geometry = createDynamicTerrainGeometry(grid);
    syncTerrainNormalsAndColors({ geometry, grid, moistureGrid: moisture.moisture });

    const tinted = applyBioluminescentFloraToTerrainColors({
      geometry,
      grid,
      bioluminescentFlora: flora,
    });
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
    const {
      grid,
      moisture,
      forest,
      atmosphere,
      weather,
      geothermal,
      volcanism,
      crystalGeode,
    } = buildBioluminescentWorld('snowy_night');

    const flora = createLivingBioluminescentFloraState(grid, {
      moisture,
      forest,
      crystalGeode,
      volcanism,
      targetLanternCount: 4,
    });
    triggerBioluminescentSporeBloom(grid, flora, 0.9, {
      moisture,
      forest,
      atmosphere,
      weather,
      geothermal,
      volcanism,
      crystalGeode,
    });
    stepLivingBioluminescentFlora(grid, flora, 0.1, {
      moisture,
      forest,
      atmosphere,
      weather,
      geothermal,
      volcanism,
      crystalGeode,
    });

    const snapshot = createLivingBioluminescentFloraSnapshot(flora);
    expect(snapshot.schemaVersion).toBe(LIVING_BIOLUMINESCENT_FLORA_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.totalSporeBlooms).toBe(1);

    const restored = createLivingBioluminescentFloraState(grid, { seedGroves: false });
    expect(restoreLivingBioluminescentFloraSnapshot(grid, restored, snapshot)).toBe(true);
    expect(restored.totalSporeBlooms).toBe(1);
    expect(restored.myceliumCellCount).toBeGreaterThan(0);
    expect(restored.fruitingCellCount).toBeGreaterThan(0);

    expect(
      restoreLivingBioluminescentFloraSnapshot(grid, restored, {
        ...snapshot,
        schemaVersion: 1,
      }),
    ).toBe(false);
    expect(
      restoreLivingBioluminescentFloraSnapshot(grid, restored, { ...snapshot, width: 99 }),
    ).toBe(false);
    expect(
      restoreLivingBioluminescentFloraSnapshot(grid, restored, {
        ...snapshot,
        fruitingCapB64: '!!!invalid',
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
    const { grid, moisture, forest, crystalGeode, volcanism } =
      buildBioluminescentWorld('snowy_night');

    const flora = createLivingBioluminescentFloraState(grid, {
      moisture,
      forest,
      crystalGeode,
      volcanism,
      targetLanternCount: 4,
    });

    expect(stepLivingBioluminescentFlora(grid, flora, Number.NaN)).toBe(false);
    expect(stepLivingBioluminescentFlora(grid, flora, -0.4)).toBe(false);
    expect(stepLivingBioluminescentFlora(grid, flora, Number.POSITIVE_INFINITY)).toBe(false);
    expect(writeLivingMyceliumClusterMatrices(grid, flora, new Float32Array(4))).toBe(0);
    expect(writeLivingSporeLanternMatrices(grid, flora, new Float32Array(4))).toBe(0);
    expect(writeLivingSporeMoteMatrices(flora, new Float32Array(4))).toBe(0);

    const clusterGeo = createBioluminescentCapClusterGeometry();
    const lanternGeo = createLuminousSporePodGeometry();
    const moteGeo = createBioluminescentSporeMoteGeometry();

    for (const geo of [clusterGeo, lanternGeo, moteGeo]) {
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
    const lanternSpy = vi.spyOn(lanternGeo, 'dispose');
    const moteSpy = vi.spyOn(moteGeo, 'dispose');
    disposeLivingBioluminescentFloraResources(clusterGeo, lanternGeo, moteGeo, null, undefined);
    expect(clusterSpy).toHaveBeenCalledTimes(1);
    expect(lanternSpy).toHaveBeenCalledTimes(1);
    expect(moteSpy).toHaveBeenCalledTimes(1);

    resetLivingBioluminescentFloraState(flora);
    expect(flora.activeLanternCount).toBe(0);
    expect(flora.activeClusterCount).toBe(0);
    expect(flora.activeMoteCount).toBe(0);

    disposeLivingBioluminescentFloraState(flora);
    expect(sampleLivingBioluminescentFloraSummary(flora).activeLanternCount).toBe(0);
    expect(sampleLivingBioluminescentFloraSummary(null).activeLanternCount).toBe(0);
  });
});
