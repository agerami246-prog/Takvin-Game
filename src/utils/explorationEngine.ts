/**
 * Pure Space Exploration & Discovery Engine (Phase 6 · Module 6.4a).
 *
 * Pure, deterministic, side-effect-free simulation module for deep-space
 * expedition success estimation, seeded mission resolution, planet discovery,
 * independent civilization contact, cosmic hazard hull-damage mitigation,
 * and exploration log aggregation.
 */

import {
  calculateFleetStats,
  type FleetState,
} from './fleetEngine';
import {
  type ShipStatus,
  type SpaceshipState,
} from './spaceshipEngine';
import {
  computeCompanionBonuses,
  type TamedCompanionRecord,
} from './heroCompanionTamingEngine';

export type ExplorationSectorRisk = 'low' | 'medium' | 'high' | 'extreme';

export const EXPLORATION_SECTOR_RISKS: readonly ExplorationSectorRisk[] = [
  'low',
  'medium',
  'high',
  'extreme',
] as const;

export type DiscoveryType =
  | 'habitable_planet'
  | 'resource_anomaly'
  | 'ancient_relic'
  | 'independent_civilization'
  | 'cosmic_hazard';

export const DISCOVERY_TYPES: readonly DiscoveryType[] = [
  'habitable_planet',
  'resource_anomaly',
  'ancient_relic',
  'independent_civilization',
  'cosmic_hazard',
] as const;

export type CivilizationDisposition = 'friendly' | 'neutral' | 'hostile';

export interface DiscoveredPlanet {
  id: string;
  name: string;
  biome: string;
  distance: number;
  richness: number;
  hazardLevel: number;
  colonized: boolean;
}

export interface CivilizationContact {
  nameFa: string;
  disposition: CivilizationDisposition;
  techTier: number;
}

export interface ExplorationRewards {
  food: number;
  materials: number;
  energy: number;
  gold: number;
  knowledge: number;
}

export interface ExplorationOutcome {
  id: string;
  fleetId: string;
  sectorRisk: ExplorationSectorRisk;
  discoveryType: DiscoveryType;
  titleFa: string;
  summaryFa: string;
  rewards: ExplorationRewards;
  hullDamageRatio: number;
  discoveredPlanet?: DiscoveredPlanet;
  civilizationContact?: CivilizationContact;
}

export interface ExplorationMissionResult {
  outcome: ExplorationOutcome;
  updatedShips: SpaceshipState[];
  successRate: number;
}

export interface ExplorationLogSummary {
  totalDiscoveries: number;
  planetsFound: number;
  civilizationsContacted: number;
  hazardsEncountered: number;
  ancientRelicsFound: number;
  resourceAnomaliesFound: number;
  totalRewards: ExplorationRewards;
  averageHullDamageRatio: number;
}

export interface SectorRiskProfile {
  risk: ExplorationSectorRisk;
  requiredPower: number;
  baseDifficulty: number;
  rewardMultiplier: number;
  baseDamageRatio: number;
  hazardWeight: number;
  distanceRange: readonly [number, number];
  richnessRange: readonly [number, number];
  hazardLevelRange: readonly [number, number];
  techTierRange: readonly [number, number];
}

export const EXPLORATION_ENGINE_CONFIG = {
  minSuccessRate: 0.15,
  maxSuccessRate: 0.98,
  maxHullDamageRatio: 0.6,
  maxShipCountBonus: 0.16,
  perExtraShipBonus: 0.04,
} as const;

export const EXPLORATION_RISK_PROFILES: Readonly<
  Record<ExplorationSectorRisk, SectorRiskProfile>
