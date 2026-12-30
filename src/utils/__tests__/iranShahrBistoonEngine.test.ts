import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getIranShahrMonumentById } from '../iranplanetRegistry';
import {
  getInitialIranShahrSaveData,
  type IranShahrSaveData,
} from '../iranShahrSaveEngine';
import {
  BISTOON_CONSERVATION_THRESHOLD_PERCENT,
  BISTOON_DEFAULT_OPERATIONAL_STATE,
  BISTOON_MAX_DIPLOMACY_BONUS_RATIO,
  BISTOON_MAX_EDICT_STABILITY_BONUS_RATIO,
  BISTOON_MAX_LAW_DISCOVERY_BONUS_RATIO,
  BISTOON_MAX_MORALE_SCORE,
  BISTOON_MAX_WISDOM_BONUS_RATIO,
  BISTOON_MIN_EFFICIENCY_FLOOR,
  BISTOON_MODE_PRESETS,
  BISTOON_MONUMENT_ID,
  BISTOON_STORAGE_KEY,
  advanceBistoonWeatheringTick,
  applyBistoonDiplomaticStandingBonus,
  applyBistoonEdictStabilityBonus,
  applyBistoonLawDiscoverySpeedBonus,
  applyBistoonTrustMoraleBonus,
  applyBistoonWisdomBonus,
  computeBistoonSnapshot,
  computeBistoonSnapshotInto,
  conserveBistoonRelief,
  constructBistoonInscription,
  getBistoonStorageKey,
  isBistoonConstructed,
  isBistoonInscriptionMode,
  loadBistoonOperationalState,
  sanitizeBistoonOperationalState,
  saveBistoonOperationalState,
  type BistoonSnapshot,
} from '../iranShahrBistoonEngine';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  clearIranShahrStorageForSaveId,
  collectIranShahrGameSaveBundle,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
} from '../iranShahrBundleEngine';
import { PERSEPOLIS_MONUMENT_ID } from '../iranShahrPersepolisEngine';
import { CTESIPHON_ARCH_MONUMENT_ID } from '../iranShahrCtesiphonEngine';
import { CHOGHA_ZANBIL_MONUMENT_ID } from '../iranShahrChoghaZanbilEngine';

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

