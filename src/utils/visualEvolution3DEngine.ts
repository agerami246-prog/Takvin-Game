import type { DaoLawDefinition } from './threeThousandDaosEngine';

export type VisualEvolutionTier =
  | 'primordial'
  | 'stone_citadel'
  | 'industrial_nexus'
  | 'crystal_ascension'
  | 'celestial_skycity';

export const VISUAL_EVOLUTION_TIERS: readonly VisualEvolutionTier[] = [
  'primordial',
  'stone_citadel',
  'industrial_nexus',
  'crystal_ascension',
  'celestial_skycity',
] as const;

export const MIN_SETTLEMENT_COUNT = 2;
export const MAX_SETTLEMENT_COUNT = 10;

export interface SettlementAnchor3D {
  id: string;
  latDeg: number;
  lonDeg: number;
  scale: number;
  isCapital: boolean;
  floatingAltitude: number;
}

export interface VisualEvolution3DProfile {
  tier: VisualEvolutionTier;
  tierIndex: number;
  settlementCount: number;
  spireHeightScale: number;
  hasEnergyConduits: boolean;
  hasFloatingSkyCities: boolean;
  primaryStructureHex: string;
  beaconGlowHex: string;
  beaconIntensity: number;
  anchors: SettlementAnchor3D[];
}

export interface VisualEvolutionClassificationInput {
  evolutionStage?: number;
  population?: number;
  currentYear?: number;
}

export interface ComputeVisualEvolution3DProfileInput extends VisualEvolutionClassificationInput {
  activeLaws?: DaoLawDefinition[];
}

const GOLDEN_ANGLE_DEG = 137.50776405003785;
const HEX_6_REGEX = /^#[0-9a-fA-F]{6}$/;

const TIER_PRIMARY_STRUCTURE_HEX: Record<VisualEvolutionTier, string> = {
  primordial: '#92400e',
  stone_citadel: '#94a3b8',
  industrial_nexus: '#64748b',
  crystal_ascension: '#38bdf8',
  celestial_skycity: '#e2e8f0',
};

const TIER_DEFAULT_BEACON_HEX: Record<VisualEvolutionTier, string> = {
  primordial: '#f97316',
  stone_citadel: '#f59e0b',
  industrial_nexus: '#0ea5e9',
  crystal_ascension: '#22d3ee',
  celestial_skycity: '#fde047',
};

const TIER_BASE_SPIRE_SCALE: Record<VisualEvolutionTier, number> = {
  primordial: 0.55,
  stone_citadel: 0.9,
  industrial_nexus: 1.3,
  crystal_ascension: 1.75,
  celestial_skycity: 2.1,
};

function sanitizeNonNegative(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, value);
}

