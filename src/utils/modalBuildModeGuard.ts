/**
 * Pure deterministic guard helpers ensuring build placement mode never
 * auto-activates when closing modals, drawers, or secondary overlays, and
 * ensuring tutorial spotlight overlays stay hidden behind active modals.
 *
 * SSR-safe, zero side effects, zero window/document/WebGL dependencies.
 */

export type ModalCloseReason =
  | 'close_active_modal'
  | 'close_town_hall'
  | 'close_world_3d'
  | 'close_system_overlay'
  | 'close_secondary_modal'
  | 'close_encyclopedia'
  | 'close_crisis'
  | 'close_market_shop'
  | 'hardware_back';

export interface BuildModeTransitionInput {
  readonly currentBuildMode: boolean;
  readonly prevModalOverlayOpen: boolean;
  readonly nextModalOverlayOpen: boolean;
  readonly isControlled: boolean;
}

/**
 * Closing any modal or overlay must ALWAYS return the game to neutral mode
 * (`isBuildPlacementMode = false`). Build mode may only be activated by an
 * explicit player click on the build control.
 */
export function resolveBuildModeAfterModalClose(
  _reason?: ModalCloseReason,
  _previousBuildMode?: boolean,
): false {
  return false;
}

/**
 * Determines whether an uncontrolled 3D viewport's internal build mode flag
 * should reset to `false` when a modal overlay finishes closing.
 */
export function shouldResetBuildModeOnModalTransition(
  input: BuildModeTransitionInput,
): boolean {
  if (!input || input.isControlled) {
    return false;
  }
  return Boolean(
    input.prevModalOverlayOpen &&
      !input.nextModalOverlayOpen &&
      input.currentBuildMode,
  );
}

/**
 * Guards implicit side-effect callers (like quest hints pointing to locked
 * halls) from silently turning build mode on without direct player intent.
 */
export function shouldAllowBuildModeActivation(
  source: 'explicit_player_click' | 'modal_close' | 'locked_hint' | 'auto_resume',
): boolean {
  return source === 'explicit_player_click';
}

export interface FtueSpotlightVisibilityInput {
  readonly isTutorialActive: boolean;
  readonly photoModeActive: boolean;
  readonly isZenMode: boolean;
  readonly isLiveTerraformingActive: boolean;
  readonly ftueStepIndex: number;
  readonly isGenesisPlaying: boolean;
  readonly isInteractiveGuideOpen: boolean;
  readonly isCrisisModalOpen: boolean;
  readonly hasPendingLevelUp: boolean;
  readonly activeModal:
    | 'cards'
    | 'army'
    | 'map'
    | 'battle'
    | 'quests'
    | 'planet'
    | 'evolution'
    | 'daos'
    | null;
  readonly hasOpenSecondaryModal: boolean;
  readonly hasOpenSystemOverlay: boolean;
  readonly isHeroStoryModalOpen: boolean;
}

/**
 * Ensures the FTUE spotlight scrim (z-55/58) never blocks clicks inside
 * active modals such as HeroDashboard ('army'), Training ('آزادسازی مهارت'),
 * Story modal ('داستان'), or any secondary/system overlay.
 */
export function shouldShowFtueCoachOverlay(
  input: FtueSpotlightVisibilityInput,
): boolean {
  if (!input || !input.isTutorialActive) {
    return false;
  }
  const safeStepIndex = Number.isFinite(input.ftueStepIndex)
    ? Math.max(0, Math.floor(input.ftueStepIndex))
    : 0;

  if (
    input.photoModeActive ||
    input.isZenMode ||
    input.isGenesisPlaying ||
    input.isInteractiveGuideOpen ||
    input.isCrisisModalOpen ||
    input.hasPendingLevelUp ||
    input.hasOpenSecondaryModal ||
    input.hasOpenSystemOverlay ||
    input.isHeroStoryModalOpen
  ) {
    return false;
  }

  if (input.isLiveTerraformingActive && safeStepIndex !== 1) {
    return false;
  }

  if (input.activeModal !== null && input.activeModal !== 'cards') {
    return false;
  }

  return true;
}
