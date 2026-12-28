export type BeastSpeciesId =
  | 'solar_dragon'
  | 'abyssal_leviathan'
  | 'void_behemoth'
  | 'star_phoenix';

export type BeastGrowthStage = 'egg' | 'hatchling' | 'juvenile' | 'colossal';

export type BeastDeploymentRole = 'sanctuary' | 'city_guardian' | 'army_vanguard';

export interface BeastSpeciesSpec {
  id: BeastSpeciesId;
  nameFa: string;
  nameEn: string;
  baseCombatPower: number;
  baseDefensePower: number;
  foodUpkeepPerYear: number;
  huntEnergyCost: number;
  huntGoldCost: number;
}

export interface TamedBeastEntity {
  id: string;
  speciesId: BeastSpeciesId;
  nameFa: string;
  nameEn: string;
  stage: BeastGrowthStage;
  level: number;
  growthProgress: number;
  bondPercent: number;
  role: BeastDeploymentRole;
  combatPower: number;
  defensePower: number;
}

export interface BeastTamingLog {
  id: string;
  titleFa: string;
  titleEn: string;
  year: number;
}

export interface BeastTamingState {
  sanctuaryLevel: number;
  beasts: TamedBeastEntity[];
  eggsHunted: number;
  recentLogs: BeastTamingLog[];
}

export interface BeastTamingSummary {
  rankFa: string;
  rankEn: string;
  totalBeasts: number;
  maxCapacity: number;
  cityDefensePower: number;
  armyVanguardPower: number;
  yearlyFoodUpkeep: number;
}

export interface UpgradeSanctuaryResult {
  success: boolean;
  updatedState: BeastTamingState;
  updatedResources: { materials: number; gold: number };
  reasonFa: string;
  reasonEn: string;
}

export interface HuntBossEggResult {
  success: boolean;
  updatedState: BeastTamingState;
  updatedResources: { energy: number; gold: number };
  capturedBeast: TamedBeastEntity | null;
  reasonFa: string;
  reasonEn: string;
}

export interface NurtureBeastResult {
  success: boolean;
  updatedState: BeastTamingState;
  updatedResources: { food: number; energy: number };
  evolved: boolean;
  reasonFa: string;
  reasonEn: string;
}

export interface AssignBeastRoleResult {
  success: boolean;
  updatedState: BeastTamingState;
  reasonFa: string;
  reasonEn: string;
}

export interface AdvanceBeastTamingTickResult {
  updatedState: BeastTamingState;
  foodUpkeep: number;
  summary: BeastTamingSummary;
}

export const MAX_SANCTUARY_LEVEL = 10;
export const MAX_BEAST_LEVEL = 10;
export const MAX_TAMING_LOGS = 10;
export const NURTURE_FOOD_COST = 50;
export const NURTURE_ENERGY_COST = 30;
export const NURTURE_GROWTH_GAIN = 50;
export const NURTURE_BOND_GAIN = 8;

const STAGE_ORDER: readonly BeastGrowthStage[] = [
  'egg',
  'hatchling',
  'juvenile',
  'colossal',
];

const STAGE_MULTIPLIERS: Record<BeastGrowthStage, number> = {
  egg: 0.2,
  hatchling: 0.55,
  juvenile: 0.85,
  colossal: 1.3,
};

const VALID_ROLES: ReadonlySet<BeastDeploymentRole> = new Set([
  'sanctuary',
  'city_guardian',
  'army_vanguard',
]);

export const BEAST_SPECIES: BeastSpeciesSpec[] = [
  {
    id: 'solar_dragon',
    nameFa: 'اژدهای خورشیدی',
    nameEn: 'Solar Dragon',
    baseCombatPower: 145,
    baseDefensePower: 95,
    foodUpkeepPerYear: 45,
    huntEnergyCost: 110,
    huntGoldCost: 180,
  },
  {
    id: 'abyssal_leviathan',
    nameFa: 'لویاتان ژرفا',
    nameEn: 'Abyssal Leviathan',
    baseCombatPower: 105,
    baseDefensePower: 160,
    foodUpkeepPerYear: 50,
    huntEnergyCost: 120,
    huntGoldCost: 200,
  },
  {
    id: 'void_behemoth',
    nameFa: 'بهیموث خلأ',
    nameEn: 'Void Behemoth',
    baseCombatPower: 155,
    baseDefensePower: 135,
    foodUpkeepPerYear: 60,
    huntEnergyCost: 140,
    huntGoldCost: 240,
  },
  {
    id: 'star_phoenix',
    nameFa: 'ققنوس اختر',
    nameEn: 'Star Phoenix',
    baseCombatPower: 125,
    baseDefensePower: 115,
    foodUpkeepPerYear: 35,
    huntEnergyCost: 95,
    huntGoldCost: 160,
  },
];

