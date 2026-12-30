import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAX_TERRAFORM_HISTORY,
  TERRAFORMING_UNDO_REDO_SCHEMA_VERSION,
  beginTerraformStroke,
  cancelPendingTerraformStroke,
  clearTerraformHistory,
  cloneTerrainSnapshot,
  commitTerraformStroke,
  createTerraformHistoryState,
  getTerraformHistorySummary,
  hasTerrainSnapshotChanged,
  redoTerraformStroke,
  undoTerraformStroke,
  type TerrainFieldSnapshot,
} from '../terraformingUndoRedoEngine';

describe('terraformingUndoRedoEngine — Phase 13 Bounded Undo/Redo Stroke History', () => {
  it('preserves schemaVersion 2 and guards maxEntries bounds cleanly', () => {
    expect(TERRAFORMING_UNDO_REDO_SCHEMA_VERSION).toBe(2);
    expect(DEFAULT_MAX_TERRAFORM_HISTORY).toBe(25);

    const defaultState = createTerraformHistoryState();
    expect(defaultState).toEqual({
      maxEntries: DEFAULT_MAX_TERRAFORM_HISTORY,
      undoStack: [],
      redoStack: [],
      pendingStroke: null,
    });
    expect(getTerraformHistorySummary(defaultState)).toEqual({
      canUndo: false,
      canRedo: false,
      undoCount: 0,
      redoCount: 0,
      hasPendingStroke: false,
    });

    expect(createTerraformHistoryState(Number.NaN).maxEntries).toBe(
      DEFAULT_MAX_TERRAFORM_HISTORY,
    );
    expect(createTerraformHistoryState(Number.POSITIVE_INFINITY).maxEntries).toBe(
      DEFAULT_MAX_TERRAFORM_HISTORY,
    );
    expect(createTerraformHistoryState(0).maxEntries).toBe(1);
    expect(createTerraformHistoryState(-12).maxEntries).toBe(1);
    expect(createTerraformHistoryState(250).maxEntries).toBe(100);
    expect(createTerraformHistoryState(12.8).maxEntries).toBe(12);
  });

  it('commits a stroke from pendingStroke, clears pendingStroke, and clears existing redoStack', () => {
    let state = createTerraformHistoryState();

    const s0: TerrainFieldSnapshot = {
      elevations: [0, 0, 0],
      moistures: [0.5, 0.5, 0.5],
      biomeIds: ['plains', 'plains', 'plains'],
    };
    const s1: TerrainFieldSnapshot = {
      elevations: [1.5, 0.5, 0],
      moistures: [0.5, 0.5, 0.5],
      biomeIds: ['hills', 'plains', 'plains'],
    };
    const s2: TerrainFieldSnapshot = {
      elevations: [1.5, 2.0, -0.5],
      moistures: [0.5, 0.4, 0.7],
      biomeIds: ['hills', 'mountain', 'wetland'],
    };

    // Stroke 1
    state = beginTerraformStroke(state, 1, 'raise_brush', s0, 1000);
    expect(getTerraformHistorySummary(state).hasPendingStroke).toBe(true);
    expect(state.pendingStroke).toEqual({
      strokeSessionId: 1,
      toolId: 'raise_brush',
      startedAtMs: 1000,
      before: s0,
    });

    state = commitTerraformStroke(state, s1, 1250);
    expect(state.pendingStroke).toBeNull();
    expect(state.undoStack).toHaveLength(1);
    expect(state.redoStack).toHaveLength(0);
    expect(state.undoStack[0]).toEqual({
      strokeSessionId: 1,
      toolId: 'raise_brush',
      timestampMs: 1250,
      before: s0,
      after: s1,
    });

    // Undo stroke 1 so redoStack is populated
    const undoRes = undoTerraformStroke(state);
    state = undoRes.state;
    expect(undoRes.didChange).toBe(true);
    expect(state.undoStack).toHaveLength(0);
    expect(state.redoStack).toHaveLength(1);

    // Committing a new stroke 2 branches history and clears redoStack
    state = beginTerraformStroke(state, 2, 'dig_channel', s0, 2000);
    state = commitTerraformStroke(state, s2, 2300);
    expect(state.pendingStroke).toBeNull();
    expect(state.undoStack).toHaveLength(1);
    expect(state.redoStack).toHaveLength(0);
    expect(state.undoStack[0].strokeSessionId).toBe(2);
    expect(state.undoStack[0].toolId).toBe('dig_channel');
    expect(state.undoStack[0].after).toEqual(s2);
  });

  it('restores exact before/after snapshots across multi-stroke undo and redo sequences', () => {
    let state = createTerraformHistoryState();

    const snap0: TerrainFieldSnapshot = { elevations: [0, 0, 0, 0] };
    const snap1: TerrainFieldSnapshot = { elevations: [1, 0, 0, 0] };
    const snap2: TerrainFieldSnapshot = { elevations: [1, 2, 0, 0] };
    const snap3: TerrainFieldSnapshot = { elevations: [1, 2, -1, 0] };

    state = beginTerraformStroke(state, 10, 'raise_brush', snap0, 100);
    state = commitTerraformStroke(state, snap1, 150);

    state = beginTerraformStroke(state, 11, 'flatten_plateau', snap1, 200);
    state = commitTerraformStroke(state, snap2, 250);

    state = beginTerraformStroke(state, 12, 'dig_channel', snap2, 300);
    state = commitTerraformStroke(state, snap3, 350);

    expect(getTerraformHistorySummary(state)).toEqual({
      canUndo: true,
      canRedo: false,
      undoCount: 3,
      redoCount: 0,
      hasPendingStroke: false,
    });

    // Undo 3 -> 2
    const u1 = undoTerraformStroke(state);
    expect(u1.didChange).toBe(true);
    expect(u1.strokeSessionId).toBe(12);
    expect(u1.appliedSnapshot).toEqual(snap2);
    state = u1.state;

    // Undo 2 -> 1
    const u2 = undoTerraformStroke(state);
    expect(u2.didChange).toBe(true);
    expect(u2.strokeSessionId).toBe(11);
    expect(u2.appliedSnapshot).toEqual(snap1);
    state = u2.state;

    // Undo 1 -> 0
    const u3 = undoTerraformStroke(state);
    expect(u3.didChange).toBe(true);
    expect(u3.strokeSessionId).toBe(10);
    expect(u3.appliedSnapshot).toEqual(snap0);
    state = u3.state;

    // Undo on empty stack is a safe no-op
    const uEmpty = undoTerraformStroke(state);
    expect(uEmpty.didChange).toBe(false);
    expect(uEmpty.appliedSnapshot).toBeNull();
    expect(uEmpty.strokeSessionId).toBeNull();
    expect(uEmpty.state).toEqual(state);

    // Redo 0 -> 1 -> 2 -> 3
    const r1 = redoTerraformStroke(state);
    expect(r1.didChange).toBe(true);
    expect(r1.strokeSessionId).toBe(10);
    expect(r1.appliedSnapshot).toEqual(snap1);
    state = r1.state;

    const r2 = redoTerraformStroke(state);
    expect(r2.didChange).toBe(true);
    expect(r2.strokeSessionId).toBe(11);
    expect(r2.appliedSnapshot).toEqual(snap2);
    state = r2.state;

    const r3 = redoTerraformStroke(state);
    expect(r3.didChange).toBe(true);
    expect(r3.strokeSessionId).toBe(12);
    expect(r3.appliedSnapshot).toEqual(snap3);
    state = r3.state;

    // Redo on empty redoStack is a safe no-op
    const rEmpty = redoTerraformStroke(state);
    expect(rEmpty.didChange).toBe(false);
    expect(rEmpty.appliedSnapshot).toBeNull();
    expect(rEmpty.strokeSessionId).toBeNull();
    expect(rEmpty.state).toEqual(state);

    // Clear resets stacks while keeping maxEntries
    const cleared = clearTerraformHistory(state);
    expect(cleared).toEqual({
      maxEntries: DEFAULT_MAX_TERRAFORM_HISTORY,
      undoStack: [],
      redoStack: [],
      pendingStroke: null,
    });
  });

  it('cancels pendingStroke cleanly on mid-stroke abort without touching undo/redo stacks', () => {
    let state = createTerraformHistoryState();

    const s0: TerrainFieldSnapshot = { elevations: [0, 0] };
    const s1: TerrainFieldSnapshot = { elevations: [2, 0] };
    const s2: TerrainFieldSnapshot = { elevations: [2, 3] };

    // Commit stroke 1 and undo/redo setup
    state = beginTerraformStroke(state, 1, 'raise_brush', s0, 100);
    state = commitTerraformStroke(state, s1, 150);
    state = beginTerraformStroke(state, 2, 'raise_brush', s1, 200);
    state = commitTerraformStroke(state, s2, 250);
    state = undoTerraformStroke(state).state;

    const snapshotBeforeAbort = state;

    // Begin stroke 3, then simulate 2-finger pinch abort (Phase 12 abortedActiveStroke)
    state = beginTerraformStroke(state, 3, 'dig_channel', s1, 300);
    expect(state.pendingStroke?.strokeSessionId).toBe(3);

    state = cancelPendingTerraformStroke(state);
    expect(state.pendingStroke).toBeNull();
    expect(state.undoStack).toEqual(snapshotBeforeAbort.undoStack);
    expect(state.redoStack).toEqual(snapshotBeforeAbort.redoStack);

    // Calling commit after cancel is a safe no-op
    const afterCommit = commitTerraformStroke(state, { elevations: [99, 99] }, 350);
    expect(afterCommit).toEqual(state);

    // Dangling pending stroke is safely cleared when undoTerraformStroke is invoked
    let danglingState = beginTerraformStroke(state, 4, 'raise_brush', s1, 400);
    const undoWithDangling = undoTerraformStroke(danglingState);
    expect(undoWithDangling.didChange).toBe(true);
    expect(undoWithDangling.strokeSessionId).toBe(1);
    expect(undoWithDangling.state.pendingStroke).toBeNull();
  });

  it('skips committing no-op strokes within epsilon and detects real changes accurately', () => {
    const base: TerrainFieldSnapshot = {
      elevations: [1.0, 2.0],
      moistures: [0.3, 0.4],
      biomeIds: ['forest', 'plains'],
    };
    const withinEpsilon: TerrainFieldSnapshot = {
      elevations: [1.0 + 1e-6, 2.0 - 5e-6],
      moistures: [0.3 + 1e-7, 0.4],
      biomeIds: ['forest', 'plains'],
    };
    const outsideEpsilon: TerrainFieldSnapshot = {
      elevations: [1.0 + 1e-3, 2.0],
      moistures: [0.3, 0.4],
      biomeIds: ['forest', 'plains'],
    };
    const biomeChanged: TerrainFieldSnapshot = {
      elevations: [1.0, 2.0],
      moistures: [0.3, 0.4],
      biomeIds: ['forest', 'desert'],
    };

    expect(hasTerrainSnapshotChanged(base, withinEpsilon)).toBe(false);
    expect(hasTerrainSnapshotChanged(base, outsideEpsilon)).toBe(true);
    expect(hasTerrainSnapshotChanged(base, biomeChanged)).toBe(true);

    let state = createTerraformHistoryState();
    // Seed a redo entry first to verify a no-op commit does NOT wipe redoStack
    state = beginTerraformStroke(state, 1, 'raise_brush', base, 100);
    state = commitTerraformStroke(state, outsideEpsilon, 120);
    state = undoTerraformStroke(state).state;
    expect(state.redoStack).toHaveLength(1);

    // No-op stroke
    state = beginTerraformStroke(state, 2, 'raise_brush', base, 200);
    state = commitTerraformStroke(state, withinEpsilon, 220);

    expect(state.pendingStroke).toBeNull();
    expect(state.undoStack).toHaveLength(0);
    expect(state.redoStack).toHaveLength(1);
  });

  it('enforces bounded history by evicting the oldest entries when exceeding maxEntries', () => {
    let state = createTerraformHistoryState(3);
    expect(state.maxEntries).toBe(3);

    for (let i = 1; i <= 5; i += 1) {
      const before: TerrainFieldSnapshot = { elevations: [i - 1] };
      const after: TerrainFieldSnapshot = { elevations: [i] };
      state = beginTerraformStroke(state, i, 'raise_brush', before, i * 100);
      state = commitTerraformStroke(state, after, i * 100 + 50);
    }

    expect(state.undoStack).toHaveLength(3);
    expect(state.undoStack.map((r) => r.strokeSessionId)).toEqual([3, 4, 5]);
    expect(state.undoStack.map((r) => r.after.elevations[0])).toEqual([3, 4, 5]);
  });

  it('defensively clones arrays and sanitizes NaN/Infinity values against external mutation', () => {
    const rawElevations = [1, Number.NaN, Number.POSITIVE_INFINITY, -2];
    const rawMoistures = [0.2, Number.NEGATIVE_INFINITY];
    const rawBiomes = ['plains', 'alpine'];

    const inputSnapshot: TerrainFieldSnapshot = {
      elevations: rawElevations,
      moistures: rawMoistures,
      biomeIds: rawBiomes,
    };

    const cloned = cloneTerrainSnapshot(inputSnapshot);
    expect(cloned).toEqual({
      elevations: [1, 0, 0, -2],
      moistures: [0.2, 0],
      biomeIds: ['plains', 'alpine'],
    });

    let state = createTerraformHistoryState();
    state = beginTerraformStroke(state, 1, 'raise_brush', inputSnapshot, 500);

    // Mutate input arrays after beginTerraformStroke
    rawElevations[0] = 999;
    rawMoistures[0] = 999;
    rawBiomes[0] = 'corrupted';

    expect(state.pendingStroke?.before).toEqual({
      elevations: [1, 0, 0, -2],
      moistures: [0.2, 0],
      biomeIds: ['plains', 'alpine'],
    });

    const afterElevations = [4, 0, 0, -2];
    const afterSnapshot: TerrainFieldSnapshot = {
      elevations: afterElevations,
      moistures: [0.6, 0],
      biomeIds: ['hills', 'alpine'],
    };

    state = commitTerraformStroke(state, afterSnapshot, 600);
    // Mutate afterSnapshot after commit
    afterElevations[0] = -888;

    expect(state.undoStack[0].after.elevations).toEqual([4, 0, 0, -2]);

    // Mutate appliedSnapshot returned by undo & redo
    const undoStep = undoTerraformStroke(state);
    expect(undoStep.appliedSnapshot).not.toBeNull();
    (undoStep.appliedSnapshot!.elevations as number[])[0] = -777;
    expect(undoStep.state.redoStack[0].before.elevations).toEqual([1, 0, 0, -2]);

    const redoStep = redoTerraformStroke(undoStep.state);
    expect(redoStep.appliedSnapshot).not.toBeNull();
    (redoStep.appliedSnapshot!.elevations as number[])[0] = -666;
    expect(redoStep.state.undoStack[0].after.elevations).toEqual([4, 0, 0, -2]);
  });
});
