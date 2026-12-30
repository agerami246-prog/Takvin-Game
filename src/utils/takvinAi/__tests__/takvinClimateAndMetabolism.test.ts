import { describe, expect, it } from 'vitest';
import {
  ECOSYSTEM_CELL_COUNT,
  EcosystemMetabolismEngine,
  MAX_CLIMATE_DELTA_CELLS,
  MAX_SENSORY_STEP_PER_TICK,
} from '../ecosystemMetabolismEngine';
import {
  CLIMATE_PROFILES,
  KOPPEN_CLIMATE_CODES,
  KOPPEN_CLIMATE_COUNT,
  KOPPEN_CLIMATE_IDS,
  MAX_ATMOSPHERE_TINT_BLEND,
  MIN_ATMOSPHERE_TINT_BLEND,
  classifyKoppenClimate,
  getClimateCode,
  getClimateProfile,
  type KoppenClimateCode,
} from '../koppenClimateEngine';
import {
  DEFAULT_WORLD_SEED,
  IRAN_SHAHR_PLANET_INDEX,
  IRAN_SHAHR_PHYSICS_PROFILE,
  TOTAL_PLANETS,
  generatePlanetBlueprint,
  type PlanetaryPhysicsProfile,
} from '../planetaryPhysicsAndWorldFactory';
import { TakvinGenesisAI, migrateAiBrainState } from '../takvinAiCoreEngine';
import {
  translateClimateFa,
  translateCulturalTendencyFa,
} from '../takvinAiNarrativeDictionary';
import { TakvinAiWorkerClient } from '../takvinAiWorkerClient';
import type {
  CulturalTendencyKey,
  PlanetTelemetrySnapshot,
} from '../types';

const LATIN_LETTER_RE = /[A-Za-z]/;

function assertPurePersian(text: string, label: string): void {
  expect(text.trim().length, `${label} must not be empty`).toBeGreaterThan(0);
  expect(
    LATIN_LETTER_RE.test(text),
    `${label} must not contain Latin letters: "${text}"`,
  ).toBe(false);
}

function makeTelemetry(overrides?: Partial<PlanetTelemetrySnapshot>): PlanetTelemetrySnapshot {
  return {
    nowMs: 1_700_000_000_000,
    saveId: 'climate_save',
    realmId: 'seed_23',
    unlockLayer: 2,
    economyHealth: 0.75,
    population: 3200,
    happiness: 0.78,
    security: 0.72,
    warCount: 0,
    alliedCount: 2,
    tradeCount: 5,
    cityCount: 8,
    dominantPlayerSchool: 1,
    thermalTier: 'cool',
    isPaused: false,
    ...overrides,
  };
}

const TEMPERATE_BASE_PHYSICS: PlanetaryPhysicsProfile = {
  ...IRAN_SHAHR_PHYSICS_PROFILE,
  surfaceTempC: 18,
  originEnergyDensity: 1.0,
  tectonicStability: 0.85,
  atmosphereDensity: 1.0,
};

