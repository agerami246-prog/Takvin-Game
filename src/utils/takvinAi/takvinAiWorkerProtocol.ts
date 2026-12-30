/**
 * TakvinGenesisAI — Web Worker Typed Message Protocol
 *
 * Enforces:
 * - `requestId` correlation for concurrent async calls
 * - `sessionEpoch` generation guard against cross-planet/reset race conditions
 * - Transferable `ArrayBuffer` batching for zero-copy terrain/magma/slope sync
 */

import type {
  AiActionProposal,
  AiDirective,
  CosmicSchoolId,
  DevInspectorSnapshot,
  DevTraceEvent,
  DiplomacyNarrativeSummary,
  DirectiveApplyResult,
  FastForwardResult,
  FaunaEcosystemSummary,
  KoppenClimateId,
  PlanetTelemetrySnapshot,
  SensoryFeedbackSignal,
  SerializedAiBrain,
  WeaponDoctrineSummary,
  WorkshopExitSummary,
  WorkshopInteriorSnapshot,
} from './types';

export const HAZARD_BATCH_STRIDE = 5 as const;

export interface AiTickResult {
  readonly proposal: AiActionProposal;
  readonly totalTicks: number;
  readonly lastTickAtMs: number;
  readonly nesyanSchool: CosmicSchoolId;
  readonly killSwitchActive: boolean;
  readonly dominantClimateId?: KoppenClimateId;
  readonly sensorySignal?: SensoryFeedbackSignal;
  readonly diplomacySummary?: DiplomacyNarrativeSummary;
  readonly faunaSummary?: FaunaEcosystemSummary;
  readonly weaponDoctrineSummary?: WeaponDoctrineSummary;
  readonly workshopInteriorSnapshot?: WorkshopInteriorSnapshot;
  /** Optional Unified Narrative Director outputs (backward-compatible with schemaVersion: 2) */
  readonly tensionIndex?: number;
  readonly narrativeEventKey?: string;
  readonly linkedMemoryTargetId?: number;
  readonly narrativeMessageFa?: string;
  /** Strictly undefined unless devTraceEnabled is true inside Worker */
  readonly devTraceEvents?: readonly DevTraceEvent[];
  readonly devTraceDurationMs?: number;
}

export interface HazardsBatchSyncResult {
  readonly syncedCells: number;
  readonly impassableCount: number;
  readonly averageHazard: number;
}

export interface AiWorkerInitPayload {
  readonly saveId: string;
  readonly realmId: string;
  readonly seed?: number;
  readonly createdAtMs?: number;
  readonly publicKeyBase64?: string;
  readonly allowLocalGm?: boolean;
  readonly serializedState?: SerializedAiBrain | null;
}

export interface AiWorkerTickPayload {
  readonly snapshot: PlanetTelemetrySnapshot;
  readonly nowMs: number;
  readonly dtSec: number;
}

export interface AiWorkerFastForwardPayload {
  readonly elapsedMs: number;
  readonly snapshot: PlanetTelemetrySnapshot;
}

export interface AiWorkerApplyDirectivePayload {
  readonly directive: AiDirective;
  readonly nowMs: number;
  readonly publicKeyBase64?: string;
}

export interface AiWorkerSyncHazardsBatchPayload {
  readonly buffer: ArrayBuffer;
  readonly stride: number;
  readonly cellCount: number;
  readonly maxWalkableSlopeDeg?: number;
}

export interface AiWorkerEnterWorkshopPayload {
  readonly workshopId: string;
  readonly buildingKind: string;
  readonly workshopLevel: number;
}

