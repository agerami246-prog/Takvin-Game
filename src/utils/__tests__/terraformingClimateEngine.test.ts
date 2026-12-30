import { describe, expect, it } from 'vitest';
import {
  TerraformingClimateState,
  advanceClimateTick,
  createInitialTerraformingState,
  evaluateClimateHabitability,
  executeTerraformingProject,
  getClimateEngineUpgradeCost,
  getTerraformingProjectCost,
  setWeatherControlMode,
  upgradeClimateEngine,
} from '../terraformingClimateEngine';

describe('terraformingClimateEngine', () => {
  it('creates initial 4-zone terraforming state with expected defaults', () => {
    const state = createInitialTerraformingState();

    expect(state.climateEngineLevel).toBe(1);
    expect(state.globalTemperatureC).toBe(28);
    expect(state.atmosphereOxygenPercent).toBe(19);
    expect(state.waterCoveragePercent).toBe(28);
    expect(state.activeWeatherMode).toBe('natural');
    expect(state.completedProjectsCount).toBe(0);
    expect(state.zones).toHaveLength(4);

    expect(state.zones.map((z) => ({ id: z.id, nameFa: z.nameFa, biome: z.currentBiome, terraformed: z.terraformed }))).toEqual([
      { id: 'arid_desert', nameFa: 'بیابان سوزان شرق', biome: 'desert', terraformed: false },
      { id: 'coastal_basin', nameFa: 'حوضه خشک ساحلی', biome: 'desert', terraformed: false },
      { id: 'frozen_tundra', nameFa: 'توندرای یخزده شمال', biome: 'tundra', terraformed: false },
      { id: 'barren_crater', nameFa: 'دهانه بایر مرکزی', biome: 'desert', terraformed: false },
    ]);
  });

  it('upgrades climate engine on sufficient resources, nudging temperature toward 22°C and boosting oxygen', () => {
    const initial = createInitialTerraformingState();
    const cost = getClimateEngineUpgradeCost(initial.climateEngineLevel);
    const resources = { energy: cost.energy + 50, materials: cost.materials + 30 };

    const result = upgradeClimateEngine(initial, resources);

    expect(result.success).toBe(true);
    expect(result.updatedState.climateEngineLevel).toBe(2);
    expect(result.updatedState.globalTemperatureC).toBeLessThan(initial.globalTemperatureC);
    expect(result.updatedState.globalTemperatureC).toBeGreaterThanOrEqual(22);
    expect(result.updatedState.atmosphereOxygenPercent).toBe(initial.atmosphereOxygenPercent + 1);
    expect(result.updatedResources).toEqual({ energy: 50, materials: 30 });
    expect(initial.climateEngineLevel).toBe(1);
  });

  it('rejects climate engine upgrade on insufficient resources and at max level 10 cap', () => {
    const initial = createInitialTerraformingState();
    const lowResources = { energy: 10, materials: 10 };

    const poorResult = upgradeClimateEngine(initial, lowResources);
    expect(poorResult.success).toBe(false);
    expect(poorResult.updatedState.climateEngineLevel).toBe(1);
    expect(poorResult.updatedResources).toEqual(lowResources);

    const maxState: TerraformingClimateState = {
      ...initial,
      climateEngineLevel: 10,
    };
    const richResources = { energy: 9999, materials: 9999 };
    const maxResult = upgradeClimateEngine(maxState, richResources);
    expect(maxResult.success).toBe(false);
    expect(maxResult.updatedState.climateEngineLevel).toBe(10);
    expect(maxResult.updatedResources).toEqual(richResources);
  });

  it('executes desert_to_forest project, transforming biome and raising oxygen and water', () => {
    const initial = createInitialTerraformingState();
    const cost = getTerraformingProjectCost('desert_to_forest');
    expect(cost).toEqual({ energy: 70, materials: 60 });

    const result = executeTerraformingProject(
      initial,
      'arid_desert',
      'desert_to_forest',
      { energy: 200, materials: 150 }
    );

    expect(result.success).toBe(true);
    expect(result.updatedState.completedProjectsCount).toBe(1);
    expect(result.updatedState.atmosphereOxygenPercent).toBeGreaterThan(initial.atmosphereOxygenPercent);
    expect(result.updatedState.waterCoveragePercent).toBeGreaterThan(initial.waterCoveragePercent);
    expect(result.updatedResources).toEqual({ energy: 130, materials: 90 });

    const desertZone = result.updatedState.zones.find((z) => z.id === 'arid_desert');
    expect(desertZone?.currentBiome).toBe('forest');
    expect(desertZone?.terraformed).toBe(true);
    expect(desertZone?.fertilityPercent).toBeGreaterThan(initial.zones[0].fertilityPercent);
    expect(desertZone?.waterCoveragePercent).toBeGreaterThan(initial.zones[0].waterCoveragePercent);
  });

  it('executes create_artificial_ocean project, turning basin into ocean with major water rise', () => {
    const initial = createInitialTerraformingState();
    const cost = getTerraformingProjectCost('create_artificial_ocean');
    expect(cost).toEqual({ energy: 90, materials: 80 });

    const result = executeTerraformingProject(
      initial,
      'coastal_basin',
      'create_artificial_ocean',
      { energy: 150, materials: 120 }
    );

    expect(result.success).toBe(true);
    expect(result.updatedState.waterCoveragePercent).toBeGreaterThanOrEqual(
      initial.waterCoveragePercent + 15
    );
    expect(result.updatedState.atmosphereOxygenPercent).toBeGreaterThan(
      initial.atmosphereOxygenPercent
    );
    expect(result.updatedResources).toEqual({ energy: 60, materials: 40 });

    const basin = result.updatedState.zones.find((z) => z.id === 'coastal_basin');
    expect(basin?.currentBiome).toBe('ocean');
    expect(basin?.terraformed).toBe(true);
    expect(basin?.waterCoveragePercent).toBeGreaterThanOrEqual(80);
  });

  it('rejects re-terraforming an already terraformed zone and insufficient resources', () => {
    const initial = createInitialTerraformingState();

    const poorResult = executeTerraformingProject(
      initial,
      'frozen_tundra',
      'thaw_tundra',
      { energy: 20, materials: 20 }
    );
    expect(poorResult.success).toBe(false);
    expect(poorResult.updatedState.completedProjectsCount).toBe(0);

    const firstPass = executeTerraformingProject(
      initial,
      'frozen_tundra',
      'thaw_tundra',
      { energy: 300, materials: 300 }
    );
    expect(firstPass.success).toBe(true);
    expect(firstPass.updatedState.zones.find((z) => z.id === 'frozen_tundra')?.currentBiome).toBe('lush_plains');

    const secondPass = executeTerraformingProject(
      firstPass.updatedState,
      'frozen_tundra',
      'green_crater',
      firstPass.updatedResources
    );
    expect(secondPass.success).toBe(false);
    expect(secondPass.updatedState.completedProjectsCount).toBe(1);
    expect(secondPass.updatedResources).toEqual(firstPass.updatedResources);
  });

  it('switches weather control modes immutably', () => {
    const initial = createInitialTerraformingState();

    const rainRes = setWeatherControlMode(initial, 'gentle_rain');
    expect(rainRes.updatedState.activeWeatherMode).toBe('gentle_rain');
    expect(rainRes.reasonFa.length).toBeGreaterThan(0);
    expect(initial.activeWeatherMode).toBe('natural');

    const cryoRes = setWeatherControlMode(rainRes.updatedState, 'cryo_stabilize');
    expect(cryoRes.updatedState.activeWeatherMode).toBe('cryo_stabilize');
  });

  it('advances climate tick deterministically with mode-specific effects and level-scaled energy upkeep', () => {
    const base = createInitialTerraformingState();

    const naturalA = advanceClimateTick(base, 4242);
    const naturalB = advanceClimateTick(base, 4242);
    expect(naturalA).toEqual(naturalB);
    expect(naturalA.energyUpkeep).toBe(0);

    const rainState = setWeatherControlMode(base, 'gentle_rain').updatedState;
    const rainTick = advanceClimateTick(rainState, 1337);
    expect(rainTick.updatedState.waterCoveragePercent).toBeGreaterThan(rainState.waterCoveragePercent);
    expect(rainTick.updatedState.globalTemperatureC).toBeLessThan(rainState.globalTemperatureC);
    expect(rainTick.energyUpkeep).toBeGreaterThan(0);

    const bloomState = setWeatherControlMode(base, 'solar_bloom').updatedState;
    const bloomTick = advanceClimateTick(bloomState, 1337);
    expect(bloomTick.updatedState.globalTemperatureC).toBeGreaterThan(bloomState.globalTemperatureC);
    expect(bloomTick.updatedState.atmosphereOxygenPercent).toBeGreaterThan(bloomState.atmosphereOxygenPercent);
    expect(bloomTick.energyUpkeep).toBeGreaterThan(0);

    const hotCryoState: TerraformingClimateState = {
      ...setWeatherControlMode(base, 'cryo_stabilize').updatedState,
      globalTemperatureC: 44,
    };
    const cryoTick = advanceClimateTick(hotCryoState, 999);
    expect(Math.abs(cryoTick.updatedState.globalTemperatureC - 22)).toBeLessThan(
      Math.abs(hotCryoState.globalTemperatureC - 22)
    );

    const upgradedRainState: TerraformingClimateState = {
      ...rainState,
      climateEngineLevel: 8,
    };
    const upgradedTick = advanceClimateTick(upgradedRainState, 1337);
    expect(upgradedTick.energyUpkeep).toBeLessThan(rainTick.energyUpkeep);
    expect(upgradedTick.energyUpkeep).toBeGreaterThan(0);
  });

  it('classifies habitability accurately across unstable, habitable, and paradise states', () => {
    const initial = createInitialTerraformingState();
    const initialReport = evaluateClimateHabitability(initial);
    expect(initialReport.habitabilityScore).toBeGreaterThanOrEqual(50);
    expect(initialReport.habitabilityScore).toBeLessThan(80);
    expect(initialReport.statusFa).toBe('زیستپذیر و پایدار');

    const harshState: TerraformingClimateState = {
      ...initial,
      globalTemperatureC: 72,
      atmosphereOxygenPercent: 4,
      waterCoveragePercent: 5,
    };
    const harshReport = evaluateClimateHabitability(harshState);
    expect(harshReport.habitabilityScore).toBeLessThan(50);
    expect(harshReport.statusFa).toBe('اقلیم ناپایدار');

    const paradiseState: TerraformingClimateState = {
      ...initial,
      climateEngineLevel: 7,
      globalTemperatureC: 22,
      atmosphereOxygenPercent: 32,
      waterCoveragePercent: 68,
      completedProjectsCount: 4,
      zones: initial.zones.map((z) => ({
        ...z,
        currentBiome: 'forest',
        fertilityPercent: 85,
        waterCoveragePercent: 65,
        terraformed: true,
      })),
    };
    const paradiseReport = evaluateClimateHabitability(paradiseState);
    expect(paradiseReport.habitabilityScore).toBeGreaterThanOrEqual(80);
    expect(paradiseReport.habitabilityScore).toBeLessThanOrEqual(100);
    expect(paradiseReport.statusFa).toBe('بهشت اقلیمی');
    expect(paradiseReport.foodOutputBonusPercent).toBeGreaterThan(initialReport.foodOutputBonusPercent);
  });

  it('guards against NaN, Infinity, and negative values without corrupting outputs', () => {
    const badCost = getClimateEngineUpgradeCost(Number.NaN);
    expect(Number.isFinite(badCost.energy)).toBe(true);
    expect(Number.isFinite(badCost.materials)).toBe(true);
    expect(badCost.energy).toBeGreaterThan(0);

    const corruptedState: TerraformingClimateState = {
      climateEngineLevel: -5,
      globalTemperatureC: Number.POSITIVE_INFINITY,
      atmosphereOxygenPercent: Number.NaN,
      waterCoveragePercent: -120,
      activeWeatherMode: 'gentle_rain',
      completedProjectsCount: Number.NEGATIVE_INFINITY,
      zones: createInitialTerraformingState().zones.map((z) => ({
        ...z,
        fertilityPercent: Number.NaN,
        waterCoveragePercent: 999,
      })),
    };

    const report = evaluateClimateHabitability(corruptedState);
    expect(Number.isFinite(report.habitabilityScore)).toBe(true);
    expect(report.habitabilityScore).toBeGreaterThanOrEqual(0);
    expect(report.habitabilityScore).toBeLessThanOrEqual(100);
    expect(Number.isFinite(report.foodOutputBonusPercent)).toBe(true);
    expect(report.energyUpkeepPerYear).toBeGreaterThan(0);

    const tick = advanceClimateTick(corruptedState, Number.NaN);
    expect(Number.isFinite(tick.updatedState.globalTemperatureC)).toBe(true);
    expect(tick.updatedState.globalTemperatureC).toBeGreaterThanOrEqual(-60);
    expect(tick.updatedState.globalTemperatureC).toBeLessThanOrEqual(80);
    expect(tick.updatedState.atmosphereOxygenPercent).toBeGreaterThanOrEqual(0);
    expect(tick.updatedState.atmosphereOxygenPercent).toBeLessThanOrEqual(100);
    expect(tick.updatedState.waterCoveragePercent).toBeGreaterThanOrEqual(0);
    expect(tick.updatedState.waterCoveragePercent).toBeLessThanOrEqual(100);

    const badUpgrade = upgradeClimateEngine(corruptedState, {
      energy: Number.NaN,
      materials: -50,
    });
    expect(badUpgrade.success).toBe(false);
    expect(badUpgrade.updatedResources).toEqual({ energy: 0, materials: 0 });
  });
});
