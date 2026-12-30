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
  SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID,
  constructCentralCanal,
  createDefaultCentralCanalState,
  setCentralCanalMode,
} from '../centralCanalMesh';
import {
  SKY_ISLAND_WATER_DOUBLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_WATER_QUADRUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_WATER_QUINTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_WATER_SEPTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_WATER_SEXTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_WATER_SHADER_COST,
  SKY_ISLAND_WATER_SHADER_DISTRICT_ID,
  SKY_ISLAND_WATER_SHADER_MIN_EFFICIENCY_FLOOR,
  SKY_ISLAND_WATER_SHADER_STORAGE_PREFIX,
  SKY_ISLAND_WATER_TRIPLE_SYNERGY_MULTIPLIER,
  STYLIZED_WATER_FRAGMENT_SHADER,
  STYLIZED_WATER_MODE_PRESETS,
  STYLIZED_WATER_RING_INNER_RADIUS,
  STYLIZED_WATER_RING_OUTER_RADIUS,
  STYLIZED_WATER_RING_SURFACE_Y,
  STYLIZED_WATER_VERTEX_SHADER,
  advanceStylizedWaterTick,
  applyStylizedWaterEnergyBonus,
  applyStylizedWaterTradeBonus,
  applyStylizedWaterWisdomBonus,
  clarifyStylizedWaterSurface,
  clearStylizedWaterState,
  computeStylizedWaterSnapshot,
  computeStylizedWaterSnapshotInto,
  computeStylizedWaterUniformsInto,
  constructStylizedWater,
  createDefaultStylizedWaterState,
  createStylizedWaterSnapshotBuffer,
  createStylizedWaterUniformsBuffer,
  getStylizedWaterStorageKey,
  loadStylizedWaterState,
  sanitizeStylizedWaterState,
  saveStylizedWaterState,
  setStylizedWaterMode,
  shouldRenderStylizedWater3D,
  type StylizedWaterState,
} from '../stylizedWaterShader';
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

