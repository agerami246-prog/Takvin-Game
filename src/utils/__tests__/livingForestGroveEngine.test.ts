import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  createLivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
  setTerrainHeight,
  TERRAIN_SOIL_TYPE,
} from '../livingTerrainGridEngine';
import {
  compressLivingTerrainGrid,
  decompressLivingTerrainGrid,
} from '../livingTerrainStorageEngine';
import {
  createLivingWaterFlowState,
  setLivingWaterDepth,
  setLivingWaterSource,
} from '../livingWaterFlowEngine';
import {
  createLivingSoilMoistureState,
  setLivingSoilMoisture,
} from '../livingSoilMoistureEngine';
import {
  createLivingForestGroveState,
  disposeLivingForestGroveResources,
  disposeLivingForestGroveState,
  getLivingForestGrowth,
  getLivingTreeArchetype,
  LIVING_TREE_ARCHETYPE,
  MAX_LIVING_FOREST_TREES,
  resetLivingForestGroveState,
  sampleLivingForestSummary,
  stepLivingForestGrove,
  writeLivingForestBroadleafCanopyMatrices,
  writeLivingForestPineCanopyMatrices,
  writeLivingForestTrunkMatrices,
} from '../livingForestGroveEngine';
import {
  createBroadleafCanopyGeometry,
  createCypressPineCanopyGeometry,
  createLivingTreeTrunkGeometry,
} from '../../components/LivingForestGrove3D';

