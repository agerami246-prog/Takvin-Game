export type DomesticServerId = 'tehran_core' | 'tabriz_edge' | 'mashhad_relay';
export type CloudSlotIndex = 1 | 2 | 3;

export interface DomesticServerNode {
  id: DomesticServerId;
  nameFa: string;
  nameEn: string;
  baseLatencyMs: number;
  vpnFree: true;
}

export interface ArchitectAccountProfile {
  signedIn: boolean;
  architectTag: string;
  displayName: string;
  accountLevel: number;
}

export interface CloudSaveSnapshot {
  slot: CloudSlotIndex;
  occupied: boolean;
  saveYear: number;
  empirePower: number;
  gold: number;
  population: number;
  checksum: string;
  serverId: DomesticServerId;
  revision: number;
}

export interface CloudSyncLogEntry {
  id: string;
  titleFa: string;
  titleEn: string;
  year: number;
}

export interface CloudSyncAccountState {
  account: ArchitectAccountProfile;
  selectedServerId: DomesticServerId;
  autoSyncEnabled: boolean;
  slots: CloudSaveSnapshot[];
  totalSyncs: number;
  lastSyncedYear: number;
  recentLogs: CloudSyncLogEntry[];
}

export interface CloudSyncSummaryReport {
  statusFa: string;
  statusEn: string;
  occupiedSlots: number;
  totalSlots: number;
  activeServerNameFa: string;
  activeServerNameEn: string;
  latencyMs: number;
}

export interface RegisterArchitectResult {
  success: boolean;
  updatedState: CloudSyncAccountState;
  reasonFa: string;
  reasonEn: string;
}

export interface SignOutArchitectResult {
  success: boolean;
  updatedState: CloudSyncAccountState;
  reasonFa: string;
  reasonEn: string;
}

export interface SelectServerResult {
  success: boolean;
  updatedState: CloudSyncAccountState;
  server: DomesticServerNode;
  reasonFa: string;
  reasonEn: string;
}

export interface ToggleAutoSyncResult {
  updatedState: CloudSyncAccountState;
  autoSyncEnabled: boolean;
}

export interface SyncSaveResult {
  success: boolean;
  updatedState: CloudSyncAccountState;
  syncedSlot: CloudSaveSnapshot | null;
  reasonFa: string;
  reasonEn: string;
}

export interface RestoreSaveResult {
  success: boolean;
  updatedState: CloudSyncAccountState;
  restoredSnapshot: CloudSaveSnapshot | null;
  reasonFa: string;
  reasonEn: string;
}

export interface CloudMetricSnapshotInput {
  saveYear: number;
  empirePower: number;
  gold: number;
  population: number;
}

export const DOMESTIC_SERVERS: DomesticServerNode[] = [
  {
    id: 'tehran_core',
    nameFa: 'هسته تهران',
    nameEn: 'Tehran Core',
    baseLatencyMs: 18,
    vpnFree: true,
  },
  {
    id: 'tabriz_edge',
    nameFa: 'لبه تبریز',
    nameEn: 'Tabriz Edge',
    baseLatencyMs: 24,
    vpnFree: true,
  },
  {
    id: 'mashhad_relay',
    nameFa: 'رله مشهد',
    nameEn: 'Mashhad Relay',
    baseLatencyMs: 28,
    vpnFree: true,
  },
];

const SLOT_INDICES: CloudSlotIndex[] = [1, 2, 3];
const MAX_RECENT_LOGS = 10;

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const truncated = Math.trunc(value);
  return truncated < 0 ? 0 : truncated;
}

function sanitizeSeed(seed: unknown): number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return 0;
  }
  return Math.trunc(seed) >>> 0;
}

function isValidSlot(slot: unknown): slot is CloudSlotIndex {
  return slot === 1 || slot === 2 || slot === 3;
}

function findServerById(serverId: unknown): DomesticServerNode | undefined {
  if (typeof serverId !== 'string') {
    return undefined;
  }
  return DOMESTIC_SERVERS.find((node) => node.id === serverId);
}

function resolveSafeServer(serverId: unknown): DomesticServerNode {
  return findServerById(serverId) ?? DOMESTIC_SERVERS[0];
}

function prependBoundedLog(
  logs: CloudSyncLogEntry[],
  entry: CloudSyncLogEntry,
): CloudSyncLogEntry[] {
  const safeLogs = Array.isArray(logs) ? logs : [];
  return [entry, ...safeLogs].slice(0, MAX_RECENT_LOGS);
}

function generateDeterministicTag(seed: number): string {
  const cleanSeed = sanitizeSeed(seed);
  const mixed = Math.imul(cleanSeed ^ 0x9e3779b9, 2654435761) >>> 0;
  const fourDigits = 1000 + (mixed % 9000);
  return `#ARC-${fourDigits}`;
}

