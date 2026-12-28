import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';
import type { LivingAtmosphereState } from './livingAtmosphereLightingEngine';
import type { LivingHydraulicErosionState } from './livingHydraulicErosionEngine';
import type { LivingGeothermalVentsState } from './livingGeothermalVentsEngine';
import type { LivingStormAuroraState } from './livingStormAuroraEngine';
import type { LivingTectonicVolcanismState } from './livingTectonicVolcanismEngine';
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
} from './livingTerrainStorageEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_CRYSTAL_GEODE_SCHEMA_VERSION = 2 as const;

export const MAX_LIVING_CRYSTAL_CLUSTERS = 44;
export const MAX_LIVING_GEODE_BOWLS = 12;
export const MAX_LIVING_CRYSTAL_MOTES = 64;
export const MAX_CRYSTAL_DELTA_SEC = 0.25;

export const DEFAULT_CRYSTAL_GROWTH_RATE = 0.22;
export const DEFAULT_CRYSTAL_SPRING_STIFFNESS = 16;
export const DEFAULT_CRYSTAL_SPRING_DAMPING = 5.8;

export const CRYSTAL_KIND_AMETHYST = 0;
export const CRYSTAL_KIND_TURQUOISE = 1;
export const CRYSTAL_KIND_QUARTZ = 2;

export interface LivingCrystalGeodeState {
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly clusterCapacity: number;
  readonly geodeCapacity: number;
  readonly moteCapacity: number;

  mineralRichness01: Float32Array;
  crystalGrowth01: Float32Array;
  resonanceCharge01: Float32Array;
  crystalScale: Float32Array;
  crystalVelocity: Float32Array;

  geodeCellX: Int32Array;
  geodeCellZ: Int32Array;
  geodeRadius: Float32Array;
  geodeGlow01: Float32Array;
  geodePhase: Float32Array;
  geodeYawRad: Float32Array;
  activeGeodeCount: number;

  clusterCellX: Int32Array;
  clusterCellZ: Int32Array;
  clusterTiltX: Float32Array;
  clusterTiltZ: Float32Array;
  clusterYawRad: Float32Array;
  clusterKind: Uint8Array;
  clusterEnergy01: Float32Array;
  activeClusterCount: number;

  moteAnchorX: Float32Array;
  moteAnchorY: Float32Array;
  moteAnchorZ: Float32Array;
  motePhase: Float32Array;
  moteSpeed: Float32Array;
  moteOrbitRadius: Float32Array;
  moteScale: Float32Array;
  activeMoteCount: number;

  enabled: boolean;
  surgeBoost01: number;
  resonanceGlowWorldX: number;
  resonanceGlowWorldY: number;
  resonanceGlowWorldZ: number;
  resonanceGlowIntensity01: number;
  mineralCellCount: number;
  crystalCellCount: number;
  peakResonance01: number;
  totalResonanceSurges: number;
  totalCrystalsFormed: number;
  elapsedSimTime: number;
  tick: number;
}

export interface CreateLivingCrystalGeodeOptions {
  enabled?: boolean;
  seedGeodes?: boolean;
  erosion?: LivingHydraulicErosionState | null;
  geothermal?: LivingGeothermalVentsState | null;
  stormAurora?: LivingStormAuroraState | null;
  volcanism?: LivingTectonicVolcanismState | null;
  targetGeodeCount?: number;
}

export interface StepLivingCrystalGeodesOptions {
  moisture?: LivingSoilMoistureState | null;
  atmosphere?: LivingAtmosphereState | null;
  erosion?: LivingHydraulicErosionState | null;
  geothermal?: LivingGeothermalVentsState | null;
  stormAurora?: LivingStormAuroraState | null;
  volcanism?: LivingTectonicVolcanismState | null;
  crystalGrowthRate?: number;
  springStiffness?: number;
  springDamping?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
}

export interface WriteCrystalGeodeMatricesOptions {
  prefersReducedMotion?: boolean;
  shimmerAmplitude?: number;
  scaleMultiplier?: number;
}

export interface ApplyCrystalGeodesToTerrainColorsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  crystalGeode: LivingCrystalGeodeState;
  mineralVeinRgb?: readonly [number, number, number];
  resonanceTintRgb?: readonly [number, number, number];
}

export interface LivingCrystalGeodeSummary {
  enabled: boolean;
  activeGeodeCount: number;
  activeClusterCount: number;
  activeMoteCount: number;
  mineralCellCount: number;
  crystalCellCount: number;
  mineralCoveragePercent: number;
  crystalCoveragePercent: number;
  peakResonancePercent: number;
  totalResonanceSurges: number;
  totalCrystalsFormed: number;
  isResonating: boolean;
  statusFa: string;
}

export interface LivingCrystalGeodeSnapshot {
  schemaVersion: 2;
  width: number;
  height: number;
  enabled: boolean;
  mineralRichnessB64: string;
  crystalGrowthB64: string;
  resonanceChargeB64: string;
  totalResonanceSurges: number;
  totalCrystalsFormed: number;
}

const DEFAULT_MINERAL_VEIN_RGB: readonly [number, number, number] = [0.24, 0.56, 0.62];
const DEFAULT_RESONANCE_TINT_RGB: readonly [number, number, number] = [0.64, 0.44, 0.96];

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

function resolveAtmosphereNightFactor(atmosphere: LivingAtmosphereState | null): number {
  if (!atmosphere) return 0.35;
  if (atmosphere.targetPreset === 'snowy_night') return 0.95;
  if (atmosphere.targetPreset === 'amber_sunset') return 0.55;
  return 0.18;
}

