import { describe, expect, it } from 'vitest';
import {
  ANIMAL_BIOME_AFFINITIES,
  filterAnimalsByBiome,
  resolveAnimalVisualProfile,
} from '../animalVisualRegistryEngine';
import {
  MAX_MYTHICAL_ROAMERS_PER_PLANET,
  classifyActivePlanetBiomes,
  generatePlanetWildlifePlan,
  resolveWildlifeThermalBudget,
  stepWildlifeWanderInPlace,
  type PlanetEnvironmentSnapshot,
} from '../planetWildlifeEcosystemEngine';
import type { ThermalPresetId } from '../thermalPerformanceEngine';

describe('planetWildlifeEcosystemEngine (Phase 23 — Biome & Temperature-Aware Wildlife Distribution)', () => {
  describe('resolveWildlifeThermalBudget', () => {
    it('enforces strictly ascending budgets across ultra_cool < balanced < high_quality', () => {
      const ultraCool = resolveWildlifeThermalBudget('ultra_cool');
      const balanced = resolveWildlifeThermalBudget('balanced');
      const highQuality = resolveWildlifeThermalBudget('high_quality');

      expect(ultraCool).toEqual({
        maxActiveWildlife: 14,
        maxHerds: 4,
        wanderTickIntervalMs: 120,
        allowMythicalRoamers: true,
      });
      expect(balanced).toEqual({
        maxActiveWildlife: 28,
        maxHerds: 7,
        wanderTickIntervalMs: 66,
        allowMythicalRoamers: true,
      });
      expect(highQuality).toEqual({
        maxActiveWildlife: 48,
        maxHerds: 12,
        wanderTickIntervalMs: 33,
        allowMythicalRoamers: true,
      });

      expect(ultraCool.maxActiveWildlife).toBeLessThan(balanced.maxActiveWildlife);
      expect(balanced.maxActiveWildlife).toBeLessThan(highQuality.maxActiveWildlife);
      expect(ultraCool.maxHerds).toBeLessThan(balanced.maxHerds);
      expect(balanced.maxHerds).toBeLessThan(highQuality.maxHerds);
      expect(ultraCool.wanderTickIntervalMs).toBeGreaterThan(balanced.wanderTickIntervalMs);
      expect(balanced.wanderTickIntervalMs).toBeGreaterThan(highQuality.wanderTickIntervalMs);
    });

    it('falls back safely to balanced when presetId is omitted or invalid', () => {
      expect(resolveWildlifeThermalBudget()).toEqual(resolveWildlifeThermalBudget('balanced'));
      expect(resolveWildlifeThermalBudget('unknown_preset' as ThermalPresetId)).toEqual(
        resolveWildlifeThermalBudget('balanced'),
      );
    });
  });

  describe('classifyActivePlanetBiomes', () => {
    it('maps cold, hot, volcanic, oceanic, mystic, and temperate environments accurately', () => {
      const coldWorld = classifyActivePlanetBiomes({
        temperatureCelsius: -18,
        oceanCoveragePercent: 10,
        volcanicActivityPercent: 0,
        forestCoveragePercent: 0,
      });
      expect(coldWorld).toContain('tundra');
      expect(coldWorld).not.toContain('desert');
      expect(coldWorld).not.toContain('plains');

      const hotDesert = classifyActivePlanetBiomes({
        temperatureCelsius: 44,
        oceanCoveragePercent: 5,
        volcanicActivityPercent: 0,
        forestCoveragePercent: 0,
      });
      expect(hotDesert).toContain('desert');
      expect(hotDesert).not.toContain('tundra');
      expect(hotDesert).not.toContain('plains');

      const volcanicWorld = classifyActivePlanetBiomes({
        temperatureCelsius: 62,
        oceanCoveragePercent: 0,
        volcanicActivityPercent: 85,
        forestCoveragePercent: 0,
      });
      expect(volcanicWorld).toContain('volcanic');
      expect(volcanicWorld).not.toContain('ocean');
      expect(volcanicWorld).not.toContain('tundra');

      const oceanicWorld = classifyActivePlanetBiomes({
        temperatureCelsius: 17,
        oceanCoveragePercent: 72,
        volcanicActivityPercent: 0,
        forestCoveragePercent: 10,
      });
      expect(oceanicWorld[0]).toBe('ocean');
      expect(oceanicWorld).toContain('ocean');

      const temperateLush = classifyActivePlanetBiomes({
        temperatureCelsius: 20,
        oceanCoveragePercent: 25,
        volcanicActivityPercent: 5,
        forestCoveragePercent: 48,
        mysticEnergyLevel: 55,
      });
      expect(temperateLush).toContain('forest');
      expect(temperateLush).toContain('plains');
      expect(temperateLush).toContain('sky');
      expect(temperateLush).toContain('mystic');
    });

    it('degrades safely on NaN, Infinity, and extreme out-of-range climate inputs', () => {
      const corruptedEnv = {
        temperatureCelsius: Number.NaN,
        oceanCoveragePercent: Number.POSITIVE_INFINITY,
        volcanicActivityPercent: Number.NEGATIVE_INFINITY,
        forestCoveragePercent: Number.NaN,
        mysticEnergyLevel: Number.NaN,
      } as PlanetEnvironmentSnapshot;

      const biomes = classifyActivePlanetBiomes(corruptedEnv);
      expect(biomes.length).toBeGreaterThan(0);
      for (const b of biomes) {
        expect(ANIMAL_BIOME_AFFINITIES).toContain(b);
      }

      const extremeFreeze = classifyActivePlanetBiomes({
        temperatureCelsius: -99999,
        oceanCoveragePercent: -50,
        volcanicActivityPercent: -10,
      });
      expect(extremeFreeze).toContain('tundra');

      const extremeInferno = classifyActivePlanetBiomes({
        temperatureCelsius: 99999,
        oceanCoveragePercent: 0,
        volcanicActivityPercent: 999,
      });
      expect(extremeInferno).toContain('volcanic');
      expect(extremeInferno).toContain('desert');
    });
  });

  describe('generatePlanetWildlifePlan', () => {
    const temperateEnv: PlanetEnvironmentSnapshot = {
      temperatureCelsius: 21,
      oceanCoveragePercent: 42,
      volcanicActivityPercent: 10,
      forestCoveragePercent: 45,
      mysticEnergyLevel: 60,
      planetRadius: 160,
    };

    it('is deterministic for a given seed and environment', () => {
      const planA = generatePlanetWildlifePlan(temperateEnv, {
        seed: 2025,
        presetId: 'balanced',
        excludedCenterRadius: 24,
      });
      const planB = generatePlanetWildlifePlan(temperateEnv, {
        seed: 2025,
        presetId: 'balanced',
        excludedCenterRadius: 24,
      });

      expect(planA).toEqual(planB);
      expect(planA.summaryFa).toContain('اکوسیستم فعال');
    });

    it('strictly enforces thermal budgets, herd limits, excludedCenterRadius, and mythical roamer cap', () => {
      const presets: ThermalPresetId[] = ['ultra_cool', 'balanced', 'high_quality'];
      const excludedRadius = 26;

      for (const presetId of presets) {
        const plan = generatePlanetWildlifePlan(temperateEnv, {
          seed: 77,
          presetId,
          excludedCenterRadius: excludedRadius,
        });
        const expectedBudget = resolveWildlifeThermalBudget(presetId);

        expect(plan.budget).toEqual(expectedBudget);
        expect(plan.instances.length).toBeGreaterThan(0);
        expect(plan.instances.length).toBeLessThanOrEqual(expectedBudget.maxActiveWildlife);

        const uniqueHerds = new Set(plan.instances.map((inst) => inst.herdId));
        expect(uniqueHerds.size).toBeLessThanOrEqual(expectedBudget.maxHerds);

        let mythicalCount = 0;
        const activeBiomeSet = new Set(plan.dominantBiomes);

        for (const inst of plan.instances) {
          expect(Number.isFinite(inst.x)).toBe(true);
          expect(Number.isFinite(inst.y)).toBe(true);
          expect(Number.isFinite(inst.z)).toBe(true);
          expect(Number.isFinite(inst.headingRad)).toBe(true);
          expect(Number.isFinite(inst.wanderRadius)).toBe(true);
          expect(Number.isFinite(inst.speed)).toBe(true);
          expect(inst.wanderRadius).toBeGreaterThan(0);
          expect(inst.speed).toBeGreaterThan(0);

          // Must stay strictly outside excludedCenterRadius
          expect(Math.hypot(inst.x, inst.z)).toBeGreaterThan(excludedRadius);

          // Must match an active biome and animal registry biome
          expect(activeBiomeSet.has(inst.biome)).toBe(true);
          const profile = resolveAnimalVisualProfile(inst.animalId);
          expect(profile.biome).toBe(inst.biome);
          expect(filterAnimalsByBiome(inst.biome).some((a) => a.animalId === inst.animalId)).toBe(
            true,
          );

          if (profile.locomotion === 'avian' || profile.biome === 'sky' || inst.biome === 'sky') {
            expect(inst.y).toBeGreaterThan(0);
          }

          if (inst.isMythical) {
            mythicalCount += 1;
          }
        }

        expect(mythicalCount).toBeLessThanOrEqual(MAX_MYTHICAL_ROAMERS_PER_PLANET);
        expect(mythicalCount).toBeLessThanOrEqual(2);
      }
    });

    it('never places ocean fauna on volcanic worlds or tundra fauna on hot deserts', () => {
      const volcanicPlan = generatePlanetWildlifePlan(
        {
          temperatureCelsius: 68,
          oceanCoveragePercent: 0,
          volcanicActivityPercent: 90,
          forestCoveragePercent: 0,
          planetRadius: 120,
        },
        { seed: 99, presetId: 'high_quality' },
      );

      for (const inst of volcanicPlan.instances) {
        expect(['volcanic', 'desert']).toContain(inst.biome);
        expect(inst.biome).not.toBe('ocean');
        expect(inst.biome).not.toBe('tundra');
      }

      const desertPlan = generatePlanetWildlifePlan(
        {
          temperatureCelsius: 45,
          oceanCoveragePercent: 0,
          volcanicActivityPercent: 0,
          forestCoveragePercent: 0,
          planetRadius: 120,
        },
        { seed: 55, presetId: 'high_quality' },
      );

      for (const inst of desertPlan.instances) {
        expect(inst.biome).toBe('desert');
        expect(resolveAnimalVisualProfile(inst.animalId).biome).toBe('desert');
      }
    });

    it('handles non-finite seed, excludedCenterRadius, and planetRadius safely', () => {
      const plan = generatePlanetWildlifePlan(
        {
          temperatureCelsius: Number.NaN,
          oceanCoveragePercent: Number.NaN,
          volcanicActivityPercent: Number.NaN,
          planetRadius: Number.NaN,
        },
        {
          seed: Number.NaN,
          excludedCenterRadius: Number.POSITIVE_INFINITY,
        },
      );

      expect(plan.instances.length).toBeGreaterThan(0);
      for (const inst of plan.instances) {
        expect(Number.isFinite(inst.x)).toBe(true);
        expect(Number.isFinite(inst.y)).toBe(true);
        expect(Number.isFinite(inst.z)).toBe(true);
        expect(Number.isFinite(inst.headingRad)).toBe(true);
      }
    });
  });

  describe('stepWildlifeWanderInPlace', () => {
    it('moves coordinates smoothly within wanderRadius without NaN or new object allocation', () => {
      const anchorX = 45;
      const anchorZ = -30;
      const wanderRadius = 15;
      const speed = 3.5;

      const instance = {
        x: anchorX + 3,
        y: 0,
        z: anchorZ - 2,
        headingRad: 0.4,
      };
      const initialRef = instance;
      const startX = instance.x;
      const startZ = instance.z;

      for (let i = 0; i < 120; i += 1) {
        stepWildlifeWanderInPlace(instance, anchorX, anchorZ, wanderRadius, speed, 0.05, 1.25);

        expect(instance).toBe(initialRef);
        expect(Number.isFinite(instance.x)).toBe(true);
        expect(Number.isFinite(instance.y)).toBe(true);
        expect(Number.isFinite(instance.z)).toBe(true);
        expect(Number.isFinite(instance.headingRad)).toBe(true);

        const distFromAnchor = Math.hypot(instance.x - anchorX, instance.z - anchorZ);
        expect(distFromAnchor).toBeLessThanOrEqual(wanderRadius + 1e-6);
      }

      const movedDist = Math.hypot(instance.x - startX, instance.z - startZ);
      expect(movedDist).toBeGreaterThan(0.5);
    });

    it('guards against NaN, Infinity, negative deltaSec, and out-of-bounds initial positions', () => {
      const instance = {
        x: Number.NaN,
        y: Number.POSITIVE_INFINITY,
        z: Number.NEGATIVE_INFINITY,
        headingRad: Number.NaN,
      };

      stepWildlifeWanderInPlace(
        instance,
        10,
        -20,
        12,
        4,
        Number.NaN,
        Number.POSITIVE_INFINITY,
      );

      expect(Number.isFinite(instance.x)).toBe(true);
      expect(Number.isFinite(instance.y)).toBe(true);
      expect(Number.isFinite(instance.z)).toBe(true);
      expect(Number.isFinite(instance.headingRad)).toBe(true);
      expect(Math.hypot(instance.x - 10, instance.z - -20)).toBeLessThanOrEqual(12 + 1e-6);

      // Push well outside wanderRadius and ensure it clamps back cleanly
      instance.x = 500;
      instance.z = 500;
      stepWildlifeWanderInPlace(instance, 10, -20, 12, 4, -1, 0);
      expect(Math.hypot(instance.x - 10, instance.z - -20)).toBeLessThanOrEqual(12 + 1e-6);
    });
  });
});
