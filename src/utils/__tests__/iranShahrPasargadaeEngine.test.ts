/**
 * @file iranShahrPasargadaeEngine.test.ts
 * @description Unit tests for Pasargadae and Persian Garden engine
 * (Iran-Shahr Planet, Roadmap 3, Phase 9 — [جشنواره]).
 */

import { describe, it, expect } from 'vitest';
import {
  getInitialIranShahrSaveData,
  unlockIranShahrMonumentInSave,
} from '../iranShahrSaveEngine';
import { SHUSHTAR_MONUMENT_ID } from '../iranShahrShushtarEngine';
import { QANAT_MONUMENT_ID } from '../iranShahrQanatEngine';
import {
  PASARGADAE_GARDEN_PRESETS,
  PASARGADAE_MIN_EFFICIENCY_FLOOR,
  PASARGADAE_MONUMENT_ID,
  advancePasargadaeVitalityTick,
  applyPasargadaeGenerationGrowthBonus,
  applyPasargadaeMoraleBonus,
  computePasargadaeSerenityFactor,
  computePasargadaeSnapshot,
  computePasargadaeSnapshotInto,
  constructPasargadaeGarden,
  isPasargadaeConstructed,
  tendPasargadaeGarden,
  type PasargadaeSnapshot,
} from '../iranShahrPasargadaeEngine';

