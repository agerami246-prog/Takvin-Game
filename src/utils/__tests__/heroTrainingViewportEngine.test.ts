import { describe, expect, it } from 'vitest';
import {
  HERO_TRAINING_VIEWPORT_ANIMATIONS,
  computeHeroTrainingPose,
  resolveHeroTrainingViewportSpec,
  type HeroTrainingViewportAnimation,
} from '../heroTrainingViewportEngine';

const HEX_COLOR_REGEX = /^#[0-9a-f]{6}$/i;

describe('heroTrainingViewportEngine — Phase 12A pure 3D training viewport spec & pose', () => {
  it('resolves all 100 canonical race IDs (race_1..race_100) cleanly with capped perf settings and valid hex/scales', () => {
    for (let i = 1; i <= 100; i += 1) {
      const raceId = `race_${i}`;
      const spec = resolveHeroTrainingViewportSpec(raceId);
      const specRepeat = resolveHeroTrainingViewportSpec(raceId);

      expect(spec).toEqual(specRepeat);
      expect(spec.raceId).toBe(raceId);

      // Strict performance caps
      expect(spec.maxFps).toBeLessThanOrEqual(30);
      expect(spec.maxFps).toBe(30);
      expect(spec.maxDpr).toBeLessThanOrEqual(1.25);
      expect(spec.maxDpr).toBe(1.25);
      expect(spec.powerPreference).toBe('low-power');

      // Valid hex strings
      const colors = [
        spec.pedestalHex,
        spec.auraHex,
        spec.rimLightHex,
        spec.primaryHex,
        spec.secondaryHex,
        spec.accentHex,
      ];
      for (const hex of colors) {
        expect(HEX_COLOR_REGEX.test(hex)).toBe(true);
      }

      // Finite body proportions
      expect(Number.isFinite(spec.heightScale)).toBe(true);
      expect(spec.heightScale).toBeGreaterThan(0.5);
      expect(spec.heightScale).toBeLessThan(2.0);
      expect(Number.isFinite(spec.shoulderScale)).toBe(true);
      expect(spec.shoulderScale).toBeGreaterThan(0.5);
      expect(spec.shoulderScale).toBeLessThan(2.0);

      // Boolean accessory flags
      expect(typeof spec.hasWings).toBe('boolean');
      expect(typeof spec.hasHorns).toBe('boolean');
      expect(typeof spec.hasCape).toBe('boolean');
      expect(typeof spec.hasArmor).toBe('boolean');
    }
  });

  it('handles unknown/empty race inputs deterministically without throwing', () => {
    const emptySpec = resolveHeroTrainingViewportSpec('');
    const unknownSpec = resolveHeroTrainingViewportSpec('nonexistent_race_xyz');

    expect(emptySpec.raceId).toBe('race_1');
    expect(unknownSpec.raceId).toBe('race_1');
    expect(emptySpec.maxFps).toBeLessThanOrEqual(30);
    expect(emptySpec.maxDpr).toBeLessThanOrEqual(1.25);
    expect(HEX_COLOR_REGEX.test(unknownSpec.pedestalHex)).toBe(true);
  });

  it('computeHeroTrainingPose returns finite values for all 5 animations and guards NaN, Infinity, and negative elapsedSec', () => {
    const sampleTimes = [0, 0.25, 0.8, 1.5, 4.2, 60];
    const unsafeTimes = [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      -0.01,
      -5,
      -1000,
    ];

    const poseKeys = [
      'bodyY',
      'torsoPitch',
      'torsoYaw',
      'rightArmPitch',
      'leftArmPitch',
      'auraScale',
      'auraOpacity',
    ] as const;

    for (const anim of HERO_TRAINING_VIEWPORT_ANIMATIONS) {
      for (const t of sampleTimes) {
        const pose = computeHeroTrainingPose(anim, t);
        for (const key of poseKeys) {
          expect(Number.isFinite(pose[key])).toBe(true);
        }
        expect(pose.auraScale).toBeGreaterThan(0);
        expect(pose.auraOpacity).toBeGreaterThanOrEqual(0);
        expect(pose.auraOpacity).toBeLessThanOrEqual(1);
      }

      const zeroPose = computeHeroTrainingPose(anim, 0);
      for (const unsafeT of unsafeTimes) {
        const guardedPose = computeHeroTrainingPose(anim, unsafeT);
        for (const key of poseKeys) {
          expect(Number.isFinite(guardedPose[key])).toBe(true);
        }
        expect(guardedPose).toEqual(zeroPose);
      }
    }

    // Unknown animation string cast safely falls back to idle
    const fallbackPose = computeHeroTrainingPose(
      'unknown_anim' as HeroTrainingViewportAnimation,
      1.2,
    );
    expect(fallbackPose).toEqual(computeHeroTrainingPose('idle', 1.2));
  });
});
