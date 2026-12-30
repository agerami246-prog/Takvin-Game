import {
  resolveAnimalVisualProfile,
  type AnimalLocomotionType,
  type AnimalRarityTier,
  type AnimalVisualProfile,
} from './animalVisualRegistryEngine';

/**
 * Phase 22 (Wave 5): Animal Taming & Hero Companion Bonding System
 * with Real Combat & Exploration Bonuses.
 *
 * Pure, deterministic, SSR/test-safe engine with zero side effects on import.
 * All numeric inputs are strictly guarded with `Number.isFinite` and bounded.
 * Built on Phase 21 `animalVisualRegistryEngine.ts` while preserving full
 * `schemaVersion: 2` backward compatibility for saves without `tamedCompanions`.
 */

export type CompanionBondTier = 'bonded' | 'loyal' | 'exalted' | 'mythic_soulbound';

export type TamingAttemptReasonCode =
  | 'OK'
  | 'NOT_TAMEABLE'
  | 'HERO_LEVEL_TOO_LOW'
  | 'ALREADY_OWNED';

export interface TamedCompanionRecord {
  readonly companionId: string;
  readonly animalId: string;
  readonly assignedHeroId: string | null;
  readonly bondLevel: number;
  readonly bondXp: number;
  readonly tamedAtMs: number;
  readonly nicknameFa?: string;
}

export interface CompanionCombatAndExplorationBonus {
  readonly attackMultiplier: number;
  readonly defenseMultiplier: number;
  readonly maxHpMultiplier: number;
  readonly explorationSpeedBonus: number;
  readonly lootLuckBonus: number;
  readonly bondTier: CompanionBondTier;
  readonly summaryFa: string;
}

export interface CompanionFollowAnchorOffset {
  readonly sideOffset: number;
  readonly backOffset: number;
  readonly hoverHeightY: number;
  readonly followScale: number;
}

export interface TamingAttemptEvaluation {
  readonly successChance: number;
  readonly canAttempt: boolean;
  readonly requiredHeroLevel: number;
  readonly reasonCode: TamingAttemptReasonCode;
  readonly reasonFa: string;
}

export interface EvaluateTamingAttemptOptions {
  readonly heroLevel: number;
  readonly spiritOrCharmPower?: number;
  readonly ownedAnimalIds?: ReadonlyArray<string>;
}

export interface CreateTamedCompanionOptions {
  readonly assignedHeroId?: string | null;
  readonly nowMs?: number;
  readonly nicknameFa?: string;
}

export interface HeroCompanionDisplayInfo {
  readonly record: TamedCompanionRecord;
  readonly profile: AnimalVisualProfile;
  readonly bonuses: CompanionCombatAndExplorationBonus;
  readonly followAnchor: CompanionFollowAnchorOffset;
  readonly displayNameFa: string;
}

export const MIN_COMPANION_BOND_LEVEL = 1 as const;
export const MAX_COMPANION_BOND_LEVEL = 10 as const;
export const MIN_TAMING_SUCCESS_CHANCE = 0.15 as const;
export const MAX_TAMING_SUCCESS_CHANCE = 0.95 as const;
export const MAX_TAMED_COMPANIONS_PER_SAVE = 60 as const;
export const COMPANION_XP_BASE_PER_LEVEL = 100 as const;

const MAX_COMPANION_ATTACK_MULTIPLIER = 1.45;
const MAX_COMPANION_DEFENSE_MULTIPLIER = 1.4;
const MAX_COMPANION_MAX_HP_MULTIPLIER = 1.35;
const MAX_COMPANION_EXPLORATION_SPEED_BONUS = 0.4;
const MAX_COMPANION_LOOT_LUCK_BONUS = 0.35;
const MAX_STORED_BOND_XP = 10_000_000;
const MAX_NICKNAME_LENGTH = 48;

export const RARITY_REQUIRED_HERO_LEVEL: Readonly<Record<AnimalRarityTier, number>> =
  Object.freeze({
    common: 1,
    uncommon: 2,
    rare: 4,
    epic: 6,
    mythical: 8,
  });

