import * as THREE from 'three';
import {
  type LivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
} from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';
import type { LivingSnowAccumulationState } from './livingSnowAccumulationEngine';
import type { LivingGeothermalVentsState } from './livingGeothermalVentsEngine';
import type { LivingStormAuroraState } from './livingStormAuroraEngine';
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
} from './livingTerrainStorageEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_VOLCANISM_SCHEMA_VERSION = 2 as const;

export const MAX_LIVING_VOLCANIC_VENTS = 6;
export const MAX_LIVING_LAVA_TONGUES = 48;
export const MAX_LIVING_VOLCANIC_EMBERS = 64;
export const MAX_VOLCANISM_DELTA_SEC = 0.25;

export const DEFAULT_LAVA_SPREAD_RATE = 0.55;
export const DEFAULT_LAVA_COOLING_RATE = 0.085;
export const DEFAULT_LAVA_SPRING_STIFFNESS = 18;
export const DEFAULT_LAVA_SPRING_DAMPING = 5.6;

export interface LivingTectonicVolcanismState {
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly ventCapacity: number;
  readonly lavaCapacity: number;
  readonly emberCapacity: number;

  magmaPressure01: Float32Array;
  lavaDepth01: Float32Array;
  nextLavaDepth01: Float32Array;
  basaltCrust01: Float32Array;
  lavaScale: Float32Array;
  lavaVelocity: Float32Array;
  originalHeights: Float32Array;

  ventCellX: Int32Array;
  ventCellZ: Int32Array;
  ventRadius: Float32Array;
  ventActivity01: Float32Array;
  ventPhase: Float32Array;
  activeVentCount: number;

  lavaCellX: Int32Array;
  lavaCellZ: Int32Array;
  lavaHeadingRad: Float32Array;
  lavaSlopeRad: Float32Array;
  lavaHeat01: Float32Array;
  activeLavaCount: number;

  emberAnchorX: Float32Array;
  emberAnchorY: Float32Array;
  emberAnchorZ: Float32Array;
  emberLife01: Float32Array;
  emberSpeed: Float32Array;
  emberPhase: Float32Array;
  emberScale: Float32Array;
  activeEmberCount: number;

  enabled: boolean;
  eruptionBoost01: number;
  magmaGlowWorldX: number;
  magmaGlowWorldY: number;
  magmaGlowWorldZ: number;
  magmaGlowIntensity01: number;
  activeLavaCellCount: number;
  basaltCellCount: number;
  peakMagma01: number;
  totalEruptions: number;
  totalQuenchedCells: number;
  heightRevision: number;
  elapsedSimTime: number;
  tick: number;
}

export interface CreateLivingTectonicVolcanismOptions {
  enabled?: boolean;
  seedVents?: boolean;
  flow?: LivingWaterFlowState | null;
  geothermal?: LivingGeothermalVentsState | null;
  targetVentCount?: number;
}

export interface StepLivingTectonicVolcanismOptions {
  flow?: LivingWaterFlowState | null;
  moisture?: LivingSoilMoistureState | null;
  snow?: LivingSnowAccumulationState | null;
  geothermal?: LivingGeothermalVentsState | null;
  stormAurora?: LivingStormAuroraState | null;
  lavaSpreadRate?: number;
  lavaCoolingRate?: number;
  springStiffness?: number;
  springDamping?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
}

export interface WriteVolcanismMatricesOptions {
  prefersReducedMotion?: boolean;
  pulseAmplitude?: number;
  scaleMultiplier?: number;
}

export interface ApplyVolcanismToTerrainColorsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  volcanism: LivingTectonicVolcanismState;
  basaltRgb?: readonly [number, number, number];
  magmaFissureRgb?: readonly [number, number, number];
}

export interface LivingTectonicVolcanismSummary {
  enabled: boolean;
  activeVentCount: number;
  activeLavaCount: number;
  activeEmberCount: number;
  activeLavaCellCount: number;
  basaltCellCount: number;
  lavaCoveragePercent: number;
  basaltCoveragePercent: number;
  peakMagmaPercent: number;
  totalEruptions: number;
  totalQuenchedCells: number;
  isErupting: boolean;
  statusFa: string;
}

export interface LivingTectonicVolcanismSnapshot {
  schemaVersion: 2;
  width: number;
  height: number;
  enabled: boolean;
  magmaPressureB64: string;
  lavaDepthB64: string;
  basaltCrustB64: string;
  totalEruptions: number;
  totalQuenchedCells: number;
}

const DEFAULT_BASALT_RGB: readonly [number, number, number] = [0.16, 0.16, 0.19];
const DEFAULT_MAGMA_FISSURE_RGB: readonly [number, number, number] = [0.98, 0.34, 0.08];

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

