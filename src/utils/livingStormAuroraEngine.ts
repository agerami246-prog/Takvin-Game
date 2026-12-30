import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingAtmosphereState } from './livingAtmosphereLightingEngine';
import type { LivingSnowAccumulationState } from './livingSnowAccumulationEngine';
import type { LivingGeothermalVentsState } from './livingGeothermalVentsEngine';
import type { LivingAeolianWindState } from './livingAeolianWindEngine';
import type { LivingWeatherCloudsState } from './livingWeatherCloudsEngine';
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
} from './livingTerrainStorageEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_STORM_AURORA_SCHEMA_VERSION = 2 as const;

export const MAX_LIVING_LIGHTNING_BOLTS = 16;
export const MAX_LIVING_STRIKE_RINGS = 16;
export const MAX_LIVING_AURORA_CURTAINS = 18;
export const MAX_STORM_AURORA_DELTA_SEC = 0.25;

export const DEFAULT_CHARGE_BUILD_RATE = 0.28;
export const DEFAULT_STRIKE_THRESHOLD = 0.64;
export const DEFAULT_AURORA_ALTITUDE_BASE = 7.4;
export const DEFAULT_AURORA_SPRING_STIFFNESS = 14;
export const DEFAULT_AURORA_SPRING_DAMPING = 5.2;

export interface LivingStormAuroraState {
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly boltCapacity: number;
  readonly ringCapacity: number;
  readonly auroraCapacity: number;

  stormCharge01: Float32Array;
  nextStormCharge01: Float32Array;
  fulguriteCrust01: Float32Array;
  auroraGlow01: Float32Array;

  auroraScale: Float32Array;
  auroraVelocity: Float32Array;

  boltX: Float32Array;
  boltTopY: Float32Array;
  boltGroundY: Float32Array;
  boltZ: Float32Array;
  boltTiltX: Float32Array;
  boltTiltZ: Float32Array;
  boltLife01: Float32Array;
  boltIntensity01: Float32Array;
  boltSeed: Float32Array;
  activeBoltCount: number;

  ringX: Float32Array;
  ringY: Float32Array;
  ringZ: Float32Array;
  ringLife01: Float32Array;
  ringIntensity01: Float32Array;
  ringSeed: Float32Array;
  activeRingCount: number;

  auroraCellX: Int32Array;
  auroraCellZ: Int32Array;
  auroraAltitude: Float32Array;
  auroraEnergy01: Float32Array;
  auroraHeadingRad: Float32Array;
  auroraPhase: Float32Array;
  activeAuroraCount: number;

  enabled: boolean;
  auroraSurgeBoost01: number;
  stormBoost01: number;
  flashIntensity01: number;
  flashWorldX: number;
  flashWorldY: number;
  flashWorldZ: number;
  autoStrikeCooldownSec: number;
  peakCharge01: number;
  peakAurora01: number;
  chargedCellCount: number;
  fulguriteCellCount: number;
  auroraCellCount: number;
  totalLightningStrikes: number;
  totalAuroraSurges: number;
  elapsedSimTime: number;
  tick: number;
}

export interface CreateLivingStormAuroraOptions {
  enabled?: boolean;
  seedEffects?: boolean;
  atmosphere?: LivingAtmosphereState | null;
  weather?: LivingWeatherCloudsState | null;
  aeolian?: LivingAeolianWindState | null;
  geothermal?: LivingGeothermalVentsState | null;
  snow?: LivingSnowAccumulationState | null;
}

export interface StepLivingStormAuroraOptions {
  atmosphere?: LivingAtmosphereState | null;
  weather?: LivingWeatherCloudsState | null;
  aeolian?: LivingAeolianWindState | null;
  geothermal?: LivingGeothermalVentsState | null;
  snow?: LivingSnowAccumulationState | null;
  chargeBuildRate?: number;
  strikeThreshold?: number;
  auroraAltitudeBase?: number;
  springStiffness?: number;
  springDamping?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
}

export interface WriteStormAuroraMatricesOptions {
  prefersReducedMotion?: boolean;
  curtainShimmerAmplitude?: number;
}

export interface ApplyStormAuroraToTerrainColorsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  stormAurora: LivingStormAuroraState;
  fulguriteRgb?: readonly [number, number, number];
  auroraReflectionRgb?: readonly [number, number, number];
}

export interface LivingStormAuroraSummary {
  enabled: boolean;
  activeBoltCount: number;
  activeRingCount: number;
  activeAuroraCount: number;
  peakChargePercent: number;
  auroraIntensityPercent: number;
  fulguriteCellCount: number;
  totalLightningStrikes: number;
  totalAuroraSurges: number;
  isAuroraVisible: boolean;
  isStormCharged: boolean;
  flashIntensity01: number;
  statusFa: string;
}

export interface LivingStormAuroraSnapshot {
  schemaVersion: 2;
  width: number;
  height: number;
  enabled: boolean;
  stormChargeB64: string;
  fulguriteCrustB64: string;
  auroraGlowB64: string;
  auroraSurgeBoost01: number;
  totalLightningStrikes: number;
  totalAuroraSurges: number;
}

const DEFAULT_FULGURITE_RGB: readonly [number, number, number] = [0.28, 0.24, 0.31];
const DEFAULT_AURORA_REFLECTION_RGB: readonly [number, number, number] = [0.22, 0.86, 0.68];

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function clampRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitizePositive(value: unknown, fallback: number, max = 120): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.min(max, value);
}

function resolveSafeCellSize(grid: LivingTerrainGrid): number {
  return typeof grid.cellSize === 'number' && Number.isFinite(grid.cellSize) && grid.cellSize > 0
    ? grid.cellSize
    : 1.15;
}

function deterministicCellHash01(x: number, z: number, salt: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return (h & 0x00ffffff) / 0x01000000;
}

