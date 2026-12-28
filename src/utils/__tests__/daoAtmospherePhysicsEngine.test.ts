import { describe, expect, it } from 'vitest';
import {
  blendHexColors,
  computeDaoAtmosphereProfile,
  evaluateAtmosphericPulseOffset,
} from '../daoAtmospherePhysicsEngine';
import { getDaoLawById, type DaoLawDefinition } from '../threeThousandDaosEngine';

describe('daoAtmospherePhysicsEngine (Phase 43)', () => {
  it('1. returns a clean neutral default profile when activeLaws is empty', () => {
    const profile = computeDaoAtmosphereProfile([]);
    expect(profile).toEqual({
      hasActiveLaws: false,
      dominantPillar: null,
      timeDilationFactor: 1,
      planetSpinMultiplier: 1,
      cloudSpeedMultiplier: 1,
      atmosphereTintHex: '#38bdf8',
      ambientTintHex: '#ffffff',
      atmosphereGlowIntensity: 0.4,
      lightIntensityBoost: 1,
      gravityBobAmplitude: 0,
      spatialWarpPulse: 0,
      pulseFrequency: 1,
    });
  });

  it('2. averages valid 6-digit hex RGB channels in blendHexColors and falls back on invalid inputs', () => {
    expect(blendHexColors(['#ff0000', '#00ff00', '#0000ff'])).toBe('#555555');
    expect(blendHexColors(['#FF8000', 'invalid', '#0080FF'])).toBe('#808080');
    expect(blendHexColors(['not-a-color', '#123'], '#abcdef')).toBe('#abcdef');
    expect(blendHexColors([], '#123456')).toBe('#123456');
  });

  it('3. visibly alters timeDilationFactor, planetSpinMultiplier, and cloudSpeedMultiplier for Supreme Dao of Time (id=1)', () => {
    const timeLaw = getDaoLawById(1);
    const profile = computeDaoAtmosphereProfile([timeLaw]);

    expect(profile.hasActiveLaws).toBe(true);
    expect(profile.dominantPillar).toBe('time');
    expect(profile.timeDilationFactor).toBe(0.45);
    expect(profile.planetSpinMultiplier).toBeLessThan(0.6);
    expect(profile.cloudSpeedMultiplier).toBeLessThan(0.6);
    expect(profile.atmosphereTintHex).toBe('#38bdf8');
  });

  it('4. boosts spatialWarpPulse when Supreme Dao of Space (id=2) is active', () => {
    const spaceLaw = getDaoLawById(2);
    const lifeLaw = getDaoLawById(3);
    const spaceProfile = computeDaoAtmosphereProfile([spaceLaw]);
    const lifeProfile = computeDaoAtmosphereProfile([lifeLaw]);

    expect(spaceProfile.dominantPillar).toBe('space');
    expect(spaceProfile.spatialWarpPulse).toBeGreaterThanOrEqual(0.08);
    expect(spaceProfile.spatialWarpPulse).toBeGreaterThan(lifeProfile.spatialWarpPulse);
  });

  it('5. boosts gravityBobAmplitude when Supreme Dao of Gravity (id=7) is active', () => {
    const gravityLaw = getDaoLawById(7);
    const swordLaw = getDaoLawById(8);
    const gravityProfile = computeDaoAtmosphereProfile([gravityLaw]);
    const swordProfile = computeDaoAtmosphereProfile([swordLaw]);

    expect(gravityProfile.dominantPillar).toBe('gravity');
    expect(gravityProfile.gravityBobAmplitude).toBeGreaterThanOrEqual(0.12);
    expect(gravityProfile.gravityBobAmplitude).toBeGreaterThan(swordProfile.gravityBobAmplitude);
  });

  it('6. blends multiple active laws (Flame + Life + Chaos) into valid hex tints and bounded multipliers', () => {
    const flameLaw = getDaoLawById(5);
    const lifeLaw = getDaoLawById(3);
    const chaosLaw = getDaoLawById(12);
    const profile = computeDaoAtmosphereProfile([flameLaw, lifeLaw, chaosLaw]);

    expect(profile.hasActiveLaws).toBe(true);
    expect(profile.dominantPillar).toBe('flame');
    expect(profile.atmosphereTintHex).toMatch(/^#[0-9a-f]{6}$/);
    expect(profile.ambientTintHex).toMatch(/^#[0-9a-f]{6}$/);
    expect(profile.atmosphereTintHex).not.toBe(flameLaw.visualDna.primaryHex);
    expect(profile.atmosphereGlowIntensity).toBeGreaterThanOrEqual(0.25);
    expect(profile.atmosphereGlowIntensity).toBeLessThanOrEqual(1.4);
  });

  it('7. computes valid deterministic atmospheric physics for procedural lesser laws (id=1777)', () => {
    const lesserLaw = getDaoLawById(1777);
    const profileA = computeDaoAtmosphereProfile([lesserLaw]);
    const profileB = computeDaoAtmosphereProfile([lesserLaw]);

    expect(profileA).toEqual(profileB);
    expect(profileA.hasActiveLaws).toBe(true);
    expect(profileA.dominantPillar).toBe(lesserLaw.primaryPillar);
    expect(profileA.atmosphereTintHex).toBe(lesserLaw.visualDna.primaryHex.toLowerCase());
    expect(profileA.timeDilationFactor).toBeGreaterThanOrEqual(0.35);
    expect(profileA.timeDilationFactor).toBeLessThanOrEqual(2.2);
  });

  it('8. evaluates smooth bounded sinusoidal offsets in evaluateAtmosphericPulseOffset across elapsedSeconds', () => {
    const profile = computeDaoAtmosphereProfile([getDaoLawById(2), getDaoLawById(7)]);
    const sample0 = evaluateAtmosphericPulseOffset(profile, 0);
    const sample1 = evaluateAtmosphericPulseOffset(profile, 0.75);
    const sample2 = evaluateAtmosphericPulseOffset(profile, 2.1);

    expect(sample0).toEqual({ scalePulse: 1, bobY: 0, glowMultiplier: 1 });
    expect(sample1.scalePulse).toBeGreaterThan(0.95);
    expect(sample1.scalePulse).toBeLessThan(1.05);
    expect(Math.abs(sample1.bobY)).toBeLessThanOrEqual(profile.gravityBobAmplitude);
    expect(sample2.glowMultiplier).toBeGreaterThanOrEqual(0.88);
    expect(sample2.glowMultiplier).toBeLessThanOrEqual(1.12);
  });

  it('9. enforces strict clamping invariants across extreme synthetic visualDna values', () => {
    const baseLaw = getDaoLawById(12);
    const extremeHighLaw: DaoLawDefinition = {
      ...baseLaw,
      visualDna: {
        ...baseLaw.visualDna,
        timeScaleEffect: 999,
        orbitSpeed: 999,
        emissiveIntensity: 999,
        pulseFrequency: 999,
      },
    };
    const extremeLowLaw: DaoLawDefinition = {
      ...baseLaw,
      visualDna: {
        ...baseLaw.visualDna,
        timeScaleEffect: -50,
        orbitSpeed: -10,
        emissiveIntensity: -20,
        pulseFrequency: -5,
      },
    };

    const highProfile = computeDaoAtmosphereProfile([
      extremeHighLaw,
      extremeHighLaw,
      extremeHighLaw,
    ]);
    expect(highProfile.timeDilationFactor).toBeLessThanOrEqual(2.2);
    expect(highProfile.planetSpinMultiplier).toBeLessThanOrEqual(2.4);
    expect(highProfile.cloudSpeedMultiplier).toBeLessThanOrEqual(2.5);
    expect(highProfile.atmosphereGlowIntensity).toBeLessThanOrEqual(1.4);
    expect(highProfile.lightIntensityBoost).toBeLessThanOrEqual(1.45);
    expect(highProfile.gravityBobAmplitude).toBeLessThanOrEqual(0.18);
    expect(highProfile.spatialWarpPulse).toBeLessThanOrEqual(0.12);
    expect(highProfile.pulseFrequency).toBeLessThanOrEqual(4.0);

    const lowProfile = computeDaoAtmosphereProfile([extremeLowLaw]);
    expect(lowProfile.timeDilationFactor).toBeGreaterThanOrEqual(0.35);
    expect(lowProfile.planetSpinMultiplier).toBeGreaterThanOrEqual(0.3);
    expect(lowProfile.cloudSpeedMultiplier).toBeGreaterThanOrEqual(0.3);
    expect(lowProfile.atmosphereGlowIntensity).toBeGreaterThanOrEqual(0.25);
    expect(lowProfile.lightIntensityBoost).toBeGreaterThanOrEqual(0.85);
    expect(lowProfile.pulseFrequency).toBeGreaterThanOrEqual(0.5);
  });

  it('10. guards against NaN, Infinity, null, and malformed inputs without throwing or producing NaN', () => {
    const malformedProfile = computeDaoAtmosphereProfile(
      null as unknown as DaoLawDefinition[],
    );
    expect(malformedProfile.hasActiveLaws).toBe(false);

    const nanLaw: DaoLawDefinition = {
      ...getDaoLawById(1),
      visualDna: {
        ...getDaoLawById(1).visualDna,
        timeScaleEffect: Number.NaN,
        orbitSpeed: Number.POSITIVE_INFINITY,
        emissiveIntensity: Number.NEGATIVE_INFINITY,
        pulseFrequency: Number.NaN,
        primaryHex: 'bad-hex',
      },
    };
    const recovered = computeDaoAtmosphereProfile([nanLaw]);
    expect(Number.isFinite(recovered.timeDilationFactor)).toBe(true);
    expect(Number.isFinite(recovered.planetSpinMultiplier)).toBe(true);
    expect(Number.isFinite(recovered.cloudSpeedMultiplier)).toBe(true);
    expect(recovered.atmosphereTintHex).toBe('#38bdf8');

    const pulseNan = evaluateAtmosphericPulseOffset(recovered, Number.NaN);
    const pulseInf = evaluateAtmosphericPulseOffset(recovered, Number.POSITIVE_INFINITY);
    expect(pulseNan).toEqual({ scalePulse: 1, bobY: 0, glowMultiplier: 1 });
    expect(pulseInf).toEqual({ scalePulse: 1, bobY: 0, glowMultiplier: 1 });
  });
});
