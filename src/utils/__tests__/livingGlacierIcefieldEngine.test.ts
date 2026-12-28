import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  createLivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
  setTerrainHeight,
} from '../livingTerrainGridEngine';
import { createDynamicTerrainGeometry } from '../livingTerrainMeshEngine';
import { syncTerrainNormalsAndColors } from '../livingTerrainShadingEngine';
import { createLivingWaterFlowState } from '../livingWaterFlowEngine';
import { createLivingSoilMoistureState } from '../livingSoilMoistureEngine';
import { createLivingAtmosphereState } from '../livingAtmosphereLightingEngine';
import { createLivingSnowAccumulationState } from '../livingSnowAccumulationEngine';
import { createLivingGeothermalVentsState } from '../livingGeothermalVentsEngine';
import { createLivingAeolianWindState } from '../livingAeolianWindEngine';
import {
  applyGlacierIcefieldToTerrainColors,
  createLivingGlacierIcefieldSnapshot,
  createLivingGlacierIcefieldState,
  disposeLivingGlacierIcefieldResources,
  disposeLivingGlacierIcefieldState,
  GLACIER_KIND_PENITENTE,
  GLACIER_KIND_SERAC,
  GLACIER_KIND_SHELF,
  LIVING_GLACIER_ICEFIELD_SCHEMA_VERSION,
  MAX_LIVING_GLACIER_FORMATIONS,
  MAX_LIVING_MORAINE_RIDGES,
  MAX_LIVING_SPINDRIFT_MOTES,
  resetLivingGlacierIcefield,
  restoreLivingGlacierIcefieldSnapshot,
  sampleLivingGlacierIcefieldSummary,
  stepLivingGlacierIcefield,
  triggerGlacierAdvanceSurge,
  triggerGlacierCalvingMelt,
  writeLivingGlacierFormationMatrices,
  writeLivingMoraineRidgeMatrices,
  writeLivingSpindriftMoteMatrices,
} from '../livingGlacierIcefieldEngine';

function buildAlpineTestTerrain() {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.2,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 1.5,
  });

  // Raise a broad alpine glacier plateau in the center
  for (let z = 3; z <= 12; z += 1) {
    for (let x = 3; x <= 12; x += 1) {
      const dist = Math.hypot(x - 7.5, z - 7.5);
      const elevation = Math.max(2.0, 9.6 - dist * 0.72);
      setTerrainHeight(grid, x, z, elevation);
    }
  }
  recomputeTerrainSlopesAndSoil(grid);

  const flow = createLivingWaterFlowState(grid);
  const moisture = createLivingSoilMoistureState(grid);
  const snow = createLivingSnowAccumulationState(grid, { seedAlpineCaps: true });
  return { grid, flow, moisture, snow };
}

