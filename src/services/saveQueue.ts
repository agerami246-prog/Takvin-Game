import {
  clearFirestoreNetworkCooldown,
  getFirestoreAvailabilityState,
  isFirestoreWriteAvailable,
  markFirestoreNetworkFailure,
  markFirestoreNetworkSuccess,
  markFirestoreQuotaExceeded,
  markFirestoreQuotaRecovered,
  type FirestoreAvailabilityState,
} from '../../firebase';
import type { SaveSyncState, SaveSyncStatus } from '../types/game';

export const DIRTY_SAVES_STORAGE_KEY = 'takvin_dirty_saves_v1';
export const DEFAULT_COALESCE_MS = 60 * 1000;
export const QUOTA_EXCEEDED_USER_MESSAGE =
  'سهمیه رایگان روزانه پایگاه داده Cloud Firestore به پایان رسیده است. پیشرفت بازی شما به‌صورت امن روی همین دستگاه ذخیره می‌شود و همگام‌سازی ابری پس از بازنشانی سهمیه روزانه ادامه خواهد یافت.';

const RETRY_DELAYS_MS = [800, 2400] as const;

export interface SaveWriteTaskOutcome {
  skipped?: boolean;
}

export interface EnqueueSaveWriteOptions {
  docPath: string;
  saveId?: string;
  fingerprint: string;
  bypassFingerprint?: boolean;
  revision?: number;
  coalesceMs?: number;
  immediate?: boolean;
  writeKind?: 'full' | 'partial';
  errorLabel: string;
  writeFn: () => Promise<void | SaveWriteTaskOutcome>;
}

export interface SaveWriteResult {
  synced: boolean;
  skipped?: boolean;
  queued?: boolean;
  superseded?: boolean;
  error?: unknown;
  availability?: FirestoreAvailabilityState;
}

interface SaveWriteWaiter {
  resolve: (result: SaveWriteResult) => void;
}

interface SaveWriteTask {
  docPath: string;
  saveId?: string;
  fingerprint: string;
  bypassFingerprint: boolean;
  revision?: number;
  writeKind: 'full' | 'partial';
  errorLabel: string;
  writeFn: () => Promise<void | SaveWriteTaskOutcome>;
  waiters: SaveWriteWaiter[];
}

interface PathQueueSlot {
  timerId: number | null;
  pendingTask: SaveWriteTask | null;
  inFlightTask: SaveWriteTask | null;
  queuedTasks: SaveWriteTask[];
}

type DirtySaveSyncHandler = (saveId: string) => Promise<boolean>;
type SaveSyncStatusListener = (status: SaveSyncStatus) => void;

const slotsByPath = new Map<string, PathQueueSlot>();
const lastSyncedFingerprintByPath = new Map<string, string>();
const lastRemoteWriteAtByPath = new Map<string, number>();
const listeners = new Set<SaveSyncStatusListener>();

let dirtySaveSyncHandler: DirtySaveSyncHandler | null = null;
let browserListenersBound = false;
let manualSyncInFlight: Promise<SaveSyncStatus> | null = null;

let lastSyncedAt: string | null = null;
let lastError: string | null = null;
let lastRevision = 0;

function readDirtySavesFromStorage(): Set<string> {
  const result = new Set<string>();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(DIRTY_SAVES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === 'string' && item.trim().length > 0) {
              result.add(item.trim());
            }
          }
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return result;
}

const dirtySaveIds = readDirtySavesFromStorage();

function persistDirtySavesToStorage(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (dirtySaveIds.size === 0) {
        window.localStorage.removeItem(DIRTY_SAVES_STORAGE_KEY);
      } else {
        window.localStorage.setItem(
          DIRTY_SAVES_STORAGE_KEY,
          JSON.stringify(Array.from(dirtySaveIds)),
        );
      }
    }
  } catch {
    // Ignore storage write errors
  }
}

