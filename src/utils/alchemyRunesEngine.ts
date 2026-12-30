export type AlchemyBiomeId =
  | 'forest'
  | 'desert'
  | 'ocean'
  | 'tundra'
  | 'volcanic'
  | 'mountain'
  | 'swamp'
  | 'astral';

export type ElixirRecipeId =
  | 'longevity_elixir'
  | 'dao_vitality_potion'
  | 'cosmic_clarity_tonic';

export type MagicStoneId =
  | 'protection_stone'
  | 'power_rune'
  | 'prosperity_seal';

export interface BiomeHerbSpec {
  biomeId: AlchemyBiomeId;
  biomeNameFa: string;
  biomeNameEn: string;
  herbNameFa: string;
  herbNameEn: string;
  harvestEnergyCost: number;
}

export interface ElixirRecipeSpec {
  id: ElixirRecipeId;
  nameFa: string;
  nameEn: string;
  requiredHerbs: Partial<Record<AlchemyBiomeId, number>>;
  goldCost: number;
  lifespanBonusYears: number;
  combatBonusPercent: number;
  researchBonusPercent: number;
}

export interface MagicStoneSpec {
  id: MagicStoneId;
  nameFa: string;
  nameEn: string;
  requiredHerbs: Partial<Record<AlchemyBiomeId, number>>;
  energyCost: number;
  defenseBonusPercent: number;
  combatBonusPercent: number;
  economyBonusPercent: number;
}

export interface AlchemyCraftLog {
  id: string;
  titleFa: string;
  titleEn: string;
  year: number;
}

export interface AlchemyRunesState {
  labLevel: number;
  herbs: Record<AlchemyBiomeId, number>;
  elixirsBrewed: Record<ElixirRecipeId, number>;
  stonesInscribed: Record<MagicStoneId, number>;
  totalCrafts: number;
  recentLogs: AlchemyCraftLog[];
}

export interface AlchemySummaryReport {
  rankFa: string;
  rankEn: string;
  totalHerbsStored: number;
  totalElixirsBrewed: number;
  totalStonesInscribed: number;
  lifespanBonusYears: number;
  combatBonusPercent: number;
  researchBonusPercent: number;
  economyBonusPercent: number;
}

export interface AlchemyLabUpgradeResult {
  success: boolean;
  updatedState: AlchemyRunesState;
  updatedResources: { materials: number; gold: number };
  reasonFa: string;
  reasonEn: string;
}

export interface HarvestBiomeHerbResult {
  success: boolean;
  updatedState: AlchemyRunesState;
  updatedEnergy: number;
  herbsGained: number;
  reasonFa: string;
  reasonEn: string;
}

export interface BrewElixirResult {
  success: boolean;
  updatedState: AlchemyRunesState;
  updatedGold: number;
  reasonFa: string;
  reasonEn: string;
}

export interface InscribeMagicStoneResult {
  success: boolean;
  updatedState: AlchemyRunesState;
  updatedEnergy: number;
  reasonFa: string;
  reasonEn: string;
}

export interface AdvanceAlchemyTickResult {
  updatedState: AlchemyRunesState;
  harvestedBiomeId: AlchemyBiomeId;
  herbsAdded: number;
  summary: AlchemySummaryReport;
}

export const MAX_ALCHEMY_LAB_LEVEL = 10;
export const MAX_ALCHEMY_LOGS = 10;

