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
  SKY_ISLAND_WATER_SHADER_DISTRICT_ID,
  constructStylizedWater,
  createDefaultStylizedWaterState,
  setStylizedWaterMode,
} from '../stylizedWaterShader';
import {
  ARCHED_BRIDGES_DECK_BASE_Y,
  ARCHED_BRIDGES_MAIN_COUNT,
  ARCHED_BRIDGES_MODE_ORDER,
  ARCHED_BRIDGES_MODE_PRESETS,
  ARCHED_BRIDGES_SECONDARY_COUNT,
  ARCHED_BRIDGES_TOTAL_COUNT,
  SKY_ISLAND_ARCHED_BRIDGES_COST,
  SKY_ISLAND_ARCHED_BRIDGES_DISTRICT_ID,
  SKY_ISLAND_ARCHED_BRIDGES_MIN_EFFICIENCY_FLOOR,
  SKY_ISLAND_ARCHED_BRIDGES_STORAGE_PREFIX,
  SKY_ISLAND_BRIDGES_DOUBLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_BRIDGES_OCTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_BRIDGES_QUADRUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_BRIDGES_QUINTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_BRIDGES_SEPTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_BRIDGES_SEXTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_BRIDGES_TRIPLE_SYNERGY_MULTIPLIER,
  advanceArchedBridgesTick,
  applyArchedBridgesEnergyBonus,
  applyArchedBridgesTradeBonus,
  applyArchedBridgesWisdomBonus,
  clearArchedBridgesState,
  computeArchedBridgesLanternGlowInto,
  computeArchedBridgesSnapshot,
  computeArchedBridgesSnapshotInto,
  constructArchedBridges,
  createArchedBridgesLanternGlowBuffer,
  createArchedBridgesSnapshotBuffer,
  createDefaultArchedBridgesState,
  getArchedBridgesStorageKey,
  loadArchedBridgesState,
  repairArchedBridgesMasonry,
  sanitizeArchedBridgesState,
  saveArchedBridgesState,
  setArchedBridgesMode,
  shouldRenderArchedBridges3D,
  type ArchedBridgesState,
} from '../archedCanalBridges';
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

