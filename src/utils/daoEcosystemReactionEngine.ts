import type {
  DaoLawDefinition,
  SupremeDaoPillarId,
} from './threeThousandDaosEngine';

export type CitizenReactionMood =
  | 'pilgrimage'
  | 'festival'
  | 'reverence'
  | 'caution'
  | 'tranquil';

export type EcosystemSwarmKind =
  | 'emerald_fireflies'
  | 'chronos_motes'
  | 'spirit_wisps'
  | 'ember_flocks'
  | 'storm_drifters'
  | 'astral_butterflies';

export interface PilgrimAgentSeed {
  id: number;
  orbitAngleOffset: number;
  latBandDeg: number;
  speedMultiplier: number;
  altitudeOffset: number;
}

export interface DaoEcosystemReactionProfile {
  mood: CitizenReactionMood;
  swarmKind: EcosystemSwarmKind;
  pilgrimCount: number;
  swarmCount: number;
  convergeTowardCapital: boolean;
  pilgrimSpeed: number;
  swarmSpeed: number;
  pilgrimHex: string;
  swarmHex: string;
  templeLanternPulseHz: number;
  pilgrimSeeds: PilgrimAgentSeed[];
  swarmSeeds: PilgrimAgentSeed[];
}

export interface ComputeDaoEcosystemReactionProfileInput {
  population?: number;
  activeLaws?: DaoLawDefinition[];
  heroAvatarLaw?: DaoLawDefinition | null;
}

export const MIN_PILGRIM_COUNT = 8;
export const MAX_PILGRIM_COUNT = 48;
export const MIN_SWARM_COUNT = 12;
export const MAX_SWARM_COUNT = 48;

export const DEFAULT_PILGRIM_HEX = '#fbbf24';
export const DEFAULT_SWARM_HEX = '#34d399';
export const CAPITAL_LATITUDE_DEG = 12;

const HEX_6_REGEX = /^#[0-9a-fA-F]{6}$/;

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

