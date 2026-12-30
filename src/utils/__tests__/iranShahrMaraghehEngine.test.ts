/**
 * @file iranShahrMaraghehEngine.test.ts
 * @description Unit tests for Maragheh Observatory engine
 * (Iran-Shahr Planet, Roadmap 3, Phase 12 — [جشنواره]).
 */

import { describe, it, expect } from 'vitest';
import {
  deserializeIranShahrSave,
  getInitialIranShahrSaveData,
  serializeIranShahrSave,
  unlockIranShahrMonumentInSave,
} from '../iranShahrSaveEngine';
import { SHUSHTAR_MONUMENT_ID } from '../iranShahrShushtarEngine';
import { PASARGADAE_MONUMENT_ID } from '../iranShahrPasargadaeEngine';
import {
  MARAGHEH_DRIFT_WARNING_THRESHOLD_PERCENT,
  MARAGHEH_MIN_EFFICIENCY_FLOOR,
  MARAGHEH_MONUMENT_ID,
  MARAGHEH_OBSERVATION_PRESETS,
  MARAGHEH_STORAGE_KEY,
  advanceMaraghehDriftTick,
  applyMaraghehMoraleBonus,
  applyMaraghehStarEraThreshold,
  applyMaraghehTechCostDiscount,
  applyMaraghehTechSpeedBonus,
  calibrateMaraghehAstrolabe,
  computeMaraghehSnapshot,
  computeMaraghehSnapshotInto,
  constructMaraghehObservatory,
  isMaraghehConstructed,
  loadMaraghehOperationalState,
  saveMaraghehOperationalState,
  type MaraghehSnapshot,
} from '../iranShahrMaraghehEngine';

