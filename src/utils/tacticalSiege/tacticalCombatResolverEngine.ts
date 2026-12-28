/**
 * @file tacticalCombatResolverEngine.ts
 * @description Roadmap 5 — Wave 1, Phase 4 (Global Phase 184/200):
 * Unit counter matrix, flank/rear directional multipliers, 4-School Cosmic Cycle
 * (science > mythic > zen > arcane > science), morale system (steady/shaken/routed),
 * and anti-Soft-Lock hero protection.
 */

import {
  TACTICAL_FORMATIONS,
  TACTICAL_UNIT_CLASSES,
  type TacticalCosmicSchoolId,
  type TacticalFormationId,
  type TacticalUnitClassId,
} from './armyFormationEngine';

export const TACTICAL_SIEGE_COMBAT_STORAGE_PREFIX = 'takvin_tactical_siege_combat_v1_' as const;

export type MoraleBandId = 'steady' | 'shaken' | 'routed';
export type AttackAngleZone = 'front' | 'flank' | 'rear';

export interface TacticalCombatInput {
  readonly attackerClass: TacticalUnitClassId;
  readonly defenderClass: TacticalUnitClassId;
  readonly attackerFormation: TacticalFormationId;
  readonly defenderFormation: TacticalFormationId;
  readonly attackerSchool: TacticalCosmicSchoolId;
  readonly defenderSchool: TacticalCosmicSchoolId;
  readonly attackerMorale: number;
  readonly defenderMorale: number;
  readonly attackerFacingRad: number;
  readonly defenderFacingRad: number;
  readonly elevationMultiplier?: number;
  readonly isRangedAttack?: boolean;
  readonly isDefenderHero?: boolean;
}

export interface TacticalCombatResolutionOut {
  damageDealt: number;
  counterMultiplier: number;
  schoolMultiplier: number;
  angleZone: AttackAngleZone;
  angleMultiplier: number;
  defenderMoraleDelta: number;
  newDefenderMorale: number;
  defenderMoraleBand: MoraleBandId;
  moraleBandLabelFa: string;
  triggeredRout: boolean;
  heroProtectedFromPermadeath: boolean;
}

const COUNTER_MATRIX: Readonly<Record<TacticalUnitClassId, Readonly<Record<TacticalUnitClassId, number>>>> =
  Object.freeze({
    infantry: Object.freeze({ infantry: 1.0, archer: 1.15, cavalry: 1.25, siege: 1.4 }),
    archer: Object.freeze({ infantry: 1.22, archer: 1.0, cavalry: 0.78, siege: 0.95 }),
    cavalry: Object.freeze({ infantry: 0.85, archer: 1.42, cavalry: 1.0, siege: 1.35 }),
    siege: Object.freeze({ infantry: 0.9, archer: 0.85, cavalry: 0.75, siege: 1.0 }),
  });

export function getCosmicSchoolMultiplier(
  attacker: TacticalCosmicSchoolId,
  defender: TacticalCosmicSchoolId,
): number {
  if (
    (attacker === 'science' && defender === 'mythic') ||
    (attacker === 'mythic' && defender === 'zen') ||
    (attacker === 'zen' && defender === 'arcane') ||
    (attacker === 'arcane' && defender === 'science')
  ) {
    return 1.18;
  }
  if (
    (defender === 'science' && attacker === 'mythic') ||
    (defender === 'mythic' && attacker === 'zen') ||
    (defender === 'zen' && attacker === 'arcane') ||
    (defender === 'arcane' && attacker === 'science')
  ) {
    return 0.88;
  }
  return 1.0;
}

export function classifyAttackAngle(
  attackerFacingRad: number,
  defenderFacingRad: number,
): AttackAngleZone {
  // Dot product of forward vectors:
  // ~ +1 means attacker faces same direction as defender (hitting defender's rear)
  // ~ -1 means head-on (front)
  const dot =
    Math.sin(attackerFacingRad) * Math.sin(defenderFacingRad) +
    Math.cos(attackerFacingRad) * Math.cos(defenderFacingRad);
  if (dot >= 0.55) return 'rear';
  if (dot >= -0.35) return 'flank';
  return 'front';
}

