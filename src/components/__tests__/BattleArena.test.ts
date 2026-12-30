import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { evaluateBattleOutcome } from '../BattleArena';
import {
  MAX_VISIBLE_SOLDIERS_PER_SIDE,
  buildArmyFormationSlots,
  computeBattleCameraPreset,
  computeVisibleArmyCount,
} from '../BattleArena3D';

function projectPointWithPreset(
  point: [number, number, number],
  aspect: number,
): { ndcX: number; screenYPercent: number } {
  const preset = computeBattleCameraPreset(aspect);
  const camera = new THREE.PerspectiveCamera(preset.fov, aspect, 0.2, 120);
  camera.position.set(...preset.position);
  camera.lookAt(...preset.target);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();

  const v = new THREE.Vector3(...point).project(camera);
  return {
    ndcX: v.x,
    screenYPercent: (1 - v.y) * 50,
  };
}

describe('BattleArena - completion guard (0 HP resolution)', () => {
  it('immediately resolves VICTORY when enemyHp hits 0 during PLAYER_TURN or OPPONENT_TURN', () => {
    expect(
      evaluateBattleOutcome({
        phase: 'PLAYER_TURN',
        enemyHp: 0,
        playerHp: 120,
        livingHeroesCount: 3,
        isTransitioningFloor: false,
        isAlreadyResolved: false,
      }),
    ).toBe('VICTORY');

    expect(
      evaluateBattleOutcome({
        phase: 'OPPONENT_TURN',
        enemyHp: -15,
        playerHp: 90,
        livingHeroesCount: 2,
        isTransitioningFloor: false,
        isAlreadyResolved: false,
      }),
    ).toBe('VICTORY');
  });

  it('immediately resolves DEFEAT when playerHp hits 0 or no living heroes remain', () => {
    expect(
      evaluateBattleOutcome({
        phase: 'OPPONENT_TURN',
        enemyHp: 50,
        playerHp: 0,
        livingHeroesCount: 0,
        isTransitioningFloor: false,
        isAlreadyResolved: false,
      }),
    ).toBe('DEFEAT');

    expect(
      evaluateBattleOutcome({
        phase: 'PLAYER_TURN',
        enemyHp: 80,
        playerHp: 10,
        livingHeroesCount: 0,
        isTransitioningFloor: false,
        isAlreadyResolved: false,
      }),
    ).toBe('DEFEAT');
  });

  it('prevents double-firing via isAlreadyResolved, floor transition, or non-active phases', () => {
    expect(
      evaluateBattleOutcome({
        phase: 'PLAYER_TURN',
        enemyHp: 0,
        playerHp: 100,
        livingHeroesCount: 3,
        isTransitioningFloor: false,
        isAlreadyResolved: true,
      }),
    ).toBeNull();

    expect(
      evaluateBattleOutcome({
        phase: 'PLAYER_TURN',
        enemyHp: 0,
        playerHp: 100,
        livingHeroesCount: 3,
        isTransitioningFloor: true,
        isAlreadyResolved: false,
      }),
    ).toBeNull();

    expect(
      evaluateBattleOutcome({
        phase: 'PREPARING',
        enemyHp: 0,
        playerHp: 0,
        livingHeroesCount: 0,
        isTransitioningFloor: false,
        isAlreadyResolved: false,
      }),
    ).toBeNull();

    expect(
      evaluateBattleOutcome({
        phase: 'VICTORY',
        enemyHp: 0,
        playerHp: 100,
        livingHeroesCount: 3,
        isTransitioningFloor: false,
        isAlreadyResolved: false,
      }),
    ).toBeNull();
  });

  it('returns null while both sides are alive and favors VICTORY on simultaneous 0 HP', () => {
    expect(
      evaluateBattleOutcome({
        phase: 'PLAYER_TURN',
        enemyHp: 45,
        playerHp: 80,
        livingHeroesCount: 2,
        isTransitioningFloor: false,
        isAlreadyResolved: false,
      }),
    ).toBeNull();

    expect(
      evaluateBattleOutcome({
        phase: 'PLAYER_TURN',
        enemyHp: 0,
        playerHp: 0,
        livingHeroesCount: 0,
        isTransitioningFloor: false,
        isAlreadyResolved: false,
      }),
    ).toBe('VICTORY');
  });
});

describe('BattleArena3D - portrait camera framing & readable army formations', () => {
  it('frames the battlefield in the unobstructed middle area on mobile portrait viewports', () => {
    const portraitAspects = [360 / 800, 390 / 844, 375 / 667];

    for (const aspect of portraitAspects) {
      const center = projectPointWithPreset([0, 0.35, 0], aspect);
      const frontRow = projectPointWithPreset([0, 0.35, 2.2], aspect);
      const backRow = projectPointWithPreset([0, 0.35, -2.2], aspect);
      const leftFlank = projectPointWithPreset([-4.4, 0.35, 0], aspect);
      const rightFlank = projectPointWithPreset([4.4, 0.35, 0], aspect);

      expect(center.screenYPercent).toBeGreaterThanOrEqual(35);
      expect(center.screenYPercent).toBeLessThanOrEqual(48);
      expect(backRow.screenYPercent).toBeGreaterThanOrEqual(25);
      expect(frontRow.screenYPercent).toBeLessThanOrEqual(56);
      expect(leftFlank.ndcX).toBeGreaterThanOrEqual(-0.98);
      expect(rightFlank.ndcX).toBeLessThanOrEqual(0.98);
    }
  });

  it('caps visible soldiers per side to a crisp readable formation with clear left/right spacing', () => {
    expect(MAX_VISIBLE_SOLDIERS_PER_SIDE).toBe(16);
    expect(computeVisibleArmyCount(500)).toBe(16);
    expect(computeVisibleArmyCount(0)).toBe(0);
    expect(computeVisibleArmyCount(-5)).toBe(0);

    const allies = buildArmyFormationSlots(200, 'player');
    const enemies = buildArmyFormationSlots(200, 'enemy');

    expect(allies).toHaveLength(16);
    expect(enemies).toHaveLength(16);

    const maxAllyX = Math.max(...allies.map((s) => s.x));
    const minEnemyX = Math.min(...enemies.map((s) => s.x));
    expect(minEnemyX - maxAllyX).toBeGreaterThanOrEqual(5.0);

    for (const group of [allies, enemies]) {
      for (let i = 0; i < group.length; i += 1) {
        for (let j = i + 1; j < group.length; j += 1) {
          const dist = Math.hypot(group[i].x - group[j].x, group[i].z - group[j].z);
          expect(dist).toBeGreaterThanOrEqual(0.55);
        }
      }
    }
  });
});
