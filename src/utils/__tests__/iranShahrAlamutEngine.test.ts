/**
 * @file iranShahrAlamutEngine.test.ts
 * @description Comprehensive unit tests for Alamut Castle (دژ الموت) engine.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ALAMUT_MONUMENT_ID,
  ALAMUT_STORAGE_KEY,
  computeAlamutSnapshot,
  computeAlamutSnapshotInto,
  constructAlamutCastle,
  applyAlamutHunterGuildBonus,
  applyAlamutHeroTrainingBonus,
  applyAlamutIntelMitigationBoost,
  applyAlamutWisdomBonus,
  advanceAlamutSupplyTick,
  resupplyAlamutConvoy,
  loadAlamutOperationalState,
  saveAlamutOperationalState,
  getAlamutStorageKey,
  type AlamutSnapshot,
  type AlamutOperationalState,
} from '../iranShahrAlamutEngine';
import { getInitialIranShahrSaveData } from '../iranShahrSaveEngine';
import { ARG_BAM_MONUMENT_ID } from '../iranShahrArgBamEngine';
import { MARAGHEH_MONUMENT_ID } from '../iranShahrMaraghehEngine';
import { GUNDISHAPUR_MONUMENT_ID } from '../iranShahrGundishapurEngine';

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
  detail: any;
  constructor(public type: string, params?: { detail?: any }) {
    this.detail = params?.detail;
  }
}

describe('Iran-Shahr Alamut Castle Engine', () => {
  beforeEach(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('reports unconstructed state correctly', () => {
    const save = getInitialIranShahrSaveData();
    const snapshot = computeAlamutSnapshot(save);
    expect(snapshot.isConstructed).toBe(false);
    expect(snapshot.efficiencyFactor).toBe(0);
    expect(applyAlamutHunterGuildBonus(100, save)).toBe(100);
  });

  it('performs atomic construction with exact registry cost', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 500, energy: 300, stone: 600, rareRelics: [] },
    };

    const res = constructAlamutCastle(save);
    expect(res.ok).toBe(true);
    expect(res.nextSave.gatheredPlunder.gold).toBe(500 - 320); // 180
    expect(res.nextSave.gatheredPlunder.energy).toBe(300 - 180); // 120
    expect(res.nextSave.gatheredPlunder.stone).toBe(600 - 500); // 100
    expect(res.nextSave.unlockedMonuments[ALAMUT_MONUMENT_ID]).toBe(true);

    const snapshot = computeAlamutSnapshot(res.nextSave);
    expect(snapshot.isConstructed).toBe(true);
    expect(snapshot.efficiencyFactor).toBe(1.0);
  });

  it('prevents duplicate purchase and insufficient resources', () => {
    const saveBroke = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 100, energy: 10, stone: 50, rareRelics: [] },
    };
    const res1 = constructAlamutCastle(saveBroke);
    expect(res1.ok).toBe(false);
    expect(res1.reason).toBe('insufficient_resources');

    const saveRich = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    };
    const res2 = constructAlamutCastle(saveRich);
    expect(res2.ok).toBe(true);

    const res3 = constructAlamutCastle(res2.nextSave);
    expect(res3.ok).toBe(false); // already constructed
    expect(res3.reason).toBe('already_built');
  });

  it('manages saveId-scoped storage correctly', () => {
    const memoryStorage = createMemoryStorage();
    vi.stubGlobal('CustomEvent', MockCustomEvent);
    vi.stubGlobal('window', {
      localStorage: memoryStorage,
      dispatchEvent: vi.fn(),
    });

    const saveIdA = 'save_alamut_alpha';
    const saveIdB = 'save_alamut_beta';

    const keyA = getAlamutStorageKey(saveIdA);
    const keyB = getAlamutStorageKey(saveIdB);
    expect(keyA).not.toBe(keyB);
    expect(keyA).toContain(ALAMUT_STORAGE_KEY);

    saveAlamutOperationalState({ castleMode: 'elite_vanguard', supplyDepletionPercent: 30 }, saveIdA);
    const stateA = loadAlamutOperationalState(saveIdA);
    const stateB = loadAlamutOperationalState(saveIdB);

    expect(stateA.castleMode).toBe('elite_vanguard');
    expect(stateA.supplyDepletionPercent).toBe(30);
    expect(stateB.castleMode).toBe('eagle_nest_watch'); // default
    expect(stateB.supplyDepletionPercent).toBe(0);

    vi.unstubAllGlobals();
  });

  it('applies hunter guild, hero training, watch speed and wisdom bonuses correctly', () => {
    const save = constructAlamutCastle({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    expect(applyAlamutHunterGuildBonus(100, save, { castleMode: 'eagle_nest_watch', supplyDepletionPercent: 0 })).toBe(124);
    expect(applyAlamutHeroTrainingBonus(100, save, { castleMode: 'eagle_nest_watch', supplyDepletionPercent: 0 })).toBe(120);
    expect(applyAlamutIntelMitigationBoost(100, save, { castleMode: 'eagle_nest_watch', supplyDepletionPercent: 0 })).toBe(118);

    expect(applyAlamutHunterGuildBonus(100, save, { castleMode: 'elite_vanguard', supplyDepletionPercent: 0 })).toBe(136);
    expect(applyAlamutHeroTrainingBonus(100, save, { castleMode: 'elite_vanguard', supplyDepletionPercent: 0 })).toBe(134);

    expect(applyAlamutIntelMitigationBoost(100, save, { castleMode: 'mountain_intelligence', supplyDepletionPercent: 0 })).toBe(130);
    expect(applyAlamutWisdomBonus(100, save, { castleMode: 'mountain_intelligence', supplyDepletionPercent: 0 })).toBe(116);
  });

  it('handles supply depletion and convoy resupply without soft-lock', () => {
    const save = constructAlamutCastle({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    let op: AlamutOperationalState = { castleMode: 'elite_vanguard', supplyDepletionPercent: 60 };
    op = advanceAlamutSupplyTick(op, save); // +5% -> 65%
    let snap = computeAlamutSnapshot(save, op);
    expect(snap.needsSupplyConvoy).toBe(true);
    expect(snap.efficiencyFactor).toBeLessThan(1.0);
    expect(snap.efficiencyFactor).toBeGreaterThanOrEqual(0.6); // Floor protection

    // Resupply convoy
    op = resupplyAlamutConvoy(op);
    snap = computeAlamutSnapshot(save, op);
    expect(snap.supplyDepletionPercent).toBe(0);
    expect(snap.needsSupplyConvoy).toBe(false);
    expect(snap.efficiencyFactor).toBe(1.0);
  });

  it('activates all 3 synergies correctly', () => {
    const save = constructAlamutCastle({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    // 1. Twin Citadels Synergy: Bam Citadel + Alamut Castle
    save.unlockedMonuments[ARG_BAM_MONUMENT_ID] = true;
    let snap = computeAlamutSnapshot(save);
    expect(snap.hasTwinCitadelsSynergy).toBe(true);

    // 2. Mountain Scholars Synergy: Maragheh Observatory + Alamut Castle
    save.unlockedMonuments[MARAGHEH_MONUMENT_ID] = true;
    snap = computeAlamutSnapshot(save);
    expect(snap.hasMountainScholarsSynergy).toBe(true);

    // 3. Hero Recovery Synergy: Gundishapur Academy + Alamut Castle
    save.unlockedMonuments[GUNDISHAPUR_MONUMENT_ID] = true;
    snap = computeAlamutSnapshot(save);
    expect(snap.hasHeroRecoverySynergy).toBe(true);
  });

  it('is completely safe against NaN and non-finite inputs', () => {
    const save = constructAlamutCastle({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    expect(applyAlamutHunterGuildBonus(NaN, save)).toBe(0);
    expect(applyAlamutHeroTrainingBonus(Number.POSITIVE_INFINITY, save)).toBeGreaterThan(0);
    expect(applyAlamutWisdomBonus(-50, save)).toBe(0);
  });

  it('supports zero-allocation computeAlamutSnapshotInto', () => {
    const save = constructAlamutCastle({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    const reusable: AlamutSnapshot = {
      isConstructed: false,
      castleMode: 'eagle_nest_watch',
      supplyDepletionPercent: 0,
      needsSupplyConvoy: false,
      efficiencyFactor: 0,
      hasTwinCitadelsSynergy: false,
      hasMountainScholarsSynergy: false,
      hasHeroRecoverySynergy: false,
      hunterGuildBonusRatio: 0,
      hunterGuildBonusPercent: 0,
      heroTrainingBonusRatio: 0,
      heroTrainingBonusPercent: 0,
      intelMitigationBonusRatio: 0,
      intelMitigationBonusPercent: 0,
      combatDefenseBonusRatio: 0,
      combatDefenseBonusPercent: 0,
      intelWisdomBonusRatio: 0,
      intelWisdomBonusPercent: 0,
      moraleBonus: 0,
      supplyDepletionRatePerTick: 0,
    };

    computeAlamutSnapshotInto(reusable, save, { castleMode: 'elite_vanguard', supplyDepletionPercent: 10 });
    expect(reusable.isConstructed).toBe(true);
    expect(reusable.castleMode).toBe('elite_vanguard');
    expect(reusable.supplyDepletionPercent).toBe(10);
  });
});
