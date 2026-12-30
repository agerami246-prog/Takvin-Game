import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearSpotlightTutorialState,
  getSpotlightStepSpec,
  getSpotlightTutorialStorageKey,
  hasLegacyGameSaveProgress,
  initSpotlightTutorialState,
  loadSpotlightTutorialState,
  reduceSpotlightTutorialState,
  resolveSpotlightOverlayLayout,
  saveSpotlightTutorialState,
  SPOTLIGHT_CELEBRATION_TEXT_FA,
  SPOTLIGHT_DISMISS_TIP_LABEL_FA,
  SPOTLIGHT_SKIP_BUTTON_LABEL_FA,
  SPOTLIGHT_TOTAL_STEPS,
  SPOTLIGHT_TUTORIAL_STEPS,
  type SpotlightLegacyCheckSaveLike,
} from '../spotlightTutorialEngine';

function createFreshSave(saveId = 'save_fresh_1'): SpotlightLegacyCheckSaveLike {
  return {
    id: saveId,
    tutorialCompleted: false,
    totalActions: 0,
    playerLevel: 1,
    houseUpgradeLevel: 1,
    villagePlots: [],
    clearedDungeons: [],
    colonies: [],
    heroes: [{ id: 'hero_starter' }],
    terraforming: null,
    planet: { year: 1, era: 1 },
  };
}

