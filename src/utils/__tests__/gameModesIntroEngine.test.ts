import { describe, it, expect } from 'vitest';
import {
  INTRO_DURATION_SEC,
  getIntroSceneAtTime,
  getGameModeConfig,
  createInitialGameModesHubState,
  selectGameMode,
  completeTutorialStep,
  getTutorialProgressPercent,
  recordHallOfFameEntry,
} from '../gameModesIntroEngine';

describe('gameModesIntroEngine', () => {
  it('maps 0-3s to creation, 3-7s to evolution, 7-9s to destruction, and 9-10s to rebirth', () => {
    expect(getIntroSceneAtTime(0).id).toBe('creation');
    expect(getIntroSceneAtTime(2.9).id).toBe('creation');
    expect(getIntroSceneAtTime(3.0).id).toBe('evolution');
    expect(getIntroSceneAtTime(6.9).id).toBe('evolution');
    expect(getIntroSceneAtTime(7.0).id).toBe('destruction');
    expect(getIntroSceneAtTime(8.9).id).toBe('destruction');
    expect(getIntroSceneAtTime(9.0).id).toBe('rebirth');
    expect(getIntroSceneAtTime(10.0).id).toBe('rebirth');
  });

  it('unlocks canSkip at 1 second and marks finished at 10 seconds', () => {
    const atZero = getIntroSceneAtTime(0.5);
    expect(atZero.canSkip).toBe(false);
    expect(atZero.finished).toBe(false);

    const atOne = getIntroSceneAtTime(1.0);
    expect(atOne.canSkip).toBe(true);
    expect(atOne.finished).toBe(false);

    const atEnd = getIntroSceneAtTime(INTRO_DURATION_SEC);
    expect(atEnd.canSkip).toBe(true);
    expect(atEnd.finished).toBe(true);
    expect(atEnd.progressPercent).toBe(100);
  });

  it('guards getIntroSceneAtTime against NaN, negative, and overflow values', () => {
    const nanFrame = getIntroSceneAtTime(Number.NaN);
    expect(nanFrame.id).toBe('creation');
    expect(nanFrame.progressPercent).toBe(0);
    expect(nanFrame.canSkip).toBe(false);

    const negFrame = getIntroSceneAtTime(-50);
    expect(negFrame.id).toBe('creation');
    expect(negFrame.progressPercent).toBe(0);

    const infFrame = getIntroSceneAtTime(999);
    expect(infFrame.id).toBe('rebirth');
    expect(infFrame.progressPercent).toBe(100);
    expect(infFrame.finished).toBe(true);
  });

  it('returns canonical configs for campaign, sandbox, and hardcore game modes', () => {
    const campaign = getGameModeConfig('campaign');
    expect(campaign.resourceMultiplier).toBe(1.0);
    expect(campaign.crisisThreatMultiplier).toBe(1.0);
    expect(campaign.freeBuildEnabled).toBe(false);

    const sandbox = getGameModeConfig('sandbox');
    expect(sandbox.resourceMultiplier).toBe(5.0);
    expect(sandbox.crisisThreatMultiplier).toBe(0.25);
    expect(sandbox.freeBuildEnabled).toBe(true);

    const hardcore = getGameModeConfig('hardcore');
    expect(hardcore.resourceMultiplier).toBe(0.75);
    expect(hardcore.crisisThreatMultiplier).toBe(1.5);
    expect(hardcore.freeBuildEnabled).toBe(false);
  });

  it('initializes hub state with campaign mode, 5 tutorial steps, and empty hall of fame', () => {
    const state = createInitialGameModesHubState();
    expect(state.activeMode).toBe('campaign');
    expect(state.introSeen).toBe(false);
    expect(state.tutorialSteps).toHaveLength(5);
    expect(state.hallOfFame).toEqual([]);
  });

  it('switches active game mode immutably via selectGameMode', () => {
    const initial = createInitialGameModesHubState();
    const updated = selectGameMode(initial, 'sandbox');
    expect(updated.activeMode).toBe('sandbox');
    expect(initial.activeMode).toBe('campaign');
  });

  it('marks tutorial steps completed and computes integer progress percentage', () => {
    let state = createInitialGameModesHubState();
    expect(getTutorialProgressPercent(state.tutorialSteps)).toBe(0);

    state = completeTutorialStep(state, 'step_planet_genesis');
    state = completeTutorialStep(state, 'step_economy_balance');
    expect(getTutorialProgressPercent(state.tutorialSteps)).toBe(40);
  });

  it('returns 0 progress for an empty tutorial steps array', () => {
    expect(getTutorialProgressPercent([])).toBe(0);
  });

  it('records Hall of Fame entries sorted by score descending and capped at 20', () => {
    let state = createInitialGameModesHubState();
    for (let i = 1; i <= 25; i++) {
      state = recordHallOfFameEntry(state, {
        empireNameFa: `امپراتوری ${i}`,
        mode: 'campaign',
        yearReached: i * 10,
        score: i * 100,
        recordedAtYear: i * 10,
      });
    }

    expect(state.hallOfFame).toHaveLength(20);
    expect(state.hallOfFame[0].score).toBe(2500);
    expect(state.hallOfFame[19].score).toBe(600);
  });

  it('sanitizes negative or NaN values when recording Hall of Fame entries', () => {
    const initial = createInitialGameModesHubState();
    const updated = recordHallOfFameEntry(initial, {
      empireNameFa: '   ',
      mode: 'hardcore',
      yearReached: -50,
      score: Number.NaN,
      recordedAtYear: Number.NEGATIVE_INFINITY,
    });

    expect(updated.hallOfFame).toHaveLength(1);
    expect(updated.hallOfFame[0].empireNameFa).toBe('امپراتوری بی‌نام');
    expect(updated.hallOfFame[0].yearReached).toBe(0);
    expect(updated.hallOfFame[0].score).toBe(0);
    expect(updated.hallOfFame[0].recordedAtYear).toBe(0);
  });
});
