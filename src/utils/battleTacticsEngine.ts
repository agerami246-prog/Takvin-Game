/**
 * Pure, deterministic tactical battle engine for Takvin (BattleArena).
 * Zero side effects on import, zero window/document/WebGL dependencies.
 * All numeric inputs are guarded with Number.isFinite and outputs are safely clamped.
 */

import {
  computeBalancedEnemyStats,
  type CombatDifficultyTier,
} from './heroHunterDungeonBalanceEngine';
import {
  createDungeonBossBlackboard,
  evaluateDungeonBossBehaviorInPlace,
  type DungeonBossBlackboard,
  type DungeonBossTacticId,
  type DungeonBossTargetRow,
  type SeededRngState,
} from './takvinAi/takvinTacticalBehaviorTree';

export type BattleActionType = 'attack' | 'skill' | 'defend' | 'retreat';

export interface BattleActionDescriptor {
  id: BattleActionType;
  labelFa: string;
  shortHintFa: string;
  tooltipFa: string;
}

export const BATTLE_ACTION_DESCRIPTORS: Record<BattleActionType, BattleActionDescriptor> = {
  attack: {
    id: 'attack',
    labelFa: 'حمله',
    shortHintFa: 'آسیب مستقیم و پایدار',
    tooltipFa: 'آسیب مستقیم و پایدار به صف دشمن وارد می‌کند و انرژی را اندکی پر می‌سازد.',
  },
  skill: {
    id: 'skill',
    labelFa: 'مهارت',
    shortHintFa: 'ضربه ویژه · انرژی/بازیابی',
    tooltipFa: 'ضربه ویژه و قدرتمند با افکت انفجاری؛ نیازمند انرژی و دارای زمان بازیابی است.',
  },
  defend: {
    id: 'defend',
    labelFa: 'دفاع',
    shortHintFa: 'کاهش آسیب + سپر/ترمیم',
    tooltipFa: 'آسیب دریافتی این نوبت را ۶۵٪ کاهش می‌دهد و سپر و بخشی از سلامت تیم را بازیابی می‌کند.',
  },
  retreat: {
    id: 'retreat',
    labelFa: 'عقب‌نشینی',
    shortHintFa: 'خروج امن و حفظ نیرو',
    tooltipFa: 'خروج امن و تاکتیکی از نبرد با حفظ نیروهای باقی‌مانده به جای نابودی کامل.',
  },
};

export const DEFAULT_SKILL_ENERGY_COST = 35;
export const DEFAULT_SKILL_COOLDOWN_TURNS = 2;
export const DEFAULT_MAX_BATTLE_ENERGY = 100;
export const DEFAULT_STARTING_BATTLE_ENERGY = 70;
export const DEFAULT_ATTACK_ENERGY_GAIN = 15;
export const DEFAULT_DEFEND_ENERGY_GAIN = 20;
export const DEFAULT_DEFEND_DAMAGE_REDUCTION = 0.65;
export const DEFAULT_DEFEND_HEAL_RATIO = 0.14;

export interface BattleTacticalState {
  energy: number;
  maxEnergy: number;
  skillCooldownTurns: number;
  skillMaxCooldownTurns: number;
  skillEnergyCost: number;
  defendActive: boolean;
  defendDamageReduction: number;
  activeShieldBonus: number;
}

export interface SkillAvailability {
  available: boolean;
  reasonFa: string | null;
  cooldownTurns: number;
  energyCost: number;
  currentEnergy: number;
}

export interface BattleActionResolution {
  action: BattleActionType;
  allowed: boolean;
  blockedReasonFa: string | null;
  nextState: BattleTacticalState;
  damageDealt: number;
  healAmount: number;
  shieldGain: number;
  damageReductionRatio: number;
  isSpecialSkill: boolean;
  vfxKind: 'melee_hit' | 'skill_burst' | 'shield_block' | 'retreat';
  logMessageFa: string;
}

export interface TacticalRetreatSummary {
  outcome: 'RETREAT';
  preservedHeroes: number;
  totalHeroes: number;
  preservedSoldiers: number;
  totalSoldiers: number;
  summaryFa: string;
}

