export type RuinSiteId =
  | 'sunken_observatory'
  | 'obsidian_vault'
  | 'astral_necropolis'
  | 'precursor_spire';

export type RelicRarity = 'rare' | 'mythic' | 'forbidden';

export type RelicBonusDomain = 'research' | 'combat' | 'economy' | 'dao';

export interface AncientRuinSite {
  id: RuinSiteId;
  nameFa: string;
  nameEn: string;
  depthMeters: number;
  maxDepthMeters: number;
  excavationCostEnergy: number;
  excavationCostGold: number;
  curseRiskPercent: number;
  completed: boolean;
}

export interface ForbiddenRelicEntity {
  id: string;
  nameFa: string;
  nameEn: string;
  siteId: RuinSiteId;
  rarity: RelicRarity;
  domain: RelicBonusDomain;
  bonusPercent: number;
  cursed: boolean;
  purified: boolean;
  discoveredYear: number;
}

export interface ArchaeologyLogEntry {
  id: string;
  titleFa: string;
  titleEn: string;
  year: number;
}

export interface ArchaeologyState {
  instituteLevel: number;
  sites: AncientRuinSite[];
  relics: ForbiddenRelicEntity[];
  excavationsPerformed: number;
  ancientKnowledgePoints: number;
  recentLogs: ArchaeologyLogEntry[];
}

export interface ArchaeologySummaryReport {
  rankFa: string;
  rankEn: string;
  completedSites: number;
  totalSites: number;
  relicsDiscovered: number;
  unpurifiedForbiddenCount: number;
  researchBonusPercent: number;
  combatBonusPercent: number;
  economyBonusPercent: number;
  daoBonusPercent: number;
}

export interface InstituteUpgradeResult {
  success: boolean;
  updatedState: ArchaeologyState;
  updatedResources: { materials: number; gold: number };
  reasonFa: string;
  reasonEn: string;
}

export interface ExcavateRuinResult {
  success: boolean;
  updatedState: ArchaeologyState;
  updatedResources: { energy: number; gold: number };
  depthGained: number;
  knowledgeGained: number;
  discoveredRelic: ForbiddenRelicEntity | null;
  curseEnergyDrain: number;
  reasonFa: string;
  reasonEn: string;
}

export interface PurifyRelicResult {
  success: boolean;
  updatedState: ArchaeologyState;
  updatedResources: { energy: number; gold: number };
  reasonFa: string;
  reasonEn: string;
}

export interface AdvanceArchaeologyTickResult {
  updatedState: ArchaeologyState;
  knowledgeAdded: number;
  relicResearchGold: number;
  summary: ArchaeologySummaryReport;
}

export const MAX_ARCHAEOLOGY_INSTITUTE_LEVEL = 10;
export const MAX_RELICS_STORED = 20;
export const MAX_ARCHAEOLOGY_LOGS = 10;
export const PURIFY_RELIC_ENERGY_COST = 50;
export const PURIFY_RELIC_GOLD_COST = 70;
export const PURIFY_RELIC_BONUS_STEP = 5;
export const PURIFY_RELIC_KNOWLEDGE_GAIN = 20;

const VALID_SITE_IDS: RuinSiteId[] = [
  'sunken_observatory',
  'obsidian_vault',
  'astral_necropolis',
  'precursor_spire',
];

const VALID_DOMAINS: RelicBonusDomain[] = ['research', 'combat', 'economy', 'dao'];
const VALID_RARITIES: RelicRarity[] = ['rare', 'mythic', 'forbidden'];

