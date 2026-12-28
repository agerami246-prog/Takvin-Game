/**
 * TakvinGenesisAI (Pack 4-B) — Ecosystem Metabolism, Generational Cultural Memory
 * & Smoothed Sensory Feedback Engine
 *
 * - Pure TypeScript, SSR-safe, zero eval, zero DOM/WebGL dependencies.
 * - Stores full 32×32 planet climate map in `Uint8Array(1024)` (exactly 1 KB)
 *   plus ecological inertia buffer in `Float32Array(1024)`.
 * - Zero per-frame/per-tick object allocations in `stepZeroAlloc`.
 * - Enforces Rate Clamping so planets never homogenize or lose geographic identity
 *   (e.g., `seed_23` Iran-Shahr).
 * - Exports compact save delta (`culturalMemory` + max 32 `climateDeltaCells`)
 *   without ever serializing 1024-cell arrays.
 */

import {
  CLIMATE_PROFILES,
  KOPPEN_CLIMATE_COUNT,
  KOPPEN_CLIMATE_IDS,
  MAX_ATMOSPHERE_TINT_BLEND,
  classifyKoppenClimate,
  getClimateProfile,
  isAridClimate,
  isHumidClimate,
  sanitizeClimateId,
} from './koppenClimateEngine';
import {
  IRAN_SHAHR_PHYSICS_PROFILE,
  sanitizePhysicsProfile,
  type PlanetaryPhysicsProfile,
} from './planetaryPhysicsAndWorldFactory';
import {
  DeterministicPrng,
  clampFinite,
  sanitizeNonNegativeInt,
} from './prngAndSecurity';
import {
  SPATIAL_GRID_SIZE,
  type ClimateDeltaCell,
  type CompactEcosystemDelta,
  type CulturalMemoryState,
  type CulturalTendencyKey,
  type KoppenClimateId,
  type PrecipType,
  type SensoryFeedbackSignal,
  type ThermalTier,
} from './types';

export const ECOSYSTEM_GRID_SIZE = SPATIAL_GRID_SIZE; // 32
export const ECOSYSTEM_CELL_COUNT = ECOSYSTEM_GRID_SIZE * ECOSYSTEM_GRID_SIZE; // 1024
export const MAX_CLIMATE_DELTA_CELLS = 32 as const;
export const MAX_INERTIA_STEP_PER_TICK = 0.28 as const;
export const MAX_SENSORY_STEP_PER_TICK = 0.08 as const;

const CULTURAL_TENDENCY_KEYS: readonly CulturalTendencyKey[] = Object.freeze([
  'desert_engineering',
  'maritime_trade',
  'alpine_resilience',
  'volcanic_forging',
  'origin_mysticism',
]);

export interface EcosystemInitOptions {
  readonly seed: number;
  readonly physics?: PlanetaryPhysicsProfile;
  readonly axialTiltFactor?: number;
  readonly isIranShahr?: boolean;
}

export interface EcosystemStepInput {
  readonly dtSec: number;
  readonly thermalTier: ThermalTier;
  readonly threatLevel: number;
  readonly nesyanAdaptationScore: number;
  readonly economyHealth: number;
  readonly tradeCount?: number;
  readonly cityCount?: number;
  readonly physics?: PlanetaryPhysicsProfile;
  readonly axialTiltFactor?: number;
}

export interface EcosystemMetricsSnapshot {
  readonly dominantClimateId: KoppenClimateId;
  readonly biomeShiftRatio: number;
  readonly changedCellCount: number;
  readonly meanFertility: number;
  readonly meanMigrationPressure: number;
  readonly preferredMigrationClimateId: KoppenClimateId;
}

interface MutableCulturalMemory {
  desert_engineering: number;
  maritime_trade: number;
  alpine_resilience: number;
  volcanic_forging: number;
  origin_mysticism: number;
  generationCount: number;
  survivedCrisesCount: number;
  dominantTendency: CulturalTendencyKey;
}

interface MutableSensorySignal {
  tensionLevel: number;
  biomeShiftRatio: number;
  nesyanPresence: number;
  dominantClimateId: KoppenClimateId;
  fogDensity: number;
  precipType: PrecipType;
  precipIntensity: number;
  atmosphereTintHex: string;
  atmosphereTintBlendWeight: number;
  audioAmbienceKey: string;
}

function smoothScalar(
  current: number,
  target: number,
  alpha: number,
  maxStep: number,
  minVal: number,
  maxVal: number,
): number {
  const safeCurrent = clampFinite(current, minVal, maxVal, minVal);
  const safeTarget = clampFinite(target, minVal, maxVal, minVal);
  const rawDelta = (safeTarget - safeCurrent) * clampFinite(alpha, 0, 1, 0.2);
  const clampedDelta = clampFinite(rawDelta, -maxStep, maxStep, 0);
  return clampFinite(safeCurrent + clampedDelta, minVal, maxVal, minVal);
}

