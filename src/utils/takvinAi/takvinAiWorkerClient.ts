/**
 * TakvinGenesisAI — Dual-Mode Worker Client (Web Worker + Automatic In-Process Fallback)
 *
 * - Uses native Vite Module Worker (`new Worker(new URL('./takvinAi.worker.ts', import.meta.url), { type: 'module' })`)
 *   when supported (Browser, Capacitor Android WebView, Tauri).
 * - Automatically and silently degrades to In-Process `TakvinGenesisAI` fallback in Vitest/Node
 *   or restricted WebViews when Worker construction or runtime errors occur.
 * - Anti-Race-Condition `sessionEpoch`: incremented on every `init()` and `dispose()`,
 *   immediately discarding stale responses from prior planets/sessions.
 * - Anti-Pileup (`drop-if-busy`): drops overlapping `tick()` calls while a tick is in flight.
 * - Zero-copy Transferable `ArrayBuffer` dispatch for `SYNC_HAZARDS_BATCH`.
 */

import { TakvinGenesisAI } from './takvinAiCoreEngine';
import {
  HAZARD_BATCH_STRIDE,
  type AiTickResult,
  type AiWorkerInitPayload,
  type AiWorkerRequest,
  type AiWorkerResponse,
  type HazardsBatchSyncResult,
} from './takvinAiWorkerProtocol';
import type {
  AiDirective,
  CosmicSchoolId,
  DevInspectorSnapshot,
  DirectiveApplyResult,
  FastForwardResult,
  PlanetTelemetrySnapshot,
  SerializedAiBrain,
  WorkshopExitSummary,
  WorkshopInteriorSnapshot,
} from './types';

export const DEFAULT_AI_WORKER_TIMEOUT_MS = 3000 as const;

export type TakvinAiClientMode = 'worker' | 'fallback';

export interface TakvinAiWorkerClientOptions {
  readonly requestTimeoutMs?: number;
  readonly forceFallback?: boolean;
  readonly publicKeyBase64?: string;
  readonly allowLocalGm?: boolean;
  readonly workerFactory?: () => Worker;
}

export interface TakvinAiInitResult {
  readonly ok: boolean;
  readonly recoveredFromCorruption: boolean;
  readonly lastTickAtMs: number;
  readonly nesyanSchool: CosmicSchoolId;
  readonly sessionEpoch: number;
  readonly mode: TakvinAiClientMode;
}

export interface TakvinAiClientStats {
  readonly mode: TakvinAiClientMode;
  readonly sessionEpoch: number;
  readonly pendingCount: number;
  readonly tickInFlight: boolean;
  readonly droppedTickCount: number;
  readonly staleEpochIgnoredCount: number;
  readonly disposed: boolean;
}

interface PendingRequest {
  readonly requestId: number;
  readonly sessionEpoch: number;
  readonly timer: ReturnType<typeof setTimeout>;
  readonly resolve: (res: AiWorkerResponse) => void;
  readonly reject: (err: Error) => void;
}

export class TakvinAiWorkerClient {
  private readonly requestTimeoutMs: number;
  private readonly workerFactory?: () => Worker;

  private mode: TakvinAiClientMode;
  private worker: Worker | null = null;
  private fallbackBrain: TakvinGenesisAI | null = null;

  private publicKeyBase64: string;
  private allowLocalGm: boolean;
  private lastInitPayload: AiWorkerInitPayload | null = null;

  private sessionEpoch = 0;
  private nextRequestId = 1;
  private pendingRequests = new Map<number, PendingRequest>();

  private tickInFlight = false;
  private droppedTickCount = 0;
  private staleEpochIgnoredCount = 0;
  private disposed = false;

  // Isolated Pack 6-B subscription channel so WorkshopInteriorModal updates without re-rendering GamePage/Planet3D
  private latestWorkshopSnapshot: WorkshopInteriorSnapshot | undefined = undefined;
  private workshopListeners = new Set<(snapshot: WorkshopInteriorSnapshot | undefined) => void>();

  // Isolated Dev-Only subscription channel so DevBrainInspectorModal updates without re-rendering GamePage/Planet3D
  private devTraceEnabled = false;
  private latestDevTraceSnapshot: DevInspectorSnapshot | undefined = undefined;
  private devTraceListeners = new Set<(snapshot: DevInspectorSnapshot | undefined) => void>();

