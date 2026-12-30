import { describe, expect, it } from 'vitest';
import {
  applyDefendMitigation,
  BATTLE_ACTION_DESCRIPTORS,
  buildTacticalRetreatSummary,
  computeFairEnemyBalance,
  computePowerDeficitMultiplier,
  computeSafeSoldierStrikeDamage,
  consumeDefendStance,
  createInitialBattleTacticalState,
  DEFAULT_ATTACK_ENERGY_GAIN,
  DEFAULT_DEFEND_DAMAGE_REDUCTION,
  DEFAULT_DEFEND_ENERGY_GAIN,
  DEFAULT_SKILL_COOLDOWN_TURNS,
  DEFAULT_SKILL_ENERGY_COST,
  evaluateSkillAvailability,
  resolveBattleAction,
  simulateDeterministicSkirmish,
  type BattleActionType,
} from '../battleTacticsEngine';

describe('battleTacticsEngine — 4 distinct battle actions & tactical rules', () => {
  it('provides concise non-empty Persian labels, 1-line hints, and tooltips for all 4 actions', () => {
    const actions: BattleActionType[] = ['attack', 'skill', 'defend', 'retreat'];
    for (const action of actions) {
      const desc = BATTLE_ACTION_DESCRIPTORS[action];
      expect(desc.id).toBe(action);
      expect(desc.labelFa.trim().length).toBeGreaterThan(0);
      expect(desc.shortHintFa.trim().length).toBeGreaterThan(0);
      expect(desc.shortHintFa).not.toContain('\n');
      expect(desc.tooltipFa.trim().length).toBeGreaterThan(10);
    }
  });

  it('attack deals steady direct damage, grants energy, clears defend stance, and ticks skill cooldown', () => {
    const state = createInitialBattleTacticalState({
      energy: 40,
      skillCooldownTurns: 2,
      defendActive: true,
    });
    const res = resolveBattleAction({
      action: 'attack',
      state,
      heroName: 'آرش',
      heroAttackPower: 60,
      heroDefensePower: 30,
      heroClassKey: 'warrior',
      livingTeamMaxHp: 400,
      randomRoll: 0.5,
    });

    expect(res.allowed).toBe(true);
    expect(res.action).toBe('attack');
    expect(res.isSpecialSkill).toBe(false);
    expect(res.damageDealt).toBeGreaterThan(0);
    expect(res.healAmount).toBe(0);
    expect(res.nextState.energy).toBe(40 + DEFAULT_ATTACK_ENERGY_GAIN);
    expect(res.nextState.skillCooldownTurns).toBe(1);
    expect(res.nextState.defendActive).toBe(false);
  });

  it('skill deals stronger damage than attack, consumes energy, starts cooldown, and blocks when unavailable', () => {
    const state = createInitialBattleTacticalState({
      energy: 70,
      skillCooldownTurns: 0,
    });
    const attackRes = resolveBattleAction({
      action: 'attack',
      state,
      heroName: 'آرش',
      heroAttackPower: 60,
      heroDefensePower: 30,
      heroClassKey: 'warrior',
      livingTeamMaxHp: 400,
      randomRoll: 0.5,
    });
    const skillRes = resolveBattleAction({
      action: 'skill',
      state,
      heroName: 'آرش',
      heroAttackPower: 60,
      heroDefensePower: 30,
      heroClassKey: 'warrior',
      livingTeamMaxHp: 400,
      randomRoll: 0.5,
    });

    expect(skillRes.allowed).toBe(true);
    expect(skillRes.isSpecialSkill).toBe(true);
    expect(skillRes.damageDealt).toBeGreaterThan(attackRes.damageDealt);
    expect(skillRes.nextState.energy).toBe(70 - DEFAULT_SKILL_ENERGY_COST);
    expect(skillRes.nextState.skillCooldownTurns).toBe(DEFAULT_SKILL_COOLDOWN_TURNS);
    expect(skillRes.vfxKind).toBe('skill_burst');

    // Immediately trying skill again must be blocked by cooldown
    const blockedByCooldown = resolveBattleAction({
      action: 'skill',
      state: skillRes.nextState,
      heroAttackPower: 60,
      heroDefensePower: 30,
      heroClassKey: 'warrior',
      livingTeamMaxHp: 400,
    });
    expect(blockedByCooldown.allowed).toBe(false);
    expect(blockedByCooldown.damageDealt).toBe(0);
    expect(blockedByCooldown.blockedReasonFa).toContain('بازیابی');

    // Trying skill with insufficient energy must be blocked
    const lowEnergyState = createInitialBattleTacticalState({
      energy: 10,
      skillCooldownTurns: 0,
    });
    const avail = evaluateSkillAvailability(lowEnergyState);
    expect(avail.available).toBe(false);
    expect(avail.reasonFa).toContain('انرژی');
  });

  it('guardian skill grants shield/heal AND still deals wave damage', () => {
    const state = createInitialBattleTacticalState({ energy: 80, skillCooldownTurns: 0 });
    const res = resolveBattleAction({
      action: 'skill',
      state,
      heroName: 'نگهبان',
      heroAttackPower: 50,
      heroDefensePower: 65,
      heroClassKey: 'guardian',
      livingTeamMaxHp: 500,
    });

    expect(res.allowed).toBe(true);
    expect(res.isSpecialSkill).toBe(true);
    expect(res.shieldGain).toBeGreaterThan(0);
    expect(res.healAmount).toBeGreaterThan(0);
    expect(res.damageDealt).toBeGreaterThan(0);
    expect(res.nextState.defendActive).toBe(true);
    expect(res.nextState.energy).toBe(80 - DEFAULT_SKILL_ENERGY_COST);
  });

  it('defend activates 65% mitigation, heals partially, boosts shield/energy, and consumes cleanly', () => {
    const state = createInitialBattleTacticalState({ energy: 30, skillCooldownTurns: 1 });
    const res = resolveBattleAction({
      action: 'defend',
      state,
      heroName: 'سارا',
      heroAttackPower: 45,
      heroDefensePower: 40,
      heroClassKey: 'mage',
      livingTeamMaxHp: 400,
    });

    expect(res.allowed).toBe(true);
    expect(res.damageDealt).toBe(0);
    expect(res.healAmount).toBeGreaterThan(0);
    expect(res.shieldGain).toBeGreaterThan(0);
    expect(res.damageReductionRatio).toBeCloseTo(DEFAULT_DEFEND_DAMAGE_REDUCTION, 5);
    expect(res.nextState.defendActive).toBe(true);
    expect(res.nextState.energy).toBe(30 + DEFAULT_DEFEND_ENERGY_GAIN);
    expect(res.nextState.skillCooldownTurns).toBe(0);

    const rawIncoming = 100;
    const unmitigated = applyDefendMitigation(rawIncoming, false);
    const mitigated = applyDefendMitigation(rawIncoming, res.nextState.defendActive);
    expect(unmitigated).toBe(100);
    expect(mitigated).toBe(35);

    const afterTurn = consumeDefendStance(res.nextState);
    expect(afterTurn.defendActive).toBe(false);
    expect(afterTurn.energy).toBe(res.nextState.energy);
  });

  it('retreat preserves remaining heroes and soldiers safely instead of wiping them', () => {
    const state = createInitialBattleTacticalState({ defendActive: true });
    const res = resolveBattleAction({
      action: 'retreat',
      state,
      heroName: 'آرش',
      heroAttackPower: 50,
      heroDefensePower: 30,
      heroClassKey: 'warrior',
      livingTeamMaxHp: 300,
    });
    expect(res.allowed).toBe(true);
    expect(res.vfxKind).toBe('retreat');
    expect(res.damageDealt).toBe(0);
    expect(res.nextState.defendActive).toBe(false);

    const summary = buildTacticalRetreatSummary({
      livingHeroesCount: 3,
      totalHeroesCount: 4,
      livingSoldiersCount: 18,
      totalSoldiersCount: 25,
    });
    expect(summary.outcome).toBe('RETREAT');
    expect(summary.preservedHeroes).toBe(3);
    expect(summary.preservedSoldiers).toBe(18);
    expect(summary.summaryFa).toContain('عقب‌نشینی تاکتیکی');

    // Clamps overflow and non-finite inputs safely
    const clamped = buildTacticalRetreatSummary({
      livingHeroesCount: 99,
      totalHeroesCount: 4,
      livingSoldiersCount: Number.NaN,
      totalSoldiersCount: 10,
    });
    expect(clamped.preservedHeroes).toBe(4);
    expect(clamped.preservedSoldiers).toBe(0);
  });
});

