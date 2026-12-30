import type { DaoLawDefinition } from './threeThousandDaosEngine';

export type SpeciesBodyFormTier =
  | 'primordial_beast'
  | 'tribal_warrior'
  | 'armored_vanguard'
  | 'crystalline_ascendant'
  | 'celestial_sovereign';

export interface SpeciesBodyTierInput {
  evolutionStage?: number;
  population?: number;
}

export interface SpeciesBodyTierClassification {
  formTier: SpeciesBodyFormTier;
  tierIndex: number;
}

export interface SpeciesBodyEvolutionInput {
  evolutionStage?: number;
  population?: number;
  activeDaoLaw?: DaoLawDefinition | null;
  speciesSeed?: number;
}

export interface SpeciesBodyEvolutionProfile {
  formTier: SpeciesBodyFormTier;
  tierIndex: number;
  posturePitchRad: number;
  heightScale: number;
  shoulderWidthScale: number;
  hoverHeight: number;
  hasArmorPlates: boolean;
  hasFloatingWeapon: boolean;
  hasEnergyWings: boolean;
  hasDaoHaloCrest: boolean;
  bodyBaseHex: string;
  armorHex: string;
  daoAccentHex: string;
  daoSecondaryHex: string;
  emissiveIntensity: number;
  wingFlapHz: number;
  titleFa: string;
  titleEn: string;
}

export interface SpeciesBodyAnimationState {
  bobY: number;
  breathScale: number;
  wingFlapRad: number;
  weaponOrbitRad: number;
  crestSpinRad: number;
}

interface TierBlueprint {
  readonly formTier: SpeciesBodyFormTier;
  readonly tierIndex: number;
  readonly posturePitchRad: number;
  readonly baseHeightScale: number;
  readonly heightJitter: number;
  readonly baseShoulderWidthScale: number;
  readonly shoulderJitter: number;
  readonly hoverHeight: number;
  readonly bodyBaseHex: string;
  readonly armorHex: string;
  readonly fallbackAccentHex: string;
  readonly fallbackSecondaryHex: string;
  readonly baseEmissiveIntensity: number;
  readonly titleFa: string;
  readonly titleEn: string;
}

const TWO_PI = Math.PI * 2;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const MIN_HEIGHT_SCALE = 0.72;
const MAX_HEIGHT_SCALE = 1.38;
const MIN_SHOULDER_SCALE = 0.85;
const MAX_SHOULDER_SCALE = 1.35;
const MIN_EMISSIVE_INTENSITY = 0.2;
const MAX_EMISSIVE_INTENSITY = 2.0;
const MIN_WING_FLAP_HZ = 1.2;
const MAX_WING_FLAP_HZ = 2.8;

const TIER_BLUEPRINTS: readonly TierBlueprint[] = [
  {
    formTier: 'primordial_beast',
    tierIndex: 0,
    posturePitchRad: 0.38,
    baseHeightScale: 0.78,
    heightJitter: 0.06,
    baseShoulderWidthScale: 0.9,
    shoulderJitter: 0.05,
    hoverHeight: 0,
    bodyBaseHex: '#785a46',
    armorHex: '#574133',
    fallbackAccentHex: '#d97706',
    fallbackSecondaryHex: '#b45309',
    baseEmissiveIntensity: 0.24,
    titleFa: 'موجود بدوی',
    titleEn: 'Primordial Creature',
  },
  {
    formTier: 'tribal_warrior',
    tierIndex: 1,
    posturePitchRad: 0,
    baseHeightScale: 0.94,
    heightJitter: 0.04,
    baseShoulderWidthScale: 1.0,
    shoulderJitter: 0.03,
    hoverHeight: 0,
    bodyBaseHex: '#8c674d',
    armorHex: '#92400e',
    fallbackAccentHex: '#f59e0b',
    fallbackSecondaryHex: '#fbbf24',
    baseEmissiveIntensity: 0.42,
    titleFa: 'جنگجوی قبیلهای',
    titleEn: 'Tribal Warrior',
  },
  {
    formTier: 'armored_vanguard',
    tierIndex: 2,
    posturePitchRad: 0,
    baseHeightScale: 1.08,
    heightJitter: 0.04,
    baseShoulderWidthScale: 1.14,
    shoulderJitter: 0.03,
    hoverHeight: 0,
    bodyBaseHex: '#475569',
    armorHex: '#94a3b8',
    fallbackAccentHex: '#38bdf8',
    fallbackSecondaryHex: '#7dd3fc',
    baseEmissiveIntensity: 0.74,
    titleFa: 'پیشقراول زرهپوش',
    titleEn: 'Armored Vanguard',
  },
  {
    formTier: 'crystalline_ascendant',
    tierIndex: 3,
    posturePitchRad: 0,
    baseHeightScale: 1.22,
    heightJitter: 0.04,
    baseShoulderWidthScale: 1.22,
    shoulderJitter: 0.03,
    hoverHeight: 0.12,
    bodyBaseHex: '#1e3a5f',
    armorHex: '#67e8f9',
    fallbackAccentHex: '#22d3ee',
    fallbackSecondaryHex: '#a5f3fc',
    baseEmissiveIntensity: 1.2,
    titleFa: 'صعودکرده بلورین',
    titleEn: 'Crystalline Ascendant',
  },
  {
    formTier: 'celestial_sovereign',
    tierIndex: 4,
    posturePitchRad: 0,
    baseHeightScale: 1.34,
    heightJitter: 0.04,
    baseShoulderWidthScale: 1.32,
    shoulderJitter: 0.03,
    hoverHeight: 0.28,
    bodyBaseHex: '#1e1b4b',
    armorHex: '#facc15',
    fallbackAccentHex: '#fde047',
    fallbackSecondaryHex: '#38bdf8',
    baseEmissiveIntensity: 1.65,
    titleFa: 'فرمانروای آسمانی',
    titleEn: 'Celestial Sovereign',
  },
] as const;