function resolveEcologicalStep(
  currentId: KoppenClimateId,
  targetId: KoppenClimateId,
  moisture: number,
  tempC: number,
): KoppenClimateId {
  if (currentId === targetId) return currentId;

  // Desert -> Humid always steps through semi-arid Steppe (BSh / BSk) first
  if (currentId === KOPPEN_CLIMATE_IDS.BWh && !isAridClimate(targetId)) {
    return KOPPEN_CLIMATE_IDS.BSh;
  }
  if (currentId === KOPPEN_CLIMATE_IDS.BWk && !isAridClimate(targetId)) {
    return KOPPEN_CLIMATE_IDS.BSk;
  }

  // Humid -> Desert always steps through semi-arid Steppe first
  if (
    isHumidClimate(currentId) &&
    (targetId === KOPPEN_CLIMATE_IDS.BWh || targetId === KOPPEN_CLIMATE_IDS.BWk)
  ) {
    return tempC >= 18 ? KOPPEN_CLIMATE_IDS.BSh : KOPPEN_CLIMATE_IDS.BSk;
  }

  // Magma cooled by water steps through fertile transitional volcanic/subtropical zone
  if (currentId === KOPPEN_CLIMATE_IDS.X_MAGMA && moisture >= 0.45) {
    if (targetId === KOPPEN_CLIMATE_IDS.Af || targetId === KOPPEN_CLIMATE_IDS.Cfa) {
      return tempC >= 20 ? KOPPEN_CLIMATE_IDS.Aw : KOPPEN_CLIMATE_IDS.Csa;
    }
    return targetId;
  }

  // Ice cap -> Temperate/Continental warms through Tundra (ET) first
  if (currentId === KOPPEN_CLIMATE_IDS.EF && targetId !== KOPPEN_CLIMATE_IDS.ET) {
    return KOPPEN_CLIMATE_IDS.ET;
  }

  return targetId;
}

export class EcosystemMetabolismEngine {
  /** Strictly 1 KB (1024 bytes) holding all 32×32 climate IDs (0..32). */
  private readonly climateGrid = new Uint8Array(ECOSYSTEM_CELL_COUNT);
  /** Baseline seeded climate map (1 KB) used for delta tracking & identity lock. */
  private readonly baselineClimateGrid = new Uint8Array(ECOSYSTEM_CELL_COUNT);
  /** Ecological inertia buffer (0..1) preventing instantaneous 1-tick biome jumps. */
  private readonly inertiaGrid = new Float32Array(ECOSYSTEM_CELL_COUNT);
  /** Soil fertility per cell [0, 1]. */
  private readonly fertilityGrid = new Float32Array(ECOSYSTEM_CELL_COUNT);
  /** Local environmental parameters for deterministic cell re-classification. */
  private readonly cellTempC = new Float32Array(ECOSYSTEM_CELL_COUNT);
  private readonly cellSeasonalityC = new Float32Array(ECOSYSTEM_CELL_COUNT);
  private readonly cellMoisture = new Float32Array(ECOSYSTEM_CELL_COUNT);
  private readonly cellDrySummerRatio = new Float32Array(ECOSYSTEM_CELL_COUNT);
  private readonly cellElevation = new Float32Array(ECOSYSTEM_CELL_COUNT);
  private readonly cellMagma = new Uint8Array(ECOSYSTEM_CELL_COUNT);
  private readonly cellModified = new Uint8Array(ECOSYSTEM_CELL_COUNT);
  private readonly migrationPressureGrid = new Float32Array(ECOSYSTEM_CELL_COUNT);

  /** Zero-allocation scratch histogram for 33 climate codes. */
  private readonly climateHistogram = new Uint16Array(KOPPEN_CLIMATE_COUNT);

  private seed: number;
  private physics: PlanetaryPhysicsProfile;
  private axialTiltFactor: number;
  private isIranShahr: boolean;
  private stepCounter = 0;

  private dominantClimateId: KoppenClimateId = KOPPEN_CLIMATE_IDS.Csa;
  private changedCellCount = 0;
  private biomeShiftRatio = 0;
  private meanFertility = 0.5;
  private meanMigrationPressure = 0;
  private preferredMigrationClimateId: KoppenClimateId = KOPPEN_CLIMATE_IDS.Csa;

  private readonly culturalMemory: MutableCulturalMemory = {
    desert_engineering: 0.2,
    maritime_trade: 0.2,
    alpine_resilience: 0.2,
    volcanic_forging: 0.15,
    origin_mysticism: 0.15,
    generationCount: 1,
    survivedCrisesCount: 0,
    dominantTendency: 'maritime_trade',
  };

  private readonly sensorySignal: MutableSensorySignal = {
    tensionLevel: 0.1,
    biomeShiftRatio: 0,
    nesyanPresence: 0,
    dominantClimateId: KOPPEN_CLIMATE_IDS.Csa,
    fogDensity: 0.1,
    precipType: 'none',
    precipIntensity: 0,
    atmosphereTintHex: '#a8d5e5',
    atmosphereTintBlendWeight: 0.15,
    audioAmbienceKey: 'ambience_mediterranean_sun',
  };

  constructor(options: EcosystemInitOptions) {
    this.seed = sanitizeNonNegativeInt(options.seed, 0xffffffff, 1337);
    this.physics = sanitizePhysicsProfile(options.physics ?? IRAN_SHAHR_PHYSICS_PROFILE);
    this.axialTiltFactor = clampFinite(options.axialTiltFactor, 0.1, 1.0, 0.48);
    this.isIranShahr = Boolean(options.isIranShahr);

    this.initializePlanetGrid(this.physics, this.axialTiltFactor, this.seed, this.isIranShahr);
  }

  public getClimateGrid(): Uint8Array {
    return this.climateGrid;
  }

  public getInertiaGrid(): Float32Array {
    return this.inertiaGrid;
  }

  public getFertilityGrid(): Float32Array {
    return this.fertilityGrid;
  }

  public getClimateAt(gx: number, gy: number): KoppenClimateId {
    const sx = Math.floor(clampFinite(gx, 0, ECOSYSTEM_GRID_SIZE - 1, 0));
    const sy = Math.floor(clampFinite(gy, 0, ECOSYSTEM_GRID_SIZE - 1, 0));
    return this.climateGrid[sy * ECOSYSTEM_GRID_SIZE + sx];
  }

