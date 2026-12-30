/**
 * Single Source of Truth (SSOT) for RPG Hero XP progression and Battle Energy rules.
 * Pure, deterministic functions and canonical constants shared by UI, battle entry checks,
 * energy deductions, regeneration timers, and save sanitization.
 */

export const HERO_XP_CONFIG = {
  baseXp: 150,
  growthFactor: 1.45,
  defaultMaxLevel: 10,
  passiveTickXp: 8,
  battleXpGain: 35,
  defeatXpMultiplier: 0.5,
  dungeonFloorBaseRatio: 0.55,
  dungeonFloorStepRatio: 0.18,
  dungeonBossXpMultiplier: 1.5,
  hellLayerXpMultiplier: 1.4,
  invasionDefenseXpMultiplier: 0.45,
} as const;

export interface HeroXpGainResult {
  level: number;
  xp: number;
  xpToNext: number;
  levelsGained: number;
}

/**
 * Returns the XP required to advance from `level` to `level + 1`.
 * Monotonically increasing exponential curve: round(150 * 1.45^(level - 1)),
 * safely clamped to finite integer bounds for extreme or invalid inputs.
 */
export function getXpRequiredForLevel(level: number): number {
  const safeLevel =
    typeof level === 'number' && Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  const scaled =
    HERO_XP_CONFIG.baseXp * Math.pow(HERO_XP_CONFIG.growthFactor, safeLevel - 1);
  if (!Number.isFinite(scaled) || scaled >= Number.MAX_SAFE_INTEGER) {
    return Number.MAX_SAFE_INTEGER;
  }
  return Math.max(HERO_XP_CONFIG.baseXp, Math.round(scaled));
}

/**
 * Applies gained XP to a hero's current level and XP, resolving single or multi-level-ups
 * cleanly with XP carry-over and guaranteed non-negative finite outputs.
 *
 * When `maxLevel` is provided, progression stops at `maxLevel` and `xp` caps at
 * `getXpRequiredForLevel(maxLevel)` to preserve backward compatibility with existing hero saves.
 */
export function applyHeroXpGain(
  currentLevel: number,
  currentXp: number,
  gainedXp: number,
  maxLevel?: number,
): HeroXpGainResult {
  const safeMaxLevel =
    typeof maxLevel === 'number' && Number.isFinite(maxLevel)
      ? Math.max(1, Math.floor(maxLevel))
      : undefined;

  let level =
    typeof currentLevel === 'number' && Number.isFinite(currentLevel)
      ? Math.max(1, Math.floor(currentLevel))
      : 1;

  if (safeMaxLevel !== undefined) {
    level = Math.min(safeMaxLevel, level);
  }

  let xp =
    typeof currentXp === 'number' && Number.isFinite(currentXp)
      ? Math.max(0, Math.floor(currentXp))
      : 0;

  const safeGain =
    typeof gainedXp === 'number' && Number.isFinite(gainedXp)
      ? Math.max(0, Math.floor(gainedXp))
      : 0;

  if (safeMaxLevel !== undefined && level >= safeMaxLevel) {
    const capXp = getXpRequiredForLevel(safeMaxLevel);
    return {
      level: safeMaxLevel,
      xp: capXp,
      xpToNext: capXp,
      levelsGained: 0,
    };
  }

  xp = Math.min(Number.MAX_SAFE_INTEGER, xp + safeGain);
  let levelsGained = 0;

  while (safeMaxLevel === undefined || level < safeMaxLevel) {
    const required = getXpRequiredForLevel(level);
    if (xp < required) {
      break;
    }
    xp -= required;
    level += 1;
    levelsGained += 1;
  }

  if (safeMaxLevel !== undefined && level >= safeMaxLevel) {
    const capXp = getXpRequiredForLevel(safeMaxLevel);
    return {
      level: safeMaxLevel,
      xp: capXp,
      xpToNext: capXp,
      levelsGained,
    };
  }

  const xpToNext = getXpRequiredForLevel(level);
  return {
    level,
    xp,
    xpToNext,
    levelsGained,
  };
}

