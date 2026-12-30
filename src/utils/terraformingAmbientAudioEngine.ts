import {
  getSharedAudioHapticController,
} from './audioHapticConcurrencyEngine';
import {
  getAudioFeelSettings,
} from './gameAudioAndFeelEngine';
import type { LivingBiomeFaunaState } from './livingBiomeFaunaEngine';
import type { LivingDayNightPaletteState } from './livingDayNightPaletteEngine';
import type { LivingForestGroveState } from './livingForestGroveEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';
import type { LivingSpringPlacementState } from './livingSpringPlacementEngine';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import {
  getTerraformingAudioBusContext,
  getTerraformingAudioPreferences,
} from './terraformingTactileAudioEngine';
import type { ThermalPresetId } from './thermalPerformanceEngine';

export const TERRAFORMING_AMBIENT_AUDIO_SCHEMA_VERSION = 2 as const;

export const DEFAULT_WATERFALL_NEAR_DISTANCE = 7.5;
export const DEFAULT_WATERFALL_FAR_DISTANCE = 34.0;
export const DEFAULT_WATER_NEAR_DISTANCE = 8.0;
export const DEFAULT_WATER_FAR_DISTANCE = 36.0;
export const DEFAULT_GREENERY_NEAR_DISTANCE = 10.0;
export const DEFAULT_GREENERY_FAR_DISTANCE = 38.0;

const MIN_EXP_GAIN = 0.0001;
const MAX_ACTIVE_BIRD_OSCILLATORS = 8;
const AMBIENT_SMOOTH_RATE = 6.5;

// Natural valley songbird base pitches (pentatonic-inspired warm woodland frequencies in Hz)
const SONGBIRD_BASE_FREQS_HZ: readonly number[] = Object.freeze([
  2093.0, // C7
  2349.32, // D7
  2637.02, // E7
  2793.83, // F7
  3135.96, // G7
  3520.0, // A7
]);

export interface TerraformingAmbientDistanceConfig {
  readonly waterfallNearDistance?: number;
  readonly waterfallFarDistance?: number;
  readonly waterNearDistance?: number;
  readonly waterFarDistance?: number;
  readonly greeneryNearDistance?: number;
  readonly greeneryFarDistance?: number;
}

export interface StepTerraformingAmbientOptions extends TerraformingAmbientDistanceConfig {
  readonly placementState?: LivingSpringPlacementState | null;
  readonly prefersReducedMotion?: boolean;
  readonly mutedOverride?: boolean;
  readonly ambientVolumeOverride?: number;
  readonly isDocumentHidden?: boolean;
  readonly thermalPresetOverride?: ThermalPresetId;
}

export interface TerraformingAmbientAudioState {
  initialized: boolean;
  lastStepMs: number;
  nextBirdChirpMs: number;
  chirpCounter: number;
  lfoPhaseRad: number;
  smoothedWaterfallGain: number;
  smoothedStreamGain: number;
  smoothedBirdGain: number;
  lastWaterfallSpoutCount: number;
  lastGreeneryPercent: number;
}

export interface TerraformingAmbientAudioOutput {
  nearestWaterfallDistance: number;
  nearestWaterDistance: number;
  nearestGreeneryDistance: number;
  waterfallProximity01: number;
  waterProximity01: number;
  greeneryProximity01: number;
  greenery01: number;
  greeneryPercent: number;
  diurnalBirdFactor01: number;
  waterfallVigor01: number;
  waterfallGain: number;
  streamGain: number;
  birdGain: number;
  effectiveMasterAmbientGain: number;
  birdChirpTriggered: boolean;
  birdChirpVariant: number;
  birdChirpGain: number;
}

export interface BirdChirpNoteSpec {
  readonly wave: OscillatorType;
  readonly startFreqHz: number;
  readonly peakFreqHz: number;
  readonly endFreqHz: number;
  readonly startOffsetSec: number;
  readonly durationSec: number;
  readonly gain: number;
}

export interface BirdChirpPhraseSpec {
  readonly variantIndex: number;
  readonly centerFilterHz: number;
  readonly notes: readonly BirdChirpNoteSpec[];
}

export interface TerraformingAmbientSyncResult {
  readonly active: boolean;
  readonly reasonCode:
    | 'OK'
    | 'MUTED'
    | 'HIDDEN'
    | 'ZERO_VOLUME'
    | 'NO_AUDIO_BUS'
    | 'WEB_AUDIO_ERROR';
  readonly waterfallGain: number;
  readonly streamGain: number;
  readonly birdGain: number;
  readonly birdChirpScheduled: boolean;
}

export interface TerraformingAmbientRuntimeSnapshot {
  readonly active: boolean;
  readonly hasNoiseSource: boolean;
  readonly hasLfo: boolean;
  readonly activeBirdOscillatorCount: number;
  readonly hasBuffer: boolean;
  readonly boundContextAlive: boolean;
}

function clamp01(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  if (value >= 1) {
    return 1;
  }
  return Object.is(value, -0) ? 0 : value;
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return Object.is(value, -0) ? 0 : value;
}

function sanitizeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.floor(value);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (!Number.isFinite(x)) return 0;
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Converts a 3D Euclidean distance into a smooth [0, 1] proximity factor
 * (1.0 when inside `nearDist`, tapering smoothly to 0.0 at `farDist`).
 */
export function computeDistanceProximity01(
  distance: number,
  nearDist: number,
  farDist: number,
): number {
  if (typeof distance !== 'number' || !Number.isFinite(distance) || distance < 0) {
    return 0;
  }
  const safeNear = clampFinite(nearDist, 0.1, 200, 7.5);
  const safeFar = Math.max(safeNear + 0.5, clampFinite(farDist, safeNear + 0.5, 500, 34));
  if (distance <= safeNear) return 1;
  if (distance >= safeFar) return 0;
  return 1 - smoothstep(safeNear, safeFar, distance);
}