const TIER_CLASSIFICATIONS: readonly SpeciesBodyTierClassification[] = [
  { formTier: 'primordial_beast', tierIndex: 0 },
  { formTier: 'tribal_warrior', tierIndex: 1 },
  { formTier: 'armored_vanguard', tierIndex: 2 },
  { formTier: 'crystalline_ascendant', tierIndex: 3 },
  { formTier: 'celestial_sovereign', tierIndex: 4 },
] as const;

function sanitizeNonNegative(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return value;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

function sanitizeHexColor(hex: unknown, fallback: string): string {
  if (typeof hex !== 'string') {
    return fallback;
  }
  const trimmed = hex.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

/**
 * Deterministic signed unit hash in [-1, 1] from an integer-like seed and salt.
 */
function deterministicSignedUnit(seed: number, salt: number): number {
  const safeSeed = Number.isFinite(seed) ? Math.trunc(seed) : 0;
  let h = (Math.imul(safeSeed ^ salt, 0x27d4eb2d) + Math.imul(salt, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) | 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) | 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return (h / 0xffffffff) * 2 - 1;
}

function wrapAngleRad(rad: number): number {
  if (!Number.isFinite(rad)) {
    return 0;
  }
  const wrapped = ((rad % TWO_PI) + TWO_PI) % TWO_PI;
  return normalizeZero(wrapped);
}

/**
 * Sanitizes progression inputs and deterministically classifies a species' 3D physical body tier (0..4).
 */
export function classifySpeciesBodyTier(
  input?: SpeciesBodyTierInput | null,
): SpeciesBodyTierClassification {
  const stage = sanitizeNonNegative(input?.evolutionStage);
  const population = sanitizeNonNegative(input?.population);

  let stageTier = 0;
  if (stage >= 4) {
    stageTier = 4;
  } else if (stage >= 3) {
    stageTier = 3;
  } else if (stage >= 2) {
    stageTier = 2;
  } else if (stage >= 1) {
    stageTier = 1;
  }

  let populationTier = 0;
  if (population >= 250_000) {
    populationTier = 4;
  } else if (population >= 50_000) {
    populationTier = 3;
  } else if (population >= 5_000) {
    populationTier = 2;
  } else if (population >= 500) {
    populationTier = 1;
  }

  const tierIndex = stageTier > populationTier ? stageTier : populationTier;
  return TIER_CLASSIFICATIONS[tierIndex];
}

/**
 * Computes the complete deterministic 3D physical body evolution profile for a species across 5 eras,
 * integrating live Dao visual DNA mutations when an active Dao law is bound.
 */
export function computeSpeciesBodyEvolutionProfile(
  input?: SpeciesBodyEvolutionInput | null,
): SpeciesBodyEvolutionProfile {
  const { tierIndex } = classifySpeciesBodyTier(input);
  const blueprint = TIER_BLUEPRINTS[tierIndex];
  const seed =
    typeof input?.speciesSeed === 'number' && Number.isFinite(input.speciesSeed)
      ? Math.trunc(input.speciesSeed)
      : 0;

  const hasSeedVariation = seed !== 0;
  const heightOffset = hasSeedVariation
    ? deterministicSignedUnit(seed, 0x101 + tierIndex) * blueprint.heightJitter
    : 0;
  const shoulderOffset = hasSeedVariation
    ? deterministicSignedUnit(seed, 0x202 + tierIndex) * blueprint.shoulderJitter
    : 0;

  const heightScale = clamp(
    blueprint.baseHeightScale + heightOffset,
    MIN_HEIGHT_SCALE,
    MAX_HEIGHT_SCALE,
  );
  const shoulderWidthScale = clamp(
    blueprint.baseShoulderWidthScale + shoulderOffset,
    MIN_SHOULDER_SCALE,
    MAX_SHOULDER_SCALE,
  );

  const activeDaoLaw = input?.activeDaoLaw ?? null;
  const hasActiveDao = activeDaoLaw !== null && typeof activeDaoLaw === 'object';
  const visualDna = hasActiveDao ? activeDaoLaw.visualDna : undefined;

  const hasArmorPlates = tierIndex >= 2;
  const hasFloatingWeapon = tierIndex >= 3;
  const hasEnergyWings = tierIndex === 4;
  const hasDaoHaloCrest = tierIndex >= 3 || hasActiveDao;

  const daoAccentHex = sanitizeHexColor(visualDna?.primaryHex, blueprint.fallbackAccentHex);
  const daoSecondaryHex = sanitizeHexColor(visualDna?.secondaryHex, blueprint.fallbackSecondaryHex);

  let emissiveIntensity = blueprint.baseEmissiveIntensity;
  if (hasActiveDao) {
    const rawDaoEmissive =
      typeof visualDna?.emissiveIntensity === 'number' &&
      Number.isFinite(visualDna.emissiveIntensity)
        ? clamp(visualDna.emissiveIntensity, 0, 3)
        : blueprint.baseEmissiveIntensity;
    emissiveIntensity = clamp(
      blueprint.baseEmissiveIntensity * 0.5 + rawDaoEmissive * 0.42 + 0.14,
      MIN_EMISSIVE_INTENSITY,
      MAX_EMISSIVE_INTENSITY,
    );
  } else {
    emissiveIntensity = clamp(emissiveIntensity, MIN_EMISSIVE_INTENSITY, MAX_EMISSIVE_INTENSITY);
  }

  let wingFlapHz = 0;
  if (hasEnergyWings) {
    const seedWingOffset = hasSeedVariation ? deterministicSignedUnit(seed, 0x303) * 0.35 : 0;
    const daoPulseBias =
      hasActiveDao &&
      typeof visualDna?.pulseFrequency === 'number' &&
      Number.isFinite(visualDna.pulseFrequency)
        ? clamp((visualDna.pulseFrequency - 1.2) * 0.25, -0.35, 0.55)
        : 0;
    wingFlapHz = clamp(1.85 + seedWingOffset + daoPulseBias, MIN_WING_FLAP_HZ, MAX_WING_FLAP_HZ);
  }

  return {
    formTier: blueprint.formTier,
    tierIndex: blueprint.tierIndex,
    posturePitchRad: blueprint.posturePitchRad,
    heightScale,
    shoulderWidthScale,
    hoverHeight: blueprint.hoverHeight,
    hasArmorPlates,
    hasFloatingWeapon,
    hasEnergyWings,
    hasDaoHaloCrest,
    bodyBaseHex: blueprint.bodyBaseHex,
    armorHex: blueprint.armorHex,
    daoAccentHex,
    daoSecondaryHex,
    emissiveIntensity,
    wingFlapHz,
    titleFa: blueprint.titleFa,
    titleEn: blueprint.titleEn,
  };
}

/**
 * Evaluates deterministic per-frame procedural body animation parameters for direct use in Three.js `useFrame`.
 * Optionally writes into a caller-owned `out` object to avoid per-frame allocations.
 */
export function evaluateSpeciesBodyAnimation(
  profile: SpeciesBodyEvolutionProfile,
  elapsedSeconds: number,
  out?: SpeciesBodyAnimationState,
): SpeciesBodyAnimationState {
  const t = typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0;
  const safeTier =
    typeof profile?.tierIndex === 'number' && Number.isFinite(profile.tierIndex)
      ? clamp(Math.trunc(profile.tierIndex), 0, 4)
      : 0;
  const safeHover =
    typeof profile?.hoverHeight === 'number' && Number.isFinite(profile.hoverHeight) && profile.hoverHeight > 0
      ? profile.hoverHeight
      : 0;

  const bobFreq = safeHover > 0 ? 1.45 + safeTier * 0.12 : 1.6;
  const bobAmp = safeHover > 0 ? 0.04 + safeTier * 0.01 : 0.015;
  const bobY = normalizeZero(safeHover + Math.sin(t * bobFreq) * bobAmp);

  const breathFreq = 1.9 + safeTier * 0.1;
  const breathAmp = safeTier === 0 ? 0.03 : 0.022;
  const breathScale = 1 + Math.sin(t * breathFreq) * breathAmp;

  const safeWingHz =
    profile?.hasEnergyWings &&
    typeof profile.wingFlapHz === 'number' &&
    Number.isFinite(profile.wingFlapHz) &&
    profile.wingFlapHz > 0
      ? clamp(profile.wingFlapHz, MIN_WING_FLAP_HZ, MAX_WING_FLAP_HZ)
      : 0;
  const wingFlapRad =
    safeWingHz > 0 ? normalizeZero(Math.sin(t * safeWingHz * TWO_PI) * 0.42) : 0;

  const weaponOrbitRad = profile?.hasFloatingWeapon
    ? wrapAngleRad(t * (safeTier >= 4 ? 1.25 : 0.85))
    : 0;

  const crestSpinRad = profile?.hasDaoHaloCrest
    ? wrapAngleRad(t * (0.55 + safeTier * 0.15))
    : 0;

  if (out) {
    out.bobY = bobY;
    out.breathScale = breathScale;
    out.wingFlapRad = wingFlapRad;
    out.weaponOrbitRad = weaponOrbitRad;
    out.crestSpinRad = crestSpinRad;
    return out;
  }

  return {
    bobY,
    breathScale,
    wingFlapRad,
    weaponOrbitRad,
    crestSpinRad,
  };
}
