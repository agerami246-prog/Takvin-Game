import { describe, expect, it } from 'vitest';
import {
  classifyAdaptiveQualityTier,
  classifyLodDistanceBand,
  computeDao3DLodDirective,
  updateSmoothedFrameDelta,
} from '../daoLodPerformanceEngine';

describe('daoLodPerformanceEngine (Phase 50 - Mobile-Safe 3D LOD & Frame-Rate Stability)', () => {
  it('1. classifies camera distance to planet radius ratios into near, medium, and far bands', () => {
    expect(classifyLodDistanceBand(300, 100)).toBe('near'); // ratio 3.0 <= 3.6
    expect(classifyLodDistanceBand(360, 100)).toBe('near'); // exact boundary 3.6
    expect(classifyLodDistanceBand(520, 100)).toBe('medium'); // ratio 5.2 <= 6.8
    expect(classifyLodDistanceBand(680, 100)).toBe('medium'); // exact boundary 6.8
    expect(classifyLodDistanceBand(850, 100)).toBe('far'); // ratio 8.5 > 6.8
  });

  it('2. classifies adaptive quality tiers across desktop and mobile viewports', () => {
    // Desktop thresholds
    expect(classifyAdaptiveQualityTier(1 / 60, false)).toBe('high');
    expect(classifyAdaptiveQualityTier(0.028, false)).toBe('balanced');
    expect(classifyAdaptiveQualityTier(0.045, false)).toBe('mobile_saver');

    // Mobile viewport starts at balanced and shifts to mobile_saver earlier (>= 0.032s)
    expect(classifyAdaptiveQualityTier(1 / 60, true)).toBe('balanced');
    expect(classifyAdaptiveQualityTier(0.033, true)).toBe('mobile_saver');
  });

  it('3. clamps tab-switch frame delta spikes (5.0s -> 0.1s) in updateSmoothedFrameDelta', () => {
    const initial = 0.016;
    const afterSpike = updateSmoothedFrameDelta(initial, 5.0, 0.15);
    const expectedFromClampedMax = initial + (0.1 - initial) * 0.15;

    expect(afterSpike).toBeCloseTo(expectedFromClampedMax, 6);
    expect(afterSpike).toBeLessThan(0.03);
  });

  it('4. grants 100% full detail and stride 1 in near distance with high quality tier', () => {
    const directive = computeDao3DLodDirective({
      cameraDistance: 1200,
      planetRadius: 420, // ratio ~2.85 -> near
      smoothedDeltaSeconds: 1 / 60,
      maxPilgrimInstances: 40,
      maxSwarmInstances: 32,
      isMobileViewport: false,
    });

    expect(directive.distanceBand).toBe('near');
    expect(directive.qualityTier).toBe('high');
    expect(directive.showManifestations).toBe(true);
    expect(directive.showAvatarAndDomain).toBe(true);
    expect(directive.showEcosystemAndPilgrims).toBe(true);
    expect(directive.showFusionArcs).toBe(true);
    expect(directive.activePilgrimCount).toBe(40);
    expect(directive.activeSwarmCount).toBe(32);
    expect(directive.animationStride).toBe(1);
    expect(directive.estimatedDrawCallBudget).toBeLessThanOrEqual(12);
  });

  it('5. progressively reduces InstancedMesh counts to 65% in medium distance or balanced tier', () => {
    const mediumHigh = computeDao3DLodDirective({
      cameraDistance: 2100,
      planetRadius: 420, // ratio 5.0 -> medium
      smoothedDeltaSeconds: 1 / 60,
      maxPilgrimInstances: 40,
      maxSwarmInstances: 30,
      isMobileViewport: false,
    });

    expect(mediumHigh.distanceBand).toBe('medium');
    expect(mediumHigh.qualityTier).toBe('high');
    expect(mediumHigh.activePilgrimCount).toBe(Math.round(40 * 0.65));
    expect(mediumHigh.activeSwarmCount).toBe(Math.round(30 * 0.65));

    const nearBalanced = computeDao3DLodDirective({
      cameraDistance: 1000,
      planetRadius: 420,
      smoothedDeltaSeconds: 0.026,
      maxPilgrimInstances: 40,
      maxSwarmInstances: 30,
      isMobileViewport: true,
    });

    expect(nearBalanced.distanceBand).toBe('near');
    expect(nearBalanced.qualityTier).toBe('balanced');
    expect(nearBalanced.activePilgrimCount).toBe(Math.round(40 * 0.65));
    expect(nearBalanced.activeSwarmCount).toBe(Math.round(30 * 0.65));
  });

  it('6. culls surface pilgrims and ecosystem swarms to 0 instances in far deep-space view', () => {
    const farDirective = computeDao3DLodDirective({
      cameraDistance: 3400,
      planetRadius: 420, // ratio ~8.1 -> far
      smoothedDeltaSeconds: 1 / 60,
      maxPilgrimInstances: 48,
      maxSwarmInstances: 36,
      isMobileViewport: false,
    });

    expect(farDirective.distanceBand).toBe('far');
    expect(farDirective.showEcosystemAndPilgrims).toBe(false);
    expect(farDirective.activePilgrimCount).toBe(0);
    expect(farDirective.activeSwarmCount).toBe(0);
    expect(farDirective.showAvatarAndDomain).toBe(true);
    expect(farDirective.showFusionArcs).toBe(true);
  });

  it('7. applies stride 2, 35% instance budget, and extreme-far culling in mobile_saver tier', () => {
    const nearSaver = computeDao3DLodDirective({
      cameraDistance: 1100,
      planetRadius: 420,
      smoothedDeltaSeconds: 0.045,
      maxPilgrimInstances: 40,
      maxSwarmInstances: 20,
      isMobileViewport: true,
    });

    expect(nearSaver.qualityTier).toBe('mobile_saver');
    expect(nearSaver.animationStride).toBe(2);
    expect(nearSaver.activePilgrimCount).toBe(Math.round(40 * 0.35));
    expect(nearSaver.activeSwarmCount).toBe(Math.round(20 * 0.35));

    const farSaver = computeDao3DLodDirective({
      cameraDistance: 3600,
      planetRadius: 420,
      smoothedDeltaSeconds: 0.048,
      maxPilgrimInstances: 40,
      maxSwarmInstances: 20,
      isMobileViewport: true,
    });

    expect(farSaver.distanceBand).toBe('far');
    expect(farSaver.qualityTier).toBe('mobile_saver');
    expect(farSaver.showAvatarAndDomain).toBe(false);
    expect(farSaver.showFusionArcs).toBe(false);
    expect(farSaver.showEcosystemAndPilgrims).toBe(false);
    expect(farSaver.estimatedDrawCallBudget).toBeLessThanOrEqual(12);
  });

  it('8. keeps showManifestations true across all distance bands and quality tiers', () => {
    const combos = [
      { cameraDistance: 900, smoothedDeltaSeconds: 0.016, isMobileViewport: false },
      { cameraDistance: 2200, smoothedDeltaSeconds: 0.028, isMobileViewport: true },
      { cameraDistance: 4000, smoothedDeltaSeconds: 0.055, isMobileViewport: true },
    ];

    for (const combo of combos) {
      const directive = computeDao3DLodDirective({
        cameraDistance: combo.cameraDistance,
        planetRadius: 420,
        smoothedDeltaSeconds: combo.smoothedDeltaSeconds,
        maxPilgrimInstances: 32,
        maxSwarmInstances: 24,
        isMobileViewport: combo.isMobileViewport,
      });
      expect(directive.showManifestations).toBe(true);
      expect(directive.estimatedDrawCallBudget).toBeLessThanOrEqual(12);
    }
  });

  it('9. produces identical deterministic output for identical inputs and supports in-place out reuse', () => {
    const input = {
      cameraDistance: 1850,
      planetRadius: 420,
      smoothedDeltaSeconds: 0.021,
      maxPilgrimInstances: 36,
      maxSwarmInstances: 28,
      isMobileViewport: false,
    };

    const first = computeDao3DLodDirective(input);
    const second = computeDao3DLodDirective(input);
    expect(first).toEqual(second);

    const scratch = computeDao3DLodDirective(input);
    const mutated = computeDao3DLodDirective(
      { ...input, cameraDistance: 3500 },
      scratch,
    );
    expect(mutated).toBe(scratch);
    expect(mutated.distanceBand).toBe('far');
    expect(mutated.activePilgrimCount).toBe(0);
  });

  it('10. guards safely against NaN, Infinity, negative, and zero inputs without throwing', () => {
    expect(classifyLodDistanceBand(Number.NaN, -50)).toBe('medium'); // fallback 4 / 1 = 4 -> medium
    expect(classifyLodDistanceBand(Number.POSITIVE_INFINITY, 0)).toBe('medium');
    expect(classifyAdaptiveQualityTier(Number.NaN, false)).toBe('high');
    expect(classifyAdaptiveQualityTier(-1, false)).toBe('high');
    expect(updateSmoothedFrameDelta(Number.NaN, Number.NEGATIVE_INFINITY, Number.NaN)).toBeCloseTo(
      1 / 60,
      5,
    );

    const safeDirective = computeDao3DLodDirective({
      cameraDistance: Number.NaN,
      planetRadius: 0,
      smoothedDeltaSeconds: Number.NEGATIVE_INFINITY,
      maxPilgrimInstances: -20,
      maxSwarmInstances: Number.NaN,
    });

    expect(safeDirective.distanceBand).toBe('medium');
    expect(safeDirective.qualityTier).toBe('high');
    expect(safeDirective.activePilgrimCount).toBe(0);
    expect(safeDirective.activeSwarmCount).toBe(0);
    expect(safeDirective.showManifestations).toBe(true);
    expect(safeDirective.estimatedDrawCallBudget).toBeLessThanOrEqual(12);
  });
});
