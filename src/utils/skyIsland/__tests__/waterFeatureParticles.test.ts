import { describe, expect, it } from 'vitest';
import {
  SKY_ISLAND_DISTRICT_REGISTRY,
  SKY_ISLAND_GLOBAL_PHASE_NUMBER,
  SKY_ISLAND_ROADMAP_CURRENT_PHASE,
  constructSkyIslandCore,
  createDefaultSkyIslandCoreState,
  setSkyIslandAltitudeMode,
  type SkyIslandSaveLike,
} from '../skyIslandCoreEngine';
import {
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
  constructSkyBridgeConnectors,
  createDefaultSkyBridgeConnectorsState,
  setSkyBridgeConnectorsMode,
} from '../skyBridgeConnectors';
import {
  SKY_ISLAND_WATER_PARTICLES_COST,
  SKY_ISLAND_WATER_PARTICLES_DECUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_WATER_PARTICLES_DISTRICT_ID,
  SKY_ISLAND_WATER_PARTICLES_DOUBLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_WATER_PARTICLES_MIN_EFFICIENCY_FLOOR,
  SKY_ISLAND_WATER_PARTICLES_NONUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_WATER_PARTICLES_OCTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_WATER_PARTICLES_QUADRUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_WATER_PARTICLES_QUINTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_WATER_PARTICLES_SEPTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_WATER_PARTICLES_SEXTUPLE_SYNERGY_MULTIPLIER,
  SKY_ISLAND_WATER_PARTICLES_STORAGE_PREFIX,
  SKY_ISLAND_WATER_PARTICLES_TRIPLE_SYNERGY_MULTIPLIER,
  WATER_FEATURE_FOUNTAIN_JET_COUNT,
  WATER_FEATURE_PARTICLES_MODE_ORDER,
  WATER_FEATURE_PARTICLES_MODE_PRESETS,
  WATER_FEATURE_WATERFALL_STREAM_COUNT,
  advanceWaterFeatureParticlesTick,
  applyWaterFeatureParticlesEnergyBonus,
  applyWaterFeatureParticlesTradeBonus,
  applyWaterFeatureParticlesWisdomBonus,
  clearWaterFeatureParticlesState,
  computeWaterFeatureParticlesSnapshot,
  computeWaterFeatureParticlesSnapshotInto,
  computeWaterFeatureVisualParamsInto,
  constructWaterFeatureParticles,
  createDefaultWaterFeatureParticlesState,
  createWaterFeatureParticlesSnapshotBuffer,
  createWaterFeatureVisualParamsBuffer,
  fillWaterFeatureParticlesInto,
  getWaterFeatureParticleCountForQuality,
  getWaterFeatureParticlesStorageKey,
  loadWaterFeatureParticlesState,
  sanitizeWaterFeatureParticlesState,
  saveWaterFeatureParticlesState,
  serviceWaterFeatureNozzles,
  setWaterFeatureParticlesMode,
  shouldRenderWaterFeatureParticles3D,
} from '../waterFeatureParticles';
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
      return map.has(key) ? (map.get(key) ?? null) : null;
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