const INITIAL_RUIN_SITES: AncientRuinSite[] = [
  {
    id: 'sunken_observatory',
    nameFa: 'رصدخانه غرقشده',
    nameEn: 'Sunken Observatory',
    depthMeters: 0,
    maxDepthMeters: 100,
    excavationCostEnergy: 25,
    excavationCostGold: 40,
    curseRiskPercent: 12,
    completed: false,
  },
  {
    id: 'obsidian_vault',
    nameFa: 'سرداب ابسیدین',
    nameEn: 'Obsidian Vault',
    depthMeters: 0,
    maxDepthMeters: 150,
    excavationCostEnergy: 35,
    excavationCostGold: 60,
    curseRiskPercent: 22,
    completed: false,
  },
  {
    id: 'astral_necropolis',
    nameFa: 'گورستان اختر',
    nameEn: 'Astral Necropolis',
    depthMeters: 0,
    maxDepthMeters: 200,
    excavationCostEnergy: 45,
    excavationCostGold: 85,
    curseRiskPercent: 35,
    completed: false,
  },
  {
    id: 'precursor_spire',
    nameFa: 'برج پیشینیان',
    nameEn: 'Precursor Spire',
    depthMeters: 0,
    maxDepthMeters: 300,
    excavationCostEnergy: 60,
    excavationCostGold: 120,
    curseRiskPercent: 48,
    completed: false,
  },
];

interface RelicTemplate {
  nameFa: string;
  nameEn: string;
  domain: RelicBonusDomain;
}

const RELIC_TEMPLATES: Record<RelicRarity, RelicTemplate[]> = {
  rare: [
    {
      nameFa: 'اسطرلاب برنجی کهن',
      nameEn: 'Ancient Brass Astrolabe',
      domain: 'research',
    },
    {
      nameFa: 'خنجر سنگ ستاره',
      nameEn: 'Starstone Dagger',
      domain: 'combat',
    },
    {
      nameFa: 'مهر تجاری پیشینیان',
      nameEn: 'Precursor Trade Seal',
      domain: 'economy',
    },
    {
      nameFa: 'تسبیح یشم خاموش',
      nameEn: 'Silent Jade Prayer Beads',
      domain: 'dao',
    },
  ],
  mythic: [
    {
      nameFa: 'منشور حافظه اختر',
      nameEn: 'Astral Memory Prism',
      domain: 'research',
    },
    {
      nameFa: 'سپر کوره خورشیدی',
      nameEn: 'Solar Forge Aegis',
      domain: 'combat',
    },
    {
      nameFa: 'ترازوی زرین کیهانی',
      nameEn: 'Cosmic Golden Scales',
      domain: 'economy',
    },
    {
      nameFa: 'لوح مراقبه ابدی',
      nameEn: 'Tablet of Eternal Meditation',
      domain: 'dao',
    },
  ],
  forbidden: [
    {
      nameFa: 'کدکس خلقت ممنوعه',
      nameEn: 'Forbidden Codex of Genesis',
      domain: 'research',
    },
    {
      nameFa: 'تاج تیغهای خلاء',
      nameEn: 'Crown of Void Blades',
      domain: 'combat',
    },
    {
      nameFa: 'سند خزانه سقوطکرده',
      nameEn: 'Ledger of the Fallen Vault',
      domain: 'economy',
    },
    {
      nameFa: 'قلب دائوی شکسته',
      nameEn: 'Shattered Dao Heart',
      domain: 'dao',
    },
  ],
};

function sanitizeNonNegativeNumber(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Object.is(value, -0) ? 0 : value;
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  return Math.floor(sanitizeNonNegativeNumber(value, fallback));
}

function sanitizeInstituteLevel(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 1;
  }
  return Math.max(1, Math.min(MAX_ARCHAEOLOGY_INSTITUTE_LEVEL, Math.floor(value)));
}

function normalizeSeed(seed: unknown): number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return 0;
  }
  return Math.abs(Math.trunc(seed));
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, value));
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
}

function deterministicMix(a: number, b: number, c: number): number {
  const x = Math.imul((a + 1) | 0, 2654435761) ^ Math.imul((b + 7) | 0, 2246822519);
  const y = x ^ Math.imul((c + 13) | 0, 3266489917);
  return Math.abs(y >>> 0);
}

