import { describe, it, expect, beforeEach } from 'vitest';
import {
  ICEHOUSE_MONUMENT_ID,
  ICEHOUSE_STORAGE_KEY,
  ICEHOUSE_MIN_EFFICIENCY_FLOOR,
  ICEHOUSE_PLASTER_MAINTENANCE_THRESHOLD,
  ICEHOUSE_MAX_FOOD_SPOILAGE_REDUCTION_CAP,
  ICEHOUSE_STORAGE_PRESETS,
  ICEHOUSE_DEFAULT_OPERATIONAL_STATE,
  isIcehouseStorageMode,
  isIcehouseConstructed,
  loadIcehouseOperationalState,
  saveIcehouseOperationalState,
  repairIcehousePlaster,
  computeIcehouseSnapshotInto,
  computeIcehouseSnapshot,
  applyIcehouseWinterFamineProtection,
  applyIcehouseFoodPreservation,
  applyIcehouseWinterMoraleBonus,
  advanceIcehouseSeasonalTick,
  constructTraditionalIcehouse,
  type IcehouseSnapshot,
  type IcehouseOperationalState,
} from '../iranShahrIcehouseEngine';
import {
  getInitialIranShahrSaveData,
  unlockIranShahrMonumentInSave,
  IRANSHAHR_STATE_CHANGE_EVENT,
  type IranShahrSaveData,
} from '../iranShahrSaveEngine';
import { QANAT_MONUMENT_ID } from '../iranShahrQanatEngine';
import { WINDCATCHERS_MONUMENT_ID } from '../iranShahrWindcatchersEngine';

