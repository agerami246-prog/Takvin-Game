import { describe, expect, it } from 'vitest';
import { ALL_RACES } from '../../data/raceData';
import { CORE_BIOME_IDS } from '../ecologyEngine';
import {
  advanceJobMastery,
  advanceSkillMastery,
  calculateCitizenJobEfficiency,
  calculateSkillInheritanceChance,
  canUnlockTech,
  CIVILIZATION_PROGRESSION_CONFIG,
  deriveRaceMechanicalProfile,
  evaluateHunterHeroAwakening,
  evaluateHunterRank,
  evaluateTechTreeModifiers,
  getAvailableTechNodes,
  getJobBranchTree,
  getJobMasteryTierSpec,
  getSkillMasteryTierSpec,
  getTechNodeById,
  HUNTER_RANK_SPECS,
  HUNTER_RANKS,
  JOB_BRANCH_IDS,
  JOB_BRANCH_SPECS,
  JOB_MASTERY_TIERS,
  MAX_JOB_MASTERY_TIER,
  MAX_SKILL_MASTERY_TIER,
  NEUTRAL_TECH_TREE_MODIFIERS,
  resolveAvailableJobRoles,
  SKILL_MASTERY_TIERS,
  TECH_TREE_NODES,
  unlockTechNode,
  type JobBranchId,
} from '../civilizationProgressionEngine';

describe('civilizationProgressionEngine - Race Mechanical Standardization (100+ races)', () => {
  it('deterministically standardizes all 100 race IDs (race_1..race_100) within strict bounds', () => {
    const signatures = new Set<string>();

    for (let i = 1; i <= 100; i += 1) {
      const id = `race_${i}`;
      const profileA = deriveRaceMechanicalProfile(id, 'temperate');
      const profileB = deriveRaceMechanicalProfile(id, 'temperate');

      // 100% deterministic
      expect(profileA).toEqual(profileB);

      // Strict numeric bounds
      expect(Number.isFinite(profileA.economyMod)).toBe(true);
      expect(Number.isFinite(profileA.combatMod)).toBe(true);
      expect(Number.isFinite(profileA.researchMod)).toBe(true);
      expect(Number.isFinite(profileA.lifespanBaseYears)).toBe(true);
      expect(Number.isFinite(profileA.biomeMismatchPenalty)).toBe(true);

      expect(profileA.economyMod).toBeGreaterThanOrEqual(CIVILIZATION_PROGRESSION_CONFIG.race.minMod);
      expect(profileA.economyMod).toBeLessThanOrEqual(CIVILIZATION_PROGRESSION_CONFIG.race.maxMod);
      expect(profileA.combatMod).toBeGreaterThanOrEqual(CIVILIZATION_PROGRESSION_CONFIG.race.minMod);
      expect(profileA.combatMod).toBeLessThanOrEqual(CIVILIZATION_PROGRESSION_CONFIG.race.maxMod);
      expect(profileA.researchMod).toBeGreaterThanOrEqual(CIVILIZATION_PROGRESSION_CONFIG.race.minMod);
      expect(profileA.researchMod).toBeLessThanOrEqual(CIVILIZATION_PROGRESSION_CONFIG.race.maxMod);
      expect(profileA.lifespanBaseYears).toBeGreaterThanOrEqual(
        CIVILIZATION_PROGRESSION_CONFIG.race.minLifespanYears,
      );
      expect(profileA.lifespanBaseYears).toBeLessThanOrEqual(
        CIVILIZATION_PROGRESSION_CONFIG.race.maxLifespanYears,
      );
      expect(CORE_BIOME_IDS).toContain(profileA.preferredBiome);
      expect(profileA.biomeMismatchPenalty).toBeGreaterThanOrEqual(0);
      expect(profileA.biomeMismatchPenalty).toBeLessThanOrEqual(
        CIVILIZATION_PROGRESSION_CONFIG.race.maxBiomeMismatchPenalty,
      );
      expect(profileA.preferredJobBranches.length).toBeGreaterThanOrEqual(2);
      expect(profileA.summaryFa.trim().length).toBeGreaterThan(0);

      signatures.add(
        `${profileA.economyMod}|${profileA.combatMod}|${profileA.researchMod}|${profileA.lifespanBaseYears}|${profileA.preferredBiome}`,
      );
    }

    // Scalable diversity: 100 races should produce rich mechanical variety, not a single fallback
    expect(signatures.size).toBeGreaterThanOrEqual(80);
  });

  it('resolves existing races by ID or Persian name identically and applies biome mismatch penalties', () => {
    const sirenById = deriveRaceMechanicalProfile('race_18', 'ocean');
    const sirenByName = deriveRaceMechanicalProfile(ALL_RACES[17].name, 'ocean');
    expect(sirenById).toEqual(sirenByName);
    expect(sirenById.preferredBiome).toBe('ocean');
    expect(sirenById.biomeCompatibility).toBe('ideal');
    expect(sirenById.biomeMismatchPenalty).toBe(0);
    expect(sirenById.effectiveEconomyMod).toBe(sirenById.economyMod);

    const sirenInVolcanic = deriveRaceMechanicalProfile('race_18', 'volcanic');
    expect(sirenInVolcanic.biomeCompatibility).toBe('harsh');
    expect(sirenInVolcanic.biomeMismatchPenalty).toBeGreaterThan(0.15);
    expect(sirenInVolcanic.effectiveEconomyMod).toBeLessThan(sirenById.effectiveEconomyMod);

    const sirenInTemperate = deriveRaceMechanicalProfile('race_18', 'temperate');
    expect(sirenInTemperate.biomeMismatchPenalty).toBeGreaterThan(0);
    expect(sirenInTemperate.biomeMismatchPenalty).toBeLessThan(sirenInVolcanic.biomeMismatchPenalty);

    // Humans have stronger adaptability in mismatched biomes than extreme specialists
    const humanInVolcanic = deriveRaceMechanicalProfile('race_1', 'volcanic');
    expect(humanInVolcanic.biomeMismatchPenalty).toBeGreaterThan(0);
    expect(humanInVolcanic.biomeMismatchPenalty).toBeLessThan(sirenInVolcanic.biomeMismatchPenalty);

    // Safe fallback for empty/null/unknown inputs
    const fallback = deriveRaceMechanicalProfile(undefined, null);
    expect(fallback.raceId).toBe('race_1');
    expect(fallback.biomeMismatchPenalty).toBe(0);
  });
});

