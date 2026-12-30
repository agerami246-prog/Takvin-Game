import {
  getSharedAudioHapticController,
  type AudioChannelKind,
} from './audioHapticConcurrencyEngine';
import {
  getAudioFeelSettings,
  setAudioFeelSettings,
} from './gameAudioAndFeelEngine';
import type { HapticPatternId } from './mobileFeedbackTooltipEngine';

export const TERRAFORMING_TACTILE_AUDIO_SCHEMA_VERSION = 2 as const;

export type TerraformingTactileCueKind =
  | 'soil_rustle'
  | 'soil_raise'
  | 'soil_dig'
  | 'soil_flatten'
  | 'wood_pop_in'
  | 'house_pop_in'
  | 'tree_pop_in'
  | 'water_spring'
  | 'water_splash'
  | 'water_trickle';

export type SoilBrushModeId = 'raise' | 'dig' | 'flatten';

export interface TerraformingTactileAudioPreferences {
  readonly schemaVersion: 2;
  readonly muted: boolean;
  readonly sfxVolume: number;
  readonly hapticsEnabled: boolean;
}

export interface TerraformingSfxParams {
  /** Normalized intensity in [0.1, 1.5], e.g. brush force or flow surge. */
  readonly intensity?: number;
  /** Normalized terrain elevation in [0, 1] for subtle pitch & filter shaping. */
  readonly height01?: number;
  /** Deterministic index (e.g. tree slot or house index) for musical pitch variety. */
  readonly variantIndex?: number;
  /** Current monotonic timestamp in milliseconds for cooldown throttling. */
  readonly nowMs?: number;
  /** Disables mobile vibration feedback when true. */
  readonly prefersReducedMotion?: boolean;
  /** Optional explicit override for mute state (mostly for pure testing). */
  readonly mutedOverride?: boolean;
  /** Optional explicit override for gain scale in [0, 1.5]. */
  readonly volumeOverride?: number;
}

export interface TerraformingNoiseSpec {
  readonly enabled: boolean;
  readonly bufferKind: 'pink' | 'white';
  readonly filterType: BiquadFilterType;
  readonly startFreqHz: number;
  readonly endFreqHz: number;
  readonly filterQ: number;
  readonly attackSec: number;
  readonly durationSec: number;
  readonly gain: number;
}

export interface TerraformingToneSpec {
  readonly wave: OscillatorType;
  readonly startFreqHz: number;
  readonly endFreqHz: number;
  readonly startOffsetSec: number;
  readonly attackSec: number;
  readonly durationSec: number;
  readonly gain: number;
  readonly filterType?: BiquadFilterType;
  readonly filterFreqHz?: number;
  readonly filterEndFreqHz?: number;
  readonly filterQ?: number;
}

export interface TerraformingTactileSynthSpec {
  readonly kind: TerraformingTactileCueKind;
  readonly channel: AudioChannelKind;
  readonly priority: number;
  readonly totalDurationMs: number;
  readonly hapticPattern?: HapticPatternId;
  readonly noise: TerraformingNoiseSpec;
  readonly tones: readonly TerraformingToneSpec[];
}

export interface TerraformingAudioObserverState {
  initialized: boolean;
  warmupFramesRemaining: number;
  prevTreeCount: number;
  prevSaplingCount: number;
  prevBuildingCount: number;
  prevLitWindowCount: number;
  prevWateredCellCount: number;
  prevWaterfallSpoutCount: number;
  lastTreePopMs: number;
  lastHousePopMs: number;
  lastWaterTrickleMs: number;
  emittedTreePopCount: number;
  emittedHousePopCount: number;
  emittedWaterTrickleCount: number;
}

export interface TerraformingAudioObserverSample {
  readonly treeCount: number;
  readonly saplingCount: number;
  readonly buildingCount: number;
  readonly litWindowCount: number;
  readonly wateredCellCount: number;
  readonly waterfallSpoutCount: number;
  readonly nowMs: number;
  readonly prefersReducedMotion?: boolean;
}

export interface TerraformingAudioObserverOutput {
  emittedCueCount: number;
  cueKind0: TerraformingTactileCueKind | null;
  cueKind1: TerraformingTactileCueKind | null;
  cueVariant0: number;
  cueVariant1: number;
}

export interface TerraformingAudioPlaybackResult {
  readonly played: boolean;
  readonly reasonCode: string;
  readonly effectiveGain: number;
  readonly cueKind: TerraformingTactileCueKind;
}

const MIN_EXP_GAIN = 0.0001;
const DEFAULT_WARMUP_FRAMES = 6;
const TREE_POP_OBSERVER_GAP_MS = 170;
const HOUSE_POP_OBSERVER_GAP_MS = 220;
const WATER_TRICKLE_OBSERVER_GAP_MS = 480;

