/**
 * @file dungeonSquadPrepEngine.ts
 * @description Pure, deterministic engine for dungeon pre-entry tactical squad formation,
 * live power vs dungeon difficulty evaluation, dispatch energy accounting, real post-dungeon
 * soldier casualties (anti-soft-lock), temporary hero rest markers, and atomic barracks
 * soldier training with NaN & Double-Tap guards.
 *
 * Engineering guarantees:
 * - Zero side effects on import, zero mandatory window/document/WebGL dependencies.
 * - Every numeric input guarded with Number.isFinite and safely clamped.
 * - Strict saveId isolation for localStorage persistence and clearSaveLocalCaches cleanup.
 */

import { computePowerDeficitMultiplier } from './battleTacticsEngine';
import type {
  DungeonDeploymentConfig,
  DungeonFormationCounts,
  DungeonFormationRow,
  Hero,
} from '../types/game';
import { resolveHeroRole } from '../data/heroes';

export const DUNGEON_SQUAD_PREP_STORAGE_PREFIX = 'takvin_dungeon_squad_prep_v1_';

export const MAX_VILLAGE_SOLDIERS = 50;
export const MAX_DUNGEON_SQUAD_HEROES = 5;
export const BARRACKS_SOLDIER_ENERGY_COST = 10;
export const BARRACKS_SOLDIER_GOLD_COST = 20;
export const SOLDIER_UNIT_POWER_VALUE = 15;
export const DUNGEON_DISPATCH_BATTLE_ENERGY_BASE = 1;
export const DUNGEON_DISPATCH_STORED_ENERGY_PER_SOLDIER = 2;
export const DUNGEON_HERO_REST_DURATION_MS = 2 * 60 * 1000;
export const BARRACKS_TRAIN_DOUBLE_TAP_COOLDOWN_MS = 280;

export const DUNGEON_FORMATION_ROWS: readonly DungeonFormationRow[] = [
  'frontline',
  'midline',
  'backline',
];

export type SquadRiskLevel = 'low' | 'balanced' | 'high';
export type BarracksTrainRequest = 1 | 5 | 'fill';

export interface FormationRowMeta {
  readonly id: DungeonFormationRow;
  readonly labelFa: string;
  readonly shortLabelFa: string;
  readonly hintFa: string;
  readonly damageTakenMult: number;
  readonly meleeBonusMult: number;
  readonly rangedBonusMult: number;
  readonly powerWeight: number;
}

export const FORMATION_ROW_META: Readonly<Record<DungeonFormationRow, FormationRowMeta>> = {
  frontline: {
    id: 'frontline',
    labelFa: 'خط مقدم (سپر تیم)',
    shortLabelFa: 'مقدم',
    hintFa: '۲۲٪ کاهش آسیب دریافتی و محافظت از خط پشتیبان',
    damageTakenMult: 0.78,
    meleeBonusMult: 1.12,
    rangedBonusMult: 0.92,
    powerWeight: 1.04,
  },
  midline: {
    id: 'midline',
    labelFa: 'میان‌دار (متعادل)',
    shortLabelFa: 'میان‌دار',
    hintFa: 'توازن میان حمله و دفاع در میانه میدان',
    damageTakenMult: 0.95,
    meleeBonusMult: 1.0,
    rangedBonusMult: 1.0,
    powerWeight: 1.0,
  },
  backline: {
    id: 'backline',
    labelFa: 'پشتیبان دورزن',
    shortLabelFa: 'پشتیبان',
    hintFa: 'با خط مقدم فعال، ۳۸٪ آسیب کمتر و ۱۴٪ بونوس حمله دورزن',
    damageTakenMult: 0.62,
    meleeBonusMult: 0.88,
    rangedBonusMult: 1.14,
    powerWeight: 1.06,
  },
};

export interface PersistedDungeonSquadPrepState {
  readonly version: 1;
  readonly selectedHeroIds: string[];
  readonly heroFormationRows: Record<string, DungeonFormationRow>;
  readonly formationCounts: DungeonFormationCounts;
  /** Timestamp (epoch ms) until which a fallen hero should rest before optimal deployment. */
  readonly restingHeroesUntilMs: Record<string, number>;
  readonly updatedAtMs: number;
}

export interface DungeonFormationCombatModifiers {
  readonly hasActiveFrontline: boolean;
  readonly frontlineDamageTakenMult: number;
  readonly midlineDamageTakenMult: number;
  readonly backlineDamageTakenMult: number;
  readonly frontlineMeleeBonusMult: number;
  readonly midlineAttackBonusMult: number;
  readonly backlineRangedBonusMult: number;
}

export interface EvaluateDungeonSquadInput {
  readonly dungeonRecommendedLevel: number;
  readonly dungeonEnemyPower?: number;
  readonly heroes: readonly Hero[];
  readonly selectedHeroIds: readonly string[];
  readonly heroFormationRows: Readonly<Record<string, DungeonFormationRow>>;
  readonly formationCounts: DungeonFormationCounts;
  readonly availableSoldiers: number;
  readonly currentBattleEnergy: number;
  readonly currentStoredEnergy: number;
  readonly restingHeroIds?: readonly string[];
}