export function isQuotaExceededError(error: unknown): boolean {
  if (!error) return false;
  const code =
    typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code).toLowerCase()
      : '';
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    code === 'resource-exhausted' ||
    code === 'resource_exhausted' ||
    message.includes('quota limit exceeded') ||
    message.includes('quota exceeded') ||
    message.includes('resource_exhausted') ||
    message.includes('resource-exhausted') ||
    message.includes('free daily write units') ||
    message.includes('free daily read units')
  );
}

export function isPermissionDeniedError(error: unknown): boolean {
  if (!error) return false;
  const code =
    typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code).toLowerCase()
      : '';
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    code === 'permission-denied' ||
    code === 'permission_denied' ||
    message.includes('missing or insufficient permissions') ||
    message.includes('permission-denied') ||
    message.includes('permission_denied')
  );
}

export function isTransientNetworkError(error: unknown): boolean {
  if (!error) return false;
  if (isQuotaExceededError(error) || isPermissionDeniedError(error)) {
    return false;
  }
  const code =
    typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code).toLowerCase()
      : '';
  const message = error instanceof Error ? error.message : String(error);
  const lowerMessage = message.toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    code === 'cancelled' ||
    message.includes('HTTP error has no status') ||
    message.includes('RPC_ERROR') ||
    lowerMessage.includes('the client is offline') ||
    lowerMessage.includes('could not reach cloud firestore backend') ||
    lowerMessage.includes('network-request-failed') ||
    lowerMessage.includes('failed to fetch') ||
    lowerMessage.includes('networkerror') ||
    lowerMessage.includes('load failed') ||
    lowerMessage.includes('network cooldown')
  );
}

export function computeSavePayloadFingerprint(payload: unknown): string {
  try {
    if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
      const rest = { ...(payload as Record<string, unknown>) };
      delete rest.updatedAt;
      delete rest.saveRevision;
      return JSON.stringify(rest);
    }
    return JSON.stringify(payload);
  } catch {
    return String(Date.now());
  }
}

export function setLastSyncedFingerprint(docPath: string, fingerprint: string): void {
  lastSyncedFingerprintByPath.set(docPath, fingerprint);
}

export function getLastSyncedFingerprint(docPath: string): string | undefined {
  return lastSyncedFingerprintByPath.get(docPath);
}

export function deleteLastSyncedFingerprint(docPath: string): void {
  lastSyncedFingerprintByPath.delete(docPath);
}

export function recordKnownSyncedRevision(revision: number): void {
  if (typeof revision === 'number' && Number.isFinite(revision) && revision >= 0) {
    const rounded = Math.floor(revision);
    if (rounded > lastRevision) {
      lastRevision = rounded;
      emitStatus();
    }
  }
}

function getOrCreateSlot(docPath: string): PathQueueSlot {
  let slot = slotsByPath.get(docPath);
  if (!slot) {
    slot = {
      timerId: null,
      pendingTask: null,
      inFlightTask: null,
      queuedTasks: [],
    };
    slotsByPath.set(docPath, slot);
  }
  return slot;
}

function cleanupSlotIfEmpty(docPath: string, slot: PathQueueSlot): void {
  if (
    slot.timerId === null &&
    slot.pendingTask === null &&
    slot.inFlightTask === null &&
    slot.queuedTasks.length === 0
  ) {
    slotsByPath.delete(docPath);
  }
}

function resolveTaskWaiters(task: SaveWriteTask, result: SaveWriteResult): void {
  const waiters = task.waiters.splice(0, task.waiters.length);
  for (const waiter of waiters) {
    waiter.resolve(result);
  }
}

function hasActiveTasksForSave(saveId: string): boolean {
  for (const slot of slotsByPath.values()) {
    if (slot.pendingTask?.saveId === saveId) return true;
    if (slot.inFlightTask?.saveId === saveId) return true;
    if (slot.queuedTasks.some((t) => t.saveId === saveId)) return true;
  }
  return false;
}

