import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore/lite';
import {
  auth,
  db,
  isFirestoreNetworkAvailable,
  isFirestoreWriteAvailable,
  markFirestoreNetworkFailure,
  markFirestoreNetworkSuccess,
  markFirestoreQuotaExceeded,
  testFirestoreConnection,
} from '../../firebase';
import {
  coalesceCachedRead,
  SCALE_100K_PERSISTENT_SWR_TTL_MS,
  sharedPersistentSwrCache,
  sharedWebCircuitBreaker,
} from '../utils/networkScale';
import {
  clearSaveDirty,
  clearSaveQueueForPrefix,
  computeSavePayloadFingerprint,
  DEFAULT_COALESCE_MS,
  deleteLastSyncedFingerprint,
  enqueueSaveWrite,
  getLastSyncedFingerprint,
  isPermissionDeniedError,
  isQuotaExceededError,
  isSaveDirty,
  isTransientNetworkError,
  markSaveDirty,
  QUOTA_EXCEEDED_USER_MESSAGE,
  recordKnownSyncedRevision,
  registerDirtySaveSyncHandler,
  setLastSyncedFingerprint,
} from './saveQueue';
import { resolveSeedId } from '../config/seedSkins';
import { DAO_LAW_MAP } from '../data/daoLaws';
import {
  createDefaultDailyQuests,
  INITIAL_DIAMONDS,
  INITIAL_GOLD,
  MAX_BATTLE_ENERGY,
  resolveBattleEnergyState,
  sanitizeDailyQuestsState,
} from '../data/dailyQuests';
import { getDefaultHeroAbility, getSeedPrimaryRace, resolveHeroRole } from '../data/heroes';
import { resolveHeroDisplayRaceProfile } from '../utils/heroRaceSyncEngine';
import {
  DEFAULT_CONQUERED_PLANETS,
  getGalaxyPlanetById,
  HOME_PLANET_ID,
  isStandalonePlanetId,
  resolveConqueredPlanetSeedId,
  sanitizeConqueredPlanets,
} from '../data/galaxyConquest';
import {
  createEmptyPlanetUpgrades,
  sanitizePlanetUpgrades,
} from '../data/planetUpgrades';
import {
  CURRENT_GAME_SAVE_SCHEMA_VERSION,
  detectGameSaveSchemaVersion,
  MAX_SUPPORTED_SCHEMA_VERSION,
  mergeNativeCityStatuses,
  migrateGameSave,
  normalizeIsoTimestamp,
  normalizeStoreCoupon,
  parseTimestampToMs,
  sanitizePersistedDailyQuestsProgress,
} from './saveMigration';
import {
  loadResilientSaveWithFallback,
  writeResilientSaveWithBackup,
  type SaveHealthStatus,
} from '../utils/localSaveResilienceEngine';
import { sanitizeTamedCompanionRecords } from '../utils/heroCompanionTamingEngine';
import {
  clearPersistedTerraformingState,
  sanitizeLivingTerraformingSaveData,
} from '../utils/livingTerraformingSaveEngine';
import { clearTakvinIdbForSave } from '../utils/takvinIndexedDbStorage';
import {
  clearIranShahrStorageForSaveId,
  collectIranShahrGameSaveBundle,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
} from '../utils/iranShahrBundleEngine';
import { clearSpotlightTutorialState } from '../utils/spotlightTutorialEngine';
import { clearPanelTourState } from '../utils/interactivePanelTourEngine';
import {
  clearBuiltProfessionWorkplacesStorage,
  loadBuiltProfessionWorkplaces,
  sanitizeBuiltProfessionWorkplaces,
  saveBuiltProfessionWorkplaces,
} from '../utils/mainHouseProgressionEngine';
import {
  collectExtendedLocalModulesBundle,
  hydrateExtendedLocalModulesBundle,
  sanitizeExtendedLocalModulesBundle,
} from '../utils/extendedLocalModulesBundleEngine';
import {
  collectSubsystemLocalStateForSave,
  listAllSubsystemKeysForSave,
  restoreSubsystemLocalStateForSave,
  sanitizeSubsystemLocalState,
} from '../utils/unifiedSubsystemBackupEngine';
import { clearAiBrainStorageForSave } from '../utils/takvinAi/takvinAiCoreEngine';
import { clearCityHitlStorageForSave } from '../utils/takvinAi/proceduralLifeAndCityFactory';
import { clearHunterGuildStorageForSave } from '../utils/takvinAi/tacticalEnemyAndHunterEngine';
import { clearArchitectProposalDecisionsForSave } from '../utils/takvinAi/takvinWorldAdapter';
import { clearDungeonSquadPrepState } from '../utils/dungeonSquadPrepEngine';
import type {
  ActivityLogEntry,
  ActivityLogKind,
  Colony,
  ConcreteSeedId,
  DailyQuestCounters,
  GameSave,
  Hero,
  HeroRelicItem,
  HistoryCategory,
  HistoryEntry,
  NativeCityRelationStatus,
  OwnedPlanetState,
  PersistedDailyQuestsProgress,
  PlanetResources,
  PlanetState,
  PublicPlanetProfile,
  SaveMigrationResult,
  SeedId,
  StoreCoupon,
  TamedBeastItem,
  UserProfile,
  VillageBuildingKind,
  VillagePlotState,
} from '../types/game';

export {
  CURRENT_GAME_SAVE_SCHEMA_VERSION,
  detectGameSaveSchemaVersion,
  migrateGameSave,
  normalizeIsoTimestamp,
  normalizeStoreCoupon,
  sanitizePersistedDailyQuestsProgress,
} from './saveMigration';
export type {
  DailyQuestCounters,
  PersistedDailyQuestsProgress,
  SaveMigrationResult,
} from '../types/game';
export { isQuotaExceededError } from './saveQueue';

const COLLECTION_NAME = 'gameSaves';
const USERS_COLLECTION = 'users';
const PUBLIC_PLANETS_COLLECTION = 'publicPlanets';
const CLANS_COLLECTION = 'clans';
const CLAN_MEMBERS_SUBCOLLECTION = 'members';
const PLANETS_SUBCOLLECTION = 'planets';
const BACKUPS_SUBCOLLECTION = 'backups';
const MANUAL_BACKUP_ID = 'manual';
const LOCAL_CACHE_PREFIX = 'takvin_save_cache_';
const LOCAL_CACHE_BACKUP_PREFIX = 'takvin_save_cache_backup_';
const LOCAL_PLANETS_CACHE_PREFIX = 'takvin_planets_cache_';
const LOCAL_PLANETS_CACHE_BACKUP_PREFIX = 'takvin_planets_cache_backup_';
const MAX_HEROES_PER_SAVE = 100;
const MAX_COLONIES_PER_SAVE = 10;
const MAX_HISTORY_PER_SAVE = 50;
const MAX_ACTIVITY_LOGS_PER_SAVE = 20;
const MAX_POWER_VALUE = 1_000_000_000_000;
const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    return value;
  }
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (entry !== undefined) {
      result[key] = stripUndefinedDeep(entry);
    }
  }
  return result as T;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const highestKnownRevisionBySaveId = new Map<string, number>();
const remoteRevisionSyncedSaveIds = new Set<string>();

function markRemoteRevisionSynced(saveId: string): void {
  if (saveId) {
    remoteRevisionSyncedSaveIds.add(saveId);
  }
}

function sanitizeSchemaVersion(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const rounded = Math.floor(value);
    if (rounded >= CURRENT_GAME_SAVE_SCHEMA_VERSION && rounded <= MAX_SUPPORTED_SCHEMA_VERSION) {
      return rounded;
    }
  }
  return CURRENT_GAME_SAVE_SCHEMA_VERSION;
}

function sanitizeSaveRevision(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.floor(value);
  }
  return 0;
}

function recordKnownRevision(saveId: string, ...revisions: unknown[]): number {
  let best = highestKnownRevisionBySaveId.get(saveId) ?? 0;
  for (const rev of revisions) {
    const safe = sanitizeSaveRevision(rev);
    if (safe > best) {
      best = safe;
    }
  }
  if (best > 0) {
    highestKnownRevisionBySaveId.set(saveId, best);
  }
  return best;
}

function allocateNextSaveRevision(saveId: string, ...candidateRevisions: unknown[]): number {
  const localCachedRev = readLocalSaveCache(saveId)?.saveRevision;
  const base = recordKnownRevision(saveId, localCachedRev, ...candidateRevisions);
  const next = base + 1;
  highestKnownRevisionBySaveId.set(saveId, next);
  return next;
}

function syncLocalCacheRevisionIfLower(saveId: string, revision: number): void {
  const safeRevision = sanitizeSaveRevision(revision);
  if (safeRevision <= 0) return;
  const local = readLocalSaveCache(saveId);
  if (!local) return;
  if (safeRevision > sanitizeSaveRevision(local.saveRevision)) {
    const { ownedPlanets: _omitted, ...localWithoutPlanets } = local;
    writeLocalSaveCache(
      { ...localWithoutPlanets, saveRevision: safeRevision },
      { createPreMutationBackup: false },
    );
  }
}

async function fetchRemoteSaveRevision(saveId: string): Promise<number> {
  if (!auth.currentUser || !isFirestoreNetworkAvailable()) {
    return 0;
  }
  try {
    const snap = await withFirestoreRetry(() => getDoc(doc(db, COLLECTION_NAME, saveId)));
    markRemoteRevisionSynced(saveId);
    if (!snap.exists()) return 0;
    const data = snap.data() as { saveRevision?: unknown };
    return recordKnownRevision(saveId, data?.saveRevision);
  } catch {
    return 0;
  }
}

async function writeGameSaveDocWithRecovery(params: {
  docRef: ReturnType<typeof doc>;
  saveId: string;
  ownerId: string;
  payload: Omit<GameSave, 'ownedPlanets'>;
  merge: boolean;
  shouldSyncPublicProjection?: boolean;
  forcePublicProjectionReplace?: boolean;
}): Promise<{ skipped?: boolean }> {
  const {
    docRef,
    saveId,
    ownerId,
    payload,
    merge,
    shouldSyncPublicProjection = true,
    forcePublicProjectionReplace = false,
  } = params;

  if (auth.currentUser?.uid !== ownerId) {
    return { skipped: true };
  }

  let effectivePayload = payload;
  const attemptedInitialRev = sanitizeSaveRevision(effectivePayload.saveRevision);

  if (!remoteRevisionSyncedSaveIds.has(saveId)) {
    const remoteRev = await fetchRemoteSaveRevision(saveId);
    if (auth.currentUser?.uid !== ownerId) {
      return { skipped: true };
    }
    if (remoteRev > attemptedInitialRev) {
      const bumpedRev = remoteRev + 1;
      recordKnownRevision(saveId, bumpedRev);
      recordKnownSyncedRevision(remoteRev);
      effectivePayload = {
        ...effectivePayload,
        saveRevision: bumpedRev,
      };
      syncLocalCacheRevisionIfLower(saveId, bumpedRev);
    }
  } else {
    const highestKnown = highestKnownRevisionBySaveId.get(saveId) ?? 0;
    if (highestKnown > attemptedInitialRev) {
      const bumpedRev = highestKnown + 1;
      recordKnownRevision(saveId, bumpedRev);
      effectivePayload = {
        ...effectivePayload,
        saveRevision: bumpedRev,
      };
      syncLocalCacheRevisionIfLower(saveId, bumpedRev);
    }
  }

  try {
    await setDoc(docRef, effectivePayload, { merge });
  } catch (error) {
    if (!isPermissionDeniedError(error)) {
      throw error;
    }

    if (auth.currentUser?.uid !== ownerId) {
      return { skipped: true };
    }

    let remoteSnap;
    try {
      remoteSnap = await getDoc(docRef);
    } catch {
      throw error;
    }

    markRemoteRevisionSynced(saveId);
    if (!remoteSnap.exists()) {
      throw error;
    }

    const remoteData = remoteSnap.data() as {
      ownerId?: unknown;
      id?: unknown;
      saveRevision?: unknown;
    };
    const remoteRev = sanitizeSaveRevision(remoteData?.saveRevision);
    const attemptedRev = sanitizeSaveRevision(effectivePayload.saveRevision);
    recordKnownRevision(saveId, remoteRev);
    recordKnownSyncedRevision(remoteRev);

    if (
      remoteData?.ownerId !== ownerId ||
      remoteData?.id !== saveId ||
      remoteRev <= attemptedRev
    ) {
      throw error;
    }

    const recoveredRev = Math.max(attemptedRev, remoteRev) + 1;
    recordKnownRevision(saveId, recoveredRev);
    effectivePayload = {
      ...effectivePayload,
      saveRevision: recoveredRev,
    };
    syncLocalCacheRevisionIfLower(saveId, recoveredRev);

    await setDoc(docRef, effectivePayload, { merge });
  }

  recordKnownSyncedRevision(sanitizeSaveRevision(effectivePayload.saveRevision));
  if (shouldSyncPublicProjection) {
    await syncPublicPlanetProjection(effectivePayload, ownerId, forcePublicProjectionReplace);
  }
  return {};
}

function parseIsoTimestampMs(value: unknown): number {
  return parseTimestampToMs(value);
}

let currentLocalSaveHealthStatus: SaveHealthStatus = 'idle';
const localSaveHealthListeners = new Set<(status: SaveHealthStatus) => void>();
const localBackupRestoredSaveIds = new Set<string>();

function isNavigatorOffline(): boolean {
  try {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
  } catch {
    return false;
  }
}

export function getLocalSaveHealthStatus(): SaveHealthStatus {
  if (
    isNavigatorOffline() &&
    (currentLocalSaveHealthStatus === 'idle' ||
      currentLocalSaveHealthStatus === 'saved_local')
  ) {
    return 'offline_local_only';
  }
  return currentLocalSaveHealthStatus;
}

export function reportLocalSaveHealthStatus(status: SaveHealthStatus): void {
  const effectiveStatus: SaveHealthStatus =
    status === 'saved_local' && isNavigatorOffline() ? 'offline_local_only' : status;
  if (currentLocalSaveHealthStatus === effectiveStatus) {
    return;
  }
  currentLocalSaveHealthStatus = effectiveStatus;
  localSaveHealthListeners.forEach((listener) => {
    try {
      listener(effectiveStatus);
    } catch {
      // Never allow listener failures to disrupt persistence
    }
  });
}

export function subscribeLocalSaveHealthStatus(
  listener: (status: SaveHealthStatus) => void,
): () => void {
  localSaveHealthListeners.add(listener);
  return () => {
    localSaveHealthListeners.delete(listener);
  };
}

export function markLocalBackupRestoredNotice(saveId: string): void {
  if (typeof saveId === 'string' && saveId.trim().length > 0) {
    localBackupRestoredSaveIds.add(saveId.trim());
  }
  reportLocalSaveHealthStatus('backup_restored');
}

export function consumeLocalBackupRestoredNotice(saveId: string): boolean {
  if (typeof saveId !== 'string' || saveId.trim().length === 0) {
    return false;
  }
  const key = saveId.trim();
  if (!localBackupRestoredSaveIds.has(key)) {
    return false;
  }
  localBackupRestoredSaveIds.delete(key);
  return true;
}

function getBrowserLocalStorageSafely(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Restricted storage / private mode
  }
  return null;
}

function writeLocalPlanetsCache(
  saveId: string,
  planets: Record<string, OwnedPlanetState>,
  options?: { reason?: string; createPreMutationBackup?: boolean },
): void {
  const storage = getBrowserLocalStorageSafely();
  if (!storage) return;
  const result = writeResilientSaveWithBackup(
    storage,
    `${LOCAL_PLANETS_CACHE_PREFIX}${saveId}`,
    `${LOCAL_PLANETS_CACHE_BACKUP_PREFIX}${saveId}`,
    planets,
    {
      reason: options?.reason ?? 'planets_cache',
      createPreMutationBackup: options?.createPreMutationBackup,
    },
  );
  if (result.status === 'quota_warning' || result.status === 'save_error') {
    reportLocalSaveHealthStatus(result.status);
  }
}

function readLocalPlanetsCache(saveId: string): Record<string, OwnedPlanetState> {
  const storage = getBrowserLocalStorageSafely();
  if (!storage) return {};
  const result = loadResilientSaveWithFallback<Record<string, OwnedPlanetState>>(
    storage,
    `${LOCAL_PLANETS_CACHE_PREFIX}${saveId}`,
    `${LOCAL_PLANETS_CACHE_BACKUP_PREFIX}${saveId}`,
  );
  if (result.source === 'backup' && result.payload) {
    markLocalBackupRestoredNotice(saveId);
  }
  return result.payload && typeof result.payload === 'object' ? result.payload : {};
}

function writeLocalSaveCache(
  save: GameSave,
  options?: { reason?: string; createPreMutationBackup?: boolean },
): void {
  const storage = getBrowserLocalStorageSafely();
  if (!storage) return;
  const { ownedPlanets, ...rest } = save;
  const writeResult = writeResilientSaveWithBackup(
    storage,
    `${LOCAL_CACHE_PREFIX}${save.id}`,
    `${LOCAL_CACHE_BACKUP_PREFIX}${save.id}`,
    {
      ...rest,
      schemaVersion: sanitizeSchemaVersion(rest.schemaVersion),
    },
    {
      reason: options?.reason ?? 'autosave',
      createPreMutationBackup: options?.createPreMutationBackup,
    },
  );
  reportLocalSaveHealthStatus(writeResult.status);
  if (ownedPlanets) {
    writeLocalPlanetsCache(save.id, ownedPlanets, options);
  }
}

function readLocalSaveCache(saveId: string): GameSave | null {
  const storage = getBrowserLocalStorageSafely();
  if (!storage) return null;
  const result = loadResilientSaveWithFallback<GameSave>(
    storage,
    `${LOCAL_CACHE_PREFIX}${saveId}`,
    `${LOCAL_CACHE_BACKUP_PREFIX}${saveId}`,
  );
  if (result.source === 'backup' && result.payload) {
    markLocalBackupRestoredNotice(saveId);
    return result.payload;
  }
  if (result.source === 'primary' && result.payload) {
    if (currentLocalSaveHealthStatus === 'idle') {
      reportLocalSaveHealthStatus('saved_local');
    }
    return result.payload;
  }
  if (result.status === 'save_error') {
    reportLocalSaveHealthStatus('save_error');
  }
  return null;
}

async function withFirestoreRetry<T>(
  operation: () => Promise<T>,
): Promise<T> {
  if (!isFirestoreNetworkAvailable()) {
    throw new Error('HTTP error has no status (Firestore network cooldown active)');
  }
  try {
    const result = await operation();
    markFirestoreNetworkSuccess();
    return result;
  } catch (error) {
    if (isQuotaExceededError(error)) {
      markFirestoreQuotaExceeded();
    } else if (isTransientNetworkError(error)) {
      markFirestoreNetworkFailure();
    }
    throw error;
  }
}

function assertValidId(id: string, label: string): string {
  if (!id || id.length > 128 || !VALID_ID_REGEX.test(id)) {
    throw new Error(`${label} must match ^[a-zA-Z0-9_\\-]+$ and be 1..128 characters.`);
  }
  return id;
}

