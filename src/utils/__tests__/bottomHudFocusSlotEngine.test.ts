import { describe, expect, it } from 'vitest';
import { resolveBottomHudVisibility } from '../bottomHudFocusSlotEngine';

describe('bottomHudFocusSlotEngine', () => {
  describe('resolveBottomHudVisibility', () => {
    it('shows bottom dock, mission banner, and next-step pill normally when no inspector or modal is active', () => {
      expect(
        resolveBottomHudVisibility({
          hasActiveInspector: false,
          hasBlockingModal: false,
        }),
      ).toEqual({
        showInspectorCard: false,
        showBottomDock: true,
        showMissionBanner: true,
        showNextStepPill: true,
      });
    });

    it('shows only the inspector card and hides dock, mission banner, and next-step pill when inspecting an entity', () => {
      expect(
        resolveBottomHudVisibility({
          hasActiveInspector: true,
          hasBlockingModal: false,
        }),
      ).toEqual({
        showInspectorCard: true,
        showBottomDock: false,
        showMissionBanner: false,
        showNextStepPill: false,
      });
    });

    it('hides all four bottom HUD elements when a blocking modal is open (with or without an active inspector)', () => {
      expect(
        resolveBottomHudVisibility({
          hasActiveInspector: false,
          hasBlockingModal: true,
        }),
      ).toEqual({
        showInspectorCard: false,
        showBottomDock: false,
        showMissionBanner: false,
        showNextStepPill: false,
      });

      expect(
        resolveBottomHudVisibility({
          hasActiveInspector: true,
          hasBlockingModal: true,
        }),
      ).toEqual({
        showInspectorCard: false,
        showBottomDock: false,
        showMissionBanner: false,
        showNextStepPill: false,
      });
    });
  });
});
