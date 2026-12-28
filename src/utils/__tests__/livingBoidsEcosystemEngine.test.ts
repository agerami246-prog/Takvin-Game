import { describe, expect, it } from 'vitest';
import {
  BIRD_MIN_ALTITUDE_CLEARANCE,
  FISH_LAND_GUARD_MARGIN,
  FISH_MAX_DEPTH_BELOW_SURFACE,
  FISH_MIN_DEPTH_BELOW_SURFACE,
  SHALLOW_FISH_MAX_CAPACITY,
  SKY_BIRDS_MAX_CAPACITY,
  computeNightIntensityFromHours,
  createShallowFishBoidsPool,
  createSkyBirdsBoidsPool,
  findShallowWaterAnchors,
  resolveBirdColorRgb,
  resolveBoidsActiveCaps,
  resolveFishColorRgb,
  resolveShallowFishVisibility,
  resolveSkyBirdsVisibilityAndAltitudeScale,
  stepShallowFishBoidsInPlace,
  stepSkyBirdsBoidsInPlace,
  writeBoidInstanceMatrixInPlace,
} from '../livingBoidsEcosystemEngine';

const WATER = -8.5;

/** Deterministic island/coast terrain: dry center mound surrounded by shallow turquoise shelf & ocean. */
function sampleCoastTerrain(x: number, z: number): number {
  const r = Math.hypot(x, z - 240);
  if (r < 120) return WATER + 12 - r * 0.08; // dry hill
  if (r < 260) return WATER - 0.5 - (r - 120) * 0.03; // shallow shelf (-9.0 to -13.2)
  return WATER - 10; // deep ocean
}

