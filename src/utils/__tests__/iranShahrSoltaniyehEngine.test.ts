import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getIranShahrMonumentById } from '../iranplanetRegistry';
import {
  getInitialIranShahrSaveData,
  type IranShahrSaveData,
} from '../iranShahrSaveEngine';
import {
  SOLTANIYEH_DOME_MONUMENT_ID,
  SOLTANIYEH_DOME_STORAGE_KEY,
  SOLTANIYEH_DEFAULT_OPERATIONAL_STATE,
  SOLTANIYEH_MAX_EVOLUTION_SCORE_BONUS_RATIO,
  SOLTANIYEH_MAX_MORALE_SCORE,
  SOLTANIYEH_MAX_ORIGIN_ENERGY_BONUS_RATIO,
  SOLTANIYEH_MAX_WISDOM_BONUS_RATIO,
  SOLTANIYEH_MAX_WONDER_PRESTIGE_POINTS,
  SOLTANIYEH_MIN_EFFICIENCY_FLOOR,
  SOLTANIYEH_MODE_PRESETS,
  SOLTANIYEH_RESTORATION_THRESHOLD_PERCENT,
  advanceSoltaniyehWeatheringTick,
  applySoltaniyehEvolutionOriginBoost,
  applySoltaniyehMoraleBonus,
  applySoltaniyehOriginEnergyBonus,
  applySoltaniyehWisdomBonus,
  applySoltaniyehWonderBuildingsBonus,
  computeSoltaniyehSnapshot,
  computeSoltaniyehSnapshotInto,
  constructSoltaniyehDome,
  getSoltaniyehStorageKey,
  isSoltaniyehConstructed,
  isSoltaniyehDomeMode,
  loadSoltaniyehOperationalState,
  restoreSoltaniyehTiles,
  sanitizeSoltaniyehOperationalState,
  saveSoltaniyehOperationalState,
  type SoltaniyehSnapshot,
} from '../iranShahrSoltaniyehEngine';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  clearIranShahrStorageForSaveId,
  collectIranShahrGameSaveBundle,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
} from '../iranShahrBundleEngine';
import { MARAGHEH_MONUMENT_ID } from '../iranShahrMaraghehEngine';
import { CTESIPHON_ARCH_MONUMENT_ID } from '../iranShahrCtesiphonEngine';
import { BISTOON_MONUMENT_ID } from '../iranShahrBistoonEngine';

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

