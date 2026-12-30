/**
 * @file iranShahrKhajuBridgeEngine.test.ts
 * @description Comprehensive unit tests for Khaju Bridge / Si-o-se-pol (پل خواجو / سی‌وسه‌پل) engine (Phase 20 — Wave 3 Finale).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getIranShahrMonumentById } from '../iranplanetRegistry';
import {
  KHAJU_BRIDGE_MONUMENT_ID,
  KHAJU_BRIDGE_STORAGE_KEY,
  KHAJU_BRIDGE_MIN_EFFICIENCY_FLOOR,
  KHAJU_BRIDGE_MAX_FLOOD_MITIGATION_RATIO,
  KHAJU_BRIDGE_DREDGE_THRESHOLD_PERCENT,
  computeKhajuBridgeSnapshot,
  computeKhajuBridgeSnapshotInto,
  constructKhajuBridge,
  applyKhajuBridgeFloodDamageReduction,
  applyKhajuBridgeCrisisMitigationBoost,
  applyKhajuBridgeMobilityBonus,
  applyKhajuBridgeHappinessBonus,
  applyKhajuBridgeWelfareCrisisStability,
  applyKhajuBridgePromenadeGoldBonus,
  advanceKhajuBridgeSiltTick,
  dredgeKhajuSluices,
  loadKhajuBridgeOperationalState,
  saveKhajuBridgeOperationalState,
  getKhajuBridgeStorageKey,
  sanitizeKhajuBridgeOperationalState,
  type KhajuBridgeSnapshot,
  type KhajuBridgeOperationalState,
} from '../iranShahrKhajuBridgeEngine';
import { getInitialIranShahrSaveData } from '../iranShahrSaveEngine';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  collectIranShahrGameSaveBundle,
  clearIranShahrStorageForSaveId,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
} from '../iranShahrBundleEngine';
import { SHUSHTAR_MONUMENT_ID } from '../iranShahrShushtarEngine';
import { PASARGADAE_MONUMENT_ID } from '../iranShahrPasargadaeEngine';
import { BAZAAR_TIMCHEH_MONUMENT_ID } from '../iranShahrBazaarTimchehEngine';
import { CARAVANSERAI_MONUMENT_ID } from '../iranShahrCaravanseraiEngine';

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

describe('Iran-Shahr Khaju Bridge / Si-o-se-pol Engine (Phase 20)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('matches exact registry id and baseCost', () => {
    const spec = getIranShahrMonumentById(KHAJU_BRIDGE_MONUMENT_ID);
    expect(spec).toBeDefined();
    expect(spec?.id).toBe('khaju_bridge');
    expect(spec?.baseCost).toEqual({ gold: 240, energy: 90, stone: 400 });
  });

  it('reports unconstructed state accurately with zero mechanical drift', () => {
    const save = getInitialIranShahrSaveData();
    const snapshot = computeKhajuBridgeSnapshot(save);
    expect(snapshot.isConstructed).toBe(false);
    expect(snapshot.efficiencyFactor).toBe(0);
    expect(snapshot.floodMitigationRatio).toBe(0);
    expect(snapshot.crisisMitigationBoostRatio).toBe(0);
    expect(snapshot.districtMobilityBonusRatio).toBe(0);
    expect(snapshot.happinessBonusPoints).toBe(0);
    expect(snapshot.welfareStabilityBonusRatio).toBe(0);
    expect(snapshot.promenadeGoldBonusRatio).toBe(0);
    expect(snapshot.needsSluiceDredging).toBe(false);
    expect(applyKhajuBridgeFloodDamageReduction(100, save)).toBe(100);
    expect(applyKhajuBridgeCrisisMitigationBoost(25, save)).toBe(25);
    expect(applyKhajuBridgeMobilityBonus(100, save)).toBe(100);
    expect(applyKhajuBridgeHappinessBonus(70, save)).toBe(70);
    expect(applyKhajuBridgeWelfareCrisisStability(20, save)).toBe(20);
    expect(applyKhajuBridgePromenadeGoldBonus(200, save)).toBe(200);
  });

  it('performs atomic construction with exact registry cost deduction', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 500, energy: 250, stone: 700, rareRelics: [] },
    };

    const res = constructKhajuBridge(save);
    expect(res.ok).toBe(true);
    expect(res.nextSave.schemaVersion).toBe(2);
    expect(res.nextSave.gatheredPlunder.gold).toBe(500 - 240);
    expect(res.nextSave.gatheredPlunder.energy).toBe(250 - 90);
    expect(res.nextSave.gatheredPlunder.stone).toBe(700 - 400);
    expect(res.nextSave.unlockedMonuments[KHAJU_BRIDGE_MONUMENT_ID]).toBe(true);

    const snapshot = computeKhajuBridgeSnapshot(res.nextSave);
    expect(snapshot.isConstructed).toBe(true);
    expect(snapshot.efficiencyFactor).toBe(1.0);
  });

  it('rejects insufficient resources and prevents duplicate construction', () => {
    const brokeSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 100, energy: 40, stone: 150, rareRelics: [] },
    };
    const failRes = constructKhajuBridge(brokeSave);
    expect(failRes.ok).toBe(false);
    expect(failRes.nextSave.unlockedMonuments[KHAJU_BRIDGE_MONUMENT_ID]).toBeFalsy();

    const richSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1000, energy: 500, stone: 1000, rareRelics: [] },
    };
    const first = constructKhajuBridge(richSave);
    expect(first.ok).toBe(true);
    const second = constructKhajuBridge(first.nextSave);
    expect(second.ok).toBe(false);
    expect(second.nextSave.gatheredPlunder.gold).toBe(first.nextSave.gatheredPlunder.gold);
  });

  it('computes accurate 3-mode tradeoffs for sluice_balance, floodgate_barrier, and lantern_promenade', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: { [KHAJU_BRIDGE_MONUMENT_ID]: true },
    };

    const balanceSnap = computeKhajuBridgeSnapshot(save, {
      bridgeMode: 'sluice_balance',
      sluiceSiltPercent: 0,
    });
    expect(balanceSnap.floodMitigationRatio).toBeCloseTo(0.24, 5);
    expect(balanceSnap.districtMobilityBonusRatio).toBeCloseTo(0.18, 5);
    expect(balanceSnap.happinessBonusPoints).toBe(8);
    expect(balanceSnap.promenadeGoldBonusRatio).toBe(0);
    expect(balanceSnap.siltAccumulationRatePerTick).toBe(2);

    const barrierSnap = computeKhajuBridgeSnapshot(save, {
      bridgeMode: 'floodgate_barrier',
      sluiceSiltPercent: 0,
    });
    expect(barrierSnap.floodMitigationRatio).toBeCloseTo(0.4, 5);
    expect(barrierSnap.crisisMitigationBoostRatio).toBeCloseTo(0.22, 5);
    expect(barrierSnap.districtMobilityBonusRatio).toBeCloseTo(0.1, 5);
    expect(barrierSnap.happinessBonusPoints).toBe(4);
    expect(barrierSnap.siltAccumulationRatePerTick).toBe(5);
    expect(
      applyKhajuBridgeFloodDamageReduction(100, save, {
        bridgeMode: 'floodgate_barrier',
        sluiceSiltPercent: 0,
      }),
    ).toBeCloseTo(60, 5);
    expect(
      applyKhajuBridgeCrisisMitigationBoost(100, save, {
        bridgeMode: 'floodgate_barrier',
        sluiceSiltPercent: 0,
      }),
    ).toBeCloseTo(122, 5);

    const promenadeSnap = computeKhajuBridgeSnapshot(save, {
      bridgeMode: 'lantern_promenade',
      sluiceSiltPercent: 0,
    });
    expect(promenadeSnap.floodMitigationRatio).toBeCloseTo(0.12, 5);
    expect(promenadeSnap.districtMobilityBonusRatio).toBeCloseTo(0.14, 5);
    expect(promenadeSnap.happinessBonusPoints).toBe(14);
    expect(promenadeSnap.promenadeGoldBonusRatio).toBeCloseTo(0.12, 5);
    expect(promenadeSnap.siltAccumulationRatePerTick).toBe(0);
    expect(
      applyKhajuBridgePromenadeGoldBonus(100, save, {
        bridgeMode: 'lantern_promenade',
        sluiceSiltPercent: 0,
      }),
    ).toBeCloseTo(112, 5);
  });

  it('activates all 3 monument synergies accurately with caps', () => {
    // 1. River Mastery Synergy (shushtar_watermills + khaju_bridge): +12% flood mitigation (capped at 60%) & halved silt rate
    const riverSave = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: {
        [SHUSHTAR_MONUMENT_ID]: true,
        [KHAJU_BRIDGE_MONUMENT_ID]: true,
      },
    };
    const riverBalanceSnap = computeKhajuBridgeSnapshot(riverSave, {
      bridgeMode: 'sluice_balance',
      sluiceSiltPercent: 0,
    });
    expect(riverBalanceSnap.hasRiverMasterySynergy).toBe(true);
    expect(riverBalanceSnap.floodMitigationRatio).toBeCloseTo(0.36, 5);
    expect(riverBalanceSnap.siltAccumulationRatePerTick).toBe(1);

    // Floodgate barrier + Shushtar: 0.40 + 0.12 = 0.52 (below 0.60 cap, and always <= 0.60)
    const riverBarrierSnap = computeKhajuBridgeSnapshot(riverSave, {
      bridgeMode: 'floodgate_barrier',
      sluiceSiltPercent: 0,
    });
    expect(riverBarrierSnap.floodMitigationRatio).toBeCloseTo(0.52, 5);
    expect(riverBarrierSnap.floodMitigationRatio).toBeLessThanOrEqual(
      KHAJU_BRIDGE_MAX_FLOOD_MITIGATION_RATIO,
    );
    expect(riverBarrierSnap.siltAccumulationRatePerTick).toBe(2.5);

    // 2. Riverside Garden Synergy (pasargadae_garden + khaju_bridge): +6 happiness (capped at 100) & +10% crisis welfare stability
    const gardenSave = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: {
        [PASARGADAE_MONUMENT_ID]: true,
        [KHAJU_BRIDGE_MONUMENT_ID]: true,
      },
    };
    const gardenSnap = computeKhajuBridgeSnapshot(gardenSave, {
      bridgeMode: 'lantern_promenade',
      sluiceSiltPercent: 0,
    });
    expect(gardenSnap.hasRiversideGardenSynergy).toBe(true);
    expect(gardenSnap.happinessBonusPoints).toBe(20); // 14 + 6
    expect(gardenSnap.welfareStabilityBonusRatio).toBeCloseTo(0.1, 5);
    expect(
      applyKhajuBridgeHappinessBonus(75, gardenSave, {
        bridgeMode: 'lantern_promenade',
        sluiceSiltPercent: 0,
      }),
    ).toBe(95);
    expect(
      applyKhajuBridgeHappinessBonus(90, gardenSave, {
        bridgeMode: 'lantern_promenade',
        sluiceSiltPercent: 0,
      }),
    ).toBe(100);
    expect(applyKhajuBridgeWelfareCrisisStability(50, gardenSave)).toBeCloseTo(45, 5);

    // 3. Safavid Capital Synergy requires ALL 3: grand_bazaar + shah_abbasi_caravanserai + khaju_bridge
    const partialSafavidSave = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: {
        [BAZAAR_TIMCHEH_MONUMENT_ID]: true,
        [KHAJU_BRIDGE_MONUMENT_ID]: true,
      },
    };
    expect(computeKhajuBridgeSnapshot(partialSafavidSave).hasSafavidCapitalSynergy).toBe(false);

    const fullSafavidSave = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: {
        [BAZAAR_TIMCHEH_MONUMENT_ID]: true,
        [CARAVANSERAI_MONUMENT_ID]: true,
        [KHAJU_BRIDGE_MONUMENT_ID]: true,
      },
    };
    const safavidSnap = computeKhajuBridgeSnapshot(fullSafavidSave, {
      bridgeMode: 'lantern_promenade',
      sluiceSiltPercent: 0,
    });
    expect(safavidSnap.hasSafavidCapitalSynergy).toBe(true);
    expect(safavidSnap.promenadeGoldBonusRatio).toBeCloseTo(0.26, 5); // 0.12 + 0.14
    expect(safavidSnap.districtMobilityBonusRatio).toBeCloseTo(0.24, 5); // 0.14 + 0.10
    expect(
      applyKhajuBridgeMobilityBonus(100, fullSafavidSave, {
        bridgeMode: 'lantern_promenade',
        sluiceSiltPercent: 0,
      }),
    ).toBeCloseTo(124, 5);
  });

  it('handles sluice silt accumulation, dredging, and prevents soft-lock with >= 0.60 floor', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: { [KHAJU_BRIDGE_MONUMENT_ID]: true },
    };

    let op: KhajuBridgeOperationalState = {
      bridgeMode: 'floodgate_barrier',
      sluiceSiltPercent: 0,
    };

    for (let i = 0; i < 13; i++) {
      op = advanceKhajuBridgeSiltTick(op, save);
    }
    expect(op.sluiceSiltPercent).toBe(KHAJU_BRIDGE_DREDGE_THRESHOLD_PERCENT);
    const wornSnap = computeKhajuBridgeSnapshot(save, op);
    expect(wornSnap.needsSluiceDredging).toBe(true);

    // Push silt to 100% and verify efficiency floor >= 0.60 (no soft-lock)
    const maxSiltSnap = computeKhajuBridgeSnapshot(save, {
      bridgeMode: 'sluice_balance',
      sluiceSiltPercent: 100,
    });
    expect(maxSiltSnap.efficiencyFactor).toBe(KHAJU_BRIDGE_MIN_EFFICIENCY_FLOOR);
    expect(maxSiltSnap.floodMitigationRatio).toBeCloseTo(0.24 * 0.6, 5);

    // Dredge resets silt back to 0 and restores 100% efficiency
    const dredgedOp = dredgeKhajuSluices({
      bridgeMode: 'floodgate_barrier',
      sluiceSiltPercent: 95,
    });
    expect(dredgedOp.sluiceSiltPercent).toBe(0);
    expect(computeKhajuBridgeSnapshot(save, dredgedOp).efficiencyFactor).toBe(1.0);

    // Lantern promenade accumulates 0 silt per tick
    const promenadeOp = advanceKhajuBridgeSiltTick(
      { bridgeMode: 'lantern_promenade', sluiceSiltPercent: 20 },
      save,
    );
    expect(promenadeOp.sluiceSiltPercent).toBe(20);
  });

  it('persists operational state per saveId and integrates with IranShahrBundleEngine & clearSaveLocalCaches compatibility', () => {
    const storage = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage: storage,
      dispatchEvent: vi.fn(),
    });
    vi.stubGlobal('CustomEvent', MockCustomEvent);

    expect(IRANSHAHR_ALL_BASE_STORAGE_KEYS).toContain(KHAJU_BRIDGE_STORAGE_KEY);
    expect(getKhajuBridgeStorageKey('save_alpha')).toBe(`${KHAJU_BRIDGE_STORAGE_KEY}_save_alpha`);
    expect(getKhajuBridgeStorageKey('save_beta')).toBe(`${KHAJU_BRIDGE_STORAGE_KEY}_save_beta`);

    const opA: KhajuBridgeOperationalState = {
      bridgeMode: 'floodgate_barrier',
      sluiceSiltPercent: 35,
    };
    const opB: KhajuBridgeOperationalState = {
      bridgeMode: 'lantern_promenade',
      sluiceSiltPercent: 10,
    };

    saveKhajuBridgeOperationalState(opA, 'save_alpha');
    saveKhajuBridgeOperationalState(opB, 'save_beta');

    expect(loadKhajuBridgeOperationalState('save_alpha')).toEqual(opA);
    expect(loadKhajuBridgeOperationalState('save_beta')).toEqual(opB);

    const bundle = collectIranShahrGameSaveBundle('save_alpha');
    expect(bundle).toBeDefined();
    expect(bundle?.khajuBridge).toEqual(opA);
    expect(bundle?.save.schemaVersion).toBe(2);

    const sanitizedBundle = sanitizeIranShahrGameSaveBundle({
      save: { schemaVersion: 2 },
      khajuBridge: {
        bridgeMode: 'invalid_mode',
        sluiceSiltPercent: 240,
      },
    });
    expect(sanitizedBundle?.khajuBridge).toEqual({
      bridgeMode: 'sluice_balance',
      sluiceSiltPercent: 100,
    });

    hydrateIranShahrStorageFromGameSave('save_gamma', bundle, { overwrite: true });
    expect(loadKhajuBridgeOperationalState('save_gamma')).toEqual(opA);

    clearIranShahrStorageForSaveId('save_alpha');
    expect(storage.getItem(getKhajuBridgeStorageKey('save_alpha'))).toBeNull();
    expect(loadKhajuBridgeOperationalState('save_beta')).toEqual(opB);
  });

  it('guards all functions against NaN, Infinity, negative numbers, and invalid inputs', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: { [KHAJU_BRIDGE_MONUMENT_ID]: true },
    };

    const dirtyOp = sanitizeKhajuBridgeOperationalState({
      bridgeMode: 'unknown',
      sluiceSiltPercent: Number.NaN,
    });
    expect(dirtyOp).toEqual({
      bridgeMode: 'sluice_balance',
      sluiceSiltPercent: 0,
    });

    expect(applyKhajuBridgeFloodDamageReduction(Number.NaN, save)).toBe(0);
    expect(applyKhajuBridgeFloodDamageReduction(-50, save)).toBe(0);
    expect(applyKhajuBridgeFloodDamageReduction(Number.POSITIVE_INFINITY, save)).toBe(0);
    expect(applyKhajuBridgeCrisisMitigationBoost(Number.NaN, save)).toBe(0);
    expect(applyKhajuBridgeMobilityBonus(-15, save)).toBe(0);
    expect(applyKhajuBridgeHappinessBonus(Number.NaN, save)).toBe(8);
    expect(applyKhajuBridgeHappinessBonus(Number.POSITIVE_INFINITY, save)).toBe(8);
    expect(applyKhajuBridgeHappinessBonus(120, save)).toBe(100);
    expect(applyKhajuBridgeWelfareCrisisStability(-10, save)).toBe(0);
    expect(applyKhajuBridgePromenadeGoldBonus(Number.POSITIVE_INFINITY, save)).toBe(0);
  });

  it('supports Zero-Allocation snapshot updates via computeKhajuBridgeSnapshotInto', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      unlockedMonuments: {
        [SHUSHTAR_MONUMENT_ID]: true,
        [PASARGADAE_MONUMENT_ID]: true,
        [BAZAAR_TIMCHEH_MONUMENT_ID]: true,
        [CARAVANSERAI_MONUMENT_ID]: true,
        [KHAJU_BRIDGE_MONUMENT_ID]: true,
      },
    };
    const out: KhajuBridgeSnapshot = computeKhajuBridgeSnapshot(null);
    const ret = computeKhajuBridgeSnapshotInto(out, save, {
      bridgeMode: 'lantern_promenade',
      sluiceSiltPercent: 25,
    });
    expect(ret).toBe(out);
    expect(out.isConstructed).toBe(true);
    expect(out.hasRiverMasterySynergy).toBe(true);
    expect(out.hasRiversideGardenSynergy).toBe(true);
    expect(out.hasSafavidCapitalSynergy).toBe(true);
  });
});
