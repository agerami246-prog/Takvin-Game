import { describe, expect, it } from 'vitest';
import {
  buildZenScreenshotFilename,
  createTerraformingZenCameraState,
  createTerraformingZenCameraStepOutput,
  DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG,
  deserializeTerraformingZenCameraState,
  disposeTerraformingZenCameraState,
  enterTerraformingZenMode,
  exitTerraformingZenMode,
  notifyZenCameraUserInteractionEnd,
  notifyZenCameraUserInteractionStart,
  serializeTerraformingZenCameraState,
  stepTerraformingZenCameraInPlace,
  syncZenCameraFromCurrentPoseInPlace,
  TERRAFORMING_ZEN_CAMERA_SCHEMA_VERSION,
  toggleZenCameraOrbitPause,
  updateZenCameraViewportProfile,
} from '../terraformingZenCameraEngine';

describe('terraformingZenCameraEngine (Phase 46)', () => {
  it('initializes with schemaVersion 2, desktop defaults, and HUD visible', () => {
    const state = createTerraformingZenCameraState();
    const out = createTerraformingZenCameraStepOutput();

    expect(state.schemaVersion).toBe(TERRAFORMING_ZEN_CAMERA_SCHEMA_VERSION);
    expect(state.schemaVersion).toBe(2);
    expect(state.isZenActive).toBe(false);
    expect(state.orbitStatus).toBe('idle');
    expect(state.baseFov).toBe(DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.desktopBaseFov);

    const res = stepTerraformingZenCameraInPlace(state, 0.016, false, out);
    expect(res).toBe(out); // zero-allocation same output reference
    expect(out.hudVisible).toBe(true);
    expect(out.shouldApplyCameraPose).toBe(false);
    expect(out.shouldApplyFov).toBe(false);
  });

  it('captures current camera pose on Zen entry without jumping and glides smoothly in orbit', () => {
    const state = createTerraformingZenCameraState();
    const out = createTerraformingZenCameraStepOutput();

    const status = enterTerraformingZenMode(state, {
      prefersReducedMotion: false,
      cameraX: 19,
      cameraY: 15.5,
      cameraZ: 13,
      targetX: 2.2,
      targetY: 2.2,
      targetZ: 0.8,
      currentFov: 40,
    });

    expect(status).toBe('orbiting');
    expect(state.isZenActive).toBe(true);

    // Step with dt=0 should reproduce the exact initial position (zero snap on entry)
    stepTerraformingZenCameraInPlace(state, 0, false, out);
    expect(out.hudVisible).toBe(false);
    expect(out.shouldApplyCameraPose).toBe(true);
    expect(out.cameraX).toBeCloseTo(19, 3);
    expect(out.cameraY).toBeCloseTo(15.5, 3);
    expect(out.cameraZ).toBeCloseTo(13, 3);

    const startAzimuth = state.azimuthRad;
    for (let i = 0; i < 60; i += 1) {
      stepTerraformingZenCameraInPlace(state, 0.016, false, out);
    }

    expect(state.azimuthRad).not.toBeCloseTo(startAzimuth, 3);
    expect(out.fov).toBeLessThan(40);
    expect(out.fov).toBeGreaterThanOrEqual(DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.desktopZenFov);
    expect(Number.isFinite(out.cameraX)).toBe(true);
    expect(Number.isFinite(out.cameraY)).toBe(true);
    expect(Number.isFinite(out.cameraZ)).toBe(true);
  });

  it('is strictly deterministic across identical stepping sequences', () => {
    const stateA = createTerraformingZenCameraState();
    const stateB = createTerraformingZenCameraState();
    const outA = createTerraformingZenCameraStepOutput();
    const outB = createTerraformingZenCameraStepOutput();

    const entryOpts = {
      prefersReducedMotion: false,
      cameraX: 18,
      cameraY: 14,
      cameraZ: 12,
      targetX: 2.2,
      targetY: 2.2,
      targetZ: 0.8,
      currentFov: 40,
    };

    enterTerraformingZenMode(stateA, entryOpts);
    enterTerraformingZenMode(stateB, entryOpts);

    for (let i = 0; i < 120; i += 1) {
      stepTerraformingZenCameraInPlace(stateA, 0.016, false, outA);
      stepTerraformingZenCameraInPlace(stateB, 0.016, false, outB);
    }

    expect(outA).toEqual(outB);
    expect(stateA.azimuthRad).toBe(stateB.azimuthRad);
    expect(stateA.polarRad).toBe(stateB.polarRad);
    expect(stateA.radius).toBe(stateB.radius);
  });

  it('strictly halts automatic orbital camera movement when prefersReducedMotion is active', () => {
    const state = createTerraformingZenCameraState();
    const out = createTerraformingZenCameraStepOutput();

    const status = enterTerraformingZenMode(state, {
      prefersReducedMotion: true,
      cameraX: 19,
      cameraY: 15.5,
      cameraZ: 13,
      targetX: 2.2,
      targetY: 2.2,
      targetZ: 0.8,
      currentFov: 40,
    });

    expect(status).toBe('reduced_motion_static');
    const azimuthBefore = state.azimuthRad;

    for (let i = 0; i < 60; i += 1) {
      stepTerraformingZenCameraInPlace(state, 0.016, true, out);
      expect(out.shouldApplyCameraPose).toBe(false);
      expect(out.hudVisible).toBe(false);
      expect(out.orbitStatus).toBe('reduced_motion_static');
    }

    expect(state.azimuthRad).toBe(azimuthBefore);
    expect(toggleZenCameraOrbitPause(state, true)).toBe('reduced_motion_static');
  });

  it('yields immediately when user starts dragging and resumes cleanly from the new pose', () => {
    const state = createTerraformingZenCameraState();
    const out = createTerraformingZenCameraStepOutput();

    enterTerraformingZenMode(state, {
      prefersReducedMotion: false,
      cameraX: 19,
      cameraY: 15.5,
      cameraZ: 13,
      targetX: 2.2,
      targetY: 2.2,
      targetZ: 0.8,
      currentFov: 40,
    });

    const didPause = notifyZenCameraUserInteractionStart(state);
    expect(didPause).toBe(true);
    expect(state.orbitStatus).toBe('user_paused');

    stepTerraformingZenCameraInPlace(state, 0.016, false, out);
    expect(out.shouldApplyCameraPose).toBe(false);
    expect(out.hudVisible).toBe(false);

    // User finishes rotating to the opposite side
    notifyZenCameraUserInteractionEnd(state, -16, 12, -14, 2.2, 2.2, 0.8);
    expect(state.isPointerInteracting).toBe(false);
    expect(state.isUserPaused).toBe(true);

    // Resume via toggle button
    expect(toggleZenCameraOrbitPause(state, false)).toBe('orbiting');
    stepTerraformingZenCameraInPlace(state, 0, false, out);
    expect(out.shouldApplyCameraPose).toBe(true);
    expect(out.cameraX).toBeCloseTo(-16, 2);
    expect(out.cameraY).toBeCloseTo(12, 2);
    expect(out.cameraZ).toBeCloseTo(-14, 2);
  });

  it('smoothly restores base FOV on exit and settles to idle', () => {
    const state = createTerraformingZenCameraState();
    const out = createTerraformingZenCameraStepOutput();

    enterTerraformingZenMode(state, { prefersReducedMotion: false, currentFov: 40 });
    for (let i = 0; i < 100; i += 1) {
      stepTerraformingZenCameraInPlace(state, 0.016, false, out);
    }
    expect(state.currentFov).toBeLessThan(38);

    const exitStatus = exitTerraformingZenMode(state, false);
    expect(exitStatus).toBe('exiting');
    expect(state.isZenActive).toBe(false);

    for (let i = 0; i < 150; i += 1) {
      stepTerraformingZenCameraInPlace(state, 0.016, false, out);
    }

    expect(state.orbitStatus).toBe('idle');
    expect(state.currentFov).toBeCloseTo(DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.desktopBaseFov, 2);
    expect(out.hudVisible).toBe(true);
  });

  it('sanitizes non-finite (NaN, Infinity, negative) inputs without corrupting transforms', () => {
    const state = createTerraformingZenCameraState({
      orbitSpeedScale: Number.NaN,
      config: {
        desktopBaseFov: Number.POSITIVE_INFINITY,
        minDistance: Number.NEGATIVE_INFINITY,
        maxDistance: Number.NaN,
      },
    });
    const out = createTerraformingZenCameraStepOutput();

    enterTerraformingZenMode(state, {
      prefersReducedMotion: false,
      cameraX: Number.NaN,
      cameraY: Number.POSITIVE_INFINITY,
      cameraZ: Number.NEGATIVE_INFINITY,
      targetX: Number.NaN,
      targetY: Number.NaN,
      targetZ: Number.NaN,
      currentFov: Number.NaN,
    });

    syncZenCameraFromCurrentPoseInPlace(
      state,
      Number.NaN,
      Number.NaN,
      Number.NaN,
      Number.NaN,
      Number.NaN,
      Number.NaN,
    );

    stepTerraformingZenCameraInPlace(state, Number.NaN, false, out);
    stepTerraformingZenCameraInPlace(state, -5, false, out);
    stepTerraformingZenCameraInPlace(state, Number.POSITIVE_INFINITY, false, out);

    expect(Number.isFinite(out.cameraX)).toBe(true);
    expect(Number.isFinite(out.cameraY)).toBe(true);
    expect(Number.isFinite(out.cameraZ)).toBe(true);
    expect(Number.isFinite(out.targetX)).toBe(true);
    expect(Number.isFinite(out.targetY)).toBe(true);
    expect(Number.isFinite(out.targetZ)).toBe(true);
    expect(Number.isFinite(out.fov)).toBe(true);
    expect(state.polarRad).toBeGreaterThanOrEqual(state.minPolarRad);
    expect(state.polarRad).toBeLessThanOrEqual(state.maxPolarRad);
    expect(state.radius).toBeGreaterThanOrEqual(state.minDistance);
    expect(state.radius).toBeLessThanOrEqual(state.maxDistance);
  });

  it('updates viewport profile cleanly between compact mobile and desktop', () => {
    const state = createTerraformingZenCameraState({ isCompactViewport: false });
    expect(state.baseFov).toBe(40);

    updateZenCameraViewportProfile(state, true);
    expect(state.isCompactViewport).toBe(true);
    expect(state.baseFov).toBe(50);
    expect(state.zenFov).toBe(45.5);
    expect(state.baseTargetX).toBe(3.2);
  });

  it('builds deterministic PNG filenames for screenshots', () => {
    const ts = Date.UTC(2026, 11, 15, 9, 5, 3);
    expect(buildZenScreenshotFilename('pink_orange_sunset', ts)).toBe(
      'takvin-pink_orange_sunset-20261215-090503.png',
    );
    expect(buildZenScreenshotFilename('deep_night', ts)).toBe(
      'takvin-deep_night-20261215-090503.png',
    );
    expect(buildZenScreenshotFilename('unknown_stage', ts)).toBe(
      'takvin-valley-20261215-090503.png',
    );
  });

  it('preserves schemaVersion 2 serialization and safely rejects malformed snapshots', () => {
    const state = createTerraformingZenCameraState({
      orbitSpeedScale: 1.35,
      preferAutoOrbitInZen: false,
    });
    const snap = serializeTerraformingZenCameraState(state);
    expect(snap).toEqual({
      schemaVersion: 2,
      orbitSpeedScale: 1.35,
      preferAutoOrbitInZen: false,
    });

    const restored = deserializeTerraformingZenCameraState(snap);
    expect(restored.schemaVersion).toBe(2);
    expect(restored.orbitSpeedScale).toBe(1.35);
    expect(restored.preferAutoOrbitInZen).toBe(false);

    // Malformed / legacy version falls back cleanly
    const fallback = deserializeTerraformingZenCameraState({
      schemaVersion: 1,
      orbitSpeedScale: 99,
      preferAutoOrbitInZen: false,
    });
    expect(fallback.schemaVersion).toBe(2);
    expect(fallback.orbitSpeedScale).toBe(1);
    expect(fallback.preferAutoOrbitInZen).toBe(true);
  });

  it('disposes deterministically and ignores subsequent steps', () => {
    const state = createTerraformingZenCameraState();
    const out = createTerraformingZenCameraStepOutput();

    enterTerraformingZenMode(state, { prefersReducedMotion: false });
    disposeTerraformingZenCameraState(state);

    expect(state.disposed).toBe(true);
    expect(state.isZenActive).toBe(false);
    expect(state.orbitStatus).toBe('idle');

    stepTerraformingZenCameraInPlace(state, 0.016, false, out);
    expect(out.shouldApplyCameraPose).toBe(false);
    expect(out.shouldApplyFov).toBe(false);
    expect(out.hudVisible).toBe(true);
  });
});
