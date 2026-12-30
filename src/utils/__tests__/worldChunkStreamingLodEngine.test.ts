import { describe, expect, it, vi } from 'vitest';
import {
  buildWorldChunkKey,
  classifyChunkLodByDistance,
  createWorldChunkStreamingController,
  resolveWorldChunkThermalPolicy,
  worldPosToChunkCoord,
  type WorldChunkThermalPolicy,
} from '../worldChunkStreamingLodEngine';
import type { ThermalPresetId } from '../thermalPerformanceEngine';

describe('worldChunkStreamingLodEngine (Phase 29 — 10x World & Late-Game City Chunk/LOD Streaming)', () => {
  describe('resolveWorldChunkThermalPolicy', () => {
    it('scales strictly from ultra_cool < balanced < high_quality across radii, capacity, and per-frame budgets', () => {
      const ultra = resolveWorldChunkThermalPolicy('ultra_cool');
      const balanced = resolveWorldChunkThermalPolicy('balanced');
      const high = resolveWorldChunkThermalPolicy('high_quality');

      expect(ultra).toEqual({
        chunkSize: 32,
        highRadiusChunks: 1,
        mediumRadiusChunks: 2,
        lowRadiusChunks: 3,
        maxLoadedChunks: 25,
        maxActivationsPerFrame: 2,
        maxUnloadsPerFrame: 4,
      });

      expect(balanced).toEqual({
        chunkSize: 32,
        highRadiusChunks: 2,
        mediumRadiusChunks: 3,
        lowRadiusChunks: 5,
        maxLoadedChunks: 64,
        maxActivationsPerFrame: 4,
        maxUnloadsPerFrame: 6,
      });

      expect(high).toEqual({
        chunkSize: 32,
        highRadiusChunks: 3,
        mediumRadiusChunks: 5,
        lowRadiusChunks: 7,
        maxLoadedChunks: 121,
        maxActivationsPerFrame: 6,
        maxUnloadsPerFrame: 8,
      });

      expect(ultra.highRadiusChunks).toBeLessThan(balanced.highRadiusChunks);
      expect(balanced.highRadiusChunks).toBeLessThan(high.highRadiusChunks);

      expect(ultra.mediumRadiusChunks).toBeLessThan(balanced.mediumRadiusChunks);
      expect(balanced.mediumRadiusChunks).toBeLessThan(high.mediumRadiusChunks);

      expect(ultra.lowRadiusChunks).toBeLessThan(balanced.lowRadiusChunks);
      expect(balanced.lowRadiusChunks).toBeLessThan(high.lowRadiusChunks);

      expect(ultra.maxLoadedChunks).toBeLessThan(balanced.maxLoadedChunks);
      expect(balanced.maxLoadedChunks).toBeLessThan(high.maxLoadedChunks);

      expect(ultra.maxActivationsPerFrame).toBeLessThan(balanced.maxActivationsPerFrame);
      expect(balanced.maxActivationsPerFrame).toBeLessThan(high.maxActivationsPerFrame);

      expect(ultra.maxUnloadsPerFrame).toBeLessThan(balanced.maxUnloadsPerFrame);
      expect(balanced.maxUnloadsPerFrame).toBeLessThan(high.maxUnloadsPerFrame);
    });

    it('falls back safely to balanced when presetId is omitted or invalid', () => {
      const balanced = resolveWorldChunkThermalPolicy('balanced');
      expect(resolveWorldChunkThermalPolicy()).toEqual(balanced);
      expect(resolveWorldChunkThermalPolicy('unknown_preset' as ThermalPresetId)).toEqual(balanced);
    });
  });

  describe('buildWorldChunkKey & worldPosToChunkCoord', () => {
    it('normalizes positive, negative, -0, and non-finite coordinates cleanly', () => {
      expect(buildWorldChunkKey(0, 0)).toBe('0:0');
      expect(buildWorldChunkKey(-0, -0)).toBe('0:0');
      expect(buildWorldChunkKey(-4, 7)).toBe('-4:7');
      expect(buildWorldChunkKey(3.9, -2.8)).toBe('3:-2');
      expect(buildWorldChunkKey(Number.NaN, Number.POSITIVE_INFINITY)).toBe('0:0');
    });

    it('maps world positions and chunk boundaries accurately including negative quadrants', () => {
      expect(worldPosToChunkCoord(0, 0, 32)).toEqual({ cx: 0, cz: 0 });
      expect(worldPosToChunkCoord(31.99, 31.99, 32)).toEqual({ cx: 0, cz: 0 });
      expect(worldPosToChunkCoord(32, 32, 32)).toEqual({ cx: 1, cz: 1 });
      expect(worldPosToChunkCoord(-0.01, -0.01, 32)).toEqual({ cx: -1, cz: -1 });
      expect(worldPosToChunkCoord(-32, -32, 32)).toEqual({ cx: -1, cz: -1 });
      expect(worldPosToChunkCoord(-32.01, -64.5, 32)).toEqual({ cx: -2, cz: -3 });
    });

    it('guards NaN, Infinity, and invalid chunkSize safely', () => {
      expect(worldPosToChunkCoord(Number.NaN, Number.POSITIVE_INFINITY, 32)).toEqual({
        cx: 0,
        cz: 0,
      });
      expect(worldPosToChunkCoord(64, -33, 0)).toEqual({ cx: 2, cz: -2 });
      expect(worldPosToChunkCoord(64, -33, -16)).toEqual({ cx: 2, cz: -2 });
      expect(worldPosToChunkCoord(64, -33, Number.NaN)).toEqual({ cx: 2, cz: -2 });
    });
  });

  describe('classifyChunkLodByDistance', () => {
    const balanced = resolveWorldChunkThermalPolicy('balanced'); // high: 2, med: 3, low: 5

    it('classifies Chebyshev distance rings accurately at exact boundaries and diagonals', () => {
      expect(classifyChunkLodByDistance(0, 0, balanced)).toBe('high');
      expect(classifyChunkLodByDistance(-2, 1, balanced)).toBe('high');
      expect(classifyChunkLodByDistance(2, -2, balanced)).toBe('high');
      expect(classifyChunkLodByDistance(3, 0, balanced)).toBe('medium');
      expect(classifyChunkLodByDistance(-3, 3, balanced)).toBe('medium');
      expect(classifyChunkLodByDistance(4, -2, balanced)).toBe('low');
      expect(classifyChunkLodByDistance(-5, 5, balanced)).toBe('low');
      expect(classifyChunkLodByDistance(6, 0, balanced)).toBe('unloaded');
      expect(classifyChunkLodByDistance(0, -6, balanced)).toBe('unloaded');
    });

    it('returns unloaded for NaN/Infinity offsets and handles corrupted policy radii safely', () => {
      expect(classifyChunkLodByDistance(Number.NaN, 0, balanced)).toBe('unloaded');
      expect(classifyChunkLodByDistance(0, Number.POSITIVE_INFINITY, balanced)).toBe('unloaded');
      expect(classifyChunkLodByDistance(Number.NEGATIVE_INFINITY, 1, balanced)).toBe('unloaded');

      const badPolicy = {
        ...balanced,
        highRadiusChunks: Number.NaN,
        mediumRadiusChunks: -2,
        lowRadiusChunks: Number.POSITIVE_INFINITY,
      } as WorldChunkThermalPolicy;

      expect(classifyChunkLodByDistance(2, 1, badPolicy)).toBe('high');
      expect(classifyChunkLodByDistance(3, 0, badPolicy)).toBe('medium');
      expect(classifyChunkLodByDistance(5, 0, badPolicy)).toBe('low');
      expect(classifyChunkLodByDistance(6, 0, badPolicy)).toBe('unloaded');
    });
  });

  describe('createWorldChunkStreamingController', () => {
    it('activates closest chunks first and enforces maxActivationsPerFrame & maxLoadedChunks', () => {
      const controller = createWorldChunkStreamingController({
        presetId: 'ultra_cool',
        worldRadiusChunks: 12,
      });

      expect(controller.getStats()).toEqual({
        loadedCount: 0,
        highCount: 0,
        mediumCount: 0,
        lowCount: 0,
        totalActivations: 0,
        totalUnloads: 0,
        pendingActivationCount: 0,
        focusChunkKey: '0:0',
      });

      // Tick 1: maxActivationsPerFrame = 2 in ultra_cool; focus chunk 0:0 activates first
      const tick1 = controller.updateFocus(0, 0);
      expect(tick1.activatedKeys).toHaveLength(2);
      expect(tick1.activatedKeys[0]).toBe('0:0');
      expect(tick1.unloadedKeys).toEqual([]);
      expect(tick1.stats.loadedCount).toBe(2);
      expect(tick1.stats.pendingActivationCount).toBe(23);
      expect(tick1.stats.focusChunkKey).toBe('0:0');
      expect(controller.getChunkLod(0, 0)).toBe('high');

      // Run 12 more ticks to saturate maxLoadedChunks = 25 smoothly
      let latest = tick1;
      for (let i = 0; i < 12; i += 1) {
        latest = controller.updateFocus(0, 0);
        expect(latest.activatedKeys.length).toBeLessThanOrEqual(2);
        expect(latest.stats.loadedCount).toBeLessThanOrEqual(25);
      }

      expect(latest.stats.loadedCount).toBe(25);
      expect(latest.stats.highCount).toBe(9);
      expect(latest.stats.mediumCount).toBe(16);
      expect(latest.stats.lowCount).toBe(0);
      expect(latest.stats.pendingActivationCount).toBe(0);
      expect(latest.stats.totalActivations).toBe(25);

      // Steady-state tick causes zero new activations or unloads
      const steady = controller.updateFocus(0, 0);
      expect(steady.activatedKeys).toEqual([]);
      expect(steady.unloadedKeys).toEqual([]);
      expect(steady.lodChangedKeys).toEqual([]);
    });

    it('smoothly shifts loaded chunks, enforces maxUnloadsPerFrame, and fires onUnloadChunk when panning across a 10x world', () => {
      const controller = createWorldChunkStreamingController({
        presetId: 'ultra_cool',
        worldRadiusChunks: 12,
      });

      // Warm up all 25 chunks around (0, 0)
      for (let i = 0; i < 15; i += 1) {
        controller.updateFocus(0, 0);
      }
      expect(controller.getStats().loadedCount).toBe(25);

      // Pan far across the 10x map to chunk (10, 0) => world (320, 0)
      const unloadedCallbackKeys: string[] = [];
      const panTick1 = controller.updateFocus(320, 0, {
        onUnloadChunk: (key) => unloadedCallbackKeys.push(key),
      });

      // maxUnloadsPerFrame = 4, maxActivationsPerFrame = 2, maxLoadedChunks = 25
      expect(panTick1.unloadedKeys).toHaveLength(4);
      expect(unloadedCallbackKeys).toHaveLength(4);
      expect(panTick1.activatedKeys.length).toBeLessThanOrEqual(2);
      expect(panTick1.activatedKeys[0]).toBe('10:0');
      expect(panTick1.stats.focusChunkKey).toBe('10:0');
      expect(panTick1.stats.loadedCount).toBeLessThanOrEqual(25);

      // Continue ticks until steady state around (10, 0)
      let panResult = panTick1;
      for (let i = 0; i < 20; i += 1) {
        panResult = controller.updateFocus(320, 0, {
          onUnloadChunk: (key) => unloadedCallbackKeys.push(key),
        });
        expect(panResult.unloadedKeys.length).toBeLessThanOrEqual(4);
        expect(panResult.activatedKeys.length).toBeLessThanOrEqual(2);
        expect(panResult.stats.loadedCount).toBeLessThanOrEqual(25);
      }

      expect(panResult.stats.loadedCount).toBe(25);
      expect(panResult.stats.pendingActivationCount).toBe(0);
      expect(controller.getChunkLod(0, 0)).toBe('unloaded');
      expect(controller.getChunkLod(10, 0)).toBe('high');
      expect(unloadedCallbackKeys).toContain('0:0');
    });

    it('updates LOD tiers dynamically during small camera moves and clamps focus inside worldRadiusChunks', () => {
      const controller = createWorldChunkStreamingController({
        presetId: 'balanced',
        worldRadiusChunks: 12,
      });

      // Fill around (0, 0)
      for (let i = 0; i < 20; i += 1) {
        controller.updateFocus(0, 0);
      }
      expect(controller.getChunkLod(0, 0)).toBe('high');
      expect(controller.getChunkLod(3, 0)).toBe('medium');

      // Move 2 chunks right to (2, 0) => (0,0) remains high (dist 2), (-1,0) downgrades to medium (dist 3), (3,0) upgrades to high (dist 1)
      const moveDelta = controller.updateFocus(64, 0);
      expect(moveDelta.lodChangedKeys).toContain('-1:0');
      expect(moveDelta.lodChangedKeys).toContain('3:0');
      expect(controller.getChunkLod(-1, 0)).toBe('medium');
      expect(controller.getChunkLod(3, 0)).toBe('high');

      // Out-of-bounds pan clamps cleanly to [-12, 12]
      const clampedDelta = controller.updateFocus(99999, -99999);
      expect(clampedDelta.stats.focusChunkKey).toBe('12:-12');

      const loaded = controller.getLoadedChunks();
      for (const entry of loaded) {
        expect(entry.cx).toBeGreaterThanOrEqual(-12);
        expect(entry.cx).toBeLessThanOrEqual(12);
        expect(entry.cz).toBeGreaterThanOrEqual(-12);
        expect(entry.cz).toBeLessThanOrEqual(12);
      }
    });

    it('shrinks loaded chunk budget smoothly when switching from high_quality to ultra_cool', () => {
      const controller = createWorldChunkStreamingController({
        presetId: 'high_quality',
        worldRadiusChunks: 12,
      });

      // Fill high_quality budget (121 chunks, 6 activations/tick)
      for (let i = 0; i < 25; i += 1) {
        controller.updateFocus(0, 0);
      }
      expect(controller.getStats().loadedCount).toBe(121);

      // Switch to ultra_cool (maxLoadedChunks = 25, maxUnloadsPerFrame = 4)
      controller.setThermalPreset('ultra_cool');
      const unloadedKeys: string[] = [];
      const firstShrinkTick = controller.updateFocus(0, 0, {
        onUnloadChunk: (k) => unloadedKeys.push(k),
      });

      expect(firstShrinkTick.unloadedKeys).toHaveLength(4);
      expect(firstShrinkTick.activatedKeys).toEqual([]);
      expect(firstShrinkTick.stats.loadedCount).toBe(117);

      // Run enough ticks to drain all excess chunks down to 25
      let current = firstShrinkTick;
      for (let i = 0; i < 30; i += 1) {
        current = controller.updateFocus(0, 0, {
          onUnloadChunk: (k) => unloadedKeys.push(k),
        });
        expect(current.unloadedKeys.length).toBeLessThanOrEqual(4);
      }

      expect(current.stats.loadedCount).toBe(25);
      expect(current.stats.highCount).toBe(9);
      expect(current.stats.mediumCount).toBe(16);
      expect(current.stats.lowCount).toBe(0);
      expect(unloadedKeys).toHaveLength(121 - 25);
    });

    it('handles NaN/Infinity focus inputs safely and disposes all loaded chunks cleanly on disposeAll()', () => {
      const controller = createWorldChunkStreamingController({
        presetId: 'balanced',
        worldRadiusChunks: 12,
      });

      const nanDelta = controller.updateFocus(Number.NaN, Number.POSITIVE_INFINITY);
      expect(nanDelta.stats.focusChunkKey).toBe('0:0');
      expect(nanDelta.stats.loadedCount).toBe(4);
      expect(Number.isFinite(nanDelta.stats.loadedCount)).toBe(true);

      for (let i = 0; i < 5; i += 1) {
        controller.updateFocus(0, 0);
      }

      const disposedKeys: string[] = [];
      const countBeforeDispose = controller.getStats().loadedCount;
      expect(countBeforeDispose).toBeGreaterThan(0);

      const disposedCount = controller.disposeAll((key) => disposedKeys.push(key));
      expect(disposedCount).toBe(countBeforeDispose);
      expect(disposedKeys).toHaveLength(countBeforeDispose);
      expect(controller.getStats().loadedCount).toBe(0);
      expect(controller.getStats().pendingActivationCount).toBe(0);
      expect(controller.getLoadedChunks()).toEqual([]);
      expect(controller.getChunkLod(0, 0)).toBe('unloaded');

      // Second disposeAll is a safe no-op
      expect(controller.disposeAll((key) => disposedKeys.push(key))).toBe(0);
      expect(disposedKeys).toHaveLength(countBeforeDispose);
    });
  });
});