function sanitizeSite(site: Partial<AncientRuinSite> | undefined, fallback: AncientRuinSite): AncientRuinSite {
  const maxDepth = Math.max(10, sanitizeNonNegativeInt(site?.maxDepthMeters, fallback.maxDepthMeters));
  const rawDepth = sanitizeNonNegativeInt(site?.depthMeters, fallback.depthMeters);
  const depthMeters = clamp(rawDepth, 0, maxDepth);
  const curseRiskPercent = clamp(
    Math.round(sanitizeNonNegativeNumber(site?.curseRiskPercent, fallback.curseRiskPercent)),
    5,
    60,
  );
  const completed = Boolean(site?.completed) || depthMeters >= maxDepth;

  return {
    id: fallback.id,
    nameFa: typeof site?.nameFa === 'string' && site.nameFa.length > 0 ? site.nameFa : fallback.nameFa,
    nameEn: typeof site?.nameEn === 'string' && site.nameEn.length > 0 ? site.nameEn : fallback.nameEn,
    depthMeters: completed ? maxDepth : depthMeters,
    maxDepthMeters: maxDepth,
    excavationCostEnergy: Math.max(
      1,
      sanitizeNonNegativeInt(site?.excavationCostEnergy, fallback.excavationCostEnergy),
    ),
    excavationCostGold: Math.max(
      1,
      sanitizeNonNegativeInt(site?.excavationCostGold, fallback.excavationCostGold),
    ),
    curseRiskPercent,
    completed,
  };
}

function sanitizeRelic(relic: Partial<ForbiddenRelicEntity>, index: number): ForbiddenRelicEntity | null {
  if (!relic || typeof relic !== 'object') {
    return null;
  }
  const siteId = VALID_SITE_IDS.includes(relic.siteId as RuinSiteId)
    ? (relic.siteId as RuinSiteId)
    : 'sunken_observatory';
  const rarity = VALID_RARITIES.includes(relic.rarity as RelicRarity)
    ? (relic.rarity as RelicRarity)
    : 'rare';
  const domain = VALID_DOMAINS.includes(relic.domain as RelicBonusDomain)
    ? (relic.domain as RelicBonusDomain)
    : 'research';

  const bonusPercent = clamp(
    Math.round(sanitizeNonNegativeNumber(relic.bonusPercent, 5)),
    5,
    35,
  );
  const purified = Boolean(relic.purified);
  const cursed = purified ? false : Boolean(relic.cursed);

  return {
    id: typeof relic.id === 'string' && relic.id.length > 0 ? relic.id : `relic-${index}`,
    nameFa: typeof relic.nameFa === 'string' && relic.nameFa.length > 0 ? relic.nameFa : 'عتیقه ناشناخته',
    nameEn: typeof relic.nameEn === 'string' && relic.nameEn.length > 0 ? relic.nameEn : 'Unknown Relic',
    siteId,
    rarity,
    domain,
    bonusPercent,
    cursed,
    purified,
    discoveredYear: sanitizeNonNegativeInt(relic.discoveredYear, 0),
  };
}

function sanitizeArchaeologyState(
  state: ArchaeologyState | undefined | null,
): ArchaeologyState {
  const rawSites = Array.isArray(state?.sites) ? state.sites : [];
  const safeSites = INITIAL_RUIN_SITES.map((fallback) => {
    const matched = rawSites.find((entry) => entry && entry.id === fallback.id);
    return sanitizeSite(matched, fallback);
  });

  const rawRelics = Array.isArray(state?.relics) ? state.relics : [];
  const safeRelics: ForbiddenRelicEntity[] = [];
  for (let i = 0; i < rawRelics.length && safeRelics.length < MAX_RELICS_STORED; i += 1) {
    const sanitized = sanitizeRelic(rawRelics[i], i);
    if (sanitized) {
      safeRelics.push(sanitized);
    }
  }

  const rawLogs = Array.isArray(state?.recentLogs) ? state.recentLogs : [];
  const safeLogs: ArchaeologyLogEntry[] = rawLogs
    .filter((entry): entry is ArchaeologyLogEntry => Boolean(entry && typeof entry === 'object'))
    .slice(0, MAX_ARCHAEOLOGY_LOGS)
    .map((entry, index) => ({
      id: typeof entry.id === 'string' && entry.id.length > 0 ? entry.id : `arch-log-${index}`,
      titleFa: typeof entry.titleFa === 'string' ? entry.titleFa : '',
      titleEn: typeof entry.titleEn === 'string' ? entry.titleEn : '',
      year: sanitizeNonNegativeInt(entry.year, 0),
    }));

  return {
    instituteLevel: sanitizeInstituteLevel(state?.instituteLevel),
    sites: safeSites,
    relics: safeRelics,
    excavationsPerformed: sanitizeNonNegativeInt(state?.excavationsPerformed, 0),
    ancientKnowledgePoints: sanitizeNonNegativeInt(state?.ancientKnowledgePoints, 0),
    recentLogs: safeLogs,
  };
}

