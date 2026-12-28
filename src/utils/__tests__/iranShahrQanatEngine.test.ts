/**
 * @file iranShahrQanatEngine.test.ts
 * @description Unit tests for Ancient Qanat and Kariz Hydraulic System engine
 * (Iran-Shahr Planet, Roadmap 3, Phase 8 — [جشنواره]).
 */

import { describe, it, expect } from 'vitest';
import { getInitialIranShahrSaveData, unlockIranShahrMonumentInSave } from '../iranShahrSaveEngine';
import { SHUSHTAR_MONUMENT_ID } from '../iranShahrShushtarEngine';
import {
  QANAT_EXTRACTION_PRESETS,
  QANAT_LOW_AQUIFER_THRESHOLD_PERCENT,
  QANAT_MIN_EFFICIENCY_FLOOR,
  QANAT_MONUMENT_ID,
  advanceQanatAquiferTick,
  applyQanatBuildablePlotsBonus,
  applyQanatWaterConsumptionReduction,
  computeQanatOasisGreeningFactor,
  computeQanatSnapshot,
  computeQanatSnapshotInto,
  constructIranShahrQanat,
  isQanatConstructed,
  type QanatHydrologySnapshot,
} from '../iranShahrQanatEngine';

describe('IranShahrQanatEngine (Roadmap 3, Phase 8 — [جشنواره])', () => {
  it('reports unconstructed state safely with zero bonuses and default pass-through', () => {
    const initial = getInitialIranShahrSaveData();
    expect(isQanatConstructed(initial)).toBe(false);

    const snapshot = computeQanatSnapshot(initial);
    expect(snapshot.isConstructed).toBe(false);
    expect(snapshot.buildablePlotsBonus).toBe(0);
    expect(snapshot.waterConsumptionReductionRatio).toBe(0);
    expect(snapshot.waterConsumptionReductionPercent).toBe(0);
    expect(snapshot.efficiencyFactor).toBe(0);
    expect(snapshot.isAquiferLow).toBe(false);
    expect(snapshot.hasWaterNetworkSynergy).toBe(false);
    expect(snapshot.drySoilFertilityBonus).toBe(0);
    expect(snapshot.oasisRadius).toBe(0);
    expect(snapshot.aquiferDeltaPerTick).toBe(0);

    expect(applyQanatBuildablePlotsBonus(12, initial)).toBe(12);
    expect(applyQanatWaterConsumptionReduction(100, initial)).toBe(100);
  });

  it('constructs Qanat atomically, deducts exact treasury cost (90g, 30e, 150s), and prevents duplicate or underfunded builds', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructIranShahrQanat(initial);

    expect(built.ok).toBe(true);
    expect(built.reason).toBe('built');
    expect(isQanatConstructed(built.nextSave)).toBe(true);
    expect(built.nextSave.gatheredPlunder.gold).toBe(initial.gatheredPlunder.gold - 90);
    expect(built.nextSave.gatheredPlunder.energy).toBe(initial.gatheredPlunder.energy - 30);
    expect(built.nextSave.gatheredPlunder.stone).toBe(initial.gatheredPlunder.stone - 150);

    // Input immutability
    expect(isQanatConstructed(initial)).toBe(false);

    // Duplicate build prevention
    const duplicate = constructIranShahrQanat(built.nextSave);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('already_built');

    // Insufficient funds
    const brokeSave = {
      ...initial,
      gatheredPlunder: { ...initial.gatheredPlunder, gold: 80, energy: 20, stone: 100 },
    };
    const underfunded = constructIranShahrQanat(brokeSave);
    expect(underfunded.ok).toBe(false);
    expect(underfunded.reason).toBe('insufficient_resources');
  });

  it('preserves schemaVersion: 2 on serialization and deserialization', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructIranShahrQanat(initial).nextSave;
    expect(built.schemaVersion).toBe(2);

    const serialized = JSON.stringify(built);
    const deserialized = JSON.parse(serialized);
    expect(deserialized.schemaVersion).toBe(2);
    expect(deserialized.unlockedMonuments[QANAT_MONUMENT_ID]).toBe(true);
  });

  it('increases maxCityBuildingPlots dynamically and handles non-finite inputs safely', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructIranShahrQanat(initial).nextSave;

    // Default sustainable mode: +2 plots
    expect(applyQanatBuildablePlotsBonus(12, built, { extractionMode: 'sustainable', aquiferLevelPercent: 85 })).toBe(14);
    // Oasis expansion mode: +4 plots
    expect(applyQanatBuildablePlotsBonus(12, built, { extractionMode: 'oasis_expansion', aquiferLevelPercent: 85 })).toBe(16);
    // Recharge conservation mode: +1 plot
    expect(applyQanatBuildablePlotsBonus(12, built, { extractionMode: 'recharge_conservation', aquiferLevelPercent: 85 })).toBe(13);

    // Edge cases and non-finite numbers
    expect(applyQanatBuildablePlotsBonus(0, built)).toBeGreaterThanOrEqual(1);
    expect(applyQanatBuildablePlotsBonus(-10, built)).toBeGreaterThanOrEqual(1);
    expect(applyQanatBuildablePlotsBonus(Number.NaN, built)).toBeGreaterThanOrEqual(1);
    expect(applyQanatBuildablePlotsBonus(Number.POSITIVE_INFINITY, built)).toBeGreaterThanOrEqual(1);
  });

  it('applies water consumption reduction correctly per extraction mode and handles non-finite numbers', () => {
    const built = constructIranShahrQanat(getInitialIranShahrSaveData()).nextSave;

    // Sustainable (-20%)
    expect(applyQanatWaterConsumptionReduction(100, built, { extractionMode: 'sustainable', aquiferLevelPercent: 85 })).toBe(80);
    // Oasis expansion (-14%)
    expect(applyQanatWaterConsumptionReduction(100, built, { extractionMode: 'oasis_expansion', aquiferLevelPercent: 85 })).toBe(86);
    // Recharge conservation (-30%)
    expect(applyQanatWaterConsumptionReduction(100, built, { extractionMode: 'recharge_conservation', aquiferLevelPercent: 85 })).toBe(70);

    // Non-finite or zero consumption
    expect(applyQanatWaterConsumptionReduction(0, built)).toBe(0);
    expect(applyQanatWaterConsumptionReduction(-50, built)).toBe(0);
    expect(applyQanatWaterConsumptionReduction(Number.NaN, built)).toBe(0);
  });

  it('compares trade-offs across all 3 extraction modes deterministically', () => {
    const built = constructIranShahrQanat(getInitialIranShahrSaveData()).nextSave;

    const sust = computeQanatSnapshot(built, { extractionMode: 'sustainable', aquiferLevelPercent: 85 });
    expect(sust.buildablePlotsBonus).toBe(2);
    expect(sust.waterConsumptionReductionPercent).toBe(20);
    expect(sust.drySoilFertilityBonus).toBe(0.25);
    expect(sust.oasisRadius).toBe(160);
    expect(sust.aquiferDeltaPerTick).toBe(2);

    const oasis = computeQanatSnapshot(built, { extractionMode: 'oasis_expansion', aquiferLevelPercent: 85 });
    expect(oasis.buildablePlotsBonus).toBe(4);
    expect(oasis.waterConsumptionReductionPercent).toBe(14);
    expect(oasis.drySoilFertilityBonus).toBe(0.38);
    expect(oasis.oasisRadius).toBe(225);
    expect(oasis.aquiferDeltaPerTick).toBe(-5);

    const rech = computeQanatSnapshot(built, { extractionMode: 'recharge_conservation', aquiferLevelPercent: 85 });
    expect(rech.buildablePlotsBonus).toBe(1);
    expect(rech.waterConsumptionReductionPercent).toBe(30);
    expect(rech.drySoilFertilityBonus).toBe(0.18);
    expect(rech.oasisRadius).toBe(130);
    expect(rech.aquiferDeltaPerTick).toBe(8);
  });

  it('manages aquifer level, flags low aquifer threshold (<30%), and prevents soft-lock with efficiency floor 0.5', () => {
    const built = constructIranShahrQanat(getInitialIranShahrSaveData()).nextSave;

    // Normal level (>= 30%)
    const normal = computeQanatSnapshot(built, { extractionMode: 'sustainable', aquiferLevelPercent: 85 });
    expect(normal.isAquiferLow).toBe(false);
    expect(normal.efficiencyFactor).toBe(1.0);

    const atThreshold = computeQanatSnapshot(built, { extractionMode: 'sustainable', aquiferLevelPercent: 30 });
    expect(atThreshold.isAquiferLow).toBe(false);
    expect(atThreshold.efficiencyFactor).toBe(1.0);

    // Below threshold (< 30%)
    const low = computeQanatSnapshot(built, { extractionMode: 'sustainable', aquiferLevelPercent: 15 });
    expect(low.isAquiferLow).toBe(true);
    expect(low.efficiencyFactor).toBe(0.75);

    // Empty aquifer (0%) -> must never drop below 0.5 (prevents soft-lock)
    const empty = computeQanatSnapshot(built, { extractionMode: 'sustainable', aquiferLevelPercent: 0 });
    expect(empty.isAquiferLow).toBe(true);
    expect(empty.efficiencyFactor).toBe(QANAT_MIN_EFFICIENCY_FLOOR);
    expect(empty.buildablePlotsBonus).toBeGreaterThanOrEqual(1);

    expect(QANAT_LOW_AQUIFER_THRESHOLD_PERCENT).toBe(30);
  });

  it('advances aquifer ticks and clamps between 0 and 100', () => {
    const built = constructIranShahrQanat(getInitialIranShahrSaveData()).nextSave;

    // Sustainable (+2)
    const afterSust = advanceQanatAquiferTick({ extractionMode: 'sustainable', aquiferLevelPercent: 50 }, built);
    expect(afterSust.aquiferLevelPercent).toBe(52);

    // Oasis expansion (-5)
    const afterOasis = advanceQanatAquiferTick({ extractionMode: 'oasis_expansion', aquiferLevelPercent: 50 }, built);
    expect(afterOasis.aquiferLevelPercent).toBe(45);

    // Clamp at 100
    const atMax = advanceQanatAquiferTick({ extractionMode: 'recharge_conservation', aquiferLevelPercent: 98 }, built);
    expect(atMax.aquiferLevelPercent).toBe(100);

    // Clamp at 0
    const atMin = advanceQanatAquiferTick({ extractionMode: 'oasis_expansion', aquiferLevelPercent: 2 }, built);
    expect(atMin.aquiferLevelPercent).toBe(0);

    // Unconstructed maintains state without advancing
    const unconstructed = advanceQanatAquiferTick({ extractionMode: 'sustainable', aquiferLevelPercent: 75 }, null);
    expect(unconstructed.aquiferLevelPercent).toBe(75);
  });

  it('activates water network synergy with Shushtar (+1 plot and +3%/tick aquifer delta)', () => {
    const initial = getInitialIranShahrSaveData();
    const withShushtar = unlockIranShahrMonumentInSave(initial, SHUSHTAR_MONUMENT_ID);
    const withBoth = unlockIranShahrMonumentInSave(withShushtar, QANAT_MONUMENT_ID);

    const soloSnapshot = computeQanatSnapshot(unlockIranShahrMonumentInSave(initial, QANAT_MONUMENT_ID), {
      extractionMode: 'sustainable',
      aquiferLevelPercent: 85,
    });
    expect(soloSnapshot.hasWaterNetworkSynergy).toBe(false);
    expect(soloSnapshot.buildablePlotsBonus).toBe(2);
    expect(soloSnapshot.aquiferDeltaPerTick).toBe(2);

    const synergySnapshot = computeQanatSnapshot(withBoth, {
      extractionMode: 'sustainable',
      aquiferLevelPercent: 85,
    });
    expect(synergySnapshot.hasWaterNetworkSynergy).toBe(true);
    // +1 plot bonus from synergy
    expect(synergySnapshot.buildablePlotsBonus).toBe(3);
    // +3%/tick aquifer recharge from synergy (2 + 3 = 5)
    expect(synergySnapshot.aquiferDeltaPerTick).toBe(5);

    // Advance tick under synergy
    const advancedSynergy = advanceQanatAquiferTick({ extractionMode: 'sustainable', aquiferLevelPercent: 50 }, withBoth);
    expect(advancedSynergy.aquiferLevelPercent).toBe(55);
  });

  it('computes oasis greening falloff cleanly and guards invalid coordinates', () => {
    const built = constructIranShahrQanat(getInitialIranShahrSaveData()).nextSave;
    const snap = computeQanatSnapshot(built, { extractionMode: 'sustainable', aquiferLevelPercent: 85 });

    expect(computeQanatOasisGreeningFactor(0, 0, 0, 0, snap)).toBe(1);
    expect(computeQanatOasisGreeningFactor(80, 0, 0, 0, snap)).toBe(0.5);
    expect(computeQanatOasisGreeningFactor(160, 0, 0, 0, snap)).toBe(0);
    expect(computeQanatOasisGreeningFactor(200, 0, 0, 0, snap)).toBe(0);
    expect(computeQanatOasisGreeningFactor(Number.NaN, 0, 0, 0, snap)).toBe(0);
    expect(computeQanatOasisGreeningFactor(0, 0, 0, 0, { isConstructed: false, oasisRadius: 160, efficiencyFactor: 1 })).toBe(0);
    expect(QANAT_MONUMENT_ID).toBe('qanat_system');
  });

  it('supports zero-allocation snapshot mutation via computeQanatSnapshotInto', () => {
    const built = constructIranShahrQanat(getInitialIranShahrSaveData()).nextSave;
    const preallocated: QanatHydrologySnapshot = {
      isConstructed: false,
      extractionMode: 'sustainable',
      aquiferLevelPercent: 0,
      isAquiferLow: false,
      efficiencyFactor: 0,
      hasWaterNetworkSynergy: false,
      buildablePlotsBonus: 0,
      waterConsumptionReductionRatio: 0,
      waterConsumptionReductionPercent: 0,
      drySoilFertilityBonus: 0,
      oasisRadius: 0,
      aquiferDeltaPerTick: 0,
    };

    const returned = computeQanatSnapshotInto(preallocated, built, {
      extractionMode: 'oasis_expansion',
      aquiferLevelPercent: 90,
    });
    expect(returned).toBe(preallocated);
    expect(preallocated.isConstructed).toBe(true);
    expect(preallocated.extractionMode).toBe('oasis_expansion');
    expect(preallocated.aquiferLevelPercent).toBe(90);
    expect(preallocated.buildablePlotsBonus).toBe(4);
  });
});
