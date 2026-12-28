import { describe, expect, it } from 'vitest';
import {
  advanceCrisisTick,
  getCrisisResponseCost,
  respondToCrisis,
  triggerApocalypseCrisis,
  type ActiveCrisisState,
} from '../apocalypseCrisisEngine';

describe('apocalypseCrisisEngine', () => {
  it('1. deterministically triggers void_invasion, ai_uprising, and stellar_collapse crises within bounds', () => {
    const voidA = triggerApocalypseCrisis('void_invasion', 120, 42);
    const voidB = triggerApocalypseCrisis('void_invasion', 120, 42);
    const aiCrisis = triggerApocalypseCrisis('ai_uprising', 125, 99);
    const stellarCrisis = triggerApocalypseCrisis('stellar_collapse', 130, 777);

    expect(voidA).toEqual(voidB);
    expect(voidA.nameFa).toBe('تهاجم موجودات خلأ');
    expect(aiCrisis.nameFa).toBe('طغیان هوش مصنوعی');
    expect(stellarCrisis.nameFa).toBe('فروپاشی ستاره‌ای');

    for (const c of [voidA, aiCrisis, stellarCrisis]) {
      expect(c.active).toBe(true);
      expect(c.threatLevel).toBeGreaterThanOrEqual(60);
      expect(c.threatLevel).toBeLessThanOrEqual(95);
      expect(c.remainingYears).toBeGreaterThanOrEqual(5);
      expect(c.remainingYears).toBeLessThanOrEqual(8);
      expect(['warning', 'critical', 'cataclysmic']).toContain(c.severity);
    }
  });

  it('2. calculates distinct positive strategy costs for military_strike, containment_protocol, and emergency_evacuation', () => {
    const crisis = triggerApocalypseCrisis('void_invasion', 100, 11);
    const strikeCost = getCrisisResponseCost(crisis, 'military_strike');
    const containCost = getCrisisResponseCost(crisis, 'containment_protocol');
    const evacCost = getCrisisResponseCost(crisis, 'emergency_evacuation');

    expect(strikeCost.materials).toBeGreaterThan(0);
    expect(containCost.energy).toBeGreaterThan(strikeCost.energy);
    expect(evacCost.materials).toBeLessThan(containCost.materials);
  });

  it('3. rejects responding when resources are insufficient without mutating state', () => {
    const crisis = triggerApocalypseCrisis('ai_uprising', 100, 22);
    const res = respondToCrisis(
      crisis,
      'containment_protocol',
      { materials: 10, energy: 10, gold: 10 },
      100,
      101,
      22
    );

    expect(res.success).toBe(false);
    expect(res.updatedCrisis.threatLevel).toBe(crisis.threatLevel);
    expect(res.updatedResources).toEqual({ materials: 10, energy: 10, gold: 10 });
  });

  it('4. rejects responding when crisis is already inactive', () => {
    const crisis: ActiveCrisisState = {
      ...triggerApocalypseCrisis('stellar_collapse', 100, 33),
      active: false,
    };
    const res = respondToCrisis(
      crisis,
      'military_strike',
      { materials: 1000, energy: 1000, gold: 1000 },
      500,
      101,
      33
    );

    expect(res.success).toBe(false);
    expect(res.updatedResources.gold).toBe(1000);
  });

  it('5. scales military_strike threat reduction with fleetPower', () => {
    const crisis = triggerApocalypseCrisis('void_invasion', 150, 50);
    const plenty = { materials: 2000, energy: 2000, gold: 2000 };

    const lowFleetRes = respondToCrisis(crisis, 'military_strike', plenty, 20, 151, 50);
    const highFleetRes = respondToCrisis(crisis, 'military_strike', plenty, 800, 151, 50);

    expect(lowFleetRes.success).toBe(true);
    expect(highFleetRes.success).toBe(true);
    expect(highFleetRes.updatedCrisis.threatLevel).toBeLessThan(
      lowFleetRes.updatedCrisis.threatLevel
    );
  });

  it('6. extends remainingYears by +1 when using emergency_evacuation', () => {
    const crisis = triggerApocalypseCrisis('ai_uprising', 140, 64);
    const res = respondToCrisis(
      crisis,
      'emergency_evacuation',
      { materials: 1000, energy: 1000, gold: 1000 },
      50,
      141,
      64
    );

    expect(res.success).toBe(true);
    expect(res.updatedCrisis.remainingYears).toBe(crisis.remainingYears + 1);
    expect(res.updatedCrisis.threatLevel).toBeLessThan(crisis.threatLevel);
  });

  it('7. marks crisis as defeated, grants survival reward, and creates historyEntry when threatLevel reaches 0', () => {
    const lowThreatCrisis: ActiveCrisisState = {
      ...triggerApocalypseCrisis('stellar_collapse', 200, 10),
      threatLevel: 25,
    };

    const res = respondToCrisis(
      lowThreatCrisis,
      'containment_protocol',
      { materials: 500, energy: 500, gold: 500 },
      100,
      202,
      10
    );

    expect(res.success).toBe(true);
    expect(res.updatedCrisis.threatLevel).toBe(0);
    expect(res.updatedCrisis.active).toBe(false);
    expect(res.rewardGranted.gold).toBeGreaterThan(0);
    expect(res.rewardGranted.energy).toBeGreaterThan(0);
    expect(res.historyEntry?.outcome).toBe('defeated');
    expect(res.historyEntry?.resolvedYear).toBe(202);
  });

  it('8. escalates threatLevel, decrements remainingYears, and computes resourceDrain on advanceCrisisTick', () => {
    const crisis: ActiveCrisisState = {
      ...triggerApocalypseCrisis('void_invasion', 100, 7),
      threatLevel: 70,
      remainingYears: 4,
    };

    const tick = advanceCrisisTick(crisis, 101);
    expect(tick.updatedCrisis?.threatLevel).toBe(75);
    expect(tick.updatedCrisis?.remainingYears).toBe(3);
    expect(tick.updatedCrisis?.active).toBe(true);
    expect(tick.resourceDrain.materials).toBeGreaterThan(0);
    expect(tick.resourceDrain.energy).toBeGreaterThan(0);
    expect(tick.resourceDrain.gold).toBeGreaterThan(0);
    expect(tick.historyEntry).toBeNull();
  });

  it('9. resolves crisis into survived_with_loss historyEntry when remainingYears expires with threat > 0', () => {
    const expiringCrisis: ActiveCrisisState = {
      ...triggerApocalypseCrisis('ai_uprising', 110, 9),
      threatLevel: 65,
      remainingYears: 1,
    };

    const tick = advanceCrisisTick(expiringCrisis, 115);
    expect(tick.updatedCrisis?.active).toBe(false);
    expect(tick.updatedCrisis?.remainingYears).toBe(0);
    expect(tick.historyEntry).not.toBeNull();
    expect(tick.historyEntry?.outcome).toBe('survived_with_loss');
    expect(tick.historyEntry?.resolvedYear).toBe(115);
  });

  it('10. guards against NaN, Infinity, and negative inputs across engine functions', () => {
    const crisis = triggerApocalypseCrisis('void_invasion', Number.NaN, -999);
    expect(Number.isFinite(crisis.threatLevel)).toBe(true);
    expect(crisis.remainingYears).toBeGreaterThanOrEqual(5);

    const res = respondToCrisis(
      crisis,
      'military_strike',
      { materials: Number.NaN, energy: -50, gold: Number.POSITIVE_INFINITY },
      Number.NaN,
      -10,
      Number.NaN
    );
    expect(res.success).toBe(false);
    expect(res.updatedResources).toEqual({ materials: 0, energy: 0, gold: 0 });
  });
});
