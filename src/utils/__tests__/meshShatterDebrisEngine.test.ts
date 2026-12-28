import { describe, expect, it } from 'vitest';
import {
  createShatterDebrisPool,
  isShatterMaterialKind,
  MAX_SHATTER_DEBRIS,
  resetShatterDebrisPoolInPlace,
  resolveShatterDebrisCapacity,
  setShatterDebrisPoolCapacityInPlace,
  SHATTER_MATERIAL_KINDS,
  SHATTER_MATERIAL_SPECS,
  SHATTER_QUALITY_CAPS,
  spawnShatterBurst,
  stepShatterDebrisPoolInPlace,
  writeShatterDebrisMatricesInPlace,
} from '../meshShatterDebrisEngine';

describe('meshShatterDebrisEngine', () => {
  it('resolves adaptive capacity caps for quality tiers, Auto-Lite, and ultra_cool', () => {
    expect(resolveShatterDebrisCapacity('high', false, 'high_quality')).toBe(140);
    expect(resolveShatterDebrisCapacity('medium', false, 'balanced')).toBe(80);
    expect(resolveShatterDebrisCapacity('low', false, 'balanced')).toBe(40);
    expect(resolveShatterDebrisCapacity('high', true, 'high_quality')).toBe(40);
    expect(resolveShatterDebrisCapacity('high', false, 'ultra_cool')).toBe(40);
    expect(MAX_SHATTER_DEBRIS).toBe(SHATTER_QUALITY_CAPS.high);
  });

  it('validates all 4 material kinds and exposes distinct physical properties', () => {
    expect(SHATTER_MATERIAL_KINDS).toEqual([
      'stone_masonry',
      'wood_timber',
      'crystal_shield',
      'obsidian_boss',
    ]);
    for (const mat of SHATTER_MATERIAL_KINDS) {
      expect(isShatterMaterialKind(mat)).toBe(true);
      const spec = SHATTER_MATERIAL_SPECS[mat];
      expect(spec.gravity).toBeGreaterThan(0);
      expect(spec.restitution).toBeGreaterThan(0);
      expect(spec.restitution).toBeLessThan(1);
    }
    expect(isShatterMaterialKind('invalid_glass')).toBe(false);
    // Stone is heavier and less bouncy than crystal shards
    expect(SHATTER_MATERIAL_SPECS.stone_masonry.gravity).toBeGreaterThan(
      SHATTER_MATERIAL_SPECS.crystal_shield.gravity,
    );
    expect(SHATTER_MATERIAL_SPECS.crystal_shield.restitution).toBeGreaterThan(
      SHATTER_MATERIAL_SPECS.stone_masonry.restitution,
    );
    // Wood spins faster than heavy stone
    expect(SHATTER_MATERIAL_SPECS.wood_timber.spinMax).toBeGreaterThan(
      SHATTER_MATERIAL_SPECS.stone_masonry.spinMax,
    );
  });

  it.each(SHATTER_MATERIAL_KINDS)(
    'simulates gravity, groundY bounce clamp, damping, and TTL expiry for %s',
    (material) => {
      const groundY = 0.25;
      const pool = createShatterDebrisPool({ quality: 'high', seed: 4242 });
      const spawned = spawnShatterBurst(pool, material, 1.5, 1.4, -2.0, {
        groundY,
        intensity: 1.2,
      });
      expect(spawned).toBeGreaterThan(0);
      expect(pool.activeCount).toBe(spawned);

      let sawBounce = false;
      let sawFade = false;

      for (let step = 0; step < 300; step += 1) {
        stepShatterDebrisPoolInPlace(pool, 0.016);
        for (let i = 0; i < pool.capacity; i += 1) {
          if (pool.active[i] !== 1) continue;
          // Must strictly never sink below groundY
          expect(pool.y[i]).toBeGreaterThanOrEqual(groundY);
          expect(Number.isFinite(pool.x[i])).toBe(true);
          expect(Number.isFinite(pool.y[i])).toBe(true);
          expect(Number.isFinite(pool.z[i])).toBe(true);
          expect(Number.isFinite(pool.curScale[i])).toBe(true);
          if (pool.bounces[i] > 0) sawBounce = true;
          if (pool.alpha[i] < 0.95) sawFade = true;
        }
        if (pool.activeCount === 0) break;
      }

      expect(sawBounce).toBe(true);
      expect(sawFade).toBe(true);
      expect(pool.activeCount).toBe(0);
    },
  );

  it('recycles slots via ring buffer without exceeding quality caps and without typed-array reallocation', () => {
    const pool = createShatterDebrisPool({ capacityOverride: MAX_SHATTER_DEBRIS, seed: 99 });
    const origX = pool.x;
    const origActive = pool.active;

    setShatterDebrisPoolCapacityInPlace(pool, SHATTER_QUALITY_CAPS.low);
    expect(pool.capacity).toBe(40);
    expect(pool.x).toBe(origX);
    expect(pool.active).toBe(origActive);

    // Emit way more than capacity 40
    for (let i = 0; i < 6; i += 1) {
      spawnShatterBurst(pool, 'stone_masonry', i, 1.0, 0, {
        countOverride: 15,
        groundY: 0,
      });
    }
    expect(pool.activeCount).toBeLessThanOrEqual(40);
    expect(pool.totalSpawned).toBe(90);
    expect(pool.totalRecycled).toBe(50);

    // Confirm stepping preserves typed array references (zero reallocation)
    stepShatterDebrisPoolInPlace(pool, 0.032);
    expect(pool.x).toBe(origX);
    expect(pool.active).toBe(origActive);

    // Shrinking further deactivates excess slots cleanly
    setShatterDebrisPoolCapacityInPlace(pool, 12);
    expect(pool.capacity).toBe(12);
    expect(pool.activeCount).toBeLessThanOrEqual(12);
  });

  it('emits deterministic results for the same fixed seed', () => {
    const a = createShatterDebrisPool({ quality: 'medium', seed: 1337 });
    const b = createShatterDebrisPool({ quality: 'medium', seed: 1337 });

    spawnShatterBurst(a, 'crystal_shield', 2, 1.2, -1, { intensity: 1.3, groundY: 0.04 });
    spawnShatterBurst(b, 'crystal_shield', 2, 1.2, -1, { intensity: 1.3, groundY: 0.04 });

    for (let i = 0; i < 20; i += 1) {
      stepShatterDebrisPoolInPlace(a, 0.02);
      stepShatterDebrisPoolInPlace(b, 0.02);
    }

    expect(a.activeCount).toBe(b.activeCount);
    expect(Array.from(a.x)).toEqual(Array.from(b.x));
    expect(Array.from(a.y)).toEqual(Array.from(b.y));
    expect(Array.from(a.z)).toEqual(Array.from(b.z));
    expect(Array.from(a.rotX)).toEqual(Array.from(b.rotX));
    expect(Array.from(a.curScale)).toEqual(Array.from(b.curScale));
  });

  it('honors prefersReducedMotion with a single calm stationary marker', () => {
    const pool = createShatterDebrisPool({ quality: 'high', seed: 7 });
    const spawned = spawnShatterBurst(pool, 'obsidian_boss', 0, 2.0, 0, {
      reducedMotion: true,
      groundY: 0.05,
    });
    expect(spawned).toBe(1);
    expect(pool.activeCount).toBe(1);
    expect(pool.vx[0]).toBe(0);
    expect(pool.vy[0]).toBe(0);
    expect(pool.vz[0]).toBe(0);
    expect(pool.spinX[0]).toBe(0);
    expect(pool.spinY[0]).toBe(0);
    expect(pool.spinZ[0]).toBe(0);
    expect(pool.reducedFlag[0]).toBe(1);

    stepShatterDebrisPoolInPlace(pool, 0.12);
    expect(pool.y[0]).toBeCloseTo(0.11, 4);
    expect(pool.alpha[0]).toBeGreaterThan(0);

    stepShatterDebrisPoolInPlace(pool, 0.5);
    expect(pool.activeCount).toBe(0);
  });

  it('writes valid finite TRS matrices and colors directly into typed GPU buffers', () => {
    const pool = createShatterDebrisPool({ quality: 'medium', seed: 2025 });
    spawnShatterBurst(pool, 'wood_timber', 3.0, 1.5, -1.2, { groundY: 0.04 });
    stepShatterDebrisPoolInPlace(pool, 0.05);

    const matrices = new Float32Array(MAX_SHATTER_DEBRIS * 16);
    const colors = new Float32Array(MAX_SHATTER_DEBRIS * 3);
    const written = writeShatterDebrisMatricesInPlace(pool, matrices, colors);

    expect(written).toBe(pool.activeCount);
    expect(written).toBeGreaterThan(0);
    for (let i = 0; i < written; i += 1) {
      const m = i * 16;
      expect(matrices[m + 15]).toBe(1);
      expect(matrices[m + 3]).toBe(0);
      expect(matrices[m + 7]).toBe(0);
      expect(matrices[m + 11]).toBe(0);
      for (let k = 0; k < 16; k += 1) {
        expect(Number.isFinite(matrices[m + k])).toBe(true);
      }
      const c = i * 3;
      expect(colors[c]).toBeGreaterThanOrEqual(0);
      expect(colors[c + 1]).toBeGreaterThanOrEqual(0);
      expect(colors[c + 2]).toBeGreaterThanOrEqual(0);
    }

    resetShatterDebrisPoolInPlace(pool);
    expect(pool.activeCount).toBe(0);
    expect(writeShatterDebrisMatricesInPlace(pool, matrices, colors)).toBe(0);
  });

  it('safely guards against NaN, Infinity, negative dt, and invalid material values', () => {
    const pool = createShatterDebrisPool({ quality: 'medium', seed: Number.NaN });
    const count = spawnShatterBurst(
      pool,
      'unknown_mat' as 'stone_masonry',
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      {
        intensity: Number.NaN,
        groundY: Number.NaN,
      },
    );
    expect(count).toBeGreaterThan(0);
    expect(stepShatterDebrisPoolInPlace(pool, Number.NaN)).toBe(count);
    expect(stepShatterDebrisPoolInPlace(pool, Number.POSITIVE_INFINITY)).toBe(count);
    expect(stepShatterDebrisPoolInPlace(pool, -0.5)).toBe(count);
    expect(stepShatterDebrisPoolInPlace(pool, 0)).toBe(count);

    for (let i = 0; i < count; i += 1) {
      expect(Number.isFinite(pool.x[i])).toBe(true);
      expect(Number.isFinite(pool.y[i])).toBe(true);
      expect(Number.isFinite(pool.z[i])).toBe(true);
      expect(Number.isFinite(pool.vx[i])).toBe(true);
      expect(Number.isFinite(pool.vy[i])).toBe(true);
      expect(Number.isFinite(pool.vz[i])).toBe(true);
    }

    // Extreme dt spike expires particles safely instead of exploding coordinates
    expect(stepShatterDebrisPoolInPlace(pool, 999)).toBe(0);
  });
});
