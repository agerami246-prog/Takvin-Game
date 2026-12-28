/**
 * Lightweight, zero-dependency, SSR/test-safe async IndexedDB storage layer
 * for large payloads and multi-planet caches in «تکوین: معمار سیارات».
 *
 * Design guarantees:
 * - Zero side effects on import (safe in Node, Vitest, SSR, and restricted WebViews).
 * - Every key is strictly scoped to `saveId` (and optional `realmId`) using
 *   collision-proof encoding so `save_1` never overlaps `save_10`.
 * - 100% backwards-compatible with `schemaVersion: 2` (and preserves higher
 *   future versions without downgrading).
 * - Automatic, transparent fallback to an isolated in-memory Map when
 *   IndexedDB is unavailable or blocked (e.g., Vitest, private browsing).
 * - Deterministic FNV-1a checksum integrity verification on read via the
 *   existing `localSaveResilienceEngine` helper.
 * - Non-destructive migration helper from legacy `localStorage` entries.
 */

import {
  computeLightweightChecksum,
  LOCAL_SAVE_SCHEMA_VERSION,
  parseAndValidateBackupEnvelope,
  type StorageLike,
} from './localSaveResilienceEngine';

export const TAKVIN_IDB_NAME = 'takvin_async_cache_v1';
export const TAKVIN_IDB_STORE_NAME = 'scoped_entries';
export const TAKVIN_IDB_VERSION = 1;
export const TAKVIN_IDB_SCHEMA_VERSION = LOCAL_SAVE_SCHEMA_VERSION; // 2

export type TakvinIdbBackendKind = 'indexeddb' | 'memory';

export type TakvinIdbErrorCode =
  | 'INVALID_SCOPE'
  | 'SERIALIZE_ERROR'
  | 'QUOTA_EXCEEDED'
  | 'IDB_ERROR'
  | 'CORRUPT_RECORD'
  | 'MIGRATION_SKIPPED_NEWER'
  | 'NO_LEGACY_DATA';

export interface TakvinIdbScope {
  readonly saveId: string;
  readonly namespace: string;
  readonly realmId?: string | null;
}

export interface TakvinIdbRecord<T = unknown> {
  readonly key: string;
  readonly saveId: string;
  readonly realmId: string | null;
  readonly namespace: string;
  readonly schemaVersion: number;
  readonly updatedAtMs: number;
  readonly byteLength: number;
  readonly checksum: string;
  readonly payload: T;
}

export interface TakvinIdbWriteOptions {
  readonly schemaVersion?: number;
  readonly nowMs?: number;
}

export interface TakvinIdbWriteResult<T = unknown> {
  readonly ok: boolean;
  readonly backend: TakvinIdbBackendKind;
  readonly key: string;
  readonly record: TakvinIdbRecord<T> | null;
  readonly errorCode?: TakvinIdbErrorCode;
}

export interface TakvinIdbReadResult<T = unknown> {
  readonly found: boolean;
  readonly backend: TakvinIdbBackendKind;
  readonly key: string;
  readonly value: T | null;
  readonly record: TakvinIdbRecord<T> | null;
  readonly corrupted?: boolean;
  readonly errorCode?: TakvinIdbErrorCode;
}

export interface TakvinIdbClearResult {
  readonly ok: boolean;
  readonly backend: TakvinIdbBackendKind;
  readonly deletedCount: number;
  readonly errorCode?: TakvinIdbErrorCode;
}

export interface TakvinIdbMigrationOptions<T = unknown> {
  readonly storage?: StorageLike | null;
  readonly legacyKey: string;
  readonly scope: TakvinIdbScope;
  readonly removeLegacyOnSuccess?: boolean;
  readonly nowMs?: number;
  readonly migratePayload?: (rawPayload: unknown, detectedVersion: number) => T;
}

export interface TakvinIdbMigrationResult<T = unknown> {
  readonly ok: boolean;
  readonly migrated: boolean;
  readonly backend: TakvinIdbBackendKind;
  readonly sourceVersion: number | null;
  readonly targetSchemaVersion: number | null;
  readonly removedLegacy: boolean;
  readonly value: T | null;
  readonly reason?: TakvinIdbErrorCode;
}