const RARITY_BASE_TAMING_CHANCE: Readonly<Record<AnimalRarityTier, number>> = Object.freeze({
  common: 0.78,
  uncommon: 0.64,
  rare: 0.48,
  epic: 0.34,
  mythical: 0.22,
});

interface RarityCompanionScaling {
  readonly baseAttack: number;
  readonly baseDefense: number;
  readonly baseMaxHp: number;
  readonly baseExplorationSpeed: number;
  readonly baseLootLuck: number;
  readonly stepAttack: number;
  readonly stepDefense: number;
  readonly stepMaxHp: number;
  readonly stepExplorationSpeed: number;
  readonly stepLootLuck: number;
}

const RARITY_BONUS_SCALING: Readonly<Record<AnimalRarityTier, RarityCompanionScaling>> =
  Object.freeze({
    common: Object.freeze({
      baseAttack: 0.03,
      baseDefense: 0.03,
      baseMaxHp: 0.02,
      baseExplorationSpeed: 0.03,
      baseLootLuck: 0.02,
      stepAttack: 0.008,
      stepDefense: 0.007,
      stepMaxHp: 0.006,
      stepExplorationSpeed: 0.007,
      stepLootLuck: 0.006,
    }),
    uncommon: Object.freeze({
      baseAttack: 0.05,
      baseDefense: 0.05,
      baseMaxHp: 0.04,
      baseExplorationSpeed: 0.05,
      baseLootLuck: 0.04,
      stepAttack: 0.01,
      stepDefense: 0.009,
      stepMaxHp: 0.008,
      stepExplorationSpeed: 0.009,
      stepLootLuck: 0.008,
    }),
    rare: Object.freeze({
      baseAttack: 0.08,
      baseDefense: 0.07,
      baseMaxHp: 0.06,
      baseExplorationSpeed: 0.07,
      baseLootLuck: 0.06,
      stepAttack: 0.012,
      stepDefense: 0.011,
      stepMaxHp: 0.01,
      stepExplorationSpeed: 0.011,
      stepLootLuck: 0.01,
    }),
    epic: Object.freeze({
      baseAttack: 0.11,
      baseDefense: 0.1,
      baseMaxHp: 0.08,
      baseExplorationSpeed: 0.09,
      baseLootLuck: 0.08,
      stepAttack: 0.015,
      stepDefense: 0.014,
      stepMaxHp: 0.012,
      stepExplorationSpeed: 0.013,
      stepLootLuck: 0.012,
    }),
    mythical: Object.freeze({
      baseAttack: 0.14,
      baseDefense: 0.13,
      baseMaxHp: 0.11,
      baseExplorationSpeed: 0.1,
      baseLootLuck: 0.1,
      stepAttack: 0.018,
      stepDefense: 0.016,
      stepMaxHp: 0.015,
      stepExplorationSpeed: 0.016,
      stepLootLuck: 0.015,
    }),
  });

const LOCOMOTION_FLAVOR_BONUS: Readonly<
  Record<
    AnimalLocomotionType,
    {
      readonly attack: number;
      readonly defense: number;
      readonly maxHp: number;
      readonly explorationSpeed: number;
      readonly lootLuck: number;
    }
  >
> = Object.freeze({
  avian: Object.freeze({
    attack: 0.005,
    defense: 0,
    maxHp: 0,
    explorationSpeed: 0.01,
    lootLuck: 0.005,
  }),
  floating_spirit: Object.freeze({
    attack: 0.005,
    defense: 0.005,
    maxHp: 0,
    explorationSpeed: 0.01,
    lootLuck: 0.01,
  }),
  quadruped: Object.freeze({
    attack: 0.005,
    defense: 0.005,
    maxHp: 0.005,
    explorationSpeed: 0.005,
    lootLuck: 0,
  }),
  biped_beast: Object.freeze({
    attack: 0.01,
    defense: 0.01,
    maxHp: 0.01,
    explorationSpeed: 0,
    lootLuck: 0.005,
  }),
  serpentine: Object.freeze({
    attack: 0.005,
    defense: 0,
    maxHp: 0,
    explorationSpeed: 0.005,
    lootLuck: 0.01,
  }),
  aquatic: Object.freeze({
    attack: 0,
    defense: 0.005,
    maxHp: 0.005,
    explorationSpeed: 0.005,
    lootLuck: 0.01,
  }),
});

