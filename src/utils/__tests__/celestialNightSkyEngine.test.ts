import { describe, expect, it } from 'vitest';
import {
  BLOOD_MOON_STRESS_THRESHOLD,
  CELESTIAL_STAR_COUNT_BY_TIER,
  MILKY_WAY_NORMAL,
  SHOOTING_STAR_MAX_INTERVAL_SEC,
  SHOOTING_STAR_MIN_INTERVAL_SEC,
  SHOOTING_STAR_POOL_SIZE,
  computeCelestialNightStateInto,
  createCelestialNightState,
  createShootingStarPool,
  generateStarFieldData,
  resolveCelestialQualityConfig,
  stepShootingStarsInPlace,
  writeShootingStarsVerticesInPlace,
} from '../celestialNightSkyEngine';

function assertAllFinite(arr: Float32Array): void {
  for (let i = 0; i < arr.length; i += 1) {
    expect(Number.isFinite(arr[i])).toBe(true);
  }
}

describe('celestialNightSkyEngine', () => {
  it('enforces exact adaptive star counts and Milky Way / shooting star gates across low, medium, high, and Auto-Lite', () => {
    expect(CELESTIAL_STAR_COUNT_BY_TIER).toEqual({
      low: 240,
      medium: 600,
      high: 1100,
    });

    expect(resolveCelestialQualityConfig('high', false)).toEqual({
      tier: 'high',
      starCount: 1100,
      enableMilkyWay: true,
      enableShootingStars: true,
    });
    expect(resolveCelestialQualityConfig('medium', false)).toEqual({
      tier: 'medium',
      starCount: 600,
      enableMilkyWay: true,
      enableShootingStars: true,
    });
    expect(resolveCelestialQualityConfig('low', false)).toEqual({
      tier: 'low',
      starCount: 240,
      enableMilkyWay: false,
      enableShootingStars: false,
    });
    expect(resolveCelestialQualityConfig('high', true)).toEqual({
      tier: 'low',
      starCount: 240,
      enableMilkyWay: false,
      enableShootingStars: false,
    });
  });

  it('generates deterministic, NaN-free spectral starfields with Milky Way band clustering for all 3 tiers', () => {
    for (const quality of ['low', 'medium', 'high'] as const) {
      const a = generateStarFieldData({ seed: 'iran-shahr-7a', quality });
      const b = generateStarFieldData({ seed: 'iran-shahr-7a', quality });

      expect(a.count).toBe(CELESTIAL_STAR_COUNT_BY_TIER[quality]);
      expect(a.positions.length).toBe(a.count * 3);
      expect(a.colors.length).toBe(a.count * 3);
      expect(a.sizes.length).toBe(a.count);
      expect(a.phases.length).toBe(a.count);

      assertAllFinite(a.positions);
      assertAllFinite(a.colors);
      assertAllFinite(a.sizes);
      assertAllFinite(a.phases);

      expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
      expect(Array.from(a.colors)).toEqual(Array.from(b.colors));
      expect(Array.from(a.sizes)).toEqual(Array.from(b.sizes));
      expect(Array.from(a.phases)).toEqual(Array.from(b.phases));
    }

    // Verify spectral class diversity (blue-white O/B, white A/F, yellow G, orange K/M)
    // and Milky Way galactic band clustering on high tier
    const highStars = generateStarFieldData({ seed: 'spectral-check', quality: 'high' });
    let blueStars = 0;
    let warmYellowOrOrangeStars = 0;
    let nearGalacticPlaneCount = 0;

    for (let i = 0; i < highStars.count; i += 1) {
      const r = highStars.colors[i * 3];
      const g = highStars.colors[i * 3 + 1];
      const b = highStars.colors[i * 3 + 2];
      if (b > r + 0.08) blueStars += 1;
      if (r > b + 0.08) warmYellowOrOrangeStars += 1;

      const x = highStars.positions[i * 3];
      const y = highStars.positions[i * 3 + 1] - 80;
      const z = highStars.positions[i * 3 + 2];
      const len = Math.hypot(x, y, z) || 1;
      const galLat = Math.abs(
        (x / len) * MILKY_WAY_NORMAL[0] +
          (y / len) * MILKY_WAY_NORMAL[1] +
          (z / len) * MILKY_WAY_NORMAL[2],
      );
      if (galLat < 0.25) nearGalacticPlaneCount += 1;
    }

    expect(blueStars).toBeGreaterThan(40);
    expect(warmYellowOrOrangeStars).toBeGreaterThan(150);
    // Uniform sphere within |sin(lat)| < 0.25 would be ~25%, Milky Way clustering yields > 55%
    expect(nearGalacticPlaneCount / highStars.count).toBeGreaterThan(0.5);

    // Non-finite option guards
    const malformed = generateStarFieldData({
      seed: Number.NaN,
      quality: 'high',
      radiusMin: Number.NaN,
      radiusMax: Number.POSITIVE_INFINITY,
      centerOffsetY: Number.NEGATIVE_INFINITY,
    });
    assertAllFinite(malformed.positions);
    assertAllFinite(malformed.colors);
  });

  it('fades night sky completely in daytime, Hell mode, and Underwater, and activates Blood Moon under high Nesyan/crisis stress', () => {
    const state = createCelestialNightState();

    // 1. Daytime (nightIntensity = 0) -> completely faded
    const dayRef = computeCelestialNightStateInto(
      {
        nightIntensity: 0,
        moonElevationSin: 0.6,
        quality: 'high',
        isHellMode: false,
        isUnderwater: false,
      },
      state,
    );
    expect(dayRef).toBe(state);
    expect(state.starOpacity).toBe(0);
    expect(state.milkyWayOpacity).toBe(0);
    expect(state.moonOpacity).toBe(0);
    expect(state.shootingStarsAllowed).toBe(false);

    // 2. Hell mode at midnight -> completely faded
    computeCelestialNightStateInto(
      {
        nightIntensity: 1,
        moonElevationSin: 0.8,
        quality: 'high',
        isHellMode: true,
        isUnderwater: false,
        nesyanPresence: 0.9,
      },
      state,
    );
    expect(state.starOpacity).toBe(0);
    expect(state.milkyWayOpacity).toBe(0);
    expect(state.moonOpacity).toBe(0);
    expect(state.bloodMoonMix).toBe(0);
    expect(state.shootingStarsAllowed).toBe(false);

    // 3. Underwater camera at midnight -> completely faded
    computeCelestialNightStateInto(
      {
        nightIntensity: 1,
        moonElevationSin: 0.8,
        quality: 'high',
        isHellMode: false,
        isUnderwater: true,
      },
      state,
    );
    expect(state.starOpacity).toBe(0);
    expect(state.milkyWayOpacity).toBe(0);
    expect(state.moonOpacity).toBe(0);
    expect(state.shootingStarsAllowed).toBe(false);

    // 4. Calm midnight on high quality -> silvery moon & active Milky Way
    computeCelestialNightStateInto(
      {
        nightIntensity: 1,
        moonElevationSin: 0.75,
        quality: 'high',
        nesyanPresence: 0.2,
        crisisTension: 0.15,
      },
      state,
    );
    expect(state.starOpacity).toBeGreaterThan(0.9);
    expect(state.milkyWayOpacity).toBeGreaterThan(0.75);
    expect(state.moonOpacity).toBeGreaterThan(0.9);
    expect(state.shootingStarsAllowed).toBe(true);
    expect(state.bloodMoonMix).toBe(0);
    expect(state.moonColorB).toBeGreaterThan(state.moonColorR);
    expect(state.twinkleSpeed).toBe(1);

    // 5. High Nesyan (> 0.65) -> Blood Moon crimson shift
    expect(BLOOD_MOON_STRESS_THRESHOLD).toBe(0.65);
    computeCelestialNightStateInto(
      {
        nightIntensity: 1,
        moonElevationSin: 0.75,
        quality: 'high',
        nesyanPresence: 0.88,
        crisisTension: 0.2,
      },
      state,
    );
    expect(state.bloodMoonMix).toBeGreaterThan(0.75);
    expect(state.moonColorR).toBeGreaterThan(state.moonColorG + 0.45);
    expect(state.moonColorR).toBeGreaterThan(state.moonColorB + 0.45);
    expect(state.moonHaloColorR).toBeGreaterThan(state.moonHaloColorB + 0.4);

    // 6. Reduced motion & low / Auto-Lite gates
    computeCelestialNightStateInto(
      {
        nightIntensity: 1,
        moonElevationSin: 0.75,
        quality: 'high',
        isAutoLite: true,
        prefersReducedMotion: true,
      },
      state,
    );
    expect(state.milkyWayOpacity).toBe(0);
    expect(state.shootingStarsAllowed).toBe(false);
    expect(state.twinkleSpeed).toBe(0);

    // 7. Non-finite inputs never produce NaN
    computeCelestialNightStateInto(
      {
        nightIntensity: Number.NaN,
        moonElevationSin: Number.POSITIVE_INFINITY,
        nesyanPresence: Number.NaN,
        crisisTension: Number.NEGATIVE_INFINITY,
        lunarPhase: Number.NaN,
      },
      state,
    );
    expect(Number.isFinite(state.starOpacity)).toBe(true);
    expect(Number.isFinite(state.moonOpacity)).toBe(true);
    expect(Number.isFinite(state.bloodMoonMix)).toBe(true);
    expect(Number.isFinite(state.moonColorR)).toBe(true);
    expect(Number.isFinite(state.moonPhase)).toBe(true);
  });

  it('steps shooting stars in-place with zero allocation, halts on reducedMotion/low/day, and stays immune to NaN/Infinity/negative dt', () => {
    const pool = createShootingStarPool('meteor-seed');
    expect(pool.slots.length).toBe(SHOOTING_STAR_POOL_SIZE);

    const slot0Ref = pool.slots[0];
    const slot1Ref = pool.slots[1];

    // Step through 25 seconds of night (at 0.1s steps) -> must spawn deterministic shooting stars
    let sawActiveMeteor = false;
    const verts = new Float32Array(SHOOTING_STAR_POOL_SIZE * 4 * 3);
    const alphas = new Float32Array(SHOOTING_STAR_POOL_SIZE * 4);

    for (let step = 0; step < 250; step += 1) {
      const active = stepShootingStarsInPlace(pool, {
        dtSeconds: 0.1,
        nightIntensity: 0.9,
        quality: 'high',
        isAutoLite: false,
        prefersReducedMotion: false,
      });
      if (active > 0) {
        sawActiveMeteor = true;
        writeShootingStarsVerticesInPlace(pool, 0, 120, 320, verts, alphas);
        assertAllFinite(verts);
        assertAllFinite(alphas);
        // Verify non-zero quad geometry when active
        let maxAbs = 0;
        for (let k = 0; k < verts.length; k += 1) {
          maxAbs = Math.max(maxAbs, Math.abs(verts[k]));
        }
        expect(maxAbs).toBeGreaterThan(100);
      }
    }

    expect(sawActiveMeteor).toBe(true);
    // Pool slot object references strictly preserved (zero allocation)
    expect(pool.slots[0]).toBe(slot0Ref);
    expect(pool.slots[1]).toBe(slot1Ref);

    // Cooldown interval bounds respected (8..22s)
    for (let s = 0; s < SHOOTING_STAR_POOL_SIZE; s += 1) {
      if (!pool.slots[s].active) {
        expect(pool.slots[s].cooldownSec).toBeGreaterThanOrEqual(0);
        expect(pool.slots[s].cooldownSec).toBeLessThanOrEqual(SHOOTING_STAR_MAX_INTERVAL_SEC);
      }
    }
    expect(SHOOTING_STAR_MIN_INTERVAL_SEC).toBe(8);
    expect(SHOOTING_STAR_MAX_INTERVAL_SEC).toBe(22);

    // Force an active meteor then verify instant shutdown on prefersReducedMotion & low quality
    pool.slots[0].active = true;
    pool.slots[0].alpha = 0.85;
    expect(
      stepShootingStarsInPlace(pool, {
        dtSeconds: 0.05,
        nightIntensity: 1,
        quality: 'high',
        prefersReducedMotion: true,
      }),
    ).toBe(0);
    expect(pool.slots[0].active).toBe(false);
    expect(pool.slots[0].alpha).toBe(0);

    pool.slots[1].active = true;
    pool.slots[1].alpha = 0.85;
    expect(
      stepShootingStarsInPlace(pool, {
        dtSeconds: 0.05,
        nightIntensity: 1,
        quality: 'low',
      }),
    ).toBe(0);
    expect(pool.slots[1].active).toBe(false);

    // Daytime / low nightIntensity <= 0.45 must disable shooting stars
    pool.slots[0].active = true;
    expect(
      stepShootingStarsInPlace(pool, {
        dtSeconds: 0.05,
        nightIntensity: 0.4,
        quality: 'high',
      }),
    ).toBe(0);

    // Non-finite & negative dt safety
    const badInputs = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -5];
    for (const badDt of badInputs) {
      const count = stepShootingStarsInPlace(pool, {
        dtSeconds: badDt,
        nightIntensity: Number.NaN,
        quality: 'high',
      });
      expect(Number.isFinite(count)).toBe(true);
      writeShootingStarsVerticesInPlace(
        pool,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        verts,
        alphas,
      );
      assertAllFinite(verts);
      assertAllFinite(alphas);
    }
  });
});
