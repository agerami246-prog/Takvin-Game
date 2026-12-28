import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createLivingTerrainGrid,
  getTerrainCellIndex,
  setTerrainHeight,
} from '../livingTerrainGridEngine';
import {
  createDynamicTerrainGeometry,
  disposeDynamicTerrainGeometry,
  gridToWorldCoords,
  syncTerrainMeshRegion,
  worldToGridCoords,
} from '../livingTerrainMeshEngine';

describe('livingTerrainMeshEngine (Phase 3)', () => {
  it('creates dynamic terrain geometry with exact vertex/index counts and finite attributes', () => {
    const grid = createLivingTerrainGrid({
      width: 16,
      height: 12,
      cellSize: 1.5,
      initialHeight: 2.25,
    });
    setTerrainHeight(grid, 4, 3, 7.5);

    const geometry = createDynamicTerrainGeometry(grid);

    const positionAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const normalAttr = geometry.getAttribute('normal') as THREE.BufferAttribute;
    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    const indexAttr = geometry.getIndex();

    expect(positionAttr).toBeDefined();
    expect(normalAttr).toBeDefined();
    expect(colorAttr).toBeDefined();
    expect(indexAttr).not.toBeNull();

    const expectedVertexCount = 16 * 12;
    const expectedIndexCount = (16 - 1) * (12 - 1) * 6;

    expect(positionAttr.count).toBe(expectedVertexCount);
    expect(normalAttr.count).toBe(expectedVertexCount);
    expect(colorAttr.count).toBe(expectedVertexCount);
    expect(indexAttr!.count).toBe(expectedIndexCount);

    expect(positionAttr.usage).toBe(THREE.DynamicDrawUsage);
    expect(colorAttr.usage).toBe(THREE.DynamicDrawUsage);

    const targetIdx = getTerrainCellIndex(grid, 4, 3);
    expect(positionAttr.getY(targetIdx)).toBeCloseTo(7.5, 5);

    for (let i = 0; i < positionAttr.array.length; i += 1) {
      expect(Number.isFinite(positionAttr.array[i])).toBe(true);
      expect(Number.isFinite(normalAttr.array[i])).toBe(true);
      expect(Number.isFinite(colorAttr.array[i])).toBe(true);
    }

    // Upward-facing terrain normals should have positive Y components
    expect(normalAttr.getY(0)).toBeGreaterThan(0);
    expect(geometry.boundingBox).not.toBeNull();
    expect(geometry.boundingSphere).not.toBeNull();

    disposeDynamicTerrainGeometry(geometry);
  });

  it('updates ONLY vertices inside dirtyBounds in-place while reusing the exact same Float32Array reference', () => {
    const grid = createLivingTerrainGrid({
      width: 10,
      height: 10,
      cellSize: 1,
      minHeight: -10,
      maxHeight: 20,
      initialHeight: 1,
    });
    const geometry = createDynamicTerrainGeometry(grid);
    const positionAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const originalArrayRef = positionAttr.array;

    // Mutate heights both inside and outside the dirty region [2..4, 3..5]
    for (let z = 0; z < grid.height; z += 1) {
      for (let x = 0; x < grid.width; x += 1) {
        setTerrainHeight(grid, x, z, 9);
      }
    }

    const syncResult = syncTerrainMeshRegion({
      geometry,
      grid,
      dirtyBounds: { minX: 2, maxX: 4, minZ: 3, maxZ: 5 },
    });

    expect(syncResult).toEqual({
      updatedVertexCount: 3 * 3,
      minX: 2,
      maxX: 4,
      minZ: 3,
      maxZ: 5,
    });

    // Zero-allocation guarantee: underlying Float32Array reference must remain identical
    expect(positionAttr.array).toBe(originalArrayRef);

    for (let z = 0; z < grid.height; z += 1) {
      for (let x = 0; x < grid.width; x += 1) {
        const idx = getTerrainCellIndex(grid, x, z);
        const insideDirty = x >= 2 && x <= 4 && z >= 3 && z <= 5;
        expect(positionAttr.getY(idx)).toBeCloseTo(insideDirty ? 9 : 1, 5);
      }
    }

    // Full sync when dirtyBounds is omitted updates all remaining vertices
    const fullSync = syncTerrainMeshRegion({ geometry, grid });
    expect(fullSync.updatedVertexCount).toBe(100);
    expect(positionAttr.getY(0)).toBeCloseTo(9, 5);
    expect(positionAttr.array).toBe(originalArrayRef);

    disposeDynamicTerrainGeometry(geometry);
  });

  it('round-trips gridToWorldCoords and worldToGridCoords accurately and guards non-finite or out-of-bounds inputs', () => {
    const grid = createLivingTerrainGrid({ width: 16, height: 16, cellSize: 2 });

    // Grid center should map to world (0, 0)
    const centerWorld = gridToWorldCoords(grid, 7.5, 7.5);
    expect(centerWorld.worldX).toBeCloseTo(0, 6);
    expect(centerWorld.worldZ).toBeCloseTo(0, 6);

    for (const [gx, gz] of [
      [0, 0],
      [7, 8],
      [15, 15],
      [3, 12],
    ]) {
      const world = gridToWorldCoords(grid, gx, gz);
      const back = worldToGridCoords(grid, world.worldX, world.worldZ);
      expect(back).toEqual({ x: gx, z: gz, inBounds: true });
    }

    // Out-of-bounds world coordinates flag inBounds: false and clamp safely
    const outLow = worldToGridCoords(grid, -999, -999);
    expect(outLow.inBounds).toBe(false);
    expect(outLow.x).toBe(0);
    expect(outLow.z).toBe(0);

    const outHigh = worldToGridCoords(grid, 999, 999);
    expect(outHigh.inBounds).toBe(false);
    expect(outHigh.x).toBe(15);
    expect(outHigh.z).toBe(15);

    // Non-finite input guards
    expect(gridToWorldCoords(grid, NaN, 5)).toEqual({ worldX: 0, worldZ: 0 });
    expect(gridToWorldCoords(grid, 5, Infinity)).toEqual({ worldX: 0, worldZ: 0 });
    expect(worldToGridCoords(grid, NaN, 0)).toEqual({ x: 0, z: 0, inBounds: false });
    expect(worldToGridCoords(grid, 0, -Infinity)).toEqual({ x: 0, z: 0, inBounds: false });
  });

  it('disposes geometry safely and tolerates null or undefined inputs without throwing', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8 });
    const geometry = createDynamicTerrainGeometry(grid);

    expect(() => disposeDynamicTerrainGeometry(geometry)).not.toThrow();
    expect(() => disposeDynamicTerrainGeometry(null)).not.toThrow();
    expect(() => disposeDynamicTerrainGeometry(undefined)).not.toThrow();
  });
});