const PERSIAN_DIGITS: ReadonlyArray<string> = Object.freeze([
  '۰',
  '۱',
  '۲',
  '۳',
  '۴',
  '۵',
  '۶',
  '۷',
  '۸',
  '۹',
]);

const NEUTRAL_COMPANION_BONUS: CompanionCombatAndExplorationBonus = Object.freeze({
  attackMultiplier: 1,
  defenseMultiplier: 1,
  maxHpMultiplier: 1,
  explorationSpeedBonus: 0,
  lootLuckBonus: 0,
  bondTier: 'bonded',
  summaryFa: 'بدون همراه فعال',
});

function toPersianDigits(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return String(safe).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const safe = clampFinite(value, min, max, fallback);
  const floored = Math.floor(safe);
  if (floored < min) return min;
  if (floored > max) return max;
  return floored;
}

function roundTo(value: number, decimals: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  return Number.isFinite(rounded) ? rounded : fallback;
}

function sanitizeIdString(raw: unknown): string {
  if (typeof raw !== 'string') {
    return '';
  }
  return raw.trim();
}

function sanitizeNicknameFa(raw: unknown): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim().slice(0, MAX_NICKNAME_LENGTH);
  return trimmed.length > 0 ? trimmed : undefined;
}

function resolveBondTier(bondLevel: number, isMythical: boolean): CompanionBondTier {
  const safeLevel = clampInt(bondLevel, MIN_COMPANION_BOND_LEVEL, MAX_COMPANION_BOND_LEVEL, 1);
  if (isMythical && safeLevel >= 8) {
    return 'mythic_soulbound';
  }
  if (safeLevel >= 7) {
    return 'exalted';
  }
  if (safeLevel >= 4) {
    return 'loyal';
  }
  return 'bonded';
}

function freezeCompanionRecord(record: TamedCompanionRecord): TamedCompanionRecord {
  const nicknameFa = sanitizeNicknameFa(record.nicknameFa);
  return Object.freeze({
    companionId: record.companionId,
    animalId: record.animalId,
    assignedHeroId: record.assignedHeroId,
    bondLevel: record.bondLevel,
    bondXp: record.bondXp,
    tamedAtMs: record.tamedAtMs,
    ...(nicknameFa ? { nicknameFa } : {}),
  });
}

function buildOwnedAnimalIdSet(ownedAnimalIds?: ReadonlyArray<string>): Set<string> {
  const ownedSet = new Set<string>();
  if (!Array.isArray(ownedAnimalIds)) {
    return ownedSet;
  }
  for (let i = 0; i < ownedAnimalIds.length; i += 1) {
    const rawId = ownedAnimalIds[i];
    if (typeof rawId === 'string' && rawId.trim().length > 0) {
      ownedSet.add(resolveAnimalVisualProfile(rawId).animalId);
    }
  }
  return ownedSet;
}

/**
 * Returns the XP required to advance from `bondLevel` to `bondLevel + 1`.
 */
export function getCompanionBondXpForNextLevel(bondLevel: number): number {
  const safeLevel = clampInt(
    bondLevel,
    MIN_COMPANION_BOND_LEVEL,
    MAX_COMPANION_BOND_LEVEL - 1,
    1,
  );
  return safeLevel * COMPANION_XP_BASE_PER_LEVEL;
}

/**
 * Evaluates whether a hero can attempt to tame an animal/mythical creature and computes
 * the deterministic clamped `successChance` in `[0.15, 0.95]` with clear Persian feedback.
 *
 * Rules enforced:
 * - Rejects non-tameable species (`NOT_TAMEABLE`).
 * - Prevents duplicate ownership when already present in `ownedAnimalIds` (`ALREADY_OWNED`).
 * - Enforces rarity-scaled `requiredHeroLevel` (`common: 1`, `uncommon: 2`, `rare: 4`, `epic: 6`, `mythical: 8`).
 */
