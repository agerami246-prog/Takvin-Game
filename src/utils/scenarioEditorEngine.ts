export type CustomPlanetBiome =
  | 'verdant_garden'
  | 'obsidian_volcanic'
  | 'frozen_citadel'
  | 'astral_ocean'
  | 'desert_dune';

export type CustomRaceArchetype =
  | 'celestial_cultivators'
  | 'mecha_forgers'
  | 'void_nomads'
  | 'sylvan_weavers';

export type ScenarioDifficultyTag =
  | 'relaxed'
  | 'balanced'
  | 'hardcore'
  | 'cataclysm';

export interface CustomBiomeSpec {
  id: CustomPlanetBiome;
  nameFa: string;
  nameEn: string;
}

export interface CustomRaceArchetypeSpec {
  id: CustomRaceArchetype;
  nameFa: string;
  nameEn: string;
}

export interface CustomScenarioRuleset {
  resourceMultiplier: number;
  disasterFrequencyPercent: number;
  startingGold: number;
  startingEnergy: number;
  daoGrowthRate: number;
  pvpEnabled: boolean;
}

export interface CustomScenarioBlueprint {
  id: string;
  shareCode: string;
  titleFa: string;
  titleEn: string;
  authorName: string;
  authorTag: string;
  planetName: string;
  biome: CustomPlanetBiome;
  raceName: string;
  raceArchetype: CustomRaceArchetype;
  rules: CustomScenarioRuleset;
  difficulty: ScenarioDifficultyTag;
  downloads: number;
  likes: number;
  publishedToCommunity: boolean;
  isPlayerCreated: boolean;
  createdYear: number;
}

export interface ScenarioEditorDraft {
  title: string;
  planetName: string;
  biome: CustomPlanetBiome;
  raceName: string;
  raceArchetype: CustomRaceArchetype;
  rules: CustomScenarioRuleset;
}

export interface ScenarioEditorLog {
  id: string;
  titleFa: string;
  titleEn: string;
  year: number;
}

export interface ScenarioEditorState {
  draft: ScenarioEditorDraft;
  savedScenarios: CustomScenarioBlueprint[];
  communityScenarios: CustomScenarioBlueprint[];
  activeScenarioId: string | null;
  totalPublished: number;
  recentLogs: ScenarioEditorLog[];
}

export interface ScenarioEditorSummary {
  rankFa: string;
  rankEn: string;
  savedCount: number;
  publishedCount: number;
  totalCommunityDownloads: number;
  activeScenarioTitleFa: string;
  activeScenarioTitleEn: string;
}

export interface SaveScenarioResult {
  success: boolean;
  updatedState: ScenarioEditorState;
  createdScenario: CustomScenarioBlueprint | null;
  reasonFa: string;
  reasonEn: string;
}

export interface PublishScenarioResult {
  success: boolean;
  updatedState: ScenarioEditorState;
  shareCode: string | null;
  reasonFa: string;
  reasonEn: string;
}

export interface ImportScenarioResult {
  success: boolean;
  updatedState: ScenarioEditorState;
  importedScenario: CustomScenarioBlueprint | null;
  reasonFa: string;
  reasonEn: string;
}

export interface LikeScenarioResult {
  success: boolean;
  updatedState: ScenarioEditorState;
}

export interface ActivateScenarioResult {
  success: boolean;
  updatedState: ScenarioEditorState;
  activeScenario: CustomScenarioBlueprint | null;
  reasonFa: string;
  reasonEn: string;
}

export interface DeleteScenarioResult {
  success: boolean;
  updatedState: ScenarioEditorState;
}

export interface ScenarioCommunityTickResult {
  updatedState: ScenarioEditorState;
  newDownloads: number;
  creatorRoyaltyGold: number;
  summary: ScenarioEditorSummary;
}

export const MAX_SAVED_SCENARIOS = 12;
export const MAX_RECENT_LOGS = 10;

export const CUSTOM_BIOMES: CustomBiomeSpec[] = [
  { id: 'verdant_garden', nameFa: 'باغ سرسبز', nameEn: 'Verdant Garden' },
  { id: 'obsidian_volcanic', nameFa: 'آتشفشان ابسیدین', nameEn: 'Obsidian Volcanic' },
  { id: 'frozen_citadel', nameFa: 'دژ یخ‌بسته', nameEn: 'Frozen Citadel' },
  { id: 'astral_ocean', nameFa: 'اقیانوس اخترگون', nameEn: 'Astral Ocean' },
  { id: 'desert_dune', nameFa: 'تپه‌های کویری', nameEn: 'Desert Dune' },
];