/**
 * Computes normalized greenery ratio `[0, 1]` and percentage `[0, 100]` from
 * active forest trees, shoreline flora/lush soil, and songbirds.
 */
export function computeGreeneryRatio(
  grid: LivingTerrainGrid | null | undefined,
  moisture: LivingSoilMoistureState | null | undefined,
  forest: LivingForestGroveState | null | undefined,
  fauna?: LivingBiomeFaunaState | null,
): { greenery01: number; greeneryPercent: number } {
  const width = sanitizeNonNegInt(grid?.width, 0);
  const height = sanitizeNonNegInt(grid?.height, 0);
  const totalCells = Math.max(1, width * height);

  const floraCount = sanitizeNonNegInt(moisture?.floraCount, 0);
  const lushCount = sanitizeNonNegInt(moisture?.lushCellCount, 0);
  const treeCount = sanitizeNonNegInt(forest?.activeCount, 0);
  const matureCount = sanitizeNonNegInt(forest?.matureCount, 0);
  const songbirdCount = sanitizeNonNegInt(fauna?.songbirdCount, 0);

  if (floraCount === 0 && lushCount === 0 && treeCount === 0 && songbirdCount === 0) {
    return { greenery01: 0, greeneryPercent: 0 };
  }

  const floraTarget = Math.max(4, Math.min(192, totalCells * 0.22));
  const lushTarget = Math.max(4, totalCells * 0.24);
  const treeTarget = Math.max(4, Math.min(48, totalCells * 0.065));

  const flora01 = clamp01(floraCount / floraTarget);
  const lush01 = clamp01(lushCount / lushTarget);
  const tree01 = clamp01((treeCount + matureCount * 0.55) / treeTarget);
  const bird01 = clamp01(songbirdCount / 6);

  const greenery01 = clamp01(
    tree01 * 0.4 + flora01 * 0.28 + lush01 * 0.22 + bird01 * 0.1,
  );
  const greeneryPercent = Math.round(greenery01 * 100);
  return {
    greenery01,
    greeneryPercent,
  };
}

/**
 * Evaluates diurnal birdsong activity in [0.06, 1.0] across the 24-hour cycle:
 * - Dawn chorus (05:30–09:30): 0.85..1.0
 * - Sunny day (09:30–16:30): 0.78..0.88
 * - Sunset (16:30–19:30): 0.50..0.78
 * - Twilight/Night (19:30–05:30): softly quiets down to 0.06
 */
export function computeDiurnalBirdFactor01(hourOfDay?: number | null): number {
  if (typeof hourOfDay !== 'number' || !Number.isFinite(hourOfDay)) {
    return 0.84;
  }
  const wrapped = ((hourOfDay % 24) + 24) % 24;

  if (wrapped >= 5.0 && wrapped < 6.5) {
    // Dawn awakening
    return 0.12 + smoothstep(5.0, 6.5, wrapped) * 0.88;
  }
  if (wrapped >= 6.5 && wrapped < 9.5) {
    // Morning chorus peak
    return 1.0 - smoothstep(6.5, 9.5, wrapped) * 0.16;
  }
  if (wrapped >= 9.5 && wrapped < 16.5) {
    // Steady warm daytime
    return 0.84;
  }
  if (wrapped >= 16.5 && wrapped < 19.25) {
    // Sunset taper
    return 0.84 - smoothstep(16.5, 19.25, wrapped) * 0.52;
  }
  if (wrapped >= 19.25 && wrapped < 21.0) {
    // Dusk quieting
    return 0.32 - smoothstep(19.25, 21.0, wrapped) * 0.26;
  }
  return 0.06;
}

/**
 * Pure deterministic phrase generator for a brief melodic woodland birdsong burst.
 * Adapts phrase length & richness to thermal preset (`ultra_cool` uses 2 notes,
 * `balanced` uses 3 notes, `high_quality` up to 4 notes).
 */
export function resolveBirdChirpPhraseSpec(
  variantIndex: number,
  greenery01: number,
  diurnalFactor01: number,
  thermalPreset: ThermalPresetId = 'balanced',
): BirdChirpPhraseSpec {
  const safeVariant = sanitizeNonNegInt(variantIndex, 0);
  const safeGreenery = clamp01(greenery01);
  const safeDiurnal = clamp01(diurnalFactor01);

  const noteCount =
    thermalPreset === 'ultra_cool'
      ? 2
      : thermalPreset === 'high_quality' && safeGreenery > 0.45
        ? 4
        : 3;

  const basePitch =
    SONGBIRD_BASE_FREQS_HZ[safeVariant % SONGBIRD_BASE_FREQS_HZ.length];
  const warmthShift = 0.92 + safeDiurnal * 0.12;
  const rootHz = clampFinite(basePitch * warmthShift, 1400, 4600, 2400);

  const notes: BirdChirpNoteSpec[] = [];
  let cursorSec = 0;

  for (let i = 0; i < noteCount; i += 1) {
    const hashStep = ((safeVariant * 17 + i * 31) % 7) / 6;
    const ratio = i === 0 ? 1.0 : i === 1 ? 1.122 + hashStep * 0.08 : i === 2 ? 0.94 + hashStep * 0.22 : 1.25;
    const startHz = clampFinite(rootHz * ratio * (0.86 + hashStep * 0.08), 1300, 4800, 2200);
    const peakHz = clampFinite(startHz * (1.18 + (i % 2) * 0.12), 1400, 5400, 2800);
    const endHz = clampFinite(
      i === noteCount - 1 ? startHz * 0.95 : peakHz * 1.04,
      1300,
      5400,
      2500,
    );
    const durationSec = clampFinite(0.055 + (i % 2) * 0.022 + safeGreenery * 0.018, 0.04, 0.14, 0.07);
    const gain = clampFinite(
      (i === 0 ? 0.052 : i === noteCount - 1 ? 0.046 : 0.038) * (0.65 + safeGreenery * 0.35),
      0.01,
      0.12,
      0.045,
    );

    notes.push({
      wave: i % 2 === 0 ? 'sine' : 'triangle',
      startFreqHz: startHz,
      peakFreqHz: peakHz,
      endFreqHz: endHz,
      startOffsetSec: Number(cursorSec.toFixed(4)),
      durationSec: Number(durationSec.toFixed(4)),
      gain: Number(gain.toFixed(4)),
    });

    cursorSec += durationSec + 0.038 + ((safeVariant + i) % 3) * 0.018;
  }

  return {
    variantIndex: safeVariant,
    centerFilterHz: clampFinite(rootHz * 1.08, 1600, 4800, 2600),
    notes,
  };
}

