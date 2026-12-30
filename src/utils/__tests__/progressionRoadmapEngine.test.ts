import { describe, expect, it } from 'vitest';
import {
  WORLD_SCOPE_TARGETS,
  computeWorldScopeCounter,
  evaluateConquestRoadmap,
  type ConquestMilestoneId,
  type ProgressionSnapshotInput,
} from '../progressionRoadmapEngine';

const EXPECTED_ORDER: ReadonlyArray<ConquestMilestoneId> = [
  'city_foundation',
  'law_orb_mastery',
  'dungeon_depths',
  'hell_realm',
  'city_conquest',
  'planet_colonization',
  'phoenix_taming',
];

describe('progressionRoadmapEngine (Phase 15)', () => {
  it('handles empty/fresh state with city_foundation as nextUnlock and 0 completed milestones', () => {
    const result = evaluateConquestRoadmap({});

    expect(result.totalCount).toBe(7);
    expect(result.completedCount).toBe(0);
    expect(result.overallPercent).toBe(0);
    expect(result.nextUnlock).not.toBeNull();
    expect(result.nextUnlock?.id).toBe('city_foundation');
    expect(result.nextUnlock?.status).toBe('in_progress');
    expect(result.milestones.map((m) => m.id)).toEqual(EXPECTED_ORDER);
    expect(result.milestones.map((m) => m.order)).toEqual([1, 2, 3, 4, 5, 6, 7]);

    for (const milestone of result.milestones) {
      expect(milestone.titleFa.trim().length).toBeGreaterThan(0);
      expect(milestone.subtitleFa.trim().length).toBeGreaterThan(0);
      expect(milestone.requirementFa.trim().length).toBeGreaterThan(0);
      expect(milestone.progressPercent).toBeGreaterThanOrEqual(0);
      expect(milestone.progressPercent).toBeLessThanOrEqual(100);
    }

    // Remaining milestones after the first should be locked in fresh state
    expect(result.milestones.slice(1).every((m) => m.status === 'locked')).toBe(true);
  });

  it('evaluates mid-game partial progression accurately and highlights the first incomplete milestone', () => {
    const midGameInput: ProgressionSnapshotInput = {
      playerLevel: 6,
      buildingCount: 5,
      masteredLawCount: 3,
      dungeonsCleared: 2,
      hellUnlocked: false,
      citiesConquered: 1,
      planetsUnlocked: 1,
      phoenixTamed: false,
    };

    const result = evaluateConquestRoadmap(midGameInput);

    expect(result.completedCount).toBe(2);
    expect(result.totalCount).toBe(7);
    expect(result.nextUnlock?.id).toBe('dungeon_depths');
    expect(result.nextUnlock?.status).toBe('in_progress');
    expect(result.nextUnlock?.progressPercent).toBe(67);
    expect(result.overallPercent).toBeGreaterThan(20);
    expect(result.overallPercent).toBeLessThan(80);

    const byId = Object.fromEntries(result.milestones.map((m) => [m.id, m]));
    expect(byId.city_foundation.status).toBe('completed');
    expect(byId.law_orb_mastery.status).toBe('completed');
    expect(byId.dungeon_depths.status).toBe('in_progress');
    expect(byId.hell_realm.status).toBe('locked');
    expect(byId.city_conquest.status).toBe('in_progress');
    expect(byId.planet_colonization.status).toBe('in_progress');
    expect(byId.phoenix_taming.status).toBe('locked');
  });

  it('evaluates full end-game completion with nextUnlock === null and overallPercent === 100', () => {
    const endGameInput: ProgressionSnapshotInput = {
      playerLevel: 25,
      buildingCount: 18,
      masteredLawCount: 12,
      dungeonsCleared: 10,
      hellUnlocked: true,
      citiesConquered: 10,
      planetsUnlocked: 4,
      phoenixTamed: true,
    };

    const result = evaluateConquestRoadmap(endGameInput);

    expect(result.completedCount).toBe(7);
    expect(result.totalCount).toBe(7);
    expect(result.overallPercent).toBe(100);
    expect(result.nextUnlock).toBeNull();
    expect(
      result.milestones.every(
        (m) => m.status === 'completed' && m.progressPercent === 100,
      ),
    ).toBe(true);
  });

  it('degrades safely on non-finite, NaN, and negative inputs without throwing or producing NaN', () => {
    const malformedInput: ProgressionSnapshotInput = {
      playerLevel: Number.NaN,
      buildingCount: -12,
      masteredLawCount: Number.NEGATIVE_INFINITY,
      dungeonsCleared: Number.POSITIVE_INFINITY,
      hellUnlocked: false,
      citiesConquered: -999,
      planetsUnlocked: Number.NaN,
      phoenixTamed: false,
    };

    expect(() => evaluateConquestRoadmap(malformedInput)).not.toThrow();
    expect(() => computeWorldScopeCounter(malformedInput)).not.toThrow();

    const roadmap = evaluateConquestRoadmap(malformedInput);
    expect(Number.isFinite(roadmap.overallPercent)).toBe(true);
    expect(roadmap.overallPercent).toBe(0);
    expect(roadmap.completedCount).toBe(0);
    expect(roadmap.nextUnlock?.id).toBe('city_foundation');
    for (const m of roadmap.milestones) {
      expect(Number.isFinite(m.progressPercent)).toBe(true);
      expect(m.progressPercent).toBeGreaterThanOrEqual(0);
      expect(m.progressPercent).toBeLessThanOrEqual(100);
    }

    const scope = computeWorldScopeCounter(malformedInput);
    expect(scope.dungeonsCleared).toBe(0);
    expect(scope.citiesConquered).toBe(0);
    expect(scope.planetsUnlocked).toBe(0);
    expect(scope.overallScopePercent).toBe(0);
    expect(Number.isFinite(scope.overallScopePercent)).toBe(true);
    expect(scope.summaryFa.trim().length).toBeGreaterThan(0);
  });

  it('computes 10x world scope counter with clamped [0, 100] percentages and non-empty Persian summaryFa', () => {
    const emptyScope = computeWorldScopeCounter({});
    expect(emptyScope.dungeonTargetScale).toBe(WORLD_SCOPE_TARGETS.dungeonTargetScale);
    expect(emptyScope.cityTargetScale).toBe(WORLD_SCOPE_TARGETS.cityTargetScale);
    expect(emptyScope.planetTargetScale).toBe(WORLD_SCOPE_TARGETS.planetTargetScale);
    expect(emptyScope.overallScopePercent).toBe(0);
    expect(emptyScope.summaryFa).toContain('وسعت فتح‌شده جهان');
    expect(emptyScope.summaryFa).toContain('۰٪');

    const partialScope = computeWorldScopeCounter({
      dungeonsCleared: 5,
      citiesConquered: 2,
      planetsUnlocked: 1,
    });
    // (0.5 + 0.2 + 0.25) / 3 = 0.3166 -> 32%
    expect(partialScope.overallScopePercent).toBe(32);
    expect(partialScope.summaryFa).toBe('وسعت فتح‌شده جهان: ۳۲٪');

    const overflowScope = computeWorldScopeCounter({
      dungeonsCleared: 999,
      citiesConquered: 500,
      planetsUnlocked: 40,
    });
    expect(overflowScope.overallScopePercent).toBe(100);
    expect(overflowScope.summaryFa).toBe('وسعت فتح‌شده جهان: ۱۰۰٪');
  });
});
