/**
 * Phase 18: Economy, 5-Tier Upgrade & Dungeon Combat Balancing Engine.
 * Pure, deterministic, SSR/test-safe balancing layer with strict Number.isFinite guards.
 */

export type UpgradeBalanceCategory = 'economy' | 'military' | 'civic' | 'spiritual';

export type DungeonDifficultyLabelFa = 'آسان' | 'متعادل' | 'چالشی' | 'مرگبار';

export interface TierUpgradeBalanceParams {
  baseCost: number;
  currentTier: number;
  category?: UpgradeBalanceCategory;
}

export interface TierUpgradeBalanceResult {
  nextTier: number;
  goldCost: number;
  resourceCost: number;
  outputMultiplier: number;
  isMaxTier: boolean;
}

export interface ResourceTickBalanceParams {
  baseRate: number;
  tier?: number;
  happinessPct?: number;
  seasonMultiplier?: number;
  lawBonusPct?: number;
}

export interface DungeonEncounterBalanceParams {
  roomDepth: number;
  playerPower: number;
  isBossRoom?: boolean;
}

export interface DungeonEncounterBalanceResult {
  enemyHp: number;
  enemyAtk: number;
  recommendedPower: number;
  lootGold: number;
  rareDropChance01: number;
  difficultyLabelFa: DungeonDifficultyLabelFa;
}

export interface BalanceAuditResult {
  isBalanced: boolean;
  issues: readonly string[];
}

export const BALANCE_TUNING_TABLE = Object.freeze({
  tierUpgrade: Object.freeze({
    minTier: 1,
    maxTier: 5,
    costMultipliers: Object.freeze([1, 1.85, 3.4, 6.2, 11.0] as const),
    outputMultipliers: Object.freeze([1, 1.45, 2.05, 2.85, 3.9] as const),
    minBaseCost: 1,
    maxBaseCost: 1_000_000,
    resourceCostRatio: 0.4,
    categoryMultipliers: Object.freeze({
      economy: Object.freeze({ gold: 1.0, resource: 0.95 }),
      military: Object.freeze({ gold: 1.12, resource: 1.15 }),
      civic: Object.freeze({ gold: 0.95, resource: 1.0 }),
      spiritual: Object.freeze({ gold: 1.05, resource: 1.1 }),
    } as const),
  }),
  resourceTick: Object.freeze({
    minBaseRate: 0,
    maxBaseRate: 100_000,
    minHappinessPct: 0,
    maxHappinessPct: 100,
    defaultHappinessPct: 75,
    minHappinessMultiplier: 0.6,
    maxHappinessMultiplier: 1.3,
    minSeasonMultiplier: 0.75,
    maxSeasonMultiplier: 1.25,
    defaultSeasonMultiplier: 1.0,
    minLawBonusPct: -25,
    maxLawBonusPct: 45,
    defaultLawBonusPct: 0,
    maxCombinedMultiplier: 5.5,
    maxTickOutput: 500_000,
  }),
  dungeonCombat: Object.freeze({
    minRoomDepth: 1,
    maxRoomDepth: 20,
    standardMinRooms: 10,
    standardMaxRooms: 20,
    baseEnemyHp: 120,
    baseEnemyAtk: 18,
    baseRecommendedPower: 50,
    hpDepthGrowthRate: 1.14,
    atkDepthGrowthRate: 1.11,
    powerDepthGrowthRate: 1.13,
    bossHpMultiplier: 2.15,
    bossAtkMultiplier: 1.45,
    bossPowerMultiplier: 1.65,
    bossLootMultiplier: 2.6,
    baseLootGold: 35,
    lootDepthGrowthRate: 1.12,
    maxLootGold: 50_000,
    baseRareDropChance01: 0.08,
    rareDropDepthStep01: 0.015,
    bossRareDropBonus01: 0.22,
    minRareDropChance01: 0.01,
    maxRareDropChance01: 0.65,
    minCombatTurnRatio: 4,
    maxCombatTurnRatio: 25,
    difficultyRatioThresholds: Object.freeze({
      easyMinRatio: 1.25,
      balancedMinRatio: 0.9,
      challengingMinRatio: 0.65,
    }),
  }),
});

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function resolveCategoryWeights(category?: UpgradeBalanceCategory): {
  readonly gold: number;
  readonly resource: number;
} {
  const weights = BALANCE_TUNING_TABLE.tierUpgrade.categoryMultipliers;
  if (category && Object.prototype.hasOwnProperty.call(weights, category)) {
    return weights[category];
  }
  return weights.economy;
}

