import { describe, expect, it } from 'vitest';
import {
  advancePlanetStage,
  computePlanetStageCeilings,
  evaluatePlanetStageEligibility,
  getPlanetStageSpec,
  getPlanetStageVisualProfile,
  MAX_PLANET_STAGE,
  MIN_PLANET_STAGE,
  PLANET_EVOLUTION_STAGES,
  planetStageNumberToSlug,
  resolvePlanetStageNumber,
  type PlanetEvolutionHistoryEntry,
  type PlanetEvolutionStateInput,
} from '../planetEvolutionEngine';
import { calculateHousingCapacity } from '../populationEngine';

describe('planetEvolutionEngine (Phase 5 · Module 5.1 · TK-17)', () => {
  it('defines all 6 stages with strictly monotonic diameter, caps, ceilings, and requirements', () => {
    expect(PLANET_EVOLUTION_STAGES).toHaveLength(6);
    expect(PLANET_EVOLUTION_STAGES[0].stage).toBe(MIN_PLANET_STAGE);
    expect(PLANET_EVOLUTION_STAGES[0].nameFa).toBe('هسته اولیه');
    expect(PLANET_EVOLUTION_STAGES[0].nameEn).toBe('Primordial Core');
    expect(PLANET_EVOLUTION_STAGES[5].stage).toBe(MAX_PLANET_STAGE);
    expect(PLANET_EVOLUTION_STAGES[5].nameFa).toBe('جهان متعالی');
    expect(PLANET_EVOLUTION_STAGES[5].nameEn).toBe('Ascended World');

    for (let i = 0; i < PLANET_EVOLUTION_STAGES.length; i += 1) {
      const stage = PLANET_EVOLUTION_STAGES[i];
      expect(stage.stage).toBe(i + 1);
      expect(stage.nameFa.length).toBeGreaterThan(0);
      expect(stage.nameEn.length).toBeGreaterThan(0);
      expect(stage.unlockedFeaturesFa.length).toBeGreaterThan(0);
      expect(stage.wildlifeAwakeningChance).toBeGreaterThanOrEqual(0);
      expect(stage.wildlifeAwakeningChance).toBeLessThanOrEqual(1);

      if (i > 0) {
        const prev = PLANET_EVOLUTION_STAGES[i - 1];
        expect(stage.diameterKm).toBeGreaterThan(prev.diameterKm);
        expect(stage.originEnergyCap).toBeGreaterThan(prev.originEnergyCap);
        expect(stage.populationCeilingMultiplier).toBeGreaterThan(prev.populationCeilingMultiplier);
        expect(stage.powerCeiling).toBeGreaterThan(prev.powerCeiling);
        expect(stage.wildlifeAwakeningChance).toBeGreaterThan(prev.wildlifeAwakeningChance);
        expect(stage.minOriginEnergy).toBeGreaterThan(prev.minOriginEnergy);
        expect(stage.minPopulation).toBeGreaterThan(prev.minPopulation);
        expect(stage.minEraOrBuildings).toBeGreaterThan(prev.minEraOrBuildings);

        // Anti-softlock invariant: next stage energy requirement must be reachable under previous stage cap
        expect(stage.minOriginEnergy).toBeLessThanOrEqual(prev.originEnergyCap);
      }
    }
  });

  it('derives deterministic defaults (stage 1, originEnergy 0, empty history) for schemaVersion 2 saves with missing fields', () => {
    const emptyEligibility = evaluatePlanetStageEligibility({});
    expect(emptyEligibility.currentStage.stage).toBe(1);
    expect(emptyEligibility.nextStage?.stage).toBe(2);
    expect(emptyEligibility.canAdvance).toBe(false);
    expect(emptyEligibility.originEnergyCap).toBe(PLANET_EVOLUTION_STAGES[0].originEnergyCap);
    expect(emptyEligibility.currentDiameterKm).toBe(PLANET_EVOLUTION_STAGES[0].diameterKm);
    expect(emptyEligibility.clampedOriginEnergy).toBe(0);
    expect(emptyEligibility.missingRequirements.length).toBe(3);

    const undefinedEligibility = evaluatePlanetStageEligibility(undefined);
    expect(undefinedEligibility).toEqual(emptyEligibility);

    expect(resolvePlanetStageNumber(undefined)).toBe(1);
    expect(resolvePlanetStageNumber(Number.NaN)).toBe(1);
    expect(resolvePlanetStageNumber(-3)).toBe(1);
    expect(resolvePlanetStageNumber(99)).toBe(6);
    expect(resolvePlanetStageNumber('nebula')).toBe(1);
    expect(resolvePlanetStageNumber('ascended')).toBe(6);
    expect(planetStageNumberToSlug(1)).toBe('nebula');
    expect(planetStageNumberToSlug(6)).toBe('ascended');
  });

  it('evaluates eligibility accurately for locked, partial, and ready states', () => {
    const stage2 = getPlanetStageSpec(2);

    // Locked with partial progress (only energy met)
    const partial = evaluatePlanetStageEligibility({
      planetStage: 1,
      originEnergy: stage2.minOriginEnergy,
      population: Math.floor(stage2.minPopulation / 2),
      era: 1,
      buildingsCount: 0,
    });
    expect(partial.canAdvance).toBe(false);
    expect(partial.missingRequirements).toHaveLength(2);
    expect(partial.progressPercent).toBeGreaterThan(0);
    expect(partial.progressPercent).toBeLessThan(100);

    // Ready via era satisfying minEraOrBuildings
    const readyByEra = evaluatePlanetStageEligibility({
      planetStage: 1,
      originEnergy: stage2.minOriginEnergy,
      population: stage2.minPopulation,
      era: stage2.minEraOrBuildings,
      buildingsCount: 0,
    });
    expect(readyByEra.canAdvance).toBe(true);
    expect(readyByEra.missingRequirements).toEqual([]);
    expect(readyByEra.progressPercent).toBe(100);

    // Ready via buildingsCount satisfying minEraOrBuildings
    const readyByBuildings = evaluatePlanetStageEligibility({
      planetStage: 1,
      originEnergy: stage2.minOriginEnergy,
      population: stage2.minPopulation,
      era: 1,
      buildingsCount: stage2.minEraOrBuildings,
    });
    expect(readyByBuildings.canAdvance).toBe(true);
    expect(readyByBuildings.missingRequirements).toEqual([]);
    expect(readyByBuildings.progressPercent).toBe(100);
  });

  it('prevents advancing when locked without mutating input state or history', () => {
    const initialHistory: PlanetEvolutionHistoryEntry[] = [];
    const input: PlanetEvolutionStateInput = {
      planetStage: 1,
      originEnergy: 40,
      population: 25,
      era: 1,
      buildingsCount: 0,
      evolutionHistory: initialHistory,
    };

    const result = advancePlanetStage(input, 12);
    expect(result.advanced).toBe(false);
    expect(result.previousStage).toBe(1);
    expect(result.nextStage).toBe(1);
    expect(result.historyEntry).toBeNull();
    expect(result.reasonFa).toBeTruthy();
    expect(result.state.planetStage).toBe(1);
    expect(result.state.evolutionHistory).toEqual([]);
    expect(result.state.evolutionHistory).not.toBe(initialHistory);
    expect(input.planetStage).toBe(1);
    expect(initialHistory).toHaveLength(0);
  });

  it('advances safely across stages 1 to 6, logs immutable history entries, and clamps at Stage 6', () => {
    const baseHistory: PlanetEvolutionHistoryEntry[] = [];
    let currentState: PlanetEvolutionStateInput = {
      planetStage: 1,
      originEnergy: 0,
      population: 0,
      era: 1,
      buildingsCount: 0,
      evolutionHistory: baseHistory,
    };

    const snapshots: PlanetEvolutionHistoryEntry[] = [];

    for (let targetStage = 2; targetStage <= 6; targetStage += 1) {
      const targetSpec = getPlanetStageSpec(targetStage);
      const beforeAdvance: PlanetEvolutionStateInput = {
        ...currentState,
        originEnergy: targetSpec.minOriginEnergy,
        population: targetSpec.minPopulation,
        era: targetSpec.minEraOrBuildings,
        buildingsCount: targetSpec.minEraOrBuildings,
      };
      const prevHistoryRef = beforeAdvance.evolutionHistory;
      const prevHistoryLen = prevHistoryRef?.length ?? 0;

      const year = targetStage * 15;
      const outcome = advancePlanetStage(beforeAdvance, year);

      expect(outcome.advanced).toBe(true);
      expect(outcome.previousStage).toBe(targetStage - 1);
      expect(outcome.nextStage).toBe(targetStage);
      expect(outcome.stageSpec.stage).toBe(targetStage);
      expect(outcome.historyEntry).toEqual({
        stage: targetStage,
        year,
        titleFa: targetSpec.nameFa,
        diameterKm: targetSpec.diameterKm,
      });

      // Verify strict immutability of input state & history array
      expect(beforeAdvance.planetStage).toBe(targetStage - 1);
      expect(prevHistoryRef?.length ?? 0).toBe(prevHistoryLen);
      expect(outcome.state.evolutionHistory).not.toBe(prevHistoryRef);

      snapshots.push(outcome.historyEntry!);
      expect(outcome.state.evolutionHistory).toEqual(snapshots);
      currentState = outcome.state;
    }

    // Verify Stage 6 cap & maxed eligibility
    const stage6Eligibility = evaluatePlanetStageEligibility(currentState);
    expect(stage6Eligibility.currentStage.stage).toBe(6);
    expect(stage6Eligibility.nextStage).toBeNull();
    expect(stage6Eligibility.canAdvance).toBe(false);
    expect(stage6Eligibility.progressPercent).toBe(100);
    expect(stage6Eligibility.missingRequirements).toEqual([]);

    const overCapOutcome = advancePlanetStage(currentState, 999);
    expect(overCapOutcome.advanced).toBe(false);
    expect(overCapOutcome.previousStage).toBe(6);
    expect(overCapOutcome.nextStage).toBe(6);
    expect(overCapOutcome.state.planetStage).toBe(6);
    expect(overCapOutcome.historyEntry).toBeNull();
    expect(overCapOutcome.state.evolutionHistory).toHaveLength(5);
  });

  it('produces bounded, monotonic visual profiles across Stages 1-6 while respecting graphicsQuality', () => {
    const qualities = ['low', 'medium', 'high'] as const;

    for (const quality of qualities) {
      let prevScale = 0;
      let prevAtmo = 0;
      let prevCity = 0;
      let prevRing = -1;

      for (let stage = 1; stage <= 6; stage += 1) {
        const visual = getPlanetStageVisualProfile(stage, quality);

        expect(visual.stage).toBe(stage);
        expect(visual.planetScale).toBeGreaterThanOrEqual(0.85);
        expect(visual.planetScale).toBeLessThanOrEqual(1.35);
        expect(visual.atmosphereIntensity).toBeGreaterThanOrEqual(0.25);
        expect(visual.atmosphereIntensity).toBeLessThanOrEqual(1.5);
        expect(visual.cityLightDensity).toBeGreaterThanOrEqual(0.1);
        expect(visual.cityLightDensity).toBeLessThanOrEqual(1.0);
        expect(visual.orbitalRingOpacity).toBeGreaterThanOrEqual(0);
        expect(visual.orbitalRingOpacity).toBeLessThanOrEqual(0.9);

        expect(visual.planetScale).toBeGreaterThan(prevScale);
        expect(visual.atmosphereIntensity).toBeGreaterThan(prevAtmo);
        expect(visual.cityLightDensity).toBeGreaterThan(prevCity);
        expect(visual.orbitalRingOpacity).toBeGreaterThanOrEqual(prevRing);

        prevScale = visual.planetScale;
        prevAtmo = visual.atmosphereIntensity;
        prevCity = visual.cityLightDensity;
        prevRing = visual.orbitalRingOpacity;
      }
    }

    // Verify graphicsQuality scaling on Stage 6
    const low6 = getPlanetStageVisualProfile(6, 'low');
    const med6 = getPlanetStageVisualProfile(6, 'medium');
    const high6 = getPlanetStageVisualProfile(6, 'high');
    expect(low6.planetScale).toBe(high6.planetScale);
    expect(low6.detailFactor).toBeLessThan(med6.detailFactor);
    expect(med6.detailFactor).toBeLessThan(high6.detailFactor);
    expect(low6.atmosphereIntensity).toBeLessThan(high6.atmosphereIntensity);
    expect(low6.orbitalRingOpacity).toBeLessThan(high6.orbitalRingOpacity);
  });

  it('scales hard civilization ceilings and housing capacity multiplicatively with planet stage', () => {
    const stage1Ceilings = computePlanetStageCeilings(1, { population: 5000 });
    const stage6Ceilings = computePlanetStageCeilings(6, { population: 5000 });

    expect(stage6Ceilings.originEnergyCap).toBeGreaterThan(stage1Ceilings.originEnergyCap);
    expect(stage6Ceilings.populationCeiling).toBeGreaterThan(stage1Ceilings.populationCeiling);
    expect(stage6Ceilings.powerCeiling).toBeGreaterThan(stage1Ceilings.powerCeiling);

    const baseHousing = calculateHousingCapacity({ houseUpgradeLevel: 2 });
    const stage1Housing = calculateHousingCapacity({
      houseUpgradeLevel: 2,
      stagePopulationMultiplier: getPlanetStageSpec(1).populationCeilingMultiplier,
    });
    const stage4Housing = calculateHousingCapacity({
      houseUpgradeLevel: 2,
      stagePopulationMultiplier: getPlanetStageSpec(4).populationCeilingMultiplier,
    });

    expect(stage1Housing.totalCapacity).toBe(baseHousing.totalCapacity);
    expect(stage4Housing.totalCapacity).toBe(
      Math.round(baseHousing.totalCapacity * getPlanetStageSpec(4).populationCeilingMultiplier),
    );
  });
});
