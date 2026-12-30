/**
 * TakvinGenesisAI (Pack 4-B) — Full 30-Climate Köppen-Geiger (Peel et al.)
 * + 3 Extraterrestrial Climate Classification Engine
 *
 * - Pure TypeScript, SSR-safe, zero eval, zero DOM/WebGL dependencies.
 * - Covers all 30 standard Köppen-Geiger codes (0..29) + 3 extraterrestrial codes (30..32)
 *   compactly storable in a single byte (`Uint8Array`).
 * - Guards all numeric inputs with `clampFinite`.
 * - Enforces `atmosphereTintBlendMax` strictly in `[0.15, 0.22]` so buildings and UI
 *   always remain readable even on harsh volcanic or void worlds.
 */

import {
  sanitizePhysicsProfile,
  type PlanetaryPhysicsProfile,
} from './planetaryPhysicsAndWorldFactory';
import { clampFinite } from './prngAndSecurity';
import type { KoppenClimateId, PrecipType } from './types';

export const KOPPEN_CLIMATE_COUNT = 33 as const;
export const MAX_ATMOSPHERE_TINT_BLEND = 0.22 as const;
export const MIN_ATMOSPHERE_TINT_BLEND = 0.15 as const;

export type KoppenClimateGroup = 'A' | 'B' | 'C' | 'D' | 'E' | 'X';

export const KOPPEN_CLIMATE_CODES = [
  // Group A: Tropical (0..2)
  'Af',
  'Am',
  'Aw',
  // Group B: Arid / Semi-Arid (3..6)
  'BWh',
  'BWk',
  'BSh',
  'BSk',
  // Group C: Temperate (7..15)
  'Csa',
  'Csb',
  'Csc',
  'Cwa',
  'Cwb',
  'Cwc',
  'Cfa',
  'Cfb',
  'Cfc',
  // Group D: Continental (16..27)
  'Dsa',
  'Dsb',
  'Dsc',
  'Dsd',
  'Dwa',
  'Dwb',
  'Dwc',
  'Dwd',
  'Dfa',
  'Dfb',
  'Dfc',
  'Dfd',
  // Group E: Polar / Alpine (28..29)
  'ET',
  'EF',
  // Group X: Extraterrestrial (30..32)
  'X_MAGMA',
  'X_VOID_ICE',
  'X_ORIGIN_CRYSTAL',
] as const;

export type KoppenClimateCode = (typeof KOPPEN_CLIMATE_CODES)[number];

export const KOPPEN_CLIMATE_IDS = {
  Af: 0,
  Am: 1,
  Aw: 2,
  BWh: 3,
  BWk: 4,
  BSh: 5,
  BSk: 6,
  Csa: 7,
  Csb: 8,
  Csc: 9,
  Cwa: 10,
  Cwb: 11,
  Cwc: 12,
  Cfa: 13,
  Cfb: 14,
  Cfc: 15,
  Dsa: 16,
  Dsb: 17,
  Dsc: 18,
  Dsd: 19,
  Dwa: 20,
  Dwb: 21,
  Dwc: 22,
  Dwd: 23,
  Dfa: 24,
  Dfb: 25,
  Dfc: 26,
  Dfd: 27,
  ET: 28,
  EF: 29,
  X_MAGMA: 30,
  X_VOID_ICE: 31,
  X_ORIGIN_CRYSTAL: 32,
} as const satisfies Readonly<Record<KoppenClimateCode, KoppenClimateId>>;

export interface ClimateProfile {
  readonly id: KoppenClimateId;
  readonly code: KoppenClimateCode;
  readonly group: KoppenClimateGroup;
  readonly soilFertilityCap: number;
  readonly habitabilityMultiplier: number;
  readonly movementMultiplier: number;
  readonly soilHex: string;
  readonly foliageHex: string;
  readonly atmosphereTintHex: string;
  /** Strictly clamped in [0.15, 0.22] to preserve UI & building contrast. */
  readonly atmosphereTintBlendMax: number;
  readonly fogDensity: number;
  readonly precipType: PrecipType;
  readonly precipIntensity: number;
  readonly audioAmbienceKey: string;
}