function spawnStrikeAtCell(
  grid: LivingTerrainGrid,
  state: LivingStormAuroraState,
  cellX: number,
  cellZ: number,
  intensity01: number,
  snow: LivingSnowAccumulationState | null,
  weather: LivingWeatherCloudsState | null,
  reducedMotion: boolean,
): boolean {
  const width = state.width;
  const height = state.height;
  if (cellX < 1 || cellZ < 1 || cellX >= width - 1 || cellZ >= height - 1) {
    return false;
  }

  const idx = cellZ * width + cellX;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;
  const groundY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
  const topY = Math.max(groundY + 4.4, DEFAULT_AURORA_ALTITUDE_BASE - 1.2);
  const worldX = cellX * cellSize - halfSpanX;
  const worldZ = cellZ * cellSize - halfSpanZ;
  const safeIntensity = clampRange(intensity01, 0.35, 1.0);
  const seed = deterministicCellHash01(cellX, cellZ, 3001 + state.totalLightningStrikes * 97);

  // Shift into slot 0..capacity-1 (overwrite oldest slot when full, zero allocations)
  const boltIdx =
    state.activeBoltCount < state.boltCapacity
      ? state.activeBoltCount
      : state.totalLightningStrikes % state.boltCapacity;
  if (state.activeBoltCount < state.boltCapacity) {
    state.activeBoltCount += 1;
  }

  state.boltX[boltIdx] = worldX;
  state.boltTopY[boltIdx] = topY;
  state.boltGroundY[boltIdx] = groundY;
  state.boltZ[boltIdx] = worldZ;
  state.boltTiltX[boltIdx] = (seed - 0.5) * 0.36;
  state.boltTiltZ[boltIdx] = (deterministicCellHash01(cellX, cellZ, 4019) - 0.5) * 0.36;
  state.boltLife01[boltIdx] = 1.0;
  state.boltIntensity01[boltIdx] = safeIntensity;
  state.boltSeed[boltIdx] = seed * Math.PI * 2;

  const ringIdx =
    state.activeRingCount < state.ringCapacity
      ? state.activeRingCount
      : state.totalLightningStrikes % state.ringCapacity;
  if (state.activeRingCount < state.ringCapacity) {
    state.activeRingCount += 1;
  }

  state.ringX[ringIdx] = worldX;
  state.ringY[ringIdx] = groundY + 0.045;
  state.ringZ[ringIdx] = worldZ;
  state.ringLife01[ringIdx] = 1.0;
  state.ringIntensity01[ringIdx] = safeIntensity;
  state.ringSeed[ringIdx] = seed * Math.PI * 2;

  // Deposit fulgurite glass / mineralized scorch pocket around strike center
  for (let oz = -1; oz <= 1; oz += 1) {
    for (let ox = -1; ox <= 1; ox += 1) {
      const nx = cellX + ox;
      const nz = cellZ + oz;
      if (nx < 0 || nz < 0 || nx >= width || nz >= height) continue;
      const nIdx = nz * width + nx;
      const falloff = ox === 0 && oz === 0 ? 1.0 : ox === 0 || oz === 0 ? 0.52 : 0.28;
      state.fulguriteCrust01[nIdx] = clamp01(
        state.fulguriteCrust01[nIdx] + safeIntensity * falloff * 0.65,
      );
      state.stormCharge01[nIdx] = Math.max(0, state.stormCharge01[nIdx] * (1 - 0.72 * falloff));
    }
  }

  // Local convective feedback into snowmelt and cloud updraft
  if (snow && snow.snowDepth.length >= state.cellCount) {
    snow.snowDepth[idx] = Math.max(0, snow.snowDepth[idx] - safeIntensity * 0.14);
  }
  if (weather) {
    weather.stormBoost01 = clamp01(weather.stormBoost01 + safeIntensity * 0.08);
  }

  state.flashWorldX = worldX;
  state.flashWorldY = groundY + 2.6;
  state.flashWorldZ = worldZ;
  state.flashIntensity01 = reducedMotion ? 0 : safeIntensity;
  state.totalLightningStrikes += 1;
  return true;
}

function rebuildAuroraCurtainPool(
  grid: LivingTerrainGrid,
  state: LivingStormAuroraState,
  aeolian: LivingAeolianWindState | null,
  dt: number,
  altitudeBase: number,
  stiffness: number,
  damping: number,
  reducedMotion: boolean,
): void {
  const width = state.width;
  const height = state.height;
  const windVxArr = aeolian && aeolian.windVx.length >= state.cellCount ? aeolian.windVx : null;
  const windVzArr = aeolian && aeolian.windVz.length >= state.cellCount ? aeolian.windVz : null;

  let activeCurtains = 0;
  let chargedCells = 0;
  let fulguriteCells = 0;
  let auroraCells = 0;
  let peakCharge = 0;
  let peakAurora = 0;

  for (let z = 1; z < height - 1; z += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      const charge = clamp01(state.stormCharge01[idx]);
      const fulgurite = clamp01(state.fulguriteCrust01[idx]);
      const aurora = clamp01(state.auroraGlow01[idx]);

      if (charge > peakCharge) peakCharge = charge;
      if (aurora > peakAurora) peakAurora = aurora;
      if (charge >= 0.25) chargedCells += 1;
      if (fulgurite >= 0.08) fulguriteCells += 1;
      if (aurora >= 0.14) auroraCells += 1;

      const targetScale = aurora >= 0.16 ? clampRange(0.45 + aurora * 0.85, 0.35, 1.3) : 0;
      if (reducedMotion) {
        state.auroraScale[idx] = targetScale;
        state.auroraVelocity[idx] = 0;
      } else {
        const accel =
          (targetScale - state.auroraScale[idx]) * stiffness - state.auroraVelocity[idx] * damping;
        state.auroraVelocity[idx] += accel * dt;
        state.auroraScale[idx] = clampRange(
          state.auroraScale[idx] + state.auroraVelocity[idx] * dt,
          0,
          1.38,
        );
      }

      const siteHash = deterministicCellHash01(x, z, 727);
      const isCurtainAnchor =
        state.enabled &&
        state.auroraScale[idx] > 0.12 &&
        ((x + z) % 2 === 0 || aurora >= 0.55) &&
        siteHash >= 0.42;

      if (isCurtainAnchor && activeCurtains < state.auroraCapacity) {
        const h = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
        const vx = windVxArr && Number.isFinite(windVxArr[idx]) ? windVxArr[idx] : 0.45;
        const vz = windVzArr && Number.isFinite(windVzArr[idx]) ? windVzArr[idx] : 0.18;

        state.auroraCellX[activeCurtains] = x;
        state.auroraCellZ[activeCurtains] = z;
        state.auroraAltitude[activeCurtains] =
          Math.max(h + 4.0, altitudeBase + h * 0.25) +
          deterministicCellHash01(x, z, 887) * 1.4;
        state.auroraEnergy01[activeCurtains] = aurora;
        state.auroraHeadingRad[activeCurtains] =
          Math.atan2(vz, vx) + (deterministicCellHash01(x, z, 953) - 0.5) * 0.55;
        state.auroraPhase[activeCurtains] =
          deterministicCellHash01(x, z, 1061) * Math.PI * 2;
        activeCurtains += 1;
      }
    }
  }

  state.activeAuroraCount = activeCurtains;
  state.chargedCellCount = chargedCells;
  state.fulguriteCellCount = fulguriteCells;
  state.auroraCellCount = auroraCells;
  state.peakCharge01 = peakCharge;
  state.peakAurora01 = peakAurora;
}

