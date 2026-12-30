/**
 * Pure Space Combat & Planetary Siege Engine (Phase 8 · Module 8.1a).
 *
 * Pure, deterministic, side-effect-free simulation module for planetary
 * orbital defense shields, turret upgrades, shield recharging, win-chance
 * estimation, and seeded orbital battles / planetary sieges.
 */

import { calculateFleetStats, type FleetState } from './fleetEngine';
import type { SpaceshipState, ShipStatus } from './spaceshipEngine';
import { deriveStanceFromRelation, type AlienFaction } from './diplomacyEngine';

export type CombatTactic = 'balanced' | 'aggressive' | 'defensive';

export const VALID_COMBAT_TACTICS: readonly CombatTactic[] = [
  'balanced',
  'aggressive',
  'defensive',
] as const;

export interface PlanetaryDefenseState {
  shieldLevel: number;
  maxShieldHp: number;
  currentShieldHp: number;
  orbitalTurrets: number;
}

export interface DefenseResources {
  materials: number;
  energy: number;
  gold: number;
}

export interface DefenseUpgradeResult {
  success: boolean;
  updatedDefense: PlanetaryDefenseState;
  costPaid: DefenseResources;
  reasonFa?: string;
}

export interface ShieldRechargeResult {
  updatedDefense: PlanetaryDefenseState;
  shieldRestored: number;
  energySpent: number;
  remainingEnergy: number;
}

export interface SpaceBattleLoot {
  gold: number;
  materials: number;
  energy: number;
}

export interface SpaceBattleReport {
  id: string;
  fleetId: string;
  enemyFactionId: string;
  enemyFactionNameFa: string;
  tactic: CombatTactic;
  victory: boolean;
  rounds: number;
  playerDamageRatio: number;
  enemyPowerLost: number;
  shieldDamageDealt: number;
  loot: SpaceBattleLoot;
  colonyCaptured: boolean;
  summaryFa: string;
}

export interface OrbitalBattleResolutionResult {
  report: SpaceBattleReport;
  updatedShips: SpaceshipState[];
  updatedFaction: AlienFaction;
}

export const SPACE_COMBAT_CONFIG = {
  minShieldLevel: 1,
  maxShieldLevel: 10,
  baseShieldHp: 200,
  shieldHpPerLevel: 140,
  baseOrbitalTurrets: 2,
  turretsPerLevel: 2,
  energyPerShieldHp: 1,
  minWinChance: 0.05,
  maxWinChance: 0.95,
  maxPlayerDamageRatio: 0.75,
  minEnemyMilitaryPower: 10,
} as const;

const TACTIC_MODIFIERS: Readonly<
  Record<
    CombatTactic,
    {
      offenseMultiplier: number;
      damageTakenMultiplier: number;
      winBonus: number;
      labelFa: string;
    }
  >
