import { describe, it, expect, beforeEach, vi } from 'vitest';
import { IRANSHAHR_MONUMENTS, getIranShahrMonumentById } from '../iranplanetRegistry';
import {
  getInitialIranShahrSaveData,
  type IranShahrSaveData,
} from '../iranShahrSaveEngine';
import {
  ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE,
  ANCESTRAL_MAUSOLEUM_MAX_HERO_POWER_BONUS_RATIO,
  ANCESTRAL_MAUSOLEUM_MAX_MORALE_SCORE,
  ANCESTRAL_MAUSOLEUM_MAX_ORIGIN_ENERGY_RATIO,
  ANCESTRAL_MAUSOLEUM_MAX_REINCARNATION_WISDOM_RATIO,
  ANCESTRAL_MAUSOLEUM_MAX_SOUL_ESSENCE_BONUS_RATIO,
  ANCESTRAL_MAUSOLEUM_MIN_EFFICIENCY_FLOOR,
  ANCESTRAL_MAUSOLEUM_MODE_PRESETS,
  ANCESTRAL_MAUSOLEUM_MONUMENT_ID,
  ANCESTRAL_MAUSOLEUM_RESTORATION_THRESHOLD_PERCENT,
  ANCESTRAL_MAUSOLEUM_STORAGE_KEY,
  advanceAncestralMausoleumWeatheringTick,
  applyAncestralMausoleumHeroPowerBonus,
  applyAncestralMausoleumMoraleBonus,
  applyAncestralMausoleumOriginEnergyBonus,
  applyAncestralMausoleumReincarnationWisdomBonus,
  applyAncestralMausoleumSoulEssenceBonus,
  computeAncestralMausoleumSnapshot,
  computeAncestralMausoleumSnapshotInto,
  constructAncestralMausoleum,
  getAncestralMausoleumStorageKey,
  isAncestralMausoleumConstructed,
  isAncestralMausoleumMode,
  loadAncestralMausoleumOperationalState,
  restoreAncestralMausoleumLanterns,
  sanitizeAncestralMausoleumOperationalState,
  saveAncestralMausoleumOperationalState,
  type AncestralMausoleumSnapshot,
} from '../iranShahrAncestralMausoleumEngine';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  clearIranShahrStorageForSaveId,
  collectIranShahrGameSaveBundle,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
} from '../iranShahrBundleEngine';
import { HISTORIC_WATCHTOWERS_MONUMENT_ID } from '../iranShahrHistoricWatchtowersEngine';
import { PASARGADAE_MONUMENT_ID } from '../iranShahrPasargadaeEngine';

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
      gold: 3000,
      energy: 2000,
      stone: 4000,
    },
    unlockedMonuments: { ...base.unlockedMonuments },
    ...overrides,
  };
}

function unlockAllTwentyMonuments(): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const m of IRANSHAHR_MONUMENTS) {
    map[m.id] = true;
  }
  return map;
}