function seedInitialCrystalGeodes(
  grid: LivingTerrainGrid,
  state: LivingCrystalGeodeState,
  erosion: LivingHydraulicErosionState | null,
  geothermal: LivingGeothermalVentsState | null,
  stormAurora: LivingStormAuroraState | null,
  volcanism: LivingTectonicVolcanismState | null,
  targetCount: number,
): void {
  const width = state.width;
  const height = state.height;
  const clampedTarget = clampRange(Math.round(targetCount), 1, state.geodeCapacity);
  const hSpan = Math.max(1, grid.maxHeight - grid.minHeight);

  const basaltArr =
    volcanism && volcanism.basaltCrust01.length >= state.cellCount ? volcanism.basaltCrust01 : null;
  const lavaArr =
    volcanism && volcanism.lavaDepth01.length >= state.cellCount ? volcanism.lavaDepth01 : null;
  const mineralCrustArr =
    geothermal && geothermal.mineralCrust01.length >= state.cellCount
      ? geothermal.mineralCrust01
      : null;
  const fulguriteArr =
    stormAurora && stormAurora.fulguriteCrust01.length >= state.cellCount
      ? stormAurora.fulguriteCrust01
      : null;
  const carvedArr =
    erosion && erosion.carvedDepth.length >= state.cellCount ? erosion.carvedDepth : null;

  let geodes = 0;
  for (let pass = 0; pass < 2 && geodes < clampedTarget; pass += 1) {
    for (let z = 2; z < height - 2 && geodes < clampedTarget; z += 1) {
      for (let x = 2; x < width - 2 && geodes < clampedTarget; x += 1) {
        const idx = z * width + x;
        const h = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
        const elev01 = clamp01((h - grid.minHeight) / hSpan);
        const slope = Number.isFinite(grid.slopes[idx]) ? grid.slopes[idx] : 0;
        const lava = lavaArr ? clamp01(lavaArr[idx]) : 0;
        if (lava > 0.18) continue;

        let tooClose = false;
        for (let g = 0; g < geodes; g += 1) {
          const dx = state.geodeCellX[g] - x;
          const dz = state.geodeCellZ[g] - z;
          if (dx * dx + dz * dz < 12) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        const basalt = basaltArr ? clamp01(basaltArr[idx]) : 0;
        const geoMineral = mineralCrustArr ? clamp01(mineralCrustArr[idx]) : 0;
        const fulgurite = fulguriteArr ? clamp01(fulguriteArr[idx]) : 0;
        const rock = carvedArr ? clamp01(carvedArr[idx] * 0.8) : 0;

        const affinity =
          elev01 * 0.35 +
          Math.min(1, slope * 0.8) * 0.2 +
          basalt * 0.25 +
          geoMineral * 0.2 +
          fulgurite * 0.25 +
          rock * 0.18;

        const hash = deterministicCellHash01(x, z, 8101 + pass * 313);
        const threshold = pass === 0 ? 0.64 : 0.42;
        if ((pass === 0 && affinity < 0.24) || hash < threshold) continue;

        state.geodeCellX[geodes] = x;
        state.geodeCellZ[geodes] = z;
        state.geodeRadius[geodes] = 0.68 + deterministicCellHash01(x, z, 8231) * 0.36;
        state.geodeGlow01[geodes] = clampRange(0.45 + affinity * 0.5, 0.38, 0.96);
        state.geodePhase[geodes] = deterministicCellHash01(x, z, 8389) * Math.PI * 2;
        state.geodeYawRad[geodes] = deterministicCellHash01(x, z, 8513) * Math.PI * 2;

        for (let oz = -1; oz <= 1; oz += 1) {
          for (let ox = -1; ox <= 1; ox += 1) {
            const nx = x + ox;
            const nz = z + oz;
            if (nx < 0 || nz < 0 || nx >= width || nz >= height) continue;
            const nIdx = nz * width + nx;
            const falloff = ox === 0 && oz === 0 ? 1.0 : ox === 0 || oz === 0 ? 0.65 : 0.42;
            state.mineralRichness01[nIdx] = Math.max(
              state.mineralRichness01[nIdx],
              clamp01(0.76 * falloff),
            );
            state.crystalGrowth01[nIdx] = Math.max(
              state.crystalGrowth01[nIdx],
              clamp01((ox === 0 && oz === 0 ? 0.78 : 0.46) * falloff),
            );
            state.resonanceCharge01[nIdx] = Math.max(
              state.resonanceCharge01[nIdx],
              clamp01(0.54 * falloff),
            );
            state.crystalScale[nIdx] = clampRange(
              0.32 + state.crystalGrowth01[nIdx] * 0.72,
              0,
              1.2,
            );
          }
        }
        geodes += 1;
      }
    }
  }

  // Fallback central mineral geode on flat/small grids
  if (geodes === 0 && width >= 4 && height >= 4) {
    const cx = Math.floor(width * 0.52);
    const cz = Math.floor(height * 0.48);
    const idx = cz * width + cx;
    state.geodeCellX[0] = cx;
    state.geodeCellZ[0] = cz;
    state.geodeRadius[0] = 0.84;
    state.geodeGlow01[0] = 0.72;
    state.geodePhase[0] = 0.9;
    state.geodeYawRad[0] = 0.45;
    state.mineralRichness01[idx] = 0.82;
    state.crystalGrowth01[idx] = 0.74;
    state.resonanceCharge01[idx] = 0.62;
    state.crystalScale[idx] = 0.85;
    geodes = 1;
  }

  state.activeGeodeCount = geodes;
}

function rebuildCrystalInstances(
  grid: LivingTerrainGrid,
  state: LivingCrystalGeodeState,
  dt: number,
  stiffness: number,
  damping: number,
  reducedMotion: boolean,
  nightFactor: number,
): void {
  const width = state.width;
  const height = state.height;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  let activeClusters = 0;
  let mineralCells = 0;
  let crystalCells = 0;
  let peakResonance = 0;
  let glowSumX = 0;
  let glowSumY = 0;
  let glowSumZ = 0;
  let glowWeightSum = 0;

  for (let z = 1; z < height - 1; z += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      const mineral = clamp01(state.mineralRichness01[idx]);
      const growth = clamp01(state.crystalGrowth01[idx]);
      const resonance = clamp01(state.resonanceCharge01[idx]);

      if (mineral >= 0.14) mineralCells += 1;
      if (growth >= 0.12) crystalCells += 1;
      if (resonance > peakResonance) peakResonance = resonance;

      const targetScale = growth >= 0.14 ? clampRange(0.28 + growth * 0.84, 0.22, 1.24) : 0;
      if (reducedMotion) {
        state.crystalScale[idx] = targetScale;
        state.crystalVelocity[idx] = 0;
      } else {
        const accel =
          (targetScale - state.crystalScale[idx]) * stiffness -
          state.crystalVelocity[idx] * damping;
        state.crystalVelocity[idx] += accel * dt;
        state.crystalScale[idx] = clampRange(
          state.crystalScale[idx] + state.crystalVelocity[idx] * dt,
          0,
          1.3,
        );
      }

      if (state.enabled && state.crystalScale[idx] > 0.1 && activeClusters < state.clusterCapacity) {
        const hCenter = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
        const hLeft = Number.isFinite(grid.heights[idx - 1]) ? grid.heights[idx - 1] : hCenter;
        const hRight = Number.isFinite(grid.heights[idx + 1]) ? grid.heights[idx + 1] : hCenter;
        const hUp = Number.isFinite(grid.heights[idx - width]) ? grid.heights[idx - width] : hCenter;
        const hDown = Number.isFinite(grid.heights[idx + width]) ? grid.heights[idx + width] : hCenter;

        const gradX = (hLeft - hRight) / (2 * cellSize);
        const gradZ = (hUp - hDown) / (2 * cellSize);

        state.clusterCellX[activeClusters] = x;
        state.clusterCellZ[activeClusters] = z;
        state.clusterTiltX[activeClusters] = clampRange(Math.atan(gradZ) * 0.35, -0.35, 0.35);
        state.clusterTiltZ[activeClusters] = clampRange(-Math.atan(gradX) * 0.35, -0.35, 0.35);
        state.clusterYawRad[activeClusters] =
          deterministicCellHash01(x, z, 8713) * Math.PI * 2;
        const kindHash = deterministicCellHash01(x, z, 8821);
        state.clusterKind[activeClusters] =
          kindHash < 0.42
            ? CRYSTAL_KIND_AMETHYST
            : kindHash < 0.78
              ? CRYSTAL_KIND_TURQUOISE
              : CRYSTAL_KIND_QUARTZ;
        state.clusterEnergy01[activeClusters] = clampRange(
          resonance * 0.65 + growth * 0.35,
          0.12,
          1.0,
        );
        activeClusters += 1;

        if (resonance >= 0.16) {
          const w = resonance * growth;
          glowSumX += (x * cellSize - halfSpanX) * w;
          glowSumY += (hCenter + 1.1) * w;
          glowSumZ += (z * cellSize - halfSpanZ) * w;
          glowWeightSum += w;
        }
      }
    }
  }

  if (glowWeightSum <= 0 && state.activeGeodeCount > 0) {
    const gx = state.geodeCellX[0];
    const gz = state.geodeCellZ[0];
    const gIdx = gz * width + gx;
    const gh =
      gIdx >= 0 && gIdx < state.cellCount && Number.isFinite(grid.heights[gIdx])
        ? grid.heights[gIdx]
        : 2;
    state.resonanceGlowWorldX = gx * cellSize - halfSpanX;
    state.resonanceGlowWorldY = gh + 1.25;
    state.resonanceGlowWorldZ = gz * cellSize - halfSpanZ;
  } else if (glowWeightSum > 0) {
    state.resonanceGlowWorldX = glowSumX / glowWeightSum;
    state.resonanceGlowWorldY = glowSumY / glowWeightSum;
    state.resonanceGlowWorldZ = glowSumZ / glowWeightSum;
  }

  state.resonanceGlowIntensity01 =
    state.enabled && (activeClusters > 0 || state.activeGeodeCount > 0)
      ? clampRange(
          (peakResonance * 0.62 + state.surgeBoost01 * 0.5) * (0.55 + nightFactor * 0.65),
          0.14,
          1.15,
        )
      : 0;

  state.activeClusterCount = activeClusters;
  state.mineralCellCount = mineralCells;
  state.crystalCellCount = crystalCells;
  state.peakResonance01 = peakResonance;

  // Populate floating crystalline resonance motes above active geodes (zero allocations)
  if (!state.enabled || state.activeGeodeCount <= 0) {
    state.activeMoteCount = 0;
    return;
  }

  let moteCount = 0;
  const motesPerGeode = Math.max(
    4,
    Math.floor(state.moteCapacity / Math.max(1, state.activeGeodeCount)),
  );
  for (let g = 0; g < state.activeGeodeCount && moteCount < state.moteCapacity; g += 1) {
    const gx = state.geodeCellX[g];
    const gz = state.geodeCellZ[g];
    if (gx < 0 || gz < 0 || gx >= width || gz >= height) continue;
    const gIdx = gz * width + gx;
    const gh = Number.isFinite(grid.heights[gIdx]) ? grid.heights[gIdx] : 0;
    const wx = gx * cellSize - halfSpanX;
    const wz = gz * cellSize - halfSpanZ;
    const glowPower = clampRange(state.geodeGlow01[g] + state.surgeBoost01 * 0.35, 0.25, 1.2);

    for (let m = 0; m < motesPerGeode && moteCount < state.moteCapacity; m += 1) {
      const h0 = deterministicCellHash01(gx + m, gz * 3 + g, 9103);
      const h1 = deterministicCellHash01(gx * 5 + g, gz + m, 9311);
      state.moteAnchorX[moteCount] = wx;
      state.moteAnchorY[moteCount] = gh + 0.65 + h0 * 1.4;
      state.moteAnchorZ[moteCount] = wz;
      state.motePhase[moteCount] = (h0 + h1) * Math.PI * 2;
      state.moteSpeed[moteCount] = 0.55 + h1 * 0.9 * glowPower;
      state.moteOrbitRadius[moteCount] = (0.35 + h0 * 0.72) * cellSize;
      state.moteScale[moteCount] = clampRange(0.24 + glowPower * 0.34, 0.2, 0.75);
      moteCount += 1;
    }
  }
  state.activeMoteCount = moteCount;
}