function sanitizeNonNegative(value: number, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const floored = Math.floor(value);
  if (floored < min) return min;
  if (floored > max) return max;
  return floored;
}

function sanitizeYear(year: number): number {
  return clampInt(year, 0, 1_000_000_000, 1);
}

function deterministicHash(seed: number, saltA: number, saltB: number): number {
  const safeSeed = Number.isFinite(seed) ? Math.trunc(seed) : 1;
  let h = (safeSeed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (Math.trunc(saltA) >>> 0), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (Math.trunc(saltB) >>> 0), 0xc2b2ae35) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h;
}

function getSpeciesSpec(speciesId: BeastSpeciesId): BeastSpeciesSpec | undefined {
  return BEAST_SPECIES.find((entry) => entry.id === speciesId);
}

function getStageLabelFa(stage: BeastGrowthStage): string {
  switch (stage) {
    case 'egg':
      return 'تخم';
    case 'hatchling':
      return 'جوجه';
    case 'juvenile':
      return 'نوجوان';
    case 'colossal':
      return 'غولپیکر';
  }
}

function getStageLabelEn(stage: BeastGrowthStage): string {
  switch (stage) {
    case 'egg':
      return 'Egg';
    case 'hatchling':
      return 'Hatchling';
    case 'juvenile':
      return 'Juvenile';
    case 'colossal':
      return 'Colossal';
  }
}

function computeBeastStats(
  spec: BeastSpeciesSpec,
  stage: BeastGrowthStage,
  level: number,
  bondPercent: number,
): { combatPower: number; defensePower: number } {
  const safeLevel = clampInt(level, 1, MAX_BEAST_LEVEL, 1);
  const safeBond = clampInt(bondPercent, 0, 100, 30);
  const stageMultiplier = STAGE_MULTIPLIERS[stage] ?? STAGE_MULTIPLIERS.egg;
  const levelMultiplier = 1 + (safeLevel - 1) * 0.16;
  const bondMultiplier = 0.8 + (safeBond / 100) * 0.4;

  const combatPower = Math.max(
    1,
    Math.round(spec.baseCombatPower * stageMultiplier * levelMultiplier * bondMultiplier),
  );
  const defensePower = Math.max(
    1,
    Math.round(spec.baseDefensePower * stageMultiplier * levelMultiplier * bondMultiplier),
  );

  return { combatPower, defensePower };
}

function sanitizeStage(stage: unknown): BeastGrowthStage {
  if (
    stage === 'egg' ||
    stage === 'hatchling' ||
    stage === 'juvenile' ||
    stage === 'colossal'
  ) {
    return stage;
  }
  return 'egg';
}

function sanitizeRole(role: unknown, stage: BeastGrowthStage): BeastDeploymentRole {
  if (stage === 'egg') {
    return 'sanctuary';
  }
  if (role === 'sanctuary' || role === 'city_guardian' || role === 'army_vanguard') {
    return role;
  }
  return 'sanctuary';
}

function sanitizeBeastEntity(beast: TamedBeastEntity, index: number): TamedBeastEntity {
  const spec = getSpeciesSpec(beast.speciesId) ?? BEAST_SPECIES[0];
  const stage = sanitizeStage(beast.stage);
  const level = clampInt(beast.level, 1, MAX_BEAST_LEVEL, 1);
  const growthProgress = clampInt(beast.growthProgress, 0, 100, 0);
  const bondPercent = clampInt(beast.bondPercent, 0, 100, 30);
  const role = sanitizeRole(beast.role, stage);
  const fallbackStats = computeBeastStats(spec, stage, level, bondPercent);
  const combatPower =
    typeof beast.combatPower === 'number' &&
    Number.isFinite(beast.combatPower) &&
    beast.combatPower > 0
      ? Math.round(beast.combatPower)
      : fallbackStats.combatPower;
  const defensePower =
    typeof beast.defensePower === 'number' &&
    Number.isFinite(beast.defensePower) &&
    beast.defensePower > 0
      ? Math.round(beast.defensePower)
      : fallbackStats.defensePower;

  return {
    id: typeof beast.id === 'string' && beast.id.length > 0 ? beast.id : `beast_${spec.id}_${index + 1}`,
    speciesId: spec.id,
    nameFa: typeof beast.nameFa === 'string' && beast.nameFa.length > 0 ? beast.nameFa : spec.nameFa,
    nameEn: typeof beast.nameEn === 'string' && beast.nameEn.length > 0 ? beast.nameEn : spec.nameEn,
    stage,
    level,
    growthProgress,
    bondPercent,
    role,
    combatPower,
    defensePower,
  };
}

