import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';
import type { LivingForestGroveState } from './livingForestGroveEngine';
import type { LivingAtmosphereState } from './livingAtmosphereLightingEngine';
import type { LivingWeatherCloudsState } from './livingWeatherCloudsEngine';
import type { LivingGeothermalVentsState } from './livingGeothermalVentsEngine';
import type { LivingTectonicVolcanismState } from './livingTectonicVolcanismEngine';
import type { LivingCrystalGeodeState } from './livingCrystalGeodeEngine';
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
} from './livingTerrainStorageEngine';

const MATRIX_ELEMENT_COUNT = 16;

export const LIVING_BIOLUMINESCENT_FLORA_SCHEMA_VERSION = 2 as const;

export const MAX_LIVING_MYCELIUM_CLUSTERS = 48;
export const MAX_LIVING_SPORE_LANTERNS = 14;
export const MAX_LIVING_SPORE_MOTES = 64;
export const MAX_BIOLUMINESCENT_DELTA_SEC = 0.25;

export const DEFAULT_MYCELIUM_GROWTH_RATE = 0.24;
export const DEFAULT_FLORA_SPRING_STIFFNESS = 18;
export const DEFAULT_FLORA_SPRING_DAMPING = 6.2;

export const MYCELIUM_KIND_CYAN = 0;
export const MYCELIUM_KIND_INDIGO = 1;
export const MYCELIUM_KIND_EMERALD = 2;

export interface LivingBioluminescentFloraState {
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly clusterCapacity: number;
  readonly lanternCapacity: number;
  readonly moteCapacity: number;

  myceliumMat01: Float32Array;
  fruitingCap01: Float32Array;
  bioluminescence01: Float32Array;
  capScale: Float32Array;
  capVelocity: Float32Array;

  lanternCellX: Int32Array;
  lanternCellZ: Int32Array;
  lanternRadius: Float32Array;
  lanternGlow01: Float32Array;
  lanternPhase: Float32Array;
  lanternYawRad: Float32Array;
  activeLanternCount: number;

  clusterCellX: Int32Array;
  clusterCellZ: Int32Array;
  clusterTiltX: Float32Array;
  clusterTiltZ: Float32Array;
  clusterYawRad: Float32Array;
  clusterKind: Uint8Array;
  clusterGlow01: Float32Array;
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
  bloomBoost01: number;
  glowWorldX: number;
  glowWorldY: number;
  glowWorldZ: number;
  glowIntensity01: number;
  myceliumCellCount: number;
  fruitingCellCount: number;
  peakBioluminescence01: number;
  totalSporeBlooms: number;
  totalCapsSprouted: number;
  elapsedSimTime: number;
  tick: number;
}

export interface CreateLivingBioluminescentFloraOptions {
  enabled?: boolean;
  seedGroves?: boolean;
  moisture?: LivingSoilMoistureState | null;
  forest?: LivingForestGroveState | null;
  crystalGeode?: LivingCrystalGeodeState | null;
  volcanism?: LivingTectonicVolcanismState | null;
  targetLanternCount?: number;
}

export interface StepLivingBioluminescentFloraOptions {
  moisture?: LivingSoilMoistureState | null;
  forest?: LivingForestGroveState | null;
  atmosphere?: LivingAtmosphereState | null;
  weather?: LivingWeatherCloudsState | null;
  geothermal?: LivingGeothermalVentsState | null;
  volcanism?: LivingTectonicVolcanismState | null;
  crystalGeode?: LivingCrystalGeodeState | null;
  myceliumGrowthRate?: number;
  springStiffness?: number;
  springDamping?: number;
  maxDeltaSec?: number;
  prefersReducedMotion?: boolean;
}

export interface WriteBioluminescentMatricesOptions {
  prefersReducedMotion?: boolean;
  pulseAmplitude?: number;
}

export interface ApplyBioluminescentFloraToTerrainColorsParams {
  geometry: THREE.BufferGeometry;
  grid: LivingTerrainGrid;
  bioluminescentFlora: LivingBioluminescentFloraState;
  myceliumVeinRgb?: readonly [number, number, number];
  bloomGlowRgb?: readonly [number, number, number];
}

export interface LivingBioluminescentFloraSummary {
  enabled: boolean;
  activeLanternCount: number;
  activeClusterCount: number;
  activeMoteCount: number;
  myceliumCellCount: number;
  fruitingCellCount: number;
  myceliumCoveragePercent: number;
  fruitingCoveragePercent: number;
  peakBioluminescencePercent: number;
  totalSporeBlooms: number;
  totalCapsSprouted: number;
  isBlooming: boolean;
  statusFa: string;
}

export interface LivingBioluminescentFloraSnapshot {
  schemaVersion: 2;
  width: number;
  height: number;
  enabled: boolean;
  myceliumMatB64: string;
  fruitingCapB64: string;
  bioluminescenceB64: string;
  totalSporeBlooms: number;
  totalCapsSprouted: number;
}

const DEFAULT_MYCELIUM_VEIN_RGB: readonly [number, number, number] = [0.1, 0.44, 0.48];
const DEFAULT_BLOOM_GLOW_RGB: readonly [number, number, number] = [0.22, 0.92, 0.78];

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

function resolveNocturnalFactor(atmosphere: LivingAtmosphereState | null): number {
  if (!atmosphere) return 0.55;
  if (atmosphere.targetPreset === 'snowy_night') return 1.0;
  if (atmosphere.targetPreset === 'amber_sunset') return 0.72;
  return 0.24;
}

