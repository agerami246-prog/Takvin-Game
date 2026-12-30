import { describe, expect, it } from 'vitest';
import {
  classifySpeciesBodyTier,
  computeSpeciesBodyEvolutionProfile,
  evaluateSpeciesBodyAnimation,
  type SpeciesBodyAnimationState,
  type SpeciesBodyFormTier,
} from '../speciesBodyEvolution3DEngine';
import { getDaoLawById, type DaoLawDefinition } from '../threeThousandDaosEngine';

describe('speciesBodyEvolution3DEngine', () => {
  it('classifies all 5 SpeciesBodyFormTier eras monotonically across evolutionStage and population', () => {
    const expectedTiers: SpeciesBodyFormTier[] = [
      'primordial_beast',
      'tribal_warrior',
      'armored_vanguard',
      'crystalline_ascendant',
      'celestial_sovereign',
    ];

    expectedTiers.forEach((tier, idx) => {
      const byStage = classifySpeciesBodyTier({ evolutionStage: idx, population: 0 });
      expect(byStage.formTier).toBe(tier);
      expect(byStage.tierIndex).toBe(idx);
    });

    const popSamples = [0, 500, 5_000, 50_000, 250_000];
    popSamples.forEach((population, idx) => {
      const byPop = classifySpeciesBodyTier({ evolutionStage: 0, population });
      expect(byPop.formTier).toBe(expectedTiers[idx]);
      expect(byPop.tierIndex).toBe(idx);
    });
  });

  it('enforces hunched posture strictly in primordial_beast and upright bounded proportions across tiers 1..4', () => {
    const profiles = [0, 1, 2, 3, 4].map((stage) =>
      computeSpeciesBodyEvolutionProfile({ evolutionStage: stage }),
    );

    expect(profiles[0].formTier).toBe('primordial_beast');
    expect(profiles[0].posturePitchRad).toBe(0.38);
    expect(profiles[0].posturePitchRad).toBeGreaterThan(0);

    for (let i = 1; i < profiles.length; i += 1) {
      expect(profiles[i].posturePitchRad).toBe(0);
      expect(profiles[i].heightScale).toBeGreaterThan(profiles[i - 1].heightScale);
      expect(profiles[i].shoulderWidthScale).toBeGreaterThan(profiles[i - 1].shoulderWidthScale);
    }

    for (const p of profiles) {
      expect(p.heightScale).toBeGreaterThanOrEqual(0.72);
      expect(p.heightScale).toBeLessThanOrEqual(1.38);
      expect(p.shoulderWidthScale).toBeGreaterThanOrEqual(0.85);
      expect(p.shoulderWidthScale).toBeLessThanOrEqual(1.35);
    }
  });

  it('progresses hoverHeight accurately across grounded, crystalline, and sovereign tiers', () => {
    const hoverValues = [0, 1, 2, 3, 4].map(
      (stage) => computeSpeciesBodyEvolutionProfile({ evolutionStage: stage }).hoverHeight,
    );

    expect(hoverValues).toEqual([0, 0, 0, 0.12, 0.28]);
  });

  it('unlocks armor plates, floating weapons, and energy wings at exact evolutionary tiers', () => {
    const profiles = [0, 1, 2, 3, 4].map((stage) =>
      computeSpeciesBodyEvolutionProfile({ evolutionStage: stage }),
    );

    expect(profiles.map((p) => p.hasArmorPlates)).toEqual([false, false, true, true, true]);
    expect(profiles.map((p) => p.hasFloatingWeapon)).toEqual([false, false, false, true, true]);
    expect(profiles.map((p) => p.hasEnergyWings)).toEqual([false, false, false, false, true]);

    for (let i = 0; i < 4; i += 1) {
      expect(profiles[i].wingFlapHz).toBe(0);
    }
    expect(profiles[4].wingFlapHz).toBeGreaterThanOrEqual(1.2);
    expect(profiles[4].wingFlapHz).toBeLessThanOrEqual(2.8);
  });

  it('mutates Dao accent colors and enables hasDaoHaloCrest from Law of Time, Law of Flame, and procedural law #2222', () => {
    const lawOfTime = getDaoLawById(1);
    const lawOfFlame = getDaoLawById(5);
    const proceduralLaw = getDaoLawById(2222);

    const timeProfile = computeSpeciesBodyEvolutionProfile({
      evolutionStage: 0,
      activeDaoLaw: lawOfTime,
    });
    const flameProfile = computeSpeciesBodyEvolutionProfile({
      evolutionStage: 2,
      activeDaoLaw: lawOfFlame,
    });
    const procProfile = computeSpeciesBodyEvolutionProfile({
      evolutionStage: 4,
      activeDaoLaw: proceduralLaw,
    });

    expect(timeProfile.daoAccentHex).toBe(lawOfTime.visualDna.primaryHex);
    expect(timeProfile.daoSecondaryHex).toBe(lawOfTime.visualDna.secondaryHex);
    expect(timeProfile.hasDaoHaloCrest).toBe(true);

    expect(flameProfile.daoAccentHex).toBe(lawOfFlame.visualDna.primaryHex);
    expect(flameProfile.daoSecondaryHex).toBe(lawOfFlame.visualDna.secondaryHex);
    expect(flameProfile.hasDaoHaloCrest).toBe(true);
    expect(flameProfile.daoAccentHex).not.toBe(timeProfile.daoAccentHex);

    expect(procProfile.daoAccentHex).toBe(proceduralLaw.visualDna.primaryHex);
    expect(procProfile.daoSecondaryHex).toBe(proceduralLaw.visualDna.secondaryHex);
    expect(procProfile.hasDaoHaloCrest).toBe(true);

    for (const p of [timeProfile, flameProfile, procProfile]) {
      expect(p.emissiveIntensity).toBeGreaterThanOrEqual(0.2);
      expect(p.emissiveIntensity).toBeLessThanOrEqual(2.0);
    }
  });

  it('uses era fallback hex colors and tier-gated halo crest when activeDaoLaw is null', () => {
    const hexPattern = /^#[0-9a-fA-F]{6}$/;
    const profiles = [0, 1, 2, 3, 4].map((stage) =>
      computeSpeciesBodyEvolutionProfile({ evolutionStage: stage, activeDaoLaw: null }),
    );

    expect(profiles.map((p) => p.hasDaoHaloCrest)).toEqual([false, false, false, true, true]);
    for (const p of profiles) {
      expect(p.bodyBaseHex).toMatch(hexPattern);
      expect(p.armorHex).toMatch(hexPattern);
      expect(p.daoAccentHex).toMatch(hexPattern);
      expect(p.daoSecondaryHex).toMatch(hexPattern);
      expect(p.emissiveIntensity).toBeGreaterThanOrEqual(0.2);
      expect(p.emissiveIntensity).toBeLessThanOrEqual(2.0);
    }
  });

  it('returns exact bilingual titleFa and titleEn for all 5 body evolution forms', () => {
    const expectedTitles = [
      { fa: 'موجود بدوی', en: 'Primordial Creature' },
      { fa: 'جنگجوی قبیلهای', en: 'Tribal Warrior' },
      { fa: 'پیشقراول زرهپوش', en: 'Armored Vanguard' },
      { fa: 'صعودکرده بلورین', en: 'Crystalline Ascendant' },
      { fa: 'فرمانروای آسمانی', en: 'Celestial Sovereign' },
    ];

    expectedTitles.forEach((expected, stage) => {
      const profile = computeSpeciesBodyEvolutionProfile({ evolutionStage: stage });
      expect(profile.titleFa).toBe(expected.fa);
      expect(profile.titleEn).toBe(expected.en);
    });
  });

  it('evaluates bounded evaluateSpeciesBodyAnimation outputs with zero wingFlapRad when unwinged and zero-alloc buffer support', () => {
    const unwinged = computeSpeciesBodyEvolutionProfile({ evolutionStage: 2 });
    const winged = computeSpeciesBodyEvolutionProfile({ evolutionStage: 4 });

    const unwingedAnim = evaluateSpeciesBodyAnimation(unwinged, 3.25);
    expect(unwingedAnim.wingFlapRad).toBe(0);
    expect(unwingedAnim.weaponOrbitRad).toBe(0);
    expect(unwingedAnim.crestSpinRad).toBe(0);
    expect(Math.abs(unwingedAnim.bobY)).toBeLessThan(0.1);
    expect(unwingedAnim.breathScale).toBeGreaterThan(0.95);
    expect(unwingedAnim.breathScale).toBeLessThan(1.05);

    const wingedAnim = evaluateSpeciesBodyAnimation(winged, 0.13);
    expect(wingedAnim.wingFlapRad).not.toBe(0);
    expect(Math.abs(wingedAnim.wingFlapRad)).toBeLessThanOrEqual(0.42);
    expect(wingedAnim.bobY).toBeGreaterThan(0.15);
    expect(wingedAnim.bobY).toBeLessThan(0.45);
    expect(wingedAnim.weaponOrbitRad).toBeGreaterThanOrEqual(0);
    expect(wingedAnim.weaponOrbitRad).toBeLessThan(Math.PI * 2);
    expect(wingedAnim.crestSpinRad).toBeGreaterThanOrEqual(0);
    expect(wingedAnim.crestSpinRad).toBeLessThan(Math.PI * 2);

    const outBuffer: SpeciesBodyAnimationState = {
      bobY: -99,
      breathScale: -99,
      wingFlapRad: -99,
      weaponOrbitRad: -99,
      crestSpinRad: -99,
    };
    const returned = evaluateSpeciesBodyAnimation(winged, 0.13, outBuffer);
    expect(returned).toBe(outBuffer);
    expect(outBuffer).toEqual(wingedAnim);
  });

  it('is strictly deterministic across repeated invocations and bounded across speciesSeed variations', () => {
    const law = getDaoLawById(2222);
    const first = computeSpeciesBodyEvolutionProfile({
      evolutionStage: 4,
      population: 300_000,
      activeDaoLaw: law,
      speciesSeed: 777,
    });
    const second = computeSpeciesBodyEvolutionProfile({
      evolutionStage: 4,
      population: 300_000,
      activeDaoLaw: law,
      speciesSeed: 777,
    });
    expect(first).toEqual(second);

    const animA = evaluateSpeciesBodyAnimation(first, 12.5);
    const animB = evaluateSpeciesBodyAnimation(second, 12.5);
    expect(animA).toEqual(animB);

    const altSeed = computeSpeciesBodyEvolutionProfile({
      evolutionStage: 4,
      population: 300_000,
      activeDaoLaw: law,
      speciesSeed: 9999,
    });
    expect(altSeed.heightScale).toBeGreaterThanOrEqual(0.72);
    expect(altSeed.heightScale).toBeLessThanOrEqual(1.38);
    expect(altSeed.wingFlapHz).toBeGreaterThanOrEqual(1.2);
    expect(altSeed.wingFlapHz).toBeLessThanOrEqual(2.8);
  });

  it('guards against NaN, Infinity, negative, empty, and malformed inputs without throwing', () => {
    expect(classifySpeciesBodyTier({})).toEqual({
      formTier: 'primordial_beast',
      tierIndex: 0,
    });
    expect(classifySpeciesBodyTier({ evolutionStage: Number.NaN, population: -5000 })).toEqual({
      formTier: 'primordial_beast',
      tierIndex: 0,
    });
    expect(
      classifySpeciesBodyTier({
        evolutionStage: Number.POSITIVE_INFINITY,
        population: Number.NEGATIVE_INFINITY,
      }),
    ).toEqual({
      formTier: 'primordial_beast',
      tierIndex: 0,
    });

    const corruptDao = {
      id: 99999,
      visualDna: {
        primaryHex: 'not-a-hex',
        secondaryHex: '',
        emissiveIntensity: Number.POSITIVE_INFINITY,
        pulseFrequency: Number.NaN,
      },
    } as unknown as DaoLawDefinition;

    const safeProfile = computeSpeciesBodyEvolutionProfile({
      evolutionStage: Number.NaN,
      population: -100,
      activeDaoLaw: corruptDao,
      speciesSeed: Number.POSITIVE_INFINITY,
    });

    expect(safeProfile.formTier).toBe('primordial_beast');
    expect(safeProfile.daoAccentHex).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(safeProfile.daoSecondaryHex).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(Number.isFinite(safeProfile.emissiveIntensity)).toBe(true);
    expect(safeProfile.emissiveIntensity).toBeGreaterThanOrEqual(0.2);
    expect(safeProfile.emissiveIntensity).toBeLessThanOrEqual(2.0);

    const nanAnim = evaluateSpeciesBodyAnimation(safeProfile, Number.NaN);
    const infAnim = evaluateSpeciesBodyAnimation(safeProfile, Number.POSITIVE_INFINITY);
    const zeroAnim = evaluateSpeciesBodyAnimation(safeProfile, 0);
    expect(nanAnim).toEqual(zeroAnim);
    expect(infAnim).toEqual(zeroAnim);
    expect(Number.isFinite(nanAnim.bobY)).toBe(true);
    expect(Number.isFinite(nanAnim.breathScale)).toBe(true);
  });
});