export const CUSTOM_RACE_ARCHETYPES: CustomRaceArchetypeSpec[] = [
  { id: 'celestial_cultivators', nameFa: 'تزکیه‌گران آسمانی', nameEn: 'Celestial Cultivators' },
  { id: 'mecha_forgers', nameFa: 'آهنگران مکاترونیک', nameEn: 'Mecha Forgers' },
  { id: 'void_nomads', nameFa: 'کوچ‌نشینان خلأ', nameEn: 'Void Nomads' },
  { id: 'sylvan_weavers', nameFa: 'بافندگان جنگل', nameEn: 'Sylvan Weavers' },
];

const VALID_BIOMES: ReadonlySet<CustomPlanetBiome> = new Set(
  CUSTOM_BIOMES.map((b) => b.id),
);

const VALID_ARCHETYPES: ReadonlySet<CustomRaceArchetype> = new Set(
  CUSTOM_RACE_ARCHETYPES.map((r) => r.id),
);

const SHARE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const DEFAULT_RULESET: CustomScenarioRuleset = {
  resourceMultiplier: 1.0,
  disasterFrequencyPercent: 25,
  startingGold: 500,
  startingEnergy: 500,
  daoGrowthRate: 1.0,
  pvpEnabled: false,
};

function clampFinite(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  decimals = 0,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.max(min, Math.min(max, value));
  if (decimals <= 0) {
    return Math.round(clamped);
  }
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

function sanitizeNonNegativeInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

function sanitizeSeed(seed: unknown): number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return 37;
  }
  return Math.abs(Math.floor(seed)) >>> 0;
}

function nextDeterministicUint32(state: number): number {
  let x = (state + 0x6d2b79f5) >>> 0;
  x = Math.imul(x ^ (x >>> 15), x | 1) >>> 0;
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return (x ^ (x >>> 14)) >>> 0;
}

