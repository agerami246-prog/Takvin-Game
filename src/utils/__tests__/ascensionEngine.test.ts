import { describe, it, expect } from 'vitest';
import {
  createInitialAscensionState,
  evaluateAscensionPaths,
  calculateEmpireGloryScore,
  triggerCosmicAscension,
  EmpireMetricsSnapshot,
} from '../ascensionEngine';

const ZERO_METRICS: EmpireMetricsSnapshot = {
  colonyCount: 0,
  shipCount: 0,
  totalFleetPower: 0,
  battleVictories: 0,
  completedMegastructures: 0,
  totalMegastructureStages: 0,
  researchedTechLevels: 0,
  rareTechCount: 0,
  alliedFactionsCount: 0,
  activeTradeRoutesCount: 0,
};

describe('ascensionEngine', () => {
  it('1. creates initial ascension state with default unascended values', () => {
    const state = createInitialAscensionState();
    expect(state).toEqual({
      ascended: false,
      chosenPathId: null,
      ascendedYear: null,
      ascensionCount: 0,
    });
  });

  it('2. returns 0% progress and ready=false across all 4 paths for zero metrics', () => {
    const paths = evaluateAscensionPaths(ZERO_METRICS);
    expect(paths).toHaveLength(4);
    for (const p of paths) {
      expect(p.progressPercent).toBe(0);
      expect(p.ready).toBe(false);
    }
  });

  it('3. reaches 100% and ready=true for cosmic_architect when megastructure targets are met', () => {
    const paths = evaluateAscensionPaths({
      ...ZERO_METRICS,
      completedMegastructures: 2,
      totalMegastructureStages: 10,
    });
    const arch = paths.find((p) => p.id === 'cosmic_architect')!;
    expect(arch.progressPercent).toBe(100);
    expect(arch.ready).toBe(true);
  });

  it('4. reaches 100% and ready=true for tech_singularity when rare tech and research level targets are met', () => {
    const paths = evaluateAscensionPaths({
      ...ZERO_METRICS,
      rareTechCount: 2,
      researchedTechLevels: 12,
    });
    const tech = paths.find((p) => p.id === 'tech_singularity')!;
    expect(tech.progressPercent).toBe(100);
    expect(tech.ready).toBe(true);
  });

  it('5. reaches 100% and ready=true for galactic_hegemony when colonies, victories, and fleet power targets are met', () => {
    const paths = evaluateAscensionPaths({
      ...ZERO_METRICS,
      colonyCount: 4,
      battleVictories: 3,
      totalFleetPower: 500,
    });
    const heg = paths.find((p) => p.id === 'galactic_hegemony')!;
    expect(heg.progressPercent).toBe(100);
    expect(heg.ready).toBe(true);
  });

  it('6. reaches 100% and ready=true for galactic_federation when allies and trade routes targets are met', () => {
    const paths = evaluateAscensionPaths({
      ...ZERO_METRICS,
      alliedFactionsCount: 2,
      activeTradeRoutesCount: 3,
    });
    const fed = paths.find((p) => p.id === 'galactic_federation')!;
    expect(fed.progressPercent).toBe(100);
    expect(fed.ready).toBe(true);
  });

  it('7. clamps path progressPercent strictly to 100 when metrics exceed targets', () => {
    const paths = evaluateAscensionPaths({
      colonyCount: 20,
      shipCount: 50,
      totalFleetPower: 9000,
      battleVictories: 30,
      completedMegastructures: 6,
      totalMegastructureStages: 24,
      researchedTechLevels: 40,
      rareTechCount: 10,
      alliedFactionsCount: 8,
      activeTradeRoutesCount: 15,
    });
    for (const p of paths) {
      expect(p.progressPercent).toBe(100);
      expect(p.ready).toBe(true);
    }
  });

  it('8. computes empire glory score and advances Persian rank titles monotonically', () => {
    const fledgling = calculateEmpireGloryScore(ZERO_METRICS);
    expect(fledgling.score).toBe(0);
    expect(fledgling.rankTitleFa).toBe('تمدن نوپا');

    const regional = calculateEmpireGloryScore({
      ...ZERO_METRICS,
      colonyCount: 3,
      shipCount: 8,
    });
    expect(regional.score).toBeGreaterThanOrEqual(500);
    expect(regional.rankTitleFa).toBe('قدرت منطقه‌ای');

    const cosmic = calculateEmpireGloryScore({
      colonyCount: 6,
      shipCount: 15,
      totalFleetPower: 1200,
      battleVictories: 5,
      completedMegastructures: 3,
      totalMegastructureStages: 14,
      researchedTechLevels: 18,
      rareTechCount: 3,
      alliedFactionsCount: 3,
      activeTradeRoutesCount: 4,
    });
    expect(cosmic.score).toBeGreaterThanOrEqual(4500);
    expect(cosmic.rankTitleFa).toBe('معمار کیهان');
  });

  it('9. rejects triggerCosmicAscension when path is not ready and succeeds when ready', () => {
    const initial = createInitialAscensionState();

    const rejected = triggerCosmicAscension(initial, 'tech_singularity', ZERO_METRICS, 2450);
    expect(rejected.success).toBe(false);
    expect(rejected.updatedState.ascended).toBe(false);
    expect(rejected.updatedState.ascensionCount).toBe(0);

    const readyMetrics: EmpireMetricsSnapshot = {
      ...ZERO_METRICS,
      rareTechCount: 2,
      researchedTechLevels: 12,
    };
    const succeeded = triggerCosmicAscension(initial, 'tech_singularity', readyMetrics, 2450);
    expect(succeeded.success).toBe(true);
    expect(succeeded.updatedState.ascended).toBe(true);
    expect(succeeded.updatedState.chosenPathId).toBe('tech_singularity');
    expect(succeeded.updatedState.ascendedYear).toBe(2450);
    expect(succeeded.updatedState.ascensionCount).toBe(1);
  });

  it('10. guards against NaN, Infinity, and negative values in metrics and ascension trigger', () => {
    const corruptedMetrics: EmpireMetricsSnapshot = {
      colonyCount: -5,
      shipCount: Number.NaN,
      totalFleetPower: Number.NEGATIVE_INFINITY,
      battleVictories: -10,
      completedMegastructures: Number.NaN,
      totalMegastructureStages: -3,
      researchedTechLevels: Number.NaN,
      rareTechCount: -1,
      alliedFactionsCount: Number.NaN,
      activeTradeRoutesCount: -4,
    };

    const paths = evaluateAscensionPaths(corruptedMetrics);
    for (const p of paths) {
      expect(p.progressPercent).toBe(0);
      expect(p.ready).toBe(false);
    }

    const glory = calculateEmpireGloryScore(corruptedMetrics);
    expect(glory.score).toBe(0);
    expect(glory.rankTitleFa).toBe('تمدن نوپا');
  });
});