function sanitizeState(state: BeastTamingState | null | undefined): BeastTamingState {
  if (!state || typeof state !== 'object') {
    return createInitialBeastTamingState();
  }
  const sanctuaryLevel = clampInt(state.sanctuaryLevel, 1, MAX_SANCTUARY_LEVEL, 1);
  const beasts = Array.isArray(state.beasts)
    ? state.beasts.map((entry, idx) => sanitizeBeastEntity(entry, idx))
    : [];
  const eggsHunted = clampInt(state.eggsHunted, 0, 1_000_000_000, 0);
  const recentLogs = Array.isArray(state.recentLogs)
    ? state.recentLogs
        .filter((entry) => entry && typeof entry === 'object')
        .slice(0, MAX_TAMING_LOGS)
        .map((entry, idx) => ({
          id: typeof entry.id === 'string' && entry.id.length > 0 ? entry.id : `log_${idx + 1}`,
          titleFa: typeof entry.titleFa === 'string' ? entry.titleFa : '',
          titleEn: typeof entry.titleEn === 'string' ? entry.titleEn : '',
          year: sanitizeYear(entry.year),
        }))
    : [];

  return {
    sanctuaryLevel,
    beasts,
    eggsHunted,
    recentLogs,
  };
}

function prependLog(
  logs: BeastTamingLog[],
  newLog: BeastTamingLog,
): BeastTamingLog[] {
  return [newLog, ...logs].slice(0, MAX_TAMING_LOGS);
}

function getNextStage(stage: BeastGrowthStage): BeastGrowthStage {
  const idx = STAGE_ORDER.indexOf(stage);
  if (idx < 0 || idx >= STAGE_ORDER.length - 1) {
    return 'colossal';
  }
  return STAGE_ORDER[idx + 1];
}

export function createInitialBeastTamingState(): BeastTamingState {
  return {
    sanctuaryLevel: 1,
    beasts: [],
    eggsHunted: 0,
    recentLogs: [],
  };
}

export function getSanctuaryCapacity(sanctuaryLevel: number): number {
  const clampedLevel = clampInt(sanctuaryLevel, 1, MAX_SANCTUARY_LEVEL, 1);
  return 2 + clampedLevel;
}

export function getSanctuaryUpgradeCost(sanctuaryLevel: number): {
  materials: number;
  gold: number;
} {
  const clampedLevel = clampInt(sanctuaryLevel, 1, MAX_SANCTUARY_LEVEL, 1);
  return {
    materials: 120 * clampedLevel,
    gold: 160 * clampedLevel,
  };
}

export function upgradeBeastSanctuary(
  state: BeastTamingState,
  resources: { materials: number; gold: number },
): UpgradeSanctuaryResult {
  const safeState = sanitizeState(state);
  const safeResources = {
    materials: sanitizeNonNegative(resources?.materials, 0),
    gold: sanitizeNonNegative(resources?.gold, 0),
  };

  if (safeState.sanctuaryLevel >= MAX_SANCTUARY_LEVEL) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'پرورشگاه هیولاها به حداکثر سطح رسیده است.',
      reasonEn: 'Beast sanctuary has already reached maximum level.',
    };
  }

  const cost = getSanctuaryUpgradeCost(safeState.sanctuaryLevel);
  if (safeResources.materials < cost.materials || safeResources.gold < cost.gold) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'مصالح یا طلای کافی برای ارتقای پرورشگاه وجود ندارد.',
      reasonEn: 'Insufficient materials or gold to upgrade the beast sanctuary.',
    };
  }

  const nextLevel = safeState.sanctuaryLevel + 1;
  const updatedState: BeastTamingState = {
    ...safeState,
    sanctuaryLevel: nextLevel,
  };
  const updatedResources = {
    materials: safeResources.materials - cost.materials,
    gold: safeResources.gold - cost.gold,
  };

  return {
    success: true,
    updatedState,
    updatedResources,
    reasonFa: `پرورشگاه هیولاها به سطح ${nextLevel} ارتقا یافت.`,
    reasonEn: `Beast sanctuary upgraded to level ${nextLevel}.`,
  };
}