function sanitizeId(rawId: unknown, fallbackPrefix: string): string {
  if (typeof rawId === 'string') {
    const cleaned = rawId.trim().replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
    if (cleaned.length > 0 && VALID_ID_REGEX.test(cleaned)) {
      return cleaned;
    }
  }
  return `${fallbackPrefix}_${Date.now()}`;
}

function safeInt(value: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, num));
}

function safeNonEmptyString(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value === 'string') {
    const trimmed = value.trim().slice(0, maxLen);
    if (trimmed.length > 0) return trimmed;
  }
  return fallback.slice(0, maxLen);
}

const VALID_STAGES = new Set(['nebula', 'molten', 'primordial', 'living', 'civilized', 'ascended']);
const VALID_RARITIES = new Set(['common', 'rare', 'epic', 'legendary', 'mythic']);

export function sanitizeHero(hero: Hero, index = 0): Hero {
  const rawSeed = resolveSeedId(hero.seedId || 'magic');
  const rawRarity = VALID_RARITIES.has(hero.rarity) ? hero.rarity : 'common';
  const normalizedClass = safeNonEmptyString(hero.heroClass, 'محافظ', 80);
  const maxLevel = safeInt(hero.maxLevel, 10, 1, 100);
  const level = safeInt(hero.level, 1, 1, maxLevel);

  const rawRaceInput = typeof hero.race === 'string' ? hero.race.trim() : '';
  const rawRaceIdInput = typeof hero.raceId === 'string' ? hero.raceId.trim() : '';
  const hasRawNumericRaceLabel = /^race[\s_-]*\d+$/i.test(rawRaceInput);
  const resolvedRaceProfile =
    rawRaceIdInput.length > 0 || hasRawNumericRaceLabel
      ? resolveHeroDisplayRaceProfile(hero)
      : null;
  const resolvedRaceLabel =
    resolvedRaceProfile &&
    resolvedRaceProfile.isCanonical &&
    (rawRaceInput.length === 0 || hasRawNumericRaceLabel || rawRaceInput === 'انسان')
      ? resolvedRaceProfile.persianName
      : safeNonEmptyString(hero.race, getSeedPrimaryRace(rawSeed), 80);

  const cleanTrainingRanks: Record<string, number> = {};
  if (
    hero.trainingSkillRanks &&
    typeof hero.trainingSkillRanks === 'object' &&
    !Array.isArray(hero.trainingSkillRanks)
  ) {
    for (const [key, rawRank] of Object.entries(hero.trainingSkillRanks)) {
      const sanitizedKey = typeof key === 'string' ? key.trim().slice(0, 64) : '';
      if (
        sanitizedKey.length > 0 &&
        typeof rawRank === 'number' &&
        Number.isFinite(rawRank) &&
        !Number.isNaN(rawRank) &&
        rawRank >= 0
      ) {
        cleanTrainingRanks[sanitizedKey] = Math.floor(rawRank);
      }
    }
  }

  const sanitized: Hero = {
    id: sanitizeId(hero.id, `hero_${index}`),
    name: safeNonEmptyString(hero.name, 'قهرمان بی‌نام', 80),
    title: safeNonEmptyString(hero.title, 'نگهبان سیاره', 100),
    race: resolvedRaceLabel,
    heroClass: normalizedClass,
    role: resolveHeroRole(normalizedClass, hero.role),
    level,
    maxLevel,
    xp: safeInt(hero.xp, 0, 0, 100000),
    power: safeInt(hero.power, 10, 0),
    age: safeInt(hero.age, 20, 0, 500),
    ability: safeNonEmptyString(hero.ability, getDefaultHeroAbility(rawSeed), 140),
    rarity: rawRarity,
    seedId: rawSeed,
    knowledgeLevelAtCreation: safeInt(hero.knowledgeLevelAtCreation, 1, 1),
    trainingSkillRanks: cleanTrainingRanks,
    createdAt: safeNonEmptyString(hero.createdAt, new Date().toISOString(), 64),
  };

  if (rawRaceIdInput.length > 0) {
    sanitized.raceId = rawRaceIdInput.slice(0, 64);
  } else if (hasRawNumericRaceLabel && resolvedRaceProfile?.isCanonical) {
    sanitized.raceId = resolvedRaceProfile.raceId;
  }

  if (
    typeof hero.upgradeEndsAt === 'number' &&
    Number.isFinite(hero.upgradeEndsAt) &&
    hero.upgradeEndsAt > 0
  ) {
    sanitized.upgradeEndsAt = Math.round(hero.upgradeEndsAt);
    sanitized.upgradeStartedAt =
      typeof hero.upgradeStartedAt === 'number' &&
      Number.isFinite(hero.upgradeStartedAt) &&
      hero.upgradeStartedAt > 0
        ? Math.round(hero.upgradeStartedAt)
        : Math.max(0, sanitized.upgradeEndsAt - 60000);
  }

  if (Array.isArray(hero.unlockedSkills)) {
    const cleanSkills = Array.from(
      new Set(
        hero.unlockedSkills
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 64)),
      ),
    ).slice(0, 40);
    if (cleanSkills.length > 0) {
      sanitized.unlockedSkills = cleanSkills;
    }
  }

  if (typeof hero.backstory === 'string' && hero.backstory.trim().length > 0) {
    sanitized.backstory = hero.backstory.trim().slice(0, 900);
  }

  if (
    typeof hero.eraAtCreation === 'number' &&
    Number.isFinite(hero.eraAtCreation) &&
    hero.eraAtCreation >= 1
  ) {
    sanitized.eraAtCreation = Math.round(hero.eraAtCreation);
  }

  return sanitized;
}

const VALID_VILLAGE_BUILDING_KINDS: ReadonlySet<VillageBuildingKind> = new Set([
  'house',
  'barracks',
  'lab',
  'farm',
  'water_mill',
]);

function sanitizeVillagePlots(rawPlots: unknown): VillagePlotState[] {
  if (!Array.isArray(rawPlots)) return [];
  const seenPlotIds = new Set<string>();
  const result: VillagePlotState[] = [];

  for (const item of rawPlots) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<VillagePlotState>;
    const plotId = sanitizeId(raw.plotId, 'plot');
    if (seenPlotIds.has(plotId)) continue;
    if (!raw.kind || !VALID_VILLAGE_BUILDING_KINDS.has(raw.kind)) continue;
    seenPlotIds.add(plotId);
    result.push({
      plotId,
      kind: raw.kind,
      builtAt: safeNonEmptyString(raw.builtAt, new Date().toISOString(), 64),
    });
    if (result.length >= 200) break;
  }

  return result;
}

function sanitizeNativeCityStatuses(
  rawStatuses: unknown,
  fallbackStatuses?: unknown,
): Record<string, NativeCityRelationStatus> {
  return mergeNativeCityStatuses(rawStatuses, fallbackStatuses);
}

function sanitizeNativeRaceSoldiers(rawCounts: unknown): Record<string, number> {
  if (!rawCounts || typeof rawCounts !== 'object' || Array.isArray(rawCounts)) {
    return {};
  }
  const result: Record<string, number> = {};
  const entries = Object.entries(rawCounts as Record<string, unknown>);
  for (const [key, value] of entries) {
    if (Object.keys(result).length >= 24) break;
    const cleanKey = key.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!cleanKey) continue;
    const safeCount = safeInt(value, 0, 0, 200);
    if (safeCount > 0) {
      result[cleanKey] = safeCount;
    }
  }
  return result;
}

function sanitizeComprehendedDaos(rawDaos: unknown): Record<string, number> {
  if (!rawDaos || typeof rawDaos !== 'object' || Array.isArray(rawDaos)) {
    return {};
  }
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(rawDaos as Record<string, unknown>)) {
    const cleanKey = key.trim();
    if (!DAO_LAW_MAP.has(cleanKey)) continue;
    const safePct = safeInt(value, 0, 0, 100);
    if (safePct > 0) {
      result[cleanKey] = safePct;
    }
  }
  return result;
}

function sanitizeClearedDungeons(rawDungeons: unknown): string[] {
  if (!Array.isArray(rawDungeons)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of rawDungeons) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
    if (result.length >= 50) break;
  }
  return result;
}