export function createInitialArchaeologyState(): ArchaeologyState {
  return {
    instituteLevel: 1,
    sites: INITIAL_RUIN_SITES.map((site) => ({ ...site })),
    relics: [],
    excavationsPerformed: 0,
    ancientKnowledgePoints: 0,
    recentLogs: [],
  };
}

export function getInstituteUpgradeCost(instituteLevel: number): {
  materials: number;
  gold: number;
} {
  const safeLevel = sanitizeInstituteLevel(instituteLevel);
  const offset = safeLevel - 1;
  return {
    materials: 140 * safeLevel + 35 * offset * offset,
    gold: 120 * safeLevel + 30 * offset * offset,
  };
}

export function upgradeArchaeologyInstitute(
  state: ArchaeologyState,
  resources: { materials: number; gold: number },
): InstituteUpgradeResult {
  const safeState = sanitizeArchaeologyState(state);
  const safeMaterials = sanitizeNonNegativeNumber(resources?.materials, 0);
  const safeGold = sanitizeNonNegativeNumber(resources?.gold, 0);

  if (safeState.instituteLevel >= MAX_ARCHAEOLOGY_INSTITUTE_LEVEL) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { materials: safeMaterials, gold: safeGold },
      reasonFa: 'انستیتو باستانشناسی به حداکثر سطح (۱۰) رسیده است.',
      reasonEn: 'Archaeology institute has already reached maximum level (10).',
    };
  }

  const cost = getInstituteUpgradeCost(safeState.instituteLevel);
  if (safeMaterials < cost.materials || safeGold < cost.gold) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { materials: safeMaterials, gold: safeGold },
      reasonFa: 'مصالح یا طلای کافی برای ارتقای انستیتو باستانشناسی وجود ندارد.',
      reasonEn: 'Insufficient materials or gold to upgrade the archaeology institute.',
    };
  }

  const nextLevel = safeState.instituteLevel + 1;
  const updatedState: ArchaeologyState = {
    ...safeState,
    instituteLevel: nextLevel,
  };

  return {
    success: true,
    updatedState,
    updatedResources: {
      materials: Math.max(0, safeMaterials - cost.materials),
      gold: Math.max(0, safeGold - cost.gold),
    },
    reasonFa: `انستیتو باستانشناسی به سطح ${nextLevel} ارتقا یافت.`,
    reasonEn: `Archaeology institute upgraded to level ${nextLevel}.`,
  };
}

function buildDiscoveredRelic(params: {
  site: AncientRuinSite;
  nextDepth: number;
  completedNow: boolean;
  instituteLevel: number;
  currentYear: number;
  excavationNumber: number;
  existingRelicsCount: number;
  seed: number;
}): ForbiddenRelicEntity {
  const {
    site,
    nextDepth,
    completedNow,
    instituteLevel,
    currentYear,
    excavationNumber,
    existingRelicsCount,
    seed,
  } = params;

  const hash = deterministicMix(seed, excavationNumber, nextDepth + existingRelicsCount);
  const isDeepDiscovery =
    completedNow ||
    site.id === 'astral_necropolis' ||
    site.id === 'precursor_spire' ||
    nextDepth >= Math.floor(site.maxDepthMeters * 0.6);

  let rarity: RelicRarity;
  let cursed: boolean;
  let purified: boolean;
  let bonusPercent: number;

  if (isDeepDiscovery) {
    rarity = 'forbidden';
    cursed = true;
    purified = false;
    bonusPercent = clamp(20 + Math.min(8, Math.floor(instituteLevel / 2)) + (hash % 7), 20, 35);
  } else if (hash % 100 < 35 + instituteLevel * 3) {
    rarity = 'mythic';
    cursed = false;
    purified = true;
    bonusPercent = clamp(12 + (hash % 9), 5, 35);
  } else {
    rarity = 'rare';
    cursed = false;
    purified = true;
    bonusPercent = clamp(6 + (hash % 7), 5, 35);
  }

  const templates = RELIC_TEMPLATES[rarity];
  const template = templates[(hash + existingRelicsCount) % templates.length];

  return {
    id: `relic-${site.id}-${currentYear}-${excavationNumber}-${existingRelicsCount + 1}`,
    nameFa: template.nameFa,
    nameEn: template.nameEn,
    siteId: site.id,
    rarity,
    domain: template.domain,
    bonusPercent,
    cursed,
    purified,
    discoveredYear: currentYear,
  };
}

