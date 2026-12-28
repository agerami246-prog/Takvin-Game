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
  createLivingWaterFlowState,
  setLivingWaterDepth,
} from '../livingWaterFlowEngine';
import { createLivingSoilMoistureState } from '../livingSoilMoistureEngine';
import { createLivingAtmosphereState } from '../livingAtmosphereLightingEngine';
import { createLivingWeatherCloudsState } from '../livingWeatherCloudsEngine';
import { createLivingCoralReefState } from '../livingCoralReefEngine';
import {
  applyMangroveEstuaryToTerrainColors,
  createLivingMangroveEstuarySnapshot,
  createLivingMangroveEstuaryState,
  disposeLivingMangroveEstuaryResources,
  disposeLivingMangroveEstuaryState,
  LIVING_MANGROVE_ESTUARY_SCHEMA_VERSION,
  MANGROVE_KIND_AVICENNIA,
  MANGROVE_KIND_ESTUARY_SHRUB,
  MANGROVE_KIND_STILT,
  MAX_LIVING_ESTUARY_MOTES,
  MAX_LIVING_MANGROVE_TREES,
  MAX_LIVING_PNEUMATOPHORES,
  pruneMangroveRootsAndCanopy,
  resetLivingMangroveEstuary,
  restoreLivingMangroveEstuarySnapshot,
  sampleLivingMangroveEstuarySummary,
  stepLivingMangroveEstuary,
  triggerMangroveTidalSurgeBurst,
  writeLivingEstuaryMoteMatrices,
  writeLivingMangroveTreeMatrices,
  writeLivingPneumatophoreMatrices,
} from '../livingMangroveEstuaryEngine';

function buildEstuaryTestTerrain() {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.2,
    minHeight: 0,
    maxHeight: 10,
    initialHeight: 4.2,
  });
  // Carve a broad shallow tidal estuary flat
  for (let z = 2; z <= 13; z += 1) {
    for (let x = 2; x <= 13; x += 1) {
      setTerrainHeight(grid, x, z, 0.9);
    }
  }
  recomputeTerrainSlopesAndSoil(grid);

  const flow = createLivingWaterFlowState(grid);
  const moisture = createLivingSoilMoistureState(grid);
  for (let z = 2; z <= 13; z += 1) {
    for (let x = 2; x <= 13; x += 1) {
      setLivingWaterDepth(flow, x, z, 0.35);
      moisture.moisture[z * grid.width + x] = 0.72;
    }
  }
  return { grid, flow, moisture };
}