describe('livingForestGroveEngine (Phase 22)', () => {
  it('initializes clean zeroed typed-array buffers and empty summary without NaN', () => {
    const grid = createLivingTerrainGrid({ width: 12, height: 12, cellSize: 1, initialHeight: 1 });
    const state = createLivingForestGroveState(grid);

    expect(state.width).toBe(12);
    expect(state.height).toBe(12);
    expect(state.canopyMaturity.length).toBe(144);
    expect(state.growthProgress.every((v) => v === 0)).toBe(true);
    expect(state.growthVelocity.every((v) => v === 0)).toBe(true);
    expect(state.treeArchetype.every((v) => v === LIVING_TREE_ARCHETYPE.NONE)).toBe(true);
    expect(state.activeCount).toBe(0);
    expect(state.tick).toBe(0);
    expect(sampleLivingForestSummary(state)).toEqual({
      activeCount: 0,
      broadleafCount: 0,
      pineCount: 0,
      saplingCount: 0,
      matureCount: 0,
      averageGrowth01: 0,
    });
  });

  it('grows deterministic lowland broadleaf groves and highland cypress/pine groves from moisture', () => {
    const grid = createLivingTerrainGrid({ width: 16, height: 16, cellSize: 1.2, initialHeight: 1.5 });
    // Raise right half into a flat highland plateau (height = 7.0)
    for (let z = 0; z < 16; z += 1) {
      for (let x = 9; x < 16; x += 1) {
        setTerrainHeight(grid, x, z, 7.0);
      }
    }
    recomputeTerrainSlopesAndSoil(grid);

    const flow = createLivingWaterFlowState(grid);
    const moisture = createLivingSoilMoistureState(grid);
    // Hydrate both lowland and highland plains uniformly
    for (let z = 1; z < 15; z += 1) {
      for (let x = 1; x < 15; x += 1) {
        setLivingSoilMoisture(moisture, x, z, 0.85);
      }
    }

    const stateA = createLivingForestGroveState(grid);
    const stateB = createLivingForestGroveState(grid);

    for (let step = 0; step < 60; step += 1) {
      expect(stepLivingForestGrove(grid, flow, moisture, stateA, 0.08)).toBe(true);
      expect(stepLivingForestGrove(grid, flow, moisture, stateB, 0.08)).toBe(true);
    }

    expect(stateA.activeCount).toBeGreaterThan(4);
    expect(stateA.broadleafCount).toBeGreaterThan(0);
    expect(stateA.pineCount).toBeGreaterThan(0);
    expect(stateA.broadleafCount + stateA.pineCount).toBe(stateA.activeCount);
    expect(stateA.matureCount).toBeGreaterThan(0);

    // Determinism check: identical inputs produce bit-exact outputs
    expect(stateA.activeCount).toBe(stateB.activeCount);
    expect(Array.from(stateA.growthProgress)).toEqual(Array.from(stateB.growthProgress));
    expect(Array.from(stateA.treeArchetype)).toEqual(Array.from(stateB.treeArchetype));

    // Verify biome zoning for every active tree
    for (let i = 0; i < stateA.activeCount; i += 1) {
      const cx = stateA.activeCellX[i];
      const cz = stateA.activeCellZ[i];
      const h = grid.heights[cz * grid.width + cx];
      const arch = getLivingTreeArchetype(stateA, cx, cz);
      if (h >= 4.4) {
        expect(arch).toBe(LIVING_TREE_ARCHETYPE.CYPRESS_PINE);
      } else {
        expect(arch).toBe(LIVING_TREE_ARCHETYPE.BROADLEAF);
      }
      expect(getLivingForestGrowth(stateA, cx, cz)).toBeGreaterThan(0.04);
    }

    const summary = sampleLivingForestSummary(stateA);
    expect(summary.activeCount).toBe(stateA.activeCount);
    expect(summary.averageGrowth01).toBeGreaterThan(0.5);
    expect(stateA.growthProgress.every(Number.isFinite)).toBe(true);
    expect(stateA.growthVelocity.every(Number.isFinite)).toBe(true);
  });

  it('excludes rocky slopes, deep water, spring sources, and waterfall hazard cells', () => {
    const grid = createLivingTerrainGrid({ width: 12, height: 12, cellSize: 1, initialHeight: 2 });
    recomputeTerrainSlopesAndSoil(grid);
    const flow = createLivingWaterFlowState(grid);
    const moisture = createLivingSoilMoistureState(grid);

    for (let z = 0; z < 12; z += 1) {
      for (let x = 0; x < 12; x += 1) {
        setLivingSoilMoisture(moisture, x, z, 0.95);
      }
    }

    // Mark specific hazard cells across the grid
    const rockIdx = 3 * 12 + 3;
    grid.soilTypes[rockIdx] = TERRAIN_SOIL_TYPE.ROCK;
    grid.slopes[rockIdx] = 1.5;

    setLivingWaterDepth(flow, 4, 4, 0.5);
    setLivingWaterSource(flow, 5, 5, 1.0);
    flow.waterfallCrownCount = 1;
    flow.waterfallCrownX[0] = 6;
    flow.waterfallCrownZ[0] = 6;
    flow.waterfallLowerCellX[0] = 7;
    flow.waterfallLowerCellZ[0] = 6;

    const state = createLivingForestGroveState(grid);
    for (let step = 0; step < 50; step += 1) {
      stepLivingForestGrove(grid, flow, moisture, state, 0.08, { siteDensity: 1 });
    }

    expect(getLivingForestGrowth(state, 3, 3)).toBe(0);
    expect(getLivingForestGrowth(state, 4, 4)).toBe(0);
    expect(getLivingForestGrowth(state, 5, 5)).toBe(0);
    expect(getLivingForestGrowth(state, 6, 6)).toBe(0);
    expect(getLivingForestGrowth(state, 7, 6)).toBe(0);
    expect(state.activeCount).toBeGreaterThan(0);
  });

  it('gracefully shrinks trees back to zero when moisture dries out', () => {
    const grid = createLivingTerrainGrid({ width: 12, height: 12, cellSize: 1, initialHeight: 2 });
    recomputeTerrainSlopesAndSoil(grid);
    const flow = createLivingWaterFlowState(grid);
    const moisture = createLivingSoilMoistureState(grid);
    const state = createLivingForestGroveState(grid);

    moisture.moisture.fill(0.9);
    for (let step = 0; step < 45; step += 1) {
      stepLivingForestGrove(grid, flow, moisture, state, 0.08, { siteDensity: 0.9 });
    }
    expect(state.activeCount).toBeGreaterThan(0);

    // Dry out the soil completely
    moisture.moisture.fill(0);
    for (let step = 0; step < 180; step += 1) {
      stepLivingForestGrove(grid, flow, moisture, state, 0.1, { siteDensity: 0.9 });
    }

    expect(state.activeCount).toBe(0);
    expect(state.broadleafCount).toBe(0);
    expect(state.pineCount).toBe(0);
    expect(state.growthProgress.every((v) => v === 0)).toBe(true);
    expect(state.treeArchetype.every((v) => v === LIVING_TREE_ARCHETYPE.NONE)).toBe(true);
  });

  it('writes finite zero-allocation instanced matrices and honors prefersReducedMotion', () => {
    const grid = createLivingTerrainGrid({ width: 14, height: 14, cellSize: 1.15, initialHeight: 1.5 });
    for (let z = 0; z < 14; z += 1) {
      for (let x = 7; x < 14; x += 1) {
        setTerrainHeight(grid, x, z, 6.5);
      }
    }
    recomputeTerrainSlopesAndSoil(grid);

    const flow = createLivingWaterFlowState(grid);
    const moisture = createLivingSoilMoistureState(grid);
    moisture.moisture.fill(0.88);

    const state = createLivingForestGroveState(grid);
    for (let step = 0; step < 50; step += 1) {
      stepLivingForestGrove(grid, flow, moisture, state, 0.08, { siteDensity: 0.8 });
    }

    const trunkMatrices = new Float32Array(MAX_LIVING_FOREST_TREES * 16);
    const broadleafMatrices = new Float32Array(MAX_LIVING_FOREST_TREES * 16);
    const pineMatrices = new Float32Array(MAX_LIVING_FOREST_TREES * 16);

    const trunkCount = writeLivingForestTrunkMatrices(grid, state, trunkMatrices, 2.5);
    const broadleafCount = writeLivingForestBroadleafCanopyMatrices(
      grid,
      state,
      broadleafMatrices,
      2.5,
    );
    const pineCount = writeLivingForestPineCanopyMatrices(grid, state, pineMatrices, 2.5);

    expect(trunkCount).toBe(state.activeCount);
    expect(broadleafCount).toBe(state.broadleafCount);
    expect(pineCount).toBe(state.pineCount);
    expect(broadleafCount + pineCount).toBe(trunkCount);

    for (let i = 0; i < trunkCount * 16; i += 1) {
      expect(Number.isFinite(trunkMatrices[i])).toBe(true);
    }
    for (let i = 0; i < broadleafCount * 16; i += 1) {
      expect(Number.isFinite(broadleafMatrices[i])).toBe(true);
    }
    for (let i = 0; i < pineCount * 16; i += 1) {
      expect(Number.isFinite(pineMatrices[i])).toBe(true);
    }

    // Verify prefersReducedMotion freezes sway across distinct timestamps
    const reducedT1 = new Float32Array(MAX_LIVING_FOREST_TREES * 16);
    const reducedT2 = new Float32Array(MAX_LIVING_FOREST_TREES * 16);
    const animatedT1 = new Float32Array(MAX_LIVING_FOREST_TREES * 16);
    const animatedT2 = new Float32Array(MAX_LIVING_FOREST_TREES * 16);

    writeLivingForestBroadleafCanopyMatrices(grid, state, reducedT1, 0.4, {
      prefersReducedMotion: true,
    });
    writeLivingForestBroadleafCanopyMatrices(grid, state, reducedT2, 3.9, {
      prefersReducedMotion: true,
    });
    expect(Array.from(reducedT1)).toEqual(Array.from(reducedT2));

    writeLivingForestBroadleafCanopyMatrices(grid, state, animatedT1, 0.4, {
      prefersReducedMotion: false,
    });
    writeLivingForestBroadleafCanopyMatrices(grid, state, animatedT2, 3.9, {
      prefersReducedMotion: false,
    });
    expect(Array.from(animatedT1)).not.toEqual(Array.from(animatedT2));

    // Capacity clamping safety
    const tinyBuf = new Float32Array(2 * 16);
    expect(writeLivingForestTrunkMatrices(grid, state, tinyBuf, 1.0)).toBeLessThanOrEqual(2);
  });

  it('guards against NaN, negative delta, and mismatched dimensions safely', () => {
    const grid = createLivingTerrainGrid({ width: 10, height: 10, cellSize: 1, initialHeight: 1 });
    const otherGrid = createLivingTerrainGrid({ width: 12, height: 12, cellSize: 1, initialHeight: 1 });
    const flow = createLivingWaterFlowState(grid);
    const moisture = createLivingSoilMoistureState(grid);
    const state = createLivingForestGroveState(grid);

    expect(stepLivingForestGrove(grid, flow, moisture, state, Number.NaN)).toBe(false);
    expect(stepLivingForestGrove(grid, flow, moisture, state, -0.5)).toBe(false);
    expect(stepLivingForestGrove(grid, flow, moisture, state, Number.POSITIVE_INFINITY)).toBe(false);
    expect(stepLivingForestGrove(otherGrid, flow, moisture, state, 0.1)).toBe(false);

    const buf = new Float32Array(16 * 8);
    expect(writeLivingForestTrunkMatrices(grid, state, buf, Number.NaN)).toBe(0);
    expect(writeLivingForestBroadleafCanopyMatrices(otherGrid, state, buf, 1)).toBe(0);
    expect(writeLivingForestPineCanopyMatrices(grid, state, buf, Number.POSITIVE_INFINITY)).toBe(0);

    expect(getLivingForestGrowth(state, -1, 0)).toBe(0);
    expect(getLivingForestGrowth(state, 99, 99)).toBe(0);
    expect(getLivingTreeArchetype(state, Number.NaN, 0)).toBe(LIVING_TREE_ARCHETYPE.NONE);
    expect(sampleLivingForestSummary(null).activeCount).toBe(0);
  });

  it('builds grounded procedural low-poly geometries and disposes all Three.js resources cleanly', () => {
    const trunkGeo = createLivingTreeTrunkGeometry();
    const broadleafGeo = createBroadleafCanopyGeometry();
    const pineGeo = createCypressPineCanopyGeometry();

    for (const geo of [trunkGeo, broadleafGeo, pineGeo]) {
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
      const col = geo.getAttribute('color') as THREE.BufferAttribute;
      expect(pos.count).toBeGreaterThan(18);
      expect(norm.count).toBe(pos.count);
      expect(col.count).toBe(pos.count);
      expect((pos.array as Float32Array).every(Number.isFinite)).toBe(true);
      expect((norm.array as Float32Array).every(Number.isFinite)).toBe(true);
      expect((col.array as Float32Array).every(Number.isFinite)).toBe(true);
    }

    // Verify trunk starts grounded at y = 0
    trunkGeo.computeBoundingBox();
    expect(trunkGeo.boundingBox?.min.y).toBeCloseTo(0, 4);

    const trunkMat = new THREE.MeshStandardMaterial();
    const broadleafMat = new THREE.MeshStandardMaterial();
    const pineMat = new THREE.MeshStandardMaterial();

    const spies = [
      vi.spyOn(trunkGeo, 'dispose'),
      vi.spyOn(trunkMat, 'dispose'),
      vi.spyOn(broadleafGeo, 'dispose'),
      vi.spyOn(broadleafMat, 'dispose'),
      vi.spyOn(pineGeo, 'dispose'),
      vi.spyOn(pineMat, 'dispose'),
    ];

    disposeLivingForestGroveResources(
      trunkGeo,
      trunkMat,
      broadleafGeo,
      broadleafMat,
      pineGeo,
      pineMat,
    );

    for (const spy of spies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }

    // Verify state reset & disposal
    const grid = createLivingTerrainGrid({ width: 10, height: 10, cellSize: 1, initialHeight: 2 });
    const flow = createLivingWaterFlowState(grid);
    const moisture = createLivingSoilMoistureState(grid);
    moisture.moisture.fill(0.9);
    const state = createLivingForestGroveState(grid);
    for (let step = 0; step < 30; step += 1) {
      stepLivingForestGrove(grid, flow, moisture, state, 0.08, { siteDensity: 0.9 });
    }
    expect(state.activeCount).toBeGreaterThan(0);

    resetLivingForestGroveState(state);
    expect(state.activeCount).toBe(0);
    expect(state.tick).toBe(0);

    disposeLivingForestGroveState(state);
    expect(state.activeCount).toBe(0);
  });

  it('preserves schemaVersion: 2 terrain save compatibility with zero breaking changes', () => {
    const grid = createLivingTerrainGrid({ width: 10, height: 10, cellSize: 1.15, initialHeight: 2.5 });
    setTerrainHeight(grid, 5, 5, 6.2);
    recomputeTerrainSlopesAndSoil(grid);

    const snapshot = compressLivingTerrainGrid(grid);
    expect(snapshot.schemaVersion).toBe(2);

    const restored = decompressLivingTerrainGrid(snapshot);
    expect(restored.ok).toBe(true);
    expect(restored.grid).not.toBeNull();
    expect(restored.grid?.width).toBe(10);
    expect(restored.grid?.height).toBe(10);
  });
});
