import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';
import type { LivingAtmosphereState } from './livingAtmosphereLightingEngine';
import type { LivingSnowAccumulationState } from './livingSnowAccumulationEngine';
import type { LivingGeothermalVentsState } from './livingGeothermalVentsEngine';
import type { LivingAeolianWindState } from './livingAeolianWindEngine';
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
} from './livingTerrainStorageEngine';
import {
  sampleBilinearWaterSurfaceY,
  sampleCellMaxNeighborDrop,
} from './terraformingPreviewZoning';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_WEATHER_CLOUDS_SCHEMA_VERSION = 2 as const;

export const MAX_LIVING_WEATHER_CLOUDS = 36;
export const MAX_LIVING_RAIN_SHAFTS = 72;
export const MAX_LIVING_RAIN_RIPPLES = 56;
export const MAX_WEATHER_DELTA_SEC = 0.25;

export const DEFAULT_EVAPORATION_RATE = 0.22;
export const DEFAULT_CONDENSATION_THRESHOLD = 0.26;
export const DEFAULT_PRECIPITATION_RATE = 0.34;
export const DEFAULT_CLOUD_ALTITUDE_BASE = 4.6;
export const DEFAULT_WEATHER_SPRING_STIFFNESS = 16;
export const DEFAULT_WEATHER_SPRING_DAMPING = 5.8;

export interface LivingWeatherCloudsState {
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly cloudCapacity: number;
  readonly rainShaftCapacity: number;
  readonly rippleCapacity: number;

  vaporDensity: Float32Array;
  nextVaporDensity: Float32Array;
  cloudMass01: Float32Array;
  rainRate01: Float32Array;
  wetSheen01: Float32Array;

  cloudScale: Float32Array;
  cloudVelocity: Float32Array;

  activeCloudCellX: Int32Array;
  activeCloudCellZ: Int32Array;
  activeCloudAltitude: Float32Array;
  activeCloudMass: Float32Array;
  activeCloudDriftX: Float32Array;
  activeCloudDriftZ: Float32Array;
  activeCloudPhase: Float32Array;
  activeCloudCount: number;

  rainShaftX: Float32Array;
  rainShaftTopY: Float32Array;
  rainShaftGroundY: Float32Array;
  rainShaftZ: Float32Array;
  rainShaftSlantX: Float32Array;
  rainShaftSlantZ: Float32Array;
  rainShaftIntensity01: Float32Array;
  rainShaftPhase: Float32Array;
  activeRainShaftCount: number;

  rippleX: Float32Array;
  rippleY: Float32Array;
  rippleZ: Float32Array;
  rippleIntensity01: Float32Array;
  ripplePhase: Float32Array;
  activeRippleCount: number;

  seedCloudCellX: Int32Array;
  seedCloudCellZ: Int32Array;
  seedCloudVapor: Float32Array;
  seedCloudCount: number;

  enabled: boolean;
  stormBoost01: number;
  isFreezingPrecipitation: boolean;
  rainCellCount: number;
  cloudCellCount: number;
  totalRainfallDelivered: number;
  totalCloudbursts: number;
  peakCloudMass01: number;
  elapsedSimTime: number;
  tick: number;
}

export interface CreateLivingWeatherCloudsOptions {
  enabled?: boolean;
  seedClouds?: boolean;
  flow?: LivingWaterFlowState | null;
  geothermal?: LivingGeothermalVentsState | null;
  aeolian?: LivingAeolianWindState | null;
  targetSeedCloudCount?: number;
}

export interface StepLivingWeatherCloudsOptions {
  flow?: LivingWaterFlowState | null;
  moisture?: LivingSoilMoistureState | null;
  atmosphere?: LivingAtmosphereState | null;
  snow?: LivingSnowAccumulationState | null;
  geothermal?: LivingGeothermalVentsState | null;
  aeolian?: LivingAeolianWindState | null;
  evaporationRate?: number;
  condensationThreshold?: number;
  precipitationRate?: number;
  cloudAltitudeBase?: number;
  springStiffness?: number;
  springDamping?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
}

export interface WriteWeatherMatricesOptions {
  prefersReducedMotion?: boolean;
  cloudDriftAmplitude?: number;
  rainFallSpeed?: number;
}

export interface ApplyWeatherToTerrainColorsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  weather: LivingWeatherCloudsState;
  wetEarthTintRgb?: readonly [number, number, number];
  cloudShadowStrength?: number;
}

export interface LivingWeatherCloudsSummary {
  enabled: boolean;
  activeCloudCount: number;
  activeRainShaftCount: number;
  activeRippleCount: number;
  cloudCoveragePercent: number;
  rainCoveragePercent: number;
  peakCloudMass01: number;
  totalRainfallDelivered: number;
  totalCloudbursts: number;
  isStorming: boolean;
  isFreezingPrecipitation: boolean;
  weatherStatusFa: string;
}

export interface LivingWeatherCloudsSnapshot {
  schemaVersion: 2;
  width: number;
  height: number;
  enabled: boolean;
  vaporDensityB64: string;
  cloudMassB64: string;
  wetSheenB64: string;
  totalRainfallDelivered: number;
  totalCloudbursts: number;
}

const DEFAULT_WET_EARTH_RGB: readonly [number, number, number] = [0.22, 0.34, 0.31];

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

