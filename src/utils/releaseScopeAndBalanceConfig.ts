/**
 * Phase 17 (Release v1.0 Scope Management) & Phase 18 (Economy & Combat Balancing).
 * Pure, deterministic configuration and math helpers with zero side effects.
 */

export interface ReleaseV1FeatureFlags {
  enableStockMarket: boolean;
  enableOnlineAuction: boolean;
  enableGeneticEngineering: boolean;
  enableCosmicTournament: boolean;
  releaseLabelFa: string;
}

export type ReleaseV1FeatureKey = keyof Omit<ReleaseV1FeatureFlags, 'releaseLabelFa'>;

export interface GameBalanceCurveConfig {
  resourceProductionMultiplier: number;
  upgradeCostGrowthBase: number;
  dungeonEnemyPowerScale: number;
  hunterRewardScale: number;
  lawMinigamePassThreshold: number;
}

const MAX_UPGRADE_LEVEL = 5;
const MAX_DUNGEON_LEVEL = 100;
const MAX_BALANCED_CITIES = 50;

export const RELEASE_V1_FEATURE_FLAGS: Readonly<ReleaseV1FeatureFlags> = Object.freeze({
  enableStockMarket: false,
  enableOnlineAuction: false,
  enableGeneticEngineering: false,
  enableCosmicTournament: false,
  releaseLabelFa: 'نسخه ۱.۰ — هسته پایدار',
});

export function isFeatureEnabledInV1(featureKey: ReleaseV1FeatureKey): boolean {
  return Boolean(RELEASE_V1_FEATURE_FLAGS[featureKey]);
}

export const GAME_BALANCE_V1: Readonly<GameBalanceCurveConfig> = Object.freeze({
  resourceProductionMultiplier: 1.0,
  upgradeCostGrowthBase: 1.65,
  dungeonEnemyPowerScale: 1.18,
  hunterRewardScale: 1.12,
  lawMinigamePassThreshold: 70,
});

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes smooth 5-level building upgrade costs guarded against non-finite inputs and overflow.
 */
export function getBalancedUpgradeCost(baseCost: number, currentLevel: number): number {
  if (!Number.isFinite(baseCost) || baseCost <= 0) {
    return 0;
  }

  const safeBase = clampFinite(baseCost, 1, 1_000_000_000, 1);
  const safeLevel = Math.floor(clampFinite(currentLevel, 1, MAX_UPGRADE_LEVEL, 1));
  const scaled = Math.round(
    safeBase * Math.pow(GAME_BALANCE_V1.upgradeCostGrowthBase, safeLevel - 1)
  );

  return Number.isFinite(scaled) ? Math.max(1, scaled) : Number.MAX_SAFE_INTEGER;
}

/**
 * Smoothly scales dungeon and boss power so tactical scan bonuses (+10%), weapons,
 * and elixirs remain impactful across early, mid, and late tiers without runaway spikes.
 */
export function getBalancedEnemyPower(
  basePower: number,
  dungeonLevel: number,
  isBoss = false,
  isSecretBoss = false
): number {
  if (!Number.isFinite(basePower) || basePower <= 0) {
    return 0;
  }

  const safeBase = clampFinite(basePower, 1, 100_000_000, 1);
  const safeLevel = Math.floor(clampFinite(dungeonLevel, 1, MAX_DUNGEON_LEVEL, 1));

  // Smooth exponential growth through tier 15, tapering to linear growth beyond to prevent runaway spikes.
  const coreExpSteps = Math.min(safeLevel - 1, 14);
  const lateLinearSteps = Math.max(0, safeLevel - 15);
  const levelMultiplier =
    Math.pow(GAME_BALANCE_V1.dungeonEnemyPowerScale, coreExpSteps) *
    (1 + lateLinearSteps * 0.12);

  const bossMultiplier = isSecretBoss ? 1.85 : isBoss ? 1.45 : 1.0;
  const scaled = Math.round(safeBase * levelMultiplier * bossMultiplier);

  return Number.isFinite(scaled) ? Math.max(1, scaled) : Number.MAX_SAFE_INTEGER;
}

/**
 * Applies diminishing-return anti-inflation scaling across up to 50 cities (10x world scale)
 * modulated by city morale percentage (0-100).
 */
export function getBalancedResourceTick(
  baseRate: number,
  cityCount: number,
  moralePct: number
): number {
  if (!Number.isFinite(baseRate) || baseRate <= 0) {
    return 0;
  }

  const safeCities = Math.floor(clampFinite(cityCount, 0, MAX_BALANCED_CITIES, 0));
  if (safeCities <= 0) {
    return 0;
  }

  const safeRate = clampFinite(baseRate, 0, 1_000_000_000, 0);
  const safeMorale = clampFinite(moralePct, 0, 100, 50);

  // Diminishing returns across 50 cities: 1 -> 1.0x, 10 -> 5.25x, 50 -> 16.72x.
  const effectiveCityScale = Math.pow(safeCities, 0.72);
  // Morale modifier ranges smoothly from 0.65x (0%) to 1.25x (100%).
  const moraleMultiplier = 0.65 + (safeMorale / 100) * 0.6;

  const rawTick =
    safeRate *
    effectiveCityScale *
    moraleMultiplier *
    GAME_BALANCE_V1.resourceProductionMultiplier;

  if (!Number.isFinite(rawTick) || rawTick <= 0) {
    return 0;
  }

  return Math.round(rawTick * 100) / 100;
}