describe('livingMangroveEstuaryEngine (Phase 35)', () => {
  it('creates deterministic living mangrove estuary state with trees, pneumatophores, and motes', () => {
    const { grid, flow, moisture } = buildEstuaryTestTerrain();
    const estuaryA = createLivingMangroveEstuaryState(grid, { flow, moisture, seedTrees: true });
    const estuaryB = createLivingMangroveEstuaryState(grid, { flow, moisture, seedTrees: true });

    expect(estuaryA.width).toBe(16);
    expect(estuaryA.height).toBe(16);
    expect(estuaryA.cellCount).toBe(256);
    expect(estuaryA.treeCapacity).toBe(MAX_LIVING_MANGROVE_TREES);
    expect(estuaryA.pneumatophoreCapacity).toBe(MAX_LIVING_PNEUMATOPHORES);
    expect(estuaryA.moteCapacity).toBe(MAX_LIVING_ESTUARY_MOTES);
    expect(estuaryA.activeTreeCount).toBeGreaterThan(0);
    expect(estuaryA.activePneumatophoreCount).toBeGreaterThan(0);
    expect(estuaryA.activeMoteCount).toBeGreaterThan(0);
    expect(estuaryA.enabled).toBe(true);
    expect(estuaryA.tick).toBe(0);

    // Deterministic seeding across runs
    expect(estuaryA.activeTreeCount).toBe(estuaryB.activeTreeCount);
    expect(Array.from(estuaryA.treeCellX)).toEqual(Array.from(estuaryB.treeCellX));
    expect(Array.from(estuaryA.treeCellZ)).toEqual(Array.from(estuaryB.treeCellZ));
    expect(Number.isFinite(estuaryA.estuaryWorldX)).toBe(true);
    expect(Number.isFinite(estuaryA.estuaryWorldY)).toBe(true);
    expect(Number.isFinite(estuaryA.estuaryWorldZ)).toBe(true);
  });

  it('samples summary with accurate metrics and Persian status copy', () => {
    const { grid, flow, moisture } = buildEstuaryTestTerrain();
    const estuary = createLivingMangroveEstuaryState(grid, { flow, moisture });
    const summary = sampleLivingMangroveEstuarySummary(estuary);

    expect(summary.enabled).toBe(true);
    expect(summary.activeTreeCount).toBe(estuary.activeTreeCount);
    expect(summary.activePneumatophoreCount).toBe(estuary.activePneumatophoreCount);
    expect(summary.activeMoteCount).toBe(estuary.activeMoteCount);
    expect(summary.isSurging).toBe(false);
    expect(summary.statusFa.length).toBeGreaterThan(0);
  });

  it('steps simulation safely with cross-system synergies and guards non-finite inputs', () => {
    const { grid, flow, moisture } = buildEstuaryTestTerrain();
    const atmosphere = createLivingAtmosphereState(grid, 'snowy_night');
    const weather = createLivingWeatherCloudsState(grid, { flow, seedClouds: true });
    const coralReef = createLivingCoralReefState(grid, { flow, moisture, seedReefs: true });
    const estuary = createLivingMangroveEstuaryState(grid, { flow, moisture, coralReef });

    stepLivingMangroveEstuary(grid, estuary, 0.04, {
      flow,
      moisture,
      atmosphere,
      weather,
      coralReef,
    });
    expect(estuary.tick).toBe(1);
    expect(estuary.elapsedSimTime).toBeCloseTo(0.04, 3);
    expect(estuary.estuaryGlow01).toBeGreaterThan(0.3);

    // Non-finite and negative deltas never corrupt state
    stepLivingMangroveEstuary(grid, estuary, Number.NaN, { flow, moisture });
    stepLivingMangroveEstuary(grid, estuary, Number.POSITIVE_INFINITY, { flow, moisture });
    stepLivingMangroveEstuary(grid, estuary, -10, { flow, moisture });

    expect(Number.isFinite(estuary.elapsedSimTime)).toBe(true);
    expect(Number.isFinite(estuary.surgeBoost01)).toBe(true);
    expect(Number.isFinite(estuary.estuaryGlow01)).toBe(true);

    for (let i = 0; i < estuary.cellCount; i += 1) {
      expect(Number.isFinite(estuary.brackishSilt01[i])).toBe(true);
      expect(Number.isFinite(estuary.halophyteVitality01[i])).toBe(true);
      expect(Number.isFinite(estuary.salinitySediment01[i])).toBe(true);
    }
  });

  it('honors prefersReducedMotion by zeroing velocities, sway angles, and mote orbit drift', () => {
    const { grid, flow, moisture } = buildEstuaryTestTerrain();
    const estuary = createLivingMangroveEstuaryState(grid, { flow, moisture });
    const initialPhases = Float32Array.from(estuary.motePhase);

    stepLivingMangroveEstuary(grid, estuary, 0.05, {
      flow,
      moisture,
      prefersReducedMotion: true,
    });

    for (let t = 0; t < estuary.activeTreeCount; t += 1) {
      expect(estuary.mangroveVelocity[t]).toBe(0);
      expect(estuary.treeSwayAngle[t]).toBe(0);
      expect(estuary.treeSwayVelocity[t]).toBe(0);
    }
    for (let p = 0; p < estuary.activePneumatophoreCount; p += 1) {
      expect(estuary.pneumatophoreSwayAngle[p]).toBe(0);
    }
    for (let m = 0; m < estuary.activeMoteCount; m += 1) {
      expect(estuary.motePhase[m]).toBe(initialPhases[m]);
    }
  });

  it('triggers tidal surge burst, prunes canopy, and resets deterministically', () => {
    const { grid, flow, moisture } = buildEstuaryTestTerrain();
    const estuary = createLivingMangroveEstuaryState(grid, { flow, moisture });

    triggerMangroveTidalSurgeBurst(estuary, 0.95);
    expect(estuary.surgeBoost01).toBeCloseTo(0.95, 3);
    expect(estuary.totalSurgeEvents).toBe(1);
    const surgingSummary = sampleLivingMangroveEstuarySummary(estuary);
    expect(surgingSummary.isSurging).toBe(true);
    expect(surgingSummary.statusFa).toContain('جزرومدی');

    // Non-finite / zero surge intensity is safely ignored
    triggerMangroveTidalSurgeBurst(estuary, Number.NaN);
    expect(estuary.totalSurgeEvents).toBe(1);

    pruneMangroveRootsAndCanopy(estuary);
    expect(estuary.surgeBoost01).toBe(0);
    for (let t = 0; t < estuary.activeTreeCount; t += 1) {
      expect(estuary.mangroveVelocity[t]).toBe(0);
    }

    resetLivingMangroveEstuary(grid, estuary, { flow, moisture });
    expect(estuary.tick).toBe(0);
    expect(estuary.activeTreeCount).toBeGreaterThan(0);
  });

  it('preserves schemaVersion: 2 across snapshot creation and restoration', () => {
    const { grid, flow, moisture } = buildEstuaryTestTerrain();
    const estuary = createLivingMangroveEstuaryState(grid, { flow, moisture });

    triggerMangroveTidalSurgeBurst(estuary, 0.8);
    stepLivingMangroveEstuary(grid, estuary, 0.05, { flow, moisture });

    const snapshot = createLivingMangroveEstuarySnapshot(estuary);
    expect(snapshot.schemaVersion).toBe(LIVING_MANGROVE_ESTUARY_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.totalSurgeEvents).toBe(estuary.totalSurgeEvents);

    const restored = restoreLivingMangroveEstuarySnapshot(grid, snapshot);
    expect(restored).not.toBeNull();
    if (restored) {
      expect(restored.width).toBe(estuary.width);
      expect(restored.height).toBe(estuary.height);
      expect(restored.totalSurgeEvents).toBe(estuary.totalSurgeEvents);
      expect(restored.activeTreeCount).toBeGreaterThan(0);
      expect(restored.activePneumatophoreCount).toBeGreaterThan(0);
    }

    const invalidSnapshot = { ...snapshot, schemaVersion: 99 as unknown as 2 };
    expect(restoreLivingMangroveEstuarySnapshot(grid, invalidSnapshot)).toBeNull();
  });

  it('tints terrain geometry vertex colors cleanly without out-of-range values', () => {
    const { grid, flow, moisture } = buildEstuaryTestTerrain();
    const estuary = createLivingMangroveEstuaryState(grid, { flow, moisture });
    const geometry = createDynamicTerrainGeometry(grid);
    syncTerrainNormalsAndColors({ geometry, grid });

    const tinted = applyMangroveEstuaryToTerrainColors({ geometry, grid, estuary });
    expect(tinted).toBeGreaterThan(0);

    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    const arr = colorAttr.array as Float32Array;
    for (let i = 0; i < arr.length; i += 1) {
      expect(Number.isFinite(arr[i])).toBe(true);
      expect(arr[i]).toBeGreaterThanOrEqual(0);
      expect(arr[i]).toBeLessThanOrEqual(1);
    }

    const disabledTinted = applyMangroveEstuaryToTerrainColors({
      geometry,
      grid,
      estuary: { ...estuary, enabled: false },
    });
    expect(disabledTinted).toBe(0);

    geometry.dispose();
  });

  it('writes finite instance matrices for all 3 mangrove kinds, pneumatophores, and motes', () => {
    const { grid, flow, moisture } = buildEstuaryTestTerrain();
    const estuary = createLivingMangroveEstuaryState(grid, { flow, moisture });

    const treeMatrices = new Float32Array(MAX_LIVING_MANGROVE_TREES * 16);
    const pneumMatrices = new Float32Array(MAX_LIVING_PNEUMATOPHORES * 16);
    const moteMatrices = new Float32Array(MAX_LIVING_ESTUARY_MOTES * 16);

    const stiltCount = writeLivingMangroveTreeMatrices(
      grid,
      estuary,
      treeMatrices,
      MANGROVE_KIND_STILT,
    );
    const avicenniaCount = writeLivingMangroveTreeMatrices(
      grid,
      estuary,
      treeMatrices,
      MANGROVE_KIND_AVICENNIA,
    );
    const shrubCount = writeLivingMangroveTreeMatrices(
      grid,
      estuary,
      treeMatrices,
      MANGROVE_KIND_ESTUARY_SHRUB,
    );
    expect(stiltCount + avicenniaCount + shrubCount).toBe(estuary.activeTreeCount);

    const pneumCount = writeLivingPneumatophoreMatrices(grid, estuary, pneumMatrices);
    expect(pneumCount).toBe(estuary.activePneumatophoreCount);

    const moteCount = writeLivingEstuaryMoteMatrices(estuary, moteMatrices, {
      prefersReducedMotion: true,
    });
    expect(moteCount).toBe(estuary.activeMoteCount);

    for (let i = 0; i < pneumCount * 16; i += 1) {
      expect(Number.isFinite(pneumMatrices[i])).toBe(true);
    }
    for (let i = 0; i < moteCount * 16; i += 1) {
      expect(Number.isFinite(moteMatrices[i])).toBe(true);
    }

    // Undersized buffer guard
    expect(writeLivingMangroveTreeMatrices(grid, estuary, new Float32Array(4))).toBe(0);
  });

  it('disposes estuary state and Three.js resources cleanly', () => {
    const { grid, flow, moisture } = buildEstuaryTestTerrain();
    const estuary = createLivingMangroveEstuaryState(grid, { flow, moisture });

    const mockDispose = vi.fn();
    disposeLivingMangroveEstuaryResources([{ dispose: mockDispose }, null, undefined]);
    expect(mockDispose).toHaveBeenCalledTimes(1);

    disposeLivingMangroveEstuaryState(estuary);
    expect(estuary.enabled).toBe(false);
    expect(estuary.activeTreeCount).toBe(0);
    expect(estuary.activePneumatophoreCount).toBe(0);
    expect(estuary.activeMoteCount).toBe(0);
  });
});