// Warm natural pentatonic scale multipliers (C, D, E, G, A) so rapid grove pop-ins sound musical
const WOODY_PENTATONIC_RATIOS: readonly number[] = Object.freeze([
  1.0,
  1.12246,
  1.25992,
  1.49831,
  1.68179,
  2.0,
]);

// Crystalline water droplet ratios (fourth / fifth / octave intervals)
const WATER_DROPLET_RATIOS: readonly number[] = Object.freeze([
  1.0,
  1.18921,
  1.33484,
  1.49831,
  1.7818,
]);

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

function sanitizeFreqHz(hz: number, fallback = 440): number {
  return clampFinite(hz, 20, 18000, fallback);
}

function sanitizeGain(gain: number, fallback = MIN_EXP_GAIN): number {
  return clampFinite(gain, MIN_EXP_GAIN, 1, fallback);
}

function sanitizeDurationSec(sec: number, fallback = 0.08): number {
  return clampFinite(sec, 0.01, 4.0, fallback);
}

function sanitizeCueKind(kind: unknown): TerraformingTactileCueKind {
  switch (kind) {
    case 'soil_rustle':
    case 'soil_raise':
    case 'soil_dig':
    case 'soil_flatten':
    case 'wood_pop_in':
    case 'house_pop_in':
    case 'tree_pop_in':
    case 'water_spring':
    case 'water_splash':
    case 'water_trickle':
      return kind;
    default:
      return 'soil_rustle';
  }
}

export function normalizeTerraformingAudioPreferences(
  input?: Partial<TerraformingTactileAudioPreferences> | null,
): TerraformingTactileAudioPreferences {
  const source = input ?? {};
  return {
    schemaVersion: TERRAFORMING_TACTILE_AUDIO_SCHEMA_VERSION,
    muted: typeof source.muted === 'boolean' ? source.muted : false,
    sfxVolume: clampFinite(source.sfxVolume, 0, 1, 0.65),
    hapticsEnabled: typeof source.hapticsEnabled === 'boolean' ? source.hapticsEnabled : true,
  };
}

/**
 * Reads audio mute & volume preferences cleanly without throwing in SSR or
 * storage-restricted browsers, reusing `takvin_audio_feel_v1` for consistent UX.
 */
export function getTerraformingAudioPreferences(): TerraformingTactileAudioPreferences {
  const settings = getAudioFeelSettings();
  return normalizeTerraformingAudioPreferences({
    schemaVersion: TERRAFORMING_TACTILE_AUDIO_SCHEMA_VERSION,
    muted: settings.muted,
    sfxVolume: settings.sfxVolume,
    hapticsEnabled: settings.hapticsEnabled,
  });
}

/**
 * Updates shared mute / volume preferences non-destructively and stops/ducks
 * active terraforming synthesis immediately when muted.
 */
export function setTerraformingAudioPreferences(
  patch?: Partial<Omit<TerraformingTactileAudioPreferences, 'schemaVersion'>> | null,
): TerraformingTactileAudioPreferences {
  const safePatch = patch ?? {};
  const next = setAudioFeelSettings({
    ...(typeof safePatch.muted === 'boolean' ? { muted: safePatch.muted } : {}),
    ...(typeof safePatch.sfxVolume === 'number' && Number.isFinite(safePatch.sfxVolume)
      ? { sfxVolume: clampFinite(safePatch.sfxVolume, 0, 1, 0.65) }
      : {}),
    ...(typeof safePatch.hapticsEnabled === 'boolean'
      ? { hapticsEnabled: safePatch.hapticsEnabled }
      : {}),
  });

  if (next.muted) {
    muteActiveTerraformingVoicesNow();
  } else {
    unmuteTerraformingMasterBus(1);
  }

  return normalizeTerraformingAudioPreferences({
    schemaVersion: TERRAFORMING_TACTILE_AUDIO_SCHEMA_VERSION,
    muted: next.muted,
    sfxVolume: next.sfxVolume,
    hapticsEnabled: next.hapticsEnabled,
  });
}

export function toggleTerraformingAudioMute(): TerraformingTactileAudioPreferences {
  const current = getTerraformingAudioPreferences();
  return setTerraformingAudioPreferences({ muted: !current.muted });
}

/**
 * Maps a terraforming sculpt tool mode (`raise`, `dig`, `flatten`) and stroke
 * delta into a deterministic tactile cue & intensity parameter.
 */