function sanitizePositive(value: unknown, fallback: number, max = 100): number {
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

function seedInitialWeatherClouds(
  grid: LivingTerrainGrid,
  state: LivingWeatherCloudsState,
  flow: LivingWaterFlowState | null,
  geothermal: LivingGeothermalVentsState | null,
  targetCount: number,
): void {
  const width = state.width;
  const height = state.height;
  const clampedTarget = clampRange(Math.round(targetCount), 1, Math.min(14, state.cloudCapacity));
  let seeded = 0;

  const waterArr = flow && flow.waterDepth.length >= state.cellCount ? flow.waterDepth : null;
  const heatArr =
    geothermal && geothermal.heatField01.length >= state.cellCount ? geothermal.heatField01 : null;

  for (let pass = 0; pass < 2 && seeded < clampedTarget; pass += 1) {
    for (let z = 2; z < height - 2 && seeded < clampedTarget; z += 1) {
      for (let x = 2; x < width - 2 && seeded < clampedTarget; x += 1) {
        const idx = z * width + x;
        const h = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
        const water = waterArr ? waterArr[idx] : 0;
        const heat = heatArr ? heatArr[idx] : 0;

        let tooClose = false;
        for (let k = 0; k < seeded; k += 1) {
          const dx = state.seedCloudCellX[k] - x;
          const dz = state.seedCloudCellZ[k] - z;
          if (dx * dx + dz * dz < 8) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        const hash = deterministicCellHash01(x, z, 911 + pass * 173);
        const orographicAffinity = h >= 4.2 || water > 0.04 || heat > 0.25;
        const threshold = pass === 0 ? 0.62 : 0.42;
        if ((pass === 0 && !orographicAffinity) || hash < threshold) continue;

        const vapor = clampRange(0.56 + (hash - threshold) * 0.65, 0.52, 0.92);
        state.seedCloudCellX[seeded] = x;
        state.seedCloudCellZ[seeded] = z;
        state.seedCloudVapor[seeded] = vapor;

        // Paint a soft 3x3 moisture/cloud pocket around each seeded cloud center
        for (let oz = -1; oz <= 1; oz += 1) {
          for (let ox = -1; ox <= 1; ox += 1) {
            const nx = x + ox;
            const nz = z + oz;
            if (nx < 1 || nz < 1 || nx >= width - 1 || nz >= height - 1) continue;
            const nIdx = nz * width + nx;
            const falloff = ox === 0 && oz === 0 ? 1 : 0.68;
            const v = clamp01(vapor * falloff);
            if (v > state.vaporDensity[nIdx]) {
              state.vaporDensity[nIdx] = v;
            }
            const mass = clamp01((v - DEFAULT_CONDENSATION_THRESHOLD) * 1.45);
            if (mass > state.cloudMass01[nIdx]) {
              state.cloudMass01[nIdx] = mass;
              state.cloudScale[nIdx] = clampRange(0.45 + mass * 0.65, 0.35, 1.1);
            }
            if (mass > 0.32) {
              state.rainRate01[nIdx] = Math.max(state.rainRate01[nIdx], clamp01((mass - 0.28) * 1.15));
              state.wetSheen01[nIdx] = Math.max(state.wetSheen01[nIdx], state.rainRate01[nIdx] * 0.55);
            }
          }
        }

        seeded += 1;
      }
    }
  }

  state.seedCloudCount = seeded;
}

function rebuildActiveWeatherPools(
  grid: LivingTerrainGrid,
  state: LivingWeatherCloudsState,
  flow: LivingWaterFlowState | null,
  aeolian: LivingAeolianWindState | null,
  dt: number,
  cloudAltitudeBase: number,
  stiffness: number,
  damping: number,
  reducedMotion: boolean,
): void {
  const width = state.width;
  const height = state.height;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;
  const windVxArr = aeolian && aeolian.windVx.length >= state.cellCount ? aeolian.windVx : null;
  const windVzArr = aeolian && aeolian.windVz.length >= state.cellCount ? aeolian.windVz : null;

  let cloudActive = 0;
  let shaftActive = 0;
  let rippleActive = 0;
  let cloudCells = 0;
  let rainCells = 0;
  let peakMass = 0;

  for (let z = 1; z < height - 1; z += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      const mass = clamp01(state.cloudMass01[idx]);
      const rain = clamp01(state.rainRate01[idx]);
      if (mass > peakMass) peakMass = mass;
      if (mass >= 0.14) cloudCells += 1;
      if (rain >= 0.08) rainCells += 1;

      const targetScale = mass >= 0.16 ? clampRange(0.35 + mass * 0.88, 0.3, 1.2) : 0;
      if (reducedMotion) {
        state.cloudScale[idx] = targetScale;
        state.cloudVelocity[idx] = 0;
      } else {
        const accel = (targetScale - state.cloudScale[idx]) * stiffness - state.cloudVelocity[idx] * damping;
        state.cloudVelocity[idx] += accel * dt;
        state.cloudScale[idx] = clampRange(state.cloudScale[idx] + state.cloudVelocity[idx] * dt, 0, 1.28);
      }

      const terrainY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
      const vx = windVxArr && Number.isFinite(windVxArr[idx]) ? windVxArr[idx] : 0.32;
      const vz = windVzArr && Number.isFinite(windVzArr[idx]) ? windVzArr[idx] : 0.18;

      const siteHash = deterministicCellHash01(x, z, 521);
      const isCloudSite =
        state.cloudScale[idx] > 0.1 &&
        ((x + z) % 2 === 0 || mass >= 0.58) &&
        siteHash >= 0.34;

      const cloudAltitude =
        Math.max(terrainY + 2.4, cloudAltitudeBase + terrainY * 0.42) +
        deterministicCellHash01(x, z, 643) * 1.25;

      if (isCloudSite && cloudActive < state.cloudCapacity) {
        state.activeCloudCellX[cloudActive] = x;
        state.activeCloudCellZ[cloudActive] = z;
        state.activeCloudAltitude[cloudActive] = cloudAltitude;
        state.activeCloudMass[cloudActive] = mass;
        state.activeCloudDriftX[cloudActive] = vx;
        state.activeCloudDriftZ[cloudActive] = vz;
        state.activeCloudPhase[cloudActive] = deterministicCellHash01(x, z, 773) * Math.PI * 2;
        cloudActive += 1;
      }

      if (state.enabled && rain >= 0.09) {
        const worldX = x * cellSize - halfSpanX;
        const worldZ = z * cellSize - halfSpanZ;

        // Up to 2 slanted rain shafts per intense rain cell
        const shaftsForCell = rain >= 0.52 ? 2 : 1;
        for (let s = 0; s < shaftsForCell && shaftActive < state.rainShaftCapacity; s += 1) {
          const jitterX = (deterministicCellHash01(x, z, 1009 + s * 97) - 0.5) * cellSize * 0.72;
          const jitterZ = (deterministicCellHash01(x, z, 1187 + s * 97) - 0.5) * cellSize * 0.72;
          const shaftX = worldX + jitterX;
          const shaftZ = worldZ + jitterZ;
          state.rainShaftX[shaftActive] = shaftX;
          state.rainShaftTopY[shaftActive] = cloudAltitude - 0.35;
          state.rainShaftGroundY[shaftActive] = sampleBilinearWaterSurfaceY(grid, flow, shaftX, shaftZ);
          state.rainShaftZ[shaftActive] = shaftZ;
          state.rainShaftSlantX[shaftActive] = clampRange(vx * 0.55, -0.42, 0.42);
          state.rainShaftSlantZ[shaftActive] = clampRange(vz * 0.55, -0.42, 0.42);
          state.rainShaftIntensity01[shaftActive] = rain;
          state.rainShaftPhase[shaftActive] =
            deterministicCellHash01(x, z, 1361 + s * 113) * Math.PI * 2;
          shaftActive += 1;
        }

        const maxCliffDrop = sampleCellMaxNeighborDrop(grid, x, z);
        if (
          rippleActive < state.rippleCapacity &&
          maxCliffDrop <= 1.75 &&
          ((x + z) % 2 === 0 || rain >= 0.42)
        ) {
          const rJitterX = (deterministicCellHash01(x, z, 1511) - 0.5) * cellSize * 0.45;
          const rJitterZ = (deterministicCellHash01(x, z, 1693) - 0.5) * cellSize * 0.45;
          const rx = worldX + rJitterX;
          const rz = worldZ + rJitterZ;
          const surfaceY = sampleBilinearWaterSurfaceY(grid, flow, rx, rz);
          state.rippleX[rippleActive] = rx;
          state.rippleY[rippleActive] = surfaceY + 0.025;
          state.rippleZ[rippleActive] = rz;
          state.rippleIntensity01[rippleActive] = rain;
          state.ripplePhase[rippleActive] = deterministicCellHash01(x, z, 1847) * Math.PI * 2;
          rippleActive += 1;
        }
      }
    }
  }

  state.activeCloudCount = cloudActive;
  state.activeRainShaftCount = state.enabled ? shaftActive : 0;
  state.activeRippleCount = state.enabled ? rippleActive : 0;
  state.cloudCellCount = cloudCells;
  state.rainCellCount = rainCells;
  state.peakCloudMass01 = peakMass;
}

export function createLivingWeatherCloudsState(
  grid: LivingTerrainGrid,
  options?: CreateLivingWeatherCloudsOptions,
): LivingWeatherCloudsState {
  const width = Math.max(2, grid?.width | 0);
  const height = Math.max(2, grid?.height | 0);
  const cellCount = width * height;

  const state: LivingWeatherCloudsState = {
    width,
    height,
    cellCount,
    cloudCapacity: MAX_LIVING_WEATHER_CLOUDS,
    rainShaftCapacity: MAX_LIVING_RAIN_SHAFTS,
    rippleCapacity: MAX_LIVING_RAIN_RIPPLES,

    vaporDensity: new Float32Array(cellCount),
    nextVaporDensity: new Float32Array(cellCount),
    cloudMass01: new Float32Array(cellCount),
    rainRate01: new Float32Array(cellCount),
    wetSheen01: new Float32Array(cellCount),

    cloudScale: new Float32Array(cellCount),
    cloudVelocity: new Float32Array(cellCount),

    activeCloudCellX: new Int32Array(MAX_LIVING_WEATHER_CLOUDS),
    activeCloudCellZ: new Int32Array(MAX_LIVING_WEATHER_CLOUDS),
    activeCloudAltitude: new Float32Array(MAX_LIVING_WEATHER_CLOUDS),
    activeCloudMass: new Float32Array(MAX_LIVING_WEATHER_CLOUDS),
    activeCloudDriftX: new Float32Array(MAX_LIVING_WEATHER_CLOUDS),
    activeCloudDriftZ: new Float32Array(MAX_LIVING_WEATHER_CLOUDS),
    activeCloudPhase: new Float32Array(MAX_LIVING_WEATHER_CLOUDS),
    activeCloudCount: 0,

    rainShaftX: new Float32Array(MAX_LIVING_RAIN_SHAFTS),
    rainShaftTopY: new Float32Array(MAX_LIVING_RAIN_SHAFTS),
    rainShaftGroundY: new Float32Array(MAX_LIVING_RAIN_SHAFTS),
    rainShaftZ: new Float32Array(MAX_LIVING_RAIN_SHAFTS),
    rainShaftSlantX: new Float32Array(MAX_LIVING_RAIN_SHAFTS),
    rainShaftSlantZ: new Float32Array(MAX_LIVING_RAIN_SHAFTS),
    rainShaftIntensity01: new Float32Array(MAX_LIVING_RAIN_SHAFTS),
    rainShaftPhase: new Float32Array(MAX_LIVING_RAIN_SHAFTS),
    activeRainShaftCount: 0,

    rippleX: new Float32Array(MAX_LIVING_RAIN_RIPPLES),
    rippleY: new Float32Array(MAX_LIVING_RAIN_RIPPLES),
    rippleZ: new Float32Array(MAX_LIVING_RAIN_RIPPLES),
    rippleIntensity01: new Float32Array(MAX_LIVING_RAIN_RIPPLES),
    ripplePhase: new Float32Array(MAX_LIVING_RAIN_RIPPLES),
    activeRippleCount: 0,

    seedCloudCellX: new Int32Array(MAX_LIVING_WEATHER_CLOUDS),
    seedCloudCellZ: new Int32Array(MAX_LIVING_WEATHER_CLOUDS),
    seedCloudVapor: new Float32Array(MAX_LIVING_WEATHER_CLOUDS),
    seedCloudCount: 0,

    enabled: options?.enabled !== false,
    stormBoost01: 0,
    isFreezingPrecipitation: false,
    rainCellCount: 0,
    cloudCellCount: 0,
    totalRainfallDelivered: 0,
    totalCloudbursts: 0,
    peakCloudMass01: 0,
    elapsedSimTime: 0,
    tick: 0,
  };

  if (options?.seedClouds !== false) {
    seedInitialWeatherClouds(
      grid,
      state,
      options?.flow ?? null,
      options?.geothermal ?? null,
      options?.targetSeedCloudCount ?? 8,
    );
  }

  rebuildActiveWeatherPools(
    grid,
    state,
    options?.flow ?? null,
    options?.aeolian ?? null,
    0.05,
    DEFAULT_CLOUD_ALTITUDE_BASE,
    DEFAULT_WEATHER_SPRING_STIFFNESS,
    DEFAULT_WEATHER_SPRING_DAMPING,
    true,
  );

  return state;
}

export function setLivingWeatherEnabled(
  state: LivingWeatherCloudsState | null,
  enabled: boolean,
): boolean {
  if (!state) return false;
  state.enabled = Boolean(enabled);
  if (!state.enabled) {
    state.activeRainShaftCount = 0;
    state.activeRippleCount = 0;
  }
  state.tick += 1;
  return state.enabled;
}

/**
 * Steps evaporation (from water basins & geothermal vents), wind-coupled vapor advection
 * (via Phase 28 aeolian vectors), orographic condensation on ridges, and precipitation
 * feedback into water depth, soil moisture & alpine snowpack.
 * Strictly zero heap allocations per frame.
 */
export function stepLivingWeatherClouds(
  grid: LivingTerrainGrid,
  state: LivingWeatherCloudsState | null,
  deltaSec: number,
  options?: StepLivingWeatherCloudsOptions,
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

  const maxDelta = sanitizePositive(options?.maxDeltaSec, MAX_WEATHER_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDelta);
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const stiffness = sanitizePositive(
    options?.springStiffness,
    DEFAULT_WEATHER_SPRING_STIFFNESS,
    120,
  );
  const damping = sanitizePositive(options?.springDamping, DEFAULT_WEATHER_SPRING_DAMPING, 40);
  const cloudAltitudeBase = sanitizePositive(
    options?.cloudAltitudeBase,
    DEFAULT_CLOUD_ALTITUDE_BASE,
    18,
  );

  const flow = options?.flow ?? null;
  const moisture = options?.moisture ?? null;
  const atmosphere = options?.atmosphere ?? null;
  const snow = options?.snow ?? null;
  const geothermal = options?.geothermal ?? null;
  const aeolian = options?.aeolian ?? null;

  if (!reducedMotion) {
    state.elapsedSimTime += dt;
  }

  const freezing = Boolean(
    atmosphere &&
      Number.isFinite(atmosphere.snowIntensity01) &&
      atmosphere.snowIntensity01 >= 0.45,
  );
  state.isFreezingPrecipitation = freezing;

  if (!state.enabled) {
    state.stormBoost01 = Math.max(0, state.stormBoost01 - dt * 0.75);
    for (let i = 0; i < state.cellCount; i += 1) {
      state.wetSheen01[i] = Math.max(0, state.wetSheen01[i] - dt * 0.16);
    }
    rebuildActiveWeatherPools(
      grid,
      state,
      flow,
      aeolian,
      dt,
      cloudAltitudeBase,
      stiffness,
      damping,
      reducedMotion,
    );
    state.tick += 1;
    return true;
  }

  const evapRate = sanitizePositive(options?.evaporationRate, DEFAULT_EVAPORATION_RATE, 2);
  const condenseThreshold = clampRange(
    typeof options?.condensationThreshold === 'number' &&
      Number.isFinite(options.condensationThreshold)
      ? options.condensationThreshold
      : DEFAULT_CONDENSATION_THRESHOLD,
    0.08,
    0.85,
  );
  const precipRate = sanitizePositive(options?.precipitationRate, DEFAULT_PRECIPITATION_RATE, 2);

  const width = state.width;
  const height = state.height;
  const hSpan = Math.max(1, grid.maxHeight - grid.minHeight);

  const waterArr = flow && flow.waterDepth.length >= state.cellCount ? flow.waterDepth : null;
  const moistureArr =
    moisture && moisture.moisture.length >= state.cellCount ? moisture.moisture : null;
  const snowArr = snow && snow.snowDepth.length >= state.cellCount ? snow.snowDepth : null;
  const heatArr =
    geothermal && geothermal.heatField01.length >= state.cellCount ? geothermal.heatField01 : null;
  const windVxArr = aeolian && aeolian.windVx.length >= state.cellCount ? aeolian.windVx : null;
  const windVzArr = aeolian && aeolian.windVz.length >= state.cellCount ? aeolian.windVz : null;

  state.nextVaporDensity.fill(0);

  // Pass 1: Evaporation from open water, damp soil & geothermal steam + wind advection
  for (let z = 1; z < height - 1; z += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      const water = waterArr ? clamp01(waterArr[idx] / 0.45) : 0;
      const soilWet = moistureArr ? clamp01(moistureArr[idx]) : 0;
      const thermalHeat = heatArr ? clamp01(heatArr[idx]) : 0;

      const evapSource =
        (water * 0.68 + soilWet * 0.16 + thermalHeat * 0.56 + state.stormBoost01 * 0.34) *
        evapRate *
        dt;

      const vapor = clampRange(state.vaporDensity[idx] + evapSource, 0, 1.35);
      if (vapor <= 1e-5) continue;

      const vx = windVxArr && Number.isFinite(windVxArr[idx]) ? windVxArr[idx] : 0.34;
      const vz = windVzArr && Number.isFinite(windVzArr[idx]) ? windVzArr[idx] : 0.2;
      const stepX = vx > 0.06 ? 1 : vx < -0.06 ? -1 : 0;
      const stepZ = vz > 0.06 ? 1 : vz < -0.06 ? -1 : 0;
      const tx = clampRange(x + stepX, 1, width - 2);
      const tz = clampRange(z + stepZ, 1, height - 2);
      const targetIdx = tz * width + tx;

      const speed = Math.hypot(vx, vz);
      const advectFrac = clampRange(0.24 + speed * 0.36, 0.18, 0.68);
      const moved = vapor * advectFrac;
      const stayed = vapor - moved;

      state.nextVaporDensity[targetIdx] += moved * 0.86;
      state.nextVaporDensity[idx] += stayed + moved * 0.14;
    }
  }

  // Pass 2: Orographic lift condensation & localized precipitation feedback
  let stepRainDelivered = 0;
  for (let z = 1; z < height - 1; z += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      const h = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
      const elev01 = clamp01((h - grid.minHeight) / hSpan);
      const thermalLift = heatArr ? clamp01(heatArr[idx]) * 0.24 : 0;

      // Gentle 4-neighbor lateral smoothing for cohesive cloud silhouettes
      const vCenter = state.nextVaporDensity[idx];
      const vAvg =
        (state.nextVaporDensity[idx - 1] +
          state.nextVaporDensity[idx + 1] +
          state.nextVaporDensity[idx - width] +
          state.nextVaporDensity[idx + width]) *
        0.25;
      let vapor = clampRange(vCenter * 0.78 + vAvg * 0.22, 0, 1.3);

      // Orographic cooling lowers condensation threshold over elevated ridges & plateaus
      const effectiveThreshold = Math.max(0.1, condenseThreshold - elev01 * 0.12 - state.stormBoost01 * 0.08);
      const rawCondense = (vapor - effectiveThreshold) * (1.28 + elev01 * 0.45 + thermalLift);
      const targetCloud = clamp01(rawCondense);

      // Smooth cloud mass growth/dissipation
      const prevMass = state.cloudMass01[idx];
      const nextMass = clamp01(prevMass + (targetCloud - prevMass) * Math.min(1, dt * 2.4));
      state.cloudMass01[idx] = nextMass;

      // Precipitation triggers when cloud mass exceeds saturation
      const precipThreshold = Math.max(0.18, 0.36 - state.stormBoost01 * 0.14);
      const rain = nextMass > precipThreshold ? clamp01((nextMass - precipThreshold) * 1.55) : 0;
      state.rainRate01[idx] = rain;

      if (rain > 0.04) {
        const rainfallAmount = rain * precipRate * dt * (1 + state.stormBoost01 * 0.65);
        vapor = Math.max(0, vapor - rainfallAmount * 0.42);
        stepRainDelivered += rainfallAmount;

        // Wet soil sheen builds smoothly beneath active rainfall
        state.wetSheen01[idx] = clamp01(state.wetSheen01[idx] + rain * dt * 0.95);

        if (freezing && snowArr && elev01 >= 0.22) {
          snowArr[idx] = clampRange(snowArr[idx] + rainfallAmount * 0.22, 0, 1.8);
        } else {
          if (moistureArr) {
            moistureArr[idx] = clamp01(moistureArr[idx] + rainfallAmount * 0.26);
          }
          if (waterArr && rain >= 0.25) {
            waterArr[idx] = Math.min(4.5, waterArr[idx] + rainfallAmount * 0.06);
          }
        }
      } else {
        // Gentle drying of rain-slicked earth sheen when sky clears
        state.wetSheen01[idx] = Math.max(0, state.wetSheen01[idx] - dt * 0.12);
      }

      // Gentle ambient dissipation keeps vapor finite
      state.vaporDensity[idx] = clampRange(vapor * Math.max(0.7, 1 - dt * 0.08), 0, 1.25);
    }
  }

  state.totalRainfallDelivered += stepRainDelivered;
  state.stormBoost01 = Math.max(0, state.stormBoost01 - dt * 0.38);

  rebuildActiveWeatherPools(
    grid,
    state,
    flow,
    aeolian,
    dt,
    cloudAltitudeBase,
    stiffness,
    damping,
    reducedMotion,
  );

  state.tick += 1;
  return true;
}

