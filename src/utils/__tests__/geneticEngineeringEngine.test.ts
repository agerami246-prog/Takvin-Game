import { describe, it, expect } from 'vitest';
import {
  BASE_RACES,
  MAX_HYBRIDS,
  MAX_LAB_LEVEL,
  MUTATION_COST,
  SPLICE_COST,
  applyLabMutation,
  calculateGeneticBonuses,
  createInitialGeneticEngineeringState,
  getLabUpgradeCost,
  spliceRaces,
  upgradeGeneticsLab,
  GeneticEngineeringState,
} from '../geneticEngineeringEngine';

describe('geneticEngineeringEngine', () => {
  it('1. creates initial genetic engineering state and defines 4 canonical base races', () => {
    const initial = createInitialGeneticEngineeringState();
    expect(initial).toEqual({
      labLevel: 1,
      hybrids: [],
      totalExperiments: 0,
    });
    expect(BASE_RACES).toHaveLength(4);
    expect(BASE_RACES.map((r) => r.id)).toEqual(['human', 'mantis', 'titan', 'starborn']);
  });

  it('2. upgrades genetics lab successfully and deducts deterministic scaling cost', () => {
    const initial = createInitialGeneticEngineeringState();
    const cost1 = getLabUpgradeCost(1);
    const cost2 = getLabUpgradeCost(2);

    expect(cost2.energy).toBeGreaterThan(cost1.energy);
    expect(cost2.gold).toBeGreaterThan(cost1.gold);

    const result = upgradeGeneticsLab(initial, { energy: 500, gold: 500 });
    expect(result.success).toBe(true);
    expect(result.updatedState.labLevel).toBe(2);
    expect(result.updatedResources).toEqual({
      energy: 500 - cost1.energy,
      gold: 500 - cost1.gold,
    });
  });

  it('3. rejects lab upgrade when resources are insufficient or max level 10 is reached', () => {
    const initial = createInitialGeneticEngineeringState();
    const poorResult = upgradeGeneticsLab(initial, { energy: 10, gold: 10 });
    expect(poorResult.success).toBe(false);
    expect(poorResult.updatedState.labLevel).toBe(1);
    expect(poorResult.updatedResources).toEqual({ energy: 10, gold: 10 });

    const maxLabState: GeneticEngineeringState = {
      labLevel: MAX_LAB_LEVEL,
      hybrids: [],
      totalExperiments: 5,
    };
    const cappedResult = upgradeGeneticsLab(maxLabState, { energy: 9999, gold: 9999 });
    expect(cappedResult.success).toBe(false);
    expect(cappedResult.updatedState.labLevel).toBe(MAX_LAB_LEVEL);
    expect(cappedResult.updatedResources).toEqual({ energy: 9999, gold: 9999 });
  });

  it('4. splices two different races deterministically with Persian hybrid naming and lab bonus', () => {
    const initial = createInitialGeneticEngineeringState();
    const resA = spliceRaces(initial, 'human', 'titan', { energy: 200, gold: 300 }, 4242);
    const resB = spliceRaces(initial, 'human', 'titan', { energy: 200, gold: 300 }, 4242);

    expect(resA.success).toBe(true);
    expect(resA.createdHybrid).not.toBeNull();
    expect(resA.createdHybrid).toEqual(resB.createdHybrid);
    expect(resA.createdHybrid?.nameFa).toBe('پیوند انسان-تایتان سنگی');
    expect(resA.updatedState.hybrids).toHaveLength(1);
    expect(resA.updatedState.totalExperiments).toBe(1);
    expect(resA.updatedResources).toEqual({
      energy: 200 - SPLICE_COST.energy,
      gold: 300 - SPLICE_COST.gold,
    });
    expect(resA.createdHybrid!.stabilityPercent).toBeGreaterThanOrEqual(10);
    expect(resA.createdHybrid!.stabilityPercent).toBeLessThanOrEqual(100);
  });

  it('5. rejects same-race splicing and insufficient funds without mutating state or resources', () => {
    const initial = createInitialGeneticEngineeringState();
    const sameRace = spliceRaces(initial, 'mantis', 'mantis', { energy: 300, gold: 300 }, 77);
    expect(sameRace.success).toBe(false);
    expect(sameRace.createdHybrid).toBeNull();
    expect(sameRace.updatedState.hybrids).toHaveLength(0);
    expect(sameRace.updatedResources).toEqual({ energy: 300, gold: 300 });

    const lowFunds = spliceRaces(initial, 'mantis', 'starborn', { energy: 59, gold: 90 }, 77);
    expect(lowFunds.success).toBe(false);
    expect(lowFunds.createdHybrid).toBeNull();
    expect(lowFunds.updatedState.totalExperiments).toBe(0);
    expect(lowFunds.updatedResources).toEqual({ energy: 59, gold: 90 });
  });

  it('6. applies all 3 lab mutations with exact +12 stat boosts and rejects duplicate mutations', () => {
    const spliced = spliceRaces(
      { labLevel: 5, hybrids: [], totalExperiments: 0 },
      'human',
      'starborn',
      { energy: 500, gold: 500 },
      1001
    );
    expect(spliced.success).toBe(true);
    const hybrid = spliced.createdHybrid!;

    const afterCosmic = applyLabMutation(
      spliced.updatedState,
      hybrid.id,
      'cosmic_skin',
      spliced.updatedResources,
      2001
    );
    expect(afterCosmic.success).toBe(true);
    expect(afterCosmic.updatedState.hybrids[0].adaptability).toBe(hybrid.adaptability + 12);
    expect(afterCosmic.updatedResources).toEqual({
      energy: spliced.updatedResources.energy - MUTATION_COST.energy,
      gold: spliced.updatedResources.gold - MUTATION_COST.gold,
    });

    const duplicate = applyLabMutation(
      afterCosmic.updatedState,
      hybrid.id,
      'cosmic_skin',
      afterCosmic.updatedResources,
      2002
    );
    expect(duplicate.success).toBe(false);
    expect(duplicate.updatedState.hybrids[0].mutations).toEqual(['cosmic_skin']);

    const afterQuantum = applyLabMutation(
      afterCosmic.updatedState,
      hybrid.id,
      'quantum_mind',
      afterCosmic.updatedResources,
      2003
    );
    expect(afterQuantum.success).toBe(true);
    expect(afterQuantum.updatedState.hybrids[0].intellect).toBe(hybrid.intellect + 12);

    const afterTitan = applyLabMutation(
      afterQuantum.updatedState,
      hybrid.id,
      'titan_muscle',
      afterQuantum.updatedResources,
      2004
    );
    expect(afterTitan.success).toBe(true);
    expect(afterTitan.updatedState.hybrids[0].strength).toBe(hybrid.strength + 12);
    expect(afterTitan.updatedState.hybrids[0].mutations).toEqual([
      'cosmic_skin',
      'quantum_mind',
      'titan_muscle',
    ]);
    expect(afterTitan.updatedState.hybrids[0].stabilityPercent).toBeGreaterThanOrEqual(10);
    expect(afterTitan.updatedState.hybrids[0].stabilityPercent).toBeLessThanOrEqual(100);
  });

  it('7. mitigates stability loss at higher lab levels and rejects missing hybrid or low funds on mutation', () => {
    const lowLabSplice = spliceRaces(
      { labLevel: 1, hybrids: [], totalExperiments: 0 },
      'mantis',
      'titan',
      { energy: 300, gold: 300 },
      555
    );
    const highLabSplice = spliceRaces(
      { labLevel: 10, hybrids: [], totalExperiments: 0 },
      'mantis',
      'titan',
      { energy: 300, gold: 300 },
      555
    );

    const lowStartStab = lowLabSplice.createdHybrid!.stabilityPercent;
    const highStartStab = highLabSplice.createdHybrid!.stabilityPercent;

    const lowMut = applyLabMutation(
      lowLabSplice.updatedState,
      lowLabSplice.createdHybrid!.id,
      'titan_muscle',
      lowLabSplice.updatedResources,
      888
    );
    const highMut = applyLabMutation(
      highLabSplice.updatedState,
      highLabSplice.createdHybrid!.id,
      'titan_muscle',
      highLabSplice.updatedResources,
      888
    );

    const lowDrop = lowStartStab - lowMut.updatedState.hybrids[0].stabilityPercent;
    const highDrop = highStartStab - highMut.updatedState.hybrids[0].stabilityPercent;
    expect(highDrop).toBeLessThan(lowDrop);

    const missingHybrid = applyLabMutation(
      lowLabSplice.updatedState,
      'non_existent_id',
      'quantum_mind',
      { energy: 200, gold: 200 },
      888
    );
    expect(missingHybrid.success).toBe(false);

    const lowFundsMut = applyLabMutation(
      lowLabSplice.updatedState,
      lowLabSplice.createdHybrid!.id,
      'quantum_mind',
      { energy: 10, gold: 10 },
      888
    );
    expect(lowFundsMut.success).toBe(false);
  });

  it('8. calculates aggregate genetic bonuses accurately for empty and populated hybrid rosters', () => {
    const emptyReport = calculateGeneticBonuses(createInitialGeneticEngineeringState());
    expect(emptyReport).toEqual({
      hybridCount: 0,
      combatBonusPercent: 0,
      researchBonusPercent: 0,
      economyBonusPercent: 0,
      avgStabilityPercent: 0,
    });

    const populatedState: GeneticEngineeringState = {
      labLevel: 4,
      totalExperiments: 2,
      hybrids: [
        {
          id: 'h1',
          nameFa: 'پیوند انسان-تایتان سنگی',
          parentA: 'human',
          parentB: 'titan',
          strength: 100,
          intellect: 50,
          adaptability: 75,
          stabilityPercent: 100,
          mutations: ['titan_muscle'],
        },
        {
          id: 'h2',
          nameFa: 'پیوند مانتیس-روح ستاره‌ای',
          parentA: 'mantis',
          parentB: 'starborn',
          strength: 50,
          intellect: 100,
          adaptability: 50,
          stabilityPercent: 50,
          mutations: ['quantum_mind'],
        },
      ],
    };

    const report = calculateGeneticBonuses(populatedState);
    expect(report.hybridCount).toBe(2);
    expect(report.combatBonusPercent).toBe(10); // 100*0.08*1 + 50*0.08*0.5 = 8 + 2
    expect(report.researchBonusPercent).toBe(8); // 50*0.08*1 + 100*0.08*0.5 = 4 + 4
    expect(report.economyBonusPercent).toBe(8); // 75*0.08*1 + 50*0.08*0.5 = 6 + 2
    expect(report.avgStabilityPercent).toBe(75);
  });

  it('9. enforces the maximum hybrid roster cap of 12', () => {
    let state = createInitialGeneticEngineeringState();
    let resources = { energy: 5000, gold: 5000 };

    for (let i = 0; i < MAX_HYBRIDS; i++) {
      const res = spliceRaces(state, 'human', 'mantis', resources, 300 + i);
      expect(res.success).toBe(true);
      state = res.updatedState;
      resources = res.updatedResources;
    }

    expect(state.hybrids).toHaveLength(MAX_HYBRIDS);

    const overflow = spliceRaces(state, 'titan', 'starborn', resources, 999);
    expect(overflow.success).toBe(false);
    expect(overflow.createdHybrid).toBeNull();
    expect(overflow.updatedState.hybrids).toHaveLength(MAX_HYBRIDS);
  });

  it('10. guards against NaN, Infinity, and negative inputs across all pure engine functions', () => {
    const corruptedCost = getLabUpgradeCost(Number.NaN);
    expect(Number.isFinite(corruptedCost.energy)).toBe(true);
    expect(Number.isFinite(corruptedCost.gold)).toBe(true);
    expect(corruptedCost.energy).toBeGreaterThan(0);

    const corruptedState: GeneticEngineeringState = {
      labLevel: Number.NEGATIVE_INFINITY,
      totalExperiments: -50,
      hybrids: [
        {
          id: 'bad_1',
          nameFa: 'نمونه مخدوش',
          parentA: 'human',
          parentB: 'titan',
          strength: Number.NaN,
          intellect: -40,
          adaptability: Number.POSITIVE_INFINITY,
          stabilityPercent: -999,
          mutations: [],
        },
      ],
    };

    const bonuses = calculateGeneticBonuses(corruptedState);
    expect(bonuses.hybridCount).toBe(1);
    expect(Number.isFinite(bonuses.combatBonusPercent)).toBe(true);
    expect(Number.isFinite(bonuses.researchBonusPercent)).toBe(true);
    expect(Number.isFinite(bonuses.economyBonusPercent)).toBe(true);
    expect(bonuses.avgStabilityPercent).toBe(10);

    const spliced = spliceRaces(
      corruptedState,
      'human',
      'starborn',
      { energy: Number.NaN, gold: -200 },
      Number.POSITIVE_INFINITY
    );
    expect(spliced.success).toBe(false);
    expect(spliced.updatedResources).toEqual({ energy: 0, gold: 0 });
    expect(spliced.updatedState.labLevel).toBe(1);

    const validSpliceWithBadSeed = spliceRaces(
      corruptedState,
      'human',
      'starborn',
      { energy: 200, gold: 200 },
      Number.NaN
    );
    expect(validSpliceWithBadSeed.success).toBe(true);
    expect(Number.isFinite(validSpliceWithBadSeed.createdHybrid!.strength)).toBe(true);
    expect(validSpliceWithBadSeed.createdHybrid!.stabilityPercent).toBeGreaterThanOrEqual(10);
    expect(validSpliceWithBadSeed.createdHybrid!.stabilityPercent).toBeLessThanOrEqual(100);
  });
});