describe('civilizationProgressionEngine - 10 Job Branches, Tree Structure & 7 Mastery Tiers', () => {
  it('defines all 10 canonical JobBranchIds with valid acyclic role trees', () => {
    const expectedBranches: JobBranchId[] = [
      'nature_food',
      'mining_water',
      'industry',
      'trade',
      'science_edu',
      'medicine',
      'governance',
      'arts_media',
      'military',
      'hunter_guild',
    ];
    expect(JOB_BRANCH_IDS).toEqual(expectedBranches);

    for (const branchId of JOB_BRANCH_IDS) {
      const spec = JOB_BRANCH_SPECS[branchId];
      expect(spec.id).toBe(branchId);
      expect(spec.labelFa.trim().length).toBeGreaterThan(0);
      expect(spec.shortLabelFa.trim().length).toBeGreaterThan(0);

      const tree = getJobBranchTree(branchId);
      expect(tree.length).toBeGreaterThanOrEqual(4);

      const nodeIds = new Set(tree.map((node) => node.id));
      expect(nodeIds.size).toBe(tree.length);

      const roots = tree.filter((node) => node.parentRoleId === null);
      expect(roots.length).toBe(1);

      for (const node of tree) {
        if (node.parentRoleId !== null) {
          expect(nodeIds.has(node.parentRoleId)).toBe(true);
          expect(node.parentRoleId).not.toBe(node.id);
        }
      }

      // Era 1 Tier 1 unlocks at least the root role; Tier 7 Era 6 unlocks all
      expect(resolveAvailableJobRoles(branchId, 1, 1).length).toBe(1);
      expect(resolveAvailableJobRoles(branchId, 7, 6).length).toBe(tree.length);
    }
  });

  it('defines 7 Job Mastery Tiers from کارآموز (0.6x) to استاد اعظم (3.5x) monotonically', () => {
    expect(JOB_MASTERY_TIERS).toHaveLength(7);
    expect(JOB_MASTERY_TIERS[0].tier).toBe(1);
    expect(JOB_MASTERY_TIERS[0].titleFa).toBe('کارآموز');
    expect(JOB_MASTERY_TIERS[0].efficiencyMultiplier).toBe(0.6);

    expect(JOB_MASTERY_TIERS[6].tier).toBe(7);
    expect(JOB_MASTERY_TIERS[6].titleFa).toBe('استاد اعظم');
    expect(JOB_MASTERY_TIERS[6].efficiencyMultiplier).toBe(3.5);
    expect(JOB_MASTERY_TIERS[6].xpRequiredForNext).toBe(0);

    for (let i = 1; i < JOB_MASTERY_TIERS.length; i += 1) {
      expect(JOB_MASTERY_TIERS[i].efficiencyMultiplier).toBeGreaterThan(
        JOB_MASTERY_TIERS[i - 1].efficiencyMultiplier,
      );
      expect(JOB_MASTERY_TIERS[i - 1].xpRequiredForNext).toBeGreaterThan(0);
    }

    // Clamping checks on spec lookup
    expect(getJobMasteryTierSpec(-5).tier).toBe(1);
    expect(getJobMasteryTierSpec(99).tier).toBe(7);
    expect(getJobMasteryTierSpec(Number.NaN).tier).toBe(1);
  });

  it('calculates bounded citizen job efficiency cleanly without NaN or negative values', () => {
    const apprentice = calculateCitizenJobEfficiency({
      jobTier: 1,
      skillTierAvg: 1,
      toolFactor: 1,
      moraleFactor: 1,
    });
    const specialist = calculateCitizenJobEfficiency({
      jobTier: 4,
      skillTierAvg: 3,
      toolFactor: 1.25,
      moraleFactor: 1.1,
    });
    const grandmaster = calculateCitizenJobEfficiency({
      jobTier: 7,
      skillTierAvg: 6,
      toolFactor: 2.0,
      moraleFactor: 1.5,
    });
    const lowMorale = calculateCitizenJobEfficiency({
      jobTier: 4,
      skillTierAvg: 3,
      toolFactor: 1.25,
      moraleFactor: 0.6,
    });

    expect(apprentice).toBeGreaterThan(0);
    expect(specialist).toBeGreaterThan(apprentice);
    expect(grandmaster).toBeGreaterThan(specialist);
    expect(grandmaster).toBeLessThanOrEqual(CIVILIZATION_PROGRESSION_CONFIG.job.maxCitizenEfficiency);
    expect(lowMorale).toBeLessThan(specialist);

    // Corrupted inputs must stay strictly finite and bounded
    const corrupted = calculateCitizenJobEfficiency({
      jobTier: Number.NaN,
      skillTierAvg: Number.NEGATIVE_INFINITY,
      toolFactor: -50,
      moraleFactor: Number.POSITIVE_INFINITY,
      biomeMismatchPenalty: 99,
    });
    expect(Number.isFinite(corrupted)).toBe(true);
    expect(corrupted).toBeGreaterThanOrEqual(CIVILIZATION_PROGRESSION_CONFIG.job.minCitizenEfficiency);
    expect(corrupted).toBeLessThanOrEqual(CIVILIZATION_PROGRESSION_CONFIG.job.maxCitizenEfficiency);
  });

  it('advances job mastery XP with aptitude carry-over and stops cleanly at Tier 7', () => {
    // Tier 1 requires 100 XP, Tier 2 requires 220 XP -> 350 XP at 1.0x aptitude reaches Tier 3 with 30 XP left
    const step1 = advanceJobMastery(1, 0, 350, 1);
    expect(step1.tier).toBe(3);
    expect(step1.tiersGained).toBe(2);
    expect(step1.xp).toBe(30);
    expect(step1.xpToNext).toBe(JOB_MASTERY_TIERS[2].xpRequiredForNext);
    expect(step1.isMaxTier).toBe(false);

    // High aptitude accelerates XP gain
    const boosted = advanceJobMastery(1, 0, 100, 1.5);
    expect(boosted.effectiveXpGained).toBe(150);
    expect(boosted.tier).toBe(2);
    expect(boosted.xp).toBe(50);

    // Massive XP caps cleanly at Tier 7 with xp = 0 and xpToNext = 0
    const maxed = advanceJobMastery(1, 0, 999_999, 2);
    expect(maxed.tier).toBe(MAX_JOB_MASTERY_TIER);
    expect(maxed.titleFa).toBe('استاد اعظم');
    expect(maxed.xp).toBe(0);
    expect(maxed.xpToNext).toBe(0);
    expect(maxed.isMaxTier).toBe(true);

    // Already max tier stays idempotent
    const afterMax = advanceJobMastery(7, 50, 500, 1.2);
    expect(afterMax.tier).toBe(7);
    expect(afterMax.tiersGained).toBe(0);
    expect(afterMax.xp).toBe(0);

    // Negative / NaN inputs never break state
    const safeInvalid = advanceJobMastery(Number.NaN, -10, Number.NaN, Number.NEGATIVE_INFINITY);
    expect(safeInvalid.tier).toBe(1);
    expect(safeInvalid.xp).toBe(0);
    expect(safeInvalid.tiersGained).toBe(0);
  });
});

