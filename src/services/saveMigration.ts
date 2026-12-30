import { resolveSeedId } from '../config/seedSkins';
import { INITIAL_DIAMONDS, INITIAL_GOLD, MAX_BATTLE_ENERGY } from '../data/dailyQuests';
import { DEFAULT_CONQUERED_PLANETS, HOME_PLANET_ID } from '../data/galaxyConquest';
import { getSeedPrimaryRace } from '../data/heroes';
import type {
  ActivityLogEntry,
  DailyQuestCounters,
  DailyQuestsState,
  GameSave,
  NativeCityRelationStatus,
  OwnedPlanetState,
  PersistedDailyQuestsProgress,
  PlanetState,
  SaveMigrationResult,
  StoreCoupon,
} from '../types/game';

export const CURRENT_GAME_SAVE_SCHEMA_VERSION = 2;
export const MAX_SUPPORTED_SCHEMA_VERSION = 1000;

const ISO_8601_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;
const UTC_DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DATE_KEY_PREFIX_REGEX = /^(\d{4}-\d{2}-\d{2})/;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function safeInt(
  value: unknown,
  fallback: number,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, num));
}

function safeTrimmedString(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value === 'string') {
    const trimmed = value.trim().slice(0, maxLen);
    if (trimmed.length > 0) return trimmed;
  }
  return fallback.slice(0, maxLen);
}

export function getTodayUtcDateKey(referenceDate = new Date()): string {
  const safeDate = Number.isFinite(referenceDate.getTime()) ? referenceDate : new Date();
  return safeDate.toISOString().slice(0, 10);
}

function getLocalDateKey(referenceDate = new Date()): string {
  const safeDate = Number.isFinite(referenceDate.getTime()) ? referenceDate : new Date();
  const y = safeDate.getFullYear();
  const m = String(safeDate.getMonth() + 1).padStart(2, '0');
  const d = String(safeDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeUtcDateKey(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (UTC_DATE_KEY_REGEX.test(trimmed)) {
    const parsedMs = Date.parse(`${trimmed}T00:00:00.000Z`);
    if (Number.isFinite(parsedMs)) {
      return trimmed;
    }
    return undefined;
  }
  const match = DATE_KEY_PREFIX_REGEX.exec(trimmed);
  if (match) {
    const candidate = match[1];
    const parsedMs = Date.parse(`${candidate}T00:00:00.000Z`);
    if (Number.isFinite(parsedMs)) {
      return candidate;
    }
  }
  return undefined;
}

/**
 * تبدیل ایمن انواع فرمت‌های تاریخی قدیمی (ISO string، Date، epoch ms/s، یا Firestore Timestamp)
 * به رشته استاندارد ISO-8601 با حداکثر طول ۱۰۰ کاراکتر (سازگار با firestore.rules).
 */
export function tryParseIsoTimestamp(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length > 0 && trimmed.length <= 100) {
      const parsedMs = Date.parse(trimmed);
      if (Number.isFinite(parsedMs)) {
        if (ISO_8601_REGEX.test(trimmed)) {
          return trimmed;
        }
        return new Date(parsedMs).toISOString();
      }
    }
    return null;
  }

  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? value.toISOString() : null;
  }

  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const ms = value < 1_000_000_000_000 ? Math.round(value * 1000) : Math.round(value);
    const date = new Date(ms);
    return Number.isFinite(date.getTime()) ? date.toISOString() : null;
  }

  if (isPlainRecord(value)) {
    // پشتیبانی از Firestore Timestamp دارای متد toDate()
    const maybeToDate = value.toDate;
    if (typeof maybeToDate === 'function') {
      try {
        const result = (maybeToDate as () => unknown).call(value);
        if (result instanceof Date && Number.isFinite(result.getTime())) {
          return result.toISOString();
        }
      } catch {
        // Ignore broken toDate implementation
      }
    }

    // پشتیبانی از آبجکت سریالایز‌شده Firestore Timestamp ({ seconds, nanoseconds } یا { _seconds, _nanoseconds })
    const rawSeconds =
      typeof value.seconds === 'number'
        ? value.seconds
        : typeof value._seconds === 'number'
          ? value._seconds
          : undefined;
    if (typeof rawSeconds === 'number' && Number.isFinite(rawSeconds)) {
      const rawNanos =
        typeof value.nanoseconds === 'number'
          ? value.nanoseconds
          : typeof value._nanoseconds === 'number'
            ? value._nanoseconds
            : 0;
      const safeNanos = Number.isFinite(rawNanos) ? rawNanos : 0;
      const ms = Math.round(rawSeconds * 1000 + Math.floor(safeNanos / 1_000_000));
      const date = new Date(ms);
      if (Number.isFinite(date.getTime())) {
        return date.toISOString();
      }
    }
  }

  return null;
}

