import { beforeEach, describe, expect, it } from 'vitest';
import {
  SKY_ISLAND_DISTRICT_REGISTRY,
  SKY_ISLAND_GLOBAL_PHASE_NUMBER,
  SKY_ISLAND_ROADMAP_CURRENT_PHASE,
} from '../skyIslandCoreEngine';
import {
  CITY_TOP_GLASS_HUD_STORAGE_PREFIX,
  computeTopGlassHudLayout,
  constructCityTopGlassHud,
  loadCityTopGlassHudState,
} from '../cityTopGlassHudEngine';
import {
  CITY_TOAST_BANNER_STORAGE_PREFIX,
  constructCityToastBanner,
  enqueueCityToast,
  loadCityToastBannerState,
  pruneExpiredToasts,
} from '../cityToastBannerEngine';
import {
  CITY_BOTTOM_DOCK_STORAGE_PREFIX,
  constructCityBottomDock,
  loadCityBottomDockState,
  resolveBottomDockCategories,
} from '../cityBottomDockEngine';
import {
  CITY_SIDE_WIDGETS_STORAGE_PREFIX,
  computeSideWidgetsVisibility,
  constructCitySideWidgets,
  loadCitySideWidgetsState,
} from '../citySideWidgetsEngine';
import {
  CITY_HUD_RESPONSIVE_STORAGE_PREFIX,
  computeCityHudSafeLayout,
  constructCityHudResponsive,
  loadCityHudResponsiveState,
} from '../cityHudResponsiveLayout';
import {
  CITY_DRAW_CALL_BATCHER_STORAGE_PREFIX,
  computeCityDrawCallReport,
  constructCityDrawCallBatcher,
  loadCityDrawCallBatcherState,
} from '../cityDrawCallBatcher';
import {
  CITY_THERMAL_LOD_STORAGE_PREFIX,
  computeCityThermalLodProfile,
  constructCityThermalLod,
  loadCityThermalLodState,
} from '../cityThermalLodBridge';
import {
  HYBRID_GLB_LOADER_STORAGE_PREFIX,
  constructHybridGlbLoader,
  loadHybridGlbLoaderState,
  resolveHybridBuildingAsset,
} from '../hybridGlbBuildingLoader';
import {
  CITY_PERSISTENCE_AUDIT_STORAGE_PREFIX,
  constructCityPersistenceAudit,
  loadCityPersistenceAuditState,
  runCityVisualPersistenceAudit,
} from '../cityVisualPersistenceTest';
import {
  CITY_FINAL_STRESS_STORAGE_PREFIX,
  computeCityFinalStressSnapshot,
  constructCityFinalStress,
  loadCityFinalStressState,
  runCityFinalStressCertification,
} from '../cityFinalStressCertification';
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

