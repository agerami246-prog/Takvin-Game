import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createLivingTerrainGrid, setTerrainHeight } from '../livingTerrainGridEngine';
import { createLivingWaterFlowState } from '../livingWaterFlowEngine';
import { compressLivingTerrainGrid } from '../livingTerrainStorageEngine';
import {
  disposeWaterfallImpactResources,
  FALLING_STREAKS_PER_WATERFALL,
  FOAM_PARTICLES_PER_WATERFALL,
  MIST_PARTICLES_PER_WATERFALL,
  writeWaterfallFallingStreakMatrices,
  writeWaterfallFoamMatrices,
  writeWaterfallMistMatrices,
} from '../waterfallImpactParticlesEngine';

function createImpactFixture() {
  const grid = createLivingTerrainGrid({ width: 8, height: 8, cellSize: 2, initialHeight: 2 });
  setTerrainHeight(grid, 3, 3, 9);
  setTerrainHeight(grid, 2, 3, 4);
  const flow = createLivingWaterFlowState(grid);
  flow.waterfallCrownCount = 1;
  flow.waterfallCrownX[0] = 3;
  flow.waterfallCrownZ[0] = 3;
  flow.waterfallLowerCellX[0] = 2;
  flow.waterfallLowerCellZ[0] = 3;
  return { grid, flow };
}

describe('waterfallImpactParticlesEngine (Phase 19)', () => {
  it('writes stable finite foam-ring and drifting-mist matrices from lower-cell coordinates', () => {
    const { grid, flow } = createImpactFixture();
    const foam = new Float32Array(FOAM_PARTICLES_PER_WATERFALL * 16);
    const mist = new Float32Array(MIST_PARTICLES_PER_WATERFALL * 16);
    const foamBuffer = foam;
    const mistBuffer = mist;

    expect(writeWaterfallFoamMatrices(grid, flow, foam, 1.25)).toBe(FOAM_PARTICLES_PER_WATERFALL);
    expect(writeWaterfallMistMatrices(grid, flow, mist, 1.25)).toBe(MIST_PARTICLES_PER_WATERFALL);
    expect(foam).toBe(foamBuffer);
    expect(mist).toBe(mistBuffer);
    expect(foam.every(Number.isFinite)).toBe(true);
    expect(mist.every(Number.isFinite)).toBe(true);
    expect(foam[13]).toBeGreaterThan(4.06);
    expect(foam[13]).toBeLessThan(4.14);
    expect(mist[13]).toBeGreaterThan(4.18);
    expect(compressLivingTerrainGrid(grid).schemaVersion).toBe(2);

    const firstFoam = Array.from(foam);
    writeWaterfallFoamMatrices(grid, flow, foam, 1.25);
    expect(Array.from(foam)).toEqual(firstFoam);
    writeWaterfallFoamMatrices(grid, flow, foam, 2.25);
    expect(Array.from(foam)).not.toEqual(firstFoam);
  });

  it('writes no active particles when there are no waterfalls', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, initialHeight: 2 });
    const flow = createLivingWaterFlowState(grid);
    const foam = new Float32Array(FOAM_PARTICLES_PER_WATERFALL * 16);
    const mist = new Float32Array(MIST_PARTICLES_PER_WATERFALL * 16);
    const falling = new Float32Array(FALLING_STREAKS_PER_WATERFALL * 16);
    foam.fill(Number.NaN);
    mist.fill(Number.NaN);
    falling.fill(Number.NaN);

    expect(writeWaterfallFoamMatrices(grid, flow, foam, 0)).toBe(0);
    expect(writeWaterfallMistMatrices(grid, flow, mist, 0)).toBe(0);
    expect(writeWaterfallFallingStreakMatrices(grid, flow, falling, 0)).toBe(0);
    expect(foam.every(Number.isNaN)).toBe(true);
    expect(mist.every(Number.isNaN)).toBe(true);
    expect(falling.every(Number.isNaN)).toBe(true);
  });

  it('moves deterministic water streaks down from the crown toward the lower cell', () => {
    const { grid, flow } = createImpactFixture();
    const falling = new Float32Array(FALLING_STREAKS_PER_WATERFALL * 16);
    const initialHeightBuffer = falling;

    expect(writeWaterfallFallingStreakMatrices(grid, flow, falling, 0))
      .toBe(FALLING_STREAKS_PER_WATERFALL);
    expect(falling).toBe(initialHeightBuffer);
    expect(falling[13]).toBeCloseTo(9, 5);
    expect(falling[12]).toBeCloseTo(-3, 5);
    expect(falling.every(Number.isFinite)).toBe(true);

    const atStart = Array.from(falling);
    writeWaterfallFallingStreakMatrices(grid, flow, falling, 0.25);
    expect(falling[13]).toBeLessThan(atStart[13]);
    expect(falling[13]).toBeGreaterThan(4);
    expect(Array.from(falling)).not.toEqual(atStart);

    const repeated = new Float32Array(FALLING_STREAKS_PER_WATERFALL * 16);
    writeWaterfallFallingStreakMatrices(grid, flow, repeated, 0.25);
    expect(Array.from(falling)).toEqual(Array.from(repeated));
  });

  it('disposes all owned particle geometries and materials', () => {
    const foamGeometry = new THREE.SphereGeometry(1);
    const foamMaterial = new THREE.MeshBasicMaterial();
    const mistGeometry = new THREE.SphereGeometry(1);
    const mistMaterial = new THREE.MeshBasicMaterial();
    const fallingGeometry = new THREE.CapsuleGeometry(1, 1);
    const fallingMaterial = new THREE.MeshBasicMaterial();
    const disposeFoamGeometry = vi.spyOn(foamGeometry, 'dispose');
    const disposeFoamMaterial = vi.spyOn(foamMaterial, 'dispose');
    const disposeMistGeometry = vi.spyOn(mistGeometry, 'dispose');
    const disposeMistMaterial = vi.spyOn(mistMaterial, 'dispose');
    const disposeFallingGeometry = vi.spyOn(fallingGeometry, 'dispose');
    const disposeFallingMaterial = vi.spyOn(fallingMaterial, 'dispose');

    disposeWaterfallImpactResources(
      foamGeometry,
      foamMaterial,
      mistGeometry,
      mistMaterial,
      fallingGeometry,
      fallingMaterial,
    );

    expect(disposeFoamGeometry).toHaveBeenCalledOnce();
    expect(disposeFoamMaterial).toHaveBeenCalledOnce();
    expect(disposeMistGeometry).toHaveBeenCalledOnce();
    expect(disposeMistMaterial).toHaveBeenCalledOnce();
    expect(disposeFallingGeometry).toHaveBeenCalledOnce();
    expect(disposeFallingMaterial).toHaveBeenCalledOnce();
  });
});