export function resolveSoilBrushAudioSpec(
  brushMode: SoilBrushModeId,
  affectedCellCount: number,
  peakDeltaHeight: number,
  height01 = 0.5,
): { cueKind: TerraformingTactileCueKind; intensity: number; height01: number } | null {
  const safeCells = sanitizeNonNegInt(affectedCellCount, 0);
  const safeDelta = clampFinite(peakDeltaHeight, 0, 12, 0);
  if (safeCells <= 0 || safeDelta <= 0.001) {
    return null;
  }

  const cueKind: TerraformingTactileCueKind =
    brushMode === 'raise'
      ? 'soil_raise'
      : brushMode === 'dig'
        ? 'soil_dig'
        : 'soil_flatten';

  const cellContribution = Math.min(1, safeCells / 24);
  const deltaContribution = Math.min(1, safeDelta / 0.45);
  const intensity = clampFinite(
    0.35 + cellContribution * 0.4 + deltaContribution * 0.5,
    0.25,
    1.35,
    0.75,
  );

  return {
    cueKind,
    intensity: Number(intensity.toFixed(3)),
    height01: clampFinite(height01, 0, 1, 0.5),
  };
}

/**
 * Pure, deterministic Web Audio synthesizer specification resolver for all
 * Phase 43 tactile terrain cues:
 * - Soil rustle/raise/dig/flatten (خش‌خش خاک)
 * - Woody pop-in for cottages/halls/trees (صدای چوبی رویش خانه و درخت)
 * - Water splash/spring/trickle (شرشر آب و چشمه)
 */