function makeProfile(
  id: KoppenClimateId,
  code: KoppenClimateCode,
  group: KoppenClimateGroup,
  soilFertilityCap: number,
  habitabilityMultiplier: number,
  movementMultiplier: number,
  soilHex: string,
  foliageHex: string,
  atmosphereTintHex: string,
  atmosphereTintBlendMax: number,
  fogDensity: number,
  precipType: PrecipType,
  precipIntensity: number,
  audioAmbienceKey: string,
): ClimateProfile {
  return Object.freeze({
    id,
    code,
    group,
    soilFertilityCap: clampFinite(soilFertilityCap, 0.05, 1.0, 0.5),
    habitabilityMultiplier: clampFinite(habitabilityMultiplier, 0.1, 1.25, 0.7),
    movementMultiplier: clampFinite(movementMultiplier, 0.35, 1.2, 0.9),
    soilHex,
    foliageHex,
    atmosphereTintHex,
    atmosphereTintBlendMax: clampFinite(
      atmosphereTintBlendMax,
      MIN_ATMOSPHERE_TINT_BLEND,
      MAX_ATMOSPHERE_TINT_BLEND,
      0.18,
    ),
    fogDensity: clampFinite(fogDensity, 0, 1, 0.12),
    precipType,
    precipIntensity: clampFinite(precipIntensity, 0, 1, 0),
    audioAmbienceKey,
  });
}