export function createTerraformingAmbientAudioState(): TerraformingAmbientAudioState {
  return {
    initialized: false,
    lastStepMs: 0,
    nextBirdChirpMs: 1400,
    chirpCounter: 0,
    lfoPhaseRad: 0,
    smoothedWaterfallGain: 0,
    smoothedStreamGain: 0,
    smoothedBirdGain: 0,
    lastWaterfallSpoutCount: 0,
    lastGreeneryPercent: 0,
  };
}

export function createTerraformingAmbientAudioOutput(): TerraformingAmbientAudioOutput {
  return {
    nearestWaterfallDistance: Number.POSITIVE_INFINITY,
    nearestWaterDistance: Number.POSITIVE_INFINITY,
    nearestGreeneryDistance: Number.POSITIVE_INFINITY,
    waterfallProximity01: 0,
    waterProximity01: 0,
    greeneryProximity01: 0,
    greenery01: 0,
    greeneryPercent: 0,
    diurnalBirdFactor01: 0,
    waterfallVigor01: 0,
    waterfallGain: 0,
    streamGain: 0,
    birdGain: 0,
    effectiveMasterAmbientGain: 0,
    birdChirpTriggered: false,
    birdChirpVariant: 0,
    birdChirpGain: 0,
  };
}

function resolveBirdChirpIntervalMs(
  greenery01: number,
  thermalPreset: ThermalPresetId,
  counter: number,
): number {
  const baseMin =
    thermalPreset === 'ultra_cool'
      ? 3100
      : thermalPreset === 'high_quality'
        ? 1350
        : 1950;
  const baseSpan =
    thermalPreset === 'ultra_cool'
      ? 1900
      : thermalPreset === 'high_quality'
        ? 1300
        : 1550;
  const greenerySpeedup = 1 - clamp01(greenery01) * 0.34;
  const deterministicJitter01 = ((counter * 73 + 19) % 17) / 16;
  return Math.round((baseMin + deterministicJitter01 * baseSpan) * greenerySpeedup);
}

/**
 * Zero-allocation spatial & ecological ambient audio evaluator designed for
 * `useFrame` (or deterministic simulation tests). Computes 3D camera distance
 * to waterfalls, water basins, and lush vegetation, plus greenery percentage
 * and 24-hour birdsong cadence into pre-allocated `state` and `out`.
 */
