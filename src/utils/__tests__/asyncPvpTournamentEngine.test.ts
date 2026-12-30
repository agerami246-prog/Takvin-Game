import { describe, expect, it } from 'vitest';
import {
  ASYNC_PVP_CONFIG,
  advancePvpSeasonTick,
  challengeAsyncPvpRival,
  claimSeasonalTournamentReward,
  createInitialAsyncPvpState,
  evaluatePvpSeasonSummary,
  fortifyDefenseSnapshot,
  getPvpLeagueTier,
  refreshPvpRivals,
  type AsyncPvpTournamentState,
} from '../asyncPvpTournamentEngine';

const SAMPLE_PLAYER = {
  displayNameFa: 'معمار آزمون',
  displayNameEn: 'Test Architect',
  architectTag: 'TST',
  attackPower: 400,
  fleetPower: 400,
};

describe('asyncPvpTournamentEngine', () => {
  it('creates deterministic initial state with 4 rivals and sorted global leaderboard', () => {
    const stateA = createInitialAsyncPvpState(34);
    const stateB = createInitialAsyncPvpState(34);

    expect(stateA).toEqual(stateB);
    expect(stateA.seasonNumber).toBe(1);
    expect(stateA.playerRating).toBe(1000);
    expect(stateA.dailyTickets).toBe(5);
    expect(stateA.maxDailyTickets).toBe(5);
    expect(stateA.defenseFormationBonusPercent).toBe(0);
    expect(stateA.seasonRewardClaimedFor).toBe(0);
    expect(stateA.recentMatches).toEqual([]);
    expect(stateA.rivals).toHaveLength(4);
    expect(stateA.rivals.every((r) => !r.defeatedThisSeason)).toBe(true);

    expect(stateA.leaderboard.length).toBeGreaterThanOrEqual(6);
    expect(stateA.leaderboard.length).toBeLessThanOrEqual(10);
    const playerRow = stateA.leaderboard.find((e) => e.isPlayer);
    expect(playerRow).toBeDefined();
    expect(playerRow?.rating).toBe(1000);

    for (let i = 1; i < stateA.leaderboard.length; i += 1) {
      expect(stateA.leaderboard[i - 1].rating).toBeGreaterThanOrEqual(
        stateA.leaderboard[i].rating,
      );
    }
  });

  it('classifies league tiers and scales seasonal rewards across rating boundaries', () => {
    const bronze = getPvpLeagueTier(1049);
    const silver = getPvpLeagueTier(1050);
    const gold = getPvpLeagueTier(1250);
    const astral = getPvpLeagueTier(1500);

    expect(bronze.tier).toBe('bronze');
    expect(bronze.tierNameFa).toBe('لیگ برنز');
    expect(bronze.tierNameEn).toBe('Bronze League');

    expect(silver.tier).toBe('silver');
    expect(silver.tierNameFa).toBe('لیگ نقره');
    expect(silver.tierNameEn).toBe('Silver League');

    expect(gold.tier).toBe('gold');
    expect(gold.tierNameFa).toBe('لیگ طلا');
    expect(gold.tierNameEn).toBe('Gold League');

    expect(astral.tier).toBe('astral_master');
    expect(astral.tierNameFa).toBe('استاد اختر');
    expect(astral.tierNameEn).toBe('Astral Master');

    expect(silver.seasonRewardGold).toBeGreaterThan(bronze.seasonRewardGold);
    expect(gold.seasonRewardGold).toBeGreaterThan(silver.seasonRewardGold);
    expect(astral.seasonRewardGold).toBeGreaterThan(gold.seasonRewardGold);
    expect(astral.seasonRewardEnergy).toBeGreaterThan(gold.seasonRewardEnergy);
  });

  it('fortifies defense formation snapshot with resource deduction and 40% cap', () => {
    let state = createInitialAsyncPvpState(42);

    const lowRes = fortifyDefenseSnapshot(state, { materials: 49, energy: 100 });
    expect(lowRes.success).toBe(false);
    expect(lowRes.updatedState.defenseFormationBonusPercent).toBe(0);
    expect(lowRes.updatedResources).toEqual({ materials: 49, energy: 100 });

    let materials = 300;
    let energy = 250;
    for (let step = 1; step <= 5; step += 1) {
      const res = fortifyDefenseSnapshot(state, { materials, energy });
      expect(res.success).toBe(true);
      state = res.updatedState;
      materials = res.updatedResources.materials;
      energy = res.updatedResources.energy;
      expect(state.defenseFormationBonusPercent).toBe(step * 8);
    }

    expect(state.defenseFormationBonusPercent).toBe(40);
    expect(materials).toBe(50);
    expect(energy).toBe(50);

    const overCap = fortifyDefenseSnapshot(state, { materials, energy });
    expect(overCap.success).toBe(false);
    expect(overCap.updatedState.defenseFormationBonusPercent).toBe(40);
    expect(overCap.updatedResources).toEqual({ materials: 50, energy: 50 });
  });

  it('refreshes 4 rivals for 20 gold and rejects when gold is insufficient', () => {
    const initial = createInitialAsyncPvpState(12);

    const poor = refreshPvpRivals(initial, { gold: 19 }, 99);
    expect(poor.success).toBe(false);
    expect(poor.updatedGold).toBe(19);
    expect(poor.updatedState.rivals).toEqual(initial.rivals);

    const refreshed = refreshPvpRivals(initial, { gold: 80 }, 99);
    expect(refreshed.success).toBe(true);
    expect(refreshed.updatedGold).toBe(60);
    expect(refreshed.updatedState.rivals).toHaveLength(4);
    expect(
      refreshed.updatedState.rivals.every((r) => !r.defeatedThisSeason),
    ).toBe(true);
    expect(refreshed.updatedState.rivals.map((r) => r.id)).not.toEqual(
      initial.rivals.map((r) => r.id),
    );
  });

  it('resolves winning planet_siege match with rating gain, rewards, ticket deduction, and sorted leaderboard', () => {
    const initial = createInitialAsyncPvpState(34);
    const targetRival = initial.rivals[0];

    const result = challengeAsyncPvpRival(
      initial,
      targetRival.id,
      'planet_siege',
      { ...SAMPLE_PLAYER, attackPower: 900, fleetPower: 10 },
      3,
      77,
    );

    expect(result.success).toBe(true);
    expect(result.victory).toBe(true);
    expect(result.ratingDelta).toBeGreaterThanOrEqual(25);
    expect(result.ratingDelta).toBeLessThanOrEqual(45);
    expect(result.rewardGold).toBeGreaterThanOrEqual(45);
    expect(result.rewardGold).toBeLessThanOrEqual(95);
    expect(result.rewardEnergy).toBeGreaterThanOrEqual(15);
    expect(result.rewardEnergy).toBeLessThanOrEqual(35);

    expect(result.updatedState.dailyTickets).toBe(4);
    expect(result.updatedState.seasonWins).toBe(1);
    expect(result.updatedState.winStreak).toBe(1);
    expect(result.updatedState.playerRating).toBe(1000 + result.ratingDelta);

    const updatedRival = result.updatedState.rivals.find(
      (r) => r.id === targetRival.id,
    );
    expect(updatedRival?.defeatedThisSeason).toBe(true);
    expect(result.updatedState.recentMatches[0]?.mode).toBe('planet_siege');
    expect(result.updatedState.recentMatches[0]?.victory).toBe(true);

    const lbPlayer = result.updatedState.leaderboard.find((e) => e.isPlayer);
    expect(lbPlayer?.rating).toBe(result.updatedState.playerRating);
    expect(lbPlayer?.wins).toBe(1);
  });

  it('resolves fleet_clash victory and defeat with rating drop, streak reset, and consolation gold', () => {
    const initial = createInitialAsyncPvpState(34);
    const firstRival = initial.rivals[0];
    const secondRival = initial.rivals[1];

    const winRes = challengeAsyncPvpRival(
      initial,
      firstRival.id,
      'fleet_clash',
      { ...SAMPLE_PLAYER, fleetPower: 950 },
      4,
      101,
    );
    expect(winRes.success).toBe(true);
    expect(winRes.victory).toBe(true);
    expect(winRes.updatedState.winStreak).toBe(1);

    const loseRes = challengeAsyncPvpRival(
      winRes.updatedState,
      secondRival.id,
      'fleet_clash',
      { ...SAMPLE_PLAYER, fleetPower: 5 },
      4,
      102,
    );

    expect(loseRes.success).toBe(true);
    expect(loseRes.victory).toBe(false);
    expect(loseRes.ratingDelta).toBe(-15);
    expect(loseRes.rewardGold).toBe(10);
    expect(loseRes.rewardEnergy).toBe(0);
    expect(loseRes.updatedState.winStreak).toBe(0);
    expect(loseRes.updatedState.seasonLosses).toBe(1);
    expect(loseRes.updatedState.playerRating).toBe(
      Math.max(0, winRes.updatedState.playerRating - 15),
    );
    expect(loseRes.updatedState.dailyTickets).toBe(3);
  });

  it('rejects challenges when out of tickets or when rival was already defeated', () => {
    const initial = createInitialAsyncPvpState(34);
    const targetRival = initial.rivals[0];

    const won = challengeAsyncPvpRival(
      initial,
      targetRival.id,
      'planet_siege',
      { ...SAMPLE_PLAYER, attackPower: 900 },
      2,
      55,
    );
    expect(won.success).toBe(true);

    const rematch = challengeAsyncPvpRival(
      won.updatedState,
      targetRival.id,
      'planet_siege',
      { ...SAMPLE_PLAYER, attackPower: 900 },
      2,
      56,
    );
    expect(rematch.success).toBe(false);
    expect(rematch.updatedState.dailyTickets).toBe(4);

    const emptyTicketsState: AsyncPvpTournamentState = {
      ...won.updatedState,
      dailyTickets: 0,
    };
    const noTickets = challengeAsyncPvpRival(
      emptyTicketsState,
      initial.rivals[1].id,
      'fleet_clash',
      SAMPLE_PLAYER,
      2,
      57,
    );
    expect(noTickets.success).toBe(false);
    expect(noTickets.updatedState.dailyTickets).toBe(0);
  });

  it('claims seasonal tournament reward once per season and rejects duplicate claims', () => {
    const initial = createInitialAsyncPvpState(34);

    const beforeWin = claimSeasonalTournamentReward(initial, 3);
    expect(beforeWin.success).toBe(false);
    expect(beforeWin.rewardGold).toBe(0);

    const won = challengeAsyncPvpRival(
      initial,
      initial.rivals[0].id,
      'planet_siege',
      { ...SAMPLE_PLAYER, attackPower: 900 },
      3,
      64,
    );

    const summaryBeforeClaim = evaluatePvpSeasonSummary(won.updatedState);
    expect(summaryBeforeClaim.canClaimSeasonReward).toBe(true);
    expect(summaryBeforeClaim.winRatePercent).toBe(100);
    expect(summaryBeforeClaim.playerGlobalRank).toBeGreaterThanOrEqual(1);

    const claim = claimSeasonalTournamentReward(won.updatedState, 3);
    expect(claim.success).toBe(true);
    expect(claim.rewardGold).toBe(summaryBeforeClaim.seasonRewardGold);
    expect(claim.rewardEnergy).toBe(summaryBeforeClaim.seasonRewardEnergy);
    expect(claim.updatedState.seasonRewardClaimedFor).toBe(1);

    const duplicate = claimSeasonalTournamentReward(claim.updatedState, 3);
    expect(duplicate.success).toBe(false);
    expect(duplicate.rewardGold).toBe(0);
    expect(
      evaluatePvpSeasonSummary(claim.updatedState).canClaimSeasonReward,
    ).toBe(false);
  });

  it('refills daily tickets on yearly tick and rolls over season every 6 years', () => {
    const base = createInitialAsyncPvpState(34);
    const activeState: AsyncPvpTournamentState = {
      ...base,
      playerRating: 1400,
      seasonWins: 4,
      seasonLosses: 1,
      winStreak: 3,
      dailyTickets: 1,
    };

    const nonRollover = advancePvpSeasonTick(activeState, 5, 88);
    expect(nonRollover.newSeasonStarted).toBe(false);
    expect(nonRollover.updatedState.dailyTickets).toBe(3);
    expect(nonRollover.updatedState.seasonNumber).toBe(1);

    const rollover = advancePvpSeasonTick(nonRollover.updatedState, 6, 88);
    expect(rollover.newSeasonStarted).toBe(true);
    expect(rollover.updatedState.seasonNumber).toBe(2);
    expect(rollover.updatedState.dailyTickets).toBe(
      ASYNC_PVP_CONFIG.maxDailyTickets,
    );
    expect(rollover.updatedState.seasonWins).toBe(0);
    expect(rollover.updatedState.seasonLosses).toBe(0);
    expect(rollover.updatedState.winStreak).toBe(0);
    expect(rollover.updatedState.playerRating).toBe(1200);
    expect(rollover.updatedState.rivals).toHaveLength(4);
    expect(
      rollover.updatedState.rivals.every((r) => !r.defeatedThisSeason),
    ).toBe(true);
  });

  it('guards against NaN/Infinity/negative inputs and caps recentMatches and leaderboard at 10', () => {
    const dirtyTier = getPvpLeagueTier(Number.NaN);
    expect(dirtyTier.tier).toBe('bronze');

    const base = createInitialAsyncPvpState(Number.NaN);
    const badFortify = fortifyDefenseSnapshot(base, {
      materials: Number.POSITIVE_INFINITY,
      energy: -50,
    });
    expect(badFortify.success).toBe(false);
    expect(badFortify.updatedResources.energy).toBe(0);

    const manyLogs = Array.from({ length: 14 }, (_, idx) => ({
      id: `log_${idx}`,
      opponentNameFa: `حریف ${idx}`,
      opponentNameEn: `Rival ${idx}`,
      mode: 'planet_siege' as const,
      victory: true,
      ratingDelta: 25,
      rewardGold: 50,
      seasonNumber: 1,
      year: idx + 1,
    }));

    const manyEntries = Array.from({ length: 14 }, (_, idx) => ({
      id: `npc_${idx}`,
      displayNameFa: `معمار ${idx}`,
      displayNameEn: `Architect ${idx}`,
      architectTag: `A${idx}`,
      rating: 900 + idx * 45,
      wins: idx,
      losses: 1,
      isPlayer: false,
    }));

    const bloatedState: AsyncPvpTournamentState = {
      ...base,
      playerRating: -200,
      dailyTickets: 99,
      defenseFormationBonusPercent: 85,
      leaderboard: manyEntries,
      recentMatches: manyLogs,
    };

    const res = challengeAsyncPvpRival(
      bloatedState,
      bloatedState.rivals[0].id,
      'planet_siege',
      {
        displayNameFa: '   ',
        displayNameEn: '',
        architectTag: '',
        attackPower: Number.NaN,
        fleetPower: Number.NEGATIVE_INFINITY,
      },
      Number.NaN,
      Number.POSITIVE_INFINITY,
    );

    expect(res.success).toBe(true);
    expect(res.updatedState.playerRating).toBeGreaterThanOrEqual(0);
    expect(res.updatedState.defenseFormationBonusPercent).toBe(40);
    expect(res.updatedState.recentMatches).toHaveLength(10);
    expect(res.updatedState.leaderboard).toHaveLength(10);
    for (let i = 1; i < res.updatedState.leaderboard.length; i += 1) {
      expect(res.updatedState.leaderboard[i - 1].rating).toBeGreaterThanOrEqual(
        res.updatedState.leaderboard[i].rating,
      );
    }
  });
});