function clampFinite(value: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, value));
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function deterministicUnit(seed: number, salt: number): number {
  const safeSeed = Number.isFinite(seed) ? Math.floor(seed) : 44;
  let x =
    (Math.imul(safeSeed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 19, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 0xffffffff;
}

function normalizeHex(candidate: unknown, fallback: string): string {
  if (typeof candidate === 'string' && HEX_6_REGEX.test(candidate.trim())) {
    return candidate.trim().toLowerCase();
  }
  return fallback;
}

/**
 * Pure, deterministic classification of a civilization's 3D visual architecture tier
 * based on evolutionStage, population, and currentYear milestones.
 */
export function classifyVisualEvolutionTier(
  input?: VisualEvolutionClassificationInput | null,
): { tier: VisualEvolutionTier; tierIndex: number } {
  const safeInput = input && typeof input === 'object' ? input : {};
  const stage = sanitizeNonNegative(safeInput.evolutionStage, 0);
  const population = sanitizeNonNegative(safeInput.population, 0);
  const year = sanitizeNonNegative(safeInput.currentYear, 0);

  let stageTierIndex = 0;
  if (stage >= 5) {
    stageTierIndex = 4;
  } else if (stage >= 4) {
    stageTierIndex = 3;
  } else if (stage >= 3) {
    stageTierIndex = 2;
  } else if (stage >= 2) {
    stageTierIndex = 1;
  }

  let popTierIndex = 0;
  if (population >= 5000) {
    popTierIndex = 4;
  } else if (population >= 1500) {
    popTierIndex = 3;
  } else if (population >= 500) {
    popTierIndex = 2;
  } else if (population >= 120) {
    popTierIndex = 1;
  }

  let yearTierIndex = 0;
  if (year >= 2000) {
    yearTierIndex = 4;
  } else if (year >= 800) {
    yearTierIndex = 3;
  } else if (year >= 300) {
    yearTierIndex = 2;
  } else if (year >= 80) {
    yearTierIndex = 1;
  }

  const tierIndex = clampFinite(
    Math.max(stageTierIndex, popTierIndex, yearTierIndex),
    0,
    VISUAL_EVOLUTION_TIERS.length - 1,
  );

  return {
    tier: VISUAL_EVOLUTION_TIERS[tierIndex],
    tierIndex,
  };
}

/**
 * Deterministically generates well-spaced 3D settlement coordinates across the planet sphere
 * using a golden-angle spiral so settlements never clump together.
 */
export function generateSettlementAnchors(
  count: number,
  tier: VisualEvolutionTier,
  seed = 44,
): SettlementAnchor3D[] {
  const rawCount = typeof count === 'number' && Number.isFinite(count) ? Math.floor(count) : 2;
  const safeCount = clampFinite(rawCount, MIN_SETTLEMENT_COUNT, MAX_SETTLEMENT_COUNT);
  const safeTier: VisualEvolutionTier = VISUAL_EVOLUTION_TIERS.includes(tier)
    ? tier
    : 'primordial';
  const tierIdx = VISUAL_EVOLUTION_TIERS.indexOf(safeTier);
  const safeSeed = typeof seed === 'number' && Number.isFinite(seed) ? Math.floor(seed) : 44;

  const anchors: SettlementAnchor3D[] = [];
  const baseLonOffset = deterministicUnit(safeSeed, 1) * 360;

  for (let i = 0; i < safeCount; i += 1) {
    const isCapital = i === 0;
    const t = safeCount > 1 ? i / (safeCount - 1) : 0.5;

    // Distribute latitude evenly across [-46, 46] with subtle deterministic jitter
    const baseLat = isCapital ? 12 : -44 + t * 88;
    const latJitter = (deterministicUnit(safeSeed, i * 7 + 3) - 0.5) * 10;
    const latDeg = roundTo(clampFinite(baseLat + latJitter, -55, 55), 2);

    // Golden-angle longitude distribution guarantees wide angular separation
    const rawLon = (baseLonOffset + i * GOLDEN_ANGLE_DEG) % 360;
    const normalizedLon = ((rawLon + 540) % 360) - 180;
    const lonDeg = roundTo(clampFinite(normalizedLon, -180, 180), 2);

    const tierScaleBoost = tierIdx * 0.1;
    const rawScale = isCapital
      ? 1.25 + tierScaleBoost + deterministicUnit(safeSeed, i * 11 + 5) * 0.12
      : 0.72 + tierScaleBoost * 0.8 + deterministicUnit(safeSeed, i * 11 + 5) * 0.25;
    const scale = roundTo(clampFinite(rawScale, 0.6, 1.8), 2);

    const floatingAltitude =
      safeTier === 'celestial_skycity'
        ? roundTo(
            clampFinite(
              isCapital
                ? 0.22
                : 0.14 + deterministicUnit(safeSeed, i * 13 + 9) * 0.1,
              0.14,
              0.24,
            ),
            3,
          )
        : 0;

    anchors.push({
      id: isCapital ? 'settlement_capital_0' : `settlement_node_${i}`,
      latDeg,
      lonDeg,
      scale,
      isCapital,
      floatingAltitude,
    });
  }

  return anchors;
}

/**
 * Computes the complete 3D visual civilization & architecture profile for Planet3D,
 * combining evolution stage, population, and active Dao law visual DNA.
 */
export function computeVisualEvolution3DProfile(
  input?: ComputeVisualEvolution3DProfileInput | null,
): VisualEvolution3DProfile {
  const safeInput = input && typeof input === 'object' ? input : {};
  const { tier, tierIndex } = classifyVisualEvolutionTier(safeInput);
  const safePop = sanitizeNonNegative(safeInput.population, 0);

  const baseCount = 2 + tierIndex * 2;
  const popExtra = Math.min(2, Math.floor(safePop / 600));
  const settlementCount = clampFinite(
    baseCount + popExtra,
    MIN_SETTLEMENT_COUNT,
    MAX_SETTLEMENT_COUNT,
  );

  const baseSpire = TIER_BASE_SPIRE_SCALE[tier];
  const popSpireBonus = Math.min(0.1, (safePop / 10000) * 0.1);
  const spireHeightScale = roundTo(clampFinite(baseSpire + popSpireBonus, 0.4, 2.2), 2);

  const hasEnergyConduits = tier === 'crystal_ascension' || tier === 'celestial_skycity';
  const hasFloatingSkyCities = tier === 'celestial_skycity';
  const primaryStructureHex = TIER_PRIMARY_STRUCTURE_HEX[tier];

  const validActiveLaws = Array.isArray(safeInput.activeLaws)
    ? safeInput.activeLaws.filter((law) => Boolean(law && typeof law === 'object' && law.visualDna))
    : [];
  const dominantLaw = validActiveLaws[0] ?? null;

  const beaconGlowHex = dominantLaw
    ? normalizeHex(dominantLaw.visualDna.primaryHex, TIER_DEFAULT_BEACON_HEX[tier])
    : TIER_DEFAULT_BEACON_HEX[tier];

  const baseBeaconIntensity = 0.65 + tierIndex * 0.3;
  const lawEmissive =
    dominantLaw &&
    typeof dominantLaw.visualDna.emissiveIntensity === 'number' &&
    Number.isFinite(dominantLaw.visualDna.emissiveIntensity)
      ? dominantLaw.visualDna.emissiveIntensity * 0.85
      : baseBeaconIntensity;
  const beaconIntensity = roundTo(
    clampFinite(Math.max(baseBeaconIntensity, lawEmissive), 0.4, 2.2),
    2,
  );

  const anchors = generateSettlementAnchors(settlementCount, tier, 44);

  return {
    tier,
    tierIndex,
    settlementCount,
    spireHeightScale,
    hasEnergyConduits,
    hasFloatingSkyCities,
    primaryStructureHex,
    beaconGlowHex,
    beaconIntensity,
    anchors,
  };
}