/**
 * Triggers a sudden convective cloudburst over ridges and basins, soaking dry soil
 * and boosting water/snow while preserving the caller's prior `enabled` flag.
 */
export function triggerWeatherCloudburst(
  grid: LivingTerrainGrid,
  state: LivingWeatherCloudsState | null,
  intensity01 = 0.92,
  options?: StepLivingWeatherCloudsOptions,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  const safeIntensity = clampRange(intensity01, 0.2, 1.0);
  const wasEnabled = state.enabled;
  state.enabled = true;
  state.stormBoost01 = Math.max(state.stormBoost01, safeIntensity);
  state.totalCloudbursts += 1;

  const hSpan = Math.max(1, grid.maxHeight - grid.minHeight);
  for (let z = 1; z < state.height - 1; z += 1) {
    for (let x = 1; x < state.width - 1; x += 1) {
      const idx = z * state.width + x;
      const h = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
      const elev01 = clamp01((h - grid.minHeight) / hSpan);
      const hash = deterministicCellHash01(x, z, 2029);
      if (elev01 >= 0.2 || hash >= 0.45) {
        state.vaporDensity[idx] = clampRange(
          state.vaporDensity[idx] + safeIntensity * (0.42 + elev01 * 0.36),
          0,
          1.25,
        );
      }
    }
  }

  for (let s = 0; s < 6; s += 1) {
    stepLivingWeatherClouds(grid, state, 0.08, options);
  }

  state.enabled = wasEnabled;
  if (!state.enabled) {
    state.activeRainShaftCount = 0;
    state.activeRippleCount = 0;
  }
  return true;
}

