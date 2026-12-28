import { describe, expect, it, vi } from 'vitest';
import {
  createGlbLazyAssetLoader,
  normalizeGlbAssetPath,
  resolveGlbLoaderThermalPolicy,
} from '../glbLazyAssetLoaderEngine';
import type { DisposableResource } from '../sharedRaceAssetCacheEngine';
import type { ThermalPresetId } from '../thermalPerformanceEngine';

const PERSIAN_CHAR_PATTERN = /[\u0600-\u06FF]/;

interface FakeGlbAsset extends DisposableResource {
  readonly id: string;
  readonly dispose: ReturnType<typeof vi.fn<() => void>>;
}

function makeFakeAsset(id: string): FakeGlbAsset {
  return {
    id,
    dispose: vi.fn<() => void>(),
  };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('glbLazyAssetLoaderEngine (Phase 26 — Lazy .glb Asset Loader, Priority Queue & Smart LRU Cache)', () => {
  describe('resolveGlbLoaderThermalPolicy', () => {
    it('scales strictly from ultra_cool < balanced < high_quality and disables prefetch on ultra_cool', () => {
      const ultraCool = resolveGlbLoaderThermalPolicy('ultra_cool');
      const balanced = resolveGlbLoaderThermalPolicy('balanced');
      const highQuality = resolveGlbLoaderThermalPolicy('high_quality');
      const fallback = resolveGlbLoaderThermalPolicy(undefined);

      expect(ultraCool).toEqual({
        maxConcurrentLoads: 1,
        maxCachedModels: 10,
        maxCacheMemoryKb: 3500,
        allowBackgroundPrefetch: false,
      });
      expect(balanced).toEqual({
        maxConcurrentLoads: 2,
        maxCachedModels: 20,
        maxCacheMemoryKb: 8000,
        allowBackgroundPrefetch: true,
      });
      expect(highQuality).toEqual({
        maxConcurrentLoads: 3,
        maxCachedModels: 32,
        maxCacheMemoryKb: 14000,
        allowBackgroundPrefetch: true,
      });
      expect(fallback).toEqual(balanced);

      expect(ultraCool.maxConcurrentLoads).toBeLessThan(balanced.maxConcurrentLoads);
      expect(balanced.maxConcurrentLoads).toBeLessThan(highQuality.maxConcurrentLoads);
      expect(ultraCool.maxCachedModels).toBeLessThan(balanced.maxCachedModels);
      expect(balanced.maxCachedModels).toBeLessThan(highQuality.maxCachedModels);
      expect(ultraCool.maxCacheMemoryKb).toBeLessThan(balanced.maxCacheMemoryKb);
      expect(balanced.maxCacheMemoryKb).toBeLessThan(highQuality.maxCacheMemoryKb);
      expect(ultraCool.allowBackgroundPrefetch).toBe(false);
      expect(balanced.allowBackgroundPrefetch).toBe(true);
      expect(highQuality.allowBackgroundPrefetch).toBe(true);
    });
  });

  describe('normalizeGlbAssetPath', () => {
    it('trims valid .glb and .gltf paths and preserves query strings', () => {
      expect(normalizeGlbAssetPath('  /models/citadel_ancient.glb  ')).toBe(
        '/models/citadel_ancient.glb',
      );
      expect(normalizeGlbAssetPath('/models/hero.GLTF?v=2')).toBe('/models/hero.GLTF?v=2');
      expect(normalizeGlbAssetPath('https://cdn.example.com/models/ship.glb#mesh')).toBe(
        'https://cdn.example.com/models/ship.glb#mesh',
      );
    });

    it('rejects blank, non-model, path-traversal, and unsafe protocol paths', () => {
      const invalidPaths = [
        null,
        undefined,
        '',
        '   ',
        '.glb',
        '/models/.glb',
        '/models/texture.png',
        '/models/../secret.glb',
        '../models/a.glb',
        '\\models\\a.glb',
        '//evil.example.com/model.glb',
        'javascript:alert(1).glb',
        'data:model/gltf-binary;base64,AAAA.glb',
        'file:///etc/passwd.glb',
      ];

      for (const bad of invalidPaths) {
        expect(normalizeGlbAssetPath(bad)).toBeNull();
      }
    });
  });

  describe('createGlbLazyAssetLoader', () => {
    it('performs zero fetches on creation and returns cached hits on repeat calls', async () => {
      let currentTimeMs = 1000;
      const asset = makeFakeAsset('citadel');
      const loaderFn = vi.fn(async () => ({
        asset,
        fileSizeKb: 220,
        triangles: 1100,
        drawCalls: 2,
      }));

      const loader = createGlbLazyAssetLoader<FakeGlbAsset>({
        presetId: 'balanced',
        loaderFn,
        nowFn: () => {
          currentTimeMs += 50;
          return currentTimeMs;
        },
      });

      // Zero startup blocking
      expect(loaderFn).not.toHaveBeenCalled();
      expect(loader.getStats()).toEqual({
        cachedCount: 0,
        totalCachedKb: 0,
        activeLoads: 0,
        queuedCount: 0,
        cacheHits: 0,
        cacheMisses: 0,
        evictedCount: 0,
        fallbackCount: 0,
      });

      const first = await loader.requestAsset(' /models/citadel_ancient.glb ');
      expect(first.status).toBe('ready');
      expect(first.fromCache).toBe(false);
      expect(first.asset).toBe(asset);
      expect(first.fileSizeKb).toBe(220);

      const second = await loader.requestAsset('/models/citadel_ancient.glb');
      expect(second.status).toBe('ready');
      expect(second.fromCache).toBe(true);
      expect(second.asset).toBe(asset);

      expect(loaderFn).toHaveBeenCalledTimes(1);
      expect(loader.getCached('/models/citadel_ancient.glb')?.hitCount).toBe(2);
      expect(loader.getStats()).toEqual({
        cachedCount: 1,
        totalCachedKb: 220,
        activeLoads: 0,
        queuedCount: 0,
        cacheHits: 1,
        cacheMisses: 1,
        evictedCount: 0,
        fallbackCount: 0,
      });
    });

    it('deduplicates concurrent in-flight requests for the same path', async () => {
      const deferred = createDeferred<{
        asset: FakeGlbAsset;
        fileSizeKb: number;
        triangles: number;
        drawCalls: number;
      }>();
      const loaderFn = vi.fn(() => deferred.promise);

      const loader = createGlbLazyAssetLoader<FakeGlbAsset>({
        presetId: 'balanced',
        loaderFn,
      });

      const p1 = loader.requestAsset('/models/dragon_beast.glb');
      const p2 = loader.requestAsset('  /models/dragon_beast.glb ');
      const p3 = loader.requestAsset('/models/dragon_beast.glb', { priority: 'critical' });

      expect(loaderFn).toHaveBeenCalledTimes(1);
      expect(loader.getStats().activeLoads).toBe(1);

      const asset = makeFakeAsset('dragon');
      deferred.resolve({ asset, fileSizeKb: 310, triangles: 1400, drawCalls: 2 });

      const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
      expect(r1.status).toBe('ready');
      expect(r1.asset).toBe(asset);
      expect(r2.asset).toBe(asset);
      expect(r3.asset).toBe(asset);
      expect(loader.getStats().cacheMisses).toBe(1);
    });

    it('evicts and disposes least-recently-used entries when exceeding maxCachedModels', async () => {
      let tick = 100;
      const assets = new Map<string, FakeGlbAsset>();

      const loader = createGlbLazyAssetLoader<FakeGlbAsset>({
        presetId: 'ultra_cool', // maxCachedModels: 10
        nowFn: () => {
          tick += 10;
          return tick;
        },
        loaderFn: async (path) => {
          const created = makeFakeAsset(path);
          assets.set(path, created);
          return { asset: created, fileSizeKb: 100, triangles: 500, drawCalls: 1 };
        },
      });

      // Load 10 models (0..9)
      for (let i = 0; i < 10; i += 1) {
        const res = await loader.requestAsset(`/models/unit_${i}.glb`);
        expect(res.status).toBe('ready');
      }

      // Refresh unit_0 so unit_1 becomes the least-recently-used entry
      const hitZero = await loader.requestAsset('/models/unit_0.glb');
      expect(hitZero.fromCache).toBe(true);

      // Load 11th model -> unit_1 must be evicted and disposed, while unit_0 stays cached
      const eleventh = await loader.requestAsset('/models/unit_10.glb');
      expect(eleventh.status).toBe('ready');

      expect(assets.get('/models/unit_1.glb')?.dispose).toHaveBeenCalledTimes(1);
      expect(assets.get('/models/unit_0.glb')?.dispose).not.toHaveBeenCalled();
      expect(loader.getCached('/models/unit_1.glb')).toBeNull();
      expect(loader.getCached('/models/unit_0.glb')).not.toBeNull();
      expect(loader.getStats()).toMatchObject({
        cachedCount: 10,
        totalCachedKb: 1000,
        evictedCount: 1,
      });
    });

    it('evicts and disposes LRU entries when exceeding maxCacheMemoryKb', async () => {
      const assets = new Map<string, FakeGlbAsset>();
      const loader = createGlbLazyAssetLoader<FakeGlbAsset>({
        presetId: 'balanced', // maxCachedModels: 20, maxCacheMemoryKb: 8000
        loaderFn: async (path) => {
          const created = makeFakeAsset(path);
          assets.set(path, created);
          return { asset: created, fileSizeKb: 500, triangles: 1000, drawCalls: 2 };
        },
      });

      // 16 * 500 KB = 8000 KB (exactly at memory ceiling, under 20 model count ceiling)
      for (let i = 0; i < 16; i += 1) {
        const res = await loader.requestAsset(`/models/mem_${i}.glb`);
        expect(res.status).toBe('ready');
      }
      expect(loader.getStats().totalCachedKb).toBe(8000);
      expect(loader.getStats().evictedCount).toBe(0);

      // 17th 500 KB model would push to 8500 KB -> must evict mem_0
      await loader.requestAsset('/models/mem_16.glb');
      expect(assets.get('/models/mem_0.glb')?.dispose).toHaveBeenCalledTimes(1);
      expect(loader.getCached('/models/mem_0.glb')).toBeNull();
      expect(loader.getStats().totalCachedKb).toBe(8000);
      expect(loader.getStats().cachedCount).toBe(16);
      expect(loader.getStats().evictedCount).toBe(1);
    });

    it('rejects oversized .glb assets (> 500 KB or > 350 KB on ultra_cool), disposes them, and reports rejected_budget', async () => {
      const oversizedBalanced = makeFakeAsset('oversized_balanced');
      const oversizedUltraCool = makeFakeAsset('oversized_ultra_cool');
      const highPolyAsset = makeFakeAsset('high_poly');

      const loaderBalanced = createGlbLazyAssetLoader<FakeGlbAsset>({
        presetId: 'balanced',
        loaderFn: async (path) => {
          if (path.includes('heavy')) {
            return { asset: oversizedBalanced, fileSizeKb: 640, triangles: 1200, drawCalls: 2 };
          }
          return { asset: highPolyAsset, fileSizeKb: 300, triangles: 9000, drawCalls: 2 };
        },
      });

      const heavyRes = await loaderBalanced.requestAsset('/models/heavy_titan.glb');
      expect(heavyRes.status).toBe('rejected_budget');
      expect(heavyRes.asset).toBeNull();
      expect(heavyRes.reasonFa).toMatch(PERSIAN_CHAR_PATTERN);
      expect(heavyRes.budgetEvaluation?.reasonCode).toBe('FILE_TOO_LARGE');
      expect(oversizedBalanced.dispose).toHaveBeenCalledTimes(1);

      const polyRes = await loaderBalanced.requestAsset('/models/dense_titan.glb');
      expect(polyRes.status).toBe('rejected_budget');
      expect(polyRes.budgetEvaluation?.reasonCode).toBe('TOO_MANY_TRIANGLES');
      expect(highPolyAsset.dispose).toHaveBeenCalledTimes(1);

      const loaderUltraCool = createGlbLazyAssetLoader<FakeGlbAsset>({
        presetId: 'ultra_cool',
        loaderFn: async () => ({
          asset: oversizedUltraCool,
          fileSizeKb: 420,
          triangles: 1000,
          drawCalls: 1,
        }),
      });

      const ultraRes = await loaderUltraCool.requestAsset('/models/medium_castle.glb');
      expect(ultraRes.status).toBe('rejected_budget');
      expect(ultraRes.budgetEvaluation?.reasonCode).toBe('FILE_TOO_LARGE');
      expect(oversizedUltraCool.dispose).toHaveBeenCalledTimes(1);
      expect(loaderUltraCool.getStats()).toMatchObject({
        cachedCount: 0,
        fallbackCount: 1,
      });
    });

    it('resolves missing, offline, throwing, or invalid-path requests safely to fallback_procedural', async () => {
      const loader = createGlbLazyAssetLoader<FakeGlbAsset>({
        presetId: 'balanced',
        loaderFn: async (path) => {
          if (path.includes('offline')) {
            throw new Error('ERR_INTERNET_DISCONNECTED');
          }
          if (path.includes('nan')) {
            return { asset: makeFakeAsset('nan'), fileSizeKb: Number.NaN };
          }
          return { asset: null as unknown as FakeGlbAsset, fileSizeKb: 100 };
        },
      });

      const offlineRes = await loader.requestAsset('/models/offline_island.glb');
      expect(offlineRes.status).toBe('fallback_procedural');
      expect(offlineRes.asset).toBeNull();
      expect(offlineRes.reasonFa).toMatch(PERSIAN_CHAR_PATTERN);

      const badPathRes = await loader.requestAsset('../escape.glb');
      expect(badPathRes.status).toBe('fallback_procedural');
      expect(badPathRes.path).toBeNull();

      const nanSizeRes = await loader.requestAsset('/models/nan_model.glb');
      expect(nanSizeRes.status).toBe('rejected_budget');
      expect(nanSizeRes.asset).toBeNull();

      const emptyAssetRes = await loader.requestAsset('/models/empty_payload.glb');
      expect(emptyAssetRes.status).toBe('fallback_procedural');
      expect(emptyAssetRes.asset).toBeNull();

      expect(loader.getStats().fallbackCount).toBe(4);
    });

    it('enforces priority queue ordering (critical > normal > prefetch) and skips prefetch on ultra_cool', async () => {
      const loadOrder: string[] = [];
      const gates = new Map<string, ReturnType<typeof createDeferred<{ asset: FakeGlbAsset; fileSizeKb: number }>>>();

      const loader = createGlbLazyAssetLoader<FakeGlbAsset>({
        presetId: 'ultra_cool', // maxConcurrentLoads: 1, allowBackgroundPrefetch: false
        loaderFn: (path) => {
          loadOrder.push(path);
          const gate = createDeferred<{ asset: FakeGlbAsset; fileSizeKb: number }>();
          gates.set(path, gate);
          return gate.promise;
        },
      });

      // Prefetch is skipped cleanly on ultra_cool without invoking loaderFn
      const skippedPrefetch = await loader.requestAsset('/models/prefetch_ignored.glb', {
        priority: 'prefetch',
      });
      expect(skippedPrefetch.status).toBe('idle');
      expect(skippedPrefetch.asset).toBeNull();
      expect(loadOrder).toHaveLength(0);

      // Switch to balanced (maxConcurrentLoads: 2, allowBackgroundPrefetch: true)
      loader.setThermalPreset('balanced');
      const pSlot1 = loader.requestAsset('/models/slot1.glb', { priority: 'normal' });
      const pSlot2 = loader.requestAsset('/models/slot2.glb', { priority: 'normal' });
      // Now activeLoads === 2; subsequent items stay queued
      const pPrefetch = loader.requestAsset('/models/q_prefetch.glb', { priority: 'prefetch' });
      const pNormal = loader.requestAsset('/models/q_normal.glb', { priority: 'normal' });
      const pCritical = loader.requestAsset('/models/q_critical.glb', { priority: 'critical' });

      expect(loader.getStats()).toMatchObject({
        activeLoads: 2,
        queuedCount: 3,
      });

      // Resolve slot1 -> q_critical must run next before q_normal and q_prefetch
      gates.get('/models/slot1.glb')?.resolve({ asset: makeFakeAsset('s1'), fileSizeKb: 100 });
      await pSlot1;
      expect(loadOrder[2]).toBe('/models/q_critical.glb');

      // Resolve slot2 -> q_normal must run next before q_prefetch
      gates.get('/models/slot2.glb')?.resolve({ asset: makeFakeAsset('s2'), fileSizeKb: 100 });
      await pSlot2;
      expect(loadOrder[3]).toBe('/models/q_normal.glb');

      gates.get('/models/q_critical.glb')?.resolve({ asset: makeFakeAsset('c'), fileSizeKb: 100 });
      gates.get('/models/q_normal.glb')?.resolve({ asset: makeFakeAsset('n'), fileSizeKb: 100 });
      await Promise.all([pCritical, pNormal]);
      expect(loadOrder[4]).toBe('/models/q_prefetch.glb');

      gates.get('/models/q_prefetch.glb')?.resolve({ asset: makeFakeAsset('p'), fileSizeKb: 100 });
      await pPrefetch;
    });

    it('trims cache immediately on setThermalPreset downgrade and disposes all entries on disposeAll()', async () => {
      const assets: FakeGlbAsset[] = [];
      const loader = createGlbLazyAssetLoader<FakeGlbAsset>({
        presetId: 'high_quality',
        loaderFn: async (path) => {
          const asset = makeFakeAsset(path);
          if (assets.length === 1) {
            // Verify disposeAll tolerates faulty dispose() implementations
            asset.dispose.mockImplementation(() => {
              throw new Error('WebGL context lost');
            });
          }
          assets.push(asset);
          return { asset, fileSizeKb: 400, triangles: 800, drawCalls: 1 };
        },
      });

      // Load 12 models (4800 KB) — fits high_quality (32 models / 14000 KB)
      for (let i = 0; i < 12; i += 1) {
        await loader.requestAsset(`/models/trim_${i}.glb`);
      }
      expect(loader.getStats().cachedCount).toBe(12);

      // Downgrade to ultra_cool (maxCachedModels: 10, maxCacheMemoryKb: 3500 -> 8*400=3200 KB fits!)
      const newPolicy = loader.setThermalPreset('ultra_cool');
      expect(newPolicy.maxCacheMemoryKb).toBe(3500);
      expect(loader.getStats().cachedCount).toBe(8);
      expect(loader.getStats().totalCachedKb).toBe(3200);
      expect(loader.getStats().evictedCount).toBe(4);

      const disposedRemaining = loader.disposeAll();
      expect(disposedRemaining).toBe(8);
      expect(loader.getStats().cachedCount).toBe(0);
      expect(loader.getStats().totalCachedKb).toBe(0);

      for (const a of assets) {
        expect(a.dispose).toHaveBeenCalledTimes(1);
      }
      // Second disposeAll is a safe no-op
      expect(loader.disposeAll()).toBe(0);
      // Guard invalid preset fallback
      const fallbackPolicy = loader.setThermalPreset('invalid_preset' as ThermalPresetId);
      expect(fallbackPolicy).toEqual(resolveGlbLoaderThermalPolicy('balanced'));
    });
  });
});