function seedInitialVolcanicVents(
  grid: LivingTerrainGrid,
  state: LivingTectonicVolcanismState,
  flow: LivingWaterFlowState | null,
  geothermal: LivingGeothermalVentsState | null,
  targetCount: number,
): void {
  const width = state.width;
  const height = state.height;
  const clampedTarget = clampRange(Math.round(targetCount), 1, state.ventCapacity);
  const waterArr = flow && flow.waterDepth.length >= state.cellCount ? flow.waterDepth : null;
  const heatArr =
    geothermal && geothermal.heatField01.length >= state.cellCount ? geothermal.heatField01 : null;
  const hSpan = Math.max(1, grid.maxHeight - grid.minHeight);

  let vents = 0;
  for (let pass = 0; pass < 2 && vents < clampedTarget; pass += 1) {
    for (let z = 3; z < height - 3 && vents < clampedTarget; z += 1) {
      for (let x = 3; x < width - 3 && vents < clampedTarget; x += 1) {
        const idx = z * width + x;
        const h = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
        const elev01 = clamp01((h - grid.minHeight) / hSpan);
        const water = waterArr ? clamp01(waterArr[idx]) : 0;
        if (water > 0.06) continue;

        let tooClose = false;
        for (let v = 0; v < vents; v += 1) {
          const dx = state.ventCellX[v] - x;
          const dz = state.ventCellZ[v] - z;
          if (dx * dx + dz * dz < 16) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        const heat = heatArr ? clamp01(heatArr[idx]) : 0;
        const hash = deterministicCellHash01(x, z, 5107 + pass * 211);
        const affinity = elev01 * 0.65 + heat * 0.35;
        const threshold = pass === 0 ? 0.62 : 0.45;
        if ((pass === 0 && affinity < 0.48) || hash < threshold) continue;

        state.ventCellX[vents] = x;
        state.ventCellZ[vents] = z;
        state.ventRadius[vents] = 0.72 + deterministicCellHash01(x, z, 5309) * 0.42;
        state.ventActivity01[vents] = clampRange(0.55 + affinity * 0.4, 0.42, 0.96);
        state.ventPhase[vents] = deterministicCellHash01(x, z, 5519) * Math.PI * 2;

        for (let oz = -1; oz <= 1; oz += 1) {
          for (let ox = -1; ox <= 1; ox += 1) {
            const nx = x + ox;
            const nz = z + oz;
            if (nx < 0 || nz < 0 || nx >= width || nz >= height) continue;
            const nIdx = nz * width + nx;
            const falloff = ox === 0 && oz === 0 ? 1.0 : ox === 0 || oz === 0 ? 0.56 : 0.32;
            state.magmaPressure01[nIdx] = Math.max(
              state.magmaPressure01[nIdx],
              clamp01(0.74 * falloff),
            );
            state.basaltCrust01[nIdx] = Math.max(
              state.basaltCrust01[nIdx],
              clamp01(0.62 * falloff),
            );
            if (ox === 0 && oz === 0) {
              state.lavaDepth01[nIdx] = Math.max(state.lavaDepth01[nIdx], 0.48);
              state.lavaScale[nIdx] = 0.72;
            }
          }
        }
        vents += 1;
      }
    }
  }

  // Fallback center-highland vent if terrain is totally flat or tiny
  if (vents === 0 && width >= 4 && height >= 4) {
    const cx = Math.floor(width * 0.45);
    const cz = Math.floor(height * 0.45);
    const idx = cz * width + cx;
    state.ventCellX[0] = cx;
    state.ventCellZ[0] = cz;
    state.ventRadius[0] = 0.85;
    state.ventActivity01[0] = 0.68;
    state.ventPhase[0] = 0.8;
    state.magmaPressure01[idx] = 0.78;
    state.basaltCrust01[idx] = 0.65;
    state.lavaDepth01[idx] = 0.5;
    state.lavaScale[idx] = 0.74;
    vents = 1;
  }

  state.activeVentCount = vents;
}

function rebuildVolcanicPools(
  grid: LivingTerrainGrid,
  state: LivingTectonicVolcanismState,
  dt: number,
  stiffness: number,
  damping: number,
  reducedMotion: boolean,
): void {
  const width = state.width;
  const height = state.height;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  let activeLava = 0;
  let lavaCells = 0;
  let basaltCells = 0;
  let peakMagma = 0;
  let glowSumX = 0;
  let glowSumY = 0;
  let glowSumZ = 0;
  let glowWeightSum = 0;

  for (let z = 1; z < height - 1; z += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      const magma = clamp01(state.magmaPressure01[idx]);
      const lava = clamp01(state.lavaDepth01[idx]);
      const basalt = clamp01(state.basaltCrust01[idx]);

      if (magma > peakMagma) peakMagma = magma;
      if (lava > peakMagma) peakMagma = lava;
      if (lava >= 0.08) lavaCells += 1;
      if (basalt >= 0.1) basaltCells += 1;

      const targetScale = lava >= 0.09 ? clampRange(0.32 + lava * 0.85, 0.25, 1.25) : 0;
      if (reducedMotion) {
        state.lavaScale[idx] = targetScale;
        state.lavaVelocity[idx] = 0;
      } else {
        const accel =
          (targetScale - state.lavaScale[idx]) * stiffness - state.lavaVelocity[idx] * damping;
        state.lavaVelocity[idx] += accel * dt;
        state.lavaScale[idx] = clampRange(
          state.lavaScale[idx] + state.lavaVelocity[idx] * dt,
          0,
          1.34,
        );
      }

      if (state.enabled && state.lavaScale[idx] > 0.08 && activeLava < state.lavaCapacity) {
        const hCenter = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
        const hLeft = Number.isFinite(grid.heights[idx - 1]) ? grid.heights[idx - 1] : hCenter;
        const hRight = Number.isFinite(grid.heights[idx + 1]) ? grid.heights[idx + 1] : hCenter;
        const hUp = Number.isFinite(grid.heights[idx - width]) ? grid.heights[idx - width] : hCenter;
        const hDown = Number.isFinite(grid.heights[idx + width]) ? grid.heights[idx + width] : hCenter;

        const gradX = (hLeft - hRight) / (2 * cellSize);
        const gradZ = (hUp - hDown) / (2 * cellSize);
        const slopeMag = Math.hypot(gradX, gradZ);

        state.lavaCellX[activeLava] = x;
        state.lavaCellZ[activeLava] = z;
        state.lavaHeadingRad[activeLava] =
          slopeMag > 0.02
            ? Math.atan2(gradZ, gradX)
            : deterministicCellHash01(x, z, 6011) * Math.PI * 2;
        state.lavaSlopeRad[activeLava] = clampRange(Math.atan(slopeMag) * 0.55, 0, 0.65);
        state.lavaHeat01[activeLava] = clampRange(lava * 0.72 + magma * 0.28, 0.1, 1);
        activeLava += 1;

        if (lava >= 0.16) {
          const w = lava;
          glowSumX += (x * cellSize - halfSpanX) * w;
          glowSumY += (hCenter + 1.2) * w;
          glowSumZ += (z * cellSize - halfSpanZ) * w;
          glowWeightSum += w;
        }
      }
    }
  }

  // Fallback magma light anchor at primary vent
  if (glowWeightSum <= 0 && state.activeVentCount > 0) {
    const vx = state.ventCellX[0];
    const vz = state.ventCellZ[0];
    const vIdx = vz * width + vx;
    const vh = vIdx >= 0 && vIdx < state.cellCount && Number.isFinite(grid.heights[vIdx])
      ? grid.heights[vIdx]
      : 2;
    state.magmaGlowWorldX = vx * cellSize - halfSpanX;
    state.magmaGlowWorldY = vh + 1.4;
    state.magmaGlowWorldZ = vz * cellSize - halfSpanZ;
  } else if (glowWeightSum > 0) {
    state.magmaGlowWorldX = glowSumX / glowWeightSum;
    state.magmaGlowWorldY = glowSumY / glowWeightSum;
    state.magmaGlowWorldZ = glowSumZ / glowWeightSum;
  }

  state.magmaGlowIntensity01 =
    state.enabled && activeLava > 0
      ? clampRange(peakMagma * 0.75 + state.eruptionBoost01 * 0.45, 0.15, 1.1)
      : 0;
  state.activeLavaCount = activeLava;
  state.activeLavaCellCount = lavaCells;
  state.basaltCellCount = basaltCells;
  state.peakMagma01 = peakMagma;

  // Populate rising volcanic ember plumes above active vents (zero allocations)
  if (!state.enabled || state.activeVentCount <= 0) {
    state.activeEmberCount = 0;
    return;
  }

  let emberCount = 0;
  const embersPerVent = Math.max(
    4,
    Math.floor(state.emberCapacity / Math.max(1, state.activeVentCount)),
  );
  for (let v = 0; v < state.activeVentCount && emberCount < state.emberCapacity; v += 1) {
    const vx = state.ventCellX[v];
    const vz = state.ventCellZ[v];
    if (vx < 0 || vz < 0 || vx >= width || vz >= height) continue;
    const vIdx = vz * width + vx;
    const vh = Number.isFinite(grid.heights[vIdx]) ? grid.heights[vIdx] : 0;
    const wx = vx * cellSize - halfSpanX;
    const wz = vz * cellSize - halfSpanZ;
    const ventPower = clampRange(state.ventActivity01[v] + state.eruptionBoost01 * 0.4, 0.25, 1.2);

    for (let e = 0; e < embersPerVent && emberCount < state.emberCapacity; e += 1) {
      const h0 = deterministicCellHash01(vx + e, vz * 3 + v, 7103);
      const h1 = deterministicCellHash01(vx * 5 + v, vz + e, 7309);
      const angle = h0 * Math.PI * 2;
      const radial = h1 * 0.55 * cellSize;

      state.emberAnchorX[emberCount] = wx + Math.cos(angle) * radial;
      state.emberAnchorY[emberCount] = vh + 0.75;
      state.emberAnchorZ[emberCount] = wz + Math.sin(angle) * radial;
      state.emberLife01[emberCount] = h0;
      state.emberSpeed[emberCount] = 0.55 + h1 * 0.85 * ventPower;
      state.emberPhase[emberCount] = (h0 + h1) * Math.PI * 2;
      state.emberScale[emberCount] = clampRange(0.28 + ventPower * 0.38, 0.22, 0.82);
      emberCount += 1;
    }
  }
  state.activeEmberCount = emberCount;
}

