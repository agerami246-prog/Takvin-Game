import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createDefaultDailyQuests,
  evaluateActiveDailyQuests,
  getTodayDateKey,
  getTodayUtcDateKey,
  hasClaimableActiveDailyQuest,
  incrementDailyQuestCounter,
} from '../dailyQuests';
import type { GameSave } from '../../types/game';

function createBaseSave(overrides: Partial<GameSave> = {}): GameSave {
  return {
    id: 'save_quest_tester',
    ownerId: 'quest_tester',
    schemaVersion: 2,
    saveRevision: 1,
    gold: 100,
    diamonds: 50,
    clearedDungeons: [],
    planet: {
      id: 'planet_save_quest_tester',
      name: 'آزمایشگاه',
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

describe('dailyQuests', () => {
  describe('UTC date key consistency', () => {
    it('returns identical UTC YYYY-MM-DD keys from getTodayUtcDateKey and getTodayDateKey across boundaries', () => {
      const timestamps = [
        new Date('2026-06-15T00:00:01.000Z'),
        new Date('2026-06-15T23:59:59.999Z'),
        new Date('2026-12-31T23:30:00.000Z'),
        new Date('2027-01-01T00:00:00.000Z'),
      ];

      expect(getTodayUtcDateKey(timestamps[0])).toBe('2026-06-15');
      expect(getTodayUtcDateKey(timestamps[1])).toBe('2026-06-15');
      expect(getTodayUtcDateKey(timestamps[2])).toBe('2026-12-31');
      expect(getTodayUtcDateKey(timestamps[3])).toBe('2027-01-01');

      for (const dt of timestamps) {
        expect(getTodayDateKey(dt)).toBe(getTodayUtcDateKey(dt));
      }

      // Invalid Date falls back safely to a valid YYYY-MM-DD key
      expect(getTodayUtcDateKey(new Date(Number.NaN))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  describe('incrementDailyQuestCounter and UTC day rollover', () => {
    it('accurately increments builds, battles, and cardSwipes on the same UTC day while preserving claimedIds', () => {
      const dayOneMorning = new Date('2026-06-15T08:00:00.000Z');
      const dayOneEvening = new Date('2026-06-15T21:30:00.000Z');

      let progress = incrementDailyQuestCounter(
        {
          clearedDungeons: ['dungeon_1'],
          dailyQuestsProgress: {
            dateKey: '2026-06-15',
            claimedIds: ['wealth_accumulation'],
            baselineClearedDungeons: 1,
            updatedAt: '2026-06-15T07:00:00.000Z',
          },
        },
        'builds',
        1,
        dayOneMorning,
      );

      progress = incrementDailyQuestCounter(
        { clearedDungeons: ['dungeon_1'], dailyQuestsProgress: progress },
        'battles',
        2,
        dayOneMorning,
      );

      progress = incrementDailyQuestCounter(
        { clearedDungeons: ['dungeon_1'], dailyQuestsProgress: progress },
        'cardSwipes',
        6,
        dayOneEvening,
      );

      expect(progress.dateKey).toBe('2026-06-15');
      expect(progress.claimedIds).toEqual(['wealth_accumulation']);
      expect(progress.baselineClearedDungeons).toBe(1);
      expect(progress.dailyCounters).toEqual({
        builds: 1,
        battles: 2,
        cardSwipes: 6,
      });
      expect(progress.updatedAt).toBe('2026-06-15T21:30:00.000Z');
    });

    it('resets counters and claimedIds cleanly when UTC date rolls over to the next day', () => {
      const dayOne = new Date('2026-06-15T23:55:00.000Z');
      const dayTwo = new Date('2026-06-16T00:05:00.000Z');

      const dayOneProgress = {
        dateKey: '2026-06-15',
        claimedIds: ['wealth_accumulation', 'civilization_growth'],
        baselineClearedDungeons: 1,
        dailyCounters: { builds: 4, battles: 3, cardSwipes: 12 },
        updatedAt: dayOne.toISOString(),
      };

      const rolledOver = incrementDailyQuestCounter(
        {
          clearedDungeons: ['dungeon_1', 'dungeon_2', 'dungeon_3'],
          dailyQuestsProgress: dayOneProgress,
        },
        'cardSwipes',
        1,
        dayTwo,
      );

      expect(rolledOver.dateKey).toBe('2026-06-16');
      expect(rolledOver.claimedIds).toEqual([]);
      expect(rolledOver.baselineClearedDungeons).toBe(3);
      expect(rolledOver.dailyCounters).toEqual({
        builds: 0,
        battles: 0,
        cardSwipes: 1,
      });
      expect(rolledOver.updatedAt).toBe('2026-06-16T00:05:00.000Z');
    });
  });

  describe('evaluateActiveDailyQuests & hasClaimableActiveDailyQuest (red-dot regression)', () => {
    const DATE_KEY = '2026-05-15';

    it('evaluates all 3 active quests accurately and turns off hasClaimableActiveDailyQuest once claimed', () => {
      // 1. Fresh state: nothing completed, no red dot
      const freshSave = createBaseSave({
        gold: 200,
        dailyQuestsProgress: {
          dateKey: DATE_KEY,
          claimedIds: [],
          baselineClearedDungeons: 0,
          dailyCounters: { builds: 0, battles: 0, cardSwipes: 0 },
          updatedAt: `${DATE_KEY}T06:00:00.000Z`,
        },
      });

      const initialQuests = evaluateActiveDailyQuests(freshSave, { dateKey: DATE_KEY });
      expect(initialQuests).toHaveLength(3);
      expect(initialQuests.map((q) => q.id)).toEqual([
        'wealth_accumulation',
        'civilization_growth',
        'battlefield_conqueror',
      ]);
      expect(initialQuests.every((q) => !q.completed && !q.claimed)).toBe(true);
      expect(hasClaimableActiveDailyQuest(freshSave, { dateKey: DATE_KEY })).toBe(false);

      // 2. Defeat battle log must NOT complete battlefield_conqueror
      const saveWithDefeatLog = createBaseSave({
        ...freshSave,
        activityLogs: [
          {
            id: 'battle_defeat_1',
            kind: 'battle',
            title: 'شکست در کلسیوم',
            year: 11,
            createdAt: `${DATE_KEY}T07:00:00.000Z`,
          },
        ],
      });
      const afterDefeat = evaluateActiveDailyQuests(saveWithDefeatLog, { dateKey: DATE_KEY });
      expect(afterDefeat.find((q) => q.id === 'battlefield_conqueror')?.completed).toBe(false);
      expect(hasClaimableActiveDailyQuest(saveWithDefeatLog, { dateKey: DATE_KEY })).toBe(false);

      // 3. Complete all 3 quests (gold >= target, builds >= 1, battles >= 1) -> red dot ON
      const goldTarget = initialQuests.find((q) => q.id === 'wealth_accumulation')!.target;
      const completedSave = createBaseSave({
        gold: goldTarget + 500,
        dailyQuestsProgress: {
          dateKey: DATE_KEY,
          claimedIds: [],
          baselineClearedDungeons: 0,
          dailyCounters: { builds: 1, battles: 1, cardSwipes: 0 },
          updatedAt: `${DATE_KEY}T10:00:00.000Z`,
        },
      });

      const evaluatedCompleted = evaluateActiveDailyQuests(completedSave, { dateKey: DATE_KEY });
      expect(evaluatedCompleted.every((q) => q.completed && !q.claimed)).toBe(true);
      expect(hasClaimableActiveDailyQuest(completedSave, { dateKey: DATE_KEY })).toBe(true);

      // 4. Claiming 2 out of 3 still leaves 1 claimable (red dot ON)
      const partiallyClaimedSave = createBaseSave({
        ...completedSave,
        dailyQuestsProgress: {
          dateKey: DATE_KEY,
          claimedIds: ['wealth_accumulation', 'civilization_growth'],
          baselineClearedDungeons: 0,
          dailyCounters: { builds: 1, battles: 1, cardSwipes: 0 },
          updatedAt: `${DATE_KEY}T11:00:00.000Z`,
        },
      });
      expect(hasClaimableActiveDailyQuest(partiallyClaimedSave, { dateKey: DATE_KEY })).toBe(true);

      // 5. Claiming all 3 turns off hasClaimableActiveDailyQuest definitively (red dot OFF)
      const allClaimedSave = createBaseSave({
        ...completedSave,
        dailyQuestsProgress: {
          dateKey: DATE_KEY,
          claimedIds: ['wealth_accumulation', 'civilization_growth', 'battlefield_conqueror'],
          baselineClearedDungeons: 0,
          dailyCounters: { builds: 1, battles: 1, cardSwipes: 0 },
          updatedAt: `${DATE_KEY}T11:30:00.000Z`,
        },
      });

      const evaluatedAllClaimed = evaluateActiveDailyQuests(allClaimedSave, {
        dateKey: DATE_KEY,
      });
      expect(evaluatedAllClaimed.every((q) => q.completed && q.claimed)).toBe(true);
      expect(hasClaimableActiveDailyQuest(allClaimedSave, { dateKey: DATE_KEY })).toBe(false);
    });

    it('also completes civilization_growth by population milestone and battlefield_conqueror by newly cleared dungeon', () => {
      const baselineSave = createBaseSave({
        gold: 50,
        clearedDungeons: ['d1'],
        dailyQuestsProgress: {
          dateKey: DATE_KEY,
          claimedIds: [],
          baselineClearedDungeons: 1,
          dailyCounters: { builds: 0, battles: 0, cardSwipes: 0 },
          updatedAt: `${DATE_KEY}T08:00:00.000Z`,
        },
      });
      const baseEval = evaluateActiveDailyQuests(baselineSave, { dateKey: DATE_KEY });
      const popTarget = baseEval.find((q) => q.id === 'civilization_growth')!.target;

      const progressedSave = createBaseSave({
        ...baselineSave,
        clearedDungeons: ['d1', 'd2'],
        planet: {
          ...baselineSave.planet,
          resources: {
            ...baselineSave.planet.resources,
            population: popTarget,
          },
        },
      });

      const evalAfter = evaluateActiveDailyQuests(progressedSave, { dateKey: DATE_KEY });
      expect(evalAfter.find((q) => q.id === 'wealth_accumulation')?.completed).toBe(false);
      expect(evalAfter.find((q) => q.id === 'civilization_growth')?.completed).toBe(true);
      expect(evalAfter.find((q) => q.id === 'battlefield_conqueror')?.completed).toBe(true);
      expect(hasClaimableActiveDailyQuest(progressedSave, { dateKey: DATE_KEY })).toBe(true);
    });
  });

  describe('unsigned seed bit-shift safety on high-bit (bit 31) dates', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('never throws or yields undefined/NaN on 2026-06-15 and other dates via vi.setSystemTime', () => {
      vi.useFakeTimers();

      const challengingTimestamps = [
        '2026-06-15T12:00:00.000Z',
        '2026-06-16T00:00:00.000Z',
        '2026-01-01T00:00:00.000Z',
        '2026-03-21T08:30:00.000Z',
        '2026-07-04T18:45:00.000Z',
        '2026-09-23T23:59:59.000Z',
        '2026-12-31T23:59:59.000Z',
      ];

      for (const isoTimestamp of challengingTimestamps) {
        vi.setSystemTime(new Date(isoTimestamp));
        const save = createBaseSave({
          gold: 100,
          updatedAt: isoTimestamp,
        });

        const quests = evaluateActiveDailyQuests(save);
        expect(quests).toHaveLength(3);

        for (const quest of quests) {
          expect(typeof quest.target).toBe('number');
          expect(Number.isFinite(quest.target)).toBe(true);
          expect(quest.target).toBeGreaterThan(0);

          expect(typeof quest.current).toBe('number');
          expect(Number.isFinite(quest.current)).toBe(true);
          expect(quest.current).toBeGreaterThanOrEqual(0);
          expect(quest.current).toBeLessThanOrEqual(quest.target);

          expect(typeof quest.rewardGold).toBe('number');
          expect(Number.isFinite(quest.rewardGold)).toBe(true);
          expect(quest.rewardGold).toBeGreaterThan(0);

          expect(typeof quest.rewardDiamonds).toBe('number');
          expect(Number.isFinite(quest.rewardDiamonds)).toBe(true);
          expect(quest.rewardDiamonds).toBeGreaterThan(0);

          expect(quest.progressLabel).toBeTruthy();
          expect(quest.description).toBeTruthy();
          expect(quest.progressLabel).not.toContain('undefined');
          expect(quest.progressLabel).not.toContain('NaN');
        }

        const claimable = hasClaimableActiveDailyQuest(save);
        expect(typeof claimable).toBe('boolean');
        expect(claimable).toBe(false);

        const defaultState = createDefaultDailyQuests();
        expect(defaultState.quests).toHaveLength(3);
        for (const item of defaultState.quests) {
          expect(item).toBeDefined();
          expect(Number.isFinite(item.target)).toBe(true);
          expect(item.target).toBeGreaterThan(0);
          expect(Number.isFinite(item.current)).toBe(true);
          expect(item.current).toBeGreaterThanOrEqual(0);
        }
      }
    });

    it('produces valid targets, currents, and rewards across every single day of 2026', () => {
      const save = createBaseSave({ gold: 500 });
      const startMs = Date.UTC(2026, 0, 1);

      for (let dayOffset = 0; dayOffset < 365; dayOffset += 1) {
        const dateKey = new Date(startMs + dayOffset * 86_400_000).toISOString().slice(0, 10);
        const quests = evaluateActiveDailyQuests(save, { dateKey });
        expect(quests).toHaveLength(3);

        for (const quest of quests) {
          expect(Number.isFinite(quest.target)).toBe(true);
          expect(quest.target).toBeGreaterThan(0);
          expect(Number.isFinite(quest.current)).toBe(true);
          expect(quest.current).toBeGreaterThanOrEqual(0);
          expect(quest.current).toBeLessThanOrEqual(quest.target);
          expect(quest.rewardGold).toBeGreaterThanOrEqual(250);
          expect(quest.rewardDiamonds).toBeGreaterThanOrEqual(5);
        }

        expect(typeof hasClaimableActiveDailyQuest(save, { dateKey })).toBe('boolean');

        const legacyDaily = createDefaultDailyQuests(dateKey, save.planet.resources);
        expect(legacyDaily.quests).toHaveLength(3);
        for (const item of legacyDaily.quests) {
          expect(item.id).toBeTruthy();
          expect(Number.isFinite(item.target)).toBe(true);
          expect(Number.isFinite(item.current)).toBe(true);
        }
      }
    });
  });
});
