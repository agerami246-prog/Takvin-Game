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
  SKY_ISLAND_DAYLIGHT_DISTRICT_ID,
  constructCityDaylight,
  createDefaultCityDaylightState,
  setCityDaylightMode,
} from '../cityDaylightEngine';
import {
  SKY_ISLAND_CLOUDS_COST,
  SKY_ISLAND_CLOUDS_DISTRICT_ID,
  SKY_ISLAND_CLOUDS_DOUBLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_CLOUDS_MIN_EFFICIENCY_FLOOR,
  SKY_ISLAND_CLOUDS_QUADRUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_CLOUDS_STORAGE_PREFIX,
  SKY_ISLAND_CLOUDS_TRIPLE_SYNERGY_MULTIPLIER,
  STYLIZED_CLOUD_ANCHORS,
  advanceStylizedSkyCloudsTick,
  applyStylizedSkyCloudsEnergyBonus,
  applyStylizedSkyCloudsTradeBonus,
  applyStylizedSkyCloudsWisdomBonus,
  clearStylizedSkyCloudsState,
  computeSkyHorizonPaletteInto,
  computeStylizedCloudTransformInto,
  computeStylizedSkyCloudsSnapshot,
  computeStylizedSkyCloudsSnapshotInto,
  constructStylizedSkyClouds,
  createDefaultStylizedSkyCloudsState,
  createSkyHorizonPaletteBuffer,
  createStylizedCloudTransformBuffer,
  createStylizedSkyCloudsSnapshotBuffer,
  getStylizedCloudCountForQuality,
  getStylizedSkyCloudsStorageKey,
  harmonizeSkyClouds,
  loadStylizedSkyCloudsState,
  sanitizeStylizedSkyCloudsState,
  saveStylizedSkyCloudsState,
  setStylizedSkyCloudsMode,
  shouldRenderStylizedSkyClouds3D,
} from '../stylizedSkyClouds';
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

