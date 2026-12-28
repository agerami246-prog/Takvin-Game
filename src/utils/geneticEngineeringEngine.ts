export type BaseRaceId = 'human' | 'mantis' | 'titan' | 'starborn';

export type MutationType = 'cosmic_skin' | 'quantum_mind' | 'titan_muscle';

export interface BaseRaceTemplate {
  id: BaseRaceId;
  nameFa: string;
  strength: number;
  intellect: number;
  adaptability: number;
}

export interface HybridRaceState {
  id: string;
  nameFa: string;
  parentA: BaseRaceId;
  parentB: BaseRaceId;
  strength: number;
  intellect: number;
  adaptability: number;
  stabilityPercent: number;
  mutations: MutationType[];
}

export interface GeneticEngineeringState {
  labLevel: number;
  hybrids: HybridRaceState[];
  totalExperiments: number;
}

export interface GeneticBonusesReport {
  hybridCount: number;
  combatBonusPercent: number;
  researchBonusPercent: number;
  economyBonusPercent: number;
  avgStabilityPercent: number;
}

export interface GeneticResourcePool {
  energy: number;
  gold: number;
}

export interface MutationDefinition {
  id: MutationType;
  nameFa: string;
  statLabelFa: string;
  statBoost: number;
}

export const MAX_LAB_LEVEL = 10;
export const MAX_HYBRIDS = 12;

export const SPLICE_COST: Readonly<GeneticResourcePool> = {
  energy: 60,
  gold: 90,
};

export const MUTATION_COST: Readonly<GeneticResourcePool> = {
  energy: 45,
  gold: 65,
};

export const BASE_RACES: BaseRaceTemplate[] = [
  {
    id: 'human',
    nameFa: 'انسان',
    strength: 55,
    intellect: 65,
    adaptability: 80,
  },
  {
    id: 'mantis',
    nameFa: 'مانتیس',
    strength: 75,
    intellect: 55,
    adaptability: 70,
  },
  {
    id: 'titan',
    nameFa: 'تایتان سنگی',
    strength: 90,
    intellect: 45,
    adaptability: 65,
  },
  {
    id: 'starborn',
    nameFa: 'روح ستاره‌ای',
    strength: 50,
    intellect: 90,
    adaptability: 60,
  },
];

export const MUTATION_CATALOG: MutationDefinition[] = [
  {
    id: 'cosmic_skin',
    nameFa: 'پوست کیهانی',
    statLabelFa: '+۱۲ سازگاری',
    statBoost: 12,
  },
  {
    id: 'quantum_mind',
    nameFa: 'مغز کوانتومی',
    statLabelFa: '+۱۲ هوش',
    statBoost: 12,
  },
  {
    id: 'titan_muscle',
    nameFa: 'عضلات تایتانی',
    statLabelFa: '+۱۲ قدرت',
    statBoost: 12,
  },
];

const VALID_MUTATIONS: ReadonlySet<MutationType> = new Set<MutationType>([
  'cosmic_skin',
  'quantum_mind',
  'titan_muscle',
]);

const MUTATION_SALT: Record<MutationType, number> = {
  cosmic_skin: 101,
  quantum_mind: 211,
  titan_muscle: 307,
};

