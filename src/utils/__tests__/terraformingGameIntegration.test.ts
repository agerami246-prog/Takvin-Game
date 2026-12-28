import { describe, expect, it } from 'vitest';
import {
  createTerraformingGameBridgeState,
  enterLiveTerraformingMode,
  exitLiveTerraformingMode,
  mergeTerraformingIntoGameSave,
  reconcilePlanetTerraformingSave,
  summarizeTerraformingSaveForHud,
} from '../terraformingGameBridgeEngine';
import {
  applyLivingTerraformingSaveToWorld,
  serializeLivingTerraformingState,
} from '../livingTerraformingSaveEngine';
import { createLivingTerrainGrid, setTerrainHeight } from '../livingTerrainGridEngine';
import { applyRaiseMountainBrush } from '../terraformingRaiseBrushEngine';
import { applyDigChannelBrush } from '../terraformingDigChannelEngine';
import { createLivingWaterFlowState, stepLivingWaterFlow } from '../livingWaterFlowEngine';
import {
  createLivingSpringPlacementState,
  plantLivingSpring,
} from '../livingSpringPlacementEngine';
import { gridToWorldCoords } from '../livingTerrainMeshEngine';
import {
  createLivingDayNightPaletteState,
  disposeLivingDayNightPaletteState,
  setDayNightStage,
} from '../livingDayNightPaletteEngine';
import {
  createLivingSoilMoistureState,
  disposeLivingSoilMoistureState,
  stepLivingSoilMoisture,
} from '../livingSoilMoistureEngine';
import {
  createLivingForestGroveState,
  disposeLivingForestGroveState,
} from '../livingForestGroveEngine';
import {
  createLivingBiomeFaunaState,
  disposeLivingBiomeFaunaState,
} from '../livingBiomeFaunaEngine';
import {
  createLivingAtmosphereState,
  disposeLivingAtmosphereState,
} from '../livingAtmosphereLightingEngine';
import {
  createLivingSnowAccumulationState,
  disposeLivingSnowAccumulationState,
} from '../livingSnowAccumulationEngine';
import {
  createTerraformingGpuBudgetState,
  disposeTerraformingGpuBudgetState,
} from '../terraformingGpuBudgetEngine';
import {
  createAdaptiveMobileQualityState,
  disposeAdaptiveMobileQualityState,
} from '../adaptiveMobileQualityEngine';
import { disposeTerraformingAmbientAudio } from '../terraformingAmbientAudioEngine';
import { disposeTerraformingTactileAudioEngine } from '../terraformingTactileAudioEngine';
import {
  buildGameReturnUrl,
  buildTerraformingPreviewUrl,
  isTerraformingPreviewSearch,
} from '../terraformingPreviewNavigation';
import type { GameSave } from '../../types/game';

