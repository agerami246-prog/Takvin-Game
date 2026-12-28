import { describe, expect, it } from 'vitest';
import {
  createBackStackState,
  popTopBackStackEntry,
  pushBackStackEntry,
  removeBackStackEntry,
  resolveSafeAreaCssVars,
  type BackStackState,
} from '../mobileBackStackEngine';

describe('mobileBackStackEngine', () => {
  describe('createBackStackState', () => {
    it('creates an empty immutable back-stack state', () => {
      const state = createBackStackState();
      expect(state).toEqual({ entries: [] });
      expect(state.entries).toHaveLength(0);
    });
  });

  describe('pushBackStackEntry', () => {
    it('preserves LIFO insertion order for equal-priority entries without mutating prior state', () => {
      const s0 = createBackStackState();
      const s1 = pushBackStackEntry(s0, { id: 'modal-a', priority: 10, labelFa: 'پنجره الف' });
      const s2 = pushBackStackEntry(s1, { id: 'modal-b', priority: 10, labelFa: 'پنجره ب' });
      const s3 = pushBackStackEntry(s2, { id: 'modal-c', priority: 10 });

      expect(s0.entries).toEqual([]);
      expect(s1.entries.map((e) => e.id)).toEqual(['modal-a']);
      expect(s2.entries.map((e) => e.id)).toEqual(['modal-a', 'modal-b']);
      expect(s3.entries.map((e) => e.id)).toEqual(['modal-a', 'modal-b', 'modal-c']);
    });

    it('deduplicates entries by id and moves re-pushed entries to the top', () => {
      let state = createBackStackState();
      state = pushBackStackEntry(state, { id: 'sheet-a', priority: 5, labelFa: 'قدیمی' });
      state = pushBackStackEntry(state, { id: 'sheet-b', priority: 5 });
      state = pushBackStackEntry(state, { id: 'sheet-c', priority: 5 });

      const updated = pushBackStackEntry(state, {
        id: 'sheet-a',
        priority: 5,
        labelFa: 'جدید',
      });

      expect(state.entries.map((e) => e.id)).toEqual(['sheet-a', 'sheet-b', 'sheet-c']);
      expect(updated.entries.map((e) => e.id)).toEqual(['sheet-b', 'sheet-c', 'sheet-a']);
      expect(updated.entries[2]).toEqual({ id: 'sheet-a', priority: 5, labelFa: 'جدید' });
    });

    it('guards non-finite priorities (NaN, Infinity, -Infinity) to 0', () => {
      let state = createBackStackState();
      state = pushBackStackEntry(state, { id: 'nan-entry', priority: Number.NaN });
      state = pushBackStackEntry(state, { id: 'pos-inf', priority: Number.POSITIVE_INFINITY });
      state = pushBackStackEntry(state, { id: 'neg-inf', priority: Number.NEGATIVE_INFINITY });
      state = pushBackStackEntry(state, { id: 'neg-zero', priority: -0 });

      expect(state.entries).toEqual([
        { id: 'nan-entry', priority: 0 },
        { id: 'pos-inf', priority: 0 },
        { id: 'neg-inf', priority: 0 },
        { id: 'neg-zero', priority: 0 },
      ]);
      expect(Object.is(state.entries[3].priority, 0)).toBe(true);
    });
  });

  describe('popTopBackStackEntry', () => {
    it('returns { popped: null, nextState } when the stack is empty', () => {
      const empty = createBackStackState();
      const result = popTopBackStackEntry(empty);

      expect(result.popped).toBeNull();
      expect(result.nextState.entries).toEqual([]);
    });

    it('pops higher-priority overlays first and breaks ties by LIFO order', () => {
      let state = createBackStackState();
      state = pushBackStackEntry(state, { id: 'base-modal', priority: 10 });
      state = pushBackStackEntry(state, { id: 'urgent-help', priority: 40, labelFa: 'راهنما' });
      state = pushBackStackEntry(state, { id: 'drawer-1', priority: 20 });
      state = pushBackStackEntry(state, { id: 'drawer-2', priority: 20 });

      const first = popTopBackStackEntry(state);
      expect(first.popped?.id).toBe('urgent-help');
      expect(first.nextState.entries.map((e) => e.id)).toEqual([
        'base-modal',
        'drawer-1',
        'drawer-2',
      ]);
      // Original state remains untouched
      expect(state.entries).toHaveLength(4);

      const second = popTopBackStackEntry(first.nextState);
      expect(second.popped?.id).toBe('drawer-2');
      expect(second.nextState.entries.map((e) => e.id)).toEqual(['base-modal', 'drawer-1']);

      const third = popTopBackStackEntry(second.nextState);
      expect(third.popped?.id).toBe('drawer-1');
      expect(third.nextState.entries.map((e) => e.id)).toEqual(['base-modal']);

      const fourth = popTopBackStackEntry(third.nextState);
      expect(fourth.popped?.id).toBe('base-modal');
      expect(fourth.nextState.entries).toEqual([]);

      const fifth = popTopBackStackEntry(fourth.nextState);
      expect(fifth.popped).toBeNull();
      expect(fifth.nextState.entries).toEqual([]);
    });

    it('safely treats non-finite priorities in manually constructed state as 0', () => {
      const rawState: BackStackState = {
        entries: [
          { id: 'corrupt-priority', priority: Number.NaN },
          { id: 'normal-entry', priority: 1 },
        ],
      };

      const res = popTopBackStackEntry(rawState);
      expect(res.popped?.id).toBe('normal-entry');
      expect(res.nextState.entries.map((e) => e.id)).toEqual(['corrupt-priority']);
    });
  });

  describe('removeBackStackEntry', () => {
    it('removes arbitrary middle/edge entries cleanly without mutating previous state', () => {
      let state = createBackStackState();
      state = pushBackStackEntry(state, { id: 'a', priority: 1 });
      state = pushBackStackEntry(state, { id: 'b', priority: 2 });
      state = pushBackStackEntry(state, { id: 'c', priority: 3 });

      const withoutMiddle = removeBackStackEntry(state, 'b');
      expect(withoutMiddle.entries.map((e) => e.id)).toEqual(['a', 'c']);
      expect(state.entries.map((e) => e.id)).toEqual(['a', 'b', 'c']);

      const unchanged = removeBackStackEntry(withoutMiddle, 'does-not-exist');
      expect(unchanged.entries.map((e) => e.id)).toEqual(['a', 'c']);
    });
  });

  describe('resolveSafeAreaCssVars', () => {
    it('returns valid env(safe-area-inset-*, 0px) strings for all 4 viewport edges', () => {
      const vars = resolveSafeAreaCssVars();

      expect(vars).toEqual({
        top: 'env(safe-area-inset-top, 0px)',
        bottom: 'env(safe-area-inset-bottom, 0px)',
        left: 'env(safe-area-inset-left, 0px)',
        right: 'env(safe-area-inset-right, 0px)',
      });
      expect(vars.top).toMatch(/^env\(safe-area-inset-top,\s*0px\)$/);
      expect(vars.bottom).toMatch(/^env\(safe-area-inset-bottom,\s*0px\)$/);
      expect(vars.left).toMatch(/^env\(safe-area-inset-left,\s*0px\)$/);
      expect(vars.right).toMatch(/^env\(safe-area-inset-right,\s*0px\)$/);
    });
  });
});