> = {
  low: {
    risk: 'low',
    requiredPower: 120,
    baseDifficulty: 0.12,
    rewardMultiplier: 1.0,
    baseDamageRatio: 0.12,
    hazardWeight: 0.14,
    distanceRange: [20, 45],
    richnessRange: [25, 55],
    hazardLevelRange: [10, 30],
    techTierRange: [1, 2],
  },
  medium: {
    risk: 'medium',
    requiredPower: 320,
    baseDifficulty: 0.28,
    rewardMultiplier: 1.75,
    baseDamageRatio: 0.24,
    hazardWeight: 0.22,
    distanceRange: [45, 85],
    richnessRange: [45, 75],
    hazardLevelRange: [30, 55],
    techTierRange: [2, 3],
  },
  high: {
    risk: 'high',
    requiredPower: 700,
    baseDifficulty: 0.48,
    rewardMultiplier: 2.8,
    baseDamageRatio: 0.4,
    hazardWeight: 0.32,
    distanceRange: [85, 140],
    richnessRange: [65, 92],
    hazardLevelRange: [55, 80],
    techTierRange: [3, 4],
  },
  extreme: {
    risk: 'extreme',
    requiredPower: 1400,
    baseDifficulty: 0.68,
    rewardMultiplier: 4.5,
    baseDamageRatio: 0.58,
    hazardWeight: 0.42,
    distanceRange: [140, 220],
    richnessRange: [80, 100],
    hazardLevelRange: [75, 100],
    techTierRange: [4, 5],
  },
};

const PLANET_BIOMES: readonly { id: string; labelFa: string }[] = [
  { id: 'temperate', labelFa: 'معتدل' },
  { id: 'forest', labelFa: 'جنگلی' },
  { id: 'ocean', labelFa: 'اقیانوسی' },
  { id: 'polar', labelFa: 'قطبی' },
  { id: 'volcanic', labelFa: 'آتشفشانی' },
  { id: 'desert', labelFa: 'بیابانی' },
  { id: 'mountain', labelFa: 'کوهستانی' },
  { id: 'exotic', labelFa: 'شگفت‌انگیز' },
] as const;

const PLANET_NAME_PREFIXES: readonly string[] = [
  'آریا',
  'سپهر',
  'زرین‌دشت',
  'تاراکس',
  'نوید',
  'آذرخش',
  'زمرد',
  'کیهان‌شهر',
  'مهرگان',
  'سروش',
  'پارسای',
  'اخترآباد',
] as const;

const RESOURCE_ANOMALY_TITLES_FA: readonly string[] = [
  'ناهنجاری معدنی درخشان',
  'کمربند سیارکی غنی',
  'توده پلاسمای متراکم',
  'سحابی کریستالی نادر',
] as const;

const ANCIENT_RELIC_TITLES_FA: readonly string[] = [
  'بقایای سازه باستانی',
  'بایگانی کوانتومی کهن',
  'معبد مداری فراموش‌شده',
  'تک‌سنگ ستاره‌ای',
] as const;

const COSMIC_HAZARD_TITLES_FA: readonly string[] = [
  'توفان تابش خورشیدی',
  'میدان گرانشی ناپایدار',
  'بارش شهاب‌سنگ‌های فلزی',
  'اختلال فضای‌زمانی',
] as const;

const CIVILIZATION_NAMES_FA: readonly string[] = [
  'اتحادیه ستاره‌نشینان وگا',
  'شورای خردمندان سروش',
  'پادشاهی کریستالی آرکتورس',
  'ناوگان آزادگان کرانه دور',
  'فدراسیون مهندسان سپهر',
  'قبیله آتشین سحابی سرخ',
  'امپراتوری بازرگانان طلایی',
  'نگهبانان گنبد نیلگون',
] as const;

const BASE_REWARDS_BY_DISCOVERY: Readonly<
  Record<Exclude<DiscoveryType, 'independent_civilization'>, ExplorationRewards>
> = {
  habitable_planet: {
    food: 80,
    materials: 60,
    energy: 30,
    gold: 40,
    knowledge: 75,
  },
  resource_anomaly: {
    food: 25,
    materials: 140,
    energy: 120,
    gold: 85,
    knowledge: 45,
  },
  ancient_relic: {
    food: 0,
    materials: 45,
    energy: 70,
    gold: 130,
    knowledge: 160,
  },
  cosmic_hazard: {
    food: 0,
    materials: 20,
    energy: 30,
    gold: 0,
    knowledge: 55,
  },
};

const BASE_REWARDS_BY_DISPOSITION: Readonly<
  Record<CivilizationDisposition, ExplorationRewards>
> = {
  friendly: {
    food: 70,
    materials: 70,
    energy: 50,
    gold: 120,
    knowledge: 110,
  },
  neutral: {
    food: 30,
    materials: 45,
    energy: 35,
    gold: 80,
    knowledge: 70,
  },
  hostile: {
    food: 0,
    materials: 35,
    energy: 25,
    gold: 50,
    knowledge: 40,
  },
};

