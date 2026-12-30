/**
 * @file iranShahrPersepolisEngine.test.ts
 * @description Unit tests for Persepolis (Takht-e Jamshid) engine
 * (Iran-Shahr Planet, Roadmap 3, Phase 14 — Opener of Wave 3: Glory & Defense).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deserializeIranShahrSave,
  getInitialIranShahrSaveData,
  serializeIranShahrSave,
  setActiveIranShahrSaveId,
  unlockIranShahrMonumentInSave,
} from '../iranShahrSaveEngine';
import { PASARGADAE_MONUMENT_ID } from '../iranShahrPasargadaeEngine';
import { MARAGHEH_MONUMENT_ID } from '../iranShahrMaraghehEngine';
import { GUNDISHAPUR_MONUMENT_ID } from '../iranShahrGundishapurEngine';
import {
  PERSEPOLIS_CEREMONY_PRESETS,
  PERSEPOLIS_MIN_EFFICIENCY_FLOOR,
  PERSEPOLIS_MONUMENT_ID,
  PERSEPOLIS_RENEWAL_THRESHOLD_PERCENT,
  PERSEPOLIS_STORAGE_KEY,
  advancePersepolisProtocolTick,
  applyPersepolisDiplomacyCostDiscount,
  applyPersepolisDiplomacyStandingBonus,
  applyPersepolisMoraleBonus,
  applyPersepolisOriginEnergyBonus,
  computePersepolisSnapshot,
  computePersepolisSnapshotInto,
  constructPersepolis,
  getPersepolisStorageKey,
  isPersepolisConstructed,
  loadPersepolisOperationalState,
  renewPersepolisProtocols,
  savePersepolisOperationalState,
  type PersepolisSnapshot,
} from '../iranShahrPersepolisEngine';
import {
  WORLD_DIPLOMATIC_ACTION_COSTS,
  computeWorldDiplomacySnapshot,
  executeDiplomaticAction,
} from '../worldDiplomacyAndSectsEngine';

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
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      if (index < 0 || index >= store.size) return null;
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

class MockCustomEvent {
  type: string;
  detail: unknown;
  constructor(type: string, init?: { detail?: unknown }) {
    this.type = type;
    this.detail = init?.detail;
  }
}

function buildFundedInitialSave() {
  const base = getInitialIranShahrSaveData();
  return {
    ...base,
    gatheredPlunder: {
      ...base.gatheredPlunder,
      gold: 800,
      energy: 400,
      stone: 1000,
    },
  };
}

describe('IranShahrPersepolisEngine (Roadmap 3, Phase 14)', () => {
  beforeEach(() => {
    setActiveIranShahrSaveId(null);
  });

  afterEach(() => {
    setActiveIranShahrSaveId(null);
    vi.unstubAllGlobals();
  });

  it('reports unconstructed state safely with zero bonuses and pass-through helpers', () => {
    const initial = getInitialIranShahrSaveData();
    expect(PERSEPOLIS_MONUMENT_ID).toBe('persepolis');
    expect(PERSEPOLIS_STORAGE_KEY).toBe('takvin_iranshahr_persepolis_op_v1');
    expect(isPersepolisConstructed(initial)).toBe(false);

    const snapshot = computePersepolisSnapshot(initial);
    expect(snapshot.isConstructed).toBe(false);
    expect(snapshot.efficiencyFactor).toBe(0);
    expect(snapshot.needsProtocolRenewal).toBe(false);
    expect(snapshot.hasAchaemenidLegacySynergy).toBe(false);
    expect(snapshot.hasImperialEnlightenmentSynergy).toBe(false);
    expect(snapshot.originEnergyBonusRatio).toBe(0);
    expect(snapshot.originEnergyBonusPercent).toBe(0);
    expect(snapshot.diplomacyStandingBonus).toBe(0);
    expect(snapshot.diplomacyCostDiscountRatio).toBe(0);
    expect(snapshot.diplomacyCostDiscountPercent).toBe(0);
    expect(snapshot.moraleBonus).toBe(0);
    expect(snapshot.protocolFatigueRatePerTick).toBe(0);

    expect(applyPersepolisOriginEnergyBonus(100, initial)).toBe(100);
    expect(applyPersepolisDiplomacyStandingBonus(50, initial)).toBe(50);
    expect(applyPersepolisDiplomacyCostDiscount(120, initial)).toBe(120);
    expect(applyPersepolisMoraleBonus(75, initial)).toBe(75);
  });

  it('constructs Persepolis atomically, deducts exact cost (500g, 250e, 800s), and prevents duplicate or underfunded builds', () => {
    const initial = buildFundedInitialSave();
    const built = constructPersepolis(initial);

    expect(built.ok).toBe(true);
    expect(built.reason).toBe('built');
    expect(isPersepolisConstructed(built.nextSave)).toBe(true);
    expect(built.nextSave.gatheredPlunder.gold).toBe(initial.gatheredPlunder.gold - 500);
    expect(built.nextSave.gatheredPlunder.energy).toBe(initial.gatheredPlunder.energy - 250);
    expect(built.nextSave.gatheredPlunder.stone).toBe(initial.gatheredPlunder.stone - 800);

    // Input save remains immutable
    expect(isPersepolisConstructed(initial)).toBe(false);

    // Duplicate build prevention
    const duplicate = constructPersepolis(built.nextSave);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('already_built');

    // Insufficient funds prevention (default initial save has 250g, 100e, 300s)
    const underfunded = constructPersepolis(getInitialIranShahrSaveData());
    expect(underfunded.ok).toBe(false);
    expect(underfunded.reason).toBe('insufficient_resources');
  });

  it('isolates Persepolis operational storage per saveId and preserves schemaVersion: 2', () => {
    const memoryStorage = createMemoryStorage();
    vi.stubGlobal('CustomEvent', MockCustomEvent);
    vi.stubGlobal('window', {
      localStorage: memoryStorage,
      dispatchEvent: vi.fn(),
    });

    expect(getPersepolisStorageKey('save_alpha')).toBe(
      `${PERSEPOLIS_STORAGE_KEY}_save_alpha`,
    );
    expect(getPersepolisStorageKey('save_beta')).toBe(
      `${PERSEPOLIS_STORAGE_KEY}_save_beta`,
    );

    savePersepolisOperationalState(
      { ceremonyMode: 'imperial_congress', protocolFatiguePercent: 45 },
      'save_alpha',
    );
    savePersepolisOperationalState(
      { ceremonyMode: 'sacred_hearth_focus', protocolFatiguePercent: 12 },
      'save_beta',
    );

    expect(loadPersepolisOperationalState('save_alpha')).toEqual({
      ceremonyMode: 'imperial_congress',
      protocolFatiguePercent: 45,
    });
    expect(loadPersepolisOperationalState('save_beta')).toEqual({
      ceremonyMode: 'sacred_hearth_focus',
      protocolFatiguePercent: 12,
    });
    expect(loadPersepolisOperationalState('save_clean')).toEqual({
      ceremonyMode: 'nowruz_tribute',
      protocolFatiguePercent: 0,
    });

    const built = constructPersepolis(buildFundedInitialSave()).nextSave;
    expect(built.schemaVersion).toBe(2);
    const roundTrip = deserializeIranShahrSave(serializeIranShahrSave(built));
    expect(roundTrip.schemaVersion).toBe(2);
    expect(roundTrip.unlockedMonuments[PERSEPOLIS_MONUMENT_ID]).toBe(true);
  });

  it('applies origin energy boost, diplomacy standing bonus (ceiling 100), and diplomacy cost discount (min 1)', () => {
    const built = constructPersepolis(buildFundedInitialSave()).nextSave;

    const nowruzOp = { ceremonyMode: 'nowruz_tribute' as const, protocolFatiguePercent: 0 };
    expect(applyPersepolisOriginEnergyBonus(100, built, nowruzOp)).toBe(130);
    expect(applyPersepolisDiplomacyStandingBonus(50, built, nowruzOp)).toBe(65);
    expect(applyPersepolisDiplomacyStandingBonus(92, built, nowruzOp)).toBe(100);
    expect(applyPersepolisDiplomacyCostDiscount(120, built, nowruzOp)).toBe(96);
    expect(applyPersepolisDiplomacyCostDiscount(350, built, nowruzOp)).toBe(280);
    expect(applyPersepolisDiplomacyCostDiscount(1, built, nowruzOp)).toBe(1);
    expect(applyPersepolisDiplomacyCostDiscount(0, built, nowruzOp)).toBe(0);

    // Integrates cleanly with 50-city diplomacy engine
    const sampleCities = Array.from({ length: 50 }, (_, idx) => ({
      id: idx === 0 ? 'player_capital' : `native_city_${idx}`,
      name: idx === 0 ? 'پایتخت' : `شهر ${idx}`,
      x: idx * 10,
      y: 0,
      z: idx * 10,
      isCapital: idx === 0,
    }));
    const baseDiplomacy = computeWorldDiplomacySnapshot({
      cities: sampleCities,
      activeDecreeId: 'balanced_tax',
      currentGameDay: 10,
    });
    const congressOp = { ceremonyMode: 'imperial_congress' as const, protocolFatiguePercent: 0 };
    const boostedDiplomacy = computeWorldDiplomacySnapshot({
      cities: sampleCities,
      activeDecreeId: 'balanced_tax',
      currentGameDay: 10,
      adjustRelationScore: (score) =>
        applyPersepolisDiplomacyStandingBonus(score, built, congressOp),
    });
    expect(boostedDiplomacy.alliedCount).toBeGreaterThanOrEqual(baseDiplomacy.alliedCount);
    expect(boostedDiplomacy.warCount).toBeLessThanOrEqual(baseDiplomacy.warCount);

    const discountedEnvoyCost = applyPersepolisDiplomacyCostDiscount(
      WORLD_DIPLOMATIC_ACTION_COSTS.send_envoy,
      built,
      congressOp,
    );
    expect(discountedEnvoyCost).toBe(78); // 120 * (1 - 0.35) = 78
    const actionRes = executeDiplomaticAction({
      cityId: 'native_city_5',
      cityNameFa: 'شهر ۵',
      action: 'send_envoy',
      currentGold: 200,
      currentOverrides: {},
      effectiveCost: discountedEnvoyCost,
    });
    expect(actionRes.ok).toBe(true);
    expect(actionRes.nextGold).toBe(122);
  });

  it('compares tactical trade-offs across all 3 Apadana ceremony modes', () => {
    const built = constructPersepolis(buildFundedInitialSave()).nextSave;

    const nowruz = computePersepolisSnapshot(built, {
      ceremonyMode: 'nowruz_tribute',
      protocolFatiguePercent: 0,
    });
    const congress = computePersepolisSnapshot(built, {
      ceremonyMode: 'imperial_congress',
      protocolFatiguePercent: 0,
    });
    const hearth = computePersepolisSnapshot(built, {
      ceremonyMode: 'sacred_hearth_focus',
      protocolFatiguePercent: 0,
    });

    expect(nowruz.originEnergyBonusPercent).toBe(30);
    expect(nowruz.diplomacyStandingBonus).toBe(15);
    expect(nowruz.diplomacyCostDiscountPercent).toBe(20);
    expect(nowruz.moraleBonus).toBe(0);
    expect(nowruz.protocolFatigueRatePerTick).toBe(2);

    expect(congress.originEnergyBonusPercent).toBe(20);
    expect(congress.diplomacyStandingBonus).toBe(28);
    expect(congress.diplomacyCostDiscountPercent).toBe(35);
    expect(congress.moraleBonus).toBe(6);
    expect(congress.protocolFatigueRatePerTick).toBe(5);
    expect(applyPersepolisMoraleBonus(80, built, { ceremonyMode: 'imperial_congress', protocolFatiguePercent: 0 })).toBe(86);
    expect(applyPersepolisMoraleBonus(97, built, { ceremonyMode: 'imperial_congress', protocolFatiguePercent: 0 })).toBe(100);

    expect(hearth.originEnergyBonusPercent).toBe(48);
    expect(hearth.diplomacyStandingBonus).toBe(8);
    expect(hearth.diplomacyCostDiscountPercent).toBe(10);
    expect(hearth.moraleBonus).toBe(0);
    expect(hearth.protocolFatigueRatePerTick).toBe(0);
    expect(PERSEPOLIS_CEREMONY_PRESETS.sacred_hearth_focus.protocolFatigueRatePerTick).toBe(0);
  });

  it('manages court protocol fatigue, 0.6 efficiency floor without soft-lock, and renewal', () => {
    const built = constructPersepolis(buildFundedInitialSave()).nextSave;

    const afterTick = advancePersepolisProtocolTick(
      { ceremonyMode: 'imperial_congress', protocolFatiguePercent: 60 },
      built,
    );
    expect(afterTick.protocolFatiguePercent).toBe(65);

    const warnSnap = computePersepolisSnapshot(built, afterTick);
    expect(PERSEPOLIS_RENEWAL_THRESHOLD_PERCENT).toBe(65);
    expect(warnSnap.needsProtocolRenewal).toBe(true);

    // At 100% fatigue: efficiency floored at 0.6 (no soft-lock)
    const maxedSnap = computePersepolisSnapshot(built, {
      ceremonyMode: 'nowruz_tribute',
      protocolFatiguePercent: 100,
    });
    expect(maxedSnap.efficiencyFactor).toBe(PERSEPOLIS_MIN_EFFICIENCY_FLOOR);
    expect(maxedSnap.efficiencyFactor).toBe(0.6);
    expect(maxedSnap.originEnergyBonusPercent).toBe(18); // 30% * 0.6 = 18%
    expect(maxedSnap.diplomacyStandingBonus).toBe(9); // 15 * 0.6 = 9
    expect(maxedSnap.diplomacyCostDiscountPercent).toBe(12); // 20% * 0.6 = 12%

    const renewed = renewPersepolisProtocols(afterTick);
    expect(renewed.protocolFatiguePercent).toBe(0);
    expect(renewed.ceremonyMode).toBe('imperial_congress');
    expect(computePersepolisSnapshot(built, renewed).needsProtocolRenewal).toBe(false);
  });

  it('activates Achaemenid Legacy (Pasargadae + Persepolis) and Imperial Enlightenment (Persepolis + Maragheh + Gundishapur) synergies', () => {
    const base = constructPersepolis(buildFundedInitialSave()).nextSave;

    // 1. Achaemenid Legacy: Pasargadae + Persepolis
    const withPasargadae = unlockIranShahrMonumentInSave(base, PASARGADAE_MONUMENT_ID);
    const achaemenidSnap = computePersepolisSnapshot(withPasargadae, {
      ceremonyMode: 'nowruz_tribute',
      protocolFatiguePercent: 0,
    });
    expect(achaemenidSnap.hasAchaemenidLegacySynergy).toBe(true);
    expect(achaemenidSnap.hasImperialEnlightenmentSynergy).toBe(false);
    expect(achaemenidSnap.originEnergyBonusPercent).toBe(40); // 30% + 10%
    expect(achaemenidSnap.protocolFatigueRatePerTick).toBe(1); // 2 / 2

    const tickedAchaemenid = advancePersepolisProtocolTick(
      { ceremonyMode: 'imperial_congress', protocolFatiguePercent: 10 },
      withPasargadae,
    );
    expect(tickedAchaemenid.protocolFatiguePercent).toBe(12.5); // 10 + (5 / 2)

    // 2. Imperial Enlightenment: Persepolis + Maragheh + Gundishapur
    const withMaragheh = unlockIranShahrMonumentInSave(base, MARAGHEH_MONUMENT_ID);
    expect(computePersepolisSnapshot(withMaragheh).hasImperialEnlightenmentSynergy).toBe(false);

    const withEnlightenment = unlockIranShahrMonumentInSave(
      withMaragheh,
      GUNDISHAPUR_MONUMENT_ID,
    );
    const enlightenmentSnap = computePersepolisSnapshot(withEnlightenment, {
      ceremonyMode: 'nowruz_tribute',
      protocolFatiguePercent: 0,
    });
    expect(enlightenmentSnap.hasImperialEnlightenmentSynergy).toBe(true);
    expect(enlightenmentSnap.originEnergyBonusPercent).toBe(42); // 30% + 12%
    expect(enlightenmentSnap.diplomacyStandingBonus).toBe(25); // 15 + 10

    // Combined both synergies
    const withBoth = unlockIranShahrMonumentInSave(withEnlightenment, PASARGADAE_MONUMENT_ID);
    const combinedSnap = computePersepolisSnapshot(withBoth, {
      ceremonyMode: 'nowruz_tribute',
      protocolFatiguePercent: 0,
    });
    expect(combinedSnap.hasAchaemenidLegacySynergy).toBe(true);
    expect(combinedSnap.hasImperialEnlightenmentSynergy).toBe(true);
    expect(combinedSnap.originEnergyBonusPercent).toBe(52); // 30% + 10% + 12%
    expect(combinedSnap.diplomacyStandingBonus).toBe(25);
  });

  it('guards against NaN, Infinity, and negative inputs safely', () => {
    const built = constructPersepolis(buildFundedInitialSave()).nextSave;

    expect(applyPersepolisOriginEnergyBonus(Number.NaN, built)).toBe(0);
    expect(applyPersepolisOriginEnergyBonus(-40, built)).toBe(0);
    expect(Number.isFinite(applyPersepolisOriginEnergyBonus(Number.POSITIVE_INFINITY, built))).toBe(
      true,
    );

    expect(applyPersepolisDiplomacyStandingBonus(Number.NaN, built)).toBe(15);
    expect(applyPersepolisDiplomacyStandingBonus(-25, built)).toBe(15);
    expect(applyPersepolisDiplomacyStandingBonus(Number.POSITIVE_INFINITY, built)).toBe(100);

    expect(applyPersepolisDiplomacyCostDiscount(Number.NaN, built)).toBe(0);
    expect(applyPersepolisDiplomacyCostDiscount(-100, built)).toBe(0);
    expect(applyPersepolisDiplomacyCostDiscount(Number.POSITIVE_INFINITY, built)).toBe(0);

    expect(applyPersepolisMoraleBonus(Number.NaN, built, { ceremonyMode: 'imperial_congress', protocolFatiguePercent: 0 })).toBe(81);
    expect(applyPersepolisMoraleBonus(Number.POSITIVE_INFINITY, built, { ceremonyMode: 'imperial_congress', protocolFatiguePercent: 0 })).toBe(100);
  });

  it('performs zero-allocation mutation in computePersepolisSnapshotInto', () => {
    const built = constructPersepolis(buildFundedInitialSave()).nextSave;

    const preAllocated: PersepolisSnapshot = {
      isConstructed: false,
      ceremonyMode: 'nowruz_tribute',
      protocolFatiguePercent: 0,
      needsProtocolRenewal: false,
      efficiencyFactor: 0,
      hasAchaemenidLegacySynergy: false,
      hasImperialEnlightenmentSynergy: false,
      originEnergyBonusRatio: 0,
      originEnergyBonusPercent: 0,
      diplomacyStandingBonus: 0,
      diplomacyCostDiscountRatio: 0,
      diplomacyCostDiscountPercent: 0,
      moraleBonus: 0,
      protocolFatigueRatePerTick: 0,
    };

    const returned = computePersepolisSnapshotInto(preAllocated, built, {
      ceremonyMode: 'sacred_hearth_focus',
      protocolFatiguePercent: 0,
    });

    expect(returned).toBe(preAllocated);
    expect(preAllocated.isConstructed).toBe(true);
    expect(preAllocated.originEnergyBonusPercent).toBe(48);
    expect(preAllocated.diplomacyStandingBonus).toBe(8);
    expect(preAllocated.protocolFatigueRatePerTick).toBe(0);
  });

  it('safely loads and saves operational state when localStorage is unavailable', () => {
    const loadedDefault = loadPersepolisOperationalState();
    expect(loadedDefault.ceremonyMode).toBe('nowruz_tribute');
    expect(loadedDefault.protocolFatiguePercent).toBe(0);

    // Should not throw in node test environment without window
    savePersepolisOperationalState({
      ceremonyMode: 'imperial_congress',
      protocolFatiguePercent: 25,
    });
  });
});
