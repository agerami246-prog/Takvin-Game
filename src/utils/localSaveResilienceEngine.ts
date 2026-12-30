/**
 * Pure, deterministic, SSR/test-safe local-save resilience engine
 * (Stability & UX Overhaul — Phase 13, Wave 3).
 *
 * Guarantees:
 * - Zero side effects on import (safe in Node, Vitest, SSR, and restricted WebViews).
 * - Strictly preserves `schemaVersion: 2` persistence contracts.
 * - Deterministic FNV-1a 32-bit integrity checksums without external dependencies.
 * - Automatic pre-mutation backup rotation and QuotaExceededError recovery.
 */

export const LOCAL_SAVE_SCHEMA_VERSION = 2 as const;

export type SaveHealthStatus =
  | 'idle'
  | 'saving'
  | 'saved_local'
  | 'offline_local_only'
  | 'backup_restored'
  | 'quota_warning'
  | 'save_error';

export type SaveSnapshotMetadata = {
  readonly schemaVersion: 2;
  readonly savedAtMs: number;
  readonly reason: string;
  readonly byteLength: number;
  readonly checksum: string;
};

export type SaveBackupEnvelope<T = unknown> = {
  readonly meta: SaveSnapshotMetadata;
  readonly payload: T;
  readonly subsystemLocalState?: Record<string, string>;
};

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export type SaveWriteErrorCode =
  | 'NO_STORAGE'
  | 'QUOTA_EXCEEDED'
  | 'SERIALIZE_ERROR'
  | 'WRITE_ERROR';

export type ResilientWriteOptions = {
  readonly reason?: string;
  readonly nowMs?: number;
  readonly createPreMutationBackup?: boolean;
  readonly subsystemLocalState?: Record<string, string>;
};

export type ResilientWriteResult = {
  readonly ok: boolean;
  readonly status: SaveHealthStatus;
  readonly meta: SaveSnapshotMetadata | null;
  readonly errorCode?: SaveWriteErrorCode;
};

export type ResilientLoadResult<T> = {
  readonly payload: T | null;
  readonly source: 'primary' | 'backup' | 'none';
  readonly status: SaveHealthStatus;
};

export type SaveStatusLabelFa = {
  readonly labelFa: string;
  readonly tone: 'neutral' | 'success' | 'warning' | 'error';
};

const FNV1A_32_OFFSET_BASIS = 0x811c9dc5;
const FNV1A_32_PRIME = 0x01000193;
const CHECKSUM_HEX_REGEX = /^[0-9a-f]{8}$/;

const SAVE_STATUS_LABELS_FA: Record<SaveHealthStatus, SaveStatusLabelFa> = {
  idle: {
    labelFa: 'آماده ذخیره‌سازی',
    tone: 'neutral',
  },
  saving: {
    labelFa: 'در حال ذخیره محلی...',
    tone: 'neutral',
  },
  saved_local: {
    labelFa: 'ذخیره محلی انجام شد ✓',
    tone: 'success',
  },
  offline_local_only: {
    labelFa: 'ذخیره آفلاین فعال',
    tone: 'warning',
  },
  backup_restored: {
    labelFa: 'بازیابی از بکاپ خودکار ✓',
    tone: 'warning',
  },
  quota_warning: {
    labelFa: 'هشدار فضای ذخیره',
    tone: 'warning',
  },
  save_error: {
    labelFa: 'خطا در ذخیره محلی',
    tone: 'error',
  },
};

function computeUtf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      // Surrogate pair encodes a 4-byte UTF-8 sequence if followed by low surrogate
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

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStorageLike(storage: unknown): storage is StorageLike {
  if (!storage || typeof storage !== 'object') {
    return false;
  }
  const candidate = storage as Partial<StorageLike>;
  return (
    typeof candidate.getItem === 'function' &&
    typeof candidate.setItem === 'function' &&
    typeof candidate.removeItem === 'function'
  );
}

function isQuotaExceededStorageError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    if (typeof error === 'string') {
      return error.toLowerCase().includes('quota');
    }
    return false;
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
    message.includes('quota') ||
    message.includes('storage full') ||
    message.includes('exceeded the quota')
  );
}