export interface DungeonSquadReadinessResult {
  readonly selectedHeroIds: string[];
  readonly heroFormationRows: Record<string, DungeonFormationRow>;
  readonly formationCounts: DungeonFormationCounts;
  readonly totalSoldiersSent: number;
  readonly heroesPower: number;
  readonly soldiersPower: number;
  readonly formationSynergyPower: number;
  readonly totalSquadPower: number;
  readonly recommendedPower: number;
  readonly powerDeficitMultiplier: number;
  readonly riskLevel: SquadRiskLevel;
  readonly riskLabelFa: 'کم‌خطر' | 'متعادل' | 'پرخطر';
  readonly battleEnergyCost: number;
  readonly storedEnergyCost: number;
  readonly battleEnergyLabelFa: 'انرژی نبرد';
  readonly storedEnergyLabelFa: 'انرژی ذخیره';
  readonly canAffordBattleEnergy: boolean;
  readonly canAffordStoredEnergy: boolean;
  readonly canAffordDispatch: boolean;
  readonly isSoloHeroFallback: boolean;
  readonly warningsFa: string[];
  readonly combatModifiers: DungeonFormationCombatModifiers;
}

export interface ResolveDungeonCasualtiesInput {
  readonly villageSoldiers: number;
  readonly nativeRaceSoldiers?: Readonly<Record<string, number>>;
  readonly soldiersDeployed: number;
  readonly soldiersLostInRun: number;
  readonly deployedHeroIds: readonly string[];
  readonly fallenHeroIds: readonly string[];
  readonly existingRestingHeroesUntilMs?: Readonly<Record<string, number>>;
  readonly nowMs?: number;
}

export interface ResolveDungeonCasualtiesResult {
  readonly soldiersLostApplied: number;
  readonly villageSoldiersLost: number;
  readonly nativeSoldiersLost: number;
  readonly nextVillageSoldiers: number;
  readonly nextNativeRaceSoldiers: Record<string, number>;
  readonly remainingTotalSoldiers: number;
  readonly fallenHeroIds: string[];
  readonly nextRestingHeroesUntilMs: Record<string, number>;
  readonly summaryFa: string;
}

export interface BarracksTrainQuoteInput {
  readonly requestedCount: BarracksTrainRequest;
  readonly currentSoldiers: number;
  readonly maxSoldiers?: number;
  readonly availableEnergy: number;
  readonly availableGold: number;
  readonly energyCostPerSoldier?: number;
  readonly goldCostPerSoldier?: number;
}

export interface BarracksTrainQuoteResult {
  readonly ok: boolean;
  readonly countToTrain: number;
  readonly totalGoldCost: number;
  readonly totalEnergyCost: number;
  readonly nextSoldiers: number;
  readonly remainingGold: number;
  readonly remainingEnergy: number;
  readonly reasonFa: string | null;
}

export interface AtomicBarracksTrainInput extends BarracksTrainQuoteInput {
  readonly lastActionTimestampMs?: number;
  readonly nowMs?: number;
  readonly minCooldownMs?: number;
}

export interface AtomicBarracksTrainResult extends BarracksTrainQuoteResult {
  readonly blockedByDoubleTap: boolean;
  readonly nextActionTimestampMs: number;
}