export interface TakvinIndexedDbStorageOptions {
  readonly dbName?: string;
  readonly storeName?: string;
  readonly dbVersion?: number;
  readonly indexedDB?: IDBFactory | null;
  readonly forceMemoryFallback?: boolean;
}

export interface TakvinIndexedDbStorage {
  getBackendKind(): Promise<TakvinIdbBackendKind>;
  setItem<T>(scope: TakvinIdbScope, value: T, options?: TakvinIdbWriteOptions): Promise<TakvinIdbWriteResult<T>>;
  getItem<T>(scope: TakvinIdbScope): Promise<TakvinIdbReadResult<T>>;
  removeItem(scope: TakvinIdbScope): Promise<boolean>;
  listKeysForSave(saveId: string, realmId?: string | null): Promise<string[]>;
  clearSave(saveId: string, realmId?: string | null): Promise<TakvinIdbClearResult>;
  migrateFromLocalStorage<T = unknown>(
    options: TakvinIdbMigrationOptions<T>,
  ): Promise<TakvinIdbMigrationResult<T>>;
  close(): void;
  resetMemoryStore(): void;
}

const CHECKSUM_HEX_REGEX = /^[0-9a-f]{8}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function sanitizeRealmId(realmId: unknown): string | null {
  const clean = normalizeTrimmedString(realmId);
  return clean.length > 0 ? clean : null;
}

function sanitizeTimestampMs(rawMs: unknown): number {
  if (typeof rawMs === 'number' && Number.isFinite(rawMs) && rawMs >= 0) {
    return Math.floor(rawMs);
  }
  return Date.now();
}

function sanitizeSchemaVersion(rawVersion: unknown): number {
  if (typeof rawVersion === 'number' && Number.isFinite(rawVersion) && rawVersion >= 0) {
    const floored = Math.floor(rawVersion);
    return floored >= TAKVIN_IDB_SCHEMA_VERSION ? floored : TAKVIN_IDB_SCHEMA_VERSION;
  }
  return TAKVIN_IDB_SCHEMA_VERSION;
}

function computeUtf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 < text.length) {
        const nextCode = text.charCodeAt(i + 1);
        if (nextCode >= 0xdc00 && nextCode <= 0xdfff) {
          bytes += 4;
          i += 1;
          continue;
        }
      }
      bytes += 3;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return typeof error === 'string' && error.toLowerCase().includes('quota');
  }
  const errObj = error as { name?: unknown; code?: unknown; message?: unknown };
  const name = typeof errObj.name === 'string' ? errObj.name : '';
  const message = typeof errObj.message === 'string' ? errObj.message.toLowerCase() : '';
  const code = typeof errObj.code === 'number' ? errObj.code : -1;
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014 ||
    message.includes('quota')
  );
}

/**
 * Builds a collision-proof key bound to `saveId`, optional `realmId`, and `namespace`.
 * Returns an empty string if `saveId` or `namespace` is blank.
 */
export function buildTakvinIdbKey(scope: TakvinIdbScope): string {
  const saveId = normalizeTrimmedString(scope?.saveId);
  const namespace = normalizeTrimmedString(scope?.namespace);
  if (!saveId || !namespace) {
    return '';
  }
  const realmId = sanitizeRealmId(scope?.realmId);
  const encSave = encodeURIComponent(saveId);
  const encNs = encodeURIComponent(namespace);
  if (realmId) {
    return `save:${encSave}::realm:${encodeURIComponent(realmId)}::ns:${encNs}`;
  }
  return `save:${encSave}::ns:${encNs}`;
}

/**
 * Validates and verifies a raw stored record envelope, including checksum and
 * `schemaVersion` integrity. Returns `null` if malformed or corrupted.
 */
