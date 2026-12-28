import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createLivingTerrainGrid } from '../livingTerrainGridEngine';
import { createLivingWaterFlowState, stepLivingWaterFlow } from '../livingWaterFlowEngine';
import { createLivingSpringPlacementState, plantLivingSpring } from '../livingSpringPlacementEngine';
import { createLivingDayNightPaletteState, setDayNightStage } from '../livingDayNightPaletteEngine';
import { createLivingAtmosphereState } from '../livingAtmosphereLightingEngine';
import { sculptCuratedPreviewTerrain } from '../terraformingPreviewZoning';
import {
  createLivingLuminousFirefliesState,
  createLuminousFirefliesSnapshot,
  disposeLivingLuminousFirefliesResources,
  disposeLivingLuminousFirefliesState,
  LUMINOUS_FIREFLIES_SCHEMA_VERSION,
  MAX_OBELISK_MOTES,
  MAX_SPRING_FIREFLIES,
  restoreLuminousFirefliesSnapshot,
  sampleLivingLuminousFirefliesSummary,
  setLuminousFirefliesEnabled,
  setLuminousFirefliesObeliskAnchor,
  stepLivingLuminousFireflies,
  triggerFirefliesPulseSurge,
  writeObeliskMoteColors,
  writeObeliskMoteMatrices,
  writeSpringFireflyColors,
  writeSpringFireflyMatrices,
} from '../livingLuminousFirefliesEngine';

function createTestCuratedWorld() {
  const grid = createLivingTerrainGrid({
    width: 24,
    height: 24,
    cellSize: 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 0,
  });
  const flow = createLivingWaterFlowState(grid);
  sculptCuratedPreviewTerrain(grid, flow);
  for (let i = 0; i < 6; i += 1) {
    stepLivingWaterFlow(grid, flow, 0.08);
  }
  const springs = createLivingSpringPlacementState(grid);
  plantLivingSpring(grid, flow, springs, -0.5, -0.5, { waterRate: 0.5 });
  plantLivingSpring(grid, flow, springs, 3.5, 2.5, { waterRate: 0.4 });

  const dayNight = createLivingDayNightPaletteState('warm_day');
  const atmosphere = createLivingAtmosphereState(grid, 'golden_day');

  return { grid, flow, springs, dayNight, atmosphere };
}

