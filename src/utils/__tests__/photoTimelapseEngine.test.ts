import { describe, expect, it } from 'vitest';
import {
  CAMERA_PRESETS,
  MAX_TIMELAPSE_FRAMES,
  PHOTO_FILTERS,
  adjustPhotoLighting,
  advanceTimelapseTick,
  buildCombinedCssFilter,
  captureTimelapseFrame,
  createInitialPhotoTimelapseState,
  evaluatePhotoTimelapseSummary,
  selectCameraPreset,
  selectPhotoFilter,
  setTimelapsePlaybackSpeed,
  stepTimelapsePlayback,
  toggleAutoTimelapseRecord,
  togglePhotoMode,
  toggleTimelapsePlayback,
  type CameraPresetId,
  type PhotoFilterId,
  type TimelapseSpeedMs,
} from '../photoTimelapseEngine';

describe('photoTimelapseEngine', () => {
  it('initializes default state and exposes 6 bilingual filters and 4 bilingual camera presets', () => {
    const state = createInitialPhotoTimelapseState();

    expect(state.photoModeActive).toBe(false);
    expect(state.activeFilterId).toBe('none');
    expect(state.activeCameraPreset).toBe('orbital_wide');
    expect(state.exposurePercent).toBe(100);
    expect(state.bloomIntensity).toBe(35);
    expect(state.autoRecordEnabled).toBe(true);
    expect(state.autoRecordIntervalYears).toBe(2);
    expect(state.playbackActive).toBe(false);
    expect(state.playbackIndex).toBe(0);
    expect(state.playbackSpeedMs).toBe(500);
    expect(state.frames).toEqual([]);
    expect(state.totalSnapshotsTaken).toBe(0);

    expect(PHOTO_FILTERS).toHaveLength(6);
    for (const filter of PHOTO_FILTERS) {
      expect(filter.nameFa.length).toBeGreaterThan(0);
      expect(filter.nameEn.length).toBeGreaterThan(0);
      expect(filter.vignetteOpacity).toBeGreaterThanOrEqual(0);
      expect(filter.vignetteOpacity).toBeLessThanOrEqual(0.7);
    }

    expect(CAMERA_PRESETS).toHaveLength(4);
    for (const preset of CAMERA_PRESETS) {
      expect(preset.nameFa.length).toBeGreaterThan(0);
      expect(preset.nameEn.length).toBeGreaterThan(0);
      expect(preset.fov).toBeGreaterThan(0);
      expect(preset.distanceMultiplier).toBeGreaterThan(0);
    }
  });

  it('toggles HUD-free photo mode immutably and respects forceValue', () => {
    const initial = createInitialPhotoTimelapseState();

    const toggledOn = togglePhotoMode(initial);
    expect(toggledOn.photoModeActive).toBe(true);
    expect(initial.photoModeActive).toBe(false);

    const forcedOn = togglePhotoMode(toggledOn, true);
    expect(forcedOn.photoModeActive).toBe(true);

    const forcedOff = togglePhotoMode(forcedOn, false);
    expect(forcedOff.photoModeActive).toBe(false);
  });

  it('selects valid optical filters and camera presets while rejecting unknown IDs', () => {
    const initial = createInitialPhotoTimelapseState();

    const filterResult = selectPhotoFilter(initial, 'cinematic_gold');
    expect(filterResult.success).toBe(true);
    expect(filterResult.filter?.id).toBe('cinematic_gold');
    expect(filterResult.updatedState.activeFilterId).toBe('cinematic_gold');

    const badFilter = selectPhotoFilter(
      filterResult.updatedState,
      'invalid_filter' as PhotoFilterId,
    );
    expect(badFilter.success).toBe(false);
    expect(badFilter.filter).toBeNull();
    expect(badFilter.updatedState.activeFilterId).toBe('cinematic_gold');

    const presetResult = selectCameraPreset(
      filterResult.updatedState,
      'polar_crown',
    );
    expect(presetResult.success).toBe(true);
    expect(presetResult.preset?.id).toBe('polar_crown');
    expect(presetResult.updatedState.activeCameraPreset).toBe('polar_crown');

    const badPreset = selectCameraPreset(
      presetResult.updatedState,
      'unknown_cam' as CameraPresetId,
    );
    expect(badPreset.success).toBe(false);
    expect(badPreset.preset).toBeNull();
    expect(badPreset.updatedState.activeCameraPreset).toBe('polar_crown');
  });

  it('clamps exposure (50..150) and bloom (0..100) lighting adjustments', () => {
    const initial = createInitialPhotoTimelapseState();

    const clampedHigh = adjustPhotoLighting(initial, {
      exposurePercent: 300,
      bloomIntensity: 250,
    });
    expect(clampedHigh.exposurePercent).toBe(150);
    expect(clampedHigh.bloomIntensity).toBe(100);

    const clampedLow = adjustPhotoLighting(clampedHigh, {
      exposurePercent: -20,
      bloomIntensity: -50,
    });
    expect(clampedLow.exposurePercent).toBe(50);
    expect(clampedLow.bloomIntensity).toBe(0);

    const partialUpdate = adjustPhotoLighting(clampedLow, {
      exposurePercent: 120,
    });
    expect(partialUpdate.exposurePercent).toBe(120);
    expect(partialUpdate.bloomIntensity).toBe(0);
  });

  it('builds combined CSS filter string and returns none only at baseline natural settings', () => {
    const base = adjustPhotoLighting(createInitialPhotoTimelapseState(), {
      exposurePercent: 100,
      bloomIntensity: 0,
    });
    expect(buildCombinedCssFilter(base)).toBe('none');

    const withExposure = adjustPhotoLighting(base, { exposurePercent: 125 });
    const exposureFilter = buildCombinedCssFilter(withExposure);
    expect(exposureFilter).toContain('brightness(1.25)');
    expect(exposureFilter).not.toBe('none');

    const withPresetAndBloom = adjustPhotoLighting(
      selectPhotoFilter(base, 'astral_noir').updatedState,
      { exposurePercent: 90, bloomIntensity: 50 },
    );
    const combined = buildCombinedCssFilter(withPresetAndBloom);
    expect(combined).toContain('grayscale(0.85)');
    expect(combined).toContain('brightness(0.90)');
    expect(combined).toContain('saturate(');
  });

  it('captures frames deterministically and preserves Day-1 origin frame across the 60-frame cap', () => {
    let state = createInitialPhotoTimelapseState();

    const first = captureTimelapseFrame(state, {
      year: 1,
      population: 120,
      empirePower: 40,
      labelFa: 'سپیده‌دم تکوین',
      labelEn: 'Genesis Dawn',
      capturedManual: false,
    });
    state = first.updatedState;
    expect(first.capturedFrame.id).toBe('frame_1_y1');
    expect(first.capturedFrame.labelFa).toBe('سپیده‌دم تکوین');
    expect(state.frames).toHaveLength(1);
    expect(state.playbackIndex).toBe(0);

    for (let i = 2; i <= 65; i += 1) {
      const next = captureTimelapseFrame(state, {
        year: i,
        population: 100 * i,
        empirePower: 25 * i,
      });
      state = next.updatedState;
    }

    expect(state.totalSnapshotsTaken).toBe(65);
    expect(state.frames).toHaveLength(MAX_TIMELAPSE_FRAMES);
    expect(state.frames[0].id).toBe('frame_1_y1');
    expect(state.frames[0].year).toBe(1);
    expect(state.frames[1].year).toBe(7);
    expect(state.frames[state.frames.length - 1].year).toBe(65);
    expect(state.playbackIndex).toBe(MAX_TIMELAPSE_FRAMES - 1);
  });

  it('records Day-1 frame and interval-based frames automatically in advanceTimelapseTick', () => {
    let state = createInitialPhotoTimelapseState();

    const tick1 = advanceTimelapseTick(state, {
      year: 1,
      population: 50,
      empirePower: 10,
    });
    expect(tick1.recordedFrame).not.toBeNull();
    expect(tick1.recordedFrame?.year).toBe(1);
    expect(tick1.recordedFrame?.capturedManual).toBe(false);
    state = tick1.updatedState;

    const tick2 = advanceTimelapseTick(state, {
      year: 2,
      population: 80,
      empirePower: 20,
    });
    expect(tick2.recordedFrame?.year).toBe(2);
    state = tick2.updatedState;

    const tick3 = advanceTimelapseTick(state, {
      year: 3,
      population: 110,
      empirePower: 30,
    });
    expect(tick3.recordedFrame).toBeNull();
    state = tick3.updatedState;

    const tick4 = advanceTimelapseTick(state, {
      year: 4,
      population: 150,
      empirePower: 45,
    });
    expect(tick4.recordedFrame?.year).toBe(4);
    expect(tick4.summary.spanYears).toBe(3);
    state = tick4.updatedState;

    const disabledAuto = toggleAutoTimelapseRecord(state);
    expect(disabledAuto.autoRecordEnabled).toBe(false);
    const tick6 = advanceTimelapseTick(disabledAuto, {
      year: 6,
      population: 220,
      empirePower: 80,
    });
    expect(tick6.recordedFrame).toBeNull();

    const intervalUpdated = toggleAutoTimelapseRecord(state, 5);
    expect(intervalUpdated.autoRecordIntervalYears).toBe(5);
  });

  it('enforces >= 2 frames for timelapse playback toggle and validates playback speed', () => {
    let state = createInitialPhotoTimelapseState();
    expect(toggleTimelapsePlayback(state).playbackActive).toBe(false);

    state = captureTimelapseFrame(state, {
      year: 1,
      population: 100,
      empirePower: 20,
    }).updatedState;
    expect(toggleTimelapsePlayback(state).playbackActive).toBe(false);

    state = captureTimelapseFrame(state, {
      year: 5,
      population: 300,
      empirePower: 90,
    }).updatedState;
    const playing = toggleTimelapsePlayback(state);
    expect(playing.playbackActive).toBe(true);

    const paused = toggleTimelapsePlayback(playing);
    expect(paused.playbackActive).toBe(false);

    const fast = setTimelapsePlaybackSpeed(paused, 250);
    expect(fast.playbackSpeedMs).toBe(250);

    const invalidSpeed = setTimelapsePlaybackSpeed(
      fast,
      999 as TimelapseSpeedMs,
    );
    expect(invalidSpeed.playbackSpeedMs).toBe(250);
  });

  it('steps timelapse playback next, prev, and reset with clean wrap-around', () => {
    let state = createInitialPhotoTimelapseState();

    const emptyStep = stepTimelapsePlayback(state, 'next');
    expect(emptyStep.playbackIndex).toBe(0);
    expect(emptyStep.playbackActive).toBe(false);

    for (const year of [1, 4, 8]) {
      state = captureTimelapseFrame(state, {
        year,
        population: year * 100,
        empirePower: year * 25,
      }).updatedState;
    }

    expect(state.playbackIndex).toBe(2);

    const wrappedNext = stepTimelapsePlayback(state, 'next');
    expect(wrappedNext.playbackIndex).toBe(0);

    const wrappedPrev = stepTimelapsePlayback(wrappedNext, 'prev');
    expect(wrappedPrev.playbackIndex).toBe(2);

    const resetState = stepTimelapsePlayback(wrappedPrev, 'reset');
    expect(resetState.playbackIndex).toBe(0);
  });

  it('guards against NaN, Infinity, negative, and empty inputs cleanly', () => {
    const initial = createInitialPhotoTimelapseState();

    const guardedLighting = adjustPhotoLighting(initial, {
      exposurePercent: Number.NaN,
      bloomIntensity: Number.POSITIVE_INFINITY,
    });
    expect(guardedLighting.exposurePercent).toBe(100);
    expect(guardedLighting.bloomIntensity).toBe(35);

    const guardedCapture = captureTimelapseFrame(guardedLighting, {
      year: Number.NaN,
      population: -500,
      empirePower: Number.POSITIVE_INFINITY,
      labelFa: '   ',
      labelEn: '',
    });
    expect(guardedCapture.capturedFrame.year).toBe(0);
    expect(guardedCapture.capturedFrame.population).toBe(0);
    expect(guardedCapture.capturedFrame.empirePower).toBe(0);
    expect(guardedCapture.capturedFrame.labelFa).toBe('ثبت سال 0');
    expect(guardedCapture.capturedFrame.labelEn).toBe('Year 0 Snapshot');

    const summary = evaluatePhotoTimelapseSummary(guardedCapture.updatedState);
    expect(summary.totalFrames).toBe(1);
    expect(summary.earliestYear).toBe(0);
    expect(summary.latestYear).toBe(0);
    expect(summary.spanYears).toBe(0);
    expect(summary.canPlayTimelapse).toBe(false);
    expect(Number.isFinite(summary.spanYears)).toBe(true);
  });
});