function createLegacySchemaV2Save(overrides?: Partial<GameSave>): GameSave {
  return {
    id: 'save_takvin_phase50',
    ownerId: 'uid_architect_50',
    schemaVersion: 2,
    saveRevision: 12,
    activePlanetId: 'home_planet',
    playerLevel: 7,
    playerXp: 1400,
    gold: 850,
    diamonds: 45,
    villageSoldiers: 12,
    houseUpgradeLevel: 3,
    villagePlots: [],
    citiesStatus: {},
    comprehendedDaos: { dao_water: 2 },
    planet: {
      id: 'home_planet',
      name: 'سیاره ایران‌شهر',
      race: 'انسان',
      seedId: 'magic',
      selectedSeedId: 'magic',
      stage: 'living',
      level: 4,
      knowledgeLevel: 3,
      era: 2,
      year: 120,
      stability: 92,
      resources: { energy: 1200, population: 640, power: 480, wisdom: 350 },
      resourceCaps: { energy: 5000, population: 5000, power: 5000, wisdom: 25000 },
      generationRates: { energy: 25, population: 14, power: 10, wisdom: 12 },
    },
    heroes: [],
    colonies: [],
    history: [],
    totalActions: 42,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Phase 50 — Live Terraforming <-> Main Planet Integration Bridge', () => {
  it('enforces mutually exclusive WebGL ownership and restores exact viewport mode on exit', () => {
    let bridge = createTerraformingGameBridgeState('planet', 'home_planet', 'magic');
    expect(bridge.mode).toBe('game_world');
    expect(bridge.activeWebGlOwner).toBe('planet3d');

    bridge = enterLiveTerraformingMode(bridge, {
      planetId: 'home_planet',
      seedId: 'magic',
      returnViewportMode: 'planet',
    });
    expect(bridge.mode).toBe('live_terraforming');
    expect(bridge.activeWebGlOwner).toBe('terraforming');
    expect(bridge.returnViewportMode).toBe('planet');
    expect(bridge.enterCount).toBe(1);

    // Re-entering while already active does not double-increment enterCount
    bridge = enterLiveTerraformingMode(bridge, { planetId: 'home_planet' });
    expect(bridge.enterCount).toBe(1);

    bridge = exitLiveTerraformingMode(bridge, { disposedResources: true });
    expect(bridge.mode).toBe('game_world');
    expect(bridge.activeWebGlOwner).toBe('planet3d');
    expect(bridge.returnViewportMode).toBe('planet');
    expect(bridge.exitCount).toBe(1);
    expect(bridge.disposedCycles).toBe(1);

    // Exiting while already in game_world is idempotent
    const same = exitLiveTerraformingMode(bridge);
    expect(same).toBe(bridge);
  });

  it('preserves schemaVersion: 2 backward compatibility and merges terraforming non-destructively into GameSave', () => {
    const legacySave = createLegacySchemaV2Save();
    expect(legacySave.terraforming).toBeUndefined();

    // Legacy save with no terraforming yields null on reconciliation
    expect(reconcilePlanetTerraformingSave(legacySave.terraforming, null, 'home_planet')).toBeNull();

    const grid = createLivingTerrainGrid({ width: 16, height: 16, minHeight: 0, maxHeight: 12 });
    setTerrainHeight(grid, 8, 8, 7.5);
    const saved = serializeLivingTerraformingState({
      grid,
      planetId: 'home_planet',
      seedId: 'magic',
      revision: 1,
    });

    const merged = mergeTerraformingIntoGameSave(legacySave, saved);
    expect(merged.schemaVersion).toBe(2);
    expect(merged.saveRevision).toBe(13);
    expect(merged.terraforming?.schemaVersion).toBe(2);
    expect(merged.terraforming?.planetId).toBe('home_planet');
    expect(merged.terraforming?.heights[8 * 16 + 8]).toBeCloseTo(7.5, 2);

    // All pre-existing fields remain strictly intact
    expect(merged.planet.name).toBe('سیاره ایران‌شهر');
    expect(merged.gold).toBe(850);
    expect(merged.diamonds).toBe(45);
    expect(merged.comprehendedDaos).toEqual({ dao_water: 2 });
    expect(merged.villageSoldiers).toBe(12);
    expect(merged.totalActions).toBe(42);
    // Original object is not mutated
    expect(legacySave.terraforming).toBeUndefined();
  });

  it('reconciles GameSave and offline localStorage snapshots by highest revision & planet isolation', () => {
    const gridA = createLivingTerrainGrid({ width: 8, height: 8, minHeight: 0, maxHeight: 12 });
    setTerrainHeight(gridA, 3, 3, 4.0);
    const olderGameSave = serializeLivingTerraformingState({
      grid: gridA,
      planetId: 'home_planet',
      revision: 2,
    });

    const gridB = createLivingTerrainGrid({ width: 8, height: 8, minHeight: 0, maxHeight: 12 });
    setTerrainHeight(gridB, 3, 3, 9.2);
    const newerLocalSave = serializeLivingTerraformingState({
      grid: gridB,
      planetId: 'home_planet',
      revision: 5,
    });

    const resolved = reconcilePlanetTerraformingSave(olderGameSave, newerLocalSave, 'home_planet');
    expect(resolved).not.toBeNull();
    expect(resolved!.revision).toBe(5);
    expect(resolved!.heights[3 * 8 + 3]).toBeCloseTo(9.2, 2);

    // Planet isolation: querying another planet does not leak home_planet terrain
    expect(reconcilePlanetTerraformingSave(olderGameSave, newerLocalSave, 'colony_mars')).toBeNull();
  });

  it('runs repeated full enter -> sculpt -> save -> dispose -> re-enter -> restore cycles without leaks or NaN', () => {
    let bridge = createTerraformingGameBridgeState('city', 'home_planet', 'magic');
    let gameSave = createLegacySchemaV2Save();

    for (let cycle = 1; cycle <= 6; cycle += 1) {
      // 1. Enter Live Terraforming from main game
      bridge = enterLiveTerraformingMode(bridge, {
        planetId: 'home_planet',
        seedId: gameSave.planet.seedId,
        returnViewportMode: cycle % 2 === 0 ? 'planet' : 'city',
      });
      expect(bridge.activeWebGlOwner).toBe('terraforming');

      // 2. Restore prior saved terrain into fresh simulation world
      const grid = createLivingTerrainGrid({
        width: 16,
        height: 16,
        cellSize: 1.15,
        minHeight: 0,
        maxHeight: 12,
      });
      const flow = createLivingWaterFlowState(grid);
      const moisture = createLivingSoilMoistureState(grid);
      const forest = createLivingForestGroveState(grid);
      const fauna = createLivingBiomeFaunaState(grid);
      const atmosphere = createLivingAtmosphereState(grid, 'amber_sunset');
      const dayNight = createLivingDayNightPaletteState('pink_orange_sunset');
      const snow = createLivingSnowAccumulationState(grid, { seedAlpineCaps: true });
      const placementState = createLivingSpringPlacementState(grid);
      const gpuBudget = createTerraformingGpuBudgetState('balanced');
      const adaptiveQuality = createAdaptiveMobileQualityState({
        mode: 'auto',
        initialTier: 'balanced',
        prefersReducedMotion: cycle % 2 === 0,
      });

      if (gameSave.terraforming) {
        const restored = applyLivingTerraformingSaveToWorld({
          saveData: gameSave.terraforming,
          grid,
          flow,
          placementState,
          dayNight,
        });
        expect(restored).toBe(true);
      }

      // 3. Sculpt mountain, dig channel, plant spring, toggle night, step water
      applyRaiseMountainBrush({
        grid,
        worldX: 0,
        worldZ: 0,
        radiusWorld: 3.2,
        strength: 0.85,
        deltaSec: 0.12,
        enforceSafeRim: true,
      });
      applyDigChannelBrush({
        grid,
        worldX: 2.5,
        worldZ: 2.5,
        radiusWorld: 2.0,
        strength: 0.5,
        deltaSec: 0.08,
        enforceSafeRim: true,
      });

      if (placementState.springs.length === 0) {
        setTerrainHeight(grid, 8, 8, 6.0);
        setTerrainHeight(grid, 8, 9, 2.0);
        const coords = gridToWorldCoords(grid, 8, 8);
        plantLivingSpring(grid, flow, placementState, coords.worldX, coords.worldZ, {
          waterRate: 0.45,
          minimumElevation: 1,
          minimumRise: 0.1,
        });
      }

      if (cycle === 6) {
        setDayNightStage(dayNight, 'deep_night', { immediate: true, disableAutoCycle: true });
        dayNight.snowStormOverride01 = 1;
      }

      stepLivingWaterFlow(grid, flow, 0.08);
      stepLivingSoilMoisture(grid, flow, moisture, 0.15);

      // 4. Serialize BEFORE disposal and merge into GameSave (schemaVersion: 2)
      const snapshot = serializeLivingTerraformingState({
        grid,
        springs: placementState.springs,
        dayNight,
        systemToggles: { erosion: true, volcanism: cycle % 2 === 1 },
        planetId: 'home_planet',
        seedId: gameSave.planet.seedId,
        revision: cycle,
      });
      gameSave = mergeTerraformingIntoGameSave(gameSave, snapshot);

      // 5. Deterministically dispose all simulation & audio resources on exit
      disposeAdaptiveMobileQualityState(adaptiveQuality);
      disposeTerraformingGpuBudgetState(gpuBudget);
      disposeLivingSnowAccumulationState(snow);
      disposeLivingDayNightPaletteState(dayNight);
      disposeLivingAtmosphereState(atmosphere);
      disposeLivingBiomeFaunaState(fauna);
      disposeLivingForestGroveState(forest);
      disposeLivingSoilMoistureState(moisture);
      disposeTerraformingAmbientAudio();
      disposeTerraformingTactileAudioEngine();

      bridge = exitLiveTerraformingMode(bridge, {
        savedData: gameSave.terraforming,
        disposedResources: true,
      });
      expect(bridge.activeWebGlOwner).toBe('planet3d');
    }

    expect(bridge.enterCount).toBe(6);
    expect(bridge.exitCount).toBe(6);
    expect(bridge.disposedCycles).toBe(6);
    expect(gameSave.schemaVersion).toBe(2);
    expect(gameSave.terraforming?.revision).toBe(6);
    expect(gameSave.terraforming?.springs.length).toBeGreaterThanOrEqual(1);
    expect(gameSave.terraforming?.dayNight?.stageId).toBe('deep_night');
    expect(gameSave.terraforming?.dayNight?.isSnowyNight).toBe(true);
    expect(gameSave.terraforming?.heights.every((h) => Number.isFinite(h))).toBe(true);

    const hudSummary = summarizeTerraformingSaveForHud(gameSave.terraforming);
    expect(hudSummary.hasSavedTerrain).toBe(true);
    expect(hudSummary.springCount).toBeGreaterThanOrEqual(1);
    expect(hudSummary.peakHeight).toBeGreaterThan(0);
    expect(hudSummary.badgeLabelFa).toBe('اقلیم ذخیره‌شده');
  });

  it('preserves ?preview=terraforming fast-test route alongside embedded in-game entry', () => {
    expect(isTerraformingPreviewSearch('?preview=terraforming')).toBe(true);
    expect(isTerraformingPreviewSearch('?foo=1&preview=terraforming')).toBe(true);
    expect(isTerraformingPreviewSearch('')).toBe(false);

    const previewUrl = buildTerraformingPreviewUrl('https://takvin.app/play?lang=fa#top');
    expect(previewUrl).toBe('/play?lang=fa&preview=terraforming#top');

    const backUrl = buildGameReturnUrl(`https://takvin.app${previewUrl}`);
    expect(backUrl).toBe('/play?lang=fa#top');
  });

  it('produces safe finite HUD summary defaults when no terraforming save exists', () => {
    const summary = summarizeTerraformingSaveForHud(null);
    expect(summary).toEqual({
      hasSavedTerrain: false,
      springCount: 0,
      peakHeight: 0,
      avgHeight: 0,
      revision: 0,
      badgeLabelFa: 'شکل‌دهی زنده',
    });
  });
});
