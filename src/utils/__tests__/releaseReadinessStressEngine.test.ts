import { describe, expect, it } from 'vitest';
import { ALL_RACES } from '../../data/raceData';
import {
  createGlbLazyAssetLoader,
  type GlbLoadPayload,
} from '../glbLazyAssetLoaderEngine';
import {
  loadResilientSaveWithFallback,
  writeResilientSaveWithBackup,
  type StorageLike,
} from '../localSaveResilienceEngine';
import { runFullRaceRegistryAudit } from '../raceRegistryAuditEngine';
import { CANONICAL_100_RACE_IDS } from '../raceVisualRegistryEngine';
import {
  runReleaseReadinessStressAudit,
  type ReleaseCheckCategory,
} from '../releaseReadinessStressEngine';
import type { ThermalPresetId } from '../thermalPerformanceEngine';
import { createWorldChunkStreamingController } from '../worldChunkStreamingLodEngine';

const ALL_THERMAL_PRESETS: ReadonlyArray<ThermalPresetId> = [
  'ultra_cool',
  'balanced',
  'high_quality',
];

const EXPECTED_CATEGORIES: ReadonlyArray<ReleaseCheckCategory> = [
  'thermal_pacer',
  'offline_save_v2',
  'race_animal_registries',
  'crowd_chunk_lod',
  'combat_vfx_audio_pool',
  'glb_lazy_loader',
];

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

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key: string, value: string): void {
      map.set(key, String(value));
    },
    removeItem(key: string): void {
      map.delete(key);
    },
  };
}

