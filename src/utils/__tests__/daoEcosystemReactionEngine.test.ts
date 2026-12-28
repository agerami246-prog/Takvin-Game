import { describe, expect, it } from 'vitest';
import {
  CAPITAL_LATITUDE_DEG,
  DEFAULT_PILGRIM_HEX,
  DEFAULT_SWARM_HEX,
  MAX_PILGRIM_COUNT,
  MAX_SWARM_COUNT,
  MIN_PILGRIM_COUNT,
  MIN_SWARM_COUNT,
  classifyCitizenReactionMood,
  computeDaoEcosystemReactionProfile,
  evaluateSurfaceAgentPosition,
  resolveEcosystemSwarmKind,
  type PilgrimAgentSeed,
} from '../daoEcosystemReactionEngine';
import {
  SUPREME_DAO_PILLARS,
  getDaoLawById,
  type SupremeDaoPillarId,
} from '../threeThousandDaosEngine';

describe('daoEcosystemReactionEngine (Phase 47)', () => {
  it('1. returns neutral tranquil mood and default warm gold/emerald colors when no law or avatar is active', () => {
    const profile = computeDaoEcosystemReactionProfile({
      population: 100,
      activeLaws: [],
      heroAvatarLaw: null,
    });

    expect(profile.mood).toBe('tranquil');
    expect(profile.swarmKind).toBe('astral_butterflies');
    expect(profile.convergeTowardCapital).toBe(false);
    expect(profile.pilgrimHex).toBe(DEFAULT_PILGRIM_HEX);
    expect(profile.swarmHex).toBe(DEFAULT_SWARM_HEX);
    expect(profile.pilgrimSeeds).toHaveLength(profile.pilgrimCount);
    expect(profile.swarmSeeds).toHaveLength(profile.swarmCount);
  });

  it('2. classifies citizen reaction mood accurately across all 12 Supreme Dao pillars and hero avatar presence', () => {
    expect(classifyCitizenReactionMood(null, false)).toBe('tranquil');

    // Without Hero Avatar
    expect(classifyCitizenReactionMood('life', false)).toBe('pilgrimage');
    expect(classifyCitizenReactionMood('fate', false)).toBe('pilgrimage');

    expect(classifyCitizenReactionMood('flame', false)).toBe('festival');
    expect(classifyCitizenReactionMood('soul', false)).toBe('festival');
    expect(classifyCitizenReactionMood('karma', false)).toBe('festival');

    expect(classifyCitizenReactionMood('time', false)).toBe('reverence');
    expect(classifyCitizenReactionMood('space', false)).toBe('reverence');
    expect(classifyCitizenReactionMood('sword', false)).toBe('reverence');
    expect(classifyCitizenReactionMood('gravity', false)).toBe('reverence');

    expect(classifyCitizenReactionMood('death', false)).toBe('caution');
    expect(classifyCitizenReactionMood('chaos', false)).toBe('caution');
    expect(classifyCitizenReactionMood('lightning', false)).toBe('caution');

    // With Hero Avatar manifested
    for (const pillar of SUPREME_DAO_PILLARS) {
      const moodWithAvatar = classifyCitizenReactionMood(pillar.id, true);
      if (
        pillar.id === 'death' ||
        pillar.id === 'chaos' ||
        pillar.id === 'lightning'
      ) {
        expect(moodWithAvatar).toBe('caution');
      } else {
        expect(moodWithAvatar).toBe('pilgrimage');
      }
    }
  });

  it('3. maps all 12 Supreme Dao pillars cleanly to the 6 EcosystemSwarmKind archetypes', () => {
    const expectedMap: Record<SupremeDaoPillarId, string> = {
      life: 'emerald_fireflies',
      fate: 'emerald_fireflies',
      time: 'chronos_motes',
      gravity: 'chronos_motes',
      soul: 'spirit_wisps',
      death: 'spirit_wisps',
      flame: 'ember_flocks',
      karma: 'ember_flocks',
      lightning: 'storm_drifters',
      chaos: 'storm_drifters',
      space: 'astral_butterflies',
      sword: 'astral_butterflies',
    };

    for (const pillar of SUPREME_DAO_PILLARS) {
      expect(resolveEcosystemSwarmKind(pillar.id)).toBe(expectedMap[pillar.id]);
    }
    expect(resolveEcosystemSwarmKind(null)).toBe('astral_butterflies');
  });

  it('4. clamps pilgrimCount (8..48) and swarmCount (12..48) within mobile-safe InstancedMesh budgets across low and huge populations', () => {
    const tinyPop = computeDaoEcosystemReactionProfile({ population: 0 });
    expect(tinyPop.pilgrimCount).toBe(MIN_PILGRIM_COUNT);
    expect(tinyPop.swarmCount).toBe(MIN_SWARM_COUNT);

    const midPop = computeDaoEcosystemReactionProfile({
      population: 1800,
      activeLaws: [getDaoLawById(3)],
    });
    expect(midPop.pilgrimCount).toBeGreaterThan(MIN_PILGRIM_COUNT);
    expect(midPop.pilgrimCount).toBeLessThanOrEqual(MAX_PILGRIM_COUNT);
    expect(midPop.swarmCount).toBeGreaterThan(MIN_SWARM_COUNT);
    expect(midPop.swarmCount).toBeLessThanOrEqual(MAX_SWARM_COUNT);

    const hugePop = computeDaoEcosystemReactionProfile({
      population: 9_999_999,
      activeLaws: [getDaoLawById(1), getDaoLawById(3), getDaoLawById(5)],
      heroAvatarLaw: getDaoLawById(9),
    });
    expect(hugePop.pilgrimCount).toBe(MAX_PILGRIM_COUNT);
    expect(hugePop.swarmCount).toBe(MAX_SWARM_COUNT);
  });

  it('5. inherits pilgrimHex and swarmHex from the active Dao law visualDna (or heroAvatarLaw fallback)', () => {
    const flameLaw = getDaoLawById(5);
    const activeProfile = computeDaoEcosystemReactionProfile({
      population: 500,
      activeLaws: [flameLaw],
    });
    expect(activeProfile.pilgrimHex).toBe(flameLaw.visualDna.primaryHex.toLowerCase());
    expect(activeProfile.swarmHex).toBe(flameLaw.visualDna.secondaryHex.toLowerCase());

    const soulLaw = getDaoLawById(11);
    const avatarOnlyProfile = computeDaoEcosystemReactionProfile({
      population: 500,
      activeLaws: [],
      heroAvatarLaw: soulLaw,
    });
    expect(avatarOnlyProfile.pilgrimHex).toBe(soulLaw.visualDna.primaryHex.toLowerCase());
    expect(avatarOnlyProfile.swarmHex).toBe(soulLaw.visualDna.secondaryHex.toLowerCase());
  });

  it('6. visibly modulates pilgrimSpeed when Supreme Dao of Time (getDaoLawById(1)) vs Flame/Lightning is active', () => {
    const timeLaw = getDaoLawById(1); // baseTimeScaleEffect: 0.45
    const spaceLaw = getDaoLawById(2); // baseTimeScaleEffect: 1.0 (both 'reverence' mood)
    const lightningLaw = getDaoLawById(6); // baseTimeScaleEffect: 1.45

    const timeProfile = computeDaoEcosystemReactionProfile({
      population: 600,
      activeLaws: [timeLaw],
    });
    const spaceProfile = computeDaoEcosystemReactionProfile({
      population: 600,
      activeLaws: [spaceLaw],
    });
    const lightningProfile = computeDaoEcosystemReactionProfile({
      population: 600,
      activeLaws: [lightningLaw],
    });

    expect(timeProfile.pilgrimSpeed).toBeLessThan(spaceProfile.pilgrimSpeed);
    expect(lightningProfile.pilgrimSpeed).toBeGreaterThan(spaceProfile.pilgrimSpeed);
    expect(timeProfile.pilgrimSpeed).toBeGreaterThanOrEqual(0.25);
    expect(lightningProfile.pilgrimSpeed).toBeLessThanOrEqual(2.2);
  });

  it('7. toggles convergeTowardCapital accurately during pilgrimage mood or when a Living Hero Avatar is present', () => {
    const tranquilProfile = computeDaoEcosystemReactionProfile({
      population: 400,
      activeLaws: [getDaoLawById(2)], // Space -> reverence, no avatar
      heroAvatarLaw: null,
    });
    expect(tranquilProfile.convergeTowardCapital).toBe(false);

    const lifePilgrimageProfile = computeDaoEcosystemReactionProfile({
      population: 400,
      activeLaws: [getDaoLawById(3)], // Life -> pilgrimage
      heroAvatarLaw: null,
    });
    expect(lifePilgrimageProfile.convergeTowardCapital).toBe(true);

    const avatarWithCautionProfile = computeDaoEcosystemReactionProfile({
      population: 400,
      activeLaws: [getDaoLawById(4)], // Death -> caution mood, but heroAvatarLaw present
      heroAvatarLaw: getDaoLawById(4),
    });
    expect(avatarWithCautionProfile.mood).toBe('caution');
    expect(avatarWithCautionProfile.convergeTowardCapital).toBe(true);
  });

  it('8. evaluateSurfaceAgentPosition maintains exact spherical surface radius planetRadius * (1 + altitudeOffset) and pulls closer to capital latitude when converging', () => {
    const seed: PilgrimAgentSeed = {
      id: 3,
      orbitAngleOffset: 1.2,
      latBandDeg: -42,
      speedMultiplier: 1.1,
      altitudeOffset: 0.025,
    };
    const planetRadius = 420;
    const expectedRadius = planetRadius * (1 + seed.altitudeOffset);

    const posNonConverge = evaluateSurfaceAgentPosition(
      seed,
      10,
      1.0,
      false,
      planetRadius,
    );
    const posConverge = evaluateSurfaceAgentPosition(
      seed,
      10,
      1.0,
      true,
      planetRadius,
    );

    const distNonConverge = Math.hypot(
      posNonConverge.x,
      posNonConverge.y,
      posNonConverge.z,
    );
    const distConverge = Math.hypot(posConverge.x, posConverge.y, posConverge.z);

    expect(distNonConverge).toBeCloseTo(expectedRadius, 4);
    expect(distConverge).toBeCloseTo(expectedRadius, 4);
    expect(posConverge.scalePulse).toBeGreaterThanOrEqual(0.75);
    expect(posConverge.scalePulse).toBeLessThanOrEqual(1.35);

    const latNonConvergeDeg =
      (Math.asin(posNonConverge.y / distNonConverge) * 180) / Math.PI;
    const latConvergeDeg =
      (Math.asin(posConverge.y / distConverge) * 180) / Math.PI;

    expect(Math.abs(latConvergeDeg - CAPITAL_LATITUDE_DEG)).toBeLessThan(
      Math.abs(latNonConvergeDeg - CAPITAL_LATITUDE_DEG),
    );
  });

  it('9. guarantees deterministic repeatability for identical inputs', () => {
    const input = {
      population: 1450,
      activeLaws: [getDaoLawById(9), getDaoLawById(3)],
      heroAvatarLaw: getDaoLawById(9),
    };
    const first = computeDaoEcosystemReactionProfile(input);
    const second = computeDaoEcosystemReactionProfile(input);

    expect(first).toEqual(second);

    const posA = evaluateSurfaceAgentPosition(
      first.pilgrimSeeds[0],
      42.5,
      first.pilgrimSpeed,
      first.convergeTowardCapital,
      420,
    );
    const posB = evaluateSurfaceAgentPosition(
      second.pilgrimSeeds[0],
      42.5,
      second.pilgrimSpeed,
      second.convergeTowardCapital,
      420,
    );
    expect(posA).toEqual(posB);
  });

  it('10. guards safely against NaN, Infinity, negative, or malformed inputs without throwing or producing NaN', () => {
    const weirdProfile = computeDaoEcosystemReactionProfile({
      population: Number.NaN,
      activeLaws: [null as unknown as ReturnType<typeof getDaoLawById>],
      heroAvatarLaw: undefined,
    });

    expect(weirdProfile.pilgrimCount).toBe(MIN_PILGRIM_COUNT);
    expect(weirdProfile.swarmCount).toBe(MIN_SWARM_COUNT);
    expect(Number.isFinite(weirdProfile.pilgrimSpeed)).toBe(true);
    expect(Number.isFinite(weirdProfile.swarmSpeed)).toBe(true);
    expect(Number.isFinite(weirdProfile.templeLanternPulseHz)).toBe(true);

    const negProfile = computeDaoEcosystemReactionProfile({
      population: -5000,
    });
    expect(negProfile.pilgrimCount).toBe(MIN_PILGRIM_COUNT);

    const badPos = evaluateSurfaceAgentPosition(
      {
        id: Number.NaN,
        orbitAngleOffset: Number.POSITIVE_INFINITY,
        latBandDeg: Number.NEGATIVE_INFINITY,
        speedMultiplier: Number.NaN,
        altitudeOffset: -999,
      },
      Number.NaN,
      Number.POSITIVE_INFINITY,
      true,
      Number.NaN,
    );

    expect(Number.isFinite(badPos.x)).toBe(true);
    expect(Number.isFinite(badPos.y)).toBe(true);
    expect(Number.isFinite(badPos.z)).toBe(true);
    expect(Number.isFinite(badPos.scalePulse)).toBe(true);
  });
});
