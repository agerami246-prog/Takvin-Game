import { describe, expect, it } from 'vitest';
import {
  EVENT_CONSEQUENCE_CONFIG,
  evaluateEraProgressionPacing,
  evaluateEventConsequence,
  getRequiredTotalActionsForNextEra,
} from '../eventConsequencesAndPacingEngine';
import type { EventChoice, PlanetResources } from '../../types/game';

const BASE_CAPS: PlanetResources = {
  energy: 300,
  population: 300,
  power: 300,
  wisdom: 300,
};

const HEALTHY_RESOURCES: PlanetResources = {
  energy: 120,
  population: 110,
  power: 80,
  wisdom: 75,
};

describe('eventConsequencesAndPacingEngine', () => {
  it('deals tangible negative damage to resources, morale, and stability on blunder choices', () => {
    const blunderChoice: EventChoice = {
      label: 'یورش کورکورانه',
      effects: { power: 10, energy: -32, population: -20 },
      stabilityDelta: -12,
      moraleDelta: -10,
      riskLevel: 'blunder',
      isReckless: true,
    };

    const result = evaluateEventConsequence({
      choice: blunderChoice,
      currentResources: HEALTHY_RESOURCES,
      resourceCaps: BASE_CAPS,
      currentStability: 78,
      currentMorale: 78,
      era: 1,
      decisionElapsedMs: 3200,
      hasteStreak: 0,
    });

    expect(result.consequenceTier).toBe('blunder');
    expect(result.hastePenaltyApplied).toBe(false);
    expect(result.nextResources.energy).toBeLessThan(HEALTHY_RESOURCES.energy);
    expect(result.nextResources.population).toBeLessThan(HEALTHY_RESOURCES.population);
    expect(result.nextStability).toBe(66);
    expect(result.stabilityDelta).toBe(-12);
    expect(result.nextMorale).toBe(68);
    expect(result.moraleDelta).toBe(-10);
    expect(result.feedbackTitleFa.length).toBeGreaterThan(0);
  });

  it('penalizes rapid blind tapping streaks without penalizing a single quick click', () => {
    const choice: EventChoice = {
      label: 'تصمیم عجولانه',
      effects: { wisdom: 20, energy: -8 },
    };

    const firstQuick = evaluateEventConsequence({
      choice,
      currentResources: HEALTHY_RESOURCES,
      resourceCaps: BASE_CAPS,
      currentStability: 75,
      era: 1,
      decisionElapsedMs: 400,
      hasteStreak: 0,
    });

    expect(firstQuick.nextHasteStreak).toBe(1);
    expect(firstQuick.hastePenaltyApplied).toBe(false);

    const secondQuick = evaluateEventConsequence({
      choice,
      currentResources: firstQuick.nextResources,
      resourceCaps: BASE_CAPS,
      currentStability: firstQuick.nextStability,
      era: 1,
      decisionElapsedMs: 350,
      hasteStreak: firstQuick.nextHasteStreak,
    });

    expect(secondQuick.nextHasteStreak).toBe(2);
    expect(secondQuick.hastePenaltyApplied).toBe(true);
    expect(secondQuick.nextStability).toBeLessThan(firstQuick.nextStability);
    expect(secondQuick.nextMorale).toBeLessThan(firstQuick.nextMorale);
    expect(secondQuick.nextResources.energy).toBeLessThan(firstQuick.nextResources.energy);
    expect(secondQuick.nextResources.wisdom - firstQuick.nextResources.wisdom).toBeLessThan(
      firstQuick.nextResources.wisdom - HEALTHY_RESOURCES.wisdom,
    );
  });

  it('enforces anti-Soft-Lock floors so wrong choices never deadlock the save', () => {
    const catastrophicChoice: EventChoice = {
      label: 'مصرف کل ذخایر',
      effects: { energy: -500, population: -500, power: -500, wisdom: -500 },
      stabilityDelta: -90,
      moraleDelta: -90,
      riskLevel: 'blunder',
      isReckless: true,
    };

    const fragileResources: PlanetResources = {
      energy: 18,
      population: 14,
      power: 5,
      wisdom: 6,
    };

    const result = evaluateEventConsequence({
      choice: catastrophicChoice,
      currentResources: fragileResources,
      resourceCaps: BASE_CAPS,
      currentStability: 22,
      currentMorale: 24,
      era: 2,
      decisionElapsedMs: 250,
      hasteStreak: 4,
    });

    expect(result.antiSoftLockClamped).toBe(true);
    expect(result.nextResources.energy).toBeGreaterThanOrEqual(EVENT_CONSEQUENCE_CONFIG.minEnergyFloor);
    expect(result.nextResources.population).toBeGreaterThanOrEqual(EVENT_CONSEQUENCE_CONFIG.minPopulationFloor);
    expect(result.nextResources.power).toBeGreaterThanOrEqual(EVENT_CONSEQUENCE_CONFIG.minPowerFloor);
    expect(result.nextResources.wisdom).toBeGreaterThanOrEqual(EVENT_CONSEQUENCE_CONFIG.minWisdomFloor);
    expect(result.nextStability).toBeGreaterThanOrEqual(EVENT_CONSEQUENCE_CONFIG.minStabilityFloor);
    expect(result.nextMorale).toBeGreaterThanOrEqual(EVENT_CONSEQUENCE_CONFIG.minMoraleFloor);
  });

  it('handles non-finite inputs safely without producing NaN or Infinity', () => {
    const result = evaluateEventConsequence({
      choice: {
        label: 'آزمایش ورودی نامعتبر',
        effects: { energy: Number.NaN, power: Number.POSITIVE_INFINITY },
        stabilityDelta: Number.NaN,
      },
      currentResources: {
        energy: Number.NaN,
        population: 50,
        power: Number.NEGATIVE_INFINITY,
        wisdom: 40,
      },
      resourceCaps: BASE_CAPS,
      currentStability: Number.NaN,
      era: Number.NaN,
      decisionElapsedMs: Number.NaN,
      hasteStreak: Number.POSITIVE_INFINITY,
    });

    expect(Number.isFinite(result.nextResources.energy)).toBe(true);
    expect(Number.isFinite(result.nextResources.population)).toBe(true);
    expect(Number.isFinite(result.nextResources.power)).toBe(true);
    expect(Number.isFinite(result.nextResources.wisdom)).toBe(true);
    expect(Number.isFinite(result.nextStability)).toBe(true);
    expect(Number.isFinite(result.nextMorale)).toBe(true);
  });

  it('paces Era progression slower than flat %8 and gates by actions, wisdom, population, and stability', () => {
    const actionsForEra2 = getRequiredTotalActionsForNextEra(1);
    const actionsForEra3 = getRequiredTotalActionsForNextEra(2);

    expect(actionsForEra2).toBeGreaterThan(8);
    expect(actionsForEra3).toBeGreaterThan(actionsForEra2 + 8);

    // At 8 actions (old advancement threshold) era must NOT advance yet
    const atEight = evaluateEraProgressionPacing({
      currentEra: 1,
      totalActions: 8,
      resources: { energy: 100, population: 100, power: 100, wisdom: 100 },
      stability: 80,
    });
    expect(atEight.advanced).toBe(false);
    expect(atEight.nextEra).toBe(1);
    expect(atEight.blockerFa).not.toBeNull();

    // Enough actions, but low stability blocks Era advancement
    const lowStab = evaluateEraProgressionPacing({
      currentEra: 1,
      totalActions: actionsForEra2,
      resources: { energy: 100, population: 100, power: 100, wisdom: 100 },
      stability: 22,
    });
    expect(lowStab.advanced).toBe(false);
    expect(lowStab.blockerFa).toContain('ثبات');

    // Meeting all requirements advances to Era 2
    const ready = evaluateEraProgressionPacing({
      currentEra: 1,
      totalActions: actionsForEra2,
      resources: { energy: 100, population: 100, power: 100, wisdom: 100 },
      stability: 80,
    });
    expect(ready.advanced).toBe(true);
    expect(ready.nextEra).toBe(2);
    expect(ready.blockerFa).toBeNull();
  });

  it('escalates consecutive risky choices on stability, morale, power, unrest, and raid attraction while preserving anti-Soft-Lock floors', () => {
    const riskyChoice: EventChoice = {
      label: 'مالیات سنگین و لشکرکشی عجولانه',
      effects: { energy: -14, power: 4 },
      stabilityDelta: -6,
      moraleDelta: -5,
      riskLevel: 'reckless',
      isReckless: true,
    };

    const first = evaluateEventConsequence({
      choice: riskyChoice,
      currentResources: HEALTHY_RESOURCES,
      resourceCaps: BASE_CAPS,
      currentStability: 80,
      currentMorale: 80,
      era: 2,
      decisionElapsedMs: 3000,
      riskyStreak: 0,
    });
    expect(first.nextRiskyStreak).toBe(1);
    expect(first.raidAttractionTriggered).toBe(false);
    expect(first.defenseDragPct).toBe(0);

    const second = evaluateEventConsequence({
      choice: riskyChoice,
      currentResources: first.nextResources,
      resourceCaps: BASE_CAPS,
      currentStability: first.nextStability,
      currentMorale: first.nextMorale,
      era: 2,
      decisionElapsedMs: 3000,
      riskyStreak: first.nextRiskyStreak,
    });
    expect(second.nextRiskyStreak).toBe(2);
    expect(Math.abs(second.stabilityDelta)).toBeGreaterThan(Math.abs(first.stabilityDelta));
    expect(second.unrestEscalationPct).toBeGreaterThan(first.unrestEscalationPct);
    expect(second.defenseDragPct).toBeGreaterThan(0);
    expect(second.raidAttractionTriggered).toBe(false);

    const third = evaluateEventConsequence({
      choice: riskyChoice,
      currentResources: second.nextResources,
      resourceCaps: BASE_CAPS,
      currentStability: second.nextStability,
      currentMorale: second.nextMorale,
      era: 2,
      decisionElapsedMs: 3000,
      riskyStreak: second.nextRiskyStreak,
    });
    expect(third.nextRiskyStreak).toBe(3);
    expect(third.raidAttractionTriggered).toBe(true);
    expect(third.unrestEscalationPct).toBeGreaterThan(second.unrestEscalationPct);
    expect(third.feedbackDetailFa).toContain('یورش');
    expect(third.nextStability).toBeGreaterThanOrEqual(EVENT_CONSEQUENCE_CONFIG.minStabilityFloor);
    expect(third.nextMorale).toBeGreaterThanOrEqual(EVENT_CONSEQUENCE_CONFIG.minMoraleFloor);
  });
});
