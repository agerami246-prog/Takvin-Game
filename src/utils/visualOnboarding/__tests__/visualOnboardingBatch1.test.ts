/**
 * تست‌های واحد جامع دسته اول نقشه‌راه ۷ (فازهای ۱ تا ۱۰ — فازهای ۲۲۱ تا ۲۳۰ کل)
 *
 * بررسی سقف کلمات (حداکثر ۷ کلمه)، مربی هوشمند آفلاین، همگام‌سازی خودکار،
 * بافر Zero-Allocation ستون نور، مربی لمسی ۱۰ ثانیه‌ای و جداسازی saveId با schemaVersion: 2.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  GESTURE_COACH_MAX_DURATION_MS,
  IDLE_NUDGE_THRESHOLD_SECONDS,
  MAX_VISUAL_CUE_WORDS,
  VISUAL_ONBOARDING_SCHEMA_VERSION,
  VISUAL_ONBOARDING_STEPS,
  computeOfflineAiVisualNudge,
  computeVisualBeaconTransformInPlace,
  countCueWords,
  createInitialGestureCoachState,
  createVisualBeaconSpatialScratch,
  evaluateAutoCompletedSteps,
  getNextIncompleteStep,
  isCueWithinWordLimit,
  isVisualOnboardingComplete,
  loadVisualOnboardingRecord,
  resetVisualOnboardingMemoryStoreForTests,
  saveVisualOnboardingRecord,
  stepGestureCoachState,
} from '../index';

describe('Visual Onboarding Batch 1 (Phases 221–230)', () => {
  beforeEach(() => {
    resetVisualOnboardingMemoryStoreForTests();
  });

  it('enforces ultra-short cue ceiling (<= 7 words) across all 4 steps in FA and EN', () => {
    expect(VISUAL_ONBOARDING_STEPS).toHaveLength(4);
    for (const step of VISUAL_ONBOARDING_STEPS) {
      expect(countCueWords(step.shortCueFa)).toBeGreaterThan(0);
      expect(countCueWords(step.shortCueFa)).toBeLessThanOrEqual(MAX_VISUAL_CUE_WORDS);
      expect(isCueWithinWordLimit(step.shortCueFa)).toBe(true);
      expect(isCueWithinWordLimit(step.shortCueEn)).toBe(true);
    }
  });

  it('auto-completes onboarding steps naturally without locking the player', () => {
    const initial = loadVisualOnboardingRecord('save_alpha');
    expect(getNextIncompleteStep(initial.completedStepIds)?.id).toBe('explore_planet_camera');

    const afterOrbit = evaluateAutoCompletedSteps(initial, {
      hasMovedCamera: true,
      energy: 40,
      power: 30,
      wisdom: 10,
      population: 10,
      townHallLevel: 1,
      visitedLandmarksCount: 0,
    });
    expect(afterOrbit).toContain('explore_planet_camera');
    expect(isVisualOnboardingComplete(afterOrbit)).toBe(false);

    const afterProgress = evaluateAutoCompletedSteps(
      { ...initial, completedStepIds: afterOrbit },
      {
        hasMovedCamera: true,
        energy: 80,
        power: 60,
        wisdom: 30,
        population: 22,
        townHallLevel: 2,
        visitedLandmarksCount: 1,
      },
    );
    expect(isVisualOnboardingComplete(afterProgress)).toBe(true);
  });

  it('computes offline TakvinGenesisAI visual nudges only when needed and within word limit', () => {
    const suppressedBeforeFinish = computeOfflineAiVisualNudge({
      energy: 5,
      power: 5,
      wisdom: 5,
      population: 5,
      townHallLevel: 1,
      idleSeconds: 60,
      isOnboardingCompleted: false,
    });
    expect(suppressedBeforeFinish).toBeNull();

    const siegeAlert = computeOfflineAiVisualNudge({
      energy: 50,
      power: 50,
      wisdom: 50,
      population: 50,
      townHallLevel: 2,
      idleSeconds: 0,
      isOnboardingCompleted: true,
      sensoryTension: 0.85,
    });
    expect(siegeAlert?.reason).toBe('siege_alert');
    expect(siegeAlert?.target).toBe('tactical_siege_camp');
    expect(isCueWithinWordLimit(siegeAlert!.shortCueFa)).toBe(true);

    const lowEnergy = computeOfflineAiVisualNudge({
      energy: 12,
      power: 45,
      wisdom: 30,
      population: 25,
      townHallLevel: 2,
      idleSeconds: 0,
      isOnboardingCompleted: true,
    });
    expect(lowEnergy?.reason).toBe('low_energy');
    expect(lowEnergy?.target).toBe('bazaar_pavilion');
    expect(isCueWithinWordLimit(lowEnergy!.shortCueFa)).toBe(true);

    const idleNudge = computeOfflineAiVisualNudge({
      energy: 80,
      power: 80,
      wisdom: 40,
      population: 40,
      townHallLevel: 3,
      idleSeconds: IDLE_NUDGE_THRESHOLD_SECONDS + 2,
      isOnboardingCompleted: true,
    });
    expect(idleNudge?.reason).toBe('idle_exploration');
    expect(idleNudge?.target).toBe('sky_island_anchor');
    expect(isCueWithinWordLimit(idleNudge!.shortCueFa)).toBe(true);
  });

  it('computes 3D beacon coordinates in-place (Zero-Allocation scratch reuse)', () => {
    const scratch = createVisualBeaconSpatialScratch();
    const out1 = computeVisualBeaconTransformInPlace(
      scratch,
      'village_center',
      15,
      -20,
      () => 4,
    );
    expect(out1).toBe(scratch);
    expect(out1.x).toBe(15);
    expect(out1.z).toBe(-20);
    expect(out1.y).toBeCloseTo(4.35, 2);

    const out2 = computeVisualBeaconTransformInPlace(
      scratch,
      'bazaar_pavilion',
      15,
      -20,
      () => 2,
    );
    expect(out2).toBe(scratch);
    expect(Number.isFinite(out2.x)).toBe(true);
    expect(Number.isFinite(out2.z)).toBe(true);
  });

  it('auto-fades gesture coach on first interaction or after 10 seconds', () => {
    const initial = createInitialGestureCoachState(false);
    expect(initial.visible).toBe(true);
    expect(initial.activeGesture).toBe('orbit');

    const mid = stepGestureCoachState(initial, 6000, false);
    expect(mid.visible).toBe(true);
    expect(mid.activeGesture).toBe('zoom');

    const dismissed = stepGestureCoachState(mid, 500, true);
    expect(dismissed.visible).toBe(false);
    expect(dismissed.dismissedByInteraction).toBe(true);

    const timedOut = stepGestureCoachState(initial, GESTURE_COACH_MAX_DURATION_MS, false);
    expect(timedOut.visible).toBe(false);
  });

  it('persists schemaVersion: 2 records with strict saveId isolation', () => {
    const recA = loadVisualOnboardingRecord('world_A');
    expect(recA.schemaVersion).toBe(VISUAL_ONBOARDING_SCHEMA_VERSION);
    saveVisualOnboardingRecord({
      ...recA,
      completedStepIds: ['explore_planet_camera'],
      dismissedPermanently: true,
    });

    const reloadedA = loadVisualOnboardingRecord('world_A');
    const recB = loadVisualOnboardingRecord('world_B');
    expect(reloadedA.completedStepIds).toEqual(['explore_planet_camera']);
    expect(reloadedA.dismissedPermanently).toBe(true);
    expect(recB.completedStepIds).toEqual([]);
    expect(recB.dismissedPermanently).toBe(false);
  });
});