export function createLivingTectonicVolcanismState(
  grid: LivingTerrainGrid,
  options?: CreateLivingTectonicVolcanismOptions,
): LivingTectonicVolcanismState {
  const width = Math.max(2, grid?.width | 0);
  const height = Math.max(2, grid?.height | 0);
  const cellCount = width * height;

  const originalHeights = new Float32Array(cellCount);
  if (grid?.heights) {
    for (let i = 0; i < cellCount; i += 1) {
      const h = grid.heights[i];
      originalHeights[i] = Number.isFinite(h) ? h : 0;
    }
  }

  const state: LivingTectonicVolcanismState = {
    width,
    height,
    cellCount,
    ventCapacity: MAX_LIVING_VOLCANIC_VENTS,
    lavaCapacity: MAX_LIVING_LAVA_TONGUES,
    emberCapacity: MAX_LIVING_VOLCANIC_EMBERS,

    magmaPressure01: new Float32Array(cellCount),
    lavaDepth01: new Float32Array(cellCount),
    nextLavaDepth01: new Float32Array(cellCount),
    basaltCrust01: new Float32Array(cellCount),
    lavaScale: new Float32Array(cellCount),
    lavaVelocity: new Float32Array(cellCount),
    originalHeights,

    ventCellX: new Int32Array(MAX_LIVING_VOLCANIC_VENTS),
    ventCellZ: new Int32Array(MAX_LIVING_VOLCANIC_VENTS),
    ventRadius: new Float32Array(MAX_LIVING_VOLCANIC_VENTS),
    ventActivity01: new Float32Array(MAX_LIVING_VOLCANIC_VENTS),
    ventPhase: new Float32Array(MAX_LIVING_VOLCANIC_VENTS),
    activeVentCount: 0,

    lavaCellX: new Int32Array(MAX_LIVING_LAVA_TONGUES),
    lavaCellZ: new Int32Array(MAX_LIVING_LAVA_TONGUES),
    lavaHeadingRad: new Float32Array(MAX_LIVING_LAVA_TONGUES),
    lavaSlopeRad: new Float32Array(MAX_LIVING_LAVA_TONGUES),
    lavaHeat01: new Float32Array(MAX_LIVING_LAVA_TONGUES),
    activeLavaCount: 0,

    emberAnchorX: new Float32Array(MAX_LIVING_VOLCANIC_EMBERS),
    emberAnchorY: new Float32Array(MAX_LIVING_VOLCANIC_EMBERS),
    emberAnchorZ: new Float32Array(MAX_LIVING_VOLCANIC_EMBERS),
    emberLife01: new Float32Array(MAX_LIVING_VOLCANIC_EMBERS),
    emberSpeed: new Float32Array(MAX_LIVING_VOLCANIC_EMBERS),
    emberPhase: new Float32Array(MAX_LIVING_VOLCANIC_EMBERS),
    emberScale: new Float32Array(MAX_LIVING_VOLCANIC_EMBERS),
    activeEmberCount: 0,

    enabled: options?.enabled !== false,
    eruptionBoost01: 0,
    magmaGlowWorldX: 0,
    magmaGlowWorldY: 4,
    magmaGlowWorldZ: 0,
    magmaGlowIntensity01: 0,
    activeLavaCellCount: 0,
    basaltCellCount: 0,
    peakMagma01: 0,
    totalEruptions: 0,
    totalQuenchedCells: 0,
    heightRevision: 0,
    elapsedSimTime: 0,
    tick: 0,
  };

  if (options?.seedVents !== false) {
    seedInitialVolcanicVents(
      grid,
      state,
      options?.flow ?? null,
      options?.geothermal ?? null,
      options?.targetVentCount ?? 2,
    );
  }

  rebuildVolcanicPools(
    grid,
    state,
    0.05,
    DEFAULT_LAVA_SPRING_STIFFNESS,
    DEFAULT_LAVA_SPRING_DAMPING,
    true,
  );

  return state;
}

export function setLivingTectonicVolcanismEnabled(
  state: LivingTectonicVolcanismState | null,
  enabled: boolean,
): boolean {
  if (!state) return false;
  state.enabled = Boolean(enabled);
  if (!state.enabled) {
    state.activeLavaCount = 0;
    state.activeEmberCount = 0;
    state.magmaGlowIntensity01 = 0;
  }
  state.tick += 1;
  return state.enabled;
}

