import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../firebase', () => ({
  auth: { currentUser: null },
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
  doc: vi.fn(),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  limit: vi.fn(),
  query: vi.fn(),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn(),
}));

import {
  buildSanitizedSaveBundle,
  createInitialGameSave,
  normalizeLoadedGameSave,
} from '../../services/gameService';
import {
  collectExtendedLocalModulesBundle,
  hydrateExtendedLocalModulesBundle,
  isAllowedExtendedModuleKey,
  isExcludedCacheOrQueueKey,
  sanitizeExtendedLocalModulesBundle,
} from '../extendedLocalModulesBundleEngine';
import {
  buildFullSignedBackupFile,
  exportSignedBackupString,
  serializeFullSignedBackupFile,
  verifyFullSignedBackupInput,
  verifySignedBackupString,
} from '../saveSecurityAndServerSyncEngine';
import {
  BARRACKS_SOLDIER_ENERGY_COST,
  BARRACKS_SOLDIER_GOLD_COST,
  computeBarracksTrainQuote,
} from '../dungeonSquadPrepEngine';
import type { GameSave } from '../../types/game';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('saveBackupIntegrityAndBarracksRebalance (P0 v1.0 Sprint)', () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: memoryStorage });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('1. buildSanitizedSaveBundle & extendedLocalModules preservation', () => {
    it('preserves builtProfessionWorkplaces, terraforming, and all critical local module keys while excluding caches and dirty queues', () => {
      const saveId = 'save_p0_alpha';
      const otherSaveId = 'save_p0_beta';

      // Critical gameplay keys belonging to saveId
      memoryStorage.setItem(
        `takvin_profession_workplaces_${saveId}_home_planet`,
        JSON.stringify(['bakery', 'blacksmith', 'market']),
      );
      memoryStorage.setItem(
        `takvin_profession_workplace_levels_${saveId}_home_planet`,
        JSON.stringify({ bakery: 3, blacksmith: 2 }),
      );
      memoryStorage.setItem(
        `takvin_dungeon_squad_prep_v1_${saveId}`,
        JSON.stringify({
          version: 1,
          selectedHeroIds: ['hero_1'],
          heroFormationRows: { hero_1: 'frontline' },
          formationCounts: { frontline: 2, midline: 1, backline: 1 },
          restingHeroesUntilMs: {},
          updatedAtMs: 123456,
        }),
      );
      memoryStorage.setItem(
        `takvin_city_building_levels_v1_${saveId}_home_planet`,
        JSON.stringify({ hub_market: 4 }),
      );
      memoryStorage.setItem(
        `takvin_ai_brain_v1_${saveId}_home`,
        JSON.stringify({ version: 1, mood: 'calm' }),
      );
      memoryStorage.setItem(
        `takvin_cemetery_ceremony_v1_${saveId}`,
        JSON.stringify({ schemaVersion: 2, memorials: [] }),
      );
      memoryStorage.setItem(
        `takvin_mana_safe_exchange_${saveId}`,
        JSON.stringify({ exchangesToday: 1, dayStamp: '2026-12-23', lastExchangeAtMs: 1000 }),
      );

      // Volatile cache / queue keys (MUST be excluded)
      memoryStorage.setItem(`takvin_save_cache_${saveId}`, '{"stale":true}');
      memoryStorage.setItem(`takvin_save_cache_backup_${saveId}`, '{"stale":true}');
      memoryStorage.setItem(`takvin_planets_cache_${saveId}`, '{"stale":true}');
      memoryStorage.setItem('takvin_dirty_saves_v1', '["save_p0_alpha"]');

      // Another player's save (MUST be isolated & excluded)
      memoryStorage.setItem(
        `takvin_profession_workplaces_${otherSaveId}_home_planet`,
        JSON.stringify(['school']),
      );
      memoryStorage.setItem(
        `takvin_ai_brain_v1_${otherSaveId}_home`,
        JSON.stringify({ version: 1, mood: 'hostile' }),
      );

      const base = createInitialGameSave(saveId, 'p0_alpha', 'سیاره پارس', 'magic');
      const inputSave: GameSave = {
        ...base,
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        builtProfessionWorkplaces: undefined,
        terraforming: {
          schemaVersion: 1,
          planetId: base.planet.id,
          updatedAtMs: 1700000000000,
          gridSize: 8,
          heightDeltas: [0, 0.25, 0, 0],
          waterLevels: [0, 0, 0.5, 0],
          biomeIds: ['meadow'],
        } as unknown as GameSave['terraforming'],
      };

      const { fullPayload } = buildSanitizedSaveBundle(inputSave);

      expect(fullPayload.schemaVersion).toBe(2);
      expect(fullPayload.builtProfessionWorkplaces).toEqual(['bakery', 'blacksmith', 'market']);
      expect(fullPayload.extendedLocalModules).toBeDefined();

      const entries = fullPayload.extendedLocalModules!.entries;
      expect(entries[`takvin_profession_workplaces_${saveId}_home_planet`]).toContain('blacksmith');
      expect(entries[`takvin_profession_workplace_levels_${saveId}_home_planet`]).toContain('"bakery":3');
      expect(entries[`takvin_dungeon_squad_prep_v1_${saveId}`]).toContain('hero_1');
      expect(entries[`takvin_city_building_levels_v1_${saveId}_home_planet`]).toContain('"hub_market":4');
      expect(entries[`takvin_ai_brain_v1_${saveId}_home`]).toContain('calm');
      expect(entries[`takvin_cemetery_ceremony_v1_${saveId}`]).toContain('memorials');
      expect(entries[`takvin_mana_safe_exchange_${saveId}`]).toContain('exchangesToday');

      // Volatile cache/queue keys & other saves MUST never enter bundle
      expect(entries[`takvin_save_cache_${saveId}`]).toBeUndefined();
      expect(entries[`takvin_save_cache_backup_${saveId}`]).toBeUndefined();
      expect(entries[`takvin_planets_cache_${saveId}`]).toBeUndefined();
      expect(entries['takvin_dirty_saves_v1']).toBeUndefined();
      expect(entries[`takvin_profession_workplaces_${otherSaveId}_home_planet`]).toBeUndefined();
      expect(entries[`takvin_ai_brain_v1_${otherSaveId}_home`]).toBeUndefined();
    });

    it('completes Export -> Verify -> Import round-trip cleanly without losing extended modules', () => {
      const sourceSaveId = 'save_export_src';
      const targetSaveId = 'save_import_dst';

      memoryStorage.setItem(
        `takvin_profession_workplace_levels_${sourceSaveId}_home_planet`,
        JSON.stringify({ bakery: 4 }),
      );
      memoryStorage.setItem(
        `takvin_dungeon_squad_prep_v1_${sourceSaveId}`,
        JSON.stringify({
          version: 1,
          selectedHeroIds: ['hero_rustam'],
          heroFormationRows: { hero_rustam: 'frontline' },
          formationCounts: { frontline: 3, midline: 0, backline: 2 },
          restingHeroesUntilMs: {},
          updatedAtMs: 555,
        }),
      );
      memoryStorage.setItem(
        `takvin_ai_brain_v1_${sourceSaveId}_home`,
        JSON.stringify({ version: 1, wisdom: 99 }),
      );

      const base = createInitialGameSave(sourceSaveId, 'owner_src', 'پارس کهن', 'science');
      const { fullSaveWithPlanets } = buildSanitizedSaveBundle({
        ...base,
        gold: 750,
        builtProfessionWorkplaces: ['bakery', 'market'],
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
      });

      const backupFile = buildFullSignedBackupFile({
        snapshot: {
          schemaVersion: 2,
          gold: 750,
          energy: fullSaveWithPlanets.planet.resources.energy,
          population: fullSaveWithPlanets.planet.resources.population,
          cityLevel: 2,
          cosmicShards: 10,
          verifiedReceiptsCount: 0,
        },
        savePayload: fullSaveWithPlanets as unknown as Record<string, unknown>,
        nowIso: '2026-12-23T09:00:00.000Z',
      });

      const serialized = serializeFullSignedBackupFile(backupFile);
      const verified = verifyFullSignedBackupInput<GameSave>(serialized);

      expect(verified.ok).toBe(true);
      expect(verified.mode).toBe('full_save');
      expect(verified.savePayload).toBeDefined();
      expect(verified.signedCode?.startsWith('TKV19:')).toBe(true);

      // Clear storage to simulate fresh device/import target
      memoryStorage.clear();

      const normalized = normalizeLoadedGameSave({
        ...verified.savePayload!,
        id: targetSaveId,
        ownerId: 'owner_dst',
      });
      expect(normalized.schemaVersion).toBe(2);
      expect(normalized.builtProfessionWorkplaces).toEqual(['bakery', 'market']);
      expect(normalized.gold).toBe(750);

      const restoredCount = hydrateExtendedLocalModulesBundle(
        targetSaveId,
        normalized.extendedLocalModules,
        { overwrite: true, storageOverride: memoryStorage },
      );
      expect(restoredCount).toBe(3);
      expect(
        memoryStorage.getItem(`takvin_profession_workplace_levels_${targetSaveId}_home_planet`),
      ).toContain('"bakery":4');
      expect(
        memoryStorage.getItem(`takvin_dungeon_squad_prep_v1_${targetSaveId}`),
      ).toContain('hero_rustam');
      expect(
        memoryStorage.getItem(`takvin_ai_brain_v1_${targetSaveId}_home`),
      ).toContain('"wisdom":99');
      // Must NOT pollute old sourceSaveId
      expect(memoryStorage.getItem(`takvin_ai_brain_v1_${sourceSaveId}_home`)).toBeNull();
    });

    it('rejects excluded cache/queue keys and malformed JSON in sanitizer', () => {
      expect(isExcludedCacheOrQueueKey('takvin_save_cache_abc')).toBe(true);
      expect(isExcludedCacheOrQueueKey('takvin_dirty_saves_v1')).toBe(true);
      expect(isAllowedExtendedModuleKey('takvin_save_cache_abc', 'abc')).toBe(false);
      expect(isAllowedExtendedModuleKey('takvin_ai_brain_v1_abc_home', 'abc')).toBe(true);

      const sanitized = sanitizeExtendedLocalModulesBundle(
        {
          version: 1,
          sourceSaveId: 's1',
          entries: {
            takvin_save_cache_s1: '{"x":1}',
            takvin_ai_brain_v1_s1_home: '{broken json',
            takvin_dungeon_squad_prep_v1_s1: '{"version":1}',
          },
        },
        's1',
      );
      expect(sanitized?.entries).toEqual({
        takvin_dungeon_squad_prep_v1_s1: '{"version":1}',
      });
      expect(collectExtendedLocalModulesBundle('')).toBeUndefined();
    });
  });

  describe('2. Safe rejection of tampered or invalid backup codes/files', () => {
    it('rejects corrupted TKV19 strings, tampered JSON payloads, and invalid formats without throwing', () => {
      const validSnapshot = {
        schemaVersion: 2,
        gold: 500,
        energy: 120,
        population: 80,
        cityLevel: 1,
        cosmicShards: 0,
        verifiedReceiptsCount: 0,
      };
      const validCode = exportSignedBackupString(validSnapshot);
      expect(verifySignedBackupString(validCode).ok).toBe(true);

      // Tamper TKV19 body
      const tamperedCode = `${validCode.slice(0, -4)}XXXX`;
      expect(verifySignedBackupString(tamperedCode).ok).toBe(false);
      expect(verifyFullSignedBackupInput(tamperedCode).ok).toBe(false);

      // Snapshot-only TKV19 string verifies safely as snapshot_only (won't overwrite full city)
      const rawVerify = verifyFullSignedBackupInput(validCode);
      expect(rawVerify.ok).toBe(true);
      expect(rawVerify.mode).toBe('snapshot_only');

      // Garbage / empty / non-JSON inputs
      expect(verifyFullSignedBackupInput('').ok).toBe(false);
      expect(verifyFullSignedBackupInput('not-json-at-all').ok).toBe(false);
      expect(verifyFullSignedBackupInput('{"foo":"bar"}').ok).toBe(false);

      // Tampered savePayload inside signed JSON file (checksum mismatch!)
      const base = createInitialGameSave('save_sec_1', 'sec_1', 'سیاره امن', 'magic');
      const fullBackup = buildFullSignedBackupFile({
        snapshot: validSnapshot,
        savePayload: {
          ...base,
          gold: 500,
          createdAt: '2026-12-23T08:00:00.000Z',
          updatedAt: '2026-12-23T08:00:00.000Z',
        } as unknown as Record<string, unknown>,
      });
      const tamperedJson = JSON.stringify({
        ...fullBackup,
        savePayload: {
          ...fullBackup.savePayload,
          gold: 9999999,
        },
      });
      const tamperedResult = verifyFullSignedBackupInput(tamperedJson);
      expect(tamperedResult.ok).toBe(false);
      expect(tamperedResult.messageFa).toContain('چک‌سام');
    });
  });

  describe('3. Barracks training energy rebalance (10 stored energy per soldier)', () => {
    it('sets BARRACKS_SOLDIER_ENERGY_COST to 10 and allows early-game players to train +1 and +5 soldiers', () => {
      expect(BARRACKS_SOLDIER_ENERGY_COST).toBe(10);
      expect(BARRACKS_SOLDIER_GOLD_COST).toBe(20);

      // Early-game player with starting energy=50 and gold=120
      const oneSoldier = computeBarracksTrainQuote({
        requestedCount: 1,
        currentSoldiers: 0,
        availableEnergy: 50,
        availableGold: 120,
      });
      expect(oneSoldier.ok).toBe(true);
      expect(oneSoldier.totalEnergyCost).toBe(10);
      expect(oneSoldier.totalGoldCost).toBe(20);
      expect(oneSoldier.remainingEnergy).toBe(40);
      expect(oneSoldier.remainingGold).toBe(100);

      const fiveSoldiers = computeBarracksTrainQuote({
        requestedCount: 5,
        currentSoldiers: 0,
        availableEnergy: 50,
        availableGold: 120,
      });
      expect(fiveSoldiers.ok).toBe(true);
      expect(fiveSoldiers.totalEnergyCost).toBe(50);
      expect(fiveSoldiers.totalGoldCost).toBe(100);
      expect(fiveSoldiers.remainingEnergy).toBe(0);
      expect(fiveSoldiers.remainingGold).toBe(20);
    });
  });
});