export function stepTerraformingAmbientAudioInPlace(
  state: TerraformingAmbientAudioState,
  grid: LivingTerrainGrid | null | undefined,
  flow: LivingWaterFlowState | null | undefined,
  moisture: LivingSoilMoistureState | null | undefined,
  forest: LivingForestGroveState | null | undefined,
  fauna: LivingBiomeFaunaState | null | undefined,
  dayNight: LivingDayNightPaletteState | null | undefined,
  cameraX: number,
  cameraY: number,
  cameraZ: number,
  nowMs: number,
  deltaSec: number,
  out: TerraformingAmbientAudioOutput,
  options?: StepTerraformingAmbientOptions,
): TerraformingAmbientAudioOutput {
  out.birdChirpTriggered = false;
  out.birdChirpVariant = 0;
  out.birdChirpGain = 0;

  if (!state || !out) {
    return out;
  }

  const safeCamX = clampFinite(cameraX, -1000, 1000, 0);
  const safeCamY = clampFinite(cameraY, -1000, 1000, 12);
  const safeCamZ = clampFinite(cameraZ, -1000, 1000, 12);
  const safeNowMs = clampFinite(nowMs, 0, Number.MAX_SAFE_INTEGER, 0);
  const safeDelta = clampFinite(deltaSec, 0, 0.25, 0.016);

  const prefs = getTerraformingAudioPreferences();
  const feelSettings = getAudioFeelSettings();
  const isMuted = options?.mutedOverride ?? prefs.muted;
  const isHidden = options?.isDocumentHidden === true;
  const reducedMotion = options?.prefersReducedMotion === true;
  const ambientVolume = clampFinite(
    options?.ambientVolumeOverride ?? feelSettings.ambientVolume,
    0,
    1.5,
    0.25,
  );

  const gridWidth = sanitizeNonNegInt(grid?.width, 0);
  const gridHeight = sanitizeNonNegInt(grid?.height, 0);
  const cellSize =
    grid && typeof grid.cellSize === 'number' && Number.isFinite(grid.cellSize) && grid.cellSize > 0
      ? grid.cellSize
      : 1;
  const halfSpanX = (Math.max(1, gridWidth) - 1) * cellSize * 0.5;
  const halfSpanZ = (Math.max(1, gridHeight) - 1) * cellSize * 0.5;

  // 1. Distance from camera to nearest active waterfall plunge/crown
  let minWaterfallDistSq = Number.POSITIVE_INFINITY;
  let minWaterDistSq = Number.POSITIVE_INFINITY;
  let waterfallCount = 0;
  let waterfallStrengthSum = 0;

  if (grid && flow && gridWidth > 0 && gridHeight > 0) {
    const spoutCount = Math.min(
      sanitizeNonNegInt(flow.waterfallCrownCount, 0),
      flow.waterfallCrownX.length,
      flow.waterfallCrownZ.length,
      flow.waterfallLowerCellX.length,
      flow.waterfallLowerCellZ.length,
    );

    for (let i = 0; i < spoutCount; i += 1) {
      const cx = flow.waterfallCrownX[i];
      const cz = flow.waterfallCrownZ[i];
      const lx = flow.waterfallLowerCellX[i];
      const lz = flow.waterfallLowerCellZ[i];
      if (
        cx < 0 ||
        cz < 0 ||
        lx < 0 ||
        lz < 0 ||
        cx >= gridWidth ||
        cz >= gridHeight ||
        lx >= gridWidth ||
        lz >= gridHeight
      ) {
        continue;
      }

      const cIdx = cz * gridWidth + cx;
      const lIdx = lz * gridWidth + lx;
      const ch = Number.isFinite(grid.heights[cIdx]) ? grid.heights[cIdx] : 0;
      const lh = Number.isFinite(grid.heights[lIdx]) ? grid.heights[lIdx] : 0;
      const drop = Math.max(0, ch - lh);
      if (drop <= 0.001) continue;

      const midX = ((cx + lx) * 0.5) * cellSize - halfSpanX;
      const midZ = ((cz + lz) * 0.5) * cellSize - halfSpanZ;
      const midY = (ch + lh) * 0.5;

      const dx = safeCamX - midX;
      const dy = safeCamY - midY;
      const dz = safeCamZ - midZ;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < minWaterfallDistSq) {
        minWaterfallDistSq = distSq;
      }
      if (distSq < minWaterDistSq) {
        minWaterDistSq = distSq;
      }

      const depth =
        cIdx < flow.waterDepth.length && Number.isFinite(flow.waterDepth[cIdx])
          ? Math.max(0, flow.waterDepth[cIdx])
          : 0.08;
      waterfallStrengthSum += Math.min(1, 0.4 + drop * 0.25 + depth * 1.6);
      waterfallCount += 1;
    }

    // 2. Distance from camera to nearest standing/flowing water cell (strided on large grids, exact on small grids)
    const totalCells = gridWidth * gridHeight;
    const stride = totalCells <= 256 ? 1 : 2;
    let wetSamples = 0;
    let sampledCells = 0;

    for (let z = 0; z < gridHeight; z += stride) {
      const rowOffset = z * gridWidth;
      for (let x = 0; x < gridWidth; x += stride) {
        sampledCells += 1;
        const idx = rowOffset + x;
        const depth = flow.waterDepth[idx];
        if (Number.isFinite(depth) && depth > 0.015) {
          wetSamples += 1;
          const wx = x * cellSize - halfSpanX;
          const wz = z * cellSize - halfSpanZ;
          const wy = (Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0) + depth;
          const dx = safeCamX - wx;
          const dy = safeCamY - wy;
          const dz = safeCamZ - wz;
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq < minWaterDistSq) {
            minWaterDistSq = distSq;
          }
        }
      }
    }

    // Also include placed springs directly so freshly planted springs respond instantaneously
    const springs = options?.placementState?.springs;
    if (springs && springs.length > 0) {
      for (let i = 0; i < springs.length; i += 1) {
        const spring = springs[i];
        if (!spring || !Number.isFinite(spring.x) || !Number.isFinite(spring.z)) continue;
        const sx = Math.max(0, Math.min(gridWidth - 1, Math.round(spring.x)));
        const sz = Math.max(0, Math.min(gridHeight - 1, Math.round(spring.z)));
        const idx = sz * gridWidth + sx;
        const wx = sx * cellSize - halfSpanX;
        const wz = sz * cellSize - halfSpanZ;
        const wy = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
        const dx = safeCamX - wx;
        const dy = safeCamY - wy;
        const dz = safeCamZ - wz;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < minWaterDistSq) {
          minWaterDistSq = distSq;
        }
      }
    }

    const wetRatio = sampledCells > 0 ? wetSamples / sampledCells : 0;
    const waterfallVigor01 =
      waterfallCount > 0
        ? clamp01(0.38 + Math.min(1, waterfallStrengthSum / 2.2) * 0.62)
        : 0;
    const streamVigor01 =
      minWaterDistSq < Number.POSITIVE_INFINITY
        ? clamp01(Math.max(wetRatio * 2.4, waterfallCount > 0 ? 0.35 : 0.25))
        : 0;

    out.waterfallVigor01 = waterfallVigor01;

    // 3. Greenery percentage & distance from camera to nearest trees/flora
    let minGreeneryDistSq = Number.POSITIVE_INFINITY;
    if (forest && forest.activeCount > 0) {
      const treeLim = Math.min(forest.activeCount, forest.activeCellX.length, forest.activeCellZ.length);
      for (let i = 0; i < treeLim; i += 1) {
        const tx = forest.activeCellX[i];
        const tz = forest.activeCellZ[i];
        if (tx < 0 || tz < 0 || tx >= gridWidth || tz >= gridHeight) continue;
        const idx = tz * gridWidth + tx;
        const wx = tx * cellSize - halfSpanX;
        const wz = tz * cellSize - halfSpanZ;
        const wy = (Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0) + 0.9;
        const dx = safeCamX - wx;
        const dy = safeCamY - wy;
        const dz = safeCamZ - wz;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < minGreeneryDistSq) {
          minGreeneryDistSq = distSq;
        }
      }
    }
    if (moisture && moisture.floraCount > 0) {
      const floraLim = Math.min(moisture.floraCount, moisture.floraCellX.length, moisture.floraCellZ.length);
      const floraStep = floraLim <= 64 ? 1 : 2;
      for (let i = 0; i < floraLim; i += floraStep) {
        const fx = moisture.floraCellX[i];
        const fz = moisture.floraCellZ[i];
        if (fx < 0 || fz < 0 || fx >= gridWidth || fz >= gridHeight) continue;
        const idx = fz * gridWidth + fx;
        const wx = fx * cellSize - halfSpanX;
        const wz = fz * cellSize - halfSpanZ;
        const wy = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0;
        const dx = safeCamX - wx;
        const dy = safeCamY - wy;
        const dz = safeCamZ - wz;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < minGreeneryDistSq) {
          minGreeneryDistSq = distSq;
        }
      }
    }
    if (minGreeneryDistSq === Number.POSITIVE_INFINITY && minWaterDistSq < Number.POSITIVE_INFINITY) {
      // Fallback when greenery counts are populated in summary without explicit cell arrays
      minGreeneryDistSq = minWaterDistSq;
    }

    const greeneryStats = computeGreeneryRatio(grid, moisture, forest, fauna);
    out.greenery01 = greeneryStats.greenery01;
    out.greeneryPercent = greeneryStats.greeneryPercent;

    const wfDist = Number.isFinite(minWaterfallDistSq) ? Math.sqrt(minWaterfallDistSq) : Number.POSITIVE_INFINITY;
    const wDist = Number.isFinite(minWaterDistSq) ? Math.sqrt(minWaterDistSq) : Number.POSITIVE_INFINITY;
    const gDist = Number.isFinite(minGreeneryDistSq) ? Math.sqrt(minGreeneryDistSq) : Number.POSITIVE_INFINITY;

    out.nearestWaterfallDistance = wfDist;
    out.nearestWaterDistance = wDist;
    out.nearestGreeneryDistance = gDist;

    const wfNear = options?.waterfallNearDistance ?? DEFAULT_WATERFALL_NEAR_DISTANCE;
    const wfFar = options?.waterfallFarDistance ?? DEFAULT_WATERFALL_FAR_DISTANCE;
    const wNear = options?.waterNearDistance ?? DEFAULT_WATER_NEAR_DISTANCE;
    const wFar = options?.waterFarDistance ?? DEFAULT_WATER_FAR_DISTANCE;
    const gNear = options?.greeneryNearDistance ?? DEFAULT_GREENERY_NEAR_DISTANCE;
    const gFar = options?.greeneryFarDistance ?? DEFAULT_GREENERY_FAR_DISTANCE;

    out.waterfallProximity01 = computeDistanceProximity01(wfDist, wfNear, wfFar);
    out.waterProximity01 = computeDistanceProximity01(wDist, wNear, wFar);
    out.greeneryProximity01 =
      greeneryStats.greenery01 > 0
        ? Number.isFinite(gDist)
          ? computeDistanceProximity01(gDist, gNear, gFar)
          : 0.45
        : 0;

    const diurnalFactor = computeDiurnalBirdFactor01(dayNight?.palette?.hourOfDay);
    out.diurnalBirdFactor01 = diurnalFactor;

    const targetWaterfall =
      isMuted || isHidden ? 0 : clamp01(out.waterfallProximity01 * waterfallVigor01);
    const targetStream =
      isMuted || isHidden ? 0 : clamp01(out.waterProximity01 * streamVigor01 * 0.62);
    const targetBird =
      isMuted || isHidden || greeneryStats.greenery01 <= 0.015
        ? 0
        : clamp01(
            greeneryStats.greenery01 *
              (0.28 + 0.72 * out.greeneryProximity01) *
              diurnalFactor,
          );

    if (!state.initialized) {
      state.initialized = true;
      state.lastStepMs = safeNowMs;
      state.nextBirdChirpMs = safeNowMs + 950;
    }

    if (isMuted || isHidden) {
      state.smoothedWaterfallGain = 0;
      state.smoothedStreamGain = 0;
      state.smoothedBirdGain = 0;
    } else if (reducedMotion) {
      state.smoothedWaterfallGain = targetWaterfall;
      state.smoothedStreamGain = targetStream;
      state.smoothedBirdGain = targetBird;
    } else {
      const alpha = clamp01(1 - Math.exp(-safeDelta * AMBIENT_SMOOTH_RATE));
      state.smoothedWaterfallGain += (targetWaterfall - state.smoothedWaterfallGain) * alpha;
      state.smoothedStreamGain += (targetStream - state.smoothedStreamGain) * alpha;
      state.smoothedBirdGain += (targetBird - state.smoothedBirdGain) * alpha;
    }

    state.lastWaterfallSpoutCount = waterfallCount;
    state.lastGreeneryPercent = greeneryStats.greeneryPercent;
    state.lfoPhaseRad = (state.lfoPhaseRad + safeDelta * 1.15) % (Math.PI * 2);
  } else {
    out.nearestWaterfallDistance = Number.POSITIVE_INFINITY;
    out.nearestWaterDistance = Number.POSITIVE_INFINITY;
    out.nearestGreeneryDistance = Number.POSITIVE_INFINITY;
    out.waterfallProximity01 = 0;
    out.waterProximity01 = 0;
    out.greeneryProximity01 = 0;
    out.greenery01 = 0;
    out.greeneryPercent = 0;
    out.diurnalBirdFactor01 = 0;
    out.waterfallVigor01 = 0;
    state.smoothedWaterfallGain = 0;
    state.smoothedStreamGain = 0;
    state.smoothedBirdGain = 0;
  }

  const effectiveMaster = isMuted || isHidden ? 0 : clampFinite(ambientVolume, 0, 1.5, 0.25);
  out.effectiveMasterAmbientGain = effectiveMaster;
  out.waterfallGain = clamp01(state.smoothedWaterfallGain);
  out.streamGain = clamp01(state.smoothedStreamGain);
  out.birdGain = clamp01(state.smoothedBirdGain);

  const thermalPreset: ThermalPresetId =
    options?.thermalPresetOverride ??
    getSharedAudioHapticController().getThermalPresetId();

  if (
    !isMuted &&
    !isHidden &&
    effectiveMaster > 0.001 &&
    out.birdGain > 0.025 &&
    safeNowMs >= state.nextBirdChirpMs
  ) {
    state.chirpCounter += 1;
    out.birdChirpTriggered = true;
    out.birdChirpVariant = state.chirpCounter;
    out.birdChirpGain = clamp01(out.birdGain * Math.min(1, effectiveMaster * 1.85));
    const intervalMs = resolveBirdChirpIntervalMs(
      out.greenery01,
      thermalPreset,
      state.chirpCounter,
    );
    state.nextBirdChirpMs = safeNowMs + intervalMs;
  }

  state.lastStepMs = safeNowMs;
  return out;
}