export function normalizeIsoTimestamp(
  value: unknown,
  fallbackIso = new Date().toISOString(),
): string {
  return tryParseIsoTimestamp(value) ?? fallbackIso;
}

export function parseTimestampToMs(value: unknown): number {
  const iso = tryParseIsoTimestamp(value);
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function detectGameSaveSchemaVersion(raw: unknown): number {
  if (!isPlainRecord(raw)) return 0;
  const rawVersion = raw.schemaVersion;
  if (typeof rawVersion === 'number' && Number.isFinite(rawVersion)) {
    const floored = Math.floor(rawVersion);
    if (floored >= 1 && floored <= MAX_SUPPORTED_SCHEMA_VERSION) {
      return floored;
    }
  }
  return 0;
}

export function mergeNativeCityStatuses(
  canonicalCitiesStatus: unknown,
  legacyNativeCityStatuses?: unknown,
): Record<string, NativeCityRelationStatus> {
  const merged: Record<string, NativeCityRelationStatus> = {};

  const applyMap = (source: unknown) => {
    if (!isPlainRecord(source)) return;
    for (const [key, value] of Object.entries(source)) {
      if (Object.keys(merged).length >= 24) break;
      const cleanKey = key.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!cleanKey) continue;
      if (value === 'allied' || value === 'conquered') {
        merged[cleanKey] = value;
      }
    }
  };

  // ابتدا نگاشت قدیمی اعمال می‌شود، سپس نگاشت رسمی citiesStatus اولویت دارد
  applyMap(legacyNativeCityStatuses);
  applyMap(canonicalCitiesStatus);

  return merged;
}

export function sanitizeDailyQuestCounters(raw: unknown): DailyQuestCounters | undefined {
  if (!isPlainRecord(raw)) return undefined;
  const hasAnyValidCounter =
    (typeof raw.builds === 'number' && Number.isFinite(raw.builds)) ||
    (typeof raw.battles === 'number' && Number.isFinite(raw.battles)) ||
    (typeof raw.cardSwipes === 'number' && Number.isFinite(raw.cardSwipes));

  if (!hasAnyValidCounter) return undefined;

  return {
    builds: safeInt(raw.builds, 0, 0, 100_000),
    battles: safeInt(raw.battles, 0, 0, 100_000),
    cardSwipes: safeInt(raw.cardSwipes, 0, 0, 100_000),
  };
}

export function sanitizePersistedDailyQuestsProgress(
  rawProgress: unknown,
  options?: {
    fallbackBaselineClearedDungeons?: number;
    fallbackUpdatedAt?: string;
  },
): PersistedDailyQuestsProgress | undefined {
  if (!isPlainRecord(rawProgress)) return undefined;

  const dateKey = normalizeUtcDateKey(rawProgress.dateKey);
  if (!dateKey) return undefined;

  const claimedIds = Array.isArray(rawProgress.claimedIds)
    ? Array.from(
        new Set(
          rawProgress.claimedIds
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .map((id) => id.trim().slice(0, 64)),
        ),
      ).slice(0, 20)
    : [];

  const fallbackBaseline = safeInt(options?.fallbackBaselineClearedDungeons, 0, 0, 1000);
  const baselineClearedDungeons =
    typeof rawProgress.baselineClearedDungeons === 'number' &&
    Number.isFinite(rawProgress.baselineClearedDungeons)
      ? safeInt(rawProgress.baselineClearedDungeons, fallbackBaseline, 0, 1000)
      : fallbackBaseline;

  const dailyCounters = sanitizeDailyQuestCounters(rawProgress.dailyCounters);
  const updatedAt = normalizeIsoTimestamp(
    rawProgress.updatedAt,
    options?.fallbackUpdatedAt ?? new Date().toISOString(),
  );

  return {
    dateKey,
    claimedIds,
    baselineClearedDungeons,
    ...(dailyCounters ? { dailyCounters } : {}),
    updatedAt,
  };
}