  public getBaselineClimateAt(gx: number, gy: number): KoppenClimateId {
    const sx = Math.floor(clampFinite(gx, 0, ECOSYSTEM_GRID_SIZE - 1, 0));
    const sy = Math.floor(clampFinite(gy, 0, ECOSYSTEM_GRID_SIZE - 1, 0));
    return this.baselineClimateGrid[sy * ECOSYSTEM_GRID_SIZE + sx];
  }

  public getDominantClimateId(): KoppenClimateId {
    return this.dominantClimateId;
  }

  public getCulturalMemory(): CulturalMemoryState {
    return { ...this.culturalMemory };
  }

  public getSensorySignal(): SensoryFeedbackSignal {
    return { ...this.sensorySignal };
  }

  public getMetricsSnapshot(): EcosystemMetricsSnapshot {
    return {
      dominantClimateId: this.dominantClimateId,
      biomeShiftRatio: this.biomeShiftRatio,
      changedCellCount: this.changedCellCount,
      meanFertility: this.meanFertility,
      meanMigrationPressure: this.meanMigrationPressure,
      preferredMigrationClimateId: this.preferredMigrationClimateId,
    };
  }

  /**
   * Initializes the 32×32 planet climate map deterministically from physics & axial tilt.
   */
  public initializePlanetGrid(
    physics: PlanetaryPhysicsProfile,
    axialTiltFactor = 0.5,
    seed = this.seed,
    isIranShahr = this.isIranShahr,
  ): void {
    this.physics = sanitizePhysicsProfile(physics);
    this.axialTiltFactor = clampFinite(axialTiltFactor, 0.1, 1.0, 0.5);
    this.seed = sanitizeNonNegativeInt(seed, 0xffffffff, 1337);
    this.isIranShahr = Boolean(isIranShahr);

    const prng = new DeterministicPrng(this.seed ^ 0x51a7c0de);
    this.climateHistogram.fill(0);

    for (let gy = 0; gy < ECOSYSTEM_GRID_SIZE; gy += 1) {
      // Latitude normalized: 0 at poles, 1 at equator
      const latNorm = 1 - Math.abs((gy + 0.5) / ECOSYSTEM_GRID_SIZE - 0.5) * 2;

      for (let gx = 0; gx < ECOSYSTEM_GRID_SIZE; gx += 1) {
        const idx = gy * ECOSYSTEM_GRID_SIZE + gx;
        const elevNoise = prng.next();
        const moistNoise = prng.next();
        const dryNoise = prng.next();

        let elevation = clampFinite(
          0.12 + elevNoise * 0.55 + (gy < 5 || gy > 26 ? 0.15 : 0),
          0,
          1,
          0.2,
        );
        let tempC = clampFinite(
          this.physics.surfaceTempC - 16 + latNorm * 28 + (prng.next() - 0.5) * 6,
          -140,
          200,
          this.physics.surfaceTempC,
        );
        let seasonality = clampFinite(
          4 + (1 - latNorm) * 18 + prng.next() * 6,
          1,
          45,
          10,
        );
        let moisture = clampFinite(
          0.15 + moistNoise * 0.72 * clampFinite(this.physics.atmosphereDensity / 1.1, 0.4, 1.3, 1.0),
          0.02,
          0.98,
          0.45,
        );
        let drySummerRatio = clampFinite(
          0.22 + dryNoise * 0.56 + (latNorm - 0.5) * 0.25,
          0.05,
          0.95,
          0.5,
        );

        // Preserve Iran-Shahr's iconic geographical tapestry (Caspian lush north, Zagros peaks, central oasis/desert)
        if (this.isIranShahr) {
          if (gy <= 8) {
            // Northern Caspian / Alborz corridor
            moisture = clampFinite(0.62 + moistNoise * 0.3, 0.5, 0.95, 0.72);
            tempC = clampFinite(17 + moistNoise * 6, 10, 28, 20);
            elevation = clampFinite(0.1 + elevNoise * 0.45, 0.05, 0.65, 0.2);
            drySummerRatio = clampFinite(0.38 + dryNoise * 0.24, 0.2, 0.8, 0.5);
          } else if (gx <= 11 && gy > 8 && gy < 24) {
            // Western Zagros mountains
            elevation = clampFinite(0.42 + elevNoise * 0.45, 0.3, 0.92, 0.55);
            moisture = clampFinite(0.4 + moistNoise * 0.35, 0.3, 0.8, 0.52);
            drySummerRatio = clampFinite(0.16 + dryNoise * 0.22, 0.08, 0.45, 0.24);
          } else if (gx >= 13 && gx <= 24 && gy >= 12 && gy <= 23) {
            // Central plateau & Lut/Kavir arid belt
            moisture = clampFinite(0.08 + moistNoise * 0.28, 0.04, 0.42, 0.18);
            tempC = clampFinite(23 + moistNoise * 12, 16, 38, 27);
            drySummerRatio = clampFinite(0.18 + dryNoise * 0.25, 0.08, 0.55, 0.25);
          }
        }

        const isMagma =
          this.physics.surfaceTempC >= 70 &&
          this.physics.tectonicStability < 0.45 &&
          moisture < 0.42;

        const climateId = isMagma
          ? KOPPEN_CLIMATE_IDS.X_MAGMA
          : classifyKoppenClimate(
              tempC,
              seasonality,
              moisture,
              drySummerRatio,
              elevation,
              this.physics,
              this.axialTiltFactor,
            );

        this.cellTempC[idx] = tempC;
        this.cellSeasonalityC[idx] = seasonality;
        this.cellMoisture[idx] = moisture;
        this.cellDrySummerRatio[idx] = drySummerRatio;
        this.cellElevation[idx] = elevation;
        this.cellMagma[idx] = climateId === KOPPEN_CLIMATE_IDS.X_MAGMA ? 1 : 0;
        this.cellModified[idx] = 0;

        this.climateGrid[idx] = climateId;
        this.baselineClimateGrid[idx] = climateId;
        this.inertiaGrid[idx] = 0;
        this.fertilityGrid[idx] = getClimateProfile(climateId).soilFertilityCap * 0.78;
        this.migrationPressureGrid[idx] = 0;
        this.climateHistogram[climateId] += 1;
      }
    }

    this.recomputeAggregateSummaries();
    this.syncSensoryImmediately();
  }