  constructor(options?: TakvinAiWorkerClientOptions) {
    const rawTimeout = options?.requestTimeoutMs;
    this.requestTimeoutMs =
      typeof rawTimeout === 'number' && Number.isFinite(rawTimeout) && rawTimeout >= 50
        ? Math.floor(rawTimeout)
        : DEFAULT_AI_WORKER_TIMEOUT_MS;

    this.publicKeyBase64 = options?.publicKeyBase64 ?? '';
    this.allowLocalGm = Boolean(options?.allowLocalGm);
    this.workerFactory = options?.workerFactory;

    if (options?.forceFallback) {
      this.mode = 'fallback';
      return;
    }

    if (this.tryAttachWorker()) {
      this.mode = 'worker';
    } else {
      this.mode = 'fallback';
    }
  }

  public getMode(): TakvinAiClientMode {
    return this.mode;
  }

  public getSessionEpoch(): number {
    return this.sessionEpoch;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public getStats(): TakvinAiClientStats {
    return {
      mode: this.mode,
      sessionEpoch: this.sessionEpoch,
      pendingCount: this.pendingRequests.size,
      tickInFlight: this.tickInFlight,
      droppedTickCount: this.droppedTickCount,
      staleEpochIgnoredCount: this.staleEpochIgnoredCount,
      disposed: this.disposed,
    };
  }

  /**
   * Initializes (or re-initializes for a new planet/save) the AI brain.
   * Increments `sessionEpoch` to invalidate any in-flight responses from prior worlds.
   */
  public async init(payload: AiWorkerInitPayload): Promise<TakvinAiInitResult> {
    if (this.disposed) {
      throw new Error('TakvinAiWorkerClient is disposed');
    }

    this.sessionEpoch += 1;
    const epoch = this.sessionEpoch;
    this.tickInFlight = false;
    this.devTraceEnabled = false;
    this.setDevTraceSnapshot(undefined);
    this.setWorkshopSnapshot(undefined);
    this.rejectPendingRequests('Session epoch changed by init');

    if (payload.publicKeyBase64 !== undefined) {
      this.publicKeyBase64 = payload.publicKeyBase64;
    }
    if (payload.allowLocalGm !== undefined) {
      this.allowLocalGm = Boolean(payload.allowLocalGm);
    }

    const normalizedPayload: AiWorkerInitPayload = {
      ...payload,
      publicKeyBase64: this.publicKeyBase64,
      allowLocalGm: this.allowLocalGm,
    };
    this.lastInitPayload = normalizedPayload;

    if (this.mode === 'worker' && this.worker) {
      try {
        const res = await this.sendWorkerRequest(
          (requestId) => ({
            type: 'INIT',
            requestId,
            sessionEpoch: epoch,
            payload: normalizedPayload,
          }),
          epoch,
        );
        if (res.type === 'INIT_RESULT') {
          return {
            ok: true,
            recoveredFromCorruption: res.recoveredFromCorruption,
            lastTickAtMs: res.lastTickAtMs,
            nesyanSchool: res.nesyanSchool,
            sessionEpoch: epoch,
            mode: this.mode,
          };
        }
      } catch {
        // Automatic silent fallback if worker init fails at runtime
        this.switchToFallbackMode();
      }
    }

    return this.initFallbackBrain(normalizedPayload, epoch);
  }

  /**
   * Executes one logical AI tick. Implements strict `drop-if-busy` anti-pileup:
   * if a prior tick is still running, drops immediately and returns `null`.
   */
  public async tick(
    snapshot: PlanetTelemetrySnapshot,
    nowMs: number = snapshot?.nowMs ?? Date.now(),
    dtSec = 1,
  ): Promise<AiTickResult | null> {
    if (this.disposed) return null;
    if (this.tickInFlight) {
      this.droppedTickCount += 1;
      return null;
    }

    const epoch = this.sessionEpoch;
    this.tickInFlight = true;

    try {
      if (this.mode === 'worker' && this.worker) {
        const res = await this.sendWorkerRequest(
          (requestId) => ({
            type: 'TICK',
            requestId,
            sessionEpoch: epoch,
            payload: { snapshot, nowMs, dtSec },
          }),
          epoch,
        );
        if (epoch !== this.sessionEpoch || this.disposed) {
          return null;
        }
        if (res.type === 'TICK_RESULT') {
          if (res.result.workshopInteriorSnapshot !== undefined || this.latestWorkshopSnapshot !== undefined) {
            this.setWorkshopSnapshot(res.result.workshopInteriorSnapshot);
          }
          if (this.devTraceEnabled && this.devTraceListeners.size > 0) {
            void this.inspect()
              .then((snap) => {
                if (this.devTraceEnabled && epoch === this.sessionEpoch && !this.disposed) {
                  this.setDevTraceSnapshot(snap);
                }
              })
              .catch(() => {
                // Non-fatal dev diagnostics poll error
              });
          }
          return res.result;
        }
        return null;
      }

      const brain = this.ensureFallbackBrain();
      const proposal = brain.tick({ ...snapshot, nowMs });
      if (epoch !== this.sessionEpoch || this.disposed) {
        return null;
      }
      const workshopInteriorSnapshot = brain.getWorkshopInteriorSnapshot();
      if (workshopInteriorSnapshot !== undefined || this.latestWorkshopSnapshot !== undefined) {
        this.setWorkshopSnapshot(workshopInteriorSnapshot);
      }
      const devTraceOn = brain.isDevTraceEnabled();
      const devTraceEvents = devTraceOn ? brain.getDevTraceSnapshot() : undefined;
      if (devTraceOn && this.devTraceListeners.size > 0) {
        this.setDevTraceSnapshot(brain.getDevInspectorSnapshot());
      }
      return {
        proposal,
        totalTicks: brain.getDevInspectorSnapshot().totalTicks,
        lastTickAtMs: brain.getLastTickAtMs(),
        nesyanSchool: brain.getNesyanSchool(),
        killSwitchActive: brain.isKillSwitchActive(),
        dominantClimateId: brain.getDominantClimateId(),
        sensorySignal: brain.getSensorySignal(),
        diplomacySummary: brain.getDiplomacyNarrativeSummary(),
        faunaSummary: brain.getFaunaSummary(),
        weaponDoctrineSummary: brain.getWeaponDoctrineSummary(),
        ...(workshopInteriorSnapshot ? { workshopInteriorSnapshot } : {}),
        ...(devTraceOn
          ? {
              devTraceEvents: devTraceEvents ?? [],
              devTraceDurationMs: brain.getLastTickDurationMs(),
            }
          : {}),
      };
    } catch {
      if (this.disposed || epoch !== this.sessionEpoch) {
        return null;
      }
      if (this.mode === 'worker') {
        this.switchToFallbackMode();
      }
      return null;
    } finally {
      this.tickInFlight = false;
    }
  }

  public async fastForwardOffline(
    elapsedMs: number,
    snapshot: PlanetTelemetrySnapshot,
  ): Promise<FastForwardResult> {
    this.assertNotDisposed();
    const epoch = this.sessionEpoch;

    if (this.mode === 'worker' && this.worker) {
      const res = await this.sendWorkerRequest(
        (requestId) => ({
          type: 'FAST_FORWARD',
          requestId,
          sessionEpoch: epoch,
          payload: { elapsedMs, snapshot },
        }),
        epoch,
      );
      if (res.type === 'FAST_FORWARD_RESULT') {
        return res.result;
      }
      throw new Error('Unexpected response for FAST_FORWARD');
    }

    return this.ensureFallbackBrain().fastForwardOffline(elapsedMs, snapshot);
  }

  public async applyRemoteDirective(
    directive: AiDirective,
    nowMs: number = Date.now(),
    publicKeyBase64?: string,
  ): Promise<DirectiveApplyResult> {
    this.assertNotDisposed();
    const epoch = this.sessionEpoch;
    const key = publicKeyBase64 ?? this.publicKeyBase64;

    if (this.mode === 'worker' && this.worker) {
      const res = await this.sendWorkerRequest(
        (requestId) => ({
          type: 'APPLY_REMOTE_DIRECTIVE',
          requestId,
          sessionEpoch: epoch,
          payload: { directive, nowMs, publicKeyBase64: key },
        }),
        epoch,
      );
      if (res.type === 'APPLY_REMOTE_DIRECTIVE_RESULT') {
        return res.result;
      }
      throw new Error('Unexpected response for APPLY_REMOTE_DIRECTIVE');
    }

    const brain = this.ensureFallbackBrain();
    return brain.applySignedDirectiveAsync(directive, nowMs, key, {
      allowLocalGm: this.allowLocalGm,
      expectedRealmId: brain.realmId,
    });
  }

  public async rollbackLastDirective(): Promise<boolean> {
    this.assertNotDisposed();
    const epoch = this.sessionEpoch;

    if (this.mode === 'worker' && this.worker) {
      const res = await this.sendWorkerRequest(
        (requestId) => ({
          type: 'ROLLBACK_DIRECTIVE',
          requestId,
          sessionEpoch: epoch,
        }),
        epoch,
      );
      if (res.type === 'ROLLBACK_DIRECTIVE_RESULT') {
        return res.rolledBack;
      }
      throw new Error('Unexpected response for ROLLBACK_DIRECTIVE');
    }

    return this.ensureFallbackBrain().rollbackLastDirective();
  }

  public async serialize(): Promise<SerializedAiBrain> {
    this.assertNotDisposed();
    const epoch = this.sessionEpoch;

    if (this.mode === 'worker' && this.worker) {
      const res = await this.sendWorkerRequest(
        (requestId) => ({
          type: 'SERIALIZE',
          requestId,
          sessionEpoch: epoch,
        }),
        epoch,
      );
      if (res.type === 'SERIALIZE_RESULT') {
        return res.serialized;
      }
      throw new Error('Unexpected response for SERIALIZE');
    }

    return this.ensureFallbackBrain().serialize();
  }

  public async inspect(): Promise<DevInspectorSnapshot> {
    this.assertNotDisposed();
    const epoch = this.sessionEpoch;

    if (this.mode === 'worker' && this.worker) {
      const res = await this.sendWorkerRequest(
        (requestId) => ({
          type: 'INSPECT',
          requestId,
          sessionEpoch: epoch,
        }),
        epoch,
      );
      if (res.type === 'INSPECT_RESULT') {
        return res.snapshot;
      }
      throw new Error('Unexpected response for INSPECT');
    }

    return this.ensureFallbackBrain().getDevInspectorSnapshot();
  }

  public isDevTraceEnabled(): boolean {
    return this.devTraceEnabled;
  }

  public getLatestDevTraceSnapshot(): DevInspectorSnapshot | undefined {
    return this.latestDevTraceSnapshot;
  }

  /**
   * Subscribes the dev-only inspector modal directly without re-rendering GamePage or Planet3D.
   */
  public subscribeDevTrace(
    listener: (snapshot: DevInspectorSnapshot | undefined) => void,
  ): () => void {
    this.devTraceListeners.add(listener);
    return () => {
      this.devTraceListeners.delete(listener);
    };
  }

  /**
   * Enables or disables structural dev tracing inside the Worker/fallback brain.
   * When disabled, zero trace events are recorded and TICK responses omit `devTraceEvents`.
   */
  public async setDevTraceEnabled(enabled: boolean): Promise<boolean> {
    const next = Boolean(enabled);
    this.devTraceEnabled = next;
    if (!next) {
      this.setDevTraceSnapshot(undefined);
    }
    if (this.disposed) return false;

    const epoch = this.sessionEpoch;
    if (this.mode === 'worker' && this.worker) {
      try {
        const res = await this.sendWorkerRequest(
          (requestId) => ({
            type: 'SET_DEV_TRACE_ENABLED',
            requestId,
            sessionEpoch: epoch,
            payload: { enabled: next },
          }),
          epoch,
        );
        if (res.type === 'SET_DEV_TRACE_ENABLED_RESULT') {
          if (res.enabled && this.devTraceListeners.size > 0 && epoch === this.sessionEpoch) {
            const snap = await this.inspect();
            if (this.devTraceEnabled && epoch === this.sessionEpoch && !this.disposed) {
              this.setDevTraceSnapshot(snap);
            }
          }
          return res.enabled;
        }
      } catch {
        return false;
      }
      return false;
    }

    const brain = this.ensureFallbackBrain();
    brain.setDevTraceEnabled(next);
    if (next && this.devTraceListeners.size > 0) {
      this.setDevTraceSnapshot(brain.getDevInspectorSnapshot());
    }
    return brain.isDevTraceEnabled();
  }

  public async clearDevTrace(): Promise<void> {
    if (this.disposed) return;
    const epoch = this.sessionEpoch;
    if (this.mode === 'worker' && this.worker) {
      try {
        await this.sendWorkerRequest(
          (requestId) => ({
            type: 'CLEAR_DEV_TRACE',
            requestId,
            sessionEpoch: epoch,
          }),
          epoch,
        );
        if (this.devTraceEnabled && this.devTraceListeners.size > 0 && epoch === this.sessionEpoch) {
          const snap = await this.inspect();
          if (this.devTraceEnabled && epoch === this.sessionEpoch && !this.disposed) {
            this.setDevTraceSnapshot(snap);
          }
        }
      } catch {
        // Non-fatal dev diagnostics error
      }
      return;
    }

    const brain = this.ensureFallbackBrain();
    brain.clearDevTrace();
    if (this.devTraceEnabled && this.devTraceListeners.size > 0) {
      this.setDevTraceSnapshot(brain.getDevInspectorSnapshot());
    }
  }

  private setDevTraceSnapshot(next: DevInspectorSnapshot | undefined): void {
    this.latestDevTraceSnapshot = next;
    if (this.devTraceListeners.size === 0) return;
    this.devTraceListeners.forEach((listener) => {
      try {
        listener(next);
      } catch {
        // Never allow a dev subscriber error to break worker ticking
      }
    });
  }

  /**
   * Transfers a `Float32Array` batch of magma/slope hazards via Transferable `ArrayBuffer`
   * to avoid memory copying and GC pauses on mobile WebViews.
   */
  public async syncHazardsBatch(
    hazards: Float32Array,
    stride: number = HAZARD_BATCH_STRIDE,
    cellCount?: number,
    maxWalkableSlopeDeg = 36,
  ): Promise<HazardsBatchSyncResult> {
    this.assertNotDisposed();
    const epoch = this.sessionEpoch;
    const safeStride = Math.max(
      HAZARD_BATCH_STRIDE,
      Math.floor(Number.isFinite(stride) ? stride : HAZARD_BATCH_STRIDE),
    );
    const maxCells = Math.floor(hazards.length / safeStride);
    const count =
      cellCount !== undefined && Number.isFinite(cellCount)
        ? Math.max(0, Math.min(maxCells, Math.floor(cellCount)))
        : maxCells;

    if (this.mode === 'worker' && this.worker) {
      const owned =
        hazards.byteOffset === 0 && hazards.byteLength === hazards.buffer.byteLength
          ? (hazards as Float32Array<ArrayBuffer>)
          : new Float32Array(hazards);
      const buffer = owned.buffer;
      const res = await this.sendWorkerRequest(
        (requestId) => ({
          type: 'SYNC_HAZARDS_BATCH',
          requestId,
          sessionEpoch: epoch,
          payload: {
            buffer,
            stride: safeStride,
            cellCount: count,
            maxWalkableSlopeDeg,
          },
        }),
        epoch,
        [buffer],
      );
      if (res.type === 'SYNC_HAZARDS_BATCH_RESULT') {
        return res.result;
      }
      throw new Error('Unexpected response for SYNC_HAZARDS_BATCH');
    }

    return this.ensureFallbackBrain().applyHazardsBatchZeroAlloc(
      hazards,
      safeStride,
      count,
      maxWalkableSlopeDeg,
    );
  }

  /**
   * Subscribes an isolated UI component (e.g. `WorkshopInteriorModal`) directly
   * to live workshop snapshots without triggering `GamePage`/`Planet3D` re-renders.
   */
  public subscribeWorkshopSnapshot(
    listener: (snapshot: WorkshopInteriorSnapshot | undefined) => void,
  ): () => void {
    this.workshopListeners.add(listener);
    return () => {
      this.workshopListeners.delete(listener);
    };
  }

  public getLatestWorkshopSnapshot(): WorkshopInteriorSnapshot | undefined {
    return this.latestWorkshopSnapshot;
  }

  /**
   * Enters a specific workshop inside the Worker (or fallback brain) and pushes
   * the initial snapshot to isolated subscribers immediately.
   */
  public async enterWorkshop(
    workshopId: string,
    buildingKind: string,
    workshopLevel: number = 1,
  ): Promise<WorkshopInteriorSnapshot> {
    this.assertNotDisposed();
    const epoch = this.sessionEpoch;

    if (this.mode === 'worker' && this.worker) {
      const res = await this.sendWorkerRequest(
        (requestId) => ({
          type: 'ENTER_WORKSHOP',
          requestId,
          sessionEpoch: epoch,
          payload: { workshopId, buildingKind, workshopLevel },
        }),
        epoch,
      );
      if (res.type === 'ENTER_WORKSHOP_RESULT') {
        if (epoch === this.sessionEpoch && !this.disposed) {
          this.setWorkshopSnapshot(res.snapshot);
        }
        return res.snapshot;
      }
      throw new Error('Unexpected response for ENTER_WORKSHOP');
    }

    const snap = this.ensureFallbackBrain().enterWorkshop(
      workshopId,
      buildingKind,
      workshopLevel,
    );
    this.setWorkshopSnapshot(snap);
    return snap;
  }

  /**
   * Deterministically exits any active workshop in the Worker/fallback engine.
   * Safe to call during unmount cleanup even if the client is already disposed.
   */
  public async exitWorkshop(): Promise<WorkshopExitSummary> {
    this.setWorkshopSnapshot(undefined);
    if (this.disposed) {
      return {
        workshopId: null,
        completedItemsCount: 0,
        finalStageIndex: 0,
        finalOverallProgress: 0,
      };
    }

    const epoch = this.sessionEpoch;
    if (this.mode === 'worker' && this.worker) {
      try {
        const res = await this.sendWorkerRequest(
          (requestId) => ({
            type: 'EXIT_WORKSHOP',
            requestId,
            sessionEpoch: epoch,
          }),
          epoch,
        );
        if (res.type === 'EXIT_WORKSHOP_RESULT') {
          return res.summary;
        }
      } catch {
        // Best-effort exit when worker is shutting down or epoch changed
      }
      return {
        workshopId: null,
        completedItemsCount: 0,
        finalStageIndex: 0,
        finalOverallProgress: 0,
      };
    }

    return this.ensureFallbackBrain().exitWorkshop();
  }

  private setWorkshopSnapshot(next: WorkshopInteriorSnapshot | undefined): void {
    this.latestWorkshopSnapshot = next;
    if (this.workshopListeners.size === 0) return;
    this.workshopListeners.forEach((listener) => {
      try {
        listener(next);
      } catch {
        // Never allow a UI subscriber error to break worker ticking
      }
    });
  }

  /**
   * Deterministically terminates the Web Worker (if active), clears all pending
   * timers/promises, increments `sessionEpoch`, and releases memory.
   */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sessionEpoch += 1;
    this.tickInFlight = false;
    this.devTraceEnabled = false;
    this.setDevTraceSnapshot(undefined);
    this.devTraceListeners.clear();
    this.setWorkshopSnapshot(undefined);
    this.workshopListeners.clear();
    this.rejectPendingRequests('TakvinAiWorkerClient disposed');

    if (this.worker) {
      try {
        this.worker.onmessage = null;
        this.worker.onerror = null;
        this.worker.terminate();
      } catch {
        // Ignore terminate errors in mocked/restricted runtimes
      }
      this.worker = null;
    }

    this.fallbackBrain = null;
  }