function seedInitialStormAurora(
  grid: LivingTerrainGrid,
  state: LivingStormAuroraState,
  atmosphere: LivingAtmosphereState | null,
  weather: LivingWeatherCloudsState | null,
): void {
  const width = state.width;
  const height = state.height;
  const hSpan = Math.max(1, grid.maxHeight - grid.minHeight);

  const snowNight01 =
    atmosphere && Number.isFinite(atmosphere.snowIntensity01)
      ? clamp01(atmosphere.snowIntensity01)
      : 0;
  const twilight01 =
    atmosphere && Number.isFinite(atmosphere.fireflyGlow01)
      ? clamp01(atmosphere.fireflyGlow01)
      : 0;

  const baseAurora = Math.max(0.24, snowNight01 * 0.85, twilight01 * 0.42);
  const cloudArr = weather && weather.cloudMass01.length >= state.cellCount ? weather.cloudMass01 : null;

  for (let z = 1; z < height - 1; z += 1) {
    const northWeight = clamp01(1 - z / Math.max(1, height * 0.72));
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      const h = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
      const elev01 = clamp01((h - grid.minHeight) / hSpan);
      const cloud = cloudArr ? clamp01(cloudArr[idx]) : 0.25;
      const hash = deterministicCellHash01(x, z, 1307);

      state.stormCharge01[idx] = clamp01(cloud * 0.42 + elev01 * 0.28 + (hash > 0.6 ? 0.14 : 0));

      const ribbonBand = Math.max(0, 1 - Math.abs(z - height * 0.26) / Math.max(2, height * 0.28));
      const auroraVal = clamp01(baseAurora * (0.45 * northWeight + 0.65 * ribbonBand + elev01 * 0.22));
      if (auroraVal > 0.14) {
        state.auroraGlow01[idx] = auroraVal;
        state.auroraScale[idx] = clampRange(0.45 + auroraVal * 0.8, 0.35, 1.25);
      }
    }
  }
}

export function createLivingStormAuroraState(
  grid: LivingTerrainGrid,
  options?: CreateLivingStormAuroraOptions,
): LivingStormAuroraState {
  const width = Math.max(2, grid?.width | 0);
  const height = Math.max(2, grid?.height | 0);
  const cellCount = width * height;

  const state: LivingStormAuroraState = {
    width,
    height,
    cellCount,
    boltCapacity: MAX_LIVING_LIGHTNING_BOLTS,
    ringCapacity: MAX_LIVING_STRIKE_RINGS,
    auroraCapacity: MAX_LIVING_AURORA_CURTAINS,

    stormCharge01: new Float32Array(cellCount),
    nextStormCharge01: new Float32Array(cellCount),
    fulguriteCrust01: new Float32Array(cellCount),
    auroraGlow01: new Float32Array(cellCount),

    auroraScale: new Float32Array(cellCount),
    auroraVelocity: new Float32Array(cellCount),

    boltX: new Float32Array(MAX_LIVING_LIGHTNING_BOLTS),
    boltTopY: new Float32Array(MAX_LIVING_LIGHTNING_BOLTS),
    boltGroundY: new Float32Array(MAX_LIVING_LIGHTNING_BOLTS),
    boltZ: new Float32Array(MAX_LIVING_LIGHTNING_BOLTS),
    boltTiltX: new Float32Array(MAX_LIVING_LIGHTNING_BOLTS),
    boltTiltZ: new Float32Array(MAX_LIVING_LIGHTNING_BOLTS),
    boltLife01: new Float32Array(MAX_LIVING_LIGHTNING_BOLTS),
    boltIntensity01: new Float32Array(MAX_LIVING_LIGHTNING_BOLTS),
    boltSeed: new Float32Array(MAX_LIVING_LIGHTNING_BOLTS),
    activeBoltCount: 0,

    ringX: new Float32Array(MAX_LIVING_STRIKE_RINGS),
    ringY: new Float32Array(MAX_LIVING_STRIKE_RINGS),
    ringZ: new Float32Array(MAX_LIVING_STRIKE_RINGS),
    ringLife01: new Float32Array(MAX_LIVING_STRIKE_RINGS),
    ringIntensity01: new Float32Array(MAX_LIVING_STRIKE_RINGS),
    ringSeed: new Float32Array(MAX_LIVING_STRIKE_RINGS),
    activeRingCount: 0,

    auroraCellX: new Int32Array(MAX_LIVING_AURORA_CURTAINS),
    auroraCellZ: new Int32Array(MAX_LIVING_AURORA_CURTAINS),
    auroraAltitude: new Float32Array(MAX_LIVING_AURORA_CURTAINS),
    auroraEnergy01: new Float32Array(MAX_LIVING_AURORA_CURTAINS),
    auroraHeadingRad: new Float32Array(MAX_LIVING_AURORA_CURTAINS),
    auroraPhase: new Float32Array(MAX_LIVING_AURORA_CURTAINS),
    activeAuroraCount: 0,

    enabled: options?.enabled !== false,
    auroraSurgeBoost01: 0,
    stormBoost01: 0,
    flashIntensity01: 0,
    flashWorldX: 0,
    flashWorldY: 6,
    flashWorldZ: 0,
    autoStrikeCooldownSec: 1.4,
    peakCharge01: 0,
    peakAurora01: 0,
    chargedCellCount: 0,
    fulguriteCellCount: 0,
    auroraCellCount: 0,
    totalLightningStrikes: 0,
    totalAuroraSurges: 0,
    elapsedSimTime: 0,
    tick: 0,
  };

  if (options?.seedEffects !== false) {
    seedInitialStormAurora(
      grid,
      state,
      options?.atmosphere ?? null,
      options?.weather ?? null,
    );
  }

  rebuildAuroraCurtainPool(
    grid,
    state,
    options?.aeolian ?? null,
    0.05,
    DEFAULT_AURORA_ALTITUDE_BASE,
    DEFAULT_AURORA_SPRING_STIFFNESS,
    DEFAULT_AURORA_SPRING_DAMPING,
    true,
  );

  return state;
}

export function setLivingStormAuroraEnabled(
  state: LivingStormAuroraState | null,
  enabled: boolean,
): boolean {
  if (!state) return false;
  state.enabled = Boolean(enabled);
  if (!state.enabled) {
    state.activeBoltCount = 0;
    state.activeRingCount = 0;
    state.activeAuroraCount = 0;
    state.flashIntensity01 = 0;
  }
  state.tick += 1;
  return state.enabled;
}

/**
 * Steps storm electrostatic charge accumulation from weather clouds & geothermal plumes,
 * triggers ridge lightning discharges with fulgurite mineralization, and evolves
 * wind-drifted polar aurora borealis curtains.
 * Strictly zero heap allocations per frame.
 */
