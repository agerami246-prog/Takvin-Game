/**
 * @file iranShahrAdurGushnaspEngine.test.ts
 * @description Comprehensive unit tests for Adur Gushnasp Fire Temple (آتشکده آذرگشسب) engine (Phase 21 — Wave 4 Opener).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getIranShahrMonumentById } from '../iranplanetRegistry';
import {
  ADUR_GUSHNASP_MONUMENT_ID,
  ADUR_GUSHNASP_STORAGE_KEY,
  ADUR_GUSHNASP_MIN_EFFICIENCY_FLOOR,
  ADUR_GUSHNASP_TEND_THRESHOLD_PERCENT,
  ADUR_GUSHNASP_MAX_FIRE_LAW_SYNERGY_RATIO,
  computeAdurGushnaspSnapshot,
  computeAdurGushnaspSnapshotInto,
  constructAdurGushnasp,
  applyAdurGushnaspFireLawBonus,
  applyAdurGushnaspArmyOffenseBonus,
  applyAdurGushnaspOriginEnergyBonus,
  applyAdurGushnaspWisdomBonus,
  advanceAdurGushnaspEmberTick,
  tendAdurGushnaspFlame,
  loadAdurGushnaspOperationalState,
  saveAdurGushnaspOperationalState,
  getAdurGushnaspStorageKey,
  sanitizeAdurGushnaspOperationalState,
  type AdurGushnaspSnapshot,
  type AdurGushnaspOperationalState,
} from '../iranShahrAdurGushnaspEngine';
import { getInitialIranShahrSaveData } from '../iranShahrSaveEngine';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  collectIranShahrGameSaveBundle,
  clearIranShahrStorageForSaveId,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
} from '../iranShahrBundleEngine';
import { PERSEPOLIS_MONUMENT_ID } from '../iranShahrPersepolisEngine';
import { ALAMUT_MONUMENT_ID } from '../iranShahrAlamutEngine';
import { MARAGHEH_MONUMENT_ID } from '../iranShahrMaraghehEngine';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] || null,
    get length() {
      return store.size;
    },
  };
}

class MockCustomEvent {
  detail: unknown;
  constructor(public type: string, params?: { detail?: unknown }) {
    this.detail = params?.detail;
  }
}

describe('Iran-Shahr Adur Gushnasp Engine (Phase 21 — Wave 4 Opener)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('matches exact registry id and baseCost', () => {
    const spec = getIranShahrMonumentById(ADUR_GUSHNASP_MONUMENT_ID);
    expect(spec).toBeDefined();
    expect(spec?.id).toBe('adur_gushnasp');
    expect(spec?.baseCost).toEqual({ gold: 350, energy: 300, stone: 450 });
  });

  it('reports unconstructed state accurately with zero mechanical drift', () => {
    const save = getInitialIranShahrSaveData();
    const snapshot = computeAdurGushnaspSnapshot(save);
    expect(snapshot.isConstructed).toBe(false);
    expect(snapshot.efficiencyFactor).toBe(0);
    expect(snapshot.fireLawSynergyRatio).toBe(0);
    expect(snapshot.armyOffenseBonusRatio).toBe(0);
    expect(snapshot.originEnergyBonusRatio).toBe(0);
    expect(snapshot.wisdomBonusRatio).toBe(0);
    expect(snapshot.hunterGuildEmberBonusRatio).toBe(0);
    expect(snapshot.needsFlameTending).toBe(false);
    expect(snapshot.hasAncientSplendorSynergy).toBe(false);
    expect(snapshot.hasBladeAndEmberSynergy).toBe(false);
    expect(snapshot.hasStarAndFireSynergy).toBe(false);

    expect(applyAdurGushnaspFireLawBonus(100, save)).toBe(100);
    expect(applyAdurGushnaspArmyOffenseBonus(200, save)).toBe(200);
    expect(applyAdurGushnaspOriginEnergyBonus(50, save)).toBe(50);
    expect(applyAdurGushnaspWisdomBonus(40, save)).toBe(40);
  });

  it('performs atomic construction with exact registry cost deduction and preserves schemaVersion 2', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 600, energy: 500, stone: 700, rareRelics: [] },
    };

    const res = constructAdurGushnasp(save);
    expect(res.ok).toBe(true);
    expect(res.nextSave.schemaVersion).toBe(2);
    expect(res.nextSave.gatheredPlunder.gold).toBe(600 - 350);
    expect(res.nextSave.gatheredPlunder.energy).toBe(500 - 300);
    expect(res.nextSave.gatheredPlunder.stone).toBe(700 - 450);
    expect(res.nextSave.unlockedMonuments[ADUR_GUSHNASP_MONUMENT_ID]).toBe(true);

    const snapshot = computeAdurGushnaspSnapshot(res.nextSave);
    expect(snapshot.isConstructed).toBe(true);
    expect(snapshot.efficiencyFactor).toBe(1.0);
  });

  it('rejects insufficient resources and prevents duplicate construction', () => {
    const brokeSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 200, energy: 300, stone: 450, rareRelics: [] },
    };
    const failRes = constructAdurGushnasp(brokeSave);
    expect(failRes.ok).toBe(false);
    expect(failRes.nextSave.unlockedMonuments[ADUR_GUSHNASP_MONUMENT_ID]).toBeFalsy();

    const richSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    };
    const first = constructAdurGushnasp(richSave);
    expect(first.ok).toBe(true);
    const second = constructAdurGushnasp(first.nextSave);
    expect(second.ok).toBe(false);
    expect(second.nextSave.gatheredPlunder.gold).toBe(first.nextSave.gatheredPlunder.gold);
    expect(second.nextSave.gatheredPlunder.energy).toBe(first.nextSave.gatheredPlunder.energy);
    expect(second.nextSave.gatheredPlunder.stone).toBe(first.nextSave.gatheredPlunder.stone);
  });

  it('computes accurate 3-mode tradeoffs for eternal_flame_balance, war_hearth_forge, and lakeside_sanctuary', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: { [ADUR_GUSHNASP_MONUMENT_ID]: true },
    };

    const balanceSnap = computeAdurGushnaspSnapshot(save, {
      templeMode: 'eternal_flame_balance',
      emberDepletionPercent: 0,
    });
    expect(balanceSnap.fireLawSynergyRatio).toBeCloseTo(0.26, 5);
    expect(balanceSnap.armyOffenseBonusRatio).toBeCloseTo(0.24, 5);
    expect(balanceSnap.originEnergyBonusRatio).toBeCloseTo(0.14, 5);
    expect(balanceSnap.wisdomBonusRatio).toBe(0);
    expect(balanceSnap.emberDepletionRatePerTick).toBe(2);

    const forgeSnap = computeAdurGushnaspSnapshot(save, {
      templeMode: 'war_hearth_forge',
      emberDepletionPercent: 0,
    });
    expect(forgeSnap.fireLawSynergyRatio).toBeCloseTo(0.38, 5);
    expect(forgeSnap.armyOffenseBonusRatio).toBeCloseTo(0.4, 5);
    expect(forgeSnap.originEnergyBonusRatio).toBeCloseTo(0.08, 5);
    expect(forgeSnap.wisdomBonusRatio).toBe(0);
    expect(forgeSnap.emberDepletionRatePerTick).toBe(5);
    expect(
      applyAdurGushnaspFireLawBonus(100, save, {
        templeMode: 'war_hearth_forge',
        emberDepletionPercent: 0,
      }),
    ).toBeCloseTo(138, 5);
    expect(
      applyAdurGushnaspArmyOffenseBonus(100, save, {
        templeMode: 'war_hearth_forge',
        emberDepletionPercent: 0,
      }),
    ).toBeCloseTo(140, 5);

    const sanctuarySnap = computeAdurGushnaspSnapshot(save, {
      templeMode: 'lakeside_sanctuary',
      emberDepletionPercent: 0,
    });
    expect(sanctuarySnap.fireLawSynergyRatio).toBeCloseTo(0.22, 5);
    expect(sanctuarySnap.armyOffenseBonusRatio).toBeCloseTo(0.14, 5);
    expect(sanctuarySnap.originEnergyBonusRatio).toBeCloseTo(0.24, 5);
    expect(sanctuarySnap.wisdomBonusRatio).toBeCloseTo(0.14, 5);
    expect(sanctuarySnap.emberDepletionRatePerTick).toBe(0);
    expect(
      applyAdurGushnaspOriginEnergyBonus(100, save, {
        templeMode: 'lakeside_sanctuary',
        emberDepletionPercent: 0,
      }),
    ).toBeCloseTo(124, 5);
    expect(
      applyAdurGushnaspWisdomBonus(100, save, {
        templeMode: 'lakeside_sanctuary',
        emberDepletionPercent: 0,
      }),
    ).toBeCloseTo(114, 5);
  });

  it('activates all 3 monument synergies accurately and enforces the 75% fire law cap', () => {
    // 1. Persepolis + Adur Gushnasp (hasAncientSplendorSynergy): +12% origin energy, +10% offense, halved depletion rate
    const splendorSave = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: {
        [PERSEPOLIS_MONUMENT_ID]: true,
        [ADUR_GUSHNASP_MONUMENT_ID]: true,
      },
    };
    const splendorSnap = computeAdurGushnaspSnapshot(splendorSave, {
      templeMode: 'eternal_flame_balance',
      emberDepletionPercent: 0,
    });
    expect(splendorSnap.hasAncientSplendorSynergy).toBe(true);
    expect(splendorSnap.originEnergyBonusRatio).toBeCloseTo(0.14 + 0.12, 5);
    expect(splendorSnap.armyOffenseBonusRatio).toBeCloseTo(0.24 + 0.1, 5);
    expect(splendorSnap.emberDepletionRatePerTick).toBe(1);

    const splendorForgeSnap = computeAdurGushnaspSnapshot(splendorSave, {
      templeMode: 'war_hearth_forge',
      emberDepletionPercent: 0,
    });
    expect(splendorForgeSnap.emberDepletionRatePerTick).toBe(2.5);

    // 2. Alamut + Adur Gushnasp (hasBladeAndEmberSynergy): +15% offense & hunter guild ember bonus
    const bladeSave = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: {
        [ALAMUT_MONUMENT_ID]: true,
        [ADUR_GUSHNASP_MONUMENT_ID]: true,
      },
    };
    const bladeSnap = computeAdurGushnaspSnapshot(bladeSave, {
      templeMode: 'war_hearth_forge',
      emberDepletionPercent: 0,
    });
    expect(bladeSnap.hasBladeAndEmberSynergy).toBe(true);
    expect(bladeSnap.armyOffenseBonusRatio).toBeCloseTo(0.4 + 0.15, 5);
    expect(bladeSnap.hunterGuildEmberBonusRatio).toBeCloseTo(0.15, 5);
    expect(bladeSnap.hunterGuildEmberBonusPercent).toBe(15);

    // 3. Maragheh + Adur Gushnasp (hasStarAndFireSynergy): +18% fire law synergy (capped at 75%), +12% wisdom
    const starFireSave = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: {
        [MARAGHEH_MONUMENT_ID]: true,
        [ADUR_GUSHNASP_MONUMENT_ID]: true,
      },
    };
    const starFireSnap = computeAdurGushnaspSnapshot(starFireSave, {
      templeMode: 'war_hearth_forge',
      emberDepletionPercent: 0,
    });
    expect(starFireSnap.hasStarAndFireSynergy).toBe(true);
    expect(starFireSnap.fireLawSynergyRatio).toBeCloseTo(0.38 + 0.18, 5);
    expect(starFireSnap.fireLawSynergyRatio).toBeLessThanOrEqual(
      ADUR_GUSHNASP_MAX_FIRE_LAW_SYNERGY_RATIO,
    );
    expect(starFireSnap.wisdomBonusRatio).toBeCloseTo(0.12, 5);

    // Combined all 3 synergies in lakeside_sanctuary: wisdom = 0.14 + 0.12 = 0.26; offense = 0.14 + 0.10 + 0.15 = 0.39
    const allThreeSave = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: {
        [PERSEPOLIS_MONUMENT_ID]: true,
        [ALAMUT_MONUMENT_ID]: true,
        [MARAGHEH_MONUMENT_ID]: true,
        [ADUR_GUSHNASP_MONUMENT_ID]: true,
      },
    };
    const allThreeSnap = computeAdurGushnaspSnapshot(allThreeSave, {
      templeMode: 'lakeside_sanctuary',
      emberDepletionPercent: 0,
    });
    expect(allThreeSnap.hasAncientSplendorSynergy).toBe(true);
    expect(allThreeSnap.hasBladeAndEmberSynergy).toBe(true);
    expect(allThreeSnap.hasStarAndFireSynergy).toBe(true);
    expect(allThreeSnap.wisdomBonusRatio).toBeCloseTo(0.26, 5);
    expect(allThreeSnap.armyOffenseBonusRatio).toBeCloseTo(0.39, 5);
    expect(allThreeSnap.originEnergyBonusRatio).toBeCloseTo(0.36, 5);
    expect(allThreeSnap.fireLawSynergyRatio).toBeLessThanOrEqual(
      ADUR_GUSHNASP_MAX_FIRE_LAW_SYNERGY_RATIO,
    );
  });

  it('handles ember depletion ticks, tending, and enforces >= 0.60 efficiency floor (anti-soft-lock)', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: { [ADUR_GUSHNASP_MONUMENT_ID]: true },
    };

    let op: AdurGushnaspOperationalState = {
      templeMode: 'war_hearth_forge',
      emberDepletionPercent: 0,
    };

    // 13 ticks * 5%/tick = 65% (exact tending threshold)
    for (let i = 0; i < 13; i++) {
      op = advanceAdurGushnaspEmberTick(op, save);
    }
    expect(op.emberDepletionPercent).toBe(ADUR_GUSHNASP_TEND_THRESHOLD_PERCENT);
    const thresholdSnap = computeAdurGushnaspSnapshot(save, op);
    expect(thresholdSnap.needsFlameTending).toBe(true);

    // At 100% depletion, efficiencyFactor floors at 0.60 (no soft-lock)
    const maxDepletedSnap = computeAdurGushnaspSnapshot(save, {
      templeMode: 'eternal_flame_balance',
      emberDepletionPercent: 100,
    });
    expect(maxDepletedSnap.efficiencyFactor).toBe(ADUR_GUSHNASP_MIN_EFFICIENCY_FLOOR);
    expect(maxDepletedSnap.fireLawSynergyRatio).toBeCloseTo(0.26 * 0.6, 5);
    expect(maxDepletedSnap.armyOffenseBonusRatio).toBeCloseTo(0.24 * 0.6, 5);

    // tendAdurGushnaspFlame resets emberDepletionPercent back to 0 and restores 1.0 efficiency
    const tendedOp = tendAdurGushnaspFlame({
      templeMode: 'war_hearth_forge',
      emberDepletionPercent: 92,
    });
    expect(tendedOp.emberDepletionPercent).toBe(0);
    expect(tendedOp.templeMode).toBe('war_hearth_forge');
    expect(computeAdurGushnaspSnapshot(save, tendedOp).efficiencyFactor).toBe(1.0);

    // Lakeside sanctuary has 0%/tick depletion
    const sanctuaryTickOp = advanceAdurGushnaspEmberTick(
      { templeMode: 'lakeside_sanctuary', emberDepletionPercent: 18 },
      save,
    );
    expect(sanctuaryTickOp.emberDepletionPercent).toBe(18);

    // Persepolis halves depletion rate on advanceAdurGushnaspEmberTick (2% -> 1%)
    const persepolisSave = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: {
        [PERSEPOLIS_MONUMENT_ID]: true,
        [ADUR_GUSHNASP_MONUMENT_ID]: true,
      },
    };
    const halvedTickOp = advanceAdurGushnaspEmberTick(
      { templeMode: 'eternal_flame_balance', emberDepletionPercent: 10 },
      persepolisSave,
    );
    expect(halvedTickOp.emberDepletionPercent).toBe(11);
  });

  it('persists operational state per saveId and integrates with IranShahrBundleEngine & clearIranShahrStorageForSaveId', () => {
    const storage = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage: storage,
      dispatchEvent: vi.fn(),
    });
    vi.stubGlobal('CustomEvent', MockCustomEvent);

    expect(IRANSHAHR_ALL_BASE_STORAGE_KEYS).toContain(ADUR_GUSHNASP_STORAGE_KEY);
    expect(getAdurGushnaspStorageKey('save_alpha')).toBe(`${ADUR_GUSHNASP_STORAGE_KEY}_save_alpha`);
    expect(getAdurGushnaspStorageKey('save_beta')).toBe(`${ADUR_GUSHNASP_STORAGE_KEY}_save_beta`);

    const opA: AdurGushnaspOperationalState = {
      templeMode: 'war_hearth_forge',
      emberDepletionPercent: 42,
    };
    const opB: AdurGushnaspOperationalState = {
      templeMode: 'lakeside_sanctuary',
      emberDepletionPercent: 5,
    };

    saveAdurGushnaspOperationalState(opA, 'save_alpha');
    saveAdurGushnaspOperationalState(opB, 'save_beta');

    expect(loadAdurGushnaspOperationalState('save_alpha')).toEqual(opA);
    expect(loadAdurGushnaspOperationalState('save_beta')).toEqual(opB);

    const bundle = collectIranShahrGameSaveBundle('save_alpha');
    expect(bundle).toBeDefined();
    expect(bundle?.adurGushnasp).toEqual(opA);
    expect(bundle?.save.schemaVersion).toBe(2);

    const sanitizedBundle = sanitizeIranShahrGameSaveBundle({
      save: { schemaVersion: 2 },
      adurGushnasp: {
        templeMode: 'invalid_mode',
        emberDepletionPercent: 300,
      },
    });
    expect(sanitizedBundle?.adurGushnasp).toEqual({
      templeMode: 'eternal_flame_balance',
      emberDepletionPercent: 100,
    });

    hydrateIranShahrStorageFromGameSave('save_gamma', bundle, { overwrite: true });
    expect(loadAdurGushnaspOperationalState('save_gamma')).toEqual(opA);

    clearIranShahrStorageForSaveId('save_alpha');
    expect(storage.getItem(getAdurGushnaspStorageKey('save_alpha'))).toBeNull();
    expect(loadAdurGushnaspOperationalState('save_beta')).toEqual(opB);
  });

  it('guards all functions against NaN, Infinity, negative numbers, and malformed inputs', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: { [ADUR_GUSHNASP_MONUMENT_ID]: true },
    };

    const dirtyOp = sanitizeAdurGushnaspOperationalState({
      templeMode: 'unknown_mode',
      emberDepletionPercent: Number.NaN,
    });
    expect(dirtyOp).toEqual({
      templeMode: 'eternal_flame_balance',
      emberDepletionPercent: 0,
    });

    expect(sanitizeAdurGushnaspOperationalState(null)).toEqual({
      templeMode: 'eternal_flame_balance',
      emberDepletionPercent: 0,
    });

    expect(applyAdurGushnaspFireLawBonus(Number.NaN, save)).toBe(0);
    expect(applyAdurGushnaspFireLawBonus(-50, save)).toBe(0);
    expect(applyAdurGushnaspFireLawBonus(Number.POSITIVE_INFINITY, save)).toBe(0);
    expect(applyAdurGushnaspArmyOffenseBonus(Number.NaN, save)).toBe(0);
    expect(applyAdurGushnaspArmyOffenseBonus(-100, save)).toBe(0);
    expect(applyAdurGushnaspOriginEnergyBonus(Number.NEGATIVE_INFINITY, save)).toBe(0);
    expect(applyAdurGushnaspWisdomBonus(Number.NaN, save)).toBe(0);
    expect(applyAdurGushnaspWisdomBonus(-25, save)).toBe(0);
  });

  it('supports Zero-Allocation snapshot updates via computeAdurGushnaspSnapshotInto', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: {
        [PERSEPOLIS_MONUMENT_ID]: true,
        [ALAMUT_MONUMENT_ID]: true,
        [MARAGHEH_MONUMENT_ID]: true,
        [ADUR_GUSHNASP_MONUMENT_ID]: true,
      },
    };
    const out: AdurGushnaspSnapshot = computeAdurGushnaspSnapshot(null);
    const ret = computeAdurGushnaspSnapshotInto(out, save, {
      templeMode: 'war_hearth_forge',
      emberDepletionPercent: 20,
    });
    expect(ret).toBe(out);
    expect(out.isConstructed).toBe(true);
    expect(out.hasAncientSplendorSynergy).toBe(true);
    expect(out.hasBladeAndEmberSynergy).toBe(true);
    expect(out.hasStarAndFireSynergy).toBe(true);
    expect(out.fireLawSynergyRatio).toBeLessThanOrEqual(ADUR_GUSHNASP_MAX_FIRE_LAW_SYNERGY_RATIO);
  });
});