export const BIOME_HERBS: BiomeHerbSpec[] = [
  {
    biomeId: 'forest',
    biomeNameFa: 'جنگل',
    biomeNameEn: 'Forest',
    herbNameFa: 'برگ زمردین',
    herbNameEn: 'Emerald Leaf',
    harvestEnergyCost: 15,
  },
  {
    biomeId: 'desert',
    biomeNameFa: 'کویر',
    biomeNameEn: 'Desert',
    herbNameFa: 'گل سراب',
    herbNameEn: 'Mirage Bloom',
    harvestEnergyCost: 18,
  },
  {
    biomeId: 'ocean',
    biomeNameFa: 'اقیانوس',
    biomeNameEn: 'Ocean',
    herbNameFa: 'مرجان ژرفا',
    herbNameEn: 'Abyssal Coral',
    harvestEnergyCost: 20,
  },
  {
    biomeId: 'tundra',
    biomeNameFa: 'توندرا',
    biomeNameEn: 'Tundra',
    herbNameFa: 'ریشه یخبندان',
    herbNameEn: 'Frost Root',
    harvestEnergyCost: 22,
  },
  {
    biomeId: 'volcanic',
    biomeNameFa: 'آتشفشانی',
    biomeNameEn: 'Volcanic',
    herbNameFa: 'خاکستر ققنوس',
    herbNameEn: 'Phoenix Ash',
    harvestEnergyCost: 25,
  },
  {
    biomeId: 'mountain',
    biomeNameFa: 'کوهستان',
    biomeNameEn: 'Mountain',
    herbNameFa: 'خزه قله',
    herbNameEn: 'Summit Moss',
    harvestEnergyCost: 18,
  },
  {
    biomeId: 'swamp',
    biomeNameFa: 'باتلاق',
    biomeNameEn: 'Swamp',
    herbNameFa: 'نیلوفر باتلاق',
    herbNameEn: 'Mire Lotus',
    harvestEnergyCost: 20,
  },
  {
    biomeId: 'astral',
    biomeNameFa: 'اختری',
    biomeNameEn: 'Astral',
    herbNameFa: 'بذر اختر',
    herbNameEn: 'Astral Seed',
    harvestEnergyCost: 30,
  },
];

export const ELIXIR_RECIPES: ElixirRecipeSpec[] = [
  {
    id: 'longevity_elixir',
    nameFa: 'اکسیر طول عمر',
    nameEn: 'Longevity Elixir',
    requiredHerbs: { forest: 2, mountain: 1, astral: 1 },
    goldCost: 120,
    lifespanBonusYears: 25,
    combatBonusPercent: 2,
    researchBonusPercent: 3,
  },
  {
    id: 'dao_vitality_potion',
    nameFa: 'معجون حیات دائو',
    nameEn: 'Dao Vitality Potion',
    requiredHerbs: { volcanic: 2, desert: 1, swamp: 1 },
    goldCost: 150,
    lifespanBonusYears: 10,
    combatBonusPercent: 8,
    researchBonusPercent: 2,
  },
  {
    id: 'cosmic_clarity_tonic',
    nameFa: 'شربت وضوح کیهانی',
    nameEn: 'Cosmic Clarity Tonic',
    requiredHerbs: { ocean: 2, tundra: 1, astral: 1 },
    goldCost: 180,
    lifespanBonusYears: 5,
    combatBonusPercent: 2,
    researchBonusPercent: 10,
  },
];

export const MAGIC_STONES: MagicStoneSpec[] = [
  {
    id: 'protection_stone',
    nameFa: 'سنگ محافظت',
    nameEn: 'Protection Stone',
    requiredHerbs: { mountain: 2, tundra: 1 },
    energyCost: 45,
    defenseBonusPercent: 10,
    combatBonusPercent: 3,
    economyBonusPercent: 0,
  },
  {
    id: 'power_rune',
    nameFa: 'رون قدرت',
    nameEn: 'Power Rune',
    requiredHerbs: { volcanic: 2, forest: 1 },
    energyCost: 55,
    defenseBonusPercent: 2,
    combatBonusPercent: 10,
    economyBonusPercent: 0,
  },
  {
    id: 'prosperity_seal',
    nameFa: 'مهر رونق',
    nameEn: 'Prosperity Seal',
    requiredHerbs: { desert: 2, ocean: 1, swamp: 1 },
    energyCost: 50,
    defenseBonusPercent: 0,
    combatBonusPercent: 0,
    economyBonusPercent: 10,
  },
];

const BIOME_IDS: AlchemyBiomeId[] = BIOME_HERBS.map((item) => item.biomeId);
const ELIXIR_IDS: ElixirRecipeId[] = ELIXIR_RECIPES.map((item) => item.id);
const STONE_IDS: MagicStoneId[] = MAGIC_STONES.map((item) => item.id);

