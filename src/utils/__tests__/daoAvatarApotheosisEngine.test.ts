import { describe, expect, it } from 'vitest';
import {
  computeDaoAvatarApotheosisProfile,
  evaluateAvatarAnimationFrame,
} from '../daoAvatarApotheosisEngine';
import {
  SUPREME_DAO_PILLARS,
  getDaoLawById,
  type AvatarHaloStyle,
} from '../threeThousandDaosEngine';

describe('daoAvatarApotheosisEngine (Phase 45 - Living 3D Dao Avatar Apotheosis)', () => {
  it('1. returns a clean unmanifested profile when heroAvatarLaw is null or undefined', () => {
    const nullProfile = computeDaoAvatarApotheosisProfile({ heroAvatarLaw: null });
    const undefinedProfile = computeDaoAvatarApotheosisProfile({});

    expect(nullProfile.isManifested).toBe(false);
    expect(nullProfile.lawId).toBeNull();
    expect(nullProfile.haloStyle).toBeNull();
    expect(nullProfile.afterimageCount).toBe(0);
    expect(undefinedProfile.isManifested).toBe(false);
  });

  it('2. manifests Supreme Dao of Time (law #1) with chronos_gears halo and 3 trailing afterimages', () => {
    const timeLaw = getDaoLawById(1);
    const profile = computeDaoAvatarApotheosisProfile({
      heroAvatarLaw: timeLaw,
      totalAvatarsManifested: 1,
      heroPower: 500,
    });

    expect(profile.isManifested).toBe(true);
    expect(profile.lawId).toBe(1);
    expect(profile.primaryPillar).toBe('time');
    expect(profile.haloStyle).toBe('chronos_gears');
    expect(profile.afterimageCount).toBe(3);
    expect(profile.coreBodyHex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('3. maps all 12 Supreme Dao Laws (1..12) to all 12 distinct 3D AvatarHaloStyle archetypes', () => {
    const seenHaloStyles = new Set<AvatarHaloStyle>();

    for (let id = 1; id <= 12; id += 1) {
      const law = getDaoLawById(id);
      const profile = computeDaoAvatarApotheosisProfile({ heroAvatarLaw: law });

      expect(profile.isManifested).toBe(true);
      expect(profile.haloStyle).not.toBeNull();
      if (profile.haloStyle) {
        seenHaloStyles.add(profile.haloStyle);
      }
    }

    expect(seenHaloStyles.size).toBe(SUPREME_DAO_PILLARS.length);
  });

  it('4. manifests procedural lesser laws (e.g. law #2450) with valid secondary geometry and symmetry order', () => {
    const lesserLaw = getDaoLawById(2450);
    const profile = computeDaoAvatarApotheosisProfile({
      heroAvatarLaw: lesserLaw,
      totalAvatarsManifested: 4,
    });

    expect(profile.isManifested).toBe(true);
    expect(profile.lawId).toBe(2450);
    expect(profile.secondaryGeometry).not.toBeNull();
    expect(profile.symmetryOrder).toBeGreaterThanOrEqual(3);
    expect(profile.symmetryOrder).toBeLessThanOrEqual(12);
  });

  it('5. scales haloScale smoothly with totalAvatarsManifested and heroPower within [1.0, 2.2]', () => {
    const law = getDaoLawById(8); // Sword
    const baseProfile = computeDaoAvatarApotheosisProfile({
      heroAvatarLaw: law,
      totalAvatarsManifested: 1,
      heroPower: 0,
    });
    const midProfile = computeDaoAvatarApotheosisProfile({
      heroAvatarLaw: law,
      totalAvatarsManifested: 25,
      heroPower: 5000,
    });
    const maxProfile = computeDaoAvatarApotheosisProfile({
      heroAvatarLaw: law,
      totalAvatarsManifested: 3000,
      heroPower: 9_999_999,
    });

    expect(baseProfile.haloScale).toBeGreaterThanOrEqual(1.0);
    expect(midProfile.haloScale).toBeGreaterThan(baseProfile.haloScale);
    expect(maxProfile.haloScale).toBeLessThanOrEqual(2.2);
  });

  it('6. clamps auraParticleCount within the mobile-safe [12, 48] budget across all laws', () => {
    for (const id of [1, 4, 6, 12, 145, 1600, 2999]) {
      const profile = computeDaoAvatarApotheosisProfile({
        heroAvatarLaw: getDaoLawById(id),
      });
      expect(profile.auraParticleCount).toBeGreaterThanOrEqual(12);
      expect(profile.auraParticleCount).toBeLessThanOrEqual(48);
    }
  });

  it('7. formats bilingual Persian and English Living Avatar titles cleanly', () => {
    const law = getDaoLawById(5); // Flame
    const profile = computeDaoAvatarApotheosisProfile({ heroAvatarLaw: law });

    expect(profile.titleFa).toContain('مظهر زنده');
    expect(profile.titleFa).toContain(law!.nameFa);
    expect(profile.titleEn).toBe(`Living Avatar of ${law!.nameEn}`);
  });

  it('8. computes smooth bounded animation frame states in evaluateAvatarAnimationFrame', () => {
    const profile = computeDaoAvatarApotheosisProfile({
      heroAvatarLaw: getDaoLawById(3), // Life (living_wings)
    });

    const frame = evaluateAvatarAnimationFrame(profile, 4.25);

    expect(Math.abs(frame.hoverY)).toBeLessThanOrEqual(profile.hoverAmplitude + 1e-6);
    expect(Math.abs(frame.wingFlapRad)).toBeLessThanOrEqual(0.3);
    expect(frame.pulseScale).toBeGreaterThanOrEqual(0.95);
    expect(frame.pulseScale).toBeLessThanOrEqual(1.05);
  });

  it('9. is 100% deterministic for identical inputs', () => {
    const law = getDaoLawById(777);
    const p1 = computeDaoAvatarApotheosisProfile({
      heroAvatarLaw: law,
      totalAvatarsManifested: 12,
      heroPower: 1800,
    });
    const p2 = computeDaoAvatarApotheosisProfile({
      heroAvatarLaw: law,
      totalAvatarsManifested: 12,
      heroPower: 1800,
    });

    expect(p1).toEqual(p2);
    expect(evaluateAvatarAnimationFrame(p1, 9.5)).toEqual(
      evaluateAvatarAnimationFrame(p2, 9.5),
    );
  });

  it('10. guards against NaN, Infinity, and negative inputs without throwing or producing NaN', () => {
    const law = getDaoLawById(12);
    const profile = computeDaoAvatarApotheosisProfile({
      heroAvatarLaw: law,
      totalAvatarsManifested: Number.NaN,
      heroPower: -9999,
    });

    expect(Number.isFinite(profile.haloScale)).toBe(true);
    expect(profile.haloScale).toBeGreaterThanOrEqual(1.0);

    const nanFrame = evaluateAvatarAnimationFrame(profile, Number.NaN);
    const infFrame = evaluateAvatarAnimationFrame(profile, Number.POSITIVE_INFINITY);

    expect(nanFrame.hoverY).toBe(0);
    expect(nanFrame.pulseScale).toBe(1);
    expect(infFrame.hoverY).toBe(0);
    expect(Number.isFinite(infFrame.haloSpinRad)).toBe(true);
  });
});
