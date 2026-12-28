/**
 * @file extendedLocalModulesBundleEngine.ts
 * @description Save-scoped aggregation, sanitization, and restoration of critical localStorage
 * gameplay modules outside `iranShahrBundleEngine` for unified v2 save/backup integrity.
 *
 * Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - Strict `saveId` isolation and explicit allowlist of gameplay keys.
 * - Explicitly excludes volatile caches, backups, and dirty write queues.
 * - Strictly compatible with `schemaVersion: 2` (optional field with safe defaults).
 */

export interface ExtendedLocalModulesBundle {
  readonly version: 1;
  readonly sourceSaveId?: string;
  readonly entries: Record<string, string>;
}

export const EXTENDED_MODULE_ALLOWED_PREFIXES: readonly string[] = Object.freeze([
  'takvin_profession_workplaces_',
  'takvin_profession_workplace_levels_',
  'takvin_dungeon_squad_prep_v1_',
  'takvin_city_building_levels_v1',
  'takvin_ai_brain_v1_',
  'takvin_cemetery_ceremony_v1_',
  'takvin_mana_safe_exchange_',
]);

export const EXTENDED_MODULE_EXCLUDED_PREFIXES: readonly string[] = Object.freeze([
  'takvin_save_cache_',
  'takvin_save_cache_backup_',
  'takvin_planets_cache_',
  'takvin_planets_cache_backup_',
  'takvin_dirty_saves_v1',
]);

const MAX_ENTRIES = 64;
const MAX_KEY_LENGTH = 240;
const MAX_ENTRY_VALUE_CHARS = 200_000;
const MAX_TOTAL_VALUE_CHARS = 350_000;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function getSafeStorage(storageOverride?: Storage | null): Storage | null {
  if (storageOverride !== undefined) return storageOverride;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Restricted storage environment
  }
  return null;
}

function sanitizeSaveId(saveId: unknown): string {
  if (typeof saveId !== 'string') return '';
  return saveId.trim().replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
}

function matchesPrefixWithSaveId(key: string, prefix: string, cleanSaveId: string): boolean {
  if (!cleanSaveId) return false;
  if (prefix === 'takvin_city_building_levels_v1') {
    if (key === prefix) return true;
    const scopedExact = `${prefix}_${cleanSaveId}`;
    return key === scopedExact || key.startsWith(`${scopedExact}_`);
  }
  const scopedExact = `${prefix}${cleanSaveId}`;
  return key === scopedExact || key.startsWith(`${scopedExact}_`);
}

export function isExcludedCacheOrQueueKey(key: string): boolean {
  if (typeof key !== 'string' || key.length === 0) return true;
  for (let i = 0; i < EXTENDED_MODULE_EXCLUDED_PREFIXES.length; i += 1) {
    const excluded = EXTENDED_MODULE_EXCLUDED_PREFIXES[i];
    if (key === excluded || key.startsWith(excluded)) {
      return true;
    }
  }
  return false;
}