export function stepLivingStormAurora(
  grid: LivingTerrainGrid,
  state: LivingStormAuroraState | null,
  deltaSec: number,
  options?: StepLivingStormAuroraOptions,
): boolean {
  if (
    !grid ||
    !state ||
    !Number.isFinite(deltaSec) ||
    deltaSec <= 0 ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return false;
  }

  const maxDelta = sanitizePositive(options?.maxDeltaSec, MAX_STORM_AURORA_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDelta);
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const stiffness = sanitizePositive(
    options?.springStiffness,
    DEFAULT_AURORA_SPRING_STIFFNESS,
    120,
  );
  const damping = sanitizePositive(options?.springDamping, DEFAULT_AURORA_SPRING_DAMPING, 40);
  const altitudeBase = sanitizePositive(
    options?.auroraAltitudeBase,
    DEFAULT_AURORA_ALTITUDE_BASE,
    24,
  );

  const atmosphere = options?.atmosphere ?? null;
  const weather = options?.weather ?? null;
  const aeolian = options?.aeolian ?? null;
  const geothermal = options?.geothermal ?? null;
  const snow = options?.snow ?? null;

  if (!reducedMotion) {
    state.elapsedSimTime += dt;
  }

  // Decay active bolt/ring lifetimes and dynamic flash safely (no strobe in reduced motion)
  if (reducedMotion) {
    state.flashIntensity01 = 0;
  } else {
    state.flashIntensity01 = Math.max(0, state.flashIntensity01 - dt * 3.4);

    let writeBolt = 0;
    for (let i = 0; i < state.activeBoltCount; i += 1) {
      const nextLife = state.boltLife01[i] - dt * 1.95;
      if (nextLife > 0.02) {
        if (writeBolt !== i) {
          state.boltX[writeBolt] = state.boltX[i];
          state.boltTopY[writeBolt] = state.boltTopY[i];
          state.boltGroundY[writeBolt] = state.boltGroundY[i];
          state.boltZ[writeBolt] = state.boltZ[i];
          state.boltTiltX[writeBolt] = state.boltTiltX[i];
          state.boltTiltZ[writeBolt] = state.boltTiltZ[i];
          state.boltIntensity01[writeBolt] = state.boltIntensity01[i];
          state.boltSeed[writeBolt] = state.boltSeed[i];
        }
        state.boltLife01[writeBolt] = nextLife;
        writeBolt += 1;
      }
    }
    state.activeBoltCount = writeBolt;

    let writeRing = 0;
    for (let i = 0; i < state.activeRingCount; i += 1) {
      const nextLife = state.ringLife01[i] - dt * 0.95;
      if (nextLife > 0.02) {
        if (writeRing !== i) {
          state.ringX[writeRing] = state.ringX[i];
          state.ringY[writeRing] = state.ringY[i];
          state.ringZ[writeRing] = state.ringZ[i];
          state.ringIntensity01[writeRing] = state.ringIntensity01[i];
          state.ringSeed[writeRing] = state.ringSeed[i];
        }
        state.ringLife01[writeRing] = nextLife;
        writeRing += 1;
      }
    }
    state.activeRingCount = writeRing;
  }

  if (!state.enabled) {
    state.stormBoost01 = Math.max(0, state.stormBoost01 - dt * 0.7);
    state.auroraSurgeBoost01 = Math.max(0, state.auroraSurgeBoost01 - dt * 0.35);
    rebuildAuroraCurtainPool(
      grid,
      state,
      aeolian,
      dt,
      altitudeBase,
      stiffness,
      damping,
      reducedMotion,
    );
    state.tick += 1;
    return true;
  }

  const buildRate = sanitizePositive(options?.chargeBuildRate, DEFAULT_CHARGE_BUILD_RATE, 2);
  const strikeThreshold = clampRange(
    typeof options?.strikeThreshold === 'number' && Number.isFinite(options.strikeThreshold)
      ? options.strikeThreshold
      : DEFAULT_STRIKE_THRESHOLD,
    0.25,
    0.95,
  );

  const width = state.width;
  const height = state.height;
  const hSpan = Math.max(1, grid.maxHeight - grid.minHeight);

  const cloudArr =
    weather && weather.cloudMass01.length >= state.cellCount ? weather.cloudMass01 : null;
  const rainArr = weather && weather.rainRate01.length >= state.cellCount ? weather.rainRate01 : null;
  const heatArr =
    geothermal && geothermal.heatField01.length >= state.cellCount ? geothermal.heatField01 : null;
  const windArr =
    aeolian && aeolian.windSpeed01.length >= state.cellCount ? aeolian.windSpeed01 : null;

  const snowNight01 =
    atmosphere && Number.isFinite(atmosphere.snowIntensity01)
      ? clamp01(atmosphere.snowIntensity01)
      : 0;
  const twilight01 =
    atmosphere && Number.isFinite(atmosphere.fireflyGlow01)
      ? clamp01(atmosphere.fireflyGlow01)
      : 0;
  const weatherStorm01 =
    weather && Number.isFinite(weather.stormBoost01) ? clamp01(weather.stormBoost01) : 0;

  const ambientAuroraDrive = clampRange(
    Math.max(snowNight01 * 0.92, twilight01 * 0.45, state.auroraSurgeBoost01),
    0,
    1.15,
  );

  state.nextStormCharge01.fill(0);

  let bestStrikeX = -1;
  let bestStrikeZ = -1;
  let bestStrikeScore = -1;

  // Pass 1: Build electrostatic storm charge & polar aurora curtains
  for (let z = 1; z < height - 1; z += 1) {
    const northWeight = clamp01(1 - z / Math.max(1, height * 0.72));
    const ribbonBand = Math.max(0, 1 - Math.abs(z - height * 0.28) / Math.max(2, height * 0.3));
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      const h = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
      const elev01 = clamp01((h - grid.minHeight) / hSpan);

      const cloud = cloudArr ? clamp01(cloudArr[idx]) : 0.18;
      const rain = rainArr ? clamp01(rainArr[idx]) : 0.08;
      const heat = heatArr ? clamp01(heatArr[idx]) : 0;
      const wind = windArr ? clamp01(windArr[idx]) : 0.35;

      const chargeSource =
        (cloud * 0.55 +
          rain * 0.65 +
          heat * 0.28 +
          wind * 0.22 +
          elev01 * 0.22 +
          weatherStorm01 * 0.45 +
          state.stormBoost01 * 0.6) *
        buildRate *
        dt;

      const neighborAvg =
        (state.stormCharge01[idx - 1] +
          state.stormCharge01[idx + 1] +
          state.stormCharge01[idx - width] +
          state.stormCharge01[idx + width]) *
        0.25;

      const rawCharge = state.stormCharge01[idx] * 0.84 + neighborAvg * 0.16 + chargeSource;
      const nextCharge = clamp01(rawCharge - dt * 0.06);
      state.nextStormCharge01[idx] = nextCharge;

      // Ridge-preferred lightning targeting score
      const strikeScore =
        nextCharge * (0.68 + elev01 * 0.52) +
        deterministicCellHash01(x, z, 2111 + (state.tick & 31)) * 0.08;
      if (nextCharge >= strikeThreshold && strikeScore > bestStrikeScore) {
        bestStrikeScore = strikeScore;
        bestStrikeX = x;
        bestStrikeZ = z;
      }

      // Evolve polar aurora luminosity over high-latitude ridges and night skies
      const targetAurora = clamp01(
        ambientAuroraDrive *
          (0.38 * northWeight + 0.62 * ribbonBand + elev01 * 0.24 + state.auroraSurgeBoost01 * 0.35),
      );
      state.auroraGlow01[idx] = clamp01(
        state.auroraGlow01[idx] + (targetAurora - state.auroraGlow01[idx]) * Math.min(1, dt * 1.8),
      );

      // Gentle slow weathering of fulgurite crust over long cycles
      if (state.fulguriteCrust01[idx] > 0) {
        state.fulguriteCrust01[idx] = Math.max(0, state.fulguriteCrust01[idx] - dt * 0.008);
      }
    }
  }

  for (let i = 0; i < state.cellCount; i += 1) {
    state.stormCharge01[i] = state.nextStormCharge01[i];
  }

  if (!reducedMotion) {
    state.autoStrikeCooldownSec = Math.max(0, state.autoStrikeCooldownSec - dt);
    if (bestStrikeX >= 1 && bestStrikeZ >= 1 && state.autoStrikeCooldownSec <= 0) {
      const idx = bestStrikeZ * width + bestStrikeX;
      spawnStrikeAtCell(
        grid,
        state,
        bestStrikeX,
        bestStrikeZ,
        state.stormCharge01[idx],
        snow,
        weather,
        false,
      );
      state.autoStrikeCooldownSec = clampRange(2.4 - state.stormBoost01 * 1.3, 0.75, 2.8);
    }
  }

  state.stormBoost01 = Math.max(0, state.stormBoost01 - dt * 0.35);
  state.auroraSurgeBoost01 = Math.max(0, state.auroraSurgeBoost01 - dt * 0.12);

  rebuildAuroraCurtainPool(
    grid,
    state,
    aeolian,
    dt,
    altitudeBase,
    stiffness,
    damping,
    reducedMotion,
  );

  state.tick += 1;
  return true;
}