export function evaluateTamingAttempt(
  animalId: string,
  options: EvaluateTamingAttemptOptions,
): TamingAttemptEvaluation {
  const profile: AnimalVisualProfile = resolveAnimalVisualProfile(animalId);
  const requiredHeroLevel = RARITY_REQUIRED_HERO_LEVEL[profile.rarity] ?? 1;

  const safeHeroLevel =
    typeof options?.heroLevel === 'number' && Number.isFinite(options.heroLevel)
      ? Math.max(0, Math.floor(options.heroLevel))
      : 0;
  const safeSpiritPower =
    typeof options?.spiritOrCharmPower === 'number' && Number.isFinite(options.spiritOrCharmPower)
      ? options.spiritOrCharmPower
      : 0;

  const baseChance = RARITY_BASE_TAMING_CHANCE[profile.rarity] ?? 0.5;
  const levelDelta = safeHeroLevel - requiredHeroLevel;
  const levelAdjustment = clampFinite(levelDelta * 0.02, -0.12, 0.22, 0);
  const spiritAdjustment = clampFinite(safeSpiritPower * 0.0025, -0.25, 0.28, 0);

  const successChance = roundTo(
    clampFinite(
      baseChance + levelAdjustment + spiritAdjustment,
      MIN_TAMING_SUCCESS_CHANCE,
      MAX_TAMING_SUCCESS_CHANCE,
      MIN_TAMING_SUCCESS_CHANCE,
    ),
    4,
    MIN_TAMING_SUCCESS_CHANCE,
  );

  if (!profile.isTameable) {
    return Object.freeze({
      successChance: MIN_TAMING_SUCCESS_CHANCE,
      canAttempt: false,
      requiredHeroLevel,
      reasonCode: 'NOT_TAMEABLE' as const,
      reasonFa: `«${profile.nameFa}» رام‌شدنی نیست و نمی‌تواند به عنوان همراه قهرمان پیوند بخورد.`,
    });
  }

  const ownedSet = buildOwnedAnimalIdSet(options?.ownedAnimalIds);
  if (ownedSet.has(profile.animalId)) {
    return Object.freeze({
      successChance,
      canAttempt: false,
      requiredHeroLevel,
      reasonCode: 'ALREADY_OWNED' as const,
      reasonFa: `«${profile.nameFa}» پیش‌تر رام شده است و در مجموعه همراهان شما حضور دارد.`,
    });
  }

  if (safeHeroLevel < requiredHeroLevel) {
    return Object.freeze({
      successChance,
      canAttempt: false,
      requiredHeroLevel,
      reasonCode: 'HERO_LEVEL_TOO_LOW' as const,
      reasonFa: `برای رام کردن «${profile.nameFa}» حداقل سطح قهرمان ${toPersianDigits(requiredHeroLevel)} نیاز است (سطح فعلی: ${toPersianDigits(safeHeroLevel)}).`,
    });
  }

  const chancePct = Math.round(successChance * 100);
  return Object.freeze({
    successChance,
    canAttempt: true,
    requiredHeroLevel,
    reasonCode: 'OK' as const,
    reasonFa: `آماده رام کردن «${profile.nameFa}» با شانس موفقیت ${toPersianDigits(chancePct)}٪.`,
  });
}

/**
 * Creates a `schemaVersion: 2`-safe, JSON-serializable `TamedCompanionRecord`
 * starting at `bondLevel: 1` and `bondXp: 0`.
 */
export function createTamedCompanionRecord(
  animalId: string,
  options?: CreateTamedCompanionOptions,
): TamedCompanionRecord {
  const profile = resolveAnimalVisualProfile(animalId);
  const tamedAtMs =
    options?.nowMs !== undefined
      ? clampInt(options.nowMs, 0, Number.MAX_SAFE_INTEGER, 0)
      : clampInt(Date.now(), 0, Number.MAX_SAFE_INTEGER, 0);

  const rawHeroId = sanitizeIdString(options?.assignedHeroId);
  const assignedHeroId = rawHeroId.length > 0 ? rawHeroId : null;
  const nicknameFa = sanitizeNicknameFa(options?.nicknameFa);
  const companionId = `companion_${profile.animalId}_${tamedAtMs.toString(36)}`;

  return freezeCompanionRecord({
    companionId,
    animalId: profile.animalId,
    assignedHeroId,
    bondLevel: MIN_COMPANION_BOND_LEVEL,
    bondXp: 0,
    tamedAtMs,
    ...(nicknameFa ? { nicknameFa } : {}),
  });
}