  private assertNotDisposed(): void {
    if (this.disposed) {
      throw new Error('TakvinAiWorkerClient is disposed');
    }
  }

  private tryAttachWorker(): boolean {
    try {
      let created: Worker | null = null;
      if (this.workerFactory) {
        created = this.workerFactory();
      } else if (typeof Worker !== 'undefined') {
        created = new Worker(new URL('./takvinAi.worker.ts', import.meta.url), {
          type: 'module',
        });
      }

      if (!created) return false;

      created.onmessage = (event: MessageEvent<AiWorkerResponse>) => {
        this.handleWorkerMessage(event?.data);
      };
      created.onerror = () => {
        this.switchToFallbackMode();
      };

      this.worker = created;
      return true;
    } catch {
      return false;
    }
  }

  private switchToFallbackMode(): void {
    if (this.mode === 'fallback' && !this.worker) return;
    this.mode = 'fallback';
    this.tickInFlight = false;
    this.rejectPendingRequests('Switched to in-process fallback');

    if (this.worker) {
      try {
        this.worker.onmessage = null;
        this.worker.onerror = null;
        this.worker.terminate();
      } catch {
        // Ignore cleanup error
      }
      this.worker = null;
    }

    if (!this.fallbackBrain && this.lastInitPayload) {
      this.initFallbackBrain(this.lastInitPayload, this.sessionEpoch);
    }
  }

