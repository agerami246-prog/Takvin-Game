import { describe, expect, it, vi } from 'vitest';

const { mockAuth, mockDoc, mockGetDoc, mockSetDoc } = vi.hoisted(() => ({
  mockAuth: { currentUser: null as { uid: string } | null },
  mockDoc: vi.fn((...segments: unknown[]) => ({ path: segments.slice(1).join('/') })),
  mockGetDoc: vi.fn(),
  mockSetDoc: vi.fn(),
}));

vi.mock('../../../firebase', () => ({
  auth: mockAuth,
  db: {},
  isFirestoreNetworkAvailable: () => true,
  isFirestoreWriteAvailable: () => true,
  getFirestoreAvailabilityState: () => 'available',
  clearFirestoreNetworkCooldown: () => undefined,
  markFirestoreNetworkFailure: () => undefined,
  markFirestoreNetworkSuccess: () => undefined,
  markFirestoreQuotaExceeded: () => undefined,
  markFirestoreQuotaRecovered: () => undefined,
  testFirestoreConnection: async () => true,
}));

vi.mock('firebase/firestore/lite', () => ({
  collection: vi.fn(),
  deleteDoc: vi.fn(),
  doc: mockDoc,
  getDoc: mockGetDoc,
  getDocs: vi.fn(),
  limit: vi.fn(),
  query: vi.fn(),
  setDoc: mockSetDoc,
  updateDoc: vi.fn(),
  where: vi.fn(),
}));

import {
  buildSanitizedSaveBundle,
  createInitialGameSave,
  CURRENT_GAME_SAVE_SCHEMA_VERSION,
  normalizeLoadedGameSave,
  reconcileOwnedPlanetsForSave,
  saveGameState,
} from '../gameService';
import { HOME_PLANET_ID } from '../../data/galaxyConquest';
import { INITIAL_DIAMONDS, INITIAL_GOLD, MAX_BATTLE_ENERGY } from '../../data/dailyQuests';
import type { GameSave, OwnedPlanetState } from '../../types/game';

