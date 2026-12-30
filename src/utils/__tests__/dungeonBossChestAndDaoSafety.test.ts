import { describe, expect, it } from 'vitest';
import {
  BOSS_CHEST_LOCKED_MESSAGE_FA,
  evaluateDungeonBossChestLock,
} from '../dungeonLootAndBossEngine';
import {
  computeSafeDaoEffectPlacement,
  computeSafeDaoEffectPlacementInPlace,
  createSafeDaoEffectPlacementScratch,
  DEFAULT_DAO_CHARACTER_RADIUS,
  DEFAULT_DAO_EFFECT_RADIUS,
  DEFAULT_DAO_SAFE_MARGIN,
  HALL_OF_LAWS_MIN_SAFE_ORB_RADIUS,
  hasCharacterEffectClipping,
  resolveSafeHallOfLawsOrbRadius,
} from '../lawComprehensionSafetyEngine';

describe('evaluateDungeonBossChestLock — boss room chest stays locked until boss dies', () => {
  const EXPECTED_LOCK_MSG = 'صندوق قفل است؛ ابتدا فرمانروای اتاق را شکست بده';

  it('uses the exact required Persian lock message', () => {
    expect(BOSS_CHEST_LOCKED_MESSAGE_FA).toBe(EXPECTED_LOCK_MSG);
  });

  it('strictly locks boss and secret_boss chests while the boss is alive', () => {
    for (const roomType of ['boss', 'secret_boss'] as const) {
      const lockedAlive = evaluateDungeonBossChestLock({
        roomType,
        roomCleared: false,
        bossAlive: true,
        outcome: 'FIGHTING',
      });
      expect(lockedAlive.locked).toBe(true);
      expect(lockedAlive.isBossRoom).toBe(true);
      expect(lockedAlive.messageFa).toBe(EXPECTED_LOCK_MSG);

      const lockedUnknown = evaluateDungeonBossChestLock({
        roomType,
        roomCleared: false,
        bossAlive: null,
        outcome: 'FIGHTING',
      });
      expect(lockedUnknown.locked).toBe(true);
      expect(lockedUnknown.messageFa).toBe(EXPECTED_LOCK_MSG);
    }
  });

  it('unlocks boss chest immediately after boss death, room clear, or victory', () => {
    expect(
      evaluateDungeonBossChestLock({
        roomType: 'boss',
        roomCleared: false,
        bossAlive: false,
        outcome: 'FIGHTING',
      }),
    ).toEqual({ locked: false, isBossRoom: true, messageFa: null });

    expect(
      evaluateDungeonBossChestLock({
        roomType: 'secret_boss',
        roomCleared: true,
        bossAlive: true,
        outcome: 'FIGHTING',
      }),
    ).toEqual({ locked: false, isBossRoom: true, messageFa: null });

    expect(
      evaluateDungeonBossChestLock({
        roomType: 'boss',
        roomCleared: false,
        bossAlive: true,
        outcome: 'VICTORY',
      }),
    ).toEqual({ locked: false, isBossRoom: true, messageFa: null });
  });

  it('never boss-locks non-boss rooms (treasure, combat, rest)', () => {
    for (const roomType of ['treasure', 'combat', 'rest', 'start', null, undefined]) {
      const res = evaluateDungeonBossChestLock({
        roomType,
        roomCleared: false,
        bossAlive: true,
        outcome: 'FIGHTING',
      });
      expect(res.locked).toBe(false);
      expect(res.isBossRoom).toBe(false);
      expect(res.messageFa).toBeNull();
    }
  });
});

