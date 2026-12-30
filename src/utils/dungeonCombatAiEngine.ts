/**
 * @file dungeonCombatAiEngine.ts
 * @description Pure, deterministic, zero-allocation combat AI stepper for dungeon encounters.
 * Prevents enemy/boss movement deadlock, enforces a minimum enemy cadence floor under slows,
 * keeps enemies actively closing distance & attacking player units, and supports headless testing.
 */

import type { DungeonBossBlackboard } from './takvinAi/takvinTacticalBehaviorTree';

export type DungeonCombatTeam = 'player' | 'enemy';
export type DungeonCombatKind = 'hero' | 'soldier' | 'guardian' | 'boss';
export type DungeonCombatWeaponRole = 'melee' | 'arrow' | 'bullet' | 'magic';

export interface DungeonCombatUnitLike {
  id: string;
  team: DungeonCombatTeam;
  kind: DungeonCombatKind;
  weaponRole: DungeonCombatWeaponRole;
  x: number;
  z: number;
  facingYaw: number;
  radius: number;
  hp: number;
  maxHp: number;
  damage: number;
  attackRange: number;
  attackCooldown: number;
  cooldownTimer: number;
  moveSpeed: number;
  alive: boolean;
  deathTimer: number;
  attackAnimTimer: number;
  hitFlashTimer: number;
  walkPhase: number;
  formationRow?: 'frontline' | 'midline' | 'backline';
}

export interface DungeonCombatAttackEvent {
  attackerIndex: number;
  targetIndex: number;
  damage: number;
  isCrit: boolean;
}

