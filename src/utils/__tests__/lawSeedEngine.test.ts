import { describe, expect, it } from 'vitest';
import { LEGACY_SEED_IDS } from '../../config/seedSkins';
import { ALL_DAO_LAWS } from '../../data/daoLaws';
import { calculateProductionChains } from '../economyEngine';
import {
  classifyDaoLaw,
  DAO_DOMAIN_TAGS,
  DEFAULT_LAW_SEED_ID,
  evaluateDaoSynergies,
  getLawSeedMechanicalSummary,
  LAW_SEED_ENGINE_CONFIG,
  LAW_SEED_IDS,
  LAW_SEED_PROFILES,
  NEUTRAL_LAW_SEED_MODIFIERS,
  resolveLawSeedId,
  resolveLawSeedProfile,
} from '../lawSeedEngine';

describe('lawSeedEngine - 14 Law Seed profiles & fallback handling', () => {
  it('defines all 14 canonical Law Seeds with valid categories, bounded modifiers, exclusive guilds, and favored Dao tags', () => {
    expect(LAW_SEED_IDS).toHaveLength(14);
    expect(Object.keys(LAW_SEED_PROFILES)).toHaveLength(14);
    expect(LAW_SEED_IDS).toEqual(LEGACY_SEED_IDS);

    const validCategories = new Set(['tech', 'arcane', 'bio', 'balanced']);
    const validTagSet = new Set(DAO_DOMAIN_TAGS);

    for (const seedId of LAW_SEED_IDS) {
      const profile = LAW_SEED_PROFILES[seedId];
      expect(profile).toBeDefined();
      expect(profile.id).toBe(seedId);
      expect(profile.nameFa.trim().length).toBeGreaterThan(0);
      expect(validCategories.has(profile.category)).toBe(true);
      expect(profile.exclusiveBuildingOrGuildFa.trim().length).toBeGreaterThan(0);
      expect(profile.favoredDaoTags.length).toBeGreaterThanOrEqual(2);

      for (const tag of profile.favoredDaoTags) {
        expect(validTagSet.has(tag)).toBe(true);
      }

      const mods = [
        profile.economyBonus,
        profile.researchBonus,
        profile.militaryBonus,
        profile.originEnergyAffinity,
        profile.populationGrowthMod,
      ];
      for (const mod of mods) {
        expect(Number.isFinite(mod)).toBe(true);
        expect(mod).toBeGreaterThanOrEqual(LAW_SEED_ENGINE_CONFIG.minSeedModifier);
        expect(mod).toBeLessThanOrEqual(LAW_SEED_ENGINE_CONFIG.maxSeedModifier);
      }
    }
  });

  it('maps all 100 concrete seed_1..seed_100 IDs cleanly and falls back deterministically for unknown or missing IDs', () => {
    for (let i = 1; i <= 100; i += 1) {
      const resolved = resolveLawSeedId(`seed_${i}`);
      expect(resolved.usedFallback).toBe(false);
      expect(LAW_SEED_PROFILES[resolved.seedId]).toBeDefined();
    }

    // Legacy IDs resolve directly (including whitespace / casing)
    expect(resolveLawSeedId('  SCIENCE  ')).toEqual({
      seedId: 'science',
      usedFallback: false,
    });

    // Unknown, empty, null, undefined, or 'random' fall back safely and deterministically
    for (const badId of [undefined, null, '', '   ', 'random', 'unknown_seed_999', 'legacy_x']) {
      const resolved = resolveLawSeedId(badId);
      expect(resolved).toEqual({
        seedId: DEFAULT_LAW_SEED_ID,
        usedFallback: true,
      });
      expect(resolveLawSeedProfile(badId)).toEqual(LAW_SEED_PROFILES[DEFAULT_LAW_SEED_ID]);
    }
  });
});