/**
 * Advances tectonic magma pressure, cellular downslope lava flow, water-quenched basalt
 * cooling, snowmelt, and geothermal/storm coupling with zero heap allocations.
 */
export function stepLivingTectonicVolcanism(
  grid: LivingTerrainGrid,
  state: LivingTectonicVolcanismState | null,
  deltaSec: number,
  options?: StepLivingTectonicVolcanismOptions,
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

  const maxDelta = sanitizePositive(options?.maxDeltaSec, MAX_VOLCANISM_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDelta);
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const stiffness = sanitizePositive(
    options?.springStiffness,
    DEFAULT_LAVA_SPRING_STIFFNESS,
    120,
  );
  const damping = sanitizePositive(
    options?.springDamping,
    DEFAULT_LAVA_SPRING_DAMPING,
    40,
  );

  if (!reducedMotion) {
    state.elapsedSimTime += dt;
  }

  const flow = options?.flow ?? null;
  const moisture = options?.moisture ?? null;
  const snow = options?.snow ?? null;
  const geothermal = options?.geothermal ?? null;
  const stormAurora = options?.stormAurora ?? null;

  if (!state.enabled) {
    state.eruptionBoost01 = Math.max(0, state.eruptionBoost01 - dt * 0.45);
    rebuildVolcanicPools(grid, state, dt, stiffness, damping, reducedMotion);
    state.tick += 1;
    return true;
  }

  const width = state.width;
  const height = state.height;
  const spreadRate = sanitizePositive(options?.lavaSpreadRate, DEFAULT_LAVA_SPREAD_RATE, 2.5);
  const coolingRate = sanitizePositive(options?.lavaCoolingRate, DEFAULT_LAVA_COOLING_RATE, 1.0);
  const minH = Number.isFinite(grid.minHeight) ? grid.minHeight : 0;
  const maxH = Number.isFinite(grid.maxHeight) ? grid.maxHeight : 12;

  const waterArr = flow && flow.waterDepth.length >= state.cellCount ? flow.waterDepth : null;
  const moistureArr =
    moisture && moisture.moisture.length >= state.cellCount ? moisture.moisture : null;
  const snowArr = snow && snow.snowDepth.length >= state.cellCount ? snow.snowDepth : null;
  const geoHeatArr =
    geothermal && geothermal.heatField01.length >= state.cellCount
      ? geothermal.heatField01
      : null;

  // Inject molten magma from active tectonic vents
  for (let v = 0; v < state.activeVentCount; v += 1) {
    const vx = state.ventCellX[v];
    const vz = state.ventCellZ[v];
    if (vx < 1 || vz < 1 || vx >= width - 1 || vz >= height - 1) continue;
    const vIdx = vz * width + vx;
    const pulse = reducedMotion
      ? 1
      : 0.78 + 0.22 * Math.sin(state.elapsedSimTime * 1.4 + state.ventPhase[v]);
    const supply = (0.18 + state.eruptionBoost01 * 0.55) * state.ventActivity01[v] * pulse * dt;
    state.magmaPressure01[vIdx] = clamp01(state.magmaPressure01[vIdx] + supply * 0.75);
    state.lavaDepth01[vIdx] = clamp01(state.lavaDepth01[vIdx] + supply);
  }

  state.nextLavaDepth01.set(state.lavaDepth01);
  let heightsModified = false;

  // Cellular downslope lava spread & cooling/quenching
  for (let z = 1; z < height - 1; z += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      const lava = clamp01(state.lavaDepth01[idx]);
      if (lava <= 0.005) continue;

      const hHere = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
      const surfaceHere = hHere + lava * 0.45;

      // Find steepest downslope cardinal neighbor
      let bestNIdx = -1;
      let bestDrop = 0;
      const nIndices0 = idx - 1;
      const nIndices1 = idx + 1;
      const nIndices2 = idx - width;
      const nIndices3 = idx + width;

      const drop0 = surfaceHere - ((Number.isFinite(grid.heights[nIndices0]) ? grid.heights[nIndices0] : hHere) + state.lavaDepth01[nIndices0] * 0.45);
      if (drop0 > bestDrop) { bestDrop = drop0; bestNIdx = nIndices0; }

      const drop1 = surfaceHere - ((Number.isFinite(grid.heights[nIndices1]) ? grid.heights[nIndices1] : hHere) + state.lavaDepth01[nIndices1] * 0.45);
      if (drop1 > bestDrop) { bestDrop = drop1; bestNIdx = nIndices1; }

      const drop2 = surfaceHere - ((Number.isFinite(grid.heights[nIndices2]) ? grid.heights[nIndices2] : hHere) + state.lavaDepth01[nIndices2] * 0.45);
      if (drop2 > bestDrop) { bestDrop = drop2; bestNIdx = nIndices2; }

      const drop3 = surfaceHere - ((Number.isFinite(grid.heights[nIndices3]) ? grid.heights[nIndices3] : hHere) + state.lavaDepth01[nIndices3] * 0.45);
      if (drop3 > bestDrop) { bestDrop = drop3; bestNIdx = nIndices3; }

      if (bestNIdx >= 0 && bestDrop > 0.04) {
        const flowAmt = Math.min(lava * 0.48, bestDrop * spreadRate * dt * 0.35);
        state.nextLavaDepth01[idx] = Math.max(0, state.nextLavaDepth01[idx] - flowAmt);
        state.nextLavaDepth01[bestNIdx] = clamp01(state.nextLavaDepth01[bestNIdx] + flowAmt);
      }

      // Water quenching -> rapid obsidian/basalt crust + slight volcanic delta uplift
      const waterDepth = waterArr ? clamp01(waterArr[idx]) : 0;
      if (waterDepth > 0.04 && lava > 0.05) {
        const quenched = Math.min(state.nextLavaDepth01[idx], lava * (0.45 + waterDepth * 0.35) * dt * 3.2);
        if (quenched > 0.002) {
          state.nextLavaDepth01[idx] = Math.max(0, state.nextLavaDepth01[idx] - quenched);
          state.basaltCrust01[idx] = clamp01(state.basaltCrust01[idx] + quenched * 1.45);
          if (waterArr) {
            waterArr[idx] = Math.max(0, waterArr[idx] - quenched * 0.35);
          }
          const deltaH = Math.min(0.018, quenched * 0.06);
          if (deltaH > 0.0005) {
            grid.heights[idx] = clampRange(hHere + deltaH, minH, maxH);
            heightsModified = true;
          }
          state.totalQuenchedCells += 1;
        }
      } else {
        // Ambient cooling into basalt crust
        const cooled = Math.min(state.nextLavaDepth01[idx], coolingRate * dt * (0.38 + (1 - lava) * 0.5));
        state.nextLavaDepth01[idx] = Math.max(0, state.nextLavaDepth01[idx] - cooled);
        if (cooled > 0.001) {
          state.basaltCrust01[idx] = clamp01(state.basaltCrust01[idx] + cooled * 0.55);
        }
      }

      // Snowmelt & geothermal coupling
      if (snowArr && snowArr[idx] > 0) {
        const melted = Math.min(snowArr[idx], lava * dt * 0.85);
        snowArr[idx] = Math.max(0, snowArr[idx] - melted);
        if (moistureArr) {
          moistureArr[idx] = clamp01(moistureArr[idx] + melted * 0.25);
        }
      }
      if (geoHeatArr) {
        geoHeatArr[idx] = clamp01(Math.max(geoHeatArr[idx], lava * 0.65));
      }
      state.magmaPressure01[idx] = clamp01(
        state.magmaPressure01[idx] * (1 - dt * 0.14) + lava * 0.12 * dt,
      );
    }
  }

  for (let i = 0; i < state.cellCount; i += 1) {
    state.lavaDepth01[i] = clamp01(state.nextLavaDepth01[i]);
  }

  if (heightsModified) {
    recomputeTerrainSlopesAndSoil(grid);
    state.heightRevision += 1;
  }

  if (stormAurora && state.eruptionBoost01 > 0.25) {
    stormAurora.stormBoost01 = clamp01(stormAurora.stormBoost01 + state.eruptionBoost01 * dt * 0.16);
  }

  state.eruptionBoost01 = Math.max(0, state.eruptionBoost01 - dt * 0.28);
  rebuildVolcanicPools(grid, state, dt, stiffness, damping, reducedMotion);
  state.tick += 1;
  return true;
}