function buildFullPrerequisiteChain(baseSave: SkyIslandSaveLike & Record<string, unknown>) {
  const coreRes = constructSkyIslandCore(baseSave, createDefaultSkyIslandCoreState(), {
    nowIso: '2026-12-27T01:00:00.000Z',
  });
  const satRes = constructSatelliteIslets(
    coreRes.save,
    coreRes.state,
    createDefaultSatelliteIsletsState(),
    { nowIso: '2026-12-27T01:05:00.000Z' },
  );
  const dayRes = constructCityDaylight(
    satRes.save,
    satRes.coreState,
    satRes.satelliteState,
    createDefaultCityDaylightState(),
    { nowIso: '2026-12-27T01:10:00.000Z' },
  );
  const cloudsRes = constructStylizedSkyClouds(
    dayRes.save,
    dayRes.coreState,
    satRes.satelliteState,
    dayRes.daylightState,
    createDefaultStylizedSkyCloudsState(),
    { nowIso: '2026-12-27T01:15:00.000Z' },
  );
  const camRes = constructCityOrbitalCamera(
    cloudsRes.save,
    cloudsRes.coreState,
    satRes.satelliteState,
    dayRes.daylightState,
    cloudsRes.cloudsState,
    createDefaultCityOrbitalCameraState(),
    { nowIso: '2026-12-27T01:20:00.000Z' },
  );
  const canalRes = constructCentralCanal(
    camRes.save,
    camRes.coreState,
    satRes.satelliteState,
    dayRes.daylightState,
    cloudsRes.cloudsState,
    camRes.orbitalCameraState,
    createDefaultCentralCanalState(),
    { nowIso: '2026-12-27T01:25:00.000Z' },
  );
  const waterRes = constructStylizedWater(
    canalRes.save,
    canalRes.coreState,
    satRes.satelliteState,
    dayRes.daylightState,
    cloudsRes.cloudsState,
    camRes.orbitalCameraState,
    canalRes.canalState,
    createDefaultStylizedWaterState(),
    { nowIso: '2026-12-27T01:30:00.000Z' },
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
    createDefaultArchedBridgesState(),
    { nowIso: '2026-12-27T01:35:00.000Z' },
  );
  const skyRes = constructSkyBridgeConnectors(
    archedRes.save,
    archedRes.coreState,
    satRes.satelliteState,
    dayRes.daylightState,
    cloudsRes.cloudsState,
    camRes.orbitalCameraState,
    canalRes.canalState,
    waterRes.waterState,
    archedRes.bridgesState,
    createDefaultSkyBridgeConnectorsState(),
    { nowIso: '2026-12-27T01:40:00.000Z' },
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
    skyRes,
  };
}