// --- Shared Web Audio Continuous Ambient Graph + Deterministic Dispose ---

interface AmbientRuntimeGraph {
  ctx: AudioContext;
  masterGain: GainNode;
  ambientMasterGain: GainNode;
  waterfallRumbleFilter: BiquadFilterNode;
  waterfallRumbleGain: GainNode;
  waterfallFoamFilter: BiquadFilterNode;
  waterfallFoamGain: GainNode;
  streamFilter: BiquadFilterNode;
  streamGain: GainNode;
  birdBusGain: GainNode;
  noiseSource: AudioBufferSourceNode;
  lfoOsc: OscillatorNode | null;
  lfoGain: GainNode | null;
  allNodes: AudioNode[];
}

let ambientGraph: AmbientRuntimeGraph | null = null;
let seamlessWaterNoiseBuffer: AudioBuffer | null = null;
const activeBirdOscillators = new Set<AudioScheduledSourceNode>();

function setAudioParamSmooth(
  param: AudioParam | undefined,
  value: number,
  now: number,
  tauSec = 0.06,
): void {
  if (!param) return;
  const safeVal = clampFinite(value, 0, 18000, 0);
  try {
    if (typeof param.setTargetAtTime === 'function') {
      param.setTargetAtTime(safeVal, now, tauSec);
    } else if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(safeVal, now);
    }
  } catch {
    // Ignore transient Web Audio param errors
  }
}

