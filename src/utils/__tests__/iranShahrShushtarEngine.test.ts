/**
 * @file iranShahrShushtarEngine.test.ts
 * @description Unit tests for Shushtar Historical Hydraulic System engine (Roadmap 3, Phase 7 — [جشنواره]).
 */

import { describe, it, expect } from 'vitest';
import { getInitialIranShahrSaveData } from '../iranShahrSaveEngine';
import {
  SHUSHTAR_BASE_IRRIGATION_RADIUS,
  SHUSHTAR_MONUMENT_ID,
  SHUSHTAR_SLUICE_PRESETS,
  advanceShushtarSiltTick,
  applyShushtarPopulationCap,
  clearShushtarCanalSilt,
  computeShushtarAutoIrrigationFactor,
  computeShushtarHydrologySnapshot,
  computeShushtarHydrologySnapshotInto,
  constructShushtarWatermills,
  isShushtarConstructed,
  type ShushtarHydrologySnapshot,
} from '../iranShahrShushtarEngine';

describe('IranShahrShushtarEngine (Roadmap 3, Phase 7)', () => {
  it('constructs Shushtar atomically, deducts exact treasury cost, and prevents duplicate or underfunded builds', () => {
    const initial = getInitialIranShahrSaveData();
    expect(isShushtarConstructed(initial)).toBe(false);

    const built = constructShushtarWatermills(initial);
    expect(built.ok).toBe(true);
    expect(built.reason).toBe('built');
    expect(isShushtarConstructed(built.nextSave)).toBe(true);
    expect(built.nextSave.gatheredPlunder.gold).toBe(initial.gatheredPlunder.gold - 120);
    expect(built.nextSave.gatheredPlunder.energy).toBe(initial.gatheredPlunder.energy - 50);
    expect(built.nextSave.gatheredPlunder.stone).toBe(initial.gatheredPlunder.stone - 200);
    // Input immutability
    expect(isShushtarConstructed(initial)).toBe(false);

    const duplicate = constructShushtarWatermills(built.nextSave);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('already_built');

    const brokeSave = {
      ...initial,
      gatheredPlunder: { ...initial.gatheredPlunder, gold: 40, energy: 20, stone: 50 },
    };
    const underfunded = constructShushtarWatermills(brokeSave);
    expect(underfunded.ok).toBe(false);
    expect(underfunded.reason).toBe('insufficient_resources');
    expect(underfunded.nextSave.gatheredPlunder.gold).toBe(40);
  });

  it('applies +35% population cap in balanced mode and handles non-finite or zero capacities safely', () => {
    const initial = getInitialIranShahrSaveData();
    expect(applyShushtarPopulationCap(100, initial)).toBe(100);

    const built = constructShushtarWatermills(initial).nextSave;
    expect(applyShushtarPopulationCap(100, built, { sluiceMode: 'balanced', siltLevelPercent: 0 })).toBe(135);
    expect(applyShushtarPopulationCap(100, built, { sluiceMode: 'irrigation_surge', siltLevelPercent: 0 })).toBe(138);
    expect(applyShushtarPopulationCap(100, built, { sluiceMode: 'mill_overdrive', siltLevelPercent: 0 })).toBe(130);

    expect(applyShushtarPopulationCap(0, built)).toBe(0);
    expect(applyShushtarPopulationCap(-50, built)).toBe(0);
    expect(applyShushtarPopulationCap(Number.NaN, built)).toBe(0);
    expect(applyShushtarPopulationCap(Number.POSITIVE_INFINITY, built)).toBe(0);
  });

  it('evaluates all three sluice modes deterministically and prevents soft-lock at 100% silt', () => {
    const built = constructShushtarWatermills(getInitialIranShahrSaveData()).nextSave;

    const balanced = computeShushtarHydrologySnapshot(built, { sluiceMode: 'balanced', siltLevelPercent: 0 });
    expect(balanced.irrigationRadius).toBe(SHUSHTAR_BASE_IRRIGATION_RADIUS);
    expect(balanced.energyEfficiencyBonusPercent).toBe(18);
    expect(balanced.passiveGoldPerTick).toBe(6);
    expect(balanced.needsDesilting).toBe(false);

    const surge = computeShushtarHydrologySnapshot(built, { sluiceMode: 'irrigation_surge', siltLevelPercent: 0 });
    expect(surge.irrigationRadius).toBe(Math.round(180 * 1.35));
    expect(surge.energyEfficiencyBonusPercent).toBe(28);
    expect(surge.passiveGoldPerTick).toBe(3);

    const overdrive = computeShushtarHydrologySnapshot(built, { sluiceMode: 'mill_overdrive', siltLevelPercent: 0 });
    expect(overdrive.irrigationRadius).toBe(Math.round(180 * 0.78));
    expect(overdrive.energyEfficiencyBonusPercent).toBe(12);
    expect(overdrive.passiveGoldPerTick).toBe(14);

    // 100% silt: efficiency must stay >= 0.55 and needsDesilting true
    const silted = computeShushtarHydrologySnapshot(built, { sluiceMode: 'balanced', siltLevelPercent: 100 });
    expect(silted.efficiencyFactor).toBe(0.55);
    expect(silted.needsDesilting).toBe(true);
    expect(silted.passiveGoldPerTick).toBeGreaterThanOrEqual(1);

    // Threshold check at 64 vs 65
    expect(computeShushtarHydrologySnapshot(built, { sluiceMode: 'balanced', siltLevelPercent: 64 }).needsDesilting).toBe(false);
    expect(computeShushtarHydrologySnapshot(built, { sluiceMode: 'balanced', siltLevelPercent: 65 }).needsDesilting).toBe(true);
  });

  it('supports zero-allocation snapshot mutation via computeShushtarHydrologySnapshotInto', () => {
    const built = constructShushtarWatermills(getInitialIranShahrSaveData()).nextSave;
    const preallocated: ShushtarHydrologySnapshot = {
      isConstructed: false,
      sluiceMode: 'balanced',
      siltLevelPercent: 0,
      efficiencyFactor: 0,
      populationCapMultiplier: 1,
      populationCapBonusPercent: 0,
      irrigationRadius: 0,
      autoIrrigationFertilityBonus: 0,
      energyEfficiencyBonusPercent: 0,
      passiveGoldPerTick: 0,
      needsDesilting: false,
    };

    const returned = computeShushtarHydrologySnapshotInto(preallocated, built, {
      sluiceMode: 'mill_overdrive',
      siltLevelPercent: 20,
    });
    expect(returned).toBe(preallocated);
    expect(preallocated.isConstructed).toBe(true);
    expect(preallocated.sluiceMode).toBe('mill_overdrive');
    expect(preallocated.siltLevelPercent).toBe(20);
  });

  it('advances silt ticks per mode and restores 100% efficiency on desilting', () => {
    const afterBalanced = advanceShushtarSiltTick({ sluiceMode: 'balanced', siltLevelPercent: 10 }, true);
    expect(afterBalanced.siltLevelPercent).toBe(10 + SHUSHTAR_SLUICE_PRESETS.balanced.siltAccumulationPerTick);

    const afterSurge = advanceShushtarSiltTick({ sluiceMode: 'irrigation_surge', siltLevelPercent: 98 }, true);
    expect(afterSurge.siltLevelPercent).toBe(100);

    const unbuiltTick = advanceShushtarSiltTick({ sluiceMode: 'irrigation_surge', siltLevelPercent: 50 }, false);
    expect(unbuiltTick.siltLevelPercent).toBe(0);

    const cleaned = clearShushtarCanalSilt({ sluiceMode: 'mill_overdrive', siltLevelPercent: 85 });
    expect(cleaned.sluiceMode).toBe('mill_overdrive');
    expect(cleaned.siltLevelPercent).toBe(0);

    // Non-finite silt input
    const safeTick = advanceShushtarSiltTick({ sluiceMode: 'balanced', siltLevelPercent: Number.NaN }, true);
    expect(safeTick.siltLevelPercent).toBe(SHUSHTAR_SLUICE_PRESETS.balanced.siltAccumulationPerTick);
  });

  it('computes auto-irrigation falloff cleanly and guards invalid coordinates', () => {
    const built = constructShushtarWatermills(getInitialIranShahrSaveData()).nextSave;
    const snap = computeShushtarHydrologySnapshot(built, { sluiceMode: 'balanced', siltLevelPercent: 0 });

    expect(computeShushtarAutoIrrigationFactor(0, 0, 0, 0, snap)).toBe(1);
    expect(computeShushtarAutoIrrigationFactor(90, 0, 0, 0, snap)).toBe(0.5);
    expect(computeShushtarAutoIrrigationFactor(180, 0, 0, 0, snap)).toBe(0);
    expect(computeShushtarAutoIrrigationFactor(Number.NaN, 0, 0, 0, snap)).toBe(0);
    expect(computeShushtarAutoIrrigationFactor(0, 0, 0, 0, { isConstructed: false, irrigationRadius: 180, efficiencyFactor: 1 })).toBe(0);
    expect(SHUSHTAR_MONUMENT_ID).toBe('shushtar_watermills');
  });
});