  /**
   * Forces a specific cell's climate & moisture (useful for terraforming or deterministic scenarios).
   */
  public setCellClimateAndMoisture(
    gx: number,
    gy: number,
    climateId: KoppenClimateId,
    moisture: number,
    options?: { readonly isMagma?: boolean; readonly tempC?: number; readonly markAsBaseline?: boolean },
  ): void {
    const sx = Math.floor(clampFinite(gx, 0, ECOSYSTEM_GRID_SIZE - 1, 0));
    const sy = Math.floor(clampFinite(gy, 0, ECOSYSTEM_GRID_SIZE - 1, 0));
    const idx = sy * ECOSYSTEM_GRID_SIZE + sx;
    const safeId = sanitizeClimateId(climateId);
    const safeMoisture = clampFinite(moisture, 0, 1, 0.5);

    this.climateGrid[idx] = safeId;
    if (options?.markAsBaseline) {
      this.baselineClimateGrid[idx] = safeId;
    }
    this.cellMoisture[idx] = safeMoisture;
    if (options?.tempC !== undefined && Number.isFinite(options.tempC)) {
      this.cellTempC[idx] = clampFinite(options.tempC, -140, 200, 18);
    }
    this.cellMagma[idx] =
      options?.isMagma !== undefined
        ? options.isMagma
          ? 1
          : 0
        : safeId === KOPPEN_CLIMATE_IDS.X_MAGMA
          ? 1
          : 0;
    this.cellModified[idx] = options?.markAsBaseline ? 0 : 1;
    this.inertiaGrid[idx] = 0;
    this.fertilityGrid[idx] = getClimateProfile(safeId).soilFertilityCap * 0.75;
    this.recomputeAggregateSummaries();
  }

  /**
   * Applies terrain/terraforming cell updates (moisture, magma, slope) into the metabolism buffers.
   * Zero-allocation and safe against NaN/Infinity.
   */
  public applyTerrainCellInput(
    gx: number,
    gy: number,
    moisture: number,
    isMagma: boolean,
    slopeDeg = 10,
  ): void {
    const sx = Math.floor(clampFinite(gx, 0, ECOSYSTEM_GRID_SIZE - 1, 0));
    const sy = Math.floor(clampFinite(gy, 0, ECOSYSTEM_GRID_SIZE - 1, 0));
    const idx = sy * ECOSYSTEM_GRID_SIZE + sx;

    this.cellMoisture[idx] = clampFinite(moisture, 0, 1, this.cellMoisture[idx]);
    this.cellMagma[idx] = isMagma ? 1 : 0;
    const safeSlope = clampFinite(slopeDeg, 0, 90, 10);
    if (safeSlope > 42) {
      this.cellElevation[idx] = clampFinite(
        Math.max(this.cellElevation[idx], (safeSlope - 20) / 70),
        0,
        1,
        0.3,
      );
    }
    this.cellModified[idx] = 1;
  }

  /**
   * Records a survived planetary crisis into generational cultural memory.
   */
  public recordCrisisSurvived(): void {
    this.culturalMemory.survivedCrisesCount += 1;
    const dom = this.dominantClimateId;
    if (dom === KOPPEN_CLIMATE_IDS.X_MAGMA) {
      this.culturalMemory.volcanic_forging = clampFinite(
        this.culturalMemory.volcanic_forging + 0.08,
        0,
        1,
        0.2,
      );
    } else if (isAridClimate(dom)) {
      this.culturalMemory.desert_engineering = clampFinite(
        this.culturalMemory.desert_engineering + 0.08,
        0,
        1,
        0.2,
      );
    } else if (dom === KOPPEN_CLIMATE_IDS.X_ORIGIN_CRYSTAL) {
      this.culturalMemory.origin_mysticism = clampFinite(
        this.culturalMemory.origin_mysticism + 0.08,
        0,
        1,
        0.2,
      );
    } else if (dom >= 16 && dom <= 29 || dom === KOPPEN_CLIMATE_IDS.X_VOID_ICE) {
      this.culturalMemory.alpine_resilience = clampFinite(
        this.culturalMemory.alpine_resilience + 0.08,
        0,
        1,
        0.2,
      );
    } else {
      this.culturalMemory.maritime_trade = clampFinite(
        this.culturalMemory.maritime_trade + 0.06,
        0,
        1,
        0.2,
      );
    }
    this.updateDominantCulturalTendency();
  }