function deriveDailyCountersForDate(
  rawSave: Record<string, unknown>,
  targetUtcDateKey: string,
  localTodayKey: string,
): DailyQuestCounters {
  let builds = 0;
  let battles = 0;
  let cardSwipes = 0;

  // ۱. شمارنده‌های موجود در dailyQuestsProgress (در صورت انطباق تاریخ)
  if (isPlainRecord(rawSave.dailyQuestsProgress)) {
    const progressDateKey = normalizeUtcDateKey(rawSave.dailyQuestsProgress.dateKey);
    if (progressDateKey === targetUtcDateKey) {
      const existingCounters = sanitizeDailyQuestCounters(
        rawSave.dailyQuestsProgress.dailyCounters,
      );
      if (existingCounters) {
        builds = Math.max(builds, existingCounters.builds);
        battles = Math.max(battles, existingCounters.battles);
        cardSwipes = Math.max(cardSwipes, existingCounters.cardSwipes);
      }
    }
  }

  // ۲. استخراج شمارنده‌ها از ساختار قدیمی dailyQuests (v0/v1) در صورت هم‌تاریخ بودن با امروز
  const legacyDaily = rawSave.dailyQuests as Partial<DailyQuestsState> | undefined;
  if (isPlainRecord(legacyDaily) && Array.isArray(legacyDaily.quests)) {
    const legacyDateKey = normalizeUtcDateKey(legacyDaily.dateKey);
    if (legacyDateKey === targetUtcDateKey || legacyDateKey === localTodayKey) {
      for (const item of legacyDaily.quests) {
        if (!isPlainRecord(item) || typeof item.id !== 'string') continue;
        const current = safeInt(item.current, 0, 0, 100_000);
        if (item.id === 'build_structure') {
          builds = Math.max(builds, current);
        } else if (item.id === 'play_battle') {
          battles = Math.max(battles, current);
        } else if (item.id === 'swipe_cards') {
          cardSwipes = Math.max(cardSwipes, current);
        }
      }
    }
  }

  // ۳. استخراج شمارنده‌ها از activityLogs امروز (UTC)
  if (Array.isArray(rawSave.activityLogs)) {
    let logBuilds = 0;
    let logBattles = 0;
    let logCardSwipes = 0;

    for (const rawEntry of rawSave.activityLogs) {
      if (!isPlainRecord(rawEntry)) continue;
      const entry = rawEntry as Partial<ActivityLogEntry>;
      const entryIso = tryParseIsoTimestamp(entry.createdAt);
      if (!entryIso || !entryIso.startsWith(targetUtcDateKey)) continue;

      if (entry.kind === 'build') {
        logBuilds += 1;
      } else if (
        entry.kind === 'battle' &&
        (typeof entry.id !== 'string' || !entry.id.includes('defeat'))
      ) {
        logBattles += 1;
      } else if (entry.kind === 'card') {
        logCardSwipes += 1;
      }
    }

    builds = Math.max(builds, logBuilds);
    battles = Math.max(battles, logBattles);
    cardSwipes = Math.max(cardSwipes, logCardSwipes);
  }

  return { builds, battles, cardSwipes };
}

function normalizeArrayItemTimestamps(
  rawList: unknown,
  timestampFields: readonly string[],
  fallbackIso: string,
): unknown[] {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((item) => {
    if (!isPlainRecord(item)) return item;
    let changed = false;
    const copy: Record<string, unknown> = { ...item };
    for (const field of timestampFields) {
      if (field in copy && typeof copy[field] !== 'string') {
        copy[field] = normalizeIsoTimestamp(copy[field], fallbackIso);
        changed = true;
      } else if (field in copy && typeof copy[field] === 'string') {
        const normalized = normalizeIsoTimestamp(copy[field], fallbackIso);
        if (normalized !== copy[field]) {
          copy[field] = normalized;
          changed = true;
        }
      }
    }
    return changed ? copy : item;
  });
}

