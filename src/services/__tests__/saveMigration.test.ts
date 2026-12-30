import { describe, expect, it } from 'vitest';
import {
  CURRENT_GAME_SAVE_SCHEMA_VERSION,
  mergeNativeCityStatuses,
  migrateGameSave,
  normalizeStoreCoupon,
  tryParseIsoTimestamp,
} from '../saveMigration';
import { HOME_PLANET_ID } from '../../data/galaxyConquest';

const FIXED_NOW_ISO = '2026-06-15T14:30:00.000Z';
const FIXED_TODAY_KEY = '2026-06-15';

function buildLegacyV0Save(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'save_legacy_user',
    ownerId: 'legacy_user',
    gold: 2400,
    diamonds: 85,
    questPoints: 320,
    totalActions: 7,
    clearedDungeons: ['dungeon_crypt'],
    planet: {
      id: 'planet_save_legacy_user',
      name: 'آریازمین',
      race: 'انسان',
      seedId: 'magic',
      selectedSeedId: 'magic',
      stage: 'living',
      level: 4,
      knowledgeLevel: 3,
      era: 2,
      year: 145,
      stability: 88,
      resources: {
        energy: 420,
        population: 310,
        power: 190,
        wisdom: 260,
      },
      resourceCaps: {
        energy: 5000,
        population: 5000,
        power: 5000,
        wisdom: 25000,
      },
      generationRates: {
        energy: 12,
        population: 6,
        power: 4,
        wisdom: 8,
      },
    },
    heroes: [
      {
        id: 'hero_1',
        name: 'آرش',
        title: 'نگهبان',
        race: 'انسان',
        heroClass: 'محافظ',
        power: 120,
        age: 26,
        ability: 'سپر نور',
        rarity: 'rare',
        seedId: 'magic',
        knowledgeLevelAtCreation: 2,
        createdAt: { seconds: 1700000100, nanoseconds: 0 },
      },
    ],
    colonies: [],
    history: [],
    activityLogs: [],
    createdAt: { seconds: 1700000000, nanoseconds: 0 },
    updatedAt: { seconds: 1700003600, nanoseconds: 500_000_000 },
    ...overrides,
  };
}