export function resolveTerraformingSfxSpec(
  kind: TerraformingTactileCueKind,
  params?: TerraformingSfxParams,
): TerraformingTactileSynthSpec {
  const safeKind = sanitizeCueKind(kind);
  const intensity = clampFinite(params?.intensity, 0.2, 1.5, 1.0);
  const height01 = clampFinite(params?.height01, 0, 1, 0.45);
  const variantIndex = sanitizeNonNegInt(params?.variantIndex, 0);

  const woodyRatio = WOODY_PENTATONIC_RATIOS[variantIndex % WOODY_PENTATONIC_RATIOS.length];
  const waterRatio = WATER_DROPLET_RATIOS[variantIndex % WATER_DROPLET_RATIOS.length];
  const heightPitch = 0.9 + height01 * 0.22;

  switch (safeKind) {
    case 'soil_rustle':
    case 'soil_raise':
    case 'soil_dig':
    case 'soil_flatten': {
      const isRaise = safeKind === 'soil_raise';
      const isDig = safeKind === 'soil_dig';
      const isFlatten = safeKind === 'soil_flatten';

      const startCutoff = isDig
        ? 440 * heightPitch
        : isRaise
          ? 520 * heightPitch
          : isFlatten
            ? 640 * heightPitch
            : 580 * heightPitch;
      const endCutoff = isDig
        ? 230 * heightPitch
        : isRaise
          ? 940 * heightPitch
          : isFlatten
            ? 480 * heightPitch
            : 760 * heightPitch;

      const bodyStartHz = isDig ? 132 : isRaise ? 96 : isFlatten ? 118 : 110;
      const bodyEndHz = isDig ? 62 : isRaise ? 148 : isFlatten ? 102 : 84;

      const durationSec = sanitizeDurationSec(0.085 + intensity * 0.04, 0.11);
      const noiseGain = sanitizeGain(0.14 * intensity, 0.12);
      const thumpGain = sanitizeGain(0.11 * intensity, 0.1);

      return {
        kind: safeKind,
        channel: 'sfx',
        priority: 4,
        totalDurationMs: Math.round((durationSec + 0.02) * 1000),
        hapticPattern: 'tap',
        noise: {
          enabled: true,
          bufferKind: 'pink',
          filterType: 'bandpass',
          startFreqHz: sanitizeFreqHz(startCutoff),
          endFreqHz: sanitizeFreqHz(endCutoff),
          filterQ: isFlatten ? 0.95 : 1.35,
          attackSec: 0.008,
          durationSec,
          gain: noiseGain,
        },
        tones: [
          {
            wave: 'triangle',
            startFreqHz: sanitizeFreqHz(bodyStartHz * heightPitch),
            endFreqHz: sanitizeFreqHz(bodyEndHz * heightPitch),
            startOffsetSec: 0,
            attackSec: 0.005,
            durationSec: sanitizeDurationSec(durationSec * 0.8, 0.08),
            gain: thumpGain,
            filterType: 'lowpass',
            filterFreqHz: 320,
            filterEndFreqHz: 180,
            filterQ: 0.9,
          },
          {
            // Fine sandy grain transient
            wave: 'sine',
            startFreqHz: sanitizeFreqHz(1180 * heightPitch),
            endFreqHz: sanitizeFreqHz((isRaise ? 1420 : 880) * heightPitch),
            startOffsetSec: 0.006,
            attackSec: 0.004,
            durationSec: 0.038,
            gain: sanitizeGain(0.028 * intensity, 0.025),
          },
        ],
      };
    }

    case 'house_pop_in':
    case 'wood_pop_in':
    case 'tree_pop_in': {
      const isTree = safeKind === 'tree_pop_in';
      const isHouse = safeKind === 'house_pop_in';

      // Rich hollow timber fundamentals (lower & warmer for cottages/halls, crisp & sprightly for trees)
      const baseHz = (isTree ? 310 : isHouse ? 196 : 240) * woodyRatio;
      const harmonicHz = baseHz * (isTree ? 2.15 : 2.38);
      const popAttackEndHz = baseHz * 1.46;

      return {
        kind: safeKind,
        channel: 'sfx',
        priority: isHouse ? 6 : 5,
        totalDurationMs: isHouse ? 185 : 145,
        hapticPattern: isHouse ? 'confirm' : 'tap',
        noise: {
          enabled: true,
          bufferKind: 'pink',
          filterType: 'bandpass',
          startFreqHz: isTree ? 1350 : 780,
          endFreqHz: isTree ? 820 : 420,
          filterQ: 2.1,
          attackSec: 0.002,
          durationSec: isTree ? 0.036 : 0.044,
          gain: sanitizeGain((isTree ? 0.065 : 0.095) * intensity, 0.07),
        },
        tones: [
          {
            // Resonant woody body pop-in upward pitch snap
            wave: 'triangle',
            startFreqHz: sanitizeFreqHz(baseHz * 0.72),
            endFreqHz: sanitizeFreqHz(popAttackEndHz),
            startOffsetSec: 0,
            attackSec: 0.003,
            durationSec: isHouse ? 0.13 : 0.095,
            gain: sanitizeGain((isHouse ? 0.24 : 0.17) * intensity, 0.18),
            filterType: 'lowpass',
            filterFreqHz: sanitizeFreqHz(baseHz * 4.5),
            filterEndFreqHz: sanitizeFreqHz(baseHz * 2.1),
            filterQ: 1.4,
          },
          {
            // Warm marimba-like wooden partial
            wave: 'sine',
            startFreqHz: sanitizeFreqHz(harmonicHz),
            endFreqHz: sanitizeFreqHz(harmonicHz * 0.94),
            startOffsetSec: 0.004,
            attackSec: 0.003,
            durationSec: isHouse ? 0.115 : 0.078,
            gain: sanitizeGain((isHouse ? 0.11 : 0.085) * intensity, 0.08),
          },
          ...(isHouse
            ? ([
                {
                  // Subtle celebratory roof-beam octave chime for settled house
                  wave: 'sine',
                  startFreqHz: sanitizeFreqHz(baseHz * 2.0),
                  endFreqHz: sanitizeFreqHz(baseHz * 2.02),
                  startOffsetSec: 0.042,
                  attackSec: 0.004,
                  durationSec: 0.125,
                  gain: sanitizeGain(0.08 * intensity, 0.07),
                },
              ] as const)
            : ([] as const)),
        ],
      };
    }

    case 'water_spring':
    case 'water_splash':
    case 'water_trickle': {
      const isSpring = safeKind === 'water_spring';
      const isTrickle = safeKind === 'water_trickle';

      const drop1Start = (isTrickle ? 620 : isSpring ? 480 : 390) * waterRatio;
      const drop1End = drop1Start * (isSpring ? 2.18 : 1.78);
      const drop2Start = drop1Start * 1.38;
      const drop2End = drop2Start * 1.92;

      return {
        kind: safeKind,
        channel: 'sfx',
        priority: isSpring ? 7 : isTrickle ? 3 : 5,
        totalDurationMs: isSpring ? 275 : isTrickle ? 175 : 230,
        hapticPattern: isSpring ? 'confirm' : 'tap',
        noise: {
          enabled: true,
          bufferKind: 'pink',
          filterType: 'bandpass',
          startFreqHz: isTrickle ? 920 : 620,
          endFreqHz: isSpring ? 2250 : 1650,
          filterQ: isTrickle ? 2.2 : 1.5,
          attackSec: 0.012,
          durationSec: isSpring ? 0.22 : isTrickle ? 0.13 : 0.18,
          gain: sanitizeGain((isTrickle ? 0.075 : 0.135) * intensity, 0.1),
        },
        tones: [
          {
            // First turquoise bubble droplet chirp
            wave: 'sine',
            startFreqHz: sanitizeFreqHz(drop1Start),
            endFreqHz: sanitizeFreqHz(drop1End),
            startOffsetSec: 0.008,
            attackSec: 0.004,
            durationSec: isTrickle ? 0.068 : 0.095,
            gain: sanitizeGain((isTrickle ? 0.085 : 0.14) * intensity, 0.1),
          },
          {
            // Second cascading droplet harmonic
            wave: 'sine',
            startFreqHz: sanitizeFreqHz(drop2Start),
            endFreqHz: sanitizeFreqHz(drop2End),
            startOffsetSec: isSpring ? 0.068 : 0.048,
            attackSec: 0.004,
            durationSec: isSpring ? 0.115 : 0.078,
            gain: sanitizeGain((isSpring ? 0.12 : 0.07) * intensity, 0.08),
          },
          ...(isSpring
            ? ([
                {
                  // Luminous spring awakening shimmer
                  wave: 'triangle',
                  startFreqHz: sanitizeFreqHz(drop1Start * 2.0),
                  endFreqHz: sanitizeFreqHz(drop1Start * 2.5),
                  startOffsetSec: 0.125,
                  attackSec: 0.008,
                  durationSec: 0.13,
                  gain: sanitizeGain(0.075 * intensity, 0.06),
                  filterType: 'lowpass',
                  filterFreqHz: 2600,
                },
              ] as const)
            : ([] as const)),
        ],
      };
    }
  }
}

