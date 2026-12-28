export type ChronicleCategory = 'founding' | 'war' | 'discovery' | 'lineage' | 'monument';

export interface ChronicleEntry {
  id: string;
  year: number;
  category: ChronicleCategory;
  titleFa: string;
  summaryFa: string;
}

export interface HeroLineageRecord {
  id: string;
  nameFa: string;
  generation: number;
  parentId: string | null;
  inheritedSkillFa: string;
  legacyPower: number;
  bornYear: number;
  active: boolean;
}

export interface MonumentCost {
  materials: number;
  gold: number;
}

export interface MonumentState {
  id: string;
  nameFa: string;
  descriptionFa: string;
  built: boolean;
  builtYear: number | null;
  cost: MonumentCost;
  prestigeBonus: number;
  legacyPowerBonusPercent: number;
}

export interface LineageBonuses {
  totalPrestige: number;
  legacyPowerMultiplier: number;
  activeGenerations: number;
  builtMonumentsCount: number;
}

export interface InheritHeroLineageResult {
  success: boolean;
  updatedLineage: HeroLineageRecord[];
  heir?: HeroLineageRecord;
  chronicleEntry?: ChronicleEntry;
  reasonFa: string;
}

export interface BuildMonumentResult {
  success: boolean;
  updatedMonuments: MonumentState[];
  updatedResources: MonumentCost;
  chronicleEntry?: ChronicleEntry;
  reasonFa: string;
}

const DEFAULT_MAX_CHRONICLE_ENTRIES = 40;
const PRESTIGE_PER_GENERATION = 15;
const LEGACY_MULTIPLIER_PER_INHERITED_GEN = 0.08;
const INHERITANCE_POWER_GROWTH_FACTOR = 1.25;

function safeNonNegative(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
    return 0;
  }
  return val;
}

function safePositiveInt(val: unknown, fallback = 1): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 1) {
    return fallback;
  }
  return Math.floor(val);
}

function safeYear(year?: number): number {
  return safePositiveInt(year, 1);
}

function safeMaxEntries(maxEntries?: number): number {
  if (typeof maxEntries !== 'number' || !Number.isFinite(maxEntries) || maxEntries < 1) {
    return DEFAULT_MAX_CHRONICLE_ENTRIES;
  }
  return Math.floor(maxEntries);
}

function cloneLineage(lineage: HeroLineageRecord[]): HeroLineageRecord[] {
  if (!Array.isArray(lineage)) return [];
  return lineage.map((hero) => ({
    ...hero,
    generation: safePositiveInt(hero.generation, 1),
    legacyPower: Math.max(1, Math.round(safeNonNegative(hero.legacyPower) || 1)),
    bornYear: safeYear(hero.bornYear),
    active: Boolean(hero.active),
  }));
}

function cloneMonuments(monuments: MonumentState[]): MonumentState[] {
  if (!Array.isArray(monuments)) return [];
  return monuments.map((monument) => ({
    ...monument,
    built: Boolean(monument.built),
    builtYear:
      monument.built && typeof monument.builtYear === 'number' && Number.isFinite(monument.builtYear)
        ? safeYear(monument.builtYear)
        : null,
    cost: {
      materials: safeNonNegative(monument.cost?.materials),
      gold: safeNonNegative(monument.cost?.gold),
    },
    prestigeBonus: safeNonNegative(monument.prestigeBonus),
    legacyPowerBonusPercent: safeNonNegative(monument.legacyPowerBonusPercent),
  }));
}

export function createInitialChronicle(startYear: number = 1): ChronicleEntry[] {
  const year = safeYear(startYear);
  return [
    {
      id: `chronicle-founding-${year}-1`,
      year,
      category: 'founding',
      titleFa: 'آغاز تاریخ تمدن',
      summaryFa: 'بذر تمدن در سرزمین مبدأ کاشته شد و نخستین صفحه از وقایع‌نگار جاودانه گشوده شد.',
    },
  ];
}

export function appendChronicleEntry(
  entries: ChronicleEntry[],
  entry: Omit<ChronicleEntry, 'id'>,
  maxEntries: number = DEFAULT_MAX_CHRONICLE_ENTRIES
): ChronicleEntry[] {
  const safeEntries = Array.isArray(entries) ? entries.map((item) => ({ ...item })) : [];
  const cap = safeMaxEntries(maxEntries);
  const year = safeYear(entry?.year);
  const category: ChronicleCategory = entry?.category ?? 'founding';
  const titleFa = typeof entry?.titleFa === 'string' && entry.titleFa.trim() ? entry.titleFa.trim() : 'رویداد تاریخی';
  const summaryFa = typeof entry?.summaryFa === 'string' ? entry.summaryFa.trim() : '';

  const existingIds = new Set(safeEntries.map((item) => item.id));
  let seq = safeEntries.length + 1;
  let id = `chronicle-${category}-${year}-${seq}`;
  while (existingIds.has(id)) {
    seq += 1;
    id = `chronicle-${category}-${year}-${seq}`;
  }

  const newEntry: ChronicleEntry = {
    id,
    year,
    category,
    titleFa,
    summaryFa,
  };

  return [newEntry, ...safeEntries].slice(0, cap);
}

