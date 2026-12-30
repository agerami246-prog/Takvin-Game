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
  clearSaveLocalCaches,
  createInitialGameSave,
  normalizeLoadedGameSave,
} from '../../services/gameService';
import {
  collectSubsystemLocalStateForSave,
  listAllSubsystemKeysForSave,
  restoreSubsystemLocalStateForSave,
  sanitizeSubsystemLocalState,
  UNIFIED_GLOBAL_EXCLUDED_KEYS,
} from '../unifiedSubsystemBackupEngine';
import {
  createSaveBackupEnvelope,
  parseAndValidateBackupEnvelope,
} from '../localSaveResilienceEngine';
import {
  buildFullSignedBackupFile,
  serializeFullSignedBackupFile,
  verifyFullSignedBackupInput,
} from '../saveSecurityAndServerSyncEngine';
import type { GameSave } from '../../types/game';

function createMemoryStorage(options?: { failAfterSetCount?: number }): Storage & {
  dump: () => Record<string, string>;
} {
  const map = new Map<string, string>();
  let setCount = 0;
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
      setCount += 1;
      if (
        options?.failAfterSetCount !== undefined &&
        setCount > options.failAfterSetCount
      ) {
        const err = new Error('QuotaExceededError: storage full');
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(key, String(value));
    },
    dump() {
      const out: Record<string, string> = {};
      for (const [k, v] of map.entries()) out[k] = v;
      return out;
    },
  };
}