function countQueueMetrics(): {
  inFlightCount: number;
  queuedOrPendingCount: number;
  representedDirtySaveIds: Set<string>;
} {
  let inFlightCount = 0;
  let queuedOrPendingCount = 0;
  const representedDirtySaveIds = new Set<string>();

  for (const slot of slotsByPath.values()) {
    if (slot.inFlightTask) {
      inFlightCount += 1;
      if (slot.inFlightTask.saveId) {
        representedDirtySaveIds.add(slot.inFlightTask.saveId);
      }
    }
    if (slot.pendingTask) {
      queuedOrPendingCount += 1;
      if (slot.pendingTask.saveId) {
        representedDirtySaveIds.add(slot.pendingTask.saveId);
      }
    }
    if (slot.queuedTasks.length > 0) {
      queuedOrPendingCount += slot.queuedTasks.length;
      for (const task of slot.queuedTasks) {
        if (task.saveId) {
          representedDirtySaveIds.add(task.saveId);
        }
      }
    }
  }

  return { inFlightCount, queuedOrPendingCount, representedDirtySaveIds };
}

function computeStatus(): SaveSyncStatus {
  const availability = getFirestoreAvailabilityState();
  const { inFlightCount, queuedOrPendingCount, representedDirtySaveIds } = countQueueMetrics();

  let unrepresentedDirtyCount = 0;
  for (const saveId of dirtySaveIds) {
    if (!representedDirtySaveIds.has(saveId)) {
      unrepresentedDirtyCount += 1;
    }
  }

  const pendingCount = inFlightCount + queuedOrPendingCount + unrepresentedDirtyCount;
  const hasUnsyncedChanges = dirtySaveIds.size > 0 || queuedOrPendingCount > 0 || inFlightCount > 0;

  let state: SaveSyncState;
  if (inFlightCount > 0) {
    state = 'syncing';
  } else if (availability === 'offline') {
    state = 'offline';
  } else if (availability === 'quota_exceeded') {
    state = 'quota_exceeded';
  } else if (lastError !== null) {
    state = 'error';
  } else if (hasUnsyncedChanges) {
    state = 'pending';
  } else if (lastSyncedAt !== null) {
    state = 'synced';
  } else {
    state = 'idle';
  }

  return {
    state,
    pendingCount,
    hasUnsyncedChanges,
    lastSyncedAt,
    lastError,
    lastRevision,
  };
}

let currentStatus: SaveSyncStatus = computeStatus();

function areStatusesEqual(a: SaveSyncStatus, b: SaveSyncStatus): boolean {
  return (
    a.state === b.state &&
    a.pendingCount === b.pendingCount &&
    a.hasUnsyncedChanges === b.hasUnsyncedChanges &&
    a.lastSyncedAt === b.lastSyncedAt &&
    a.lastError === b.lastError &&
    a.lastRevision === b.lastRevision
  );
}

