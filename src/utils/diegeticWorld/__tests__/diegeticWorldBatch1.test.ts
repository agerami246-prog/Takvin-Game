import { beforeEach, describe, expect, it } from 'vitest';
import {
  DIEGETIC_LANDMARK_REGISTRY,
  DIEGETIC_WORLD_SCHEMA_VERSION,
  auditMainMenuDeclutter,
  clearDiegeticLandmarkSelection,
  computeDiegeticCameraFlyToInPlace,
  computeSkyIslandAnchorRenderState,
  computeTacticalSiegeCampRenderState,
  computeTotalDiegeticDrawCallBudget,
  createFlyToBufferScratch,
  fillPalisadeTowerInstances,
  fillSiegeCampBannerInstances,
  fillSiegeCampTentInstances,
  fillSiegeEngineInstances,
  fillSkyIslandCrystalRingInstances,
  fillSkyIslandPylonInstances,
  getDiegeticInteractionRingSnapshot,
  getDiegeticLandmarksForBatch,
  isEntryAllowedInMainMenu,
  loadDiegeticWorldState,
  markDiegeticLandmarkVisited,
  resolveDiegeticLandmarkWorldPosition,
  resolveMenuEntryLandmarkRedirect,
  selectDiegeticLandmark,
  subscribeDiegeticInteractionRing,
  triggerDiegeticLandmarkPrimaryAction,
} from '../index';

