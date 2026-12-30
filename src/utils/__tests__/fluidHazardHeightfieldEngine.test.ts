import { describe, expect, it } from 'vitest';
import {
  applyFluidHazardVillageImpact,
  computeFluidHazardSnapshotInto,
  coolMagmaWithWater,
  createEmptyFluidHazardSnapshot,
  createFluidHazardHeightfieldState,
  DEFAULT_FLUID_HAZARD_CONFIG,
  injectFluidSourceInPlace,
  MAX_FLUID_MAGMA_BASALT_INSTANCES,
  MAX_FLUID_STEAM_INSTANCES,
  resetFluidHazardHeightfieldStateInPlace,
  resolveFluidHazardVisualBudget,
  setMagmaVentSourceInPlace,
  stepFluidHeightfieldInto,
  syncFluidTerrainFromLivingGridInPlace,
  updateVolcanicDeepExcavationVentInPlace,
  writeFluidMagmaAndBasaltInstances,
  writeFluidSteamInstances,
} from '../fluidHazardHeightfieldEngine';
import { createLivingTerrainGrid } from '../livingTerrainGridEngine';

function buildSlopedState(width = 16, height = 8) {
  const state = createFluidHazardHeightfieldState(width, height, 1);
  for (let z = 0; z < height; z += 1) {
    for (let x = 0; x < width; x += 1) {
      // Steep slope descending toward +X
      state.terrainHeight[z * width + x] = (width - 1 - x) * 0.8;
    }
  }
  return state;
}

