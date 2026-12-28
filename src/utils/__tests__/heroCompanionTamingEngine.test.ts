import { describe, expect, it } from 'vitest';
import { getHeroCompanionDisplay, getHeroEffectiveCombatStats } from '../../data/heroes';
import {
  estimateExpeditionSuccessRate,
  resolveExplorationMission,
} from '../explorationEngine';
import { createFleet } from '../fleetEngine';
import { createSpaceship } from '../spaceshipEngine';
import {
  MAX_COMPANION_BOND_LEVEL,
  MAX_TAMING_SUCCESS_CHANCE,
  MIN_COMPANION_BOND_LEVEL,
  MIN_TAMING_SUCCESS_CHANCE,
  RARITY_REQUIRED_HERO_LEVEL,
  addCompanionBondXp,
  assignCompanionToHero,
  computeCompanionBonuses,
  createTamedCompanionRecord,
  evaluateTamingAttempt,
  getAssignedCompanionForHero,
  getCompanionBondXpForNextLevel,
  resolveCompanionFollowAnchor,
  resolveHeroCompanionDisplay,
  sanitizeTamedCompanionRecords,
  type TamedCompanionRecord,
} from '../heroCompanionTamingEngine';

describe('heroCompanionTamingEngine (Phase 22 — Animal Taming & Hero Companion Bonding)', () => {
  describe('evaluateTamingAttempt', () => {
    it('enforces rarity-based hero level requirements (common=1, uncommon=2, rare=4, epic=6, mythical=8 including phoenix)', () => {
      const common = evaluateTamingAttempt('gray_wolf', { heroLevel: 1 });
      const uncommon = evaluateTamingAttempt('arctic_fox', { heroLevel: 2 });
      const rare = evaluateTamingAttempt('golden_eagle', { heroLevel: 4 });
      const epic = evaluateTamingAttempt('snow_leopard', { heroLevel: 6 });
      const phoenixLow = evaluateTamingAttempt('phoenix', { heroLevel: 7 });
      const phoenixOk = evaluateTamingAttempt('phoenix', { heroLevel: 8 });
      const dragonOk = evaluateTamingAttempt('fire_dragon', { heroLevel: 8 });

      expect(common.requiredHeroLevel).toBe(RARITY_REQUIRED_HERO_LEVEL.common);
      expect(common.requiredHeroLevel).toBe(1);
      expect(common.canAttempt).toBe(true);
      expect(common.reasonCode).toBe('OK');

      expect(uncommon.requiredHeroLevel).toBe(2);
      expect(uncommon.canAttempt).toBe(true);

      expect(rare.requiredHeroLevel).toBe(4);
      expect(rare.canAttempt).toBe(true);

      expect(epic.requiredHeroLevel).toBe(6);
      expect(epic.canAttempt).toBe(true);

      expect(phoenixLow.requiredHeroLevel).toBe(8);
      expect(phoenixLow.canAttempt).toBe(false);
      expect(phoenixLow.reasonCode).toBe('HERO_LEVEL_TOO_LOW');
      expect(phoenixLow.reasonFa.trim().length).toBeGreaterThan(0);

      expect(phoenixOk.requiredHeroLevel).toBe(8);
      expect(phoenixOk.canAttempt).toBe(true);
      expect(phoenixOk.reasonCode).toBe('OK');
      expect(phoenixOk.reasonFa.trim().length).toBeGreaterThan(0);

      expect(dragonOk.requiredHeroLevel).toBe(8);
      expect(dragonOk.canAttempt).toBe(true);
      expect(dragonOk.reasonCode).toBe('OK');
    });

    it('rejects non-tameable creatures cleanly with NOT_TAMEABLE and Persian reason', () => {
      // ash_wyvern has isTameable: false in Phase 21 animalVisualRegistryEngine
      const res = evaluateTamingAttempt('ash_wyvern', {
        heroLevel: 50,
        spiritOrCharmPower: 500,
      });

      expect(res.canAttempt).toBe(false);
      expect(res.reasonCode).toBe('NOT_TAMEABLE');
      expect(res.successChance).toBeGreaterThanOrEqual(MIN_TAMING_SUCCESS_CHANCE);
      expect(res.successChance).toBeLessThanOrEqual(MAX_TAMING_SUCCESS_CHANCE);
      expect(res.reasonFa.trim().length).toBeGreaterThan(0);
    });

    it('rejects duplicate ownership cleanly (including Persian name / alias matches)', () => {
      const dupDirect = evaluateTamingAttempt('phoenix', {
        heroLevel: 20,
        ownedAnimalIds: ['gray_wolf', 'phoenix'],
      });
      expect(dupDirect.canAttempt).toBe(false);
      expect(dupDirect.reasonCode).toBe('ALREADY_OWNED');
      expect(dupDirect.reasonFa.trim().length).toBeGreaterThan(0);

      const dupAlias = evaluateTamingAttempt('ققنوس', {
        heroLevel: 20,
        ownedAnimalIds: ['volcano_phoenix'],
      });
      expect(dupAlias.canAttempt).toBe(false);
      expect(dupAlias.reasonCode).toBe('ALREADY_OWNED');
    });

    it('clamps successChance strictly into [0.15, 0.95] and guards NaN / Infinity inputs', () => {
      const lowBound = evaluateTamingAttempt('phoenix', {
        heroLevel: 1,
        spiritOrCharmPower: -10_000,
      });
      expect(lowBound.successChance).toBe(MIN_TAMING_SUCCESS_CHANCE);
      expect(lowBound.successChance).toBe(0.15);

      const highBound = evaluateTamingAttempt('gray_wolf', {
        heroLevel: 999,
        spiritOrCharmPower: 99_999,
      });
      expect(highBound.successChance).toBe(MAX_TAMING_SUCCESS_CHANCE);
      expect(highBound.successChance).toBe(0.95);
      expect(highBound.canAttempt).toBe(true);

      const nonFinite = evaluateTamingAttempt('phoenix', {
        heroLevel: Number.NaN,
        spiritOrCharmPower: Number.POSITIVE_INFINITY,
      });
      expect(nonFinite.canAttempt).toBe(false);
      expect(nonFinite.reasonCode).toBe('HERO_LEVEL_TOO_LOW');
      expect(Number.isFinite(nonFinite.successChance)).toBe(true);
      expect(nonFinite.successChance).toBeGreaterThanOrEqual(0.15);
      expect(nonFinite.successChance).toBeLessThanOrEqual(0.95);
    });
  });

  describe('createTamedCompanionRecord', () => {
    it('creates a deterministic, schemaVersion: 2-safe JSON-serializable record at bondLevel 1', () => {
      const record = createTamedCompanionRecord('ققنوس', {
        assignedHeroId: 'hero_1',
        nowMs: 1_700_000_000_000,
        nicknameFa: 'آذرپَر',
      });

      expect(record.animalId).toBe('phoenix');
      expect(record.assignedHeroId).toBe('hero_1');
      expect(record.bondLevel).toBe(MIN_COMPANION_BOND_LEVEL);
      expect(record.bondXp).toBe(0);
      expect(record.tamedAtMs).toBe(1_700_000_000_000);
      expect(record.nicknameFa).toBe('آذرپَر');
      expect(record.companionId.length).toBeGreaterThan(0);

      // Pure JSON round-trip check
      const roundTrip = JSON.parse(JSON.stringify(record)) as TamedCompanionRecord;
      expect(roundTrip).toEqual(record);

      // Guards non-finite nowMs
      const safeNan = createTamedCompanionRecord('gray_wolf', { nowMs: Number.NaN });
      expect(safeNan.tamedAtMs).toBe(0);
      expect(safeNan.assignedHeroId).toBeNull();
    });
  });

  describe('assignCompanionToHero', () => {
    it('enforces 1 active companion per hero immutably and supports unassigning with null', () => {
      const wolf = createTamedCompanionRecord('gray_wolf', { nowMs: 1000 });
      const phoenix = createTamedCompanionRecord('phoenix', { nowMs: 2000 });
      const initial: ReadonlyArray<TamedCompanionRecord> = Object.freeze([wolf, phoenix]);

      // Assign wolf to hero_a
      const step1 = assignCompanionToHero(initial, wolf.companionId, 'hero_a');
      expect(step1).not.toBe(initial);
      expect(initial[0].assignedHeroId).toBeNull(); // Original untouched
      expect(getAssignedCompanionForHero(step1, 'hero_a')?.companionId).toBe(wolf.companionId);

      // Assign phoenix to hero_a -> wolf is automatically unassigned (1 active per hero)
      const step2 = assignCompanionToHero(step1, phoenix.companionId, 'hero_a');
      expect(step2.find((c) => c.companionId === wolf.companionId)?.assignedHeroId).toBeNull();
      expect(step2.find((c) => c.companionId === phoenix.companionId)?.assignedHeroId).toBe(
        'hero_a',
      );
      expect(step2.filter((c) => c.assignedHeroId === 'hero_a')).toHaveLength(1);

      // Re-assign phoenix to hero_b -> hero_a has no active companion
      const step3 = assignCompanionToHero(step2, phoenix.companionId, 'hero_b');
      expect(getAssignedCompanionForHero(step3, 'hero_a')).toBeNull();
      expect(getAssignedCompanionForHero(step3, 'hero_b')?.companionId).toBe(phoenix.companionId);

      // Unassign phoenix with null -> all companions unassigned
      const step4 = assignCompanionToHero(step3, phoenix.companionId, null);
      expect(getAssignedCompanionForHero(step4, 'hero_b')).toBeNull();
      expect(step4.every((c) => c.assignedHeroId === null)).toBe(true);
    });
  });

  describe('addCompanionBondXp', () => {
    it('levels up cleanly across thresholds, caps at level 10, and ignores NaN/negative/Infinity XP', () => {
      const base = createTamedCompanionRecord('phoenix', {
        assignedHeroId: 'hero_1',
        nowMs: 1_700_000_000_000,
      });

      const lv1Threshold = getCompanionBondXpForNextLevel(1);
      const lv2Threshold = getCompanionBondXpForNextLevel(2);

      // Partial XP gain stays at level 1
      const partial = addCompanionBondXp(base, Math.floor(lv1Threshold / 2));
      expect(partial.bondLevel).toBe(1);
      expect(partial.bondXp).toBe(Math.floor(lv1Threshold / 2));
      expect(base.bondXp).toBe(0); // Original immutable

      // Multi-level gain (Lv 1 -> Lv 3 with remainder)
      const multi = addCompanionBondXp(base, lv1Threshold + lv2Threshold + 35);
      expect(multi.bondLevel).toBe(3);
      expect(multi.bondXp).toBe(35);

      // Ignores NaN, negative, zero, and Infinity
      expect(addCompanionBondXp(multi, Number.NaN)).toEqual(multi);
      expect(addCompanionBondXp(multi, -500)).toEqual(multi);
      expect(addCompanionBondXp(multi, 0)).toEqual(multi);
      expect(addCompanionBondXp(multi, Number.POSITIVE_INFINITY)).toEqual(multi);

      // Caps cleanly at max bondLevel 10 with bondXp 0
      const maxed = addCompanionBondXp(multi, 999_999);
      expect(maxed.bondLevel).toBe(MAX_COMPANION_BOND_LEVEL);
      expect(maxed.bondLevel).toBe(10);
      expect(maxed.bondXp).toBe(0);

      // Further XP at max level remains capped at 10
      const stillMaxed = addCompanionBondXp(maxed, 5000);
      expect(stillMaxed.bondLevel).toBe(10);
      expect(stillMaxed.bondXp).toBe(0);
    });
  });

  describe('computeCompanionBonuses', () => {
    it('returns neutral 1.0 multipliers and 0 exploration/loot bonuses for null and undefined', () => {
      const nullBonus = computeCompanionBonuses(null);
      const undefBonus = computeCompanionBonuses(undefined);

      for (const bonus of [nullBonus, undefBonus]) {
        expect(bonus.attackMultiplier).toBe(1);
        expect(bonus.defenseMultiplier).toBe(1);
        expect(bonus.maxHpMultiplier).toBe(1);
        expect(bonus.explorationSpeedBonus).toBe(0);
        expect(bonus.lootLuckBonus).toBe(0);
        expect(bonus.bondTier).toBe('bonded');
        expect(bonus.summaryFa.trim().length).toBeGreaterThan(0);
      }
    });

    it('scales strictly higher for mythical vs common companions and higher bond levels with Persian summaryFa', () => {
      const wolfBase = createTamedCompanionRecord('gray_wolf', { nowMs: 100 });
      const wolfLv1 = computeCompanionBonuses(wolfBase);
      const wolfLv5 = computeCompanionBonuses({ ...wolfBase, bondLevel: 5 });
      const wolfLv10 = computeCompanionBonuses({ ...wolfBase, bondLevel: 10 });

      const phoenixBase = createTamedCompanionRecord('phoenix', { nowMs: 200 });
      const phoenixLv1 = computeCompanionBonuses(phoenixBase);
      const phoenixLv3 = computeCompanionBonuses({ ...phoenixBase, bondLevel: 3 });
      const phoenixLv10 = computeCompanionBonuses({ ...phoenixBase, bondLevel: 10 });

      // Bond tiers
      expect(wolfLv1.bondTier).toBe('bonded');
      expect(wolfLv5.bondTier).toBe('loyal');
      expect(wolfLv10.bondTier).toBe('exalted');
      expect(phoenixLv10.bondTier).toBe('mythic_soulbound');

      // Higher bond levels strictly increase all bonuses
      expect(wolfLv5.attackMultiplier).toBeGreaterThan(wolfLv1.attackMultiplier);
      expect(wolfLv10.attackMultiplier).toBeGreaterThan(wolfLv5.attackMultiplier);
      expect(wolfLv10.defenseMultiplier).toBeGreaterThan(wolfLv1.defenseMultiplier);
      expect(wolfLv10.maxHpMultiplier).toBeGreaterThan(wolfLv1.maxHpMultiplier);
      expect(wolfLv10.explorationSpeedBonus).toBeGreaterThan(wolfLv1.explorationSpeedBonus);
      expect(wolfLv10.lootLuckBonus).toBeGreaterThan(wolfLv1.lootLuckBonus);

      expect(phoenixLv10.attackMultiplier).toBeGreaterThan(phoenixLv3.attackMultiplier);
      expect(phoenixLv3.attackMultiplier).toBeGreaterThan(phoenixLv1.attackMultiplier);

      // Mythical strictly exceeds common at matching bond levels
      expect(phoenixLv1.attackMultiplier).toBeGreaterThan(wolfLv1.attackMultiplier);
      expect(phoenixLv1.defenseMultiplier).toBeGreaterThan(wolfLv1.defenseMultiplier);
      expect(phoenixLv1.maxHpMultiplier).toBeGreaterThan(wolfLv1.maxHpMultiplier);
      expect(phoenixLv1.explorationSpeedBonus).toBeGreaterThan(wolfLv1.explorationSpeedBonus);
      expect(phoenixLv1.lootLuckBonus).toBeGreaterThan(wolfLv1.lootLuckBonus);

      // Balanced finite bounds
      expect(phoenixLv10.attackMultiplier).toBeLessThanOrEqual(1.45);
      expect(phoenixLv10.defenseMultiplier).toBeLessThanOrEqual(1.4);
      expect(phoenixLv10.maxHpMultiplier).toBeLessThanOrEqual(1.35);
      expect(phoenixLv10.explorationSpeedBonus).toBeLessThanOrEqual(0.4);
      expect(phoenixLv10.lootLuckBonus).toBeLessThanOrEqual(0.35);

      // Persian summary check
      expect(phoenixLv3.summaryFa).toContain('ققنوس');
      expect(phoenixLv3.summaryFa).toContain('حمله');
      expect(phoenixLv3.summaryFa).toContain('اکتشاف');

      // Guards NaN / over-max bondLevel
      expect(computeCompanionBonuses({ ...phoenixBase, bondLevel: Number.NaN })).toEqual(
        phoenixLv1,
      );
      expect(computeCompanionBonuses({ ...phoenixBase, bondLevel: 999 })).toEqual(phoenixLv10);
    });
  });

  describe('resolveCompanionFollowAnchor', () => {
    it('elevates avian, floating_spirit, and winged companions above ground and keeps quadrupeds grounded', () => {
      const phoenixAnchor = resolveCompanionFollowAnchor('phoenix');
      const spiritAnchor = resolveCompanionFollowAnchor('kitsune_spirit');
      const pegasusAnchor = resolveCompanionFollowAnchor('pegasus');
      const wolfAnchor = resolveCompanionFollowAnchor('gray_wolf');
      const titanAnchor = resolveCompanionFollowAnchor('void_behemoth');
      const viperAnchor = resolveCompanionFollowAnchor('king_cobra');

      // Flying / floating / winged companions hover above ground
      expect(phoenixAnchor.hoverHeightY).toBeGreaterThan(0);
      expect(spiritAnchor.hoverHeightY).toBeGreaterThan(0);
      expect(pegasusAnchor.hoverHeightY).toBeGreaterThan(0);

      // Quadrupeds and ground beasts stay strictly grounded
      expect(wolfAnchor.hoverHeightY).toBe(0);
      expect(titanAnchor.hoverHeightY).toBe(0);
      expect(viperAnchor.hoverHeightY).toBe(0);

      // All anchors have finite non-overlapping offsets and positive scale
      for (const anchor of [
        phoenixAnchor,
        spiritAnchor,
        pegasusAnchor,
        wolfAnchor,
        titanAnchor,
        viperAnchor,
      ]) {
        expect(Number.isFinite(anchor.sideOffset)).toBe(true);
        expect(Number.isFinite(anchor.backOffset)).toBe(true);
        expect(Number.isFinite(anchor.hoverHeightY)).toBe(true);
        expect(Number.isFinite(anchor.followScale)).toBe(true);
        expect(Math.abs(anchor.sideOffset)).toBeGreaterThanOrEqual(0.8);
        expect(anchor.backOffset).toBeGreaterThan(0);
        expect(anchor.followScale).toBeGreaterThan(0);
      }
    });
  });

  describe('additive wiring & schemaVersion: 2 backward compatibility', () => {
    it('enhances hero combat stats (attack, defense, maxHp, effectivePower) and display helper when assigned', () => {
      const hero = {
        id: 'hero_1',
        power: 100,
        level: 10,
        maxLevel: 35,
        role: 'warrior' as const,
        heroClass: 'شمشیرزن',
        seedId: 'mythic' as const,
      };
      const phoenix: TamedCompanionRecord = {
        ...createTamedCompanionRecord('phoenix', {
          assignedHeroId: 'hero_1',
          nowMs: 1_700_000_000_000,
        }),
        bondLevel: 9,
      };

      const baseStats = getHeroEffectiveCombatStats(hero);
      const boostedStats = getHeroEffectiveCombatStats(hero, [phoenix]);

      expect(baseStats.companionBonus).toBeUndefined();
      expect(boostedStats.companionBonus?.bondTier).toBe('mythic_soulbound');
      expect(boostedStats.attackPower).toBeGreaterThan(baseStats.attackPower);
      expect(boostedStats.defensePower).toBeGreaterThan(baseStats.defensePower);
      expect(boostedStats.maxHp).toBeGreaterThan(baseStats.maxHp);
      expect(boostedStats.effectivePower).toBeGreaterThan(baseStats.effectivePower);

      const display = getHeroCompanionDisplay(hero, [phoenix]);
      expect(display).not.toBeNull();
      expect(display?.profile.animalId).toBe('phoenix');
      expect(display?.followAnchor.hoverHeightY).toBeGreaterThan(0);
      expect(resolveHeroCompanionDisplay([], 'hero_1')).toBeNull();
    });

    it('boosts expedition success rate and loot when an active companion joins exploration', () => {
      const ship = createSpaceship('ship_1', 'کاوشگر آریا', 'scout');
      const fleet = createFleet('fleet_1', 'ناوگان پیشتاز', 'planet_home', ['ship_1']);
      const phoenix: TamedCompanionRecord = {
        ...createTamedCompanionRecord('phoenix', {
          assignedHeroId: 'hero_1',
          nowMs: 1_700_000_000_000,
        }),
        bondLevel: 10,
      };

      const baseRate = estimateExpeditionSuccessRate(fleet, [ship], 'high');
      const boostedRate = estimateExpeditionSuccessRate(fleet, [ship], 'high', phoenix);
      expect(boostedRate).toBeGreaterThan(baseRate);

      const baseMission = resolveExplorationMission(fleet, [ship], 'medium', 4242);
      const boostedMission = resolveExplorationMission(fleet, [ship], 'medium', 4242, phoenix);
      const sumRewards = (r: typeof baseMission.outcome.rewards) =>
        r.food + r.materials + r.energy + r.gold + r.knowledge;

      expect(sumRewards(boostedMission.outcome.rewards)).toBeGreaterThan(
        sumRewards(baseMission.outcome.rewards),
      );
    });

    it('sanitizes missing or malformed tamedCompanions to [] while enforcing unique companionId and 1-per-hero', () => {
      expect(sanitizeTamedCompanionRecords(undefined)).toEqual([]);
      expect(sanitizeTamedCompanionRecords(null)).toEqual([]);

      const sanitized = sanitizeTamedCompanionRecords([
        {
          companionId: 'c_1',
          animalId: 'phoenix',
          assignedHeroId: 'hero_1',
          bondLevel: 99,
          bondXp: 500,
          tamedAtMs: 1000,
        },
        {
          companionId: 'c_1', // duplicate companionId
          animalId: 'gray_wolf',
          assignedHeroId: 'hero_2',
          bondLevel: 2,
          bondXp: 10,
          tamedAtMs: 2000,
        },
        {
          companionId: 'c_2',
          animalId: 'gray_wolf',
          assignedHeroId: 'hero_1', // duplicate hero assignment -> unassigned cleanly
          bondLevel: Number.NaN,
          bondXp: -50,
          tamedAtMs: Number.NaN,
        },
      ]);

      expect(sanitized).toHaveLength(2);
      expect(sanitized[0].bondLevel).toBe(10);
      expect(sanitized[0].bondXp).toBe(0);
      expect(sanitized[0].assignedHeroId).toBe('hero_1');
      expect(sanitized[1].bondLevel).toBe(1);
      expect(sanitized[1].bondXp).toBe(0);
      expect(sanitized[1].assignedHeroId).toBeNull();
    });
  });
});
