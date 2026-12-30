import { beforeEach, describe, expect, it } from 'vitest';
import {
  CEMETERY_CEREMONY_SCHEMA_VERSION,
  GRAND_HEROIC_GOLD_COST,
  REINCARNATION_ESSENCE_COST,
  SOFT_LOCK_FLOOR_ESSENCE_GRANT,
  advanceCeremonyTimelineInPlace,
  clearCemeteryCeremonyState,
  createCeremonyTimelineState,
  createDefaultCemeteryCeremonyState,
  enqueueDeceasedSoulForCeremony,
  executeCemeteryCeremony,
  getCemeteryCeremonyStorageKey,
  getCeremonyPhaseLabelFa,
  loadCemeteryCeremonyState,
  resetCeremonyTimelineInPlace,
  resolveCemeteryThemePalette,
  sanitizeCemeteryCeremonyState,
  saveCemeteryCeremonyState,
  startCeremonyTimelineInPlace,
} from '../cemeteryCeremonyEngine';
import { clearSaveLocalCaches } from '../../services/gameService';
import type { DeceasedSoulRecord } from '../creatureLifecycleEngine';

const SAMPLE_DECEASED: DeceasedSoulRecord = {
  id: 'hero-rostam-1',
  nameFa: 'فرهاد نگهبان دژ',
  raceId: 'human',
  ageYears: 82,
  cause: 'combat',
  causeFa: 'دفاع از شهر',
  inheritedSkillPct: 12,
  gameDay: 14,
};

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
      return store.has(key) ? store.get(key)! : null;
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