function emitStatus(force = false): void {
  const next = computeStatus();
  if (!force && areStatusesEqual(currentStatus, next)) {
    return;
  }
  currentStatus = next;
  for (const listener of listeners) {
    try {
      listener(next);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function getSaveSyncStatus(): SaveSyncStatus {
  const next = computeStatus();
  currentStatus = next;
  return next;
}

export function subscribeSaveSyncStatus(listener: SaveSyncStatusListener): () => void {
  ensureBrowserListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function markSaveDirty(saveId: string): void {
  if (!saveId || saveId.trim().length === 0) return;
  const cleanId = saveId.trim();
  const changed = !dirtySaveIds.has(cleanId);
  if (changed) {
    dirtySaveIds.add(cleanId);
    persistDirtySavesToStorage();
  }
  emitStatus();
}

export function clearSaveDirty(saveId: string): void {
  if (!saveId || saveId.trim().length === 0) return;
  const cleanId = saveId.trim();
  if (dirtySaveIds.delete(cleanId)) {
    persistDirtySavesToStorage();
  }
  emitStatus();
}

export function isSaveDirty(saveId: string): boolean {
  if (!saveId || saveId.trim().length === 0) return false;
  return dirtySaveIds.has(saveId.trim());
}

export function getDirtySaveIds(): string[] {
  return Array.from(dirtySaveIds);
}

export function registerDirtySaveSyncHandler(handler: DirtySaveSyncHandler): void {
  dirtySaveSyncHandler = handler;
  ensureBrowserListeners();
}

function clearAllPendingTimers(): void {
  for (const [docPath, slot] of Array.from(slotsByPath.entries())) {
    if (slot.timerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(slot.timerId);
      slot.timerId = null;
    }
    if (slot.pendingTask) {
      const pending = slot.pendingTask;
      slot.pendingTask = null;
      resolveTaskWaiters(pending, {
        synced: false,
        skipped: true,
        availability: getFirestoreAvailabilityState(),
      });
    }
    cleanupSlotIfEmpty(docPath, slot);
  }
}

export function clearSaveQueueForPrefix(pathPrefix: string): void {
  for (const [docPath, slot] of Array.from(slotsByPath.entries())) {
    if (docPath === pathPrefix || docPath.startsWith(`${pathPrefix}/`)) {
      if (slot.timerId !== null && typeof window !== 'undefined') {
        window.clearTimeout(slot.timerId);
        slot.timerId = null;
      }
      if (slot.pendingTask) {
        const pending = slot.pendingTask;
        slot.pendingTask = null;
        resolveTaskWaiters(pending, { synced: false, superseded: true });
      }
      if (slot.queuedTasks.length > 0) {
        const queued = slot.queuedTasks.splice(0, slot.queuedTasks.length);
        for (const task of queued) {
          resolveTaskWaiters(task, { synced: false, superseded: true });
        }
      }
      cleanupSlotIfEmpty(docPath, slot);
    }
  }

  for (const key of Array.from(lastSyncedFingerprintByPath.keys())) {
    if (key === pathPrefix || key.startsWith(`${pathPrefix}/`)) {
      lastSyncedFingerprintByPath.delete(key);
    }
  }
  for (const key of Array.from(lastRemoteWriteAtByPath.keys())) {
    if (key === pathPrefix || key.startsWith(`${pathPrefix}/`)) {
      lastRemoteWriteAtByPath.delete(key);
    }
  }
  emitStatus();
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined') {
      window.setTimeout(resolve, ms);
    } else {
      setTimeout(resolve, ms);
    }
  });
}

async function executeTaskWithRetry(task: SaveWriteTask): Promise<SaveWriteResult> {
  const availability = getFirestoreAvailabilityState();
  if (availability !== 'available') {
    if (availability === 'quota_exceeded') {
      lastError = QUOTA_EXCEEDED_USER_MESSAGE;
    }
    return { synced: false, skipped: true, availability };
  }

  if (
    !task.bypassFingerprint &&
    task.writeKind === 'full' &&
    lastSyncedFingerprintByPath.get(task.docPath) === task.fingerprint
  ) {
    return { synced: true, skipped: true };
  }

  lastRemoteWriteAtByPath.set(task.docPath, Date.now());

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      lastError = 'اتصال اینترنت قطع است.';
      return { synced: false, availability: 'offline' };
    }

    try {
      const outcome = await task.writeFn();
      if (outcome && outcome.skipped) {
        return { synced: false, skipped: true };
      }
      markFirestoreNetworkSuccess();
      markFirestoreQuotaRecovered();
      lastRemoteWriteAtByPath.set(task.docPath, Date.now());
      if (task.writeKind === 'full') {
        lastSyncedFingerprintByPath.set(task.docPath, task.fingerprint);
      } else {
        lastSyncedFingerprintByPath.delete(task.docPath);
      }
      lastSyncedAt = new Date().toISOString();
      lastError = null;
      if (
        typeof task.revision === 'number' &&
        Number.isFinite(task.revision) &&
        task.revision > lastRevision
      ) {
        lastRevision = Math.floor(task.revision);
      }
      return { synced: true };
    } catch (error) {
      if (isQuotaExceededError(error)) {
        markFirestoreQuotaExceeded();
        lastError = QUOTA_EXCEEDED_USER_MESSAGE;
        clearAllPendingTimers();
        return { synced: false, error, availability: 'quota_exceeded' };
      }

      if (isPermissionDeniedError(error)) {
        lastError = error instanceof Error ? error.message : String(error);
        console.error(`Firestore ${task.errorLabel} permission error:`, {
          operationType: 'write',
          path: task.docPath,
          error: lastError,
        });
        return { synced: false, error };
      }

      if (isTransientNetworkError(error)) {
        const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (!isOfflineNow && attempt < RETRY_DELAYS_MS.length) {
          await sleepMs(RETRY_DELAYS_MS[attempt]);
          continue;
        }
        markFirestoreNetworkFailure();
        lastError = isOfflineNow
          ? 'اتصال اینترنت قطع است.'
          : error instanceof Error
            ? error.message
            : String(error);
        return { synced: false, error, availability: getFirestoreAvailabilityState() };
      }

      lastError = error instanceof Error ? error.message : String(error);
      console.error(`Firestore ${task.errorLabel} error:`, {
        path: task.docPath,
        error: lastError,
      });
      return { synced: false, error };
    }
  }

  return { synced: false, availability: getFirestoreAvailabilityState() };
}

