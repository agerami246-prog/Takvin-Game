import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SHARED_ASSET_CACHE_MAX_ENTRIES,
  buildGeometryCacheKey,
  buildMaterialCacheKey,
  createSharedRaceAssetCache,
  evaluateGlbAssetBudget,
  resolveGlbBudgetPolicy,
  type DisposableResource,
} from '../sharedRaceAssetCacheEngine';
import type { ThermalPresetId } from '../thermalPerformanceEngine';

const PERSIAN_CHAR_PATTERN = /[\u0600-\u06FF]/;

describe('sharedRaceAssetCacheEngine (Phase 17 — Shared Resource Cache & .glb Thermal Budget Guard)', () => {
  describe('resolveGlbBudgetPolicy', () => {
    it('enforces <= 500 KB across all presets and applies tighter limits on ultra_cool', () => {
      const ultraCool = resolveGlbBudgetPolicy('ultra_cool');
      const balanced = resolveGlbBudgetPolicy('balanced');
      const highQuality = resolveGlbBudgetPolicy('high_quality');
      const fallback = resolveGlbBudgetPolicy(undefined);

      expect(ultraCool).toEqual({
        maxFileSizeKb: 350,
        maxTriangles: 1500,
        maxDrawCallsPerUnit: 2,
      });
      expect(balanced).toEqual({
        maxFileSizeKb: 500,
        maxTriangles: 2500,
        maxDrawCallsPerUnit: 3,
      });
      expect(highQuality).toEqual({
        maxFileSizeKb: 500,
        maxTriangles: 4000,
        maxDrawCallsPerUnit: 4,
      });
      expect(fallback).toEqual(balanced);

      const allPresets: ThermalPresetId[] = ['ultra_cool', 'balanced', 'high_quality'];
      for (const preset of allPresets) {
        const policy = resolveGlbBudgetPolicy(preset);
        expect(policy.maxFileSizeKb).toBeLessThanOrEqual(500);
        expect(policy.maxFileSizeKb).toBeGreaterThan(0);
        expect(policy.maxTriangles).toBeGreaterThan(0);
        expect(policy.maxDrawCallsPerUnit).toBeGreaterThan(0);
      }

      expect(ultraCool.maxFileSizeKb).toBeLessThan(balanced.maxFileSizeKb);
      expect(ultraCool.maxTriangles).toBeLessThan(balanced.maxTriangles);
      expect(ultraCool.maxDrawCallsPerUnit).toBeLessThan(balanced.maxDrawCallsPerUnit);
    });
  });

  describe('evaluateGlbAssetBudget', () => {
    it('accepts compliant low-poly .glb metadata with OK reason and Persian message', () => {
      const resultUltra = evaluateGlbAssetBudget(
        {
          path: '/models/humanoid_base.glb',
          fileSizeKb: 240,
          triangles: 1200,
          drawCalls: 2,
        },
        'ultra_cool',
      );
      expect(resultUltra.allowed).toBe(true);
      expect(resultUltra.reasonCode).toBe('OK');
      expect(resultUltra.reasonFa).toMatch(PERSIAN_CHAR_PATTERN);

      const resultBalanced = evaluateGlbAssetBudget(
        {
          path: '/models/angel_winged.glb',
          fileSizeKb: 500,
          triangles: 2500,
          drawCalls: 3,
        },
        'balanced',
      );
      expect(resultBalanced.allowed).toBe(true);
      expect(resultBalanced.reasonCode).toBe('OK');
      expect(resultBalanced.reasonFa).toMatch(PERSIAN_CHAR_PATTERN);
    });

    it('rejects oversized .glb files (> 500 KB, or > 350 KB on ultra_cool) with FILE_TOO_LARGE', () => {
      const oversizedBalanced = evaluateGlbAssetBudget(
        {
          path: '/models/heavy_dragon.glb',
          fileSizeKb: 512,
          triangles: 1800,
          drawCalls: 2,
        },
        'balanced',
      );
      expect(oversizedBalanced.allowed).toBe(false);
      expect(oversizedBalanced.reasonCode).toBe('FILE_TOO_LARGE');
      expect(oversizedBalanced.reasonFa).toMatch(PERSIAN_CHAR_PATTERN);

      const oversizedUltraCool = evaluateGlbAssetBudget(
        {
          path: '/models/medium_knight.glb',
          fileSizeKb: 420,
          triangles: 1200,
          drawCalls: 2,
        },
        'ultra_cool',
      );
      expect(oversizedUltraCool.allowed).toBe(false);
      expect(oversizedUltraCool.reasonCode).toBe('FILE_TOO_LARGE');
      expect(oversizedUltraCool.reasonFa).toMatch(PERSIAN_CHAR_PATTERN);
    });

    it('rejects excessive triangle counts with TOO_MANY_TRIANGLES', () => {
      const result = evaluateGlbAssetBudget(
        {
          path: '/models/dense_titan.glb',
          fileSizeKb: 300,
          triangles: 2800,
          drawCalls: 2,
        },
        'balanced',
      );
      expect(result.allowed).toBe(false);
      expect(result.reasonCode).toBe('TOO_MANY_TRIANGLES');
      expect(result.reasonFa).toMatch(PERSIAN_CHAR_PATTERN);
    });

    it('rejects excessive draw calls with TOO_MANY_DRAW_CALLS', () => {
      const result = evaluateGlbAssetBudget(
        {
          path: '/models/fragmented_cyborg.glb',
          fileSizeKb: 280,
          triangles: 1200,
          drawCalls: 5,
        },
        'high_quality',
      );
      expect(result.allowed).toBe(false);
      expect(result.reasonCode).toBe('TOO_MANY_DRAW_CALLS');
      expect(result.reasonFa).toMatch(PERSIAN_CHAR_PATTERN);
    });

    it('rejects NaN, Infinity, non-positive size, negative metrics, or empty path with INVALID_METADATA', () => {
      const invalidCases = [
        { path: '', fileSizeKb: 100 },
        { path: '   ', fileSizeKb: 100 },
        { path: '/models/a.glb', fileSizeKb: Number.NaN },
        { path: '/models/a.glb', fileSizeKb: Number.POSITIVE_INFINITY },
        { path: '/models/a.glb', fileSizeKb: 0 },
        { path: '/models/a.glb', fileSizeKb: -25 },
        { path: '/models/a.glb', fileSizeKb: 120, triangles: Number.NaN },
        { path: '/models/a.glb', fileSizeKb: 120, triangles: -10 },
        { path: '/models/a.glb', fileSizeKb: 120, drawCalls: Number.NEGATIVE_INFINITY },
        { path: '/models/a.glb', fileSizeKb: 120, drawCalls: -1 },
      ];

      for (const badMeta of invalidCases) {
        const evaluation = evaluateGlbAssetBudget(badMeta, 'balanced');
        expect(evaluation.allowed).toBe(false);
        expect(evaluation.reasonCode).toBe('INVALID_METADATA');
        expect(evaluation.reasonFa).toMatch(PERSIAN_CHAR_PATTERN);
      }
    });
  });

  describe('buildMaterialCacheKey & buildGeometryCacheKey', () => {
    it('builds deterministic canonical material keys across casing, whitespace, and non-finite inputs', () => {
      const keyA = buildMaterialCacheKey('#A1B2C3', '#fff', 0.72, 0.12, false);
      const keyB = buildMaterialCacheKey('  a1b2c3 ', '#FFFFFF', 0.72, 0.12, false);
      expect(keyA).toBe(keyB);

      const keyClampedHigh = buildMaterialCacheKey('#112233', undefined, 5.2, -0.5, true);
      const keyClampedExact = buildMaterialCacheKey('#112233', undefined, 1.0, 0.0, true);
      expect(keyClampedHigh).toBe(keyClampedExact);

      const keyNonFinite = buildMaterialCacheKey('#112233', undefined, Number.NaN, Number.POSITIVE_INFINITY);
      const keyDefault = buildMaterialCacheKey('#112233');
      expect(keyNonFinite).toBe(keyDefault);

      const keyFlat = buildMaterialCacheKey('#112233', undefined, 0.5, 0.2, true);
      const keySmooth = buildMaterialCacheKey('#112233', undefined, 0.5, 0.2, false);
      expect(keyFlat).not.toBe(keySmooth);
    });

    it('builds deterministic canonical geometry keys per archetype, part, and detail level', () => {
      const geoA = buildGeometryCacheKey('draconic', 'Wing Blade', 'medium');
      const geoB = buildGeometryCacheKey('draconic', '  wing   blade  ');
      expect(geoA).toBe(geoB);

      const geoLow = buildGeometryCacheKey('draconic', 'wing_blade', 'low');
      const geoHigh = buildGeometryCacheKey('draconic', 'wing_blade', 'high');
      expect(geoLow).not.toBe(geoA);
      expect(geoHigh).not.toBe(geoA);

      const geoOtherArch = buildGeometryCacheKey('mechanical', 'wing_blade', 'medium');
      expect(geoOtherArch).not.toBe(geoA);
    });
  });

  describe('createSharedRaceAssetCache', () => {
    interface FakeResource extends DisposableResource {
      readonly id: string;
      readonly dispose: ReturnType<typeof vi.fn<() => void>>;
    }

    function makeResource(id: string): FakeResource {
      return { id, dispose: vi.fn<() => void>() };
    }

    it('reuses identical references on cache hits and tracks hits/misses accurately', () => {
      const cache = createSharedRaceAssetCache<FakeResource, FakeResource>();
      expect(cache.maxEntries).toBe(DEFAULT_SHARED_ASSET_CACHE_MAX_ENTRIES);

      const geoFactory = vi.fn(() => makeResource('geo_torso'));
      const matFactory = vi.fn(() => makeResource('mat_outfit'));

      const g1 = cache.getOrCreateGeometry('geo:humanoid:torso:medium', geoFactory);
      const g2 = cache.getOrCreateGeometry('geo:humanoid:torso:medium', geoFactory);
      const m1 = cache.getOrCreateMaterial('mat:#336699', matFactory);
      const m2 = cache.getOrCreateMaterial('mat:#336699', matFactory);
      const m3 = cache.getOrCreateMaterial('mat:#336699', matFactory);

      expect(g1).toBe(g2);
      expect(m1).toBe(m2);
      expect(m2).toBe(m3);
      expect(geoFactory).toHaveBeenCalledTimes(1);
      expect(matFactory).toHaveBeenCalledTimes(1);

      expect(cache.getStats()).toEqual({
        geometryCount: 1,
        materialCount: 1,
        hits: 3,
        misses: 2,
        disposedCount: 0,
      });
    });

    it('evicts and disposes oldest entries when exceeding maxEntries', () => {
      const cache = createSharedRaceAssetCache<FakeResource, FakeResource>(2);

      const g1 = makeResource('g1');
      const m1 = makeResource('m1');
      const g2 = makeResource('g2');
      const m2 = makeResource('m2');

      cache.getOrCreateGeometry('g1', () => g1);
      cache.getOrCreateMaterial('m1', () => m1);
      expect(cache.getStats()).toMatchObject({
        geometryCount: 1,
        materialCount: 1,
        disposedCount: 0,
      });

      // Adding a 3rd entry exceeds maxEntries=2 -> evicts oldest ('g1')
      cache.getOrCreateGeometry('g2', () => g2);
      expect(g1.dispose).toHaveBeenCalledTimes(1);
      expect(m1.dispose).not.toHaveBeenCalled();
      expect(cache.getStats()).toMatchObject({
        geometryCount: 1,
        materialCount: 1,
        disposedCount: 1,
      });

      // Adding a 4th entry evicts next oldest ('m1')
      cache.getOrCreateMaterial('m2', () => m2);
      expect(m1.dispose).toHaveBeenCalledTimes(1);
      expect(g2.dispose).not.toHaveBeenCalled();
      expect(m2.dispose).not.toHaveBeenCalled();
      expect(cache.getStats()).toMatchObject({
        geometryCount: 1,
        materialCount: 1,
        disposedCount: 2,
      });
    });

    it('disposes all cached geometries and materials cleanly on disposeAll() and tolerates faulty dispose()', () => {
      const cache = createSharedRaceAssetCache<DisposableResource, DisposableResource>(Number.NaN);
      expect(cache.maxEntries).toBe(DEFAULT_SHARED_ASSET_CACHE_MAX_ENTRIES);

      const g1 = makeResource('g1');
      const g2: DisposableResource = {}; // resource without dispose method
      const m1 = makeResource('m1');
      const m2: DisposableResource = {
        dispose: vi.fn(() => {
          throw new Error('simulated WebGL context lost');
        }),
      };

      cache.getOrCreateGeometry('g1', () => g1);
      cache.getOrCreateGeometry('g2', () => g2);
      cache.getOrCreateMaterial('m1', () => m1);
      cache.getOrCreateMaterial('m2', () => m2);

      const disposedNow = cache.disposeAll();
      expect(disposedNow).toBe(4);
      expect(g1.dispose).toHaveBeenCalledTimes(1);
      expect(m1.dispose).toHaveBeenCalledTimes(1);
      expect(m2.dispose).toHaveBeenCalledTimes(1);

      expect(cache.getStats()).toEqual({
        geometryCount: 0,
        materialCount: 0,
        hits: 0,
        misses: 4,
        disposedCount: 4,
      });

      // Second disposeAll is a safe no-op
      expect(cache.disposeAll()).toBe(0);
    });
  });
});
