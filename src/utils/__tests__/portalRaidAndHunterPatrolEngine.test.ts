import { describe, expect, it } from 'vitest';
import {
  ANTI_SOFTLOCK_ENERGY_FLOOR,
  ANTI_SOFTLOCK_POPULATION_FLOOR,
  ANTI_SOFTLOCK_STABILITY_FLOOR,
  createHunterPatrolPool,
  DEFAULT_GATE_RAID_INTERVAL_SEC,
  evaluatePeriodicGateRaid,
  resolveGateRaidDefense,
  stepPatrollingHuntersInPlace,
} from '../portalRaidAndHunterPatrolEngine';

describe('portalRaidAndHunterPatrolEngine — periodic gate raids & barracks defense', () => {
  it('stays 100% calm at Lv.1 regardless of elapsed time or risky streak', () => {
    const decision = evaluatePeriodicGateRaid({
      playerLevel: 1,
      barracksCount: 0,
      elapsedSec: 9999,
      lastRaidElapsedSec: 0,
      activeRaidersCount: 0,
      riskyStreak: 6,
    });
    expect(decision.shouldSpawn).toBe(false);
    expect(decision.spawnCount).toBe(0);
    expect(decision.reason).toBe('level_1_calm');
  });

  it('spawns small waves at Lv.2+ after cooldown, respects cap, and speeds up on high riskyStreak', () => {
    const cooldown = evaluatePeriodicGateRaid({
      playerLevel: 2,
      barracksCount: 0,
      elapsedSec: 40,
      lastRaidElapsedSec: 0,
      raidIntervalSec: DEFAULT_GATE_RAID_INTERVAL_SEC,
      activeRaidersCount: 0,
    });
    expect(cooldown.shouldSpawn).toBe(false);
    expect(cooldown.reason).toBe('cooldown_active');

    const lv2Wave = evaluatePeriodicGateRaid({
      playerLevel: 2,
      barracksCount: 0,
      elapsedSec: DEFAULT_GATE_RAID_INTERVAL_SEC + 5,
      lastRaidElapsedSec: 0,
      raidIntervalSec: DEFAULT_GATE_RAID_INTERVAL_SEC,
      activeRaidersCount: 0,
      maxRaiders: 6,
    });
    expect(lv2Wave.shouldSpawn).toBe(true);
    expect(lv2Wave.spawnCount).toBe(2);
    expect(lv2Wave.reason).toBe('spawn_wave');

    // High riskyStreak shortens interval and boosts wave size up to 3
    const riskyWave = evaluatePeriodicGateRaid({
      playerLevel: 2,
      barracksCount: 0,
      elapsedSec: 90,
      lastRaidElapsedSec: 0,
      raidIntervalSec: DEFAULT_GATE_RAID_INTERVAL_SEC,
      activeRaidersCount: 0,
      maxRaiders: 6,
      riskyStreak: 4,
    });
    expect(riskyWave.shouldSpawn).toBe(true);
    expect(riskyWave.spawnCount).toBe(3);
    expect(riskyWave.nextIntervalSec).toBeLessThan(lv2Wave.nextIntervalSec);

    // Active cap stops additional spawning
    const capped = evaluatePeriodicGateRaid({
      playerLevel: 5,
      barracksCount: 1,
      elapsedSec: 500,
      lastRaidElapsedSec: 0,
      activeRaidersCount: 6,
      maxRaiders: 6,
    });
    expect(capped.shouldSpawn).toBe(false);
    expect(capped.reason).toBe('max_raiders_reached');

    // Near cap clamps spawnCount cleanly
    const partial = evaluatePeriodicGateRaid({
      playerLevel: 5,
      barracksCount: 1,
      elapsedSec: 500,
      lastRaidElapsedSec: 0,
      activeRaidersCount: 5,
      maxRaiders: 6,
    });
    expect(partial.shouldSpawn).toBe(true);
    expect(partial.spawnCount).toBe(1);
  });

  it('repels raids with a small reward when barracks exists, and deals bounded loss without barracks', () => {
    const defended = resolveGateRaidDefense({
      playerLevel: 3,
      barracksCount: 1,
      activeSoldiersCount: 12,
      monsterCount: 2,
      monsterPower: 40,
      currentEnergy: 60,
      currentPopulation: 40,
      currentStability: 70,
    });
    expect(defended.repelled).toBe(true);
    expect(defended.goldReward).toBeGreaterThan(0);
    expect(defended.xpReward).toBeGreaterThan(0);
    expect(defended.energyLoss).toBe(0);
    expect(defended.populationLoss).toBe(0);
    expect(defended.stabilityDelta).toBe(1);
    expect(defended.summaryFa).toContain('دفع کردند');

    const undefended = resolveGateRaidDefense({
      playerLevel: 3,
      barracksCount: 0,
      monsterCount: 3,
      monsterPower: 50,
      currentEnergy: 60,
      currentPopulation: 40,
      currentStability: 70,
    });
    expect(undefended.repelled).toBe(false);
    expect(undefended.goldReward).toBe(0);
    expect(undefended.energyLoss).toBeGreaterThan(0);
    expect(undefended.populationLoss).toBeGreaterThan(0);
    expect(undefended.stabilityDelta).toBeLessThan(0);
    expect(undefended.summaryFa).toContain('نبود سربازخانه');

    // Anti-Soft-Lock floors must hold even at fragile reserves
    const fragile = resolveGateRaidDefense({
      playerLevel: 4,
      barracksCount: 0,
      monsterCount: 6,
      monsterPower: 90,
      currentEnergy: 11,
      currentPopulation: 10,
      currentStability: 16,
    });
    expect(fragile.nextEnergy).toBeGreaterThanOrEqual(ANTI_SOFTLOCK_ENERGY_FLOOR);
    expect(fragile.nextPopulation).toBeGreaterThanOrEqual(ANTI_SOFTLOCK_POPULATION_FLOOR);
    expect(fragile.nextStability).toBeGreaterThanOrEqual(ANTI_SOFTLOCK_STABILITY_FLOOR);
  });

  it('handles non-finite inputs safely across raid decisions and defense resolution', () => {
    const decision = evaluatePeriodicGateRaid({
      playerLevel: Number.NaN,
      barracksCount: Number.NEGATIVE_INFINITY,
      elapsedSec: Number.POSITIVE_INFINITY,
      lastRaidElapsedSec: Number.NaN,
      raidIntervalSec: Number.NaN,
      activeRaidersCount: Number.NaN,
      maxRaiders: Number.NaN,
      riskyStreak: Number.POSITIVE_INFINITY,
    });
    expect(decision.shouldSpawn).toBe(false);
    expect(Number.isFinite(decision.nextIntervalSec)).toBe(true);

    const outcome = resolveGateRaidDefense({
      playerLevel: Number.NaN,
      barracksCount: Number.NaN,
      monsterCount: Number.NaN,
      monsterPower: Number.POSITIVE_INFINITY,
      currentEnergy: Number.NaN,
      currentPopulation: Number.NaN,
      currentStability: Number.NaN,
    });
    expect(Number.isFinite(outcome.nextEnergy)).toBe(true);
    expect(Number.isFinite(outcome.nextPopulation)).toBe(true);
    expect(Number.isFinite(outcome.nextStability)).toBe(true);
    expect(Number.isFinite(outcome.goldReward)).toBe(true);
  });
});