export function createTerraformingAudioObserverState(
  warmupFrames = DEFAULT_WARMUP_FRAMES,
): TerraformingAudioObserverState {
  const safeWarmup = sanitizeNonNegInt(warmupFrames, DEFAULT_WARMUP_FRAMES);
  return {
    initialized: false,
    warmupFramesRemaining: safeWarmup,
    prevTreeCount: 0,
    prevSaplingCount: 0,
    prevBuildingCount: 0,
    prevLitWindowCount: 0,
    prevWateredCellCount: 0,
    prevWaterfallSpoutCount: 0,
    lastTreePopMs: -10000,
    lastHousePopMs: -10000,
    lastWaterTrickleMs: -10000,
    emittedTreePopCount: 0,
    emittedHousePopCount: 0,
    emittedWaterTrickleCount: 0,
  };
}

export function createTerraformingAudioObserverOutput(): TerraformingAudioObserverOutput {
  return {
    emittedCueCount: 0,
    cueKind0: null,
    cueKind1: null,
    cueVariant0: 0,
    cueVariant1: 0,
  };
}

/**
 * Zero-allocation state delta detector meant to run inside `useFrame` (or a
 * deterministic simulation test loop). Mutates `state` and `out` in-place
 * without creating arrays, objects, or calling React `setState`.
 */
export function stepTerraformingAudioObserverInPlace(
  state: TerraformingAudioObserverState,
  sample: TerraformingAudioObserverSample,
  out: TerraformingAudioObserverOutput,
): TerraformingAudioObserverOutput {
  out.emittedCueCount = 0;
  out.cueKind0 = null;
  out.cueKind1 = null;
  out.cueVariant0 = 0;
  out.cueVariant1 = 0;

  if (!state || !sample) {
    return out;
  }

  const treeCount = sanitizeNonNegInt(sample.treeCount, 0);
  const saplingCount = sanitizeNonNegInt(sample.saplingCount, 0);
  const buildingCount = sanitizeNonNegInt(sample.buildingCount, 0);
  const litWindowCount = sanitizeNonNegInt(sample.litWindowCount, 0);
  const wateredCellCount = sanitizeNonNegInt(sample.wateredCellCount, 0);
  const waterfallSpoutCount = sanitizeNonNegInt(sample.waterfallSpoutCount, 0);
  const nowMs = clampFinite(sample.nowMs, 0, Number.MAX_SAFE_INTEGER, 0);

  if (!state.initialized) {
    state.initialized = true;
    state.prevTreeCount = treeCount;
    state.prevSaplingCount = saplingCount;
    state.prevBuildingCount = buildingCount;
    state.prevLitWindowCount = litWindowCount;
    state.prevWateredCellCount = wateredCellCount;
    state.prevWaterfallSpoutCount = waterfallSpoutCount;
    return out;
  }

  if (state.warmupFramesRemaining > 0) {
    state.warmupFramesRemaining -= 1;
    state.prevTreeCount = treeCount;
    state.prevSaplingCount = saplingCount;
    state.prevBuildingCount = buildingCount;
    state.prevLitWindowCount = litWindowCount;
    state.prevWateredCellCount = wateredCellCount;
    state.prevWaterfallSpoutCount = waterfallSpoutCount;
    return out;
  }

  const houseGrew =
    buildingCount > state.prevBuildingCount ||
    (state.prevLitWindowCount === 0 && litWindowCount > 0);
  if (houseGrew && nowMs - state.lastHousePopMs >= HOUSE_POP_OBSERVER_GAP_MS) {
    state.lastHousePopMs = nowMs;
    state.emittedHousePopCount += 1;
    out.cueKind0 = 'house_pop_in';
    out.cueVariant0 = buildingCount + state.emittedHousePopCount;
    out.emittedCueCount = 1;
  }

  const forestSprouted = treeCount > state.prevTreeCount || saplingCount > state.prevSaplingCount;
  if (forestSprouted && nowMs - state.lastTreePopMs >= TREE_POP_OBSERVER_GAP_MS) {
    state.lastTreePopMs = nowMs;
    state.emittedTreePopCount += 1;
    if (out.emittedCueCount === 0) {
      out.cueKind0 = 'tree_pop_in';
      out.cueVariant0 = treeCount + state.emittedTreePopCount;
      out.emittedCueCount = 1;
    } else {
      out.cueKind1 = 'tree_pop_in';
      out.cueVariant1 = treeCount + state.emittedTreePopCount;
      out.emittedCueCount = 2;
    }
  }

  const waterSurged =
    waterfallSpoutCount > state.prevWaterfallSpoutCount ||
    wateredCellCount - state.prevWateredCellCount >= 4;
  if (
    waterSurged &&
    out.emittedCueCount < 2 &&
    nowMs - state.lastWaterTrickleMs >= WATER_TRICKLE_OBSERVER_GAP_MS
  ) {
    state.lastWaterTrickleMs = nowMs;
    state.emittedWaterTrickleCount += 1;
    const waterCue: TerraformingTactileCueKind =
      waterfallSpoutCount > state.prevWaterfallSpoutCount ? 'water_splash' : 'water_trickle';
    if (out.emittedCueCount === 0) {
      out.cueKind0 = waterCue;
      out.cueVariant0 = wateredCellCount + state.emittedWaterTrickleCount;
      out.emittedCueCount = 1;
    } else {
      out.cueKind1 = waterCue;
      out.cueVariant1 = wateredCellCount + state.emittedWaterTrickleCount;
      out.emittedCueCount = 2;
    }
  }

  state.prevTreeCount = treeCount;
  state.prevSaplingCount = saplingCount;
  state.prevBuildingCount = buildingCount;
  state.prevLitWindowCount = litWindowCount;
  state.prevWateredCellCount = wateredCellCount;
  state.prevWaterfallSpoutCount = waterfallSpoutCount;
  return out;
}

