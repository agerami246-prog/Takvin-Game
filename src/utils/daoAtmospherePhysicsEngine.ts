import {
  MAX_ACTIVE_PLANET_LAWS,
  type DaoLawDefinition,
  type SupremeDaoPillarId,
} from './threeThousandDaosEngine';

export const DEFAULT_ATMOSPHERE_TINT_HEX = '#38bdf8';
export const DEFAULT_AMBIENT_TINT_HEX = '#ffffff';

export interface DaoPlanetAtmosphereProfile {
  hasActiveLaws: boolean;
  dominantPillar: SupremeDaoPillarId | null;
  timeDilationFactor: number;
  planetSpinMultiplier: number;
  cloudSpeedMultiplier: number;
  atmosphereTintHex: string;
  ambientTintHex: string;
  atmosphereGlowIntensity: number;
  lightIntensityBoost: number;
  gravityBobAmplitude: number;
  spatialWarpPulse: number;
  pulseFrequency: number;
}

export interface AtmosphericPulseOffset {
  scalePulse: number;
  bobY: number;
  glowMultiplier: number;
}

const VALID_HEX_6_REGEX = /^#[0-9a-fA-F]{6}$/;

const VALID_PILLARS: ReadonlySet<SupremeDaoPillarId> = new Set<SupremeDaoPillarId>([
  'time',
  'space',
  'life',
  'death',
  'flame',
  'lightning',
  'gravity',
  'sword',
  'fate',
  'karma',
  'soul',
  'chaos',
]);

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function parseHex6ToRgb(hex: unknown): [number, number, number] | null {
  if (typeof hex !== 'string') return null;
  const trimmed = hex.trim();
  if (!VALID_HEX_6_REGEX.test(trimmed)) return null;
  const r = parseInt(trimmed.slice(1, 3), 16);
  const g = parseInt(trimmed.slice(3, 5), 16);
  const b = parseInt(trimmed.slice(5, 7), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return null;
  }
  return [r, g, b];
}

function formatRgbToHex(r: number, g: number, b: number): string {
  const toByteHex = (channel: number): string =>
    Math.max(0, Math.min(255, Math.round(channel)))
      .toString(16)
      .padStart(2, '0')
      .toLowerCase();
  return `#${toByteHex(r)}${toByteHex(g)}${toByteHex(b)}`;
}

/**
 * Deterministically parses valid 6-digit `#rrggbb` strings (ignoring invalid ones),
 * averages RGB channels cleanly, and returns lowercase `#rrggbb` (or `fallbackHex` if none valid).
 */
export function blendHexColors(
  hexColors: string[],
  fallbackHex: string = DEFAULT_ATMOSPHERE_TINT_HEX,
): string {
  const safeFallbackRgb = parseHex6ToRgb(fallbackHex);
  const normalizedFallback = safeFallbackRgb
    ? formatRgbToHex(safeFallbackRgb[0], safeFallbackRgb[1], safeFallbackRgb[2])
    : DEFAULT_ATMOSPHERE_TINT_HEX;

  if (!Array.isArray(hexColors) || hexColors.length === 0) {
    return normalizedFallback;
  }

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let validCount = 0;

  for (let i = 0; i < hexColors.length; i += 1) {
    const rgb = parseHex6ToRgb(hexColors[i]);
    if (!rgb) continue;
    sumR += rgb[0];
    sumG += rgb[1];
    sumB += rgb[2];
    validCount += 1;
  }

  if (validCount === 0) {
    return normalizedFallback;
  }

  return formatRgbToHex(sumR / validCount, sumG / validCount, sumB / validCount);
}

function createNeutralAtmosphereProfile(): DaoPlanetAtmosphereProfile {
  return {
    hasActiveLaws: false,
    dominantPillar: null,
    timeDilationFactor: 1,
    planetSpinMultiplier: 1,
    cloudSpeedMultiplier: 1,
    atmosphereTintHex: DEFAULT_ATMOSPHERE_TINT_HEX,
    ambientTintHex: DEFAULT_AMBIENT_TINT_HEX,
    atmosphereGlowIntensity: 0.4,
    lightIntensityBoost: 1,
    gravityBobAmplitude: 0,
    spatialWarpPulse: 0,
    pulseFrequency: 1,
  };
}

