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
import {
  createLivingSnowAccumulationState,
} from '../livingSnowAccumulationEngine';
import {
  applyErosionToTerrainColors,
  applyFlashFloodErosionBurst,
  createLivingHydraulicErosionSnapshot,
  createLivingHydraulicErosionState,
  disposeLivingHydraulicErosionResources,
  disposeLivingHydraulicErosionState,
  LIVING_HYDRAULIC_EROSION_SCHEMA_VERSION,
  MAX_LIVING_EROSION_BOULDERS,
  MAX_LIVING_EROSION_PLUMES,
  MAX_LIVING_SEDIMENT_SHOALS,
  resetLivingHydraulicErosionState,
  restoreLivingHydraulicErosionSnapshot,
  restoreOriginalTerrainRelief,
  sampleLivingHydraulicErosionSummary,
  setLivingHydraulicErosionEnabled,
  stepLivingHydraulicErosion,
  writeLivingErosionBoulderMatrices,
  writeLivingErosionPlumeMatrices,
  writeLivingSedimentShoalMatrices,
} from '../livingHydraulicErosionEngine';
import {
  createAlluvialShoalGeometry,
  createErosionSiltMoteGeometry,
  createRiverBoulderClusterGeometry,
} from '../../components/LivingHydraulicErosion3D';

function buildRiverCascadeWorld() {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 1.0,
  });

  // Sloped terraced highland dropping smoothly into a flat delta basin
  for (let z = 0; z < grid.height; z += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      if (x <= 5) {
        setTerrainHeight(grid, x, z, 8.6);
      } else if (x <= 10) {
        const slopeHeight = 8.6 - (x - 5) * 1.45;
        setTerrainHeight(grid, x, z, Math.max(1.2, slopeHeight));
      } else {
        setTerrainHeight(grid, x, z, 1.0);
      }
    }
  }
  recomputeTerrainSlopesAndSoil(grid);

  const flow = createLivingWaterFlowState(grid);
  // Plant a strong spring near the upper plateau lip so water cascades across the slope into the flat basin
  setLivingWaterSource(flow, 4, 8, 1.8);
  setLivingWaterDepth(flow, 4, 8, 0.55);
  setLivingWaterDepth(flow, 5, 8, 0.35);
  for (let i = 0; i < 18; i += 1) {
    stepLivingWaterFlow(grid, flow, 0.08);
  }

  return { grid, flow };
}

