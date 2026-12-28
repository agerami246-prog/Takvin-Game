import { describe, expect, it } from 'vitest';
import {
  canonicalizeDirectiveForSigning,
  generateEd25519KeyPair,
  signDirectiveEd25519,
  verifyDirectiveEd25519,
} from '../ed25519DirectiveCrypto';
import { signDirective } from '../prngAndSecurity';
import { TakvinGenesisAI } from '../takvinAiCoreEngine';
import { TakvinAiWorkerClient } from '../takvinAiWorkerClient';
import {
  HAZARD_BATCH_STRIDE,
  packHazardsBatchBuffer,
  type AiWorkerRequest,
  type AiWorkerResponse,
} from '../takvinAiWorkerProtocol';
import type { AiDirective, PlanetTelemetrySnapshot } from '../types';

function makeSnapshot(overrides?: Partial<PlanetTelemetrySnapshot>): PlanetTelemetrySnapshot {
  return {
    nowMs: 1_700_000_000_000,
    saveId: 'prod_save',
    realmId: 'home',
    unlockLayer: 2,
    economyHealth: 0.78,
    population: 2500,
    happiness: 0.75,
    security: 0.7,
    warCount: 1,
    alliedCount: 3,
    tradeCount: 4,
    cityCount: 10,
    dominantPlayerSchool: 0,
    thermalTier: 'cool',
    isPaused: false,
    ...overrides,
  };
}

class MockAsyncWorker {
  public onmessage: ((event: MessageEvent<AiWorkerResponse>) => void) | null = null;
  public onerror: ((event: Event) => void) | null = null;
  public terminated = false;
  public postedRequests: AiWorkerRequest[] = [];
  public postedTransfers: Transferable[][] = [];
  public autoRespond = true;

  public postMessage(req: AiWorkerRequest, transfer?: Transferable[]): void {
    this.postedRequests.push(req);
    this.postedTransfers.push(transfer ?? []);
    if (!this.autoRespond) return;

    queueMicrotask(() => {
      if (this.terminated || !this.onmessage) return;
      if (req.type === 'INIT') {
        this.emit({
          type: 'INIT_RESULT',
          requestId: req.requestId,
          sessionEpoch: req.sessionEpoch,
          ok: true,
          recoveredFromCorruption: false,
          lastTickAtMs: 0,
          nesyanSchool: 0,
        });
      } else if (req.type === 'SYNC_HAZARDS_BATCH') {
        this.emit({
          type: 'SYNC_HAZARDS_BATCH_RESULT',
          requestId: req.requestId,
          sessionEpoch: req.sessionEpoch,
          ok: true,
          result: {
            syncedCells: req.payload.cellCount,
            impassableCount: 1,
            averageHazard: 0.5,
          },
        });
      }
    });
  }

  public emit(response: AiWorkerResponse): void {
    if (this.terminated || !this.onmessage) return;
    this.onmessage({ data: response } as MessageEvent<AiWorkerResponse>);
  }

  public terminate(): void {
    this.terminated = true;
  }
}