export function excavateRuinSite(
  state: ArchaeologyState,
  siteId: RuinSiteId,
  resources: { energy: number; gold: number },
  currentYear: number,
  seed: number,
): ExcavateRuinResult {
  const safeState = sanitizeArchaeologyState(state);
  const safeEnergy = sanitizeNonNegativeNumber(resources?.energy, 0);
  const safeGold = sanitizeNonNegativeNumber(resources?.gold, 0);
  const safeYear = sanitizeNonNegativeInt(currentYear, 0);
  const normalizedSeed = normalizeSeed(seed);

  const siteIndex = safeState.sites.findIndex((entry) => entry.id === siteId);
  if (siteIndex === -1) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { energy: safeEnergy, gold: safeGold },
      depthGained: 0,
      knowledgeGained: 0,
      discoveredRelic: null,
      curseEnergyDrain: 0,
      reasonFa: 'محوطه باستانی انتخاب‌شده معتبر نیست.',
      reasonEn: 'Selected ancient ruin site is invalid.',
    };
  }

  const site = safeState.sites[siteIndex];
  if (site.completed) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { energy: safeEnergy, gold: safeGold },
      depthGained: 0,
      knowledgeGained: 0,
      discoveredRelic: null,
      curseEnergyDrain: 0,
      reasonFa: `کاوش ${site.nameFa} پیشتر به پایان رسیده است.`,
      reasonEn: `${site.nameEn} has already been completely excavated.`,
    };
  }

  if (safeEnergy < site.excavationCostEnergy || safeGold < site.excavationCostGold) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { energy: safeEnergy, gold: safeGold },
      depthGained: 0,
      knowledgeGained: 0,
      discoveredRelic: null,
      curseEnergyDrain: 0,
      reasonFa: 'انرژی یا طلای کافی برای حفاری این محوطه وجود ندارد.',
      reasonEn: 'Insufficient energy or gold to excavate this ruin site.',
    };
  }

  const nextExcavations = safeState.excavationsPerformed + 1;
  const remainingEnergyAfterCost = Math.max(0, safeEnergy - site.excavationCostEnergy);
  const remainingGold = Math.max(0, safeGold - site.excavationCostGold);

  const seededVariance = deterministicMix(normalizedSeed, nextExcavations, siteIndex + 1) % 11;
  const rawAdvance = 25 + safeState.instituteLevel * 5 + seededVariance;
  const nextDepth = Math.min(site.maxDepthMeters, site.depthMeters + rawAdvance);
  const depthGained = Math.max(0, nextDepth - site.depthMeters);
  const completedNow = nextDepth >= site.maxDepthMeters;

  const baseKnowledge = 15 + safeState.instituteLevel * 3;
  const knowledgeGained = completedNow ? baseKnowledge * 2 : baseKnowledge;

  const discoveryRoll =
    deterministicMix(normalizedSeed + 41, nextExcavations, nextDepth) % 100;
  const discoveryChance = 28 + safeState.instituteLevel * 4;
  const canStoreRelic = safeState.relics.length < MAX_RELICS_STORED;
  const shouldDiscoverRelic =
    canStoreRelic && (completedNow || discoveryRoll < discoveryChance);

  const discoveredRelic = shouldDiscoverRelic
    ? buildDiscoveredRelic({
        site,
        nextDepth,
        completedNow,
        instituteLevel: safeState.instituteLevel,
        currentYear: safeYear,
        excavationNumber: nextExcavations,
        existingRelicsCount: safeState.relics.length,
        seed: normalizedSeed,
      })
    : null;

  const curseRoll =
    deterministicMix(normalizedSeed + 97, nextExcavations, site.curseRiskPercent) % 100;
  const curseTriggered =
    Boolean(discoveredRelic?.cursed) || curseRoll < site.curseRiskPercent;

  const rawCurseDrain = curseTriggered
    ? Math.max(5, Math.round(site.curseRiskPercent * 0.55) - safeState.instituteLevel * 2)
    : 0;
  const curseEnergyDrain = Math.min(remainingEnergyAfterCost, rawCurseDrain);
  const finalEnergy = Math.max(0, remainingEnergyAfterCost - curseEnergyDrain);

  const updatedSites = safeState.sites.map((entry, idx) =>
    idx === siteIndex
      ? {
          ...entry,
          depthMeters: nextDepth,
          completed: completedNow,
        }
      : entry,
  );

  const updatedRelics = discoveredRelic
    ? [discoveredRelic, ...safeState.relics].slice(0, MAX_RELICS_STORED)
    : safeState.relics;

  const logTitleFa = discoveredRelic
    ? `حفاری ${site.nameFa}: کشف ${discoveredRelic.nameFa}`
    : completedNow
      ? `تکمیل کاوش ${site.nameFa}`
      : `پیشرفت حفاری در ${site.nameFa} (+${depthGained} متر)`;

  const logTitleEn = discoveredRelic
    ? `Excavated ${site.nameEn}: Found ${discoveredRelic.nameEn}`
    : completedNow
      ? `Completed excavation of ${site.nameEn}`
      : `Excavation progress in ${site.nameEn} (+${depthGained}m)`;

  const newLog: ArchaeologyLogEntry = {
    id: `excavate-${site.id}-${safeYear}-${nextExcavations}`,
    titleFa: logTitleFa,
    titleEn: logTitleEn,
    year: safeYear,
  };

  const updatedState: ArchaeologyState = {
    ...safeState,
    sites: updatedSites,
    relics: updatedRelics,
    excavationsPerformed: nextExcavations,
    ancientKnowledgePoints: safeState.ancientKnowledgePoints + knowledgeGained,
    recentLogs: [newLog, ...safeState.recentLogs].slice(0, MAX_ARCHAEOLOGY_LOGS),
  };

  return {
    success: true,
    updatedState,
    updatedResources: {
      energy: finalEnergy,
      gold: remainingGold,
    },
    depthGained,
    knowledgeGained,
    discoveredRelic,
    curseEnergyDrain,
    reasonFa: logTitleFa,
    reasonEn: logTitleEn,
  };
}

