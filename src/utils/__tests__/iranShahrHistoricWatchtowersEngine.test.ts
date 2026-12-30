import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getIranShahrMonumentById } from '../iranplanetRegistry';
import {
  getInitialIranShahrSaveData,
  type IranShahrSaveData,
} from '../iranShahrSaveEngine';
import {
  HISTORIC_WATCHTOWERS_MONUMENT_ID,
  HISTORIC_WATCHTOWERS_STORAGE_KEY,
  HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE,
  HISTORIC_WATCHTOWERS_MAX_CONSPIRACY_NEUTRALIZATION_RATIO,
  HISTORIC_WATCHTOWERS_MAX_DEFENSE_BONUS_RATIO,
  HISTORIC_WATCHTOWERS_MAX_EARLY_WARNING_BONUS_RATIO,
  HISTORIC_WATCHTOWERS_MAX_MORALE_SCORE,
  HISTORIC_WATCHTOWERS_MAX_SECURITY_BONUS_RATIO,
  HISTORIC_WATCHTOWERS_MIN_EFFICIENCY_FLOOR,
  HISTORIC_WATCHTOWERS_MODE_PRESETS,
  HISTORIC_WATCHTOWERS_RESTORATION_THRESHOLD_PERCENT,
  advanceHistoricWatchtowersWeatheringTick,
  applyHistoricWatchtowersConspiracyShield,
  applyHistoricWatchtowersDefenseBonus,
  applyHistoricWatchtowersEarlyWarningDamageReduction,
  applyHistoricWatchtowersMoraleBonus,
  applyHistoricWatchtowersSecurityBonus,
  computeHistoricWatchtowersSnapshot,
  computeHistoricWatchtowersSnapshotInto,
  constructHistoricWatchtowers,
  getHistoricWatchtowersStorageKey,
  isHistoricWatchtowersConstructed,
  isHistoricWatchtowersMode,
  loadHistoricWatchtowersOperationalState,
  restoreHistoricWatchtowersMasonry,
  sanitizeHistoricWatchtowersOperationalState,
  saveHistoricWatchtowersOperationalState,
  type HistoricWatchtowersSnapshot,
} from '../iranShahrHistoricWatchtowersEngine';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  clearIranShahrStorageForSaveId,
  collectIranShahrGameSaveBundle,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
} from '../iranShahrBundleEngine';
import { SOLTANIYEH_DOME_MONUMENT_ID } from '../iranShahrSoltaniyehEngine';
import { ARG_BAM_MONUMENT_ID } from '../iranShahrArgBamEngine';
import { ALAMUT_MONUMENT_ID } from '../iranShahrAlamutEngine';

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

