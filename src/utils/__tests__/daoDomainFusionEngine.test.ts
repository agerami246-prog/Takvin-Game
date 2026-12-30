import { describe, expect, it } from 'vitest';
import { getDaoLawById } from '../threeThousandDaosEngine';
import {
  computeAvatarDomainProfile,
  evaluateDomainFusionFrame,
  resolveDaoFusionProfile,
} from '../daoDomainFusionEngine';
import {
  AVATAR_DOMAIN_DOME_NAME,
  buildDomainAndFusion3DGroup,
  DAO_DOMAIN_FUSION_ROOT_NAME,
  DAO_FUSION_PHENOMENON_NAME,
  disposeDomainAndFusion3DGroup,
  updateDomainAndFusion3DGroup,
} from '../daoDomainFusion3DBuilder';

describe('daoDomainFusionEngine & daoDomainFusion3DBuilder (Phase 46)', () => {
  it('1. returns inactive avatar domain with safe defaults when heroAvatarLaw is null or undefined', () => {
    const profileNull = computeAvatarDomainProfile(null, 0);
    const profileUndef = computeAvatarDomainProfile(undefined, undefined);

    expect(profileNull.active).toBe(false);
    expect(profileNull.lawId).toBeNull();
    expect(profileNull.domeRadiusScale).toBeGreaterThanOrEqual(0.38);
    expect(profileNull.domeRadiusScale).toBeLessThanOrEqual(0.72);
    expect(profileUndef).toEqual(profileNull);
  });

  it('2. computes active avatar domain scaling and clamps radius (0.38..0.72) and opacity (0.12..0.28)', () => {
    const timeLaw = getDaoLawById(1);
    const domainLow = computeAvatarDomainProfile(timeLaw, 1);
    const domainHigh = computeAvatarDomainProfile(timeLaw, 250);

    expect(domainLow.active).toBe(true);
    expect(domainLow.lawId).toBe(1);
    expect(domainHigh.domeRadiusScale).toBeGreaterThan(domainLow.domeRadiusScale);
    expect(domainLow.domeRadiusScale).toBeGreaterThanOrEqual(0.38);
    expect(domainHigh.domeRadiusScale).toBeLessThanOrEqual(0.72);
    expect(domainLow.domeOpacity).toBeGreaterThanOrEqual(0.12);
    expect(domainLow.domeOpacity).toBeLessThanOrEqual(0.28);
    expect(domainLow.runeRingCount).toBeGreaterThanOrEqual(1);
    expect(domainLow.runeRingCount).toBeLessThanOrEqual(3);
  });

  it('3. returns inactive fusion profile when 0 or 1 Dao law is active', () => {
    const emptyFusion = resolveDaoFusionProfile([]);
    const singleFusion = resolveDaoFusionProfile([getDaoLawById(1)]);

    expect(emptyFusion.active).toBe(false);
    expect(emptyFusion.phenomenonId).toBeNull();
    expect(emptyFusion.pairLawIds).toBeNull();
    expect(emptyFusion.resonanceScore).toBe(0);

    expect(singleFusion.active).toBe(false);
    expect(singleFusion.phenomenonId).toBeNull();
    expect(singleFusion.pairLawIds).toBeNull();
  });

  it('4. resolves order-independent iconic fusions (Time+Space, Life+Death, Flame+Lightning)', () => {
    const time = getDaoLawById(1);
    const space = getDaoLawById(2);
    const life = getDaoLawById(3);
    const death = getDaoLawById(4);
    const flame = getDaoLawById(5);
    const lightning = getDaoLawById(6);

    const ts1 = resolveDaoFusionProfile([time, space]);
    const ts2 = resolveDaoFusionProfile([space, time]);
    expect(ts1.active).toBe(true);
    expect(ts1.phenomenonId).toBe('spacetime_wormhole');
    expect(ts2.phenomenonId).toBe('spacetime_wormhole');
    expect(ts1.resonanceScore).toBe(100);

    const ld1 = resolveDaoFusionProfile([life, death]);
    const ld2 = resolveDaoFusionProfile([death, life]);
    expect(ld1.phenomenonId).toBe('samsara_yinyang');
    expect(ld2.phenomenonId).toBe('samsara_yinyang');
    expect(ld1.resonanceScore).toBe(98);

    const fl1 = resolveDaoFusionProfile([flame, lightning]);
    const fl2 = resolveDaoFusionProfile([lightning, flame]);
    expect(fl1.phenomenonId).toBe('plasma_tempest');
    expect(fl2.phenomenonId).toBe('plasma_tempest');
    expect(fl1.resonanceScore).toBe(95);
  });

  it('5. resolves remaining iconic fusions (Fate+Karma, Sword+Gravity, Soul+Chaos)', () => {
    const gravity = getDaoLawById(7);
    const sword = getDaoLawById(8);
    const fate = getDaoLawById(9);
    const karma = getDaoLawById(10);
    const soul = getDaoLawById(11);
    const chaos = getDaoLawById(12);

    const fk = resolveDaoFusionProfile([karma, fate]);
    expect(fk.phenomenonId).toBe('destiny_loom');
    expect(fk.resonanceScore).toBe(96);

    const sg = resolveDaoFusionProfile([sword, gravity]);
    expect(sg.phenomenonId).toBe('graviton_sword_storm');
    expect(sg.resonanceScore).toBe(92);

    const sc = resolveDaoFusionProfile([chaos, soul]);
    expect(sc.phenomenonId).toBe('astral_void_nebula');
    expect(sc.resonanceScore).toBe(94);
  });

  it('6. resolves procedural harmonic_resonance fusion for arbitrary pairs among the 3,000 Daos', () => {
    const law412 = getDaoLawById(412);
    const law1888 = getDaoLawById(1888);

    const fusion = resolveDaoFusionProfile([law412, law1888]);
    expect(fusion.active).toBe(true);
    expect(fusion.phenomenonId).toBe('harmonic_resonance');
    expect(fusion.pairLawIds).toEqual([412, 1888]);
    expect(fusion.resonanceScore).toBeGreaterThanOrEqual(70);
    expect(fusion.resonanceScore).toBeLessThanOrEqual(90);
    expect(fusion.arcCount).toBeGreaterThanOrEqual(4);
    expect(fusion.arcCount).toBeLessThanOrEqual(12);
  });

  it('7. evaluates smooth bounded DomainFusionFrameState across animation timestamps', () => {
    const domain = computeAvatarDomainProfile(getDaoLawById(1), 5);
    const fusion = resolveDaoFusionProfile([getDaoLawById(1), getDaoLawById(2)]);

    const frame0 = evaluateDomainFusionFrame(domain, fusion, 0);
    const frame3 = evaluateDomainFusionFrame(domain, fusion, 3.25);

    expect(frame0.domainSpinRad).toBe(0);
    expect(frame3.domainSpinRad).toBeGreaterThan(0);
    expect(frame3.domainSpinRad).toBeLessThan(Math.PI * 2);
    expect(frame3.domainPulseScale).toBeGreaterThanOrEqual(0.95);
    expect(frame3.domainPulseScale).toBeLessThanOrEqual(1.05);
    expect(frame3.fusionPulseOpacity).toBeGreaterThanOrEqual(0.65);
    expect(frame3.fusionPulseOpacity).toBeLessThanOrEqual(1.0);
  });

  it('8. guarantees deterministic repeatability for identical inputs', () => {
    const lawA = getDaoLawById(777);
    const lawB = getDaoLawById(2450);

    const d1 = computeAvatarDomainProfile(lawA, 12);
    const d2 = computeAvatarDomainProfile(lawA, 12);
    expect(d1).toEqual(d2);

    const f1 = resolveDaoFusionProfile([lawA, lawB]);
    const f2 = resolveDaoFusionProfile([lawA, lawB]);
    expect(f1).toEqual(f2);
  });

  it('9. guards against NaN, Infinity, negative, and malformed inputs without throwing', () => {
    const domain = computeAvatarDomainProfile(getDaoLawById(5), Number.NaN);
    expect(domain.active).toBe(true);
    expect(Number.isFinite(domain.domeRadiusScale)).toBe(true);

    const frameNaN = evaluateDomainFusionFrame(
      domain,
      resolveDaoFusionProfile([getDaoLawById(1), getDaoLawById(2)]),
      Number.NaN,
    );
    const frameInf = evaluateDomainFusionFrame(
      domain,
      resolveDaoFusionProfile([getDaoLawById(1), getDaoLawById(2)]),
      Number.POSITIVE_INFINITY,
    );

    expect(frameNaN.domainSpinRad).toBe(0);
    expect(frameInf.domainSpinRad).toBe(0);
    expect(Number.isFinite(frameNaN.domainPulseScale)).toBe(true);
    expect(Number.isFinite(frameInf.fusionPulseOpacity)).toBe(true);
  });

  it('10. builds, animates, and disposes 3D domain dome and fusion phenomenon groups cleanly', () => {
    const domain = computeAvatarDomainProfile(getDaoLawById(2), 4);
    const fusion = resolveDaoFusionProfile([getDaoLawById(1), getDaoLawById(2)]);

    const group = buildDomainAndFusion3DGroup(domain, fusion, 420);
    expect(group.name).toBe(DAO_DOMAIN_FUSION_ROOT_NAME);

    const domeObj = group.getObjectByName(AVATAR_DOMAIN_DOME_NAME);
    const fusionObj = group.getObjectByName(DAO_FUSION_PHENOMENON_NAME);
    expect(domeObj).toBeDefined();
    expect(fusionObj).toBeDefined();

    updateDomainAndFusion3DGroup(group, domain, fusion, 2.4);
    expect(domeObj?.rotation.y).toBeGreaterThan(0);
    expect(fusionObj?.rotation.y).toBeGreaterThan(0);

    expect(() => disposeDomainAndFusion3DGroup(group)).not.toThrow();
  });
});