  private initFallbackBrain(
    payload: AiWorkerInitPayload,
    epoch: number,
  ): TakvinAiInitResult {
    let recoveredFromCorruption = false;
    if (payload.serializedState && typeof payload.serializedState === 'object') {
      const deserialized = TakvinGenesisAI.deserialize(payload.serializedState, {
        saveId: payload.saveId,
        realmId: payload.realmId,
      });
      if (deserialized.ok && deserialized.brain) {
        this.fallbackBrain = deserialized.brain;
      } else {
        recoveredFromCorruption = true;
        this.fallbackBrain = new TakvinGenesisAI({
          saveId: payload.saveId,
          realmId: payload.realmId,
          seed: payload.seed,
          createdAtMs: payload.createdAtMs,
        });
      }
    } else {
      this.fallbackBrain = new TakvinGenesisAI({
        saveId: payload.saveId,
        realmId: payload.realmId,
        seed: payload.seed,
        createdAtMs: payload.createdAtMs,
      });
    }

    return {
      ok: true,
      recoveredFromCorruption,
      lastTickAtMs: this.fallbackBrain.getLastTickAtMs(),
      nesyanSchool: this.fallbackBrain.getNesyanSchool(),
      sessionEpoch: epoch,
      mode: this.mode,
    };
  }

