export type DayPhaseId = 'dawn' | 'day' | 'dusk' | 'night';

export interface LivingCityInput {
  population?: number;
  buildingCount?: number;
  efficiencyPercent?: number;
  cityRadius?: number;
  daoAccentHex?: string | null;
}

export interface LivingCityProfile {
  cityRadius: number;
  walkerCount: number;
  caravanCount: number;
  cloudCount: number;
  lanternCount: number;
  ambientMoteCount: number;
  trafficSpeedMultiplier: number;
  lanternAccentHex: string;
}

export interface DayNightLightingState {
  cycleProgress: number;
  phase: DayPhaseId;
  sunElevationRad: number;
  sunIntensity: number;
  ambientIntensity: number;
  skyTintHex: string;
  sunColorHex: string;
  lanternGlowIntensity: number;
}

export interface CityRoadPoint {
  x: number;
  y: number;
  z: number;
}

const DEFAULT_LANTERN_ACCENT_HEX = '#fbbf24';
const DEFAULT_CITY_RADIUS = 12;
const DEFAULT_CYCLE_DURATION_SECONDS = 90;

const HEX_COLOR_6_RE = /^#[0-9a-fA-F]{6}$/;
const HEX_COLOR_3_RE = /^#[0-9a-fA-F]{3}$/;

