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
  SATELLITE_ISLET_ANCHORS,
  SKY_ISLAND_SATELLITE_COST,
  SKY_ISLAND_SATELLITE_DISTRICT_ID,
  SKY_ISLAND_SATELLITE_MIN_EFFICIENCY_FLOOR,
  SKY_ISLAND_SATELLITE_STORAGE_PREFIX,
  SKY_ISLAND_SATELLITE_SYNERGY_MULTIPLIER,
  advanceSatelliteIsletsTick,
  applySatelliteIsletsEnergyBonus,
  applySatelliteIsletsTradeBonus,
  applySatelliteIsletsWisdomBonus,
  clearSatelliteIsletsState,
  computeSatelliteIsletTransformInto,
  computeSatelliteIsletsSnapshot,
  computeSatelliteIsletsSnapshotInto,
  constructSatelliteIslets,
  createDefaultSatelliteIsletsState,
  createSatelliteIsletTransformBuffer,
  createSatelliteIsletsSnapshotBuffer,
  getSatelliteIsletCountForQuality,
  getSatelliteIsletsStorageKey,
  loadSatelliteIsletsState,
  sanitizeSatelliteIsletsState,
  saveSatelliteIsletsState,
  setSatelliteIsletsMode,
  shouldRenderSatelliteIslets3D,
  stabilizeSatelliteTethers,
} from '../satelliteIsletsInstancer';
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

