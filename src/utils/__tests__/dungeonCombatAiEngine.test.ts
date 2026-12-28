import { describe, expect, it } from 'vitest';
import {
  stepDungeonCombatAiInPlace,
  type DungeonCombatUnitLike,
} from '../dungeonCombatAiEngine';

function makeUnit(overrides: Partial<DungeonCombatUnitLike>): DungeonCombatUnitLike {
  return {
    id: overrides.id ?? 'unit',
    team: overrides.team ?? 'player',
    kind: overrides.kind ?? 'hero',
    weaponRole: overrides.weaponRole ?? 'melee',
    x: overrides.x ?? 0,
    z: overrides.z ?? 0,
    facingYaw: 0,
    radius: overrides.radius ?? 0.55,
    hp: overrides.hp ?? 200,
    maxHp: overrides.maxHp ?? 200,
    damage: overrides.damage ?? 25,
    attackRange: overrides.attackRange ?? 1.9,
    attackCooldown: overrides.attackCooldown ?? 0.85,
    cooldownTimer: overrides.cooldownTimer ?? 0.2,
    moveSpeed: overrides.moveSpeed ?? 3.6,
    alive: overrides.alive ?? true,
    deathTimer: 0,
    attackAnimTimer: 0,
    hitFlashTimer: 0,
    walkPhase: 0,
  };
}

