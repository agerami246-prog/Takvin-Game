import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildTakvinIdbKey,
  clearTakvinIdbForSave,
  createTakvinIndexedDbStorage,
  defaultTakvinIdbStorage,
  getTakvinIdbItem,
  setTakvinIdbItem,
  TAKVIN_IDB_SCHEMA_VERSION,
  validateTakvinIdbRecord,
} from '../takvinIndexedDbStorage';
import {
  createSaveBackupEnvelope,
  type StorageLike,
} from '../localSaveResilienceEngine';
import { clearSaveLocalCaches } from '../../services/gameService';

function createMemoryStorageLike(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

/**
 * Minimal deterministic in-memory mock of IndexedDB (`open`, objectStore,
 * indexes, `put`, `get`, `delete`, `openCursor`) to exercise the real IDB code path.
 */
function createMockIndexedDbFactory(options?: {
  failOpen?: boolean;
  quotaOnPut?: boolean;
}): IDBFactory {
  const databases = new Map<string, Map<string, Record<string, unknown>>>();

  const makeKeyRange = (val: unknown) => ({ _only: val });

  // Attach IDBKeyRange polyfill onto globalThis inside the test helper
  (globalThis as { IDBKeyRange?: { only: (v: unknown) => unknown } }).IDBKeyRange = {
    only: (v: unknown) => makeKeyRange(v),
  };

  const open = (name: string): IDBOpenDBRequest => {
    const req = {
      result: null as unknown,
      error: null as DOMException | null,
      transaction: null as unknown,
      onupgradeneeded: null as ((ev: IDBVersionChangeEvent) => void) | null,
      onsuccess: null as ((ev: Event) => void) | null,
      onerror: null as ((ev: Event) => void) | null,
      onblocked: null as ((ev: Event) => void) | null,
    };

    queueMicrotask(() => {
      if (options?.failOpen) {
        req.error = { name: 'SecurityError', message: 'Blocked' } as DOMException;
        req.onerror?.({} as Event);
        return;
      }

      const isNew = !databases.has(name);
      if (isNew) {
        databases.set(name, new Map());
      }
      const records = databases.get(name)!;
      const indexes = new Set<string>();

      const makeCursorRequest = (entries: Array<[string, Record<string, unknown>]>) => {
        let idx = 0;
        const cursorReq = {
          result: null as unknown,
          error: null as DOMException | null,
          onsuccess: null as ((ev: Event) => void) | null,
          onerror: null as ((ev: Event) => void) | null,
        };

        const step = () => {
          if (idx >= entries.length) {
            cursorReq.result = null;
            cursorReq.onsuccess?.({} as Event);
            return;
          }
          const [key, value] = entries[idx];
          idx += 1;
          cursorReq.result = {
            key,
            value,
            delete: () => {
              records.delete(key);
            },
            continue: () => {
              queueMicrotask(step);
            },
          };
          cursorReq.onsuccess?.({} as Event);
        };

        queueMicrotask(step);
        return cursorReq as unknown as IDBRequest<IDBCursorWithValue | null>;
      };

      const makeObjectStore = () => ({
        indexNames: {
          contains: (idxName: string) => indexes.has(idxName),
        },
        createIndex: (idxName: string) => {
          indexes.add(idxName);
          return {} as IDBIndex;
        },
        put: (record: Record<string, unknown>) => {
          const putReq = {
            result: record.key,
            error: null as DOMException | null,
            onsuccess: null as ((ev: Event) => void) | null,
            onerror: null as ((ev: Event) => void) | null,
          };
          queueMicrotask(() => {
            if (options?.quotaOnPut) {
              putReq.error = { name: 'QuotaExceededError', message: 'Quota exceeded' } as DOMException;
              putReq.onerror?.({} as Event);
              return;
            }
            records.set(String(record.key), JSON.parse(JSON.stringify(record)));
            putReq.onsuccess?.({} as Event);
          });
          return putReq as unknown as IDBRequest<IDBValidKey>;
        },
        get: (key: string) => {
          const getReq = {
            result: undefined as unknown,
            error: null as DOMException | null,
            onsuccess: null as ((ev: Event) => void) | null,
            onerror: null as ((ev: Event) => void) | null,
          };
          queueMicrotask(() => {
            const found = records.get(String(key));
            getReq.result = found ? JSON.parse(JSON.stringify(found)) : undefined;
            getReq.onsuccess?.({} as Event);
          });
          return getReq as unknown as IDBRequest<unknown>;
        },
        delete: (key: string) => {
          const delReq = {
            result: undefined,
            error: null as DOMException | null,
            onsuccess: null as ((ev: Event) => void) | null,
            onerror: null as ((ev: Event) => void) | null,
          };
          queueMicrotask(() => {
            records.delete(String(key));
            delReq.onsuccess?.({} as Event);
          });
          return delReq as unknown as IDBRequest<undefined>;
        },
        openCursor: () => makeCursorRequest(Array.from(records.entries())),
        index: (idxName: string) => ({
          openCursor: (range?: { _only?: unknown }) => {
            const filtered = Array.from(records.entries()).filter(([, val]) => {
              if (!range || !('_only' in range)) return true;
              if (idxName === 'by_saveId') {
                return val.saveId === range._only;
              }
              if (idxName === 'by_save_realm' && Array.isArray(range._only)) {
                return val.saveId === range._only[0] && (val.realmId ?? null) === range._only[1];
              }
              return true;
            });
            return makeCursorRequest(filtered);
          },
        }),
      });

      const db = {
        objectStoreNames: {
          contains: () => !isNew,
        },
        createObjectStore: () => makeObjectStore(),
        transaction: () => {
          const tx = {
            error: null as DOMException | null,
            oncomplete: null as ((ev: Event) => void) | null,
            onerror: null as ((ev: Event) => void) | null,
            onabort: null as ((ev: Event) => void) | null,
            objectStore: () => makeObjectStore(),
          };
          // Complete transaction cleanly after queued request microtasks flush
          setTimeout(() => {
            tx.oncomplete?.({} as Event);
          }, 0);
          return tx as unknown as IDBTransaction;
        },
        close: () => {},
        onversionchange: null,
      };

      req.result = db;
      if (isNew) {
        req.transaction = { objectStore: () => makeObjectStore() };
        req.onupgradeneeded?.({} as IDBVersionChangeEvent);
      }
      req.onsuccess?.({} as Event);
    });

    return req as unknown as IDBOpenDBRequest;
  };

  return { open } as unknown as IDBFactory;
}

describe('takvinIndexedDbStorage', () => {
  beforeEach(() => {
    defaultTakvinIdbStorage.resetMemoryStore();
    defaultTakvinIdbStorage.close();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    defaultTakvinIdbStorage.resetMemoryStore();
  });

  it('builds collision-proof keys scoped to saveId and optional realmId', () => {
    expect(buildTakvinIdbKey({ saveId: '', namespace: 'terrain' })).toBe('');
    expect(buildTakvinIdbKey({ saveId: 'save_1', namespace: '' })).toBe('');

    const k1 = buildTakvinIdbKey({ saveId: 'save_1', namespace: 'planets' });
    const k10 = buildTakvinIdbKey({ saveId: 'save_10', namespace: 'planets' });
    const kRealm = buildTakvinIdbKey({
      saveId: 'save_1',
      realmId: 'iran_shahr:main',
      namespace: 'planets',
    });

    expect(k1).not.toBe(k10);
    expect(kRealm).not.toBe(k1);
    expect(kRealm).toContain('realm:iran_shahr%3Amain');
  });

  it('falls back safely to memory backend in Vitest/Node without IndexedDB', async () => {
    const storage = createTakvinIndexedDbStorage({ indexedDB: null });
    expect(await storage.getBackendKind()).toBe('memory');

    const write = await storage.setItem(
      { saveId: 'save_alpha', realmId: 'home', namespace: 'planet_cache' },
      { schemaVersion: 2, planets: ['earth', 'iranshahr'], energy: 1200 },
      { nowMs: 1700000000000 },
    );

    expect(write.ok).toBe(true);
    expect(write.backend).toBe('memory');
    expect(write.record?.schemaVersion).toBe(TAKVIN_IDB_SCHEMA_VERSION);
    expect(write.record?.schemaVersion).toBe(2);

    const read = await storage.getItem<{ schemaVersion: number; planets: string[]; energy: number }>({
      saveId: 'save_alpha',
      realmId: 'home',
      namespace: 'planet_cache',
    });

    expect(read.found).toBe(true);
    expect(read.value?.energy).toBe(1200);
    expect(read.value?.planets).toEqual(['earth', 'iranshahr']);

    // Mutating returned object must not corrupt stored copy
    read.value!.energy = 99999;
    const readAgain = await storage.getItem<{ energy: number }>({
      saveId: 'save_alpha',
      realmId: 'home',
      namespace: 'planet_cache',
    });
    expect(readAgain.value?.energy).toBe(1200);
  });

  it('uses IndexedDB backend when available and isolates saveId/realmId cleanup', async () => {
    const mockIdb = createMockIndexedDbFactory();
    const storage = createTakvinIndexedDbStorage({ indexedDB: mockIdb });
    expect(await storage.getBackendKind()).toBe('indexeddb');

    await storage.setItem(
      { saveId: 'save_1', realmId: 'realm_a', namespace: 'terrain' },
      { schemaVersion: 2, cells: [1, 2, 3] },
    );
    await storage.setItem(
      { saveId: 'save_1', realmId: 'realm_b', namespace: 'terrain' },
      { schemaVersion: 2, cells: [4, 5, 6] },
    );
    await storage.setItem(
      { saveId: 'save_10', realmId: 'realm_a', namespace: 'terrain' },
      { schemaVersion: 2, cells: [7, 8, 9] },
    );

    // Clear only realm_a of save_1
    const clearedRealm = await storage.clearSave('save_1', 'realm_a');
    expect(clearedRealm.ok).toBe(true);
    expect(clearedRealm.deletedCount).toBe(1);

    expect(
      (await storage.getItem({ saveId: 'save_1', realmId: 'realm_a', namespace: 'terrain' })).found,
    ).toBe(false);
    expect(
      (await storage.getItem({ saveId: 'save_1', realmId: 'realm_b', namespace: 'terrain' })).found,
    ).toBe(true);
    expect(
      (await storage.getItem({ saveId: 'save_10', realmId: 'realm_a', namespace: 'terrain' })).found,
    ).toBe(true);

    // Clear all remaining keys for save_1 — save_10 must stay completely intact
    const clearedAllSave1 = await storage.clearSave('save_1');
    expect(clearedAllSave1.ok).toBe(true);
    expect(clearedAllSave1.deletedCount).toBe(1);
    expect(await storage.listKeysForSave('save_1')).toEqual([]);
    expect((await storage.listKeysForSave('save_10')).length).toBe(1);
  });

  it('falls back to memory cleanly if indexedDB.open fails with SecurityError', async () => {
    const failingIdb = createMockIndexedDbFactory({ failOpen: true });
    const storage = createTakvinIndexedDbStorage({ indexedDB: failingIdb });
    expect(await storage.getBackendKind()).toBe('memory');

    const res = await storage.setItem(
      { saveId: 'save_sec', namespace: 'cache' },
      { ok: true },
    );
    expect(res.ok).toBe(true);
    expect(res.backend).toBe('memory');
  });

  it('reports QUOTA_EXCEEDED without throwing when IDB put exceeds quota', async () => {
    const quotaIdb = createMockIndexedDbFactory({ quotaOnPut: true });
    const storage = createTakvinIndexedDbStorage({ indexedDB: quotaIdb });

    const res = await storage.setItem(
      { saveId: 'save_q', namespace: 'huge_map' },
      { data: 'x'.repeat(100) },
    );
    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe('QUOTA_EXCEEDED');
  });

  it('preserves future schemaVersion (> 2) and rejects corrupted checksums / non-finite numbers', async () => {
    const storage = createTakvinIndexedDbStorage({ forceMemoryFallback: true });
    const written = await storage.setItem(
      { saveId: 'save_v', namespace: 'future' },
      { schemaVersion: 5, label: 'future_world' },
      { nowMs: Number.NaN }, // Non-finite timestamp must sanitize safely
    );
    expect(written.ok).toBe(true);
    expect(written.record?.schemaVersion).toBe(5);
    expect(Number.isFinite(written.record?.updatedAtMs)).toBe(true);

    // Tampered payload fails checksum validation
    const tampered = { ...written.record!, payload: { schemaVersion: 5, label: 'hacked' } };
    expect(validateTakvinIdbRecord(tampered)).toBeNull();

    // Non-finite byteLength / negative updatedAtMs / schemaVersion < 2 rejected
    expect(validateTakvinIdbRecord({ ...written.record!, byteLength: Number.POSITIVE_INFINITY })).toBeNull();
    expect(validateTakvinIdbRecord({ ...written.record!, updatedAtMs: -1 })).toBeNull();
    expect(validateTakvinIdbRecord({ ...written.record!, schemaVersion: 1 })).toBeNull();
  });

  it('migrates legacy localStorage SaveBackupEnvelope non-destructively without losing current save', async () => {
    const ls = createMemoryStorageLike();
    const storage = createTakvinIndexedDbStorage({ forceMemoryFallback: true });
    const legacyPayload = {
      schemaVersion: 2,
      id: 'save_mig',
      updatedAtMs: 1700000010000,
      planets: { home: { name: 'زمین نوین' }, iranshahr: { name: 'ایران‌شهر' } },
    };
    const envelope = createSaveBackupEnvelope(legacyPayload, 'autosave', 1700000010000);
    ls.setItem('takvin_save_cache_save_mig', JSON.stringify(envelope));

    // Default migration keeps legacy localStorage copy intact for safety
    const mig = await storage.migrateFromLocalStorage<typeof legacyPayload>({
      storage: ls,
      legacyKey: 'takvin_save_cache_save_mig',
      scope: { saveId: 'save_mig', namespace: 'planets_cache' },
      nowMs: 1700000020000,
    });

    expect(mig.ok).toBe(true);
    expect(mig.migrated).toBe(true);
    expect(mig.sourceVersion).toBe(2);
    expect(mig.targetSchemaVersion).toBe(2);
    expect(mig.removedLegacy).toBe(false);
    expect(ls.getItem('takvin_save_cache_save_mig')).not.toBeNull();
    expect(mig.value?.planets.iranshahr.name).toBe('ایران‌شهر');

    // Re-running migration skips overwrite because IDB already holds a newer/equal copy
    const olderEnvelope = createSaveBackupEnvelope(
      { ...legacyPayload, updatedAtMs: 1700000005000, planets: { home: { name: 'قدیمی' } } },
      'old',
      1700000005000,
    );
    ls.setItem('takvin_save_cache_save_mig', JSON.stringify(olderEnvelope));

    const skipped = await storage.migrateFromLocalStorage<typeof legacyPayload>({
      storage: ls,
      legacyKey: 'takvin_save_cache_save_mig',
      scope: { saveId: 'save_mig', namespace: 'planets_cache' },
    });
    expect(skipped.ok).toBe(true);
    expect(skipped.migrated).toBe(false);
    expect(skipped.reason).toBe('MIGRATION_SKIPPED_NEWER');
    expect(skipped.value?.planets.home.name).toBe('زمین نوین');
  });

  it('migrates raw v1 payload with custom migrator to schemaVersion 2 and removes legacy only when opted in', async () => {
    const ls = createMemoryStorageLike();
    const storage = createTakvinIndexedDbStorage({ forceMemoryFallback: true });
    ls.setItem(
      'takvin_legacy_v1',
      JSON.stringify({ schemaVersion: 1, gold: 500, cityName: 'شیراز' }),
    );

    const mig = await storage.migrateFromLocalStorage<{
      schemaVersion: 2;
      gold: number;
      cityName: string;
    }>({
      storage: ls,
      legacyKey: 'takvin_legacy_v1',
      scope: { saveId: 'save_v1', namespace: 'city_cache' },
      removeLegacyOnSuccess: true,
      migratePayload: (raw) => {
        const obj = raw as { gold?: number; cityName?: string };
        return {
          schemaVersion: 2,
          gold: obj.gold ?? 0,
          cityName: obj.cityName ?? '',
        };
      },
    });

    expect(mig.ok).toBe(true);
    expect(mig.migrated).toBe(true);
    expect(mig.sourceVersion).toBe(1);
    expect(mig.targetSchemaVersion).toBe(2);
    expect(mig.removedLegacy).toBe(true);
    expect(ls.getItem('takvin_legacy_v1')).toBeNull();
    expect(mig.value?.cityName).toBe('شیراز');
  });

  it('is cleaned strictly per saveId when clearSaveLocalCaches runs in gameService', async () => {
    await setTakvinIdbItem(
      { saveId: 'save_reset_target', realmId: 'home', namespace: 'multi_planet_cache' },
      { schemaVersion: 2, cached: true },
    );
    await setTakvinIdbItem(
      { saveId: 'save_reset_other', realmId: 'home', namespace: 'multi_planet_cache' },
      { schemaVersion: 2, cached: true },
    );

    clearSaveLocalCaches('save_reset_target');
    // Let the fire-and-forget cleanup promise settle
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(
      (
        await getTakvinIdbItem({
          saveId: 'save_reset_target',
          realmId: 'home',
          namespace: 'multi_planet_cache',
        })
      ).found,
    ).toBe(false);
    expect(
      (
        await getTakvinIdbItem({
          saveId: 'save_reset_other',
          realmId: 'home',
          namespace: 'multi_planet_cache',
        })
      ).found,
    ).toBe(true);

    await clearTakvinIdbForSave('save_reset_other');
  });
});
