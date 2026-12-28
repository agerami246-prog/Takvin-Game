import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  createTerraformingDisposalTracker,
  createTerraformingGpuBudgetState,
  createTerraformingGpuFrameSample,
  deserializeTerraformingGpuAuditPreferences,
  disposeTerraformingGpuBudgetState,
  getTerraformingGpuBudgetThresholds,
  GPU_FRAME_SAMPLE_WINDOW,
  recordTerraformingGpuFrameInPlace,
  recordTerraformingGpuSkippedFrameInPlace,
  resetTerraformingGpuBudgetPeaksInPlace,
  resolveTerraformingGpuThresholdsFromProfile,
  sampleTerraformingGpuBudgetSummary,
  serializeTerraformingGpuAuditPreferences,
  setTerraformingGpuBudgetPresetInPlace,
  TERRAFORMING_GPU_BUDGET_SCHEMA_VERSION,
  TERRAFORMING_GPU_BUDGET_THRESHOLDS,
} from '../terraformingGpuBudgetEngine';
import { getThermalProfile } from '../thermalPerformanceEngine';
import { createLivingTerrainGrid } from '../livingTerrainGridEngine';
import {
  createDynamicTerrainGeometry,
  disposeDynamicTerrainGeometry,
  syncTerrainMeshRegion,
  type TerrainSyncResult,
} from '../livingTerrainMeshEngine';
import {
  syncTerrainNormalsAndColors,
  type TerrainShadingSyncResult,
} from '../livingTerrainShadingEngine';
import {
  createTerraformingAmbientAudioOutput,
  createTerraformingAmbientSyncResult,
  syncTerraformingAmbientAudioRuntime,
} from '../terraformingAmbientAudioEngine';

function extractUseFrameBodies(source: string): string[] {
  const bodies: string[] = [];
  let cursor = 0;
  while (cursor < source.length) {
    const idx = source.indexOf('useFrame(', cursor);
    if (idx === -1) break;
    const bodyStart = source.indexOf('{', idx);
    if (bodyStart === -1) break;
    let depth = 0;
    let i = bodyStart;
    for (; i < source.length; i += 1) {
      const ch = source[i];
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          bodies.push(source.slice(bodyStart, i + 1));
          cursor = i + 1;
          break;
        }
      }
    }
    if (depth !== 0) break;
  }
  return bodies;
}

