/**
 * Deterministic 14 Law Seeds & Combinatorial 3,000 Dao Laws Synergy Engine.
 *
 * Pure, side-effect-free gameplay modifiers for all 14 canonical Law Seed archetypes
 * (fully compatible with all 100 concrete `seed_1..seed_100` IDs and legacy IDs)
 * plus a lightweight, data-driven Dao Law classification & synergy engine designed
 * to scale across 3,000+ Dao laws without bundle bloat or runaway multipliers.
 */

import { LEGACY_SEED_IDS, toArchetypeSeedId } from '../config/seedSkins';
import { getDaoLawById, type DaoLawCategory, type DaoLawTier } from '../data/daoLaws';
import type { LegacySeedId, SeedId } from '../types/game';

export type LawSeedCategory = 'tech' | 'arcane' | 'bio' | 'balanced';

export type DaoDomainTag =
  | 'fire'
  | 'water'
  | 'space'
  | 'time'
  | 'life'
  | 'metal'
  | 'soul'
  | 'tech'
  | 'void'
  | 'nature';

export const DAO_DOMAIN_TAGS: readonly DaoDomainTag[] = [
  'fire',
  'water',
  'space',
  'time',
  'life',
  'metal',
  'soul',
  'tech',
  'void',
  'nature',
] as const;

export const DAO_DOMAIN_TAG_LABELS_FA: Record<DaoDomainTag, string> = {
  fire: 'آتش و شعله',
  water: 'آب و یخ',
  space: 'فضا و ابعاد',
  time: 'زمان و تقدیر',
  life: 'حیات و تکامل',
  metal: 'فلز و رزم',
  soul: 'روح و آگاهی',
  tech: 'نظم و فناوری',
  void: 'خلأ و سایه',
  nature: 'طبیعت و عناصر',
};

export const LAW_SEED_CATEGORY_LABELS_FA: Record<LawSeedCategory, string> = {
  tech: 'فناورانه',
  arcane: 'آرکین و جادویی',
  bio: 'زیستی و کیهانی',
  balanced: 'متعادل و راهبردی',
};

export const LAW_SEED_IDS: readonly LegacySeedId[] = LEGACY_SEED_IDS;

export const DEFAULT_LAW_SEED_ID: LegacySeedId = 'mystic';

export const LAW_SEED_ENGINE_CONFIG = {
  minSeedModifier: 0.85,
  maxSeedModifier: 1.25,
  minSynergyMultiplier: 1.0,
  maxSynergyCombatMultiplier: 1.45,
  maxSynergyEconomyMultiplier: 1.4,
  maxSynergyOriginEnergyMultiplier: 1.45,
  maxSynergyResearchMultiplier: 1.4,
  minEffectiveMultiplier: 0.85,
  maxEffectiveEconomyMultiplier: 1.65,
  maxEffectiveResearchMultiplier: 1.65,
  maxEffectiveMilitaryMultiplier: 1.7,
  maxEffectiveOriginEnergyMultiplier: 1.7,
  maxEffectivePopulationMultiplier: 1.3,
  tagComboThreshold: 3,
  tagComboTier2Threshold: 6,
  tagComboTier3Threshold: 12,
  favoredComboThreshold: 2,
  crossComboTagThreshold: 2,
} as const;

export interface LawSeedProfile {
  id: LegacySeedId;
  nameFa: string;
  category: LawSeedCategory;
  /** Bounded gold/treasury & trade multiplier around 1.0 (e.g. 0.90..1.20). */
  economyBonus: number;
  /** Bounded wisdom/research multiplier around 1.0 (e.g. 0.90..1.22). */
  researchBonus: number;
  /** Bounded military/power multiplier around 1.0 (e.g. 0.90..1.22). */
  militaryBonus: number;
  /** Bounded origin-energy / planetary energy multiplier around 1.0 (e.g. 0.92..1.22). */
  originEnergyAffinity: number;
  /** Bounded organic population growth multiplier around 1.0 (e.g. 0.92..1.18). */
  populationGrowthMod: number;
  /** Exclusive guild, academy, forge, or temple unlocked by this Law Seed. */
  exclusiveBuildingOrGuildFa: string;
  /** Canonical Dao domain tags that strongly resonate with this Law Seed. */
  favoredDaoTags: readonly DaoDomainTag[];
}