/**
 * Canonical hero XP reward for clearing a dungeon floor so UI estimates and actual awards match 100%.
 */
export function getDungeonFloorHeroXp(floorNumber: number, xpMultiplier = 1): number {
  const safeFloor =
    typeof floorNumber === 'number' && Number.isFinite(floorNumber)
      ? Math.max(1, Math.floor(floorNumber))
      : 1;
  const safeMultiplier =
    typeof xpMultiplier === 'number' && Number.isFinite(xpMultiplier)
      ? Math.max(0, xpMultiplier)
      : 1;
  return Math.round(
    HERO_XP_CONFIG.battleXpGain *
      (HERO_XP_CONFIG.dungeonFloorBaseRatio + safeFloor * HERO_XP_CONFIG.dungeonFloorStepRatio) *
      safeMultiplier,
  );
}

export type BattleEnergyMode =
  | 'arena'
  | 'pvp_lords'
  | 'dungeon'
  | 'conquest'
  | 'native_city'
  | 'hell_layer';

export const BATTLE_ENERGY_CONFIG = {
  maxEnergy: 20,
  defaultEntryCost: 1,
  regenAmountPerInterval: 1,
  regenIntervalSeconds: 30 * 60, // 1800 seconds (30 minutes per +1 battle energy)
  regenIntervalMs: 30 * 60 * 1000,
  regenIntervalMinutes: 30,
  refillDiamondCost: 20,
  lowEnergyThreshold: 3,
  modeCostMultipliers: {
    arena: 1,
    pvp_lords: 1,
    dungeon: 1,
    conquest: 1,
    native_city: 1,
    hell_layer: 1,
  },
} as const;

export interface BattleEnergyCheckResult {
  allowed: boolean;
  cost: number;
  deficit: number;
}

export interface ResolvedBattleEnergy {
  battleEnergy: number;
  battleEnergyUpdatedAt: number;
  msUntilNextRecharge: number;
}

/**
 * Returns the canonical battle energy entry cost for the given battle mode.
 */
export function getBattleEnergyCost(mode?: string): number {
  const normalizedMode = typeof mode === 'string' ? mode.trim().toLowerCase() : '';
  const multipliers = BATTLE_ENERGY_CONFIG.modeCostMultipliers as Record<string, number>;
  const multiplier =
    normalizedMode && Object.prototype.hasOwnProperty.call(multipliers, normalizedMode)
      ? multipliers[normalizedMode]
      : 1;
  return Math.max(0, Math.round(BATTLE_ENERGY_CONFIG.defaultEntryCost * multiplier));
}

/**
 * Checks whether a player with `currentEnergy` can enter a battle in the specified `mode`.
 */
export function canStartBattleWithEnergy(
  currentEnergy: number,
  mode?: string,
): BattleEnergyCheckResult {
  const cost = getBattleEnergyCost(mode);
  const safeEnergy =
    typeof currentEnergy === 'number' && Number.isFinite(currentEnergy)
      ? Math.max(0, Math.floor(currentEnergy))
      : 0;
  const allowed = safeEnergy >= cost;
  const deficit = Math.max(0, cost - safeEnergy);
  return {
    allowed,
    cost,
    deficit,
  };
}

/**
 * Deducts the canonical battle energy cost for `mode`, safely clamped at >= 0.
 */
export function consumeBattleEnergy(currentEnergy: number, mode?: string): number {
  const cost = getBattleEnergyCost(mode);
  const safeEnergy =
    typeof currentEnergy === 'number' && Number.isFinite(currentEnergy)
      ? Math.max(0, Math.floor(currentEnergy))
      : 0;
  return Math.max(0, safeEnergy - cost);
}

/**
 * Regenerates battle energy given `elapsedSeconds`, safely clamped to [0, maxEnergy].
 */
