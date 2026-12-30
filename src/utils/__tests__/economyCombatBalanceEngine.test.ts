import { describe, expect, it } from 'vitest';
import {
  BALANCE_TUNING_TABLE,
  auditBalanceCurves,
  evaluateDungeonEncounterBalance,
  evaluateResourceTickBalance,
  evaluateTierUpgradeBalance,
} from '../economyCombatBalanceEngine';

describe('economyCombatBalanceEngine (Phase 18 Economy, 5-Tier Upgrade & Dungeon Combat Balancing)', () => {
  it('exposes calibrated 5-tier multipliers and centralized tuning constants', () => {
    expect(BALANCE_TUNING_TABLE.tierUpgrade.costMultipliers).toEqual([1, 1.85, 3.4, 6.2, 11.0]);
    expect(BALANCE_TUNING_TABLE.tierUpgrade.outputMultipliers).toEqual([1, 1.45, 2.05, 2.85, 3.9]);
    expect(Object.isFrozen(BALANCE_TUNING_TABLE)).toBe(true);
    expect(Object.isFrozen(BALANCE_TUNING_TABLE.tierUpgrade.costMultipliers)).toBe(true);
  });

  it('evaluates smooth monotonic 5-tier upgrades and clamps out-of-range inputs', () => {
    const t1 = evaluateTierUpgradeBalance({ baseCost: 100, currentTier: 1, category: 'economy' });
    const t2 = evaluateTierUpgradeBalance({ baseCost: 100, currentTier: 2, category: 'economy' });
    const t3 = evaluateTierUpgradeBalance({ baseCost: 100, currentTier: 3, category: 'economy' });
    const t4 = evaluateTierUpgradeBalance({ baseCost: 100, currentTier: 4, category: 'economy' });
    const t5 = evaluateTierUpgradeBalance({ baseCost: 100, currentTier: 5, category: 'economy' });

    expect(t1).toEqual({
      nextTier: 2,
      goldCost: 185,
      resourceCost: 70,
      outputMultiplier: 1.45,
      isMaxTier: false,
    });
    expect(t2.nextTier).toBe(3);
    expect(t3.nextTier).toBe(4);
    expect(t4.nextTier).toBe(5);
    expect(t1.goldCost).toBeLessThan(t2.goldCost);
    expect(t2.goldCost).toBeLessThan(t3.goldCost);
    expect(t3.goldCost).toBeLessThan(t4.goldCost);
    expect(t4.outputMultiplier).toBe(3.9);

    expect(t5).toEqual({
      nextTier: 5,
      goldCost: 0,
      resourceCost: 0,
      outputMultiplier: 3.9,
      isMaxTier: true,
    });

    // Category differentiation
    const military = evaluateTierUpgradeBalance({
      baseCost: 100,
      currentTier: 2,
      category: 'military',
    });
    const civic = evaluateTierUpgradeBalance({
      baseCost: 100,
      currentTier: 2,
      category: 'civic',
    });
    const spiritual = evaluateTierUpgradeBalance({
      baseCost: 100,
      currentTier: 2,
      category: 'spiritual',
    });
    expect(military.goldCost).toBeGreaterThan(civic.goldCost);
    expect(spiritual.resourceCost).toBeGreaterThan(civic.resourceCost);

    // Non-finite and negative input guards
    const badInputs = evaluateTierUpgradeBalance({
      baseCost: Number.NaN,
      currentTier: Number.POSITIVE_INFINITY,
    });
    expect(badInputs.nextTier).toBe(2);
    expect(badInputs.goldCost).toBe(0);
    expect(badInputs.resourceCost).toBe(0);
    expect(badInputs.isMaxTier).toBe(false);

    const highTier = evaluateTierUpgradeBalance({ baseCost: 100, currentTier: 99 });
    expect(highTier.isMaxTier).toBe(true);
    expect(highTier.nextTier).toBe(5);
  });

  it('guards resource tick production against NaN, negative values, and late-game inflation', () => {
    expect(evaluateResourceTickBalance({ baseRate: 0 })).toBe(0);
    expect(evaluateResourceTickBalance({ baseRate: -50 })).toBe(0);
    expect(evaluateResourceTickBalance({ baseRate: Number.NaN })).toBe(0);
    expect(evaluateResourceTickBalance({ baseRate: Number.POSITIVE_INFINITY })).toBe(0);

    const lowHappy = evaluateResourceTickBalance({
      baseRate: 100,
      tier: 1,
      happinessPct: 0,
      seasonMultiplier: 0.75,
      lawBonusPct: -25,
    });
    const baseline = evaluateResourceTickBalance({
      baseRate: 100,
      tier: 1,
      happinessPct: 75,
      seasonMultiplier: 1.0,
      lawBonusPct: 0,
    });
    const tier5Max = evaluateResourceTickBalance({
      baseRate: 100,
      tier: 5,
      happinessPct: 500,
      seasonMultiplier: 10,
      lawBonusPct: 500,
    });

    expect(lowHappy).toBeGreaterThan(0);
    expect(lowHappy).toBeLessThan(baseline);
    expect(tier5Max).toBeLessThanOrEqual(
      100 * BALANCE_TUNING_TABLE.resourceTick.maxCombinedMultiplier,
    );
    expect(Number.isFinite(tier5Max)).toBe(true);
  });

  it('scales 10-20 room dungeon encounters deterministically with Persian difficulty labels', () => {
    const room1 = evaluateDungeonEncounterBalance({
      roomDepth: 1,
      playerPower: 50,
      isBossRoom: false,
    });
    const room10 = evaluateDungeonEncounterBalance({
      roomDepth: 10,
      playerPower: 150,
      isBossRoom: false,
    });
    const room10Boss = evaluateDungeonEncounterBalance({
      roomDepth: 10,
      playerPower: 150,
      isBossRoom: true,
    });
    const room20Boss = evaluateDungeonEncounterBalance({
      roomDepth: 20,
      playerPower: 2500,
      isBossRoom: true,
    });

    expect(room1.difficultyLabelFa).toBe('متعادل');
    expect(room10.enemyHp).toBeGreaterThan(room1.enemyHp);
    expect(room10Boss.enemyHp).toBeGreaterThan(room10.enemyHp);
    expect(room10Boss.enemyAtk).toBeGreaterThan(room10.enemyAtk);
    expect(room10Boss.lootGold).toBeGreaterThan(room10.lootGold);
    expect(room20Boss.recommendedPower).toBeGreaterThan(room10Boss.recommendedPower);

    // Difficulty tier checks
    const easy = evaluateDungeonEncounterBalance({
      roomDepth: 5,
      playerPower: room10.recommendedPower * 2,
    });
    const challenging = evaluateDungeonEncounterBalance({
      roomDepth: 10,
      playerPower: Math.round(room10.recommendedPower * 0.75),
    });
    const deadly = evaluateDungeonEncounterBalance({
      roomDepth: 15,
      playerPower: 10,
      isBossRoom: true,
    });

    expect(easy.difficultyLabelFa).toBe('آسان');
    expect(challenging.difficultyLabelFa).toBe('چالشی');
    expect(deadly.difficultyLabelFa).toBe('مرگبار');

    // Guard non-finite inputs
    const guarded = evaluateDungeonEncounterBalance({
      roomDepth: Number.NaN,
      playerPower: Number.NEGATIVE_INFINITY,
    });
    expect(Number.isFinite(guarded.enemyHp)).toBe(true);
    expect(guarded.rareDropChance01).toBeGreaterThanOrEqual(0);
    expect(guarded.rareDropChance01).toBeLessThanOrEqual(1);
    expect(guarded.difficultyLabelFa).toBe('مرگبار');
  });

  it('passes deterministic balance curve audit with zero issues', () => {
    const audit = auditBalanceCurves();
    expect(audit.isBalanced).toBe(true);
    expect(audit.issues).toEqual([]);
  });
});