function seedInitialBioluminescentGroves(
  grid: LivingTerrainGrid,
  state: LivingBioluminescentFloraState,
  moisture: LivingSoilMoistureState | null,
  forest: LivingForestGroveState | null,
  crystalGeode: LivingCrystalGeodeState | null,
  volcanism: LivingTectonicVolcanismState | null,
  targetCount: number,
): void {
  const width = state.width;
  const height = state.height;
  const clampedTarget = clampRange(Math.round(targetCount), 1, state.lanternCapacity);
  const hSpan = Math.max(1, grid.maxHeight - grid.minHeight);

  const moistureArr =
    moisture && moisture.moisture.length >= state.cellCount ? moisture.moisture : null;
  const forestArr =
    forest && forest.canopyMaturity.length >= state.cellCount ? forest.canopyMaturity : null;
  const resonanceArr =
    crystalGeode && crystalGeode.resonanceCharge01.length >= state.cellCount
      ? crystalGeode.resonanceCharge01
      : null;
  const lavaArr =
    volcanism && volcanism.lavaDepth01.length >= state.cellCount ? volcanism.lavaDepth01 : null;

  let lanterns = 0;
  for (let pass = 0; pass < 2 && lanterns < clampedTarget; pass += 1) {
    for (let z = 2; z < height - 2 && lanterns < clampedTarget; z += 1) {
      for (let x = 2; x < width - 2 && lanterns < clampedTarget; x += 1) {
        const idx = z * width + x;
        const h = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
        const elev01 = clamp01((h - grid.minHeight) / hSpan);
        const slope = Number.isFinite(grid.slopes[idx]) ? grid.slopes[idx] : 0;
        const lava = lavaArr ? clamp01(lavaArr[idx]) : 0;
        if (lava > 0.14 || slope > 0.88) continue;

        let tooClose = false;
        for (let l = 0; l < lanterns; l += 1) {
          const dx = state.lanternCellX[l] - x;
          const dz = state.lanternCellZ[l] - z;
          if (dx * dx + dz * dz < 11) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        const moist = moistureArr ? clamp01(moistureArr[idx]) : 0.25;
        const canopy = forestArr ? clamp01(forestArr[idx]) : 0.15;
        const resonance = resonanceArr ? clamp01(resonanceArr[idx]) : 0;

        const affinity =
          moist * 0.36 +
          canopy * 0.3 +
          resonance * 0.24 +
          (1 - Math.abs(elev01 - 0.42)) * 0.22;

        const hash = deterministicCellHash01(x, z, 9403 + pass * 277);
        const threshold = pass === 0 ? 0.62 : 0.4;
        if ((pass === 0 && affinity < 0.28) || hash < threshold) continue;

        state.lanternCellX[lanterns] = x;
        state.lanternCellZ[lanterns] = z;
        state.lanternRadius[lanterns] = 0.65 + deterministicCellHash01(x, z, 9521) * 0.38;
        state.lanternGlow01[lanterns] = clampRange(0.48 + affinity * 0.46, 0.4, 0.96);
        state.lanternPhase[lanterns] = deterministicCellHash01(x, z, 9643) * Math.PI * 2;
        state.lanternYawRad[lanterns] = deterministicCellHash01(x, z, 9767) * Math.PI * 2;

        for (let oz = -1; oz <= 1; oz += 1) {
          for (let ox = -1; ox <= 1; ox += 1) {
            const nx = x + ox;
            const nz = z + oz;
            if (nx < 0 || nz < 0 || nx >= width || nz >= height) continue;
            const nIdx = nz * width + nx;
            if (lavaArr && lavaArr[nIdx] > 0.18) continue;
            const falloff = ox === 0 && oz === 0 ? 1.0 : ox === 0 || oz === 0 ? 0.66 : 0.44;
            state.myceliumMat01[nIdx] = Math.max(
              state.myceliumMat01[nIdx],
              clamp01(0.76 * falloff),
            );
            state.fruitingCap01[nIdx] = Math.max(
              state.fruitingCap01[nIdx],
              clamp01((ox === 0 && oz === 0 ? 0.78 : 0.46) * falloff),
            );
            state.bioluminescence01[nIdx] = Math.max(
              state.bioluminescence01[nIdx],
              clamp01(0.58 * falloff),
            );
            state.capScale[nIdx] = clampRange(
              0.3 + state.fruitingCap01[nIdx] * 0.76,
              0,
              1.25,
            );
          }
        }
        lanterns += 1;
      }
    }
  }

  // Deterministic fallback central mushroom grove on flat or tiny grids
  if (lanterns === 0 && width >= 4 && height >= 4) {
    const cx = Math.floor(width * 0.46);
    const cz = Math.floor(height * 0.56);
    const idx = cz * width + cx;
    state.lanternCellX[0] = cx;
    state.lanternCellZ[0] = cz;
    state.lanternRadius[0] = 0.82;
    state.lanternGlow01[0] = 0.74;
    state.lanternPhase[0] = 0.7;
    state.lanternYawRad[0] = 0.52;
    state.myceliumMat01[idx] = 0.84;
    state.fruitingCap01[idx] = 0.76;
    state.bioluminescence01[idx] = 0.64;
    state.capScale[idx] = 0.88;
    lanterns = 1;
  }

  state.activeLanternCount = lanterns;
}

function rebuildBioluminescentInstances(
  grid: LivingTerrainGrid,
  state: LivingBioluminescentFloraState,
  dt: number,
  stiffness: number,
  damping: number,
  reducedMotion: boolean,
  nocturnalFactor: number,
): void {
  const width = state.width;
  const height = state.height;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  let activeClusters = 0;
  let myceliumCells = 0;
  let fruitingCells = 0;
  let peakBio = 0;
  let glowSumX = 0;
  let glowSumY = 0;
  let glowSumZ = 0;
  let glowWeightSum = 0;

  for (let z = 1; z < height - 1; z += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;
      const mycelium = clamp01(state.myceliumMat01[idx]);
      const cap = clamp01(state.fruitingCap01[idx]);
      const bio = clamp01(state.bioluminescence01[idx]);

      if (mycelium >= 0.14) myceliumCells += 1;
      if (cap >= 0.12) fruitingCells += 1;
      if (bio > peakBio) peakBio = bio;

      const targetScale = cap >= 0.14 ? clampRange(0.28 + cap * 0.86, 0.22, 1.26) : 0;
      if (reducedMotion) {
        state.capScale[idx] = targetScale;
        state.capVelocity[idx] = 0;
      } else {
        const accel =
          (targetScale - state.capScale[idx]) * stiffness - state.capVelocity[idx] * damping;
        state.capVelocity[idx] += accel * dt;
        state.capScale[idx] = clampRange(
          state.capScale[idx] + state.capVelocity[idx] * dt,
          0,
          1.32,
        );
      }

      if (state.enabled && state.capScale[idx] > 0.1 && activeClusters < state.clusterCapacity) {
        const hCenter = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
        const hLeft = Number.isFinite(grid.heights[idx - 1]) ? grid.heights[idx - 1] : hCenter;
        const hRight = Number.isFinite(grid.heights[idx + 1]) ? grid.heights[idx + 1] : hCenter;
        const hUp = Number.isFinite(grid.heights[idx - width]) ? grid.heights[idx - width] : hCenter;
        const hDown = Number.isFinite(grid.heights[idx + width]) ? grid.heights[idx + width] : hCenter;

        const gradX = (hLeft - hRight) / (2 * cellSize);
        const gradZ = (hUp - hDown) / (2 * cellSize);

        state.clusterCellX[activeClusters] = x;
        state.clusterCellZ[activeClusters] = z;
        state.clusterTiltX[activeClusters] = clampRange(Math.atan(gradZ) * 0.28, -0.28, 0.28);
        state.clusterTiltZ[activeClusters] = clampRange(-Math.atan(gradX) * 0.28, -0.28, 0.28);
        state.clusterYawRad[activeClusters] =
          deterministicCellHash01(x, z, 9851) * Math.PI * 2;

        const kindHash = deterministicCellHash01(x, z, 9923);
        state.clusterKind[activeClusters] =
          kindHash < 0.44
            ? MYCELIUM_KIND_CYAN
            : kindHash < 0.78
              ? MYCELIUM_KIND_INDIGO
              : MYCELIUM_KIND_EMERALD;
        state.clusterGlow01[activeClusters] = clampRange(
          bio * 0.68 + cap * 0.32,
          0.14,
          1.0,
        );
        activeClusters += 1;

        if (bio >= 0.16) {
          const w = bio * cap;
          glowSumX += (x * cellSize - halfSpanX) * w;
          glowSumY += (hCenter + 0.9) * w;
          glowSumZ += (z * cellSize - halfSpanZ) * w;
          glowWeightSum += w;
        }
      }
    }
  }

  if (glowWeightSum <= 0 && state.activeLanternCount > 0) {
    const lx = state.lanternCellX[0];
    const lz = state.lanternCellZ[0];
    const lIdx = lz * width + lx;
    const lh =
      lIdx >= 0 && lIdx < state.cellCount && Number.isFinite(grid.heights[lIdx])
        ? grid.heights[lIdx]
        : 2;
    state.glowWorldX = lx * cellSize - halfSpanX;
    state.glowWorldY = lh + 1.1;
    state.glowWorldZ = lz * cellSize - halfSpanZ;
  } else if (glowWeightSum > 0) {
    state.glowWorldX = glowSumX / glowWeightSum;
    state.glowWorldY = glowSumY / glowWeightSum;
    state.glowWorldZ = glowSumZ / glowWeightSum;
  }

  state.glowIntensity01 =
    state.enabled && (activeClusters > 0 || state.activeLanternCount > 0)
      ? clampRange(
          (peakBio * 0.65 + state.bloomBoost01 * 0.48) * (0.42 + nocturnalFactor * 0.75),
          0.14,
          1.2,
        )
      : 0;

  state.activeClusterCount = activeClusters;
  state.myceliumCellCount = myceliumCells;
  state.fruitingCellCount = fruitingCells;
  state.peakBioluminescence01 = peakBio;

  // Populate drifting nocturnal bioluminescent spore motes above active lanterns
  if (!state.enabled || state.activeLanternCount <= 0) {
    state.activeMoteCount = 0;
    return;
  }

  let moteCount = 0;
  const motesPerLantern = Math.max(
    4,
    Math.floor(state.moteCapacity / Math.max(1, state.activeLanternCount)),
  );
  for (let l = 0; l < state.activeLanternCount && moteCount < state.moteCapacity; l += 1) {
    const lx = state.lanternCellX[l];
    const lz = state.lanternCellZ[l];
    if (lx < 0 || lz < 0 || lx >= width || lz >= height) continue;
    const lIdx = lz * width + lx;
    const lh = Number.isFinite(grid.heights[lIdx]) ? grid.heights[lIdx] : 0;
    const wx = lx * cellSize - halfSpanX;
    const wz = lz * cellSize - halfSpanZ;
    const glowPower = clampRange(state.lanternGlow01[l] + state.bloomBoost01 * 0.35, 0.25, 1.2);

    for (let m = 0; m < motesPerLantern && moteCount < state.moteCapacity; m += 1) {
      const h0 = deterministicCellHash01(lx + m, lz * 3 + l, 10037);
      const h1 = deterministicCellHash01(lx * 5 + l, lz + m, 10141);
      state.moteAnchorX[moteCount] = wx;
      state.moteAnchorY[moteCount] = lh + 0.45 + h0 * 1.45;
      state.moteAnchorZ[moteCount] = wz;
      state.motePhase[moteCount] = (h0 + h1) * Math.PI * 2;
      state.moteSpeed[moteCount] = 0.42 + h1 * 0.82 * glowPower;
      state.moteOrbitRadius[moteCount] = (0.34 + h0 * 0.78) * cellSize;
      state.moteScale[moteCount] = clampRange(0.2 + glowPower * 0.34, 0.16, 0.72);
      moteCount += 1;
    }
  }
  state.activeMoteCount = moteCount;
}