/**
 * Triggers a targeted lightning discharge over the highest ridge/storm-charged cell
 * while preserving the caller's `enabled` flag.
 */
export function triggerLightningStrikeBurst(
  grid: LivingTerrainGrid,
  state: LivingStormAuroraState | null,
  intensity01 = 0.94,
  options?: StepLivingStormAuroraOptions,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  const safeIntensity = clampRange(intensity01, 0.35, 1.0);
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const snow = options?.snow ?? null;
  const weather = options?.weather ?? null;
  const aeolian = options?.aeolian ?? null;

  state.stormBoost01 = Math.max(state.stormBoost01, safeIntensity);

  const width = state.width;
  const height = state.height;
  const hSpan = Math.max(1, grid.maxHeight - grid.minHeight);

  let targetX = Math.floor(width * 0.5);
  let targetZ = Math.floor(height * 0.5);
  let bestScore = -1;

  for (let z = 2; z < height - 2; z += 1) {
    for (let x = 2; x < width - 2; x += 1) {
      const idx = z * width + x;
      const h = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
      const elev01 = clamp01((h - grid.minHeight) / hSpan);
      const jitter = deterministicCellHash01(x, z, 3313 + state.totalLightningStrikes * 53) * 0.35;
      const score = elev01 * 0.65 + state.stormCharge01[idx] * 0.45 + jitter;
      state.stormCharge01[idx] = clamp01(state.stormCharge01[idx] + safeIntensity * (0.28 + elev01 * 0.3));
      if (score > bestScore) {
        bestScore = score;
        targetX = x;
        targetZ = z;
      }
    }
  }

  const spawned = spawnStrikeAtCell(
    grid,
    state,
    targetX,
    targetZ,
    safeIntensity,
    snow,
    weather,
    reducedMotion,
  );

  rebuildAuroraCurtainPool(
    grid,
    state,
    aeolian,
    0.05,
    sanitizePositive(options?.auroraAltitudeBase, DEFAULT_AURORA_ALTITUDE_BASE, 24),
    sanitizePositive(options?.springStiffness, DEFAULT_AURORA_SPRING_STIFFNESS, 120),
    sanitizePositive(options?.springDamping, DEFAULT_AURORA_SPRING_DAMPING, 40),
    true,
  );
  state.tick += 1;
  return spawned;
}

/**
 * Triggers a luminous geomagnetic aurora borealis surge across the northern ridges
 * while preserving the caller's `enabled` flag.
 */
export function triggerAuroraSurge(
  grid: LivingTerrainGrid,
  state: LivingStormAuroraState | null,
  intensity01 = 0.92,
  options?: StepLivingStormAuroraOptions,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  const safeIntensity = clampRange(intensity01, 0.3, 1.0);
  const wasEnabled = state.enabled;
  state.enabled = true;
  state.auroraSurgeBoost01 = Math.max(state.auroraSurgeBoost01, safeIntensity);
  state.totalAuroraSurges += 1;

  const width = state.width;
  const height = state.height;
  for (let z = 1; z < height - 1; z += 1) {
    const northWeight = clamp01(1 - z / Math.max(1, height * 0.78));
    const ribbonBand = Math.max(0, 1 - Math.abs(z - height * 0.28) / Math.max(2, height * 0.32));
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      const boost = safeIntensity * (0.42 * northWeight + 0.65 * ribbonBand);
      state.auroraGlow01[idx] = clamp01(Math.max(state.auroraGlow01[idx], boost));
      state.auroraScale[idx] = clampRange(0.5 + state.auroraGlow01[idx] * 0.8, 0.35, 1.28);
    }
  }

  rebuildAuroraCurtainPool(
    grid,
    state,
    options?.aeolian ?? null,
    0.05,
    sanitizePositive(options?.auroraAltitudeBase, DEFAULT_AURORA_ALTITUDE_BASE, 24),
    sanitizePositive(options?.springStiffness, DEFAULT_AURORA_SPRING_STIFFNESS, 120),
    sanitizePositive(options?.springDamping, DEFAULT_AURORA_SPRING_DAMPING, 40),
    true,
  );

  state.enabled = wasEnabled;
  if (!state.enabled) {
    state.activeAuroraCount = 0;
  }
  state.tick += 1;
  return true;
}