export function regenerateBattleEnergy(
  currentEnergy: number,
  maxEnergy: number = BATTLE_ENERGY_CONFIG.maxEnergy,
  elapsedSeconds = 0,
): number {
  const safeMax =
    typeof maxEnergy === 'number' && Number.isFinite(maxEnergy)
      ? Math.max(0, Math.floor(maxEnergy))
      : BATTLE_ENERGY_CONFIG.maxEnergy;

  const safeCurrent =
    typeof currentEnergy === 'number' && Number.isFinite(currentEnergy)
      ? Math.min(safeMax, Math.max(0, Math.floor(currentEnergy)))
      : 0;

  if (safeCurrent >= safeMax) {
    return safeMax;
  }

  const safeElapsedSeconds =
    typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds)
      ? Math.max(0, elapsedSeconds)
      : 0;

  const intervals = Math.floor(safeElapsedSeconds / BATTLE_ENERGY_CONFIG.regenIntervalSeconds);
  const gained = intervals * BATTLE_ENERGY_CONFIG.regenAmountPerInterval;
  return Math.min(safeMax, Math.max(0, safeCurrent + gained));
}

/**
 * Timestamp-based battle energy resolver backed by `BATTLE_ENERGY_CONFIG` and `regenerateBattleEnergy`.
 * Preserves exact `battleEnergyUpdatedAt` carry-over semantics for persisted saves.
 */
export function resolveBattleEnergyState(
  rawEnergy?: number,
  rawUpdatedAt?: number,
  nowMs = Date.now(),
): ResolvedBattleEnergy {
  const maxEnergy = BATTLE_ENERGY_CONFIG.maxEnergy;
  const rechargeMs = BATTLE_ENERGY_CONFIG.regenIntervalMs;
  const regenPerInterval = BATTLE_ENERGY_CONFIG.regenAmountPerInterval;

  const safeNowMs =
    typeof nowMs === 'number' && Number.isFinite(nowMs) ? Math.round(nowMs) : Date.now();

  const initialEnergy =
    typeof rawEnergy === 'number' && Number.isFinite(rawEnergy)
      ? Math.min(maxEnergy, Math.max(0, Math.floor(rawEnergy)))
      : maxEnergy;

  const baseUpdatedAt =
    typeof rawUpdatedAt === 'number' && Number.isFinite(rawUpdatedAt) && rawUpdatedAt > 0
      ? Math.round(rawUpdatedAt)
      : safeNowMs;

  if (initialEnergy >= maxEnergy) {
    return {
      battleEnergy: maxEnergy,
      battleEnergyUpdatedAt: baseUpdatedAt,
      msUntilNextRecharge: 0,
    };
  }

  const elapsedMs = Math.max(0, safeNowMs - baseUpdatedAt);
  const nextEnergy = regenerateBattleEnergy(initialEnergy, maxEnergy, elapsedMs / 1000);
  const gainedEnergy = Math.max(0, nextEnergy - initialEnergy);
  const intervalsUsed = Math.floor(gainedEnergy / regenPerInterval);

  if (nextEnergy >= maxEnergy) {
    const intervalsToMax = Math.ceil((maxEnergy - initialEnergy) / regenPerInterval);
    const reachedMaxAt = baseUpdatedAt + intervalsToMax * rechargeMs;
    return {
      battleEnergy: maxEnergy,
      battleEnergyUpdatedAt: reachedMaxAt,
      msUntilNextRecharge: 0,
    };
  }

  const nextUpdatedAt = baseUpdatedAt + intervalsUsed * rechargeMs;
  const msUntilNextRecharge = Math.max(0, rechargeMs - Math.max(0, safeNowMs - nextUpdatedAt));

  return {
    battleEnergy: nextEnergy,
    battleEnergyUpdatedAt: nextUpdatedAt,
    msUntilNextRecharge,
  };
}
