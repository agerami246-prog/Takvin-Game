import { describe, expect, it } from 'vitest';
import {
  BIOME_HERBS,
  ELIXIR_RECIPES,
  MAGIC_STONES,
  MAX_ALCHEMY_LAB_LEVEL,
  MAX_ALCHEMY_LOGS,
  advanceAlchemyTick,
  brewElixir,
  createInitialAlchemyRunesState,
  evaluateAlchemySummary,
  getAlchemyLabUpgradeCost,
  harvestBiomeHerb,
  inscribeMagicStone,
  upgradeAlchemyLab,
  type AlchemyBiomeId,
  type AlchemyRunesState,
  type ElixirRecipeId,
  type MagicStoneId,
} from '../alchemyRunesEngine';

describe('alchemyRunesEngine', () => {
  it('initializes starter herb stock and exposes all 8 canonical bilingual biome herbs', () => {
    const state = createInitialAlchemyRunesState();

    expect(BIOME_HERBS).toHaveLength(8);
    expect(BIOME_HERBS.map((h) => h.biomeId)).toEqual([
      'forest',
      'desert',
      'ocean',
      'tundra',
      'volcanic',
      'mountain',
      'swamp',
      'astral',
    ]);
    for (const spec of BIOME_HERBS) {
      expect(spec.biomeNameFa.length).toBeGreaterThan(0);
      expect(spec.biomeNameEn.length).toBeGreaterThan(0);
      expect(spec.herbNameFa.length).toBeGreaterThan(0);
      expect(spec.herbNameEn.length).toBeGreaterThan(0);
      expect(spec.harvestEnergyCost).toBeGreaterThan(0);
    }

    expect(state.labLevel).toBe(1);
    expect(state.herbs).toEqual({
      forest: 1,
      desert: 1,
      ocean: 1,
      tundra: 0,
      volcanic: 0,
      mountain: 1,
      swamp: 0,
      astral: 0,
    });
    expect(state.elixirsBrewed).toEqual({
      longevity_elixir: 0,
      dao_vitality_potion: 0,
      cosmic_clarity_tonic: 0,
    });
    expect(state.stonesInscribed).toEqual({
      protection_stone: 0,
      power_rune: 0,
      prosperity_seal: 0,
    });
    expect(state.totalCrafts).toBe(0);
    expect(state.recentLogs).toEqual([]);
  });

  it('upgrades alchemy lab with scaling cost, rejects insufficient resources, and enforces max level 10', () => {
    const initial = createInitialAlchemyRunesState();
    const cost1 = getAlchemyLabUpgradeCost(1);
    const cost2 = getAlchemyLabUpgradeCost(2);
    expect(cost2.materials).toBeGreaterThan(cost1.materials);
    expect(cost2.gold).toBeGreaterThan(cost1.gold);

    const failed = upgradeAlchemyLab(initial, {
      materials: cost1.materials - 1,
      gold: cost1.gold,
    });
    expect(failed.success).toBe(false);
    expect(failed.updatedState.labLevel).toBe(1);
    expect(failed.updatedResources.materials).toBe(cost1.materials - 1);

    const upgraded = upgradeAlchemyLab(initial, {
      materials: cost1.materials + 50,
      gold: cost1.gold + 25,
    });
    expect(upgraded.success).toBe(true);
    expect(upgraded.updatedState.labLevel).toBe(2);
    expect(upgraded.updatedResources).toEqual({ materials: 50, gold: 25 });

    const maxState: AlchemyRunesState = {
      ...initial,
      labLevel: MAX_ALCHEMY_LAB_LEVEL,
    };
    const capped = upgradeAlchemyLab(maxState, { materials: 999999, gold: 999999 });
    expect(capped.success).toBe(false);
    expect(capped.updatedState.labLevel).toBe(MAX_ALCHEMY_LAB_LEVEL);
  });

  it('deterministically harvests biome herbs with labLevel yield scaling and rejects low energy', () => {
    const base = createInitialAlchemyRunesState();
    const forestSpec = BIOME_HERBS.find((b) => b.biomeId === 'forest')!;

    const lowEnergy = harvestBiomeHerb(
      base,
      'forest',
      { energy: forestSpec.harvestEnergyCost - 1 },
      7,
    );
    expect(lowEnergy.success).toBe(false);
    expect(lowEnergy.herbsGained).toBe(0);
    expect(lowEnergy.updatedState.herbs.forest).toBe(1);

    // labLevel 1: 1 + floor(1/3) + (seed % 2) => 1 for even seed, 2 for odd seed
    const evenHarvest = harvestBiomeHerb(base, 'forest', { energy: 100 }, 10);
    const oddHarvest = harvestBiomeHerb(base, 'forest', { energy: 100 }, 11);
    expect(evenHarvest.success).toBe(true);
    expect(evenHarvest.herbsGained).toBe(1);
    expect(evenHarvest.updatedEnergy).toBe(100 - forestSpec.harvestEnergyCost);
    expect(oddHarvest.herbsGained).toBe(2);

    // labLevel 6: 1 + floor(6/3) + (11 % 2) = 4
    const highLabState: AlchemyRunesState = { ...base, labLevel: 6 };
    const highYield1 = harvestBiomeHerb(highLabState, 'astral', { energy: 80 }, 11);
    const highYield2 = harvestBiomeHerb(highLabState, 'astral', { energy: 80 }, 11);
    expect(highYield1.success).toBe(true);
    expect(highYield1.herbsGained).toBe(4);
    expect(highYield1).toEqual(highYield2);
  });

  it('brews all 3 elixirs, deducts herbs and gold, and caps recentLogs at 10 entries', () => {
    let state: AlchemyRunesState = {
      ...createInitialAlchemyRunesState(),
      herbs: {
        forest: 30,
        desert: 30,
        ocean: 30,
        tundra: 30,
        volcanic: 30,
        mountain: 30,
        swamp: 30,
        astral: 30,
      },
    };
    let gold = 5000;

    const sequence: ElixirRecipeId[] = [
      'longevity_elixir',
      'dao_vitality_potion',
      'cosmic_clarity_tonic',
    ];

    for (let i = 0; i < 12; i += 1) {
      const recipeId = sequence[i % sequence.length];
      const recipe = ELIXIR_RECIPES.find((r) => r.id === recipeId)!;
      const goldBefore = gold;
      const res = brewElixir(state, recipeId, { gold }, 100 + i);
      expect(res.success).toBe(true);
      expect(res.updatedGold).toBe(goldBefore - recipe.goldCost);
      state = res.updatedState;
      gold = res.updatedGold;
    }

    expect(state.totalCrafts).toBe(12);
    expect(state.elixirsBrewed.longevity_elixir).toBe(4);
    expect(state.elixirsBrewed.dao_vitality_potion).toBe(4);
    expect(state.elixirsBrewed.cosmic_clarity_tonic).toBe(4);
    expect(state.recentLogs).toHaveLength(MAX_ALCHEMY_LOGS);
    expect(state.recentLogs[0].year).toBe(111);
    expect(state.recentLogs[0].titleFa.length).toBeGreaterThan(0);
    expect(state.recentLogs[0].titleEn.length).toBeGreaterThan(0);
  });

  it('rejects elixir brewing when herbs or gold are insufficient', () => {
    const starter = createInitialAlchemyRunesState();
    const longevity = ELIXIR_RECIPES.find((r) => r.id === 'longevity_elixir')!;

    // Sufficient gold, missing herbs (astral = 0, forest = 1 < 2)
    const missingHerbs = brewElixir(starter, 'longevity_elixir', { gold: 500 }, 25);
    expect(missingHerbs.success).toBe(false);
    expect(missingHerbs.updatedGold).toBe(500);
    expect(missingHerbs.updatedState.totalCrafts).toBe(0);

    // Sufficient herbs, insufficient gold
    const richHerbs: AlchemyRunesState = {
      ...starter,
      herbs: { ...starter.herbs, forest: 5, mountain: 5, astral: 5 },
    };
    const missingGold = brewElixir(
      richHerbs,
      'longevity_elixir',
      { gold: longevity.goldCost - 1 },
      25,
    );
    expect(missingGold.success).toBe(false);
    expect(missingGold.updatedGold).toBe(longevity.goldCost - 1);
    expect(missingGold.updatedState.herbs.forest).toBe(5);
  });

  it('inscribes magic stones with herb and energy deduction and rejects lacking herbs or energy', () => {
    const base: AlchemyRunesState = {
      ...createInitialAlchemyRunesState(),
      herbs: {
        forest: 5,
        desert: 5,
        ocean: 5,
        tundra: 5,
        volcanic: 5,
        mountain: 5,
        swamp: 5,
        astral: 5,
      },
    };
    const powerRune = MAGIC_STONES.find((s) => s.id === 'power_rune')!;

    const lowEnergy = inscribeMagicStone(
      base,
      'power_rune',
      { energy: powerRune.energyCost - 1 },
      42,
    );
    expect(lowEnergy.success).toBe(false);
    expect(lowEnergy.updatedState.stonesInscribed.power_rune).toBe(0);

    const noHerbs = inscribeMagicStone(
      createInitialAlchemyRunesState(),
      'power_rune',
      { energy: 200 },
      42,
    );
    expect(noHerbs.success).toBe(false);
    expect(noHerbs.updatedEnergy).toBe(200);

    const inscribed = inscribeMagicStone(base, 'power_rune', { energy: 120 }, 42);
    expect(inscribed.success).toBe(true);
    expect(inscribed.updatedEnergy).toBe(120 - powerRune.energyCost);
    expect(inscribed.updatedState.stonesInscribed.power_rune).toBe(1);
    expect(inscribed.updatedState.herbs.volcanic).toBe(3);
    expect(inscribed.updatedState.herbs.forest).toBe(4);
    expect(inscribed.updatedState.totalCrafts).toBe(1);
    expect(inscribed.updatedState.recentLogs[0].year).toBe(42);
  });

  it('advances passive yearly herbs deterministically and yields a second herb at labLevel >= 5', () => {
    const lv1 = createInitialAlchemyRunesState();
    const tick1 = advanceAlchemyTick(lv1, 10);
    const tick1Repeat = advanceAlchemyTick(lv1, 10);
    expect(tick1).toEqual(tick1Repeat);
    expect(tick1.herbsAdded).toBe(1);
    expect(tick1.harvestedBiomeId).toBe(BIOME_HERBS[10 % BIOME_HERBS.length].biomeId);
    expect(tick1.summary.totalHerbsStored).toBe(5);

    const lv5: AlchemyRunesState = { ...lv1, labLevel: 5 };
    const tick5 = advanceAlchemyTick(lv5, 10);
    expect(tick5.herbsAdded).toBe(2);
    expect(tick5.summary.totalHerbsStored).toBe(6);
    const primaryBiome = BIOME_HERBS[10 % BIOME_HERBS.length].biomeId;
    const secondaryBiome = BIOME_HERBS[(10 + 3) % BIOME_HERBS.length].biomeId;
    expect(primaryBiome).not.toBe(secondaryBiome);
    expect(tick5.updatedState.herbs[primaryBiome]).toBe(lv5.herbs[primaryBiome] + 1);
    expect(tick5.updatedState.herbs[secondaryBiome]).toBe(lv5.herbs[secondaryBiome] + 1);
  });

  it('evaluates aggregate bonuses, clamps percentage bonuses at 100, and assigns bilingual mastery ranks', () => {
    const apprentice = evaluateAlchemySummary(createInitialAlchemyRunesState());
    expect(apprentice.rankFa).toBe('شاگرد کیمیا');
    expect(apprentice.rankEn).toBe('Alchemy Apprentice');
    expect(apprentice.totalHerbsStored).toBe(4);

    const masterState: AlchemyRunesState = {
      ...createInitialAlchemyRunesState(),
      elixirsBrewed: {
        longevity_elixir: 2,
        dao_vitality_potion: 1,
        cosmic_clarity_tonic: 1,
      },
      stonesInscribed: {
        protection_stone: 1,
        power_rune: 0,
        prosperity_seal: 1,
      },
      totalCrafts: 6,
    };
    const master = evaluateAlchemySummary(masterState);
    expect(master.rankFa).toBe('کیمیاگر ارشد');
    expect(master.rankEn).toBe('Master Alchemist');
    expect(master.totalElixirsBrewed).toBe(4);
    expect(master.totalStonesInscribed).toBe(2);
    expect(master.lifespanBonusYears).toBe(2 * 25 + 10 + 5);
    expect(master.economyBonusPercent).toBe(10);

    const grandState: AlchemyRunesState = {
      ...createInitialAlchemyRunesState(),
      elixirsBrewed: {
        longevity_elixir: 5,
        dao_vitality_potion: 15,
        cosmic_clarity_tonic: 15,
      },
      stonesInscribed: {
        protection_stone: 5,
        power_rune: 15,
        prosperity_seal: 15,
      },
      totalCrafts: 70,
    };
    const grand = evaluateAlchemySummary(grandState);
    expect(grand.rankFa).toBe('استاد اعظم کیمیا');
    expect(grand.rankEn).toBe('Grand Cosmic Alchemist');
    expect(grand.combatBonusPercent).toBe(100);
    expect(grand.researchBonusPercent).toBe(100);
    expect(grand.economyBonusPercent).toBe(100);
  });

  it('keeps input state strictly immutable across all engine operations', () => {
    const original: AlchemyRunesState = {
      ...createInitialAlchemyRunesState(),
      herbs: {
        forest: 10,
        desert: 10,
        ocean: 10,
        tundra: 10,
        volcanic: 10,
        mountain: 10,
        swamp: 10,
        astral: 10,
      },
    };
    const snapshot = structuredClone(original);

    upgradeAlchemyLab(original, { materials: 1000, gold: 1000 });
    harvestBiomeHerb(original, 'forest', { energy: 100 }, 5);
    brewElixir(original, 'longevity_elixir', { gold: 500 }, 12);
    inscribeMagicStone(original, 'protection_stone', { energy: 200 }, 13);
    advanceAlchemyTick(original, 9);

    expect(original).toEqual(snapshot);
  });

  it('guards against NaN, Infinity, negative numbers, and invalid IDs', () => {
    const costNaN = getAlchemyLabUpgradeCost(Number.NaN);
    const costNeg = getAlchemyLabUpgradeCost(-50);
    const costInf = getAlchemyLabUpgradeCost(Number.POSITIVE_INFINITY);
    expect(Number.isFinite(costNaN.materials)).toBe(true);
    expect(Number.isFinite(costNeg.gold)).toBe(true);
    expect(Number.isFinite(costInf.materials)).toBe(true);

    const corrupted: AlchemyRunesState = {
      labLevel: Number.NaN,
      herbs: {
        forest: Number.NaN,
        desert: -10,
        ocean: Number.POSITIVE_INFINITY,
        tundra: Number.NEGATIVE_INFINITY,
        volcanic: -1,
        mountain: 3,
        swamp: 0,
        astral: 0,
      },
      elixirsBrewed: {
        longevity_elixir: -4,
        dao_vitality_potion: Number.NaN,
        cosmic_clarity_tonic: Number.POSITIVE_INFINITY,
      },
      stonesInscribed: {
        protection_stone: -2,
        power_rune: Number.NaN,
        prosperity_seal: 0,
      },
      totalCrafts: Number.NaN,
      recentLogs: [],
    };

    const summary = evaluateAlchemySummary(corrupted);
    expect(summary.totalHerbsStored).toBe(3);
    expect(summary.totalElixirsBrewed).toBe(0);
    expect(summary.combatBonusPercent).toBe(0);
    expect(summary.researchBonusPercent).toBe(0);
    expect(summary.economyBonusPercent).toBe(0);

    const badUpgrade = upgradeAlchemyLab(corrupted, {
      materials: Number.NaN,
      gold: Number.POSITIVE_INFINITY,
    });
    expect(badUpgrade.success).toBe(false);
    expect(badUpgrade.updatedResources.materials).toBe(0);
    expect(badUpgrade.updatedResources.gold).toBe(0);

    const badHarvest = harvestBiomeHerb(
      corrupted,
      'unknown_biome' as AlchemyBiomeId,
      { energy: Number.NaN },
      Number.NaN,
    );
    expect(badHarvest.success).toBe(false);
    expect(badHarvest.updatedEnergy).toBe(0);

    const negSeedHarvest = harvestBiomeHerb(corrupted, 'forest', { energy: 50 }, -17);
    expect(negSeedHarvest.success).toBe(true);
    expect(negSeedHarvest.herbsGained).toBeGreaterThanOrEqual(1);

    const badElixir = brewElixir(
      corrupted,
      'invalid_elixir' as ElixirRecipeId,
      { gold: -100 },
      Number.NaN,
    );
    expect(badElixir.success).toBe(false);
    expect(badElixir.updatedGold).toBe(0);

    const badStone = inscribeMagicStone(
      corrupted,
      'invalid_stone' as MagicStoneId,
      { energy: Number.NEGATIVE_INFINITY },
      -5,
    );
    expect(badStone.success).toBe(false);
    expect(badStone.updatedEnergy).toBe(0);

    const safeTick = advanceAlchemyTick(corrupted, Number.POSITIVE_INFINITY);
    expect(safeTick.herbsAdded).toBe(1);
    expect(Number.isFinite(safeTick.summary.totalHerbsStored)).toBe(true);
  });
});
