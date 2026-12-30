/**
 * @file armyFormationEngine.ts
 * @description Roadmap 5 — Wave 1, Phase 2 (Global Phase 182/200):
 * Unit class taxonomy (infantry, archer, cavalry, siege) and military formations
 * (wedge, shield_wall, encirclement, flank_strike) with Zero-Allocation slot writers
 * and compact InstancedMesh visual blueprints for Wave 3 rendering.
 */

export const TACTICAL_SIEGE_FORMATION_STORAGE_PREFIX = 'takvin_tactical_siege_formation_v1_' as const;

export type TacticalUnitClassId = 'infantry' | 'archer' | 'cavalry' | 'siege';
export type TacticalFormationId = 'wedge' | 'shield_wall' | 'encirclement' | 'flank_strike';
export type TacticalCosmicSchoolId = 'science' | 'mythic' | 'zen' | 'arcane';

export interface TacticalUnitClassProfile {
  readonly id: TacticalUnitClassId;
  readonly classCode: 0 | 1 | 2 | 3;
  readonly labelFa: string;
  readonly labelEn: string;
  readonly maxHp: number;
  readonly attack: number;
  readonly defense: number;
  readonly moveSpeed: number;
  readonly attackRange: number;
  readonly radius: number;
  readonly defaultSchool: TacticalCosmicSchoolId;
  /** Compact mesh silhouette key consumed by Wave 3 InstancedMesh renderer */
  readonly instanceBlueprintId: string;
}

export interface TacticalFormationProfile {
  readonly id: TacticalFormationId;
  readonly labelFa: string;
  readonly labelEn: string;
  readonly shortDescriptionFa: string;
  readonly attackMultiplier: number;
  readonly defenseMultiplier: number;
  readonly speedMultiplier: number;
  readonly moraleResilienceMultiplier: number;
  readonly missileDamageTakenMultiplier: number;
  readonly chargeBonusMultiplier: number;
}

export const TACTICAL_UNIT_CLASSES: Readonly<Record<TacticalUnitClassId, TacticalUnitClassProfile>> =
  Object.freeze({
    infantry: Object.freeze({
      id: 'infantry',
      classCode: 0,
      labelFa: 'پیاده‌نظام سپردار',
      labelEn: 'Shield Infantry',
      maxHp: 120,
      attack: 16,
      defense: 14,
      moveSpeed: 3.6,
      attackRange: 1.6,
      radius: 0.48,
      defaultSchool: 'mythic',
      instanceBlueprintId: 'unit_infantry_lowpoly_v1',
    }),
    archer: Object.freeze({
      id: 'archer',
      classCode: 1,
      labelFa: 'کمانداران تیرباران',
      labelEn: 'Volley Archers',
      maxHp: 75,
      attack: 18,
      defense: 6,
      moveSpeed: 3.9,
      attackRange: 11.5,
      radius: 0.42,
      defaultSchool: 'zen',
      instanceBlueprintId: 'unit_archer_lowpoly_v1',
    }),
    cavalry: Object.freeze({
      id: 'cavalry',
      classCode: 2,
      labelFa: 'سواره‌نظام یورشگر',
      labelEn: 'Shock Cavalry',
      maxHp: 135,
      attack: 22,
      defense: 10,
      moveSpeed: 6.4,
      attackRange: 2.1,
      radius: 0.65,
      defaultSchool: 'arcane',
      instanceBlueprintId: 'unit_cavalry_lowpoly_v1',
    }),
    siege: Object.freeze({
      id: 'siege',
      classCode: 3,
      labelFa: 'محاصره‌گران دژشکن',
      labelEn: 'Siege Engineers',
      maxHp: 210,
      attack: 34,
      defense: 12,
      moveSpeed: 2.1,
      attackRange: 14.0,
      radius: 1.15,
      defaultSchool: 'science',
      instanceBlueprintId: 'unit_siege_lowpoly_v1',
    }),
  });