describe('fluidHazardHeightfieldEngine', () => {
  it('moves low-viscosity water strictly faster downhill than high-viscosity magma on the same slope', () => {
    const waterState = buildSlopedState(16, 8);
    const magmaState = buildSlopedState(16, 8);

    const zMid = 4;
    expect(injectFluidSourceInPlace(waterState, 'water', 2, zMid, 2.5)).toBe(true);
    expect(injectFluidSourceInPlace(magmaState, 'magma', 2, zMid, 2.5)).toBe(true);

    for (let i = 0; i < 12; i += 1) {
      stepFluidHeightfieldInto(waterState, 0.08);
      stepFluidHeightfieldInto(magmaState, 0.08);
    }

    // Compare front advancement & center of mass along +X
    let waterWeightedX = 0;
    let waterMass = 0;
    let magmaWeightedX = 0;
    let magmaMass = 0;
    let waterMaxX = 0;
    let magmaMaxX = 0;

    for (let z = 0; z < 8; z += 1) {
      for (let x = 0; x < 16; x += 1) {
        const idx = z * 16 + x;
        const w = waterState.waterDepth[idx];
        const m = magmaState.magmaDepth[idx];
        if (w > 0.01) {
          waterWeightedX += x * w;
          waterMass += w;
          if (x > waterMaxX) waterMaxX = x;
        }
        if (m > 0.01) {
          magmaWeightedX += x * m;
          magmaMass += m;
          if (x > magmaMaxX) magmaMaxX = x;
        }
      }
    }

    const waterCenterX = waterWeightedX / Math.max(1e-5, waterMass);
    const magmaCenterX = magmaWeightedX / Math.max(1e-5, magmaMass);

    expect(waterMass).toBeGreaterThan(0);
    expect(magmaMass).toBeGreaterThan(0);
    expect(waterCenterX).toBeGreaterThan(magmaCenterX + 0.5);
    expect(waterMaxX).toBeGreaterThanOrEqual(magmaMaxX);
  });

  it('flows strictly downhill and maintains numerical stability and mass conservation', () => {
    const state = buildSlopedState(12, 12);
    injectFluidSourceInPlace(state, 'water', 2, 6, 3.0);
    const initialMass = state.waterDepth.reduce((acc, v) => acc + v, 0);

    for (let step = 0; step < 30; step += 1) {
      stepFluidHeightfieldInto(state, 0.06);
    }

    let totalMass = 0;
    let uphillMass = 0;
    for (let z = 0; z < state.height; z += 1) {
      for (let x = 0; x < state.width; x += 1) {
        const d = state.waterDepth[z * state.width + x];
        expect(Number.isFinite(d)).toBe(true);
        expect(d).toBeGreaterThanOrEqual(0);
        expect(d).toBeLessThanOrEqual(DEFAULT_FLUID_HAZARD_CONFIG.maxFluidDepth);
        totalMass += d;
        if (x < 2) uphillMass += d;
      }
    }

    expect(totalMass).toBeLessThanOrEqual(initialMass + 1e-4);
    expect(uphillMass).toBeLessThan(0.05);
    expect(state.waterDepth[6 * state.width + 11]).toBeGreaterThan(0);
  });

  it('cools magma on contact with water, turns it into raised basalt rock, and records short-lived steam events', () => {
    const state = createFluidHazardHeightfieldState(12, 12, 1, { initialTerrainHeight: 1 });
    const cellX = 6;
    const cellZ = 6;
    const idx = cellZ * state.width + cellX;

    injectFluidSourceInPlace(state, 'water', cellX, cellZ, 1.8);
    injectFluidSourceInPlace(state, 'magma', cellX, cellZ, 1.5);

    const beforeWater = state.waterDepth[idx];
    const beforeMagma = state.magmaDepth[idx];
    const beforeBasalt = state.basaltHeight[idx];

    const cooled = coolMagmaWithWater(state, idx, 0.2, DEFAULT_FLUID_HAZARD_CONFIG, state.scratchCoolingEvent);
    expect(cooled).toBe(true);
    expect(state.waterDepth[idx]).toBeLessThan(beforeWater);
    expect(state.magmaDepth[idx]).toBeLessThan(beforeMagma);
    expect(state.basaltHeight[idx]).toBeGreaterThan(beforeBasalt);
    expect(state.totalCoolingEvents).toBe(1);
    expect(state.steamActiveCount).toBe(1);
    expect(state.scratchCoolingEvent.cellIndex).toBe(idx);
    expect(state.scratchCoolingEvent.basaltDelta).toBeGreaterThan(0);

    // Advance until cooling finishes and steam naturally expires
    for (let i = 0; i < 40; i += 1) {
      stepFluidHeightfieldInto(state, 0.1);
    }

    expect(state.totalCoolingEvents).toBeGreaterThanOrEqual(1);
    expect(state.basaltHeight[idx]).toBeGreaterThan(0.2);
    expect(state.steamActiveCount).toBe(0);
  });

  it('separates floodRisk vs magmaRisk and enforces heavier thermal damage with anti-Soft-Lock floors', () => {
    const state = createFluidHazardHeightfieldState(16, 16, 1);
    const snap = createEmptyFluidHazardSnapshot();

    // Flood-only village scenario
    for (let z = 6; z <= 9; z += 1) {
      for (let x = 6; x <= 7; x += 1) {
        injectFluidSourceInPlace(state, 'water', x, z, 0.55);
      }
    }
    computeFluidHazardSnapshotInto(state, snap);
    expect(snap.floodRisk).toBe('active');
    expect(snap.magmaRisk).toBe('none');
    expect(snap.dominantHazard).toBe('flood');
    expect(snap.floodWarningFa).toBeTruthy();
    expect(snap.magmaWarningFa).toBeNull();

    const floodImpact = applyFluidHazardVillageImpact({
      snapshot: snap,
      population: 100,
      morale: 80,
      stability: 80,
      buildingIntegrity: 90,
    });

    // Magma-only village scenario (on a clean state)
    resetFluidHazardHeightfieldStateInPlace(state);
    injectFluidSourceInPlace(state, 'magma', 7, 7, 0.45);
    injectFluidSourceInPlace(state, 'magma', 8, 7, 0.45);
    injectFluidSourceInPlace(state, 'magma', 7, 8, 0.45);
    computeFluidHazardSnapshotInto(state, snap);
    expect(snap.floodRisk).toBe('none');
    expect(snap.magmaRisk).toBe('active');
    expect(snap.dominantHazard).toBe('magma');
    expect(snap.magmaWarningFa).toBeTruthy();
    expect(snap.magmaHintFa).toBeTruthy();
    expect(snap.floodWarningFa).toBeNull();

    const magmaImpact = applyFluidHazardVillageImpact({
      snapshot: snap,
      population: 100,
      morale: 80,
      stability: 80,
      buildingIntegrity: 90,
    });

    // Magma inflicts strictly heavier thermal damage on buildings & population
    expect(magmaImpact.appliedBuildingLoss).toBeGreaterThan(floodImpact.appliedBuildingLoss);
    expect(magmaImpact.appliedPopulationLoss).toBeGreaterThanOrEqual(floodImpact.appliedPopulationLoss);

    // Anti-Soft-Lock floors prevent deadly zero lock
    const clampedImpact = applyFluidHazardVillageImpact({
      snapshot: snap,
      population: 12,
      morale: 22,
      stability: 20,
      buildingIntegrity: 27,
    });
    expect(clampedImpact.antiSoftLockClamped).toBe(true);
    expect(clampedImpact.nextPopulation).toBe(DEFAULT_FLUID_HAZARD_CONFIG.minPopulationFloor);
    expect(clampedImpact.nextMorale).toBe(DEFAULT_FLUID_HAZARD_CONFIG.minMoraleFloor);
    expect(clampedImpact.nextStability).toBe(DEFAULT_FLUID_HAZARD_CONFIG.minStabilityFloor);
    expect(clampedImpact.nextBuildingIntegrity).toBe(DEFAULT_FLUID_HAZARD_CONFIG.minBuildingIntegrityFloor);
  });

  it('triggers deep excavation magma vents only inside volcanic biomes', () => {
    const state = createFluidHazardHeightfieldState(10, 10, 1, { initialTerrainHeight: 2 });
    state.terrainHeight[44] = -1.5; // -3.5 delta below baseline 2

    expect(updateVolcanicDeepExcavationVentInPlace(state, false, 2)).toBe(0);
    expect(state.magmaSourceRate[44]).toBe(0);

    expect(updateVolcanicDeepExcavationVentInPlace(state, true, 2)).toBe(1);
    expect(state.magmaSourceRate[44]).toBeGreaterThan(0);

    stepFluidHeightfieldInto(state, 0.1);
    expect(state.magmaDepth[44]).toBeGreaterThan(0);
  });

  it('sanitizes NaN/Infinity/negative inputs and stays strictly Zero-Allocation with valid InstancedMesh output', () => {
    const state = createFluidHazardHeightfieldState(12, 12, 1);
    // Inject pathological values
    state.terrainHeight[0] = Number.NaN;
    state.waterDepth[1] = Number.POSITIVE_INFINITY;
    state.waterDepth[2] = -5;
    state.magmaDepth[3] = Number.NaN;
    state.basaltHeight[4] = -2;

    expect(stepFluidHeightfieldInto(state, Number.NaN)).toBe(0);
    expect(stepFluidHeightfieldInto(state, -1)).toBe(0);
    expect(injectFluidSourceInPlace(state, 'water', Number.NaN, 2, 1)).toBe(false);
    expect(injectFluidSourceInPlace(state, 'magma', 2, 2, -3)).toBe(false);

    // Keep references to verify zero buffer reallocation
    const terrainRef = state.terrainHeight;
    const waterRef = state.waterDepth;
    const magmaRef = state.magmaDepth;
    const basaltRef = state.basaltHeight;
    const snap = createEmptyFluidHazardSnapshot();

    setMagmaVentSourceInPlace(state, 5, 5, 0.8);
    injectFluidSourceInPlace(state, 'water', 5, 5, 1.4);

    for (let i = 0; i < 60; i += 1) {
      stepFluidHeightfieldInto(state, 0.05);
      const returnedSnap = computeFluidHazardSnapshotInto(state, snap);
      expect(returnedSnap).toBe(snap);
    }

    expect(state.terrainHeight).toBe(terrainRef);
    expect(state.waterDepth).toBe(waterRef);
    expect(state.magmaDepth).toBe(magmaRef);
    expect(state.basaltHeight).toBe(basaltRef);

    for (let i = 0; i < state.cellCount; i += 1) {
      expect(Number.isFinite(state.terrainHeight[i])).toBe(true);
      expect(Number.isFinite(state.waterDepth[i])).toBe(true);
      expect(Number.isFinite(state.magmaDepth[i])).toBe(true);
      expect(Number.isFinite(state.basaltHeight[i])).toBe(true);
      expect(state.waterDepth[i]).toBeGreaterThanOrEqual(0);
      expect(state.magmaDepth[i]).toBeGreaterThanOrEqual(0);
      expect(state.basaltHeight[i]).toBeGreaterThanOrEqual(0);
    }

    // Matrix writers stay bounded, finite, and honor Auto-Lite & reduced motion budgets
    const matrices = new Float32Array(MAX_FLUID_MAGMA_BASALT_INSTANCES * 16);
    const colors = new Float32Array(MAX_FLUID_MAGMA_BASALT_INSTANCES * 3);
    const steamMatrices = new Float32Array(MAX_FLUID_STEAM_INSTANCES * 16);

    const lowBudget = resolveFluidHazardVisualBudget('ultra_cool', 'medium', true);
    const highBudget = resolveFluidHazardVisualBudget('high_quality', 'high', false);
    expect(lowBudget.simIntervalSec).toBeGreaterThan(highBudget.simIntervalSec);
    expect(lowBudget.maxSteamInstances).toBeLessThan(highBudget.maxSteamInstances);
    expect(lowBudget.maxMagmaBasaltInstances).toBeLessThan(highBudget.maxMagmaBasaltInstances);

    const chunkCount = writeFluidMagmaAndBasaltInstances(
      state,
      matrices,
      colors,
      lowBudget.maxMagmaBasaltInstances,
      1.2,
      true,
    );
    expect(chunkCount).toBeGreaterThan(0);
    expect(chunkCount).toBeLessThanOrEqual(lowBudget.maxMagmaBasaltInstances);

    const steamCount = writeFluidSteamInstances(
      state,
      steamMatrices,
      lowBudget.maxSteamInstances,
      1.2,
      true,
    );
    expect(steamCount).toBeLessThanOrEqual(lowBudget.maxSteamInstances);

    for (let i = 0; i < chunkCount * 16; i += 1) {
      expect(Number.isFinite(matrices[i])).toBe(true);
    }

    // LivingTerrainGrid sync works safely without NaN leakage
    const grid = createLivingTerrainGrid({ width: 12, height: 12, cellSize: 1, initialHeight: 2 });
    grid.heights[0] = Number.NaN;
    expect(syncFluidTerrainFromLivingGridInPlace(state, grid)).toBe(true);
    expect(state.terrainHeight[0]).toBe(0);
    expect(state.terrainHeight[1]).toBe(2);
  });
});