describe('iranShahrHistoricWatchtowersEngine (Phase 25 — Wave 4: Ancient Ritual & Culture, 105/200)', () => {
  beforeEach(() => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage,
      dispatchEvent: vi.fn(),
    });
  });

  it('matches exact registry ID, metadata, and baseCost (gold 130, energy 60, stone 220)', () => {
    const spec = getIranShahrMonumentById(HISTORIC_WATCHTOWERS_MONUMENT_ID);
    expect(spec).toBeDefined();
    expect(spec?.id).toBe('historic_watchtowers');
    expect(spec?.name).toBe('برج‌های دیده‌بانی و مناره');
    expect(spec?.category).toBe('defense');
    expect(spec?.era).toBe('تاریخی');
    expect(spec?.festivalPriority).toBe(false);
    expect(spec?.baseCost).toEqual({ gold: 130, energy: 60, stone: 220 });
  });

  it('returns inactive zeroed snapshot and leaves values untouched before construction', () => {
    const save = createRichSave();
    const snap = computeHistoricWatchtowersSnapshot(save, {
      watchMode: 'high_alert_signal_chain',
      masonryWeatheringPercent: 90,
    });

    expect(isHistoricWatchtowersConstructed(save)).toBe(false);
    expect(snap.isConstructed).toBe(false);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.masonryWeatheringPercent).toBe(0);
    expect(snap.needsMasonryRestoration).toBe(false);
    expect(snap.urbanSecurityBonusRatio).toBe(0);
    expect(snap.earlyWarningBonusRatio).toBe(0);
    expect(snap.conspiracyNeutralizationRatio).toBe(0);
    expect(snap.defenseIntegrityBonusRatio).toBe(0);
    expect(snap.publicMoraleBonusPoints).toBe(0);
    expect(snap.masonryWeatheringRatePerTick).toBe(0);
    expect(snap.hasDomeMinaretHorizonSynergy).toBe(false);
    expect(snap.hasCitadelWatchtowerRingSynergy).toBe(false);
    expect(snap.hasEagleCounterespionageSynergy).toBe(false);

    expect(applyHistoricWatchtowersDefenseBonus(200, save)).toBe(200);
    expect(applyHistoricWatchtowersEarlyWarningDamageReduction(150, save)).toBe(150);
    expect(applyHistoricWatchtowersConspiracyShield(120, save)).toBe(120);
    expect(applyHistoricWatchtowersSecurityBonus(50, save)).toBe(50);
    expect(applyHistoricWatchtowersMoraleBonus(72, save)).toBe(72);
  });

  it('constructs atomically, rejects insufficient resources, preserves schemaVersion: 2, and blocks duplicates', () => {
    const poorSave = createRichSave({
      gatheredPlunder: { gold: 129, energy: 60, stone: 220, rareRelics: [] },
    });
    const failed = constructHistoricWatchtowers(poorSave);
    expect(failed.ok).toBe(false);
    expect(failed.reason).toBe('insufficient_resources');
    expect(poorSave.gatheredPlunder.gold).toBe(129);
    expect(isHistoricWatchtowersConstructed(failed.nextSave)).toBe(false);

    const richSave = createRichSave({
      gatheredPlunder: { gold: 500, energy: 300, stone: 800, rareRelics: [] },
    });
    const built = constructHistoricWatchtowers(richSave);
    expect(built.ok).toBe(true);
    expect(isHistoricWatchtowersConstructed(built.nextSave)).toBe(true);
    expect(built.nextSave.gatheredPlunder.gold).toBe(370);
    expect(built.nextSave.gatheredPlunder.energy).toBe(240);
    expect(built.nextSave.gatheredPlunder.stone).toBe(580);
    expect(built.nextSave.schemaVersion).toBe(2);
    // Original save remains immutable
    expect(richSave.gatheredPlunder.gold).toBe(500);
    expect(isHistoricWatchtowersConstructed(richSave)).toBe(false);

    const duplicate = constructHistoricWatchtowers(built.nextSave);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('already_built');
    expect(duplicate.nextSave.gatheredPlunder.gold).toBe(370);
  });

  it('compares tactical trade-offs accurately across all 3 watch modes and applies bonuses', () => {
    const built = constructHistoricWatchtowers(createRichSave()).nextSave;

    const balanced = computeHistoricWatchtowersSnapshot(built, {
      watchMode: 'beacon_patrol',
      masonryWeatheringPercent: 0,
    });
    const highAlert = computeHistoricWatchtowersSnapshot(built, {
      watchMode: 'high_alert_signal_chain',
      masonryWeatheringPercent: 0,
    });
    const lantern = computeHistoricWatchtowersSnapshot(built, {
      watchMode: 'night_lantern_ward',
      masonryWeatheringPercent: 0,
    });

    // Mode 1: beacon_patrol (balanced, +2%/tick)
    expect(balanced.urbanSecurityBonusPercent).toBe(28);
    expect(balanced.earlyWarningBonusPercent).toBe(24);
    expect(balanced.conspiracyNeutralizationPercent).toBe(22);
    expect(balanced.defenseIntegrityBonusPercent).toBe(16);
    expect(balanced.publicMoraleBonusPoints).toBe(4);
    expect(balanced.masonryWeatheringRatePerTick).toBe(2);

    // Mode 2: high_alert_signal_chain (max output, +5%/tick)
    expect(highAlert.urbanSecurityBonusPercent).toBe(46);
    expect(highAlert.earlyWarningBonusPercent).toBe(44);
    expect(highAlert.conspiracyNeutralizationPercent).toBe(36);
    expect(highAlert.defenseIntegrityBonusPercent).toBe(28);
    expect(highAlert.publicMoraleBonusPoints).toBe(2);
    expect(highAlert.masonryWeatheringRatePerTick).toBe(5);
    expect(highAlert.urbanSecurityBonusRatio).toBeGreaterThan(balanced.urbanSecurityBonusRatio);
    expect(highAlert.earlyWarningBonusRatio).toBeGreaterThan(balanced.earlyWarningBonusRatio);
    expect(highAlert.masonryWeatheringRatePerTick).toBeGreaterThan(
      balanced.masonryWeatheringRatePerTick,
    );

    // Mode 3: night_lantern_ward (stable/support, 0%/tick)
    expect(lantern.urbanSecurityBonusPercent).toBe(20);
    expect(lantern.earlyWarningBonusPercent).toBe(18);
    expect(lantern.conspiracyNeutralizationPercent).toBe(30);
    expect(lantern.defenseIntegrityBonusPercent).toBe(12);
    expect(lantern.publicMoraleBonusPoints).toBe(8);
    expect(lantern.masonryWeatheringRatePerTick).toBe(0);
    expect(lantern.publicMoraleBonusPoints).toBeGreaterThan(balanced.publicMoraleBonusPoints);

    // Bonus application helpers reflect mode presets
    expect(
      applyHistoricWatchtowersDefenseBonus(1000, built, {
        watchMode: 'high_alert_signal_chain',
        masonryWeatheringPercent: 0,
      }),
    ).toBe(1280);
    expect(
      applyHistoricWatchtowersEarlyWarningDamageReduction(100, built, {
        watchMode: 'high_alert_signal_chain',
        masonryWeatheringPercent: 0,
      }),
    ).toBe(56);
    expect(
      applyHistoricWatchtowersConspiracyShield(100, built, {
        watchMode: 'high_alert_signal_chain',
        masonryWeatheringPercent: 0,
      }),
    ).toBe(64);
    expect(
      applyHistoricWatchtowersSecurityBonus(50, built, {
        watchMode: 'high_alert_signal_chain',
        masonryWeatheringPercent: 0,
      }),
    ).toBe(73);
    expect(
      applyHistoricWatchtowersMoraleBonus(80, built, {
        watchMode: 'night_lantern_ward',
        masonryWeatheringPercent: 0,
      }),
    ).toBe(88);
    expect(
      applyHistoricWatchtowersMoraleBonus(96, built, {
        watchMode: 'night_lantern_ward',
        masonryWeatheringPercent: 0,
      }),
    ).toBe(HISTORIC_WATCHTOWERS_MAX_MORALE_SCORE);
  });

  it('manages masonry weathering, restoration threshold (>=65%), soft-lock floor (>=0.6), and reset', () => {
    const built = constructHistoricWatchtowers(createRichSave()).nextSave;

    const belowThreshold = computeHistoricWatchtowersSnapshot(built, {
      watchMode: 'beacon_patrol',
      masonryWeatheringPercent: HISTORIC_WATCHTOWERS_RESTORATION_THRESHOLD_PERCENT - 0.1,
    });
    expect(belowThreshold.needsMasonryRestoration).toBe(false);

    const atThreshold = computeHistoricWatchtowersSnapshot(built, {
      watchMode: 'beacon_patrol',
      masonryWeatheringPercent: HISTORIC_WATCHTOWERS_RESTORATION_THRESHOLD_PERCENT,
    });
    expect(atThreshold.needsMasonryRestoration).toBe(true);
    expect(atThreshold.efficiencyFactor).toBeCloseTo(0.74, 3);

    const maxWeathered = computeHistoricWatchtowersSnapshot(built, {
      watchMode: 'high_alert_signal_chain',
      masonryWeatheringPercent: 100,
    });
    expect(maxWeathered.needsMasonryRestoration).toBe(true);
    expect(maxWeathered.efficiencyFactor).toBe(HISTORIC_WATCHTOWERS_MIN_EFFICIENCY_FLOOR);
    expect(maxWeathered.urbanSecurityBonusRatio).toBeCloseTo(0.276, 3);
    expect(maxWeathered.earlyWarningBonusRatio).toBeCloseTo(0.264, 3);
    expect(maxWeathered.conspiracyNeutralizationRatio).toBeCloseTo(0.216, 3);
    expect(maxWeathered.defenseIntegrityBonusRatio).toBeCloseTo(0.168, 3);

    const restored = restoreHistoricWatchtowersMasonry({
      watchMode: 'high_alert_signal_chain',
      masonryWeatheringPercent: 88,
    });
    expect(restored).toEqual({
      watchMode: 'high_alert_signal_chain',
      masonryWeatheringPercent: 0,
    });

    const afterHighAlertTick = advanceHistoricWatchtowersWeatheringTick(
      { watchMode: 'high_alert_signal_chain', masonryWeatheringPercent: 97 },
      built,
    );
    expect(afterHighAlertTick.masonryWeatheringPercent).toBe(100);

    const afterLanternTick = advanceHistoricWatchtowersWeatheringTick(
      { watchMode: 'night_lantern_ward', masonryWeatheringPercent: 25 },
      built,
    );
    expect(afterLanternTick.masonryWeatheringPercent).toBe(25);

    const unbuiltTick = advanceHistoricWatchtowersWeatheringTick(
      { watchMode: 'high_alert_signal_chain', masonryWeatheringPercent: 15 },
      createRichSave(),
    );
    expect(unbuiltTick.masonryWeatheringPercent).toBe(15);
  });

  it('activates all 3 monument synergies (Soltaniyeh Dome, Arg-e Bam, Alamut) with halved weathering and caps', () => {
    const baseSave = constructHistoricWatchtowers(createRichSave()).nextSave;

    // 1. Soltaniyeh Dome (Wave 4) + Watchtowers -> Minaret & Dome Horizon (+14% early warning, +8% security, halved weathering)
    const withSoltaniyeh: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [SOLTANIYEH_DOME_MONUMENT_ID]: true,
      },
    };
    const solSnap = computeHistoricWatchtowersSnapshot(withSoltaniyeh, {
      watchMode: 'high_alert_signal_chain',
      masonryWeatheringPercent: 0,
    });
    expect(solSnap.hasDomeMinaretHorizonSynergy).toBe(true);
    expect(solSnap.hasCitadelWatchtowerRingSynergy).toBe(false);
    expect(solSnap.hasEagleCounterespionageSynergy).toBe(false);
    expect(solSnap.earlyWarningBonusPercent).toBe(58); // 44 + 14 <= 60
    expect(solSnap.urbanSecurityBonusPercent).toBe(54); // 46 + 8 <= 65
    expect(solSnap.masonryWeatheringRatePerTick).toBe(2.5); // halved from 5
    expect(
      advanceHistoricWatchtowersWeatheringTick(
        { watchMode: 'high_alert_signal_chain', masonryWeatheringPercent: 10 },
        withSoltaniyeh,
      ).masonryWeatheringPercent,
    ).toBe(12.5);

    // 2. Arg-e Bam + Watchtowers -> Citadel Watchtower Ring (+14% defense, +12% security)
    const withBam: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [ARG_BAM_MONUMENT_ID]: true,
      },
    };
    const bamSnap = computeHistoricWatchtowersSnapshot(withBam, {
      watchMode: 'high_alert_signal_chain',
      masonryWeatheringPercent: 0,
    });
    expect(bamSnap.hasCitadelWatchtowerRingSynergy).toBe(true);
    expect(bamSnap.defenseIntegrityBonusPercent).toBe(42); // 28 + 14 <= 45
    expect(bamSnap.urbanSecurityBonusPercent).toBe(58); // 46 + 12 <= 65

    // 3. Alamut Castle + Watchtowers -> Eagle Watch & Counterespionage (+16% conspiracy neutralization, +5 morale)
    const withAlamut: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [ALAMUT_MONUMENT_ID]: true,
      },
    };
    const alamutSnap = computeHistoricWatchtowersSnapshot(withAlamut, {
      watchMode: 'high_alert_signal_chain',
      masonryWeatheringPercent: 0,
    });
    expect(alamutSnap.hasEagleCounterespionageSynergy).toBe(true);
    expect(alamutSnap.conspiracyNeutralizationPercent).toBe(52); // 36 + 16 <= 55
    expect(alamutSnap.publicMoraleBonusPoints).toBe(7); // 2 + 5

    // Combined triple synergy enforces security cap (46 + 8 + 12 = 66 -> capped at 65%)
    const allThree: IranShahrSaveData = {
      ...baseSave,
      unlockedMonuments: {
        ...baseSave.unlockedMonuments,
        [SOLTANIYEH_DOME_MONUMENT_ID]: true,
        [ARG_BAM_MONUMENT_ID]: true,
        [ALAMUT_MONUMENT_ID]: true,
      },
    };
    const triSnap = computeHistoricWatchtowersSnapshot(allThree, {
      watchMode: 'high_alert_signal_chain',
      masonryWeatheringPercent: 0,
    });
    expect(triSnap.hasDomeMinaretHorizonSynergy).toBe(true);
    expect(triSnap.hasCitadelWatchtowerRingSynergy).toBe(true);
    expect(triSnap.hasEagleCounterespionageSynergy).toBe(true);
    expect(triSnap.urbanSecurityBonusRatio).toBe(HISTORIC_WATCHTOWERS_MAX_SECURITY_BONUS_RATIO);
    expect(triSnap.urbanSecurityBonusPercent).toBe(65);
    expect(triSnap.earlyWarningBonusRatio).toBeLessThanOrEqual(
      HISTORIC_WATCHTOWERS_MAX_EARLY_WARNING_BONUS_RATIO,
    );
    expect(triSnap.conspiracyNeutralizationRatio).toBeLessThanOrEqual(
      HISTORIC_WATCHTOWERS_MAX_CONSPIRACY_NEUTRALIZATION_RATIO,
    );
    expect(triSnap.defenseIntegrityBonusRatio).toBeLessThanOrEqual(
      HISTORIC_WATCHTOWERS_MAX_DEFENSE_BONUS_RATIO,
    );
    expect(triSnap.masonryWeatheringRatePerTick).toBe(2.5);
  });

  it('isolates saveId-scoped storage and integrates with iranShahrBundleEngine backup & cleanup', () => {
    expect(IRANSHAHR_ALL_BASE_STORAGE_KEYS).toContain(HISTORIC_WATCHTOWERS_STORAGE_KEY);
    expect(getHistoricWatchtowersStorageKey('save_alpha')).not.toBe(
      getHistoricWatchtowersStorageKey('save_beta'),
    );

    saveHistoricWatchtowersOperationalState(
      { watchMode: 'high_alert_signal_chain', masonryWeatheringPercent: 35 },
      'save_alpha',
    );
    saveHistoricWatchtowersOperationalState(
      { watchMode: 'night_lantern_ward', masonryWeatheringPercent: 10 },
      'save_beta',
    );

    expect(loadHistoricWatchtowersOperationalState('save_alpha')).toEqual({
      watchMode: 'high_alert_signal_chain',
      masonryWeatheringPercent: 35,
    });
    expect(loadHistoricWatchtowersOperationalState('save_beta')).toEqual({
      watchMode: 'night_lantern_ward',
      masonryWeatheringPercent: 10,
    });

    const bundle = collectIranShahrGameSaveBundle('save_alpha');
    expect(bundle?.historicWatchtowers).toEqual({
      watchMode: 'high_alert_signal_chain',
      masonryWeatheringPercent: 35,
    });

    const sanitizedBundle = sanitizeIranShahrGameSaveBundle({
      save: createRichSave(),
      historicWatchtowers: { watchMode: 'invalid_mode', masonryWeatheringPercent: 999 },
    });
    expect(sanitizedBundle?.historicWatchtowers).toEqual({
      watchMode: 'beacon_patrol',
      masonryWeatheringPercent: 100,
    });

    clearIranShahrStorageForSaveId('save_alpha');
    expect(loadHistoricWatchtowersOperationalState('save_alpha')).toEqual(
      HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE,
    );
    // save_beta remains untouched
    expect(loadHistoricWatchtowersOperationalState('save_beta')).toEqual({
      watchMode: 'night_lantern_ward',
      masonryWeatheringPercent: 10,
    });

    const hydrated = hydrateIranShahrStorageFromGameSave('save_gamma', bundle, {
      overwrite: true,
    });
    expect(hydrated).toBe(true);
    expect(loadHistoricWatchtowersOperationalState('save_gamma')).toEqual({
      watchMode: 'high_alert_signal_chain',
      masonryWeatheringPercent: 35,
    });
  });

  it('guards against NaN, Infinity, negative numbers, and malformed operational payloads', () => {
    const built = constructHistoricWatchtowers(createRichSave()).nextSave;

    expect(isHistoricWatchtowersMode('beacon_patrol')).toBe(true);
    expect(isHistoricWatchtowersMode('invalid')).toBe(false);
    expect(sanitizeHistoricWatchtowersOperationalState(null)).toEqual(
      HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE,
    );
    expect(
      sanitizeHistoricWatchtowersOperationalState({
        watchMode: 99,
        masonryWeatheringPercent: Number.NaN,
      }),
    ).toEqual(HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE);
    expect(
      sanitizeHistoricWatchtowersOperationalState({
        watchMode: 'night_lantern_ward',
        masonryWeatheringPercent: -15,
      }),
    ).toEqual({ watchMode: 'night_lantern_ward', masonryWeatheringPercent: 0 });
    expect(
      sanitizeHistoricWatchtowersOperationalState({
        watchMode: 'night_lantern_ward',
        masonryWeatheringPercent: Number.POSITIVE_INFINITY,
      }),
    ).toEqual({ watchMode: 'night_lantern_ward', masonryWeatheringPercent: 0 });

    expect(applyHistoricWatchtowersDefenseBonus(Number.NaN, built)).toBe(0);
    expect(applyHistoricWatchtowersDefenseBonus(-100, built)).toBe(0);
    expect(applyHistoricWatchtowersDefenseBonus(Number.POSITIVE_INFINITY, built)).toBe(0);
    expect(applyHistoricWatchtowersEarlyWarningDamageReduction(Number.NaN, built)).toBe(0);
    expect(applyHistoricWatchtowersEarlyWarningDamageReduction(-40, built)).toBe(0);
    expect(applyHistoricWatchtowersConspiracyShield(Number.POSITIVE_INFINITY, built)).toBe(0);
    expect(applyHistoricWatchtowersSecurityBonus(Number.NaN, built)).toBe(0);
    expect(applyHistoricWatchtowersSecurityBonus(-20, built)).toBe(0);
    expect(applyHistoricWatchtowersMoraleBonus(Number.NaN, built)).toBe(4);
    expect(applyHistoricWatchtowersMoraleBonus(-12, built)).toBe(4);
  });

  it('mutates target snapshot in-place with zero allocations in computeHistoricWatchtowersSnapshotInto', () => {
    const built = constructHistoricWatchtowers(createRichSave()).nextSave;
    const out: HistoricWatchtowersSnapshot = computeHistoricWatchtowersSnapshot(null);

    const ref1 = computeHistoricWatchtowersSnapshotInto(out, built, {
      watchMode: 'high_alert_signal_chain',
      masonryWeatheringPercent: 20,
    });
    expect(ref1).toBe(out);
    expect(out.isConstructed).toBe(true);
    expect(out.watchMode).toBe('high_alert_signal_chain');
    expect(out.efficiencyFactor).toBeCloseTo(0.92, 3);
    expect(HISTORIC_WATCHTOWERS_MODE_PRESETS.high_alert_signal_chain.urbanSecurityBonusRatio).toBe(
      0.46,
    );

    const ref2 = computeHistoricWatchtowersSnapshotInto(out, null, {
      watchMode: 'beacon_patrol',
      masonryWeatheringPercent: 80,
    });
    expect(ref2).toBe(out);
    expect(out.isConstructed).toBe(false);
    expect(out.urbanSecurityBonusRatio).toBe(0);
    expect(out.earlyWarningBonusRatio).toBe(0);
    expect(out.conspiracyNeutralizationRatio).toBe(0);
    expect(out.defenseIntegrityBonusRatio).toBe(0);
    expect(out.publicMoraleBonusPoints).toBe(0);
    expect(out.masonryWeatheringRatePerTick).toBe(0);
  });
});
