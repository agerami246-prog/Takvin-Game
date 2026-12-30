/**
 * Phase 12A — Pure 3D Hero Training Viewport Spec & Pose Engine.
 *
 * Pure, deterministic, SSR/test-safe helper with zero import side effects,
 * zero Three.js imports, and strict Number.isFinite guards on every numeric
 * calculation. Maps all 100 canonical races (`race_1`..`race_100`) and legacy
 * race identifiers to a Low-Poly 3D palette, body proportions, accessory flags,
 * strict mobile thermal performance caps, and smooth finite training poses.
 */

import { resolveHeroRaceProfile } from './heroRaceSyncEngine';
import {
  resolveRaceVisualProfile,
  type RaceVisualArchetype,
} from './raceVisualRegistryEngine';

export type HeroTrainingViewportAnimation =
  | 'idle'
  | 'strike'
  | 'guard'
  | 'channel'
  | 'cheer';

export type HeroTrainingPowerPreference = 'low-power';

export interface HeroTrainingViewportSpec {
  readonly raceId: string;
  readonly archetype: RaceVisualArchetype;
  readonly pedestalHex: string;
  readonly auraHex: string;
  readonly rimLightHex: string;
  readonly primaryHex: string;
  readonly secondaryHex: string;
  readonly accentHex: string;
  readonly heightScale: number;
  readonly shoulderScale: number;
  readonly hasWings: boolean;
  readonly hasHorns: boolean;
  readonly hasCape: boolean;
  readonly hasArmor: boolean;
  readonly maxFps: 30;
  readonly maxDpr: 1.25;
  readonly powerPreference: HeroTrainingPowerPreference;
}

export interface HeroTrainingPose {
  readonly bodyY: number;
  readonly torsoPitch: number;
  readonly torsoYaw: number;
  readonly rightArmPitch: number;
  readonly leftArmPitch: number;
  readonly auraScale: number;
  readonly auraOpacity: number;
}

export const HERO_TRAINING_VIEWPORT_ANIMATIONS: ReadonlyArray<HeroTrainingViewportAnimation> =
  Object.freeze(['idle', 'strike', 'guard', 'channel', 'cheer']);

export const HERO_TRAINING_VIEWPORT_MAX_FPS = 30 as const;
export const HERO_TRAINING_VIEWPORT_MAX_DPR = 1.25 as const;
export const HERO_TRAINING_VIEWPORT_POWER_PREFERENCE: HeroTrainingPowerPreference =
  'low-power';

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

const ARCHETYPE_SHOULDER_SCALE: Readonly<Record<RaceVisualArchetype, number>> =
  Object.freeze({
    humanoid: 1.0,
    winged: 0.96,
    horned: 1.16,
    aquatic: 0.95,
    mechanical: 1.12,
    ethereal: 0.92,
    beastkin: 1.14,
    elemental: 1.22,
    draconic: 1.2,
    undead: 0.97,
  });

const VALID_ANIMATION_SET: ReadonlySet<string> = new Set<string>(
  HERO_TRAINING_VIEWPORT_ANIMATIONS,
);