export function huntBossEgg(
  state: BeastTamingState,
  speciesId: BeastSpeciesId,
  resources: { energy: number; gold: number },
  currentYear: number,
  seed: number,
): HuntBossEggResult {
  const safeState = sanitizeState(state);
  const safeResources = {
    energy: sanitizeNonNegative(resources?.energy, 0),
    gold: sanitizeNonNegative(resources?.gold, 0),
  };
  const safeYear = sanitizeYear(currentYear);

  const spec = getSpeciesSpec(speciesId);
  if (!spec) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      capturedBeast: null,
      reasonFa: 'گونه هیولای انتخاب‌شده معتبر نیست.',
      reasonEn: 'Selected colossal beast species is invalid.',
    };
  }

  const maxCapacity = getSanctuaryCapacity(safeState.sanctuaryLevel);
  if (safeState.beasts.length >= maxCapacity) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      capturedBeast: null,
      reasonFa: 'ظرفیت پرورشگاه هیولاها تکمیل شده است.',
      reasonEn: 'Beast sanctuary is at maximum capacity.',
    };
  }

  if (
    safeResources.energy < spec.huntEnergyCost ||
    safeResources.gold < spec.huntGoldCost
  ) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      capturedBeast: null,
      reasonFa: 'انرژی یا طلای کافی برای شکار تخم باس وجود ندارد.',
      reasonEn: 'Insufficient energy or gold to hunt this boss egg.',
    };
  }

  const nextEggsHunted = safeState.eggsHunted + 1;
  const speciesIndex = BEAST_SPECIES.findIndex((entry) => entry.id === spec.id) + 1;
  const hash = deterministicHash(seed, nextEggsHunted * 31 + speciesIndex, safeYear);
  const bondPercent = 30 + (hash % 31); // 30..60 inclusive
  const stats = computeBeastStats(spec, 'egg', 1, bondPercent);

  const capturedBeast: TamedBeastEntity = {
    id: `beast_${spec.id}_${nextEggsHunted}_${hash % 10000}`,
    speciesId: spec.id,
    nameFa: spec.nameFa,
    nameEn: spec.nameEn,
    stage: 'egg',
    level: 1,
    growthProgress: 0,
    bondPercent,
    role: 'sanctuary',
    combatPower: stats.combatPower,
    defensePower: stats.defensePower,
  };

  const logEntry: BeastTamingLog = {
    id: `hunt_${capturedBeast.id}_${safeYear}`,
    titleFa: `شکار تخم ${spec.nameFa} با پیوند ${bondPercent}٪`,
    titleEn: `Hunted ${spec.nameEn} egg (${bondPercent}% bond)`,
    year: safeYear,
  };

  const updatedState: BeastTamingState = {
    ...safeState,
    beasts: [...safeState.beasts, capturedBeast],
    eggsHunted: nextEggsHunted,
    recentLogs: prependLog(safeState.recentLogs, logEntry),
  };

  const updatedResources = {
    energy: safeResources.energy - spec.huntEnergyCost,
    gold: safeResources.gold - spec.huntGoldCost,
  };

  return {
    success: true,
    updatedState,
    updatedResources,
    capturedBeast,
    reasonFa: `تخم ${spec.nameFa} با موفقیت شکار و به پرورشگاه منتقل شد.`,
    reasonEn: `${spec.nameEn} egg hunted and secured in the sanctuary.`,
  };
}

