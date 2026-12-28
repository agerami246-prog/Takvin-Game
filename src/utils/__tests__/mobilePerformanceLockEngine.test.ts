import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  disposeThreeObjectGraph,
  getActiveWebGLCanvasCount,
  getActiveWebGLCanvasIds,
  isSingleCanvasBlockedByOverlay,
  registerActiveWebGLCanvas,
  resetActiveWebGLCanvasRegistryForTests,
  resolveActiveWorld3DRealm,
  resolveBackdropBlurMode,
  shouldEnableLiveBackdropBlur,
  type TraversableObject3D,
} from '../mobilePerformanceLockEngine';
import {
  DEV_GPU_BUDGET_STATE,
  MOBILE_DRAW_CALL_BUDGET,
  evaluateGpuBudgetStatus,
  recordGpuFrameSampleInPlace,
  resetGpuBudgetSnapshotInPlace,
  syncActiveCanvasCountInPlace,
} from '../devGpuBudgetMonitor';

describe('mobilePerformanceLockEngine', () => {
  beforeEach(() => {
    resetActiveWebGLCanvasRegistryForTests();
    resetGpuBudgetSnapshotInPlace();
  });

  describe('shouldEnableLiveBackdropBlur & resolveBackdropBlurMode', () => {
    it('enables live blur ONLY on high_quality + high + no reduced motion', () => {
      expect(
        shouldEnableLiveBackdropBlur({
          thermalPresetId: 'high_quality',
          graphicsQuality: 'high',
          prefersReducedMotion: false,
        }),
      ).toBe(true);
      expect(
        resolveBackdropBlurMode({
          thermalPresetId: 'high_quality',
          graphicsQuality: 'high',
          prefersReducedMotion: false,
        }),
      ).toBe('on');
    });

    it('disables live blur on balanced, ultra_cool, medium, low, or prefersReducedMotion', () => {
      expect(
        shouldEnableLiveBackdropBlur({
          thermalPresetId: 'balanced',
          graphicsQuality: 'high',
          prefersReducedMotion: false,
        }),
      ).toBe(false);
      expect(
        shouldEnableLiveBackdropBlur({
          thermalPresetId: 'ultra_cool',
          graphicsQuality: 'high',
          prefersReducedMotion: false,
        }),
      ).toBe(false);
      expect(
        shouldEnableLiveBackdropBlur({
          thermalPresetId: 'high_quality',
          graphicsQuality: 'medium',
          prefersReducedMotion: false,
        }),
      ).toBe(false);
      expect(
        shouldEnableLiveBackdropBlur({
          thermalPresetId: 'high_quality',
          graphicsQuality: 'low',
          prefersReducedMotion: false,
        }),
      ).toBe(false);
      expect(
        shouldEnableLiveBackdropBlur({
          thermalPresetId: 'high_quality',
          graphicsQuality: 'high',
          prefersReducedMotion: true,
        }),
      ).toBe(false);
      expect(resolveBackdropBlurMode(null)).toBe('off');
      expect(resolveBackdropBlurMode(undefined)).toBe('off');
    });
  });

  describe('resolveActiveWorld3DRealm & isSingleCanvasBlockedByOverlay', () => {
    it('returns null / false when no overlay 3D scene is open', () => {
      expect(resolveActiveWorld3DRealm({})).toBeNull();
      expect(isSingleCanvasBlockedByOverlay({})).toBe(false);
      expect(isSingleCanvasBlockedByOverlay(null)).toBe(false);
    });

    it('selects strictly one mutually exclusive realm by priority', () => {
      expect(
        resolveActiveWorld3DRealm({
          hasDungeonInterior: true,
          hasHellWorld: true,
          showCityHotel: true,
        }),
      ).toBe('dungeon');
      expect(
        resolveActiveWorld3DRealm({
          hasHellWorld: true,
          hasHallOfLaws: true,
        }),
      ).toBe('hell');
      expect(
        resolveActiveWorld3DRealm({
          hasHallOfLaws: true,
          showCemetery: true,
        }),
      ).toBe('hall_of_laws');
      expect(resolveActiveWorld3DRealm({ showCemetery: true })).toBe('cemetery');
      expect(resolveActiveWorld3DRealm({ showReincarnation: true })).toBe('reincarnation');
      expect(resolveActiveWorld3DRealm({ showHunterGuild: true })).toBe('hunter_guild');
      expect(resolveActiveWorld3DRealm({ showCityHotel: true })).toBe('hotel');
      expect(resolveActiveWorld3DRealm({ showCouncilHall: true })).toBe('council');
    });

    it('blocks main Planet3D canvas for every secondary 3D scene, battle, genesis, and suspendWebGL', () => {
      expect(isSingleCanvasBlockedByOverlay({ showCemetery: true })).toBe(true);
      expect(isSingleCanvasBlockedByOverlay({ showReincarnation: true })).toBe(true);
      expect(isSingleCanvasBlockedByOverlay({ showHunterGuild: true })).toBe(true);
      expect(isSingleCanvasBlockedByOverlay({ showCityHotel: true })).toBe(true);
      expect(isSingleCanvasBlockedByOverlay({ showCouncilHall: true })).toBe(true);
      expect(isSingleCanvasBlockedByOverlay({ hasHallOfLaws: true })).toBe(true);
      expect(isSingleCanvasBlockedByOverlay({ isBattleModalOpen: true })).toBe(true);
      expect(isSingleCanvasBlockedByOverlay({ isGenesisPlaying: true })).toBe(true);
      expect(isSingleCanvasBlockedByOverlay({ suspendWebGL: true })).toBe(true);
    });
  });

  describe('disposeThreeObjectGraph', () => {
    it('disposes unique geometries, materials, and textures exactly once', () => {
      const geoDispose = vi.fn();
      const matDispose = vi.fn();
      const sharedGeoDispose = vi.fn();
      const mapDispose = vi.fn();
      const normalDispose = vi.fn();
      const uniformTexDispose = vi.fn();
      const envDispose = vi.fn();
      const bgDispose = vi.fn();

      const sharedGeo = { dispose: geoDispose };
      const flaggedSharedGeo = { dispose: sharedGeoDispose, userData: { sharedResource: true } };
      const diffuseTex = { isTexture: true, dispose: mapDispose };
      const normalTex = { isTexture: true, dispose: normalDispose };
      const uniformTex = { isTexture: true, dispose: uniformTexDispose };
      const sharedMat = {
        dispose: matDispose,
        map: diffuseTex,
        normalMap: normalTex,
        uniforms: { uMask: { value: uniformTex }, uDuplicate: { value: diffuseTex } },
      };

      const meshA: TraversableObject3D = { geometry: sharedGeo, material: sharedMat };
      const meshB: TraversableObject3D = {
        geometry: sharedGeo,
        material: [sharedMat, null],
      };
      const meshC: TraversableObject3D = { geometry: flaggedSharedGeo, material: undefined };

      const root: TraversableObject3D = {
        children: [meshA, meshB, meshC],
        environment: { isTexture: true, dispose: envDispose },
        background: { isTexture: true, dispose: bgDispose },
      };
      // Introduce a cycle to ensure loop safety
      (root.children as TraversableObject3D[]).push(root);

      const summary = disposeThreeObjectGraph(root);

      expect(geoDispose).toHaveBeenCalledTimes(1);
      expect(sharedGeoDispose).not.toHaveBeenCalled();
      expect(matDispose).toHaveBeenCalledTimes(1);
      expect(mapDispose).toHaveBeenCalledTimes(1);
      expect(normalDispose).toHaveBeenCalledTimes(1);
      expect(uniformTexDispose).toHaveBeenCalledTimes(1);
      expect(envDispose).toHaveBeenCalledTimes(1);
      expect(bgDispose).toHaveBeenCalledTimes(1);

      expect(summary).toEqual({
        geometriesDisposed: 1,
        materialsDisposed: 1,
        texturesDisposed: 5,
        objectsVisited: 4,
      });
    });

    it('handles null, undefined, and throwing dispose() safely', () => {
      expect(disposeThreeObjectGraph(null)).toEqual({
        geometriesDisposed: 0,
        materialsDisposed: 0,
        texturesDisposed: 0,
        objectsVisited: 0,
      });

      const throwingNode: TraversableObject3D = {
        geometry: {
          dispose: () => {
            throw new Error('gpu lost');
          },
        },
        material: {
          dispose: () => {
            throw new Error('already disposed');
          },
        },
      };
      expect(() => disposeThreeObjectGraph(throwingNode)).not.toThrow();
    });
  });

  describe('active WebGL canvas registry', () => {
    it('tracks mount and idempotent unmount cleanly', () => {
      const releasePlanet = registerActiveWebGLCanvas('planet');
      expect(getActiveWebGLCanvasCount()).toBe(1);
      expect(getActiveWebGLCanvasIds()).toEqual(['planet']);

      const releaseHotel = registerActiveWebGLCanvas('city_hotel');
      expect(getActiveWebGLCanvasCount()).toBe(2);

      releaseHotel();
      releaseHotel(); // idempotent
      expect(getActiveWebGLCanvasCount()).toBe(1);

      releasePlanet();
      expect(getActiveWebGLCanvasCount()).toBe(0);
    });
  });

  describe('devGpuBudgetMonitor (zero-allocation in-place struct)', () => {
    it('mutates the pre-allocated struct in place and guards non-finite inputs', () => {
      const refBefore = DEV_GPU_BUDGET_STATE;

      recordGpuFrameSampleInPlace(42, 18500, 16.4, 1, 'planet', 1000);
      expect(DEV_GPU_BUDGET_STATE).toBe(refBefore);
      expect(DEV_GPU_BUDGET_STATE.drawCalls).toBe(42);
      expect(DEV_GPU_BUDGET_STATE.triangles).toBe(18500);
      expect(DEV_GPU_BUDGET_STATE.frameTimeMs).toBeCloseTo(16.4);
      expect(DEV_GPU_BUDGET_STATE.activeCanvasCount).toBe(1);
      expect(DEV_GPU_BUDGET_STATE.isDrawCallOverBudget).toBe(false);
      expect(DEV_GPU_BUDGET_STATE.isMultiCanvasViolation).toBe(false);
      expect(evaluateGpuBudgetStatus(DEV_GPU_BUDGET_STATE)).toBe('optimal');

      recordGpuFrameSampleInPlace(Number.NaN, -500, Number.POSITIVE_INFINITY, undefined, undefined, 1016);
      expect(DEV_GPU_BUDGET_STATE.drawCalls).toBe(0);
      expect(DEV_GPU_BUDGET_STATE.triangles).toBe(0);
      expect(DEV_GPU_BUDGET_STATE.frameTimeMs).toBe(0);
      expect(Number.isFinite(DEV_GPU_BUDGET_STATE.avgFrameTimeMs)).toBe(true);
    });

    it('flags draw call budget >= 100 and multi-canvas violations', () => {
      recordGpuFrameSampleInPlace(MOBILE_DRAW_CALL_BUDGET, 45000, 18.0, 1, 'battle_arena', 2000);
      expect(DEV_GPU_BUDGET_STATE.isDrawCallOverBudget).toBe(true);
      expect(evaluateGpuBudgetStatus(DEV_GPU_BUDGET_STATE)).toBe('over_budget');

      recordGpuFrameSampleInPlace(85, 22000, 16.0, 1, 'planet', 2016);
      expect(evaluateGpuBudgetStatus(DEV_GPU_BUDGET_STATE)).toBe('warning');

      syncActiveCanvasCountInPlace(2, 'city_hotel');
      expect(DEV_GPU_BUDGET_STATE.isMultiCanvasViolation).toBe(true);
      expect(evaluateGpuBudgetStatus(DEV_GPU_BUDGET_STATE)).toBe('over_budget');
    });
  });
});