describe('livingHydraulicErosionEngine (Phase 26)', () => {
  it('carves sloped riverbeds, protects spring plinths, deposits alluvial silt in basins, and spawns boulders/shoals/plumes', () => {
    const { grid, flow } = buildRiverCascadeWorld();
    const erosion = createLivingHydraulicErosionState(grid, { enabled: true });
    const snow = createLivingSnowAccumulationState(grid);
    snow.lastMeltRunoffVolume = 0.6;

    const springIdx = 8 * grid.width + 4;
    const springStartHeight = grid.heights[springIdx];

    for (let i = 0; i < 48; i += 1) {
      stepLivingWaterFlow(grid, flow, 0.08);
      stepLivingHydraulicErosion(grid, flow, erosion, 0.08, { snow });
    }

    const summary = sampleLivingHydraulicErosionSummary(erosion);
    expect(summary.enabled).toBe(true);
    expect(summary.carvedCellCount).toBeGreaterThan(0);
    expect(summary.depositedCellCount).toBeGreaterThan(0);
    expect(summary.totalErodedVolume).toBeGreaterThan(0.05);
    expect(summary.totalDepositedVolume).toBeGreaterThan(0.02);
    expect(summary.activeBoulderCount).toBeGreaterThan(0);
    expect(summary.activeShoalCount).toBeGreaterThan(0);
    expect(summary.activePlumeCount).toBeGreaterThan(0);
    expect(summary.heightRevision).toBeGreaterThan(0);

    // Spring source cell height must never be eroded away
    expect(grid.heights[springIdx]).toBe(springStartHeight);

    // All heights remain finite and strictly inside grid bounds
    for (let i = 0; i < grid.heights.length; i += 1) {
      expect(Number.isFinite(grid.heights[i])).toBe(true);
      expect(grid.heights[i]).toBeGreaterThanOrEqual(grid.minHeight);
      expect(grid.heights[i]).toBeLessThanOrEqual(grid.maxHeight);
    }
  });

  it('supports flash-flood erosion bursts, pause toggling, and full baseline relief restoration', () => {
    const { grid, flow } = buildRiverCascadeWorld();
    const originalHeights = Float32Array.from(grid.heights);
    const erosion = createLivingHydraulicErosionState(grid, { enabled: false });

    // When paused, normal step does not mutate terrain heights
    const revBefore = erosion.heightRevision;
    stepLivingHydraulicErosion(grid, flow, erosion, 0.08);
    expect(erosion.heightRevision).toBe(revBefore);

    // Flash flood burst carves and deposits immediately while preserving paused flag afterwards
    expect(applyFlashFloodErosionBurst(grid, flow, erosion, 0.9)).toBe(true);
    expect(erosion.enabled).toBe(false);
    expect(erosion.totalErodedVolume).toBeGreaterThan(0);
    expect(erosion.heightRevision).toBeGreaterThan(revBefore);

    // Toggle live erosion on
    expect(setLivingHydraulicErosionEnabled(erosion, true)).toBe(true);
    expect(erosion.enabled).toBe(true);

    // Restore relief returns terrain heights bit-identically to baseline and clears accumulators
    const revBeforeRestore = erosion.heightRevision;
    expect(restoreOriginalTerrainRelief(grid, erosion, flow)).toBe(true);
    expect(erosion.heightRevision).toBe(revBeforeRestore + 1);
    expect(Array.from(grid.heights)).toEqual(Array.from(originalHeights));
    expect(erosion.carvedCellCount).toBe(0);
    expect(erosion.depositedCellCount).toBe(0);
    expect(erosion.totalErodedVolume).toBe(0);
    expect(erosion.totalDepositedVolume).toBe(0);
  });

  it('produces bit-identical deterministic erosion fields and instanced matrices across independent runs', () => {
    const worldA = buildRiverCascadeWorld();
    const worldB = buildRiverCascadeWorld();
    const erosionA = createLivingHydraulicErosionState(worldA.grid);
    const erosionB = createLivingHydraulicErosionState(worldB.grid);

    for (let i = 0; i < 32; i += 1) {
      stepLivingWaterFlow(worldA.grid, worldA.flow, 0.07);
      stepLivingHydraulicErosion(worldA.grid, worldA.flow, erosionA, 0.07);

      stepLivingWaterFlow(worldB.grid, worldB.flow, 0.07);
      stepLivingHydraulicErosion(worldB.grid, worldB.flow, erosionB, 0.07);
    }

    expect(Array.from(worldA.grid.heights)).toEqual(Array.from(worldB.grid.heights));

    const boulderMatA = new Float32Array(MAX_LIVING_EROSION_BOULDERS * 16);
    const boulderMatB = new Float32Array(MAX_LIVING_EROSION_BOULDERS * 16);
    const bCountA = writeLivingErosionBoulderMatrices(worldA.grid, erosionA, boulderMatA);
    const bCountB = writeLivingErosionBoulderMatrices(worldB.grid, erosionB, boulderMatB);
    expect(bCountA).toBe(bCountB);
    expect(bCountA).toBeGreaterThan(0);
    expect(Array.from(boulderMatA)).toEqual(Array.from(boulderMatB));

    const shoalMatA = new Float32Array(MAX_LIVING_SEDIMENT_SHOALS * 16);
    const shoalMatB = new Float32Array(MAX_LIVING_SEDIMENT_SHOALS * 16);
    const sCountA = writeLivingSedimentShoalMatrices(worldA.grid, erosionA, shoalMatA);
    const sCountB = writeLivingSedimentShoalMatrices(worldB.grid, erosionB, shoalMatB);
    expect(sCountA).toBe(sCountB);
    expect(sCountA).toBeGreaterThan(0);
    expect(Array.from(shoalMatA)).toEqual(Array.from(shoalMatB));

    const plumeMatA = new Float32Array(MAX_LIVING_EROSION_PLUMES * 16);
    const plumeMatB = new Float32Array(MAX_LIVING_EROSION_PLUMES * 16);
    const pCountA = writeLivingErosionPlumeMatrices(erosionA, plumeMatA);
    const pCountB = writeLivingErosionPlumeMatrices(erosionB, plumeMatB);
    expect(pCountA).toBe(pCountB);
    expect(pCountA).toBeGreaterThan(0);
    expect(Array.from(plumeMatA)).toEqual(Array.from(plumeMatB));
  });

  it('honors prefersReducedMotion with zero spring velocity overshoot and static plume/boulder transforms', () => {
    const { grid, flow } = buildRiverCascadeWorld();
    const erosion = createLivingHydraulicErosionState(grid);

    for (let i = 0; i < 24; i += 1) {
      stepLivingWaterFlow(grid, flow, 0.07);
      stepLivingHydraulicErosion(grid, flow, erosion, 0.07, { prefersReducedMotion: true });
    }

    expect(erosion.boulderVelocity.every((v) => v === 0)).toBe(true);
    expect(erosion.shoalVelocity.every((v) => v === 0)).toBe(true);

    const plumeMat1 = new Float32Array(MAX_LIVING_EROSION_PLUMES * 16);
    const plumeMat2 = new Float32Array(MAX_LIVING_EROSION_PLUMES * 16);
    const count1 = writeLivingErosionPlumeMatrices(erosion, plumeMat1, {
      prefersReducedMotion: true,
    });
    erosion.elapsedSimTime += 4.25;
    const count2 = writeLivingErosionPlumeMatrices(erosion, plumeMat2, {
      prefersReducedMotion: true,
    });

    expect(count1).toBe(count2);
    expect(count1).toBeGreaterThan(0);
    expect(Array.from(plumeMat1)).toEqual(Array.from(plumeMat2));

    const boulderMat1 = new Float32Array(MAX_LIVING_EROSION_BOULDERS * 16);
    const boulderMat2 = new Float32Array(MAX_LIVING_EROSION_BOULDERS * 16);
    const b1 = writeLivingErosionBoulderMatrices(grid, erosion, boulderMat1, {
      prefersReducedMotion: true,
    });
    erosion.elapsedSimTime += 5.5;
    const b2 = writeLivingErosionBoulderMatrices(grid, erosion, boulderMat2, {
      prefersReducedMotion: true,
    });
    expect(b1).toBe(b2);
    expect(Array.from(boulderMat1)).toEqual(Array.from(boulderMat2));
  });

  it('tints terrain vertex colors in-place without mutating soilTypes or breaking schemaVersion 2 terrain saves', () => {
    const { grid, flow } = buildRiverCascadeWorld();
    const erosion = createLivingHydraulicErosionState(grid);
    applyFlashFloodErosionBurst(grid, flow, erosion, 0.9);
    const soilSnapshot = Uint8Array.from(grid.soilTypes);

    const geometry = createDynamicTerrainGeometry(grid);
    syncTerrainNormalsAndColors({ geometry, grid });
    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    const beforeColors = Float32Array.from(colorAttr.array as Float32Array);

    const tintedCount = applyErosionToTerrainColors({ geometry, grid, erosion });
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

  it('guards non-finite deltas, mismatched grids, null states, and undersized matrix buffers', () => {
    const { grid, flow } = buildRiverCascadeWorld();
    const otherGrid = createLivingTerrainGrid({ width: 8, height: 8 });
    const erosion = createLivingHydraulicErosionState(grid);

    expect(stepLivingHydraulicErosion(grid, flow, erosion, Number.NaN)).toBe(false);
    expect(stepLivingHydraulicErosion(grid, flow, erosion, -0.05)).toBe(false);
    expect(stepLivingHydraulicErosion(grid, flow, erosion, 0)).toBe(false);
    expect(stepLivingHydraulicErosion(grid, flow, erosion, Number.POSITIVE_INFINITY)).toBe(false);
    expect(stepLivingHydraulicErosion(otherGrid, flow, erosion, 0.05)).toBe(false);

    expect(applyFlashFloodErosionBurst(otherGrid, flow, erosion, 0.8)).toBe(false);
    expect(applyFlashFloodErosionBurst(grid, flow, erosion, Number.NaN)).toBe(false);
    expect(restoreOriginalTerrainRelief(otherGrid, erosion)).toBe(false);
    expect(restoreOriginalTerrainRelief(grid, null)).toBe(false);
    expect(setLivingHydraulicErosionEnabled(null, true)).toBe(false);
    expect(sampleLivingHydraulicErosionSummary(null).carvedCellCount).toBe(0);

    expect(writeLivingErosionBoulderMatrices(grid, erosion, new Float32Array(8))).toBe(0);
    expect(writeLivingSedimentShoalMatrices(grid, erosion, new Float32Array(4))).toBe(0);
    expect(writeLivingErosionPlumeMatrices(erosion, new Float32Array(12))).toBe(0);
    expect(writeLivingErosionBoulderMatrices(otherGrid, erosion, new Float32Array(64))).toBe(0);
  });

  it('round-trips schemaVersion 2 erosion snapshots safely and rejects invalid/mismatched payloads', () => {
    const { grid, flow } = buildRiverCascadeWorld();
    const erosion = createLivingHydraulicErosionState(grid);
    applyFlashFloodErosionBurst(grid, flow, erosion, 0.88);
    erosion.totalErodedVolume = 3.5;
    erosion.totalDepositedVolume = 2.1;

    const snapshot = createLivingHydraulicErosionSnapshot(erosion);
    expect(snapshot.schemaVersion).toBe(LIVING_HYDRAULIC_EROSION_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.width).toBe(grid.width);
    expect(snapshot.height).toBe(grid.height);
    expect(snapshot.carvedDepthB64.length).toBeGreaterThan(0);
    expect(snapshot.depositedSedimentB64.length).toBeGreaterThan(0);

    const restored = createLivingHydraulicErosionState(grid);
    expect(restoreLivingHydraulicErosionSnapshot(restored, snapshot)).toBe(true);
    expect(restored.totalErodedVolume).toBeCloseTo(3.5, 4);
    expect(restored.totalDepositedVolume).toBeCloseTo(2.1, 4);
    expect(restored.carvedCellCount).toBeGreaterThan(0);
    expect(restored.depositedCellCount).toBeGreaterThan(0);

    // Reject invalid schema versions, mismatched dimensions, or malformed base64
    expect(restoreLivingHydraulicErosionSnapshot(restored, { schemaVersion: 1 })).toBe(false);
    expect(
      restoreLivingHydraulicErosionSnapshot(restored, {
        schemaVersion: 2,
        width: 8,
        height: 8,
      }),
    ).toBe(false);
    expect(
      restoreLivingHydraulicErosionSnapshot(restored, {
        schemaVersion: 2,
        width: grid.width,
        height: grid.height,
        carvedDepthB64: '!!!invalid-base64!!!',
      }),
    ).toBe(false);
    expect(restoreLivingHydraulicErosionSnapshot(restored, null)).toBe(false);
  });

  it('builds grounded composite 3D geometries and disposes all Three.js resources & state cleanly', () => {
    const { grid, flow } = buildRiverCascadeWorld();
    const boulderGeo = createRiverBoulderClusterGeometry();
    const shoalGeo = createAlluvialShoalGeometry();
    const plumeGeo = createErosionSiltMoteGeometry();

    for (const geo of [boulderGeo, shoalGeo, plumeGeo]) {
      const posAttr = geo.getAttribute('position');
      const colorAttr = geo.getAttribute('color');
      expect(posAttr).toBeDefined();
      expect(colorAttr).toBeDefined();
      expect(posAttr.count).toBeGreaterThan(12);
      expect(geo.boundingSphere).not.toBeNull();
      expect(Number.isFinite(geo.boundingSphere?.radius)).toBe(true);
      // Verify bottom-center grounding so nothing floats or dips below pivot
      geo.computeBoundingBox();
      expect(geo.boundingBox).not.toBeNull();
      expect(geo.boundingBox!.min.y).toBeGreaterThanOrEqual(-1e-5);
    }

    const matA = new THREE.MeshStandardMaterial({ color: '#8d99a1' });
    const matB = new THREE.MeshStandardMaterial({ color: '#d7bc8a' });
    const matC = new THREE.MeshStandardMaterial({ color: '#c8b38c' });

    const disposeSpies = [
      vi.spyOn(boulderGeo, 'dispose'),
      vi.spyOn(shoalGeo, 'dispose'),
      vi.spyOn(plumeGeo, 'dispose'),
      vi.spyOn(matA, 'dispose'),
      vi.spyOn(matB, 'dispose'),
      vi.spyOn(matC, 'dispose'),
    ];

    disposeLivingHydraulicErosionResources(
      boulderGeo,
      shoalGeo,
      plumeGeo,
      matA,
      matB,
      matC,
      null,
      undefined,
    );
    for (const spy of disposeSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }

    const erosion = createLivingHydraulicErosionState(grid);
    applyFlashFloodErosionBurst(grid, flow, erosion, 0.85);
    expect(erosion.activeBoulderCount).toBeGreaterThan(0);

    resetLivingHydraulicErosionState(erosion);
    expect(erosion.activeBoulderCount).toBe(0);
    expect(erosion.activeShoalCount).toBe(0);
    expect(erosion.tick).toBe(0);

    disposeLivingHydraulicErosionState(erosion);
    expect(erosion.activePlumeCount).toBe(0);
    expect(erosion.carvedDepth.every((v) => v === 0)).toBe(true);
    expect(erosion.depositedSediment.every((v) => v === 0)).toBe(true);
  });
});
