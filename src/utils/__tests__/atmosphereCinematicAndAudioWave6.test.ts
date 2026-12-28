import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  HIGH_MEADOW_FLOWER_CAP,
  HIGH_MEADOW_GRASS_CAP,
  buildCloudShadowFragmentGlsl,
  computeCloudShadowOpacity,
  computeGodRaysExposure,
  createCloudShadowController,
  createMeadowResourceBundle,
  generateMeadowAndWildflowerTransforms,
  resolveMeadowInstanceCaps,
} from '../stylizedMeadowAndCloudShadowEngine';
import { createLivingWindController } from '../livingWindShader';
import {
  MICRO_SFX_PRESETS,
  disposeMicroSfxCache,
  playMicroSfx,
  synthesizeZzfxSamples,
  type MicroSfxId,
} from '../zzfxMicroSfxEngine';
import {
  CSM_COMPATIBILITY_REPORT,
  RTS_CAMERA_DAMPING_FACTOR,
  clampCameraAboveGroundInPlace,
  createCinematicFlightState,
  createTexelSnapScratch,
  easeOutCubic,
  resolveCameraDampingConfig,
  resolveShadowFrustumConfig,
  startCinematicFlightInPlace,
  stepCinematicFlightInPlace,
  updateTexelSnappedShadowFrustumInPlace,
} from '../cinematicCameraAndCsmEngine';
import {
  createStylizedWaterShaderMaterial,
  disposeStylizedWaterMaterial,
  updateStylizedWaterUniforms,
} from '../stylizedWaterShader';

