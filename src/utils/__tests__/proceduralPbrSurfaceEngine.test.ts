import { describe, expect, it, afterEach } from 'vitest';
import * as THREE from 'three';
import {
  computeTerrainSlopeRockWeight,
  generateProceduralPbrBuffers,
  PROCEDURAL_PBR_MATERIAL_KINDS,
  PROCEDURAL_PBR_PROFILES,
  resolveProceduralPbrNormalEnabled,
  resolveProceduralPbrTextureSize,
  sampleTileableFbm,
  sampleTileableValueNoise,
} from '../proceduralPbrSurfaceEngine';
import {
  disposeAllProceduralPbrTextures,
  disposeProceduralPbrTextureSet,
  getProceduralPbrCacheStats,
  getProceduralPbrTextureSet,
} from '../proceduralPbrTextureCache';
import {
  buildProceduralIblEquirectBuffer,
  disposeAllProceduralIblEnvironments,
  resolveIblPhaseFromAtmosphere,
  resolveIblResolution,
  resolveRecommendedEnvMapIntensity,
} from '../proceduralIblEnvironment';

function decodeNormal(buf: Uint8Array, idx: number): { nx: number; ny: number; nz: number } {
  const nx = (buf[idx] / 255) * 2 - 1;
  const ny = (buf[idx + 1] / 255) * 2 - 1;
  const nz = (buf[idx + 2] / 255) * 2 - 1;
  return { nx, ny, nz };
}

function edgeMeanAbsDiff(buf: Uint8Array, size: number, axis: 'x' | 'y'): number {
  let diffSum = 0;
  let count = 0;
  for (let i = 0; i < size; i += 1) {
    const aIdx = axis === 'x' ? i * size * 4 : i * 4;
    const bIdx = axis === 'x' ? (i * size + (size - 1)) * 4 : ((size - 1) * size + i) * 4;
    // Compare luminance / red channel + green + blue across wrapping border
    diffSum += Math.abs(buf[aIdx] - buf[bIdx]);
    diffSum += Math.abs(buf[aIdx + 1] - buf[bIdx + 1]);
    diffSum += Math.abs(buf[aIdx + 2] - buf[bIdx + 2]);
    count += 3;
  }
  return count > 0 ? diffSum / count : 0;
}

