import { describe, expect, it } from 'vitest';
import { ALL_RACES } from '../../data/raceData';
import { buildProceduralRacePartsPlan } from '../proceduralRacePartsEngine';
import {
  auditSingleRaceVisualPipeline,
  runFullRaceRegistryAudit,
} from '../raceRegistryAuditEngine';
import {
  CANONICAL_100_RACE_IDS,
  RACE_VISUAL_ARCHETYPES,
  resolveRaceVisualProfile,
} from '../raceVisualRegistryEngine';
import type { ThermalPresetId } from '../thermalPerformanceEngine';

const ALL_THERMAL_PRESETS: ReadonlyArray<ThermalPresetId> = [
  'ultra_cool',
  'balanced',
  'high_quality',
];

/**
 * Builds the canonical 100-race roster from the game's race data (`ALL_RACES` for race_1..race_50)
 * paired with the Wave 2 canonical registry IDs (`CANONICAL_100_RACE_IDS` for race_1..race_100),
 * deduplicated in stable canonical order.
 */
function buildCanonical100RaceList(): ReadonlyArray<string> {
  const orderedIds: string[] = [];
  const seen = new Set<string>();

  for (const race of ALL_RACES) {
    if (!seen.has(race.id)) {
      seen.add(race.id);
      orderedIds.push(race.id);
    }
  }
  for (const raceId of CANONICAL_100_RACE_IDS) {
    if (!seen.has(raceId)) {
      seen.add(raceId);
      orderedIds.push(raceId);
    }
  }
  return orderedIds;
}