// --- Lazy Shared Web Audio Runtime Graph (Reusable Context + Pink/White Buffers + Dispose) ---

let sharedTerraformingCtx: AudioContext | null = null;
let sharedTerraformingMasterGain: GainNode | null = null;
let sharedPinkNoiseBuffer: AudioBuffer | null = null;
let sharedWhiteNoiseBuffer: AudioBuffer | null = null;
const activeScheduledSources = new Set<AudioScheduledSourceNode>();

function nowMonotonicMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function getAudioContextConstructor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window &
    typeof globalThis & { webkitAudioContext?: new () => AudioContext };
  const ctor = win.AudioContext ?? win.webkitAudioContext;
  return typeof ctor === 'function' ? ctor : null;
}

function disconnectSafely(nodes: readonly AudioNode[]): void {
  for (let i = 0; i < nodes.length; i += 1) {
    try {
      nodes[i].disconnect();
    } catch {
      // Ignore already disconnected nodes
    }
  }
}

function getOrCreateSharedTerraformingBus(volumeScale = 1): {
  ctx: AudioContext;
  masterGain: GainNode;
} | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return null;

  if (!sharedTerraformingCtx || sharedTerraformingCtx.state === 'closed') {
    try {
      sharedTerraformingCtx = new Ctor();
      sharedTerraformingMasterGain = null;
      sharedPinkNoiseBuffer = null;
      sharedWhiteNoiseBuffer = null;
    } catch {
      return null;
    }
  }

  const ctx = sharedTerraformingCtx;
  if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
    try {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch {
      // Ignore autoplay resume errors until user gesture
    }
  }

  if (!sharedTerraformingMasterGain) {
    try {
      const master = ctx.createGain();
      const safeVol = clampFinite(volumeScale, 0, 1, 1);
      master.gain.setValueAtTime(safeVol, Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0);
      master.connect(ctx.destination);
      sharedTerraformingMasterGain = master;
    } catch {
      return null;
    }
  }

  return {
    ctx,
    masterGain: sharedTerraformingMasterGain,
  };
}

/**
 * Exposes the shared Terraforming AudioContext & master SFX destination readiness
 * cleanly for Phase 44's dynamic waterfall & birdsong ambient audio engine.
 */
export function getTerraformingAudioBusContext(): {
  ctx: AudioContext | null;
  masterGain: GainNode | null;
} {
  return {
    ctx: sharedTerraformingCtx,
    masterGain: sharedTerraformingMasterGain,
  };
}

/**
 * Lazily initializes or resumes the shared Terraforming AudioContext & master
 * bus on user gesture (without forcing playback), returning the live bus.
 */
export function ensureTerraformingAudioBusContext(): {
  ctx: AudioContext | null;
  masterGain: GainNode | null;
} {
  const prefs = getTerraformingAudioPreferences();
  const bus = getOrCreateSharedTerraformingBus(prefs.muted ? 0 : 1);
  if (!bus) {
    return { ctx: null, masterGain: null };
  }
  const now = Number.isFinite(bus.ctx.currentTime) ? bus.ctx.currentTime : 0;
  try {
    bus.masterGain.gain.setValueAtTime(prefs.muted ? 0 : 1, now);
  } catch {
    // Ignore Web Audio param race
  }
  return bus;
}

