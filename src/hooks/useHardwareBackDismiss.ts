import { useEffect, useId, useRef } from 'react';
import {
  createBackStackState,
  popTopBackStackEntry,
  pushBackStackEntry,
  removeBackStackEntry,
  type BackStackState,
} from '../utils/mobileBackStackEngine';

export interface UseHardwareBackDismissOptions {
  readonly id?: string;
  readonly priority?: number;
  readonly labelFa?: string;
}

const HISTORY_GUARD_FLAG = '__takvinHardwareBackGuard';

let sharedBackStackState: BackStackState = createBackStackState();
const dismissHandlerRegistry = new Map<string, () => void>();
let listenersAttached = false;

function hasHistoryGuardState(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const state = window.history?.state as Record<string, unknown> | null | undefined;
    return Boolean(state && state[HISTORY_GUARD_FLAG] === true);
  } catch {
    return false;
  }
}

function pushHistoryGuardState(): void {
  if (typeof window === 'undefined') return;
  try {
    if (!window.history || typeof window.history.pushState !== 'function') return;
    if (hasHistoryGuardState()) return;
    const currentState =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {};
    window.history.pushState(
      {
        ...currentState,
        [HISTORY_GUARD_FLAG]: true,
      },
      '',
    );
  } catch {
    // Ignore history API restrictions in sandboxed iframes or opaque origins
  }
}

function popAndInvokeTopDismiss(rearmHistoryGuardIfRemaining: boolean): boolean {
  const { popped, nextState } = popTopBackStackEntry(sharedBackStackState);
  if (!popped) {
    detachListenersIfIdle();
    return false;
  }

  sharedBackStackState = nextState;
  const dismissHandler = dismissHandlerRegistry.get(popped.id);
  dismissHandlerRegistry.delete(popped.id);

  if (sharedBackStackState.entries.length === 0) {
    detachListenersIfIdle();
  } else if (rearmHistoryGuardIfRemaining) {
    pushHistoryGuardState();
  }

  if (dismissHandler) {
    try {
      dismissHandler();
    } catch {
      // Prevent one overlay dismiss error from corrupting the shared back stack
    }
  }

  return true;
}

function handleWindowKeyDown(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.key !== 'Escape') {
    return;
  }
  if (sharedBackStackState.entries.length === 0) {
    return;
  }
  event.preventDefault();
  popAndInvokeTopDismiss(false);
}

function handleWindowPopState(): void {
  if (sharedBackStackState.entries.length === 0) {
    return;
  }
  popAndInvokeTopDismiss(true);
}

function attachListenersIfNeeded(): void {
  if (typeof window === 'undefined' || listenersAttached) {
    return;
  }
  window.addEventListener('keydown', handleWindowKeyDown);
  window.addEventListener('popstate', handleWindowPopState);
  listenersAttached = true;
}

function detachListenersIfIdle(): void {
  if (typeof window === 'undefined' || !listenersAttached) {
    return;
  }
  if (sharedBackStackState.entries.length > 0) {
    return;
  }
  window.removeEventListener('keydown', handleWindowKeyDown);
  window.removeEventListener('popstate', handleWindowPopState);
  listenersAttached = false;
}

/**
 * Registers an open modal, drawer, or bottom sheet into the shared LIFO/priority
 * back stack so Android hardware Back (`popstate`) and desktop `Escape` dismiss
 * ONLY the topmost open overlay instead of exiting the game abruptly.
 *
 * Completely inert in SSR/headless environments with full listener cleanup.
 */
export function useHardwareBackDismiss(
  isOpen: boolean,
  onDismiss: () => void,
  options?: UseHardwareBackDismissOptions,
): void {
  const generatedId = useId();
  const entryId =
    typeof options?.id === 'string' && options.id.trim().length > 0
      ? options.id
      : `hw_back_${generatedId}`;
  const priority = typeof options?.priority === 'number' ? options.priority : 0;
  const labelFa = options?.labelFa;

  const latestDismissRef = useRef(onDismiss);
  latestDismissRef.current = onDismiss;

  useEffect(() => {
    if (typeof window === 'undefined' || !isOpen) {
      return;
    }

    const wasEmpty = sharedBackStackState.entries.length === 0;
    sharedBackStackState = pushBackStackEntry(sharedBackStackState, {
      id: entryId,
      priority,
      ...(labelFa !== undefined ? { labelFa } : {}),
    });
    dismissHandlerRegistry.set(entryId, () => {
      latestDismissRef.current();
    });

    attachListenersIfNeeded();
    if (wasEmpty) {
      pushHistoryGuardState();
    }

    return () => {
      sharedBackStackState = removeBackStackEntry(sharedBackStackState, entryId);
      dismissHandlerRegistry.delete(entryId);
      detachListenersIfIdle();
    };
  }, [isOpen, entryId, priority, labelFa]);
}
