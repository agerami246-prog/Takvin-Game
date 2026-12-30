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
import { createLivingAtmosphereState } from '../livingAtmosphereLightingEngine';
import {
  applyCoralReefToTerrainColors,
  CORAL_KIND_ANEMONE,
  CORAL_KIND_KELP,
  CORAL_KIND_STAGHORN,
  createLivingCoralReefSnapshot,
  createLivingCoralReefState,
  disposeLivingCoralReefResources,
  disposeLivingCoralReefState,
  LIVING_CORAL_REEF_SCHEMA_VERSION,
  MAX_LIVING_KELP_FRONDS,
  MAX_LIVING_PLANKTON_MOTES,
  MAX_LIVING_REEF_CLUSTERS,
  pruneCoralAndKelp,
  resetLivingCoralReef,
  restoreLivingCoralReefSnapshot,
  sampleLivingCoralReefSummary,
  stepLivingCoralReef,
  triggerCoralReefSpawningBurst,
  writeLivingCoralReefClusterMatrices,
  writeLivingKelpFrondMatrices,
  writeLivingPlanktonMoteMatrices,
} from '../livingCoralReefEngine';

function buildTestTerrain() {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.2,
    minHeight: 0,
    maxHeight: 10,
    initialHeight: 4.0,
  });
  // Carve a shallow lagoon depression
  for (let z = 3; z <= 12; z += 1) {
    for (let x = 3; x <= 12; x += 1) {
      setTerrainHeight(grid, x, z, 1.8);
    }
  }
  recomputeTerrainSlopesAndSoil(grid);
  const flow = createLivingWaterFlowState(grid);
  for (let z = 3; z <= 12; z += 1) {
    for (let x = 3; x <= 12; x += 1) {
      setLivingWaterDepth(flow, x, z, 0.85);
    }
  }
  return { grid, flow };
}

