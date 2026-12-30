/**
 * TakvinGenesisAI — Dedicated Vite Web Worker
 *
 * Isolates AI genome evolution, spatial diffusion, fast-forward simulation,
 * Ed25519 signature verification, and transferable hazard batching off the Main Thread.
 * Wraps every request in `try/catch` and tags every response with `requestId` + `sessionEpoch`.
 */

import { TakvinGenesisAI } from './takvinAiCoreEngine';
import type {
  AiWorkerRequest,
  AiWorkerRequestType,
  AiWorkerResponse,
} from './takvinAiWorkerProtocol';

interface DedicatedWorkerScopeLike {
  onmessage: ((event: MessageEvent<AiWorkerRequest>) => void) | null;
  postMessage: (message: AiWorkerResponse, transfer?: Transferable[]) => void;
}

const workerScope = globalThis as unknown as DedicatedWorkerScopeLike;

let brain: TakvinGenesisAI | null = null;
let currentSessionEpoch = 0;
let configuredPublicKeyBase64 = '';
let configuredAllowLocalGm = false;

function postError(
  requestId: number,
  sessionEpoch: number,
  sourceType: AiWorkerRequestType | 'UNKNOWN',
  error: unknown,
): void {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'Unknown AI worker error';
  try {
    workerScope.postMessage({
      type: 'ERROR',
      requestId,
      sessionEpoch,
      ok: false,
      sourceType,
      error: message,
    });
  } catch {
    // Never let postMessage failure crash the worker runtime
  }
}

