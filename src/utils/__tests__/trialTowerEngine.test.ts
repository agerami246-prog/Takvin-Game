import { describe, it, expect } from 'vitest';
import {
  TOWER_MAX_FLOORS,
  createInitialTrialTowerState,
  getTowerFloorConfig,
  getWeeklyBossConfig,
  challengeTowerFloor,
  challengeWeeklyBoss,
  evaluateTowerSummary,
  type TrialTowerState,
} from '../trialTowerEngine';

describe('trialTowerEngine', () => {
  it('initializes state with 3 seeded rival leaderboard entries sorted descending', () => {
    const state = createInitialTrialTowerState();

    expect(state.currentFloor).toBe(1);
    expect(state.highestFloorCleared).toBe(0);
    expect(state.totalAttempts).toBe(0);
    expect(state.weeklyBossesDefeated).toBe(0);
    expect(state.lastDefeatedBossWeek).toBe(-1);
    expect(state.recentRuns).toEqual([]);
    expect(state.leaderboard).toHaveLength(3);

    // Sorted by totalScore descending
    expect(state.leaderboard[0].heroNameFa).toBe('کیان خلأپیما');
    expect(state.leaderboard[0].heroNameEn).toBe('Kian Voidwalker');
    expect(state.leaderboard[0].highestFloor).toBe(60);

    expect(state.leaderboard[1].heroNameFa).toBe('لیلا نگهبان');
    expect(state.leaderboard[1].heroNameEn).toBe('Leila Warden');
    expect(state.leaderboard[1].highestFloor).toBe(35);

    expect(state.leaderboard[2].heroNameFa).toBe('آرش ستارهشکن');
    expect(state.leaderboard[2].heroNameEn).toBe('Arash Starbreaker');
    expect(state.leaderboard[2].highestFloor).toBe(15);

    expect(state.leaderboard[0].totalScore).toBeGreaterThan(state.leaderboard[1].totalScore);
    expect(state.leaderboard[1].totalScore).toBeGreaterThan(state.leaderboard[2].totalScore);
  });

  it('produces deterministic floor configs with boss floors every 10th floor and valid traps', () => {
    const floor1A = getTowerFloorConfig(1, 42);
    const floor1B = getTowerFloorConfig(1, 42);
    expect(floor1A).toEqual(floor1B);
    expect(floor1A.floor).toBe(1);
    expect(floor1A.isBossFloor).toBe(false);
    expect(floor1A.trap).toBe('none');
    expect(floor1A.trapPenaltyPercent).toBe(0);

    const floor10 = getTowerFloorConfig(10, 42);
    const floor20 = getTowerFloorConfig(20, 42);
    const floor100 = getTowerFloorConfig(100, 42);
    expect(floor10.isBossFloor).toBe(true);
    expect(floor20.isBossFloor).toBe(true);
    expect(floor100.isBossFloor).toBe(true);

    expect(floor10.trap).not.toBe('none');
    expect(floor10.trapPenaltyPercent).toBeGreaterThanOrEqual(8);
    expect(floor10.trapPenaltyPercent).toBeLessThanOrEqual(20);

    expect(floor20.recommendedPower).toBeGreaterThan(floor10.recommendedPower);
    expect(floor100.recommendedPower).toBeGreaterThan(floor20.recommendedPower);
    expect(floor100.rewardGold).toBeGreaterThan(floor10.rewardGold);
    expect(floor100.rewardEnergy).toBeGreaterThan(floor10.rewardEnergy);
  });

  it('advances floor, grants rewards, updates leaderboard, and logs victory when hero wins', () => {
    const initial = createInitialTrialTowerState();
    const hero = {
      id: 'hero_cyrus',
      nameFa: 'کوروش کیهانی',
      nameEn: 'Cyrus Cosmic',
      power: 500,
    };

    const result = challengeTowerFloor(initial, hero, 120, 77);

    expect(result.success).toBe(true);
    expect(result.victory).toBe(true);
    expect(result.rewardGold).toBe(result.floorConfig.rewardGold);
    expect(result.rewardEnergy).toBe(result.floorConfig.rewardEnergy);
    expect(result.updatedState.currentFloor).toBe(2);
    expect(result.updatedState.highestFloorCleared).toBe(1);
    expect(result.updatedState.totalAttempts).toBe(1);
    expect(result.updatedState.recentRuns).toHaveLength(1);
    expect(result.updatedState.recentRuns[0].victory).toBe(true);
    expect(result.updatedState.recentRuns[0].year).toBe(120);

    const heroEntry = result.updatedState.leaderboard.find((e) => e.id === 'hero_cyrus');
    expect(heroEntry).toBeDefined();
    expect(heroEntry?.highestFloor).toBe(1);
    expect(heroEntry?.totalScore).toBeGreaterThan(0);

    // Leaderboard remains sorted descending
    for (let i = 1; i < result.updatedState.leaderboard.length; i += 1) {
      expect(result.updatedState.leaderboard[i - 1].totalScore).toBeGreaterThanOrEqual(
        result.updatedState.leaderboard[i].totalScore,
      );
    }
  });

  it('keeps floor unchanged and grants zero rewards when hero power is too low', () => {
    const initial = createInitialTrialTowerState();
    const weakHero = {
      id: 'hero_novice',
      nameFa: 'نوآموز',
      nameEn: 'Novice',
      power: 10,
    };

    const result = challengeTowerFloor(initial, weakHero, 125, 19);

    expect(result.success).toBe(true);
    expect(result.victory).toBe(false);
    expect(result.rewardGold).toBe(0);
    expect(result.rewardEnergy).toBe(0);
    expect(result.updatedState.currentFloor).toBe(1);
    expect(result.updatedState.highestFloorCleared).toBe(0);
    expect(result.updatedState.totalAttempts).toBe(1);
    expect(result.updatedState.recentRuns).toHaveLength(1);
    expect(result.updatedState.recentRuns[0].victory).toBe(false);
    expect(result.updatedState.recentRuns[0].rewardGold).toBe(0);
    expect(result.updatedState.recentRuns[0].rewardEnergy).toBe(0);
    expect(result.updatedState.leaderboard).toHaveLength(3);
  });

  it('allows clearing floor 100 and cleanly rejects further climbs past 100', () => {
    const stateAtFloor100: TrialTowerState = {
      ...createInitialTrialTowerState(),
      currentFloor: TOWER_MAX_FLOORS,
      highestFloorCleared: TOWER_MAX_FLOORS - 1,
    };
    const titanHero = {
      id: 'hero_apex',
      nameFa: 'فراز جاویدان',
      nameEn: 'Faraz Eternal',
      power: 50000,
    };

    const clearResult = challengeTowerFloor(stateAtFloor100, titanHero, 300, 99);
    expect(clearResult.success).toBe(true);
    expect(clearResult.victory).toBe(true);
    expect(clearResult.floorConfig.floor).toBe(TOWER_MAX_FLOORS);
    expect(clearResult.floorConfig.isBossFloor).toBe(true);
    expect(clearResult.updatedState.highestFloorCleared).toBe(TOWER_MAX_FLOORS);
    expect(clearResult.updatedState.currentFloor).toBe(TOWER_MAX_FLOORS);

    const rejectedResult = challengeTowerFloor(clearResult.updatedState, titanHero, 301, 100);
    expect(rejectedResult.success).toBe(false);
    expect(rejectedResult.victory).toBe(false);
    expect(rejectedResult.rewardGold).toBe(0);
    expect(rejectedResult.rewardEnergy).toBe(0);
    expect(rejectedResult.updatedState.totalAttempts).toBe(clearResult.updatedState.totalAttempts);
  });

  it('cycles cleanly through 4 bilingual weekly bosses with scaling and awards victory loot', () => {
    const week1 = getWeeklyBossConfig(1);
    const week2 = getWeeklyBossConfig(2);
    const week3 = getWeeklyBossConfig(3);
    const week4 = getWeeklyBossConfig(4);
    const week5 = getWeeklyBossConfig(5);

    expect(week1.nameEn).toBe('Void Eye');
    expect(week1.nameFa).toBe('چشم خلأ');
    expect(week2.nameEn).toBe('Molten Titan');
    expect(week2.nameFa).toBe('تایتان مذاب');
    expect(week3.nameEn).toBe('Chrono Warden');
    expect(week3.nameFa).toBe('نگهبان زمان');
    expect(week4.nameEn).toBe('Astral Wyrm');
    expect(week4.nameFa).toBe('اژدهای اختر');

    // Week 5 cycles back to Void Eye with scaled power and rewards
    expect(week5.id).toBe(week1.id);
    expect(week5.nameEn).toBe(week1.nameEn);
    expect(week5.requiredPower).toBeGreaterThan(week1.requiredPower);
    expect(week5.rewardGold).toBeGreaterThan(week1.rewardGold);

    const initial = createInitialTrialTowerState();
    const strongHero = {
      id: 'hero_boss_slayer',
      nameFa: 'باس‌شکن',
      nameEn: 'Boss Slayer',
      power: 5000,
    };

    const bossResult = challengeWeeklyBoss(initial, strongHero, 2, 210, 55);
    expect(bossResult.success).toBe(true);
    expect(bossResult.victory).toBe(true);
    expect(bossResult.boss.nameEn).toBe('Molten Titan');
    expect(bossResult.rewardGold).toBe(week2.rewardGold);
    expect(bossResult.rewardEnergy).toBe(week2.rewardEnergy);
    expect(bossResult.updatedState.weeklyBossesDefeated).toBe(1);
    expect(bossResult.updatedState.lastDefeatedBossWeek).toBe(2);

    const slayerRank = bossResult.updatedState.leaderboard.find((e) => e.id === 'hero_boss_slayer');
    expect(slayerRank?.weeklyBossesSlain).toBe(1);
    expect(slayerRank?.totalScore).toBe(week2.scoreBonus);
  });

  it('rejects duplicate weekly boss challenges in the same week and unlocks on the next week', () => {
    const initial = createInitialTrialTowerState();
    const hero = {
      id: 'hero_warden',
      nameFa: 'نگهبان نور',
      nameEn: 'Light Warden',
      power: 4000,
    };

    const firstTry = challengeWeeklyBoss(initial, hero, 3, 150, 12);
    expect(firstTry.success).toBe(true);
    expect(firstTry.victory).toBe(true);

    const duplicateTry = challengeWeeklyBoss(firstTry.updatedState, hero, 3, 150, 13);
    expect(duplicateTry.success).toBe(false);
    expect(duplicateTry.victory).toBe(false);
    expect(duplicateTry.rewardGold).toBe(0);
    expect(duplicateTry.rewardEnergy).toBe(0);
    expect(duplicateTry.updatedState.weeklyBossesDefeated).toBe(1);

    const nextWeekTry = challengeWeeklyBoss(duplicateTry.updatedState, hero, 4, 151, 14);
    expect(nextWeekTry.success).toBe(true);
    expect(nextWeekTry.victory).toBe(true);
    expect(nextWeekTry.updatedState.weeklyBossesDefeated).toBe(2);
    expect(nextWeekTry.updatedState.lastDefeatedBossWeek).toBe(4);
  });

  it('caps leaderboard at 10 sorted entries and recent runs log at 10 entries', () => {
    let state = createInitialTrialTowerState();

    for (let i = 1; i <= 14; i += 1) {
      const hero = {
        id: `hero_${i}`,
        nameFa: `قهرمان ${i}`,
        nameEn: `Hero ${i}`,
        power: 50000,
      };
      const res = challengeTowerFloor(state, hero, 200 + i, 100 + i);
      state = res.updatedState;
    }

    expect(state.leaderboard).toHaveLength(10);
    expect(state.recentRuns).toHaveLength(10);

    // Most recent run is first (Floor 14)
    expect(state.recentRuns[0].floorOrBossEn).toContain('Floor 14');

    // Leaderboard strictly descending by score
    for (let i = 1; i < state.leaderboard.length; i += 1) {
      expect(state.leaderboard[i - 1].totalScore).toBeGreaterThanOrEqual(
        state.leaderboard[i].totalScore,
      );
    }
  });

  it('evaluates bilingual summary rank tiers, progress percentage, and weekly boss availability', () => {
    const base = createInitialTrialTowerState();

    const initiate = evaluateTowerSummary({ ...base, highestFloorCleared: 10 }, 1, 5);
    expect(initiate.progressPercent).toBe(10);
    expect(initiate.rankTitleFa).toBe('تازهکار برج');
    expect(initiate.rankTitleEn).toBe('Tower Initiate');
    expect(initiate.weeklyBossAvailable).toBe(true);

    const hunter = evaluateTowerSummary(
      { ...base, highestFloorCleared: 35, currentFloor: 36, lastDefeatedBossWeek: 2 },
      2,
      5,
    );
    expect(hunter.progressPercent).toBe(35);
    expect(hunter.rankTitleFa).toBe('شکارچی طبقات');
    expect(hunter.rankTitleEn).toBe('Floor Hunter');
    expect(hunter.weeklyBossAvailable).toBe(false);
    expect(hunter.nextFloor.floor).toBe(36);

    const conqueror = evaluateTowerSummary(
      { ...base, highestFloorCleared: 75, currentFloor: 76, lastDefeatedBossWeek: 2 },
      3,
      5,
    );
    expect(conqueror.progressPercent).toBe(75);
    expect(conqueror.rankTitleFa).toBe('فاتح برج آزمون');
    expect(conqueror.rankTitleEn).toBe('Trial Conqueror');
    expect(conqueror.weeklyBossAvailable).toBe(true);
  });

  it('guards against NaN, Infinity, and negative inputs across all engine functions', () => {
    const floorNan = getTowerFloorConfig(Number.NaN, Number.POSITIVE_INFINITY);
    expect(floorNan.floor).toBe(1);
    expect(Number.isFinite(floorNan.recommendedPower)).toBe(true);
    expect(Number.isFinite(floorNan.rewardGold)).toBe(true);

    const floorNeg = getTowerFloorConfig(-50, Number.NEGATIVE_INFINITY);
    expect(floorNeg.floor).toBe(1);

    const floorHuge = getTowerFloorConfig(9999, 10);
    expect(floorHuge.floor).toBe(TOWER_MAX_FLOORS);

    const bossBadWeek = getWeeklyBossConfig(Number.NaN);
    expect(bossBadWeek.weekIndex).toBe(1);
    expect(Number.isFinite(bossBadWeek.requiredPower)).toBe(true);

    const bossNegWeek = getWeeklyBossConfig(-12);
    expect(bossNegWeek.weekIndex).toBe(1);

    const brokenState: TrialTowerState = {
      currentFloor: Number.NaN,
      highestFloorCleared: -10,
      totalAttempts: Number.NEGATIVE_INFINITY,
      weeklyBossesDefeated: Number.NaN,
      lastDefeatedBossWeek: Number.NaN,
      leaderboard: [],
      recentRuns: [],
    };

    const floorRes = challengeTowerFloor(
      brokenState,
      { id: '', nameFa: '', nameEn: '', power: Number.NaN },
      Number.NaN,
      Number.NaN,
    );
    expect(floorRes.success).toBe(true);
    expect(Number.isFinite(floorRes.updatedState.totalAttempts)).toBe(true);
    expect(floorRes.updatedState.currentFloor).toBe(1);

    const bossRes = challengeWeeklyBoss(
      brokenState,
      { id: 'h1', nameFa: 'آزمون', nameEn: 'Test', power: Number.NEGATIVE_INFINITY },
      Number.NaN,
      -5,
      Number.POSITIVE_INFINITY,
    );
    expect(bossRes.success).toBe(true);
    expect(Number.isFinite(bossRes.boss.requiredPower)).toBe(true);

    const summary = evaluateTowerSummary(brokenState, Number.NaN, Number.NaN);
    expect(summary.progressPercent).toBe(0);
    expect(summary.nextFloor.floor).toBe(1);
    expect(summary.weeklyBossAvailable).toBe(true);
  });
});