describe('iranShahrAncestralMausoleumEngine (Phase 26 — Wave 4 Finale, 106/200, 20th Monument)', () => {
  beforeEach(() => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage,
      dispatchEvent: vi.fn(),
    });
  });

  it('matches exact registry ID, metadata, and baseCost (gold 150, energy 70, stone 280)', () => {
    const spec = getIranShahrMonumentById(ANCESTRAL_MAUSOLEUM_MONUMENT_ID);
    expect(spec).toBeDefined();
    expect(spec?.id).toBe('ancestral_mausoleum');
    expect(spec?.name).toBe('باغ مزار و آرامگاه نیاکان');
    expect(spec?.category).toBe('culture');
    expect(spec?.era).toBe('تاریخی و سنتی');
    expect(spec?.festivalPriority).toBe(false);
    expect(spec?.baseCost).toEqual({ gold: 150, energy: 70, stone: 280 });
    expect(IRANSHAHR_MONUMENTS.length).toBe(20);
  });

  it('returns inactive zeroed snapshot and leaves values untouched before construction', () => {
    const save = createRichSave();
    const snap = computeAncestralMausoleumSnapshot(save, {
      ritualMode: 'grand_soul_extraction_vigil',
      lanternWeatheringPercent: 85,
    });

    expect(isAncestralMausoleumConstructed(save)).toBe(false);
    expect(snap.isConstructed).toBe(false);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.lanternWeatheringPercent).toBe(0);
    expect(snap.needsLanternRestoration).toBe(false);
    expect(snap.soulEssenceBonusRatio).toBe(0);
    expect(snap.reincarnationWisdomBonusRatio).toBe(0);
    expect(snap.heroRevivalPowerBonusRatio).toBe(0);
    expect(snap.originEnergyBonusRatio).toBe(0);
    expect(snap.publicMoraleBonusPoints).toBe(0);
    expect(snap.lanternWeatheringRatePerTick).toBe(0);
    expect(snap.hasWatchtowerLanternVigilSynergy).toBe(false);
    expect(snap.hasPasargadaeCypressGardenSynergy).toBe(false);
    expect(snap.hasTwentyMonumentsLegacySynergy).toBe(false);

    expect(applyAncestralMausoleumSoulEssenceBonus(100, save)).toBe(100);
    expect(applyAncestralMausoleumReincarnationWisdomBonus(40, save)).toBe(40);
    expect(applyAncestralMausoleumHeroPowerBonus(50, save)).toBe(50);
    expect(applyAncestralMausoleumOriginEnergyBonus(200, save)).toBe(200);
    expect(applyAncestralMausoleumMoraleBonus(70, save)).toBe(70);
  });

  it('constructs atomically, rejects insufficient resources, preserves schemaVersion: 2, and blocks duplicates', () => {
    const poorSave = createRichSave({
      gatheredPlunder: { gold: 149, energy: 70, stone: 280, rareRelics: [] },
    });
    const failed = constructAncestralMausoleum(poorSave);
    expect(failed.ok).toBe(false);
    expect(failed.reason).toBe('insufficient_resources');
    expect(poorSave.gatheredPlunder.gold).toBe(149);
    expect(isAncestralMausoleumConstructed(failed.nextSave)).toBe(false);

    const richSave = createRichSave({
      gatheredPlunder: { gold: 500, energy: 300, stone: 800, rareRelics: [] },
    });
    const built = constructAncestralMausoleum(richSave);
    expect(built.ok).toBe(true);
    expect(isAncestralMausoleumConstructed(built.nextSave)).toBe(true);
    expect(built.nextSave.gatheredPlunder.gold).toBe(350);
    expect(built.nextSave.gatheredPlunder.energy).toBe(230);
    expect(built.nextSave.gatheredPlunder.stone).toBe(520);
    expect(built.nextSave.schemaVersion).toBe(2);
    // Original save remains immutable
    expect(richSave.gatheredPlunder.gold).toBe(500);
    expect(isAncestralMausoleumConstructed(richSave)).toBe(false);

    const duplicate = constructAncestralMausoleum(built.nextSave);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('already_built');
    expect(duplicate.nextSave.gatheredPlunder.gold).toBe(350);
  });

  it('compares tactical trade-offs accurately across all 3 ritual modes and applies bonuses', () => {
    const built = constructAncestralMausoleum(createRichSave()).nextSave;

    const balanced = computeAncestralMausoleumSnapshot(built, {
      ritualMode: 'memorial_cypress_sanctuary',
      lanternWeatheringPercent: 0,
    });
    const vigil = computeAncestralMausoleumSnapshot(built, {
      ritualMode: 'grand_soul_extraction_vigil',
      lanternWeatheringPercent: 0,
    });
    const pilgrimage = computeAncestralMausoleumSnapshot(built, {
      ritualMode: 'serene_ancestral_pilgrimage',
      lanternWeatheringPercent: 0,
    });

    // Mode 1: balanced (+2%/tick)
    expect(balanced.soulEssenceBonusPercent).toBe(28);
    expect(balanced.reincarnationWisdomBonusPercent).toBe(22);
    expect(balanced.heroRevivalPowerBonusPercent).toBe(18);
    expect(balanced.originEnergyBonusPercent).toBe(10);
    expect(balanced.publicMoraleBonusPoints).toBe(5);
    expect(balanced.lanternWeatheringRatePerTick).toBe(2);

    // Mode 2: max output (+5%/tick)
    expect(vigil.soulEssenceBonusPercent).toBe(48);
    expect(vigil.reincarnationWisdomBonusPercent).toBe(38);
    expect(vigil.heroRevivalPowerBonusPercent).toBe(30);
    expect(vigil.originEnergyBonusPercent).toBe(18);
    expect(vigil.publicMoraleBonusPoints).toBe(2);
    expect(vigil.lanternWeatheringRatePerTick).toBe(5);
    expect(vigil.soulEssenceBonusRatio).toBeGreaterThan(balanced.soulEssenceBonusRatio);
    expect(vigil.lanternWeatheringRatePerTick).toBeGreaterThan(
      balanced.lanternWeatheringRatePerTick,
    );

    // Mode 3: stable/support (0%/tick)
    expect(pilgrimage.soulEssenceBonusPercent).toBe(20);
    expect(pilgrimage.reincarnationWisdomBonusPercent).toBe(24);
    expect(pilgrimage.heroRevivalPowerBonusPercent).toBe(14);
    expect(pilgrimage.originEnergyBonusPercent).toBe(12);
    expect(pilgrimage.publicMoraleBonusPoints).toBe(9);
    expect(pilgrimage.lanternWeatheringRatePerTick).toBe(0);
    expect(pilgrimage.publicMoraleBonusPoints).toBeGreaterThan(balanced.publicMoraleBonusPoints);

    // Bonus application helpers
    expect(
      applyAncestralMausoleumSoulEssenceBonus(100, built, {
        ritualMode: 'grand_soul_extraction_vigil',
        lanternWeatheringPercent: 0,
      }),
    ).toBe(148);
    expect(
      applyAncestralMausoleumReincarnationWisdomBonus(100, built, {
        ritualMode: 'grand_soul_extraction_vigil',
        lanternWeatheringPercent: 0,
      }),
    ).toBe(138);
    expect(
      applyAncestralMausoleumHeroPowerBonus(100, built, {
        ritualMode: 'grand_soul_extraction_vigil',
        lanternWeatheringPercent: 0,
      }),
    ).toBe(130);
    expect(
      applyAncestralMausoleumOriginEnergyBonus(100, built, {
        ritualMode: 'grand_soul_extraction_vigil',
        lanternWeatheringPercent: 0,
      }),
    ).toBe(118);
    expect(
      applyAncestralMausoleumMoraleBonus(80, built, {
        ritualMode: 'serene_ancestral_pilgrimage',
        lanternWeatheringPercent: 0,
      }),
    ).toBe(89);
    expect(
      applyAncestralMausoleumMoraleBonus(95, built, {
        ritualMode: 'serene_ancestral_pilgrimage',
        lanternWeatheringPercent: 0,
      }),
    ).toBe(ANCESTRAL_MAUSOLEUM_MAX_MORALE_SCORE);
  });

  it('manages lantern weathering, restoration threshold (>=65%), soft-lock floor (>=0.6), and reset', () => {
    const built = constructAncestralMausoleum(createRichSave()).nextSave;

    const belowThreshold = computeAncestralMausoleumSnapshot(built, {
      ritualMode: 'memorial_cypress_sanctuary',
      lanternWeatheringPercent: ANCESTRAL_MAUSOLEUM_RESTORATION_THRESHOLD_PERCENT - 0.1,
    });
    expect(belowThreshold.needsLanternRestoration).toBe(false);

    const atThreshold = computeAncestralMausoleumSnapshot(built, {
      ritualMode: 'memorial_cypress_sanctuary',
      lanternWeatheringPercent: ANCESTRAL_MAUSOLEUM_RESTORATION_THRESHOLD_PERCENT,
    });
    expect(atThreshold.needsLanternRestoration).toBe(true);
    expect(atThreshold.efficiencyFactor).toBeCloseTo(0.74, 3);

    const maxWeathered = computeAncestralMausoleumSnapshot(built, {
      ritualMode: 'grand_soul_extraction_vigil',
      lanternWeatheringPercent: 100,
    });
    expect(maxWeathered.needsLanternRestoration).toBe(true);
    expect(maxWeathered.efficiencyFactor).toBe(ANCESTRAL_MAUSOLEUM_MIN_EFFICIENCY_FLOOR);
    expect(maxWeathered.soulEssenceBonusRatio).toBeCloseTo(0.288, 3);
    expect(maxWeathered.reincarnationWisdomBonusRatio).toBeCloseTo(0.228, 3);
    expect(maxWeathered.heroRevivalPowerBonusRatio).toBeCloseTo(0.18, 3);

    const restored = restoreAncestralMausoleumLanterns({
      ritualMode: 'grand_soul_extraction_vigil',
      lanternWeatheringPercent: 92,
    });
    expect(restored).toEqual({
      ritualMode: 'grand_soul_extraction_vigil',
      lanternWeatheringPercent: 0,
    });

    const afterVigilTick = advanceAncestralMausoleumWeatheringTick(
      { ritualMode: 'grand_soul_extraction_vigil', lanternWeatheringPercent: 98 },
      built,
    );
    expect(afterVigilTick.lanternWeatheringPercent).toBe(100);

    const afterPilgrimageTick = advanceAncestralMausoleumWeatheringTick(
      { ritualMode: 'serene_ancestral_pilgrimage', lanternWeatheringPercent: 25 },
      built,
    );
    expect(afterPilgrimageTick.lanternWeatheringPercent).toBe(25);

    const unbuiltTick = advanceAncestralMausoleumWeatheringTick(
      { ritualMode: 'grand_soul_extraction_vigil', lanternWeatheringPercent: 15 },
      createRichSave(),
    );
    expect(unbuiltTick.lanternWeatheringPercent).toBe(15);
  });

  it('activates all 3 synergies (Watchtowers halved weathering, Pasargadae, Grand 20-monument legacy) and enforces caps', () => {
    const baseSave = constructAncestralMausoleum(createRichSave()).nextSave;

    // 1. Historic Watchtowers (Wave 4) + Mausoleum -> halved weathering
    const withWatchtowers: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [HISTORIC_WATCHTOWERS_MONUMENT_ID]: true,
      },
    };
    const watchSnap = computeAncestralMausoleumSnapshot(withWatchtowers, {
      ritualMode: 'grand_soul_extraction_vigil',
      lanternWeatheringPercent: 0,
    });
    expect(watchSnap.hasWatchtowerLanternVigilSynergy).toBe(true);
    expect(watchSnap.hasPasargadaeCypressGardenSynergy).toBe(false);
    expect(watchSnap.hasTwentyMonumentsLegacySynergy).toBe(false);
    expect(watchSnap.soulEssenceBonusPercent).toBe(58); // 48 + 10
    expect(watchSnap.reincarnationWisdomBonusPercent).toBe(46); // 38 + 8
    expect(watchSnap.lanternWeatheringRatePerTick).toBe(2.5); // halved from 5
    expect(
      advanceAncestralMausoleumWeatheringTick(
        { ritualMode: 'grand_soul_extraction_vigil', lanternWeatheringPercent: 10 },
        withWatchtowers,
      ).lanternWeatheringPercent,
    ).toBe(12.5);

    // 2. Pasargadae Garden + Mausoleum
    const withPasargadae: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [PASARGADAE_MONUMENT_ID]: true,
      },
    };
    const pasSnap = computeAncestralMausoleumSnapshot(withPasargadae, {
      ritualMode: 'grand_soul_extraction_vigil',
      lanternWeatheringPercent: 0,
    });
    expect(pasSnap.hasPasargadaeCypressGardenSynergy).toBe(true);
    expect(pasSnap.soulEssenceBonusPercent).toBe(60); // 48 + 12
    expect(pasSnap.publicMoraleBonusPoints).toBe(8); // 2 + 6

    // 19 of 20 monuments does NOT unlock grand legacy completion synergy
    const allNineteenMap = unlockAllTwentyMonuments();
    delete allNineteenMap['shushtar_watermills'];
    const nineteenSave = createRichSave({ unlockedMonuments: allNineteenMap });
    const nineteenSnap = computeAncestralMausoleumSnapshot(nineteenSave, {
      ritualMode: 'grand_soul_extraction_vigil',
      lanternWeatheringPercent: 0,
    });
    expect(nineteenSnap.unlockedMonumentsCount).toBe(19);
    expect(nineteenSnap.hasTwentyMonumentsLegacySynergy).toBe(false);

    // 3. All 20 monuments unlocked -> grand legacy synergy + caps enforcement
    const allTwentySave = createRichSave({ unlockedMonuments: unlockAllTwentyMonuments() });
    const grandSnap = computeAncestralMausoleumSnapshot(allTwentySave, {
      ritualMode: 'grand_soul_extraction_vigil',
      lanternWeatheringPercent: 0,
    });
    expect(grandSnap.unlockedMonumentsCount).toBe(20);
    expect(grandSnap.hasWatchtowerLanternVigilSynergy).toBe(true);
    expect(grandSnap.hasPasargadaeCypressGardenSynergy).toBe(true);
    expect(grandSnap.hasTwentyMonumentsLegacySynergy).toBe(true);
    // 48 + 10 + 12 + 16 = 86% -> capped at 75%
    expect(grandSnap.soulEssenceBonusRatio).toBe(
      ANCESTRAL_MAUSOLEUM_MAX_SOUL_ESSENCE_BONUS_RATIO,
    );
    // 38 + 8 + 14 = 60% -> capped at 55%
    expect(grandSnap.reincarnationWisdomBonusRatio).toBe(
      ANCESTRAL_MAUSOLEUM_MAX_REINCARNATION_WISDOM_RATIO,
    );
    // 30 + 14 = 44% <= 45%
    expect(grandSnap.heroRevivalPowerBonusRatio).toBeLessThanOrEqual(
      ANCESTRAL_MAUSOLEUM_MAX_HERO_POWER_BONUS_RATIO,
    );
    expect(grandSnap.heroRevivalPowerBonusPercent).toBe(44);
    // 18 + 12 = 30% == max cap
    expect(grandSnap.originEnergyBonusRatio).toBe(ANCESTRAL_MAUSOLEUM_MAX_ORIGIN_ENERGY_RATIO);
    expect(grandSnap.lanternWeatheringRatePerTick).toBe(2.5);
  });

  it('isolates saveId-scoped storage and integrates with iranShahrBundleEngine backup & cleanup', () => {
    expect(IRANSHAHR_ALL_BASE_STORAGE_KEYS).toContain(ANCESTRAL_MAUSOLEUM_STORAGE_KEY);
    expect(getAncestralMausoleumStorageKey('save_alpha')).not.toBe(
      getAncestralMausoleumStorageKey('save_beta'),
    );

    saveAncestralMausoleumOperationalState(
      { ritualMode: 'grand_soul_extraction_vigil', lanternWeatheringPercent: 40 },
      'save_alpha',
    );
    saveAncestralMausoleumOperationalState(
      { ritualMode: 'serene_ancestral_pilgrimage', lanternWeatheringPercent: 12 },
      'save_beta',
    );

    expect(loadAncestralMausoleumOperationalState('save_alpha')).toEqual({
      ritualMode: 'grand_soul_extraction_vigil',
      lanternWeatheringPercent: 40,
    });
    expect(loadAncestralMausoleumOperationalState('save_beta')).toEqual({
      ritualMode: 'serene_ancestral_pilgrimage',
      lanternWeatheringPercent: 12,
    });

    const bundle = collectIranShahrGameSaveBundle('save_alpha');
    expect(bundle?.ancestralMausoleum).toEqual({
      ritualMode: 'grand_soul_extraction_vigil',
      lanternWeatheringPercent: 40,
    });

    const sanitizedBundle = sanitizeIranShahrGameSaveBundle({
      save: createRichSave(),
      ancestralMausoleum: { ritualMode: 'invalid_mode', lanternWeatheringPercent: 999 },
    });
    expect(sanitizedBundle?.ancestralMausoleum).toEqual({
      ritualMode: 'memorial_cypress_sanctuary',
      lanternWeatheringPercent: 100,
    });

    clearIranShahrStorageForSaveId('save_alpha');
    expect(loadAncestralMausoleumOperationalState('save_alpha')).toEqual(
      ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE,
    );
    // save_beta remains untouched
    expect(loadAncestralMausoleumOperationalState('save_beta')).toEqual({
      ritualMode: 'serene_ancestral_pilgrimage',
      lanternWeatheringPercent: 12,
    });

    const hydrated = hydrateIranShahrStorageFromGameSave('save_gamma', bundle, {
      overwrite: true,
    });
    expect(hydrated).toBe(true);
    expect(loadAncestralMausoleumOperationalState('save_gamma')).toEqual({
      ritualMode: 'grand_soul_extraction_vigil',
      lanternWeatheringPercent: 40,
    });
  });

  it('guards against NaN, Infinity, negative numbers, and malformed operational payloads', () => {
    const built = constructAncestralMausoleum(createRichSave()).nextSave;

    expect(isAncestralMausoleumMode('memorial_cypress_sanctuary')).toBe(true);
    expect(isAncestralMausoleumMode('invalid')).toBe(false);
    expect(sanitizeAncestralMausoleumOperationalState(null)).toEqual(
      ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE,
    );
    expect(
      sanitizeAncestralMausoleumOperationalState({
        ritualMode: 42,
        lanternWeatheringPercent: Number.NaN,
      }),
    ).toEqual(ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE);
    expect(
      sanitizeAncestralMausoleumOperationalState({
        ritualMode: 'serene_ancestral_pilgrimage',
        lanternWeatheringPercent: -25,
      }),
    ).toEqual({ ritualMode: 'serene_ancestral_pilgrimage', lanternWeatheringPercent: 0 });
    expect(
      sanitizeAncestralMausoleumOperationalState({
        ritualMode: 'serene_ancestral_pilgrimage',
        lanternWeatheringPercent: Number.POSITIVE_INFINITY,
      }),
    ).toEqual({ ritualMode: 'serene_ancestral_pilgrimage', lanternWeatheringPercent: 0 });

    expect(applyAncestralMausoleumSoulEssenceBonus(Number.NaN, built)).toBe(0);
    expect(applyAncestralMausoleumSoulEssenceBonus(-50, built)).toBe(0);
    expect(applyAncestralMausoleumSoulEssenceBonus(Number.POSITIVE_INFINITY, built)).toBe(0);
    expect(applyAncestralMausoleumReincarnationWisdomBonus(Number.NaN, built)).toBe(0);
    expect(applyAncestralMausoleumHeroPowerBonus(-10, built)).toBe(0);
    expect(applyAncestralMausoleumOriginEnergyBonus(Number.POSITIVE_INFINITY, built)).toBe(0);
    expect(applyAncestralMausoleumMoraleBonus(Number.NaN, built)).toBe(5);
    expect(applyAncestralMausoleumMoraleBonus(-12, built)).toBe(5);
  });

  it('mutates target snapshot in-place with zero allocations in computeAncestralMausoleumSnapshotInto', () => {
    const built = constructAncestralMausoleum(createRichSave()).nextSave;
    const out: AncestralMausoleumSnapshot = computeAncestralMausoleumSnapshot(null);

    const ref1 = computeAncestralMausoleumSnapshotInto(out, built, {
      ritualMode: 'grand_soul_extraction_vigil',
      lanternWeatheringPercent: 20,
    });
    expect(ref1).toBe(out);
    expect(out.isConstructed).toBe(true);
    expect(out.ritualMode).toBe('grand_soul_extraction_vigil');
    expect(out.efficiencyFactor).toBeCloseTo(0.92, 3);
    expect(
      ANCESTRAL_MAUSOLEUM_MODE_PRESETS.grand_soul_extraction_vigil.soulEssenceBonusRatio,
    ).toBe(0.48);

    const ref2 = computeAncestralMausoleumSnapshotInto(out, null, {
      ritualMode: 'memorial_cypress_sanctuary',
      lanternWeatheringPercent: 80,
    });
    expect(ref2).toBe(out);
    expect(out.isConstructed).toBe(false);
    expect(out.soulEssenceBonusRatio).toBe(0);
    expect(out.reincarnationWisdomBonusRatio).toBe(0);
    expect(out.heroRevivalPowerBonusRatio).toBe(0);
    expect(out.originEnergyBonusRatio).toBe(0);
    expect(out.publicMoraleBonusPoints).toBe(0);
    expect(out.lanternWeatheringRatePerTick).toBe(0);
  });
});
