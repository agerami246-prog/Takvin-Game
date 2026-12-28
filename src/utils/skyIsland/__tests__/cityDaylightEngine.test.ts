import { describe, expect, it } from 'vitest';
import {
  SKY_ISLAND_CORE_DISTRICT_ID,
  SKY_ISLAND_DISTRICT_REGISTRY,
  SKY_ISLAND_GLOBAL_PHASE_NUMBER,
  SKY_ISLAND_ROADMAP_CURRENT_PHASE,
  constructSkyIslandCore,
  createDefaultSkyIslandCoreState,
  setSkyIslandAltitudeMode,
} from '../skyIslandCoreEngine';
import {
  SKY_ISLAND_SATELLITE_DISTRICT_ID,
  constructSatelliteIslets,
  createDefaultSatelliteIsletsState,
  setSatelliteIsletsMode,
} from '../satelliteIsletsInstancer';
import {
  SKY_ISLAND_DAYLIGHT_COST,
  SKY_ISLAND_DAYLIGHT_DISTRICT_ID,
  SKY_ISLAND_DAYLIGHT_FULL_SYNERGY_MULTIPLIER,
  SKY_ISLAND_DAYLIGHT_MIN_EFFICIENCY_FLOOR,
  SKY_ISLAND_DAYLIGHT_PARTIAL_SYNERGY_MULTIPLIER,
  SKY_ISLAND_DAYLIGHT_STORAGE_PREFIX,
  advanceCityDaylightTick,
  applyCityDaylightEnergyBonus,
  applyCityDaylightTradeBonus,
  applyCityDaylightWisdomBonus,
  cleanDaylightMirrors,
  clearCityDaylightState,
  computeCityDaylightRigInto,
  computeCityDaylightSnapshot,
  computeCityDaylightSnapshotInto,
  constructCityDaylight,
  createCityDaylightRigBuffer,
  createCityDaylightSnapshotBuffer,
  createDefaultCityDaylightState,
  getCityDaylightStorageKey,
  loadCityDaylightState,
  sanitizeCityDaylightState,
  saveCityDaylightState,
  setCityDaylightMode,
  shouldRenderCityDaylight3D,
} from '../cityDaylightEngine';
import {
  collectSubsystemLocalStateForSave,
  isSubsystemKeyForSave,
  listAllSubsystemKeysForSave,
  restoreSubsystemLocalStateForSave,
} from '../../unifiedSubsystemBackupEngine';
import { buildAutoGuideCatalog, searchOracleGuideCatalog } from '../../aiOracleGuideEngine';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('cityDaylightEngine (Roadmap 4 Phase 3/50 — Global Phase 133/200)', () => {
  it('aligns registry constants and enforces Phase 131 & 132 prerequisites, Lv.4 lock, and atomic build', () => {
    expect(SKY_ISLAND_ROADMAP_CURRENT_PHASE).toBeGreaterThanOrEqual(3);
    expect(SKY_ISLAND_GLOBAL_PHASE_NUMBER).toBeGreaterThanOrEqual(133);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[2].id).toBe(SKY_ISLAND_DAYLIGHT_DISTRICT_ID);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[2].roadmapFileRef).toBe('cityDaylightEngine.ts');
    expect(SKY_ISLAND_DISTRICT_REGISTRY[2].isActiveInCurrentBuild).toBe(true);

    const richSave = {
      schemaVersion: 2,
      id: 'save_day_1',
      gold: 2000,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: 16 },
      planet: { level: 4, resources: { energy: 1500 } },
      keepField: 'preserve-me',
    };

    // 1) Locked before Phase 131 core
    const noCore = constructCityDaylight(
      richSave,
      createDefaultSkyIslandCoreState(),
      createDefaultSatelliteIsletsState(),
    );
    expect(noCore.ok).toBe(false);
    expect(noCore.reason).toBe('core_required');
    expect(noCore.save.gold).toBe(2000);

    // Build Phase 131 core only
    const coreRes = constructSkyIslandCore(richSave, null, { nowIso: '2026-12-26T10:00:00.000Z' });
    expect(coreRes.ok).toBe(true);

    // 2) Locked before Phase 132 satellites
    const noSat = constructCityDaylight(
      coreRes.save,
      coreRes.state,
      createDefaultSatelliteIsletsState(),
    );
    expect(noSat.ok).toBe(false);
    expect(noSat.reason).toBe('satellites_required');
    expect(noSat.save.gold).toBe(coreRes.save.gold);

    // Build Phase 132 satellites
    const satRes = constructSatelliteIslets(coreRes.save, coreRes.state, null, {
      nowIso: '2026-12-26T10:05:00.000Z',
    });
    expect(satRes.ok).toBe(true);

    // 3) Level lock guard
    const lvLocked = constructCityDaylight(
      { ...satRes.save, houseUpgradeLevel: 3, planet: { level: 3, resources: { energy: 900 } } },
      satRes.coreState,
      satRes.satelliteState,
    );
    expect(lvLocked.ok).toBe(false);
    expect(lvLocked.reason).toBe('level_locked');

    // 4) Insufficient resources -> zero partial deduction
    const lowGold = constructCityDaylight(
      { ...satRes.save, gold: SKY_ISLAND_DAYLIGHT_COST.gold - 1 },
      satRes.coreState,
      satRes.satelliteState,
    );
    expect(lowGold.ok).toBe(false);
    expect(lowGold.reason).toBe('insufficient_gold');
    expect(lowGold.save.planet?.resources?.energy).toBe(satRes.save.planet?.resources?.energy);

    const lowEnergy = constructCityDaylight(
      {
        ...satRes.save,
        planet: { level: 4, resources: { energy: SKY_ISLAND_DAYLIGHT_COST.energy - 1 } },
      },
      satRes.coreState,
      satRes.satelliteState,
    );
    expect(lowEnergy.ok).toBe(false);
    expect(lowEnergy.reason).toBe('insufficient_energy');
    expect(lowEnergy.save.gold).toBe(satRes.save.gold);

    const lowMana = constructCityDaylight(
      {
        ...satRes.save,
        shopInventory: { manaStones: SKY_ISLAND_DAYLIGHT_COST.manaStones - 1 },
      },
      satRes.coreState,
      satRes.satelliteState,
    );
    expect(lowMana.ok).toBe(false);
    expect(lowMana.reason).toBe('insufficient_mana_stones');
    expect(lowMana.save.gold).toBe(satRes.save.gold);

    // 5) Valid atomic construction preserves schemaVersion: 2 and unrelated fields
    const okRes = constructCityDaylight(satRes.save, satRes.coreState, satRes.satelliteState, null, {
      nowIso: '2026-12-26T10:10:00.000Z',
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.reason).toBe('constructed');
    expect(okRes.save.schemaVersion).toBe(2);
    expect(okRes.save.keepField).toBe('preserve-me');
    expect(okRes.save.gold).toBe(satRes.save.gold - SKY_ISLAND_DAYLIGHT_COST.gold);
    expect(okRes.save.planet?.resources?.energy).toBe(
      satRes.save.planet!.resources!.energy - SKY_ISLAND_DAYLIGHT_COST.energy,
    );
    expect(okRes.save.shopInventory?.manaStones).toBe(
      satRes.save.shopInventory!.manaStones - SKY_ISLAND_DAYLIGHT_COST.manaStones,
    );
    expect(okRes.daylightState.isConstructed).toBe(true);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_CORE_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_SATELLITE_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_DAYLIGHT_DISTRICT_ID);

    // 6) Duplicate build rejected cleanly with zero extra deduction
    const dupRes = constructCityDaylight(
      okRes.save,
      okRes.coreState,
      satRes.satelliteState,
      okRes.daylightState,
    );
    expect(dupRes.ok).toBe(false);
    expect(dupRes.reason).toBe('already_constructed');
    expect(dupRes.save.gold).toBe(okRes.save.gold);
  });

  it('hydrates legacy Phase 131/132 saves cleanly without errors', () => {
    const legacyCore = {
      ...createDefaultSkyIslandCoreState(),
      isConstructed: true,
      builtDistrictIds: [SKY_ISLAND_CORE_DISTRICT_ID, SKY_ISLAND_SATELLITE_DISTRICT_ID],
      aetherStabilityPercent: 90,
    };
    const legacySat = {
      ...createDefaultSatelliteIsletsState(),
      isConstructed: true,
      tetherIntegrityPercent: 85,
    };
    const storage = createMemoryStorage();
    const loadedDaylight = loadCityDaylightState('legacy_132', storage);
    expect(loadedDaylight.isConstructed).toBe(false);
    expect(loadedDaylight.mirrorClarityPercent).toBe(100);

    const snap = computeCityDaylightSnapshot(
      {
        schemaVersion: 2,
        houseUpgradeLevel: 4,
        gold: 500,
        shopInventory: { manaStones: 5 },
        planet: { level: 4, resources: { energy: 400 } },
      },
      legacyCore,
      legacySat,
      loadedDaylight,
    );
    expect(snap.isCoreReady).toBe(true);
    expect(snap.isSatellitesReady).toBe(true);
    expect(snap.isConstructed).toBe(false);
    expect(snap.canConstructNow).toBe(true);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.energyBonusRatio).toBe(0);
  });

  it('isolates saveId and integrates with unifiedSubsystemBackupEngine (backup, remap, clear)', () => {
    const storage = createMemoryStorage();
    const saveA = 'sky_day_a';
    const saveB = 'sky_day_b';

    const stateA = setCityDaylightMode(
      {
        ...createDefaultCityDaylightState(),
        isConstructed: true,
        mirrorClarityPercent: 68,
      },
      'radiant_zenith',
    );
    saveCityDaylightState(stateA, saveA, storage, { emitEvent: false });

    const keyA = getCityDaylightStorageKey(saveA);
    expect(keyA).toBe(`${SKY_ISLAND_DAYLIGHT_STORAGE_PREFIX}${saveA}`);
    expect(loadCityDaylightState(saveA, storage).daylightMode).toBe('radiant_zenith');
    expect(loadCityDaylightState(saveB, storage).isConstructed).toBe(false);

    expect(isSubsystemKeyForSave(keyA, saveA)).toBe(true);
    expect(isSubsystemKeyForSave(keyA, saveB)).toBe(false);

    const collected = collectSubsystemLocalStateForSave(saveA, storage);
    expect(collected[keyA]).toBeDefined();

    const restored = restoreSubsystemLocalStateForSave(saveB, collected, {
      sourceSaveId: saveA,
      storageOverride: storage,
    });
    expect(restored.restoredKeys).toContain(getCityDaylightStorageKey(saveB));
    expect(loadCityDaylightState(saveB, storage).daylightMode).toBe('radiant_zenith');
    expect(loadCityDaylightState(saveB, storage).mirrorClarityPercent).toBe(68);

    const allKeysA = listAllSubsystemKeysForSave(saveA, storage);
    expect(allKeysA).toContain(keyA);

    clearCityDaylightState(saveA, storage);
    expect(loadCityDaylightState(saveA, storage).isConstructed).toBe(false);
    expect(loadCityDaylightState(saveB, storage).isConstructed).toBe(true);
  });

  it('balances 3 daylight modes, computes partial (x1.15) and full (x1.35) triple synergy, and enforces >= 0.6 floor', () => {
    const save = { houseUpgradeLevel: 4, planet: { level: 4, resources: { energy: 500 } } };
    const coreLane = {
      ...createDefaultSkyIslandCoreState(),
      isConstructed: true,
      builtDistrictIds: [
        SKY_ISLAND_CORE_DISTRICT_ID,
        SKY_ISLAND_SATELLITE_DISTRICT_ID,
        SKY_ISLAND_DAYLIGHT_DISTRICT_ID,
      ],
      altitudeMode: 'cloud_trade_lane' as const,
      aetherStabilityPercent: 100,
    };
    const satSolar = {
      ...createDefaultSatelliteIsletsState(),
      isConstructed: true,
      clusterMode: 'solar_relay_array' as const,
      tetherIntegrityPercent: 100,
    };
    const dayGolden = {
      ...createDefaultCityDaylightState(),
      isConstructed: true,
      daylightMode: 'golden_meridian' as const,
      mirrorClarityPercent: 100,
    };

    // Partial synergy: golden_meridian matches core cloud_trade_lane only
    const partialSnap = computeCityDaylightSnapshot(save, coreLane, satSolar, dayGolden);
    expect(partialSnap.synergyTier).toBe('partial');
    expect(partialSnap.synergyMultiplier).toBe(SKY_ISLAND_DAYLIGHT_PARTIAL_SYNERGY_MULTIPLIER);
    expect(partialSnap.energyBonusPercent).toBe(18);
    expect(partialSnap.tradeBonusPercent).toBe(16);

    // No synergy: radiant_zenith with cloud_trade_lane + anchor_quarry_drift
    const satQuarry = setSatelliteIsletsMode(satSolar, 'anchor_quarry_drift');
    const dayZenith = setCityDaylightMode(dayGolden, 'radiant_zenith');
    const noSynSnap = computeCityDaylightSnapshot(save, coreLane, satQuarry, dayZenith);
    expect(noSynSnap.synergyTier).toBe('none');
    expect(noSynSnap.synergyMultiplier).toBe(1);
    expect(noSynSnap.energyBonusPercent).toBe(28);
    expect(noSynSnap.wisdomBonusPercent).toBe(16);

    // Full triple synergy: golden_meridian + cloud_trade_lane + anchor_quarry_drift
    const fullGoldenSnap = computeCityDaylightSnapshot(save, coreLane, satQuarry, dayGolden);
    expect(fullGoldenSnap.synergyTier).toBe('full');
    expect(fullGoldenSnap.synergyMultiplier).toBe(SKY_ISLAND_DAYLIGHT_FULL_SYNERGY_MULTIPLIER);
    expect(fullGoldenSnap.energyBonusPercent).toBe(22);
    expect(fullGoldenSnap.tradeBonusPercent).toBe(19);

    // Recovery mode: amber_dawn_calm + low_canopy_shelter + statue_sanctuary_ring
    const coreShelter = setSkyIslandAltitudeMode(coreLane, 'low_canopy_shelter');
    const satStatue = setSatelliteIsletsMode(satSolar, 'statue_sanctuary_ring');
    const dayDawn = setCityDaylightMode({ ...dayGolden, mirrorClarityPercent: 50 }, 'amber_dawn_calm');
    const dawnSnap = computeCityDaylightSnapshot(save, coreShelter, satStatue, dayDawn);
    expect(dawnSnap.synergyTier).toBe('full');
    expect(dawnSnap.mirrorClarityDeltaPerTick).toBe(4);
    expect(dawnSnap.resilienceBonusPercent).toBeGreaterThan(0);
    const tickedDawn = advanceCityDaylightTick(dayDawn, coreShelter, satStatue);
    expect(tickedDawn.mirrorClarityPercent).toBe(54);

    // Anti soft-lock floor: 0% / 0% / 0% -> efficiencyFactor strictly 0.6
    const depletedCore = { ...coreLane, aetherStabilityPercent: 0 };
    const depletedSat = { ...satQuarry, tetherIntegrityPercent: 0 };
    let depletedDay: import('../cityDaylightEngine').CityDaylightState = dayZenith;
    for (let i = 0; i < 30; i += 1) {
      depletedDay = advanceCityDaylightTick(depletedDay, depletedCore, depletedSat);
    }
    expect(depletedDay.mirrorClarityPercent).toBe(0);
    const floorSnap = computeCityDaylightSnapshot(save, depletedCore, depletedSat, depletedDay);
    expect(floorSnap.efficiencyFactor).toBe(SKY_ISLAND_DAYLIGHT_MIN_EFFICIENCY_FLOOR);
    expect(floorSnap.isCriticalClarity).toBe(true);
    expect(floorSnap.energyBonusRatio).toBeGreaterThan(0);

    // Clean mirrors immutably restores clarity to 100%
    const cleaned = cleanDaylightMirrors(depletedDay, { nowIso: '2026-12-26T12:00:00.000Z' });
    expect(depletedDay.mirrorClarityPercent).toBe(0);
    expect(cleaned.mirrorClarityPercent).toBe(100);
    expect(cleaned.totalCleanings).toBe(1);
  });

  it('guards NaN/Infinity/negatives, enforces render guards, and keeps hot paths Zero-Allocation', () => {
    const poisoned = sanitizeCityDaylightState({
      isConstructed: true,
      daylightMode: 'bogus_mode' as never,
      mirrorClarityPercent: Number.NaN,
      totalCleanings: -7,
      ticksElapsed: Number.POSITIVE_INFINITY,
    });
    expect(poisoned.daylightMode).toBe('golden_meridian');
    expect(poisoned.mirrorClarityPercent).toBe(100);
    expect(poisoned.totalCleanings).toBe(0);
    expect(poisoned.ticksElapsed).toBe(0);

    const core = {
      ...createDefaultSkyIslandCoreState(),
      isConstructed: true,
      altitudeMode: 'cloud_trade_lane' as const,
      builtDistrictIds: [
        SKY_ISLAND_CORE_DISTRICT_ID,
        SKY_ISLAND_SATELLITE_DISTRICT_ID,
        SKY_ISLAND_DAYLIGHT_DISTRICT_ID,
      ],
    };
    const sat = {
      ...createDefaultSatelliteIsletsState(),
      isConstructed: true,
      clusterMode: 'anchor_quarry_drift' as const,
    };
    const save = { houseUpgradeLevel: Number.NaN, planet: { level: 5 } };
    expect(applyCityDaylightEnergyBonus(Number.NaN, save, core, sat, poisoned)).toBe(0);
    expect(applyCityDaylightEnergyBonus(-25, save, core, sat, poisoned)).toBe(0);
    expect(applyCityDaylightTradeBonus(Number.POSITIVE_INFINITY, save, core, sat, poisoned)).toBe(0);
    expect(applyCityDaylightWisdomBonus(100, save, core, sat, poisoned)).toBeCloseTo(108.1, 4);

    // Zero-Allocation snapshot & rig buffers reuse exact references
    const snapBuf = createCityDaylightSnapshotBuffer();
    expect(computeCityDaylightSnapshotInto(snapBuf, save, core, sat, poisoned)).toBe(snapBuf);

    const rigBuf = createCityDaylightRigBuffer();
    const r1 = computeCityDaylightRigInto(rigBuf, 'radiant_zenith', 88, 0.2, 10, false);
    expect(r1).toBe(rigBuf);
    const r1Spin = r1.prismSpinRad;
    expect(r1Spin).toBeGreaterThan(0);
    const rReduced = computeCityDaylightRigInto(rigBuf, 'amber_dawn_calm', Number.NaN, -5, 99, true);
    expect(rReduced).toBe(rigBuf);
    expect(rReduced.prismSpinRad).toBe(0);
    expect(Number.isFinite(rReduced.sunIntensity)).toBe(true);

    // Render guards (0 extra Draw Calls pre-build / Lv.1 / Hell / Underwater)
    expect(
      shouldRenderCityDaylight3D({
        isCoreConstructed: false,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderCityDaylight3D({
        isCoreConstructed: true,
        isSatellitesConstructed: false,
        isDaylightConstructed: true,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderCityDaylight3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: false,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderCityDaylight3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        mainHouseLevel: 1,
      }),
    ).toBe(false);
    expect(
      shouldRenderCityDaylight3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        mainHouseLevel: 5,
        isHellModeActive: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderCityDaylight3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        mainHouseLevel: 5,
        isUnderwater: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderCityDaylight3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        mainHouseLevel: 4,
      }),
    ).toBe(true);
  });

  it('auto-exposes Phase 133 warm daylight entry in AI Oracle encyclopedia without dynamicModuleCount drift', () => {
    const catalog = buildAutoGuideCatalog();
    expect(catalog.dynamicModuleCount).toBe(0);
    const matches = searchOracleGuideCatalog(catalog, 'نورپردازی روز روشن');
    expect(matches.some((e) => e.id === 'pillar_sky_island_daylight')).toBe(true);
    expect(matches.find((e) => e.id === 'pillar_sky_island_daylight')?.actionTarget).toBe(
      'open_sky_island',
    );
  });
});
