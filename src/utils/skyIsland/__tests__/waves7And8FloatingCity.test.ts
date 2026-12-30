import { beforeEach, describe, expect, it } from 'vitest';
import {
  SKY_ISLAND_DISTRICT_REGISTRY,
  SKY_ISLAND_GLOBAL_PHASE_NUMBER,
  SKY_ISLAND_ROADMAP_CURRENT_PHASE,
} from '../skyIslandCoreEngine';
import {
  CITY_FOLIAGE_CONFIG,
  CITY_FOLIAGE_STORAGE_PREFIX,
  computeCityFoliageInstances,
  computeCityFoliageSnapshot,
  constructCityFoliage,
  createFoliageSwayBuffer,
  fillFoliageSwayInto,
  getCityFoliageCountForQuality,
  loadCityFoliageState,
} from '../cityFoliageInstancer';
import {
  HEDGES_FLOWERBEDS_STORAGE_PREFIX,
  computeFlowerbedStrips,
  constructHedgesFlowerbeds,
  loadHedgesFlowerbedsState,
} from '../hedgesAndFlowerbeds';
import {
  CITY_DECOR_PROPS_STORAGE_PREFIX,
  computeCityDecorPlacements,
  constructCityDecorProps,
  loadCityDecorPropsState,
} from '../cityDecorPropsPack';
import {
  COSMETIC_GUARD_STORAGE_PREFIX,
  applyCosmeticPurchaseSafely,
  constructCosmeticGuard,
  loadCosmeticGuardState,
  validateNonDestructiveCosmeticMerge,
  type CityCosmeticLayerState,
} from '../cosmeticStateGuard';
import {
  DECOR_SNAP_STORAGE_PREFIX,
  computeDecorSnapAnchors,
  constructDecorSnap,
  findNearestDecorSnapSlot,
  loadDecorSnapState,
} from '../decorSnapPlacement';
import {
  CITY_SEASON_PALETTE_STORAGE_PREFIX,
  blendHexIntoRgbBuffer,
  constructCitySeasonPalette,
  createSeasonRgbBuffer,
  getCitySeasonPalette,
  loadCitySeasonPaletteState,
  resolveSeasonForMode,
} from '../citySeasonPaletteEngine';
import {
  CITY_DUSK_GLOW_STORAGE_PREFIX,
  computeDuskGlowProfile,
  constructCityDuskGlow,
  loadCityDuskGlowState,
} from '../cityDuskGlowSystem';
import {
  CITY_AMBIENT_LIFE_STORAGE_PREFIX,
  constructCityAmbientLife,
  createAmbientBirdBuffer,
  fillAmbientBirdOrbitInto,
  getAmbientBirdCountForQuality,
  loadCityAmbientLifeState,
} from '../cityAmbientLifeEngine';
import {
  BUILDING_UPGRADE_VFX_STORAGE_PREFIX,
  constructBuildingUpgradeVfx,
  createUpgradeVfxBuffer,
  fillUpgradeVfxInto,
  getUpgradeSparkCountForQuality,
  loadBuildingUpgradeVfxState,
} from '../buildingUpgradeVfx';
import {
  CITY_BEAUTY_SYNC_STORAGE_PREFIX,
  computeBeautyVisualSyncProfile,
  computeCityBeautySyncSnapshot,
  constructCityBeautySync,
  loadCityBeautySyncState,
} from '../cityBeautyVisualSync';
import {
  collectSubsystemLocalStateForSave,
  listAllSubsystemKeysForSave,
  restoreSubsystemLocalStateForSave,
} from '../../unifiedSubsystemBackupEngine';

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

let memoryStorage: Storage;

beforeEach(() => {
  memoryStorage = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: memoryStorage,
      dispatchEvent: () => true,
    },
    configurable: true,
    writable: true,
  });
});

const RICH_LV5_SAVE = {
  houseUpgradeLevel: 5,
  gold: 50_000,
  manaStones: 200,
  planet: {
    level: 5,
    resources: { energy: 50_000 },
  },
};

const LV4_SAVE = {
  houseUpgradeLevel: 4,
  gold: 50_000,
  manaStones: 200,
  planet: {
    level: 4,
    resources: { energy: 50_000 },
  },
};

