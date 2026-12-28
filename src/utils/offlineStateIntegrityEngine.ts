/**
 * Pure, deterministic, SSR/test-safe state-integrity and offline-resilience engine
 * (Stability & UX Overhaul — Phase 11, Wave 3).
 *
 * Guarantees:
 * - Zero side effects on import.
 * - All numeric inputs guarded with Number.isFinite.
 * - Preserves schemaVersion: 2 persistence contracts.
 */

import {
  loadResilientSaveWithFallback,
  writeResilientSaveWithBackup,
} from './localSaveResilienceEngine';

export const OFFLINE_STATE_SCHEMA_VERSION = 2 as const;
export const RESIDENTIAL_HOUSE_MAX_LEVEL = 5 as const;

export interface NonRepeatingDecisionSelection {
  readonly nextId: string | null;
  readonly nextHistory: ReadonlyArray<string>;
}

export interface HouseUpgradeState {
  readonly isMaxLevel: boolean;
  readonly safeLevel: number;
  readonly buttonLabelFa: string;
  readonly canUpgrade: boolean;
}

const MASTERED_LAWS_STORAGE_PREFIX = 'takvin_mastered_laws_v2_';

// ---------------------------------------------------------------------------
// 1. Law-Orb Mastery Persistence
// ---------------------------------------------------------------------------

/**
 * Trims and canonicalizes cosmic law / sub-law orb IDs so exam completion,
 * storage persistence, and orb-click mastery checks always match reliably.
 */
export function normalizeMasteredLawId(lawId: string): string {
  if (typeof lawId !== 'string') {
    return '';
  }
  const trimmed = lawId.trim();
  if (trimmed.length === 0) {
    return '';
  }
  const normalized =
    typeof trimmed.normalize === 'function' ? trimmed.normalize('NFC') : trimmed;
  return normalized
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Returns a new deduplicated, canonicalized list of mastered law IDs with
 * `lawId` committed. Never mutates `existingIds`.
 */
export function commitMasteredLawId(
  existingIds: ReadonlyArray<string> | undefined | null,
  lawId: string,
): ReadonlyArray<string> {
  const seen = new Set<string>();
  const result: string[] = [];

  if (Array.isArray(existingIds)) {
    for (let i = 0; i < existingIds.length; i += 1) {
      const canonical = normalizeMasteredLawId(existingIds[i]);
      if (canonical && !seen.has(canonical)) {
        seen.add(canonical);
        result.push(canonical);
      }
    }
  }

  const nextCanonical = normalizeMasteredLawId(lawId);
  if (nextCanonical && !seen.has(nextCanonical)) {
    seen.add(nextCanonical);
    result.push(nextCanonical);
  }

  return result;
}

/**
 * Returns true if the canonicalized `lawId` is already mastered inside `existingIds`.
 */
export function isLawOrbMastered(
  existingIds: ReadonlyArray<string> | undefined | null,
  lawId: string,
): boolean {
  if (!Array.isArray(existingIds) || existingIds.length === 0) {
    return false;
  }
  const target = normalizeMasteredLawId(lawId);
  if (!target) {
    return false;
  }
  for (let i = 0; i < existingIds.length; i += 1) {
    if (normalizeMasteredLawId(existingIds[i]) === target) {
      return true;
    }
  }
  return false;
}

/**
 * SSR-safe reader for locally persisted mastered law IDs (schemaVersion: 2).
 */
export function loadPersistedMasteredLawIds(saveId: string): ReadonlyArray<string> {
  if (typeof saveId !== 'string' || saveId.trim().length === 0) {
    return [];
  }
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }
    const primaryKey = `${MASTERED_LAWS_STORAGE_PREFIX}${saveId.trim()}`;
    const backupKey = `${primaryKey}_backup`;
    const loaded = loadResilientSaveWithFallback<{
      schemaVersion?: number;
      masteredLawIds?: string[];
    }>(window.localStorage, primaryKey, backupKey);
    const parsed = loaded.payload;
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.masteredLawIds)) {
      const list = parsed.masteredLawIds;
      const seen = new Set<string>();
      const out: string[] = [];
      for (let i = 0; i < list.length; i += 1) {
        const canonical = normalizeMasteredLawId(list[i]);
        if (canonical && !seen.has(canonical)) {
          seen.add(canonical);
          out.push(canonical);
        }
      }
      return out;
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * SSR-safe writer for locally persisted mastered law IDs with `schemaVersion: 2`
 * and automatic pre-mutation backup rotation.
 */
export function savePersistedMasteredLawIds(
  saveId: string,
  masteredIds: ReadonlyArray<string>,
): void {
  if (typeof saveId !== 'string' || saveId.trim().length === 0) {
    return;
  }
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    const seen = new Set<string>();
    const canonicalList: string[] = [];
    for (let i = 0; i < masteredIds.length; i += 1) {
      const canonical = normalizeMasteredLawId(masteredIds[i]);
      if (canonical && !seen.has(canonical)) {
        seen.add(canonical);
        canonicalList.push(canonical);
      }
    }
    const primaryKey = `${MASTERED_LAWS_STORAGE_PREFIX}${saveId.trim()}`;
    const backupKey = `${primaryKey}_backup`;
    writeResilientSaveWithBackup(
      window.localStorage,
      primaryKey,
      backupKey,
      {
        schemaVersion: OFFLINE_STATE_SCHEMA_VERSION,
        masteredLawIds: canonicalList,
      },
      {
        reason: 'law_orb_mastery',
        createPreMutationBackup: true,
      },
    );
  } catch {
    // Ignore storage quota or private-mode restrictions safely.
  }
}