export function nurtureBeast(
  state: BeastTamingState,
  beastId: string,
  resources: { food: number; energy: number },
  currentYear: number,
): NurtureBeastResult {
  const safeState = sanitizeState(state);
  const safeResources = {
    food: sanitizeNonNegative(resources?.food, 0),
    energy: sanitizeNonNegative(resources?.energy, 0),
  };
  const safeYear = sanitizeYear(currentYear);

  const beastIndex = safeState.beasts.findIndex((entry) => entry.id === beastId);
  if (beastIndex === -1) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      evolved: false,
      reasonFa: 'هیولای مورد نظر در پرورشگاه یافت نشد.',
      reasonEn: 'Target beast was not found in the sanctuary.',
    };
  }

  const target = safeState.beasts[beastIndex];
  if (target.stage === 'colossal' && target.level >= MAX_BEAST_LEVEL) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      evolved: false,
      reasonFa: 'این هیولا به اوج تکامل غولپیکر و حداکثر سطح رسیده است.',
      reasonEn: 'This beast has reached colossal perfection and maximum level.',
    };
  }

  if (
    safeResources.food < NURTURE_FOOD_COST ||
    safeResources.energy < NURTURE_ENERGY_COST
  ) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      evolved: false,
      reasonFa: 'غذا یا انرژی کافی برای تغذیه و پرورش هیولا وجود ندارد.',
      reasonEn: 'Insufficient food or energy to nurture this beast.',
    };
  }

  const spec = getSpeciesSpec(target.speciesId) ?? BEAST_SPECIES[0];
  const nextBond = clampInt(target.bondPercent + NURTURE_BOND_GAIN, 0, 100, target.bondPercent);
  let nextStage: BeastGrowthStage = target.stage;
  let nextLevel = target.level;
  let nextGrowth = target.growthProgress + NURTURE_GROWTH_GAIN;
  let evolved = false;
  let logEntry: BeastTamingLog | null = null;

  if (nextStage !== 'colossal') {
    if (nextGrowth >= 100) {
      nextStage = getNextStage(nextStage);
      nextGrowth = 0;
      evolved = true;
      logEntry = {
        id: `evolve_${target.id}_${nextStage}_${safeYear}_${safeState.recentLogs.length}`,
        titleFa: `${target.nameFa} به مرحله ${getStageLabelFa(nextStage)} تکامل یافت`,
        titleEn: `${target.nameEn} evolved to ${getStageLabelEn(nextStage)} stage`,
        year: safeYear,
      };
    }
  } else if (nextGrowth >= 100 && nextLevel < MAX_BEAST_LEVEL) {
    nextLevel = Math.min(MAX_BEAST_LEVEL, nextLevel + 1);
    nextGrowth = nextLevel >= MAX_BEAST_LEVEL ? 100 : 0;
    evolved = true;
    logEntry = {
      id: `level_${target.id}_lv${nextLevel}_${safeYear}_${safeState.recentLogs.length}`,
      titleFa: `${target.nameFa} به سطح ${nextLevel} ارتقا یافت`,
      titleEn: `${target.nameEn} reached level ${nextLevel}`,
      year: safeYear,
    };
  }

  nextGrowth = clampInt(nextGrowth, 0, 100, 0);
  const stats = computeBeastStats(spec, nextStage, nextLevel, nextBond);

  const updatedBeast: TamedBeastEntity = {
    ...target,
    stage: nextStage,
    level: nextLevel,
    growthProgress: nextGrowth,
    bondPercent: nextBond,
    combatPower: stats.combatPower,
    defensePower: stats.defensePower,
  };

  const updatedBeasts = safeState.beasts.map((entry, idx) =>
    idx === beastIndex ? updatedBeast : entry,
  );

  const updatedState: BeastTamingState = {
    ...safeState,
    beasts: updatedBeasts,
    recentLogs: logEntry
      ? prependLog(safeState.recentLogs, logEntry)
      : safeState.recentLogs,
  };

  const updatedResources = {
    food: safeResources.food - NURTURE_FOOD_COST,
    energy: safeResources.energy - NURTURE_ENERGY_COST,
  };

  return {
    success: true,
    updatedState,
    updatedResources,
    evolved,
    reasonFa: evolved
      ? `${updatedBeast.nameFa} با موفقیت رشد و ارتقا یافت.`
      : `${updatedBeast.nameFa} تغذیه شد و پیوند آن تقویت گردید.`,
    reasonEn: evolved
      ? `${updatedBeast.nameEn} evolved and grew stronger.`
      : `${updatedBeast.nameEn} was nurtured and its bond strengthened.`,
  };
}