/**
 * Triggers a tectonic magma eruption across active volcanic vents, uplifting crater cones,
 * releasing molten lava tongues and glowing embers while preserving the caller's `enabled` flag.
 */
export function triggerVolcanicEruptionBurst(
  grid: LivingTerrainGrid,
  state: LivingTectonicVolcanismState | null,
  intensity01 = 0.92,
  options?: StepLivingTectonicVolcanismOptions,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  const safeIntensity = clampRange(intensity01, 0.35, 1.0);
  const wasEnabled = state.enabled;
  state.enabled = true;
  state.eruptionBoost01 = Math.max(state.eruptionBoost01, safeIntensity);
  state.totalEruptions += 1;

  if (state.activeVentCount <= 0) {
    seedInitialVolcanicVents(grid, state, options?.flow ?? null, options?.geothermal ?? null, 2);
  }

  const width = state.width;
  const height = state.height;
  const minH = Number.isFinite(grid.minHeight) ? grid.minHeight : 0;
  const maxH = Number.isFinite(grid.maxHeight) ? grid.maxHeight : 12;
  const snowArr =
    options?.snow && options.snow.snowDepth.length >= state.cellCount
      ? options.snow.snowDepth
      : null;
  const geoHeatArr =
    options?.geothermal && options.geothermal.heatField01.length >= state.cellCount
      ? options.geothermal.heatField01
      : null;

  let uplifted = false;
  for (let v = 0; v < state.activeVentCount; v += 1) {
    const cx = state.ventCellX[v];
    const cz = state.ventCellZ[v];
    state.ventActivity01[v] = clampRange(0.75 + safeIntensity * 0.25, 0.5, 1.0);

    for (let oz = -2; oz <= 2; oz += 1) {
      for (let ox = -2; ox <= 2; ox += 1) {
        const nx = cx + ox;
        const nz = cz + oz;
        if (nx < 1 || nz < 1 || nx >= width - 1 || nz >= height - 1) continue;
        const dist = Math.hypot(ox, oz);
        if (dist > 2.3) continue;

        const nIdx = nz * width + nx;
        const falloff = clamp01(1 - dist / 2.4);
        state.magmaPressure01[nIdx] = clamp01(state.magmaPressure01[nIdx] + safeIntensity * falloff * 0.72);
        state.lavaDepth01[nIdx] = clamp01(state.lavaDepth01[nIdx] + safeIntensity * falloff * 0.68);
        state.basaltCrust01[nIdx] = clamp01(state.basaltCrust01[nIdx] + falloff * 0.24);

        // Subtle volcanic cone rim uplift (crater rim slightly higher than center throat)
        const rimFactor = dist >= 0.9 && dist <= 1.5 ? 1.0 : dist < 0.5 ? 0.35 : 0.45;
        const uplift = safeIntensity * falloff * rimFactor * 0.22;
        if (uplift > 0.01) {
          const curH = Number.isFinite(grid.heights[nIdx]) ? grid.heights[nIdx] : 0;
          grid.heights[nIdx] = clampRange(curH + uplift, minH, maxH);
          uplifted = true;
        }

        if (snowArr) {
          snowArr[nIdx] = Math.max(0, snowArr[nIdx] - safeIntensity * falloff * 0.45);
        }
        if (geoHeatArr) {
          geoHeatArr[nIdx] = clamp01(Math.max(geoHeatArr[nIdx], safeIntensity * falloff));
        }
      }
    }
  }

  if (uplifted) {
    recomputeTerrainSlopesAndSoil(grid);
    state.heightRevision += 1;
  }

  if (options?.stormAurora) {
    options.stormAurora.stormBoost01 = clamp01(
      options.stormAurora.stormBoost01 + safeIntensity * 0.24,
    );
  }

  rebuildVolcanicPools(
    grid,
    state,
    0.05,
    sanitizePositive(options?.springStiffness, DEFAULT_LAVA_SPRING_STIFFNESS, 120),
    sanitizePositive(options?.springDamping, DEFAULT_LAVA_SPRING_DAMPING, 40),
    true,
  );

  state.enabled = wasEnabled;
  if (!state.enabled) {
    state.activeLavaCount = 0;
    state.activeEmberCount = 0;
    state.magmaGlowIntensity01 = 0;
  }
  state.tick += 1;
  return true;
}

/**
 * Rapidly cools all active molten lava streams into dark solidified basalt/obsidian crust
 * without disturbing terrain heightmap geometry.
 */