function normalizeCompanionList(
  companions: ReadonlyArray<TamedCompanionRecord> | null | undefined,
): TamedCompanionRecord[] {
  if (!Array.isArray(companions)) {
    return [];
  }
  const seenCompanionIds = new Set<string>();
  const normalized: TamedCompanionRecord[] = [];

  for (let i = 0; i < companions.length; i += 1) {
    const item = companions[i];
    if (!item || typeof item !== 'object') {
      continue;
    }
    const companionId = sanitizeIdString(item.companionId);
    if (!companionId || seenCompanionIds.has(companionId)) {
      continue;
    }
    seenCompanionIds.add(companionId);

    const profile = resolveAnimalVisualProfile(item.animalId);
    const assignedHeroIdRaw = sanitizeIdString(item.assignedHeroId);
    const bondLevel = clampInt(
      item.bondLevel,
      MIN_COMPANION_BOND_LEVEL,
      MAX_COMPANION_BOND_LEVEL,
      MIN_COMPANION_BOND_LEVEL,
    );
    const bondXp =
      bondLevel >= MAX_COMPANION_BOND_LEVEL
        ? 0
        : clampInt(item.bondXp, 0, MAX_STORED_BOND_XP, 0);
    const nicknameFa = sanitizeNicknameFa(item.nicknameFa);

    normalized.push(
      freezeCompanionRecord({
        companionId,
        animalId: profile.animalId,
        assignedHeroId: assignedHeroIdRaw.length > 0 ? assignedHeroIdRaw : null,
        bondLevel,
        bondXp,
        tamedAtMs: clampInt(item.tamedAtMs, 0, Number.MAX_SAFE_INTEGER, 0),
        ...(nicknameFa ? { nicknameFa } : {}),
      }),
    );
  }

  return normalized;
}

/**
 * Immutably assigns `companionId` to `heroId` while automatically unassigning any
 * previous companion bound to that same hero (strictly 1 active companion per hero).
 * Passing `heroId: null` cleanly unassigns the target companion.
 */
export function assignCompanionToHero(
  companions: ReadonlyArray<TamedCompanionRecord>,
  companionId: string,
  heroId: string | null,
): ReadonlyArray<TamedCompanionRecord> {
  const normalized = normalizeCompanionList(companions);
  const cleanCompanionId = sanitizeIdString(companionId);
  if (!cleanCompanionId) {
    return Object.freeze(normalized);
  }

  const targetExists = normalized.some((entry) => entry.companionId === cleanCompanionId);
  if (!targetExists) {
    return Object.freeze(normalized);
  }

  const cleanHeroId = heroId === null ? null : sanitizeIdString(heroId) || null;

  const updated = normalized.map((entry) => {
    if (entry.companionId === cleanCompanionId) {
      if (entry.assignedHeroId === cleanHeroId) {
        return entry;
      }
      return freezeCompanionRecord({
        ...entry,
        assignedHeroId: cleanHeroId,
      });
    }

    if (cleanHeroId !== null && entry.assignedHeroId === cleanHeroId) {
      return freezeCompanionRecord({
        ...entry,
        assignedHeroId: null,
      });
    }

    return entry;
  });

  return Object.freeze(updated);
}

/**
 * Safely increments a companion's `bondXp` and levels `bondLevel` cleanly up to
 * max level `10`. Guards non-finite (`NaN`/`Infinity`) and negative/zero inputs.
 */