describe('iranShahrIcehouseEngine', () => {
  let baseSave: IranShahrSaveData;

  beforeEach(() => {
    baseSave = getInitialIranShahrSaveData();
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  describe('Before construction state', () => {
    it('returns zeroed snapshot when Traditional Icehouse is not built', () => {
      const snapshot = computeIcehouseSnapshot(baseSave);
      expect(snapshot.isConstructed).toBe(false);
      expect(snapshot.efficiencyFactor).toBe(0);
      expect(snapshot.winterFamineImmune).toBe(false);
      expect(snapshot.needsPlasterMaintenance).toBe(false);
      expect(snapshot.foodSpoilageReductionRatio).toBe(0);
      expect(snapshot.foodSpoilageReductionPercent).toBe(0);
      expect(snapshot.winterReserveShieldRatio).toBe(0);
      expect(snapshot.winterReserveShieldPercent).toBe(0);
      expect(snapshot.winterMoraleBonus).toBe(0);
      expect(snapshot.hasQanatIceSynergy).toBe(false);
      expect(snapshot.hasDesertClimateTriadSynergy).toBe(false);
    });

    it('does not reduce food spoilage or grant famine immunity if not constructed', () => {
      expect(applyIcehouseFoodPreservation(100, baseSave)).toBe(100);
      expect(applyIcehouseWinterFamineProtection(50, true, baseSave)).toBe(50);
      expect(applyIcehouseWinterMoraleBonus(70, true, baseSave)).toBe(70);
    });
  });

  describe('Atomic construction and cost checks', () => {
    it('constructs Traditional Icehouse atomically and deducts 110 gold, 50 energy, and 140 stone', () => {
      baseSave.gatheredPlunder = {
        gold: 200,
        energy: 100,
        stone: 250,
        rareRelics: [],
      };

      const result = constructTraditionalIcehouse(baseSave);
      expect(result.ok).toBe(true);
      expect(result.reason).toBe('built');
      expect(result.nextSave.unlockedMonuments[ICEHOUSE_MONUMENT_ID]).toBe(true);
      expect(result.nextSave.gatheredPlunder.gold).toBe(90);
      expect(result.nextSave.gatheredPlunder.energy).toBe(50);
      expect(result.nextSave.gatheredPlunder.stone).toBe(110);
      expect(result.nextSave.schemaVersion).toBe(2);
    });

    it('prevents duplicate construction if already unlocked', () => {
      const constructedSave = unlockIranShahrMonumentInSave(baseSave, ICEHOUSE_MONUMENT_ID);
      const result = constructTraditionalIcehouse(constructedSave);
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('already_built');
    });

    it('prevents construction if resources are insufficient', () => {
      baseSave.gatheredPlunder = {
        gold: 50, // needs 110
        energy: 50,
        stone: 140,
        rareRelics: [],
      };
      const result = constructTraditionalIcehouse(baseSave);
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('insufficient_resources');
    });
  });

  describe('3-Mode Tactical Storage Steering', () => {
    let builtSave: IranShahrSaveData;

    beforeEach(() => {
      builtSave = unlockIranShahrMonumentInSave(baseSave, ICEHOUSE_MONUMENT_ID);
    });

    it('computes balanced_preserve preset accurately with 100% winter famine immunity', () => {
      const op: IcehouseOperationalState = {
        storageMode: 'balanced_preserve',
        iceReservePercent: 85,
        plasterWearPercent: 0,
      };
      const snapshot = computeIcehouseSnapshot(builtSave, op);
      expect(snapshot.isConstructed).toBe(true);
      expect(snapshot.winterFamineImmune).toBe(true);
      expect(snapshot.foodSpoilageReductionRatio).toBe(0.25);
      expect(snapshot.foodSpoilageReductionPercent).toBe(25);
      expect(snapshot.winterReserveShieldRatio).toBe(0.12);
      expect(snapshot.winterReserveShieldPercent).toBe(12);
      expect(snapshot.winterMoraleBonus).toBe(3);
      expect(snapshot.plasterWearPerTick).toBe(2);
      expect(snapshot.efficiencyFactor).toBe(1.0);
    });

    it('computes summer_harvest_max preset with highest food preservation and higher wear', () => {
      const op: IcehouseOperationalState = {
        storageMode: 'summer_harvest_max',
        iceReservePercent: 90,
        plasterWearPercent: 0,
      };
      const snapshot = computeIcehouseSnapshot(builtSave, op);
      expect(snapshot.foodSpoilageReductionRatio).toBe(0.40);
      expect(snapshot.foodSpoilageReductionPercent).toBe(40);
      expect(snapshot.winterReserveShieldPercent).toBe(16);
      expect(snapshot.winterMoraleBonus).toBe(6);
      expect(snapshot.plasterWearPerTick).toBe(6);
    });

    it('computes winter_emergency_vault preset with maximum winter reserve shield', () => {
      const op: IcehouseOperationalState = {
        storageMode: 'winter_emergency_vault',
        iceReservePercent: 80,
        plasterWearPercent: 0,
      };
      const snapshot = computeIcehouseSnapshot(builtSave, op);
      expect(snapshot.foodSpoilageReductionPercent).toBe(18);
      expect(snapshot.winterReserveShieldRatio).toBe(0.26);
      expect(snapshot.winterReserveShieldPercent).toBe(26);
      expect(snapshot.winterMoraleBonus).toBe(5);
      expect(snapshot.plasterWearPerTick).toBe(1);
    });
  });

  describe('Plaster Wear, Soft-Lock Prevention & Maintenance', () => {
    let builtSave: IranShahrSaveData;

    beforeEach(() => {
      builtSave = unlockIranShahrMonumentInSave(baseSave, ICEHOUSE_MONUMENT_ID);
    });

    it('clamps efficiency degradation to 0.6 minimum floor at 100% plaster wear', () => {
      const op: IcehouseOperationalState = {
        storageMode: 'balanced_preserve',
        iceReservePercent: 50,
        plasterWearPercent: 100,
      };
      const snapshot = computeIcehouseSnapshot(builtSave, op);
      expect(snapshot.efficiencyFactor).toBe(ICEHOUSE_MIN_EFFICIENCY_FLOOR);
      expect(snapshot.needsPlasterMaintenance).toBe(true);
      // winterFamineImmune stays true even with worn plaster to prevent soft-locks
      expect(snapshot.winterFamineImmune).toBe(true);
      expect(snapshot.foodSpoilageReductionRatio).toBe(0.15); // 0.25 * 0.6
    });

    it('flags needsPlasterMaintenance at 65% plaster wear threshold', () => {
      const opBelow: IcehouseOperationalState = {
        storageMode: 'balanced_preserve',
        iceReservePercent: 85,
        plasterWearPercent: 64,
      };
      expect(computeIcehouseSnapshot(builtSave, opBelow).needsPlasterMaintenance).toBe(false);

      const opAt: IcehouseOperationalState = {
        storageMode: 'balanced_preserve',
        iceReservePercent: 85,
        plasterWearPercent: ICEHOUSE_PLASTER_MAINTENANCE_THRESHOLD,
      };
      expect(computeIcehouseSnapshot(builtSave, opAt).needsPlasterMaintenance).toBe(true);
    });

    it('repairs plaster to 0% wear and restores ice reserves to at least 85%', () => {
      const wornOp: IcehouseOperationalState = {
        storageMode: 'summer_harvest_max',
        iceReservePercent: 40,
        plasterWearPercent: 80,
      };
      const repaired = repairIcehousePlaster(wornOp);
      expect(repaired.plasterWearPercent).toBe(0);
      expect(repaired.iceReservePercent).toBe(85);
      expect(repaired.storageMode).toBe('summer_harvest_max');

      // preserves higher ice reserve if already above 85%
      const highIceOp: IcehouseOperationalState = {
        storageMode: 'balanced_preserve',
        iceReservePercent: 95,
        plasterWearPercent: 70,
      };
      const repairedHigh = repairIcehousePlaster(highIceOp);
      expect(repairedHigh.plasterWearPercent).toBe(0);
      expect(repairedHigh.iceReservePercent).toBe(95);
    });
  });

  describe('Synergies: Qanat + Icehouse & Desert Climate Triad', () => {
    it('activates hasQanatIceSynergy when both Qanat and Icehouse are unlocked', () => {
      let save = unlockIranShahrMonumentInSave(baseSave, QANAT_MONUMENT_ID);
      save = unlockIranShahrMonumentInSave(save, ICEHOUSE_MONUMENT_ID);

      const snapshot = computeIcehouseSnapshot(save);
      expect(snapshot.hasQanatIceSynergy).toBe(true);
      expect(snapshot.hasDesertClimateTriadSynergy).toBe(false);
      // Base 25% + 12% synergy = 37% food spoilage reduction
      expect(snapshot.foodSpoilageReductionPercent).toBe(37);
      // Base 12% + 10% synergy = 22% winter reserve shield
      expect(snapshot.winterReserveShieldPercent).toBe(22);
    });

    it('activates hasDesertClimateTriadSynergy when Qanat + Windcatchers + Icehouse are all unlocked', () => {
      let save = unlockIranShahrMonumentInSave(baseSave, QANAT_MONUMENT_ID);
      save = unlockIranShahrMonumentInSave(save, WINDCATCHERS_MONUMENT_ID);
      save = unlockIranShahrMonumentInSave(save, ICEHOUSE_MONUMENT_ID);

      const snapshot = computeIcehouseSnapshot(save);
      expect(snapshot.hasQanatIceSynergy).toBe(true);
      expect(snapshot.hasDesertClimateTriadSynergy).toBe(true);
      // Wear rate is halved (e.g. 2 -> 1)
      expect(snapshot.plasterWearPerTick).toBe(1);
      // Morale bonus gets +6 extra: 3 + 6 = 9
      expect(snapshot.winterMoraleBonus).toBe(9);
    });

    it('caps maximum food spoilage reduction at 60%', () => {
      let save = unlockIranShahrMonumentInSave(baseSave, QANAT_MONUMENT_ID);
      save = unlockIranShahrMonumentInSave(save, ICEHOUSE_MONUMENT_ID);

      const maxOp: IcehouseOperationalState = {
        storageMode: 'summer_harvest_max',
        iceReservePercent: 100,
        plasterWearPercent: 0,
      };
      const snapshot = computeIcehouseSnapshot(save, maxOp);
      // 40% + 12% = 52% (under 60%)
      expect(snapshot.foodSpoilageReductionRatio).toBe(0.52);
      expect(snapshot.foodSpoilageReductionRatio).toBeLessThanOrEqual(ICEHOUSE_MAX_FOOD_SPOILAGE_REDUCTION_CAP);
    });
  });

  describe('Gameplay Impact Functions', () => {
    let builtSave: IranShahrSaveData;

    beforeEach(() => {
      builtSave = unlockIranShahrMonumentInSave(baseSave, ICEHOUSE_MONUMENT_ID);
    });

    it('applyIcehouseWinterFamineProtection zeroes famine penalty in winter after construction', () => {
      expect(applyIcehouseWinterFamineProtection(30, true, builtSave)).toBe(0);
      expect(applyIcehouseWinterFamineProtection(30, false, builtSave)).toBe(30);
      expect(applyIcehouseWinterFamineProtection(30, true, baseSave)).toBe(30);
    });

    it('applyIcehouseFoodPreservation reduces loss safely and protects against non-finite values', () => {
      const preserved = applyIcehouseFoodPreservation(100, builtSave);
      expect(preserved).toBe(75); // 100 * (1 - 0.25)
      expect(applyIcehouseFoodPreservation(NaN as unknown as number, builtSave)).toBe(0);
      expect(applyIcehouseFoodPreservation(-10, builtSave)).toBe(0);
    });

    it('applyIcehouseWinterMoraleBonus applies winter morale bonus and respects triad in summer', () => {
      const winterMorale = applyIcehouseWinterMoraleBonus(75, true, builtSave);
      expect(winterMorale).toBe(78); // 75 + 3

      // Without triad, summer gets no extra bonus from icehouse
      expect(applyIcehouseWinterMoraleBonus(75, false, builtSave, undefined, true)).toBe(75);

      // With triad, summer gets +6 refreshing morale bonus
      let triadSave = unlockIranShahrMonumentInSave(builtSave, QANAT_MONUMENT_ID);
      triadSave = unlockIranShahrMonumentInSave(triadSave, WINDCATCHERS_MONUMENT_ID);
      const summerTriadMorale = applyIcehouseWinterMoraleBonus(75, false, triadSave, undefined, true);
      expect(summerTriadMorale).toBe(81); // 75 + 6
    });

    it('advanceIcehouseSeasonalTick updates wear and manages winter/summer ice replenishment', () => {
      const op: IcehouseOperationalState = {
        storageMode: 'balanced_preserve',
        iceReservePercent: 70,
        plasterWearPercent: 10,
      };

      // Winter tick: replenishes ice by +10%
      const winterNext = advanceIcehouseSeasonalTick(op, true, builtSave);
      expect(winterNext.plasterWearPercent).toBe(12); // 10 + 2
      expect(winterNext.iceReservePercent).toBe(80); // 70 + 10

      // Summer tick: drains ice slightly (-3% without qanat)
      const summerNext = advanceIcehouseSeasonalTick(op, false, builtSave);
      expect(summerNext.iceReservePercent).toBe(67); // 70 - 3
    });
  });

  describe('Zero-Allocation computeIcehouseSnapshotInto', () => {
    it('mutates target snapshot object in place without allocating new objects', () => {
      const out: IcehouseSnapshot = {
        isConstructed: false,
        storageMode: 'balanced_preserve',
        iceReservePercent: 0,
        plasterWearPercent: 0,
        needsPlasterMaintenance: false,
        efficiencyFactor: 0,
        winterFamineImmune: false,
        foodSpoilageReductionRatio: 0,
        foodSpoilageReductionPercent: 0,
        winterReserveShieldRatio: 0,
        winterReserveShieldPercent: 0,
        winterMoraleBonus: 0,
        plasterWearPerTick: 0,
        hasQanatIceSynergy: false,
        hasDesertClimateTriadSynergy: false,
      };

      const builtSave = unlockIranShahrMonumentInSave(baseSave, ICEHOUSE_MONUMENT_ID);
      const returned = computeIcehouseSnapshotInto(out, builtSave);
      expect(returned).toBe(out);
      expect(out.isConstructed).toBe(true);
      expect(out.winterFamineImmune).toBe(true);
    });
  });

  describe('Storage persistence and events', () => {
    it('saves and loads operational state from localStorage cleanly and dispatches event in browser', () => {
      if (typeof window === 'undefined') {
        const fallback = loadIcehouseOperationalState();
        expect(fallback.storageMode).toBe('balanced_preserve');
        expect(fallback.iceReservePercent).toBe(85);
        expect(fallback.plasterWearPercent).toBe(0);
        return;
      }
      let eventDispatched = false;
      const handler = () => {
        eventDispatched = true;
      };
      window.addEventListener(IRANSHAHR_STATE_CHANGE_EVENT, handler);

      const state: IcehouseOperationalState = {
        storageMode: 'winter_emergency_vault',
        iceReservePercent: 92,
        plasterWearPercent: 15,
      };
      saveIcehouseOperationalState(state);

      expect(eventDispatched).toBe(true);
      const loaded = loadIcehouseOperationalState();
      expect(loaded.storageMode).toBe('winter_emergency_vault');
      expect(loaded.iceReservePercent).toBe(92);
      expect(loaded.plasterWearPercent).toBe(15);

      window.removeEventListener(IRANSHAHR_STATE_CHANGE_EVENT, handler);
    });

    it('falls back safely to default state if storage is empty or corrupt', () => {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(ICEHOUSE_STORAGE_KEY, 'invalid-json');
      }
      const loaded = loadIcehouseOperationalState();
      expect(loaded.storageMode).toBe('balanced_preserve');
      expect(loaded.iceReservePercent).toBe(85);
      expect(loaded.plasterWearPercent).toBe(0);
    });
  });
});
