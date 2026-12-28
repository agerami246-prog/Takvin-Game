import { describe, expect, it } from 'vitest';
import {
  LOCAL_SAVE_SCHEMA_VERSION,
  computeLightweightChecksum,
  createSaveBackupEnvelope,
  getSaveStatusLabelFa,
  loadResilientSaveWithFallback,
  parseAndValidateBackupEnvelope,
  writeResilientSaveWithBackup,
  type SaveHealthStatus,
  type StorageLike,
} from '../localSaveResilienceEngine';

function createMemoryStorage(initial?: Record<string, string>): StorageLike & {
  readonly store: Map<string, string>;
} {
  const store = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    store,
    getItem(key: string): string | null {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
    removeItem(key: string): void {
      store.delete(key);
    },
  };
}

describe('localSaveResilienceEngine — Checksum & Envelope Validation', () => {
  it('computeLightweightChecksum is deterministic and changes when payload changes', () => {
    const sampleA = JSON.stringify({ schemaVersion: 2, gold: 1200, city: 'تهران کیهانی' });
    const sampleB = JSON.stringify({ schemaVersion: 2, gold: 1201, city: 'تهران کیهانی' });
    const sampleEmpty = '';

    const hashA1 = computeLightweightChecksum(sampleA);
    const hashA2 = computeLightweightChecksum(sampleA);
    const hashB = computeLightweightChecksum(sampleB);
    const hashEmpty = computeLightweightChecksum(sampleEmpty);

    expect(hashA1).toMatch(/^[0-9a-f]{8}$/);
    expect(hashA1).toBe(hashA2);
    expect(hashA1).not.toBe(hashB);
    expect(hashEmpty).toMatch(/^[0-9a-f]{8}$/);
    expect(hashEmpty).not.toBe(hashA1);
  });

  it('creates and validates a schemaVersion 2 envelope and rejects corruption cleanly', () => {
    expect(LOCAL_SAVE_SCHEMA_VERSION).toBe(2);

    const payload = {
      id: 'save_player_1',
      schemaVersion: 2,
      gold: 5000,
      masteredLaws: ['dao_fire', 'dao_space'],
    };
    const envelope = createSaveBackupEnvelope(payload, 'law_orb_mastery', 1_700_000_000_000);

    expect(envelope.meta.schemaVersion).toBe(2);
    expect(envelope.meta.savedAtMs).toBe(1_700_000_000_000);
    expect(envelope.meta.reason).toBe('law_orb_mastery');
    expect(envelope.meta.byteLength).toBeGreaterThan(0);
    expect(envelope.meta.checksum).toMatch(/^[0-9a-f]{8}$/);

    const raw = JSON.stringify(envelope);
    const validated = parseAndValidateBackupEnvelope<typeof payload>(raw);
    expect(validated).not.toBeNull();
    expect(validated?.meta.schemaVersion).toBe(2);
    expect(validated?.payload).toEqual(payload);

    // Tampered payload breaks checksum validation
    const tamperedPayload = JSON.stringify({
      ...envelope,
      payload: { ...payload, gold: 999999 },
    });
    expect(parseAndValidateBackupEnvelope(tamperedPayload)).toBeNull();

    // Wrong schemaVersion is rejected
    const wrongSchema = JSON.stringify({
      ...envelope,
      meta: { ...envelope.meta, schemaVersion: 1 },
    });
    expect(parseAndValidateBackupEnvelope(wrongSchema)).toBeNull();

    // Truncated / malformed / empty strings return null without throwing
    expect(parseAndValidateBackupEnvelope(raw.slice(0, Math.floor(raw.length / 2)))).toBeNull();
    expect(parseAndValidateBackupEnvelope('{invalid-json')).toBeNull();
    expect(parseAndValidateBackupEnvelope(null)).toBeNull();
    expect(parseAndValidateBackupEnvelope(undefined)).toBeNull();
    expect(parseAndValidateBackupEnvelope('')).toBeNull();
  });
});