export function isAllowedExtendedModuleKey(key: string, saveId?: string): boolean {
  if (typeof key !== 'string' || key.length === 0 || key.length > MAX_KEY_LENGTH) {
    return false;
  }
  if (isExcludedCacheOrQueueKey(key)) {
    return false;
  }

  const cleanSaveId = sanitizeSaveId(saveId);
  for (let i = 0; i < EXTENDED_MODULE_ALLOWED_PREFIXES.length; i += 1) {
    const prefix = EXTENDED_MODULE_ALLOWED_PREFIXES[i];
    if (cleanSaveId) {
      if (matchesPrefixWithSaveId(key, prefix, cleanSaveId)) {
        return true;
      }
    } else if (key === prefix || key.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

function isValidSerializedValue(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  if (raw.length === 0 || raw.length > MAX_ENTRY_VALUE_CHARS) return false;
  // Reject malformed JSON strings so corrupted entries can never break hydration
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      JSON.parse(trimmed);
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * Sanitizes an untrusted `extendedLocalModules` bundle loaded from GameSave / cloud / file backup.
 * Strictly strips cache/queue keys, unknown prefixes, malformed JSON values, and oversized payloads.
 */
export function sanitizeExtendedLocalModulesBundle(
  raw: unknown,
  expectedSaveId?: string,
): ExtendedLocalModulesBundle | undefined {
  if (!isPlainObject(raw)) {
    return undefined;
  }

  const rawSourceSaveId =
    typeof raw.sourceSaveId === 'string' && raw.sourceSaveId.trim().length > 0
      ? sanitizeSaveId(raw.sourceSaveId)
      : undefined;

  let candidateEntries: Record<string, unknown> | null = null;
  if (raw.version === 1 && isPlainObject(raw.entries)) {
    candidateEntries = raw.entries;
  } else if (!('version' in raw) && !('entries' in raw)) {
    candidateEntries = raw;
  }

  if (!candidateEntries) {
    return undefined;
  }

  const filterSaveId = rawSourceSaveId || sanitizeSaveId(expectedSaveId) || undefined;
  const sanitizedEntries: Record<string, string> = {};
  let entryCount = 0;
  let totalChars = 0;

  const keys = Object.keys(candidateEntries).sort();
  for (let i = 0; i < keys.length; i += 1) {
    if (entryCount >= MAX_ENTRIES) break;
    const key = keys[i];
    if (!isAllowedExtendedModuleKey(key, filterSaveId)) {
      continue;
    }
    const val = candidateEntries[key];
    if (!isValidSerializedValue(val)) {
      continue;
    }
    if (totalChars + val.length > MAX_TOTAL_VALUE_CHARS) {
      continue;
    }
    sanitizedEntries[key] = val;
    entryCount += 1;
    totalChars += val.length;
  }

  if (entryCount === 0) {
    return undefined;
  }

  return {
    version: 1,
    ...(rawSourceSaveId ? { sourceSaveId: rawSourceSaveId } : {}),
    entries: sanitizedEntries,
  };
}

/**
 * Collects all allowlisted critical localStorage gameplay keys scoped to `saveId`.
 * Returns `undefined` when no entries exist (keeping small saves ultra-light).
 */
export function collectExtendedLocalModulesBundle(
  saveId: string,
  storageOverride?: Storage | null,
): ExtendedLocalModulesBundle | undefined {
  const cleanSaveId = sanitizeSaveId(saveId);
  const storage = getSafeStorage(storageOverride);
  if (!cleanSaveId || !storage) {
    return undefined;
  }

  try {
    const entries: Record<string, string> = {};
    let entryCount = 0;
    let totalChars = 0;

    for (let i = 0; i < storage.length; i += 1) {
      if (entryCount >= MAX_ENTRIES) break;
      const key = storage.key(i);
      if (!key || !isAllowedExtendedModuleKey(key, cleanSaveId)) {
        continue;
      }
      const value = storage.getItem(key);
      if (!isValidSerializedValue(value)) {
        continue;
      }
      if (totalChars + value.length > MAX_TOTAL_VALUE_CHARS) {
        continue;
      }
      entries[key] = value;
      entryCount += 1;
      totalChars += value.length;
    }

    if (entryCount === 0) {
      return undefined;
    }

    return {
      version: 1,
      sourceSaveId: cleanSaveId,
      entries,
    };
  } catch {
    return undefined;
  }
}

function remapEntryKeyForTargetSaveId(
  key: string,
  sourceSaveId: string | undefined,
  targetSaveId: string,
): string {
  if (!sourceSaveId || sourceSaveId === targetSaveId) {
    return key;
  }
  if (key === 'takvin_city_building_levels_v1') {
    return key;
  }
  const cityPrefix = `takvin_city_building_levels_v1_${sourceSaveId}`;
  if (key === cityPrefix || key.startsWith(`${cityPrefix}_`)) {
    return `takvin_city_building_levels_v1_${targetSaveId}${key.slice(cityPrefix.length)}`;
  }
  for (let i = 0; i < EXTENDED_MODULE_ALLOWED_PREFIXES.length; i += 1) {
    const prefix = EXTENDED_MODULE_ALLOWED_PREFIXES[i];
    if (prefix === 'takvin_city_building_levels_v1') continue;
    const scoped = `${prefix}${sourceSaveId}`;
    if (key === scoped || key.startsWith(`${scoped}_`)) {
      return `${prefix}${targetSaveId}${key.slice(scoped.length)}`;
    }
  }
  return key;
}

/**
 * Hydrates validated `extendedLocalModules` back into localStorage strictly scoped to `targetSaveId`.
 * Returns the number of keys restored.
 */
export function hydrateExtendedLocalModulesBundle(
  targetSaveId: string,
  bundle?: ExtendedLocalModulesBundle | null,
  options?: {
    readonly overwrite?: boolean;
    readonly storageOverride?: Storage | null;
  },
): number {
  const cleanTargetId = sanitizeSaveId(targetSaveId);
  const storage = getSafeStorage(options?.storageOverride);
  const sanitized = sanitizeExtendedLocalModulesBundle(bundle, bundle?.sourceSaveId ?? cleanTargetId);
  if (!cleanTargetId || !storage || !sanitized) {
    return 0;
  }

  const overwrite = Boolean(options?.overwrite);
  let restoredCount = 0;

  try {
    const entries = Object.entries(sanitized.entries);
    for (let i = 0; i < entries.length; i += 1) {
      const [rawKey, value] = entries[i];
      const targetKey = remapEntryKeyForTargetSaveId(
        rawKey,
        sanitized.sourceSaveId,
        cleanTargetId,
      );
      if (!isAllowedExtendedModuleKey(targetKey, cleanTargetId)) {
        continue;
      }
      if (!overwrite && storage.getItem(targetKey) !== null) {
        continue;
      }
      storage.setItem(targetKey, value);
      restoredCount += 1;
    }
  } catch {
    // Ignore storage quota or restricted-mode errors
  }

  return restoredCount;
}