function pushQueuedTask(slot: PathQueueSlot, task: SaveWriteTask): void {
  if (task.writeKind === 'full' && slot.queuedTasks.length > 0) {
    const tail = slot.queuedTasks[slot.queuedTasks.length - 1];
    if (tail.writeKind === 'full') {
      // جایگزینی آخرین نسخه کامل منتظر در صف با نسخه جدیدتر بدون از دست رفتن منتظران قبلی
      task.waiters.unshift(...tail.waiters);
      tail.waiters.length = 0;
      slot.queuedTasks[slot.queuedTasks.length - 1] = task;
      return;
    }
  }
  slot.queuedTasks.push(task);
}

function drainSlot(docPath: string): void {
  const slot = slotsByPath.get(docPath);
  if (!slot || slot.inFlightTask !== null) {
    return;
  }

  const nextTask = slot.queuedTasks.shift();
  if (!nextTask) {
    cleanupSlotIfEmpty(docPath, slot);
    emitStatus();
    return;
  }

  slot.inFlightTask = nextTask;
  emitStatus();

  void executeTaskWithRetry(nextTask).then((result) => {
    slot.inFlightTask = null;

    if (result.synced && nextTask.saveId && !hasActiveTasksForSave(nextTask.saveId)) {
      if (dirtySaveIds.delete(nextTask.saveId)) {
        persistDirtySavesToStorage();
      }
    }

    resolveTaskWaiters(nextTask, result);

    if (slot.queuedTasks.length > 0) {
      drainSlot(docPath);
    } else {
      cleanupSlotIfEmpty(docPath, slot);
      emitStatus();
    }
  });
}

function promotePendingToQueued(slot: PathQueueSlot): void {
  if (slot.timerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(slot.timerId);
    slot.timerId = null;
  }
  if (slot.pendingTask) {
    const pending = slot.pendingTask;
    slot.pendingTask = null;
    pushQueuedTask(slot, pending);
  }
}