describe('stylizedSkyClouds (Roadmap 4 Phase 4/50 — Global Phase 134/200)', () => {
  it('aligns registry constants and enforces Phases 131–133 prerequisites, Lv.4 lock, and atomic build', () => {
    expect(SKY_ISLAND_ROADMAP_CURRENT_PHASE).toBeGreaterThanOrEqual(4);
    expect(SKY_ISLAND_GLOBAL_PHASE_NUMBER).toBeGreaterThanOrEqual(134);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[3].id).toBe(SKY_ISLAND_CLOUDS_DISTRICT_ID);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[3].roadmapFileRef).toBe('stylizedSkyClouds.ts');
    expect(SKY_ISLAND_DISTRICT_REGISTRY[3].isActiveInCurrentBuild).toBe(true);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[4].id).toBe('city_orbital_camera');

    const richSave = {
      schemaVersion: 2,
      id: 'save_clouds_1',
      gold: 3000,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: 20 },
      planet: { level: 4, resources: { energy: 2000 } },
      keepField: 'preserve-me',
    };

    // 1) Locked before Phase 131 core
    const noCore = constructStylizedSkyClouds(
      richSave,
      createDefaultSkyIslandCoreState(),
      createDefaultSatelliteIsletsState(),
      createDefaultCityDaylightState(),
    );
    expect(noCore.ok).toBe(false);
    expect(noCore.reason).toBe('core_required');
    expect(noCore.save.gold).toBe(3000);

    // Build Phase 131 core
    const coreRes = constructSkyIslandCore(richSave, null, { nowIso: '2026-12-26T10:00:00.000Z' });
    expect(coreRes.ok).toBe(true);

    // 2) Locked before Phase 132 satellites
    const noSat = constructStylizedSkyClouds(
      coreRes.save,
      coreRes.state,
      createDefaultSatelliteIsletsState(),
      createDefaultCityDaylightState(),
    );
    expect(noSat.ok).toBe(false);
    expect(noSat.reason).toBe('satellites_required');
    expect(noSat.save.gold).toBe(coreRes.save.gold);

    // Build Phase 132 satellites
    const satRes = constructSatelliteIslets(coreRes.save, coreRes.state, null, {
      nowIso: '2026-12-26T10:05:00.000Z',
    });
    expect(satRes.ok).toBe(true);

    // 3) Locked before Phase 133 daylight
    const noDaylight = constructStylizedSkyClouds(
      satRes.save,
      satRes.coreState,
      satRes.satelliteState,
      createDefaultCityDaylightState(),
    );
    expect(noDaylight.ok).toBe(false);
    expect(noDaylight.reason).toBe('daylight_required');
    expect(noDaylight.save.gold).toBe(satRes.save.gold);

    // Build Phase 133 daylight
    const dayRes = constructCityDaylight(
      satRes.save,
      satRes.coreState,
      satRes.satelliteState,
      null,
      { nowIso: '2026-12-26T10:10:00.000Z' },
    );
    expect(dayRes.ok).toBe(true);

    // 4) Level lock guard
    const lvLocked = constructStylizedSkyClouds(
      { ...dayRes.save, houseUpgradeLevel: 3, planet: { level: 3, resources: { energy: 1000 } } },
      dayRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
    );
    expect(lvLocked.ok).toBe(false);
    expect(lvLocked.reason).toBe('level_locked');

    // 5) Insufficient resources -> zero partial deduction
    const lowGold = constructStylizedSkyClouds(
      { ...dayRes.save, gold: SKY_ISLAND_CLOUDS_COST.gold - 1 },
      dayRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
    );
    expect(lowGold.ok).toBe(false);
    expect(lowGold.reason).toBe('insufficient_gold');
    expect(lowGold.save.planet?.resources?.energy).toBe(dayRes.save.planet?.resources?.energy);

    const lowEnergy = constructStylizedSkyClouds(
      {
        ...dayRes.save,
        planet: { level: 4, resources: { energy: SKY_ISLAND_CLOUDS_COST.energy - 1 } },
      },
      dayRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
    );
    expect(lowEnergy.ok).toBe(false);
    expect(lowEnergy.reason).toBe('insufficient_energy');
    expect(lowEnergy.save.gold).toBe(dayRes.save.gold);

    const lowMana = constructStylizedSkyClouds(
      {
        ...dayRes.save,
        shopInventory: { manaStones: SKY_ISLAND_CLOUDS_COST.manaStones - 1 },
      },
      dayRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
    );
    expect(lowMana.ok).toBe(false);
    expect(lowMana.reason).toBe('insufficient_mana_stones');
    expect(lowMana.save.gold).toBe(dayRes.save.gold);

    // 6) Valid atomic construction preserves schemaVersion: 2 and unrelated fields
    const okRes = constructStylizedSkyClouds(
      dayRes.save,
      dayRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      null,
      { nowIso: '2026-12-26T10:15:00.000Z' },
    );
    expect(okRes.ok).toBe(true);
    expect(okRes.reason).toBe('constructed');
    expect(okRes.save.schemaVersion).toBe(2);
    expect(okRes.save.keepField).toBe('preserve-me');
    expect(okRes.save.gold).toBe(dayRes.save.gold - SKY_ISLAND_CLOUDS_COST.gold);
    expect(okRes.save.planet?.resources?.energy).toBe(
      dayRes.save.planet!.resources!.energy - SKY_ISLAND_CLOUDS_COST.energy,
    );
    expect(okRes.save.shopInventory?.manaStones).toBe(
      dayRes.save.shopInventory!.manaStones - SKY_ISLAND_CLOUDS_COST.manaStones,
    );
    expect(okRes.cloudsState.isConstructed).toBe(true);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_CORE_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_SATELLITE_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_DAYLIGHT_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_CLOUDS_DISTRICT_ID);

    // 7) Duplicate build rejected cleanly with zero extra deduction
    const dupRes = constructStylizedSkyClouds(
      okRes.save,
      okRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      okRes.cloudsState,
    );
    expect(dupRes.ok).toBe(false);
    expect(dupRes.reason).toBe('already_constructed');
    expect(dupRes.save.gold).toBe(okRes.save.gold);
  });

  it('hydrates legacy Phases 131–133 saves cleanly without errors', () => {
    const legacyCore = {
      ...createDefaultSkyIslandCoreState(),
      isConstructed: true,
      builtDistrictIds: [
        SKY_ISLAND_CORE_DISTRICT_ID,
        SKY_ISLAND_SATELLITE_DISTRICT_ID,
        SKY_ISLAND_DAYLIGHT_DISTRICT_ID,
      ],
      aetherStabilityPercent: 92,
    };
    const legacySat = {
      ...createDefaultSatelliteIsletsState(),
      isConstructed: true,
      tetherIntegrityPercent: 88,
    };
    const legacyDay = {
      ...createDefaultCityDaylightState(),
      isConstructed: true,
      mirrorClarityPercent: 84,
    };
    const storage = createMemoryStorage();
    const loadedClouds = loadStylizedSkyCloudsState('legacy_133', storage);
    expect(loadedClouds.isConstructed).toBe(false);
    expect(loadedClouds.cloudHarmonyPercent).toBe(100);

    const snap = computeStylizedSkyCloudsSnapshot(
      {
        schemaVersion: 2,
        houseUpgradeLevel: 4,
        gold: 500,
        shopInventory: { manaStones: 5 },
        planet: { level: 4, resources: { energy: 400 } },
      },
      legacyCore,
      legacySat,
      legacyDay,
      loadedClouds,
    );
    expect(snap.isCoreReady).toBe(true);
    expect(snap.isSatellitesReady).toBe(true);
    expect(snap.isDaylightReady).toBe(true);
    expect(snap.isConstructed).toBe(false);
    expect(snap.canConstructNow).toBe(true);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.energyBonusRatio).toBe(0);
    expect(snap.activeCloudCount).toBe(0);
  });

  it('isolates saveId and integrates with unifiedSubsystemBackupEngine (backup, remap, clear)', () => {
    const storage = createMemoryStorage();
    const saveA = 'sky_clouds_a';
    const saveB = 'sky_clouds_b';

    const stateA = setStylizedSkyCloudsMode(
      {
        ...createDefaultStylizedSkyCloudsState(),
        isConstructed: true,
        cloudHarmonyPercent: 64,
      },
      'prism_mist_canopy',
    );
    saveStylizedSkyCloudsState(stateA, saveA, storage, { emitEvent: false });

    const keyA = getStylizedSkyCloudsStorageKey(saveA);
    expect(keyA).toBe(`${SKY_ISLAND_CLOUDS_STORAGE_PREFIX}${saveA}`);
    expect(loadStylizedSkyCloudsState(saveA, storage).cloudsMode).toBe('prism_mist_canopy');
    expect(loadStylizedSkyCloudsState(saveB, storage).isConstructed).toBe(false);

    expect(isSubsystemKeyForSave(keyA, saveA)).toBe(true);
    expect(isSubsystemKeyForSave(keyA, saveB)).toBe(false);

    const collected = collectSubsystemLocalStateForSave(saveA, storage);
    expect(collected[keyA]).toBeDefined();

    const restored = restoreSubsystemLocalStateForSave(saveB, collected, {
      sourceSaveId: saveA,
      storageOverride: storage,
    });
    expect(restored.restoredKeys).toContain(getStylizedSkyCloudsStorageKey(saveB));
    expect(loadStylizedSkyCloudsState(saveB, storage).cloudsMode).toBe('prism_mist_canopy');
    expect(loadStylizedSkyCloudsState(saveB, storage).cloudHarmonyPercent).toBe(64);

    const allKeysA = listAllSubsystemKeysForSave(saveA, storage);
    expect(allKeysA).toContain(keyA);

    clearStylizedSkyCloudsState(saveA, storage);
    expect(loadStylizedSkyCloudsState(saveA, storage).isConstructed).toBe(false);
    expect(loadStylizedSkyCloudsState(saveB, storage).isConstructed).toBe(true);
  });

  it('balances 3 cloud modes, computes double/triple/quadruple synergy, and enforces >= 0.6 floor', () => {
    const save = { houseUpgradeLevel: 4, planet: { level: 4, resources: { energy: 500 } } };
    const coreLane = {
      ...createDefaultSkyIslandCoreState(),
      isConstructed: true,
      builtDistrictIds: [
        SKY_ISLAND_CORE_DISTRICT_ID,
        SKY_ISLAND_SATELLITE_DISTRICT_ID,
        SKY_ISLAND_DAYLIGHT_DISTRICT_ID,
        SKY_ISLAND_CLOUDS_DISTRICT_ID,
      ],
      altitudeMode: 'cloud_trade_lane' as const,
      aetherStabilityPercent: 100,
    };
    const satQuarry = {
      ...createDefaultSatelliteIsletsState(),
      isConstructed: true,
      clusterMode: 'anchor_quarry_drift' as const,
      tetherIntegrityPercent: 100,
    };
    const satSolar = setSatelliteIsletsMode(satQuarry, 'solar_relay_array');
    const dayGolden = {
      ...createDefaultCityDaylightState(),
      isConstructed: true,
      daylightMode: 'golden_meridian' as const,
      mirrorClarityPercent: 100,
    };
    const dayZenith = setCityDaylightMode(dayGolden, 'radiant_zenith');
    const cloudsCirrus = {
      ...createDefaultStylizedSkyCloudsState(),
      isConstructed: true,
      cloudsMode: 'cirrus_trade_veil' as const,
      cloudHarmonyPercent: 100,
    };

    // 0 matches -> none (x1.0)
    const cloudsMist = setStylizedSkyCloudsMode(cloudsCirrus, 'prism_mist_canopy');
    const noneSnap = computeStylizedSkyCloudsSnapshot(
      save,
      coreLane,
      satQuarry,
      dayGolden,
      cloudsMist,
    );
    expect(noneSnap.synergyTier).toBe('none');
    expect(noneSnap.synergyMatchCount).toBe(0);
    expect(noneSnap.synergyMultiplier).toBe(1);
    expect(noneSnap.energyBonusPercent).toBe(26);
    expect(noneSnap.wisdomBonusPercent).toBe(20);

    // 1 match -> double (x1.12)
    const doubleSnap = computeStylizedSkyCloudsSnapshot(
      save,
      coreLane,
      satSolar,
      dayZenith,
      cloudsCirrus,
    );
    expect(doubleSnap.synergyTier).toBe('double');
    expect(doubleSnap.synergyMatchCount).toBe(1);
    expect(doubleSnap.synergyMultiplier).toBe(SKY_ISLAND_CLOUDS_DOUBLE_SYNERGY_MULTIPLIER);

    // 2 matches -> triple (x1.25)
    const tripleSnap = computeStylizedSkyCloudsSnapshot(
      save,
      coreLane,
      satQuarry,
      dayZenith,
      cloudsCirrus,
    );
    expect(tripleSnap.synergyTier).toBe('triple');
    expect(tripleSnap.synergyMatchCount).toBe(2);
    expect(tripleSnap.synergyMultiplier).toBe(SKY_ISLAND_CLOUDS_TRIPLE_SYNERGY_MULTIPLIER);

    // 3 matches -> quadruple (x1.4)
    const quadSnap = computeStylizedSkyCloudsSnapshot(
      save,
      coreLane,
      satQuarry,
      dayGolden,
      cloudsCirrus,
    );
    expect(quadSnap.synergyTier).toBe('quadruple');
    expect(quadSnap.synergyMatchCount).toBe(3);
    expect(quadSnap.synergyMultiplier).toBe(SKY_ISLAND_CLOUDS_QUADRUPLE_SYNERGY_MULTIPLIER);
    expect(quadSnap.tradeBonusPercent).toBe(Math.round(0.22 * 1.4 * 100));

    // Recovery mode: velvet_horizon_calm + low_canopy_shelter + statue_sanctuary_ring + amber_dawn_calm
    const coreShelter = setSkyIslandAltitudeMode(coreLane, 'low_canopy_shelter');
    const satStatue = setSatelliteIsletsMode(satQuarry, 'statue_sanctuary_ring');
    const dayDawn = setCityDaylightMode(dayGolden, 'amber_dawn_calm');
    const cloudsVelvet = setStylizedSkyCloudsMode(
      { ...cloudsCirrus, cloudHarmonyPercent: 50 },
      'velvet_horizon_calm',
    );
    const velvetSnap = computeStylizedSkyCloudsSnapshot(
      save,
      coreShelter,
      satStatue,
      dayDawn,
      cloudsVelvet,
    );
    expect(velvetSnap.synergyTier).toBe('quadruple');
    expect(velvetSnap.cloudHarmonyDeltaPerTick).toBe(4);
    expect(velvetSnap.resilienceBonusPercent).toBeGreaterThan(0);
    const tickedVelvet = advanceStylizedSkyCloudsTick(cloudsVelvet, coreShelter, satStatue, dayDawn);
    expect(tickedVelvet.cloudHarmonyPercent).toBe(54);

    // Anti soft-lock floor: 0% / 0% / 0% / 0% -> efficiencyFactor strictly 0.6
    const depletedCore = { ...coreLane, aetherStabilityPercent: 0 };
    const depletedSat = { ...satQuarry, tetherIntegrityPercent: 0 };
    const depletedDay = { ...dayGolden, mirrorClarityPercent: 0 };
    let depletedClouds: import('../stylizedSkyClouds').StylizedSkyCloudsState = cloudsMist;
    for (let i = 0; i < 30; i += 1) {
      depletedClouds = advanceStylizedSkyCloudsTick(
        depletedClouds,
        depletedCore,
        depletedSat,
        depletedDay,
      );
    }
    expect(depletedClouds.cloudHarmonyPercent).toBe(0);
    const floorSnap = computeStylizedSkyCloudsSnapshot(
      save,
      depletedCore,
      depletedSat,
      depletedDay,
      depletedClouds,
    );
    expect(floorSnap.efficiencyFactor).toBe(SKY_ISLAND_CLOUDS_MIN_EFFICIENCY_FLOOR);
    expect(floorSnap.isCriticalHarmony).toBe(true);
    expect(floorSnap.energyBonusRatio).toBeGreaterThan(0);

    // Harmonize restores immutably to 100%
    const harmonized = harmonizeSkyClouds(depletedClouds, {
      nowIso: '2026-12-26T12:00:00.000Z',
    });
    expect(depletedClouds.cloudHarmonyPercent).toBe(0);
    expect(harmonized.cloudHarmonyPercent).toBe(100);
    expect(harmonized.totalHarmonizations).toBe(1);
  });

  it('guards NaN/Infinity/negatives, enforces render guards, scales by quality, and stays Zero-Allocation', () => {
    const poisoned = sanitizeStylizedSkyCloudsState({
      isConstructed: true,
      cloudsMode: 'bogus_mode' as never,
      cloudHarmonyPercent: Number.NaN,
      totalHarmonizations: -12,
      ticksElapsed: Number.POSITIVE_INFINITY,
    });
    expect(poisoned.cloudsMode).toBe('cirrus_trade_veil');
    expect(poisoned.cloudHarmonyPercent).toBe(100);
    expect(poisoned.totalHarmonizations).toBe(0);
    expect(poisoned.ticksElapsed).toBe(0);

    const core = {
      ...createDefaultSkyIslandCoreState(),
      isConstructed: true,
      altitudeMode: 'cloud_trade_lane' as const,
      builtDistrictIds: [
        SKY_ISLAND_CORE_DISTRICT_ID,
        SKY_ISLAND_SATELLITE_DISTRICT_ID,
        SKY_ISLAND_DAYLIGHT_DISTRICT_ID,
        SKY_ISLAND_CLOUDS_DISTRICT_ID,
      ],
    };
    const sat = {
      ...createDefaultSatelliteIsletsState(),
      isConstructed: true,
      clusterMode: 'anchor_quarry_drift' as const,
    };
    const day = {
      ...createDefaultCityDaylightState(),
      isConstructed: true,
      daylightMode: 'golden_meridian' as const,
    };
    const save = { houseUpgradeLevel: Number.NaN, planet: { level: 5 } };
    expect(applyStylizedSkyCloudsEnergyBonus(Number.NaN, save, core, sat, day, poisoned)).toBe(0);
    expect(applyStylizedSkyCloudsEnergyBonus(-20, save, core, sat, day, poisoned)).toBe(0);
    expect(
      applyStylizedSkyCloudsTradeBonus(Number.POSITIVE_INFINITY, save, core, sat, day, poisoned),
    ).toBe(0);
    expect(applyStylizedSkyCloudsWisdomBonus(100, save, core, sat, day, poisoned)).toBeCloseTo(
      114,
      4,
    );

    // Zero-Allocation snapshot, transform & horizon palette buffers reuse exact references
    const snapBuf = createStylizedSkyCloudsSnapshotBuffer();
    expect(computeStylizedSkyCloudsSnapshotInto(snapBuf, save, core, sat, day, poisoned)).toBe(
      snapBuf,
    );

    const tfBuf = createStylizedCloudTransformBuffer();
    const t1 = computeStylizedCloudTransformInto(tfBuf, 0, 12.5, 'prism_mist_canopy', false);
    expect(t1).toBe(tfBuf);
    const t1X = t1.x;
    const tReduced = computeStylizedCloudTransformInto(tfBuf, 0, 99.0, 'velvet_horizon_calm', true);
    expect(tReduced).toBe(tfBuf);
    expect(tReduced.y).toBe(STYLIZED_CLOUD_ANCHORS[0].baseElevationOffset);
    expect(tReduced.x).not.toBe(t1X);

    const palBuf = createSkyHorizonPaletteBuffer();
    const p1 = computeSkyHorizonPaletteInto(palBuf, 'prism_mist_canopy', 82, 0.25, 14, false);
    expect(p1).toBe(palBuf);
    expect(Number.isFinite(p1.emissiveIntensity)).toBe(true);
    const pReduced = computeSkyHorizonPaletteInto(
      palBuf,
      'velvet_horizon_calm',
      Number.NaN,
      -2,
      88,
      true,
    );
    expect(pReduced).toBe(palBuf);
    expect(Number.isFinite(pReduced.emissiveIntensity)).toBe(true);

    // Quality scaling
    expect(getStylizedCloudCountForQuality('low', 'ultra_cool')).toBe(6);
    expect(getStylizedCloudCountForQuality('medium', 'balanced')).toBe(8);
    expect(getStylizedCloudCountForQuality('high', 'high_quality')).toBe(
      STYLIZED_CLOUD_ANCHORS.length,
    );

    // Render guards (0 extra Draw Calls pre-build / Lv.1 / Hell / Underwater)
    expect(
      shouldRenderStylizedSkyClouds3D({
        isCoreConstructed: false,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderStylizedSkyClouds3D({
        isCoreConstructed: true,
        isSatellitesConstructed: false,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderStylizedSkyClouds3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: false,
        isCloudsConstructed: true,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderStylizedSkyClouds3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: false,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderStylizedSkyClouds3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        mainHouseLevel: 1,
      }),
    ).toBe(false);
    expect(
      shouldRenderStylizedSkyClouds3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        mainHouseLevel: 5,
        isHellModeActive: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderStylizedSkyClouds3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        mainHouseLevel: 5,
        isUnderwater: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderStylizedSkyClouds3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        mainHouseLevel: 4,
      }),
    ).toBe(true);
  });

  it('auto-exposes Phase 134 stylized clouds entry in AI Oracle encyclopedia without dynamicModuleCount drift', () => {
    const catalog = buildAutoGuideCatalog();
    expect(catalog.dynamicModuleCount).toBe(0);
    const matches = searchOracleGuideCatalog(catalog, 'ابرهای استایلیزه');
    expect(matches.some((e) => e.id === 'pillar_sky_island_clouds')).toBe(true);
    expect(matches.find((e) => e.id === 'pillar_sky_island_clouds')?.actionTarget).toBe(
      'open_sky_island',
    );
  });
});