describe('livingLuminousFirefliesEngine (Phase 39)', () => {
  it('creates initial deterministic state with valid schemaVersion 2 and buffers', () => {
    const { grid } = createTestCuratedWorld();
    const state = createLivingLuminousFirefliesState(grid, {
      obeliskAnchor: [1.2, 3.0, -0.8],
      obeliskHeight: 4.5,
    });

    expect(state.schemaVersion).toBe(LUMINOUS_FIREFLIES_SCHEMA_VERSION);
    expect(state.schemaVersion).toBe(2);
    expect(state.enabled).toBe(true);
    expect(state.activeObeliskMoteCount).toBe(MAX_OBELISK_MOTES);
    expect(state.activeFireflyCount).toBe(MAX_SPRING_FIREFLIES);
    expect(state.obeliskAnchorX).toBeCloseTo(1.2, 5);
    expect(state.obeliskAnchorY).toBeCloseTo(3.0, 5);
    expect(state.obeliskAnchorZ).toBeCloseTo(-0.8, 5);
    expect(state.obeliskHeight).toBe(4.5);

    expect(state.moteWorldX.length).toBe(MAX_OBELISK_MOTES);
    expect(state.fireflyWorldX.length).toBe(MAX_SPRING_FIREFLIES);

    for (let i = 0; i < MAX_OBELISK_MOTES; i += 1) {
      expect(Number.isFinite(state.moteWorldX[i])).toBe(true);
      expect(Number.isFinite(state.moteWorldY[i])).toBe(true);
      expect(Number.isFinite(state.moteWorldZ[i])).toBe(true);
      expect(state.moteScale[i]).toBeGreaterThan(0);
      expect(state.moteGlow[i]).toBeGreaterThan(0);
    }
  });

  it('handles empty or non-finite options gracefully with robust fallbacks', () => {
    const state = createLivingLuminousFirefliesState(null as any, {
      obeliskAnchor: [Number.NaN, Number.POSITIVE_INFINITY, -Number.NaN] as any,
      obeliskHeight: Number.NaN,
      initialTime: Number.NaN,
      initialSurge: Number.NaN,
    });

    expect(state.schemaVersion).toBe(2);
    expect(Number.isFinite(state.obeliskAnchorX)).toBe(true);
    expect(Number.isFinite(state.obeliskAnchorY)).toBe(true);
    expect(Number.isFinite(state.obeliskAnchorZ)).toBe(true);
    expect(state.obeliskHeight).toBeGreaterThan(0);
    expect(state.timeSeconds).toBe(0);
    expect(state.pulseSurge01).toBe(0);
  });

  it('steps golden motes and turquoise fireflies in-place without NaN or Infinity', () => {
    const { grid, springs, dayNight, atmosphere } = createTestCuratedWorld();
    const state = createLivingLuminousFirefliesState(grid);

    // Initial step
    stepLivingLuminousFireflies(grid, state, 0.05, { springs, dayNight, atmosphere });
    expect(state.timeSeconds).toBeCloseTo(0.05, 5);

    // Repeated steps
    for (let step = 0; step < 20; step += 1) {
      stepLivingLuminousFireflies(grid, state, 0.05, { springs, dayNight, atmosphere });
    }

    for (let i = 0; i < MAX_OBELISK_MOTES; i += 1) {
      expect(Number.isFinite(state.moteWorldX[i])).toBe(true);
      expect(Number.isFinite(state.moteWorldY[i])).toBe(true);
      expect(Number.isFinite(state.moteWorldZ[i])).toBe(true);
      expect(state.moteScale[i]).toBeGreaterThan(0);
      expect(state.moteGlow[i]).toBeGreaterThan(0);
    }

    for (let j = 0; j < MAX_SPRING_FIREFLIES; j += 1) {
      expect(Number.isFinite(state.fireflyWorldX[j])).toBe(true);
      expect(Number.isFinite(state.fireflyWorldY[j])).toBe(true);
      expect(Number.isFinite(state.fireflyWorldZ[j])).toBe(true);
      expect(state.fireflyScale[j]).toBeGreaterThan(0);
      expect(state.fireflyGlow[j]).toBeGreaterThan(0);
      // Fireflies stay above local ground
      expect(state.fireflyWorldY[j]).toBeGreaterThanOrEqual(state.obeliskAnchorY - 5.0);
    }
  });

  it('damps motion and flutter when prefersReducedMotion is true', () => {
    const { grid, springs, dayNight } = createTestCuratedWorld();
    const stateActive = createLivingLuminousFirefliesState(grid);
    const stateReduced = createLivingLuminousFirefliesState(grid);

    for (let step = 0; step < 10; step += 1) {
      stepLivingLuminousFireflies(grid, stateActive, 0.05, {
        springs,
        dayNight,
        prefersReducedMotion: false,
      });
      stepLivingLuminousFireflies(grid, stateReduced, 0.05, {
        springs,
        dayNight,
        prefersReducedMotion: true,
      });
    }

    // Time progression in reduced motion is damped
    expect(stateReduced.timeSeconds).toBeLessThan(stateActive.timeSeconds);
  });

  it('writes instance matrices and colors for obelisk motes into Float32Array accurately', () => {
    const { grid } = createTestCuratedWorld();
    const state = createLivingLuminousFirefliesState(grid);
    stepLivingLuminousFireflies(grid, state, 0.1);

    const matrixArray = new Float32Array(MAX_OBELISK_MOTES * 16);
    const colorArray = new Float32Array(MAX_OBELISK_MOTES * 3);

    const matrixCount = writeObeliskMoteMatrices(state, matrixArray);
    const colorCount = writeObeliskMoteColors(state, colorArray);

    expect(matrixCount).toBe(MAX_OBELISK_MOTES);
    expect(colorCount).toBe(MAX_OBELISK_MOTES);

    for (let i = 0; i < matrixArray.length; i += 1) {
      expect(Number.isFinite(matrixArray[i])).toBe(true);
    }
    for (let c = 0; c < colorArray.length; c += 1) {
      expect(Number.isFinite(colorArray[c])).toBe(true);
      expect(colorArray[c]).toBeGreaterThanOrEqual(0);
      expect(colorArray[c]).toBeLessThanOrEqual(1.0);
    }
  });

  it('writes instance matrices and colors for spring fireflies into Float32Array accurately', () => {
    const { grid, springs } = createTestCuratedWorld();
    const state = createLivingLuminousFirefliesState(grid);
    stepLivingLuminousFireflies(grid, state, 0.1, { springs });

    const matrixArray = new Float32Array(MAX_SPRING_FIREFLIES * 16);
    const colorArray = new Float32Array(MAX_SPRING_FIREFLIES * 3);

    const matrixCount = writeSpringFireflyMatrices(state, matrixArray);
    const colorCount = writeSpringFireflyColors(state, colorArray);

    expect(matrixCount).toBe(MAX_SPRING_FIREFLIES);
    expect(colorCount).toBe(MAX_SPRING_FIREFLIES);

    for (let i = 0; i < matrixArray.length; i += 1) {
      expect(Number.isFinite(matrixArray[i])).toBe(true);
    }
    for (let c = 0; c < colorArray.length; c += 1) {
      expect(Number.isFinite(colorArray[c])).toBe(true);
      expect(colorArray[c]).toBeGreaterThanOrEqual(0);
      expect(colorArray[c]).toBeLessThanOrEqual(1.0);
    }
  });

  it('boosts bio-luminescence at dusk and deep night compared to midday', () => {
    const { grid, springs } = createTestCuratedWorld();
    const dayNightMidday = createLivingDayNightPaletteState('warm_day');
    const dayNightNight = createLivingDayNightPaletteState('deep_night');

    const stateDay = createLivingLuminousFirefliesState(grid);
    const stateNight = createLivingLuminousFirefliesState(grid);

    stepLivingLuminousFireflies(grid, stateDay, 0.1, { springs, dayNight: dayNightMidday });
    stepLivingLuminousFireflies(grid, stateNight, 0.1, { springs, dayNight: dayNightNight });

    expect(stateNight.ambientNightBoost01).toBeGreaterThan(stateDay.ambientNightBoost01);
    expect(stateNight.averageGlow01).toBeGreaterThan(stateDay.averageGlow01);
  });

  it('triggers pulse surge and fades gracefully over time', () => {
    const { grid } = createTestCuratedWorld();
    const state = createLivingLuminousFirefliesState(grid);
    expect(state.pulseSurge01).toBe(0);

    triggerFirefliesPulseSurge(state, 1.0);
    expect(state.pulseSurge01).toBe(1.0);

    stepLivingLuminousFireflies(grid, state, 0.1);
    expect(state.pulseSurge01).toBeLessThan(1.0);
    expect(state.pulseSurge01).toBeGreaterThan(0);

    for (let s = 0; s < 20; s += 1) {
      stepLivingLuminousFireflies(grid, state, 0.1);
    }
    expect(state.pulseSurge01).toBe(0);
  });

  it('samples clean summary metrics and supports toggle and anchor updates', () => {
    const { grid } = createTestCuratedWorld();
    const state = createLivingLuminousFirefliesState(grid);
    const summaryBefore = sampleLivingLuminousFirefliesSummary(state);

    expect(summaryBefore.enabled).toBe(true);
    expect(summaryBefore.totalParticleCount).toBe(MAX_OBELISK_MOTES + MAX_SPRING_FIREFLIES);
    expect(summaryBefore.obeliskMoteCount).toBe(MAX_OBELISK_MOTES);
    expect(summaryBefore.fireflyCount).toBe(MAX_SPRING_FIREFLIES);

    setLuminousFirefliesEnabled(state, false);
    const summaryDisabled = sampleLivingLuminousFirefliesSummary(state);
    expect(summaryDisabled.enabled).toBe(false);
    expect(summaryDisabled.totalParticleCount).toBe(0);

    setLuminousFirefliesObeliskAnchor(state, 4.0, 5.0, 6.0, 5.5);
    expect(state.obeliskAnchorX).toBe(4.0);
    expect(state.obeliskAnchorY).toBe(5.0);
    expect(state.obeliskAnchorZ).toBe(6.0);
    expect(state.obeliskHeight).toBe(5.5);
  });

  it('creates and restores schema-v2 snapshots without data loss', () => {
    const { grid } = createTestCuratedWorld();
    const state = createLivingLuminousFirefliesState(grid, {
      initialTime: 14.2,
      initialSurge: 0.65,
      obeliskAnchor: [2.5, 3.5, 4.5],
      obeliskHeight: 4.8,
    });

    const snapshot = createLuminousFirefliesSnapshot(state);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.timeSeconds).toBeCloseTo(14.2, 5);
    expect(snapshot.pulseSurge01).toBeCloseTo(0.65, 5);
    expect(snapshot.obeliskAnchorX).toBe(2.5);

    const targetState = createLivingLuminousFirefliesState(grid);
    restoreLuminousFirefliesSnapshot(targetState, snapshot);

    expect(targetState.timeSeconds).toBeCloseTo(14.2, 5);
    expect(targetState.pulseSurge01).toBeCloseTo(0.65, 5);
    expect(targetState.obeliskAnchorX).toBe(2.5);
    expect(targetState.obeliskAnchorY).toBe(3.5);
    expect(targetState.obeliskAnchorZ).toBe(4.5);
    expect(targetState.obeliskHeight).toBe(4.8);
  });

  it('disposes state and Three.js resources safely without throwing', () => {
    const { grid } = createTestCuratedWorld();
    const state = createLivingLuminousFirefliesState(grid);

    disposeLivingLuminousFirefliesState(state);
    expect(state.enabled).toBe(false);
    expect(state.activeObeliskMoteCount).toBe(0);
    expect(state.activeFireflyCount).toBe(0);

    const geo = new THREE.BufferGeometry();
    const mat = new THREE.MeshBasicMaterial();
    expect(() => {
      disposeLivingLuminousFirefliesResources([geo, mat, null, undefined]);
    }).not.toThrow();
  });
});