describe('Roadmap 4 — Waves 7 & 8 (Phases 31–40 / Global 161–170)', () => {
  it('activates Wave 7 & Wave 8 in registry and advances phase pointers to 40/170', () => {
    expect(SKY_ISLAND_ROADMAP_CURRENT_PHASE).toBeGreaterThanOrEqual(40);
    expect(SKY_ISLAND_GLOBAL_PHASE_NUMBER).toBeGreaterThanOrEqual(170);

    const wave7 = SKY_ISLAND_DISTRICT_REGISTRY.find((d) => d.id === 'sky_gardens_and_decor');
    const wave8 = SKY_ISLAND_DISTRICT_REGISTRY.find((d) => d.id === 'seasonal_atmosphere_beauty');

    expect(wave7?.isActiveInCurrentBuild).toBe(true);
    expect(wave7?.phaseStart).toBe(31);
    expect(wave7?.phaseEnd).toBe(35);
    expect(wave8?.isActiveInCurrentBuild).toBe(true);
    expect(wave8?.phaseStart).toBe(36);
    expect(wave8?.phaseEnd).toBe(40);
  });

  it('enforces Lv.5 unlock requirement on Wave 7 & 8 districts', () => {
    expect(CITY_FOLIAGE_CONFIG.minMainHouseLevel).toBe(5);
    const defaultState = loadCityFoliageState('slot_lv4');
    const lockedSnap = computeCityFoliageSnapshot(LV4_SAVE, defaultState, 30);
    expect(lockedSnap.isUnlocked).toBe(false);

    const unlockedSnap = computeCityFoliageSnapshot(RICH_LV5_SAVE, defaultState, 30);
    expect(unlockedSnap.isUnlocked).toBe(true);

    const built = constructCityFoliage('slot_lv5');
    expect(built.isConstructed).toBe(true);
  });

  it('scales foliage instances thermally and computes Zero-Allocation sway', () => {
    expect(getCityFoliageCountForQuality('high', undefined)).toBe(36);
    expect(getCityFoliageCountForQuality('medium', 'balanced')).toBe(20);
    expect(getCityFoliageCountForQuality('high', 'ultra_cool')).toBe(12);

    const trees = computeCityFoliageInstances(16);
    expect(trees.length).toBe(16);
    expect(trees.some((t) => t.kind === 'cypress')).toBe(true);
    expect(trees.some((t) => t.kind === 'broadleaf')).toBe(true);

    const buf = createFoliageSwayBuffer();
    const sameRef = fillFoliageSwayInto(buf, 2.5, 0.4, false);
    expect(sameRef).toBe(buf);
    expect(Math.abs(buf.tiltZ)).toBeGreaterThan(0);

    fillFoliageSwayInto(buf, 2.5, 0.4, true);
    expect(buf.tiltZ).toBe(0);
    expect(buf.tiltX).toBe(0);
  });

  it('generates flowerbeds and urban decor props cleanly', () => {
    const strips = computeFlowerbedStrips();
    expect(strips.length).toBeGreaterThanOrEqual(8);
    expect(strips.every((s) => Number.isFinite(s.x) && Number.isFinite(s.z) && s.length > 0)).toBe(true);

    const props = computeCityDecorPlacements();
    expect(props.length).toBeGreaterThanOrEqual(8);
    expect(props.some((p) => p.kind === 'obelisk')).toBe(true);
    expect(props.some((p) => p.kind === 'fountain')).toBe(true);
  });

  it('guarantees non-destructive additive-only cosmetics in cosmeticStateGuard (Phase 34)', () => {
    const before: CityCosmeticLayerState = {
      buildings: [
        { id: 'town_hall', level: 5, isConstructed: true },
        { id: 'observatory', level: 8, isConstructed: true },
      ],
      activeCosmetics: ['banner_gold'],
    };

    const after = applyCosmeticPurchaseSafely(before, 'festival_lantern_row');
    expect(after.buildings).toEqual(before.buildings);
    expect(after.activeCosmetics).toContain('banner_gold');
    expect(after.activeCosmetics).toContain('festival_lantern_row');

    const auditPass = validateNonDestructiveCosmeticMerge(before, after, 'festival_lantern_row');
    expect(auditPass.isSafe).toBe(true);
    expect(auditPass.preservedBuildingCount).toBe(2);
    expect(auditPass.violations).toHaveLength(0);

    const corrupted: CityCosmeticLayerState = {
      ...after,
      buildings: [{ id: 'town_hall', level: 1, isConstructed: true }],
    };
    const auditFail = validateNonDestructiveCosmeticMerge(before, corrupted, 'festival_lantern_row');
    expect(auditFail.isSafe).toBe(false);
    expect(auditFail.violations.length).toBeGreaterThan(0);
  });

  it('resolves decor snap slots and avoids occupied slots (Phase 35)', () => {
    const anchors = computeDecorSnapAnchors();
    expect(anchors.length).toBeGreaterThanOrEqual(8);

    const first = anchors[0];
    const freeRes = findNearestDecorSnapSlot(first.x + 0.1, first.z - 0.1, []);
    expect(freeRes.isValid).toBe(true);
    expect(freeRes.anchor.slotId).toBe(first.slotId);

    const blockedRes = findNearestDecorSnapSlot(first.x, first.z, [first.slotId]);
    expect(blockedRes.anchor.slotId).toBe(first.slotId);
    expect(blockedRes.isValid).toBe(false);
  });

  it('computes 4-season palettes and Zero-Allocation RGB blending (Phase 36)', () => {
    expect(resolveSeasonForMode('eternal_spring', 999)).toBe('spring');
    expect(resolveSeasonForMode('golden_autumn', 0)).toBe('autumn');
    const autumn = getCitySeasonPalette('autumn');
    expect(autumn.season).toBe('autumn');
    expect(autumn.foliageHex.startsWith('#')).toBe(true);

    const rgb = createSeasonRgbBuffer();
    const sameRef = blendHexIntoRgbBuffer(rgb, '#000000', '#ffffff', 0.5);
    expect(sameRef).toBe(rgb);
    expect(rgb.r).toBeCloseTo(0.5, 2);
    expect(rgb.g).toBeCloseTo(0.5, 2);
    expect(rgb.b).toBeCloseTo(0.5, 2);
  });

  it('computes dusk lantern glow and scales down under ultra_cool (Phase 37)', () => {
    const noon = computeDuskGlowProfile(12, 'warm_lanterns', 'balanced');
    const night = computeDuskGlowProfile(22, 'warm_lanterns', 'balanced');
    const nightCool = computeDuskGlowProfile(22, 'warm_lanterns', 'ultra_cool');

    expect(night.windowEmissiveIntensity).toBeGreaterThan(noon.windowEmissiveIntensity);
    expect(night.lampEmissiveIntensity).toBeGreaterThan(noon.lampEmissiveIntensity);
    expect(nightCool.windowEmissiveIntensity).toBeLessThanOrEqual(night.windowEmissiveIntensity);
  });

  it('handles ambient sky-birds thermal scaling and reduced-motion pause (Phase 38)', () => {
    expect(getAmbientBirdCountForQuality('high', undefined, false)).toBe(12);
    expect(getAmbientBirdCountForQuality('medium', 'balanced', false)).toBe(6);
    expect(getAmbientBirdCountForQuality('high', 'ultra_cool', false)).toBe(0);
    expect(getAmbientBirdCountForQuality('high', 'balanced', true)).toBe(0);

    const birdBuf = createAmbientBirdBuffer();
    const ref = fillAmbientBirdOrbitInto(birdBuf, 2, 4.2, false);
    expect(ref).toBe(birdBuf);
    expect(Number.isFinite(birdBuf.x) && Number.isFinite(birdBuf.y) && Number.isFinite(birdBuf.z)).toBe(true);
  });

  it('computes spring pop-in upgrade VFX and enforces beauty sync anti-Soft-Lock floor (Phases 39–40)', () => {
    expect(getUpgradeSparkCountForQuality('high', 'balanced', false)).toBeGreaterThan(0);
    expect(getUpgradeSparkCountForQuality('high', 'balanced', true)).toBe(0);

    const vfx = createUpgradeVfxBuffer();
    const ref = fillUpgradeVfxInto(vfx, 0.5, false);
    expect(ref).toBe(vfx);
    expect(vfx.popScale).toBeGreaterThan(0.9);
    expect(vfx.pillarOpacity).toBeGreaterThan(0);

    const vfxReduced = fillUpgradeVfxInto(vfx, 0.5, true);
    expect(vfxReduced.popScale).toBe(1);
    expect(vfxReduced.pillarOpacity).toBeLessThanOrEqual(0.35);

    const lowBeauty = computeBeautyVisualSyncProfile(0, 0, 'radiant_harmony');
    const highBeauty = computeBeautyVisualSyncProfile(100, 12, 'radiant_harmony');
    expect(lowBeauty.lushnessFactor).toBeGreaterThanOrEqual(0.6);
    expect(highBeauty.beautyScore).toBeGreaterThan(lowBeauty.beautyScore);
    expect(highBeauty.lushnessFactor).toBeGreaterThan(lowBeauty.lushnessFactor);

    const builtSync = constructCityBeautySync('slot_floor');
    const lowIntegritySnap = computeCityBeautySyncSnapshot(
      RICH_LV5_SAVE,
      { ...builtSync, integrityPercent: 0 },
      39,
    );
    expect(lowIntegritySnap.efficiencyFactor).toBeGreaterThanOrEqual(0.6);
  });

  it('isolates all 10 Wave 7 & 8 keys per saveId and round-trips through unifiedSubsystemBackupEngine', () => {
    const saveA = 'save_wave78_alpha';
    const saveB = 'save_wave78_beta';

    constructCityFoliage(saveA);
    constructHedgesFlowerbeds(saveA);
    constructCityDecorProps(saveA);
    constructCosmeticGuard(saveA);
    constructDecorSnap(saveA);
    constructCitySeasonPalette(saveA);
    constructCityDuskGlow(saveA);
    constructCityAmbientLife(saveA);
    constructBuildingUpgradeVfx(saveA);
    constructCityBeautySync(saveA);

    expect(loadCityFoliageState(saveB).isConstructed).toBe(false);
    expect(loadHedgesFlowerbedsState(saveB).isConstructed).toBe(false);
    expect(loadCityDecorPropsState(saveB).isConstructed).toBe(false);
    expect(loadCosmeticGuardState(saveB).isConstructed).toBe(false);
    expect(loadDecorSnapState(saveB).isConstructed).toBe(false);
    expect(loadCitySeasonPaletteState(saveB).isConstructed).toBe(false);
    expect(loadCityDuskGlowState(saveB).isConstructed).toBe(false);
    expect(loadCityAmbientLifeState(saveB).isConstructed).toBe(false);
    expect(loadBuildingUpgradeVfxState(saveB).isConstructed).toBe(false);
    expect(loadCityBeautySyncState(saveB).isConstructed).toBe(false);

    const expectedPrefixes = [
      CITY_FOLIAGE_STORAGE_PREFIX,
      HEDGES_FLOWERBEDS_STORAGE_PREFIX,
      CITY_DECOR_PROPS_STORAGE_PREFIX,
      COSMETIC_GUARD_STORAGE_PREFIX,
      DECOR_SNAP_STORAGE_PREFIX,
      CITY_SEASON_PALETTE_STORAGE_PREFIX,
      CITY_DUSK_GLOW_STORAGE_PREFIX,
      CITY_AMBIENT_LIFE_STORAGE_PREFIX,
      BUILDING_UPGRADE_VFX_STORAGE_PREFIX,
      CITY_BEAUTY_SYNC_STORAGE_PREFIX,
    ];

    const listedKeys = listAllSubsystemKeysForSave(saveA, memoryStorage);
    for (const prefix of expectedPrefixes) {
      expect(listedKeys).toContain(`${prefix}${saveA}`);
    }

    const bundle = collectSubsystemLocalStateForSave(saveA, memoryStorage);
    expect(Object.keys(bundle).length).toBeGreaterThanOrEqual(10);

    memoryStorage.clear();
    expect(loadCityFoliageState(saveA).isConstructed).toBe(false);
    expect(loadCityBeautySyncState(saveA).isConstructed).toBe(false);

    restoreSubsystemLocalStateForSave(saveA, bundle, { storageOverride: memoryStorage });
    expect(loadCityFoliageState(saveA).isConstructed).toBe(true);
    expect(loadCosmeticGuardState(saveA).isConstructed).toBe(true);
    expect(loadCitySeasonPaletteState(saveA).isConstructed).toBe(true);
    expect(loadCityBeautySyncState(saveA).isConstructed).toBe(true);
  });
});