/**
 * Resets storm charge, lightning bolts, strike rings & fulgurite scorch marks cleanly
 * back to calm baseline without altering terrain heights.
 */
export function resetLivingStormAurora(
  grid: LivingTerrainGrid,
  state: LivingStormAuroraState | null,
  options?: CreateLivingStormAuroraOptions,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  state.stormCharge01.fill(0);
  state.nextStormCharge01.fill(0);
  state.fulguriteCrust01.fill(0);
  state.auroraGlow01.fill(0);
  state.auroraScale.fill(0);
  state.auroraVelocity.fill(0);

  state.activeBoltCount = 0;
  state.activeRingCount = 0;
  state.activeAuroraCount = 0;
  state.auroraSurgeBoost01 = 0;
  state.stormBoost01 = 0;
  state.flashIntensity01 = 0;
  state.autoStrikeCooldownSec = 1.4;
  state.totalLightningStrikes = 0;
  state.totalAuroraSurges = 0;

  if (options?.seedEffects !== false) {
    seedInitialStormAurora(
      grid,
      state,
      options?.atmosphere ?? null,
      options?.weather ?? null,
    );
  }

  rebuildAuroraCurtainPool(
    grid,
    state,
    options?.aeolian ?? null,
    0.05,
    DEFAULT_AURORA_ALTITUDE_BASE,
    DEFAULT_AURORA_SPRING_STIFFNESS,
    DEFAULT_AURORA_SPRING_DAMPING,
    true,
  );
  state.tick += 1;
  return true;
}

/**
 * Zero-allocation terrain vertex color tinting for fulgurite lightning-glass scorch pockets
 * and subtle emerald/cyan aurora ground reflection on snowy/high-elevation surfaces.
 */
export function applyStormAuroraToTerrainColors(
  params: ApplyStormAuroraToTerrainColorsParams,
): number {
  const geometry = params?.geometry;
  const grid = params?.grid;
  const stormAurora = params?.stormAurora;
  if (
    !geometry ||
    !grid ||
    !stormAurora ||
    grid.width !== stormAurora.width ||
    grid.height !== stormAurora.height
  ) {
    return 0;
  }

  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr || !(colorAttr.array instanceof Float32Array)) {
    return 0;
  }

  const colorArray = colorAttr.array;
  const cellCount = stormAurora.cellCount;
  if (colorArray.length < cellCount * 3) {
    return 0;
  }

  const fulguriteRgb = params.fulguriteRgb ?? DEFAULT_FULGURITE_RGB;
  const auroraRgb = params.auroraReflectionRgb ?? DEFAULT_AURORA_REFLECTION_RGB;

  let tintedCount = 0;
  for (let i = 0; i < cellCount; i += 1) {
    const fulg01 = clamp01(stormAurora.fulguriteCrust01[i]);
    const aurora01 = clamp01(stormAurora.auroraGlow01[i]);
    if (fulg01 <= 0.04 && aurora01 <= 0.22) continue;

    const offset = i * 3;
    let r = colorArray[offset];
    let g = colorArray[offset + 1];
    let b = colorArray[offset + 2];

    if (fulg01 > 0.04) {
      const k = fulg01 * 0.44;
      r += (fulguriteRgb[0] - r) * k;
      g += (fulguriteRgb[1] - g) * k;
      b += (fulguriteRgb[2] - b) * k;
    }

    if (aurora01 > 0.22) {
      const k = (aurora01 - 0.22) * 0.16;
      r += (auroraRgb[0] - r) * k;
      g += (auroraRgb[1] - g) * k;
      b += (auroraRgb[2] - b) * k;
    }

    colorArray[offset] = clamp01(r);
    colorArray[offset + 1] = clamp01(g);
    colorArray[offset + 2] = clamp01(b);
    tintedCount += 1;
  }

  if (tintedCount > 0) {
    colorAttr.needsUpdate = true;
  }
  return tintedCount;
}

// Pre-allocated Three.js scratch helpers (zero GC inside render loop)
const _scratchPos = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchEuler = new THREE.Euler();
const _scratchScale = new THREE.Vector3();
const _scratchMat = new THREE.Matrix4();

/**
 * Writes forked storm lightning bolt transforms into a pre-allocated InstancedMesh buffer.
 * Freezes cleanly as static sky-discharge arcs when `prefersReducedMotion` is true.
 * Zero heap allocations.
 */
export function writeLivingLightningBoltMatrices(
  state: LivingStormAuroraState,
  matrices: Float32Array,
  options?: WriteStormAuroraMatricesOptions,
): number {
  if (!state || !(matrices instanceof Float32Array) || matrices.length < MATRIX_ELEMENT_COUNT) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeBoltCount, state.boltCapacity, maxSlots);
  if (count <= 0) return 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const bx = state.boltX[i];
    const topY = state.boltTopY[i];
    const groundY = state.boltGroundY[i];
    const bz = state.boltZ[i];
    const life = clamp01(state.boltLife01[i]);
    const intensity = clamp01(state.boltIntensity01[i]);

    if (
      !Number.isFinite(bx) ||
      !Number.isFinite(topY) ||
      !Number.isFinite(groundY) ||
      !Number.isFinite(bz) ||
      life <= 0.02 ||
      intensity <= 0.05 ||
      topY <= groundY + 0.5
    ) {
      continue;
    }

    const seed = state.boltSeed[i];
    const spanY = Math.max(1.2, topY - groundY);
    const flickerScale = reducedMotion ? 1.0 : 0.72 + Math.abs(Math.sin(t * 24 + seed)) * 0.42;
    const widthScale = clampRange((0.28 + intensity * 0.34) * life * flickerScale, 0.08, 0.95);

    _scratchPos.set(bx, groundY, bz);
    _scratchEuler.set(state.boltTiltZ[i], seed, state.boltTiltX[i]);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(widthScale, spanY, widthScale);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes expanding ground electric shockwave ring transforms grounded flush on strike sites.
 * Freezes cleanly when `prefersReducedMotion` is true. Zero heap allocations.
 */