  /**
   * Zero-Allocation metabolism tick.
   * Updates magma/water reactions, soil fertility, inertia-damped climate transitions
   * with strict rate clamping, species migration pressure, cultural memory, and
   * smoothed sensory feedback signal.
   */
  public stepZeroAlloc(input: EcosystemStepInput): void {
    const dtSec = clampFinite(input?.dtSec, 0.05, 10, 1);
    const thermalTier: ThermalTier =
      input?.thermalTier === 'hot' || input?.thermalTier === 'warm' || input?.thermalTier === 'cool'
        ? input.thermalTier
        : 'cool';
    const threatLevel = clampFinite(input?.threatLevel, 0, 1, 0.1);
    const nesyanPresence = clampFinite(input?.nesyanAdaptationScore, 0, 1, 0);
    const economyHealth = clampFinite(input?.economyHealth, 0, 1, 0.5);
    const tradeCount = sanitizeNonNegativeInt(input?.tradeCount, 500, 0);
    const cityCount = Math.max(1, sanitizeNonNegativeInt(input?.cityCount, 500, 1));

    if (input?.physics) {
      this.physics = sanitizePhysicsProfile(input.physics);
    }
    if (input?.axialTiltFactor !== undefined && Number.isFinite(input.axialTiltFactor)) {
      this.axialTiltFactor = clampFinite(input.axialTiltFactor, 0.1, 1.0, this.axialTiltFactor);
    }

    this.stepCounter += 1;

    const thermalScale =
      thermalTier === 'hot' ? 0.25 : thermalTier === 'warm' ? 0.65 : 1.0;
    const maxShiftsPerTick =
      thermalTier === 'hot' ? 4 : thermalTier === 'warm' ? 8 : 16;
    const maxInertiaStep =
      thermalTier === 'hot'
        ? 0.1
        : thermalTier === 'warm'
          ? 0.2
          : MAX_INERTIA_STEP_PER_TICK;
    const maxSensoryStep =
      thermalTier === 'hot'
        ? 0.04
        : thermalTier === 'warm'
          ? 0.06
          : MAX_SENSORY_STEP_PER_TICK;

    const dtScale = dtSec * thermalScale;
    const cellStride = thermalTier === 'hot' ? 4 : 1;
    const startIdx = thermalTier === 'hot' ? this.stepCounter & 3 : 0;

    // Rate-clamp ambient planetary drift so Iran-Shahr & seeded worlds keep geographic identity
    const ambientDriftLimit = this.isIranShahr ? 96 : 224;
    let shiftsThisTick = 0;

    for (let idx = startIdx; idx < ECOSYSTEM_CELL_COUNT; idx += cellStride) {
      const currentId = this.climateGrid[idx];
      const profile = CLIMATE_PROFILES[currentId] ?? CLIMATE_PROFILES[KOPPEN_CLIMATE_IDS.Csa];
      const moisture = this.cellMoisture[idx];
      const isMagma = this.cellMagma[idx] === 1;

      // 1. Water + Magma cooling & basaltic soil enrichment
      if (isMagma && moisture >= 0.45) {
        this.fertilityGrid[idx] = clampFinite(
          this.fertilityGrid[idx] + 0.16 * dtScale,
          0,
          0.95,
          0.5,
        );
        this.cellTempC[idx] = clampFinite(
          this.cellTempC[idx] - 8.5 * dtScale,
          -140,
          200,
          22,
        );
        if (this.cellTempC[idx] < 58 && this.inertiaGrid[idx] >= 0.72) {
          this.cellMagma[idx] = 0;
        }
      } else if (isMagma) {
        this.fertilityGrid[idx] = clampFinite(
          this.fertilityGrid[idx] + (profile.soilFertilityCap - this.fertilityGrid[idx]) * 0.08 * dtScale,
          0.02,
          1,
          0.14,
        );
      } else if (moisture >= 0.35) {
        const targetFertility = clampFinite(
          profile.soilFertilityCap + (moisture - 0.35) * 0.18,
          0.05,
          1,
          profile.soilFertilityCap,
        );
        this.fertilityGrid[idx] = clampFinite(
          this.fertilityGrid[idx] + (targetFertility - this.fertilityGrid[idx]) * 0.12 * dtScale,
          0.02,
          1,
          0.5,
        );
      } else {
        this.fertilityGrid[idx] = clampFinite(
          this.fertilityGrid[idx] + (profile.soilFertilityCap - this.fertilityGrid[idx]) * 0.06 * dtScale,
          0.02,
          1,
          0.3,
        );
      }

      // 2. Ecological inertia + gradual stepped climate transition
      const targetId =
        this.cellMagma[idx] === 1 && moisture < 0.45
          ? KOPPEN_CLIMATE_IDS.X_MAGMA
          : classifyKoppenClimate(
              this.cellTempC[idx],
              this.cellSeasonalityC[idx],
              moisture,
              this.cellDrySummerRatio[idx],
              this.cellElevation[idx],
              this.physics,
              this.axialTiltFactor,
            );

      if (targetId !== currentId) {
        const allowAmbientTransition =
          this.cellModified[idx] === 1 || this.changedCellCount < ambientDriftLimit;

        if (allowAmbientTransition) {
          const stepInertia = clampFinite(0.25 * dtScale, 0.01, maxInertiaStep, 0.1);
          const nextInertia = clampFinite(this.inertiaGrid[idx] + stepInertia, 0, 1, 0);
          this.inertiaGrid[idx] = nextInertia;

          if (nextInertia >= 1.0 && shiftsThisTick < maxShiftsPerTick) {
            const nextId = resolveEcologicalStep(
              currentId,
              targetId,
              moisture,
              this.cellTempC[idx],
            );
            this.climateGrid[idx] = nextId;
            this.inertiaGrid[idx] = 0;
            shiftsThisTick += 1;
            if (nextId !== KOPPEN_CLIMATE_IDS.X_MAGMA) {
              this.cellMagma[idx] = 0;
            }
          }
        }
      } else {
        this.inertiaGrid[idx] = clampFinite(
          this.inertiaGrid[idx] - 0.12 * dtScale,
          0,
          1,
          0,
        );
      }

      // 3. Species migration pressure (local stress vs 4-neighbor habitability)
      const gx = idx & 31;
      const gy = idx >> 5;
      const selfSuitability =
        profile.habitabilityMultiplier *
        (0.4 + 0.6 * this.fertilityGrid[idx]) *
        (this.cellMagma[idx] === 1 ? 0.1 : 1.0);

      let maxNeighborSuitability = selfSuitability;
      if (gx > 0) {
        const nIdx = idx - 1;
        const np = CLIMATE_PROFILES[this.climateGrid[nIdx]];
        const ns = np.habitabilityMultiplier * (0.4 + 0.6 * this.fertilityGrid[nIdx]);
        if (ns > maxNeighborSuitability) maxNeighborSuitability = ns;
      }
      if (gx < ECOSYSTEM_GRID_SIZE - 1) {
        const nIdx = idx + 1;
        const np = CLIMATE_PROFILES[this.climateGrid[nIdx]];
        const ns = np.habitabilityMultiplier * (0.4 + 0.6 * this.fertilityGrid[nIdx]);
        if (ns > maxNeighborSuitability) maxNeighborSuitability = ns;
      }
      if (gy > 0) {
        const nIdx = idx - ECOSYSTEM_GRID_SIZE;
        const np = CLIMATE_PROFILES[this.climateGrid[nIdx]];
        const ns = np.habitabilityMultiplier * (0.4 + 0.6 * this.fertilityGrid[nIdx]);
        if (ns > maxNeighborSuitability) maxNeighborSuitability = ns;
      }
      if (gy < ECOSYSTEM_GRID_SIZE - 1) {
        const nIdx = idx + ECOSYSTEM_GRID_SIZE;
        const np = CLIMATE_PROFILES[this.climateGrid[nIdx]];
        const ns = np.habitabilityMultiplier * (0.4 + 0.6 * this.fertilityGrid[nIdx]);
        if (ns > maxNeighborSuitability) maxNeighborSuitability = ns;
      }

      const rawPressure =
        maxNeighborSuitability > selfSuitability
          ? (maxNeighborSuitability - selfSuitability) * 0.85 + (this.cellMagma[idx] === 1 ? 0.35 : 0)
          : (1 - selfSuitability) * 0.25;
      this.migrationPressureGrid[idx] = clampFinite(
        this.migrationPressureGrid[idx] * 0.7 + rawPressure * 0.3,
        0,
        1,
        0,
      );
    }

    // 4. Recompute histogram, dominant climate, and aggregate metrics (Zero-Alloc)
    this.recomputeAggregateSummaries();

    // 5. Update generational cultural memory
    this.updateCulturalMemoryZeroAlloc(dtScale, tradeCount, cityCount, nesyanPresence);

    // 6. Update smoothed sensory signal (no audio jumps or shader flicker)
    this.updateSensorySignalZeroAlloc(
      threatLevel,
      nesyanPresence,
      economyHealth,
      maxSensoryStep,
    );
  }

