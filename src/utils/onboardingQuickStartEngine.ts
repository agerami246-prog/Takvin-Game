import { ALL_RACES, type RaceDataItem } from '../data/raceData';
import { ALL_SEEDS, type SeedDataItem } from '../data/seedData';
import { createInitialGameSave } from '../services/gameService';
import type { ConcreteSeedId, GameSave } from '../types/game';

export type OnboardingPathId = 'quick_start' | 'iran_shahr';

export interface OnboardingCoreOption {
  readonly id: string;
  readonly labelFa: string;
  readonly hintFa: string;
}

export interface OnboardingBiomeOption {
  readonly id: string;
  readonly labelFa: string;
  readonly hintFa: string;
}

export interface OnboardingPathCardMeta {
  readonly id: OnboardingPathId;
  readonly titleFa: string;
  readonly subtitleFa: string;
}

export interface OnboardingCreationConfig {
  readonly pathId: OnboardingPathId;
  readonly planetName: string;
  readonly coreId: string;
  readonly biomeId: string;
  readonly raceId: string;
  readonly seedId: ConcreteSeedId;
  readonly isRandomFateSelected: boolean;
}

export interface OnboardingValidationResult {
  readonly isValid: boolean;
  readonly reasonFa: string | null;
}

export const ONBOARDING_HEADLINE_FA = 'آفرینش سیاره نو';
export const ONBOARDING_SUBTITLE_FA = 'مسیرت را انتخاب کن و آفرینش را بزن';
export const ONBOARDING_ADVANCED_TITLE_FA = 'سفارشی‌سازی پیشرفته سیاره';
export const ONBOARDING_PRIMARY_CTA_FA = 'آغاز آفرینش';
export const ONBOARDING_LAUNCHING_CTA_FA = 'در حال ورود به مدار سیاره...';

export const QUICK_START_DEFAULT_RACE_ID = 'race_1';
export const QUICK_START_DEFAULT_SEED_ID: ConcreteSeedId = 'seed_1';
export const QUICK_START_DEFAULT_CORE_ID = 'stellar';
export const QUICK_START_DEFAULT_BIOME_ID = 'temperate';

export const IRAN_SHAHR_DEFAULT_RACE_ID = 'race_61';
export const IRAN_SHAHR_DEFAULT_SEED_ID: ConcreteSeedId = 'seed_23';
export const IRAN_SHAHR_DEFAULT_CORE_ID = 'ahura_light';
export const IRAN_SHAHR_DEFAULT_BIOME_ID = 'iran_shahr';
export const IRAN_SHAHR_DEFAULT_NAME_FA = 'ایران‌شهر';

export const PERSIAN_PLANET_NAME_POOL: readonly string[] = Object.freeze([
  'اِتِریا',
  'آذرخش',
  'سپهر نو',
  'مهرآباد',
  'خورشیدان',
  'نیلوفرین',
  'سروش',
  'پردیس',
  'بامداد',
  'سیمرغ‌کوه',
  'آسمانه',
  'کیهان‌دژ',
  'تابش',
  'ارغوان',
]);

export const ONBOARDING_CORES: readonly OnboardingCoreOption[] = Object.freeze([
  Object.freeze({
    id: 'stellar',
    labelFa: 'هسته ستاره‌ای',
    hintFa: 'تعادل پایدار انرژی و رشد',
  }),
  Object.freeze({
    id: 'crystalline',
    labelFa: 'هسته بلورین',
    hintFa: 'تقویت خرد و پژوهش',
  }),
  Object.freeze({
    id: 'volcanic',
    labelFa: 'هسته گدازه‌ای',
    hintFa: 'قدرت دفاعی و تولید بالا',
  }),
  Object.freeze({
    id: 'ahura_light',
    labelFa: 'هسته فرّ ایزدی',
    hintFa: 'هماهنگ با اقلیم ایران‌شهر',
  }),
]);

export const ONBOARDING_BIOMES: readonly OnboardingBiomeOption[] = Object.freeze([
  Object.freeze({
    id: 'temperate',
    labelFa: 'دشت معتدل',
    hintFa: 'رشد سریع جمعیت و آبادانی',
  }),
  Object.freeze({
    id: 'oceanic',
    labelFa: 'اقیانوس آبی',
    hintFa: 'منابع زلال و دریایی',
  }),
  Object.freeze({
    id: 'alpine',
    labelFa: 'قله برفی',
    hintFa: 'دژهای کوهستانی مستحکم',
  }),
  Object.freeze({
    id: 'iran_shahr',
    labelFa: 'دشت و البرز ایران‌ویج',
    hintFa: 'قله برفی، دشت سبز و دریای فیروزه‌ای',
  }),
]);