function finiteOr(value: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clampFinite(
  value: number,
  min: number,
  max: number,
  fallback: number,
): number {
  const safe = finiteOr(value, fallback);
  if (safe < min) return min;
  if (safe > max) return max;
  return safe;
}

function roundToFour(value: number, fallback = 0): number {
  const safe = finiteOr(value, fallback);
  const rounded = Math.round(safe * 10000) / 10000;
  return Number.isFinite(rounded) ? rounded : fallback;
}

function sanitizeHex(hex: unknown, fallback: string): string {
  if (typeof hex !== 'string') return fallback;
  const trimmed = hex.trim();
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

function hexToRgb(hex: string): readonly [number, number, number] {
  const safe = sanitizeHex(hex, '#334155');
  const r = Number.parseInt(safe.slice(1, 3), 16);
  const g = Number.parseInt(safe.slice(3, 5), 16);
  const b = Number.parseInt(safe.slice(5, 7), 16);
  return [
    Number.isFinite(r) ? r : 51,
    Number.isFinite(g) ? g : 65,
    Number.isFinite(b) ? b : 85,
  ];
}

function rgbChannelToHex(channel: number): string {
  const clamped = Math.round(clampFinite(channel, 0, 255, 128));
  return clamped.toString(16).padStart(2, '0');
}

function blendHex(hexA: string, hexB: string, weightB: number): string {
  const t = clampFinite(weightB, 0, 1, 0.5);
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const r = r1 + (r2 - r1) * t;
  const g = g1 + (g2 - g1) * t;
  const b = b1 + (b2 - b1) * t;
  return `#${rgbChannelToHex(r)}${rgbChannelToHex(g)}${rgbChannelToHex(b)}`;
}

/**
 * Resolves a deterministic, low-power-capped 3D training viewport spec for any
 * canonical race (`race_1`..`race_100`), Persian race name, or legacy race string.
 */
export function resolveHeroTrainingViewportSpec(
  raceId: string,
): HeroTrainingViewportSpec {
  const safeRaceInput = typeof raceId === 'string' ? raceId : '';
  const heroProfile = resolveHeroRaceProfile(safeRaceInput);
  const visualProfile = resolveRaceVisualProfile(
    heroProfile.raceId || safeRaceInput,
  );

  const primaryHex = sanitizeHex(heroProfile.primaryColorHex, '#2e5b88');
  const secondaryHex = sanitizeHex(heroProfile.secondaryColorHex, '#475569');
  const accentHex = sanitizeHex(heroProfile.accentColorHex, '#d9a441');

  // Grounded stone/slate pedestal tinted with the race's secondary palette
  const pedestalHex = blendHex('#161b26', secondaryHex, 0.34);
  // Crisp emissive aura and high-contrast rim light anchored to accent & white
  const auraHex = blendHex(accentHex, primaryHex, 0.16);
  const rimLightHex = blendHex(accentHex, '#f8fafc', 0.45);

  const heightScale = roundToFour(
    clampFinite(visualProfile.traits.scaleMultiplier, 0.72, 1.38, 1.0),
    1.0,
  );

  const baseShoulder =
    ARCHETYPE_SHOULDER_SCALE[visualProfile.archetype] ?? 1.0;
  const armorBonus = visualProfile.traits.hasArmor ? 0.05 : 0;
  const powerBias = clampFinite(
    (finiteOr(heroProfile.powerModifier, 1) - 1) * 0.15,
    -0.06,
    0.08,
    0,
  );
  const shoulderScale = roundToFour(
    clampFinite(baseShoulder + armorBonus + powerBias, 0.84, 1.34, 1.0),
    1.0,
  );

  return Object.freeze({
    raceId: heroProfile.raceId,
    archetype: visualProfile.archetype,
    pedestalHex,
    auraHex,
    rimLightHex,
    primaryHex,
    secondaryHex,
    accentHex,
    heightScale,
    shoulderScale,
    hasWings: Boolean(visualProfile.traits.hasWings),
    hasHorns: Boolean(visualProfile.traits.hasHorns),
    hasCape: Boolean(visualProfile.traits.hasCape),
    hasArmor: Boolean(visualProfile.traits.hasArmor),
    maxFps: HERO_TRAINING_VIEWPORT_MAX_FPS,
    maxDpr: HERO_TRAINING_VIEWPORT_MAX_DPR,
    powerPreference: HERO_TRAINING_VIEWPORT_POWER_PREFERENCE,
  });
}

/**
 * Computes deterministic, finite Low-Poly 3D character pose values for idle
 * breathing and short training animation bursts (`strike`, `guard`, `channel`, `cheer`).
 * Safely guards `NaN`, `Infinity`, and negative `elapsedSec`.
 */
export function computeHeroTrainingPose(
  animationKind: HeroTrainingViewportAnimation,
  elapsedSec: number,
): HeroTrainingPose {
  const safeKind: HeroTrainingViewportAnimation = VALID_ANIMATION_SET.has(
    animationKind,
  )
    ? animationKind
    : 'idle';

  const rawTime = finiteOr(elapsedSec, 0);
  const t = rawTime > 0 ? rawTime : 0;

  let bodyY = 0;
  let torsoPitch = 0;
  let torsoYaw = 0;
  let rightArmPitch = 0;
  let leftArmPitch = 0;
  let auraScale = 1;
  let auraOpacity = 0.35;

  switch (safeKind) {
    case 'strike': {
      const burst = Math.sin(t * 7.5);
      const lunge = Math.max(0, Math.sin(t * 5.2));
      bodyY = 0.02 * Math.abs(burst) - 0.03 * lunge;
      torsoPitch = 0.18 * lunge + 0.06 * burst;
      torsoYaw = -0.32 * burst;
      rightArmPitch = -1.25 * (0.45 + 0.55 * lunge) + 0.25 * burst;
      leftArmPitch = 0.42 * lunge - 0.14 * burst;
      auraScale = 1.08 + 0.14 * lunge;
      auraOpacity = 0.48 + 0.24 * lunge;
      break;
    }
    case 'guard': {
      const brace = 0.5 + 0.5 * Math.sin(t * 3.4);
      bodyY = -0.06 + 0.015 * Math.sin(t * 2.4);
      torsoPitch = 0.09 + 0.03 * brace;
      torsoYaw = -0.22 + 0.05 * Math.sin(t * 2.0);
      rightArmPitch = -0.82 - 0.08 * brace;
      leftArmPitch = -0.98 - 0.1 * brace;
      auraScale = 1.04 + 0.06 * brace;
      auraOpacity = 0.42 + 0.14 * brace;
      break;
    }
    case 'channel': {
      const floatWave = Math.sin(t * 2.8);
      const pulse = 0.5 + 0.5 * Math.sin(t * 5.6);
      bodyY = 0.08 + 0.045 * floatWave;
      torsoPitch = -0.08 + 0.03 * floatWave;
      torsoYaw = 0.12 * Math.sin(t * 1.5);
      rightArmPitch = -1.05 + 0.12 * Math.sin(t * 4.2);
      leftArmPitch = -1.05 - 0.12 * Math.sin(t * 4.2);
      auraScale = 1.12 + 0.18 * pulse;
      auraOpacity = 0.52 + 0.28 * pulse;
      break;
    }
    case 'cheer': {
      const bounce = Math.abs(Math.sin(t * 6.0));
      const sway = Math.sin(t * 4.0);
      bodyY = 0.11 * bounce;
      torsoPitch = -0.06 * bounce;
      torsoYaw = 0.18 * sway;
      rightArmPitch = -2.15 + 0.24 * Math.sin(t * 8.0);
      leftArmPitch = -2.15 - 0.24 * Math.sin(t * 8.0);
      auraScale = 1.1 + 0.12 * bounce;
      auraOpacity = 0.46 + 0.22 * bounce;
      break;
    }
    case 'idle':
    default: {
      const breath = Math.sin(t * 2.1);
      const sway = Math.sin(t * 1.15);
      bodyY = 0.025 * breath;
      torsoPitch = 0.025 * breath;
      torsoYaw = 0.06 * sway;
      rightArmPitch = 0.08 * sway + 0.02 * breath;
      leftArmPitch = -0.08 * sway + 0.02 * breath;
      auraScale = 1.0 + 0.04 * (0.5 + 0.5 * breath);
      auraOpacity = 0.28 + 0.08 * (0.5 + 0.5 * breath);
      break;
    }
  }

  return Object.freeze({
    bodyY: roundToFour(clampFinite(bodyY, -0.5, 0.5, 0)),
    torsoPitch: roundToFour(clampFinite(torsoPitch, -1.2, 1.2, 0)),
    torsoYaw: roundToFour(clampFinite(torsoYaw, -1.6, 1.6, 0)),
    rightArmPitch: roundToFour(clampFinite(rightArmPitch, -3.14, 3.14, 0)),
    leftArmPitch: roundToFour(clampFinite(leftArmPitch, -3.14, 3.14, 0)),
    auraScale: roundToFour(clampFinite(auraScale, 0.5, 2.0, 1.0), 1.0),
    auraOpacity: roundToFour(clampFinite(auraOpacity, 0, 1, 0.35), 0.35),
  });
}