describe('proceduralPbrSurfaceEngine', () => {
  afterEach(() => {
    disposeAllProceduralPbrTextures();
    disposeAllProceduralIblEnvironments();
  });

  it('produces deterministic, NaN-free outputs for a fixed seed across all 8 profiles', () => {
    for (const kind of PROCEDURAL_PBR_MATERIAL_KINDS) {
      const a = generateProceduralPbrBuffers(kind, 128, { seedOverride: 424242 });
      const b = generateProceduralPbrBuffers(kind, 128, { seedOverride: 424242 });
      const c = generateProceduralPbrBuffers(kind, 128, { seedOverride: 999991 });

      expect(a.albedo.length).toBe(128 * 128 * 4);
      expect(a.normal.length).toBe(128 * 128 * 4);
      expect(a.roughness.length).toBe(128 * 128 * 4);

      expect(a.albedo).toEqual(b.albedo);
      expect(a.normal).toEqual(b.normal);
      expect(a.roughness).toEqual(b.roughness);
      expect(a.stats).toEqual(b.stats);

      // Different seed should vary the procedural pattern (at least roughness/albedo)
      let differs = false;
      for (let i = 0; i < a.albedo.length; i += 4) {
        if (a.albedo[i] !== c.albedo[i] || a.roughness[i] !== c.roughness[i]) {
          differs = true;
          break;
        }
      }
      expect(differs).toBe(true);

      // Zero NaN/Infinity in summary stats
      expect(Number.isFinite(a.stats.meanRoughness)).toBe(true);
      expect(Number.isFinite(a.stats.minRoughness)).toBe(true);
      expect(Number.isFinite(a.stats.maxRoughness)).toBe(true);
      expect(Number.isFinite(a.stats.meanAlbedo)).toBe(true);
      expect(Number.isFinite(a.stats.meanNormalZ)).toBe(true);
    }
  });

  it('guards non-finite inputs safely in tileable noise helpers and generator', () => {
    expect(Number.isFinite(sampleTileableValueNoise(Number.NaN, Number.POSITIVE_INFINITY, -5, 4, 11))).toBe(true);
    expect(Number.isFinite(sampleTileableFbm(Number.NEGATIVE_INFINITY, Number.NaN, 0, 7, 100))).toBe(true);

    const safe = generateProceduralPbrBuffers('building_adobe_stone', 128, {
      seedOverride: Number.NaN,
      normalStrengthOverride: Number.POSITIVE_INFINITY,
    });
    expect(Number.isFinite(safe.stats.meanRoughness)).toBe(true);
    expect(Number.isFinite(safe.stats.meanNormalZ)).toBe(true);
    expect(safe.stats.meanNormalZ).toBeGreaterThan(0.2);
  });

  it('maintains seamless tileability across left/right and top/bottom edges', () => {
    const size = 128;
    for (const kind of PROCEDURAL_PBR_MATERIAL_KINDS) {
      const set = generateProceduralPbrBuffers(kind, size);
      const albedoDx = edgeMeanAbsDiff(set.albedo, size, 'x');
      const albedoDy = edgeMeanAbsDiff(set.albedo, size, 'y');
      const roughDx = edgeMeanAbsDiff(set.roughness, size, 'x');
      const roughDy = edgeMeanAbsDiff(set.roughness, size, 'y');

      // On seamless periodic fields, wrapping edge diff stays close to adjacent-row grout/grain step
      // Compare wrap seam (0 <-> size-1) with row (0 <-> 1) / col (0 <-> 1)
      let adjAlbedoDx = 0;
      let adjAlbedoDy = 0;
      let adjRoughDx = 0;
      let adjRoughDy = 0;
      for (let i = 0; i < size; i += 1) {
        const ax0 = i * size * 4;
        const ax1 = (i * size + 1) * 4;
        adjAlbedoDx +=
          Math.abs(set.albedo[ax0] - set.albedo[ax1]) +
          Math.abs(set.albedo[ax0 + 1] - set.albedo[ax1 + 1]) +
          Math.abs(set.albedo[ax0 + 2] - set.albedo[ax1 + 2]);
        adjRoughDx +=
          Math.abs(set.roughness[ax0] - set.roughness[ax1]) +
          Math.abs(set.roughness[ax0 + 1] - set.roughness[ax1 + 1]) +
          Math.abs(set.roughness[ax0 + 2] - set.roughness[ax1 + 2]);
        const ay0 = i * 4;
        const ay1 = (size + i) * 4;
        adjAlbedoDy +=
          Math.abs(set.albedo[ay0] - set.albedo[ay1]) +
          Math.abs(set.albedo[ay0 + 1] - set.albedo[ay1 + 1]) +
          Math.abs(set.albedo[ay0 + 2] - set.albedo[ay1 + 2]);
        adjRoughDy +=
          Math.abs(set.roughness[ay0] - set.roughness[ay1]) +
          Math.abs(set.roughness[ay0 + 1] - set.roughness[ay1 + 1]) +
          Math.abs(set.roughness[ay0 + 2] - set.roughness[ay1 + 2]);
      }
      adjAlbedoDx /= size * 3;
      adjAlbedoDy /= size * 3;
      adjRoughDx /= size * 3;
      adjRoughDy /= size * 3;

      expect(albedoDx).toBeLessThanOrEqual(Math.max(12, adjAlbedoDx * 1.15));
      expect(albedoDy).toBeLessThanOrEqual(Math.max(12, adjAlbedoDy * 1.15));
      expect(roughDx).toBeLessThanOrEqual(Math.max(14, adjRoughDx * 1.15));
      expect(roughDy).toBeLessThanOrEqual(Math.max(14, adjRoughDy * 1.15));

      // Periodic noise wraps identically at period boundary
      expect(sampleTileableValueNoise(0, 0.37, 8, 8, 12345)).toBeCloseTo(
        sampleTileableValueNoise(1, 0.37, 8, 8, 12345),
        8,
      );
      expect(sampleTileableValueNoise(0.29, 0, 8, 8, 12345)).toBeCloseTo(
        sampleTileableValueNoise(0.29, 1, 8, 8, 12345),
        8,
      );
      expect(sampleTileableFbm(0, 0.61, 4, 4, 54321)).toBeCloseTo(
        sampleTileableFbm(1, 0.61, 4, 4, 54321),
        8,
      );
    }
  });

  it('generates valid tangent-space normal maps with unit length ~1 and positive Z in [0..255]', () => {
    for (const kind of PROCEDURAL_PBR_MATERIAL_KINDS) {
      const set = generateProceduralPbrBuffers(kind, 128);
      let minLen = Number.POSITIVE_INFINITY;
      let maxLen = 0;
      let minB = 255;
      let invalidBytes = 0;
      let nonPositiveZ = 0;

      for (let i = 0; i < set.normal.length; i += 4) {
        const r = set.normal[i];
        const g = set.normal[i + 1];
        const b = set.normal[i + 2];
        const a = set.normal[i + 3];

        if (r < 0 || r > 255 || g < 0 || g > 255 || b < 0 || b > 255 || a !== 255) {
          invalidBytes += 1;
        }
        if (b < minB) minB = b;

        const { nx, ny, nz } = decodeNormal(set.normal, i);
        if (!(nz > 0)) nonPositiveZ += 1;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (len < minLen) minLen = len;
        if (len > maxLen) maxLen = len;
      }

      expect(invalidBytes).toBe(0);
      expect(nonPositiveZ).toBe(0);
      expect(minB).toBeGreaterThanOrEqual(128); // Z > 0
      // Quantization error on 8-bit tangent normals stays tightly within [0.95, 1.05]
      expect(minLen).toBeGreaterThan(0.95);
      expect(maxLen).toBeLessThan(1.05);
      expect(set.stats.meanNormalZ).toBeGreaterThan(0.5);
    }
  });

  it('physically separates glossy glazed/metal roughness from matte adobe/sand roughness', () => {
    const dome = generateProceduralPbrBuffers('dome_turquoise_tile', 128);
    const bronze = generateProceduralPbrBuffers('metal_bronze_armor', 128);
    const adobe = generateProceduralPbrBuffers('building_adobe_stone', 128);
    const sand = generateProceduralPbrBuffers('terrain_sand_desert', 128);
    const grass = generateProceduralPbrBuffers('terrain_earth_grass', 128);
    const rock = generateProceduralPbrBuffers('terrain_rock_cliff', 128);

    // Check profile physical bands
    expect(dome.stats.meanRoughness).toBeGreaterThanOrEqual(0.17);
    expect(dome.stats.meanRoughness).toBeLessThanOrEqual(0.35);
    expect(bronze.stats.meanRoughness).toBeGreaterThanOrEqual(0.21);
    expect(bronze.stats.meanRoughness).toBeLessThanOrEqual(0.41);
    expect(adobe.stats.meanRoughness).toBeGreaterThanOrEqual(0.79);
    expect(adobe.stats.meanRoughness).toBeLessThanOrEqual(0.96);
    expect(sand.stats.meanRoughness).toBeGreaterThanOrEqual(0.79);
    expect(sand.stats.meanRoughness).toBeLessThanOrEqual(0.96);
    expect(grass.stats.meanRoughness).toBeGreaterThanOrEqual(0.77);
    expect(rock.stats.meanRoughness).toBeGreaterThanOrEqual(0.64);
    expect(rock.stats.meanRoughness).toBeLessThanOrEqual(0.91);

    // Strong contrast between glossy ceramic/bronze and matte terrain/adobe
    expect(dome.stats.meanRoughness).toBeLessThan(adobe.stats.meanRoughness - 0.45);
    expect(bronze.stats.meanRoughness).toBeLessThan(adobe.stats.meanRoughness - 0.4);
    expect(dome.stats.meanRoughness).toBeLessThan(sand.stats.meanRoughness - 0.45);
    expect(bronze.stats.meanRoughness).toBeLessThan(sand.stats.meanRoughness - 0.4);

    // Verify all 8 profile roughness ranges stay physically ordered
    for (const kind of PROCEDURAL_PBR_MATERIAL_KINDS) {
      const p = PROCEDURAL_PBR_PROFILES[kind];
      expect(p.roughnessMin).toBeLessThan(p.roughnessMax);
      expect(p.albedoMin).toBeGreaterThan(0.7);
      expect(p.albedoMax).toBeLessThanOrEqual(1.0);
    }
  });

  it('maps texture resolution and normal map enablement strictly to graphics tier', () => {
    expect(resolveProceduralPbrTextureSize('low', false)).toBe(128);
    expect(resolveProceduralPbrTextureSize('medium', false)).toBe(256);
    expect(resolveProceduralPbrTextureSize('high', false)).toBe(512);
    expect(resolveProceduralPbrTextureSize('high', true)).toBe(128);

    expect(resolveProceduralPbrNormalEnabled('low', false)).toBe(false);
    expect(resolveProceduralPbrNormalEnabled('medium', true)).toBe(false);
    expect(resolveProceduralPbrNormalEnabled('high', true)).toBe(false);
    expect(resolveProceduralPbrNormalEnabled('medium', false)).toBe(true);
    expect(resolveProceduralPbrNormalEnabled('high', false)).toBe(true);
  });

  it('computes smooth, NaN-safe terrain slope rock weight', () => {
    expect(computeTerrainSlopeRockWeight(1.0)).toBeCloseTo(0, 5);
    expect(computeTerrainSlopeRockWeight(0.88)).toBeCloseTo(0, 5);
    expect(computeTerrainSlopeRockWeight(0.0)).toBeCloseTo(1, 5);
    expect(computeTerrainSlopeRockWeight(0.35)).toBeCloseTo(1, 5);
    // Negative Y (underside/overhang) uses abs(normalY)
    expect(computeTerrainSlopeRockWeight(-0.2)).toBeCloseTo(1, 5);
    expect(computeTerrainSlopeRockWeight(-0.95)).toBeCloseTo(0, 5);

    // Threshold zone around normal.y = 0.72 produces visible cliff blend
    const at72 = computeTerrainSlopeRockWeight(0.72);
    expect(at72).toBeGreaterThan(0.1);
    expect(at72).toBeLessThan(0.9);
    expect(computeTerrainSlopeRockWeight(0.6)).toBeGreaterThan(at72);

    // Non-finite inputs default safely to flat terrain (0)
    expect(computeTerrainSlopeRockWeight(Number.NaN)).toBe(0);
    expect(computeTerrainSlopeRockWeight(Number.POSITIVE_INFINITY)).toBe(0);
    expect(computeTerrainSlopeRockWeight(Number.NEGATIVE_INFINITY)).toBe(0);
  });

  it('caches singleton DataTextures with proper color spaces and cleans up deterministically', () => {
    const lowSetA = getProceduralPbrTextureSet('dome_turquoise_tile', 'low');
    const lowSetB = getProceduralPbrTextureSet('dome_turquoise_tile', 'low');
    expect(lowSetA).toBe(lowSetB);
    expect(lowSetA.size).toBe(128);
    expect(lowSetA.normalMap).toBeNull();
    expect(lowSetA.albedoMap.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(lowSetA.roughnessMap.colorSpace).toBe(THREE.NoColorSpace);
    expect(lowSetA.albedoMap.wrapS).toBe(THREE.RepeatWrapping);
    expect(lowSetA.albedoMap.wrapT).toBe(THREE.RepeatWrapping);
    expect(lowSetA.albedoMap.generateMipmaps).toBe(true);
    expect(lowSetA.albedoMap.userData.sharedResource).toBe(true);
    expect(lowSetA.roughnessMap.userData.sharedResource).toBe(true);

    const medSet = getProceduralPbrTextureSet('terrain_earth_grass', 'medium');
    expect(medSet.size).toBe(256);
    expect(medSet.normalMap).not.toBeNull();
    expect(medSet.normalMap?.colorSpace).toBe(THREE.NoColorSpace);
    expect(medSet.normalMap?.userData.sharedResource).toBe(true);
    expect(medSet.albedoMap.repeat.x).toBe(76);
    expect(medSet.albedoMap.repeat.y).toBe(76);

    expect(getProceduralPbrCacheStats()).toEqual({ entryCount: 2, textureCount: 5 });

    // Ref-count still 1 for lowSet after one release (was acquired twice)
    expect(disposeProceduralPbrTextureSet('dome_turquoise_tile', 'low', false, false)).toBe(false);
    expect(disposeProceduralPbrTextureSet('dome_turquoise_tile', 'low', false, false)).toBe(true);
    expect(getProceduralPbrCacheStats()).toEqual({ entryCount: 1, textureCount: 3 });

    const disposed = disposeAllProceduralPbrTextures();
    expect(disposed).toBe(3);
    expect(getProceduralPbrCacheStats()).toEqual({ entryCount: 0, textureCount: 0 });
  });

  it('generates valid procedural IBL phases, resolutions, intensities, and sky buffers', () => {
    expect(resolveIblPhaseFromAtmosphere(0.05, 0.1)).toBe('day');
    expect(resolveIblPhaseFromAtmosphere(0.35, 0.6)).toBe('sunset');
    expect(resolveIblPhaseFromAtmosphere(0.85, 0.1)).toBe('night');
    expect(resolveIblPhaseFromAtmosphere(Number.NaN, Number.NaN)).toBe('day');

    expect(resolveIblResolution('low', false)).toBe(64);
    expect(resolveIblResolution('high', true)).toBe(64);
    expect(resolveIblResolution('medium', false)).toBe(128);
    expect(resolveIblResolution('high', false)).toBe(128);

    const dayDome = resolveRecommendedEnvMapIntensity('dome_turquoise_tile', 'day', 'high', false);
    const lowAdobe = resolveRecommendedEnvMapIntensity('building_adobe_stone', 'night', 'low', false);
    expect(dayDome).toBeGreaterThan(lowAdobe);

    const sky = buildProceduralIblEquirectBuffer('sunset', 128, 64);
    expect(sky.length).toBe(128 * 64 * 4);
    for (let i = 0; i < sky.length; i += 4) {
      expect(sky[i + 3]).toBe(255);
    }
  });
});
