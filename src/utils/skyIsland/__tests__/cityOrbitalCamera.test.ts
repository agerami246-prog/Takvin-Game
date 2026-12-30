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
  SKY_ISLAND_CLOUDS_DISTRICT_ID,
  constructStylizedSkyClouds,
  createDefaultStylizedSkyCloudsState,
  setStylizedSkyCloudsMode,
} from '../stylizedSkyClouds';
import {
  CITY_ORBITAL_BEACON_ANCHORS,
  CITY_ORBITAL_CAMERA_MODE_PRESETS,
  SKY_ISLAND_ORBITAL_CAMERA_COST,
  SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID,
  SKY_ISLAND_ORBITAL_CAMERA_MIN_EFFICIENCY_FLOOR,
  SKY_ISLAND_ORBITAL_CAMERA_STORAGE_PREFIX,
  SKY_ISLAND_ORBITAL_DOUBLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_ORBITAL_QUADRUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_ORBITAL_QUINTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_ORBITAL_TRIPLE_SYNERGY_MULTIPLIER,
  advanceCityOrbitalCameraTick,
  applyCityOrbitalCameraEnergyBonus,
  applyCityOrbitalCameraTradeBonus,
  applyCityOrbitalCameraWisdomBonus,
  calibrateCityOrbitalCamera,
  clearCityOrbitalCameraState,
  computeCityOrbitalCameraSnapshot,
  computeCityOrbitalCameraSnapshotInto,
  computeOrbitalBeaconTransformInto,
  computeOrbitalCameraPoseInto,
  constructCityOrbitalCamera,
  createCityOrbitalCameraSnapshotBuffer,
  createDefaultCityOrbitalCameraState,
  createOrbitalBeaconTransformBuffer,
  createOrbitalCameraPoseBuffer,
  getCityOrbitalCameraStorageKey,
  getOrbitalBeaconCountForQuality,
  loadCityOrbitalCameraState,
  sanitizeCityOrbitalCameraState,
  saveCityOrbitalCameraState,
  setCityOrbitalCameraMode,
  shouldRenderCityOrbitalCamera3D,
  type CityOrbitalCameraState,
} from '../cityOrbitalCamera';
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