describe('terraformingGpuBudgetEngine (Phase 47 GPU, Draw Call & Zero-Allocation Audit)', () => {
  it('resolves strict monotonic GPU/memory thresholds for all 3 thermal presets with safe fallback', () => {
    const cool = getTerraformingGpuBudgetThresholds('ultra_cool');
    const balanced = getTerraformingGpuBudgetThresholds('balanced');
    const high = getTerraformingGpuBudgetThresholds('high_quality');

    expect(cool.targetFps).toBe(30);
    expect(balanced.targetFps).toBe(45);
    expect(high.targetFps).toBe(60);

    expect(cool.maxDrawCalls).toBeLessThan(balanced.maxDrawCalls);
    expect(balanced.maxDrawCalls).toBeLessThan(high.maxDrawCalls);
    expect(cool.maxTriangles).toBeLessThan(balanced.maxTriangles);
    expect(balanced.maxTriangles).toBeLessThan(high.maxTriangles);
    expect(cool.maxGeometries).toBeLessThan(balanced.maxGeometries);
    expect(cool.maxActivePointLights).toBeLessThan(balanced.maxActivePointLights);
    expect(cool.enableShadows).toBe(false);
    expect(balanced.enableShadows).toBe(true);
    expect(high.enableShadows).toBe(true);

    expect(getTerraformingGpuBudgetThresholds('invalid_preset')).toBe(
      TERRAFORMING_GPU_BUDGET_THRESHOLDS.balanced,
    );
    expect(getTerraformingGpuBudgetThresholds(null)).toBe(
      TERRAFORMING_GPU_BUDGET_THRESHOLDS.balanced,
    );
    expect(resolveTerraformingGpuThresholdsFromProfile(getThermalProfile('ultra_cool'))).toBe(
      cool,
    );
  });

  it('mutates state strictly in-place over 240+ frames without reallocating ring buffers and tracks peaks/leaks', () => {
    const state = createTerraformingGpuBudgetState('balanced');
    const sample = createTerraformingGpuFrameSample();
    const initialRingRef = state.frameTimeMsRing;

    expect(state.schemaVersion).toBe(TERRAFORMING_GPU_BUDGET_SCHEMA_VERSION);
    expect(initialRingRef.length).toBe(GPU_FRAME_SAMPLE_WINDOW);

    for (let frame = 0; frame < 240; frame += 1) {
      sample.drawCalls = 26 + (frame % 5);
      sample.triangles = 22_000 + (frame % 7) * 500;
      sample.geometries = 34;
      sample.textures = 6;
      sample.frameDeltaSec = 1 / 45;
      sample.activeLayerCount = 6;
      sample.activePointLightCount = 3;
      sample.prefersReducedMotion = false;
      recordTerraformingGpuFrameInPlace(state, sample);
    }

    // Ring buffer identity must never be replaced
    expect(state.frameTimeMsRing).toBe(initialRingRef);
    expect(state.frameCount).toBe(240);
    expect(state.ringFilledCount).toBe(GPU_FRAME_SAMPLE_WINDOW);
    expect(state.hasBaseline).toBe(true);
    expect(state.peakDrawCalls).toBe(30);
    expect(state.peakTriangles).toBe(25_000);
    expect(state.status).toBe('optimal');

    const summary = sampleTerraformingGpuBudgetSummary(state);
    expect(summary.schemaVersion).toBe(2);
    expect(summary.status).toBe('optimal');
    expect(summary.statusFa).toBe('بهینه');
    expect(summary.currentFps).toBe(45);
    expect(summary.avgFrameTimeMs).toBeCloseTo(22.2, 1);
    expect(summary.geometryDeltaFromBaseline).toBe(0);
    expect(summary.textureDeltaFromBaseline).toBe(0);

    // Simulate leaked geometries/textures and verify drift detection
    sample.geometries = 37;
    sample.textures = 8;
    recordTerraformingGpuFrameInPlace(state, sample);
    const leakSummary = sampleTerraformingGpuBudgetSummary(state);
    expect(leakSummary.geometryDeltaFromBaseline).toBe(3);
    expect(leakSummary.textureDeltaFromBaseline).toBe(2);

    // Reset peaks & baseline in-place
    resetTerraformingGpuBudgetPeaksInPlace(state);
    const resetSummary = sampleTerraformingGpuBudgetSummary(state);
    expect(resetSummary.geometryDeltaFromBaseline).toBe(0);
    expect(resetSummary.textureDeltaFromBaseline).toBe(0);
    expect(resetSummary.peakDrawCalls).toBe(sample.drawCalls);
  });

  it('transitions deterministically across optimal -> caution -> over_budget and reacts to preset switching', () => {
    const state = createTerraformingGpuBudgetState('balanced');
    const sample = createTerraformingGpuFrameSample();

    // Optimal (< 80% of 72 draw calls)
    sample.drawCalls = 40;
    sample.triangles = 30_000;
    sample.geometries = 40;
    sample.textures = 6;
    sample.frameDeltaSec = 1 / 45;
    sample.activePointLightCount = 3;
    recordTerraformingGpuFrameInPlace(state, sample);
    expect(state.status).toBe('optimal');

    // Caution (>= 80% of 72 draw calls -> 60 DC)
    sample.drawCalls = 60;
    recordTerraformingGpuFrameInPlace(state, sample);
    expect(state.status).toBe('caution');
    expect(sampleTerraformingGpuBudgetSummary(state).statusFa).toBe('مرزی');

    // Over budget (> 100% draw calls -> 80 DC)
    sample.drawCalls = 80;
    recordTerraformingGpuFrameInPlace(state, sample);
    expect(state.status).toBe('over_budget');
    expect(sampleTerraformingGpuBudgetSummary(state).statusFa).toBe('فشار بالا');

    // Switching to high_quality (maxDrawCalls 96, target 60 FPS) keeps caution due to 80 DC & 45 FPS frame time
    setTerraformingGpuBudgetPresetInPlace(state, 'high_quality');
    expect(state.status).toBe('caution');

    // Dropping DC to 52 at 60 FPS: optimal in high_quality, over_budget in ultra_cool (max 48)
    const hqState = createTerraformingGpuBudgetState('high_quality');
    sample.drawCalls = 52;
    sample.frameDeltaSec = 1 / 60;
    sample.activePointLightCount = 2;
    recordTerraformingGpuFrameInPlace(hqState, sample);
    expect(hqState.status).toBe('optimal');

    setTerraformingGpuBudgetPresetInPlace(hqState, 'ultra_cool');
    expect(hqState.status).toBe('over_budget');

    // Exceeding activePointLightCount alone triggers over_budget
    sample.drawCalls = 20;
    sample.activePointLightCount = 4; // ultra_cool max is 2
    recordTerraformingGpuFrameInPlace(hqState, sample);
    expect(hqState.status).toBe('over_budget');
  });

  it('guards against NaN, Infinity, and negative numeric inputs without corrupting state or summary', () => {
    const state = createTerraformingGpuBudgetState('balanced');
    const sample = createTerraformingGpuFrameSample();
    sample.drawCalls = Number.NaN;
    sample.triangles = Number.POSITIVE_INFINITY;
    sample.geometries = -50;
    sample.textures = Number.NEGATIVE_INFINITY;
    sample.frameDeltaSec = Number.NaN;
    sample.activeLayerCount = -3;
    sample.activePointLightCount = Number.NaN;
    sample.prefersReducedMotion = true;

    recordTerraformingGpuFrameInPlace(state, sample);
    recordTerraformingGpuSkippedFrameInPlace(state);

    const summary = sampleTerraformingGpuBudgetSummary(state);
    expect(Number.isFinite(summary.currentFps)).toBe(true);
    expect(Number.isFinite(summary.avgFrameTimeMs)).toBe(true);
    expect(summary.drawCalls).toBe(0);
    expect(summary.triangles).toBe(0);
    expect(summary.geometries).toBe(0);
    expect(summary.textures).toBe(0);
    expect(summary.activeLayerCount).toBe(0);
    expect(summary.activePointLightCount).toBe(0);
    expect(summary.skippedFrameCount).toBe(1);
    expect(summary.prefersReducedMotion).toBe(true);
  });

  it('preserves schemaVersion: 2 serialization round-trip and defensive deserialization defaults', () => {
    const state = createTerraformingGpuBudgetState('ultra_cool');
    const sample = createTerraformingGpuFrameSample();
    sample.drawCalls = 34;
    sample.triangles = 29_500;
    recordTerraformingGpuFrameInPlace(state, sample);

    const serialized = serializeTerraformingGpuAuditPreferences(state);
    expect(serialized).toEqual({
      schemaVersion: 2,
      thermalPresetId: 'ultra_cool',
      lastPeakDrawCalls: 34,
      lastPeakTriangles: 29_500,
    });

    const restored = deserializeTerraformingGpuAuditPreferences(serialized);
    expect(restored).toEqual(serialized);

    // Malformed / legacy / NaN payloads fall back safely to schemaVersion: 2 defaults
    expect(deserializeTerraformingGpuAuditPreferences(null, 'high_quality')).toEqual({
      schemaVersion: 2,
      thermalPresetId: 'high_quality',
      lastPeakDrawCalls: 0,
      lastPeakTriangles: 0,
    });
    expect(
      deserializeTerraformingGpuAuditPreferences({
        schemaVersion: 1,
        thermalPresetId: 'nonexistent',
        lastPeakDrawCalls: -10,
        lastPeakTriangles: Number.NaN,
      }),
    ).toEqual({
      schemaVersion: 2,
      thermalPresetId: 'balanced',
      lastPeakDrawCalls: 0,
      lastPeakTriangles: 0,
    });
  });

  it('guarantees deterministic, idempotent GPU resource disposal even if a resource throws', () => {
    const tracker = createTerraformingDisposalTracker();
    const disposeGeo = vi.fn();
    const disposeMat = vi.fn();
    const disposeFaulty = vi.fn(() => {
      throw new Error('simulated context lost');
    });
    const disposeTex = vi.fn();

    const geoRes = { dispose: disposeGeo };
    const matRes = { dispose: disposeMat };
    const faultyRes = { dispose: disposeFaulty };
    const texRes = { dispose: disposeTex };

    expect(tracker.register(geoRes)).toBe(true);
    expect(tracker.register(geoRes)).toBe(false); // duplicate ignored
    expect(tracker.register(null)).toBe(false);
    expect(tracker.register(matRes)).toBe(true);
    expect(tracker.register(faultyRes)).toBe(true);
    expect(tracker.register(texRes)).toBe(true);

    expect(tracker.registeredCount).toBe(4);
    expect(tracker.activeCount).toBe(4);
    expect(tracker.isClean).toBe(false);

    const disposedNow = tracker.disposeAll();
    expect(disposedNow).toBe(4);
    expect(tracker.activeCount).toBe(0);
    expect(tracker.disposedCount).toBe(4);
    expect(tracker.isClean).toBe(true);
    expect(disposeGeo).toHaveBeenCalledTimes(1);
    expect(disposeMat).toHaveBeenCalledTimes(1);
    expect(disposeFaulty).toHaveBeenCalledTimes(1);
    expect(disposeTex).toHaveBeenCalledTimes(1);

    // Second disposeAll is an idempotent no-op
    expect(tracker.disposeAll()).toBe(0);
    expect(disposeGeo).toHaveBeenCalledTimes(1);

    // State disposal zeroes ring buffer and blocks further writes
    const state = createTerraformingGpuBudgetState('balanced');
    const sample = createTerraformingGpuFrameSample();
    sample.drawCalls = 24;
    recordTerraformingGpuFrameInPlace(state, sample);
    disposeTerraformingGpuBudgetState(state);
    expect(state.disposed).toBe(true);
    expect(state.drawCalls).toBe(0);
    expect(state.frameTimeMsRing.every((v) => v === 0)).toBe(true);

    sample.drawCalls = 99;
    recordTerraformingGpuFrameInPlace(state, sample);
    expect(state.drawCalls).toBe(0);
    disposeTerraformingGpuBudgetState(state); // idempotent
  });

  it('reuses caller-supplied outResult objects in terrain mesh, terrain shading, and ambient audio sync', () => {
    const grid = createLivingTerrainGrid({ width: 12, height: 12, cellSize: 1 });
    const geometry = createDynamicTerrainGeometry(grid);
    try {
      const meshOut: TerrainSyncResult = {
        updatedVertexCount: 0,
        minX: 0,
        maxX: 0,
        minZ: 0,
        maxZ: 0,
      };
      const meshRes = syncTerrainMeshRegion({ geometry, grid }, meshOut);
      expect(meshRes).toBe(meshOut);
      expect(meshRes.updatedVertexCount).toBe(grid.width * grid.height);

      const shadingOut: TerrainShadingSyncResult = {
        updatedVertexCount: 0,
        rockVertexCount: 0,
      };
      const shadingRes = syncTerrainNormalsAndColors({ geometry, grid }, shadingOut);
      expect(shadingRes).toBe(shadingOut);
      expect(shadingRes.updatedVertexCount).toBe(grid.width * grid.height);
    } finally {
      disposeDynamicTerrainGeometry(geometry);
    }

    const ambientOut = createTerraformingAmbientAudioOutput();
    const syncOut = createTerraformingAmbientSyncResult();
    const syncRes = syncTerraformingAmbientAudioRuntime(
      ambientOut,
      { mutedOverride: true },
      syncOut,
    );
    expect(syncRes).toBe(syncOut);
  });

  it('enforces zero per-frame Three.js heap allocations, zero setState in useFrame, and zero return-null stubs across audited 3D components', () => {
    const auditedComponents = [
      'src/components/TerraformingGpuAuditor3D.tsx',
      'src/components/LivingValleyMistAndGlow3D.tsx',
      'src/components/LivingInstancedSnow3D.tsx',
      'src/components/TerraformingBrushRing3D.tsx',
      'src/components/LivingAtmosphereLighting3D.tsx',
      'src/components/LivingSnowAccumulation3D.tsx',
      'src/components/LivingSoilMoistureFlora3D.tsx',
      'src/components/LivingForestGrove3D.tsx',
      'src/components/WaterfallImpactParticles3D.tsx',
      'src/components/LivingSettlementWindows3D.tsx',
      'src/components/GlowingSpringPlacementTool3D.tsx',
    ];

    const forbiddenUseFrameAlloc =
      /\bnew\s+(?:THREE\.)?(?:Vector[234]|Color|Matrix[34]|Euler|Quaternion|Object3D|Box3|Sphere|Raycaster)\s*\(/;
    const forbiddenUseFrameSetState = /\bset[A-Z][A-Za-z0-9_]*\s*\(/;

    for (const relPath of auditedComponents) {
      const absPath = path.resolve(process.cwd(), relPath);
      const source = fs.readFileSync(absPath, 'utf8');
      const useFrameBodies = extractUseFrameBodies(source);
      for (const body of useFrameBodies) {
        expect(body, `${relPath} must not allocate Three.js objects inside useFrame`).not.toMatch(
          forbiddenUseFrameAlloc,
        );
        // Allow Three.js setters like .setRGB / .setScalar / .setMatrixAt — only forbid bare React setState(...) calls
        const bareSetCalls = body.match(/(?<![.\w])set[A-Z][A-Za-z0-9_]*\s*\(/g) ?? [];
        expect(
          bareSetCalls.filter((call) => forbiddenUseFrameSetState.test(call)),
          `${relPath} must not invoke React setState inside useFrame`,
        ).toEqual([]);
      }
    }

    // Zero return-null stubs in auditor and snow components
    for (const relPath of [
      'src/components/TerraformingGpuAuditor3D.tsx',
      'src/components/LivingInstancedSnow3D.tsx',
    ]) {
      const source = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      expect(source).not.toMatch(/\breturn\s+null\b/);
    }
  });
});