> = {
  balanced: {
    offenseMultiplier: 1.0,
    damageTakenMultiplier: 1.0,
    winBonus: 0,
    labelFa: 'متعادل',
  },
  aggressive: {
    offenseMultiplier: 1.18,
    damageTakenMultiplier: 1.25,
    winBonus: 0.06,
    labelFa: 'تهاجمی',
  },
  defensive: {
    offenseMultiplier: 0.9,
    damageTakenMultiplier: 0.72,
    winBonus: -0.03,
    labelFa: 'دفاعی',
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

function isValidCombatTactic(value: unknown): value is CombatTactic {
  return (
    typeof value === 'string' &&
    (VALID_COMBAT_TACTICS as readonly string[]).includes(value)
  );
}

function sanitizeTactic(tactic: unknown): CombatTactic {
  return isValidCombatTactic(tactic) ? tactic : 'balanced';
}

function sanitizeDefenseState(
  defense?: Partial<PlanetaryDefenseState>,
): PlanetaryDefenseState {
  const shieldLevel = Math.round(
    clamp(
      toSafeFinite(defense?.shieldLevel, SPACE_COMBAT_CONFIG.minShieldLevel),
      SPACE_COMBAT_CONFIG.minShieldLevel,
      SPACE_COMBAT_CONFIG.maxShieldLevel,
    ),
  );
  const derivedMaxHp =
    SPACE_COMBAT_CONFIG.baseShieldHp +
    (shieldLevel - 1) * SPACE_COMBAT_CONFIG.shieldHpPerLevel;
  const maxShieldHp = Math.max(
    derivedMaxHp,
    Math.round(toSafeNonNegative(defense?.maxShieldHp, derivedMaxHp)),
  );
  const currentShieldHp = Math.round(
    clamp(
      toSafeFinite(defense?.currentShieldHp, maxShieldHp),
      0,
      maxShieldHp,
    ),
  );
  const derivedTurrets =
    SPACE_COMBAT_CONFIG.baseOrbitalTurrets +
    (shieldLevel - 1) * SPACE_COMBAT_CONFIG.turretsPerLevel;
  const orbitalTurrets = Math.max(
    SPACE_COMBAT_CONFIG.baseOrbitalTurrets,
    Math.round(toSafeNonNegative(defense?.orbitalTurrets, derivedTurrets)),
  );

  return {
    shieldLevel,
    maxShieldHp,
    currentShieldHp,
    orbitalTurrets,
  };
}

function sanitizeResources(
  raw?: Partial<DefenseResources>,
): DefenseResources {
  return {
    materials: Math.floor(toSafeNonNegative(raw?.materials, 0)),
    energy: Math.floor(toSafeNonNegative(raw?.energy, 0)),
    gold: Math.floor(toSafeNonNegative(raw?.gold, 0)),
  };
}

/**
 * Deterministic 32-bit seeded PRNG returning a float in `[0, 1)`.
 */
function seededUnitFloat(seed: number, salt = 0): number {
  const rawSeed = Math.floor(toSafeFinite(seed, 1)) + Math.floor(toSafeFinite(salt, 0));
  let t = (rawSeed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const normalized = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return clamp(normalized, 0, 0.999999);
}

/**
 * Creates the baseline Level-1 planetary orbital defense state.
 */
export function createInitialPlanetaryDefense(): PlanetaryDefenseState {
  return {
    shieldLevel: 1,
    maxShieldHp: 200,
    currentShieldHp: 200,
    orbitalTurrets: 2,
  };
}

/**
 * Computes the `{ materials, energy, gold }` cost to upgrade the planetary
 * shield by one level. Returns zero cost once max level (10) is reached.
 */
export function getDefenseUpgradeCost(
  defense: PlanetaryDefenseState,
): DefenseResources {
  const safeDefense = sanitizeDefenseState(defense);
  if (safeDefense.shieldLevel >= SPACE_COMBAT_CONFIG.maxShieldLevel) {
    return { materials: 0, energy: 0, gold: 0 };
  }

  const level = safeDefense.shieldLevel;
  const scale = Math.pow(level, 1.35);

  return {
    materials: Math.round(120 * scale),
    energy: Math.round(95 * scale),
    gold: Math.round(85 * scale),
  };
}

/**
 * Validates max-level cap and resource affordability, upgrading planetary
 * defense (`shieldLevel`, `maxShieldHp`, `currentShieldHp`, and `orbitalTurrets`).
 */
export function upgradePlanetaryDefense(
  defense: PlanetaryDefenseState,
  resources: DefenseResources,
): DefenseUpgradeResult {
  const safeDefense = sanitizeDefenseState(defense);

  if (safeDefense.shieldLevel >= SPACE_COMBAT_CONFIG.maxShieldLevel) {
    return {
      success: false,
      updatedDefense: safeDefense,
      costPaid: { materials: 0, energy: 0, gold: 0 },
      reasonFa: 'سپر دفاعی سیاره در حداکثر سطح (۱۰) قرار دارد.',
    };
  }

  const cost = getDefenseUpgradeCost(safeDefense);
  const safeResources = sanitizeResources(resources);

  if (
    safeResources.materials < cost.materials ||
    safeResources.energy < cost.energy ||
    safeResources.gold < cost.gold
  ) {
    return {
      success: false,
      updatedDefense: safeDefense,
      costPaid: { materials: 0, energy: 0, gold: 0 },
      reasonFa: 'منابع کافی برای ارتقای سپر مداری وجود ندارد.',
    };
  }

  const nextLevel = safeDefense.shieldLevel + 1;
  const nextMaxShieldHp =
    SPACE_COMBAT_CONFIG.baseShieldHp +
    (nextLevel - 1) * SPACE_COMBAT_CONFIG.shieldHpPerLevel;
  const hpGain = Math.max(0, nextMaxShieldHp - safeDefense.maxShieldHp);
  const nextCurrentShieldHp = Math.min(
    nextMaxShieldHp,
    safeDefense.currentShieldHp + hpGain,
  );
  const nextTurrets =
    SPACE_COMBAT_CONFIG.baseOrbitalTurrets +
    (nextLevel - 1) * SPACE_COMBAT_CONFIG.turretsPerLevel;

  return {
    success: true,
    updatedDefense: {
      shieldLevel: nextLevel,
      maxShieldHp: nextMaxShieldHp,
      currentShieldHp: nextCurrentShieldHp,
      orbitalTurrets: nextTurrets,
    },
    costPaid: cost,
  };
}

/**
 * Recharges `currentShieldHp` up to `maxShieldHp` using available energy.
 */
export function rechargePlanetaryShield(
  defense: PlanetaryDefenseState,
  availableEnergy: number,
): ShieldRechargeResult {
  const safeDefense = sanitizeDefenseState(defense);
  const safeEnergy = Math.floor(toSafeNonNegative(availableEnergy, 0));
  const missingHp = Math.max(
    0,
    safeDefense.maxShieldHp - safeDefense.currentShieldHp,
  );

  const maxAffordableHp = Math.floor(
    safeEnergy / SPACE_COMBAT_CONFIG.energyPerShieldHp,
  );
  const shieldRestored = Math.max(0, Math.min(missingHp, maxAffordableHp));
  const energySpent = shieldRestored * SPACE_COMBAT_CONFIG.energyPerShieldHp;
  const remainingEnergy = Math.max(0, safeEnergy - energySpent);

  return {
    updatedDefense: {
      ...safeDefense,
      currentShieldHp: Math.min(
        safeDefense.maxShieldHp,
        safeDefense.currentShieldHp + shieldRestored,
      ),
    },
    shieldRestored,
    energySpent,
    remainingEnergy,
  };
}

/**
 * Estimates the player's win probability (`0.05` to `0.95`) for an orbital
 * engagement based on aggregate fleet combat power, hull integrity, enemy
 * military strength, and selected tactic.
 */
export function estimateBattleWinChance(
  fleet: FleetState,
  allShips: SpaceshipState[],
  enemyFaction: AlienFaction,
  tactic: CombatTactic,
): number {
  const safeTactic = sanitizeTactic(tactic);
  const stats = calculateFleetStats(fleet, allShips);

  if (stats.shipCount <= 0 || stats.totalCombatPower <= 0) {
    return SPACE_COMBAT_CONFIG.minWinChance;
  }

  const hullIntegrityFactor = 0.65 + 0.35 * clamp(stats.averageHpRatio, 0, 1);
  const tacticMod = TACTIC_MODIFIERS[safeTactic];
  const effectivePlayerPower =
    stats.totalCombatPower * hullIntegrityFactor * tacticMod.offenseMultiplier;

  const enemyPower = Math.max(
    SPACE_COMBAT_CONFIG.minEnemyMilitaryPower,
    toSafeNonNegative(enemyFaction?.militaryPower, 100),
  );

  const baseRatio =
    effectivePlayerPower / (effectivePlayerPower + enemyPower);
  const rawWinChance = baseRatio + tacticMod.winBonus;

  return Math.round(
    clamp(
      rawWinChance,
      SPACE_COMBAT_CONFIG.minWinChance,
      SPACE_COMBAT_CONFIG.maxWinChance,
    ) * 10000,
  ) / 10000;
}

/**
 * Deterministically resolves an orbital engagement or planetary siege using an
 * explicit numeric `seed`. Never mutates input ships or faction objects.
 */
export function resolveOrbitalBattle(
  fleet: FleetState,
  allShips: SpaceshipState[],
  enemyFaction: AlienFaction,
  tactic: CombatTactic,
  seed: number,
): OrbitalBattleResolutionResult {
  const safeTactic = sanitizeTactic(tactic);
  const safeSeed = Math.floor(toSafeFinite(seed, 1));
  const tacticMod = TACTIC_MODIFIERS[safeTactic];

  const fleetId =
    typeof fleet?.id === 'string' && fleet.id.trim().length > 0
      ? fleet.id.trim()
      : 'fleet_unknown';
  const enemyFactionId =
    typeof enemyFaction?.id === 'string' && enemyFaction.id.trim().length > 0
      ? enemyFaction.id.trim()
      : 'faction_unknown';
  const enemyFactionNameFa =
    typeof enemyFaction?.nameFa === 'string' &&
    enemyFaction.nameFa.trim().length > 0
      ? enemyFaction.nameFa.trim()
      : 'جناح بیگانه';

  const clonedShips: SpaceshipState[] = Array.isArray(allShips)
    ? allShips.map((ship) => ({
        ...ship,
        components: { ...ship.components },
      }))
    : [];

  const shipIdSet = new Set(Array.isArray(fleet?.shipIds) ? fleet.shipIds : []);
  const stats = calculateFleetStats(fleet, clonedShips);
  const winChance = estimateBattleWinChance(
    fleet,
    clonedShips,
    enemyFaction,
    safeTactic,
  );

  const rollOutcome = seededUnitFloat(safeSeed, 11);
  const rollRounds = seededUnitFloat(safeSeed, 23);
  const rollVariance = seededUnitFloat(safeSeed, 37);

  const victory = stats.shipCount > 0 && rollOutcome <= winChance;
  const rounds = Math.max(3, Math.min(8, 3 + Math.floor(rollRounds * 6)));

  const enemyPowerBefore = Math.max(
    SPACE_COMBAT_CONFIG.minEnemyMilitaryPower,
    Math.round(toSafeNonNegative(enemyFaction?.militaryPower, 180)),
  );
  const techTier = Math.round(
    clamp(toSafeFinite(enemyFaction?.techTier, 1), 1, 5),
  );

  // Compute bounded player hull damage ratio (0 .. 0.75)
  const baseDamagePressure = victory
    ? 0.14 + (1 - winChance) * 0.32
    : 0.34 + (1 - winChance) * 0.36;
  const varianceFactor = 0.88 + rollVariance * 0.24;
  const playerDamageRatio =
    stats.shipCount === 0
      ? 0
      : Math.round(
          clamp(
            baseDamagePressure *
              tacticMod.damageTakenMultiplier *
              varianceFactor,
            0.05,
            SPACE_COMBAT_CONFIG.maxPlayerDamageRatio,
          ) * 10000,
        ) / 10000;

  // Apply hull damage to participating ships while keeping currentHp >= 1
  const updatedShips = clonedShips.map((ship) => {
    if (!shipIdSet.has(ship.id)) {
      return ship;
    }
    const maxHp = Math.max(1, Math.round(toSafeNonNegative(ship.maxHp, 100)));
    const currentHp = Math.max(
      1,
      Math.round(clamp(toSafeFinite(ship.currentHp, maxHp), 1, maxHp)),
    );
    const rawDamage = Math.round(maxHp * playerDamageRatio);
    const nextHp = Math.max(1, currentHp - rawDamage);
    const nextStatus: ShipStatus =
      nextHp < maxHp * 0.5 ? 'damaged' : ship.status;

    return {
      ...ship,
      currentHp: nextHp,
      status: nextStatus,
    };
  });

  // Compute enemy military power reduction (never drops below 10)
  const rawEnemyLossRatio = victory
    ? clamp(0.22 + winChance * 0.28, 0.2, 0.55)
    : clamp(0.06 + winChance * 0.12, 0.05, 0.2);
  const proposedEnemyLoss =
    stats.shipCount === 0
      ? 0
      : Math.max(1, Math.round(enemyPowerBefore * rawEnemyLossRatio));
  const nextEnemyMilitaryPower = Math.max(
    SPACE_COMBAT_CONFIG.minEnemyMilitaryPower,
    enemyPowerBefore - proposedEnemyLoss,
  );
  const enemyPowerLost = Math.max(0, enemyPowerBefore - nextEnemyMilitaryPower);

  const shieldDamageDealt = Math.round(
    stats.totalCombatPower *
      tacticMod.offenseMultiplier *
      (victory ? 1.25 : 0.65),
  );

  // Decisive siege victory captures an enemy outpost/colony
  const colonyCaptured =
    victory &&
    (winChance >= 0.62 ||
      stats.totalCombatPower >= enemyPowerBefore * 1.05 ||
      nextEnemyMilitaryPower <= 90);

  const lootMultiplier = victory ? (colonyCaptured ? 1.45 : 1.0) : 0.2;
  const loot: SpaceBattleLoot =
    stats.shipCount === 0
      ? { gold: 0, materials: 0, energy: 0 }
      : {
          gold: Math.round(
            (techTier * 70 + enemyPowerLost * 0.65) * lootMultiplier,
          ),
          materials: Math.round(
            (techTier * 55 + enemyPowerLost * 0.5) * lootMultiplier,
          ),
          energy: Math.round(
            (techTier * 45 + enemyPowerLost * 0.4) * lootMultiplier,
          ),
        };

  const currentRelation = Math.round(
    clamp(toSafeFinite(enemyFaction?.relation, -50), -100, 100),
  );
  const nextRelation = Math.round(
    clamp(currentRelation - (victory ? 20 : 12), -100, 100),
  );
  const currentTrust = Math.round(
    clamp(toSafeFinite(enemyFaction?.trust, 20), 0, 100),
  );
  const nextTrust = Math.round(clamp(currentTrust - 15, 0, 100));

  const updatedFaction: AlienFaction = {
    ...enemyFaction,
    id: enemyFactionId,
    nameFa: enemyFactionNameFa,
    techTier,
    relation: nextRelation,
    trust: nextTrust,
    atWar: true,
    stance: deriveStanceFromRelation(nextRelation, true),
    treaties: [],
    militaryPower: nextEnemyMilitaryPower,
  };

  const summaryFa = victory
    ? colonyCaptured
      ? `پیروزی قاطع در مدار ${enemyFactionNameFa}؛ سپر دفاعی درهم شکست و پایگاه مداری تصرف شد!`
      : `پیروزی مداری برابر ${enemyFactionNameFa} در ${rounds} دور با تاکتیک ${tacticMod.labelFa}.`
    : `عقب‌نشینی تاکتیکی برابر ${enemyFactionNameFa} پس از ${rounds} دور تبادل آتش مداری.`;

  const report: SpaceBattleReport = {
    id: `battle_${fleetId}_${enemyFactionId}_${Math.abs(safeSeed)}`,
    fleetId,
    enemyFactionId,
    enemyFactionNameFa,
    tactic: safeTactic,
    victory,
    rounds,
    playerDamageRatio,
    enemyPowerLost,
    shieldDamageDealt,
    loot,
    colonyCaptured,
    summaryFa,
  };

  return {
    report,
    updatedShips,
    updatedFaction,
  };
}
