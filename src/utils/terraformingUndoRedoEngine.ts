export const TERRAFORMING_UNDO_REDO_SCHEMA_VERSION = 2 as const;

export const DEFAULT_MAX_TERRAFORM_HISTORY = 25;
export const MIN_TERRAFORM_HISTORY = 1;
export const MAX_TERRAFORM_HISTORY = 100;
const DEFAULT_SNAPSHOT_CHANGE_EPSILON = 1e-5;

export interface TerrainFieldSnapshot {
  elevations: readonly number[];
  moistures?: readonly number[];
  biomeIds?: readonly string[];
}

export interface TerraformStrokeRecord {
  strokeSessionId: number;
  toolId: string;
  timestampMs: number;
  before: TerrainFieldSnapshot;
  after: TerrainFieldSnapshot;
}

export interface TerraformPendingStroke {
  strokeSessionId: number;
  toolId: string;
  startedAtMs: number;
  before: TerrainFieldSnapshot;
}

export interface TerraformHistoryState {
  maxEntries: number;
  undoStack: readonly TerraformStrokeRecord[];
  redoStack: readonly TerraformStrokeRecord[];
  pendingStroke: TerraformPendingStroke | null;
}

export interface TerraformHistoryStepResult {
  state: TerraformHistoryState;
  appliedSnapshot: TerrainFieldSnapshot | null;
  strokeSessionId: number | null;
  didChange: boolean;
}