/**
 * Evaluates calibrated 5-tier building upgrade costs and output multiplier.
 * Strictly clamped to tiers 1..5 with smooth, non-explosive progression.
 */
export function evaluateTierUpgradeBalance(
  params: TierUpgradeBalanceParams,
): TierUpgradeBalanceResult {
  const cfg = BALANCE_TUNING_TABLE.tierUpgrade;
  const rawTier = Number.isFinite(params.currentTier) ? Math.floor(params.currentTier) : cfg.minTier;
  const clampedTier = clampFinite(rawTier, cfg.minTier, cfg.maxTier, cfg.minTier);
  const isMaxTier = clampedTier >= cfg.maxTier;
  const nextTier = isMaxTier ? cfg.maxTier : clampedTier + 1;
  const outputMultiplier = cfg.outputMultipliers[nextTier - 1] ?? cfg.outputMultipliers[0];

  if (isMaxTier || !Number.isFinite(params.baseCost) || params.baseCost <= 0) {
    return {
      nextTier,
      goldCost: 0,
      resourceCost: 0,
      outputMultiplier,
      isMaxTier,
    };
  }

  const safeBaseCost = clampFinite(
    params.baseCost,
    cfg.minBaseCost,
    cfg.maxBaseCost,
    cfg.minBaseCost,
  );
  const costMultiplier = cfg.costMultipliers[nextTier - 1] ?? cfg.costMultipliers[0];
  const categoryWeights = resolveCategoryWeights(params.category);

  const rawGoldCost = Math.round(safeBaseCost * costMultiplier * categoryWeights.gold);
  const rawResourceCost = Math.round(
    safeBaseCost * costMultiplier * cfg.resourceCostRatio * categoryWeights.resource,
  );

  return {
    nextTier,
    goldCost: Number.isFinite(rawGoldCost) ? Math.max(1, rawGoldCost) : cfg.maxBaseCost,
    resourceCost: Number.isFinite(rawResourceCost) ? Math.max(1, rawResourceCost) : cfg.maxBaseCost,
    outputMultiplier,
    isMaxTier: false,
  };
}

/**
 * Evaluates finite-guarded resource tick production per cycle.
 * Prevents negative rates, NaN, or runaway late-game inflation across stacked modifiers.
 */