describe('livingCoralReefEngine (Phase 34)', () => {
  it('creates living coral reef state with valid dimensions and initial seeded polyps', () => {
    const { grid, flow } = buildTestTerrain();
    const reef = createLivingCoralReefState(grid, { flow, seedReefs: true });

    expect(reef.width).toBe(16);
    expect(reef.height).toBe(16);
    expect(reef.cellCount).toBe(256);
    expect(reef.clusterCapacity).toBe(MAX_LIVING_REEF_CLUSTERS);
    expect(reef.kelpCapacity).toBe(MAX_LIVING_KELP_FRONDS);
    expect(reef.moteCapacity).toBe(MAX_LIVING_PLANKTON_MOTES);
    expect(reef.activeClusterCount).toBeGreaterThan(0);
    expect(reef.activeKelpCount).toBeGreaterThan(0);
    expect(reef.activePlanktonCount).toBeGreaterThan(0);
    expect(reef.enabled).toBe(true);
    expect(reef.tick).toBe(0);
  });

  it('samples summary with accurate counts and Persian status string', () => {
    const { grid, flow } = buildTestTerrain();
    const reef = createLivingCoralReefState(grid, { flow });
    const summary = sampleLivingCoralReefSummary(reef);

    expect(summary.enabled).toBe(true);
    expect(summary.activeClusterCount).toBe(reef.activeClusterCount);
    expect(summary.activeKelpCount).toBe(reef.activeKelpCount);
    expect(summary.activePlanktonCount).toBe(reef.activePlanktonCount);
    expect(summary.isSpawning).toBe(false);
    expect(typeof summary.statusFa).toBe('string');
    expect(summary.statusFa.length).toBeGreaterThan(0);
  });

  it('steps simulation cleanly and handles non-finite inputs without NaN or throwing', () => {
    const { grid, flow } = buildTestTerrain();
    const reef = createLivingCoralReefState(grid, { flow });

    // Normal step
    stepLivingCoralReef(grid, flow, reef, 0.03);
    expect(reef.tick).toBe(1);
    expect(reef.elapsedSimTime).toBeCloseTo(0.03, 3);

    // Non-finite delta steps
    stepLivingCoralReef(grid, flow, reef, NaN);
    stepLivingCoralReef(grid, flow, reef, Infinity);
    stepLivingCoralReef(grid, flow, reef, -5);
    expect(Number.isFinite(reef.elapsedSimTime)).toBe(true);

    for (let i = 0; i < reef.cellCount; i += 1) {
      expect(Number.isFinite(reef.calcareousCrust01[i])).toBe(true);
      expect(Number.isFinite(reef.polypVitality01[i])).toBe(true);
      expect(Number.isFinite(reef.bleaching01[i])).toBe(true);
    }
  });

  it('supports prefersReducedMotion by zeroing velocities and avoiding rapid oscillation', () => {
    const { grid, flow } = buildTestTerrain();
    const reef = createLivingCoralReefState(grid, { flow });

    stepLivingCoralReef(grid, flow, reef, 0.05, { prefersReducedMotion: true });
    expect(reef.tick).toBe(1);

    for (let k = 0; k < reef.activeKelpCount; k += 1) {
      expect(reef.kelpSwayAngle[k]).toBe(0);
      expect(reef.kelpSwayVelocity[k]).toBe(0);
    }
    for (let c = 0; c < reef.activeClusterCount; c += 1) {
      expect(reef.reefVelocity[c]).toBe(0);
    }
  });

  it('triggers synchronous coral spawning burst, enhancing vitality and plankton motes', () => {
    const { grid, flow } = buildTestTerrain();
    const reef = createLivingCoralReefState(grid, { flow });
    const initialEvents = reef.totalSpawningEvents;

    triggerCoralReefSpawningBurst(reef, 1.0);
    expect(reef.spawningBoost01).toBe(1.0);
    expect(reef.totalSpawningEvents).toBe(initialEvents + 1);

    const summary = sampleLivingCoralReefSummary(reef);
    expect(summary.isSpawning).toBe(true);
    expect(summary.statusFa).toContain('شکوفایی');
  });

  it('prunes and resets coral and kelp colonies non-destructively', () => {
    const { grid, flow } = buildTestTerrain();
    const reef = createLivingCoralReefState(grid, { flow });

    stepLivingCoralReef(grid, flow, reef, 0.1);
    pruneCoralAndKelp(reef);

    for (let i = 0; i < reef.cellCount; i += 1) {
      expect(reef.polypVitality01[i]).toBeLessThanOrEqual(1.0);
    }

    resetLivingCoralReef(grid, reef);
    expect(reef.spawningBoost01).toBe(0);
    expect(reef.activeClusterCount).toBeGreaterThan(0);
  });

  it('disposes state and external Three.js resources cleanly', () => {
    const { grid, flow } = buildTestTerrain();
    const reef = createLivingCoralReefState(grid, { flow });

    const mockDispose = vi.fn();
    disposeLivingCoralReefResources([{ dispose: mockDispose }, null, undefined]);
    expect(mockDispose).toHaveBeenCalledTimes(1);

    disposeLivingCoralReefState(reef);
    expect(reef.activeClusterCount).toBe(0);
    expect(reef.activeKelpCount).toBe(0);
    expect(reef.activePlanktonCount).toBe(0);
  });

  it('creates and restores snapshots preserving schemaVersion: 2', () => {
    const { grid, flow } = buildTestTerrain();
    const reef = createLivingCoralReefState(grid, { flow });

    triggerCoralReefSpawningBurst(reef, 0.8);
    stepLivingCoralReef(grid, flow, reef, 0.05);

    const snapshot = createLivingCoralReefSnapshot(reef);
    expect(snapshot.schemaVersion).toBe(LIVING_CORAL_REEF_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.totalSpawningEvents).toBe(reef.totalSpawningEvents);

    const restored = restoreLivingCoralReefSnapshot(grid, snapshot);
    expect(restored).not.toBeNull();
    if (restored) {
      expect(restored.width).toBe(reef.width);
      expect(restored.height).toBe(reef.height);
      expect(restored.totalSpawningEvents).toBe(reef.totalSpawningEvents);
    }

    // Invalid schema version rejection
    const invalidSnapshot = { ...snapshot, schemaVersion: 99 as any };
    expect(restoreLivingCoralReefSnapshot(grid, invalidSnapshot)).toBeNull();
  });

  it('applies coral reef calcification and polyp tints to terrain geometry vertex colors', () => {
    const { grid, flow } = buildTestTerrain();
    const reef = createLivingCoralReefState(grid, { flow });
    const geometry = createDynamicTerrainGeometry(grid);
    syncTerrainNormalsAndColors({ geometry, grid });

    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    expect(colorAttr).toBeDefined();

    const tinted = applyCoralReefToTerrainColors({ geometry, grid, coralReef: reef });
    expect(tinted).toBeGreaterThan(0);

    const arr = colorAttr.array as Float32Array;
    for (let i = 0; i < arr.length; i += 1) {
      expect(Number.isFinite(arr[i])).toBe(true);
      expect(arr[i]).toBeGreaterThanOrEqual(0);
      expect(arr[i]).toBeLessThanOrEqual(1);
    }

    geometry.dispose();

    // Safe handling of null/disabled cases
    const disabledTinted = applyCoralReefToTerrainColors({
      geometry,
      grid,
      coralReef: { ...reef, enabled: false },
    });
    expect(disabledTinted).toBe(0);
  });

  it('writes instance matrices for clusters, kelp fronds, and plankton motes without error', () => {
    const { grid, flow } = buildTestTerrain();
    const reef = createLivingCoralReefState(grid, { flow });

    const clusterMatrices = new Float32Array(MAX_LIVING_REEF_CLUSTERS * 16);
    const kelpMatrices = new Float32Array(MAX_LIVING_KELP_FRONDS * 16);
    const planktonMatrices = new Float32Array(MAX_LIVING_PLANKTON_MOTES * 16);

    const writtenStaghorn = writeLivingCoralReefClusterMatrices(
      grid,
      reef,
      clusterMatrices,
      CORAL_KIND_STAGHORN,
    );
    expect(writtenStaghorn).toBeGreaterThanOrEqual(0);

    const writtenAnemone = writeLivingCoralReefClusterMatrices(
      grid,
      reef,
      clusterMatrices,
      CORAL_KIND_ANEMONE,
    );
    expect(writtenAnemone).toBeGreaterThanOrEqual(0);

    const writtenKelp = writeLivingKelpFrondMatrices(grid, reef, kelpMatrices);
    expect(writtenKelp).toBe(reef.activeKelpCount);

    const writtenPlankton = writeLivingPlanktonMoteMatrices(reef, planktonMatrices);
    expect(writtenPlankton).toBe(reef.activePlanktonCount);

    for (let i = 0; i < writtenKelp * 16; i += 1) {
      expect(Number.isFinite(kelpMatrices[i])).toBe(true);
    }
  });
});