function normalizePlanetBaseline(rawPlanet: unknown, saveId: string): PlanetState {
  const source = isPlainRecord(rawPlanet) ? rawPlanet : {};
  const resolvedSeed = resolveSeedId(
    typeof source.seedId === 'string' && source.seedId.trim().length > 0
      ? source.seedId
      : 'magic',
  );
  const selectedSeedId =
    source.selectedSeedId === 'random'
      ? 'random'
      : resolveSeedId(
          typeof source.selectedSeedId === 'string' && source.selectedSeedId.trim().length > 0
            ? source.selectedSeedId
            : resolvedSeed,
        );

  const rawResources = isPlainRecord(source.resources) ? source.resources : {};
  const rawCaps = isPlainRecord(source.resourceCaps) ? source.resourceCaps : {};
  const rawRates = isPlainRecord(source.generationRates) ? source.generationRates : {};

  const validStages = new Set([
    'nebula',
    'molten',
    'primordial',
    'living',
    'civilized',
    'ascended',
  ]);
  const stage =
    typeof source.stage === 'string' && validStages.has(source.stage)
      ? (source.stage as PlanetState['stage'])
      : 'nebula';

  return {
    id: safeTrimmedString(source.id, `planet_${saveId}`, 128),
    name: safeTrimmedString(source.name, 'سیاره بی‌نام', 80),
    race: safeTrimmedString(source.race, getSeedPrimaryRace(resolvedSeed), 80),
    seedId: resolvedSeed,
    selectedSeedId,
    stage,
    level: safeInt(source.level, 1, 1),
    knowledgeLevel: safeInt(source.knowledgeLevel, 1, 1),
    era: safeInt(source.era, 1, 1),
    year: safeInt(source.year, 1, 1),
    stability: safeInt(source.stability, 100, 0, 100),
    resources: {
      energy: safeInt(rawResources.energy, 0, 0),
      population: safeInt(rawResources.population, 0, 0),
      power: safeInt(rawResources.power, 0, 0),
      wisdom: safeInt(rawResources.wisdom, 0, 0),
    },
    resourceCaps: {
      energy: safeInt(rawCaps.energy, 5000, 5000),
      population: safeInt(rawCaps.population, 5000, 5000),
      power: safeInt(rawCaps.power, 5000, 5000),
      wisdom: safeInt(rawCaps.wisdom, 25000, 25000),
    },
    generationRates: {
      energy: safeInt(rawRates.energy, 0, 0),
      population: safeInt(rawRates.population, 0, 0),
      power: safeInt(rawRates.power, 0, 0),
      wisdom: safeInt(rawRates.wisdom, 0, 0),
    },
  };
}

/**
 * گام مهاجرت v0 -> v1:
 * استانداردسازی ذخیره‌های بدون schemaVersion، یکنواخت‌سازی timestampها،
 * و مقداردهی پیش‌فرض ایمن برای فیلدهای پایه بدون از دست رفتن داده.
 */