export function enqueueSaveWrite(options: EnqueueSaveWriteOptions): Promise<SaveWriteResult> {
  ensureBrowserListeners();

  const {
    docPath,
    saveId,
    fingerprint,
    bypassFingerprint = false,
    revision,
    coalesceMs = DEFAULT_COALESCE_MS,
    immediate = false,
    writeKind = 'full',
    errorLabel,
    writeFn,
  } = options;

  const availability = getFirestoreAvailabilityState();
  if (availability !== 'available') {
    if (availability === 'quota_exceeded') {
      lastError = QUOTA_EXCEEDED_USER_MESSAGE;
    }
    emitStatus();
    return Promise.resolve({ synced: false, skipped: true, availability });
  }

  const slot = getOrCreateSlot(docPath);

  if (
    !bypassFingerprint &&
    writeKind === 'full' &&
    slot.inFlightTask === null &&
    slot.queuedTasks.length === 0 &&
    slot.pendingTask === null &&
    lastSyncedFingerprintByPath.get(docPath) === fingerprint
  ) {
    if (saveId && isSaveDirty(saveId) && !hasActiveTasksForSave(saveId)) {
      clearSaveDirty(saveId);
    }
    cleanupSlotIfEmpty(docPath, slot);
    return Promise.resolve({ synced: true, skipped: true });
  }

  const task: SaveWriteTask = {
    docPath,
    saveId,
    fingerprint,
    bypassFingerprint,
    revision,
    writeKind,
    errorLabel,
    writeFn,
    waiters: [],
  };

  // اگر نوشتن جزئی است و یک نوشتن کامل روی تایمر منتظر داریم، ابتدا نوشتن کامل وارد صف می‌شود تا ترتیب نسخه (saveRevision) حفظ شود
  if (writeKind === 'partial' && slot.pendingTask !== null) {
    promotePendingToQueued(slot);
  }

  const lastWriteAt = lastRemoteWriteAtByPath.get(docPath) ?? 0;
  const elapsed = Date.now() - lastWriteAt;
  const shouldExecuteNow =
    immediate ||
    writeKind === 'partial' ||
    coalesceMs <= 0 ||
    elapsed >= coalesceMs ||
    typeof window === 'undefined';

  if (shouldExecuteNow) {
    if (writeKind === 'full' && slot.pendingTask !== null) {
      // لغو تایمر معوق قبلی و جایگزینی با نسخه جدیدتر
      if (slot.timerId !== null && typeof window !== 'undefined') {
        window.clearTimeout(slot.timerId);
        slot.timerId = null;
      }
      const replaced = slot.pendingTask;
      slot.pendingTask = null;
      task.waiters.push(...replaced.waiters);
      replaced.waiters.length = 0;
    }

    const completionPromise = new Promise<SaveWriteResult>((resolve) => {
      task.waiters.push({ resolve });
    });

    pushQueuedTask(slot, task);
    drainSlot(docPath);
    emitStatus();

    return immediate ? completionPromise : Promise.resolve({ synced: false, queued: true });
  }

  // حالت تجمیع‌شده (Coalesced): لغو تایمر قبلی و ثبت آخرین نسخه روی تایمر
  if (slot.timerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(slot.timerId);
    slot.timerId = null;
  }
  if (slot.pendingTask !== null) {
    const previous = slot.pendingTask;
    slot.pendingTask = null;
    resolveTaskWaiters(previous, { synced: false, superseded: true });
  }

  const delayMs = Math.max(1000, coalesceMs - elapsed);
  slot.pendingTask = task;
  slot.timerId = window.setTimeout(() => {
    slot.timerId = null;
    if (slot.pendingTask === task) {
      slot.pendingTask = null;
      pushQueuedTask(slot, task);
      drainSlot(docPath);
    }
  }, delayMs);

  emitStatus();
  return Promise.resolve({ synced: false, queued: true });
}