describe('civilizationProgressionEngine - Hunter Ranks (F-S) & 6 Skill Mastery Tiers', () => {
  it('defines Hunter Ranks F through S with monotonic wealth, bounded mortality, and Rank-S-only hero awakening', () => {
    expect(HUNTER_RANKS).toEqual(['F', 'E', 'D', 'C', 'B', 'A', 'S']);

    for (let i = 0; i < HUNTER_RANKS.length; i += 1) {
      const rank = HUNTER_RANKS[i];
      const spec = HUNTER_RANK_SPECS[rank];

      expect(spec.rank).toBe(rank);
      expect(spec.order).toBe(i + 1);
      expect(spec.titleFa.trim().length).toBeGreaterThan(0);
      expect(spec.wealthTierLabelFa.trim().length).toBeGreaterThan(0);
      expect(spec.mortalityRisk).toBeGreaterThanOrEqual(
        CIVILIZATION_PROGRESSION_CONFIG.hunter.minMortalityRisk,
      );
      expect(spec.mortalityRisk).toBeLessThanOrEqual(
        CIVILIZATION_PROGRESSION_CONFIG.hunter.maxMortalityRisk,
      );

      if (rank === 'S') {
        expect(spec.heroAwakeningEligible).toBe(true);
        expect(spec.awakeningChanceBase).toBeGreaterThan(0);
      } else {
        expect(spec.heroAwakeningEligible).toBe(false);
        expect(spec.awakeningChanceBase).toBe(0);
      }

      if (i > 0) {
        const prev = HUNTER_RANK_SPECS[HUNTER_RANKS[i - 1]];
        expect(spec.wealthMultiplier).toBeGreaterThan(prev.wealthMultiplier);
        expect(spec.minPowerScore).toBeGreaterThan(prev.minPowerScore);
        expect(spec.minHuntsCompleted).toBeGreaterThan(prev.minHuntsCompleted);
      }
    }
  });

  it('evaluates hunter rank progression and enforces Rank-S hero awakening eligibility', () => {
    const rookie = evaluateHunterRank({ powerScore: 50, huntsCompleted: 0 });
    expect(rookie.rank).toBe('F');
    expect(rookie.heroAwakeningEligible).toBe(false);
    expect(rookie.nextRank?.rank).toBe('E');

    const veteran = evaluateHunterRank({
      powerScore: 1600,
      huntsCompleted: 40,
      jobTier: 4,
      skillTierAvg: 3,
    });
    expect(veteran.rank).toBe('B');
    expect(veteran.heroAwakeningEligible).toBe(false);

    const apex = evaluateHunterRank({
      powerScore: 7000,
      huntsCompleted: 120,
      jobTier: 6,
      skillTierAvg: 5,
    });
    expect(apex.rank).toBe('S');
    expect(apex.heroAwakeningEligible).toBe(true);
    expect(apex.nextRank).toBeNull();
    expect(apex.progressToNextPercent).toBe(100);

    // Awakening check
    const deniedA = evaluateHunterHeroAwakening('A', 6, true);
    expect(deniedA.eligible).toBe(false);
    expect(deniedA.awakeningChance).toBe(0);

    const allowedS = evaluateHunterHeroAwakening('S', 5, true);
    expect(allowedS.eligible).toBe(true);
    expect(allowedS.awakeningChance).toBeGreaterThan(HUNTER_RANK_SPECS.S.awakeningChanceBase);
    expect(allowedS.awakeningChance).toBeLessThanOrEqual(
      CIVILIZATION_PROGRESSION_CONFIG.hunter.maxAwakeningChance,
    );
  });

  it('defines 6 Skill Mastery Tiers (مقدماتی to متعالی) with monotonic powerBonus and TK-19 inheritanceChance', () => {
    expect(SKILL_MASTERY_TIERS).toHaveLength(6);
    expect(SKILL_MASTERY_TIERS[0].titleFa).toBe('مقدماتی');
    expect(SKILL_MASTERY_TIERS[5].titleFa).toBe('متعالی');
    expect(SKILL_MASTERY_TIERS[5].xpRequiredForNext).toBe(0);

    for (let i = 1; i < SKILL_MASTERY_TIERS.length; i += 1) {
      expect(SKILL_MASTERY_TIERS[i].powerBonus).toBeGreaterThan(
        SKILL_MASTERY_TIERS[i - 1].powerBonus,
      );
      expect(SKILL_MASTERY_TIERS[i].inheritanceChance).toBeGreaterThan(
        SKILL_MASTERY_TIERS[i - 1].inheritanceChance,
      );
    }

    expect(getSkillMasteryTierSpec(0).tier).toBe(1);
    expect(getSkillMasteryTierSpec(99).tier).toBe(6);

    const prog = advanceSkillMastery(1, 0, 270, 1);
    // Tier 1 needs 80, Tier 2 needs 180 -> total 260 -> Tier 3 with 10 XP left
    expect(prog.tier).toBe(3);
    expect(prog.tiersGained).toBe(2);
    expect(prog.xp).toBe(10);

    const capped = advanceSkillMastery(1, 0, 50_000, 1.5);
    expect(capped.tier).toBe(MAX_SKILL_MASTERY_TIER);
    expect(capped.titleFa).toBe('متعالی');
    expect(capped.isMaxTier).toBe(true);
    expect(capped.xp).toBe(0);

    // TK-19 inheritance chance scales monotonically and stays bounded in [0.05, 0.95]
    const lowInherit = calculateSkillInheritanceChance(1, 1, false);
    const highInherit = calculateSkillInheritanceChance(6, 1.3, true);
    expect(highInherit).toBeGreaterThan(lowInherit);
    expect(lowInherit).toBeGreaterThanOrEqual(0.05);
    expect(highInherit).toBeLessThanOrEqual(0.95);
  });
});