describe('Wave 6 — Stylized Meadow, Cloud Shadows, God Rays, ZzFX Audio, Cinematic Camera & Texel-Snapped Shadows', () => {
  describe('1. Stylized Meadow Grass Tufts & Wildflowers + Living Wind', () => {
    it('respects adaptive quality caps across low/Auto-Lite/medium/high/hell', () => {
      expect(resolveMeadowInstanceCaps('low', false, false)).toEqual({
        enabled: false,
        tier: 'low',
        grassCount: 0,
        flowerCount: 0,
      });
      expect(resolveMeadowInstanceCaps('high', true, false).enabled).toBe(false);
      expect(resolveMeadowInstanceCaps('high', false, true).enabled).toBe(false);

      const medium = resolveMeadowInstanceCaps('medium', false, false);
      expect(medium.enabled).toBe(true);
      expect(medium.grassCount).toBe(Math.floor(HIGH_MEADOW_GRASS_CAP * 0.5));
      expect(medium.flowerCount).toBe(Math.floor(HIGH_MEADOW_FLOWER_CAP * 0.5));

      const high = resolveMeadowInstanceCaps('high', false, false);
      expect(high.enabled).toBe(true);
      expect(high.grassCount).toBe(HIGH_MEADOW_GRASS_CAP);
      expect(high.flowerCount).toBe(HIGH_MEADOW_FLOWER_CAP);
    });

    it('keeps every instance above water level, below snow line, and outside village/Lv.1 serenity halo', () => {
      const waterLevel = -8.5;
      const snowLineY = 56;
      const villageX = 0;
      const villageZ = 260;
      const getGroundY = (x: number, z: number) => {
        if (Math.hypot(x - 500, z - 500) < 120) return waterLevel - 10; // lake
        if (Math.hypot(x + 500, z + 500) < 120) return snowLineY + 12; // snowy peak
        return 8 + Math.sin(x * 0.01) * 4 + Math.cos(z * 0.01) * 4;
      };

      const resLv1 = generateMeadowAndWildflowerTransforms({
        seedKey: 'iran-shahr',
        graphicsQuality: 'high',
        isIranShahr: true,
        isTownHallLv1: true,
        waterLevel,
        snowLineY,
        playerVillageX: villageX,
        playerVillageZ: villageZ,
        villageClearRadius: 285,
        getGroundY,
        isOnRoad: (x, z) => Math.abs(x) < 38 && z >= 40 && z <= 580,
      });

      expect(resLv1.grass.length).toBeGreaterThan(0);
      expect(resLv1.flowers.length).toBeGreaterThan(0);
      expect(resLv1.grass.length).toBeLessThanOrEqual(HIGH_MEADOW_GRASS_CAP);
      expect(resLv1.flowers.length).toBeLessThanOrEqual(HIGH_MEADOW_FLOWER_CAP);

      const all = [...resLv1.grass, ...resLv1.flowers];
      for (const item of all) {
        expect(Number.isFinite(item.x)).toBe(true);
        expect(Number.isFinite(item.y)).toBe(true);
        expect(Number.isFinite(item.z)).toBe(true);
        expect(item.y).toBeGreaterThan(waterLevel);
        expect(item.y).toBeLessThan(snowLineY);
        expect(Math.hypot(item.x - villageX, item.z - villageZ)).toBeGreaterThanOrEqual(310);
      }

      // Deterministic across identical inputs
      const repeat = generateMeadowAndWildflowerTransforms({
        seedKey: 'iran-shahr',
        graphicsQuality: 'high',
        isIranShahr: true,
        isTownHallLv1: true,
        waterLevel,
        snowLineY,
        playerVillageX: villageX,
        playerVillageZ: villageZ,
        villageClearRadius: 285,
        getGroundY,
        isOnRoad: (x, z) => Math.abs(x) < 38 && z >= 40 && z <= 580,
      });
      expect(repeat.grass[0]).toEqual(resLv1.grass[0]);
      expect(repeat.flowers[0]).toEqual(resLv1.flowers[0]);
    });

    it('disposes meadow geometries and wind-shader materials deterministically (idempotent)', () => {
      const windCtrl = createLivingWindController(0.32);
      const bundle = createMeadowResourceBundle(windCtrl, { windEnabled: true });

      const gSpy = vi.spyOn(bundle.grassGeometry, 'dispose');
      const fSpy = vi.spyOn(bundle.flowerGeometry, 'dispose');
      const gmSpy = vi.spyOn(bundle.grassMaterial, 'dispose');
      const fmSpy = vi.spyOn(bundle.flowerMaterial, 'dispose');

      bundle.dispose();
      bundle.dispose(); // idempotent second call

      expect(gSpy).toHaveBeenCalledTimes(1);
      expect(fSpy).toHaveBeenCalledTimes(1);
      expect(gmSpy).toHaveBeenCalledTimes(1);
      expect(fmSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('2. Soft Drifting Cloud Shadows & God Rays Exposure', () => {
    it('freezes drift in prefersReducedMotion, fades to 0 at night/hell/low, and stays finite on NaN', () => {
      const ctrl = createCloudShadowController();
      ctrl.update({
        dtSeconds: 0.05,
        nightIntensity: 0,
        twilightPeak: 0,
        graphicsQuality: 'high',
        prefersReducedMotion: false,
      });
      const timeAfterMove = ctrl.getTime();
      expect(timeAfterMove).toBeGreaterThan(0);
      expect(ctrl.getOpacity()).toBeGreaterThan(0.15);

      // Freeze in reduced motion
      ctrl.update({
        dtSeconds: 0.1,
        nightIntensity: 0,
        graphicsQuality: 'high',
        prefersReducedMotion: true,
      });
      expect(ctrl.getTime()).toBe(timeAfterMove);

      // Zero opacity at night, hell, underwater, orbital, low, Auto-Lite
      expect(computeCloudShadowOpacity({ nightIntensity: 1, graphicsQuality: 'high' })).toBe(0);
      expect(computeCloudShadowOpacity({ nightIntensity: 0, isHellMode: true, graphicsQuality: 'high' })).toBe(0);
      expect(computeCloudShadowOpacity({ nightIntensity: 0, isUnderwater: true, graphicsQuality: 'high' })).toBe(0);
      expect(computeCloudShadowOpacity({ nightIntensity: 0, isOrbitalSpace: true, graphicsQuality: 'high' })).toBe(0);
      expect(computeCloudShadowOpacity({ nightIntensity: 0, graphicsQuality: 'low' })).toBe(0);
      expect(computeCloudShadowOpacity({ nightIntensity: 0, graphicsQuality: 'high', isLowSafeMode: true })).toBe(0);

      // NaN safety
      ctrl.update({
        dtSeconds: Number.NaN,
        nightIntensity: Number.NaN,
        twilightPeak: Number.POSITIVE_INFINITY,
        dirX: Number.NaN,
        dirZ: Number.NaN,
        graphicsQuality: 'high',
      });
      expect(Number.isFinite(ctrl.getTime())).toBe(true);
      expect(Number.isFinite(ctrl.getOpacity())).toBe(true);
      expect(Number.isFinite(ctrl.uniforms.uCloudShadowDirX.value)).toBe(true);
      expect(Number.isFinite(ctrl.uniforms.uCloudShadowDirZ.value)).toBe(true);

      expect(buildCloudShadowFragmentGlsl('vWorldPos.xz', 'color.rgb')).toContain('uCloudShadowOpacity');
    });

    it('syncs cloud shadow uniforms cleanly into stylizedWaterShader without freezing violation', () => {
      const mat = createStylizedWaterShaderMaterial({ quality: 'high', isIranShahr: true });
      updateStylizedWaterUniforms(mat, {
        elapsedSeconds: 4.0,
        cloudShadowTime: 12.5,
        cloudShadowOpacity: 0.22,
        cloudShadowDirX: 0.8,
        cloudShadowDirZ: 0.6,
        reducedMotion: false,
      });
      expect(mat.uniforms.uCloudShadowTime.value).toBeCloseTo(12.5, 4);
      expect(mat.uniforms.uCloudShadowOpacity.value).toBeCloseTo(0.22, 4);

      // Reduced motion keeps time frozen
      updateStylizedWaterUniforms(mat, {
        cloudShadowTime: 99,
        reducedMotion: true,
      });
      expect(mat.uniforms.uCloudShadowTime.value).toBeCloseTo(12.5, 4);
      disposeStylizedWaterMaterial(mat);
    });

    it('gates God Rays strictly to daylight/golden hour and zeroes at night/hell/underwater/reducedMotion', () => {
      const noon = computeGodRaysExposure({ sunElevationSin: 0.85, rawNight: 0, twilightPeak: 0 });
      const sunset = computeGodRaysExposure({ sunElevationSin: 0.3, rawNight: 0, twilightPeak: 0.9 });
      expect(noon).toBeGreaterThan(0.1);
      expect(sunset).toBeGreaterThan(noon);
      expect(sunset).toBeLessThanOrEqual(0.36);

      expect(computeGodRaysExposure({ sunElevationSin: -0.1, rawNight: 0 })).toBe(0);
      expect(computeGodRaysExposure({ sunElevationSin: 0.6, rawNight: 1 })).toBe(0);
      expect(computeGodRaysExposure({ sunElevationSin: 0.6, isHellMode: true })).toBe(0);
      expect(computeGodRaysExposure({ sunElevationSin: 0.6, isUnderwater: true })).toBe(0);
      expect(computeGodRaysExposure({ sunElevationSin: 0.6, isOrbitalSpace: true })).toBe(0);
      expect(computeGodRaysExposure({ sunElevationSin: 0.6, prefersReducedMotion: true })).toBe(0);
      expect(computeGodRaysExposure({ sunElevationSin: Number.NaN })).toBe(0);
    });
  });

  describe('3. ZzFX-Inspired Procedural Micro-SFX Engine', () => {
    it('synthesizes finite clamped [-1, 1] samples for all 6 presets and is deterministic', () => {
      const ids = Object.keys(MICRO_SFX_PRESETS) as MicroSfxId[];
      expect(ids.sort()).toEqual([
        'boss_rage',
        'build_thud',
        'coin_chime',
        'combat_hit',
        'level_up',
        'ui_click',
      ]);

      for (const id of ids) {
        const samples = synthesizeZzfxSamples(MICRO_SFX_PRESETS[id], 22050, true);
        expect(samples.length).toBeGreaterThan(50);
        for (let i = 0; i < samples.length; i += 1) {
          expect(Number.isFinite(samples[i])).toBe(true);
          expect(samples[i]).toBeGreaterThanOrEqual(-1);
          expect(samples[i]).toBeLessThanOrEqual(1);
        }
        const again = synthesizeZzfxSamples(MICRO_SFX_PRESETS[id], 22050, true);
        expect(again[10]).toBe(samples[10]);
      }
    });

    it('stays completely silent when muted or without WebAudio context', () => {
      const mockStart = vi.fn();
      const mockCtx = {
        state: 'running',
        sampleRate: 44100,
        destination: {},
        createBuffer: (_c: number, len: number) => ({
          getChannelData: () => new Float32Array(len),
        }),
        createBufferSource: () => ({
          buffer: null,
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: mockStart,
          onended: null,
        }),
        createGain: () => ({
          gain: { value: 1 },
          connect: vi.fn(),
          disconnect: vi.fn(),
        }),
      } as unknown as AudioContext;

      expect(playMicroSfx('ui_click', { audioContext: null, muted: false })).toBe(false);
      expect(playMicroSfx('coin_chime', { audioContext: mockCtx, muted: true })).toBe(false);
      expect(mockStart).not.toHaveBeenCalled();

      expect(playMicroSfx('build_thud', { audioContext: mockCtx, muted: false })).toBe(true);
      expect(mockStart).toHaveBeenCalledTimes(1);
      disposeMicroSfxCache();
    });
  });

  describe('4. Silky Cinematic RTS Camera & Texel-Snapped Shadow Frustum', () => {
    it('documents CSM compatibility cleanly and keeps damping responsive', () => {
      expect(CSM_COMPATIBILITY_REPORT.compatibleWithOnBeforeCompile).toBe(false);
      expect(CSM_COMPATIBILITY_REPORT.strategy).toBe('texel_snapped_camera_following_frustum');

      expect(resolveCameraDampingConfig(false)).toEqual({
        enableDamping: true,
        dampingFactor: RTS_CAMERA_DAMPING_FACTOR,
      });
      expect(resolveCameraDampingConfig(true)).toEqual({
        enableDamping: false,
        dampingFactor: 1.0,
      });
      expect(easeOutCubic(0)).toBe(0);
      expect(easeOutCubic(1)).toBe(1);
      expect(easeOutCubic(0.5)).toBeGreaterThan(0.8);
      expect(easeOutCubic(Number.NaN)).toBe(0);
    });

    it('flies smoothly with easeOutCubic, stays above terrain, handles NaN, and snaps immediately in reducedMotion', () => {
      const state = createCinematicFlightState();
      const target = new THREE.Vector3(0, 10, 0);
      const cam = new THREE.Vector3(80, 100, 80);
      const getGroundY = () => 18;

      // Normal smooth flight
      const started = startCinematicFlightInPlace(
        state,
        target,
        cam,
        400,
        20,
        -300,
        520,
        120,
        -180,
        { prefersReducedMotion: false, getGroundY, oceanLevel: -8.5 },
      );
      expect(started).toBe(true);
      expect(state.active).toBe(true);

      const doneEarly = stepCinematicFlightInPlace(state, 0.1, target, cam, {
        getGroundY,
        oceanLevel: -8.5,
      });
      expect(doneEarly).toBe(false);
      expect(target.x).toBeGreaterThan(0);
      expect(target.x).toBeLessThan(400);
      expect(cam.y).toBeGreaterThanOrEqual(30); // ground clearance enforced

      // Advance until complete
      let done = false;
      for (let i = 0; i < 40 && !done; i += 1) {
        done = stepCinematicFlightInPlace(state, 0.05, target, cam, {
          getGroundY,
          oceanLevel: -8.5,
        });
      }
      expect(done).toBe(true);
      expect(state.active).toBe(false);
      expect(target.x).toBeCloseTo(400, 3);
      expect(target.z).toBeCloseTo(-300, 3);

      // Immediate snap when prefersReducedMotion is true
      const snapStarted = startCinematicFlightInPlace(
        state,
        target,
        cam,
        -250,
        22,
        180,
        -150,
        4, // intentionally below ground -> must be clamped!
        280,
        { prefersReducedMotion: true, getGroundY, oceanLevel: -8.5, minGroundClearance: 14 },
      );
      expect(snapStarted).toBe(false);
      expect(state.active).toBe(false);
      expect(target.x).toBe(-250);
      expect(cam.y).toBeGreaterThanOrEqual(32);

      // NaN safety
      cam.set(Number.NaN, -50, Number.POSITIVE_INFINITY);
      clampCameraAboveGroundInPlace(cam, getGroundY, -8.5, 12);
      expect(Number.isFinite(cam.x)).toBe(true);
      expect(Number.isFinite(cam.y)).toBe(true);
      expect(Number.isFinite(cam.z)).toBe(true);
      expect(cam.y).toBeGreaterThanOrEqual(30);
    });

    it('tightens shadow frustum only on high non-Auto-Lite and snaps target stably to texel grid', () => {
      const highCfg = resolveShadowFrustumConfig({
        graphicsQuality: 'high',
        isLowSafeMode: false,
        shadowMapSize: 2048,
        cameraDistance: 160,
      });
      const medCfg = resolveShadowFrustumConfig({
        graphicsQuality: 'medium',
        isLowSafeMode: false,
        shadowMapSize: 1024,
        cameraDistance: 160,
      });
      const liteCfg = resolveShadowFrustumConfig({
        graphicsQuality: 'high',
        isLowSafeMode: true,
        shadowMapSize: 1024,
        cameraDistance: 160,
      });
      expect(highCfg.useTexelSnappedTightFrustum).toBe(true);
      expect(highCfg.frustumHalfSize).toBeLessThan(medCfg.frustumHalfSize);
      expect(highCfg.texelWorldSize).toBeLessThan(medCfg.texelWorldSize);
      expect(liteCfg.useTexelSnappedTightFrustum).toBe(false);

      const light = new THREE.DirectionalLight('#ffffff', 2);
      const targetObj = new THREE.Object3D();
      const scratch = createTexelSnapScratch();

      // Tiny sub-texel pan must keep shadow target snapped to the exact same texel position
      updateTexelSnappedShadowFrustumInPlace(
        light,
        targetObj,
        10.0,
        0,
        20.0,
        280,
        220,
        190,
        highCfg.shadowMapSize,
        highCfg.frustumHalfSize,
        scratch,
      );
      const snapPosA = targetObj.position.clone();

      updateTexelSnappedShadowFrustumInPlace(
        light,
        targetObj,
        10.0 + highCfg.texelWorldSize * 0.1,
        0,
        20.0 + highCfg.texelWorldSize * 0.08,
        280,
        220,
        190,
        highCfg.shadowMapSize,
        highCfg.frustumHalfSize,
        scratch,
      );
      // Displacement in shadow-map plane (right, up) must be strictly zero for sub-texel pan
      const diff = targetObj.position.clone().sub(snapPosA);
      const fwd = new THREE.Vector3(280, 220, 190).normalize();
      const right = new THREE.Vector3(0, 1, 0).cross(fwd).normalize();
      const up = fwd.clone().cross(right).normalize();
      expect(Math.abs(diff.dot(right))).toBeLessThan(0.0001);
      expect(Math.abs(diff.dot(up))).toBeLessThan(0.0001);
      expect(light.shadow.camera.right).toBeCloseTo(highCfg.frustumHalfSize, 3);

      // NaN guard
      const ok = updateTexelSnappedShadowFrustumInPlace(
        light,
        targetObj,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NaN,
        Number.NaN,
        200,
        Number.NaN,
        2048,
        240,
        scratch,
      );
      expect(ok).toBe(true);
      expect(Number.isFinite(targetObj.position.x)).toBe(true);
      expect(Number.isFinite(light.position.y)).toBe(true);
    });
  });
});
