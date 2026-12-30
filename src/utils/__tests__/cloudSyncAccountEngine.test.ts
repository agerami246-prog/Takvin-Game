import { describe, expect, it } from 'vitest';
import {
  DOMESTIC_SERVERS,
  createInitialCloudSyncState,
  evaluateCloudSyncSummary,
  registerArchitectAccount,
  restoreSaveFromCloud,
  selectDomesticServer,
  signOutArchitectAccount,
  syncSaveToCloud,
  toggleAutoCloudSync,
  type CloudSlotIndex,
  type DomesticServerId,
} from '../cloudSyncAccountEngine';

describe('cloudSyncAccountEngine', () => {
  it('1. initializes guest state with 3 empty slots and 3 VPN-free domestic servers', () => {
    const state = createInitialCloudSyncState();

    expect(state.account.signedIn).toBe(false);
    expect(state.account.architectTag).toBe('');
    expect(state.account.displayName).toBe('');
    expect(state.account.accountLevel).toBe(1);
    expect(state.selectedServerId).toBe('tehran_core');
    expect(state.autoSyncEnabled).toBe(true);
    expect(state.totalSyncs).toBe(0);
    expect(state.lastSyncedYear).toBe(0);
    expect(state.recentLogs).toEqual([]);
    expect(state.slots).toHaveLength(3);
    expect(state.slots.map((s) => s.slot)).toEqual([1, 2, 3]);
    expect(state.slots.every((s) => !s.occupied && s.revision === 0)).toBe(true);

    expect(DOMESTIC_SERVERS).toHaveLength(3);
    expect(DOMESTIC_SERVERS.every((s) => s.vpnFree === true)).toBe(true);
    expect(DOMESTIC_SERVERS.map((s) => s.id)).toEqual([
      'tehran_core',
      'tabriz_edge',
      'mashhad_relay',
    ]);
  });

  it('2. registers an architect account with deterministic #ARC- tag and rejects invalid short/empty names', () => {
    const initial = createInitialCloudSyncState();

    const emptyAttempt = registerArchitectAccount(initial, '   ', 120, 42);
    expect(emptyAttempt.success).toBe(false);
    expect(emptyAttempt.updatedState.account.signedIn).toBe(false);

    const shortAttempt = registerArchitectAccount(initial, 'A', 120, 42);
    expect(shortAttempt.success).toBe(false);

    const longAttempt = registerArchitectAccount(
      initial,
      'A'.repeat(25),
      120,
      42,
    );
    expect(longAttempt.success).toBe(false);

    const regA = registerArchitectAccount(initial, '  کورش کیهانی  ', 120, 777);
    const regB = registerArchitectAccount(initial, 'کورش کیهانی', 120, 777);

    expect(regA.success).toBe(true);
    expect(regA.updatedState.account.signedIn).toBe(true);
    expect(regA.updatedState.account.displayName).toBe('کورش کیهانی');
    expect(regA.updatedState.account.architectTag).toMatch(/^#ARC-\d{4}$/);
    expect(regA.updatedState.account.architectTag).toBe(
      regB.updatedState.account.architectTag,
    );
    expect(regA.updatedState.recentLogs).toHaveLength(1);

    // Rename preserves existing architectTag
    const renamed = registerArchitectAccount(
      regA.updatedState,
      'Cyrus Prime',
      125,
      999,
    );
    expect(renamed.success).toBe(true);
    expect(renamed.updatedState.account.displayName).toBe('Cyrus Prime');
    expect(renamed.updatedState.account.architectTag).toBe(
      regA.updatedState.account.architectTag,
    );
  });

  it('3. signs out architect account cleanly while preserving cloud save slots intact', () => {
    const initial = createInitialCloudSyncState();
    const guestSignOut = signOutArchitectAccount(initial, 100);
    expect(guestSignOut.success).toBe(false);

    const reg = registerArchitectAccount(initial, 'آرش', 100, 123);
    const synced = syncSaveToCloud(
      reg.updatedState,
      1,
      { saveYear: 105, empirePower: 4200, gold: 800, population: 12000 },
      55,
    );
    expect(synced.success).toBe(true);

    const signedOut = signOutArchitectAccount(synced.updatedState, 110);
    expect(signedOut.success).toBe(true);
    expect(signedOut.updatedState.account.signedIn).toBe(false);
    expect(signedOut.updatedState.account.architectTag).toBe('');
    expect(signedOut.updatedState.slots[0].occupied).toBe(true);
    expect(signedOut.updatedState.slots[0].saveYear).toBe(105);
    expect(signedOut.updatedState.slots[0].checksum).toBe(
      synced.updatedState.slots[0].checksum,
    );
  });

  it('4. switches domestic servers for valid IDs and guards against invalid server IDs', () => {
    const initial = createInitialCloudSyncState();

    const validSwitch = selectDomesticServer(initial, 'tabriz_edge');
    expect(validSwitch.success).toBe(true);
    expect(validSwitch.updatedState.selectedServerId).toBe('tabriz_edge');
    expect(validSwitch.server.baseLatencyMs).toBe(24);
    expect(validSwitch.server.vpnFree).toBe(true);

    const invalidSwitch = selectDomesticServer(
      validSwitch.updatedState,
      'unknown_node' as DomesticServerId,
    );
    expect(invalidSwitch.success).toBe(false);
    expect(invalidSwitch.updatedState.selectedServerId).toBe('tabriz_edge');
  });

  it('5. toggles auto-cloud sync immutably', () => {
    const initial = createInitialCloudSyncState();
    expect(initial.autoSyncEnabled).toBe(true);

    const firstToggle = toggleAutoCloudSync(initial);
    expect(firstToggle.autoSyncEnabled).toBe(false);
    expect(firstToggle.updatedState.autoSyncEnabled).toBe(false);
    expect(initial.autoSyncEnabled).toBe(true);

    const secondToggle = toggleAutoCloudSync(firstToggle.updatedState);
    expect(secondToggle.autoSyncEnabled).toBe(true);
    expect(secondToggle.updatedState.autoSyncEnabled).toBe(true);
  });

  it('6. syncs save snapshot to cloud with deterministic checksum, revision increment, and 10-entry log cap', () => {
    const initial = createInitialCloudSyncState();
    let current = registerArchitectAccount(initial, 'معمار یکم', 10, 101).updatedState;
    current = selectDomesticServer(current, 'mashhad_relay').updatedState;

    const firstSync = syncSaveToCloud(
      current,
      2,
      { saveYear: 50, empirePower: 1500, gold: 400, population: 6000 },
      88,
    );
    expect(firstSync.success).toBe(true);
    expect(firstSync.syncedSlot?.occupied).toBe(true);
    expect(firstSync.syncedSlot?.revision).toBe(1);
    expect(firstSync.syncedSlot?.serverId).toBe('mashhad_relay');
    expect(firstSync.syncedSlot?.checksum.length).toBeGreaterThanOrEqual(6);

    // Deterministic checksum check with identical inputs
    const firstSyncRepeat = syncSaveToCloud(
      current,
      2,
      { saveYear: 50, empirePower: 1500, gold: 400, population: 6000 },
      88,
    );
    expect(firstSync.syncedSlot?.checksum).toBe(
      firstSyncRepeat.syncedSlot?.checksum,
    );

    // Perform 11 more syncs to verify revision increment, account level growth, and log cap at 10
    current = firstSync.updatedState;
    for (let i = 0; i < 11; i++) {
      const res = syncSaveToCloud(
        current,
        2,
        {
          saveYear: 60 + i,
          empirePower: 2000 + i * 100,
          gold: 500 + i * 10,
          population: 7000 + i * 50,
        },
        88 + i,
      );
      expect(res.success).toBe(true);
      current = res.updatedState;
    }

    const slot2 = current.slots.find((s) => s.slot === 2)!;
    expect(slot2.revision).toBe(12);
    expect(current.totalSyncs).toBe(12);
    expect(current.lastSyncedYear).toBe(70);
    expect(current.account.accountLevel).toBe(7); // 1 + floor(12 / 2)
    expect(current.recentLogs).toHaveLength(10);
  });

  it('7. rejects cloud sync when in guest mode (not signed in) or invalid slot', () => {
    const initial = createInitialCloudSyncState();
    const guestSync = syncSaveToCloud(
      initial,
      1,
      { saveYear: 20, empirePower: 500, gold: 100, population: 1000 },
      12,
    );
    expect(guestSync.success).toBe(false);
    expect(guestSync.syncedSlot).toBeNull();
    expect(guestSync.updatedState.totalSyncs).toBe(0);

    const signedIn = registerArchitectAccount(initial, 'سپهر', 20, 12).updatedState;
    const badSlotSync = syncSaveToCloud(
      signedIn,
      9 as CloudSlotIndex,
      { saveYear: 20, empirePower: 500, gold: 100, population: 1000 },
      12,
    );
    expect(badSlotSync.success).toBe(false);
    expect(badSlotSync.syncedSlot).toBeNull();
  });

  it('8. restores an occupied cloud slot and rejects restoring an empty slot or while guest', () => {
    const initial = createInitialCloudSyncState();
    const signedIn = registerArchitectAccount(initial, 'دارا', 30, 500).updatedState;

    const emptyRestore = restoreSaveFromCloud(signedIn, 3, 35);
    expect(emptyRestore.success).toBe(false);
    expect(emptyRestore.restoredSnapshot).toBeNull();

    const synced = syncSaveToCloud(
      signedIn,
      3,
      { saveYear: 44, empirePower: 9800, gold: 3200, population: 41000 },
      500,
    ).updatedState;

    const restored = restoreSaveFromCloud(synced, 3, 50);
    expect(restored.success).toBe(true);
    expect(restored.restoredSnapshot).not.toBeNull();
    expect(restored.restoredSnapshot?.saveYear).toBe(44);
    expect(restored.restoredSnapshot?.empirePower).toBe(9800);
    expect(restored.updatedState.recentLogs[0].year).toBe(50);

    const guestAttempt = restoreSaveFromCloud(
      signOutArchitectAccount(synced, 51).updatedState,
      3,
      52,
    );
    expect(guestAttempt.success).toBe(false);
  });

  it('9. evaluates bilingual cloud sync summary report across guest, recommended, and active states', () => {
    const guestState = createInitialCloudSyncState();
    const guestSummary = evaluateCloudSyncSummary(guestState);
    expect(guestSummary.statusFa).toBe('متصل (حالت مهمان)');
    expect(guestSummary.statusEn).toBe('Connected (Guest)');
    expect(guestSummary.occupiedSlots).toBe(0);
    expect(guestSummary.totalSlots).toBe(3);
    expect(guestSummary.activeServerNameFa).toBe('هسته تهران');
    expect(guestSummary.activeServerNameEn).toBe('Tehran Core');
    expect(guestSummary.latencyMs).toBe(18);

    // Signed in with no occupied slots yet -> Sync Recommended
    const signedInEmpty = registerArchitectAccount(
      guestState,
      'نازنین',
      15,
      33,
    ).updatedState;
    const emptySummary = evaluateCloudSyncSummary(signedInEmpty);
    expect(emptySummary.statusFa).toBe('نیازمند همگامسازی');
    expect(emptySummary.statusEn).toBe('Sync Recommended');

    // Synced with autoSyncEnabled -> Cloud Sync Active
    const synced = syncSaveToCloud(
      signedInEmpty,
      1,
      { saveYear: 15, empirePower: 1000, gold: 250, population: 3000 },
      33,
    ).updatedState;
    const activeSummary = evaluateCloudSyncSummary(synced);
    expect(activeSummary.statusFa).toBe('همگامسازی ابری فعال');
    expect(activeSummary.statusEn).toBe('Cloud Sync Active');
    expect(activeSummary.occupiedSlots).toBe(1);

    // Auto-sync turned off -> Sync Recommended
    const pausedAuto = toggleAutoCloudSync(synced).updatedState;
    const pausedSummary = evaluateCloudSyncSummary(pausedAuto);
    expect(pausedSummary.statusFa).toBe('نیازمند همگامسازی');
    expect(pausedSummary.statusEn).toBe('Sync Recommended');
  });

  it('10. guards against NaN, Infinity, and negative snapshot metrics cleanly', () => {
    const initial = createInitialCloudSyncState();
    const signedIn = registerArchitectAccount(
      initial,
      'نگهبان داده',
      Number.NaN,
      Number.POSITIVE_INFINITY,
    ).updatedState;

    expect(signedIn.account.architectTag).toMatch(/^#ARC-\d{4}$/);

    const dirtySync = syncSaveToCloud(
      signedIn,
      1,
      {
        saveYear: Number.NaN,
        empirePower: Number.POSITIVE_INFINITY,
        gold: -500,
        population: Number.NEGATIVE_INFINITY,
      },
      Number.NaN,
    );

    expect(dirtySync.success).toBe(true);
    expect(dirtySync.syncedSlot?.saveYear).toBe(0);
    expect(dirtySync.syncedSlot?.empirePower).toBe(0);
    expect(dirtySync.syncedSlot?.gold).toBe(0);
    expect(dirtySync.syncedSlot?.population).toBe(0);
    expect(dirtySync.syncedSlot?.checksum.length).toBeGreaterThanOrEqual(6);
    expect(Number.isFinite(dirtySync.updatedState.lastSyncedYear)).toBe(true);
  });
});