export function createLivingBioluminescentFloraState(
  grid: LivingTerrainGrid,
  options?: CreateLivingBioluminescentFloraOptions,
): LivingBioluminescentFloraState {
  const width = Math.max(2, grid?.width | 0);
  const height = Math.max(2, grid?.height | 0);
  const cellCount = width * height;

  const state: LivingBioluminescentFloraState = {
    width,
    height,
    cellCount,
    clusterCapacity: MAX_LIVING_MYCELIUM_CLUSTERS,
    lanternCapacity: MAX_LIVING_SPORE_LANTERNS,
    moteCapacity: MAX_LIVING_SPORE_MOTES,

    myceliumMat01: new Float32Array(cellCount),
    fruitingCap01: new Float32Array(cellCount),
    bioluminescence01: new Float32Array(cellCount),
    capScale: new Float32Array(cellCount),
    capVelocity: new Float32Array(cellCount),

    lanternCellX: new Int32Array(MAX_LIVING_SPORE_LANTERNS),
    lanternCellZ: new Int32Array(MAX_LIVING_SPORE_LANTERNS),
    lanternRadius: new Float32Array(MAX_LIVING_SPORE_LANTERNS),
    lanternGlow01: new Float32Array(MAX_LIVING_SPORE_LANTERNS),
    lanternPhase: new Float32Array(MAX_LIVING_SPORE_LANTERNS),
    lanternYawRad: new Float32Array(MAX_LIVING_SPORE_LANTERNS),
    activeLanternCount: 0,

    clusterCellX: new Int32Array(MAX_LIVING_MYCELIUM_CLUSTERS),
    clusterCellZ: new Int32Array(MAX_LIVING_MYCELIUM_CLUSTERS),
    clusterTiltX: new Float32Array(MAX_LIVING_MYCELIUM_CLUSTERS),
    clusterTiltZ: new Float32Array(MAX_LIVING_MYCELIUM_CLUSTERS),
    clusterYawRad: new Float32Array(MAX_LIVING_MYCELIUM_CLUSTERS),
    clusterKind: new Uint8Array(MAX_LIVING_MYCELIUM_CLUSTERS),
    clusterGlow01: new Float32Array(MAX_LIVING_MYCELIUM_CLUSTERS),
    activeClusterCount: 0,

    moteAnchorX: new Float32Array(MAX_LIVING_SPORE_MOTES),
    moteAnchorY: new Float32Array(MAX_LIVING_SPORE_MOTES),
    moteAnchorZ: new Float32Array(MAX_LIVING_SPORE_MOTES),
    motePhase: new Float32Array(MAX_LIVING_SPORE_MOTES),
    moteSpeed: new Float32Array(MAX_LIVING_SPORE_MOTES),
    moteOrbitRadius: new Float32Array(MAX_LIVING_SPORE_MOTES),
    moteScale: new Float32Array(MAX_LIVING_SPORE_MOTES),
    activeMoteCount: 0,

    enabled: options?.enabled !== false,
    bloomBoost01: 0,
    glowWorldX: 0,
    glowWorldY: 3.2,
    glowWorldZ: 0,
    glowIntensity01: 0,
    myceliumCellCount: 0,
    fruitingCellCount: 0,
    peakBioluminescence01: 0,
    totalSporeBlooms: 0,
    totalCapsSprouted: 0,
    elapsedSimTime: 0,
    tick: 0,
  };

  if (options?.seedGroves !== false) {
    seedInitialBioluminescentGroves(
      grid,
      state,
      options?.moisture ?? null,
      options?.forest ?? null,
      options?.crystalGeode ?? null,
      options?.volcanism ?? null,
      options?.targetLanternCount ?? 5,
    );
  }

  rebuildBioluminescentInstances(
    grid,
    state,
    0.05,
    DEFAULT_FLORA_SPRING_STIFFNESS,
    DEFAULT_FLORA_SPRING_DAMPING,
    true,
    0.55,
  );

  return state;
}

