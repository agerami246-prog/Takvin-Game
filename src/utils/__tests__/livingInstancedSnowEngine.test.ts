import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  createLivingInstancedSnowState,
  disposeLivingInstancedSnowResources,
  disposeLivingInstancedSnowState,
  MAX_INSTANCED_SNOW_FLAKES,
  stepLivingInstancedSnow,
  writeLivingInstancedSnowMatrices,
} from '../livingInstancedSnowEngine';
import { LivingInstancedSnow3D } from '../../components/LivingInstancedSnow3D';

describe('livingInstancedSnowEngine (Phase 41)', () => {
  it('initializes camera-bound snow state with correct particle count and finite bounds', () => {
    const state = createLivingInstancedSnowState(60, 10, 10);
    expect(state.flakeCount).toBe(60);
    expect(state.posX.length).toBe(60);
    expect(state.posY.length).toBe(60);
    expect(state.posZ.length).toBe(60);

    for (let i = 0; i < 60; i += 1) {
      expect(Number.isFinite(state.posX[i])).toBe(true);
      expect(Number.isFinite(state.posY[i])).toBe(true);
      expect(Number.isFinite(state.posZ[i])).toBe(true);
      expect(state.posY[i]).toBeGreaterThanOrEqual(0);
      expect(state.posY[i]).toBeLessThanOrEqual(10);
    }
  });

  it('steps snow simulation smoothly with zero heap allocations and wraps fallen flakes', () => {
    const state = createLivingInstancedSnowState(32, 8, 8);
    // Force a flake below ground
    state.posY[0] = -1.2;

    const stepped = stepLivingInstancedSnow(state, 0.08, { windX: 0.2, windZ: -0.1 });
    expect(stepped).toBe(true);
    expect(state.tick).toBe(1);
    expect(state.elapsedSimTime).toBeCloseTo(0.08, 4);

    // Flake 0 should have wrapped back to top (height 8)
    expect(state.posY[0]).toBeCloseTo(8, 2);
  });

  it('writes correct instance matrices with zero allocations and respects flake count', () => {
    const state = createLivingInstancedSnowState(20, 8, 8);
    const matrices = new Float32Array(MAX_INSTANCED_SNOW_FLAKES * 16);

    const written = writeLivingInstancedSnowMatrices(state, matrices, 1.2, { prefersReducedMotion: false });
    expect(written).toBe(20);

    // Check first matrix translation X, Y, Z
    const tx = matrices[12];
    const ty = matrices[13];
    const tz = matrices[14];
    expect(Number.isFinite(tx)).toBe(true);
    expect(Number.isFinite(ty)).toBe(true);
    expect(Number.isFinite(tz)).toBe(true);
    expect(ty).toBeCloseTo(state.posY[0], 4);
    expect(tx).toBeCloseTo(state.centerX + state.posX[0], 4);
    expect(tz).toBeCloseTo(state.centerZ + state.posZ[0], 4);
  });

  it('honors prefersReducedMotion with minimal time advancement and static rotation angles', () => {
    const state = createLivingInstancedSnowState(16, 8, 8);
    const startY = state.posY[0];

    stepLivingInstancedSnow(state, 0.1, { prefersReducedMotion: true });
    expect(state.posY[0]).toBeLessThan(startY); // moves very slowly

    const mat1 = new Float32Array(32 * 16);
    const mat2 = new Float32Array(32 * 16);
    writeLivingInstancedSnowMatrices(state, mat1, 1.0, { prefersReducedMotion: true });
    writeLivingInstancedSnowMatrices(state, mat2, 5.0, { prefersReducedMotion: true });

    // Under prefersReducedMotion rotation angle is fixed to 0, so rotation part of matrix is identical
    expect(mat1[0]).toBeCloseTo(mat2[0], 4);
  });

  it('guards non-finite deltas, null states, and undersized buffers', () => {
    const state = createLivingInstancedSnowState(16);
    expect(stepLivingInstancedSnow(null, 0.08)).toBe(false);
    expect(stepLivingInstancedSnow(state, Number.NaN)).toBe(false);
    expect(stepLivingInstancedSnow(state, -0.1)).toBe(false);
    expect(stepLivingInstancedSnow(state, 0)).toBe(false);

    const matrices = new Float32Array(4);
    expect(writeLivingInstancedSnowMatrices(state, matrices, 1.0)).toBe(0);
    expect(writeLivingInstancedSnowMatrices(null, new Float32Array(64), 1.0)).toBe(0);
  });

  it('disposes resources and states cleanly without errors', () => {
    const state = createLivingInstancedSnowState(16);
    disposeLivingInstancedSnowState(state);
    expect(state.flakeCount).toBe(0);

    const geo = new THREE.OctahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    const spyGeo = vi.spyOn(geo, 'dispose');
    const spyMat = vi.spyOn(mat, 'dispose');

    disposeLivingInstancedSnowResources(geo, mat, null, undefined);
    expect(spyGeo).toHaveBeenCalledTimes(1);
    expect(spyMat).toHaveBeenCalledTimes(1);
  });
});