function looksLikeBackupEnvelope(parsed: Record<string, unknown>): boolean {
  if (!('meta' in parsed) || !isPlainObject(parsed.meta)) {
    return false;
  }
  const meta = parsed.meta;
  return (
    'checksum' in meta ||
    'byteLength' in meta ||
    'savedAtMs' in meta ||
    ('schemaVersion' in meta && 'payload' in parsed)
  );
}

function parseLegacyRawSave<T>(raw: string | null | undefined): T | null {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) {
      return null;
    }
    // Never accept a corrupted or incompatible SaveBackupEnvelope as a legacy save
    if (looksLikeBackupEnvelope(parsed)) {
      return null;
    }
    if (
      'schemaVersion' in parsed &&
      parsed.schemaVersion !== undefined &&
      (typeof parsed.schemaVersion !== 'number' ||
        !Number.isFinite(parsed.schemaVersion) ||
        parsed.schemaVersion > LOCAL_SAVE_SCHEMA_VERSION)
    ) {
      return null;
    }
    return parsed as T;
  } catch {
    return null;
  }
}

/**
 * Deterministic, fast FNV-1a 32-bit hex checksum to detect truncated or
 * corrupted local JSON payloads without external dependencies.
 */
export function computeLightweightChecksum(serialized: string): string {
  const safeInput = typeof serialized === 'string' ? serialized : '';
  let hash = FNV1A_32_OFFSET_BASIS;

  for (let i = 0; i < safeInput.length; i += 1) {
    hash ^= safeInput.charCodeAt(i);
    hash = Math.imul(hash, FNV1A_32_PRIME);
  }

  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Wraps a `schemaVersion: 2` payload with timestamp, reason, UTF-8 byteLength,
 * and deterministic integrity checksum.
 */
export function createSaveBackupEnvelope<T>(
  payload: T,
  reason: string,
  nowMs?: number,
  subsystemLocalState?: Record<string, string>,
): SaveBackupEnvelope<T> {
  const safeReason =
    typeof reason === 'string' && reason.trim().length > 0 ? reason.trim() : 'autosave';
  const safeNowMs =
    typeof nowMs === 'number' && Number.isFinite(nowMs) && nowMs >= 0
      ? Math.floor(nowMs)
      : Date.now();

  const serializedPayload = JSON.stringify(payload);
  if (typeof serializedPayload !== 'string') {
    throw new TypeError('Save payload is not JSON-serializable.');
  }

  const meta: SaveSnapshotMetadata = {
    schemaVersion: LOCAL_SAVE_SCHEMA_VERSION,
    savedAtMs: safeNowMs,
    reason: safeReason,
    byteLength: computeUtf8ByteLength(serializedPayload),
    checksum: computeLightweightChecksum(serializedPayload),
  };

  const hasSubsystems =
    subsystemLocalState &&
    isPlainObject(subsystemLocalState) &&
    Object.keys(subsystemLocalState).length > 0;

  return {
    meta,
    payload,
    ...(hasSubsystems ? { subsystemLocalState } : {}),
  };
}

/**
 * Safely parses JSON and validates `meta.schemaVersion === 2`, metadata fields,
 * and payload checksum integrity. Returns `null` cleanly on any corruption.
 */
export function parseAndValidateBackupEnvelope<T>(
  raw: string | null | undefined,
): SaveBackupEnvelope<T> | null {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) {
      return null;
    }

    const meta = parsed.meta;
    if (!isPlainObject(meta) || !('payload' in parsed) || parsed.payload === undefined) {
      return null;
    }

    if (meta.schemaVersion !== LOCAL_SAVE_SCHEMA_VERSION) {
      return null;
    }

    if (
      typeof meta.savedAtMs !== 'number' ||
      !Number.isFinite(meta.savedAtMs) ||
      meta.savedAtMs < 0
    ) {
      return null;
    }

    if (typeof meta.reason !== 'string' || meta.reason.trim().length === 0) {
      return null;
    }

    if (
      typeof meta.byteLength !== 'number' ||
      !Number.isFinite(meta.byteLength) ||
      meta.byteLength < 0
    ) {
      return null;
    }

    if (typeof meta.checksum !== 'string' || !CHECKSUM_HEX_REGEX.test(meta.checksum)) {
      return null;
    }

    const reserializedPayload = JSON.stringify(parsed.payload);
    if (typeof reserializedPayload !== 'string') {
      return null;
    }

    const expectedChecksum = computeLightweightChecksum(reserializedPayload);
    if (expectedChecksum !== meta.checksum) {
      return null;
    }

    const expectedByteLength = computeUtf8ByteLength(reserializedPayload);
    if (expectedByteLength !== meta.byteLength) {
      return null;
    }

    let validatedSubsystems: Record<string, string> | undefined;
    if (isPlainObject(parsed.subsystemLocalState)) {
      const cleanMap: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed.subsystemLocalState)) {
        if (typeof v === 'string' && v.length > 0) {
          cleanMap[k] = v;
        }
      }
      if (Object.keys(cleanMap).length > 0) {
        validatedSubsystems = cleanMap;
      }
    }

    return {
      meta: {
        schemaVersion: LOCAL_SAVE_SCHEMA_VERSION,
        savedAtMs: meta.savedAtMs,
        reason: meta.reason,
        byteLength: meta.byteLength,
        checksum: meta.checksum,
      },
      payload: parsed.payload as T,
      ...(validatedSubsystems ? { subsystemLocalState: validatedSubsystems } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Writes a checksummed `schemaVersion: 2` save envelope to `primaryKey`.
 *
 * - When `createPreMutationBackup` is `true` and a valid existing primary save
 *   is present, copies it safely into `backupKey` BEFORE overwriting `primaryKey`.
 * - Catches `QuotaExceededError` and storage exceptions without ever throwing,
 *   reclaiming `backupKey` if needed to preserve `primaryKey`.
 */
export function writeResilientSaveWithBackup<T>(
  storage: StorageLike | null | undefined,
  primaryKey: string,
  backupKey: string,
  payload: T,
  options?: ResilientWriteOptions,
): ResilientWriteResult {
  if (
    !isStorageLike(storage) ||
    typeof primaryKey !== 'string' ||
    primaryKey.trim().length === 0
  ) {
    return {
      ok: false,
      status: 'save_error',
      meta: null,
      errorCode: 'NO_STORAGE',
    };
  }

  const safePrimaryKey = primaryKey.trim();
  const safeBackupKey = typeof backupKey === 'string' ? backupKey.trim() : '';
  const reason = options?.reason ?? 'autosave';
  const nowMs = options?.nowMs;

  let envelope: SaveBackupEnvelope<T>;
  let serializedEnvelope: string;
  try {
    envelope = createSaveBackupEnvelope(payload, reason, nowMs, options?.subsystemLocalState);
    serializedEnvelope = JSON.stringify(envelope);
  } catch {
    return {
      ok: false,
      status: 'save_error',
      meta: null,
      errorCode: 'SERIALIZE_ERROR',
    };
  }

  let backupQuotaHit = false;
  if (
    options?.createPreMutationBackup === true &&
    safeBackupKey.length > 0 &&
    safeBackupKey !== safePrimaryKey
  ) {
    let existingRaw: string | null = null;
    try {
      existingRaw = storage.getItem(safePrimaryKey);
    } catch {
      existingRaw = null;
    }

    let backupSerialized: string | null = null;
    if (existingRaw) {
      const existingEnvelope = parseAndValidateBackupEnvelope(existingRaw);
      if (existingEnvelope) {
        backupSerialized = JSON.stringify(existingEnvelope);
      } else {
        const legacyPayload = parseLegacyRawSave(existingRaw);
        if (legacyPayload !== null) {
          try {
            const wrappedLegacy = createSaveBackupEnvelope(
              legacyPayload,
              'pre_mutation_backup',
              nowMs,
            );
            backupSerialized = JSON.stringify(wrappedLegacy);
          } catch {
            backupSerialized = null;
          }
        }
      }
    }

    if (backupSerialized) {
      try {
        storage.setItem(safeBackupKey, backupSerialized);
      } catch (backupErr) {
        if (isQuotaExceededStorageError(backupErr)) {
          backupQuotaHit = true;
          try {
            storage.removeItem(safeBackupKey);
          } catch {
            // Ignore cleanup failure under quota pressure
          }
        }
        // Proceed to attempt saving primary payload even if backup rotation failed
      }
    }
  }

  try {
    storage.setItem(safePrimaryKey, serializedEnvelope);
    if (backupQuotaHit) {
      return {
        ok: true,
        status: 'quota_warning',
        meta: envelope.meta,
        errorCode: 'QUOTA_EXCEEDED',
      };
    }
    return {
      ok: true,
      status: 'saved_local',
      meta: envelope.meta,
    };
  } catch (writeErr) {
    if (isQuotaExceededStorageError(writeErr)) {
      if (safeBackupKey.length > 0 && safeBackupKey !== safePrimaryKey) {
        try {
          storage.removeItem(safeBackupKey);
        } catch {
          // Ignore cleanup error
        }
        try {
          storage.setItem(safePrimaryKey, serializedEnvelope);
          return {
            ok: true,
            status: 'quota_warning',
            meta: envelope.meta,
            errorCode: 'QUOTA_EXCEEDED',
          };
        } catch {
          // Still out of quota after clearing backup
        }
      }
      return {
        ok: false,
        status: 'quota_warning',
        meta: null,
        errorCode: 'QUOTA_EXCEEDED',
      };
    }

    return {
      ok: false,
      status: 'save_error',
      meta: null,
      errorCode: 'WRITE_ERROR',
    };
  }
}

/**
 * Loads `primaryKey` first; if missing or corrupted, automatically falls back
 * to `backupKey` and reports `source: 'backup'`, `status: 'backup_restored'`.
 *
 * Preserves full backward compatibility with pre-envelope legacy `schemaVersion: 2`
 * JSON saves stored in `primaryKey`.
 */
export function loadResilientSaveWithFallback<T>(
  storage: StorageLike | null | undefined,
  primaryKey: string,
  backupKey: string,
): ResilientLoadResult<T> {
  if (
    !isStorageLike(storage) ||
    typeof primaryKey !== 'string' ||
    primaryKey.trim().length === 0
  ) {
    return {
      payload: null,
      source: 'none',
      status: 'idle',
    };
  }

  const safePrimaryKey = primaryKey.trim();
  const safeBackupKey = typeof backupKey === 'string' ? backupKey.trim() : '';

  let rawPrimary: string | null = null;
  let hadReadError = false;
  try {
    rawPrimary = storage.getItem(safePrimaryKey);
  } catch {
    hadReadError = true;
    rawPrimary = null;
  }

  if (rawPrimary !== null && rawPrimary.trim().length > 0) {
    const validatedPrimary = parseAndValidateBackupEnvelope<T>(rawPrimary);
    if (validatedPrimary) {
      return {
        payload: validatedPrimary.payload,
        source: 'primary',
        status: 'saved_local',
      };
    }

    const legacyPrimary = parseLegacyRawSave<T>(rawPrimary);
    if (legacyPrimary !== null) {
      return {
        payload: legacyPrimary,
        source: 'primary',
        status: 'saved_local',
      };
    }
  }

  let rawBackup: string | null = null;
  if (safeBackupKey.length > 0 && safeBackupKey !== safePrimaryKey) {
    try {
      rawBackup = storage.getItem(safeBackupKey);
    } catch {
      hadReadError = true;
      rawBackup = null;
    }

    if (rawBackup !== null && rawBackup.trim().length > 0) {
      const validatedBackup = parseAndValidateBackupEnvelope<T>(rawBackup);
      if (validatedBackup) {
        return {
          payload: validatedBackup.payload,
          source: 'backup',
          status: 'backup_restored',
        };
      }

      const legacyBackup = parseLegacyRawSave<T>(rawBackup);
      if (legacyBackup !== null) {
        return {
          payload: legacyBackup,
          source: 'backup',
          status: 'backup_restored',
        };
      }
    }
  }

  const hadCorruptedContent =
    hadReadError ||
    (typeof rawPrimary === 'string' && rawPrimary.trim().length > 0) ||
    (typeof rawBackup === 'string' && rawBackup.trim().length > 0);

  return {
    payload: null,
    source: 'none',
    status: hadCorruptedContent ? 'save_error' : 'idle',
  };
}

/**
 * Returns a concise Persian label and semantic visual tone for any `SaveHealthStatus`.
 */
export function getSaveStatusLabelFa(status: SaveHealthStatus): SaveStatusLabelFa {
  return SAVE_STATUS_LABELS_FA[status] ?? SAVE_STATUS_LABELS_FA.idle;
}