export function setLivingBioluminescentFloraEnabled(
  state: LivingBioluminescentFloraState | null,
  enabled: boolean,
): boolean {
  if (!state) return false;
  state.enabled = Boolean(enabled);
  if (!state.enabled) {
    state.activeClusterCount = 0;
    state.activeMoteCount = 0;
    state.glowIntensity01 = 0;
  }
  state.tick += 1;
  return state.enabled;
}

/**
 * Advances subterranean mycelium colonization, spring-damped luminous mushroom fruiting,
 * nocturnal bioluminescence amplification, rain spore boost, and molten-lava scorching.
 * Zero heap allocations.
 */
export function stepLivingBioluminescentFlora(
  grid: LivingTerrainGrid,
  state: LivingBioluminescentFloraState | null,
  deltaSec: number,
  options?: StepLivingBioluminescentFloraOptions,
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

  const maxDelta = sanitizePositive(options?.maxDeltaSec, MAX_BIOLUMINESCENT_DELTA_SEC, 1);
  const dt = Math.min(deltaSec, maxDelta);
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const stiffness = sanitizePositive(
    options?.springStiffness,
    DEFAULT_FLORA_SPRING_STIFFNESS,
    120,
  );
  const damping = sanitizePositive(
    options?.springDamping,
    DEFAULT_FLORA_SPRING_DAMPING,
    40,
  );

  if (!reducedMotion) {
    state.elapsedSimTime += dt;
  }

  const atmosphere = options?.atmosphere ?? null;
  const nocturnalFactor = resolveNocturnalFactor(atmosphere);

  if (!state.enabled) {
    state.bloomBoost01 = Math.max(0, state.bloomBoost01 - dt * 0.45);
    rebuildBioluminescentInstances(
      grid,
      state,
      dt,
      stiffness,
      damping,
      reducedMotion,
      nocturnalFactor,
    );
    state.tick += 1;
    return true;
  }

  const width = state.width;
  const height = state.height;
  const growthRate = sanitizePositive(
    options?.myceliumGrowthRate,
    DEFAULT_MYCELIUM_GROWTH_RATE,
    2.5,
  );

  const moisture = options?.moisture ?? null;
  const forest = options?.forest ?? null;
  const weather = options?.weather ?? null;
  const geothermal = options?.geothermal ?? null;
  const volcanism = options?.volcanism ?? null;
  const crystalGeode = options?.crystalGeode ?? null;

  const moistureArr =
    moisture && moisture.moisture.length >= state.cellCount ? moisture.moisture : null;
  const forestArr =
    forest && forest.canopyMaturity.length >= state.cellCount ? forest.canopyMaturity : null;
  const rainArr =
    weather && weather.rainRate01.length >= state.cellCount ? weather.rainRate01 : null;
  const geoHeatArr =
    geothermal && geothermal.heatField01.length >= state.cellCount
      ? geothermal.heatField01
      : null;
  const lavaArr =
    volcanism && volcanism.lavaDepth01.length >= state.cellCount ? volcanism.lavaDepth01 : null;
  const resonanceArr =
    crystalGeode && crystalGeode.resonanceCharge01.length >= state.cellCount
      ? crystalGeode.resonanceCharge01
      : null;

  // Spore lantern anchors radiate steady mycelium nutrients & nocturnal pulse
  for (let l = 0; l < state.activeLanternCount; l += 1) {
    const lx = state.lanternCellX[l];
    const lz = state.lanternCellZ[l];
    if (lx < 1 || lz < 1 || lx >= width - 1 || lz >= height - 1) continue;
    const lIdx = lz * width + lx;
    const pulse = reducedMotion
      ? 1
      : 0.78 + 0.22 * Math.sin(state.elapsedSimTime * 1.45 + state.lanternPhase[l]);
    const emit = (0.14 + state.bloomBoost01 * 0.45) * pulse * dt;
    state.myceliumMat01[lIdx] = clamp01(state.myceliumMat01[lIdx] + emit * 0.55);
    state.bioluminescence01[lIdx] = clamp01(
      state.bioluminescence01[lIdx] + emit * (0.45 + nocturnalFactor * 0.55),
    );
    state.lanternGlow01[l] = clampRange(
      0.38 + state.bioluminescence01[lIdx] * 0.5 + state.bloomBoost01 * 0.24,
      0.26,
      1.0,
    );
  }

  for (let z = 1; z < height - 1; z += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = z * width + x;

      const moist = moistureArr ? clamp01(moistureArr[idx]) : 0.22;
      const canopy = forestArr ? clamp01(forestArr[idx]) : 0;
      const rain = rainArr ? clamp01(rainArr[idx]) : 0;
      const geoHeat = geoHeatArr ? clamp01(geoHeatArr[idx]) : 0;
      const lava = lavaArr ? clamp01(lavaArr[idx]) : 0;
      const resonance = resonanceArr ? clamp01(resonanceArr[idx]) : 0;

      if (lava > 0.2) {
        // Active lava scorches fruiting mushroom caps and recedes subterranean mycelium
        const scorched = Math.min(state.fruitingCap01[idx], lava * dt * 1.25);
        state.fruitingCap01[idx] = clamp01(state.fruitingCap01[idx] - scorched);
        state.myceliumMat01[idx] = Math.max(0, state.myceliumMat01[idx] - lava * dt * 0.45);
        state.bioluminescence01[idx] = Math.max(
          0,
          state.bioluminescence01[idx] - dt * 0.72,
        );
        continue;
      }

      // Moist shaded forest soil, rain & crystal resonance nourish mycelium mats
      const habitatFeed =
        moist * 0.34 +
        canopy * 0.32 +
        rain * 0.28 +
        resonance * 0.24 +
        Math.min(0.22, geoHeat * 0.25);

      if (habitatFeed > 0.14) {
        state.myceliumMat01[idx] = clamp01(
          state.myceliumMat01[idx] + habitatFeed * 0.14 * dt,
        );
      } else {
        state.myceliumMat01[idx] = Math.max(0, state.myceliumMat01[idx] - dt * 0.025);
      }

      const mycelium = clamp01(state.myceliumMat01[idx]);
      const prevCap = clamp01(state.fruitingCap01[idx]);

      if (mycelium > 0.2) {
        const fruitingCatalyst =
          1 + rain * 0.65 + nocturnalFactor * 0.55 + state.bloomBoost01 * 1.85;
        const nextCap = clamp01(
          prevCap + (mycelium - 0.16) * growthRate * fruitingCatalyst * dt,
        );
        if (prevCap < 0.2 && nextCap >= 0.2) {
          state.totalCapsSprouted += 1;
        }
        state.fruitingCap01[idx] = nextCap;

        const targetBio = clamp01(
          (nextCap * 0.55 + resonance * 0.35 + state.bloomBoost01 * 0.48) *
            (0.32 + nocturnalFactor * 0.82),
        );
        const curBio = clamp01(state.bioluminescence01[idx]);
        state.bioluminescence01[idx] = clamp01(
          curBio + (targetBio - curBio) * Math.min(1, dt * 2.4),
        );

        // Bioluminescent spore bloom enriches soil moisture gently
        if (moistureArr && state.bloomBoost01 > 0.2) {
          moistureArr[idx] = clamp01(moistureArr[idx] + state.bloomBoost01 * dt * 0.05);
        }
      } else {
        state.fruitingCap01[idx] = Math.max(0, prevCap - dt * 0.12);
        state.bioluminescence01[idx] = Math.max(0, state.bioluminescence01[idx] - dt * 0.18);
      }
    }
  }

  state.bloomBoost01 = Math.max(0, state.bloomBoost01 - dt * 0.24);
  rebuildBioluminescentInstances(
    grid,
    state,
    dt,
    stiffness,
    damping,
    reducedMotion,
    nocturnalFactor,
  );
  state.tick += 1;
  return true;
}

