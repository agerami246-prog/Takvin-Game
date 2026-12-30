/**
 * @file iranShahrIsolationAndSync.test.ts
 * @description Unit tests for Master Document v2 Sprint Step 1:
 *  - P0 #1: 3D gating for Iran-Shahr monuments on non-Iran-Shahr planets
 *  - P0 #2: saveId-scoped localStorage isolation, legacy migration, and GameSave bundle sync
 *  - P1 #3: Complete save-scoped localStorage + terraforming cache cleanup in clearSaveLocalCaches
 *  - P1 #4: Monument construction lock preventing silent destruction/re-toggling
 */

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
  IRANSHAHR_SAVE_STORAGE_KEY,
  getActiveIranShahrSaveId,
  getInitialIranShahrSaveData,
  getIranShahrSaveStorageKey,
  loadIranShahrSaveFromStorage,
  persistIranShahrSaveToStorage,
  setActiveIranShahrSaveId,
  unlockIranShahrMonumentInSave,
} from '../iranShahrSaveEngine';
import {
  SHUSHTAR_SLUICE_STORAGE_KEY,
  getShushtarStorageKey,
  loadShushtarOperationalState,
  sanitizeShushtarOperationalState,
  saveShushtarOperationalState,
} from '../iranShahrShushtarEngine';
import {
  QANAT_STORAGE_KEY,
  loadQanatOperationalState,
  sanitizeQanatOperationalState,
  saveQanatOperationalState,
} from '../iranShahrQanatEngine';
import {
  PASARGADAE_STORAGE_KEY,
  loadPasargadaeOperationalState,
  sanitizePasargadaeOperationalState,
  savePasargadaeOperationalState,
} from '../iranShahrPasargadaeEngine';
import {
  WINDCATCHERS_STORAGE_KEY,
  loadWindcatchersOperationalState,
  sanitizeWindcatchersOperationalState,
  saveWindcatchersOperationalState,
} from '../iranShahrWindcatchersEngine';
import {
  ICEHOUSE_STORAGE_KEY,
  loadIcehouseOperationalState,
  sanitizeIcehouseOperationalState,
  saveIcehouseOperationalState,
} from '../iranShahrIcehouseEngine';
import {
  MARAGHEH_STORAGE_KEY,
  loadMaraghehOperationalState,
  sanitizeMaraghehOperationalState,
  saveMaraghehOperationalState,
} from '../iranShahrMaraghehEngine';
import {
  GUNDISHAPUR_STORAGE_KEY,
  loadGundishapurOperationalState,
  sanitizeGundishapurOperationalState,
  saveGundishapurOperationalState,
} from '../iranShahrGundishapurEngine';
import {
  PERSEPOLIS_STORAGE_KEY,
  loadPersepolisOperationalState,
  sanitizePersepolisOperationalState,
  savePersepolisOperationalState,
} from '../iranShahrPersepolisEngine';
import {
  CHOGHA_ZANBIL_STORAGE_KEY,
  loadChoghaZanbilOperationalState,
  sanitizeChoghaZanbilOperationalState,
  saveChoghaZanbilOperationalState,
} from '../iranShahrChoghaZanbilEngine';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  clearIranShahrStorageForSaveId,
  collectIranShahrGameSaveBundle,
  hydrateIranShahrStorageFromGameSave,
  isIranShahrMonumentLocked,
  migrateLegacyIranShahrStorageToSaveId,
  sanitizeIranShahrGameSaveBundle,
  shouldRenderIranShahrMonument3D,
} from '../iranShahrBundleEngine';
import { isIranShahrPlanetActive } from '../iranShahrLiterarySealEngine';
import { TERRAFORMING_STORAGE_PREFIX } from '../livingTerraformingSaveEngine';
import { writeResilientSaveWithBackup } from '../localSaveResilienceEngine';
import {
  buildSanitizedSaveBundle,
  clearSaveLocalCaches,
  createInitialGameSave,
  normalizeLoadedGameSave,
  startFreshWorldSave,
} from '../../services/gameService';