async function handleRequest(req: AiWorkerRequest): Promise<void> {
  const { requestId, sessionEpoch, type } = req;

  if (type === 'INIT') {
    currentSessionEpoch = sessionEpoch;
    configuredPublicKeyBase64 = req.payload.publicKeyBase64 ?? '';
    configuredAllowLocalGm = Boolean(req.payload.allowLocalGm);

    let recoveredFromCorruption = false;
    const { saveId, realmId, seed, createdAtMs, serializedState } = req.payload;

    if (serializedState && typeof serializedState === 'object') {
      const deserialized = TakvinGenesisAI.deserialize(serializedState, {
        saveId,
        realmId,
      });
      if (deserialized.ok && deserialized.brain) {
        brain = deserialized.brain;
      } else {
        recoveredFromCorruption = true;
        brain = new TakvinGenesisAI({ saveId, realmId, seed, createdAtMs });
      }
    } else {
      brain = new TakvinGenesisAI({ saveId, realmId, seed, createdAtMs });
    }

    workerScope.postMessage({
      type: 'INIT_RESULT',
      requestId,
      sessionEpoch,
      ok: true,
      recoveredFromCorruption,
      lastTickAtMs: brain.getLastTickAtMs(),
      nesyanSchool: brain.getNesyanSchool(),
    });
    return;
  }

  if (sessionEpoch !== currentSessionEpoch) {
    postError(requestId, sessionEpoch, type, 'Stale sessionEpoch rejected by worker');
    return;
  }

  if (!brain) {
    postError(requestId, sessionEpoch, type, 'TakvinGenesisAI brain not initialized');
    return;
  }

  switch (type) {
    case 'TICK': {
      const proposal = brain.tick({
        ...req.payload.snapshot,
        nowMs: req.payload.nowMs,
      });
      const workshopInteriorSnapshot = brain.getWorkshopInteriorSnapshot();
      const devTraceOn = brain.isDevTraceEnabled();
      const devTraceEvents = devTraceOn ? brain.getDevTraceSnapshot() : undefined;
      workerScope.postMessage({
        type: 'TICK_RESULT',
        requestId,
        sessionEpoch,
        ok: true,
        result: {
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
          tensionIndex: brain.getNarrativeTensionIndex(),
          narrativeEventKey: brain.getNarrativeEventKey(),
          linkedMemoryTargetId: brain.getNarrativeLinkedMemoryTargetId(),
          narrativeMessageFa: brain.getNarrativeMessageFa(),
          ...(workshopInteriorSnapshot ? { workshopInteriorSnapshot } : {}),
          ...(devTraceOn
            ? {
                devTraceEvents: devTraceEvents ?? [],
                devTraceDurationMs: brain.getLastTickDurationMs(),
              }
            : {}),
        },
      });
      return;
    }

    case 'FAST_FORWARD': {
      const result = brain.fastForwardOffline(
        req.payload.elapsedMs,
        req.payload.snapshot,
      );
      workerScope.postMessage({
        type: 'FAST_FORWARD_RESULT',
        requestId,
        sessionEpoch,
        ok: true,
        result,
      });
      return;
    }

    case 'APPLY_REMOTE_DIRECTIVE': {
      const pubKey = req.payload.publicKeyBase64 ?? configuredPublicKeyBase64;
      const result = await brain.applySignedDirectiveAsync(
        req.payload.directive,
        req.payload.nowMs,
        pubKey,
        {
          allowLocalGm: configuredAllowLocalGm,
          expectedRealmId: brain.realmId,
        },
      );
      workerScope.postMessage({
        type: 'APPLY_REMOTE_DIRECTIVE_RESULT',
        requestId,
        sessionEpoch,
        ok: true,
        result,
      });
      return;
    }

    case 'ROLLBACK_DIRECTIVE': {
      const rolledBack = brain.rollbackLastDirective();
      workerScope.postMessage({
        type: 'ROLLBACK_DIRECTIVE_RESULT',
        requestId,
        sessionEpoch,
        ok: true,
        rolledBack,
      });
      return;
    }

    case 'SERIALIZE': {
      const serialized = brain.serialize();
      workerScope.postMessage({
        type: 'SERIALIZE_RESULT',
        requestId,
        sessionEpoch,
        ok: true,
        serialized,
      });
      return;
    }

    case 'INSPECT': {
      const snapshot = brain.getDevInspectorSnapshot();
      workerScope.postMessage({
        type: 'INSPECT_RESULT',
        requestId,
        sessionEpoch,
        ok: true,
        snapshot,
      });
      return;
    }

    case 'SYNC_HAZARDS_BATCH': {
      const hazards = new Float32Array(req.payload.buffer);
      const result = brain.applyHazardsBatchZeroAlloc(
        hazards,
        req.payload.stride,
        req.payload.cellCount,
        req.payload.maxWalkableSlopeDeg,
      );
      workerScope.postMessage({
        type: 'SYNC_HAZARDS_BATCH_RESULT',
        requestId,
        sessionEpoch,
        ok: true,
        result,
      });
      return;
    }

    case 'ENTER_WORKSHOP': {
      const snapshot = brain.enterWorkshop(
        req.payload.workshopId,
        req.payload.buildingKind,
        req.payload.workshopLevel,
      );
      workerScope.postMessage({
        type: 'ENTER_WORKSHOP_RESULT',
        requestId,
        sessionEpoch,
        ok: true,
        snapshot,
      });
      return;
    }

    case 'EXIT_WORKSHOP': {
      const summary = brain.exitWorkshop();
      workerScope.postMessage({
        type: 'EXIT_WORKSHOP_RESULT',
        requestId,
        sessionEpoch,
        ok: true,
        summary,
      });
      return;
    }

    case 'SET_DEV_TRACE_ENABLED': {
      const enabled = Boolean(req.payload?.enabled);
      brain.setDevTraceEnabled(enabled);
      workerScope.postMessage({
        type: 'SET_DEV_TRACE_ENABLED_RESULT',
        requestId,
        sessionEpoch,
        ok: true,
        enabled: brain.isDevTraceEnabled(),
      });
      return;
    }

    case 'CLEAR_DEV_TRACE': {
      brain.clearDevTrace();
      workerScope.postMessage({
        type: 'CLEAR_DEV_TRACE_RESULT',
        requestId,
        sessionEpoch,
        ok: true,
      });
      return;
    }
  }
}

workerScope.onmessage = (event: MessageEvent<AiWorkerRequest>) => {
  const req = event?.data;
  if (!req || typeof req !== 'object' || typeof req.type !== 'string') {
    postError(0, currentSessionEpoch, 'UNKNOWN', 'Malformed worker request');
    return;
  }

  try {
    void handleRequest(req).catch((err) => {
      postError(req.requestId ?? 0, req.sessionEpoch ?? currentSessionEpoch, req.type, err);
    });
  } catch (err) {
    postError(req.requestId ?? 0, req.sessionEpoch ?? currentSessionEpoch, req.type, err);
  }
};