export function writeLivingStrikeRingMatrices(
  state: LivingStormAuroraState,
  matrices: Float32Array,
  options?: WriteStormAuroraMatricesOptions,
): number {
  if (!state || !(matrices instanceof Float32Array) || matrices.length < MATRIX_ELEMENT_COUNT) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeRingCount, state.ringCapacity, maxSlots);
  if (count <= 0) return 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const rx = state.ringX[i];
    const ry = state.ringY[i];
    const rz = state.ringZ[i];
    const life = clamp01(state.ringLife01[i]);
    const intensity = clamp01(state.ringIntensity01[i]);

    if (
      !Number.isFinite(rx) ||
      !Number.isFinite(ry) ||
      !Number.isFinite(rz) ||
      life <= 0.02 ||
      intensity <= 0.05
    ) {
      continue;
    }

    const progress = reducedMotion ? 0.45 : 1 - life;
    const radiusScale = clampRange((0.35 + progress * 1.45) * (0.7 + intensity * 0.45), 0.2, 2.2);
    const heightScale = clampRange(0.35 + life * 0.85, 0.15, 1.3);

    _scratchPos.set(rx, ry, rz);
    _scratchEuler.set(0, state.ringSeed[i], 0);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(radiusScale, heightScale, radiusScale);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes pleated high-altitude aurora borealis curtain ribbon transforms into a pre-allocated
 * InstancedMesh buffer. Freezes cleanly when `prefersReducedMotion` is true.
 * Zero heap allocations.
 */
