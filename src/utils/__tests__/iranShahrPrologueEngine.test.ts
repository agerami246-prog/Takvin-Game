/**
 * @file iranShahrPrologueEngine.test.ts
 * @description Comprehensive unit tests for Iran-Shahr Genesis Prologue (Narrative Pack v1.1),
 * traditional Iranian WebAudio profile safety, portrait catalog coverage, HUD theme gating,
 * saveId-scoped persistence, bundle sync, and clearSaveLocalCaches cleanup (Roadmap 3, Phases 47–48).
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
  IRANSHAHR_PROLOGUE_STORAGE_KEY,
  IRANSHAHR_PROLOGUE_TOTAL_DURATION_MS,
  IRANSHAHR_PROLOGUE_VERSES,
  IRANSHAHR_PROLOGUE_VERSE_COUNT,
  clearIranShahrPrologueState,
  computePrologueVerseProgressRatio,
  getInitialIranShahrPrologueState,
  getIranShahrPrologueStorageKey,
  getIranShahrPrologueVerseByIndex,
  hasSeenIranShahrPrologue,
  loadIranShahrPrologueState,
  markIranShahrPrologueSeen,
  sanitizeIranShahrPrologueState,
  saveIranShahrPrologueState,
  shouldAutoOpenIranShahrPrologue,
  stepPrologueVerseIndex,
} from '../iranShahrPrologueEngine';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  collectIranShahrGameSaveBundle,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
} from '../iranShahrBundleEngine';
import {
  getInitialIranShahrSaveData,
  persistIranShahrSaveToStorage,
  setActiveIranShahrSaveId,
} from '../iranShahrSaveEngine';
import {
  IRANSHAHR_ASSET_REGISTRY,
  IRANSHAHR_PORTRAIT_IDS,
  getIranShahrPortraitMeta,
  resolveIranShahrHudThemeAttr,
} from '../iranShahrAssetLoaderEngine';
import {
  disposeGameAudioResources,
  getActiveAmbientSceneId,
  playIranShahrSfx,
  setAmbientAudioScene,
  setAudioFeelSettings,
} from '../gameAudioAndFeelEngine';
import { clearSaveLocalCaches } from '../../services/gameService';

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

describe('Iran-Shahr Genesis Prologue, Audio & HUD Palette (Phases 47–48)', () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    setActiveIranShahrSaveId(null);
    vi.stubGlobal('CustomEvent', MockCustomEvent);
    vi.stubGlobal('window', {
      localStorage: memoryStorage,
      dispatchEvent: vi.fn(),
    });
    setAudioFeelSettings({ muted: false, sfxVolume: 0.65, ambientVolume: 0.25 });
  });

  afterEach(() => {
    disposeGameAudioResources();
    setActiveIranShahrSaveId(null);
    vi.unstubAllGlobals();
  });

  it('contains the exact 4 verses of Narrative Pack v1.1 with 18–22s mobile pacing', () => {
    expect(IRANSHAHR_PROLOGUE_VERSE_COUNT).toBe(4);
    expect(IRANSHAHR_PROLOGUE_VERSES[0].textFa).toBe(
      'در تالار بیکران کتابخانه ازلی، دیگران به سراغ بذرهای آهن و جادو رفتند؛ اما دستان تو خاکستر کهن‌ترین اسطوره را برگزید: بذر بیست و سوم.',
    );
    expect(IRANSHAHR_PROLOGUE_VERSES[1].textFa).toBe(
      'از برخورد خشم ماگما و زلال آب، قله‌ی البرز سر برآورد و نخستین رگ حیات بر فلات خام جاری شد.',
    );
    expect(IRANSHAHR_PROLOGUE_VERSES[2].textFa).toBe(
      'تاریکی نسیان در کمین هشت دروازه نشسته تا این سرزمین را پیش از طلوع خاموش کند و ستارگان رقیب به تماشای سقوط تو ایستاده‌اند.',
    );
    expect(IRANSHAHR_PROLOGUE_VERSES[3].textFa).toBe(
      'اکنون برخیز ای معمار؛ کوه بساز، داد بنشان و به کهکشان نشان بده چگونه یک تمدن کهن آسمان را فتح می‌کند.',
    );

    expect(IRANSHAHR_PROLOGUE_TOTAL_DURATION_MS).toBeGreaterThanOrEqual(18000);
    expect(IRANSHAHR_PROLOGUE_TOTAL_DURATION_MS).toBeLessThanOrEqual(22000);

    // No internal build/release labels in player-facing verses
    for (const verse of IRANSHAHR_PROLOGUE_VERSES) {
      expect(verse.textFa).not.toContain('جشنواره');
      expect(verse.titleFa).not.toContain('جشنواره');
    }
  });

  it('handles verse navigation and progress clamping safely for non-finite inputs', () => {
    expect(getIranShahrPrologueVerseByIndex(Number.NaN).index).toBe(0);
    expect(getIranShahrPrologueVerseByIndex(-5).index).toBe(0);
    expect(getIranShahrPrologueVerseByIndex(99).index).toBe(3);

    expect(stepPrologueVerseIndex(0, -1)).toEqual({ nextIndex: 0, completed: false });
    expect(stepPrologueVerseIndex(1, 1)).toEqual({ nextIndex: 2, completed: false });
    expect(stepPrologueVerseIndex(3, 1)).toEqual({ nextIndex: 3, completed: true });
    expect(stepPrologueVerseIndex(Number.POSITIVE_INFINITY, 1)).toEqual({
      nextIndex: 1,
      completed: false,
    });

    expect(computePrologueVerseProgressRatio(Number.NaN, 5000)).toBe(0);
    expect(computePrologueVerseProgressRatio(2500, 0)).toBe(0);
    expect(computePrologueVerseProgressRatio(-100, 5000)).toBe(0);
    expect(computePrologueVerseProgressRatio(2500, 5000)).toBe(0.5);
    expect(computePrologueVerseProgressRatio(9000, 5000)).toBe(1);
  });

  it('isolates seen/unseen prologue state strictly per saveId with schemaVersion: 2', () => {
    expect(hasSeenIranShahrPrologue('save_alpha')).toBe(false);
    expect(
      shouldAutoOpenIranShahrPrologue({
        isIranShahrActive: true,
        isGenesisPlaying: false,
        saveId: 'save_alpha',
      }),
    ).toBe(true);
    expect(
      shouldAutoOpenIranShahrPrologue({
        isIranShahrActive: false,
        isGenesisPlaying: false,
        saveId: 'save_alpha',
      }),
    ).toBe(false);
    expect(
      shouldAutoOpenIranShahrPrologue({
        isIranShahrActive: true,
        isGenesisPlaying: true,
        saveId: 'save_alpha',
      }),
    ).toBe(false);

    const marked = markIranShahrPrologueSeen('save_alpha', 1734700000000);
    expect(marked.schemaVersion).toBe(2);
    expect(marked.hasSeen).toBe(true);
    expect(marked.completedCount).toBe(1);
    expect(marked.lastSeenTimestamp).toBe(1734700000000);

    // Alpha is now seen; Beta remains unseen
    expect(hasSeenIranShahrPrologue('save_alpha')).toBe(true);
    expect(hasSeenIranShahrPrologue('save_beta')).toBe(false);
    expect(
      shouldAutoOpenIranShahrPrologue({
        isIranShahrActive: true,
        isGenesisPlaying: false,
        saveId: 'save_alpha',
      }),
    ).toBe(false);
    expect(
      shouldAutoOpenIranShahrPrologue({
        isIranShahrActive: true,
        isGenesisPlaying: false,
        saveId: 'save_beta',
      }),
    ).toBe(true);

    // Replays increment completedCount safely
    const replayed = markIranShahrPrologueSeen('save_alpha', 1734700005000);
    expect(replayed.completedCount).toBe(2);
    expect(replayed.lastSeenTimestamp).toBe(1734700005000);
  });

  it('recovers gracefully from corrupted JSON and invalid numeric localStorage values', () => {
    memoryStorage.setItem(getIranShahrPrologueStorageKey('save_corrupt'), '{bad json');
    expect(loadIranShahrPrologueState('save_corrupt')).toEqual(getInitialIranShahrPrologueState());

    const sanitized = sanitizeIranShahrPrologueState({
      schemaVersion: 99,
      hasSeen: 'yes',
      completedCount: Number.POSITIVE_INFINITY,
      lastSeenTimestamp: -500,
    });
    expect(sanitized.schemaVersion).toBe(2);
    expect(sanitized.hasSeen).toBe(false);
    expect(sanitized.completedCount).toBe(0);
    expect(sanitized.lastSeenTimestamp).toBe(0);

    const inferredSeen = sanitizeIranShahrPrologueState({
      completedCount: 3,
      lastSeenTimestamp: 1234.9,
    });
    expect(inferredSeen.hasSeen).toBe(true);
    expect(inferredSeen.completedCount).toBe(3);
    expect(inferredSeen.lastSeenTimestamp).toBe(1234);

    // Explicit clear only deletes targeted saveId
    markIranShahrPrologueSeen('save_a', 100);
    markIranShahrPrologueSeen('save_b', 200);
    clearIranShahrPrologueState('save_a');
    expect(hasSeenIranShahrPrologue('save_a')).toBe(false);
    expect(hasSeenIranShahrPrologue('save_b')).toBe(true);
  });

  it('registers prologue key in iranShahrBundleEngine and cleans up via clearSaveLocalCaches', () => {
    expect(IRANSHAHR_ALL_BASE_STORAGE_KEYS).toContain(IRANSHAHR_PROLOGUE_STORAGE_KEY);

    persistIranShahrSaveToStorage(getInitialIranShahrSaveData(), 'save_reset_a');
    saveIranShahrPrologueState(
      {
        schemaVersion: 2,
        hasSeen: true,
        completedCount: 2,
        lastSeenTimestamp: 1734701000000,
      },
      'save_reset_a',
    );
    markIranShahrPrologueSeen('save_reset_b', 1734702000000);

    const bundle = collectIranShahrGameSaveBundle('save_reset_a');
    expect(bundle?.prologue?.hasSeen).toBe(true);
    expect(bundle?.prologue?.completedCount).toBe(2);

    const sanitizedBundle = sanitizeIranShahrGameSaveBundle({
      save: getInitialIranShahrSaveData(),
      prologue: { hasSeen: true, completedCount: Number.NaN, lastSeenTimestamp: -1 },
    });
    expect(sanitizedBundle?.prologue?.schemaVersion).toBe(2);
    expect(sanitizedBundle?.prologue?.hasSeen).toBe(true);
    expect(sanitizedBundle?.prologue?.completedCount).toBe(1);
    expect(sanitizedBundle?.prologue?.lastSeenTimestamp).toBe(0);

    hydrateIranShahrStorageFromGameSave('save_hydrated', bundle);
    expect(hasSeenIranShahrPrologue('save_hydrated')).toBe(true);

    clearSaveLocalCaches('save_reset_a');
    expect(hasSeenIranShahrPrologue('save_reset_a')).toBe(false);
    expect(hasSeenIranShahrPrologue('save_reset_b')).toBe(true);
  });

  it('gates traditional Iranian WebAudio SFX safely in jsdom, when muted, and disposes cleanly', () => {
    // Blocked on non-Iran-Shahr planets
    expect(playIranShahrSfx('iran_prologue_ney', false)).toBe(false);
    expect(playIranShahrSfx('iran_monument_built', false)).toBe(false);

    // Allowed on Iran-Shahr without throwing in jsdom (no AudioContext)
    expect(playIranShahrSfx('iran_prologue_ney', true)).toBe(true);
    expect(playIranShahrSfx('iran_monument_built', true)).toBe(true);
    expect(playIranShahrSfx('iran_literary_solved', true)).toBe(true);
    expect(playIranShahrSfx('iran_nowruz_festival', true)).toBe(true);

    // Blocked when muted
    setAudioFeelSettings({ muted: true });
    expect(playIranShahrSfx('iran_prologue_ney', true)).toBe(false);

    // Ambient scene sets cleanly and resets on dispose
    setAudioFeelSettings({ muted: false });
    setAmbientAudioScene('iranshahr_dawn');
    expect(getActiveAmbientSceneId()).toBe('iranshahr_dawn');
    disposeGameAudioResources();
    expect(getActiveAmbientSceneId()).toBe('silent');
  });

  it('provides full 9/9 portrait catalog coverage and gated Iran-Shahr HUD theme attribute', () => {
    expect(IRANSHAHR_PORTRAIT_IDS.length).toBe(9);
    for (const portraitId of IRANSHAHR_PORTRAIT_IDS) {
      const meta = getIranShahrPortraitMeta(portraitId);
      expect(meta.id).toBe(portraitId);
      expect(meta.nameFa.length).toBeGreaterThan(0);
      expect(meta.glyph.length).toBeGreaterThan(0);
      expect(meta.assetPath).toBe(`/assets/iran_shahr/portraits/${portraitId}.png`);
      expect(IRANSHAHR_ASSET_REGISTRY[`${portraitId}_portrait`]).toBeDefined();
    }

    expect(IRANSHAHR_ASSET_REGISTRY.lapis_lazuli_tile).toBeDefined();
    expect(IRANSHAHR_ASSET_REGISTRY.gold_arabesque_border).toBeDefined();
    expect(resolveIranShahrHudThemeAttr(true)).toBe('active');
    expect(resolveIranShahrHudThemeAttr(false)).toBeUndefined();
  });
});