export type AiWorkerRequest =
  | {
      readonly type: 'INIT';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly payload: AiWorkerInitPayload;
    }
  | {
      readonly type: 'TICK';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly payload: AiWorkerTickPayload;
    }
  | {
      readonly type: 'FAST_FORWARD';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly payload: AiWorkerFastForwardPayload;
    }
  | {
      readonly type: 'APPLY_REMOTE_DIRECTIVE';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly payload: AiWorkerApplyDirectivePayload;
    }
  | {
      readonly type: 'ROLLBACK_DIRECTIVE';
      readonly requestId: number;
      readonly sessionEpoch: number;
    }
  | {
      readonly type: 'SERIALIZE';
      readonly requestId: number;
      readonly sessionEpoch: number;
    }
  | {
      readonly type: 'INSPECT';
      readonly requestId: number;
      readonly sessionEpoch: number;
    }
  | {
      readonly type: 'SYNC_HAZARDS_BATCH';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly payload: AiWorkerSyncHazardsBatchPayload;
    }
  | {
      readonly type: 'ENTER_WORKSHOP';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly payload: AiWorkerEnterWorkshopPayload;
    }
  | {
      readonly type: 'EXIT_WORKSHOP';
      readonly requestId: number;
      readonly sessionEpoch: number;
    }
  | {
      readonly type: 'SET_DEV_TRACE_ENABLED';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly payload: { readonly enabled: boolean };
    }
  | {
      readonly type: 'CLEAR_DEV_TRACE';
      readonly requestId: number;
      readonly sessionEpoch: number;
    };

export type AiWorkerRequestType = AiWorkerRequest['type'];

export type AiWorkerResponse =
  | {
      readonly type: 'INIT_RESULT';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly ok: true;
      readonly recoveredFromCorruption: boolean;
      readonly lastTickAtMs: number;
      readonly nesyanSchool: CosmicSchoolId;
    }
  | {
      readonly type: 'TICK_RESULT';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly ok: true;
      readonly result: AiTickResult;
    }
  | {
      readonly type: 'FAST_FORWARD_RESULT';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly ok: true;
      readonly result: FastForwardResult;
    }
  | {
      readonly type: 'APPLY_REMOTE_DIRECTIVE_RESULT';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly ok: true;
      readonly result: DirectiveApplyResult;
    }
  | {
      readonly type: 'ROLLBACK_DIRECTIVE_RESULT';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly ok: true;
      readonly rolledBack: boolean;
    }
  | {
      readonly type: 'SERIALIZE_RESULT';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly ok: true;
      readonly serialized: SerializedAiBrain;
    }
  | {
      readonly type: 'INSPECT_RESULT';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly ok: true;
      readonly snapshot: DevInspectorSnapshot;
    }
  | {
      readonly type: 'SYNC_HAZARDS_BATCH_RESULT';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly ok: true;
      readonly result: HazardsBatchSyncResult;
    }
  | {
      readonly type: 'ENTER_WORKSHOP_RESULT';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly ok: true;
      readonly snapshot: WorkshopInteriorSnapshot;
    }
  | {
      readonly type: 'EXIT_WORKSHOP_RESULT';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly ok: true;
      readonly summary: WorkshopExitSummary;
    }
  | {
      readonly type: 'SET_DEV_TRACE_ENABLED_RESULT';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly ok: true;
      readonly enabled: boolean;
    }
  | {
      readonly type: 'CLEAR_DEV_TRACE_RESULT';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly ok: true;
    }
  | {
      readonly type: 'ERROR';
      readonly requestId: number;
      readonly sessionEpoch: number;
      readonly ok: false;
      readonly sourceType: AiWorkerRequestType | 'UNKNOWN';
      readonly error: string;
    };

/**
 * Packs terrain hazard entries into a contiguous transferable `Float32Array`
 * using `[gx, gy, moisture, isMagmaFlag, slopeDeg]` per cell (stride = 5).
 */
export function packHazardsBatchBuffer(
  cells: ReadonlyArray<{
    readonly gx: number;
    readonly gy: number;
    readonly moisture: number;
    readonly isMagma: boolean;
    readonly slopeDeg: number;
  }>,
): Float32Array<ArrayBuffer> {
  const count = Array.isArray(cells) ? cells.length : 0;
  const out = new Float32Array(new ArrayBuffer(count * HAZARD_BATCH_STRIDE * 4));
  for (let i = 0; i < count; i += 1) {
    const c = cells[i];
    const base = i * HAZARD_BATCH_STRIDE;
    out[base] = Number.isFinite(c.gx) ? c.gx : 0;
    out[base + 1] = Number.isFinite(c.gy) ? c.gy : 0;
    out[base + 2] = Number.isFinite(c.moisture) ? c.moisture : 0;
    out[base + 3] = c.isMagma ? 1 : 0;
    out[base + 4] = Number.isFinite(c.slopeDeg) ? c.slopeDeg : 0;
  }
  return out;
}