describe('IranShahrPasargadaeEngine (Roadmap 3, Phase 9 — [جشنواره])', () => {
  it('reports unconstructed state safely with zero bonuses and default pass-through', () => {
    const initial = getInitialIranShahrSaveData();
    expect(isPasargadaeConstructed(initial)).toBe(false);

    const snapshot = computePasargadaeSnapshot(initial);
    expect(snapshot.isConstructed).toBe(false);
    expect(snapshot.moraleBonus).toBe(0);
    expect(snapshot.generationGrowthBonusRatio).toBe(0);
    expect(snapshot.generationGrowthBonusPercent).toBe(0);
    expect(snapshot.efficiencyFactor).toBe(0);
    expect(snapshot.isVitalityLow).toBe(false);
    expect(snapshot.hasQanatGardenSynergy).toBe(false);
    expect(snapshot.hasParadiseTriadSynergy).toBe(false);
    expect(snapshot.centralPlateauFertilityBonus).toBe(0);
    expect(snapshot.culturalWisdomBonusRatio).toBe(0);
    expect(snapshot.serenityRadius).toBe(0);
    expect(snapshot.vitalityDeltaPerTick).toBe(0);

    expect(applyPasargadaeMoraleBonus(75, initial)).toBe(75);
    expect(applyPasargadaeGenerationGrowthBonus(10, initial)).toBe(10);
  });

  it('constructs Pasargadae atomically, deducts exact treasury cost (200g, 80e, 250s), and prevents duplicate or underfunded builds', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructPasargadaeGarden(initial);

    expect(built.ok).toBe(true);
    expect(built.reason).toBe('built');
    expect(isPasargadaeConstructed(built.nextSave)).toBe(true);
    expect(built.nextSave.gatheredPlunder.gold).toBe(initial.gatheredPlunder.gold - 200);
    expect(built.nextSave.gatheredPlunder.energy).toBe(initial.gatheredPlunder.energy - 80);
    expect(built.nextSave.gatheredPlunder.stone).toBe(initial.gatheredPlunder.stone - 250);

    // Input immutability
    expect(isPasargadaeConstructed(initial)).toBe(false);

    // Duplicate build prevention
    const duplicate = constructPasargadaeGarden(built.nextSave);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('already_built');

    // Insufficient funds
    const brokeSave = {
      ...initial,
      gatheredPlunder: { ...initial.gatheredPlunder, gold: 100, energy: 50, stone: 150 },
    };
    const underfunded = constructPasargadaeGarden(brokeSave);
    expect(underfunded.ok).toBe(false);
    expect(underfunded.reason).toBe('insufficient_resources');
  });

  it('preserves schemaVersion: 2 on serialization and deserialization', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructPasargadaeGarden(initial).nextSave;
    expect(built.schemaVersion).toBe(2);

    const serialized = JSON.stringify(built);
    const deserialized = JSON.parse(serialized);
    expect(deserialized.schemaVersion).toBe(2);
    expect(deserialized.unlockedMonuments[PASARGADAE_MONUMENT_ID]).toBe(true);
  });

  it('applies morale bonus and respects 100% cap and non-finite inputs', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructPasargadaeGarden(initial).nextSave;

    // In harmony_sanctuary mode (+12 morale at 100% vitality)
    expect(
      applyPasargadaeMoraleBonus(70, built, {
        gardenMode: 'harmony_sanctuary',
        gardenVitalityPercent: 100,
      }),
    ).toBe(82);

    // Capped at 100%
    expect(
      applyPasargadaeMoraleBonus(95, built, {
        gardenMode: 'harmony_sanctuary',
        gardenVitalityPercent: 100,
      }),
    ).toBe(100);

    // Non-finite guards
    expect(applyPasargadaeMoraleBonus(Number.NaN, built)).toBeGreaterThanOrEqual(12);
    expect(applyPasargadaeMoraleBonus(-20, built)).toBeGreaterThanOrEqual(12);
    expect(applyPasargadaeMoraleBonus(Number.POSITIVE_INFINITY, built)).toBe(100);
  });

  it('applies generation growth bonus properly with non-finite guards', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructPasargadaeGarden(initial).nextSave;

    // In harmony_sanctuary mode (+18% growth): 10 * 1.18 = 11.8 -> 12
    expect(
      applyPasargadaeGenerationGrowthBonus(10, built, {
        gardenMode: 'harmony_sanctuary',
        gardenVitalityPercent: 100,
      }),
    ).toBe(12);

    // In cypress_nursery mode (+28% growth): 50 * 1.28 = 64
    expect(
      applyPasargadaeGenerationGrowthBonus(50, built, {
        gardenMode: 'cypress_nursery',
        gardenVitalityPercent: 100,
      }),
    ).toBe(64);

    // Base growth 0 stays 0
    expect(applyPasargadaeGenerationGrowthBonus(0, built)).toBe(0);

    // Non-finite handling
    expect(applyPasargadaeGenerationGrowthBonus(Number.NaN, built)).toBe(0);
    expect(applyPasargadaeGenerationGrowthBonus(-15, built)).toBe(0);
  });

  it('compares trade-offs across all 3 garden management modes', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructPasargadaeGarden(initial).nextSave;

    const snapHarmony = computePasargadaeSnapshot(built, {
      gardenMode: 'harmony_sanctuary',
      gardenVitalityPercent: 100,
    });
    expect(snapHarmony.moraleBonus).toBe(12);
    expect(snapHarmony.generationGrowthBonusRatio).toBe(0.18);
    expect(snapHarmony.centralPlateauFertilityBonus).toBe(0.16);
    expect(snapHarmony.culturalWisdomBonusRatio).toBe(0);
    expect(snapHarmony.serenityRadius).toBe(175);
    expect(snapHarmony.vitalityDeltaPerTick).toBe(0);

    const snapBanquet = computePasargadaeSnapshot(built, {
      gardenMode: 'royal_banquet',
      gardenVitalityPercent: 100,
    });
    expect(snapBanquet.moraleBonus).toBe(20);
    expect(snapBanquet.generationGrowthBonusRatio).toBe(0.12);
    expect(snapBanquet.centralPlateauFertilityBonus).toBe(0);
    expect(snapBanquet.culturalWisdomBonusRatio).toBe(0.10);
    expect(snapBanquet.serenityRadius).toBe(210);
    expect(snapBanquet.vitalityDeltaPerTick).toBe(-3);

    const snapNursery = computePasargadaeSnapshot(built, {
      gardenMode: 'cypress_nursery',
      gardenVitalityPercent: 100,
    });
    expect(snapNursery.moraleBonus).toBe(8);
    expect(snapNursery.generationGrowthBonusRatio).toBe(0.28);
    expect(snapNursery.centralPlateauFertilityBonus).toBe(0.26);
    expect(snapNursery.culturalWisdomBonusRatio).toBe(0);
    expect(snapNursery.serenityRadius).toBe(160);
    expect(snapNursery.vitalityDeltaPerTick).toBe(4);
  });

  it('manages garden vitality degradation and restoration without soft-locking', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructPasargadaeGarden(initial).nextSave;

    // At 100% vitality: efficiency is 1.0
    const full = computePasargadaeSnapshot(built, {
      gardenMode: 'harmony_sanctuary',
      gardenVitalityPercent: 100,
    });
    expect(full.efficiencyFactor).toBe(1.0);

    // At 50% vitality: efficiency is 0.8
    const half = computePasargadaeSnapshot(built, {
      gardenMode: 'harmony_sanctuary',
      gardenVitalityPercent: 50,
    });
    expect(half.efficiencyFactor).toBe(0.8);
    expect(half.isVitalityLow).toBe(false);

    // At 0% vitality: efficiency never drops below floor (0.6)
    const empty = computePasargadaeSnapshot(built, {
      gardenMode: 'harmony_sanctuary',
      gardenVitalityPercent: 0,
    });
    expect(empty.efficiencyFactor).toBe(PASARGADAE_MIN_EFFICIENCY_FLOOR);
    expect(empty.isVitalityLow).toBe(true);

    // Tend garden restores vitality to 100%
    const restored = tendPasargadaeGarden({
      gardenMode: 'harmony_sanctuary',
      gardenVitalityPercent: 20,
    });
    expect(restored.gardenVitalityPercent).toBe(100);

    // advancePasargadaeVitalityTick:
    const tickBanquet = advancePasargadaeVitalityTick(
      { gardenMode: 'royal_banquet', gardenVitalityPercent: 80 },
      built,
    );
    expect(tickBanquet.gardenVitalityPercent).toBe(77); // -3%

    const tickNursery = advancePasargadaeVitalityTick(
      { gardenMode: 'cypress_nursery', gardenVitalityPercent: 80 },
      built,
    );
    expect(tickNursery.gardenVitalityPercent).toBe(84); // +4%

    const tickHarmony = advancePasargadaeVitalityTick(
      { gardenMode: 'harmony_sanctuary', gardenVitalityPercent: 80 },
      built,
    );
    expect(tickHarmony.gardenVitalityPercent).toBe(80); // 0%
  });

  it('activates dual synergy (Qanat + Pasargadae) and triad synergy (Shushtar + Qanat + Pasargadae)', () => {
    const initial = getInitialIranShahrSaveData();
    const withPasargadae = unlockIranShahrMonumentInSave(initial, PASARGADAE_MONUMENT_ID);

    // Only Pasargadae: no synergies
    const snapSolo = computePasargadaeSnapshot(withPasargadae, {
      gardenMode: 'harmony_sanctuary',
      gardenVitalityPercent: 100,
    });
    expect(snapSolo.hasQanatGardenSynergy).toBe(false);
    expect(snapSolo.hasParadiseTriadSynergy).toBe(false);
    expect(snapSolo.moraleBonus).toBe(12);
    expect(snapSolo.generationGrowthBonusRatio).toBe(0.18);

    // Dual synergy: Qanat + Pasargadae (+5 morale, +6% growth)
    const withDual = unlockIranShahrMonumentInSave(withPasargadae, QANAT_MONUMENT_ID);
    const snapDual = computePasargadaeSnapshot(withDual, {
      gardenMode: 'harmony_sanctuary',
      gardenVitalityPercent: 100,
    });
    expect(snapDual.hasQanatGardenSynergy).toBe(true);
    expect(snapDual.hasParadiseTriadSynergy).toBe(false);
    expect(snapDual.moraleBonus).toBe(17); // 12 + 5
    expect(snapDual.generationGrowthBonusRatio).toBe(0.24); // 0.18 + 0.06

    // Triad synergy: Shushtar + Qanat + Pasargadae (+4 morale more, and immunity from vitality drop)
    const withTriad = unlockIranShahrMonumentInSave(withDual, SHUSHTAR_MONUMENT_ID);
    const snapTriad = computePasargadaeSnapshot(withTriad, {
      gardenMode: 'royal_banquet',
      gardenVitalityPercent: 100,
    });
    expect(snapTriad.hasQanatGardenSynergy).toBe(true);
    expect(snapTriad.hasParadiseTriadSynergy).toBe(true);
    // royal_banquet base morale 20 + 5 (qanat) + 4 (triad) = 29
    expect(snapTriad.moraleBonus).toBe(29);
    // Immunity from vitality drop in royal_banquet:
    expect(snapTriad.vitalityDeltaPerTick).toBe(0);

    const advancedTriadTick = advancePasargadaeVitalityTick(
      { gardenMode: 'royal_banquet', gardenVitalityPercent: 90 },
      withTriad,
    );
    expect(advancedTriadTick.gardenVitalityPercent).toBe(90); // Preserved without dropping!
  });

  it('computes serenity factor with radial falloff and NaN immunity', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructPasargadaeGarden(initial).nextSave;
    const snapshot = computePasargadaeSnapshot(built, {
      gardenMode: 'harmony_sanctuary',
      gardenVitalityPercent: 100,
    });

    const gardenX = -145;
    const gardenZ = -155;

    // At exact center
    const centerFactor = computePasargadaeSerenityFactor(gardenX, gardenZ, gardenX, gardenZ, snapshot);
    expect(centerFactor).toBe(1.0);

    // At 50% radius distance (radius = 175, dist = 87.5)
    const halfFactor = computePasargadaeSerenityFactor(gardenX + 87.5, gardenZ, gardenX, gardenZ, snapshot);
    expect(halfFactor).toBeCloseTo(0.5, 1);

    // Outside radius (dist >= 175)
    const outsideFactor = computePasargadaeSerenityFactor(gardenX + 180, gardenZ, gardenX, gardenZ, snapshot);
    expect(outsideFactor).toBe(0);

    // Non-finite guards
    expect(computePasargadaeSerenityFactor(Number.NaN, gardenZ, gardenX, gardenZ, snapshot)).toBe(0);
    expect(computePasargadaeSerenityFactor(gardenX, Number.POSITIVE_INFINITY, gardenX, gardenZ, snapshot)).toBe(0);
    expect(computePasargadaeSerenityFactor(gardenX, gardenZ, Number.NaN, gardenZ, snapshot)).toBe(0);

    // When unconstructed
    const unbuiltSnap = computePasargadaeSnapshot(initial);
    expect(computePasargadaeSerenityFactor(gardenX, gardenZ, gardenX, gardenZ, unbuiltSnap)).toBe(0);
  });

  it('computePasargadaeSnapshotInto is zero-allocation and mutates pre-allocated output object', () => {
    const initial = getInitialIranShahrSaveData();
    const built = constructPasargadaeGarden(initial).nextSave;

    const out: PasargadaeSnapshot = {
      isConstructed: false,
      gardenMode: 'harmony_sanctuary',
      gardenVitalityPercent: 0,
      isVitalityLow: false,
      efficiencyFactor: 0,
      hasQanatGardenSynergy: false,
      hasParadiseTriadSynergy: false,
      moraleBonus: 0,
      generationGrowthBonusRatio: 0,
      generationGrowthBonusPercent: 0,
      centralPlateauFertilityBonus: 0,
      culturalWisdomBonusRatio: 0,
      serenityRadius: 0,
      vitalityDeltaPerTick: 0,
    };

    const returned = computePasargadaeSnapshotInto(out, built, {
      gardenMode: 'harmony_sanctuary',
      gardenVitalityPercent: 100,
    });

    expect(returned).toBe(out); // Exact same object reference (zero allocation)
    expect(out.isConstructed).toBe(true);
    expect(out.moraleBonus).toBe(12);
  });

  it('PASARGADAE_MONUMENT_ID is pasargadae_garden', () => {
    expect(PASARGADAE_MONUMENT_ID).toBe('pasargadae_garden');
  });
});
