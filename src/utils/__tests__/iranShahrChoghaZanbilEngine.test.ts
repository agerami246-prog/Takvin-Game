/**
 * @file iranShahrChoghaZanbilEngine.test.ts
 * @description Unit tests for Chogha Zanbil Ziggurat engine
 * (Iran-Shahr Planet, Roadmap 3, Phase 15 — Second Phase of Wave 3: Glory & Defense).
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
import { PERSEPOLIS_MONUMENT_ID } from '../iranShahrPersepolisEngine';
import {
  CHOGHA_ZANBIL_MAX_CRISIS_DAMAGE_REDUCTION_RATIO,
  CHOGHA_ZANBIL_MIN_EFFICIENCY_FLOOR,
  CHOGHA_ZANBIL_MODE_PRESETS,
  CHOGHA_ZANBIL_MONUMENT_ID,
  CHOGHA_ZANBIL_RESTORATION_THRESHOLD_PERCENT,
  CHOGHA_ZANBIL_STORAGE_KEY,
  advanceChoghaZanbilWearTick,
  applyChoghaZanbilCrisisDamageReduction,
  applyChoghaZanbilCrisisMitigationBoost,
  applyChoghaZanbilCrisisMoraleBonus,
  applyChoghaZanbilDefenseBonus,
  applyChoghaZanbilWisdomBonus,
  computeChoghaZanbilSnapshot,
  computeChoghaZanbilSnapshotInto,
  constructChoghaZanbil,
  getChoghaZanbilStorageKey,
  isChoghaZanbilConstructed,
  loadChoghaZanbilOperationalState,
  restoreChoghaZanbilBricks,
  sanitizeChoghaZanbilOperationalState,
  saveChoghaZanbilOperationalState,
  type ChoghaZanbilSnapshot,
} from '../iranShahrChoghaZanbilEngine';
import { getIranShahrMonumentById } from '../iranplanetRegistry';
import {
  contributeCrisisMitigationAction,
  createInitialCrisisPacingState,
  startCrisisForewarning,
} from '../realTimeCrisisLifecycleEngine';
import type { CrisisEvent } from '../../data/crisisDeck';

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

function buildFundedInitialSave() {
  const base = getInitialIranShahrSaveData();
  return {
    ...base,
    gatheredPlunder: {
      ...base.gatheredPlunder,
      gold: 800,
      energy: 400,
      stone: 1000,
    },
  };
}

const SAMPLE_CRISIS: CrisisEvent = {
  id: 'test_crisis_chogha',
  decisionTemplateId: 'crisis_reactor',
  title: 'تنش هسته‌ای',
  description: 'آزمون بحران برای زیگورات چغازنبیل',
  severityLabel: 'هشدار بالا',
  triggeredAtYear: 10,
  leftChoice: {
    label: 'مهار سریع',
    strategyHint: 'کاهش فوری تنش',
    warningText: 'مصرف انرژی',
    effects: { energy: -20 },
    stabilityDelta: -3,
  },
  rightChoice: {
    label: 'پاسخ مهندسی',
    strategyHint: 'تقویت پایداری',
    warningText: 'مصرف اندک انرژی',
    effects: { energy: -10 },
    stabilityDelta: 0,
  },
};

describe('IranShahrChoghaZanbilEngine (Roadmap 3, Phase 15)', () => {
  beforeEach(() => {
    setActiveIranShahrSaveId(null);
  });

  afterEach(() => {
    setActiveIranShahrSaveId(null);
    vi.unstubAllGlobals();
  });

  it('reports unconstructed state safely with zero bonuses and pass-through helpers', () => {
    const initial = getInitialIranShahrSaveData();
    const spec = getIranShahrMonumentById('chogha_zanbil');
    expect(spec?.id).toBe('chogha_zanbil');
    expect(spec?.baseCost).toEqual({ gold: 400, energy: 200, stone: 700 });
    expect(CHOGHA_ZANBIL_MONUMENT_ID).toBe('chogha_zanbil');
    expect(CHOGHA_ZANBIL_STORAGE_KEY).toBe('takvin_iranshahr_chogha_zanbil_op_v1');
    expect(isChoghaZanbilConstructed(initial)).toBe(false);

    const snapshot = computeChoghaZanbilSnapshot(initial);
    expect(snapshot.isConstructed).toBe(false);
    expect(snapshot.efficiencyFactor).toBe(0);
    expect(snapshot.needsBrickRestoration).toBe(false);
    expect(snapshot.hasKhuzestanAncientSynergy).toBe(false);
    expect(snapshot.hasImperialSanctuarySynergy).toBe(false);
    expect(snapshot.cityDefenseBonusRatio).toBe(0);
    expect(snapshot.cityDefenseBonusPercent).toBe(0);
    expect(snapshot.crisisDamageReductionRatio).toBe(0);
    expect(snapshot.crisisDamageReductionPercent).toBe(0);
    expect(snapshot.crisisMitigationBoostRatio).toBe(0);
    expect(snapshot.crisisMitigationBoostPercent).toBe(0);
    expect(snapshot.wisdomBonusRatio).toBe(0);
    expect(snapshot.wisdomBonusPercent).toBe(0);
    expect(snapshot.crisisMoraleBonus).toBe(0);
    expect(snapshot.brickWearRatePerTick).toBe(0);

    expect(applyChoghaZanbilDefenseBonus(200, initial)).toBe(200);
    expect(applyChoghaZanbilCrisisDamageReduction(50, initial)).toBe(50);
    expect(applyChoghaZanbilCrisisMitigationBoost(20, initial)).toBe(20);
    expect(applyChoghaZanbilWisdomBonus(40, initial)).toBe(40);
    expect(applyChoghaZanbilCrisisMoraleBonus(72, true, initial)).toBe(72);
  });

  it('constructs Chogha Zanbil atomically, deducts exact cost (400g, 200e, 700s), and prevents duplicate or underfunded builds', () => {
    const initial = buildFundedInitialSave();
    const built = constructChoghaZanbil(initial);

    expect(built.ok).toBe(true);
    expect(built.reason).toBe('built');
    expect(isChoghaZanbilConstructed(built.nextSave)).toBe(true);
    expect(built.nextSave.gatheredPlunder.gold).toBe(initial.gatheredPlunder.gold - 400);
    expect(built.nextSave.gatheredPlunder.energy).toBe(initial.gatheredPlunder.energy - 200);
    expect(built.nextSave.gatheredPlunder.stone).toBe(initial.gatheredPlunder.stone - 700);

    // Input save remains immutable
    expect(isChoghaZanbilConstructed(initial)).toBe(false);

    // Duplicate build prevention
    const duplicate = constructChoghaZanbil(built.nextSave);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('already_built');

    // Insufficient funds prevention
    const initialSave = getInitialIranShahrSaveData();
    const lowResourcesSave = {
      ...initialSave,
      gatheredPlunder: {
        ...initialSave.gatheredPlunder,
        gold: 150,
        energy: 80,
        stone: 250,
      },
    };
    const underfunded = constructChoghaZanbil(lowResourcesSave);
    expect(underfunded.ok).toBe(false);
    expect(underfunded.reason).toBe('insufficient_resources');
  });

  it('isolates Chogha Zanbil operational storage per saveId and preserves schemaVersion: 2', () => {
    const memoryStorage = createMemoryStorage();
    vi.stubGlobal('CustomEvent', MockCustomEvent);
    vi.stubGlobal('window', {
      localStorage: memoryStorage,
      dispatchEvent: vi.fn(),
    });

    expect(getChoghaZanbilStorageKey('save_alpha')).toBe(
      `${CHOGHA_ZANBIL_STORAGE_KEY}_save_alpha`,
    );
    expect(getChoghaZanbilStorageKey('save_beta')).toBe(
      `${CHOGHA_ZANBIL_STORAGE_KEY}_save_beta`,
    );

    saveChoghaZanbilOperationalState(
      { zigguratMode: 'sacred_ward', glazedBrickWearPercent: 42.5 },
      'save_alpha',
    );
    saveChoghaZanbilOperationalState(
      { zigguratMode: 'elamite_archive', glazedBrickWearPercent: 11 },
      'save_beta',
    );

    expect(loadChoghaZanbilOperationalState('save_alpha')).toEqual({
      zigguratMode: 'sacred_ward',
      glazedBrickWearPercent: 42.5,
    });
    expect(loadChoghaZanbilOperationalState('save_beta')).toEqual({
      zigguratMode: 'elamite_archive',
      glazedBrickWearPercent: 11,
    });
    expect(loadChoghaZanbilOperationalState('save_clean')).toEqual({
      zigguratMode: 'ziggurat_bastion',
      glazedBrickWearPercent: 0,
    });

    const built = constructChoghaZanbil(buildFundedInitialSave()).nextSave;
    expect(built.schemaVersion).toBe(2);
    const roundTrip = deserializeIranShahrSave(serializeIranShahrSave(built));
    expect(roundTrip.schemaVersion).toBe(2);
    expect(roundTrip.unlockedMonuments[CHOGHA_ZANBIL_MONUMENT_ID]).toBe(true);
  });

  it('compares tactical trade-offs across all 3 Ziggurat modes and integrates with crisis mitigation', () => {
    const built = constructChoghaZanbil(buildFundedInitialSave()).nextSave;

    const bastion = computeChoghaZanbilSnapshot(built, {
      zigguratMode: 'ziggurat_bastion',
      glazedBrickWearPercent: 0,
    });
    const ward = computeChoghaZanbilSnapshot(built, {
      zigguratMode: 'sacred_ward',
      glazedBrickWearPercent: 0,
    });
    const archive = computeChoghaZanbilSnapshot(built, {
      zigguratMode: 'elamite_archive',
      glazedBrickWearPercent: 0,
    });

    expect(bastion.cityDefenseBonusPercent).toBe(28);
    expect(bastion.crisisDamageReductionPercent).toBe(22);
    expect(bastion.crisisMitigationBoostPercent).toBe(10);
    expect(bastion.wisdomBonusPercent).toBe(0);
    expect(bastion.crisisMoraleBonus).toBe(0);
    expect(bastion.brickWearRatePerTick).toBe(2);

    expect(ward.cityDefenseBonusPercent).toBe(38);
    expect(ward.crisisDamageReductionPercent).toBe(36);
    expect(ward.crisisMitigationBoostPercent).toBe(20);
    expect(ward.wisdomBonusPercent).toBe(0);
    expect(ward.crisisMoraleBonus).toBe(5);
    expect(ward.brickWearRatePerTick).toBe(5);

    expect(archive.cityDefenseBonusPercent).toBe(18);
    expect(archive.crisisDamageReductionPercent).toBe(14);
    expect(archive.crisisMitigationBoostPercent).toBe(0);
    expect(archive.wisdomBonusPercent).toBe(16);
    expect(archive.crisisMoraleBonus).toBe(0);
    expect(archive.brickWearRatePerTick).toBe(0);
    expect(CHOGHA_ZANBIL_MODE_PRESETS.elamite_archive.brickWearRatePerTick).toBe(0);

    // Direct helper effects
    expect(
      applyChoghaZanbilDefenseBonus(100, built, {
        zigguratMode: 'ziggurat_bastion',
        glazedBrickWearPercent: 0,
      }),
    ).toBe(128);
    expect(
      applyChoghaZanbilCrisisDamageReduction(100, built, {
        zigguratMode: 'sacred_ward',
        glazedBrickWearPercent: 0,
      }),
    ).toBe(64);
    expect(
      applyChoghaZanbilCrisisMitigationBoost(25, built, {
        zigguratMode: 'sacred_ward',
        glazedBrickWearPercent: 0,
      }),
    ).toBe(30); // 25 * 1.2 = 30
    expect(
      applyChoghaZanbilWisdomBonus(100, built, {
        zigguratMode: 'elamite_archive',
        glazedBrickWearPercent: 0,
      }),
    ).toBe(116);

    // Crisis morale bonus applies ONLY when crisis is active and caps at 100
    expect(
      applyChoghaZanbilCrisisMoraleBonus(80, false, built, {
        zigguratMode: 'sacred_ward',
        glazedBrickWearPercent: 0,
      }),
    ).toBe(80);
    expect(
      applyChoghaZanbilCrisisMoraleBonus(80, true, built, {
        zigguratMode: 'sacred_ward',
        glazedBrickWearPercent: 0,
      }),
    ).toBe(85);
    expect(
      applyChoghaZanbilCrisisMoraleBonus(98, true, built, {
        zigguratMode: 'sacred_ward',
        glazedBrickWearPercent: 0,
      }),
    ).toBe(100);

    // Real integration with realTimeCrisisLifecycleEngine mitigation actions
    const nowMs = 1_700_000_000_000;
    const pacing = startCrisisForewarning(
      createInitialCrisisPacingState(nowMs),
      SAMPLE_CRISIS,
      nowMs,
    );
    const boostedAmount = applyChoghaZanbilCrisisMitigationBoost(25, built, {
      zigguratMode: 'sacred_ward',
      glazedBrickWearPercent: 0,
    });
    const mitigated = contributeCrisisMitigationAction(pacing, 'build', boostedAmount);
    expect(mitigated.activeCrisis?.mitigationProgress).toBe(30);
  });

  it('manages glazed-brick wear, >= 65% restoration threshold, 0.6 efficiency floor (no soft-lock), and restoration', () => {
    const built = constructChoghaZanbil(buildFundedInitialSave()).nextSave;

    const afterTick = advanceChoghaZanbilWearTick(
      { zigguratMode: 'sacred_ward', glazedBrickWearPercent: 60 },
      built,
    );
    expect(afterTick.glazedBrickWearPercent).toBe(65);

    const warnSnap = computeChoghaZanbilSnapshot(built, afterTick);
    expect(CHOGHA_ZANBIL_RESTORATION_THRESHOLD_PERCENT).toBe(65);
    expect(warnSnap.needsBrickRestoration).toBe(true);

    // Archive mode has 0%/tick wear
    const archiveTick = advanceChoghaZanbilWearTick(
      { zigguratMode: 'elamite_archive', glazedBrickWearPercent: 20 },
      built,
    );
    expect(archiveTick.glazedBrickWearPercent).toBe(20);

    // At 100% wear: efficiency floored at 0.6 (never soft-locked to 0)
    const maxedSnap = computeChoghaZanbilSnapshot(built, {
      zigguratMode: 'ziggurat_bastion',
      glazedBrickWearPercent: 100,
    });
    expect(maxedSnap.efficiencyFactor).toBe(CHOGHA_ZANBIL_MIN_EFFICIENCY_FLOOR);
    expect(maxedSnap.efficiencyFactor).toBe(0.6);
    expect(maxedSnap.cityDefenseBonusRatio).toBe(Number((0.28 * 0.6).toFixed(3))); // 0.168
    expect(maxedSnap.crisisDamageReductionRatio).toBe(Number((0.22 * 0.6).toFixed(3))); // 0.132
    expect(maxedSnap.crisisMitigationBoostRatio).toBe(Number((0.1 * 0.6).toFixed(3))); // 0.06

    const restored = restoreChoghaZanbilBricks(afterTick);
    expect(restored.glazedBrickWearPercent).toBe(0);
    expect(restored.zigguratMode).toBe('sacred_ward');
    expect(computeChoghaZanbilSnapshot(built, restored).needsBrickRestoration).toBe(false);
  });

  it('activates Khuzestan Ancient (Shushtar + Chogha Zanbil) and Imperial Sanctuary (Persepolis + Chogha Zanbil) synergies with 60% damage reduction cap', () => {
    const base = constructChoghaZanbil(buildFundedInitialSave()).nextSave;

    // 1. Khuzestan Ancient Synergy: Shushtar + Chogha Zanbil
    const withShushtar = unlockIranShahrMonumentInSave(base, SHUSHTAR_MONUMENT_ID);
    const khuzestanSnap = computeChoghaZanbilSnapshot(withShushtar, {
      zigguratMode: 'ziggurat_bastion',
      glazedBrickWearPercent: 0,
    });
    expect(khuzestanSnap.hasKhuzestanAncientSynergy).toBe(true);
    expect(khuzestanSnap.hasImperialSanctuarySynergy).toBe(false);
    expect(khuzestanSnap.cityDefenseBonusPercent).toBe(38); // 28% + 10%
    expect(khuzestanSnap.brickWearRatePerTick).toBe(1); // 2 / 2

    const tickedKhuzestan = advanceChoghaZanbilWearTick(
      { zigguratMode: 'sacred_ward', glazedBrickWearPercent: 10 },
      withShushtar,
    );
    expect(tickedKhuzestan.glazedBrickWearPercent).toBe(12.5); // 10 + (5 / 2)

    // 2. Imperial Sanctuary Synergy: Persepolis + Chogha Zanbil
    const withPersepolis = unlockIranShahrMonumentInSave(base, PERSEPOLIS_MONUMENT_ID);
    const imperialSnap = computeChoghaZanbilSnapshot(withPersepolis, {
      zigguratMode: 'sacred_ward',
      glazedBrickWearPercent: 0,
    });
    expect(imperialSnap.hasKhuzestanAncientSynergy).toBe(false);
    expect(imperialSnap.hasImperialSanctuarySynergy).toBe(true);
    expect(imperialSnap.crisisDamageReductionPercent).toBe(46); // 36% + 10%
    expect(imperialSnap.crisisDamageReductionRatio).toBeLessThanOrEqual(
      CHOGHA_ZANBIL_MAX_CRISIS_DAMAGE_REDUCTION_RATIO,
    );
    expect(imperialSnap.crisisMitigationBoostPercent).toBe(32); // 20% + 12%

    // 3. Combined both synergies simultaneously
    const withBoth = unlockIranShahrMonumentInSave(withPersepolis, SHUSHTAR_MONUMENT_ID);
    const combinedSnap = computeChoghaZanbilSnapshot(withBoth, {
      zigguratMode: 'sacred_ward',
      glazedBrickWearPercent: 0,
    });
    expect(combinedSnap.hasKhuzestanAncientSynergy).toBe(true);
    expect(combinedSnap.hasImperialSanctuarySynergy).toBe(true);
    expect(combinedSnap.cityDefenseBonusPercent).toBe(48); // 38% + 10%
    expect(combinedSnap.crisisDamageReductionPercent).toBe(46); // 36% + 10% <= 60%
    expect(combinedSnap.crisisMitigationBoostPercent).toBe(32); // 20% + 12%
    expect(combinedSnap.brickWearRatePerTick).toBe(2.5); // 5 / 2
  });

  it('guards against NaN, Infinity, negative, and malformed operational inputs safely', () => {
    const built = constructChoghaZanbil(buildFundedInitialSave()).nextSave;

    const clean = sanitizeChoghaZanbilOperationalState({
      zigguratMode: 'invalid_mode' as unknown,
      glazedBrickWearPercent: Number.NaN,
    });
    expect(clean).toEqual({
      zigguratMode: 'ziggurat_bastion',
      glazedBrickWearPercent: 0,
    });

    const clampedInf = sanitizeChoghaZanbilOperationalState({
      zigguratMode: 'sacred_ward',
      glazedBrickWearPercent: Number.POSITIVE_INFINITY,
    });
    expect(clampedInf.glazedBrickWearPercent).toBe(100);

    expect(applyChoghaZanbilDefenseBonus(Number.NaN, built)).toBe(0);
    expect(applyChoghaZanbilDefenseBonus(-50, built)).toBe(0);
    expect(Number.isFinite(applyChoghaZanbilDefenseBonus(Number.POSITIVE_INFINITY, built))).toBe(
      true,
    );

    expect(applyChoghaZanbilCrisisDamageReduction(Number.NaN, built)).toBe(0);
    expect(applyChoghaZanbilCrisisDamageReduction(-25, built)).toBe(0);
    expect(
      Number.isFinite(applyChoghaZanbilCrisisDamageReduction(Number.POSITIVE_INFINITY, built)),
    ).toBe(true);

    expect(applyChoghaZanbilCrisisMitigationBoost(Number.NaN, built)).toBe(0);
    expect(applyChoghaZanbilCrisisMitigationBoost(-10, built)).toBe(0);
    expect(
      Number.isFinite(applyChoghaZanbilCrisisMitigationBoost(Number.POSITIVE_INFINITY, built)),
    ).toBe(true);

    expect(applyChoghaZanbilWisdomBonus(Number.NaN, built)).toBe(0);
    expect(applyChoghaZanbilWisdomBonus(-15, built)).toBe(0);

    expect(
      applyChoghaZanbilCrisisMoraleBonus(Number.NaN, true, built, {
        zigguratMode: 'sacred_ward',
        glazedBrickWearPercent: 0,
      }),
    ).toBe(80);
    expect(
      applyChoghaZanbilCrisisMoraleBonus(Number.POSITIVE_INFINITY, true, built, {
        zigguratMode: 'sacred_ward',
        glazedBrickWearPercent: 0,
      }),
    ).toBe(100);
  });

  it('performs zero-allocation mutation in computeChoghaZanbilSnapshotInto', () => {
    const built = constructChoghaZanbil(buildFundedInitialSave()).nextSave;

    const preAllocated: ChoghaZanbilSnapshot = {
      isConstructed: false,
      zigguratMode: 'ziggurat_bastion',
      glazedBrickWearPercent: 0,
      needsBrickRestoration: false,
      efficiencyFactor: 0,
      hasKhuzestanAncientSynergy: false,
      hasImperialSanctuarySynergy: false,
      cityDefenseBonusRatio: 0,
      cityDefenseBonusPercent: 0,
      crisisDamageReductionRatio: 0,
      crisisDamageReductionPercent: 0,
      crisisMitigationBoostRatio: 0,
      crisisMitigationBoostPercent: 0,
      wisdomBonusRatio: 0,
      wisdomBonusPercent: 0,
      crisisMoraleBonus: 0,
      brickWearRatePerTick: 0,
    };

    const returned = computeChoghaZanbilSnapshotInto(preAllocated, built, {
      zigguratMode: 'sacred_ward',
      glazedBrickWearPercent: 0,
    });

    expect(returned).toBe(preAllocated);
    expect(preAllocated.isConstructed).toBe(true);
    expect(preAllocated.cityDefenseBonusPercent).toBe(38);
    expect(preAllocated.crisisDamageReductionPercent).toBe(36);
    expect(preAllocated.crisisMitigationBoostPercent).toBe(20);
    expect(preAllocated.crisisMoraleBonus).toBe(5);
  });

  it('safely loads and saves operational state when localStorage is unavailable', () => {
    const loadedDefault = loadChoghaZanbilOperationalState();
    expect(loadedDefault.zigguratMode).toBe('ziggurat_bastion');
    expect(loadedDefault.glazedBrickWearPercent).toBe(0);

    // Should not throw in node test environment without window
    saveChoghaZanbilOperationalState({
      zigguratMode: 'elamite_archive',
      glazedBrickWearPercent: 18,
    });
  });
});