/**
 * Returns true when running in a browser environment that explicitly reports offline state.
 */
export function isBrowserOffline(): boolean {
  try {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// 2. Mandatory World Decision Anti-Repeat Queue (Shuffle-Bag / Cooldown)
// ---------------------------------------------------------------------------

/**
 * Selects the next decision ID while avoiding recently shown decisions using a
 * bounded cooldown window of `Math.min(Math.max(1, allDecisionIds.length - 1), 6)`.
 *
 * Pure and deterministic: uses guarded `seedIndex` (never `Math.random`).
 */
export function selectNextNonRepeatingDecisionId(
  allDecisionIds: ReadonlyArray<string>,
  recentHistoryIds: ReadonlyArray<string>,
  seedIndex?: number,
): NonRepeatingDecisionSelection {
  if (!Array.isArray(allDecisionIds) || allDecisionIds.length === 0) {
    return { nextId: null, nextHistory: [] };
  }

  const uniqueIds: string[] = [];
  const validSet = new Set<string>();
  for (let i = 0; i < allDecisionIds.length; i += 1) {
    const raw = allDecisionIds[i];
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (trimmed.length > 0 && !validSet.has(trimmed)) {
      validSet.add(trimmed);
      uniqueIds.push(trimmed);
    }
  }

  if (uniqueIds.length === 0) {
    return { nextId: null, nextHistory: [] };
  }

  if (uniqueIds.length === 1) {
    const onlyId = uniqueIds[0];
    return {
      nextId: onlyId,
      nextHistory: [onlyId],
    };
  }

  const cooldownWindow = Math.min(Math.max(1, uniqueIds.length - 1), 6);

  const sanitizedHistory: string[] = [];
  if (Array.isArray(recentHistoryIds)) {
    for (let i = 0; i < recentHistoryIds.length; i += 1) {
      const raw = recentHistoryIds[i];
      if (typeof raw !== 'string') continue;
      const trimmed = raw.trim();
      if (trimmed.length > 0 && validSet.has(trimmed)) {
        sanitizedHistory.push(trimmed);
      }
    }
  }

  const activeCooldownSlice = sanitizedHistory.slice(-cooldownWindow);
  const cooldownSet = new Set<string>(activeCooldownSlice);
  const lastShownId =
    sanitizedHistory.length > 0 ? sanitizedHistory[sanitizedHistory.length - 1] : null;

  let eligiblePool = uniqueIds.filter((id) => !cooldownSet.has(id));

  // Graceful fallback if all decisions appear in the cooldown window
  if (eligiblePool.length === 0) {
    eligiblePool = lastShownId
      ? uniqueIds.filter((id) => id !== lastShownId)
      : uniqueIds;
  }

  if (eligiblePool.length === 0) {
    eligiblePool = uniqueIds;
  }

  const safeSeed =
    typeof seedIndex === 'number' && Number.isFinite(seedIndex)
      ? Math.abs(Math.trunc(seedIndex))
      : 0;
  const chosenId = eligiblePool[safeSeed % eligiblePool.length];
  const nextHistory = [...sanitizedHistory, chosenId].slice(-cooldownWindow);

  return {
    nextId: chosenId,
    nextHistory,
  };
}

// ---------------------------------------------------------------------------
// 3. Residential House Max-Level Guard
// ---------------------------------------------------------------------------

/**
 * Evaluates residential house upgrade availability and Persian label.
 * Locks cleanly at `maxLevel` (default `RESIDENTIAL_HOUSE_MAX_LEVEL = 5`).
 */
export function resolveHouseUpgradeState(
  currentLevel: number,
  maxLevel: number = RESIDENTIAL_HOUSE_MAX_LEVEL,
): HouseUpgradeState {
  const safeMaxLevel =
    typeof maxLevel === 'number' && Number.isFinite(maxLevel)
      ? Math.max(1, Math.floor(maxLevel))
      : RESIDENTIAL_HOUSE_MAX_LEVEL;

  const rawLevel =
    typeof currentLevel === 'number' && Number.isFinite(currentLevel)
      ? Math.max(1, Math.floor(currentLevel))
      : 1;

  const isMaxLevel = rawLevel >= safeMaxLevel;
  const safeLevel = Math.min(rawLevel, safeMaxLevel);
  const canUpgrade = !isMaxLevel;
  const buttonLabelFa = isMaxLevel
    ? '★ حداکثر سطح'
    : `ارتقا به سطح ${(safeLevel + 1).toLocaleString('fa-IR')}`;

  return {
    isMaxLevel,
    safeLevel,
    buttonLabelFa,
    canUpgrade,
  };
}

// ---------------------------------------------------------------------------
// 4. Cosmetic Store Non-Destructive Merge Guard
// ---------------------------------------------------------------------------

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.prototype.toString.call(value) === '[object Object]'
  );
}

