import { describe, expect, it } from 'vitest';
import {
  getHeroIdentityProfile,
  getHeroPathBonuses,
  getHeroRankTitle,
  HERO_PATH_METADATA,
  HERO_PROGRESSION_MILESTONES,
  HERO_PROGRESSION_PATHS,
  resolveHeroProgressionPath,
  type HeroProgressionPath,
} from '../heroIdentity';
import {
  generateHero,
  getHeroEffectiveCombatStats,
  getHeroEffectivePower,
} from '../../data/heroes';
import type { Hero } from '../../types/game';

function createSampleHero(overrides: Partial<Hero> = {}): Hero {
  return {
    id: 'hero_identity_sample_1',
    name: 'آرش پاسدار فجر',
    title: 'نگهبان مرزها',
    race: 'انسان',
    heroClass: 'پالادین نور',
    role: 'guardian',
    level: 1,
    maxLevel: 40,
    xp: 0,
    power: 100,
    age: 24,
    ability: 'نور فجر',
    rarity: 'epic',
    seedId: 'celestial',
    knowledgeLevelAtCreation: 3,
    createdAt: '2026-06-15T00:00:00.000Z',
    ...overrides,
  };
}

describe('heroIdentity', () => {
  describe('resolveHeroProgressionPath', () => {
    it('maps explicit canonical HeroRole values deterministically to HeroProgressionPath', () => {
      expect(resolveHeroProgressionPath({ role: 'guardian', heroClass: 'نامشخص' })).toBe(
        'vanguard',
      );
      expect(resolveHeroProgressionPath({ role: 'warrior', heroClass: 'نامشخص' })).toBe(
        'striker',
      );
      expect(resolveHeroProgressionPath({ role: 'mage', heroClass: 'نامشخص' })).toBe('arcanist');
      expect(resolveHeroProgressionPath({ role: 'researcher', heroClass: 'نامشخص' })).toBe(
        'tactician',
      );
    });

    it('derives progression path cleanly from Persian heroClass for legacy saves missing role', () => {
      expect(resolveHeroProgressionPath({ heroClass: 'پالادین نور' })).toBe('vanguard');
      expect(resolveHeroProgressionPath({ heroClass: 'نگهبان دژ' })).toBe('vanguard');
      expect(resolveHeroProgressionPath({ heroClass: 'برسرکر' })).toBe('striker');
      expect(resolveHeroProgressionPath({ heroClass: 'قهرمان شمشیرزن' })).toBe('striker');
      expect(resolveHeroProgressionPath({ heroClass: 'آرک‌میج' })).toBe('arcanist');
      expect(resolveHeroProgressionPath({ heroClass: 'احضارگر اعماق' })).toBe('arcanist');
      expect(resolveHeroProgressionPath({ heroClass: 'فیزیکدان میدانی' })).toBe('tactician');
      expect(resolveHeroProgressionPath({ heroClass: 'حکیم و محقق' })).toBe('tactician');
    });

    it('falls back deterministically to seedId element and safe default when role and class are missing', () => {
      expect(resolveHeroProgressionPath({ seedId: 'norse' })).toBe('striker');
      expect(resolveHeroProgressionPath({ seedId: 'celestial' })).toBe('vanguard');
      expect(resolveHeroProgressionPath({ seedId: 'science' })).toBe('tactician');
      expect(resolveHeroProgressionPath({ seedId: 'magic' })).toBe('arcanist');
      expect(resolveHeroProgressionPath({ heroClass: '', seedId: '' })).toBe('arcanist');
      expect(resolveHeroProgressionPath(undefined)).toBe('arcanist');
      expect(resolveHeroProgressionPath(null)).toBe('arcanist');
    });

    it('maps every newly generated hero across all archetypes to a valid canonical path', () => {
      const seeds = [
        'magic',
        'science',
        'mystic',
        'mythic',
        'steampunk',
        'cyberpunk',
        'norse',
        'egyptian',
        'cthulhu',
        'atlantis',
        'apocalyptic',
        'dreams',
        'celestial',
        'shadow',
      ] as const;

      for (const seed of seeds) {
        const hero = generateHero(seed, 5);
        const path = resolveHeroProgressionPath(hero);
        expect(HERO_PROGRESSION_PATHS).toContain(path);
        // Repeated resolution must be 100% deterministic
        expect(resolveHeroProgressionPath(hero)).toBe(path);
      }
    });
  });

  describe('getHeroRankTitle', () => {
    it('returns accurate Persian & English rank titles and tier indices across all milestones', () => {
      expect(getHeroRankTitle(1)).toEqual({
        tierIndex: 0,
        titleFa: 'تازه‌کار',
        titleEn: 'Novice',
        minLevel: 1,
        nextRankLevel: 5,
      });
      expect(getHeroRankTitle(4).tierIndex).toBe(0);

      expect(getHeroRankTitle(5)).toEqual({
        tierIndex: 1,
        titleFa: 'کهنه‌کار',
        titleEn: 'Veteran',
        minLevel: 5,
        nextRankLevel: 10,
      });
      expect(getHeroRankTitle(9).tierIndex).toBe(1);

      expect(getHeroRankTitle(10)).toEqual({
        tierIndex: 2,
        titleFa: 'قهرمان',
        titleEn: 'Champion',
        minLevel: 10,
        nextRankLevel: 20,
      });
      expect(getHeroRankTitle(19).tierIndex).toBe(2);

      expect(getHeroRankTitle(20)).toEqual({
        tierIndex: 3,
        titleFa: 'جنگ‌سالار',
        titleEn: 'Warlord',
        minLevel: 20,
        nextRankLevel: 35,
      });
      expect(getHeroRankTitle(34).tierIndex).toBe(3);

      expect(getHeroRankTitle(35)).toEqual({
        tierIndex: 4,
        titleFa: 'اسطوره‌ای',
        titleEn: 'Mythic',
        minLevel: 35,
        nextRankLevel: null,
      });
      expect(getHeroRankTitle(80).tierIndex).toBe(4);
    });

    it('sanitizes invalid, negative, fractional, NaN, and Infinity levels cleanly', () => {
      expect(getHeroRankTitle(0).tierIndex).toBe(0);
      expect(getHeroRankTitle(-12).titleEn).toBe('Novice');
      expect(getHeroRankTitle(Number.NaN).titleEn).toBe('Novice');
      expect(getHeroRankTitle(Number.POSITIVE_INFINITY).titleEn).toBe('Novice');
      expect(getHeroRankTitle(Number.NEGATIVE_INFINITY).titleEn).toBe('Novice');
      expect(getHeroRankTitle(4.99).tierIndex).toBe(0);
      expect(getHeroRankTitle(10.8).tierIndex).toBe(2);
    });
  });

  describe('getHeroPathBonuses', () => {
    it('unlocks milestone perks cleanly at Lv 5, 10, 20, and 35 with non-empty Persian labels', () => {
      for (const path of HERO_PROGRESSION_PATHS) {
        expect(getHeroPathBonuses(path, 1).unlockedPerks).toHaveLength(0);
        expect(getHeroPathBonuses(path, 4).unlockedPerks).toHaveLength(0);
        expect(getHeroPathBonuses(path, 5).unlockedPerks).toHaveLength(1);
        expect(getHeroPathBonuses(path, 9).unlockedPerks).toHaveLength(1);
        expect(getHeroPathBonuses(path, 10).unlockedPerks).toHaveLength(2);
        expect(getHeroPathBonuses(path, 19).unlockedPerks).toHaveLength(2);
        expect(getHeroPathBonuses(path, 20).unlockedPerks).toHaveLength(3);
        expect(getHeroPathBonuses(path, 34).unlockedPerks).toHaveLength(3);

        const maxBonuses = getHeroPathBonuses(path, 35);
        expect(maxBonuses.unlockedPerks).toHaveLength(HERO_PROGRESSION_MILESTONES.length);
        expect(maxBonuses.milestoneCount).toBe(4);
        for (const perk of maxBonuses.unlockedPerks) {
          expect(typeof perk).toBe('string');
          expect(perk.trim().length).toBeGreaterThan(3);
        }
      }
    });

    it('scales stat multipliers monotonically with zero NaN or negative values across all paths', () => {
      for (const path of HERO_PROGRESSION_PATHS) {
        let prev = getHeroPathBonuses(path, 1);
        expect(prev.attackMultiplier).toBe(1);
        expect(prev.defenseMultiplier).toBe(1);
        expect(prev.hpMultiplier).toBe(1);
        expect(prev.critBonus).toBeGreaterThanOrEqual(0);

        for (let level = 2; level <= 45; level += 1) {
          const curr = getHeroPathBonuses(path, level);
          expect(Number.isFinite(curr.attackMultiplier)).toBe(true);
          expect(Number.isFinite(curr.defenseMultiplier)).toBe(true);
          expect(Number.isFinite(curr.hpMultiplier)).toBe(true);
          expect(Number.isFinite(curr.critBonus)).toBe(true);

          expect(curr.attackMultiplier).toBeGreaterThanOrEqual(prev.attackMultiplier);
          expect(curr.defenseMultiplier).toBeGreaterThanOrEqual(prev.defenseMultiplier);
          expect(curr.hpMultiplier).toBeGreaterThanOrEqual(prev.hpMultiplier);
          expect(curr.critBonus).toBeGreaterThanOrEqual(prev.critBonus);
          prev = curr;
        }
      }
    });

    it('preserves distinct archetype specializations (vanguard vs striker vs arcanist vs tactician)', () => {
      const vanguard = getHeroPathBonuses('vanguard', 20);
      const striker = getHeroPathBonuses('striker', 20);
      const arcanist = getHeroPathBonuses('arcanist', 20);
      const tactician = getHeroPathBonuses('tactician', 20);

      // Vanguard leads in defense & HP
      expect(vanguard.defenseMultiplier).toBeGreaterThan(striker.defenseMultiplier);
      expect(vanguard.hpMultiplier).toBeGreaterThan(striker.hpMultiplier);
      expect(vanguard.defenseMultiplier).toBeGreaterThan(arcanist.defenseMultiplier);

      // Striker leads in attack & crit
      expect(striker.attackMultiplier).toBeGreaterThan(vanguard.attackMultiplier);
      expect(striker.critBonus).toBeGreaterThan(vanguard.critBonus);
      expect(striker.attackMultiplier).toBeGreaterThan(tactician.attackMultiplier);

      // Arcanist excels in offensive burst over vanguard
      expect(arcanist.attackMultiplier).toBeGreaterThan(vanguard.attackMultiplier);
      expect(arcanist.critBonus).toBeGreaterThan(vanguard.critBonus);

      // Tactician stays balanced between striker defense and vanguard attack
      expect(tactician.defenseMultiplier).toBeGreaterThan(striker.defenseMultiplier);
      expect(tactician.attackMultiplier).toBeGreaterThan(vanguard.attackMultiplier);
    });

    it('handles invalid levels and unknown runtime paths safely without NaN or negative outputs', () => {
      const badPath = 'unknown_legacy_path' as HeroProgressionPath;
      const edgeLevels = [0, -10, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 10_000];

      for (const lvl of edgeLevels) {
        const result = getHeroPathBonuses(badPath, lvl);
        expect(Number.isFinite(result.attackMultiplier)).toBe(true);
        expect(Number.isFinite(result.defenseMultiplier)).toBe(true);
        expect(Number.isFinite(result.hpMultiplier)).toBe(true);
        expect(Number.isFinite(result.critBonus)).toBe(true);
        expect(result.attackMultiplier).toBeGreaterThanOrEqual(1);
        expect(result.defenseMultiplier).toBeGreaterThanOrEqual(1);
        expect(result.hpMultiplier).toBeGreaterThanOrEqual(1);
        expect(result.critBonus).toBeGreaterThanOrEqual(0);
        expect(result.critBonus).toBeLessThanOrEqual(0.5);
      }
    });
  });

  describe('getHeroIdentityProfile & effective combat stats integration', () => {
    it('builds complete profile and tracks nextMilestoneLevel accurately across thresholds', () => {
      const lv1 = getHeroIdentityProfile(createSampleHero({ level: 1, role: 'guardian' }));
      expect(lv1.path).toBe('vanguard');
      expect(lv1.pathLabelFa).toBe(HERO_PATH_METADATA.vanguard.labelFa);
      expect(lv1.rank.titleEn).toBe('Novice');
      expect(lv1.nextMilestoneLevel).toBe(5);
      expect(lv1.bonuses.unlockedPerks).toHaveLength(0);

      const lv5 = getHeroIdentityProfile(createSampleHero({ level: 5, role: 'guardian' }));
      expect(lv5.rank.titleEn).toBe('Veteran');
      expect(lv5.nextMilestoneLevel).toBe(10);
      expect(lv5.bonuses.unlockedPerks).toHaveLength(1);

      const lv10 = getHeroIdentityProfile(createSampleHero({ level: 10, role: 'warrior' }));
      expect(lv10.path).toBe('striker');
      expect(lv10.rank.titleEn).toBe('Champion');
      expect(lv10.nextMilestoneLevel).toBe(20);
      expect(lv10.bonuses.unlockedPerks).toHaveLength(2);

      const lv20 = getHeroIdentityProfile(createSampleHero({ level: 20, role: 'researcher' }));
      expect(lv20.path).toBe('tactician');
      expect(lv20.rank.titleEn).toBe('Warlord');
      expect(lv20.nextMilestoneLevel).toBe(35);
      expect(lv20.bonuses.unlockedPerks).toHaveLength(3);

      const lv35 = getHeroIdentityProfile(createSampleHero({ level: 35, role: 'mage' }));
      expect(lv35.path).toBe('arcanist');
      expect(lv35.rank.titleEn).toBe('Mythic');
      expect(lv35.nextMilestoneLevel).toBeNull();
      expect(lv35.bonuses.unlockedPerks).toHaveLength(4);
    });

    it('remains 100% backward-compatible with legacy saved heroes missing optional fields', () => {
      const legacyHero = {
        id: 'legacy_v2_hero',
        name: 'توروالد',
        title: 'طوفان‌شکن',
        race: 'نورس شمالی',
        heroClass: 'برسرکر',
        power: 80,
        age: 30,
        ability: 'خشم آذرخش',
        rarity: 'rare' as const,
        seedId: 'norse' as const,
        knowledgeLevelAtCreation: 2,
        createdAt: '2026-01-01T00:00:00.000Z',
      };

      const profile = getHeroIdentityProfile(legacyHero);
      expect(profile.path).toBe('striker');
      expect(profile.rank.tierIndex).toBe(0);
      expect(profile.nextMilestoneLevel).toBe(5);

      const stats = getHeroEffectiveCombatStats(legacyHero);
      expect(stats.basePower).toBe(80);
      expect(stats.effectivePower).toBe(80);
      expect(stats.attackPower).toBe(80);
      expect(stats.maxHp).toBeGreaterThanOrEqual(45);
      expect(stats.critChance).toBeGreaterThan(0);
    });

    it('applies progression path bonuses consistently in getHeroEffectiveCombatStats and getHeroEffectivePower', () => {
      const strikerLv1 = createSampleHero({ role: 'warrior', heroClass: 'برسرکر', level: 1, maxLevel: 40, power: 100 });
      const strikerLv10 = createSampleHero({ role: 'warrior', heroClass: 'برسرکر', level: 10, maxLevel: 40, power: 100 });
      const vanguardLv10 = createSampleHero({ role: 'guardian', heroClass: 'پالادین نور', level: 10, maxLevel: 40, power: 100 });

      const s1 = getHeroEffectiveCombatStats(strikerLv1);
      const s10 = getHeroEffectiveCombatStats(strikerLv10);
      const v10 = getHeroEffectiveCombatStats(vanguardLv10);

      expect(s10.attackPower).toBeGreaterThan(s1.attackPower);
      expect(s10.effectivePower).toBeGreaterThan(s1.effectivePower);
      expect(getHeroEffectivePower(strikerLv10)).toBe(s10.effectivePower);

      // Striker deals higher attack at same base power & level; Vanguard has higher defense & HP
      expect(s10.attackPower).toBeGreaterThan(v10.attackPower);
      expect(v10.defensePower).toBeGreaterThan(s10.defensePower);
      expect(v10.maxHp).toBeGreaterThan(s10.maxHp);
    });
  });
});