export const CLIMATE_PROFILES: readonly ClimateProfile[] = Object.freeze([
  // Group A: Tropical (0..2)
  makeProfile(0, 'Af', 'A', 0.92, 0.95, 0.78, '#4e3b2c', '#1f7a3e', '#65b891', 0.18, 0.28, 'rain', 0.85, 'ambience_tropical_rainforest'),
  makeProfile(1, 'Am', 'A', 0.9, 0.96, 0.84, '#5a432e', '#2c8a47', '#7ac49a', 0.17, 0.22, 'rain', 0.68, 'ambience_tropical_monsoon'),
  makeProfile(2, 'Aw', 'A', 0.76, 0.92, 0.98, '#8c6941', '#6e8c3a', '#d4b872', 0.16, 0.12, 'rain', 0.28, 'ambience_savanna_breeze'),

  // Group B: Arid / Semi-Arid (3..6)
  makeProfile(3, 'BWh', 'B', 0.22, 0.42, 0.86, '#d9a45b', '#9c8b4e', '#e5b869', 0.19, 0.16, 'none', 0.0, 'ambience_desert_hot_wind'),
  makeProfile(4, 'BWk', 'B', 0.28, 0.48, 0.88, '#b59d7e', '#7e7d5a', '#c9bfa8', 0.17, 0.14, 'none', 0.0, 'ambience_desert_cold_wind'),
  makeProfile(5, 'BSh', 'B', 0.52, 0.72, 0.98, '#b88852', '#829447', '#dbb87d', 0.16, 0.11, 'rain', 0.12, 'ambience_steppe_warm'),
  makeProfile(6, 'BSk', 'B', 0.58, 0.78, 1.0, '#9c8463', '#6b854f', '#b5c2b8', 0.16, 0.12, 'rain', 0.14, 'ambience_steppe_cool'),

  // Group C: Temperate (7..15)
  makeProfile(7, 'Csa', 'C', 0.84, 1.12, 1.06, '#96784e', '#4c8544', '#a8d5e5', 0.15, 0.08, 'rain', 0.22, 'ambience_mediterranean_sun'),
  makeProfile(8, 'Csb', 'C', 0.86, 1.15, 1.05, '#7f6d4c', '#3d7d47', '#9ecbe0', 0.15, 0.1, 'rain', 0.3, 'ambience_mediterranean_breeze'),
  makeProfile(9, 'Csc', 'C', 0.72, 0.94, 0.96, '#6e6552', '#35694c', '#92b6cc', 0.16, 0.16, 'rain', 0.32, 'ambience_cool_coastal_wind'),
  makeProfile(10, 'Cwa', 'C', 0.91, 1.08, 0.98, '#735a3d', '#348c45', '#a5d8c8', 0.16, 0.18, 'rain', 0.52, 'ambience_subtropical_monsoon'),
  makeProfile(11, 'Cwb', 'C', 0.88, 1.12, 1.0, '#6c5a44', '#38824c', '#a2cadb', 0.15, 0.17, 'rain', 0.44, 'ambience_highland_mist'),
  makeProfile(12, 'Cwc', 'C', 0.7, 0.88, 0.92, '#645c4f', '#34664a', '#95b4c7', 0.17, 0.22, 'rain', 0.38, 'ambience_highland_wind'),
  makeProfile(13, 'Cfa', 'C', 0.95, 1.14, 1.02, '#614b34', '#2e8b46', '#9fd6d2', 0.15, 0.14, 'rain', 0.55, 'ambience_temperate_lush'),
  makeProfile(14, 'Cfb', 'C', 0.93, 1.16, 1.04, '#594a38', '#2f7f4f', '#9bc7db', 0.15, 0.18, 'rain', 0.5, 'ambience_oceanic_meadow'),
  makeProfile(15, 'Cfc', 'C', 0.74, 0.9, 0.92, '#544e46', '#2c6649', '#8daec4', 0.17, 0.26, 'rain', 0.48, 'ambience_subpolar_coast'),

  // Group D: Continental (16..27)
  makeProfile(16, 'Dsa', 'D', 0.78, 0.94, 0.96, '#7e6648', '#4d7c42', '#b8cdd9', 0.16, 0.12, 'snow', 0.26, 'ambience_continental_dry_summer'),
  makeProfile(17, 'Dsb', 'D', 0.76, 0.92, 0.94, '#70604a', '#3f7045', '#aac2d4', 0.16, 0.15, 'snow', 0.32, 'ambience_continental_pine'),
  makeProfile(18, 'Dsc', 'D', 0.58, 0.72, 0.84, '#5e564a', '#2d593e', '#98b2c7', 0.18, 0.22, 'snow', 0.42, 'ambience_subarctic_dry'),
  makeProfile(19, 'Dsd', 'D', 0.4, 0.5, 0.74, '#575554', '#2a4a3c', '#8ea6bd', 0.19, 0.26, 'snow', 0.48, 'ambience_extreme_subarctic'),
  makeProfile(20, 'Dwa', 'D', 0.84, 0.96, 0.94, '#6b573e', '#3c7a42', '#aed1d4', 0.16, 0.15, 'rain', 0.4, 'ambience_continental_monsoon'),
  makeProfile(21, 'Dwb', 'D', 0.8, 0.9, 0.92, '#625442', '#366e44', '#9ec2cc', 0.17, 0.18, 'snow', 0.38, 'ambience_boreal_monsoon'),
  makeProfile(22, 'Dwc', 'D', 0.56, 0.68, 0.82, '#575048', '#2a563d', '#8eabbf', 0.18, 0.24, 'snow', 0.45, 'ambience_boreal_frost'),
  makeProfile(23, 'Dwd', 'D', 0.38, 0.46, 0.72, '#525254', '#254539', '#859eb5', 0.2, 0.28, 'snow', 0.52, 'ambience_deep_winter_wind'),
  makeProfile(24, 'Dfa', 'D', 0.88, 1.0, 0.98, '#5f4d38', '#387d44', '#a8ced9', 0.16, 0.16, 'rain', 0.42, 'ambience_continental_prairie'),
  makeProfile(25, 'Dfb', 'D', 0.82, 0.94, 0.94, '#584b3c', '#316e43', '#9bbfcf', 0.16, 0.2, 'snow', 0.44, 'ambience_boreal_forest'),
  makeProfile(26, 'Dfc', 'D', 0.54, 0.66, 0.82, '#4e4b45', '#27523a', '#8ca8bd', 0.18, 0.26, 'snow', 0.54, 'ambience_taiga_snow'),
  makeProfile(27, 'Dfd', 'D', 0.36, 0.44, 0.7, '#4c4e52', '#224236', '#829bb3', 0.2, 0.3, 'snow', 0.6, 'ambience_siberia_gale'),

  // Group E: Polar / Alpine (28..29)
  makeProfile(28, 'ET', 'E', 0.26, 0.38, 0.74, '#6b6d66', '#4d6644', '#9cb4c9', 0.19, 0.28, 'snow', 0.56, 'ambience_alpine_tundra'),
  makeProfile(29, 'EF', 'E', 0.08, 0.2, 0.62, '#cfe2f2', '#9fb8cc', '#c7e0f5', 0.2, 0.34, 'snow', 0.72, 'ambience_glacial_blizzard'),

  // Group X: Extraterrestrial (30..32)
  makeProfile(30, 'X_MAGMA', 'X', 0.14, 0.18, 0.55, '#3b2420', '#8f3a1e', '#d95b2b', 0.21, 0.36, 'ash', 0.78, 'ambience_volcanic_rumble'),
  makeProfile(31, 'X_VOID_ICE', 'X', 0.1, 0.22, 0.6, '#7a92b8', '#526f9e', '#6f8ec9', 0.21, 0.32, 'snow', 0.65, 'ambience_void_frost'),
  makeProfile(32, 'X_ORIGIN_CRYSTAL', 'X', 0.78, 0.82, 0.94, '#345c63', '#2ec4b6', '#4cd9d0', 0.22, 0.24, 'ether', 0.68, 'ambience_origin_resonance'),
]);