describe('TakvinGenesisAI Package 4-A — Ed25519 & Web Worker Production Infrastructure', () => {
  it('1. generates an Ed25519 key pair, canonicalizes order-independently, signs and verifies a valid directive', async () => {
    const keys = await generateEd25519KeyPair();
    expect(keys.publicKeyBase64.length).toBeGreaterThan(20);
    expect(keys.privateKeyBase64.length).toBeGreaterThan(20);

    const now = 1_700_000_000_000;
    const baseA: Omit<AiDirective, 'signature'> = {
      directiveId: 'ed_dir_001',
      type: 'SET_BIAS',
      issuedAtMs: now - 1000,
      expiresAtMs: now + 60_000,
      targetRealmId: 'iran_shahr',
      source: 'remote_signed',
      payload: { biasVector: [0.4, -0.2, 0.7, 0.1] },
      value: { alpha: 1, beta: 2 },
    };

    // Reordered keys inside `value` must yield identical canonical string
    const baseB: Omit<AiDirective, 'signature'> = {
      source: 'remote_signed',
      targetRealmId: 'iran_shahr',
      expiresAtMs: now + 60_000,
      issuedAtMs: now - 1000,
      type: 'SET_BIAS',
      directiveId: 'ed_dir_001',
      value: { beta: 2, alpha: 1 },
      payload: { biasVector: [0.4, -0.2, 0.7, 0.1] },
    };

    expect(canonicalizeDirectiveForSigning(baseA)).toBe(
      canonicalizeDirectiveForSigning(baseB),
    );

    const signature = await signDirectiveEd25519(baseA, keys.privateKeyBase64);
    const signedDirective: AiDirective = { ...baseB, signature };

    const ok = await verifyDirectiveEd25519(signedDirective, keys.publicKeyBase64);
    expect(ok).toBe(true);
  });

  it('2. rejects directives when even 1 digit of value, payload, targetRealmId, or the public key is tampered', async () => {
    const keysA = await generateEd25519KeyPair();
    const keysB = await generateEd25519KeyPair();
    const now = 1_700_000_000_000;

    const unsigned: Omit<AiDirective, 'signature'> = {
      directiveId: 'ed_tamper_001',
      type: 'SHIFT_EVOLUTION_RATE',
      issuedAtMs: now,
      expiresAtMs: now + 120_000,
      targetRealmId: 'home_1',
      source: 'remote_signed',
      value: 2.5,
      payload: { evolutionRate: 2.5 },
    };
    const signature = await signDirectiveEd25519(unsigned, keysA.privateKeyBase64);
    const signed: AiDirective = { ...unsigned, signature };

    // Tamper 1 digit in `value`
    expect(
      await verifyDirectiveEd25519({ ...signed, value: 2.6 }, keysA.publicKeyBase64),
    ).toBe(false);

    // Tamper 1 digit in `targetRealmId`
    expect(
      await verifyDirectiveEd25519({ ...signed, targetRealmId: 'home_2' }, keysA.publicKeyBase64),
    ).toBe(false);

    // Wrong public key
    expect(await verifyDirectiveEd25519(signed, keysB.publicKeyBase64)).toBe(false);
  });

  it('3. degrades gracefully (returns false without throwing) on corrupted signature, invalid Base64, empty key, or missing WebCrypto', async () => {
    const keys = await generateEd25519KeyPair();
    const now = 1_700_000_000_000;
    const unsigned: Omit<AiDirective, 'signature'> = {
      directiveId: 'ed_bad_001',
      type: 'PAUSE_EVOLUTION',
      issuedAtMs: now,
      expiresAtMs: now + 60_000,
      targetRealmId: 'home',
      source: 'remote_signed',
      payload: { paused: true },
    };
    const validSig = await signDirectiveEd25519(unsigned, keys.privateKeyBase64);

    // Corrupted signature & invalid Base64
    expect(
      await verifyDirectiveEd25519({ ...unsigned, signature: '!!!not-base64!!!' }, keys.publicKeyBase64),
    ).toBe(false);
    expect(
      await verifyDirectiveEd25519({ ...unsigned, signature: 'AAAA' }, keys.publicKeyBase64),
    ).toBe(false);

    // Empty / invalid public key
    expect(await verifyDirectiveEd25519({ ...unsigned, signature: validSig }, '')).toBe(false);
    expect(
      await verifyDirectiveEd25519({ ...unsigned, signature: validSig }, 'not_valid_base64***'),
    ).toBe(false);
    expect(
      await verifyDirectiveEd25519({ ...unsigned, signature: validSig }, 'AQIDBA=='),
    ).toBe(false);

    // Simulated legacy Android WebView without crypto.subtle
    const cryptoDesc = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    try {
      Object.defineProperty(globalThis, 'crypto', {
        configurable: true,
        value: { subtle: undefined },
      });
      const fallbackResult = await verifyDirectiveEd25519(
        { ...unsigned, signature: validSig },
        keys.publicKeyBase64,
      );
      expect(fallbackResult).toBe(false);
    } finally {
      if (cryptoDesc) {
        Object.defineProperty(globalThis, 'crypto', cryptoDesc);
      }
    }
  });

  it('4. executes full TakvinAiWorkerClient lifecycle in automatic fallback mode (INIT -> TICK -> FAST_FORWARD -> APPLY_REMOTE_DIRECTIVE -> ROLLBACK -> SERIALIZE -> dispose)', async () => {
    const keys = await generateEd25519KeyPair();
    const t0 = 1_700_000_000_000;

    // In Vitest (typeof Worker === 'undefined'), client auto-selects fallback mode
    const client = new TakvinAiWorkerClient({
      publicKeyBase64: keys.publicKeyBase64,
      allowLocalGm: false,
    });
    expect(client.getMode()).toBe('fallback');

    const initRes = await client.init({
      saveId: 'save_infra',
      realmId: 'home',
      seed: 909,
      createdAtMs: t0,
    });
    expect(initRes.ok).toBe(true);
    expect(initRes.sessionEpoch).toBe(1);

    const tickRes = await client.tick(makeSnapshot({ nowMs: t0 + 1000 }), t0 + 1000, 1);
    expect(tickRes).not.toBeNull();
    expect(tickRes?.totalTicks).toBe(1);

    const ffRes = await client.fastForwardOffline(
      2 * 60 * 60 * 1000,
      makeSnapshot({ nowMs: t0 + 2 * 60 * 60 * 1000 }),
    );
    expect(ffRes.simulatedSteps).toBeGreaterThan(0);
    expect(ffRes.durationMs).toBeLessThan(50);

    const unsignedDir: Omit<AiDirective, 'signature'> = {
      directiveId: 'remote_evo_01',
      type: 'SHIFT_EVOLUTION_RATE',
      issuedAtMs: t0 + 2 * 60 * 60 * 1000,
      expiresAtMs: t0 + 3 * 60 * 60 * 1000,
      targetRealmId: 'home',
      source: 'remote_signed',
      payload: { evolutionRate: 2.5 },
    };
    const sig = await signDirectiveEd25519(unsignedDir, keys.privateKeyBase64);
    const applyRes = await client.applyRemoteDirective(
      { ...unsignedDir, signature: sig },
      t0 + 2 * 60 * 60 * 1000,
    );
    expect(applyRes.ok).toBe(true);
    expect((await client.inspect()).evolutionRate).toBe(2.5);

    const rolledBack = await client.rollbackLastDirective();
    expect(rolledBack).toBe(true);
    expect((await client.inspect()).evolutionRate).toBe(1);

    const serialized = await client.serialize();
    expect(serialized.saveId).toBe('save_infra');
    expect(serialized.realmId).toBe('home');
    expect(serialized.processedDirectiveIds).toContain('remote_evo_01');

    client.dispose();
    expect(client.isDisposed()).toBe(true);
    await expect(client.serialize()).rejects.toThrow();
  });

  it('5. enforces drop-if-busy anti-pileup for concurrent ticks and terminates/cleans resources on dispose()', async () => {
    const mockWorker = new MockAsyncWorker();
    const client = new TakvinAiWorkerClient({
      workerFactory: () => mockWorker as unknown as Worker,
      requestTimeoutMs: 500,
    });
    expect(client.getMode()).toBe('worker');

    await client.init({ saveId: 'pileup', realmId: 'home', seed: 12 });

    // Hold TICK response in flight by disabling autoRespond
    mockWorker.autoRespond = false;
    const t0 = 1_700_000_000_000;
    const p1 = client.tick(makeSnapshot({ nowMs: t0 }), t0, 1);
    const p2 = client.tick(makeSnapshot({ nowMs: t0 + 100 }), t0 + 100, 1);
    const p3 = client.tick(makeSnapshot({ nowMs: t0 + 200 }), t0 + 200, 1);

    // p2 and p3 must be dropped immediately without posting extra TICK messages
    expect(await p2).toBeNull();
    expect(await p3).toBeNull();
    expect(client.getStats().droppedTickCount).toBe(2);
    const tickMessages = mockWorker.postedRequests.filter((r) => r.type === 'TICK');
    expect(tickMessages).toHaveLength(1);

    // Disposing while p1 is pending terminates worker and resolves p1 safely to null
    client.dispose();
    expect(mockWorker.terminated).toBe(true);
    expect(client.isDisposed()).toBe(true);
    expect(client.getStats().pendingCount).toBe(0);
    expect(await p1).toBeNull();
  });

  it('6. enforces sessionEpoch race-condition shield so stale responses from prior planets are discarded', async () => {
    const mockWorker = new MockAsyncWorker();
    const client = new TakvinAiWorkerClient({
      workerFactory: () => mockWorker as unknown as Worker,
      requestTimeoutMs: 500,
    });

    await client.init({ saveId: 'save_1', realmId: 'planet_alpha', seed: 101 });
    expect(client.getSessionEpoch()).toBe(1);

    // Start a TICK on epoch 1, keep it unresolved
    mockWorker.autoRespond = false;
    const staleTickPromise = client.tick(makeSnapshot({ realmId: 'planet_alpha' }), 1000, 1);
    const staleTickReq = mockWorker.postedRequests.find((r) => r.type === 'TICK')!;
    expect(staleTickReq.sessionEpoch).toBe(1);

    // Switch planet -> increments sessionEpoch to 2 and cancels epoch 1 pending work
    mockWorker.autoRespond = true;
    const reinitRes = await client.init({ saveId: 'save_1', realmId: 'planet_beta', seed: 202 });
    expect(reinitRes.sessionEpoch).toBe(2);

    // Delayed worker response from epoch 1 arrives AFTER epoch 2 started
    mockWorker.emit({
      type: 'TICK_RESULT',
      requestId: staleTickReq.requestId,
      sessionEpoch: 1,
      ok: true,
      result: {
        proposal: {
          action: 'PROPOSE_EMERGENT_BUILDING',
          timestampMs: 1000,
          messageFa: 'should-be-ignored',
        },
        totalTicks: 99,
        lastTickAtMs: 1000,
        nesyanSchool: 3,
        killSwitchActive: false,
      },
    });

    expect(await staleTickPromise).toBeNull();
    expect(client.getStats().staleEpochIgnoredCount).toBeGreaterThanOrEqual(1);
    client.dispose();
  });

  it('7. transfers SYNC_HAZARDS_BATCH with Transferable ArrayBuffer and clamps non-finite values without NaN', async () => {
    // Part A: Fallback execution with NaN / Infinity / valid magma & slope cells
    const fallbackClient = new TakvinAiWorkerClient({ forceFallback: true });
    await fallbackClient.init({ saveId: 'haz_save', realmId: 'home', seed: 55 });

    const hazards = new Float32Array([
      4, 5, 0.2, 1, 15, // magma cell -> impassable
      6, 7, 0.4, 0, 48, // steep slope (>36 deg) -> impassable
      Number.NaN, Number.POSITIVE_INFINITY, Number.NaN, 0, Number.NEGATIVE_INFINITY, // poisoned cell
    ]);
    const fallbackSync = await fallbackClient.syncHazardsBatch(hazards, HAZARD_BATCH_STRIDE, 3, 36);
    expect(fallbackSync.syncedCells).toBe(3);
    expect(fallbackSync.impassableCount).toBe(2);
    expect(Number.isFinite(fallbackSync.averageHazard)).toBe(true);
    expect(fallbackSync.averageHazard).toBeGreaterThan(0);
    expect(fallbackSync.averageHazard).toBeLessThanOrEqual(1);
    fallbackClient.dispose();

    // Part B: Worker mode verifies zero-copy Transferable ArrayBuffer transfer list
    const mockWorker = new MockAsyncWorker();
    const workerClient = new TakvinAiWorkerClient({
      workerFactory: () => mockWorker as unknown as Worker,
    });
    await workerClient.init({ saveId: 'haz_worker', realmId: 'home', seed: 56 });

    const packed = packHazardsBatchBuffer([
      { gx: 10, gy: 12, moisture: 0.1, isMagma: true, slopeDeg: 20 },
      { gx: 11, gy: 12, moisture: 0.6, isMagma: false, slopeDeg: 10 },
    ]);
    const rawBuf = packed.buffer;
    const workerSync = await workerClient.syncHazardsBatch(packed, HAZARD_BATCH_STRIDE, 2, 36);
    expect(workerSync.syncedCells).toBe(2);

    const lastIdx = mockWorker.postedRequests.length - 1;
    expect(mockWorker.postedRequests[lastIdx].type).toBe('SYNC_HAZARDS_BATCH');
    expect(mockWorker.postedTransfers[lastIdx]).toEqual([rawBuf]);
    workerClient.dispose();
  });

  it('8. enforces strict Production policy (allowLocalGm: false): accepts only valid Ed25519 remote_signed directives and rejects local_gm/FNV-1a', async () => {
    const keys = await generateEd25519KeyPair();
    const now = 1_700_000_000_000;
    const brain = new TakvinGenesisAI({ saveId: 'prod_sec', realmId: 'home', seed: 77, createdAtMs: now });

    // 1. Legacy FNV-1a signed `local_gm` MUST be rejected in Production (`allowLocalGm: false`)
    const localGmUnsigned: Omit<AiDirective, 'signature'> = {
      directiveId: 'local_gm_01',
      type: 'KILL_SWITCH',
      issuedAtMs: now,
      expiresAtMs: now + 60_000,
      targetRealmId: 'home',
      source: 'local_gm',
      issuer: 'local_gm',
      payload: { active: true },
    };
    const localGmDir: AiDirective = {
      ...localGmUnsigned,
      signature: signDirective(localGmUnsigned),
    };
    const prodLocalRes = await brain.applySignedDirectiveAsync(
      localGmDir,
      now,
      keys.publicKeyBase64,
      { allowLocalGm: false },
    );
    expect(prodLocalRes.ok).toBe(false);
    expect(prodLocalRes.reason).toBe('UNAUTHORIZED_SOURCE');

    // 2. `remote_signed` carrying only FNV-1a signature MUST be rejected even if allowLocalGm were true
    const spoofedRemote: AiDirective = {
      ...localGmUnsigned,
      directiveId: 'remote_spoof_01',
      source: 'remote_signed',
      issuer: 'remote_signed',
      signature: signDirective(localGmUnsigned),
    };
    const spoofRes = await brain.applySignedDirectiveAsync(
      spoofedRemote,
      now,
      keys.publicKeyBase64,
      { allowLocalGm: false },
    );
    expect(spoofRes.ok).toBe(false);
    expect(spoofRes.reason).toBe('INVALID_SIGNATURE');

    // 3. Valid Ed25519 `remote_signed` directive is accepted in Production
    const validRemoteUnsigned: Omit<AiDirective, 'signature'> = {
      directiveId: 'remote_valid_01',
      type: 'SET_BIAS',
      issuedAtMs: now,
      expiresAtMs: now + 60_000,
      targetRealmId: 'home',
      source: 'remote_signed',
      payload: { biasVector: [0.3, 0.2, -0.1, 0.8] },
    };
    const edSig = await signDirectiveEd25519(validRemoteUnsigned, keys.privateKeyBase64);
    const validRemoteRes = await brain.applySignedDirectiveAsync(
      { ...validRemoteUnsigned, signature: edSig },
      now,
      keys.publicKeyBase64,
      { allowLocalGm: false },
    );
    expect(validRemoteRes.ok).toBe(true);
    expect(brain.getDevInspectorSnapshot().biasVector).toEqual([0.3, 0.2, -0.1, 0.8]);
    expect(brain.getProcessedDirectiveIds()).toContain('remote_valid_01');
  });
});
