import { describe, expect, it } from 'vitest';
import { ALL_RACES } from '../../data/raceData';
import {
  applyHeroSkillTraining,
  buildHeroStoryProfile,
  evaluateHeroTrainingPlan,
  type HeroTrainingAnimationKind,
} from '../heroStoryAndTrainingEngine';
import {
  buildHeroStoryModalViewModel,
  formatStoryPersianDigits,
} from '../heroStoryModalViewModel';

const PERSIAN_SCRIPT_REGEX = /[\u0600-\u06FF]/;

describe('heroStoryAndTrainingEngine — Phase 10', () => {
  describe('buildHeroStoryProfile', () => {
    it('is strictly deterministic for the same hero input and produces rich Persian lore', () => {
      const input = {
        id: 'hero_alpha_01',
        name: 'آرشام',
        raceId: 'race_14',
        level: 4,
        role: 'warrior',
      };

      const profileA = buildHeroStoryProfile(input);
      const profileB = buildHeroStoryProfile(input);

      expect(profileA).toEqual(profileB);
      expect(profileA.heroId).toBe('hero_alpha_01');
      expect(profileA.heroName).toBe('آرشام');
      expect(profileA.raceId).toBe('race_14');
      expect(profileA.raceNameFa).toBe(ALL_RACES[13].name);
      expect(PERSIAN_SCRIPT_REGEX.test(profileA.epithetFa)).toBe(true);
      expect(PERSIAN_SCRIPT_REGEX.test(profileA.originSummaryFa)).toBe(true);
      expect(profileA.originSummaryFa).toContain(ALL_RACES[13].name);
      expect(profileA.chapters).toHaveLength(3);
    });

    it('works cleanly across all 100 canonical races (race_1..race_50 and race_51..race_100) without raw ID leakage', () => {
      expect(ALL_RACES).toHaveLength(100);

      for (let i = 1; i <= 100; i += 1) {
        const raceId = `race_${i}`;
        const expectedRace = ALL_RACES[i - 1];
        const profile = buildHeroStoryProfile({
          id: `hero_${raceId}`,
          name: `قهرمان ${i}`,
          raceId,
          level: 5,
          role: i % 2 === 0 ? 'mage' : 'guardian',
        });

        expect(profile.raceId).toBe(raceId);
        expect(profile.raceNameFa).toBe(expectedRace.name);
        expect(profile.raceNameFa).not.toMatch(/^race_\d+$/i);
        expect(profile.epithetFa).toContain(expectedRace.name);
        expect(profile.epithetFa).not.toContain(raceId);
        expect(profile.originSummaryFa).toContain(expectedRace.name);
        expect(profile.originSummaryFa).not.toContain(raceId);
        expect(profile.chapters).toHaveLength(3);
        for (const ch of profile.chapters) {
          expect(ch.bodyFa).not.toContain(raceId);
          expect(PERSIAN_SCRIPT_REGEX.test(ch.titleFa)).toBe(true);
          expect(PERSIAN_SCRIPT_REGEX.test(ch.bodyFa)).toBe(true);
        }
      }

      const firstHalfSample = buildHeroStoryProfile({ id: 'h25', raceId: 'race_25', level: 5 });
      const secondHalfSample = buildHeroStoryProfile({ id: 'h88', raceId: 'race_88', level: 5 });
      expect(firstHalfSample.raceNameFa).toBe(ALL_RACES[24].name);
      expect(secondHalfSample.raceNameFa).toBe(ALL_RACES[87].name);
    });

    it('unlocks chapters strictly by hero level (Ch.1 at Lv.1, Ch.2 at Lv.3, Ch.3 at Lv.5)', () => {
      const lv1 = buildHeroStoryProfile({ id: 'h_lv', raceId: 'race_52', level: 1 });
      expect(lv1.chapters.map((c) => c.unlockedAtLevel)).toEqual([1, 3, 5]);
      expect(lv1.chapters.map((c) => c.isUnlocked)).toEqual([true, false, false]);

      const lv2 = buildHeroStoryProfile({ id: 'h_lv', raceId: 'race_52', level: 2 });
      expect(lv2.chapters.map((c) => c.isUnlocked)).toEqual([true, false, false]);

      const lv3 = buildHeroStoryProfile({ id: 'h_lv', raceId: 'race_52', level: 3 });
      expect(lv3.chapters.map((c) => c.isUnlocked)).toEqual([true, true, false]);

      const lv4 = buildHeroStoryProfile({ id: 'h_lv', raceId: 'race_52', level: 4 });
      expect(lv4.chapters.map((c) => c.isUnlocked)).toEqual([true, true, false]);

      const lv5 = buildHeroStoryProfile({ id: 'h_lv', raceId: 'race_52', level: 5 });
      expect(lv5.chapters.map((c) => c.isUnlocked)).toEqual([true, true, true]);
    });

    it('safely guards NaN, Infinity, negative, and missing inputs', () => {
      const unsafeProfile = buildHeroStoryProfile({
        id: '   ',
        name: '   ',
        raceId: 'unknown_race',
        level: Number.NaN,
        role: undefined,
      });

      expect(unsafeProfile.heroId).toBe('hero_unknown');
      expect(PERSIAN_SCRIPT_REGEX.test(unsafeProfile.heroName)).toBe(true);
      expect(unsafeProfile.chapters.map((c) => c.isUnlocked)).toEqual([true, false, false]);

      const negativeLv = buildHeroStoryProfile({
        id: 'h_neg',
        raceId: 'race_77',
        level: -99,
      });
      expect(negativeLv.chapters.map((c) => c.isUnlocked)).toEqual([true, false, false]);

      const infLv = buildHeroStoryProfile({
        id: 'h_inf',
        raceId: 'race_77',
        level: Number.POSITIVE_INFINITY,
      });
      expect(infLv.chapters.map((c) => c.isUnlocked)).toEqual([true, false, false]);
    });
  });

  describe('evaluateHeroTrainingPlan', () => {
    it('returns 4-6 deterministic skill nodes across all categories & animation kinds with finite scaled costs', () => {
      const plan = evaluateHeroTrainingPlan({
        heroId: 'hero_train_1',
        heroLevel: 3,
        raceId: 'race_64',
        learnedRanks: {},
        resources: { gold: 500, energy: 200 },
      });

      expect(plan.heroId).toBe('hero_train_1');
      expect(plan.skills.length).toBeGreaterThanOrEqual(4);
      expect(plan.skills.length).toBeLessThanOrEqual(6);
      expect(plan.totalLearnedRanks).toBe(0);
      expect(plan.totalAttackBonus).toBe(0);
      expect(plan.totalDefenseBonus).toBe(0);
      expect(plan.totalLeadershipBonus).toBe(0);

      const categories = new Set(plan.skills.map((s) => s.category));
      expect(categories).toEqual(new Set(['combat', 'defense', 'command', 'dao']));

      const animations = new Set<HeroTrainingAnimationKind>(
        plan.skills.map((s) => s.animationKind),
      );
      expect(animations).toEqual(new Set(['strike', 'guard', 'channel', 'cheer']));

      for (const skill of plan.skills) {
        expect(Number.isFinite(skill.goldCost)).toBe(true);
        expect(Number.isFinite(skill.energyCost)).toBe(true);
        expect(skill.goldCost).toBeGreaterThan(0);
        expect(skill.energyCost).toBeGreaterThan(0);
        expect(skill.maxRank).toBeGreaterThan(0);
        expect(skill.currentRank).toBe(0);
        expect(skill.canTrain).toBe(true);
        expect(skill.blockingReasonFa).toBeNull();
      }
    });

    it('scales costs by rank, computes exact cumulative stat bonuses, and flags blocking reasons accurately', () => {
      const rank0Plan = evaluateHeroTrainingPlan({
        heroId: 'hero_scale',
        learnedRanks: {},
        resources: { gold: 1000, energy: 1000 },
      });
      const rank1Plan = evaluateHeroTrainingPlan({
        heroId: 'hero_scale',
        learnedRanks: {
          combat_strike: 2, // +16 ATK
          defense_bastion: 1, // +8 DEF
          command_banner: 1, // +2 ATK, +2 DEF, +6 LEAD
          dao_channeling: 1, // +4 ATK, +4 DEF, +4 LEAD
        },
        resources: { gold: 1000, energy: 1000 },
      });

      expect(rank1Plan.totalLearnedRanks).toBe(5);
      expect(rank1Plan.totalAttackBonus).toBe(22);
      expect(rank1Plan.totalDefenseBonus).toBe(14);
      expect(rank1Plan.totalLeadershipBonus).toBe(10);

      const strike0 = rank0Plan.skills.find((s) => s.id === 'combat_strike')!;
      const strike2 = rank1Plan.skills.find((s) => s.id === 'combat_strike')!;
      expect(strike2.goldCost).toBeGreaterThan(strike0.goldCost);
      expect(strike2.energyCost).toBeGreaterThan(strike0.energyCost);

      // Gold shortage
      const lowGoldPlan = evaluateHeroTrainingPlan({
        heroId: 'hero_scale',
        resources: { gold: 10, energy: 500 },
      });
      for (const skill of lowGoldPlan.skills) {
        expect(skill.canTrain).toBe(false);
        expect(skill.blockingReasonFa).toContain('طلا');
      }

      // Energy shortage
      const lowEnergyPlan = evaluateHeroTrainingPlan({
        heroId: 'hero_scale',
        resources: { gold: 500, energy: 2 },
      });
      for (const skill of lowEnergyPlan.skills) {
        expect(skill.canTrain).toBe(false);
        expect(skill.blockingReasonFa).toContain('انرژی');
      }

      // Both short
      const emptyResPlan = evaluateHeroTrainingPlan({
        heroId: 'hero_scale',
        resources: { gold: 0, energy: 0 },
      });
      for (const skill of emptyResPlan.skills) {
        expect(skill.canTrain).toBe(false);
        expect(skill.blockingReasonFa).toContain('طلا');
        expect(skill.blockingReasonFa).toContain('انرژی');
      }

      // Maxed skill
      const maxedPlan = evaluateHeroTrainingPlan({
        heroId: 'hero_scale',
        learnedRanks: { combat_strike: strike0.maxRank },
        resources: { gold: 9999, energy: 9999 },
      });
      const maxedStrike = maxedPlan.skills.find((s) => s.id === 'combat_strike')!;
      expect(maxedStrike.currentRank).toBe(maxedStrike.maxRank);
      expect(maxedStrike.goldCost).toBe(0);
      expect(maxedStrike.energyCost).toBe(0);
      expect(maxedStrike.canTrain).toBe(false);
      expect(maxedStrike.blockingReasonFa).toContain('حداکثر');
    });
  });

  describe('applyHeroSkillTraining', () => {
    it('deducts exact Gold & Energy, increments rank immutably, and returns matching animationKind', () => {
      const initialRanks: Record<string, number> = { combat_strike: 1 };
      const snapshot = { ...initialRanks };

      const planBefore = evaluateHeroTrainingPlan({
        heroId: 'hero_imm',
        learnedRanks: initialRanks,
        resources: { gold: 300, energy: 100 },
      });
      const targetBefore = planBefore.skills.find((s) => s.id === 'combat_strike')!;

      const result = applyHeroSkillTraining({
        heroId: 'hero_imm',
        skillId: 'combat_strike',
        heroLevel: 3,
        learnedRanks: initialRanks,
        resources: { gold: 300, energy: 100 },
      });

      // Input object remains completely untouched
      expect(initialRanks).toEqual(snapshot);
      expect(result.nextLearnedRanks).not.toBe(initialRanks);

      expect(result.trained).toBe(true);
      expect(result.nextLearnedRanks.combat_strike).toBe(2);
      expect(result.nextGold).toBe(300 - targetBefore.goldCost);
      expect(result.nextEnergy).toBe(100 - targetBefore.energyCost);
      expect(result.animationKind).toBe('strike');
      expect(PERSIAN_SCRIPT_REGEX.test(result.messageFa)).toBe(true);
    });

    it('caps at maxRank and returns trained: false with untouched state when unaffordable or maxed', () => {
      // Unaffordable
      const unaffordable = applyHeroSkillTraining({
        heroId: 'hero_cap',
        skillId: 'dao_channeling',
        learnedRanks: { dao_channeling: 1 },
        resources: { gold: 15, energy: 500 },
      });
      expect(unaffordable.trained).toBe(false);
      expect(unaffordable.nextLearnedRanks).toEqual({ dao_channeling: 1 });
      expect(unaffordable.nextGold).toBe(15);
      expect(unaffordable.nextEnergy).toBe(500);
      expect(unaffordable.animationKind).toBe('channel');

      // Train up to maxRank (combat_vanguard has maxRank = 3)
      let ranks: Record<string, number> = {};
      let gold = 500;
      let energy = 500;
      for (let i = 0; i < 3; i += 1) {
        const step = applyHeroSkillTraining({
          heroId: 'hero_cap',
          skillId: 'combat_vanguard',
          learnedRanks: ranks,
          resources: { gold, energy },
        });
        expect(step.trained).toBe(true);
        ranks = step.nextLearnedRanks;
        gold = step.nextGold;
        energy = step.nextEnergy;
      }
      expect(ranks.combat_vanguard).toBe(3);

      // Attempt rank 4 -> blocked & untouched
      const overMax = applyHeroSkillTraining({
        heroId: 'hero_cap',
        skillId: 'combat_vanguard',
        learnedRanks: ranks,
        resources: { gold, energy },
      });
      expect(overMax.trained).toBe(false);
      expect(overMax.nextLearnedRanks.combat_vanguard).toBe(3);
      expect(overMax.nextGold).toBe(gold);
      expect(overMax.nextEnergy).toBe(energy);
    });

    it('safely handles NaN, Infinity, negative, and missing inputs without throwing or returning NaN', () => {
      const badResources = applyHeroSkillTraining({
        heroId: 'hero_bad',
        skillId: 'defense_bastion',
        heroLevel: Number.NaN,
        learnedRanks: {
          defense_bastion: Number.NaN,
          combat_strike: -10,
          command_banner: 999,
        },
        resources: {
          gold: Number.NaN,
          energy: -50,
        },
      });

      expect(badResources.trained).toBe(false);
      expect(Number.isFinite(badResources.nextGold)).toBe(true);
      expect(Number.isFinite(badResources.nextEnergy)).toBe(true);
      expect(badResources.nextGold).toBe(0);
      expect(badResources.nextEnergy).toBe(0);
      expect(badResources.nextLearnedRanks.defense_bastion).toBe(0);
      expect(badResources.nextLearnedRanks.combat_strike).toBe(0);
      // Clamped to maxRank (4 for command_banner)
      expect(badResources.nextLearnedRanks.command_banner).toBe(4);

      const unknownSkill = applyHeroSkillTraining({
        heroId: 'hero_bad',
        skillId: 'non_existent_skill',
        resources: { gold: 100, energy: 100 },
      });
      expect(unknownSkill.trained).toBe(false);
      expect(unknownSkill.nextGold).toBe(100);
      expect(unknownSkill.nextEnergy).toBe(100);
    });
  });

  describe('Phase 11 — heroStoryModalViewModel guardrails', () => {
    it('formats unlocked vs. locked chapter summary labels cleanly for Lv.1, Lv.3, and Lv.5+ heroes', () => {
      const lv1 = buildHeroStoryModalViewModel({
        id: 'hero_modal_lv1',
        name: 'آرشام',
        raceId: 'race_12',
        level: 1,
        role: 'warrior',
      });
      expect(lv1.level).toBe(1);
      expect(lv1.levelBadgeFa).toBe('سطح ۱');
      expect(lv1.unlockedChaptersCount).toBe(1);
      expect(lv1.totalChaptersCount).toBe(3);
      expect(lv1.progressSummaryFa).toBe('۱ از ۳ فصل بازشده');
      expect(lv1.chapters[0].isUnlocked).toBe(true);
      expect(lv1.chapters[0].statusLabelFa).toBe('بازشده');
      expect(lv1.chapters[0].lockRequirementFa).toBeNull();
      expect(lv1.chapters[0].bodyFa).toBeTruthy();
      expect(lv1.chapters[1].isUnlocked).toBe(false);
      expect(lv1.chapters[1].statusLabelFa).toBe('قفل‌شده');
      expect(lv1.chapters[1].bodyFa).toBeNull();
      expect(lv1.chapters[1].lockRequirementFa).toBe('قفل‌شده — در سطح ۳ باز می‌شود');
      expect(lv1.chapters[2].isUnlocked).toBe(false);
      expect(lv1.chapters[2].lockRequirementFa).toBe('قفل‌شده — در سطح ۵ باز می‌شود');

      const lv3 = buildHeroStoryModalViewModel({
        id: 'hero_modal_lv3',
        name: 'سلنا',
        raceId: 'race_58',
        level: 3,
        role: 'mage',
      });
      expect(lv3.level).toBe(3);
      expect(lv3.levelBadgeFa).toBe('سطح ۳');
      expect(lv3.unlockedChaptersCount).toBe(2);
      expect(lv3.progressSummaryFa).toBe('۲ از ۳ فصل بازشده');
      expect(lv3.chapters.map((c) => c.isUnlocked)).toEqual([true, true, false]);
      expect(lv3.chapters[1].bodyFa).toBeTruthy();
      expect(lv3.chapters[2].bodyFa).toBeNull();
      expect(lv3.chapters[2].lockRequirementFa).toContain('قفل‌شده');
      expect(lv3.chapters[2].lockRequirementFa).toContain('۵');

      const lv8 = buildHeroStoryModalViewModel({
        id: 'hero_modal_lv8',
        name: 'پارسا',
        raceId: 'race_94',
        level: 8,
        role: 'guardian',
      });
      expect(lv8.level).toBe(8);
      expect(lv8.levelBadgeFa).toBe(`سطح ${formatStoryPersianDigits(8)}`);
      expect(lv8.unlockedChaptersCount).toBe(3);
      expect(lv8.progressSummaryFa).toBe('۳ از ۳ فصل بازشده');
      for (const chapter of lv8.chapters) {
        expect(chapter.isUnlocked).toBe(true);
        expect(chapter.statusLabelFa).toBe('بازشده');
        expect(chapter.lockRequirementFa).toBeNull();
        expect(chapter.bodyFa).toBeTruthy();
      }
    });

    it('formats race-aware story view-models across race_1..race_100 at Lv.1, Lv.3, and Lv.5+ and guards bad levels', () => {
      const testLevels = [1, 3, 5] as const;

      for (let i = 1; i <= 100; i += 1) {
        const raceId = `race_${i}`;
        const expectedRace = ALL_RACES[i - 1];
        const level = testLevels[(i - 1) % testLevels.length];

        const vm = buildHeroStoryModalViewModel({
          id: `hero_vm_${i}`,
          name: `قهرمان ${formatStoryPersianDigits(i)}`,
          raceId,
          level,
          role: i % 2 === 0 ? 'researcher' : 'warrior',
        });

        expect(vm.raceId).toBe(raceId);
        expect(vm.raceNameFa).toBe(expectedRace.name);
        expect(vm.raceNameFa).not.toMatch(/^race_\d+$/i);
        expect(vm.epithetFa).toContain(expectedRace.name);
        expect(vm.originSummaryFa).toContain(expectedRace.name);
        expect(vm.originSummaryFa).not.toContain(raceId);
        expect(vm.chapters).toHaveLength(3);
        expect(vm.unlockedChaptersCount).toBe(level === 1 ? 1 : level === 3 ? 2 : 3);
      }

      const nanVm = buildHeroStoryModalViewModel({
        id: 'hero_nan',
        raceId: 'race_75',
        level: Number.NaN,
      });
      expect(nanVm.level).toBe(1);
      expect(nanVm.levelBadgeFa).toBe('سطح ۱');
      expect(nanVm.unlockedChaptersCount).toBe(1);
    });
  });
});
