import { describe, expect, it } from 'vitest';
import {
  WORLD_BOSS_CATALOG,
  WORLD_BOSS_LOGS_LIMIT,
  WORLD_BOSS_MAX_CHARGES,
  WORLD_BOSS_MAX_RALLY_PERCENT,
  activateServerRally,
  advanceWorldBossTick,
  claimWorldBossBounty,
  createInitialWorldBossState,
  evaluateWorldBossSummary,
  getWorldBossForEvent,
  strikeWorldBoss,
  type WorldBossEventState,
  type WorldBossPlayerInput,
} from '../worldBossEventEngine';

const SAMPLE_PLAYER: WorldBossPlayerInput = {
  displayNameFa: 'فرمانده آریو',
  displayNameEn: 'Commander Ario',
  architectTag: 'ARY-01',
  attackPower: 800,
  fleetPower: 600,
};

describe('worldBossEventEngine', () => {
  it('initializes Event #1 and cycles cleanly across the 4-boss catalog with scaling', () => {
    expect(WORLD_BOSS_CATALOG).toHaveLength(4);
    const state = createInitialWorldBossState(35);

    expect(state.eventNumber).toBe(1);
    expect(state.activeBossId).toBe('eclipse_devourer');
    expect(state.turnsRemaining).toBe(8);
    expect(state.attackCharges).toBe(WORLD_BOSS_MAX_CHARGES);
    expect(state.maxAttackCharges).toBe(4);
    expect(state.rallyBonusPercent).toBe(0);
    expect(state.playerDamageDealt).toBe(0);
    expect(state.bossDefeated).toBe(false);
    expect(state.bountyClaimed).toBe(false);
    expect(state.bossesDefeatedTotal).toBe(0);
    expect(state.contributors).toHaveLength(4);
    expect(state.currentHp).toBeGreaterThan(0);
    expect(state.currentHp).toBeLessThanOrEqual(state.maxHp);

    const e1 = getWorldBossForEvent(1);
    const e2 = getWorldBossForEvent(2);
    const e3 = getWorldBossForEvent(3);
    const e4 = getWorldBossForEvent(4);
    const e5 = getWorldBossForEvent(5);

    expect(e1.id).toBe('eclipse_devourer');
    expect(e2.id).toBe('entropy_leviathan');
    expect(e3.id).toBe('chrono_archon');
    expect(e4.id).toBe('void_sovereign');
    expect(e5.id).toBe('eclipse_devourer');
    expect(e5.scaledMaxHp).toBeGreaterThan(e1.scaledMaxHp);
    expect(e5.scaledGold).toBeGreaterThan(e1.scaledGold);
  });

  it('executes standard_barrage strike, deducts charge & energy, and sorts player into contributors', () => {
    const initial = createInitialWorldBossState(35);
    const res = strikeWorldBoss(
      initial,
      'standard_barrage',
      SAMPLE_PLAYER,
      { energy: 100, gold: 50 },
      12,
      35,
    );

    expect(res.success).toBe(true);
    expect(res.damageDealt).toBeGreaterThan(0);
    expect(res.bossSlain).toBe(false);
    expect(res.updatedState.attackCharges).toBe(initial.attackCharges - 1);
    expect(res.updatedResources.energy).toBe(70);
    expect(res.updatedResources.gold).toBe(50);
    expect(res.updatedState.currentHp).toBe(initial.currentHp - res.damageDealt);
    expect(res.updatedState.playerDamageDealt).toBe(res.damageDealt);

    const playerRow = res.updatedState.contributors.find((c) => c.isPlayer);
    expect(playerRow).toBeDefined();
    expect(playerRow?.damageDealt).toBe(res.damageDealt);

    for (let i = 1; i < res.updatedState.contributors.length; i++) {
      expect(res.updatedState.contributors[i - 1].damageDealt).toBeGreaterThanOrEqual(
        res.updatedState.contributors[i].damageDealt,
      );
    }
  });

  it('executes overdrive_nova with higher damage & +5% rally bonus, and rejects insufficient resources/charges', () => {
    const initial = createInitialWorldBossState(42);
    const std = strikeWorldBoss(
      initial,
      'standard_barrage',
      SAMPLE_PLAYER,
      { energy: 300, gold: 200 },
      15,
      42,
    );
    const nova = strikeWorldBoss(
      initial,
      'overdrive_nova',
      SAMPLE_PLAYER,
      { energy: 300, gold: 200 },
      15,
      42,
    );

    expect(nova.success).toBe(true);
    expect(nova.damageDealt).toBeGreaterThan(std.damageDealt * 1.9);
    expect(nova.updatedState.attackCharges).toBe(initial.attackCharges - 2);
    expect(nova.updatedState.rallyBonusPercent).toBe(5);
    expect(nova.updatedResources.energy).toBe(225);
    expect(nova.updatedResources.gold).toBe(160);

    const lowEnergy = strikeWorldBoss(
      initial,
      'overdrive_nova',
      SAMPLE_PLAYER,
      { energy: 60, gold: 100 },
      15,
      42,
    );
    expect(lowEnergy.success).toBe(false);
    expect(lowEnergy.damageDealt).toBe(0);

    const lowCharges = strikeWorldBoss(
      { ...initial, attackCharges: 1 },
      'overdrive_nova',
      SAMPLE_PLAYER,
      { energy: 300, gold: 200 },
      15,
      42,
    );
    expect(lowCharges.success).toBe(false);
  });

  it('finishes off a World Boss cleanly, increments bossesDefeatedTotal, and rejects further strikes', () => {
    const initial = createInitialWorldBossState(35);
    const nearDeath: WorldBossEventState = {
      ...initial,
      currentHp: 200,
    };

    const finisher = strikeWorldBoss(
      nearDeath,
      'standard_barrage',
      SAMPLE_PLAYER,
      { energy: 200, gold: 100 },
      20,
      35,
    );

    expect(finisher.success).toBe(true);
    expect(finisher.bossSlain).toBe(true);
    expect(finisher.damageDealt).toBe(200);
    expect(finisher.updatedState.currentHp).toBe(0);
    expect(finisher.updatedState.bossDefeated).toBe(true);
    expect(finisher.updatedState.bossesDefeatedTotal).toBe(1);

    const afterSlain = strikeWorldBoss(
      finisher.updatedState,
      'standard_barrage',
      SAMPLE_PLAYER,
      { energy: 200, gold: 100 },
      20,
      35,
    );
    expect(afterSlain.success).toBe(false);
    expect(afterSlain.damageDealt).toBe(0);
  });

  it('activates server rally, deducts costs, and caps rally bonus at 50%', () => {
    let state = createInitialWorldBossState(35);
    let resources = { energy: 500, gold: 500 };

    for (let i = 1; i <= 5; i++) {
      const res = activateServerRally(state, resources, 10 + i);
      expect(res.success).toBe(true);
      state = res.updatedState;
      resources = res.updatedResources;
      expect(state.rallyBonusPercent).toBe(i * 10);
    }

    expect(state.rallyBonusPercent).toBe(WORLD_BOSS_MAX_RALLY_PERCENT);
    expect(resources).toEqual({ energy: 350, gold: 250 });

    const capped = activateServerRally(state, resources, 16);
    expect(capped.success).toBe(false);
    expect(capped.updatedState.rallyBonusPercent).toBe(50);

    const poor = activateServerRally(createInitialWorldBossState(35), { energy: 10, gold: 50 }, 16);
    expect(poor.success).toBe(false);
  });

  it('claims World Boss bounty scaled by contribution and rejects duplicate or 0-damage claims', () => {
    const initial = createInitialWorldBossState(35);
    const notDefeated = claimWorldBossBounty(initial, 10);
    expect(notDefeated.success).toBe(false);

    const zeroDamageDefeated: WorldBossEventState = {
      ...initial,
      currentHp: 0,
      bossDefeated: true,
      playerDamageDealt: 0,
    };
    const zeroClaim = claimWorldBossBounty(zeroDamageDefeated, 10);
    expect(zeroClaim.success).toBe(false);

    const highContribState: WorldBossEventState = {
      ...initial,
      currentHp: 0,
      bossDefeated: true,
      playerDamageDealt: 6000,
      contributors: [
        {
          id: 'player_architect',
          displayNameFa: SAMPLE_PLAYER.displayNameFa,
          displayNameEn: SAMPLE_PLAYER.displayNameEn,
          architectTag: SAMPLE_PLAYER.architectTag,
          damageDealt: 6000,
          isPlayer: true,
        },
        ...initial.contributors,
      ],
    };

    const claim = claimWorldBossBounty(highContribState, 25);
    expect(claim.success).toBe(true);
    expect(claim.rewardGold).toBeGreaterThan(WORLD_BOSS_CATALOG[0].baseRewardGold);
    expect(claim.rewardEnergy).toBeGreaterThan(WORLD_BOSS_CATALOG[0].baseRewardEnergy);
    expect(claim.rewardMaterials).toBeGreaterThan(WORLD_BOSS_CATALOG[0].baseRewardMaterials);
    expect(claim.updatedState.bountyClaimed).toBe(true);

    const duplicate = claimWorldBossBounty(claim.updatedState, 25);
    expect(duplicate.success).toBe(false);
    expect(duplicate.rewardGold).toBe(0);
  });

  it('advances yearly tick with allied cooperative damage and refills attack charges', () => {
    const initial = createInitialWorldBossState(35);
    const spent: WorldBossEventState = {
      ...initial,
      attackCharges: 1,
      rallyBonusPercent: 20,
    };

    const tick = advanceWorldBossTick(spent, 30, 35);
    expect(tick.newEventSpawned).toBe(false);
    expect(tick.serverAlliesDamage).toBeGreaterThan(0);
    expect(tick.updatedState.currentHp).toBe(spent.currentHp - tick.serverAlliesDamage);
    expect(tick.updatedState.turnsRemaining).toBe(7);
    expect(tick.updatedState.attackCharges).toBe(3); // 1 + 2

    const tick2 = advanceWorldBossTick(tick.updatedState, 31, 35);
    expect(tick2.updatedState.attackCharges).toBe(WORLD_BOSS_MAX_CHARGES); // capped at 4
  });

  it('rotates to the next World Boss event after bounty claim or timeout while preserving totals and logs', () => {
    const initial = createInitialWorldBossState(35);
    const claimedState: WorldBossEventState = {
      ...initial,
      currentHp: 0,
      bossDefeated: true,
      bountyClaimed: true,
      bossesDefeatedTotal: 1,
      playerDamageDealt: 2500,
      rallyBonusPercent: 30,
      recentLogs: [
        {
          id: 'prev_log',
          titleFa: 'گزارش قبلی',
          titleEn: 'Previous Log',
          damage: 500,
          year: 12,
        },
      ],
    };

    const rotatedAfterClaim = advanceWorldBossTick(claimedState, 35, 35);
    expect(rotatedAfterClaim.newEventSpawned).toBe(true);
    expect(rotatedAfterClaim.updatedState.eventNumber).toBe(2);
    expect(rotatedAfterClaim.updatedState.activeBossId).toBe('entropy_leviathan');
    expect(rotatedAfterClaim.updatedState.bossDefeated).toBe(false);
    expect(rotatedAfterClaim.updatedState.bountyClaimed).toBe(false);
    expect(rotatedAfterClaim.updatedState.playerDamageDealt).toBe(0);
    expect(rotatedAfterClaim.updatedState.rallyBonusPercent).toBe(0);
    expect(rotatedAfterClaim.updatedState.turnsRemaining).toBe(8);
    expect(rotatedAfterClaim.updatedState.bossesDefeatedTotal).toBe(1);
    expect(rotatedAfterClaim.updatedState.recentLogs.length).toBeGreaterThanOrEqual(2);

    const timedOutState: WorldBossEventState = {
      ...rotatedAfterClaim.updatedState,
      turnsRemaining: 0,
      bossDefeated: false,
    };
    const rotatedAfterTimeout = advanceWorldBossTick(timedOutState, 44, 35);
    expect(rotatedAfterTimeout.newEventSpawned).toBe(true);
    expect(rotatedAfterTimeout.updatedState.eventNumber).toBe(3);
    expect(rotatedAfterTimeout.updatedState.activeBossId).toBe('chrono_archon');
  });

  it('evaluates bilingual summary tiers accurately and caps recentLogs at 10', () => {
    const initial = createInitialWorldBossState(35);
    const defenderSummary = evaluateWorldBossSummary(initial);
    expect(defenderSummary.tierNameEn).toBe('Server Defender');
    expect(defenderSummary.tierNameFa).toBe('مدافع سرور');
    expect(defenderSummary.playerRank).toBe(0);

    const vanguardState: WorldBossEventState = {
      ...initial,
      currentHp: initial.maxHp - 5000,
      playerDamageDealt: 100,
      contributors: [
        ...initial.contributors,
        {
          id: 'player_architect',
          displayNameFa: 'بازیکن',
          displayNameEn: 'Player',
          architectTag: 'YOU-01',
          damageDealt: 100,
          isPlayer: true,
        },
      ],
    };
    const vanguardSummary = evaluateWorldBossSummary(vanguardState);
    expect(vanguardSummary.tierNameEn).toBe('Raid Vanguard');
    expect(vanguardSummary.tierNameFa).toBe('پیشگام حمله');
    expect(vanguardSummary.playerRank).toBe(5);

    let rolling = createInitialWorldBossState(35);
    let resources = { energy: 5000, gold: 5000 };
    for (let i = 0; i < 15; i++) {
      const rally = activateServerRally(
        { ...rolling, rallyBonusPercent: 0 },
        resources,
        10 + i,
      );
      rolling = rally.updatedState;
      resources = rally.updatedResources;
    }
    expect(rolling.recentLogs.length).toBe(WORLD_BOSS_LOGS_LIMIT);

    const saviorStrike = strikeWorldBoss(
      createInitialWorldBossState(35),
      'overdrive_nova',
      { ...SAMPLE_PLAYER, attackPower: 4000, fleetPower: 3000 },
      { energy: 500, gold: 500 },
      50,
      35,
    );
    const saviorSummary = evaluateWorldBossSummary(saviorStrike.updatedState);
    expect(saviorSummary.tierNameEn).toBe('Cosmic Savior');
    expect(saviorSummary.tierNameFa).toBe('نگهبان کیهان');
    expect(saviorSummary.playerRank).toBe(1);
  });

  it('guards cleanly against NaN, Infinity, negative, and empty inputs', () => {
    const bossFromBadEvent = getWorldBossForEvent(Number.NaN);
    expect(bossFromBadEvent.id).toBe('eclipse_devourer');
    expect(Number.isFinite(bossFromBadEvent.scaledMaxHp)).toBe(true);

    const badInitial = createInitialWorldBossState(Number.POSITIVE_INFINITY);
    expect(badInitial.eventNumber).toBe(1);
    expect(Number.isFinite(badInitial.currentHp)).toBe(true);

    const strikeRes = strikeWorldBoss(
      {
        ...badInitial,
        rallyBonusPercent: Number.NaN,
        attackCharges: 4,
      },
      'standard_barrage',
      {
        displayNameFa: '',
        displayNameEn: '   ',
        architectTag: '',
        attackPower: -500,
        fleetPower: Number.NaN,
      },
      { energy: 500, gold: Number.POSITIVE_INFINITY },
      -10,
      Number.NEGATIVE_INFINITY,
    );

    expect(strikeRes.success).toBe(true);
    expect(Number.isFinite(strikeRes.damageDealt)).toBe(true);
    expect(strikeRes.damageDealt).toBeGreaterThan(0);
    expect(strikeRes.updatedState.contributors.length).toBeLessThanOrEqual(10);

    const tickRes = advanceWorldBossTick(strikeRes.updatedState, Number.NaN, Number.NaN);
    expect(Number.isFinite(tickRes.serverAlliesDamage)).toBe(true);
    expect(Number.isFinite(tickRes.updatedState.currentHp)).toBe(true);
  });
});
