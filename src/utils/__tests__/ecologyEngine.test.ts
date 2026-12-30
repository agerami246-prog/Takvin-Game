import { describe, expect, it } from 'vitest';
import { LEGACY_SEED_IDS } from '../../config/seedSkins';
import { ALL_SEEDS } from '../../data/seedData';
import { WILDLIFE_SPECIES } from '../../data/wildlifeSpecies';
import {
  BIOME_ALLOWED_WEATHER,
  buildFullEcologicalSpeciesCatalog,
  calculateEcologyEconomyModifiers,
  CORE_BIOME_IDS,
  derivePlanetEnvironmentProfile,
  ECOLOGICAL_SPECIES_PROFILES,
  ECOLOGY_ENGINE_CONFIG,
  evaluateHydrologyState,
  evaluatePlanetEcologySnapshot,
  filterCompatibleSpecies,
  isSpeciesCompatibleWithBiome,
  NEUTRAL_ECOLOGY_ECONOMY_MODIFIERS,
  resolveBiomeWeather,
  type EcologicalSpeciesProfile,
} from '../ecologyEngine';
import { calculateProductionChains } from '../economyEngine';

describe('ecologyEngine - derivePlanetEnvironmentProfile', () => {
  it('deterministically maps all 14 legacy seeds, 100 concrete seeds, and standalone worlds into valid 8-biome profiles', () => {
    const sampleIds = [
      ...LEGACY_SEED_IDS,
      ...ALL_SEEDS.map((s) => s.id),
      'home',
      'moon',
      'mars',
      'venus',
      'alpha_centauri',
      'kepler_unknown',
      'galactic_core',
      ...CORE_BIOME_IDS,
    ];

    for (const id of sampleIds) {
      const first = derivePlanetEnvironmentProfile(id);
      const second = derivePlanetEnvironmentProfile(id);
      expect(first).toEqual(second);

      expect(CORE_BIOME_IDS).toContain(first.dominantBiome);
      expect(Number.isFinite(first.baseTemperatureC)).toBe(true);
      expect(['water', 'lava', 'ice', 'acid', 'none']).toContain(first.surfaceLiquid);

      let mixSum = 0;
      for (const biome of CORE_BIOME_IDS) {
        const weight = first.biomeMix[biome];
        expect(Number.isFinite(weight)).toBe(true);
        expect(weight).toBeGreaterThanOrEqual(0);
        expect(weight).toBeLessThanOrEqual(1);
        mixSum += weight;
      }
      expect(mixSum).toBeCloseTo(1, 2);

      // Every weatherWeight must be strictly valid for the dominant biome
      const allowedWeather = BIOME_ALLOWED_WEATHER[first.dominantBiome];
      for (const [weatherId, w] of Object.entries(first.weatherWeights)) {
        expect(allowedWeather).toContain(weatherId);
        expect(typeof w).toBe('number');
        expect(w as number).toBeGreaterThan(0);
      }
    }

    // Spot-check iconic worlds
    expect(derivePlanetEnvironmentProfile('seed_31').dominantBiome).toBe('volcanic');
    expect(derivePlanetEnvironmentProfile('seed_31').surfaceLiquid).toBe('lava');
    expect(derivePlanetEnvironmentProfile('norse').dominantBiome).toBe('polar');
    expect(derivePlanetEnvironmentProfile('norse').surfaceLiquid).toBe('ice');
    expect(derivePlanetEnvironmentProfile('atlantis').dominantBiome).toBe('ocean');
    expect(derivePlanetEnvironmentProfile('egyptian').dominantBiome).toBe('desert');
    expect(derivePlanetEnvironmentProfile('venus').surfaceLiquid).toBe('acid');
  });

  it('safely falls back for null, empty, or unknown planet inputs without throwing', () => {
    for (const bad of [null, undefined, '', '   ', 'unknown_alien_xyz', {}]) {
      const profile = derivePlanetEnvironmentProfile(bad);
      expect(CORE_BIOME_IDS).toContain(profile.dominantBiome);
      expect(Number.isFinite(profile.baseTemperatureC)).toBe(true);
    }
  });
});