/**
 * Triggers a nocturnal bioluminescent spore bloom across active mycelium groves,
 * sprouting glowing mushroom clusters and drifting spores while preserving `enabled`.
 */
export function triggerBioluminescentSporeBloom(
  grid: LivingTerrainGrid,
  state: LivingBioluminescentFloraState | null,
  intensity01 = 0.9,
  options?: StepLivingBioluminescentFloraOptions,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  const safeIntensity = clampRange(intensity01, 0.35, 1.0);
  const wasEnabled = state.enabled;
  state.enabled = true;
  state.bloomBoost01 = Math.max(state.bloomBoost01, safeIntensity);
  state.totalSporeBlooms += 1;

  if (state.activeLanternCount <= 0) {
    seedInitialBioluminescentGroves(
      grid,
      state,
      options?.moisture ?? null,
      options?.forest ?? null,
      options?.crystalGeode ?? null,
      options?.volcanism ?? null,
      5,
    );
  }

  const width = state.width;
  const height = state.height;
  const lavaArr =
    options?.volcanism && options.volcanism.lavaDepth01.length >= state.cellCount
      ? options.volcanism.lavaDepth01
      : null;

  for (let l = 0; l < state.activeLanternCount; l += 1) {
    const cx = state.lanternCellX[l];
    const cz = state.lanternCellZ[l];
    state.lanternGlow01[l] = clampRange(0.75 + safeIntensity * 0.25, 0.5, 1.0);

    for (let oz = -2; oz <= 2; oz += 1) {
      for (let ox = -2; ox <= 2; ox += 1) {
        const nx = cx + ox;
        const nz = cz + oz;
        if (nx < 1 || nz < 1 || nx >= width - 1 || nz >= height - 1) continue;
        const dist = Math.hypot(ox, oz);
        if (dist > 2.35) continue;

        const nIdx = nz * width + nx;
        if (lavaArr && lavaArr[nIdx] > 0.22) continue;

        const falloff = clamp01(1 - dist / 2.45);
        state.myceliumMat01[nIdx] = clamp01(
          state.myceliumMat01[nIdx] + safeIntensity * falloff * 0.52,
        );
        const prevCap = state.fruitingCap01[nIdx];
        const nextCap = clamp01(prevCap + safeIntensity * falloff * 0.64);
        if (prevCap < 0.2 && nextCap >= 0.2) {
          state.totalCapsSprouted += 1;
        }
        state.fruitingCap01[nIdx] = nextCap;
        state.bioluminescence01[nIdx] = clamp01(
          state.bioluminescence01[nIdx] + safeIntensity * falloff * 0.78,
        );
      }
    }
  }

  const nocturnalFactor = resolveNocturnalFactor(options?.atmosphere ?? null);
  rebuildBioluminescentInstances(
    grid,
    state,
    0.05,
    sanitizePositive(options?.springStiffness, DEFAULT_FLORA_SPRING_STIFFNESS, 120),
    sanitizePositive(options?.springDamping, DEFAULT_FLORA_SPRING_DAMPING, 40),
    true,
    nocturnalFactor,
  );

  state.enabled = wasEnabled;
  if (!state.enabled) {
    state.activeClusterCount = 0;
    state.activeMoteCount = 0;
    state.glowIntensity01 = 0;
  }
  state.tick += 1;
  return true;
}

