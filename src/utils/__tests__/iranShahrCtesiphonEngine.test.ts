import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getIranShahrMonumentById } from '../iranplanetRegistry';
import {
  getInitialIranShahrSaveData,
  type IranShahrSaveData,
} from '../iranShahrSaveEngine';
import {
  CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE,
  CTESIPHON_ARCH_MAX_EDICT_COST_DISCOUNT_RATIO,
  CTESIPHON_ARCH_MAX_EDICT_IMPACT_BONUS_RATIO,
  CTESIPHON_ARCH_MAX_MORALE_SCORE,
  CTESIPHON_ARCH_MIN_EFFICIENCY_FLOOR,
  CTESIPHON_ARCH_MODE_PRESETS,
  CTESIPHON_ARCH_MONUMENT_ID,
  CTESIPHON_ARCH_REINFORCE_THRESHOLD_PERCENT,
  CTESIPHON_ARCH_STORAGE_KEY,
  advanceCtesiphonWearTick,
  applyCtesiphonCrisisMoraleShield,
  applyCtesiphonEdictCostDiscount,
  applyCtesiphonEdictImpactBonus,
  applyCtesiphonJusticeMoraleBonus,
  applyCtesiphonWisdomBonus,
  computeCtesiphonSnapshot,
  computeCtesiphonSnapshotInto,
  constructCtesiphonArch,
  getCtesiphonArchStorageKey,
  isCtesiphonArchConstructed,
  isCtesiphonArchMode,
  loadCtesiphonOperationalState,
  reinforceCtesiphonVault,
  sanitizeCtesiphonOperationalState,
  saveCtesiphonOperationalState,
  type CtesiphonArchSnapshot,
} from '../iranShahrCtesiphonEngine';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  clearIranShahrStorageForSaveId,
  collectIranShahrGameSaveBundle,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
} from '../iranShahrBundleEngine';
import { ADUR_GUSHNASP_MONUMENT_ID } from '../iranShahrAdurGushnaspEngine';
import { PERSEPOLIS_MONUMENT_ID } from '../iranShahrPersepolisEngine';
import { GUNDISHAPUR_MONUMENT_ID } from '../iranShahrGundishapurEngine';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function createRichSave(overrides?: Partial<IranShahrSaveData>): IranShahrSaveData {
  const base = getInitialIranShahrSaveData();
  return {
    ...base,
    gatheredPlunder: {
      ...base.gatheredPlunder,
      gold: 2500,
      energy: 1500,
      stone: 3000,
    },
    unlockedMonuments: { ...base.unlockedMonuments },
    ...overrides,
  };
}