function generateDeterministicShareCode(seed: number, salt = 0): string {
  const baseSeed = sanitizeSeed(seed);
  let rng = nextDeterministicUint32((baseSeed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0);
  const chars: string[] = [];
  for (let i = 0; i < 8; i++) {
    rng = nextDeterministicUint32(rng + i * 17);
    const idx = rng % SHARE_CODE_ALPHABET.length;
    chars.push(SHARE_CODE_ALPHABET[idx]);
  }
  return `TKV-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

function sanitizeRuleset(
  rules: Partial<CustomScenarioRuleset> | CustomScenarioRuleset | undefined,
  base: CustomScenarioRuleset = DEFAULT_RULESET,
): CustomScenarioRuleset {
  const source = rules ?? {};
  return {
    resourceMultiplier: clampFinite(
      source.resourceMultiplier,
      base.resourceMultiplier,
      0.5,
      3.0,
      2,
    ),
    disasterFrequencyPercent: clampFinite(
      source.disasterFrequencyPercent,
      base.disasterFrequencyPercent,
      0,
      100,
      0,
    ),
    startingGold: clampFinite(source.startingGold, base.startingGold, 50, 5000, 0),
    startingEnergy: clampFinite(source.startingEnergy, base.startingEnergy, 50, 5000, 0),
    daoGrowthRate: clampFinite(source.daoGrowthRate, base.daoGrowthRate, 0.5, 3.0, 2),
    pvpEnabled:
      typeof source.pvpEnabled === 'boolean' ? source.pvpEnabled : base.pvpEnabled,
  };
}

function cloneBlueprint(bp: CustomScenarioBlueprint): CustomScenarioBlueprint {
  return {
    ...bp,
    rules: { ...bp.rules },
  };
}

function appendLog(
  logs: ScenarioEditorLog[],
  id: string,
  titleFa: string,
  titleEn: string,
  year: number,
): ScenarioEditorLog[] {
  const nextLog: ScenarioEditorLog = {
    id,
    titleFa,
    titleEn,
    year: sanitizeNonNegativeInt(year),
  };
  return [nextLog, ...logs.map((l) => ({ ...l }))].slice(0, MAX_RECENT_LOGS);
}

export function classifyScenarioDifficulty(
  rules: CustomScenarioRuleset,
): ScenarioDifficultyTag {
  const safe = sanitizeRuleset(rules, DEFAULT_RULESET);
  const hazardScore = safe.disasterFrequencyPercent;
  const scarcityPenalty = (1.5 - safe.resourceMultiplier) * 25;
  const daoPenalty = (1.5 - safe.daoGrowthRate) * 15;
  const pvpBonus = safe.pvpEnabled ? 5 : 0;
  const score = hazardScore + scarcityPenalty + daoPenalty + pvpBonus;

  if (score < 20) return 'relaxed';
  if (score < 60) return 'balanced';
  if (score < 95) return 'hardcore';
  return 'cataclysm';
}

export function createInitialScenarioEditorState(seed = 37): ScenarioEditorState {
  const safeSeed = sanitizeSeed(seed);
  const communitySpecs: Array<{
    id: string;
    salt: number;
    titleFa: string;
    titleEn: string;
    authorName: string;
    authorTag: string;
    planetName: string;
    biome: CustomPlanetBiome;
    raceName: string;
    raceArchetype: CustomRaceArchetype;
    rules: CustomScenarioRuleset;
    downloads: number;
    likes: number;
    createdYear: number;
  }> = [
    {
      id: 'comm_golden_dao_age',
      salt: 1,
      titleFa: 'عصر طلایی دائو',
      titleEn: 'Golden Dao Age',
      authorName: 'استاد کیهان',
      authorTag: 'ARC-1001',
      planetName: 'باغ ابدیت',
      biome: 'verdant_garden',
      raceName: 'جاودانگان نور',
      raceArchetype: 'celestial_cultivators',
      rules: {
        resourceMultiplier: 2.0,
        disasterFrequencyPercent: 10,
        startingGold: 1200,
        startingEnergy: 1000,
        daoGrowthRate: 2.2,
        pvpEnabled: false,
      },
      downloads: 42,
      likes: 19,
      createdYear: 1,
    },
    {
      id: 'comm_volcanic_survival',
      salt: 2,
      titleFa: 'بقای آتشفشان',
      titleEn: 'Volcanic Survival',
      authorName: 'آذرخش تبریز',
      authorTag: 'ARC-2048',
      planetName: 'کوره ابسیدین',
      biome: 'obsidian_volcanic',
      raceName: 'آهنگران آذرین',
      raceArchetype: 'mecha_forgers',
      rules: {
        resourceMultiplier: 0.75,
        disasterFrequencyPercent: 70,
        startingGold: 300,
        startingEnergy: 400,
        daoGrowthRate: 0.85,
        pvpEnabled: true,
      },
      downloads: 31,
      likes: 14,
      createdYear: 3,
    },
    {
      id: 'comm_starlight_ocean',
      salt: 3,
      titleFa: 'اقیانوس ستارگان',
      titleEn: 'Starlight Ocean',
      authorName: 'دریانورد اختر',
      authorTag: 'ARC-3310',
      planetName: 'مروارید اختری',
      biome: 'astral_ocean',
      raceName: 'بافندگان موج',
      raceArchetype: 'sylvan_weavers',
      rules: {
        resourceMultiplier: 1.25,
        disasterFrequencyPercent: 30,
        startingGold: 650,
        startingEnergy: 700,
        daoGrowthRate: 1.15,
        pvpEnabled: false,
      },
      downloads: 24,
      likes: 11,
      createdYear: 5,
    },
  ];

  const usedCodes = new Set<string>();
  const communityScenarios: CustomScenarioBlueprint[] = communitySpecs.map((spec) => {
    let salt = spec.salt;
    let shareCode = generateDeterministicShareCode(safeSeed, salt);
    while (usedCodes.has(shareCode)) {
      salt += 11;
      shareCode = generateDeterministicShareCode(safeSeed, salt);
    }
    usedCodes.add(shareCode);
    const rules = sanitizeRuleset(spec.rules);
    return {
      id: spec.id,
      shareCode,
      titleFa: spec.titleFa,
      titleEn: spec.titleEn,
      authorName: spec.authorName,
      authorTag: spec.authorTag,
      planetName: spec.planetName,
      biome: spec.biome,
      raceName: spec.raceName,
      raceArchetype: spec.raceArchetype,
      rules,
      difficulty: classifyScenarioDifficulty(rules),
      downloads: spec.downloads,
      likes: spec.likes,
      publishedToCommunity: true,
      isPlayerCreated: false,
      createdYear: spec.createdYear,
    };
  });

  return {
    draft: {
      title: 'تکوین نوین',
      planetName: 'نگین کیهان',
      biome: 'verdant_garden',
      raceName: 'فرزندان سپیده',
      raceArchetype: 'celestial_cultivators',
      rules: { ...DEFAULT_RULESET },
    },
    savedScenarios: [],
    communityScenarios,
    activeScenarioId: null,
    totalPublished: 0,
    recentLogs: [],
  };
}

export function updateScenarioDraft(
  state: ScenarioEditorState,
  patch: Partial<Omit<ScenarioEditorDraft, 'rules'>> & {
    rulesPatch?: Partial<CustomScenarioRuleset>;
  },
): ScenarioEditorState {
  const current = state.draft;
  const nextBiome: CustomPlanetBiome =
    patch.biome && VALID_BIOMES.has(patch.biome) ? patch.biome : current.biome;
  const nextArchetype: CustomRaceArchetype =
    patch.raceArchetype && VALID_ARCHETYPES.has(patch.raceArchetype)
      ? patch.raceArchetype
      : current.raceArchetype;

  const nextTitle =
    typeof patch.title === 'string' ? patch.title : current.title;
  const nextPlanetName =
    typeof patch.planetName === 'string' ? patch.planetName : current.planetName;
  const nextRaceName =
    typeof patch.raceName === 'string' ? patch.raceName : current.raceName;

  const nextRules = sanitizeRuleset(patch.rulesPatch, current.rules);

  return {
    ...state,
    draft: {
      title: nextTitle,
      planetName: nextPlanetName,
      biome: nextBiome,
      raceName: nextRaceName,
      raceArchetype: nextArchetype,
      rules: nextRules,
    },
  };
}

export function saveDraftAsScenario(
  state: ScenarioEditorState,
  author: { displayName: string; architectTag: string },
  currentYear: number,
  seed: number,
): SaveScenarioResult {
  if (state.savedScenarios.length >= MAX_SAVED_SCENARIOS) {
    return {
      success: false,
      updatedState: state,
      createdScenario: null,
      reasonFa: 'ظرفیت ۱۲ سناریوی ذخیره‌شده تکمیل است.',
      reasonEn: 'Maximum capacity of 12 saved scenarios reached.',
    };
  }

  const title = (state.draft.title ?? '').trim();
  if (title.length < 2 || title.length > 32) {
    return {
      success: false,
      updatedState: state,
      createdScenario: null,
      reasonFa: 'عنوان سناریو باید بین ۲ تا ۳۲ نویسه باشد.',
      reasonEn: 'Scenario title must be between 2 and 32 characters.',
    };
  }

  const planetName = (state.draft.planetName ?? '').trim();
  if (planetName.length < 2 || planetName.length > 24) {
    return {
      success: false,
      updatedState: state,
      createdScenario: null,
      reasonFa: 'نام سیاره باید بین ۲ تا ۲۴ نویسه باشد.',
      reasonEn: 'Planet name must be between 2 and 24 characters.',
    };
  }

  const raceName = (state.draft.raceName ?? '').trim();
  if (raceName.length < 2 || raceName.length > 24) {
    return {
      success: false,
      updatedState: state,
      createdScenario: null,
      reasonFa: 'نام نژاد باید بین ۲ تا ۲۴ نویسه باشد.',
      reasonEn: 'Race name must be between 2 and 24 characters.',
    };
  }

  const safeYear = sanitizeNonNegativeInt(currentYear);
  const safeSeed = sanitizeSeed(seed);
  const existingCodes = new Set([
    ...state.savedScenarios.map((s) => s.shareCode),
    ...state.communityScenarios.map((s) => s.shareCode),
  ]);
  const existingIds = new Set([
    ...state.savedScenarios.map((s) => s.id),
    ...state.communityScenarios.map((s) => s.id),
  ]);

  let attempt = 0;
  let shareCode = generateDeterministicShareCode(safeSeed, attempt);
  while (existingCodes.has(shareCode)) {
    attempt += 1;
    shareCode = generateDeterministicShareCode(safeSeed, attempt);
  }

  const codeSuffix = shareCode.replace(/[^A-Z0-9]/g, '').toLowerCase();
  let id = `scn_${safeYear}_${codeSuffix}`;
  let idAttempt = 1;
  while (existingIds.has(id)) {
    id = `scn_${safeYear}_${codeSuffix}_${idAttempt}`;
    idAttempt += 1;
  }

  const biome = VALID_BIOMES.has(state.draft.biome)
    ? state.draft.biome
    : 'verdant_garden';
  const raceArchetype = VALID_ARCHETYPES.has(state.draft.raceArchetype)
    ? state.draft.raceArchetype
    : 'celestial_cultivators';
  const rules = sanitizeRuleset(state.draft.rules, DEFAULT_RULESET);
  const difficulty = classifyScenarioDifficulty(rules);

  const authorName = (author?.displayName ?? '').trim() || 'معمار گمنام';
  const authorTag = (author?.architectTag ?? '').trim() || 'ARC-0000';

  const createdScenario: CustomScenarioBlueprint = {
    id,
    shareCode,
    titleFa: title,
    titleEn: title,
    authorName,
    authorTag,
    planetName,
    biome,
    raceName,
    raceArchetype,
    rules,
    difficulty,
    downloads: 0,
    likes: 0,
    publishedToCommunity: false,
    isPlayerCreated: true,
    createdYear: safeYear,
  };

  const nextSaved = [...state.savedScenarios.map(cloneBlueprint), createdScenario];
  const nextLogs = appendLog(
    state.recentLogs,
    `log_save_${id}`,
    `ذخیره سناریو: ${title} (${shareCode})`,
    `Saved scenario: ${title} (${shareCode})`,
    safeYear,
  );

  return {
    success: true,
    updatedState: {
      ...state,
      savedScenarios: nextSaved,
      recentLogs: nextLogs,
    },
    createdScenario: cloneBlueprint(createdScenario),
    reasonFa: 'سناریوی سفارشی با موفقیت ذخیره شد.',
    reasonEn: 'Custom scenario saved successfully.',
  };
}

export function publishScenarioToCommunity(
  state: ScenarioEditorState,
  scenarioId: string,
  currentYear: number,
): PublishScenarioResult {
  const target = state.savedScenarios.find((s) => s.id === scenarioId);
  if (!target) {
    return {
      success: false,
      updatedState: state,
      shareCode: null,
      reasonFa: 'سناریوی مورد نظر در فهرست ذخیره‌شده یافت نشد.',
      reasonEn: 'Target scenario was not found in saved scenarios.',
    };
  }

  if (target.publishedToCommunity) {
    return {
      success: false,
      updatedState: state,
      shareCode: target.shareCode,
      reasonFa: 'این سناریو پیش‌تر در جامعه منتشر شده است.',
      reasonEn: 'This scenario is already published to the community.',
    };
  }

  const safeYear = sanitizeNonNegativeInt(currentYear);
  const nextSaved = state.savedScenarios.map((s) =>
    s.id === scenarioId
      ? { ...cloneBlueprint(s), publishedToCommunity: true }
      : cloneBlueprint(s),
  );

  const publishedEntry: CustomScenarioBlueprint = {
    ...cloneBlueprint(target),
    publishedToCommunity: true,
  };

  const nextCommunity = [
    publishedEntry,
    ...state.communityScenarios.map(cloneBlueprint),
  ];

  const nextLogs = appendLog(
    state.recentLogs,
    `log_pub_${target.id}_${safeYear}`,
    `انتشار سناریو در جامعه: ${target.titleFa}`,
    `Published to community: ${target.titleEn}`,
    safeYear,
  );

  return {
    success: true,
    updatedState: {
      ...state,
      savedScenarios: nextSaved,
      communityScenarios: nextCommunity,
      totalPublished: sanitizeNonNegativeInt(state.totalPublished) + 1,
      recentLogs: nextLogs,
    },
    shareCode: target.shareCode,
    reasonFa: 'سناریو با موفقیت در جامعه بازیکنان منتشر شد.',
    reasonEn: 'Scenario published to the community showcase.',
  };
}

export function importScenarioByShareCode(
  state: ScenarioEditorState,
  shareCode: string,
  currentYear: number,
): ImportScenarioResult {
  const normalizedCode =
    typeof shareCode === 'string' ? shareCode.trim().toUpperCase() : '';
  if (!normalizedCode) {
    return {
      success: false,
      updatedState: state,
      importedScenario: null,
      reasonFa: 'کد اشتراک‌گذاری نمی‌تواند خالی باشد.',
      reasonEn: 'Share code cannot be empty.',
    };
  }

  if (state.savedScenarios.length >= MAX_SAVED_SCENARIOS) {
    return {
      success: false,
      updatedState: state,
      importedScenario: null,
      reasonFa: 'ظرفیت ۱۲ سناریوی ذخیره‌شده تکمیل است.',
      reasonEn: 'Maximum capacity of 12 saved scenarios reached.',
    };
  }

  const matched = state.communityScenarios.find(
    (s) => s.shareCode.toUpperCase() === normalizedCode,
  );
  if (!matched) {
    return {
      success: false,
      updatedState: state,
      importedScenario: null,
      reasonFa: 'سناریویی با این کد اشتراک‌گذاری یافت نشد.',
      reasonEn: 'No community scenario found for this share code.',
    };
  }

  const alreadySaved = state.savedScenarios.some(
    (s) => s.shareCode.toUpperCase() === normalizedCode,
  );
  if (alreadySaved) {
    return {
      success: false,
      updatedState: state,
      importedScenario: null,
      reasonFa: 'این سناریو هم‌اکنون در فهرست شما موجود است.',
      reasonEn: 'This scenario is already in your saved list.',
    };
  }

  const safeYear = sanitizeNonNegativeInt(currentYear);
  const existingIds = new Set(state.savedScenarios.map((s) => s.id));
  let importedId = `imp_${matched.id}`;
  let idx = 1;
  while (existingIds.has(importedId)) {
    importedId = `imp_${matched.id}_${idx}`;
    idx += 1;
  }

  const importedScenario: CustomScenarioBlueprint = {
    ...cloneBlueprint(matched),
    id: importedId,
    isPlayerCreated: false,
    downloads: sanitizeNonNegativeInt(matched.downloads) + 1,
  };

  const nextCommunity = state.communityScenarios.map((s) =>
    s.id === matched.id
      ? { ...cloneBlueprint(s), downloads: sanitizeNonNegativeInt(s.downloads) + 1 }
      : cloneBlueprint(s),
  );

  const nextSaved = [...state.savedScenarios.map(cloneBlueprint), importedScenario];
  const nextLogs = appendLog(
    state.recentLogs,
    `log_imp_${importedScenario.id}_${safeYear}`,
    `دریافت سناریو با کد ${normalizedCode}`,
    `Imported scenario via code ${normalizedCode}`,
    safeYear,
  );

  return {
    success: true,
    updatedState: {
      ...state,
      savedScenarios: nextSaved,
      communityScenarios: nextCommunity,
      recentLogs: nextLogs,
    },
    importedScenario: cloneBlueprint(importedScenario),
    reasonFa: 'سناریو با موفقیت از جامعه دریافت شد.',
    reasonEn: 'Scenario imported from community successfully.',
  };
}

export function likeCommunityScenario(
  state: ScenarioEditorState,
  scenarioId: string,
): LikeScenarioResult {
  const exists = state.communityScenarios.some((s) => s.id === scenarioId);
  if (!exists) {
    return {
      success: false,
      updatedState: state,
    };
  }

  const nextCommunity = state.communityScenarios.map((s) =>
    s.id === scenarioId
      ? { ...cloneBlueprint(s), likes: sanitizeNonNegativeInt(s.likes) + 1 }
      : cloneBlueprint(s),
  );

  return {
    success: true,
    updatedState: {
      ...state,
      communityScenarios: nextCommunity,
    },
  };
}

export function activateCustomScenario(
  state: ScenarioEditorState,
  scenarioId: string | null,
  currentYear: number,
): ActivateScenarioResult {
  const safeYear = sanitizeNonNegativeInt(currentYear);

  if (scenarioId === null) {
    const nextLogs = appendLog(
      state.recentLogs,
      `log_act_clear_${safeYear}_${state.recentLogs.length}`,
      'بازگشت به قوانین استاندارد تکوین',
      'Reverted to standard Takvin rules',
      safeYear,
    );
    return {
      success: true,
      updatedState: {
        ...state,
        activeScenarioId: null,
        recentLogs: nextLogs,
      },
      activeScenario: null,
      reasonFa: 'قوانین استاندارد بازی فعال شد.',
      reasonEn: 'Standard game ruleset activated.',
    };
  }

  const target =
    state.savedScenarios.find((s) => s.id === scenarioId) ??
    state.communityScenarios.find((s) => s.id === scenarioId);

  if (!target) {
    return {
      success: false,
      updatedState: state,
      activeScenario: null,
      reasonFa: 'سناریوی انتخاب‌شده برای اجرا یافت نشد.',
      reasonEn: 'Selected scenario could not be found.',
    };
  }

  const nextLogs = appendLog(
    state.recentLogs,
    `log_act_${target.id}_${safeYear}_${state.recentLogs.length}`,
    `فعال‌سازی سناریو: ${target.titleFa}`,
    `Activated scenario: ${target.titleEn}`,
    safeYear,
  );

  return {
    success: true,
    updatedState: {
      ...state,
      activeScenarioId: target.id,
      recentLogs: nextLogs,
    },
    activeScenario: cloneBlueprint(target),
    reasonFa: `سناریوی «${target.titleFa}» فعال شد.`,
    reasonEn: `Scenario "${target.titleEn}" activated.`,
  };
}

export function deleteSavedScenario(
  state: ScenarioEditorState,
  scenarioId: string,
): DeleteScenarioResult {
  const exists = state.savedScenarios.some((s) => s.id === scenarioId);
  if (!exists) {
    return {
      success: false,
      updatedState: state,
    };
  }

  const nextSaved = state.savedScenarios
    .filter((s) => s.id !== scenarioId)
    .map(cloneBlueprint);

  const nextActiveId =
    state.activeScenarioId === scenarioId ? null : state.activeScenarioId;

  return {
    success: true,
    updatedState: {
      ...state,
      savedScenarios: nextSaved,
      activeScenarioId: nextActiveId,
    },
  };
}

export function evaluateScenarioEditorSummary(
  state: ScenarioEditorState,
): ScenarioEditorSummary {
  const savedCount = state.savedScenarios.length;
  const publishedCount = sanitizeNonNegativeInt(state.totalPublished);
  const totalCommunityDownloads = state.communityScenarios
    .filter((s) => s.isPlayerCreated)
    .reduce((sum, s) => sum + sanitizeNonNegativeInt(s.downloads), 0);

  const activeScenario = state.activeScenarioId
    ? state.savedScenarios.find((s) => s.id === state.activeScenarioId) ??
      state.communityScenarios.find((s) => s.id === state.activeScenarioId) ??
      null
    : null;

  let rankFa = 'طراح تازه‌کار';
  let rankEn = 'Novice Designer';

  if (publishedCount >= 3 || totalCommunityDownloads >= 50) {
    rankFa = 'معمار افسانه‌ای جهان‌ها';
    rankEn = 'Legendary Worldwright';
  } else if (savedCount >= 1 || publishedCount >= 1) {
    rankFa = 'سازنده سناریو';
    rankEn = 'Scenario Crafter';
  }

  return {
    rankFa,
    rankEn,
    savedCount,
    publishedCount,
    totalCommunityDownloads,
    activeScenarioTitleFa: activeScenario
      ? activeScenario.titleFa
      : 'قوانین استاندارد تکوین',
    activeScenarioTitleEn: activeScenario
      ? activeScenario.titleEn
      : 'Standard Takvin Rules',
  };
}

export function advanceScenarioCommunityTick(
  state: ScenarioEditorState,
  seed: number,
): ScenarioCommunityTickResult {
  const safeSeed = sanitizeSeed(seed);
  let newDownloads = 0;

  const nextCommunity = state.communityScenarios.map((scenario, idx) => {
    const copy = cloneBlueprint(scenario);
    if (!copy.isPlayerCreated || !copy.publishedToCommunity) {
      return copy;
    }

    const rng1 = nextDeterministicUint32((safeSeed ^ Math.imul(idx + 1, 0x85ebca6b)) >>> 0);
    const rng2 = nextDeterministicUint32(rng1 ^ 0xc2b2ae35);
    const dlGain = (rng1 % 5) + 1; // 1..5
    const likeGain = rng2 % 3; // 0..2

    copy.downloads = sanitizeNonNegativeInt(copy.downloads) + dlGain;
    copy.likes = sanitizeNonNegativeInt(copy.likes) + likeGain;
    newDownloads += dlGain;
    return copy;
  });

  const creatorRoyaltyGold = Math.max(0, newDownloads * 4);
  const updatedState: ScenarioEditorState = {
    ...state,
    communityScenarios: nextCommunity,
  };

  return {
    updatedState,
    newDownloads,
    creatorRoyaltyGold,
    summary: evaluateScenarioEditorSummary(updatedState),
  };
}
