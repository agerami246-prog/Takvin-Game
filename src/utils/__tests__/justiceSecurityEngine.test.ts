import { describe, expect, it } from 'vitest';
import {
  advanceSecurityTick,
  createInitialJusticeSecurityState,
  evaluateSecuritySummary,
  getFacilityUpgradeCost,
  holdCourtTrial,
  launchPursuitMission,
  upgradeSecurityFacility,
} from '../justiceSecurityEngine';

describe('justiceSecurityEngine', () => {
  it('1. creates valid initial justice and security state with 2 active and 1 dormant syndicate', () => {
    const state = createInitialJusticeSecurityState();
    expect(state.crimeRatePercent).toBe(18);
    expect(state.justiceScore).toBe(74);
    expect(state.guardLevel).toBe(1);
    expect(state.courtLevel).toBe(1);
    expect(state.prisonLevel).toBe(1);
    expect(state.inmatesCount).toBe(2);
    expect(state.prisonCapacity).toBe(20);
    expect(state.pendingCasesCount).toBe(2);
    expect(state.syndicates).toHaveLength(3);
    expect(state.syndicates.filter((s) => s.active)).toHaveLength(2);
  });

  it('2. upgrades guards, court, and prison facilities and deducts resources properly', () => {
    const initial = createInitialJusticeSecurityState();
    const guardCost = getFacilityUpgradeCost(initial, 'guards');
    const guardUpgrade = upgradeSecurityFacility(initial, 'guards', {
      materials: 200,
      gold: 300,
    });

    expect(guardUpgrade.success).toBe(true);
    expect(guardUpgrade.updatedState.guardLevel).toBe(2);
    expect(guardUpgrade.updatedState.crimeRatePercent).toBe(13);
    expect(guardUpgrade.updatedResources.materials).toBe(200 - guardCost.materials);
    expect(guardUpgrade.updatedResources.gold).toBe(300 - guardCost.gold);

    const courtUpgrade = upgradeSecurityFacility(guardUpgrade.updatedState, 'court', {
      materials: 200,
      gold: 300,
    });
    expect(courtUpgrade.success).toBe(true);
    expect(courtUpgrade.updatedState.courtLevel).toBe(2);
    expect(courtUpgrade.updatedState.justiceScore).toBeGreaterThan(
      guardUpgrade.updatedState.justiceScore
    );

    const prisonUpgrade = upgradeSecurityFacility(courtUpgrade.updatedState, 'prison', {
      materials: 200,
      gold: 300,
    });
    expect(prisonUpgrade.success).toBe(true);
    expect(prisonUpgrade.updatedState.prisonLevel).toBe(2);
    expect(prisonUpgrade.updatedState.prisonCapacity).toBe(35);
  });

  it('3. rejects facility upgrade when resources are insufficient or level reaches max cap 10', () => {
    const initial = createInitialJusticeSecurityState();
    const lowFunds = upgradeSecurityFacility(initial, 'court', { materials: 5, gold: 10 });
    expect(lowFunds.success).toBe(false);
    expect(lowFunds.updatedState.courtLevel).toBe(1);

    const maxedState = { ...initial, courtLevel: 10 };
    const maxedAttempt = upgradeSecurityFacility(maxedState, 'court', {
      materials: 999,
      gold: 999,
    });
    expect(maxedAttempt.success).toBe(false);
    expect(maxedAttempt.updatedState.courtLevel).toBe(10);
  });

  it('4. deterministically resolves pursuit mission capture granting bounty gold and pending case', () => {
    const initial = { ...createInitialJusticeSecurityState(), guardLevel: 6 };
    const result = launchPursuitMission(initial, 'harbor-shadows', 0);

    expect(result.success).toBe(true);
    expect(result.captured).toBe(true);
    expect(result.goldRecovered).toBe(95);
    expect(result.updatedState.pendingCasesCount).toBe(initial.pendingCasesCount + 1);
    const target = result.updatedState.syndicates.find((s) => s.id === 'harbor-shadows');
    expect(target?.active).toBe(false);
  });

  it('5. handles failed pursuit mission and rejects inactive syndicate pursuit', () => {
    const initial = createInitialJusticeSecurityState();
    const failedResult = launchPursuitMission(initial, 'energy-smugglers', 2);

    expect(failedResult.success).toBe(true);
    expect(failedResult.captured).toBe(false);
    expect(failedResult.goldRecovered).toBe(0);
    expect(failedResult.updatedState.crimeRatePercent).toBe(initial.crimeRatePercent + 3);

    const dormantResult = launchPursuitMission(initial, 'black-market-syndicate', 1);
    expect(dormantResult.success).toBe(false);
    expect(dormantResult.captured).toBe(false);
  });

  it('6. holds court trials for fine, imprison, and rehabilitate verdicts accurately', () => {
    const initial = { ...createInitialJusticeSecurityState(), pendingCasesCount: 3 };

    const fineTrial = holdCourtTrial(initial, 'fine');
    expect(fineTrial.success).toBe(true);
    expect(fineTrial.fineGoldEarned).toBe(55);
    expect(fineTrial.updatedState.pendingCasesCount).toBe(2);

    const imprisonTrial = holdCourtTrial(fineTrial.updatedState, 'imprison');
    expect(imprisonTrial.success).toBe(true);
    expect(imprisonTrial.updatedState.inmatesCount).toBe(initial.inmatesCount + 1);
    expect(imprisonTrial.updatedState.pendingCasesCount).toBe(1);

    const rehabTrial = holdCourtTrial(imprisonTrial.updatedState, 'rehabilitate');
    expect(rehabTrial.success).toBe(true);
    expect(rehabTrial.updatedState.justiceScore).toBeGreaterThan(
      imprisonTrial.updatedState.justiceScore
    );
    expect(rehabTrial.updatedState.pendingCasesCount).toBe(0);
  });

  it('7. rejects imprison verdict when prison is full and rejects trial when docket is empty', () => {
    const fullPrisonState = {
      ...createInitialJusticeSecurityState(),
      inmatesCount: 20,
      prisonCapacity: 20,
      pendingCasesCount: 1,
    };

    const fullPrisonTrial = holdCourtTrial(fullPrisonState, 'imprison');
    expect(fullPrisonTrial.success).toBe(false);
    expect(fullPrisonTrial.updatedState.pendingCasesCount).toBe(1);

    const emptyDocketState = { ...createInitialJusticeSecurityState(), pendingCasesCount: 0 };
    const emptyTrial = holdCourtTrial(emptyDocketState, 'fine');
    expect(emptyTrial.success).toBe(false);
    expect(emptyTrial.fineGoldEarned).toBe(0);
  });

  it('8. advances yearly security tick with smuggling loss, inmate release, and high-crime spawning', () => {
    const highCrimeState = {
      ...createInitialJusticeSecurityState(),
      crimeRatePercent: 40,
      inmatesCount: 4,
    };

    const tick = advanceSecurityTick(highCrimeState, 3);
    expect(tick.smugglingLossGold).toBe(70);
    expect(tick.updatedState.inmatesCount).toBe(3);
    expect(tick.updatedState.syndicates.filter((s) => s.active)).toHaveLength(3);
  });

  it('9. evaluates security summary classification across stable, warning, and crisis thresholds', () => {
    const stableState = {
      ...createInitialJusticeSecurityState(),
      crimeRatePercent: 12,
      justiceScore: 85,
      syndicates: createInitialJusticeSecurityState().syndicates.map((s) => ({
        ...s,
        active: false,
      })),
    };
    expect(evaluateSecuritySummary(stableState).statusFa).toBe('امن و باثبات');

    const warningState = createInitialJusticeSecurityState();
    expect(evaluateSecuritySummary(warningState).statusFa).toBe('نیازمند گشت بیشتر');

    const crisisState = {
      ...createInitialJusticeSecurityState(),
      crimeRatePercent: 52,
      justiceScore: 35,
    };
    expect(evaluateSecuritySummary(crisisState).statusFa).toBe('بحران جرم و قاچاق');
  });

  it('10. guards against NaN, Infinity, and negative values across engine calculations', () => {
    const corruptedState = {
      ...createInitialJusticeSecurityState(),
      crimeRatePercent: Number.NaN,
      justiceScore: Number.POSITIVE_INFINITY,
      guardLevel: -5,
      inmatesCount: -10,
      prisonCapacity: -30,
      pendingCasesCount: Number.NaN,
    };

    const summary = evaluateSecuritySummary(corruptedState);
    expect(Number.isFinite(summary.prisonOccupancyPercent)).toBe(true);
    expect(summary.prisonOccupancyPercent).toBeGreaterThanOrEqual(0);

    const upgrade = upgradeSecurityFacility(corruptedState, 'guards', {
      materials: Number.NaN,
      gold: -50,
    });
    expect(upgrade.success).toBe(false);
    expect(upgrade.updatedState.guardLevel).toBe(1);
    expect(upgrade.updatedState.prisonCapacity).toBeGreaterThanOrEqual(10);
  });
});