describe('cemeteryCeremonyEngine', () => {
  beforeEach(() => {
    const mockStorage = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: mockStorage },
      configurable: true,
      writable: true,
    });
  });

  it('progresses deterministically through idle -> procession -> burial -> ascension -> completed in-place', () => {
    const tl = createCeremonyTimelineState();
    expect(tl.phase).toBe('idle');
    expect(tl.overallProgress).toBe(0);

    startCeremonyTimelineInPlace(tl, 'peaceful_lantern', false, {
      processionSec: 1,
      burialSec: 1,
      ascensionSec: 1,
    });
    expect(tl.phase).toBe('procession');
    expect(getCeremonyPhaseLabelFa(tl.phase)).toContain('تشییع');

    // Step halfway through procession
    advanceCeremonyTimelineInPlace(tl, 0.2, { processionSec: 1, burialSec: 1, ascensionSec: 1 });
    advanceCeremonyTimelineInPlace(tl, 0.2, { processionSec: 1, burialSec: 1, ascensionSec: 1 });
    expect(tl.phase).toBe('procession');
    expect(tl.overallProgress).toBeGreaterThan(0.1);
    expect(tl.overallProgress).toBeLessThan(0.35);

    // Cross into burial (advance in <=0.25s chunks because dt is clamped safely)
    let sawBurial = false;
    let sawAscension = false;
    for (let i = 0; i < 20 && tl.phase !== 'completed'; i += 1) {
      advanceCeremonyTimelineInPlace(tl, 0.2, {
        processionSec: 1,
        burialSec: 1,
        ascensionSec: 1,
      });
      if (tl.justEnteredBurial) sawBurial = true;
      if (tl.justEnteredAscension) sawAscension = true;
    }

    expect(sawBurial).toBe(true);
    expect(sawAscension).toBe(true);
    expect(tl.phase).toBe('completed');
    expect(tl.overallProgress).toBe(1);
    expect(getCeremonyPhaseLabelFa(tl.phase)).toContain('پایان');

    // Reduced motion accelerates timeline cleanly and never emits NaN
    resetCeremonyTimelineInPlace(tl);
    expect(tl.phase).toBe('idle');
    startCeremonyTimelineInPlace(tl, 'soul_reincarnation', true);
    expect(tl.phase).toBe('ascension');
    expect(tl.justEnteredAscension).toBe(true);
    advanceCeremonyTimelineInPlace(tl, Number.NaN);
    expect(Number.isFinite(tl.overallProgress)).toBe(true);
  });

  it('executes peaceful_lantern ritual with soft-lock floor when gold and deceased queue are empty', () => {
    const state = createDefaultCemeteryCeremonyState('save_alpha');
    const result = executeCemeteryCeremony({
      state,
      ritualId: 'peaceful_lantern',
      currentGold: 0,
      currentSoulEssence: 0,
      currentGameDay: 5,
      actionKey: 'act-1',
    });

    expect(result.ok).toBe(true);
    expect(result.usedSoftLockFloor).toBe(true);
    expect(result.goldSpent).toBe(0);
    expect(result.essenceGained).toBeGreaterThanOrEqual(SOFT_LOCK_FLOOR_ESSENCE_GRANT);
    expect(result.nextSoulEssence).toBe(result.essenceGained);
    expect(result.moraleBoostPct).toBeGreaterThan(0);
    expect(result.nextState.memorialCount).toBe(1);
    expect(result.nextState.schemaVersion).toBe(CEMETERY_CEREMONY_SCHEMA_VERSION);
  });

  it('executes grand_heroic atomically with 2x soul essence, radiant memorial, and no double-deduction', () => {
    let state = createDefaultCemeteryCeremonyState('save_heroic');
    state = enqueueDeceasedSoulForCeremony(state, SAMPLE_DECEASED);

    const processed = new Set<string>();
    const failLowGold = executeCemeteryCeremony({
      state,
      ritualId: 'grand_heroic',
      currentGold: GRAND_HEROIC_GOLD_COST - 1,
      currentSoulEssence: 0,
      currentGameDay: 10,
      actionKey: 'heroic-low',
      processedActionKeys: processed,
    });
    expect(failLowGold.ok).toBe(false);
    expect(failLowGold.reasonCode).toBe('insufficient_gold');
    expect(failLowGold.goldSpent).toBe(0);
    expect(failLowGold.nextGold).toBe(GRAND_HEROIC_GOLD_COST - 1);

    const first = executeCemeteryCeremony({
      state,
      ritualId: 'grand_heroic',
      currentGold: 100,
      currentSoulEssence: 10,
      currentGameDay: 10,
      actionKey: 'heroic-1',
      processedActionKeys: processed,
    });
    expect(first.ok).toBe(true);
    processed.add('heroic-1');
    expect(first.goldSpent).toBe(GRAND_HEROIC_GOLD_COST);
    expect(first.nextGold).toBe(40);
    expect(first.nextState.radiantMemorialCount).toBe(1);
    expect(first.nextState.deceasedQueue.length).toBe(0);
    expect(first.essenceGained).toBeGreaterThanOrEqual(16);

    // Repeating same actionKey MUST NOT deduct gold twice
    const duplicate = executeCemeteryCeremony({
      state: first.nextState,
      ritualId: 'grand_heroic',
      currentGold: first.nextGold,
      currentSoulEssence: first.nextSoulEssence,
      currentGameDay: 10,
      actionKey: 'heroic-1',
      processedActionKeys: processed,
    });
    expect(duplicate.ok).toBe(false);
    expect(duplicate.alreadyProcessed).toBe(true);
    expect(duplicate.goldSpent).toBe(0);
    expect(duplicate.nextGold).toBe(40);
  });

  it('executes soul_reincarnation consuming soul essence and granting population, hero power, and morale', () => {
    const state = createDefaultCemeteryCeremonyState('save_reinc');

    const fail = executeCemeteryCeremony({
      state,
      ritualId: 'soul_reincarnation',
      currentGold: 200,
      currentSoulEssence: REINCARNATION_ESSENCE_COST - 1,
      currentGameDay: 12,
    });
    expect(fail.ok).toBe(false);
    expect(fail.reasonCode).toBe('insufficient_essence');
    expect(fail.essenceSpent).toBe(0);

    const ok = executeCemeteryCeremony({
      state,
      ritualId: 'soul_reincarnation',
      currentGold: 200,
      currentSoulEssence: 40,
      currentGameDay: 12,
      actionKey: 'reinc-1',
    });
    expect(ok.ok).toBe(true);
    expect(ok.essenceSpent).toBe(REINCARNATION_ESSENCE_COST);
    expect(ok.nextSoulEssence).toBe(25);
    expect(ok.populationBonus).toBeGreaterThan(0);
    expect(ok.heroPowerBonus).toBeGreaterThan(0);
    expect(ok.moraleBoostPct).toBeGreaterThan(0);
    expect(ok.nextState.reincarnationCount).toBe(1);
  });

  it('guards strictly against NaN, Infinity, and negative inputs', () => {
    const state = createDefaultCemeteryCeremonyState('save_nan');
    const result = executeCemeteryCeremony({
      state,
      ritualId: 'peaceful_lantern',
      currentGold: Number.NaN,
      currentSoulEssence: Number.POSITIVE_INFINITY,
      currentGameDay: -50,
    });

    expect(result.ok).toBe(true);
    expect(Number.isFinite(result.nextGold)).toBe(true);
    expect(Number.isFinite(result.nextSoulEssence)).toBe(true);
    expect(Number.isFinite(result.essenceGained)).toBe(true);
    expect(result.nextGold).toBe(0);
    expect(result.nextState.lastRitualDay).toBeGreaterThanOrEqual(1);

    const sanitized = sanitizeCemeteryCeremonyState(
      {
        memorialCount: Number.NaN,
        ceremonyCount: -10,
        totalEssenceExtracted: Number.POSITIVE_INFINITY,
        deceasedQueue: [{ id: 'bad', ageYears: Number.NaN, inheritedSkillPct: Number.NaN }],
      },
      'save_nan',
    );
    expect(sanitized.schemaVersion).toBe(2);
    expect(sanitized.memorialCount).toBe(0);
    expect(sanitized.ceremonyCount).toBe(0);
    expect(sanitized.totalEssenceExtracted).toBe(0);
    expect(sanitized.deceasedQueue[0]?.ageYears).toBe(80);
  });

  it('isolates persisted state per saveId and cleans up inside clearSaveLocalCaches', () => {
    const s1 = executeCemeteryCeremony({
      state: createDefaultCemeteryCeremonyState('save_1'),
      ritualId: 'peaceful_lantern',
      currentGold: 0,
      currentSoulEssence: 0,
      currentGameDay: 3,
    }).nextState;
    const s10 = executeCemeteryCeremony({
      state: createDefaultCemeteryCeremonyState('save_10'),
      ritualId: 'grand_heroic',
      currentGold: 150,
      currentSoulEssence: 0,
      currentGameDay: 4,
    }).nextState;

    saveCemeteryCeremonyState('save_1', s1);
    saveCemeteryCeremonyState('save_10', s10);

    expect(loadCemeteryCeremonyState('save_1').radiantMemorialCount).toBe(0);
    expect(loadCemeteryCeremonyState('save_10').radiantMemorialCount).toBe(1);
    expect(window.localStorage.getItem(getCemeteryCeremonyStorageKey('save_1'))).toBeTruthy();

    clearSaveLocalCaches('save_1');

    expect(window.localStorage.getItem(getCemeteryCeremonyStorageKey('save_1'))).toBeNull();
    expect(window.localStorage.getItem(getCemeteryCeremonyStorageKey('save_10'))).toBeTruthy();

    clearCemeteryCeremonyState('save_10');
    expect(window.localStorage.getItem(getCemeteryCeremonyStorageKey('save_10'))).toBeNull();
  });

  it('switches to turquoise-gold Persian garden palette when isIranShahrActive is true', () => {
    const normal = resolveCemeteryThemePalette(false);
    const iranShahr = resolveCemeteryThemePalette(true);
    expect(iranShahr.poolWaterHex).not.toBe(normal.poolWaterHex);
    expect(iranShahr.archHex).not.toBe(normal.archHex);
    expect(iranShahr.accentGoldHex).toBeTruthy();
    expect(iranShahr.accentPrimaryHex).toBeTruthy();
  });
});
