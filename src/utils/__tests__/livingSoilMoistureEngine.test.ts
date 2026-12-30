import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  createLivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
  setTerrainHeight,
  TERRAIN_SOIL_TYPE,
} from '../livingTerrainGridEngine';
import { createDynamicTerrainGeometry } from '../livingTerrainMeshEngine';
import { syncTerrainNormalsAndColors } from '../livingTerrainShadingEngine';
import { compressLivingTerrainGrid } from '../livingTerrainStorageEngine';
import {
  createLivingWaterFlowState,
  setLivingWaterDepth,
} from '../livingWaterFlowEngine';
import {
  BLOSSOMS_PER_CELL,
  createLivingSoilMoistureState,
  disposeLivingSoilMoistureResources,
  disposeLivingSoilMoistureState,
  getLivingSoilMoisture,
  GRASS_TUFTS_PER_CELL,
  MAX_SHORELINE_FLORA_CELLS,
  resetLivingSoilMoistureState,
  sampleLivingSoilMoistureSummary,
  setLivingSoilMoisture,
  stepLivingSoilMoisture,
  writeLushGrassTuftMatrices,
  writeShorelineBlossomMatrices,
} from '../livingSoilMoistureEngine';
import {
  createLushGrassTuftGeometry,
  createShorelineBlossomGeometry,
} from '../../components/LivingSoilMoistureFlora3D';