describe('livingGlacierIcefieldEngine (Phase 36)', () => {
  it('creates deterministic living glacier icefield state with formations, moraines, and spindrift motes', () => {
    const { grid, snow } = buildAlpineTestTerrain();
    const glacierA = createLivingGlacierIcefieldState(grid, { snow, seedFormations: true });
    const glacierB = createLivingGlacierIcefieldState(grid, { snow, seedFormations: true });

    expect(glacierA.width).toBe(16);
    expect(glacierA.height).toBe(16);
    expect(glacierA.cellCount).toBe(256);
    expect(glacierA.formationCapacity).toBe(MAX_LIVING_GLACIER_FORMATIONS);
    expect(glacierA.moraineCapacity).toBe(MAX_LIVING_MORAINE_RIDGES);
    expect(glacierA.moteCapacity).toBe(MAX_LIVING_SPINDRIFT_MOTES);
    expect(glacierA.activeFormationCount).toBeGreaterThan(0);
    expect(glacierA.activeMoraineCount).toBeGreaterThan(0);
    expect(glacierA.activeMoteCount).toBeGreaterThan(0);
    expect(glacierA.enabled).toBe(true);
    expect(glacierA.tick).toBe(0);

    // Deterministic seeding across runs
    expect(glacierA.activeFormationCount).toBe(glacierB.activeFormationCount);
    expect(Array.from(glacierA.formationCellX)).toEqual(Array.from(glacierB.formationCellX));
    expect(Array.from(glacierA.formationCellZ)).toEqual(Array.from(glacierB.formationCellZ));
    expect(Number.isFinite(glacierA.glacierWorldX)).toBe(true);
    expect(Number.isFinite(glacierA.glacierWorldY)).toBe(true);
    expect(Number.isFinite(glacierA.glacierWorldZ)).toBe(true);
  });

  it('samples summary with accurate metrics and Persian status copy', () => {
    const { grid, snow } = buildAlpineTestTerrain();
    const glacier = createLivingGlacierIcefieldState(grid, { snow });
    const summary = sampleLivingGlacierIcefieldSummary(glacier);

    expect(summary.enabled).toBe(true);
    expect(summary.activeFormationCount).toBe(glacier.activeFormationCount);
    expect(summary.activeMoraineCount).toBe(glacier.activeMoraineCount);
    expect(summary.activeMoteCount).toBe(glacier.activeMoteCount);
    expect(summary.isSurging).toBe(false);
    expect(summary.isCalving).toBe(false);
    expect(summary.statusFa.length).toBeGreaterThan(0);
  });

  it('steps simulation safely with cross-system synergies and guards non-finite inputs', () => {
    const { grid, flow, moisture, snow } = buildAlpineTestTerrain();
    const atmosphere = createLivingAtmosphereState(grid, 'snowy_night');
    const geothermal = createLivingGeothermalVentsState(grid, { seedVents: true, flow });
    const aeolian = createLivingAeolianWindState(grid, { seedDunes: true, flow });
    const glacier = createLivingGlacierIcefieldState(grid, { snow, geothermal });

    stepLivingGlacierIcefield(grid, glacier, 0.05, {
      flow,
      moisture,
      atmosphere,
      snow,
      geothermal,
      aeolian,
    });
    expect(glacier.tick).toBe(1);
    expect(glacier.elapsedSimTime).toBeCloseTo(0.05, 3);
    expect(glacier.iceGlow01).toBeGreaterThan(0.4);

    // Non-finite and negative deltas never corrupt state
    stepLivingGlacierIcefield(grid, glacier, Number.NaN, { flow, moisture, snow });
    stepLivingGlacierIcefield(grid, glacier, Number.POSITIVE_INFINITY, { flow, moisture, snow });
    stepLivingGlacierIcefield(grid, glacier, -5, { flow, moisture, snow });

    expect(Number.isFinite(glacier.elapsedSimTime)).toBe(true);
    expect(Number.isFinite(glacier.glaciationSurge01)).toBe(true);
    expect(Number.isFinite(glacier.calvingPulse01)).toBe(true);
    expect(Number.isFinite(glacier.iceGlow01)).toBe(true);

    for (let i = 0; i < glacier.cellCount; i += 1) {
      expect(Number.isFinite(glacier.iceThickness01[i])).toBe(true);
      expect(Number.isFinite(glacier.firnCompaction01[i])).toBe(true);
      expect(Number.isFinite(glacier.moraineSediment01[i])).toBe(true);
    }
  });

  it('honors prefersReducedMotion by zeroing velocities, creak angles, and spindrift drift', () => {
    const { grid, flow, moisture, snow } = buildAlpineTestTerrain();
    const glacier = createLivingGlacierIcefieldState(grid, { snow });
    const initialPhases = Float32Array.from(glacier.motePhase);

    stepLivingGlacierIcefield(grid, glacier, 0.05, {
      flow,
      moisture,
      snow,
      prefersReducedMotion: true,
    });

    for (let f = 0; f < glacier.activeFormationCount; f += 1) {
      expect(glacier.glacierVelocity[f]).toBe(0);
      expect(glacier.formationCreakAngle[f]).toBe(0);
      expect(glacier.formationCreakVelocity[f]).toBe(0);
    }
    for (let m = 0; m < glacier.activeMoteCount; m += 1) {
      expect(glacier.motePhase[m]).toBe(initialPhases[m]);
    }
  });

  it('triggers advance surge, releases calving meltwater into flow & moisture, and resets deterministically', () => {
    const { grid, flow, moisture, snow } = buildAlpineTestTerrain();
    const glacier = createLivingGlacierIcefieldState(grid, { snow });

    triggerGlacierAdvanceSurge(glacier, 0.92);
    expect(glacier.glaciationSurge01).toBeCloseTo(0.92, 3);
    expect(glacier.totalAdvanceSurges).toBe(1);
    const surgingSummary = sampleLivingGlacierIcefieldSummary(glacier);
    expect(surgingSummary.isSurging).toBe(true);
    expect(surgingSummary.statusFa).toContain('یخبندان');

    // Non-finite intensity is ignored
    triggerGlacierAdvanceSurge(glacier, Number.NaN);
    expect(glacier.totalAdvanceSurges).toBe(1);

    let totalWaterBefore = 0;
    for (let i = 0; i < flow.waterDepth.length; i += 1) totalWaterBefore += flow.waterDepth[i];

    triggerGlacierCalvingMelt(glacier, 0.85, { flow, moisture });
    expect(glacier.totalCalvingEvents).toBe(1);
    expect(glacier.calvingPulse01).toBeCloseTo(0.85, 3);
    const calvingSummary = sampleLivingGlacierIcefieldSummary(glacier);
    expect(calvingSummary.isCalving).toBe(true);
    expect(calvingSummary.statusFa).toContain('ریزش');

    let totalWaterAfter = 0;
    for (let i = 0; i < flow.waterDepth.length; i += 1) totalWaterAfter += flow.waterDepth[i];
    expect(totalWaterAfter).toBeGreaterThan(totalWaterBefore);

    resetLivingGlacierIcefield(grid, glacier, { snow });
    expect(glacier.tick).toBe(0);
    expect(glacier.glaciationSurge01).toBe(0);
    expect(glacier.calvingPulse01).toBe(0);
    expect(glacier.activeFormationCount).toBeGreaterThan(0);
  });

  it('preserves schemaVersion: 2 across snapshot creation and restoration', () => {
    const { grid, flow, moisture, snow } = buildAlpineTestTerrain();
    const glacier = createLivingGlacierIcefieldState(grid, { snow });

    triggerGlacierAdvanceSurge(glacier, 0.8);
    triggerGlacierCalvingMelt(glacier, 0.5, { flow, moisture });
    stepLivingGlacierIcefield(grid, glacier, 0.05, { flow, moisture, snow });

    const snapshot = createLivingGlacierIcefieldSnapshot(glacier);
    expect(snapshot.schemaVersion).toBe(LIVING_GLACIER_ICEFIELD_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.totalAdvanceSurges).toBe(glacier.totalAdvanceSurges);
    expect(snapshot.totalCalvingEvents).toBe(glacier.totalCalvingEvents);

    const restored = restoreLivingGlacierIcefieldSnapshot(grid, snapshot);
    expect(restored).not.toBeNull();
    if (restored) {
      expect(restored.width).toBe(glacier.width);
      expect(restored.height).toBe(glacier.height);
      expect(restored.totalAdvanceSurges).toBe(glacier.totalAdvanceSurges);
      expect(restored.totalCalvingEvents).toBe(glacier.totalCalvingEvents);
      expect(restored.activeFormationCount).toBeGreaterThan(0);
      expect(restored.activeMoraineCount).toBeGreaterThan(0);
    }

    const invalidSnapshot = { ...snapshot, schemaVersion: 99 as unknown as 2 };
    expect(restoreLivingGlacierIcefieldSnapshot(grid, invalidSnapshot)).toBeNull();
  });

  it('tints terrain geometry vertex colors cleanly without out-of-range values', () => {
    const { grid, snow } = buildAlpineTestTerrain();
    const glacier = createLivingGlacierIcefieldState(grid, { snow });
    const geometry = createDynamicTerrainGeometry(grid);
    syncTerrainNormalsAndColors({ geometry, grid });

    const tinted = applyGlacierIcefieldToTerrainColors({ geometry, grid, glacier });
    expect(tinted).toBeGreaterThan(0);

    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    const arr = colorAttr.array as Float32Array;
    for (let i = 0; i < arr.length; i += 1) {
      expect(Number.isFinite(arr[i])).toBe(true);
      expect(arr[i]).toBeGreaterThanOrEqual(0);
      expect(arr[i]).toBeLessThanOrEqual(1);
    }

    const disabledTinted = applyGlacierIcefieldToTerrainColors({
      geometry,
      grid,
      glacier: { ...glacier, enabled: false },
    });
    expect(disabledTinted).toBe(0);

    geometry.dispose();
  });

  it('writes finite instance matrices for all 3 glacier kinds, moraine ridges, and spindrift motes', () => {
    const { grid, snow } = buildAlpineTestTerrain();
    const glacier = createLivingGlacierIcefieldState(grid, { snow });

    const formationMatrices = new Float32Array(MAX_LIVING_GLACIER_FORMATIONS * 16);
    const moraineMatrices = new Float32Array(MAX_LIVING_MORAINE_RIDGES * 16);
    const moteMatrices = new Float32Array(MAX_LIVING_SPINDRIFT_MOTES * 16);

    const seracCount = writeLivingGlacierFormationMatrices(
      grid,
      glacier,
      formationMatrices,
      GLACIER_KIND_SERAC,
    );
    const shelfCount = writeLivingGlacierFormationMatrices(
      grid,
      glacier,
      formationMatrices,
      GLACIER_KIND_SHELF,
    );
    const penitenteCount = writeLivingGlacierFormationMatrices(
      grid,
      glacier,
      formationMatrices,
      GLACIER_KIND_PENITENTE,
    );
    expect(seracCount + shelfCount + penitenteCount).toBe(glacier.activeFormationCount);

    const moraineCount = writeLivingMoraineRidgeMatrices(grid, glacier, moraineMatrices);
    expect(moraineCount).toBe(glacier.activeMoraineCount);

    const moteCount = writeLivingSpindriftMoteMatrices(glacier, moteMatrices, {
      prefersReducedMotion: true,
    });
    expect(moteCount).toBe(glacier.activeMoteCount);

    for (let i = 0; i < moraineCount * 16; i += 1) {
      expect(Number.isFinite(moraineMatrices[i])).toBe(true);
    }
    for (let i = 0; i < moteCount * 16; i += 1) {
      expect(Number.isFinite(moteMatrices[i])).toBe(true);
    }

    // Undersized buffer guard
    expect(writeLivingGlacierFormationMatrices(grid, glacier, new Float32Array(4))).toBe(0);
    expect(writeLivingMoraineRidgeMatrices(grid, glacier, new Float32Array(4))).toBe(0);
    expect(writeLivingSpindriftMoteMatrices(glacier, new Float32Array(4))).toBe(0);
  });

  it('disposes glacier state and Three.js resources cleanly', () => {
    const { grid, snow } = buildAlpineTestTerrain();
    const glacier = createLivingGlacierIcefieldState(grid, { snow });

    const mockDispose = vi.fn();
    disposeLivingGlacierIcefieldResources([{ dispose: mockDispose }, null, undefined]);
    expect(mockDispose).toHaveBeenCalledTimes(1);

    disposeLivingGlacierIcefieldState(glacier);
    expect(glacier.enabled).toBe(false);
    expect(glacier.activeFormationCount).toBe(0);
    expect(glacier.activeMoraineCount).toBe(0);
    expect(glacier.activeMoteCount).toBe(0);
  });
});