export interface StepDungeonCombatOptions {
  /** Multiplier applied to enemy movement/cooldowns (e.g., from Dao of Time slow). */
  enemySlowMultiplier?: number;
  /** Minimum safe floor so enemies never freeze completely under slow debuffs (default 0.35). */
  minEnemyCadence?: number;
  /** Arena X clamp half-width (default 6.2). */
  arenaHalfWidth?: number;
  /** Arena Z minimum (north wall, default -12.6). */
  arenaMinZ?: number;
  /** Arena Z maximum (south wall, default 12.2). */
  arenaMaxZ?: number;
  /** Deterministic RNG returning [0, 1); defaults to Math.random. */
  rng?: () => number;
  /** Optional pre-allocated boss tactical Behavior Tree blackboard (zero-alloc). */
  bossBehavior?: DungeonBossBlackboard;
  /** Zero-allocation callback invoked immediately when an attack fires. */
  onAttack?: (
    attacker: DungeonCombatUnitLike,
    target: DungeonCombatUnitLike,
    damage: number,
    isCrit: boolean,
  ) => void;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Advances all living units in a dungeon combat room by `simDt` seconds in-place.
 * Performs ZERO heap allocations per call.
 *
 * Key anti-stuck guarantees:
 * - Ally separation can never cancel out forward pursuit toward the nearest opponent.
 * - Bosses ignore most ally push so they never stall behind guardian mobs.
 * - If separation still nearly zeroes velocity, applies a deterministic flanking step.
 * - Enemy cadence is floored at `minEnemyCadence` (default 0.35) so enemies stay active.
 */
export function stepDungeonCombatAiInPlace<T extends DungeonCombatUnitLike>(
  units: readonly T[],
  simDt: number,
  options?: StepDungeonCombatOptions,
): number {
  const safeDt = clampFinite(simDt, 0, 0.1, 0);
  if (safeDt <= 0 || !Array.isArray(units) || units.length === 0) {
    return 0;
  }

  const minCadence = clampFinite(options?.minEnemyCadence ?? 0.35, 0.25, 1.0, 0.35);
  const rawEnemySlow = options?.enemySlowMultiplier ?? 1.0;
  const enemySlowMult = clampFinite(rawEnemySlow, minCadence, 1.5, 1.0);
  const arenaHalfW = clampFinite(options?.arenaHalfWidth ?? 6.2, 2.0, 40.0, 6.2);
  const arenaMinZ = clampFinite(options?.arenaMinZ ?? -12.6, -40.0, -2.0, -12.6);
  const arenaMaxZ = clampFinite(options?.arenaMaxZ ?? 12.2, 2.0, 40.0, 12.2);
  const rng = options?.rng ?? Math.random;
  const onAttack = options?.onAttack;

  let attacksFired = 0;

  for (let i = 0; i < units.length; i += 1) {
    const u = units[i];
    if (!u) continue;

    // Guard against any corrupted non-finite coordinates
    if (!Number.isFinite(u.x)) u.x = 0;
    if (!Number.isFinite(u.z)) u.z = u.team === 'enemy' ? -6 : 6;

    const unitDt = u.team === 'enemy' ? safeDt * enemySlowMult : safeDt;
    if (!u.alive) {
      if (u.deathTimer > 0 && u.deathTimer < 1.2) {
        u.deathTimer += safeDt;
      }
      continue;
    }

    if (u.attackAnimTimer > 0) u.attackAnimTimer = Math.max(0, u.attackAnimTimer - unitDt);
    if (u.hitFlashTimer > 0) u.hitFlashTimer = Math.max(0, u.hitFlashTimer - safeDt);
    if (u.cooldownTimer > 0) u.cooldownTimer = Math.max(0, u.cooldownTimer - unitDt);

    // Find nearest living opposing unit (boss honors Behavior Tree targetRow priority when provided)
    const bossBb = u.kind === 'boss' ? options?.bossBehavior : undefined;
    const preferredRow = bossBb && (bossBb.targetRow === 'backline' || bossBb.targetRow === 'frontline' || bossBb.targetRow === 'midline')
      ? bossBb.targetRow
      : null;

    let nearest: T | null = null;
    let nearestDist = Infinity;
    let preferredNearest: T | null = null;
    let preferredDist = Infinity;

    for (let j = 0; j < units.length; j += 1) {
      const other = units[j];
      if (!other || !other.alive || other.team === u.team) continue;
      if (!Number.isFinite(other.x) || !Number.isFinite(other.z)) continue;
      const d = Math.hypot(other.x - u.x, other.z - u.z);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = other;
      }
      if (preferredRow && other.formationRow === preferredRow && d < preferredDist) {
        preferredDist = d;
        preferredNearest = other;
      }
    }

    if (preferredNearest) {
      nearest = preferredNearest;
      nearestDist = preferredDist;
    }

    if (!nearest) continue;

    const dx = nearest.x - u.x;
    const dz = nearest.z - u.z;
    u.facingYaw = Math.atan2(dx, dz);

    const safeAttackRange = Number.isFinite(u.attackRange) ? Math.max(0.8, u.attackRange) : 2.0;
    const safeTargetRadius = Number.isFinite(nearest.radius) ? Math.max(0.2, nearest.radius) : 0.5;
    const effectiveRange = safeAttackRange + safeTargetRadius * 0.65;

    if (nearestDist > effectiveRange) {
      const inv = 1 / Math.max(0.001, nearestDist);
      const dirX = dx * inv;
      const dirZ = dz * inv;
      let pushX = 0;
      let pushZ = 0;

      // Boss pushes cleanly through guardians instead of getting stalled behind them.
      const allyPushScale = u.kind === 'boss' ? 0.25 : 0.85;

      for (let k = 0; k < units.length; k += 1) {
        if (k === i) continue;
        const ally = units[k];
        if (!ally || !ally.alive || ally.team !== u.team) continue;
        const sdx = u.x - ally.x;
        const sdz = u.z - ally.z;
        const sd = Math.hypot(sdx, sdz);
        const minSep =
          (Number.isFinite(u.radius) ? u.radius : 0.5) +
          (Number.isFinite(ally.radius) ? ally.radius : 0.5) +
          0.22;
        if (sd > 0.001 && sd < minSep) {
          const push = Math.min(1.15, (minSep - sd) * 1.1) * allyPushScale;
          pushX += (sdx / sd) * push;
          pushZ += (sdz / sd) * push;
        }
      }

      // Clamp backward separation component so allies can NEVER push a unit away from combat.
      const forwardDot = pushX * dirX + pushZ * dirZ;
      if (forwardDot < -0.35) {
        const trim = forwardDot + 0.35;
        pushX -= dirX * trim;
        pushZ -= dirZ * trim;
      }

      let vx = dirX + pushX;
      let vz = dirZ + pushZ;
      let vLen = Math.hypot(vx, vz);

      // Anti-stuck flanking fallback if velocity ever cancels out
      if (vLen < 0.35) {
        const flankSign = i % 2 === 0 ? 1 : -1;
        vx = dirX * 0.72 - dirZ * 0.68 * flankSign;
        vz = dirZ * 0.72 + dirX * 0.68 * flankSign;
        vLen = Math.hypot(vx, vz) || 1;
      }

      const safeSpeed =
        (Number.isFinite(u.moveSpeed) ? Math.max(0.8, u.moveSpeed) : 2.5) *
        (bossBb ? clampFinite(bossBb.speedMult, 0.8, 1.5, 1.0) : 1.0);
      u.x = clampFinite(u.x + (vx / vLen) * safeSpeed * unitDt, -arenaHalfW, arenaHalfW, u.x);
      u.z = clampFinite(u.z + (vz / vLen) * safeSpeed * unitDt, arenaMinZ, arenaMaxZ, u.z);
      u.walkPhase += unitDt * (u.kind === 'boss' ? 4.2 : 8.5);
    } else if (u.cooldownTimer <= 0) {
      const baseCooldown = Number.isFinite(u.attackCooldown)
        ? Math.max(0.35, u.attackCooldown)
        : 1.2;
      const randA = clampFinite(rng(), 0, 0.9999, 0.5);
      const randB = clampFinite(rng(), 0, 0.9999, 0.5);
      const randC = clampFinite(rng(), 0, 0.9999, 0.5);

      u.cooldownTimer = baseCooldown * (0.9 + randA * 0.2);
      u.attackAnimTimer = 0.3;

      const critChance = u.kind === 'hero' ? 0.24 : u.kind === 'boss' ? 0.18 : 0.12;
      const isCrit = randB < critChance;
      const baseDmg = Number.isFinite(u.damage) ? Math.max(2, u.damage) : 6;
      const bossDmgMult = bossBb ? clampFinite(bossBb.damageMult, 0.8, 1.6, 1.0) : 1.0;
      const rolledDmg = Math.max(
        2,
        Math.round(baseDmg * bossDmgMult * (0.88 + randC * 0.24) * (isCrit ? 1.55 : 1)),
      );

      attacksFired += 1;
      if (onAttack) {
        onAttack(u, nearest, rolledDmg, isCrit);
      }
    }
  }

  return attacksFired;
}
