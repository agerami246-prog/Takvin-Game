import { beforeEach, describe, expect, it } from 'vitest';
import {
  DIEGETIC_LANDMARK_REGISTRY,
  auditDiegeticViewportClearance,
  auditDiegeticWorldDrawCalls,
  buildDiegeticCompassEntries,
  clearDiegeticLandmarkSelection,
  computeBatch2DistrictsRenderState,
  fillBazaarCanopyInstances,
  fillCemeteryLanternInstances,
  fillCouncilPillarInstances,
  fillOrbitalDockInstances,
  fillTerraformingCrystalInstances,
  flyCameraToCompassLandmark,
  getDiegeticLandmarksForBatch,
  markDiegeticLandmarkVisited,
} from '../index';

describe('Roadmap 6 Batch 2 (Phases 11–20 / Global 211–220): Full 3D Planet Landmarks, Compass & Performance Audit', () => {
  beforeEach(() => {
    clearDiegeticLandmarkSelection();
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('Phases 11–16: computes all 6 Batch-2 3D districts with SoA buffers, ultra_cool LOD, and reducedMotion safety', () => {
    const allBatch2 = getDiegeticLandmarksForBatch(2);
    expect(allBatch2.length).toBe(8);
    expect(DIEGETIC_LANDMARK_REGISTRY.map((x) => x.id)).toContain('terraforming_monolith');
    expect(DIEGETIC_LANDMARK_REGISTRY.map((x) => x.id)).toContain('bazaar_pavilion');
    expect(DIEGETIC_LANDMARK_REGISTRY.map((x) => x.id)).toContain('orbital_shipyard_ring');
    expect(DIEGETIC_LANDMARK_REGISTRY.map((x) => x.id)).toContain('dao_astrolabe_hub');
    expect(DIEGETIC_LANDMARK_REGISTRY.map((x) => x.id)).toContain('council_guild_precinct');
    expect(DIEGETIC_LANDMARK_REGISTRY.map((x) => x.id)).toContain('ancestral_cemetery_shrine');

    const high = computeBatch2DistrictsRenderState({
      isHellModeActive: false,
      isUnderwater: false,
      graphicsQuality: 'high',
      thermalPresetId: 'balanced',
    });
    expect(high.shouldRender).toBe(true);
    expect(high.estimatedDrawCalls).toBeLessThanOrEqual(12);
    expect(high.orbitalDockNodes).toBe(8);

    const cool = computeBatch2DistrictsRenderState({
      isHellModeActive: false,
      isUnderwater: false,
      graphicsQuality: 'low',
      thermalPresetId: 'ultra_cool',
    });
    expect(cool.lodTier).toBe('ultra_cool');
    expect(cool.estimatedDrawCalls).toBeLessThan(high.estimatedDrawCalls);
    expect(cool.orbitalDockNodes).toBe(4);

    const orbitA = new Float32Array(32);
    const orbitB = new Float32Array(32);
    expect(fillOrbitalDockInstances(orbitA, 8, 0, true)).toBe(8);
    expect(fillOrbitalDockInstances(orbitB, 8, 15.0, true)).toBe(8);
    expect(Array.from(orbitA)).toEqual(Array.from(orbitB));

    expect(fillBazaarCanopyInstances(new Float32Array(24), 6)).toBe(6);
    expect(fillCouncilPillarInstances(new Float32Array(32), 8)).toBe(8);
    expect(fillCemeteryLanternInstances(new Float32Array(24), 6, 3.2, false)).toBe(6);
    expect(fillTerraformingCrystalInstances(new Float32Array(20), 5, 2.5, false)).toBe(5);
  });

  it('Phase 17: builds Diegetic World Compass entries by zone and dispatches 1-tap camera fly-to', () => {
    markDiegeticLandmarkVisited('save_compass', 'dao_astrolabe_hub', 2000);
    const allEntries = buildDiegeticCompassEntries('save_compass', 5, 'all');
    expect(allEntries.length).toBe(8);
    const daoEntry = allEntries.find((e) => e.spec.id === 'dao_astrolabe_hub');
    expect(daoEntry?.isVisited).toBe(true);
    expect(daoEntry?.isUnlocked).toBe(true);

    const orbitEntries = buildDiegeticCompassEntries('save_compass', 5, 'orbit');
    expect(orbitEntries.map((e) => e.spec.id)).toEqual(['orbital_shipyard_ring']);

    const skyEntries = buildDiegeticCompassEntries('save_compass', 5, 'sky');
    expect(skyEntries.map((e) => e.spec.id)).toEqual(['sky_island_anchor']);

    const payload = flyCameraToCompassLandmark('orbital_shipyard_ring', 10, 20);
    expect(payload.landmarkId).toBe('orbital_shipyard_ring');
    expect(payload.openActionRingOnArrive).toBe(true);
    expect(payload.cameraY).toBeGreaterThan(payload.targetY);
  });

  it('Phases 18–19: enforces Draw Call < 100 across entire scene and > 75% free 3D viewport on mobile 360px and desktop', () => {
    const mobileAudit = auditDiegeticViewportClearance({
      viewportWidthPx: 360,
      viewportHeightPx: 800,
      topHudHeightPx: 56,
      bottomDockHeightPx: 68,
      compassCollapsedWidthPx: 44,
      compassCollapsedHeightPx: 44,
    });
    expect(mobileAudit.meetsSeventyFivePercentLock).toBe(true);
    expect(mobileAudit.freePlanetViewportRatio).toBeGreaterThan(0.8);

    const desktopAudit = auditDiegeticViewportClearance({
      viewportWidthPx: 1440,
      viewportHeightPx: 900,
      topHudHeightPx: 60,
      bottomDockHeightPx: 72,
      compassCollapsedWidthPx: 112,
      compassCollapsedHeightPx: 44,
    });
    expect(desktopAudit.meetsSeventyFivePercentLock).toBe(true);

    const drawCallHigh = auditDiegeticWorldDrawCalls({
      graphicsQuality: 'high',
      thermalPresetId: 'balanced',
    });
    expect(drawCallHigh.totalDiegeticLayerDrawCalls).toBeLessThanOrEqual(20);
    expect(drawCallHigh.estimatedTotalSceneDrawCalls).toBeLessThan(100);
    expect(drawCallHigh.withinBudgetUnder100).toBe(true);

    const drawCallCool = auditDiegeticWorldDrawCalls({
      graphicsQuality: 'low',
      thermalPresetId: 'ultra_cool',
    });
    expect(drawCallCool.totalDiegeticLayerDrawCalls).toBeLessThan(
      drawCallHigh.totalDiegeticLayerDrawCalls,
    );
    expect(drawCallCool.withinBudgetUnder100).toBe(true);
  });
});
