import { describe, expect, it } from 'vitest';
import {
  claimDailyQuestReward,
  getDailyQuestSummary,
  recordDailyQuestAction,
} from '../dailyQuestEngine';
import { createDefaultDailyQuests, evaluateActiveDailyQuests } from '../../data/dailyQuests';
import type { GameSave, PersistedDailyQuestsProgress } from '../../types/game';

const DAY_ONE = new Date('2026-06-15T10:30:00.000Z');
const DAY_ONE_KEY = '2026-06-15';
const DAY_TWO = new Date('2026-06-16T00:05:00.000Z');
const DAY_TWO_KEY = '2026-06-16';

function createTestSave(overrides: Partial<GameSave> = {}): GameSave {
  return {
    id: 'save_engine_tester',
    ownerId: 'engine_tester',
    schemaVersion: 2,
    saveRevision: 1,
    gold: 200,
    diamonds: 50,
    playerLevel: 1,
    playerXp: 0,
    questPoints: 0,
    clearedDungeons: [],
    planet: {
      id: 'planet_engine_tester',
      name: 'آسمان‌شهر',
      race: 'انسان',
      seedId: 'magic',
      selectedSeedId: 'magic',
      stage: 'primordial',
      level: 1,
      knowledgeLevel: 1,
      era: 1,
      year: 10,
      stability: 100,
      resources: {
        energy: 100,
        population: 20,
        power: 10,
        wisdom: 15,
      },
      resourceCaps: {
        energy: 5000,
        population: 5000,
        power: 5000,
        wisdom: 25000,
      },
      generationRates: {
        energy: 2,
        population: 1,
        power: 0,
        wisdom: 1,
      },
    },
    heroes: [],
    colonies: [],
    history: [],
    activityLogs: [],
    totalActions: 0,
    createdAt: '2026-06-15T00:00:00.000Z',
    updatedAt: '2026-06-15T00:00:00.000Z',
    ...overrides,
  };
}

