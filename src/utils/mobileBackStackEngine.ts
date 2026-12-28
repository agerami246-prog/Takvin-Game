/**
 * Pure, deterministic, SSR/test-safe navigation back-stack and viewport safe-area helper
 * for mobile Android WebView / Capacitor and notched/gesture-bar displays.
 *
 * Zero side effects on import: safe to evaluate in Node, Vitest, and SSR environments.
 */

export type BackStackEntry = {
  readonly id: string;
  readonly priority: number;
  readonly labelFa?: string;
};

export type BackStackState = {
  readonly entries: ReadonlyArray<BackStackEntry>;
};

export type PopBackStackResult = {
  readonly popped: BackStackEntry | null;
  readonly nextState: BackStackState;
};

export type SafeAreaCssVars = Readonly<{
  top: string;
  bottom: string;
  left: string;
  right: string;
}>;

const SAFE_AREA_CSS_VARS: SafeAreaCssVars = Object.freeze({
  top: 'env(safe-area-inset-top, 0px)',
  bottom: 'env(safe-area-inset-bottom, 0px)',
  left: 'env(safe-area-inset-left, 0px)',
  right: 'env(safe-area-inset-right, 0px)',
});

function sanitizePriority(priority: number): number {
  if (typeof priority !== 'number' || !Number.isFinite(priority)) {
    return 0;
  }
  return Object.is(priority, -0) ? 0 : priority;
}

function getSafeEntries(state: BackStackState | null | undefined): ReadonlyArray<BackStackEntry> {
  if (!state || !Array.isArray(state.entries)) {
    return [];
  }
  return state.entries;
}

/**
 * Creates an empty, immutable back-stack state.
 */
export function createBackStackState(): BackStackState {
  return { entries: [] };
}

/**
 * Pushes an entry onto the back stack.
 * - Deduplicates by `id`, moving re-pushed entries to the top (most-recently-pushed position).
 * - Guards non-finite `priority` values to `0`.
 * - Never mutates `state` or `state.entries`.
 */
export function pushBackStackEntry(
  state: BackStackState,
  entry: BackStackEntry,
): BackStackState {
  const existingEntries = getSafeEntries(state);
  if (!entry || typeof entry.id !== 'string' || entry.id.trim().length === 0) {
    return { entries: [...existingEntries] };
  }

  const normalizedEntry: BackStackEntry =
    entry.labelFa !== undefined
      ? {
          id: entry.id,
          priority: sanitizePriority(entry.priority),
          labelFa: entry.labelFa,
        }
      : {
          id: entry.id,
          priority: sanitizePriority(entry.priority),
        };

  const filtered = existingEntries.filter((item) => item.id !== normalizedEntry.id);
  return {
    entries: [...filtered, normalizedEntry],
  };
}

/**
 * Removes an entry by `id` cleanly without mutating the input state.
 */
export function removeBackStackEntry(
  state: BackStackState,
  id: string,
): BackStackState {
  const existingEntries = getSafeEntries(state);
  if (typeof id !== 'string' || id.length === 0 || existingEntries.length === 0) {
    return state && Array.isArray(state.entries) ? state : createBackStackState();
  }

  const nextEntries = existingEntries.filter((item) => item.id !== id);
  if (nextEntries.length === existingEntries.length) {
    return state;
  }

  return { entries: nextEntries };
}

/**
 * Pops the highest-priority entry from the stack, breaking ties by most-recently-pushed (LIFO).
 * Returns `{ popped: null, nextState }` when the stack is empty.
 */
export function popTopBackStackEntry(state: BackStackState): PopBackStackResult {
  const existingEntries = getSafeEntries(state);
  if (existingEntries.length === 0) {
    return {
      popped: null,
      nextState: state && Array.isArray(state.entries) ? state : createBackStackState(),
    };
  }

  let topIndex = 0;
  let topPriority = sanitizePriority(existingEntries[0].priority);

  for (let i = 1; i < existingEntries.length; i += 1) {
    const candidatePriority = sanitizePriority(existingEntries[i].priority);
    if (candidatePriority >= topPriority) {
      topPriority = candidatePriority;
      topIndex = i;
    }
  }

  const popped = existingEntries[topIndex];
  const nextEntries = [
    ...existingEntries.slice(0, topIndex),
    ...existingEntries.slice(topIndex + 1),
  ];

  return {
    popped,
    nextState: { entries: nextEntries },
  };
}

/**
 * Returns standard `env(safe-area-inset-*, 0px)` CSS fallbacks for all 4 viewport edges
 * so notched Android/iOS displays and gesture navigation bars never clip HUD controls.
 */
export function resolveSafeAreaCssVars(): SafeAreaCssVars {
  return SAFE_AREA_CSS_VARS;
}
