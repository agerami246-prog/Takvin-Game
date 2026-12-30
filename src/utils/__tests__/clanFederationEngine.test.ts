import { describe, expect, it } from 'vitest';
import {
  SUGGESTED_FEDERATIONS,
  advanceClanFederationTick,
  contributeToSharedStation,
  createInitialClanFederationState,
  dispatchMilitaryAid,
  evaluateClanSummary,
  foundClanFederation,
  getClanMemberCapacity,
  joinSuggestedFederation,
  leaveClanFederation,
  recruitClanMember,
  type ClanFederationState,
  type SuggestedFederationId,
} from '../clanFederationEngine';

describe('clanFederationEngine', () => {
  it('creates an independent initial state and exposes 3 suggested federations', () => {
    const initial = createInitialClanFederationState();
    expect(initial).toEqual({
      inClan: false,
      clanId: '',
      clanName: '',
      clanTag: '',
      stationLevel: 1,
      stationProgress: 0,
      clanPrestige: 0,
      cohesionPercent: 50,
      militaryAidDispatched: 0,
      members: [],
      recentLogs: [],
    });

    expect(SUGGESTED_FEDERATIONS).toHaveLength(3);
    expect(SUGGESTED_FEDERATIONS.map((f) => f.id)).toEqual([
      'astral_pact',
      'dawn_vanguard',
      'dao_concord',
    ]);
    expect(SUGGESTED_FEDERATIONS.map((f) => f.tag)).toEqual([
      'AST',
      'DWN',
      'DAO',
    ]);
    expect(getClanMemberCapacity(1)).toBe(6);
    expect(getClanMemberCapacity(10)).toBe(24);
  });

  it('founds a new clan with 100 gold deduction, normalized tag, starter ally, and input validation', () => {
    const initial = createInitialClanFederationState();

    const badName = foundClanFederation(
      initial,
      {
        clanName: ' A ',
        clanTag: 'str',
        founderName: 'کیان',
        founderTag: 'ARC-101',
        founderPower: 120,
      },
      { gold: 200 },
      12,
      42,
    );
    expect(badName.success).toBe(false);
    expect(badName.updatedGold).toBe(200);

    const badTag = foundClanFederation(
      initial,
      {
        clanName: 'ستارگان پارس',
        clanTag: 'TOOLONG',
        founderName: 'کیان',
        founderTag: 'ARC-101',
        founderPower: 120,
      },
      { gold: 200 },
      12,
      42,
    );
    expect(badTag.success).toBe(false);

    const lowGold = foundClanFederation(
      initial,
      {
        clanName: 'ستارگان پارس',
        clanTag: 'prs',
        founderName: 'کیان',
        founderTag: 'ARC-101',
        founderPower: 120,
      },
      { gold: 99 },
      12,
      42,
    );
    expect(lowGold.success).toBe(false);
    expect(lowGold.updatedGold).toBe(99);

    const founded = foundClanFederation(
      initial,
      {
        clanName: '  ستارگان پارس  ',
        clanTag: ' prs ',
        founderName: 'کیان',
        founderTag: 'ARC-101',
        founderPower: 120,
      },
      { gold: 250 },
      15,
      777,
    );
    expect(founded.success).toBe(true);
    expect(founded.updatedGold).toBe(150);
    expect(founded.updatedState.inClan).toBe(true);
    expect(founded.updatedState.clanName).toBe('ستارگان پارس');
    expect(founded.updatedState.clanTag).toBe('PRS');
    expect(founded.updatedState.stationLevel).toBe(1);
    expect(founded.updatedState.clanPrestige).toBe(25);
    expect(founded.updatedState.cohesionPercent).toBe(70);
    expect(founded.updatedState.members).toHaveLength(2);
    expect(founded.updatedState.members[0]?.role).toBe('founder');
    expect(founded.updatedState.members[1]?.role).toBe('ally');
    expect(founded.updatedState.recentLogs).toHaveLength(1);

    const duplicate = foundClanFederation(
      founded.updatedState,
      {
        clanName: 'دوم',
        clanTag: 'SEC',
        founderName: 'کیان',
        founderTag: 'ARC-101',
        founderPower: 120,
      },
      { gold: 500 },
      16,
      777,
    );
    expect(duplicate.success).toBe(false);
  });

  it('joins a suggested federation and leaves cleanly while preserving departure log', () => {
    const initial = createInitialClanFederationState();

    const invalidJoin = joinSuggestedFederation(
      initial,
      'unknown_fed' as SuggestedFederationId,
      { displayName: 'آریا', architectTag: 'ARC-202', power: 90 },
      20,
      101,
    );
    expect(invalidJoin.success).toBe(false);

    const joined = joinSuggestedFederation(
      initial,
      'astral_pact',
      { displayName: 'آریا', architectTag: 'ARC-202', power: 90 },
      20,
      101,
    );
    expect(joined.success).toBe(true);
    expect(joined.updatedState.inClan).toBe(true);
    expect(joined.updatedState.clanTag).toBe('AST');
    expect(joined.updatedState.stationLevel).toBe(2);
    expect(joined.updatedState.cohesionPercent).toBe(75);
    expect(
      joined.updatedState.members.some(
        (m) => m.displayName === 'آریا' && m.role === 'commander',
      ),
    ).toBe(true);

    const doubleJoin = joinSuggestedFederation(
      joined.updatedState,
      'dao_concord',
      { displayName: 'آریا', architectTag: 'ARC-202', power: 90 },
      21,
      101,
    );
    expect(doubleJoin.success).toBe(false);

    const left = leaveClanFederation(joined.updatedState, 22);
    expect(left.success).toBe(true);
    expect(left.updatedState.inClan).toBe(false);
    expect(left.updatedState.members).toEqual([]);
    expect(left.updatedState.clanName).toBe('');
    expect(left.updatedState.recentLogs.length).toBeGreaterThanOrEqual(2);
    expect(left.updatedState.recentLogs[0]?.year).toBe(22);

    const leaveAgain = leaveClanFederation(left.updatedState, 23);
    expect(leaveAgain.success).toBe(false);
  });

  it('recruits friend architects deterministically up to station capacity and rejects when full', () => {
    const initial = createInitialClanFederationState();
    const notInClan = recruitClanMember(initial, 'سهراب', 10, 55);
    expect(notInClan.success).toBe(false);

    const founded = foundClanFederation(
      initial,
      {
        clanName: 'نگهبانان',
        clanTag: 'GRD',
        founderName: 'رستم',
        founderTag: 'ARC-100',
        founderPower: 100,
      },
      { gold: 300 },
      10,
      55,
    );

    const badFriend = recruitClanMember(founded.updatedState, ' ', 11, 55);
    expect(badFriend.success).toBe(false);

    // Station level 1 has capacity 6; currently 2 members -> can recruit 4 more
    let current = founded.updatedState;
    for (let i = 1; i <= 4; i += 1) {
      const res = recruitClanMember(current, `دوست_${i}`, 11 + i, 55 + i);
      expect(res.success).toBe(true);
      expect(res.recruitedMember?.role).toBe('ally');
      current = res.updatedState;
    }
    expect(current.members).toHaveLength(6);
    expect(current.cohesionPercent).toBe(86); // 70 + 4*4
    expect(current.clanPrestige).toBe(65); // 25 + 4*10

    const overflow = recruitClanMember(current, 'دوست_اضافی', 20, 99);
    expect(overflow.success).toBe(false);
    expect(overflow.recruitedMember).toBeNull();
    expect(overflow.updatedState.members).toHaveLength(6);
  });

  it('contributes materials and energy to shared station, levels up, and caps at level 10', () => {
    const initial = createInitialClanFederationState();
    const founded = foundClanFederation(
      initial,
      {
        clanName: 'معمارستان',
        clanTag: 'MEM',
        founderName: 'کاوه',
        founderTag: 'ARC-333',
        founderPower: 110,
      },
      { gold: 200 },
      5,
      123,
    );

    const cantAfford = contributeToSharedStation(
      founded.updatedState,
      { materials: 59, energy: 40 },
      6,
    );
    expect(cantAfford.success).toBe(false);

    const c1 = contributeToSharedStation(
      founded.updatedState,
      { materials: 200, energy: 150 },
      6,
    );
    expect(c1.success).toBe(true);
    expect(c1.leveledUp).toBe(false);
    expect(c1.updatedResources).toEqual({ materials: 140, energy: 110 });
    expect(c1.updatedState.stationProgress).toBe(35);
    expect(c1.updatedState.clanPrestige).toBe(40);

    const c2 = contributeToSharedStation(c1.updatedState, c1.updatedResources, 7);
    expect(c2.success).toBe(true);
    expect(c2.leveledUp).toBe(false);
    expect(c2.updatedState.stationProgress).toBe(70);

    const c3 = contributeToSharedStation(c2.updatedState, c2.updatedResources, 8);
    expect(c3.success).toBe(true);
    expect(c3.leveledUp).toBe(true);
    expect(c3.updatedState.stationLevel).toBe(2);
    expect(c3.updatedState.stationProgress).toBe(5); // 70 + 35 - 100
    expect(c3.updatedState.clanPrestige).toBe(90); // 40 + 15 + 35

    const atLevel9NearCap: ClanFederationState = {
      ...c3.updatedState,
      stationLevel: 9,
      stationProgress: 80,
    };
    const toMax = contributeToSharedStation(
      atLevel9NearCap,
      { materials: 120, energy: 120 },
      9,
    );
    expect(toMax.success).toBe(true);
    expect(toMax.leveledUp).toBe(true);
    expect(toMax.updatedState.stationLevel).toBe(10);
    expect(toMax.updatedState.stationProgress).toBe(0);

    const pastMax = contributeToSharedStation(
      toMax.updatedState,
      { materials: 120, energy: 120 },
      10,
    );
    expect(pastMax.success).toBe(false);
  });

  it('dispatches military aid to an ally with deterministic reciprocity gold and validates targets', () => {
    const initial = createInitialClanFederationState();
    const founded = foundClanFederation(
      initial,
      {
        clanName: 'سپاه خورشید',
        clanTag: 'SUN',
        founderName: 'داریوش',
        founderTag: 'ARC-777',
        founderPower: 150,
      },
      { gold: 300 },
      10,
      888,
    );
    const ally = founded.updatedState.members[1]!;

    const missingTarget = dispatchMilitaryAid(
      founded.updatedState,
      'non_existent',
      { energy: 100, gold: 100 },
      11,
      888,
    );
    expect(missingTarget.success).toBe(false);
    expect(missingTarget.reciprocityGold).toBe(0);

    const lowRes = dispatchMilitaryAid(
      founded.updatedState,
      ally.id,
      { energy: 20, gold: 100 },
      11,
      888,
    );
    expect(lowRes.success).toBe(false);

    const aid1 = dispatchMilitaryAid(
      founded.updatedState,
      ally.id,
      { energy: 100, gold: 100 },
      11,
      888,
    );
    const aid1Repeat = dispatchMilitaryAid(
      founded.updatedState,
      ally.id,
      { energy: 100, gold: 100 },
      11,
      888,
    );

    expect(aid1.success).toBe(true);
    expect(aid1.reciprocityGold).toBe(aid1Repeat.reciprocityGold);
    expect(aid1.reciprocityGold).toBeGreaterThanOrEqual(20);
    expect(aid1.reciprocityGold).toBeLessThanOrEqual(55);
    expect(aid1.updatedResources).toEqual({ energy: 65, gold: 60 });
    expect(aid1.updatedState.militaryAidDispatched).toBe(1);
    expect(aid1.updatedState.clanPrestige).toBe(45); // 25 + 20
    expect(aid1.updatedState.cohesionPercent).toBe(76); // 70 + 6
    expect(aid1.updatedState.members[1]?.power).toBe(ally.power + 15);
  });

  it('advances yearly federation tick with passive progress and dividend gold (0 when independent)', () => {
    const independent = createInitialClanFederationState();
    const indTick = advanceClanFederationTick(independent, 42);
    expect(indTick.federationDividendGold).toBe(0);
    expect(indTick.stationLeveledUp).toBe(false);
    expect(indTick.updatedState).toEqual(independent);

    const joined = joinSuggestedFederation(
      independent,
      'dawn_vanguard',
      { displayName: 'سپهر', architectTag: 'ARC-404', power: 130 },
      30,
      42,
    );

    const preLevelUp: ClanFederationState = {
      ...joined.updatedState,
      stationProgress: 92,
    };

    const tick = advanceClanFederationTick(preLevelUp, 42);
    expect(tick.stationLeveledUp).toBe(true);
    expect(tick.updatedState.stationLevel).toBe(4);
    expect(tick.updatedState.stationProgress).toBeLessThan(100);
    expect(tick.federationDividendGold).toBeGreaterThan(0);
    expect(tick.summary.expectedYearlyDividendGold).toBe(
      tick.federationDividendGold,
    );
  });

  it('evaluates bilingual ranks and clamped combat/defense bonuses accurately', () => {
    const independentSummary = evaluateClanSummary(
      createInitialClanFederationState(),
    );
    expect(independentSummary.rankFa).toBe('معمار مستقل');
    expect(independentSummary.rankEn).toBe('Independent Architect');
    expect(independentSummary.combatSupportBonusPercent).toBe(0);
    expect(independentSummary.defenseSupportBonusPercent).toBe(0);

    const activeAlliance = foundClanFederation(
      createInitialClanFederationState(),
      {
        clanName: 'هم‌میهنان',
        clanTag: 'HMH',
        founderName: 'مریم',
        founderTag: 'ARC-555',
        founderPower: 140,
      },
      { gold: 150 },
      5,
      19,
    );
    const activeSummary = evaluateClanSummary(activeAlliance.updatedState);
    expect(activeSummary.rankFa).toBe('اتحادیه فعال');
    expect(activeSummary.rankEn).toBe('Active Alliance');
    expect(activeSummary.combatSupportBonusPercent).toBe(10); // 1*3 + floor(70/10)
    expect(activeSummary.defenseSupportBonusPercent).toBe(10); // 1*2 + floor(70/8)

    const highFederation: ClanFederationState = {
      ...activeAlliance.updatedState,
      stationLevel: 10,
      cohesionPercent: 100,
      clanPrestige: 300,
    };
    const galacticSummary = evaluateClanSummary(highFederation);
    expect(galacticSummary.rankFa).toBe('فدراسیون کهکشانی');
    expect(galacticSummary.rankEn).toBe('Galactic Federation');
    expect(galacticSummary.combatSupportBonusPercent).toBe(40);
    expect(galacticSummary.defenseSupportBonusPercent).toBe(32);
    expect(galacticSummary.combatSupportBonusPercent).toBeLessThanOrEqual(50);
    expect(galacticSummary.defenseSupportBonusPercent).toBeLessThanOrEqual(50);
  });

  it('caps recent activity logs at 10 entries with newest events first', () => {
    const founded = foundClanFederation(
      createInitialClanFederationState(),
      {
        clanName: 'پیشگامان',
        clanTag: 'PIONE',
        founderName: 'سارا',
        founderTag: 'ARC-909',
        founderPower: 100,
      },
      { gold: 500 },
      1,
      303,
    );

    let state = founded.updatedState;
    const allyId = state.members[1]!.id;
    for (let i = 0; i < 12; i += 1) {
      const aid = dispatchMilitaryAid(
        state,
        allyId,
        { energy: 100, gold: 100 },
        2 + i,
        303 + i,
      );
      expect(aid.success).toBe(true);
      state = aid.updatedState;
    }

    expect(state.recentLogs).toHaveLength(10);
    expect(state.recentLogs[0]?.year).toBe(13);
    expect(state.recentLogs[9]?.year).toBe(4);
  });

  it('guards against NaN, Infinity, and negative inputs without throwing or corrupting state', () => {
    const initial = createInitialClanFederationState();

    const nanFound = foundClanFederation(
      initial,
      {
        clanName: 'کیهان',
        clanTag: 'COS',
        founderName: 'نیما',
        founderTag: 'ARC-12',
        founderPower: Number.NaN,
      },
      { gold: Number.POSITIVE_INFINITY },
      Number.NaN,
      Number.NaN,
    );
    expect(nanFound.success).toBe(false);
    expect(Number.isFinite(nanFound.updatedGold)).toBe(true);

    const validFound = foundClanFederation(
      initial,
      {
        clanName: 'کیهان',
        clanTag: 'COS',
        founderName: 'نیما',
        founderTag: 'ARC-12',
        founderPower: -50,
      },
      { gold: 120 },
      Number.NaN,
      Number.POSITIVE_INFINITY,
    );
    expect(validFound.success).toBe(true);
    expect(validFound.updatedState.members[0]?.power).toBeGreaterThanOrEqual(1);

    const corruptedState: ClanFederationState = {
      ...validFound.updatedState,
      stationLevel: -5,
      stationProgress: Number.NaN,
      clanPrestige: Number.NEGATIVE_INFINITY,
      cohesionPercent: 999,
      militaryAidDispatched: -10,
    };

    const tick = advanceClanFederationTick(corruptedState, Number.NaN);
    expect(tick.updatedState.stationLevel).toBeGreaterThanOrEqual(1);
    expect(tick.updatedState.stationLevel).toBeLessThanOrEqual(10);
    expect(tick.updatedState.cohesionPercent).toBeLessThanOrEqual(100);
    expect(tick.updatedState.clanPrestige).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(tick.federationDividendGold)).toBe(true);

    const negResources = contributeToSharedStation(
      validFound.updatedState,
      { materials: -100, energy: Number.NaN },
      -5,
    );
    expect(negResources.success).toBe(false);
    expect(negResources.updatedResources).toEqual({ materials: 0, energy: 0 });
  });
});
