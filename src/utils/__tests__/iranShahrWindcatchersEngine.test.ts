import { describe, it, expect, beforeEach } from 'vitest';
import {
  WINDCATCHERS_MONUMENT_ID,
  WINDCATCHERS_STORAGE_KEY,
  WINDCATCHERS_MIN_EFFICIENCY_FLOOR,
  WINDCATCHERS_DUST_CLEANING_THRESHOLD,
  WINDCATCHER_AIRFLOW_PRESETS,
  WINDCATCHERS_DEFAULT_OPERATIONAL_STATE,
  isWindcatcherAirflowMode,
  isWindcatchersConstructed,
  loadWindcatchersOperationalState,
  saveWindcatchersOperationalState,
  cleanWindcatcherVents,
  computeWindcatchersSnapshotInto,
  computeWindcatchersSnapshot,
  applyWindcatcherWaterReduction,
  applyWindcatcherEnergySavings,
  applyWindcatcherSummerHeatProtection,
  applyWindcatcherSummerMoraleBonus,
  advanceWindcatcherDustTick,
  constructYazdWindcatchers,
  type WindcatchersSnapshot,
  type WindcatchersOperationalState,
} from '../iranShahrWindcatchersEngine';
import {
  getInitialIranShahrSaveData,
  serializeIranShahrSave,
  deserializeIranShahrSave,
  unlockIranShahrMonumentInSave,
  IRANSHAHR_STATE_CHANGE_EVENT,
  type IranShahrSaveData,
} from '../iranShahrSaveEngine';
import { QANAT_MONUMENT_ID } from '../iranShahrQanatEngine';