function generateDeterministicChecksum(
  slot: CloudSlotIndex,
  metrics: CloudMetricSnapshotInput,
  seed: number,
  revision: number,
): string {
  let hash = 2166136261 ^ sanitizeSeed(seed);
  const values = [
    slot,
    metrics.saveYear,
    metrics.empirePower,
    metrics.gold,
    metrics.population,
    revision,
  ];
  for (const val of values) {
    const num = sanitizeNonNegativeInt(val, 0);
    hash ^= num & 0xffff;
    hash = Math.imul(hash, 16777619) >>> 0;
    hash ^= (num >>> 16) & 0xffff;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(36).toUpperCase().padStart(6, '0').slice(0, 8);
}

function createEmptySlot(slot: CloudSlotIndex): CloudSaveSnapshot {
  return {
    slot,
    occupied: false,
    saveYear: 0,
    empirePower: 0,
    gold: 0,
    population: 0,
    checksum: '',
    serverId: 'tehran_core',
    revision: 0,
  };
}

function normalizeSlots(slots: CloudSaveSnapshot[] | undefined): CloudSaveSnapshot[] {
  const source = Array.isArray(slots) ? slots : [];
  return SLOT_INDICES.map((slotIndex) => {
    const existing = source.find((item) => item && item.slot === slotIndex);
    if (!existing) {
      return createEmptySlot(slotIndex);
    }
    return {
      ...existing,
      slot: slotIndex,
      occupied: Boolean(existing.occupied),
      saveYear: sanitizeNonNegativeInt(existing.saveYear, 0),
      empirePower: sanitizeNonNegativeInt(existing.empirePower, 0),
      gold: sanitizeNonNegativeInt(existing.gold, 0),
      population: sanitizeNonNegativeInt(existing.population, 0),
      checksum: typeof existing.checksum === 'string' ? existing.checksum : '',
      serverId: resolveSafeServer(existing.serverId).id,
      revision: sanitizeNonNegativeInt(existing.revision, 0),
    };
  });
}

export function createInitialCloudSyncState(): CloudSyncAccountState {
  return {
    account: {
      signedIn: false,
      architectTag: '',
      displayName: '',
      accountLevel: 1,
    },
    selectedServerId: 'tehran_core',
    autoSyncEnabled: true,
    slots: SLOT_INDICES.map((slot) => createEmptySlot(slot)),
    totalSyncs: 0,
    lastSyncedYear: 0,
    recentLogs: [],
  };
}

export function registerArchitectAccount(
  state: CloudSyncAccountState,
  displayName: string,
  currentYear: number,
  seed: number,
): RegisterArchitectResult {
  const trimmedName = typeof displayName === 'string' ? displayName.trim() : '';
  if (trimmedName.length < 2 || trimmedName.length > 24) {
    return {
      success: false,
      updatedState: state,
      reasonFa: 'نام معمار باید بین ۲ تا ۲۴ کاراکتر باشد.',
      reasonEn: 'Architect name must be between 2 and 24 characters.',
    };
  }

  const safeYear = sanitizeNonNegativeInt(currentYear, 0);
  const safeSeed = sanitizeSeed(seed);
  const isRename =
    state.account.signedIn &&
    typeof state.account.architectTag === 'string' &&
    state.account.architectTag.trim().length > 0;
  const architectTag = isRename
    ? state.account.architectTag
    : generateDeterministicTag(safeSeed);

  const safeLevel = Math.max(
    1,
    Math.min(100, sanitizeNonNegativeInt(state.account.accountLevel, 1)),
  );

  const logEntry: CloudSyncLogEntry = {
    id: `reg-${safeYear}-${architectTag}-${state.recentLogs.length + 1}`,
    titleFa: isRename
      ? `نام حساب معمار به «${trimmedName}» (${architectTag}) تغییر یافت`
      : `ورود و ثبت حساب معمار «${trimmedName}» (${architectTag})`,
    titleEn: isRename
      ? `Architect account renamed to "${trimmedName}" (${architectTag})`
      : `Architect account registered for "${trimmedName}" (${architectTag})`,
    year: safeYear,
  };

  const updatedState: CloudSyncAccountState = {
    ...state,
    account: {
      signedIn: true,
      architectTag,
      displayName: trimmedName,
      accountLevel: safeLevel,
    },
    slots: normalizeSlots(state.slots),
    recentLogs: prependBoundedLog(state.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    reasonFa: isRename
      ? 'نام حساب معمار با موفقیت بروزرسانی شد.'
      : 'حساب معمار با موفقیت ثبت و متصل شد.',
    reasonEn: isRename
      ? 'Architect display name updated successfully.'
      : 'Architect account registered and connected.',
  };
}

export function signOutArchitectAccount(
  state: CloudSyncAccountState,
  currentYear: number,
): SignOutArchitectResult {
  if (!state.account.signedIn) {
    return {
      success: false,
      updatedState: state,
      reasonFa: 'شما در حال حاضر در حالت مهمان هستید.',
      reasonEn: 'Already in guest mode.',
    };
  }

  const safeYear = sanitizeNonNegativeInt(currentYear, 0);
  const previousTag = state.account.architectTag || '';

  const logEntry: CloudSyncLogEntry = {
    id: `signout-${safeYear}-${state.recentLogs.length + 1}`,
    titleFa: `خروج از حساب معمار ${previousTag} (تغییر به حالت مهمان)`,
    titleEn: `Signed out from Architect ${previousTag} (switched to Guest)`,
    year: safeYear,
  };

  const updatedState: CloudSyncAccountState = {
    ...state,
    account: {
      signedIn: false,
      architectTag: '',
      displayName: '',
      accountLevel: Math.max(
        1,
        Math.min(100, sanitizeNonNegativeInt(state.account.accountLevel, 1)),
      ),
    },
    slots: normalizeSlots(state.slots),
    recentLogs: prependBoundedLog(state.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    reasonFa: 'خروج از حساب انجام شد و اسلات‌های ابری محفوظ ماندند.',
    reasonEn: 'Signed out cleanly while preserving cloud save slots.',
  };
}

export function selectDomesticServer(
  state: CloudSyncAccountState,
  serverId: DomesticServerId,
): SelectServerResult {
  const targetServer = findServerById(serverId);
  if (!targetServer) {
    const currentServer = resolveSafeServer(state.selectedServerId);
    return {
      success: false,
      updatedState: state,
      server: currentServer,
      reasonFa: 'سرور داخلی انتخاب‌شده معتبر نیست.',
      reasonEn: 'Selected domestic server ID is invalid.',
    };
  }

  const updatedState: CloudSyncAccountState = {
    ...state,
    selectedServerId: targetServer.id,
  };

  return {
    success: true,
    updatedState,
    server: targetServer,
    reasonFa: `مسیر اتصال به سرور بدون فیلترشکن «${targetServer.nameFa}» تغییر یافت.`,
    reasonEn: `Switched VPN-free route to "${targetServer.nameEn}".`,
  };
}

export function toggleAutoCloudSync(
  state: CloudSyncAccountState,
): ToggleAutoSyncResult {
  const nextAutoSync = !state.autoSyncEnabled;
  const updatedState: CloudSyncAccountState = {
    ...state,
    autoSyncEnabled: nextAutoSync,
  };
  return {
    updatedState,
    autoSyncEnabled: nextAutoSync,
  };
}

export function syncSaveToCloud(
  state: CloudSyncAccountState,
  slot: CloudSlotIndex,
  snapshot: CloudMetricSnapshotInput,
  seed: number,
): SyncSaveResult {
  if (!state.account.signedIn) {
    return {
      success: false,
      updatedState: state,
      syncedSlot: null,
      reasonFa: 'برای همگام‌سازی ابری ابتدا با حساب معمار وارد شوید.',
      reasonEn: 'Sign in with an Architect account before syncing to cloud.',
    };
  }

  if (!isValidSlot(slot)) {
    return {
      success: false,
      updatedState: state,
      syncedSlot: null,
      reasonFa: 'شماره اسلات ابری معتبر نیست (۱ تا ۳).',
      reasonEn: 'Invalid cloud save slot (must be 1, 2, or 3).',
    };
  }

  const safeMetrics: CloudMetricSnapshotInput = {
    saveYear: sanitizeNonNegativeInt(snapshot?.saveYear, 0),
    empirePower: sanitizeNonNegativeInt(snapshot?.empirePower, 0),
    gold: sanitizeNonNegativeInt(snapshot?.gold, 0),
    population: sanitizeNonNegativeInt(snapshot?.population, 0),
  };

  const normalizedSlots = normalizeSlots(state.slots);
  const targetExisting = normalizedSlots.find((item) => item.slot === slot)!;
  const nextRevision = targetExisting.revision + 1;
  const server = resolveSafeServer(state.selectedServerId);
  const checksum = generateDeterministicChecksum(
    slot,
    safeMetrics,
    seed,
    nextRevision,
  );

  const syncedSlot: CloudSaveSnapshot = {
    slot,
    occupied: true,
    saveYear: safeMetrics.saveYear,
    empirePower: safeMetrics.empirePower,
    gold: safeMetrics.gold,
    population: safeMetrics.population,
    checksum,
    serverId: server.id,
    revision: nextRevision,
  };

  const nextSlots = normalizedSlots.map((item) =>
    item.slot === slot ? syncedSlot : item,
  );
  const nextTotalSyncs = sanitizeNonNegativeInt(state.totalSyncs, 0) + 1;
  const nextAccountLevel = Math.min(100, 1 + Math.floor(nextTotalSyncs / 2));

  const logEntry: CloudSyncLogEntry = {
    id: `sync-s${slot}-r${nextRevision}-${safeMetrics.saveYear}`,
    titleFa: `ذخیره ابری در اسلات ${slot} روی ${server.nameFa} (نسخه ${nextRevision} • ${checksum})`,
    titleEn: `Synced Slot ${slot} to ${server.nameEn} (Rev ${nextRevision} • ${checksum})`,
    year: safeMetrics.saveYear,
  };

  const updatedState: CloudSyncAccountState = {
    ...state,
    account: {
      ...state.account,
      accountLevel: Math.max(state.account.accountLevel, nextAccountLevel),
    },
    slots: nextSlots,
    totalSyncs: nextTotalSyncs,
    lastSyncedYear: safeMetrics.saveYear,
    recentLogs: prependBoundedLog(state.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    syncedSlot,
    reasonFa: `اسلات ${slot} با موفقیت روی ${server.nameFa} همگام‌سازی شد.`,
    reasonEn: `Slot ${slot} synced successfully on ${server.nameEn}.`,
  };
}

export function restoreSaveFromCloud(
  state: CloudSyncAccountState,
  slot: CloudSlotIndex,
  currentYear: number,
): RestoreSaveResult {
  if (!state.account.signedIn) {
    return {
      success: false,
      updatedState: state,
      restoredSnapshot: null,
      reasonFa: 'برای بازیابی ذخیره ابری ابتدا با حساب معمار وارد شوید.',
      reasonEn: 'Sign in with an Architect account to restore a cloud save.',
    };
  }

  if (!isValidSlot(slot)) {
    return {
      success: false,
      updatedState: state,
      restoredSnapshot: null,
      reasonFa: 'شماره اسلات انتخاب‌شده معتبر نیست.',
      reasonEn: 'Selected cloud slot is invalid.',
    };
  }

  const normalizedSlots = normalizeSlots(state.slots);
  const targetSlot = normalizedSlots.find((item) => item.slot === slot);
  if (!targetSlot || !targetSlot.occupied) {
    return {
      success: false,
      updatedState: state,
      restoredSnapshot: null,
      reasonFa: `اسلات ${slot} خالی است و داده‌ای برای بازیابی ندارد.`,
      reasonEn: `Slot ${slot} is empty and has no save to restore.`,
    };
  }

  const safeYear = sanitizeNonNegativeInt(currentYear, 0);
  const restoredSnapshot: CloudSaveSnapshot = { ...targetSlot };

  const logEntry: CloudSyncLogEntry = {
    id: `restore-s${slot}-r${targetSlot.revision}-${safeYear}`,
    titleFa: `بازیابی اسلات ${slot} (سال ${targetSlot.saveYear} • نسخه ${targetSlot.revision})`,
    titleEn: `Restored Slot ${slot} (Year ${targetSlot.saveYear} • Rev ${targetSlot.revision})`,
    year: safeYear,
  };

  const updatedState: CloudSyncAccountState = {
    ...state,
    slots: normalizedSlots,
    recentLogs: prependBoundedLog(state.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    restoredSnapshot,
    reasonFa: `ذخیره اسلات ${slot} (سال ${targetSlot.saveYear}) بازیابی شد.`,
    reasonEn: `Restored cloud save from Slot ${slot} (Year ${targetSlot.saveYear}).`,
  };
}

export function evaluateCloudSyncSummary(
  state: CloudSyncAccountState,
): CloudSyncSummaryReport {
  const slots = normalizeSlots(state.slots);
  const occupiedSlots = slots.filter((item) => item.occupied).length;
  const totalSlots = slots.length;
  const activeServer = resolveSafeServer(state.selectedServerId);

  let statusFa = 'متصل (حالت مهمان)';
  let statusEn = 'Connected (Guest)';

  if (state.account.signedIn) {
    if (state.autoSyncEnabled && occupiedSlots > 0) {
      statusFa = 'همگامسازی ابری فعال';
      statusEn = 'Cloud Sync Active';
    } else {
      statusFa = 'نیازمند همگامسازی';
      statusEn = 'Sync Recommended';
    }
  }

  return {
    statusFa,
    statusEn,
    occupiedSlots,
    totalSlots,
    activeServerNameFa: activeServer.nameFa,
    activeServerNameEn: activeServer.nameEn,
    latencyMs: activeServer.baseLatencyMs,
  };
}