describe('ecologyEngine - strict ecological coupling & wildlife traits (TK-30, TK-31, TK-33)', () => {
  it('strictly rejects temperate livestock (sheep/cow) on volcanic biomes while accepting lava_resistant volcanic fauna', () => {
    const sheep = ECOLOGICAL_SPECIES_PROFILES.find((s) => s.id === 'wool_sheep');
    const cow = ECOLOGICAL_SPECIES_PROFILES.find((s) => s.id === 'dairy_cow');
    const magmaSalamander = ECOLOGICAL_SPECIES_PROFILES.find((s) => s.id === 'magma_salamander');
    const lavaHound = ECOLOGICAL_SPECIES_PROFILES.find((s) => s.id === 'lava_hound');
    const phoenix = ECOLOGICAL_SPECIES_PROFILES.find((s) => s.id === 'phoenix');

    expect(sheep).toBeDefined();
    expect(cow).toBeDefined();
    expect(magmaSalamander).toBeDefined();
    expect(lavaHound).toBeDefined();
    expect(phoenix).toBeDefined();

    // Temperate livestock MUST be rejected on volcanic biome and lava liquid
    expect(isSpeciesCompatibleWithBiome(sheep!, 'volcanic')).toBe(false);
    expect(isSpeciesCompatibleWithBiome(cow!, 'volcanic')).toBe(false);
    expect(isSpeciesCompatibleWithBiome(sheep!, 'temperate', 'lava')).toBe(false);

    // Even a tampered non-lava-resistant sheep claiming volcanic allowedBiomes MUST be rejected
    const tamperedSheep: EcologicalSpeciesProfile = {
      ...sheep!,
      allowedBiomes: ['temperate', 'volcanic'],
      locomotion: 'water_averse',
    };
    expect(isSpeciesCompatibleWithBiome(tamperedSheep, 'volcanic')).toBe(false);

    // Volcanic lava_resistant fauna MUST be accepted on volcanic biome
    expect(isSpeciesCompatibleWithBiome(magmaSalamander!, 'volcanic')).toBe(true);
    expect(isSpeciesCompatibleWithBiome(lavaHound!, 'volcanic')).toBe(true);
    expect(isSpeciesCompatibleWithBiome(phoenix!, 'volcanic')).toBe(true);

    const volcanicPool = filterCompatibleSpecies('volcanic', ECOLOGICAL_SPECIES_PROFILES, 'lava');
    expect(volcanicPool.length).toBeGreaterThan(0);
    expect(volcanicPool.some((s) => s.id === 'wool_sheep')).toBe(false);
    expect(volcanicPool.some((s) => s.id === 'dairy_cow')).toBe(false);
    expect(volcanicPool.every((s) => s.locomotion === 'lava_resistant')).toBe(true);
    expect(volcanicPool.some((s) => s.id === 'magma_salamander')).toBe(true);
  });

  it('enforces biome and locomotion constraints across all 8 biomes and preserves 100% of WILDLIFE_SPECIES IDs', () => {
    for (const biome of CORE_BIOME_IDS) {
      const compatible = filterCompatibleSpecies(biome);
      expect(compatible.length).toBeGreaterThan(0);
      for (const species of compatible) {
        expect(species.allowedBiomes).toContain(biome);
        expect(species.awakeningChance).toBeGreaterThanOrEqual(0);
        expect(species.awakeningChance).toBeLessThanOrEqual(1);
      }
    }

    // Ocean rejects water_averse land mammals; desert rejects aquatic fish
    const oceanPool = filterCompatibleSpecies('ocean', ECOLOGICAL_SPECIES_PROFILES, 'water');
    expect(oceanPool.every((s) => s.locomotion !== 'water_averse')).toBe(true);
    expect(oceanPool.some((s) => s.id === 'blue_whale')).toBe(true);
    expect(oceanPool.some((s) => s.id === 'wool_sheep')).toBe(false);

    const desertPool = filterCompatibleSpecies('desert', ECOLOGICAL_SPECIES_PROFILES, 'none');
    expect(desertPool.every((s) => s.locomotion !== 'aquatic')).toBe(true);
    expect(desertPool.some((s) => s.id === 'desert_camel')).toBe(true);

    // Full catalog scales cleanly and preserves every legacy WILDLIFE_SPECIES id
    const fullCatalog = buildFullEcologicalSpeciesCatalog();
    expect(fullCatalog.length).toBeGreaterThanOrEqual(WILDLIFE_SPECIES.length);
    const catalogIds = new Set(fullCatalog.map((s) => s.id));
    for (const legacy of WILDLIFE_SPECIES) {
      expect(catalogIds.has(legacy.id)).toBe(true);
    }

    // Legacy sheep record from WILDLIFE_SPECIES is also strictly rejected on volcanic
    const legacySheep = WILDLIFE_SPECIES.find((s) => s.id === 'wool_sheep');
    expect(legacySheep).toBeDefined();
    expect(isSpeciesCompatibleWithBiome(legacySheep!, 'volcanic')).toBe(false);
    expect(isSpeciesCompatibleWithBiome(legacySheep!, 'temperate')).toBe(true);
  });
});

