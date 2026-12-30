import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  createLivingTerrainGrid,
  setTerrainHeight,
} from '../livingTerrainGridEngine';
import {
  createLivingWaterFlowState,
  stepLivingWaterFlow,
} from '../livingWaterFlowEngine';
import { compressLivingTerrainGrid } from '../livingTerrainStorageEngine';
import {
  PREVIEW_MAX_WATERFALL_SPOUTS,
  sampleBilinearTerrainHeight,
  sculptCuratedPreviewTerrain,
} from '../terraformingPreviewZoning';
import {
  createCurvedWaterfallRibbonGeometry,
  createWaterfallFlowTexture,
  createWaterfallSplashRingTexture,
  disposeWaterfallRibbonResources,
  resolveWaterfallPlungeInfo,
  WATERFALL_RIBBON_LENGTH_SEGMENTS,
  WATERFALL_RIBBON_WIDTH_SEGMENTS,
  WATERFALL_SURFACE_OFFSET_MAX,
  WATERFALL_SURFACE_OFFSET_MIN,
  writeCurvedWaterfallRibbonGeometry,
  writeCurvedWaterfallRibbons,
  writeWaterfallRibbonMatrices,
  type WaterfallPlungeInfo,
} from '../waterfallRibbonEngine';
import {
  FOAM_PARTICLES_PER_WATERFALL,
  MIST_PARTICLES_PER_WATERFALL,
  SPLASH_RINGS_PER_WATERFALL,
  writeCascadePlungeFoamMatrices,
  writeCascadePlungeMistMatrices,
  writeCascadeSplashRingMatrices,
} from '../waterfallImpactParticlesEngine';

