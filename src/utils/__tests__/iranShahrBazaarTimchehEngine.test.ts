/**
 * @file iranShahrBazaarTimchehEngine.test.ts
 * @description Comprehensive unit tests for Grand Bazaar & Timcheh (بازار سرپوشیده و تیمچه) engine (Phase 18).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getIranShahrMonumentById } from '../iranplanetRegistry';
import {
  BAZAAR_TIMCHEH_MONUMENT_ID,
  BAZAAR_TIMCHEH_STORAGE_KEY,
  BAZAAR_TIMCHEH_MAX_COST_DISCOUNT_RATIO,
  BAZAAR_TIMCHEH_MAX_TRADE_BONUS_RATIO,
  BAZAAR_TIMCHEH_MIN_EFFICIENCY_FLOOR,
  computeBazaarTimchehSnapshot,
  computeBazaarTimchehSnapshotInto,
  constructBazaarTimcheh,
  applyBazaarTimchehGoldBonus,
  applyBazaarTimchehConstructionCostDiscount,
  applyBazaarTimchehCrisisLossReduction,
  applyBazaarTimchehMoraleBonus,
  advanceBazaarCongestionTick,
  reorganizeBazaarGuilds,
  loadBazaarTimchehOperationalState,
  saveBazaarTimchehOperationalState,
  getBazaarTimchehStorageKey,
  type BazaarTimchehSnapshot,
  type BazaarTimchehOperationalState,
} from '../iranShahrBazaarTimchehEngine';
import { getInitialIranShahrSaveData } from '../iranShahrSaveEngine';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  collectIranShahrGameSaveBundle,
  clearIranShahrStorageForSaveId,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
} from '../iranShahrBundleEngine';
import { ARG_BAM_MONUMENT_ID } from '../iranShahrArgBamEngine';
import { PERSEPOLIS_MONUMENT_ID } from '../iranShahrPersepolisEngine';
import { WINDCATCHERS_MONUMENT_ID } from '../iranShahrWindcatchersEngine';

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

describe('Iran-Shahr Grand Bazaar & Timcheh Engine (Phase 18)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('matches exact registry id and baseCost', () => {
    const spec = getIranShahrMonumentById(BAZAAR_TIMCHEH_MONUMENT_ID);
    expect(spec).toBeDefined();
    expect(spec?.id).toBe('grand_bazaar');
    expect(spec?.baseCost).toEqual({ gold: 220, energy: 70, stone: 350 });
  });

  it('reports unconstructed state accurately with zero mechanical drift', () => {
    const save = getInitialIranShahrSaveData();
    const snapshot = computeBazaarTimchehSnapshot(save);
    expect(snapshot.isConstructed).toBe(false);
    expect(snapshot.efficiencyFactor).toBe(0);
    expect(snapshot.tradeGoldBonusRatio).toBe(0);
    expect(snapshot.constructionDiscountRatio).toBe(0);
    expect(snapshot.needsGuildAudit).toBe(false);
    expect(applyBazaarTimchehGoldBonus(100, save)).toBe(100);
    expect(applyBazaarTimchehConstructionCostDiscount(200, save)).toBe(200);
    expect(applyBazaarTimchehCrisisLossReduction(50, save)).toBe(50);
    expect(applyBazaarTimchehMoraleBonus(70, save)).toBe(70);
  });

  it('performs atomic construction with exact registry cost deduction', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 500, energy: 200, stone: 600, rareRelics: [] },
    };

    const res = constructBazaarTimcheh(save);
    expect(res.ok).toBe(true);
    expect(res.nextSave.schemaVersion).toBe(2);
    expect(res.nextSave.gatheredPlunder.gold).toBe(500 - 220);
    expect(res.nextSave.gatheredPlunder.energy).toBe(200 - 70);
    expect(res.nextSave.gatheredPlunder.stone).toBe(600 - 350);
    expect(res.nextSave.unlockedMonuments[BAZAAR_TIMCHEH_MONUMENT_ID]).toBe(true);

    const snapshot = computeBazaarTimchehSnapshot(res.nextSave);
    expect(snapshot.isConstructed).toBe(true);
    expect(snapshot.efficiencyFactor).toBe(1.0);
  });

  it('rejects insufficient resources and prevents duplicate construction', () => {
    const brokeSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 100, energy: 20, stone: 100, rareRelics: [] },
    };
    const failRes = constructBazaarTimcheh(brokeSave);
    expect(failRes.ok).toBe(false);
    expect(failRes.reason).toBe('insufficient_resources');

    const richSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    };
    const buildRes = constructBazaarTimcheh(richSave);
    expect(buildRes.ok).toBe(true);

    const dupRes = constructBazaarTimcheh(buildRes.nextSave);
    expect(dupRes.ok).toBe(false);
    expect(dupRes.reason).toBe('already_built');
  });

  it('isolates saveId-scoped storage and integrates with bundle engine and cleanup', () => {
    const memoryStorage = createMemoryStorage();
    vi.stubGlobal('CustomEvent', MockCustomEvent);
    vi.stubGlobal('window', {
      localStorage: memoryStorage,
      dispatchEvent: vi.fn(),
    });

    expect(IRANSHAHR_ALL_BASE_STORAGE_KEYS).toContain(BAZAAR_TIMCHEH_STORAGE_KEY);

    const saveIdA = 'save_bazaar_alpha';
    const saveIdB = 'save_bazaar_beta';

    expect(getBazaarTimchehStorageKey(saveIdA)).not.toBe(getBazaarTimchehStorageKey(saveIdB));
    expect(getBazaarTimchehStorageKey(saveIdA)).toContain(BAZAAR_TIMCHEH_STORAGE_KEY);

    saveBazaarTimchehOperationalState(
      { bazaarMode: 'silk_caravan_boom', congestionPercent: 34.5 },
      saveIdA,
    );

    const loadedA = loadBazaarTimchehOperationalState(saveIdA);
    const loadedB = loadBazaarTimchehOperationalState(saveIdB);

    expect(loadedA.bazaarMode).toBe('silk_caravan_boom');
    expect(loadedA.congestionPercent).toBe(34.5);
    expect(loadedB.bazaarMode).toBe('guild_balance');
    expect(loadedB.congestionPercent).toBe(0);

    // Bundle round-trip with schemaVersion: 2
    const collected = collectIranShahrGameSaveBundle(saveIdA);
    expect(collected?.save.schemaVersion).toBe(2);
    expect(collected?.bazaarTimcheh?.bazaarMode).toBe('silk_caravan_boom');

    const sanitized = sanitizeIranShahrGameSaveBundle(collected);
    expect(sanitized?.bazaarTimcheh?.congestionPercent).toBe(34.5);

    const hydrated = hydrateIranShahrStorageFromGameSave(saveIdB, collected, { overwrite: true });
    expect(hydrated).toBe(true);
    expect(loadBazaarTimchehOperationalState(saveIdB).bazaarMode).toBe('silk_caravan_boom');

    // Cleanup removes saveIdA without touching saveIdB
    clearIranShahrStorageForSaveId(saveIdA);
    expect(loadBazaarTimchehOperationalState(saveIdA).bazaarMode).toBe('guild_balance');
    expect(loadBazaarTimchehOperationalState(saveIdB).bazaarMode).toBe('silk_caravan_boom');
  });

  it('compares tactical trade-offs across all 3 modes', () => {
    const save = constructBazaarTimcheh({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    const balanced = computeBazaarTimchehSnapshot(save, {
      bazaarMode: 'guild_balance',
      congestionPercent: 0,
    });
    const boom = computeBazaarTimchehSnapshot(save, {
      bazaarMode: 'silk_caravan_boom',
      congestionPercent: 0,
    });
    const reserve = computeBazaarTimchehSnapshot(save, {
      bazaarMode: 'artisan_reserve',
      congestionPercent: 0,
    });

    // Silk caravan boom leads trade income but builds congestion fastest
    expect(boom.tradeGoldBonusRatio).toBeGreaterThan(balanced.tradeGoldBonusRatio);
    expect(balanced.tradeGoldBonusRatio).toBeGreaterThan(reserve.tradeGoldBonusRatio);
    expect(boom.congestionRatePerTick).toBeGreaterThan(balanced.congestionRatePerTick);
    expect(reserve.congestionRatePerTick).toBe(0);

    // Artisan reserve leads cost discount and crisis resilience
    expect(reserve.constructionDiscountRatio).toBeGreaterThan(balanced.constructionDiscountRatio);
    expect(balanced.constructionDiscountRatio).toBeGreaterThan(boom.constructionDiscountRatio);
    expect(reserve.crisisResilienceRatio).toBeGreaterThan(balanced.crisisResilienceRatio);
    expect(applyBazaarTimchehGoldBonus(100, save, { bazaarMode: 'silk_caravan_boom', congestionPercent: 0 })).toBe(142);
    expect(applyBazaarTimchehConstructionCostDiscount(100, save, { bazaarMode: 'artisan_reserve', congestionPercent: 0 })).toBe(76);
    expect(applyBazaarTimchehCrisisLossReduction(100, save, { bazaarMode: 'artisan_reserve', congestionPercent: 0 })).toBe(80);
  });

  it('manages congestion warning, guild reorganization, and anti-soft-lock floor', () => {
    const save = constructBazaarTimcheh({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    let op: BazaarTimchehOperationalState = { bazaarMode: 'silk_caravan_boom', congestionPercent: 60 };
    op = advanceBazaarCongestionTick(op, save); // +5 -> 65%
    let snap = computeBazaarTimchehSnapshot(save, op);
    expect(snap.congestionPercent).toBe(65);
    expect(snap.needsGuildAudit).toBe(true);
    expect(snap.efficiencyFactor).toBeLessThan(1.0);
    expect(snap.efficiencyFactor).toBeGreaterThanOrEqual(BAZAAR_TIMCHEH_MIN_EFFICIENCY_FLOOR);

    // At 100% congestion, efficiency floor never drops below 0.6
    const maxedSnap = computeBazaarTimchehSnapshot(save, {
      bazaarMode: 'silk_caravan_boom',
      congestionPercent: 100,
    });
    expect(maxedSnap.efficiencyFactor).toBe(BAZAAR_TIMCHEH_MIN_EFFICIENCY_FLOOR);

    // Guild audit resets congestion to 0
    op = reorganizeBazaarGuilds(op);
    snap = computeBazaarTimchehSnapshot(save, op);
    expect(snap.congestionPercent).toBe(0);
    expect(snap.needsGuildAudit).toBe(false);
    expect(snap.efficiencyFactor).toBe(1.0);
  });

  it('activates Bam Citadel, Persepolis, and Yazd Windcatchers synergies with cumulative caps', () => {
    const save = constructBazaarTimcheh({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    const baseSnap = computeBazaarTimchehSnapshot(save, {
      bazaarMode: 'silk_caravan_boom',
      congestionPercent: 0,
    });
    expect(baseSnap.hasCaravanSecuritySynergy).toBe(false);
    expect(baseSnap.hasVentilationGlorySynergy).toBe(false);
    expect(baseSnap.congestionRatePerTick).toBe(5);

    // Bam Citadel synergy: extra profit + halved congestion tick rate
    save.unlockedMonuments[ARG_BAM_MONUMENT_ID] = true;
    const bamSnap = computeBazaarTimchehSnapshot(save, {
      bazaarMode: 'silk_caravan_boom',
      congestionPercent: 0,
    });
    expect(bamSnap.hasCaravanSecuritySynergy).toBe(true);
    expect(bamSnap.tradeGoldBonusRatio).toBeGreaterThan(baseSnap.tradeGoldBonusRatio);
    expect(bamSnap.congestionRatePerTick).toBe(2.5);
    const tickedWithBam = advanceBazaarCongestionTick(
      { bazaarMode: 'silk_caravan_boom', congestionPercent: 10 },
      save,
    );
    expect(tickedWithBam.congestionPercent).toBe(12.5);

    // Persepolis & Yazd Windcatchers synergy: extra discount + efficiency within caps
    save.unlockedMonuments[PERSEPOLIS_MONUMENT_ID] = true;
    save.unlockedMonuments[WINDCATCHERS_MONUMENT_ID] = true;
    const fullSnap = computeBazaarTimchehSnapshot(save, {
      bazaarMode: 'artisan_reserve',
      congestionPercent: 0,
    });
    expect(fullSnap.hasPersepolisGlorySynergy).toBe(true);
    expect(fullSnap.hasYazdVentilationSynergy).toBe(true);
    expect(fullSnap.hasVentilationGlorySynergy).toBe(true);
    expect(fullSnap.tradeGoldBonusRatio).toBeLessThanOrEqual(BAZAAR_TIMCHEH_MAX_TRADE_BONUS_RATIO);
    expect(fullSnap.constructionDiscountRatio).toBeLessThanOrEqual(
      BAZAAR_TIMCHEH_MAX_COST_DISCOUNT_RATIO,
    );
  });

  it('handles NaN, Infinity, and negative inputs safely', () => {
    const save = constructBazaarTimcheh({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    expect(applyBazaarTimchehGoldBonus(NaN, save)).toBe(0);
    expect(applyBazaarTimchehGoldBonus(-100, save)).toBe(0);
    expect(applyBazaarTimchehGoldBonus(Number.POSITIVE_INFINITY, save)).toBeGreaterThan(0);
    expect(applyBazaarTimchehConstructionCostDiscount(NaN, save)).toBe(0);
    expect(applyBazaarTimchehConstructionCostDiscount(-50, save)).toBe(0);
    expect(applyBazaarTimchehCrisisLossReduction(NaN, save)).toBe(0);
    expect(applyBazaarTimchehMoraleBonus(NaN, save)).toBeGreaterThanOrEqual(0);
    expect(applyBazaarTimchehMoraleBonus(150, save)).toBeLessThanOrEqual(100);
  });

  it('mutates pre-allocated snapshot in-place with zero allocation', () => {
    const save = constructBazaarTimcheh({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    const reusable: BazaarTimchehSnapshot = {
      isConstructed: false,
      bazaarMode: 'guild_balance',
      congestionPercent: 0,
      needsGuildAudit: false,
      efficiencyFactor: 0,
      hasCaravanSecuritySynergy: false,
      hasPersepolisGlorySynergy: false,
      hasYazdVentilationSynergy: false,
      hasVentilationGlorySynergy: false,
      tradeGoldBonusRatio: 0,
      tradeGoldBonusPercent: 0,
      constructionDiscountRatio: 0,
      constructionDiscountPercent: 0,
      crisisResilienceRatio: 0,
      crisisResiliencePercent: 0,
      moraleBonus: 0,
      congestionRatePerTick: 0,
    };

    const ret = computeBazaarTimchehSnapshotInto(reusable, save, {
      bazaarMode: 'silk_caravan_boom',
      congestionPercent: 20,
    });
    expect(ret).toBe(reusable);
    expect(reusable.isConstructed).toBe(true);
    expect(reusable.bazaarMode).toBe('silk_caravan_boom');
    expect(reusable.congestionPercent).toBe(20);
    expect(reusable.efficiencyFactor).toBe(0.92);
  });
});