export const ONBOARDING_PATH_CARDS: readonly OnboardingPathCardMeta[] = Object.freeze([
  Object.freeze({
    id: 'quick_start' as const,
    titleFa: 'شروع سریع (آفرینش سیاره)',
    subtitleFa: 'ساخت فوری سیاره با ترکیب آماده و متعادل',
  }),
  Object.freeze({
    id: 'iran_shahr' as const,
    titleFa: 'سیاره ایران‌شهر (تختگاه اهورایی)',
    subtitleFa: 'سرزمین اساطیری با ۲۰ بنای تاریخی و چهارفصل',
  }),
]);

const VALID_CORE_IDS = new Set(ONBOARDING_CORES.map((item) => item.id));
const VALID_BIOME_IDS = new Set(ONBOARDING_BIOMES.map((item) => item.id));

function safeUnitRandom(rng?: () => number): number {
  if (typeof rng !== 'function') {
    return Math.random();
  }
  try {
    const raw = rng();
    if (!Number.isFinite(raw)) return 0;
    const clamped = raw - Math.floor(raw);
    return clamped >= 0 && clamped < 1 ? clamped : 0;
  } catch {
    return 0;
  }
}

function resolveRaceItem(raceId?: string | null): RaceDataItem {
  const normalized = typeof raceId === 'string' ? raceId.trim() : '';
  return (
    ALL_RACES.find((item) => item.id === normalized) ??
    ALL_RACES.find((item) => item.id === QUICK_START_DEFAULT_RACE_ID) ??
    ALL_RACES[0]
  );
}

function resolveSeedItem(seedId?: string | null): SeedDataItem {
  const normalized = typeof seedId === 'string' ? seedId.trim() : '';
  return (
    ALL_SEEDS.find((item) => item.id === normalized) ??
    ALL_SEEDS.find((item) => item.id === QUICK_START_DEFAULT_SEED_ID) ??
    ALL_SEEDS[0]
  );
}

export function resolveOnboardingCore(coreId?: string | null): OnboardingCoreOption {
  const normalized = typeof coreId === 'string' ? coreId.trim() : '';
  return (
    ONBOARDING_CORES.find((item) => item.id === normalized) ?? ONBOARDING_CORES[0]
  );
}

export function resolveOnboardingBiome(biomeId?: string | null): OnboardingBiomeOption {
  const normalized = typeof biomeId === 'string' ? biomeId.trim() : '';
  return (
    ONBOARDING_BIOMES.find((item) => item.id === normalized) ?? ONBOARDING_BIOMES[0]
  );
}

export function pickRandomPersianPlanetName(
  rng?: () => number,
  excludeName?: string | null,
): string {
  const pool = PERSIAN_PLANET_NAME_POOL;
  const trimmedExclude = typeof excludeName === 'string' ? excludeName.trim() : '';
  const candidates =
    trimmedExclude.length > 0 && pool.length > 1
      ? pool.filter((name) => name !== trimmedExclude)
      : pool;

  const unit = safeUnitRandom(rng);
  const rawIndex = Math.floor(unit * candidates.length);
  const safeIndex = Number.isFinite(rawIndex)
    ? Math.max(0, Math.min(candidates.length - 1, rawIndex))
    : 0;
  return candidates[safeIndex] ?? pool[0];
}

export function createDefaultOnboardingState(rng?: () => number): OnboardingCreationConfig {
  const race = resolveRaceItem(QUICK_START_DEFAULT_RACE_ID);
  const seed = resolveSeedItem(QUICK_START_DEFAULT_SEED_ID);
  return {
    pathId: 'quick_start',
    planetName: pickRandomPersianPlanetName(rng),
    coreId: QUICK_START_DEFAULT_CORE_ID,
    biomeId: QUICK_START_DEFAULT_BIOME_ID,
    raceId: race.id,
    seedId: seed.id,
    isRandomFateSelected: false,
  };
}