describe('lawSeedEngine - deterministic Dao classification & synergy combos', () => {
  it('deterministically classifies registered 3,000 Dao laws and arbitrary custom Dao IDs into tags and tiers', () => {
    // Supreme laws from daoLaws.ts
    const timeSupreme = classifyDaoLaw('dao_1'); // قانون اعظم زمان
    expect(timeSupreme.tier).toBe('supreme');
    expect(timeSupreme.tags).toContain('time');

    const spaceSupreme = classifyDaoLaw('dao_2'); // قانون اعظم فضا
    expect(spaceSupreme.tier).toBe('supreme');
    expect(spaceSupreme.tags).toContain('space');

    // Major & Minor laws
    const fireMajor = classifyDaoLaw('dao_11'); // قانون بزرگ آتش ابدی
    expect(fireMajor.tier).toBe('major');
    expect(fireMajor.tags).toContain('fire');

    const minorLaw = classifyDaoLaw('dao_3000');
    expect(minorLaw.tier).toBe('minor');
    expect(minorLaw.tags.length).toBeGreaterThanOrEqual(1);
    expect(minorLaw.tags.length).toBeLessThanOrEqual(2);
    expect(DAO_DOMAIN_TAGS).toContain(minorLaw.primaryTag);

    // Custom / future / arbitrary IDs remain deterministic
    const customA = classifyDaoLaw('custom_plasma_flame_99', 'قانون شعله پلاسما');
    const customB = classifyDaoLaw('custom_plasma_flame_99', 'قانون شعله پلاسما');
    expect(customA).toEqual(customB);
    expect(customA.tags).toContain('fire');

    const unknownIdA = classifyDaoLaw('obscure_xyz_777');
    const unknownIdB = classifyDaoLaw('obscure_xyz_777');
    expect(unknownIdA).toEqual(unknownIdB);
    expect(DAO_DOMAIN_TAGS).toContain(unknownIdA.primaryTag);
  });

  it('returns neutral 1.0 synergy multipliers with no active combos when no Daos are comprehended', () => {
    const emptyEval = evaluateDaoSynergies({}, 'science');
    expect(emptyEval.totalComprehendedCount).toBe(0);
    expect(emptyEval.combatMultiplier).toBe(1);
    expect(emptyEval.economyMultiplier).toBe(1);
    expect(emptyEval.originEnergyMultiplier).toBe(1);
    expect(emptyEval.researchMultiplier).toBe(1);
    expect(emptyEval.activeCombos).toEqual([]);
    expect(emptyEval.activeCombosFa).toEqual([]);
  });

  it('activates Domain Tag Combos (3+ shared tag), Seed-Favored Resonance, and Cross-Tag Combos', () => {
    // Collect 3 space laws + 3 time laws deterministically from ALL_DAO_LAWS
    const spaceIds = ALL_DAO_LAWS.filter((l) => classifyDaoLaw(l.id).tags.includes('space'))
      .slice(0, 3)
      .map((l) => l.id);
    const timeIds = ALL_DAO_LAWS.filter((l) => classifyDaoLaw(l.id).tags.includes('time'))
      .slice(0, 3)
      .map((l) => l.id);

    expect(spaceIds).toHaveLength(3);
    expect(timeIds).toHaveLength(3);

    const comprehended: Record<string, number> = {};
    for (const id of [...spaceIds, ...timeIds]) {
      comprehended[id] = 80;
    }

    // Science favors ['space', 'time', 'tech']
    const favoredEval = evaluateDaoSynergies(comprehended, 'science');
    // Apocalyptic favors ['metal', 'life', 'fire'] (none of space/time)
    const unfavoredEval = evaluateDaoSynergies(comprehended, 'apocalyptic');

    expect(favoredEval.activeCombos.some((c) => c.id === 'tag_combo_space')).toBe(true);
    expect(favoredEval.activeCombos.some((c) => c.id === 'tag_combo_time')).toBe(true);
    expect(favoredEval.activeCombos.some((c) => c.id === 'cross_spacetime')).toBe(true);
    expect(favoredEval.activeCombos.some((c) => c.id === 'seed_favored_science')).toBe(true);
    expect(favoredEval.activeCombosFa.length).toBeGreaterThanOrEqual(4);

    // Favored seed achieves stronger synergy resonance from the exact same Dao set
    expect(favoredEval.favoredMatchCount).toBeGreaterThan(unfavoredEval.favoredMatchCount);
    expect(favoredEval.originEnergyMultiplier).toBeGreaterThan(unfavoredEval.originEnergyMultiplier);
    expect(favoredEval.researchMultiplier).toBeGreaterThan(unfavoredEval.researchMultiplier);
  });
});

