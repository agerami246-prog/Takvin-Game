import { describe, expect, it } from 'vitest';
import {
  SKY_ISLAND_DISTRICT_REGISTRY,
  SKY_ISLAND_GLOBAL_PHASE_NUMBER,
  SKY_ISLAND_ROADMAP_CURRENT_PHASE,
  constructSkyIslandCore,
  createDefaultSkyIslandCoreState,
  setSkyIslandAltitudeMode,
} from '../skyIslandCoreEngine';
import {
  SATELLITE_ISLET_ANCHORS,
  constructSatelliteIslets,
  createDefaultSatelliteIsletsState,
  setSatelliteIsletsMode,
} from '../satelliteIsletsInstancer';
import {
  constructCityDaylight,
  createDefaultCityDaylightState,
  setCityDaylightMode,
} from '../cityDaylightEngine';
import {
  constructStylizedSkyClouds,
  createDefaultStylizedSkyCloudsState,
  setStylizedSkyCloudsMode,
} from '../stylizedSkyClouds';
import {
  constructCityOrbitalCamera,
  createDefaultCityOrbitalCameraState,
  setCityOrbitalCameraMode,
} from '../cityOrbitalCamera';
import {
  constructCentralCanal,
  createDefaultCentralCanalState,
  setCentralCanalMode,
} from '../centralCanalMesh';
import {
  constructStylizedWater,
  createDefaultStylizedWaterState,
  setStylizedWaterMode,
} from '../stylizedWaterShader';
import {
  constructArchedBridges,
  createDefaultArchedBridgesState,
  setArchedBridgesMode,
} from '../archedCanalBridges';
import {
  SKY_BRIDGE_ANCHOR_INNER_RADIUS_METERS,
  SKY_BRIDGE_ANCHOR_INNER_Y_METERS,
  SKY_BRIDGE_CONNECTORS_MODE_ORDER,
  SKY_BRIDGE_CONNECTORS_MODE_PRESETS,
  SKY_BRIDGE_MAX_COUNT,
  SKY_ISLAND_SKY_BRIDGES_COST,
  SKY_ISLAND_SKY_BRIDGES_DISTRICT_ID,
  SKY_ISLAND_SKY_BRIDGES_DOUBLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_SKY_BRIDGES_MIN_EFFICIENCY_FLOOR,
  SKY_ISLAND_SKY_BRIDGES_NONUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_SKY_BRIDGES_OCTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_SKY_BRIDGES_QUADRUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_SKY_BRIDGES_QUINTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_SKY_BRIDGES_SEPTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_SKY_BRIDGES_SEXTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_SKY_BRIDGES_STORAGE_PREFIX,
  SKY_ISLAND_SKY_BRIDGES_TRIPLE_SYNERGY_MULTIPLIER,
  advanceSkyBridgeConnectorsTick,
  applySkyBridgeConnectorsEnergyBonus,
  applySkyBridgeConnectorsTradeBonus,
  applySkyBridgeConnectorsWisdomBonus,
  clearSkyBridgeConnectorsState,
  computeSkyBridgeConnectorsSnapshot,
  computeSkyBridgeConnectorsSnapshotInto,
  computeSkyBridgeGlowInto,
  computeSkyBridgeSpanTransformInto,
  constructSkyBridgeConnectors,
  createDefaultSkyBridgeConnectorsState,
  createSkyBridgeConnectorsSnapshotBuffer,
  createSkyBridgeGlowBuffer,
  createSkyBridgeSpanTransformBuffer,
  getSkyBridgeConnectorsStorageKey,
  loadSkyBridgeConnectorsState,
  repairSkyBridgeConnectors,
  sanitizeSkyBridgeConnectorsState,
  saveSkyBridgeConnectorsState,
  setSkyBridgeConnectorsMode,
  shouldRenderSkyBridgeConnectors3D,
} from '../skyBridgeConnectors';
import {
  UNIFIED_GAMEPLAY_SUBSYSTEM_PREFIXES,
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

function buildPrerequisiteChain(saveInput: {
  schemaVersion: number;
  id: string;
  gold: number;
  houseUpgradeLevel: number;
  shopInventory: { manaStones: number };
  planet: { level: number; resources: { energy: number } };
  keepField?: string;
}) {
  const coreRes = constructSkyIslandCore(saveInput, null, { nowIso: '2026-12-27T05:00:00.000Z' });
  const satRes = constructSatelliteIslets(coreRes.save, coreRes.state, null, {
    nowIso: '2026-12-27T05:01:00.000Z',
  });
  const dayRes = constructCityDaylight(satRes.save, satRes.coreState, satRes.satelliteState, null, {
    nowIso: '2026-12-27T05:02:00.000Z',
  });
  const cloudsRes = constructStylizedSkyClouds(
    dayRes.save,
    dayRes.coreState,
    satRes.satelliteState,
    dayRes.daylightState,
    null,
    { nowIso: '2026-12-27T05:03:00.000Z' },
  );
  const camRes = constructCityOrbitalCamera(
    cloudsRes.save,
    cloudsRes.coreState,
    satRes.satelliteState,
    dayRes.daylightState,
    cloudsRes.cloudsState,
    null,
    { nowIso: '2026-12-27T05:04:00.000Z' },
  );
  const canalRes = constructCentralCanal(
    camRes.save,
    camRes.coreState,
    satRes.satelliteState,
    dayRes.daylightState,
    cloudsRes.cloudsState,
    camRes.orbitalCameraState,
    null,
    { nowIso: '2026-12-27T05:05:00.000Z' },
  );
  const waterRes = constructStylizedWater(
    canalRes.save,
    canalRes.coreState,
    satRes.satelliteState,
    dayRes.daylightState,
    cloudsRes.cloudsState,
    camRes.orbitalCameraState,
    canalRes.canalState,
    null,
    { nowIso: '2026-12-27T05:06:00.000Z' },
  );
  const archedRes = constructArchedBridges(
    waterRes.save,
    waterRes.coreState,
    satRes.satelliteState,
    dayRes.daylightState,
    cloudsRes.cloudsState,
    camRes.orbitalCameraState,
    canalRes.canalState,
    waterRes.waterState,
    null,
    { nowIso: '2026-12-27T05:07:00.000Z' },
  );
  return {
    coreRes,
    satRes,
    dayRes,
    cloudsRes,
    camRes,
    canalRes,
    waterRes,
    archedRes,
  };
}

describe('skyBridgeConnectors (Roadmap 4 Phase 9/50 — Global Phase 139/200, Wave 2)', () => {
  it('aligns registry constants and enforces Phases 131–138 prerequisites, Lv.4 lock, and atomic build', () => {
    expect(SKY_ISLAND_ROADMAP_CURRENT_PHASE).toBeGreaterThanOrEqual(9);
    expect(SKY_ISLAND_GLOBAL_PHASE_NUMBER).toBeGreaterThanOrEqual(139);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[8].id).toBe(SKY_ISLAND_SKY_BRIDGES_DISTRICT_ID);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[8].roadmapFileRef).toBe('skyBridgeConnectors.ts');
    expect(SKY_ISLAND_DISTRICT_REGISTRY[8].isActiveInCurrentBuild).toBe(true);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[9].roadmapFileRef).toBe('waterFeatureParticles.ts');
    expect(typeof SKY_ISLAND_DISTRICT_REGISTRY[9].isActiveInCurrentBuild).toBe('boolean');

    expect(SKY_BRIDGE_MAX_COUNT).toBe(SATELLITE_ISLET_ANCHORS.length);
    expect(SKY_BRIDGE_ANCHOR_INNER_RADIUS_METERS).toBeGreaterThan(10);
    expect(SKY_BRIDGE_ANCHOR_INNER_Y_METERS).toBeGreaterThan(0);

    const richSave = {
      schemaVersion: 2,
      id: 'save_sky_bridges_1',
      gold: 12000,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: 80 },
      planet: { level: 4, resources: { energy: 10000 } },
      keepField: 'preserve-me-139',
    };

    // 1) Locked before Phase 131 core
    const noCore = constructSkyBridgeConnectors(
      richSave,
      createDefaultSkyIslandCoreState(),
      createDefaultSatelliteIsletsState(),
      createDefaultCityDaylightState(),
      createDefaultStylizedSkyCloudsState(),
      createDefaultCityOrbitalCameraState(),
      createDefaultCentralCanalState(),
      createDefaultStylizedWaterState(),
      createDefaultArchedBridgesState(),
    );
    expect(noCore.ok).toBe(false);
    expect(noCore.reason).toBe('core_required');
    expect(noCore.save.gold).toBe(12000);

    const chain = buildPrerequisiteChain(richSave);

    // 2) Locked after each intermediate layer up to arched_bridges_required
    expect(
      constructSkyBridgeConnectors(chain.coreRes.save, chain.coreRes.state).reason,
    ).toBe('satellites_required');
    expect(
      constructSkyBridgeConnectors(
        chain.satRes.save,
        chain.satRes.coreState,
        chain.satRes.satelliteState,
      ).reason,
    ).toBe('daylight_required');
    expect(
      constructSkyBridgeConnectors(
        chain.dayRes.save,
        chain.dayRes.coreState,
        chain.satRes.satelliteState,
        chain.dayRes.daylightState,
      ).reason,
    ).toBe('clouds_required');
    expect(
      constructSkyBridgeConnectors(
        chain.cloudsRes.save,
        chain.cloudsRes.coreState,
        chain.satRes.satelliteState,
        chain.dayRes.daylightState,
        chain.cloudsRes.cloudsState,
      ).reason,
    ).toBe('orbital_camera_required');
    expect(
      constructSkyBridgeConnectors(
        chain.camRes.save,
        chain.camRes.coreState,
        chain.satRes.satelliteState,
        chain.dayRes.daylightState,
        chain.cloudsRes.cloudsState,
        chain.camRes.orbitalCameraState,
      ).reason,
    ).toBe('central_canal_required');
    expect(
      constructSkyBridgeConnectors(
        chain.canalRes.save,
        chain.canalRes.coreState,
        chain.satRes.satelliteState,
        chain.dayRes.daylightState,
        chain.cloudsRes.cloudsState,
        chain.camRes.orbitalCameraState,
        chain.canalRes.canalState,
      ).reason,
    ).toBe('water_shader_required');
    expect(
      constructSkyBridgeConnectors(
        chain.waterRes.save,
        chain.waterRes.coreState,
        chain.satRes.satelliteState,
        chain.dayRes.daylightState,
        chain.cloudsRes.cloudsState,
        chain.camRes.orbitalCameraState,
        chain.canalRes.canalState,
        chain.waterRes.waterState,
      ).reason,
    ).toBe('arched_bridges_required');

    const { archedRes } = chain;

    // 3) Locked below Lv.4
    const lowLevelRes = constructSkyBridgeConnectors(
      { ...archedRes.save, houseUpgradeLevel: 3, planet: { level: 3, resources: { energy: 5000 } } },
      archedRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      archedRes.bridgesState,
    );
    expect(lowLevelRes.ok).toBe(false);
    expect(lowLevelRes.reason).toBe('level_locked');

    // 4) Insufficient gold / energy / mana — zero partial mutation
    const lowGold = constructSkyBridgeConnectors(
      { ...archedRes.save, gold: SKY_ISLAND_SKY_BRIDGES_COST.gold - 1 },
      archedRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      archedRes.bridgesState,
    );
    expect(lowGold.ok).toBe(false);
    expect(lowGold.reason).toBe('insufficient_gold');
    expect(lowGold.deducted).toEqual({ gold: 0, energy: 0, manaStones: 0 });
    expect(lowGold.save.gold).toBe(SKY_ISLAND_SKY_BRIDGES_COST.gold - 1);

    const lowEnergy = constructSkyBridgeConnectors(
      {
        ...archedRes.save,
        planet: { level: 4, resources: { energy: SKY_ISLAND_SKY_BRIDGES_COST.energy - 1 } },
      },
      archedRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      archedRes.bridgesState,
    );
    expect(lowEnergy.ok).toBe(false);
    expect(lowEnergy.reason).toBe('insufficient_energy');
    expect(lowEnergy.deducted.gold).toBe(0);

    const lowMana = constructSkyBridgeConnectors(
      {
        ...archedRes.save,
        shopInventory: { manaStones: SKY_ISLAND_SKY_BRIDGES_COST.manaStones - 1 },
      },
      archedRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      archedRes.bridgesState,
    );
    expect(lowMana.ok).toBe(false);
    expect(lowMana.reason).toBe('insufficient_mana_stones');
    expect(lowMana.deducted.energy).toBe(0);

    // 5) Atomic construction succeeds and preserves schemaVersion: 2 + unrelated fields
    const built = constructSkyBridgeConnectors(
      archedRes.save,
      archedRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      archedRes.bridgesState,
      null,
      { nowIso: '2026-12-27T05:08:00.000Z' },
    );
    expect(built.ok).toBe(true);
    expect(built.reason).toBe('constructed');
    expect(built.save.schemaVersion).toBe(2);
    expect(built.save.keepField).toBe('preserve-me-139');
    expect(built.save.gold).toBe((archedRes.save.gold ?? 0) - SKY_ISLAND_SKY_BRIDGES_COST.gold);
    expect(built.save.planet?.resources?.energy).toBe(
      (archedRes.save.planet?.resources?.energy ?? 0) - SKY_ISLAND_SKY_BRIDGES_COST.energy,
    );
    expect(built.save.shopInventory?.manaStones).toBe(
      (archedRes.save.shopInventory?.manaStones ?? 0) - SKY_ISLAND_SKY_BRIDGES_COST.manaStones,
    );
    expect(built.coreState.builtDistrictIds).toContain(SKY_ISLAND_SKY_BRIDGES_DISTRICT_ID);
    expect(built.skyBridgesState.isConstructed).toBe(true);
    expect(built.skyBridgesState.cableTensionPercent).toBe(100);

    // 6) Duplicate build rejected cleanly with 0 extra charge
    const dup = constructSkyBridgeConnectors(
      built.save,
      built.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      archedRes.bridgesState,
      built.skyBridgesState,
    );
    expect(dup.ok).toBe(false);
    expect(dup.reason).toBe('already_constructed');
    expect(dup.deducted).toEqual({ gold: 0, energy: 0, manaStones: 0 });
    expect(dup.save.gold).toBe(built.save.gold);
  });

  it('hydrates legacy Phases 131–138 saves cleanly without sky bridges state', () => {
    const storage = createMemoryStorage();
    const legacySave = {
      schemaVersion: 2,
      id: 'legacy_phase_138',
      gold: 8000,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: 40 },
      planet: { level: 4, resources: { energy: 6000 } },
    };
    const chain = buildPrerequisiteChain(legacySave);
    const loaded = loadSkyBridgeConnectorsState(legacySave.id, storage);
    expect(loaded.isConstructed).toBe(false);
    expect(loaded.cableTensionPercent).toBe(100);

    const snap = computeSkyBridgeConnectorsSnapshot(
      chain.archedRes.save,
      chain.archedRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      chain.archedRes.bridgesState,
      loaded,
    );
    expect(snap.isConstructed).toBe(false);
    expect(snap.isPrerequisitesComplete).toBe(true);
    expect(snap.isArchedBridgesReady).toBe(true);
    expect(snap.canConstructNow).toBe(true);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.energyBonusRatio).toBe(0);
  });

  it('isolates state per saveId and integrates with unifiedSubsystemBackupEngine (backup, remap, list, clear)', () => {
    expect(UNIFIED_GAMEPLAY_SUBSYSTEM_PREFIXES).toContain(SKY_ISLAND_SKY_BRIDGES_STORAGE_PREFIX);

    const storage = createMemoryStorage();
    const saveA = 'slot_alpha_139';
    const saveB = 'slot_beta_139';
    const builtState = {
      ...createDefaultSkyBridgeConnectorsState(),
      isConstructed: true,
      skyBridgesMode: 'aether_conduit_span' as const,
      cableTensionPercent: 78,
      constructedAtIso: '2026-12-27T05:10:00.000Z',
    };
    saveSkyBridgeConnectorsState(builtState, saveA, storage, { emitEvent: false });

    const keyA = getSkyBridgeConnectorsStorageKey(saveA);
    expect(keyA).toBe(`${SKY_ISLAND_SKY_BRIDGES_STORAGE_PREFIX}${saveA}`);
    expect(loadSkyBridgeConnectorsState(saveA, storage).isConstructed).toBe(true);
    expect(loadSkyBridgeConnectorsState(saveA, storage).cableTensionPercent).toBe(78);
    expect(loadSkyBridgeConnectorsState(saveB, storage).isConstructed).toBe(false);

    expect(isSubsystemKeyForSave(keyA, saveA)).toBe(true);
    expect(isSubsystemKeyForSave(keyA, saveB)).toBe(false);

    const collected = collectSubsystemLocalStateForSave(saveA, storage);
    expect(collected[keyA]).toBeDefined();

    const restored = restoreSubsystemLocalStateForSave(saveB, collected, {
      storageOverride: storage,
    });
    expect(restored.remappedFromSaveId).toBe(saveA);
    expect(restored.restoredKeys).toContain(getSkyBridgeConnectorsStorageKey(saveB));
    expect(loadSkyBridgeConnectorsState(saveB, storage).skyBridgesMode).toBe('aether_conduit_span');
    expect(loadSkyBridgeConnectorsState(saveB, storage).cableTensionPercent).toBe(78);

    expect(listAllSubsystemKeysForSave(saveA, storage)).toContain(keyA);

    clearSkyBridgeConnectorsState(saveA, storage);
    expect(loadSkyBridgeConnectorsState(saveA, storage).isConstructed).toBe(false);
    expect(loadSkyBridgeConnectorsState(saveB, storage).isConstructed).toBe(true);
  });

  it('balances 3 tactical modes, scales double..nonuple synergies, and enforces IEEE-754-safe 0.6 floor', () => {
    const save = {
      schemaVersion: 2,
      id: 'save_synergy_139',
      gold: 15000,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: 80 },
      planet: { level: 4, resources: { energy: 12000 } },
    };
    const chain = buildPrerequisiteChain(save);
    const built = constructSkyBridgeConnectors(
      chain.archedRes.save,
      chain.archedRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      chain.archedRes.bridgesState,
    );

    // No single dominant strategy across the 3 modes
    const tradePreset = SKY_BRIDGE_CONNECTORS_MODE_PRESETS.luminous_trade_causeway;
    const energyPreset = SKY_BRIDGE_CONNECTORS_MODE_PRESETS.aether_conduit_span;
    const calmPreset = SKY_BRIDGE_CONNECTORS_MODE_PRESETS.turquoise_pilgrim_walkway;
    expect(tradePreset.tradeBonusRatio).toBeGreaterThan(energyPreset.tradeBonusRatio);
    expect(tradePreset.tradeBonusRatio).toBeGreaterThan(calmPreset.tradeBonusRatio);
    expect(energyPreset.energyBonusRatio).toBeGreaterThan(tradePreset.energyBonusRatio);
    expect(energyPreset.wisdomBonusRatio).toBeGreaterThan(calmPreset.wisdomBonusRatio);
    expect(calmPreset.resilienceBonusRatio).toBeGreaterThan(tradePreset.resilienceBonusRatio);
    expect(calmPreset.tensionDeltaPerTick).toBeGreaterThan(0);
    expect(energyPreset.tensionDeltaPerTick).toBeLessThan(tradePreset.tensionDeltaPerTick);

    // Start with all 8 previous layers intentionally mismatched for 0 matches (`none`)
    const mismatchCore = setSkyIslandAltitudeMode(built.coreState, 'high_aether_harvest');
    const mismatchSat = setSatelliteIsletsMode(chain.satRes.satelliteState, 'solar_relay_array');
    const mismatchDay = setCityDaylightMode(chain.dayRes.daylightState, 'radiant_zenith');
    const mismatchClouds = setStylizedSkyCloudsMode(chain.cloudsRes.cloudsState, 'prism_mist_canopy');
    const mismatchCam = setCityOrbitalCameraMode(chain.camRes.orbitalCameraState, 'survey_zenith_focus');
    const mismatchCanal = setCentralCanalMode(chain.canalRes.canalState, 'deep_basin_turbine');
    const mismatchWater = setStylizedWaterMode(chain.waterRes.waterState, 'deep_cobalt_tide');
    const mismatchArched = setArchedBridgesMode(chain.archedRes.bridgesState, 'scholar_arch_passage');

    const baseModeState = setSkyBridgeConnectorsMode(built.skyBridgesState, 'luminous_trade_causeway');

    const expectedMultipliers: ReadonlyArray<readonly [number, string, number]> = [
      [0, 'none', 1],
      [1, 'double', SKY_ISLAND_SKY_BRIDGES_DOUBLE_SYNERGY_MULTIPLIER],
      [2, 'triple', SKY_ISLAND_SKY_BRIDGES_TRIPLE_SYNERGY_MULTIPLIER],
      [3, 'quadruple', SKY_ISLAND_SKY_BRIDGES_QUADRUPLE_SYNERGY_MULTIPLIER],
      [4, 'quintuple', SKY_ISLAND_SKY_BRIDGES_QUINTUPLE_SYNERGY_MULTIPLIER],
      [5, 'sextuple', SKY_ISLAND_SKY_BRIDGES_SEXTUPLE_SYNERGY_MULTIPLIER],
      [6, 'septuple', SKY_ISLAND_SKY_BRIDGES_SEPTUPLE_SYNERGY_MULTIPLIER],
      [7, 'octuple', SKY_ISLAND_SKY_BRIDGES_OCTUPLE_SYNERGY_MULTIPLIER],
      [8, 'nonuple', SKY_ISLAND_SKY_BRIDGES_NONUPLE_SYNERGY_MULTIPLIER],
    ];

    for (const [count, tier, mult] of expectedMultipliers) {
      const snap = computeSkyBridgeConnectorsSnapshot(
        built.save,
        count >= 1 ? setSkyIslandAltitudeMode(mismatchCore, tradePreset.synergyAltitudeMode) : mismatchCore,
        count >= 2 ? setSatelliteIsletsMode(mismatchSat, tradePreset.synergySatelliteMode) : mismatchSat,
        count >= 3 ? setCityDaylightMode(mismatchDay, tradePreset.synergyDaylightMode) : mismatchDay,
        count >= 4 ? setStylizedSkyCloudsMode(mismatchClouds, tradePreset.synergyCloudsMode) : mismatchClouds,
        count >= 5 ? setCityOrbitalCameraMode(mismatchCam, tradePreset.synergyCameraMode) : mismatchCam,
        count >= 6 ? setCentralCanalMode(mismatchCanal, tradePreset.synergyCanalMode) : mismatchCanal,
        count >= 7 ? setStylizedWaterMode(mismatchWater, tradePreset.synergyWaterMode) : mismatchWater,
        count >= 8 ? setArchedBridgesMode(mismatchArched, tradePreset.synergyArchedBridgesMode) : mismatchArched,
        baseModeState,
      );
      expect(snap.synergyMatchCount).toBe(count);
      expect(snap.synergyTier).toBe(tier);
      expect(snap.synergyMultiplier).toBe(mult);
    }

    // Tick wear, calm mode recovery (+4/tick), and immutable repair to 100%
    const energyModeState = setSkyBridgeConnectorsMode(built.skyBridgesState, 'aether_conduit_span');
    const afterWear = advanceSkyBridgeConnectorsTick(
      energyModeState,
      built.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      chain.archedRes.bridgesState,
    );
    expect(afterWear.cableTensionPercent).toBe(95);
    expect(afterWear.ticksElapsed).toBe(1);

    const calmModeState = setSkyBridgeConnectorsMode(afterWear, 'turquoise_pilgrim_walkway');
    const afterRecovery = advanceSkyBridgeConnectorsTick(calmModeState);
    expect(afterRecovery.cableTensionPercent).toBe(99);

    const repaired = repairSkyBridgeConnectors(afterWear, { nowIso: '2026-12-27T05:20:00.000Z' });
    expect(repaired).not.toBe(afterWear);
    expect(afterWear.cableTensionPercent).toBe(95);
    expect(repaired.cableTensionPercent).toBe(100);
    expect(repaired.totalRetensions).toBe(1);

    // IEEE-754 drift-safe anti soft-lock floor === 0.6 when ALL 9 layers are at 0%
    const zeroCore = { ...built.coreState, aetherStabilityPercent: 0 };
    const zeroSat = { ...chain.satRes.satelliteState, tetherIntegrityPercent: 0 };
    const zeroDay = { ...chain.dayRes.daylightState, mirrorClarityPercent: 0 };
    const zeroClouds = { ...chain.cloudsRes.cloudsState, cloudHarmonyPercent: 0 };
    const zeroCam = { ...chain.camRes.orbitalCameraState, lensCalibrationPercent: 0 };
    const zeroCanal = { ...chain.canalRes.canalState, stoneSealPercent: 0 };
    const zeroWater = { ...chain.waterRes.waterState, surfaceClarityPercent: 0 };
    const zeroArched = { ...chain.archedRes.bridgesState, masonryIntegrityPercent: 0 };
    const zeroSky = { ...built.skyBridgesState, cableTensionPercent: 0 };

    const flooredSnap = computeSkyBridgeConnectorsSnapshot(
      built.save,
      zeroCore,
      zeroSat,
      zeroDay,
      zeroClouds,
      zeroCam,
      zeroCanal,
      zeroWater,
      zeroArched,
      zeroSky,
    );
    expect(flooredSnap.efficiencyFactor).toBe(SKY_ISLAND_SKY_BRIDGES_MIN_EFFICIENCY_FLOOR);
    expect(flooredSnap.efficiencyFactor).toBe(0.6);
    expect(flooredSnap.isCriticalTension).toBe(true);
    expect(flooredSnap.needsRetension).toBe(true);

    expect(SKY_BRIDGE_CONNECTORS_MODE_ORDER).toHaveLength(3);
  });

  it('guards NaN/Infinity/negative inputs, maintains Zero-Allocation hot paths, and enforces 3D render guards', () => {
    const corrupted = sanitizeSkyBridgeConnectorsState({
      isConstructed: true,
      skyBridgesMode: 'unknown_mode',
      cableTensionPercent: Number.NaN,
      totalRetensions: -5,
      ticksElapsed: Number.POSITIVE_INFINITY,
    });
    expect(corrupted.skyBridgesMode).toBe('luminous_trade_causeway');
    expect(corrupted.cableTensionPercent).toBe(100);
    expect(corrupted.totalRetensions).toBe(0);
    expect(corrupted.ticksElapsed).toBe(0);

    // Zero-Allocation snapshot buffer identity check
    const snapBuf = createSkyBridgeConnectorsSnapshotBuffer();
    const out1 = computeSkyBridgeConnectorsSnapshotInto(
      snapBuf,
      { houseUpgradeLevel: Number.NaN, gold: -10, planet: { resources: { energy: Number.POSITIVE_INFINITY } } },
      { ...createDefaultSkyIslandCoreState(), isConstructed: true },
      { ...createDefaultSatelliteIsletsState(), isConstructed: true },
      { ...createDefaultCityDaylightState(), isConstructed: true },
      { ...createDefaultStylizedSkyCloudsState(), isConstructed: true },
      { ...createDefaultCityOrbitalCameraState(), isConstructed: true },
      { ...createDefaultCentralCanalState(), isConstructed: true },
      { ...createDefaultStylizedWaterState(), isConstructed: true },
      { ...createDefaultArchedBridgesState(), isConstructed: true },
      { ...createDefaultSkyBridgeConnectorsState(), isConstructed: true, skyBridgesMode: 'aether_conduit_span' },
    );
    expect(out1).toBe(snapBuf);
    expect(Number.isFinite(out1.energyBonusRatio)).toBe(true);
    expect(Number.isFinite(out1.efficiencyFactor)).toBe(true);

    // Bonus helpers reject NaN and negative inputs safely
    expect(applySkyBridgeConnectorsEnergyBonus(Number.NaN, {})).toBe(0);
    expect(applySkyBridgeConnectorsTradeBonus(-500, {})).toBe(0);
    expect(applySkyBridgeConnectorsWisdomBonus(Number.POSITIVE_INFINITY, {})).toBe(0);

    // Zero-Allocation glow buffer & reducedMotion halts pulse
    const glowBuf = createSkyBridgeGlowBuffer();
    const g1 = computeSkyBridgeGlowInto(glowBuf, 'luminous_trade_causeway', 80, 0.5, 1.25, true);
    const g2 = computeSkyBridgeGlowInto(glowBuf, 'luminous_trade_causeway', 80, 0.5, 9.75, true);
    expect(g1).toBe(glowBuf);
    expect(g2).toBe(glowBuf);
    expect(g1.pulseOffset).toBe(0);
    expect(g2.pulseOffset).toBe(0);
    expect(g1.emissiveIntensity).toBe(g2.emissiveIntensity);

    const gAnim = computeSkyBridgeGlowInto(glowBuf, 'aether_conduit_span', Number.NaN, Number.NaN, 1.0, false);
    expect(Number.isFinite(gAnim.emissiveIntensity)).toBe(true);
    expect(gAnim.pulseOffset).not.toBe(0);

    // Zero-Allocation span transform solver with NaN guard
    const spanBuf = createSkyBridgeSpanTransformBuffer();
    const s1 = computeSkyBridgeSpanTransformInto(spanBuf, 15.8, 1.65, 0, 34, 4.1, 0);
    expect(s1).toBe(spanBuf);
    expect(s1.length).toBeGreaterThan(15);
    expect(Number.isFinite(s1.yawRad)).toBe(true);
    expect(Number.isFinite(s1.pitchRad)).toBe(true);
    expect(s1.pitchRad).toBeLessThan(0);

    const sNan = computeSkyBridgeSpanTransformInto(
      spanBuf,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NaN,
      Number.NEGATIVE_INFINITY,
      Number.NaN,
      0,
    );
    expect(Number.isFinite(sNan.midX)).toBe(true);
    expect(Number.isFinite(sNan.length)).toBe(true);

    // 3D Render guard: 0 Draw Calls before build, at Lv.1, in Hell, or Underwater
    const fullGuard = {
      isCoreConstructed: true,
      isSatellitesConstructed: true,
      isDaylightConstructed: true,
      isCloudsConstructed: true,
      isOrbitalCameraConstructed: true,
      isCentralCanalConstructed: true,
      isWaterShaderConstructed: true,
      isArchedBridgesConstructed: true,
      isSkyBridgesConstructed: true,
      mainHouseLevel: 4,
      isHellModeActive: false,
      isUnderwater: false,
    };
    expect(shouldRenderSkyBridgeConnectors3D(fullGuard)).toBe(true);
    expect(shouldRenderSkyBridgeConnectors3D({ ...fullGuard, isSkyBridgesConstructed: false })).toBe(false);
    expect(shouldRenderSkyBridgeConnectors3D({ ...fullGuard, isArchedBridgesConstructed: false })).toBe(false);
    expect(shouldRenderSkyBridgeConnectors3D({ ...fullGuard, mainHouseLevel: 1 })).toBe(false);
    expect(shouldRenderSkyBridgeConnectors3D({ ...fullGuard, isHellModeActive: true })).toBe(false);
    expect(shouldRenderSkyBridgeConnectors3D({ ...fullGuard, isUnderwater: true })).toBe(false);
  });

  it('auto-exposes Phase 139 sky bridge connectors entry in AI Oracle encyclopedia without dynamicModuleCount drift', () => {
    const catalog = buildAutoGuideCatalog();
    expect(catalog.dynamicModuleCount).toBe(0);
    const matches = searchOracleGuideCatalog(catalog, 'پل‌های معلق جزایر اقماری');
    expect(matches.some((e) => e.id === 'pillar_sky_island_sky_bridges')).toBe(true);
    expect(matches.find((e) => e.id === 'pillar_sky_island_sky_bridges')?.actionTarget).toBe(
      'open_sky_island',
    );
  });
});