describe('waterFeatureParticles (Roadmap 4 Phase 10/50 — Global Phase 140/200, Wave 2 Finale)', () => {
  it('aligns registry constants (10/140) and enforces Phases 131–139 prerequisites, Lv.4 lock, and atomic build', () => {
    expect(SKY_ISLAND_ROADMAP_CURRENT_PHASE).toBeGreaterThanOrEqual(10);
    expect(SKY_ISLAND_GLOBAL_PHASE_NUMBER).toBeGreaterThanOrEqual(140);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[9].id).toBe(SKY_ISLAND_WATER_PARTICLES_DISTRICT_ID);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[9].roadmapFileRef).toBe('waterFeatureParticles.ts');
    expect(SKY_ISLAND_DISTRICT_REGISTRY[9].isActiveInCurrentBuild).toBe(true);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[10].roadmapFileRef).toBe('radialRoadNetwork.ts');
    expect(SKY_ISLAND_DISTRICT_REGISTRY[10].isActiveInCurrentBuild).toBe(true);
    expect(WATER_FEATURE_FOUNTAIN_JET_COUNT).toBe(4);
    expect(WATER_FEATURE_WATERFALL_STREAM_COUNT).toBe(4);

    const richSave = {
      schemaVersion: 2,
      id: 'save_water_particles_1',
      gold: 16000,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: 100 },
      planet: { level: 4, resources: { energy: 14000 } },
      keepField: 'preserve-me-140',
    };

    // 1) Locked before Phase 131 core
    const noCore = constructWaterFeatureParticles(richSave, createDefaultSkyIslandCoreState());
    expect(noCore.ok).toBe(false);
    expect(noCore.reason).toBe('core_required');
    expect(noCore.save.gold).toBe(16000);

    const chain = buildFullPrerequisiteChain(richSave);

    // 2) Locked after each intermediate layer up to sky_bridges_required
    expect(constructWaterFeatureParticles(chain.coreRes.save, chain.coreRes.state).reason).toBe(
      'satellites_required',
    );
    expect(
      constructWaterFeatureParticles(
        chain.satRes.save,
        chain.satRes.coreState,
        chain.satRes.satelliteState,
      ).reason,
    ).toBe('daylight_required');
    expect(
      constructWaterFeatureParticles(
        chain.dayRes.save,
        chain.dayRes.coreState,
        chain.satRes.satelliteState,
        chain.dayRes.daylightState,
      ).reason,
    ).toBe('clouds_required');
    expect(
      constructWaterFeatureParticles(
        chain.cloudsRes.save,
        chain.cloudsRes.coreState,
        chain.satRes.satelliteState,
        chain.dayRes.daylightState,
        chain.cloudsRes.cloudsState,
      ).reason,
    ).toBe('orbital_camera_required');
    expect(
      constructWaterFeatureParticles(
        chain.camRes.save,
        chain.camRes.coreState,
        chain.satRes.satelliteState,
        chain.dayRes.daylightState,
        chain.cloudsRes.cloudsState,
        chain.camRes.orbitalCameraState,
      ).reason,
    ).toBe('central_canal_required');
    expect(
      constructWaterFeatureParticles(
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
      constructWaterFeatureParticles(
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
    expect(
      constructWaterFeatureParticles(
        chain.archedRes.save,
        chain.archedRes.coreState,
        chain.satRes.satelliteState,
        chain.dayRes.daylightState,
        chain.cloudsRes.cloudsState,
        chain.camRes.orbitalCameraState,
        chain.canalRes.canalState,
        chain.waterRes.waterState,
        chain.archedRes.bridgesState,
      ).reason,
    ).toBe('sky_bridges_required');

    // 3) Lv.4 lock check (no partial resource deduction)
    const lv3Res = constructWaterFeatureParticles(
      { ...chain.skyRes.save, houseUpgradeLevel: 3, planet: { level: 3, resources: { energy: 5000 } } },
      chain.skyRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      chain.archedRes.bridgesState,
      chain.skyRes.skyBridgesState,
    );
    expect(lv3Res.ok).toBe(false);
    expect(lv3Res.reason).toBe('level_locked');

    // 4) Insufficient gold / energy / mana checks with zero partial mutation
    const lowGold = constructWaterFeatureParticles(
      { ...chain.skyRes.save, gold: SKY_ISLAND_WATER_PARTICLES_COST.gold - 1 } as SkyIslandSaveLike,
      chain.skyRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      chain.archedRes.bridgesState,
      chain.skyRes.skyBridgesState,
    );
    expect(lowGold.ok).toBe(false);
    expect(lowGold.reason).toBe('insufficient_gold');
    expect(lowGold.save.shopInventory?.manaStones).toBe(chain.skyRes.save.shopInventory?.manaStones);

    const lowEnergy = constructWaterFeatureParticles(
      {
        ...chain.skyRes.save,
        planet: { level: 4, resources: { energy: SKY_ISLAND_WATER_PARTICLES_COST.energy - 1 } },
      } as SkyIslandSaveLike,
      chain.skyRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      chain.archedRes.bridgesState,
      chain.skyRes.skyBridgesState,
    );
    expect(lowEnergy.ok).toBe(false);
    expect(lowEnergy.reason).toBe('insufficient_energy');
    expect(lowEnergy.save.gold).toBe(chain.skyRes.save.gold);

    const lowMana = constructWaterFeatureParticles(
      {
        ...chain.skyRes.save,
        shopInventory: { manaStones: SKY_ISLAND_WATER_PARTICLES_COST.manaStones - 1 },
      } as SkyIslandSaveLike,
      chain.skyRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      chain.archedRes.bridgesState,
      chain.skyRes.skyBridgesState,
    );
    expect(lowMana.ok).toBe(false);
    expect(lowMana.reason).toBe('insufficient_mana_stones');
    expect(lowMana.save.gold).toBe(chain.skyRes.save.gold);

    // 5) Successful atomic build preserving schemaVersion: 2 and unrelated fields
    const preGold = chain.skyRes.save.gold as number;
    const preEnergy = chain.skyRes.save.planet?.resources?.energy as number;
    const preMana = chain.skyRes.save.shopInventory?.manaStones as number;
    const built = constructWaterFeatureParticles(
      chain.skyRes.save,
      chain.skyRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      chain.archedRes.bridgesState,
      chain.skyRes.skyBridgesState,
      undefined,
      { nowIso: '2026-12-27T02:00:00.000Z' },
    );
    expect(built.ok).toBe(true);
    expect(built.reason).toBe('constructed');
    expect(built.save.schemaVersion).toBe(2);
    expect((built.save as Record<string, unknown>).keepField).toBe('preserve-me-140');
    expect(built.save.gold).toBe(preGold - SKY_ISLAND_WATER_PARTICLES_COST.gold);
    expect(built.save.planet?.resources?.energy).toBe(
      preEnergy - SKY_ISLAND_WATER_PARTICLES_COST.energy,
    );
    expect(built.save.shopInventory?.manaStones).toBe(
      preMana - SKY_ISLAND_WATER_PARTICLES_COST.manaStones,
    );
    expect(built.coreState.builtDistrictIds).toContain(SKY_ISLAND_WATER_PARTICLES_DISTRICT_ID);
    expect(built.waterParticlesState.isConstructed).toBe(true);
    expect(built.waterParticlesState.nozzleClarityPercent).toBe(100);

    // 6) Duplicate build rejected with zero extra deduction
    const dup = constructWaterFeatureParticles(
      built.save,
      built.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      chain.archedRes.bridgesState,
      chain.skyRes.skyBridgesState,
      built.waterParticlesState,
    );
    expect(dup.ok).toBe(false);
    expect(dup.reason).toBe('already_constructed');
    expect(dup.save.gold).toBe(built.save.gold);
    expect(dup.deducted.gold).toBe(0);
  });

  it('hydrates legacy Phases 131–139 saves cleanly as unbuilt without throwing', () => {
    const storage = createMemoryStorage();
    const legacySave = {
      schemaVersion: 2,
      id: 'legacy_phase_139',
      gold: 10000,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: 50 },
      planet: { level: 4, resources: { energy: 8000 } },
    };
    const chain = buildFullPrerequisiteChain(legacySave);
    const loaded = loadWaterFeatureParticlesState(legacySave.id, storage);
    expect(loaded.isConstructed).toBe(false);
    expect(loaded.nozzleClarityPercent).toBe(100);

    const snap = computeWaterFeatureParticlesSnapshot(
      chain.skyRes.save,
      chain.skyRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      chain.archedRes.bridgesState,
      chain.skyRes.skyBridgesState,
      loaded,
    );
    expect(snap.isConstructed).toBe(false);
    expect(snap.isPrerequisitesComplete).toBe(true);
    expect(snap.isSkyBridgesReady).toBe(true);
    expect(snap.canConstructNow).toBe(true);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.energyBonusRatio).toBe(0);
  });

  it('isolates state per saveId and integrates with unifiedSubsystemBackupEngine (backup, remap, list, clear)', () => {
    expect(UNIFIED_GAMEPLAY_SUBSYSTEM_PREFIXES).toContain(
      SKY_ISLAND_WATER_PARTICLES_STORAGE_PREFIX,
    );

    const storage = createMemoryStorage();
    const saveA = 'slot_alpha_140';
    const saveB = 'slot_beta_140';
    const builtState = {
      ...createDefaultWaterFeatureParticlesState(),
      isConstructed: true,
      particlesMode: 'cascade_aether_falls' as const,
      nozzleClarityPercent: 72,
      constructedAtIso: '2026-12-27T05:30:00.000Z',
    };
    saveWaterFeatureParticlesState(builtState, saveA, storage, { emitEvent: false });

    const keyA = getWaterFeatureParticlesStorageKey(saveA);
    expect(keyA).toBe(`${SKY_ISLAND_WATER_PARTICLES_STORAGE_PREFIX}${saveA}`);
    expect(loadWaterFeatureParticlesState(saveA, storage).isConstructed).toBe(true);
    expect(loadWaterFeatureParticlesState(saveA, storage).nozzleClarityPercent).toBe(72);
    expect(loadWaterFeatureParticlesState(saveB, storage).isConstructed).toBe(false);

    expect(isSubsystemKeyForSave(keyA, saveA)).toBe(true);
    expect(isSubsystemKeyForSave(keyA, saveB)).toBe(false);

    const collected = collectSubsystemLocalStateForSave(saveA, storage);
    expect(collected[keyA]).toBeDefined();

    const restored = restoreSubsystemLocalStateForSave(saveB, collected, {
      storageOverride: storage,
    });
    expect(restored.remappedFromSaveId).toBe(saveA);
    expect(restored.restoredKeys).toContain(getWaterFeatureParticlesStorageKey(saveB));
    expect(loadWaterFeatureParticlesState(saveB, storage).particlesMode).toBe(
      'cascade_aether_falls',
    );
    expect(loadWaterFeatureParticlesState(saveB, storage).nozzleClarityPercent).toBe(72);

    expect(listAllSubsystemKeysForSave(saveA, storage)).toContain(keyA);

    clearWaterFeatureParticlesState(saveA, storage);
    expect(loadWaterFeatureParticlesState(saveA, storage).isConstructed).toBe(false);
    expect(loadWaterFeatureParticlesState(saveB, storage).isConstructed).toBe(true);
  });

  it('balances 3 tactical modes, scales double..decuple synergies, and enforces IEEE-754-safe 0.6 floor', () => {
    const save = {
      schemaVersion: 2,
      id: 'save_synergy_140',
      gold: 18000,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: 100 },
      planet: { level: 4, resources: { energy: 15000 } },
    };
    const chain = buildFullPrerequisiteChain(save);
    const built = constructWaterFeatureParticles(
      chain.skyRes.save,
      chain.skyRes.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      chain.archedRes.bridgesState,
      chain.skyRes.skyBridgesState,
    );

    // No single dominant strategy across the 3 modes
    const fountainPreset = WATER_FEATURE_PARTICLES_MODE_PRESETS.central_plaza_fountains;
    const cascadePreset = WATER_FEATURE_PARTICLES_MODE_PRESETS.cascade_aether_falls;
    const mistPreset = WATER_FEATURE_PARTICLES_MODE_PRESETS.mist_garden_veil;
    expect(fountainPreset.tradeBonusRatio).toBeGreaterThan(cascadePreset.tradeBonusRatio);
    expect(fountainPreset.tradeBonusRatio).toBeGreaterThan(mistPreset.tradeBonusRatio);
    expect(cascadePreset.energyBonusRatio).toBeGreaterThan(fountainPreset.energyBonusRatio);
    expect(cascadePreset.wisdomBonusRatio).toBeGreaterThan(mistPreset.wisdomBonusRatio);
    expect(mistPreset.resilienceBonusRatio).toBeGreaterThan(fountainPreset.resilienceBonusRatio);
    expect(mistPreset.nozzleDeltaPerTick).toBeGreaterThan(0);
    expect(cascadePreset.nozzleDeltaPerTick).toBeLessThan(fountainPreset.nozzleDeltaPerTick);

    // Start with all 9 previous layers intentionally mismatched for 0 matches (`none`)
    const mismatchCore = setSkyIslandAltitudeMode(built.coreState, 'high_aether_harvest');
    const mismatchSat = setSatelliteIsletsMode(chain.satRes.satelliteState, 'solar_relay_array');
    const mismatchDay = setCityDaylightMode(chain.dayRes.daylightState, 'radiant_zenith');
    const mismatchClouds = setStylizedSkyCloudsMode(
      chain.cloudsRes.cloudsState,
      'prism_mist_canopy',
    );
    const mismatchCam = setCityOrbitalCameraMode(
      chain.camRes.orbitalCameraState,
      'survey_zenith_focus',
    );
    const mismatchCanal = setCentralCanalMode(chain.canalRes.canalState, 'deep_basin_turbine');
    const mismatchWater = setStylizedWaterMode(chain.waterRes.waterState, 'deep_cobalt_tide');
    const mismatchArched = setArchedBridgesMode(
      chain.archedRes.bridgesState,
      'scholar_arch_passage',
    );
    const mismatchSky = setSkyBridgeConnectorsMode(
      chain.skyRes.skyBridgesState,
      'aether_conduit_span',
    );

    const baseModeState = setWaterFeatureParticlesMode(
      built.waterParticlesState,
      'central_plaza_fountains',
    );

    const expectedMultipliers: ReadonlyArray<readonly [number, string, number]> = [
      [0, 'none', 1],
      [1, 'double', SKY_ISLAND_WATER_PARTICLES_DOUBLE_SYNERGY_MULTIPLIER],
      [2, 'triple', SKY_ISLAND_WATER_PARTICLES_TRIPLE_SYNERGY_MULTIPLIER],
      [3, 'quadruple', SKY_ISLAND_WATER_PARTICLES_QUADRUPLE_SYNERGY_MULTIPLIER],
      [4, 'quintuple', SKY_ISLAND_WATER_PARTICLES_QUINTUPLE_SYNERGY_MULTIPLIER],
      [5, 'sextuple', SKY_ISLAND_WATER_PARTICLES_SEXTUPLE_SYNERGY_MULTIPLIER],
      [6, 'septuple', SKY_ISLAND_WATER_PARTICLES_SEPTUPLE_SYNERGY_MULTIPLIER],
      [7, 'octuple', SKY_ISLAND_WATER_PARTICLES_OCTUPLE_SYNERGY_MULTIPLIER],
      [8, 'nonuple', SKY_ISLAND_WATER_PARTICLES_NONUPLE_SYNERGY_MULTIPLIER],
      [9, 'decuple', SKY_ISLAND_WATER_PARTICLES_DECUPLE_SYNERGY_MULTIPLIER],
    ];

    for (const [count, tier, mult] of expectedMultipliers) {
      const snap = computeWaterFeatureParticlesSnapshot(
        built.save,
        count >= 1
          ? setSkyIslandAltitudeMode(mismatchCore, fountainPreset.synergyAltitudeMode)
          : mismatchCore,
        count >= 2
          ? setSatelliteIsletsMode(mismatchSat, fountainPreset.synergySatelliteMode)
          : mismatchSat,
        count >= 3
          ? setCityDaylightMode(mismatchDay, fountainPreset.synergyDaylightMode)
          : mismatchDay,
        count >= 4
          ? setStylizedSkyCloudsMode(mismatchClouds, fountainPreset.synergyCloudsMode)
          : mismatchClouds,
        count >= 5
          ? setCityOrbitalCameraMode(mismatchCam, fountainPreset.synergyCameraMode)
          : mismatchCam,
        count >= 6
          ? setCentralCanalMode(mismatchCanal, fountainPreset.synergyCanalMode)
          : mismatchCanal,
        count >= 7
          ? setStylizedWaterMode(mismatchWater, fountainPreset.synergyWaterMode)
          : mismatchWater,
        count >= 8
          ? setArchedBridgesMode(mismatchArched, fountainPreset.synergyArchedBridgesMode)
          : mismatchArched,
        count >= 9
          ? setSkyBridgeConnectorsMode(mismatchSky, fountainPreset.synergySkyBridgesMode)
          : mismatchSky,
        baseModeState,
      );
      expect(snap.synergyMatchCount).toBe(count);
      expect(snap.synergyTier).toBe(tier);
      expect(snap.synergyMultiplier).toBe(mult);
    }

    // Tick wear, mist recovery (+4/tick), and immutable service to 100%
    const cascadeState = setWaterFeatureParticlesMode(
      built.waterParticlesState,
      'cascade_aether_falls',
    );
    const afterWear = advanceWaterFeatureParticlesTick(
      cascadeState,
      built.coreState,
      chain.satRes.satelliteState,
      chain.dayRes.daylightState,
      chain.cloudsRes.cloudsState,
      chain.camRes.orbitalCameraState,
      chain.canalRes.canalState,
      chain.waterRes.waterState,
      chain.archedRes.bridgesState,
      chain.skyRes.skyBridgesState,
    );
    expect(afterWear.nozzleClarityPercent).toBe(95);
    expect(afterWear.ticksElapsed).toBe(1);

    const mistState = setWaterFeatureParticlesMode(afterWear, 'mist_garden_veil');
    const afterRecovery = advanceWaterFeatureParticlesTick(mistState);
    expect(afterRecovery.nozzleClarityPercent).toBe(99);

    const serviced = serviceWaterFeatureNozzles(afterWear, {
      nowIso: '2026-12-27T05:45:00.000Z',
    });
    expect(serviced).not.toBe(afterWear);
    expect(afterWear.nozzleClarityPercent).toBe(95);
    expect(serviced.nozzleClarityPercent).toBe(100);
    expect(serviced.totalServices).toBe(1);

    // IEEE-754 drift-safe anti soft-lock floor === 0.6 when ALL 10 layers are at 0%
    const flooredSnap = computeWaterFeatureParticlesSnapshot(
      built.save,
      { ...built.coreState, aetherStabilityPercent: 0 },
      { ...chain.satRes.satelliteState, tetherIntegrityPercent: 0 },
      { ...chain.dayRes.daylightState, mirrorClarityPercent: 0 },
      { ...chain.cloudsRes.cloudsState, cloudHarmonyPercent: 0 },
      { ...chain.camRes.orbitalCameraState, lensCalibrationPercent: 0 },
      { ...chain.canalRes.canalState, stoneSealPercent: 0 },
      { ...chain.waterRes.waterState, surfaceClarityPercent: 0 },
      { ...chain.archedRes.bridgesState, masonryIntegrityPercent: 0 },
      { ...chain.skyRes.skyBridgesState, cableTensionPercent: 0 },
      { ...built.waterParticlesState, nozzleClarityPercent: 0 },
    );
    expect(flooredSnap.efficiencyFactor).toBe(SKY_ISLAND_WATER_PARTICLES_MIN_EFFICIENCY_FLOOR);
    expect(flooredSnap.efficiencyFactor).toBe(0.6);
    expect(flooredSnap.isCriticalNozzle).toBe(true);
    expect(flooredSnap.needsService).toBe(true);

    expect(WATER_FEATURE_PARTICLES_MODE_ORDER).toHaveLength(3);
  });

  it('guards NaN/Infinity/negative inputs, maintains Zero-Allocation particle pool & reducedMotion freeze, and enforces 3D render guards', () => {
    const corrupted = sanitizeWaterFeatureParticlesState({
      isConstructed: true,
      particlesMode: 'invalid_mode',
      nozzleClarityPercent: Number.NaN,
      totalServices: -3,
      ticksElapsed: Number.POSITIVE_INFINITY,
    });
    expect(corrupted.particlesMode).toBe('central_plaza_fountains');
    expect(corrupted.nozzleClarityPercent).toBe(100);
    expect(corrupted.totalServices).toBe(0);
    expect(corrupted.ticksElapsed).toBe(0);

    // Zero-Allocation snapshot buffer identity check
    const snapBuf = createWaterFeatureParticlesSnapshotBuffer();
    const out1 = computeWaterFeatureParticlesSnapshotInto(
      snapBuf,
      {
        houseUpgradeLevel: Number.NaN,
        gold: -50,
        planet: { resources: { energy: Number.POSITIVE_INFINITY } },
      },
      { ...createDefaultSkyIslandCoreState(), isConstructed: true },
      { ...createDefaultSatelliteIsletsState(), isConstructed: true },
      { ...createDefaultCityDaylightState(), isConstructed: true },
      { ...createDefaultStylizedSkyCloudsState(), isConstructed: true },
      { ...createDefaultCityOrbitalCameraState(), isConstructed: true },
      { ...createDefaultCentralCanalState(), isConstructed: true },
      { ...createDefaultStylizedWaterState(), isConstructed: true },
      { ...createDefaultArchedBridgesState(), isConstructed: true },
      { ...createDefaultSkyBridgeConnectorsState(), isConstructed: true },
      {
        ...createDefaultWaterFeatureParticlesState(),
        isConstructed: true,
        particlesMode: 'cascade_aether_falls',
      },
    );
    expect(out1).toBe(snapBuf);
    expect(Number.isFinite(out1.energyBonusRatio)).toBe(true);
    expect(Number.isFinite(out1.efficiencyFactor)).toBe(true);

    // Bonus helpers reject NaN / negative safely
    expect(applyWaterFeatureParticlesEnergyBonus(Number.NaN, {})).toBe(0);
    expect(applyWaterFeatureParticlesTradeBonus(-100, {})).toBe(0);
    expect(applyWaterFeatureParticlesWisdomBonus(Number.POSITIVE_INFINITY, {})).toBe(0);

    // Adaptive particle count per thermal/graphics quality
    expect(getWaterFeatureParticleCountForQuality('high', 'ultra_cool')).toBe(48);
    expect(getWaterFeatureParticleCountForQuality('low', 'balanced')).toBe(64);
    expect(getWaterFeatureParticleCountForQuality('medium', 'balanced')).toBe(128);
    expect(getWaterFeatureParticleCountForQuality('high', 'high_quality')).toBe(192);

    // Zero-Allocation visual params buffer + reducedMotion freeze
    const visBuf = createWaterFeatureVisualParamsBuffer();
    const v1 = computeWaterFeatureVisualParamsInto(
      visBuf,
      'central_plaza_fountains',
      85,
      0.4,
      1.2,
      true,
    );
    const v2 = computeWaterFeatureVisualParamsInto(
      visBuf,
      'central_plaza_fountains',
      85,
      0.4,
      8.7,
      true,
    );
    expect(v1).toBe(visBuf);
    expect(v2).toBe(visBuf);
    expect(v1.opacity).toBe(v2.opacity);

    // Zero-Allocation fixed-memory particle pool + reducedMotion freeze + finite outputs
    const count = 64;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const written1 = fillWaterFeatureParticlesInto(
      positions,
      colors,
      count,
      'cascade_aether_falls',
      90,
      2.5,
      true,
    );
    expect(written1).toBe(count);
    const snapshotPos = new Float32Array(positions);
    const written2 = fillWaterFeatureParticlesInto(
      positions,
      colors,
      count,
      'cascade_aether_falls',
      90,
      9.9,
      true,
    );
    expect(written2).toBe(count);
    expect(positions).toEqual(snapshotPos);

    // Animated step moves particles while keeping all values finite
    fillWaterFeatureParticlesInto(
      positions,
      colors,
      count,
      'cascade_aether_falls',
      Number.NaN,
      Number.POSITIVE_INFINITY,
      false,
    );
    for (let i = 0; i < positions.length; i += 1) {
      expect(Number.isFinite(positions[i])).toBe(true);
      expect(Number.isFinite(colors[i])).toBe(true);
    }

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
      isWaterParticlesConstructed: true,
      mainHouseLevel: 4,
      isHellModeActive: false,
      isUnderwater: false,
    };
    expect(shouldRenderWaterFeatureParticles3D(fullGuard)).toBe(true);
    expect(
      shouldRenderWaterFeatureParticles3D({ ...fullGuard, isWaterParticlesConstructed: false }),
    ).toBe(false);
    expect(
      shouldRenderWaterFeatureParticles3D({ ...fullGuard, isSkyBridgesConstructed: false }),
    ).toBe(false);
    expect(shouldRenderWaterFeatureParticles3D({ ...fullGuard, mainHouseLevel: 1 })).toBe(false);
    expect(shouldRenderWaterFeatureParticles3D({ ...fullGuard, isHellModeActive: true })).toBe(
      false,
    );
    expect(shouldRenderWaterFeatureParticles3D({ ...fullGuard, isUnderwater: true })).toBe(false);
  });

  it('auto-exposes Phase 140 water feature particles entry in AI Oracle encyclopedia without dynamicModuleCount drift', () => {
    const catalog = buildAutoGuideCatalog();
    expect(catalog.dynamicModuleCount).toBe(0);
    const matches = searchOracleGuideCatalog(catalog, 'فواره‌ها و آبشارهای تزئینی');
    expect(matches.some((e) => e.id === 'pillar_sky_island_water_particles')).toBe(true);
    expect(matches.find((e) => e.id === 'pillar_sky_island_water_particles')?.actionTarget).toBe(
      'open_sky_island',
    );
  });
});