function mergeArrayNonDestructively(
  existingList: ReadonlyArray<unknown>,
  patchList: ReadonlyArray<unknown>,
): unknown[] {
  if (patchList.length === 0) {
    return existingList.slice();
  }
  if (existingList.length === 0) {
    return patchList.filter((item) => item !== undefined && item !== null);
  }

  const merged: unknown[] = existingList.slice();
  const primitiveSeen = new Set<unknown>();
  const objectIndexById = new Map<string, number>();

  for (let i = 0; i < merged.length; i += 1) {
    const item = merged[i];
    if (isPlainRecord(item) && typeof item.id === 'string' && item.id.trim().length > 0) {
      objectIndexById.set(item.id.trim(), i);
    } else {
      primitiveSeen.add(item);
    }
  }

  for (let i = 0; i < patchList.length; i += 1) {
    const candidate = patchList[i];
    if (candidate === undefined || candidate === null) {
      continue;
    }
    if (
      isPlainRecord(candidate) &&
      typeof candidate.id === 'string' &&
      candidate.id.trim().length > 0
    ) {
      const key = candidate.id.trim();
      const existingIdx = objectIndexById.get(key);
      if (existingIdx !== undefined && isPlainRecord(merged[existingIdx])) {
        merged[existingIdx] = mergeCosmeticPurchaseSafely(
          merged[existingIdx] as Record<string, unknown>,
          candidate,
        );
      } else {
        objectIndexById.set(key, merged.length);
        merged.push({ ...candidate });
      }
    } else if (!primitiveSeen.has(candidate)) {
      primitiveSeen.add(candidate);
      merged.push(candidate);
    }
  }

  return merged;
}

/**
 * Immutably merges cosmetic/decorative additions onto existing city visual state
 * while strictly preserving existing non-empty building arrays, terrain/theme
 * identifiers, and city structures. Buying or equipping a decorative item can
 * never wipe, reset, or replace existing buildings or city beauty.
 */
export function mergeCosmeticPurchaseSafely<T extends Record<string, unknown>>(
  currentCityVisualState: T,
  cosmeticPatch: Partial<T>,
): T {
  const baseSafe: Record<string, unknown> = isPlainRecord(currentCityVisualState)
    ? { ...currentCityVisualState }
    : {};

  if (!isPlainRecord(cosmeticPatch)) {
    return baseSafe as T;
  }

  const result: Record<string, unknown> = { ...baseSafe };

  for (const [key, existingVal] of Object.entries(baseSafe)) {
    if (Array.isArray(existingVal)) {
      result[key] = existingVal.slice();
    } else if (isPlainRecord(existingVal)) {
      result[key] = { ...existingVal };
    }
  }

  for (const [key, patchValue] of Object.entries(cosmeticPatch)) {
    const existingValue = baseSafe[key];

    if (patchValue === undefined || patchValue === null) {
      if (existingValue !== undefined && existingValue !== null) {
        continue;
      }
      if (patchValue === null && !(key in result)) {
        result[key] = null;
      }
      continue;
    }

    if (typeof patchValue === 'number') {
      if (!Number.isFinite(patchValue)) {
        continue;
      }
      result[key] = patchValue;
      continue;
    }

    if (typeof patchValue === 'string') {
      if (
        patchValue.trim().length === 0 &&
        typeof existingValue === 'string' &&
        existingValue.trim().length > 0
      ) {
        continue;
      }
      result[key] = patchValue;
      continue;
    }

    if (Array.isArray(patchValue)) {
      if (Array.isArray(existingValue)) {
        result[key] = mergeArrayNonDestructively(existingValue, patchValue);
      } else {
        result[key] = patchValue.filter((item) => item !== undefined && item !== null);
      }
      continue;
    }

    if (isPlainRecord(patchValue)) {
      if (isPlainRecord(existingValue)) {
        if (Object.keys(patchValue).length === 0 && Object.keys(existingValue).length > 0) {
          result[key] = { ...existingValue };
        } else {
          result[key] = mergeCosmeticPurchaseSafely(existingValue, patchValue);
        }
      } else {
        result[key] = { ...patchValue };
      }
      continue;
    }

    result[key] = patchValue;
  }

  return result as T;
}