function clampFinite(value: number | undefined | null, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitizeNonNegative(value: number | undefined | null, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function sanitizeHexColor(hex: string | undefined | null, fallback: string): string {
  if (typeof hex !== 'string') return fallback;
  const trimmed = hex.trim();
  if (HEX_COLOR_6_RE.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (HEX_COLOR_3_RE.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

function smoothstep01(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

function lerpNumber(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function toHexByte(value: number): string {
  const clamped = Math.max(0, Math.min(255, Math.round(value)));
  return clamped.toString(16).padStart(2, '0');
}

function lerpHexColor(hexA: string, hexB: string, t: number): string {
  const clampedT = t < 0 ? 0 : t > 1 ? 1 : t;
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const r = lerpNumber(r1, r2, clampedT);
  const g = lerpNumber(g1, g2, clampedT);
  const b = lerpNumber(b1, b2, clampedT);
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

interface ColorKeyframe {
  progress: number;
  skyHex: string;
  sunHex: string;
}

const SKY_KEYFRAMES: ReadonlyArray<ColorKeyframe> = [
  { progress: 0.09, skyHex: '#f5b895', sunHex: '#ff9e64' }, // dawn: warm peach
  { progress: 0.40, skyHex: '#7dd3fc', sunHex: '#fff7ed' }, // day: crisp sky blue
  { progress: 0.70, skyHex: '#9d65a8', sunHex: '#fb923c' }, // dusk: amber-violet
  { progress: 0.89, skyHex: '#1e1b4b', sunHex: '#818cf8' }, // night: deep indigo
];

function sampleCycleColors(cycleProgress: number): { skyTintHex: string; sunColorHex: string } {
  const count = SKY_KEYFRAMES.length;
  for (let i = 0; i < count; i += 1) {
    const curr = SKY_KEYFRAMES[i];
    const next = SKY_KEYFRAMES[(i + 1) % count];
    const start = curr.progress;
    const end = i + 1 < count ? next.progress : next.progress + 1;
    const p = cycleProgress < SKY_KEYFRAMES[0].progress ? cycleProgress + 1 : cycleProgress;

    if (p >= start && p <= end) {
      const span = Math.max(0.0001, end - start);
      const t = smoothstep01((p - start) / span);
      return {
        skyTintHex: lerpHexColor(curr.skyHex, next.skyHex, t),
        sunColorHex: lerpHexColor(curr.sunHex, next.sunHex, t),
      };
    }
  }
  return {
    skyTintHex: SKY_KEYFRAMES[1].skyHex,
    sunColorHex: SKY_KEYFRAMES[1].sunHex,
  };
}

/**
 * Computes a deterministic, mobile-safe Living City profile from settlement metrics.
 */
export function computeLivingCityProfile(input?: LivingCityInput | null): LivingCityProfile {
  const safeInput = input ?? {};

  const cityRadius =
    typeof safeInput.cityRadius === 'number' && Number.isFinite(safeInput.cityRadius) && safeInput.cityRadius > 0
      ? clampFinite(safeInput.cityRadius, 4, 60, DEFAULT_CITY_RADIUS)
      : DEFAULT_CITY_RADIUS;

  const population = sanitizeNonNegative(safeInput.population, 0);
  const buildingCount = sanitizeNonNegative(safeInput.buildingCount, 0);
  const efficiencyPercent = clampFinite(safeInput.efficiencyPercent, 0, 100, 50);

  const popFactor = Math.min(1, population / 2000);
  const buildingFactor = Math.min(1, buildingCount / 24);
  const radiusFactor = Math.min(1, Math.max(0, (cityRadius - 4) / 56));
  const effFactor = efficiencyPercent / 100;

  const walkerCount = Math.round(clampFinite(6 + popFactor * 16 + buildingFactor * 10, 6, 32, 6));
  const caravanCount = Math.round(clampFinite(2 + Math.min(1, buildingCount / 20) * 6, 2, 8, 2));
  const cloudCount = Math.round(clampFinite(3 + radiusFactor * 3 + buildingFactor * 2, 3, 8, 3));
  const lanternCount = Math.round(clampFinite(6 + radiusFactor * 4 + buildingFactor * 6, 6, 16, 6));
  const ambientMoteCount = Math.round(clampFinite(8 + effFactor * 16, 8, 24, 16));
  const trafficSpeedMultiplier = Number((0.55 + effFactor * 0.9).toFixed(4));
  const lanternAccentHex = sanitizeHexColor(safeInput.daoAccentHex, DEFAULT_LANTERN_ACCENT_HEX);

  return {
    cityRadius,
    walkerCount,
    caravanCount,
    cloudCount,
    lanternCount,
    ambientMoteCount,
    trafficSpeedMultiplier,
    lanternAccentHex,
  };
}

/**
 * Evaluates the deterministic cyclic day/night lighting state for a given elapsed time.
 */
export function evaluateDayNightCycle(
  elapsedSeconds: number,
  cycleDurationSeconds = DEFAULT_CYCLE_DURATION_SECONDS,
): DayNightLightingState {
  const safeElapsed = typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0;
  const safeDuration =
    typeof cycleDurationSeconds === 'number' &&
    Number.isFinite(cycleDurationSeconds) &&
    cycleDurationSeconds > 0
      ? cycleDurationSeconds
      : DEFAULT_CYCLE_DURATION_SECONDS;

  const mod = safeElapsed % safeDuration;
  const wrapped = mod < 0 ? mod + safeDuration : mod;
  const rawProgress = wrapped / safeDuration;
  const cycleProgress = rawProgress >= 1 || rawProgress <= 0 ? 0 : rawProgress;

  let phase: DayPhaseId;
  if (cycleProgress < 0.18) {
    phase = 'dawn';
  } else if (cycleProgress < 0.62) {
    phase = 'day';
  } else if (cycleProgress < 0.78) {
    phase = 'dusk';
  } else {
    phase = 'night';
  }

  // Sun rises at dawn (~0.09), peaks during day (~0.34), sets near dusk (~0.59), dips below horizon at night (~0.84)
  const sunWave = Math.sin((cycleProgress - 0.09) * Math.PI * 2);
  const sunElevationRad = Number((sunWave * 1.25).toFixed(6));
  const daylightWeight = clampFinite((sunWave + 1) * 0.5, 0, 1, 0.5);

  const sunIntensity = Number((0.35 + daylightWeight * 1.0).toFixed(4));
  const ambientIntensity = Number((0.32 + daylightWeight * 0.53).toFixed(4));

  let lanternGlowIntensity: number;
  if (cycleProgress < 0.18) {
    const t = smoothstep01(cycleProgress / 0.18);
    lanternGlowIntensity = lerpNumber(1.65, 0.05, t);
  } else if (cycleProgress < 0.62) {
    lanternGlowIntensity = 0.05;
  } else if (cycleProgress < 0.78) {
    const t = smoothstep01((cycleProgress - 0.62) / 0.16);
    lanternGlowIntensity = lerpNumber(0.05, 1.65, t);
  } else {
    const nightWave = Math.sin(((cycleProgress - 0.78) / 0.22) * Math.PI);
    lanternGlowIntensity = lerpNumber(1.65, 1.8, Math.max(0, nightWave));
  }

  const { skyTintHex, sunColorHex } = sampleCycleColors(cycleProgress);

  return {
    cycleProgress,
    phase,
    sunElevationRad,
    sunIntensity,
    ambientIntensity,
    skyTintHex,
    sunColorHex,
    lanternGlowIntensity: Number(clampFinite(lanternGlowIntensity, 0.05, 1.8, 0.05).toFixed(4)),
  };
}

/**
 * Deterministically maps even `routeIndex` to circular ring roads and odd `routeIndex` to radial avenues.
 * Writes directly into `outPos` when provided so `useFrame` loops perform zero allocations.
 */
export function computeCityRoadPoint(
  routeIndex: number,
  progress01: number,
  cityRadius: number,
  outPos?: CityRoadPoint,
): CityRoadPoint {
  const safeRoute =
    typeof routeIndex === 'number' && Number.isFinite(routeIndex) ? Math.abs(Math.trunc(routeIndex)) : 0;
  const safeRadius =
    typeof cityRadius === 'number' && Number.isFinite(cityRadius) && cityRadius > 0
      ? clampFinite(cityRadius, 4, 60, DEFAULT_CITY_RADIUS)
      : DEFAULT_CITY_RADIUS;

  let wrappedProgress = 0;
  if (typeof progress01 === 'number' && Number.isFinite(progress01)) {
    const mod = progress01 % 1;
    wrappedProgress = mod < 0 ? mod + 1 : mod;
  }

  let x: number;
  let z: number;

  if (safeRoute % 2 === 0) {
    // Circular ring boulevards (3 concentric bands strictly within cityRadius)
    const ringBand = Math.floor(safeRoute / 2) % 3;
    const radiusScale = ringBand === 0 ? 0.42 : ringBand === 1 ? 0.66 : 0.86;
    const ringRadius = safeRadius * radiusScale;
    const theta = wrappedProgress * Math.PI * 2 + safeRoute * 0.45;
    x = Math.cos(theta) * ringRadius;
    z = Math.sin(theta) * ringRadius;
  } else {
    // Radial avenues crossing the settlement via continuous ping-pong traversal
    const avenueIndex = Math.floor(safeRoute / 2) % 6;
    const avenueAngle = (avenueIndex / 6) * Math.PI + 0.25;
    const triangle = wrappedProgress < 0.5 ? wrappedProgress * 4 - 1 : 3 - wrappedProgress * 4;
    const radialOffset = triangle * safeRadius * 0.84;
    x = Math.cos(avenueAngle) * radialOffset;
    z = Math.sin(avenueAngle) * radialOffset;
  }

  const target = outPos ?? { x: 0, y: 0, z: 0 };
  target.x = x;
  target.y = 0;
  target.z = z;
  return target;
}
