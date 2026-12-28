import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createLivingTerrainGrid } from '../livingTerrainGridEngine';
import {
  compressLivingTerrainGrid,
  decompressLivingTerrainGrid,
} from '../livingTerrainStorageEngine';
import {
  createLivingAtmosphereState,
  disposeLivingAtmosphereResources,
} from '../livingAtmosphereLightingEngine';
import {
  applyDayNightPaletteToAtmosphere,
  createDayNightPaletteSnapshot,
  createLivingDayNightPaletteState,
  createSampledDayNightPalette,
  DAY_NIGHT_PALETTE_SCHEMA_VERSION,
  DAY_NIGHT_STAGE_ORDER,
  DAY_NIGHT_STAGES,
  disposeLivingDayNightPaletteState,
  formatHourOfDayFa,
  getDayNightStageSpec,
  isDayNightStageId,
  MAX_NIGHT_STARS,
  normalizeHourOfDay,
  resetLivingDayNightPaletteState,
  resolveDayNightStageForHour,
  restoreDayNightPaletteSnapshot,
  sampleDayNightPaletteInPlace,
  sampleLivingDayNightPaletteSummary,
  sanitizeDayNightStageId,
  setDayNightAutoCycle,
  setDayNightStage,
  setDayNightTargetHour,
  stepLivingDayNightPalette,
  writeNightStarMatrices,
} from '../livingDayNightPaletteEngine';
import { createNightStarGeometry } from '../../components/LivingAtmosphereLighting3D';