/**
 * Clears active storm clouds, rain shafts & wet sheen cleanly back to gentle fair-weather
 * seeded puffs without altering terrain heights.
 */
export function clearLivingWeatherClouds(
  grid: LivingTerrainGrid,
  state: LivingWeatherCloudsState | null,
  aeolian?: LivingAeolianWindState | null,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  state.vaporDensity.fill(0);
  state.nextVaporDensity.fill(0);
  state.cloudMass01.fill(0);
  state.rainRate01.fill(0);
  state.wetSheen01.fill(0);
  state.cloudScale.fill(0);
  state.cloudVelocity.fill(0);

  state.stormBoost01 = 0;
  state.totalRainfallDelivered = 0;
  state.totalCloudbursts = 0;

  // Restore gentle seeded fair-weather vapor puffs so the sky remains alive
  for (let k = 0; k < state.seedCloudCount; k += 1) {
    const cx = state.seedCloudCellX[k];
    const cz = state.seedCloudCellZ[k];
    if (cx < 1 || cz < 1 || cx >= state.width - 1 || cz >= state.height - 1) continue;
    const idx = cz * state.width + cx;
    const vapor = clampRange(state.seedCloudVapor[k] * 0.72, 0.36, 0.72);
    state.vaporDensity[idx] = vapor;
    const mass = clamp01((vapor - DEFAULT_CONDENSATION_THRESHOLD) * 1.25);
    state.cloudMass01[idx] = mass;
    state.cloudScale[idx] = clampRange(0.4 + mass * 0.5, 0.35, 0.85);
  }

  rebuildActiveWeatherPools(
    grid,
    state,
    null,
    aeolian ?? null,
    0.05,
    DEFAULT_CLOUD_ALTITUDE_BASE,
    DEFAULT_WEATHER_SPRING_STIFFNESS,
    DEFAULT_WEATHER_SPRING_DAMPING,
    true,
  );
  state.tick += 1;
  return true;
}

