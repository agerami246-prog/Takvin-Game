import { describe, expect, it } from 'vitest';
import {
  BEAST_SPECIES,
  MAX_BEAST_LEVEL,
  MAX_SANCTUARY_LEVEL,
  MAX_TAMING_LOGS,
  NURTURE_ENERGY_COST,
  NURTURE_FOOD_COST,
  advanceBeastTamingTick,
  assignBeastRole,
  createInitialBeastTamingState,
  evaluateBeastTamingSummary,
  getSanctuaryCapacity,
  getSanctuaryUpgradeCost,
  huntBossEgg,
  nurtureBeast,
  upgradeBeastSanctuary,
  type BeastSpeciesId,
  type BeastTamingState,
} from '../beastTamingEngine';

describe('beastTamingEngine', () => {
  it('initializes clean state and exposes all 4 colossal beast species with distinct profiles', () => {
    const initial = createInitialBeastTamingState();
    expect(initial.sanctuaryLevel).toBe(1);
    expect(initial.beasts).toEqual([]);
    expect(initial.eggsHunted).toBe(0);
    expect(initial.recentLogs).toEqual([]);
    expect(getSanctuaryCapacity(initial.sanctuaryLevel)).toBe(3);

    expect(BEAST_SPECIES).toHaveLength(4);
    const ids = BEAST_SPECIES.map((s) => s.id);
    expect(ids).toEqual([
      'solar_dragon',
      'abyssal_leviathan',
      'void_behemoth',
      'star_phoenix',
    ]);

    for (const spec of BEAST_SPECIES) {
      expect(spec.nameFa.length).toBeGreaterThan(0);
      expect(spec.nameEn.length).toBeGreaterThan(0);
      expect(spec.baseCombatPower).toBeGreaterThan(0);
      expect(spec.baseDefensePower).toBeGreaterThan(0);
      expect(spec.foodUpkeepPerYear).toBeGreaterThan(0);
      expect(spec.huntEnergyCost).toBeGreaterThan(0);
      expect(spec.huntGoldCost).toBeGreaterThan(0);
    }
  });

  it('upgrades beast sanctuary, deducts resources, rejects insufficient funds, and caps at level 10', () => {
    let state = createInitialBeastTamingState();
    const lv1Cost = getSanctuaryUpgradeCost(1);

    const failInsufficient = upgradeBeastSanctuary(state, {
      materials: lv1Cost.materials - 1,
      gold: lv1Cost.gold,
    });
    expect(failInsufficient.success).toBe(false);
    expect(failInsufficient.updatedState.sanctuaryLevel).toBe(1);

    let materials = 50_000;
    let gold = 50_000;

    for (let expectedLevel = 2; expectedLevel <= MAX_SANCTUARY_LEVEL; expectedLevel++) {
      const cost = getSanctuaryUpgradeCost(state.sanctuaryLevel);
      const res = upgradeBeastSanctuary(state, { materials, gold });
      expect(res.success).toBe(true);
      expect(res.updatedState.sanctuaryLevel).toBe(expectedLevel);
      expect(res.updatedResources.materials).toBe(materials - cost.materials);
      expect(res.updatedResources.gold).toBe(gold - cost.gold);
      expect(getSanctuaryCapacity(res.updatedState.sanctuaryLevel)).toBe(2 + expectedLevel);
      state = res.updatedState;
      materials = res.updatedResources.materials;
      gold = res.updatedResources.gold;
    }

    const capped = upgradeBeastSanctuary(state, { materials, gold });
    expect(capped.success).toBe(false);
    expect(capped.updatedState.sanctuaryLevel).toBe(MAX_SANCTUARY_LEVEL);
    expect(capped.updatedResources.materials).toBe(materials);
    expect(capped.updatedResources.gold).toBe(gold);
  });

  it('hunts boss eggs deterministically with seeded bond, resource deduction, and caps logs at 10', () => {
    let state: BeastTamingState = {
      ...createInitialBeastTamingState(),
      sanctuaryLevel: 10, // capacity 12
    };
    let energy = 10_000;
    let gold = 10_000;

    const firstHuntA = huntBossEgg(state, 'solar_dragon', { energy, gold }, 12, 777);
    const firstHuntB = huntBossEgg(state, 'solar_dragon', { energy, gold }, 12, 777);
    expect(firstHuntA.success).toBe(true);
    expect(firstHuntA.capturedBeast).not.toBeNull();
    expect(firstHuntA.capturedBeast).toEqual(firstHuntB.capturedBeast);
    expect(firstHuntA.capturedBeast!.stage).toBe('egg');
    expect(firstHuntA.capturedBeast!.level).toBe(1);
    expect(firstHuntA.capturedBeast!.growthProgress).toBe(0);
    expect(firstHuntA.capturedBeast!.role).toBe('sanctuary');
    expect(firstHuntA.capturedBeast!.bondPercent).toBeGreaterThanOrEqual(30);
    expect(firstHuntA.capturedBeast!.bondPercent).toBeLessThanOrEqual(60);

    const dragonSpec = BEAST_SPECIES.find((s) => s.id === 'solar_dragon')!;
    expect(firstHuntA.updatedResources.energy).toBe(energy - dragonSpec.huntEnergyCost);
    expect(firstHuntA.updatedResources.gold).toBe(gold - dragonSpec.huntGoldCost);

    const cycle: BeastSpeciesId[] = [
      'solar_dragon',
      'abyssal_leviathan',
      'void_behemoth',
      'star_phoenix',
    ];

    for (let i = 0; i < 12; i++) {
      const res = huntBossEgg(state, cycle[i % cycle.length], { energy, gold }, 20 + i, 100 + i);
      expect(res.success).toBe(true);
      state = res.updatedState;
      energy = res.updatedResources.energy;
      gold = res.updatedResources.gold;
    }

    expect(state.eggsHunted).toBe(12);
    expect(state.beasts).toHaveLength(12);
    expect(state.recentLogs).toHaveLength(MAX_TAMING_LOGS);
    expect(state.recentLogs[0].year).toBe(31);
  });

  it('rejects egg hunts when sanctuary is full or resources are insufficient', () => {
    let state = createInitialBeastTamingState(); // capacity 3
    const phoenixSpec = BEAST_SPECIES.find((s) => s.id === 'star_phoenix')!;

    const lowEnergy = huntBossEgg(
      state,
      'star_phoenix',
      { energy: phoenixSpec.huntEnergyCost - 1, gold: phoenixSpec.huntGoldCost },
      5,
      42,
    );
    expect(lowEnergy.success).toBe(false);
    expect(lowEnergy.capturedBeast).toBeNull();

    const lowGold = huntBossEgg(
      state,
      'star_phoenix',
      { energy: phoenixSpec.huntEnergyCost, gold: phoenixSpec.huntGoldCost - 1 },
      5,
      42,
    );
    expect(lowGold.success).toBe(false);

    for (let i = 0; i < 3; i++) {
      const hunted = huntBossEgg(state, 'star_phoenix', { energy: 500, gold: 500 }, 10 + i, 10 + i);
      expect(hunted.success).toBe(true);
      state = hunted.updatedState;
    }

    const overCapacity = huntBossEgg(state, 'star_phoenix', { energy: 500, gold: 500 }, 15, 99);
    expect(overCapacity.success).toBe(false);
    expect(overCapacity.capturedBeast).toBeNull();
    expect(overCapacity.updatedState.beasts).toHaveLength(3);
  });

  it('nurtures and evolves a beast through all 4 stages and levels it to max level 10', () => {
    const initial = createInitialBeastTamingState();
    const hunt = huntBossEgg(initial, 'void_behemoth', { energy: 500, gold: 500 }, 1, 55);
    expect(hunt.success).toBe(true);
    let state = hunt.updatedState;
    const beastId = hunt.capturedBeast!.id;
    const initialCombat = hunt.capturedBeast!.combatPower;

    let food = 5000;
    let energy = 5000;

    // 1st nurture: +50 growth (stays egg)
    let res = nurtureBeast(state, beastId, { food, energy }, 2);
    expect(res.success).toBe(true);
    expect(res.evolved).toBe(false);
    expect(res.updatedResources.food).toBe(food - NURTURE_FOOD_COST);
    expect(res.updatedResources.energy).toBe(energy - NURTURE_ENERGY_COST);
    expect(res.updatedState.beasts[0].stage).toBe('egg');
    expect(res.updatedState.beasts[0].growthProgress).toBe(50);
    state = res.updatedState;
    food = res.updatedResources.food;
    energy = res.updatedResources.energy;

    // 2nd nurture: evolves to hatchling
    res = nurtureBeast(state, beastId, { food, energy }, 3);
    expect(res.success).toBe(true);
    expect(res.evolved).toBe(true);
    expect(res.updatedState.beasts[0].stage).toBe('hatchling');
    expect(res.updatedState.beasts[0].growthProgress).toBe(0);
    state = res.updatedState;
    food = res.updatedResources.food;
    energy = res.updatedResources.energy;

    // 2 more nurtures -> juvenile
    res = nurtureBeast(state, beastId, { food, energy }, 4);
    state = res.updatedState;
    res = nurtureBeast(state, beastId, { food, energy }, 5);
    expect(res.evolved).toBe(true);
    expect(res.updatedState.beasts[0].stage).toBe('juvenile');
    state = res.updatedState;

    // 2 more nurtures -> colossal (lv 1)
    res = nurtureBeast(state, beastId, { food, energy }, 6);
    state = res.updatedState;
    res = nurtureBeast(state, beastId, { food, energy }, 7);
    expect(res.evolved).toBe(true);
    expect(res.updatedState.beasts[0].stage).toBe('colossal');
    expect(res.updatedState.beasts[0].level).toBe(1);
    expect(res.updatedState.beasts[0].combatPower).toBeGreaterThan(initialCombat * 5);
    state = res.updatedState;

    // Level colossal beast from 1 to 10 (18 nurtures)
    for (let i = 0; i < 18; i++) {
      res = nurtureBeast(state, beastId, { food: 1000, energy: 1000 }, 10 + i);
      expect(res.success).toBe(true);
      state = res.updatedState;
    }

    expect(state.beasts[0].stage).toBe('colossal');
    expect(state.beasts[0].level).toBe(MAX_BEAST_LEVEL);
    expect(state.beasts[0].bondPercent).toBe(100);
    expect(state.recentLogs.length).toBeLessThanOrEqual(MAX_TAMING_LOGS);

    // Further nurturing at colossal lv 10 must be rejected
    const maxedOut = nurtureBeast(state, beastId, { food: 1000, energy: 1000 }, 40);
    expect(maxedOut.success).toBe(false);
    expect(maxedOut.evolved).toBe(false);
  });

  it('rejects assigning unhatched eggs to city_guardian or army_vanguard roles', () => {
    const hunt = huntBossEgg(
      createInitialBeastTamingState(),
      'abyssal_leviathan',
      { energy: 500, gold: 500 },
      1,
      123,
    );
    const state = hunt.updatedState;
    const eggId = hunt.capturedBeast!.id;

    const cityAttempt = assignBeastRole(state, eggId, 'city_guardian');
    expect(cityAttempt.success).toBe(false);
    expect(cityAttempt.updatedState.beasts[0].role).toBe('sanctuary');

    const armyAttempt = assignBeastRole(state, eggId, 'army_vanguard');
    expect(armyAttempt.success).toBe(false);
    expect(armyAttempt.updatedState.beasts[0].role).toBe('sanctuary');

    const sanctuaryAttempt = assignBeastRole(state, eggId, 'sanctuary');
    expect(sanctuaryAttempt.success).toBe(true);
  });

  it('deploys hatched beasts as city_guardian vs army_vanguard and aggregates defense, vanguard, and upkeep', () => {
    let state = createInitialBeastTamingState();
    const h1 = huntBossEgg(state, 'abyssal_leviathan', { energy: 500, gold: 500 }, 1, 10);
    state = h1.updatedState;
    const h2 = huntBossEgg(state, 'solar_dragon', { energy: 500, gold: 500 }, 1, 20);
    state = h2.updatedState;
    const h3 = huntBossEgg(state, 'star_phoenix', { energy: 500, gold: 500 }, 1, 30);
    state = h3.updatedState;

    const leviathanId = h1.capturedBeast!.id;
    const dragonId = h2.capturedBeast!.id;

    // Hatch leviathan and dragon, keep phoenix as egg
    state = nurtureBeast(state, leviathanId, { food: 200, energy: 200 }, 2).updatedState;
    state = nurtureBeast(state, leviathanId, { food: 200, energy: 200 }, 3).updatedState;
    state = nurtureBeast(state, dragonId, { food: 200, energy: 200 }, 2).updatedState;
    state = nurtureBeast(state, dragonId, { food: 200, energy: 200 }, 3).updatedState;

    const assignGuard = assignBeastRole(state, leviathanId, 'city_guardian');
    expect(assignGuard.success).toBe(true);
    state = assignGuard.updatedState;

    const assignVanguard = assignBeastRole(state, dragonId, 'army_vanguard');
    expect(assignVanguard.success).toBe(true);
    state = assignVanguard.updatedState;

    const summary = evaluateBeastTamingSummary(state);
    const leviathan = state.beasts.find((b) => b.id === leviathanId)!;
    const dragon = state.beasts.find((b) => b.id === dragonId)!;
    const leviathanSpec = BEAST_SPECIES.find((s) => s.id === 'abyssal_leviathan')!;
    const dragonSpec = BEAST_SPECIES.find((s) => s.id === 'solar_dragon')!;

    expect(summary.totalBeasts).toBe(3);
    expect(summary.cityDefensePower).toBe(leviathan.defensePower);
    expect(summary.armyVanguardPower).toBe(dragon.combatPower);
    // Egg phoenix does not incur yearly food upkeep
    expect(summary.yearlyFoodUpkeep).toBe(
      leviathanSpec.foodUpkeepPerYear + dragonSpec.foodUpkeepPerYear,
    );
  });

  it('advances passive yearly ticks to auto-hatch eggs, boost bond deterministically, and compute food upkeep', () => {
    let state: BeastTamingState = {
      ...createInitialBeastTamingState(),
      sanctuaryLevel: 4, // passive growth = 20 + 12 = 32/year
    };
    const hunt = huntBossEgg(state, 'solar_dragon', { energy: 500, gold: 500 }, 1, 90);
    state = hunt.updatedState;
    const initialBond = state.beasts[0].bondPercent;

    // 3 ticks: 32 -> 64 -> 96 (still egg, upkeep = 0)
    for (let t = 0; t < 3; t++) {
      const tick = advanceBeastTamingTick(state, 500 + t);
      state = tick.updatedState;
      expect(tick.foodUpkeep).toBe(0);
    }
    expect(state.beasts[0].stage).toBe('egg');
    expect(state.beasts[0].growthProgress).toBe(96);

    // 4th tick crosses 100 -> auto-hatches to hatchling, boosts bond deterministically, incurs upkeep
    const tickA = advanceBeastTamingTick(state, 999);
    const tickB = advanceBeastTamingTick(state, 999);
    expect(tickA).toEqual(tickB);
    expect(tickA.updatedState.beasts[0].stage).toBe('hatchling');
    expect(tickA.updatedState.beasts[0].growthProgress).toBe(0);
    expect(tickA.updatedState.beasts[0].bondPercent).toBeGreaterThan(initialBond);

    const dragonSpec = BEAST_SPECIES.find((s) => s.id === 'solar_dragon')!;
    expect(tickA.foodUpkeep).toBe(dragonSpec.foodUpkeepPerYear);
    expect(tickA.summary.yearlyFoodUpkeep).toBe(dragonSpec.foodUpkeepPerYear);
  });

  it('classifies bilingual mastery ranks accurately across Sanctuary Keeper, Master Beast Tamer, and Colossus Overlord', () => {
    const emptySummary = evaluateBeastTamingSummary(createInitialBeastTamingState());
    expect(emptySummary.rankEn).toBe('Sanctuary Keeper');
    expect(emptySummary.rankFa).toBe('نگهبان پرورشگاه');

    let state = createInitialBeastTamingState();
    state = huntBossEgg(state, 'solar_dragon', { energy: 500, gold: 500 }, 1, 1).updatedState;
    state = huntBossEgg(state, 'star_phoenix', { energy: 500, gold: 500 }, 2, 2).updatedState;

    const masterSummary = evaluateBeastTamingSummary(state);
    expect(masterSummary.rankEn).toBe('Master Beast Tamer');
    expect(masterSummary.rankFa).toBe('رامکننده ارشد');

    // Evolve first beast to colossal -> Colossus Overlord
    const beastId = state.beasts[0].id;
    for (let i = 0; i < 6; i++) {
      state = nurtureBeast(state, beastId, { food: 500, energy: 500 }, 3 + i).updatedState;
    }
    expect(state.beasts[0].stage).toBe('colossal');

    const overlordSummary = evaluateBeastTamingSummary(state);
    expect(overlordSummary.rankEn).toBe('Colossus Overlord');
    expect(overlordSummary.rankFa).toBe('ارباب اژدهایان و لویاتانها');
  });

  it('guards every function against NaN, Infinity, and negative numeric inputs', () => {
    expect(getSanctuaryCapacity(Number.NaN)).toBe(3);
    expect(getSanctuaryCapacity(-10)).toBe(3);
    expect(getSanctuaryCapacity(Number.POSITIVE_INFINITY)).toBe(3);
    expect(getSanctuaryCapacity(50)).toBe(12);

    const badCost = getSanctuaryUpgradeCost(Number.NaN);
    expect(Number.isFinite(badCost.materials)).toBe(true);
    expect(Number.isFinite(badCost.gold)).toBe(true);
    expect(badCost.materials).toBeGreaterThan(0);

    const corruptedState: BeastTamingState = {
      sanctuaryLevel: Number.NaN,
      eggsHunted: -5,
      recentLogs: [],
      beasts: [
        {
          id: 'bad_1',
          speciesId: 'solar_dragon',
          nameFa: 'اژدهای خورشیدی',
          nameEn: 'Solar Dragon',
          stage: 'juvenile',
          level: Number.POSITIVE_INFINITY,
          growthProgress: -40,
          bondPercent: Number.NaN,
          role: 'army_vanguard',
          combatPower: Number.NaN,
          defensePower: -100,
        },
      ],
    };

    const upRes = upgradeBeastSanctuary(corruptedState, {
      materials: Number.NaN,
      gold: Number.NEGATIVE_INFINITY,
    });
    expect(upRes.success).toBe(false);
    expect(Number.isFinite(upRes.updatedResources.materials)).toBe(true);
    expect(Number.isFinite(upRes.updatedResources.gold)).toBe(true);

    const huntRes = huntBossEgg(
      corruptedState,
      'solar_dragon',
      { energy: 500, gold: 500 },
      Number.NaN,
      Number.POSITIVE_INFINITY,
    );
    expect(huntRes.success).toBe(true);
    expect(Number.isFinite(huntRes.capturedBeast!.bondPercent)).toBe(true);
    expect(Number.isFinite(huntRes.capturedBeast!.combatPower)).toBe(true);

    const nurtureRes = nurtureBeast(
      corruptedState,
      'bad_1',
      { food: Number.NaN, energy: -10 },
      Number.NEGATIVE_INFINITY,
    );
    expect(nurtureRes.success).toBe(false);

    const tickRes = advanceBeastTamingTick(corruptedState, Number.NaN);
    expect(Number.isFinite(tickRes.foodUpkeep)).toBe(true);
    expect(Number.isFinite(tickRes.summary.armyVanguardPower)).toBe(true);
    expect(tickRes.updatedState.beasts[0].combatPower).toBeGreaterThan(0);
    expect(tickRes.updatedState.beasts[0].defensePower).toBeGreaterThan(0);
  });
});