/**
 * Computes a deterministic real-time 3D atmospheric, lighting, and time-dilation profile
 * driven by up to 3 active Dao laws around the planet.
 */
export function computeDaoAtmosphereProfile(
  activeLaws: DaoLawDefinition[],
): DaoPlanetAtmosphereProfile {
  if (!Array.isArray(activeLaws) || activeLaws.length === 0) {
    return createNeutralAtmosphereProfile();
  }

  const validLaws: DaoLawDefinition[] = [];
  for (let i = 0; i < activeLaws.length && validLaws.length < MAX_ACTIVE_PLANET_LAWS; i += 1) {
    const candidate = activeLaws[i];
    if (
      candidate &&
      typeof candidate === 'object' &&
      candidate.visualDna &&
      typeof candidate.visualDna === 'object'
    ) {
      validLaws.push(candidate);
    }
  }

  if (validLaws.length === 0) {
    return createNeutralAtmosphereProfile();
  }

  const firstPillar = validLaws[0].primaryPillar;
  const dominantPillar: SupremeDaoPillarId | null = VALID_PILLARS.has(firstPillar)
    ? firstPillar
    : 'time';

  let weightedTimeSum = 0;
  let totalTimeWeight = 0;
  let orbitSpeedSum = 0;
  let emissiveSum = 0;
  let pulseFreqSum = 0;
  let gravityBoostSum = 0;
  let spatialWarpSum = 0;
  const primaryHexList: string[] = [];

  for (let i = 0; i < validLaws.length; i += 1) {
    const law = validLaws[i];
    const dna = law.visualDna;

    const rawTimeScale = clampFinite(dna.timeScaleEffect, 0.35, 2.2, 1.0);
    const isTimeDomain = law.primaryPillar === 'time' || law.secondaryPillar === 'time';
    const timeWeight = isTimeDomain ? 2.4 : 1.0;
    weightedTimeSum += rawTimeScale * timeWeight;
    totalTimeWeight += timeWeight;

    const safeOrbitSpeed = clampFinite(dna.orbitSpeed, 0.2, 3.0, 1.0);
    orbitSpeedSum += safeOrbitSpeed;

    const safeEmissive = clampFinite(dna.emissiveIntensity, 0.7, 2.6, 1.6);
    emissiveSum += safeEmissive;

    const safePulseFreq = clampFinite(dna.pulseFrequency, 0.5, 4.0, 1.2);
    pulseFreqSum += safePulseFreq;

    if (typeof dna.primaryHex === 'string') {
      primaryHexList.push(dna.primaryHex);
    }

    // Gravity bob amplitude contributions
    let lawGravityAmp = 0.025;
    if (law.primaryPillar === 'gravity') {
      lawGravityAmp = 0.14;
    } else if (law.primaryPillar === 'chaos' || law.primaryPillar === 'space') {
      lawGravityAmp = 0.095;
    } else if (law.secondaryPillar === 'gravity') {
      lawGravityAmp = 0.085;
    }
    gravityBoostSum += lawGravityAmp;

    // Spatial warp pulse contributions
    let lawSpatialWarp = 0.02;
    if (law.primaryPillar === 'space' || law.primaryPillar === 'chaos') {
      lawSpatialWarp = 0.095;
    } else if (law.primaryPillar === 'fate' || law.primaryPillar === 'soul') {
      lawSpatialWarp = 0.065;
    } else if (law.secondaryPillar === 'space' || law.secondaryPillar === 'chaos') {
      lawSpatialWarp = 0.06;
    }
    spatialWarpSum += lawSpatialWarp;
  }

  const count = validLaws.length;
  const avgOrbitSpeed = orbitSpeedSum / count;
  const avgEmissive = emissiveSum / count;
  const avgPulseFreq = pulseFreqSum / count;

  const timeDilationFactor = roundTo(
    clampFinite(
      totalTimeWeight > 0 ? weightedTimeSum / totalTimeWeight : 1.0,
      0.35,
      2.2,
      1.0,
    ),
    2,
  );

  const planetSpinMultiplier = roundTo(
    clampFinite(timeDilationFactor * (0.78 + avgOrbitSpeed * 0.22), 0.3, 2.4, 1.0),
    2,
  );

  const cloudSpeedMultiplier = roundTo(
    clampFinite(timeDilationFactor * (0.82 + avgOrbitSpeed * 0.24), 0.3, 2.5, 1.0),
    2,
  );

  const atmosphereTintHex = blendHexColors(primaryHexList, DEFAULT_ATMOSPHERE_TINT_HEX);
  // Mix primary law tint softly with #ffffff (75% white / 25% law tint)
  const ambientTintHex = blendHexColors(
    [
      DEFAULT_AMBIENT_TINT_HEX,
      DEFAULT_AMBIENT_TINT_HEX,
      DEFAULT_AMBIENT_TINT_HEX,
      atmosphereTintHex,
    ],
    DEFAULT_AMBIENT_TINT_HEX,
  );

  const atmosphereGlowIntensity = roundTo(
    clampFinite(0.22 + (avgEmissive / 2.6) * 0.92 + (count - 1) * 0.08, 0.25, 1.4, 0.4),
    2,
  );

  const lightIntensityBoost = roundTo(
    clampFinite(0.85 + (avgEmissive / 2.6) * 0.5, 0.85, 1.45, 1.0),
    2,
  );

  const gravityBobAmplitude = roundTo(
    clampFinite(gravityBoostSum / Math.sqrt(count), 0, 0.18, 0),
    3,
  );

  const spatialWarpPulse = roundTo(
    clampFinite(spatialWarpSum / Math.sqrt(count), 0, 0.12, 0),
    3,
  );

  const pulseFrequency = roundTo(clampFinite(avgPulseFreq, 0.5, 4.0, 1.0), 2);

  return {
    hasActiveLaws: true,
    dominantPillar,
    timeDilationFactor,
    planetSpinMultiplier,
    cloudSpeedMultiplier,
    atmosphereTintHex,
    ambientTintHex,
    atmosphereGlowIntensity,
    lightIntensityBoost,
    gravityBobAmplitude,
    spatialWarpPulse,
    pulseFrequency,
  };
}