function clampFinite(value: number, min: number, max: number, fallback = min): number {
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

function sanitizePopulation(population: unknown): number {
  if (typeof population !== 'number' || !Number.isFinite(population)) {
    return 0;
  }
  return Math.max(0, Math.floor(population));
}

function normalizeHex(candidate: unknown, fallback: string): string {
  if (typeof candidate === 'string' && HEX_6_REGEX.test(candidate.trim())) {
    return candidate.trim().toLowerCase();
  }
  return fallback;
}

function deterministicUnit(seed: number, salt: number): number {
  const safeSeed = Number.isFinite(seed) ? Math.floor(seed) : 47;
  let x =
    (Math.imul(safeSeed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 31, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 0xffffffff;
}

function isValidPillar(candidate: unknown): candidate is SupremeDaoPillarId {
  return (
    typeof candidate === 'string' && VALID_PILLARS.has(candidate as SupremeDaoPillarId)
  );
}

/**
 * Classifies how citizens on the planet surface react to the dominant Dao pillar
 * and the presence of a Living Hero Avatar.
 */
export function classifyCitizenReactionMood(
  dominantPillar: SupremeDaoPillarId | null,
  hasHeroAvatar: boolean,
): CitizenReactionMood {
  const validPillar = isValidPillar(dominantPillar) ? dominantPillar : null;
  const avatarActive = Boolean(hasHeroAvatar);

  if (avatarActive) {
    if (
      validPillar === 'death' ||
      validPillar === 'chaos' ||
      validPillar === 'lightning'
    ) {
      return 'caution';
    }
    return 'pilgrimage';
  }

  switch (validPillar) {
    case 'life':
    case 'fate':
      return 'pilgrimage';
    case 'flame':
    case 'soul':
    case 'karma':
      return 'festival';
    case 'time':
    case 'space':
    case 'sword':
    case 'gravity':
      return 'reverence';
    case 'death':
    case 'chaos':
    case 'lightning':
      return 'caution';
    default:
      return 'tranquil';
  }
}

/**
 * Maps each of the 12 Supreme Dao pillars to one of 6 living ecosystem swarm archetypes.
 */
export function resolveEcosystemSwarmKind(
  dominantPillar: SupremeDaoPillarId | null,
): EcosystemSwarmKind {
  const validPillar = isValidPillar(dominantPillar) ? dominantPillar : null;

  switch (validPillar) {
    case 'life':
    case 'fate':
      return 'emerald_fireflies';
    case 'time':
    case 'gravity':
      return 'chronos_motes';
    case 'soul':
    case 'death':
      return 'spirit_wisps';
    case 'flame':
    case 'karma':
      return 'ember_flocks';
    case 'lightning':
    case 'chaos':
      return 'storm_drifters';
    case 'space':
    case 'sword':
    default:
      return 'astral_butterflies';
  }
}

function buildDeterministicAgentSeeds(
  count: number,
  seedOffset: number,
  minAltitude: number,
  maxAltitude: number,
): PilgrimAgentSeed[] {
  const safeCount = Math.max(0, Math.floor(count));
  const seeds: PilgrimAgentSeed[] = [];

  for (let i = 0; i < safeCount; i += 1) {
    const baseSeed = seedOffset + i * 17;
    const angleUnit = (i + deterministicUnit(baseSeed, 1) * 0.65) / Math.max(1, safeCount);
    const orbitAngleOffset = roundTo(
      clampFinite(angleUnit * Math.PI * 2, 0, Math.PI * 2, 0),
      4,
    );

    const rawLat = -50 + deterministicUnit(baseSeed, 2) * 100;
    const latBandDeg = roundTo(clampFinite(rawLat, -50, 50, 0), 2);

    const rawSpeedMult = 0.6 + deterministicUnit(baseSeed, 3) * 0.9;
    const speedMultiplier = roundTo(clampFinite(rawSpeedMult, 0.6, 1.5, 1), 3);

    const rawAlt =
      minAltitude + deterministicUnit(baseSeed, 4) * (maxAltitude - minAltitude);
    const altitudeOffset = roundTo(clampFinite(rawAlt, 0.015, 0.045, 0.025), 4);

    seeds.push({
      id: i,
      orbitAngleOffset,
      latBandDeg,
      speedMultiplier,
      altitudeOffset,
    });
  }

  return seeds;
}

/**
 * Computes the complete, deterministic Dao ecosystem and citizen reaction profile
 * for Planet3D given population, active Dao laws, and hero avatar status.
 */
export function computeDaoEcosystemReactionProfile(
  input?: ComputeDaoEcosystemReactionProfileInput | null,
): DaoEcosystemReactionProfile {
  const safeInput = input && typeof input === 'object' ? input : {};
  const safePop = sanitizePopulation(safeInput.population);

  const validActiveLaws = Array.isArray(safeInput.activeLaws)
    ? safeInput.activeLaws.filter(
        (law): law is DaoLawDefinition =>
          Boolean(law && typeof law === 'object' && law.visualDna),
      )
    : [];

  const validAvatarLaw =
    safeInput.heroAvatarLaw &&
    typeof safeInput.heroAvatarLaw === 'object' &&
    safeInput.heroAvatarLaw.visualDna
      ? safeInput.heroAvatarLaw
      : null;

  const primaryLaw = validActiveLaws[0] ?? validAvatarLaw ?? null;
  const dominantPillar: SupremeDaoPillarId | null =
    validActiveLaws[0] && isValidPillar(validActiveLaws[0].primaryPillar)
      ? validActiveLaws[0].primaryPillar
      : validAvatarLaw && isValidPillar(validAvatarLaw.primaryPillar)
        ? validAvatarLaw.primaryPillar
        : null;

  const hasHeroAvatar = Boolean(validAvatarLaw);
  const mood = classifyCitizenReactionMood(dominantPillar, hasHeroAvatar);
  const swarmKind = resolveEcosystemSwarmKind(dominantPillar);

  const rawPilgrimCount = MIN_PILGRIM_COUNT + Math.floor(safePop / 120);
  const pilgrimCount = clampFinite(
    rawPilgrimCount,
    MIN_PILGRIM_COUNT,
    MAX_PILGRIM_COUNT,
    MIN_PILGRIM_COUNT,
  );

  const activeLawSwarmBonus = validActiveLaws.length * 4 + (hasHeroAvatar ? 6 : 0);
  const rawSwarmCount =
    MIN_SWARM_COUNT + Math.floor(safePop / 180) + activeLawSwarmBonus;
  const swarmCount = clampFinite(
    rawSwarmCount,
    MIN_SWARM_COUNT,
    MAX_SWARM_COUNT,
    MIN_SWARM_COUNT,
  );

  const convergeTowardCapital = mood === 'pilgrimage' || hasHeroAvatar;

  const moodPilgrimBaseSpeed: Record<CitizenReactionMood, number> = {
    pilgrimage: 1.05,
    festival: 1.35,
    reverence: 0.72,
    caution: 1.48,
    tranquil: 0.65,
  };

  const lawTimeScale =
    primaryLaw &&
    typeof primaryLaw.visualDna.timeScaleEffect === 'number' &&
    Number.isFinite(primaryLaw.visualDna.timeScaleEffect)
      ? clampFinite(primaryLaw.visualDna.timeScaleEffect, 0.35, 2.0, 1.0)
      : 1.0;

  const pilgrimSpeed = roundTo(
    clampFinite(moodPilgrimBaseSpeed[mood] * lawTimeScale, 0.25, 2.2, 0.65),
    2,
  );

  const swarmBaseSpeed: Record<EcosystemSwarmKind, number> = {
    emerald_fireflies: 0.85,
    chronos_motes: 0.75,
    spirit_wisps: 0.68,
    ember_flocks: 1.4,
    storm_drifters: 1.75,
    astral_butterflies: 1.05,
  };

  const swarmSpeed = roundTo(
    clampFinite(swarmBaseSpeed[swarmKind] * (0.5 + lawTimeScale * 0.5), 0.3, 2.4, 0.85),
    2,
  );

  const pilgrimHex = validActiveLaws[0]
    ? normalizeHex(validActiveLaws[0].visualDna.primaryHex, DEFAULT_PILGRIM_HEX)
    : validAvatarLaw
      ? normalizeHex(validAvatarLaw.visualDna.primaryHex, DEFAULT_PILGRIM_HEX)
      : DEFAULT_PILGRIM_HEX;

  const swarmHex = validActiveLaws[0]
    ? normalizeHex(validActiveLaws[0].visualDna.secondaryHex, DEFAULT_SWARM_HEX)
    : validAvatarLaw
      ? normalizeHex(validAvatarLaw.visualDna.secondaryHex, DEFAULT_SWARM_HEX)
      : DEFAULT_SWARM_HEX;

  const moodPulseBase: Record<CitizenReactionMood, number> = {
    pilgrimage: 1.6,
    festival: 2.3,
    reverence: 1.1,
    caution: 2.8,
    tranquil: 0.85,
  };

  const lawPulseFreq =
    primaryLaw &&
    typeof primaryLaw.visualDna.pulseFrequency === 'number' &&
    Number.isFinite(primaryLaw.visualDna.pulseFrequency)
      ? clampFinite(primaryLaw.visualDna.pulseFrequency, 0.5, 4.0, 1.2)
      : moodPulseBase[mood];

  const templeLanternPulseHz = roundTo(
    clampFinite((moodPulseBase[mood] + lawPulseFreq) * 0.5, 0.6, 3.5, 1.0),
    2,
  );

  const seedSalt = primaryLaw ? primaryLaw.id * 13 : 101;
  const pilgrimSeeds = buildDeterministicAgentSeeds(
    pilgrimCount,
    seedSalt + 1000,
    0.015,
    0.028,
  );
  const swarmSeeds = buildDeterministicAgentSeeds(
    swarmCount,
    seedSalt + 5000,
    0.024,
    0.045,
  );

  return {
    mood,
    swarmKind,
    pilgrimCount,
    swarmCount,
    convergeTowardCapital,
    pilgrimSpeed,
    swarmSpeed,
    pilgrimHex,
    swarmHex,
    templeLanternPulseHz,
    pilgrimSeeds,
    swarmSeeds,
  };
}

/**
 * Evaluates a pilgrim caravan or ecosystem swarm mote's exact 3D spherical position
 * hugging the planet surface at `planetRadius * (1 + seed.altitudeOffset)`.
 */
export function evaluateSurfaceAgentPosition(
  seed: PilgrimAgentSeed,
  elapsedSeconds: number,
  speed: number,
  convergeTowardCapital: boolean,
  planetRadius: number,
): { x: number; y: number; z: number; scalePulse: number } {
  const safeId =
    seed && typeof seed.id === 'number' && Number.isFinite(seed.id) ? seed.id : 0;
  const safeOrbitOffset =
    seed &&
    typeof seed.orbitAngleOffset === 'number' &&
    Number.isFinite(seed.orbitAngleOffset)
      ? seed.orbitAngleOffset
      : 0;
  const safeLatBand =
    seed && typeof seed.latBandDeg === 'number' && Number.isFinite(seed.latBandDeg)
      ? clampFinite(seed.latBandDeg, -50, 50, 0)
      : 0;
  const safeSpeedMult =
    seed &&
    typeof seed.speedMultiplier === 'number' &&
    Number.isFinite(seed.speedMultiplier)
      ? clampFinite(seed.speedMultiplier, 0.6, 1.5, 1)
      : 1;
  const safeAltitude =
    seed &&
    typeof seed.altitudeOffset === 'number' &&
    Number.isFinite(seed.altitudeOffset)
      ? clampFinite(seed.altitudeOffset, 0.015, 0.045, 0.02)
      : 0.02;

  const safeElapsed =
    typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds)
      ? elapsedSeconds
      : 0;
  const safeSpeed = clampFinite(speed, 0, 5, 0.65);
  const safePlanetRadius = clampFinite(planetRadius, 0.5, 10000, 10);

  const angularVelocity = safeSpeed * safeSpeedMult * 0.35;
  const lonRad = safeOrbitOffset + safeElapsed * angularVelocity;

  const effectiveLatDeg = convergeTowardCapital
    ? safeLatBand + (CAPITAL_LATITUDE_DEG - safeLatBand) * 0.58 + Math.sin(lonRad * 2) * 3.5
    : safeLatBand + Math.sin(lonRad * 1.5 + safeId * 0.7) * 4.2;

  const latRad = (clampFinite(effectiveLatDeg, -75, 75, 0) * Math.PI) / 180;
  const radialDistance = safePlanetRadius * (1 + safeAltitude);
  const cosLat = Math.cos(latRad);

  const x = radialDistance * cosLat * Math.cos(lonRad);
  const y = radialDistance * Math.sin(latRad);
  const z = radialDistance * cosLat * Math.sin(lonRad);

  const rawPulse =
    1.05 + Math.sin(safeElapsed * 2.4 + safeId * 0.85 + safeOrbitOffset) * 0.3;
  const scalePulse = roundTo(clampFinite(rawPulse, 0.75, 1.35, 1.0), 4);

  return {
    x: Object.is(x, -0) ? 0 : x,
    y: Object.is(y, -0) ? 0 : y,
    z: Object.is(z, -0) ? 0 : z,
    scalePulse,
  };
}