function sanitizeNonNegativeNumber(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Object.is(value, -0) ? 0 : value;
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  return Math.floor(sanitizeNonNegativeNumber(value, fallback));
}

function sanitizeLabLevel(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 1;
  }
  return Math.max(1, Math.min(MAX_ALCHEMY_LAB_LEVEL, Math.floor(value)));
}

function normalizeSeed(seed: unknown): number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return 0;
  }
  return Math.abs(Math.trunc(seed));
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
}

function sanitizeAlchemyState(state: AlchemyRunesState | undefined | null): AlchemyRunesState {
  const safeHerbs = {} as Record<AlchemyBiomeId, number>;
  for (const biomeId of BIOME_IDS) {
    safeHerbs[biomeId] = sanitizeNonNegativeInt(state?.herbs?.[biomeId], 0);
  }

  const safeElixirs = {} as Record<ElixirRecipeId, number>;
  for (const recipeId of ELIXIR_IDS) {
    safeElixirs[recipeId] = sanitizeNonNegativeInt(state?.elixirsBrewed?.[recipeId], 0);
  }

  const safeStones = {} as Record<MagicStoneId, number>;
  for (const stoneId of STONE_IDS) {
    safeStones[stoneId] = sanitizeNonNegativeInt(state?.stonesInscribed?.[stoneId], 0);
  }

  const rawLogs = Array.isArray(state?.recentLogs) ? state.recentLogs : [];
  const safeLogs: AlchemyCraftLog[] = rawLogs
    .filter((entry): entry is AlchemyCraftLog => Boolean(entry && typeof entry === 'object'))
    .slice(0, MAX_ALCHEMY_LOGS)
    .map((entry, index) => ({
      id: typeof entry.id === 'string' && entry.id.length > 0 ? entry.id : `log-${index}`,
      titleFa: typeof entry.titleFa === 'string' ? entry.titleFa : '',
      titleEn: typeof entry.titleEn === 'string' ? entry.titleEn : '',
      year: sanitizeNonNegativeInt(entry.year, 0),
    }));

  return {
    labLevel: sanitizeLabLevel(state?.labLevel),
    herbs: safeHerbs,
    elixirsBrewed: safeElixirs,
    stonesInscribed: safeStones,
    totalCrafts: sanitizeNonNegativeInt(state?.totalCrafts, 0),
    recentLogs: safeLogs,
  };
}

function hasRequiredHerbs(
  herbs: Record<AlchemyBiomeId, number>,
  required: Partial<Record<AlchemyBiomeId, number>>,
): boolean {
  for (const biomeId of BIOME_IDS) {
    const needed = sanitizeNonNegativeInt(required[biomeId], 0);
    if (needed > 0 && (herbs[biomeId] ?? 0) < needed) {
      return false;
    }
  }
  return true;
}

function deductRequiredHerbs(
  herbs: Record<AlchemyBiomeId, number>,
  required: Partial<Record<AlchemyBiomeId, number>>,
): Record<AlchemyBiomeId, number> {
  const nextHerbs = { ...herbs };
  for (const biomeId of BIOME_IDS) {
    const needed = sanitizeNonNegativeInt(required[biomeId], 0);
    if (needed > 0) {
      nextHerbs[biomeId] = Math.max(0, (nextHerbs[biomeId] ?? 0) - needed);
    }
  }
  return nextHerbs;
}

export function createInitialAlchemyRunesState(): AlchemyRunesState {
  return {
    labLevel: 1,
    herbs: {
      forest: 1,
      desert: 1,
      ocean: 1,
      tundra: 0,
      volcanic: 0,
      mountain: 1,
      swamp: 0,
      astral: 0,
    },
    elixirsBrewed: {
      longevity_elixir: 0,
      dao_vitality_potion: 0,
      cosmic_clarity_tonic: 0,
    },
    stonesInscribed: {
      protection_stone: 0,
      power_rune: 0,
      prosperity_seal: 0,
    },
    totalCrafts: 0,
    recentLogs: [],
  };
}