describe('iranShahrCtesiphonEngine (Phase 22 — Wave 4: Ancient Ritual & Culture, 102/200)', () => {
  beforeEach(() => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage,
      dispatchEvent: vi.fn(),
    });
  });

  it('matches exact registry ID and baseCost (gold 450, energy 220, stone 750)', () => {
    const spec = getIranShahrMonumentById(CTESIPHON_ARCH_MONUMENT_ID);
    expect(spec).toBeDefined();
    expect(spec?.id).toBe('ctesiphon_arch');
    expect(spec?.category).toBe('governance');
    expect(spec?.festivalPriority).toBe(true);
    expect(spec?.baseCost).toEqual({ gold: 450, energy: 220, stone: 750 });
  });

  it('returns inactive zeroed snapshot and leaves values untouched before construction', () => {
    const save = createRichSave();
    const snap = computeCtesiphonSnapshot(save, {
      archMode: 'imperial_council_decree',
      vaultWearPercent: 85,
    });

    expect(isCtesiphonArchConstructed(save)).toBe(false);
    expect(snap.isConstructed).toBe(false);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.vaultWearPercent).toBe(0);
    expect(snap.needsVaultReinforcement).toBe(false);
    expect(snap.edictImpactBonusRatio).toBe(0);
    expect(snap.edictCostDiscountRatio).toBe(0);
    expect(snap.governanceStabilityRatio).toBe(0);
    expect(snap.justiceMoraleBonusPoints).toBe(0);
    expect(snap.councilWisdomBonusRatio).toBe(0);
    expect(snap.crisisMoraleShieldRatio).toBe(0);
    expect(snap.hasSassanianEmpireSynergy).toBe(false);
    expect(snap.hasRoyalDiplomacySynergy).toBe(false);
    expect(snap.hasJustScholarsSynergy).toBe(false);

    expect(applyCtesiphonEdictImpactBonus(100, save)).toBe(100);
    expect(applyCtesiphonEdictCostDiscount(200, save)).toBe(200);
    expect(applyCtesiphonJusticeMoraleBonus(70, save)).toBe(70);
    expect(applyCtesiphonWisdomBonus(50, save)).toBe(50);
    expect(applyCtesiphonCrisisMoraleShield(25, save)).toBe(25);
  });

  it('constructs atomically, rejects insufficient resources, and blocks duplicate construction', () => {
    const poorSave = createRichSave({
      gatheredPlunder: { gold: 449, energy: 220, stone: 750, rareRelics: [] },
    });
    const failed = constructCtesiphonArch(poorSave);
    expect(failed.ok).toBe(false);
    expect(failed.reason).toBe('insufficient_resources');
    expect(poorSave.gatheredPlunder.gold).toBe(449);
    expect(isCtesiphonArchConstructed(failed.nextSave)).toBe(false);

    const richSave = createRichSave({
      gatheredPlunder: { gold: 600, energy: 400, stone: 900, rareRelics: [] },
    });
    const built = constructCtesiphonArch(richSave);
    expect(built.ok).toBe(true);
    expect(isCtesiphonArchConstructed(built.nextSave)).toBe(true);
    expect(built.nextSave.gatheredPlunder.gold).toBe(150);
    expect(built.nextSave.gatheredPlunder.energy).toBe(180);
    expect(built.nextSave.gatheredPlunder.stone).toBe(150);
    expect(built.nextSave.schemaVersion).toBe(2);
    // Original save remains immutable
    expect(richSave.gatheredPlunder.gold).toBe(600);
    expect(isCtesiphonArchConstructed(richSave)).toBe(false);

    const duplicate = constructCtesiphonArch(built.nextSave);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('already_built');
    expect(duplicate.nextSave.gatheredPlunder.gold).toBe(150);
  });

  it('compares tactical trade-offs accurately across all 3 operational modes', () => {
    const built = constructCtesiphonArch(createRichSave()).nextSave;

    const justice = computeCtesiphonSnapshot(built, {
      archMode: 'chain_of_justice',
      vaultWearPercent: 0,
    });
    const imperial = computeCtesiphonSnapshot(built, {
      archMode: 'imperial_council_decree',
      vaultWearPercent: 0,
    });
    const wisdom = computeCtesiphonSnapshot(built, {
      archMode: 'covenant_of_wisdom',
      vaultWearPercent: 0,
    });

    // Chain of Justice (balanced)
    expect(justice.edictImpactBonusPercent).toBe(55);
    expect(justice.governanceStabilityPercent).toBe(22);
    expect(justice.justiceMoraleBonusPoints).toBe(8);
    expect(justice.edictCostDiscountPercent).toBe(0);
    expect(justice.councilWisdomBonusPercent).toBe(0);
    expect(justice.vaultWearRatePerTick).toBe(2);

    // Imperial Council Decree doubles edict impact (+100%) and discounts edict cost (-28%), faster wear (+5)
    expect(imperial.edictImpactBonusPercent).toBe(100);
    expect(imperial.edictCostDiscountPercent).toBe(28);
    expect(imperial.governanceStabilityPercent).toBe(14);
    expect(imperial.justiceMoraleBonusPoints).toBe(0);
    expect(imperial.vaultWearRatePerTick).toBe(5);
    expect(imperial.edictImpactBonusRatio).toBeGreaterThan(justice.edictImpactBonusRatio);
    expect(imperial.edictCostDiscountRatio).toBeGreaterThan(justice.edictCostDiscountRatio);
    expect(imperial.governanceStabilityRatio).toBeLessThan(justice.governanceStabilityRatio);
    expect(imperial.vaultWearRatePerTick).toBeGreaterThan(justice.vaultWearRatePerTick);

    // Covenant of Wisdom grants wisdom (+18%), crisis morale shield (-20%), zero wear
    expect(wisdom.edictImpactBonusPercent).toBe(40);
    expect(wisdom.councilWisdomBonusPercent).toBe(18);
    expect(wisdom.crisisMoraleShieldPercent).toBe(20);
    expect(wisdom.vaultWearRatePerTick).toBe(0);
    expect(wisdom.councilWisdomBonusRatio).toBeGreaterThan(justice.councilWisdomBonusRatio);

    // Apply helpers reflect mode bonuses & caps
    expect(
      applyCtesiphonEdictImpactBonus(100, built, {
        archMode: 'imperial_council_decree',
        vaultWearPercent: 0,
      }),
    ).toBe(200);
    expect(
      applyCtesiphonEdictCostDiscount(100, built, {
        archMode: 'imperial_council_decree',
        vaultWearPercent: 0,
      }),
    ).toBe(72);
    // Logical cost floor of 1 for positive base cost >= 1
    expect(
      applyCtesiphonEdictCostDiscount(1, built, {
        archMode: 'imperial_council_decree',
        vaultWearPercent: 0,
      }),
    ).toBe(1);
    expect(
      applyCtesiphonJusticeMoraleBonus(80, built, {
        archMode: 'chain_of_justice',
        vaultWearPercent: 0,
      }),
    ).toBe(88);
    // Morale capped at 100
    expect(
      applyCtesiphonJusticeMoraleBonus(97, built, {
        archMode: 'chain_of_justice',
        vaultWearPercent: 0,
      }),
    ).toBe(CTESIPHON_ARCH_MAX_MORALE_SCORE);
    expect(
      applyCtesiphonWisdomBonus(100, built, {
        archMode: 'covenant_of_wisdom',
        vaultWearPercent: 0,
      }),
    ).toBe(118);
    expect(
      applyCtesiphonCrisisMoraleShield(25, built, {
        archMode: 'covenant_of_wisdom',
        vaultWearPercent: 0,
      }),
    ).toBe(20);
  });

  it('manages vault wear, reinforcement threshold (>=65%), soft-lock efficiency floor (>=0.6), and reinforcement reset', () => {
    const built = constructCtesiphonArch(createRichSave()).nextSave;

    const belowThreshold = computeCtesiphonSnapshot(built, {
      archMode: 'chain_of_justice',
      vaultWearPercent: CTESIPHON_ARCH_REINFORCE_THRESHOLD_PERCENT - 0.1,
    });
    expect(belowThreshold.needsVaultReinforcement).toBe(false);

    const atThreshold = computeCtesiphonSnapshot(built, {
      archMode: 'chain_of_justice',
      vaultWearPercent: CTESIPHON_ARCH_REINFORCE_THRESHOLD_PERCENT,
    });
    expect(atThreshold.needsVaultReinforcement).toBe(true);
    expect(atThreshold.efficiencyFactor).toBeCloseTo(0.74, 3);

    const maxWorn = computeCtesiphonSnapshot(built, {
      archMode: 'imperial_council_decree',
      vaultWearPercent: 100,
    });
    expect(maxWorn.needsVaultReinforcement).toBe(true);
    expect(maxWorn.efficiencyFactor).toBe(CTESIPHON_ARCH_MIN_EFFICIENCY_FLOOR);
    // Still delivers strong bonuses at 0.6 floor (never soft-locked)
    expect(maxWorn.edictImpactBonusRatio).toBeCloseTo(0.6, 3);
    expect(maxWorn.edictCostDiscountRatio).toBeCloseTo(0.168, 3);

    const reinforced = reinforceCtesiphonVault({
      archMode: 'imperial_council_decree',
      vaultWearPercent: 89,
    });
    expect(reinforced).toEqual({
      archMode: 'imperial_council_decree',
      vaultWearPercent: 0,
    });

    // Tick advancement clamps at 100 and leaves covenant_of_wisdom at 0 wear delta
    const afterImperialTick = advanceCtesiphonWearTick(
      { archMode: 'imperial_council_decree', vaultWearPercent: 98 },
      built,
    );
    expect(afterImperialTick.vaultWearPercent).toBe(100);

    const afterWisdomTick = advanceCtesiphonWearTick(
      { archMode: 'covenant_of_wisdom', vaultWearPercent: 30 },
      built,
    );
    expect(afterWisdomTick.vaultWearPercent).toBe(30);
  });

  it('activates all 3 monument synergies (Adur Gushnasp, Persepolis, Gundishapur) with caps and halved wear rate', () => {
    const baseSave = constructCtesiphonArch(createRichSave()).nextSave;

    // 1. Adur Gushnasp + Ctesiphon -> Sassanian Empire (+20% edict impact capped at 135%, halved wear)
    const withAdur: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [ADUR_GUSHNASP_MONUMENT_ID]: true,
      },
    };
    const adurSnap = computeCtesiphonSnapshot(withAdur, {
      archMode: 'imperial_council_decree',
      vaultWearPercent: 0,
    });
    expect(adurSnap.hasSassanianEmpireSynergy).toBe(true);
    expect(adurSnap.hasRoyalDiplomacySynergy).toBe(false);
    expect(adurSnap.hasJustScholarsSynergy).toBe(false);
    expect(adurSnap.edictImpactBonusPercent).toBe(120); // 100 + 20 <= 135 cap
    expect(adurSnap.edictImpactBonusRatio).toBeLessThanOrEqual(
      CTESIPHON_ARCH_MAX_EDICT_IMPACT_BONUS_RATIO,
    );
    expect(adurSnap.vaultWearRatePerTick).toBe(2.5); // halved from 5
    const nextAdurWear = advanceCtesiphonWearTick(
      { archMode: 'imperial_council_decree', vaultWearPercent: 10 },
      withAdur,
    );
    expect(nextAdurWear.vaultWearPercent).toBe(12.5);

    // 2. Persepolis + Ctesiphon -> Royal Diplomacy (+18% stability, +12% edict cost discount capped at 45%)
    const withPersepolis: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [PERSEPOLIS_MONUMENT_ID]: true,
      },
    };
    const persSnap = computeCtesiphonSnapshot(withPersepolis, {
      archMode: 'imperial_council_decree',
      vaultWearPercent: 0,
    });
    expect(persSnap.hasRoyalDiplomacySynergy).toBe(true);
    expect(persSnap.governanceStabilityPercent).toBe(32); // 14 + 18
    expect(persSnap.edictCostDiscountPercent).toBe(40); // 28 + 12 <= 45 cap
    expect(persSnap.edictCostDiscountRatio).toBeLessThanOrEqual(
      CTESIPHON_ARCH_MAX_EDICT_COST_DISCOUNT_RATIO,
    );

    // 3. Gundishapur + Ctesiphon -> Just Scholars (+16% wisdom, +6 justice morale points capped at 100)
    const withGundishapur: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [GUNDISHAPUR_MONUMENT_ID]: true,
      },
    };
    const gundiSnap = computeCtesiphonSnapshot(withGundishapur, {
      archMode: 'chain_of_justice',
      vaultWearPercent: 0,
    });
    expect(gundiSnap.hasJustScholarsSynergy).toBe(true);
    expect(gundiSnap.councilWisdomBonusPercent).toBe(16); // 0 + 16
    expect(gundiSnap.justiceMoraleBonusPoints).toBe(14); // 8 + 6
    expect(
      applyCtesiphonJusticeMoraleBonus(90, withGundishapur, {
        archMode: 'chain_of_justice',
        vaultWearPercent: 0,
      }),
    ).toBe(CTESIPHON_ARCH_MAX_MORALE_SCORE);

    // Combined triple synergy
    const allThree: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [ADUR_GUSHNASP_MONUMENT_ID]: true,
        [PERSEPOLIS_MONUMENT_ID]: true,
        [GUNDISHAPUR_MONUMENT_ID]: true,
      },
    };
    const triSnap = computeCtesiphonSnapshot(allThree, {
      archMode: 'imperial_council_decree',
      vaultWearPercent: 0,
    });
    expect(triSnap.hasSassanianEmpireSynergy).toBe(true);
    expect(triSnap.hasRoyalDiplomacySynergy).toBe(true);
    expect(triSnap.hasJustScholarsSynergy).toBe(true);
    expect(triSnap.edictImpactBonusPercent).toBe(120);
    expect(triSnap.edictCostDiscountPercent).toBe(40);
    expect(triSnap.governanceStabilityPercent).toBe(32);
    expect(triSnap.councilWisdomBonusPercent).toBe(16);
    expect(triSnap.justiceMoraleBonusPoints).toBe(6);
    expect(triSnap.vaultWearRatePerTick).toBe(2.5);
  });

  it('isolates saveId-scoped storage and integrates with iranShahrBundleEngine cloud backup & cleanup', () => {
    expect(IRANSHAHR_ALL_BASE_STORAGE_KEYS).toContain(CTESIPHON_ARCH_STORAGE_KEY);
    expect(getCtesiphonArchStorageKey('save_alpha')).not.toBe(
      getCtesiphonArchStorageKey('save_beta'),
    );

    if (typeof window !== 'undefined' && window.localStorage) {
      saveCtesiphonOperationalState(
        { archMode: 'imperial_council_decree', vaultWearPercent: 35 },
        'save_alpha',
      );
      saveCtesiphonOperationalState(
        { archMode: 'covenant_of_wisdom', vaultWearPercent: 10 },
        'save_beta',
      );

      expect(loadCtesiphonOperationalState('save_alpha')).toEqual({
        archMode: 'imperial_council_decree',
        vaultWearPercent: 35,
      });
      expect(loadCtesiphonOperationalState('save_beta')).toEqual({
        archMode: 'covenant_of_wisdom',
        vaultWearPercent: 10,
      });

      const bundle = collectIranShahrGameSaveBundle('save_alpha');
      expect(bundle?.ctesiphonArch).toEqual({
        archMode: 'imperial_council_decree',
        vaultWearPercent: 35,
      });

      const sanitizedBundle = sanitizeIranShahrGameSaveBundle({
        save: createRichSave(),
        ctesiphonArch: { archMode: 'bogus_mode', vaultWearPercent: 999 },
      });
      expect(sanitizedBundle?.ctesiphonArch).toEqual({
        archMode: 'chain_of_justice',
        vaultWearPercent: 100,
      });

      clearIranShahrStorageForSaveId('save_alpha');
      expect(loadCtesiphonOperationalState('save_alpha')).toEqual(
        CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE,
      );
      // save_beta remains completely isolated
      expect(loadCtesiphonOperationalState('save_beta')).toEqual({
        archMode: 'covenant_of_wisdom',
        vaultWearPercent: 10,
      });

      const hydrated = hydrateIranShahrStorageFromGameSave('save_gamma', bundle, {
        overwrite: true,
      });
      expect(hydrated).toBe(true);
      expect(loadCtesiphonOperationalState('save_gamma')).toEqual({
        archMode: 'imperial_council_decree',
        vaultWearPercent: 35,
      });
    }
  });

  it('guards against NaN, Infinity, negative numbers, and malformed operational payloads', () => {
    const built = constructCtesiphonArch(createRichSave()).nextSave;

    expect(isCtesiphonArchMode('chain_of_justice')).toBe(true);
    expect(isCtesiphonArchMode('invalid')).toBe(false);
    expect(sanitizeCtesiphonOperationalState(null)).toEqual(
      CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE,
    );
    expect(
      sanitizeCtesiphonOperationalState({
        archMode: 42,
        vaultWearPercent: Number.NaN,
      }),
    ).toEqual(CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE);
    expect(
      sanitizeCtesiphonOperationalState({
        archMode: 'covenant_of_wisdom',
        vaultWearPercent: -25,
      }),
    ).toEqual({ archMode: 'covenant_of_wisdom', vaultWearPercent: 0 });
    expect(
      sanitizeCtesiphonOperationalState({
        archMode: 'covenant_of_wisdom',
        vaultWearPercent: Number.POSITIVE_INFINITY,
      }),
    ).toEqual({ archMode: 'covenant_of_wisdom', vaultWearPercent: 0 });

    expect(applyCtesiphonEdictImpactBonus(Number.NaN, built)).toBe(0);
    expect(applyCtesiphonEdictImpactBonus(Number.POSITIVE_INFINITY, built)).toBe(0);
    expect(applyCtesiphonEdictImpactBonus(-40, built)).toBe(0);
    expect(applyCtesiphonEdictCostDiscount(Number.NaN, built)).toBe(0);
    expect(applyCtesiphonEdictCostDiscount(-10, built)).toBe(0);
    expect(applyCtesiphonJusticeMoraleBonus(Number.NaN, built)).toBe(8);
    expect(applyCtesiphonJusticeMoraleBonus(-5, built)).toBe(8);
    expect(applyCtesiphonWisdomBonus(Number.NaN, built)).toBe(0);
    expect(applyCtesiphonCrisisMoraleShield(Number.NEGATIVE_INFINITY, built)).toBe(0);
  });

  it('mutates target snapshot in-place with zero allocations in computeCtesiphonSnapshotInto', () => {
    const built = constructCtesiphonArch(createRichSave()).nextSave;
    const out: CtesiphonArchSnapshot = computeCtesiphonSnapshot(null);

    const ref1 = computeCtesiphonSnapshotInto(out, built, {
      archMode: 'imperial_council_decree',
      vaultWearPercent: 20,
    });
    expect(ref1).toBe(out);
    expect(out.isConstructed).toBe(true);
    expect(out.archMode).toBe('imperial_council_decree');
    expect(out.efficiencyFactor).toBeCloseTo(0.92, 3);
    expect(CTESIPHON_ARCH_MODE_PRESETS.imperial_council_decree.edictImpactBonusRatio).toBe(1.0);

    const ref2 = computeCtesiphonSnapshotInto(out, null, {
      archMode: 'chain_of_justice',
      vaultWearPercent: 90,
    });
    expect(ref2).toBe(out);
    expect(out.isConstructed).toBe(false);
    expect(out.edictImpactBonusRatio).toBe(0);
    expect(out.edictCostDiscountRatio).toBe(0);
    expect(out.governanceStabilityRatio).toBe(0);
    expect(out.justiceMoraleBonusPoints).toBe(0);
    expect(out.councilWisdomBonusRatio).toBe(0);
    expect(out.crisisMoraleShieldRatio).toBe(0);
  });
});