export function createInitialLineage(startYear: number = 1): HeroLineageRecord[] {
  const year = safeYear(startYear);
  return [
    {
      id: 'hero-gen-1-founder',
      nameFa: 'آرش بنیانگذار',
      generation: 1,
      parentId: null,
      inheritedSkillFa: 'شمشیرزنی مبدأ',
      legacyPower: 25,
      bornYear: year,
      active: true,
    },
  ];
}

export function inheritHeroLineage(
  lineage: HeroLineageRecord[],
  parentId: string,
  heirNameFa: string,
  currentYear: number
): InheritHeroLineageResult {
  const safeLineage = cloneLineage(lineage);
  const trimmedName = typeof heirNameFa === 'string' ? heirNameFa.trim() : '';

  if (!trimmedName) {
    return {
      success: false,
      updatedLineage: safeLineage,
      reasonFa: 'نام وارث نسل بعد نمی‌تواند خالی باشد.',
    };
  }

  const parentIndex = safeLineage.findIndex((hero) => hero.id === parentId);
  if (parentIndex === -1) {
    return {
      success: false,
      updatedLineage: safeLineage,
      reasonFa: 'قهرمان والد در شجره‌نامه یافت نشد.',
    };
  }

  const parent = safeLineage[parentIndex];
  if (!parent.active) {
    return {
      success: false,
      updatedLineage: safeLineage,
      reasonFa: `قهرمان «${parent.nameFa}» دیگر فعال نیست و نمی‌تواند وارث جدید تربیت کند.`,
    };
  }

  const parentGeneration = safePositiveInt(parent.generation, 1);
  const nextGeneration = parentGeneration + 1;
  const parentLegacyPower = Math.max(1, safeNonNegative(parent.legacyPower) || 1);
  const heirLegacyPower = Math.max(1, Math.round(parentLegacyPower * INHERITANCE_POWER_GROWTH_FACTOR));
  const bornYear = safeYear(currentYear);
  const inheritedSkillFa = parent.inheritedSkillFa?.trim() || 'شمشیرزنی مبدأ';

  const existingIds = new Set(safeLineage.map((hero) => hero.id));
  let seq = safeLineage.length + 1;
  let heirId = `hero-gen-${nextGeneration}-${seq}`;
  while (existingIds.has(heirId)) {
    seq += 1;
    heirId = `hero-gen-${nextGeneration}-${seq}`;
  }

  const heir: HeroLineageRecord = {
    id: heirId,
    nameFa: trimmedName,
    generation: nextGeneration,
    parentId: parent.id,
    inheritedSkillFa,
    legacyPower: heirLegacyPower,
    bornYear,
    active: true,
  };

  const updatedLineage: HeroLineageRecord[] = [
    ...safeLineage.map((hero, idx) => (idx === parentIndex ? { ...hero, active: false } : hero)),
    heir,
  ];

  const chronicleEntry: ChronicleEntry = {
    id: `chronicle-lineage-${bornYear}-gen-${nextGeneration}-${seq}`,
    year: bornYear,
    category: 'lineage',
    titleFa: `انتقال میراث به نسل ${nextGeneration}`,
    summaryFa: `«${heir.nameFa}» مهارت «${heir.inheritedSkillFa}» را از «${parent.nameFa}» به ارث برد و قدرت میراث به ${heir.legacyPower} رسید.`,
  };

  return {
    success: true,
    updatedLineage,
    heir,
    chronicleEntry,
    reasonFa: `وارث نسل ${nextGeneration} با نام «${heir.nameFa}» با موفقیت تربیت شد.`,
  };
}

export function createInitialMonuments(): MonumentState[] {
  return [
    {
      id: 'founders_memorial',
      nameFa: 'بنای یادبود بنیانگذاران',
      descriptionFa: 'ستون سنگی جاودانه‌ای که نام نخستین پیشگامان تمدن بر آن حک شده است.',
      built: false,
      builtYear: null,
      cost: { materials: 120, gold: 80 },
      prestigeBonus: 50,
      legacyPowerBonusPercent: 10,
    },
    {
      id: 'immortal_heroes_statue',
      nameFa: 'تندیس قهرمانان جاوید',
      descriptionFa: 'تندیس زرین نسل‌های قهرمان که روح شجاعت و میراث رزمی را در میان مردم زنده نگه می‌دارد.',
      built: false,
      builtYear: null,
      cost: { materials: 220, gold: 160 },
      prestigeBonus: 90,
      legacyPowerBonusPercent: 18,
    },
    {
      id: 'grand_history_archive',
      nameFa: 'آرشیو بزرگ تاریخ',
      descriptionFa: 'تالار باشکوه نگهداری وقایع‌نگارها، فنون کهن و شجره‌نامه قهرمانان تمدن.',
      built: false,
      builtYear: null,
      cost: { materials: 340, gold: 260 },
      prestigeBonus: 140,
      legacyPowerBonusPercent: 25,
    },
  ];
}