export function migrateV0ToV1(
  raw: Record<string, unknown>,
  nowIso: string,
): Record<string, unknown> {
  const updatedAt = normalizeIsoTimestamp(raw.updatedAt, nowIso);
  const createdAt = normalizeIsoTimestamp(raw.createdAt, updatedAt);
  const saveId = safeTrimmedString(raw.id, 'save_legacy', 128);
  const totalActions = safeInt(raw.totalActions, 0, 0);
  const unlockedHellLayer = safeInt(raw.unlockedHellLayer, 1, 1, 8);
  const currentHellLayer = safeInt(raw.currentHellLayer, unlockedHellLayer, 1, unlockedHellLayer);

  return {
    ...raw,
    schemaVersion: 1,
    saveRevision: safeInt(raw.saveRevision, 0, 0),
    clanId:
      typeof raw.clanId === 'string' && raw.clanId.trim().length > 0
        ? raw.clanId.trim().slice(0, 64)
        : null,
    activePlanetId: safeTrimmedString(raw.activePlanetId, HOME_PLANET_ID, 128),
    playerLevel: safeInt(raw.playerLevel, 1, 1, 999),
    playerXp: safeInt(raw.playerXp, 0, 0, 100_000_000),
    questPoints: safeInt(raw.questPoints, 0, 0, 100_000_000),
    gold: safeInt(raw.gold, INITIAL_GOLD, 0),
    diamonds: safeInt(raw.diamonds, INITIAL_DIAMONDS, 0),
    battleEnergy: safeInt(raw.battleEnergy, MAX_BATTLE_ENERGY, 0, MAX_BATTLE_ENERGY),
    battleEnergyUpdatedAt:
      typeof raw.battleEnergyUpdatedAt === 'number' &&
      Number.isFinite(raw.battleEnergyUpdatedAt) &&
      raw.battleEnergyUpdatedAt > 0
        ? Math.round(raw.battleEnergyUpdatedAt)
        : Date.parse(updatedAt) || Date.now(),
    hasSpaceship: Boolean(raw.hasSpaceship),
    conqueredPlanets: Array.isArray(raw.conqueredPlanets)
      ? raw.conqueredPlanets
      : [...DEFAULT_CONQUERED_PLANETS],
    clearedDungeons: Array.isArray(raw.clearedDungeons) ? raw.clearedDungeons : [],
    heroRelics: normalizeArrayItemTimestamps(raw.heroRelics, ['acquiredAt'], updatedAt),
    tamedBeasts: normalizeArrayItemTimestamps(raw.tamedBeasts, ['tamedAt'], updatedAt),
    unlockedHellLayer,
    currentHellLayer,
    clearedHellLayers: Array.isArray(raw.clearedHellLayers) ? raw.clearedHellLayers : [],
    tutorialCompleted:
      typeof raw.tutorialCompleted === 'boolean' ? raw.tutorialCompleted : totalActions >= 5,
    villageSoldiers: safeInt(raw.villageSoldiers, 0, 0, 50),
    houseUpgradeLevel: safeInt(raw.houseUpgradeLevel, 1, 1, 50),
    villagePlots: normalizeArrayItemTimestamps(raw.villagePlots, ['builtAt'], updatedAt),
    nativeRaceSoldiers: isPlainRecord(raw.nativeRaceSoldiers) ? raw.nativeRaceSoldiers : {},
    comprehendedDaos: isPlainRecord(raw.comprehendedDaos) ? raw.comprehendedDaos : {},
    planet: normalizePlanetBaseline(raw.planet, saveId),
    heroes: normalizeArrayItemTimestamps(raw.heroes, ['createdAt'], createdAt),
    colonies: normalizeArrayItemTimestamps(raw.colonies, ['colonizedAt'], updatedAt),
    history: normalizeArrayItemTimestamps(raw.history, ['createdAt'], updatedAt),
    activityLogs: normalizeArrayItemTimestamps(raw.activityLogs, ['createdAt'], updatedAt),
    totalActions,
    createdAt,
    updatedAt,
  };
}

/**
 * گام مهاجرت v1 -> v2:
 * ۱. یکپارچه‌سازی قطعی timestampها به ISO string.
 * ۲. ادغام کامل nativeCityStatuses و citiesStatus در فیلد رسمی citiesStatus و حذف تکرار.
 * ۳. استانداردسازی dailyQuestsProgress با تاریخ UTC، baselineClearedDungeons الزامی و dailyCounters.
 * ۴. یکنواخت‌سازی timestampها و وضعیت شهرهای ownedPlanets (در صورت وجود در حافظه/بکاپ).
 */
