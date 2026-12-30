import { describe, expect, it } from 'vitest';
import {
  SKY_ISLAND_CORE_COST,
  SKY_ISLAND_CORE_DISTRICT_ID,
  SKY_ISLAND_DISTRICT_REGISTRY,
  SKY_ISLAND_MIN_EFFICIENCY_FLOOR,
  SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
  SKY_ISLAND_STORAGE_PREFIX,
  advanceSkyIslandTick,
  applySkyIslandEnergyBonus,
  applySkyIslandTradeBonus,
  applySkyIslandWisdomBonus,
  clearSkyIslandCoreState,
  computeSkyIslandSnapshot,
  computeSkyIslandSnapshotInto,
  constructSkyIslandCore,
  createDefaultSkyIslandCoreState,
  createSkyIslandSnapshotBuffer,
  getSkyIslandStorageKey,
  loadSkyIslandCoreState,
  sanitizeSkyIslandCoreState,
  saveSkyIslandCoreState,
  setSkyIslandAltitudeMode,
  shouldRenderSkyIsland3D,
  shouldShowSkyIslandMenuEntry,
  stabilizeSkyIslandAether,
} from '../skyIslandCoreEngine';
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

describe('skyIslandCoreEngine (Roadmap 4 Phase 1/50 — Global Phase 131/200)', () => {
  it('enforces pre-construction state and Lv.1 serenity / Hell / Underwater guards', () => {
    const def = createDefaultSkyIslandCoreState();
    expect(def.isConstructed).toBe(false);
    expect(def.aetherStabilityPercent).toBe(100);
    expect(def.altitudeMode).toBe('cloud_trade_lane');
    expect(SKY_ISLAND_DISTRICT_REGISTRY[0].id).toBe(SKY_ISLAND_CORE_DISTRICT_ID);
    expect(SKY_ISLAND_DISTRICT_REGISTRY[0].roadmapFileRef).toBe('floatingIslandBaseMesh.ts');

    const snap = computeSkyIslandSnapshot({ houseUpgradeLevel: 1 }, def);
    expect(snap.isConstructed).toBe(false);
    expect(snap.isUnlockedByLevel).toBe(false);
    expect(snap.efficiencyFactor).toBe(0);
    expect(snap.energyBonusRatio).toBe(0);
    expect(snap.tradeBonusRatio).toBe(0);
    expect(snap.wisdomBonusRatio).toBe(0);

    expect(shouldShowSkyIslandMenuEntry({ mainHouseLevel: 1, isConstructed: false })).toBe(false);
    expect(shouldShowSkyIslandMenuEntry({ mainHouseLevel: 3, isConstructed: false })).toBe(false);
    expect(shouldShowSkyIslandMenuEntry({ mainHouseLevel: 4, isConstructed: false })).toBe(true);

    expect(
      shouldRenderSkyIsland3D({
        isConstructed: false,
        mainHouseLevel: 5,
      }),
    ).toBe(false);
    expect(
      shouldRenderSkyIsland3D({
        isConstructed: true,
        mainHouseLevel: 1,
      }),
    ).toBe(false);
    expect(
      shouldRenderSkyIsland3D({
        isConstructed: true,
        mainHouseLevel: 5,
        isHellModeActive: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderSkyIsland3D({
        isConstructed: true,
        mainHouseLevel: 5,
        isUnderwater: true,
      }),
    ).toBe(false);
    expect(
      shouldRenderSkyIsland3D({
        isConstructed: true,
        mainHouseLevel: 4,
      }),
    ).toBe(true);
  });

  it('constructs atomically, guards level lock, prevents duplicate build, and preserves schemaVersion 2', () => {
    const baseSave = {
      schemaVersion: 2,
      id: 'save_sky_1',
      gold: 1000,
      houseUpgradeLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL - 1,
      shopInventory: { manaStones: 10 },
      planet: { level: 3, resources: { energy: 800 } },
      customUnrelatedField: 'keep-me',
    };

    // 1) Level locked
    const lockedRes = constructSkyIslandCore(baseSave);
    expect(lockedRes.ok).toBe(false);
    expect(lockedRes.reason).toBe('level_locked');
    expect(lockedRes.save.gold).toBe(1000);
    expect(lockedRes.save.planet?.resources?.energy).toBe(800);
    expect(lockedRes.save.shopInventory?.manaStones).toBe(10);

    // 2) Insufficient gold -> zero partial deduction
    const lowGoldRes = constructSkyIslandCore({
      ...baseSave,
      houseUpgradeLevel: 4,
      gold: SKY_ISLAND_CORE_COST.gold - 1,
    });
    expect(lowGoldRes.ok).toBe(false);
    expect(lowGoldRes.reason).toBe('insufficient_gold');
    expect(lowGoldRes.save.planet?.resources?.energy).toBe(800);
    expect(lowGoldRes.save.shopInventory?.manaStones).toBe(10);

    // 3) Insufficient energy -> zero partial deduction
    const lowEnergyRes = constructSkyIslandCore({
      ...baseSave,
      houseUpgradeLevel: 4,
      planet: { level: 4, resources: { energy: SKY_ISLAND_CORE_COST.energy - 1 } },
    });
    expect(lowEnergyRes.ok).toBe(false);
    expect(lowEnergyRes.reason).toBe('insufficient_energy');
    expect(lowEnergyRes.save.gold).toBe(1000);

    // 4) Insufficient mana stones -> zero partial deduction
    const lowManaRes = constructSkyIslandCore({
      ...baseSave,
      houseUpgradeLevel: 4,
      shopInventory: { manaStones: SKY_ISLAND_CORE_COST.manaStones - 1 },
    });
    expect(lowManaRes.ok).toBe(false);
    expect(lowManaRes.reason).toBe('insufficient_mana_stones');
    expect(lowManaRes.save.gold).toBe(1000);

    // 5) Valid atomic construction
    const okRes = constructSkyIslandCore(
      { ...baseSave, houseUpgradeLevel: 4, planet: { level: 4, resources: { energy: 800 } } },
      null,
      { nowIso: '2026-12-26T12:00:00.000Z' },
    );
    expect(okRes.ok).toBe(true);
    expect(okRes.reason).toBe('constructed');
    expect(okRes.save.schemaVersion).toBe(2);
    expect(okRes.save.customUnrelatedField).toBe('keep-me');
    expect(okRes.save.gold).toBe(1000 - SKY_ISLAND_CORE_COST.gold);
    expect(okRes.save.planet?.resources?.energy).toBe(800 - SKY_ISLAND_CORE_COST.energy);
    expect(okRes.save.shopInventory?.manaStones).toBe(10 - SKY_ISLAND_CORE_COST.manaStones);
    expect(okRes.state.isConstructed).toBe(true);
    expect(okRes.state.builtDistrictIds).toContain(SKY_ISLAND_CORE_DISTRICT_ID);

    // 6) Duplicate build rejected with zero extra deduction
    const dupRes = constructSkyIslandCore(okRes.save, okRes.state);
    expect(dupRes.ok).toBe(false);
    expect(dupRes.reason).toBe('already_constructed');
    expect(dupRes.save.gold).toBe(okRes.save.gold);
  });

  it('isolates saveId and integrates with unifiedSubsystemBackupEngine (backup, remap, clear)', () => {
    const storage = createMemoryStorage();
    const saveA = 'world_alpha';
    const saveB = 'world_beta';

    const stateA = setSkyIslandAltitudeMode(
      {
        ...createDefaultSkyIslandCoreState(),
        isConstructed: true,
        builtDistrictIds: [SKY_ISLAND_CORE_DISTRICT_ID],
        aetherStabilityPercent: 78,
      },
      'high_aether_harvest',
    );
    saveSkyIslandCoreState(stateA, saveA, storage, { emitEvent: false });

    expect(getSkyIslandStorageKey(saveA)).toBe(`${SKY_ISLAND_STORAGE_PREFIX}${saveA}`);
    expect(loadSkyIslandCoreState(saveA, storage).altitudeMode).toBe('high_aether_harvest');
    expect(loadSkyIslandCoreState(saveB, storage).isConstructed).toBe(false);

    // Verify backup allowlist & prefix coverage
    const keyA = getSkyIslandStorageKey(saveA);
    expect(isSubsystemKeyForSave(keyA, saveA)).toBe(true);
    expect(isSubsystemKeyForSave(keyA, saveB)).toBe(false);

    const collected = collectSubsystemLocalStateForSave(saveA, storage);
    expect(collected[keyA]).toBeDefined();

    // Cross-slot restore onto saveB remaps cleanly
    const restored = restoreSubsystemLocalStateForSave(saveB, collected, {
      sourceSaveId: saveA,
      storageOverride: storage,
    });
    expect(restored.restoredKeys).toContain(getSkyIslandStorageKey(saveB));
    expect(loadSkyIslandCoreState(saveB, storage).altitudeMode).toBe('high_aether_harvest');
    expect(loadSkyIslandCoreState(saveB, storage).aetherStabilityPercent).toBe(78);

    // Cleanup list includes scoped sky island key
    const allKeysA = listAllSubsystemKeysForSave(saveA, storage);
    expect(allKeysA).toContain(keyA);

    clearSkyIslandCoreState(saveA, storage);
    expect(loadSkyIslandCoreState(saveA, storage).isConstructed).toBe(false);
    expect(loadSkyIslandCoreState(saveB, storage).isConstructed).toBe(true);
  });

  it('balances all 3 altitude trade-offs, wears/recovers stability, and guarantees >= 0.6 floor (no soft-lock)', () => {
    const save = { houseUpgradeLevel: 4, planet: { level: 4, resources: { energy: 500 } } };
    const constructed = {
      ...createDefaultSkyIslandCoreState(),
      isConstructed: true,
      builtDistrictIds: [SKY_ISLAND_CORE_DISTRICT_ID],
      aetherStabilityPercent: 100,
    };

    // cloud_trade_lane: +18% trade, +12% energy, -2%/tick
    const laneSnap = computeSkyIslandSnapshot(save, constructed);
    expect(laneSnap.tradeBonusPercent).toBe(18);
    expect(laneSnap.energyBonusPercent).toBe(12);
    expect(laneSnap.wisdomBonusPercent).toBe(0);
    expect(laneSnap.stabilityDeltaPerTick).toBe(-2);
    expect(laneSnap.stormImmune).toBe(false);

    // high_aether_harvest: +32% energy, +18% wisdom, -5%/tick
    const harvestState = setSkyIslandAltitudeMode(constructed, 'high_aether_harvest');
    const harvestSnap = computeSkyIslandSnapshot(save, harvestState);
    expect(harvestSnap.energyBonusPercent).toBe(32);
    expect(harvestSnap.wisdomBonusPercent).toBe(18);
    expect(harvestSnap.tradeBonusPercent).toBe(0);
    expect(harvestSnap.stabilityDeltaPerTick).toBe(-5);

    // low_canopy_shelter: +10% resilience at full stability, +4%/tick recovery, storm immune
    const fullShelterSnap = computeSkyIslandSnapshot(
      save,
      setSkyIslandAltitudeMode(constructed, 'low_canopy_shelter'),
    );
    expect(fullShelterSnap.resilienceBonusPercent).toBe(10);
    expect(fullShelterSnap.stormImmune).toBe(true);
    expect(fullShelterSnap.stabilityDeltaPerTick).toBe(4);

    // At 40% stability -> efficiencyFactor = 0.6 + 0.4 * 0.4 = 0.76 -> round(10 * 0.76) = 8%
    const shelterState = setSkyIslandAltitudeMode(
      { ...constructed, aetherStabilityPercent: 40 },
      'low_canopy_shelter',
    );
    const shelterSnap = computeSkyIslandSnapshot(save, shelterState);
    expect(shelterSnap.efficiencyFactor).toBeCloseTo(0.76, 5);
    expect(shelterSnap.resilienceBonusPercent).toBe(8);
    expect(shelterSnap.stormImmune).toBe(true);
    expect(shelterSnap.stabilityDeltaPerTick).toBe(4);
    const recovered = advanceSkyIslandTick(shelterState, save);
    expect(recovered.aetherStabilityPercent).toBe(44);

    // Drain stability all the way to 0% -> efficiency never falls below 0.6
    let worn = harvestState;
    for (let i = 0; i < 30; i += 1) {
      worn = advanceSkyIslandTick(worn, save);
    }
    expect(worn.aetherStabilityPercent).toBe(0);
    const wornSnap = computeSkyIslandSnapshot(save, worn);
    expect(wornSnap.efficiencyFactor).toBe(SKY_ISLAND_MIN_EFFICIENCY_FLOOR);
    expect(wornSnap.energyBonusRatio).toBeCloseTo(0.32 * 0.6, 5);
    expect(wornSnap.isCriticalStability).toBe(true);

    // Stabilize restores immutably to 100%
    const stabilized = stabilizeSkyIslandAether(worn, { nowIso: '2026-12-26T13:00:00.000Z' });
    expect(worn.aetherStabilityPercent).toBe(0);
    expect(stabilized.aetherStabilityPercent).toBe(100);
    expect(stabilized.totalStabilizations).toBe(1);
  });

  it('guards against NaN/Infinity/negatives and keeps computeSkyIslandSnapshotInto Zero-Allocation', () => {
    const poisoned = sanitizeSkyIslandCoreState({
      isConstructed: true,
      altitudeMode: 'invalid_mode' as never,
      aetherStabilityPercent: Number.NaN,
      totalStabilizations: -5,
      ticksElapsed: Number.POSITIVE_INFINITY,
    });
    expect(poisoned.altitudeMode).toBe('cloud_trade_lane');
    expect(poisoned.aetherStabilityPercent).toBe(100);
    expect(poisoned.totalStabilizations).toBe(0);
    expect(poisoned.ticksElapsed).toBe(0);

    const save = { houseUpgradeLevel: Number.NaN, gold: -100, planet: { level: 5 } };
    expect(applySkyIslandEnergyBonus(Number.NaN, save, poisoned)).toBe(0);
    expect(applySkyIslandEnergyBonus(-50, save, poisoned)).toBe(0);
    expect(applySkyIslandTradeBonus(Number.POSITIVE_INFINITY, save, poisoned)).toBe(0);
    expect(applySkyIslandWisdomBonus(100, save, { ...poisoned, altitudeMode: 'high_aether_harvest' })).toBeCloseTo(
      118,
      5,
    );

    // Zero-Allocation: computeSkyIslandSnapshotInto reuses the exact same output object reference
    const buf = createSkyIslandSnapshotBuffer();
    const out1 = computeSkyIslandSnapshotInto(buf, { houseUpgradeLevel: 4 }, poisoned);
    expect(out1).toBe(buf);
    const out2 = computeSkyIslandSnapshotInto(
      buf,
      { houseUpgradeLevel: 4 },
      { ...poisoned, altitudeMode: 'high_aether_harvest', aetherStabilityPercent: 50 },
    );
    expect(out2).toBe(buf);
    expect(out2.energyBonusRatio).toBeCloseTo(0.32 * 0.8, 5);
    expect(out2.efficiencyFactor).toBeCloseTo(0.8, 5);
  });

  it('auto-exposes Sky Island guide card inside AI Oracle encyclopedia without altering dynamicModuleCount', () => {
    const catalog = buildAutoGuideCatalog();
    expect(catalog.dynamicModuleCount).toBe(0);
    const matches = searchOracleGuideCatalog(catalog, 'لنگرگاه اتر');
    expect(matches.some((e) => e.id === 'pillar_sky_island_core')).toBe(true);
    expect(matches.find((e) => e.id === 'pillar_sky_island_core')?.actionTarget).toBe(
      'open_sky_island',
    );
  });
});
