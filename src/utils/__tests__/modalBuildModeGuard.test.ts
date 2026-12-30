import { describe, expect, it } from 'vitest';
import {
  resolveBuildModeAfterModalClose,
  shouldAllowBuildModeActivation,
  shouldResetBuildModeOnModalTransition,
  shouldShowFtueCoachOverlay,
  type FtueSpotlightVisibilityInput,
  type ModalCloseReason,
} from '../modalBuildModeGuard';

describe('modalBuildModeGuard', () => {
  it('always returns false (neutral mode) when closing any modal or overlay', () => {
    const reasons: ModalCloseReason[] = [
      'close_active_modal',
      'close_town_hall',
      'close_world_3d',
      'close_system_overlay',
      'close_secondary_modal',
      'close_encyclopedia',
      'close_crisis',
      'close_market_shop',
      'hardware_back',
    ];

    for (const reason of reasons) {
      expect(resolveBuildModeAfterModalClose(reason, true)).toBe(false);
      expect(resolveBuildModeAfterModalClose(reason, false)).toBe(false);
    }
    expect(resolveBuildModeAfterModalClose()).toBe(false);
  });

  it('allows build mode activation only from explicit player clicks', () => {
    expect(shouldAllowBuildModeActivation('explicit_player_click')).toBe(true);
    expect(shouldAllowBuildModeActivation('modal_close')).toBe(false);
    expect(shouldAllowBuildModeActivation('locked_hint')).toBe(false);
    expect(shouldAllowBuildModeActivation('auto_resume')).toBe(false);
  });

  it('resets uncontrolled 3D build mode only when modal overlay transitions true -> false', () => {
    expect(
      shouldResetBuildModeOnModalTransition({
        currentBuildMode: true,
        prevModalOverlayOpen: true,
        nextModalOverlayOpen: false,
        isControlled: false,
      }),
    ).toBe(true);

    // Controlled prop must be managed by parent (GamePage)
    expect(
      shouldResetBuildModeOnModalTransition({
        currentBuildMode: true,
        prevModalOverlayOpen: true,
        nextModalOverlayOpen: false,
        isControlled: true,
      }),
    ).toBe(false);

    // Opening a modal or remaining closed should not trigger redundant reset
    expect(
      shouldResetBuildModeOnModalTransition({
        currentBuildMode: true,
        prevModalOverlayOpen: false,
        nextModalOverlayOpen: true,
        isControlled: false,
      }),
    ).toBe(false);
    expect(
      shouldResetBuildModeOnModalTransition({
        currentBuildMode: false,
        prevModalOverlayOpen: true,
        nextModalOverlayOpen: false,
        isControlled: false,
      }),
    ).toBe(false);
  });

  it('hides FTUE spotlight overlay whenever HeroDashboard, story, or other modals are open', () => {
    const baseInput: FtueSpotlightVisibilityInput = {
      isTutorialActive: true,
      photoModeActive: false,
      isZenMode: false,
      isLiveTerraformingActive: false,
      ftueStepIndex: 2,
      isGenesisPlaying: false,
      isInteractiveGuideOpen: false,
      isCrisisModalOpen: false,
      hasPendingLevelUp: false,
      activeModal: null,
      hasOpenSecondaryModal: false,
      hasOpenSystemOverlay: false,
      isHeroStoryModalOpen: false,
    };

    expect(shouldShowFtueCoachOverlay(baseInput)).toBe(true);
    expect(shouldShowFtueCoachOverlay({ ...baseInput, activeModal: 'cards' })).toBe(true);

    // Must never block HeroDashboard ('army'), skill unlock, or story modal
    expect(shouldShowFtueCoachOverlay({ ...baseInput, activeModal: 'army' })).toBe(false);
    expect(shouldShowFtueCoachOverlay({ ...baseInput, isHeroStoryModalOpen: true })).toBe(false);
    expect(shouldShowFtueCoachOverlay({ ...baseInput, activeModal: 'daos' })).toBe(false);
    expect(shouldShowFtueCoachOverlay({ ...baseInput, activeModal: 'battle' })).toBe(false);
    expect(shouldShowFtueCoachOverlay({ ...baseInput, hasOpenSecondaryModal: true })).toBe(false);
    expect(shouldShowFtueCoachOverlay({ ...baseInput, hasOpenSystemOverlay: true })).toBe(false);

    // Handles non-finite step index safely without throwing or returning invalid state
    expect(
      shouldShowFtueCoachOverlay({
        ...baseInput,
        isLiveTerraformingActive: true,
        ftueStepIndex: Number.NaN,
      }),
    ).toBe(false);
    expect(
      shouldShowFtueCoachOverlay({
        ...baseInput,
        isLiveTerraformingActive: true,
        ftueStepIndex: 1,
      }),
    ).toBe(true);
  });
});