describe('raceRegistryAuditEngine (Phase 20 — 100-Race Visual & Performance Audit + Zero-Leak Disposal)', () => {
  const canonical100Races = buildCanonical100RaceList();

  it('audits all 100 canonical races cleanly with zero issues and leak-free disposal across all thermal presets', () => {
    expect(canonical100Races.length).toBeGreaterThanOrEqual(100);

    const reportsByPreset = {} as Record<
      ThermalPresetId,
      ReturnType<typeof runFullRaceRegistryAudit>
    >;

    for (const presetId of ALL_THERMAL_PRESETS) {
      const report = runFullRaceRegistryAudit(canonical100Races, { presetId });
      reportsByPreset[presetId] = report;

      expect(report.totalRacesAudited).toBeGreaterThanOrEqual(100);
      expect(report.passedCount).toBe(report.totalRacesAudited);
      expect(report.failedCount).toBe(0);
      expect(report.issues).toHaveLength(0);
      expect(report.uniqueArchetypesCount).toBe(RACE_VISUAL_ARCHETYPES.length);
      expect(report.leakFree).toBe(true);
      expect(report.disposedResourcesCount).toBeGreaterThan(0);
      expect(report.disposedResourcesCount).toBe(
        report.sharedGeometryCacheCount + report.sharedMaterialCacheCount,
      );

      expect(Number.isFinite(report.maxEstimatedTriangles)).toBe(true);
      expect(Number.isFinite(report.averageEstimatedTriangles)).toBe(true);
      expect(report.maxEstimatedTriangles).toBeGreaterThan(0);
      expect(report.averageEstimatedTriangles).toBeGreaterThan(0);
      expect(report.averageEstimatedTriangles).toBeLessThanOrEqual(report.maxEstimatedTriangles);

      expect(report.summaryFa).toContain('راستی‌آزمایی');
      expect(report.summaryFa).toContain('بدون نشت حافظه');
      expect(report.summaryFa).toContain('✓');
    }

    // Ultra-cool thermal preset must enforce a strictly lower or equal triangle ceiling vs high_quality
    expect(reportsByPreset.ultra_cool.maxEstimatedTriangles).toBeLessThanOrEqual(
      reportsByPreset.high_quality.maxEstimatedTriangles,
    );
    expect(reportsByPreset.ultra_cool.averageEstimatedTriangles).toBeLessThanOrEqual(
      reportsByPreset.high_quality.averageEstimatedTriangles,
    );
    expect(reportsByPreset.ultra_cool.maxEstimatedTriangles).toBeLessThan(
      reportsByPreset.high_quality.maxEstimatedTriangles,
    );
  });

  it('verifies shared asset caching meaningfully deduplicates GPU geometries and materials across 100 races', () => {
    for (const presetId of ALL_THERMAL_PRESETS) {
      let totalSpawnedPartInstances = 0;
      for (const raceId of canonical100Races) {
        const profile = resolveRaceVisualProfile(raceId);
        const plan = buildProceduralRacePartsPlan(profile, { presetId });
        totalSpawnedPartInstances += plan.parts.length;
      }

      const report = runFullRaceRegistryAudit(canonical100Races, { presetId });

      expect(totalSpawnedPartInstances).toBeGreaterThan(0);
      expect(report.sharedGeometryCacheCount).toBeGreaterThan(0);
      expect(report.sharedMaterialCacheCount).toBeGreaterThan(0);

      // Both cached geometries and cached materials must be strictly fewer than total spawned part instances
      expect(report.sharedGeometryCacheCount).toBeLessThan(totalSpawnedPartInstances);
      expect(report.sharedMaterialCacheCount).toBeLessThan(totalSpawnedPartInstances);

      // Total cached GPU resources must also be strictly fewer than the uncached 2x (geo + mat) allocation cost
      expect(report.sharedGeometryCacheCount + report.sharedMaterialCacheCount).toBeLessThan(
        totalSpawnedPartInstances * 2,
      );
      expect(report.leakFree).toBe(true);
    }
  });

  it('also passes full Persian race names from ALL_RACES deterministically with zero leaks', () => {
    const persianRaceNames = ALL_RACES.map((race) => race.name);
    const reportA = runFullRaceRegistryAudit(persianRaceNames, { presetId: 'balanced' });
    const reportB = runFullRaceRegistryAudit(persianRaceNames, { presetId: 'balanced' });

    expect(reportA).toEqual(reportB);
    expect(reportA.totalRacesAudited).toBe(ALL_RACES.length);
    expect(reportA.failedCount).toBe(0);
    expect(reportA.issues).toHaveLength(0);
    expect(reportA.leakFree).toBe(true);
    expect(reportA.disposedResourcesCount).toBeGreaterThan(0);
  });

  it('catches synthetic invalid inputs cleanly in auditSingleRaceVisualPipeline without throwing', () => {
    // 1. Malformed raceId / presetId inputs must never throw
    expect(() => auditSingleRaceVisualPipeline('')).not.toThrow();
    expect(() => auditSingleRaceVisualPipeline('   ')).not.toThrow();
    expect(() => auditSingleRaceVisualPipeline(null as unknown as string)).not.toThrow();
    expect(() => auditSingleRaceVisualPipeline(undefined as unknown as string)).not.toThrow();
    expect(() =>
      auditSingleRaceVisualPipeline('unknown_synthetic_race_xyz', 'invalid_preset' as ThermalPresetId),
    ).not.toThrow();

    // 2. INVALID_COLOR detection
    const invalidColorAudit = auditSingleRaceVisualPipeline('race_1', 'balanced', {
      profile: {
        primaryColorHex: 'not-a-hex-color',
        accentColorHex: '#12345',
      },
    });
    expect(invalidColorAudit.ok).toBe(false);
    expect(invalidColorAudit.issues.filter((i) => i.code === 'INVALID_COLOR')).toHaveLength(2);

    // 3. NON_FINITE_SCALE detection (NaN, Infinity, non-positive)
    const nanScaleAudit = auditSingleRaceVisualPipeline('race_11', 'balanced', {
      profile: {
        traits: { scaleMultiplier: Number.NaN },
      },
    });
    expect(nanScaleAudit.ok).toBe(false);
    expect(nanScaleAudit.issues.some((i) => i.code === 'NON_FINITE_SCALE')).toBe(true);

    const zeroScaleAudit = auditSingleRaceVisualPipeline('race_11', 'balanced', {
      profile: {
        traits: { scaleMultiplier: -1 },
      },
    });
    expect(zeroScaleAudit.ok).toBe(false);
    expect(zeroScaleAudit.issues.some((i) => i.code === 'NON_FINITE_SCALE')).toBe(true);

    // 4. GLB_OVER_BUDGET detection (> 500 KB or NaN)
    const glbOverBudgetAudit = auditSingleRaceVisualPipeline('race_12', 'balanced', {
      profile: {
        maxGlbSizeKb: 750,
      },
    });
    expect(glbOverBudgetAudit.ok).toBe(false);
    expect(glbOverBudgetAudit.issues.some((i) => i.code === 'GLB_OVER_BUDGET')).toBe(true);

    // 5. EXCESSIVE_TRIANGLES detection (above ultra_cool 1500 cap or NaN)
    const excessiveTrisAudit = auditSingleRaceVisualPipeline('race_11', 'ultra_cool', {
      partsPlan: {
        estimatedTriangles: 2200,
      },
    });
    expect(excessiveTrisAudit.ok).toBe(false);
    expect(excessiveTrisAudit.issues.some((i) => i.code === 'EXCESSIVE_TRIANGLES')).toBe(true);

    const nanTrisAudit = auditSingleRaceVisualPipeline('race_11', 'balanced', {
      partsPlan: {
        estimatedTriangles: Number.NaN,
      },
    });
    expect(nanTrisAudit.ok).toBe(false);
    expect(nanTrisAudit.estimatedTriangles).toBe(0);
    expect(nanTrisAudit.issues.some((i) => i.code === 'EXCESSIVE_TRIANGLES')).toBe(true);

    // 6. MISSING_PARTS_KEY detection
    const validPlan = buildProceduralRacePartsPlan(resolveRaceVisualProfile('race_11'), {
      presetId: 'balanced',
    });
    const missingKeyAudit = auditSingleRaceVisualPipeline('race_11', 'balanced', {
      partsPlan: {
        parts: [
          {
            ...validPlan.parts[0],
            geometryCacheKey: '   ',
          },
        ],
      },
    });
    expect(missingKeyAudit.ok).toBe(false);
    expect(missingKeyAudit.issues.some((i) => i.code === 'MISSING_PARTS_KEY')).toBe(true);

    // 7. ANIM_NAN_POSE detection
    const nanPoseAudit = auditSingleRaceVisualPipeline('race_12', 'high_quality', {
      pose: {
        wingFlapZ: Number.NaN,
      },
    });
    expect(nanPoseAudit.ok).toBe(false);
    expect(nanPoseAudit.issues.some((i) => i.code === 'ANIM_NAN_POSE')).toBe(true);

    // Every reported issue carries a non-empty Persian messageFa
    const allSyntheticIssues = [
      ...invalidColorAudit.issues,
      ...nanScaleAudit.issues,
      ...glbOverBudgetAudit.issues,
      ...excessiveTrisAudit.issues,
      ...missingKeyAudit.issues,
      ...nanPoseAudit.issues,
    ];
    for (const issue of allSyntheticIssues) {
      expect(issue.messageFa.trim().length).toBeGreaterThan(0);
      expect(/[\u0600-\u06FF]/.test(issue.messageFa)).toBe(true);
    }
  });

  it('handles empty or non-array raceIds safely in runFullRaceRegistryAudit', () => {
    const emptyReport = runFullRaceRegistryAudit([]);
    expect(emptyReport.totalRacesAudited).toBe(0);
    expect(emptyReport.passedCount).toBe(0);
    expect(emptyReport.failedCount).toBe(0);
    expect(emptyReport.disposedResourcesCount).toBe(0);
    expect(emptyReport.leakFree).toBe(true);
    expect(emptyReport.issues).toHaveLength(0);

    const invalidListReport = runFullRaceRegistryAudit(null as unknown as string[]);
    expect(invalidListReport.totalRacesAudited).toBe(0);
    expect(invalidListReport.leakFree).toBe(true);
  });
});