describe('IranShahrMaraghehEngine (Roadmap 3, Phase 12 — [جشنواره])', () => {
  it('reports unconstructed state safely with zero bonuses and pass-through helpers', () => {
    const initial = getInitialIranShahrSaveData();
    expect(MARAGHEH_MONUMENT_ID).toBe('maragheh_observatory');
    expect(MARAGHEH_STORAGE_KEY).toBe('takvin_iranshahr_maragheh_op_v1');
    expect(isMaraghehConstructed(initial)).toBe(false);

    const snapshot = computeMaraghehSnapshot(initial);
    expect(snapshot.isConstructed).toBe(false);
    expect(snapshot.starEraPathUnlocked).toBe(false);
    expect(snapshot.efficiencyFactor).toBe(0);
    expect(snapshot.needsCalibration).toBe(false);
    expect(snapshot.hasGardenObservatorySynergy).toBe(false);
    expect(snapshot.hasStarlightTriadSynergy).toBe(false);
    expect(snapshot.techSpeedBonusRatio).toBe(0);
    expect(snapshot.techSpeedBonusPercent).toBe(0);
    expect(snapshot.techCostDiscountRatio).toBe(0);
    expect(snapshot.techCostDiscountPercent).toBe(0);
    expect(snapshot.wisdomProductionBonusRatio).toBe(0);
    expect(snapshot.wisdomProductionBonusPercent).toBe(0);
    expect(snapshot.moraleBonus).toBe(0);
    expect(snapshot.driftRatePerTick).toBe(0);

    expect(applyMaraghehTechSpeedBonus(100, initial)).toBe(100);
    expect(applyMaraghehTechCostDiscount(200, initial)).toBe(200);
    expect(applyMaraghehStarEraThreshold(1000, initial)).toBe(1000);
    expect(applyMaraghehMoraleBonus(75, initial)).toBe(75);
  });

  it('constructs Maragheh atomically, deducts exact cost (250g, 150e, 300s), and prevents duplicate or underfunded builds', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructMaraghehObservatory(initial);

    expect(built.ok).toBe(true);
    expect(built.reason).toBe('built');
    expect(isMaraghehConstructed(built.nextSave)).toBe(true);
    expect(built.nextSave.gatheredPlunder.gold).toBe(initial.gatheredPlunder.gold - 250);
    expect(built.nextSave.gatheredPlunder.energy).toBe(initial.gatheredPlunder.energy - 150);
    expect(built.nextSave.gatheredPlunder.stone).toBe(initial.gatheredPlunder.stone - 300);

    // Input immutability
    expect(isMaraghehConstructed(initial)).toBe(false);

    // Duplicate build prevention
    const duplicate = constructMaraghehObservatory(built.nextSave);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('already_built');

    // Insufficient funds
    const brokeSave = {
      ...initial,
      gatheredPlunder: { ...initial.gatheredPlunder, gold: 200, energy: 100, stone: 250 },
    };
    const underfunded = constructMaraghehObservatory(brokeSave);
    expect(underfunded.ok).toBe(false);
    expect(underfunded.reason).toBe('insufficient_resources');
  });

  it('preserves schemaVersion: 2 on serializeIranShahrSave and deserializeIranShahrSave', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructMaraghehObservatory(initial).nextSave;
    expect(built.schemaVersion).toBe(2);

    const serialized = serializeIranShahrSave(built);
    const deserialized = deserializeIranShahrSave(serialized);
    expect(deserialized.schemaVersion).toBe(2);
    expect(deserialized.unlockedMonuments[MARAGHEH_MONUMENT_ID]).toBe(true);
    expect(deserialized.gatheredPlunder.gold).toBe(built.gatheredPlunder.gold);
  });

  it('provides +50% tech speed, -20% tech cost, +15% wisdom, and unlocks star era path in default zij_ilkhani mode', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructMaraghehObservatory(initial).nextSave;

    const snap = computeMaraghehSnapshot(built, {
      observationMode: 'zij_ilkhani',
      astrolabeDriftPercent: 0,
    });
    expect(snap.isConstructed).toBe(true);
    expect(snap.starEraPathUnlocked).toBe(true);
    expect(snap.techSpeedBonusRatio).toBe(0.5);
    expect(snap.techSpeedBonusPercent).toBe(50);
    expect(snap.techCostDiscountRatio).toBe(0.2);
    expect(snap.techCostDiscountPercent).toBe(20);
    expect(snap.wisdomProductionBonusRatio).toBe(0.15);
    expect(snap.wisdomProductionBonusPercent).toBe(15);
    expect(snap.driftRatePerTick).toBe(2);

    expect(
      applyMaraghehTechSpeedBonus(100, built, {
        observationMode: 'zij_ilkhani',
        astrolabeDriftPercent: 0,
      }),
    ).toBe(150);

    expect(
      applyMaraghehTechCostDiscount(200, built, {
        observationMode: 'zij_ilkhani',
        astrolabeDriftPercent: 0,
      }),
    ).toBe(160);

    // Lower star era threshold (-15% standard when constructed)
    expect(
      applyMaraghehStarEraThreshold(1000, built, {
        observationMode: 'zij_ilkhani',
        astrolabeDriftPercent: 0,
      }),
    ).toBe(850);
  });

  it('compares tactical trade-offs across all 3 observation modes', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructMaraghehObservatory(initial).nextSave;

    const zij = computeMaraghehSnapshot(built, {
      observationMode: 'zij_ilkhani',
      astrolabeDriftPercent: 0,
    });
    const deep = computeMaraghehSnapshot(built, {
      observationMode: 'deep_cosmos_scan',
      astrolabeDriftPercent: 0,
    });
    const cal = computeMaraghehSnapshot(built, {
      observationMode: 'celestial_calendar',
      astrolabeDriftPercent: 0,
    });

    // Deep cosmos scan: highest tech speed (+70%), highest discount (-28%), highest wisdom (+25%), fastest drift (+6/tick)
    expect(deep.techSpeedBonusPercent).toBe(70);
    expect(deep.techCostDiscountPercent).toBe(28);
    expect(deep.wisdomProductionBonusPercent).toBe(25);
    expect(deep.driftRatePerTick).toBe(6);
    expect(deep.techSpeedBonusRatio).toBeGreaterThan(zij.techSpeedBonusRatio);
    expect(deep.driftRatePerTick).toBeGreaterThan(zij.driftRatePerTick);

    // Celestial calendar: zero drift, +6 morale, +38% tech speed
    expect(cal.techSpeedBonusPercent).toBe(38);
    expect(cal.techCostDiscountPercent).toBe(15);
    expect(cal.wisdomProductionBonusPercent).toBe(12);
    expect(cal.moraleBonus).toBe(6);
    expect(cal.driftRatePerTick).toBe(0);

    expect(
      applyMaraghehMoraleBonus(80, built, {
        observationMode: 'celestial_calendar',
        astrolabeDriftPercent: 0,
      }),
    ).toBe(86);
    expect(
      applyMaraghehMoraleBonus(98, built, {
        observationMode: 'celestial_calendar',
        astrolabeDriftPercent: 0,
      }),
    ).toBe(100);
    expect(MARAGHEH_OBSERVATION_PRESETS.celestial_calendar.moraleBonus).toBe(6);
  });

  it('handles astrolabe drift, calibration warnings, 0.6 efficiency floor without soft-lock, and reset on calibration', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructMaraghehObservatory(initial).nextSave;

    // Advance tick in deep_cosmos_scan (+6 drift)
    const opAfterTick = advanceMaraghehDriftTick(
      { observationMode: 'deep_cosmos_scan', astrolabeDriftPercent: 60 },
      built,
    );
    expect(opAfterTick.astrolabeDriftPercent).toBe(66);

    const warnSnap = computeMaraghehSnapshot(built, opAfterTick);
    expect(MARAGHEH_DRIFT_WARNING_THRESHOLD_PERCENT).toBe(65);
    expect(warnSnap.needsCalibration).toBe(true);

    // At 100% drift: efficiency floored at 0.6 and starEraPathUnlocked remains true (no soft-lock)
    const maxedSnap = computeMaraghehSnapshot(built, {
      observationMode: 'zij_ilkhani',
      astrolabeDriftPercent: 100,
    });
    expect(maxedSnap.efficiencyFactor).toBe(MARAGHEH_MIN_EFFICIENCY_FLOOR);
    expect(maxedSnap.efficiencyFactor).toBe(0.6);
    expect(maxedSnap.starEraPathUnlocked).toBe(true);
    expect(maxedSnap.techSpeedBonusPercent).toBe(30); // 50% * 0.6 = 30%

    // Calibration restores drift to 0
    const calibrated = calibrateMaraghehAstrolabe(opAfterTick);
    expect(calibrated.astrolabeDriftPercent).toBe(0);
    expect(calibrated.observationMode).toBe('deep_cosmos_scan');
    expect(computeMaraghehSnapshot(built, calibrated).needsCalibration).toBe(false);
  });

  it('activates dual synergy (Pasargadae + Maragheh) and triad synergy (Shushtar + Pasargadae + Maragheh)', () => {
    const initial = getInitialIranShahrSaveData();
    const withMaragheh = constructMaraghehObservatory(initial).nextSave;
    const withPasargadae = unlockIranShahrMonumentInSave(withMaragheh, PASARGADAE_MONUMENT_ID);

    const dualSnap = computeMaraghehSnapshot(withPasargadae, {
      observationMode: 'zij_ilkhani',
      astrolabeDriftPercent: 0,
    });
    expect(dualSnap.hasGardenObservatorySynergy).toBe(true);
    expect(dualSnap.hasStarlightTriadSynergy).toBe(false);
    // +50% base + 12% synergy = +62%
    expect(dualSnap.techSpeedBonusPercent).toBe(62);
    // Drift halved from 2 -> 1 and 6 -> 3
    expect(dualSnap.driftRatePerTick).toBe(1);
    const tickedDeepDual = advanceMaraghehDriftTick(
      { observationMode: 'deep_cosmos_scan', astrolabeDriftPercent: 10 },
      withPasargadae,
    );
    expect(tickedDeepDual.astrolabeDriftPercent).toBe(13);

    // Triad synergy
    const withTriad = unlockIranShahrMonumentInSave(withPasargadae, SHUSHTAR_MONUMENT_ID);
    const triadSnap = computeMaraghehSnapshot(withTriad, {
      observationMode: 'zij_ilkhani',
      astrolabeDriftPercent: 0,
    });
    expect(triadSnap.hasGardenObservatorySynergy).toBe(true);
    expect(triadSnap.hasStarlightTriadSynergy).toBe(true);
    // +15% base + 10% triad = +25% wisdom
    expect(triadSnap.wisdomProductionBonusPercent).toBe(25);
    // 25% discount on star era threshold
    expect(
      applyMaraghehStarEraThreshold(1000, withTriad, {
        observationMode: 'zij_ilkhani',
        astrolabeDriftPercent: 0,
      }),
    ).toBe(750);
  });

  it('guards against NaN, Infinity, negative numbers, and preserves minimum 1 for positive costs', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructMaraghehObservatory(initial).nextSave;

    expect(applyMaraghehTechSpeedBonus(Number.NaN, built)).toBe(0);
    expect(applyMaraghehTechSpeedBonus(-50, built)).toBe(0);
    expect(Number.isFinite(applyMaraghehTechSpeedBonus(Number.POSITIVE_INFINITY, built))).toBe(true);

    expect(applyMaraghehTechCostDiscount(Number.NaN, built)).toBe(1);
    expect(applyMaraghehTechCostDiscount(0, built)).toBe(0);
    expect(applyMaraghehTechCostDiscount(-10, built)).toBe(0);
    // Positive small cost stays at least 1
    expect(applyMaraghehTechCostDiscount(1, built)).toBe(1);

    expect(applyMaraghehStarEraThreshold(Number.NaN, built)).toBe(1);
    expect(applyMaraghehStarEraThreshold(1, built)).toBe(1);

    expect(applyMaraghehMoraleBonus(Number.NaN, built)).toBe(75);
    expect(
      applyMaraghehMoraleBonus(Number.POSITIVE_INFINITY, built, {
        observationMode: 'celestial_calendar',
        astrolabeDriftPercent: 0,
      }),
    ).toBe(100);
  });

  it('performs zero-allocation mutation in computeMaraghehSnapshotInto', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructMaraghehObservatory(initial).nextSave;

    const preAllocated: MaraghehSnapshot = {
      isConstructed: false,
      observationMode: 'zij_ilkhani',
      astrolabeDriftPercent: 0,
      needsCalibration: false,
      efficiencyFactor: 0,
      starEraPathUnlocked: false,
      hasGardenObservatorySynergy: false,
      hasStarlightTriadSynergy: false,
      techSpeedBonusRatio: 0,
      techSpeedBonusPercent: 0,
      techCostDiscountRatio: 0,
      techCostDiscountPercent: 0,
      wisdomProductionBonusRatio: 0,
      wisdomProductionBonusPercent: 0,
      moraleBonus: 0,
      driftRatePerTick: 0,
    };

    const returned = computeMaraghehSnapshotInto(preAllocated, built, {
      observationMode: 'deep_cosmos_scan',
      astrolabeDriftPercent: 0,
    });

    expect(returned).toBe(preAllocated);
    expect(preAllocated.isConstructed).toBe(true);
    expect(preAllocated.techSpeedBonusPercent).toBe(70);
    expect(preAllocated.starEraPathUnlocked).toBe(true);
  });

  it('safely loads and saves operational state when localStorage is unavailable or valid', () => {
    const loadedDefault = loadMaraghehOperationalState();
    expect(loadedDefault.observationMode).toBe('zij_ilkhani');
    expect(loadedDefault.astrolabeDriftPercent).toBe(0);

    // Should not throw in node test environment
    saveMaraghehOperationalState({
      observationMode: 'celestial_calendar',
      astrolabeDriftPercent: 12,
    });
  });
});