describe('lawComprehensionSafetyEngine — non-clipping «درک قانون» spacing & zero-allocation', () => {
  const minClearance =
    DEFAULT_DAO_CHARACTER_RADIUS + DEFAULT_DAO_EFFECT_RADIUS + DEFAULT_DAO_SAFE_MARGIN;

  it('keeps orbit_ring radius outside character safe clearance zone', () => {
    const adjusted = computeSafeDaoEffectPlacement({
      mode: 'orbit_ring',
      characterX: 1,
      characterY: 0,
      characterZ: -2,
      requestedOrbitRadius: 0.25, // intentionally clipping!
    });
    expect(adjusted.wasAdjusted).toBe(true);
    expect(adjusted.orbitRadius).toBeGreaterThanOrEqual(minClearance);
    expect(
      hasCharacterEffectClipping({
        characterX: 1,
        characterZ: -2,
        effectX: adjusted.x,
        effectZ: adjusted.z,
        isOrbitRingCentered: true,
        orbitRingRadius: adjusted.orbitRadius,
      }),
    ).toBe(false);

    const alreadySafe = computeSafeDaoEffectPlacement({
      mode: 'orbit_ring',
      characterX: 0,
      characterY: 0,
      characterZ: 0,
      requestedOrbitRadius: 1.5,
    });
    expect(alreadySafe.wasAdjusted).toBe(false);
    expect(alreadySafe.orbitRadius).toBe(1.5);
  });

  it('pushes overlapping offset_orb placements outside the character silhouette', () => {
    const overlapping = computeSafeDaoEffectPlacement({
      mode: 'offset_orb',
      characterX: 0,
      characterY: 0,
      characterZ: 0,
      requestedOffsetX: 0,
      requestedOffsetZ: 0,
      angleRad: Math.PI / 4,
    });
    expect(overlapping.wasAdjusted).toBe(true);
    expect(Math.hypot(overlapping.x, overlapping.z)).toBeGreaterThanOrEqual(minClearance - 1e-4);
    expect(
      hasCharacterEffectClipping({
        characterX: 0,
        characterZ: 0,
        effectX: overlapping.x,
        effectZ: overlapping.z,
      }),
    ).toBe(false);

    // Explicit safe offset remains untouched
    const safeOffset = computeSafeDaoEffectPlacement({
      mode: 'offset_orb',
      characterX: 0,
      characterY: 0,
      characterZ: 0,
      requestedOffsetX: 1.65,
      requestedOffsetZ: 0.2,
    });
    expect(safeOffset.wasAdjusted).toBe(false);
    expect(safeOffset.x).toBeCloseTo(1.65, 5);
    expect(safeOffset.z).toBeCloseTo(0.2, 5);
  });

  it('mutates and returns the exact same scratch object in place (zero allocation)', () => {
    const scratch = createSafeDaoEffectPlacementScratch();
    const returned = computeSafeDaoEffectPlacementInPlace(
      {
        mode: 'offset_orb',
        characterX: 2,
        characterY: 0.5,
        characterZ: -1,
        angleRad: 1.2,
        requestedOrbitRadius: 0.3,
      },
      scratch,
    );
    expect(returned).toBe(scratch);
    expect(
      hasCharacterEffectClipping({
        characterX: 2,
        characterZ: -1,
        effectX: scratch.x,
        effectZ: scratch.z,
      }),
    ).toBe(false);
  });

  it('sanitizes NaN, Infinity, and negative inputs safely without clipping', () => {
    const sanitized = computeSafeDaoEffectPlacement({
      mode: 'offset_orb',
      characterX: Number.NaN,
      characterY: Number.NEGATIVE_INFINITY,
      characterZ: Number.POSITIVE_INFINITY,
      characterRadius: -2,
      effectRadius: Number.NaN,
      minMargin: -1,
      requestedOffsetX: Number.NaN,
      requestedOffsetZ: Number.NaN,
      angleRad: Number.NaN,
    });
    expect(Number.isFinite(sanitized.x)).toBe(true);
    expect(Number.isFinite(sanitized.y)).toBe(true);
    expect(Number.isFinite(sanitized.z)).toBe(true);
    expect(Number.isFinite(sanitized.orbitRadius)).toBe(true);
    expect(sanitized.orbitRadius).toBeGreaterThan(0);
  });

  it('enforces HallOfLaws3D safe minimum orb ring radius', () => {
    expect(resolveSafeHallOfLawsOrbRadius(0)).toBe(HALL_OF_LAWS_MIN_SAFE_ORB_RADIUS);
    expect(resolveSafeHallOfLawsOrbRadius(-5)).toBe(HALL_OF_LAWS_MIN_SAFE_ORB_RADIUS);
    expect(resolveSafeHallOfLawsOrbRadius(Number.NaN)).toBe(HALL_OF_LAWS_MIN_SAFE_ORB_RADIUS);
    expect(resolveSafeHallOfLawsOrbRadius(2.1)).toBe(HALL_OF_LAWS_MIN_SAFE_ORB_RADIUS);
    expect(resolveSafeHallOfLawsOrbRadius(4.8)).toBe(4.8);
  });
});