  private ensureFallbackBrain(): TakvinGenesisAI {
    if (!this.fallbackBrain) {
      const payload = this.lastInitPayload ?? { saveId: 'default', realmId: 'home' };
      this.initFallbackBrain(payload, this.sessionEpoch);
    }
    return this.fallbackBrain!;
  }

  private handleWorkerMessage(response: AiWorkerResponse | undefined): void {
    if (!response || typeof response !== 'object') return;

    // Critical anti-race-condition shield: drop any response from old planet/reset epochs
    if (this.disposed || response.sessionEpoch !== this.sessionEpoch) {
      this.staleEpochIgnoredCount += 1;
      return;
    }

    const pending = this.pendingRequests.get(response.requestId);
    if (!pending) return;

    if (pending.sessionEpoch !== this.sessionEpoch) {
      this.staleEpochIgnoredCount += 1;
      clearTimeout(pending.timer);
      this.pendingRequests.delete(response.requestId);
      return;
    }

    clearTimeout(pending.timer);
    this.pendingRequests.delete(response.requestId);

    if (response.type === 'ERROR' || !response.ok) {
      const errMsg = response.type === 'ERROR' ? response.error : 'Worker request failed';
      pending.reject(new Error(errMsg));
      return;
    }

    pending.resolve(response);
  }