describe('unifiedSubsystemBackupEngine (v1.0 Release Closure)', () => {
  let storage: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    storage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('collects and restores all saveId-scoped subsystem keys without leaking to other saves or globals', () => {
    const saveA = 'save_alpha';
    const saveB = 'save_beta';

    // Save A subsystem keys across all tracks
    storage.setItem(`takvin_profession_workplaces_${saveA}_home_planet`, JSON.stringify(['bakery', 'smithy']));
    storage.setItem(`takvin_profession_workplace_levels_${saveA}_home_planet`, JSON.stringify({ bakery: 3 }));
    storage.setItem(`takvin_mana_safe_exchange_${saveA}`, JSON.stringify({ exchangesToday: 2 }));
    storage.setItem(`takvin_dungeon_squad_prep_v1_${saveA}`, JSON.stringify({ selectedHeroIds: ['h1'] }));
    storage.setItem(`takvin_guidance_tips_v1_${saveA}`, JSON.stringify({ seenIds: ['tip_1', 'tip_2'] }));
    storage.setItem(`takvin_oracle_capsule_v1_${saveA}`, '1');
    storage.setItem(`takvin_iran_shahr_save_v2_${saveA}`, JSON.stringify({ active: true }));
    storage.setItem(`takvin_iranshahr_qanat_op_v1_${saveA}`, JSON.stringify({ level: 2 }));
    storage.setItem(`takvin_terraforming_v2_planet_${saveA}`, JSON.stringify({ biome: 'lush' }));
    storage.setItem(`takvin_ai_brain_v1_${saveA}_home`, JSON.stringify({ mood: 'wise' }));
    storage.setItem(`takvin_ai_city_hitl_v1_${saveA}_home`, JSON.stringify({ approved: 4 }));
    storage.setItem(`takvin_ai_hunter_v1_${saveA}_home`, JSON.stringify({ bounty: 12 }));
    storage.setItem(`takvin_ai_hitl_decisions_v1_${saveA}_home`, JSON.stringify({ count: 3 }));
    storage.setItem(`takvin_city_shop_inv_${saveA}`, JSON.stringify({ items: ['orb'] }));
    storage.setItem(`takvin_mastered_laws_v2_${saveA}`, JSON.stringify(['law_water']));
    storage.setItem(`takvin_daily_quests_v2_${saveA}_2026-12-26`, JSON.stringify({ claimedIds: ['q1'] }));
    storage.setItem(`takvin_workforce_preset_${saveA}_home_planet`, 'balanced');

    // Volatile caches & dirty queue (must be excluded from backup snapshot)
    storage.setItem(`takvin_save_cache_${saveA}`, '{"cached":true}');
    storage.setItem(`takvin_save_cache_backup_${saveA}`, '{"backup":true}');
    storage.setItem('takvin_dirty_saves_v1', JSON.stringify([saveA]));

    // Global preferences (must be excluded)
    storage.setItem('takvin_app_language', 'fa');
    storage.setItem('takvin_graphics_quality', 'high');
    storage.setItem('takvin_save_integrity_v1', '{"sealVersion":1}');

    // Save B keys (must never leak into Save A snapshot)
    storage.setItem(`takvin_guidance_tips_v1_${saveB}`, JSON.stringify({ seenIds: ['other_tip'] }));
    storage.setItem(`takvin_iran_shahr_save_v2_${saveB}`, JSON.stringify({ active: false }));
    storage.setItem(`takvin_save_cache_${saveB}`, '{"other":true}');

    const snapshot = collectSubsystemLocalStateForSave(saveA);

    expect(snapshot[`takvin_profession_workplaces_${saveA}_home_planet`]).toContain('smithy');
    expect(snapshot[`takvin_mana_safe_exchange_${saveA}`]).toContain('exchangesToday');
    expect(snapshot[`takvin_dungeon_squad_prep_v1_${saveA}`]).toContain('h1');
    expect(snapshot[`takvin_guidance_tips_v1_${saveA}`]).toContain('tip_2');
    expect(snapshot[`takvin_oracle_capsule_v1_${saveA}`]).toBe('1');
    expect(snapshot[`takvin_iran_shahr_save_v2_${saveA}`]).toContain('true');
    expect(snapshot[`takvin_iranshahr_qanat_op_v1_${saveA}`]).toContain('"level":2');
    expect(snapshot[`takvin_terraforming_v2_planet_${saveA}`]).toContain('lush');
    expect(snapshot[`takvin_ai_brain_v1_${saveA}_home`]).toContain('wise');
    expect(snapshot[`takvin_ai_city_hitl_v1_${saveA}_home`]).toContain('approved');
    expect(snapshot[`takvin_ai_hunter_v1_${saveA}_home`]).toContain('bounty');
    expect(snapshot[`takvin_ai_hitl_decisions_v1_${saveA}_home`]).toContain('count');
    expect(snapshot[`takvin_city_shop_inv_${saveA}`]).toContain('orb');
    expect(snapshot[`takvin_mastered_laws_v2_${saveA}`]).toContain('law_water');
    expect(snapshot[`takvin_daily_quests_v2_${saveA}_2026-12-26`]).toContain('q1');
    expect(snapshot[`takvin_workforce_preset_${saveA}_home_planet`]).toBe('balanced');

    // Exclusions
    expect(snapshot[`takvin_save_cache_${saveA}`]).toBeUndefined();
    expect(snapshot[`takvin_save_cache_backup_${saveA}`]).toBeUndefined();
    expect(snapshot['takvin_dirty_saves_v1']).toBeUndefined();
    expect(snapshot['takvin_app_language']).toBeUndefined();
    expect(snapshot['takvin_graphics_quality']).toBeUndefined();
    expect(snapshot['takvin_save_integrity_v1']).toBeUndefined();
    expect(snapshot[`takvin_guidance_tips_v1_${saveB}`]).toBeUndefined();
    expect(snapshot[`takvin_iran_shahr_save_v2_${saveB}`]).toBeUndefined();

    // Round-trip restore onto a clean device
    const targetStorage = createMemoryStorage();
    const res = restoreSubsystemLocalStateForSave(saveA, snapshot, {
      storageOverride: targetStorage,
    });
    expect(res.restoredKeys.length).toBe(Object.keys(snapshot).length);
    expect(res.remappedFromSaveId).toBeUndefined();
    expect(targetStorage.getItem(`takvin_guidance_tips_v1_${saveA}`)).toBe(
      snapshot[`takvin_guidance_tips_v1_${saveA}`],
    );
    expect(targetStorage.getItem(`takvin_terraforming_v2_planet_${saveA}`)).toBe(
      snapshot[`takvin_terraforming_v2_planet_${saveA}`],
    );
    expect(targetStorage.getItem(`takvin_guidance_tips_v1_${saveB}`)).toBeNull();
  });

  it('automatically remaps source saveId onto a new target saveId during cross-slot restore', () => {
    const sourceSaveId = 'save_old_slot';
    const targetSaveId = 'save_new_slot';

    const snapshot = {
      [`takvin_guidance_tips_v1_${sourceSaveId}`]: JSON.stringify({ seenIds: ['welcome'] }),
      [`takvin_profession_workplaces_${sourceSaveId}_home_planet`]: JSON.stringify(['mill']),
      [`takvin_iran_shahr_save_v2_${sourceSaveId}`]: JSON.stringify({ era: 3 }),
      [`takvin_terraforming_v2_planet_${sourceSaveId}`]: JSON.stringify({ snow: true }),
      [`takvin_ai_brain_v1_${sourceSaveId}_home`]: JSON.stringify({ gen: 7 }),
      [`takvin_daily_quests_v2_${sourceSaveId}_2026-12-26`]: JSON.stringify({ claimedIds: [] }),
    };

    // Infer sourceSaveId automatically without passing it explicitly
    const result = restoreSubsystemLocalStateForSave(targetSaveId, snapshot);

    expect(result.remappedFromSaveId).toBe(sourceSaveId);
    expect(result.restoredKeys.length).toBe(6);

    expect(storage.getItem(`takvin_guidance_tips_v1_${targetSaveId}`)).toContain('welcome');
    expect(storage.getItem(`takvin_profession_workplaces_${targetSaveId}_home_planet`)).toContain('mill');
    expect(storage.getItem(`takvin_iran_shahr_save_v2_${targetSaveId}`)).toContain('"era":3');
    expect(storage.getItem(`takvin_terraforming_v2_planet_${targetSaveId}`)).toContain('snow');
    expect(storage.getItem(`takvin_ai_brain_v1_${targetSaveId}_home`)).toContain('"gen":7');
    expect(storage.getItem(`takvin_daily_quests_v2_${targetSaveId}_2026-12-26`)).toContain('claimedIds');

    // Original sourceSaveId keys must not be written into target storage
    expect(storage.getItem(`takvin_guidance_tips_v1_${sourceSaveId}`)).toBeNull();
  });

  it('maintains 100% backward compatibility with legacy schemaVersion: 2 saves/backups lacking subsystemLocalState', () => {
    const legacyBase = createInitialGameSave('save_legacy_v2', 'owner_v2', 'سیاره قدیم', 'magic');
    const legacySave: GameSave = {
      ...legacyBase,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    delete legacySave.subsystemLocalState;

    const normalized = normalizeLoadedGameSave(legacySave);
    expect(normalized.schemaVersion).toBe(2);
    expect(normalized.subsystemLocalState).toBeUndefined();

    const { fullPayload } = buildSanitizedSaveBundle(legacySave);
    expect(fullPayload.schemaVersion).toBe(2);
    expect(fullPayload.subsystemLocalState).toBeUndefined();

    // Envelope without subsystemLocalState still validates seamlessly
    const oldEnvelope = createSaveBackupEnvelope(fullPayload, 'legacy_autosave', 1700000000000);
    const parsedOld = parseAndValidateBackupEnvelope<GameSave>(JSON.stringify(oldEnvelope));
    expect(parsedOld).not.toBeNull();
    expect(parsedOld?.meta.schemaVersion).toBe(2);
    expect(parsedOld?.subsystemLocalState).toBeUndefined();

    // Envelope WITH subsystemLocalState preserves it without breaking checksum
    const newEnvelope = createSaveBackupEnvelope(fullPayload, 'with_subsystems', 1700000000001, {
      takvin_guidance_tips_v1_save_legacy_v2: '{"seenIds":["a"]}',
    });
    const parsedNew = parseAndValidateBackupEnvelope<GameSave>(JSON.stringify(newEnvelope));
    expect(parsedNew).not.toBeNull();
    expect(parsedNew?.subsystemLocalState?.takvin_guidance_tips_v1_save_legacy_v2).toBe(
      '{"seenIds":["a"]}',
    );
  });

  it('rejects corrupt JSON, non-strings, and rolls back atomically on quota errors mid-restore', () => {
    const saveId = 'save_atomic';
    const sanitized = sanitizeSubsystemLocalState(
      {
        [`takvin_guidance_tips_v1_${saveId}`]: '{corrupt-json',
        [`takvin_mana_safe_exchange_${saveId}`]: JSON.stringify({ exchangesToday: 1 }),
        [`takvin_city_shop_inv_${saveId}`]: 12345,
        [`takvin_oracle_capsule_v1_${saveId}`]: '',
        takvin_app_language: 'en',
        [`takvin_save_cache_${saveId}`]: '{"stale":true}',
      },
      saveId,
    );

    expect(sanitized).toEqual({
      [`takvin_mana_safe_exchange_${saveId}`]: JSON.stringify({ exchangesToday: 1 }),
    });

    const atomicStorage = (() => {
      const map = new Map<string, string>();
      let failedOnce = false;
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
          if (!failedOnce && key === `takvin_mana_safe_exchange_${saveId}`) {
            failedOnce = true;
            const err = new Error('QuotaExceededError: storage full');
            err.name = 'QuotaExceededError';
            throw err;
          }
          map.set(key, String(value));
        },
      } as Storage;
    })();
    atomicStorage.setItem(`takvin_guidance_tips_v1_${saveId}`, '{"original":true}');

    const res = restoreSubsystemLocalStateForSave(
      saveId,
      {
        [`takvin_guidance_tips_v1_${saveId}`]: '{"updated":true}',
        [`takvin_mana_safe_exchange_${saveId}`]: '{"exchangesToday":5}',
      },
      { storageOverride: atomicStorage, overwrite: true },
    );

    expect(res.restoredKeys).toEqual([]);
    // Must roll back first key to its original value and not leave the second key written
    expect(atomicStorage.getItem(`takvin_guidance_tips_v1_${saveId}`)).toBe('{"original":true}');
    expect(atomicStorage.getItem(`takvin_mana_safe_exchange_${saveId}`)).toBeNull();
  });

  it('completely clears all registered saveId keys in clearSaveLocalCaches without touching globals or other saves', () => {
    const saveTarget = 'save_reset_me';
    const saveOther = 'save_keep_me';

    storage.setItem(`takvin_save_cache_${saveTarget}`, '{"a":1}');
    storage.setItem(`takvin_save_cache_backup_${saveTarget}`, '{"a":1}');
    storage.setItem(`takvin_planets_cache_${saveTarget}`, '{}');
    storage.setItem(`takvin_planets_cache_backup_${saveTarget}`, '{}');
    storage.setItem(`takvin_guidance_tips_v1_${saveTarget}`, '{"seenIds":["x"]}');
    storage.setItem(`takvin_oracle_capsule_v1_${saveTarget}`, '1');
    storage.setItem(`takvin_mana_safe_exchange_${saveTarget}`, '{}');
    storage.setItem(`takvin_profession_workplaces_${saveTarget}_home_planet`, '["bakery"]');
    storage.setItem(`takvin_dungeon_squad_prep_v1_${saveTarget}`, '{}');
    storage.setItem(`takvin_iran_shahr_save_v2_${saveTarget}`, '{}');
    storage.setItem(`takvin_iranshahr_qanat_op_v1_${saveTarget}`, '{}');
    storage.setItem(`takvin_terraforming_v2_planet_${saveTarget}`, '{}');
    storage.setItem(`takvin_ai_brain_v1_${saveTarget}_home`, '{}');
    storage.setItem(`takvin_future_custom_key_${saveTarget}`, 'hello');

    // Edge-case saveId 'v1' must NOT delete versioned keys of saveOther
    storage.setItem(`takvin_iranshahr_qanat_op_v1_${saveOther}`, '{"keep":true}');
    storage.setItem(`takvin_guidance_tips_v1_${saveOther}`, '{"keep":true}');
    storage.setItem(`takvin_save_cache_${saveOther}`, '{"keep":true}');

    // Global preferences must survive
    storage.setItem('takvin_app_language', 'fa');
    storage.setItem('takvin_graphics_quality', 'high');
    storage.setItem('takvin_save_integrity_v1', '{"sealVersion":1}');
    storage.setItem('takvin_dirty_saves_v1', '[]');

    clearSaveLocalCaches(saveTarget);
    clearSaveLocalCaches('v1');

    const remaining = storage.dump();
    // All target keys removed
    expect(Object.keys(remaining).some((k) => k.includes(saveTarget))).toBe(false);

    // Other save & globals intact
    expect(remaining[`takvin_iranshahr_qanat_op_v1_${saveOther}`]).toBe('{"keep":true}');
    expect(remaining[`takvin_guidance_tips_v1_${saveOther}`]).toBe('{"keep":true}');
    expect(remaining[`takvin_save_cache_${saveOther}`]).toBe('{"keep":true}');
    for (const globalKey of [
      'takvin_app_language',
      'takvin_graphics_quality',
      'takvin_save_integrity_v1',
      'takvin_dirty_saves_v1',
    ]) {
      expect(UNIFIED_GLOBAL_EXCLUDED_KEYS.has(globalKey)).toBe(true);
      expect(remaining[globalKey]).toBeDefined();
    }

    // listAllSubsystemKeysForSave never includes global excluded keys
    const listedForV1 = listAllSubsystemKeysForSave('v1', storage);
    expect(listedForV1).not.toContain('takvin_save_integrity_v1');
    expect(listedForV1).not.toContain(`takvin_iranshahr_qanat_op_v1_${saveOther}`);
  });

  it('preserves subsystemLocalState through full signed JSON backup export, verify, and restore', () => {
    const srcId = 'save_json_src';
    const dstId = 'save_json_dst';
    storage.setItem(`takvin_guidance_tips_v1_${srcId}`, JSON.stringify({ seenIds: ['t1', 't2'] }));
    storage.setItem(`takvin_mana_safe_exchange_${srcId}`, JSON.stringify({ exchangesToday: 3 }));
    storage.setItem(`takvin_iran_shahr_save_v2_${srcId}`, JSON.stringify({ unlocked: true }));

    const base = createInitialGameSave(srcId, 'owner_json', 'تهران نو', 'science');
    const { fullSaveWithPlanets } = buildSanitizedSaveBundle({
      ...base,
      createdAt: '2026-12-26T00:00:00.000Z',
      updatedAt: '2026-12-26T00:00:00.000Z',
    });

    expect(fullSaveWithPlanets.subsystemLocalState).toBeDefined();
    expect(
      fullSaveWithPlanets.subsystemLocalState![`takvin_guidance_tips_v1_${srcId}`],
    ).toContain('t2');

    const backupFile = buildFullSignedBackupFile({
      snapshot: {
        schemaVersion: 2,
        gold: fullSaveWithPlanets.gold ?? 0,
        energy: fullSaveWithPlanets.planet.resources.energy,
        population: fullSaveWithPlanets.planet.resources.population,
        cityLevel: 1,
        cosmicShards: 0,
        verifiedReceiptsCount: 0,
      },
      savePayload: fullSaveWithPlanets as unknown as Record<string, unknown>,
      nowIso: '2026-12-26T01:00:00.000Z',
    });

    const verified = verifyFullSignedBackupInput<GameSave>(
      serializeFullSignedBackupFile(backupFile),
    );
    expect(verified.ok).toBe(true);
    expect(verified.mode).toBe('full_save');
    expect(verified.savePayload?.subsystemLocalState).toBeDefined();

    storage.clear();
    const restoreRes = restoreSubsystemLocalStateForSave(
      dstId,
      verified.savePayload!.subsystemLocalState,
      { sourceSaveId: verified.savePayload!.id, overwrite: true },
    );
    expect(restoreRes.remappedFromSaveId).toBe(srcId);
    expect(storage.getItem(`takvin_guidance_tips_v1_${dstId}`)).toContain('t2');
    expect(storage.getItem(`takvin_mana_safe_exchange_${dstId}`)).toContain('3');
    expect(storage.getItem(`takvin_iran_shahr_save_v2_${dstId}`)).toContain('true');
  });
});