describe('releaseReadinessStressEngine (Phase 30 — v1.0 Release Gate & End-to-End Stress Audit)', () => {
  const canonical100Races = buildCanonical100RaceList();

  it('passes all 6 release-readiness checks across ultra_cool, balanced, and high_quality presets with zero leaks', () => {
    expect(canonical100Races.length).toBeGreaterThanOrEqual(100);

    for (const presetId of ALL_THERMAL_PRESETS) {
      const report = runReleaseReadinessStressAudit({
        presetId,
        raceIds: canonical100Races,
        stressFrames: 120,
      });

      expect(report.versionTag).toBe('1.0.0');
      expect(report.schemaVersion).toBe(2);
      expect(report.presetId).toBe(presetId);
      expect(report.isReleaseReady).toBe(true);
      expect(report.leakFree).toBe(true);
      expect(report.totalChecks).toBe(6);
      expect(report.passedChecks).toBe(report.totalChecks);
      expect(report.checks).toHaveLength(6);

      expect(report.summaryFa.trim().length).toBeGreaterThan(0);
      expect(/[\u0600-\u06FF]/.test(report.summaryFa)).toBe(true);
      expect(report.summaryFa).toContain('✓');

      const seenCategories = new Set<ReleaseCheckCategory>();
      for (const check of report.checks) {
        seenCategories.add(check.category);
        expect(check.passed).toBe(true);
        expect(Number.isFinite(check.durationMs)).toBe(true);
        expect(check.durationMs).toBeGreaterThanOrEqual(0);
        expect(check.detailsFa.trim().length).toBeGreaterThan(0);
        expect(/[\u0600-\u06FF]/.test(check.detailsFa)).toBe(true);
      }

      for (const expectedCat of EXPECTED_CATEGORIES) {
        expect(seenCategories.has(expectedCat)).toBe(true);
      }
    }
  });

  it('verifies offline schemaVersion: 2 corrupted-primary auto-recovery fallback explicitly', () => {
    const storage = createMemoryStorage();
    const primaryKey = 'takvin_test_save_v2';
    const backupKey = 'takvin_test_save_v2_backup';

    const originalSave = {
      schemaVersion: 2,
      planetName: 'ایران‌شهر',
      year: 108,
      gold: 9250,
    };

    const w1 = writeResilientSaveWithBackup(
      storage,
      primaryKey,
      backupKey,
      originalSave,
      {
        reason: 'initial_commit',
        nowMs: 1_700_000_000_000,
        createPreMutationBackup: true,
      },
    );
    expect(w1.ok).toBe(true);
    expect(w1.meta?.schemaVersion).toBe(2);

    const w2 = writeResilientSaveWithBackup(
      storage,
      primaryKey,
      backupKey,
      {
        ...originalSave,
        year: 109,
        gold: 9999,
      },
      {
        reason: 'pre_mutation_test',
        nowMs: 1_700_000_001_000,
        createPreMutationBackup: true,
      },
    );
    expect(w2.ok).toBe(true);

    // Corrupt primary save abruptly (simulating mid-write crash or truncated WebView storage)
    storage.setItem(primaryKey, '{"meta":{"schemaVersion":2,"checksum":"00000000"},"payload":{');

    const loaded = loadResilientSaveWithFallback<typeof originalSave>(
      storage,
      primaryKey,
      backupKey,
    );
    expect(loaded.source).toBe('backup');
    expect(loaded.status).toBe('backup_restored');
    expect(loaded.payload).toEqual(originalSave);
  });

  it('verifies zero-leak disposal across 100-race cache, 10x chunk streaming, and lazy GLB loader', async () => {
    const raceAudit = runFullRaceRegistryAudit(canonical100Races, {
      presetId: 'balanced',
    });
    expect(raceAudit.leakFree).toBe(true);
    expect(raceAudit.disposedResourcesCount).toBeGreaterThan(0);

    const chunkController = createWorldChunkStreamingController({
      presetId: 'balanced',
      worldRadiusChunks: 12,
    });
    chunkController.updateFocus(0, 0);
    chunkController.updateFocus(192, -160);
    expect(chunkController.getStats().loadedCount).toBeGreaterThan(0);

    const unloadedChunks = chunkController.disposeAll();
    expect(unloadedChunks).toBeGreaterThan(0);
    expect(chunkController.getStats().loadedCount).toBe(0);
    expect(chunkController.getLoadedChunks()).toHaveLength(0);

    let disposedGlbCount = 0;
    const loader = createGlbLazyAssetLoader({
      presetId: 'balanced',
      loaderFn: async (): Promise<GlbLoadPayload<{ dispose: () => void }>> => ({
        asset: {
          dispose() {
            disposedGlbCount += 1;
          },
        },
        fileSizeKb: 240,
        triangles: 1100,
        drawCalls: 1,
      }),
    });

    const res = await loader.requestAsset('/models/humanoid_base.glb', {
      priority: 'critical',
    });
    expect(res.status).toBe('ready');
    expect(loader.getStats().cachedCount).toBe(1);

    const disposedNow = loader.disposeAll();
    expect(disposedNow).toBe(1);
    expect(disposedGlbCount).toBe(1);
    expect(loader.getStats().cachedCount).toBe(0);
  });

  it('guards non-finite stressFrames, invalid presetId, and empty raceIds cleanly and deterministically', () => {
    const reportInvalid = runReleaseReadinessStressAudit({
      presetId: 'nonexistent_preset' as ThermalPresetId,
      raceIds: [],
      stressFrames: Number.NaN,
    });
    const reportDefault = runReleaseReadinessStressAudit();

    expect(reportInvalid.presetId).toBe('balanced');
    expect(reportInvalid.isReleaseReady).toBe(true);
    expect(reportInvalid.leakFree).toBe(true);
    expect(reportInvalid.passedChecks).toBe(6);

    expect(reportDefault.presetId).toBe('balanced');
    expect(reportDefault.isReleaseReady).toBe(true);
    expect(reportDefault.summaryFa).toBe(reportInvalid.summaryFa);
    expect(reportDefault.checks.map((c) => c.category)).toEqual(
      reportInvalid.checks.map((c) => c.category),
    );
    expect(reportDefault.checks.map((c) => c.passed)).toEqual(
      reportInvalid.checks.map((c) => c.passed),
    );
    expect(reportDefault.checks.map((c) => c.detailsFa)).toEqual(
      reportInvalid.checks.map((c) => c.detailsFa),
    );
  });
});