describe('localSaveResilienceEngine — Resilient Writes & Pre-Mutation Backups', () => {
  const PRIMARY_KEY = 'takvin_save_cache_test';
  const BACKUP_KEY = 'takvin_save_cache_backup_test';

  it('preserves previous valid save into backupKey before overwriting primaryKey', () => {
    const storage = createMemoryStorage();

    const firstPayload = { id: 'save_1', schemaVersion: 2, gold: 400, houseLevel: 2 };
    const secondPayload = { id: 'save_1', schemaVersion: 2, gold: 150, houseLevel: 3 };

    const write1 = writeResilientSaveWithBackup(storage, PRIMARY_KEY, BACKUP_KEY, firstPayload, {
      reason: 'autosave',
      nowMs: 1_700_000_001_000,
    });
    expect(write1.ok).toBe(true);
    expect(write1.status).toBe('saved_local');
    expect(write1.meta?.schemaVersion).toBe(2);
    expect(storage.getItem(BACKUP_KEY)).toBeNull();

    const write2 = writeResilientSaveWithBackup(storage, PRIMARY_KEY, BACKUP_KEY, secondPayload, {
      reason: 'building_upgrade',
      nowMs: 1_700_000_002_000,
      createPreMutationBackup: true,
    });
    expect(write2.ok).toBe(true);
    expect(write2.status).toBe('saved_local');
    expect(write2.meta?.reason).toBe('building_upgrade');

    const primaryEnv = parseAndValidateBackupEnvelope<typeof secondPayload>(
      storage.getItem(PRIMARY_KEY),
    );
    const backupEnv = parseAndValidateBackupEnvelope<typeof firstPayload>(
      storage.getItem(BACKUP_KEY),
    );

    expect(primaryEnv?.payload).toEqual(secondPayload);
    expect(backupEnv?.payload).toEqual(firstPayload);
    expect(backupEnv?.meta.schemaVersion).toBe(2);
  });

  it('wraps and preserves legacy schemaVersion 2 primary saves when creating pre-mutation backup', () => {
    const legacySave = { id: 'save_legacy', schemaVersion: 2, gold: 900 };
    const storage = createMemoryStorage({
      [PRIMARY_KEY]: JSON.stringify(legacySave),
    });

    const nextSave = { id: 'save_legacy', schemaVersion: 2, gold: 1200 };
    const res = writeResilientSaveWithBackup(storage, PRIMARY_KEY, BACKUP_KEY, nextSave, {
      reason: 'cosmetic_purchase',
      nowMs: 1_700_000_010_000,
      createPreMutationBackup: true,
    });

    expect(res.ok).toBe(true);
    expect(res.status).toBe('saved_local');

    const backupEnv = parseAndValidateBackupEnvelope<typeof legacySave>(storage.getItem(BACKUP_KEY));
    expect(backupEnv?.meta.schemaVersion).toBe(2);
    expect(backupEnv?.payload).toEqual(legacySave);
  });

  it('handles QuotaExceededError by freeing backupKey to save primaryKey and never crashes', () => {
    const backing = new Map<string, string>();
    backing.set(BACKUP_KEY, 'large-old-backup-payload');
    let quotaFreed = false;

    const quotaStorage: StorageLike = {
      getItem: (key) => backing.get(key) ?? null,
      removeItem: (key) => {
        if (key === BACKUP_KEY) {
          quotaFreed = true;
        }
        backing.delete(key);
      },
      setItem: (key, value) => {
        if (!quotaFreed) {
          const err = new Error('Storage quota exceeded');
          err.name = 'QuotaExceededError';
          throw err;
        }
        backing.set(key, value);
      },
    };

    const payload = { id: 'save_quota', schemaVersion: 2, gold: 777 };
    const res = writeResilientSaveWithBackup(quotaStorage, PRIMARY_KEY, BACKUP_KEY, payload, {
      reason: 'workshop_upgrade',
      nowMs: 1_700_000_020_000,
    });

    expect(res.ok).toBe(true);
    expect(res.status).toBe('quota_warning');
    expect(res.errorCode).toBe('QUOTA_EXCEEDED');
    expect(quotaFreed).toBe(true);
    expect(backing.has(BACKUP_KEY)).toBe(false);
    expect(parseAndValidateBackupEnvelope<typeof payload>(backing.get(PRIMARY_KEY))?.payload).toEqual(
      payload,
    );
  });

  it('handles persistently full QuotaExceededError, generic throwing storage, missing storage, and circular payloads gracefully', () => {
    const alwaysQuotaStorage: StorageLike = {
      getItem: () => null,
      removeItem: () => {},
      setItem: () => {
        const err = new Error('QuotaExceededError: disk full');
        err.name = 'QuotaExceededError';
        throw err;
      },
    };

    const quotaFail = writeResilientSaveWithBackup(alwaysQuotaStorage, PRIMARY_KEY, BACKUP_KEY, {
      schemaVersion: 2,
    });
    expect(quotaFail.ok).toBe(false);
    expect(quotaFail.status).toBe('quota_warning');
    expect(quotaFail.errorCode).toBe('QUOTA_EXCEEDED');
    expect(quotaFail.meta).toBeNull();

    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
    };
    const writeFail = writeResilientSaveWithBackup(throwingStorage, PRIMARY_KEY, BACKUP_KEY, {
      schemaVersion: 2,
    });
    expect(writeFail.ok).toBe(false);
    expect(writeFail.status).toBe('save_error');
    expect(writeFail.errorCode).toBe('WRITE_ERROR');

    const noStorage = writeResilientSaveWithBackup(null, PRIMARY_KEY, BACKUP_KEY, {
      schemaVersion: 2,
    });
    expect(noStorage.ok).toBe(false);
    expect(noStorage.status).toBe('save_error');
    expect(noStorage.errorCode).toBe('NO_STORAGE');

    const circular: Record<string, unknown> = { schemaVersion: 2 };
    circular.self = circular;
    const serializeFail = writeResilientSaveWithBackup(
      createMemoryStorage(),
      PRIMARY_KEY,
      BACKUP_KEY,
      circular,
    );
    expect(serializeFail.ok).toBe(false);
    expect(serializeFail.status).toBe('save_error');
    expect(serializeFail.errorCode).toBe('SERIALIZE_ERROR');
  });
});