  private sendWorkerRequest(
    buildRequest: (requestId: number) => AiWorkerRequest,
    epoch: number,
    transfer?: Transferable[],
  ): Promise<AiWorkerResponse> {
    return new Promise<AiWorkerResponse>((resolve, reject) => {
      if (this.disposed || !this.worker) {
        reject(new Error('Worker unavailable'));
        return;
      }

      const requestId = this.nextRequestId;
      this.nextRequestId += 1;
      const req = buildRequest(requestId);

      const timer = setTimeout(() => {
        const entry = this.pendingRequests.get(requestId);
        if (entry) {
          this.pendingRequests.delete(requestId);
          entry.reject(
            new Error(`AI worker request ${req.type} timed out after ${this.requestTimeoutMs}ms`),
          );
        }
      }, this.requestTimeoutMs);

      this.pendingRequests.set(requestId, {
        requestId,
        sessionEpoch: epoch,
        timer,
        resolve,
        reject,
      });

      try {
        if (transfer && transfer.length > 0) {
          this.worker.postMessage(req, transfer);
        } else {
          this.worker.postMessage(req);
        }
      } catch (err) {
        clearTimeout(timer);
        this.pendingRequests.delete(requestId);
        reject(err instanceof Error ? err : new Error('Failed to postMessage to AI worker'));
      }
    });
  }

  private rejectPendingRequests(reason: string): void {
    if (this.pendingRequests.size === 0) return;
    const entries = Array.from(this.pendingRequests.values());
    this.pendingRequests.clear();
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      clearTimeout(entry.timer);
      entry.reject(new Error(reason));
    }
  }
}
