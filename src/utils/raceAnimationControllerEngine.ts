import type { RaceVisualArchetype } from './raceVisualRegistryEngine';
import { isThermalPresetId, type ThermalPresetId } from './thermalPerformanceEngine';

export type UnitAnimState = 'idle' | 'walk' | 'attack' | 'celebrate';

export interface GlbClipMatchResult {
  readonly requestedState: UnitAnimState;
  readonly matchedClipName: string | null;
  readonly useProceduralFallback: boolean;
  readonly playbackSpeed: number;
}

/**
 * Mutable pose output struct designed for zero-allocation per-frame reuse
 * via `createProceduralPoseOutput()` and `evaluateProceduralPoseInPlace(...)`.
 */
export interface ProceduralPoseOutput {
  bodyBobY: number;
  bodyTiltX: number;
  leftLimbRotX: number;
  rightLimbRotX: number;
  wingFlapZ: number;
  capeSwayX: number;
  weaponSwingX: number;
}

export interface AnimThermalProfile {
  readonly updateIntervalMs: number;
  readonly maxAnimatedUnits: number;
  readonly enableSecondaryMotion: boolean;
}

export interface EvaluateProceduralPoseOptions {
  readonly phaseOffset?: number;
  readonly archetype?: RaceVisualArchetype;
  readonly enableSecondaryMotion?: boolean;
}

export const UNIT_ANIM_STATES: ReadonlyArray<UnitAnimState> = Object.freeze([
  'idle',
  'walk',
  'attack',
  'celebrate',
]);

const ANIM_THERMAL_PROFILES: Readonly<Record<ThermalPresetId, AnimThermalProfile>> = Object.freeze({
  ultra_cool: Object.freeze({
    updateIntervalMs: 50,
    maxAnimatedUnits: 32,
    enableSecondaryMotion: false,
  }),
  balanced: Object.freeze({
    updateIntervalMs: 33,
    maxAnimatedUnits: 64,
    enableSecondaryMotion: true,
  }),
  high_quality: Object.freeze({
    updateIntervalMs: 16,
    maxAnimatedUnits: 120,
    enableSecondaryMotion: true,
  }),
});

const STATE_CLIP_ALIASES: Readonly<Record<UnitAnimState, ReadonlyArray<string>>> = Object.freeze({
  idle: Object.freeze(['idle', 'stand', 'breathe']),
  walk: Object.freeze(['walk', 'run', 'move', 'march']),
  attack: Object.freeze(['attack', 'slash', 'strike', 'cast', 'hit']),
  celebrate: Object.freeze(['celebrate', 'victory', 'cheer']),
});

const STATE_PLAYBACK_SPEEDS: Readonly<Record<UnitAnimState, number>> = Object.freeze({
  idle: 1.0,
  walk: 1.0,
  attack: 1.15,
  celebrate: 1.05,
});

export function isUnitAnimState(value: unknown): value is UnitAnimState {
  return (
    value === 'idle' ||
    value === 'walk' ||
    value === 'attack' ||
    value === 'celebrate'
  );
}

function sanitizeFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Resolves the thermal animation update budget for the active thermal preset.
 * Falls back cleanly to `'balanced'` if `presetId` is omitted or unrecognized.
 */
export function resolveAnimThermalProfile(presetId?: ThermalPresetId): AnimThermalProfile {
  if (isThermalPresetId(presetId)) {
    return ANIM_THERMAL_PROFILES[presetId];
  }
  return ANIM_THERMAL_PROFILES.balanced;
}

/**
 * Splits a clip name into lowercase tokens across separators and camelCase boundaries
 * so names like `Walk_Cycle`, `Idle_01`, `Slash_Attack`, `Armature|mixamo.com|Run`,
 * and `heroAttackSlash` match deterministically without false substring collisions.
 */
function tokenizeClipName(clipName: string): string[] {
  const spacedCamel = clipName
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase();
  return spacedCamel.split(/[^a-z0-9]+/).filter((token) => token.length > 0);
}

/**
 * Matches a logical `UnitAnimState` against available Blender/Mixamo/GLB clip names.
 * Falls back cleanly to `useProceduralFallback: true` when no clip matches or no clips exist,
 * ensuring `.glb` characters without complete animation sets never freeze in T-pose.
 */