describe('livingDayNightPaletteEngine (Phase 37)', () => {
  it('validates and sanitizes 24h stage IDs with Persian labels and formatted time', () => {
    expect(DAY_NIGHT_STAGE_ORDER).toEqual([
      'warm_day',
      'pink_orange_sunset',
      'violet_twilight',
      'deep_night',
    ]);
    expect(isDayNightStageId('warm_day')).toBe(true);
    expect(isDayNightStageId('pink_orange_sunset')).toBe(true);
    expect(isDayNightStageId('violet_twilight')).toBe(true);
    expect(isDayNightStageId('deep_night')).toBe(true);
    expect(isDayNightStageId('neon_eclipse')).toBe(false);

    expect(sanitizeDayNightStageId(' VIOLET_TWILIGHT ')).toBe('violet_twilight');
    expect(sanitizeDayNightStageId(null)).toBe('pink_orange_sunset');
    expect(sanitizeDayNightStageId(undefined, 'deep_night')).toBe('deep_night');

    expect(getDayNightStageSpec('warm_day').labelFa).toBe('روز آفتابی گرم');
    expect(getDayNightStageSpec('pink_orange_sunset').labelFa).toBe('غروب صورتی‌نارنجی');
    expect(getDayNightStageSpec('violet_twilight').labelFa).toBe('گرگ‌ومیش بنفش');
    expect(getDayNightStageSpec('deep_night').labelFa).toBe('شب آبی عمیق');

    expect(normalizeHourOfDay(25.5)).toBeCloseTo(1.5, 5);
    expect(normalizeHourOfDay(-2)).toBeCloseTo(22, 5);
    expect(normalizeHourOfDay(Number.NaN, 12)).toBeCloseTo(12, 5);

    expect(formatHourOfDayFa(17.75)).toBe('۱۷:۴۵');
    expect(formatHourOfDayFa(0)).toBe('۰۰:۰۰');
    expect(resolveDayNightStageForHour(12.25)).toBe('warm_day');
    expect(resolveDayNightStageForHour(17.75)).toBe('pink_orange_sunset');
    expect(resolveDayNightStageForHour(19.5)).toBe('violet_twilight');
    expect(resolveDayNightStageForHour(23.0)).toBe('deep_night');
  });

  it('transitions smoothly across warm day, pink-orange sunset, purple twilight, and deep blue night', () => {
    const out = createSampledDayNightPalette();

    // 1. Warm sunny day (12:15)
    sampleDayNightPaletteInPlace(12.25, out);
    expect(out.stageId).toBe('warm_day');
    expect(out.keyLightRgb[0]).toBeGreaterThan(0.95);
    expect(out.starVisibility01).toBe(0);
    expect(out.fireflyGlow01).toBe(0);
    expect(out.windowWarmGlow01).toBe(0);
    const dayKeyIntensity = out.keyLightIntensity;
    const daySunElev = out.sunElevationDeg;

    // 2. Pink-orange sunset (17:45)
    sampleDayNightPaletteInPlace(17.75, out);
    expect(out.stageId).toBe('pink_orange_sunset');
    expect(out.skyRgb[0]).toBeGreaterThan(out.skyRgb[1]);
    expect(out.skyRgb[2]).toBeGreaterThan(out.skyRgb[1]); // pink/rose component over green
    expect(out.keyLightRgb[0]).toBeGreaterThan(out.keyLightRgb[2]); // warm orange-amber sun
    expect(out.sunElevationDeg).toBeLessThan(daySunElev);
    expect(out.windowWarmGlow01).toBeGreaterThan(0.5);

    // 3. Purple twilight (19:30)
    sampleDayNightPaletteInPlace(19.5, out);
    expect(out.stageId).toBe('violet_twilight');
    expect(out.skyRgb[2]).toBeGreaterThan(out.skyRgb[0]); // blue-violet dominance
    expect(out.skyRgb[0]).toBeGreaterThan(out.skyRgb[1]); // purple-magenta over green
    expect(out.starVisibility01).toBeGreaterThan(0.6);
    expect(out.fireflyGlow01).toBeGreaterThan(0.8);
    expect(out.windowWarmGlow01).toBeGreaterThan(0.85);

    // 4. Deep blue night (23:00)
    sampleDayNightPaletteInPlace(23.0, out);
    expect(out.stageId).toBe('deep_night');
    expect(out.skyRgb[2]).toBeGreaterThan(out.skyRgb[1]);
    expect(out.skyRgb[1]).toBeGreaterThan(out.skyRgb[0]); // pure deep sapphire blue
    expect(out.starVisibility01).toBeGreaterThan(0.95);
    expect(out.fireflyGlow01).toBeGreaterThan(0.95);
    expect(out.windowWarmGlow01).toBe(1);
    expect(out.keyLightIntensity).toBeLessThan(dayKeyIntensity);
  });

  it('maintains smooth midnight wrap-around continuity and shortest-path hour damping', () => {
    const preMidnight = createSampledDayNightPalette();
    const postMidnight = createSampledDayNightPalette();

    sampleDayNightPaletteInPlace(23.95, preMidnight);
    sampleDayNightPaletteInPlace(0.05, postMidnight);

    for (let c = 0; c < 3; c += 1) {
      expect(Math.abs(preMidnight.skyRgb[c] - postMidnight.skyRgb[c])).toBeLessThan(0.03);
      expect(Math.abs(preMidnight.fogRgb[c] - postMidnight.fogRgb[c])).toBeLessThan(0.03);
    }

    // Shortest path from 23:00 to 01:00 goes forward through midnight, not backward through noon
    const grid = createLivingTerrainGrid({ width: 12, height: 12 });
    const state = createLivingDayNightPaletteState(23.0);
    setDayNightTargetHour(state, 1.0);
    stepLivingDayNightPalette(grid, state, 0.15);
    expect(state.hourOfDay > 23.0 || state.hourOfDay < 1.05).toBe(true);
    expect(state.palette.stageId).toBe('deep_night');
  });

  it('syncs cleanly into LivingAtmosphereState and writes deterministic star matrices', () => {
    const grid = createLivingTerrainGrid({ width: 16, height: 16 });

    const atmoA = createLivingAtmosphereState(grid, 'golden_day');
    const atmoB = createLivingAtmosphereState(grid, 'golden_day');
    const dnA = createLivingDayNightPaletteState('warm_day');
    const dnB = createLivingDayNightPaletteState('warm_day');

    setDayNightStage(dnA, 'violet_twilight');
    setDayNightStage(dnB, 'violet_twilight');

    for (let i = 0; i < 40; i += 1) {
      stepLivingDayNightPalette(grid, dnA, 0.06, { atmosphere: atmoA });
      stepLivingDayNightPalette(grid, dnB, 0.06, { atmosphere: atmoB });
    }

    expect(dnA.palette.stageId).toBe('violet_twilight');
    expect(dnA.activeStarCount).toBeGreaterThan(10);
    expect(atmoA.skyRgb[2]).toBeGreaterThan(atmoA.skyRgb[1]);
    expect(atmoA.fireflyGlow01).toBeGreaterThan(0.5);

    const starsA = new Float32Array(MAX_NIGHT_STARS * 16);
    const starsB = new Float32Array(MAX_NIGHT_STARS * 16);
    const countA = writeNightStarMatrices(dnA, starsA);
    const countB = writeNightStarMatrices(dnB, starsB);

    expect(countA).toBe(countB);
    expect(countA).toBeGreaterThan(0);
    expect(Array.from(starsA)).toEqual(Array.from(starsB));

    // Direct projection helper works deterministically
    applyDayNightPaletteToAtmosphere(atmoA, dnA.palette, 1);
    expect(atmoA.skyRgb[0]).toBeCloseTo(dnA.palette.skyRgb[0], 5);
  });

  it('honors prefersReducedMotion and advances autoCycle smoothly when enabled', () => {
    const grid = createLivingTerrainGrid({ width: 12, height: 12 });
    const cycleState = createLivingDayNightPaletteState('warm_day');
    setDayNightAutoCycle(cycleState, true);

    const startHour = cycleState.hourOfDay;
    for (let i = 0; i < 40; i += 1) {
      stepLivingDayNightPalette(grid, cycleState, 0.15);
    }
    expect(cycleState.hourOfDay).not.toBe(startHour);

    // Reduced motion snaps stage immediately and keeps autoCycle paused
    const reducedState = createLivingDayNightPaletteState('deep_night');
    setDayNightAutoCycle(reducedState, true);
    const hourSnapshot = reducedState.hourOfDay;
    for (let i = 0; i < 15; i += 1) {
      stepLivingDayNightPalette(grid, reducedState, 0.1, { prefersReducedMotion: true });
    }
    expect(reducedState.hourOfDay).toBe(hourSnapshot);

    setDayNightStage(reducedState, 'pink_orange_sunset', { immediate: false });
    stepLivingDayNightPalette(grid, reducedState, 0.05, { prefersReducedMotion: true });
    expect(reducedState.hourOfDay).toBeCloseTo(
      DAY_NIGHT_STAGES.pink_orange_sunset.anchorHour,
      4,
    );

    const starMatrices = new Float32Array(MAX_NIGHT_STARS * 16);
    setDayNightStage(reducedState, 'deep_night', { immediate: true });
    const starCount = writeNightStarMatrices(reducedState, starMatrices, {
      prefersReducedMotion: true,
    });
    expect(starCount).toBeGreaterThan(0);
    for (let i = 0; i < starCount * 16; i += 1) {
      expect(Number.isFinite(starMatrices[i])).toBe(true);
    }
  });

  it('guards non-finite deltas, undersized buffers, and null summaries', () => {
    const grid = createLivingTerrainGrid({ width: 12, height: 12 });
    const state = createLivingDayNightPaletteState('deep_night');

    expect(stepLivingDayNightPalette(grid, state, Number.NaN)).toBe(false);
    expect(stepLivingDayNightPalette(grid, state, -0.2)).toBe(false);
    expect(stepLivingDayNightPalette(grid, state, 0)).toBe(false);
    expect(stepLivingDayNightPalette(grid, state, Number.POSITIVE_INFINITY)).toBe(false);

    expect(writeNightStarMatrices(state, new Float32Array(8))).toBe(0);
    expect(sampleLivingDayNightPaletteSummary(null).stageId).toBe('pink_orange_sunset');
  });

  it('preserves schemaVersion 2 snapshots with safe defaults and disposes Three.js resources', () => {
    const grid = createLivingTerrainGrid({ width: 12, height: 12 });
    const state = createLivingDayNightPaletteState('violet_twilight');
    setDayNightAutoCycle(state, true);
    state.snowStormOverride01 = 0.65;

    const snapshot = createDayNightPaletteSnapshot(state);
    expect(snapshot.schemaVersion).toBe(DAY_NIGHT_PALETTE_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.autoCycle).toBe(true);
    expect(snapshot.snowStormOverride01).toBeCloseTo(0.65, 5);

    const restored = createLivingDayNightPaletteState('warm_day');
    expect(restoreDayNightPaletteSnapshot(restored, snapshot)).toBe(true);
    expect(restored.hourOfDay).toBeCloseTo(DAY_NIGHT_STAGES.violet_twilight.anchorHour, 4);
    expect(restored.autoCycle).toBe(true);

    // Corrupted partial snapshot falls back safely
    expect(
      restoreDayNightPaletteSnapshot(restored, {
        hourOfDay: Number.NaN,
        snowStormOverride01: Number.POSITIVE_INFINITY,
      }),
    ).toBe(true);
    expect(Number.isFinite(restored.hourOfDay)).toBe(true);
    expect(Number.isFinite(restored.snowStormOverride01)).toBe(true);
    expect(restoreDayNightPaletteSnapshot(restored, null)).toBe(false);

    // Terrain storage schemaVersion: 2 compatibility check
    const compressed = compressLivingTerrainGrid(grid);
    expect(compressed.schemaVersion).toBe(2);
    const decompressed = decompressLivingTerrainGrid(compressed);
    expect(decompressed.ok).toBe(true);

    // Procedural star geometry + disposal check
    const starGeo = createNightStarGeometry();
    expect(starGeo.getAttribute('position').count).toBeGreaterThan(0);
    expect(starGeo.boundingSphere).not.toBeNull();
    const starMat = new THREE.MeshBasicMaterial({ color: '#e2eeff' });

    const spyGeo = vi.spyOn(starGeo, 'dispose');
    const spyMat = vi.spyOn(starMat, 'dispose');
    disposeLivingAtmosphereResources(starGeo, starMat);
    expect(spyGeo).toHaveBeenCalledTimes(1);
    expect(spyMat).toHaveBeenCalledTimes(1);

    resetLivingDayNightPaletteState(state, 'warm_day');
    expect(state.palette.stageId).toBe('warm_day');
    expect(state.activeStarCount).toBe(0);

    disposeLivingDayNightPaletteState(state);
    expect(state.activeStarCount).toBe(0);
    expect(state.starScale.every((v) => v === 0)).toBe(true);
  });
});