export function quenchVolcanicLavaToBasalt(
  grid: LivingTerrainGrid,
  state: LivingTectonicVolcanismState | null,
): number {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return 0;
  }

  let quenchedCount = 0;
  for (let i = 0; i < state.cellCount; i += 1) {
    const lava = clamp01(state.lavaDepth01[i]);
    if (lava > 0.02) {
      state.basaltCrust01[i] = clamp01(state.basaltCrust01[i] + lava * 0.92 + 0.15);
      quenchedCount += 1;
    }
    state.lavaDepth01[i] = 0;
    state.nextLavaDepth01[i] = 0;
    state.lavaScale[i] = 0;
    state.lavaVelocity[i] = 0;
    state.magmaPressure01[i] = Math.min(state.magmaPressure01[i], 0.22);
  }

  state.eruptionBoost01 = 0;
  state.totalQuenchedCells += quenchedCount;
  rebuildVolcanicPools(
    grid,
    state,
    0.05,
    DEFAULT_LAVA_SPRING_STIFFNESS,
    DEFAULT_LAVA_SPRING_DAMPING,
    true,
  );
  state.tick += 1;
  return quenchedCount;
}

/**
 * Restores baseline terrain relief prior to volcanic uplift and resets lava/basalt/embers.
 */
export function resetLivingTectonicVolcanism(
  grid: LivingTerrainGrid,
  state: LivingTectonicVolcanismState | null,
  options?: CreateLivingTectonicVolcanismOptions,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  for (let i = 0; i < state.cellCount; i += 1) {
    grid.heights[i] = state.originalHeights[i];
  }
  recomputeTerrainSlopesAndSoil(grid);
  state.heightRevision += 1;

  state.magmaPressure01.fill(0);
  state.lavaDepth01.fill(0);
  state.nextLavaDepth01.fill(0);
  state.basaltCrust01.fill(0);
  state.lavaScale.fill(0);
  state.lavaVelocity.fill(0);
  state.activeVentCount = 0;
  state.activeLavaCount = 0;
  state.activeEmberCount = 0;
  state.eruptionBoost01 = 0;
  state.magmaGlowIntensity01 = 0;
  state.totalEruptions = 0;
  state.totalQuenchedCells = 0;

  if (options?.seedVents !== false) {
    seedInitialVolcanicVents(
      grid,
      state,
      options?.flow ?? null,
      options?.geothermal ?? null,
      options?.targetVentCount ?? 2,
    );
  }

  rebuildVolcanicPools(
    grid,
    state,
    0.05,
    DEFAULT_LAVA_SPRING_STIFFNESS,
    DEFAULT_LAVA_SPRING_DAMPING,
    true,
  );
  state.tick += 1;
  return true;
}

/**
 * Zero-allocation terrain vertex color tinting for cooled dark basalt crust
 * and glowing magma fissure veins.
 */