export const TACTICAL_FORMATIONS: Readonly<Record<TacticalFormationId, TacticalFormationProfile>> =
  Object.freeze({
    wedge: Object.freeze({
      id: 'wedge',
      labelFa: 'آرایش گوه شکافنده',
      labelEn: 'Breaching Wedge',
      shortDescriptionFa: 'ضربه نخست سنگین برای شکافتن خط مقدم و دروازه.',
      attackMultiplier: 1.24,
      defenseMultiplier: 0.9,
      speedMultiplier: 1.12,
      moraleResilienceMultiplier: 1.05,
      missileDamageTakenMultiplier: 1.05,
      chargeBonusMultiplier: 1.35,
    }),
    shield_wall: Object.freeze({
      id: 'shield_wall',
      labelFa: 'آرایش سپربند آهنین',
      labelEn: 'Iron Shield Wall',
      shortDescriptionFa: 'دفاع فشرده در برابر تیرباران برج‌ها و یورش سواره.',
      attackMultiplier: 0.92,
      defenseMultiplier: 1.35,
      speedMultiplier: 0.72,
      moraleResilienceMultiplier: 1.28,
      missileDamageTakenMultiplier: 0.58,
      chargeBonusMultiplier: 0.85,
    }),
    encirclement: Object.freeze({
      id: 'encirclement',
      labelFa: 'آرایش حلقه محاصره',
      labelEn: 'Encirclement Ring',
      shortDescriptionFa: 'پخش هلالی برای بستن راه گریز و شکستن روحیه مدافع.',
      attackMultiplier: 1.14,
      defenseMultiplier: 1.02,
      speedMultiplier: 1.0,
      moraleResilienceMultiplier: 1.1,
      missileDamageTakenMultiplier: 0.95,
      chargeBonusMultiplier: 1.08,
    }),
    flank_strike: Object.freeze({
      id: 'flank_strike',
      labelFa: 'آرایش یورش جناحی',
      labelEn: 'Flanking Strike',
      shortDescriptionFa: 'دو ستون تندرو برای دور زدن بارو و حمله از پهلو.',
      attackMultiplier: 1.18,
      defenseMultiplier: 0.86,
      speedMultiplier: 1.22,
      moraleResilienceMultiplier: 0.96,
      missileDamageTakenMultiplier: 1.08,
      chargeBonusMultiplier: 1.25,
    }),
  });

export const TACTICAL_FORMATION_LIST: readonly TacticalFormationProfile[] = Object.freeze([
  TACTICAL_FORMATIONS.wedge,
  TACTICAL_FORMATIONS.shield_wall,
  TACTICAL_FORMATIONS.encirclement,
  TACTICAL_FORMATIONS.flank_strike,
]);

/**
 * Zero-Allocation formation slot generator.
 * Writes world-space target coordinates directly into caller-owned Float32Array buffers.
 */
export function computeFormationOffsetsInto(
  formationId: TacticalFormationId,
  unitCount: number,
  anchorX: number,
  anchorZ: number,
  facingRad: number,
  spacing: number,
  outX: Float32Array,
  outZ: Float32Array,
): number {
  const safeCount = Math.max(0, Math.min(unitCount | 0, outX.length, outZ.length));
  if (safeCount === 0) return 0;

  const safeSpacing = Number.isFinite(spacing) && spacing > 0.3 ? spacing : 1.15;
  const cosF = Math.cos(facingRad);
  const sinF = Math.sin(facingRad);

  let row = 0;
  let colInRow = 0;
  let rowCap = 1;

  for (let i = 0; i < safeCount; i++) {
    let localX = 0;
    let localZ = 0;

    if (formationId === 'wedge') {
      if (colInRow >= rowCap) {
        row += 1;
        colInRow = 0;
        rowCap = row * 2 + 1;
      }
      localX = (colInRow - (rowCap - 1) * 0.5) * safeSpacing;
      localZ = -row * safeSpacing;
      colInRow += 1;
    } else if (formationId === 'shield_wall') {
      const cols = Math.max(4, Math.ceil(Math.sqrt(safeCount * 2.5)));
      const r = Math.floor(i / cols);
      const c = i % cols;
      localX = (c - (cols - 1) * 0.5) * (safeSpacing * 0.85);
      localZ = -r * (safeSpacing * 0.9);
    } else if (formationId === 'encirclement') {
      const arcSpan = Math.PI * 1.15;
      const ring = Math.floor(i / 24);
      const idxInRing = i % 24;
      const denom = Math.max(1, Math.min(24, safeCount - ring * 24) - 1);
      const angle = -arcSpan * 0.5 + (idxInRing / denom) * arcSpan;
      const radius = (4.0 + ring * 1.4) * safeSpacing;
      localX = Math.sin(angle) * radius;
      localZ = Math.cos(angle) * radius - radius * 0.65;
    } else {
      // flank_strike: twin fast columns split left & right
      const isRight = (i & 1) === 1;
      const rank = i >> 1;
      const wingOffset = (isRight ? 1 : -1) * (2.6 * safeSpacing);
      localX = wingOffset + ((rank % 3) - 1) * (safeSpacing * 0.75);
      localZ = -Math.floor(rank / 3) * safeSpacing;
    }

    // Rotate local offset by facingRad around Y axis
    outX[i] = anchorX + localX * cosF - localZ * sinF;
    outZ[i] = anchorZ + localX * sinF + localZ * cosF;
  }

  return safeCount;
}

export function buildTacticalFormationStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_FORMATION_STORAGE_PREFIX}${safeId}`;
}