function finiteOr(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function toSafeInt(value: unknown, min: number, max: number, fallback = min): number {
  const num = finiteOr(value, fallback);
  return Math.round(clamp(num, min, max));
}

function isFormationRow(value: unknown): value is DungeonFormationRow {
  return value === 'frontline' || value === 'midline' || value === 'backline';
}

function sanitizeSaveId(saveId: string): string {
  if (typeof saveId !== 'string') return '';
  return saveId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
}

export function getDungeonSquadPrepStorageKey(saveId: string): string {
  const clean = sanitizeSaveId(saveId);
  return `${DUNGEON_SQUAD_PREP_STORAGE_PREFIX}${clean}`;
}

export function createEmptyFormationCounts(): DungeonFormationCounts {
  return {
    frontline: 0,
    midline: 0,
    backline: 0,
  };
}

/**
 * Distributes `totalSoldiers` across frontline (~45%), midline (~30%), backline (~25%)
 * so integer totals match exactly.
 */
export function distributeSoldiersAcrossRows(totalSoldiers: number): DungeonFormationCounts {
  const safeTotal = toSafeInt(totalSoldiers, 0, MAX_VILLAGE_SOLDIERS * 4, 0);
  if (safeTotal === 0) {
    return createEmptyFormationCounts();
  }
  if (safeTotal === 1) {
    return { frontline: 1, midline: 0, backline: 0 };
  }
  if (safeTotal === 2) {
    return { frontline: 1, midline: 0, backline: 1 };
  }

  const frontline = Math.max(1, Math.round(safeTotal * 0.45));
  const backline = Math.max(1, Math.floor(safeTotal * 0.25));
  const midline = Math.max(0, safeTotal - frontline - backline);
  const diff = safeTotal - (frontline + midline + backline);

  return {
    frontline: Math.max(0, frontline + diff),
    midline,
    backline,
  };
}

/**
 * Clamps and normalizes any formation counts object so no value is NaN/negative
 * and total deployed soldiers never exceeds `availableSoldiers`.
 */
export function clampFormationCountsToAvailable(
  counts: Partial<DungeonFormationCounts> | null | undefined,
  availableSoldiers: number,
): DungeonFormationCounts {
  const safeCap = toSafeInt(availableSoldiers, 0, MAX_VILLAGE_SOLDIERS * 4, 0);
  let frontline = toSafeInt(counts?.frontline, 0, safeCap, 0);
  let midline = toSafeInt(counts?.midline, 0, safeCap, 0);
  let backline = toSafeInt(counts?.backline, 0, safeCap, 0);

  let overflow = frontline + midline + backline - safeCap;
  if (overflow > 0) {
    const trimBack = Math.min(backline, overflow);
    backline -= trimBack;
    overflow -= trimBack;
  }
  if (overflow > 0) {
    const trimMid = Math.min(midline, overflow);
    midline -= trimMid;
    overflow -= trimMid;
  }
  if (overflow > 0) {
    frontline = Math.max(0, frontline - overflow);
  }

  return { frontline, midline, backline };
}

/**
 * Adjusts one formation row by `delta` (+1 / -1 / etc.) while keeping totals inside `[0, availableSoldiers]`.
 */
export function adjustFormationRowCount(
  counts: DungeonFormationCounts,
  row: DungeonFormationRow,
  delta: number,
  availableSoldiers: number,
): DungeonFormationCounts {
  const safeAvailable = toSafeInt(availableSoldiers, 0, MAX_VILLAGE_SOLDIERS * 4, 0);
  const normalized = clampFormationCountsToAvailable(counts, safeAvailable);
  const safeDelta = Math.trunc(finiteOr(delta, 0));
  if (safeDelta === 0) return normalized;

  const currentTotal = normalized.frontline + normalized.midline + normalized.backline;
  if (safeDelta > 0) {
    const freeSlots = Math.max(0, safeAvailable - currentTotal);
    const added = Math.min(freeSlots, safeDelta);
    return {
      ...normalized,
      [row]: normalized[row] + added,
    };
  }

  const nextVal = Math.max(0, normalized[row] + safeDelta);
  return {
    ...normalized,
    [row]: nextVal,
  };
}

export function resolveDefaultHeroFormationRow(hero: Pick<Hero, 'heroClass' | 'role'>): DungeonFormationRow {
  const role = resolveHeroRole(hero.heroClass, hero.role);
  if (role === 'guardian' || role === 'warrior') return 'frontline';
  if (role === 'mage') return 'backline';
  return 'midline';
}

export function getActiveRestingHeroIds(
  restingHeroesUntilMs: Readonly<Record<string, number>> | null | undefined,
  nowMs = Date.now(),
): string[] {
  if (!restingHeroesUntilMs || typeof restingHeroesUntilMs !== 'object') return [];
  const safeNow = finiteOr(nowMs, Date.now());
  const active: string[] = [];
  for (const [heroId, untilMs] of Object.entries(restingHeroesUntilMs)) {
    if (heroId && typeof untilMs === 'number' && Number.isFinite(untilMs) && untilMs > safeNow) {
      active.push(heroId);
    }
  }
  return active;
}

/**
 * Smart one-tap formation autofill that respects available soldiers and avoids resting heroes
 * unless all heroes are resting (anti-soft-lock guarantee).
 */
export function autoFillDungeonSquadFormation(params: {
  readonly heroes: readonly Hero[];
  readonly availableSoldiers: number;
  readonly maxHeroes?: number;
  readonly restingHeroIds?: readonly string[];
}): {
  selectedHeroIds: string[];
  heroFormationRows: Record<string, DungeonFormationRow>;
  formationCounts: DungeonFormationCounts;
} {
  const maxHeroes = toSafeInt(params.maxHeroes, 1, MAX_DUNGEON_SQUAD_HEROES, MAX_DUNGEON_SQUAD_HEROES);
  const safeHeroes = Array.isArray(params.heroes) ? params.heroes : [];
  const restingSet = new Set(params.restingHeroIds ?? []);

  const sortedByPower = safeHeroes
    .slice()
    .sort((a, b) => finiteOr(b?.power, 0) - finiteOr(a?.power, 0));

  const restedHeroes = sortedByPower.filter((h) => h && !restingSet.has(h.id));
  // Anti-soft-lock: if every hero is resting, fall back to the strongest heroes anyway.
  const candidatePool = restedHeroes.length > 0 ? restedHeroes : sortedByPower;
  const chosen = candidatePool.slice(0, maxHeroes);

  const heroFormationRows: Record<string, DungeonFormationRow> = {};
  const selectedHeroIds: string[] = [];
  for (let i = 0; i < chosen.length; i += 1) {
    const hero = chosen[i];
    if (!hero?.id) continue;
    selectedHeroIds.push(hero.id);
    heroFormationRows[hero.id] = resolveDefaultHeroFormationRow(hero);
  }

  const formationCounts = distributeSoldiersAcrossRows(params.availableSoldiers);

  return {
    selectedHeroIds,
    heroFormationRows,
    formationCounts,
  };
}

/**
 * Computes real mechanical multipliers for the 3-row formation.
 * While at least one unit remains alive on the frontline, backline takes significantly less damage
 * and receives a ranged attack bonus. If the frontline collapses, backline becomes exposed!
 */
export function computeFormationCombatModifiers(params: {
  readonly formationCounts: DungeonFormationCounts;
  readonly heroFormationRows?: Readonly<Record<string, DungeonFormationRow>>;
  readonly selectedHeroIds?: readonly string[];
  readonly aliveFrontlineCount?: number;
}): DungeonFormationCombatModifiers {
  const frontlineSoldiers = toSafeInt(params.formationCounts?.frontline, 0, MAX_VILLAGE_SOLDIERS * 4, 0);
  let frontlineHeroes = 0;
  if (params.heroFormationRows && params.selectedHeroIds) {
    for (let i = 0; i < params.selectedHeroIds.length; i += 1) {
      const id = params.selectedHeroIds[i];
      if (params.heroFormationRows[id] === 'frontline') frontlineHeroes += 1;
    }
  }

  const configuredFrontline = frontlineSoldiers + frontlineHeroes;
  const hasActiveFrontline =
    typeof params.aliveFrontlineCount === 'number' && Number.isFinite(params.aliveFrontlineCount)
      ? params.aliveFrontlineCount > 0
      : configuredFrontline > 0;

  return {
    hasActiveFrontline,
    frontlineDamageTakenMult: FORMATION_ROW_META.frontline.damageTakenMult,
    midlineDamageTakenMult: FORMATION_ROW_META.midline.damageTakenMult,
    backlineDamageTakenMult: hasActiveFrontline ? FORMATION_ROW_META.backline.damageTakenMult : 1.18,
    frontlineMeleeBonusMult: FORMATION_ROW_META.frontline.meleeBonusMult,
    midlineAttackBonusMult: 1.0,
    backlineRangedBonusMult: hasActiveFrontline ? FORMATION_ROW_META.backline.rangedBonusMult : 1.02,
  };
}

export function computeRecommendedDungeonPower(
  dungeonRecommendedLevel: number,
  explicitEnemyPower?: number,
): number {
  const safeLevel = toSafeInt(dungeonRecommendedLevel, 1, 999, 1);
  if (typeof explicitEnemyPower === 'number' && Number.isFinite(explicitEnemyPower) && explicitEnemyPower > 0) {
    return Math.max(40, Math.round(explicitEnemyPower));
  }
  return Math.max(60, Math.round(90 + (safeLevel - 1) * 55));
}

export function computeDispatchEnergyCosts(totalSoldiersSent: number): {
  battleEnergyCost: number;
  storedEnergyCost: number;
} {
  const safeSoldiers = toSafeInt(totalSoldiersSent, 0, MAX_VILLAGE_SOLDIERS * 4, 0);
  return {
    battleEnergyCost: DUNGEON_DISPATCH_BATTLE_ENERGY_BASE,
    // Solo-hero fallback costs 0 stored energy so low stored energy never soft-locks the player.
    storedEnergyCost: safeSoldiers > 0 ? safeSoldiers * DUNGEON_DISPATCH_STORED_ENERGY_PER_SOLDIER : 0,
  };
}

export function evaluateDungeonSquadReadiness(
  input: EvaluateDungeonSquadInput,
): DungeonSquadReadinessResult {
  const safeAvailableSoldiers = toSafeInt(input.availableSoldiers, 0, MAX_VILLAGE_SOLDIERS * 4, 0);
  const safeBattleEnergy = Math.max(0, finiteOr(input.currentBattleEnergy, 0));
  const safeStoredEnergy = Math.max(0, finiteOr(input.currentStoredEnergy, 0));
  const heroes = Array.isArray(input.heroes) ? input.heroes : [];
  const heroById = new Map<string, Hero>();
  for (let i = 0; i < heroes.length; i += 1) {
    if (heroes[i]?.id) heroById.set(heroes[i].id, heroes[i]);
  }

  const uniqueSelectedIds: string[] = [];
  const seen = new Set<string>();
  for (const id of input.selectedHeroIds ?? []) {
    if (!id || seen.has(id) || !heroById.has(id)) continue;
    seen.add(id);
    uniqueSelectedIds.push(id);
    if (uniqueSelectedIds.length >= MAX_DUNGEON_SQUAD_HEROES) break;
  }

  // Ensure valid formation map for selected heroes
  const heroFormationRows: Record<string, DungeonFormationRow> = {};
  let heroesPower = 0;
  let frontlineHeroes = 0;
  let backlineHeroes = 0;
  const restingSet = new Set(input.restingHeroIds ?? []);
  let restingSelectedCount = 0;

  for (let i = 0; i < uniqueSelectedIds.length; i += 1) {
    const id = uniqueSelectedIds[i];
    const hero = heroById.get(id)!;
    const rawRow = input.heroFormationRows?.[id];
    const row = isFormationRow(rawRow) ? rawRow : resolveDefaultHeroFormationRow(hero);
    heroFormationRows[id] = row;
    const baseHeroPower = Math.max(10, finiteOr(hero.power, 20));
    const isResting = restingSet.has(id);
    if (isResting) restingSelectedCount += 1;
    // Resting heroes fight slightly fatigued instead of blocking entry
    heroesPower += Math.round(baseHeroPower * (isResting ? 0.85 : 1));
    if (row === 'frontline') frontlineHeroes += 1;
    else if (row === 'backline') backlineHeroes += 1;
  }

  const formationCounts = clampFormationCountsToAvailable(
    input.formationCounts,
    safeAvailableSoldiers,
  );
  const totalSoldiersSent =
    formationCounts.frontline + formationCounts.midline + formationCounts.backline;

  const soldiersPower =
    formationCounts.frontline * SOLDIER_UNIT_POWER_VALUE * FORMATION_ROW_META.frontline.powerWeight +
    formationCounts.midline * SOLDIER_UNIT_POWER_VALUE * FORMATION_ROW_META.midline.powerWeight +
    formationCounts.backline * SOLDIER_UNIT_POWER_VALUE * FORMATION_ROW_META.backline.powerWeight;
  const roundedSoldiersPower = Math.round(soldiersPower);

  const hasFrontline = formationCounts.frontline + frontlineHeroes > 0;
  const hasBackline = formationCounts.backline + backlineHeroes > 0;
  // Balanced frontline + backline synergy grants +8% formation power bonus
  const formationSynergyPower =
    hasFrontline && hasBackline
      ? Math.round((heroesPower + roundedSoldiersPower) * 0.08)
      : hasFrontline
        ? Math.round((heroesPower + roundedSoldiersPower) * 0.03)
        : 0;

  const totalSquadPower = Math.max(0, heroesPower + roundedSoldiersPower + formationSynergyPower);
  const recommendedPower = computeRecommendedDungeonPower(
    input.dungeonRecommendedLevel,
    input.dungeonEnemyPower,
  );
  const powerDeficitMultiplier = computePowerDeficitMultiplier(totalSquadPower, recommendedPower);

  const powerRatio = recommendedPower > 0 ? totalSquadPower / recommendedPower : 1;
  let riskLevel: SquadRiskLevel;
  let riskLabelFa: 'کم‌خطر' | 'متعادل' | 'پرخطر';
  if (powerRatio >= 1.15) {
    riskLevel = 'low';
    riskLabelFa = 'کم‌خطر';
  } else if (powerRatio >= 0.8) {
    riskLevel = 'balanced';
    riskLabelFa = 'متعادل';
  } else {
    riskLevel = 'high';
    riskLabelFa = 'پرخطر';
  }

  const { battleEnergyCost, storedEnergyCost } = computeDispatchEnergyCosts(totalSoldiersSent);
  const canAffordBattleEnergy = safeBattleEnergy >= battleEnergyCost;
  const canAffordStoredEnergy = safeStoredEnergy >= storedEnergyCost;
  const canAffordDispatch =
    uniqueSelectedIds.length > 0 && canAffordBattleEnergy && canAffordStoredEnergy;
  const isSoloHeroFallback = totalSoldiersSent === 0;

  const warningsFa: string[] = [];
  if (uniqueSelectedIds.length === 0) {
    warningsFa.push('حداقل یک قهرمان را برای فرماندهی تیم انتخاب کنید.');
  }
  if (safeAvailableSoldiers === 0) {
    warningsFa.push('هیچ سرباز فعالی در شهر ندارید؛ می‌توانید با قهرمانان وارد شوید یا از سربازخانه نیرو بسازید.');
  } else if (totalSoldiersSent === 0) {
    warningsFa.push('اعزام تک‌قهرمان بدون سرباز همراه است و خطر تلفات بالا می‌رود.');
  }
  if (!hasFrontline && totalSoldiersSent + uniqueSelectedIds.length > 0) {
    warningsFa.push('خط مقدم خالی است؛ نیروهای پشتیبان آسیب بیشتری دریافت می‌کنند.');
  }
  if (restingSelectedCount > 0) {
    warningsFa.push('یکی یا چند قهرمان در حال استراحت‌اند و با ۱۵٪ کاهش توان می‌جنگند.');
  }
  if (!canAffordBattleEnergy) {
    warningsFa.push(`انرژی نبرد کافی نیست (نیاز: ${battleEnergyCost.toLocaleString('fa-IR')}).`);
  }
  if (!canAffordStoredEnergy) {
    warningsFa.push(
      `انرژی ذخیره سیاره برای اعزام این تعداد سرباز کافی نیست (نیاز: ${storedEnergyCost.toLocaleString('fa-IR')}).`,
    );
  }
  if (riskLevel === 'high' && uniqueSelectedIds.length > 0) {
    warningsFa.push('قدرت تیم کمتر از حد پیشنهادی دانجن است؛ آرایش پرخطر محسوب می‌شود.');
  }

  const combatModifiers = computeFormationCombatModifiers({
    formationCounts,
    heroFormationRows,
    selectedHeroIds: uniqueSelectedIds,
  });

  return {
    selectedHeroIds: uniqueSelectedIds,
    heroFormationRows,
    formationCounts,
    totalSoldiersSent,
    heroesPower,
    soldiersPower: roundedSoldiersPower,
    formationSynergyPower,
    totalSquadPower,
    recommendedPower,
    powerDeficitMultiplier,
    riskLevel,
    riskLabelFa,
    battleEnergyCost,
    storedEnergyCost,
    battleEnergyLabelFa: 'انرژی نبرد',
    storedEnergyLabelFa: 'انرژی ذخیره',
    canAffordBattleEnergy,
    canAffordStoredEnergy,
    canAffordDispatch,
    isSoloHeroFallback,
    warningsFa,
    combatModifiers,
  };
}

/**
 * Builds a backward-compatible DungeonDeploymentConfig from the tactical prep state.
 */
export function buildDungeonDeploymentFromPrep(
  readiness: DungeonSquadReadinessResult,
  targetFloor = 1,
): DungeonDeploymentConfig {
  const isSolo = readiness.totalSoldiersSent === 0;
  return {
    mode: isSolo ? 'solo_hero' : 'hero_army',
    heroIds: readiness.selectedHeroIds.slice(),
    armySoldiersSent: readiness.totalSoldiersSent,
    mercenaryCount: 0,
    mercenaryGoldCost: 0,
    xpMultiplier: isSolo ? 1.35 : 1.0,
    bonusPower: readiness.formationSynergyPower,
    targetFloor: toSafeInt(targetFloor, 1, 999, 1),
    formationCounts: { ...readiness.formationCounts },
    heroFormationRows: { ...readiness.heroFormationRows },
    dispatchBattleEnergyCost: readiness.battleEnergyCost,
    dispatchStoredEnergyCost: readiness.storedEnergyCost,
  };
}

/**
 * Resolves real post-dungeon casualties:
 * - Deducts fallen soldiers from `villageSoldiers` first, then `nativeRaceSoldiers`.
 * - Never allows soldier counts to become negative.
 * - Never deletes heroes permanently; marks fallen heroes with a temporary resting timestamp.
 */
export function resolveDungeonCasualties(
  input: ResolveDungeonCasualtiesInput,
): ResolveDungeonCasualtiesResult {
  const safeVillage = toSafeInt(input.villageSoldiers, 0, MAX_VILLAGE_SOLDIERS * 4, 0);
  const nextNative: Record<string, number> = {};
  let nativeTotal = 0;
  if (input.nativeRaceSoldiers && typeof input.nativeRaceSoldiers === 'object') {
    for (const [raceId, rawCount] of Object.entries(input.nativeRaceSoldiers)) {
      const safeCount = toSafeInt(rawCount, 0, 200, 0);
      if (safeCount > 0) {
        nextNative[raceId] = safeCount;
        nativeTotal += safeCount;
      }
    }
  }

  const maxAvailableToLose = safeVillage + nativeTotal;
  const safeDeployed = toSafeInt(input.soldiersDeployed, 0, maxAvailableToLose, 0);
  const rawLost = toSafeInt(input.soldiersLostInRun, 0, safeDeployed, 0);
  const soldiersLostApplied = Math.min(rawLost, maxAvailableToLose);

  let remainingToDeduct = soldiersLostApplied;
  const villageSoldiersLost = Math.min(safeVillage, remainingToDeduct);
  const nextVillageSoldiers = Math.max(0, safeVillage - villageSoldiersLost);
  remainingToDeduct -= villageSoldiersLost;

  let nativeSoldiersLost = 0;
  if (remainingToDeduct > 0) {
    const raceKeys = Object.keys(nextNative).sort();
    for (let i = 0; i < raceKeys.length && remainingToDeduct > 0; i += 1) {
      const key = raceKeys[i];
      const available = nextNative[key] ?? 0;
      const deducted = Math.min(available, remainingToDeduct);
      if (deducted > 0) {
        const left = available - deducted;
        if (left > 0) nextNative[key] = left;
        else delete nextNative[key];
        nativeSoldiersLost += deducted;
        remainingToDeduct -= deducted;
      }
    }
  }

  const remainingNativeTotal = Object.values(nextNative).reduce((sum, n) => sum + n, 0);
  const remainingTotalSoldiers = nextVillageSoldiers + remainingNativeTotal;

  // Heroes are NEVER deleted permanently — fallen heroes only get a temporary rest window.
  const nowMs = finiteOr(input.nowMs, Date.now());
  const deployedSet = new Set(input.deployedHeroIds ?? []);
  const fallenHeroSet = new Set<string>();
  for (const id of input.fallenHeroIds ?? []) {
    if (id && (deployedSet.size === 0 || deployedSet.has(id))) {
      fallenHeroSet.add(id);
    }
  }
  const fallenHeroIds = Array.from(fallenHeroSet);

  const nextRestingHeroesUntilMs: Record<string, number> = {};
  if (input.existingRestingHeroesUntilMs && typeof input.existingRestingHeroesUntilMs === 'object') {
    for (const [id, until] of Object.entries(input.existingRestingHeroesUntilMs)) {
      if (id && typeof until === 'number' && Number.isFinite(until) && until > nowMs) {
        nextRestingHeroesUntilMs[id] = Math.round(until);
      }
    }
  }
  for (const id of fallenHeroIds) {
    nextRestingHeroesUntilMs[id] = Math.round(nowMs + DUNGEON_HERO_REST_DURATION_MS);
  }

  const summaryFa = buildDungeonCasualtySummaryFa({
    soldiersLostApplied,
    remainingTotalSoldiers,
    fallenHeroesCount: fallenHeroIds.length,
  });

  return {
    soldiersLostApplied,
    villageSoldiersLost,
    nativeSoldiersLost,
    nextVillageSoldiers,
    nextNativeRaceSoldiers: nextNative,
    remainingTotalSoldiers,
    fallenHeroIds,
    nextRestingHeroesUntilMs,
    summaryFa,
  };
}

export function buildDungeonCasualtySummaryFa(params: {
  readonly soldiersLostApplied: number;
  readonly remainingTotalSoldiers: number;
  readonly fallenHeroesCount?: number;
}): string {
  const lost = toSafeInt(params.soldiersLostApplied, 0, 9999, 0);
  const remaining = toSafeInt(params.remainingTotalSoldiers, 0, 9999, 0);
  const fallenHeroes = toSafeInt(params.fallenHeroesCount, 0, 99, 0);

  const base =
    lost > 0
      ? `تلفات نیروها: ${lost.toLocaleString('fa-IR')} سرباز از دست رفت · باقی‌مانده: ${remaining.toLocaleString('fa-IR')} سرباز`
      : `بدون تلفات سرباز · باقی‌مانده: ${remaining.toLocaleString('fa-IR')} سرباز`;

  if (fallenHeroes > 0) {
    return `${base} · ${fallenHeroes.toLocaleString('fa-IR')} قهرمان نیازمند استراحت کوتاه در شهر`;
  }
  return base;
}

/**
 * Pure cost quote for barracks training (`+1`, `+5`, or `'fill'`).
 * Never produces NaN/negative values and never approves partial unaffordable purchases when requesting 1.
 */
export function computeBarracksTrainQuote(
  input: BarracksTrainQuoteInput,
): BarracksTrainQuoteResult {
  const maxSoldiers = toSafeInt(input.maxSoldiers, 1, 500, MAX_VILLAGE_SOLDIERS);
  const rawCurrent = finiteOr(input.currentSoldiers, Number.NaN);
  const rawEnergy = finiteOr(input.availableEnergy, Number.NaN);
  const rawGold = finiteOr(input.availableGold, Number.NaN);
  const energyCostPerSoldier = toSafeInt(
    input.energyCostPerSoldier,
    0,
    10_000,
    BARRACKS_SOLDIER_ENERGY_COST,
  );
  const goldCostPerSoldier = toSafeInt(
    input.goldCostPerSoldier,
    0,
    100_000,
    BARRACKS_SOLDIER_GOLD_COST,
  );

  if (!Number.isFinite(rawCurrent) || !Number.isFinite(rawEnergy) || !Number.isFinite(rawGold)) {
    return {
      ok: false,
      countToTrain: 0,
      totalGoldCost: 0,
      totalEnergyCost: 0,
      nextSoldiers: 0,
      remainingGold: 0,
      remainingEnergy: 0,
      reasonFa: 'مقادیر منابع نامعتبر است؛ آموزش انجام نشد.',
    };
  }

  const currentSoldiers = Math.max(0, Math.min(maxSoldiers, Math.floor(rawCurrent)));
  const availableEnergy = Math.max(0, Math.floor(rawEnergy));
  const availableGold = Math.max(0, Math.floor(rawGold));
  const freeCapacity = Math.max(0, maxSoldiers - currentSoldiers);

  if (freeCapacity <= 0) {
    return {
      ok: false,
      countToTrain: 0,
      totalGoldCost: 0,
      totalEnergyCost: 0,
      nextSoldiers: currentSoldiers,
      remainingGold: availableGold,
      remainingEnergy: availableEnergy,
      reasonFa: 'ظرفیت سربازخانه تکمیل است.',
    };
  }

  const maxByEnergy =
    energyCostPerSoldier > 0 ? Math.floor(availableEnergy / energyCostPerSoldier) : freeCapacity;
  const maxByGold =
    goldCostPerSoldier > 0 ? Math.floor(availableGold / goldCostPerSoldier) : freeCapacity;
  const maxAffordable = Math.max(0, Math.min(freeCapacity, maxByEnergy, maxByGold));

  const desiredCount =
    input.requestedCount === 'fill'
      ? freeCapacity
      : toSafeInt(input.requestedCount, 1, maxSoldiers, 1);

  if (maxAffordable <= 0) {
    return {
      ok: false,
      countToTrain: 0,
      totalGoldCost: energyCostPerSoldier > 0 ? goldCostPerSoldier : 0,
      totalEnergyCost: energyCostPerSoldier,
      nextSoldiers: currentSoldiers,
      remainingGold: availableGold,
      remainingEnergy: availableEnergy,
      reasonFa: `منابع کافی نیست (هر سرباز: ${goldCostPerSoldier.toLocaleString('fa-IR')} طلا + ${energyCostPerSoldier.toLocaleString('fa-IR')} انرژی ذخیره).`,
    };
  }

  if (input.requestedCount !== 'fill' && maxAffordable < desiredCount) {
    const reqGold = desiredCount * goldCostPerSoldier;
    const reqEnergy = desiredCount * energyCostPerSoldier;
    return {
      ok: false,
      countToTrain: 0,
      totalGoldCost: reqGold,
      totalEnergyCost: reqEnergy,
      nextSoldiers: currentSoldiers,
      remainingGold: availableGold,
      remainingEnergy: availableEnergy,
      reasonFa: `برای آموزش ${desiredCount.toLocaleString('fa-IR')} سرباز به ${reqGold.toLocaleString('fa-IR')} طلا و ${reqEnergy.toLocaleString('fa-IR')} انرژی ذخیره نیاز است.`,
    };
  }

  const countToTrain = input.requestedCount === 'fill' ? maxAffordable : desiredCount;
  const totalGoldCost = countToTrain * goldCostPerSoldier;
  const totalEnergyCost = countToTrain * energyCostPerSoldier;

  return {
    ok: true,
    countToTrain,
    totalGoldCost,
    totalEnergyCost,
    nextSoldiers: currentSoldiers + countToTrain,
    remainingGold: availableGold - totalGoldCost,
    remainingEnergy: availableEnergy - totalEnergyCost,
    reasonFa: null,
  };
}

/**
 * Atomic barracks training execution with Double-Tap protection and NaN/insufficient-resource guards.
 */
export function executeAtomicBarracksTraining(
  input: AtomicBarracksTrainInput,
): AtomicBarracksTrainResult {
  const nowMs = finiteOr(input.nowMs, Date.now());
  const lastActionMs = finiteOr(input.lastActionTimestampMs, 0);
  const minCooldownMs = toSafeInt(
    input.minCooldownMs,
    0,
    5_000,
    BARRACKS_TRAIN_DOUBLE_TAP_COOLDOWN_MS,
  );

  if (lastActionMs > 0 && nowMs - lastActionMs < minCooldownMs) {
    const safeSoldiers = toSafeInt(input.currentSoldiers, 0, MAX_VILLAGE_SOLDIERS, 0);
    const safeGold = Math.max(0, Math.floor(finiteOr(input.availableGold, 0)));
    const safeEnergy = Math.max(0, Math.floor(finiteOr(input.availableEnergy, 0)));
    return {
      ok: false,
      blockedByDoubleTap: true,
      countToTrain: 0,
      totalGoldCost: 0,
      totalEnergyCost: 0,
      nextSoldiers: safeSoldiers,
      remainingGold: safeGold,
      remainingEnergy: safeEnergy,
      nextActionTimestampMs: lastActionMs,
      reasonFa: 'درخواست در حال پردازش است؛ لحظه‌ای صبر کنید.',
    };
  }

  const quote = computeBarracksTrainQuote(input);
  return {
    ...quote,
    blockedByDoubleTap: false,
    nextActionTimestampMs: quote.ok ? nowMs : lastActionMs,
  };
}

function getSafeStorage(explicit?: Storage | null): Storage | null {
  if (explicit !== undefined) return explicit;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Restricted storage environment
  }
  return null;
}