describe('dungeonCombatAiEngine — active enemy pursuit & attack loop', () => {
  it('moves enemies and boss into range and deals real HP damage to player units over multiple ticks', () => {
    const hero = makeUnit({
      id: 'hero_1',
      team: 'player',
      kind: 'hero',
      x: 0,
      z: 6.5,
      hp: 600,
      maxHp: 600,
      damage: 10,
      attackRange: 1.8,
      moveSpeed: 0.4, // hold near south spawn so we test enemy pursuit
    });
    const guardianA = makeUnit({
      id: 'g_1',
      team: 'enemy',
      kind: 'guardian',
      x: -0.4,
      z: -4.5,
      hp: 250,
      maxHp: 250,
      damage: 22,
      attackRange: 1.8,
      attackCooldown: 0.7,
      cooldownTimer: 0.25,
      moveSpeed: 3.4,
    });
    const guardianB = makeUnit({
      id: 'g_2',
      team: 'enemy',
      kind: 'guardian',
      x: 0.4,
      z: -4.5,
      hp: 250,
      maxHp: 250,
      damage: 22,
      attackRange: 1.8,
      attackCooldown: 0.7,
      cooldownTimer: 0.35,
      moveSpeed: 3.4,
    });
    const boss = makeUnit({
      id: 'boss_1',
      team: 'enemy',
      kind: 'boss',
      x: 0,
      z: -6.2,
      radius: 0.85,
      hp: 800,
      maxHp: 800,
      damage: 40,
      attackRange: 2.3,
      attackCooldown: 0.9,
      cooldownTimer: 0.45,
      moveSpeed: 3.0,
    });

    const units = [hero, guardianA, guardianB, boss];
    const startHeroHp = hero.hp;
    const startBossZ = boss.z;
    let enemyAttacksFired = 0;

    // Simulate 180 fixed ticks @ 0.05s = 9s
    for (let tick = 0; tick < 180; tick += 1) {
      stepDungeonCombatAiInPlace(units, 0.05, {
        rng: () => 0.5, // deterministic non-crit
        onAttack: (attacker, target, damage) => {
          target.hp = Math.max(0, target.hp - damage);
          target.hitFlashTimer = 0.16;
          if (target.hp <= 0) target.alive = false;
          if (attacker.team === 'enemy') {
            enemyAttacksFired += 1;
          }
        },
      });
    }

    expect(boss.z).toBeGreaterThan(startBossZ + 4);
    expect(enemyAttacksFired).toBeGreaterThan(4);
    expect(hero.hp).toBeLessThan(startHeroHp);
    expect(hero.hitFlashTimer >= 0).toBe(true);
    expect(Number.isFinite(hero.hp)).toBe(true);
    expect(Number.isFinite(boss.x)).toBe(true);
    expect(Number.isFinite(boss.z)).toBe(true);
  });

  it('prevents deadlock even under severe slow debuff (enemySlowMultiplier: 0.2 floored to 0.35)', () => {
    const hero = makeUnit({
      id: 'hero_1',
      team: 'player',
      kind: 'hero',
      x: 0,
      z: 2.0,
      hp: 500,
      maxHp: 500,
      damage: 5,
      moveSpeed: 0.8,
    });
    const guardian = makeUnit({
      id: 'g_1',
      team: 'enemy',
      kind: 'guardian',
      x: 0,
      z: -3.5,
      hp: 300,
      maxHp: 300,
      damage: 20,
      attackRange: 1.9,
      attackCooldown: 0.65,
      cooldownTimer: 0.25,
      moveSpeed: 3.5,
    });

    const units = [hero, guardian];
    const startZ = guardian.z;
    let enemyHits = 0;

    for (let tick = 0; tick < 200; tick += 1) {
      stepDungeonCombatAiInPlace(units, 0.05, {
        enemySlowMultiplier: 0.2,
        minEnemyCadence: 0.35,
        rng: () => 0.4,
        onAttack: (attacker, target, damage) => {
          target.hp = Math.max(0, target.hp - damage);
          target.hitFlashTimer = 0.16;
          if (attacker.team === 'enemy') enemyHits += 1;
        },
      });
    }

    expect(guardian.z).toBeGreaterThan(startZ + 1.5);
    expect(enemyHits).toBeGreaterThan(0);
    expect(hero.hp).toBeLessThan(500);
  });

  it('guards against boss getting trapped directly behind stationary guardians', () => {
    const hero = makeUnit({
      id: 'hero_1',
      team: 'player',
      kind: 'hero',
      x: 0,
      z: 2.2,
      hp: 900,
      maxHp: 900,
      damage: 2,
      moveSpeed: 0.8,
    });
    const guard1 = makeUnit({
      id: 'g_1',
      team: 'enemy',
      kind: 'guardian',
      x: -0.35,
      z: -1.0,
      moveSpeed: 0.8,
      attackRange: 0.8,
      damage: 1,
    });
    const guard2 = makeUnit({
      id: 'g_2',
      team: 'enemy',
      kind: 'guardian',
      x: 0.35,
      z: -1.0,
      moveSpeed: 0.8,
      attackRange: 0.8,
      damage: 1,
    });
    const boss = makeUnit({
      id: 'boss_1',
      team: 'enemy',
      kind: 'boss',
      x: 0,
      z: -2.2,
      radius: 0.85,
      moveSpeed: 3.2,
      attackRange: 2.0,
      cooldownTimer: 0.2,
      damage: 35,
    });

    const units = [hero, guard1, guard2, boss];
    const startBossZ = boss.z;
    for (let tick = 0; tick < 80; tick += 1) {
      stepDungeonCombatAiInPlace(units, 0.05, {
        rng: () => 0.5,
        onAttack: (_attacker, target, damage) => {
          target.hp = Math.max(0, target.hp - damage);
          target.hitFlashTimer = 0.16;
        },
      });
    }

    expect(boss.z).toBeGreaterThan(startBossZ + 1.5);
    expect(hero.hp).toBeLessThan(900);
  });

  it('recovers safely from NaN/Infinity unit coordinates and non-finite simDt', () => {
    const hero = makeUnit({
      id: 'hero_1',
      team: 'player',
      x: Number.NaN,
      z: Number.POSITIVE_INFINITY,
      hp: 200,
    });
    const enemy = makeUnit({
      id: 'enemy_1',
      team: 'enemy',
      kind: 'guardian',
      x: Number.NEGATIVE_INFINITY,
      z: Number.NaN,
      hp: 200,
    });

    expect(stepDungeonCombatAiInPlace([hero, enemy], Number.NaN)).toBe(0);
    stepDungeonCombatAiInPlace([hero, enemy], 0.05, { rng: () => 0.5 });

    expect(Number.isFinite(hero.x)).toBe(true);
    expect(Number.isFinite(hero.z)).toBe(true);
    expect(Number.isFinite(enemy.x)).toBe(true);
    expect(Number.isFinite(enemy.z)).toBe(true);
  });
});