export function migrateV1ToV2(
  raw: Record<string, unknown>,
  nowIso: string,
): Record<string, unknown> {
  const referenceDate = new Date(Date.parse(nowIso) || Date.now());
  const todayUtcKey = getTodayUtcDateKey(referenceDate);
  const localTodayKey = getLocalDateKey(referenceDate);

  const updatedAt = normalizeIsoTimestamp(raw.updatedAt, nowIso);
  const createdAt = normalizeIsoTimestamp(raw.createdAt, updatedAt);

  // ۱. یکپارچه‌سازی دیپلماسی شهرهای بومی در citiesStatus
  const mergedCitiesStatus = mergeNativeCityStatuses(raw.citiesStatus, raw.nativeCityStatuses);

  // ۲. یکپارچه‌سازی مأموریت‌های روزانه در dailyQuestsProgress (استاندارد UTC)
  const clearedDungeonsCount = Array.isArray(raw.clearedDungeons) ? raw.clearedDungeons.length : 0;
  const existingProgress = sanitizePersistedDailyQuestsProgress(raw.dailyQuestsProgress, {
    fallbackBaselineClearedDungeons: clearedDungeonsCount,
    fallbackUpdatedAt: updatedAt,
  });

  const derivedTodayCounters = deriveDailyCountersForDate(raw, todayUtcKey, localTodayKey);
  const hasAnyTodayCounters =
    derivedTodayCounters.builds > 0 ||
    derivedTodayCounters.battles > 0 ||
    derivedTodayCounters.cardSwipes > 0;

  let unifiedDailyQuestsProgress: PersistedDailyQuestsProgress | undefined;
  if (existingProgress) {
    if (existingProgress.dateKey === todayUtcKey) {
      unifiedDailyQuestsProgress = {
        ...existingProgress,
        ...(hasAnyTodayCounters || existingProgress.dailyCounters
          ? { dailyCounters: derivedTodayCounters }
          : {}),
      };
    } else if (hasAnyTodayCounters) {
      unifiedDailyQuestsProgress = {
        dateKey: todayUtcKey,
        claimedIds: [],
        baselineClearedDungeons: clearedDungeonsCount,
        dailyCounters: derivedTodayCounters,
        updatedAt,
      };
    } else {
      unifiedDailyQuestsProgress = existingProgress;
    }
  } else if (hasAnyTodayCounters) {
    unifiedDailyQuestsProgress = {
      dateKey: todayUtcKey,
      claimedIds: [],
      baselineClearedDungeons: clearedDungeonsCount,
      dailyCounters: derivedTodayCounters,
      updatedAt,
    };
  }

  // ۳. همگام‌سازی ownedPlanets موجود (در کش محلی یا بکاپ) بدون از دست رفتن اطلاعات
  let normalizedOwnedPlanets: Record<string, OwnedPlanetState> | undefined;
  if (isPlainRecord(raw.ownedPlanets)) {
    const nextPlanets: Record<string, OwnedPlanetState> = {};
    for (const [planetId, planetValue] of Object.entries(raw.ownedPlanets)) {
      if (!isPlainRecord(planetValue)) continue;
      const planetCities =
        planetId === HOME_PLANET_ID
          ? mergeNativeCityStatuses(
              mergeNativeCityStatuses(planetValue.citiesStatus, mergedCitiesStatus),
              raw.nativeCityStatuses,
            )
          : mergeNativeCityStatuses(planetValue.citiesStatus);
      nextPlanets[planetId] = {
        ...(planetValue as unknown as OwnedPlanetState),
        citiesStatus: planetCities,
        colonizedAt: normalizeIsoTimestamp(planetValue.colonizedAt, createdAt),
        updatedAt: normalizeIsoTimestamp(planetValue.updatedAt, updatedAt),
      };
    }
    normalizedOwnedPlanets = nextPlanets;
  }

  const next: Record<string, unknown> = {
    ...raw,
    schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
    saveRevision: safeInt(raw.saveRevision, 0, 0),
    citiesStatus: mergedCitiesStatus,
    heroes: normalizeArrayItemTimestamps(raw.heroes, ['createdAt'], createdAt),
    colonies: normalizeArrayItemTimestamps(raw.colonies, ['colonizedAt'], updatedAt),
    history: normalizeArrayItemTimestamps(raw.history, ['createdAt'], updatedAt),
    activityLogs: normalizeArrayItemTimestamps(raw.activityLogs, ['createdAt'], updatedAt),
    villagePlots: normalizeArrayItemTimestamps(raw.villagePlots, ['builtAt'], updatedAt),
    heroRelics: normalizeArrayItemTimestamps(raw.heroRelics, ['acquiredAt'], updatedAt),
    tamedBeasts: normalizeArrayItemTimestamps(raw.tamedBeasts, ['tamedAt'], updatedAt),
    createdAt,
    updatedAt,
  };

  // حذف فیلد تکراری قدیمی پس از ادغام کامل در citiesStatus
  delete next.nativeCityStatuses;

  if (unifiedDailyQuestsProgress) {
    next.dailyQuestsProgress = unifiedDailyQuestsProgress;
  } else {
    delete next.dailyQuestsProgress;
  }

  if (normalizedOwnedPlanets) {
    next.ownedPlanets = normalizedOwnedPlanets;
  }

  return next;
}

/**
 * خط‌لوله خالص و idempotent مهاجرت ذخیره بازی (v0 -> v1 -> v2).
 * - آبجکت ورودی را هرگز درجا تغییر نمی‌دهد.
 * - نسخه‌های آینده (> CURRENT_GAME_SAVE_SCHEMA_VERSION) را بدون تنزل نسخه حفظ می‌کند.
 */