export function addCompanionBondXp(
  record: TamedCompanionRecord,
  deltaXp: number,
): TamedCompanionRecord {
  const profile = resolveAnimalVisualProfile(record?.animalId);
  const companionId = sanitizeIdString(record?.companionId) || `companion_${profile.animalId}_0`;
  const assignedHeroId = sanitizeIdString(record?.assignedHeroId) || null;
  const tamedAtMs = clampInt(record?.tamedAtMs, 0, Number.MAX_SAFE_INTEGER, 0);
  const nicknameFa = sanitizeNicknameFa(record?.nicknameFa);

  let bondLevel = clampInt(
    record?.bondLevel,
    MIN_COMPANION_BOND_LEVEL,
    MAX_COMPANION_BOND_LEVEL,
    MIN_COMPANION_BOND_LEVEL,
  );
  let bondXp =
    bondLevel >= MAX_COMPANION_BOND_LEVEL
      ? 0
      : clampInt(record?.bondXp, 0, MAX_STORED_BOND_XP, 0);

  if (typeof deltaXp !== 'number' || !Number.isFinite(deltaXp) || deltaXp <= 0) {
    return freezeCompanionRecord({
      companionId,
      animalId: profile.animalId,
      assignedHeroId,
      bondLevel,
      bondXp,
      tamedAtMs,
      ...(nicknameFa ? { nicknameFa } : {}),
    });
  }

  if (bondLevel >= MAX_COMPANION_BOND_LEVEL) {
    return freezeCompanionRecord({
      companionId,
      animalId: profile.animalId,
      assignedHeroId,
      bondLevel: MAX_COMPANION_BOND_LEVEL,
      bondXp: 0,
      tamedAtMs,
      ...(nicknameFa ? { nicknameFa } : {}),
    });
  }

  const safeGain = Math.floor(Math.min(deltaXp, MAX_STORED_BOND_XP));
  if (safeGain <= 0) {
    return freezeCompanionRecord({
      companionId,
      animalId: profile.animalId,
      assignedHeroId,
      bondLevel,
      bondXp,
      tamedAtMs,
      ...(nicknameFa ? { nicknameFa } : {}),
    });
  }

  bondXp = Math.min(MAX_STORED_BOND_XP, bondXp + safeGain);

  while (bondLevel < MAX_COMPANION_BOND_LEVEL) {
    const threshold = getCompanionBondXpForNextLevel(bondLevel);
    if (bondXp < threshold) {
      break;
    }
    bondXp -= threshold;
    bondLevel += 1;
  }

  if (bondLevel >= MAX_COMPANION_BOND_LEVEL) {
    bondLevel = MAX_COMPANION_BOND_LEVEL;
    bondXp = 0;
  }

  return freezeCompanionRecord({
    companionId,
    animalId: profile.animalId,
    assignedHeroId,
    bondLevel,
    bondXp,
    tamedAtMs,
    ...(nicknameFa ? { nicknameFa } : {}),
  });
}

/**
 * Computes balanced, deterministic combat multipliers and exploration/loot bonuses
 * scaled smoothly by animal `rarity` (`common` -> `mythical`) and `bondLevel` (`1..10`).
 * Returns neutral `1.0` multipliers and `0` exploration/loot bonuses for `null`/`undefined`.
 */