export function createLivingCrystalGeodeState(
  grid: LivingTerrainGrid,
  options?: CreateLivingCrystalGeodeOptions,
): LivingCrystalGeodeState {
  const width = Math.max(2, grid?.width | 0);
  const height = Math.max(2, grid?.height | 0);
  const cellCount = width * height;

  const state: LivingCrystalGeodeState = {
    width,
    height,
    cellCount,
    clusterCapacity: MAX_LIVING_CRYSTAL_CLUSTERS,
    geodeCapacity: MAX_LIVING_GEODE_BOWLS,
    moteCapacity: MAX_LIVING_CRYSTAL_MOTES,

    mineralRichness01: new Float32Array(cellCount),
    crystalGrowth01: new Float32Array(cellCount),
    resonanceCharge01: new Float32Array(cellCount),
    crystalScale: new Float32Array(cellCount),
    crystalVelocity: new Float32Array(cellCount),

    geodeCellX: new Int32Array(MAX_LIVING_GEODE_BOWLS),
    geodeCellZ: new Int32Array(MAX_LIVING_GEODE_BOWLS),
    geodeRadius: new Float32Array(MAX_LIVING_GEODE_BOWLS),
    geodeGlow01: new Float32Array(MAX_LIVING_GEODE_BOWLS),
    geodePhase: new Float32Array(MAX_LIVING_GEODE_BOWLS),
    geodeYawRad: new Float32Array(MAX_LIVING_GEODE_BOWLS),
    activeGeodeCount: 0,

    clusterCellX: new Int32Array(MAX_LIVING_CRYSTAL_CLUSTERS),
    clusterCellZ: new Int32Array(MAX_LIVING_CRYSTAL_CLUSTERS),
    clusterTiltX: new Float32Array(MAX_LIVING_CRYSTAL_CLUSTERS),
    clusterTiltZ: new Float32Array(MAX_LIVING_CRYSTAL_CLUSTERS),
    clusterYawRad: new Float32Array(MAX_LIVING_CRYSTAL_CLUSTERS),
    clusterKind: new Uint8Array(MAX_LIVING_CRYSTAL_CLUSTERS),
    clusterEnergy01: new Float32Array(MAX_LIVING_CRYSTAL_CLUSTERS),
    activeClusterCount: 0,

    moteAnchorX: new Float32Array(MAX_LIVING_CRYSTAL_MOTES),
    moteAnchorY: new Float32Array(MAX_LIVING_CRYSTAL_MOTES),
    moteAnchorZ: new Float32Array(MAX_LIVING_CRYSTAL_MOTES),
    motePhase: new Float32Array(MAX_LIVING_CRYSTAL_MOTES),
    moteSpeed: new Float32Array(MAX_LIVING_CRYSTAL_MOTES),
    moteOrbitRadius: new Float32Array(MAX_LIVING_CRYSTAL_MOTES),
    moteScale: new Float32Array(MAX_LIVING_CRYSTAL_MOTES),
    activeMoteCount: 0,

    enabled: options?.enabled !== false,
    surgeBoost01: 0,
    resonanceGlowWorldX: 0,
    resonanceGlowWorldY: 3.5,
    resonanceGlowWorldZ: 0,
    resonanceGlowIntensity01: 0,
    mineralCellCount: 0,
    crystalCellCount: 0,
    peakResonance01: 0,
    totalResonanceSurges: 0,
    totalCrystalsFormed: 0,
    elapsedSimTime: 0,
    tick: 0,
  };

  if (options?.seedGeodes !== false) {
    seedInitialCrystalGeodes(
      grid,
      state,
      options?.erosion ?? null,
      options?.geothermal ?? null,
      options?.stormAurora ?? null,
      options?.volcanism ?? null,
      options?.targetGeodeCount ?? 4,
    );
  }

  rebuildCrystalInstances(
    grid,
    state,
    0.05,
    DEFAULT_CRYSTAL_SPRING_STIFFNESS,
    DEFAULT_CRYSTAL_SPRING_DAMPING,
    true,
    0.45,
  );

  return state;
}

