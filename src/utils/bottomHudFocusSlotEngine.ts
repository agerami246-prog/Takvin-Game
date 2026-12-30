/**
 * Pure, deterministic, SSR/test-safe Bottom HUD Focus Slot resolver.
 *
 * Enforces an exclusive bottom-screen focus slot so entity/animal/building/wonder
 * inspector cards never overlap or get buried under the Bottom Category Dock,
 * Active Mission Banner, or floating Next-Step ("قدم بعدی") pill.
 *
 * Zero side effects on import: safe to evaluate in Node, Vitest, Bun, and SSR.
 */

export interface BottomHudFocusSlotState {
  readonly hasActiveInspector: boolean;
  readonly hasBlockingModal: boolean;
}

export interface BottomHudVisibility {
  readonly showInspectorCard: boolean;
  readonly showBottomDock: boolean;
  readonly showMissionBanner: boolean;
  readonly showNextStepPill: boolean;
}

export function resolveBottomHudVisibility(
  state: BottomHudFocusSlotState,
): BottomHudVisibility {
  if (state.hasBlockingModal) {
    return {
      showInspectorCard: false,
      showBottomDock: false,
      showMissionBanner: false,
      showNextStepPill: false,
    };
  }

  if (state.hasActiveInspector) {
    return {
      showInspectorCard: true,
      showBottomDock: false,
      showMissionBanner: false,
      showNextStepPill: false,
    };
  }

  return {
    showInspectorCard: false,
    showBottomDock: true,
    showMissionBanner: true,
    showNextStepPill: true,
  };
}
