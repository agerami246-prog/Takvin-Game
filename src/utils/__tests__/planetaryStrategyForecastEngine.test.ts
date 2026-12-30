import { describe, expect, it } from 'vitest';
import {
  computePlanetaryStrategyForecast,
  computePlanetaryStrategyForecastInto,
  createPlanetaryStrategyForecastBuffer,
  MAX_PREDICTED_COSMIC_CRISES,
  type PlanetaryStrategyInput,
} from '../planetaryStrategyForecastEngine';
import { computeSmartOracleRecommendations, type OracleActionTarget } from '../aiOracleGuideEngine';
import { createCivilizationCyclesSnapshot } from '../civilizationCyclesEngine';

const VALID_ORACLE_TARGETS = new Set<OracleActionTarget>([
  'open_build_plots',
  'open_build_workplaces',
  'open_town_hall',
  'open_mana_source',
  'open_crisis',
  'open_cemetery',
  'open_council_hall',
  'open_terraforming',
  'open_dungeon',
  'open_hunter_guild',
  'open_battle',
  'open_iranshahr',
  'open_roadmap',
]);

describe('planetaryStrategyForecastEngine', () => {
  it('computes much higher resilienceScore in healthy balanced city than in resource-scarce city', () => {
    const healthySnapshot = createCivilizationCyclesSnapshot();
    healthySnapshot.mainHouseLevel = 3;
    healthySnapshot.cycles.forEach((c) => {
      c.unlocked = c.unlockLevel <= 3;
      c.scorePct = 88;
      c.health = 'healthy';
    });

    const healthy = computePlanetaryStrategyForecast({
      mainHouseLevel: 3,
      gold: 900,
      goldRate: 12,
      energy: 280,
      energyCap: 300,
      energyRate: 9,
      waterCoveragePercent: 52,
      waterRate: 1.5,
      foodBalance: 24,
      foodRate: 6,
      wisdom: 260,
      wisdomRate: 6,
      manaStones: 5,
      manaStoneRate: 1,
      power: 160,
      powerRate: 4,
      population: 120,
      populationCap: 180,
      cyclesSnapshot: healthySnapshot,
      dominantClimateId: 7,
      tensionLevel: 0.1,
      nesyanPresence: 0.05,
      biomeShiftRatio: 0.05,
      planetNameFa: 'زمین نو',
    });

    const scarceSnapshot = createCivilizationCyclesSnapshot();
    scarceSnapshot.mainHouseLevel = 3;
    scarceSnapshot.cycles.forEach((c) => {
      c.unlocked = c.unlockLevel <= 3;
      c.scorePct = 22;
      c.health = 'critical';
    });
    scarceSnapshot.crisisPressurePct = 85;

    const scarce = computePlanetaryStrategyForecast({
      mainHouseLevel: 3,
      gold: 15,
      goldRate: -8,
      energy: 20,
      energyCap: 250,
      energyRate: -6,
      waterCoveragePercent: 7,
      waterRate: -2,
      foodBalance: -16,
      foodRate: -5,
      wisdom: 10,
      wisdomRate: 0,
      manaStones: 0,
      manaStoneRate: 0,
      power: 15,
      powerRate: -3,
      population: 195,
      populationCap: 200,
      hasActiveCrisis: true,
      activeCrisisPhase: 'active',
      activeCrisisMitigationProgress: 10,
      cyclesSnapshot: scarceSnapshot,
      dominantClimateId: 11,
      tensionLevel: 0.85,
      nesyanPresence: 0.78,
      biomeShiftRatio: 0.7,
    });

    expect(healthy.resilienceScore).toBeGreaterThanOrEqual(75);
    expect(scarce.resilienceScore).toBeLessThanOrEqual(40);
    expect(healthy.resilienceScore - scarce.resilienceScore).toBeGreaterThan(40);
    expect(healthy.axes).toHaveLength(5);
    expect(scarce.dominantPatternId).toBe('vital_deficit');
  });

  it('predicts cosmic crises (famine, drought/climate instability, nesyan rift) with valid targets & high-risk escalation', () => {
    const lv4Snapshot = createCivilizationCyclesSnapshot();
    lv4Snapshot.mainHouseLevel = 4;
    lv4Snapshot.crisisPressurePct = 78;
    lv4Snapshot.cycles.forEach((c) => {
      c.unlocked = c.unlockLevel <= 4;
    });

    const forecast = computePlanetaryStrategyForecast({
      mainHouseLevel: 4,
      gold: 400,
      goldRate: 5,
      energy: 22,
      energyCap: 240,
      energyRate: -6,
      waterCoveragePercent: 8,
      waterRate: -2,
      foodBalance: -18,
      foodRate: -5,
      population: 110,
      populationCap: 120,
      cyclesSnapshot: lv4Snapshot,
      dominantClimateId: 11,
      tensionLevel: 0.82,
      nesyanPresence: 0.88,
      biomeShiftRatio: 0.74,
    });

    expect(forecast.calmEarlyGameActive).toBe(false);
    expect(forecast.predictedCrises.length).toBeGreaterThanOrEqual(2);
    expect(forecast.predictedCrises.length).toBeLessThanOrEqual(MAX_PREDICTED_COSMIC_CRISES);

    const ids = forecast.predictedCrises.map((c) => c.id);
    expect(ids).toContain('famine_vital_drop');
    expect(ids).toContain('drought_climate_instability');
    expect(ids).toContain('nesyan_rift_surge');

    for (const c of forecast.predictedCrises) {
      expect(VALID_ORACLE_TARGETS.has(c.preventiveActionTarget)).toBe(true);
      expect(c.probabilityPct).toBeGreaterThanOrEqual(0);
      expect(c.probabilityPct).toBeLessThanOrEqual(100);
      expect(['low', 'medium', 'high']).toContain(c.riskLevel);
    }

    // Check high-risk prediction flows into aiOracleGuideEngine without locking active tutorial steps
    const oracleWithTutorial = computeSmartOracleRecommendations({
      mainHouseLevel: 4,
      gold: 400,
      goldRate: 5,
      energy: 22,
      energyCap: 240,
      energyRate: -6,
      waterCoveragePercent: 8,
      foodBalance: -18,
      foodRate: -5,
      farmCount: 1,
      bakeryCount: 1,
      blacksmithCount: 1,
      marketCount: 1,
      manaStones: 3,
      resolvedCrisesCount: 1,
      cemeteryCeremonyCount: 0,
      dominantClimateId: 11,
      tensionLevel: 0.82,
      nesyanPresence: 0.88,
      biomeShiftRatio: 0.74,
    });

    expect(oracleWithTutorial.activeStep.completedAll).toBe(false);
    expect(oracleWithTutorial.primaryUrgent.id).toBe(`step_${oracleWithTutorial.activeStep.stepId}`);
    const hasForecastSuggestion = oracleWithTutorial.nextSuggestions.some((s) =>
      s.id.startsWith('forecast_crisis_'),
    );
    expect(hasForecastSuggestion).toBe(true);
  });

  it('strictly enforces Lv.1 and Lv.2 early-game calm rule (no frightening cosmic/Nesyan alerts)', () => {
    for (const level of [1, 2] as const) {
      const earlyForecast = computePlanetaryStrategyForecast({
        mainHouseLevel: level,
        gold: 5,
        goldRate: -4,
        energy: 15,
        energyCap: 120,
        energyRate: -3,
        waterCoveragePercent: 10,
        waterRate: -1,
        foodBalance: -8,
        foodRate: -2,
        power: 0,
        powerRate: -2,
        tensionLevel: 0.99,
        nesyanPresence: 0.99,
        biomeShiftRatio: 0.95,
        crisisPressurePct: 95,
      });

      expect(earlyForecast.calmEarlyGameActive).toBe(true);
      for (const c of earlyForecast.predictedCrises) {
        expect(c.id).not.toBe('nesyan_rift_surge');
        expect(c.id).not.toBe('treasury_inflation_strain');
        expect(c.id).not.toBe('high_tier_defense_gap');
        expect(['famine_vital_drop', 'drought_climate_instability']).toContain(c.id);
        expect(c.titleFa).not.toContain('نسیان');
        expect(c.titleFa).not.toContain('قحطی');
        expect(c.causeFa).not.toContain('نسیان');
        expect(VALID_ORACLE_TARGETS.has(c.preventiveActionTarget)).toBe(true);
      }
    }
  });

  it('is strictly zero-allocation with computePlanetaryStrategyForecastInto and guards NaN/Infinity/negative inputs', () => {
    const buffer = createPlanetaryStrategyForecastBuffer();
    const axesArrayRef = buffer.axes;
    const axisRefs = [
      buffer.axes[0],
      buffer.axes[1],
      buffer.axes[2],
      buffer.axes[3],
      buffer.axes[4],
    ] as const;
    const predictedArrayRef = buffer.predictedCrises;

    const corruptedInput: PlanetaryStrategyInput = {
      mainHouseLevel: Number.NaN,
      gold: -99999,
      goldRate: Number.NEGATIVE_INFINITY,
      energy: Number.POSITIVE_INFINITY,
      energyCap: 0,
      energyRate: Number.NaN,
      waterCoveragePercent: -45,
      waterRate: Number.NaN,
      foodBalance: Number.NEGATIVE_INFINITY,
      foodRate: Number.NaN,
      wisdom: Number.NaN,
      wisdomRate: Number.POSITIVE_INFINITY,
      manaStones: -12,
      manaStoneRate: Number.NaN,
      power: -50,
      powerRate: Number.NaN,
      population: -10,
      populationCap: -5,
      tensionLevel: Number.NaN,
      nesyanPresence: Number.POSITIVE_INFINITY,
      biomeShiftRatio: Number.NEGATIVE_INFINITY,
      crisisPressurePct: Number.NaN,
    };

    const out1 = computePlanetaryStrategyForecastInto(corruptedInput, buffer);
    expect(out1).toBe(buffer);
    expect(out1.axes).toBe(axesArrayRef);
    expect(out1.predictedCrises).toBe(predictedArrayRef);
    for (let i = 0; i < 5; i += 1) {
      expect(out1.axes[i]).toBe(axisRefs[i]);
      expect(Number.isFinite(out1.axes[i].score)).toBe(true);
      expect(out1.axes[i].score).toBeGreaterThanOrEqual(0);
      expect(out1.axes[i].score).toBeLessThanOrEqual(100);
    }
    expect(Number.isFinite(out1.resilienceScore)).toBe(true);
    expect(out1.resilienceScore).toBeGreaterThanOrEqual(0);
    expect(out1.resilienceScore).toBeLessThanOrEqual(100);

    const firstSlotRefs = [...out1.predictedCrises];

    // Second invocation with different scenario must reuse exact container and slot references
    const out2 = computePlanetaryStrategyForecastInto(
      {
        mainHouseLevel: 5,
        energy: 10,
        energyCap: 300,
        waterCoveragePercent: 5,
        foodBalance: -20,
        nesyanPresence: 0.9,
        tensionLevel: 0.9,
      },
      buffer,
    );
    expect(out2).toBe(buffer);
    expect(out2.axes).toBe(axesArrayRef);
    expect(out2.predictedCrises).toBe(predictedArrayRef);
    if (firstSlotRefs.length > 0 && out2.predictedCrises.length > 0) {
      expect(out2.predictedCrises[0]).toBe(firstSlotRefs[0]);
    }
  });

  it('produces 100% pure Persian strings without raw keys or English identifiers', () => {
    const scenarios: PlanetaryStrategyInput[] = [
      { mainHouseLevel: 1, energy: 10, energyCap: 100, waterCoveragePercent: 8, foodBalance: -5 },
      { mainHouseLevel: 2, power: 140, powerRate: 6, gold: 450, goldRate: 10 },
      {
        mainHouseLevel: 4,
        energy: 15,
        energyCap: 240,
        waterCoveragePercent: 9,
        nesyanPresence: 0.85,
        tensionLevel: 0.85,
        biomeShiftRatio: 0.8,
        planetNameFa: 'unknown_ascii_slug',
        isIranShahrActive: false,
      },
      {
        mainHouseLevel: 5,
        isIranShahrActive: true,
        gold: 5000,
        goldRate: 25,
        wisdomRate: 9,
        waterCoveragePercent: 60,
      },
    ];

    const asciiRegex = /[A-Za-z]/;
    for (const sc of scenarios) {
      const res = computePlanetaryStrategyForecast(sc);
      expect(res.resilienceStatusFa).not.toMatch(asciiRegex);
      expect(res.dominantPatternLabelFa).not.toMatch(asciiRegex);
      expect(res.macroStrategyFa).not.toMatch(asciiRegex);
      expect(res.macroStrategyFa.length).toBeGreaterThan(15);
      for (const axis of res.axes) {
        expect(axis.labelFa).not.toMatch(asciiRegex);
        expect(axis.noteFa).not.toMatch(asciiRegex);
      }
      for (const c of res.predictedCrises) {
        expect(c.titleFa).not.toMatch(asciiRegex);
        expect(c.horizonLabelFa).not.toMatch(asciiRegex);
        expect(c.causeFa).not.toMatch(asciiRegex);
        expect(c.preventiveActionLabelFa).not.toMatch(asciiRegex);
      }
    }
  });
});
