import { describe, expect, it } from 'vitest';
import {
  COMBAT_VFX_KINDS,
  createCombatVfxPool,
  isCombatVfxKind,
  resetCombatVfxPoolInPlace,
  resolveAnimVfxSyncCue,
  resolveVfxThermalPoolPolicy,
  shouldFireSyncedVfxCue,
  spawnCombatVfxInPlace,
  stepCombatVfxPoolInPlace,
  type CombatVfxKind,
  type PooledCombatVfxSlot,
} from '../combatVfxSyncPoolEngine';
import type { ThermalPresetId } from '../thermalPerformanceEngine';
import type { UnitAnimState } from '../raceAnimationControllerEngine';

describe('combatVfxSyncPoolEngine (Phase 27 — Combat VFX & Animation Sync Pool)', () => {
  describe('resolveVfxThermalPoolPolicy', () => {
    it('scales budgets strictly from ultra_cool < balanced < high_quality and disables secondary sparks on ultra_cool', () => {
      const ultra = resolveVfxThermalPoolPolicy('ultra_cool');
      const balanced = resolveVfxThermalPoolPolicy('balanced');
      const high = resolveVfxThermalPoolPolicy('high_quality');

      expect(ultra).toEqual({
        maxActiveVfx: 12,
        maxParticlesPerBurst: 4,
        enableSecondarySparks: false,
        durationScale: 0.85,
      });
      expect(balanced).toEqual({
        maxActiveVfx: 24,
        maxParticlesPerBurst: 8,
        enableSecondarySparks: true,
        durationScale: 1.0,
      });
      expect(high).toEqual({
        maxActiveVfx: 48,
        maxParticlesPerBurst: 14,
        enableSecondarySparks: true,
        durationScale: 1.0,
      });

      expect(ultra.maxActiveVfx).toBeLessThan(balanced.maxActiveVfx);
      expect(balanced.maxActiveVfx).toBeLessThan(high.maxActiveVfx);
      expect(ultra.maxParticlesPerBurst).toBeLessThan(balanced.maxParticlesPerBurst);
      expect(balanced.maxParticlesPerBurst).toBeLessThan(high.maxParticlesPerBurst);
      expect(ultra.enableSecondarySparks).toBe(false);
      expect(balanced.enableSecondarySparks).toBe(true);
      expect(high.enableSecondarySparks).toBe(true);
    });

    it('falls back safely to balanced for undefined or unrecognized presets', () => {
      const balanced = resolveVfxThermalPoolPolicy('balanced');
      expect(resolveVfxThermalPoolPolicy(undefined)).toEqual(balanced);
      expect(resolveVfxThermalPoolPolicy('invalid_preset' as ThermalPresetId)).toEqual(balanced);
    });
  });

  describe('resolveAnimVfxSyncCue & shouldFireSyncedVfxCue', () => {
    it('maps attack to 0.42 (default melee_hit + kindOverride) and celebrate to 0.15 (level_up)', () => {
      const attackDefault = resolveAnimVfxSyncCue('attack');
      expect(attackDefault).not.toBeNull();
      expect(attackDefault?.triggerAtNormalizedTime).toBe(0.42);
      expect(attackDefault?.vfxKind).toBe('melee_hit');
      expect(attackDefault?.defaultDurationMs).toBeGreaterThan(0);
      expect(attackDefault?.defaultColorHex).toMatch(/^#[0-9a-fA-F]{6}$/);

      const attackMagic = resolveAnimVfxSyncCue('attack', 'magic_cast');
      expect(attackMagic?.triggerAtNormalizedTime).toBe(0.42);
      expect(attackMagic?.vfxKind).toBe('magic_cast');

      const attackCrit = resolveAnimVfxSyncCue('attack', 'crit_slash');
      expect(attackCrit?.triggerAtNormalizedTime).toBe(0.42);
      expect(attackCrit?.vfxKind).toBe('crit_slash');

      const celebrateCue = resolveAnimVfxSyncCue('celebrate');
      expect(celebrateCue?.triggerAtNormalizedTime).toBe(0.15);
      expect(celebrateCue?.vfxKind).toBe('level_up');
    });

    it('returns null for idle and walk unless a valid kindOverride is explicitly provided', () => {
      expect(resolveAnimVfxSyncCue('idle')).toBeNull();
      expect(resolveAnimVfxSyncCue('walk')).toBeNull();
      expect(resolveAnimVfxSyncCue('unknown' as UnitAnimState)).toBeNull();

      const walkHeal = resolveAnimVfxSyncCue('walk', 'heal_pulse');
      expect(walkHeal).not.toBeNull();
      expect(walkHeal?.vfxKind).toBe('heal_pulse');

      const idleShield = resolveAnimVfxSyncCue('idle', 'shield_block');
      expect(idleShield).not.toBeNull();
      expect(idleShield?.vfxKind).toBe('shield_block');

      // Invalid kindOverride on idle still produces null
      expect(resolveAnimVfxSyncCue('idle', 'bogus_vfx' as CombatVfxKind)).toBeNull();
    });

    it('fires strictly once per animation cycle at trigger crossing, supports loop wrap-around, and rejects non-finite timestamps', () => {
      const attackCue = resolveAnimVfxSyncCue('attack');
      const celebrateCue = resolveAnimVfxSyncCue('celebrate');

      // Forward progression across 0.42
      expect(shouldFireSyncedVfxCue(0.30, 0.41, attackCue)).toBe(false);
      expect(shouldFireSyncedVfxCue(0.38, 0.42, attackCue)).toBe(true);
      expect(shouldFireSyncedVfxCue(0.42, 0.55, attackCue)).toBe(false);
      expect(shouldFireSyncedVfxCue(0.55, 0.90, attackCue)).toBe(false);

      // Wrap-around across cycle boundary (0.92 -> 0.18 crosses 0.15)
      expect(shouldFireSyncedVfxCue(0.92, 0.18, celebrateCue)).toBe(true);
      expect(shouldFireSyncedVfxCue(0.92, 0.10, celebrateCue)).toBe(false);
      expect(shouldFireSyncedVfxCue(0.10, 0.16, celebrateCue)).toBe(true);

      // Wrap-around crossing late trigger (0.35 -> 0.10 wraps past 0.42)
      expect(shouldFireSyncedVfxCue(0.35, 0.10, attackCue)).toBe(true);
      // Wrap-around that did not reach 0.42 yet (0.85 -> 0.25)
      expect(shouldFireSyncedVfxCue(0.85, 0.25, attackCue)).toBe(false);

      // Unwrapped multi-frame jump >= 1 cycle fires cleanly
      expect(shouldFireSyncedVfxCue(0.1, 1.15, attackCue)).toBe(true);

      // Zero delta or null cue never fires
      expect(shouldFireSyncedVfxCue(0.42, 0.42, attackCue)).toBe(false);
      expect(shouldFireSyncedVfxCue(0.30, 0.50, null)).toBe(false);

      // Non-finite or negative timestamps safely return false
      expect(shouldFireSyncedVfxCue(Number.NaN, 0.5, attackCue)).toBe(false);
      expect(shouldFireSyncedVfxCue(0.3, Number.NaN, attackCue)).toBe(false);
      expect(shouldFireSyncedVfxCue(Number.POSITIVE_INFINITY, 0.5, attackCue)).toBe(false);
      expect(shouldFireSyncedVfxCue(0.3, Number.NEGATIVE_INFINITY, attackCue)).toBe(false);
      expect(shouldFireSyncedVfxCue(-0.1, 0.5, attackCue)).toBe(false);
      expect(shouldFireSyncedVfxCue(0.3, -0.5, attackCue)).toBe(false);
    });
  });

  describe('createCombatVfxPool, spawnCombatVfxInPlace, stepCombatVfxPoolInPlace & resetCombatVfxPoolInPlace', () => {
    it('clamps pool capacity into [4, 64] with default 24 and pre-allocates inactive slots', () => {
      const defaultPool = createCombatVfxPool();
      expect(defaultPool.capacity).toBe(24);
      expect(defaultPool.slots).toHaveLength(24);
      expect(defaultPool.activeCount).toBe(0);
      expect(defaultPool.slots.every((s) => s.active === false)).toBe(true);

      const minPool = createCombatVfxPool(1);
      expect(minPool.capacity).toBe(4);
      expect(minPool.slots).toHaveLength(4);

      const maxPool = createCombatVfxPool(999);
      expect(maxPool.capacity).toBe(64);
      expect(maxPool.slots).toHaveLength(64);

      const nanPool = createCombatVfxPool(Number.NaN);
      expect(nanPool.capacity).toBe(24);
      expect(nanPool.slots).toHaveLength(24);
    });

    it('operates strictly in-place reusing exact slot object references and applies thermal durationScale', () => {
      const pool = createCombatVfxPool(8);
      const initialSlotRefs: PooledCombatVfxSlot[] = [...pool.slots];

      const spawned = spawnCombatVfxInPlace(pool, {
        kind: 'magic_cast',
        x: 2.5,
        y: 1.0,
        z: -1.5,
        durationMs: 400,
        intensity: 1.5,
        colorHex: '#a855f7',
        presetId: 'ultra_cool',
      });

      expect(spawned).toBe(initialSlotRefs[0]);
      expect(pool.slots[0]).toBe(initialSlotRefs[0]);
      expect(pool.activeCount).toBe(1);
      expect(pool.totalSpawned).toBe(1);
      expect(pool.totalRecycled).toBe(0);
      expect(spawned?.active).toBe(true);
      expect(spawned?.kind).toBe('magic_cast');
      expect(spawned?.durationMs).toBe(Math.round(400 * 0.85)); // ultra_cool durationScale 0.85
      expect(spawned?.colorHex).toBe('#a855f7');
      expect(spawned?.scale).toBe(1.5);
      expect(spawned?.progress).toBe(0);
    });

    it('enforces thermal cap (12 on ultra_cool even when pool capacity is 32) and recycles the oldest active slot', () => {
      const pool = createCombatVfxPool(32);
      const originalRefs = [...pool.slots];

      for (let i = 0; i < 12; i += 1) {
        const slot = spawnCombatVfxInPlace(pool, {
          kind: 'melee_hit',
          x: i,
          y: 1,
          z: 0,
          durationMs: 1000,
          presetId: 'ultra_cool',
        });
        expect(slot).not.toBeNull();
        // Advance slightly between spawns so slot[0] is strictly oldest (highest elapsedMs)
        stepCombatVfxPoolInPlace(pool, 10);
      }

      expect(pool.activeCount).toBe(12);
      expect(pool.totalSpawned).toBe(12);
      expect(pool.totalRecycled).toBe(0);

      // 13th spawn under ultra_cool must recycle oldest active slot (slot[0]) in-place
      const recycledSlot = spawnCombatVfxInPlace(pool, {
        kind: 'crit_slash',
        x: 99,
        y: 2,
        z: -3,
        durationMs: 1000,
        presetId: 'ultra_cool',
      });

      expect(recycledSlot).toBe(originalRefs[0]);
      expect(pool.activeCount).toBe(12);
      expect(pool.totalSpawned).toBe(13);
      expect(pool.totalRecycled).toBe(1);
      expect(recycledSlot?.kind).toBe('crit_slash');
      expect(recycledSlot?.x).toBe(99);
      expect(recycledSlot?.elapsedMs).toBe(0);

      // Every slot pointer inside pool.slots remains identical (zero allocations)
      for (let i = 0; i < pool.slots.length; i += 1) {
        expect(pool.slots[i]).toBe(originalRefs[i]);
      }
    });

    it('advances progress cleanly, expires slots after durationMs, ignores non-positive/NaN deltaMs, and resets cleanly', () => {
      const pool = createCombatVfxPool(6);
      const slot = spawnCombatVfxInPlace(pool, {
        kind: 'level_up',
        x: 1,
        y: 2,
        z: 3,
        durationMs: 500,
        presetId: 'balanced',
      });
      expect(slot).not.toBeNull();

      // Non-finite or non-positive delta steps are safely ignored
      expect(stepCombatVfxPoolInPlace(pool, Number.NaN)).toBe(1);
      expect(stepCombatVfxPoolInPlace(pool, -100)).toBe(1);
      expect(stepCombatVfxPoolInPlace(pool, 0)).toBe(1);
      expect(slot?.elapsedMs).toBe(0);

      // Halfway step
      expect(stepCombatVfxPoolInPlace(pool, 250)).toBe(1);
      expect(slot?.active).toBe(true);
      expect(slot?.progress).toBeCloseTo(0.5, 5);

      // Expiration step
      expect(stepCombatVfxPoolInPlace(pool, 250)).toBe(0);
      expect(slot?.active).toBe(false);
      expect(slot?.progress).toBe(1);
      expect(pool.activeCount).toBe(0);

      // Spawn two more and reset
      spawnCombatVfxInPlace(pool, { kind: 'shield_block', x: 0, y: 0, z: 0 });
      spawnCombatVfxInPlace(pool, { kind: 'heal_pulse', x: 1, y: 0, z: 0 });
      expect(pool.activeCount).toBe(2);

      resetCombatVfxPoolInPlace(pool);
      expect(pool.activeCount).toBe(0);
      expect(pool.slots.every((s) => s.active === false && s.elapsedMs === 0 && s.progress === 0)).toBe(
        true,
      );
    });

    it('sanitizes NaN, Infinity, negative durations/intensities, and invalid colors/kinds safely', () => {
      const pool = createCombatVfxPool(4);
      const slot = spawnCombatVfxInPlace(pool, {
        kind: 'unknown_kind' as CombatVfxKind,
        x: Number.NaN,
        y: Number.POSITIVE_INFINITY,
        z: Number.NEGATIVE_INFINITY,
        durationMs: -50,
        intensity: Number.NaN,
        colorHex: 'not-a-hex',
        presetId: 'balanced',
      });

      expect(slot).not.toBeNull();
      expect(slot?.kind).toBe('melee_hit');
      expect(Number.isFinite(slot?.x)).toBe(true);
      expect(Number.isFinite(slot?.y)).toBe(true);
      expect(Number.isFinite(slot?.z)).toBe(true);
      expect(slot?.x).toBe(0);
      expect(slot?.y).toBe(0);
      expect(slot?.z).toBe(0);
      expect(slot?.durationMs).toBeGreaterThan(0);
      expect(slot?.intensity).toBe(1);
      expect(slot?.colorHex).toMatch(/^#[0-9a-fA-F]{6}$/);

      for (const kind of COMBAT_VFX_KINDS) {
        expect(isCombatVfxKind(kind)).toBe(true);
      }
      expect(isCombatVfxKind('bad')).toBe(false);
    });
  });
});