export function setLivingCrystalGeodesEnabled(
  state: LivingCrystalGeodeState | null,
  enabled: boolean,
): boolean {
  if (!state) return false;
  state.enabled = Boolean(enabled);
  if (!state.enabled) {
    state.activeClusterCount = 0;
    state.activeMoteCount = 0;
    state.resonanceGlowIntensity01 = 0;
  }
  state.tick += 1;
  return state.enabled;
}

/**
 * Advances crystalline mineral vein enrichment, spring-damped crystal spire growth,
 * geode resonance charging, and coupling with basalt, geothermal, fulgurite, and erosion.
 * Zero heap allocations.
 */
export function stepLivingCrystalGeodes(
  grid: LivingTerrainGrid,
  state: LivingCrystalGeodeState | null,
  deltaSec: number,
  options?: StepLivingCrystalGeodesOptions,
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

  const maxDelta = sanitizePositive(options?.maxDeltaSec, MAX_CRYSTAL_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDelta);
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const stiffness = sanitizePositive(
    options?.springStiffness,
    DEFAULT_CRYSTAL_SPRING_STIFFNESS,
    120,
  );
  const damping = sanitizePositive(
    options?.springDamping,
    DEFAULT_CRYSTAL_SPRING_DAMPING,
    40,
  );

  if (!reducedMotion) {
    state.elapsedSimTime += dt;
  }

  const atmosphere = options?.atmosphere ?? null;
  const nightFactor = resolveAtmosphereNightFactor(atmosphere);

  if (!state.enabled) {
    state.surgeBoost01 = Math.max(0, state.surgeBoost01 - dt * 0.45);
    rebuildCrystalInstances(grid, state, dt, stiffness, damping, reducedMotion, nightFactor);
    state.tick += 1;
    return true;
  }

  const width = state.width;
  const height = state.height;
  const growthRate = sanitizePositive(
    options?.crystalGrowthRate,
    DEFAULT_CRYSTAL_GROWTH_RATE,
    2.5,
  );

  const moisture = options?.moisture ?? null;
  const erosion = options?.erosion ?? null;
  const geothermal = options?.geothermal ?? null;
  const stormAurora = options?.stormAurora ?? null;
  const volcanism = options?.volcanism ?? null;

  const moistureArr =
    moisture && moisture.moisture.length >= state.cellCount ? moisture.moisture : null;
  const carvedArr =
    erosion && erosion.carvedDepth.length >= state.cellCount ? erosion.carvedDepth : null;
  const geoCrustArr =
    geothermal && geothermal.mineralCrust01.length >= state.cellCount
      ? geothermal.mineralCrust01
      : null;
  const geoHeatArr =
    geothermal && geothermal.heatField01.length >= state.cellCount
      ? geothermal.heatField01
      : null;
  const fulguriteArr =
    stormAurora && stormAurora.fulguriteCrust01.length >= state.cellCount
      ? stormAurora.fulguriteCrust01
      : null;
  const auroraArr =
    stormAurora && stormAurora.auroraGlow01.length >= state.cellCount
      ? stormAurora.auroraGlow01
      : null;
  const basaltArr =
    volcanism && volcanism.basaltCrust01.length >= state.cellCount
      ? volcanism.basaltCrust01
      : null;
  const lavaArr =
    volcanism && volcanism.lavaDepth01.length >= state.cellCount ? volcanism.lavaDepth01 : null;

  // Geode bowls emit steady mineral enrichment and resonance pulses
  for (let g = 0; g < state.activeGeodeCount; g += 1) {
    const gx = state.geodeCellX[g];
    const gz = state.geodeCellZ[g];
    if (gx < 1 || gz < 1 || gx >= width - 1 || gz >= height - 1) continue;
    const gIdx = gz * width + gx;
    const pulse = reducedMotion
      ? 1
      : 0.78 + 0.22 * Math.sin(state.elapsedSimTime * 1.5 + state.geodePhase[g]);
    const emit = (0.14 + state.surgeBoost01 * 0.45) * pulse * dt;
    state.mineralRichness01[gIdx] = clamp01(state.mineralRichness01[gIdx] + emit * 0.5);
    state.resonanceCharge01[gIdx] = clamp01(state.resonanceCharge01[gIdx] + emit * 0.75);
    state.geodeGlow01[g] = clampRange(
      0.42 + state.resonanceCharge01[gIdx] * 0.48 + state.surgeBoost01 * 0.25,
      0.28,
      1.0,
    );
  }

  for (let z = 1; z < height - 1; z += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;

      const basalt = basaltArr ? clamp01(basaltArr[idx]) : 0;
      const lava = lavaArr ? clamp01(lavaArr[idx]) : 0;
      const geoCrust = geoCrustArr ? clamp01(geoCrustArr[idx]) : 0;
      const geoHeat = geoHeatArr ? clamp01(geoHeatArr[idx]) : 0;
      const fulgurite = fulguriteArr ? clamp01(fulguriteArr[idx]) : 0;
      const aurora = auroraArr ? clamp01(auroraArr[idx]) : 0;
      const rock = carvedArr ? clamp01(carvedArr[idx] * 0.8) : 0;

      // Cooled basalt, geothermal mineral crust, fulgurite & exposed bedrock nucleate mineral veins
      const mineralSource =
        basalt * 0.34 + geoCrust * 0.38 + fulgurite * 0.42 + rock * 0.22;
      if (mineralSource > 0.08) {
        state.mineralRichness01[idx] = clamp01(
          state.mineralRichness01[idx] + mineralSource * 0.16 * dt,
        );
      }

      const mineral = clamp01(state.mineralRichness01[idx]);
      const prevGrowth = clamp01(state.crystalGrowth01[idx]);

      if (lava > 0.22) {
        // Active molten lava fractures and re-melts crystal spires back into magma
        const melted = Math.min(prevGrowth, lava * dt * 1.15);
        state.crystalGrowth01[idx] = clamp01(prevGrowth - melted);
        state.resonanceCharge01[idx] = Math.max(0, state.resonanceCharge01[idx] - dt * 0.65);
      } else if (mineral > 0.2) {
        const catalyst = 1 + geoHeat * 0.45 + state.surgeBoost01 * 1.8;
        const nextGrowth = clamp01(
          prevGrowth + (mineral - 0.16) * growthRate * catalyst * dt,
        );
        if (prevGrowth < 0.2 && nextGrowth >= 0.2) {
          state.totalCrystalsFormed += 1;
        }
        state.crystalGrowth01[idx] = nextGrowth;

        const chargeFeed =
          (nextGrowth * 0.25 + aurora * 0.35 + fulgurite * 0.25 + state.surgeBoost01 * 0.48) * dt;
        const ambientDrain = (0.09 + (1 - nightFactor) * 0.06) * dt;
        state.resonanceCharge01[idx] = clamp01(
          state.resonanceCharge01[idx] + chargeFeed - ambientDrain,
        );

        if (moistureArr && state.surgeBoost01 > 0.2) {
          moistureArr[idx] = clamp01(moistureArr[idx] + state.surgeBoost01 * dt * 0.06);
        }
      } else {
        state.resonanceCharge01[idx] = Math.max(
          0,
          state.resonanceCharge01[idx] - dt * 0.12,
        );
      }
    }
  }

  state.surgeBoost01 = Math.max(0, state.surgeBoost01 - dt * 0.26);
  rebuildCrystalInstances(
    grid,
    state,
    dt,
    stiffness,
    damping,
    reducedMotion,
    nightFactor,
  );
  state.tick += 1;
  return true;
}