/**
 * Harvests/prunes overgrown fruiting mushroom caps while keeping subterranean
 * mycelium networks intact for future nocturnal blooms.
 */
export function pruneBioluminescentCaps(
  grid: LivingTerrainGrid,
  state: LivingBioluminescentFloraState | null,
): number {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return 0;
  }

  let pruned = 0;
  for (let i = 0; i < state.cellCount; i += 1) {
    if (state.fruitingCap01[i] > 0.14) {
      pruned += 1;
    }
    state.fruitingCap01[i] = 0;
    state.capScale[i] = 0;
    state.capVelocity[i] = 0;
    state.bioluminescence01[i] = Math.min(state.bioluminescence01[i], 0.16);
  }

  state.bloomBoost01 = 0;
  rebuildBioluminescentInstances(
    grid,
    state,
    0.05,
    DEFAULT_FLORA_SPRING_STIFFNESS,
    DEFAULT_FLORA_SPRING_DAMPING,
    true,
    0.55,
  );
  state.tick += 1;
  return pruned;
}

export function resetLivingBioluminescentFlora(
  grid: LivingTerrainGrid,
  state: LivingBioluminescentFloraState | null,
  options?: CreateLivingBioluminescentFloraOptions,
): boolean {
  if (!grid || !state || grid.width !== state.width || grid.height !== state.height) {
    return false;
  }

  state.myceliumMat01.fill(0);
  state.fruitingCap01.fill(0);
  state.bioluminescence01.fill(0);
  state.capScale.fill(0);
  state.capVelocity.fill(0);
  state.activeLanternCount = 0;
  state.activeClusterCount = 0;
  state.activeMoteCount = 0;
  state.bloomBoost01 = 0;
  state.glowIntensity01 = 0;
  state.totalSporeBlooms = 0;
  state.totalCapsSprouted = 0;

  if (options?.seedGroves !== false) {
    seedInitialBioluminescentGroves(
      grid,
      state,
      options?.moisture ?? null,
      options?.forest ?? null,
      options?.crystalGeode ?? null,
      options?.volcanism ?? null,
      options?.targetLanternCount ?? 5,
    );
  }

  rebuildBioluminescentInstances(
    grid,
    state,
    0.05,
    DEFAULT_FLORA_SPRING_STIFFNESS,
    DEFAULT_FLORA_SPRING_DAMPING,
    true,
    0.55,
  );
  state.tick += 1;
  return true;
}

/**
 * Zero-allocation terrain vertex color tinting for luminous subterranean mycelium
 * mats and bioluminescent spore moss rings.
 */
