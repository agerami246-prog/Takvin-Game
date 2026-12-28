/**
 * @file iranShahrArgBamEngine.test.ts
 * @description Unit tests for Phase 16 Arg-e Bam (Bam Citadel) engine, zero-allocation snapshot,
 * defense/garrison/caravan bonuses, erosion ticking, kahgel repair, and multi-monument synergies.
 */

import { describe, it, expect } from 'vitest';
import {
  ARG_BAM_MONUMENT_ID,
  ARG_BAM_MODE_PRESETS,
  ARG_BAM_MIN_EFFICIENCY_FLOOR,
  ARG_BAM_RESTORATION_THRESHOLD_PERCENT,
  ARG_BAM_MAX_CRISIS_DAMAGE_REDUCTION_RATIO,
  computeArgBamSnapshot,
  computeArgBamSnapshotInto,
  constructArgBam,
  advanceArgBamErosionTick,
  repairArgBamKahgel,
  sanitizeArgBamOperationalState,
  loadArgBamOperationalState,
  saveArgBamOperationalState,
  applyArgBamFortificationBonus,
  applyArgBamGarrisonResilienceBonus,
  applyArgBamCaravanGoldBonus,
  applyArgBamRaidDamageReduction,
  applyArgBamMoraleBonus,
  type ArgBamSnapshot,
} from '../iranShahrArgBamEngine';
import { QANAT_MONUMENT_ID } from '../iranShahrQanatEngine';
import { CHOGHA_ZANBIL_MONUMENT_ID } from '../iranShahrChoghaZanbilEngine';
import { WINDCATCHERS_MONUMENT_ID } from '../iranShahrWindcatchersEngine';
import { ICEHOUSE_MONUMENT_ID } from '../iranShahrIcehouseEngine';
import {
  getInitialIranShahrSaveData,
  unlockIranShahrMonumentInSave,
} from '../iranShahrSaveEngine';

function buildFundedInitialSave() {
  const base = getInitialIranShahrSaveData();
  return {
    ...base,
    gatheredPlunder: {
      ...base.gatheredPlunder,
      gold: 5000,
      energy: 5000,
      stone: 5000,
      wood: 5000,
      gems: 500,
    },
  };
}