function toSafeFinite(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
}

function toSafeNonNegative(value: unknown, fallback = 0): number {
  return Math.max(0, toSafeFinite(value, fallback));
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(toSafeFinite(value, 0) * factor) / factor;
}

function isValidSectorRisk(value: unknown): value is ExplorationSectorRisk {
  return (
    typeof value === 'string' &&
    (EXPLORATION_SECTOR_RISKS as readonly string[]).includes(value)
  );
}

function sanitizeSectorRisk(risk: ExplorationSectorRisk): ExplorationSectorRisk {
  return isValidSectorRisk(risk) ? risk : 'medium';
}

function createEmptyRewards(): ExplorationRewards {
  return {
    food: 0,
    materials: 0,
    energy: 0,
    gold: 0,
    knowledge: 0,
  };
}

function normalizeSeed(seed: number): number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return 0x9e3779b9;
  }
  const intPart = Math.trunc(seed) | 0;
  const fracPart = Math.round((seed - Math.trunc(seed)) * 1_000_000) | 0;
  let mixed =
    (intPart ^ Math.imul(fracPart, 0x27d4eb2d) ^ (seed < 0 ? 0x5bf03635 : 0)) >>>
    0;
  if (mixed === 0) {
    mixed = 0x6d2b79f5;
  }
  return mixed;
}

/**
 * Mulberry32 deterministic PRNG returning values in `[0, 1)`.
 */