export function getMoraleBand(morale: number): MoraleBandId {
  if (morale < 25) return 'routed';
  if (morale < 55) return 'shaken';
  return 'steady';
}

export function getMoraleBandLabelFa(band: MoraleBandId): string {
  if (band === 'routed') return 'صف شکسته (گریز)';
  if (band === 'shaken') return 'روحیه متزلزل';
  return 'صف استوار';
}

export function createCombatResolutionScratch(): TacticalCombatResolutionOut {
  return {
    damageDealt: 0,
    counterMultiplier: 1,
    schoolMultiplier: 1,
    angleZone: 'front',
    angleMultiplier: 1,
    defenderMoraleDelta: 0,
    newDefenderMorale: 100,
    defenderMoraleBand: 'steady',
    moraleBandLabelFa: 'صف استوار',
    triggeredRout: false,
    heroProtectedFromPermadeath: false,
  };
}

/**
 * Zero-Allocation combat exchange resolver writing directly into `out`.
 */
export function resolveCombatExchangeInto(
  input: TacticalCombatInput,
  out: TacticalCombatResolutionOut,
): TacticalCombatResolutionOut {
  const atkProfile = TACTICAL_UNIT_CLASSES[input.attackerClass];
  const defProfile = TACTICAL_UNIT_CLASSES[input.defenderClass];
  const atkForm = TACTICAL_FORMATIONS[input.attackerFormation];
  const defForm = TACTICAL_FORMATIONS[input.defenderFormation];

  const counterMul = COUNTER_MATRIX[input.attackerClass][input.defenderClass];
  const schoolMul = getCosmicSchoolMultiplier(input.attackerSchool, input.defenderSchool);
  const angleZone = classifyAttackAngle(input.attackerFacingRad, input.defenderFacingRad);
  const angleMul = angleZone === 'rear' ? 1.5 : angleZone === 'flank' ? 1.35 : 1.0;
  const elevMul =
    Number.isFinite(input.elevationMultiplier) && (input.elevationMultiplier ?? 1) > 0
      ? (input.elevationMultiplier as number)
      : 1.0;

  const missileMul = input.isRangedAttack ? defForm.missileDamageTakenMultiplier : 1.0;
  const atkMoraleFactor = input.attackerMorale < 25 ? 0.6 : input.attackerMorale < 55 ? 0.85 : 1.05;

  const rawAtk = atkProfile.attack * atkForm.attackMultiplier * counterMul * schoolMul * angleMul * elevMul * atkMoraleFactor;
  const effectiveDef = defProfile.defense * defForm.defenseMultiplier * (angleZone === 'rear' ? 0.65 : 1.0);

  const damage = Math.max(2, Math.round((rawAtk - effectiveDef * 0.42) * missileMul));

  // Morale shock is steeper on flank/rear attacks
  const baseMoraleLoss =
    (damage / Math.max(20, defProfile.maxHp)) *
    (angleZone === 'rear' ? 42 : angleZone === 'flank' ? 28 : 16);
  const moraleLoss = baseMoraleLoss / Math.max(0.5, defForm.moraleResilienceMultiplier);
  const clampedDefMorale = Math.max(0, Math.min(100, input.defenderMorale - moraleLoss));
  const newBand = getMoraleBand(clampedDefMorale);

  out.damageDealt = damage;
  out.counterMultiplier = counterMul;
  out.schoolMultiplier = schoolMul;
  out.angleZone = angleZone;
  out.angleMultiplier = angleMul;
  out.defenderMoraleDelta = -Number(moraleLoss.toFixed(2));
  out.newDefenderMorale = Number(clampedDefMorale.toFixed(2));
  out.defenderMoraleBand = newBand;
  out.moraleBandLabelFa = getMoraleBandLabelFa(newBand);
  out.triggeredRout = input.defenderMorale >= 25 && clampedDefMorale < 25;
  out.heroProtectedFromPermadeath = Boolean(input.isDefenderHero);
  return out;
}

export function buildTacticalCombatStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_COMBAT_STORAGE_PREFIX}${safeId}`;
}