describe('Roadmap 4 — Waves 9 & 10 Final Batch (Phases 41–50 / Global 171–180)', () => {
  it('completes all 50 phases of Roadmap 4 and advances pointers to 50/180', () => {
    expect(SKY_ISLAND_ROADMAP_CURRENT_PHASE).toBe(50);
    expect(SKY_ISLAND_GLOBAL_PHASE_NUMBER).toBe(180);
    expect(SKY_ISLAND_DISTRICT_REGISTRY.every((d) => d.isActiveInCurrentBuild)).toBe(true);
  });

  it('computes non-overlapping glass top HUD, non-blocking toasts, bottom dock max badge & collapsible side widgets (Phases 41–44)', () => {
    const mobileHud = computeTopGlassHudLayout(390, 'compact_glass', true);
    expect(mobileHud.hasOverlapRisk).toBe(false);
    expect(mobileHud.offlineBadgeLabelFa).toBe('آفلاین امن');

    const q1 = enqueueCityToast([], 'toast_1', 'سازه ارتقا یافت', 1000, 'crisp_glass');
    expect(q1).toHaveLength(1);
    expect(q1[0].pointerEvents).toBe('none');
    expect(pruneExpiredToasts(q1, 5000)).toHaveLength(0);

    const dockMax = resolveBottomDockCategories(10, 10, 'thumb_arc');
    expect(dockMax).toHaveLength(5);
    expect(dockMax[0].badgeFa).toBe('حداکثر سطح');
    expect(dockMax.every((c) => c.minTouchHeightPx >= 44)).toBe(true);

    const sideCollapsed = computeSideWidgetsVisibility(390, 'auto_collapse');
    expect(sideCollapsed.canCollapseFully).toBe(true);
    expect(sideCollapsed.isWorldMapExpanded).toBe(false);
    expect(sideCollapsed.isGuideCardExpanded).toBe(false);
  });

  it('enforces Android safe-area & Tauri desktop responsive layout (Phase 45)', () => {
    const android = computeCityHudSafeLayout(360, 800, { top: 28, bottom: 24 }, 'adaptive_auto');
    expect(android.platformProfile).toBe('android_mobile');
    expect(android.minTouchTargetPx).toBeGreaterThanOrEqual(44);
    expect(android.hasHorizontalOverflow).toBe(false);

    const tauri = computeCityHudSafeLayout(1440, 900, {}, 'adaptive_auto');
    expect(tauri.platformProfile).toBe('tauri_desktop');
    expect(tauri.hasHorizontalOverflow).toBe(false);
  });

  it('keeps total Lv.10 Draw Calls strictly below 100 and scales thermally with LOD bridge (Phases 46–47)', () => {
    const dc = computeCityDrawCallReport(10, 'aggressive_instancing');
    expect(dc.isWithinBudget).toBe(true);
    expect(dc.totalDrawCalls).toBeLessThan(100);
    expect(dc.savedDrawCallsViaBatching).toBeGreaterThan(200);

    const coolLod = computeCityThermalLodProfile('ultra_cool', 'high', false, 'adaptive_thermal');
    expect(coolLod.lodTier).toBe('low');
    expect(coolLod.waterReflectionEnabled).toBe(false);
    expect(coolLod.shadowMapEnabled).toBe(false);

    const reducedLod = computeCityThermalLodProfile(undefined, 'high', true, 'adaptive_thermal');
    expect(reducedLod.particleBudgetRatio).toBe(0);
  });

  it('resolves hybrid GLB buildings with deterministic procedural fallback (Phase 48)', () => {
    const glbCore = resolveHybridBuildingAsset('sky_island_core', 'hybrid_auto');
    expect(glbCore.strategy).toBe('glb');
    expect(glbCore.resolvedPath).toBe('/models/sky_island.glb');

    const fallbackRocket = resolveHybridBuildingAsset('galactic_rocket', 'hybrid_auto');
    expect(fallbackRocket.strategy).toBe('procedural_fallback');
    expect(fallbackRocket.proceduralFallbackKey).toBe('galacticRocketMesh');

    const forcedProcedural = resolveHybridBuildingAsset('sky_island_core', 'procedural_only');
    expect(forcedProcedural.strategy).toBe('procedural_fallback');
  });

  it('passes offline schemaVersion 2 persistence audit, Lv.10 stress certification & anti-Soft-Lock floor (Phases 49–50)', () => {
    const saveA = 'save_wave910_gold';
    const saveB = 'save_wave910_other';

    constructCityTopGlassHud(saveA);
    constructCityToastBanner(saveA);
    constructCityBottomDock(saveA);
    constructCitySideWidgets(saveA);
    constructCityHudResponsive(saveA);
    constructCityDrawCallBatcher(saveA);
    constructCityThermalLod(saveA);
    constructHybridGlbLoader(saveA);
    constructCityPersistenceAudit(saveA);
    const builtFinal = constructCityFinalStress(saveA);

    // Save B remains untouched
    expect(loadCityTopGlassHudState(saveB).isConstructed).toBe(false);
    expect(loadCityToastBannerState(saveB).isConstructed).toBe(false);
    expect(loadCityBottomDockState(saveB).isConstructed).toBe(false);
    expect(loadCitySideWidgetsState(saveB).isConstructed).toBe(false);
    expect(loadCityHudResponsiveState(saveB).isConstructed).toBe(false);
    expect(loadCityDrawCallBatcherState(saveB).isConstructed).toBe(false);
    expect(loadCityThermalLodState(saveB).isConstructed).toBe(false);
    expect(loadHybridGlbLoaderState(saveB).isConstructed).toBe(false);
    expect(loadCityPersistenceAuditState(saveB).isConstructed).toBe(false);
    expect(loadCityFinalStressState(saveB).isConstructed).toBe(false);

    const prefixes = [
      CITY_TOP_GLASS_HUD_STORAGE_PREFIX,
      CITY_TOAST_BANNER_STORAGE_PREFIX,
      CITY_BOTTOM_DOCK_STORAGE_PREFIX,
      CITY_SIDE_WIDGETS_STORAGE_PREFIX,
      CITY_HUD_RESPONSIVE_STORAGE_PREFIX,
      CITY_DRAW_CALL_BATCHER_STORAGE_PREFIX,
      CITY_THERMAL_LOD_STORAGE_PREFIX,
      HYBRID_GLB_LOADER_STORAGE_PREFIX,
      CITY_PERSISTENCE_AUDIT_STORAGE_PREFIX,
      CITY_FINAL_STRESS_STORAGE_PREFIX,
    ];

    const audit = runCityVisualPersistenceAudit(saveA, prefixes, memoryStorage);
    expect(audit.schemaVersion).toBe(2);
    expect(audit.isIntegrityVerified).toBe(true);
    expect(audit.restoredMatchCount).toBe(10);
    expect(audit.orphanKeyCount).toBe(0);

    const listed = listAllSubsystemKeysForSave(saveA, memoryStorage);
    for (const prefix of prefixes) {
      expect(listed).toContain(`${prefix}${saveA}`);
    }

    const bundle = collectSubsystemLocalStateForSave(saveA, memoryStorage);
    memoryStorage.clear();
    expect(loadCityFinalStressState(saveA).isConstructed).toBe(false);

    restoreSubsystemLocalStateForSave(saveA, bundle, { storageOverride: memoryStorage });
    expect(loadCityTopGlassHudState(saveA).isConstructed).toBe(true);
    expect(loadCityFinalStressState(saveA).isConstructed).toBe(true);

    const stress = runCityFinalStressCertification('gold_master_seal');
    expect(stress.overallPassed).toBe(true);
    expect(stress.roadmapPhaseCompleted).toBe(50);
    expect(stress.globalPhaseCompleted).toBe(180);

    const lowSnap = computeCityFinalStressSnapshot(
      RICH_LV5_SAVE,
      { ...builtFinal, integrityPercent: 0 },
      49,
    );
    expect(lowSnap.efficiencyFactor).toBeGreaterThanOrEqual(0.6);
  });
});
