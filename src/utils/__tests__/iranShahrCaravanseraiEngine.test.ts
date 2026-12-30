/**
 * @file iranShahrCaravanseraiEngine.test.ts
 * @description Comprehensive unit tests for Shah Abbasi Caravanserai (کاروانسرای شاه‌عباسی) engine (Phase 19).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getIranShahrMonumentById } from '../iranplanetRegistry';
import {
  CARAVANSERAI_MONUMENT_ID,
  CARAVANSERAI_STORAGE_KEY,
  CARAVANSERAI_MAX_TRADE_DISCOUNT_RATIO,
  CARAVANSERAI_MIN_EFFICIENCY_FLOOR,
  computeCaravanseraiSnapshot,
  computeCaravanseraiSnapshotInto,
  constructShahAbbasiCaravanserai,
  applyCaravanseraiTradeDiscount,
  applyCaravanseraiRareTravelerBonus,
  applyCaravanseraiTransitGoldBonus,
  applyCaravanseraiRumorWisdomBonus,
  applyCaravanseraiCrisisTradeLossReduction,
  advanceCaravanseraiProvisionsTick,
  restockCaravanseraiProvisions,
  loadCaravanseraiOperationalState,
  saveCaravanseraiOperationalState,
  getCaravanseraiStorageKey,
  type CaravanseraiSnapshot,
  type CaravanseraiOperationalState,
} from '../iranShahrCaravanseraiEngine';
import { getInitialIranShahrSaveData } from '../iranShahrSaveEngine';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  collectIranShahrGameSaveBundle,
  clearIranShahrStorageForSaveId,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
} from '../iranShahrBundleEngine';
import { BAZAAR_TIMCHEH_MONUMENT_ID } from '../iranShahrBazaarTimchehEngine';
import { ARG_BAM_MONUMENT_ID } from '../iranShahrArgBamEngine';
import { ALAMUT_MONUMENT_ID } from '../iranShahrAlamutEngine';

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

describe('Iran-Shahr Shah Abbasi Caravanserai Engine (Phase 19)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('matches exact registry id and baseCost', () => {
    const spec = getIranShahrMonumentById(CARAVANSERAI_MONUMENT_ID);
    expect(spec).toBeDefined();
    expect(spec?.id).toBe('shah_abbasi_caravanserai');
    expect(spec?.baseCost).toEqual({ gold: 180, energy: 60, stone: 300 });
  });

  it('reports unconstructed state accurately with zero mechanical drift', () => {
    const save = getInitialIranShahrSaveData();
    const snapshot = computeCaravanseraiSnapshot(save);
    expect(snapshot.isConstructed).toBe(false);
    expect(snapshot.efficiencyFactor).toBe(0);
    expect(snapshot.tradeDiscountRatio).toBe(0);
    expect(snapshot.rareTravelerBonusRatio).toBe(0);
    expect(snapshot.transitGoldBonusRatio).toBe(0);
    expect(snapshot.rumorWisdomBonusRatio).toBe(0);
    expect(snapshot.needsProvisionsRestock).toBe(false);
    expect(applyCaravanseraiTradeDiscount(100, save)).toBe(100);
    expect(applyCaravanseraiRareTravelerBonus(50, save)).toBe(50);
    expect(applyCaravanseraiTransitGoldBonus(200, save)).toBe(200);
    expect(applyCaravanseraiRumorWisdomBonus(40, save)).toBe(40);
    expect(applyCaravanseraiCrisisTradeLossReduction(80, save)).toBe(80);
  });

  it('performs atomic construction with exact registry cost deduction', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 500, energy: 200, stone: 600, rareRelics: [] },
    };

    const res = constructShahAbbasiCaravanserai(save);
    expect(res.ok).toBe(true);
    expect(res.nextSave.schemaVersion).toBe(2);
    expect(res.nextSave.gatheredPlunder.gold).toBe(500 - 180);
    expect(res.nextSave.gatheredPlunder.energy).toBe(200 - 60);
    expect(res.nextSave.gatheredPlunder.stone).toBe(600 - 300);
    expect(res.nextSave.unlockedMonuments[CARAVANSERAI_MONUMENT_ID]).toBe(true);

    const snapshot = computeCaravanseraiSnapshot(res.nextSave);
    expect(snapshot.isConstructed).toBe(true);
    expect(snapshot.efficiencyFactor).toBe(1.0);
  });

  it('rejects insufficient resources and prevents duplicate construction', () => {
    const brokeSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 100, energy: 20, stone: 100, rareRelics: [] },
    };
    const failRes = constructShahAbbasiCaravanserai(brokeSave);
    expect(failRes.ok).toBe(false);
    expect(failRes.reason).toBe('insufficient_resources');

    const richSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    };
    const buildRes = constructShahAbbasiCaravanserai(richSave);
    expect(buildRes.ok).toBe(true);

    const dupRes = constructShahAbbasiCaravanserai(buildRes.nextSave);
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

    expect(IRANSHAHR_ALL_BASE_STORAGE_KEYS).toContain(CARAVANSERAI_STORAGE_KEY);

    const saveIdA = 'save_caravan_alpha';
    const saveIdB = 'save_caravan_beta';

    expect(getCaravanseraiStorageKey(saveIdA)).not.toBe(getCaravanseraiStorageKey(saveIdB));
    expect(getCaravanseraiStorageKey(saveIdA)).toContain(CARAVANSERAI_STORAGE_KEY);

    saveCaravanseraiOperationalState(
      { caravanseraiMode: 'merchant_caravan_hub', provisionsDepletionPercent: 42.5 },
      saveIdA,
    );

    const loadedA = loadCaravanseraiOperationalState(saveIdA);
    const loadedB = loadCaravanseraiOperationalState(saveIdB);

    expect(loadedA.caravanseraiMode).toBe('merchant_caravan_hub');
    expect(loadedA.provisionsDepletionPercent).toBe(42.5);
    expect(loadedB.caravanseraiMode).toBe('silk_road_inn');
    expect(loadedB.provisionsDepletionPercent).toBe(0);

    // Bundle round-trip preserving schemaVersion: 2
    const collected = collectIranShahrGameSaveBundle(saveIdA);
    expect(collected?.save.schemaVersion).toBe(2);
    expect(collected?.caravanserai?.caravanseraiMode).toBe('merchant_caravan_hub');

    const sanitized = sanitizeIranShahrGameSaveBundle(collected);
    expect(sanitized?.caravanserai?.provisionsDepletionPercent).toBe(42.5);

    const hydrated = hydrateIranShahrStorageFromGameSave(saveIdB, collected, { overwrite: true });
    expect(hydrated).toBe(true);
    expect(loadCaravanseraiOperationalState(saveIdB).caravanseraiMode).toBe(
      'merchant_caravan_hub',
    );

    // Cleanup removes saveIdA without touching saveIdB
    clearIranShahrStorageForSaveId(saveIdA);
    expect(loadCaravanseraiOperationalState(saveIdA).caravanseraiMode).toBe('silk_road_inn');
    expect(loadCaravanseraiOperationalState(saveIdB).caravanseraiMode).toBe(
      'merchant_caravan_hub',
    );
  });

  it('compares tactical trade-offs across all 3 modes', () => {
    const save = constructShahAbbasiCaravanserai({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    const inn = computeCaravanseraiSnapshot(save, {
      caravanseraiMode: 'silk_road_inn',
      provisionsDepletionPercent: 0,
    });
    const hub = computeCaravanseraiSnapshot(save, {
      caravanseraiMode: 'merchant_caravan_hub',
      provisionsDepletionPercent: 0,
    });
    const court = computeCaravanseraiSnapshot(save, {
      caravanseraiMode: 'travelers_rumor_court',
      provisionsDepletionPercent: 0,
    });

    // Trade discount & transit gold highest in merchant hub, depletion fastest
    expect(hub.tradeDiscountRatio).toBeGreaterThan(inn.tradeDiscountRatio);
    expect(inn.tradeDiscountRatio).toBeGreaterThan(court.tradeDiscountRatio);
    expect(hub.transitGoldBonusRatio).toBeGreaterThan(inn.transitGoldBonusRatio);
    expect(hub.provisionsDepletionRatePerTick).toBeGreaterThan(inn.provisionsDepletionRatePerTick);
    expect(court.provisionsDepletionRatePerTick).toBe(0);

    // Rare travelers & rumor wisdom highest in travelers rumor court
    expect(court.rareTravelerBonusRatio).toBeGreaterThan(inn.rareTravelerBonusRatio);
    expect(inn.rareTravelerBonusRatio).toBeGreaterThan(hub.rareTravelerBonusRatio);
    expect(court.rumorWisdomBonusRatio).toBe(0.14);

    // Exact bonus & discount applications
    expect(
      applyCaravanseraiTradeDiscount(100, save, {
        caravanseraiMode: 'silk_road_inn',
        provisionsDepletionPercent: 0,
      }),
    ).toBe(82);
    expect(
      applyCaravanseraiTradeDiscount(100, save, {
        caravanseraiMode: 'merchant_caravan_hub',
        provisionsDepletionPercent: 0,
      }),
    ).toBe(72);
    expect(
      applyCaravanseraiRareTravelerBonus(100, save, {
        caravanseraiMode: 'travelers_rumor_court',
        provisionsDepletionPercent: 0,
      }),
    ).toBe(134);
    expect(
      applyCaravanseraiTransitGoldBonus(100, save, {
        caravanseraiMode: 'merchant_caravan_hub',
        provisionsDepletionPercent: 0,
      }),
    ).toBe(126);
    expect(
      applyCaravanseraiRumorWisdomBonus(100, save, {
        caravanseraiMode: 'travelers_rumor_court',
        provisionsDepletionPercent: 0,
      }),
    ).toBe(114);
  });

  it('manages provisions depletion warning, restock, and anti-soft-lock efficiency floor', () => {
    const save = constructShahAbbasiCaravanserai({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    let op: CaravanseraiOperationalState = {
      caravanseraiMode: 'merchant_caravan_hub',
      provisionsDepletionPercent: 60,
    };
    op = advanceCaravanseraiProvisionsTick(op, save); // +5 -> 65%
    let snap = computeCaravanseraiSnapshot(save, op);
    expect(snap.provisionsDepletionPercent).toBe(65);
    expect(snap.needsProvisionsRestock).toBe(true);
    expect(snap.efficiencyFactor).toBeLessThan(1.0);
    expect(snap.efficiencyFactor).toBeGreaterThanOrEqual(CARAVANSERAI_MIN_EFFICIENCY_FLOOR);

    // At 100% depletion, efficiency floor never drops below 0.6
    const depletedSnap = computeCaravanseraiSnapshot(save, {
      caravanseraiMode: 'merchant_caravan_hub',
      provisionsDepletionPercent: 100,
    });
    expect(depletedSnap.efficiencyFactor).toBe(CARAVANSERAI_MIN_EFFICIENCY_FLOOR);

    // Restock resets depletion to 0 and restores full efficiency
    op = restockCaravanseraiProvisions(op);
    snap = computeCaravanseraiSnapshot(save, op);
    expect(snap.provisionsDepletionPercent).toBe(0);
    expect(snap.needsProvisionsRestock).toBe(false);
    expect(snap.efficiencyFactor).toBe(1.0);
  });

  it('activates Grand Bazaar, Bam Citadel, and Alamut Castle synergies with 45% discount cap', () => {
    const save = constructShahAbbasiCaravanserai({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    const baseSnap = computeCaravanseraiSnapshot(save, {
      caravanseraiMode: 'merchant_caravan_hub',
      provisionsDepletionPercent: 0,
    });
    expect(baseSnap.hasSilkRoadNetworkSynergy).toBe(false);
    expect(baseSnap.hasSafeDesertRouteSynergy).toBe(false);
    expect(baseSnap.hasRumorIntelSynergy).toBe(false);
    expect(baseSnap.provisionsDepletionRatePerTick).toBe(5);

    // Grand Bazaar synergy: +10% discount, +14% transit gold, halved depletion rate
    save.unlockedMonuments[BAZAAR_TIMCHEH_MONUMENT_ID] = true;
    const bazaarSynSnap = computeCaravanseraiSnapshot(save, {
      caravanseraiMode: 'merchant_caravan_hub',
      provisionsDepletionPercent: 0,
    });
    expect(bazaarSynSnap.hasSilkRoadNetworkSynergy).toBe(true);
    expect(bazaarSynSnap.tradeDiscountRatio).toBeCloseTo(0.38, 3);
    expect(bazaarSynSnap.tradeDiscountRatio).toBeLessThanOrEqual(
      CARAVANSERAI_MAX_TRADE_DISCOUNT_RATIO,
    );
    expect(bazaarSynSnap.transitGoldBonusRatio).toBeCloseTo(0.4, 3);
    expect(bazaarSynSnap.provisionsDepletionRatePerTick).toBe(2.5);
    expect(
      advanceCaravanseraiProvisionsTick(
        { caravanseraiMode: 'merchant_caravan_hub', provisionsDepletionPercent: 10 },
        save,
      ).provisionsDepletionPercent,
    ).toBe(12.5);

    // Bam Citadel synergy: +15% transit stability & crisis trade loss reduction
    save.unlockedMonuments[ARG_BAM_MONUMENT_ID] = true;
    const bamSynSnap = computeCaravanseraiSnapshot(save, {
      caravanseraiMode: 'merchant_caravan_hub',
      provisionsDepletionPercent: 0,
    });
    expect(bamSynSnap.hasSafeDesertRouteSynergy).toBe(true);
    expect(bamSynSnap.transitGoldBonusRatio).toBeCloseTo(0.55, 3);
    expect(
      applyCaravanseraiCrisisTradeLossReduction(100, save, {
        caravanseraiMode: 'merchant_caravan_hub',
        provisionsDepletionPercent: 0,
      }),
    ).toBe(85);

    // Alamut Castle synergy: +18% rare traveler & dungeon rumor bonus
    save.unlockedMonuments[ALAMUT_MONUMENT_ID] = true;
    const fullSynSnap = computeCaravanseraiSnapshot(save, {
      caravanseraiMode: 'travelers_rumor_court',
      provisionsDepletionPercent: 0,
    });
    expect(fullSynSnap.hasRumorIntelSynergy).toBe(true);
    expect(fullSynSnap.rareTravelerBonusRatio).toBeCloseTo(0.52, 3);
    expect(fullSynSnap.tradeDiscountRatio).toBeLessThanOrEqual(
      CARAVANSERAI_MAX_TRADE_DISCOUNT_RATIO,
    );
  });

  it('handles NaN, Infinity, negative values, and enforces minimum price floor safely', () => {
    const save = constructShahAbbasiCaravanserai({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    expect(applyCaravanseraiTradeDiscount(NaN, save)).toBe(0);
    expect(applyCaravanseraiTradeDiscount(-50, save)).toBe(0);
    expect(applyCaravanseraiTradeDiscount(1, save)).toBe(1); // minimum price floor
    expect(applyCaravanseraiTradeDiscount(Number.POSITIVE_INFINITY, save)).toBeGreaterThan(0);
    expect(applyCaravanseraiRareTravelerBonus(NaN, save)).toBe(0);
    expect(applyCaravanseraiRareTravelerBonus(-10, save)).toBe(0);
    expect(applyCaravanseraiTransitGoldBonus(NaN, save)).toBe(0);
    expect(applyCaravanseraiRumorWisdomBonus(NaN, save)).toBe(0);
    expect(applyCaravanseraiCrisisTradeLossReduction(NaN, save)).toBe(0);
  });

  it('mutates pre-allocated snapshot in-place with zero allocation', () => {
    const save = constructShahAbbasiCaravanserai({
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 1000, stone: 1000, rareRelics: [] },
    }).nextSave;

    const reusable: CaravanseraiSnapshot = {
      isConstructed: false,
      caravanseraiMode: 'silk_road_inn',
      provisionsDepletionPercent: 0,
      needsProvisionsRestock: false,
      efficiencyFactor: 0,
      hasSilkRoadNetworkSynergy: false,
      hasSafeDesertRouteSynergy: false,
      hasRumorIntelSynergy: false,
      tradeDiscountRatio: 0,
      tradeDiscountPercent: 0,
      rareTravelerBonusRatio: 0,
      rareTravelerBonusPercent: 0,
      transitGoldBonusRatio: 0,
      transitGoldBonusPercent: 0,
      rumorWisdomBonusRatio: 0,
      rumorWisdomBonusPercent: 0,
      crisisTradeProtectionRatio: 0,
      crisisTradeProtectionPercent: 0,
      provisionsDepletionRatePerTick: 0,
    };

    const ret = computeCaravanseraiSnapshotInto(reusable, save, {
      caravanseraiMode: 'merchant_caravan_hub',
      provisionsDepletionPercent: 20,
    });
    expect(ret).toBe(reusable);
    expect(reusable.isConstructed).toBe(true);
    expect(reusable.caravanseraiMode).toBe('merchant_caravan_hub');
    expect(reusable.provisionsDepletionPercent).toBe(20);
    expect(reusable.efficiencyFactor).toBe(0.92);
  });
});