export function migrateGameSave(
  raw: unknown,
  options?: { nowIso?: string },
): SaveMigrationResult {
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const source: Record<string, unknown> = isPlainRecord(raw) ? { ...raw } : {};
  const fromVersion = detectGameSaveSchemaVersion(source);
  const appliedSteps: string[] = [];

  // حفاظت از نسخه‌های جدیدتر (Forward Compatibility): هرگز نسخه بالاتر تنزل داده نمی‌شود
  if (fromVersion > CURRENT_GAME_SAVE_SCHEMA_VERSION) {
    const updatedAt = normalizeIsoTimestamp(source.updatedAt, nowIso);
    const createdAt = normalizeIsoTimestamp(source.createdAt, updatedAt);
    const preserved: Record<string, unknown> = {
      ...source,
      schemaVersion: fromVersion,
      createdAt,
      updatedAt,
    };
    return {
      save: preserved as unknown as GameSave,
      fromVersion,
      toVersion: fromVersion,
      migrated: false,
      appliedSteps,
    };
  }

  let current = source;
  let currentVersion = fromVersion;

  if (currentVersion === 0) {
    current = migrateV0ToV1(current, nowIso);
    currentVersion = 1;
    appliedSteps.push('v0->v1');
  }

  if (currentVersion === 1) {
    current = migrateV1ToV2(current, nowIso);
    currentVersion = 2;
    appliedSteps.push('v1->v2');
  }

  // تضمین ثبات idempotent برای اسناد v2 فعلی (بدون ثبت مهاجرت کاذب)
  if (fromVersion === CURRENT_GAME_SAVE_SCHEMA_VERSION) {
    const updatedAt = normalizeIsoTimestamp(current.updatedAt, nowIso);
    const createdAt = normalizeIsoTimestamp(current.createdAt, updatedAt);
    const mergedCitiesStatus = mergeNativeCityStatuses(
      current.citiesStatus,
      current.nativeCityStatuses,
    );
    const clearedDungeonsCount = Array.isArray(current.clearedDungeons)
      ? current.clearedDungeons.length
      : 0;
    const sanitizedProgress = sanitizePersistedDailyQuestsProgress(current.dailyQuestsProgress, {
      fallbackBaselineClearedDungeons: clearedDungeonsCount,
      fallbackUpdatedAt: updatedAt,
    });

    const normalizedV2: Record<string, unknown> = {
      ...current,
      schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
      citiesStatus: mergedCitiesStatus,
      createdAt,
      updatedAt,
    };
    delete normalizedV2.nativeCityStatuses;

    if (sanitizedProgress) {
      normalizedV2.dailyQuestsProgress = sanitizedProgress;
    } else {
      delete normalizedV2.dailyQuestsProgress;
    }

    return {
      save: normalizedV2 as unknown as GameSave,
      fromVersion,
      toVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
      migrated: false,
      appliedSteps,
    };
  }

  return {
    save: current as unknown as GameSave,
    fromVersion,
    toVersion: currentVersion,
    migrated: appliedSteps.length > 0,
    appliedSteps,
  };
}

/**
 * یکنواخت‌سازی ایمن اسناد StoreCoupon (به‌ویژه تبدیل createdAt قدیمی غیررشته‌ای به ISO string).
 */
export function normalizeStoreCoupon(
  raw: unknown,
  fallbackId?: string,
  fallbackIso = new Date().toISOString(),
): StoreCoupon {
  const source = isPlainRecord(raw) ? raw : {};
  const id =
    typeof fallbackId === 'string' && fallbackId.trim().length > 0
      ? fallbackId.trim()
      : typeof source.id === 'string' && source.id.trim().length > 0
        ? source.id.trim()
        : undefined;

  return {
    ...(id ? { id } : {}),
    code: safeTrimmedString(source.code, id ?? 'GAME-PRIZE-50', 144),
    ownerId: safeTrimmedString(source.ownerId, '', 128),
    saveId: safeTrimmedString(source.saveId, '', 133),
    discountPercent: safeInt(source.discountPercent, 50, 0, 100),
    rankTitle: safeTrimmedString(source.rankTitle, 'استاد بزرگ', 64),
    isUsed: Boolean(source.isUsed),
    createdAt: normalizeIsoTimestamp(source.createdAt, fallbackIso),
  };
}