export interface FairEnemyBalanceInput {
  squadPower: number;
  squadHp: number;
  stageLevel: number;
  difficultyTier: CombatDifficultyTier;
  rawMaxHp: number;
  rawAttackPower: number;
}

export interface FairEnemyBalanceResult {
  maxHp: number;
  attackPower: number;
  recommendedPower: number;
  estimatedWinChance: number;
}

export interface SafeSoldierStrikeDamageInput {
  heroPower: number;
  soldierMaxHp: number;
  isSpecialSkill: boolean;
  isMelee: boolean;
  maxTargetCap?: number;
}

export interface SafeSoldierStrikeDamageResult {
  damagePerSoldier: number;
  maxTargets: number;
  aoeRadius: number;
}

function finiteOr(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function createInitialBattleTacticalState(
  overrides?: Partial<BattleTacticalState>,
): BattleTacticalState {
  const maxEnergy = Math.max(
    1,
    Math.round(finiteOr(overrides?.maxEnergy, DEFAULT_MAX_BATTLE_ENERGY)),
  );
  const skillEnergyCost = Math.round(
    clamp(
      finiteOr(overrides?.skillEnergyCost, DEFAULT_SKILL_ENERGY_COST),
      1,
      maxEnergy,
    ),
  );
  const skillMaxCooldownTurns = Math.max(
    1,
    Math.round(finiteOr(overrides?.skillMaxCooldownTurns, DEFAULT_SKILL_COOLDOWN_TURNS)),
  );
  const energy = Math.round(
    clamp(
      finiteOr(overrides?.energy, DEFAULT_STARTING_BATTLE_ENERGY),
      0,
      maxEnergy,
    ),
  );
  const skillCooldownTurns = Math.round(
    clamp(finiteOr(overrides?.skillCooldownTurns, 0), 0, skillMaxCooldownTurns),
  );
  const defendDamageReduction = clamp(
    finiteOr(overrides?.defendDamageReduction, DEFAULT_DEFEND_DAMAGE_REDUCTION),
    0.1,
    0.85,
  );
  const activeShieldBonus = Math.max(
    0,
    Math.round(finiteOr(overrides?.activeShieldBonus, 0)),
  );

  return {
    energy,
    maxEnergy,
    skillCooldownTurns,
    skillMaxCooldownTurns,
    skillEnergyCost,
    defendActive: Boolean(overrides?.defendActive),
    defendDamageReduction,
    activeShieldBonus,
  };
}

export function evaluateSkillAvailability(state: BattleTacticalState): SkillAvailability {
  const safeMax = Math.max(1, Math.round(finiteOr(state.maxEnergy, DEFAULT_MAX_BATTLE_ENERGY)));
  const currentEnergy = Math.round(clamp(finiteOr(state.energy, 0), 0, safeMax));
  const energyCost = Math.round(
    clamp(finiteOr(state.skillEnergyCost, DEFAULT_SKILL_ENERGY_COST), 1, safeMax),
  );
  const cooldownTurns = Math.max(0, Math.round(finiteOr(state.skillCooldownTurns, 0)));

  if (cooldownTurns > 0) {
    return {
      available: false,
      reasonFa: `مهارت در حال بازیابی است (${cooldownTurns.toLocaleString('fa-IR')} نوبت باقی‌مانده)`,
      cooldownTurns,
      energyCost,
      currentEnergy,
    };
  }

  if (currentEnergy < energyCost) {
    return {
      available: false,
      reasonFa: `انرژی کافی برای مهارت نیست (نیاز: ${energyCost.toLocaleString('fa-IR')} | فعلی: ${currentEnergy.toLocaleString('fa-IR')})`,
      cooldownTurns,
      energyCost,
      currentEnergy,
    };
  }

  return {
    available: true,
    reasonFa: null,
    cooldownTurns: 0,
    energyCost,
    currentEnergy,
  };
}

export function resolveBattleAction(params: {
  action: BattleActionType;
  state: BattleTacticalState;
  heroName?: string;
  heroAttackPower: number;
  heroDefensePower: number;
  heroClassKey: 'warrior' | 'mage' | 'researcher' | 'guardian';
  livingTeamMaxHp: number;
  damageMultiplier?: number;
  critApplied?: boolean;
  randomRoll?: number;
}): BattleActionResolution {
  const safeState = createInitialBattleTacticalState(params.state);
  const heroLabel =
    typeof params.heroName === 'string' && params.heroName.trim().length > 0
      ? params.heroName.trim()
      : 'قهرمان';
  const safeAtk = Math.max(1, finiteOr(params.heroAttackPower, 25));
  const safeDef = Math.max(1, finiteOr(params.heroDefensePower, 20));
  const safeMaxHp = Math.max(45, finiteOr(params.livingTeamMaxHp, 200));
  const extMult = clamp(finiteOr(params.damageMultiplier, 1), 0.1, 25);
  const roll = clamp(finiteOr(params.randomRoll, 0.5), 0, 1);
  const critMult = params.critApplied ? 1.35 : 1;

  if (params.action === 'retreat') {
    return {
      action: 'retreat',
      allowed: true,
      blockedReasonFa: null,
      nextState: {
        ...safeState,
        defendActive: false,
      },
      damageDealt: 0,
      healAmount: 0,
      shieldGain: 0,
      damageReductionRatio: 0,
      isSpecialSkill: false,
      vfxKind: 'retreat',
      logMessageFa: `🏳️ ${heroLabel} فرمان عقب‌نشینی تاکتیکی داد؛ نیروهای باقی‌مانده حفظ شدند.`,
    };
  }

  if (params.action === 'defend') {
    const nextEnergy = Math.min(safeState.maxEnergy, safeState.energy + DEFAULT_DEFEND_ENERGY_GAIN);
    const nextCooldown = Math.max(0, safeState.skillCooldownTurns - 1);
    const shieldGain = Math.max(10, Math.round(safeDef * 0.45));
    const healBase =
      params.heroClassKey === 'guardian'
        ? Math.round(Math.max(safeMaxHp * 0.18, safeDef * 0.42))
        : Math.round(Math.max(safeMaxHp * DEFAULT_DEFEND_HEAL_RATIO, safeDef * 0.25));
    const healAmount = Math.max(8, Math.min(Math.round(safeMaxHp * 0.3), healBase));
    return {
      action: 'defend',
      allowed: true,
      blockedReasonFa: null,
      nextState: {
        ...safeState,
        energy: nextEnergy,
        skillCooldownTurns: nextCooldown,
        defendActive: true,
        activeShieldBonus: Math.min(99999, safeState.activeShieldBonus + shieldGain),
      },
      damageDealt: 0,
      healAmount,
      shieldGain,
      damageReductionRatio: safeState.defendDamageReduction,
      isSpecialSkill: false,
      vfxKind: 'shield_block',
      logMessageFa: `🛡️ ${heroLabel} موضع دفاعی گرفت (کاهش ۶۵٪ آسیب · +${healAmount.toLocaleString('fa-IR')} بازیابی و سپر +${shieldGain.toLocaleString('fa-IR')})`,
    };
  }

  if (params.action === 'skill') {
    const availability = evaluateSkillAvailability(safeState);
    if (!availability.available) {
      return {
        action: 'skill',
        allowed: false,
        blockedReasonFa: availability.reasonFa,
        nextState: safeState,
        damageDealt: 0,
        healAmount: 0,
        shieldGain: 0,
        damageReductionRatio: 0,
        isSpecialSkill: true,
        vfxKind: 'skill_burst',
        logMessageFa: availability.reasonFa ?? 'مهارت در دسترس نیست.',
      };
    }

    const nextEnergy = Math.max(0, safeState.energy - safeState.skillEnergyCost);
    const nextCooldown = safeState.skillMaxCooldownTurns;

    if (params.heroClassKey === 'guardian') {
      const shieldGain = Math.max(20, Math.round(safeDef * 0.9 * Math.min(extMult, 6)));
      const healAmount = Math.max(
        16,
        Math.min(Math.round(safeMaxHp * 0.38), Math.round(safeDef * 0.65 * Math.min(extMult, 4))),
      );
      const waveDamage = Math.max(8, Math.round(safeAtk * 0.85 * extMult));
      return {
        action: 'skill',
        allowed: true,
        blockedReasonFa: null,
        nextState: {
          ...safeState,
          energy: nextEnergy,
          skillCooldownTurns: nextCooldown,
          defendActive: true,
          activeShieldBonus: Math.min(99999, safeState.activeShieldBonus + shieldGain),
        },
        damageDealt: waveDamage,
        healAmount,
        shieldGain,
        damageReductionRatio: safeState.defendDamageReduction,
        isSpecialSkill: true,
        vfxKind: 'skill_burst',
        logMessageFa: `✨ مهارت ویژه نگهبان ${heroLabel}: سپر مقدس (+${healAmount.toLocaleString('fa-IR')}) و موج ضربه (-${waveDamage.toLocaleString('fa-IR')})`,
      };
    }

    const classFactor =
      params.heroClassKey === 'warrior'
        ? 1.72
        : params.heroClassKey === 'mage'
          ? 1.85
          : 1.65;
    const variance = 0.92 + roll * 0.18;
    const damageDealt = Math.max(
      18,
      Math.round(safeAtk * classFactor * variance * critMult * extMult),
    );
    return {
      action: 'skill',
      allowed: true,
      blockedReasonFa: null,
      nextState: {
        ...safeState,
        energy: nextEnergy,
        skillCooldownTurns: nextCooldown,
        defendActive: false,
      },
      damageDealt,
      healAmount: 0,
      shieldGain: 0,
      damageReductionRatio: 0,
      isSpecialSkill: true,
      vfxKind: 'skill_burst',
      logMessageFa: `✨ مهارت ویژه ${heroLabel} اجرا شد (-${damageDealt.toLocaleString('fa-IR')} آسیب قدرتمند)`,
    };
  }

  // Default: 'attack' (steady direct damage, modest energy gain, ticks cooldown)
  const baseFactor =
    params.heroClassKey === 'warrior'
      ? 1.08
      : params.heroClassKey === 'guardian'
        ? 0.78
        : 0.98;
  const variance = 0.92 + roll * 0.16;
  const damageDealt = Math.max(
    10,
    Math.round(safeAtk * baseFactor * variance * critMult * extMult),
  );
  const nextEnergy = Math.min(safeState.maxEnergy, safeState.energy + DEFAULT_ATTACK_ENERGY_GAIN);
  const nextCooldown = Math.max(0, safeState.skillCooldownTurns - 1);

  return {
    action: 'attack',
    allowed: true,
    blockedReasonFa: null,
    nextState: {
      ...safeState,
      energy: nextEnergy,
      skillCooldownTurns: nextCooldown,
      defendActive: false,
    },
    damageDealt,
    healAmount: 0,
    shieldGain: 0,
    damageReductionRatio: 0,
    isSpecialSkill: false,
    vfxKind: 'melee_hit',
    logMessageFa: `⚔️ ${heroLabel} حمله مستقیم انجام داد (-${damageDealt.toLocaleString('fa-IR')})`,
  };
}

export function applyDefendMitigation(
  rawDamage: number,
  defendActive: boolean,
  reductionRatio = DEFAULT_DEFEND_DAMAGE_REDUCTION,
): number {
  const safeRaw = Math.max(0, finiteOr(rawDamage, 0));
  if (safeRaw === 0) return 0;
  if (!defendActive) return Math.round(safeRaw);
  const safeRatio = clamp(finiteOr(reductionRatio, DEFAULT_DEFEND_DAMAGE_REDUCTION), 0, 0.85);
  return Math.max(1, Math.round(safeRaw * (1 - safeRatio)));
}

export function consumeDefendStance(state: BattleTacticalState): BattleTacticalState {
  return {
    ...createInitialBattleTacticalState(state),
    defendActive: false,
  };
}

export function buildTacticalRetreatSummary(params: {
  livingHeroesCount: number;
  totalHeroesCount: number;
  livingSoldiersCount: number;
  totalSoldiersCount: number;
}): TacticalRetreatSummary {
  const totalHeroes = Math.max(0, Math.round(finiteOr(params.totalHeroesCount, 0)));
  const preservedHeroes = Math.round(
    clamp(finiteOr(params.livingHeroesCount, 0), 0, totalHeroes),
  );
  const totalSoldiers = Math.max(0, Math.round(finiteOr(params.totalSoldiersCount, 0)));
  const preservedSoldiers = Math.round(
    clamp(finiteOr(params.livingSoldiersCount, 0), 0, totalSoldiers),
  );

  return {
    outcome: 'RETREAT',
    preservedHeroes,
    totalHeroes,
    preservedSoldiers,
    totalSoldiers,
    summaryFa: `🏳️ عقب‌نشینی تاکتیکی: ${preservedHeroes.toLocaleString('fa-IR')} قهرمان و ${preservedSoldiers.toLocaleString('fa-IR')} سرباز سالم حفظ شدند.`,
  };
}

/**
 * Computes a fair enemy damage multiplier when a player challenges an encounter
 * below its recommended power (1.0x when matched/stronger, up to 1.85x when severely outmatched).
 */
export function computePowerDeficitMultiplier(
  squadPower: number,
  recommendedPower: number,
): number {
  const safeSquad = Math.max(1, finiteOr(squadPower, 100));
  const safeRec = Math.max(1, finiteOr(recommendedPower, 100));
  if (safeSquad >= safeRec) return 1;
  const deficitRatio = (safeRec - safeSquad) / safeRec;
  return Number(clamp(1 + deficitRatio * 1.15, 1, 1.85).toFixed(3));
}

/**
 * Balanced enemy scaling that prevents unfair runaway spikes (e.g., 4.5x HP walls)
 * while ensuring under-powered squads face genuinely punishing damage and risk defeat.
 */
export function computeFairEnemyBalance(input: FairEnemyBalanceInput): FairEnemyBalanceResult {
  const safeSquadPower = Math.max(25, Math.round(finiteOr(input.squadPower, 100)));
  const safeSquadHp = Math.max(100, Math.round(finiteOr(input.squadHp, 240)));
  const safeStage = Math.round(clamp(finiteOr(input.stageLevel, 1), 1, 999));
  const tier = input.difficultyTier;

  const baseline = computeBalancedEnemyStats({
    playerHp: safeSquadHp,
    playerPower: safeSquadPower,
    stageLevel: safeStage,
    difficultyTier: tier,
  });

  // Tight, fair HP envelope relative to player squad HP so battles are winnable yet genuinely risky
  const minHpRatio =
    tier === 'boss'
      ? 1.45
      : tier === 'mini_boss'
        ? 1.2
        : tier === 'elite'
          ? 0.95
          : 0.78;
  const maxHpRatio =
    tier === 'boss'
      ? 2.15
      : tier === 'mini_boss'
        ? 1.78
        : tier === 'elite'
          ? 1.45
          : 1.2;

  const safeRawHp = Math.max(60, finiteOr(input.rawMaxHp, baseline.enemyHp));
  const stageScale = 1 + Math.min(0.32, (safeStage - 1) * 0.025);
  const targetHp = Math.round(
    safeSquadHp *
      ((minHpRatio + maxHpRatio) * 0.5) *
      (0.92 + Math.min(0.16, (safeStage - 1) * 0.012)),
  );
  const blendedHp = Math.round(safeRawHp * 0.25 + baseline.enemyHp * 0.35 + targetHp * 0.4);
  const maxHp = Math.round(
    clamp(
      blendedHp,
      Math.ceil(safeSquadHp * minHpRatio),
      Math.floor(safeSquadHp * maxHpRatio),
    ),
  );

  // Enemy attack scaled proportionally to player HP, tier, and power deficit so weak squads actually lose
  const tierAtkFactor =
    tier === 'boss'
      ? 0.168
      : tier === 'mini_boss'
        ? 0.145
        : tier === 'elite'
          ? 0.126
          : 0.108;
  const safeRawAtk = Math.max(8, finiteOr(input.rawAttackPower, baseline.enemyAttack));
  const stageExpectedPower = Math.max(
    45,
    Math.round(
      (75 + (safeStage - 1) * 38) *
        (tier === 'boss' ? 1.35 : tier === 'mini_boss' ? 1.18 : tier === 'elite' ? 1.05 : 0.92),
    ),
  );
  const deficitMult = computePowerDeficitMultiplier(safeSquadPower, stageExpectedPower);
  const targetAtk = Math.max(
    10,
    Math.round(safeSquadHp * tierAtkFactor * stageScale * deficitMult),
  );
  const blendedAtk = Math.round(safeRawAtk * 0.2 + baseline.enemyAttack * 0.3 + targetAtk * 0.5);
  const attackPower = Math.round(
    clamp(
      blendedAtk,
      Math.max(10, Math.round(safeSquadHp * 0.08)),
      Math.max(18, Math.round(safeSquadHp * 0.21)),
    ),
  );

  const recommendedPower = Math.max(
    40,
    stageExpectedPower,
    Math.round((maxHp * 0.35 + attackPower * 6.5) * (tier === 'boss' ? 1.15 : 1.0)),
  );
  const powerRatio = safeSquadPower / Math.max(1, recommendedPower);
  const estimatedWinChance = Number(clamp(0.08 + powerRatio * 0.48, 0.06, 0.94).toFixed(2));

  return {
    maxHp,
    attackPower,
    recommendedPower,
    estimatedWinChance,
  };
}

/**
 * Caps hero active-strike damage against visual instanced soldiers so clicking «مهارت»
 * delivers a dramatic, readable hit WITHOUT instantly deleting the entire battlefield.
 */
export function computeSafeSoldierStrikeDamage(
  input: SafeSoldierStrikeDamageInput,
): SafeSoldierStrikeDamageResult {
  const safePower = Math.max(10, finiteOr(input.heroPower, 60));
  const safeSoldierHp = Math.max(40, finiteOr(input.soldierMaxHp, 100));
  const targetCap = Math.round(clamp(finiteOr(input.maxTargetCap, input.isSpecialSkill ? 6 : 4), 1, 8));

  const ratio = input.isSpecialSkill
    ? input.isMelee
      ? 0.68
      : 0.62
    : input.isMelee
      ? 0.42
      : 0.38;
  const powerBonus = Math.min(0.18, Math.log10(1 + safePower / 40) * 0.09);
  const damagePerSoldier = Math.max(
    18,
    Math.min(
      Math.round(safeSoldierHp * (input.isSpecialSkill ? 0.85 : 0.6)),
      Math.round(safeSoldierHp * (ratio + powerBonus)),
    ),
  );

  return {
    damagePerSoldier,
    maxTargets: targetCap,
    aoeRadius: input.isSpecialSkill ? 2.6 : 1.9,
  };
}

/**
 * Pure deterministic skirmish resolver used for balance verification & automated tests.
 * Ensures stronger squads win while weaker squads or reckless tactics (never defending when outmatched) lose.
 */
export function simulateDeterministicSkirmish(params: {
  playerHp: number;
  playerAttack: number;
  playerDefense: number;
  enemyHp: number;
  enemyAttack: number;
  strategy: 'balanced' | 'reckless' | 'defensive';
  maxTurns?: number;
}): {
  outcome: 'VICTORY' | 'DEFEAT' | 'TIMEOUT';
  turns: number;
  remainingPlayerHp: number;
  remainingEnemyHp: number;
} {
  let pHp = Math.max(0, finiteOr(params.playerHp, 0));
  const pMaxHp = Math.max(1, pHp);
  const pAtk = Math.max(1, finiteOr(params.playerAttack, 10));
  const pDef = Math.max(1, finiteOr(params.playerDefense, 10));
  let eHp = Math.max(0, finiteOr(params.enemyHp, 0));
  const eAtk = Math.max(1, finiteOr(params.enemyAttack, 10));
  const maxTurns = Math.round(clamp(finiteOr(params.maxTurns, 40), 1, 200));

  let state = createInitialBattleTacticalState();

  for (let turn = 1; turn <= maxTurns; turn += 1) {
    if (pHp <= 0) {
      return { outcome: 'DEFEAT', turns: turn - 1, remainingPlayerHp: 0, remainingEnemyHp: eHp };
    }
    if (eHp <= 0) {
      return { outcome: 'VICTORY', turns: turn - 1, remainingPlayerHp: pHp, remainingEnemyHp: 0 };
    }

    let action: BattleActionType = 'attack';
    if (params.strategy === 'balanced') {
      if (pHp < pMaxHp * 0.48) action = 'defend';
      else if (evaluateSkillAvailability(state).available) action = 'skill';
    } else if (params.strategy === 'defensive') {
      action = turn % 2 === 1 ? 'defend' : evaluateSkillAvailability(state).available ? 'skill' : 'attack';
    } else {
      // reckless: never defends even at low HP
      action = 'attack';
    }

    const res = resolveBattleAction({
      action,
      state,
      heroAttackPower: pAtk,
      heroDefensePower: pDef,
      heroClassKey: 'warrior',
      livingTeamMaxHp: pMaxHp,
      randomRoll: 0.5,
    });
    state = res.nextState;

    if (res.damageDealt > 0) {
      eHp = Math.max(0, eHp - res.damageDealt);
    }
    if (res.healAmount > 0) {
      pHp = Math.min(pMaxHp, pHp + res.healAmount);
    }

    if (eHp <= 0) {
      return { outcome: 'VICTORY', turns: turn, remainingPlayerHp: pHp, remainingEnemyHp: 0 };
    }

    const incoming = applyDefendMitigation(eAtk, state.defendActive, state.defendDamageReduction);
    pHp = Math.max(0, pHp - incoming);
    state = consumeDefendStance(state);

    if (pHp <= 0) {
      return { outcome: 'DEFEAT', turns: turn, remainingPlayerHp: 0, remainingEnemyHp: eHp };
    }
  }

  return {
    outcome: 'TIMEOUT',
    turns: maxTurns,
    remainingPlayerHp: pHp,
    remainingEnemyHp: eHp,
  };
}

export interface EnemyTacticalDecisionInput {
  readonly enemyHp: number;
  readonly enemyMaxHp: number;
  readonly frontlineCount: number;
  readonly midlineCount: number;
  readonly backlineCount: number;
  readonly frontlineHpRatio?: number;
  readonly hasShieldedFrontline?: boolean;
  readonly summonAvailable?: boolean;
  readonly enragedTriggered?: boolean;
  readonly seed?: number;
}

export interface EnemyTacticalDecisionResult {
  readonly decision: DungeonBossTacticId;
  readonly targetRow: DungeonBossTargetRow;
  readonly damageMult: number;
  readonly speedMult: number;
  readonly shouldSummon: boolean;
  readonly isEnraged: boolean;
  readonly labelFa: string;
}

const _enemyTacticsScratchBb: DungeonBossBlackboard = createDungeonBossBlackboard();

/**
 * Resolves a deterministic tactical enemy/boss decision using the v1.1 Behavior Tree.
 */
export function resolveEnemyTacticalDecision(
  input: EnemyTacticalDecisionInput,
  blackboardOut?: DungeonBossBlackboard,
): EnemyTacticalDecisionResult {
  const maxHp = Math.max(1, finiteOr(input.enemyMaxHp, 100));
  const curHp = clamp(finiteOr(input.enemyHp, maxHp), 0, maxHp);
  const bb = blackboardOut ?? _enemyTacticsScratchBb;

  bb.hpRatio = curHp / maxHp;
  bb.frontlineCount = Math.max(0, Math.floor(finiteOr(input.frontlineCount, 0)));
  bb.midlineCount = Math.max(0, Math.floor(finiteOr(input.midlineCount, 0)));
  bb.backlineCount = Math.max(0, Math.floor(finiteOr(input.backlineCount, 0)));
  bb.frontlineHpRatio = clamp(
    finiteOr(input.frontlineHpRatio, bb.frontlineCount > 0 ? 1 : 0),
    0,
    1,
  );
  bb.hasShieldedFrontline = Boolean(input.hasShieldedFrontline);
  bb.summonAvailable = input.summonAvailable !== false;
  bb.enragedTriggered = Boolean(input.enragedTriggered);

  const rngState: SeededRngState | undefined =
    typeof input.seed === 'number' && Number.isFinite(input.seed)
      ? { state: Math.floor(input.seed) | 0 }
      : undefined;

  evaluateDungeonBossBehaviorInPlace(bb, rngState);

  return {
    decision: bb.decision,
    targetRow: bb.targetRow,
    damageMult: bb.damageMult,
    speedMult: bb.speedMult,
    shouldSummon: bb.shouldSummon,
    isEnraged: bb.isEnraged,
    labelFa: bb.labelFa,
  };
}
