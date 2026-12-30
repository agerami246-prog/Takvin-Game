import { describe, expect, it } from 'vitest';
import {
  buildTenRoomDungeonProgress,
  computeBalancedEnemyStats,
  evaluateHunterDispatchProgress,
  generateEndlessHunterMissions,
  resolveHeroRankVisualSpec,
  resolveInheritedUnitRaceId,
  type HeroRankTier,
} from '../heroHunterDungeonBalanceEngine';
import { resolveRaceVisualProfile } from '../raceVisualRegistryEngine';

describe('heroHunterDungeonBalanceEngine (Phase 25)', () => {
  describe('A. Mandatory Hero & Army raceId Inheritance & Rank Visuals', () => {
    it('forces heroes, hunters, and soldiers to inherit civilization raceId when unitRaceId is missing or generic', () => {
      const civId = 'race_45'; // خون‌آشامان اشرافی
      const expectedCivProfile = resolveRaceVisualProfile(civId);
      expect(expectedCivProfile.archetype).toBe('undead');

      const genericInputs: Array<string | null | undefined> = [
        undefined,
        null,
        '',
        '   ',
        'default',
        'generic',
        'human',
        'soldier',
        'hero',
        'hunter',
        'unknown',
        'انسان',
        'سرباز',
        'قهرمان',
      ];

      for (const unitRace of genericInputs) {
        const inherited = resolveInheritedUnitRaceId(unitRace, civId);
        expect(inherited).toBe('race_45');
        expect(resolveRaceVisualProfile(inherited).archetype).toBe('undead');
      }

      // Also works with thematic/Persian civilization names
      const fromPersianCiv = resolveInheritedUnitRaceId(undefined, 'خون‌آشامان اشرافی');
      expect(fromPersianCiv).toBe('race_45');
      expect(resolveRaceVisualProfile(fromPersianCiv).archetype).toBe('undead');

      const fromThematicCiv = resolveInheritedUnitRaceId('soldier', 'vampire');
      expect(fromThematicCiv).toBe('vampire');
      expect(resolveRaceVisualProfile(fromThematicCiv).archetype).toBe('undead');
    });

    it('preserves explicit non-generic unit raceId and falls back cleanly when civ is missing', () => {
      expect(resolveInheritedUnitRaceId('race_12', 'race_45')).toBe('race_12');
      expect(resolveInheritedUnitRaceId('dragon', 'race_1')).toBe('dragon');
      expect(resolveInheritedUnitRaceId(undefined, undefined)).toBe('race_1');
      expect(resolveInheritedUnitRaceId(null, '   ')).toBe('race_1');
    });

    it('scales rank visual spec monotonically from F to S while preserving inherited race archetype', () => {
      const ranks: HeroRankTier[] = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];
      let prevScale = 0;

      for (const rank of ranks) {
        const spec = resolveHeroRankVisualSpec(rank, 'race_45');
        expect(spec.rank).toBe(rank);
        expect(spec.raceId).toBe('race_45');
        expect(spec.archetype).toBe('undead');
        expect(spec.auraColorHex).toMatch(/^#[0-9a-f]{6}$/i);
        expect(spec.badgeLabelFa).toContain(rank);
        expect(Number.isFinite(spec.scaleMultiplier)).toBe(true);
        expect(spec.scaleMultiplier).toBeGreaterThan(prevScale);
        prevScale = spec.scaleMultiplier;
      }
    });
  });

  describe('B. Combat HP & Power Rebalancing (No 169k vs 541 Spikes)', () => {
    it('clamps enemy HP strictly inside playable envelopes relative to playerHp', () => {
      const playerHp = 541;
      const playerPower = 180;

      for (const stageLevel of [1, 5, 15, 50, 200]) {
        const normal = computeBalancedEnemyStats({
          playerHp,
          playerPower,
          stageLevel,
          difficultyTier: 'normal',
        });
        expect(normal.enemyHp).toBeGreaterThanOrEqual(Math.floor(playerHp * 0.75));
        expect(normal.enemyHp).toBeLessThanOrEqual(Math.ceil(playerHp * 3.2));
        expect(normal.enemyHp).toBeLessThan(10_000);

        const elite = computeBalancedEnemyStats({
          playerHp,
          playerPower,
          stageLevel,
          difficultyTier: 'elite',
        });
        expect(elite.enemyHp).toBeGreaterThanOrEqual(Math.floor(playerHp * 0.75));
        expect(elite.enemyHp).toBeLessThanOrEqual(Math.ceil(playerHp * 3.2));
        expect(elite.enemyHp).toBeGreaterThanOrEqual(normal.enemyHp);

        const miniBoss = computeBalancedEnemyStats({
          playerHp,
          playerPower,
          stageLevel,
          difficultyTier: 'mini_boss',
        });
        expect(miniBoss.enemyHp).toBeLessThanOrEqual(Math.ceil(playerHp * 4.5));
        expect(miniBoss.enemyHp).toBeGreaterThanOrEqual(elite.enemyHp);

        const boss = computeBalancedEnemyStats({
          playerHp,
          playerPower,
          stageLevel,
          difficultyTier: 'boss',
        });
        expect(boss.enemyHp).toBeLessThanOrEqual(Math.ceil(playerHp * 4.5));
        expect(boss.enemyHp).toBeGreaterThanOrEqual(miniBoss.enemyHp);
        expect(boss.difficultyLabelFa).toBe('باس افسانه‌ای');
      }
    });

    it('scales smoothly across stage levels and sanitizes NaN / zero / negative inputs safely', () => {
      const stage1 = computeBalancedEnemyStats({
        playerHp: 600,
        playerPower: 250,
        stageLevel: 1,
        difficultyTier: 'normal',
      });
      const stage20 = computeBalancedEnemyStats({
        playerHp: 600,
        playerPower: 250,
        stageLevel: 20,
        difficultyTier: 'normal',
      });

      expect(stage20.enemyHp).toBeGreaterThan(stage1.enemyHp);
      expect(stage20.enemyAttack).toBeGreaterThanOrEqual(stage1.enemyAttack);
      expect(stage20.recommendedPower).toBeGreaterThan(stage1.recommendedPower);
      expect(['مناسب', 'چالش‌برانگیز', 'خطرناک', 'باس افسانه‌ای']).toContain(
        stage1.difficultyLabelFa,
      );

      const corrupted = computeBalancedEnemyStats({
        playerHp: Number.NaN,
        playerPower: -500,
        stageLevel: Number.POSITIVE_INFINITY,
        difficultyTier: 'normal',
      });
      expect(Number.isFinite(corrupted.enemyHp)).toBe(true);
      expect(Number.isFinite(corrupted.enemyAttack)).toBe(true);
      expect(Number.isFinite(corrupted.enemyDefense)).toBe(true);
      expect(Number.isFinite(corrupted.recommendedPower)).toBe(true);
      expect(Number.isFinite(corrupted.winChanceEstimate)).toBe(true);
      expect(corrupted.enemyHp).toBeGreaterThan(0);
      expect(corrupted.winChanceEstimate).toBeGreaterThan(0);
      expect(corrupted.winChanceEstimate).toBeLessThanOrEqual(1);
    });
  });

  describe('C. Endless Hunter Missions & Timed Dispatch Gate', () => {
    it('generates deterministic endless missions including Rank A and Rank S at high progression', () => {
      const lowMissions = generateEndlessHunterMissions({
        hunterGuildLevel: 1,
        completedCount: 0,
        seed: 42,
        count: 5,
      });
      expect(lowMissions).toHaveLength(5);
      for (const m of lowMissions) {
        expect(m.isEndlessGenerated).toBe(true);
        expect(m.durationSec).toBeGreaterThanOrEqual(15);
        expect(m.durationSec).toBeLessThanOrEqual(180);
        expect(m.rewardGold).toBeGreaterThan(0);
        expect(m.rewardXp).toBeGreaterThan(0);
        expect(m.titleFa.trim().length).toBeGreaterThan(5);
      }

      const highMissionsA = generateEndlessHunterMissions({
        hunterGuildLevel: 6,
        completedCount: 14,
        seed: 99,
        count: 6,
      });
      const highMissionsB = generateEndlessHunterMissions({
        hunterGuildLevel: 6,
        completedCount: 14,
        seed: 99,
        count: 6,
      });
      expect(highMissionsA).toEqual(highMissionsB);
      expect(highMissionsA.some((m) => m.rank === 'S')).toBe(true);
      expect(highMissionsA.some((m) => m.rank === 'A')).toBe(true);

      const rankSMission = highMissionsA.find((m) => m.rank === 'S');
      expect(rankSMission?.durationSec).toBeGreaterThanOrEqual(150);
      expect(rankSMission?.durationSec).toBeLessThanOrEqual(180);
    });

    it('blocks instant completion until durationSec elapses and adjusts risk/duration by tactical approach', () => {
      const [mission] = generateEndlessHunterMissions({
        hunterGuildLevel: 5,
        completedCount: 12,
        seed: 7,
        count: 1,
      });

      const startedAt = 1_000_000;

      // T=0 -> strictly not claimable
      const atStart = evaluateHunterDispatchProgress(
        mission,
        startedAt,
        startedAt,
        'balanced_assault',
        mission.recommendedPower,
      );
      expect(atStart.isReadyToClaim).toBe(false);
      expect(atStart.progressPercent).toBe(0);
      expect(atStart.remainingSec).toBe(atStart.durationSec);

      // 1 second before finish -> still not claimable
      const justBefore = evaluateHunterDispatchProgress(
        mission,
        startedAt,
        startedAt + (atStart.durationSec - 1) * 1000,
        'balanced_assault',
        mission.recommendedPower,
      );
      expect(justBefore.isReadyToClaim).toBe(false);
      expect(justBefore.remainingSec).toBe(1);
      expect(justBefore.progressPercent).toBeLessThan(100);

      // Exactly at durationSec -> ready to claim
      const atFinish = evaluateHunterDispatchProgress(
        mission,
        startedAt,
        startedAt + atStart.durationSec * 1000,
        'balanced_assault',
        mission.recommendedPower,
      );
      expect(atFinish.isReadyToClaim).toBe(true);
      expect(atFinish.remainingSec).toBe(0);
      expect(atFinish.progressPercent).toBe(100);

      // Approach comparison
      const stealth = evaluateHunterDispatchProgress(
        mission,
        startedAt,
        startedAt,
        'stealth_recon',
        mission.recommendedPower,
      );
      const blitz = evaluateHunterDispatchProgress(
        mission,
        startedAt,
        startedAt,
        'all_out_blitz',
        mission.recommendedPower,
      );
      expect(stealth.successChance).toBeGreaterThan(atStart.successChance);
      expect(atStart.successChance).toBeGreaterThan(blitz.successChance);
      expect(stealth.durationSec).toBeGreaterThanOrEqual(atStart.durationSec);
      expect(blitz.durationSec).toBeLessThanOrEqual(atStart.durationSec);
      expect(blitz.durationSec).toBeGreaterThanOrEqual(15);
    });
  });

  describe('D. 10-Room Dungeon Progress Bar & Variety', () => {
    it('always builds 10 rooms (1..10) with Room 5 mini_boss, Room 10 boss, varied rooms, and accurate statuses', () => {
      const progress = buildTenRoomDungeonProgress(3, 1);

      expect(progress.totalRooms).toBe(10);
      expect(progress.currentRoom).toBe(3);
      expect(progress.clearedCount).toBe(2);
      expect(progress.progressPercent).toBe(30);
      expect(progress.rooms).toHaveLength(10);
      expect(progress.rooms.map((r) => r.roomNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

      // Room 5 is mini_boss, Room 10 is boss
      expect(progress.rooms[4].kind).toBe('mini_boss');
      expect(progress.rooms[9].kind).toBe('boss');

      // Statuses accurately reflect currentRoom = 3
      expect(progress.rooms[0].status).toBe('cleared');
      expect(progress.rooms[1].status).toBe('cleared');
      expect(progress.rooms[2].status).toBe('current');
      expect(progress.rooms[3].status).toBe('upcoming');
      expect(progress.rooms[9].status).toBe('upcoming');

      // Room variety includes combat, trap, treasure, shrine, elite
      const kindsSet = new Set(progress.rooms.map((r) => r.kind));
      expect(kindsSet.has('combat')).toBe(true);
      expect(kindsSet.has('trap')).toBe(true);
      expect(kindsSet.has('treasure')).toBe(true);
      expect(kindsSet.has('shrine')).toBe(true);
      expect(kindsSet.has('elite')).toBe(true);
      expect(kindsSet.has('mini_boss')).toBe(true);
      expect(kindsSet.has('boss')).toBe(true);

      // Persian summary contains اتاق ۳ از ۱۰
      expect(progress.summaryFa).toContain('اتاق ۳ از ۱۰');
    });

    it('clamps invalid or out-of-range currentRoom safely', () => {
      const low = buildTenRoomDungeonProgress(-5, 3);
      expect(low.currentRoom).toBe(1);
      expect(low.clearedCount).toBe(0);
      expect(low.rooms[0].status).toBe('current');

      const high = buildTenRoomDungeonProgress(99, 3);
      expect(high.currentRoom).toBe(10);
      expect(high.clearedCount).toBe(9);
      expect(high.progressPercent).toBe(100);
      expect(high.rooms[9].status).toBe('current');

      const nanRoom = buildTenRoomDungeonProgress(Number.NaN, Number.NaN);
      expect(nanRoom.currentRoom).toBe(1);
      expect(nanRoom.rooms).toHaveLength(10);
    });
  });
});
