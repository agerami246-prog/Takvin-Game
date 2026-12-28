/**
 * @file tacticalVfxPoolEngine.ts
 * @description Roadmap 5 — Wave 3, Phase 13 (Global Phase 193/200):
 * Zero-Allocation Object Pool for tactical siege VFX: arrow volleys, clash sparks,
 * gate-breach smoke, and target rings, respecting `ultra_cool` (50% cap) and `prefersReducedMotion`.
 */

import type { SiegeThermalProfileId } from './instancedArmyBattleRenderer';

export const TACTICAL_SIEGE_VFX_STORAGE_PREFIX = 'takvin_tactical_siege_vfx_v1_' as const;

export const VFX_TYPE_ARROW = 0 as const;
export const VFX_TYPE_SPARK = 1 as const;
export const VFX_TYPE_SMOKE = 2 as const;
export const VFX_TYPE_TARGET_RING = 3 as const;

export type TacticalVfxTypeCode =
  | typeof VFX_TYPE_ARROW
  | typeof VFX_TYPE_SPARK
  | typeof VFX_TYPE_SMOKE
  | typeof VFX_TYPE_TARGET_RING;

export interface TacticalVfxPool {
  readonly capacity: number;
  readonly activeCap: number;
  readonly thermalProfile: SiegeThermalProfileId;
  readonly prefersReducedMotion: boolean;
  readonly active: Uint8Array;
  readonly typeCode: Uint8Array;
  readonly posX: Float32Array;
  readonly posY: Float32Array;
  readonly posZ: Float32Array;
  readonly velX: Float32Array;
  readonly velY: Float32Array;
  readonly velZ: Float32Array;
  readonly lifeSec: Float32Array;
  readonly maxLifeSec: Float32Array;
  activeCount: number;
  nextCursor: number;
}

export function createTacticalVfxPool(
  thermalProfile: SiegeThermalProfileId = 'balanced',
  prefersReducedMotion = false,
): TacticalVfxPool {
  const capacity = 256;
  const activeCap = prefersReducedMotion
    ? 48
    : thermalProfile === 'ultra_cool'
      ? 128
      : capacity;

  return {
    capacity,
    activeCap,
    thermalProfile,
    prefersReducedMotion,
    active: new Uint8Array(capacity),
    typeCode: new Uint8Array(capacity),
    posX: new Float32Array(capacity),
    posY: new Float32Array(capacity),
    posZ: new Float32Array(capacity),
    velX: new Float32Array(capacity),
    velY: new Float32Array(capacity),
    velZ: new Float32Array(capacity),
    lifeSec: new Float32Array(capacity),
    maxLifeSec: new Float32Array(capacity),
    activeCount: 0,
    nextCursor: 0,
  };
}

export function spawnTacticalVfxZeroAlloc(
  pool: TacticalVfxPool,
  typeCode: TacticalVfxTypeCode,
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  durationSec = 1.2,
): number {
  const cap = pool.activeCap;
  if (cap <= 0) return -1;

  const slot = pool.nextCursor % cap;
  pool.nextCursor = (slot + 1) % cap;

  if (pool.active[slot] === 0) {
    pool.activeCount += 1;
  }
  pool.active[slot] = 1;
  pool.typeCode[slot] = typeCode;
  pool.posX[slot] = x;
  pool.posY[slot] = y;
  pool.posZ[slot] = z;
  pool.velX[slot] = vx;
  pool.velY[slot] = vy;
  pool.velZ[slot] = vz;
  pool.lifeSec[slot] = Math.max(0.1, durationSec);
  pool.maxLifeSec[slot] = Math.max(0.1, durationSec);
  return slot;
}

export function stepTacticalVfxPoolZeroAlloc(pool: TacticalVfxPool, dtSec: number): number {
  const dt = Number.isFinite(dtSec) ? Math.max(0.001, Math.min(0.1, dtSec)) : 0.016;
  const cap = pool.activeCap;
  let aliveNow = 0;

  for (let i = 0; i < cap; i++) {
    if (pool.active[i] === 0) continue;
    pool.lifeSec[i] -= dt;
    if (pool.lifeSec[i] <= 0) {
      pool.active[i] = 0;
      continue;
    }

    pool.posX[i] += pool.velX[i] * dt;
    pool.posY[i] += pool.velY[i] * dt;
    pool.posZ[i] += pool.velZ[i] * dt;

    // Gravity arc on arrows
    if (pool.typeCode[i] === VFX_TYPE_ARROW) {
      pool.velY[i] -= 9.8 * dt;
      if (pool.posY[i] < 0) {
        pool.posY[i] = 0;
        pool.active[i] = 0;
        continue;
      }
    }
    aliveNow += 1;
  }

  pool.activeCount = aliveNow;
  return aliveNow;
}

export function resetTacticalVfxPool(pool: TacticalVfxPool): void {
  pool.active.fill(0);
  pool.activeCount = 0;
  pool.nextCursor = 0;
}

export function buildTacticalVfxStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_VFX_STORAGE_PREFIX}${safeId}`;
}
