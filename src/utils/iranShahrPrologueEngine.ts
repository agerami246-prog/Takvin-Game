/**
 * @file iranShahrPrologueEngine.ts
 * @description Pure deterministic engine for the 4-verse Iran-Shahr Genesis Prologue
 * (Narrative Pack v1.1 — Roadmap 3, Phases 47–48).
 *
 * Guarantees:
 * - Zero side effects on import, SSR/Vitest safe (no mandatory window/document/WebGL).
 * - Strict schemaVersion: 2 compatibility & saveId-scoped persistence.
 * - NaN / Infinity safe numeric guards and corrupted localStorage resilience.
 * - Wired into `iranShahrBundleEngine.ts` and `clearSaveLocalCaches`.
 */

import {
  IRANSHAHR_SAVE_SCHEMA_VERSION,
  IRANSHAHR_STATE_CHANGE_EVENT,
  resolveIranShahrScopedStorageKey,
  sanitizeIranShahrSaveId,
} from './iranShahrSaveEngine';

export const IRANSHAHR_PROLOGUE_STORAGE_KEY = 'takvin_iranshahr_prologue_v1' as const;

export type IranShahrPrologueTone = 'library' | 'alborz' | 'eclipse' | 'dawn';

export interface IranShahrPrologueVerse {
  readonly index: number;
  readonly id: 'verse_1_library' | 'verse_2_alborz' | 'verse_3_gates' | 'verse_4_rise';
  readonly titleFa: string;
  readonly textFa: string;
  readonly durationMs: number;
  readonly tone: IranShahrPrologueTone;
}

export interface IranShahrPrologueState {
  readonly schemaVersion: 2;
  readonly hasSeen: boolean;
  readonly completedCount: number;
  readonly lastSeenTimestamp: number;
}

export const IRANSHAHR_PROLOGUE_VERSES: readonly IranShahrPrologueVerse[] = Object.freeze([
  Object.freeze({
    index: 0,
    id: 'verse_1_library',
    titleFa: 'بذر بیست و سوم',
    textFa:
      'در تالار بیکران کتابخانه ازلی، دیگران به سراغ بذرهای آهن و جادو رفتند؛ اما دستان تو خاکستر کهن‌ترین اسطوره را برگزید: بذر بیست و سوم.',
    durationMs: 5500,
    tone: 'library',
  }),
  Object.freeze({
    index: 1,
    id: 'verse_2_alborz',
    titleFa: 'خیزش البرز',
    textFa:
      'از برخورد خشم ماگما و زلال آب، قله‌ی البرز سر برآورد و نخستین رگ حیات بر فلات خام جاری شد.',
    durationMs: 5000,
    tone: 'alborz',
  }),
  Object.freeze({
    index: 2,
    id: 'verse_3_gates',
    titleFa: 'کمین نسیان',
    textFa:
      'تاریکی نسیان در کمین هشت دروازه نشسته تا این سرزمین را پیش از طلوع خاموش کند و ستارگان رقیب به تماشای سقوط تو ایستاده‌اند.',
    durationMs: 5500,
    tone: 'eclipse',
  }),
  Object.freeze({
    index: 3,
    id: 'verse_4_rise',
    titleFa: 'فراخوان معمار',
    textFa:
      'اکنون برخیز ای معمار؛ کوه بساز، داد بنشان و به کهکشان نشان بده چگونه یک تمدن کهن آسمان را فتح می‌کند.',
    durationMs: 5000,
    tone: 'dawn',
  }),
]);

export const IRANSHAHR_PROLOGUE_VERSE_COUNT = IRANSHAHR_PROLOGUE_VERSES.length;

export const IRANSHAHR_PROLOGUE_TOTAL_DURATION_MS = IRANSHAHR_PROLOGUE_VERSES.reduce(
  (sum, verse) => sum + verse.durationMs,
  0,
);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function clampNonNegativeInt(value: unknown, fallback = 0, max = 1_000_000): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const floored = Math.floor(value);
  if (floored < 0) return 0;
  if (floored > max) return max;
  return floored;
}

function clampTimestampMs(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  if (value < 0) return 0;
  return Math.floor(value);
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage environments (private browsing / tests)
  }
  return null;
}

export function getInitialIranShahrPrologueState(): IranShahrPrologueState {
  return {
    schemaVersion: IRANSHAHR_SAVE_SCHEMA_VERSION,
    hasSeen: false,
    completedCount: 0,
    lastSeenTimestamp: 0,
  };
}

export function sanitizeIranShahrPrologueState(raw: unknown): IranShahrPrologueState {
  if (!isPlainObject(raw)) {
    return getInitialIranShahrPrologueState();
  }
  const completedCount = clampNonNegativeInt(raw.completedCount, 0, 100_000);
  const hasSeen = typeof raw.hasSeen === 'boolean' ? raw.hasSeen : completedCount > 0;
  const lastSeenTimestamp = clampTimestampMs(raw.lastSeenTimestamp);

  return {
    schemaVersion: IRANSHAHR_SAVE_SCHEMA_VERSION,
    hasSeen,
    completedCount: hasSeen && completedCount === 0 ? 1 : completedCount,
    lastSeenTimestamp,
  };
}