describe('iranShahrBistoonEngine (Phase 23 — Wave 4: Ancient Ritual & Culture, 103/200)', () => {
  beforeEach(() => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage,
      dispatchEvent: vi.fn(),
    });
  });

  it('matches exact registry ID and baseCost (gold 160, energy 80, stone 300)', () => {
    const spec = getIranShahrMonumentById(BISTOON_MONUMENT_ID);
    expect(spec).toBeDefined();
    expect(spec?.id).toBe('bistoon_inscription');
    expect(spec?.category).toBe('culture');
    expect(spec?.festivalPriority).toBe(true);
    expect(spec?.baseCost).toEqual({ gold: 160, energy: 80, stone: 300 });
  });

  it('returns inactive zeroed snapshot and leaves values untouched before construction', () => {
    const save = createRichSave();
    const snap = computeBistoonSnapshot(save, {
      inscriptionMode: 'royal_proclamation',
      cliffWeatheringPercent: 85,
    });

    expect(isBistoonConstructed(save)).toBe(false);
    expect(snap.isConstructed).toBe(false);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.cliffWeatheringPercent).toBe(0);
    expect(snap.needsReliefConservation).toBe(false);
    expect(snap.diplomaticStandingBonusRatio).toBe(0);
    expect(snap.wisdomBonusRatio).toBe(0);
    expect(snap.lawDiscoverySpeedBonusRatio).toBe(0);
    expect(snap.edictStabilityBonusRatio).toBe(0);
    expect(snap.trustMoraleBonusPoints).toBe(0);
    expect(snap.cliffWeatheringRatePerTick).toBe(0);
    expect(snap.hasAchaemenidHeritageSynergy).toBe(false);
    expect(snap.hasStoneAndLawSynergy).toBe(false);
    expect(snap.hasCuneiformKnowledgeSynergy).toBe(false);

    expect(applyBistoonDiplomaticStandingBonus(30, save)).toBe(30);
    expect(applyBistoonWisdomBonus(50, save)).toBe(50);
    expect(applyBistoonLawDiscoverySpeedBonus(40, save)).toBe(40);
    expect(applyBistoonEdictStabilityBonus(100, save)).toBe(100);
    expect(applyBistoonTrustMoraleBonus(72, save)).toBe(72);
  });

  it('constructs atomically, rejects insufficient resources, preserves schemaVersion: 2, and blocks duplicates', () => {
    const poorSave = createRichSave({
      gatheredPlunder: { gold: 159, energy: 80, stone: 300, rareRelics: [] },
    });
    const failed = constructBistoonInscription(poorSave);
    expect(failed.ok).toBe(false);
    expect(failed.reason).toBe('insufficient_resources');
    expect(poorSave.gatheredPlunder.gold).toBe(159);
    expect(isBistoonConstructed(failed.nextSave)).toBe(false);

    const richSave = createRichSave({
      gatheredPlunder: { gold: 400, energy: 200, stone: 500, rareRelics: [] },
    });
    const built = constructBistoonInscription(richSave);
    expect(built.ok).toBe(true);
    expect(isBistoonConstructed(built.nextSave)).toBe(true);
    expect(built.nextSave.gatheredPlunder.gold).toBe(240);
    expect(built.nextSave.gatheredPlunder.energy).toBe(120);
    expect(built.nextSave.gatheredPlunder.stone).toBe(200);
    expect(built.nextSave.schemaVersion).toBe(2);
    // Original save remains immutable
    expect(richSave.gatheredPlunder.gold).toBe(400);
    expect(isBistoonConstructed(richSave)).toBe(false);

    const duplicate = constructBistoonInscription(built.nextSave);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('already_built');
    expect(duplicate.nextSave.gatheredPlunder.gold).toBe(240);
  });

  it('compares tactical trade-offs accurately across all 3 inscription modes', () => {
    const built = constructBistoonInscription(createRichSave()).nextSave;

    const chronicle = computeBistoonSnapshot(built, {
      inscriptionMode: 'trilingual_chronicle',
      cliffWeatheringPercent: 0,
    });
    const proclamation = computeBistoonSnapshot(built, {
      inscriptionMode: 'royal_proclamation',
      cliffWeatheringPercent: 0,
    });
    const archive = computeBistoonSnapshot(built, {
      inscriptionMode: 'eternal_stone_archive',
      cliffWeatheringPercent: 0,
    });

    // Trilingual chronicle (balanced)
    expect(chronicle.diplomaticStandingBonusPercent).toBe(24);
    expect(chronicle.wisdomBonusPercent).toBe(22);
    expect(chronicle.lawDiscoverySpeedBonusPercent).toBe(18);
    expect(chronicle.edictStabilityBonusPercent).toBe(0);
    expect(chronicle.trustMoraleBonusPoints).toBe(0);
    expect(chronicle.cliffWeatheringRatePerTick).toBe(2);

    // Royal proclamation
    expect(proclamation.diplomaticStandingBonusPercent).toBe(42);
    expect(proclamation.wisdomBonusPercent).toBe(0);
    expect(proclamation.lawDiscoverySpeedBonusPercent).toBe(0);
    expect(proclamation.edictStabilityBonusPercent).toBe(16);
    expect(proclamation.trustMoraleBonusPoints).toBe(10);
    expect(proclamation.cliffWeatheringRatePerTick).toBe(5);
    expect(proclamation.diplomaticStandingBonusRatio).toBeGreaterThan(
      chronicle.diplomaticStandingBonusRatio,
    );
    expect(proclamation.cliffWeatheringRatePerTick).toBeGreaterThan(
      chronicle.cliffWeatheringRatePerTick,
    );

    // Eternal stone archive
    expect(archive.diplomaticStandingBonusPercent).toBe(16);
    expect(archive.wisdomBonusPercent).toBe(34);
    expect(archive.lawDiscoverySpeedBonusPercent).toBe(28);
    expect(archive.edictStabilityBonusPercent).toBe(0);
    expect(archive.trustMoraleBonusPoints).toBe(0);
    expect(archive.cliffWeatheringRatePerTick).toBe(0);
    expect(archive.wisdomBonusRatio).toBeGreaterThan(chronicle.wisdomBonusRatio);
    expect(archive.lawDiscoverySpeedBonusRatio).toBeGreaterThan(
      chronicle.lawDiscoverySpeedBonusRatio,
    );

    // Bonus application helpers reflect mode presets & caps
    expect(
      applyBistoonDiplomaticStandingBonus(50, built, {
        inscriptionMode: 'royal_proclamation',
        cliffWeatheringPercent: 0,
      }),
    ).toBe(71); // 50 + max(round(0.42*20)=8, round(50*0.42)=21)
    expect(
      applyBistoonDiplomaticStandingBonus(0, built, {
        inscriptionMode: 'royal_proclamation',
        cliffWeatheringPercent: 0,
      }),
    ).toBe(8);
    expect(
      applyBistoonWisdomBonus(100, built, {
        inscriptionMode: 'eternal_stone_archive',
        cliffWeatheringPercent: 0,
      }),
    ).toBe(134);
    expect(
      applyBistoonLawDiscoverySpeedBonus(100, built, {
        inscriptionMode: 'eternal_stone_archive',
        cliffWeatheringPercent: 0,
      }),
    ).toBe(128);
    expect(
      applyBistoonEdictStabilityBonus(100, built, {
        inscriptionMode: 'royal_proclamation',
        cliffWeatheringPercent: 0,
      }),
    ).toBe(116);
    expect(
      applyBistoonTrustMoraleBonus(82, built, {
        inscriptionMode: 'royal_proclamation',
        cliffWeatheringPercent: 0,
      }),
    ).toBe(92);
    expect(
      applyBistoonTrustMoraleBonus(96, built, {
        inscriptionMode: 'royal_proclamation',
        cliffWeatheringPercent: 0,
      }),
    ).toBe(BISTOON_MAX_MORALE_SCORE);
  });

  it('manages cliff weathering, conservation threshold (>=65%), soft-lock floor (>=0.6), and reset', () => {
    const built = constructBistoonInscription(createRichSave()).nextSave;

    const belowThreshold = computeBistoonSnapshot(built, {
      inscriptionMode: 'trilingual_chronicle',
      cliffWeatheringPercent: BISTOON_CONSERVATION_THRESHOLD_PERCENT - 0.1,
    });
    expect(belowThreshold.needsReliefConservation).toBe(false);

    const atThreshold = computeBistoonSnapshot(built, {
      inscriptionMode: 'trilingual_chronicle',
      cliffWeatheringPercent: BISTOON_CONSERVATION_THRESHOLD_PERCENT,
    });
    expect(atThreshold.needsReliefConservation).toBe(true);
    expect(atThreshold.efficiencyFactor).toBeCloseTo(0.74, 3);

    const maxWeathered = computeBistoonSnapshot(built, {
      inscriptionMode: 'royal_proclamation',
      cliffWeatheringPercent: 100,
    });
    expect(maxWeathered.needsReliefConservation).toBe(true);
    expect(maxWeathered.efficiencyFactor).toBe(BISTOON_MIN_EFFICIENCY_FLOOR);
    expect(maxWeathered.diplomaticStandingBonusRatio).toBeCloseTo(0.252, 3);
    expect(maxWeathered.edictStabilityBonusRatio).toBeCloseTo(0.096, 3);
    expect(maxWeathered.trustMoraleBonusPoints).toBe(6);

    const conserved = conserveBistoonRelief({
      inscriptionMode: 'royal_proclamation',
      cliffWeatheringPercent: 92,
    });
    expect(conserved).toEqual({
      inscriptionMode: 'royal_proclamation',
      cliffWeatheringPercent: 0,
    });

    const afterProclamationTick = advanceBistoonWeatheringTick(
      { inscriptionMode: 'royal_proclamation', cliffWeatheringPercent: 98 },
      built,
    );
    expect(afterProclamationTick.cliffWeatheringPercent).toBe(100);

    const afterArchiveTick = advanceBistoonWeatheringTick(
      { inscriptionMode: 'eternal_stone_archive', cliffWeatheringPercent: 30 },
      built,
    );
    expect(afterArchiveTick.cliffWeatheringPercent).toBe(30);

    // Unbuilt save does not weather
    const unbuiltTick = advanceBistoonWeatheringTick(
      { inscriptionMode: 'royal_proclamation', cliffWeatheringPercent: 12 },
      createRichSave(),
    );
    expect(unbuiltTick.cliffWeatheringPercent).toBe(12);
  });

  it('activates all 3 monument synergies (Persepolis, Ctesiphon Arch, Chogha Zanbil) with caps and halved weathering', () => {
    const baseSave = constructBistoonInscription(createRichSave()).nextSave;

    // 1. Persepolis + Bistoon -> Achaemenid Heritage (+14% diplomacy, +10% edict stability, halved weathering)
    const withPersepolis: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [PERSEPOLIS_MONUMENT_ID]: true,
      },
    };
    const persSnap = computeBistoonSnapshot(withPersepolis, {
      inscriptionMode: 'royal_proclamation',
      cliffWeatheringPercent: 0,
    });
    expect(persSnap.hasAchaemenidHeritageSynergy).toBe(true);
    expect(persSnap.hasStoneAndLawSynergy).toBe(false);
    expect(persSnap.hasCuneiformKnowledgeSynergy).toBe(false);
    expect(persSnap.diplomaticStandingBonusPercent).toBe(56); // 42 + 14 <= 65
    expect(persSnap.diplomaticStandingBonusRatio).toBeLessThanOrEqual(
      BISTOON_MAX_DIPLOMACY_BONUS_RATIO,
    );
    expect(persSnap.edictStabilityBonusPercent).toBe(26); // 16 + 10
    expect(persSnap.cliffWeatheringRatePerTick).toBe(2.5); // halved from 5
    expect(
      advanceBistoonWeatheringTick(
        { inscriptionMode: 'royal_proclamation', cliffWeatheringPercent: 10 },
        withPersepolis,
      ).cliffWeatheringPercent,
    ).toBe(12.5);

    // 2. Ctesiphon Arch + Bistoon -> Stone and Law (+14% edict stability, +6 trust morale)
    const withCtesiphon: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [CTESIPHON_ARCH_MONUMENT_ID]: true,
      },
    };
    const ctesSnap = computeBistoonSnapshot(withCtesiphon, {
      inscriptionMode: 'royal_proclamation',
      cliffWeatheringPercent: 0,
    });
    expect(ctesSnap.hasStoneAndLawSynergy).toBe(true);
    expect(ctesSnap.edictStabilityBonusPercent).toBe(30); // 16 + 14
    expect(ctesSnap.edictStabilityBonusRatio).toBeLessThanOrEqual(
      BISTOON_MAX_EDICT_STABILITY_BONUS_RATIO,
    );
    expect(ctesSnap.trustMoraleBonusPoints).toBe(16); // 10 + 6

    // 3. Chogha Zanbil + Bistoon -> Cuneiform and Knowledge (+16% wisdom, +14% law discovery)
    const withChogha: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [CHOGHA_ZANBIL_MONUMENT_ID]: true,
      },
    };
    const choghaSnap = computeBistoonSnapshot(withChogha, {
      inscriptionMode: 'eternal_stone_archive',
      cliffWeatheringPercent: 0,
    });
    expect(choghaSnap.hasCuneiformKnowledgeSynergy).toBe(true);
    expect(choghaSnap.wisdomBonusPercent).toBe(50); // 34 + 16 <= 60
    expect(choghaSnap.wisdomBonusRatio).toBeLessThanOrEqual(BISTOON_MAX_WISDOM_BONUS_RATIO);
    expect(choghaSnap.lawDiscoverySpeedBonusPercent).toBe(42); // 28 + 14 <= 55
    expect(choghaSnap.lawDiscoverySpeedBonusRatio).toBeLessThanOrEqual(
      BISTOON_MAX_LAW_DISCOVERY_BONUS_RATIO,
    );

    // Combined triple synergy
    const allThree: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [PERSEPOLIS_MONUMENT_ID]: true,
        [CTESIPHON_ARCH_MONUMENT_ID]: true,
        [CHOGHA_ZANBIL_MONUMENT_ID]: true,
      },
    };
    const triSnap = computeBistoonSnapshot(allThree, {
      inscriptionMode: 'trilingual_chronicle',
      cliffWeatheringPercent: 0,
    });
    expect(triSnap.hasAchaemenidHeritageSynergy).toBe(true);
    expect(triSnap.hasStoneAndLawSynergy).toBe(true);
    expect(triSnap.hasCuneiformKnowledgeSynergy).toBe(true);
    expect(triSnap.diplomaticStandingBonusPercent).toBe(38); // 24 + 14
    expect(triSnap.wisdomBonusPercent).toBe(38); // 22 + 16
    expect(triSnap.lawDiscoverySpeedBonusPercent).toBe(32); // 18 + 14
    expect(triSnap.edictStabilityBonusPercent).toBe(24); // 0 + 10 + 14
    expect(triSnap.trustMoraleBonusPoints).toBe(6); // 0 + 6
    expect(triSnap.cliffWeatheringRatePerTick).toBe(1); // halved from 2
  });

  it('isolates saveId-scoped storage and integrates with iranShahrBundleEngine backup & cleanup', () => {
    expect(IRANSHAHR_ALL_BASE_STORAGE_KEYS).toContain(BISTOON_STORAGE_KEY);
    expect(getBistoonStorageKey('save_alpha')).not.toBe(getBistoonStorageKey('save_beta'));

    saveBistoonOperationalState(
      { inscriptionMode: 'royal_proclamation', cliffWeatheringPercent: 40 },
      'save_alpha',
    );
    saveBistoonOperationalState(
      { inscriptionMode: 'eternal_stone_archive', cliffWeatheringPercent: 12 },
      'save_beta',
    );

    expect(loadBistoonOperationalState('save_alpha')).toEqual({
      inscriptionMode: 'royal_proclamation',
      cliffWeatheringPercent: 40,
    });
    expect(loadBistoonOperationalState('save_beta')).toEqual({
      inscriptionMode: 'eternal_stone_archive',
      cliffWeatheringPercent: 12,
    });

    const bundle = collectIranShahrGameSaveBundle('save_alpha');
    expect(bundle?.bistoonInscription).toEqual({
      inscriptionMode: 'royal_proclamation',
      cliffWeatheringPercent: 40,
    });

    const sanitizedBundle = sanitizeIranShahrGameSaveBundle({
      save: createRichSave(),
      bistoonInscription: { inscriptionMode: 'bogus_mode', cliffWeatheringPercent: 999 },
    });
    expect(sanitizedBundle?.bistoonInscription).toEqual({
      inscriptionMode: 'trilingual_chronicle',
      cliffWeatheringPercent: 100,
    });

    clearIranShahrStorageForSaveId('save_alpha');
    expect(loadBistoonOperationalState('save_alpha')).toEqual(BISTOON_DEFAULT_OPERATIONAL_STATE);
    // save_beta remains untouched
    expect(loadBistoonOperationalState('save_beta')).toEqual({
      inscriptionMode: 'eternal_stone_archive',
      cliffWeatheringPercent: 12,
    });

    const hydrated = hydrateIranShahrStorageFromGameSave('save_gamma', bundle, {
      overwrite: true,
    });
    expect(hydrated).toBe(true);
    expect(loadBistoonOperationalState('save_gamma')).toEqual({
      inscriptionMode: 'royal_proclamation',
      cliffWeatheringPercent: 40,
    });
  });

  it('guards against NaN, Infinity, negative numbers, and malformed operational payloads', () => {
    const built = constructBistoonInscription(createRichSave()).nextSave;

    expect(isBistoonInscriptionMode('trilingual_chronicle')).toBe(true);
    expect(isBistoonInscriptionMode('invalid')).toBe(false);
    expect(sanitizeBistoonOperationalState(null)).toEqual(BISTOON_DEFAULT_OPERATIONAL_STATE);
    expect(
      sanitizeBistoonOperationalState({
        inscriptionMode: 42,
        cliffWeatheringPercent: Number.NaN,
      }),
    ).toEqual(BISTOON_DEFAULT_OPERATIONAL_STATE);
    expect(
      sanitizeBistoonOperationalState({
        inscriptionMode: 'eternal_stone_archive',
        cliffWeatheringPercent: -25,
      }),
    ).toEqual({ inscriptionMode: 'eternal_stone_archive', cliffWeatheringPercent: 0 });
    expect(
      sanitizeBistoonOperationalState({
        inscriptionMode: 'eternal_stone_archive',
        cliffWeatheringPercent: Number.POSITIVE_INFINITY,
      }),
    ).toEqual({ inscriptionMode: 'eternal_stone_archive', cliffWeatheringPercent: 0 });

    expect(applyBistoonDiplomaticStandingBonus(Number.NaN, built)).toBe(5);
    expect(applyBistoonDiplomaticStandingBonus(Number.POSITIVE_INFINITY, built)).toBe(5);
    expect(applyBistoonDiplomaticStandingBonus(-200, built)).toBe(-95);
    expect(applyBistoonWisdomBonus(Number.NaN, built)).toBe(0);
    expect(applyBistoonWisdomBonus(-30, built)).toBe(0);
    expect(applyBistoonLawDiscoverySpeedBonus(Number.POSITIVE_INFINITY, built)).toBe(0);
    expect(applyBistoonEdictStabilityBonus(Number.NaN, built)).toBe(0);
    expect(applyBistoonTrustMoraleBonus(Number.NaN, built)).toBe(0);
    expect(applyBistoonTrustMoraleBonus(-10, built, {
      inscriptionMode: 'royal_proclamation',
      cliffWeatheringPercent: 0,
    })).toBe(10);
  });

  it('mutates target snapshot in-place with zero allocations in computeBistoonSnapshotInto', () => {
    const built = constructBistoonInscription(createRichSave()).nextSave;
    const out: BistoonSnapshot = computeBistoonSnapshot(null);

    const ref1 = computeBistoonSnapshotInto(out, built, {
      inscriptionMode: 'royal_proclamation',
      cliffWeatheringPercent: 20,
    });
    expect(ref1).toBe(out);
    expect(out.isConstructed).toBe(true);
    expect(out.inscriptionMode).toBe('royal_proclamation');
    expect(out.efficiencyFactor).toBeCloseTo(0.92, 3);
    expect(BISTOON_MODE_PRESETS.royal_proclamation.diplomaticStandingBonusRatio).toBe(0.42);

    const ref2 = computeBistoonSnapshotInto(out, null, {
      inscriptionMode: 'trilingual_chronicle',
      cliffWeatheringPercent: 90,
    });
    expect(ref2).toBe(out);
    expect(out.isConstructed).toBe(false);
    expect(out.diplomaticStandingBonusRatio).toBe(0);
    expect(out.wisdomBonusRatio).toBe(0);
    expect(out.lawDiscoverySpeedBonusRatio).toBe(0);
    expect(out.edictStabilityBonusRatio).toBe(0);
    expect(out.trustMoraleBonusPoints).toBe(0);
    expect(out.cliffWeatheringRatePerTick).toBe(0);
  });
});