export function computeCompanionBonuses(
  record: TamedCompanionRecord | null | undefined,
): CompanionCombatAndExplorationBonus {
  if (!record || typeof record !== 'object') {
    return NEUTRAL_COMPANION_BONUS;
  }

  const profile = resolveAnimalVisualProfile(record.animalId);
  const safeBondLevel = clampInt(
    record.bondLevel,
    MIN_COMPANION_BOND_LEVEL,
    MAX_COMPANION_BOND_LEVEL,
    MIN_COMPANION_BOND_LEVEL,
  );
  const bondTier = resolveBondTier(safeBondLevel, profile.isMythical);
  const scaling = RARITY_BONUS_SCALING[profile.rarity] ?? RARITY_BONUS_SCALING.common;
  const flavor = LOCOMOTION_FLAVOR_BONUS[profile.locomotion] ?? LOCOMOTION_FLAVOR_BONUS.quadruped;

  const levelSteps = safeBondLevel - MIN_COMPANION_BOND_LEVEL;

  const attackMultiplier = roundTo(
    clampFinite(
      1 + scaling.baseAttack + flavor.attack + levelSteps * scaling.stepAttack,
      1,
      MAX_COMPANION_ATTACK_MULTIPLIER,
      1,
    ),
    4,
    1,
  );
  const defenseMultiplier = roundTo(
    clampFinite(
      1 + scaling.baseDefense + flavor.defense + levelSteps * scaling.stepDefense,
      1,
      MAX_COMPANION_DEFENSE_MULTIPLIER,
      1,
    ),
    4,
    1,
  );
  const maxHpMultiplier = roundTo(
    clampFinite(
      1 + scaling.baseMaxHp + flavor.maxHp + levelSteps * scaling.stepMaxHp,
      1,
      MAX_COMPANION_MAX_HP_MULTIPLIER,
      1,
    ),
    4,
    1,
  );
  const explorationSpeedBonus = roundTo(
    clampFinite(
      scaling.baseExplorationSpeed +
        flavor.explorationSpeed +
        levelSteps * scaling.stepExplorationSpeed,
      0,
      MAX_COMPANION_EXPLORATION_SPEED_BONUS,
      0,
    ),
    4,
    0,
  );
  const lootLuckBonus = roundTo(
    clampFinite(
      scaling.baseLootLuck + flavor.lootLuck + levelSteps * scaling.stepLootLuck,
      0,
      MAX_COMPANION_LOOT_LUCK_BONUS,
      0,
    ),
    4,
    0,
  );

  const displayName = sanitizeNicknameFa(record.nicknameFa) ?? profile.nameFa;
  const attackPct = Math.round((attackMultiplier - 1) * 100);
  const explorationPct = Math.round(explorationSpeedBonus * 100);
  const summaryFa = `${displayName} (پیوند سطح ${toPersianDigits(safeBondLevel)}): +${toPersianDigits(attackPct)}٪ حمله • +${toPersianDigits(explorationPct)}٪ اکتشاف`;

  return Object.freeze({
    attackMultiplier,
    defenseMultiplier,
    maxHpMultiplier,
    explorationSpeedBonus,
    lootLuckBonus,
    bondTier,
    summaryFa,
  });
}

/**
 * Resolves a deterministic beside-hero 3D follow anchor so the companion renders cleanly
 * beside the hero without overlapping the hero mesh:
 * - Elevated (`hoverHeightY > 0`) for `'avian'`, `'floating_spirit'`, and winged creatures (e.g., Phoenix).
 * - Ground-aligned (`hoverHeightY === 0`) side/back offset for quadrupeds and ground beasts.
 */
export function resolveCompanionFollowAnchor(animalId: string): CompanionFollowAnchorOffset {
  const profile = resolveAnimalVisualProfile(animalId);
  const followScale = roundTo(
    clampFinite(0.45 + profile.scaleMultiplier * 0.28, 0.4, 1.15, 0.72),
    3,
    0.72,
  );

  if (profile.locomotion === 'avian') {
    return Object.freeze({
      sideOffset: 1.05,
      backOffset: 0.45,
      hoverHeightY: 1.55,
      followScale,
    });
  }

  if (profile.locomotion === 'floating_spirit') {
    return Object.freeze({
      sideOffset: -0.95,
      backOffset: 0.4,
      hoverHeightY: 1.3,
      followScale,
    });
  }

  if (profile.hasWings) {
    return Object.freeze({
      sideOffset: 1.1,
      backOffset: 0.45,
      hoverHeightY: 1.15,
      followScale,
    });
  }

  if (profile.locomotion === 'biped_beast') {
    return Object.freeze({
      sideOffset: -1.2,
      backOffset: 0.55,
      hoverHeightY: 0,
      followScale,
    });
  }

  if (profile.locomotion === 'serpentine') {
    return Object.freeze({
      sideOffset: 1.0,
      backOffset: 0.6,
      hoverHeightY: 0,
      followScale,
    });
  }

  if (profile.locomotion === 'aquatic') {
    return Object.freeze({
      sideOffset: 1.1,
      backOffset: 0.55,
      hoverHeightY: 0,
      followScale,
    });
  }

  return Object.freeze({
    sideOffset: 1.1,
    backOffset: 0.45,
    hoverHeightY: 0,
    followScale,
  });
}