export function applyOnboardingPathPreset(
  current: OnboardingCreationConfig,
  nextPath: OnboardingPathId,
  options?: {
    preserveCustomName?: boolean;
    rng?: () => number;
  },
): OnboardingCreationConfig {
  const preserveCustomName = Boolean(options?.preserveCustomName);
  const currentName =
    typeof current.planetName === 'string' ? current.planetName.trim() : '';

  if (nextPath === 'iran_shahr') {
    const iranRace = resolveRaceItem(IRAN_SHAHR_DEFAULT_RACE_ID);
    const iranSeed = resolveSeedItem(IRAN_SHAHR_DEFAULT_SEED_ID);
    const nextName =
      preserveCustomName && currentName.length >= 2
        ? currentName
        : IRAN_SHAHR_DEFAULT_NAME_FA;
    return {
      pathId: 'iran_shahr',
      planetName: nextName,
      coreId: IRAN_SHAHR_DEFAULT_CORE_ID,
      biomeId: IRAN_SHAHR_DEFAULT_BIOME_ID,
      raceId: iranRace.id,
      seedId: iranSeed.id,
      isRandomFateSelected: false,
    };
  }

  const quickRace = resolveRaceItem(QUICK_START_DEFAULT_RACE_ID);
  const quickSeed = resolveSeedItem(QUICK_START_DEFAULT_SEED_ID);
  const shouldReplaceIranName =
    !preserveCustomName ||
    currentName.length < 2 ||
    currentName === IRAN_SHAHR_DEFAULT_NAME_FA;
  const nextName = shouldReplaceIranName
    ? pickRandomPersianPlanetName(options?.rng, IRAN_SHAHR_DEFAULT_NAME_FA)
    : currentName;

  return {
    pathId: 'quick_start',
    planetName: nextName,
    coreId: QUICK_START_DEFAULT_CORE_ID,
    biomeId: QUICK_START_DEFAULT_BIOME_ID,
    raceId: quickRace.id,
    seedId: quickSeed.id,
    isRandomFateSelected: false,
  };
}

export function validateOnboardingConfig(
  config: OnboardingCreationConfig,
): OnboardingValidationResult {
  const trimmedName =
    typeof config?.planetName === 'string' ? config.planetName.trim() : '';
  if (trimmedName.length < 2) {
    return {
      isValid: false,
      reasonFa: 'نام سیاره باید دست‌کم ۲ حرف باشد.',
    };
  }

  const hasRace = ALL_RACES.some((item) => item.id === config.raceId);
  if (!hasRace) {
    return {
      isValid: false,
      reasonFa: 'نژاد انتخاب‌شده معتبر نیست.',
    };
  }

  const hasSeed = ALL_SEEDS.some((item) => item.id === config.seedId);
  if (!hasSeed) {
    return {
      isValid: false,
      reasonFa: 'بذر انتخاب‌شده معتبر نیست.',
    };
  }

  if (!VALID_CORE_IDS.has(config.coreId)) {
    return {
      isValid: false,
      reasonFa: 'هسته انتخاب‌شده معتبر نیست.',
    };
  }

  if (!VALID_BIOME_IDS.has(config.biomeId)) {
    return {
      isValid: false,
      reasonFa: 'زیست‌بوم انتخاب‌شده معتبر نیست.',
    };
  }

  return {
    isValid: true,
    reasonFa: null,
  };
}

export function buildOnboardingGameSave(params: {
  config: OnboardingCreationConfig;
  ownerId: string;
  nowIso?: string;
}): GameSave {
  const safeOwnerId =
    typeof params.ownerId === 'string' && /^[a-zA-Z0-9_\-]+$/.test(params.ownerId.trim())
      ? params.ownerId.trim()
      : 'local_guest_offline';

  const trimmedName =
    typeof params.config?.planetName === 'string'
      ? params.config.planetName.trim().slice(0, 80)
      : '';
  const finalName =
    trimmedName.length >= 2
      ? trimmedName
      : params.config?.pathId === 'iran_shahr'
        ? IRAN_SHAHR_DEFAULT_NAME_FA
        : pickRandomPersianPlanetName();

  const resolvedRace = resolveRaceItem(params.config?.raceId);
  const resolvedSeed = resolveSeedItem(params.config?.seedId);
  const isRandomFateSelected = Boolean(params.config?.isRandomFateSelected);
  const seedArg = isRandomFateSelected ? 'random' : resolvedSeed.id;

  const saveId = `save_${safeOwnerId}`;
  const nowIso =
    typeof params.nowIso === 'string' && params.nowIso.trim().length > 0
      ? params.nowIso
      : new Date().toISOString();

  const baseSave = createInitialGameSave(
    saveId,
    safeOwnerId,
    finalName,
    seedArg,
    resolvedRace.name,
  );

  if (isRandomFateSelected && resolvedSeed.id) {
    baseSave.planet.seedId = resolvedSeed.id;
    baseSave.planet.selectedSeedId = 'random';
    if (baseSave.heroes[0]) {
      baseSave.heroes[0].seedId = resolvedSeed.id;
    }
  }

  return {
    ...baseSave,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