describe('livingBoidsEcosystemEngine', () => {
  it('enforces exact adaptive caps across low, medium, high, and Auto-Lite', () => {
    expect(resolveBoidsActiveCaps('high', false)).toEqual({
      birds: 36,
      fish: 40,
      stepEveryNFrames: 1,
    });
    expect(resolveBoidsActiveCaps('medium', false)).toEqual({
      birds: 20,
      fish: 22,
      stepEveryNFrames: 1,
    });
    expect(resolveBoidsActiveCaps('low', false)).toEqual({
      birds: 10,
      fish: 10,
      stepEveryNFrames: 2,
    });
    expect(resolveBoidsActiveCaps('high', true)).toEqual({
      birds: 10,
      fish: 10,
      stepEveryNFrames: 2,
    });
    expect(SKY_BIRDS_MAX_CAPACITY).toBe(36);
    expect(SHALLOW_FISH_MAX_CAPACITY).toBe(40);
  });

  it('produces identical deterministic initial pools for the same seed', () => {
    const aBirds = createSkyBirdsBoidsPool({
      seed: 'planet-cyrus-1',
      quality: 'high',
      waterLevel: WATER,
      getGroundY: sampleCoastTerrain,
    });
    const bBirds = createSkyBirdsBoidsPool({
      seed: 'planet-cyrus-1',
      quality: 'high',
      waterLevel: WATER,
      getGroundY: sampleCoastTerrain,
    });
    expect(Array.from(aBirds.posX)).toEqual(Array.from(bBirds.posX));
    expect(Array.from(aBirds.posY)).toEqual(Array.from(bBirds.posY));
    expect(Array.from(aBirds.posZ)).toEqual(Array.from(bBirds.posZ));

    const aFish = createShallowFishBoidsPool({
      seed: 'planet-cyrus-1',
      quality: 'high',
      waterLevel: WATER,
      getGroundY: sampleCoastTerrain,
    });
    const bFish = createShallowFishBoidsPool({
      seed: 'planet-cyrus-1',
      quality: 'high',
      waterLevel: WATER,
      getGroundY: sampleCoastTerrain,
    });
    expect(Array.from(aFish.posX)).toEqual(Array.from(bFish.posX));
    expect(Array.from(aFish.posZ)).toEqual(Array.from(bFish.posZ));
    expect(aFish.activeCount).toBe(40);
  });

  it('applies real Separation force in SkyBirdsBoidsPool when two birds are too close', () => {
    const pool = createSkyBirdsBoidsPool({ seed: 'sep-bird', quality: 'low', waterLevel: WATER });
    pool.activeCount = 2;
    pool.flockId[0] = 0;
    pool.flockId[1] = 0;
    pool.anchorX[0] = 0;
    pool.anchorZ[0] = 0;
    pool.anchorX[1] = 0;
    pool.anchorZ[1] = 0;
    pool.anchorAlt[0] = 55;
    pool.anchorAlt[1] = 55;
    pool.anchorRadius[0] = 300;
    pool.anchorRadius[1] = 300;

    // Place two birds only 2 units apart heading parallel
    pool.posX[0] = -1;
    pool.posY[0] = 55;
    pool.posZ[0] = 0;
    pool.posX[1] = 1;
    pool.posY[1] = 55;
    pool.posZ[1] = 0;
    pool.velX[0] = 0;
    pool.velY[0] = 0;
    pool.velZ[0] = 14;
    pool.velX[1] = 0;
    pool.velY[1] = 0;
    pool.velZ[1] = 14;

    const initialDist = Math.hypot(
      pool.posX[1] - pool.posX[0],
      pool.posZ[1] - pool.posZ[0],
    );

    stepSkyBirdsBoidsInPlace(pool, 0.05, {
      activeCount: 2,
      separationRadius: 20,
      separationWeight: 80,
      alignmentWeight: 0,
      cohesionWeight: 0,
      getGroundY: () => WATER,
    });

    const nextDist = Math.hypot(pool.posX[1] - pool.posX[0], pool.posZ[1] - pool.posZ[0]);
    expect(nextDist).toBeGreaterThan(initialDist);
    expect(pool.velX[0]).toBeLessThan(0);
    expect(pool.velX[1]).toBeGreaterThan(0);
  });

  it('applies real Alignment force in SkyBirdsBoidsPool toward neighbor flock heading', () => {
    const pool = createSkyBirdsBoidsPool({ seed: 'ali-bird', quality: 'low', waterLevel: WATER });
    pool.activeCount = 4;
    for (let i = 0; i < 4; i += 1) {
      pool.flockId[i] = 0;
      pool.anchorX[i] = 0;
      pool.anchorZ[i] = 0;
      pool.anchorAlt[i] = 55;
      pool.anchorRadius[i] = 400;
      pool.posY[i] = 55;
      pool.velY[i] = 0;
    }

    // Bird 0 moves along +Z, neighbors 1..3 cruise strongly along +X at safe separation distance
    pool.posX[0] = 0;
    pool.posZ[0] = 0;
    pool.velX[0] = 0;
    pool.velZ[0] = 14;

    pool.posX[1] = 28;
    pool.posZ[1] = 0;
    pool.velX[1] = 18;
    pool.velZ[1] = 0;

    pool.posX[2] = -28;
    pool.posZ[2] = 0;
    pool.velX[2] = 18;
    pool.velZ[2] = 0;

    pool.posX[3] = 0;
    pool.posZ[3] = 28;
    pool.velX[3] = 18;
    pool.velZ[3] = 0;

    stepSkyBirdsBoidsInPlace(pool, 0.05, {
      activeCount: 4,
      separationRadius: 10,
      neighborRadius: 80,
      separationWeight: 0,
      alignmentWeight: 6,
      cohesionWeight: 0,
      getGroundY: () => WATER,
    });

    expect(pool.velX[0]).toBeGreaterThan(1.5);
  });

  it('applies real Separation and Alignment forces in ShallowFishBoidsPool', () => {
    const deepWater = () => WATER - 8;
    const pool = createShallowFishBoidsPool({
      seed: 'fish-forces',
      quality: 'low',
      waterLevel: WATER,
      getGroundY: deepWater,
    });

    // 1. Separation check
    pool.activeCount = 2;
    pool.schoolId[0] = 0;
    pool.schoolId[1] = 0;
    pool.anchorX[0] = 0;
    pool.anchorZ[0] = 0;
    pool.anchorX[1] = 0;
    pool.anchorZ[1] = 0;
    pool.anchorRadius[0] = 200;
    pool.anchorRadius[1] = 200;
    pool.posX[0] = -0.5;
    pool.posZ[0] = 0;
    pool.posX[1] = 0.5;
    pool.posZ[1] = 0;
    pool.velX[0] = 0;
    pool.velZ[0] = 6;
    pool.velX[1] = 0;
    pool.velZ[1] = 6;

    stepShallowFishBoidsInPlace(pool, 0.05, {
      activeCount: 2,
      separationRadius: 8,
      separationWeight: 60,
      alignmentWeight: 0,
      cohesionWeight: 0,
      waterLevel: WATER,
      getGroundY: deepWater,
    });

    expect(pool.posX[1] - pool.posX[0]).toBeGreaterThan(1.0);
    expect(pool.velX[0]).toBeLessThan(0);
    expect(pool.velX[1]).toBeGreaterThan(0);

    // 2. Alignment check
    pool.activeCount = 3;
    pool.schoolId[2] = 0;
    pool.anchorX[2] = 0;
    pool.anchorZ[2] = 0;
    pool.anchorRadius[2] = 200;

    pool.posX[0] = 0;
    pool.posZ[0] = 0;
    pool.velX[0] = 0;
    pool.velZ[0] = 6;

    pool.posX[1] = 12;
    pool.posZ[1] = 0;
    pool.velX[1] = 8;
    pool.velZ[1] = 0;

    pool.posX[2] = -12;
    pool.posZ[2] = 0;
    pool.velX[2] = 8;
    pool.velZ[2] = 0;

    stepShallowFishBoidsInPlace(pool, 0.05, {
      activeCount: 3,
      separationRadius: 4,
      neighborRadius: 40,
      separationWeight: 0,
      alignmentWeight: 6,
      cohesionWeight: 0,
      waterLevel: WATER,
      getGroundY: deepWater,
    });

    expect(pool.velX[0]).toBeGreaterThan(0.8);
  });

  it('strictly keeps all sky birds above getGroundY(x, z) + minAltitudeClearance even over spikes', () => {
    const spikeTerrain = (x: number, z: number) => {
      const dist = Math.hypot(x - 10, z - 20);
      return dist < 180 ? 115 : 30;
    };

    const pool = createSkyBirdsBoidsPool({
      seed: 'mountain-guard',
      quality: 'high',
      waterLevel: WATER,
      minAltitudeClearance: BIRD_MIN_ALTITUDE_CLEARANCE,
      getGroundY: spikeTerrain,
    });

    for (let step = 0; step < 120; step += 1) {
      stepSkyBirdsBoidsInPlace(pool, 0.04, {
        activeCount: 36,
        waterLevel: WATER,
        minAltitudeClearance: BIRD_MIN_ALTITUDE_CLEARANCE,
        getGroundY: spikeTerrain,
      });

      for (let i = 0; i < pool.activeCount; i += 1) {
        const gY = spikeTerrain(pool.posX[i], pool.posZ[i]);
        const minAllowed = Math.max(gY, WATER) + BIRD_MIN_ALTITUDE_CLEARANCE;
        expect(pool.posY[i]).toBeGreaterThanOrEqual(minAllowed - 1e-4);
      }
    }
  });

  it('strictly keeps all shallow fish underwater and never lets them cross onto dry land', () => {
    const pool = createShallowFishBoidsPool({
      seed: 'shore-guard',
      quality: 'high',
      waterLevel: WATER,
      getGroundY: sampleCoastTerrain,
    });

    const minY = WATER - FISH_MAX_DEPTH_BELOW_SURFACE;
    const maxY = WATER - FISH_MIN_DEPTH_BELOW_SURFACE;
    const dryThreshold = WATER - FISH_LAND_GUARD_MARGIN;

    expect(pool.activeCount).toBe(40);

    for (let step = 0; step < 200; step += 1) {
      stepShallowFishBoidsInPlace(pool, 0.04, {
        activeCount: 40,
        waterLevel: WATER,
        getGroundY: sampleCoastTerrain,
      });

      for (let i = 0; i < pool.activeCount; i += 1) {
        expect(pool.posY[i]).toBeGreaterThanOrEqual(minY - 1e-4);
        expect(pool.posY[i]).toBeLessThanOrEqual(maxY + 1e-4);
        expect(sampleCoastTerrain(pool.posX[i], pool.posZ[i])).toBeLessThan(dryThreshold);
      }
    }
  });

  it('returns 0 fish anchors cleanly on a completely dry world', () => {
    const dryWorld = () => WATER + 15;
    const anchors = findShallowWaterAnchors(dryWorld, WATER, 800, 0, 0);
    expect(anchors.length).toBe(0);

    const pool = createShallowFishBoidsPool({
      seed: 'dry-planet',
      quality: 'high',
      waterLevel: WATER,
      getGroundY: dryWorld,
    });
    expect(pool.activeCount).toBe(0);
    expect(resolveShallowFishVisibility(false, pool.activeCount)).toBe(false);
  });

  it('freezes both pools completely under prefersReducedMotion and isModalOverlayOpen', () => {
    const birds = createSkyBirdsBoidsPool({
      seed: 'freeze-birds',
      quality: 'medium',
      waterLevel: WATER,
      getGroundY: sampleCoastTerrain,
    });
    const fish = createShallowFishBoidsPool({
      seed: 'freeze-fish',
      quality: 'medium',
      waterLevel: WATER,
      getGroundY: sampleCoastTerrain,
    });

    const bX0 = Array.from(birds.posX);
    const bY0 = Array.from(birds.posY);
    const bZ0 = Array.from(birds.posZ);
    const fX0 = Array.from(fish.posX);
    const fZ0 = Array.from(fish.posZ);

    stepSkyBirdsBoidsInPlace(birds, 0.05, { prefersReducedMotion: true, getGroundY: sampleCoastTerrain });
    stepSkyBirdsBoidsInPlace(birds, 0.05, { isModalOverlayOpen: true, getGroundY: sampleCoastTerrain });
    stepShallowFishBoidsInPlace(fish, 0.05, { prefersReducedMotion: true, getGroundY: sampleCoastTerrain });
    stepShallowFishBoidsInPlace(fish, 0.05, { isModalOverlayOpen: true, getGroundY: sampleCoastTerrain });

    expect(Array.from(birds.posX)).toEqual(bX0);
    expect(Array.from(birds.posY)).toEqual(bY0);
    expect(Array.from(birds.posZ)).toEqual(bZ0);
    expect(birds.simTime).toBe(0);

    expect(Array.from(fish.posX)).toEqual(fX0);
    expect(Array.from(fish.posZ)).toEqual(fZ0);
    expect(fish.simTime).toBe(0);
  });

  it('hides birds & fish in Hell Mode and hides/lowers birds properly across day/dusk/night', () => {
    expect(resolveSkyBirdsVisibilityAndAltitudeScale(true, 12).visible).toBe(false);
    expect(resolveShallowFishVisibility(true, 20)).toBe(false);
    expect(resolveShallowFishVisibility(false, 20)).toBe(true);

    const noon = resolveSkyBirdsVisibilityAndAltitudeScale(false, 12);
    const dusk = resolveSkyBirdsVisibilityAndAltitudeScale(false, 18.0);
    const midnight = resolveSkyBirdsVisibilityAndAltitudeScale(false, 0.5);

    expect(noon.visible).toBe(true);
    expect(noon.altitudeFactor).toBeCloseTo(1, 3);
    expect(dusk.visible).toBe(true);
    expect(dusk.altitudeFactor).toBeLessThan(noon.altitudeFactor);
    expect(midnight.visible).toBe(false);
    expect(computeNightIntensityFromHours(23)).toBe(1);
    expect(computeNightIntensityFromHours(12)).toBe(0);
  });

  it('preserves SoA buffer references (zero-allocation stepping) and stays immune to NaN/Infinity/negative dt', () => {
    const birds = createSkyBirdsBoidsPool({ seed: 'nan-bird', quality: 'high', waterLevel: WATER });
    const fish = createShallowFishBoidsPool({
      seed: 'nan-fish',
      quality: 'high',
      waterLevel: WATER,
      getGroundY: sampleCoastTerrain,
    });

    const birdPosXRef = birds.posX;
    const fishPosXRef = fish.posX;

    // Inject non-finite values and hostile dt / terrain sampler
    birds.posX[0] = Number.NaN;
    birds.velZ[0] = Number.POSITIVE_INFINITY;
    fish.posZ[0] = Number.NaN;
    fish.velX[0] = Number.NEGATIVE_INFINITY;

    const badGround = () => Number.NaN;

    stepSkyBirdsBoidsInPlace(birds, Number.NaN, { getGroundY: badGround });
    stepSkyBirdsBoidsInPlace(birds, -5, { getGroundY: badGround });
    stepSkyBirdsBoidsInPlace(birds, Number.POSITIVE_INFINITY, { getGroundY: badGround });
    stepSkyBirdsBoidsInPlace(birds, 0.04, {
      waterLevel: Number.NaN,
      worldLimit: Number.POSITIVE_INFINITY,
      getGroundY: badGround,
    });

    stepShallowFishBoidsInPlace(fish, Number.NaN, { getGroundY: badGround });
    stepShallowFishBoidsInPlace(fish, -1, { getGroundY: badGround });
    stepShallowFishBoidsInPlace(fish, 0.04, {
      waterLevel: Number.NaN,
      worldLimit: Number.NaN,
      getGroundY: badGround,
    });

    expect(birds.posX).toBe(birdPosXRef);
    expect(fish.posX).toBe(fishPosXRef);

    for (let i = 0; i < birds.activeCount; i += 1) {
      expect(Number.isFinite(birds.posX[i])).toBe(true);
      expect(Number.isFinite(birds.posY[i])).toBe(true);
      expect(Number.isFinite(birds.posZ[i])).toBe(true);
      expect(Number.isFinite(birds.velX[i])).toBe(true);
    }
    for (let i = 0; i < fish.activeCount; i += 1) {
      expect(Number.isFinite(fish.posX[i])).toBe(true);
      expect(Number.isFinite(fish.posY[i])).toBe(true);
      expect(Number.isFinite(fish.posZ[i])).toBe(true);
      expect(Number.isFinite(fish.velZ[i])).toBe(true);
    }
  });

  it('writes valid finite 4x4 column-major instance matrices and supports Iran-Shahr palettes', () => {
    const out = new Float32Array(32);
    writeBoidInstanceMatrixInPlace(out, 1, 12, 48, -32, Math.PI * 0.5, -0.1, 0.25, 1.2);
    expect(out[16 + 12]).toBeCloseTo(12, 5);
    expect(out[16 + 13]).toBeCloseTo(48, 5);
    expect(out[16 + 14]).toBeCloseTo(-32, 5);
    expect(out[16 + 15]).toBe(1);
    for (let k = 16; k < 32; k += 1) {
      expect(Number.isFinite(out[k])).toBe(true);
    }

    // NaN inputs fall back cleanly
    writeBoidInstanceMatrixInPlace(out, 0, Number.NaN, Number.POSITIVE_INFINITY, 0, Number.NaN, 0, 0, -2);
    for (let k = 0; k < 16; k += 1) {
      expect(Number.isFinite(out[k])).toBe(true);
    }

    // Iran-Shahr vs standard palettes
    expect(resolveBirdColorRgb(1, true)).not.toEqual(resolveBirdColorRgb(1, false));
    expect(resolveFishColorRgb(0, true)).not.toEqual(resolveFishColorRgb(0, false));
  });
});