/**
 * Triggers a crystalline resonance harmonic surge across mineral geodes and veins,
 * nucleating new crystal spires while preserving the caller's `enabled` flag.
 */
export function triggerCrystalResonanceSurge(
  grid: LivingTerrainGrid,
  state: LivingCrystalGeodeState | null,
  intensity01 = 0.9,
  options?: StepLivingCrystalGeodesOptions,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  const safeIntensity = clampRange(intensity01, 0.35, 1.0);
  const wasEnabled = state.enabled;
  state.enabled = true;
  state.surgeBoost01 = Math.max(state.surgeBoost01, safeIntensity);
  state.totalResonanceSurges += 1;

  if (state.activeGeodeCount <= 0) {
    seedInitialCrystalGeodes(
      grid,
      state,
      options?.erosion ?? null,
      options?.geothermal ?? null,
      options?.stormAurora ?? null,
      options?.volcanism ?? null,
      4,
    );
  }

  const width = state.width;
  const height = state.height;
  const lavaArr =
    options?.volcanism && options.volcanism.lavaDepth01.length >= state.cellCount
      ? options.volcanism.lavaDepth01
      : null;

  for (let g = 0; g < state.activeGeodeCount; g += 1) {
    const cx = state.geodeCellX[g];
    const cz = state.geodeCellZ[g];
    state.geodeGlow01[g] = clampRange(0.75 + safeIntensity * 0.25, 0.5, 1.0);

    for (let oz = -2; oz <= 2; oz += 1) {
      for (let ox = -2; ox <= 2; ox += 1) {
        const nx = cx + ox;
        const nz = cz + oz;
        if (nx < 1 || nz < 1 || nx >= width - 1 || nz >= height - 1) continue;
        const dist = Math.hypot(ox, oz);
        if (dist > 2.35) continue;

        const nIdx = nz * width + nx;
        if (lavaArr && lavaArr[nIdx] > 0.25) continue;

        const falloff = clamp01(1 - dist / 2.45);
        state.mineralRichness01[nIdx] = clamp01(
          state.mineralRichness01[nIdx] + safeIntensity * falloff * 0.55,
        );
        const prevG = state.crystalGrowth01[nIdx];
        const nextG = clamp01(prevG + safeIntensity * falloff * 0.62);
        if (prevG < 0.2 && nextG >= 0.2) {
          state.totalCrystalsFormed += 1;
        }
        state.crystalGrowth01[nIdx] = nextG;
        state.resonanceCharge01[nIdx] = clamp01(
          state.resonanceCharge01[nIdx] + safeIntensity * falloff * 0.78,
        );
      }
    }
  }

  const nightFactor = resolveAtmosphereNightFactor(options?.atmosphere ?? null);
  rebuildCrystalInstances(
    grid,
    state,
    0.05,
    sanitizePositive(options?.springStiffness, DEFAULT_CRYSTAL_SPRING_STIFFNESS, 120),
    sanitizePositive(options?.springDamping, DEFAULT_CRYSTAL_SPRING_DAMPING, 40),
    true,
    nightFactor,
  );

  state.enabled = wasEnabled;
  if (!state.enabled) {
    state.activeClusterCount = 0;
    state.activeMoteCount = 0;
    state.resonanceGlowIntensity01 = 0;
  }
  state.tick += 1;
  return true;
}