export function assignBeastRole(
  state: BeastTamingState,
  beastId: string,
  role: BeastDeploymentRole,
): AssignBeastRoleResult {
  const safeState = sanitizeState(state);

  if (!VALID_ROLES.has(role)) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'نقش استقرار انتخاب‌شده معتبر نیست.',
      reasonEn: 'Selected deployment role is invalid.',
    };
  }

  const beastIndex = safeState.beasts.findIndex((entry) => entry.id === beastId);
  if (beastIndex === -1) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'هیولای مورد نظر یافت نشد.',
      reasonEn: 'Target beast was not found.',
    };
  }

  const target = safeState.beasts[beastIndex];
  if (
    target.stage === 'egg' &&
    (role === 'city_guardian' || role === 'army_vanguard')
  ) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'تخم هیولا پیش از سر بر آوردن قابل اعزام به نگهبانی شهر یا ارتش نیست.',
      reasonEn: 'Unhatched eggs must hatch before being deployed as City Guardian or Army Vanguard.',
    };
  }

  const updatedBeasts = safeState.beasts.map((entry, idx) =>
    idx === beastIndex ? { ...entry, role } : entry,
  );

  const updatedState: BeastTamingState = {
    ...safeState,
    beasts: updatedBeasts,
  };

  return {
    success: true,
    updatedState,
    reasonFa: `نقش ${target.nameFa} با موفقیت به‌روزرسانی شد.`,
    reasonEn: `Updated deployment role for ${target.nameEn}.`,
  };
}

export function evaluateBeastTamingSummary(
  state: BeastTamingState,
): BeastTamingSummary {
  const safeState = sanitizeState(state);
  const totalBeasts = safeState.beasts.length;
  const maxCapacity = getSanctuaryCapacity(safeState.sanctuaryLevel);

  let cityDefensePower = 0;
  let armyVanguardPower = 0;
  let yearlyFoodUpkeep = 0;
  let hasColossal = false;

  for (const beast of safeState.beasts) {
    if (beast.stage === 'colossal') {
      hasColossal = true;
    }
    if (beast.role === 'city_guardian') {
      cityDefensePower += beast.defensePower;
    }
    if (beast.role === 'army_vanguard') {
      armyVanguardPower += beast.combatPower;
    }
    if (beast.stage !== 'egg') {
      const spec = getSpeciesSpec(beast.speciesId);
      if (spec) {
        yearlyFoodUpkeep += spec.foodUpkeepPerYear;
      }
    }
  }

  const totalDeployedPower = cityDefensePower + armyVanguardPower;

  let rankFa = 'نگهبان پرورشگاه';
  let rankEn = 'Sanctuary Keeper';

  if (hasColossal || totalDeployedPower >= 400) {
    rankFa = 'ارباب اژدهایان و لویاتانها';
    rankEn = 'Colossus Overlord';
  } else if (totalBeasts >= 2) {
    rankFa = 'رامکننده ارشد';
    rankEn = 'Master Beast Tamer';
  }

  return {
    rankFa,
    rankEn,
    totalBeasts,
    maxCapacity,
    cityDefensePower,
    armyVanguardPower,
    yearlyFoodUpkeep,
  };
}

export function advanceBeastTamingTick(
  state: BeastTamingState,
  seed: number,
): AdvanceBeastTamingTickResult {
  const safeState = sanitizeState(state);
  const passiveGrowthGain = 20 + safeState.sanctuaryLevel * 3;

  const updatedBeasts = safeState.beasts.map((beast, index) => {
    const spec = getSpeciesSpec(beast.speciesId) ?? BEAST_SPECIES[0];
    let nextStage = beast.stage;
    let nextGrowth = beast.growthProgress;
    let nextBond = beast.bondPercent;

    if (nextStage !== 'colossal') {
      nextGrowth += passiveGrowthGain;
      if (nextGrowth >= 100) {
        nextStage = getNextStage(nextStage);
        nextGrowth = 0;
      }
    }

    if (nextStage !== 'egg') {
      const hash = deterministicHash(seed, index + 1, beast.level * 17 + nextGrowth);
      const bondBoost = 1 + (hash % 3); // +1..+3 deterministic bond gain
      nextBond = clampInt(nextBond + bondBoost, 0, 100, nextBond);
    }

    nextGrowth = clampInt(nextGrowth, 0, 100, 0);
    const stats = computeBeastStats(spec, nextStage, beast.level, nextBond);

    return {
      ...beast,
      stage: nextStage,
      growthProgress: nextGrowth,
      bondPercent: nextBond,
      combatPower: stats.combatPower,
      defensePower: stats.defensePower,
    };
  });

  const updatedState: BeastTamingState = {
    ...safeState,
    beasts: updatedBeasts,
  };

  const summary = evaluateBeastTamingSummary(updatedState);

  return {
    updatedState,
    foodUpkeep: summary.yearlyFoodUpkeep,
    summary,
  };
}