function safeFinite(val: number, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function safeNonNegative(val: number): number {
  const n = safeFinite(val, 0);
  return n < 0 ? 0 : n;
}

function clamp(val: number, min: number, max: number): number {
  const n = safeFinite(val, min);
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

function deterministicUnit(seed: number, salt: number): number {
  const safeSeed = Math.floor(safeFinite(seed, 0)) | 0;
  const safeSalt = Math.floor(safeFinite(salt, 0)) | 0;
  let t = (safeSeed + Math.imul(safeSalt, 0x9e3779b1) + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function sanitizeResources(resources: GeneticResourcePool): GeneticResourcePool {
  return {
    energy: safeNonNegative(resources?.energy),
    gold: safeNonNegative(resources?.gold),
  };
}

function sanitizeHybrid(hybrid: HybridRaceState): HybridRaceState {
  const uniqueMutations: MutationType[] = [];
  if (Array.isArray(hybrid?.mutations)) {
    for (const m of hybrid.mutations) {
      if (VALID_MUTATIONS.has(m) && !uniqueMutations.includes(m)) {
        uniqueMutations.push(m);
      }
    }
  }

  return {
    id: typeof hybrid?.id === 'string' && hybrid.id.length > 0 ? hybrid.id : 'hybrid_unknown',
    nameFa: typeof hybrid?.nameFa === 'string' && hybrid.nameFa.length > 0 ? hybrid.nameFa : 'نژاد هیبریدی',
    parentA: hybrid?.parentA ?? 'human',
    parentB: hybrid?.parentB ?? 'mantis',
    strength: Math.round(safeNonNegative(hybrid?.strength)),
    intellect: Math.round(safeNonNegative(hybrid?.intellect)),
    adaptability: Math.round(safeNonNegative(hybrid?.adaptability)),
    stabilityPercent: Math.round(clamp(hybrid?.stabilityPercent, 10, 100)),
    mutations: uniqueMutations,
  };
}

function sanitizeState(state: GeneticEngineeringState): GeneticEngineeringState {
  const safeLabLevel = Math.round(clamp(Math.floor(safeFinite(state?.labLevel, 1)), 1, MAX_LAB_LEVEL));
  const safeExperiments = Math.floor(safeNonNegative(state?.totalExperiments));
  const rawHybrids = Array.isArray(state?.hybrids) ? state.hybrids : [];
  const safeHybrids = rawHybrids.slice(0, MAX_HYBRIDS).map(sanitizeHybrid);

  return {
    labLevel: safeLabLevel,
    hybrids: safeHybrids,
    totalExperiments: safeExperiments,
  };
}

export function createInitialGeneticEngineeringState(): GeneticEngineeringState {
  return {
    labLevel: 1,
    hybrids: [],
    totalExperiments: 0,
  };
}

export function getLabUpgradeCost(labLevel: number): GeneticResourcePool {
  const safeLevel = Math.round(clamp(Math.floor(safeFinite(labLevel, 1)), 1, MAX_LAB_LEVEL));
  return {
    energy: 80 + safeLevel * 45,
    gold: 120 + safeLevel * 70,
  };
}

export function upgradeGeneticsLab(
  state: GeneticEngineeringState,
  resources: GeneticResourcePool
): {
  success: boolean;
  updatedState: GeneticEngineeringState;
  updatedResources: GeneticResourcePool;
  reasonFa: string;
} {
  const safeState = sanitizeState(state);
  const safeResources = sanitizeResources(resources);

  if (safeState.labLevel >= MAX_LAB_LEVEL) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'آزمایشگاه ژنتیک به حداکثر سطح ممکن (۱۰) رسیده است.',
    };
  }

  const cost = getLabUpgradeCost(safeState.labLevel);
  if (safeResources.energy < cost.energy || safeResources.gold < cost.gold) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: `منابع کافی برای ارتقای آزمایشگاه وجود ندارد (نیاز به ${cost.energy} انرژی و ${cost.gold} طلا).`,
    };
  }

  const nextLevel = safeState.labLevel + 1;
  return {
    success: true,
    updatedState: {
      ...safeState,
      labLevel: nextLevel,
    },
    updatedResources: {
      energy: safeResources.energy - cost.energy,
      gold: safeResources.gold - cost.gold,
    },
    reasonFa: `آزمایشگاه ژنتیک با موفقیت به سطح ${nextLevel} ارتقا یافت.`,
  };
}

