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
  SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID,
  constructCityOrbitalCamera,
  createDefaultCityOrbitalCameraState,
  setCityOrbitalCameraMode,
} from '../cityOrbitalCamera';
import {
  CENTRAL_CANAL_BASE_RADIUS_METERS,
  CENTRAL_CANAL_COPING_SEGMENT_COUNT,
  CENTRAL_CANAL_MODE_PRESETS,
  CENTRAL_CANAL_SLUICE_GATE_COUNT,
  SKY_ISLAND_CANAL_DOUBLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_CANAL_QUADRUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_CANAL_QUINTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_CANAL_SEXTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_CANAL_TRIPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_CENTRAL_CANAL_COST,
  SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID,
  SKY_ISLAND_CENTRAL_CANAL_MIN_EFFICIENCY_FLOOR,
  SKY_ISLAND_CENTRAL_CANAL_STORAGE_PREFIX,
  advanceCentralCanalTick,
  applyCentralCanalEnergyBonus,
  applyCentralCanalTradeBonus,
  applyCentralCanalWisdomBonus,
  clearCentralCanalState,
  computeCentralCanalGeometrySpecInto,
  computeCentralCanalShimmerInto,
  computeCentralCanalSnapshot,
  computeCentralCanalSnapshotInto,
  constructCentralCanal,
  createCentralCanalGeometrySpecBuffer,
  createCentralCanalShimmerBuffer,
  createCentralCanalSnapshotBuffer,
  createDefaultCentralCanalState,
  getCentralCanalStorageKey,
  loadCentralCanalState,
  repairCentralCanalSeal,
  sanitizeCentralCanalState,
  saveCentralCanalState,
  setCentralCanalMode,
  shouldRenderCentralCanal3D,
  type CentralCanalState,
} from '../centralCanalMesh';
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