describe('ecologyEngine - biome-specific dynamic weather (TK-32)', () => {
  it('resolves strictly biome-valid weather across all 8 biomes with zero cross-biome contamination', () => {
    const years = Array.from({ length: 60 }, (_, idx) => idx + 1);

    for (const biome of CORE_BIOME_IDS) {
      const profile = derivePlanetEnvironmentProfile(biome);
      const allowed = new Set(BIOME_ALLOWED_WEATHER[biome]);
      const observed = new Set<string>();

      for (const year of years) {
        const weather = resolveBiomeWeather(profile, year);
        const repeat = resolveBiomeWeather(profile, year);
        expect(weather).toEqual(repeat);

        expect(weather.biome).toBe(biome);
        expect(allowed.has(weather.id)).toBe(true);
        expect(weather.nameFa.length).toBeGreaterThan(0);

        // Verify strict bounds
        expect(weather.farmingMultiplier).toBeGreaterThanOrEqual(
          ECOLOGY_ENGINE_CONFIG.minFarmingMultiplier,
        );
        expect(weather.farmingMultiplier).toBeLessThanOrEqual(
          ECOLOGY_ENGINE_CONFIG.maxFarmingMultiplier,
        );
        expect(weather.fishingMultiplier).toBeGreaterThanOrEqual(
          ECOLOGY_ENGINE_CONFIG.minFishingMultiplier,
        );
        expect(weather.fishingMultiplier).toBeLessThanOrEqual(
          ECOLOGY_ENGINE_CONFIG.maxFishingMultiplier,
        );
        expect(weather.awakeningMultiplier).toBeGreaterThanOrEqual(
          ECOLOGY_ENGINE_CONFIG.minAwakeningMultiplier,
        );
        expect(weather.awakeningMultiplier).toBeLessThanOrEqual(
          ECOLOGY_ENGINE_CONFIG.maxAwakeningMultiplier,
        );
        expect(weather.moraleDelta).toBeGreaterThanOrEqual(
          ECOLOGY_ENGINE_CONFIG.minMoraleDelta,
        );
        expect(weather.moraleDelta).toBeLessThanOrEqual(
          ECOLOGY_ENGINE_CONFIG.maxMoraleDelta,
        );

        // Explicit cross-biome impossibility assertions
        if (biome === 'volcanic') {
          expect(weather.id).not.toBe('blizzard');
          expect(weather.id).not.toBe('gentle_rain');
          expect(weather.id).not.toBe('monsoon_squall');
        }
        if (biome === 'ocean') {
          expect(weather.id).not.toBe('ashfall');
          expect(weather.id).not.toBe('sandstorm');
          expect(weather.id).not.toBe('blizzard');
        }
        if (biome === 'polar') {
          expect(weather.id).not.toBe('ashfall');
          expect(weather.id).not.toBe('sandstorm');
          expect(weather.id).not.toBe('heatwave');
        }
        if (biome === 'desert') {
          expect(weather.id).not.toBe('blizzard');
          expect(weather.id).not.toBe('monsoon_squall');
        }

        observed.add(weather.id);
      }

      // Over 60 years, a biome should experience variety (at least 2 distinct valid weather types)
      expect(observed.size).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('ecologyEngine - lightweight hydrology (TK-34)', () => {
  it('boosts soil moisture and farmingWaterBonus with wells and canals, raises depletionRisk with excessive wells, and raises downstreamWaterTension when river is diverted', () => {
    const baseline = evaluateHydrologyState({
      groundwater: 50,
      wellsCount: 0,
      canalsCount: 0,
      riverDiverted: false,
      surfaceLiquid: 'water',
    });

    const irrigated = evaluateHydrologyState({
      groundwater: 50,
      wellsCount: 2,
      canalsCount: 2,
      riverDiverted: false,
      surfaceLiquid: 'water',
    });

    expect(irrigated.soilMoisture).toBeGreaterThan(baseline.soilMoisture);
    expect(irrigated.farmingWaterBonus).toBeGreaterThan(baseline.farmingWaterBonus);

    const overdrawn = evaluateHydrologyState({
      groundwater: 50,
      wellsCount: 12,
      canalsCount: 2,
      riverDiverted: false,
      surfaceLiquid: 'water',
    });

    expect(overdrawn.depletionRisk).toBeGreaterThan(irrigated.depletionRisk);
    expect(overdrawn.depletionRisk).toBeGreaterThan(0.7);
    expect(overdrawn.depletionRisk).toBeLessThanOrEqual(1);

    const diverted = evaluateHydrologyState({
      groundwater: 50,
      wellsCount: 2,
      canalsCount: 2,
      riverDiverted: true,
      surfaceLiquid: 'water',
    });

    expect(diverted.downstreamWaterTension).toBeGreaterThan(irrigated.downstreamWaterTension);
    expect(diverted.downstreamWaterTension).toBeGreaterThanOrEqual(0.45);
    expect(diverted.downstreamWaterTension).toBeLessThanOrEqual(1);
  });

  it('safely bounds NaN, Infinity, negative, and extreme inputs with zero invalid outputs', () => {
    const corrupted = evaluateHydrologyState({
      groundwater: Number.NaN,
      wellsCount: -50,
      canalsCount: Number.POSITIVE_INFINITY,
      riverDiverted: true,
      weatherMoistureDelta: Number.NEGATIVE_INFINITY,
    });

    for (const num of [
      corrupted.groundwater,
      corrupted.effectiveGroundwater,
      corrupted.wellsCount,
      corrupted.canalsCount,
      corrupted.soilMoisture,
      corrupted.farmingWaterBonus,
      corrupted.depletionRisk,
      corrupted.downstreamWaterTension,
    ]) {
      expect(Number.isFinite(num)).toBe(true);
      expect(num).toBeGreaterThanOrEqual(0);
    }
    expect(corrupted.soilMoisture).toBeLessThanOrEqual(100);
    expect(corrupted.depletionRisk).toBeLessThanOrEqual(1);
    expect(corrupted.downstreamWaterTension).toBeLessThanOrEqual(1);
    expect(corrupted.farmingWaterBonus).toBeGreaterThanOrEqual(
      ECOLOGY_ENGINE_CONFIG.minFarmingWaterBonus,
    );
    expect(corrupted.farmingWaterBonus).toBeLessThanOrEqual(
      ECOLOGY_ENGINE_CONFIG.maxFarmingWaterBonus,
    );
  });
});

describe('ecologyEngine - bounded modifier safety & economyEngine integration', () => {
  it('defaults to neutral 1x ecology modifiers in economyEngine when omitted and applies bounded weather/hydrology shifts when supplied', () => {
    const baseInput = {
      resources: { energy: 250, population: 120, power: 40, wisdom: 40, gold: 300 },
      generationRates: { energy: 20, population: 6, power: 4, wisdom: 5 },
      villagePlots: [
        { plotId: 'f1', kind: 'farm' as const, builtAt: '2026-01-01T00:00:00.000Z' },
        { plotId: 'f2', kind: 'farm' as const, builtAt: '2026-01-01T00:00:00.000Z' },
      ],
    };

    const neutralRates = calculateProductionChains(baseInput);
    expect(neutralRates.ecologyModifiers).toEqual(NEUTRAL_ECOLOGY_ECONOMY_MODIFIERS);

    const lushModifiers = calculateEcologyEconomyModifiers(
      { farmingMultiplier: 1.26, fishingMultiplier: 1.24, moraleDelta: 5, awakeningMultiplier: 1.2 },
      evaluateHydrologyState({ groundwater: 80, wellsCount: 2, canalsCount: 3, riverDiverted: false }),
    );
    const droughtModifiers = calculateEcologyEconomyModifiers(
      { farmingMultiplier: 0.7, fishingMultiplier: 0.72, moraleDelta: -6, awakeningMultiplier: 1.0 },
      evaluateHydrologyState({
        groundwater: 15,
        wellsCount: 10,
        canalsCount: 0,
        riverDiverted: true,
        surfaceLiquid: 'none',
        weatherMoistureDelta: -20,
      }),
    );

    const lushRates = calculateProductionChains({
      ...baseInput,
      ecologyModifiers: lushModifiers,
    });
    const droughtRates = calculateProductionChains({
      ...baseInput,
      ecologyModifiers: droughtModifiers,
    });

    expect(lushRates.grossProduction.energy).toBeGreaterThan(neutralRates.grossProduction.energy);
    expect(droughtRates.grossProduction.energy).toBeLessThan(neutralRates.grossProduction.energy);
    expect(droughtRates.grossProduction.energy).toBeGreaterThanOrEqual(0);
    expect(droughtRates.grossProduction.gold).toBeLessThanOrEqual(lushRates.grossProduction.gold);
  });

  it('produces strictly finite, bounded values even with corrupted modifiers and end-to-end snapshot evaluation', () => {
    const corruptedMods = calculateEcologyEconomyModifiers(
      {
        farmingMultiplier: Number.NaN,
        fishingMultiplier: -99,
        moraleDelta: Number.POSITIVE_INFINITY,
        awakeningMultiplier: 999,
      },
      {
        farmingWaterBonus: -5,
        depletionRisk: Number.NaN,
        downstreamWaterTension: 42,
      },
    );

    for (const [key, value] of Object.entries(corruptedMods)) {
      expect(Number.isFinite(value), `${key} must be finite`).toBe(true);
      if (key !== 'moraleDelta') {
        expect(value, `${key} must be non-negative`).toBeGreaterThanOrEqual(0);
      }
    }

    const snapshot = evaluatePlanetEcologySnapshot({
      planetTypeOrSeed: 'seed_77',
      year: 14,
      villagePlots: [
        { plotId: 'f1', kind: 'farm', builtAt: '2026-01-01T00:00:00.000Z' },
      ],
    });
    expect(snapshot.profile.dominantBiome).toBe('volcanic');
    expect(snapshot.compatibleSpecies.every((s) => s.locomotion === 'lava_resistant')).toBe(true);
    expect(BIOME_ALLOWED_WEATHER.volcanic).toContain(snapshot.weather.id);
    expect(Number.isFinite(snapshot.economyModifiers.energyMultiplier)).toBe(true);
  });
});