describe('waterfallRibbonEngine (Phase 18 + Curved Cascading Redesign)', () => {
  it('writes stable finite matrices for each waterfall crown', () => {
    const grid = createLivingTerrainGrid({
      width: 8,
      height: 8,
      cellSize: 2,
      initialHeight: 4,
    });
    setTerrainHeight(grid, 3, 3, 9);
    setTerrainHeight(grid, 2, 3, 5);
    const flow = createLivingWaterFlowState(grid);
    flow.waterfallCrownCount = 1;
    flow.waterfallCrownX[0] = 3;
    flow.waterfallCrownZ[0] = 3;
    flow.waterfallLowerCellX[0] = 2;
    flow.waterfallLowerCellZ[0] = 3;
    const matrices = new Float32Array(32);
    const matrixBuffer = matrices;

    expect(writeWaterfallRibbonMatrices(grid, flow, matrices)).toBe(1);
    expect(matrices).toBe(matrixBuffer);
    const expectedMatrix = [
      0, 0, 2.2, 0,
      0, 4, 0, 0,
      -1, 0, 0, 0,
      -3, 7, -1, 1,
    ];
    expectedMatrix.forEach((value, index) => {
      expect(matrices[index]).toBeCloseTo(value, 5);
    });
    expect(matrices.every(Number.isFinite)).toBe(true);
  });

  it('produces zero active matrices when no waterfalls are present', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, initialHeight: 2 });
    const flow = createLivingWaterFlowState(grid);
    const matrices = new Float32Array(16);
    matrices.fill(Number.NaN);

    expect(writeWaterfallRibbonMatrices(grid, flow, matrices)).toBe(0);
    expect(matrices.every(Number.isNaN)).toBe(true);
  });

  it('builds curved terrain-hugging ribbon BufferGeometry (>= 12x5 segments) locked strictly to terrainHeight + [0.06, 0.12]', () => {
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
    for (let i = 0; i < 8; i += 1) {
      stepLivingWaterFlow(grid, flow, 0.08);
    }

    expect(WATERFALL_RIBBON_LENGTH_SEGMENTS).toBeGreaterThanOrEqual(12);
    expect(WATERFALL_RIBBON_WIDTH_SEGMENTS).toBeGreaterThanOrEqual(5);

    const pool = Array.from({ length: PREVIEW_MAX_WATERFALL_SPOUTS }, () =>
      createCurvedWaterfallRibbonGeometry(),
    );
    const written = writeCurvedWaterfallRibbons(grid, flow, pool, {
      maxSpouts: PREVIEW_MAX_WATERFALL_SPOUTS,
      minSpoutSpacingCells: 2,
      ribbonWidthScale: 0.78,
    });
    expect(written).toBe(3);

    for (let r = 0; r < written; r += 1) {
      const geo = pool[r];
      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
      const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
      const maskAttr = geo.getAttribute('aRibbonMask') as THREE.BufferAttribute;
      const posArr = posAttr.array as Float32Array;
      const normArr = normAttr.array as Float32Array;
      const maskArr = maskAttr.array as Float32Array;

      expect(posAttr.count).toBe(
        (WATERFALL_RIBBON_LENGTH_SEGMENTS + 1) * (WATERFALL_RIBBON_WIDTH_SEGMENTS + 1),
      );
      expect(posArr.every(Number.isFinite)).toBe(true);
      expect(normArr.every(Number.isFinite)).toBe(true);
      expect(maskArr.every(Number.isFinite)).toBe(true);

      // Verify every vertex above the lake surface hugs terrainHeight within [0.06, 0.12]
      const cols = WATERFALL_RIBBON_WIDTH_SEGMENTS + 1;
      for (let i = 0; i <= WATERFALL_RIBBON_LENGTH_SEGMENTS; i += 1) {
        const v = i / WATERFALL_RIBBON_LENGTH_SEGMENTS;
        for (let j = 0; j < cols; j += 1) {
          const idx = i * cols + j;
          const vx = posArr[idx * 3];
          const vy = posArr[idx * 3 + 1];
          const vz = posArr[idx * 3 + 2];
          const groundY = sampleBilinearTerrainHeight(grid, vx, vz);
          if (v <= 0.8) {
            const clearance = vy - groundY;
            expect(clearance).toBeGreaterThanOrEqual(WATERFALL_SURFACE_OFFSET_MIN - 1e-4);
            expect(clearance).toBeLessThanOrEqual(WATERFALL_SURFACE_OFFSET_MAX + 1e-4);
          }
        }
      }

      // Ends fade to alpha 0 while crest/plunge bands carry soft foam > 0
      expect(maskArr[0]).toBeCloseTo(0, 5);
      expect(maskArr[(posAttr.count - 1) * 2]).toBeCloseTo(0, 5);
    }

    // Verify the main hero waterfall at (14, 12) traces >= 3 cascading tiers across the rock shelves
    let mainSpoutIdx = -1;
    for (let i = 0; i < flow.waterfallCrownCount; i += 1) {
      if (flow.waterfallCrownX[i] === 14 && flow.waterfallCrownZ[i] === 12) {
        mainSpoutIdx = i;
        break;
      }
    }
    expect(mainSpoutIdx).toBeGreaterThanOrEqual(0);
    const plungeInfo: WaterfallPlungeInfo = {
      active: false,
      plungeX: 0,
      plungeY: 0,
      plungeZ: 0,
      crestX: 0,
      crestY: 0,
      crestZ: 0,
      yaw: 0,
      tierCount: 0,
    };
    expect(resolveWaterfallPlungeInfo(grid, flow, mainSpoutIdx, plungeInfo)).toBe(true);
    expect(plungeInfo.tierCount).toBeGreaterThanOrEqual(3);
    expect(compressLivingTerrainGrid(grid).schemaVersion).toBe(2);

    disposeWaterfallRibbonResources(pool, new THREE.MeshStandardMaterial());
  });

  it('generates flowing streak and splash ring procedural textures with zero-alpha lateral edges and full disposal', () => {
    const flowTex = createWaterfallFlowTexture(64, 128);
    expect(flowTex.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(flowTex.wrapS).toBe(THREE.ClampToEdgeWrapping);
    expect(flowTex.wrapT).toBe(THREE.RepeatWrapping);

    const flowPixels = flowTex.image.data as Uint8Array;
    // Left (x=0) and right (x=63) edges fade strictly to alpha = 0 on every row
    for (let y = 0; y < 128; y += 1) {
      expect(flowPixels[(y * 64 + 0) * 4 + 3]).toBe(0);
      expect(flowPixels[(y * 64 + 63) * 4 + 3]).toBe(0);
      // Center core has positive opacity without clipping to solid 255 white
      expect(flowPixels[(y * 64 + 32) * 4 + 3]).toBeGreaterThan(100);
    }

    const ringTex = createWaterfallSplashRingTexture(64);
    expect(ringTex.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(ringTex.wrapS).toBe(THREE.ClampToEdgeWrapping);
    expect(ringTex.wrapT).toBe(THREE.ClampToEdgeWrapping);
    const ringPixels = ringTex.image.data as Uint8Array;
    // Outer corners have alpha = 0 (no square border)
    expect(ringPixels[3]).toBe(0);
    expect(ringPixels[(63 * 64 + 63) * 4 + 3]).toBe(0);

    const geometry = new THREE.PlaneGeometry(1, 1);
    const material = new THREE.MeshBasicMaterial();
    const disposeGeometry = vi.spyOn(geometry, 'dispose');
    const disposeMaterial = vi.spyOn(material, 'dispose');
    const disposeFlowTex = vi.spyOn(flowTex, 'dispose');
    const disposeRingTex = vi.spyOn(ringTex, 'dispose');

    disposeWaterfallRibbonResources([geometry], [material], [flowTex, ringTex]);

    expect(disposeGeometry).toHaveBeenCalledOnce();
    expect(disposeMaterial).toHaveBeenCalledOnce();
    expect(disposeFlowTex).toHaveBeenCalledOnce();
    expect(disposeRingTex).toHaveBeenCalledOnce();
  });

  it('writes deterministic finite cascade splash-ring, plunge-foam, and mist matrices and guards non-finite inputs', () => {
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
    for (let i = 0; i < 8; i += 1) {
      stepLivingWaterFlow(grid, flow, 0.08);
    }

    const ringBuf = new Float32Array(PREVIEW_MAX_WATERFALL_SPOUTS * SPLASH_RINGS_PER_WATERFALL * 16);
    const foamBuf = new Float32Array(PREVIEW_MAX_WATERFALL_SPOUTS * FOAM_PARTICLES_PER_WATERFALL * 16);
    const mistBuf = new Float32Array(PREVIEW_MAX_WATERFALL_SPOUTS * MIST_PARTICLES_PER_WATERFALL * 16);
    const opts = { maxSpouts: PREVIEW_MAX_WATERFALL_SPOUTS, minSpoutSpacingCells: 2 };

    expect(writeCascadeSplashRingMatrices(grid, flow, ringBuf, 0, opts)).toBe(
      PREVIEW_MAX_WATERFALL_SPOUTS * SPLASH_RINGS_PER_WATERFALL,
    );
    expect(writeCascadePlungeFoamMatrices(grid, flow, foamBuf, 0, opts)).toBe(
      PREVIEW_MAX_WATERFALL_SPOUTS * FOAM_PARTICLES_PER_WATERFALL,
    );
    expect(writeCascadePlungeMistMatrices(grid, flow, mistBuf, 0, opts)).toBe(
      PREVIEW_MAX_WATERFALL_SPOUTS * MIST_PARTICLES_PER_WATERFALL,
    );
    expect(ringBuf.every(Number.isFinite)).toBe(true);
    expect(foamBuf.every(Number.isFinite)).toBe(true);
    expect(mistBuf.every(Number.isFinite)).toBe(true);

    // Reduced motion (elapsedTime === 0) is strictly deterministic
    const ringSnapshot = Array.from(ringBuf);
    writeCascadeSplashRingMatrices(grid, flow, ringBuf, 0, opts);
    expect(Array.from(ringBuf)).toEqual(ringSnapshot);

    // Non-finite elapsedTime and invalid curved ribbon inputs safely return 0/false
    expect(writeCascadeSplashRingMatrices(grid, flow, ringBuf, Number.NaN, opts)).toBe(0);
    expect(writeCurvedWaterfallRibbonGeometry(grid, flow, -1, createCurvedWaterfallRibbonGeometry())).toBe(false);
  });
});