export function spliceRaces(
  state: GeneticEngineeringState,
  parentA: BaseRaceId,
  parentB: BaseRaceId,
  resources: GeneticResourcePool,
  seed: number
): {
  success: boolean;
  updatedState: GeneticEngineeringState;
  updatedResources: GeneticResourcePool;
  createdHybrid: HybridRaceState | null;
  reasonFa: string;
} {
  const safeState = sanitizeState(state);
  const safeResources = sanitizeResources(resources);

  const raceA = BASE_RACES.find((r) => r.id === parentA);
  const raceB = BASE_RACES.find((r) => r.id === parentB);

  if (!raceA || !raceB) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      createdHybrid: null,
      reasonFa: 'نژادهای انتخاب‌شده برای پیوند معتبر نیستند.',
    };
  }

  if (parentA === parentB) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      createdHybrid: null,
      reasonFa: 'برای پیوند ژنتیکی باید دو نژاد متفاوت انتخاب کنید.',
    };
  }

  if (safeState.hybrids.length >= MAX_HYBRIDS) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      createdHybrid: null,
      reasonFa: `ظرفیت آزمایشگاه تکمیل است (حداکثر ${MAX_HYBRIDS} نژاد هیبریدی).`,
    };
  }

  if (safeResources.energy < SPLICE_COST.energy || safeResources.gold < SPLICE_COST.gold) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      createdHybrid: null,
      reasonFa: `منابع کافی برای پیوند نژادها وجود ندارد (نیاز به ${SPLICE_COST.energy} انرژی و ${SPLICE_COST.gold} طلا).`,
    };
  }

  const nextExperiment = safeState.totalExperiments + 1;
  const labStatBonus = (safeState.labLevel - 1) * 3;
  const baseSalt = nextExperiment * 17;

  const strVariance = Math.round(deterministicUnit(seed, baseSalt + 1) * 10) - 4;
  const intVariance = Math.round(deterministicUnit(seed, baseSalt + 2) * 10) - 4;
  const adpVariance = Math.round(deterministicUnit(seed, baseSalt + 3) * 10) - 4;
  const stabilityVariance = Math.round(deterministicUnit(seed, baseSalt + 4) * 16) - 6;
  const idSuffix = Math.floor(deterministicUnit(seed, baseSalt + 5) * 9000 + 1000);

  const createdHybrid: HybridRaceState = {
    id: `hybrid_${parentA}_${parentB}_${nextExperiment}_${idSuffix}`,
    nameFa: `پیوند ${raceA.nameFa}-${raceB.nameFa}`,
    parentA,
    parentB,
    strength: Math.max(10, Math.round((raceA.strength + raceB.strength) / 2 + labStatBonus + strVariance)),
    intellect: Math.max(10, Math.round((raceA.intellect + raceB.intellect) / 2 + labStatBonus + intVariance)),
    adaptability: Math.max(10, Math.round((raceA.adaptability + raceB.adaptability) / 2 + labStatBonus + adpVariance)),
    stabilityPercent: Math.round(clamp(62 + safeState.labLevel * 3 + stabilityVariance, 10, 100)),
    mutations: [],
  };

  return {
    success: true,
    updatedState: {
      ...safeState,
      hybrids: [...safeState.hybrids, createdHybrid],
      totalExperiments: nextExperiment,
    },
    updatedResources: {
      energy: safeResources.energy - SPLICE_COST.energy,
      gold: safeResources.gold - SPLICE_COST.gold,
    },
    createdHybrid,
    reasonFa: `نژاد هیبریدی «${createdHybrid.nameFa}» با پایداری ${createdHybrid.stabilityPercent}٪ خلق شد.`,
  };
}