export function sanitizeClimateId(
  value: unknown,
  fallback: KoppenClimateId = KOPPEN_CLIMATE_IDS.Csa,
): KoppenClimateId {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const idx = Math.floor(value);
    if (idx >= 0 && idx < KOPPEN_CLIMATE_COUNT) {
      return idx;
    }
  }
  return fallback;
}

export function getClimateProfile(climateId: KoppenClimateId): ClimateProfile {
  return CLIMATE_PROFILES[sanitizeClimateId(climateId, KOPPEN_CLIMATE_IDS.Csa)];
}

export function getClimateCode(climateId: KoppenClimateId): KoppenClimateCode {
  return getClimateProfile(climateId).code;
}

export function isAridClimate(climateId: KoppenClimateId): boolean {
  return climateId >= 3 && climateId <= 6;
}

export function isHumidClimate(climateId: KoppenClimateId): boolean {
  return (
    (climateId >= 0 && climateId <= 2) ||
    (climateId >= 7 && climateId <= 27)
  );
}

/**
 * Deterministic Peel et al. Köppen-Geiger (0..29) + Extraterrestrial (30..32) classifier.
 *
 * - `meanTempC`: mean annual surface temperature in °C before elevation lapse cooling.
 * - `tempSeasonalityC`: seasonal half-amplitude in °C (Tmax - Tmean).
 * - `moistureNorm`: normalized annual precipitation/moisture index in [0, 1].
 * - `drySummerRatio`: [0, 1], < 0.34 => dry summer (`s`), > 0.66 => dry winter (`w`), else (`f`).
 * - `elevationNorm`: [0, 1], applies realistic lapse-rate cooling (0..18°C).
 * - `physics`: 7-parameter planetary physics profile.
 * - `axialTiltFactor`: optional planetary axial tilt factor [0.1, 1.0] scaling seasonality
 *   and wet/dry seasonal contrast (identity at 0.5).
 */