export function getAlchemyLabUpgradeCost(labLevel: number): {
  materials: number;
  gold: number;
} {
  const safeLevel = sanitizeLabLevel(labLevel);
  const offset = safeLevel - 1;
  return {
    materials: 120 * safeLevel + 30 * offset * offset,
    gold: 100 * safeLevel + 25 * offset * offset,
  };
}

export function upgradeAlchemyLab(
  state: AlchemyRunesState,
  resources: { materials: number; gold: number },
): AlchemyLabUpgradeResult {
  const safeState = sanitizeAlchemyState(state);
  const safeMaterials = sanitizeNonNegativeNumber(resources?.materials, 0);
  const safeGold = sanitizeNonNegativeNumber(resources?.gold, 0);

  if (safeState.labLevel >= MAX_ALCHEMY_LAB_LEVEL) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { materials: safeMaterials, gold: safeGold },
      reasonFa: 'آزمایشگاه کیمیاگری به حداکثر سطح (۱۰) رسیده است.',
      reasonEn: 'Alchemy lab has already reached maximum level (10).',
    };
  }

  const cost = getAlchemyLabUpgradeCost(safeState.labLevel);
  if (safeMaterials < cost.materials || safeGold < cost.gold) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { materials: safeMaterials, gold: safeGold },
      reasonFa: 'مصالح یا طلای کافی برای ارتقای آزمایشگاه کیمیاگری وجود ندارد.',
      reasonEn: 'Insufficient materials or gold to upgrade the alchemy lab.',
    };
  }

  const nextLevel = safeState.labLevel + 1;
  const updatedState: AlchemyRunesState = {
    ...safeState,
    labLevel: nextLevel,
  };

  return {
    success: true,
    updatedState,
    updatedResources: {
      materials: Math.max(0, safeMaterials - cost.materials),
      gold: Math.max(0, safeGold - cost.gold),
    },
    reasonFa: `آزمایشگاه کیمیاگری به سطح ${nextLevel} ارتقا یافت.`,
    reasonEn: `Alchemy lab upgraded to level ${nextLevel}.`,
  };
}

export function harvestBiomeHerb(
  state: AlchemyRunesState,
  biomeId: AlchemyBiomeId,
  resources: { energy: number },
  seed: number,
): HarvestBiomeHerbResult {
  const safeState = sanitizeAlchemyState(state);
  const safeEnergy = sanitizeNonNegativeNumber(resources?.energy, 0);

  const spec = BIOME_HERBS.find((entry) => entry.biomeId === biomeId);
  if (!spec) {
    return {
      success: false,
      updatedState: safeState,
      updatedEnergy: safeEnergy,
      herbsGained: 0,
      reasonFa: 'زیست‌بوم انتخاب‌شده معتبر نیست.',
      reasonEn: 'Selected biome is invalid.',
    };
  }

  if (safeEnergy < spec.harvestEnergyCost) {
    return {
      success: false,
      updatedState: safeState,
      updatedEnergy: safeEnergy,
      herbsGained: 0,
      reasonFa: 'انرژی کافی برای برداشت گیاه کمیاب وجود ندارد.',
      reasonEn: 'Insufficient energy to harvest this rare herb.',
    };
  }

  const seeded = normalizeSeed(seed);
  const herbsGained = 1 + Math.floor(safeState.labLevel / 3) + (seeded % 2);
  const updatedState: AlchemyRunesState = {
    ...safeState,
    herbs: {
      ...safeState.herbs,
      [spec.biomeId]: safeState.herbs[spec.biomeId] + herbsGained,
    },
  };

  return {
    success: true,
    updatedState,
    updatedEnergy: Math.max(0, safeEnergy - spec.harvestEnergyCost),
    herbsGained,
    reasonFa: `${herbsGained} واحد ${spec.herbNameFa} از ${spec.biomeNameFa} برداشت شد.`,
    reasonEn: `Harvested ${herbsGained} ${spec.herbNameEn} from ${spec.biomeNameEn}.`,
  };
}