export function applyLabMutation(
  state: GeneticEngineeringState,
  hybridId: string,
  mutation: MutationType,
  resources: GeneticResourcePool,
  seed: number
): {
  success: boolean;
  updatedState: GeneticEngineeringState;
  updatedResources: GeneticResourcePool;
  reasonFa: string;
} {
  const safeState = sanitizeState(state);
  const safeResources = sanitizeResources(resources);

  if (!VALID_MUTATIONS.has(mutation)) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'نوع جهش آزمایشگاهی معتبر نیست.',
    };
  }

  const targetIndex = safeState.hybrids.findIndex((h) => h.id === hybridId);
  if (targetIndex === -1) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'نژاد هیبریدی مورد نظر در آزمایشگاه یافت نشد.',
    };
  }

  const targetHybrid = safeState.hybrids[targetIndex];
  if (targetHybrid.mutations.includes(mutation)) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'این جهش قبلاً روی نژاد انتخاب‌شده اعمال شده است.',
    };
  }

  if (safeResources.energy < MUTATION_COST.energy || safeResources.gold < MUTATION_COST.gold) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: `منابع کافی برای اعمال جهش وجود ندارد (نیاز به ${MUTATION_COST.energy} انرژی و ${MUTATION_COST.gold} طلا).`,
    };
  }

  const nextExperiment = safeState.totalExperiments + 1;
  const basePenalty = Math.max(2, Math.round(16 - safeState.labLevel * 1.2));
  const variance =
    Math.round(
      deterministicUnit(seed, nextExperiment * 23 + MUTATION_SALT[mutation] + targetHybrid.mutations.length * 7) * 6
    ) - 3;

  const updatedHybrid: HybridRaceState = {
    ...targetHybrid,
    strength: mutation === 'titan_muscle' ? targetHybrid.strength + 12 : targetHybrid.strength,
    intellect: mutation === 'quantum_mind' ? targetHybrid.intellect + 12 : targetHybrid.intellect,
    adaptability: mutation === 'cosmic_skin' ? targetHybrid.adaptability + 12 : targetHybrid.adaptability,
    stabilityPercent: Math.round(clamp(targetHybrid.stabilityPercent - basePenalty + variance, 10, 100)),
    mutations: [...targetHybrid.mutations, mutation],
  };

  const nextHybrids = safeState.hybrids.map((h, idx) => (idx === targetIndex ? updatedHybrid : h));
  const mutationDef = MUTATION_CATALOG.find((m) => m.id === mutation);

  return {
    success: true,
    updatedState: {
      ...safeState,
      hybrids: nextHybrids,
      totalExperiments: nextExperiment,
    },
    updatedResources: {
      energy: safeResources.energy - MUTATION_COST.energy,
      gold: safeResources.gold - MUTATION_COST.gold,
    },
    reasonFa: `جهش «${mutationDef?.nameFa ?? mutation}» روی «${updatedHybrid.nameFa}» اعمال شد (پایداری: ${updatedHybrid.stabilityPercent}٪).`,
  };
}

export function calculateGeneticBonuses(state: GeneticEngineeringState): GeneticBonusesReport {
  const safeState = sanitizeState(state);
  const count = safeState.hybrids.length;

  if (count === 0) {
    return {
      hybridCount: 0,
      combatBonusPercent: 0,
      researchBonusPercent: 0,
      economyBonusPercent: 0,
      avgStabilityPercent: 0,
    };
  }

  let combatSum = 0;
  let researchSum = 0;
  let economySum = 0;
  let stabilitySum = 0;

  for (const hybrid of safeState.hybrids) {
    const stabilityFactor = hybrid.stabilityPercent / 100;
    combatSum += hybrid.strength * 0.08 * stabilityFactor;
    researchSum += hybrid.intellect * 0.08 * stabilityFactor;
    economySum += hybrid.adaptability * 0.08 * stabilityFactor;
    stabilitySum += hybrid.stabilityPercent;
  }

  return {
    hybridCount: count,
    combatBonusPercent: Math.round(combatSum),
    researchBonusPercent: Math.round(researchSum),
    economyBonusPercent: Math.round(economySum),
    avgStabilityPercent: Math.round(stabilitySum / count),
  };
}