export function applyVolcanismToTerrainColors(
  params: ApplyVolcanismToTerrainColorsParams,
): number {
  const geometry = params?.geometry;
  const grid = params?.grid;
  const volcanism = params?.volcanism;
  if (
    !geometry ||
    !grid ||
    !volcanism ||
    grid.width !== volcanism.width ||
    grid.height !== volcanism.height
  ) {
    return 0;
  }

  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr || !(colorAttr.array instanceof Float32Array)) {
    return 0;
  }

  const colorArray = colorAttr.array;
  const cellCount = volcanism.cellCount;
  if (colorArray.length < cellCount * 3) {
    return 0;
  }

  const basaltRgb = params.basaltRgb ?? DEFAULT_BASALT_RGB;
  const magmaRgb = params.magmaFissureRgb ?? DEFAULT_MAGMA_FISSURE_RGB;

  let tintedCount = 0;
  for (let i = 0; i < cellCount; i += 1) {
    const basalt01 = clamp01(volcanism.basaltCrust01[i]);
    const lava01 = clamp01(volcanism.lavaDepth01[i]);
    if (basalt01 <= 0.04 && lava01 <= 0.04) continue;

    const offset = i * 3;
    let r = colorArray[offset];
    let g = colorArray[offset + 1];
    let b = colorArray[offset + 2];

    if (basalt01 > 0.04) {
      const k = basalt01 * 0.72;
      r += (basaltRgb[0] - r) * k;
      g += (basaltRgb[1] - g) * k;
      b += (basaltRgb[2] - b) * k;
    }

    if (lava01 > 0.04) {
      const k = clampRange(lava01 * 0.88, 0, 0.92);
      r += (magmaRgb[0] - r) * k;
      g += (magmaRgb[1] - g) * k;
      b += (magmaRgb[2] - b) * k;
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
 * Writes grounded composite volcanic cone caldera matrices into a pre-allocated Float32Array.
 * Zero heap allocations.
 */
export function writeLivingVolcanicConeMatrices(
  grid: LivingTerrainGrid,
  state: LivingTectonicVolcanismState,
  matrices: Float32Array,
  options?: WriteVolcanismMatricesOptions,
): number {
  if (
    !grid ||
    !state ||
    !(matrices instanceof Float32Array) ||
    matrices.length < MATRIX_ELEMENT_COUNT ||
    grid.width !== state.width ||
    grid.height !== state.height ||
    !state.enabled
  ) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeVentCount, state.ventCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;
  const scaleMult = clampRange(
    typeof options?.scaleMultiplier === 'number' && Number.isFinite(options.scaleMultiplier)
      ? options.scaleMultiplier
      : 1,
    0.2,
    2.0,
  );

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const cx = state.ventCellX[i];
    const cz = state.ventCellZ[i];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const idx = cz * grid.width + cx;
    const groundY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    const radius = clampRange(state.ventRadius[i], 0.45, 1.5);
    const activity = clampRange(state.ventActivity01[i], 0.25, 1.0);
    const breathe = reducedMotion ? 1 : 1 + Math.sin(t * 2.1 + state.ventPhase[i]) * 0.045;

    const worldX = cx * cellSize - halfSpanX;
    const worldZ = cz * cellSize - halfSpanZ;
    const sx = cellSize * radius * 1.15 * scaleMult;
    const sy = cellSize * (0.72 + activity * 0.45) * breathe * scaleMult;

    _scratchPos.set(worldX, Math.max(0, groundY - 0.14 * scaleMult), worldZ);
    _scratchEuler.set(0, state.ventPhase[i], 0);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(sx, sy, sx);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes terrain-hugging molten lava stream tongue matrices into a pre-allocated Float32Array.
 * Zero heap allocations.
 */
export function writeLivingLavaFlowMatrices(
  grid: LivingTerrainGrid,
  state: LivingTectonicVolcanismState,
  matrices: Float32Array,
  options?: WriteVolcanismMatricesOptions,
): number {
  if (
    !grid ||
    !state ||
    !(matrices instanceof Float32Array) ||
    matrices.length < MATRIX_ELEMENT_COUNT ||
    grid.width !== state.width ||
    grid.height !== state.height ||
    !state.enabled
  ) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeLavaCount, state.lavaCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const pulseAmp = reducedMotion
    ? 0
    : clampRange(
        typeof options?.pulseAmplitude === 'number' && Number.isFinite(options.pulseAmplitude)
          ? options.pulseAmplitude
          : 0.08,
        0,
        0.35,
      );
  const t = reducedMotion ? 0 : state.elapsedSimTime;
  const scaleMult = clampRange(
    typeof options?.scaleMultiplier === 'number' && Number.isFinite(options.scaleMultiplier)
      ? options.scaleMultiplier
      : 1,
    0.2,
    2.0,
  );

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const cx = state.lavaCellX[i];
    const cz = state.lavaCellZ[i];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const idx = cz * grid.width + cx;
    const groundY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    const scale01 = clampRange(state.lavaScale[idx], 0, 1.35);
    if (scale01 <= 0.05) continue;

    const heat = clamp01(state.lavaHeat01[i]);
    const pulse = reducedMotion ? 1 : 1 + Math.sin(t * 2.8 + cx * 0.7 + cz * 0.5) * pulseAmp;

    const worldX = cx * cellSize - halfSpanX;
    const worldZ = cz * cellSize - halfSpanZ;

    _scratchPos.set(worldX, groundY + 0.025, worldZ);
    _scratchEuler.set(0, -state.lavaHeadingRad[i], -state.lavaSlopeRad[i]);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(
      cellSize * (0.62 + heat * 0.42) * scale01 * pulse * Math.max(0.65, scaleMult),
      cellSize * (0.14 + heat * 0.18) * scale01 * Math.max(0.6, scaleMult),
      cellSize * (0.48 + heat * 0.32) * scale01 * Math.max(0.65, scaleMult),
    );
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes rising volcanic ember & incandescent ash plume matrices into a pre-allocated Float32Array.
 * Freezes cleanly when `prefersReducedMotion` is true. Zero heap allocations.
 */
export function writeLivingVolcanicEmberMatrices(
  state: LivingTectonicVolcanismState,
  matrices: Float32Array,
  options?: WriteVolcanismMatricesOptions,
): number {
  if (
    !state ||
    !(matrices instanceof Float32Array) ||
    matrices.length < MATRIX_ELEMENT_COUNT ||
    !state.enabled
  ) {
    return 0;
  }

  const maxSlots = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const count = Math.min(state.activeEmberCount, state.emberCapacity, maxSlots);
  if (count <= 0) return 0;

  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;
  const scaleMult = clampRange(
    typeof options?.scaleMultiplier === 'number' && Number.isFinite(options.scaleMultiplier)
      ? options.scaleMultiplier
      : 1,
    0.2,
    2.0,
  );
  const emberFactor = Math.max(0.55, scaleMult);

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const ax = state.emberAnchorX[i];
    const ay = state.emberAnchorY[i];
    const az = state.emberAnchorZ[i];
    const baseLife = clamp01(state.emberLife01[i]);
    const speed = sanitizePositive(state.emberSpeed[i], 0.7, 5);
    const phase = state.emberPhase[i];
    const baseScale = clampRange(state.emberScale[i], 0.12, 1.0) * emberFactor;

    if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(az)) continue;

    const cycle = reducedMotion ? baseLife : (baseLife + t * speed * 0.42) % 1;
    const riseY = ay + cycle * 4.4 * emberFactor;
    const driftX = reducedMotion ? 0 : Math.sin(t * 1.9 + phase) * (0.16 + cycle * 0.45) * emberFactor;
    const driftZ = reducedMotion ? 0 : Math.cos(t * 1.5 + phase) * (0.16 + cycle * 0.45) * emberFactor;
    const arcScale = baseScale * Math.sin(clampRange(cycle, 0.05, 0.95) * Math.PI);

    if (arcScale <= 0.04) continue;

    _scratchPos.set(ax + driftX, riseY, az + driftZ);
    _scratchEuler.set(reducedMotion ? 0 : t * 1.2 + phase, phase, 0);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(arcScale, arcScale * 1.35, arcScale);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function sampleLivingTectonicVolcanismSummary(
  state: LivingTectonicVolcanismState | null,
): LivingTectonicVolcanismSummary {
  if (!state || state.cellCount <= 0) {
    return {
      enabled: false,
      activeVentCount: 0,
      activeLavaCount: 0,
      activeEmberCount: 0,
      activeLavaCellCount: 0,
      basaltCellCount: 0,
      lavaCoveragePercent: 0,
      basaltCoveragePercent: 0,
      peakMagmaPercent: 0,
      totalEruptions: 0,
      totalQuenchedCells: 0,
      isErupting: false,
      statusFa: 'پوسته آرام',
    };
  }

  const lavaCoveragePercent = clampRange(
    Math.round((state.activeLavaCellCount / state.cellCount) * 100),
    0,
    100,
  );
  const basaltCoveragePercent = clampRange(
    Math.round((state.basaltCellCount / state.cellCount) * 100),
    0,
    100,
  );
  const peakMagmaPercent = clampRange(Math.round(clamp01(state.peakMagma01) * 100), 0, 100);
  const isErupting = Boolean(
    state.enabled && (state.eruptionBoost01 >= 0.25 || state.activeLavaCellCount >= 6),
  );

  let statusFa = 'پوسته آرام';
  if (!state.enabled) {
    statusFa = 'آتشفشان خفته';
  } else if (state.eruptionBoost01 >= 0.25) {
    statusFa = 'فوران ماگمایی';
  } else if (state.activeLavaCellCount > 0) {
    statusFa = 'جریان گدازه فعال';
  } else if (state.basaltCellCount > 0) {
    statusFa = 'پوسته بازالتی سرد';
  }

  return {
    enabled: Boolean(state.enabled),
    activeVentCount: Math.max(0, state.activeVentCount | 0),
    activeLavaCount: Math.max(0, state.activeLavaCount | 0),
    activeEmberCount: Math.max(0, state.activeEmberCount | 0),
    activeLavaCellCount: Math.max(0, state.activeLavaCellCount | 0),
    basaltCellCount: Math.max(0, state.basaltCellCount | 0),
    lavaCoveragePercent,
    basaltCoveragePercent,
    peakMagmaPercent,
    totalEruptions: Math.max(0, state.totalEruptions | 0),
    totalQuenchedCells: Math.max(0, state.totalQuenchedCells | 0),
    isErupting,
    statusFa,
  };
}

export function createLivingVolcanicSnapshot(
  state: LivingTectonicVolcanismState | null,
): LivingTectonicVolcanismSnapshot {
  if (!state || state.cellCount <= 0) {
    return {
      schemaVersion: LIVING_VOLCANISM_SCHEMA_VERSION,
      width: 0,
      height: 0,
      enabled: true,
      magmaPressureB64: '',
      lavaDepthB64: '',
      basaltCrustB64: '',
      totalEruptions: 0,
      totalQuenchedCells: 0,
    };
  }

  const magmaBytes = new Uint8Array(state.cellCount);
  const lavaBytes = new Uint8Array(state.cellCount);
  const basaltBytes = new Uint8Array(state.cellCount);

  for (let i = 0; i < state.cellCount; i += 1) {
    magmaBytes[i] = Math.round(clamp01(state.magmaPressure01[i]) * 255);
    lavaBytes[i] = Math.round(clamp01(state.lavaDepth01[i]) * 255);
    basaltBytes[i] = Math.round(clamp01(state.basaltCrust01[i]) * 255);
  }

  return {
    schemaVersion: LIVING_VOLCANISM_SCHEMA_VERSION,
    width: state.width,
    height: state.height,
    enabled: Boolean(state.enabled),
    magmaPressureB64: encodeBytesToBase64(magmaBytes),
    lavaDepthB64: encodeBytesToBase64(lavaBytes),
    basaltCrustB64: encodeBytesToBase64(basaltBytes),
    totalEruptions: Math.max(0, state.totalEruptions | 0),
    totalQuenchedCells: Math.max(0, state.totalQuenchedCells | 0),
  };
}

export function restoreLivingVolcanicSnapshot(
  grid: LivingTerrainGrid,
  state: LivingTectonicVolcanismState | null,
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

  const raw = snapshot as Partial<LivingTectonicVolcanismSnapshot>;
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

  let decodedMagma: Uint8Array | null = null;
  if (typeof raw.magmaPressureB64 === 'string' && raw.magmaPressureB64.length > 0) {
    decodedMagma = decodeBase64ToBytes(raw.magmaPressureB64);
    if (!decodedMagma || decodedMagma.length !== state.cellCount) return false;
  }

  let decodedLava: Uint8Array | null = null;
  if (typeof raw.lavaDepthB64 === 'string' && raw.lavaDepthB64.length > 0) {
    decodedLava = decodeBase64ToBytes(raw.lavaDepthB64);
    if (!decodedLava || decodedLava.length !== state.cellCount) return false;
  }

  let decodedBasalt: Uint8Array | null = null;
  if (typeof raw.basaltCrustB64 === 'string' && raw.basaltCrustB64.length > 0) {
    decodedBasalt = decodeBase64ToBytes(raw.basaltCrustB64);
    if (!decodedBasalt || decodedBasalt.length !== state.cellCount) return false;
  }

  if (typeof raw.enabled === 'boolean') {
    state.enabled = raw.enabled;
  }

  if (decodedMagma) {
    for (let i = 0; i < state.cellCount; i += 1) {
      state.magmaPressure01[i] = decodedMagma[i] / 255;
    }
  }
  if (decodedLava) {
    for (let i = 0; i < state.cellCount; i += 1) {
      const l = decodedLava[i] / 255;
      state.lavaDepth01[i] = l;
      state.lavaScale[i] = l >= 0.09 ? clampRange(0.32 + l * 0.85, 0.25, 1.25) : 0;
    }
  }
  if (decodedBasalt) {
    for (let i = 0; i < state.cellCount; i += 1) {
      state.basaltCrust01[i] = decodedBasalt[i] / 255;
    }
  }

  state.totalEruptions =
    typeof raw.totalEruptions === 'number' &&
    Number.isFinite(raw.totalEruptions) &&
    raw.totalEruptions >= 0
      ? Math.floor(raw.totalEruptions)
      : 0;

  state.totalQuenchedCells =
    typeof raw.totalQuenchedCells === 'number' &&
    Number.isFinite(raw.totalQuenchedCells) &&
    raw.totalQuenchedCells >= 0
      ? Math.floor(raw.totalQuenchedCells)
      : 0;

  rebuildVolcanicPools(
    grid,
    state,
    0.05,
    DEFAULT_LAVA_SPRING_STIFFNESS,
    DEFAULT_LAVA_SPRING_DAMPING,
    true,
  );
  state.tick += 1;
  return true;
}

export function resetLivingVolcanismState(state: LivingTectonicVolcanismState | null): void {
  if (!state) return;
  state.magmaPressure01.fill(0);
  state.lavaDepth01.fill(0);
  state.nextLavaDepth01.fill(0);
  state.basaltCrust01.fill(0);
  state.lavaScale.fill(0);
  state.lavaVelocity.fill(0);
  state.ventCellX.fill(0);
  state.ventCellZ.fill(0);
  state.ventRadius.fill(0);
  state.ventActivity01.fill(0);
  state.ventPhase.fill(0);
  state.lavaCellX.fill(0);
  state.lavaCellZ.fill(0);
  state.lavaHeadingRad.fill(0);
  state.lavaSlopeRad.fill(0);
  state.lavaHeat01.fill(0);
  state.emberAnchorX.fill(0);
  state.emberAnchorY.fill(0);
  state.emberAnchorZ.fill(0);
  state.emberLife01.fill(0);
  state.emberSpeed.fill(0);
  state.emberPhase.fill(0);
  state.emberScale.fill(0);
  state.activeVentCount = 0;
  state.activeLavaCount = 0;
  state.activeEmberCount = 0;
  state.eruptionBoost01 = 0;
  state.magmaGlowIntensity01 = 0;
  state.activeLavaCellCount = 0;
  state.basaltCellCount = 0;
  state.peakMagma01 = 0;
  state.totalEruptions = 0;
  state.totalQuenchedCells = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;
}

export function disposeLivingVolcanismState(state: LivingTectonicVolcanismState | null): void {
  resetLivingVolcanismState(state);
}

export function disposeLivingVolcanismResources(
  ...resources: Array<{ dispose?: () => void } | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}
