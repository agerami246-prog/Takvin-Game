import { describe, expect, it } from 'vitest';
import {
  applyHeroXpGain,
  BATTLE_ENERGY_CONFIG,
  canStartBattleWithEnergy,
  consumeBattleEnergy,
  getBattleEnergyCost,
  getDungeonFloorHeroXp,
  getXpRequiredForLevel,
  HERO_XP_CONFIG,
  regenerateBattleEnergy,
  resolveBattleEnergyState,
} from '../rpgProgression';
import { addHeroXp, getXpRequiredForNextLevel } from '../../data/heroes';
import {
  BATTLE_ENERGY_RECHARGE_MS,
  BATTLE_ENERGY_REFILL_DIAMOND_COST,
  MAX_BATTLE_ENERGY,
  resolveBattleEnergyState as dailyQuestsResolveBattleEnergyState,
} from '../../data/dailyQuests';
import type { Hero } from '../../types/game';

describe('rpgProgression', () => {
  describe('getXpRequiredForLevel', () => {
    it('matches backward-compatible hero XP curve anchor points and delegates identically from heroes.ts', () => {
      expect(getXpRequiredForLevel(1)).toBe(150);
      expect(getXpRequiredForLevel(2)).toBe(218);
      expect(getXpRequiredForLevel(3)).toBe(315);
      expect(getXpRequiredForLevel(4)).toBe(457);
      expect(getXpRequiredForLevel(10)).toBe(4250);

      for (let level = 1; level <= 20; level += 1) {
        expect(getXpRequiredForNextLevel(level)).toBe(getXpRequiredForLevel(level));
      }
    });

    it('scales strictly monotonically across playable levels and stays finite at extreme high levels', () => {
      let prev = getXpRequiredForLevel(1);
      for (let level = 2; level <= 50; level += 1) {
        const current = getXpRequiredForLevel(level);
        expect(Number.isFinite(current)).toBe(true);
        expect(Number.isInteger(current)).toBe(true);
        expect(current).toBeGreaterThan(prev);
        prev = current;
      }

      const extreme = getXpRequiredForLevel(1000);
      expect(Number.isFinite(extreme)).toBe(true);
      expect(extreme).toBe(Number.MAX_SAFE_INTEGER);
    });

    it('sanitizes 0, negative, fractional, NaN, and Infinity level inputs cleanly', () => {
      expect(getXpRequiredForLevel(0)).toBe(150);
      expect(getXpRequiredForLevel(-5)).toBe(150);
      expect(getXpRequiredForLevel(2.9)).toBe(getXpRequiredForLevel(2));
      expect(getXpRequiredForLevel(Number.NaN)).toBe(150);
      expect(getXpRequiredForLevel(Number.POSITIVE_INFINITY)).toBe(150);
      expect(getXpRequiredForLevel(Number.NEGATIVE_INFINITY)).toBe(150);
    });
  });

  describe('applyHeroXpGain', () => {
    it('adds XP below threshold without leveling up', () => {
      const result = applyHeroXpGain(1, 20, 50);
      expect(result).toEqual({
        level: 1,
        xp: 70,
        xpToNext: 150,
        levelsGained: 0,
      });
    });

    it('levels up once cleanly on exact threshold and carries over excess XP', () => {
      const exact = applyHeroXpGain(1, 100, 50);
      expect(exact).toEqual({
        level: 2,
        xp: 0,
        xpToNext: getXpRequiredForLevel(2),
        levelsGained: 1,
      });

      const withCarry = applyHeroXpGain(1, 100, 95);
      expect(withCarry).toEqual({
        level: 2,
        xp: 45,
        xpToNext: getXpRequiredForLevel(2),
        levelsGained: 1,
      });
    });

    it('handles multi-level-up carry-over accurately in a single XP grant', () => {
      // Lv 1 requires 150, Lv 2 requires 218, Lv 3 requires 315 -> total to reach Lv 4 is 683
      // Starting at Lv 1, 100 XP + 620 XP = 720 XP -> Lv 4 with 37 XP remaining
      const result = applyHeroXpGain(1, 100, 620);
      expect(result).toEqual({
        level: 4,
        xp: 37,
        xpToNext: getXpRequiredForLevel(4),
        levelsGained: 3,
      });
    });

    it('handles 0, negative, NaN, and Infinity XP gains with zero negative or NaN states', () => {
      expect(applyHeroXpGain(2, 40, 0)).toEqual({
        level: 2,
        xp: 40,
        xpToNext: getXpRequiredForLevel(2),
        levelsGained: 0,
      });

      expect(applyHeroXpGain(2, 40, -500)).toEqual({
        level: 2,
        xp: 40,
        xpToNext: getXpRequiredForLevel(2),
        levelsGained: 0,
      });

      expect(applyHeroXpGain(Number.NaN, Number.NaN, Number.NaN)).toEqual({
        level: 1,
        xp: 0,
        xpToNext: getXpRequiredForLevel(1),
        levelsGained: 0,
      });

      expect(applyHeroXpGain(-3, -25, Number.POSITIVE_INFINITY)).toEqual({
        level: 1,
        xp: 0,
        xpToNext: getXpRequiredForLevel(1),
        levelsGained: 0,
      });
    });

    it('handles high-level progression and respects optional maxLevel cap cleanly', () => {
      const highLevel = applyHeroXpGain(25, 10, getXpRequiredForLevel(25) + 50);
      expect(highLevel.level).toBe(26);
      expect(highLevel.xp).toBe(60);
      expect(highLevel.xpToNext).toBe(getXpRequiredForLevel(26));
      expect(highLevel.levelsGained).toBe(1);

      const capped = applyHeroXpGain(8, 0, 50_000, 10);
      expect(capped).toEqual({
        level: 10,
        xp: getXpRequiredForLevel(10),
        xpToNext: getXpRequiredForLevel(10),
        levelsGained: 2,
      });

      const alreadyMax = applyHeroXpGain(10, 4250, 500, 10);
      expect(alreadyMax).toEqual({
        level: 10,
        xp: getXpRequiredForLevel(10),
        xpToNext: getXpRequiredForLevel(10),
        levelsGained: 0,
      });
    });

    it('stays 100% consistent with addHeroXp in heroes.ts', () => {
      const hero: Hero = {
        id: 'hero_test_1',
        name: 'آرکانوس',
        title: 'نگهبان',
        race: 'انسان',
        heroClass: 'آرک‌میج',
        role: 'mage',
        level: 1,
        maxLevel: 10,
        xp: 100,
        power: 50,
        age: 25,
        ability: 'جرقه اتر',
        rarity: 'rare',
        seedId: 'magic',
        knowledgeLevelAtCreation: 1,
        createdAt: '2026-06-15T00:00:00.000Z',
      };

      const expected = applyHeroXpGain(hero.level ?? 1, hero.xp ?? 0, 300, hero.maxLevel);
      const result = addHeroXp(hero, 300);

      expect(result.leveledUp).toBe(true);
      expect(result.levelsGained).toBe(expected.levelsGained);
      expect(result.hero.level).toBe(expected.level);
      expect(result.hero.xp).toBe(expected.xp);
      expect(result.hero.power).toBeGreaterThan(hero.power);
    });
  });

  describe('getDungeonFloorHeroXp', () => {
    it('computes identical deterministic XP for UI preview and actual dungeon floor award', () => {
      // Floor 1 with 1.25x mercenary multiplier: round(35 * (0.55 + 0.18) * 1.25) = round(31.9375) = 32
      expect(getDungeonFloorHeroXp(1, 1.25)).toBe(32);
      // Floor 2 with 3x solo hero multiplier: round(35 * (0.55 + 0.36) * 3) = round(95.55) = 96
      expect(getDungeonFloorHeroXp(2, 3)).toBe(96);
      // Sanitizes invalid floor/multiplier inputs
      expect(getDungeonFloorHeroXp(0, 1)).toBe(
        Math.round(
          HERO_XP_CONFIG.battleXpGain *
            (HERO_XP_CONFIG.dungeonFloorBaseRatio + HERO_XP_CONFIG.dungeonFloorStepRatio),
        ),
      );
      expect(getDungeonFloorHeroXp(Number.NaN, Number.NaN)).toBe(getDungeonFloorHeroXp(1, 1));
      expect(getDungeonFloorHeroXp(3, -2)).toBe(0);
    });
  });

  describe('Battle Energy rules', () => {
    it('keeps canonical BATTLE_ENERGY_CONFIG in sync with dailyQuests re-exports', () => {
      expect(MAX_BATTLE_ENERGY).toBe(BATTLE_ENERGY_CONFIG.maxEnergy);
      expect(BATTLE_ENERGY_RECHARGE_MS).toBe(BATTLE_ENERGY_CONFIG.regenIntervalMs);
      expect(BATTLE_ENERGY_REFILL_DIAMOND_COST).toBe(BATTLE_ENERGY_CONFIG.refillDiamondCost);
      expect(BATTLE_ENERGY_CONFIG.regenIntervalMs).toBe(
        BATTLE_ENERGY_CONFIG.regenIntervalSeconds * 1000,
      );
      expect(BATTLE_ENERGY_CONFIG.regenIntervalSeconds).toBe(
        BATTLE_ENERGY_CONFIG.regenIntervalMinutes * 60,
      );
    });

    it('checks battle energy affordability and deficit accurately across modes and edge inputs', () => {
      const cost = getBattleEnergyCost('arena');
      expect(cost).toBe(BATTLE_ENERGY_CONFIG.defaultEntryCost);

      expect(canStartBattleWithEnergy(5, 'arena')).toEqual({
        allowed: true,
        cost,
        deficit: 0,
      });

      expect(canStartBattleWithEnergy(cost, 'dungeon')).toEqual({
        allowed: true,
        cost,
        deficit: 0,
      });

      expect(canStartBattleWithEnergy(0, 'arena')).toEqual({
        allowed: false,
        cost,
        deficit: cost,
      });

      expect(canStartBattleWithEnergy(-4, 'pvp_lords')).toEqual({
        allowed: false,
        cost,
        deficit: cost,
      });

      expect(canStartBattleWithEnergy(Number.NaN, 'unknown_mode')).toEqual({
        allowed: false,
        cost,
        deficit: cost,
      });
    });

    it('deducts exact battle energy cost and safely clamps at 0', () => {
      expect(consumeBattleEnergy(10, 'arena')).toBe(9);
      expect(consumeBattleEnergy(1, 'dungeon')).toBe(0);
      expect(consumeBattleEnergy(0, 'arena')).toBe(0);
      expect(consumeBattleEnergy(-12, 'arena')).toBe(0);
      expect(consumeBattleEnergy(Number.NaN, 'arena')).toBe(0);
      expect(consumeBattleEnergy(5.9, 'conquest')).toBe(4);
    });

    it('regenerates battle energy strictly per interval and clamps safely between 0 and maxEnergy', () => {
      const interval = BATTLE_ENERGY_CONFIG.regenIntervalSeconds;
      const maxEnergy = BATTLE_ENERGY_CONFIG.maxEnergy;

      // Less than one full interval grants 0
      expect(regenerateBattleEnergy(5, maxEnergy, interval - 1)).toBe(5);
      // Exact 1 interval grants +1
      expect(regenerateBattleEnergy(5, maxEnergy, interval)).toBe(6);
      // 3.9 intervals grants +3
      expect(regenerateBattleEnergy(5, maxEnergy, interval * 3.9)).toBe(8);
      // Never exceeds maxEnergy
      expect(regenerateBattleEnergy(18, maxEnergy, interval * 10)).toBe(maxEnergy);
      // Already over-cap input clamps to maxEnergy
      expect(regenerateBattleEnergy(99, maxEnergy, 0)).toBe(maxEnergy);
      // Negative/NaN elapsed time does not reduce energy
      expect(regenerateBattleEnergy(7, maxEnergy, -3600)).toBe(7);
      expect(regenerateBattleEnergy(7, maxEnergy, Number.NaN)).toBe(7);
      // Negative/NaN currentEnergy clamps to 0 before regen
      expect(regenerateBattleEnergy(-5, maxEnergy, 0)).toBe(0);
      expect(regenerateBattleEnergy(Number.NaN, maxEnergy, interval * 2)).toBe(2);
    });

    it('resolves timestamp-based battle energy identically via rpgProgression and dailyQuests', () => {
      const baseMs = 1_700_000_000_000;
      const elapsedMs = BATTLE_ENERGY_CONFIG.regenIntervalMs * 2 + 10_000;

      const fromSSOT = resolveBattleEnergyState(10, baseMs, baseMs + elapsedMs);
      const fromDailyQuests = dailyQuestsResolveBattleEnergyState(10, baseMs, baseMs + elapsedMs);

      expect(fromDailyQuests).toEqual(fromSSOT);
      expect(fromSSOT.battleEnergy).toBe(12);
      expect(fromSSOT.battleEnergyUpdatedAt).toBe(
        baseMs + BATTLE_ENERGY_CONFIG.regenIntervalMs * 2,
      );
      expect(fromSSOT.msUntilNextRecharge).toBe(BATTLE_ENERGY_CONFIG.regenIntervalMs - 10_000);
    });
  });
});