describe('archedCanalBridges (Roadmap 4 Phase 8/50 — Global Phase 138/200, Wave 2)', () => {
  it('aligns registry constants and enforces Phases 131–137 prerequisites, Lv.4 lock, and atomic build', () => {
    expect(SKY_ISLAND_ROADMAP_CURRENT_PHASE).toBeGreaterThanOrEqual(8);
    expect(SKY_ISLAND_GLOBAL_PHASE_NUMBER).toBeGreaterThanOrEqual(138);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[7].id).toBe(SKY_ISLAND_ARCHED_BRIDGES_DISTRICT_ID);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[7].roadmapFileRef).toBe('archedCanalBridges.ts');
    expect(SKY_ISLAND_DISTRICT_REGISTRY[7].isActiveInCurrentBuild).toBe(true);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[8].roadmapFileRef).toBe('skyBridgeConnectors.ts');
    expect(SKY_ISLAND_DISTRICT_REGISTRY[8].isActiveInCurrentBuild).toBe(true);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[9].roadmapFileRef).toBe('waterFeatureParticles.ts');
    expect(typeof SKY_ISLAND_DISTRICT_REGISTRY[9].isActiveInCurrentBuild).toBe('boolean');

    expect(ARCHED_BRIDGES_MAIN_COUNT).toBe(4);
    expect(ARCHED_BRIDGES_SECONDARY_COUNT).toBe(4);
    expect(ARCHED_BRIDGES_TOTAL_COUNT).toBe(8);
    expect(ARCHED_BRIDGES_DECK_BASE_Y).toBeGreaterThan(2.0);

    const richSave = {
      schemaVersion: 2,
      id: 'save_bridges_1',
      gold: 9000,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: 50 },
      planet: { level: 4, resources: { energy: 7000 } },
      keepField: 'preserve-me-138',
    };

    // 1) Locked before Phase 131 core
    const noCore = constructArchedBridges(
      richSave,
      createDefaultSkyIslandCoreState(),
      createDefaultSatelliteIsletsState(),
      createDefaultCityDaylightState(),
      createDefaultStylizedSkyCloudsState(),
      createDefaultCityOrbitalCameraState(),
      createDefaultCentralCanalState(),
      createDefaultStylizedWaterState(),
    );
    expect(noCore.ok).toBe(false);
    expect(noCore.reason).toBe('core_required');
    expect(noCore.save.gold).toBe(9000);

    const coreRes = constructSkyIslandCore(richSave, null, { nowIso: '2026-12-27T04:00:00.000Z' });
    const noSat = constructArchedBridges(
      coreRes.save,
      coreRes.state,
      createDefaultSatelliteIsletsState(),
    );
    expect(noSat.ok).toBe(false);
    expect(noSat.reason).toBe('satellites_required');

    const satRes = constructSatelliteIslets(coreRes.save, coreRes.state, null, {
      nowIso: '2026-12-27T04:05:00.000Z',
    });
    const noDay = constructArchedBridges(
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
      { nowIso: '2026-12-27T04:10:00.000Z' },
    );
    const noClouds = constructArchedBridges(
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
      { nowIso: '2026-12-27T04:15:00.000Z' },
    );
    const noCam = constructArchedBridges(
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
      { nowIso: '2026-12-27T04:20:00.000Z' },
    );
    const noCanal = constructArchedBridges(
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

    const canalRes = constructCentralCanal(
      camRes.save,
      camRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      null,
      { nowIso: '2026-12-27T04:25:00.000Z' },
    );
    const noWater = constructArchedBridges(
      canalRes.save,
      canalRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
      createDefaultStylizedWaterState(),
    );
    expect(noWater.ok).toBe(false);
    expect(noWater.reason).toBe('water_shader_required');
    expect(noWater.save.gold).toBe(canalRes.save.gold);

    const waterRes = constructStylizedWater(
      canalRes.save,
      canalRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
      null,
      { nowIso: '2026-12-27T04:30:00.000Z' },
    );
    expect(waterRes.ok).toBe(true);

    // Level lock guard
    const lvLocked = constructArchedBridges(
      {
        ...waterRes.save,
        houseUpgradeLevel: 3,
        planet: { level: 3, resources: { energy: 3000 } },
      },
      waterRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
      waterRes.waterState,
    );
    expect(lvLocked.ok).toBe(false);
    expect(lvLocked.reason).toBe('level_locked');

    // Insufficient resources -> zero partial mutation
    const lowGold = constructArchedBridges(
      { ...waterRes.save, gold: SKY_ISLAND_ARCHED_BRIDGES_COST.gold - 1 },
      waterRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
      waterRes.waterState,
    );
    expect(lowGold.ok).toBe(false);
    expect(lowGold.reason).toBe('insufficient_gold');
    expect(lowGold.save.planet?.resources?.energy).toBe(waterRes.save.planet?.resources?.energy);

    const lowEnergy = constructArchedBridges(
      {
        ...waterRes.save,
        planet: { level: 4, resources: { energy: SKY_ISLAND_ARCHED_BRIDGES_COST.energy - 1 } },
      },
      waterRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
      waterRes.waterState,
    );
    expect(lowEnergy.ok).toBe(false);
    expect(lowEnergy.reason).toBe('insufficient_energy');
    expect(lowEnergy.save.gold).toBe(waterRes.save.gold);

    const lowMana = constructArchedBridges(
      {
        ...waterRes.save,
        shopInventory: { manaStones: SKY_ISLAND_ARCHED_BRIDGES_COST.manaStones - 1 },
      },
      waterRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
      waterRes.waterState,
    );
    expect(lowMana.ok).toBe(false);
    expect(lowMana.reason).toBe('insufficient_mana_stones');
    expect(lowMana.save.gold).toBe(waterRes.save.gold);

    // Atomic construction preserves schemaVersion: 2 and unrelated fields
    const okRes = constructArchedBridges(
      waterRes.save,
      waterRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
      waterRes.waterState,
      null,
      { nowIso: '2026-12-27T04:35:00.000Z' },
    );
    expect(okRes.ok).toBe(true);
    expect(okRes.reason).toBe('constructed');
    expect(okRes.save.schemaVersion).toBe(2);
    expect(okRes.save.keepField).toBe('preserve-me-138');
    expect(okRes.save.gold).toBe(waterRes.save.gold - SKY_ISLAND_ARCHED_BRIDGES_COST.gold);
    expect(okRes.save.planet?.resources?.energy).toBe(
      waterRes.save.planet!.resources!.energy - SKY_ISLAND_ARCHED_BRIDGES_COST.energy,
    );
    expect(okRes.save.shopInventory?.manaStones).toBe(
      waterRes.save.shopInventory!.manaStones - SKY_ISLAND_ARCHED_BRIDGES_COST.manaStones,
    );
    expect(okRes.deducted).toEqual(SKY_ISLAND_ARCHED_BRIDGES_COST);
    expect(okRes.bridgesState.isConstructed).toBe(true);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_ARCHED_BRIDGES_DISTRICT_ID);

    // Duplicate build rejected with zero extra deduction
    const dupRes = constructArchedBridges(
      okRes.save,
      okRes.coreState,
      satRes.satelliteState,
      dayRes.daylightState,
      cloudsRes.cloudsState,
      camRes.orbitalCameraState,
      canalRes.canalState,
      waterRes.waterState,
      okRes.bridgesState,
    );
    expect(dupRes.ok).toBe(false);
    expect(dupRes.reason).toBe('already_constructed');
    expect(dupRes.save.gold).toBe(okRes.save.gold);
  });

  it('hydrates legacy saves from Phases 131–137 cleanly without errors', () => {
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
        SKY_ISLAND_WATER_SHADER_DISTRICT_ID,
      ],
    };
    const legacySat = { ...createDefaultSatelliteIsletsState(), isConstructed: true };
    const legacyDay = { ...createDefaultCityDaylightState(), isConstructed: true };
    const legacyClouds = { ...createDefaultStylizedSkyCloudsState(), isConstructed: true };
    const legacyCam = { ...createDefaultCityOrbitalCameraState(), isConstructed: true };
    const legacyCanal = { ...createDefaultCentralCanalState(), isConstructed: true };
    const legacyWater = { ...createDefaultStylizedWaterState(), isConstructed: true };
    const storage = createMemoryStorage();

    const loadedBridges = loadArchedBridgesState('legacy_137_save', storage);
    expect(loadedBridges.isConstructed).toBe(false);
    expect(loadedBridges.masonryIntegrityPercent).toBe(100);
    expect(loadedBridges.bridgesMode).toBe('grand_trade_span');

    const snap = computeArchedBridgesSnapshot(
      {
        schemaVersion: 2,
        houseUpgradeLevel: 4,
        gold: 800,
        shopInventory: { manaStones: 8 },
        planet: { level: 4, resources: { energy: 500 } },
      },
      legacyCore,
      legacySat,
      legacyDay,
      legacyClouds,
      legacyCam,
      legacyCanal,
      legacyWater,
      loadedBridges,
    );
    expect(snap.isPrerequisitesComplete).toBe(true);
    expect(snap.isWaterShaderReady).toBe(true);
    expect(snap.isConstructed).toBe(false);
    expect(snap.canConstructNow).toBe(true);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.energyBonusRatio).toBe(0);
    expect(snap.tradeBonusRatio).toBe(0);
    expect(snap.wisdomBonusRatio).toBe(0);
  });

  it('isolates saveId and integrates with unifiedSubsystemBackupEngine (backup, remap, clear)', () => {
    const storage = createMemoryStorage();
    const saveA = 'sky_bridges_a';
    const saveB = 'sky_bridges_b';

    const stateA = setArchedBridgesMode(
      {
        ...createDefaultArchedBridgesState(),
        isConstructed: true,
        masonryIntegrityPercent: 64,
      },
      'scholar_arch_passage',
    );
    saveArchedBridgesState(stateA, saveA, storage, { emitEvent: false });

    const keyA = getArchedBridgesStorageKey(saveA);
    expect(keyA).toBe(`${SKY_ISLAND_ARCHED_BRIDGES_STORAGE_PREFIX}${saveA}`);
    expect(loadArchedBridgesState(saveA, storage).bridgesMode).toBe('scholar_arch_passage');
    expect(loadArchedBridgesState(saveB, storage).isConstructed).toBe(false);

    expect(isSubsystemKeyForSave(keyA, saveA)).toBe(true);
    expect(isSubsystemKeyForSave(keyA, saveB)).toBe(false);

    const collected = collectSubsystemLocalStateForSave(saveA, storage);
    expect(collected[keyA]).toBeDefined();

    const restored = restoreSubsystemLocalStateForSave(saveB, collected, {
      storageOverride: storage,
    });
    expect(restored.remappedFromSaveId).toBe(saveA);
    expect(restored.restoredKeys).toContain(getArchedBridgesStorageKey(saveB));
    expect(loadArchedBridgesState(saveB, storage).bridgesMode).toBe('scholar_arch_passage');
    expect(loadArchedBridgesState(saveB, storage).masonryIntegrityPercent).toBe(64);

    const allKeysA = listAllSubsystemKeysForSave(saveA, storage);
    expect(allKeysA).toContain(keyA);

    clearArchedBridgesState(saveA, storage);
    expect(loadArchedBridgesState(saveA, storage).isConstructed).toBe(false);
    expect(loadArchedBridgesState(saveB, storage).isConstructed).toBe(true);
  });

  it('balances 3 distinct modes (no dominant strategy), computes double..octuple synergy, and enforces >= 0.6 floor', () => {
    // Verify no single mode dominates all metrics simultaneously
    expect(ARCHED_BRIDGES_MODE_ORDER).toHaveLength(3);
    const trade = ARCHED_BRIDGES_MODE_PRESETS.grand_trade_span;
    const scholar = ARCHED_BRIDGES_MODE_PRESETS.scholar_arch_passage;
    const ceremonial = ARCHED_BRIDGES_MODE_PRESETS.ceremonial_stone_haven;
    expect(trade.tradeBonusRatio).toBeGreaterThan(scholar.tradeBonusRatio);
    expect(trade.tradeBonusRatio).toBeGreaterThan(ceremonial.tradeBonusRatio);
    expect(scholar.energyBonusRatio).toBeGreaterThan(trade.energyBonusRatio);
    expect(scholar.wisdomBonusRatio).toBeGreaterThan(ceremonial.wisdomBonusRatio);
    expect(ceremonial.resilienceBonusRatio).toBeGreaterThan(trade.resilienceBonusRatio);
    expect(ceremonial.masonryDeltaPerTick).toBeGreaterThan(0);
    expect(trade.masonryDeltaPerTick).toBeLessThan(0);
    expect(scholar.masonryDeltaPerTick).toBeLessThan(trade.masonryDeltaPerTick);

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
        SKY_ISLAND_ARCHED_BRIDGES_DISTRICT_ID,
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
    };
    const waterCobalt = setStylizedWaterMode(waterFlow, 'deep_cobalt_tide');
    const bridgesTrade = {
      ...createDefaultArchedBridgesState(),
      isConstructed: true,
      bridgesMode: 'grand_trade_span' as const,
      masonryIntegrityPercent: 100,
    };
    const bridgesScholar = setArchedBridgesMode(bridgesTrade, 'scholar_arch_passage');

    // 0 matches -> none
    expect(
      computeArchedBridgesSnapshot(
        save,
        coreLane,
        satQuarry,
        dayGolden,
        cloudsCirrus,
        camOrbit,
        canalRing,
        waterFlow,
        bridgesScholar,
      ).synergyTier,
    ).toBe('none');

    // 1 match -> double (x1.07)
    expect(
      computeArchedBridgesSnapshot(
        save,
        coreLane,
        satSolar,
        dayZenith,
        cloudsMist,
        camZenith,
        canalTurbine,
        waterCobalt,
        bridgesTrade,
      ).synergyMultiplier,
    ).toBe(SKY_ISLAND_BRIDGES_DOUBLE_SYNERGY_MULTIPLIER);

    // 2 matches -> triple (x1.16)
    expect(
      computeArchedBridgesSnapshot(
        save,
        coreLane,
        satQuarry,
        dayZenith,
        cloudsMist,
        camZenith,
        canalTurbine,
        waterCobalt,
        bridgesTrade,
      ).synergyMultiplier,
    ).toBe(SKY_ISLAND_BRIDGES_TRIPLE_SYNERGY_MULTIPLIER);

    // 3 matches -> quadruple (x1.25)
    expect(
      computeArchedBridgesSnapshot(
        save,
        coreLane,
        satQuarry,
        dayGolden,
        cloudsMist,
        camZenith,
        canalTurbine,
        waterCobalt,
        bridgesTrade,
      ).synergyMultiplier,
    ).toBe(SKY_ISLAND_BRIDGES_QUADRUPLE_SYNERGY_MULTIPLIER);

    // 4 matches -> quintuple (x1.35)
    expect(
      computeArchedBridgesSnapshot(
        save,
        coreLane,
        satQuarry,
        dayGolden,
        cloudsCirrus,
        camZenith,
        canalTurbine,
        waterCobalt,
        bridgesTrade,
      ).synergyMultiplier,
    ).toBe(SKY_ISLAND_BRIDGES_QUINTUPLE_SYNERGY_MULTIPLIER);

    // 5 matches -> sextuple (x1.45)
    expect(
      computeArchedBridgesSnapshot(
        save,
        coreLane,
        satQuarry,
        dayGolden,
        cloudsCirrus,
        camOrbit,
        canalTurbine,
        waterCobalt,
        bridgesTrade,
      ).synergyMultiplier,
    ).toBe(SKY_ISLAND_BRIDGES_SEXTUPLE_SYNERGY_MULTIPLIER);

    // 6 matches -> septuple (x1.56)
    expect(
      computeArchedBridgesSnapshot(
        save,
        coreLane,
        satQuarry,
        dayGolden,
        cloudsCirrus,
        camOrbit,
        canalRing,
        waterCobalt,
        bridgesTrade,
      ).synergyMultiplier,
    ).toBe(SKY_ISLAND_BRIDGES_SEPTUPLE_SYNERGY_MULTIPLIER);

    // 7 matches -> octuple (x1.68)
    const octSnap = computeArchedBridgesSnapshot(
      save,
      coreLane,
      satQuarry,
      dayGolden,
      cloudsCirrus,
      camOrbit,
      canalRing,
      waterFlow,
      bridgesTrade,
    );
    expect(octSnap.synergyTier).toBe('octuple');
    expect(octSnap.synergyMatchCount).toBe(7);
    expect(octSnap.synergyMultiplier).toBe(SKY_ISLAND_BRIDGES_OCTUPLE_SYNERGY_MULTIPLIER);
    expect(octSnap.tradeBonusPercent).toBe(Math.round(0.28 * 1.68 * 100));

    // Recovery mode: ceremonial_stone_haven restores +4% per tick
    const coreShelter = setSkyIslandAltitudeMode(coreLane, 'low_canopy_shelter');
    const satStatue = setSatelliteIsletsMode(satQuarry, 'statue_sanctuary_ring');
    const dayDawn = setCityDaylightMode(dayGolden, 'amber_dawn_calm');
    const cloudsVelvet = setStylizedSkyCloudsMode(cloudsCirrus, 'velvet_horizon_calm');
    const camSerene = setCityOrbitalCameraMode(camOrbit, 'serene_glide_overview');
    const canalMirror = setCentralCanalMode(canalRing, 'tranquil_mirror_moat');
    const waterCalm = setStylizedWaterMode(waterFlow, 'crystal_shore_calm');
    const bridgesCalm = setArchedBridgesMode(
      { ...bridgesTrade, masonryIntegrityPercent: 48 },
      'ceremonial_stone_haven',
    );
    const tickedCalm = advanceArchedBridgesTick(
      bridgesCalm,
      coreShelter,
      satStatue,
      dayDawn,
      cloudsVelvet,
      camSerene,
      canalMirror,
      waterCalm,
    );
    expect(tickedCalm.masonryIntegrityPercent).toBe(52);
    expect(tickedCalm.ticksElapsed).toBe(1);

    // Anti soft-lock floor: 0% across all 8 layers -> efficiencyFactor strictly 0.6 (IEEE-754 drift-safe)
    let depletedBridges: ArchedBridgesState = bridgesScholar;
    for (let i = 0; i < 30; i += 1) {
      depletedBridges = advanceArchedBridgesTick(
        depletedBridges,
        { ...coreLane, aetherStabilityPercent: 0 },
        { ...satQuarry, tetherIntegrityPercent: 0 },
        { ...dayGolden, mirrorClarityPercent: 0 },
        { ...cloudsCirrus, cloudHarmonyPercent: 0 },
        { ...camOrbit, lensCalibrationPercent: 0 },
        { ...canalRing, stoneSealPercent: 0 },
        { ...waterFlow, surfaceClarityPercent: 0 },
      );
    }
    expect(depletedBridges.masonryIntegrityPercent).toBe(0);
    const floorSnap = computeArchedBridgesSnapshot(
      save,
      { ...coreLane, aetherStabilityPercent: 0 },
      { ...satQuarry, tetherIntegrityPercent: 0 },
      { ...dayGolden, mirrorClarityPercent: 0 },
      { ...cloudsCirrus, cloudHarmonyPercent: 0 },
      { ...camOrbit, lensCalibrationPercent: 0 },
      { ...canalRing, stoneSealPercent: 0 },
      { ...waterFlow, surfaceClarityPercent: 0 },
      depletedBridges,
    );
    expect(floorSnap.efficiencyFactor).toBe(SKY_ISLAND_ARCHED_BRIDGES_MIN_EFFICIENCY_FLOOR);
    expect(floorSnap.isCriticalMasonry).toBe(true);
    expect(floorSnap.energyBonusRatio).toBeGreaterThan(0);

    // Repair restores immutably to 100%
    const repaired = repairArchedBridgesMasonry(depletedBridges, {
      nowIso: '2026-12-27T05:00:00.000Z',
    });
    expect(depletedBridges.masonryIntegrityPercent).toBe(0);
    expect(repaired.masonryIntegrityPercent).toBe(100);
    expect(repaired.totalRepairs).toBe(1);
    expect(repaired.lastRepairedAtIso).toBe('2026-12-27T05:00:00.000Z');
  });

  it('guards NaN/Infinity/negatives, verifies Zero-Allocation buffers, and checks render guards', () => {
    const poisoned = sanitizeArchedBridgesState({
      isConstructed: true,
      bridgesMode: 'unknown_mode' as never,
      masonryIntegrityPercent: Number.NaN,
      totalRepairs: -7,
      ticksElapsed: Number.POSITIVE_INFINITY,
    });
    expect(poisoned.bridgesMode).toBe('grand_trade_span');
    expect(poisoned.masonryIntegrityPercent).toBe(100);
    expect(poisoned.totalRepairs).toBe(0);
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
        SKY_ISLAND_ARCHED_BRIDGES_DISTRICT_ID,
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
    const water = {
      ...createDefaultStylizedWaterState(),
      isConstructed: true,
      waterMode: 'turquoise_foam_flow' as const,
    };
    const save = { houseUpgradeLevel: Number.NaN, planet: { level: 5 } };

    expect(
      applyArchedBridgesEnergyBonus(
        Number.NaN,
        save,
        core,
        sat,
        day,
        clouds,
        cam,
        canal,
        water,
        poisoned,
      ),
    ).toBe(0);
    expect(
      applyArchedBridgesTradeBonus(-50, save, core, sat, day, clouds, cam, canal, water, poisoned),
    ).toBe(0);
    expect(
      applyArchedBridgesWisdomBonus(
        100,
        save,
        core,
        sat,
        day,
        clouds,
        cam,
        canal,
        water,
        poisoned,
      ),
    ).toBeCloseTo(120.16, 2);

    // Zero-Allocation snapshot buffer
    const snapBuf = createArchedBridgesSnapshotBuffer();
    expect(
      computeArchedBridgesSnapshotInto(
        snapBuf,
        save,
        core,
        sat,
        day,
        clouds,
        cam,
        canal,
        water,
        poisoned,
      ),
    ).toBe(snapBuf);

    // Zero-Allocation lantern glow buffer
    const gBuf = createArchedBridgesLanternGlowBuffer();
    const g1 = computeArchedBridgesLanternGlowInto(
      gBuf,
      'scholar_arch_passage',
      80,
      0.6,
      5.5,
      false,
    );
    expect(g1).toBe(gBuf);
    expect(g1.lanternHex).toBe(ARCHED_BRIDGES_MODE_PRESETS.scholar_arch_passage.lanternEmissiveHex);
    expect(Number.isFinite(g1.emissiveIntensity)).toBe(true);

    const gReduced = computeArchedBridgesLanternGlowInto(
      gBuf,
      'ceremonial_stone_haven',
      Number.NaN,
      Number.POSITIVE_INFINITY,
      42.0,
      true,
    );
    expect(gReduced).toBe(gBuf);
    expect(gReduced.pulseOffset).toBe(0);
    expect(Number.isFinite(gReduced.emissiveIntensity)).toBe(true);

    // Render guards (0 extra Draw Calls pre-build / Lv.1–3 / Hell / Underwater)
    expect(
      shouldRenderArchedBridges3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        isWaterShaderConstructed: false,
        isArchedBridgesConstructed: true,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderArchedBridges3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        isWaterShaderConstructed: true,
        isArchedBridgesConstructed: false,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderArchedBridges3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        isWaterShaderConstructed: true,
        isArchedBridgesConstructed: true,
        mainHouseLevel: 1,
      }),
    ).toBe(false);
    expect(
      shouldRenderArchedBridges3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        isWaterShaderConstructed: true,
        isArchedBridgesConstructed: true,
        mainHouseLevel: 3,
      }),
    ).toBe(false);
    expect(
      shouldRenderArchedBridges3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        isWaterShaderConstructed: true,
        isArchedBridgesConstructed: true,
        mainHouseLevel: 5,
        isHellModeActive: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderArchedBridges3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        isWaterShaderConstructed: true,
        isArchedBridgesConstructed: true,
        mainHouseLevel: 5,
        isUnderwater: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderArchedBridges3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        isDaylightConstructed: true,
        isCloudsConstructed: true,
        isOrbitalCameraConstructed: true,
        isCentralCanalConstructed: true,
        isWaterShaderConstructed: true,
        isArchedBridgesConstructed: true,
        mainHouseLevel: 4,
      }),
    ).toBe(true);
  });

  it('auto-exposes Phase 138 arched canal bridges entry in AI Oracle encyclopedia without dynamicModuleCount drift', () => {
    const catalog = buildAutoGuideCatalog();
    expect(catalog.dynamicModuleCount).toBe(0);
    const matches = searchOracleGuideCatalog(catalog, 'پل‌های قوسی روی کانال');
    expect(matches.some((e) => e.id === 'pillar_sky_island_arched_bridges')).toBe(true);
    expect(matches.find((e) => e.id === 'pillar_sky_island_arched_bridges')?.actionTarget).toBe(
      'open_sky_island',
    );
  });
});