export async function flushAllPendingSaveWrites(): Promise<void> {
  if (!isFirestoreWriteAvailable()) {
    emitStatus();
    return;
  }

  const waitPromises: Array<Promise<SaveWriteResult>> = [];

  for (const [docPath, slot] of Array.from(slotsByPath.entries())) {
    if (slot.pendingTask !== null) {
      const pending = slot.pendingTask;
      const promise = new Promise<SaveWriteResult>((resolve) => {
        pending.waiters.push({ resolve });
      });
      waitPromises.push(promise);
      promotePendingToQueued(slot);
      drainSlot(docPath);
    } else if (slot.queuedTasks.length > 0) {
      const lastQueued = slot.queuedTasks[slot.queuedTasks.length - 1];
      const promise = new Promise<SaveWriteResult>((resolve) => {
        lastQueued.waiters.push({ resolve });
      });
      waitPromises.push(promise);
      drainSlot(docPath);
    } else if (slot.inFlightTask !== null) {
      const inFlight = slot.inFlightTask;
      const promise = new Promise<SaveWriteResult>((resolve) => {
        inFlight.waiters.push({ resolve });
      });
      waitPromises.push(promise);
    }
  }

  emitStatus();

  if (waitPromises.length > 0) {
    await Promise.allSettled(waitPromises);
  }
}

export async function triggerManualSync(): Promise<SaveSyncStatus> {
  ensureBrowserListeners();

  if (manualSyncInFlight) {
    return manualSyncInFlight;
  }

  const run = async (): Promise<SaveSyncStatus> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      emitStatus(true);
      return getSaveSyncStatus();
    }

    clearFirestoreNetworkCooldown();

    const availability = getFirestoreAvailabilityState();
    if (availability !== 'available') {
      if (availability === 'quota_exceeded') {
        lastError = QUOTA_EXCEEDED_USER_MESSAGE;
      }
      emitStatus(true);
      return getSaveSyncStatus();
    }

    lastError = null;
    emitStatus();

    // ۱. ابتدا تمام تایمرها و صف‌های فعال در حافظه را تخلیه کن
    await flushAllPendingSaveWrites();

    // ۲. سپس برای هر ذخیره dirty باقی‌مانده، callback همگام‌سازی را اجرا کن
    const remainingDirty = getDirtySaveIds();
    if (remainingDirty.length > 0 && dirtySaveSyncHandler) {
      for (const saveId of remainingDirty) {
        if (!isFirestoreWriteAvailable()) {
          break;
        }
        try {
          await dirtySaveSyncHandler(saveId);
        } catch (error) {
          lastError = error instanceof Error ? error.message : String(error);
        }
      }
      await flushAllPendingSaveWrites();
    }

    emitStatus(true);
    return getSaveSyncStatus();
  };

  manualSyncInFlight = run().finally(() => {
    manualSyncInFlight = null;
  });

  return manualSyncInFlight;
}

function handleBrowserOnline(): void {
  clearFirestoreNetworkCooldown();
  if (lastError === 'اتصال اینترنت قطع است.') {
    lastError = null;
  }
  emitStatus(true);
  void triggerManualSync();
}

function handleBrowserOffline(): void {
  emitStatus(true);
}

function handleVisibilityChange(): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    // تخلیه صف بدون پاک کردن پرچم dirty تا پیش از تأیید موفقیت شبکه
    void flushAllPendingSaveWrites();
  }
}

function handlePageHide(): void {
  // تخلیه صف بدون پاک کردن پرچم dirty تا پیش از تأیید موفقیت شبکه
  void flushAllPendingSaveWrites();
}

function handleBeforeUnload(event: BeforeUnloadEvent): void {
  const status = computeStatus();
  const { inFlightCount } = countQueueMetrics();
  if (status.hasUnsyncedChanges || inFlightCount > 0) {
    event.preventDefault();
    event.returnValue = '';
  }
}

function ensureBrowserListeners(): void {
  if (browserListenersBound || typeof window === 'undefined') {
    return;
  }
  browserListenersBound = true;

  window.addEventListener('online', handleBrowserOnline);
  window.addEventListener('offline', handleBrowserOffline);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }
  window.addEventListener('pagehide', handlePageHide);
  window.addEventListener('beforeunload', handleBeforeUnload);
}

ensureBrowserListeners();
