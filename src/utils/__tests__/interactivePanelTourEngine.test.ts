import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildVisiblePanelTourSteps,
  clearPanelTourState,
  createInitialPanelTourState,
  formatPanelTourStepBadgeFa,
  getPanelTourStorageKey,
  hasCompletedPanelTour,
  loadPanelTourState,
  PANEL_TOUR_SCHEMA_VERSION,
  PANEL_TOUR_SCRIM_COLOR,
  reducePanelTourState,
  resolvePanelTourCardLayout,
  savePanelTourCompleted,
  shouldAutoStartPanelTour,
} from '../interactivePanelTourEngine';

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
      return store.get(key) ?? null;
    },
    key(index: number) {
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

describe('interactivePanelTourEngine', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const localStorage = createMemoryStorage();
    (globalThis as unknown as { window: { localStorage: Storage } }).window = {
      localStorage,
    };
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      globalThis.window = originalWindow;
    }
  });

  it('uses lightweight rgba(0, 0, 0, 0.65) scrim and schemaVersion: 2', () => {
    expect(PANEL_TOUR_SCRIM_COLOR).toBe('rgba(0, 0, 0, 0.65)');
    expect(PANEL_TOUR_SCHEMA_VERSION).toBe(2);
  });

  it('filters out locked and unmounted panels strictly', () => {
    const starterSteps = buildVisiblePanelTourSteps({
      visiblePanels: {
        cards: true,
        build: true,
        terraforming: true,
        planet: false,
        army: false,
        battle: false,
        dungeon: false,
        hell: false,
        galaxy: false,
        quests: false,
        iran_shahr_geography: false,
      },
      isIranShahrActive: false,
      hasDungeonTarget: false,
    });

    expect(starterSteps.map((s) => s.id)).toEqual([
      'btn-cards',
      'btn-build',
      'btn-terraform',
    ]);

    const unlockedWithDomFilter = buildVisiblePanelTourSteps({
      visiblePanels: {
        cards: true,
        build: true,
        terraforming: true,
        iran_shahr_geography: true,
        planet: true,
        army: true,
        dungeon: true,
        hell: false,
      },
      isIranShahrActive: true,
      hasDungeonTarget: true,
      availableTargetIds: new Set([
        'btn-cards',
        'btn-build',
        'btn-terraform',
        'btn-iranshahr-geo',
        'btn-planet',
      ]),
    });

    expect(unlockedWithDomFilter.map((s) => s.id)).toEqual([
      'btn-cards',
      'btn-build',
      'btn-terraform',
      'btn-iranshahr-geo',
      'btn-planet',
    ]);
  });

  it('coordinates with Spotlight FTUE so two overlays never overlap', () => {
    const base = {
      isCompleted: false,
      isFirstEntryEligible: true,
      isSpotlightFtueVisible: false,
      isAnyModalOpen: false,
      isTerraformingActive: false,
      isGenesisPlaying: false,
      isZenMode: false,
      visibleStepsCount: 3,
    };

    expect(shouldAutoStartPanelTour(base)).toBe(true);
    expect(shouldAutoStartPanelTour({ ...base, isSpotlightFtueVisible: true })).toBe(false);
    expect(shouldAutoStartPanelTour({ ...base, isCompleted: true })).toBe(false);
    expect(shouldAutoStartPanelTour({ ...base, isAnyModalOpen: true })).toBe(false);
    expect(shouldAutoStartPanelTour({ ...base, isTerraformingActive: true })).toBe(false);
    expect(shouldAutoStartPanelTour({ ...base, isGenesisPlaying: true })).toBe(false);
    expect(shouldAutoStartPanelTour({ ...base, visibleStepsCount: 0 })).toBe(false);
  });

  it('handles open, next, prev, close, and completion deterministically', () => {
    const steps = buildVisiblePanelTourSteps({
      visiblePanels: { cards: true, build: true, terraforming: true },
    });

    let state = createInitialPanelTourState('save_alpha', false);
    state = reducePanelTourState(state, { type: 'open', steps });
    expect(state.isOpen).toBe(true);
    expect(state.currentIndex).toBe(0);

    // prev at index 0 stays clamped
    state = reducePanelTourState(state, { type: 'prev' });
    expect(state.currentIndex).toBe(0);

    state = reducePanelTourState(state, { type: 'next' });
    expect(state.currentIndex).toBe(1);

    state = reducePanelTourState(state, { type: 'next' });
    expect(state.currentIndex).toBe(2);

    // next past last step closes & marks completed
    state = reducePanelTourState(state, { type: 'next' });
    expect(state.isOpen).toBe(false);
    expect(state.completed).toBe(true);

    // close (e.g. Esc) marks completed when requested
    let reopened = reducePanelTourState(
      createInitialPanelTourState('save_beta', false),
      { type: 'open', steps },
    );
    reopened = reducePanelTourState(reopened, { type: 'close', markCompleted: true });
    expect(reopened.isOpen).toBe(false);
    expect(reopened.completed).toBe(true);
  });

  it('persists and clears completion state strictly per saveId without cross-save leakage', () => {
    expect(getPanelTourStorageKey('world_1')).not.toBe(getPanelTourStorageKey('world_2'));

    savePanelTourCompleted('world_1', true, '2026-12-19T10:00:00.000Z');
    expect(hasCompletedPanelTour('world_1')).toBe(true);
    expect(hasCompletedPanelTour('world_2')).toBe(false);
    expect(loadPanelTourState('world_1')?.schemaVersion).toBe(2);

    savePanelTourCompleted('world_2', true, '2026-12-19T10:01:00.000Z');
    clearPanelTourState('world_1');

    expect(hasCompletedPanelTour('world_1')).toBe(false);
    expect(hasCompletedPanelTour('world_2')).toBe(true);
  });

  it('formats step badges in Persian and clamps layout cleanly on 360px mobile & desktop', () => {
    expect(formatPanelTourStepBadgeFa(0, 4)).toBe('۱ از ۴');
    expect(formatPanelTourStepBadgeFa(Number.NaN, 3)).toBe('۱ از ۳');

    const mobileLayout = resolvePanelTourCardLayout({
      targetRect: { top: 760, left: 280, width: 64, height: 52 },
      viewportWidth: 360,
      viewportHeight: 800,
    });
    expect(mobileLayout.hasTargetHole).toBe(true);
    expect(mobileLayout.cardLeft).toBeGreaterThanOrEqual(12);
    expect(mobileLayout.cardLeft + mobileLayout.cardWidth).toBeLessThanOrEqual(348);
    expect(mobileLayout.arrowDirection).toBe('down');

    const nanLayout = resolvePanelTourCardLayout({
      targetRect: { top: Number.NaN, left: 10, width: 50, height: 50 },
      viewportWidth: Number.NaN,
      viewportHeight: Number.NaN,
    });
    expect(nanLayout.hasTargetHole).toBe(false);
    expect(Number.isFinite(nanLayout.cardTop)).toBe(true);
    expect(Number.isFinite(nanLayout.cardLeft)).toBe(true);
  });
});
