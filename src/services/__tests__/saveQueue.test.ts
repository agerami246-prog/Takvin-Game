import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FirestoreAvailabilityState } from '../../../firebase';

interface MockFirebaseState {
  networkCooldown: boolean;
  quotaExceeded: boolean;
}

const mockFirebaseState: MockFirebaseState = {
  networkCooldown: false,
  quotaExceeded: false,
};

function computeMockAvailability(): FirestoreAvailabilityState {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'offline';
  }
  if (mockFirebaseState.quotaExceeded) {
    return 'quota_exceeded';
  }
  if (mockFirebaseState.networkCooldown) {
    return 'network_cooldown';
  }
  return 'available';
}

vi.mock('../../../firebase', () => ({
  getFirestoreAvailabilityState: () => computeMockAvailability(),
  isFirestoreWriteAvailable: () => computeMockAvailability() === 'available',
  clearFirestoreNetworkCooldown: () => {
    mockFirebaseState.networkCooldown = false;
  },
  markFirestoreNetworkFailure: () => {
    mockFirebaseState.networkCooldown = true;
  },
  markFirestoreNetworkSuccess: () => {
    mockFirebaseState.networkCooldown = false;
  },
  markFirestoreQuotaExceeded: () => {
    mockFirebaseState.quotaExceeded = true;
  },
  markFirestoreQuotaRecovered: () => {
    mockFirebaseState.quotaExceeded = false;
  },
}));

type EventHandler = (event?: unknown) => void;

interface MockBrowserEnv {
  storage: Map<string, string>;
  setOnline: (online: boolean) => void;
  dispatchWindowEvent: (eventName: string, event?: unknown) => void;
  dispatchDocumentEvent: (eventName: string, event?: unknown) => void;
  setVisibilityState: (state: 'visible' | 'hidden') => void;
  cleanup: () => void;
}

function installLightweightBrowserMock(): MockBrowserEnv {
  const storage = new Map<string, string>();
  const windowListeners = new Map<string, Set<EventHandler>>();
  const documentListeners = new Map<string, Set<EventHandler>>();
  let isOnline = true;
  let visibilityState: 'visible' | 'hidden' = 'visible';

  const localStorageMock = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, String(value));
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
    clear: () => {
      storage.clear();
    },
  };

  const windowMock = {
    localStorage: localStorageMock,
    setTimeout: ((...args: Parameters<typeof setTimeout>) =>
      globalThis.setTimeout(...args)) as unknown as typeof window.setTimeout,
    clearTimeout: ((id: number) =>
      globalThis.clearTimeout(id)) as unknown as typeof window.clearTimeout,
    addEventListener: (type: string, handler: EventHandler) => {
      let set = windowListeners.get(type);
      if (!set) {
        set = new Set();
        windowListeners.set(type, set);
      }
      set.add(handler);
    },
    removeEventListener: (type: string, handler: EventHandler) => {
      windowListeners.get(type)?.delete(handler);
    },
  };

  const documentMock = {
    get visibilityState() {
      return visibilityState;
    },
    addEventListener: (type: string, handler: EventHandler) => {
      let set = documentListeners.get(type);
      if (!set) {
        set = new Set();
        documentListeners.set(type, set);
      }
      set.add(handler);
    },
    removeEventListener: (type: string, handler: EventHandler) => {
      documentListeners.get(type)?.delete(handler);
    },
  };

  const navigatorMock = {
    get onLine() {
      return isOnline;
    },
  };

  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: windowMock,
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    writable: true,
    value: documentMock,
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    writable: true,
    value: navigatorMock,
  });

  return {
    storage,
    setOnline: (online: boolean) => {
      isOnline = online;
    },
    dispatchWindowEvent: (eventName: string, event?: unknown) => {
      for (const handler of windowListeners.get(eventName) ?? []) {
        handler(event);
      }
    },
    dispatchDocumentEvent: (eventName: string, event?: unknown) => {
      for (const handler of documentListeners.get(eventName) ?? []) {
        handler(event);
      }
    },
    setVisibilityState: (state: 'visible' | 'hidden') => {
      visibilityState = state;
    },
    cleanup: () => {
      if (originalWindow) {
        Object.defineProperty(globalThis, 'window', originalWindow);
      } else {
        delete (globalThis as Record<string, unknown>).window;
      }
      if (originalDocument) {
        Object.defineProperty(globalThis, 'document', originalDocument);
      } else {
        delete (globalThis as Record<string, unknown>).document;
      }
      if (originalNavigator) {
        Object.defineProperty(globalThis, 'navigator', originalNavigator);
      } else {
        delete (globalThis as Record<string, unknown>).navigator;
      }
    },
  };
}

function createDeferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flushMicrotasks(rounds = 8): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve();
  }
}

type SaveQueueModule = typeof import('../saveQueue');

describe('saveQueue', () => {
  let env: MockBrowserEnv;
  let saveQueue: SaveQueueModule;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
    mockFirebaseState.networkCooldown = false;
    mockFirebaseState.quotaExceeded = false;
    env = installLightweightBrowserMock();
    vi.resetModules();
    saveQueue = await import('../saveQueue');
  });

  afterEach(() => {
    vi.useRealTimers();
    env.cleanup();
  });

  it('serializes writes on the same docPath so B waits for in-flight A and never runs concurrently', async () => {
    const events: string[] = [];
    let activeCount = 0;
    let maxConcurrent = 0;

    const deferredA = createDeferred<void>();
    const deferredB = createDeferred<void>();

    const writeA = vi.fn(async () => {
      activeCount += 1;
      maxConcurrent = Math.max(maxConcurrent, activeCount);
      events.push('A:start');
      await deferredA.promise;
      events.push('A:end');
      activeCount -= 1;
    });

    const writeB = vi.fn(async () => {
      activeCount += 1;
      maxConcurrent = Math.max(maxConcurrent, activeCount);
      events.push('B:start');
      await deferredB.promise;
      events.push('B:end');
      activeCount -= 1;
    });

    const promiseA = saveQueue.enqueueSaveWrite({
      docPath: 'gameSaves/save_u1',
      saveId: 'save_u1',
      fingerprint: 'fp_A',
      revision: 1,
      immediate: true,
      errorLabel: 'writeA',
      writeFn: writeA,
    });

    expect(writeA).toHaveBeenCalledTimes(1);
    expect(saveQueue.getSaveSyncStatus().state).toBe('syncing');

    const promiseB = saveQueue.enqueueSaveWrite({
      docPath: 'gameSaves/save_u1',
      saveId: 'save_u1',
      fingerprint: 'fp_B',
      revision: 2,
      immediate: true,
      errorLabel: 'writeB',
      writeFn: writeB,
    });

    await flushMicrotasks();
    // B must wait while A is in-flight
    expect(writeB).toHaveBeenCalledTimes(0);
    expect(maxConcurrent).toBe(1);

    deferredA.resolve();
    const resA = await promiseA;
    expect(resA.synced).toBe(true);

    await flushMicrotasks();
    // Now B starts strictly after A completed
    expect(writeB).toHaveBeenCalledTimes(1);
    expect(maxConcurrent).toBe(1);

    deferredB.resolve();
    const resB = await promiseB;
    expect(resB.synced).toBe(true);

    expect(events).toEqual(['A:start', 'A:end', 'B:start', 'B:end']);
    expect(maxConcurrent).toBe(1);
    expect(saveQueue.getSaveSyncStatus().state).toBe('synced');
    expect(saveQueue.getSaveSyncStatus().lastRevision).toBe(2);
  });

  it('deduplicates identical payload fingerprints ignoring updatedAt/saveRevision and coalesces rapid writes within coalesceMs', async () => {
    const fp1 = saveQueue.computeSavePayloadFingerprint({
      id: 'save_u1',
      gold: 500,
      updatedAt: '2026-06-15T12:00:00.000Z',
      saveRevision: 1,
    });
    const fp2 = saveQueue.computeSavePayloadFingerprint({
      id: 'save_u1',
      gold: 500,
      updatedAt: '2026-06-15T12:05:00.000Z',
      saveRevision: 2,
    });
    expect(fp1).toBe(fp2);

    const writeFirst = vi.fn(async () => undefined);
    const writeDuplicate = vi.fn(async () => undefined);

    const firstRes = await saveQueue.enqueueSaveWrite({
      docPath: 'gameSaves/save_u1',
      saveId: 'save_u1',
      fingerprint: fp1,
      revision: 1,
      immediate: true,
      errorLabel: 'initialWrite',
      writeFn: writeFirst,
    });
    expect(firstRes.synced).toBe(true);
    expect(writeFirst).toHaveBeenCalledTimes(1);

    // Same content with only updatedAt/saveRevision changed -> skipped without remote write
    const dupRes = await saveQueue.enqueueSaveWrite({
      docPath: 'gameSaves/save_u1',
      saveId: 'save_u1',
      fingerprint: fp2,
      revision: 2,
      immediate: true,
      errorLabel: 'duplicateWrite',
      writeFn: writeDuplicate,
    });
    expect(dupRes).toEqual({ synced: true, skipped: true });
    expect(writeDuplicate).not.toHaveBeenCalled();

    // Now enqueue 3 rapid distinct changes within coalesceMs (10s) -> only latest should be sent
    const writeV2 = vi.fn(async () => undefined);
    const writeV3 = vi.fn(async () => undefined);
    const writeV4 = vi.fn(async () => undefined);

    await saveQueue.enqueueSaveWrite({
      docPath: 'gameSaves/save_u1',
      saveId: 'save_u1',
      fingerprint: 'fp_v2',
      revision: 3,
      coalesceMs: 10_000,
      immediate: false,
      errorLabel: 'v2',
      writeFn: writeV2,
    });
    await vi.advanceTimersByTimeAsync(1000);

    await saveQueue.enqueueSaveWrite({
      docPath: 'gameSaves/save_u1',
      saveId: 'save_u1',
      fingerprint: 'fp_v3',
      revision: 4,
      coalesceMs: 10_000,
      immediate: false,
      errorLabel: 'v3',
      writeFn: writeV3,
    });
    await vi.advanceTimersByTimeAsync(1000);

    await saveQueue.enqueueSaveWrite({
      docPath: 'gameSaves/save_u1',
      saveId: 'save_u1',
      fingerprint: 'fp_v4',
      revision: 5,
      coalesceMs: 10_000,
      immediate: false,
      errorLabel: 'v4',
      writeFn: writeV4,
    });

    // Still inside coalesce window -> nothing sent yet
    expect(writeV2).not.toHaveBeenCalled();
    expect(writeV3).not.toHaveBeenCalled();
    expect(writeV4).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(10_000);
    await flushMicrotasks();

    expect(writeV2).not.toHaveBeenCalled();
    expect(writeV3).not.toHaveBeenCalled();
    expect(writeV4).toHaveBeenCalledTimes(1);
    expect(saveQueue.getLastSyncedFingerprint('gameSaves/save_u1')).toBe('fp_v4');
  });

  it('cancels pending coalesced timer and flushes immediately when immediate: true is passed', async () => {
    const initialWrite = vi.fn(async () => undefined);
    await saveQueue.enqueueSaveWrite({
      docPath: 'gameSaves/save_u2',
      saveId: 'save_u2',
      fingerprint: 'fp_1',
      revision: 1,
      immediate: true,
      errorLabel: 'init',
      writeFn: initialWrite,
    });

    const deferredWrite = vi.fn(async () => undefined);
    const immediateWrite = vi.fn(async () => undefined);

    await saveQueue.enqueueSaveWrite({
      docPath: 'gameSaves/save_u2',
      saveId: 'save_u2',
      fingerprint: 'fp_2',
      revision: 2,
      coalesceMs: 30_000,
      immediate: false,
      errorLabel: 'deferred',
      writeFn: deferredWrite,
    });

    expect(deferredWrite).not.toHaveBeenCalled();

    const immediateResult = await saveQueue.enqueueSaveWrite({
      docPath: 'gameSaves/save_u2',
      saveId: 'save_u2',
      fingerprint: 'fp_3',
      revision: 3,
      coalesceMs: 30_000,
      immediate: true,
      errorLabel: 'urgent',
      writeFn: immediateWrite,
    });

    expect(immediateResult.synced).toBe(true);
    expect(immediateWrite).toHaveBeenCalledTimes(1);

    // Advancing past the old coalesce window must never execute the cancelled task
    await vi.advanceTimersByTimeAsync(60_000);
    await flushMicrotasks();
    expect(deferredWrite).not.toHaveBeenCalled();
  });

  it('retries transient network errors with exponential backoff (800ms, 2400ms) and succeeds on recovery', async () => {
    let attempts = 0;
    const flakyWrite = vi.fn(async () => {
      attempts += 1;
      if (attempts <= 2) {
        const err = Object.assign(new Error('RPC_ERROR HTTP error has no status'), {
          code: 'unavailable',
        });
        throw err;
      }
    });

    const resultPromise = saveQueue.enqueueSaveWrite({
      docPath: 'gameSaves/save_retry',
      saveId: 'save_retry',
      fingerprint: 'fp_retry',
      revision: 1,
      immediate: true,
      errorLabel: 'flakyWrite',
      writeFn: flakyWrite,
    });

    await flushMicrotasks();
    expect(flakyWrite).toHaveBeenCalledTimes(1);

    // First backoff: 800ms
    await vi.advanceTimersByTimeAsync(799);
    expect(flakyWrite).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await flushMicrotasks();
    expect(flakyWrite).toHaveBeenCalledTimes(2);

    // Second backoff: 2400ms
    await vi.advanceTimersByTimeAsync(2399);
    expect(flakyWrite).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    await flushMicrotasks();
    expect(flakyWrite).toHaveBeenCalledTimes(3);

    const result = await resultPromise;
    expect(result.synced).toBe(true);
    expect(saveQueue.getSaveSyncStatus().state).toBe('synced');
  });

  it('does not retry permission-denied or resource-exhausted errors and sets error / quota_exceeded state', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    // 1. permission-denied -> no retry, state === 'error'
    const permWrite = vi.fn(async () => {
      throw Object.assign(new Error('Missing or insufficient permissions'), {
        code: 'permission-denied',
      });
    });

    const permRes = await saveQueue.enqueueSaveWrite({
      docPath: 'gameSaves/save_perm',
      saveId: 'save_perm',
      fingerprint: 'fp_perm',
      revision: 1,
      immediate: true,
      errorLabel: 'permWrite',
      writeFn: permWrite,
    });

    expect(permRes.synced).toBe(false);
    expect(permWrite).toHaveBeenCalledTimes(1);
    expect(saveQueue.getSaveSyncStatus().state).toBe('error');

    // 2. resource-exhausted -> no retry, state === 'quota_exceeded'
    const quotaWrite = vi.fn(async () => {
      throw Object.assign(new Error('Quota limit exceeded'), {
        code: 'resource-exhausted',
      });
    });

    const quotaRes = await saveQueue.enqueueSaveWrite({
      docPath: 'gameSaves/save_quota',
      saveId: 'save_quota',
      fingerprint: 'fp_quota',
      revision: 2,
      immediate: true,
      errorLabel: 'quotaWrite',
      writeFn: quotaWrite,
    });

    expect(quotaRes.synced).toBe(false);
    expect(quotaRes.availability).toBe('quota_exceeded');
    expect(quotaWrite).toHaveBeenCalledTimes(1);
    expect(saveQueue.getSaveSyncStatus().state).toBe('quota_exceeded');

    consoleErrorSpy.mockRestore();
  });

  it('persists dirty saveId in takvin_dirty_saves_v1 while offline, retains dirty flag until confirmed, and auto-syncs on online event', async () => {
    env.setOnline(false);

    const saveId = 'save_offline_user';
    saveQueue.markSaveDirty(saveId);

    const offlineWrite = vi.fn(async () => undefined);
    const offlineRes = await saveQueue.enqueueSaveWrite({
      docPath: `gameSaves/${saveId}`,
      saveId,
      fingerprint: 'fp_offline',
      revision: 1,
      immediate: true,
      errorLabel: 'offlineWrite',
      writeFn: offlineWrite,
    });

    expect(offlineRes).toEqual({
      synced: false,
      skipped: true,
      availability: 'offline',
    });
    expect(offlineWrite).not.toHaveBeenCalled();
    expect(saveQueue.isSaveDirty(saveId)).toBe(true);
    expect(JSON.parse(env.storage.get(saveQueue.DIRTY_SAVES_STORAGE_KEY) ?? '[]')).toEqual([
      saveId,
    ]);
    expect(saveQueue.getSaveSyncStatus().state).toBe('offline');
    expect(saveQueue.getSaveSyncStatus().hasUnsyncedChanges).toBe(true);

    // Tab hide while offline must NOT clear dirty flag before network confirmation
    env.setVisibilityState('hidden');
    env.dispatchDocumentEvent('visibilitychange');
    await flushMicrotasks();
    expect(saveQueue.isSaveDirty(saveId)).toBe(true);
    expect(JSON.parse(env.storage.get(saveQueue.DIRTY_SAVES_STORAGE_KEY) ?? '[]')).toEqual([
      saveId,
    ]);

    // Register dirty sync handler that performs an actual confirmed write when back online
    const onlineWrite = vi.fn(async () => undefined);
    const syncHandler = vi.fn(async (dirtyId: string) => {
      const res = await saveQueue.enqueueSaveWrite({
        docPath: `gameSaves/${dirtyId}`,
        saveId: dirtyId,
        fingerprint: 'fp_online_confirmed',
        revision: 2,
        immediate: true,
        errorLabel: 'dirtySync',
        writeFn: onlineWrite,
      });
      return res.synced;
    });

    saveQueue.registerDirtySaveSyncHandler(syncHandler);

    // Go back online and fire window 'online' event
    env.setOnline(true);
    env.dispatchWindowEvent('online');
    await flushMicrotasks(16);

    expect(syncHandler).toHaveBeenCalledTimes(1);
    expect(syncHandler).toHaveBeenCalledWith(saveId);
    expect(onlineWrite).toHaveBeenCalledTimes(1);
    expect(saveQueue.isSaveDirty(saveId)).toBe(false);
    expect(env.storage.get(saveQueue.DIRTY_SAVES_STORAGE_KEY)).toBeUndefined();
    expect(saveQueue.getSaveSyncStatus().state).toBe('synced');
    expect(saveQueue.getSaveSyncStatus().hasUnsyncedChanges).toBe(false);
  });

  it('preserves dirty state and avoids logging errors when writeFn returns { skipped: true }', async () => {
    const saveId = 'save_skipped_auth';
    const docPath = `gameSaves/${saveId}`;
    saveQueue.markSaveDirty(saveId);

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const skippedWrite = vi.fn(async () => ({ skipped: true }));

    const result = await saveQueue.enqueueSaveWrite({
      docPath,
      saveId,
      fingerprint: 'fp_skipped',
      revision: 3,
      immediate: true,
      errorLabel: 'saveGameState',
      writeFn: skippedWrite,
    });

    expect(result).toEqual({ synced: false, skipped: true });
    expect(skippedWrite).toHaveBeenCalledTimes(1);
    expect(saveQueue.isSaveDirty(saveId)).toBe(true);
    expect(saveQueue.getLastSyncedFingerprint(docPath)).toBeUndefined();
    expect(consoleErrorSpy).not.toHaveBeenCalled();

    consoleErrorSpy.mockRestore();
  });
});