describe('iranShahrSoltaniyehEngine (Phase 24 — Wave 4: Ancient Ritual & Culture, 104/200)', () => {
  beforeEach(() => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage,
      dispatchEvent: vi.fn(),
    });
  });

  it('matches exact registry ID and baseCost (gold 380, energy 190, stone 650)', () => {
    const spec = getIranShahrMonumentById(SOLTANIYEH_DOME_MONUMENT_ID);
    expect(spec).toBeDefined();
    expect(spec?.id).toBe('soltaniyeh_dome');
    expect(spec?.name).toBe('گنبد سلطانیه');
    expect(spec?.category).toBe('architecture');
    expect(spec?.era).toBe('ایلخانی');
    expect(spec?.festivalPriority).toBe(true);
    expect(spec?.baseCost).toEqual({ gold: 380, energy: 190, stone: 650 });
  });

  it('returns inactive zeroed snapshot and leaves values untouched before construction', () => {
    const save = createRichSave();
    const snap = computeSoltaniyehSnapshot(save, {
      domeMode: 'ascended_era_beacon',
      tileWeatheringPercent: 90,
    });

    expect(isSoltaniyehConstructed(save)).toBe(false);
    expect(snap.isConstructed).toBe(false);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.tileWeatheringPercent).toBe(0);
    expect(snap.needsTileRestoration).toBe(false);
    expect(snap.evolutionScoreBonusRatio).toBe(0);
    expect(snap.originEnergyBonusRatio).toBe(0);
    expect(snap.wisdomBonusRatio).toBe(0);
    expect(snap.wonderArchitectureBonusPoints).toBe(0);
    expect(snap.culturalMoraleBonusPoints).toBe(0);
    expect(snap.tileWeatheringRatePerTick).toBe(0);
    expect(snap.hasIlkhanateStarBridgeSynergy).toBe(false);
    expect(snap.hasImperialVaultDomeSynergy).toBe(false);
    expect(snap.hasEternalMonumentChronicleSynergy).toBe(false);

    expect(applySoltaniyehEvolutionOriginBoost(500, save)).toBe(500);
    expect(applySoltaniyehWonderBuildingsBonus(4, save)).toBe(4);
    expect(applySoltaniyehOriginEnergyBonus(100, save)).toBe(100);
    expect(applySoltaniyehWisdomBonus(80, save)).toBe(80);
    expect(applySoltaniyehMoraleBonus(72, save)).toBe(72);
  });

  it('constructs atomically, rejects insufficient resources, preserves schemaVersion: 2, and blocks duplicates', () => {
    const poorSave = createRichSave({
      gatheredPlunder: { gold: 379, energy: 190, stone: 650, rareRelics: [] },
    });
    const failed = constructSoltaniyehDome(poorSave);
    expect(failed.ok).toBe(false);
    expect(failed.reason).toBe('insufficient_resources');
    expect(poorSave.gatheredPlunder.gold).toBe(379);
    expect(isSoltaniyehConstructed(failed.nextSave)).toBe(false);

    const richSave = createRichSave({
      gatheredPlunder: { gold: 1000, energy: 500, stone: 1200, rareRelics: [] },
    });
    const built = constructSoltaniyehDome(richSave);
    expect(built.ok).toBe(true);
    expect(isSoltaniyehConstructed(built.nextSave)).toBe(true);
    expect(built.nextSave.gatheredPlunder.gold).toBe(620);
    expect(built.nextSave.gatheredPlunder.energy).toBe(310);
    expect(built.nextSave.gatheredPlunder.stone).toBe(550);
    expect(built.nextSave.schemaVersion).toBe(2);
    // Original save remains immutable
    expect(richSave.gatheredPlunder.gold).toBe(1000);
    expect(isSoltaniyehConstructed(richSave)).toBe(false);

    const duplicate = constructSoltaniyehDome(built.nextSave);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('already_built');
    expect(duplicate.nextSave.gatheredPlunder.gold).toBe(620);
  });

  it('compares tactical trade-offs accurately across all 3 dome modes', () => {
    const built = constructSoltaniyehDome(createRichSave()).nextSave;

    const balanced = computeSoltaniyehSnapshot(built, {
      domeMode: 'imperial_turquoise_dome',
      tileWeatheringPercent: 0,
    });
    const beacon = computeSoltaniyehSnapshot(built, {
      domeMode: 'ascended_era_beacon',
      tileWeatheringPercent: 0,
    });
    const sanctuary = computeSoltaniyehSnapshot(built, {
      domeMode: 'geometric_muqarnas_sanctuary',
      tileWeatheringPercent: 0,
    });

    // Mode 1: imperial_turquoise_dome (balanced, +2%/tick)
    expect(balanced.evolutionScoreBonusPercent).toBe(28);
    expect(balanced.originEnergyBonusPercent).toBe(22);
    expect(balanced.wisdomBonusPercent).toBe(18);
    expect(balanced.wonderArchitectureBonusPoints).toBe(2);
    expect(balanced.culturalMoraleBonusPoints).toBe(4);
    expect(balanced.tileWeatheringRatePerTick).toBe(2);

    // Mode 2: ascended_era_beacon (max evolution & origin energy, +5%/tick)
    expect(beacon.evolutionScoreBonusPercent).toBe(46);
    expect(beacon.originEnergyBonusPercent).toBe(36);
    expect(beacon.wisdomBonusPercent).toBe(0);
    expect(beacon.wonderArchitectureBonusPoints).toBe(4);
    expect(beacon.culturalMoraleBonusPoints).toBe(2);
    expect(beacon.tileWeatheringRatePerTick).toBe(5);
    expect(beacon.evolutionScoreBonusRatio).toBeGreaterThan(balanced.evolutionScoreBonusRatio);
    expect(beacon.originEnergyBonusRatio).toBeGreaterThan(balanced.originEnergyBonusRatio);
    expect(beacon.tileWeatheringRatePerTick).toBeGreaterThan(balanced.tileWeatheringRatePerTick);

    // Mode 3: geometric_muqarnas_sanctuary (stable/support, 0%/tick)
    expect(sanctuary.evolutionScoreBonusPercent).toBe(20);
    expect(sanctuary.originEnergyBonusPercent).toBe(14);
    expect(sanctuary.wisdomBonusPercent).toBe(30);
    expect(sanctuary.wonderArchitectureBonusPoints).toBe(2);
    expect(sanctuary.culturalMoraleBonusPoints).toBe(9);
    expect(sanctuary.tileWeatheringRatePerTick).toBe(0);
    expect(sanctuary.wisdomBonusRatio).toBeGreaterThan(balanced.wisdomBonusRatio);
    expect(sanctuary.culturalMoraleBonusPoints).toBeGreaterThan(balanced.culturalMoraleBonusPoints);

    // Bonus application helpers reflect mode presets
    expect(
      applySoltaniyehEvolutionOriginBoost(1000, built, {
        domeMode: 'ascended_era_beacon',
        tileWeatheringPercent: 0,
      }),
    ).toBe(1460);
    expect(
      applySoltaniyehWonderBuildingsBonus(5, built, {
        domeMode: 'ascended_era_beacon',
        tileWeatheringPercent: 0,
      }),
    ).toBe(9);
    expect(
      applySoltaniyehOriginEnergyBonus(100, built, {
        domeMode: 'ascended_era_beacon',
        tileWeatheringPercent: 0,
      }),
    ).toBe(136);
    expect(
      applySoltaniyehWisdomBonus(100, built, {
        domeMode: 'geometric_muqarnas_sanctuary',
        tileWeatheringPercent: 0,
      }),
    ).toBe(130);
    expect(
      applySoltaniyehMoraleBonus(80, built, {
        domeMode: 'geometric_muqarnas_sanctuary',
        tileWeatheringPercent: 0,
      }),
    ).toBe(89);
    expect(
      applySoltaniyehMoraleBonus(96, built, {
        domeMode: 'geometric_muqarnas_sanctuary',
        tileWeatheringPercent: 0,
      }),
    ).toBe(SOLTANIYEH_MAX_MORALE_SCORE);
  });

  it('manages tile weathering, restoration threshold (>=65%), soft-lock floor (>=0.6), and reset', () => {
    const built = constructSoltaniyehDome(createRichSave()).nextSave;

    const belowThreshold = computeSoltaniyehSnapshot(built, {
      domeMode: 'imperial_turquoise_dome',
      tileWeatheringPercent: SOLTANIYEH_RESTORATION_THRESHOLD_PERCENT - 0.1,
    });
    expect(belowThreshold.needsTileRestoration).toBe(false);

    const atThreshold = computeSoltaniyehSnapshot(built, {
      domeMode: 'imperial_turquoise_dome',
      tileWeatheringPercent: SOLTANIYEH_RESTORATION_THRESHOLD_PERCENT,
    });
    expect(atThreshold.needsTileRestoration).toBe(true);
    expect(atThreshold.efficiencyFactor).toBeCloseTo(0.74, 3);

    const maxWeathered = computeSoltaniyehSnapshot(built, {
      domeMode: 'ascended_era_beacon',
      tileWeatheringPercent: 100,
    });
    expect(maxWeathered.needsTileRestoration).toBe(true);
    expect(maxWeathered.efficiencyFactor).toBe(SOLTANIYEH_MIN_EFFICIENCY_FLOOR);
    expect(maxWeathered.evolutionScoreBonusRatio).toBeCloseTo(0.276, 3);
    expect(maxWeathered.originEnergyBonusRatio).toBeCloseTo(0.216, 3);
    expect(maxWeathered.wonderArchitectureBonusPoints).toBe(2);

    const restored = restoreSoltaniyehTiles({
      domeMode: 'ascended_era_beacon',
      tileWeatheringPercent: 88,
    });
    expect(restored).toEqual({
      domeMode: 'ascended_era_beacon',
      tileWeatheringPercent: 0,
    });

    const afterBeaconTick = advanceSoltaniyehWeatheringTick(
      { domeMode: 'ascended_era_beacon', tileWeatheringPercent: 97 },
      built,
    );
    expect(afterBeaconTick.tileWeatheringPercent).toBe(100);

    const afterSanctuaryTick = advanceSoltaniyehWeatheringTick(
      { domeMode: 'geometric_muqarnas_sanctuary', tileWeatheringPercent: 25 },
      built,
    );
    expect(afterSanctuaryTick.tileWeatheringPercent).toBe(25);

    const unbuiltTick = advanceSoltaniyehWeatheringTick(
      { domeMode: 'ascended_era_beacon', tileWeatheringPercent: 15 },
      createRichSave(),
    );
    expect(unbuiltTick.tileWeatheringPercent).toBe(15);
  });

  it('activates all 3 monument synergies (Maragheh, Ctesiphon Arch, Bistoon) with caps and halved weathering', () => {
    const baseSave = constructSoltaniyehDome(createRichSave()).nextSave;

    // 1. Maragheh Observatory + Soltaniyeh Dome -> Ilkhanate Star & Dome (+14% evolution, +12% wisdom)
    const withMaragheh: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [MARAGHEH_MONUMENT_ID]: true,
      },
    };
    const marSnap = computeSoltaniyehSnapshot(withMaragheh, {
      domeMode: 'geometric_muqarnas_sanctuary',
      tileWeatheringPercent: 0,
    });
    expect(marSnap.hasIlkhanateStarBridgeSynergy).toBe(true);
    expect(marSnap.hasImperialVaultDomeSynergy).toBe(false);
    expect(marSnap.hasEternalMonumentChronicleSynergy).toBe(false);
    expect(marSnap.evolutionScoreBonusPercent).toBe(34); // 20 + 14
    expect(marSnap.wisdomBonusPercent).toBe(42); // 30 + 12 <= 50
    expect(marSnap.wisdomBonusRatio).toBeLessThanOrEqual(SOLTANIYEH_MAX_WISDOM_BONUS_RATIO);

    // 2. Ctesiphon Arch (Wave 4) + Soltaniyeh Dome -> Imperial Vault & Dome (+12% evolution, +1 wonder, halved weathering)
    const withCtesiphon: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [CTESIPHON_ARCH_MONUMENT_ID]: true,
      },
    };
    const ctesSnap = computeSoltaniyehSnapshot(withCtesiphon, {
      domeMode: 'ascended_era_beacon',
      tileWeatheringPercent: 0,
    });
    expect(ctesSnap.hasImperialVaultDomeSynergy).toBe(true);
    expect(ctesSnap.evolutionScoreBonusPercent).toBe(58); // 46 + 12 <= 65
    expect(ctesSnap.wonderArchitectureBonusPoints).toBe(5); // 4 + 1 <= 6
    expect(ctesSnap.wonderArchitectureBonusPoints).toBeLessThanOrEqual(
      SOLTANIYEH_MAX_WONDER_PRESTIGE_POINTS,
    );
    expect(ctesSnap.tileWeatheringRatePerTick).toBe(2.5); // halved from 5
    expect(
      advanceSoltaniyehWeatheringTick(
        { domeMode: 'ascended_era_beacon', tileWeatheringPercent: 10 },
        withCtesiphon,
      ).tileWeatheringPercent,
    ).toBe(12.5);

    // 3. Bistoon Inscription (Wave 4) + Soltaniyeh Dome -> Eternal Monument Chronicle (+14% origin energy, +6 morale)
    const withBistoon: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [BISTOON_MONUMENT_ID]: true,
      },
    };
    const bistSnap = computeSoltaniyehSnapshot(withBistoon, {
      domeMode: 'ascended_era_beacon',
      tileWeatheringPercent: 0,
    });
    expect(bistSnap.hasEternalMonumentChronicleSynergy).toBe(true);
    expect(bistSnap.originEnergyBonusPercent).toBe(50); // 36 + 14 <= 55
    expect(bistSnap.originEnergyBonusRatio).toBeLessThanOrEqual(
      SOLTANIYEH_MAX_ORIGIN_ENERGY_BONUS_RATIO,
    );
    expect(bistSnap.culturalMoraleBonusPoints).toBe(8); // 2 + 6

    // Combined triple synergy hits evolution cap cleanly (46 + 14 + 12 = 72 -> capped at 65%)
    const allThree: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [MARAGHEH_MONUMENT_ID]: true,
        [CTESIPHON_ARCH_MONUMENT_ID]: true,
        [BISTOON_MONUMENT_ID]: true,
      },
    };
    const triSnap = computeSoltaniyehSnapshot(allThree, {
      domeMode: 'ascended_era_beacon',
      tileWeatheringPercent: 0,
    });
    expect(triSnap.hasIlkhanateStarBridgeSynergy).toBe(true);
    expect(triSnap.hasImperialVaultDomeSynergy).toBe(true);
    expect(triSnap.hasEternalMonumentChronicleSynergy).toBe(true);
    expect(triSnap.evolutionScoreBonusRatio).toBe(SOLTANIYEH_MAX_EVOLUTION_SCORE_BONUS_RATIO);
    expect(triSnap.evolutionScoreBonusPercent).toBe(65);
    expect(triSnap.originEnergyBonusPercent).toBe(50);
    expect(triSnap.wisdomBonusPercent).toBe(12);
    expect(triSnap.wonderArchitectureBonusPoints).toBe(5);
    expect(triSnap.culturalMoraleBonusPoints).toBe(8);
    expect(triSnap.tileWeatheringRatePerTick).toBe(2.5);
  });

  it('isolates saveId-scoped storage and integrates with iranShahrBundleEngine backup & cleanup', () => {
    expect(IRANSHAHR_ALL_BASE_STORAGE_KEYS).toContain(SOLTANIYEH_DOME_STORAGE_KEY);
    expect(getSoltaniyehStorageKey('save_alpha')).not.toBe(
      getSoltaniyehStorageKey('save_beta'),
    );

    saveSoltaniyehOperationalState(
      { domeMode: 'ascended_era_beacon', tileWeatheringPercent: 35 },
      'save_alpha',
    );
    saveSoltaniyehOperationalState(
      { domeMode: 'geometric_muqarnas_sanctuary', tileWeatheringPercent: 10 },
      'save_beta',
    );

    expect(loadSoltaniyehOperationalState('save_alpha')).toEqual({
      domeMode: 'ascended_era_beacon',
      tileWeatheringPercent: 35,
    });
    expect(loadSoltaniyehOperationalState('save_beta')).toEqual({
      domeMode: 'geometric_muqarnas_sanctuary',
      tileWeatheringPercent: 10,
    });

    const bundle = collectIranShahrGameSaveBundle('save_alpha');
    expect(bundle?.soltaniyehDome).toEqual({
      domeMode: 'ascended_era_beacon',
      tileWeatheringPercent: 35,
    });

    const sanitizedBundle = sanitizeIranShahrGameSaveBundle({
      save: createRichSave(),
      soltaniyehDome: { domeMode: 'invalid_mode', tileWeatheringPercent: 999 },
    });
    expect(sanitizedBundle?.soltaniyehDome).toEqual({
      domeMode: 'imperial_turquoise_dome',
      tileWeatheringPercent: 100,
    });

    clearIranShahrStorageForSaveId('save_alpha');
    expect(loadSoltaniyehOperationalState('save_alpha')).toEqual(
      SOLTANIYEH_DEFAULT_OPERATIONAL_STATE,
    );
    // save_beta remains untouched
    expect(loadSoltaniyehOperationalState('save_beta')).toEqual({
      domeMode: 'geometric_muqarnas_sanctuary',
      tileWeatheringPercent: 10,
    });

    const hydrated = hydrateIranShahrStorageFromGameSave('save_gamma', bundle, {
      overwrite: true,
    });
    expect(hydrated).toBe(true);
    expect(loadSoltaniyehOperationalState('save_gamma')).toEqual({
      domeMode: 'ascended_era_beacon',
      tileWeatheringPercent: 35,
    });
  });

  it('guards against NaN, Infinity, negative numbers, and malformed operational payloads', () => {
    const built = constructSoltaniyehDome(createRichSave()).nextSave;

    expect(isSoltaniyehDomeMode('imperial_turquoise_dome')).toBe(true);
    expect(isSoltaniyehDomeMode('invalid')).toBe(false);
    expect(sanitizeSoltaniyehOperationalState(null)).toEqual(
      SOLTANIYEH_DEFAULT_OPERATIONAL_STATE,
    );
    expect(
      sanitizeSoltaniyehOperationalState({
        domeMode: 99,
        tileWeatheringPercent: Number.NaN,
      }),
    ).toEqual(SOLTANIYEH_DEFAULT_OPERATIONAL_STATE);
    expect(
      sanitizeSoltaniyehOperationalState({
        domeMode: 'geometric_muqarnas_sanctuary',
        tileWeatheringPercent: -15,
      }),
    ).toEqual({ domeMode: 'geometric_muqarnas_sanctuary', tileWeatheringPercent: 0 });
    expect(
      sanitizeSoltaniyehOperationalState({
        domeMode: 'geometric_muqarnas_sanctuary',
        tileWeatheringPercent: Number.POSITIVE_INFINITY,
      }),
    ).toEqual({ domeMode: 'geometric_muqarnas_sanctuary', tileWeatheringPercent: 0 });

    expect(applySoltaniyehEvolutionOriginBoost(Number.NaN, built)).toBe(0);
    expect(applySoltaniyehEvolutionOriginBoost(-100, built)).toBe(0);
    expect(applySoltaniyehEvolutionOriginBoost(Number.POSITIVE_INFINITY, built)).toBe(0);
    expect(applySoltaniyehWonderBuildingsBonus(Number.NaN, built)).toBe(2);
    expect(applySoltaniyehWonderBuildingsBonus(-4, built)).toBe(2);
    expect(applySoltaniyehOriginEnergyBonus(Number.NaN, built)).toBe(0);
    expect(applySoltaniyehOriginEnergyBonus(-40, built)).toBe(0);
    expect(applySoltaniyehWisdomBonus(Number.POSITIVE_INFINITY, built)).toBe(0);
    expect(applySoltaniyehMoraleBonus(Number.NaN, built)).toBe(4);
    expect(applySoltaniyehMoraleBonus(-12, built)).toBe(4);
  });

  it('mutates target snapshot in-place with zero allocations in computeSoltaniyehSnapshotInto', () => {
    const built = constructSoltaniyehDome(createRichSave()).nextSave;
    const out: SoltaniyehSnapshot = computeSoltaniyehSnapshot(null);

    const ref1 = computeSoltaniyehSnapshotInto(out, built, {
      domeMode: 'ascended_era_beacon',
      tileWeatheringPercent: 20,
    });
    expect(ref1).toBe(out);
    expect(out.isConstructed).toBe(true);
    expect(out.domeMode).toBe('ascended_era_beacon');
    expect(out.efficiencyFactor).toBeCloseTo(0.92, 3);
    expect(SOLTANIYEH_MODE_PRESETS.ascended_era_beacon.evolutionScoreBonusRatio).toBe(0.46);

    const ref2 = computeSoltaniyehSnapshotInto(out, null, {
      domeMode: 'imperial_turquoise_dome',
      tileWeatheringPercent: 80,
    });
    expect(ref2).toBe(out);
    expect(out.isConstructed).toBe(false);
    expect(out.evolutionScoreBonusRatio).toBe(0);
    expect(out.originEnergyBonusRatio).toBe(0);
    expect(out.wisdomBonusRatio).toBe(0);
    expect(out.wonderArchitectureBonusPoints).toBe(0);
    expect(out.culturalMoraleBonusPoints).toBe(0);
    expect(out.tileWeatheringRatePerTick).toBe(0);
  });
});