  /**
   * Recommends building/job reason keys influenced by generational cultural memory & climate.
   */
  public getCultureAlignedProposalHints(): {
    readonly buildingReasonKey: string;
    readonly jobNeedKey: string;
  } {
    const dominantCulture = this.culturalMemory.dominantTendency;
    const domClimate = this.dominantClimateId;

    if (domClimate === KOPPEN_CLIMATE_IDS.X_MAGMA || dominantCulture === 'volcanic_forging') {
      return {
        buildingReasonKey: 'reason_thermal_shielding',
        jobNeedKey: 'need_magma_climate',
      };
    }
    if (dominantCulture === 'desert_engineering' || isAridClimate(domClimate)) {
      return {
        buildingReasonKey: 'reason_thermal_shielding',
        jobNeedKey: 'need_high_humidity_fluid',
      };
    }
    if (dominantCulture === 'origin_mysticism' || domClimate === KOPPEN_CLIMATE_IDS.X_ORIGIN_CRYSTAL) {
      return {
        buildingReasonKey: 'reason_city_organic_growth',
        jobNeedKey: 'need_dense_origin_energy',
      };
    }
    if (dominantCulture === 'alpine_resilience') {
      return {
        buildingReasonKey: 'reason_seismic_reinforcement',
        jobNeedKey: 'need_tectonic_instability',
      };
    }
    return {
      buildingReasonKey: 'reason_trade_revitalization',
      jobNeedKey: 'need_high_humidity_fluid',
    };
  }

  /**
   * Exports strictly the compact save delta:
   * - `culturalMemory` (5 tendencies + counters)
   * - up to 32 `climateDeltaCells` (changed cells only; NEVER 1024-length arrays).
   */
  public exportCompactDelta(): CompactEcosystemDelta {
    const climateDeltaCells: ClimateDeltaCell[] = [];
    for (let i = 0; i < ECOSYSTEM_CELL_COUNT; i += 1) {
      if (this.climateGrid[i] !== this.baselineClimateGrid[i]) {
        climateDeltaCells.push({
          idx: i,
          climateId: this.climateGrid[i],
        });
        if (climateDeltaCells.length >= MAX_CLIMATE_DELTA_CELLS) {
          break;
        }
      }
    }

    return {
      culturalMemory: {
        desert_engineering: Math.round(this.culturalMemory.desert_engineering * 10000) / 10000,
        maritime_trade: Math.round(this.culturalMemory.maritime_trade * 10000) / 10000,
        alpine_resilience: Math.round(this.culturalMemory.alpine_resilience * 10000) / 10000,
        volcanic_forging: Math.round(this.culturalMemory.volcanic_forging * 10000) / 10000,
        origin_mysticism: Math.round(this.culturalMemory.origin_mysticism * 10000) / 10000,
        generationCount: this.culturalMemory.generationCount,
        survivedCrisesCount: this.culturalMemory.survivedCrisesCount,
        dominantTendency: this.culturalMemory.dominantTendency,
      },
      climateDeltaCells,
    };
  }