function createMemoryStorage(): Storage {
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
      if (index < 0 || index >= store.size) return null;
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

class MockCustomEvent {
  type: string;
  detail: unknown;
  constructor(type: string, init?: { detail?: unknown }) {
    this.type = type;
    this.detail = init?.detail;
  }
}

describe('Iran-Shahr Isolation, 3D Gating, Bundle Sync & Save Cleanup', () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    setActiveIranShahrSaveId(null);
    vi.stubGlobal('CustomEvent', MockCustomEvent);
    vi.stubGlobal('window', {
      localStorage: memoryStorage,
      dispatchEvent: vi.fn(),
    });
  });

  afterEach(() => {
    setActiveIranShahrSaveId(null);
    vi.unstubAllGlobals();
  });

  it('guards Iran-Shahr 3D monuments strictly to active Iran-Shahr planets (P0 #1)', () => {
    expect(isIranShahrPlanetActive({ seedId: 'seed_23', name: 'تختگاه اهورایی' })).toBe(true);
    expect(isIranShahrPlanetActive({ seedId: 'magic', name: 'جهان جادو' })).toBe(false);
    expect(isIranShahrPlanetActive({ seedId: 'science', name: 'ایران‌شهر' })).toBe(true);

    expect(shouldRenderIranShahrMonument3D(true, true)).toBe(true);
    expect(shouldRenderIranShahrMonument3D(true, false)).toBe(false);
    expect(shouldRenderIranShahrMonument3D(false, true)).toBe(false);
    expect(shouldRenderIranShahrMonument3D(false, false)).toBe(false);
  });

  it('isolates all 7 Iran-Shahr storage namespaces per saveId without cross-save bleed (P0 #2)', () => {
    const saveA = unlockIranShahrMonumentInSave(
      getInitialIranShahrSaveData(),
      'shushtar_watermills',
    );
    persistIranShahrSaveToStorage(saveA, 'save_a');
    saveShushtarOperationalState(
      { ...sanitizeShushtarOperationalState({}), sluiceMode: 'mill_overdrive', siltLevelPercent: 42 },
      'save_a',
    );
    saveQanatOperationalState(
      { ...sanitizeQanatOperationalState({}), extractionMode: 'oasis_expansion' },
      'save_a',
    );
    savePasargadaeOperationalState(
      { ...sanitizePasargadaeOperationalState({}), gardenMode: 'royal_banquet' },
      'save_a',
    );
    saveWindcatchersOperationalState(
      { ...sanitizeWindcatchersOperationalState({}), airflowMode: 'desert_cyclone' },
      'save_a',
    );
    saveIcehouseOperationalState(
      { ...sanitizeIcehouseOperationalState({}), storageMode: 'winter_emergency_vault' },
      'save_a',
    );
    saveMaraghehOperationalState(
      { ...sanitizeMaraghehOperationalState({}), observationMode: 'deep_cosmos_scan' },
      'save_a',
    );
    saveGundishapurOperationalState(
      { ...sanitizeGundishapurOperationalState({}), academyMode: 'grand_symposium' },
      'save_a',
    );
    savePersepolisOperationalState(
      { ...sanitizePersepolisOperationalState({}), ceremonyMode: 'imperial_congress' },
      'save_a',
    );
    saveChoghaZanbilOperationalState(
      { ...sanitizeChoghaZanbilOperationalState({}), zigguratMode: 'sacred_ward' },
      'save_a',
    );

    const loadedA = loadIranShahrSaveFromStorage('save_a');
    const loadedB = loadIranShahrSaveFromStorage('save_b');

    expect(loadedA.unlockedMonuments['shushtar_watermills']).toBe(true);
    expect(loadedB.unlockedMonuments['shushtar_watermills']).toBeUndefined();
    expect(loadShushtarOperationalState('save_a').sluiceMode).toBe('mill_overdrive');
    expect(loadShushtarOperationalState('save_b').sluiceMode).toBe('balanced');
    expect(loadQanatOperationalState('save_b').extractionMode).toBe('sustainable');
    expect(loadPasargadaeOperationalState('save_b').gardenMode).toBe('harmony_sanctuary');
    expect(loadWindcatchersOperationalState('save_b').airflowMode).toBe('passive_breeze');
    expect(loadIcehouseOperationalState('save_b').storageMode).toBe('balanced_preserve');
    expect(loadMaraghehOperationalState('save_b').observationMode).toBe('zij_ilkhani');
    expect(loadGundishapurOperationalState('save_a').academyMode).toBe('grand_symposium');
    expect(loadGundishapurOperationalState('save_b').academyMode).toBe('bimaristan_care');
    expect(loadPersepolisOperationalState('save_a').ceremonyMode).toBe('imperial_congress');
    expect(loadPersepolisOperationalState('save_b').ceremonyMode).toBe('nowruz_tribute');
    expect(loadChoghaZanbilOperationalState('save_a').zigguratMode).toBe('sacred_ward');
    expect(loadChoghaZanbilOperationalState('save_b').zigguratMode).toBe('ziggurat_bastion');

    // Active saveId fallback works when explicit saveId is omitted, while explicit saveId wins
    setActiveIranShahrSaveId('save_a');
    expect(getActiveIranShahrSaveId()).toBe('save_a');
    expect(getIranShahrSaveStorageKey()).toBe(`${IRANSHAHR_SAVE_STORAGE_KEY}_save_a`);
    expect(getShushtarStorageKey('save_b')).toBe(`${SHUSHTAR_SLUICE_STORAGE_KEY}_save_b`);
    expect(loadIranShahrSaveFromStorage().unlockedMonuments['shushtar_watermills']).toBe(true);
  });

  it('migrates legacy global Iran-Shahr keys once to the target saveId and removes globals', () => {
    const legacySave = unlockIranShahrMonumentInSave(
      getInitialIranShahrSaveData(),
      'pasargadae_garden',
    );
    memoryStorage.setItem(IRANSHAHR_SAVE_STORAGE_KEY, JSON.stringify(legacySave));
    memoryStorage.setItem(
      SHUSHTAR_SLUICE_STORAGE_KEY,
      JSON.stringify({ ...sanitizeShushtarOperationalState({}), siltLevelPercent: 18 }),
    );
    memoryStorage.setItem(QANAT_STORAGE_KEY, JSON.stringify(sanitizeQanatOperationalState({})));
    memoryStorage.setItem(
      PASARGADAE_STORAGE_KEY,
      JSON.stringify({ ...sanitizePasargadaeOperationalState({}), gardenVitalityPercent: 77 }),
    );
    memoryStorage.setItem(
      WINDCATCHERS_STORAGE_KEY,
      JSON.stringify(sanitizeWindcatchersOperationalState({})),
    );
    memoryStorage.setItem(ICEHOUSE_STORAGE_KEY, JSON.stringify(sanitizeIcehouseOperationalState({})));
    memoryStorage.setItem(MARAGHEH_STORAGE_KEY, JSON.stringify(sanitizeMaraghehOperationalState({})));
    memoryStorage.setItem(
      GUNDISHAPUR_STORAGE_KEY,
      JSON.stringify(sanitizeGundishapurOperationalState({})),
    );
    memoryStorage.setItem(
      PERSEPOLIS_STORAGE_KEY,
      JSON.stringify(sanitizePersepolisOperationalState({})),
    );
    memoryStorage.setItem(
      CHOGHA_ZANBIL_STORAGE_KEY,
      JSON.stringify({ ...sanitizeChoghaZanbilOperationalState({}), glazedBrickWearPercent: 24 }),
    );

    const migrated = migrateLegacyIranShahrStorageToSaveId('save_iran_1');
    expect(migrated).toBe(true);

    for (const baseKey of IRANSHAHR_ALL_BASE_STORAGE_KEYS) {
      expect(memoryStorage.getItem(baseKey)).toBeNull();
    }

    expect(loadIranShahrSaveFromStorage('save_iran_1').unlockedMonuments['pasargadae_garden']).toBe(
      true,
    );
    expect(loadShushtarOperationalState('save_iran_1').siltLevelPercent).toBe(18);
    expect(loadPasargadaeOperationalState('save_iran_1').gardenVitalityPercent).toBe(77);
    expect(loadChoghaZanbilOperationalState('save_iran_1').glazedBrickWearPercent).toBe(24);

    // Second run or fresh save does not duplicate or overwrite
    expect(migrateLegacyIranShahrStorageToSaveId('save_iran_1')).toBe(false);
    expect(loadIranShahrSaveFromStorage('save_new_world').unlockedMonuments).toEqual({});
  });

  it('sanitizes, collects, hydrates, and embeds Iran-Shahr bundle inside schemaVersion 2 GameSave', () => {
    const malformed = sanitizeIranShahrGameSaveBundle({
      save: {
        schemaVersion: 2,
        unlockedMonuments: { qanat_system: true },
        sevenLaborsProgress: Number.POSITIVE_INFINITY,
        gatheredPlunder: { gold: Number.NaN, energy: -50, stone: 400 },
      },
      shushtar: { siltLevelPercent: 999, sluiceMode: 'invalid_mode' },
      icehouse: { iceReservePercent: Number.NaN, plasterWearPercent: -12 },
    });

    expect(malformed).toBeDefined();
    expect(malformed?.save.unlockedMonuments['qanat_system']).toBe(true);
    expect(malformed?.save.gatheredPlunder.energy).toBe(0);
    expect(malformed?.shushtar?.siltLevelPercent).toBe(100);
    expect(malformed?.shushtar?.sluiceMode).toBe('balanced');
    expect(malformed?.icehouse?.iceReservePercent).toBe(85);
    expect(malformed?.icehouse?.plasterWearPercent).toBe(0);

    expect(sanitizeIranShahrGameSaveBundle(null)).toBeUndefined();
    expect(sanitizeIranShahrGameSaveBundle({ notSave: true })).toBeUndefined();

    const saveId = 'save_sync_test';
    const initial = createInitialGameSave(saveId, 'sync_test', 'تختگاه اهورایی', 'seed_23');
    const iranSave = unlockIranShahrMonumentInSave(getInitialIranShahrSaveData(), 'maragheh_observatory');
    persistIranShahrSaveToStorage(iranSave, saveId);
    saveMaraghehOperationalState(
      { ...sanitizeMaraghehOperationalState({}), observationMode: 'celestial_calendar' },
      saveId,
    );

    const { fullPayload } = buildSanitizedSaveBundle({
      ...initial,
      createdAt: '2026-12-17T00:00:00.000Z',
      updatedAt: '2026-12-17T00:00:00.000Z',
    });
    expect(fullPayload.schemaVersion).toBe(2);
    expect(fullPayload.iranShahr?.save.unlockedMonuments['maragheh_observatory']).toBe(true);
    expect(fullPayload.iranShahr?.maragheh?.observationMode).toBe('celestial_calendar');

    // Legacy v2 save without iranShahr stays backward-compatible
    const legacyNormalized = normalizeLoadedGameSave({
      ...initial,
      createdAt: '2026-12-17T00:00:00.000Z',
      updatedAt: '2026-12-17T00:00:00.000Z',
    });
    expect(legacyNormalized.schemaVersion).toBe(2);
    expect(legacyNormalized.iranShahr).toBeUndefined();

    // Hydrate into another clean save slot & overwrite test
    clearIranShahrStorageForSaveId('save_target');
    expect(collectIranShahrGameSaveBundle('save_target')).toBeUndefined();

    const hydrated = hydrateIranShahrStorageFromGameSave('save_target', fullPayload.iranShahr);
    expect(hydrated).toBe(true);
    expect(loadIranShahrSaveFromStorage('save_target').unlockedMonuments['maragheh_observatory']).toBe(
      true,
    );
    expect(loadMaraghehOperationalState('save_target').observationMode).toBe('celestial_calendar');

    // Non-overwrite hydration does not stomp local progress
    persistIranShahrSaveToStorage(
      unlockIranShahrMonumentInSave(iranSave, 'yazd_windcatchers'),
      'save_target',
    );
    expect(hydrateIranShahrStorageFromGameSave('save_target', fullPayload.iranShahr)).toBe(false);
    expect(loadIranShahrSaveFromStorage('save_target').unlockedMonuments['yazd_windcatchers']).toBe(
      true,
    );

    // Overwrite hydration restores cloud state cleanly
    expect(
      hydrateIranShahrStorageFromGameSave('save_target', fullPayload.iranShahr, { overwrite: true }),
    ).toBe(true);
    expect(
      loadIranShahrSaveFromStorage('save_target').unlockedMonuments['yazd_windcatchers'],
    ).toBeUndefined();
  });

  it('clears all save-scoped localStorage, Iran-Shahr & terraforming caches while preserving globals and other saves (P1 #3)', async () => {
    const saveId = 'save_1';
    const otherSaveId = 'save_10'; // prefix collision edge case vs save_1

    // Global preferences that MUST survive world reset
    memoryStorage.setItem('takvin_bgm_muted', '1');
    memoryStorage.setItem('takvin_graphics_quality', 'balanced');
    memoryStorage.setItem('takvin_guide_completed', '1');
    memoryStorage.setItem('takvin_shop_entitlements_v1', '{"ownedCosmeticIds":[]}');

    // Other save's keys that MUST survive
    memoryStorage.setItem('takvin_save_cache_save_10', '{"id":"save_10"}');
    memoryStorage.setItem('takvin_city_hotel_save_10', '{"rooms":3}');
    memoryStorage.setItem('takvin_daily_quests_v2_save_10_2026-12-17', '{"done":1}');
    persistIranShahrSaveToStorage(
      unlockIranShahrMonumentInSave(getInitialIranShahrSaveData(), 'shushtar_watermills'),
      otherSaveId,
    );
    memoryStorage.setItem(`${TERRAFORMING_STORAGE_PREFIX}_planet_save_10`, '{"planetId":"planet_save_10"}');

    // Target save keys that MUST all be removed (written via resilient envelope just like production)
    writeResilientSaveWithBackup(
      memoryStorage,
      'takvin_save_cache_save_1',
      'takvin_save_cache_backup_save_1',
      {
        id: saveId,
        planet: { id: 'planet_save_1' },
      },
    );
    writeResilientSaveWithBackup(
      memoryStorage,
      'takvin_planets_cache_save_1',
      'takvin_planets_cache_backup_save_1',
      {
        home_planet: { id: 'home_planet' },
        colony_alpha: { id: 'colony_alpha' },
      },
    );
    memoryStorage.setItem('takvin_save_cache_backup_save_1', '{"backup":true}');
    memoryStorage.setItem('takvin_planets_cache_backup_save_1', '{}');
    memoryStorage.setItem('takvin_tutorial_done_save_1', '1');
    memoryStorage.setItem('takvin_ftue_step_save_1', '4');
    memoryStorage.setItem('takvin_city_hotel_save_1', '{"rooms":5}');
    memoryStorage.setItem('takvin_daily_quests_v2_save_1_2026-12-17', '{"done":2}');
    memoryStorage.setItem('takvin_city_building_levels_v1_save_1_home_planet', '{"market":3}');
    memoryStorage.setItem(`${TERRAFORMING_STORAGE_PREFIX}_home_planet`, '{"planetId":"home_planet"}');
    memoryStorage.setItem(`${TERRAFORMING_STORAGE_PREFIX}_planet_save_1`, '{"planetId":"planet_save_1"}');
    memoryStorage.setItem(`${TERRAFORMING_STORAGE_PREFIX}_colony_alpha`, '{"planetId":"colony_alpha"}');
    persistIranShahrSaveToStorage(
      unlockIranShahrMonumentInSave(getInitialIranShahrSaveData(), 'qanat_system'),
      saveId,
    );
    saveShushtarOperationalState(sanitizeShushtarOperationalState({}), saveId);

    clearSaveLocalCaches(saveId);

    // Target save keys cleared
    expect(memoryStorage.getItem('takvin_save_cache_save_1')).toBeNull();
    expect(memoryStorage.getItem('takvin_save_cache_backup_save_1')).toBeNull();
    expect(memoryStorage.getItem('takvin_planets_cache_save_1')).toBeNull();
    expect(memoryStorage.getItem('takvin_planets_cache_backup_save_1')).toBeNull();
    expect(memoryStorage.getItem('takvin_tutorial_done_save_1')).toBeNull();
    expect(memoryStorage.getItem('takvin_ftue_step_save_1')).toBeNull();
    expect(memoryStorage.getItem('takvin_city_hotel_save_1')).toBeNull();
    expect(memoryStorage.getItem('takvin_daily_quests_v2_save_1_2026-12-17')).toBeNull();
    expect(memoryStorage.getItem('takvin_city_building_levels_v1_save_1_home_planet')).toBeNull();
    expect(memoryStorage.getItem(`${TERRAFORMING_STORAGE_PREFIX}_home_planet`)).toBeNull();
    expect(memoryStorage.getItem(`${TERRAFORMING_STORAGE_PREFIX}_planet_save_1`)).toBeNull();
    expect(memoryStorage.getItem(`${TERRAFORMING_STORAGE_PREFIX}_colony_alpha`)).toBeNull();
    expect(collectIranShahrGameSaveBundle(saveId)).toBeUndefined();

    // Globals & other save preserved
    expect(memoryStorage.getItem('takvin_bgm_muted')).toBe('1');
    expect(memoryStorage.getItem('takvin_graphics_quality')).toBe('balanced');
    expect(memoryStorage.getItem('takvin_guide_completed')).toBe('1');
    expect(memoryStorage.getItem('takvin_shop_entitlements_v1')).toBe('{"ownedCosmeticIds":[]}');
    expect(memoryStorage.getItem('takvin_save_cache_save_10')).toBe('{"id":"save_10"}');
    expect(memoryStorage.getItem('takvin_city_hotel_save_10')).toBe('{"rooms":3}');
    expect(memoryStorage.getItem('takvin_daily_quests_v2_save_10_2026-12-17')).toBe('{"done":1}');
    expect(memoryStorage.getItem(`${TERRAFORMING_STORAGE_PREFIX}_planet_save_10`)).toBe(
      '{"planetId":"planet_save_10"}',
    );
    expect(loadIranShahrSaveFromStorage(otherSaveId).unlockedMonuments['shushtar_watermills']).toBe(
      true,
    );

    // startFreshWorldSave must not carry previous world's Iran-Shahr bundle
    const guestFreshInput = createInitialGameSave(
      'save_local_guest_test',
      'local_guest_test',
      'دنیای تازه',
      'seed_23',
    );
    persistIranShahrSaveToStorage(
      unlockIranShahrMonumentInSave(getInitialIranShahrSaveData(), 'shushtar_watermills'),
      'save_local_guest_test',
    );
    const freshSave = await startFreshWorldSave({
      ...guestFreshInput,
      createdAt: '2026-12-17T00:00:00.000Z',
      updatedAt: '2026-12-17T00:00:00.000Z',
    });
    expect(freshSave.iranShahr).toBeUndefined();
    expect(collectIranShahrGameSaveBundle('save_local_guest_test')).toBeUndefined();
  });

  it('locks already-constructed monuments in Iran-Shahr UI helper (P1 #4)', () => {
    const unlocked = { shushtar_watermills: true, qanat_system: false };
    expect(isIranShahrMonumentLocked(unlocked, 'shushtar_watermills')).toBe(true);
    expect(isIranShahrMonumentLocked(unlocked, 'qanat_system')).toBe(false);
    expect(isIranShahrMonumentLocked(unlocked, 'pasargadae_garden')).toBe(false);
    expect(isIranShahrMonumentLocked(null, 'shushtar_watermills')).toBe(false);
    expect(isIranShahrMonumentLocked(unlocked, '')).toBe(false);
  });
});