/**
 * Harvests/prunes overgrown crystal spires back toward subterranean mineral veins
 * so new formations can regrow smoothly.
 */
export function pruneCrystalGrowth(
  grid: LivingTerrainGrid,
  state: LivingCrystalGeodeState | null,
): number {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return 0;
  }

  let pruned = 0;
  for (let i = 0; i < state.cellCount; i += 1) {
    if (state.crystalGrowth01[i] > 0.14) {
      pruned += 1;
    }
    state.crystalGrowth01[i] = 0;
    state.crystalScale[i] = 0;
    state.crystalVelocity[i] = 0;
    state.resonanceCharge01[i] = Math.min(state.resonanceCharge01[i], 0.18);
  }

  state.surgeBoost01 = 0;
  rebuildCrystalInstances(
    grid,
    state,
    0.05,
    DEFAULT_CRYSTAL_SPRING_STIFFNESS,
    DEFAULT_CRYSTAL_SPRING_DAMPING,
    true,
    0.45,
  );
  state.tick += 1;
  return pruned;
}

export function resetLivingCrystalGeodes(
  grid: LivingTerrainGrid,
  state: LivingCrystalGeodeState | null,
  options?: CreateLivingCrystalGeodeOptions,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  state.mineralRichness01.fill(0);
  state.crystalGrowth01.fill(0);
  state.resonanceCharge01.fill(0);
  state.crystalScale.fill(0);
  state.crystalVelocity.fill(0);
  state.activeGeodeCount = 0;
  state.activeClusterCount = 0;
  state.activeMoteCount = 0;
  state.surgeBoost01 = 0;
  state.resonanceGlowIntensity01 = 0;
  state.totalResonanceSurges = 0;
  state.totalCrystalsFormed = 0;

  if (options?.seedGeodes !== false) {
    seedInitialCrystalGeodes(
      grid,
      state,
      options?.erosion ?? null,
      options?.geothermal ?? null,
      options?.stormAurora ?? null,
      options?.volcanism ?? null,
      options?.targetGeodeCount ?? 4,
    );
  }

  rebuildCrystalInstances(
    grid,
    state,
    0.05,
    DEFAULT_CRYSTAL_SPRING_STIFFNESS,
    DEFAULT_CRYSTAL_SPRING_DAMPING,
    true,
    0.45,
  );
  state.tick += 1;
  return true;
}

/**
 * Zero-allocation terrain vertex color tinting for luminous mineral veins
 * and bioluminescent geode resonance rings.
 */