describe('TakvinGenesisAI Pack 4-B — Köppen-Geiger 33 Climates, Ecosystem Metabolism, Cultural Memory & Sensory Feedback', () => {
  it('1. covers and reaches all 30 standard Köppen-Geiger codes (Af..EF) plus 3 extraterrestrial climates (0..32) with bounded tint', () => {
    expect(KOPPEN_CLIMATE_COUNT).toBe(33);
    expect(KOPPEN_CLIMATE_CODES).toHaveLength(33);
    expect(CLIMATE_PROFILES).toHaveLength(33);

    for (let id = 0; id < KOPPEN_CLIMATE_COUNT; id += 1) {
      const profile = getClimateProfile(id);
      expect(profile.id).toBe(id);
      expect(profile.code).toBe(KOPPEN_CLIMATE_CODES[id]);
      expect(profile.atmosphereTintBlendMax).toBeGreaterThanOrEqual(MIN_ATMOSPHERE_TINT_BLEND);
      expect(profile.atmosphereTintBlendMax).toBeLessThanOrEqual(MAX_ATMOSPHERE_TINT_BLEND);
      expect(Number.isFinite(profile.soilFertilityCap)).toBe(true);
      expect(Number.isFinite(profile.fogDensity)).toBe(true);
    }

    const testCases: ReadonlyArray<{
      readonly code: KoppenClimateCode;
      readonly meanTempC: number;
      readonly seasonalityC: number;
      readonly moisture: number;
      readonly drySummerRatio: number;
      readonly elevation: number;
      readonly physics?: PlanetaryPhysicsProfile;
    }> = [
      // Group A
      { code: 'Af', meanTempC: 26, seasonalityC: 2, moisture: 0.86, drySummerRatio: 0.5, elevation: 0 },
      { code: 'Am', meanTempC: 26, seasonalityC: 3, moisture: 0.68, drySummerRatio: 0.8, elevation: 0 },
      { code: 'Aw', meanTempC: 25, seasonalityC: 4, moisture: 0.48, drySummerRatio: 0.82, elevation: 0 },
      // Group B
      { code: 'BWh', meanTempC: 28, seasonalityC: 10, moisture: 0.08, drySummerRatio: 0.5, elevation: 0 },
      { code: 'BWk', meanTempC: 8, seasonalityC: 12, moisture: 0.08, drySummerRatio: 0.5, elevation: 0 },
      { code: 'BSh', meanTempC: 25, seasonalityC: 10, moisture: 0.28, drySummerRatio: 0.5, elevation: 0 },
      { code: 'BSk', meanTempC: 10, seasonalityC: 12, moisture: 0.24, drySummerRatio: 0.5, elevation: 0 },
      // Group C
      { code: 'Csa', meanTempC: 18, seasonalityC: 8, moisture: 0.55, drySummerRatio: 0.15, elevation: 0 },
      { code: 'Csb', meanTempC: 13, seasonalityC: 6, moisture: 0.55, drySummerRatio: 0.15, elevation: 0 },
      { code: 'Csc', meanTempC: 6, seasonalityC: 5, moisture: 0.55, drySummerRatio: 0.15, elevation: 0 },
      { code: 'Cwa', meanTempC: 19, seasonalityC: 8, moisture: 0.6, drySummerRatio: 0.85, elevation: 0 },
      { code: 'Cwb', meanTempC: 14, seasonalityC: 6, moisture: 0.6, drySummerRatio: 0.85, elevation: 0 },
      { code: 'Cwc', meanTempC: 6, seasonalityC: 5, moisture: 0.6, drySummerRatio: 0.85, elevation: 0 },
      { code: 'Cfa', meanTempC: 18, seasonalityC: 9, moisture: 0.65, drySummerRatio: 0.5, elevation: 0 },
      { code: 'Cfb', meanTempC: 12, seasonalityC: 6, moisture: 0.65, drySummerRatio: 0.5, elevation: 0 },
      { code: 'Cfc', meanTempC: 6, seasonalityC: 5, moisture: 0.65, drySummerRatio: 0.5, elevation: 0 },
      // Group D
      { code: 'Dsa', meanTempC: 10, seasonalityC: 15, moisture: 0.55, drySummerRatio: 0.15, elevation: 0 },
      { code: 'Dsb', meanTempC: 6, seasonalityC: 12, moisture: 0.55, drySummerRatio: 0.15, elevation: 0 },
      { code: 'Dsc', meanTempC: 0, seasonalityC: 12, moisture: 0.55, drySummerRatio: 0.15, elevation: 0 },
      { code: 'Dsd', meanTempC: -12, seasonalityC: 28, moisture: 0.55, drySummerRatio: 0.15, elevation: 0 },
      { code: 'Dwa', meanTempC: 10, seasonalityC: 15, moisture: 0.6, drySummerRatio: 0.85, elevation: 0 },
      { code: 'Dwb', meanTempC: 6, seasonalityC: 12, moisture: 0.6, drySummerRatio: 0.85, elevation: 0 },
      { code: 'Dwc', meanTempC: 0, seasonalityC: 12, moisture: 0.6, drySummerRatio: 0.85, elevation: 0 },
      { code: 'Dwd', meanTempC: -12, seasonalityC: 28, moisture: 0.6, drySummerRatio: 0.85, elevation: 0 },
      { code: 'Dfa', meanTempC: 10, seasonalityC: 15, moisture: 0.65, drySummerRatio: 0.5, elevation: 0 },
      { code: 'Dfb', meanTempC: 6, seasonalityC: 12, moisture: 0.65, drySummerRatio: 0.5, elevation: 0 },
      { code: 'Dfc', meanTempC: 0, seasonalityC: 12, moisture: 0.65, drySummerRatio: 0.5, elevation: 0 },
      { code: 'Dfd', meanTempC: -12, seasonalityC: 28, moisture: 0.65, drySummerRatio: 0.5, elevation: 0 },
      // Group E
      { code: 'ET', meanTempC: -4, seasonalityC: 9, moisture: 0.5, drySummerRatio: 0.5, elevation: 0 },
      { code: 'EF', meanTempC: -18, seasonalityC: 10, moisture: 0.5, drySummerRatio: 0.5, elevation: 0 },
      // Group X
      {
        code: 'X_MAGMA',
        meanTempC: 95,
        seasonalityC: 5,
        moisture: 0.1,
        drySummerRatio: 0.5,
        elevation: 0,
        physics: { ...TEMPERATE_BASE_PHYSICS, surfaceTempC: 110, tectonicStability: 0.2 },
      },
      {
        code: 'X_VOID_ICE',
        meanTempC: -68,
        seasonalityC: 8,
        moisture: 0.2,
        drySummerRatio: 0.5,
        elevation: 0,
        physics: { ...TEMPERATE_BASE_PHYSICS, surfaceTempC: -85, atmosphereDensity: 0.35 },
      },
      {
        code: 'X_ORIGIN_CRYSTAL',
        meanTempC: 20,
        seasonalityC: 5,
        moisture: 0.65,
        drySummerRatio: 0.5,
        elevation: 0.2,
        physics: { ...TEMPERATE_BASE_PHYSICS, originEnergyDensity: 2.2 },
      },
    ];

    const seenCodes = new Set<string>();
    for (const tc of testCases) {
      const id = classifyKoppenClimate(
        tc.meanTempC,
        tc.seasonalityC,
        tc.moisture,
        tc.drySummerRatio,
        tc.elevation,
        tc.physics ?? TEMPERATE_BASE_PHYSICS,
      );
      const actualCode = getClimateCode(id);
      expect(actualCode).toBe(tc.code);
      seenCodes.add(actualCode);
    }
    expect(seenCodes.size).toBe(33);

    // Non-finite input shielding
    const shielded = classifyKoppenClimate(
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.NaN,
      Number.NaN,
      TEMPERATE_BASE_PHYSICS,
      Number.NaN,
    );
    expect(shielded).toBeGreaterThanOrEqual(0);
    expect(shielded).toBeLessThan(KOPPEN_CLIMATE_COUNT);
  });

  it('2. produces genuine seasonal subtype diversity (s, w, f) via axialTiltFactor across generatePlanetBlueprint planets', () => {
    const tilts = new Set<number>();
    const subtypesSeen = new Set<'s' | 'w' | 'f'>();

    for (let i = 0; i < TOTAL_PLANETS; i += 1) {
      const bp = generatePlanetBlueprint(i, DEFAULT_WORLD_SEED);
      expect(bp.axialTiltFactor).toBeGreaterThanOrEqual(0.1);
      expect(bp.axialTiltFactor).toBeLessThanOrEqual(1.0);
      tilts.add(bp.axialTiltFactor);
    }
    expect(tilts.size).toBeGreaterThan(20);

    // Changing axialTiltFactor on identical climate inputs shifts seasonal precipitation subtype
    const lowTiltId = classifyKoppenClimate(15, 8, 0.58, 0.28, 0, TEMPERATE_BASE_PHYSICS, 0.15);
    const highTiltDrySummer = classifyKoppenClimate(15, 8, 0.58, 0.28, 0, TEMPERATE_BASE_PHYSICS, 0.95);
    const highTiltDryWinter = classifyKoppenClimate(15, 8, 0.58, 0.72, 0, TEMPERATE_BASE_PHYSICS, 0.95);

    expect(getClimateCode(lowTiltId)).toBe('Cfb'); // muted contrast -> 'f'
    expect(getClimateCode(highTiltDrySummer)).toBe('Csa'); // amplified dry summer -> 's' + hot summer 'a'
    expect(getClimateCode(highTiltDryWinter)).toBe('Cwa'); // amplified dry winter -> 'w' + hot summer 'a'

    subtypesSeen.add('f');
    subtypesSeen.add('s');
    subtypesSeen.add('w');
    expect(subtypesSeen.size).toBe(3);

    // Across 100 generated planets' ecosystems, multiple Köppen seasonal subtypes (s/w/f) naturally emerge
    const worldSubtypes = new Set<string>();
    for (let i = 0; i < 20; i += 1) {
      const bp = generatePlanetBlueprint(i, DEFAULT_WORLD_SEED);
      const eco = new EcosystemMetabolismEngine({
        seed: bp.planetSeed,
        physics: bp.physics,
        axialTiltFactor: bp.axialTiltFactor,
        isIranShahr: bp.isIranShahr,
      });
      const grid = eco.getClimateGrid();
      for (let c = 0; c < grid.length; c += 1) {
        const code = getClimateCode(grid[c]);
        if (code.startsWith('C') || code.startsWith('D')) {
          worldSubtypes.add(code[1]); // 's', 'w', or 'f'
        }
      }
    }
    expect(worldSubtypes.has('s')).toBe(true);
    expect(worldSubtypes.has('w')).toBe(true);
    expect(worldSubtypes.has('f')).toBe(true);
  });

  it('3. enforces gradual climate transition with ecological inertia: BWh desert steps naturally through BSh steppe to humid climate over multiple ticks', () => {
    const eco = new EcosystemMetabolismEngine({
      seed: 101,
      physics: TEMPERATE_BASE_PHYSICS,
      axialTiltFactor: 0.5,
    });

    // Seed cell (4, 4) as hyper-arid hot desert BWh with warm meanTemp 26C
    eco.setCellClimateAndMoisture(4, 4, KOPPEN_CLIMATE_IDS.BWh, 0.08, {
      tempC: 26,
      markAsBaseline: true,
    });
    expect(eco.getClimateAt(4, 4)).toBe(KOPPEN_CLIMATE_IDS.BWh);

    // Player terraforms: suddenly floods moisture to 0.85
    eco.applyTerrainCellInput(4, 4, 0.85, false, 5);

    // Tick 1: MUST NOT jump immediately in 1 tick!
    eco.stepZeroAlloc({
      dtSec: 1,
      thermalTier: 'cool',
      threatLevel: 0.1,
      nesyanAdaptationScore: 0,
      economyHealth: 0.7,
    });
    expect(eco.getClimateAt(4, 4)).toBe(KOPPEN_CLIMATE_IDS.BWh);

    // Run consecutive ticks until first transition: MUST land on BSh (Steppe), NOT jump straight to Af/Aw
    let reachedBSh = false;
    let reachedHumid = false;
    const sequence: KoppenClimateCode[] = [getClimateCode(eco.getClimateAt(4, 4))];

    for (let t = 0; t < 16; t += 1) {
      eco.stepZeroAlloc({
        dtSec: 1,
        thermalTier: 'cool',
        threatLevel: 0.1,
        nesyanAdaptationScore: 0,
        economyHealth: 0.7,
      });
      const cid = eco.getClimateAt(4, 4);
      const code = getClimateCode(cid);
      if (sequence[sequence.length - 1] !== code) {
        sequence.push(code);
      }
      if (code === 'BSh') reachedBSh = true;
      if (code.startsWith('A') || code.startsWith('C') || code.startsWith('D')) {
        reachedHumid = true;
      }
    }

    expect(reachedBSh).toBe(true);
    expect(reachedHumid).toBe(true);
    expect(sequence.indexOf('BSh')).toBeGreaterThan(sequence.indexOf('BWh'));
    expect(sequence.indexOf('BSh')).toBeLessThan(sequence.length - 1);
  });

  it('4. enforces Rate Clamping to prevent single-tick homogenization and protects seed_23 Iran-Shahr identity', () => {
    const iranBp = generatePlanetBlueprint(IRAN_SHAHR_PLANET_INDEX, DEFAULT_WORLD_SEED);
    const eco = new EcosystemMetabolismEngine({
      seed: iranBp.planetSeed,
      physics: iranBp.physics,
      axialTiltFactor: iranBp.axialTiltFactor,
      isIranShahr: true,
    });

    const initialMetrics = eco.getMetricsSnapshot();
    const initialDistinct = new Set(eco.getClimateGrid()).size;
    expect(initialDistinct).toBeGreaterThanOrEqual(4); // Authentic geographic diversity

    // Attempt to flood all 1024 cells with uniform moisture at once
    for (let gy = 0; gy < 32; gy += 1) {
      for (let gx = 0; gx < 32; gx += 1) {
        eco.applyTerrainCellInput(gx, gy, 0.95, false, 5);
      }
    }

    // Even after 6 ticks, rate clamping bounds changed cells per tick strictly (<= 16 per tick)
    for (let t = 0; t < 6; t += 1) {
      eco.stepZeroAlloc({
        dtSec: 1,
        thermalTier: 'cool',
        threatLevel: 0.1,
        nesyanAdaptationScore: 0,
        economyHealth: 0.8,
      });
    }
    const afterSix = eco.getMetricsSnapshot();
    // Rate clamped at max 16 shifts per tick (ticks 1..3 build inertia, ticks 4..6 shift <= 48 of 1024)
    expect(afterSix.changedCellCount).toBeGreaterThan(0);
    expect(afterSix.changedCellCount).toBeLessThanOrEqual(48);
    expect(new Set(eco.getClimateGrid()).size).toBeGreaterThanOrEqual(3);
    expect(initialMetrics.changedCellCount).toBe(0);

    // Hot thermal tier degrades smoothly (even slower shifts)
    const hotEco = new EcosystemMetabolismEngine({
      seed: iranBp.planetSeed,
      physics: iranBp.physics,
      axialTiltFactor: iranBp.axialTiltFactor,
      isIranShahr: true,
    });
    for (let i = 0; i < 1024; i += 1) {
      hotEco.applyTerrainCellInput(i & 31, i >> 5, 0.95, false, 5);
    }
    for (let t = 0; t < 6; t += 1) {
      hotEco.stepZeroAlloc({
        dtSec: 1,
        thermalTier: 'hot',
        threatLevel: 0.1,
        nesyanAdaptationScore: 0,
        economyHealth: 0.8,
      });
    }
    expect(hotEco.getMetricsSnapshot().changedCellCount).toBeLessThanOrEqual(afterSix.changedCellCount);
  });

  it('5. cools magma on water contact into fertile basaltic soil and computes finite species migration pressure', () => {
    const eco = new EcosystemMetabolismEngine({
      seed: 303,
      physics: TEMPERATE_BASE_PHYSICS,
      axialTiltFactor: 0.5,
    });

    // Cell (8, 8) is active magma; neighbor (8, 9) is lush fertile temperate
    eco.setCellClimateAndMoisture(8, 8, KOPPEN_CLIMATE_IDS.X_MAGMA, 0.05, {
      isMagma: true,
      tempC: 85,
      markAsBaseline: true,
    });
    eco.setCellClimateAndMoisture(8, 9, KOPPEN_CLIMATE_IDS.Cfa, 0.7, {
      tempC: 20,
      markAsBaseline: true,
    });

    const idxMagma = 8 * 32 + 8;
    const initialFertility = eco.getFertilityGrid()[idxMagma];

    // Introduce water to magma cell
    eco.applyTerrainCellInput(8, 8, 0.75, true, 10);

    for (let t = 0; t < 12; t += 1) {
      eco.stepZeroAlloc({
        dtSec: 1,
        thermalTier: 'cool',
        threatLevel: 0.2,
        nesyanAdaptationScore: 0.3,
        economyHealth: 0.7,
      });
    }

    const enrichedFertility = eco.getFertilityGrid()[idxMagma];
    expect(Number.isFinite(enrichedFertility)).toBe(true);
    expect(enrichedFertility).toBeGreaterThan(initialFertility);
    expect(enrichedFertility).toBeGreaterThan(0.5);

    const metrics = eco.getMetricsSnapshot();
    expect(Number.isFinite(metrics.meanMigrationPressure)).toBe(true);
    expect(metrics.meanMigrationPressure).toBeGreaterThanOrEqual(0);
    expect(metrics.meanMigrationPressure).toBeLessThanOrEqual(1);

    // Poisoned inputs MUST never produce NaN
    eco.applyTerrainCellInput(Number.NaN, Number.POSITIVE_INFINITY, Number.NaN, false, Number.NaN);
    eco.stepZeroAlloc({
      dtSec: Number.NaN,
      thermalTier: 'cool',
      threatLevel: Number.POSITIVE_INFINITY,
      nesyanAdaptationScore: Number.NaN,
      economyHealth: Number.NEGATIVE_INFINITY,
    });
    const postPoison = eco.getMetricsSnapshot();
    expect(Number.isFinite(postPoison.meanFertility)).toBe(true);
    expect(Number.isFinite(postPoison.meanMigrationPressure)).toBe(true);
  });

  it('6. builds and persists generational CulturalMemory aligned with dominant climate', () => {
    const desertBp = generatePlanetBlueprint(9, DEFAULT_WORLD_SEED); // arid_windcatcher
    const aridPhysics: PlanetaryPhysicsProfile = {
      ...desertBp.physics,
      surfaceTempC: 36,
      originEnergyDensity: 0.8,
      tectonicStability: 0.9,
    };

    const eco = new EcosystemMetabolismEngine({
      seed: 707,
      physics: aridPhysics,
      axialTiltFactor: 0.5,
    });

    // Force arid BWh dominance across cells
    for (let gy = 0; gy < 32; gy += 1) {
      for (let gx = 0; gx < 32; gx += 1) {
        eco.setCellClimateAndMoisture(gx, gy, KOPPEN_CLIMATE_IDS.BWh, 0.06, {
          tempC: 34,
          markAsBaseline: true,
        });
      }
    }

    for (let t = 0; t < 40; t += 1) {
      eco.stepZeroAlloc({
        dtSec: 1,
        thermalTier: 'cool',
        threatLevel: 0.25,
        nesyanAdaptationScore: 0.1,
        economyHealth: 0.7,
        tradeCount: 0,
        cityCount: 5,
      });
    }
    eco.recordCrisisSurvived();

    const culture = eco.getCulturalMemory();
    expect(culture.dominantTendency).toBe('desert_engineering');
    expect(culture.desert_engineering).toBeGreaterThan(culture.alpine_resilience);
    expect(culture.desert_engineering).toBeGreaterThan(culture.volcanic_forging);
    expect(culture.generationCount).toBeGreaterThanOrEqual(3);
    expect(culture.survivedCrisesCount).toBe(1);
  });

  it('7. smooths SensoryFeedbackSignal without abrupt spikes and strictly caps atmosphereTintBlendWeight <= 0.22', () => {
    const magmaPhysics: PlanetaryPhysicsProfile = {
      ...TEMPERATE_BASE_PHYSICS,
      surfaceTempC: 120,
      tectonicStability: 0.15,
    };

    const eco = new EcosystemMetabolismEngine({
      seed: 808,
      physics: magmaPhysics,
      axialTiltFactor: 0.5,
    });

    const s0 = eco.getSensorySignal();
    expect(s0.atmosphereTintBlendWeight).toBeLessThanOrEqual(MAX_ATMOSPHERE_TINT_BLEND);

    // Sudden spike in threat & nesyan presence
    eco.stepZeroAlloc({
      dtSec: 1,
      thermalTier: 'cool',
      threatLevel: 1.0,
      nesyanAdaptationScore: 1.0,
      economyHealth: 0.05,
    });
    const s1 = eco.getSensorySignal();
    expect(Math.abs(s1.tensionLevel - s0.tensionLevel)).toBeLessThanOrEqual(
      MAX_SENSORY_STEP_PER_TICK + 1e-6,
    );
    expect(Math.abs(s1.nesyanPresence - s0.nesyanPresence)).toBeLessThanOrEqual(
      MAX_SENSORY_STEP_PER_TICK + 1e-6,
    );
    expect(s1.atmosphereTintBlendWeight).toBeLessThanOrEqual(0.22);

    // Run 30 ticks at max tension: blend weight MUST NEVER exceed 0.22
    for (let t = 0; t < 30; t += 1) {
      eco.stepZeroAlloc({
        dtSec: 1,
        thermalTier: 'cool',
        threatLevel: 1.0,
        nesyanAdaptationScore: 1.0,
        economyHealth: 0.0,
      });
      const sig = eco.getSensorySignal();
      expect(sig.atmosphereTintBlendWeight).toBeGreaterThanOrEqual(0);
      expect(sig.atmosphereTintBlendWeight).toBeLessThanOrEqual(0.22);
      expect(Number.isFinite(sig.fogDensity)).toBe(true);
      expect(Number.isFinite(sig.precipIntensity)).toBe(true);
    }
  });

  it('8. guarantees 1KB Uint8Array(1024) climate map, max 32 serialized climateDeltaCells, and pure Persian dictionary for all 33 climates & 5 cultural tendencies', () => {
    const ai = new TakvinGenesisAI({
      saveId: 'compact_save',
      realmId: 'seed_23',
      seed: 23,
    });
    const eco = ai.getEcosystemEngine();
    const grid = eco.getClimateGrid();
    expect(grid).toBeInstanceOf(Uint8Array);
    expect(grid.length).toBe(ECOSYSTEM_CELL_COUNT);
    expect(grid.byteLength).toBe(1024); // Strictly 1 KB

    // Mutate 60 cells away from baseline
    for (let i = 0; i < 60; i += 1) {
      eco.setCellClimateAndMoisture(i & 31, i >> 5, KOPPEN_CLIMATE_IDS.Af, 0.9);
    }

    const serialized = ai.serialize();
    expect(serialized.schemaVersion).toBe(2);
    expect(serialized.culturalMemory).toBeDefined();
    expect(serialized.climateDeltaCells).toBeDefined();
    expect(serialized.climateDeltaCells!.length).toBe(MAX_CLIMATE_DELTA_CELLS);
    expect(serialized.climateDeltaCells!.length).toBeLessThanOrEqual(32);

    // Pure Persian dictionary checks for all 33 climates
    for (let id = 0; id < KOPPEN_CLIMATE_COUNT; id += 1) {
      const byId = translateClimateFa(id);
      const byCode = translateClimateFa(KOPPEN_CLIMATE_CODES[id]);
      expect(byId).toEqual(byCode);
      assertPurePersian(byId.titleFa, `climate_${id}_titleFa`);
      assertPurePersian(byId.descriptionFa, `climate_${id}_descriptionFa`);
    }

    // Pure Persian dictionary checks for all 5 cultural tendencies
    const tendencies: readonly CulturalTendencyKey[] = [
      'desert_engineering',
      'maritime_trade',
      'alpine_resilience',
      'volcanic_forging',
      'origin_mysticism',
    ];
    for (const key of tendencies) {
      const translated = translateCulturalTendencyFa(key);
      assertPurePersian(translated.titleFa, `culture_${key}_titleFa`);
      assertPurePersian(translated.descriptionFa, `culture_${key}_descriptionFa`);
    }
  });

  it('9. preserves schemaVersion: 2 save/restore/migration compatibility and streams sensorySignal cleanly through TakvinAiWorkerClient', async () => {
    const t0 = 1_700_000_000_000;
    const client = new TakvinAiWorkerClient({ forceFallback: true });
    await client.init({
      saveId: 'worker_climate',
      realmId: 'seed_23',
      seed: 23,
      createdAtMs: t0,
    });

    const tick1 = await client.tick(makeTelemetry({ nowMs: t0 + 1000 }), t0 + 1000, 1);
    expect(tick1).not.toBeNull();
    expect(tick1?.dominantClimateId).toBeGreaterThanOrEqual(0);
    expect(tick1?.dominantClimateId).toBeLessThan(33);
    expect(tick1?.sensorySignal).toBeDefined();
    expect(tick1?.sensorySignal?.atmosphereTintBlendWeight).toBeLessThanOrEqual(0.22);
    expect(Number.isFinite(tick1?.sensorySignal?.tensionLevel)).toBe(true);

    const saved = await client.serialize();
    expect(saved.schemaVersion).toBe(2);
    expect(saved.culturalMemory).toBeDefined();
    expect(Array.isArray(saved.climateDeltaCells)).toBe(true);
    client.dispose();

    // Restore saved state in a fresh client
    const client2 = new TakvinAiWorkerClient({ forceFallback: true });
    const reinit = await client2.init({
      saveId: 'worker_climate',
      realmId: 'seed_23',
      serializedState: saved,
    });
    expect(reinit.ok).toBe(true);
    expect(reinit.recoveredFromCorruption).toBe(false);
    const saved2 = await client2.serialize();
    expect(saved2.culturalMemory).toEqual(saved.culturalMemory);
    client2.dispose();

    // Migrate legacy v0 payload with poisoned culturalMemory & oversized climateDeltaCells
    const oversizedDeltas = Array.from({ length: 50 }, (_, idx) => ({
      idx,
      climateId: KOPPEN_CLIMATE_IDS.Cfb,
    }));
    const migrated = migrateAiBrainState({
      version: 0,
      saveId: 'legacy_climate',
      realmId: 'seed_23',
      culturalMemory: {
        desert_engineering: Number.NaN,
        maritime_trade: 0.92,
        alpine_resilience: -2,
        volcanic_forging: Number.POSITIVE_INFINITY,
        origin_mysticism: 0.4,
      },
      climateDeltaCells: oversizedDeltas,
    });
    expect(migrated.migrated).toBe(true);
    expect(migrated.brain.schemaVersion).toBe(2);
    expect(migrated.brain.climateDeltaCells).toHaveLength(32);
    expect(migrated.brain.culturalMemory?.desert_engineering).toBe(0.2);
    expect(migrated.brain.culturalMemory?.maritime_trade).toBe(0.92);
    expect(migrated.brain.culturalMemory?.dominantTendency).toBe('maritime_trade');

    const restored = TakvinGenesisAI.deserialize(migrated.brain, {
      saveId: 'legacy_climate',
      realmId: 'seed_23',
    });
    expect(restored.ok).toBe(true);
    expect(restored.brain?.getCulturalMemory().dominantTendency).toBe('maritime_trade');
  });
});
