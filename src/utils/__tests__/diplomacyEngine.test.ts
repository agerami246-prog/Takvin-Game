import { describe, expect, it } from 'vitest';
import {
  advanceDiplomacyTick,
  calculatePeaceTribute,
  createAlienFaction,
  declareWar,
  deriveStanceFromRelation,
  proposePeace,
  proposeTreaty,
  revokeTreaty,
  sendDiplomaticGift,
  TREATY_REQUIREMENTS,
  type AlienFaction,
} from '../diplomacyEngine';

describe('diplomacyEngine', () => {
  it('1. derives diplomatic stances accurately across all relation boundaries and war override', () => {
    expect(deriveStanceFromRelation(100, true)).toBe('war');
    expect(deriveStanceFromRelation(-100)).toBe('hostile');
    expect(deriveStanceFromRelation(-40)).toBe('hostile');
    expect(deriveStanceFromRelation(-39)).toBe('neutral');
    expect(deriveStanceFromRelation(0)).toBe('neutral');
    expect(deriveStanceFromRelation(24)).toBe('neutral');
    expect(deriveStanceFromRelation(25)).toBe('friendly');
    expect(deriveStanceFromRelation(69)).toBe('friendly');
    expect(deriveStanceFromRelation(70)).toBe('allied');
    expect(deriveStanceFromRelation(100)).toBe('allied');

    // Non-finite inputs safely fall back to neutral
    expect(deriveStanceFromRelation(Number.NaN)).toBe('neutral');
    expect(deriveStanceFromRelation(Number.POSITIVE_INFINITY)).toBe('neutral');
  });

  it('2. creates alien factions deterministically with strict clamping on techTier, relation, and trust', () => {
    const clampedHigh = createAlienFaction(
      'fac_star_guild',
      'انجمن بازرگانان ستاره‌ای',
      'traders',
      12,
      250,
    );
    const clampedHighRepeat = createAlienFaction(
      'fac_star_guild',
      'انجمن بازرگانان ستاره‌ای',
      'traders',
      12,
      250,
    );
    const clampedLow = createAlienFaction(
      'fac_void_swarm',
      'کندوی خلأ',
      'hive',
      -4,
      -999,
    );
    const nonFinite = createAlienFaction(
      'fac_scholars',
      'آکادمی کیهانی',
      'scholars',
      Number.NaN,
      Number.POSITIVE_INFINITY,
    );

    expect(clampedHigh).toEqual(clampedHighRepeat);
    expect(clampedHigh.techTier).toBe(5);
    expect(clampedHigh.relation).toBe(100);
    expect(clampedHigh.trust).toBeLessThanOrEqual(100);
    expect(clampedHigh.trust).toBeGreaterThanOrEqual(0);
    expect(clampedHigh.stance).toBe('allied');
    expect(clampedHigh.treaties).toEqual([]);
    expect(clampedHigh.atWar).toBe(false);
    expect(clampedHigh.militaryPower).toBeGreaterThan(0);

    expect(clampedLow.techTier).toBe(1);
    expect(clampedLow.relation).toBe(-100);
    expect(clampedLow.trust).toBeGreaterThanOrEqual(0);
    expect(clampedLow.stance).toBe('hostile');

    expect(nonFinite.techTier).toBe(1);
    expect(Number.isFinite(nonFinite.relation)).toBe(true);
    expect(Number.isFinite(nonFinite.trust)).toBe(true);
    expect(Number.isFinite(nonFinite.militaryPower)).toBe(true);
  });

  it('3. improves relation and trust with diminishing returns on valid diplomatic gifts', () => {
    const traders = createAlienFaction(
      'fac_traders',
      'اتحادیه زرین',
      'traders',
      2,
      10,
    );

    const smallGift = sendDiplomaticGift(traders, { gold: 100 });
    const hugeGift = sendDiplomaticGift(traders, {
      gold: 10_000,
      energy: 10_000,
      materials: 10_000,
    });

    expect(smallGift.success).toBe(true);
    expect(smallGift.relationDelta).toBeGreaterThan(0);
    expect(smallGift.updatedFaction.relation).toBe(
      traders.relation + smallGift.relationDelta,
    );
    expect(smallGift.updatedFaction.trust).toBeGreaterThan(traders.trust);
    expect(smallGift.reasonFa.length).toBeGreaterThan(0);

    // Diminishing returns keep huge gifts strictly bounded
    expect(hugeGift.success).toBe(true);
    expect(hugeGift.relationDelta).toBeGreaterThanOrEqual(
      smallGift.relationDelta,
    );
    expect(hugeGift.relationDelta).toBeLessThanOrEqual(24);
    expect(hugeGift.updatedFaction.relation).toBeLessThanOrEqual(100);

    // Pure function: input faction is not mutated
    expect(traders.relation).toBe(10);
  });

  it('4. rejects diplomatic gifts when at war or when gift amounts are zero, negative, or non-finite', () => {
    const warring = declareWar(
      createAlienFaction('fac_warriors', 'امپراتوری آهنین', 'warriors', 3, 0),
    );

    const warGift = sendDiplomaticGift(warring, { gold: 500, materials: 300 });
    expect(warGift.success).toBe(false);
    expect(warGift.relationDelta).toBe(0);
    expect(warGift.updatedFaction).toEqual(warring);
    expect(warGift.reasonFa).toContain('جنگ');

    const neutral = createAlienFaction(
      'fac_ancients',
      'نگهبانان کهن',
      'ancients',
      4,
      0,
    );
    const badGift = sendDiplomaticGift(neutral, {
      gold: -200,
      energy: Number.NaN,
      materials: Number.POSITIVE_INFINITY,
    });
    expect(badGift.success).toBe(false);
    expect(badGift.relationDelta).toBe(0);
    expect(badGift.updatedFaction.relation).toBe(neutral.relation);
  });

  it('5. accepts treaties when relation and trust thresholds are met and updates faction state', () => {
    const scholars: AlienFaction = {
      ...createAlienFaction('fac_scholars', 'محفل خرد', 'scholars', 3, 45),
      trust: 55,
    };

    const tradeRes = proposeTreaty(scholars, 'trade_pact');
    expect(tradeRes.accepted).toBe(true);
    expect(tradeRes.updatedFaction.treaties).toContain('trade_pact');
    expect(tradeRes.updatedFaction.relation).toBeGreaterThan(scholars.relation);
    expect(tradeRes.updatedFaction.trust).toBeGreaterThan(scholars.trust);

    const researchRes = proposeTreaty(
      tradeRes.updatedFaction,
      'research_sharing',
    );
    expect(researchRes.accepted).toBe(true);
    expect(researchRes.updatedFaction.treaties).toEqual([
      'trade_pact',
      'research_sharing',
    ]);
    // Original object untouched
    expect(scholars.treaties).toEqual([]);
  });

  it('6. rejects treaties when thresholds are unmet, already active, or faction is at war', () => {
    const cautious: AlienFaction = {
      ...createAlienFaction('fac_cautious', 'قبیله خاکستر', 'warriors', 2, 10),
      trust: 30,
    };

    // Fails mutual_defense threshold
    const lowRel = proposeTreaty(cautious, 'mutual_defense');
    expect(lowRel.accepted).toBe(false);
    expect(lowRel.updatedFaction.treaties).toEqual([]);

    // Passes non_aggression, then rejects duplicate
    const first = proposeTreaty(cautious, 'non_aggression');
    expect(first.accepted).toBe(true);
    const duplicate = proposeTreaty(first.updatedFaction, 'non_aggression');
    expect(duplicate.accepted).toBe(false);
    expect(duplicate.updatedFaction.treaties).toEqual(['non_aggression']);

    // Rejects at war
    const atWarFaction = declareWar(first.updatedFaction);
    const duringWar = proposeTreaty(atWarFaction, 'non_aggression');
    expect(duringWar.accepted).toBe(false);
    expect(duringWar.updatedFaction.treaties).toEqual([]);
  });

  it('7. revokes an active treaty with a bounded relation and trust penalty', () => {
    const allied: AlienFaction = {
      ...createAlienFaction('fac_allies', 'فدراسیون نور', 'traders', 3, 75),
      trust: 70,
      treaties: ['trade_pact', 'mutual_defense'],
    };

    const afterRevoke = revokeTreaty(allied, 'mutual_defense');
    expect(afterRevoke.treaties).toEqual(['trade_pact']);
    expect(afterRevoke.relation).toBe(
      allied.relation - TREATY_REQUIREMENTS.mutual_defense.revokeRelationPenalty,
    );
    expect(afterRevoke.trust).toBe(
      allied.trust - TREATY_REQUIREMENTS.mutual_defense.revokeTrustPenalty,
    );
    expect(afterRevoke.stance).toBe(
      deriveStanceFromRelation(afterRevoke.relation, false),
    );

    // Revoking a treaty that is not active is a safe no-op
    const noop = revokeTreaty(afterRevoke, 'research_sharing');
    expect(noop).toEqual(afterRevoke);
  });

  it('8. declares war cleanly: sets atWar, clears treaties, drops relation/trust, and sets war stance', () => {
    const partner: AlienFaction = {
      ...createAlienFaction('fac_partner', 'اتحاد سپهر', 'scholars', 4, 80),
      trust: 80,
      treaties: ['non_aggression', 'trade_pact', 'research_sharing'],
    };

    const warFaction = declareWar(partner);

    expect(warFaction.atWar).toBe(true);
    expect(warFaction.stance).toBe('war');
    expect(warFaction.treaties).toEqual([]);
    expect(warFaction.relation).toBeLessThanOrEqual(-50);
    expect(warFaction.relation).toBeGreaterThanOrEqual(-100);
    expect(warFaction.trust).toBeLessThan(partner.trust);
    expect(warFaction.trust).toBeGreaterThanOrEqual(0);
    // Input not mutated
    expect(partner.atWar).toBe(false);
    expect(partner.treaties.length).toBe(3);
  });

  it('9. evaluates peace proposals against techTier & militaryPower tribute thresholds', () => {
    const strongEnemy = declareWar(
      createAlienFaction('fac_empire', 'لژیون سرخ', 'warriors', 4, -20),
    );
    const weakEnemy = declareWar(
      createAlienFaction('fac_scouts', 'پیشاهنگان مرزی', 'traders', 1, -10),
    );

    const strongTribute = calculatePeaceTribute(strongEnemy);
    const weakTribute = calculatePeaceTribute(weakEnemy);
    expect(strongTribute).toBeGreaterThan(weakTribute);

    // Insufficient tribute (including negative / NaN) rejected
    const insufficient = proposePeace(strongEnemy, strongTribute - 1);
    expect(insufficient.accepted).toBe(false);
    expect(insufficient.requiredTribute).toBe(strongTribute);
    expect(insufficient.updatedFaction.atWar).toBe(true);
    expect(insufficient.updatedFaction.stance).toBe('war');

    const badTribute = proposePeace(strongEnemy, Number.NaN);
    expect(badTribute.accepted).toBe(false);
    expect(badTribute.updatedFaction.atWar).toBe(true);

    // Sufficient tribute ends war and recalculates stance
    const accepted = proposePeace(strongEnemy, strongTribute);
    expect(accepted.accepted).toBe(true);
    expect(accepted.requiredTribute).toBe(strongTribute);
    expect(accepted.updatedFaction.atWar).toBe(false);
    expect(accepted.updatedFaction.stance).not.toBe('war');
    expect(accepted.updatedFaction.relation).toBeGreaterThan(
      strongEnemy.relation,
    );
  });

  it('10. advances yearly diplomacy tick with treaty relation/trust drift and aggregate passive bonuses', () => {
    const traderAlly: AlienFaction = {
      ...createAlienFaction('fac_t1', 'کاروان زرین', 'traders', 3, 40),
      trust: 50,
      treaties: ['trade_pact'],
    };
    const scholarAlly: AlienFaction = {
      ...createAlienFaction('fac_s1', 'دانشگاه اختر', 'scholars', 4, 55),
      trust: 60,
      treaties: ['trade_pact', 'research_sharing'],
    };
    const warringRival = declareWar(
      createAlienFaction('fac_w1', 'ناوگان تاریکی', 'hive', 3, -30),
    );

    const tick = advanceDiplomacyTick([traderAlly, scholarAlly, warringRival]);

    expect(tick.updatedFactions).toHaveLength(3);
    expect(tick.updatedFactions[0].relation).toBeGreaterThan(
      traderAlly.relation,
    );
    expect(tick.updatedFactions[0].trust).toBeGreaterThan(traderAlly.trust);
    expect(tick.updatedFactions[1].relation).toBeGreaterThan(
      scholarAlly.relation,
    );
    expect(tick.updatedFactions[2].atWar).toBe(true);
    expect(tick.updatedFactions[2].stance).toBe('war');

    // Passive bonuses aggregated strictly from active trade_pact and research_sharing treaties
    expect(tick.tradeGoldBonus).toBeGreaterThan(0);
    expect(tick.researchBonus).toBeGreaterThan(0);

    // Empty input returns clean zeroed bonuses
    const emptyTick = advanceDiplomacyTick([]);
    expect(emptyTick).toEqual({
      updatedFactions: [],
      tradeGoldBonus: 0,
      researchBonus: 0,
    });
  });
});