export function buildMonument(
  monuments: MonumentState[],
  monumentId: string,
  resources: MonumentCost,
  currentYear: number
): BuildMonumentResult {
  const safeMonuments = cloneMonuments(monuments);
  const safeResources: MonumentCost = {
    materials: safeNonNegative(resources?.materials),
    gold: safeNonNegative(resources?.gold),
  };

  const targetIndex = safeMonuments.findIndex((monument) => monument.id === monumentId);
  if (targetIndex === -1) {
    return {
      success: false,
      updatedMonuments: safeMonuments,
      updatedResources: safeResources,
      reasonFa: 'بنای یادبود مورد نظر یافت نشد.',
    };
  }

  const target = safeMonuments[targetIndex];
  if (target.built) {
    return {
      success: false,
      updatedMonuments: safeMonuments,
      updatedResources: safeResources,
      reasonFa: `بنای «${target.nameFa}» پیش‌تر ساخته شده است.`,
    };
  }

  const requiredMaterials = safeNonNegative(target.cost.materials);
  const requiredGold = safeNonNegative(target.cost.gold);

  if (safeResources.materials < requiredMaterials || safeResources.gold < requiredGold) {
    return {
      success: false,
      updatedMonuments: safeMonuments,
      updatedResources: safeResources,
      reasonFa: `منابع کافی برای ساخت «${target.nameFa}» وجود ندارد.`,
    };
  }

  const builtYear = safeYear(currentYear);
  const updatedResources: MonumentCost = {
    materials: safeResources.materials - requiredMaterials,
    gold: safeResources.gold - requiredGold,
  };

  const updatedMonuments = safeMonuments.map((monument, idx) =>
    idx === targetIndex
      ? {
          ...monument,
          built: true,
          builtYear,
        }
      : monument
  );

  const chronicleEntry: ChronicleEntry = {
    id: `chronicle-monument-${builtYear}-${target.id}`,
    year: builtYear,
    category: 'monument',
    titleFa: `ساخت ${target.nameFa}`,
    summaryFa: `بنای یادبود «${target.nameFa}» در سال ${builtYear} تکمیل شد (+${target.prestigeBonus} پرستیژ و +${target.legacyPowerBonusPercent}٪ قدرت میراث).`,
  };

  return {
    success: true,
    updatedMonuments,
    updatedResources,
    chronicleEntry,
    reasonFa: `بنای یادبود «${target.nameFa}» با موفقیت ساخته شد.`,
  };
}

export function calculateLineageBonuses(
  lineage: HeroLineageRecord[],
  monuments: MonumentState[]
): LineageBonuses {
  const safeLineage = Array.isArray(lineage) ? lineage : [];
  const safeMonuments = Array.isArray(monuments) ? monuments : [];

  let activeGenerations = 0;
  for (const hero of safeLineage) {
    if (!hero) continue;
    const gen = safePositiveInt(hero.generation, 1);
    if (gen > activeGenerations) {
      activeGenerations = gen;
    }
  }

  let builtMonumentsCount = 0;
  let monumentPrestige = 0;
  let monumentPowerPercent = 0;

  for (const monument of safeMonuments) {
    if (!monument || !monument.built) continue;
    builtMonumentsCount += 1;
    monumentPrestige += safeNonNegative(monument.prestigeBonus);
    monumentPowerPercent += safeNonNegative(monument.legacyPowerBonusPercent);
  }

  const generationPrestige = activeGenerations * PRESTIGE_PER_GENERATION;
  const totalPrestige = Math.round(generationPrestige + monumentPrestige);

  const inheritedGenerations = Math.max(0, activeGenerations - 1);
  const generationMultiplierBonus = inheritedGenerations * LEGACY_MULTIPLIER_PER_INHERITED_GEN;
  const monumentMultiplierBonus = monumentPowerPercent / 100;
  const legacyPowerMultiplier = Number(
    (1 + generationMultiplierBonus + monumentMultiplierBonus).toFixed(2)
  );

  return {
    totalPrestige,
    legacyPowerMultiplier,
    activeGenerations,
    builtMonumentsCount,
  };
}