export function applyCrystalGeodesToTerrainColors(
  params: ApplyCrystalGeodesToTerrainColorsParams,
): number {
  const geometry = params?.geometry;
  const grid = params?.grid;
  const crystalGeode = params?.crystalGeode;
  if (
    !geometry ||
    !grid ||
    !crystalGeode ||
    grid.width !== crystalGeode.width ||
    grid.height !== crystalGeode.height
  ) {
    return 0;
  }

  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr || !(colorAttr.array instanceof Float32Array)) {
    return 0;
  }

  const colorArray = colorAttr.array;
  const cellCount = crystalGeode.cellCount;
  if (colorArray.length < cellCount * 3) {
    return 0;
  }

  const mineralRgb = params.mineralVeinRgb ?? DEFAULT_MINERAL_VEIN_RGB;
  const resonanceRgb = params.resonanceTintRgb ?? DEFAULT_RESONANCE_TINT_RGB;

  let tintedCount = 0;
  for (let i = 0; i < cellCount; i += 1) {
    const mineral01 = clamp01(crystalGeode.mineralRichness01[i]);
    const resonance01 = clamp01(crystalGeode.resonanceCharge01[i]);
    if (mineral01 <= 0.08 && resonance01 <= 0.08) continue;

    const offset = i * 3;
    let r = colorArray[offset];
    let g = colorArray[offset + 1];
    let b = colorArray[offset + 2];

    if (mineral01 > 0.08) {
      const k = mineral01 * 0.36;
      r += (mineralRgb[0] - r) * k;
      g += (mineralRgb[1] - g) * k;
      b += (mineralRgb[2] - b) * k;
    }

    if (resonance01 > 0.08) {
      const k = clampRange(resonance01 * 0.42, 0, 0.55);
      r += (resonanceRgb[0] - r) * k;
      g += (resonanceRgb[1] - g) * k;
      b += (resonanceRgb[2] - b) * k;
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
 * Writes grounded faceted crystal spire cluster matrices into a pre-allocated Float32Array.
 * Zero heap allocations.
 */
export function writeLivingCrystalClusterMatrices(
  grid: LivingTerrainGrid,
  state: LivingCrystalGeodeState,
  matrices: Float32Array,
  options?: WriteCrystalGeodeMatricesOptions,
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
  const count = Math.min(state.activeClusterCount, state.clusterCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const shimmerAmp = reducedMotion
    ? 0
    : clampRange(
        typeof options?.shimmerAmplitude === 'number' && Number.isFinite(options.shimmerAmplitude)
          ? options.shimmerAmplitude
          : 0.055,
        0,
        0.25,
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
    const cx = state.clusterCellX[i];
    const cz = state.clusterCellZ[i];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const idx = cz * grid.width + cx;
    const groundY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    const scale01 = clampRange(state.crystalScale[idx], 0, 1.3);
    if (scale01 <= 0.08) continue;

    const energy = clamp01(state.clusterEnergy01[i]);
    const pulse = reducedMotion ? 1 : 1 + Math.sin(t * 2.2 + cx * 0.8 + cz * 0.6) * shimmerAmp;

    const worldX = cx * cellSize - halfSpanX;
    const worldZ = cz * cellSize - halfSpanZ;
    const baseScale = cellSize * (0.38 + energy * 0.32) * scale01 * scaleMult;

    _scratchPos.set(worldX, Math.max(0, groundY - 0.05 * scaleMult), worldZ);
    _scratchEuler.set(
      state.clusterTiltX[i],
      state.clusterYawRad[i],
      state.clusterTiltZ[i],
    );
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(baseScale, baseScale * (0.95 + energy * 0.45) * pulse, baseScale);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes grounded cracked basalt geode cavity matrices into a pre-allocated Float32Array.
 * Zero heap allocations.
 */
export function writeLivingGeodeBowlMatrices(
  grid: LivingTerrainGrid,
  state: LivingCrystalGeodeState,
  matrices: Float32Array,
  options?: WriteCrystalGeodeMatricesOptions,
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
  const count = Math.min(state.activeGeodeCount, state.geodeCapacity, maxSlots);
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
    const cx = state.geodeCellX[i];
    const cz = state.geodeCellZ[i];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const idx = cz * grid.width + cx;
    const groundY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    const radius = clampRange(state.geodeRadius[i], 0.45, 1.4);
    const glow = clampRange(state.geodeGlow01[i], 0.25, 1.0);
    const breathe = reducedMotion ? 1 : 1 + Math.sin(t * 1.6 + state.geodePhase[i]) * 0.035;

    const worldX = cx * cellSize - halfSpanX;
    const worldZ = cz * cellSize - halfSpanZ;
    const sx = cellSize * radius * 0.92 * scaleMult;
    const sy = cellSize * (0.58 + glow * 0.34) * breathe * scaleMult;

    _scratchPos.set(worldX, Math.max(0, groundY - 0.07 * scaleMult), worldZ);
    _scratchEuler.set(0, state.geodeYawRad[i], 0);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(sx, sy, sx);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes floating crystalline resonance mote matrices into a pre-allocated Float32Array.
 * Freezes cleanly when `prefersReducedMotion` is true. Zero heap allocations.
 */
export function writeLivingCrystalMoteMatrices(
  state: LivingCrystalGeodeState,
  matrices: Float32Array,
  options?: WriteCrystalGeodeMatricesOptions,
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
  const count = Math.min(state.activeMoteCount, state.moteCapacity, maxSlots);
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

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const ax = state.moteAnchorX[i];
    const ay = state.moteAnchorY[i];
    const az = state.moteAnchorZ[i];
    const phase = state.motePhase[i];
    const speed = sanitizePositive(state.moteSpeed[i], 0.7, 5);
    const orbit = clampRange(state.moteOrbitRadius[i], 0.15, 2.5) * Math.max(0.55, scaleMult);
    const scale = clampRange(state.moteScale[i], 0.12, 1.0) * Math.max(0.55, scaleMult);

    if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(az)) continue;

    const angle = reducedMotion ? phase : phase + t * speed;
    const bob = reducedMotion ? 0 : Math.sin(t * speed * 1.4 + phase) * 0.24 * Math.max(0.55, scaleMult);
    const pulse = reducedMotion ? 1 : 0.8 + 0.25 * Math.sin(t * 2.5 + phase);

    _scratchPos.set(
      ax + Math.cos(angle) * orbit,
      ay + bob,
      az + Math.sin(angle) * orbit,
    );
    _scratchEuler.set(
      reducedMotion ? 0.2 : t * 1.1 + phase,
      angle,
      reducedMotion ? 0.1 : Math.sin(t + phase) * 0.3,
    );
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(scale * pulse, scale * 1.35 * pulse, scale * pulse);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function sampleLivingCrystalGeodeSummary(
  state: LivingCrystalGeodeState | null,
): LivingCrystalGeodeSummary {
  if (!state || state.cellCount <= 0) {
    return {
      enabled: false,
      activeGeodeCount: 0,
      activeClusterCount: 0,
      activeMoteCount: 0,
      mineralCellCount: 0,
      crystalCellCount: 0,
      mineralCoveragePercent: 0,
      crystalCoveragePercent: 0,
      peakResonancePercent: 0,
      totalResonanceSurges: 0,
      totalCrystalsFormed: 0,
      isResonating: false,
      statusFa: 'رگه‌های خاموش',
    };
  }

  const mineralCoveragePercent = clampRange(
    Math.round((state.mineralCellCount / state.cellCount) * 100),
    0,
    100,
  );
  const crystalCoveragePercent = clampRange(
    Math.round((state.crystalCellCount / state.cellCount) * 100),
    0,
    100,
  );
  const peakResonancePercent = clampRange(
    Math.round(clamp01(state.peakResonance01) * 100),
    0,
    100,
  );
  const isResonating = Boolean(
    state.enabled && (state.surgeBoost01 >= 0.2 || state.peakResonance01 >= 0.55),
  );

  let statusFa = 'رگه‌های معدنی آرام';
  if (!state.enabled) {
    statusFa = 'رشد بلور متوقف';
  } else if (state.surgeBoost01 >= 0.2) {
    statusFa = 'تشدید بلورین فعال';
  } else if (state.activeClusterCount > 0) {
    statusFa = 'بلورهای زیست‌تاب زنده';
  }

  return {
    enabled: Boolean(state.enabled),
    activeGeodeCount: Math.max(0, state.activeGeodeCount | 0),
    activeClusterCount: Math.max(0, state.activeClusterCount | 0),
    activeMoteCount: Math.max(0, state.activeMoteCount | 0),
    mineralCellCount: Math.max(0, state.mineralCellCount | 0),
    crystalCellCount: Math.max(0, state.crystalCellCount | 0),
    mineralCoveragePercent,
    crystalCoveragePercent,
    peakResonancePercent,
    totalResonanceSurges: Math.max(0, state.totalResonanceSurges | 0),
    totalCrystalsFormed: Math.max(0, state.totalCrystalsFormed | 0),
    isResonating,
    statusFa,
  };
}

export function createLivingCrystalGeodeSnapshot(
  state: LivingCrystalGeodeState | null,
): LivingCrystalGeodeSnapshot {
  if (!state || state.cellCount <= 0) {
    return {
      schemaVersion: LIVING_CRYSTAL_GEODE_SCHEMA_VERSION,
      width: 0,
      height: 0,
      enabled: true,
      mineralRichnessB64: '',
      crystalGrowthB64: '',
      resonanceChargeB64: '',
      totalResonanceSurges: 0,
      totalCrystalsFormed: 0,
    };
  }

  const mineralBytes = new Uint8Array(state.cellCount);
  const growthBytes = new Uint8Array(state.cellCount);
  const resonanceBytes = new Uint8Array(state.cellCount);

  for (let i = 0; i < state.cellCount; i += 1) {
    mineralBytes[i] = Math.round(clamp01(state.mineralRichness01[i]) * 255);
    growthBytes[i] = Math.round(clamp01(state.crystalGrowth01[i]) * 255);
    resonanceBytes[i] = Math.round(clamp01(state.resonanceCharge01[i]) * 255);
  }

  return {
    schemaVersion: LIVING_CRYSTAL_GEODE_SCHEMA_VERSION,
    width: state.width,
    height: state.height,
    enabled: Boolean(state.enabled),
    mineralRichnessB64: encodeBytesToBase64(mineralBytes),
    crystalGrowthB64: encodeBytesToBase64(growthBytes),
    resonanceChargeB64: encodeBytesToBase64(resonanceBytes),
    totalResonanceSurges: Math.max(0, state.totalResonanceSurges | 0),
    totalCrystalsFormed: Math.max(0, state.totalCrystalsFormed | 0),
  };
}

export function restoreLivingCrystalGeodeSnapshot(
  grid: LivingTerrainGrid,
  state: LivingCrystalGeodeState | null,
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

  const raw = snapshot as Partial<LivingCrystalGeodeSnapshot>;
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

  let decodedMineral: Uint8Array | null = null;
  if (typeof raw.mineralRichnessB64 === 'string' && raw.mineralRichnessB64.length > 0) {
    decodedMineral = decodeBase64ToBytes(raw.mineralRichnessB64);
    if (!decodedMineral || decodedMineral.length !== state.cellCount) return false;
  }

  let decodedGrowth: Uint8Array | null = null;
  if (typeof raw.crystalGrowthB64 === 'string' && raw.crystalGrowthB64.length > 0) {
    decodedGrowth = decodeBase64ToBytes(raw.crystalGrowthB64);
    if (!decodedGrowth || decodedGrowth.length !== state.cellCount) return false;
  }

  let decodedResonance: Uint8Array | null = null;
  if (typeof raw.resonanceChargeB64 === 'string' && raw.resonanceChargeB64.length > 0) {
    decodedResonance = decodeBase64ToBytes(raw.resonanceChargeB64);
    if (!decodedResonance || decodedResonance.length !== state.cellCount) return false;
  }

  if (typeof raw.enabled === 'boolean') {
    state.enabled = raw.enabled;
  }

  if (decodedMineral) {
    for (let i = 0; i < state.cellCount; i += 1) {
      state.mineralRichness01[i] = decodedMineral[i] / 255;
    }
  }
  if (decodedGrowth) {
    for (let i = 0; i < state.cellCount; i += 1) {
      const g = decodedGrowth[i] / 255;
      state.crystalGrowth01[i] = g;
      state.crystalScale[i] = g >= 0.14 ? clampRange(0.28 + g * 0.84, 0.22, 1.24) : 0;
    }
  }
  if (decodedResonance) {
    for (let i = 0; i < state.cellCount; i += 1) {
      state.resonanceCharge01[i] = decodedResonance[i] / 255;
    }
  }

  state.totalResonanceSurges =
    typeof raw.totalResonanceSurges === 'number' &&
    Number.isFinite(raw.totalResonanceSurges) &&
    raw.totalResonanceSurges >= 0
      ? Math.floor(raw.totalResonanceSurges)
      : 0;

  state.totalCrystalsFormed =
    typeof raw.totalCrystalsFormed === 'number' &&
    Number.isFinite(raw.totalCrystalsFormed) &&
    raw.totalCrystalsFormed >= 0
      ? Math.floor(raw.totalCrystalsFormed)
      : 0;

  rebuildCrystalInstances(
    grid,
    state,
    0.05,
    DEFAULT_CRYSTAL_SPRING_STIFFNESS,
    DEFAULT_CRYSTAL_SPRING_DAMPING,
    true,
    0.45,
  );
  state.tick += 1;
  return true;
}

export function resetLivingCrystalGeodeState(state: LivingCrystalGeodeState | null): void {
  if (!state) return;
  state.mineralRichness01.fill(0);
  state.crystalGrowth01.fill(0);
  state.resonanceCharge01.fill(0);
  state.crystalScale.fill(0);
  state.crystalVelocity.fill(0);
  state.geodeCellX.fill(0);
  state.geodeCellZ.fill(0);
  state.geodeRadius.fill(0);
  state.geodeGlow01.fill(0);
  state.geodePhase.fill(0);
  state.geodeYawRad.fill(0);
  state.clusterCellX.fill(0);
  state.clusterCellZ.fill(0);
  state.clusterTiltX.fill(0);
  state.clusterTiltZ.fill(0);
  state.clusterYawRad.fill(0);
  state.clusterKind.fill(0);
  state.clusterEnergy01.fill(0);
  state.moteAnchorX.fill(0);
  state.moteAnchorY.fill(0);
  state.moteAnchorZ.fill(0);
  state.motePhase.fill(0);
  state.moteSpeed.fill(0);
  state.moteOrbitRadius.fill(0);
  state.moteScale.fill(0);
  state.activeGeodeCount = 0;
  state.activeClusterCount = 0;
  state.activeMoteCount = 0;
  state.surgeBoost01 = 0;
  state.resonanceGlowIntensity01 = 0;
  state.mineralCellCount = 0;
  state.crystalCellCount = 0;
  state.peakResonance01 = 0;
  state.totalResonanceSurges = 0;
  state.totalCrystalsFormed = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;
}

export function disposeLivingCrystalGeodeState(state: LivingCrystalGeodeState | null): void {
  resetLivingCrystalGeodeState(state);
}

export function disposeLivingCrystalGeodeResources(
  ...resources: Array<{ dispose?: () => void } | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}