function sanitizeDungeonProgress(rawProgress: unknown): Record<string, number> | undefined {
  if (!rawProgress || typeof rawProgress !== 'object' || Array.isArray(rawProgress)) {
    return undefined;
  }
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(rawProgress as Record<string, unknown>)) {
    if (Object.keys(result).length >= 50) break;
    const cleanKey = key.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!cleanKey) continue;
    const floor = safeInt(value, 0, 0, 100);
    if (floor > 0) {
      result[cleanKey] = floor;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

export type PersistedDailyQuestsProgressInput = Omit<
  PersistedDailyQuestsProgress,
  'baselineClearedDungeons'
> & {
  baselineClearedDungeons?: number;
};

function sanitizeDailyQuestsProgress(
  rawProgress: unknown,
  fallbackBaselineClearedDungeons = 0,
): PersistedDailyQuestsProgress | undefined {
  return sanitizePersistedDailyQuestsProgress(rawProgress, {
    fallbackBaselineClearedDungeons,
  });
}

function sanitizeHeroRelics(rawRelics: unknown): HeroRelicItem[] {
  if (!Array.isArray(rawRelics)) return [];
  const seen = new Set<string>();
  const result: HeroRelicItem[] = [];
  for (let i = 0; i < rawRelics.length; i += 1) {
    const item = rawRelics[i];
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<HeroRelicItem>;
    const id = sanitizeId(raw.id, `relic_${i}`);
    if (seen.has(id)) continue;
    seen.add(id);
    result.push({
      id,
      name: safeNonEmptyString(raw.name, 'آیتم باستانی', 80),
      icon: safeNonEmptyString(raw.icon, '🗝️', 16),
      powerBonus: safeInt(raw.powerBonus, 10, 1, 500),
      description: safeNonEmptyString(raw.description, 'افزایش قدرت تیم قهرمانان', 220),
      dungeonId: sanitizeId(raw.dungeonId, 'dungeon'),
      acquiredAt: safeNonEmptyString(raw.acquiredAt, new Date().toISOString(), 64),
    });
    if (result.length >= 50) break;
  }
  return result;
}

function sanitizeTamedBeasts(rawBeasts: unknown): TamedBeastItem[] {
  if (!Array.isArray(rawBeasts)) return [];
  const seenKeys = new Set<string>();
  const result: TamedBeastItem[] = [];
  for (let i = 0; i < rawBeasts.length; i += 1) {
    const item = rawBeasts[i];
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<TamedBeastItem>;
    const beastKey = sanitizeId(raw.beastKey || raw.id, `beast_${i}`);
    if (seenKeys.has(beastKey)) continue;
    seenKeys.add(beastKey);
    result.push({
      id: sanitizeId(raw.id, `tame_${beastKey}`),
      beastKey,
      planetId: sanitizeId(raw.planetId, HOME_PLANET_ID),
      kind: safeNonEmptyString(raw.kind, 'wolf', 32),
      name: safeNonEmptyString(raw.name, 'همراه وحشی', 80),
      emoji: safeNonEmptyString(raw.emoji, '🐾', 16),
      powerBonus: safeInt(raw.powerBonus, 10, 1, 500),
      heroId: sanitizeId(raw.heroId, `hero_${i}`),
      heroName: safeNonEmptyString(raw.heroName, 'قهرمان', 80),
      tamedAt: safeNonEmptyString(raw.tamedAt, new Date().toISOString(), 64),
    });
    if (result.length >= 50) break;
  }
  return result;
}

function sanitizeColony(colony: Colony): Colony {
  const validId = colony.id === 'mars' || colony.id === 'venus' ? colony.id : 'moon';
  return {
    id: validId,
    name: safeNonEmptyString(colony.name, validId, 64),
    energyRateBonus: safeInt(colony.energyRateBonus, 0, 0, 1000),
    populationRateBonus: safeInt(colony.populationRateBonus, 0, 0, 1000),
    colonizedAt: safeNonEmptyString(colony.colonizedAt, new Date().toISOString(), 64),
  };
}

const VALID_HISTORY_CATEGORIES: ReadonlySet<HistoryCategory> = new Set([
  'hero_birth',
  'hero_death',
  'colonization',
  'crisis',
  'famine',
]);

function sanitizeHistoryEntry(entry: HistoryEntry, index: number): HistoryEntry {
  const rawCategory = VALID_HISTORY_CATEGORIES.has(entry.category) ? entry.category : 'crisis';

  return {
    id: sanitizeId(entry.id, `hist_${index}`),
    year: safeInt(entry.year, 1, 1),
    category: rawCategory,
    title: safeNonEmptyString(entry.title, 'رویداد تاریخی', 120),
    message: safeNonEmptyString(entry.message, 'ثبت در تاریخچه تمدن', 360),
    isMajor: Boolean(entry.isMajor),
    createdAt: safeNonEmptyString(entry.createdAt, new Date().toISOString(), 64),
  };
}

const VALID_ACTIVITY_LOG_KINDS: ReadonlySet<ActivityLogKind> = new Set([
  'card',
  'resource',
  'build',
  'battle',
  'quest',
  'level_up',
]);

function sanitizeClearedHellLayers(rawLayers: unknown): number[] {
  if (!Array.isArray(rawLayers)) return [];
  const unique = new Set<number>();
  for (const item of rawLayers) {
    if (typeof item === 'number' && Number.isFinite(item)) {
      const n = Math.round(item);
      if (n >= 1 && n <= 8) unique.add(n);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

function sanitizeSignedDelta(val: unknown): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  const rounded = Math.round(val);
  if (rounded === 0) return undefined;
  return Math.max(-1_000_000, Math.min(1_000_000, rounded));
}

function sanitizeActivityLogs(rawLogs: unknown): ActivityLogEntry[] {
  if (!Array.isArray(rawLogs)) return [];
  const result: ActivityLogEntry[] = [];

  for (let i = 0; i < rawLogs.length; i += 1) {
    const item = rawLogs[i];
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<ActivityLogEntry>;
    const kind =
      raw.kind && VALID_ACTIVITY_LOG_KINDS.has(raw.kind) ? raw.kind : 'resource';

    const sanitizedDeltas: Partial<PlanetResources> = {};
    if (raw.resourceDeltas && typeof raw.resourceDeltas === 'object') {
      const e = sanitizeSignedDelta(raw.resourceDeltas.energy);
      const p = sanitizeSignedDelta(raw.resourceDeltas.population);
      const pw = sanitizeSignedDelta(raw.resourceDeltas.power);
      const w = sanitizeSignedDelta(raw.resourceDeltas.wisdom);
      if (e !== undefined) sanitizedDeltas.energy = e;
      if (p !== undefined) sanitizedDeltas.population = p;
      if (pw !== undefined) sanitizedDeltas.power = pw;
      if (w !== undefined) sanitizedDeltas.wisdom = w;
    }

    const entry: ActivityLogEntry = {
      id: sanitizeId(raw.id, `log_${i}`),
      kind,
      title: safeNonEmptyString(raw.title, 'رویداد سیاره', 120),
      year: safeInt(raw.year, 1, 1),
      createdAt: safeNonEmptyString(raw.createdAt, new Date().toISOString(), 64),
    };

    if (typeof raw.detail === 'string' && raw.detail.trim().length > 0) {
      entry.detail = raw.detail.trim().slice(0, 260);
    }
    const xpDelta = sanitizeSignedDelta(raw.xpDelta);
    const goldDelta = sanitizeSignedDelta(raw.goldDelta);
    const diamondDelta = sanitizeSignedDelta(raw.diamondDelta);
    if (xpDelta !== undefined) entry.xpDelta = xpDelta;
    if (goldDelta !== undefined) entry.goldDelta = goldDelta;
    if (diamondDelta !== undefined) entry.diamondDelta = diamondDelta;
    if (Object.keys(sanitizedDeltas).length > 0) {
      entry.resourceDeltas = sanitizedDeltas;
    }

    result.push(entry);
    if (result.length >= MAX_ACTIVITY_LOGS_PER_SAVE) break;
  }

  return result;
}

function sanitizePlanet(planet: PlanetState): PlanetState {
  const resolvedSeed = resolveSeedId(planet.seedId || 'magic');
  const rawStage = VALID_STAGES.has(planet.stage) ? planet.stage : 'nebula';
  const resolvedSelectedSeed =
    planet.selectedSeedId === 'random' ? 'random' : resolveSeedId(planet.selectedSeedId || resolvedSeed);

  return {
    id: sanitizeId(planet.id, 'planet'),
    name: safeNonEmptyString(planet.name, 'سیاره بی‌نام', 80),
    race: safeNonEmptyString(planet.race, getSeedPrimaryRace(resolvedSeed), 80),
    seedId: resolvedSeed,
    selectedSeedId: resolvedSelectedSeed,
    stage: rawStage,
    level: safeInt(planet.level, 1, 1),
    knowledgeLevel: safeInt(planet.knowledgeLevel, 1, 1),
    era: safeInt(planet.era, 1, 1),
    year: safeInt(planet.year, 1, 1),
    stability: safeInt(planet.stability, 100, 0, 100),
    resources: {
      energy: safeInt(planet.resources?.energy, 0, 0),
      population: safeInt(planet.resources?.population, 0, 0),
      power: safeInt(planet.resources?.power, 0, 0),
      wisdom: safeInt(planet.resources?.wisdom, 0, 0),
    },
    resourceCaps: {
      energy: safeInt(planet.resourceCaps?.energy, 5000, 5000),
      population: safeInt(planet.resourceCaps?.population, 5000, 5000),
      power: safeInt(planet.resourceCaps?.power, 5000, 5000),
      wisdom: safeInt(planet.resourceCaps?.wisdom, 25000, 25000),
    },
    generationRates: {
      energy: safeInt(planet.generationRates?.energy, 0, 0),
      population: safeInt(planet.generationRates?.population, 0, 0),
      power: safeInt(planet.generationRates?.power, 0, 0),
      wisdom: safeInt(planet.generationRates?.wisdom, 0, 0),
    },
  };
}

function sanitizeOwnedPlanet(
  raw: Partial<OwnedPlanetState>,
  saveId: string,
  ownerId: string,
): OwnedPlanetState {
  const planetId = sanitizeId(raw.id, HOME_PLANET_ID);
  const resolvedSeed = resolveSeedId(raw.seedId || 'magic');
  const node = getGalaxyPlanetById(planetId);
  const nowIso = new Date().toISOString();

  return {
    id: planetId,
    ownerId,
    saveId,
    name: safeNonEmptyString(raw.name, node?.name ?? 'سیاره بی‌نام', 80),
    race: safeNonEmptyString(
      raw.race,
      node?.enemy.race ?? getSeedPrimaryRace(resolvedSeed),
      80,
    ),
    seedId: resolvedSeed,
    isHome: planetId === HOME_PLANET_ID || Boolean(raw.isHome),
    level: safeInt(raw.level, 1, 1),
    knowledgeLevel: safeInt(raw.knowledgeLevel, 1, 1),
    era: safeInt(raw.era, 1, 1),
    year: safeInt(raw.year, 1, 1),
    stability: safeInt(raw.stability, 100, 0, 100),
    resources: {
      energy: safeInt(raw.resources?.energy, 120, 0),
      population: safeInt(raw.resources?.population, 60, 0),
      power: safeInt(raw.resources?.power, 35, 0),
      wisdom: safeInt(raw.resources?.wisdom, 50, 0),
    },
    resourceCaps: {
      energy: safeInt(raw.resourceCaps?.energy, 5000, 5000),
      population: safeInt(raw.resourceCaps?.population, 5000, 5000),
      power: safeInt(raw.resourceCaps?.power, 5000, 5000),
      wisdom: safeInt(raw.resourceCaps?.wisdom, 25000, 25000),
    },
    generationRates: {
      energy: safeInt(raw.generationRates?.energy, 4, 0),
      population: safeInt(raw.generationRates?.population, 2, 0),
      power: safeInt(raw.generationRates?.power, 1, 0),
      wisdom: safeInt(raw.generationRates?.wisdom, 2, 0),
    },
    villageSoldiers: safeInt(raw.villageSoldiers, 0, 0, 50),
    houseUpgradeLevel: safeInt(raw.houseUpgradeLevel, 1, 1, 50),
    villagePlots: sanitizeVillagePlots(raw.villagePlots),
    ...(Array.isArray(raw.builtProfessionWorkplaces)
      ? { builtProfessionWorkplaces: sanitizeBuiltProfessionWorkplaces(raw.builtProfessionWorkplaces) }
      : {}),
    citiesStatus: sanitizeNativeCityStatuses(raw.citiesStatus),
    nativeRaceSoldiers: sanitizeNativeRaceSoldiers(raw.nativeRaceSoldiers),
    colonizedAt: safeNonEmptyString(raw.colonizedAt, nowIso, 64),
    updatedAt: safeNonEmptyString(raw.updatedAt, nowIso, 64),
  };
}

export function buildHomeOwnedPlanet(save: GameSave): OwnedPlanetState {
  const sanitizedPlanet = sanitizePlanet(save.planet);
  const mergedCityStatuses = sanitizeNativeCityStatuses(
    save.citiesStatus,
    save.nativeCityStatuses,
  );
  const existingHome = save.ownedPlanets?.[HOME_PLANET_ID];

  return {
    id: HOME_PLANET_ID,
    ownerId: save.ownerId,
    saveId: save.id,
    name: sanitizedPlanet.name,
    race: sanitizedPlanet.race,
    seedId: sanitizedPlanet.seedId,
    isHome: true,
    level: sanitizedPlanet.level,
    knowledgeLevel: sanitizedPlanet.knowledgeLevel,
    era: sanitizedPlanet.era,
    year: sanitizedPlanet.year,
    stability: sanitizedPlanet.stability,
    resources: sanitizedPlanet.resources,
    resourceCaps: sanitizedPlanet.resourceCaps,
    generationRates: sanitizedPlanet.generationRates,
    villageSoldiers: safeInt(save.villageSoldiers, existingHome?.villageSoldiers ?? 0, 0, 50),
    houseUpgradeLevel: safeInt(
      save.houseUpgradeLevel,
      existingHome?.houseUpgradeLevel ?? 1,
      1,
      50,
    ),
    villagePlots: sanitizeVillagePlots(save.villagePlots ?? existingHome?.villagePlots),
    citiesStatus: mergedCityStatuses,
    nativeRaceSoldiers: sanitizeNativeRaceSoldiers(
      save.nativeRaceSoldiers ?? existingHome?.nativeRaceSoldiers,
    ),
    ...(Array.isArray(save.builtProfessionWorkplaces)
      ? {
          builtProfessionWorkplaces: sanitizeBuiltProfessionWorkplaces(
            save.builtProfessionWorkplaces,
          ),
        }
      : Array.isArray(existingHome?.builtProfessionWorkplaces)
        ? {
            builtProfessionWorkplaces: sanitizeBuiltProfessionWorkplaces(
              existingHome.builtProfessionWorkplaces,
            ),
          }
        : {}),
    colonizedAt: normalizeIsoTimestamp(existingHome?.colonizedAt ?? save.createdAt),
    updatedAt: new Date().toISOString(),
  };
}

export function createOwnedPlanetForWorld(
  planetId: string,
  save: Pick<GameSave, 'id' | 'ownerId' | 'planet' | 'ownedPlanets'>,
  overrideSeedId?: ConcreteSeedId,
): OwnedPlanetState {
  const node = getGalaxyPlanetById(planetId);
  const existingSeeds = new Set<string>([save.planet.seedId]);
  if (save.ownedPlanets) {
    Object.values(save.ownedPlanets).forEach((p) => {
      if (p.id !== planetId) existingSeeds.add(p.seedId);
    });
  }
  const seedId = overrideSeedId
    ? resolveSeedId(overrideSeedId)
    : resolveConqueredPlanetSeedId(planetId, existingSeeds);

  const nowIso = new Date().toISOString();
  const starterPop = Math.max(80, Math.min(450, Math.round((node?.rewards.population ?? 300) * 0.15)));
  const starterEnergy = Math.max(180, Math.min(600, Math.round((node?.rewards.energy ?? 250) * 0.45)));
  const starterPower = Math.max(40, Math.round((node?.requiredPower ?? 200) * 0.08));
  const starterWisdom = Math.max(80, Math.round((node?.requiredWisdom ?? 160) * 0.12));

  return {
    id: planetId,
    ownerId: save.ownerId,
    saveId: save.id,
    name: node?.name ?? planetId,
    race: node?.enemy.race ?? getSeedPrimaryRace(seedId),
    seedId,
    isHome: false,
    level: 1,
    knowledgeLevel: 1 + Math.floor(starterWisdom / 25),
    era: 1,
    year: save.planet.year ?? 1,
    stability: 100,
    resources: {
      energy: starterEnergy,
      population: starterPop,
      power: starterPower,
      wisdom: starterWisdom,
    },
    resourceCaps: {
      energy: 5000,
      population: 5000,
      power: 5000,
      wisdom: 25000,
    },
    generationRates: {
      energy: 5,
      population: 3,
      power: 1,
      wisdom: 3,
    },
    villageSoldiers: 0,
    houseUpgradeLevel: 1,
    villagePlots: [],
    citiesStatus: {},
    nativeRaceSoldiers: {},
    colonizedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function reconcileOwnedPlanetsForSave(
  save: GameSave,
  subcollectionPlanets?: Record<string, OwnedPlanetState>,
): Record<string, OwnedPlanetState> {
  const result: Record<string, OwnedPlanetState> = {};

  // ۱. سیاره مادری همواره با داده‌های اصلی ذخیره همگام است
  result[HOME_PLANET_ID] = buildHomeOwnedPlanet(save);

  // ۲. ادغام سیارات ذخیره‌شده در زیرمجموعه planets یا کش محلی
  const sources = [save.ownedPlanets ?? {}, subcollectionPlanets ?? {}];
  for (const src of sources) {
    for (const [key, rawPlanet] of Object.entries(src)) {
      if (!rawPlanet || key === HOME_PLANET_ID) continue;
      if (!isStandalonePlanetId(key)) continue;
      result[key] = sanitizeOwnedPlanet({ ...rawPlanet, id: key }, save.id, save.ownerId);
    }
  }

  // ۳. اطمینان از وجود رکورد اختصاصی برای تمام سیارات فتح‌شده یا استعمار‌شده
  const ownedStandaloneIds = new Set<string>();
  for (const id of sanitizeConqueredPlanets(save.conqueredPlanets)) {
    if (isStandalonePlanetId(id)) ownedStandaloneIds.add(id);
  }
  for (const colony of save.colonies ?? []) {
    if (isStandalonePlanetId(colony.id)) ownedStandaloneIds.add(colony.id);
  }

  for (const planetId of ownedStandaloneIds) {
    if (!result[planetId]) {
      result[planetId] = createOwnedPlanetForWorld(planetId, {
        ...save,
        ownedPlanets: result,
      });
    }
  }

  return result;
}

export function normalizeLoadedGameSave(
  raw: GameSave,
  subcollectionPlanets?: Record<string, OwnedPlanetState>,
): GameSave {
  const migration = migrateGameSave(raw);
  const migrated = migration.save;

  const sanitizedPlanet = sanitizePlanet(migrated.planet);
  const resolvedBattleEnergy = resolveBattleEnergyState(
    migrated.battleEnergy,
    migrated.battleEnergyUpdatedAt,
  );
  const mergedCityStatuses = sanitizeNativeCityStatuses(
    migrated.citiesStatus,
    migrated.nativeCityStatuses,
  );
  const resolvedNativeRaceSoldiers = sanitizeNativeRaceSoldiers(migrated.nativeRaceSoldiers);

  const normalizedUnlockedHellLayer = safeInt(migrated.unlockedHellLayer, 1, 1, 8);
  const normalizedCurrentHellLayer = safeInt(
    migrated.currentHellLayer,
    normalizedUnlockedHellLayer,
    1,
    normalizedUnlockedHellLayer,
  );

  const normalizedSchemaVersion = sanitizeSchemaVersion(migrated.schemaVersion);
  const normalizedSaveRevision = sanitizeSaveRevision(migrated.saveRevision);
  if (typeof migrated.id === 'string' && migrated.id.trim().length > 0) {
    recordKnownRevision(migrated.id, normalizedSaveRevision);
  }

  const sanitizedClearedDungeons = sanitizeClearedDungeons(migrated.clearedDungeons);
  const sanitizedDungeonProgress = sanitizeDungeonProgress(migrated.dungeonProgress);
  const sanitizedDailyProgress = sanitizeDailyQuestsProgress(
    migrated.dailyQuestsProgress,
    sanitizedClearedDungeons.length,
  );
  const normalizedUpdatedAt = normalizeIsoTimestamp(migrated.updatedAt);
  const normalizedCreatedAt = normalizeIsoTimestamp(migrated.createdAt, normalizedUpdatedAt);

  const { nativeCityStatuses: _legacyNativeCityStatuses, ...migratedWithoutLegacyCityAlias } =
    migrated;
  void _legacyNativeCityStatuses;

  const sanitizedIranShahr = sanitizeIranShahrGameSaveBundle(migrated.iranShahr);
  const sanitizedExtendedLocalModules = sanitizeExtendedLocalModulesBundle(
    migrated.extendedLocalModules,
    typeof migrated.id === 'string' ? migrated.id : undefined,
  );
  const sanitizedSubsystemLocalState = sanitizeSubsystemLocalState(
    migrated.subsystemLocalState,
    typeof migrated.id === 'string' ? migrated.id : undefined,
  );

  const normalizedBase: GameSave = {
    ...migratedWithoutLegacyCityAlias,
    schemaVersion: normalizedSchemaVersion,
    saveRevision: normalizedSaveRevision,
    displayName:
      typeof migrated.displayName === 'string' && migrated.displayName.trim().length > 0
        ? migrated.displayName.trim().slice(0, 60)
        : undefined,
    title:
      typeof migrated.title === 'string' && migrated.title.trim().length > 0
        ? migrated.title.trim().slice(0, 60)
        : undefined,
    clanId:
      typeof migrated.clanId === 'string' && migrated.clanId.trim().length > 0
        ? migrated.clanId.trim().slice(0, 64)
        : null,
    playerLevel:
      typeof migrated.playerLevel === 'number' && Number.isFinite(migrated.playerLevel)
        ? safeInt(migrated.playerLevel, 1, 1, 999)
        : 1,
    playerXp:
      typeof migrated.playerXp === 'number' && Number.isFinite(migrated.playerXp)
        ? safeInt(migrated.playerXp, 0, 0, 100_000_000)
        : 0,
    questPoints:
      typeof migrated.questPoints === 'number' && Number.isFinite(migrated.questPoints)
        ? safeInt(migrated.questPoints, 0, 0, 100_000_000)
        : 0,
    gold:
      typeof migrated.gold === 'number' && Number.isFinite(migrated.gold)
        ? safeInt(migrated.gold, INITIAL_GOLD, 0)
        : INITIAL_GOLD,
    diamonds:
      typeof migrated.diamonds === 'number' && Number.isFinite(migrated.diamonds)
        ? safeInt(migrated.diamonds, INITIAL_DIAMONDS, 0)
        : INITIAL_DIAMONDS,
    battleEnergy: resolvedBattleEnergy.battleEnergy,
    battleEnergyUpdatedAt: resolvedBattleEnergy.battleEnergyUpdatedAt,
    dailyQuests: sanitizeDailyQuestsState(migrated.dailyQuests, sanitizedPlanet.resources),
    ...(sanitizedDailyProgress ? { dailyQuestsProgress: sanitizedDailyProgress } : {}),
    planetUpgrades: sanitizePlanetUpgrades(migrated.planetUpgrades),
    hasSpaceship: Boolean(migrated.hasSpaceship),
    conqueredPlanets: sanitizeConqueredPlanets(migrated.conqueredPlanets),
    clearedDungeons: sanitizedClearedDungeons,
    ...(sanitizedDungeonProgress ? { dungeonProgress: sanitizedDungeonProgress } : {}),
    heroRelics: sanitizeHeroRelics(migrated.heroRelics),
    tamedBeasts: sanitizeTamedBeasts(migrated.tamedBeasts),
    tamedCompanions: sanitizeTamedCompanionRecords(migrated.tamedCompanions),
    unlockedHellLayer: normalizedUnlockedHellLayer,
    currentHellLayer: normalizedCurrentHellLayer,
    clearedHellLayers: sanitizeClearedHellLayers(migrated.clearedHellLayers),
    tutorialCompleted:
      typeof migrated.tutorialCompleted === 'boolean'
        ? migrated.tutorialCompleted
        : (migrated.totalActions ?? 0) >= 5,
    villageSoldiers: safeInt(migrated.villageSoldiers, 0, 0, 50),
    houseUpgradeLevel: safeInt(migrated.houseUpgradeLevel, 1, 1, 50),
    villagePlots: sanitizeVillagePlots(migrated.villagePlots),
    ...(Array.isArray(migrated.builtProfessionWorkplaces)
      ? { builtProfessionWorkplaces: sanitizeBuiltProfessionWorkplaces(migrated.builtProfessionWorkplaces) }
      : {}),
    citiesStatus: mergedCityStatuses,
    nativeRaceSoldiers: resolvedNativeRaceSoldiers,
    comprehendedDaos: sanitizeComprehendedDaos(migrated.comprehendedDaos),
    ...(sanitizeLivingTerraformingSaveData(migrated.terraforming)
      ? { terraforming: sanitizeLivingTerraformingSaveData(migrated.terraforming)! }
      : {}),
    ...(sanitizedIranShahr ? { iranShahr: sanitizedIranShahr } : {}),
    ...(sanitizedExtendedLocalModules ? { extendedLocalModules: sanitizedExtendedLocalModules } : {}),
    ...(sanitizedSubsystemLocalState ? { subsystemLocalState: sanitizedSubsystemLocalState } : {}),
    planet: sanitizedPlanet,
    heroes: Array.isArray(migrated.heroes)
      ? migrated.heroes.slice(0, MAX_HEROES_PER_SAVE).map(sanitizeHero)
      : [],
    colonies: Array.isArray(migrated.colonies)
      ? migrated.colonies.slice(0, MAX_COLONIES_PER_SAVE).map(sanitizeColony)
      : [],
    history: Array.isArray(migrated.history)
      ? migrated.history.slice(0, MAX_HISTORY_PER_SAVE).map(sanitizeHistoryEntry)
      : [],
    activityLogs: sanitizeActivityLogs(migrated.activityLogs),
    totalActions: safeInt(migrated.totalActions, 0, 0),
    createdAt: normalizedCreatedAt,
    updatedAt: normalizedUpdatedAt,
  };

  const reconciledPlanets = reconcileOwnedPlanetsForSave(
    normalizedBase,
    subcollectionPlanets,
  );
  const candidateActiveId =
    typeof migrated.activePlanetId === 'string' && reconciledPlanets[migrated.activePlanetId]
      ? migrated.activePlanetId
      : HOME_PLANET_ID;

  return {
    ...normalizedBase,
    activePlanetId: candidateActiveId,
    ownedPlanets: reconciledPlanets,
  };
}

export function createInitialGameSave(
  saveId: string,
  ownerId: string,
  planetName: string,
  selectedSeedId: SeedId,
  planetRace?: string,
): Omit<GameSave, 'createdAt' | 'updatedAt'> {
  const validSaveId = assertValidId(saveId, 'Save id');
  const validOwnerId = assertValidId(ownerId, 'Owner id');
  const resolvedSeed = resolveSeedId(selectedSeedId);
  const resolvedRace =
    planetRace && planetRace.trim().length > 0
      ? planetRace.trim().slice(0, 80)
      : getSeedPrimaryRace(resolvedSeed);

  const initialResources: PlanetResources = {
    energy: 50,
    population: 10,
    power: 5,
    wisdom: 10,
  };

  return {
    id: validSaveId,
    ownerId: validOwnerId,
    schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
    saveRevision: 0,
    playerLevel: 1,
    playerXp: 0,
    questPoints: 0,
    gold: INITIAL_GOLD,
    diamonds: INITIAL_DIAMONDS,
    battleEnergy: MAX_BATTLE_ENERGY,
    battleEnergyUpdatedAt: Date.now(),
    dailyQuests: createDefaultDailyQuests(undefined, initialResources),
    planetUpgrades: createEmptyPlanetUpgrades(),
    hasSpaceship: false,
    conqueredPlanets: [...DEFAULT_CONQUERED_PLANETS],
    clearedDungeons: [],
    heroRelics: [],
    tamedBeasts: [],
    tamedCompanions: [],
    unlockedHellLayer: 1,
    currentHellLayer: 1,
    clearedHellLayers: [],
    tutorialCompleted: false,
    progressiveUnlockTier: 0,
    villageSoldiers: 0,
    houseUpgradeLevel: 1,
    villagePlots: [],
    citiesStatus: {},
    nativeRaceSoldiers: {},
    comprehendedDaos: {},
    planet: {
      id: `planet_${validSaveId}`,
      name: planetName.trim().slice(0, 80) || 'سیاره بی‌نام',
      race: resolvedRace,
      seedId: resolvedSeed,
      selectedSeedId,
      stage: 'nebula',
      level: 1,
      knowledgeLevel: 1,
      era: 1,
      year: 1,
      stability: 100,
      resources: initialResources,
      resourceCaps: {
        energy: 5000,
        population: 5000,
        power: 5000,
        wisdom: 25000,
      },
      generationRates: {
        energy: 2,
        population: 1,
        power: 0,
        wisdom: 1,
      },
    },
    heroes: [],
    colonies: [],
    history: [],
    activityLogs: [],
    totalActions: 0,
  };
}

export function buildSanitizedSaveBundle(
  saveData: Omit<GameSave, 'createdAt' | 'updatedAt'> & {
    createdAt?: unknown;
    updatedAt?: unknown;
  },
  options?: {
    skipLocalIranShahrCollect?: boolean;
    skipLocalExtendedModulesCollect?: boolean;
    skipLocalSubsystemCollect?: boolean;
  },
): {
  saveId: string;
  ownerId: string;
  fullPayload: Omit<GameSave, 'ownedPlanets'>;
  fullSaveWithPlanets: GameSave;
} {
  const saveId = assertValidId(saveData.id, 'Save id');
  const ownerId = assertValidId(saveData.ownerId, 'Owner id');

  const sanitizedPlanet = sanitizePlanet(saveData.planet);
  const sanitizedHeroes = Array.isArray(saveData.heroes)
    ? saveData.heroes.slice(0, MAX_HEROES_PER_SAVE).map(sanitizeHero)
    : [];
  const sanitizedColonies = Array.isArray(saveData.colonies)
    ? saveData.colonies.slice(0, MAX_COLONIES_PER_SAVE).map(sanitizeColony)
    : [];
  const sanitizedHistory = Array.isArray(saveData.history)
    ? saveData.history.slice(0, MAX_HISTORY_PER_SAVE).map(sanitizeHistoryEntry)
    : [];
  const totalActions = safeInt(saveData.totalActions, 0, 0);
  const playerLevel =
    typeof saveData.playerLevel === 'number' && Number.isFinite(saveData.playerLevel)
      ? safeInt(saveData.playerLevel, 1, 1, 999)
      : 1;
  const playerXp =
    typeof saveData.playerXp === 'number' && Number.isFinite(saveData.playerXp)
      ? safeInt(saveData.playerXp, 0, 0, 100_000_000)
      : 0;
  const questPoints =
    typeof saveData.questPoints === 'number' && Number.isFinite(saveData.questPoints)
      ? safeInt(saveData.questPoints, 0, 0, 100_000_000)
      : 0;
  const gold =
    typeof saveData.gold === 'number' && Number.isFinite(saveData.gold)
      ? safeInt(saveData.gold, INITIAL_GOLD, 0)
      : INITIAL_GOLD;
  const diamonds =
    typeof saveData.diamonds === 'number' && Number.isFinite(saveData.diamonds)
      ? safeInt(saveData.diamonds, INITIAL_DIAMONDS, 0)
      : INITIAL_DIAMONDS;
  const resolvedBattleEnergy = resolveBattleEnergyState(
    saveData.battleEnergy,
    saveData.battleEnergyUpdatedAt,
  );
  const dailyQuests = sanitizeDailyQuestsState(
    saveData.dailyQuests,
    sanitizedPlanet.resources,
  );

  const planetUpgrades = sanitizePlanetUpgrades(saveData.planetUpgrades);
  const hasSpaceship = Boolean(saveData.hasSpaceship);
  const conqueredPlanets = sanitizeConqueredPlanets(saveData.conqueredPlanets);
  const clearedDungeons = sanitizeClearedDungeons(saveData.clearedDungeons);
  const dungeonProgress = sanitizeDungeonProgress(saveData.dungeonProgress);
  const dailyQuestsProgress = sanitizeDailyQuestsProgress(
    saveData.dailyQuestsProgress,
    clearedDungeons.length,
  );
  const heroRelics = sanitizeHeroRelics(saveData.heroRelics);
  const tamedBeasts = sanitizeTamedBeasts(saveData.tamedBeasts);
  const tamedCompanions = sanitizeTamedCompanionRecords(saveData.tamedCompanions);
  const unlockedHellLayer = safeInt(saveData.unlockedHellLayer, 1, 1, 8);
  const currentHellLayer = safeInt(
    saveData.currentHellLayer,
    unlockedHellLayer,
    1,
    unlockedHellLayer,
  );
  const clearedHellLayers = sanitizeClearedHellLayers(saveData.clearedHellLayers);
  const tutorialCompleted = Boolean(saveData.tutorialCompleted);
  const progressiveUnlockTier =
    typeof saveData.progressiveUnlockTier === 'number' &&
    Number.isFinite(saveData.progressiveUnlockTier)
      ? safeInt(saveData.progressiveUnlockTier, 0, 0, 5)
      : undefined;
  const villageSoldiers = safeInt(saveData.villageSoldiers, 0, 0, 50);
  const houseUpgradeLevel = safeInt(saveData.houseUpgradeLevel, 1, 1, 50);
  const villagePlots = sanitizeVillagePlots(saveData.villagePlots);
  const citiesStatus = sanitizeNativeCityStatuses(
    saveData.citiesStatus,
    saveData.nativeCityStatuses,
  );
  const nativeRaceSoldiers = sanitizeNativeRaceSoldiers(saveData.nativeRaceSoldiers);
  const comprehendedDaos = sanitizeComprehendedDaos(saveData.comprehendedDaos);
  const sanitizedActivityLogs = sanitizeActivityLogs(saveData.activityLogs);

  const nowIso = new Date().toISOString();
  const createdAtIso = normalizeIsoTimestamp(saveData.createdAt, nowIso);

  const activePlanetId =
    typeof saveData.activePlanetId === 'string' && saveData.activePlanetId.trim().length > 0
      ? sanitizeId(saveData.activePlanetId, HOME_PLANET_ID)
      : HOME_PLANET_ID;

  const sanitizedDisplayName =
    typeof saveData.displayName === 'string' && saveData.displayName.trim().length > 0
      ? saveData.displayName.trim().slice(0, 60)
      : undefined;
  const sanitizedTitle =
    typeof saveData.title === 'string' && saveData.title.trim().length > 0
      ? saveData.title.trim().slice(0, 60)
      : undefined;
  const sanitizedClanId =
    typeof saveData.clanId === 'string' && saveData.clanId.trim().length > 0
      ? saveData.clanId.trim().slice(0, 64)
      : null;

  const schemaVersion = sanitizeSchemaVersion(saveData.schemaVersion);
  const saveRevision = sanitizeSaveRevision(saveData.saveRevision);
  const skipLocalExtendedCollect = Boolean(
    options?.skipLocalExtendedModulesCollect || options?.skipLocalIranShahrCollect,
  );
  const resolvedIranShahr =
    (options?.skipLocalIranShahrCollect
      ? undefined
      : collectIranShahrGameSaveBundle(saveId)) ??
    sanitizeIranShahrGameSaveBundle(saveData.iranShahr);

  const localStoredWorkplaces = skipLocalExtendedCollect
    ? null
    : loadBuiltProfessionWorkplaces(saveId, activePlanetId) ??
      loadBuiltProfessionWorkplaces(saveId, HOME_PLANET_ID) ??
      loadBuiltProfessionWorkplaces(saveId);
  const rawBuiltWorkplaces = Array.isArray(saveData.builtProfessionWorkplaces)
    ? saveData.builtProfessionWorkplaces
    : localStoredWorkplaces;
  const resolvedBuiltProfessionWorkplaces = Array.isArray(rawBuiltWorkplaces)
    ? sanitizeBuiltProfessionWorkplaces(
        localStoredWorkplaces && Array.isArray(saveData.builtProfessionWorkplaces) && saveData.builtProfessionWorkplaces.length === 0
          ? localStoredWorkplaces
          : rawBuiltWorkplaces,
      )
    : undefined;

  const resolvedExtendedLocalModules =
    (skipLocalExtendedCollect ? undefined : collectExtendedLocalModulesBundle(saveId)) ??
    sanitizeExtendedLocalModulesBundle(saveData.extendedLocalModules, saveId);

  const skipLocalSubsystems = Boolean(
    options?.skipLocalSubsystemCollect || skipLocalExtendedCollect,
  );
  const embeddedSubsystems = sanitizeSubsystemLocalState(saveData.subsystemLocalState, saveId);
  const localSubsystems = skipLocalSubsystems ? {} : collectSubsystemLocalStateForSave(saveId);
  const mergedSubsystems =
    embeddedSubsystems || Object.keys(localSubsystems).length > 0
      ? { ...(embeddedSubsystems ?? {}), ...localSubsystems }
      : undefined;
  const resolvedSubsystemLocalState = mergedSubsystems
    ? sanitizeSubsystemLocalState(mergedSubsystems, saveId)
    : undefined;

  const fullPayload: Omit<GameSave, 'ownedPlanets'> = {
    id: saveId,
    ownerId,
    schemaVersion,
    saveRevision,
    ...(sanitizedDisplayName ? { displayName: sanitizedDisplayName } : {}),
    ...(sanitizedTitle ? { title: sanitizedTitle } : {}),
    clanId: sanitizedClanId,
    activePlanetId,
    playerLevel,
    playerXp,
    questPoints,
    gold,
    diamonds,
    battleEnergy: resolvedBattleEnergy.battleEnergy,
    battleEnergyUpdatedAt: resolvedBattleEnergy.battleEnergyUpdatedAt,
    dailyQuests,
    ...(dailyQuestsProgress ? { dailyQuestsProgress } : {}),
    planetUpgrades,
    hasSpaceship,
    conqueredPlanets,
    clearedDungeons,
    ...(dungeonProgress ? { dungeonProgress } : {}),
    heroRelics,
    tamedBeasts,
    tamedCompanions,
    unlockedHellLayer,
    currentHellLayer,
    clearedHellLayers,
    tutorialCompleted,
    ...(progressiveUnlockTier !== undefined ? { progressiveUnlockTier } : {}),
    villageSoldiers,
    houseUpgradeLevel,
    villagePlots,
    ...(resolvedBuiltProfessionWorkplaces !== undefined
      ? { builtProfessionWorkplaces: resolvedBuiltProfessionWorkplaces }
      : {}),
    citiesStatus,
    nativeRaceSoldiers,
    comprehendedDaos,
    ...(sanitizeLivingTerraformingSaveData(saveData.terraforming)
      ? { terraforming: sanitizeLivingTerraformingSaveData(saveData.terraforming)! }
      : {}),
    ...(resolvedIranShahr ? { iranShahr: resolvedIranShahr } : {}),
    ...(resolvedExtendedLocalModules ? { extendedLocalModules: resolvedExtendedLocalModules } : {}),
    ...(resolvedSubsystemLocalState ? { subsystemLocalState: resolvedSubsystemLocalState } : {}),
    planet: sanitizedPlanet,
    heroes: sanitizedHeroes,
    colonies: sanitizedColonies,
    history: sanitizedHistory,
    activityLogs: sanitizedActivityLogs,
    totalActions,
    createdAt: createdAtIso,
    updatedAt: nowIso,
  };

  const reconciledPlanets = reconcileOwnedPlanetsForSave(
    { ...fullPayload, ownedPlanets: saveData.ownedPlanets },
    readLocalPlanetsCache(saveId),
  );
  const resolvedActivePlanetId = reconciledPlanets[activePlanetId]
    ? activePlanetId
    : HOME_PLANET_ID;
  const cleanFullPayload = stripUndefinedDeep({
    ...fullPayload,
    activePlanetId: resolvedActivePlanetId,
  });
  const cleanFullSaveWithPlanets = stripUndefinedDeep({
    ...cleanFullPayload,
    ownedPlanets: reconciledPlanets,
  });

  return {
    saveId,
    ownerId,
    fullPayload: cleanFullPayload,
    fullSaveWithPlanets: cleanFullSaveWithPlanets,
  };
}

function buildPublicPlanetProfile(
  save: Omit<GameSave, 'ownedPlanets'>,
): PublicPlanetProfile {
  const validOwnerId = assertValidId(save.ownerId, 'Owner id');
  const sanitizedPlanet = sanitizePlanet(save.planet);
  const heroesList = Array.isArray(save.heroes) ? save.heroes.slice(0, MAX_HEROES_PER_SAVE) : [];
  const heroesPower = safeInt(
    heroesList
      .slice()
      .sort((a, b) => (b.power || 0) - (a.power || 0))
      .slice(0, 5)
      .reduce((sum, h) => sum + Math.max(0, h.power || 0), 0),
    0,
    0,
    MAX_POWER_VALUE,
  );
  const updatedAtIso =
    typeof save.updatedAt === 'string' && save.updatedAt.trim().length > 0
      ? save.updatedAt.trim().slice(0, 100)
      : new Date().toISOString();

  return {
    uid: validOwnerId,
    saveId: `save_${validOwnerId}`,
    ownerName: safeNonEmptyString(save.displayName, 'معمار کیهانی', 60),
    planetName: safeNonEmptyString(sanitizedPlanet.name, 'سیاره بی‌نام', 160),
    race: safeNonEmptyString(
      sanitizedPlanet.race,
      getSeedPrimaryRace(sanitizedPlanet.seedId),
      160,
    ),
    seedId: sanitizedPlanet.seedId,
    era: safeInt(sanitizedPlanet.era, 1, 1),
    resources: {
      energy: safeInt(sanitizedPlanet.resources.energy, 0, 0),
      population: safeInt(sanitizedPlanet.resources.population, 0, 0),
      power: safeInt(sanitizedPlanet.resources.power, 0, 0),
      wisdom: safeInt(sanitizedPlanet.resources.wisdom, 0, 0),
    },
    heroesPower,
    heroesCount: safeInt(heroesList.length, 0, 0, MAX_HEROES_PER_SAVE),
    diamonds: safeInt(save.diamonds, INITIAL_DIAMONDS, 0),
    updatedAt: updatedAtIso,
  };
}

function sanitizePublicPlanetProfile(
  raw: Partial<PublicPlanetProfile>,
  fallbackUid: string,
): PublicPlanetProfile | null {
  const uid =
    typeof raw.uid === 'string' && VALID_ID_REGEX.test(raw.uid) ? raw.uid : fallbackUid;
  if (!uid || !VALID_ID_REGEX.test(uid)) return null;
  if (!raw.planetName || typeof raw.planetName !== 'string') return null;

  const resolvedSeed = resolveSeedId(raw.seedId || 'magic');
  return {
    uid,
    saveId:
      typeof raw.saveId === 'string' && raw.saveId.trim().length > 0
        ? raw.saveId.trim()
        : `save_${uid}`,
    ownerName: safeNonEmptyString(raw.ownerName, 'معمار کیهانی', 60),
    planetName: safeNonEmptyString(raw.planetName, 'سیاره بی‌نام', 160),
    race: safeNonEmptyString(raw.race, getSeedPrimaryRace(resolvedSeed), 160),
    seedId: resolvedSeed,
    era: safeInt(raw.era, 1, 1),
    resources: {
      energy: safeInt(raw.resources?.energy, 0, 0),
      population: safeInt(raw.resources?.population, 0, 0),
      power: safeInt(raw.resources?.power, 0, 0),
      wisdom: safeInt(raw.resources?.wisdom, 0, 0),
    },
    heroesPower: safeInt(raw.heroesPower, 0, 0, MAX_POWER_VALUE),
    heroesCount: safeInt(raw.heroesCount, 0, 0, MAX_HEROES_PER_SAVE),
    diamonds: safeInt(raw.diamonds, INITIAL_DIAMONDS, 0),
    updatedAt: safeNonEmptyString(raw.updatedAt, new Date().toISOString(), 100),
  };
}

async function syncPublicPlanetProjection(
  payload: Omit<GameSave, 'ownedPlanets'>,
  ownerId: string,
  forceReplace: boolean,
): Promise<void> {
  if (auth.currentUser?.uid !== ownerId) return;
  try {
    const publicProfile = buildPublicPlanetProfile(payload);
    const publicDocPath = `${PUBLIC_PLANETS_COLLECTION}/${ownerId}`;
    const publicFingerprint = computeSavePayloadFingerprint(publicProfile);
    if (forceReplace || getLastSyncedFingerprint(publicDocPath) !== publicFingerprint) {
      await setDoc(doc(db, PUBLIC_PLANETS_COLLECTION, ownerId), publicProfile);
      setLastSyncedFingerprint(publicDocPath, publicFingerprint);
    }
  } catch {
    // Non-fatal: failure to update public PvP projection must not disrupt the primary save
  }
}

export async function saveGameState(
  saveData: Omit<GameSave, 'createdAt' | 'updatedAt'> & {
    createdAt?: unknown;
    updatedAt?: unknown;
  },
  options?: {
    immediate?: boolean;
    replaceExisting?: boolean;
    reason?: string;
    createPreMutationBackup?: boolean;
  },
): Promise<GameSave> {
  const { saveId, ownerId, fullPayload, fullSaveWithPlanets } = buildSanitizedSaveBundle(saveData);
  const docPath = `${COLLECTION_NAME}/${saveId}`;
  const docRef = doc(db, COLLECTION_NAME, saveId);
  const shouldReplace = Boolean(options?.replaceExisting);
  const fingerprint = computeSavePayloadFingerprint(fullPayload);
  const localWriteOptions = {
    reason: options?.reason,
    createPreMutationBackup: options?.createPreMutationBackup,
  };

  if (
    !shouldReplace &&
    !isSaveDirty(saveId) &&
    getLastSyncedFingerprint(docPath) === fingerprint
  ) {
    const preservedRevision = recordKnownRevision(
      saveId,
      saveData.saveRevision,
      readLocalSaveCache(saveId)?.saveRevision,
    );
    const unchangedSave: GameSave = {
      ...fullSaveWithPlanets,
      schemaVersion: fullPayload.schemaVersion ?? CURRENT_GAME_SAVE_SCHEMA_VERSION,
      saveRevision: preservedRevision,
    };
    writeLocalSaveCache(unchangedSave, localWriteOptions);
    return unchangedSave;
  }

  const nextRevision = allocateNextSaveRevision(saveId, saveData.saveRevision);
  const targetSchemaVersion = sanitizeSchemaVersion(fullPayload.schemaVersion);
  const versionedPayload: Omit<GameSave, 'ownedPlanets'> = {
    ...fullPayload,
    schemaVersion: targetSchemaVersion,
    saveRevision: nextRevision,
  };
  const versionedSave: GameSave = {
    ...fullSaveWithPlanets,
    schemaVersion: targetSchemaVersion,
    saveRevision: nextRevision,
  };

  writeLocalSaveCache(versionedSave, localWriteOptions);

  if (auth.currentUser?.uid !== ownerId) {
    clearSaveDirty(saveId);
    return versionedSave;
  }

  markSaveDirty(saveId);

  await enqueueSaveWrite({
    docPath,
    saveId,
    fingerprint,
    bypassFingerprint: shouldReplace,
    revision: nextRevision,
    coalesceMs: DEFAULT_COALESCE_MS,
    immediate: Boolean(options?.immediate || shouldReplace),
    writeKind: 'full',
    errorLabel: 'saveGameState',
    writeFn: () =>
      writeGameSaveDocWithRecovery({
        docRef,
        saveId,
        ownerId,
        payload: versionedPayload,
        merge: !shouldReplace,
        shouldSyncPublicProjection: true,
        forcePublicProjectionReplace: shouldReplace,
      }),
  });

  return versionedSave;
}

export async function startFreshWorldSave(newSave: GameSave): Promise<GameSave> {
  const cleanFreshInput: GameSave = {
    ...newSave,
    dailyQuestsProgress: undefined,
    dungeonProgress: undefined,
    iranShahr: undefined,
    extendedLocalModules: undefined,
    subsystemLocalState: undefined,
    builtProfessionWorkplaces: undefined,
  };
  const { saveId, ownerId, fullPayload, fullSaveWithPlanets } = buildSanitizedSaveBundle(
    cleanFreshInput,
    {
      skipLocalIranShahrCollect: true,
      skipLocalExtendedModulesCollect: true,
      skipLocalSubsystemCollect: true,
    },
  );

  // پیش از پاکسازی کش و بازنویسی، آخرین نسخه محلی و ابری بررسی و +۱ می‌شود تا saveRevision اکیداً صعودی بماند
  const localPrevRev = readLocalSaveCache(saveId)?.saveRevision;
  const remotePrevRev =
    auth.currentUser?.uid === ownerId ? await fetchRemoteSaveRevision(saveId) : 0;
  const nextRevision = allocateNextSaveRevision(
    saveId,
    cleanFreshInput.saveRevision,
    localPrevRev,
    remotePrevRev,
  );

  clearSaveLocalCaches(saveId);
  deleteLastSyncedFingerprint(`${PUBLIC_PLANETS_COLLECTION}/${ownerId}`);
  recordKnownRevision(saveId, nextRevision);

  const versionedPayload: Omit<GameSave, 'ownedPlanets'> = {
    ...fullPayload,
    schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
    saveRevision: nextRevision,
  };
  const freshHomePlanet = buildHomeOwnedPlanet({
    ...fullSaveWithPlanets,
    schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
    saveRevision: nextRevision,
  });
  const finalFreshSave: GameSave = {
    ...fullSaveWithPlanets,
    schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
    saveRevision: nextRevision,
    activePlanetId: HOME_PLANET_ID,
    ownedPlanets: {
      [HOME_PLANET_ID]: freshHomePlanet,
    },
  };

  writeLocalSaveCache(finalFreshSave);

  if (auth.currentUser?.uid !== ownerId) {
    clearSaveDirty(saveId);
    return finalFreshSave;
  }

  markSaveDirty(saveId);

  if (isFirestoreWriteAvailable()) {
    // ۱. پاکسازی سیارات فتح‌شده/مستعمره‌های دنیای قبلی در زیرمجموعه planets
    try {
      const planetsColRef = collection(db, COLLECTION_NAME, saveId, PLANETS_SUBCOLLECTION);
      const planetsSnap = await withFirestoreRetry(() => getDocs(planetsColRef));
      await Promise.all(
        planetsSnap.docs.map((pDoc) =>
          withFirestoreRetry(() =>
            deleteDoc(doc(db, COLLECTION_NAME, saveId, PLANETS_SUBCOLLECTION, pDoc.id)),
          ),
        ),
      );
    } catch (error) {
      if (!isTransientNetworkError(error) && !isQuotaExceededError(error)) {
        console.error('Firestore startFreshWorldSave planets cleanup error:', {
          operationType: OperationType.DELETE,
          path: `${COLLECTION_NAME}/${saveId}/${PLANETS_SUBCOLLECTION}`,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    // ۲. پاکسازی بکاپ دستی دنیای قبلی تا در دنیای جدید یتیم نماند
    try {
      await withFirestoreRetry(() =>
        deleteDoc(doc(db, COLLECTION_NAME, saveId, BACKUPS_SUBCOLLECTION, MANUAL_BACKUP_ID)),
      );
    } catch (error) {
      if (!isTransientNetworkError(error) && !isQuotaExceededError(error)) {
        console.error('Firestore startFreshWorldSave backup cleanup error:', {
          operationType: OperationType.DELETE,
          path: `${COLLECTION_NAME}/${saveId}/${BACKUPS_SUBCOLLECTION}/${MANUAL_BACKUP_ID}`,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  // ۳ و ۴. بازنویسی کامل سند gameSaves/{saveId} با merge: false و همگام‌سازی نمای عمومی PvP از طریق صف ترتیبی
  const mainDocPath = `${COLLECTION_NAME}/${saveId}`;
  const mainDocRef = doc(db, COLLECTION_NAME, saveId);
  const mainResult = await enqueueSaveWrite({
    docPath: mainDocPath,
    saveId,
    fingerprint: computeSavePayloadFingerprint(versionedPayload),
    bypassFingerprint: true,
    revision: nextRevision,
    immediate: true,
    writeKind: 'full',
    errorLabel: 'startFreshWorldSave',
    writeFn: () =>
      writeGameSaveDocWithRecovery({
        docRef: mainDocRef,
        saveId,
        ownerId,
        payload: versionedPayload,
        merge: false,
        shouldSyncPublicProjection: true,
        forcePublicProjectionReplace: true,
      }),
  });

  if (!mainResult.synced) {
    if (
      mainResult.error &&
      !isTransientNetworkError(mainResult.error) &&
      !isQuotaExceededError(mainResult.error)
    ) {
      handleFirestoreError(mainResult.error, OperationType.WRITE, mainDocPath);
    }
    return finalFreshSave;
  }

  // ۵. ثبت سند سیاره مادری جدید در زیرمجموعه planets از طریق صف ترتیبی
  const homePath = `${COLLECTION_NAME}/${saveId}/${PLANETS_SUBCOLLECTION}/${HOME_PLANET_ID}`;
  const homePlanetRef = doc(
    db,
    COLLECTION_NAME,
    saveId,
    PLANETS_SUBCOLLECTION,
    HOME_PLANET_ID,
  );
  await enqueueSaveWrite({
    docPath: homePath,
    saveId,
    fingerprint: computeSavePayloadFingerprint(freshHomePlanet),
    bypassFingerprint: true,
    immediate: true,
    writeKind: 'full',
    errorLabel: 'startFreshWorldSaveHomePlanet',
    writeFn: async () => {
      await setDoc(homePlanetRef, freshHomePlanet);
    },
  });

  return finalFreshSave;
}

export async function loadDailyQuestsProgressFromSave(
  saveId: string,
): Promise<PersistedDailyQuestsProgress | null> {
  const validSaveId = assertValidId(saveId, 'Save id');
  if (!auth.currentUser || !isFirestoreNetworkAvailable()) {
    return null;
  }

  const docPath = `${COLLECTION_NAME}/${validSaveId}`;
  const docRef = doc(db, COLLECTION_NAME, validSaveId);
  try {
    const snapshot = await withFirestoreRetry(() => getDoc(docRef));
    if (!snapshot.exists()) return null;
    const data = snapshot.data() as {
      dailyQuestsProgress?: unknown;
      clearedDungeons?: unknown;
    };
    const clearedCount = Array.isArray(data?.clearedDungeons) ? data.clearedDungeons.length : 0;
    const sanitized = sanitizeDailyQuestsProgress(data?.dailyQuestsProgress, clearedCount);
    return sanitized ?? null;
  } catch (error) {
    if (isTransientNetworkError(error) || isQuotaExceededError(error)) {
      return null;
    }
    return handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveDailyQuestsProgressToSave(params: {
  saveId: string;
  progress: PersistedDailyQuestsProgressInput;
  gold?: number;
  diamonds?: number;
}): Promise<{
  syncedToCloud: boolean;
  saveRevision?: number;
  updatedAt?: string;
  progress?: PersistedDailyQuestsProgress;
  errorMessage?: string;
}> {
  const validSaveId = assertValidId(params.saveId, 'Save id');
  const localCached = readLocalSaveCache(validSaveId);
  const fallbackBaseline = Array.isArray(localCached?.clearedDungeons)
    ? localCached.clearedDungeons.length
    : 0;
  const baseSanitized = sanitizeDailyQuestsProgress(params.progress, fallbackBaseline);
  if (!baseSanitized) {
    return { syncedToCloud: false };
  }

  // حفظ dailyCounters ثبت‌شده برای همین روز UTC در صورتی که فراخوانی‌کننده فعلی هنوز شمارنده‌ها را ارسال نکند
  const cachedProgress = sanitizeDailyQuestsProgress(
    localCached?.dailyQuestsProgress,
    fallbackBaseline,
  );
  const sanitizedProgress: PersistedDailyQuestsProgress =
    !baseSanitized.dailyCounters &&
    cachedProgress &&
    cachedProgress.dateKey === baseSanitized.dateKey &&
    cachedProgress.dailyCounters
      ? {
          ...baseSanitized,
          dailyCounters: cachedProgress.dailyCounters,
        }
      : baseSanitized;

  const updatedAt = normalizeIsoTimestamp(sanitizedProgress.updatedAt);
  const safeGold =
    typeof params.gold === 'number' && Number.isFinite(params.gold)
      ? safeInt(params.gold, 0, 0)
      : undefined;
  const safeDiamonds =
    typeof params.diamonds === 'number' && Number.isFinite(params.diamonds)
      ? safeInt(params.diamonds, 0, 0)
      : undefined;

  const nextRevision = allocateNextSaveRevision(validSaveId, localCached?.saveRevision);
  const targetSchemaVersion = sanitizeSchemaVersion(localCached?.schemaVersion);

  if (localCached) {
    writeLocalSaveCache({
      ...localCached,
      schemaVersion: targetSchemaVersion,
      saveRevision: nextRevision,
      ...(safeGold !== undefined ? { gold: safeGold } : {}),
      ...(safeDiamonds !== undefined ? { diamonds: safeDiamonds } : {}),
      dailyQuestsProgress: sanitizedProgress,
      updatedAt,
    });
  }

  markSaveDirty(validSaveId);

  if (!auth.currentUser) {
    return {
      syncedToCloud: false,
      saveRevision: nextRevision,
      updatedAt,
      progress: sanitizedProgress,
    };
  }

  const docPath = `${COLLECTION_NAME}/${validSaveId}`;
  const docRef = doc(db, COLLECTION_NAME, validSaveId);
  const payload: Record<string, unknown> = {
    schemaVersion: targetSchemaVersion,
    saveRevision: nextRevision,
    dailyQuestsProgress: sanitizedProgress,
    updatedAt,
  };
  if (safeGold !== undefined) payload.gold = safeGold;
  if (safeDiamonds !== undefined) payload.diamonds = safeDiamonds;

  const result = await enqueueSaveWrite({
    docPath,
    saveId: validSaveId,
    fingerprint: computeSavePayloadFingerprint(payload),
    bypassFingerprint: true,
    revision: nextRevision,
    immediate: true,
    writeKind: 'partial',
    errorLabel: 'saveDailyQuestsProgressToSave',
    writeFn: async () => {
      await setDoc(docRef, payload, { merge: true });
    },
  });

  if (result.synced) {
    return {
      syncedToCloud: true,
      saveRevision: nextRevision,
      updatedAt,
      progress: sanitizedProgress,
    };
  }
  if (
    result.error &&
    !isTransientNetworkError(result.error) &&
    !isQuotaExceededError(result.error)
  ) {
    return handleFirestoreError(result.error, OperationType.WRITE, docPath);
  }
  const errorMessage =
    result.availability === 'quota_exceeded' || isQuotaExceededError(result.error)
      ? QUOTA_EXCEEDED_USER_MESSAGE
      : result.availability === 'offline' || isTransientNetworkError(result.error)
        ? 'اتصال به سرور برقرار نیست؛ پیشرفت مأموریت به‌صورت محلی ذخیره شد و پس از اتصال همگام‌سازی می‌شود.'
        : undefined;
  return {
    syncedToCloud: false,
    saveRevision: nextRevision,
    updatedAt,
    progress: sanitizedProgress,
    errorMessage,
  };
}

export async function loadHeroSkillsStateFromSave(saveId: string): Promise<{
  heroes: Hero[];
  comprehendedDaos?: Record<string, number>;
  wisdom?: number;
  saveRevision?: number;
  updatedAt?: string;
} | null> {
  const validSaveId = assertValidId(saveId, 'Save id');
  if (!auth.currentUser || !isFirestoreNetworkAvailable()) {
    return null;
  }

  const docPath = `${COLLECTION_NAME}/${validSaveId}`;
  const docRef = doc(db, COLLECTION_NAME, validSaveId);
  try {
    const snap = await withFirestoreRetry(() => getDoc(docRef));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<GameSave>;
    const remoteRevision = sanitizeSaveRevision(data.saveRevision);
    if (remoteRevision > 0) {
      recordKnownRevision(validSaveId, remoteRevision);
    }
    const remoteWisdom =
      typeof data.planet?.resources?.wisdom === 'number' &&
      Number.isFinite(data.planet.resources.wisdom)
        ? safeInt(data.planet.resources.wisdom, 0, 0)
        : undefined;
    return {
      heroes: Array.isArray(data.heroes)
        ? data.heroes.slice(0, MAX_HEROES_PER_SAVE).map(sanitizeHero)
        : [],
      comprehendedDaos:
        data.comprehendedDaos && typeof data.comprehendedDaos === 'object'
          ? sanitizeComprehendedDaos(data.comprehendedDaos)
          : undefined,
      wisdom: remoteWisdom,
      saveRevision: remoteRevision > 0 ? remoteRevision : undefined,
      updatedAt:
        typeof data.updatedAt === 'string' && data.updatedAt.trim().length > 0
          ? data.updatedAt
          : undefined,
    };
  } catch (error) {
    if (isTransientNetworkError(error) || isQuotaExceededError(error)) {
      return null;
    }
    return handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function unlockHeroSkillInSave(params: {
  saveId: string;
  heroId: string;
  skillId: string;
  cost: number;
  costType: 'xp' | 'wisdom';
  fallbackHeroes: Hero[];
  currentHeroXp: number;
  currentUnlockedSkills: string[];
  availableWisdom: number;
}): Promise<{
  updatedHeroes: Hero[];
  nextHeroXp: number;
  nextUnlockedSkills: string[];
  nextWisdom?: number;
  saveRevision: number;
  updatedAt: string;
}> {
  const validSaveId = assertValidId(params.saveId, 'Save id');
  const cleanSkillId = safeNonEmptyString(params.skillId, '', 64);
  if (!cleanSkillId) {
    throw new Error('شناسه مهارت نامعتبر است.');
  }
  const safeCost = safeInt(params.cost, 0, 0, 100_000_000);
  const docPath = `${COLLECTION_NAME}/${validSaveId}`;
  const saveRef = doc(db, COLLECTION_NAME, validSaveId);

  try {
    const snap = await withFirestoreRetry(() => getDoc(saveRef));
    const existingData = snap.exists() ? (snap.data() as Partial<GameSave>) : null;
    const localCached = readLocalSaveCache(validSaveId);
    const localRev = sanitizeSaveRevision(localCached?.saveRevision);
    const remoteRev = sanitizeSaveRevision(existingData?.saveRevision);
    const remoteHeroes: Hero[] = Array.isArray(existingData?.heroes)
      ? existingData.heroes.slice(0, MAX_HEROES_PER_SAVE)
      : [];
    const fallbackHeroes = params.fallbackHeroes.slice(0, MAX_HEROES_PER_SAVE);
    const remoteHeroMap = new Map<string, Hero>(remoteHeroes.map((h) => [h.id, h]));

    // اگر نسخه محلی به‌دلیل صف تجمیعی از سرور جدیدتر است، آرایه قهرمانان فعلی را مبنا قرار بده و مهارت‌های سرور را در آن ادغام کن
    const baseHeroes: Hero[] =
      localRev > remoteRev && fallbackHeroes.length > 0
        ? fallbackHeroes.map((h) => {
            const remoteHero = remoteHeroMap.get(h.id);
            if (!remoteHero?.unlockedSkills?.length) return h;
            return {
              ...h,
              unlockedSkills: Array.from(
                new Set([...(h.unlockedSkills ?? []), ...remoteHero.unlockedSkills]),
              ),
            };
          })
        : remoteHeroes.length > 0
          ? remoteHeroes
          : fallbackHeroes;

    let resolvedNextXp =
      params.costType === 'xp'
        ? Math.max(0, params.currentHeroXp - safeCost)
        : params.currentHeroXp;
    let resolvedUnlocked = Array.from(new Set([...params.currentUnlockedSkills, cleanSkillId]));

    const updatedHeroes = baseHeroes.map((h, idx) => {
      if (h.id !== params.heroId) return sanitizeHero(h, idx);
      const heroUnlocked = Array.isArray(h.unlockedSkills)
        ? h.unlockedSkills
        : params.currentUnlockedSkills;
      const mergedUnlocked = Array.from(
        new Set([...heroUnlocked, ...params.currentUnlockedSkills, cleanSkillId]),
      );
      const nextXp =
        params.costType === 'xp'
          ? Math.max(0, (h.xp ?? params.currentHeroXp) - safeCost)
          : (h.xp ?? 0);
      resolvedNextXp = nextXp;
      resolvedUnlocked = mergedUnlocked;
      return sanitizeHero(
        {
          ...h,
          xp: nextXp,
          unlockedSkills: mergedUnlocked,
        },
        idx,
      );
    });

    const nextRevision = allocateNextSaveRevision(
      validSaveId,
      existingData?.saveRevision,
      localCached?.saveRevision,
    );

    const updatedAt = new Date().toISOString();
    const updatePayload: Record<string, unknown> = {
      schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
      saveRevision: nextRevision,
      heroes: updatedHeroes,
      updatedAt,
    };

    let nextWisdom: number | undefined;
    if (params.costType === 'wisdom') {
      const remoteWisdom =
        typeof existingData?.planet?.resources?.wisdom === 'number'
          ? existingData.planet.resources.wisdom
          : params.availableWisdom;
      nextWisdom = Math.max(0, Math.round(Math.min(remoteWisdom, params.availableWisdom) - safeCost));
      updatePayload['planet.resources.wisdom'] = nextWisdom;
    }

    const writeResult = await enqueueSaveWrite({
      docPath,
      saveId: validSaveId,
      fingerprint: computeSavePayloadFingerprint(updatePayload),
      bypassFingerprint: true,
      revision: nextRevision,
      immediate: true,
      writeKind: 'partial',
      errorLabel: 'unlockHeroSkillInSave',
      writeFn: async () => {
        await updateDoc(saveRef, updatePayload);
      },
    });

    if (!writeResult.synced) {
      if (
        writeResult.availability === 'quota_exceeded' ||
        isQuotaExceededError(writeResult.error)
      ) {
        throw new Error(QUOTA_EXCEEDED_USER_MESSAGE);
      }
      throw (
        writeResult.error ??
        new Error('ارتباط با سرور Cloud Firestore برای ثبت مهارت قهرمان برقرار نشد.')
      );
    }

    if (localCached) {
      writeLocalSaveCache({
        ...localCached,
        schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
        saveRevision: nextRevision,
        heroes: updatedHeroes,
        planet:
          nextWisdom !== undefined
            ? {
                ...localCached.planet,
                resources: {
                  ...localCached.planet.resources,
                  wisdom: nextWisdom,
                },
              }
            : localCached.planet,
        updatedAt,
      });
    }

    return {
      updatedHeroes,
      nextHeroXp: resolvedNextXp,
      nextUnlockedSkills: resolvedUnlocked,
      nextWisdom,
      saveRevision: nextRevision,
      updatedAt,
    };
  } catch (error) {
    if (isQuotaExceededError(error)) {
      throw new Error(QUOTA_EXCEEDED_USER_MESSAGE);
    }
    if (error instanceof Error && error.message === QUOTA_EXCEEDED_USER_MESSAGE) {
      throw error;
    }
    return handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function clearClanIdInGameSave(saveId: string, ownerId: string): Promise<void> {
  const validSaveId = assertValidId(saveId, 'Save id');
  const validOwnerId = assertValidId(ownerId, 'Owner id');
  const docPath = `${COLLECTION_NAME}/${validSaveId}`;
  const saveRef = doc(db, COLLECTION_NAME, validSaveId);
  const localCached = readLocalSaveCache(validSaveId);
  const remoteRev =
    auth.currentUser?.uid === validOwnerId ? await fetchRemoteSaveRevision(validSaveId) : 0;
  const nextRevision = allocateNextSaveRevision(
    validSaveId,
    localCached?.saveRevision,
    remoteRev,
  );
  const updatedAt = new Date().toISOString();

  if (localCached && localCached.ownerId === validOwnerId) {
    writeLocalSaveCache({
      ...localCached,
      clanId: null,
      schemaVersion: sanitizeSchemaVersion(localCached.schemaVersion),
      saveRevision: nextRevision,
      updatedAt,
    });
  }

  markSaveDirty(validSaveId);

  if (auth.currentUser?.uid !== validOwnerId) {
    return;
  }

  const writeResult = await enqueueSaveWrite({
    docPath,
    saveId: validSaveId,
    fingerprint: computeSavePayloadFingerprint({ clanId: null }),
    bypassFingerprint: true,
    revision: nextRevision,
    immediate: true,
    writeKind: 'partial',
    errorLabel: 'clearClanIdInGameSave',
    writeFn: async () => {
      const snap = await getDoc(saveRef);
      if (!snap.exists()) return;
      const existingRev = sanitizeSaveRevision(
        (snap.data() as { saveRevision?: unknown })?.saveRevision,
      );
      const effectiveRev = Math.max(nextRevision, existingRev + 1);
      recordKnownRevision(validSaveId, effectiveRev);
      await updateDoc(saveRef, {
        clanId: null,
        schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
        saveRevision: effectiveRev,
        updatedAt,
      });
    },
  });

  if (
    !writeResult.synced &&
    writeResult.error &&
    !isTransientNetworkError(writeResult.error) &&
    !isQuotaExceededError(writeResult.error)
  ) {
    handleFirestoreError(writeResult.error, OperationType.UPDATE, docPath);
  }
}

export async function savePlanetState(
  saveId: string,
  planetState: OwnedPlanetState,
  options?: { immediate?: boolean },
): Promise<OwnedPlanetState> {
  const validSaveId = assertValidId(saveId, 'Save id');
  const validOwnerId = assertValidId(planetState.ownerId, 'Owner id');
  const sanitized = sanitizeOwnedPlanet(planetState, validSaveId, validOwnerId);
  const updatedPlanet: OwnedPlanetState = {
    ...sanitized,
    updatedAt: new Date().toISOString(),
  };

  const cachedPlanets = readLocalPlanetsCache(validSaveId);
  cachedPlanets[updatedPlanet.id] = updatedPlanet;
  writeLocalPlanetsCache(validSaveId, cachedPlanets);

  if (auth.currentUser?.uid !== validOwnerId) {
    return updatedPlanet;
  }

  const planetDocPath = `${COLLECTION_NAME}/${validSaveId}/${PLANETS_SUBCOLLECTION}/${updatedPlanet.id}`;
  const planetDocRef = doc(db, COLLECTION_NAME, validSaveId, PLANETS_SUBCOLLECTION, updatedPlanet.id);
  const fingerprint = computeSavePayloadFingerprint(updatedPlanet);

  if (getLastSyncedFingerprint(planetDocPath) !== fingerprint) {
    markSaveDirty(validSaveId);
  }

  await enqueueSaveWrite({
    docPath: planetDocPath,
    saveId: validSaveId,
    fingerprint,
    coalesceMs: DEFAULT_COALESCE_MS,
    immediate: Boolean(options?.immediate),
    writeKind: 'full',
    errorLabel: 'savePlanetState',
    writeFn: async () => {
      if (auth.currentUser?.uid !== validOwnerId) {
        return { skipped: true };
      }
      await setDoc(planetDocRef, updatedPlanet);
    },
  });

  return updatedPlanet;
}

export async function loadSavePlanets(
  saveId: string,
  ownerId: string,
): Promise<Record<string, OwnedPlanetState>> {
  const validSaveId = assertValidId(saveId, 'Save id');
  const validOwnerId = assertValidId(ownerId, 'Owner id');
  const localCached = readLocalPlanetsCache(validSaveId);

  if (!auth.currentUser || auth.currentUser.uid !== validOwnerId || !isFirestoreNetworkAvailable()) {
    return localCached;
  }

  const subColPath = `${COLLECTION_NAME}/${validSaveId}/${PLANETS_SUBCOLLECTION}`;
  try {
    const subColRef = collection(db, COLLECTION_NAME, validSaveId, PLANETS_SUBCOLLECTION);
    const snapshot = await withFirestoreRetry(() => getDocs(subColRef));
    const mergedMap: Record<string, OwnedPlanetState> = { ...localCached };
    for (const docSnap of snapshot.docs) {
      const data = docSnap.data() as Partial<OwnedPlanetState>;
      const planetId = docSnap.id;
      const sanitizedRemote = sanitizeOwnedPlanet(
        { ...data, id: planetId },
        validSaveId,
        validOwnerId,
      );
      const planetDocPath = `${COLLECTION_NAME}/${validSaveId}/${PLANETS_SUBCOLLECTION}/${planetId}`;
      setLastSyncedFingerprint(planetDocPath, computeSavePayloadFingerprint(sanitizedRemote));

      const localEntry = localCached[planetId];
      const localTs = parseIsoTimestampMs(localEntry?.updatedAt);
      const remoteTs = parseIsoTimestampMs(sanitizedRemote.updatedAt);
      mergedMap[planetId] = localEntry && localTs > remoteTs ? localEntry : sanitizedRemote;
    }
    writeLocalPlanetsCache(validSaveId, mergedMap);
    return mergedMap;
  } catch (error) {
    if (!isTransientNetworkError(error) && !isQuotaExceededError(error)) {
      console.error('Firestore loadSavePlanets error:', {
        operationType: OperationType.LIST,
        path: subColPath,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return localCached;
  }
}

export async function syncOwnedPlanetsToSubcollection(
  saveId: string,
  planets: Record<string, OwnedPlanetState>,
): Promise<void> {
  if (!isFirestoreWriteAvailable()) return;
  const entries = Object.values(planets);
  if (entries.length === 0) return;
  await Promise.all(entries.map((planetItem) => savePlanetState(saveId, planetItem)));
}

function isLocalSaveNewerThanRemote(
  localCached: GameSave | null,
  remoteData: GameSave,
): boolean {
  if (!localCached || localCached.ownerId !== remoteData.ownerId) {
    return false;
  }
  const localRev = sanitizeSaveRevision(localCached.saveRevision);
  const remoteRev = sanitizeSaveRevision(remoteData.saveRevision);

  if (localRev > 0 && remoteRev > 0 && localRev !== remoteRev) {
    return localRev > remoteRev;
  }

  const localTs = parseIsoTimestampMs(localCached.updatedAt);
  const remoteTs = parseIsoTimestampMs(remoteData.updatedAt);
  return localTs > remoteTs + 1000;
}

export async function loadGameState(saveId: string): Promise<GameSave | null> {
  const validSaveId = assertValidId(saveId, 'Save id');
  const docPath = `${COLLECTION_NAME}/${validSaveId}`;
  const docRef = doc(db, COLLECTION_NAME, validSaveId);
  const localCached = readLocalSaveCache(validSaveId);
  const localCachedPlanets = readLocalPlanetsCache(validSaveId);
  const wasDirty = isSaveDirty(validSaveId);
  const localNeedsMigration = Boolean(
    localCached && detectGameSaveSchemaVersion(localCached) < CURRENT_GAME_SAVE_SCHEMA_VERSION,
  );

  const canQueryRemote =
    Boolean(auth.currentUser) &&
    validSaveId === `save_${auth.currentUser?.uid ?? ''}` &&
    isFirestoreNetworkAvailable();

  if (!canQueryRemote) {
    if (!localCached) return null;
    const loadedOffline = normalizeLoadedGameSave(localCached, localCachedPlanets);
    if (localNeedsMigration) {
      writeLocalSaveCache(loadedOffline);
    }
    return loadedOffline;
  }

  try {
    const snapshot = await withFirestoreRetry(() => getDoc(docRef));
    markRemoteRevisionSynced(validSaveId);
    if (!snapshot.exists()) {
      if (!localCached) return null;
      const loadedLocal = normalizeLoadedGameSave(localCached, localCachedPlanets);
      if (localNeedsMigration) {
        writeLocalSaveCache(loadedLocal);
      }
      if ((wasDirty || localNeedsMigration) && isFirestoreWriteAvailable()) {
        void saveGameState(loadedLocal, { immediate: wasDirty }).catch(() => {
          // Ignore background sync failure on initial load
        });
      }
      return loadedLocal;
    }
    const rawData = snapshot.data() as GameSave;
    const remoteNeedsMigration =
      detectGameSaveSchemaVersion(rawData) < CURRENT_GAME_SAVE_SCHEMA_VERSION;
    const subcollectionPlanets = await loadSavePlanets(validSaveId, rawData.ownerId);
    const remoteLoaded = normalizeLoadedGameSave(rawData, subcollectionPlanets);

    const localRev = sanitizeSaveRevision(localCached?.saveRevision);
    const remoteRev = sanitizeSaveRevision(rawData.saveRevision);
    recordKnownRevision(validSaveId, localRev, remoteRev);
    recordKnownSyncedRevision(remoteRev);

    // ثبت اثرانگشت نسخه سرور فقط در صورتی که سند ابری نیازی به مهاجرت v0/v1 -> v2 نداشته باشد
    if (!remoteNeedsMigration) {
      const { fullPayload: remotePayload } = buildSanitizedSaveBundle(remoteLoaded);
      setLastSyncedFingerprint(docPath, computeSavePayloadFingerprint(remotePayload));
    }

    // مقایسه دقیق‌تر: ابتدا saveRevision (اگر هر دو > 0 باشند) و در صورت تساوی یا ذخیره قدیمی، updatedAt
    const useNewerLocal = isLocalSaveNewerThanRemote(localCached, rawData);

    const loaded = useNewerLocal
      ? normalizeLoadedGameSave(localCached!, { ...subcollectionPlanets, ...localCachedPlanets })
      : remoteLoaded;

    if (loaded.iranShahr) {
      hydrateIranShahrStorageFromGameSave(validSaveId, loaded.iranShahr, {
        overwrite: !useNewerLocal,
      });
    }
    if (loaded.extendedLocalModules) {
      hydrateExtendedLocalModulesBundle(validSaveId, loaded.extendedLocalModules, {
        overwrite: !useNewerLocal,
      });
    }
    if (loaded.subsystemLocalState) {
      restoreSubsystemLocalStateForSave(validSaveId, loaded.subsystemLocalState, {
        overwrite: !useNewerLocal,
      });
    }
    if (Array.isArray(loaded.builtProfessionWorkplaces) && !useNewerLocal) {
      saveBuiltProfessionWorkplaces(
        validSaveId,
        loaded.activePlanetId ?? HOME_PLANET_ID,
        loaded.builtProfessionWorkplaces,
      );
    }
    writeLocalSaveCache(loaded);

    if (isFirestoreWriteAvailable()) {
      // اطمینان از همگام‌سازی اولیه سیارات در زیرمجموعه planets برای ذخیره‌های قدیمی‌تر
      const missingRemoteIds = Object.keys(loaded.ownedPlanets ?? {}).filter(
        (id) => !subcollectionPlanets[id],
      );
      if (missingRemoteIds.length > 0 && loaded.ownedPlanets) {
        void Promise.all(
          missingRemoteIds.map((id) =>
            savePlanetState(validSaveId, loaded.ownedPlanets![id]),
          ),
        ).catch(() => {
          // Ignore background backfill failure
        });
      }

      if (useNewerLocal || wasDirty || remoteNeedsMigration) {
        // همگام‌سازی خودکار پس‌زمینه برای نسخه محلی جدیدتر، تغییرات dirty آفلاین یا ارتقای سند ابری به v2
        void saveGameState(loaded, { immediate: useNewerLocal || wasDirty }).catch(() => {
          // Ignore background sync failure on initial load
        });
      } else if (
        rawData.battleEnergy !== loaded.battleEnergy ||
        rawData.battleEnergyUpdatedAt !== loaded.battleEnergyUpdatedAt
      ) {
        // اگر در زمان بسته بودن یا پس‌زمینه بازی، انرژی نبرد شارژ شده یا متغیر زمان ثبت نشده بود، در Firestore همگام‌سازی شود
        void saveGameState(loaded).catch(() => {
          // Ignore background sync failure on initial load
        });
      }
    }

    return loaded;
  } catch (error) {
    if (isTransientNetworkError(error) || isQuotaExceededError(error)) {
      if (!localCached) return null;
      const loadedFallback = normalizeLoadedGameSave(localCached, localCachedPlanets);
      if (loadedFallback.iranShahr) {
        hydrateIranShahrStorageFromGameSave(validSaveId, loadedFallback.iranShahr);
      }
      if (loadedFallback.extendedLocalModules) {
        hydrateExtendedLocalModulesBundle(validSaveId, loadedFallback.extendedLocalModules);
      }
      if (loadedFallback.subsystemLocalState) {
        restoreSubsystemLocalStateForSave(validSaveId, loadedFallback.subsystemLocalState, {
          overwrite: false,
        });
      }
      if (localNeedsMigration) {
        writeLocalSaveCache(loadedFallback);
      }
      return loadedFallback;
    }
    return handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function loadUserGameSaves(ownerId: string): Promise<GameSave[]> {
  const validOwnerId = assertValidId(ownerId, 'Owner id');

  try {
    const savesQuery = query(
      collection(db, COLLECTION_NAME),
      where('ownerId', '==', validOwnerId),
      limit(20),
    );
    const snapshot = await withFirestoreRetry(() => getDocs(savesQuery));
    return snapshot.docs.map((docSnap) => normalizeLoadedGameSave(docSnap.data() as GameSave));
  } catch (error) {
    if (isTransientNetworkError(error) || isQuotaExceededError(error)) {
      return [];
    }
    return handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
  }
}

export async function loadOtherPlayersPlanets(
  currentOwnerId: string,
): Promise<PublicPlanetProfile[]> {
  const swrEntry = sharedPersistentSwrCache.read<PublicPlanetProfile[]>('public_planets_top30');
  if (swrEntry?.isFresh) {
    return swrEntry.data.filter((planet) => planet.uid !== currentOwnerId);
  }

  if (!isFirestoreNetworkAvailable() || !sharedWebCircuitBreaker.canExecute()) {
    return swrEntry ? swrEntry.data.filter((planet) => planet.uid !== currentOwnerId) : [];
  }

  try {
    const allPublicPlanets = await coalesceCachedRead<PublicPlanetProfile[]>(
      'public_planets_top30',
      async () => {
        const publicPlanetsQuery = query(collection(db, PUBLIC_PLANETS_COLLECTION), limit(30));
        const snapshot = await withFirestoreRetry(() => getDocs(publicPlanetsQuery));
        const list: PublicPlanetProfile[] = [];
        for (const docSnap of snapshot.docs) {
          const data = docSnap.data() as Partial<PublicPlanetProfile>;
          const normalized = sanitizePublicPlanetProfile(data, docSnap.id);
          if (normalized) {
            list.push(normalized);
          }
        }
        sharedWebCircuitBreaker.recordSuccess();
        sharedPersistentSwrCache.write(
          'public_planets_top30',
          list,
          SCALE_100K_PERSISTENT_SWR_TTL_MS,
        );
        return list;
      },
      { ttlMs: 120_000 },
    );
    return allPublicPlanets.filter((planet) => planet.uid !== currentOwnerId);
  } catch {
    sharedWebCircuitBreaker.recordFailure();
    return swrEntry ? swrEntry.data.filter((planet) => planet.uid !== currentOwnerId) : [];
  }
}

export async function deleteGameState(saveId: string): Promise<void> {
  const validSaveId = assertValidId(saveId, 'Save id');
  const docPath = `${COLLECTION_NAME}/${validSaveId}`;

  try {
    await withFirestoreRetry(() => deleteDoc(doc(db, COLLECTION_NAME, validSaveId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export function calculateCivilizationPower(save: GameSave): number {
  const heroesPower = (save.heroes ?? []).reduce((sum, h) => sum + (h.power || 0), 0);
  const villageArmyPower = (save.villageSoldiers ?? 0) * 15;
  const nativeArmyPower = Object.values(save.nativeRaceSoldiers ?? {}).reduce(
    (sum, cnt) => sum + (cnt || 0) * 28,
    0,
  );
  const planetPowerRes = save.planet?.resources?.power ?? 0;
  const eraBonus = Math.max(1, save.planet?.era ?? 1) * 50;
  const conqueredBonus = (save.conqueredPlanets?.length ?? 0) * 80;
  return Math.min(
    MAX_POWER_VALUE,
    Math.max(
      0,
      Math.round(
        heroesPower + villageArmyPower + nativeArmyPower + planetPowerRes + eraBonus + conqueredBonus,
      ),
    ),
  );
}

export function clearSaveLocalCaches(saveId: string): void {
  const cleanSaveId = typeof saveId === 'string' ? saveId.trim() : '';
  if (!cleanSaveId) return;

  const pathPrefix = `${COLLECTION_NAME}/${cleanSaveId}`;
  clearSaveQueueForPrefix(pathPrefix);
  clearSaveDirty(cleanSaveId);

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const planetIdsToClean = new Set<string>([
        HOME_PLANET_ID,
        `planet_${cleanSaveId}`,
      ]);
      const cachedSave = readLocalSaveCache(cleanSaveId);
      if (cachedSave?.planet?.id) {
        planetIdsToClean.add(cachedSave.planet.id);
      }
      if (cachedSave?.ownedPlanets) {
        Object.entries(cachedSave.ownedPlanets).forEach(([key, p]) => {
          planetIdsToClean.add(key);
          if (p?.id) planetIdsToClean.add(p.id);
        });
      }
      const cachedPlanets = readLocalPlanetsCache(cleanSaveId);
      Object.entries(cachedPlanets).forEach(([key, p]) => {
        planetIdsToClean.add(key);
        if (p?.id) planetIdsToClean.add(p.id);
      });

      planetIdsToClean.forEach((pid) => {
        clearPersistedTerraformingState(pid);
      });

      clearIranShahrStorageForSaveId(cleanSaveId);
      clearAiBrainStorageForSave(cleanSaveId);
      clearCityHitlStorageForSave(cleanSaveId);
      clearHunterGuildStorageForSave(cleanSaveId);
      clearArchitectProposalDecisionsForSave(cleanSaveId);

      window.localStorage.removeItem(`${LOCAL_CACHE_PREFIX}${cleanSaveId}`);
      window.localStorage.removeItem(`${LOCAL_CACHE_BACKUP_PREFIX}${cleanSaveId}`);
      window.localStorage.removeItem(`${LOCAL_PLANETS_CACHE_PREFIX}${cleanSaveId}`);
      window.localStorage.removeItem(`${LOCAL_PLANETS_CACHE_BACKUP_PREFIX}${cleanSaveId}`);
      window.localStorage.removeItem(`takvin_tutorial_done_${cleanSaveId}`);
      window.localStorage.removeItem(`takvin_ftue_step_${cleanSaveId}`);
      window.localStorage.removeItem(`takvin_prog_unlock_tier_${cleanSaveId}`);
      window.localStorage.removeItem(`takvin_starter_steps_${cleanSaveId}`);
      clearSpotlightTutorialState(cleanSaveId);
      clearPanelTourState(cleanSaveId);
      clearBuiltProfessionWorkplacesStorage(cleanSaveId);
      window.localStorage.removeItem(`takvin_cemetery_ceremony_v1_${cleanSaveId}`);
      window.localStorage.removeItem(`takvin_guidance_tips_v1_${cleanSaveId}`);
      window.localStorage.removeItem(`takvin_oracle_capsule_v1_${cleanSaveId}`);
      clearDungeonSquadPrepState(cleanSaveId);

      const keysToRemove = listAllSubsystemKeysForSave(
        cleanSaveId,
        window.localStorage,
        planetIdsToClean,
      );
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    }
  } catch {
    // Ignore storage cleanup errors
  }

  // Trigger async IndexedDB/fallback cleanup scoped strictly to this saveId
  void clearTakvinIdbForSave(cleanSaveId).catch(() => {
    // Ignore async cache cleanup errors in restricted environments
  });
}

/**
 * Awaited companion to `clearSaveLocalCaches` that guarantees save-scoped
 * async IndexedDB entries are deleted before resolving.
 */
export async function clearSaveLocalCachesAsync(saveId: string): Promise<void> {
  const cleanSaveId = typeof saveId === 'string' ? saveId.trim() : '';
  if (!cleanSaveId) return;

  clearSaveLocalCaches(cleanSaveId);
  try {
    await clearTakvinIdbForSave(cleanSaveId);
  } catch {
    // Ignore async cache cleanup errors in restricted environments
  }
}

export async function resetPlayerWorld(saveId: string, ownerId: string): Promise<void> {
  const validSaveId = assertValidId(saveId, 'Save id');
  const validOwnerId = assertValidId(ownerId, 'Owner id');

  if (!auth.currentUser && validOwnerId.startsWith('local_guest_')) {
    await clearSaveLocalCachesAsync(validSaveId);
    deleteLastSyncedFingerprint(`${PUBLIC_PLANETS_COLLECTION}/${validOwnerId}`);
    return;
  }

  if (!auth.currentUser || auth.currentUser.uid !== validOwnerId) {
    throw new Error('برای بازآفرینی دنیا، ابتدا با حساب کاربری خود وارد شوید.');
  }

  if (!isFirestoreNetworkAvailable()) {
    const reachable = await testFirestoreConnection();
    if (!reachable) {
      throw new Error(
        'ارتباط با سرور Cloud Firestore برقرار نیست. برای جلوگیری از حذف ناقص داده‌ها، بازآفرینی دنیا فقط در حالت آنلاین انجام می‌شود.',
      );
    }
  }

  if (!isFirestoreWriteAvailable()) {
    throw new Error(QUOTA_EXCEEDED_USER_MESSAGE);
  }

  // ۱. پاکسازی زیرمجموعه planets بدون بلعیدن خاموش خطاها
  const planetsSubPath = `${COLLECTION_NAME}/${validSaveId}/${PLANETS_SUBCOLLECTION}`;
  try {
    const planetsColRef = collection(db, COLLECTION_NAME, validSaveId, PLANETS_SUBCOLLECTION);
    const planetsSnap = await withFirestoreRetry(() => getDocs(planetsColRef));
    for (const pDoc of planetsSnap.docs) {
      const pPath = `${planetsSubPath}/${pDoc.id}`;
      try {
        await withFirestoreRetry(() =>
          deleteDoc(doc(db, COLLECTION_NAME, validSaveId, PLANETS_SUBCOLLECTION, pDoc.id)),
        );
      } catch (error) {
        if (isQuotaExceededError(error)) {
          throw new Error(QUOTA_EXCEEDED_USER_MESSAGE);
        }
        if (isTransientNetworkError(error)) {
          throw new Error(
            'ارتباط با سرور هنگام حذف سیارات قطع شد. لطفاً با اتصال پایدار دوباره تلاش کنید.',
          );
        }
        handleFirestoreError(error, OperationType.DELETE, pPath);
      }
    }
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Cloud Firestore') || error.message.includes('ارتباط با سرور') || error.message.startsWith('{'))) {
      throw error;
    }
    if (isQuotaExceededError(error)) {
      throw new Error(QUOTA_EXCEEDED_USER_MESSAGE);
    }
    if (isTransientNetworkError(error)) {
      throw new Error(
        'ارتباط با سرور هنگام خواندن سیارات برای پاکسازی برقرار نشد. لطفاً دوباره تلاش کنید.',
      );
    }
    handleFirestoreError(error, OperationType.LIST, planetsSubPath);
  }

  // ۲. پاکسازی بکاپ دستی و نمای عمومی PvP
  try {
    await withFirestoreRetry(() =>
      deleteDoc(
        doc(db, COLLECTION_NAME, validSaveId, BACKUPS_SUBCOLLECTION, MANUAL_BACKUP_ID),
      ),
    );
  } catch (error) {
    if (!isTransientNetworkError(error) && !isQuotaExceededError(error)) {
      console.error('Firestore resetPlayerWorld backup cleanup error:', {
        operationType: OperationType.DELETE,
        path: `${COLLECTION_NAME}/${validSaveId}/${BACKUPS_SUBCOLLECTION}/${MANUAL_BACKUP_ID}`,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  try {
    await withFirestoreRetry(() =>
      deleteDoc(doc(db, PUBLIC_PLANETS_COLLECTION, validOwnerId)),
    );
  } catch (error) {
    if (!isTransientNetworkError(error) && !isQuotaExceededError(error)) {
      console.error('Firestore resetPlayerWorld publicPlanet cleanup error:', {
        operationType: OperationType.DELETE,
        path: `${PUBLIC_PLANETS_COLLECTION}/${validOwnerId}`,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // ۳. حذف سند اصلی ذخیره
  await deleteGameState(validSaveId);

  // ۴. به‌روزرسانی پروفایل کاربر برای صفر کردن اطلاعات سیاره قبلی و همگام‌سازی عضویت کلن
  const userDocRef = doc(db, USERS_COLLECTION, validOwnerId);
  let activeClanId: string | null = null;
  try {
    const snap = await withFirestoreRetry(() => getDoc(userDocRef));
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      if (typeof existing.clanId === 'string' && existing.clanId.trim().length > 0) {
        activeClanId = existing.clanId.trim();
      }
      await withFirestoreRetry(() =>
        setDoc(userDocRef, {
          ...existing,
          uid: validOwnerId,
          planetName: '',
          totalPower: 0,
          updatedAt: new Date().toISOString(),
        }),
      );
    }
  } catch {
    // Non-fatal if user profile doc doesn't exist yet
  }

  if (activeClanId && VALID_ID_REGEX.test(activeClanId)) {
    const memberRef = doc(
      db,
      CLANS_COLLECTION,
      activeClanId,
      CLAN_MEMBERS_SUBCOLLECTION,
      validOwnerId,
    );
    try {
      const memberSnap = await withFirestoreRetry(() => getDoc(memberRef));
      if (memberSnap.exists()) {
        await withFirestoreRetry(() =>
          updateDoc(memberRef, {
            planetName: 'بدون سیاره',
            power: 0,
            updatedAt: new Date().toISOString(),
          }),
        );
      }
    } catch (error) {
      if (!isTransientNetworkError(error) && !isQuotaExceededError(error)) {
        console.error('Firestore resetPlayerWorld clan member sync error:', {
          operationType: OperationType.UPDATE,
          path: `${CLANS_COLLECTION}/${activeClanId}/${CLAN_MEMBERS_SUBCOLLECTION}/${validOwnerId}`,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  // ۵. پاکسازی کش‌های محلی و لایه IndexedDB پس از حذف موفق ابری
  await clearSaveLocalCachesAsync(validSaveId);
  deleteLastSyncedFingerprint(`${PUBLIC_PLANETS_COLLECTION}/${validOwnerId}`);
}

export async function loadUserProfile(uid: string): Promise<UserProfile | null> {
  const validUid = assertValidId(uid, 'User id');
  const docPath = `${USERS_COLLECTION}/${validUid}`;
  const docRef = doc(db, USERS_COLLECTION, validUid);

  if (!auth.currentUser || auth.currentUser.uid !== validUid || !isFirestoreNetworkAvailable()) {
    return null;
  }

  try {
    const snap = await withFirestoreRetry(() => getDoc(docRef));
    if (!snap.exists()) {
      return null;
    }
    const raw = snap.data() as Partial<UserProfile>;
    return {
      uid: validUid,
      displayName: safeNonEmptyString(raw.displayName, 'معمار ناشناس', 60),
      title: safeNonEmptyString(raw.title, 'معمار کیهانی', 60),
      clanId: typeof raw.clanId === 'string' && raw.clanId.trim().length > 0 ? raw.clanId.trim() : null,
      planetName: typeof raw.planetName === 'string' ? raw.planetName.slice(0, 160) : '',
      totalPower: safeInt(raw.totalPower, 0, 0),
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
      updatedAt: safeNonEmptyString(raw.updatedAt, new Date().toISOString(), 100),
    };
  } catch (error) {
    if (isTransientNetworkError(error) || isQuotaExceededError(error)) {
      return null;
    }
    return handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveUserProfileAndSyncSave(params: {
  uid: string;
  displayName: string;
  title: string;
  gameSave: GameSave;
}): Promise<{ profile: UserProfile; updatedSave: GameSave }> {
  const validUid = assertValidId(params.uid, 'User id');
  const cleanDisplayName = safeNonEmptyString(params.displayName, 'معمار کیهانی', 60);
  const cleanTitle = safeNonEmptyString(params.title, 'معمار کیهانی', 60);
  const nowIso = new Date().toISOString();
  const totalPower = calculateCivilizationPower(params.gameSave);

  const userDocPath = `${USERS_COLLECTION}/${validUid}`;
  const userDocRef = doc(db, USERS_COLLECTION, validUid);

  let existingCreatedAt = nowIso;
  let existingClanId: string | null = params.gameSave.clanId ?? null;
  try {
    const existingSnap = await withFirestoreRetry(() => getDoc(userDocRef));
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as Partial<UserProfile>;
      if (typeof existingData.createdAt === 'string' && existingData.createdAt.trim().length > 0) {
        existingCreatedAt = existingData.createdAt;
      }
      if (existingClanId === null && typeof existingData.clanId === 'string' && existingData.clanId.trim().length > 0) {
        existingClanId = existingData.clanId.trim();
      }
    }
  } catch {
    // Proceed with defaults
  }

  const profilePayload: UserProfile = {
    uid: validUid,
    displayName: cleanDisplayName,
    title: cleanTitle,
    clanId: existingClanId,
    planetName: safeNonEmptyString(params.gameSave.planet?.name, 'سیاره بی‌نام', 160),
    totalPower,
    createdAt: existingCreatedAt,
    updatedAt: nowIso,
  };

  try {
    await withFirestoreRetry(() => setDoc(userDocRef, profilePayload));
  } catch (error) {
    if (isQuotaExceededError(error)) {
      throw new Error(QUOTA_EXCEEDED_USER_MESSAGE);
    }
    return handleFirestoreError(error, OperationType.WRITE, userDocPath);
  }

  const nextSave: GameSave = {
    ...params.gameSave,
    displayName: cleanDisplayName,
    title: cleanTitle,
    clanId: existingClanId,
  };
  const updatedSave = await saveGameState(nextSave, { immediate: true });

  return { profile: profilePayload, updatedSave };
}

const COUPONS_COLLECTION = 'coupons';

function getDeterministicCouponCode(ownerId: string): string {
  return `GAME-PRIZE-50-${ownerId}`;
}

export async function loadUserCoupons(ownerId: string): Promise<StoreCoupon[]> {
  const validOwnerId = assertValidId(ownerId, 'Owner id');

  if (!auth.currentUser || auth.currentUser.uid !== validOwnerId || !isFirestoreNetworkAvailable()) {
    return [];
  }

  try {
    const couponsQuery = query(
      collection(db, COUPONS_COLLECTION),
      where('ownerId', '==', validOwnerId),
      limit(10),
    );
    const snapshot = await withFirestoreRetry(() => getDocs(couponsQuery));
    return snapshot.docs.map((docSnap) => normalizeStoreCoupon(docSnap.data(), docSnap.id));
  } catch (error) {
    if (isTransientNetworkError(error) || isQuotaExceededError(error)) {
      return [];
    }
    return handleFirestoreError(error, OperationType.LIST, COUPONS_COLLECTION);
  }
}

export async function claimGrandMasterCoupon(
  ownerId: string,
  saveId: string,
): Promise<StoreCoupon> {
  const validOwnerId = assertValidId(ownerId, 'Owner id');
  assertValidId(saveId, 'Save id');
  const canonicalSaveId = `save_${validOwnerId}`;

  const existingCoupons = await loadUserCoupons(validOwnerId);
  if (existingCoupons.length > 0) {
    return existingCoupons[0];
  }

  const couponCode = getDeterministicCouponCode(validOwnerId);
  const docPath = `${COUPONS_COLLECTION}/${couponCode}`;
  const docRef = doc(db, COUPONS_COLLECTION, couponCode);

  try {
    return await withFirestoreRetry(async () => {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        return normalizeStoreCoupon(existingSnap.data(), existingSnap.id);
      }

      const nowIso = new Date().toISOString();
      const firestorePayload = {
        code: couponCode,
        ownerId: validOwnerId,
        saveId: canonicalSaveId,
        discountPercent: 50,
        rankTitle: 'استاد بزرگ',
        isUsed: false,
        createdAt: nowIso,
      };
      await setDoc(docRef, firestorePayload);
      return {
        id: couponCode,
        ...firestorePayload,
      };
    });
  } catch (error) {
    if (isQuotaExceededError(error)) {
      throw new Error(QUOTA_EXCEEDED_USER_MESSAGE);
    }
    return handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export interface CloudBackupSummary {
  id: string;
  saveId: string;
  ownerId: string;
  planetName: string;
  year: number;
  era: number;
  playerLevel: number;
  heroesCount: number;
  gold: number;
  diamonds: number;
  backedUpAt: string;
  subsystemKeysCount?: number;
}

interface CloudBackupDocument extends CloudBackupSummary {
  saveData: Omit<GameSave, 'ownedPlanets'>;
  ownedPlanets?: Record<string, OwnedPlanetState>;
}

async function ensureCloudFirestoreOnline(): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('برای پشتیبان‌گیری یا بازیابی ابری، ابتدا باید با حساب کاربری وارد شده باشید.');
  }
  if (!isFirestoreNetworkAvailable()) {
    const reachable = await testFirestoreConnection();
    if (!reachable) {
      throw new Error('ارتباط با سرور Cloud Firestore برقرار نشد. لطفاً اتصال اینترنت خود را بررسی کنید.');
    }
  }
  return uid;
}

function extractCloudBackupSummary(
  data: Partial<CloudBackupDocument>,
  fallbackSaveId: string,
  fallbackOwnerId: string,
): CloudBackupSummary {
  const savePlanet = data.saveData?.planet;
  return {
    id: safeNonEmptyString(data.id, MANUAL_BACKUP_ID, 64),
    saveId: safeNonEmptyString(data.saveId, fallbackSaveId, 128),
    ownerId: safeNonEmptyString(data.ownerId, fallbackOwnerId, 128),
    planetName: safeNonEmptyString(data.planetName ?? savePlanet?.name, 'سیاره بی‌نام', 160),
    year: safeInt(data.year ?? savePlanet?.year, 1, 1),
    era: safeInt(data.era ?? savePlanet?.era, 1, 1),
    playerLevel: safeInt(data.playerLevel ?? data.saveData?.playerLevel, 1, 1, 999),
    heroesCount: safeInt(
      data.heroesCount ?? (Array.isArray(data.saveData?.heroes) ? data.saveData.heroes.length : 0),
      0,
      0,
      MAX_HEROES_PER_SAVE,
    ),
    gold: safeInt(data.gold ?? data.saveData?.gold, 0, 0),
    diamonds: safeInt(data.diamonds ?? data.saveData?.diamonds, 0, 0),
    backedUpAt: safeNonEmptyString(
      data.backedUpAt ?? (typeof data.saveData?.updatedAt === 'string' ? data.saveData.updatedAt : ''),
      new Date().toISOString(),
      100,
    ),
    ...(typeof data.subsystemKeysCount === 'number' && Number.isFinite(data.subsystemKeysCount)
      ? { subsystemKeysCount: Math.max(0, Math.floor(data.subsystemKeysCount)) }
      : data.saveData?.subsystemLocalState &&
          typeof data.saveData.subsystemLocalState === 'object'
        ? { subsystemKeysCount: Object.keys(data.saveData.subsystemLocalState).length }
        : {}),
  };
}

export async function getCloudBackupSummary(saveId: string): Promise<CloudBackupSummary | null> {
  const validSaveId = assertValidId(saveId, 'Save id');
  const uid = await ensureCloudFirestoreOnline();
  const docPath = `${COLLECTION_NAME}/${validSaveId}/${BACKUPS_SUBCOLLECTION}/${MANUAL_BACKUP_ID}`;
  const backupRef = doc(db, COLLECTION_NAME, validSaveId, BACKUPS_SUBCOLLECTION, MANUAL_BACKUP_ID);

  try {
    const snap = await withFirestoreRetry(() => getDoc(backupRef));
    if (!snap.exists()) {
      return null;
    }
    const raw = snap.data() as Partial<CloudBackupDocument>;
    return extractCloudBackupSummary(raw, validSaveId, uid);
  } catch (error) {
    if (isQuotaExceededError(error)) {
      throw new Error(QUOTA_EXCEEDED_USER_MESSAGE);
    }
    if (isTransientNetworkError(error)) {
      throw new Error('ارتباط با سرور Cloud Firestore برای خواندن اطلاعات پشتیبان برقرار نشد.');
    }
    return handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function backupGameSaveToCloud(
  saveData: GameSave,
): Promise<{ summary: CloudBackupSummary; savedGame: GameSave }> {
  const uid = await ensureCloudFirestoreOnline();
  const { saveId, fullPayload, fullSaveWithPlanets } = buildSanitizedSaveBundle({
    ...saveData,
    ownerId: uid,
  });

  const remoteRev = await fetchRemoteSaveRevision(saveId);
  const nextRevision = allocateNextSaveRevision(saveId, saveData.saveRevision, remoteRev);
  const versionedPayload: Omit<GameSave, 'ownedPlanets'> = {
    ...fullPayload,
    schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
    saveRevision: nextRevision,
  };
  const versionedSaveWithPlanets: GameSave = {
    ...fullSaveWithPlanets,
    schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
    saveRevision: nextRevision,
  };

  const backedUpAt = new Date().toISOString();
  const backupDocPath = `${COLLECTION_NAME}/${saveId}/${BACKUPS_SUBCOLLECTION}/${MANUAL_BACKUP_ID}`;
  const mainDocPath = `${COLLECTION_NAME}/${saveId}`;
  const mainDocRef = doc(db, COLLECTION_NAME, saveId);
  const backupDocRef = doc(db, COLLECTION_NAME, saveId, BACKUPS_SUBCOLLECTION, MANUAL_BACKUP_ID);

  const summary: CloudBackupSummary = {
    id: MANUAL_BACKUP_ID,
    saveId,
    ownerId: uid,
    planetName: versionedPayload.planet.name,
    year: versionedPayload.planet.year,
    era: versionedPayload.planet.era,
    playerLevel: versionedPayload.playerLevel ?? 1,
    heroesCount: versionedPayload.heroes.length,
    gold: versionedPayload.gold ?? 0,
    diamonds: versionedPayload.diamonds ?? 0,
    backedUpAt,
    ...(versionedPayload.subsystemLocalState
      ? { subsystemKeysCount: Object.keys(versionedPayload.subsystemLocalState).length }
      : {}),
  };

  const backupDocument: CloudBackupDocument = {
    ...summary,
    saveData: versionedPayload,
    ownedPlanets: versionedSaveWithPlanets.ownedPlanets ?? {},
  };

  writeLocalSaveCache(versionedSaveWithPlanets);
  markSaveDirty(saveId);

  // ۱. ذخیره سند اصلی در Cloud Firestore از طریق صف ترتیبی
  const mainResult = await enqueueSaveWrite({
    docPath: mainDocPath,
    saveId,
    fingerprint: computeSavePayloadFingerprint(versionedPayload),
    bypassFingerprint: true,
    revision: nextRevision,
    immediate: true,
    writeKind: 'full',
    errorLabel: 'backupGameSaveToCloudMain',
    writeFn: async () => {
      await setDoc(mainDocRef, versionedPayload, { merge: true });
      await syncPublicPlanetProjection(versionedPayload, uid, false);
    },
  });

  if (!mainResult.synced) {
    if (
      mainResult.availability === 'quota_exceeded' ||
      isQuotaExceededError(mainResult.error)
    ) {
      throw new Error(QUOTA_EXCEEDED_USER_MESSAGE);
    }
    if (
      mainResult.availability === 'offline' ||
      mainResult.availability === 'network_cooldown' ||
      isTransientNetworkError(mainResult.error)
    ) {
      throw new Error('ارسال فایل ذخیره به Cloud Firestore به دلیل خطای شبکه ناموفق بود.');
    }
    return handleFirestoreError(
      mainResult.error ?? new Error('خطا در ذخیره سند اصلی'),
      OperationType.WRITE,
      mainDocPath,
    );
  }

  // ۲. ذخیره زیرمجموعه سیارات از طریق صف ترتیبی
  if (versionedSaveWithPlanets.ownedPlanets) {
    await Promise.all(
      Object.values(versionedSaveWithPlanets.ownedPlanets).map(async (planetItem) => {
        const sanitizedPlanetItem = sanitizeOwnedPlanet(planetItem, saveId, uid);
        const pPath = `${COLLECTION_NAME}/${saveId}/${PLANETS_SUBCOLLECTION}/${sanitizedPlanetItem.id}`;
        const pRef = doc(db, COLLECTION_NAME, saveId, PLANETS_SUBCOLLECTION, sanitizedPlanetItem.id);
        await enqueueSaveWrite({
          docPath: pPath,
          saveId,
          fingerprint: computeSavePayloadFingerprint(sanitizedPlanetItem),
          bypassFingerprint: true,
          immediate: true,
          writeKind: 'full',
          errorLabel: 'backupGameSaveToCloudPlanet',
          writeFn: async () => {
            await setDoc(pRef, sanitizedPlanetItem);
          },
        });
      }),
    ).catch(() => {
      // Non-fatal: full ownedPlanets map is also embedded inside the backup snapshot
    });
  }

  // ۳. ثبت نسخه پشتیبان دستی در زیرمجموعه backups از طریق صف ترتیبی
  const backupResult = await enqueueSaveWrite({
    docPath: backupDocPath,
    fingerprint: computeSavePayloadFingerprint(backupDocument),
    bypassFingerprint: true,
    immediate: true,
    writeKind: 'full',
    errorLabel: 'backupGameSaveToCloudSnapshot',
    writeFn: async () => {
      await setDoc(backupDocRef, stripUndefinedDeep(backupDocument));
    },
  });

  if (!backupResult.synced) {
    if (
      backupResult.availability === 'quota_exceeded' ||
      isQuotaExceededError(backupResult.error)
    ) {
      throw new Error(QUOTA_EXCEEDED_USER_MESSAGE);
    }
    if (
      backupResult.availability === 'offline' ||
      backupResult.availability === 'network_cooldown' ||
      isTransientNetworkError(backupResult.error)
    ) {
      throw new Error('ثبت نسخه پشتیبان دستی در Cloud Firestore به دلیل خطای شبکه ناموفق بود.');
    }
    return handleFirestoreError(
      backupResult.error ?? new Error('خطا در ثبت نسخه پشتیبان'),
      OperationType.WRITE,
      backupDocPath,
    );
  }

  return {
    summary,
    savedGame: versionedSaveWithPlanets,
  };
}

export async function restoreGameSaveFromCloud(
  saveId: string,
  source: 'backup' | 'live' = 'backup',
): Promise<{ restoredSave: GameSave; restoredFromAt: string }> {
  const validSaveId = assertValidId(saveId, 'Save id');
  const uid = await ensureCloudFirestoreOnline();

  if (source === 'live') {
    const mainDocPath = `${COLLECTION_NAME}/${validSaveId}`;
    const mainDocRef = doc(db, COLLECTION_NAME, validSaveId);
    try {
      const snap = await withFirestoreRetry(() => getDoc(mainDocRef));
      if (!snap.exists()) {
        throw new Error('هیچ فایل ذخیره‌ای در Cloud Firestore برای این حساب پیدا نشد.');
      }
      const rawData = snap.data() as GameSave;
      const remotePlanets: Record<string, OwnedPlanetState> = {};
      try {
        const planetsColRef = collection(db, COLLECTION_NAME, validSaveId, PLANETS_SUBCOLLECTION);
        const planetsSnap = await withFirestoreRetry(() => getDocs(planetsColRef));
        for (const pDoc of planetsSnap.docs) {
          const sanitizedRemotePlanet = sanitizeOwnedPlanet(
            { ...(pDoc.data() as Partial<OwnedPlanetState>), id: pDoc.id },
            validSaveId,
            rawData.ownerId || uid,
          );
          remotePlanets[pDoc.id] = sanitizedRemotePlanet;
          setLastSyncedFingerprint(
            `${COLLECTION_NAME}/${validSaveId}/${PLANETS_SUBCOLLECTION}/${pDoc.id}`,
            computeSavePayloadFingerprint(sanitizedRemotePlanet),
          );
        }
      } catch {
        // Fallback to planet info embedded on main save if subcollection is empty/unavailable
      }
      const normalized = normalizeLoadedGameSave(rawData, remotePlanets);
      if (normalized.iranShahr) {
        hydrateIranShahrStorageFromGameSave(validSaveId, normalized.iranShahr, {
          overwrite: true,
        });
      } else {
        clearIranShahrStorageForSaveId(validSaveId);
      }
      if (normalized.extendedLocalModules) {
        hydrateExtendedLocalModulesBundle(validSaveId, normalized.extendedLocalModules, {
          overwrite: true,
        });
      }
      if (normalized.subsystemLocalState) {
        restoreSubsystemLocalStateForSave(validSaveId, normalized.subsystemLocalState, {
          sourceSaveId: rawData.id,
          overwrite: true,
        });
      }
      if (Array.isArray(normalized.builtProfessionWorkplaces)) {
        saveBuiltProfessionWorkplaces(
          validSaveId,
          normalized.activePlanetId ?? HOME_PLANET_ID,
          normalized.builtProfessionWorkplaces,
        );
      }
      const { fullPayload: normalizedPayload } = buildSanitizedSaveBundle(normalized);
      recordKnownRevision(validSaveId, normalized.saveRevision);
      recordKnownSyncedRevision(normalized.saveRevision ?? 0);
      setLastSyncedFingerprint(mainDocPath, computeSavePayloadFingerprint(normalizedPayload));
      writeLocalSaveCache(normalized);
      clearSaveDirty(validSaveId);
      return {
        restoredSave: normalized,
        restoredFromAt:
          typeof normalized.updatedAt === 'string' && normalized.updatedAt.trim().length > 0
            ? normalized.updatedAt
            : new Date().toISOString(),
      };
    } catch (error) {
      if (error instanceof Error && error.message.includes('هیچ فایل ذخیره‌ای')) {
        throw error;
      }
      if (isQuotaExceededError(error)) {
        throw new Error(QUOTA_EXCEEDED_USER_MESSAGE);
      }
      if (isTransientNetworkError(error)) {
        throw new Error('ارتباط با سرور Cloud Firestore برای بازیابی فایل ذخیره برقرار نشد.');
      }
      return handleFirestoreError(error, OperationType.GET, mainDocPath);
    }
  }

  const backupDocPath = `${COLLECTION_NAME}/${validSaveId}/${BACKUPS_SUBCOLLECTION}/${MANUAL_BACKUP_ID}`;
  const backupDocRef = doc(
    db,
    COLLECTION_NAME,
    validSaveId,
    BACKUPS_SUBCOLLECTION,
    MANUAL_BACKUP_ID,
  );

  let backupDoc: Partial<CloudBackupDocument>;
  try {
    const snap = await withFirestoreRetry(() => getDoc(backupDocRef));
    if (!snap.exists()) {
      throw new Error('هنوز هیچ نسخه پشتیبان دستی در Cloud Firestore ثبت نشده است.');
    }
    backupDoc = snap.data() as Partial<CloudBackupDocument>;
  } catch (error) {
    if (error instanceof Error && error.message.includes('هنوز هیچ نسخه پشتیبان دستی')) {
      throw error;
    }
    if (isQuotaExceededError(error)) {
      throw new Error(QUOTA_EXCEEDED_USER_MESSAGE);
    }
    if (isTransientNetworkError(error)) {
      throw new Error('ارتباط با سرور Cloud Firestore برای دریافت پشتیبان برقرار نشد.');
    }
    return handleFirestoreError(error, OperationType.GET, backupDocPath);
  }

  if (!backupDoc.saveData || !backupDoc.saveData.planet) {
    throw new Error('ساختار نسخه پشتیبان ابری ناقص یا نامعتبر است.');
  }

  // پیش از بازنویسی سند، saveRevision فعلی (محلی، ابری زنده و نسخه پشتیبان) بررسی و +۱ می‌شود
  const localPrevRev = readLocalSaveCache(validSaveId)?.saveRevision;
  const liveRemoteRev = await fetchRemoteSaveRevision(validSaveId);
  const backupRev = (backupDoc.saveData as Partial<GameSave>).saveRevision;
  const nextRevision = allocateNextSaveRevision(
    validSaveId,
    backupRev,
    localPrevRev,
    liveRemoteRev,
  );

  // حفظ schemaVersion اصلی بکاپ پیش از مهاجرت تا بکاپ‌های قدیمی v0/v1 به‌طور کامل به v2 مهاجرت کنند
  const restoredRawSave: GameSave = {
    ...(backupDoc.saveData as GameSave),
    id: validSaveId,
    ownerId: uid,
  };

  const migratedRestored = normalizeLoadedGameSave(restoredRawSave, backupDoc.ownedPlanets);
  if (migratedRestored.iranShahr) {
    hydrateIranShahrStorageFromGameSave(validSaveId, migratedRestored.iranShahr, {
      overwrite: true,
    });
  } else {
    clearIranShahrStorageForSaveId(validSaveId);
  }
  if (migratedRestored.extendedLocalModules) {
    hydrateExtendedLocalModulesBundle(validSaveId, migratedRestored.extendedLocalModules, {
      overwrite: true,
    });
  }
  const backupSourceSaveId =
    typeof (backupDoc.saveData as Partial<GameSave>).id === 'string'
      ? (backupDoc.saveData as Partial<GameSave>).id
      : undefined;
  const backupSubsystems =
    (backupDoc.saveData as Partial<GameSave>).subsystemLocalState ??
    migratedRestored.subsystemLocalState;
  if (backupSubsystems) {
    restoreSubsystemLocalStateForSave(validSaveId, backupSubsystems, {
      sourceSaveId: backupSourceSaveId,
      overwrite: true,
    });
  }
  if (Array.isArray(migratedRestored.builtProfessionWorkplaces)) {
    saveBuiltProfessionWorkplaces(
      validSaveId,
      migratedRestored.activePlanetId ?? HOME_PLANET_ID,
      migratedRestored.builtProfessionWorkplaces,
    );
  }
  const restoredWithRevision: GameSave = {
    ...migratedRestored,
    saveRevision: nextRevision,
    updatedAt: new Date().toISOString(),
  };
  const { fullPayload, fullSaveWithPlanets } = buildSanitizedSaveBundle(restoredWithRevision);
  const targetSchemaVersion = sanitizeSchemaVersion(fullPayload.schemaVersion);
  const versionedPayload: Omit<GameSave, 'ownedPlanets'> = {
    ...fullPayload,
    schemaVersion: targetSchemaVersion,
    saveRevision: nextRevision,
  };
  const versionedSaveWithPlanets: GameSave = {
    ...fullSaveWithPlanets,
    schemaVersion: targetSchemaVersion,
    saveRevision: nextRevision,
  };

  clearSaveQueueForPrefix(`${COLLECTION_NAME}/${validSaveId}`);
  writeLocalSaveCache(versionedSaveWithPlanets);
  markSaveDirty(validSaveId);

  // همگام‌سازی مجدد فایل ذخیره زنده در Cloud Firestore با نسخه بازیابی‌شده از طریق صف ترتیبی
  const mainDocPath = `${COLLECTION_NAME}/${validSaveId}`;
  const mainDocRef = doc(db, COLLECTION_NAME, validSaveId);
  const mainResult = await enqueueSaveWrite({
    docPath: mainDocPath,
    saveId: validSaveId,
    fingerprint: computeSavePayloadFingerprint(versionedPayload),
    bypassFingerprint: true,
    revision: nextRevision,
    immediate: true,
    writeKind: 'full',
    errorLabel: 'restoreGameSaveFromCloudMain',
    writeFn: () =>
      writeGameSaveDocWithRecovery({
        docRef: mainDocRef,
        saveId: validSaveId,
        ownerId: uid,
        payload: versionedPayload,
        merge: false,
        shouldSyncPublicProjection: true,
        forcePublicProjectionReplace: true,
      }),
  });

  if (!mainResult.synced) {
    if (
      mainResult.availability === 'quota_exceeded' ||
      isQuotaExceededError(mainResult.error)
    ) {
      // ذخیره محلی نسخه بازیابی‌شده با موفقیت انجام می‌شود حتی اگر سهمیه نوشتن ابری تمام شده باشد
      return {
        restoredSave: versionedSaveWithPlanets,
        restoredFromAt: safeNonEmptyString(backupDoc.backedUpAt, new Date().toISOString(), 100),
      };
    }
    if (
      mainResult.availability === 'offline' ||
      mainResult.availability === 'network_cooldown' ||
      isTransientNetworkError(mainResult.error)
    ) {
      throw new Error('نسخه پشتیبان خوانده شد اما اعمال آن روی سرور با خطای شبکه مواجه شد.');
    }
    return handleFirestoreError(
      mainResult.error ?? new Error('خطا در اعمال نسخه پشتیبان روی سرور'),
      OperationType.WRITE,
      mainDocPath,
    );
  }

  if (versionedSaveWithPlanets.ownedPlanets) {
    await Promise.all(
      Object.values(versionedSaveWithPlanets.ownedPlanets).map(async (planetItem) => {
        const sanitizedPlanetItem = sanitizeOwnedPlanet(planetItem, validSaveId, uid);
        const pPath = `${COLLECTION_NAME}/${validSaveId}/${PLANETS_SUBCOLLECTION}/${sanitizedPlanetItem.id}`;
        const pRef = doc(
          db,
          COLLECTION_NAME,
          validSaveId,
          PLANETS_SUBCOLLECTION,
          sanitizedPlanetItem.id,
        );
        await enqueueSaveWrite({
          docPath: pPath,
          saveId: validSaveId,
          fingerprint: computeSavePayloadFingerprint(sanitizedPlanetItem),
          bypassFingerprint: true,
          immediate: true,
          writeKind: 'full',
          errorLabel: 'restoreGameSaveFromCloudPlanet',
          writeFn: async () => {
            await setDoc(pRef, sanitizedPlanetItem);
          },
        });
      }),
    ).catch(() => {
      // Non-fatal background planet sync
    });
  }

  return {
    restoredSave: versionedSaveWithPlanets,
    restoredFromAt: safeNonEmptyString(backupDoc.backedUpAt, new Date().toISOString(), 100),
  };
}

async function syncDirtySaveFromLocalCache(saveId: string): Promise<boolean> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid || !isFirestoreWriteAvailable()) {
    return false;
  }

  const localCached = readLocalSaveCache(saveId);
  if (!localCached) {
    clearSaveDirty(saveId);
    return true;
  }

  if (localCached.ownerId !== currentUid) {
    return false;
  }

  const localPlanets = readLocalPlanetsCache(saveId);
  const normalized = normalizeLoadedGameSave(localCached, localPlanets);
  const { fullPayload, fullSaveWithPlanets } = buildSanitizedSaveBundle(normalized);

  const remoteRev = await fetchRemoteSaveRevision(saveId);
  const nextRevision = allocateNextSaveRevision(saveId, normalized.saveRevision, remoteRev);
  const versionedPayload: Omit<GameSave, 'ownedPlanets'> = {
    ...fullPayload,
    schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
    saveRevision: nextRevision,
  };
  const versionedSaveWithPlanets: GameSave = {
    ...fullSaveWithPlanets,
    schemaVersion: CURRENT_GAME_SAVE_SCHEMA_VERSION,
    saveRevision: nextRevision,
  };

  writeLocalSaveCache(versionedSaveWithPlanets);

  const docPath = `${COLLECTION_NAME}/${saveId}`;
  const docRef = doc(db, COLLECTION_NAME, saveId);
  const result = await enqueueSaveWrite({
    docPath,
    saveId,
    fingerprint: computeSavePayloadFingerprint(versionedPayload),
    bypassFingerprint: true,
    revision: nextRevision,
    immediate: true,
    writeKind: 'full',
    errorLabel: 'syncDirtySaveFromLocalCache',
    writeFn: () =>
      writeGameSaveDocWithRecovery({
        docRef,
        saveId,
        ownerId: currentUid,
        payload: versionedPayload,
        merge: true,
        shouldSyncPublicProjection: true,
        forcePublicProjectionReplace: false,
      }),
  });

  if (result.synced && versionedSaveWithPlanets.ownedPlanets) {
    await Promise.all(
      Object.values(versionedSaveWithPlanets.ownedPlanets).map((planetItem) =>
        savePlanetState(saveId, planetItem, { immediate: true }),
      ),
    ).catch(() => {
      // Non-fatal background planet sync
    });
  }

  return result.synced;
}

registerDirtySaveSyncHandler(syncDirtySaveFromLocalCache);