  /**
   * Restores compact delta (`culturalMemory` + up to 32 `climateDeltaCells`) safely onto baseline.
   */
  public importCompactDelta(delta?: Partial<CompactEcosystemDelta> | null): void {
    // Restore baseline grid first
    this.climateGrid.set(this.baselineClimateGrid);
    this.inertiaGrid.fill(0);
    this.cellModified.fill(0);

    if (delta?.culturalMemory && typeof delta.culturalMemory === 'object') {
      const cm = delta.culturalMemory;
      this.culturalMemory.desert_engineering = clampFinite(cm.desert_engineering, 0, 1, 0.2);
      this.culturalMemory.maritime_trade = clampFinite(cm.maritime_trade, 0, 1, 0.2);
      this.culturalMemory.alpine_resilience = clampFinite(cm.alpine_resilience, 0, 1, 0.2);
      this.culturalMemory.volcanic_forging = clampFinite(cm.volcanic_forging, 0, 1, 0.15);
      this.culturalMemory.origin_mysticism = clampFinite(cm.origin_mysticism, 0, 1, 0.15);
      this.culturalMemory.generationCount = sanitizeNonNegativeInt(cm.generationCount, 1_000_000, 1);
      this.culturalMemory.survivedCrisesCount = sanitizeNonNegativeInt(cm.survivedCrisesCount, 1_000_000, 0);
      this.updateDominantCulturalTendency();
    }

    if (Array.isArray(delta?.climateDeltaCells)) {
      const limit = Math.min(MAX_CLIMATE_DELTA_CELLS, delta.climateDeltaCells.length);
      for (let i = 0; i < limit; i += 1) {
        const entry = delta.climateDeltaCells[i];
        if (!entry || typeof entry !== 'object') continue;
        const idx = sanitizeNonNegativeInt(entry.idx, ECOSYSTEM_CELL_COUNT - 1, -1);
        if (idx < 0 || idx >= ECOSYSTEM_CELL_COUNT) continue;
        const cid = sanitizeClimateId(entry.climateId, this.baselineClimateGrid[idx]);
        this.climateGrid[idx] = cid;
        this.cellModified[idx] = 1;
        this.cellMagma[idx] = cid === KOPPEN_CLIMATE_IDS.X_MAGMA ? 1 : 0;
        this.fertilityGrid[idx] = getClimateProfile(cid).soilFertilityCap * 0.78;
      }
    }

    this.recomputeAggregateSummaries();
    this.syncSensoryImmediately();
  }

  private recomputeAggregateSummaries(): void {
    this.climateHistogram.fill(0);
    let changed = 0;
    let fertSum = 0;
    let migSum = 0;

    for (let i = 0; i < ECOSYSTEM_CELL_COUNT; i += 1) {
      const cid = this.climateGrid[i];
      this.climateHistogram[cid] += 1;
      if (cid !== this.baselineClimateGrid[i]) {
        changed += 1;
      }
      fertSum += this.fertilityGrid[i];
      migSum += this.migrationPressureGrid[i];
    }

    let bestId: KoppenClimateId = 0;
    let bestCount = -1;
    let bestHabitableId: KoppenClimateId = 0;
    let bestHabitableScore = -1;

    for (let cid = 0; cid < KOPPEN_CLIMATE_COUNT; cid += 1) {
      const count = this.climateHistogram[cid];
      if (count > bestCount) {
        bestCount = count;
        bestId = cid;
      }
      if (count > 0) {
        const hab = CLIMATE_PROFILES[cid].habitabilityMultiplier;
        if (hab > bestHabitableScore) {
          bestHabitableScore = hab;
          bestHabitableId = cid;
        }
      }
    }

    this.dominantClimateId = bestId;
    this.changedCellCount = changed;
    this.biomeShiftRatio = clampFinite(changed / ECOSYSTEM_CELL_COUNT, 0, 1, 0);
    this.meanFertility = clampFinite(fertSum / ECOSYSTEM_CELL_COUNT, 0, 1, 0.5);
    this.meanMigrationPressure = clampFinite(migSum / ECOSYSTEM_CELL_COUNT, 0, 1, 0);
    this.preferredMigrationClimateId = bestHabitableId;
  }