export function getIranShahrPrologueStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(IRANSHAHR_PROLOGUE_STORAGE_KEY, saveId);
}

export function loadIranShahrPrologueState(saveId?: string | null): IranShahrPrologueState {
  const storage = getSafeStorage();
  if (!storage) {
    return getInitialIranShahrPrologueState();
  }
  try {
    const key = getIranShahrPrologueStorageKey(saveId);
    const raw = storage.getItem(key);
    if (!raw) {
      return getInitialIranShahrPrologueState();
    }
    const parsed: unknown = JSON.parse(raw);
    return sanitizeIranShahrPrologueState(parsed);
  } catch {
    return getInitialIranShahrPrologueState();
  }
}

export function saveIranShahrPrologueState(
  state: IranShahrPrologueState,
  saveId?: string | null,
): IranShahrPrologueState {
  const sanitized = sanitizeIranShahrPrologueState(state);
  const storage = getSafeStorage();
  if (storage) {
    try {
      const key = getIranShahrPrologueStorageKey(saveId);
      storage.setItem(key, JSON.stringify(sanitized));
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT));
      }
    } catch {
      // Ignore quota / storage failures cleanly
    }
  }
  return sanitized;
}

export function hasSeenIranShahrPrologue(saveId?: string | null): boolean {
  return loadIranShahrPrologueState(saveId).hasSeen;
}

export function markIranShahrPrologueSeen(
  saveId?: string | null,
  nowMs?: number,
): IranShahrPrologueState {
  const prev = loadIranShahrPrologueState(saveId);
  const safeNow =
    typeof nowMs === 'number' && Number.isFinite(nowMs) && nowMs >= 0
      ? Math.floor(nowMs)
      : Date.now();
  const next: IranShahrPrologueState = {
    schemaVersion: IRANSHAHR_SAVE_SCHEMA_VERSION,
    hasSeen: true,
    completedCount: clampNonNegativeInt(prev.completedCount + 1, 1, 100_000),
    lastSeenTimestamp: safeNow,
  };
  return saveIranShahrPrologueState(next, saveId);
}

export function clearIranShahrPrologueState(saveId?: string | null): void {
  const cleanSaveId = sanitizeIranShahrSaveId(saveId);
  if (!cleanSaveId) return;
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.removeItem(getIranShahrPrologueStorageKey(cleanSaveId));
  } catch {
    // Ignore storage cleanup failures
  }
}

export function shouldAutoOpenIranShahrPrologue(params: {
  readonly isIranShahrActive: boolean;
  readonly isGenesisPlaying?: boolean;
  readonly saveId?: string | null;
  readonly state?: IranShahrPrologueState | null;
}): boolean {
  if (!params || !params.isIranShahrActive || params.isGenesisPlaying) {
    return false;
  }
  const cleanSaveId = sanitizeIranShahrSaveId(params.saveId);
  if (!cleanSaveId && !params.state) {
    return false;
  }
  const effectiveState = params.state
    ? sanitizeIranShahrPrologueState(params.state)
    : loadIranShahrPrologueState(cleanSaveId);
  return !effectiveState.hasSeen;
}

export function getIranShahrPrologueVerseByIndex(index: number): IranShahrPrologueVerse {
  if (typeof index !== 'number' || !Number.isFinite(index)) {
    return IRANSHAHR_PROLOGUE_VERSES[0];
  }
  const clamped = Math.max(
    0,
    Math.min(IRANSHAHR_PROLOGUE_VERSE_COUNT - 1, Math.floor(index)),
  );
  return IRANSHAHR_PROLOGUE_VERSES[clamped];
}

export function stepPrologueVerseIndex(
  currentIndex: number,
  direction: 1 | -1 = 1,
): { readonly nextIndex: number; readonly completed: boolean } {
  const safeCurrent =
    typeof currentIndex === 'number' && Number.isFinite(currentIndex)
      ? Math.max(0, Math.min(IRANSHAHR_PROLOGUE_VERSE_COUNT - 1, Math.floor(currentIndex)))
      : 0;
  if (direction === -1) {
    return { nextIndex: Math.max(0, safeCurrent - 1), completed: false };
  }
  if (safeCurrent >= IRANSHAHR_PROLOGUE_VERSE_COUNT - 1) {
    return { nextIndex: safeCurrent, completed: true };
  }
  return { nextIndex: safeCurrent + 1, completed: false };
}

export function computePrologueVerseProgressRatio(
  elapsedMs: number,
  durationMs: number,
): number {
  if (
    typeof elapsedMs !== 'number' ||
    !Number.isFinite(elapsedMs) ||
    typeof durationMs !== 'number' ||
    !Number.isFinite(durationMs) ||
    durationMs <= 0
  ) {
    return 0;
  }
  const ratio = elapsedMs / durationMs;
  if (ratio <= 0) return 0;
  if (ratio >= 1) return 1;
  return ratio;
}