describe('battleTacticsEngine — safe soldier strike caps & fair win/loss balance', () => {
  it('never instant-kills 100-HP visual soldiers in a single skill strike and handles non-finite inputs', () => {
    const skillMelee = computeSafeSoldierStrikeDamage({
      heroPower: 99999,
      soldierMaxHp: 100,
      isSpecialSkill: true,
      isMelee: true,
    });
    expect(skillMelee.damagePerSoldier).toBeGreaterThanOrEqual(18);
    expect(skillMelee.damagePerSoldier).toBeLessThan(100);
    expect(skillMelee.maxTargets).toBeLessThanOrEqual(8);
    expect(skillMelee.maxTargets).toBeGreaterThanOrEqual(1);

    const normalRanged = computeSafeSoldierStrikeDamage({
      heroPower: Number.NaN,
      soldierMaxHp: Number.POSITIVE_INFINITY,
      isSpecialSkill: false,
      isMelee: false,
      maxTargetCap: -5,
    });
    expect(Number.isFinite(normalRanged.damagePerSoldier)).toBe(true);
    expect(normalRanged.damagePerSoldier).toBeGreaterThanOrEqual(18);
    expect(normalRanged.damagePerSoldier).toBeLessThan(100);
    expect(normalRanged.maxTargets).toBe(1);
    expect(normalRanged.aoeRadius).toBeLessThan(skillMelee.aoeRadius);
  });

  it('keeps enemy HP balanced within fair tier envelopes without runaway inflation', () => {
    const squadHp = 400;
    const normal = computeFairEnemyBalance({
      squadPower: 140,
      squadHp,
      stageLevel: 3,
      difficultyTier: 'normal',
      rawMaxHp: 99999, // inflated raw enemy HP must be brought down into fair envelope
      rawAttackPower: 9999,
    });
    expect(normal.maxHp).toBeGreaterThanOrEqual(Math.ceil(squadHp * 0.78));
    expect(normal.maxHp).toBeLessThanOrEqual(Math.floor(squadHp * 1.2));
    expect(normal.attackPower).toBeLessThanOrEqual(Math.round(squadHp * 0.21));
    expect(normal.estimatedWinChance).toBeGreaterThan(0.05);
    expect(normal.estimatedWinChance).toBeLessThan(0.95);

    const boss = computeFairEnemyBalance({
      squadPower: 140,
      squadHp,
      stageLevel: 3,
      difficultyTier: 'boss',
      rawMaxHp: 10, // under-inflated raw boss HP must be brought up so boss stays meaningful
      rawAttackPower: 1,
    });
    expect(boss.maxHp).toBeGreaterThanOrEqual(Math.ceil(squadHp * 1.45));
    expect(boss.maxHp).toBeLessThanOrEqual(Math.floor(squadHp * 2.15));
    expect(boss.maxHp).toBeGreaterThan(normal.maxHp);

    // Non-finite inputs must never produce NaN/Infinity
    const sanitized = computeFairEnemyBalance({
      squadPower: Number.NaN,
      squadHp: Number.NEGATIVE_INFINITY,
      stageLevel: Number.POSITIVE_INFINITY,
      difficultyTier: 'elite',
      rawMaxHp: Number.NaN,
      rawAttackPower: Number.NaN,
    });
    expect(Number.isFinite(sanitized.maxHp)).toBe(true);
    expect(Number.isFinite(sanitized.attackPower)).toBe(true);
    expect(Number.isFinite(sanitized.recommendedPower)).toBe(true);
    expect(Number.isFinite(sanitized.estimatedWinChance)).toBe(true);
  });

  it('produces real DEFEAT for underpowered or reckless squads and VICTORY for strong tactical squads', () => {
    const strongVictory = simulateDeterministicSkirmish({
      playerHp: 450,
      playerAttack: 65,
      playerDefense: 45,
      enemyHp: 420,
      enemyAttack: 38,
      strategy: 'balanced',
    });
    expect(strongVictory.outcome).toBe('VICTORY');
    expect(strongVictory.remainingEnemyHp).toBe(0);
    expect(strongVictory.remainingPlayerHp).toBeGreaterThan(0);

    const weakDefeat = simulateDeterministicSkirmish({
      playerHp: 200,
      playerAttack: 22,
      playerDefense: 12,
      enemyHp: 580,
      enemyAttack: 52,
      strategy: 'reckless',
    });
    expect(weakDefeat.outcome).toBe('DEFEAT');
    expect(weakDefeat.remainingPlayerHp).toBe(0);
    expect(weakDefeat.remainingEnemyHp).toBeGreaterThan(0);

    // Defending against an even match outperforms reckless attack-only play
    const recklessLoss = simulateDeterministicSkirmish({
      playerHp: 320,
      playerAttack: 38,
      playerDefense: 34,
      enemyHp: 470,
      enemyAttack: 58,
      strategy: 'reckless',
    });
    const balancedRun = simulateDeterministicSkirmish({
      playerHp: 320,
      playerAttack: 38,
      playerDefense: 34,
      enemyHp: 470,
      enemyAttack: 58,
      strategy: 'balanced',
    });
    expect(recklessLoss.outcome).toBe('DEFEAT');
    expect(
      balancedRun.outcome === 'VICTORY' ||
        balancedRun.remainingEnemyHp < recklessLoss.remainingEnemyHp ||
        balancedRun.turns > recklessLoss.turns,
    ).toBe(true);
  });

  it('amplifies enemy attack when squad power trails recommended stage power and sanitizes non-finite inputs', () => {
    expect(computePowerDeficitMultiplier(180, 120)).toBe(1);
    expect(computePowerDeficitMultiplier(120, 120)).toBe(1);
    const mildDeficit = computePowerDeficitMultiplier(90, 120);
    const severeDeficit = computePowerDeficitMultiplier(40, 160);
    expect(mildDeficit).toBeGreaterThan(1);
    expect(severeDeficit).toBeGreaterThan(mildDeficit);
    expect(severeDeficit).toBeLessThanOrEqual(1.85);
    expect(computePowerDeficitMultiplier(Number.NaN, Number.POSITIVE_INFINITY)).toBe(1);

    const strongSquad = computeFairEnemyBalance({
      squadPower: 420,
      squadHp: 420,
      stageLevel: 4,
      difficultyTier: 'elite',
      rawMaxHp: 400,
      rawAttackPower: 40,
    });
    const weakSquad = computeFairEnemyBalance({
      squadPower: 80,
      squadHp: 420,
      stageLevel: 4,
      difficultyTier: 'elite',
      rawMaxHp: 400,
      rawAttackPower: 40,
    });
    expect(weakSquad.attackPower).toBeGreaterThan(strongSquad.attackPower);
    expect(weakSquad.estimatedWinChance).toBeLessThan(strongSquad.estimatedWinChance);
  });
});