export function matchGlbAnimationClip(
  availableClipNames: ReadonlyArray<string> | null | undefined,
  state: UnitAnimState,
): GlbClipMatchResult {
  const safeState: UnitAnimState = isUnitAnimState(state) ? state : 'idle';
  const playbackSpeed = STATE_PLAYBACK_SPEEDS[safeState];

  if (!Array.isArray(availableClipNames) || availableClipNames.length === 0) {
    return Object.freeze({
      requestedState: safeState,
      matchedClipName: null,
      useProceduralFallback: true,
      playbackSpeed: 1,
    });
  }

  const normalizedEntries: Array<{
    readonly raw: string;
    readonly lower: string;
    readonly tokens: ReadonlyArray<string>;
  }> = [];

  for (let i = 0; i < availableClipNames.length; i += 1) {
    const raw = availableClipNames[i];
    if (typeof raw !== 'string') {
      continue;
    }
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      continue;
    }
    normalizedEntries.push({
      raw,
      lower: trimmed.toLowerCase(),
      tokens: tokenizeClipName(trimmed),
    });
  }

  if (normalizedEntries.length === 0) {
    return Object.freeze({
      requestedState: safeState,
      matchedClipName: null,
      useProceduralFallback: true,
      playbackSpeed: 1,
    });
  }

  const aliases = STATE_CLIP_ALIASES[safeState];

  // Pass 1: exact case-insensitive clip name match in alias priority order.
  for (let a = 0; a < aliases.length; a += 1) {
    const alias = aliases[a];
    for (let i = 0; i < normalizedEntries.length; i += 1) {
      if (normalizedEntries[i].lower === alias) {
        return Object.freeze({
          requestedState: safeState,
          matchedClipName: normalizedEntries[i].raw,
          useProceduralFallback: false,
          playbackSpeed,
        });
      }
    }
  }

  // Pass 2: token-exact or token-prefix match (handles Walk_Cycle, Idle_01, Slash_Attack, Running).
  for (let a = 0; a < aliases.length; a += 1) {
    const alias = aliases[a];
    for (let i = 0; i < normalizedEntries.length; i += 1) {
      const tokens = normalizedEntries[i].tokens;
      for (let t = 0; t < tokens.length; t += 1) {
        const token = tokens[t];
        if (token === alias || token.startsWith(alias)) {
          return Object.freeze({
            requestedState: safeState,
            matchedClipName: normalizedEntries[i].raw,
            useProceduralFallback: false,
            playbackSpeed,
          });
        }
      }
    }
  }

  // Pass 3: substring fallback for longer (>= 4 char) aliases inside concatenated clip names.
  for (let a = 0; a < aliases.length; a += 1) {
    const alias = aliases[a];
    if (alias.length < 4) {
      continue;
    }
    for (let i = 0; i < normalizedEntries.length; i += 1) {
      if (normalizedEntries[i].lower.includes(alias)) {
        return Object.freeze({
          requestedState: safeState,
          matchedClipName: normalizedEntries[i].raw,
          useProceduralFallback: false,
          playbackSpeed,
        });
      }
    }
  }

  return Object.freeze({
    requestedState: safeState,
    matchedClipName: null,
    useProceduralFallback: true,
    playbackSpeed: 1,
  });
}

/**
 * Allocates a zeroed mutable `ProceduralPoseOutput` struct once per unit
 * for zero-allocation per-frame evaluation via `evaluateProceduralPoseInPlace`.
 */
export function createProceduralPoseOutput(): ProceduralPoseOutput {
  return {
    bodyBobY: 0,
    bodyTiltX: 0,
    leftLimbRotX: 0,
    rightLimbRotX: 0,
    wingFlapZ: 0,
    capeSwayX: 0,
    weaponSwingX: 0,
  };
}

/**
 * Evaluates a smooth, deterministic sinusoidal procedural pose directly into `out` in-place
 * with zero heap allocations per frame.
 *
 * - Non-finite `elapsedSec` / `phaseOffset` inputs are safely sanitized to `0`.
 * - Secondary motion (`wingFlapZ`, `capeSwayX`) is suppressed cleanly to `0` when
 *   `options.enableSecondaryMotion === false` (e.g., under `'ultra_cool'`).
 * - Applies archetype cadence adjustments for `'winged'`, `'draconic'`, and `'ethereal'`.
 */