function disconnectNodesSafely(nodes: readonly AudioNode[]): void {
  for (let i = 0; i < nodes.length; i += 1) {
    try {
      nodes[i].disconnect();
    } catch {
      // Ignore already disconnected nodes
    }
  }
}

function stopSourceSafely(src: AudioScheduledSourceNode | null | undefined): void {
  if (!src) return;
  try {
    src.stop();
  } catch {
    // Ignore already stopped sources
  }
}

function getOrBuildSeamlessWaterNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (seamlessWaterNoiseBuffer && seamlessWaterNoiseBuffer.sampleRate === ctx.sampleRate) {
    return seamlessWaterNoiseBuffer;
  }

  try {
    const sampleRate = clampFinite(ctx.sampleRate, 8000, 96000, 44100);
    const durationSec = 2.0;
    const length = Math.max(64, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Pink-filtered noise for natural water rush
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      data[i] = clampFinite(pink, -1, 1, 0);
    }

    // Equal-power short crossfade at loop seam so looping is completely click-free
    const fadeLen = Math.min(Math.floor(length * 0.05), 1024);
    for (let i = 0; i < fadeLen; i += 1) {
      const t = i / fadeLen;
      const head = data[i];
      const tail = data[length - fadeLen + i];
      data[i] = head * t + tail * (1 - t);
    }

    seamlessWaterNoiseBuffer = buffer;
    return buffer;
  } catch {
    return null;
  }
}

function buildAmbientGraph(ctx: AudioContext, masterGain: GainNode): AmbientRuntimeGraph | null {
  const buffer = getOrBuildSeamlessWaterNoiseBuffer(ctx);
  if (!buffer) return null;

  try {
    const now = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;

    const ambientMasterGain = ctx.createGain();
    ambientMasterGain.gain.setValueAtTime(0, now);
    ambientMasterGain.connect(masterGain);

    const waterfallRumbleFilter = ctx.createBiquadFilter();
    waterfallRumbleFilter.type = 'lowpass';
    waterfallRumbleFilter.frequency.setValueAtTime(360, now);
    waterfallRumbleFilter.Q.setValueAtTime(0.7, now);

    const waterfallRumbleGain = ctx.createGain();
    waterfallRumbleGain.gain.setValueAtTime(0, now);

    const waterfallFoamFilter = ctx.createBiquadFilter();
    waterfallFoamFilter.type = 'bandpass';
    waterfallFoamFilter.frequency.setValueAtTime(1450, now);
    waterfallFoamFilter.Q.setValueAtTime(0.85, now);

    const waterfallFoamGain = ctx.createGain();
    waterfallFoamGain.gain.setValueAtTime(0, now);

    const streamFilter = ctx.createBiquadFilter();
    streamFilter.type = 'bandpass';
    streamFilter.frequency.setValueAtTime(920, now);
    streamFilter.Q.setValueAtTime(1.15, now);

    const streamGain = ctx.createGain();
    streamGain.gain.setValueAtTime(0, now);

    const birdBusGain = ctx.createGain();
    birdBusGain.gain.setValueAtTime(1, now);
    birdBusGain.connect(ambientMasterGain);

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = buffer;
    noiseSource.loop = true;

    noiseSource.connect(waterfallRumbleFilter);
    waterfallRumbleFilter.connect(waterfallRumbleGain);
    waterfallRumbleGain.connect(ambientMasterGain);

    noiseSource.connect(waterfallFoamFilter);
    waterfallFoamFilter.connect(waterfallFoamGain);
    waterfallFoamGain.connect(ambientMasterGain);

    noiseSource.connect(streamFilter);
    streamFilter.connect(streamGain);
    streamGain.connect(ambientMasterGain);

    let lfoOsc: OscillatorNode | null = null;
    let lfoGain: GainNode | null = null;
    const allNodes: AudioNode[] = [
      noiseSource,
      waterfallRumbleFilter,
      waterfallRumbleGain,
      waterfallFoamFilter,
      waterfallFoamGain,
      streamFilter,
      streamGain,
      birdBusGain,
      ambientMasterGain,
    ];

    try {
      lfoOsc = ctx.createOscillator();
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(0.19, now);
      lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0, now);
      lfoOsc.connect(lfoGain);
      lfoGain.connect(waterfallFoamFilter.frequency);
      lfoOsc.start(now);
      allNodes.push(lfoOsc, lfoGain);
    } catch {
      lfoOsc = null;
      lfoGain = null;
    }

    noiseSource.start(now);

    return {
      ctx,
      masterGain,
      ambientMasterGain,
      waterfallRumbleFilter,
      waterfallRumbleGain,
      waterfallFoamFilter,
      waterfallFoamGain,
      streamFilter,
      streamGain,
      birdBusGain,
      noiseSource,
      lfoOsc,
      lfoGain,
      allNodes,
    };
  } catch {
    return null;
  }
}