export const LAW_SEED_PROFILES: Record<LegacySeedId, LawSeedProfile> = {
  magic: {
    id: 'magic',
    nameFa: 'بذر جادو',
    category: 'arcane',
    economyBonus: 1.0,
    researchBonus: 1.14,
    militaryBonus: 1.08,
    originEnergyAffinity: 1.16,
    populationGrowthMod: 0.98,
    exclusiveBuildingOrGuildFa: 'آکادمی جادو و برج آرکین',
    favoredDaoTags: ['fire', 'soul', 'void'],
  },
  science: {
    id: 'science',
    nameFa: 'بذر علمی',
    category: 'tech',
    economyBonus: 1.1,
    researchBonus: 1.2,
    militaryBonus: 1.04,
    originEnergyAffinity: 1.12,
    populationGrowthMod: 1.02,
    exclusiveBuildingOrGuildFa: 'آزمایشگاه کوانتومی و رآکتور همجوشی',
    favoredDaoTags: ['space', 'time', 'tech'],
  },
  mystic: {
    id: 'mystic',
    nameFa: 'بذر عرفانی',
    category: 'balanced',
    economyBonus: 1.02,
    researchBonus: 1.12,
    militaryBonus: 1.04,
    originEnergyAffinity: 1.14,
    populationGrowthMod: 1.06,
    exclusiveBuildingOrGuildFa: 'دوجوی دائو و صومعه اشراق',
    favoredDaoTags: ['soul', 'time', 'life'],
  },
  mythic: {
    id: 'mythic',
    nameFa: 'بذر اسطوره‌ای',
    category: 'arcane',
    economyBonus: 1.04,
    researchBonus: 0.98,
    militaryBonus: 1.18,
    originEnergyAffinity: 1.1,
    populationGrowthMod: 1.06,
    exclusiveBuildingOrGuildFa: 'تالار پهلوانان و کوره اسطوره',
    favoredDaoTags: ['fire', 'metal', 'life'],
  },
  steampunk: {
    id: 'steampunk',
    nameFa: 'بذر استیمپانک',
    category: 'tech',
    economyBonus: 1.18,
    researchBonus: 1.08,
    militaryBonus: 1.08,
    originEnergyAffinity: 1.06,
    populationGrowthMod: 1.0,
    exclusiveBuildingOrGuildFa: 'کارگاه بخار و برج چرخ‌دنده',
    favoredDaoTags: ['metal', 'tech', 'fire'],
  },
  cyberpunk: {
    id: 'cyberpunk',
    nameFa: 'بذر سایبرپانک',
    category: 'tech',
    economyBonus: 1.16,
    researchBonus: 1.16,
    militaryBonus: 1.1,
    originEnergyAffinity: 1.04,
    populationGrowthMod: 0.96,
    exclusiveBuildingOrGuildFa: 'آزمایشگاه سایبرنتیک و شبکه عصبی',
    favoredDaoTags: ['tech', 'metal', 'space'],
  },
  norse: {
    id: 'norse',
    nameFa: 'بذر نورس',
    category: 'balanced',
    economyBonus: 1.02,
    researchBonus: 1.02,
    militaryBonus: 1.2,
    originEnergyAffinity: 1.08,
    populationGrowthMod: 1.04,
    exclusiveBuildingOrGuildFa: 'تالار رون و آهنگری والهالا',
    favoredDaoTags: ['metal', 'fire', 'nature'],
  },
  egyptian: {
    id: 'egyptian',
    nameFa: 'بذر مصر باستان',
    category: 'balanced',
    economyBonus: 1.14,
    researchBonus: 1.1,
    militaryBonus: 1.02,
    originEnergyAffinity: 1.12,
    populationGrowthMod: 1.04,
    exclusiveBuildingOrGuildFa: 'معبد خورشید و رصدخانه تحوت',
    favoredDaoTags: ['time', 'fire', 'soul'],
  },
  cthulhu: {
    id: 'cthulhu',
    nameFa: 'بذر کثولفو',
    category: 'arcane',
    economyBonus: 0.96,
    researchBonus: 1.18,
    militaryBonus: 1.12,
    originEnergyAffinity: 1.18,
    populationGrowthMod: 0.94,
    exclusiveBuildingOrGuildFa: 'محفل اعماق و رصدخانه خلأ',
    favoredDaoTags: ['void', 'water', 'soul'],
  },
  atlantis: {
    id: 'atlantis',
    nameFa: 'بذر آتلانتیس',
    category: 'bio',
    economyBonus: 1.12,
    researchBonus: 1.1,
    militaryBonus: 1.0,
    originEnergyAffinity: 1.14,
    populationGrowthMod: 1.14,
    exclusiveBuildingOrGuildFa: 'پژوهشکده بلور اقیانوس و مرجان',
    favoredDaoTags: ['water', 'nature', 'life'],
  },
  apocalyptic: {
    id: 'apocalyptic',
    nameFa: 'بذر آخرالزمانی',
    category: 'bio',
    economyBonus: 1.04,
    researchBonus: 0.98,
    militaryBonus: 1.18,
    originEnergyAffinity: 1.06,
    populationGrowthMod: 1.1,
    exclusiveBuildingOrGuildFa: 'پناهگاه بقا و پالایشگاه برهوت',
    favoredDaoTags: ['metal', 'life', 'fire'],
  },
  dreams: {
    id: 'dreams',
    nameFa: 'بذر رویاها',
    category: 'arcane',
    economyBonus: 1.06,
    researchBonus: 1.14,
    militaryBonus: 0.96,
    originEnergyAffinity: 1.16,
    populationGrowthMod: 1.1,
    exclusiveBuildingOrGuildFa: 'باغ اثیر و تالار رویاپردازان',
    favoredDaoTags: ['soul', 'nature', 'void'],
  },
  celestial: {
    id: 'celestial',
    nameFa: 'بذر آسمانی',
    category: 'bio',
    economyBonus: 1.08,
    researchBonus: 1.12,
    militaryBonus: 1.06,
    originEnergyAffinity: 1.2,
    populationGrowthMod: 1.12,
    exclusiveBuildingOrGuildFa: 'تختگاه اختری و باغ کیهانی',
    favoredDaoTags: ['space', 'nature', 'time'],
  },
  shadow: {
    id: 'shadow',
    nameFa: 'بذر سایه',
    category: 'balanced',
    economyBonus: 1.1,
    researchBonus: 1.08,
    militaryBonus: 1.16,
    originEnergyAffinity: 1.08,
    populationGrowthMod: 0.96,
    exclusiveBuildingOrGuildFa: 'محفل سایه و برج ابسیدین',
    favoredDaoTags: ['void', 'metal', 'space'],
  },
};

