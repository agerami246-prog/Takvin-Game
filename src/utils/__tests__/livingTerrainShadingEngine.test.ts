import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  TERRAIN_SOIL_TYPE,
  createLivingTerrainGrid,
  getTerrainCellIndex,
  recomputeTerrainSlopesAndSoil,
  setTerrainHeight,
} from '../livingTerrainGridEngine';
import {
  createDynamicTerrainGeometry,
  disposeDynamicTerrainGeometry,
} from '../livingTerrainMeshEngine';
import {
  DEFAULT_TERRAIN_VERTEX_PALETTE,
  computeTerrainRegionNormals,
  syncTerrainNormalsAndColors,
  writeCellTerrainColor,
} from '../livingTerrainShadingEngine';

describe('livingTerrainShadingEngine', () => {
  it('produces upward unit normals (0, 1, 0) and dry/grass soil colors on flat terrain', () => {
    const grid = createLivingTerrainGrid({ width: 12, height: 12, initialHeight: 0 });
    const grassIdx = getTerrainCellIndex(grid, 5, 5);
    grid.soilTypes[grassIdx] = TERRAIN_SOIL_TYPE.GRASS;

    const geometry = createDynamicTerrainGeometry(grid);
    const result = syncTerrainNormalsAndColors({ geometry, grid });

    expect(result.updatedVertexCount).toBe(144);
    expect(result.rockVertexCount).toBe(0);

    const normalAttr = geometry.getAttribute('normal') as THREE.BufferAttribute;
    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    const normals = normalAttr.array as Float32Array;
    const colors = colorAttr.array as Float32Array;

    for (let i = 0; i < 144; i += 1) {
      const vOffset = i * 3;
      expect(normals[vOffset]).toBeCloseTo(0, 5);
      expect(normals[vOffset + 1]).toBeCloseTo(1, 5);
      expect(normals[vOffset + 2]).toBeCloseTo(0, 5);
    }

    const dryIdx = getTerrainCellIndex(grid, 2, 2);
    expect(colors[dryIdx * 3]).toBeCloseTo(DEFAULT_TERRAIN_VERTEX_PALETTE.drySoil[0], 5);
    expect(colors[dryIdx * 3 + 1]).toBeCloseTo(DEFAULT_TERRAIN_VERTEX_PALETTE.drySoil[1], 5);
    expect(colors[dryIdx * 3 + 2]).toBeCloseTo(DEFAULT_TERRAIN_VERTEX_PALETTE.drySoil[2], 5);

    expect(colors[grassIdx * 3]).toBeCloseTo(DEFAULT_TERRAIN_VERTEX_PALETTE.grass[0], 5);
    expect(colors[grassIdx * 3 + 1]).toBeCloseTo(DEFAULT_TERRAIN_VERTEX_PALETTE.grass[1], 5);
    expect(colors[grassIdx * 3 + 2]).toBeCloseTo(DEFAULT_TERRAIN_VERTEX_PALETTE.grass[2], 5);

    disposeDynamicTerrainGeometry(geometry);
  });

  it('produces tilted unit-length normals (|n| ≈ 1) and transitions cleanly to rock color on steep cliff edges', () => {
    const grid = createLivingTerrainGrid({ width: 12, height: 12, initialHeight: 0 });

    // Create a tall raised plateau on the right half (x >= 6)
    for (let z = 0; z < grid.height; z += 1) {
      for (let x = 6; x < grid.width; x += 1) {
        setTerrainHeight(grid, x, z, 6);
      }
    }
    recomputeTerrainSlopesAndSoil(grid);

    const geometry = createDynamicTerrainGeometry(grid);
    const result = syncTerrainNormalsAndColors({ geometry, grid });

    expect(result.updatedVertexCount).toBe(144);
    expect(result.rockVertexCount).toBeGreaterThan(0);

    const normalAttr = geometry.getAttribute('normal') as THREE.BufferAttribute;
    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    const normals = normalAttr.array as Float32Array;
    const colors = colorAttr.array as Float32Array;

    // Check a cliff edge vertex at (5, 5) where height increases rapidly toward +X
    const cliffIdx = getTerrainCellIndex(grid, 5, 5);
    const nx = normals[cliffIdx * 3];
    const ny = normals[cliffIdx * 3 + 1];
    const nz = normals[cliffIdx * 3 + 2];
    const len = Math.hypot(nx, ny, nz);

    expect(len).toBeCloseTo(1, 5);
    expect(nx).toBeLessThan(-0.5); // Tilted toward -X facing the drop-off
    expect(ny).toBeGreaterThan(0);
    expect(ny).toBeLessThan(0.9);

    // Check rock vertex color (cool slate with cliffShadowTint applied)
    const shadowFactor = 1 - DEFAULT_TERRAIN_VERTEX_PALETTE.cliffShadowTint;
    expect(colors[cliffIdx * 3]).toBeCloseTo(
      DEFAULT_TERRAIN_VERTEX_PALETTE.rock[0] * shadowFactor,
      4,
    );
    expect(colors[cliffIdx * 3 + 1]).toBeCloseTo(
      DEFAULT_TERRAIN_VERTEX_PALETTE.rock[1] * shadowFactor,
      4,
    );
    expect(colors[cliffIdx * 3 + 2]).toBeCloseTo(
      DEFAULT_TERRAIN_VERTEX_PALETTE.rock[2] * shadowFactor,
      4,
    );

    disposeDynamicTerrainGeometry(geometry);
  });

  it('reuses the exact same Float32Array references (===) and updates only dirtyBounds plus 1-cell border', () => {
    const grid = createLivingTerrainGrid({ width: 16, height: 16, initialHeight: 0 });
    const geometry = createDynamicTerrainGeometry(grid);

    const normalAttr = geometry.getAttribute('normal') as THREE.BufferAttribute;
    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    const initialNormalRef = normalAttr.array;
    const initialColorRef = colorAttr.array;

    // Seed sentinel values across all colors to verify partial updates leave untouched regions intact
    (initialColorRef as Float32Array).fill(0.11);

    setTerrainHeight(grid, 7, 7, 5);
    recomputeTerrainSlopesAndSoil(grid);

    // Dirty bounds is 1x1 at (7, 7) -> expanded by 1 cell on each side becomes [6..8] x [6..8] = 3x3 = 9 vertices
    const syncResult = syncTerrainNormalsAndColors({
      geometry,
      grid,
      dirtyBounds: { minX: 7, maxX: 7, minZ: 7, maxZ: 7 },
    });

    expect(syncResult.updatedVertexCount).toBe(9);
    expect(syncResult.rockVertexCount).toBeGreaterThan(0);

    const afterNormalRef = (geometry.getAttribute('normal') as THREE.BufferAttribute).array;
    const afterColorRef = (geometry.getAttribute('color') as THREE.BufferAttribute).array;
    expect(afterNormalRef === initialNormalRef).toBe(true);
    expect(afterColorRef === initialColorRef).toBe(true);

    // Vertex inside 1-cell border (6, 7) should be updated (no longer 0.11 sentinel)
    const borderIdx = getTerrainCellIndex(grid, 6, 7);
    expect((afterColorRef as Float32Array)[borderIdx * 3]).not.toBeCloseTo(0.11, 3);
    expect((afterNormalRef as Float32Array)[borderIdx * 3]).toBeLessThan(0);

    // Vertex outside 1-cell border (2, 2) must remain untouched at 0.11
    const untouchedIdx = getTerrainCellIndex(grid, 2, 2);
    expect((afterColorRef as Float32Array)[untouchedIdx * 3]).toBeCloseTo(0.11, 5);

    disposeDynamicTerrainGeometry(geometry);
  });

  it('smoothly shifts dry soil vertices toward lush grass color when moistureGrid is provided', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, initialHeight: 0 });
    const geometry = createDynamicTerrainGeometry(grid);

    const moistureGrid = new Float32Array(grid.width * grid.height);
    const dryIdx = getTerrainCellIndex(grid, 1, 1);
    const halfMoistIdx = getTerrainCellIndex(grid, 2, 2);
    const fullMoistIdx = getTerrainCellIndex(grid, 3, 3);

    moistureGrid[dryIdx] = 0;
    moistureGrid[halfMoistIdx] = 0.5;
    moistureGrid[fullMoistIdx] = 1.0;

    syncTerrainNormalsAndColors({
      geometry,
      grid,
      moistureGrid,
    });

    const colors = (geometry.getAttribute('color') as THREE.BufferAttribute).array as Float32Array;

    // Dry cell matches drySoil
    expect(colors[dryIdx * 3]).toBeCloseTo(DEFAULT_TERRAIN_VERTEX_PALETTE.drySoil[0], 5);
    expect(colors[dryIdx * 3 + 1]).toBeCloseTo(DEFAULT_TERRAIN_VERTEX_PALETTE.drySoil[1], 5);

    // Full moisture cell on dry soil shifts completely to lush grass
    expect(colors[fullMoistIdx * 3]).toBeCloseTo(DEFAULT_TERRAIN_VERTEX_PALETTE.grass[0], 5);
    expect(colors[fullMoistIdx * 3 + 1]).toBeCloseTo(DEFAULT_TERRAIN_VERTEX_PALETTE.grass[1], 5);
    expect(colors[fullMoistIdx * 3 + 2]).toBeCloseTo(DEFAULT_TERRAIN_VERTEX_PALETTE.grass[2], 5);

    // Half moisture is strictly mid-way between drySoil and grass
    const expectedMidR =
      (DEFAULT_TERRAIN_VERTEX_PALETTE.drySoil[0] + DEFAULT_TERRAIN_VERTEX_PALETTE.grass[0]) * 0.5;
    expect(colors[halfMoistIdx * 3]).toBeCloseTo(expectedMidR, 5);

    for (let i = 0; i < colors.length; i += 1) {
      expect(Number.isFinite(colors[i])).toBe(true);
      expect(colors[i]).toBeGreaterThanOrEqual(0);
      expect(colors[i]).toBeLessThanOrEqual(1);
    }

    disposeDynamicTerrainGeometry(geometry);
  });

  it('safely guards against non-finite inputs (NaN / Infinity) without producing NaN normals or colors', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, initialHeight: 0 });
    const geometry = createDynamicTerrainGeometry(grid);

    // Inject corrupt non-finite values into heights, slopes, and moisture
    grid.heights[0] = Number.NaN;
    grid.heights[1] = Number.POSITIVE_INFINITY;
    grid.heights[2] = Number.NEGATIVE_INFINITY;
    grid.slopes[0] = Number.NaN;
    grid.slopes[1] = Number.POSITIVE_INFINITY;

    const moistureGrid = new Float32Array(grid.width * grid.height);
    moistureGrid[0] = Number.NaN;
    moistureGrid[1] = Number.POSITIVE_INFINITY;
    moistureGrid[2] = -999;

    const result = syncTerrainNormalsAndColors({
      geometry,
      grid,
      moistureGrid,
      options: {
        rockSlopeStart: Number.NaN,
        rockSlopeFull: Number.POSITIVE_INFINITY,
        palette: {
          cliffShadowTint: Number.NaN,
        },
      },
    });

    expect(result.updatedVertexCount).toBe(64);

    const normals = (geometry.getAttribute('normal') as THREE.BufferAttribute).array as Float32Array;
    const colors = (geometry.getAttribute('color') as THREE.BufferAttribute).array as Float32Array;

    for (let i = 0; i < 64; i += 1) {
      const v = i * 3;
      const nx = normals[v];
      const ny = normals[v + 1];
      const nz = normals[v + 2];
      expect(Number.isFinite(nx)).toBe(true);
      expect(Number.isFinite(ny)).toBe(true);
      expect(Number.isFinite(nz)).toBe(true);
      expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 5);

      expect(Number.isFinite(colors[v])).toBe(true);
      expect(Number.isFinite(colors[v + 1])).toBe(true);
      expect(Number.isFinite(colors[v + 2])).toBe(true);
      expect(colors[v]).toBeGreaterThanOrEqual(0);
      expect(colors[v]).toBeLessThanOrEqual(1);
    }

    // Also test writeCellTerrainColor and computeTerrainRegionNormals directly with invalid args
    const singleBuf = new Float32Array(3);
    const isRock = writeCellTerrainColor({
      height: Number.NaN,
      slope: Number.NaN,
      soilType: TERRAIN_SOIL_TYPE.SAND,
      moisture01: Number.NaN,
      outArray: singleBuf,
      outOffset: 0,
    });
    expect(isRock).toBe(false);
    expect(singleBuf[0]).toBeCloseTo(DEFAULT_TERRAIN_VERTEX_PALETTE.sand[0], 5);

    expect(
      computeTerrainRegionNormals({
        geometry,
        grid,
        dirtyBounds: { minX: 100, maxX: 120, minZ: 100, maxZ: 120 },
      }),
    ).toBe(0);

    disposeDynamicTerrainGeometry(geometry);
  });
});