export function brewElixir(
  state: AlchemyRunesState,
  recipeId: ElixirRecipeId,
  resources: { gold: number },
  currentYear: number,
): BrewElixirResult {
  const safeState = sanitizeAlchemyState(state);
  const safeGold = sanitizeNonNegativeNumber(resources?.gold, 0);
  const safeYear = sanitizeNonNegativeInt(currentYear, 0);

  const recipe = ELIXIR_RECIPES.find((entry) => entry.id === recipeId);
  if (!recipe) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'دستور اکسیر انتخاب‌شده معتبر نیست.',
      reasonEn: 'Selected elixir recipe is invalid.',
    };
  }

  if (safeGold < recipe.goldCost) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'طلای کافی برای ساخت این اکسیر وجود ندارد.',
      reasonEn: 'Insufficient gold to brew this elixir.',
    };
  }

  if (!hasRequiredHerbs(safeState.herbs, recipe.requiredHerbs)) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'گیاهان کمیاب مورد نیاز برای ساخت اکسیر کافی نیست.',
      reasonEn: 'Insufficient rare herbs required to brew this elixir.',
    };
  }

  const nextTotalCrafts = safeState.totalCrafts + 1;
  const newLog: AlchemyCraftLog = {
    id: `elixir-${recipe.id}-${safeYear}-${nextTotalCrafts}`,
    titleFa: `ساخت ${recipe.nameFa}`,
    titleEn: `Brewed ${recipe.nameEn}`,
    year: safeYear,
  };

  const updatedState: AlchemyRunesState = {
    ...safeState,
    herbs: deductRequiredHerbs(safeState.herbs, recipe.requiredHerbs),
    elixirsBrewed: {
      ...safeState.elixirsBrewed,
      [recipe.id]: safeState.elixirsBrewed[recipe.id] + 1,
    },
    totalCrafts: nextTotalCrafts,
    recentLogs: [newLog, ...safeState.recentLogs].slice(0, MAX_ALCHEMY_LOGS),
  };

  return {
    success: true,
    updatedState,
    updatedGold: Math.max(0, safeGold - recipe.goldCost),
    reasonFa: `${recipe.nameFa} با موفقیت ساخته شد.`,
    reasonEn: `${recipe.nameEn} brewed successfully.`,
  };
}

export function inscribeMagicStone(
  state: AlchemyRunesState,
  stoneId: MagicStoneId,
  resources: { energy: number },
  currentYear: number,
): InscribeMagicStoneResult {
  const safeState = sanitizeAlchemyState(state);
  const safeEnergy = sanitizeNonNegativeNumber(resources?.energy, 0);
  const safeYear = sanitizeNonNegativeInt(currentYear, 0);

  const stone = MAGIC_STONES.find((entry) => entry.id === stoneId);
  if (!stone) {
    return {
      success: false,
      updatedState: safeState,
      updatedEnergy: safeEnergy,
      reasonFa: 'سنگ جادویی انتخاب‌شده معتبر نیست.',
      reasonEn: 'Selected magic stone is invalid.',
    };
  }

  if (safeEnergy < stone.energyCost) {
    return {
      success: false,
      updatedState: safeState,
      updatedEnergy: safeEnergy,
      reasonFa: 'انرژی کافی برای حک این سنگ جادویی وجود ندارد.',
      reasonEn: 'Insufficient energy to inscribe this magic stone.',
    };
  }

  if (!hasRequiredHerbs(safeState.herbs, stone.requiredHerbs)) {
    return {
      success: false,
      updatedState: safeState,
      updatedEnergy: safeEnergy,
      reasonFa: 'گیاهان کمیاب مورد نیاز برای حک طلسم کافی نیست.',
      reasonEn: 'Insufficient rare herbs required to inscribe this magic stone.',
    };
  }

  const nextTotalCrafts = safeState.totalCrafts + 1;
  const newLog: AlchemyCraftLog = {
    id: `stone-${stone.id}-${safeYear}-${nextTotalCrafts}`,
    titleFa: `حک ${stone.nameFa}`,
    titleEn: `Inscribed ${stone.nameEn}`,
    year: safeYear,
  };

  const updatedState: AlchemyRunesState = {
    ...safeState,
    herbs: deductRequiredHerbs(safeState.herbs, stone.requiredHerbs),
    stonesInscribed: {
      ...safeState.stonesInscribed,
      [stone.id]: safeState.stonesInscribed[stone.id] + 1,
    },
    totalCrafts: nextTotalCrafts,
    recentLogs: [newLog, ...safeState.recentLogs].slice(0, MAX_ALCHEMY_LOGS),
  };

  return {
    success: true,
    updatedState,
    updatedEnergy: Math.max(0, safeEnergy - stone.energyCost),
    reasonFa: `${stone.nameFa} با موفقیت حکاکی شد.`,
    reasonEn: `${stone.nameEn} inscribed successfully.`,
  };
}