/**
 * Deterministically evaluates smooth sinusoidal scale pulse, vertical gravity bob,
 * and glow multiplier for a given elapsed time (seconds) inside the Three.js frame loop.
 */
export function evaluateAtmosphericPulseOffset(
  profile: DaoPlanetAtmosphereProfile,
  elapsedSeconds: number,
): AtmosphericPulseOffset {
  if (!profile || typeof profile !== 'object' || !profile.hasActiveLaws) {
    return {
      scalePulse: 1,
      bobY: 0,
      glowMultiplier: 1,
    };
  }

  const safeElapsed =
    typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0;
  const freq = clampFinite(profile.pulseFrequency, 0.5, 4.0, 1.0);
  const spatialWarp = clampFinite(profile.spatialWarpPulse, 0, 0.12, 0);
  const gravityBob = clampFinite(profile.gravityBobAmplitude, 0, 0.18, 0);

  const phase = safeElapsed * freq;
  const scalePulse = roundTo(1 + Math.sin(phase) * spatialWarp * 0.25, 5);
  const bobY = roundTo(Math.sin(phase * 0.85) * gravityBob, 5);
  const glowMultiplier = roundTo(1 + Math.sin(phase * 1.1) * 0.12, 5);

  return {
    scalePulse,
    bobY,
    glowMultiplier,
  };
}