describe('lawSeedEngine - bounded scaling safety & economyEngine integration', () => {
  it('stays finite and strictly bounded with zero NaN/Infinity/runaway even across hundreds or all 3,000 Daos', () => {
    const massiveDaos: Record<string, number> = {
      dao_corrupt_nan: Number.NaN,
      dao_corrupt_inf: Number.POSITIVE_INFINITY,
      dao_corrupt_neg: -250,
      dao_corrupt_huge: 999999,
    };
    for (let i = 1; i <= 500; i += 1) {
      massiveDaos[`dao_${i}`] = 100;
    }

    const eval500 = evaluateDaoSynergies(massiveDaos, 'magic');
    const summary500 = getLawSeedMechanicalSummary('magic', massiveDaos);

    // Also stress-test all 3,000 Dao laws at 100%
    const all3000Daos: Record<string, number> = {};
    for (const law of ALL_DAO_LAWS) {
      all3000Daos[law.id] = 100;
    }
    const eval3000 = evaluateDaoSynergies(all3000Daos, 'science');
    const summary3000 = getLawSeedMechanicalSummary('science', all3000Daos);

    for (const ev of [eval500, eval3000]) {
      expect(Number.isFinite(ev.combatMultiplier)).toBe(true);
      expect(Number.isFinite(ev.economyMultiplier)).toBe(true);
      expect(Number.isFinite(ev.originEnergyMultiplier)).toBe(true);
      expect(Number.isFinite(ev.researchMultiplier)).toBe(true);

      expect(ev.combatMultiplier).toBeGreaterThanOrEqual(1);
      expect(ev.combatMultiplier).toBeLessThanOrEqual(
        LAW_SEED_ENGINE_CONFIG.maxSynergyCombatMultiplier,
      );
      expect(ev.economyMultiplier).toBeGreaterThanOrEqual(1);
      expect(ev.economyMultiplier).toBeLessThanOrEqual(
        LAW_SEED_ENGINE_CONFIG.maxSynergyEconomyMultiplier,
      );
      expect(ev.originEnergyMultiplier).toBeGreaterThanOrEqual(1);
      expect(ev.originEnergyMultiplier).toBeLessThanOrEqual(
        LAW_SEED_ENGINE_CONFIG.maxSynergyOriginEnergyMultiplier,
      );
      expect(ev.researchMultiplier).toBeGreaterThanOrEqual(1);
      expect(ev.researchMultiplier).toBeLessThanOrEqual(
        LAW_SEED_ENGINE_CONFIG.maxSynergyResearchMultiplier,
      );
    }

    for (const summary of [summary500, summary3000]) {
      const eff = summary.effectiveModifiers;
      expect(Number.isFinite(eff.economyMultiplier)).toBe(true);
      expect(Number.isFinite(eff.researchMultiplier)).toBe(true);
      expect(Number.isFinite(eff.militaryMultiplier)).toBe(true);
      expect(Number.isFinite(eff.originEnergyMultiplier)).toBe(true);
      expect(Number.isFinite(eff.populationMultiplier)).toBe(true);

      expect(eff.economyMultiplier).toBeLessThanOrEqual(
        LAW_SEED_ENGINE_CONFIG.maxEffectiveEconomyMultiplier,
      );
      expect(eff.researchMultiplier).toBeLessThanOrEqual(
        LAW_SEED_ENGINE_CONFIG.maxEffectiveResearchMultiplier,
      );
      expect(eff.militaryMultiplier).toBeLessThanOrEqual(
        LAW_SEED_ENGINE_CONFIG.maxEffectiveMilitaryMultiplier,
      );
      expect(eff.originEnergyMultiplier).toBeLessThanOrEqual(
        LAW_SEED_ENGINE_CONFIG.maxEffectiveOriginEnergyMultiplier,
      );
      expect(eff.populationMultiplier).toBeLessThanOrEqual(
        LAW_SEED_ENGINE_CONFIG.maxEffectivePopulationMultiplier,
      );
    }
  });

  it('wires cleanly into economyEngine while keeping neutral 1.0 defaults when seedId and comprehendedDaos are omitted', () => {
    const baseInput = {
      resources: { energy: 400, population: 200, power: 60, wisdom: 80, gold: 500 },
      generationRates: { energy: 25, population: 6, power: 12, wisdom: 14 },
      villagePlots: [
        { plotId: 'f1', kind: 'farm' as const, builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'l1', kind: 'lab' as const, builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'b1', kind: 'barracks' as const, builtAt: '2026-01-01T00:00:00.000Z' },
      ],
    };

    const neutralRates = calculateProductionChains(baseInput);
    expect(neutralRates.lawSeedModifiers).toEqual(NEUTRAL_LAW_SEED_MODIFIERS);
    expect(neutralRates.lawSeedSummary).toBeNull();

    // Distinct Law Seeds produce distinct mechanical outputs
    const scienceRates = calculateProductionChains({
      ...baseInput,
      seedId: 'science',
    });
    const norseRates = calculateProductionChains({
      ...baseInput,
      seedId: 'norse',
    });
    const steampunkRates = calculateProductionChains({
      ...baseInput,
      seedId: 'steampunk',
    });

    expect(scienceRates.lawSeedSummary?.seedId).toBe('science');
    expect(scienceRates.grossProduction.wisdom).toBeGreaterThan(norseRates.grossProduction.wisdom);
    expect(norseRates.grossProduction.power).toBeGreaterThan(scienceRates.grossProduction.power);
    expect(steampunkRates.grossProduction.gold).toBeGreaterThan(norseRates.grossProduction.gold);

    // Comprehending favored Daos boosts production further through Dao Synergy
    const scienceWithSynergy = calculateProductionChains({
      ...baseInput,
      seedId: 'science',
      comprehendedDaos: {
        dao_1: 100, // time supreme
        dao_2: 100, // space supreme
        dao_3: 100, // creation/tech supreme
        dao_12: 80, // space major
        dao_17: 80, // time major
      },
    });

    expect(scienceWithSynergy.lawSeedSummary?.activeCombosFa.length).toBeGreaterThan(0);
    expect(scienceWithSynergy.grossProduction.energy).toBeGreaterThan(
      scienceRates.grossProduction.energy,
    );
    expect(scienceWithSynergy.grossProduction.wisdom).toBeGreaterThan(
      scienceRates.grossProduction.wisdom,
    );
  });
});