export function purifyForbiddenRelic(
  state: ArchaeologyState,
  relicId: string,
  resources: { energy: number; gold: number },
  currentYear: number,
): PurifyRelicResult {
  const safeState = sanitizeArchaeologyState(state);
  const safeEnergy = sanitizeNonNegativeNumber(resources?.energy, 0);
  const safeGold = sanitizeNonNegativeNumber(resources?.gold, 0);
  const safeYear = sanitizeNonNegativeInt(currentYear, 0);

  const relicIndex = safeState.relics.findIndex((entry) => entry.id === relicId);
  if (relicIndex === -1) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { energy: safeEnergy, gold: safeGold },
      reasonFa: 'عتیقه انتخاب‌شده یافت نشد.',
      reasonEn: 'Selected relic was not found.',
    };
  }

  const target = safeState.relics[relicIndex];
  if (!target.cursed || target.purified) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { energy: safeEnergy, gold: safeGold },
      reasonFa: `${target.nameFa} پیشتر تطهیر شده یا نفرین‌شده نیست.`,
      reasonEn: `${target.nameEn} is already purified or not cursed.`,
    };
  }

  if (safeEnergy < PURIFY_RELIC_ENERGY_COST || safeGold < PURIFY_RELIC_GOLD_COST) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { energy: safeEnergy, gold: safeGold },
      reasonFa: 'انرژی یا طلای کافی برای تطهیر عتیقه ممنوعه وجود ندارد.',
      reasonEn: 'Insufficient energy or gold to purify this forbidden relic.',
    };
  }

  const updatedRelics = safeState.relics.map((entry, idx) =>
    idx === relicIndex
      ? {
          ...entry,
          cursed: false,
          purified: true,
          bonusPercent: clamp(entry.bonusPercent + PURIFY_RELIC_BONUS_STEP, 5, 35),
        }
      : entry,
  );

  const newLog: ArchaeologyLogEntry = {
    id: `purify-${target.id}-${safeYear}`,
    titleFa: `تطهیر ${target.nameFa}`,
    titleEn: `Purified ${target.nameEn}`,
    year: safeYear,
  };

  const updatedState: ArchaeologyState = {
    ...safeState,
    relics: updatedRelics,
    ancientKnowledgePoints: safeState.ancientKnowledgePoints + PURIFY_RELIC_KNOWLEDGE_GAIN,
    recentLogs: [newLog, ...safeState.recentLogs].slice(0, MAX_ARCHAEOLOGY_LOGS),
  };

  return {
    success: true,
    updatedState,
    updatedResources: {
      energy: Math.max(0, safeEnergy - PURIFY_RELIC_ENERGY_COST),
      gold: Math.max(0, safeGold - PURIFY_RELIC_GOLD_COST),
    },
    reasonFa: `${target.nameFa} با موفقیت تطهیر شد.`,
    reasonEn: `${target.nameEn} purified successfully.`,
  };
}