describe('Roadmap 6 Batch 1 (Phases 1–10 / Global 201–210): Diegetic 3D World Unification', () => {
  beforeEach(() => {
    clearDiegeticLandmarkSelection();
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('Phase 1: registers all 8 diegetic landmarks with strict Draw Call budget and saveId isolation', () => {
    expect(DIEGETIC_LANDMARK_REGISTRY.length).toBe(8);
    expect(getDiegeticLandmarksForBatch(1).map((x) => x.id)).toEqual([
      'sky_island_anchor',
      'tactical_siege_camp',
    ]);
    expect(computeTotalDiegeticDrawCallBudget(1)).toBeLessThanOrEqual(8);
    expect(computeTotalDiegeticDrawCallBudget(2)).toBeLessThan(30);

    const pos = resolveDiegeticLandmarkWorldPosition(
      'tactical_siege_camp',
      100,
      -50,
      () => 12,
    );
    expect(pos).toEqual({ x: -45, y: 12, z: -175 });

    const savedA = markDiegeticLandmarkVisited('save_alpha', 'tactical_siege_camp', 1000);
    expect(savedA.schemaVersion).toBe(DIEGETIC_WORLD_SCHEMA_VERSION);
    expect(savedA.visitedLandmarks).toEqual(['tactical_siege_camp']);

    const savedB = loadDiegeticWorldState('save_beta');
    expect(savedB.visitedLandmarks).toEqual([]);
  });

  it('Phase 2: strictly separates system menu entries from 3D world gameplay landmarks', () => {
    expect(isEntryAllowedInMainMenu('settings')).toBe(true);
    expect(isEntryAllowedInMainMenu('cloud_save')).toBe(true);
    expect(isEntryAllowedInMainMenu('tactical_siege')).toBe(false);
    expect(isEntryAllowedInMainMenu('sky_island')).toBe(false);
    expect(isEntryAllowedInMainMenu('terraforming')).toBe(false);
    expect(isEntryAllowedInMainMenu('shop')).toBe(false);

    expect(resolveMenuEntryLandmarkRedirect('tactical_siege')).toBe('tactical_siege_camp');
    expect(resolveMenuEntryLandmarkRedirect('sky_island')).toBe('sky_island_anchor');

    const cleanAudit = auditMainMenuDeclutter([
      'world_manager',
      'settings',
      'cloud_save',
      'save_security',
      'about',
      'credits',
      'privacy',
    ]);
    expect(cleanAudit.isClean).toBe(true);
    expect(cleanAudit.forbiddenGameplayEntriesPresent).toEqual([]);

    const dirtyAudit = auditMainMenuDeclutter(['settings', 'tactical_siege', 'sky_island']);
    expect(dirtyAudit.isClean).toBe(false);
    expect(dirtyAudit.forbiddenGameplayEntriesPresent).toEqual(['tactical_siege', 'sky_island']);
  });

  it('Phase 3: computes Zero-Allocation camera fly-to coordinates clamped safely above ocean & terrain', () => {
    const scratch = createFlyToBufferScratch();
    const out = computeDiegeticCameraFlyToInPlace(scratch, 'sky_island_anchor', 20, -10, {
      getGroundY: () => 5,
      oceanLevel: 0,
    });
    expect(out).toBe(scratch);
    expect(out.targetX).toBe(130);
    expect(out.targetZ).toBe(-105);
    expect(out.targetY).toBeGreaterThanOrEqual(27);
    expect(out.cameraY).toBeGreaterThan(out.targetY);
  });

  it('Phase 4: keeps Sky Island Aether Anchor visible on the 3D planet even before construction and obeys ultra_cool LOD', () => {
    const preBuild = computeSkyIslandAnchorRenderState({
      isConstructed: false,
      isHellModeActive: false,
      isUnderwater: false,
      graphicsQuality: 'high',
      thermalPresetId: 'balanced',
    });
    expect(preBuild.shouldRenderAnchorPlinth).toBe(true);
    expect(preBuild.estimatedDrawCalls).toBeLessThanOrEqual(3);
    expect(preBuild.pylonCount).toBe(6);

    const ultraCool = computeSkyIslandAnchorRenderState({
      isConstructed: true,
      isHellModeActive: false,
      isUnderwater: false,
      graphicsQuality: 'high',
      thermalPresetId: 'ultra_cool',
    });
    expect(ultraCool.lodTier).toBe('ultra_cool');
    expect(ultraCool.pylonCount).toBe(3);
    expect(ultraCool.crystalRingCount).toBe(4);

    const hiddenInHell = computeSkyIslandAnchorRenderState({
      isConstructed: true,
      isHellModeActive: true,
      isUnderwater: false,
      graphicsQuality: 'high',
      thermalPresetId: 'balanced',
    });
    expect(hiddenInHell.shouldRenderAnchorPlinth).toBe(false);

    const pylonBuf = new Float32Array(24);
    expect(fillSkyIslandPylonInstances(pylonBuf, 6)).toBe(6);

    const crystalA = new Float32Array(32);
    const crystalB = new Float32Array(32);
    fillSkyIslandCrystalRingInstances(crystalA, 8, 20, 15, 0, true);
    fillSkyIslandCrystalRingInstances(crystalB, 8, 20, 15, 12.5, true);
    expect(Array.from(crystalA)).toEqual(Array.from(crystalB));
  });

  it('Phase 5: builds Tactical Siege War Camp SoA instance buffers under strict Draw Call & ultra_cool limits', () => {
    const highState = computeTacticalSiegeCampRenderState({
      isHellModeActive: false,
      isUnderwater: false,
      graphicsQuality: 'high',
      thermalPresetId: 'balanced',
    });
    expect(highState.shouldRender).toBe(true);
    expect(highState.estimatedDrawCalls).toBe(4);
    expect(highState.tentCount).toBe(8);
    expect(highState.siegeEngineCount).toBe(4);

    const coolState = computeTacticalSiegeCampRenderState({
      isHellModeActive: false,
      isUnderwater: false,
      graphicsQuality: 'low',
      thermalPresetId: 'ultra_cool',
    });
    expect(coolState.lodTier).toBe('ultra_cool');
    expect(coolState.tentCount).toBe(4);
    expect(coolState.bannerCount).toBe(4);

    expect(fillSiegeCampTentInstances(new Float32Array(32), 8)).toBe(8);
    expect(fillSiegeCampBannerInstances(new Float32Array(40), 10, 4.2, false)).toBe(10);
    expect(fillSiegeEngineInstances(new Float32Array(16), 4)).toBe(4);
    expect(fillPalisadeTowerInstances(new Float32Array(24), 6)).toBe(6);
  });

  it('Phase 6: manages contextual interaction ring store with 44px touch target & 2-line microcopy contract', () => {
    const snapshots: boolean[] = [];
    const unsubscribe = subscribeDiegeticInteractionRing((snap) => {
      snapshots.push(snap.isOpen);
    });

    const selected = selectDiegeticLandmark('tactical_siege_camp');
    expect(selected.isOpen).toBe(true);
    expect(selected.minTouchTargetPx).toBe(44);
    expect(selected.maxSubtitleLines).toBe(2);
    expect(selected.spec?.actionId).toBe('open_tactical_siege');

    const payload = triggerDiegeticLandmarkPrimaryAction('tactical_siege_camp');
    expect(payload).toEqual({
      landmarkId: 'tactical_siege_camp',
      actionId: 'open_tactical_siege',
    });
    expect(getDiegeticInteractionRingSnapshot().isOpen).toBe(false);
    expect(snapshots).toEqual([true, false]);

    unsubscribe();
  });
});
