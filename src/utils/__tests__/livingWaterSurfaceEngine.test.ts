import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createLivingTerrainGrid, setTerrainHeight } from '../livingTerrainGridEngine';
import { createLivingWaterFlowState, setLivingWaterDepth } from '../livingWaterFlowEngine';
import { compressLivingTerrainGrid } from '../livingTerrainStorageEngine';
import {
  createLivingWaterSurfaceState,
  disposeLivingWaterSurfaceResources,
  disposeLivingWaterSurfaceState,
  emitLivingWaterRipple,
  resetLivingWaterSurfaceRipples,
  updateLivingWaterSurface,
} from '../livingWaterSurfaceEngine';

describe('livingWaterSurfaceEngine (Phase 20)', () => {
  it('creates finite shimmer offsets and empty ripples', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, cellSize: 1, initialHeight: 0 });
    const surface = createLivingWaterSurfaceState(grid);

    expect(surface.shimmerOffsets.every(Number.isFinite)).toBe(true);
    expect(surface.rippleCount).toBe(0);
    expect(surface.rippleAges.every((v) => v === 0)).toBe(true);
    expect(surface.rippleStrengths.every((v) => v === 0)).toBe(true);
  });

  it('updates shimmer offsets deterministically without NaN', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, cellSize: 1, initialHeight: 0 });
    const flow = createLivingWaterFlowState(grid);
    const surface = createLivingWaterSurfaceState(grid);

    updateLivingWaterSurface(surface, grid, flow, 0);
    expect(surface.shimmerOffsets.every(Number.isFinite)).toBe(true);

    updateLivingWaterSurface(surface, grid, flow, 1.5);
    expect(surface.shimmerOffsets.every(Number.isFinite)).toBe(true);
  });

  it('keeps all values finite when water depth is zero (dry state)', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, cellSize: 1, initialHeight: 0 });
    const flow = createLivingWaterFlowState(grid);
    const surface = createLivingWaterSurfaceState(grid);

    for (let tick = 0; tick < 20; tick += 1) {
      updateLivingWaterSurface(surface, grid, flow, tick * 0.016);
      expect(surface.shimmerOffsets.every(Number.isFinite)).toBe(true);
      expect(surface.rippleAges.every(Number.isFinite)).toBe(true);
      expect(surface.rippleStrengths.every(Number.isFinite)).toBe(true);
    }
  });

  it('emits ripples that decay and reset', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, cellSize: 1, initialHeight: 0 });
    const surface = createLivingWaterSurfaceState(grid);

    emitLivingWaterRipple(surface, 4, 4, 1);
    expect(surface.rippleCount).toBe(1);
    expect(surface.rippleCentersX[0]).toBe(4);
    expect(surface.rippleCentersZ[0]).toBe(4);
    expect(surface.rippleStrengths[0]).toBe(1);
    expect(surface.rippleAges[0]).toBe(0);

    updateLivingWaterSurface(surface, grid, null, 0);
    expect(surface.rippleAges[0]).toBeGreaterThan(0);

    resetLivingWaterSurfaceRipples(surface);
    expect(surface.rippleCount).toBe(0);
    expect(surface.rippleAges[0]).toBe(0);
    expect(surface.rippleStrengths[0]).toBe(0);
  });

  it('rejects invalid ripple emissions without NaN', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, cellSize: 1, initialHeight: 0 });
    const surface = createLivingWaterSurfaceState(grid);

    expect(emitLivingWaterRipple(surface, NaN, 4, 1)).toBeUndefined();
    expect(emitLivingWaterRipple(surface, 4, 4, -1)).toBeUndefined();
    expect(emitLivingWaterRipple(surface, 4, 4, NaN)).toBeUndefined();
    expect(surface.rippleCount).toBe(0);
    expect(surface.rippleStrengths.every(Number.isFinite)).toBe(true);
  });

  it('disposes owned geometry, material, and texture', () => {
    const geometry = new THREE.PlaneGeometry(1, 1);
    const material = new THREE.MeshBasicMaterial();
    const texture = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const disposeGeometry = vi.spyOn(geometry, 'dispose');
    const disposeMaterial = vi.spyOn(material, 'dispose');
    const disposeTexture = vi.spyOn(texture, 'dispose');

    disposeLivingWaterSurfaceResources(geometry, material, texture);

    expect(disposeGeometry).toHaveBeenCalledOnce();
    expect(disposeMaterial).toHaveBeenCalledOnce();
    expect(disposeTexture).toHaveBeenCalledOnce();
  });

  it('disposes surface state buffers to zero', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, cellSize: 1, initialHeight: 0 });
    const surface = createLivingWaterSurfaceState(grid);
    emitLivingWaterRipple(surface, 4, 4, 1);
    updateLivingWaterSurface(surface, grid, null, 0.5);

    disposeLivingWaterSurfaceState(surface);

    expect(surface.shimmerOffsets.every((v) => v === 0)).toBe(true);
    expect(surface.rippleAges.every((v) => v === 0)).toBe(true);
    expect(surface.rippleStrengths.every((v) => v === 0)).toBe(true);
    expect(surface.rippleCount).toBe(0);
  });

  it('preserves schemaVersion 2 on terrain grid after surface updates', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, cellSize: 1, initialHeight: 0 });
    const flow = createLivingWaterFlowState(grid);
    const surface = createLivingWaterSurfaceState(grid);

    setTerrainHeight(grid, 4, 4, 6);
    setLivingWaterDepth(flow, 4, 4, 2);
    updateLivingWaterSurface(surface, grid, flow, 1);

    expect(compressLivingTerrainGrid(grid).schemaVersion).toBe(2);
  });
});