describe('saveMigration', () => {
  describe('v0 -> v2 migration', () => {
    it('migrates legacy v0 save with Firestore Timestamps to v2 and infers tutorialCompleted when totalActions >= 5', () => {
      const legacyV0 = buildLegacyV0Save({ totalActions: 5 });
      const originalSnapshot = structuredClone(legacyV0);

      const result = migrateGameSave(legacyV0, { nowIso: FIXED_NOW_ISO });

      expect(result.fromVersion).toBe(0);
      expect(result.toVersion).toBe(CURRENT_GAME_SAVE_SCHEMA_VERSION);
      expect(result.migrated).toBe(true);
      expect(result.appliedSteps).toEqual(['v0->v1', 'v1->v2']);

      expect(result.save.schemaVersion).toBe(2);
      expect(result.save.saveRevision).toBe(0);
      expect(result.save.tutorialCompleted).toBe(true);
      expect(result.save.createdAt).toBe('2023-11-14T22:13:20.000Z');
      expect(result.save.updatedAt).toBe('2023-11-14T23:13:20.500Z');
      expect(result.save.heroes[0].createdAt).toBe('2023-11-14T22:15:00.000Z');
      expect(result.save.questPoints).toBe(320);

      // Must not mutate the input object
      expect(legacyV0).toEqual(originalSnapshot);
    });

    it('sets tutorialCompleted to false for v0 save with totalActions < 5 and respects explicit false', () => {
      const newPlayerV0 = buildLegacyV0Save({ totalActions: 4 });
      const resNew = migrateGameSave(newPlayerV0, { nowIso: FIXED_NOW_ISO });
      expect(resNew.save.tutorialCompleted).toBe(false);

      const explicitFalseV0 = buildLegacyV0Save({
        totalActions: 25,
        tutorialCompleted: false,
      });
      const resExplicit = migrateGameSave(explicitFalseV0, { nowIso: FIXED_NOW_ISO });
      expect(resExplicit.save.tutorialCompleted).toBe(false);
    });

    it('parses Firestore Timestamp objects exposing toDate() as well as _seconds/_nanoseconds', () => {
      const withToDate = {
        toDate: () => new Date('2025-04-20T09:15:30.000Z'),
      };
      const withUnderscoreSeconds = {
        _seconds: 1700000000,
        _nanoseconds: 250_000_000,
      };

      expect(tryParseIsoTimestamp(withToDate)).toBe('2025-04-20T09:15:30.000Z');
      expect(tryParseIsoTimestamp(withUnderscoreSeconds)).toBe('2023-11-14T22:13:20.250Z');
    });
  });

  describe('citiesStatus & nativeCityStatuses lossless merging', () => {
    it('merges nativeCityStatuses, citiesStatus, and ownedPlanets.home_planet.citiesStatus deterministically without data loss', () => {
      const v1Save = buildLegacyV0Save({
        schemaVersion: 1,
        nativeCityStatuses: {
          city_alpha: 'allied',
          city_legacy_only: 'allied',
          city_invalid: 'neutral',
        },
        citiesStatus: {
          city_alpha: 'conquered',
          city_beta: 'allied',
        },
        ownedPlanets: {
          [HOME_PLANET_ID]: {
            id: HOME_PLANET_ID,
            ownerId: 'legacy_user',
            saveId: 'save_legacy_user',
            name: 'آریازمین',
            race: 'انسان',
            seedId: 'magic',
            isHome: true,
            level: 4,
            knowledgeLevel: 3,
            era: 2,
            year: 145,
            stability: 88,
            resources: { energy: 420, population: 310, power: 190, wisdom: 260 },
            resourceCaps: { energy: 5000, population: 5000, power: 5000, wisdom: 25000 },
            generationRates: { energy: 12, population: 6, power: 4, wisdom: 8 },
            villageSoldiers: 12,
            houseUpgradeLevel: 4,
            villagePlots: [],
            citiesStatus: {
              city_beta: 'conquered',
              city_home_only: 'conquered',
            },
            nativeRaceSoldiers: {},
            colonizedAt: { seconds: 1700000000, nanoseconds: 0 },
            updatedAt: { seconds: 1700003600, nanoseconds: 0 },
          },
        },
      });

      const result = migrateGameSave(v1Save, { nowIso: FIXED_NOW_ISO });

      expect(result.appliedSteps).toEqual(['v1->v2']);
      expect('nativeCityStatuses' in result.save).toBe(false);

      // Canonical citiesStatus ('conquered') overrides legacy nativeCityStatuses ('allied'),
      // while legacy-only entries are preserved and invalid statuses dropped.
      expect(result.save.citiesStatus).toEqual({
        city_alpha: 'conquered',
        city_legacy_only: 'allied',
        city_beta: 'allied',
      });

      // Home planet citiesStatus merges all three sources without data loss,
      // and home_planet 'conquered' overrides root 'allied' on city_beta.
      expect(result.save.ownedPlanets?.[HOME_PLANET_ID]?.citiesStatus).toEqual({
        city_alpha: 'conquered',
        city_legacy_only: 'allied',
        city_beta: 'conquered',
        city_home_only: 'conquered',
      });
    });

    it('ignores invalid status values and sanitizes city keys in mergeNativeCityStatuses', () => {
      const merged = mergeNativeCityStatuses(
        { 'city_1': 'conquered', 'bad_status': 'enemy' },
        { 'city_1': 'allied', 'city_2': 'allied', '   ': 'conquered' },
      );

      expect(merged).toEqual({
        city_1: 'conquered',
        city_2: 'allied',
      });
    });
  });

  describe('v1 -> v2 home_planet village progress preservation', () => {
    it('preserves village progress and normalizes timestamps on ownedPlanets.home_planet during v1 -> v2 migration', () => {
      const v1Save = buildLegacyV0Save({
        schemaVersion: 1,
        villageSoldiers: 14,
        houseUpgradeLevel: 5,
        villagePlots: [
          {
            plotId: 'plot_1',
            kind: 'barracks',
            builtAt: { seconds: 1700001000, nanoseconds: 0 },
          },
        ],
        ownedPlanets: {
          [HOME_PLANET_ID]: {
            id: HOME_PLANET_ID,
            ownerId: 'legacy_user',
            saveId: 'save_legacy_user',
            name: 'آریازمین',
            race: 'انسان',
            seedId: 'magic',
            isHome: true,
            level: 5,
            knowledgeLevel: 4,
            era: 2,
            year: 200,
            stability: 95,
            resources: { energy: 800, population: 500, power: 250, wisdom: 400 },
            resourceCaps: { energy: 5000, population: 5000, power: 5000, wisdom: 25000 },
            generationRates: { energy: 20, population: 10, power: 5, wisdom: 12 },
            villageSoldiers: 22,
            houseUpgradeLevel: 7,
            villagePlots: [
              { plotId: 'plot_home_1', kind: 'house', builtAt: '2025-05-01T10:00:00.000Z' },
              { plotId: 'plot_home_2', kind: 'lab', builtAt: '2025-05-02T10:00:00.000Z' },
            ],
            citiesStatus: { city_sun: 'allied' },
            nativeRaceSoldiers: { human: 9 },
            colonizedAt: { seconds: 1700000000, nanoseconds: 0 },
            updatedAt: { seconds: 1700005000, nanoseconds: 0 },
          },
        },
      });

      const result = migrateGameSave(v1Save, { nowIso: FIXED_NOW_ISO });
      const migratedHome = result.save.ownedPlanets?.[HOME_PLANET_ID];

      expect(result.appliedSteps).toEqual(['v1->v2']);
      expect(result.save.villagePlots?.[0].builtAt).toBe('2023-11-14T22:30:00.000Z');
      expect(migratedHome).toBeDefined();
      expect(migratedHome?.villageSoldiers).toBe(22);
      expect(migratedHome?.houseUpgradeLevel).toBe(7);
      expect(migratedHome?.villagePlots).toHaveLength(2);
      expect(migratedHome?.nativeRaceSoldiers).toEqual({ human: 9 });
      expect(migratedHome?.colonizedAt).toBe('2023-11-14T22:13:20.000Z');
      expect(migratedHome?.updatedAt).toBe('2023-11-14T23:36:40.000Z');
    });
  });

  describe('dailyQuests counters migration', () => {
    it('transfers today counters from dailyQuests to dailyQuestsProgress.dailyCounters without losing claimedIds or questPoints', () => {
      const v1Save = buildLegacyV0Save({
        schemaVersion: 1,
        questPoints: 740,
        clearedDungeons: ['d1', 'd2'],
        dailyQuests: {
          dateKey: FIXED_TODAY_KEY,
          quests: [
            {
              id: 'build_structure',
              title: 'توسعه دهکده',
              description: '',
              current: 2,
              target: 1,
              rewardDiamonds: 8,
              rewardResourceKey: 'energy',
              rewardResourceAmount: 200,
              claimed: false,
            },
            {
              id: 'play_battle',
              title: 'نبرد',
              description: '',
              current: 3,
              target: 1,
              rewardDiamonds: 6,
              rewardResourceKey: 'wisdom',
              rewardResourceAmount: 80,
              claimed: false,
            },
            {
              id: 'swipe_cards',
              title: 'کارت بزن',
              description: '',
              current: 8,
              target: 10,
              rewardDiamonds: 5,
              rewardResourceKey: 'energy',
              rewardResourceAmount: 150,
              claimed: false,
            },
          ],
        },
        dailyQuestsProgress: {
          dateKey: FIXED_TODAY_KEY,
          claimedIds: ['wealth_accumulation'],
          baselineClearedDungeons: 1,
          updatedAt: '2026-06-15T09:00:00.000Z',
        },
      });

      const result = migrateGameSave(v1Save, { nowIso: FIXED_NOW_ISO });
      const progress = result.save.dailyQuestsProgress as {
        dateKey: string;
        claimedIds: string[];
        baselineClearedDungeons: number;
        dailyCounters?: { builds: number; battles: number; cardSwipes: number };
      };

      expect(result.save.questPoints).toBe(740);
      expect(progress).toBeDefined();
      expect(progress.dateKey).toBe(FIXED_TODAY_KEY);
      expect(progress.claimedIds).toEqual(['wealth_accumulation']);
      expect(progress.baselineClearedDungeons).toBe(1);
      expect(progress.dailyCounters).toEqual({
        builds: 2,
        battles: 3,
        cardSwipes: 8,
      });
    });

    it('derives today counters from activityLogs (excluding defeat logs) when dailyQuestsProgress was absent', () => {
      const v0Save = buildLegacyV0Save({
        clearedDungeons: ['d1', 'd2', 'd3'],
        activityLogs: [
          {
            id: 'log_build_1',
            kind: 'build',
            title: 'ساخت خانه',
            year: 10,
            createdAt: `${FIXED_TODAY_KEY}T08:10:00.000Z`,
          },
          {
            id: 'log_battle_win_1',
            kind: 'battle',
            title: 'پیروزی نبرد',
            year: 11,
            createdAt: `${FIXED_TODAY_KEY}T09:00:00.000Z`,
          },
          {
            id: 'log_battle_defeat_2',
            kind: 'battle',
            title: 'شکست نبرد',
            year: 12,
            createdAt: `${FIXED_TODAY_KEY}T09:15:00.000Z`,
          },
          {
            id: 'log_card_1',
            kind: 'card',
            title: 'تصمیم کارت',
            year: 13,
            createdAt: `${FIXED_TODAY_KEY}T10:00:00.000Z`,
          },
          {
            id: 'log_old_day',
            kind: 'build',
            title: 'ساخت دیروز',
            year: 9,
            createdAt: '2026-06-14T23:59:00.000Z',
          },
        ],
      });

      const result = migrateGameSave(v0Save, { nowIso: FIXED_NOW_ISO });
      const progress = result.save.dailyQuestsProgress as {
        dateKey: string;
        claimedIds: string[];
        baselineClearedDungeons: number;
        dailyCounters?: { builds: number; battles: number; cardSwipes: number };
      };

      expect(progress).toBeDefined();
      expect(progress.dateKey).toBe(FIXED_TODAY_KEY);
      expect(progress.claimedIds).toEqual([]);
      expect(progress.baselineClearedDungeons).toBe(3);
      expect(progress.dailyCounters).toEqual({
        builds: 1,
        battles: 1,
        cardSwipes: 1,
      });
    });
  });

  describe('dungeonProgress handling, forward compatibility, and coupon normalization', () => {
    it('preserves empty object {} or valid dungeonProgress entries safely without crashing when undefined', () => {
      const withEmpty = migrateGameSave(buildLegacyV0Save({ dungeonProgress: {} }), {
        nowIso: FIXED_NOW_ISO,
      });
      expect(withEmpty.save.dungeonProgress).toEqual({});

      const withUndefined = migrateGameSave(buildLegacyV0Save({ dungeonProgress: undefined }), {
        nowIso: FIXED_NOW_ISO,
      });
      expect(withUndefined.save.dungeonProgress ?? {}).toEqual({});

      const withFloors = migrateGameSave(
        buildLegacyV0Save({ dungeonProgress: { dungeon_crypt: 3 } }),
        { nowIso: FIXED_NOW_ISO },
      );
      expect(withFloors.save.dungeonProgress).toEqual({ dungeon_crypt: 3 });
    });

    it('preserves future schemaVersion (> current) without downgrading', () => {
      const futureSave = buildLegacyV0Save({ schemaVersion: 9 });
      const result = migrateGameSave(futureSave, { nowIso: FIXED_NOW_ISO });

      expect(result.fromVersion).toBe(9);
      expect(result.toVersion).toBe(9);
      expect(result.migrated).toBe(false);
      expect(result.appliedSteps).toEqual([]);
      expect(result.save.schemaVersion).toBe(9);
    });

    it('normalizes legacy StoreCoupon timestamps cleanly', () => {
      const coupon = normalizeStoreCoupon(
        {
          code: 'TAKVIN-50',
          ownerId: 'u1',
          saveId: 'save_u1',
          discountPercent: 50,
          rankTitle: 'امپراتور',
          isUsed: false,
          createdAt: { seconds: 1700000000, nanoseconds: 0 },
        },
        undefined,
        FIXED_NOW_ISO,
      );

      expect(coupon.createdAt).toBe('2023-11-14T22:13:20.000Z');
      expect(coupon.discountPercent).toBe(50);
    });
  });

  describe('idempotency', () => {
    it('produces migrated: false and 100% identical output when migrateGameSave is run twice consecutively', () => {
      const legacyV0 = buildLegacyV0Save({
        nativeCityStatuses: { city_east: 'allied', city_west: 'conquered' },
        citiesStatus: { city_east: 'conquered' },
        dailyQuests: {
          dateKey: FIXED_TODAY_KEY,
          quests: [
            {
              id: 'build_structure',
              title: 'ساخت',
              description: '',
              current: 1,
              target: 1,
              rewardDiamonds: 8,
              rewardResourceKey: 'energy',
              rewardResourceAmount: 200,
              claimed: false,
            },
          ],
        },
        dungeonProgress: {},
      });

      const firstPass = migrateGameSave(legacyV0, { nowIso: FIXED_NOW_ISO });
      expect(firstPass.migrated).toBe(true);
      expect(firstPass.toVersion).toBe(2);

      const secondPass = migrateGameSave(firstPass.save, { nowIso: FIXED_NOW_ISO });
      expect(secondPass.migrated).toBe(false);
      expect(secondPass.fromVersion).toBe(2);
      expect(secondPass.toVersion).toBe(2);
      expect(secondPass.appliedSteps).toEqual([]);
      expect(secondPass.save).toEqual(firstPass.save);
    });
  });
});