export function evaluateResourceTickBalance(params: ResourceTickBalanceParams): number {
  const tierCfg = BALANCE_TUNING_TABLE.tierUpgrade;
  const tickCfg = BALANCE_TUNING_TABLE.resourceTick;

  if (!Number.isFinite(params.baseRate) || params.baseRate <= 0) {
    return 0;
  }

  const safeBaseRate = clampFinite(
    params.baseRate,
    tickCfg.minBaseRate,
    tickCfg.maxBaseRate,
    tickCfg.minBaseRate,
  );

  const rawTier =
    params.tier !== undefined && Number.isFinite(params.tier)
      ? Math.floor(params.tier)
      : tierCfg.minTier;
  const safeTier = clampFinite(rawTier, tierCfg.minTier, tierCfg.maxTier, tierCfg.minTier);
  const tierMultiplier = tierCfg.outputMultipliers[safeTier - 1] ?? 1;

  const safeHappinessPct = clampFinite(
    params.happinessPct ?? tickCfg.defaultHappinessPct,
    tickCfg.minHappinessPct,
    tickCfg.maxHappinessPct,
    tickCfg.defaultHappinessPct,
  );
  const happinessRatio = safeHappinessPct / tickCfg.maxHappinessPct;
  const happinessMultiplier =
    tickCfg.minHappinessMultiplier +
    happinessRatio * (tickCfg.maxHappinessMultiplier - tickCfg.minHappinessMultiplier);

  const safeSeasonMultiplier = clampFinite(
    params.seasonMultiplier ?? tickCfg.defaultSeasonMultiplier,
    tickCfg.minSeasonMultiplier,
    tickCfg.maxSeasonMultiplier,
    tickCfg.defaultSeasonMultiplier,
  );

  const safeLawBonusPct = clampFinite(
    params.lawBonusPct ?? tickCfg.defaultLawBonusPct,
    tickCfg.minLawBonusPct,
    tickCfg.maxLawBonusPct,
    tickCfg.defaultLawBonusPct,
  );
  const lawMultiplier = 1 + safeLawBonusPct / 100;

  const combinedMultiplier = Math.min(
    tickCfg.maxCombinedMultiplier,
    Math.max(0, tierMultiplier * happinessMultiplier * safeSeasonMultiplier * lawMultiplier),
  );

  const rawTick = safeBaseRate * combinedMultiplier;
  if (!Number.isFinite(rawTick) || rawTick <= 0) {
    return 0;
  }

  const cappedTick = Math.min(tickCfg.maxTickOutput, rawTick);
  return Math.round(cappedTick * 100) / 100;
}

/**
 * Evaluates deterministic dungeon combat scaling for 10-20 room dungeons and boss encounters.
 */
export function evaluateDungeonEncounterBalance(
  params: DungeonEncounterBalanceParams,
): DungeonEncounterBalanceResult {
  const cfg = BALANCE_TUNING_TABLE.dungeonCombat;
  const isBossRoom = Boolean(params.isBossRoom);

  const rawDepth = Number.isFinite(params.roomDepth)
    ? Math.floor(params.roomDepth)
    : cfg.minRoomDepth;
  const safeDepth = clampFinite(rawDepth, cfg.minRoomDepth, cfg.maxRoomDepth, cfg.minRoomDepth);
  const depthStep = safeDepth - 1;

  const safePlayerPower =
    Number.isFinite(params.playerPower) && params.playerPower > 0
      ? clampFinite(params.playerPower, 0, 10_000_000, 0)
      : 0;

  const hpScale = Math.pow(cfg.hpDepthGrowthRate, depthStep);
  const atkScale = Math.pow(cfg.atkDepthGrowthRate, depthStep);
  const powerScale = Math.pow(cfg.powerDepthGrowthRate, depthStep);
  const lootScale = Math.pow(cfg.lootDepthGrowthRate, depthStep);

  const enemyHp = Math.max(
    1,
    Math.round(cfg.baseEnemyHp * hpScale * (isBossRoom ? cfg.bossHpMultiplier : 1)),
  );
  const enemyAtk = Math.max(
    1,
    Math.round(cfg.baseEnemyAtk * atkScale * (isBossRoom ? cfg.bossAtkMultiplier : 1)),
  );
  const recommendedPower = Math.max(
    1,
    Math.round(
      cfg.baseRecommendedPower * powerScale * (isBossRoom ? cfg.bossPowerMultiplier : 1),
    ),
  );
  const lootGold = Math.min(
    cfg.maxLootGold,
    Math.max(
      1,
      Math.round(cfg.baseLootGold * lootScale * (isBossRoom ? cfg.bossLootMultiplier : 1)),
    ),
  );

  const rawDropChance =
    cfg.baseRareDropChance01 +
    depthStep * cfg.rareDropDepthStep01 +
    (isBossRoom ? cfg.bossRareDropBonus01 : 0);
  const rareDropChance01 =
    Math.round(
      clampFinite(
        rawDropChance,
        cfg.minRareDropChance01,
        cfg.maxRareDropChance01,
        cfg.baseRareDropChance01,
      ) * 1000,
    ) / 1000;

  const powerRatio = safePlayerPower / Math.max(1, recommendedPower);
  const thresholds = cfg.difficultyRatioThresholds;
  let difficultyLabelFa: DungeonDifficultyLabelFa;
  if (powerRatio >= thresholds.easyMinRatio) {
    difficultyLabelFa = 'آسان';
  } else if (powerRatio >= thresholds.balancedMinRatio) {
    difficultyLabelFa = 'متعادل';
  } else if (powerRatio >= thresholds.challengingMinRatio) {
    difficultyLabelFa = 'چالشی';
  } else {
    difficultyLabelFa = 'مرگبار';
  }

  return {
    enemyHp,
    enemyAtk,
    recommendedPower,
    lootGold,
    rareDropChance01,
    difficultyLabelFa,
  };
}

