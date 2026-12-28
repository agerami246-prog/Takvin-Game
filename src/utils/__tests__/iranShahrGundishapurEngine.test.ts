/**
 * @file iranShahrGundishapurEngine.test.ts
 * @description Unit tests for Gundishapur Academy engine
 * (Iran-Shahr Planet, Roadmap 3, Phase 13 — Final phase of Wave 2: Water & Knowledge).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deserializeIranShahrSave,
  getInitialIranShahrSaveData,
  serializeIranShahrSave,
  setActiveIranShahrSaveId,
  unlockIranShahrMonumentInSave,
} from '../iranShahrSaveEngine';
import { SHUSHTAR_MONUMENT_ID } from '../iranShahrShushtarEngine';
import { PASARGADAE_MONUMENT_ID } from '../iranShahrPasargadaeEngine';
import { MARAGHEH_MONUMENT_ID } from '../iranShahrMaraghehEngine';
import {
  GUNDISHAPUR_ACADEMY_PRESETS,
  GUNDISHAPUR_MAX_MORTALITY_REDUCTION_CAP,
  GUNDISHAPUR_MIN_EFFICIENCY_FLOOR,
  GUNDISHAPUR_MONUMENT_ID,
  GUNDISHAPUR_RESTOCK_THRESHOLD_PERCENT,
  GUNDISHAPUR_STORAGE_KEY,
  advanceGundishapurSupplyTick,
  applyGundishapurGenerationalSkillBonus,
  applyGundishapurLifespanBonus,
  applyGundishapurMoraleBonus,
  applyGundishapurMortalityReduction,
  applyGundishapurScholarWisdomBonus,
  computeGundishapurSnapshot,
  computeGundishapurSnapshotInto,
  constructGundishapurAcademy,
  getGundishapurStorageKey,
  isGundishapurConstructed,
  loadGundishapurOperationalState,
  restockGundishapurHerbarium,
  saveGundishapurOperationalState,
  type GundishapurSnapshot,
} from '../iranShahrGundishapurEngine';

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

describe('IranShahrGundishapurEngine (Roadmap 3, Phase 13)', () => {
  beforeEach(() => {
    setActiveIranShahrSaveId(null);
  });

  afterEach(() => {
    setActiveIranShahrSaveId(null);
    vi.unstubAllGlobals();
  });

  it('reports unconstructed state safely with zero bonuses and pass-through helpers', () => {
    const initial = getInitialIranShahrSaveData();
    expect(GUNDISHAPUR_MONUMENT_ID).toBe('gundishapur_academy');
    expect(GUNDISHAPUR_STORAGE_KEY).toBe('takvin_iranshahr_gundishapur_op_v1');
    expect(isGundishapurConstructed(initial)).toBe(false);

    const snapshot = computeGundishapurSnapshot(initial);
    expect(snapshot.isConstructed).toBe(false);
    expect(snapshot.efficiencyFactor).toBe(0);
    expect(snapshot.needsRestock).toBe(false);
    expect(snapshot.seasonalIllnessImmune).toBe(false);
    expect(snapshot.hasHerbalGardenSynergy).toBe(false);
    expect(snapshot.hasGrandAcademySynergy).toBe(false);
    expect(snapshot.hasWave2GoldenAgeSynergy).toBe(false);
    expect(snapshot.lifespanBonusRatio).toBe(0);
    expect(snapshot.lifespanBonusPercent).toBe(0);
    expect(snapshot.mortalityReductionRatio).toBe(0);
    expect(snapshot.mortalityReductionPercent).toBe(0);
    expect(snapshot.scholarWisdomBonusRatio).toBe(0);
    expect(snapshot.scholarWisdomBonusPercent).toBe(0);
    expect(snapshot.generationalSkillBonusRatio).toBe(0);
    expect(snapshot.generationalSkillBonusPercent).toBe(0);
    expect(snapshot.moraleBonus).toBe(0);
    expect(snapshot.supplyDepletionRatePerTick).toBe(0);

    expect(applyGundishapurLifespanBonus(80, initial)).toBe(80);
    expect(applyGundishapurMortalityReduction(20, initial, undefined, true)).toBe(20);
    expect(applyGundishapurScholarWisdomBonus(100, initial)).toBe(100);
    expect(applyGundishapurGenerationalSkillBonus(0.1, initial)).toBe(0.1);
    expect(applyGundishapurMoraleBonus(75, initial)).toBe(75);
  });

  it('constructs Gundishapur atomically, deducts exact cost (280g, 120e, 250s), and prevents duplicate or underfunded builds', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructGundishapurAcademy(initial);

    expect(built.ok).toBe(true);
    expect(built.reason).toBe('built');
    expect(isGundishapurConstructed(built.nextSave)).toBe(true);
    expect(built.nextSave.gatheredPlunder.gold).toBe(initial.gatheredPlunder.gold - 280);
    expect(built.nextSave.gatheredPlunder.energy).toBe(initial.gatheredPlunder.energy - 120);
    expect(built.nextSave.gatheredPlunder.stone).toBe(initial.gatheredPlunder.stone - 250);

    // Immutability of input save
    expect(isGundishapurConstructed(initial)).toBe(false);

    // Duplicate build prevention
    const duplicate = constructGundishapurAcademy(built.nextSave);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('already_built');

    // Insufficient funds
    const underfunded = constructGundishapurAcademy({
      ...initial,
      gatheredPlunder: { ...initial.gatheredPlunder, gold: 200, energy: 100, stone: 200 },
    });
    expect(underfunded.ok).toBe(false);
    expect(underfunded.reason).toBe('insufficient_resources');
  });

  it('isolates Gundishapur storage per saveId and preserves schemaVersion: 2', () => {
    const memoryStorage = createMemoryStorage();
    vi.stubGlobal('CustomEvent', MockCustomEvent);
    vi.stubGlobal('window', {
      localStorage: memoryStorage,
      dispatchEvent: vi.fn(),
    });

    expect(getGundishapurStorageKey('save_alpha')).toBe(
      `${GUNDISHAPUR_STORAGE_KEY}_save_alpha`,
    );
    expect(getGundishapurStorageKey('save_beta')).toBe(
      `${GUNDISHAPUR_STORAGE_KEY}_save_beta`,
    );

    saveGundishapurOperationalState(
      { academyMode: 'grand_symposium', herbariumDepletionPercent: 42 },
      'save_alpha',
    );
    saveGundishapurOperationalState(
      { academyMode: 'plague_quarantine', herbariumDepletionPercent: 10 },
      'save_beta',
    );

    expect(loadGundishapurOperationalState('save_alpha')).toEqual({
      academyMode: 'grand_symposium',
      herbariumDepletionPercent: 42,
    });
    expect(loadGundishapurOperationalState('save_beta')).toEqual({
      academyMode: 'plague_quarantine',
      herbariumDepletionPercent: 10,
    });
    expect(loadGundishapurOperationalState('save_clean')).toEqual({
      academyMode: 'bimaristan_care',
      herbariumDepletionPercent: 0,
    });

    const built = constructGundishapurAcademy(getInitialIranShahrSaveData()).nextSave;
    expect(built.schemaVersion).toBe(2);
    const roundTrip = deserializeIranShahrSave(serializeIranShahrSave(built));
    expect(roundTrip.schemaVersion).toBe(2);
    expect(roundTrip.unlockedMonuments[GUNDISHAPUR_MONUMENT_ID]).toBe(true);
  });

  it('applies lifespan, mortality reduction, seasonal illness immunity, and scholar wisdom in default & quarantine modes', () => {
    const built = constructGundishapurAcademy(getInitialIranShahrSaveData()).nextSave;

    const bimaristanSnap = computeGundishapurSnapshot(built, {
      academyMode: 'bimaristan_care',
      herbariumDepletionPercent: 0,
    });
    expect(bimaristanSnap.lifespanBonusPercent).toBe(25);
    expect(bimaristanSnap.mortalityReductionPercent).toBe(35);
    expect(bimaristanSnap.scholarWisdomBonusPercent).toBe(14);
    expect(bimaristanSnap.seasonalIllnessImmune).toBe(false);
    expect(bimaristanSnap.supplyDepletionRatePerTick).toBe(2);

    expect(
      applyGundishapurLifespanBonus(80, built, {
        academyMode: 'bimaristan_care',
        herbariumDepletionPercent: 0,
      }),
    ).toBe(100);
    expect(
      applyGundishapurMortalityReduction(
        100,
        built,
        { academyMode: 'bimaristan_care', herbariumDepletionPercent: 0 },
        true,
      ),
    ).toBe(65);
    expect(
      applyGundishapurScholarWisdomBonus(100, built, {
        academyMode: 'bimaristan_care',
        herbariumDepletionPercent: 0,
      }),
    ).toBe(114);

    // Plague quarantine zeroes seasonal illness deaths completely
    expect(
      applyGundishapurMortalityReduction(
        25,
        built,
        { academyMode: 'plague_quarantine', herbariumDepletionPercent: 0 },
        true,
      ),
    ).toBe(0);
    // Non-seasonal deaths are still reduced by 50%
    expect(
      applyGundishapurMortalityReduction(
        20,
        built,
        { academyMode: 'plague_quarantine', herbariumDepletionPercent: 0 },
        false,
      ),
    ).toBe(10);
  });

  it('compares tactical trade-offs across all 3 academy modes', () => {
    const built = constructGundishapurAcademy(getInitialIranShahrSaveData()).nextSave;

    const care = computeGundishapurSnapshot(built, {
      academyMode: 'bimaristan_care',
      herbariumDepletionPercent: 0,
    });
    const symposium = computeGundishapurSnapshot(built, {
      academyMode: 'grand_symposium',
      herbariumDepletionPercent: 0,
    });
    const quarantine = computeGundishapurSnapshot(built, {
      academyMode: 'plague_quarantine',
      herbariumDepletionPercent: 0,
    });

    // Grand symposium: highest scholar wisdom (+28%), +8% generational skill bonus, fastest supply depletion (+6/tick)
    expect(symposium.lifespanBonusPercent).toBe(18);
    expect(symposium.mortalityReductionPercent).toBe(22);
    expect(symposium.scholarWisdomBonusPercent).toBe(28);
    expect(symposium.generationalSkillBonusPercent).toBe(8);
    expect(symposium.supplyDepletionRatePerTick).toBe(6);
    expect(symposium.scholarWisdomBonusRatio).toBeGreaterThan(care.scholarWisdomBonusRatio);
    expect(symposium.supplyDepletionRatePerTick).toBeGreaterThan(care.supplyDepletionRatePerTick);

    expect(
      applyGundishapurGenerationalSkillBonus(0.1, built, {
        academyMode: 'grand_symposium',
        herbariumDepletionPercent: 0,
      }),
    ).toBe(0.18);

    // Plague quarantine: highest lifespan (+32%), highest mortality reduction (-50%), seasonal immunity, lowest depletion (+1/tick)
    expect(quarantine.lifespanBonusPercent).toBe(32);
    expect(quarantine.mortalityReductionPercent).toBe(50);
    expect(quarantine.scholarWisdomBonusPercent).toBe(8);
    expect(quarantine.seasonalIllnessImmune).toBe(true);
    expect(quarantine.supplyDepletionRatePerTick).toBe(1);
    expect(GUNDISHAPUR_ACADEMY_PRESETS.plague_quarantine.seasonalIllnessImmune).toBe(true);
  });

  it('manages herbarium depletion, restock alerts, 0.6 efficiency floor without soft-lock, and restocking', () => {
    const built = constructGundishapurAcademy(getInitialIranShahrSaveData()).nextSave;

    const afterTick = advanceGundishapurSupplyTick(
      { academyMode: 'grand_symposium', herbariumDepletionPercent: 60 },
      built,
    );
    expect(afterTick.herbariumDepletionPercent).toBe(66);

    const warnSnap = computeGundishapurSnapshot(built, afterTick);
    expect(GUNDISHAPUR_RESTOCK_THRESHOLD_PERCENT).toBe(65);
    expect(warnSnap.needsRestock).toBe(true);

    // At 100% depletion: efficiency floored at 0.6 (no soft-lock)
    const maxedSnap = computeGundishapurSnapshot(built, {
      academyMode: 'bimaristan_care',
      herbariumDepletionPercent: 100,
    });
    expect(maxedSnap.efficiencyFactor).toBe(GUNDISHAPUR_MIN_EFFICIENCY_FLOOR);
    expect(maxedSnap.efficiencyFactor).toBe(0.6);
    expect(maxedSnap.lifespanBonusPercent).toBe(15); // 25% * 0.6 = 15%
    expect(maxedSnap.mortalityReductionPercent).toBe(21); // 35% * 0.6 = 21%

    const restocked = restockGundishapurHerbarium(afterTick);
    expect(restocked.herbariumDepletionPercent).toBe(0);
    expect(restocked.academyMode).toBe('grand_symposium');
    expect(computeGundishapurSnapshot(built, restocked).needsRestock).toBe(false);
  });

  it('activates all 3 Wave 2 synergies and enforces the 70% mortality reduction cap', () => {
    const base = constructGundishapurAcademy(getInitialIranShahrSaveData()).nextSave;

    // 1. Herbal Garden Synergy (Pasargadae + Gundishapur)
    const withPasargadae = unlockIranShahrMonumentInSave(base, PASARGADAE_MONUMENT_ID);
    const herbalSnap = computeGundishapurSnapshot(withPasargadae, {
      academyMode: 'bimaristan_care',
      herbariumDepletionPercent: 0,
    });
    expect(herbalSnap.hasHerbalGardenSynergy).toBe(true);
    expect(herbalSnap.hasGrandAcademySynergy).toBe(false);
    expect(herbalSnap.hasWave2GoldenAgeSynergy).toBe(false);
    expect(herbalSnap.supplyDepletionRatePerTick).toBe(1); // 2 / 2 = 1
    expect(herbalSnap.mortalityReductionPercent).toBe(45); // 35% + 10% = 45%

    // Halving works even for plague_quarantine (1 -> 0.5)
    const herbalQuarantine = computeGundishapurSnapshot(withPasargadae, {
      academyMode: 'plague_quarantine',
      herbariumDepletionPercent: 0,
    });
    expect(herbalQuarantine.supplyDepletionRatePerTick).toBe(0.5);
    expect(herbalQuarantine.mortalityReductionPercent).toBe(60); // 50% + 10% <= 70% cap
    expect(herbalQuarantine.mortalityReductionRatio).toBeLessThanOrEqual(
      GUNDISHAPUR_MAX_MORTALITY_REDUCTION_CAP,
    );

    const tickedHerbal = advanceGundishapurSupplyTick(
      { academyMode: 'grand_symposium', herbariumDepletionPercent: 10 },
      withPasargadae,
    );
    expect(tickedHerbal.herbariumDepletionPercent).toBe(13); // 10 + (6/2) = 13

    // 2. Grand Academy Synergy (Maragheh + Gundishapur)
    const withMaragheh = unlockIranShahrMonumentInSave(base, MARAGHEH_MONUMENT_ID);
    const grandSnap = computeGundishapurSnapshot(withMaragheh, {
      academyMode: 'bimaristan_care',
      herbariumDepletionPercent: 0,
    });
    expect(grandSnap.hasGrandAcademySynergy).toBe(true);
    expect(grandSnap.scholarWisdomBonusPercent).toBe(29); // 14% + 15% = 29%
    expect(grandSnap.lifespanBonusPercent).toBe(33); // 25% + 8% = 33%

    // 3. Wave 2 Golden Age Synergy (Shushtar + Pasargadae + Maragheh + Gundishapur)
    const withThree = unlockIranShahrMonumentInSave(withPasargadae, MARAGHEH_MONUMENT_ID);
    const withAllFour = unlockIranShahrMonumentInSave(withThree, SHUSHTAR_MONUMENT_ID);
    const goldenSnap = computeGundishapurSnapshot(withAllFour, {
      academyMode: 'bimaristan_care',
      herbariumDepletionPercent: 0,
    });
    expect(goldenSnap.hasHerbalGardenSynergy).toBe(true);
    expect(goldenSnap.hasGrandAcademySynergy).toBe(true);
    expect(goldenSnap.hasWave2GoldenAgeSynergy).toBe(true);
    expect(goldenSnap.moraleBonus).toBe(6);
    expect(goldenSnap.generationalSkillBonusPercent).toBe(10);

    expect(applyGundishapurMoraleBonus(80, withAllFour)).toBe(86);
    expect(applyGundishapurMoraleBonus(98, withAllFour)).toBe(100);
    expect(applyGundishapurGenerationalSkillBonus(0.05, withAllFour)).toBe(0.15);
  });

  it('guards against NaN, Infinity, and negative inputs safely', () => {
    const built = constructGundishapurAcademy(getInitialIranShahrSaveData()).nextSave;

    expect(applyGundishapurLifespanBonus(Number.NaN, built)).toBe(0);
    expect(applyGundishapurLifespanBonus(-25, built)).toBe(0);
    expect(Number.isFinite(applyGundishapurLifespanBonus(Number.POSITIVE_INFINITY, built))).toBe(
      true,
    );

    expect(applyGundishapurMortalityReduction(Number.NaN, built)).toBe(0);
    expect(applyGundishapurMortalityReduction(-12, built)).toBe(0);
    expect(applyGundishapurMortalityReduction(Number.POSITIVE_INFINITY, built)).toBe(0);
    expect(applyGundishapurMortalityReduction(Number.NEGATIVE_INFINITY, built)).toBe(0);

    expect(applyGundishapurScholarWisdomBonus(Number.NaN, built)).toBe(0);
    expect(applyGundishapurScholarWisdomBonus(-10, built)).toBe(0);
    expect(
      Number.isFinite(applyGundishapurScholarWisdomBonus(Number.POSITIVE_INFINITY, built)),
    ).toBe(true);

    expect(applyGundishapurGenerationalSkillBonus(Number.NaN, built)).toBe(0);
    expect(applyGundishapurGenerationalSkillBonus(-0.5, built)).toBe(0);

    expect(applyGundishapurMoraleBonus(Number.NaN, built)).toBe(75);
    const withAll = unlockIranShahrMonumentInSave(
      unlockIranShahrMonumentInSave(
        unlockIranShahrMonumentInSave(built, PASARGADAE_MONUMENT_ID),
        MARAGHEH_MONUMENT_ID,
      ),
      SHUSHTAR_MONUMENT_ID,
    );
    expect(applyGundishapurMoraleBonus(Number.POSITIVE_INFINITY, withAll)).toBe(100);
  });

  it('performs zero-allocation mutation in computeGundishapurSnapshotInto', () => {
    const built = constructGundishapurAcademy(getInitialIranShahrSaveData()).nextSave;

    const preAllocated: GundishapurSnapshot = {
      isConstructed: false,
      academyMode: 'bimaristan_care',
      herbariumDepletionPercent: 0,
      needsRestock: false,
      efficiencyFactor: 0,
      seasonalIllnessImmune: false,
      hasHerbalGardenSynergy: false,
      hasGrandAcademySynergy: false,
      hasWave2GoldenAgeSynergy: false,
      lifespanBonusRatio: 0,
      lifespanBonusPercent: 0,
      mortalityReductionRatio: 0,
      mortalityReductionPercent: 0,
      scholarWisdomBonusRatio: 0,
      scholarWisdomBonusPercent: 0,
      generationalSkillBonusRatio: 0,
      generationalSkillBonusPercent: 0,
      moraleBonus: 0,
      supplyDepletionRatePerTick: 0,
    };

    const returned = computeGundishapurSnapshotInto(preAllocated, built, {
      academyMode: 'plague_quarantine',
      herbariumDepletionPercent: 0,
    });

    expect(returned).toBe(preAllocated);
    expect(preAllocated.isConstructed).toBe(true);
    expect(preAllocated.lifespanBonusPercent).toBe(32);
    expect(preAllocated.mortalityReductionPercent).toBe(50);
    expect(preAllocated.seasonalIllnessImmune).toBe(true);
  });

  it('safely loads and saves operational state when localStorage is unavailable', () => {
    const loadedDefault = loadGundishapurOperationalState();
    expect(loadedDefault.academyMode).toBe('bimaristan_care');
    expect(loadedDefault.herbariumDepletionPercent).toBe(0);

    // Should not throw in node test environment without window
    saveGundishapurOperationalState({
      academyMode: 'grand_symposium',
      herbariumDepletionPercent: 18,
    });
  });
});