describe('livingSoilMoistureEngine (Phase 21)', () => {
  it('initializes clean zeroed typed-array buffers without NaN', () => {
    const grid = createLivingTerrainGrid({ width: 10, height: 10, cellSize: 1, initialHeight: 1 });
    const state = createLivingSoilMoistureState(grid);

    expect(state.width).toBe(10);
    expect(state.height).toBe(10);
    expect(state.moisture.length).toBe(100);
    expect(state.moisture.every((v) => v === 0)).toBe(true);
    expect(state.sproutProgress.every((v) => v === 0)).toBe(true);
    expect(state.sproutVelocity.every((v) => v === 0)).toBe(true);
    expect(state.floraCount).toBe(0);
    expect(state.tick).toBe(0);
    expect(sampleLivingSoilMoistureSummary(state)).toEqual({
      wetCellCount: 0,
      lushCellCount: 0,
      floraCount: 0,
      averageMoisture01: 0,
    });
  });

  it('absorbs water, diffuses moisture laterally, and sprouts shoreline flora deterministically', () => {
    const grid = createLivingTerrainGrid({ width: 12, height: 12, cellSize: 1.2, initialHeight: 2 });
    recomputeTerrainSlopesAndSoil(grid);
    const flow = createLivingWaterFlowState(grid);
    const state = createLivingSoilMoistureState(grid);

    setLivingWaterDepth(flow, 5, 5, 0.35);

    for (let step = 0; step < 30; step += 1) {
      expect(stepLivingSoilMoisture(grid, flow, state, 0.08)).toBe(true);
    }

    const centerMoisture = getLivingSoilMoisture(state, 5, 5);
    const bankMoisture = getLivingSoilMoisture(state, 6, 5);
    const farMoisture = getLivingSoilMoisture(state, 0, 0);

    expect(centerMoisture).toBeGreaterThan(0.8);
    expect(bankMoisture).toBeGreaterThan(0.26);
    expect(bankMoisture).toBeLessThan(centerMoisture);
    expect(farMoisture).toBeLessThan(0.05);
    expect(state.floraCount).toBeGreaterThan(0);
    expect(state.lushCellCount).toBeGreaterThan(0);
    expect(state.moisture.every(Number.isFinite)).toBe(true);
    expect(state.sproutProgress.every(Number.isFinite)).toBe(true);
    expect(state.sproutVelocity.every(Number.isFinite)).toBe(true);
  });

  it('hydrates waterfall landing zone and nearby banks via waterfall mist spray', () => {
    const grid = createLivingTerrainGrid({ width: 10, height: 10, cellSize: 1, initialHeight: 1 });
    setTerrainHeight(grid, 4, 5, 8);
    setTerrainHeight(grid, 5, 5, 1);
    recomputeTerrainSlopesAndSoil(grid);

    const flow = createLivingWaterFlowState(grid);
    flow.waterfallCrownCount = 1;
    flow.waterfallCrownX[0] = 4;
    flow.waterfallCrownZ[0] = 5;
    flow.waterfallLowerCellX[0] = 5;
    flow.waterfallLowerCellZ[0] = 5;

    const state = createLivingSoilMoistureState(grid);
    for (let step = 0; step < 12; step += 1) {
      stepLivingSoilMoisture(grid, flow, state, 0.1);
    }

    expect(getLivingSoilMoisture(state, 5, 5)).toBeGreaterThan(0.5);
    expect(getLivingSoilMoisture(state, 6, 5)).toBeGreaterThan(0.25);
    expect(getLivingSoilMoisture(state, 0, 0)).toBe(0);
  });

  it('keeps steep rocky cliffs free of shoreline flora and evaporates moisture when water dries', () => {
    const grid = createLivingTerrainGrid({ width: 10, height: 10, cellSize: 1, initialHeight: 1 });
    grid.soilTypes[5 * 10 + 5] = TERRAIN_SOIL_TYPE.ROCK;
    grid.slopes[5 * 10 + 5] = 1.4;

    const flow = createLivingWaterFlowState(grid);
    const state = createLivingSoilMoistureState(grid);

    // Hydrate rock cell and adjacent flat soil cell
    setLivingSoilMoisture(state, 5, 5, 0.9);
    setLivingSoilMoisture(state, 3, 3, 0.9);

    for (let step = 0; step < 25; step += 1) {
      stepLivingSoilMoisture(grid, flow, state, 0.08);
    }

    // Rock cell never sprouts shoreline flora
    expect(state.sproutProgress[5 * 10 + 5]).toBe(0);

    // After prolonged dry period, moisture and sprouts evaporate smoothly toward zero
    const beforeDrought = getLivingSoilMoisture(state, 3, 3);
    for (let step = 0; step < 80; step += 1) {
      stepLivingSoilMoisture(grid, flow, state, 0.15);
    }
    expect(getLivingSoilMoisture(state, 3, 3)).toBeLessThan(beforeDrought);
    expect(state.moisture.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(true);
  });

  it('writes zero-allocation grass tuft & blossom matrices deterministically and respects prefersReducedMotion', () => {
    const grid = createLivingTerrainGrid({ width: 10, height: 10, cellSize: 1.5, initialHeight: 3 });
    recomputeTerrainSlopesAndSoil(grid);
    const flow = createLivingWaterFlowState(grid);
    const state = createLivingSoilMoistureState(grid);

    // Create a wet strip so multiple bank cells become lush and mature enough for blossoms
    for (let z = 3; z <= 6; z += 1) {
      setLivingWaterDepth(flow, 4, z, 0.12);
      setLivingSoilMoisture(state, 5, z, 0.95);
    }
    for (let step = 0; step < 40; step += 1) {
      stepLivingSoilMoisture(grid, flow, state, 0.08);
    }

    const grassMatrices = new Float32Array(MAX_SHORELINE_FLORA_CELLS * GRASS_TUFTS_PER_CELL * 16);
    const blossomMatrices = new Float32Array(MAX_SHORELINE_FLORA_CELLS * BLOSSOMS_PER_CELL * 16);
    const grassRef = grassMatrices;
    const blossomRef = blossomMatrices;

    const grassCount = writeLushGrassTuftMatrices(grid, state, grassMatrices, 1.2);
    const blossomCount = writeShorelineBlossomMatrices(grid, state, blossomMatrices, 1.2);

    expect(grassMatrices).toBe(grassRef);
    expect(blossomMatrices).toBe(blossomRef);
    expect(grassCount).toBe(state.floraCount * GRASS_TUFTS_PER_CELL);
    expect(grassCount).toBeGreaterThan(0);
    expect(blossomCount).toBeGreaterThan(0);
    expect(grassMatrices.slice(0, grassCount * 16).every(Number.isFinite)).toBe(true);
    expect(blossomMatrices.slice(0, blossomCount * 16).every(Number.isFinite)).toBe(true);

    // Deterministic output for identical elapsedTime
    const firstGrassSnapshot = Array.from(grassMatrices.slice(0, grassCount * 16));
    writeLushGrassTuftMatrices(grid, state, grassMatrices, 1.2);
    expect(Array.from(grassMatrices.slice(0, grassCount * 16))).toEqual(firstGrassSnapshot);

    // Wind sway moves grass over time when motion is enabled
    writeLushGrassTuftMatrices(grid, state, grassMatrices, 2.4);
    expect(Array.from(grassMatrices.slice(0, grassCount * 16))).not.toEqual(firstGrassSnapshot);

    // prefersReducedMotion freezes sway across different timestamps
    writeLushGrassTuftMatrices(grid, state, grassMatrices, 1.2, { prefersReducedMotion: true });
    const reducedAtT1 = Array.from(grassMatrices.slice(0, grassCount * 16));
    writeLushGrassTuftMatrices(grid, state, grassMatrices, 8.7, { prefersReducedMotion: true });
    const reducedAtT2 = Array.from(grassMatrices.slice(0, grassCount * 16));
    expect(reducedAtT1).toEqual(reducedAtT2);
  });

  it('handles empty, mismatched, and non-finite inputs safely without NaN', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, cellSize: 1, initialHeight: 0 });
    const otherGrid = createLivingTerrainGrid({ width: 10, height: 10, cellSize: 1, initialHeight: 0 });
    const flow = createLivingWaterFlowState(grid);
    const state = createLivingSoilMoistureState(grid);
    const matrices = new Float32Array(32 * 16);

    expect(stepLivingSoilMoisture(grid, flow, state, Number.NaN)).toBe(false);
    expect(stepLivingSoilMoisture(grid, flow, state, Number.POSITIVE_INFINITY)).toBe(false);
    expect(stepLivingSoilMoisture(grid, flow, state, -0.5)).toBe(false);
    expect(stepLivingSoilMoisture(grid, flow, state, 0)).toBe(false);
    expect(stepLivingSoilMoisture(otherGrid, flow, state, 0.05)).toBe(false);

    expect(setLivingSoilMoisture(state, 2, 2, Number.NaN)).toBe(false);
    expect(setLivingSoilMoisture(state, -1, 2, 0.5)).toBe(false);
    expect(getLivingSoilMoisture(state, 99, 99)).toBe(0);

    expect(writeLushGrassTuftMatrices(grid, state, matrices, Number.NaN)).toBe(0);
    expect(writeShorelineBlossomMatrices(grid, state, matrices, Number.NaN)).toBe(0);
    expect(writeLushGrassTuftMatrices(grid, state, matrices, 1)).toBe(0);
    expect(writeShorelineBlossomMatrices(grid, state, matrices, 1)).toBe(0);
    expect(state.moisture.every(Number.isFinite)).toBe(true);
  });

  it('builds grounded low-poly procedural flora geometries and disposes all Three.js resources', () => {
    const grassGeometry = createLushGrassTuftGeometry();
    const blossomGeometry = createShorelineBlossomGeometry();
    const grassMaterial = new THREE.MeshStandardMaterial();
    const blossomMaterial = new THREE.MeshStandardMaterial();

    const grassPos = grassGeometry.getAttribute('position') as THREE.BufferAttribute;
    const blossomPos = blossomGeometry.getAttribute('position') as THREE.BufferAttribute;
    expect(grassPos.count).toBeGreaterThan(12);
    expect(blossomPos.count).toBeGreaterThan(12);
    expect(Array.from(grassPos.array).every(Number.isFinite)).toBe(true);
    expect(Array.from(blossomPos.array).every(Number.isFinite)).toBe(true);

    // Every vertex sits at or above y = 0 (bottom-center grounded pivot)
    for (let i = 1; i < grassPos.array.length; i += 3) {
      expect(grassPos.array[i]).toBeGreaterThanOrEqual(0);
    }
    for (let i = 1; i < blossomPos.array.length; i += 3) {
      expect(blossomPos.array[i]).toBeGreaterThanOrEqual(0);
    }

    const spyGrassGeo = vi.spyOn(grassGeometry, 'dispose');
    const spyGrassMat = vi.spyOn(grassMaterial, 'dispose');
    const spyBlossomGeo = vi.spyOn(blossomGeometry, 'dispose');
    const spyBlossomMat = vi.spyOn(blossomMaterial, 'dispose');

    disposeLivingSoilMoistureResources(
      grassGeometry,
      grassMaterial,
      blossomGeometry,
      blossomMaterial,
    );

    expect(spyGrassGeo).toHaveBeenCalledOnce();
    expect(spyGrassMat).toHaveBeenCalledOnce();
    expect(spyBlossomGeo).toHaveBeenCalledOnce();
    expect(spyBlossomMat).toHaveBeenCalledOnce();
  });

  it('resets and disposes state buffers cleanly while preserving schemaVersion 2 and terrain greening sync', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, cellSize: 1, initialHeight: 1 });
    recomputeTerrainSlopesAndSoil(grid);
    const geometry = createDynamicTerrainGeometry(grid);
    const flow = createLivingWaterFlowState(grid);
    const state = createLivingSoilMoistureState(grid);

    setLivingWaterDepth(flow, 4, 4, 0.5);
    for (let step = 0; step < 15; step += 1) {
      stepLivingSoilMoisture(grid, flow, state, 0.1);
    }

    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    syncTerrainNormalsAndColors({ geometry, grid, moistureGrid: state.moisture });
    const wetIdx = (4 * 8 + 4) * 3;
    const dryIdx = 0;
    // Hydrated cell shifts visibly greener than dry corner
    expect(colorAttr.array[wetIdx + 1] - colorAttr.array[wetIdx]).toBeGreaterThan(
      colorAttr.array[dryIdx + 1] - colorAttr.array[dryIdx],
    );

    // schemaVersion 2 save compatibility strictly preserved
    expect(compressLivingTerrainGrid(grid).schemaVersion).toBe(2);

    resetLivingSoilMoistureState(state);
    expect(state.floraCount).toBe(0);
    expect(state.moisture.every((v) => v === 0)).toBe(true);

    setLivingSoilMoisture(state, 2, 2, 0.8);
    disposeLivingSoilMoistureState(state);
    expect(state.moisture.every((v) => v === 0)).toBe(true);
    expect(state.sproutProgress.every((v) => v === 0)).toBe(true);
    expect(state.tick).toBe(0);

    geometry.dispose();
  });
});