describe('centralCanalMesh (Roadmap 4 Phase 6/50 — Global Phase 136/200, Wave 2 Launch)', () => {
  it('aligns registry constants and enforces Wave-1 prerequisites (131–135), Lv.4 lock, and atomic build', () => {
    expect(SKY_ISLAND_ROADMAP_CURRENT_PHASE).toBeGreaterThanOrEqual(6);
    expect(SKY_ISLAND_GLOBAL_PHASE_NUMBER).toBeGreaterThanOrEqual(136);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[5].id).toBe(SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[5].roadmapFileRef).toBe('centralCanalMesh.ts');
    expect(SKY_ISLAND_DISTRICT_REGISTRY[5].isActiveInCurrentBuild).toBe(true);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[6].roadmapFileRef).toBe('stylizedWaterShader.ts');

    const richSave = {
      schemaVersion: 2,
      id: 'save_canal_1',
      gold: 5000,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: 30 },
      planet: { level: 4, resources: { energy: 4000 } },
      keepField: 'preserve-me-136',
    };

    // 1) Locked before Phase 131 core
    const noCore = constructCentralCanal(
      richSave,
      createDefaultSkyIslandCoreState(),
      createDefaultSatelliteIsletsState(),
      createDefaultCityDaylightState(),
      createDefaultStylizedSkyCloudsState(),
      createDefaultCityOrbitalCameraState(),
    );
    expect(noCore.ok).toBe(false);
    expect(noCore.reason).toBe('core_required');
    expect(noCore.save.gold).toBe(5000);

    const coreRes = constructSkyIslandCore(richSave, null, { nowIso: '2026-12-27T01:00:00.000Z' });
    expect(coreRes.ok).toBe(true);

    // 2) Locked before Phase 132 satellites
    const noSat = constructCentralCanal(
      coreRes.save,
      coreRes.state,
      createDefaultSatelliteIsletsState(),
      createDefaultCityDaylightState(),
      createDefaultStylizedSkyCloudsState(),
      createDefaultCityOrbitalCameraState(),
    );
    expect(noSat.ok).toBe(false);
    expect(noSat.reason).toBe('satellites_required');

    const satRes = constructSatelliteIslets(coreRes.save, coreRes.state, null, {
      nowIso: '2026-12-27T01:05:00.000Z',
    });
    expect(satRes.ok).toBe(true);

    // 3) Locked before Phase 133 daylight
    const noDay = constructCentralCanal(
      satRes.save,
      satRes.coreState,
      satRes.satelliteState,
      createDefaultCityDaylightState(),
      createDefaultStylizedSkyCloudsState(),
      createDefaultCityOrbitalCameraState(),
    );
    expect(noDay.ok).toBe(false);
    expect(noDay.reason).toBe('daylight_required');

    const dayRes = constructCityDaylight(
      satRes.save,
      satRes.coreState,
      satRes.satelliteState,
      null,
      { nowIso: '2026-12-27T01:10:00.000Z' },
    );
    expect(dayRes.ok).toBe(true);

    // 4) Locked before Phase 134 clouds
    const noClouds = constructCentralCanal(
      dayRes.save,
      dayRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      createDefaultStylizedSkyCloudsState(),
      createDefaultCityOrbitalCameraState(),
    );
    expect(noClouds.ok).toBe(false);
    expect(noClouds.reason).toBe('clouds_required');

    const cloudsRes = constructStylizedSkyClouds(
      dayRes.save,
      dayRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      null,
      { nowIso: '2026-12-27T01:15:00.000Z' },
    );
    expect(cloudsRes.ok).toBe(true);

    // 5) Locked before Phase 135 orbital camera
    const noCam = constructCentralCanal(
      cloudsRes.save,
      cloudsRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      createDefaultCityOrbitalCameraState(),
    );
    expect(noCam.ok).toBe(false);
    expect(noCam.reason).toBe('orbital_camera_required');
    expect(noCam.save.gold).toBe(cloudsRes.save.gold);

    const camRes = constructCityOrbitalCamera(
      cloudsRes.save,
      cloudsRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      null,
      { nowIso: '2026-12-27T01:20:00.000Z' },
    );
    expect(camRes.ok).toBe(true);

    // 6) Level lock guard
    const lvLocked = constructCentralCanal(
      {
        ...camRes.save,
        houseUpgradeLevel: 3,
        planet: { level: 3, resources: { energy: 1000 } },
      },
      camRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
    );
    expect(lvLocked.ok).toBe(false);
    expect(lvLocked.reason).toBe('level_locked');

    // 7) Insufficient resources -> zero partial mutation
    const lowGold = constructCentralCanal(
      { ...camRes.save, gold: SKY_ISLAND_CENTRAL_CANAL_COST.gold - 1 },
      camRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
    );
    expect(lowGold.ok).toBe(false);
    expect(lowGold.reason).toBe('insufficient_gold');
    expect(lowGold.save.planet?.resources?.energy).toBe(camRes.save.planet?.resources?.energy);

    const lowEnergy = constructCentralCanal(
      {
        ...camRes.save,
        planet: { level: 4, resources: { energy: SKY_ISLAND_CENTRAL_CANAL_COST.energy - 1 } },
      },
      camRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
    );
    expect(lowEnergy.ok).toBe(false);
    expect(lowEnergy.reason).toBe('insufficient_energy');
    expect(lowEnergy.save.gold).toBe(camRes.save.gold);

    const lowMana = constructCentralCanal(
      {
        ...camRes.save,
        shopInventory: { manaStones: SKY_ISLAND_CENTRAL_CANAL_COST.manaStones - 1 },
      },
      camRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
    );
    expect(lowMana.ok).toBe(false);
    expect(lowMana.reason).toBe('insufficient_mana_stones');
    expect(lowMana.save.gold).toBe(camRes.save.gold);

    // 8) Atomic construction preserves schemaVersion: 2 and unrelated fields
    const okRes = constructCentralCanal(
      camRes.save,
      camRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      null,
      { nowIso: '2026-12-27T01:25:00.000Z' },
    );
    expect(okRes.ok).toBe(true);
    expect(okRes.reason).toBe('constructed');
    expect(okRes.save.schemaVersion).toBe(2);
    expect(okRes.save.keepField).toBe('preserve-me-136');
    expect(okRes.save.gold).toBe(camRes.save.gold - SKY_ISLAND_CENTRAL_CANAL_COST.gold);
    expect(okRes.save.planet?.resources?.energy).toBe(
      camRes.save.planet!.resources!.energy - SKY_ISLAND_CENTRAL_CANAL_COST.energy,
    );
    expect(okRes.save.shopInventory?.manaStones).toBe(
      camRes.save.shopInventory!.manaStones - SKY_ISLAND_CENTRAL_CANAL_COST.manaStones,
    );
    expect(okRes.canalState.isConstructed).toBe(true);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_CORE_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_SATELLITE_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_DAYLIGHT_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_CLOUDS_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID);

    // 9) Duplicate build rejected with zero extra deduction
    const dupRes = constructCentralCanal(
      okRes.save,
      okRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      okRes.canalState,
    );
    expect(dupRes.ok).toBe(false);
    expect(dupRes.reason).toBe('already_constructed');
    expect(dupRes.save.gold).toBe(okRes.save.gold);
  });

  it('hydrates legacy Wave-1 saves (131–135) cleanly without errors', () => {
    const legacyCore = {
      ...createDefaultSkyIslandCoreState(),
      isConstructed: true,
      builtDistrictIds: [
        SKY_ISLAND_CORE_DISTRICT_ID,
        SKY_ISLAND_SATELLITE_DISTRICT_ID,
        SKY_ISLAND_DAYLIGHT_DISTRICT_ID,
        SKY_ISLAND_CLOUDS_DISTRICT_ID,
        SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID,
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
      mirrorClarityPercent: 88,
    };
    const legacyClouds = {
      ...createDefaultStylizedSkyCloudsState(),
      isConstructed: true,
      cloudHarmonyPercent: 90,
    };
    const legacyCam = {
      ...createDefaultCityOrbitalCameraState(),
      isConstructed: true,
      lensCalibrationPercent: 92,
    };
    const storage = createMemoryStorage();
    const loadedCanal = loadCentralCanalState('legacy_wave1_135', storage);
    expect(loadedCanal.isConstructed).toBe(false);
    expect(loadedCanal.stoneSealPercent).toBe(100);

    const snap = computeCentralCanalSnapshot(
      {
        schemaVersion: 2,
        houseUpgradeLevel: 4,
        gold: 600,
        shopInventory: { manaStones: 6 },
        planet: { level: 4, resources: { energy: 500 } },
      },
      legacyCore,
      legacySat,
      legacyDay,
      legacyClouds,
      legacyCam,
      loadedCanal,
    );
    expect(snap.isCoreReady).toBe(true);
    expect(snap.isSatellitesReady).toBe(true);
    expect(snap.isDaylightReady).toBe(true);
    expect(snap.isCloudsReady).toBe(true);
    expect(snap.isOrbitalCameraReady).toBe(true);
    expect(snap.isConstructed).toBe(false);
    expect(snap.canConstructNow).toBe(true);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.energyBonusRatio).toBe(0);
    expect(snap.tradeBonusRatio).toBe(0);
    expect(snap.wisdomBonusRatio).toBe(0);
  });

  it('isolates saveId and integrates with unifiedSubsystemBackupEngine (backup, remap, clear)', () => {
    const storage = createMemoryStorage();
    const saveA = 'sky_canal_a';
    const saveB = 'sky_canal_b';

    const stateA = setCentralCanalMode(
      {
        ...createDefaultCentralCanalState(),
        isConstructed: true,
        stoneSealPercent: 62,
      },
      'deep_basin_turbine',
    );
    saveCentralCanalState(stateA, saveA, storage, { emitEvent: false });

    const keyA = getCentralCanalStorageKey(saveA);
    expect(keyA).toBe(`${SKY_ISLAND_CENTRAL_CANAL_STORAGE_PREFIX}${saveA}`);
    expect(loadCentralCanalState(saveA, storage).canalMode).toBe('deep_basin_turbine');
    expect(loadCentralCanalState(saveB, storage).isConstructed).toBe(false);

    expect(isSubsystemKeyForSave(keyA, saveA)).toBe(true);
    expect(isSubsystemKeyForSave(keyA, saveB)).toBe(false);

    const collected = collectSubsystemLocalStateForSave(saveA, storage);
    expect(collected[keyA]).toBeDefined();

    const restored = restoreSubsystemLocalStateForSave(saveB, collected, {
      storageOverride: storage,
    });
    expect(restored.remappedFromSaveId).toBe(saveA);
    expect(restored.restoredKeys).toContain(getCentralCanalStorageKey(saveB));
    expect(loadCentralCanalState(saveB, storage).canalMode).toBe('deep_basin_turbine');
    expect(loadCentralCanalState(saveB, storage).stoneSealPercent).toBe(62);

    const allKeysA = listAllSubsystemKeysForSave(saveA, storage);
    expect(allKeysA).toContain(keyA);

    clearCentralCanalState(saveA, storage);
    expect(loadCentralCanalState(saveA, storage).isConstructed).toBe(false);
    expect(loadCentralCanalState(saveB, storage).isConstructed).toBe(true);
  });

  it('balances 3 canal modes, computes double..sextuple synergy, and enforces >= 0.6 anti-soft-lock floor', () => {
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
        SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID,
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
    const canalRing = {
      ...createDefaultCentralCanalState(),
      isConstructed: true,
      canalMode: 'azure_ring_circulation' as const,
      stoneSealPercent: 100,
    };
    const canalTurbine = setCentralCanalMode(canalRing, 'deep_basin_turbine');

    // 0 matches -> none
    const noneSnap = computeCentralCanalSnapshot(
      save,
      coreLane,
      satQuarry,
      dayGolden,
      cloudsCirrus,
      camOrbit,
      canalTurbine,
    );
    expect(noneSnap.synergyTier).toBe('none');
    expect(noneSnap.synergyMatchCount).toBe(0);
    expect(noneSnap.synergyMultiplier).toBe(1);
    expect(noneSnap.energyBonusPercent).toBe(30);
    expect(noneSnap.wisdomBonusPercent).toBe(20);

    // 1 match -> double (x1.10)
    const doubleSnap = computeCentralCanalSnapshot(
      save,
      coreLane,
      satSolar,
      dayZenith,
      cloudsMist,
      camZenith,
      canalRing,
    );
    expect(doubleSnap.synergyTier).toBe('double');
    expect(doubleSnap.synergyMatchCount).toBe(1);
    expect(doubleSnap.synergyMultiplier).toBe(SKY_ISLAND_CANAL_DOUBLE_SYNERGY_MULTIPLIER);

    // 2 matches -> triple (x1.20)
    const tripleSnap = computeCentralCanalSnapshot(
      save,
      coreLane,
      satQuarry,
      dayZenith,
      cloudsMist,
      camZenith,
      canalRing,
    );
    expect(tripleSnap.synergyTier).toBe('triple');
    expect(tripleSnap.synergyMatchCount).toBe(2);
    expect(tripleSnap.synergyMultiplier).toBe(SKY_ISLAND_CANAL_TRIPLE_SYNERGY_MULTIPLIER);

    // 3 matches -> quadruple (x1.30)
    const quadSnap = computeCentralCanalSnapshot(
      save,
      coreLane,
      satQuarry,
      dayGolden,
      cloudsMist,
      camZenith,
      canalRing,
    );
    expect(quadSnap.synergyTier).toBe('quadruple');
    expect(quadSnap.synergyMatchCount).toBe(3);
    expect(quadSnap.synergyMultiplier).toBe(SKY_ISLAND_CANAL_QUADRUPLE_SYNERGY_MULTIPLIER);

    // 4 matches -> quintuple (x1.40)
    const quinSnap = computeCentralCanalSnapshot(
      save,
      coreLane,
      satQuarry,
      dayGolden,
      cloudsCirrus,
      camZenith,
      canalRing,
    );
    expect(quinSnap.synergyTier).toBe('quintuple');
    expect(quinSnap.synergyMatchCount).toBe(4);
    expect(quinSnap.synergyMultiplier).toBe(SKY_ISLAND_CANAL_QUINTUPLE_SYNERGY_MULTIPLIER);

    // 5 matches -> sextuple (x1.52)
    const sexSnap = computeCentralCanalSnapshot(
      save,
      coreLane,
      satQuarry,
      dayGolden,
      cloudsCirrus,
      camOrbit,
      canalRing,
    );
    expect(sexSnap.synergyTier).toBe('sextuple');
    expect(sexSnap.synergyMatchCount).toBe(5);
    expect(sexSnap.synergyMultiplier).toBe(SKY_ISLAND_CANAL_SEXTUPLE_SYNERGY_MULTIPLIER);
    expect(sexSnap.tradeBonusPercent).toBe(Math.round(0.22 * 1.52 * 100));

    // Recovery mode: tranquil_mirror_moat recovers +4% stone seal per tick
    const coreShelter = setSkyIslandAltitudeMode(coreLane, 'low_canopy_shelter');
    const satStatue = setSatelliteIsletsMode(satQuarry, 'statue_sanctuary_ring');
    const dayDawn = setCityDaylightMode(dayGolden, 'amber_dawn_calm');
    const cloudsVelvet = setStylizedSkyCloudsMode(cloudsCirrus, 'velvet_horizon_calm');
    const camSerene = setCityOrbitalCameraMode(camOrbit, 'serene_glide_overview');
    const canalMirror = setCentralCanalMode(
      { ...canalRing, stoneSealPercent: 48 },
      'tranquil_mirror_moat',
    );
    const mirrorSnap = computeCentralCanalSnapshot(
      save,
      coreShelter,
      satStatue,
      dayDawn,
      cloudsVelvet,
      camSerene,
      canalMirror,
    );
    expect(mirrorSnap.synergyTier).toBe('sextuple');
    expect(mirrorSnap.stoneSealDeltaPerTick).toBe(4);
    expect(mirrorSnap.resilienceBonusPercent).toBeGreaterThan(0);

    const tickedMirror = advanceCentralCanalTick(
      canalMirror,
      coreShelter,
      satStatue,
      dayDawn,
      cloudsVelvet,
      camSerene,
    );
    expect(tickedMirror.stoneSealPercent).toBe(52);

    // Anti soft-lock floor: 0% across all 6 layers -> efficiencyFactor strictly 0.6
    const depletedCore = { ...coreLane, aetherStabilityPercent: 0 };
    const depletedSat = { ...satQuarry, tetherIntegrityPercent: 0 };
    const depletedDay = { ...dayGolden, mirrorClarityPercent: 0 };
    const depletedClouds = { ...cloudsCirrus, cloudHarmonyPercent: 0 };
    const depletedCam = { ...camOrbit, lensCalibrationPercent: 0 };
    let depletedCanal: CentralCanalState = canalTurbine;
    for (let i = 0; i < 30; i += 1) {
      depletedCanal = advanceCentralCanalTick(
        depletedCanal,
        depletedCore,
        depletedSat,
        depletedDay,
        depletedClouds,
        depletedCam,
      );
    }
    expect(depletedCanal.stoneSealPercent).toBe(0);
    const floorSnap = computeCentralCanalSnapshot(
      save,
      depletedCore,
      depletedSat,
      depletedDay,
      depletedClouds,
      depletedCam,
      depletedCanal,
    );
    expect(floorSnap.efficiencyFactor).toBe(SKY_ISLAND_CENTRAL_CANAL_MIN_EFFICIENCY_FLOOR);
    expect(floorSnap.isCriticalSeal).toBe(true);
    expect(floorSnap.energyBonusRatio).toBeGreaterThan(0);

    // Repair restores immutably to 100%
    const repaired = repairCentralCanalSeal(depletedCanal, {
      nowIso: '2026-12-27T02:00:00.000Z',
    });
    expect(depletedCanal.stoneSealPercent).toBe(0);
    expect(repaired.stoneSealPercent).toBe(100);
    expect(repaired.totalRestorations).toBe(1);
  });

  it('guards NaN/Infinity/negatives, verifies geometry/shimmer Zero-Allocation buffers, and checks render guards', () => {
    const poisoned = sanitizeCentralCanalState({
      isConstructed: true,
      canalMode: 'bad_mode' as never,
      stoneSealPercent: Number.NaN,
      totalRestorations: -7,
      ticksElapsed: Number.POSITIVE_INFINITY,
    });
    expect(poisoned.canalMode).toBe('azure_ring_circulation');
    expect(poisoned.stoneSealPercent).toBe(100);
    expect(poisoned.totalRestorations).toBe(0);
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
        SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID,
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
    const cam = {
      ...createDefaultCityOrbitalCameraState(),
      isConstructed: true,
      cameraMode: 'panoramic_trade_orbit' as const,
    };
    const save = { houseUpgradeLevel: Number.NaN, planet: { level: 5 } };

    expect(
      applyCentralCanalEnergyBonus(Number.NaN, save, core, sat, day, clouds, cam, poisoned),
    ).toBe(0);
    expect(applyCentralCanalEnergyBonus(-20, save, core, sat, day, clouds, cam, poisoned)).toBe(0);
    expect(
      applyCentralCanalTradeBonus(
        Number.POSITIVE_INFINITY,
        save,
        core,
        sat,
        day,
        clouds,
        cam,
        poisoned,
      ),
    ).toBe(0);
    expect(applyCentralCanalWisdomBonus(100, save, core, sat, day, clouds, cam, poisoned)).toBeCloseTo(
      121.28,
      2,
    );

    // Zero-Allocation snapshot buffer
    const snapBuf = createCentralCanalSnapshotBuffer();
    expect(
      computeCentralCanalSnapshotInto(snapBuf, save, core, sat, day, clouds, cam, poisoned),
    ).toBe(snapBuf);

    // Zero-Allocation geometry spec buffer
    const geomBuf = createCentralCanalGeometrySpecBuffer();
    const g1 = computeCentralCanalGeometrySpecInto(geomBuf, 'deep_basin_turbine');
    expect(g1).toBe(geomBuf);
    expect(g1.centerRadiusMeters).toBe(CENTRAL_CANAL_BASE_RADIUS_METERS);
    expect(g1.canalWidthMeters).toBe(CENTRAL_CANAL_MODE_PRESETS.deep_basin_turbine.canalWidthMeters);
    expect(g1.copingSegments).toBe(CENTRAL_CANAL_COPING_SEGMENT_COUNT);
    expect(g1.sluiceGates).toBe(CENTRAL_CANAL_SLUICE_GATE_COUNT);
    expect(g1.waterSurfaceY).toBeGreaterThan(g1.basinFloorY);
    expect(g1.basinFloorY).toBeGreaterThan(1.8);

    // Zero-Allocation shimmer buffer
    const shimmerBuf = createCentralCanalShimmerBuffer();
    const s1 = computeCentralCanalShimmerInto(
      shimmerBuf,
      'deep_basin_turbine',
      100,
      0.2,
      12.5,
      false,
    );
    expect(s1).toBe(shimmerBuf);
    expect(Number.isFinite(s1.emissiveIntensity)).toBe(true);
    const sReduced = computeCentralCanalShimmerInto(
      shimmerBuf,
      'tranquil_mirror_moat',
      50,
      0.6,
      99.0,
      true,
    );
    expect(sReduced).toBe(shimmerBuf);
    expect(sReduced.waterOffsetY).toBe(0);
    expect(sReduced.flowPhaseRad).toBe(0);

    // Render guards (0 extra Draw Calls pre-build / Lv.1 / Hell / Underwater)
    expect(
      shouldRenderCentralCanal3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: false,
        isCentralCanalConstructed: true,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderCentralCanal3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: false,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderCentralCanal3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        mainHouseLevel: 1,
      }),
    ).toBe(false);
    expect(
      shouldRenderCentralCanal3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        mainHouseLevel: 5,
        isHellModeActive: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderCentralCanal3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        mainHouseLevel: 5,
        isUnderwater: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderCentralCanal3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        mainHouseLevel: 4,
      }),
    ).toBe(true);
  });

  it('auto-exposes Phase 136 central canal entry in AI Oracle encyclopedia without dynamicModuleCount drift', () => {
    const catalog = buildAutoGuideCatalog();
    expect(catalog.dynamicModuleCount).toBe(0);
    const matches = searchOracleGuideCatalog(catalog, 'کانال حلقوی مرکزی');
    expect(matches.some((e) => e.id === 'pillar_sky_island_central_canal')).toBe(true);
    expect(matches.find((e) => e.id === 'pillar_sky_island_central_canal')?.actionTarget).toBe(
      'open_sky_island',
    );
  });
});