function createMemoryStorageMock() {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('spotlightTutorialEngine', () => {
  beforeEach(() => {
    const storage = createMemoryStorageMock();
    vi.stubGlobal('window', { localStorage: storage });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defines 4 concise Persian RTL steps with target ids and max 10 words per instruction', () => {
    expect(SPOTLIGHT_TOTAL_STEPS).toBe(4);
    expect(SPOTLIGHT_TUTORIAL_STEPS).toHaveLength(4);
    expect(SPOTLIGHT_SKIP_BUTTON_LABEL_FA).toBe('رد کردن آموزش');
    expect(SPOTLIGHT_CELEBRATION_TEXT_FA.length).toBeGreaterThan(10);

    const expectedTargets = [
      'planet-canvas',
      'btn-terraform',
      'btn-build',
      'btn-cards',
    ] as const;

    SPOTLIGHT_TUTORIAL_STEPS.forEach((step, idx) => {
      expect(step.stepIndex).toBe(idx);
      expect(step.targetId).toBe(expectedTargets[idx]);
      expect(step.shortTextFa.includes('\n')).toBe(false);
      const wordCount = step.shortTextFa.trim().split(/\s+/).length;
      expect(wordCount).toBeLessThanOrEqual(10);
    });

    expect(getSpotlightStepSpec(NaN)).toBeNull();
    expect(getSpotlightStepSpec(-1)).toBeNull();
    expect(getSpotlightStepSpec(4)).toBeNull();
  });

  it('progresses sequentially from step 1 to 4 and enforces action locking', () => {
    const initial = initSpotlightTutorialState({
      save: createFreshSave('save_seq_1'),
      nowIso: '2026-06-01T10:00:00.000Z',
    });

    expect(initial.active).toBe(true);
    expect(initial.currentStepIndex).toBe(0);
    expect(initial.completed).toBe(false);
    expect(initial.skipped).toBe(false);

    // Out-of-order actions must NOT advance step 1
    expect(
      reduceSpotlightTutorialState(initial, 'terraforming_sculpted'),
    ).toBe(initial);
    expect(
      reduceSpotlightTutorialState(initial, 'building_constructed'),
    ).toBe(initial);
    expect(
      reduceSpotlightTutorialState(initial, 'card_decision_made'),
    ).toBe(initial);

    // Step 1 -> Step 2 via planet rotation
    const step2 = reduceSpotlightTutorialState(
      initial,
      'planet_rotated',
      '2026-06-01T10:00:10.000Z',
    );
    expect(step2.active).toBe(true);
    expect(step2.currentStepIndex).toBe(1);
    expect(step2.completedStepIds).toEqual(['planet_controls']);

    // Also verify Step 1 -> Step 2 works via explicit "فهمیدم" ack
    const step2ViaAck = reduceSpotlightTutorialState(initial, 'step1_ack');
    expect(step2ViaAck.currentStepIndex).toBe(1);

    // Out-of-order on step 2 does not advance
    expect(reduceSpotlightTutorialState(step2, 'building_constructed')).toBe(step2);

    // Step 2 -> Step 3 via terraforming_sculpted
    const step3 = reduceSpotlightTutorialState(
      step2,
      'terraforming_sculpted',
      '2026-06-01T10:00:25.000Z',
    );
    expect(step3.active).toBe(true);
    expect(step3.currentStepIndex).toBe(2);
    expect(step3.completedStepIds).toEqual(['planet_controls', 'terraform_planet']);

    // Out-of-order on step 3 does not advance
    expect(reduceSpotlightTutorialState(step3, 'card_decision_made')).toBe(step3);

    // Step 3 -> Step 4 via building_constructed
    const step4 = reduceSpotlightTutorialState(
      step3,
      'building_constructed',
      '2026-06-01T10:00:40.000Z',
    );
    expect(step4.active).toBe(true);
    expect(step4.currentStepIndex).toBe(3);
    expect(step4.completedStepIds).toEqual([
      'planet_controls',
      'terraform_planet',
      'build_first_building',
    ]);

    // Step 4 -> Completed + celebration toast via card_decision_made
    const finished = reduceSpotlightTutorialState(
      step4,
      'card_decision_made',
      '2026-06-01T10:00:55.000Z',
    );
    expect(finished.active).toBe(false);
    expect(finished.completed).toBe(true);
    expect(finished.skipped).toBe(false);
    expect(finished.showCelebration).toBe(true);
    expect(finished.currentStepIndex).toBe(SPOTLIGHT_TOTAL_STEPS);
    expect(finished.completedStepIds).toEqual([
      'planet_controls',
      'terraform_planet',
      'build_first_building',
      'first_decision',
    ]);

    // Dismissing celebration clears toast while keeping completion state
    const dismissed = reduceSpotlightTutorialState(
      finished,
      'dismiss_celebration',
      '2026-06-01T10:01:00.000Z',
    );
    expect(dismissed.showCelebration).toBe(false);
    expect(dismissed.completed).toBe(true);
    expect(dismissed.active).toBe(false);
  });

  it('supports skipping tutorial immediately at any step and stays dismissed', () => {
    const start = initSpotlightTutorialState({ save: createFreshSave('save_skip') });
    const step2 = reduceSpotlightTutorialState(start, 'planet_rotated');
    const skipped = reduceSpotlightTutorialState(
      step2,
      'skip',
      '2026-06-01T10:02:00.000Z',
    );

    expect(skipped.active).toBe(false);
    expect(skipped.skipped).toBe(true);
    expect(skipped.completed).toBe(true);
    expect(skipped.showCelebration).toBe(false);
    expect(skipped.currentStepIndex).toBe(SPOTLIGHT_TOTAL_STEPS);

    // Further actions must remain no-ops
    expect(reduceSpotlightTutorialState(skipped, 'building_constructed')).toBe(skipped);

    saveSpotlightTutorialState(skipped);
    const reloaded = loadSpotlightTutorialState('save_skip');
    const reinit = initSpotlightTutorialState({
      save: createFreshSave('save_skip'),
      persistedState: reloaded,
    });
    expect(reinit.active).toBe(false);
    expect(reinit.skipped).toBe(true);
    expect(reinit.completed).toBe(true);
  });

  it('persists progress per saveId without cross-save leakage', () => {
    const saveA = createFreshSave('world_alpha');
    const saveB = createFreshSave('world_beta');

    expect(getSpotlightTutorialStorageKey('world_alpha')).toBe(
      'takvin_spotlight_tutorial_world_alpha',
    );
    expect(getSpotlightTutorialStorageKey('world_beta')).toBe(
      'takvin_spotlight_tutorial_world_beta',
    );

    const stateA0 = initSpotlightTutorialState({ save: saveA });
    const stateA2 = reduceSpotlightTutorialState(
      reduceSpotlightTutorialState(stateA0, 'step1_ack'),
      'terraforming_sculpted',
    );
    saveSpotlightTutorialState(stateA2);

    // world_alpha resumes at step index 2
    const loadedA = loadSpotlightTutorialState('world_alpha');
    const resumedA = initSpotlightTutorialState({
      save: saveA,
      persistedState: loadedA,
    });
    expect(resumedA.active).toBe(true);
    expect(resumedA.currentStepIndex).toBe(2);

    // world_beta remains completely isolated at step index 0
    const loadedB = loadSpotlightTutorialState('world_beta');
    expect(loadedB).toBeNull();
    const freshB = initSpotlightTutorialState({
      save: saveB,
      persistedState: loadedB,
    });
    expect(freshB.active).toBe(true);
    expect(freshB.currentStepIndex).toBe(0);

    // Clearing save_alpha only deletes world_alpha
    saveSpotlightTutorialState(freshB);
    clearSpotlightTutorialState('world_alpha');
    expect(loadSpotlightTutorialState('world_alpha')).toBeNull();
    expect(loadSpotlightTutorialState('world_beta')).not.toBeNull();
  });

  it('never auto-opens for legacy or previously progressed saves', () => {
    const legacyCases: SpotlightLegacyCheckSaveLike[] = [
      { ...createFreshSave('old_done'), tutorialCompleted: true },
      { ...createFreshSave('old_actions'), totalActions: 3 },
      { ...createFreshSave('old_level'), playerLevel: 2 },
      { ...createFreshSave('old_house'), houseUpgradeLevel: 2 },
      { ...createFreshSave('old_plots'), villagePlots: [{ plotId: 'p1', kind: 'house' }] },
      { ...createFreshSave('old_dungeons'), clearedDungeons: ['dung_1'] },
      { ...createFreshSave('old_colonies'), colonies: [{ id: 'col_1' }] },
      { ...createFreshSave('old_heroes'), heroes: [{ id: 'h1' }, { id: 'h2' }] },
      { ...createFreshSave('old_terraform'), terraforming: { revision: 1 } },
      { ...createFreshSave('old_year'), planet: { year: 4, era: 1 } },
      { ...createFreshSave('old_era'), planet: { year: 1, era: 2 } },
      {
        ...createFreshSave('old_owned'),
        ownedPlanets: { mars: { villagePlots: [{ plotId: 'm1' }] } },
      },
    ];

    for (const legacySave of legacyCases) {
      expect(hasLegacyGameSaveProgress(legacySave)).toBe(true);
      const state = initSpotlightTutorialState({ save: legacySave });
      expect(state.active).toBe(false);
      expect(state.isLegacyBypassed).toBe(true);
    }

    // Also respects takvin_tutorial_done_<saveId> flag
    const doneFlagState = initSpotlightTutorialState({
      save: createFreshSave('legacy_flag'),
      legacyDoneFlag: true,
    });
    expect(doneFlagState.active).toBe(false);
    expect(doneFlagState.completed).toBe(true);
    expect(doneFlagState.isLegacyBypassed).toBe(true);
  });

  it('provides safe layout bounds on 360px-430px mobile viewports and safe fallback when target is missing', () => {
    // Missing / invalid target rects fall back cleanly without locking UI
    const missingLayouts = [
      resolveSpotlightOverlayLayout({ targetRect: null, viewportWidth: 360, viewportHeight: 740 }),
      resolveSpotlightOverlayLayout({
        targetRect: { top: NaN, left: Infinity, width: 0, height: 0 },
        viewportWidth: 390,
        viewportHeight: 844,
      }),
      resolveSpotlightOverlayLayout({
        targetRect: { top: 20, left: 20, width: -10, height: 40 },
        viewportWidth: 430,
        viewportHeight: 932,
      }),
    ];

    for (const layout of missingLayouts) {
      expect(layout.hasTargetHole).toBe(false);
      expect(layout.hole).toBeNull();
      expect(layout.coachBox.arrowDirection).toBe('none');
      expect(Number.isFinite(layout.coachBox.left)).toBe(true);
      expect(Number.isFinite(layout.coachBox.top)).toBe(true);
      expect(layout.coachBox.left).toBeGreaterThanOrEqual(0);
      expect(layout.coachBox.left + layout.coachBox.width).toBeLessThanOrEqual(
        layout.viewportWidth,
      );
    }

    // Bottom dock target on 360px mobile places coach box ABOVE target with downward arrow
    const dockLayout360 = resolveSpotlightOverlayLayout({
      targetRect: { top: 660, left: 260, width: 64, height: 52 },
      viewportWidth: 360,
      viewportHeight: 740,
      paddingPx: 8,
    });
    expect(dockLayout360.hasTargetHole).toBe(true);
    expect(dockLayout360.hole).not.toBeNull();
    expect(dockLayout360.coachBox.arrowDirection).toBe('down');
    expect(dockLayout360.coachBox.top).toBeLessThan(dockLayout360.hole!.top);
    expect(dockLayout360.coachBox.left).toBeGreaterThanOrEqual(12);
    expect(dockLayout360.coachBox.left + dockLayout360.coachBox.width).toBeLessThanOrEqual(348);

    // Top target on 430px mobile places coach box BELOW target with upward arrow
    const topLayout430 = resolveSpotlightOverlayLayout({
      targetRect: { top: 72, left: 180, width: 70, height: 46 },
      viewportWidth: 430,
      viewportHeight: 932,
      paddingPx: 8,
    });
    expect(topLayout430.hasTargetHole).toBe(true);
    expect(topLayout430.coachBox.arrowDirection).toBe('up');
    expect(topLayout430.coachBox.top).toBeGreaterThan(topLayout430.hole!.bottom);
  });

  it('dismiss_step hides only the active tip without skipping the entire tutorial and persists per saveId', () => {
    expect(SPOTLIGHT_DISMISS_TIP_LABEL_FA).toBe('بستن این نکته');
    const start = initSpotlightTutorialState({ save: createFreshSave('save_dismiss_tip') });
    const dismissedStep1 = reduceSpotlightTutorialState(start, 'dismiss_step');

    expect(dismissedStep1.active).toBe(true);
    expect(dismissedStep1.skipped).toBe(false);
    expect(dismissedStep1.completed).toBe(false);
    expect(dismissedStep1.currentStepIndex).toBe(0);
    expect(dismissedStep1.dismissedStepIds).toEqual(['planet_controls']);

    // Re-dismissing the same step is a safe no-op
    expect(reduceSpotlightTutorialState(dismissedStep1, 'dismiss_step')).toBe(dismissedStep1);

    // Persists per saveId and does not leak to other saves
    saveSpotlightTutorialState(dismissedStep1);
    const reloaded = loadSpotlightTutorialState('save_dismiss_tip');
    expect(reloaded?.dismissedStepIds).toEqual(['planet_controls']);
    expect(reloaded?.skipped).toBe(false);
    expect(loadSpotlightTutorialState('save_other_tip')).toBeNull();

    // Completing the underlying step still advances cleanly to step 2 (not dismissed!)
    const step2 = reduceSpotlightTutorialState(dismissedStep1, 'planet_rotated');
    expect(step2.active).toBe(true);
    expect(step2.currentStepIndex).toBe(1);
    expect(step2.dismissedStepIds).toEqual(['planet_controls']);
  });
});