function scheduleBirdPhraseOnGraph(
  graph: AmbientRuntimeGraph,
  phrase: BirdChirpPhraseSpec,
  birdGain: number,
): boolean {
  const ctx = graph.ctx;
  if (ctx.state === 'closed' || ctx.state === 'suspended') {
    return false;
  }
  if (activeBirdOscillators.size >= MAX_ACTIVE_BIRD_OSCILLATORS) {
    return false;
  }

  const baseNow = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
  let scheduledAny = false;

  for (let i = 0; i < phrase.notes.length; i += 1) {
    if (activeBirdOscillators.size >= MAX_ACTIVE_BIRD_OSCILLATORS) break;
    const note = phrase.notes[i];
    const startTime = Math.max(0, baseNow + note.startOffsetSec);
    const duration = clampFinite(note.durationSec, 0.03, 0.25, 0.07);
    const peakGain = clampFinite(note.gain * birdGain, MIN_EXP_GAIN, 0.35, MIN_EXP_GAIN);
    if (peakGain <= MIN_EXP_GAIN * 1.2) continue;

    try {
      const osc = ctx.createOscillator();
      osc.type = note.wave;
      osc.frequency.setValueAtTime(note.startFreqHz, startTime);
      if (typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
        osc.frequency.exponentialRampToValueAtTime(
          note.peakFreqHz,
          startTime + duration * 0.45,
        );
        osc.frequency.exponentialRampToValueAtTime(
          note.endFreqHz,
          startTime + duration,
        );
      }

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(phrase.centerFilterHz, startTime);
      filter.Q.setValueAtTime(1.2, startTime);

      const noteGain = ctx.createGain();
      noteGain.gain.setValueAtTime(MIN_EXP_GAIN, startTime);
      if (typeof noteGain.gain.linearRampToValueAtTime === 'function') {
        noteGain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.014, duration * 0.3));
      }
      if (typeof noteGain.gain.exponentialRampToValueAtTime === 'function') {
        noteGain.gain.exponentialRampToValueAtTime(MIN_EXP_GAIN, startTime + duration);
      }

      const nodes: AudioNode[] = [osc, filter, noteGain];
      osc.connect(filter);
      filter.connect(noteGain);
      noteGain.connect(graph.birdBusGain);

      activeBirdOscillators.add(osc);
      osc.onended = () => {
        activeBirdOscillators.delete(osc);
        disconnectNodesSafely(nodes);
      };

      osc.start(startTime);
      osc.stop(startTime + duration + 0.015);
      scheduledAny = true;
    } catch {
      // Ignore Web Audio scheduling error in restricted contexts
    }
  }

  return scheduledAny;
}

export function createTerraformingAmbientSyncResult(): TerraformingAmbientSyncResult {
  return {
    active: false,
    reasonCode: 'ZERO_VOLUME',
    waterfallGain: 0,
    streamGain: 0,
    birdGain: 0,
    birdChirpScheduled: false,
  };
}

function writeAmbientSyncResult(
  outResult: TerraformingAmbientSyncResult | undefined,
  active: boolean,
  reasonCode: TerraformingAmbientSyncResult['reasonCode'],
  waterfallGain: number,
  streamGain: number,
  birdGain: number,
  birdChirpScheduled: boolean,
): TerraformingAmbientSyncResult {
  if (outResult) {
    const mutable = outResult as {
      -readonly [K in keyof TerraformingAmbientSyncResult]: TerraformingAmbientSyncResult[K];
    };
    mutable.active = active;
    mutable.reasonCode = reasonCode;
    mutable.waterfallGain = waterfallGain;
    mutable.streamGain = streamGain;
    mutable.birdGain = birdGain;
    mutable.birdChirpScheduled = birdChirpScheduled;
    return outResult;
  }
  return {
    active,
    reasonCode,
    waterfallGain,
    streamGain,
    birdGain,
    birdChirpScheduled,
  };
}

/**
 * Synchronizes the continuous waterfall/stream Web Audio graph and bird phrase
 * scheduler with the pre-computed Phase 44 output, strictly reusing the shared
 * Phase 43 AudioContext & masterGain (`getTerraformingAudioBusContext()`).
 */