/**
 * Zero-allocation terrain vertex color tinting for soft cloud-shadow cooling and
 * rain-drenched rich earth sheen under active showers.
 */
export function applyWeatherToTerrainColors(
  params: ApplyWeatherToTerrainColorsParams,
): number {
  const geometry = params?.geometry;
  const grid = params?.grid;
  const weather = params?.weather;
  if (
    !geometry ||
    !grid ||
    !weather ||
    grid.width !== weather.width ||
    grid.height !== weather.height
  ) {
    return 0;
  }

  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr || !(colorAttr.array instanceof Float32Array)) {
    return 0;
  }

  const colorArray = colorAttr.array;
  const cellCount = weather.cellCount;
  if (colorArray.length < cellCount * 3) {
    return 0;
  }

  const wetRgb = params.wetEarthTintRgb ?? DEFAULT_WET_EARTH_RGB;
  const shadowStrength = clampRange(
    typeof params.cloudShadowStrength === 'number' && Number.isFinite(params.cloudShadowStrength)
      ? params.cloudShadowStrength
      : 0.16,
    0,
    0.45,
  );

  let tintedCount = 0;
  for (let i = 0; i < cellCount; i += 1) {
    const wet01 = clamp01(weather.wetSheen01[i]);
    const cloud01 = clamp01(weather.cloudMass01[i]);
    if (wet01 <= 0.03 && cloud01 <= 0.18) continue;

    const offset = i * 3;
    let r = colorArray[offset];
    let g = colorArray[offset + 1];
    let b = colorArray[offset + 2];

    // Subtle cool cloud shadow attenuation directly beneath dense clouds
    if (cloud01 > 0.18) {
      const shade = 1 - (cloud01 - 0.18) * shadowStrength;
      r *= shade;
      g *= shade;
      b *= Math.min(1, shade + 0.015);
    }

    // Rain-drenched rich wet soil/stone darkening
    if (wet01 > 0.03) {
      const k = wet01 * 0.34;
      r += (wetRgb[0] - r) * k;
      g += (wetRgb[1] - g) * k;
      b += (wetRgb[2] - b) * k;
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
 * Writes wind-drifting low-poly cumulus cloud cluster transforms into a pre-allocated
 * InstancedMesh buffer. Zero heap allocations.
 */
export function writeLivingWeatherCloudMatrices(
  grid: LivingTerrainGrid,
  state: LivingWeatherCloudsState,
  matrices: Float32Array,
  options?: WriteWeatherMatricesOptions,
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
  const count = Math.min(state.activeCloudCount, state.cloudCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const driftAmp = reducedMotion
    ? 0
    : clampRange(
        typeof options?.cloudDriftAmplitude === 'number' &&
          Number.isFinite(options.cloudDriftAmplitude)
          ? options.cloudDriftAmplitude
          : 0.72,
        0,
        2.5,
      );
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const cx = state.activeCloudCellX[i];
    const cz = state.activeCloudCellZ[i];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const idx = cz * grid.width + cx;
    const scale01 = state.cloudScale[idx];
    const altitude = state.activeCloudAltitude[i];
    const mass = clamp01(state.activeCloudMass[i]);
    if (!Number.isFinite(scale01) || !Number.isFinite(altitude) || scale01 <= 0.05) continue;

    const phase = state.activeCloudPhase[i];
    const vx = state.activeCloudDriftX[i];
    const vz = state.activeCloudDriftZ[i];
    const seed = deterministicCellHash01(cx, cz, 409);

    const driftWave = reducedMotion ? 0 : Math.sin(t * 0.42 + phase) * driftAmp;
    const bobY = reducedMotion ? 0 : Math.cos(t * 0.65 + phase * 1.3) * 0.14;
    const breathe = reducedMotion ? 1 : 1 + Math.sin(t * 0.9 + phase) * 0.04;

    const worldX = cx * cellSize - halfSpanX + vx * driftWave;
    const worldZ = cz * cellSize - halfSpanZ + vz * driftWave;
    const yaw = Math.atan2(vx, vz) + (seed - 0.5) * 0.4;

    const sx = cellSize * (1.05 + mass * 0.78 + seed * 0.25) * scale01 * breathe;
    const sy = cellSize * (0.48 + mass * 0.42) * scale01;
    const sz = cellSize * (0.92 + mass * 0.68 + (1 - seed) * 0.22) * scale01 * breathe;

    _scratchPos.set(worldX, altitude + bobY, worldZ);
    _scratchEuler.set(0, yaw, 0);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(
      clampRange(sx, 0.25, cellSize * 2.5),
      clampRange(sy, 0.16, cellSize * 1.35),
      clampRange(sz, 0.25, cellSize * 2.3),
    );
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes wind-slanted rain shaft streak transforms falling from active clouds toward the ground.
 * Freezes cleanly at deterministic static mid-air positions when `prefersReducedMotion` is true.
 * Zero heap allocations.
 */
export function writeLivingRainShaftMatrices(
  state: LivingWeatherCloudsState,
  matrices: Float32Array,
  options?: WriteWeatherMatricesOptions,
): number {
  if (!state || !(matrices instanceof Float32Array) || matrices.length < MATRIX_ELEMENT_COUNT) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeRainShaftCount, state.rainShaftCapacity, maxSlots);
  if (count <= 0) return 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const fallSpeed = clampRange(
    typeof options?.rainFallSpeed === 'number' && Number.isFinite(options.rainFallSpeed)
      ? options.rainFallSpeed
      : 1.55,
    0.2,
    5.0,
  );
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const rx = state.rainShaftX[i];
    const topY = state.rainShaftTopY[i];
    const groundY = state.rainShaftGroundY[i];
    const rz = state.rainShaftZ[i];
    const intensity = clamp01(state.rainShaftIntensity01[i]);
    if (
      !Number.isFinite(rx) ||
      !Number.isFinite(topY) ||
      !Number.isFinite(groundY) ||
      !Number.isFinite(rz) ||
      intensity <= 0.05 ||
      topY <= groundY + 0.4
    ) {
      continue;
    }

    const phase = state.rainShaftPhase[i];
    const slantX = clampRange(state.rainShaftSlantX[i], -0.45, 0.45);
    const slantZ = clampRange(state.rainShaftSlantZ[i], -0.45, 0.45);

    const dropCycle01 = reducedMotion
      ? ((phase / (Math.PI * 2)) % 1 + 1) % 1
      : ((t * fallSpeed + phase / (Math.PI * 2)) % 1 + 1) % 1;

    const spanY = Math.max(0.8, topY - groundY);
    const curY = topY - dropCycle01 * spanY;
    const posX = rx + slantX * dropCycle01 * spanY * 0.55;
    const posZ = rz + slantZ * dropCycle01 * spanY * 0.55;

    const fade = Math.sin(dropCycle01 * Math.PI);
    const heightScale = clampRange((0.45 + intensity * 0.65) * (0.45 + fade * 0.65), 0.14, 1.35);
    const widthScale = clampRange((0.06 + intensity * 0.07) * (0.55 + fade * 0.45), 0.03, 0.18);

    _scratchPos.set(posX, Math.max(groundY + 0.18, curY), posZ);
    // Tilt streak along wind direction
    _scratchEuler.set(slantZ * 0.62, phase, -slantX * 0.62);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(widthScale, heightScale, widthScale);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes concentric wet-ground rain splash ripple transforms grounded flush on terrain/water.
 * Freezes cleanly when `prefersReducedMotion` is true. Zero heap allocations.
 */
export function writeLivingRainRippleMatrices(
  state: LivingWeatherCloudsState,
  matrices: Float32Array,
  options?: WriteWeatherMatricesOptions,
): number {
  if (!state || !(matrices instanceof Float32Array) || matrices.length < MATRIX_ELEMENT_COUNT) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeRippleCount, state.rippleCapacity, maxSlots);
  if (count <= 0) return 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const rx = state.rippleX[i];
    const ry = state.rippleY[i];
    const rz = state.rippleZ[i];
    const intensity = clamp01(state.rippleIntensity01[i]);
    if (
      !Number.isFinite(rx) ||
      !Number.isFinite(ry) ||
      !Number.isFinite(rz) ||
      intensity <= 0.05
    ) {
      continue;
    }

    const phase = state.ripplePhase[i];
    const ringCycle01 = reducedMotion
      ? 0.45 + (((phase / (Math.PI * 2)) % 0.4 + 0.4) % 0.4)
      : ((t * 1.25 + phase / (Math.PI * 2)) % 1 + 1) % 1;

    const envelope = Math.sin(ringCycle01 * Math.PI);
    const radiusScale = clampRange((0.18 + ringCycle01 * 0.62) * (0.65 + intensity * 0.55), 0.08, 1.05);
    const verticalScale = clampRange(0.35 + envelope * 0.75, 0.15, 1.15);

    _scratchPos.set(rx, ry, rz);
    _scratchEuler.set(0, phase, 0);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(radiusScale, verticalScale, radiusScale);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function sampleLivingWeatherSummary(
  state: LivingWeatherCloudsState | null,
): LivingWeatherCloudsSummary {
  if (!state || state.cellCount <= 0) {
    return {
      enabled: false,
      activeCloudCount: 0,
      activeRainShaftCount: 0,
      activeRippleCount: 0,
      cloudCoveragePercent: 0,
      rainCoveragePercent: 0,
      peakCloudMass01: 0,
      totalRainfallDelivered: 0,
      totalCloudbursts: 0,
      isStorming: false,
      isFreezingPrecipitation: false,
      weatherStatusFa: 'آسمان صاف',
    };
  }

  const cloudPct = clampRange(Math.round((state.cloudCellCount / state.cellCount) * 100), 0, 100);
  const rainPct = clampRange(Math.round((state.rainCellCount / state.cellCount) * 100), 0, 100);
  const isStorming = Boolean(state.enabled && (state.stormBoost01 > 0.15 || rainPct >= 14));
  const isFreezing = Boolean(state.isFreezingPrecipitation);

  let weatherStatusFa = 'آسمان آرام';
  if (!state.enabled) {
    weatherStatusFa = 'بارش متوقف';
  } else if (isFreezing && rainPct > 0) {
    weatherStatusFa = 'بارش برفی';
  } else if (isStorming) {
    weatherStatusFa = 'رگبار فعال';
  } else if (rainPct > 0) {
    weatherStatusFa = 'باران ملایم';
  } else if (cloudPct > 0) {
    weatherStatusFa = 'ابری پراکنده';
  }

  return {
    enabled: Boolean(state.enabled),
    activeCloudCount: Math.max(0, state.activeCloudCount | 0),
    activeRainShaftCount: Math.max(0, state.activeRainShaftCount | 0),
    activeRippleCount: Math.max(0, state.activeRippleCount | 0),
    cloudCoveragePercent: cloudPct,
    rainCoveragePercent: rainPct,
    peakCloudMass01: clamp01(state.peakCloudMass01),
    totalRainfallDelivered:
      Number.isFinite(state.totalRainfallDelivered) && state.totalRainfallDelivered > 0
        ? state.totalRainfallDelivered
        : 0,
    totalCloudbursts: Math.max(0, state.totalCloudbursts | 0),
    isStorming,
    isFreezingPrecipitation: isFreezing,
    weatherStatusFa,
  };
}

export function createLivingWeatherCloudsSnapshot(
  state: LivingWeatherCloudsState | null,
): LivingWeatherCloudsSnapshot {
  if (!state || state.cellCount <= 0) {
    return {
      schemaVersion: LIVING_WEATHER_CLOUDS_SCHEMA_VERSION,
      width: 0,
      height: 0,
      enabled: true,
      vaporDensityB64: '',
      cloudMassB64: '',
      wetSheenB64: '',
      totalRainfallDelivered: 0,
      totalCloudbursts: 0,
    };
  }

  const vaporBytes = new Uint8Array(state.cellCount);
  const cloudBytes = new Uint8Array(state.cellCount);
  const wetBytes = new Uint8Array(state.cellCount);

  for (let i = 0; i < state.cellCount; i += 1) {
    vaporBytes[i] = Math.round(clamp01(state.vaporDensity[i] / 1.25) * 255);
    cloudBytes[i] = Math.round(clamp01(state.cloudMass01[i]) * 255);
    wetBytes[i] = Math.round(clamp01(state.wetSheen01[i]) * 255);
  }

  return {
    schemaVersion: LIVING_WEATHER_CLOUDS_SCHEMA_VERSION,
    width: state.width,
    height: state.height,
    enabled: Boolean(state.enabled),
    vaporDensityB64: encodeBytesToBase64(vaporBytes),
    cloudMassB64: encodeBytesToBase64(cloudBytes),
    wetSheenB64: encodeBytesToBase64(wetBytes),
    totalRainfallDelivered:
      Number.isFinite(state.totalRainfallDelivered) && state.totalRainfallDelivered >= 0
        ? state.totalRainfallDelivered
        : 0,
    totalCloudbursts: Math.max(0, state.totalCloudbursts | 0),
  };
}

export function restoreLivingWeatherCloudsSnapshot(
  grid: LivingTerrainGrid,
  state: LivingWeatherCloudsState | null,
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

  const raw = snapshot as Partial<LivingWeatherCloudsSnapshot>;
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

  let decodedVapor: Uint8Array | null = null;
  if (typeof raw.vaporDensityB64 === 'string' && raw.vaporDensityB64.length > 0) {
    decodedVapor = decodeBase64ToBytes(raw.vaporDensityB64);
    if (!decodedVapor || decodedVapor.length !== state.cellCount) {
      return false;
    }
  }

  let decodedCloud: Uint8Array | null = null;
  if (typeof raw.cloudMassB64 === 'string' && raw.cloudMassB64.length > 0) {
    decodedCloud = decodeBase64ToBytes(raw.cloudMassB64);
    if (!decodedCloud || decodedCloud.length !== state.cellCount) {
      return false;
    }
  }

  let decodedWet: Uint8Array | null = null;
  if (typeof raw.wetSheenB64 === 'string' && raw.wetSheenB64.length > 0) {
    decodedWet = decodeBase64ToBytes(raw.wetSheenB64);
    if (!decodedWet || decodedWet.length !== state.cellCount) {
      return false;
    }
  }

  if (typeof raw.enabled === 'boolean') {
    state.enabled = raw.enabled;
  }

  if (decodedVapor) {
    for (let i = 0; i < state.cellCount; i += 1) {
      state.vaporDensity[i] = (decodedVapor[i] / 255) * 1.25;
    }
  }

  if (decodedCloud) {
    for (let i = 0; i < state.cellCount; i += 1) {
      const m = decodedCloud[i] / 255;
      state.cloudMass01[i] = m;
      state.rainRate01[i] = m > 0.36 ? clamp01((m - 0.36) * 1.55) : 0;
    }
  }

  if (decodedWet) {
    for (let i = 0; i < state.cellCount; i += 1) {
      state.wetSheen01[i] = decodedWet[i] / 255;
    }
  }

  state.totalRainfallDelivered =
    typeof raw.totalRainfallDelivered === 'number' &&
    Number.isFinite(raw.totalRainfallDelivered) &&
    raw.totalRainfallDelivered >= 0
      ? raw.totalRainfallDelivered
      : 0;

  state.totalCloudbursts =
    typeof raw.totalCloudbursts === 'number' &&
    Number.isFinite(raw.totalCloudbursts) &&
    raw.totalCloudbursts >= 0
      ? Math.floor(raw.totalCloudbursts)
      : 0;

  rebuildActiveWeatherPools(
    grid,
    state,
    null,
    null,
    0.05,
    DEFAULT_CLOUD_ALTITUDE_BASE,
    DEFAULT_WEATHER_SPRING_STIFFNESS,
    DEFAULT_WEATHER_SPRING_DAMPING,
    true,
  );
  state.tick += 1;
  return true;
}

export function resetLivingWeatherCloudsState(state: LivingWeatherCloudsState | null): void {
  if (!state) return;
  state.vaporDensity.fill(0);
  state.nextVaporDensity.fill(0);
  state.cloudMass01.fill(0);
  state.rainRate01.fill(0);
  state.wetSheen01.fill(0);
  state.cloudScale.fill(0);
  state.cloudVelocity.fill(0);
  state.activeCloudCellX.fill(0);
  state.activeCloudCellZ.fill(0);
  state.activeCloudAltitude.fill(0);
  state.activeCloudMass.fill(0);
  state.activeCloudDriftX.fill(0);
  state.activeCloudDriftZ.fill(0);
  state.activeCloudPhase.fill(0);
  state.rainShaftX.fill(0);
  state.rainShaftTopY.fill(0);
  state.rainShaftGroundY.fill(0);
  state.rainShaftZ.fill(0);
  state.rainShaftSlantX.fill(0);
  state.rainShaftSlantZ.fill(0);
  state.rainShaftIntensity01.fill(0);
  state.rainShaftPhase.fill(0);
  state.rippleX.fill(0);
  state.rippleY.fill(0);
  state.rippleZ.fill(0);
  state.rippleIntensity01.fill(0);
  state.ripplePhase.fill(0);
  state.activeCloudCount = 0;
  state.activeRainShaftCount = 0;
  state.activeRippleCount = 0;
  state.stormBoost01 = 0;
  state.isFreezingPrecipitation = false;
  state.rainCellCount = 0;
  state.cloudCellCount = 0;
  state.totalRainfallDelivered = 0;
  state.totalCloudbursts = 0;
  state.peakCloudMass01 = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;
}

export function disposeLivingWeatherCloudsState(state: LivingWeatherCloudsState | null): void {
  resetLivingWeatherCloudsState(state);
}

export function disposeLivingWeatherResources(
  ...resources: Array<{ dispose?: () => void } | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}