describe('civilizationProgressionEngine - DAG Tech Tree Engine', () => {
  it('forms a valid cycle-free DAG with monotonic era dependencies across all nodes', () => {
    const idSet = new Set<string>();
    for (const node of TECH_TREE_NODES) {
      expect(idSet.has(node.id)).toBe(false);
      idSet.add(node.id);
      expect(node.nameFa.trim().length).toBeGreaterThan(0);
      expect(node.researchCost).toBeGreaterThan(0);
    }

    // Verify all prerequisites exist and have prereq.era <= node.era (guarantees acyclicity)
    const visiting = new Set<string>();
    const visited = new Set<string>();

    const checkAcyclic = (nodeId: string): void => {
      if (visited.has(nodeId)) return;
      expect(visiting.has(nodeId)).toBe(false);
      visiting.add(nodeId);
      const node = getTechNodeById(nodeId);
      expect(node).toBeDefined();
      for (const prereqId of node!.prerequisites) {
        const prereq = getTechNodeById(prereqId);
        expect(prereq).toBeDefined();
        expect(prereq!.era).toBeLessThanOrEqual(node!.era);
        checkAcyclic(prereqId);
      }
      visiting.delete(nodeId);
      visited.add(nodeId);
    };

    for (const node of TECH_TREE_NODES) {
      checkAcyclic(node.id);
    }
    expect(visited.size).toBe(TECH_TREE_NODES.length);
  });

  it('enforces prerequisites, era gates, research budgets, and immutable unlocking', () => {
    const initialAvailable = getAvailableTechNodes([], 1);
    expect(initialAvailable.length).toBeGreaterThanOrEqual(4);
    expect(initialAvailable.every((node) => node.era === 1 && node.prerequisites.length === 0)).toBe(
      true,
    );

    // Cannot unlock Era 2 tech before Era 2 or without prerequisites
    const blocked = canUnlockTech('tech_bronze_metallurgy', [], 1, 500);
    expect(blocked.canUnlock).toBe(false);
    expect(blocked.eraMet).toBe(false);
    expect(blocked.missingPrerequisites).toContain('tech_stone_tools');

    // Insufficient budget blocks unlock cleanly
    const tooExpensive = unlockTechNode('tech_stone_tools', [], 1, 10);
    expect(tooExpensive.unlocked).toBe(false);
    expect(tooExpensive.unlockedTechIds).toEqual([]);
    expect(tooExpensive.remainingResearch).toBe(10);

    // Valid unlock is immutable and deducts research cost
    const existing: string[] = [];
    const unlocked1 = unlockTechNode('tech_stone_tools', existing, 1, 100);
    expect(existing).toEqual([]); // original input untouched
    expect(unlocked1.unlocked).toBe(true);
    expect(unlocked1.unlockedTechIds).toEqual(['tech_stone_tools']);
    expect(unlocked1.spentResearch).toBe(40);
    expect(unlocked1.remainingResearch).toBe(60);

    // Duplicate unlock is rejected cleanly
    const duplicate = unlockTechNode('tech_stone_tools', unlocked1.unlockedTechIds, 1, 200);
    expect(duplicate.unlocked).toBe(false);
    expect(duplicate.unlockedTechIds).toEqual(['tech_stone_tools']);

    // Now Era 2 bronze metallurgy is unlockable
    const unlocked2 = unlockTechNode('tech_bronze_metallurgy', unlocked1.unlockedTechIds, 2, 200);
    expect(unlocked2.unlocked).toBe(true);
    expect(unlocked2.unlockedTechIds).toEqual(['tech_stone_tools', 'tech_bronze_metallurgy']);
  });

  it('aggregates tech modifiers with strict caps and feeds toolFactor cleanly into job efficiency', () => {
    expect(evaluateTechTreeModifiers([])).toEqual(NEUTRAL_TECH_TREE_MODIFIERS);
    expect(evaluateTechTreeModifiers(['unknown_tech', ''])).toEqual(NEUTRAL_TECH_TREE_MODIFIERS);

    const earlyMods = evaluateTechTreeModifiers([
      'tech_stone_tools',
      'tech_stone_tools', // duplicate ignored
      'tech_tribal_spears',
    ]);
    expect(earlyMods.unlockedCount).toBe(2);
    expect(earlyMods.economyMultiplier).toBeGreaterThan(1);
    expect(earlyMods.combatMultiplier).toBeGreaterThan(1);
    expect(earlyMods.toolFactor).toBeGreaterThan(1);
    expect(earlyMods.maxHunterRankCap).toBe('E');
    expect(earlyMods.unlockedJobBranches).toContain('industry');
    expect(earlyMods.unlockedJobBranches).toContain('hunter_guild');

    // Full tech tree stays strictly within configured caps
    const allIds = TECH_TREE_NODES.map((n) => n.id);
    const fullMods = evaluateTechTreeModifiers(allIds);
    expect(fullMods.completionPercent).toBe(100);
    expect(fullMods.highestUnlockedEra).toBe(6);
    expect(fullMods.maxHunterRankCap).toBe('S');
    expect(fullMods.unlockedJobBranches).toEqual(JOB_BRANCH_IDS);
    expect(fullMods.economyMultiplier).toBeLessThanOrEqual(
      CIVILIZATION_PROGRESSION_CONFIG.tech.maxEconomyMultiplier,
    );
    expect(fullMods.combatMultiplier).toBeLessThanOrEqual(
      CIVILIZATION_PROGRESSION_CONFIG.tech.maxCombatMultiplier,
    );
    expect(fullMods.researchMultiplier).toBeLessThanOrEqual(
      CIVILIZATION_PROGRESSION_CONFIG.tech.maxResearchMultiplier,
    );
    expect(fullMods.foodMultiplier).toBeLessThanOrEqual(
      CIVILIZATION_PROGRESSION_CONFIG.tech.maxFoodMultiplier,
    );
    expect(fullMods.toolFactor).toBeLessThanOrEqual(
      CIVILIZATION_PROGRESSION_CONFIG.tech.maxToolFactor,
    );

    // Integration: tech toolFactor boosts citizen job efficiency
    const baseEff = calculateCitizenJobEfficiency({
      jobTier: 3,
      skillTierAvg: 2,
      toolFactor: NEUTRAL_TECH_TREE_MODIFIERS.toolFactor,
      moraleFactor: 1,
    });
    const techBoostedEff = calculateCitizenJobEfficiency({
      jobTier: 3,
      skillTierAvg: 2,
      toolFactor: fullMods.toolFactor,
      moraleFactor: 1,
    });
    expect(techBoostedEff).toBeGreaterThan(baseEff);
  });
});