export function syncTerraformingAmbientAudioRuntime(
  out: TerraformingAmbientAudioOutput,
  options?: StepTerraformingAmbientOptions,
  outResult?: TerraformingAmbientSyncResult,
): TerraformingAmbientSyncResult {
  const prefs = getTerraformingAudioPreferences();
  const isMuted = options?.mutedOverride ?? prefs.muted;
  const isHidden = options?.isDocumentHidden === true;

  if (isMuted) {
    if (ambientGraph) {
      const now = Number.isFinite(ambientGraph.ctx.currentTime)
        ? ambientGraph.ctx.currentTime
        : 0;
      setAudioParamSmooth(ambientGraph.ambientMasterGain.gain, 0, now, 0.02);
      activeBirdOscillators.forEach((osc) => stopSourceSafely(osc));
      activeBirdOscillators.clear();
    }
    return writeAmbientSyncResult(outResult, false, 'MUTED', 0, 0, 0, false);
  }

  if (isHidden) {
    if (ambientGraph) {
      const now = Number.isFinite(ambientGraph.ctx.currentTime)
        ? ambientGraph.ctx.currentTime
        : 0;
      setAudioParamSmooth(ambientGraph.ambientMasterGain.gain, 0, now, 0.025);
    }
    return writeAmbientSyncResult(outResult, false, 'HIDDEN', 0, 0, 0, false);
  }

  if (!out || out.effectiveMasterAmbientGain <= 0.001) {
    if (ambientGraph) {
      const now = Number.isFinite(ambientGraph.ctx.currentTime)
        ? ambientGraph.ctx.currentTime
        : 0;
      setAudioParamSmooth(ambientGraph.ambientMasterGain.gain, 0, now, 0.03);
    }
    return writeAmbientSyncResult(outResult, false, 'ZERO_VOLUME', 0, 0, 0, false);
  }

  const bus = getTerraformingAudioBusContext();
  if (!bus.ctx || !bus.masterGain || bus.ctx.state === 'closed') {
    if (ambientGraph) {
      disposeTerraformingAmbientAudio();
    }
    return writeAmbientSyncResult(
      outResult,
      false,
      'NO_AUDIO_BUS',
      out.waterfallGain,
      out.streamGain,
      out.birdGain,
      false,
    );
  }

  if (
    ambientGraph &&
    (ambientGraph.ctx !== bus.ctx || ambientGraph.masterGain !== bus.masterGain)
  ) {
    disposeTerraformingAmbientAudio();
  }

  if (!ambientGraph) {
    ambientGraph = buildAmbientGraph(bus.ctx, bus.masterGain);
    if (!ambientGraph) {
      return writeAmbientSyncResult(
        outResult,
        false,
        'WEB_AUDIO_ERROR',
        out.waterfallGain,
        out.streamGain,
        out.birdGain,
        false,
      );
    }
  }

  const graph = ambientGraph;
  const now = Number.isFinite(graph.ctx.currentTime) ? graph.ctx.currentTime : 0;
  const masterLevel = clampFinite(out.effectiveMasterAmbientGain, 0, 1.5, 0.25);

  // Master ambient bus gain (kept gentle so tactile SFX stay crisp above it)
  setAudioParamSmooth(graph.ambientMasterGain.gain, masterLevel * 1.15, now, 0.06);

  // Waterfall rumble & frothy spray filter shaping based on camera proximity
  const wfGain = clamp01(out.waterfallGain);
  setAudioParamSmooth(graph.waterfallRumbleGain.gain, wfGain * 0.42, now, 0.07);
  setAudioParamSmooth(
    graph.waterfallRumbleFilter.frequency,
    240 + out.waterfallProximity01 * 260,
    now,
    0.08,
  );

  setAudioParamSmooth(graph.waterfallFoamGain.gain, wfGain * 0.28, now, 0.07);
  setAudioParamSmooth(
    graph.waterfallFoamFilter.frequency,
    1050 + out.waterfallProximity01 * 950,
    now,
    0.08,
  );

  if (graph.lfoGain) {
    const lfoDepth = options?.prefersReducedMotion === true ? 0 : wfGain * 140;
    setAudioParamSmooth(graph.lfoGain.gain, lfoDepth, now, 0.08);
  }

  // Gentle river/shoreline stream bed
  const sGain = clamp01(out.streamGain);
  setAudioParamSmooth(graph.streamGain.gain, sGain * 0.22, now, 0.08);
  setAudioParamSmooth(
    graph.streamFilter.frequency,
    720 + out.waterProximity01 * 480,
    now,
    0.08,
  );

  let birdChirpScheduled = false;
  if (out.birdChirpTriggered && out.birdGain > 0.025) {
    const thermalPreset: ThermalPresetId =
      options?.thermalPresetOverride ??
      getSharedAudioHapticController().getThermalPresetId();
    const phrase = resolveBirdChirpPhraseSpec(
      out.birdChirpVariant,
      out.greenery01,
      out.diurnalBirdFactor01,
      thermalPreset,
    );
    birdChirpScheduled = scheduleBirdPhraseOnGraph(graph, phrase, out.birdGain);
  }

  return writeAmbientSyncResult(
    outResult,
    true,
    'OK',
    wfGain,
    sGain,
    out.birdGain,
    birdChirpScheduled,
  );
}

/**
 * Deterministically stops and disconnects all Phase 44 Web Audio ambient nodes,
 * looping buffers, LFOs, and active songbird oscillators. Safe to call multiple times.
 */
export function disposeTerraformingAmbientAudio(): void {
  activeBirdOscillators.forEach((osc) => stopSourceSafely(osc));
  activeBirdOscillators.clear();

  if (ambientGraph) {
    stopSourceSafely(ambientGraph.noiseSource);
    stopSourceSafely(ambientGraph.lfoOsc);
    disconnectNodesSafely(ambientGraph.allNodes);
    ambientGraph = null;
  }

  seamlessWaterNoiseBuffer = null;
}

export function getTerraformingAmbientAudioRuntimeSnapshot(): TerraformingAmbientRuntimeSnapshot {
  return {
    active: ambientGraph !== null,
    hasNoiseSource: Boolean(ambientGraph?.noiseSource),
    hasLfo: Boolean(ambientGraph?.lfoOsc),
    activeBirdOscillatorCount: activeBirdOscillators.size,
    hasBuffer: seamlessWaterNoiseBuffer !== null,
    boundContextAlive: Boolean(ambientGraph && ambientGraph.ctx.state !== 'closed'),
  };
}