export function muteActiveTerraformingVoicesNow(): void {
  const ctx = sharedTerraformingCtx;
  const master = sharedTerraformingMasterGain;
  if (ctx && master && ctx.state !== 'closed') {
    const now = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(0, now);
    } catch {
      // Ignore Web Audio scheduling race
    }
  }
  activeScheduledSources.forEach((src) => {
    try {
      src.stop();
    } catch {
      // Ignore already stopped sources
    }
  });
  activeScheduledSources.clear();
}

function unmuteTerraformingMasterBus(volume = 1): void {
  const ctx = sharedTerraformingCtx;
  const master = sharedTerraformingMasterGain;
  if (!ctx || !master || ctx.state === 'closed') return;
  const now = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
  try {
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(clampFinite(volume, 0, 1, 0.8), now);
  } catch {
    // Ignore Web Audio param error
  }
}

function getOrBuildNoiseBuffer(ctx: AudioContext, kind: 'pink' | 'white'): AudioBuffer | null {
  if (kind === 'pink' && sharedPinkNoiseBuffer && sharedPinkNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedPinkNoiseBuffer;
  }
  if (kind === 'white' && sharedWhiteNoiseBuffer && sharedWhiteNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedWhiteNoiseBuffer;
  }

  try {
    const sampleRate = clampFinite(ctx.sampleRate, 8000, 96000, 44100);
    const length = Math.max(1, Math.floor(sampleRate * 0.5));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (kind === 'pink') {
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
      sharedPinkNoiseBuffer = buffer;
    } else {
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      sharedWhiteNoiseBuffer = buffer;
    }
    return buffer;
  } catch {
    return null;
  }
}

function scheduleTerraformingNoise(
  ctx: AudioContext,
  destination: AudioNode,
  spec: TerraformingNoiseSpec,
  effectiveGain: number,
): void {
  if (!spec.enabled) return;
  const peak = sanitizeGain(spec.gain * effectiveGain, MIN_EXP_GAIN);
  if (peak <= MIN_EXP_GAIN * 1.1) return;

  const buffer = getOrBuildNoiseBuffer(ctx, spec.bufferKind);
  if (!buffer) return;

  const now = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
  const duration = sanitizeDurationSec(spec.durationSec, 0.1);
  const attack = Math.min(sanitizeDurationSec(spec.attackSec, 0.008), duration * 0.45);
  const stopTime = now + duration + 0.02;

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = spec.filterType;
  const startFreq = sanitizeFreqHz(spec.startFreqHz, 650);
  const endFreq = sanitizeFreqHz(spec.endFreqHz, startFreq);
  filter.frequency.setValueAtTime(startFreq, now);
  if (Math.abs(endFreq - startFreq) > 0.5) {
    filter.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  }
  filter.Q.setValueAtTime(clampFinite(spec.filterQ, 0.1, 20, 1.2), now);

  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(MIN_EXP_GAIN, now);
  gainNode.gain.linearRampToValueAtTime(peak, now + attack);
  gainNode.gain.exponentialRampToValueAtTime(MIN_EXP_GAIN, now + duration);

  const nodes: AudioNode[] = [src, filter, gainNode];
  src.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(destination);

  activeScheduledSources.add(src);
  src.onended = () => {
    activeScheduledSources.delete(src);
    disconnectSafely(nodes);
  };

  src.start(now);
  src.stop(stopTime);
}

function scheduleTerraformingTone(
  ctx: AudioContext,
  destination: AudioNode,
  tone: TerraformingToneSpec,
  effectiveGain: number,
): void {
  const peak = sanitizeGain(tone.gain * effectiveGain, MIN_EXP_GAIN);
  if (peak <= MIN_EXP_GAIN * 1.1) return;

  const baseNow = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
  const offset = clampFinite(tone.startOffsetSec, 0, 2, 0);
  const startTime = Math.max(0, baseNow + offset);
  const duration = sanitizeDurationSec(tone.durationSec, 0.09);
  const attack = Math.min(sanitizeDurationSec(tone.attackSec, 0.004), duration * 0.45);
  const stopTime = startTime + duration + 0.02;

  const startFreq = sanitizeFreqHz(tone.startFreqHz, 280);
  const endFreq = sanitizeFreqHz(tone.endFreqHz, startFreq);

  const osc = ctx.createOscillator();
  osc.type = tone.wave;
  osc.frequency.setValueAtTime(startFreq, startTime);
  if (Math.abs(endFreq - startFreq) > 0.05) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
  }

  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(MIN_EXP_GAIN, startTime);
  gainNode.gain.linearRampToValueAtTime(peak, startTime + attack);
  gainNode.gain.exponentialRampToValueAtTime(MIN_EXP_GAIN, startTime + duration);

  const nodes: AudioNode[] = [osc, gainNode];
  if (tone.filterType && tone.filterFreqHz !== undefined) {
    const filter = ctx.createBiquadFilter();
    filter.type = tone.filterType;
    const fStart = sanitizeFreqHz(tone.filterFreqHz, 900);
    filter.frequency.setValueAtTime(fStart, startTime);
    if (tone.filterEndFreqHz !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        sanitizeFreqHz(tone.filterEndFreqHz, fStart),
        startTime + duration,
      );
    }
    filter.Q.setValueAtTime(clampFinite(tone.filterQ ?? 1, 0.1, 20, 1), startTime);
    osc.connect(filter);
    filter.connect(gainNode);
    nodes.push(filter);
  } else {
    osc.connect(gainNode);
  }

  gainNode.connect(destination);

  activeScheduledSources.add(osc);
  osc.onended = () => {
    activeScheduledSources.delete(osc);
    disconnectSafely(nodes);
  };

  osc.start(startTime);
  osc.stop(stopTime);
}

