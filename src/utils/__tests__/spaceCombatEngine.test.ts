import { describe, expect, it } from 'vitest';
import { createSpaceship } from '../spaceshipEngine';
import { createFleet } from '../fleetEngine';
import { createAlienFaction, declareWar } from '../diplomacyEngine';
import {
  SPACE_COMBAT_CONFIG,
  createInitialPlanetaryDefense,
  estimateBattleWinChance,
  getDefenseUpgradeCost,
  rechargePlanetaryShield,
  resolveOrbitalBattle,
  upgradePlanetaryDefense,
} from '../spaceCombatEngine';

describe('spaceCombatEngine (Phase 8 · Module 8.1a)', () => {
  it('1. creates baseline Level-1 planetary defense state cleanly', () => {
    const defense = createInitialPlanetaryDefense();
    expect(defense).toEqual({
      shieldLevel: 1,
      maxShieldHp: 200,
      currentShieldHp: 200,
      orbitalTurrets: 2,
    });
  });

  it('2. upgrades planetary defense when resources are sufficient and scales stats', () => {
    const defense = createInitialPlanetaryDefense();
    const cost = getDefenseUpgradeCost(defense);

    const result = upgradePlanetaryDefense(defense, {
      materials: cost.materials + 50,
      energy: cost.energy + 50,
      gold: cost.gold + 50,
    });

    expect(result.success).toBe(true);
    expect(result.costPaid).toEqual(cost);
    expect(result.updatedDefense.shieldLevel).toBe(2);
    expect(result.updatedDefense.maxShieldHp).toBeGreaterThan(defense.maxShieldHp);
    expect(result.updatedDefense.currentShieldHp).toBe(
      result.updatedDefense.maxShieldHp,
    );
    expect(result.updatedDefense.orbitalTurrets).toBe(4);
  });

  it('3. rejects planetary defense upgrade when resources are insufficient', () => {
    const defense = createInitialPlanetaryDefense();
    const result = upgradePlanetaryDefense(defense, {
      materials: 10,
      energy: 5,
      gold: 0,
    });

    expect(result.success).toBe(false);
    expect(result.updatedDefense).toEqual(defense);
    expect(result.costPaid).toEqual({ materials: 0, energy: 0, gold: 0 });
    expect(result.reasonFa).toBeTruthy();
  });

  it('4. enforces maximum planetary defense shield level cap (Lv.10)', () => {
    const maxedDefense = {
      shieldLevel: SPACE_COMBAT_CONFIG.maxShieldLevel,
      maxShieldHp: 1460,
      currentShieldHp: 1460,
      orbitalTurrets: 20,
    };

    expect(getDefenseUpgradeCost(maxedDefense)).toEqual({
      materials: 0,
      energy: 0,
      gold: 0,
    });

    const result = upgradePlanetaryDefense(maxedDefense, {
      materials: 99999,
      energy: 99999,
      gold: 99999,
    });
    expect(result.success).toBe(false);
    expect(result.updatedDefense.shieldLevel).toBe(10);
  });

  it('5. recharges planetary shield bounded by maxShieldHp and available energy', () => {
    const damagedDefense = {
      shieldLevel: 2,
      maxShieldHp: 340,
      currentShieldHp: 140,
      orbitalTurrets: 4,
    };

    const partial = rechargePlanetaryShield(damagedDefense, 80);
    expect(partial.shieldRestored).toBe(80);
    expect(partial.energySpent).toBe(80);
    expect(partial.remainingEnergy).toBe(0);
    expect(partial.updatedDefense.currentShieldHp).toBe(220);

    const capped = rechargePlanetaryShield(partial.updatedDefense, 500);
    expect(capped.shieldRestored).toBe(120);
    expect(capped.energySpent).toBe(120);
    expect(capped.remainingEnergy).toBe(380);
    expect(capped.updatedDefense.currentShieldHp).toBe(340);
  });

  it('6. clamps win-chance between 0.05 and 0.95 and applies tactic modifiers', () => {
    const s1 = createSpaceship('s1', 'آذرخش', 'corvette');
    const s2 = createSpaceship('s2', 'تندر', 'dreadnought');
    const fleet = createFleet('f1', 'ناوگان اول', 'earth', ['s1', 's2']);
    const emptyFleet = createFleet('f_empty', 'ناوگان خالی', 'earth', []);

    const faction = declareWar(
      createAlienFaction('fac1', 'امپراتوری زارکون', 'warriors', 2),
    );

    const emptyChance = estimateBattleWinChance(
      emptyFleet,
      [s1, s2],
      faction,
      'balanced',
    );
    expect(emptyChance).toBe(0.05);

    const balancedChance = estimateBattleWinChance(
      fleet,
      [s1, s2],
      faction,
      'balanced',
    );
    const aggressiveChance = estimateBattleWinChance(
      fleet,
      [s1, s2],
      faction,
      'aggressive',
    );
    const defensiveChance = estimateBattleWinChance(
      fleet,
      [s1, s2],
      faction,
      'defensive',
    );

    expect(balancedChance).toBeGreaterThanOrEqual(0.05);
    expect(balancedChance).toBeLessThanOrEqual(0.95);
    expect(aggressiveChance).toBeGreaterThan(balancedChance);
    expect(defensiveChance).toBeLessThan(balancedChance);
  });

  it('7. resolves orbital battles deterministically for identical seeds', () => {
    const s1 = createSpaceship('s1', 'شهاب', 'corvette');
    const s2 = createSpaceship('s2', 'کیهان', 'dreadnought');
    const fleet = createFleet('f1', 'ناوگان ضربت', 'earth', ['s1', 's2']);
    const faction = declareWar(
      createAlienFaction('fac1', 'جبهه سایبر', 'warriors', 2),
    );

    const runA = resolveOrbitalBattle(fleet, [s1, s2], faction, 'balanced', 4242);
    const runB = resolveOrbitalBattle(fleet, [s1, s2], faction, 'balanced', 4242);

    expect(runA).toEqual(runB);
    expect(runA.report.playerDamageRatio).toBeGreaterThanOrEqual(0);
    expect(runA.report.playerDamageRatio).toBeLessThanOrEqual(0.75);
  });

  it('8. bounds ship hull damage cleanly (currentHp >= 1) and flags damaged status below 50% HP', () => {
    const lowHpShip = {
      ...createSpaceship('s_low', 'دیده‌بان', 'scout'),
      currentHp: 55, // maxHp is 120, so < 60 after any damage triggers 'damaged'
    };
    const fleet = createFleet('f1', 'ناوگان پیشرو', 'earth', ['s_low']);
    const strongEnemy = declareWar(
      createAlienFaction('fac_boss', 'نگهبانان کهن', 'ancients', 5),
    );

    const result = resolveOrbitalBattle(
      fleet,
      [lowHpShip],
      strongEnemy,
      'aggressive',
      1337,
    );
    const updatedShip = result.updatedShips[0];

    expect(updatedShip.currentHp).toBeGreaterThanOrEqual(1);
    expect(updatedShip.currentHp).toBeLessThan(lowHpShip.currentHp);
    expect(updatedShip.status).toBe('damaged');
  });

  it('9. reduces enemy military power cleanly without ever dropping below 10', () => {
    const dreadnought = createSpaceship('s_dread', 'تایتان', 'dreadnought');
    const fleet = createFleet('f1', 'ناوگان سنگین', 'earth', ['s_dread']);
    const weakFaction = {
      ...declareWar(createAlienFaction('fac_weak', 'راهزنان فضایی', 'traders', 1)),
      militaryPower: 14,
    };

    const result = resolveOrbitalBattle(
      fleet,
      [dreadnought],
      weakFaction,
      'aggressive',
      7,
    );

    expect(result.updatedFaction.militaryPower).toBeGreaterThanOrEqual(10);
    expect(result.updatedFaction.militaryPower).toBeLessThan(14);
    expect(result.report.enemyPowerLost).toBe(
      14 - result.updatedFaction.militaryPower,
    );
  });

  it('10. awards loot and captures enemy colony on decisive orbital siege victory', () => {
    const d1 = createSpaceship('d1', 'تایتان ۱', 'dreadnought');
    const d2 = createSpaceship('d2', 'تایتان ۲', 'dreadnought');
    const fleet = createFleet('f_siege', 'ناوگان محاصره', 'earth', ['d1', 'd2']);
    const targetFaction = {
      ...declareWar(createAlienFaction('fac_target', 'کلونی شورشی', 'traders', 1)),
      militaryPower: 110,
    };

    const result = resolveOrbitalBattle(
      fleet,
      [d1, d2],
      targetFaction,
      'aggressive',
      1,
    );

    expect(result.report.victory).toBe(true);
    expect(result.report.colonyCaptured).toBe(true);
    expect(result.report.loot.gold).toBeGreaterThan(0);
    expect(result.report.loot.materials).toBeGreaterThan(0);
    expect(result.report.loot.energy).toBeGreaterThan(0);
    expect(result.report.summaryFa).toContain('تصرف');
  });
});