export interface TerraformHistorySummary {
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  hasPendingStroke: boolean;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function sanitizeNumber(value: unknown): number {
  if (!isFiniteNumber(value)) {
    return 0;
  }
  return value === 0 ? 0 : value;
}

function sanitizeNumberArray(values: readonly unknown[] | undefined | null): number[] {
  if (!Array.isArray(values)) {
    return [];
  }
  const cloned = new Array<number>(values.length);
  for (let i = 0; i < values.length; i += 1) {
    cloned[i] = sanitizeNumber(values[i]);
  }
  return cloned;
}

function sanitizeStringArray(values: readonly unknown[] | undefined | null): string[] {
  if (!Array.isArray(values)) {
    return [];
  }
  const cloned = new Array<string>(values.length);
  for (let i = 0; i < values.length; i += 1) {
    const item = values[i];
    cloned[i] = typeof item === 'string' ? item : String(item ?? '');
  }
  return cloned;
}

function sanitizeMaxEntries(maxEntries?: number): number {
  if (!isFiniteNumber(maxEntries)) {
    return DEFAULT_MAX_TERRAFORM_HISTORY;
  }
  const floored = Math.floor(maxEntries);
  if (floored < MIN_TERRAFORM_HISTORY) {
    return MIN_TERRAFORM_HISTORY;
  }
  if (floored > MAX_TERRAFORM_HISTORY) {
    return MAX_TERRAFORM_HISTORY;
  }
  return floored;
}

function sanitizeStrokeSessionId(value: unknown): number {
  return isFiniteNumber(value) && value >= 0 ? Math.floor(value) : 0;
}

function sanitizeTimestampMs(value: unknown, fallback = 0): number {
  if (isFiniteNumber(value) && value >= 0) {
    return value === 0 ? 0 : value;
  }
  return isFiniteNumber(fallback) && fallback >= 0 ? (fallback === 0 ? 0 : fallback) : 0;
}

function sanitizeToolId(value: unknown): string {
  return typeof value === 'string' && value.length > 0 ? value : 'unknown';
}

function sanitizeEpsilon(epsilon?: number): number {
  return isFiniteNumber(epsilon) && epsilon >= 0
    ? epsilon
    : DEFAULT_SNAPSHOT_CHANGE_EPSILON;
}

function cloneStrokeRecord(record: TerraformStrokeRecord): TerraformStrokeRecord {
  return {
    strokeSessionId: sanitizeStrokeSessionId(record.strokeSessionId),
    toolId: sanitizeToolId(record.toolId),
    timestampMs: sanitizeTimestampMs(record.timestampMs),
    before: cloneTerrainSnapshot(record.before),
    after: cloneTerrainSnapshot(record.after),
  };
}

function clonePendingStroke(pending: TerraformPendingStroke): TerraformPendingStroke {
  return {
    strokeSessionId: sanitizeStrokeSessionId(pending.strokeSessionId),
    toolId: sanitizeToolId(pending.toolId),
    startedAtMs: sanitizeTimestampMs(pending.startedAtMs),
    before: cloneTerrainSnapshot(pending.before),
  };
}

function normalizeState(state?: TerraformHistoryState | null): TerraformHistoryState {
  if (!state || typeof state !== 'object') {
    return createTerraformHistoryState();
  }

  const maxEntries = sanitizeMaxEntries(state.maxEntries);

  const rawUndo = Array.isArray(state.undoStack) ? state.undoStack : [];
  const undoStack: TerraformStrokeRecord[] = [];
  for (let i = 0; i < rawUndo.length; i += 1) {
    const rec = rawUndo[i];
    if (rec && typeof rec === 'object') {
      undoStack.push(cloneStrokeRecord(rec));
    }
  }
  const boundedUndo =
    undoStack.length > maxEntries
      ? undoStack.slice(undoStack.length - maxEntries)
      : undoStack;

  const rawRedo = Array.isArray(state.redoStack) ? state.redoStack : [];
  const redoStack: TerraformStrokeRecord[] = [];
  for (let i = 0; i < rawRedo.length; i += 1) {
    const rec = rawRedo[i];
    if (rec && typeof rec === 'object') {
      redoStack.push(cloneStrokeRecord(rec));
    }
  }
  const boundedRedo =
    redoStack.length > maxEntries
      ? redoStack.slice(redoStack.length - maxEntries)
      : redoStack;

  const pendingStroke =
    state.pendingStroke && typeof state.pendingStroke === 'object'
      ? clonePendingStroke(state.pendingStroke)
      : null;

  return {
    maxEntries,
    undoStack: boundedUndo,
    redoStack: boundedRedo,
    pendingStroke,
  };
}

export function createTerraformHistoryState(maxEntries?: number): TerraformHistoryState {
  return {
    maxEntries: sanitizeMaxEntries(maxEntries),
    undoStack: [],
    redoStack: [],
    pendingStroke: null,
  };
}

export function cloneTerrainSnapshot(
  snapshot: TerrainFieldSnapshot,
): TerrainFieldSnapshot {
  const safeSnapshot =
    snapshot && typeof snapshot === 'object' ? snapshot : { elevations: [] };
  const cloned: TerrainFieldSnapshot = {
    elevations: sanitizeNumberArray(safeSnapshot.elevations),
  };

  if (safeSnapshot.moistures !== undefined) {
    cloned.moistures = sanitizeNumberArray(safeSnapshot.moistures);
  }

  if (safeSnapshot.biomeIds !== undefined) {
    cloned.biomeIds = sanitizeStringArray(safeSnapshot.biomeIds);
  }

  return cloned;
}

export function hasTerrainSnapshotChanged(
  a: TerrainFieldSnapshot,
  b: TerrainFieldSnapshot,
  epsilon?: number,
): boolean {
  const eps = sanitizeEpsilon(epsilon);
  const safeA = a && typeof a === 'object' ? a : { elevations: [] };
  const safeB = b && typeof b === 'object' ? b : { elevations: [] };

  const aElev = Array.isArray(safeA.elevations) ? safeA.elevations : [];
  const bElev = Array.isArray(safeB.elevations) ? safeB.elevations : [];

  if (aElev.length !== bElev.length) {
    return true;
  }

  for (let i = 0; i < aElev.length; i += 1) {
    const diff = Math.abs(sanitizeNumber(aElev[i]) - sanitizeNumber(bElev[i]));
    if (diff > eps) {
      return true;
    }
  }

  const aHasMoistures = safeA.moistures !== undefined;
  const bHasMoistures = safeB.moistures !== undefined;
  if (aHasMoistures !== bHasMoistures) {
    return true;
  }
  if (aHasMoistures && bHasMoistures) {
    const aMoist = Array.isArray(safeA.moistures) ? safeA.moistures : [];
    const bMoist = Array.isArray(safeB.moistures) ? safeB.moistures : [];
    if (aMoist.length !== bMoist.length) {
      return true;
    }
    for (let i = 0; i < aMoist.length; i += 1) {
      const diff = Math.abs(sanitizeNumber(aMoist[i]) - sanitizeNumber(bMoist[i]));
      if (diff > eps) {
        return true;
      }
    }
  }

  const aHasBiomes = safeA.biomeIds !== undefined;
  const bHasBiomes = safeB.biomeIds !== undefined;
  if (aHasBiomes !== bHasBiomes) {
    return true;
  }
  if (aHasBiomes && bHasBiomes) {
    const aBiomes = Array.isArray(safeA.biomeIds) ? safeA.biomeIds : [];
    const bBiomes = Array.isArray(safeB.biomeIds) ? safeB.biomeIds : [];
    if (aBiomes.length !== bBiomes.length) {
      return true;
    }
    for (let i = 0; i < aBiomes.length; i += 1) {
      const valA = typeof aBiomes[i] === 'string' ? aBiomes[i] : String(aBiomes[i] ?? '');
      const valB = typeof bBiomes[i] === 'string' ? bBiomes[i] : String(bBiomes[i] ?? '');
      if (valA !== valB) {
        return true;
      }
    }
  }

  return false;
}

export function beginTerraformStroke(
  state: TerraformHistoryState,
  strokeSessionId: number,
  toolId: string,
  beforeSnapshot: TerrainFieldSnapshot,
  nowMs?: number,
): TerraformHistoryState {
  const safeState = normalizeState(state);
  const pendingStroke: TerraformPendingStroke = {
    strokeSessionId: sanitizeStrokeSessionId(strokeSessionId),
    toolId: sanitizeToolId(toolId),
    startedAtMs: sanitizeTimestampMs(nowMs, 0),
    before: cloneTerrainSnapshot(beforeSnapshot),
  };

  return {
    ...safeState,
    pendingStroke,
  };
}

export function cancelPendingTerraformStroke(
  state: TerraformHistoryState,
): TerraformHistoryState {
  const safeState = normalizeState(state);
  if (safeState.pendingStroke === null) {
    return safeState;
  }

  return {
    ...safeState,
    pendingStroke: null,
  };
}

export function commitTerraformStroke(
  state: TerraformHistoryState,
  afterSnapshot: TerrainFieldSnapshot,
  nowMs?: number,
): TerraformHistoryState {
  const safeState = normalizeState(state);
  if (safeState.pendingStroke === null) {
    return safeState;
  }

  const pending = safeState.pendingStroke;
  const cleanAfter = cloneTerrainSnapshot(afterSnapshot);

  if (!hasTerrainSnapshotChanged(pending.before, cleanAfter)) {
    return {
      ...safeState,
      pendingStroke: null,
    };
  }

  const timestampMs =
    nowMs === undefined
      ? pending.startedAtMs
      : sanitizeTimestampMs(nowMs, 0);

  const record: TerraformStrokeRecord = {
    strokeSessionId: pending.strokeSessionId,
    toolId: pending.toolId,
    timestampMs,
    before: cloneTerrainSnapshot(pending.before),
    after: cleanAfter,
  };

  const nextUndo = [...safeState.undoStack, record];
  const boundedUndo =
    nextUndo.length > safeState.maxEntries
      ? nextUndo.slice(nextUndo.length - safeState.maxEntries)
      : nextUndo;

  return {
    maxEntries: safeState.maxEntries,
    undoStack: boundedUndo,
    redoStack: [],
    pendingStroke: null,
  };
}

export function undoTerraformStroke(
  state: TerraformHistoryState,
): TerraformHistoryStepResult {
  const safeState = cancelPendingTerraformStroke(state);
  if (safeState.undoStack.length === 0) {
    return {
      state: safeState,
      appliedSnapshot: null,
      strokeSessionId: null,
      didChange: false,
    };
  }

  const record = safeState.undoStack[safeState.undoStack.length - 1];
  const nextUndo = safeState.undoStack.slice(0, safeState.undoStack.length - 1);
  const nextRedo = [...safeState.redoStack, record];
  const boundedRedo =
    nextRedo.length > safeState.maxEntries
      ? nextRedo.slice(nextRedo.length - safeState.maxEntries)
      : nextRedo;

  return {
    state: {
      maxEntries: safeState.maxEntries,
      undoStack: nextUndo,
      redoStack: boundedRedo,
      pendingStroke: null,
    },
    appliedSnapshot: cloneTerrainSnapshot(record.before),
    strokeSessionId: record.strokeSessionId,
    didChange: true,
  };
}

export function redoTerraformStroke(
  state: TerraformHistoryState,
): TerraformHistoryStepResult {
  const safeState = cancelPendingTerraformStroke(state);
  if (safeState.redoStack.length === 0) {
    return {
      state: safeState,
      appliedSnapshot: null,
      strokeSessionId: null,
      didChange: false,
    };
  }

  const record = safeState.redoStack[safeState.redoStack.length - 1];
  const nextRedo = safeState.redoStack.slice(0, safeState.redoStack.length - 1);
  const nextUndo = [...safeState.undoStack, record];
  const boundedUndo =
    nextUndo.length > safeState.maxEntries
      ? nextUndo.slice(nextUndo.length - safeState.maxEntries)
      : nextUndo;

  return {
    state: {
      maxEntries: safeState.maxEntries,
      undoStack: boundedUndo,
      redoStack: nextRedo,
      pendingStroke: null,
    },
    appliedSnapshot: cloneTerrainSnapshot(record.after),
    strokeSessionId: record.strokeSessionId,
    didChange: true,
  };
}

export function getTerraformHistorySummary(
  state: TerraformHistoryState,
): TerraformHistorySummary {
  const safeState = normalizeState(state);
  const undoCount = safeState.undoStack.length;
  const redoCount = safeState.redoStack.length;

  return {
    canUndo: undoCount > 0,
    canRedo: redoCount > 0,
    undoCount,
    redoCount,
    hasPendingStroke: safeState.pendingStroke !== null,
  };
}

export function clearTerraformHistory(
  state: TerraformHistoryState,
): TerraformHistoryState {
  const safeState = normalizeState(state);
  return {
    maxEntries: safeState.maxEntries,
    undoStack: [],
    redoStack: [],
    pendingStroke: null,
  };
}