describe('dailyQuestEngine', () => {
  describe('recordDailyQuestAction: action matching & target clamping', () => {
    it('routes battle, dungeon floor/boss, hero upgrade, settlement/building, and card swipe actions accurately and clamps progress to quest targets', () => {
      const base = createTestSave({
        dailyQuests: createDefaultDailyQuests(DAY_ONE_KEY),
      });
      const baseSnapshot = structuredClone(base);

      // 1. Dungeon floor clear -> increments battles counter & completes battlefield_conqueror
      const afterFloor = recordDailyQuestAction(base, 'dungeon_floor_clear', 1, DAY_ONE);
      expect(base).toEqual(baseSnapshot); // Pure: no input mutation
      const floorProgress = afterFloor.dailyQuestsProgress as PersistedDailyQuestsProgress;
      expect(floorProgress.dateKey).toBe(DAY_ONE_KEY);
      expect(floorProgress.dailyCounters).toEqual({ builds: 0, battles: 1, cardSwipes: 0 });

      const evalAfterFloor = evaluateActiveDailyQuests(afterFloor, { dateKey: DAY_ONE_KEY });
      const battleQuest = evalAfterFloor.find((q) => q.id === 'battlefield_conqueror')!;
      expect(battleQuest.completed).toBe(true);
      expect(battleQuest.current).toBe(battleQuest.target);

      // 2. Hero upgrade -> increments builds counter & completes civilization_growth
      const afterHeroUpgrade = recordDailyQuestAction(afterFloor, 'hero_upgrade', 1, DAY_ONE);
      const heroProgress = afterHeroUpgrade.dailyQuestsProgress as PersistedDailyQuestsProgress;
      expect(heroProgress.dailyCounters).toEqual({ builds: 1, battles: 1, cardSwipes: 0 });
      const evalAfterHero = evaluateActiveDailyQuests(afterHeroUpgrade, { dateKey: DAY_ONE_KEY });
      expect(evalAfterHero.find((q) => q.id === 'civilization_growth')?.completed).toBe(true);

      // 3. Excessive amount (999) clamps every quest current strictly at quest.target
      const afterMassiveActions = recordDailyQuestAction(
        recordDailyQuestAction(
          recordDailyQuestAction(afterHeroUpgrade, 'battle_victory', 999, DAY_ONE),
          'build_structure',
          999,
          DAY_ONE,
        ),
        'card_swipe',
        999,
        DAY_ONE,
      );

      for (const legacyQuest of afterMassiveActions.dailyQuests?.quests ?? []) {
        expect(legacyQuest.current).toBeLessThanOrEqual(legacyQuest.target);
        expect(legacyQuest.current).toBeGreaterThanOrEqual(0);
      }

      const activeAfterMassive = evaluateActiveDailyQuests(afterMassiveActions, {
        dateKey: DAY_ONE_KEY,
      });
      for (const activeQuest of activeAfterMassive) {
        expect(activeQuest.current).toBeLessThanOrEqual(activeQuest.target);
      }
    });

    it('routes dungeon_boss_clear and settlement_upgrade to matching quests while ensuring battle_defeat never completes battlefield_conqueror', () => {
      const base = createTestSave();

      // Defeat must NOT complete battlefield_conqueror
      const afterDefeat = recordDailyQuestAction(base, 'battle_defeat', 1, DAY_ONE);
      const defeatProgress = afterDefeat.dailyQuestsProgress as PersistedDailyQuestsProgress;
      expect(defeatProgress.dailyCounters).toEqual({ builds: 0, battles: 0, cardSwipes: 0 });
      expect(
        evaluateActiveDailyQuests(afterDefeat, { dateKey: DAY_ONE_KEY }).find(
          (q) => q.id === 'battlefield_conqueror',
        )?.completed,
      ).toBe(false);

      // Dungeon boss clear completes battlefield_conqueror
      const afterBoss = recordDailyQuestAction(afterDefeat, 'dungeon_boss_clear', 1, DAY_ONE);
      expect(
        evaluateActiveDailyQuests(afterBoss, { dateKey: DAY_ONE_KEY }).find(
          (q) => q.id === 'battlefield_conqueror',
        )?.completed,
      ).toBe(true);

      // Settlement upgrade completes civilization_growth
      const afterSettlement = recordDailyQuestAction(afterBoss, 'settlement_upgrade', 1, DAY_ONE);
      expect(
        evaluateActiveDailyQuests(afterSettlement, { dateKey: DAY_ONE_KEY }).find(
          (q) => q.id === 'civilization_growth',
        )?.completed,
      ).toBe(true);
    });

    it('handles negative, zero, and NaN amounts safely without decreasing progress', () => {
      const seeded = recordDailyQuestAction(createTestSave(), 'card_swipe', 3, DAY_ONE);
      const afterZero = recordDailyQuestAction(seeded, 'card_swipe', 0, DAY_ONE);
      const afterNegative = recordDailyQuestAction(afterZero, 'card_swipe', -5, DAY_ONE);
      const afterNaN = recordDailyQuestAction(afterNegative, 'card_swipe', Number.NaN, DAY_ONE);

      const progress = afterNaN.dailyQuestsProgress as PersistedDailyQuestsProgress;
      expect(progress.dailyCounters?.cardSwipes).toBe(3);
    });
  });

  describe('automatic UTC day-rollover reset before recording new progress', () => {
    it('resets previous-day counters, claimedIds, baselineClearedDungeons, and legacy quests before applying the new day action', () => {
      const dayOneDone = createTestSave({
        clearedDungeons: ['d1', 'd2'],
        dailyQuests: {
          dateKey: DAY_ONE_KEY,
          quests: createDefaultDailyQuests(DAY_ONE_KEY).quests.map((q) => ({
            ...q,
            current: q.target,
            claimed: true,
          })),
        },
        dailyQuestsProgress: {
          dateKey: DAY_ONE_KEY,
          claimedIds: ['wealth_accumulation', 'civilization_growth', 'battlefield_conqueror'],
          baselineClearedDungeons: 0,
          dailyCounters: { builds: 5, battles: 4, cardSwipes: 20 },
          updatedAt: '2026-06-15T23:59:00.000Z',
        },
      });

      const dayTwoAfterOneBuild = recordDailyQuestAction(
        dayOneDone,
        'build_structure',
        1,
        DAY_TWO,
      );

      const progress = dayTwoAfterOneBuild.dailyQuestsProgress as PersistedDailyQuestsProgress;
      expect(progress.dateKey).toBe(DAY_TWO_KEY);
      expect(progress.claimedIds).toEqual([]);
      expect(progress.baselineClearedDungeons).toBe(2);
      // Yesterday's battles & cardSwipes were reset to 0 before applying today's +1 build
      expect(progress.dailyCounters).toEqual({
        builds: 1,
        battles: 0,
        cardSwipes: 0,
      });

      // Legacy dailyQuests also rolled over cleanly with claimed=false
      expect(dayTwoAfterOneBuild.dailyQuests?.dateKey).toBe(DAY_TWO_KEY);
      expect(dayTwoAfterOneBuild.dailyQuests?.quests.every((q) => q.claimed === false)).toBe(true);

      // On day two, only civilization_growth is completed (battlefield_conqueror was reset)
      const evaluatedDayTwo = evaluateActiveDailyQuests(dayTwoAfterOneBuild, {
        dateKey: DAY_TWO_KEY,
      });
      expect(evaluatedDayTwo.find((q) => q.id === 'civilization_growth')?.completed).toBe(true);
      expect(evaluatedDayTwo.find((q) => q.id === 'civilization_growth')?.claimed).toBe(false);
      expect(evaluatedDayTwo.find((q) => q.id === 'battlefield_conqueror')?.completed).toBe(false);
      expect(evaluatedDayTwo.find((q) => q.id === 'battlefield_conqueror')?.claimed).toBe(false);
    });
  });

  describe('claimDailyQuestReward: validation & idempotency', () => {
    it('refuses to claim an incomplete quest without changing gold, diamonds, or claimedIds', () => {
      const save = createTestSave({ gold: 100, diamonds: 20 });
      const result = claimDailyQuestReward(save, 'battlefield_conqueror', { nowDate: DAY_ONE });

      expect(result.claimed).toBe(false);
      expect(result.reward).toBeNull();
      expect(result.reason).toBe('not_completed');
      expect(result.nextState).toBe(save);
      expect(result.nextState.gold).toBe(100);
      expect(result.nextState.diamonds).toBe(20);
    });

    it('awards exact rewards once for a completed quest and is strictly idempotent on duplicate claims', () => {
      const progressed = recordDailyQuestAction(
        createTestSave({ gold: 300, diamonds: 40 }),
        'battle_victory',
        1,
        DAY_ONE,
      );
      const expectedQuest = evaluateActiveDailyQuests(progressed, { dateKey: DAY_ONE_KEY }).find(
        (q) => q.id === 'battlefield_conqueror',
      )!;

      // First claim succeeds
      const firstClaim = claimDailyQuestReward(progressed, 'battlefield_conqueror', {
        nowDate: DAY_ONE,
      });
      expect(firstClaim.claimed).toBe(true);
      expect(firstClaim.reward).toEqual({
        gold: expectedQuest.rewardGold,
        diamonds: expectedQuest.rewardDiamonds,
        xp: 0,
        points: 0,
      });
      expect(firstClaim.nextState.gold).toBe(300 + expectedQuest.rewardGold);
      expect(firstClaim.nextState.diamonds).toBe(40 + expectedQuest.rewardDiamonds);
      expect(
        (firstClaim.nextState.dailyQuestsProgress as PersistedDailyQuestsProgress).claimedIds,
      ).toEqual(['battlefield_conqueror']);

      // Second claim is a safe idempotent no-op (no double reward)
      const secondClaim = claimDailyQuestReward(firstClaim.nextState, 'battlefield_conqueror', {
        nowDate: DAY_ONE,
      });
      expect(secondClaim.claimed).toBe(false);
      expect(secondClaim.reward).toBeNull();
      expect(secondClaim.reason).toBe('already_claimed');
      expect(secondClaim.nextState.gold).toBe(firstClaim.nextState.gold);
      expect(secondClaim.nextState.diamonds).toBe(firstClaim.nextState.diamonds);
    });

    it('prevents double-claiming when the quest is already recorded in extraClaimedIds (cross-tab/local cache)', () => {
      const progressed = recordDailyQuestAction(
        createTestSave({ gold: 300, diamonds: 40 }),
        'build_structure',
        1,
        DAY_ONE,
      );

      const blocked = claimDailyQuestReward(progressed, 'civilization_growth', {
        nowDate: DAY_ONE,
        extraClaimedIds: ['civilization_growth'],
      });

      expect(blocked.claimed).toBe(false);
      expect(blocked.reward).toBeNull();
      expect(blocked.reason).toBe('already_claimed');
      expect(blocked.nextState.gold).toBe(300);
      expect(blocked.nextState.diamonds).toBe(40);
    });

    it('supports idempotent claiming for unknown quest IDs and legacy DailyQuestId items', () => {
      const base = createTestSave({ gold: 100, diamonds: 10 });
      const unknown = claimDailyQuestReward(base, 'non_existent_quest', { nowDate: DAY_ONE });
      expect(unknown.claimed).toBe(false);
      expect(unknown.reward).toBeNull();
      expect(unknown.reason).toBe('not_found');

      // Pick whichever legacy quest exists on DAY_ONE and mark it completed
      const defaultLegacy = createDefaultDailyQuests(DAY_ONE_KEY);
      const targetLegacy = defaultLegacy.quests[0];
      const legacyCompletedSave = createTestSave({
        gold: 100,
        diamonds: 10,
        dailyQuests: {
          dateKey: DAY_ONE_KEY,
          quests: defaultLegacy.quests.map((q) =>
            q.id === targetLegacy.id ? { ...q, current: q.target, claimed: false } : q,
          ),
        },
      });

      const legacyFirst = claimDailyQuestReward(legacyCompletedSave, targetLegacy.id, {
        nowDate: DAY_ONE,
      });
      expect(legacyFirst.claimed).toBe(true);
      expect(legacyFirst.reward?.diamonds).toBe(targetLegacy.rewardDiamonds);
      expect(legacyFirst.nextState.diamonds).toBe(10 + targetLegacy.rewardDiamonds);

      const legacySecond = claimDailyQuestReward(legacyFirst.nextState, targetLegacy.id, {
        nowDate: DAY_ONE,
      });
      expect(legacySecond.claimed).toBe(false);
      expect(legacySecond.reward).toBeNull();
      expect(legacySecond.reason).toBe('already_claimed');
    });
  });

  describe('getDailyQuestSummary: badge counts & rollover', () => {
    it('computes completedCount, claimedCount, totalCount, and hasUnclaimedRewards accurately across lifecycle', () => {
      // 1. Fresh state -> 0 completed, 0 claimed, 3 total, badge OFF
      const fresh = createTestSave({ gold: 100 });
      expect(getDailyQuestSummary(fresh, { nowDate: DAY_ONE })).toEqual({
        completedCount: 0,
        claimedCount: 0,
        totalCount: 3,
        unclaimedCount: 0,
        hasUnclaimedRewards: false,
      });

      // 2. Complete 2 quests (battle + hero upgrade) -> 2 completed, 0 claimed, badge ON
      let progressed = recordDailyQuestAction(fresh, 'battle_victory', 1, DAY_ONE);
      progressed = recordDailyQuestAction(progressed, 'hero_upgrade', 1, DAY_ONE);
      expect(getDailyQuestSummary(progressed, { nowDate: DAY_ONE })).toEqual({
        completedCount: 2,
        claimedCount: 0,
        totalCount: 3,
        unclaimedCount: 2,
        hasUnclaimedRewards: true,
      });

      // 3. Claim 1 of the 2 -> 2 completed, 1 claimed, 1 unclaimed, badge still ON
      const afterFirstClaim = claimDailyQuestReward(progressed, 'battlefield_conqueror', {
        nowDate: DAY_ONE,
      }).nextState;
      expect(getDailyQuestSummary(afterFirstClaim, { nowDate: DAY_ONE })).toEqual({
        completedCount: 2,
        claimedCount: 1,
        totalCount: 3,
        unclaimedCount: 1,
        hasUnclaimedRewards: true,
      });

      // 4. Claim the 2nd -> 2 completed, 2 claimed, 0 unclaimed, badge OFF
      const afterSecondClaim = claimDailyQuestReward(afterFirstClaim, 'civilization_growth', {
        nowDate: DAY_ONE,
      }).nextState;
      expect(getDailyQuestSummary(afterSecondClaim, { nowDate: DAY_ONE })).toEqual({
        completedCount: 2,
        claimedCount: 2,
        totalCount: 3,
        unclaimedCount: 0,
        hasUnclaimedRewards: false,
      });

      // 5. Next UTC day rolls over automatically -> 0 completed, 0 claimed, badge OFF
      expect(getDailyQuestSummary(afterSecondClaim, { nowDate: DAY_TWO })).toEqual({
        completedCount: 0,
        claimedCount: 0,
        totalCount: 3,
        unclaimedCount: 0,
        hasUnclaimedRewards: false,
      });
    });
  });
});