describe('iranShahrWindcatchersEngine', () => {
  let baseSave: IranShahrSaveData;

  beforeEach(() => {
    baseSave = getInitialIranShahrSaveData();
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  describe('Before construction state', () => {
    it('returns zeroed snapshot when Yazd Windcatchers is not built', () => {
      const snapshot = computeWindcatchersSnapshot(baseSave);
      expect(snapshot.isConstructed).toBe(false);
      expect(snapshot.efficiencyFactor).toBe(0);
      expect(snapshot.summerHeatwaveImmune).toBe(false);
      expect(snapshot.needsVentCleaning).toBe(false);
      expect(snapshot.waterReductionRatio).toBe(0);
      expect(snapshot.waterReductionPercent).toBe(0);
      expect(snapshot.energySavingsRatio).toBe(0);
      expect(snapshot.energySavingsPercent).toBe(0);
      expect(snapshot.summerMoraleBonus).toBe(0);
      expect(snapshot.hasEvaporativeCoolingSynergy).toBe(false);
    });

    it('does not reduce water or energy consumption if not constructed', () => {
      expect(applyWindcatcherWaterReduction(100, baseSave)).toBe(100);
      expect(applyWindcatcherEnergySavings(50, baseSave)).toBe(50);
    });

    it('does not grant heat protection or morale bonus if not constructed', () => {
      expect(applyWindcatcherSummerHeatProtection(25, true, baseSave)).toBe(25);
      expect(applyWindcatcherSummerMoraleBonus(70, true, baseSave)).toBe(70);
    });
  });

  describe('Atomic construction and cost checks', () => {
    it('constructs Yazd Windcatchers atomically and deducts 100 gold, 40 energy, and 120 stone', () => {
      baseSave.gatheredPlunder = {
        gold: 250,
        energy: 100,
        stone: 300,
        rareRelics: [],
      };

      const result = constructYazdWindcatchers(baseSave);
      expect(result.ok).toBe(true);
      expect(result.reason).toBe('built');
      expect(result.nextSave.unlockedMonuments[WINDCATCHERS_MONUMENT_ID]).toBe(true);
      expect(result.nextSave.gatheredPlunder.gold).toBe(150);
      expect(result.nextSave.gatheredPlunder.energy).toBe(60);
      expect(result.nextSave.gatheredPlunder.stone).toBe(180);
      expect(result.nextSave.schemaVersion).toBe(2);
    });

    it('prevents duplicate construction if already unlocked', () => {
      const constructedSave = unlockIranShahrMonumentInSave(baseSave, WINDCATCHERS_MONUMENT_ID);
      const result = constructYazdWindcatchers(constructedSave);
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('already_built');
    });

    it('prevents construction if resources are insufficient', () => {
      baseSave.gatheredPlunder = {
        gold: 50, // needs 100
        energy: 40,
        stone: 120,
        rareRelics: [],
      };
      const result = constructYazdWindcatchers(baseSave);
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('insufficient_resources');
    });

    it('preserves schemaVersion: 2 in serialization and deserialization', () => {
      const builtSave = unlockIranShahrMonumentInSave(baseSave, WINDCATCHERS_MONUMENT_ID);
      const serialized = serializeIranShahrSave(builtSave);
      const deserialized = deserializeIranShahrSave(serialized);
      expect(deserialized.schemaVersion).toBe(2);
      expect(deserialized.unlockedMonuments[WINDCATCHERS_MONUMENT_ID]).toBe(true);
    });
  });

  describe('Airflow modes trade-offs & mechanics', () => {
    let builtSave: IranShahrSaveData;

    beforeEach(() => {
      builtSave = unlockIranShahrMonumentInSave(baseSave, WINDCATCHERS_MONUMENT_ID);
    });

    it('validates airflow mode guards', () => {
      expect(isWindcatcherAirflowMode('passive_breeze')).toBe(true);
      expect(isWindcatcherAirflowMode('desert_cyclone')).toBe(true);
      expect(isWindcatcherAirflowMode('qanat_cool_cellar')).toBe(true);
      expect(isWindcatcherAirflowMode('invalid_mode')).toBe(false);
    });

    it('evaluates passive_breeze (balanced baseline)', () => {
      const opState: WindcatchersOperationalState = {
        airflowMode: 'passive_breeze',
        dustClogPercent: 0,
      };
      const snapshot = computeWindcatchersSnapshot(builtSave, opState);
      expect(snapshot.isConstructed).toBe(true);
      expect(snapshot.summerHeatwaveImmune).toBe(true);
      expect(snapshot.waterReductionRatio).toBe(0.18);
      expect(snapshot.waterReductionPercent).toBe(18);
      expect(snapshot.energySavingsRatio).toBe(0.14);
      expect(snapshot.energySavingsPercent).toBe(14);
      expect(snapshot.summerMoraleBonus).toBe(2);
      expect(snapshot.dustPerTick).toBe(2);
    });

    it('evaluates desert_cyclone (high energy savings, higher dust & morale)', () => {
      const opState: WindcatchersOperationalState = {
        airflowMode: 'desert_cyclone',
        dustClogPercent: 0,
      };
      const snapshot = computeWindcatchersSnapshot(builtSave, opState);
      expect(snapshot.summerHeatwaveImmune).toBe(true);
      expect(snapshot.waterReductionRatio).toBe(0.12);
      expect(snapshot.energySavingsRatio).toBe(0.26);
      expect(snapshot.summerMoraleBonus).toBe(6);
      expect(snapshot.dustPerTick).toBe(6);
    });

    it('evaluates qanat_cool_cellar (maximum water reduction, minimal dust)', () => {
      const opState: WindcatchersOperationalState = {
        airflowMode: 'qanat_cool_cellar',
        dustClogPercent: 0,
      };
      const snapshot = computeWindcatchersSnapshot(builtSave, opState);
      expect(snapshot.summerHeatwaveImmune).toBe(true);
      expect(snapshot.waterReductionRatio).toBe(0.28);
      expect(snapshot.energySavingsRatio).toBe(0.10);
      expect(snapshot.summerMoraleBonus).toBe(3);
      expect(snapshot.dustPerTick).toBe(1);
    });
  });

  describe('Dust mechanics, cleaning and soft-lock prevention', () => {
    let builtSave: IranShahrSaveData;

    beforeEach(() => {
      builtSave = unlockIranShahrMonumentInSave(baseSave, WINDCATCHERS_MONUMENT_ID);
    });

    it('reduces efficiency with dust but never drops below the 0.6 floor even at 100% dust', () => {
      const cleanSnapshot = computeWindcatchersSnapshot(builtSave, {
        airflowMode: 'passive_breeze',
        dustClogPercent: 0,
      });
      expect(cleanSnapshot.efficiencyFactor).toBe(1.0);
      expect(cleanSnapshot.needsVentCleaning).toBe(false);

      const cloggedSnapshot = computeWindcatchersSnapshot(builtSave, {
        airflowMode: 'passive_breeze',
        dustClogPercent: 100,
      });
      expect(cloggedSnapshot.efficiencyFactor).toBe(WINDCATCHERS_MIN_EFFICIENCY_FLOOR);
      expect(cloggedSnapshot.needsVentCleaning).toBe(true);
      // Even when clogged, summer heatwave immunity remains true!
      expect(cloggedSnapshot.summerHeatwaveImmune).toBe(true);
    });

    it('flags needsVentCleaning only at 65% or above', () => {
      const below = computeWindcatchersSnapshot(builtSave, {
        airflowMode: 'passive_breeze',
        dustClogPercent: 64,
      });
      expect(below.needsVentCleaning).toBe(false);

      const atThreshold = computeWindcatchersSnapshot(builtSave, {
        airflowMode: 'passive_breeze',
        dustClogPercent: 65,
      });
      expect(atThreshold.needsVentCleaning).toBe(true);
    });

    it('advances dust per tick based on airflow mode', () => {
      const op: WindcatchersOperationalState = {
        airflowMode: 'desert_cyclone',
        dustClogPercent: 10,
      };
      const nextOp = advanceWindcatcherDustTick(op, builtSave);
      expect(nextOp.dustClogPercent).toBe(16); // +6 for desert_cyclone
    });

    it('cleans vents and resets dust to 0', () => {
      const op: WindcatchersOperationalState = {
        airflowMode: 'qanat_cool_cellar',
        dustClogPercent: 88,
      };
      const cleaned = cleanWindcatcherVents(op);
      expect(cleaned.dustClogPercent).toBe(0);
      expect(cleaned.airflowMode).toBe('qanat_cool_cellar');
    });
  });

  describe('Evaporative cooling synergy with Qanat (Phase 8)', () => {
    it('activates synergy when both qanat_system and yazd_windcatchers are constructed', () => {
      let synergySave = unlockIranShahrMonumentInSave(baseSave, WINDCATCHERS_MONUMENT_ID);
      synergySave = unlockIranShahrMonumentInSave(synergySave, QANAT_MONUMENT_ID);

      const snapshot = computeWindcatchersSnapshot(synergySave, {
        airflowMode: 'passive_breeze',
        dustClogPercent: 0,
      });

      expect(snapshot.hasEvaporativeCoolingSynergy).toBe(true);
      // base 0.18 + synergy 0.10 = 0.28 (28%)
      expect(snapshot.waterReductionRatio).toBe(0.28);
      expect(snapshot.waterReductionPercent).toBe(28);
      // base 0.14 + synergy 0.08 = 0.22 (22%)
      expect(snapshot.energySavingsRatio).toBe(0.22);
      expect(snapshot.energySavingsPercent).toBe(22);
      // base 2 + synergy 5 = 7
      expect(snapshot.summerMoraleBonus).toBe(7);
    });

    it('respects the 60% logical cap on total water reduction with synergy in qanat_cool_cellar', () => {
      let synergySave = unlockIranShahrMonumentInSave(baseSave, WINDCATCHERS_MONUMENT_ID);
      synergySave = unlockIranShahrMonumentInSave(synergySave, QANAT_MONUMENT_ID);

      const snapshot = computeWindcatchersSnapshot(synergySave, {
        airflowMode: 'qanat_cool_cellar',
        dustClogPercent: 0,
      });
      // 0.28 + 0.10 = 0.38 <= 0.60
      expect(snapshot.waterReductionRatio).toBe(0.38);
      expect(snapshot.waterReductionRatio).toBeLessThanOrEqual(0.60);
    });
  });

  describe('Summer heat protection and morale bonuses', () => {
    let builtSave: IranShahrSaveData;

    beforeEach(() => {
      builtSave = unlockIranShahrMonumentInSave(baseSave, WINDCATCHERS_MONUMENT_ID);
    });

    it('zeros out summer penalty when constructed and isSummer is true', () => {
      expect(applyWindcatcherSummerHeatProtection(30, true, builtSave)).toBe(0);
      expect(applyWindcatcherSummerHeatProtection(30, false, builtSave)).toBe(30);
    });

    it('applies summer morale bonus with cap at 100 and immunity to non-finite inputs', () => {
      const bonus = applyWindcatcherSummerMoraleBonus(75, true, builtSave, {
        airflowMode: 'desert_cyclone',
        dustClogPercent: 0,
      });
      expect(bonus).toBe(81); // 75 + 6

      // capped at 100
      const capped = applyWindcatcherSummerMoraleBonus(98, true, builtSave, {
        airflowMode: 'desert_cyclone',
        dustClogPercent: 0,
      });
      expect(capped).toBe(100);

      // not summer -> returns base
      expect(applyWindcatcherSummerMoraleBonus(75, false, builtSave)).toBe(75);

      // handles NaN gracefully
      expect(applyWindcatcherSummerMoraleBonus(NaN, true, builtSave)).toBeGreaterThanOrEqual(75);
    });
  });

  describe('Zero-Allocation hot path & Storage', () => {
    it('mutates target snapshot object in place without reallocating', () => {
      const builtSave = unlockIranShahrMonumentInSave(baseSave, WINDCATCHERS_MONUMENT_ID);
      const preallocated: WindcatchersSnapshot = {
        isConstructed: false,
        airflowMode: 'passive_breeze',
        dustClogPercent: 0,
        needsVentCleaning: false,
        efficiencyFactor: 0,
        hasEvaporativeCoolingSynergy: false,
        summerHeatwaveImmune: false,
        waterReductionRatio: 0,
        waterReductionPercent: 0,
        energySavingsRatio: 0,
        energySavingsPercent: 0,
        summerMoraleBonus: 0,
        dustPerTick: 0,
      };

      const returned = computeWindcatchersSnapshotInto(preallocated, builtSave, {
        airflowMode: 'desert_cyclone',
        dustClogPercent: 20,
      });

      expect(returned).toBe(preallocated);
      expect(preallocated.isConstructed).toBe(true);
      expect(preallocated.airflowMode).toBe('desert_cyclone');
      expect(preallocated.dustClogPercent).toBe(20);
    });

    it('persists and loads operational state from localStorage and dispatches state change event', () => {
      if (typeof window === 'undefined') {
        const fallback = loadWindcatchersOperationalState();
        expect(fallback.airflowMode).toBe('passive_breeze');
        expect(fallback.dustClogPercent).toBe(0);
        return;
      }
      let eventDispatched = false;
      const handler = () => {
        eventDispatched = true;
      };
      window.addEventListener(IRANSHAHR_STATE_CHANGE_EVENT, handler);

      const state: WindcatchersOperationalState = {
        airflowMode: 'qanat_cool_cellar',
        dustClogPercent: 35,
      };
      saveWindcatchersOperationalState(state);

      expect(eventDispatched).toBe(true);
      const loaded = loadWindcatchersOperationalState();
      expect(loaded.airflowMode).toBe('qanat_cool_cellar');
      expect(loaded.dustClogPercent).toBe(35);

      window.removeEventListener(IRANSHAHR_STATE_CHANGE_EVENT, handler);
    });
  });
});