describe('cityOrbitalCamera (Roadmap 4 Phase 5/50 — Global Phase 135/200, Wave 1 Finale)', () => {
  it('aligns registry constants and enforces Phases 131–134 prerequisites, Lv.4 lock, and atomic build', () => {
    expect(SKY_ISLAND_ROADMAP_CURRENT_PHASE).toBeGreaterThanOrEqual(5);
    expect(SKY_ISLAND_GLOBAL_PHASE_NUMBER).toBeGreaterThanOrEqual(135);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[4].id).toBe(SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[4].roadmapFileRef).toBe('cityOrbitalCamera.ts');
    expect(SKY_ISLAND_DISTRICT_REGISTRY[4].isActiveInCurrentBuild).toBe(true);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[5].id).toBe('central_turquoise_canal');
    expect(SKY_ISLAND_DISTRICT_REGISTRY[5].roadmapFileRef).toBe('centralCanalMesh.ts');

    const richSave = {
      schemaVersion: 2,
      id: 'save_orbital_1',
      gold: 4000,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: 25 },
      planet: { level: 4, resources: { energy: 3000 } },
      keepField: 'preserve-me-135',
    };

    // 1) Locked before Phase 131 core
    const noCore = constructCityOrbitalCamera(
      richSave,
      createDefaultSkyIslandCoreState(),
      createDefaultSatelliteIsletsState(),
      createDefaultCityDaylightState(),
      createDefaultStylizedSkyCloudsState(),
    );
    expect(noCore.ok).toBe(false);
    expect(noCore.reason).toBe('core_required');
    expect(noCore.save.gold).toBe(4000);

    const coreRes = constructSkyIslandCore(richSave, null, { nowIso: '2026-12-26T11:00:00.000Z' });
    expect(coreRes.ok).toBe(true);

    // 2) Locked before Phase 132 satellites
    const noSat = constructCityOrbitalCamera(
      coreRes.save,
      coreRes.state,
      createDefaultSatelliteIsletsState(),
      createDefaultCityDaylightState(),
      createDefaultStylizedSkyCloudsState(),
    );
    expect(noSat.ok).toBe(false);
    expect(noSat.reason).toBe('satellites_required');
    expect(noSat.save.gold).toBe(coreRes.save.gold);

    const satRes = constructSatelliteIslets(coreRes.save, coreRes.state, null, {
      nowIso: '2026-12-26T11:05:00.000Z',
    });
    expect(satRes.ok).toBe(true);

    // 3) Locked before Phase 133 daylight
    const noDay = constructCityOrbitalCamera(
      satRes.save,
      satRes.coreState,
      satRes.satelliteState,
      createDefaultCityDaylightState(),
      createDefaultStylizedSkyCloudsState(),
    );
    expect(noDay.ok).toBe(false);
    expect(noDay.reason).toBe('daylight_required');

    const dayRes = constructCityDaylight(
      satRes.save,
      satRes.coreState,
      satRes.satelliteState,
      null,
      { nowIso: '2026-12-26T11:10:00.000Z' },
    );
    expect(dayRes.ok).toBe(true);

    // 4) Locked before Phase 134 clouds
    const noClouds = constructCityOrbitalCamera(
      dayRes.save,
      dayRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      createDefaultStylizedSkyCloudsState(),
    );
    expect(noClouds.ok).toBe(false);
    expect(noClouds.reason).toBe('clouds_required');
    expect(noClouds.save.gold).toBe(dayRes.save.gold);

    const cloudsRes = constructStylizedSkyClouds(
      dayRes.save,
      dayRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      null,
      { nowIso: '2026-12-26T11:15:00.000Z' },
    );
    expect(cloudsRes.ok).toBe(true);

    // 5) Level lock guard
    const lvLocked = constructCityOrbitalCamera(
      {
        ...cloudsRes.save,
        houseUpgradeLevel: 3,
        planet: { level: 3, resources: { energy: 1000 } },
      },
      cloudsRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
    );
    expect(lvLocked.ok).toBe(false);
    expect(lvLocked.reason).toBe('level_locked');

    // 6) Insufficient resources -> zero partial mutation
    const lowGold = constructCityOrbitalCamera(
      { ...cloudsRes.save, gold: SKY_ISLAND_ORBITAL_CAMERA_COST.gold - 1 },
      cloudsRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
    );
    expect(lowGold.ok).toBe(false);
    expect(lowGold.reason).toBe('insufficient_gold');
    expect(lowGold.save.planet?.resources?.energy).toBe(
      cloudsRes.save.planet?.resources?.energy,
    );

    const lowEnergy = constructCityOrbitalCamera(
      {
        ...cloudsRes.save,
        planet: { level: 4, resources: { energy: SKY_ISLAND_ORBITAL_CAMERA_COST.energy - 1 } },
      },
      cloudsRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
    );
    expect(lowEnergy.ok).toBe(false);
    expect(lowEnergy.reason).toBe('insufficient_energy');
    expect(lowEnergy.save.gold).toBe(cloudsRes.save.gold);

    const lowMana = constructCityOrbitalCamera(
      {
        ...cloudsRes.save,
        shopInventory: { manaStones: SKY_ISLAND_ORBITAL_CAMERA_COST.manaStones - 1 },
      },
      cloudsRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
    );
    expect(lowMana.ok).toBe(false);
    expect(lowMana.reason).toBe('insufficient_mana_stones');
    expect(lowMana.save.gold).toBe(cloudsRes.save.gold);

    // 7) Atomic construction preserves schemaVersion: 2 and unrelated fields
    const okRes = constructCityOrbitalCamera(
      cloudsRes.save,
      cloudsRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      null,
      { nowIso: '2026-12-26T11:20:00.000Z' },
    );
    expect(okRes.ok).toBe(true);
    expect(okRes.reason).toBe('constructed');
    expect(okRes.save.schemaVersion).toBe(2);
    expect(okRes.save.keepField).toBe('preserve-me-135');
    expect(okRes.save.gold).toBe(cloudsRes.save.gold - SKY_ISLAND_ORBITAL_CAMERA_COST.gold);
    expect(okRes.save.planet?.resources?.energy).toBe(
      cloudsRes.save.planet!.resources!.energy - SKY_ISLAND_ORBITAL_CAMERA_COST.energy,
    );
    expect(okRes.save.shopInventory?.manaStones).toBe(
      cloudsRes.save.shopInventory!.manaStones - SKY_ISLAND_ORBITAL_CAMERA_COST.manaStones,
    );
    expect(okRes.orbitalCameraState.isConstructed).toBe(true);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_CORE_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_SATELLITE_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_DAYLIGHT_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_CLOUDS_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID);

    // 8) Duplicate build rejected with zero extra deduction
    const dupRes = constructCityOrbitalCamera(
      okRes.save,
      okRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      okRes.orbitalCameraState,
    );
    expect(dupRes.ok).toBe(false);
    expect(dupRes.reason).toBe('already_constructed');
    expect(dupRes.save.gold).toBe(okRes.save.gold);
  });

  it('hydrates legacy Phases 131–134 saves cleanly without errors', () => {
    const legacyCore = {
      ...createDefaultSkyIslandCoreState(),
      isConstructed: true,
      builtDistrictIds: [
        SKY_ISLAND_CORE_DISTRICT_ID,
        SKY_ISLAND_SATELLITE_DISTRICT_ID,
        SKY_ISLAND_DAYLIGHT_DISTRICT_ID,
        SKY_ISLAND_CLOUDS_DISTRICT_ID,
      ],
      aetherStabilityPercent: 95,
    };
    const legacySat = {
      ...createDefaultSatelliteIsletsState(),
      isConstructed: true,
      tetherIntegrityPercent: 90,
    };
    const legacyDay = {
      ...createDefaultCityDaylightState(),
      isConstructed: true,
      mirrorClarityPercent: 86,
    };
    const legacyClouds = {
      ...createDefaultStylizedSkyCloudsState(),
      isConstructed: true,
      cloudHarmonyPercent: 88,
    };
    const storage = createMemoryStorage();
    const loadedCam = loadCityOrbitalCameraState('legacy_134', storage);
    expect(loadedCam.isConstructed).toBe(false);
    expect(loadedCam.lensCalibrationPercent).toBe(100);

    const snap = computeCityOrbitalCameraSnapshot(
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
      legacyClouds,
      loadedCam,
    );
    expect(snap.isCoreReady).toBe(true);
    expect(snap.isSatellitesReady).toBe(true);
    expect(snap.isDaylightReady).toBe(true);
    expect(snap.isCloudsReady).toBe(true);
    expect(snap.isConstructed).toBe(false);
    expect(snap.canConstructNow).toBe(true);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.energyBonusRatio).toBe(0);
    expect(snap.activeBeaconCount).toBe(0);
  });

  it('isolates saveId and integrates with unifiedSubsystemBackupEngine (backup, remap, clear)', () => {
    const storage = createMemoryStorage();
    const saveA = 'sky_orbital_a';
    const saveB = 'sky_orbital_b';

    const stateA = setCityOrbitalCameraMode(
      {
        ...createDefaultCityOrbitalCameraState(),
        isConstructed: true,
        lensCalibrationPercent: 58,
      },
      'survey_zenith_focus',
    );
    saveCityOrbitalCameraState(stateA, saveA, storage, { emitEvent: false });

    const keyA = getCityOrbitalCameraStorageKey(saveA);
    expect(keyA).toBe(`${SKY_ISLAND_ORBITAL_CAMERA_STORAGE_PREFIX}${saveA}`);
    expect(loadCityOrbitalCameraState(saveA, storage).cameraMode).toBe('survey_zenith_focus');
    expect(loadCityOrbitalCameraState(saveB, storage).isConstructed).toBe(false);

    expect(isSubsystemKeyForSave(keyA, saveA)).toBe(true);
    expect(isSubsystemKeyForSave(keyA, saveB)).toBe(false);

    const collected = collectSubsystemLocalStateForSave(saveA, storage);
    expect(collected[keyA]).toBeDefined();

    const restored = restoreSubsystemLocalStateForSave(saveB, collected, {
      storageOverride: storage,
    });
    expect(restored.remappedFromSaveId).toBe(saveA);
    expect(restored.restoredKeys).toContain(getCityOrbitalCameraStorageKey(saveB));
    expect(loadCityOrbitalCameraState(saveB, storage).cameraMode).toBe('survey_zenith_focus');
    expect(loadCityOrbitalCameraState(saveB, storage).lensCalibrationPercent).toBe(58);

    const allKeysA = listAllSubsystemKeysForSave(saveA, storage);
    expect(allKeysA).toContain(keyA);

    clearCityOrbitalCameraState(saveA, storage);
    expect(loadCityOrbitalCameraState(saveA, storage).isConstructed).toBe(false);
    expect(loadCityOrbitalCameraState(saveB, storage).isConstructed).toBe(true);
  });

  it('balances 3 camera modes, computes double/triple/quadruple/quintuple synergy, and enforces >= 0.6 floor', () => {
    const save = { houseUpgradeLevel: 4, planet: { level: 4, resources: { energy: 500 } } };
    const coreLane = {
      ...createDefaultSkyIslandCoreState(),
      isConstructed: true,
      builtDistrictIds: [
        SKY_ISLAND_CORE_DISTRICT_ID,
        SKY_ISLAND_SATELLITE_DISTRICT_ID,
        SKY_ISLAND_DAYLIGHT_DISTRICT_ID,
        SKY_ISLAND_CLOUDS_DISTRICT_ID,
        SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID,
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
    const cloudsMist = setStylizedSkyCloudsMode(cloudsCirrus, 'prism_mist_canopy');
    const camOrbit = {
      ...createDefaultCityOrbitalCameraState(),
      isConstructed: true,
      cameraMode: 'panoramic_trade_orbit' as const,
      lensCalibrationPercent: 100,
    };
    const camZenith = setCityOrbitalCameraMode(camOrbit, 'survey_zenith_focus');

    // 0 matches -> none
    const noneSnap = computeCityOrbitalCameraSnapshot(
      save,
      coreLane,
      satQuarry,
      dayGolden,
      cloudsCirrus,
      camZenith,
    );
    expect(noneSnap.synergyTier).toBe('none');
    expect(noneSnap.synergyMatchCount).toBe(0);
    expect(noneSnap.synergyMultiplier).toBe(1);
    expect(noneSnap.energyBonusPercent).toBe(28);
    expect(noneSnap.wisdomBonusPercent).toBe(24);

    // 1 match -> double (x1.10)
    const doubleSnap = computeCityOrbitalCameraSnapshot(
      save,
      coreLane,
      satSolar,
      dayZenith,
      cloudsMist,
      camOrbit,
    );
    expect(doubleSnap.synergyTier).toBe('double');
    expect(doubleSnap.synergyMatchCount).toBe(1);
    expect(doubleSnap.synergyMultiplier).toBe(SKY_ISLAND_ORBITAL_DOUBLE_SYNERGY_MULTIPLIER);

    // 2 matches -> triple (x1.20)
    const tripleSnap = computeCityOrbitalCameraSnapshot(
      save,
      coreLane,
      satQuarry,
      dayZenith,
      cloudsMist,
      camOrbit,
    );
    expect(tripleSnap.synergyTier).toBe('triple');
    expect(tripleSnap.synergyMatchCount).toBe(2);
    expect(tripleSnap.synergyMultiplier).toBe(SKY_ISLAND_ORBITAL_TRIPLE_SYNERGY_MULTIPLIER);

    // 3 matches -> quadruple (x1.32)
    const quadSnap = computeCityOrbitalCameraSnapshot(
      save,
      coreLane,
      satQuarry,
      dayGolden,
      cloudsMist,
      camOrbit,
    );
    expect(quadSnap.synergyTier).toBe('quadruple');
    expect(quadSnap.synergyMatchCount).toBe(3);
    expect(quadSnap.synergyMultiplier).toBe(SKY_ISLAND_ORBITAL_QUADRUPLE_SYNERGY_MULTIPLIER);

    // 4 matches -> quintuple (x1.45)
    const quinSnap = computeCityOrbitalCameraSnapshot(
      save,
      coreLane,
      satQuarry,
      dayGolden,
      cloudsCirrus,
      camOrbit,
    );
    expect(quinSnap.synergyTier).toBe('quintuple');
    expect(quinSnap.synergyMatchCount).toBe(4);
    expect(quinSnap.synergyMultiplier).toBe(SKY_ISLAND_ORBITAL_QUINTUPLE_SYNERGY_MULTIPLIER);
    expect(quinSnap.tradeBonusPercent).toBe(Math.round(0.24 * 1.45 * 100));

    // Recovery mode: serene_glide_overview recovers +4% calibration per tick
    const coreShelter = setSkyIslandAltitudeMode(coreLane, 'low_canopy_shelter');
    const satStatue = setSatelliteIsletsMode(satQuarry, 'statue_sanctuary_ring');
    const dayDawn = setCityDaylightMode(dayGolden, 'amber_dawn_calm');
    const cloudsVelvet = setStylizedSkyCloudsMode(cloudsCirrus, 'velvet_horizon_calm');
    const camSerene = setCityOrbitalCameraMode(
      { ...camOrbit, lensCalibrationPercent: 45 },
      'serene_glide_overview',
    );
    const sereneSnap = computeCityOrbitalCameraSnapshot(
      save,
      coreShelter,
      satStatue,
      dayDawn,
      cloudsVelvet,
      camSerene,
    );
    expect(sereneSnap.synergyTier).toBe('quintuple');
    expect(sereneSnap.calibrationDeltaPerTick).toBe(4);
    expect(sereneSnap.resilienceBonusPercent).toBeGreaterThan(0);
    const tickedSerene = advanceCityOrbitalCameraTick(
      camSerene,
      coreShelter,
      satStatue,
      dayDawn,
      cloudsVelvet,
    );
    expect(tickedSerene.lensCalibrationPercent).toBe(49);

    // Anti soft-lock floor: 0% across all 5 layers -> efficiencyFactor strictly 0.6
    const depletedCore = { ...coreLane, aetherStabilityPercent: 0 };
    const depletedSat = { ...satQuarry, tetherIntegrityPercent: 0 };
    const depletedDay = { ...dayGolden, mirrorClarityPercent: 0 };
    const depletedClouds = { ...cloudsCirrus, cloudHarmonyPercent: 0 };
    let depletedCam: CityOrbitalCameraState = camZenith;
    for (let i = 0; i < 30; i += 1) {
      depletedCam = advanceCityOrbitalCameraTick(
        depletedCam,
        depletedCore,
        depletedSat,
        depletedDay,
        depletedClouds,
      );
    }
    expect(depletedCam.lensCalibrationPercent).toBe(0);
    const floorSnap = computeCityOrbitalCameraSnapshot(
      save,
      depletedCore,
      depletedSat,
      depletedDay,
      depletedClouds,
      depletedCam,
    );
    expect(floorSnap.efficiencyFactor).toBe(SKY_ISLAND_ORBITAL_CAMERA_MIN_EFFICIENCY_FLOOR);
    expect(floorSnap.isCriticalCalibration).toBe(true);
    expect(floorSnap.energyBonusRatio).toBeGreaterThan(0);

    // Calibrate restores immutably to 100%
    const calibrated = calibrateCityOrbitalCamera(depletedCam, {
      nowIso: '2026-12-26T12:30:00.000Z',
    });
    expect(depletedCam.lensCalibrationPercent).toBe(0);
    expect(calibrated.lensCalibrationPercent).toBe(100);
    expect(calibrated.totalCalibrations).toBe(1);
  });

  it('guards NaN/Infinity/negatives, clamps 360 orbital pose zoom, enforces render guards, and stays Zero-Allocation', () => {
    const poisoned = sanitizeCityOrbitalCameraState({
      isConstructed: true,
      cameraMode: 'invalid_mode' as never,
      lensCalibrationPercent: Number.NaN,
      totalCalibrations: -9,
      ticksElapsed: Number.POSITIVE_INFINITY,
    });
    expect(poisoned.cameraMode).toBe('panoramic_trade_orbit');
    expect(poisoned.lensCalibrationPercent).toBe(100);
    expect(poisoned.totalCalibrations).toBe(0);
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
        SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID,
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
    const clouds = {
      ...createDefaultStylizedSkyCloudsState(),
      isConstructed: true,
      cloudsMode: 'cirrus_trade_veil' as const,
    };
    const save = { houseUpgradeLevel: Number.NaN, planet: { level: 5 } };

    expect(
      applyCityOrbitalCameraEnergyBonus(Number.NaN, save, core, sat, day, clouds, poisoned),
    ).toBe(0);
    expect(applyCityOrbitalCameraEnergyBonus(-15, save, core, sat, day, clouds, poisoned)).toBe(0);
    expect(
      applyCityOrbitalCameraTradeBonus(
        Number.POSITIVE_INFINITY,
        save,
        core,
        sat,
        day,
        clouds,
        poisoned,
      ),
    ).toBe(0);
    expect(
      applyCityOrbitalCameraWisdomBonus(100, save, core, sat, day, clouds, poisoned),
    ).toBeCloseTo(117.4, 4);

    // Zero-Allocation snapshot, orbital pose & beacon buffers reuse exact references
    const snapBuf = createCityOrbitalCameraSnapshotBuffer();
    expect(
      computeCityOrbitalCameraSnapshotInto(snapBuf, save, core, sat, day, clouds, poisoned),
    ).toBe(snapBuf);

    const poseBuf = createOrbitalCameraPoseBuffer();
    const minPreset = CITY_ORBITAL_CAMERA_MODE_PRESETS.survey_zenith_focus;
    const pMin = computeOrbitalCameraPoseInto(poseBuf, 'survey_zenith_focus', -50, 12.5, false);
    expect(pMin).toBe(poseBuf);
    expect(pMin.distanceMeters).toBe(minPreset.zoomMinMeters);
    expect(pMin.azimuthRad).toBeGreaterThanOrEqual(0);
    expect(pMin.azimuthRad).toBeLessThan(Math.PI * 2);
    const pMax = computeOrbitalCameraPoseInto(
      poseBuf,
      'survey_zenith_focus',
      9999,
      Number.NaN,
      true,
    );
    expect(pMax).toBe(poseBuf);
    expect(pMax.distanceMeters).toBe(minPreset.zoomMaxMeters);
    expect(pMax.azimuthRad).toBe(0);

    const beaconBuf = createOrbitalBeaconTransformBuffer();
    const b1 = computeOrbitalBeaconTransformInto(beaconBuf, 0, 10, 'panoramic_trade_orbit', false);
    expect(b1).toBe(beaconBuf);
    const bReduced = computeOrbitalBeaconTransformInto(
      beaconBuf,
      0,
      99,
      'serene_glide_overview',
      true,
    );
    expect(bReduced).toBe(beaconBuf);
    expect(bReduced.rotX).toBe(0);

    // Quality scaling
    expect(getOrbitalBeaconCountForQuality('low', 'ultra_cool')).toBe(4);
    expect(getOrbitalBeaconCountForQuality('medium', 'balanced')).toBe(6);
    expect(getOrbitalBeaconCountForQuality('high', 'high_quality')).toBe(
      CITY_ORBITAL_BEACON_ANCHORS.length,
    );

    // Render guards (0 extra Draw Calls pre-build / Lv.1 / Hell / Underwater)
    expect(
      shouldRenderCityOrbitalCamera3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: false,
        isOrbitalCameraConstructed: true,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderCityOrbitalCamera3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: false,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderCityOrbitalCamera3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        mainHouseLevel: 1,
      }),
    ).toBe(false);
    expect(
      shouldRenderCityOrbitalCamera3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        mainHouseLevel: 5,
        isHellModeActive: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderCityOrbitalCamera3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        mainHouseLevel: 5,
        isUnderwater: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderCityOrbitalCamera3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        mainHouseLevel: 4,
      }),
    ).toBe(true);
  });

  it('auto-exposes Phase 135 orbital camera entry in AI Oracle encyclopedia without dynamicModuleCount drift', () => {
    const catalog = buildAutoGuideCatalog();
    expect(catalog.dynamicModuleCount).toBe(0);
    const matches = searchOracleGuideCatalog(catalog, 'دوربین مداری هوشمند');
    expect(matches.some((e) => e.id === 'pillar_sky_island_orbital_camera')).toBe(true);
    expect(matches.find((e) => e.id === 'pillar_sky_island_orbital_camera')?.actionTarget).toBe(
      'open_sky_island',
    );
  });
});