export function writeLivingAuroraCurtainMatrices(
  grid: LivingTerrainGrid,
  state: LivingStormAuroraState,
  matrices: Float32Array,
  options?: WriteStormAuroraMatricesOptions,
): number {
  if (
    !grid ||
    !state ||
    !(matrices instanceof Float32Array) ||
    matrices.length < MATRIX_ELEMENT_COUNT ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeAuroraCount, state.auroraCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const shimmerAmp = reducedMotion
    ? 0
    : clampRange(
        typeof options?.curtainShimmerAmplitude === 'number' &&
          Number.isFinite(options.curtainShimmerAmplitude)
          ? options.curtainShimmerAmplitude
          : 0.42,
        0,
        1.5,
      );
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const cx = state.auroraCellX[i];
    const cz = state.auroraCellZ[i];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const idx = cz * grid.width + cx;
    const scale01 = state.auroraScale[idx];
    const altitude = state.auroraAltitude[i];
    const energy = clamp01(state.auroraEnergy01[i]);
    if (!Number.isFinite(scale01) || !Number.isFinite(altitude) || scale01 <= 0.05) continue;

    const phase = state.auroraPhase[i];
    const heading = state.auroraHeadingRad[i];

    const swayX = reducedMotion ? 0 : Math.sin(t * 0.48 + phase) * shimmerAmp;
    const swayY = reducedMotion ? 0 : Math.cos(t * 0.62 + phase * 1.2) * 0.22;
    const yawOsc = reducedMotion ? 0 : Math.sin(t * 0.34 + phase) * 0.14;
    const pulseHeight = reducedMotion ? 1 : 0.92 + Math.sin(t * 0.85 + phase) * 0.14;

    const worldX = cx * cellSize - halfSpanX + swayX;
    const worldZ = cz * cellSize - halfSpanZ;

    const sx = cellSize * (1.55 + energy * 0.85) * scale01;
    const sy = cellSize * (1.85 + energy * 1.45) * scale01 * pulseHeight;
    const sz = cellSize * (0.72 + energy * 0.42) * scale01;

    _scratchPos.set(worldX, altitude + swayY, worldZ);
    _scratchEuler.set(0, heading + yawOsc, 0);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(
      clampRange(sx, 0.35, cellSize * 3.4),
      clampRange(sy, 0.45, cellSize * 4.2),
      clampRange(sz, 0.25, cellSize * 1.8),
    );
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function sampleLivingStormAuroraSummary(
  state: LivingStormAuroraState | null,
): LivingStormAuroraSummary {
  if (!state || state.cellCount <= 0) {
    return {
      enabled: false,
      activeBoltCount: 0,
      activeRingCount: 0,
      activeAuroraCount: 0,
      peakChargePercent: 0,
      auroraIntensityPercent: 0,
      fulguriteCellCount: 0,
      totalLightningStrikes: 0,
      totalAuroraSurges: 0,
      isAuroraVisible: false,
      isStormCharged: false,
      flashIntensity01: 0,
      statusFa: 'آسمان آرام',
    };
  }

  const peakChargePct = clampRange(Math.round(clamp01(state.peakCharge01) * 100), 0, 100);
  const auroraPct = clampRange(Math.round(clamp01(state.peakAurora01) * 100), 0, 100);
  const isAuroraVisible = Boolean(state.enabled && state.activeAuroraCount > 0 && auroraPct >= 18);
  const isStormCharged = Boolean(state.enabled && (peakChargePct >= 52 || state.activeBoltCount > 0));

  let statusFa = 'آسمان آرام';
  if (!state.enabled) {
    statusFa = 'سامانه متوقف';
  } else if (state.activeBoltCount > 0) {
    statusFa = 'آذرخش فعال';
  } else if (isAuroraVisible && isStormCharged) {
    statusFa = 'شفق و رعدوبرق';
  } else if (isAuroraVisible) {
    statusFa = 'شفق قطبی درخشان';
  } else if (isStormCharged) {
    statusFa = 'بار الکتریکی بالا';
  }

  return {
    enabled: Boolean(state.enabled),
    activeBoltCount: Math.max(0, state.activeBoltCount | 0),
    activeRingCount: Math.max(0, state.activeRingCount | 0),
    activeAuroraCount: Math.max(0, state.activeAuroraCount | 0),
    peakChargePercent: peakChargePct,
    auroraIntensityPercent: auroraPct,
    fulguriteCellCount: Math.max(0, state.fulguriteCellCount | 0),
    totalLightningStrikes: Math.max(0, state.totalLightningStrikes | 0),
    totalAuroraSurges: Math.max(0, state.totalAuroraSurges | 0),
    isAuroraVisible,
    isStormCharged,
    flashIntensity01: clamp01(state.flashIntensity01),
    statusFa,
  };
}

export function createLivingStormAuroraSnapshot(
  state: LivingStormAuroraState | null,
): LivingStormAuroraSnapshot {
  if (!state || state.cellCount <= 0) {
    return {
      schemaVersion: LIVING_STORM_AURORA_SCHEMA_VERSION,
      width: 0,
      height: 0,
      enabled: true,
      stormChargeB64: '',
      fulguriteCrustB64: '',
      auroraGlowB64: '',
      auroraSurgeBoost01: 0,
      totalLightningStrikes: 0,
      totalAuroraSurges: 0,
    };
  }

  const chargeBytes = new Uint8Array(state.cellCount);
  const fulguriteBytes = new Uint8Array(state.cellCount);
  const auroraBytes = new Uint8Array(state.cellCount);

  for (let i = 0; i < state.cellCount; i += 1) {
    chargeBytes[i] = Math.round(clamp01(state.stormCharge01[i]) * 255);
    fulguriteBytes[i] = Math.round(clamp01(state.fulguriteCrust01[i]) * 255);
    auroraBytes[i] = Math.round(clamp01(state.auroraGlow01[i]) * 255);
  }

  return {
    schemaVersion: LIVING_STORM_AURORA_SCHEMA_VERSION,
    width: state.width,
    height: state.height,
    enabled: Boolean(state.enabled),
    stormChargeB64: encodeBytesToBase64(chargeBytes),
    fulguriteCrustB64: encodeBytesToBase64(fulguriteBytes),
    auroraGlowB64: encodeBytesToBase64(auroraBytes),
    auroraSurgeBoost01: clamp01(state.auroraSurgeBoost01),
    totalLightningStrikes: Math.max(0, state.totalLightningStrikes | 0),
    totalAuroraSurges: Math.max(0, state.totalAuroraSurges | 0),
  };
}

export function restoreLivingStormAuroraSnapshot(
  grid: LivingTerrainGrid,
  state: LivingStormAuroraState | null,
  snapshot: unknown,
): boolean {
  if (
    !grid ||
    !state ||
    !snapshot ||
    typeof snapshot !== 'object' ||
    grid.width !== state.width ||
    grid.height !== state.height
  ) {
    return false;
  }

  const raw = snapshot as Partial<LivingStormAuroraSnapshot>;
  if (raw.schemaVersion !== undefined && raw.schemaVersion !== 2) {
    return false;
  }

  if (
    typeof raw.width === 'number' &&
    typeof raw.height === 'number' &&
    (raw.width !== state.width || raw.height !== state.height)
  ) {
    return false;
  }

  let decodedCharge: Uint8Array | null = null;
  if (typeof raw.stormChargeB64 === 'string' && raw.stormChargeB64.length > 0) {
    decodedCharge = decodeBase64ToBytes(raw.stormChargeB64);
    if (!decodedCharge || decodedCharge.length !== state.cellCount) {
      return false;
    }
  }

  let decodedFulgurite: Uint8Array | null = null;
  if (typeof raw.fulguriteCrustB64 === 'string' && raw.fulguriteCrustB64.length > 0) {
    decodedFulgurite = decodeBase64ToBytes(raw.fulguriteCrustB64);
    if (!decodedFulgurite || decodedFulgurite.length !== state.cellCount) {
      return false;
    }
  }

  let decodedAurora: Uint8Array | null = null;
  if (typeof raw.auroraGlowB64 === 'string' && raw.auroraGlowB64.length > 0) {
    decodedAurora = decodeBase64ToBytes(raw.auroraGlowB64);
    if (!decodedAurora || decodedAurora.length !== state.cellCount) {
      return false;
    }
  }

  if (typeof raw.enabled === 'boolean') {
    state.enabled = raw.enabled;
  }

  if (decodedCharge) {
    for (let i = 0; i < state.cellCount; i += 1) {
      state.stormCharge01[i] = decodedCharge[i] / 255;
    }
  }

  if (decodedFulgurite) {
    for (let i = 0; i < state.cellCount; i += 1) {
      state.fulguriteCrust01[i] = decodedFulgurite[i] / 255;
    }
  }

  if (decodedAurora) {
    for (let i = 0; i < state.cellCount; i += 1) {
      const a = decodedAurora[i] / 255;
      state.auroraGlow01[i] = a;
      state.auroraScale[i] = a >= 0.16 ? clampRange(0.45 + a * 0.85, 0.35, 1.3) : 0;
    }
  }

  state.auroraSurgeBoost01 =
    typeof raw.auroraSurgeBoost01 === 'number' && Number.isFinite(raw.auroraSurgeBoost01)
      ? clamp01(raw.auroraSurgeBoost01)
      : 0;

  state.totalLightningStrikes =
    typeof raw.totalLightningStrikes === 'number' &&
    Number.isFinite(raw.totalLightningStrikes) &&
    raw.totalLightningStrikes >= 0
      ? Math.floor(raw.totalLightningStrikes)
      : 0;

  state.totalAuroraSurges =
    typeof raw.totalAuroraSurges === 'number' &&
    Number.isFinite(raw.totalAuroraSurges) &&
    raw.totalAuroraSurges >= 0
      ? Math.floor(raw.totalAuroraSurges)
      : 0;

  rebuildAuroraCurtainPool(
    grid,
    state,
    null,
    0.05,
    DEFAULT_AURORA_ALTITUDE_BASE,
    DEFAULT_AURORA_SPRING_STIFFNESS,
    DEFAULT_AURORA_SPRING_DAMPING,
    true,
  );
  state.tick += 1;
  return true;
}

export function resetLivingStormAuroraState(state: LivingStormAuroraState | null): void {
  if (!state) return;
  state.stormCharge01.fill(0);
  state.nextStormCharge01.fill(0);
  state.fulguriteCrust01.fill(0);
  state.auroraGlow01.fill(0);
  state.auroraScale.fill(0);
  state.auroraVelocity.fill(0);
  state.boltX.fill(0);
  state.boltTopY.fill(0);
  state.boltGroundY.fill(0);
  state.boltZ.fill(0);
  state.boltTiltX.fill(0);
  state.boltTiltZ.fill(0);
  state.boltLife01.fill(0);
  state.boltIntensity01.fill(0);
  state.boltSeed.fill(0);
  state.ringX.fill(0);
  state.ringY.fill(0);
  state.ringZ.fill(0);
  state.ringLife01.fill(0);
  state.ringIntensity01.fill(0);
  state.ringSeed.fill(0);
  state.auroraCellX.fill(0);
  state.auroraCellZ.fill(0);
  state.auroraAltitude.fill(0);
  state.auroraEnergy01.fill(0);
  state.auroraHeadingRad.fill(0);
  state.auroraPhase.fill(0);
  state.activeBoltCount = 0;
  state.activeRingCount = 0;
  state.activeAuroraCount = 0;
  state.auroraSurgeBoost01 = 0;
  state.stormBoost01 = 0;
  state.flashIntensity01 = 0;
  state.flashWorldX = 0;
  state.flashWorldY = 6;
  state.flashWorldZ = 0;
  state.autoStrikeCooldownSec = 1.4;
  state.peakCharge01 = 0;
  state.peakAurora01 = 0;
  state.chargedCellCount = 0;
  state.fulguriteCellCount = 0;
  state.auroraCellCount = 0;
  state.totalLightningStrikes = 0;
  state.totalAuroraSurges = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;
}

export function disposeLivingStormAuroraState(state: LivingStormAuroraState | null): void {
  resetLivingStormAuroraState(state);
}

export function disposeLivingStormAuroraResources(
  ...resources: Array<{ dispose?: () => void } | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}