export function applyBioluminescentFloraToTerrainColors(
  params: ApplyBioluminescentFloraToTerrainColorsParams,
): number {
  const geometry = params?.geometry;
  const grid = params?.grid;
  const flora = params?.bioluminescentFlora;
  if (
    !geometry ||
    !grid ||
    !flora ||
    grid.width !== flora.width ||
    grid.height !== flora.height
  ) {
    return 0;
  }

  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr || !(colorAttr.array instanceof Float32Array)) {
    return 0;
  }

  const colorArray = colorAttr.array;
  const cellCount = flora.cellCount;
  if (colorArray.length < cellCount * 3) {
    return 0;
  }

  const veinRgb = params.myceliumVeinRgb ?? DEFAULT_MYCELIUM_VEIN_RGB;
  const glowRgb = params.bloomGlowRgb ?? DEFAULT_BLOOM_GLOW_RGB;

  let tintedCount = 0;
  for (let i = 0; i < cellCount; i += 1) {
    const mycelium01 = clamp01(flora.myceliumMat01[i]);
    const bio01 = clamp01(flora.bioluminescence01[i]);
    if (mycelium01 <= 0.08 && bio01 <= 0.08) continue;

    const offset = i * 3;
    let r = colorArray[offset];
    let g = colorArray[offset + 1];
    let b = colorArray[offset + 2];

    if (mycelium01 > 0.08) {
      const k = mycelium01 * 0.34;
      r += (veinRgb[0] - r) * k;
      g += (veinRgb[1] - g) * k;
      b += (veinRgb[2] - b) * k;
    }

    if (bio01 > 0.08) {
      const k = clampRange(bio01 * 0.44, 0, 0.56);
      r += (glowRgb[0] - r) * k;
      g += (glowRgb[1] - g) * k;
      b += (glowRgb[2] - b) * k;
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
 * Writes grounded bioluminescent mushroom cluster matrices into a pre-allocated Float32Array.
 * Zero heap allocations.
 */
export function writeLivingMyceliumClusterMatrices(
  grid: LivingTerrainGrid,
  state: LivingBioluminescentFloraState,
  matrices: Float32Array,
  options?: WriteBioluminescentMatricesOptions,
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
  const pulseAmp = reducedMotion
    ? 0
    : clampRange(
        typeof options?.pulseAmplitude === 'number' && Number.isFinite(options.pulseAmplitude)
          ? options.pulseAmplitude
          : 0.065,
        0,
        0.25,
      );
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const cx = state.clusterCellX[i];
    const cz = state.clusterCellZ[i];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const idx = cz * grid.width + cx;
    const groundY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    const scale01 = clampRange(state.capScale[idx], 0, 1.32);
    if (scale01 <= 0.08) continue;

    const glow = clamp01(state.clusterGlow01[i]);
    const breathe = reducedMotion ? 1 : 1 + Math.sin(t * 2.1 + cx * 0.7 + cz * 0.5) * pulseAmp;

    const worldX = cx * cellSize - halfSpanX;
    const worldZ = cz * cellSize - halfSpanZ;
    const baseScale = cellSize * (0.36 + glow * 0.3) * scale01;

    _scratchPos.set(worldX, Math.max(0, groundY - 0.03), worldZ);
    _scratchEuler.set(
      state.clusterTiltX[i],
      state.clusterYawRad[i],
      state.clusterTiltZ[i],
    );
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(baseScale * breathe, baseScale * (0.9 + glow * 0.42), baseScale * breathe);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes grounded luminous coral-fungus spore lantern matrices into a pre-allocated Float32Array.
 * Zero heap allocations.
 */
export function writeLivingSporeLanternMatrices(
  grid: LivingTerrainGrid,
  state: LivingBioluminescentFloraState,
  matrices: Float32Array,
  options?: WriteBioluminescentMatricesOptions,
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
  const count = Math.min(state.activeLanternCount, state.lanternCapacity, maxSlots);
  if (count <= 0) return 0;

  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const reducedMotion = Boolean(options?.prefersReducedMotion);
  const t = reducedMotion ? 0 : state.elapsedSimTime;

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const cx = state.lanternCellX[i];
    const cz = state.lanternCellZ[i];
    if (cx < 0 || cz < 0 || cx >= grid.width || cz >= grid.height) continue;

    const idx = cz * grid.width + cx;
    const groundY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
    const radius = clampRange(state.lanternRadius[i], 0.45, 1.4);
    const glow = clampRange(state.lanternGlow01[i], 0.25, 1.0);
    const breathe = reducedMotion ? 1 : 1 + Math.sin(t * 1.7 + state.lanternPhase[i]) * 0.045;

    const worldX = cx * cellSize - halfSpanX;
    const worldZ = cz * cellSize - halfSpanZ;
    const sx = cellSize * radius * 0.88;
    const sy = cellSize * (0.55 + glow * 0.36) * breathe;

    _scratchPos.set(worldX, Math.max(0, groundY - 0.04), worldZ);
    _scratchEuler.set(0, state.lanternYawRad[i], 0);
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(sx, sy, sx);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

/**
 * Writes drifting nocturnal bioluminescent spore mote matrices into a pre-allocated Float32Array.
 * Freezes cleanly when `prefersReducedMotion` is true. Zero heap allocations.
 */
export function writeLivingSporeMoteMatrices(
  state: LivingBioluminescentFloraState,
  matrices: Float32Array,
  options?: WriteBioluminescentMatricesOptions,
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

  let written = 0;
  for (let i = 0; i < count; i += 1) {
    const ax = state.moteAnchorX[i];
    const ay = state.moteAnchorY[i];
    const az = state.moteAnchorZ[i];
    const phase = state.motePhase[i];
    const speed = sanitizePositive(state.moteSpeed[i], 0.6, 5);
    const orbit = clampRange(state.moteOrbitRadius[i], 0.15, 2.5);
    const scale = clampRange(state.moteScale[i], 0.12, 1.0);

    if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(az)) continue;

    const angle = reducedMotion ? phase : phase + t * speed;
    const bob = reducedMotion ? 0 : Math.sin(t * speed * 1.3 + phase) * 0.26;
    const pulse = reducedMotion ? 1 : 0.78 + 0.26 * Math.sin(t * 2.4 + phase);

    _scratchPos.set(
      ax + Math.cos(angle) * orbit,
      ay + bob,
      az + Math.sin(angle) * orbit,
    );
    _scratchEuler.set(
      reducedMotion ? 0.15 : t * 0.9 + phase,
      angle,
      reducedMotion ? 0.1 : Math.cos(t + phase) * 0.25,
    );
    _scratchQuat.setFromEuler(_scratchEuler);
    _scratchScale.set(scale * pulse, scale * 1.2 * pulse, scale * pulse);
    _scratchMat.compose(_scratchPos, _scratchQuat, _scratchScale);
    _scratchMat.toArray(matrices, written * MATRIX_ELEMENT_COUNT);
    written += 1;
  }

  return written;
}

export function sampleLivingBioluminescentFloraSummary(
  state: LivingBioluminescentFloraState | null,
): LivingBioluminescentFloraSummary {
  if (!state || state.cellCount <= 0) {
    return {
      enabled: false,
      activeLanternCount: 0,
      activeClusterCount: 0,
      activeMoteCount: 0,
      myceliumCellCount: 0,
      fruitingCellCount: 0,
      myceliumCoveragePercent: 0,
      fruitingCoveragePercent: 0,
      peakBioluminescencePercent: 0,
      totalSporeBlooms: 0,
      totalCapsSprouted: 0,
      isBlooming: false,
      statusFa: 'زیست‌تابی خاموش',
    };
  }

  const myceliumCoveragePercent = clampRange(
    Math.round((state.myceliumCellCount / state.cellCount) * 100),
    0,
    100,
  );
  const fruitingCoveragePercent = clampRange(
    Math.round((state.fruitingCellCount / state.cellCount) * 100),
    0,
    100,
  );
  const peakBioluminescencePercent = clampRange(
    Math.round(clamp01(state.peakBioluminescence01) * 100),
    0,
    100,
  );
  const isBlooming = Boolean(
    state.enabled && (state.bloomBoost01 >= 0.2 || state.peakBioluminescence01 >= 0.55),
  );

  let statusFa = 'شبکه قارچی آرام';
  if (!state.enabled) {
    statusFa = 'زیست‌تابی متوقف';
  } else if (state.bloomBoost01 >= 0.2) {
    statusFa = 'شکوفایی هاگ شبانه';
  } else if (state.activeClusterCount > 0) {
    statusFa = 'چراغ‌های قارچی زنده';
  }

  return {
    enabled: Boolean(state.enabled),
    activeLanternCount: Math.max(0, state.activeLanternCount | 0),
    activeClusterCount: Math.max(0, state.activeClusterCount | 0),
    activeMoteCount: Math.max(0, state.activeMoteCount | 0),
    myceliumCellCount: Math.max(0, state.myceliumCellCount | 0),
    fruitingCellCount: Math.max(0, state.fruitingCellCount | 0),
    myceliumCoveragePercent,
    fruitingCoveragePercent,
    peakBioluminescencePercent,
    totalSporeBlooms: Math.max(0, state.totalSporeBlooms | 0),
    totalCapsSprouted: Math.max(0, state.totalCapsSprouted | 0),
    isBlooming,
    statusFa,
  };
}

export function createLivingBioluminescentFloraSnapshot(
  state: LivingBioluminescentFloraState | null,
): LivingBioluminescentFloraSnapshot {
  if (!state || state.cellCount <= 0) {
    return {
      schemaVersion: LIVING_BIOLUMINESCENT_FLORA_SCHEMA_VERSION,
      width: 0,
      height: 0,
      enabled: true,
      myceliumMatB64: '',
      fruitingCapB64: '',
      bioluminescenceB64: '',
      totalSporeBlooms: 0,
      totalCapsSprouted: 0,
    };
  }

  const myceliumBytes = new Uint8Array(state.cellCount);
  const capBytes = new Uint8Array(state.cellCount);
  const bioBytes = new Uint8Array(state.cellCount);

  for (let i = 0; i < state.cellCount; i += 1) {
    myceliumBytes[i] = Math.round(clamp01(state.myceliumMat01[i]) * 255);
    capBytes[i] = Math.round(clamp01(state.fruitingCap01[i]) * 255);
    bioBytes[i] = Math.round(clamp01(state.bioluminescence01[i]) * 255);
  }

  return {
    schemaVersion: LIVING_BIOLUMINESCENT_FLORA_SCHEMA_VERSION,
    width: state.width,
    height: state.height,
    enabled: Boolean(state.enabled),
    myceliumMatB64: encodeBytesToBase64(myceliumBytes),
    fruitingCapB64: encodeBytesToBase64(capBytes),
    bioluminescenceB64: encodeBytesToBase64(bioBytes),
    totalSporeBlooms: Math.max(0, state.totalSporeBlooms | 0),
    totalCapsSprouted: Math.max(0, state.totalCapsSprouted | 0),
  };
}

export function restoreLivingBioluminescentFloraSnapshot(
  grid: LivingTerrainGrid,
  state: LivingBioluminescentFloraState | null,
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

  const raw = snapshot as Partial<LivingBioluminescentFloraSnapshot>;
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

  let decodedMycelium: Uint8Array | null = null;
  if (typeof raw.myceliumMatB64 === 'string' && raw.myceliumMatB64.length > 0) {
    decodedMycelium = decodeBase64ToBytes(raw.myceliumMatB64);
    if (!decodedMycelium || decodedMycelium.length !== state.cellCount) return false;
  }

  let decodedCap: Uint8Array | null = null;
  if (typeof raw.fruitingCapB64 === 'string' && raw.fruitingCapB64.length > 0) {
    decodedCap = decodeBase64ToBytes(raw.fruitingCapB64);
    if (!decodedCap || decodedCap.length !== state.cellCount) return false;
  }

  let decodedBio: Uint8Array | null = null;
  if (typeof raw.bioluminescenceB64 === 'string' && raw.bioluminescenceB64.length > 0) {
    decodedBio = decodeBase64ToBytes(raw.bioluminescenceB64);
    if (!decodedBio || decodedBio.length !== state.cellCount) return false;
  }

  if (typeof raw.enabled === 'boolean') {
    state.enabled = raw.enabled;
  }

  if (decodedMycelium) {
    for (let i = 0; i < state.cellCount; i += 1) {
      state.myceliumMat01[i] = decodedMycelium[i] / 255;
    }
  }
  if (decodedCap) {
    for (let i = 0; i < state.cellCount; i += 1) {
      const c = decodedCap[i] / 255;
      state.fruitingCap01[i] = c;
      state.capScale[i] = c >= 0.14 ? clampRange(0.28 + c * 0.86, 0.22, 1.26) : 0;
    }
  }
  if (decodedBio) {
    for (let i = 0; i < state.cellCount; i += 1) {
      state.bioluminescence01[i] = decodedBio[i] / 255;
    }
  }

  state.totalSporeBlooms =
    typeof raw.totalSporeBlooms === 'number' &&
    Number.isFinite(raw.totalSporeBlooms) &&
    raw.totalSporeBlooms >= 0
      ? Math.floor(raw.totalSporeBlooms)
      : 0;

  state.totalCapsSprouted =
    typeof raw.totalCapsSprouted === 'number' &&
    Number.isFinite(raw.totalCapsSprouted) &&
    raw.totalCapsSprouted >= 0
      ? Math.floor(raw.totalCapsSprouted)
      : 0;

  rebuildBioluminescentInstances(
    grid,
    state,
    0.05,
    DEFAULT_FLORA_SPRING_STIFFNESS,
    DEFAULT_FLORA_SPRING_DAMPING,
    true,
    0.55,
  );
  state.tick += 1;
  return true;
}

export function resetLivingBioluminescentFloraState(
  state: LivingBioluminescentFloraState | null,
): void {
  if (!state) return;
  state.myceliumMat01.fill(0);
  state.fruitingCap01.fill(0);
  state.bioluminescence01.fill(0);
  state.capScale.fill(0);
  state.capVelocity.fill(0);
  state.lanternCellX.fill(0);
  state.lanternCellZ.fill(0);
  state.lanternRadius.fill(0);
  state.lanternGlow01.fill(0);
  state.lanternPhase.fill(0);
  state.lanternYawRad.fill(0);
  state.clusterCellX.fill(0);
  state.clusterCellZ.fill(0);
  state.clusterTiltX.fill(0);
  state.clusterTiltZ.fill(0);
  state.clusterYawRad.fill(0);
  state.clusterKind.fill(0);
  state.clusterGlow01.fill(0);
  state.moteAnchorX.fill(0);
  state.moteAnchorY.fill(0);
  state.moteAnchorZ.fill(0);
  state.motePhase.fill(0);
  state.moteSpeed.fill(0);
  state.moteOrbitRadius.fill(0);
  state.moteScale.fill(0);
  state.activeLanternCount = 0;
  state.activeClusterCount = 0;
  state.activeMoteCount = 0;
  state.bloomBoost01 = 0;
  state.glowIntensity01 = 0;
  state.myceliumCellCount = 0;
  state.fruitingCellCount = 0;
  state.peakBioluminescence01 = 0;
  state.totalSporeBlooms = 0;
  state.totalCapsSprouted = 0;
  state.elapsedSimTime = 0;
  state.tick = 0;
}

export function disposeLivingBioluminescentFloraState(
  state: LivingBioluminescentFloraState | null,
): void {
  resetLivingBioluminescentFloraState(state);
}

export function disposeLivingBioluminescentFloraResources(
  ...resources: Array<{ dispose?: () => void } | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}