export interface ClassifiedDaoLaw {
  id: string;
  name: string;
  tier: DaoLawTier;
  tags: readonly DaoDomainTag[];
  primaryTag: DaoDomainTag;
}

export interface DaoSynergyCombo {
  id: string;
  labelFa: string;
  tags: readonly DaoDomainTag[];
  tier: 1 | 2 | 3;
  isSeedFavored: boolean;
  bonusSummaryFa: string;
}

export interface DaoSynergyEvaluation {
  lawSeedId: LegacySeedId;
  totalComprehendedCount: number;
  masteredCount: number;
  favoredMatchCount: number;
  tagCounts: Record<DaoDomainTag, number>;
  tierCounts: Record<DaoLawTier, number>;
  combatMultiplier: number;
  economyMultiplier: number;
  originEnergyMultiplier: number;
  researchMultiplier: number;
  activeCombos: DaoSynergyCombo[];
  activeCombosFa: string[];
}

export interface LawSeedEffectiveModifiers {
  economyMultiplier: number;
  researchMultiplier: number;
  militaryMultiplier: number;
  originEnergyMultiplier: number;
  populationMultiplier: number;
}

export const NEUTRAL_LAW_SEED_MODIFIERS: LawSeedEffectiveModifiers = {
  economyMultiplier: 1,
  researchMultiplier: 1,
  militaryMultiplier: 1,
  originEnergyMultiplier: 1,
  populationMultiplier: 1,
};

export interface LawSeedMechanicalSummary {
  seedId: LegacySeedId;
  requestedSeedId: string;
  usedFallback: boolean;
  profile: LawSeedProfile;
  categoryLabelFa: string;
  exclusiveInstitutionFa: string;
  favoredDaoTagsFa: string[];
  activeBonusesFa: string[];
  synergy: DaoSynergyEvaluation;
  activeCombosFa: string[];
  effectiveModifiers: LawSeedEffectiveModifiers;
}

interface TagKeywordRule {
  tag: DaoDomainTag;
  keywords: readonly string[];
  /** Axis weights when a domain combo triggers for this tag. */
  axes: {
    combat: number;
    economy: number;
    originEnergy: number;
    research: number;
  };
}

const DAO_TAG_RULES: readonly TagKeywordRule[] = [
  {
    tag: 'fire',
    keywords: [
      'آتش',
      'شعله',
      'گدازه',
      'ماگما',
      'خورشید',
      'سوزان',
      'ققنوس',
      'رعد',
      'آذرخش',
      'fire',
      'flame',
      'solar',
      'magma',
      'plasma',
      'thunder',
    ],
    axes: { combat: 1.0, economy: 0.2, originEnergy: 0.85, research: 0.2 },
  },
  {
    tag: 'water',
    keywords: [
      'آب',
      'یخ',
      'دریا',
      'اقیانوس',
      'شبنم',
      'مه',
      'مرجان',
      'یخبندان',
      'water',
      'ice',
      'frost',
      'ocean',
      'aqua',
      'tide',
    ],
    axes: { combat: 0.3, economy: 0.9, originEnergy: 0.85, research: 0.4 },
  },
  {
    tag: 'space',
    keywords: [
      'فضا',
      'بعد',
      'ابعاد',
      'مدار',
      'دروازه',
      'کهکشان',
      'کرمچاله',
      'افق',
      'مکان',
      'جاذبه',
      'space',
      'dimension',
      'orbit',
      'gravity',
      'astral',
    ],
    axes: { combat: 0.65, economy: 0.45, originEnergy: 1.0, research: 0.7 },
  },
  {
    tag: 'time',
    keywords: [
      'زمان',
      'لحظه',
      'آینده',
      'تقویم',
      'ابدی',
      'سرنوشت',
      'تقدیر',
      'تاخیر',
      'تأخیر',
      'شتاب',
      'بازگشت',
      'time',
      'chrono',
      'fate',
      'destiny',
      'eternal',
    ],
    axes: { combat: 0.45, economy: 0.75, originEnergy: 0.6, research: 1.0 },
  },
  {
    tag: 'life',
    keywords: [
      'حیات',
      'زندگی',
      'خون',
      'تناسخ',
      'باززایی',
      'تکامل',
      'نسل',
      'دودمان',
      'زیست',
      'مرگ',
      'جان',
      'نفس',
      'life',
      'bio',
      'blood',
      'vital',
      'evolution',
    ],
    axes: { combat: 0.4, economy: 0.85, originEnergy: 0.9, research: 0.55 },
  },
  {
    tag: 'metal',
    keywords: [
      'فلز',
      'شمشیر',
      'نیزه',
      'سپر',
      'تیغ',
      'پولاد',
      'فولاد',
      'نبرد',
      'پیکار',
      'سلاح',
      'ضربه',
      'زره',
      'رزم',
      'تایتان',
      'آرایش',
      'دفاع',
      'تیر',
      'metal',
      'sword',
      'blade',
      'steel',
      'iron',
      'combat',
      'war',
    ],
    axes: { combat: 1.0, economy: 0.65, originEnergy: 0.3, research: 0.25 },
  },
  {
    tag: 'soul',
    keywords: [
      'روح',
      'ذهن',
      'آگاهی',
      'رویا',
      'وجدان',
      'کارما',
      'اشراق',
      'بصیرت',
      'الهام',
      'خرد',
      'جوهره',
      'soul',
      'mind',
      'spirit',
      'dream',
      'karma',
      'psionic',
    ],
    axes: { combat: 0.55, economy: 0.35, originEnergy: 0.75, research: 1.0 },
  },
  {
    tag: 'tech',
    keywords: [
      'کوانتوم',
      'تکینگی',
      'هندسه',
      'ساختار',
      'الگو',
      'نظم',
      'معماری',
      'کیمیا',
      'تبدیل',
      'تمدن',
      'تولید',
      'کوره',
      'آفرینش',
      'تکوین',
      'خلقت',
      'بنیان',
      'پیدایش',
      'tech',
      'quantum',
      'cyber',
      'steam',
      'machine',
      'creation',
      'order',
    ],
    axes: { combat: 0.4, economy: 1.0, originEnergy: 0.55, research: 0.95 },
  },
  {
    tag: 'void',
    keywords: [
      'خلا',
      'خلأ',
      'سایه',
      'تاریکی',
      'شبح',
      'نابودی',
      'آشوب',
      'سیاهچاله',
      'نیستی',
      'گسست',
      'شکاف',
      'void',
      'shadow',
      'dark',
      'chaos',
      'abyss',
      'entropy',
    ],
    axes: { combat: 1.0, economy: 0.25, originEnergy: 0.9, research: 0.6 },
  },
  {
    tag: 'nature',
    keywords: [
      'طبیعت',
      'جنگل',
      'باد',
      'خاک',
      'زمین',
      'طوفان',
      'اقلیم',
      'عنصر',
      'عناصر',
      'بلور',
      'نور',
      'قاره',
      'شن',
      'nature',
      'earth',
      'wind',
      'storm',
      'element',
      'forest',
      'gaia',
    ],
    axes: { combat: 0.35, economy: 0.85, originEnergy: 1.0, research: 0.45 },
  },
];

