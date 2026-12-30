import { describe, expect, it } from 'vitest';
import {
  COMBAT_VFX_BURST_KINDS,
  COMBAT_VFX_QUALITY_CAPS,
  createCombatVfxPool,
  isCombatVfxBurstKind,
  MAX_COMBAT_VFX_PARTICLES,
  resetCombatVfxPoolInPlace,
  resolveCombatVfxCapacity,
  setCombatVfxPoolCapacityInPlace,
  spawnVfxBurst,
  stepCombatVfxPoolInPlace,
  VFX_SHAPE_RING,
  VFX_SHAPE_SPARK,
} from '../combatVfxPoolEngine';
import {
  BOSS_ENRAGE_HP_THRESHOLD,
  createDungeonBossBlackboard,
  evaluateDungeonBossBehaviorInPlace,
} from '../takvinAi/takvinTacticalBehaviorTree';

describe('combatVfxPoolEngine (Wave 4 — Ring-Buffer Combat VFX Pool)', () => {
  it('resolves exact particle caps for low, medium, high, Auto-Lite, and ultra_cool', () => {
    expect(COMBAT_VFX_QUALITY_CAPS.low).toBe(55);
    expect(COMBAT_VFX_QUALITY_CAPS.medium).toBe(110);
    expect(COMBAT_VFX_QUALITY_CAPS.high).toBe(180);

    expect(resolveCombatVfxCapacity('low')).toBe(55);
    expect(resolveCombatVfxCapacity('medium')).toBe(110);
    expect(resolveCombatVfxCapacity('high')).toBe(180);
    expect(resolveCombatVfxCapacity('high', true)).toBe(55); // Auto-Lite overrides to low cap
    expect(resolveCombatVfxCapacity('high', false, 'ultra_cool')).toBe(55);
    expect(resolveCombatVfxCapacity(undefined)).toBe(110);
  });

  it('recycles via Ring Buffer and never exceeds capacity across all 3 quality tiers', () => {
    const tiers = [
      { quality: 'low' as const, cap: 55 },
      { quality: 'medium' as const, cap: 110 },
      { quality: 'high' as const, cap: 180 },
    ];

    for (const tier of tiers) {
      const pool = createCombatVfxPool({ quality: tier.quality, seed: 42 });
      expect(pool.capacity).toBe(tier.cap);

      for (let i = 0; i < 40; i += 1) {
        const kind = COMBAT_VFX_BURST_KINDS[i % COMBAT_VFX_BURST_KINDS.length];
        spawnVfxBurst(pool, kind, i * 0.1, 1.0, -i * 0.05, { intensity: 1.25 });
        expect(pool.activeCount).toBeLessThanOrEqual(tier.cap);
        expect(pool.activeSparkCount + pool.activeRingCount).toBe(pool.activeCount);
        expect(pool.writeCursor).toBeGreaterThanOrEqual(0);
        expect(pool.writeCursor).toBeLessThan(tier.cap);
      }

      expect(pool.activeCount).toBe(tier.cap);
      expect(pool.totalRecycled).toBeGreaterThan(0);
      expect(pool.totalSpawned).toBeGreaterThan(tier.cap);
    }
  });

  it('supports all 5 distinct VFX patterns with valid guards and readable palettes', () => {
    expect(COMBAT_VFX_BURST_KINDS).toEqual([
      'hit_spark',
      'crit_burst',
      'arcane_fire',
      'boss_rage',
      'heal_shield',
    ]);
    expect(isCombatVfxBurstKind('boss_rage')).toBe(true);
    expect(isCombatVfxBurstKind('invalid_kind')).toBe(false);

    const dominantColors = new Set<string>();
    for (const kind of COMBAT_VFX_BURST_KINDS) {
      const pool = createCombatVfxPool({ quality: 'high', seed: 101 });
      const written = spawnVfxBurst(pool, kind, 1, 2, 3, { intensity: 1 });
      expect(written).toBeGreaterThan(0);
      expect(pool.activeCount).toBe(written);

      // Capture signature of first active particle
      const signature = `${pool.r[0].toFixed(2)},${pool.g[0].toFixed(2)},${pool.b[0].toFixed(2)}`;
      dominantColors.add(signature);

      if (kind === 'hit_spark') {
        expect(pool.activeRingCount).toBe(0);
        expect(pool.activeSparkCount).toBe(written);
      } else {
        expect(pool.activeRingCount).toBe(1);
        expect(pool.activeSparkCount).toBe(written - 1);
      }
    }

    expect(dominantColors.size).toBe(5);
  });

  it('steps in-place with zero buffer reallocation and expires particles cleanly after ttl', () => {
    const pool = createCombatVfxPool({ quality: 'medium', seed: 7 });
    const refs = {
      active: pool.active,
      x: pool.x,
      y: pool.y,
      z: pool.z,
      vx: pool.vx,
      vy: pool.vy,
      vz: pool.vz,
      age: pool.age,
      ttl: pool.ttl,
      curScale: pool.curScale,
      alpha: pool.alpha,
    };

    spawnVfxBurst(pool, 'crit_burst', 0, 1.5, 0, { intensity: 1.2 });
    const initialCount = pool.activeCount;
    expect(initialCount).toBeGreaterThan(0);

    // Step in small increments
    for (let f = 0; f < 10; f += 1) {
      stepCombatVfxPoolInPlace(pool, 0.016);
    }

    // Typed array references must remain strictly identical (zero reallocation)
    expect(pool.active).toBe(refs.active);
    expect(pool.x).toBe(refs.x);
    expect(pool.y).toBe(refs.y);
    expect(pool.z).toBe(refs.z);
    expect(pool.vx).toBe(refs.vx);
    expect(pool.vy).toBe(refs.vy);
    expect(pool.vz).toBe(refs.vz);
    expect(pool.age).toBe(refs.age);
    expect(pool.ttl).toBe(refs.ttl);
    expect(pool.curScale).toBe(refs.curScale);
    expect(pool.alpha).toBe(refs.alpha);

    // Advance well past maximum TTL so every particle expires cleanly
    const remaining = stepCombatVfxPoolInPlace(pool, 2.0);
    expect(remaining).toBe(0);
    expect(pool.activeCount).toBe(0);
    expect(pool.activeSparkCount).toBe(0);
    expect(pool.activeRingCount).toBe(0);

    for (let i = 0; i < pool.capacity; i += 1) {
      expect(pool.active[i]).toBe(0);
      expect(pool.alpha[i]).toBe(0);
      expect(pool.curScale[i]).toBe(0);
    }
  });

  it('respects prefersReducedMotion by emitting a single calm stationary pulse ring', () => {
    const pool = createCombatVfxPool({ quality: 'high', seed: 99 });
    const written = spawnVfxBurst(pool, 'boss_rage', 2, 1, -3, {
      intensity: 1.8,
      reducedMotion: true,
    });

    expect(written).toBe(1);
    expect(pool.activeCount).toBe(1);
    expect(pool.activeRingCount).toBe(1);
    expect(pool.activeSparkCount).toBe(0);
    expect(pool.shape[0]).toBe(VFX_SHAPE_RING);
    expect(pool.reducedFlag[0]).toBe(1);
    expect(pool.vx[0]).toBe(0);
    expect(pool.vy[0]).toBe(0);
    expect(pool.vz[0]).toBe(0);
    expect(pool.spinX[0]).toBe(0);
    expect(pool.spinY[0]).toBe(0);
    expect(pool.spinZ[0]).toBe(0);
    expect(pool.ttl[0]).toBeLessThanOrEqual(0.35);

    // Halfway through pulse it stays strictly stationary
    stepCombatVfxPoolInPlace(pool, 0.14);
    expect(pool.x[0]).toBeCloseTo(2, 5);
    expect(pool.y[0]).toBeCloseTo(1, 5);
    expect(pool.z[0]).toBeCloseTo(-3, 5);
    expect(pool.alpha[0]).toBeGreaterThan(0);
    expect(pool.alpha[0]).toBeLessThanOrEqual(0.5);

    // Expires quickly
    stepCombatVfxPoolInPlace(pool, 0.2);
    expect(pool.activeCount).toBe(0);
  });

  it('sanitizes NaN, Infinity, -Infinity, and negative inputs safely', () => {
    const pool = createCombatVfxPool({
      capacityOverride: Number.NaN,
      seed: Number.POSITIVE_INFINITY,
    });
    expect(pool.capacity).toBe(110);

    const written = spawnVfxBurst(
      pool,
      'arcane_fire',
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      { intensity: Number.NaN, countOverride: Number.POSITIVE_INFINITY },
    );
    expect(written).toBeGreaterThan(0);

    for (let i = 0; i < pool.capacity; i += 1) {
      if (pool.active[i] !== 1) continue;
      expect(Number.isFinite(pool.x[i])).toBe(true);
      expect(Number.isFinite(pool.y[i])).toBe(true);
      expect(Number.isFinite(pool.z[i])).toBe(true);
      expect(Number.isFinite(pool.vx[i])).toBe(true);
      expect(Number.isFinite(pool.vy[i])).toBe(true);
      expect(Number.isFinite(pool.vz[i])).toBe(true);
      expect(Number.isFinite(pool.curScale[i])).toBe(true);
      expect(Number.isFinite(pool.alpha[i])).toBe(true);
    }

    const beforeCount = pool.activeCount;
    expect(stepCombatVfxPoolInPlace(pool, Number.NaN)).toBe(beforeCount);
    expect(stepCombatVfxPoolInPlace(pool, Number.POSITIVE_INFINITY)).toBe(beforeCount);
    expect(stepCombatVfxPoolInPlace(pool, Number.NEGATIVE_INFINITY)).toBe(beforeCount);
    expect(stepCombatVfxPoolInPlace(pool, -0.5)).toBe(beforeCount);
    expect(stepCombatVfxPoolInPlace(pool, 0)).toBe(beforeCount);
  });

  it('produces identical deterministic bursts for identical seeds', () => {
    const poolA = createCombatVfxPool({ quality: 'high', seed: 123456 });
    const poolB = createCombatVfxPool({ quality: 'high', seed: 123456 });

    spawnVfxBurst(poolA, 'hit_spark', 1, 2, 3, { intensity: 1.1 });
    spawnVfxBurst(poolB, 'hit_spark', 1, 2, 3, { intensity: 1.1 });

    expect(poolA.activeCount).toBe(poolB.activeCount);
    expect(Array.from(poolA.x)).toEqual(Array.from(poolB.x));
    expect(Array.from(poolA.vy)).toEqual(Array.from(poolB.vy));
    expect(Array.from(poolA.ttl)).toEqual(Array.from(poolB.ttl));
    expect(poolA.shape[0]).toBe(VFX_SHAPE_SPARK);
  });

  it('supports runtime capacity downscaling and clean reset without leaking slots', () => {
    const pool = createCombatVfxPool({ capacityOverride: MAX_COMBAT_VFX_PARTICLES, seed: 55 });
    for (let i = 0; i < 12; i += 1) {
      spawnVfxBurst(pool, 'boss_rage', 0, 1, 0, { intensity: 1.2 });
    }
    expect(pool.activeCount).toBe(MAX_COMBAT_VFX_PARTICLES);

    const nextCap = setCombatVfxPoolCapacityInPlace(pool, resolveCombatVfxCapacity('low'));
    expect(nextCap).toBe(55);
    expect(pool.activeCount).toBeLessThanOrEqual(55);
    expect(pool.writeCursor).toBeLessThan(55);

    resetCombatVfxPoolInPlace(pool);
    expect(pool.activeCount).toBe(0);
    expect(pool.activeSparkCount).toBe(0);
    expect(pool.activeRingCount).toBe(0);
    expect(pool.writeCursor).toBe(0);
  });

  it('pairs cleanly with takvinTacticalBehaviorTree boss enrage threshold (< 35% HP)', () => {
    const bb = createDungeonBossBlackboard();
    bb.hpRatio = BOSS_ENRAGE_HP_THRESHOLD - 0.05;
    bb.frontlineCount = 2;
    bb.frontlineHpRatio = 0.8;
    evaluateDungeonBossBehaviorInPlace(bb);
    expect(bb.isEnraged).toBe(true);

    const pool = createCombatVfxPool({ quality: 'medium', seed: 31 });
    if (bb.isEnraged) {
      spawnVfxBurst(pool, 'boss_rage', 0, 0.75, -10.8, { intensity: 1.5 });
    }
    expect(pool.activeRingCount).toBe(1);
    expect(pool.activeSparkCount).toBeGreaterThan(0);
  });
});