describe('stylizedWaterShader (Roadmap 4 Phase 7/50 — Global Phase 137/200, Wave 2)', () => {
  it('aligns registry constants and enforces Phases 131–136 prerequisites, Lv.4 lock, and atomic build', () => {
    expect(SKY_ISLAND_ROADMAP_CURRENT_PHASE).toBeGreaterThanOrEqual(7);
    expect(SKY_ISLAND_GLOBAL_PHASE_NUMBER).toBeGreaterThanOrEqual(137);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[6].id).toBe(SKY_ISLAND_WATER_SHADER_DISTRICT_ID);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[6].roadmapFileRef).toBe('stylizedWaterShader.ts');
    expect(SKY_ISLAND_DISTRICT_REGISTRY[6].isActiveInCurrentBuild).toBe(true);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[7].roadmapFileRef).toBe('archedCanalBridges.ts');
    expect(typeof SKY_ISLAND_DISTRICT_REGISTRY[7].isActiveInCurrentBuild).toBe('boolean');

    // Lightweight mobile GLSL shader sanity checks
    expect(STYLIZED_WATER_VERTEX_SHADER).toContain('uWaveAmp');
    expect(STYLIZED_WATER_VERTEX_SHADER).toContain('vDepthFactor');
    expect(STYLIZED_WATER_FRAGMENT_SHADER).toContain('uShallowColor');
    expect(STYLIZED_WATER_FRAGMENT_SHADER).toContain('uDeepColor');
    expect(STYLIZED_WATER_FRAGMENT_SHADER).toContain('uFoamColor');
    expect(STYLIZED_WATER_FRAGMENT_SHADER).not.toContain('texture2D');
    expect(STYLIZED_WATER_RING_OUTER_RADIUS).toBeGreaterThan(STYLIZED_WATER_RING_INNER_RADIUS);
    expect(STYLIZED_WATER_RING_SURFACE_Y).toBeGreaterThan(2.02);

    const richSave = {
      schemaVersion: 2,
      id: 'save_water_1',
      gold: 8000,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: 40 },
      planet: { level: 4, resources: { energy: 6000 } },
      keepField: 'preserve-me-137',
    };

    // 1) Locked before Phase 131 core
    const noCore = constructStylizedWater(
      richSave,
      createDefaultSkyIslandCoreState(),
      createDefaultSatelliteIsletsState(),
      createDefaultCityDaylightState(),
      createDefaultStylizedSkyCloudsState(),
      createDefaultCityOrbitalCameraState(),
      createDefaultCentralCanalState(),
    );
    expect(noCore.ok).toBe(false);
    expect(noCore.reason).toBe('core_required');
    expect(noCore.save.gold).toBe(8000);

    const coreRes = constructSkyIslandCore(richSave, null, { nowIso: '2026-12-27T02:00:00.000Z' });
    const noSat = constructStylizedWater(
      coreRes.save,
      coreRes.state,
      createDefaultSatelliteIsletsState(),
    );
    expect(noSat.ok).toBe(false);
    expect(noSat.reason).toBe('satellites_required');

    const satRes = constructSatelliteIslets(coreRes.save, coreRes.state, null, {
      nowIso: '2026-12-27T02:05:00.000Z',
    });
    const noDay = constructStylizedWater(
      satRes.save,
      satRes.coreState,
      satRes.satelliteState,
      createDefaultCityDaylightState(),
    );
    expect(noDay.ok).toBe(false);
    expect(noDay.reason).toBe('daylight_required');

    const dayRes = constructCityDaylight(
      satRes.save,
      satRes.coreState,
      satRes.satelliteState,
      null,
      { nowIso: '2026-12-27T02:10:00.000Z' },
    );
    const noClouds = constructStylizedWater(
      dayRes.save,
      dayRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      createDefaultStylizedSkyCloudsState(),
    );
    expect(noClouds.ok).toBe(false);
    expect(noClouds.reason).toBe('clouds_required');

    const cloudsRes = constructStylizedSkyClouds(
      dayRes.save,
      dayRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      null,
      { nowIso: '2026-12-27T02:15:00.000Z' },
    );
    const noCam = constructStylizedWater(
      cloudsRes.save,
      cloudsRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      createDefaultCityOrbitalCameraState(),
    );
    expect(noCam.ok).toBe(false);
    expect(noCam.reason).toBe('orbital_camera_required');

    const camRes = constructCityOrbitalCamera(
      cloudsRes.save,
      cloudsRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      null,
      { nowIso: '2026-12-27T02:20:00.000Z' },
    );
    const noCanal = constructStylizedWater(
      camRes.save,
      camRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      createDefaultCentralCanalState(),
    );
    expect(noCanal.ok).toBe(false);
    expect(noCanal.reason).toBe('central_canal_required');
    expect(noCanal.save.gold).toBe(camRes.save.gold);

    const canalRes = constructCentralCanal(
      camRes.save,
      camRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      null,
      { nowIso: '2026-12-27T02:25:00.000Z' },
    );
    expect(canalRes.ok).toBe(true);

    // Level lock guard
    const lvLocked = constructStylizedWater(
      {
        ...canalRes.save,
        houseUpgradeLevel: 3,
        planet: { level: 3, resources: { energy: 2000 } },
      },
      canalRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
    );
    expect(lvLocked.ok).toBe(false);
    expect(lvLocked.reason).toBe('level_locked');

    // Insufficient resources -> zero partial mutation
    const lowGold = constructStylizedWater(
      { ...canalRes.save, gold: SKY_ISLAND_WATER_SHADER_COST.gold - 1 },
      canalRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
    );
    expect(lowGold.ok).toBe(false);
    expect(lowGold.reason).toBe('insufficient_gold');
    expect(lowGold.save.planet?.resources?.energy).toBe(canalRes.save.planet?.resources?.energy);

    const lowEnergy = constructStylizedWater(
      {
        ...canalRes.save,
        planet: { level: 4, resources: { energy: SKY_ISLAND_WATER_SHADER_COST.energy - 1 } },
      },
      canalRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
    );
    expect(lowEnergy.ok).toBe(false);
    expect(lowEnergy.reason).toBe('insufficient_energy');
    expect(lowEnergy.save.gold).toBe(canalRes.save.gold);

    const lowMana = constructStylizedWater(
      {
        ...canalRes.save,
        shopInventory: { manaStones: SKY_ISLAND_WATER_SHADER_COST.manaStones - 1 },
      },
      canalRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
    );
    expect(lowMana.ok).toBe(false);
    expect(lowMana.reason).toBe('insufficient_mana_stones');
    expect(lowMana.save.gold).toBe(canalRes.save.gold);

    // Atomic construction preserves schemaVersion: 2 and unrelated fields
    const okRes = constructStylizedWater(
      canalRes.save,
      canalRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
      null,
      { nowIso: '2026-12-27T02:30:00.000Z' },
    );
    expect(okRes.ok).toBe(true);
    expect(okRes.reason).toBe('constructed');
    expect(okRes.save.schemaVersion).toBe(2);
    expect(okRes.save.keepField).toBe('preserve-me-137');
    expect(okRes.save.gold).toBe(canalRes.save.gold - SKY_ISLAND_WATER_SHADER_COST.gold);
    expect(okRes.save.planet?.resources?.energy).toBe(
      canalRes.save.planet!.resources!.energy - SKY_ISLAND_WATER_SHADER_COST.energy,
    );
    expect(okRes.save.shopInventory?.manaStones).toBe(
      canalRes.save.shopInventory!.manaStones - SKY_ISLAND_WATER_SHADER_COST.manaStones,
    );
    expect(okRes.waterState.isConstructed).toBe(true);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_WATER_SHADER_DISTRICT_ID);

    // Duplicate build rejected with zero extra deduction
    const dupRes = constructStylizedWater(
      okRes.save,
      okRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
      okRes.waterState,
    );
    expect(dupRes.ok).toBe(false);
    expect(dupRes.reason).toBe('already_constructed');
    expect(dupRes.save.gold).toBe(okRes.save.gold);
  });

  it('hydrates legacy saves from Phases 131–136 cleanly without errors', () => {
    const legacyCore = {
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
    };
    const legacySat = { ...createDefaultSatelliteIsletsState(), isConstructed: true };
    const legacyDay = { ...createDefaultCityDaylightState(), isConstructed: true };
    const legacyClouds = { ...createDefaultStylizedSkyCloudsState(), isConstructed: true };
    const legacyCam = { ...createDefaultCityOrbitalCameraState(), isConstructed: true };
    const legacyCanal = { ...createDefaultCentralCanalState(), isConstructed: true };
    const storage = createMemoryStorage();
    const loadedWater = loadStylizedWaterState('legacy_136_save', storage);
    expect(loadedWater.isConstructed).toBe(false);
    expect(loadedWater.surfaceClarityPercent).toBe(100);

    const snap = computeStylizedWaterSnapshot(
      {
        schemaVersion: 2,
        houseUpgradeLevel: 4,
        gold: 700,
        shopInventory: { manaStones: 8 },
        planet: { level: 4, resources: { energy: 500 } },
      },
      legacyCore,
      legacySat,
      legacyDay,
      legacyClouds,
      legacyCam,
      legacyCanal,
      loadedWater,
    );
    expect(snap.isPrerequisitesComplete).toBe(true);
    expect(snap.isCentralCanalReady).toBe(true);
    expect(snap.isConstructed).toBe(false);
    expect(snap.canConstructNow).toBe(true);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.energyBonusRatio).toBe(0);
    expect(snap.tradeBonusRatio).toBe(0);
    expect(snap.wisdomBonusRatio).toBe(0);
  });

  it('isolates saveId and integrates with unifiedSubsystemBackupEngine (backup, remap, clear)', () => {
    const storage = createMemoryStorage();
    const saveA = 'sky_water_a';
    const saveB = 'sky_water_b';

    const stateA = setStylizedWaterMode(
      {
        ...createDefaultStylizedWaterState(),
        isConstructed: true,
        surfaceClarityPercent: 58,
      },
      'deep_cobalt_tide',
    );
    saveStylizedWaterState(stateA, saveA, storage, { emitEvent: false });

    const keyA = getStylizedWaterStorageKey(saveA);
    expect(keyA).toBe(`${SKY_ISLAND_WATER_SHADER_STORAGE_PREFIX}${saveA}`);
    expect(loadStylizedWaterState(saveA, storage).waterMode).toBe('deep_cobalt_tide');
    expect(loadStylizedWaterState(saveB, storage).isConstructed).toBe(false);

    expect(isSubsystemKeyForSave(keyA, saveA)).toBe(true);
    expect(isSubsystemKeyForSave(keyA, saveB)).toBe(false);

    const collected = collectSubsystemLocalStateForSave(saveA, storage);
    expect(collected[keyA]).toBeDefined();

    const restored = restoreSubsystemLocalStateForSave(saveB, collected, {
      storageOverride: storage,
    });
    expect(restored.remappedFromSaveId).toBe(saveA);
    expect(restored.restoredKeys).toContain(getStylizedWaterStorageKey(saveB));
    expect(loadStylizedWaterState(saveB, storage).waterMode).toBe('deep_cobalt_tide');
    expect(loadStylizedWaterState(saveB, storage).surfaceClarityPercent).toBe(58);

    const allKeysA = listAllSubsystemKeysForSave(saveA, storage);
    expect(allKeysA).toContain(keyA);

    clearStylizedWaterState(saveA, storage);
    expect(loadStylizedWaterState(saveA, storage).isConstructed).toBe(false);
    expect(loadStylizedWaterState(saveB, storage).isConstructed).toBe(true);
  });

  it('balances 3 modes, computes double..septuple synergy, and enforces >= 0.6 anti-soft-lock floor', () => {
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
        SKY_ISLAND_WATER_SHADER_DISTRICT_ID,
      ],
      altitudeMode: 'cloud_trade_lane' as const,
      aetherStabilityPercent: 100,
    };
    const satQuarry = {
      ...createDefaultSatelliteIsletsState(),
      isConstructed: true,
      clusterMode: 'anchor_quarry_drift' as const,
    };
    const satSolar = setSatelliteIsletsMode(satQuarry, 'solar_relay_array');
    const dayGolden = {
      ...createDefaultCityDaylightState(),
      isConstructed: true,
      daylightMode: 'golden_meridian' as const,
    };
    const dayZenith = setCityDaylightMode(dayGolden, 'radiant_zenith');
    const cloudsCirrus = {
      ...createDefaultStylizedSkyCloudsState(),
      isConstructed: true,
      cloudsMode: 'cirrus_trade_veil' as const,
    };
    const cloudsMist = setStylizedSkyCloudsMode(cloudsCirrus, 'prism_mist_canopy');
    const camOrbit = {
      ...createDefaultCityOrbitalCameraState(),
      isConstructed: true,
      cameraMode: 'panoramic_trade_orbit' as const,
    };
    const camZenith = setCityOrbitalCameraMode(camOrbit, 'survey_zenith_focus');
    const canalRing = {
      ...createDefaultCentralCanalState(),
      isConstructed: true,
      canalMode: 'azure_ring_circulation' as const,
    };
    const canalTurbine = setCentralCanalMode(canalRing, 'deep_basin_turbine');
    const waterFlow = {
      ...createDefaultStylizedWaterState(),
      isConstructed: true,
      waterMode: 'turquoise_foam_flow' as const,
      surfaceClarityPercent: 100,
    };
    const waterCobalt = setStylizedWaterMode(waterFlow, 'deep_cobalt_tide');

    // 0 matches -> none
    expect(
      computeStylizedWaterSnapshot(
        save,
        coreLane,
        satQuarry,
        dayGolden,
        cloudsCirrus,
        camOrbit,
        canalRing,
        waterCobalt,
      ).synergyTier,
    ).toBe('none');

    // 1 match -> double (x1.08)
    const doubleSnap = computeStylizedWaterSnapshot(
      save,
      coreLane,
      satSolar,
      dayZenith,
      cloudsMist,
      camZenith,
      canalTurbine,
      waterFlow,
    );
    expect(doubleSnap.synergyTier).toBe('double');
    expect(doubleSnap.synergyMultiplier).toBe(SKY_ISLAND_WATER_DOUBLE_SYNERGY_MULTIPLIER);

    // 2 matches -> triple (x1.18)
    expect(
      computeStylizedWaterSnapshot(
        save,
        coreLane,
        satQuarry,
        dayZenith,
        cloudsMist,
        camZenith,
        canalTurbine,
        waterFlow,
      ).synergyMultiplier,
    ).toBe(SKY_ISLAND_WATER_TRIPLE_SYNERGY_MULTIPLIER);

    // 3 matches -> quadruple (x1.28)
    expect(
      computeStylizedWaterSnapshot(
        save,
        coreLane,
        satQuarry,
        dayGolden,
        cloudsMist,
        camZenith,
        canalTurbine,
        waterFlow,
      ).synergyMultiplier,
    ).toBe(SKY_ISLAND_WATER_QUADRUPLE_SYNERGY_MULTIPLIER);

    // 4 matches -> quintuple (x1.38)
    expect(
      computeStylizedWaterSnapshot(
        save,
        coreLane,
        satQuarry,
        dayGolden,
        cloudsCirrus,
        camZenith,
        canalTurbine,
        waterFlow,
      ).synergyMultiplier,
    ).toBe(SKY_ISLAND_WATER_QUINTUPLE_SYNERGY_MULTIPLIER);

    // 5 matches -> sextuple (x1.48)
    expect(
      computeStylizedWaterSnapshot(
        save,
        coreLane,
        satQuarry,
        dayGolden,
        cloudsCirrus,
        camOrbit,
        canalTurbine,
        waterFlow,
      ).synergyMultiplier,
    ).toBe(SKY_ISLAND_WATER_SEXTUPLE_SYNERGY_MULTIPLIER);

    // 6 matches -> septuple (x1.60)
    const sepSnap = computeStylizedWaterSnapshot(
      save,
      coreLane,
      satQuarry,
      dayGolden,
      cloudsCirrus,
      camOrbit,
      canalRing,
      waterFlow,
    );
    expect(sepSnap.synergyTier).toBe('septuple');
    expect(sepSnap.synergyMatchCount).toBe(6);
    expect(sepSnap.synergyMultiplier).toBe(SKY_ISLAND_WATER_SEPTUPLE_SYNERGY_MULTIPLIER);
    expect(sepSnap.tradeBonusPercent).toBe(Math.round(0.24 * 1.6 * 100));

    // Recovery mode: crystal_shore_calm restores +4% per tick
    const coreShelter = setSkyIslandAltitudeMode(coreLane, 'low_canopy_shelter');
    const satStatue = setSatelliteIsletsMode(satQuarry, 'statue_sanctuary_ring');
    const dayDawn = setCityDaylightMode(dayGolden, 'amber_dawn_calm');
    const cloudsVelvet = setStylizedSkyCloudsMode(cloudsCirrus, 'velvet_horizon_calm');
    const camSerene = setCityOrbitalCameraMode(camOrbit, 'serene_glide_overview');
    const canalMirror = setCentralCanalMode(canalRing, 'tranquil_mirror_moat');
    const waterCalm = setStylizedWaterMode(
      { ...waterFlow, surfaceClarityPercent: 45 },
      'crystal_shore_calm',
    );
    const tickedCalm = advanceStylizedWaterTick(
      waterCalm,
      coreShelter,
      satStatue,
      dayDawn,
      cloudsVelvet,
      camSerene,
      canalMirror,
    );
    expect(tickedCalm.surfaceClarityPercent).toBe(49);

    // Anti soft-lock floor: 0% across all 7 layers -> efficiencyFactor strictly 0.6
    let depletedWater: StylizedWaterState = waterCobalt;
    for (let i = 0; i < 30; i += 1) {
      depletedWater = advanceStylizedWaterTick(
        depletedWater,
        { ...coreLane, aetherStabilityPercent: 0 },
        { ...satQuarry, tetherIntegrityPercent: 0 },
        { ...dayGolden, mirrorClarityPercent: 0 },
        { ...cloudsCirrus, cloudHarmonyPercent: 0 },
        { ...camOrbit, lensCalibrationPercent: 0 },
        { ...canalRing, stoneSealPercent: 0 },
      );
    }
    expect(depletedWater.surfaceClarityPercent).toBe(0);
    const floorSnap = computeStylizedWaterSnapshot(
      save,
      { ...coreLane, aetherStabilityPercent: 0 },
      { ...satQuarry, tetherIntegrityPercent: 0 },
      { ...dayGolden, mirrorClarityPercent: 0 },
      { ...cloudsCirrus, cloudHarmonyPercent: 0 },
      { ...camOrbit, lensCalibrationPercent: 0 },
      { ...canalRing, stoneSealPercent: 0 },
      depletedWater,
    );
    expect(floorSnap.efficiencyFactor).toBe(SKY_ISLAND_WATER_SHADER_MIN_EFFICIENCY_FLOOR);
    expect(floorSnap.isCriticalClarity).toBe(true);
    expect(floorSnap.energyBonusRatio).toBeGreaterThan(0);

    // Clarification restores immutably to 100%
    const clarified = clarifyStylizedWaterSurface(depletedWater, {
      nowIso: '2026-12-27T03:00:00.000Z',
    });
    expect(depletedWater.surfaceClarityPercent).toBe(0);
    expect(clarified.surfaceClarityPercent).toBe(100);
    expect(clarified.totalClarifications).toBe(1);
  });

  it('guards NaN/Infinity/negatives, verifies Zero-Allocation buffers, and checks render guards', () => {
    const poisoned = sanitizeStylizedWaterState({
      isConstructed: true,
      waterMode: 'unknown_mode' as never,
      surfaceClarityPercent: Number.NaN,
      totalClarifications: -3,
      ticksElapsed: Number.POSITIVE_INFINITY,
    });
    expect(poisoned.waterMode).toBe('turquoise_foam_flow');
    expect(poisoned.surfaceClarityPercent).toBe(100);
    expect(poisoned.totalClarifications).toBe(0);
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
        SKY_ISLAND_WATER_SHADER_DISTRICT_ID,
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
    const canal = {
      ...createDefaultCentralCanalState(),
      isConstructed: true,
      canalMode: 'azure_ring_circulation' as const,
    };
    const save = { houseUpgradeLevel: Number.NaN, planet: { level: 5 } };

    expect(
      applyStylizedWaterEnergyBonus(Number.NaN, save, core, sat, day, clouds, cam, canal, poisoned),
    ).toBe(0);
    expect(
      applyStylizedWaterTradeBonus(-10, save, core, sat, day, clouds, cam, canal, poisoned),
    ).toBe(0);
    expect(
      applyStylizedWaterWisdomBonus(100, save, core, sat, day, clouds, cam, canal, poisoned),
    ).toBeCloseTo(122.4, 2);

    // Zero-Allocation snapshot buffer
    const snapBuf = createStylizedWaterSnapshotBuffer();
    expect(
      computeStylizedWaterSnapshotInto(
        snapBuf,
        save,
        core,
        sat,
        day,
        clouds,
        cam,
        canal,
        poisoned,
      ),
    ).toBe(snapBuf);

    // Zero-Allocation shader uniforms buffer
    const uBuf = createStylizedWaterUniformsBuffer();
    const u1 = computeStylizedWaterUniformsInto(uBuf, 'deep_cobalt_tide', 100, 0.3, 8.2, false);
    expect(u1).toBe(uBuf);
    expect(u1.waveAmp).toBeCloseTo(STYLIZED_WATER_MODE_PRESETS.deep_cobalt_tide.waveAmplitude, 5);
    expect(Number.isFinite(u1.foamWidth)).toBe(true);
    const uReduced = computeStylizedWaterUniformsInto(
      uBuf,
      'crystal_shore_calm',
      50,
      0.5,
      44.0,
      true,
    );
    expect(uReduced).toBe(uBuf);
    expect(uReduced.waveAmp).toBe(0);
    expect(uReduced.wavePhaseRad).toBe(0);
    expect(uReduced.waveOffsetY).toBe(0);
    expect(uReduced.foamPulse).toBe(0);

    // Render guards (0 extra Draw Calls pre-build / Lv.1 / Hell / Underwater)
    expect(
      shouldRenderStylizedWater3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: false,
        isWaterShaderConstructed: true,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderStylizedWater3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        isWaterShaderConstructed: false,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderStylizedWater3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        isWaterShaderConstructed: true,
        mainHouseLevel: 1,
      }),
    ).toBe(false);
    expect(
      shouldRenderStylizedWater3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        isWaterShaderConstructed: true,
        mainHouseLevel: 5,
        isHellModeActive: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderStylizedWater3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        isWaterShaderConstructed: true,
        mainHouseLevel: 5,
        isUnderwater: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderStylizedWater3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        isWaterShaderConstructed: true,
        mainHouseLevel: 4,
      }),
    ).toBe(true);
  });

  it('auto-exposes Phase 137 stylized water shader entry in AI Oracle encyclopedia without dynamicModuleCount drift', () => {
    const catalog = buildAutoGuideCatalog();
    expect(catalog.dynamicModuleCount).toBe(0);
    const matches = searchOracleGuideCatalog(catalog, 'شیدر آب استایلیزه');
    expect(matches.some((e) => e.id === 'pillar_sky_island_water_shader')).toBe(true);
    expect(matches.find((e) => e.id === 'pillar_sky_island_water_shader')?.actionTarget).toBe(
      'open_sky_island',
    );
  });
});
