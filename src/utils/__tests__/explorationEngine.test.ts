import { describe, expect, it } from 'vitest';
import {
  EXPLORATION_ENGINE_CONFIG,
  EXPLORATION_RISK_PROFILES,
  EXPLORATION_SECTOR_RISKS,
  createExplorationLogSummary,
  estimateExpeditionSuccessRate,
  resolveExplorationMission,
  type DiscoveryType,
  type ExplorationOutcome,
  type ExplorationSectorRisk,
} from '../explorationEngine';
import { createFleet, type FleetState } from '../fleetEngine';
import {
  createSpaceship,
  upgradeShipComponent,
  type SpaceshipState,
} from '../spaceshipEngine';

function sumRewards(rewards: ExplorationOutcome['rewards']): number {
  return (
    rewards.food +
    rewards.materials +
    rewards.energy +
    rewards.gold +
    rewards.knowledge
  );
}

function findSeedForDiscovery(
  fleet: FleetState,
  allShips: SpaceshipState[],
  risk: ExplorationSectorRisk,
  target: DiscoveryType,
  maxSeed = 500,
): number {
  for (let seed = 1; seed <= maxSeed; seed += 1) {
    const res = resolveExplorationMission(fleet, allShips, risk, seed);
    if (res.outcome.discoveryType === target) {
      return seed;
    }
  }
  throw new Error(`No seed found for discovery "${target}" in risk "${risk}"`);
}