/**
 * Plays a short tactile terraforming SFX (soil rustle, woody house/tree pop-in,
 * or water splash/spring) gated by thermal concurrency limits, mute preference,
 * and automatic voice ducking. Safe in SSR / headless test environments.
 */
export function playTerraformingTactileSfx(
  kind: TerraformingTactileCueKind,
  params?: TerraformingSfxParams,
): TerraformingAudioPlaybackResult {
  const safeKind = sanitizeCueKind(kind);
  const prefs = getTerraformingAudioPreferences();
  const isMuted = params?.mutedOverride ?? prefs.muted;

  if (isMuted) {
    return {
      played: false,
      reasonCode: 'MUTED',
      effectiveGain: 0,
      cueKind: safeKind,
    };
  }

  const volumeScale = clampFinite(params?.volumeOverride ?? prefs.sfxVolume, 0, 1.5, 0.65);
  if (volumeScale <= 0.001) {
    return {
      played: false,
      reasonCode: 'ZERO_VOLUME',
      effectiveGain: 0,
      cueKind: safeKind,
    };
  }

  const spec = resolveTerraformingSfxSpec(safeKind, params);
  const controller = getSharedAudioHapticController();
  controller.updateSettings({
    muted: false,
    sfx: Math.min(1, volumeScale),
    hapticsEnabled: prefs.hapticsEnabled,
  });

  const decision = controller.requestPlayback({
    soundId: `tf_${spec.kind}`,
    channel: spec.channel,
    durationMs: spec.totalDurationMs,
    nowMs: clampFinite(params?.nowMs, 0, Number.MAX_SAFE_INTEGER, nowMonotonicMs()),
    priority: spec.priority,
    hapticPattern: spec.hapticPattern,
    reducedMotion: params?.prefersReducedMotion,
  });

  if (!decision.allowed || decision.effectiveGain <= 0.0005) {
    return {
      played: false,
      reasonCode: decision.reasonCode,
      effectiveGain: 0,
      cueKind: safeKind,
    };
  }

  const bus = getOrCreateSharedTerraformingBus(1);
  if (!bus) {
    return {
      played: false,
      reasonCode: 'NO_AUDIO_CONTEXT',
      effectiveGain: 0,
      cueKind: safeKind,
    };
  }

  try {
    const now = Number.isFinite(bus.ctx.currentTime) ? bus.ctx.currentTime : 0;
    bus.masterGain.gain.setValueAtTime(1, now);

    scheduleTerraformingNoise(bus.ctx, bus.masterGain, spec.noise, decision.effectiveGain);
    for (let i = 0; i < spec.tones.length; i += 1) {
      scheduleTerraformingTone(bus.ctx, bus.masterGain, spec.tones[i], decision.effectiveGain);
    }
    return {
      played: true,
      reasonCode: 'OK',
      effectiveGain: decision.effectiveGain,
      cueKind: safeKind,
    };
  } catch {
    return {
      played: false,
      reasonCode: 'WEB_AUDIO_ERROR',
      effectiveGain: 0,
      cueKind: safeKind,
    };
  }
}

/**
 * Deterministic cleanup of shared Web Audio nodes, buffers, and context upon
 * leaving the Terraforming scene. Zero memory leaks.
 */
export function disposeTerraformingTactileAudioEngine(): void {
  muteActiveTerraformingVoicesNow();

  if (sharedTerraformingMasterGain) {
    try {
      sharedTerraformingMasterGain.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    sharedTerraformingMasterGain = null;
  }

  sharedPinkNoiseBuffer = null;
  sharedWhiteNoiseBuffer = null;

  const ctx = sharedTerraformingCtx;
  sharedTerraformingCtx = null;
  if (ctx && ctx.state !== 'closed' && typeof ctx.close === 'function') {
    try {
      const p = ctx.close();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch {
      // Ignore close errors in mock or restricted environments
    }
  }
}