describe('gameSaveIntegrity', () => {
  describe('createInitialGameSave', () => {
    it('creates a valid v2 initial save with non-negative fields and correct save_${uid} ownership', () => {
      const uid = 'player_abc_123';
      const saveId = `save_${uid}`;
      const initial = createInitialGameSave(saveId, uid, 'تکوین یک', 'magic');

      expect(initial.id).toBe(saveId);
      expect(initial.ownerId).toBe(uid);
      expect(initial.schemaVersion).toBe(CURRENT_GAME_SAVE_SCHEMA_VERSION);
      expect(initial.schemaVersion).toBe(2);
      expect(initial.saveRevision).toBe(0);
      expect(initial.gold).toBe(INITIAL_GOLD);
      expect(initial.diamonds).toBe(INITIAL_DIAMONDS);
      expect(initial.battleEnergy).toBe(MAX_BATTLE_ENERGY);
      expect(initial.planet.stability).toBe(100);
      expect(initial.planet.resources.energy).toBeGreaterThanOrEqual(0);
      expect(initial.planet.resources.population).toBeGreaterThanOrEqual(0);
      expect(initial.planet.resources.power).toBeGreaterThanOrEqual(0);
      expect(initial.planet.resources.wisdom).toBeGreaterThanOrEqual(0);
      expect(initial.clearedDungeons).toEqual([]);
      expect(initial.dungeonProgress ?? {}).toEqual({});
      expect(initial.citiesStatus).toEqual({});
      expect(initial.tutorialCompleted).toBe(false);
    });

    it('throws on invalid saveId or ownerId characters', () => {
      expect(() =>
        createInitialGameSave('save/invalid id!', 'user_1', 'سیاره', 'magic'),
      ).toThrow();
      expect(() =>
        createInitialGameSave('save_user_1', 'bad owner', 'سیاره', 'magic'),
      ).toThrow();
    });
  });

  describe('anti-tampering sanitization (normalizeLoadedGameSave & buildSanitizedSaveBundle)', () => {
    it('clamps negative, NaN, and Infinity currencies, resources, battleEnergy, stability, and progress fields to safe ranges', () => {
      const nowMs = Date.now();
      const base = createInitialGameSave('save_tamper_u1', 'tamper_u1', 'سیاره تست', 'science');

      const tamperedSave: GameSave = {
        ...base,
        gold: -9999,
        diamonds: Number.NaN,
        playerLevel: -5,
        playerXp: Number.NEGATIVE_INFINITY,
        questPoints: Number.POSITIVE_INFINITY,
        battleEnergy: 999,
        battleEnergyUpdatedAt: nowMs,
        villageSoldiers: 500,
        houseUpgradeLevel: -3,
        unlockedHellLayer: 99,
        currentHellLayer: 50,
        dungeonProgress: {
          crypt_alpha: 4,
          negative_floor: -2,
          nan_floor: Number.NaN,
          huge_floor: 999,
        },
        planet: {
          ...base.planet,
          stability: 250,
          level: -10,
          era: 0,
          year: -4,
          resources: {
            energy: -500,
            population: Number.NaN,
            power: Number.POSITIVE_INFINITY,
            wisdom: Number.NEGATIVE_INFINITY,
          },
        },
        createdAt: '2026-06-15T10:00:00.000Z',
        updatedAt: '2026-06-15T10:00:00.000Z',
      };

      const loaded = normalizeLoadedGameSave(tamperedSave);
      const { fullPayload } = buildSanitizedSaveBundle(tamperedSave);

      for (const candidate of [loaded, fullPayload]) {
        expect(candidate.gold).toBe(0);
        expect(candidate.diamonds).toBe(INITIAL_DIAMONDS);
        expect(candidate.playerLevel).toBe(1);
        expect(candidate.playerXp).toBe(0);
        expect(candidate.questPoints).toBe(0);
        expect(candidate.battleEnergy).toBeGreaterThanOrEqual(0);
        expect(candidate.battleEnergy).toBeLessThanOrEqual(20);
        expect(candidate.planet.stability).toBe(100);
        expect(candidate.planet.level).toBe(1);
        expect(candidate.planet.era).toBe(1);
        expect(candidate.planet.year).toBe(1);
        expect(candidate.planet.resources).toEqual({
          energy: 0,
          population: 0,
          power: 0,
          wisdom: 0,
        });
        expect(candidate.villageSoldiers).toBe(50);
        expect(candidate.houseUpgradeLevel).toBe(1);
        expect(candidate.unlockedHellLayer).toBe(8);
        expect(candidate.currentHellLayer).toBe(8);
        expect(candidate.dungeonProgress).toEqual({
          crypt_alpha: 4,
          huge_floor: 100,
        });
      }

      // Also verify negative battleEnergy & negative stability clamp to 0
      const lowTampered: GameSave = {
        ...base,
        gold: Number.POSITIVE_INFINITY,
        diamonds: -40,
        battleEnergy: -10,
        battleEnergyUpdatedAt: nowMs,
        planet: {
          ...base.planet,
          stability: -35,
        },
        createdAt: '2026-06-15T10:00:00.000Z',
        updatedAt: '2026-06-15T10:00:00.000Z',
      };

      const loadedLow = normalizeLoadedGameSave(lowTampered);
      const { fullPayload: bundledLow } = buildSanitizedSaveBundle(lowTampered);

      for (const candidate of [loadedLow, bundledLow]) {
        expect(candidate.gold).toBe(INITIAL_GOLD);
        expect(candidate.diamonds).toBe(0);
        expect(candidate.battleEnergy).toBe(0);
        expect(candidate.planet.stability).toBe(0);
      }
    });
  });

  describe('reconcileOwnedPlanetsForSave', () => {
    it('keeps home_planet synchronized with main save while preserving non-home colonies and initializing conquered standalone worlds', () => {
      const base = createInitialGameSave('save_empire_u1', 'empire_u1', 'سیاره مادری', 'magic');
      const save: GameSave = {
        ...base,
        conqueredPlanets: ['home', 'mars', 'moon'],
        villageSoldiers: 16,
        houseUpgradeLevel: 4,
        citiesStatus: { city_north: 'conquered' },
        planet: {
          ...base.planet,
          name: 'سیاره مادری ارتقایافته',
          level: 7,
          stability: 92,
          resources: {
            energy: 950,
            population: 620,
            power: 410,
            wisdom: 530,
          },
        },
        ownedPlanets: {
          [HOME_PLANET_ID]: {
            id: HOME_PLANET_ID,
            ownerId: 'empire_u1',
            saveId: 'save_empire_u1',
            name: 'نام قدیمی منسوخ',
            race: 'انسان',
            seedId: 'magic',
            isHome: true,
            level: 1,
            knowledgeLevel: 1,
            era: 1,
            year: 1,
            stability: 50,
            resources: { energy: 10, population: 10, power: 10, wisdom: 10 },
            resourceCaps: { energy: 5000, population: 5000, power: 5000, wisdom: 25000 },
            generationRates: { energy: 1, population: 1, power: 1, wisdom: 1 },
            villageSoldiers: 0,
            houseUpgradeLevel: 1,
            villagePlots: [],
            citiesStatus: {},
            nativeRaceSoldiers: {},
          },
        },
        createdAt: '2026-06-15T10:00:00.000Z',
        updatedAt: '2026-06-15T10:00:00.000Z',
      };

      const marsFromSubcollection: OwnedPlanetState = {
        id: 'mars',
        ownerId: 'empire_u1',
        saveId: 'save_empire_u1',
        name: 'مستعمره مریخ',
        race: 'مریخی',
        seedId: 'steampunk',
        isHome: false,
        level: 3,
        knowledgeLevel: 2,
        era: 2,
        year: 45,
        stability: 84,
        resources: { energy: 777, population: 333, power: 222, wisdom: 111 },
        resourceCaps: { energy: 5000, population: 5000, power: 5000, wisdom: 25000 },
        generationRates: { energy: 15, population: 8, power: 4, wisdom: 6 },
        villageSoldiers: 10,
        houseUpgradeLevel: 3,
        villagePlots: [],
        citiesStatus: { mars_crater: 'allied' },
        nativeRaceSoldiers: { steampunk_guard: 5 },
      };

      const reconciled = reconcileOwnedPlanetsForSave(save, {
        mars: marsFromSubcollection,
        invalid_unknown_planet: {
          ...marsFromSubcollection,
          id: 'invalid_unknown_planet',
        },
      });

      // Home planet always reflects the main save document (never stale ownedPlanets.home_planet)
      expect(reconciled[HOME_PLANET_ID].name).toBe('سیاره مادری ارتقایافته');
      expect(reconciled[HOME_PLANET_ID].level).toBe(7);
      expect(reconciled[HOME_PLANET_ID].resources).toEqual({
        energy: 950,
        population: 620,
        power: 410,
        wisdom: 530,
      });
      expect(reconciled[HOME_PLANET_ID].villageSoldiers).toBe(16);
      expect(reconciled[HOME_PLANET_ID].houseUpgradeLevel).toBe(4);
      expect(reconciled[HOME_PLANET_ID].citiesStatus).toEqual({ city_north: 'conquered' });

      // Existing non-home colony from subcollection is preserved intact
      expect(reconciled.mars).toBeDefined();
      expect(reconciled.mars.name).toBe('مستعمره مریخ');
      expect(reconciled.mars.resources).toEqual({
        energy: 777,
        population: 333,
        power: 222,
        wisdom: 111,
      });
      expect(reconciled.mars.citiesStatus).toEqual({ mars_crater: 'allied' });

      // Conquered standalone planet ('moon') without subcollection record is auto-initialized
      expect(reconciled.moon).toBeDefined();
      expect(reconciled.moon.id).toBe('moon');
      expect(reconciled.moon.isHome).toBe(false);

      // Non-standalone / unknown planet IDs are ignored
      expect(reconciled.invalid_unknown_planet).toBeUndefined();
    });
  });

  describe('legacy backup restore compatibility', () => {
    it('restores a legacy v0/v1 backup through normalizeLoadedGameSave without losing key progress', () => {
      const legacyBackup = {
        id: 'save_restore_u1',
        ownerId: 'restore_u1',
        gold: 4200,
        diamonds: 135,
        questPoints: 890,
        totalActions: 42,
        playerLevel: 9,
        playerXp: 1250,
        conqueredPlanets: ['home', 'venus'],
        clearedDungeons: ['dungeon_vault'],
        nativeCityStatuses: {
          city_old: 'allied',
          city_contested: 'allied',
        },
        citiesStatus: {
          city_contested: 'conquered',
        },
        villageSoldiers: 11,
        houseUpgradeLevel: 3,
        villagePlots: [
          {
            plotId: 'plot_a',
            kind: 'house',
            builtAt: { seconds: 1700000200, nanoseconds: 0 },
          },
        ],
        planet: {
          id: 'planet_save_restore_u1',
          name: 'کیهان کهن',
          race: 'انسان',
          seedId: 'cyberpunk',
          selectedSeedId: 'cyberpunk',
          stage: 'civilized',
          level: 8,
          knowledgeLevel: 6,
          era: 3,
          year: 312,
          stability: 91,
          resources: {
            energy: 1400,
            population: 890,
            power: 610,
            wisdom: 720,
          },
          resourceCaps: {
            energy: 5000,
            population: 5000,
            power: 5000,
            wisdom: 25000,
          },
          generationRates: {
            energy: 25,
            population: 14,
            power: 9,
            wisdom: 16,
          },
        },
        heroes: [
          {
            id: 'hero_legacy_1',
            name: 'سایرس',
            title: 'فرمانده سایبری',
            race: 'سایبورگ',
            heroClass: 'جنگجو',
            power: 450,
            age: 34,
            ability: 'موج پلاسما',
            rarity: 'legendary',
            seedId: 'cyberpunk',
            knowledgeLevelAtCreation: 5,
            createdAt: { seconds: 1700000100, nanoseconds: 0 },
          },
        ],
        colonies: [
          {
            id: 'venus',
            name: 'زهره',
            energyRateBonus: 20,
            populationRateBonus: 10,
            colonizedAt: { seconds: 1700000300, nanoseconds: 0 },
          },
        ],
        history: [
          {
            id: 'hist_1',
            year: 100,
            category: 'colonization',
            title: 'فتح زهره',
            message: 'نخستین مستعمره مداری بنیان نهاده شد.',
            isMajor: true,
            createdAt: { seconds: 1700000300, nanoseconds: 0 },
          },
        ],
        createdAt: { seconds: 1700000000, nanoseconds: 0 },
        updatedAt: { seconds: 1700010000, nanoseconds: 0 },
      } as unknown as GameSave;

      const subcollectionPlanets: Record<string, OwnedPlanetState> = {
        venus: {
          id: 'venus',
          ownerId: 'restore_u1',
          saveId: 'save_restore_u1',
          name: 'زهره ابرشهر',
          race: 'دانشمند',
          seedId: 'science',
          isHome: false,
          level: 4,
          knowledgeLevel: 3,
          era: 2,
          year: 200,
          stability: 89,
          resources: { energy: 640, population: 410, power: 180, wisdom: 390 },
          resourceCaps: { energy: 5000, population: 5000, power: 5000, wisdom: 25000 },
          generationRates: { energy: 12, population: 7, power: 3, wisdom: 9 },
          villageSoldiers: 8,
          houseUpgradeLevel: 2,
          villagePlots: [],
          citiesStatus: { venus_citadel: 'conquered' },
          nativeRaceSoldiers: {},
        },
      };

      const restored = normalizeLoadedGameSave(legacyBackup, subcollectionPlanets);

      expect(restored.schemaVersion).toBe(2);
      expect(restored.saveRevision).toBe(0);
      expect(restored.tutorialCompleted).toBe(true);
      expect(restored.gold).toBe(4200);
      expect(restored.diamonds).toBe(135);
      expect(restored.questPoints).toBe(890);
      expect(restored.playerLevel).toBe(9);
      expect(restored.playerXp).toBe(1250);
      expect(restored.createdAt).toBe('2023-11-14T22:13:20.000Z');
      expect(restored.updatedAt).toBe('2023-11-15T01:00:00.000Z');
      expect('nativeCityStatuses' in restored).toBe(false);
      expect(restored.citiesStatus).toEqual({
        city_old: 'allied',
        city_contested: 'conquered',
      });
      expect(restored.heroes).toHaveLength(1);
      expect(restored.heroes[0].name).toBe('سایرس');
      expect(restored.heroes[0].createdAt).toBe('2023-11-14T22:15:00.000Z');
      expect(restored.colonies).toHaveLength(1);
      expect(restored.history).toHaveLength(1);
      expect(restored.ownedPlanets?.[HOME_PLANET_ID]?.name).toBe('کیهان کهن');
      expect(restored.ownedPlanets?.venus?.name).toBe('زهره ابرشهر');
      expect(restored.ownedPlanets?.venus?.citiesStatus).toEqual({
        venus_citadel: 'conquered',
      });
    });
  });

  describe('saveGameState stale saveRevision recovery', () => {
    it('bumps saveRevision above remote and retries once when setDoc fails with permission-denied', async () => {
      const uid = 'recovery_u1';
      const saveId = `save_${uid}`;
      mockAuth.currentUser = { uid };
      mockGetDoc.mockReset();
      mockSetDoc.mockReset();

      // First session sync read sees an older revision (or missing doc); then concurrent tab bumps remote to 25
      mockGetDoc
        .mockResolvedValueOnce({ exists: () => false, data: () => undefined })
        .mockResolvedValueOnce({
          exists: () => true,
          data: () => ({ id: saveId, ownerId: uid, saveRevision: 25 }),
        });

      const permissionError = Object.assign(new Error('Missing or insufficient permissions.'), {
        code: 'permission-denied',
      });
      mockSetDoc
        .mockRejectedValueOnce(permissionError)
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined); // publicPlanets projection

      const save: GameSave = {
        ...createInitialGameSave(saveId, uid, 'ایران‌شهر', 'magic'),
        saveRevision: 2,
        createdAt: '2026-06-15T10:00:00.000Z',
        updatedAt: '2026-06-15T10:00:00.000Z',
      };

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      await saveGameState(save, { immediate: true });
      consoleErrorSpy.mockRestore();
      mockAuth.currentUser = null;

      const gameSaveWrites = mockSetDoc.mock.calls.filter(
        (call) => (call[0] as { path?: string })?.path === `gameSaves/${saveId}`,
      );
      expect(gameSaveWrites).toHaveLength(2);
      expect((gameSaveWrites[0][1] as { saveRevision: number }).saveRevision).toBe(3);
      expect((gameSaveWrites[1][1] as { saveRevision: number }).saveRevision).toBe(26);
    });

    it('does not retry permission-denied when remote ownerId mismatches', async () => {
      const uid = 'mismatch_u1';
      const saveId = `save_${uid}`;
      mockAuth.currentUser = { uid };
      mockGetDoc.mockReset();
      mockSetDoc.mockReset();

      mockGetDoc
        .mockResolvedValueOnce({ exists: () => false, data: () => undefined })
        .mockResolvedValueOnce({
          exists: () => true,
          data: () => ({ id: saveId, ownerId: 'other_user', saveRevision: 99 }),
        });

      const permissionError = Object.assign(new Error('Missing or insufficient permissions.'), {
        code: 'permission-denied',
      });
      mockSetDoc.mockRejectedValueOnce(permissionError);

      const save: GameSave = {
        ...createInitialGameSave(saveId, uid, 'تست مالکیت', 'magic'),
        saveRevision: 1,
        createdAt: '2026-06-15T10:00:00.000Z',
        updatedAt: '2026-06-15T10:00:00.000Z',
      };

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      await saveGameState(save, { immediate: true });
      consoleErrorSpy.mockRestore();
      mockAuth.currentUser = null;

      const gameSaveWrites = mockSetDoc.mock.calls.filter(
        (call) => (call[0] as { path?: string })?.path === `gameSaves/${saveId}`,
      );
      expect(gameSaveWrites).toHaveLength(1);
    });
  });
});