describe('explorationEngine', () => {
  it('produces 100% deterministic repeatable outcomes for the same seed without mutating inputs', () => {
    const scout = createSpaceship('s_1', 'کاوشگر یک', 'scout');
    const corvette = createSpaceship('s_2', 'ناوچه آذرخش', 'corvette');
    const ships = [scout, corvette];
    const fleet = createFleet('f_alpha', 'ناوگان اکتشافی', 'planet_home', [
      's_1',
      's_2',
    ]);

    const snapshotFleet = structuredClone(fleet);
    const snapshotShips = structuredClone(ships);

    const runA = resolveExplorationMission(fleet, ships, 'medium', 4242);
    const runB = resolveExplorationMission(fleet, ships, 'medium', 4242);
    const runDifferentSeed = resolveExplorationMission(
      fleet,
      ships,
      'medium',
      9876,
    );

    expect(runA).toEqual(runB);
    expect(runA.outcome.id).not.toBe(runDifferentSeed.outcome.id);
    expect(runA.outcome.titleFa.length).toBeGreaterThan(0);
    expect(runA.outcome.summaryFa.length).toBeGreaterThan(0);
    expect(fleet).toEqual(snapshotFleet);
    expect(ships).toEqual(snapshotShips);
  });

  it('clamps estimateExpeditionSuccessRate to [0.15, 0.98] and scales with power, ship count, HP, and sector risk', () => {
    const emptyFleet = createFleet('f_empty', 'خالی', 'planet_home', []);
    expect(estimateExpeditionSuccessRate(emptyFleet, [], 'low')).toBe(
      EXPLORATION_ENGINE_CONFIG.minSuccessRate,
    );

    const scout = createSpaceship('s_1', 'پیشاهنگ', 'scout');
    const corvette = createSpaceship('s_2', 'ناوچه', 'corvette');
    const dread1 = createSpaceship('s_3', 'نبردناو ۱', 'dreadnought');
    const dread2 = createSpaceship('s_4', 'نبردناو ۲', 'dreadnought');
    const dread3 = createSpaceship('s_5', 'نبردناو ۳', 'dreadnought');
    const dread4 = createSpaceship('s_6', 'نبردناو ۴', 'dreadnought');
    const dread5 = createSpaceship('s_7', 'نبردناو ۵', 'dreadnought');

    const allShips = [scout, corvette, dread1, dread2, dread3, dread4, dread5];

    const weakFleet = createFleet('f_weak', 'ضعیف', 'planet_home', ['s_1']);
    const mediumFleet = createFleet('f_med', 'متوسط', 'planet_home', ['s_2']);
    const multiFleet = createFleet('f_multi', 'چندفروندی', 'planet_home', [
      's_1',
      's_2',
    ]);
    const superArmada = createFleet('f_armada', 'آرمادا', 'planet_home', [
      's_3',
      's_4',
      's_5',
      's_6',
      's_7',
    ]);

    const weakMed = estimateExpeditionSuccessRate(weakFleet, allShips, 'medium');
    const corvetteMed = estimateExpeditionSuccessRate(
      mediumFleet,
      allShips,
      'medium',
    );
    const multiMed = estimateExpeditionSuccessRate(
      multiFleet,
      allShips,
      'medium',
    );

    // Stronger combat power and more ships yield higher success rate
    expect(corvetteMed).toBeGreaterThan(weakMed);
    expect(multiMed).toBeGreaterThan(corvetteMed);

    // Higher sector risk strictly reduces success rate for the same fleet
    const rateLow = estimateExpeditionSuccessRate(mediumFleet, allShips, 'low');
    const rateMed = estimateExpeditionSuccessRate(
      mediumFleet,
      allShips,
      'medium',
    );
    const rateHigh = estimateExpeditionSuccessRate(
      mediumFleet,
      allShips,
      'high',
    );
    const rateExtreme = estimateExpeditionSuccessRate(
      mediumFleet,
      allShips,
      'extreme',
    );
    expect(rateLow).toBeGreaterThan(rateMed);
    expect(rateMed).toBeGreaterThan(rateHigh);
    expect(rateHigh).toBeGreaterThanOrEqual(rateExtreme);

    // Damaged fleet has lower success rate than healthy fleet
    const damagedCorvette: SpaceshipState = {
      ...corvette,
      currentHp: Math.floor(corvette.maxHp * 0.3),
    };
    const damagedRate = estimateExpeditionSuccessRate(
      mediumFleet,
      [damagedCorvette],
      'medium',
    );
    expect(damagedRate).toBeLessThan(corvetteMed);

    // Upper and lower clamping bounds hold strictly
    const weakExtreme = estimateExpeditionSuccessRate(
      weakFleet,
      allShips,
      'extreme',
    );
    const armadaLow = estimateExpeditionSuccessRate(
      superArmada,
      allShips,
      'low',
    );
    expect(weakExtreme).toBeGreaterThanOrEqual(
      EXPLORATION_ENGINE_CONFIG.minSuccessRate,
    );
    expect(armadaLow).toBeLessThanOrEqual(
      EXPLORATION_ENGINE_CONFIG.maxSuccessRate,
    );
  });

  it('scales exploration rewards monotonically across low, medium, high, and extreme risk tiers', () => {
    const corvette = createSpaceship('s_1', 'ناوچه اکتشافی', 'corvette');
    const dreadnought = createSpaceship('s_2', 'نبردناو سپهر', 'dreadnought');
    const allShips = [corvette, dreadnought];
    const fleet = createFleet('f_scale', 'ناوگان مقیاس', 'planet_home', [
      's_1',
      's_2',
    ]);

    const avgRewardsByRisk: Record<ExplorationSectorRisk, number> = {
      low: 0,
      medium: 0,
      high: 0,
      extreme: 0,
    };

    const sampleSeeds = 40;
    for (const risk of EXPLORATION_SECTOR_RISKS) {
      let total = 0;
      for (let seed = 1; seed <= sampleSeeds; seed += 1) {
        const { outcome } = resolveExplorationMission(
          fleet,
          allShips,
          risk,
          seed * 17,
        );
        expect(outcome.sectorRisk).toBe(risk);
        total += sumRewards(outcome.rewards);
      }
      avgRewardsByRisk[risk] = total / sampleSeeds;
    }

    expect(avgRewardsByRisk.medium).toBeGreaterThan(avgRewardsByRisk.low);
    expect(avgRewardsByRisk.high).toBeGreaterThan(avgRewardsByRisk.medium);
    expect(avgRewardsByRisk.extreme).toBeGreaterThan(avgRewardsByRisk.high);
  });

  it('mitigates hull damage with higher fleet combat power and armor and clamps ratio to [0, 0.6]', () => {
    const weakScout = createSpaceship('s_weak', 'پیشاهنگ سبک', 'scout');
    let strongDread = createSpaceship('s_strong', 'نبردناو زره‌پوش', 'dreadnought');
    const rich = { materials: 50_000, energy: 50_000, gold: 50_000 };
    for (let i = 0; i < 5; i += 1) {
      strongDread = upgradeShipComponent(strongDread, 'armor', rich).updatedShip;
      strongDread = upgradeShipComponent(strongDread, 'weapons', rich).updatedShip;
    }

    const weakFleet = createFleet('f_weak', 'ضعیف', 'planet_home', ['s_weak']);
    const strongFleet = createFleet('f_strong', 'قدرتمند', 'planet_home', [
      's_strong',
    ]);

    // Find a seed where BOTH fleets encounter a cosmic_hazard in extreme risk
    let sharedHazardSeed = -1;
    for (let seed = 1; seed <= 500; seed += 1) {
      const rWeak = resolveExplorationMission(
        weakFleet,
        [weakScout],
        'extreme',
        seed,
      );
      const rStrong = resolveExplorationMission(
        strongFleet,
        [strongDread],
        'extreme',
        seed,
      );
      if (
        rWeak.outcome.discoveryType === 'cosmic_hazard' &&
        rStrong.outcome.discoveryType === 'cosmic_hazard'
      ) {
        sharedHazardSeed = seed;
        expect(rWeak.outcome.hullDamageRatio).toBeGreaterThan(
          rStrong.outcome.hullDamageRatio,
        );
        expect(rWeak.outcome.hullDamageRatio).toBeLessThanOrEqual(
          EXPLORATION_ENGINE_CONFIG.maxHullDamageRatio,
        );
        expect(rStrong.outcome.hullDamageRatio).toBeGreaterThan(0);
        break;
      }
    }
    expect(sharedHazardSeed).toBeGreaterThan(0);
  });

  it('applies hull damage cleanly to participating ships with currentHp >= 1 and leaves bystanders untouched', () => {
    const lowHpScout: SpaceshipState = {
      ...createSpaceship('s_fragile', 'پیشاهنگ شکننده', 'scout'),
      currentHp: 5, // very low HP to verify floor at 1
    };
    const healthyCorvette = createSpaceship('s_escort', 'ناوچه همراه', 'corvette');
    const bystander = createSpaceship('s_idle', 'کشتی ذخیره', 'freighter');

    const fleet = createFleet('f_dmg', 'گروه ضربت', 'planet_home', [
      's_fragile',
      's_escort',
    ]);
    const allShips = [lowHpScout, healthyCorvette, bystander];

    const hazardSeed = findSeedForDiscovery(
      fleet,
      allShips,
      'extreme',
      'cosmic_hazard',
    );
    const result = resolveExplorationMission(
      fleet,
      allShips,
      'extreme',
      hazardSeed,
    );

    expect(result.outcome.hullDamageRatio).toBeGreaterThan(0);
    expect(result.outcome.hullDamageRatio).toBeLessThanOrEqual(0.6);

    const updatedFragile = result.updatedShips.find((s) => s.id === 's_fragile')!;
    const updatedEscort = result.updatedShips.find((s) => s.id === 's_escort')!;
    const updatedBystander = result.updatedShips.find((s) => s.id === 's_idle')!;

    expect(updatedFragile.currentHp).toBe(1);
    expect(updatedFragile.status).toBe('damaged');

    expect(updatedEscort.currentHp).toBeGreaterThanOrEqual(1);
    expect(updatedEscort.currentHp).toBeLessThan(healthyCorvette.maxHp);
    expect(updatedEscort.status).toBe('damaged');

    // Bystander ship must remain untouched
    expect(updatedBystander).toEqual(bystander);
  });

  it('generates a complete, bounded DiscoveredPlanet on habitable_planet outcomes', () => {
    const corvette = createSpaceship('s_1', 'کاوشگر ستاره‌ای', 'corvette');
    const fleet = createFleet('f_planet', 'ناوگان سیاره‌یاب', 'planet_home', [
      's_1',
    ]);

    const planetSeed = findSeedForDiscovery(
      fleet,
      [corvette],
      'high',
      'habitable_planet',
    );
    const { outcome } = resolveExplorationMission(
      fleet,
      [corvette],
      'high',
      planetSeed,
    );

    expect(outcome.discoveryType).toBe('habitable_planet');
    expect(outcome.discoveredPlanet).toBeDefined();
    expect(outcome.civilizationContact).toBeUndefined();

    const planet = outcome.discoveredPlanet!;
    const profile = EXPLORATION_RISK_PROFILES.high;
    expect(planet.id).toContain('planet_f_planet');
    expect(planet.name.length).toBeGreaterThan(0);
    expect(planet.biome.length).toBeGreaterThan(0);
    expect(planet.distance).toBeGreaterThanOrEqual(profile.distanceRange[0]);
    expect(planet.distance).toBeLessThanOrEqual(profile.distanceRange[1]);
    expect(planet.richness).toBeGreaterThanOrEqual(profile.richnessRange[0]);
    expect(planet.richness).toBeLessThanOrEqual(profile.richnessRange[1]);
    expect(planet.hazardLevel).toBeGreaterThanOrEqual(
      profile.hazardLevelRange[0],
    );
    expect(planet.hazardLevel).toBeLessThanOrEqual(profile.hazardLevelRange[1]);
    expect(planet.colonized).toBe(false);
    expect(outcome.titleFa).toContain(planet.name);
  });

  it('generates valid CivilizationContact entries with disposition and risk-scaled techTier', () => {
    const corvette = createSpaceship('s_1', 'سفیر کیهانی', 'corvette');
    const fleet = createFleet('f_civ', 'هیئت دیپلماتیک', 'planet_home', ['s_1']);

    const civSeed = findSeedForDiscovery(
      fleet,
      [corvette],
      'medium',
      'independent_civilization',
    );
    const { outcome } = resolveExplorationMission(
      fleet,
      [corvette],
      'medium',
      civSeed,
    );

    expect(outcome.discoveryType).toBe('independent_civilization');
    expect(outcome.civilizationContact).toBeDefined();
    expect(outcome.discoveredPlanet).toBeUndefined();

    const contact = outcome.civilizationContact!;
    const profile = EXPLORATION_RISK_PROFILES.medium;
    expect(contact.nameFa.length).toBeGreaterThan(0);
    expect(['friendly', 'neutral', 'hostile']).toContain(contact.disposition);
    expect(contact.techTier).toBeGreaterThanOrEqual(profile.techTierRange[0]);
    expect(contact.techTier).toBeLessThanOrEqual(profile.techTierRange[1]);
    expect(outcome.titleFa).toContain(contact.nameFa);
  });

  it('covers all 5 discovery types deterministically across a range of seeds', () => {
    const corvette = createSpaceship('s_1', 'ناوچه', 'corvette');
    const fleet = createFleet('f_all', 'اکتشاف جامع', 'planet_home', ['s_1']);

    const seen = new Set<DiscoveryType>();
    for (let seed = 1; seed <= 120; seed += 1) {
      const { outcome } = resolveExplorationMission(
        fleet,
        [corvette],
        'medium',
        seed,
      );
      seen.add(outcome.discoveryType);
    }

    expect(seen.has('habitable_planet')).toBe(true);
    expect(seen.has('resource_anomaly')).toBe(true);
    expect(seen.has('ancient_relic')).toBe(true);
    expect(seen.has('independent_civilization')).toBe(true);
    expect(seen.has('cosmic_hazard')).toBe(true);
  });

  it('aggregates discoveries, planets, civilizations, and cumulative rewards in createExplorationLogSummary', () => {
    expect(createExplorationLogSummary([])).toEqual({
      totalDiscoveries: 0,
      planetsFound: 0,
      civilizationsContacted: 0,
      hazardsEncountered: 0,
      ancientRelicsFound: 0,
      resourceAnomaliesFound: 0,
      totalRewards: {
        food: 0,
        materials: 0,
        energy: 0,
        gold: 0,
        knowledge: 0,
      },
      averageHullDamageRatio: 0,
    });

    const corvette = createSpaceship('s_1', 'ناوچه', 'corvette');
    const fleet = createFleet('f_log', 'گزارش‌گیر', 'planet_home', ['s_1']);

    const planetOutcome = resolveExplorationMission(
      fleet,
      [corvette],
      'low',
      findSeedForDiscovery(fleet, [corvette], 'low', 'habitable_planet'),
    ).outcome;
    const civOutcome = resolveExplorationMission(
      fleet,
      [corvette],
      'medium',
      findSeedForDiscovery(
        fleet,
        [corvette],
        'medium',
        'independent_civilization',
      ),
    ).outcome;
    const hazardOutcome = resolveExplorationMission(
      fleet,
      [corvette],
      'high',
      findSeedForDiscovery(fleet, [corvette], 'high', 'cosmic_hazard'),
    ).outcome;
    const relicOutcome = resolveExplorationMission(
      fleet,
      [corvette],
      'low',
      findSeedForDiscovery(fleet, [corvette], 'low', 'ancient_relic'),
    ).outcome;

    const outcomes = [planetOutcome, civOutcome, hazardOutcome, relicOutcome];
    const summary = createExplorationLogSummary(outcomes);

    expect(summary.totalDiscoveries).toBe(4);
    expect(summary.planetsFound).toBe(1);
    expect(summary.civilizationsContacted).toBe(1);
    expect(summary.hazardsEncountered).toBe(1);
    expect(summary.ancientRelicsFound).toBe(1);
    expect(summary.resourceAnomaliesFound).toBe(0);

    expect(summary.totalRewards.food).toBe(
      outcomes.reduce((acc, o) => acc + o.rewards.food, 0),
    );
    expect(summary.totalRewards.materials).toBe(
      outcomes.reduce((acc, o) => acc + o.rewards.materials, 0),
    );
    expect(summary.totalRewards.energy).toBe(
      outcomes.reduce((acc, o) => acc + o.rewards.energy, 0),
    );
    expect(summary.totalRewards.gold).toBe(
      outcomes.reduce((acc, o) => acc + o.rewards.gold, 0),
    );
    expect(summary.totalRewards.knowledge).toBe(
      outcomes.reduce((acc, o) => acc + o.rewards.knowledge, 0),
    );

    const expectedAvgDamage =
      outcomes.reduce((acc, o) => acc + o.hullDamageRatio, 0) / outcomes.length;
    expect(summary.averageHullDamageRatio).toBeCloseTo(expectedAvgDamage, 3);
  });

  it('guards all functions cleanly against NaN, Infinity, negative seeds, and corrupted ship/outcome values', () => {
    const corruptedShip: SpaceshipState = {
      ...createSpaceship('s_bad', 'ناو معیوب', 'corvette'),
      combatPower: Number.NaN,
      armorRating: Number.NEGATIVE_INFINITY,
      maxHp: Number.NaN,
      currentHp: -999,
    };
    const fleet = createFleet('f_bad', 'معیوب', 'planet_home', ['s_bad']);

    const rate = estimateExpeditionSuccessRate(fleet, [corruptedShip], 'high');
    expect(Number.isFinite(rate)).toBe(true);
    expect(rate).toBeGreaterThanOrEqual(EXPLORATION_ENGINE_CONFIG.minSuccessRate);
    expect(rate).toBeLessThanOrEqual(EXPLORATION_ENGINE_CONFIG.maxSuccessRate);

    for (const badSeed of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -42, 0]) {
      const res = resolveExplorationMission(fleet, [corruptedShip], 'extreme', badSeed);
      expect(Number.isFinite(res.successRate)).toBe(true);
      expect(Number.isFinite(res.outcome.hullDamageRatio)).toBe(true);
      expect(res.outcome.hullDamageRatio).toBeGreaterThanOrEqual(0);
      expect(res.outcome.hullDamageRatio).toBeLessThanOrEqual(0.6);

      for (const value of Object.values(res.outcome.rewards)) {
        expect(Number.isFinite(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
      }

      const shipAfter = res.updatedShips[0];
      expect(Number.isFinite(shipAfter.currentHp)).toBe(true);
      expect(shipAfter.currentHp).toBeGreaterThanOrEqual(1);
    }

    const corruptedOutcome: ExplorationOutcome = {
      id: 'bad_1',
      fleetId: 'f_bad',
      sectorRisk: 'low',
      discoveryType: 'resource_anomaly',
      titleFa: 'آزمون',
      summaryFa: 'آزمون',
      rewards: {
        food: Number.NaN,
        materials: -50,
        energy: Number.POSITIVE_INFINITY,
        gold: 10,
        knowledge: -1,
      },
      hullDamageRatio: Number.NaN,
    };

    const summary = createExplorationLogSummary([corruptedOutcome]);
    expect(summary.totalDiscoveries).toBe(1);
    expect(summary.totalRewards).toEqual({
      food: 0,
      materials: 0,
      energy: 0,
      gold: 10,
      knowledge: 0,
    });
    expect(summary.averageHullDamageRatio).toBe(0);
  });
});