function createSeededRng(seed: number): () => number {
  let state = normalizeSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickFrom<T>(items: readonly T[], rng: () => number): T {
  const index = Math.min(
    items.length - 1,
    Math.max(0, Math.floor(rng() * items.length)),
  );
  return items[index];
}

function randomIntInclusive(
  min: number,
  max: number,
  rng: () => number,
): number {
  const safeMin = Math.floor(Math.min(min, max));
  const safeMax = Math.floor(Math.max(min, max));
  return safeMin + Math.floor(rng() * (safeMax - safeMin + 1));
}

function cloneShipSafe(ship: SpaceshipState): SpaceshipState {
  return {
    ...ship,
    components: { ...ship.components },
  };
}

function resolveParticipatingShipIds(fleet: FleetState): Set<string> {
  const ids = new Set<string>();
  if (!fleet || !Array.isArray(fleet.shipIds)) {
    return ids;
  }
  for (const id of fleet.shipIds) {
    if (typeof id === 'string' && id.trim().length > 0) {
      ids.add(id.trim());
    }
  }
  return ids;
}

function resolveParticipatingShips(
  fleet: FleetState,
  allShips: readonly SpaceshipState[],
): SpaceshipState[] {
  if (!Array.isArray(allShips)) {
    return [];
  }
  const idSet = resolveParticipatingShipIds(fleet);
  if (idSet.size === 0) {
    return [];
  }
  const matched: SpaceshipState[] = [];
  for (const ship of allShips) {
    if (ship && typeof ship.id === 'string' && idSet.has(ship.id.trim())) {
      matched.push(ship);
    }
  }
  return matched;
}

function calculateFleetMitigation(
  totalCombatPower: number,
  participatingShips: readonly SpaceshipState[],
  profile: SectorRiskProfile,
): number {
  if (participatingShips.length === 0) {
    return 0;
  }
  let armorSum = 0;
  for (const ship of participatingShips) {
    armorSum += toSafeNonNegative(ship.armorRating, 0);
  }
  const avgArmor = armorSum / participatingShips.length;
  const safePower = toSafeNonNegative(totalCombatPower, 0);

  const powerMitigation = clamp(
    safePower / (safePower + profile.requiredPower * 1.25),
    0,
    0.55,
  );
  const armorMitigation = clamp(avgArmor / (avgArmor + 80), 0, 0.35);

  return clamp(powerMitigation * 0.65 + armorMitigation * 0.55, 0, 0.75);
}

function scaleRewards(
  base: ExplorationRewards,
  multiplier: number,
  variance: number,
): ExplorationRewards {
  const scale = toSafeNonNegative(multiplier, 1) * clamp(variance, 0.5, 1.5);
  return {
    food: Math.max(0, Math.round(toSafeNonNegative(base.food, 0) * scale)),
    materials: Math.max(
      0,
      Math.round(toSafeNonNegative(base.materials, 0) * scale),
    ),
    energy: Math.max(0, Math.round(toSafeNonNegative(base.energy, 0) * scale)),
    gold: Math.max(0, Math.round(toSafeNonNegative(base.gold, 0) * scale)),
    knowledge: Math.max(
      0,
      Math.round(toSafeNonNegative(base.knowledge, 0) * scale),
    ),
  };
}

function selectDiscoveryType(
  profile: SectorRiskProfile,
  successRate: number,
  roll: number,
): DiscoveryType {
  const hazardProb = clamp(
    profile.hazardWeight * (1.25 - successRate * 0.65),
    0.08,
    0.55,
  );
  const positivePool = 1 - hazardProb;

  const habitableCutoff = positivePool * 0.27;
  const anomalyCutoff = habitableCutoff + positivePool * 0.3;
  const relicCutoff = anomalyCutoff + positivePool * 0.22;
  const civCutoff = relicCutoff + positivePool * 0.21;

  if (roll < habitableCutoff) {
    return 'habitable_planet';
  }
  if (roll < anomalyCutoff) {
    return 'resource_anomaly';
  }
  if (roll < relicCutoff) {
    return 'ancient_relic';
  }
  if (roll < civCutoff) {
    return 'independent_civilization';
  }
  return 'cosmic_hazard';
}

function applyHullDamageToShips(
  fleet: FleetState,
  allShips: readonly SpaceshipState[],
  hullDamageRatio: number,
): SpaceshipState[] {
  if (!Array.isArray(allShips)) {
    return [];
  }
  const safeRatio = clamp(
    toSafeFinite(hullDamageRatio, 0),
    0,
    EXPLORATION_ENGINE_CONFIG.maxHullDamageRatio,
  );
  const participatingIds = resolveParticipatingShipIds(fleet);

  return allShips.map((ship) => {
    const cloned = cloneShipSafe(ship);
    const shipId = typeof cloned.id === 'string' ? cloned.id.trim() : '';
    if (!participatingIds.has(shipId)) {
      return cloned;
    }

    const safeMaxHp = Math.max(1, Math.round(toSafeNonNegative(cloned.maxHp, 1)));
    const rawCurrentHp = toSafeFinite(cloned.currentHp, safeMaxHp);
    const boundedCurrentHp = clamp(Math.round(rawCurrentHp), 1, safeMaxHp);

    if (safeRatio <= 0) {
      return {
        ...cloned,
        maxHp: safeMaxHp,
        currentHp: boundedCurrentHp,
      };
    }

    const damagePoints = Math.max(1, Math.round(safeMaxHp * safeRatio));
    const nextHp = Math.max(1, boundedCurrentHp - damagePoints);
    const nextStatus: ShipStatus = 'damaged';

    return {
      ...cloned,
      maxHp: safeMaxHp,
      currentHp: nextHp,
      status: nextStatus,
    };
  });
}

/**
 * Estimates expedition success probability clamped to `[0.15, 0.98]` based on
 * aggregate fleet combat power, ship count, and average HP ratio against the
 * target sector's risk profile.
 */
export function estimateExpeditionSuccessRate(
  fleet: FleetState,
  allShips: SpaceshipState[],
  risk: ExplorationSectorRisk,
  companion?: TamedCompanionRecord | null,
): number {
  const safeRisk = sanitizeSectorRisk(risk);
  const profile = EXPLORATION_RISK_PROFILES[safeRisk];
  const stats = calculateFleetStats(fleet, allShips);

  if (stats.shipCount <= 0 || stats.averageHpRatio <= 0) {
    return EXPLORATION_ENGINE_CONFIG.minSuccessRate;
  }

  const powerRatio = stats.totalCombatPower / profile.requiredPower;
  const powerScore = clamp(powerRatio / (powerRatio + 0.65), 0, 1);
  const shipCountBonus = Math.min(
    EXPLORATION_ENGINE_CONFIG.maxShipCountBonus,
    Math.max(0, stats.shipCount - 1) *
      EXPLORATION_ENGINE_CONFIG.perExtraShipBonus,
  );
  const hpFactor = 0.45 + 0.55 * clamp(stats.averageHpRatio, 0, 1);

  const companionBonus = companion ? computeCompanionBonuses(companion) : null;
  const companionSpeedBoost = companionBonus
    ? clamp(companionBonus.explorationSpeedBonus * 0.25, 0, 0.15)
    : 0;

  const rawRate =
    (0.28 +
      powerScore * 0.62 +
      shipCountBonus -
      profile.baseDifficulty * 0.42) *
      hpFactor +
    companionSpeedBoost;

  return clamp(
    roundTo(rawRate, 4),
    EXPLORATION_ENGINE_CONFIG.minSuccessRate,
    EXPLORATION_ENGINE_CONFIG.maxSuccessRate,
  );
}

/**
 * Deterministically resolves a space exploration mission for `fleet` in a
 * sector of difficulty `risk` using the explicit numeric `seed`.
 * Never uses `Math.random()` and never mutates input fleets or ships.
 */
export function resolveExplorationMission(
  fleet: FleetState,
  allShips: SpaceshipState[],
  risk: ExplorationSectorRisk,
  seed: number,
  companion?: TamedCompanionRecord | null,
): ExplorationMissionResult {
  const safeRisk = sanitizeSectorRisk(risk);
  const profile = EXPLORATION_RISK_PROFILES[safeRisk];
  const safeFleetId =
    typeof fleet?.id === 'string' && fleet.id.trim().length > 0
      ? fleet.id.trim()
      : 'fleet_unknown';

  const normalizedSeed = normalizeSeed(seed);
  const rng = createSeededRng(normalizedSeed);

  const stats = calculateFleetStats(fleet, allShips);
  const participatingShips = resolveParticipatingShips(fleet, allShips);
  const successRate = estimateExpeditionSuccessRate(fleet, allShips, safeRisk, companion);
  const companionBonus = companion ? computeCompanionBonuses(companion) : null;
  const mitigation = calculateFleetMitigation(
    stats.totalCombatPower,
    participatingShips,
    profile,
  );

  const discoveryRoll = rng();
  const discoveryType = selectDiscoveryType(profile, successRate, discoveryRoll);
  const varianceRoll = 0.85 + rng() * 0.35; // [0.85, 1.20)
  const hazardRoll = rng();

  const outcomeId = `exp_${safeFleetId}_${safeRisk}_${normalizedSeed.toString(36)}`;

  let titleFa = '';
  let summaryFa = '';
  let rewards: ExplorationRewards = createEmptyRewards();
  let rawDamageRatio = 0;
  let discoveredPlanet: DiscoveredPlanet | undefined;
  let civilizationContact: CivilizationContact | undefined;

  if (discoveryType === 'habitable_planet') {
    const biomeEntry = pickFrom(PLANET_BIOMES, rng);
    const prefix = pickFrom(PLANET_NAME_PREFIXES, rng);
    const sectorCode = randomIntInclusive(1, 9, rng);
    const distance = randomIntInclusive(
      profile.distanceRange[0],
      profile.distanceRange[1],
      rng,
    );
    const richness = randomIntInclusive(
      profile.richnessRange[0],
      profile.richnessRange[1],
      rng,
    );
    const hazardLevel = randomIntInclusive(
      profile.hazardLevelRange[0],
      profile.hazardLevelRange[1],
      rng,
    );

    discoveredPlanet = {
      id: `planet_${safeFleetId}_${normalizedSeed.toString(36)}`,
      name: `${prefix}-${sectorCode}`,
      biome: biomeEntry.id,
      distance,
      richness,
      hazardLevel,
      colonized: false,
    };

    titleFa = `کشف سیاره زیست‌پذیر ${discoveredPlanet.name}`;
    summaryFa = `ناوگان سیاره‌ای با اقلیم ${biomeEntry.labelFa} و غنای منابع ${richness}٪ در فاصله ${distance} واحد کشف کرد.`;
    rewards = scaleRewards(
      BASE_REWARDS_BY_DISCOVERY.habitable_planet,
      profile.rewardMultiplier,
      varianceRoll,
    );

    if (hazardRoll > successRate) {
      rawDamageRatio =
        profile.baseDamageRatio * (0.25 + rng() * 0.2) * (1 - mitigation);
    }
  } else if (discoveryType === 'resource_anomaly') {
    const anomalyTitle = pickFrom(RESOURCE_ANOMALY_TITLES_FA, rng);
    titleFa = anomalyTitle;
    summaryFa =
      'کاوشگران از این ناهنجاری کیهانی مقادیر چشمگیری مواد معدنی و انرژی استخراج کردند.';
    rewards = scaleRewards(
      BASE_REWARDS_BY_DISCOVERY.resource_anomaly,
      profile.rewardMultiplier,
      varianceRoll,
    );

    if (hazardRoll > successRate) {
      rawDamageRatio =
        profile.baseDamageRatio * (0.3 + rng() * 0.2) * (1 - mitigation);
    }
  } else if (discoveryType === 'ancient_relic') {
    const relicTitle = pickFrom(ANCIENT_RELIC_TITLES_FA, rng);
    titleFa = relicTitle;
    summaryFa =
      'رمزگشایی از این یادگار باستانی دانش راهبردی و گنجینه‌ای ارزشمند به همراه آورد.';
    rewards = scaleRewards(
      BASE_REWARDS_BY_DISCOVERY.ancient_relic,
      profile.rewardMultiplier,
      varianceRoll,
    );

    if (hazardRoll > successRate) {
      rawDamageRatio =
        profile.baseDamageRatio * (0.28 + rng() * 0.22) * (1 - mitigation);
    }
  } else if (discoveryType === 'independent_civilization') {
    const civNameFa = pickFrom(CIVILIZATION_NAMES_FA, rng);
    const techTier = randomIntInclusive(
      profile.techTierRange[0],
      profile.techTierRange[1],
      rng,
    );
    const dispRoll = rng();
    const friendlyCutoff = clamp(0.32 + successRate * 0.28, 0.25, 0.65);
    const neutralCutoff = clamp(friendlyCutoff + 0.28, friendlyCutoff, 0.9);
    const disposition: CivilizationDisposition =
      dispRoll < friendlyCutoff
        ? 'friendly'
        : dispRoll < neutralCutoff
          ? 'neutral'
          : 'hostile';

    civilizationContact = {
      nameFa: civNameFa,
      disposition,
      techTier,
    };

    rewards = scaleRewards(
      BASE_REWARDS_BY_DISPOSITION[disposition],
      profile.rewardMultiplier,
      varianceRoll,
    );

    if (disposition === 'friendly') {
      titleFa = `تماس دوستانه با ${civNameFa}`;
      summaryFa = `تمدن ${civNameFa} (سطح فناوری ${techTier}) با استقبال گرم، مبادله دانش و منابع را آغاز کرد.`;
    } else if (disposition === 'neutral') {
      titleFa = `برخورد دیپلماتیک با ${civNameFa}`;
      summaryFa = `تمدن ${civNameFa} (سطح فناوری ${techTier}) موضعی محتاطانه داشت و به تبادل محدود رضایت داد.`;
    } else {
      titleFa = `درگیری مرزی با ${civNameFa}`;
      summaryFa = `گشت‌های رزمی ${civNameFa} (سطح فناوری ${techTier}) به ناوگان یورش بردند اما داده‌های تاکتیکی ثبت شد.`;
      rawDamageRatio =
        profile.baseDamageRatio * (0.7 + rng() * 0.35) * (1 - mitigation);
      rawDamageRatio = Math.max(0.02, rawDamageRatio);
    }
  } else {
    const hazardTitle = pickFrom(COSMIC_HAZARD_TITLES_FA, rng);
    titleFa = hazardTitle;
    summaryFa =
      'ناوگان در میانه خطر کیهانی آسیب بدنه دید اما داده‌های علمی ارزشمندی ثبت کرد.';
    rewards = scaleRewards(
      BASE_REWARDS_BY_DISCOVERY.cosmic_hazard,
      profile.rewardMultiplier,
      varianceRoll,
    );
    rawDamageRatio =
      profile.baseDamageRatio * (1.05 + rng() * 0.45) * (1 - mitigation);
    rawDamageRatio = Math.max(0.04, rawDamageRatio);
  }

  const hullDamageRatio =
    participatingShips.length === 0
      ? 0
      : clamp(
          roundTo(rawDamageRatio, 4),
          0,
          EXPLORATION_ENGINE_CONFIG.maxHullDamageRatio,
        );

  const finalRewards =
    companionBonus && companionBonus.lootLuckBonus > 0
      ? scaleRewards(rewards, 1 + companionBonus.lootLuckBonus, 1)
      : rewards;

  const outcome: ExplorationOutcome = {
    id: outcomeId,
    fleetId: safeFleetId,
    sectorRisk: safeRisk,
    discoveryType,
    titleFa,
    summaryFa,
    rewards: finalRewards,
    hullDamageRatio,
  };

  if (discoveredPlanet !== undefined) {
    outcome.discoveredPlanet = discoveredPlanet;
  }
  if (civilizationContact !== undefined) {
    outcome.civilizationContact = civilizationContact;
  }

  const updatedShips = applyHullDamageToShips(fleet, allShips, hullDamageRatio);

  return {
    outcome,
    updatedShips,
    successRate,
  };
}

/**
 * Aggregates exploration outcomes into total discoveries, discovered planets,
 * civilization contacts, breakdown counts, cumulative rewards, and average
 * hull damage ratio. Guards cleanly against empty arrays and non-finite inputs.
 */
export function createExplorationLogSummary(
  outcomes: readonly ExplorationOutcome[],
): ExplorationLogSummary {
  const totalRewards = createEmptyRewards();

  if (!Array.isArray(outcomes) || outcomes.length === 0) {
    return {
      totalDiscoveries: 0,
      planetsFound: 0,
      civilizationsContacted: 0,
      hazardsEncountered: 0,
      ancientRelicsFound: 0,
      resourceAnomaliesFound: 0,
      totalRewards,
      averageHullDamageRatio: 0,
    };
  }

  let totalDiscoveries = 0;
  let planetsFound = 0;
  let civilizationsContacted = 0;
  let hazardsEncountered = 0;
  let ancientRelicsFound = 0;
  let resourceAnomaliesFound = 0;
  let hullDamageSum = 0;

  for (const outcome of outcomes) {
    if (!outcome || typeof outcome !== 'object') {
      continue;
    }

    totalDiscoveries += 1;

    if (
      outcome.discoveredPlanet !== undefined ||
      outcome.discoveryType === 'habitable_planet'
    ) {
      planetsFound += 1;
    }
    if (
      outcome.civilizationContact !== undefined ||
      outcome.discoveryType === 'independent_civilization'
    ) {
      civilizationsContacted += 1;
    }
    if (outcome.discoveryType === 'cosmic_hazard') {
      hazardsEncountered += 1;
    } else if (outcome.discoveryType === 'ancient_relic') {
      ancientRelicsFound += 1;
    } else if (outcome.discoveryType === 'resource_anomaly') {
      resourceAnomaliesFound += 1;
    }

    totalRewards.food += Math.floor(toSafeNonNegative(outcome.rewards?.food, 0));
    totalRewards.materials += Math.floor(
      toSafeNonNegative(outcome.rewards?.materials, 0),
    );
    totalRewards.energy += Math.floor(
      toSafeNonNegative(outcome.rewards?.energy, 0),
    );
    totalRewards.gold += Math.floor(toSafeNonNegative(outcome.rewards?.gold, 0));
    totalRewards.knowledge += Math.floor(
      toSafeNonNegative(outcome.rewards?.knowledge, 0),
    );

    hullDamageSum += clamp(
      toSafeFinite(outcome.hullDamageRatio, 0),
      0,
      EXPLORATION_ENGINE_CONFIG.maxHullDamageRatio,
    );
  }

  const averageHullDamageRatio =
    totalDiscoveries > 0
      ? clamp(
          roundTo(hullDamageSum / totalDiscoveries, 4),
          0,
          EXPLORATION_ENGINE_CONFIG.maxHullDamageRatio,
        )
      : 0;

  return {
    totalDiscoveries,
    planetsFound,
    civilizationsContacted,
    hazardsEncountered,
    ancientRelicsFound,
    resourceAnomaliesFound,
    totalRewards,
    averageHullDamageRatio,
  };
}