export function validateTakvinIdbRecord<T>(raw: unknown): TakvinIdbRecord<T> | null {
  if (!isPlainObject(raw)) {
    return null;
  }
  const key = normalizeTrimmedString(raw.key);
  const saveId = normalizeTrimmedString(raw.saveId);
  const namespace = normalizeTrimmedString(raw.namespace);
  const realmId = raw.realmId === null || raw.realmId === undefined ? null : sanitizeRealmId(raw.realmId);
  if (!key || !saveId || !namespace) {
    return null;
  }
  const expectedKey = buildTakvinIdbKey({ saveId, namespace, realmId });
  if (key !== expectedKey) {
    return null;
  }

  if (
    typeof raw.schemaVersion !== 'number' ||
    !Number.isFinite(raw.schemaVersion) ||
    raw.schemaVersion < TAKVIN_IDB_SCHEMA_VERSION
  ) {
    return null;
  }
  if (
    typeof raw.updatedAtMs !== 'number' ||
    !Number.isFinite(raw.updatedAtMs) ||
    raw.updatedAtMs < 0
  ) {
    return null;
  }
  if (
    typeof raw.byteLength !== 'number' ||
    !Number.isFinite(raw.byteLength) ||
    raw.byteLength < 0
  ) {
    return null;
  }
  if (typeof raw.checksum !== 'string' || !CHECKSUM_HEX_REGEX.test(raw.checksum)) {
    return null;
  }
  if (!('payload' in raw) || raw.payload === undefined) {
    return null;
  }

  let serialized: string;
  try {
    const out = JSON.stringify(raw.payload);
    if (typeof out !== 'string') {
      return null;
    }
    serialized = out;
  } catch {
    return null;
  }

  if (computeLightweightChecksum(serialized) !== raw.checksum) {
    return null;
  }
  if (computeUtf8ByteLength(serialized) !== raw.byteLength) {
    return null;
  }

  return {
    key,
    saveId,
    realmId,
    namespace,
    schemaVersion: Math.floor(raw.schemaVersion),
    updatedAtMs: Math.floor(raw.updatedAtMs),
    byteLength: Math.floor(raw.byteLength),
    checksum: raw.checksum,
    payload: raw.payload as T,
  };
}

function createRecordEnvelope<T>(
  scope: TakvinIdbScope,
  payload: T,
  options?: TakvinIdbWriteOptions,
): TakvinIdbRecord<T> | null {
  const saveId = normalizeTrimmedString(scope?.saveId);
  const namespace = normalizeTrimmedString(scope?.namespace);
  const realmId = sanitizeRealmId(scope?.realmId);
  const key = buildTakvinIdbKey({ saveId, namespace, realmId });
  if (!key) {
    return null;
  }

  // Infer schemaVersion from payload when available so future versions (> 2) are never downgraded
  const payloadVersion =
    isPlainObject(payload) && typeof payload.schemaVersion === 'number'
      ? payload.schemaVersion
      : undefined;
  const schemaVersion = sanitizeSchemaVersion(options?.schemaVersion ?? payloadVersion);
  const updatedAtMs = sanitizeTimestampMs(options?.nowMs);

  let serialized: string;
  try {
    const out = JSON.stringify(payload);
    if (typeof out !== 'string') {
      return null;
    }
    serialized = out;
  } catch {
    return null;
  }

  // Clone via JSON round-trip so callers mutating objects after setItem cannot corrupt memory fallback
  const clonedPayload = JSON.parse(serialized) as T;

  return {
    key,
    saveId,
    realmId,
    namespace,
    schemaVersion,
    updatedAtMs,
    byteLength: computeUtf8ByteLength(serialized),
    checksum: computeLightweightChecksum(serialized),
    payload: clonedPayload,
  };
}

function resolveDefaultIndexedDB(): IDBFactory | null {
  try {
    const candidate = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
    if (candidate && typeof candidate.open === 'function') {
      return candidate;
    }
  } catch {
    // Accessing indexedDB in sandboxed iframes can throw SecurityError
  }
  return null;
}

function resolveDefaultLocalStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore SecurityError in restricted WebViews
  }
  return null;
}

function isStorageLike(value: unknown): value is StorageLike {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const s = value as Partial<StorageLike>;
  return (
    typeof s.getItem === 'function' &&
    typeof s.setItem === 'function' &&
    typeof s.removeItem === 'function'
  );
}