export function evaluateArchaeologySummary(
  state: ArchaeologyState,
): ArchaeologySummaryReport {
  const safeState = sanitizeArchaeologyState(state);

  const completedSites = safeState.sites.filter((site) => site.completed).length;
  const totalSites = safeState.sites.length;
  const relicsDiscovered = safeState.relics.length;

  let unpurifiedForbiddenCount = 0;
  let researchBonus = 0;
  let combatBonus = 0;
  let economyBonus = 0;
  let daoBonus = 0;

  for (const relic of safeState.relics) {
    const isUnpurifiedCursed = relic.cursed && !relic.purified;
    if (isUnpurifiedCursed) {
      unpurifiedForbiddenCount += 1;
    }
    const effectiveBonus = isUnpurifiedCursed
      ? Math.floor(relic.bonusPercent / 2)
      : relic.bonusPercent;

    switch (relic.domain) {
      case 'research':
        researchBonus += effectiveBonus;
        break;
      case 'combat':
        combatBonus += effectiveBonus;
        break;
      case 'economy':
        economyBonus += effectiveBonus;
        break;
      case 'dao':
        daoBonus += effectiveBonus;
        break;
    }
  }

  let rankFa = 'کاوشگر خرابهها';
  let rankEn = 'Ruin Explorer';
  if (completedSites >= 3 || relicsDiscovered >= 5) {
    rankFa = 'نگهبان اسرار ممنوعه';
    rankEn = 'Keeper of Forbidden Secrets';
  } else if (completedSites >= 1 || relicsDiscovered >= 2) {
    rankFa = 'باستانشناس کهکشانی';
    rankEn = 'Galactic Archaeologist';
  }

  return {
    rankFa,
    rankEn,
    completedSites,
    totalSites,
    relicsDiscovered,
    unpurifiedForbiddenCount,
    researchBonusPercent: clampPercent(researchBonus),
    combatBonusPercent: clampPercent(combatBonus),
    economyBonusPercent: clampPercent(economyBonus),
    daoBonusPercent: clampPercent(daoBonus),
  };
}

export function advanceArchaeologyTick(
  state: ArchaeologyState,
  seed: number,
): AdvanceArchaeologyTickResult {
  const safeState = sanitizeArchaeologyState(state);
  const normalizedSeed = normalizeSeed(seed);

  const knowledgeAdded = 2 + safeState.instituteLevel + (normalizedSeed % 3);
  const purifiedRelicsCount = safeState.relics.filter(
    (relic) => relic.purified && !relic.cursed,
  ).length;
  const completedSites = safeState.sites.filter((site) => site.completed).length;
  const relicResearchGold = purifiedRelicsCount * 12 + completedSites * 15;

  const updatedState: ArchaeologyState = {
    ...safeState,
    ancientKnowledgePoints: safeState.ancientKnowledgePoints + knowledgeAdded,
  };

  return {
    updatedState,
    knowledgeAdded,
    relicResearchGold,
    summary: evaluateArchaeologySummary(updatedState),
  };
}
