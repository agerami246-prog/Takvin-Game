import { describe, expect, it } from 'vitest';
import {
  computeDaoCombatVfxProfile,
  evaluateCombatVfxFrame,
  resolveCombatVfxArchetype,
  type DaoCombatVfxArchetype,
} from '../daoCombatVfxEngine';
import { SUPREME_DAO_PILLARS, getDaoLawById } from '../threeThousandDaosEngine';

describe('daoCombatVfxEngine (Phase 48 - 3D Dao Manifestation Combat VFX & Physical Law Effects)', () => {
  it('1. returns an inactive neutral profile when no hero avatar or active planet law is provided', () => {
    const emptyProfile = computeDaoCombatVfxProfile({});
    const nullProfile = computeDaoCombatVfxProfile({
      heroAvatarLaw: null,
      activePlanetLaws: [],
    });

    expect(emptyProfile.active).toBe(false);
    expect(emptyProfile.lawId).toBeNull();
    expect(emptyProfile.vfxArchetype).toBeNull();
    expect(emptyProfile.enemyTimeScale).toBe(1.0);
    expect(emptyProfile.enemyPullStrength).toBe(0);
    expect(nullProfile.active).toBe(false);
  });

  it('2. deterministically maps all 12 Supreme Pillars to 12 unique DaoCombatVfxArchetype values', () => {
    const seen = new Set<DaoCombatVfxArchetype>();
    for (const pillar of SUPREME_DAO_PILLARS) {
      const archetype = resolveCombatVfxArchetype(pillar.id);
      expect(typeof archetype).toBe('string');
      seen.add(archetype);
    }
    expect(seen.size).toBe(12);
  });

  it('3. prioritizes heroAvatarLaw over activePlanetLaws when both are present', () => {
    const heroLaw = getDaoLawById(8); // Sword
    const planetLaw = getDaoLawById(1); // Time
    const profile = computeDaoCombatVfxProfile({
      heroAvatarLaw: heroLaw,
      activePlanetLaws: [planetLaw],
    });

    expect(profile.active).toBe(true);
    expect(profile.lawId).toBe(8);
    expect(profile.primaryPillar).toBe('sword');
    expect(profile.vfxArchetype).toBe('sword_qi_barrage');
  });

  it('4. falls back cleanly to activePlanetLaws[0] when heroAvatarLaw is null', () => {
    const flameLaw = getDaoLawById(5); // Flame
    const profile = computeDaoCombatVfxProfile({
      heroAvatarLaw: null,
      activePlanetLaws: [flameLaw, getDaoLawById(6)],
    });

    expect(profile.active).toBe(true);
    expect(profile.lawId).toBe(5);
    expect(profile.primaryPillar).toBe('flame');
    expect(profile.vfxArchetype).toBe('flame_meteor_pillar');
  });

  it('5. produces time_stasis_cage and strong enemy slow (enemyTimeScale <= 0.3) for Supreme Dao of Time (law #1)', () => {
    const timeLaw = getDaoLawById(1);
    const profile = computeDaoCombatVfxProfile({ heroAvatarLaw: timeLaw });

    expect(profile.active).toBe(true);
    expect(profile.vfxArchetype).toBe('time_stasis_cage');
    expect(profile.enemyTimeScale).toBeGreaterThanOrEqual(0.2);
    expect(profile.enemyTimeScale).toBeLessThanOrEqual(0.3);
  });

  it('6. produces strong enemyPullStrength for Gravity (law #7) and Chaos (law #12)', () => {
    const gravityProfile = computeDaoCombatVfxProfile({ heroAvatarLaw: getDaoLawById(7) });
    const chaosProfile = computeDaoCombatVfxProfile({ heroAvatarLaw: getDaoLawById(12) });
    const lifeProfile = computeDaoCombatVfxProfile({ heroAvatarLaw: getDaoLawById(3) });

    expect(gravityProfile.vfxArchetype).toBe('gravity_well_pull');
    expect(gravityProfile.enemyPullStrength).toBeGreaterThanOrEqual(0.8);
    expect(chaosProfile.vfxArchetype).toBe('chaos_void_collapse');
    expect(chaosProfile.enemyPullStrength).toBeGreaterThanOrEqual(0.7);
    expect(gravityProfile.enemyPullStrength).toBeGreaterThan(lifeProfile.enemyPullStrength);
  });

  it('7. resolves procedural lesser laws (e.g. law #2345) with distinct secondaryPillar and bounded elementCount [3..12]', () => {
    const lesserLaw = getDaoLawById(2345);
    const profile = computeDaoCombatVfxProfile({ heroAvatarLaw: lesserLaw });

    expect(profile.active).toBe(true);
    expect(profile.lawId).toBe(2345);
    expect(profile.secondaryPillar).not.toBeNull();
    expect(profile.secondaryPillar).not.toBe(profile.primaryPillar);
    expect(profile.elementCount).toBeGreaterThanOrEqual(3);
    expect(profile.elementCount).toBeLessThanOrEqual(12);
    expect(profile.burstCycleSeconds).toBeGreaterThanOrEqual(1.6);
    expect(profile.burstCycleSeconds).toBeLessThanOrEqual(3.6);
  });

  it('8. evaluates smooth bounded CombatVfxFrameState values across cycle phases (0, 0.5, 10)', () => {
    const profile = computeDaoCombatVfxProfile({ heroAvatarLaw: getDaoLawById(1) });

    for (const t of [0, 0.5, 10]) {
      const frame = evaluateCombatVfxFrame(profile, t);
      expect(frame.cycleProgress).toBeGreaterThanOrEqual(0);
      expect(frame.cycleProgress).toBeLessThanOrEqual(1);
      expect(frame.shockwaveScale).toBeGreaterThanOrEqual(0.2);
      expect(frame.shockwaveScale).toBeLessThanOrEqual(1.8);
      expect(frame.slashTravelOffset).toBeGreaterThanOrEqual(-1);
      expect(frame.slashTravelOffset).toBeLessThanOrEqual(1);
      expect(frame.opacity).toBeGreaterThanOrEqual(0);
      expect(frame.opacity).toBeLessThanOrEqual(1);
      expect(frame.enemySlowMultiplier).toBe(profile.enemyTimeScale);
      expect(frame.pullDisplacement).toBeGreaterThanOrEqual(0);
      expect(frame.pullDisplacement).toBeLessThanOrEqual(1);
    }
  });

  it('9. is 100% deterministic for identical inputs across profile and frame evaluations', () => {
    const law = getDaoLawById(1444);
    const p1 = computeDaoCombatVfxProfile({ heroAvatarLaw: law, combatIntensity: 1.35 });
    const p2 = computeDaoCombatVfxProfile({ heroAvatarLaw: law, combatIntensity: 1.35 });

    expect(p1).toEqual(p2);
    expect(evaluateCombatVfxFrame(p1, 3.75)).toEqual(evaluateCombatVfxFrame(p2, 3.75));
  });

  it('10. guards against NaN, Infinity, negative, and empty inputs without producing NaN', () => {
    const profile = computeDaoCombatVfxProfile({
      heroAvatarLaw: getDaoLawById(9),
      combatIntensity: Number.NaN,
    });
    expect(Number.isFinite(profile.intensity)).toBe(true);
    expect(profile.intensity).toBeGreaterThanOrEqual(0.6);
    expect(profile.intensity).toBeLessThanOrEqual(2.2);

    const nanFrame = evaluateCombatVfxFrame(profile, Number.NaN);
    const infFrame = evaluateCombatVfxFrame(profile, Number.POSITIVE_INFINITY);
    const negFrame = evaluateCombatVfxFrame(profile, -42);

    expect(nanFrame.cycleProgress).toBe(0);
    expect(infFrame.cycleProgress).toBe(0);
    expect(negFrame.cycleProgress).toBe(0);
    expect(Number.isFinite(nanFrame.shockwaveScale)).toBe(true);
    expect(Number.isFinite(infFrame.spinRad)).toBe(true);
    expect(Number.isFinite(negFrame.enemySlowMultiplier)).toBe(true);
  });
});