export function classifyKoppenClimate(
  meanTempC: number,
  tempSeasonalityC: number,
  moistureNorm: number,
  drySummerRatio: number,
  elevationNorm: number,
  physics: PlanetaryPhysicsProfile,
  axialTiltFactor?: number,
): KoppenClimateId {
  const p = sanitizePhysicsProfile(physics);
  const safeBaseTemp = clampFinite(meanTempC, -150, 220, p.surfaceTempC);
  const safeSeasonality = clampFinite(tempSeasonalityC, 0, 90, 10);
  const safeMoisture = clampFinite(moistureNorm, 0, 1, 0.5);
  const safeDrySummerRatio = clampFinite(drySummerRatio, 0, 1, 0.5);
  const safeElev = clampFinite(elevationNorm, 0, 1, 0.15);

  const tiltFactor =
    axialTiltFactor === undefined
      ? 0.5
      : clampFinite(axialTiltFactor, 0.1, 1.0, 0.5);

  // At tiltFactor = 0.5, both scales evaluate strictly to 1.0
  const tiltTempScale = 0.45 + tiltFactor * 1.1;
  const tiltPrecipContrast = 0.55 + tiltFactor * 0.9;

  const lapseCoolingC = safeElev * 18;
  const tMean = safeBaseTemp - lapseCoolingC;
  const seasonalAmp = clampFinite(safeSeasonality * tiltTempScale, 0, 95, 10);
  const tMax = tMean + seasonalAmp;
  const tMin = tMean - seasonalAmp;
  const precipRatio = clampFinite(
    0.5 + (safeDrySummerRatio - 0.5) * tiltPrecipContrast,
    0,
    1,
    0.5,
  );

  // Group X: Extraterrestrial realms governed by extreme physics & origin energy
  if (
    tMean >= 62 ||
    (p.surfaceTempC >= 70 && p.tectonicStability < 0.45 && safeMoisture < 0.45) ||
    p.surfaceTempC >= 95
  ) {
    return KOPPEN_CLIMATE_IDS.X_MAGMA;
  }

  if (tMean <= -42 || (p.surfaceTempC <= -45 && p.atmosphereDensity < 0.6)) {
    return KOPPEN_CLIMATE_IDS.X_VOID_ICE;
  }

  if (
    p.originEnergyDensity >= 1.95 ||
    (p.originEnergyDensity >= 1.75 && safeElev >= 0.65 && safeMoisture >= 0.4)
  ) {
    return KOPPEN_CLIMATE_IDS.X_ORIGIN_CRYSTAL;
  }

  // Group E: Polar & Alpine (Tmax < 10°C)
  if (tMax < 10) {
    return tMax >= 0 ? KOPPEN_CLIMATE_IDS.ET : KOPPEN_CLIMATE_IDS.EF;
  }

  // Group B: Arid & Semi-Arid (Peel et al. moisture threshold scaled by Tmean & rainfall season)
  const seasonThresholdOffset = precipRatio > 0.66 ? 0.05 : precipRatio < 0.34 ? -0.03 : 0;
  const aridThreshold = clampFinite(
    0.22 + (tMean + 10) * 0.0045 + seasonThresholdOffset,
    0.14,
    0.48,
    0.32,
  );
  const desertThreshold = aridThreshold * 0.56;

  if (safeMoisture < aridThreshold) {
    const isHot = tMean >= 18;
    if (safeMoisture < desertThreshold) {
      return isHot ? KOPPEN_CLIMATE_IDS.BWh : KOPPEN_CLIMATE_IDS.BWk;
    }
    return isHot ? KOPPEN_CLIMATE_IDS.BSh : KOPPEN_CLIMATE_IDS.BSk;
  }

  // Group A: Tropical (Tmin >= 18°C)
  if (tMin >= 18) {
    if (safeMoisture >= 0.72 && precipRatio >= 0.32 && precipRatio <= 0.68) {
      return KOPPEN_CLIMATE_IDS.Af;
    }
    if (safeMoisture >= 0.85) {
      return KOPPEN_CLIMATE_IDS.Af;
    }
    if (safeMoisture >= 0.6) {
      return KOPPEN_CLIMATE_IDS.Am;
    }
    return KOPPEN_CLIMATE_IDS.Aw;
  }

  // Precipitation seasonality subtype: 's' (dry summer) | 'w' (dry winter) | 'f' (no dry season)
  const precipSub: 's' | 'w' | 'f' =
    precipRatio < 0.34 ? 's' : precipRatio > 0.66 ? 'w' : 'f';

  // Four-month >= 10°C proxy under sinusoidal seasonal curve: (tMean + tMax) * 0.5 >= 10
  const fourMonthTempProxy = (tMean + tMax) * 0.5;

  // Group C: Temperate (Tmin > 0°C)
  if (tMin > 0) {
    const tempSub: 'a' | 'b' | 'c' =
      tMax >= 22 ? 'a' : fourMonthTempProxy >= 10 ? 'b' : 'c';

    if (precipSub === 's') {
      return tempSub === 'a'
        ? KOPPEN_CLIMATE_IDS.Csa
        : tempSub === 'b'
          ? KOPPEN_CLIMATE_IDS.Csb
          : KOPPEN_CLIMATE_IDS.Csc;
    }
    if (precipSub === 'w') {
      return tempSub === 'a'
        ? KOPPEN_CLIMATE_IDS.Cwa
        : tempSub === 'b'
          ? KOPPEN_CLIMATE_IDS.Cwb
          : KOPPEN_CLIMATE_IDS.Cwc;
    }
    return tempSub === 'a'
      ? KOPPEN_CLIMATE_IDS.Cfa
      : tempSub === 'b'
        ? KOPPEN_CLIMATE_IDS.Cfb
        : KOPPEN_CLIMATE_IDS.Cfc;
  }

  // Group D: Continental (Tmin <= 0°C)
  const tempSubD: 'a' | 'b' | 'c' | 'd' =
    tMin < -38
      ? 'd'
      : tMax >= 22
        ? 'a'
        : fourMonthTempProxy >= 10
          ? 'b'
          : 'c';

  if (precipSub === 's') {
    return tempSubD === 'a'
      ? KOPPEN_CLIMATE_IDS.Dsa
      : tempSubD === 'b'
        ? KOPPEN_CLIMATE_IDS.Dsb
        : tempSubD === 'c'
          ? KOPPEN_CLIMATE_IDS.Dsc
          : KOPPEN_CLIMATE_IDS.Dsd;
  }
  if (precipSub === 'w') {
    return tempSubD === 'a'
      ? KOPPEN_CLIMATE_IDS.Dwa
      : tempSubD === 'b'
        ? KOPPEN_CLIMATE_IDS.Dwb
        : tempSubD === 'c'
          ? KOPPEN_CLIMATE_IDS.Dwc
          : KOPPEN_CLIMATE_IDS.Dwd;
  }
  return tempSubD === 'a'
    ? KOPPEN_CLIMATE_IDS.Dfa
    : tempSubD === 'b'
      ? KOPPEN_CLIMATE_IDS.Dfb
      : tempSubD === 'c'
        ? KOPPEN_CLIMATE_IDS.Dfc
        : KOPPEN_CLIMATE_IDS.Dfd;
}