describe('localSaveResilienceEngine — Fallback Loading & Recovery', () => {
  const PRIMARY_KEY = 'takvin_save_cache_load';
  const BACKUP_KEY = 'takvin_save_cache_backup_load';

  it('reads primaryKey when valid and supports legacy schemaVersion 2 saves', () => {
    const storage = createMemoryStorage();
    const payload = { id: 'save_primary', schemaVersion: 2, gold: 2500 };

    writeResilientSaveWithBackup(storage, PRIMARY_KEY, BACKUP_KEY, payload, {
      reason: 'autosave',
      nowMs: 1_700_000_030_000,
    });

    const loaded = loadResilientSaveWithFallback<typeof payload>(storage, PRIMARY_KEY, BACKUP_KEY);
    expect(loaded).toEqual({
      payload,
      source: 'primary',
      status: 'saved_local',
    });

    // Legacy raw JSON save (pre-Phase 13) remains readable seamlessly
    const legacyStorage = createMemoryStorage({
      [PRIMARY_KEY]: JSON.stringify(payload),
    });
    const loadedLegacy = loadResilientSaveWithFallback<typeof payload>(
      legacyStorage,
      PRIMARY_KEY,
      BACKUP_KEY,
    );
    expect(loadedLegacy).toEqual({
      payload,
      source: 'primary',
      status: 'saved_local',
    });
  });

  it('automatically recovers from backupKey when primaryKey is corrupted or truncated JSON', () => {
    const storage = createMemoryStorage();
    const firstPayload = { id: 'save_recover', schemaVersion: 2, gold: 800, laws: ['dao_1'] };
    const secondPayload = { id: 'save_recover', schemaVersion: 2, gold: 1000, laws: ['dao_1', 'dao_2'] };

    writeResilientSaveWithBackup(storage, PRIMARY_KEY, BACKUP_KEY, firstPayload, {
      reason: 'autosave',
      nowMs: 1_700_000_040_000,
    });
    writeResilientSaveWithBackup(storage, PRIMARY_KEY, BACKUP_KEY, secondPayload, {
      reason: 'law_orb_mastery',
      nowMs: 1_700_000_045_000,
      createPreMutationBackup: true,
    });

    // Simulate truncated JSON write in primaryKey
    const rawPrimary = storage.getItem(PRIMARY_KEY) ?? '';
    storage.setItem(PRIMARY_KEY, rawPrimary.slice(0, 24));

    const recoveredFromTruncated = loadResilientSaveWithFallback<typeof firstPayload>(
      storage,
      PRIMARY_KEY,
      BACKUP_KEY,
    );
    expect(recoveredFromTruncated).toEqual({
      payload: firstPayload,
      source: 'backup',
      status: 'backup_restored',
    });

    // Simulate checksum tampering in primaryKey
    const validEnv = createSaveBackupEnvelope(secondPayload, 'autosave', 1_700_000_050_000);
    storage.setItem(
      PRIMARY_KEY,
      JSON.stringify({
        ...validEnv,
        payload: { ...secondPayload, gold: -999 },
      }),
    );

    const recoveredFromTampered = loadResilientSaveWithFallback<typeof firstPayload>(
      storage,
      PRIMARY_KEY,
      BACKUP_KEY,
    );
    expect(recoveredFromTampered).toEqual({
      payload: firstPayload,
      source: 'backup',
      status: 'backup_restored',
    });
  });

  it('returns { payload: null, source: "none" } when both primary and backup are missing or corrupt', () => {
    const emptyStorage = createMemoryStorage();
    const missingResult = loadResilientSaveWithFallback(emptyStorage, PRIMARY_KEY, BACKUP_KEY);
    expect(missingResult.payload).toBeNull();
    expect(missingResult.source).toBe('none');
    expect(missingResult.status).toBe('idle');

    const corruptStorage = createMemoryStorage({
      [PRIMARY_KEY]: '{"meta":{"schemaVersion":2,"checksum":"deadbeef"',
      [BACKUP_KEY]: 'not-valid-json-at-all',
    });
    const corruptResult = loadResilientSaveWithFallback(corruptStorage, PRIMARY_KEY, BACKUP_KEY);
    expect(corruptResult.payload).toBeNull();
    expect(corruptResult.source).toBe('none');
    expect(corruptResult.status).toBe('save_error');

    const nullStorageResult = loadResilientSaveWithFallback(null, PRIMARY_KEY, BACKUP_KEY);
    expect(nullStorageResult.payload).toBeNull();
    expect(nullStorageResult.source).toBe('none');
  });
});

describe('localSaveResilienceEngine — Persian Save Status Labels', () => {
  it('returns non-empty Persian labels and valid tones for all SaveHealthStatus values', () => {
    const allStatuses: ReadonlyArray<SaveHealthStatus> = [
      'idle',
      'saving',
      'saved_local',
      'offline_local_only',
      'backup_restored',
      'quota_warning',
      'save_error',
    ];
    const validTones = new Set(['neutral', 'success', 'warning', 'error']);

    for (const status of allStatuses) {
      const badge = getSaveStatusLabelFa(status);
      expect(typeof badge.labelFa).toBe('string');
      expect(badge.labelFa.trim().length).toBeGreaterThan(0);
      // Verify label contains Persian script characters
      expect(/[\u0600-\u06FF]/.test(badge.labelFa)).toBe(true);
      expect(validTones.has(badge.tone)).toBe(true);
    }

    expect(getSaveStatusLabelFa('saved_local').tone).toBe('success');
    expect(getSaveStatusLabelFa('quota_warning').tone).toBe('warning');
    expect(getSaveStatusLabelFa('save_error').tone).toBe('error');
  });
});
