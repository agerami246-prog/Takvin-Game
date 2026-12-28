import { describe, expect, it } from 'vitest';
import {
  computeCityRoadPoint,
  computeLivingCityProfile,
  evaluateDayNightCycle,
} from '../livingCityDynamicsEngine';

describe('livingCityDynamicsEngine (Phase 54)', () => {
  it('1. produces a safe bounded LivingCityProfile for default and empty inputs', () => {
    const fromEmpty = computeLivingCityProfile({});
    const fromUndefined = computeLivingCityProfile(undefined);
    const fromNull = computeLivingCityProfile(null);

    expect(fromEmpty).toEqual(fromUndefined);
    expect(fromEmpty).toEqual(fromNull);

    expect(fromEmpty.cityRadius).toBe(12);
    expect(fromEmpty.walkerCount).toBeGreaterThanOrEqual(6);
    expect(fromEmpty.walkerCount).toBeLessThanOrEqual(32);
    expect(fromEmpty.caravanCount).toBeGreaterThanOrEqual(2);
    expect(fromEmpty.caravanCount).toBeLessThanOrEqual(8);
    expect(fromEmpty.cloudCount).toBeGreaterThanOrEqual(3);
    expect(fromEmpty.cloudCount).toBeLessThanOrEqual(8);
    expect(fromEmpty.lanternCount).toBeGreaterThanOrEqual(6);
    expect(fromEmpty.lanternCount).toBeLessThanOrEqual(16);
    expect(fromEmpty.ambientMoteCount).toBeGreaterThanOrEqual(8);
    expect(fromEmpty.ambientMoteCount).toBeLessThanOrEqual(24);
    expect(fromEmpty.trafficSpeedMultiplier).toBeGreaterThanOrEqual(0.55);
    expect(fromEmpty.trafficSpeedMultiplier).toBeLessThanOrEqual(1.45);
    expect(fromEmpty.lanternAccentHex).toBe('#fbbf24');
  });

  it('2. scales walkerCount, caravanCount, ambientMoteCount, and trafficSpeedMultiplier within mobile-safe caps', () => {
    const low = computeLivingCityProfile({
      population: 25,
      buildingCount: 1,
      efficiencyPercent: 10,
      cityRadius: 8,
    });
    const high = computeLivingCityProfile({
      population: 50000,
      buildingCount: 120,
      efficiencyPercent: 100,
      cityRadius: 999,
    });

    expect(high.walkerCount).toBeGreaterThan(low.walkerCount);
    expect(high.caravanCount).toBeGreaterThan(low.caravanCount);
    expect(high.ambientMoteCount).toBeGreaterThan(low.ambientMoteCount);
    expect(high.trafficSpeedMultiplier).toBeGreaterThan(low.trafficSpeedMultiplier);

    expect(high.cityRadius).toBe(60);
    expect(high.walkerCount).toBe(32);
    expect(high.caravanCount).toBe(8);
    expect(high.cloudCount).toBe(8);
    expect(high.lanternCount).toBe(16);
    expect(high.ambientMoteCount).toBe(24);
    expect(high.trafficSpeedMultiplier).toBe(1.45);
  });

  it('3. accepts valid daoAccentHex overrides and falls back cleanly to #fbbf24 for invalid hex values', () => {
    const valid6 = computeLivingCityProfile({ daoAccentHex: '#38BDF8' });
    const valid3 = computeLivingCityProfile({ daoAccentHex: '#0f8' });
    const invalidWord = computeLivingCityProfile({ daoAccentHex: 'not-a-hex' });
    const invalidShort = computeLivingCityProfile({ daoAccentHex: '#12' });
    const nullHex = computeLivingCityProfile({ daoAccentHex: null });

    expect(valid6.lanternAccentHex).toBe('#38bdf8');
    expect(valid3.lanternAccentHex).toBe('#00ff88');
    expect(invalidWord.lanternAccentHex).toBe('#fbbf24');
    expect(invalidShort.lanternAccentHex).toBe('#fbbf24');
    expect(nullHex.lanternAccentHex).toBe('#fbbf24');
  });

  it('4. classifies all 4 day/night phases cleanly across a full cycle', () => {
    const dawn = evaluateDayNightCycle(9, 90); // 0.10
    const day = evaluateDayNightCycle(36, 90); // 0.40
    const dusk = evaluateDayNightCycle(63, 90); // 0.70
    const night = evaluateDayNightCycle(81, 90); // 0.90

    expect(dawn.phase).toBe('dawn');
    expect(day.phase).toBe('day');
    expect(dusk.phase).toBe('dusk');
    expect(night.phase).toBe('night');

    for (const state of [dawn, day, dusk, night]) {
      expect(state.sunIntensity).toBeGreaterThanOrEqual(0.35);
      expect(state.sunIntensity).toBeLessThanOrEqual(1.35);
      expect(state.ambientIntensity).toBeGreaterThanOrEqual(0.32);
      expect(state.ambientIntensity).toBeLessThanOrEqual(0.85);
      expect(state.skyTintHex).toMatch(/^#[0-9a-f]{6}$/);
      expect(state.sunColorHex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('5. keeps lanternGlowIntensity low during day (<= 0.2) and high during night (>= 1.2)', () => {
    for (const sec of [18, 27, 36, 45, 54]) {
      const state = evaluateDayNightCycle(sec, 90);
      expect(state.phase).toBe('day');
      expect(state.lanternGlowIntensity).toBeLessThanOrEqual(0.2);
      expect(state.lanternGlowIntensity).toBeGreaterThanOrEqual(0.05);
    }

    for (const sec of [71, 76, 81, 86, 89]) {
      const state = evaluateDayNightCycle(sec, 90);
      expect(state.phase).toBe('night');
      expect(state.lanternGlowIntensity).toBeGreaterThanOrEqual(1.2);
      expect(state.lanternGlowIntensity).toBeLessThanOrEqual(1.8);
    }
  });

  it('6. wraps evaluateDayNightCycle seamlessly beyond cycleDurationSeconds and handles negative/large elapsedSeconds', () => {
    const base = evaluateDayNightCycle(22.5, 90);
    const wrappedPlus = evaluateDayNightCycle(22.5 + 90 * 14, 90);
    const wrappedNeg = evaluateDayNightCycle(22.5 - 90 * 5, 90);

    expect(wrappedPlus.phase).toBe(base.phase);
    expect(wrappedPlus.cycleProgress).toBeCloseTo(base.cycleProgress, 6);
    expect(wrappedPlus.lanternGlowIntensity).toBeCloseTo(base.lanternGlowIntensity, 4);

    expect(wrappedNeg.phase).toBe(base.phase);
    expect(wrappedNeg.cycleProgress).toBeCloseTo(base.cycleProgress, 6);
    expect(wrappedNeg.sunIntensity).toBeCloseTo(base.sunIntensity, 4);
  });

  it('7. keeps all ring and radial road coordinates within cityRadius bounds and supports zero-allocation outPos reuse', () => {
    const radius = 24;
    const reusable = { x: 999, y: 999, z: 999 };

    for (let route = 0; route < 8; route += 1) {
      for (let step = 0; step < 10; step += 1) {
        const progress = step / 10;
        const returned = computeCityRoadPoint(route, progress, radius, reusable);
        expect(returned).toBe(reusable);
        const distFromCenter = Math.hypot(returned.x, returned.z);
        expect(distFromCenter).toBeLessThanOrEqual(radius);
        expect(returned.y).toBe(0);
      }
    }
  });

  it('8. produces distinct ring (even) vs radial (odd) road trajectories for different routeIndex values', () => {
    const ringPoints = [0, 0.25, 0.5, 0.75].map((p) => computeCityRoadPoint(0, p, 20));
    const ringRadii = ringPoints.map((pt) => Math.hypot(pt.x, pt.z));
    for (const r of ringRadii) {
      expect(r).toBeCloseTo(ringRadii[0], 5);
    }

    const outerRingPt = computeCityRoadPoint(4, 0.25, 20);
    expect(Math.hypot(outerRingPt.x, outerRingPt.z)).toBeGreaterThan(ringRadii[0]);

    const radialPoints = [0, 0.125, 0.25, 0.375].map((p) => computeCityRoadPoint(1, p, 20));
    const radialRadii = radialPoints.map((pt) => Math.hypot(pt.x, pt.z));
    expect(Math.max(...radialRadii) - Math.min(...radialRadii)).toBeGreaterThan(10);
  });

  it('9. guarantees strict deterministic repeatability across identical calls', () => {
    const input = {
      population: 1240,
      buildingCount: 15,
      efficiencyPercent: 78,
      cityRadius: 22,
      daoAccentHex: '#10b981',
    };

    expect(computeLivingCityProfile(input)).toEqual(computeLivingCityProfile(input));
    expect(evaluateDayNightCycle(48.75, 75)).toEqual(evaluateDayNightCycle(48.75, 75));
    expect(computeCityRoadPoint(3, 0.42, 22)).toEqual(computeCityRoadPoint(3, 0.42, 22));
  });

  it('10. guards against NaN, Infinity, negative, and zero inputs across all exported functions', () => {
    const badProfile = computeLivingCityProfile({
      population: Number.NaN,
      buildingCount: Number.NEGATIVE_INFINITY,
      efficiencyPercent: Number.POSITIVE_INFINITY,
      cityRadius: -15,
      daoAccentHex: '',
    });

    expect(Number.isFinite(badProfile.cityRadius)).toBe(true);
    expect(badProfile.cityRadius).toBe(12);
    expect(badProfile.walkerCount).toBe(6);
    expect(badProfile.caravanCount).toBe(2);
    expect(badProfile.ambientMoteCount).toBe(16);
    expect(badProfile.lanternAccentHex).toBe('#fbbf24');

    const badCycle = evaluateDayNightCycle(Number.NaN, -10);
    expect(badCycle.cycleProgress).toBe(0);
    expect(badCycle.phase).toBe('dawn');
    expect(Number.isFinite(badCycle.sunElevationRad)).toBe(true);
    expect(Number.isFinite(badCycle.sunIntensity)).toBe(true);
    expect(Number.isFinite(badCycle.ambientIntensity)).toBe(true);
    expect(Number.isFinite(badCycle.lanternGlowIntensity)).toBe(true);

    const badRoad = computeCityRoadPoint(Number.NaN, Number.POSITIVE_INFINITY, 0);
    expect(Number.isFinite(badRoad.x)).toBe(true);
    expect(Number.isFinite(badRoad.y)).toBe(true);
    expect(Number.isFinite(badRoad.z)).toBe(true);
    expect(Math.hypot(badRoad.x, badRoad.z)).toBeLessThanOrEqual(12);
  });
});