/**
 * Pure deterministic self-audit confirming monotonic 5-tier cost/output curves,
 * anti-inflation resource bounds, fair dungeon combat ratios, and valid [0, 1] drop chances.
 */
export function auditBalanceCurves(): BalanceAuditResult {
  const issues: string[] = [];
  const tierCfg = BALANCE_TUNING_TABLE.tierUpgrade;
  const tickCfg = BALANCE_TUNING_TABLE.resourceTick;
  const combatCfg = BALANCE_TUNING_TABLE.dungeonCombat;

  // 1. Validate 5-tier cost and output multiplier curves
  if (tierCfg.costMultipliers.length !== 5) {
    issues.push('costMultipliers must define exactly 5 tiers.');
  }
  if (tierCfg.outputMultipliers.length !== 5) {
    issues.push('outputMultipliers must define exactly 5 tiers.');
  }

  for (let i = 0; i < tierCfg.costMultipliers.length; i += 1) {
    const cost = tierCfg.costMultipliers[i];
    const output = tierCfg.outputMultipliers[i];
    if (!Number.isFinite(cost) || cost <= 0) {
      issues.push(`Tier ${i + 1} cost multiplier is non-positive or non-finite.`);
    }
    if (!Number.isFinite(output) || output <= 0) {
      issues.push(`Tier ${i + 1} output multiplier is non-positive or non-finite.`);
    }
    if (i > 0) {
      if (cost <= tierCfg.costMultipliers[i - 1]) {
        issues.push(`Tier ${i + 1} cost multiplier is not strictly increasing.`);
      }
      if (output <= tierCfg.outputMultipliers[i - 1]) {
        issues.push(`Tier ${i + 1} output multiplier is not strictly increasing.`);
      }
      if (cost < output) {
        issues.push(`Tier ${i + 1} cost multiplier drops below output multiplier.`);
      }
    }
  }

  // 2. Validate 5-tier evaluation monotonicity and max-tier clamp
  let prevGoldCost = 0;
  let prevOutputMult = 0;
  for (let tier = 1; tier <= 4; tier += 1) {
    const step = evaluateTierUpgradeBalance({ baseCost: 100, currentTier: tier });
    if (step.isMaxTier || step.nextTier !== tier + 1) {
      issues.push(`Tier ${tier} upgrade did not advance to tier ${tier + 1}.`);
    }
    if (step.goldCost <= prevGoldCost) {
      issues.push(`Tier ${tier} gold cost is not strictly increasing.`);
    }
    if (step.outputMultiplier <= prevOutputMult) {
      issues.push(`Tier ${tier} output multiplier is not strictly increasing.`);
    }
    prevGoldCost = step.goldCost;
    prevOutputMult = step.outputMultiplier;
  }
  const maxStep = evaluateTierUpgradeBalance({ baseCost: 100, currentTier: 5 });
  if (!maxStep.isMaxTier || maxStep.nextTier !== 5 || maxStep.goldCost !== 0) {
    issues.push('Tier 5 max-tier clamp failed.');
  }

  // 3. Validate resource tick bounds and monotonicity
  if (tickCfg.minHappinessMultiplier >= tickCfg.maxHappinessMultiplier) {
    issues.push('Happiness multiplier bounds are inverted.');
  }
  if (tickCfg.minSeasonMultiplier >= tickCfg.maxSeasonMultiplier) {
    issues.push('Season multiplier bounds are inverted.');
  }
  let prevTick = -1;
  for (let tier = 1; tier <= 5; tier += 1) {
    const tick = evaluateResourceTickBalance({
      baseRate: 100,
      tier,
      happinessPct: 75,
      seasonMultiplier: 1.0,
      lawBonusPct: 10,
    });
    if (!Number.isFinite(tick) || tick < 0 || tick > tickCfg.maxTickOutput) {
      issues.push(`Resource tick at tier ${tier} is out of valid bounds.`);
    }
    if (tick <= prevTick) {
      issues.push(`Resource tick at tier ${tier} is not strictly increasing.`);
    }
    prevTick = tick;
  }

  // 4. Validate 1..20 dungeon room scaling, boss ratios, and [0, 1] drop chances
  let prevHp = 0;
  let prevAtk = 0;
  let prevPower = 0;
  let prevLoot = 0;

  for (let depth = combatCfg.minRoomDepth; depth <= combatCfg.maxRoomDepth; depth += 1) {
    const normal = evaluateDungeonEncounterBalance({
      roomDepth: depth,
      playerPower: 100,
      isBossRoom: false,
    });
    const boss = evaluateDungeonEncounterBalance({
      roomDepth: depth,
      playerPower: 100,
      isBossRoom: true,
    });

    if (
      normal.enemyHp <= prevHp ||
      normal.enemyAtk <= prevAtk ||
      normal.recommendedPower <= prevPower ||
      normal.lootGold <= prevLoot
    ) {
      issues.push(`Normal dungeon room depth ${depth} does not scale monotonically.`);
    }

    if (
      boss.enemyHp <= normal.enemyHp ||
      boss.enemyAtk <= normal.enemyAtk ||
      boss.recommendedPower <= normal.recommendedPower ||
      boss.lootGold <= normal.lootGold
    ) {
      issues.push(`Boss room at depth ${depth} does not exceed normal room metrics.`);
    }

    const normalRatio = normal.enemyHp / Math.max(1, normal.enemyAtk);
    const bossRatio = boss.enemyHp / Math.max(1, boss.enemyAtk);
    if (
      normalRatio < combatCfg.minCombatTurnRatio ||
      normalRatio > combatCfg.maxCombatTurnRatio ||
      bossRatio < combatCfg.minCombatTurnRatio ||
      bossRatio > combatCfg.maxCombatTurnRatio
    ) {
      issues.push(`Combat HP/ATK ratio out of fair bounds at depth ${depth}.`);
    }

    if (
      !Number.isFinite(normal.rareDropChance01) ||
      normal.rareDropChance01 < 0 ||
      normal.rareDropChance01 > 1 ||
      !Number.isFinite(boss.rareDropChance01) ||
      boss.rareDropChance01 < 0 ||
      boss.rareDropChance01 > 1
    ) {
      issues.push(`Rare drop probability out of [0, 1] range at depth ${depth}.`);
    }

    const matchedNormal = evaluateDungeonEncounterBalance({
      roomDepth: depth,
      playerPower: normal.recommendedPower,
      isBossRoom: false,
    });
    if (matchedNormal.difficultyLabelFa !== 'متعادل') {
      issues.push(`Matched power at depth ${depth} did not evaluate as متعادل.`);
    }

    prevHp = normal.enemyHp;
    prevAtk = normal.enemyAtk;
    prevPower = normal.recommendedPower;
    prevLoot = normal.lootGold;
  }

  return {
    isBalanced: issues.length === 0,
    issues: Object.freeze(issues),
  };
}