describe('iranShahrArgBamEngine', () => {
  it('identifies unconstructed vs constructed state correctly', () => {
    const freshSave = buildFundedInitialSave();
    const snapUnconstructed = computeArgBamSnapshot(freshSave);
    expect(snapUnconstructed.isConstructed).toBe(false);
    expect(snapUnconstructed.fortificationBonusPercent).toBe(0);
    expect(snapUnconstructed.garrisonResiliencePercent).toBe(0);

    const res = constructArgBam(freshSave);
    expect(res.ok).toBe(true);
    const snapConstructed = computeArgBamSnapshot(res.nextSave);
    expect(snapConstructed.isConstructed).toBe(true);
    expect(snapConstructed.fortificationBonusPercent).toBe(32); // clay_ramparts preset
    expect(snapConstructed.garrisonResiliencePercent).toBe(18);
    expect(snapConstructed.caravanGoldBonusPercent).toBe(10);
  });

  it('manages kahgel erosion, >= 65% restoration threshold, 0.6 efficiency floor, and repair', () => {
    const built = constructArgBam(buildFundedInitialSave()).nextSave;
    const afterTick = advanceArgBamErosionTick(
      { citadelMode: 'clay_ramparts', kahgelErosionPercent: 60 },
      built,
    );
    expect(afterTick.kahgelErosionPercent).toBe(62); // 60 + 2
    const warningSnap = computeArgBamSnapshot(built, afterTick);
    expect(ARG_BAM_RESTORATION_THRESHOLD_PERCENT).toBe(65);
    expect(warningSnap.needsKahgelRepair).toBe(false);

    const hitThresholdTick = advanceArgBamErosionTick(
      { citadelMode: 'clay_ramparts', kahgelErosionPercent: 64 },
      built,
    );
    expect(hitThresholdTick.kahgelErosionPercent).toBe(66);
    expect(computeArgBamSnapshot(built, hitThresholdTick).needsKahgelRepair).toBe(true);

    // Archive / caravan mode has 0%/tick erosion
    const archiveTick = advanceArgBamErosionTick(
      { citadelMode: 'caravan_citadel', kahgelErosionPercent: 20 },
      built,
    );
    expect(archiveTick.kahgelErosionPercent).toBe(20);

    // At 100% erosion: efficiency floored at 0.6 (never soft-locked to 0)
    const maxedSnap = computeArgBamSnapshot(built, {
      citadelMode: 'clay_ramparts',
      kahgelErosionPercent: 100,
    });
    expect(maxedSnap.efficiencyFactor).toBe(ARG_BAM_MIN_EFFICIENCY_FLOOR);
    expect(maxedSnap.efficiencyFactor).toBe(0.6);
    expect(maxedSnap.fortificationBonusRatio).toBe(Number((0.32 * 0.6).toFixed(3)));

    const repaired = repairArgBamKahgel(hitThresholdTick);
    expect(repaired.kahgelErosionPercent).toBe(0);
    expect(repaired.citadelMode).toBe('clay_ramparts');
    expect(computeArgBamSnapshot(built, repaired).needsKahgelRepair).toBe(false);
  });

  it('activates Oasis Fortress (Qanat + Arg Bam), Twin Fortress (Chogha Zanbil + Arg Bam), and Desert Citadel Triad (Windcatchers + Icehouse + Arg Bam) synergies with 60% damage reduction cap', () => {
    const base = constructArgBam(buildFundedInitialSave()).nextSave;

    // 1. Oasis Fortress Synergy: Qanat + Arg Bam
    const withQanat = unlockIranShahrMonumentInSave(base, QANAT_MONUMENT_ID);
    const oasisSnap = computeArgBamSnapshot(withQanat, {
      citadelMode: 'clay_ramparts',
      kahgelErosionPercent: 0,
    });
    expect(oasisSnap.hasOasisFortressSynergy).toBe(true);
    expect(oasisSnap.hasTwinFortressSynergy).toBe(false);
    expect(oasisSnap.hasDesertCitadelTriadSynergy).toBe(false);
    expect(oasisSnap.kahgelErosionRatePerTick).toBe(1); // 2 / 2 (halved erosion)

    const tickedOasis = advanceArgBamErosionTick(
      { citadelMode: 'clay_ramparts', kahgelErosionPercent: 10 },
      withQanat,
    );
    expect(tickedOasis.kahgelErosionPercent).toBe(11); // 10 + 1

    // 2. Twin Fortress Synergy: Chogha Zanbil + Arg Bam
    const withChogha = unlockIranShahrMonumentInSave(base, CHOGHA_ZANBIL_MONUMENT_ID);
    const twinSnap = computeArgBamSnapshot(withChogha, {
      citadelMode: 'garrison_bastion',
      kahgelErosionPercent: 0,
    });
    expect(twinSnap.hasTwinFortressSynergy).toBe(true);
    expect(twinSnap.raidDamageReductionPercent).toBe(30); // 18% + 12%
    expect(twinSnap.raidDamageReductionRatio).toBeLessThanOrEqual(
      ARG_BAM_MAX_CRISIS_DAMAGE_REDUCTION_RATIO,
    );

    // 3. Desert Citadel Triad: Windcatchers + Icehouse + Arg Bam
    const triadSave = unlockIranShahrMonumentInSave(
      unlockIranShahrMonumentInSave(base, WINDCATCHERS_MONUMENT_ID),
      ICEHOUSE_MONUMENT_ID,
    );
    const triadSnap = computeArgBamSnapshot(triadSave, {
      citadelMode: 'clay_ramparts',
      kahgelErosionPercent: 0,
    });
    expect(triadSnap.hasDesertCitadelTriadSynergy).toBe(true);
    expect(triadSnap.garrisonResiliencePercent).toBe(33); // 18% + 15%
    expect(triadSnap.moraleBonus).toBe(6); // 0 + 6
  });

  it('guards against NaN, Infinity, negative, and malformed operational inputs safely', () => {
    const built = constructArgBam(buildFundedInitialSave()).nextSave;
    const clean = sanitizeArgBamOperationalState({
      citadelMode: 'invalid_mode' as unknown,
      kahgelErosionPercent: Number.NaN,
    });
    expect(clean).toEqual({
      citadelMode: 'clay_ramparts',
      kahgelErosionPercent: 0,
    });

    const clampedInf = sanitizeArgBamOperationalState({
      citadelMode: 'garrison_bastion',
      kahgelErosionPercent: Number.POSITIVE_INFINITY,
    });
    expect(clampedInf.kahgelErosionPercent).toBe(100);

    expect(applyArgBamFortificationBonus(Number.NaN, built)).toBe(0);
    expect(applyArgBamFortificationBonus(-50, built)).toBe(0);
    expect(Number.isFinite(applyArgBamFortificationBonus(Number.POSITIVE_INFINITY, built))).toBe(true);

    expect(applyArgBamGarrisonResilienceBonus(Number.NaN, built)).toBe(0);
    expect(applyArgBamCaravanGoldBonus(Number.NaN, built)).toBe(0);
    expect(applyArgBamRaidDamageReduction(Number.NaN, built)).toBe(0);
    expect(applyArgBamMoraleBonus(Number.NaN, built)).toBe(75);
    expect(applyArgBamMoraleBonus(Number.POSITIVE_INFINITY, built)).toBe(100);
  });

  it('performs zero-allocation mutation in computeArgBamSnapshotInto', () => {
    const built = constructArgBam(buildFundedInitialSave()).nextSave;
    const preAllocated: ArgBamSnapshot = {
      isConstructed: false,
      citadelMode: 'clay_ramparts',
      kahgelErosionPercent: 0,
      needsKahgelRepair: false,
      efficiencyFactor: 0,
      hasOasisFortressSynergy: false,
      hasTwinFortressSynergy: false,
      hasDesertCitadelTriadSynergy: false,
      fortificationBonusRatio: 0,
      fortificationBonusPercent: 0,
      garrisonResilienceRatio: 0,
      garrisonResiliencePercent: 0,
      caravanGoldBonusRatio: 0,
      caravanGoldBonusPercent: 0,
      raidDamageReductionRatio: 0,
      raidDamageReductionPercent: 0,
      moraleBonus: 0,
      kahgelErosionRatePerTick: 0,
    };
    const returned = computeArgBamSnapshotInto(preAllocated, built, {
      citadelMode: 'garrison_bastion',
      kahgelErosionPercent: 0,
    });
    expect(returned).toBe(preAllocated);
    expect(preAllocated.isConstructed).toBe(true);
    expect(preAllocated.fortificationBonusPercent).toBe(45); // garrison_bastion preset
    expect(preAllocated.garrisonResiliencePercent).toBe(30);
  });

  it('safely loads and saves operational state when localStorage is unavailable', () => {
    const loadedDefault = loadArgBamOperationalState();
    expect(loadedDefault.citadelMode).toBe('clay_ramparts');
    expect(loadedDefault.kahgelErosionPercent).toBe(0);
    saveArgBamOperationalState({
      citadelMode: 'garrison_bastion',
      kahgelErosionPercent: 12,
    });
  });
});
