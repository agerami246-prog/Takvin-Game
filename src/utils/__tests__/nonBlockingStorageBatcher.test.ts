import { describe, it, expect, beforeEach } from 'vitest';
import {
  MAX_WRITES_PER_SLICE,
  flushNonBlockingStorageSlice,
  flushNonBlockingStorageSync,
  getPendingStorageWriteCount,
  readNonBlockingStorageItem,
  resetNonBlockingStorageBatcherForTests,
  scheduleNonBlockingStorageSet,
} from '../nonBlockingStorageBatcher';

describe('nonBlockingStorageBatcher', () => {
  beforeEach(() => {
    resetNonBlockingStorageBatcherForTests();
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('coalesces repeated writes to the same key and preserves read-after-write consistency', () => {
    scheduleNonBlockingStorageSet('takvin_test_k1', '{"v":1}');
    scheduleNonBlockingStorageSet('takvin_test_k1', '{"v":2}');
    scheduleNonBlockingStorageSet('takvin_test_k1', '{"v":3}');

    expect(getPendingStorageWriteCount()).toBe(1);
    expect(readNonBlockingStorageItem('takvin_test_k1')).toBe('{"v":3}');

    const written = flushNonBlockingStorageSync();
    expect(written).toBe(1);
    expect(getPendingStorageWriteCount()).toBe(0);
  });

  it('skips redundant disk writes when payload is identical to last committed value', () => {
    scheduleNonBlockingStorageSet('takvin_test_same', '{"ok":true}');
    expect(flushNonBlockingStorageSync()).toBe(1);

    // Re-scheduling identical string must be a zero-I/O no-op
    scheduleNonBlockingStorageSet('takvin_test_same', '{"ok":true}');
    expect(getPendingStorageWriteCount()).toBe(0);
    expect(flushNonBlockingStorageSync()).toBe(0);
  });

  it('flushes at most MAX_WRITES_PER_SLICE keys per idle slice to keep frames under budget', () => {
    for (let i = 0; i < 10; i += 1) {
      scheduleNonBlockingStorageSet(`takvin_slice_${i}`, `{"i":${i}}`);
    }
    expect(getPendingStorageWriteCount()).toBe(10);

    const firstSlice = flushNonBlockingStorageSlice();
    expect(firstSlice).toBe(MAX_WRITES_PER_SLICE);
    expect(getPendingStorageWriteCount()).toBe(10 - MAX_WRITES_PER_SLICE);

    const remaining = flushNonBlockingStorageSync();
    expect(remaining).toBe(10 - MAX_WRITES_PER_SLICE);
    expect(getPendingStorageWriteCount()).toBe(0);
  });
});