/**
 * Pure helper returning the single active companion assigned to `heroId`, or `null` if none.
 */
export function getAssignedCompanionForHero(
  companions: ReadonlyArray<TamedCompanionRecord> | null | undefined,
  heroId: string | null | undefined,
): TamedCompanionRecord | null {
  const cleanHeroId = sanitizeIdString(heroId);
  if (!cleanHeroId || !Array.isArray(companions)) {
    return null;
  }
  for (let i = 0; i < companions.length; i += 1) {
    const entry = companions[i];
    if (entry && sanitizeIdString(entry.assignedHeroId) === cleanHeroId) {
      return entry;
    }
  }
  return null;
}

/**
 * Pure hero visual display helper combining the hero's assigned companion record,
 * Phase 21 visual profile, combat/exploration bonuses, and follow anchor offset.
 */
export function resolveHeroCompanionDisplay(
  companions: ReadonlyArray<TamedCompanionRecord> | null | undefined,
  heroId: string | null | undefined,
): HeroCompanionDisplayInfo | null {
  const active = getAssignedCompanionForHero(companions, heroId);
  if (!active) {
    return null;
  }
  const profile = resolveAnimalVisualProfile(active.animalId);
  const bonuses = computeCompanionBonuses(active);
  const followAnchor = resolveCompanionFollowAnchor(profile.animalId);
  const displayNameFa = sanitizeNicknameFa(active.nicknameFa) ?? profile.nameFa;

  return Object.freeze({
    record: active,
    profile,
    bonuses,
    followAnchor,
    displayNameFa,
  });
}

/**
 * Sanitizes persisted `tamedCompanions` arrays for `schemaVersion: 2` saves.
 * Defaults cleanly to `[]` when absent/invalid, enforces unique `companionId`s,
 * enforces 1 active companion per hero, and gracefully maps legacy keys (`instanceId`, `bondedHeroId`).
 */
export function sanitizeTamedCompanionRecords(raw: unknown): TamedCompanionRecord[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const seenCompanionIds = new Set<string>();
  const assignedHeroIds = new Set<string>();
  const result: TamedCompanionRecord[] = [];

  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') {
      continue;
    }

    const candidate = item as Partial<TamedCompanionRecord> & {
      instanceId?: unknown;
      bondedHeroId?: unknown;
    };

    const companionId =
      sanitizeIdString(candidate.companionId) || sanitizeIdString(candidate.instanceId);
    if (!companionId || seenCompanionIds.has(companionId)) {
      continue;
    }
    seenCompanionIds.add(companionId);

    const profile = resolveAnimalVisualProfile(
      typeof candidate.animalId === 'string' ? candidate.animalId : undefined,
    );

    let assignedHeroId =
      sanitizeIdString(candidate.assignedHeroId) ||
      sanitizeIdString(candidate.bondedHeroId) ||
      null;
    if (assignedHeroId) {
      if (assignedHeroIds.has(assignedHeroId)) {
        assignedHeroId = null;
      } else {
        assignedHeroIds.add(assignedHeroId);
      }
    }

    const bondLevel = clampInt(
      candidate.bondLevel,
      MIN_COMPANION_BOND_LEVEL,
      MAX_COMPANION_BOND_LEVEL,
      MIN_COMPANION_BOND_LEVEL,
    );
    const bondXp =
      bondLevel >= MAX_COMPANION_BOND_LEVEL
        ? 0
        : clampInt(candidate.bondXp, 0, MAX_STORED_BOND_XP, 0);
    const tamedAtMs = clampInt(candidate.tamedAtMs, 0, Number.MAX_SAFE_INTEGER, 0);
    const nicknameFa = sanitizeNicknameFa(candidate.nicknameFa);

    result.push({
      companionId,
      animalId: profile.animalId,
      assignedHeroId,
      bondLevel,
      bondXp,
      tamedAtMs,
      ...(nicknameFa ? { nicknameFa } : {}),
    });

    if (result.length >= MAX_TAMED_COMPANIONS_PER_SAVE) {
      break;
    }
  }

  return result;
}