export function evaluateProceduralPoseInPlace(
  out: ProceduralPoseOutput,
  state: UnitAnimState,
  elapsedSec: number,
  options?: EvaluateProceduralPoseOptions,
): ProceduralPoseOutput {
  const safeElapsed = sanitizeFiniteNumber(elapsedSec, 0);
  const safePhase = sanitizeFiniteNumber(options?.phaseOffset, 0);
  const t = safeElapsed + safePhase;
  const safeState: UnitAnimState = isUnitAnimState(state) ? state : 'idle';
  const archetype = options?.archetype;
  const enableSecondaryMotion = options?.enableSecondaryMotion !== false;

  // Archetype motion cadence tuning
  let wingFreqMul = 1.0;
  let wingAmpMul = 1.0;
  if (archetype === 'winged') {
    wingFreqMul = 1.35;
    wingAmpMul = 1.25;
  } else if (archetype === 'draconic') {
    wingFreqMul = 0.78;
    wingAmpMul = 1.35;
  }

  const etherealFloatBob =
    archetype === 'ethereal' ? 0.065 + Math.sin(t * 2.1) * 0.032 : 0;

  if (safeState === 'walk') {
    const stride = Math.sin(t * 7.5);
    out.bodyBobY = Math.abs(stride) * 0.055 + etherealFloatBob;
    out.bodyTiltX = 0.14 + Math.sin(t * 15.0) * 0.03;
    out.leftLimbRotX = archetype === 'aquatic' ? 0 : stride * 0.58;
    out.rightLimbRotX = archetype === 'aquatic' ? 0 : -stride * 0.58;
    out.weaponSwingX = -stride * 0.28;
    if (enableSecondaryMotion) {
      out.wingFlapZ = Math.sin(t * 5.2 * wingFreqMul) * 0.34 * wingAmpMul;
      out.capeSwayX = 0.22 + Math.sin(t * 7.5 - 0.6) * 0.12;
    } else {
      out.wingFlapZ = 0;
      out.capeSwayX = 0;
    }
    return out;
  }

  if (safeState === 'attack') {
    const phase = t * 7.2;
    // Asymmetric harmonic wave: measured wind-up followed by a crisp strike arc.
    const strikeWave = Math.sin(phase) - 0.38 * Math.sin(phase * 2.0);
    out.bodyBobY = 0.02 + Math.max(0, -strikeWave) * 0.035 + etherealFloatBob;
    out.bodyTiltX = 0.12 + strikeWave * 0.16;
    out.leftLimbRotX = -0.24 - strikeWave * 0.22;
    out.rightLimbRotX = -0.42 + strikeWave * 0.78;
    out.weaponSwingX = -0.55 + strikeWave * 1.15;
    if (enableSecondaryMotion) {
      out.wingFlapZ = Math.sin(t * 6.4 * wingFreqMul) * 0.44 * wingAmpMul;
      out.capeSwayX = 0.18 + Math.abs(strikeWave) * 0.18;
    } else {
      out.wingFlapZ = 0;
      out.capeSwayX = 0;
    }
    return out;
  }

  if (safeState === 'celebrate') {
    const bounce = Math.abs(Math.sin(t * 6.2));
    const doubleBob = Math.abs(Math.sin(t * 12.4)) * 0.035;
    out.bodyBobY = bounce * 0.11 + doubleBob + etherealFloatBob;
    out.bodyTiltX = -0.08 + Math.sin(t * 6.2) * 0.05;
    out.leftLimbRotX = -1.15 + Math.sin(t * 9.5) * 0.28;
    out.rightLimbRotX = -1.15 + Math.sin(t * 9.5 + 0.5) * 0.28;
    out.weaponSwingX = -0.85 + Math.sin(t * 9.5) * 0.32;
    if (enableSecondaryMotion) {
      out.wingFlapZ = Math.sin(t * 8.4 * wingFreqMul) * 0.52 * wingAmpMul;
      out.capeSwayX = 0.16 + bounce * 0.2;
    } else {
      out.wingFlapZ = 0;
      out.capeSwayX = 0;
    }
    return out;
  }

  // Default: 'idle' — gentle breathing bob + subtle secondary motion.
  out.bodyBobY = (Math.sin(t * 2.4) * 0.5 + 0.5) * 0.025 + etherealFloatBob;
  out.bodyTiltX = Math.sin(t * 1.2) * 0.025;
  out.leftLimbRotX = Math.sin(t * 1.8) * 0.05;
  out.rightLimbRotX = -Math.sin(t * 1.8) * 0.05;
  out.weaponSwingX = Math.sin(t * 1.8) * 0.04;
  if (enableSecondaryMotion) {
    out.wingFlapZ = Math.sin(t * 2.6 * wingFreqMul) * 0.22 * wingAmpMul;
    out.capeSwayX = 0.06 + Math.sin(t * 1.9) * 0.05;
  } else {
    out.wingFlapZ = 0;
    out.capeSwayX = 0;
  }
  return out;
}