export function evaluateAlchemySummary(state: AlchemyRunesState): AlchemySummaryReport {
  const safeState = sanitizeAlchemyState(state);

  let totalHerbsStored = 0;
  for (const biomeId of BIOME_IDS) {
    totalHerbsStored += safeState.herbs[biomeId];
  }

  let totalElixirsBrewed = 0;
  let lifespanBonusYears = 0;
  let rawCombatBonus = 0;
  let rawResearchBonus = 0;

  for (const recipe of ELIXIR_RECIPES) {
    const count = safeState.elixirsBrewed[recipe.id];
    totalElixirsBrewed += count;
    lifespanBonusYears += count * recipe.lifespanBonusYears;
    rawCombatBonus += count * recipe.combatBonusPercent;
    rawResearchBonus += count * recipe.researchBonusPercent;
  }

  let totalStonesInscribed = 0;
  let rawEconomyBonus = 0;

  for (const stone of MAGIC_STONES) {
    const count = safeState.stonesInscribed[stone.id];
    totalStonesInscribed += count;
    rawCombatBonus += count * stone.combatBonusPercent;
    rawEconomyBonus += count * stone.economyBonusPercent;
  }

  let rankFa = 'شاگرد کیمیا';
  let rankEn = 'Alchemy Apprentice';
  if (safeState.totalCrafts >= 12) {
    rankFa = 'استاد اعظم کیمیا';
    rankEn = 'Grand Cosmic Alchemist';
  } else if (safeState.totalCrafts >= 4) {
    rankFa = 'کیمیاگر ارشد';
    rankEn = 'Master Alchemist';
  }

  return {
    rankFa,
    rankEn,
    totalHerbsStored,
    totalElixirsBrewed,
    totalStonesInscribed,
    lifespanBonusYears: sanitizeNonNegativeInt(lifespanBonusYears, 0),
    combatBonusPercent: clampPercent(rawCombatBonus),
    researchBonusPercent: clampPercent(rawResearchBonus),
    economyBonusPercent: clampPercent(rawEconomyBonus),
  };
}

export function advanceAlchemyTick(
  state: AlchemyRunesState,
  seed: number,
): AdvanceAlchemyTickResult {
  const safeState = sanitizeAlchemyState(state);
  const normalizedSeed = normalizeSeed(seed);

  const primaryIndex = normalizedSeed % BIOME_HERBS.length;
  const harvestedBiomeId = BIOME_HERBS[primaryIndex].biomeId;

  const nextHerbs: Record<AlchemyBiomeId, number> = {
    ...safeState.herbs,
    [harvestedBiomeId]: safeState.herbs[harvestedBiomeId] + 1,
  };

  let herbsAdded = 1;
  if (safeState.labLevel >= 5) {
    const secondaryIndex = (normalizedSeed + 3) % BIOME_HERBS.length;
    const secondaryBiomeId = BIOME_HERBS[secondaryIndex].biomeId;
    nextHerbs[secondaryBiomeId] = nextHerbs[secondaryBiomeId] + 1;
    herbsAdded = 2;
  }

  const updatedState: AlchemyRunesState = {
    ...safeState,
    herbs: nextHerbs,
  };

  return {
    updatedState,
    harvestedBiomeId,
    herbsAdded,
    summary: evaluateAlchemySummary(updatedState),
  };
}