/**
 * Creates a scoped, async IndexedDB storage instance with automatic in-memory fallback.
 */
export function createTakvinIndexedDbStorage(
  options?: TakvinIndexedDbStorageOptions,
): TakvinIndexedDbStorage {
  const dbName = normalizeTrimmedString(options?.dbName) || TAKVIN_IDB_NAME;
  const storeName = normalizeTrimmedString(options?.storeName) || TAKVIN_IDB_STORE_NAME;
  const dbVersion =
    typeof options?.dbVersion === 'number' &&
    Number.isFinite(options.dbVersion) &&
    options.dbVersion >= 1
      ? Math.floor(options.dbVersion)
      : TAKVIN_IDB_VERSION;
  const forceMemoryFallback = options?.forceMemoryFallback === true;
  const hasExplicitFactory = options !== undefined && 'indexedDB' in options;

  const memoryStore = new Map<string, TakvinIdbRecord>();
  let dbPromise: Promise<IDBDatabase | null> | null = null;
  let activeBackend: TakvinIdbBackendKind | null = null;

  async function openDatabase(): Promise<IDBDatabase | null> {
    if (forceMemoryFallback) {
      activeBackend = 'memory';
      return null;
    }
    if (dbPromise) {
      return dbPromise;
    }

    const factory = hasExplicitFactory ? options?.indexedDB ?? null : resolveDefaultIndexedDB();
    if (!factory || typeof factory.open !== 'function') {
      activeBackend = 'memory';
      return null;
    }

    dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      let settled = false;
      const finish = (db: IDBDatabase | null) => {
        if (settled) return;
        settled = true;
        activeBackend = db ? 'indexeddb' : 'memory';
        resolve(db);
      };

      try {
        const request = factory.open(dbName, dbVersion);

        request.onupgradeneeded = () => {
          try {
            const db = request.result;
            let store: IDBObjectStore;
            if (!db.objectStoreNames.contains(storeName)) {
              store = db.createObjectStore(storeName, { keyPath: 'key' });
            } else {
              store = request.transaction!.objectStore(storeName);
            }
            if (!store.indexNames.contains('by_saveId')) {
              store.createIndex('by_saveId', 'saveId', { unique: false });
            }
            if (!store.indexNames.contains('by_save_realm')) {
              store.createIndex('by_save_realm', ['saveId', 'realmId'], { unique: false });
            }
          } catch {
            // If upgrade fails, onerror/catch falls back safely to memory
          }
        };

        request.onsuccess = () => {
          const db = request.result;
          try {
            db.onversionchange = () => {
              try {
                db.close();
              } catch {
                // Ignore close error
              }
              dbPromise = null;
            };
          } catch {
            // Ignore minimal mock IDBDatabase implementations
          }
          finish(db);
        };

        request.onerror = () => {
          dbPromise = null;
          finish(null);
        };

        request.onblocked = () => {
          dbPromise = null;
          finish(null);
        };
      } catch {
        dbPromise = null;
        finish(null);
      }
    });

    return dbPromise;
  }

  async function getBackendKind(): Promise<TakvinIdbBackendKind> {
    const db = await openDatabase();
    return db ? 'indexeddb' : 'memory';
  }

  async function setItem<T>(
    scope: TakvinIdbScope,
    value: T,
    writeOptions?: TakvinIdbWriteOptions,
  ): Promise<TakvinIdbWriteResult<T>> {
    const key = buildTakvinIdbKey(scope);
    if (!key) {
      return {
        ok: false,
        backend: activeBackend ?? 'memory',
        key: '',
        record: null,
        errorCode: 'INVALID_SCOPE',
      };
    }

    const record = createRecordEnvelope(scope, value, writeOptions);
    if (!record) {
      return {
        ok: false,
        backend: activeBackend ?? 'memory',
        key,
        record: null,
        errorCode: 'SERIALIZE_ERROR',
      };
    }

    const db = await openDatabase();
    if (!db) {
      memoryStore.set(key, record);
      return {
        ok: true,
        backend: 'memory',
        key,
        record,
      };
    }

    return new Promise<TakvinIdbWriteResult<T>>((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const putReq = store.put(record);
        let settled = false;

        const fail = (error: unknown) => {
          if (settled) return;
          settled = true;
          resolve({
            ok: false,
            backend: 'indexeddb',
            key,
            record: null,
            errorCode: isQuotaError(error) ? 'QUOTA_EXCEEDED' : 'IDB_ERROR',
          });
        };

        putReq.onerror = () => fail(putReq.error);
        tx.onerror = () => fail(tx.error);
        tx.onabort = () => fail(tx.error);
        tx.oncomplete = () => {
          if (settled) return;
          settled = true;
          resolve({
            ok: true,
            backend: 'indexeddb',
            key,
            record,
          });
        };
      } catch (error) {
        resolve({
          ok: false,
          backend: 'indexeddb',
          key,
          record: null,
          errorCode: isQuotaError(error) ? 'QUOTA_EXCEEDED' : 'IDB_ERROR',
        });
      }
    });
  }

  async function getItem<T>(scope: TakvinIdbScope): Promise<TakvinIdbReadResult<T>> {
    const key = buildTakvinIdbKey(scope);
    if (!key) {
      return {
        found: false,
        backend: activeBackend ?? 'memory',
        key: '',
        value: null,
        record: null,
        errorCode: 'INVALID_SCOPE',
      };
    }

    const db = await openDatabase();
    if (!db) {
      const raw = memoryStore.get(key);
      if (raw === undefined) {
        return {
          found: false,
          backend: 'memory',
          key,
          value: null,
          record: null,
        };
      }
      const validated = validateTakvinIdbRecord<T>(raw);
      if (!validated) {
        return {
          found: false,
          backend: 'memory',
          key,
          value: null,
          record: null,
          corrupted: true,
          errorCode: 'CORRUPT_RECORD',
        };
      }
      // Clone payload on return so callers cannot mutate the stored copy in place
      const clonedValue = JSON.parse(JSON.stringify(validated.payload)) as T;
      return {
        found: true,
        backend: 'memory',
        key,
        value: clonedValue,
        record: { ...validated, payload: clonedValue },
      };
    }

    return new Promise<TakvinIdbReadResult<T>>((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const getReq = store.get(key);

        getReq.onsuccess = () => {
          const raw = getReq.result;
          if (raw === undefined || raw === null) {
            resolve({
              found: false,
              backend: 'indexeddb',
              key,
              value: null,
              record: null,
            });
            return;
          }
          const validated = validateTakvinIdbRecord<T>(raw);
          if (!validated) {
            resolve({
              found: false,
              backend: 'indexeddb',
              key,
              value: null,
              record: null,
              corrupted: true,
              errorCode: 'CORRUPT_RECORD',
            });
            return;
          }
          resolve({
            found: true,
            backend: 'indexeddb',
            key,
            value: validated.payload,
            record: validated,
          });
        };

        getReq.onerror = () => {
          resolve({
            found: false,
            backend: 'indexeddb',
            key,
            value: null,
            record: null,
            errorCode: 'IDB_ERROR',
          });
        };
      } catch {
        resolve({
          found: false,
          backend: 'indexeddb',
          key,
          value: null,
          record: null,
          errorCode: 'IDB_ERROR',
        });
      }
    });
  }

  async function removeItem(scope: TakvinIdbScope): Promise<boolean> {
    const key = buildTakvinIdbKey(scope);
    if (!key) {
      return false;
    }

    const db = await openDatabase();
    if (!db) {
      return memoryStore.delete(key);
    }

    return new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const delReq = store.delete(key);
        let settled = false;
        delReq.onerror = () => {
          if (!settled) {
            settled = true;
            resolve(false);
          }
        };
        tx.onerror = () => {
          if (!settled) {
            settled = true;
            resolve(false);
          }
        };
        tx.onabort = () => {
          if (!settled) {
            settled = true;
            resolve(false);
          }
        };
        tx.oncomplete = () => {
          if (!settled) {
            settled = true;
            resolve(true);
          }
        };
      } catch {
        resolve(false);
      }
    });
  }

  async function listKeysForSave(saveId: string, realmId?: string | null): Promise<string[]> {
    const cleanSaveId = normalizeTrimmedString(saveId);
    if (!cleanSaveId) {
      return [];
    }
    const cleanRealmId = realmId === undefined ? undefined : sanitizeRealmId(realmId);

    const db = await openDatabase();
    if (!db) {
      const keys: string[] = [];
      for (const [k, rec] of memoryStore.entries()) {
        if (rec.saveId !== cleanSaveId) continue;
        if (cleanRealmId !== undefined && rec.realmId !== cleanRealmId) continue;
        keys.push(k);
      }
      return keys;
    }

    return new Promise<string[]>((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const keys: string[] = [];
        let cursorReq: IDBRequest<IDBCursorWithValue | null>;

        if (cleanRealmId !== undefined && cleanRealmId !== null && store.indexNames.contains('by_save_realm')) {
          cursorReq = store.index('by_save_realm').openCursor(IDBKeyRange.only([cleanSaveId, cleanRealmId]));
        } else if (store.indexNames.contains('by_saveId')) {
          cursorReq = store.index('by_saveId').openCursor(IDBKeyRange.only(cleanSaveId));
        } else {
          cursorReq = store.openCursor();
        }

        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) {
            resolve(keys);
            return;
          }
          const rec = cursor.value as Partial<TakvinIdbRecord> | undefined;
          if (
            rec &&
            typeof rec.key === 'string' &&
            rec.saveId === cleanSaveId &&
            (cleanRealmId === undefined || (rec.realmId ?? null) === cleanRealmId)
          ) {
            keys.push(rec.key);
          }
          cursor.continue();
        };

        cursorReq.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  async function clearSave(saveId: string, realmId?: string | null): Promise<TakvinIdbClearResult> {
    const cleanSaveId = normalizeTrimmedString(saveId);
    if (!cleanSaveId) {
      return {
        ok: false,
        backend: activeBackend ?? 'memory',
        deletedCount: 0,
        errorCode: 'INVALID_SCOPE',
      };
    }
    const cleanRealmId = realmId === undefined ? undefined : sanitizeRealmId(realmId);

    const db = await openDatabase();
    if (!db) {
      let deletedCount = 0;
      for (const [k, rec] of Array.from(memoryStore.entries())) {
        if (rec.saveId !== cleanSaveId) continue;
        if (cleanRealmId !== undefined && rec.realmId !== cleanRealmId) continue;
        memoryStore.delete(k);
        deletedCount += 1;
      }
      return {
        ok: true,
        backend: 'memory',
        deletedCount,
      };
    }

    return new Promise<TakvinIdbClearResult>((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        let deletedCount = 0;
        let settled = false;

        const finish = (ok: boolean, errorCode?: TakvinIdbErrorCode) => {
          if (settled) return;
          settled = true;
          resolve({
            ok,
            backend: 'indexeddb',
            deletedCount,
            ...(errorCode ? { errorCode } : {}),
          });
        };

        let cursorReq: IDBRequest<IDBCursorWithValue | null>;
        if (cleanRealmId !== undefined && cleanRealmId !== null && store.indexNames.contains('by_save_realm')) {
          cursorReq = store.index('by_save_realm').openCursor(IDBKeyRange.only([cleanSaveId, cleanRealmId]));
        } else if (store.indexNames.contains('by_saveId')) {
          cursorReq = store.index('by_saveId').openCursor(IDBKeyRange.only(cleanSaveId));
        } else {
          cursorReq = store.openCursor();
        }

        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) {
            return;
          }
          const rec = cursor.value as Partial<TakvinIdbRecord> | undefined;
          if (
            rec &&
            rec.saveId === cleanSaveId &&
            (cleanRealmId === undefined || (rec.realmId ?? null) === cleanRealmId)
          ) {
            cursor.delete();
            deletedCount += 1;
          }
          cursor.continue();
        };

        cursorReq.onerror = () => finish(false, 'IDB_ERROR');
        tx.onerror = () => finish(false, 'IDB_ERROR');
        tx.onabort = () => finish(false, 'IDB_ERROR');
        tx.oncomplete = () => finish(true);
      } catch {
        resolve({
          ok: false,
          backend: 'indexeddb',
          deletedCount: 0,
          errorCode: 'IDB_ERROR',
        });
      }
    });
  }

  async function migrateFromLocalStorage<T = unknown>(
    migrationOptions: TakvinIdbMigrationOptions<T>,
  ): Promise<TakvinIdbMigrationResult<T>> {
    const scope = migrationOptions?.scope;
    const key = buildTakvinIdbKey(scope);
    const legacyKey = normalizeTrimmedString(migrationOptions?.legacyKey);
    const backend = await getBackendKind();

    if (!key || !legacyKey) {
      return {
        ok: false,
        migrated: false,
        backend,
        sourceVersion: null,
        targetSchemaVersion: null,
        removedLegacy: false,
        value: null,
        reason: 'INVALID_SCOPE',
      };
    }

    const storage =
      migrationOptions.storage !== undefined ? migrationOptions.storage : resolveDefaultLocalStorage();
    if (!isStorageLike(storage)) {
      return {
        ok: false,
        migrated: false,
        backend,
        sourceVersion: null,
        targetSchemaVersion: null,
        removedLegacy: false,
        value: null,
        reason: 'NO_LEGACY_DATA',
      };
    }

    let rawLegacy: string | null = null;
    try {
      rawLegacy = storage.getItem(legacyKey);
    } catch {
      rawLegacy = null;
    }

    if (typeof rawLegacy !== 'string' || rawLegacy.trim().length === 0) {
      return {
        ok: true,
        migrated: false,
        backend,
        sourceVersion: null,
        targetSchemaVersion: null,
        removedLegacy: false,
        value: null,
        reason: 'NO_LEGACY_DATA',
      };
    }

    // Parse either a resilient SaveBackupEnvelope or a raw legacy JSON payload
    let extractedPayload: unknown = null;
    let detectedVersion = 0;

    const envelope = parseAndValidateBackupEnvelope<unknown>(rawLegacy);
    if (envelope) {
      extractedPayload = envelope.payload;
      detectedVersion =
        isPlainObject(envelope.payload) && typeof envelope.payload.schemaVersion === 'number' && Number.isFinite(envelope.payload.schemaVersion)
          ? Math.floor(envelope.payload.schemaVersion)
          : envelope.meta.schemaVersion;
    } else {
      try {
        const parsed: unknown = JSON.parse(rawLegacy);
        if (parsed === null || parsed === undefined) {
          return {
            ok: false,
            migrated: false,
            backend,
            sourceVersion: null,
            targetSchemaVersion: null,
            removedLegacy: false,
            value: null,
            reason: 'CORRUPT_RECORD',
          };
        }
        extractedPayload = parsed;
        if (isPlainObject(parsed) && typeof parsed.schemaVersion === 'number' && Number.isFinite(parsed.schemaVersion)) {
          detectedVersion = Math.floor(parsed.schemaVersion);
        }
      } catch {
        return {
          ok: false,
          migrated: false,
          backend,
          sourceVersion: null,
          targetSchemaVersion: null,
          removedLegacy: false,
          value: null,
          reason: 'CORRUPT_RECORD',
        };
      }
    }

    // Never overwrite a valid, already-migrated record in IndexedDB that is newer or equal
    const existing = await getItem<T>(scope);
    if (existing.found && existing.record) {
      const legacyTimestampMs =
        isPlainObject(extractedPayload) && typeof extractedPayload.updatedAtMs === 'number' && Number.isFinite(extractedPayload.updatedAtMs)
          ? extractedPayload.updatedAtMs
          : envelope?.meta.savedAtMs ?? 0;

      if (existing.record.updatedAtMs >= legacyTimestampMs) {
        return {
          ok: true,
          migrated: false,
          backend: existing.backend,
          sourceVersion: detectedVersion,
          targetSchemaVersion: existing.record.schemaVersion,
          removedLegacy: false,
          value: existing.value,
          reason: 'MIGRATION_SKIPPED_NEWER',
        };
      }
    }

    const finalPayload: T = migrationOptions.migratePayload
      ? migrationOptions.migratePayload(extractedPayload, detectedVersion)
      : (extractedPayload as T);

    const targetSchemaVersion = sanitizeSchemaVersion(
      isPlainObject(finalPayload) && typeof finalPayload.schemaVersion === 'number'
        ? finalPayload.schemaVersion
        : detectedVersion,
    );

    const writeResult = await setItem<T>(scope, finalPayload, {
      schemaVersion: targetSchemaVersion,
      nowMs: migrationOptions.nowMs,
    });

    if (!writeResult.ok || !writeResult.record) {
      return {
        ok: false,
        migrated: false,
        backend: writeResult.backend,
        sourceVersion: detectedVersion,
        targetSchemaVersion: null,
        removedLegacy: false,
        value: null,
        reason: writeResult.errorCode ?? 'IDB_ERROR',
      };
    }

    // Read-back checksum verification before optionally removing legacy localStorage key
    let removedLegacy = false;
    if (migrationOptions.removeLegacyOnSuccess === true) {
      const verify = await getItem<T>(scope);
      if (verify.found && verify.record?.checksum === writeResult.record.checksum) {
        try {
          storage.removeItem(legacyKey);
          removedLegacy = true;
        } catch {
          removedLegacy = false;
        }
      }
    }

    return {
      ok: true,
      migrated: true,
      backend: writeResult.backend,
      sourceVersion: detectedVersion,
      targetSchemaVersion: writeResult.record.schemaVersion,
      removedLegacy,
      value: writeResult.record.payload,
    };
  }

  function close(): void {
    if (!dbPromise) return;
    const pending = dbPromise;
    dbPromise = null;
    activeBackend = null;
    void pending
      .then((db) => {
        try {
          db?.close();
        } catch {
          // Ignore close error
        }
      })
      .catch(() => {
        // Ignore close rejection
      });
  }

  function resetMemoryStore(): void {
    memoryStore.clear();
  }

  return {
    getBackendKind,
    setItem,
    getItem,
    removeItem,
    listKeysForSave,
    clearSave,
    migrateFromLocalStorage,
    close,
    resetMemoryStore,
  };
}