describe('portalRaidAndHunterPatrolEngine — Zero-Allocation patrolling hunters', () => {
  it('creates a bounded hunter pool, patrols in-place, and intercepts nearby raid monsters', () => {
    const pool = createHunterPatrolPool(4, 0, 500, 0, -200);
    expect(pool).toHaveLength(4);
    const firstRef = pool[0];
    const startX = firstRef.x;
    const startZ = firstRef.z;

    // Peaceful patrol orbits smoothly with no monster engaged
    stepPatrollingHuntersInPlace(pool, 0.05, 1.0, []);
    expect(pool[0]).toBe(firstRef); // in-place mutation, zero reallocation
    expect(pool[0].engagedIndex).toBe(-1);
    expect(Math.hypot(pool[0].x - startX, pool[0].z - startZ)).toBeGreaterThan(0);

    // Nearby raid monster pulls hunter toward intercept
    const nearbyMonster = { x: pool[0].x + 40, z: pool[0].z };
    const distBefore = Math.hypot(nearbyMonster.x - pool[0].x, nearbyMonster.z - pool[0].z);
    stepPatrollingHuntersInPlace(pool, 0.05, 1.05, [nearbyMonster]);
    expect(pool[0].engagedIndex).toBe(0);
    const distAfter = Math.hypot(nearbyMonster.x - pool[0].x, nearbyMonster.z - pool[0].z);
    expect(distAfter).toBeLessThan(distBefore);

    // Non-finite monster coordinates never corrupt hunter state
    stepPatrollingHuntersInPlace(pool, Number.NaN, Number.POSITIVE_INFINITY, [
      { x: Number.NaN, z: Number.NEGATIVE_INFINITY },
    ]);
    for (const h of pool) {
      expect(Number.isFinite(h.x)).toBe(true);
      expect(Number.isFinite(h.z)).toBe(true);
      expect(Number.isFinite(h.yaw)).toBe(true);
      expect(Number.isFinite(h.bobOffset)).toBe(true);
    }
  });
});