export function loadDungeonSquadPrepState(
  saveId: string,
  storageOverride?: Storage | null,
): PersistedDungeonSquadPrepState | null {
  const key = getDungeonSquadPrepStorageKey(saveId);
  if (key === DUNGEON_SQUAD_PREP_STORAGE_PREFIX) return null;
  const storage = getSafeStorage(storageOverride);
  if (!storage) return null;

  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedDungeonSquadPrepState>;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
      return null;
    }

    const selectedHeroIds = Array.isArray(parsed.selectedHeroIds)
      ? Array.from(
          new Set(
            parsed.selectedHeroIds
              .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
              .map((id) => id.trim().slice(0, 128)),
          ),
        ).slice(0, MAX_DUNGEON_SQUAD_HEROES)
      : [];

    const heroFormationRows: Record<string, DungeonFormationRow> = {};
    if (parsed.heroFormationRows && typeof parsed.heroFormationRows === 'object') {
      for (const [id, row] of Object.entries(parsed.heroFormationRows)) {
        if (id && isFormationRow(row)) {
          heroFormationRows[id] = row;
        }
      }
    }

    const formationCounts: DungeonFormationCounts = {
      frontline: toSafeInt(parsed.formationCounts?.frontline, 0, MAX_VILLAGE_SOLDIERS * 4, 0),
      midline: toSafeInt(parsed.formationCounts?.midline, 0, MAX_VILLAGE_SOLDIERS * 4, 0),
      backline: toSafeInt(parsed.formationCounts?.backline, 0, MAX_VILLAGE_SOLDIERS * 4, 0),
    };

    const restingHeroesUntilMs: Record<string, number> = {};
    if (parsed.restingHeroesUntilMs && typeof parsed.restingHeroesUntilMs === 'object') {
      for (const [id, until] of Object.entries(parsed.restingHeroesUntilMs)) {
        if (id && typeof until === 'number' && Number.isFinite(until) && until > 0) {
          restingHeroesUntilMs[id] = Math.round(until);
        }
      }
    }

    return {
      version: 1,
      selectedHeroIds,
      heroFormationRows,
      formationCounts,
      restingHeroesUntilMs,
      updatedAtMs: Math.max(0, Math.round(finiteOr(parsed.updatedAtMs, 0))),
    };
  } catch {
    return null;
  }
}