describe('satelliteIsletsInstancer (Roadmap 4 Phase 2/50 — Global Phase 132/200)', () => {
  it('aligns registry constants and enforces core prerequisite, Lv.4 lock, and atomic build', () => {
    expect(SKY_ISLAND_ROADMAP_CURRENT_PHASE).toBeGreaterThanOrEqual(2);
    expect(SKY_ISLAND_GLOBAL_PHASE_NUMBER).toBeGreaterThanOrEqual(132);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[1].id).toBe(SKY_ISLAND_SATELLITE_DISTRICT_ID);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[1].roadmapFileRef).toBe('satelliteIsletsInstancer.ts');
    expect(SKY_ISLAND_DISTRICT_REGISTRY[1].isActiveInCurrentBuild).toBe(true);

    const richSave = {
      schemaVersion: 2,
      id: 'save_sat_1',
      gold: 1500,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: 12 },
      planet: { level: 4, resources: { energy: 1200 } },
      keepField: 'preserve-me',
    };

    // 1) Locked before Phase 131 core is built
    const unbuiltCore = createDefaultSkyIslandCoreState();
    const coreLocked = constructSatelliteIslets(richSave, unbuiltCore);
    expect(coreLocked.ok).toBe(false);
    expect(coreLocked.reason).toBe('core_required');
    expect(coreLocked.save.gold).toBe(1500);
    expect(coreLocked.save.planet?.resources?.energy).toBe(1200);
    expect(coreLocked.save.shopInventory?.manaStones).toBe(12);

    // Build Phase 131 core first
    const coreRes = constructSkyIslandCore(richSave, null, { nowIso: '2026-12-26T10:00:00.000Z' });
    expect(coreRes.ok).toBe(true);

    // 2) Level lock guard
    const lvLocked = constructSatelliteIslets(
      { ...coreRes.save, houseUpgradeLevel: 3, planet: { level: 3, resources: { energy: 900 } } },
      coreRes.state,
    );
    expect(lvLocked.ok).toBe(false);
    expect(lvLocked.reason).toBe('level_locked');

    // 3) Insufficient resources -> zero partial deduction
    const lowGold = constructSatelliteIslets(
      { ...coreRes.save, gold: SKY_ISLAND_SATELLITE_COST.gold - 1 },
      coreRes.state,
    );
    expect(lowGold.ok).toBe(false);
    expect(lowGold.reason).toBe('insufficient_gold');
    expect(lowGold.save.planet?.resources?.energy).toBe(coreRes.save.planet?.resources?.energy);

    const lowEnergy = constructSatelliteIslets(
      {
        ...coreRes.save,
        planet: { level: 4, resources: { energy: SKY_ISLAND_SATELLITE_COST.energy - 1 } },
      },
      coreRes.state,
    );
    expect(lowEnergy.ok).toBe(false);
    expect(lowEnergy.reason).toBe('insufficient_energy');
    expect(lowEnergy.save.gold).toBe(coreRes.save.gold);

    const lowMana = constructSatelliteIslets(
      {
        ...coreRes.save,
        shopInventory: { manaStones: SKY_ISLAND_SATELLITE_COST.manaStones - 1 },
      },
      coreRes.state,
    );
    expect(lowMana.ok).toBe(false);
    expect(lowMana.reason).toBe('insufficient_mana_stones');
    expect(lowMana.save.gold).toBe(coreRes.save.gold);

    // 4) Valid atomic construction preserves schemaVersion: 2 and unrelated fields
    const okRes = constructSatelliteIslets(coreRes.save, coreRes.state, null, {
      nowIso: '2026-12-26T10:05:00.000Z',
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.reason).toBe('constructed');
    expect(okRes.save.schemaVersion).toBe(2);
    expect(okRes.save.keepField).toBe('preserve-me');
    expect(okRes.save.gold).toBe(coreRes.save.gold - SKY_ISLAND_SATELLITE_COST.gold);
    expect(okRes.save.planet?.resources?.energy).toBe(
      coreRes.save.planet!.resources!.energy - SKY_ISLAND_SATELLITE_COST.energy,
    );
    expect(okRes.save.shopInventory?.manaStones).toBe(
      coreRes.save.shopInventory!.manaStones - SKY_ISLAND_SATELLITE_COST.manaStones,
    );
    expect(okRes.satelliteState.isConstructed).toBe(true);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_CORE_DISTRICT_ID);
    expect(okRes.coreState.builtDistrictIds).toContain(SKY_ISLAND_SATELLITE_DISTRICT_ID);

    // 5) Duplicate construction rejected cleanly with zero extra deduction
    const dupRes = constructSatelliteIslets(okRes.save, okRes.coreState, okRes.satelliteState);
    expect(dupRes.ok).toBe(false);
    expect(dupRes.reason).toBe('already_constructed');
    expect(dupRes.save.gold).toBe(okRes.save.gold);
  });

  it('hydrates legacy Phase 131 saves cleanly without errors', () => {
    const legacyCore = {
      ...createDefaultSkyIslandCoreState(),
      isConstructed: true,
      builtDistrictIds: [SKY_ISLAND_CORE_DISTRICT_ID],
      aetherStabilityPercent: 85,
    };
    const storage = createMemoryStorage();
    // No satellite key stored at all (pure Phase 131 save)
    const loadedSat = loadSatelliteIsletsState('legacy_save', storage);
    expect(loadedSat.isConstructed).toBe(false);
    expect(loadedSat.tetherIntegrityPercent).toBe(100);

    const snap = computeSatelliteIsletsSnapshot(
      { schemaVersion: 2, houseUpgradeLevel: 4, gold: 500, shopInventory: { manaStones: 5 }, planet: { level: 4, resources: { energy: 400 } } },
      legacyCore,
      loadedSat,
    );
    expect(snap.isCoreReady).toBe(true);
    expect(snap.isConstructed).toBe(false);
    expect(snap.canConstructNow).toBe(true);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.energyBonusRatio).toBe(0);
  });

  it('isolates saveId and integrates with unifiedSubsystemBackupEngine (backup, remap, clear)', () => {
    const storage = createMemoryStorage();
    const saveA = 'sky_world_a';
    const saveB = 'sky_world_b';

    const stateA = setSatelliteIsletsMode(
      {
        ...createDefaultSatelliteIsletsState(),
        isConstructed: true,
        tetherIntegrityPercent: 72,
      },
      'anchor_quarry_drift',
    );
    saveSatelliteIsletsState(stateA, saveA, storage, { emitEvent: false });

    const keyA = getSatelliteIsletsStorageKey(saveA);
    expect(keyA).toBe(`${SKY_ISLAND_SATELLITE_STORAGE_PREFIX}${saveA}`);
    expect(loadSatelliteIsletsState(saveA, storage).clusterMode).toBe('anchor_quarry_drift');
    expect(loadSatelliteIsletsState(saveB, storage).isConstructed).toBe(false);

    expect(isSubsystemKeyForSave(keyA, saveA)).toBe(true);
    expect(isSubsystemKeyForSave(keyA, saveB)).toBe(false);

    const collected = collectSubsystemLocalStateForSave(saveA, storage);
    expect(collected[keyA]).toBeDefined();

    const restored = restoreSubsystemLocalStateForSave(saveB, collected, {
      sourceSaveId: saveA,
      storageOverride: storage,
    });
    expect(restored.restoredKeys).toContain(getSatelliteIsletsStorageKey(saveB));
    expect(loadSatelliteIsletsState(saveB, storage).clusterMode).toBe('anchor_quarry_drift');
    expect(loadSatelliteIsletsState(saveB, storage).tetherIntegrityPercent).toBe(72);

    const allKeysA = listAllSubsystemKeysForSave(saveA, storage);
    expect(allKeysA).toContain(keyA);

    clearSatelliteIsletsState(saveA, storage);
    expect(loadSatelliteIsletsState(saveA, storage).isConstructed).toBe(false);
    expect(loadSatelliteIsletsState(saveB, storage).isConstructed).toBe(true);
  });

  it('balances 3 tactical modes, activates x1.3 synergy with Phase 131, and guarantees >= 0.6 floor', () => {
    const save = { houseUpgradeLevel: 4, planet: { level: 4, resources: { energy: 500 } } };
    const coreLane = {
      ...createDefaultSkyIslandCoreState(),
      isConstructed: true,
      builtDistrictIds: [SKY_ISLAND_CORE_DISTRICT_ID, SKY_ISLAND_SATELLITE_DISTRICT_ID],
      altitudeMode: 'cloud_trade_lane' as const,
      aetherStabilityPercent: 100,
    };
    const satSolar = {
      ...createDefaultSatelliteIsletsState(),
      isConstructed: true,
      clusterMode: 'solar_relay_array' as const,
      tetherIntegrityPercent: 100,
    };

    // Non-matching pair -> synergy inactive
    const noSynSnap = computeSatelliteIsletsSnapshot(save, coreLane, satSolar);
    expect(noSynSnap.synergyActive).toBe(false);
    expect(noSynSnap.synergyMultiplier).toBe(1);
    expect(noSynSnap.energyBonusPercent).toBe(20);
    expect(noSynSnap.wisdomBonusPercent).toBe(6);

    // Matching pair: solar_relay_array + high_aether_harvest -> x1.3 synergy!
    const coreHarvest = setSkyIslandAltitudeMode(coreLane, 'high_aether_harvest');
    const synSnap = computeSatelliteIsletsSnapshot(save, coreHarvest, satSolar);
    expect(synSnap.synergyActive).toBe(true);
    expect(synSnap.synergyMultiplier).toBe(SKY_ISLAND_SATELLITE_SYNERGY_MULTIPLIER);
    expect(synSnap.energyBonusPercent).toBe(26);
    expect(synSnap.wisdomBonusPercent).toBe(8);

    // Matching pair: anchor_quarry_drift + cloud_trade_lane -> trade synergy!
    const satQuarry = setSatelliteIsletsMode(satSolar, 'anchor_quarry_drift');
    const quarrySnap = computeSatelliteIsletsSnapshot(save, coreLane, satQuarry);
    expect(quarrySnap.synergyActive).toBe(true);
    expect(quarrySnap.tradeBonusPercent).toBe(29);
    expect(quarrySnap.tetherDeltaPerTick).toBe(-4);

    // Matching pair: statue_sanctuary_ring + low_canopy_shelter -> peace & recovery!
    const coreShelter = setSkyIslandAltitudeMode(coreLane, 'low_canopy_shelter');
    const satStatue = setSatelliteIsletsMode(
      { ...satSolar, tetherIntegrityPercent: 40 },
      'statue_sanctuary_ring',
    );
    const statueSnap = computeSatelliteIsletsSnapshot(save, coreShelter, satStatue);
    expect(statueSnap.synergyActive).toBe(true);
    expect(statueSnap.tetherDeltaPerTick).toBe(3);
    expect(statueSnap.resilienceBonusPercent).toBeGreaterThan(0);
    const tickedStatue = advanceSatelliteIsletsTick(satStatue, coreShelter);
    expect(tickedStatue.tetherIntegrityPercent).toBe(43);

    // Anti soft-lock floor: 0% core stability AND 0% tether integrity -> efficiencyFactor >= 0.6
    const depletedCore = { ...coreHarvest, aetherStabilityPercent: 0 };
    let depletedSat: import('../satelliteIsletsInstancer').SatelliteIsletsState = satSolar;
    for (let i = 0; i < 40; i += 1) {
      depletedSat = advanceSatelliteIsletsTick(depletedSat, depletedCore);
    }
    expect(depletedSat.tetherIntegrityPercent).toBe(0);
    const floorSnap = computeSatelliteIsletsSnapshot(save, depletedCore, depletedSat);
    expect(floorSnap.efficiencyFactor).toBe(SKY_ISLAND_SATELLITE_MIN_EFFICIENCY_FLOOR);
    expect(floorSnap.isCriticalTether).toBe(true);
    expect(floorSnap.energyBonusRatio).toBeGreaterThan(0);

    // Stabilize restores immutably
    const restoredSat = stabilizeSatelliteTethers(depletedSat, {
      nowIso: '2026-12-26T12:00:00.000Z',
    });
    expect(depletedSat.tetherIntegrityPercent).toBe(0);
    expect(restoredSat.tetherIntegrityPercent).toBe(100);
    expect(restoredSat.totalRestorations).toBe(1);
  });

  it('guards NaN/Infinity/negatives, enforces render guards, and keeps hot paths Zero-Allocation', () => {
    const poisoned = sanitizeSatelliteIsletsState({
      isConstructed: true,
      clusterMode: 'bogus_mode' as never,
      tetherIntegrityPercent: Number.NaN,
      totalRestorations: -9,
      ticksElapsed: Number.POSITIVE_INFINITY,
    });
    expect(poisoned.clusterMode).toBe('solar_relay_array');
    expect(poisoned.tetherIntegrityPercent).toBe(100);
    expect(poisoned.totalRestorations).toBe(0);
    expect(poisoned.ticksElapsed).toBe(0);

    const core = {
      ...createDefaultSkyIslandCoreState(),
      isConstructed: true,
      altitudeMode: 'high_aether_harvest' as const,
      builtDistrictIds: [SKY_ISLAND_CORE_DISTRICT_ID, SKY_ISLAND_SATELLITE_DISTRICT_ID],
    };
    const save = { houseUpgradeLevel: Number.NaN, planet: { level: 5 } };
    expect(applySatelliteIsletsEnergyBonus(Number.NaN, save, core, poisoned)).toBe(0);
    expect(applySatelliteIsletsEnergyBonus(-40, save, core, poisoned)).toBe(0);
    expect(applySatelliteIsletsTradeBonus(Number.POSITIVE_INFINITY, save, core, poisoned)).toBe(0);
    expect(applySatelliteIsletsWisdomBonus(100, save, core, poisoned)).toBeCloseTo(107.8, 4);

    // Zero-Allocation snapshot & transform buffers reuse exact references
    const snapBuf = createSatelliteIsletsSnapshotBuffer();
    expect(computeSatelliteIsletsSnapshotInto(snapBuf, save, core, poisoned)).toBe(snapBuf);

    const tfBuf = createSatelliteIsletTransformBuffer();
    const out1 = computeSatelliteIsletTransformInto(tfBuf, 0, 12.5, false);
    expect(out1).toBe(tfBuf);
    const snapX = out1.x;
    const outReduced = computeSatelliteIsletTransformInto(tfBuf, 0, 99.0, true);
    expect(outReduced).toBe(tfBuf);
    expect(outReduced.y).toBe(SATELLITE_ISLET_ANCHORS[0].baseElevationOffset);
    expect(outReduced.x).not.toBe(snapX);

    // Quality scaling
    expect(getSatelliteIsletCountForQuality('low', 'ultra_cool')).toBe(4);
    expect(getSatelliteIsletCountForQuality('medium', 'balanced')).toBe(5);
    expect(getSatelliteIsletCountForQuality('high', 'high_quality')).toBe(6);

    // Render guards
    expect(
      shouldRenderSatelliteIslets3D({
        isCoreConstructed: true,
        isSatellitesConstructed: false,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderSatelliteIslets3D({
        isCoreConstructed: false,
        isSatellitesConstructed: true,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderSatelliteIslets3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        mainHouseLevel: 1,
      }),
    ).toBe(false);
    expect(
      shouldRenderSatelliteIslets3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        mainHouseLevel: 5,
        isHellModeActive: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderSatelliteIslets3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        mainHouseLevel: 5,
        isUnderwater: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderSatelliteIslets3D({
        isCoreConstructed: true,
        isSatellitesConstructed: true,
        mainHouseLevel: 4,
      }),
    ).toBe(true);
  });

  it('auto-exposes Phase 132 satellite islets entry in AI Oracle encyclopedia', () => {
    const catalog = buildAutoGuideCatalog();
    expect(catalog.dynamicModuleCount).toBe(0);
    const matches = searchOracleGuideCatalog(catalog, 'جزایر اقماری');
    expect(matches.some((e) => e.id === 'pillar_sky_island_satellites')).toBe(true);
    expect(matches.find((e) => e.id === 'pillar_sky_island_satellites')?.actionTarget).toBe(
      'open_sky_island',
    );
  });
});
