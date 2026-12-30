import { describe, expect, it } from 'vitest';
import {
  classifyCrowdEntityLod,
  createCrowdMatrixWriteBuffer,
  planCrowdInstancedBatches,
  resolveCrowdThermalBatchPolicy,
  writeInstanceTransformMatrixInPlace,
  type CrowdInstanceInput,
  type CrowdThermalBatchPolicy,
} from '../crowdInstancedLodEngine';
import type { ThermalPresetId } from '../thermalPerformanceEngine';

describe('crowdInstancedLodEngine (Phase 24 — InstancedMesh Crowd Batching & Distance LOD)', () => {
  describe('resolveCrowdThermalBatchPolicy', () => {
    it('scales strictly from ultra_cool < balanced < high_quality across all budgets and LOD distances', () => {
      const ultra = resolveCrowdThermalBatchPolicy('ultra_cool');
      const balanced = resolveCrowdThermalBatchPolicy('balanced');
      const high = resolveCrowdThermalBatchPolicy('high_quality');

      expect(ultra).toEqual({
        maxTotalInstances: 60,
        maxCitizens: 24,
        maxWildlife: 14,
        maxSoldiers: 22,
        nearDistance: 14,
        midDistance: 30,
        cullDistance: 48,
        maxDrawCallsTarget: 12,
      });
      expect(balanced).toEqual({
        maxTotalInstances: 120,
        maxCitizens: 48,
        maxWildlife: 28,
        maxSoldiers: 44,
        nearDistance: 22,
        midDistance: 45,
        cullDistance: 72,
        maxDrawCallsTarget: 20,
      });
      expect(high).toEqual({
        maxTotalInstances: 220,
        maxCitizens: 88,
        maxWildlife: 48,
        maxSoldiers: 84,
        nearDistance: 32,
        midDistance: 64,
        cullDistance: 105,
        maxDrawCallsTarget: 30,
      });

      expect(ultra.maxTotalInstances).toBeLessThan(balanced.maxTotalInstances);
      expect(balanced.maxTotalInstances).toBeLessThan(high.maxTotalInstances);

      expect(ultra.maxCitizens).toBeLessThan(balanced.maxCitizens);
      expect(balanced.maxCitizens).toBeLessThan(high.maxCitizens);

      expect(ultra.maxWildlife).toBeLessThan(balanced.maxWildlife);
      expect(balanced.maxWildlife).toBeLessThan(high.maxWildlife);

      expect(ultra.maxSoldiers).toBeLessThan(balanced.maxSoldiers);
      expect(balanced.maxSoldiers).toBeLessThan(high.maxSoldiers);

      expect(ultra.nearDistance).toBeLessThan(balanced.nearDistance);
      expect(balanced.nearDistance).toBeLessThan(high.nearDistance);

      expect(ultra.midDistance).toBeLessThan(balanced.midDistance);
      expect(balanced.midDistance).toBeLessThan(high.midDistance);

      expect(ultra.cullDistance).toBeLessThan(balanced.cullDistance);
      expect(balanced.cullDistance).toBeLessThan(high.cullDistance);

      expect(ultra.maxDrawCallsTarget).toBeLessThan(balanced.maxDrawCallsTarget);
      expect(balanced.maxDrawCallsTarget).toBeLessThan(high.maxDrawCallsTarget);
    });

    it('falls back safely to balanced when presetId is omitted or unknown', () => {
      const balanced = resolveCrowdThermalBatchPolicy('balanced');
      expect(resolveCrowdThermalBatchPolicy()).toEqual(balanced);
      expect(resolveCrowdThermalBatchPolicy('invalid_preset' as ThermalPresetId)).toEqual(balanced);
    });
  });

  describe('classifyCrowdEntityLod', () => {
    const policy = resolveCrowdThermalBatchPolicy('balanced'); // near: 22, mid: 45, cull: 72

    it('classifies near_full, mid_simple, far_billboard, and culled tiers accurately', () => {
      expect(classifyCrowdEntityLod(10, 10, 10, 10, policy)).toBe('near_full');
      expect(classifyCrowdEntityLod(32, 10, 10, 10, policy)).toBe('near_full'); // dist = 22
      expect(classifyCrowdEntityLod(33, 10, 10, 10, policy)).toBe('mid_simple'); // dist = 23
      expect(classifyCrowdEntityLod(55, 10, 10, 10, policy)).toBe('mid_simple'); // dist = 45
      expect(classifyCrowdEntityLod(56, 10, 10, 10, policy)).toBe('far_billboard'); // dist = 46
      expect(classifyCrowdEntityLod(82, 10, 10, 10, policy)).toBe('far_billboard'); // dist = 72
      expect(classifyCrowdEntityLod(83, 10, 10, 10, policy)).toBe('culled'); // dist = 73
    });

    it('returns culled for NaN and Infinity entity coordinates and degrades safely on invalid camera/policy inputs', () => {
      expect(classifyCrowdEntityLod(Number.NaN, 0, 0, 0, policy)).toBe('culled');
      expect(classifyCrowdEntityLod(0, Number.POSITIVE_INFINITY, 0, 0, policy)).toBe('culled');
      expect(classifyCrowdEntityLod(Number.NEGATIVE_INFINITY, Number.NaN, 0, 0, policy)).toBe('culled');

      // Non-finite camera coordinates degrade safely to (0, 0) rather than throwing
      expect(classifyCrowdEntityLod(5, 5, Number.NaN, Number.POSITIVE_INFINITY, policy)).toBe('near_full');
      expect(classifyCrowdEntityLod(500, 500, Number.NaN, 0, policy)).toBe('culled');

      // Corrupted policy thresholds fall back safely
      const badPolicy = {
        ...policy,
        nearDistance: Number.NaN,
        midDistance: -5,
        cullDistance: Number.POSITIVE_INFINITY,
      } as CrowdThermalBatchPolicy;
      expect(classifyCrowdEntityLod(10, 0, 0, 0, badPolicy)).toBe('near_full');
    });
  });

  describe('createCrowdMatrixWriteBuffer & writeInstanceTransformMatrixInPlace', () => {
    it('clamps capacity into [1, 1024] and pre-allocates capacity * 16 floats', () => {
      const tooSmall = createCrowdMatrixWriteBuffer(0);
      expect(tooSmall.capacity).toBe(1);
      expect(tooSmall.count).toBe(0);
      expect(tooSmall.matrices).toBeInstanceOf(Float32Array);
      expect(tooSmall.matrices.length).toBe(16);

      const negNan = createCrowdMatrixWriteBuffer(Number.NaN);
      expect(negNan.capacity).toBe(1);
      expect(negNan.matrices.length).toBe(16);

      const tooLarge = createCrowdMatrixWriteBuffer(5000);
      expect(tooLarge.capacity).toBe(1024);
      expect(tooLarge.matrices.length).toBe(1024 * 16);

      const exact = createCrowdMatrixWriteBuffer(32);
      expect(exact.capacity).toBe(32);
      expect(exact.matrices.length).toBe(32 * 16);
    });

    it('writes valid column-major TRS matrices in-place with translation, rotation, and scale', () => {
      const buffer = createCrowdMatrixWriteBuffer(4);
      const originalTypedArrayRef = buffer.matrices;

      // Slot 0: zero rotation, scale = 2, translation = (10, 20, 30)
      const ok0 = writeInstanceTransformMatrixInPlace(buffer, 0, 10, 20, 30, 0, 2);
      expect(ok0).toBe(true);
      expect(buffer.matrices).toBe(originalTypedArrayRef);
      expect(buffer.count).toBe(1);

      expect(buffer.matrices[0]).toBeCloseTo(2, 6);
      expect(buffer.matrices[1]).toBeCloseTo(0, 6);
      expect(buffer.matrices[2]).toBeCloseTo(0, 6);
      expect(buffer.matrices[3]).toBe(0);
      expect(buffer.matrices[4]).toBe(0);
      expect(buffer.matrices[5]).toBeCloseTo(2, 6);
      expect(buffer.matrices[6]).toBe(0);
      expect(buffer.matrices[7]).toBe(0);
      expect(buffer.matrices[8]).toBeCloseTo(0, 6);
      expect(buffer.matrices[9]).toBe(0);
      expect(buffer.matrices[10]).toBeCloseTo(2, 6);
      expect(buffer.matrices[11]).toBe(0);
      expect(buffer.matrices[12]).toBe(10);
      expect(buffer.matrices[13]).toBe(20);
      expect(buffer.matrices[14]).toBe(30);
      expect(buffer.matrices[15]).toBe(1);

      // Slot 1: rotationY = PI / 2, scale = 3, translation = (-4, 5.5, 8.25)
      const ok1 = writeInstanceTransformMatrixInPlace(buffer, 1, -4, 5.5, 8.25, Math.PI / 2, 3);
      expect(ok1).toBe(true);
      expect(buffer.count).toBe(2);

      const o = 16;
      expect(buffer.matrices[o]).toBeCloseTo(0, 5);
      expect(buffer.matrices[o + 1]).toBe(0);
      expect(buffer.matrices[o + 2]).toBeCloseTo(-3, 5);
      expect(buffer.matrices[o + 3]).toBe(0);
      expect(buffer.matrices[o + 4]).toBe(0);
      expect(buffer.matrices[o + 5]).toBeCloseTo(3, 5);
      expect(buffer.matrices[o + 6]).toBe(0);
      expect(buffer.matrices[o + 7]).toBe(0);
      expect(buffer.matrices[o + 8]).toBeCloseTo(3, 5);
      expect(buffer.matrices[o + 9]).toBe(0);
      expect(buffer.matrices[o + 10]).toBeCloseTo(0, 5);
      expect(buffer.matrices[o + 11]).toBe(0);
      expect(buffer.matrices[o + 12]).toBe(-4);
      expect(buffer.matrices[o + 13]).toBe(5.5);
      expect(buffer.matrices[o + 14]).toBe(8.25);
      expect(buffer.matrices[o + 15]).toBe(1);
    });

    it('rejects out-of-bounds slots and NaN/Infinity transforms safely without corrupting memory', () => {
      const buffer = createCrowdMatrixWriteBuffer(2);
      expect(writeInstanceTransformMatrixInPlace(buffer, 0, 1, 2, 3, 0, 1)).toBe(true);

      // Out-of-bounds / invalid slots
      expect(writeInstanceTransformMatrixInPlace(buffer, -1, 9, 9, 9, 0, 1)).toBe(false);
      expect(writeInstanceTransformMatrixInPlace(buffer, 2, 9, 9, 9, 0, 1)).toBe(false);
      expect(writeInstanceTransformMatrixInPlace(buffer, 1.5, 9, 9, 9, 0, 1)).toBe(false);
      expect(writeInstanceTransformMatrixInPlace(buffer, Number.NaN, 9, 9, 9, 0, 1)).toBe(false);

      // Non-finite transforms must not overwrite slot 0
      expect(writeInstanceTransformMatrixInPlace(buffer, 0, Number.NaN, 2, 3, 0, 1)).toBe(false);
      expect(writeInstanceTransformMatrixInPlace(buffer, 0, 1, Number.POSITIVE_INFINITY, 3, 0, 1)).toBe(false);
      expect(writeInstanceTransformMatrixInPlace(buffer, 0, 1, 2, 3, Number.NaN, 1)).toBe(false);
      expect(writeInstanceTransformMatrixInPlace(buffer, 0, 1, 2, 3, 0, Number.NEGATIVE_INFINITY)).toBe(false);

      // Slot 0 preserved intact
      expect(buffer.matrices[12]).toBe(1);
      expect(buffer.matrices[13]).toBe(2);
      expect(buffer.matrices[14]).toBe(3);
      expect(buffer.matrices[15]).toBe(1);

      // Negative finite scale clamps cleanly to 0 rather than inverting geometry
      expect(writeInstanceTransformMatrixInPlace(buffer, 1, 4, 5, 6, 0.5, -2)).toBe(true);
      expect(buffer.matrices[16 + 5]).toBe(0);
      expect(buffer.matrices[16 + 15]).toBe(1);
    });
  });

  describe('planCrowdInstancedBatches', () => {
    it('handles empty inputs safely and keeps accurate counts', () => {
      const emptyPlan = planCrowdInstancedBatches([], { x: 0, z: 0 }, 'ultra_cool');
      expect(emptyPlan.totalInputCount).toBe(0);
      expect(emptyPlan.totalRenderedCount).toBe(0);
      expect(emptyPlan.totalCulledCount).toBe(0);
      expect(emptyPlan.estimatedDrawCalls).toBe(0);
      expect(emptyPlan.batches).toEqual([]);
      expect(emptyPlan.budget).toEqual(resolveCrowdThermalBatchPolicy('ultra_cool'));
    });

    it('enforces per-category caps and prioritizes closer entities over distant ones', () => {
      // ultra_cool: maxCitizens = 24, nearDistance = 14, midDistance = 30, cullDistance = 48
      // Create 30 citizens: 12 near (dist 2..13), 12 mid (dist 18..29), 6 far (dist 34..39)
      // Reverse input order so farthest are listed first to prove distance-priority sorting works!
      const entities: CrowdInstanceInput[] = [];
      for (let i = 0; i < 6; i += 1) {
        entities.push({
          id: `far_${i}`,
          category: 'citizen',
          batchKey: 'far_group',
          x: 34 + i,
          y: 0,
          z: 0,
          rotationY: 0,
          scale: 1,
        });
      }
      for (let i = 0; i < 12; i += 1) {
        entities.push({
          id: `mid_${i}`,
          category: 'citizen',
          batchKey: 'mid_group',
          x: 18 + i,
          y: 0,
          z: 0,
          rotationY: 0,
          scale: 1,
        });
      }
      for (let i = 0; i < 12; i += 1) {
        entities.push({
          id: `near_${i}`,
          category: 'citizen',
          batchKey: 'near_group',
          x: 2 + i,
          y: 0,
          z: 0,
          rotationY: 0,
          scale: 1,
        });
      }

      const plan = planCrowdInstancedBatches(entities, { x: 0, z: 0 }, 'ultra_cool');

      expect(plan.totalInputCount).toBe(30);
      expect(plan.totalRenderedCount).toBe(24);
      expect(plan.totalCulledCount).toBe(6);

      const nearBatch = plan.batches.find((b) => b.batchKey === 'near_group');
      const midBatch = plan.batches.find((b) => b.batchKey === 'mid_group');
      const farBatch = plan.batches.find((b) => b.batchKey === 'far_group');

      expect(nearBatch).toEqual({
        batchKey: 'near_group',
        category: 'citizen',
        nearCount: 12,
        midCount: 0,
        farCount: 0,
        culledCount: 0,
        activeDrawCount: 12,
      });
      expect(midBatch).toEqual({
        batchKey: 'mid_group',
        category: 'citizen',
        nearCount: 0,
        midCount: 12,
        farCount: 0,
        culledCount: 0,
        activeDrawCount: 12,
      });
      // All 6 far_billboard citizens exceeded maxCitizens=24 so they were culled cleanly
      expect(farBatch).toEqual({
        batchKey: 'far_group',
        category: 'citizen',
        nearCount: 0,
        midCount: 0,
        farCount: 0,
        culledCount: 6,
        activeDrawCount: 0,
      });
      // far_group has 0 activeDrawCount so only 2 draw calls are needed
      expect(plan.estimatedDrawCalls).toBe(2);
    });

    it('batches shared (category, batchKey) entities to minimize estimatedDrawCalls across categories', () => {
      const entities: CrowdInstanceInput[] = [];
      for (let i = 0; i < 20; i += 1) {
        entities.push({
          id: `cit_${i}`,
          category: 'citizen',
          batchKey: 'human_tunic',
          x: 4 + (i % 5),
          y: 0,
          z: Math.floor(i / 5),
          rotationY: 0,
          scale: 1,
        });
      }
      for (let i = 0; i < 18; i += 1) {
        entities.push({
          id: `wild_${i}`,
          category: 'wildlife',
          batchKey: 'forest_deer',
          x: 6 + i,
          y: 0,
          z: 4,
          rotationY: 0,
          scale: 1,
        });
      }
      for (let i = 0; i < 25; i += 1) {
        entities.push({
          id: `sol_${i}`,
          category: 'soldier',
          batchKey: 'iron_guard',
          x: 5 + i,
          y: 0,
          z: -3,
          rotationY: 0,
          scale: 1,
        });
      }
      // Out-of-range & NaN entities should be culled without inflating draw calls
      entities.push({
        id: 'far_away_wildlife',
        category: 'wildlife',
        batchKey: 'distant_eagle',
        x: 999,
        y: 0,
        z: 999,
        rotationY: 0,
        scale: 1,
      });
      entities.push({
        id: 'nan_soldier',
        category: 'soldier',
        batchKey: 'corrupted_guard',
        x: Number.NaN,
        y: 0,
        z: 0,
        rotationY: 0,
        scale: 1,
      });

      const ultraPlan = planCrowdInstancedBatches(entities, { x: 0, z: 0 }, 'ultra_cool');
      // ultra_cool caps: 20/24 citizens, 14/14 wildlife, 22/22 soldiers => 56 rendered
      expect(ultraPlan.totalInputCount).toBe(65);
      expect(ultraPlan.totalRenderedCount).toBe(56);
      expect(ultraPlan.totalCulledCount).toBe(9);
      expect(ultraPlan.estimatedDrawCalls).toBe(3);

      const highPlan = planCrowdInstancedBatches(entities, { x: 0, z: 0 }, 'high_quality');
      // high_quality renders all 20 citizens + 18 wildlife + 25 soldiers = 63 rendered, 2 distance/NaN culled
      expect(highPlan.totalRenderedCount).toBe(63);
      expect(highPlan.totalCulledCount).toBe(2);
      expect(highPlan.estimatedDrawCalls).toBe(3);
    });

    it('is strictly deterministic across repeated identical invocations', () => {
      const sample: CrowdInstanceInput[] = [
        { id: 'a', category: 'citizen', batchKey: 'village', x: 5, y: 0, z: 5, rotationY: 0.4, scale: 1 },
        { id: 'b', category: 'wildlife', batchKey: 'herd', x: 28, y: 0, z: 12, rotationY: 1.2, scale: 1 },
        { id: 'c', category: 'soldier', batchKey: 'patrol', x: 55, y: 0, z: -20, rotationY: -0.5, scale: 1 },
      ];

      const p1 = planCrowdInstancedBatches(sample, { x: 0, z: 0 }, 'balanced');
      const p2 = planCrowdInstancedBatches(sample, { x: 0, z: 0 }, 'balanced');
      expect(p1).toEqual(p2);
    });
  });
});