const DAO_TAG_AXIS_MAP: Record<DaoDomainTag, TagKeywordRule['axes']> = DAO_TAG_RULES.reduce(
  (acc, rule) => {
    acc[rule.tag] = rule.axes;
    return acc;
  },
  {} as Record<DaoDomainTag, TagKeywordRule['axes']>,
);

const CATEGORY_FALLBACK_TAG: Record<DaoLawCategory, DaoDomainTag> = {
  elemental: 'nature',
  space_time: 'space',
  combat: 'metal',
  life_soul: 'soul',
  creation: 'tech',
};

interface CrossTagSynergyDef {
  id: string;
  tags: readonly [DaoDomainTag, DaoDomainTag];
  labelFa: string;
  bonusSummaryFa: string;
  combatWeight: number;
  economyWeight: number;
  originEnergyWeight: number;
  researchWeight: number;
}

const CROSS_TAG_SYNERGY_DEFS: readonly CrossTagSynergyDef[] = [
  {
    id: 'cross_spacetime',
    tags: ['space', 'time'],
    labelFa: 'تکینگی فضازمان',
    bonusSummaryFa: 'انرژی و پژوهش',
    combatWeight: 0.4,
    economyWeight: 0.4,
    originEnergyWeight: 1.0,
    researchWeight: 1.0,
  },
  {
    id: 'cross_warforge',
    tags: ['fire', 'metal'],
    labelFa: 'کوره نبرد کیهانی',
    bonusSummaryFa: 'رزم و اقتصاد',
    combatWeight: 1.1,
    economyWeight: 0.7,
    originEnergyWeight: 0.4,
    researchWeight: 0.2,
  },
  {
    id: 'cross_biosphere',
    tags: ['water', 'nature'],
    labelFa: 'چرخه زیست‌بوم زنده',
    bonusSummaryFa: 'انرژی و اقتصاد',
    combatWeight: 0.2,
    economyWeight: 0.95,
    originEnergyWeight: 1.0,
    researchWeight: 0.3,
  },
  {
    id: 'cross_immortal',
    tags: ['life', 'soul'],
    labelFa: 'صعود جاودانگی',
    bonusSummaryFa: 'انرژی و خرد',
    combatWeight: 0.45,
    economyWeight: 0.45,
    originEnergyWeight: 0.95,
    researchWeight: 0.95,
  },
  {
    id: 'cross_cyberforge',
    tags: ['tech', 'metal'],
    labelFa: 'انقلاب صنعتی-سایبری',
    bonusSummaryFa: 'اقتصاد و رزم',
    combatWeight: 0.85,
    economyWeight: 1.05,
    originEnergyWeight: 0.35,
    researchWeight: 0.65,
  },
  {
    id: 'cross_abyssal',
    tags: ['void', 'soul'],
    labelFa: 'قلمرو سایه و بصیرت',
    bonusSummaryFa: 'رزم و پژوهش',
    combatWeight: 0.95,
    economyWeight: 0.25,
    originEnergyWeight: 0.6,
    researchWeight: 0.9,
  },
  {
    id: 'cross_annihilation',
    tags: ['fire', 'void'],
    labelFa: 'آتش نیستی',
    bonusSummaryFa: 'قدرت رزمی و انرژی',
    combatWeight: 1.15,
    economyWeight: 0.2,
    originEnergyWeight: 0.9,
    researchWeight: 0.25,
  },
  {
    id: 'cross_astralgate',
    tags: ['tech', 'space'],
    labelFa: 'شبکه دروازه‌های اختری',
    bonusSummaryFa: 'اقتصاد و انرژی',
    combatWeight: 0.4,
    economyWeight: 0.95,
    originEnergyWeight: 0.95,
    researchWeight: 0.7,
  },
];