export function saveDungeonSquadPrepState(
  saveId: string,
  state: Omit<PersistedDungeonSquadPrepState, 'version' | 'updatedAtMs'> & { updatedAtMs?: number },
  storageOverride?: Storage | null,
): boolean {
  const key = getDungeonSquadPrepStorageKey(saveId);
  if (key === DUNGEON_SQUAD_PREP_STORAGE_PREFIX) return false;
  const storage = getSafeStorage(storageOverride);
  if (!storage) return false;

  const payload: PersistedDungeonSquadPrepState = {
    version: 1,
    selectedHeroIds: Array.from(new Set(state.selectedHeroIds ?? [])).slice(
      0,
      MAX_DUNGEON_SQUAD_HEROES,
    ),
    heroFormationRows: { ...(state.heroFormationRows ?? {}) },
    formationCounts: {
      frontline: toSafeInt(state.formationCounts?.frontline, 0, MAX_VILLAGE_SOLDIERS * 4, 0),
      midline: toSafeInt(state.formationCounts?.midline, 0, MAX_VILLAGE_SOLDIERS * 4, 0),
      backline: toSafeInt(state.formationCounts?.backline, 0, MAX_VILLAGE_SOLDIERS * 4, 0),
    },
    restingHeroesUntilMs: { ...(state.restingHeroesUntilMs ?? {}) },
    updatedAtMs: Math.max(0, Math.round(finiteOr(state.updatedAtMs, Date.now()))),
  };

  try {
    storage.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearDungeonSquadPrepState(
  saveId: string,
  storageOverride?: Storage | null,
): void {
  const key = getDungeonSquadPrepStorageKey(saveId);
  if (key === DUNGEON_SQUAD_PREP_STORAGE_PREFIX) return;
  const storage = getSafeStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage cleanup errors
  }
}