/** Shared default async IndexedDB storage instance (lazy-initialized on first call). */
export const defaultTakvinIdbStorage: TakvinIndexedDbStorage = createTakvinIndexedDbStorage();

export function getTakvinIdbBackendKind(): Promise<TakvinIdbBackendKind> {
  return defaultTakvinIdbStorage.getBackendKind();
}

export function setTakvinIdbItem<T>(
  scope: TakvinIdbScope,
  value: T,
  options?: TakvinIdbWriteOptions,
): Promise<TakvinIdbWriteResult<T>> {
  return defaultTakvinIdbStorage.setItem(scope, value, options);
}

export function getTakvinIdbItem<T>(scope: TakvinIdbScope): Promise<TakvinIdbReadResult<T>> {
  return defaultTakvinIdbStorage.getItem<T>(scope);
}

export function removeTakvinIdbItem(scope: TakvinIdbScope): Promise<boolean> {
  return defaultTakvinIdbStorage.removeItem(scope);
}

export function listTakvinIdbKeysForSave(
  saveId: string,
  realmId?: string | null,
): Promise<string[]> {
  return defaultTakvinIdbStorage.listKeysForSave(saveId, realmId);
}

export function clearTakvinIdbForSave(
  saveId: string,
  realmId?: string | null,
): Promise<TakvinIdbClearResult> {
  return defaultTakvinIdbStorage.clearSave(saveId, realmId);
}

export function migrateLocalStorageKeyToTakvinIdb<T = unknown>(
  options: TakvinIdbMigrationOptions<T>,
): Promise<TakvinIdbMigrationResult<T>> {
  return defaultTakvinIdbStorage.migrateFromLocalStorage<T>(options);
}