const TIER_RESONANCE_WEIGHT: Record<DaoLawTier, number> = {
  minor: 1,
  major: 2,
  supreme: 3.5,
};

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function roundMultiplier(value: number, min: number, max: number): number {
  const clamped = clampNumber(value, min, max, 1);
  return Number(clamped.toFixed(4));
}

function normalizeMatchText(input: string): string {
  return input
    .trim()
    .replace(/\u200c/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function deterministicStringHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Saturating bonus curve: monotonically increases with `rawScore >= 0`
 * and asymptotically approaches `maxBonus` without ever exceeding it.
 */
function saturatingBonus(rawScore: number, maxBonus: number, halfSaturationScore: number): number {
  if (!Number.isFinite(rawScore) || rawScore <= 0) return 0;
  const safeHalf = Math.max(0.01, halfSaturationScore);
  const ratio = rawScore / (rawScore + safeHalf);
  return Math.min(maxBonus, Math.max(0, maxBonus * ratio));
}

/**
 * Resolves any seed ID (14 canonical legacy IDs, 100 concrete `seed_1..seed_100` IDs,
 * `'random'`, or unknown/corrupted IDs) deterministically to one of the 14 canonical Law Seed IDs.
 */
export function resolveLawSeedId(lawSeedId?: string | null): {
  seedId: LegacySeedId;
  usedFallback: boolean;
} {
  if (typeof lawSeedId !== 'string' || lawSeedId.trim().length === 0) {
    return { seedId: DEFAULT_LAW_SEED_ID, usedFallback: true };
  }

  const trimmed = lawSeedId.trim();
  const lower = trimmed.toLowerCase();

  if (Object.prototype.hasOwnProperty.call(LAW_SEED_PROFILES, lower)) {
    return { seedId: lower as LegacySeedId, usedFallback: false };
  }

  if (/^seed_([1-9]|[1-9]\d|100)$/.test(lower)) {
    return {
      seedId: toArchetypeSeedId(lower as SeedId),
      usedFallback: false,
    };
  }

  // Deterministic fallback for unknown/legacy strings (never throws, never random)
  return { seedId: DEFAULT_LAW_SEED_ID, usedFallback: true };
}

export function resolveLawSeedProfile(lawSeedId?: string | null): LawSeedProfile {
  const { seedId } = resolveLawSeedId(lawSeedId);
  return LAW_SEED_PROFILES[seedId];
}

/**
 * Deterministically classifies any Dao law ID or name (including all 3,000 laws in
 * `daoLaws.ts` as well as arbitrary custom/future law IDs) into 1–2 canonical domain
 * tags and a tier (`'minor' | 'major' | 'supreme'`).
 */
export function classifyDaoLaw(lawIdOrName: string, optionalName?: string): ClassifiedDaoLaw {
  const rawId = typeof lawIdOrName === 'string' ? lawIdOrName.trim() : '';
  const registered = rawId ? getDaoLawById(rawId) : undefined;

  const effectiveId = registered?.id ?? (rawId || 'dao_unknown');
  const effectiveName = registered?.name ?? (optionalName?.trim() || rawId || 'قانون ناشناخته');

  let tier: DaoLawTier = 'minor';
  if (registered) {
    tier = registered.tier;
  } else {
    const numMatch = /^dao_(\d+)$/i.exec(rawId);
    const normCheck = normalizeMatchText(`${rawId} ${effectiveName}`);
    if (numMatch) {
      const lawNum = parseInt(numMatch[1], 10);
      if (lawNum >= 1 && lawNum <= 10) tier = 'supreme';
      else if (lawNum >= 11 && lawNum <= 110) tier = 'major';
      else tier = 'minor';
    } else if (normCheck.includes('اعظم') || normCheck.includes('supreme')) {
      tier = 'supreme';
    } else if (normCheck.includes('بزرگ') || normCheck.includes('major')) {
      tier = 'major';
    }
  }

  const normalizedHaystack = normalizeMatchText(`${effectiveName} ${effectiveId}`);
  const matchedTags: DaoDomainTag[] = [];

  for (const rule of DAO_TAG_RULES) {
    for (const kw of rule.keywords) {
      if (normalizedHaystack.includes(normalizeMatchText(kw))) {
        matchedTags.push(rule.tag);
        break;
      }
    }
    if (matchedTags.length >= 2) break;
  }

  if (matchedTags.length === 0) {
    if (registered) {
      matchedTags.push(CATEGORY_FALLBACK_TAG[registered.category]);
    } else {
      const hash = deterministicStringHash(normalizedHaystack || 'dao_default');
      matchedTags.push(DAO_DOMAIN_TAGS[hash % DAO_DOMAIN_TAGS.length]);
    }
  }

  return {
    id: effectiveId,
    name: effectiveName,
    tier,
    tags: matchedTags,
    primaryTag: matchedTags[0],
  };
}

function createEmptyTagCounts(): Record<DaoDomainTag, number> {
  return {
    fire: 0,
    water: 0,
    space: 0,
    time: 0,
    life: 0,
    metal: 0,
    soul: 0,
    tech: 0,
    void: 0,
    nature: 0,
  };
}

function normalizeComprehendedDaoEntries(
  comprehendedDaos?: Record<string, number> | readonly string[] | null,
): Array<{ id: string; comprehension: number }> {
  if (!comprehendedDaos) return [];

  const entries: Array<{ id: string; comprehension: number }> = [];
  if (Array.isArray(comprehendedDaos)) {
    const seen = new Set<string>();
    for (const rawId of comprehendedDaos) {
      if (typeof rawId !== 'string') continue;
      const trimmed = rawId.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      entries.push({ id: trimmed, comprehension: 100 });
    }
    return entries;
  }

  for (const [lawId, rawPct] of Object.entries(comprehendedDaos)) {
    const trimmed = lawId.trim();
    if (!trimmed) continue;
    if (typeof rawPct !== 'number' || !Number.isFinite(rawPct) || rawPct <= 0) {
      continue;
    }
    entries.push({
      id: trimmed,
      comprehension: Math.min(100, Math.max(0, rawPct)),
    });
  }

  // Deterministic ordering regardless of JS object insertion order
  entries.sort((a, b) => a.id.localeCompare(b.id));
  return entries;
}

/**
 * Evaluates active Dao Law Synergy Combos (Domain Tag Combos, Seed-Favored Resonance,
 * and Cross-Tag Cosmic Combos) and returns strictly bounded multipliers that safely
 * scale from 0 to 3,000+ comprehended Dao laws.
 */
export function evaluateDaoSynergies(
  comprehendedDaos?: Record<string, number> | readonly string[] | null,
  lawSeedId?: string | null,
): DaoSynergyEvaluation {
  const { seedId } = resolveLawSeedId(lawSeedId);
  const profile = LAW_SEED_PROFILES[seedId];
  const favoredTagSet = new Set<DaoDomainTag>(profile.favoredDaoTags);

  const tagCounts = createEmptyTagCounts();
  const tagResonance = createEmptyTagCounts();
  const tierCounts: Record<DaoLawTier, number> = {
    minor: 0,
    major: 0,
    supreme: 0,
  };

  const entries = normalizeComprehendedDaoEntries(comprehendedDaos);
  let masteredCount = 0;
  let favoredMatchCount = 0;
  let favoredSupremeCount = 0;
  let favoredResonanceScore = 0;

  let rawCombatScore = 0;
  let rawEconomyScore = 0;
  let rawOriginEnergyScore = 0;
  let rawResearchScore = 0;

  for (const entry of entries) {
    const classified = classifyDaoLaw(entry.id);
    const pctRatio = entry.comprehension / 100;
    const resonance = TIER_RESONANCE_WEIGHT[classified.tier] * (0.4 + 0.6 * pctRatio);

    tierCounts[classified.tier] += 1;
    if (entry.comprehension >= 50) {
      masteredCount += 1;
    }

    let matchedFavored = false;
    for (const tag of classified.tags) {
      tagCounts[tag] += 1;
      tagResonance[tag] += resonance;
      if (favoredTagSet.has(tag)) {
        matchedFavored = true;
      }
    }

    if (matchedFavored) {
      favoredMatchCount += 1;
      favoredResonanceScore += resonance * 1.15;
      if (classified.tier === 'supreme') {
        favoredSupremeCount += 1;
      }
    }

    // Gentle per-law baseline contribution (heavily damped by saturating curve below)
    const primaryAxes = DAO_TAG_AXIS_MAP[classified.primaryTag];
    rawCombatScore += resonance * 0.25 * primaryAxes.combat;
    rawEconomyScore += resonance * 0.25 * primaryAxes.economy;
    rawOriginEnergyScore += resonance * 0.25 * primaryAxes.originEnergy;
    rawResearchScore += resonance * 0.25 * primaryAxes.research;
  }

  const activeCombos: DaoSynergyCombo[] = [];

  // 1. Seed-Favored Dao Resonance Combo
  if (
    favoredMatchCount >= LAW_SEED_ENGINE_CONFIG.favoredComboThreshold ||
    favoredSupremeCount >= 1
  ) {
    const tier: 1 | 2 | 3 =
      favoredMatchCount >= 10 ? 3 : favoredMatchCount >= 5 ? 2 : 1;
    const tierBoost = tier === 3 ? 6.5 : tier === 2 ? 4.0 : 2.2;
    const comboScore = tierBoost + Math.min(8, favoredResonanceScore * 0.35);

    rawOriginEnergyScore += comboScore * 1.15;
    rawCombatScore += comboScore * (profile.militaryBonus >= 1.1 ? 0.95 : 0.6);
    rawEconomyScore += comboScore * (profile.economyBonus >= 1.1 ? 0.95 : 0.6);
    rawResearchScore += comboScore * (profile.researchBonus >= 1.1 ? 0.95 : 0.65);

    const tierLabel = tier === 3 ? 'اعظم' : tier === 2 ? 'پیشرفته' : 'فعال';
    activeCombos.push({
      id: `seed_favored_${seedId}`,
      labelFa: `هم‌سویی ${profile.nameFa} (${favoredMatchCount.toLocaleString('fa-IR')} قانون · سطح ${tierLabel})`,
      tags: profile.favoredDaoTags,
      tier,
      isSeedFavored: true,
      bonusSummaryFa: 'انرژی و شاخص‌های کلیدی بذر',
    });
  }

  // 2. Domain Tag Combos (3+ comprehended laws sharing a canonical tag)
  for (const tag of DAO_DOMAIN_TAGS) {
    const count = tagCounts[tag];
    if (count < LAW_SEED_ENGINE_CONFIG.tagComboThreshold) continue;

    const tier: 1 | 2 | 3 =
      count >= LAW_SEED_ENGINE_CONFIG.tagComboTier3Threshold
        ? 3
        : count >= LAW_SEED_ENGINE_CONFIG.tagComboTier2Threshold
          ? 2
          : 1;
    const isSeedFavored = favoredTagSet.has(tag);
    const tierWeight = tier === 3 ? 6.0 : tier === 2 ? 3.8 : 2.0;
    const favoredBoost = isSeedFavored ? 1.25 : 1.0;
    const score = (tierWeight + Math.min(5, tagResonance[tag] * 0.2)) * favoredBoost;

    const axes = DAO_TAG_AXIS_MAP[tag];
    rawCombatScore += score * axes.combat;
    rawEconomyScore += score * axes.economy;
    rawOriginEnergyScore += score * axes.originEnergy;
    rawResearchScore += score * axes.research;

    const prefix = tier === 3 ? 'تسلط' : tier === 2 ? 'تشدید' : 'هم‌افزایی';
    activeCombos.push({
      id: `tag_combo_${tag}`,
      labelFa: `${prefix} ${DAO_DOMAIN_TAG_LABELS_FA[tag]} (${count.toLocaleString('fa-IR')} قانون)`,
      tags: [tag],
      tier,
      isSeedFavored,
      bonusSummaryFa: DAO_DOMAIN_TAG_LABELS_FA[tag],
    });
  }

  // 3. Combinatorial Cross-Tag Synergies
  for (const def of CROSS_TAG_SYNERGY_DEFS) {
    const [tagA, tagB] = def.tags;
    const minPairCount = Math.min(tagCounts[tagA], tagCounts[tagB]);
    if (minPairCount < LAW_SEED_ENGINE_CONFIG.crossComboTagThreshold) continue;

    const tier: 1 | 2 | 3 = minPairCount >= 8 ? 3 : minPairCount >= 4 ? 2 : 1;
    const isSeedFavored = favoredTagSet.has(tagA) || favoredTagSet.has(tagB);
    const pairScore = (tier === 3 ? 4.8 : tier === 2 ? 3.2 : 1.9) * (isSeedFavored ? 1.2 : 1.0);

    rawCombatScore += pairScore * def.combatWeight;
    rawEconomyScore += pairScore * def.economyWeight;
    rawOriginEnergyScore += pairScore * def.originEnergyWeight;
    rawResearchScore += pairScore * def.researchWeight;

    activeCombos.push({
      id: def.id,
      labelFa: `ترکیب ${def.labelFa}`,
      tags: def.tags,
      tier,
      isSeedFavored,
      bonusSummaryFa: def.bonusSummaryFa,
    });
  }

  // Sort combos: seed-favored first, then highest tier, then deterministic id
  activeCombos.sort((a, b) => {
    if (a.isSeedFavored !== b.isSeedFavored) return a.isSeedFavored ? -1 : 1;
    if (b.tier !== a.tier) return b.tier - a.tier;
    return a.id.localeCompare(b.id);
  });

  const maxCombatBonus = LAW_SEED_ENGINE_CONFIG.maxSynergyCombatMultiplier - 1;
  const maxEconomyBonus = LAW_SEED_ENGINE_CONFIG.maxSynergyEconomyMultiplier - 1;
  const maxOriginBonus = LAW_SEED_ENGINE_CONFIG.maxSynergyOriginEnergyMultiplier - 1;
  const maxResearchBonus = LAW_SEED_ENGINE_CONFIG.maxSynergyResearchMultiplier - 1;

  const combatMultiplier = roundMultiplier(
    1 + saturatingBonus(rawCombatScore, maxCombatBonus, 14),
    LAW_SEED_ENGINE_CONFIG.minSynergyMultiplier,
    LAW_SEED_ENGINE_CONFIG.maxSynergyCombatMultiplier,
  );
  const economyMultiplier = roundMultiplier(
    1 + saturatingBonus(rawEconomyScore, maxEconomyBonus, 14),
    LAW_SEED_ENGINE_CONFIG.minSynergyMultiplier,
    LAW_SEED_ENGINE_CONFIG.maxSynergyEconomyMultiplier,
  );
  const originEnergyMultiplier = roundMultiplier(
    1 + saturatingBonus(rawOriginEnergyScore, maxOriginBonus, 14),
    LAW_SEED_ENGINE_CONFIG.minSynergyMultiplier,
    LAW_SEED_ENGINE_CONFIG.maxSynergyOriginEnergyMultiplier,
  );
  const researchMultiplier = roundMultiplier(
    1 + saturatingBonus(rawResearchScore, maxResearchBonus, 14),
    LAW_SEED_ENGINE_CONFIG.minSynergyMultiplier,
    LAW_SEED_ENGINE_CONFIG.maxSynergyResearchMultiplier,
  );

  return {
    lawSeedId: seedId,
    totalComprehendedCount: entries.length,
    masteredCount,
    favoredMatchCount,
    tagCounts,
    tierCounts,
    combatMultiplier,
    economyMultiplier,
    originEnergyMultiplier,
    researchMultiplier,
    activeCombos,
    activeCombosFa: activeCombos.map((combo) => combo.labelFa),
  };
}

function formatSignedPercentFa(multiplier: number): string {
  const deltaPct = Math.round((multiplier - 1) * 100);
  if (deltaPct === 0) return '۰٪';
  return `${deltaPct > 0 ? '+' : '−'}${Math.abs(deltaPct).toLocaleString('fa-IR')}٪`;
}

/**
 * Single UI-ready & engine-ready helper returning the resolved Law Seed's active
 * mechanical bonuses, exclusive institution, favored Dao tags, active Dao synergy
 * combos, and bounded combined multipliers.
 */
export function getLawSeedMechanicalSummary(
  lawSeedId?: string | null,
  comprehendedDaos?: Record<string, number> | readonly string[] | null,
): LawSeedMechanicalSummary {
  const requestedSeedId = typeof lawSeedId === 'string' ? lawSeedId.trim() : '';
  const { seedId, usedFallback } = resolveLawSeedId(lawSeedId);
  const profile = LAW_SEED_PROFILES[seedId];
  const synergy = evaluateDaoSynergies(comprehendedDaos, seedId);

  const effectiveModifiers: LawSeedEffectiveModifiers = {
    economyMultiplier: roundMultiplier(
      profile.economyBonus * synergy.economyMultiplier,
      LAW_SEED_ENGINE_CONFIG.minEffectiveMultiplier,
      LAW_SEED_ENGINE_CONFIG.maxEffectiveEconomyMultiplier,
    ),
    researchMultiplier: roundMultiplier(
      profile.researchBonus * synergy.researchMultiplier,
      LAW_SEED_ENGINE_CONFIG.minEffectiveMultiplier,
      LAW_SEED_ENGINE_CONFIG.maxEffectiveResearchMultiplier,
    ),
    militaryMultiplier: roundMultiplier(
      profile.militaryBonus * synergy.combatMultiplier,
      LAW_SEED_ENGINE_CONFIG.minEffectiveMultiplier,
      LAW_SEED_ENGINE_CONFIG.maxEffectiveMilitaryMultiplier,
    ),
    originEnergyMultiplier: roundMultiplier(
      profile.originEnergyAffinity * synergy.originEnergyMultiplier,
      LAW_SEED_ENGINE_CONFIG.minEffectiveMultiplier,
      LAW_SEED_ENGINE_CONFIG.maxEffectiveOriginEnergyMultiplier,
    ),
    populationMultiplier: roundMultiplier(
      profile.populationGrowthMod,
      LAW_SEED_ENGINE_CONFIG.minEffectiveMultiplier,
      LAW_SEED_ENGINE_CONFIG.maxEffectivePopulationMultiplier,
    ),
  };

  const bonusCandidates: Array<{ label: string; mult: number }> = [
    { label: 'انرژی', mult: effectiveModifiers.originEnergyMultiplier },
    { label: 'پژوهش', mult: effectiveModifiers.researchMultiplier },
    { label: 'نظامی', mult: effectiveModifiers.militaryMultiplier },
    { label: 'اقتصاد', mult: effectiveModifiers.economyMultiplier },
    { label: 'جمعیت', mult: effectiveModifiers.populationMultiplier },
  ];

  const activeBonusesFa = bonusCandidates
    .filter((item) => Math.round((item.mult - 1) * 100) !== 0)
    .sort((a, b) => Math.abs(b.mult - 1) - Math.abs(a.mult - 1))
    .map((item) => `${item.label} ${formatSignedPercentFa(item.mult)}`);

  return {
    seedId,
    requestedSeedId: requestedSeedId || seedId,
    usedFallback,
    profile,
    categoryLabelFa: LAW_SEED_CATEGORY_LABELS_FA[profile.category],
    exclusiveInstitutionFa: profile.exclusiveBuildingOrGuildFa,
    favoredDaoTagsFa: profile.favoredDaoTags.map((tag) => DAO_DOMAIN_TAG_LABELS_FA[tag]),
    activeBonusesFa,
    synergy,
    activeCombosFa: synergy.activeCombosFa,
    effectiveModifiers,
  };
}
