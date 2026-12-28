import { describe, expect, it } from 'vitest';
import {
  LEVEL_GUIDANCE_STEPS,
  claimGuidanceStepReward,
  evaluateLevelGuidance,
  type LevelGuidanceSnapshot,
} from '../levelGuidanceEngine';

describe('levelGuidanceEngine', () => {
  it('1. gives fresh Level 1 player lvl1_build_city as activeStep', () => {
    const evaluation = evaluateLevelGuidance({ rulerLevel: 1 });
    expect(evaluation.rulerLevel).toBe(1);
    expect(evaluation.activeStep?.id).toBe('lvl1_build_city');
    expect(evaluation.activeStep?.isUnlocked).toBe(true);
    expect(evaluation.activeStep?.isCompleted).toBe(false);
    expect(evaluation.hasClaimableReward).toBe(false);
  });

  it('2. marks hasClaimableReward true and prioritizes completed unclaimed step', () => {
    const evaluation = evaluateLevelGuidance({
      rulerLevel: 1,
      buildingCount: 2,
      armyCount: 0,
    });
    expect(evaluation.hasClaimableReward).toBe(true);
    expect(evaluation.activeStep?.id).toBe('lvl1_build_city');
    expect(evaluation.activeStep?.isCompleted).toBe(true);
    expect(evaluation.activeStep?.isClaimed).toBe(false);
  });

  it('3. grants exact gold and diamonds once and blocks double-claiming', () => {
    const snapshot: LevelGuidanceSnapshot = {
      rulerLevel: 1,
      buildingCount: 2,
      claimedStepIds: [],
    };
    const firstClaim = claimGuidanceStepReward(snapshot, 'lvl1_build_city');
    expect(firstClaim.claimed).toBe(true);
    expect(firstClaim.rewardGold).toBe(500);
    expect(firstClaim.rewardDiamonds).toBe(10);
    expect(firstClaim.nextClaimedStepIds).toEqual(['lvl1_build_city']);

    const secondClaim = claimGuidanceStepReward(
      { ...snapshot, claimedStepIds: firstClaim.nextClaimedStepIds },
      'lvl1_build_city',
    );
    expect(secondClaim.claimed).toBe(false);
    expect(secondClaim.rewardGold).toBe(0);
    expect(secondClaim.rewardDiamonds).toBe(0);
    expect(secondClaim.nextClaimedStepIds).toEqual(['lvl1_build_city']);
  });

  it('4. rejects claiming incomplete or level-locked steps safely', () => {
    const incompleteClaim = claimGuidanceStepReward(
      { rulerLevel: 1, buildingCount: 1, emptyPlotCount: 3 },
      'lvl1_build_city',
    );
    expect(incompleteClaim.claimed).toBe(false);
    expect(incompleteClaim.rewardGold).toBe(0);
    expect(incompleteClaim.rewardDiamonds).toBe(0);

    const lockedClaim = claimGuidanceStepReward(
      { rulerLevel: 1, battlesWon: 5 },
      'lvl2_first_victory',
    );
    expect(lockedClaim.claimed).toBe(false);
    expect(lockedClaim.rewardGold).toBe(0);
    expect(lockedClaim.rewardDiamonds).toBe(0);
  });

  it('5. routes Level 4 player with earlier steps claimed to lvl4_manifest_planet_law', () => {
    const evaluation = evaluateLevelGuidance({
      rulerLevel: 4,
      buildingCount: 4,
      armyCount: 15,
      battlesWon: 2,
      comprehendedDaoCount: 1,
      activePlanetLawCount: 0,
      claimedStepIds: [
        'lvl1_build_city',
        'lvl1_train_garrison',
        'lvl2_first_victory',
        'lvl3_comprehend_dao',
      ],
    });
    expect(evaluation.activeStep?.id).toBe('lvl4_manifest_planet_law');
    expect(evaluation.activeStep?.minLevel).toBe(4);
    expect(evaluation.activeStep?.isUnlocked).toBe(true);
    expect(evaluation.activeStep?.isCompleted).toBe(false);
  });

  it('6. keeps level 7, 8, and 10 steps locked at lower levels and unlocks them as rulerLevel rises', () => {
    const lowLevel = evaluateLevelGuidance({ rulerLevel: 6 });
    const highStepIds = ['lvl7_living_avatar', 'lvl8_dao_fusion', 'lvl10_celestial_ascension'];
    for (const id of highStepIds) {
      expect(lowLevel.allSteps.find((s) => s.id === id)?.isUnlocked).toBe(false);
    }

    const level7 = evaluateLevelGuidance({ rulerLevel: 7 });
    expect(level7.allSteps.find((s) => s.id === 'lvl7_living_avatar')?.isUnlocked).toBe(true);
    expect(level7.allSteps.find((s) => s.id === 'lvl8_dao_fusion')?.isUnlocked).toBe(false);

    const level10 = evaluateLevelGuidance({ rulerLevel: 10 });
    for (const id of highStepIds) {
      expect(level10.allSteps.find((s) => s.id === id)?.isUnlocked).toBe(true);
    }
  });

  it('7. previews next upcoming level-locked step when all unlocked steps are claimed', () => {
    const evaluation = evaluateLevelGuidance({
      rulerLevel: 1,
      buildingCount: 3,
      armyCount: 12,
      claimedStepIds: ['lvl1_build_city', 'lvl1_train_garrison'],
    });
    expect(evaluation.hasClaimableReward).toBe(false);
    expect(evaluation.activeStep?.id).toBe('lvl2_first_victory');
    expect(evaluation.activeStep?.isUnlocked).toBe(false);
    expect(evaluation.activeStep?.minLevel).toBe(2);
  });

  it('8. returns null activeStep and claimedCount === totalCount when all 10 steps are claimed', () => {
    const allIds = LEVEL_GUIDANCE_STEPS.map((s) => s.id);
    const evaluation = evaluateLevelGuidance({
      rulerLevel: 10,
      buildingCount: 10,
      armyCount: 50,
      battlesWon: 10,
      comprehendedDaoCount: 5,
      activePlanetLawCount: 3,
      hasHeroAvatar: true,
      planetStage: 4,
      claimedStepIds: allIds,
    });
    expect(evaluation.activeStep).toBeNull();
    expect(evaluation.claimedCount).toBe(evaluation.totalCount);
    expect(evaluation.completedCount).toBe(evaluation.totalCount);
    expect(evaluation.totalCount).toBe(10);
  });

  it('9. provides non-empty Persian and pure English strings with zero Persian Unicode chars in English fields', () => {
    const persianRegex = /[\u0600-\u06FF]/;
    expect(LEVEL_GUIDANCE_STEPS).toHaveLength(10);

    for (const step of LEVEL_GUIDANCE_STEPS) {
      expect(step.titleFa.trim().length).toBeGreaterThan(0);
      expect(step.instructionFa.trim().length).toBeGreaterThan(0);
      expect(step.actionLabelFa.trim().length).toBeGreaterThan(0);

      expect(step.titleEn.trim().length).toBeGreaterThan(0);
      expect(step.instructionEn.trim().length).toBeGreaterThan(0);
      expect(step.actionLabelEn.trim().length).toBeGreaterThan(0);

      expect(persianRegex.test(step.titleEn)).toBe(false);
      expect(persianRegex.test(step.instructionEn)).toBe(false);
      expect(persianRegex.test(step.actionLabelEn)).toBe(false);
    }
  });

  it('10. guards against NaN, Infinity, negative, and malformed inputs deterministically', () => {
    const malformed = {
      rulerLevel: Number.NaN,
      buildingCount: Number.POSITIVE_INFINITY,
      emptyPlotCount: -5,
      armyCount: -100,
      battlesWon: Number.NEGATIVE_INFINITY,
      comprehendedDaoCount: Number.NaN,
      activePlanetLawCount: -1,
      hasHeroAvatar: undefined,
      planetStage: Number.NaN,
      claimedStepIds: ['lvl1_build_city', 'lvl1_build_city', '', 123 as unknown as string],
    } as LevelGuidanceSnapshot;

    const first = evaluateLevelGuidance(malformed);
    const second = evaluateLevelGuidance(malformed);

    expect(first).toEqual(second);
    expect(first.rulerLevel).toBe(1);
    expect(first.activeStep?.id).toBe('lvl1_train_garrison');
    expect(first.activeStep?.progressCurrent).toBe(0);
    expect(first.claimedCount).toBe(1);
  });
});