  private updateCulturalMemoryZeroAlloc(
    dtScale: number,
    tradeCount: number,
    cityCount: number,
    nesyanPresence: number,
  ): void {
    const aridCount =
      this.climateHistogram[KOPPEN_CLIMATE_IDS.BWh] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.BWk] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.BSh] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.BSk];
    const humidTradeCount =
      this.climateHistogram[KOPPEN_CLIMATE_IDS.Af] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.Am] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.Aw] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.Csa] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.Csb] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.Cfa] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.Cfb];
    const alpineCount =
      this.climateHistogram[KOPPEN_CLIMATE_IDS.Dsc] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.Dsd] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.Dwc] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.Dwd] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.Dfc] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.Dfd] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.ET] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.EF] +
      this.climateHistogram[KOPPEN_CLIMATE_IDS.X_VOID_ICE];
    const magmaCount = this.climateHistogram[KOPPEN_CLIMATE_IDS.X_MAGMA];
    const crystalCount = this.climateHistogram[KOPPEN_CLIMATE_IDS.X_ORIGIN_CRYSTAL];

    const invTotal = 1 / ECOSYSTEM_CELL_COUNT;
    const tradeRatio = clampFinite(tradeCount / Math.max(1, cityCount * 2), 0, 1, 0);
    const originRatio = clampFinite((this.physics.originEnergyDensity - 0.5) / 1.8, 0, 1, 0.3);

    const targetDesert = clampFinite(aridCount * invTotal * 1.15, 0.05, 1, 0.2);
    const targetMaritime = clampFinite(
      humidTradeCount * invTotal * 0.9 + tradeRatio * 0.35,
      0.05,
      1,
      0.2,
    );
    const targetAlpine = clampFinite(
      alpineCount * invTotal * 1.2 + (1 - this.physics.tectonicStability) * 0.15,
      0.05,
      1,
      0.2,
    );
    const targetVolcanic = clampFinite(
      magmaCount * invTotal * 1.25 + (this.physics.surfaceTempC > 55 ? 0.25 : 0),
      0.05,
      1,
      0.15,
    );
    const targetOrigin = clampFinite(
      crystalCount * invTotal * 1.2 + originRatio * 0.55 + nesyanPresence * 0.25,
      0.05,
      1,
      0.15,
    );

    const alpha = clampFinite(0.035 * dtScale, 0.004, 0.08, 0.03);
    const inv = 1 - alpha;

    this.culturalMemory.desert_engineering = clampFinite(
      this.culturalMemory.desert_engineering * inv + targetDesert * alpha,
      0,
      1,
      0.2,
    );
    this.culturalMemory.maritime_trade = clampFinite(
      this.culturalMemory.maritime_trade * inv + targetMaritime * alpha,
      0,
      1,
      0.2,
    );
    this.culturalMemory.alpine_resilience = clampFinite(
      this.culturalMemory.alpine_resilience * inv + targetAlpine * alpha,
      0,
      1,
      0.2,
    );
    this.culturalMemory.volcanic_forging = clampFinite(
      this.culturalMemory.volcanic_forging * inv + targetVolcanic * alpha,
      0,
      1,
      0.15,
    );
    this.culturalMemory.origin_mysticism = clampFinite(
      this.culturalMemory.origin_mysticism * inv + targetOrigin * alpha,
      0,
      1,
      0.15,
    );

    if (this.stepCounter % 20 === 0) {
      this.culturalMemory.generationCount += 1;
    }

    this.updateDominantCulturalTendency();
  }

  private updateDominantCulturalTendency(): void {
    let bestKey: CulturalTendencyKey = CULTURAL_TENDENCY_KEYS[0];
    let bestVal = -1;
    for (let i = 0; i < CULTURAL_TENDENCY_KEYS.length; i += 1) {
      const k = CULTURAL_TENDENCY_KEYS[i];
      const v = this.culturalMemory[k];
      if (v > bestVal) {
        bestVal = v;
        bestKey = k;
      }
    }
    this.culturalMemory.dominantTendency = bestKey;
  }

  private updateSensorySignalZeroAlloc(
    threatLevel: number,
    nesyanPresence: number,
    economyHealth: number,
    maxStep: number,
  ): void {
    const profile = getClimateProfile(this.dominantClimateId);
    const targetTension = clampFinite(
      threatLevel * 0.6 + this.meanMigrationPressure * 0.25 + (1 - economyHealth) * 0.15,
      0,
      1,
      0.1,
    );
    const targetBlend = clampFinite(
      profile.atmosphereTintBlendMax * (0.75 + 0.25 * targetTension),
      0,
      MAX_ATMOSPHERE_TINT_BLEND,
      0.15,
    );

    this.sensorySignal.tensionLevel = smoothScalar(
      this.sensorySignal.tensionLevel,
      targetTension,
      0.22,
      maxStep,
      0,
      1,
    );
    this.sensorySignal.biomeShiftRatio = smoothScalar(
      this.sensorySignal.biomeShiftRatio,
      this.biomeShiftRatio,
      0.25,
      maxStep,
      0,
      1,
    );
    this.sensorySignal.nesyanPresence = smoothScalar(
      this.sensorySignal.nesyanPresence,
      nesyanPresence,
      0.22,
      maxStep,
      0,
      1,
    );
    this.sensorySignal.fogDensity = smoothScalar(
      this.sensorySignal.fogDensity,
      profile.fogDensity,
      0.2,
      maxStep,
      0,
      1,
    );
    this.sensorySignal.precipIntensity = smoothScalar(
      this.sensorySignal.precipIntensity,
      profile.precipIntensity,
      0.2,
      maxStep,
      0,
      1,
    );
    this.sensorySignal.atmosphereTintBlendWeight = smoothScalar(
      this.sensorySignal.atmosphereTintBlendWeight,
      targetBlend,
      0.2,
      maxStep,
      0,
      MAX_ATMOSPHERE_TINT_BLEND,
    );

    this.sensorySignal.dominantClimateId = this.dominantClimateId;
    this.sensorySignal.precipType = profile.precipType;
    this.sensorySignal.atmosphereTintHex = profile.atmosphereTintHex;
    this.sensorySignal.audioAmbienceKey = profile.audioAmbienceKey;
  }

  private syncSensoryImmediately(): void {
    const profile = getClimateProfile(this.dominantClimateId);
    this.sensorySignal.dominantClimateId = this.dominantClimateId;
    this.sensorySignal.biomeShiftRatio = this.biomeShiftRatio;
    this.sensorySignal.fogDensity = profile.fogDensity;
    this.sensorySignal.precipType = profile.precipType;
    this.sensorySignal.precipIntensity = profile.precipIntensity;
    this.sensorySignal.atmosphereTintHex = profile.atmosphereTintHex;
    this.sensorySignal.atmosphereTintBlendWeight = clampFinite(
      profile.atmosphereTintBlendMax * 0.8,
      0,
      MAX_ATMOSPHERE_TINT_BLEND,
      0.15,
    );
    this.sensorySignal.audioAmbienceKey = profile.audioAmbienceKey;
  }
}
